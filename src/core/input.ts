import {
  TECLAS_POR_DEFECTO,
  teclasConAlternativas,
  type AccionTeclado,
} from './preferencias';
import type { GameInputState, ShotType } from '../types/game';

/** Orden de golpes que cicla la rueda del ratón (compatibilidad de escritorio). */
export const GOLPES_RUEDA_RATON: readonly ShotType[] = [
  'flat',
  'topspin',
  'slice',
  'passing',
  'lob',
  'drop',
];

export type ZonaContacto = 'ninguna' | 'centro' | 'arriba' | 'abajo' | 'izquierda' | 'derecha';

export interface BolaPantalla {
  /** Coordenada normalizada 0..1 dentro del canvas lógico. */
  x: number;
  y: number;
  /** Radio visual normalizado respecto al ancho del canvas. */
  r: number;
}

export interface ContextoCombate {
  bola: BolaPantalla | null;
  esSaque: boolean;
}

export interface IndicadorPointer {
  active: boolean;
  startX: number;
  startY: number;
  x: number;
  y: number;
  charging: boolean;
  zone: ZonaContacto;
  shot: ShotType;
  aimX: number;
  aimY: number;
  onBall: boolean;
  swipeUp: boolean;
}

/** Gesto puntero bruto para el sistema de fases Retro Slam (coordenadas normalizadas 0..1). */
export interface GestoPointerFase {
  presionado: boolean;
  inicio: boolean;
  fin: boolean;
  cancelado: boolean;
  inicioX: number;
  inicioY: number;
  x: number;
  y: number;
}

interface TapPendiente {
  shot: ShotType;
  aimX: number;
  aimY: number;
  down: boolean;
  approach: boolean;
}

function limitar(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Entrada unificada de ratón y táctil mediante Pointer Events, con teclado como
 * alternativa de escritorio. Sin Gamepad: los campos de mando del protocolo se
 * mantienen siempre a false/'' por compatibilidad con el multijugador existente.
 *
 * Gesto Retro Slam:
 * - El jugador corre solo hacia la bola (lo resuelve el motor).
 * - Mantener y arrastrar hacia abajo/atrás carga potencia; izquierda/derecha apunta.
 * - Tocar la bola elige efecto según la zona: arriba topspin, lados slice,
 *   abajo dejada/backspin, centro plano.
 * - Deslizar hacia arriba sobre la bola = globo; deslizar arriba rápido fuera = subir a la red.
 * - En el saque: mantener suelta en el momento justo; la zona elegida marca el efecto.
 */
export class InputManager {
  private readonly keys = new Set<string>();
  private readonly pressedKeys = new Set<string>();
  private readonly releasedKeys = new Set<string>();
  private teclas: Record<AccionTeclado, string> = { ...TECLAS_POR_DEFECTO };
  private attachedElement: HTMLElement | null = null;
  private enabled = true;

  // Contexto de combate (lo actualiza main antes de cada poll).
  private contexto: ContextoCombate = { bola: null, esSaque: false };

  // Estado del gesto pointer activo.
  private pointerId: number | null = null;
  private ptrDown = false;
  private ptrStartX = 0.5;
  private ptrStartY = 0.5;
  private ptrX = 0.5;
  private ptrY = 0.5;
  private ptrDownTime = 0;
  private ptrMoved = false;
  private ptrStartedOnBall = false;
  private ptrCharging = false;
  private ptrZone: ZonaContacto = 'ninguna';
  private ptrShot: ShotType = 'flat';
  private ptrSwipeUp = false;
  private ptrApproach = false;
  private tapPendiente: TapPendiente | null = null;
  private approachTimer = 0;

  // Modo fases Retro Slam: captura el puntero en bruto sin disparar golpes en tiempo real.
  private modoFases = false;
  private fPtrId: number | null = null;
  private fDown = false;
  private fDownEdge = false;
  private fUpEdge = false;
  private fCancelEdge = false;
  private fStartX = 0.5;
  private fStartY = 0.5;
  private fX = 0.5;
  private fY = 0.5;
  private fUltimoGesto: GestoPointerFase = {
    presionado: false,
    inicio: false,
    fin: false,
    cancelado: false,
    inicioX: 0.5,
    inicioY: 0.5,
    x: 0.5,
    y: 0.5,
  };

  // Último indicador para dibujar en el canvas.
  private indicador: IndicadorPointer = {
    active: false,
    startX: 0.5,
    startY: 0.5,
    x: 0.5,
    y: 0.5,
    charging: false,
    zone: 'ninguna',
    shot: 'flat',
    aimX: 0,
    aimY: -0.6,
    onBall: false,
    swipeUp: false,
  };

  setTeclas(teclas: Partial<Record<AccionTeclado, string>>): void {
    this.teclas = { ...this.teclas, ...teclas };
  }

  /** Compatibilidad: el mando está desactivado por diseño en esta versión. */
  setGamepadEnabled(_enabled: boolean): void {
    // No-op intencional: sin soporte de Gamepad.
  }

  vibrar(_duracionMs = 60, _intensidad = 0.35): void {
    // Sin vibración: no hay soporte de mando.
  }

  setContextoCombate(contexto: ContextoCombate): void {
    this.contexto = contexto;
  }

  getIndicadorPointer(): IndicadorPointer {
    return this.indicador;
  }

  /** Activa/desactiva el modo de fases (solo partidas offline con jugador humano). */
  setModoFases(activo: boolean): void {
    if (this.modoFases === activo) return;
    this.modoFases = activo;
    this.resetGestoFases();
    this.tapPendiente = null;
    this.pointerId = null;
    this.ptrDown = false;
    this.ptrCharging = false;
    this.ptrSwipeUp = false;
    this.ptrApproach = false;
    this.approachTimer = 0;
    this.actualizarIndicador();
    this.indicador.active = false;
  }

  getGestoFases(): GestoPointerFase {
    return this.fUltimoGesto;
  }

  private resetGestoFases(): void {
    this.fPtrId = null;
    this.fDown = false;
    this.fDownEdge = false;
    this.fUpEdge = false;
    this.fCancelEdge = false;
    this.fStartX = 0.5;
    this.fStartY = 0.5;
    this.fX = 0.5;
    this.fY = 0.5;
    this.fUltimoGesto = {
      presionado: false,
      inicio: false,
      fin: false,
      cancelado: false,
      inicioX: 0.5,
      inicioY: 0.5,
      x: 0.5,
      y: 0.5,
    };
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLSelectElement ||
      e.target instanceof HTMLTextAreaElement ||
      (e.target instanceof HTMLElement && e.target.isContentEditable)
    ) {
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
    if (!this.keys.has(code)) this.pressedKeys.add(code);
    this.keys.add(code);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    const code = e.code;
    if (this.keys.has(code)) this.releasedKeys.add(code);
    this.keys.delete(code);
  };

  private coordenadasCanvas(e: PointerEvent): { nx: number; ny: number } {
    const el = this.attachedElement;
    if (!el) return { nx: 0.5, ny: 0.5 };
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { nx: 0.5, ny: 0.5 };
    return {
      nx: limitar((e.clientX - rect.left) / rect.width, -0.3, 1.3),
      ny: limitar((e.clientY - rect.top) / rect.height, -0.3, 1.3),
    };
  }

  /** Determina la zona de contacto de la bola tocada (en píxeles CSS reales). */
  private detectarZona(nx: number, ny: number): { onBall: boolean; zone: ZonaContacto } {
    const bola = this.contexto.bola;
    const el = this.attachedElement;
    if (!bola || !el) return { onBall: false, zone: 'ninguna' };
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { onBall: false, zone: 'ninguna' };
    const px = nx * rect.width;
    const py = ny * rect.height;
    const bx = bola.x * rect.width;
    const by = bola.y * rect.height;
    const radioPx = Math.max(42, bola.r * rect.width * 2.8, Math.min(rect.width, rect.height) * 0.085);
    const dx = px - bx;
    const dy = py - by;
    if (Math.hypot(dx, dy) > radioPx * 1.6) return { onBall: false, zone: 'ninguna' };
    const rx = dx / radioPx;
    const ry = dy / radioPx;
    if (ry < -0.22 && Math.abs(ry) >= Math.abs(rx) * 0.65) return { onBall: true, zone: 'arriba' };
    if (ry > 0.22 && Math.abs(ry) >= Math.abs(rx) * 0.65) return { onBall: true, zone: 'abajo' };
    if (Math.abs(rx) > 0.26) return { onBall: true, zone: rx < 0 ? 'izquierda' : 'derecha' };
    return { onBall: true, zone: 'centro' };
  }

  private golpeDeZona(zona: ZonaContacto): ShotType {
    if (zona === 'arriba') return 'topspin';
    if (zona === 'abajo') return 'drop';
    if (zona === 'izquierda' || zona === 'derecha') return 'slice';
    return 'flat';
  }

  /** Puntería horizontal del gesto: el puntero manda en X; la profundidad va por tipo de golpe. */
  private calcularPunteria(shot: ShotType, nx: number): { aimX: number; aimY: number } {
    const aimX = limitar((nx - 0.5) * 2, -1, 1);
    const aimY =
      shot === 'lob'
        ? -0.86
        : shot === 'drop'
          ? 0.26
          : shot === 'volley'
            ? -0.7
            : -0.64;
    return { aimX, aimY };
  }

  private actualizarIndicador(): void {
    const aim = this.calcularPunteria(this.ptrShot, this.ptrX);
    this.indicador = {
      active: this.ptrDown,
      startX: this.ptrStartX,
      startY: this.ptrStartY,
      x: this.ptrX,
      y: this.ptrY,
      charging: this.ptrCharging,
      zone: this.ptrZone,
      shot: this.ptrShot,
      aimX: aim.aimX,
      aimY: aim.aimY,
      onBall: this.ptrStartedOnBall,
      swipeUp: this.ptrSwipeUp,
    };
  }

  private fasePointerDown(e: PointerEvent): void {
    if (!this.enabled || this.fPtrId !== null) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    try {
      this.attachedElement?.setPointerCapture(e.pointerId);
    } catch {
      // Algunos navegadores no permiten capturar si el puntero ya se liberó.
    }
    const { nx, ny } = this.coordenadasCanvas(e);
    this.fPtrId = e.pointerId;
    this.fDown = true;
    this.fDownEdge = true;
    this.fCancelEdge = false;
    this.fStartX = nx;
    this.fStartY = ny;
    this.fX = nx;
    this.fY = ny;
  }

  private fasePointerMove(e: PointerEvent): void {
    if (!this.enabled || this.fPtrId !== e.pointerId || !this.fDown) return;
    e.preventDefault();
    const { nx, ny } = this.coordenadasCanvas(e);
    this.fX = nx;
    this.fY = ny;
  }

  private fasePointerUp(e: PointerEvent, cancelado: boolean): void {
    if (this.fPtrId !== e.pointerId || !this.fDown) return;
    if (!cancelado) e.preventDefault();
    const el = this.attachedElement;
    try {
      if (el?.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    } catch {
      // captura ya liberada
    }
    if (!cancelado) {
      const { nx, ny } = this.coordenadasCanvas(e);
      this.fX = nx;
      this.fY = ny;
    }
    this.fPtrId = null;
    this.fDown = false;
    if (cancelado) this.fCancelEdge = true;
    else this.fUpEdge = true;
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (this.modoFases) {
      this.fasePointerDown(e);
      return;
    }
    if (!this.enabled || this.pointerId !== null) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    const el = this.attachedElement;
    try {
      el?.setPointerCapture(e.pointerId);
    } catch {
      // Algunos navegadores no permiten capturar si el puntero ya se liberó.
    }
    const { nx, ny } = this.coordenadasCanvas(e);
    this.pointerId = e.pointerId;
    this.ptrDown = true;
    this.ptrStartX = nx;
    this.ptrStartY = ny;
    this.ptrX = nx;
    this.ptrY = ny;
    this.ptrDownTime = performance.now();
    this.ptrMoved = false;
    this.ptrCharging = false;
    this.ptrSwipeUp = false;
    this.ptrApproach = false;
    const deteccion = this.detectarZona(nx, ny);
    this.ptrStartedOnBall = deteccion.onBall;
    this.ptrZone = deteccion.zone;
    this.ptrShot = this.golpeDeZona(deteccion.zone);
    this.actualizarIndicador();
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (this.modoFases) {
      this.fasePointerMove(e);
      return;
    }
    if (!this.enabled || this.pointerId !== e.pointerId || !this.ptrDown) return;
    e.preventDefault();
    const el = this.attachedElement;
    const rect = el?.getBoundingClientRect();
    const { nx, ny } = this.coordenadasCanvas(e);
    this.ptrX = nx;
    this.ptrY = ny;
    const ancho = rect && rect.width > 0 ? rect.width : 1;
    const alto = rect && rect.height > 0 ? rect.height : 1;
    const dxPx = (nx - this.ptrStartX) * ancho;
    const dyPx = (ny - this.ptrStartY) * alto;
    const distanciaPx = Math.hypot(dxPx, dyPx);
    const transcurrido = performance.now() - this.ptrDownTime;
    if (distanciaPx > 9) this.ptrMoved = true;
    if (!this.ptrCharging && (this.ptrMoved || transcurrido > 165)) {
      this.ptrCharging = true;
    }
    if (this.ptrCharging) {
      const dx = nx - this.ptrStartX;
      const dy = ny - this.ptrStartY;
      // Deslizar hacia arriba: globo si empezó sobre la bola; si no, subida a la red.
      if (dy < -0.075 && Math.abs(dy) > Math.abs(dx) * 1.1) {
        if (this.ptrStartedOnBall) {
          this.ptrSwipeUp = true;
          this.ptrShot = 'lob';
          this.ptrZone = 'arriba';
        } else if (transcurrido < 240) {
          this.ptrApproach = true;
        }
      } else if (this.ptrSwipeUp && dy > -0.035) {
        this.ptrSwipeUp = false;
        this.ptrShot = this.golpeDeZona(this.ptrZone);
      }
    }
    this.actualizarIndicador();
  };

  private finalizarPointer(e: PointerEvent, cancelado: boolean): void {
    if (this.pointerId !== e.pointerId || !this.ptrDown) return;
    if (!cancelado) e.preventDefault();
    const el = this.attachedElement;
    try {
      if (el?.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    } catch {
      // captura ya liberada
    }
    const duracion = performance.now() - this.ptrDownTime;
    const dx = this.ptrX - this.ptrStartX;
    const dy = this.ptrY - this.ptrStartY;
    const swipeArribaRapido = dy < -0.075 && Math.abs(dy) > Math.abs(dx) * 1.1 && duracion < 260;

    if (!cancelado) {
      if (this.ptrCharging) {
        if (this.ptrApproach && !this.ptrStartedOnBall && swipeArribaRapido) {
          // Gesto rápido hacia arriba fuera de la bola: subir a la red y volear.
          this.approachTimer = 1.15;
          this.tapPendiente = null;
        } else {
          const shot = this.ptrSwipeUp ? 'lob' : this.ptrShot;
          const aim = this.calcularPunteria(shot, this.ptrX);
          this.tapPendiente = {
            shot,
            aimX: aim.aimX,
            aimY: aim.aimY,
            down: shot === 'drop',
            approach: false,
          };
        }
      } else {
        // Toque rápido: el efecto lo decide la zona de la bola pulsada.
        const shotTap: ShotType =
          this.ptrStartedOnBall && swipeArribaRapido ? 'lob' : this.ptrStartedOnBall ? this.ptrShot : 'flat';
        if (!this.ptrStartedOnBall && swipeArribaRapido) {
          this.approachTimer = 1.15;
          this.tapPendiente = null;
        } else {
          const aim = this.calcularPunteria(shotTap, this.ptrStartX || this.ptrX);
          this.tapPendiente = {
            shot: shotTap,
            aimX: aim.aimX,
            aimY: aim.aimY,
            down: shotTap === 'drop',
            approach: false,
          };
        }
      }
    }
    this.pointerId = null;
    this.ptrDown = false;
    this.ptrCharging = false;
    this.ptrSwipeUp = false;
    this.ptrApproach = false;
    this.actualizarIndicador();
    this.indicador.active = false;
  }

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (this.modoFases) {
      this.fasePointerUp(e, false);
      return;
    }
    this.finalizarPointer(e, false);
  };

  private readonly onPointerCancel = (e: PointerEvent): void => {
    if (this.modoFases) {
      this.fasePointerUp(e, true);
      return;
    }
    this.finalizarPointer(e, true);
  };

  private readonly onContextMenu = (e: Event): void => {
    e.preventDefault();
  };

  private readonly onBlur = (): void => {
    for (const code of this.keys) this.releasedKeys.add(code);
    this.keys.clear();
    this.pointerId = null;
    this.ptrDown = false;
    this.ptrCharging = false;
    this.tapPendiente = null;
    this.resetGestoFases();
    this.actualizarIndicador();
    this.indicador.active = false;
  };

  attach(surfaceEl: HTMLElement): void {
    this.detach();
    this.attachedElement = surfaceEl;
    surfaceEl.style.touchAction = 'none';
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    surfaceEl.addEventListener('pointerdown', this.onPointerDown);
    surfaceEl.addEventListener('pointermove', this.onPointerMove);
    surfaceEl.addEventListener('pointerup', this.onPointerUp);
    surfaceEl.addEventListener('pointercancel', this.onPointerCancel);
    surfaceEl.addEventListener('contextmenu', this.onContextMenu);
  }

  detach(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    if (this.attachedElement) {
      this.attachedElement.removeEventListener('pointerdown', this.onPointerDown);
      this.attachedElement.removeEventListener('pointermove', this.onPointerMove);
      this.attachedElement.removeEventListener('pointerup', this.onPointerUp);
      this.attachedElement.removeEventListener('pointercancel', this.onPointerCancel);
      this.attachedElement.removeEventListener('contextmenu', this.onContextMenu);
      this.attachedElement = null;
    }
  }

  setMatchControlsEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.tapPendiente = null;
      this.pointerId = null;
      this.ptrDown = false;
      this.ptrCharging = false;
      this.approachTimer = 0;
      this.resetGestoFases();
      this.actualizarIndicador();
      this.indicador.active = false;
    }
  }

  poll(): GameInputState {
    if (this.modoFases) {
      this.fUltimoGesto = {
        presionado: this.fDown,
        inicio: this.fDownEdge,
        fin: this.fUpEdge,
        cancelado: this.fCancelEdge,
        inicioX: this.fStartX,
        inicioY: this.fStartY,
        x: this.fX,
        y: this.fY,
      };
      this.fDownEdge = false;
      this.fUpEdge = false;
      this.fCancelEdge = false;
    }
    const pulsada = (accion: AccionTeclado): boolean =>
      teclasConAlternativas(accion, this.teclas[accion]).some((c) => this.keys.has(c));
    const acabaDePulsar = (accion: AccionTeclado): boolean =>
      teclasConAlternativas(accion, this.teclas[accion]).some((c) => this.pressedKeys.has(c));
    const acabaDeSoltar = (accion: AccionTeclado): boolean =>
      teclasConAlternativas(accion, this.teclas[accion]).some((c) => this.releasedKeys.has(c));

    let moveX = 0;
    let moveY = 0;
    if (pulsada('izquierda')) moveX -= 1;
    if (pulsada('derecha')) moveX += 1;
    if (pulsada('arriba')) moveY -= 1;
    if (pulsada('abajo')) moveY += 1;

    // Teclado como alternativa de escritorio.
    let flatHeld = pulsada('plano');
    let topspinHeld = pulsada('liftado');
    let sliceHeld = pulsada('cortado');
    let lobHeld = pulsada('globo');
    let passingHeld = pulsada('passing');
    const flatPressed = acabaDePulsar('plano');
    const topspinPressed = acabaDePulsar('liftado');
    const slicePressed = acabaDePulsar('cortado');
    const lobPressed = acabaDePulsar('globo');
    const passingPressed = acabaDePulsar('passing');
    let flatReleased = acabaDeSoltar('plano');
    let topspinReleased = acabaDeSoltar('liftado');
    let sliceReleased = acabaDeSoltar('cortado');
    let lobReleased = acabaDeSoltar('globo');
    let passingReleased = acabaDeSoltar('passing');
    let downHeld = moveY > 0.45;
    const sprint = pulsada('sprint');
    let punteroX: number | undefined;
    let punteroY: number | undefined;
    let golpeRaton: ShotType | undefined;
    let ratonGolpe = false;
    let hayGestoPointer = false;

    const aplicarGolpe = (
      shot: ShotType,
      esSoltar: boolean,
      esMantener: boolean,
    ): void => {
      if (shot === 'flat') {
        if (esMantener) flatHeld = true;
        if (esSoltar) flatReleased = true;
      } else if (shot === 'topspin') {
        if (esMantener) topspinHeld = true;
        if (esSoltar) topspinReleased = true;
      } else if (shot === 'slice') {
        if (esMantener) sliceHeld = true;
        if (esSoltar) sliceReleased = true;
      } else if (shot === 'lob') {
        if (esMantener) lobHeld = true;
        if (esSoltar) lobReleased = true;
      } else if (shot === 'drop') {
        downHeld = true;
        if (esMantener) lobHeld = true;
        if (esSoltar) lobReleased = true;
      } else if (shot === 'passing') {
        if (esMantener) passingHeld = true;
        if (esSoltar) passingReleased = true;
      }
    };

    // Mantener pulsado sin mover también inicia la carga tras un breve umbral (tap vs hold).
    if (this.ptrDown && !this.ptrCharging && performance.now() - this.ptrDownTime > 165) {
      this.ptrCharging = true;
      this.actualizarIndicador();
    }
    if (this.ptrDown) {
      hayGestoPointer = true;
      const shotActivo = this.ptrShot;
      const aim = this.calcularPunteria(shotActivo, this.ptrX);
      punteroX = aim.aimX;
      punteroY = aim.aimY;
      golpeRaton = shotActivo;
      ratonGolpe = true;
      if (this.ptrCharging && !this.ptrApproach) {
        aplicarGolpe(shotActivo, false, true);
      }
      if (this.contexto.esSaque) {
        // En el saque el arrastre horizontal apunta el servicio.
        moveX = limitar((this.ptrX - 0.5) * 2, -1, 1);
        moveY = 0;
      }
    } else if (this.tapPendiente) {
      const tap = this.tapPendiente;
      this.tapPendiente = null;
      hayGestoPointer = true;
      punteroX = tap.aimX;
      punteroY = tap.aimY;
      golpeRaton = tap.shot;
      ratonGolpe = true;
      if (tap.down) downHeld = true;
      aplicarGolpe(tap.shot, true, false);
      if (tap.approach) this.approachTimer = 0.9;
    }

    // Subida a la red tras deslizar hacia arriba (latcheo breve).
    if (this.approachTimer > 0 && !this.ptrDown) {
      this.approachTimer = Math.max(0, this.approachTimer - 0.016);
      if (!hayGestoPointer) {
        moveX = 0;
        moveY = -1;
      }
    }

    const specialPressed = acabaDePulsar('especial');
    const divePressed = acabaDePulsar('estirada');
    const orderPressed = acabaDePulsar('orden');
    const cameraPressed = acabaDePulsar('camara');
    const challengePressed = acabaDePulsar('halcon');
    const mutePressed = this.pressedKeys.has('KeyM');
    const pausePressed = acabaDePulsar('pausa');
    const anyConfirmPressed =
      this.pressedKeys.has('Enter') ||
      acabaDePulsar('especial') ||
      acabaDePulsar('plano') ||
      (hayGestoPointer && ratonGolpe);

    let tecnicaSlot: number | undefined;
    if (this.pressedKeys.has('Digit1')) tecnicaSlot = 0;
    else if (this.pressedKeys.has('Digit2')) tecnicaSlot = 1;
    else if (this.pressedKeys.has('Digit3')) tecnicaSlot = 2;
    const skipPressed = this.pressedKeys.has('Enter');

    this.pressedKeys.clear();
    this.releasedKeys.clear();

    const len = Math.hypot(moveX, moveY);
    if (len > 1) {
      moveX /= len;
      moveY /= len;
    }

    return {
      moveX,
      moveY,
      sprint,
      downHeld,
      flatHeld,
      topspinHeld,
      sliceHeld,
      lobHeld,
      passingHeld,
      flatPressed,
      topspinPressed,
      slicePressed,
      lobPressed,
      passingPressed,
      specialPressed,
      divePressed,
      orderPressed,
      cameraPressed,
      challengePressed,
      mutePressed,
      pausePressed,
      flatReleased,
      topspinReleased,
      sliceReleased,
      lobReleased,
      passingReleased,
      anyConfirmPressed,
      gamepadConnected: false,
      gamepadName: '',
      punteroX,
      punteroY,
      golpeRaton,
      ratonGolpe,
      ruedaDelta: 0,
      tecnicaSlot,
      skipPressed,
    };
  }
}
