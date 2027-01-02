import {
  TECLAS_POR_DEFECTO,
  teclasConAlternativas,
  type AccionTeclado,
} from './preferencias';
import type { GameInputState, ShotType } from '../types/game';

/** Orden de golpes que cicla la rueda del ratón para el clic izquierdo. */
export const GOLPES_RUEDA_RATON: readonly ShotType[] = [
  'flat',
  'topspin',
  'slice',
  'passing',
  'lob',
  'drop',
];

interface EntradaMando {
  moveX: number;
  moveY: number;
  sprint: boolean;
  flatHeld: boolean;
  topspinHeld: boolean;
  sliceHeld: boolean;
  lobHeld: boolean;
  flatPressed: boolean;
  topspinPressed: boolean;
  slicePressed: boolean;
  lobPressed: boolean;
  specialPressed: boolean;
  divePressed: boolean;
  orderPressed: boolean;
  cameraPressed: boolean;
  challengePressed: boolean;
  pausePressed: boolean;
  flatReleased: boolean;
  topspinReleased: boolean;
  sliceReleased: boolean;
  lobReleased: boolean;
  anyConfirmPressed: boolean;
  botones: boolean[];
}

const ZONA_MUERTA_MANDO = 0.18;

function leerBoton(pad: Gamepad, indice: number): boolean {
  const boton = pad.buttons[indice];
  return Boolean(boton && (boton.pressed || boton.value > 0.5));
}

/** Interpreta el mapeo estándar de Gamepad API y conserva los flancos entre sondeos. */
export function mapearEntradaMando(
  pad: Gamepad,
  botonesAnteriores: readonly boolean[] = [],
): EntradaMando {
  const botones = pad.buttons.map((_, indice) => leerBoton(pad, indice));
  const pulsado = (indice: number): boolean => Boolean(botones[indice]);
  const acabaDePulsar = (indice: number): boolean =>
    pulsado(indice) && !botonesAnteriores[indice];
  const acabaDeSoltar = (indice: number): boolean =>
    !pulsado(indice) && Boolean(botonesAnteriores[indice]);
  const ejeX = Number.isFinite(pad.axes[0]) ? (pad.axes[0] ?? 0) : 0;
  const ejeY = Number.isFinite(pad.axes[1]) ? (pad.axes[1] ?? 0) : 0;
  const magnitud = Math.hypot(ejeX, ejeY);
  const escala = magnitud <= ZONA_MUERTA_MANDO
    ? 0
    : Math.min(1, (magnitud - ZONA_MUERTA_MANDO) / (1 - ZONA_MUERTA_MANDO)) /
      Math.max(magnitud, 0.0001);
  let moveX = ejeX * escala;
  let moveY = ejeY * escala;

  // Índices del mapeo estándar: cruceta 12–15, gatillos 6–7.
  if (pulsado(14)) moveX -= 1;
  if (pulsado(15)) moveX += 1;
  if (pulsado(12)) moveY -= 1;
  if (pulsado(13)) moveY += 1;

  const gatilloIzquierdo = pad.buttons[6]?.value ?? 0;
  const gatilloDerecho = pad.buttons[7]?.value ?? 0;
  const sprint =
    pulsado(6) || pulsado(7) || gatilloIzquierdo > 0.45 || gatilloDerecho > 0.45;

  return {
    moveX,
    moveY,
    sprint,
    flatHeld: pulsado(0),
    topspinHeld: pulsado(1),
    sliceHeld: pulsado(2),
    lobHeld: pulsado(3),
    flatPressed: acabaDePulsar(0),
    topspinPressed: acabaDePulsar(1),
    slicePressed: acabaDePulsar(2),
    lobPressed: acabaDePulsar(3),
    specialPressed: acabaDePulsar(4),
    divePressed: acabaDePulsar(5),
    orderPressed: acabaDePulsar(8),
    pausePressed: acabaDePulsar(9),
    cameraPressed: acabaDePulsar(10),
    challengePressed: acabaDePulsar(11),
    flatReleased: acabaDeSoltar(0),
    topspinReleased: acabaDeSoltar(1),
    sliceReleased: acabaDeSoltar(2),
    lobReleased: acabaDeSoltar(3),
    anyConfirmPressed: acabaDePulsar(0) || acabaDePulsar(9),
    botones,
  };
}

/**
 * Entrada de teclado, ratón y mando.
 * Mapeo estándar:
 * - Stick izquierdo / D-Pad: movimiento y dirección del saque
 * - A: plano | B: liftado | X: cortado | Y: globo
 * - LT/RT: sprint | LB: especial | RB: estirada
 * - Back: orden táctica | L3: cámara | R3: Ojo de Halcón | Start: pausa
 */
export class InputManager {
  private readonly keys = new Set<string>();
  private readonly pressedKeys = new Set<string>();
  private readonly releasedKeys = new Set<string>();
  private mouseLeftHeld = false;
  private mouseRightHeld = false;
  private mouseLeftPressed = false;
  private mouseRightPressed = false;
  private mouseLeftReleased = false;
  private mouseRightReleased = false;
  private ratonGolpe = false;
  private golpeRaton: ShotType = 'flat';
  private ruedaDelta = 0;
  private punteroX = 0;
  private punteroY = 0;
  private botonesMandoPrevios: boolean[] = [];
  private identidadMandoPrevia = '';
  private indiceMando: number | null = null;
  private gamepadEnabled = true;
  private attachedElement: HTMLElement | null = null;
  private enabled = true;
  private teclas: Record<AccionTeclado, string> = { ...TECLAS_POR_DEFECTO };
  private virtualHeld = new Set<AccionTeclado>();
  private virtualPressed = new Set<AccionTeclado>();
  private virtualReleased = new Set<AccionTeclado>();

  /** Reasigna los códigos de teclado de cada acción (teclas clásicas sin compilar). */
  setTeclas(teclas: Partial<Record<AccionTeclado, string>>): void {
    this.teclas = { ...this.teclas, ...teclas };
  }

  /** Botones táctiles en pantalla: pulsan las mismas acciones que el teclado. */
  setVirtual(accion: AccionTeclado, pulsado: boolean): void {
    if (pulsado) {
      if (!this.virtualHeld.has(accion)) this.virtualPressed.add(accion);
      this.virtualHeld.add(accion);
    } else if (this.virtualHeld.has(accion)) {
      this.virtualHeld.delete(accion);
      this.virtualReleased.add(accion);
    }
  }

  /** Vibración ligera del mando en golpes perfectos o puntos decisivos. */
  vibrar(duracionMs = 60, intensidad = 0.35): void {
    if (!this.gamepadEnabled || typeof navigator === 'undefined' || !navigator.getGamepads) return;
    const pads = Array.from(navigator.getGamepads()).filter((p): p is Gamepad => p !== null && p.connected);
    for (const pad of pads) {
      const actuador = (
        pad as Gamepad & {
          vibrationActuator?: { playEffect?: (tipo: string, params: Record<string, number>) => Promise<unknown> };
        }
      ).vibrationActuator;
      try {
        void actuador
          ?.playEffect?.('dual-rumble', {
            startDelay: 0,
            duration: Math.max(20, Math.min(400, duracionMs)),
            weakMagnitude: Math.max(0, Math.min(1, intensidad)),
            strongMagnitude: Math.max(0, Math.min(1, intensidad * 0.7)),
          })
          ?.catch(() => undefined);
      } catch {
        // Algunos navegadores exponen el actuador pero lo rechazan según el contexto.
      }
    }
  }

  private readonly alConectarMando = (event: GamepadEvent): void => {
    if (this.indiceMando === null) this.indiceMando = event.gamepad.index;
  };

  private readonly alDesconectarMando = (event: GamepadEvent): void => {
    if (this.indiceMando !== event.gamepad.index) return;
    this.indiceMando = null;
    this.botonesMandoPrevios = [];
    this.identidadMandoPrevia = '';
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLSelectElement ||
      e.target instanceof HTMLTextAreaElement ||
      (e.target instanceof HTMLElement && e.target.isContentEditable)
    ) {
      return;
    }
    // No secuestrar atajos del navegador (Ctrl+V al pegar códigos, Ctrl+C, etc.).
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
    if (!this.keys.has(code)) {
      this.pressedKeys.add(code);
    }
    this.keys.add(code);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    const code = e.code;
    if (this.keys.has(code)) {
      this.releasedKeys.add(code);
    }
    this.keys.delete(code);
  };

  private readonly onMouseDown = (e: MouseEvent): void => {
    if (!this.enabled) return;
    if (e.button === 0) {
      if (!this.mouseLeftHeld) this.mouseLeftPressed = true;
      this.mouseLeftHeld = true;
      this.ratonGolpe = true;
    } else if (e.button === 2) {
      if (!this.mouseRightHeld) this.mouseRightPressed = true;
      this.mouseRightHeld = true;
    }
  };

  private readonly onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0 && this.mouseLeftHeld) {
      this.mouseLeftHeld = false;
      this.mouseLeftReleased = true;
    } else if (e.button === 2 && this.mouseRightHeld) {
      this.mouseRightHeld = false;
      this.mouseRightReleased = true;
    }
  };

  private readonly onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private readonly onPointerMove = (e: MouseEvent): void => {
    const el = this.attachedElement;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dentro =
      e.clientX >= rect.left &&
      e.clientX <= rect.right &&
      e.clientY >= rect.top &&
      e.clientY <= rect.bottom;
    if (!dentro) return;
    this.punteroX = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1));
    this.punteroY = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1));
  };

  private readonly onWheel = (e: WheelEvent): void => {
    if (!this.enabled) return;
    e.preventDefault();
    this.ruedaDelta += e.deltaY;
    if (Math.abs(e.deltaY) < 1) return;
    const actual = GOLPES_RUEDA_RATON.indexOf(this.golpeRaton);
    const paso = e.deltaY > 0 ? 1 : -1;
    const siguiente =
      (actual + paso + GOLPES_RUEDA_RATON.length) % GOLPES_RUEDA_RATON.length;
    this.golpeRaton = GOLPES_RUEDA_RATON[siguiente] ?? 'flat';
  };

  /** Golpe seleccionado con la rueda del ratón (para HUD). */
  getGolpeRaton(): ShotType {
    return this.golpeRaton;
  }

  private readonly onBlur = (): void => {
    for (const code of this.keys) this.releasedKeys.add(code);
    this.keys.clear();
    for (const accion of this.virtualHeld) this.virtualReleased.add(accion);
    this.virtualHeld.clear();
    const soltarRatonIzquierdo = this.mouseLeftHeld;
    const soltarRatonDerecho = this.mouseRightHeld;
    this.mouseLeftHeld = false;
    this.mouseRightHeld = false;
    this.mouseLeftReleased ||= soltarRatonIzquierdo;
    this.mouseRightReleased ||= soltarRatonDerecho;
  };

  attach(surfaceEl: HTMLElement): void {
    this.detach();
    this.attachedElement = surfaceEl;
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('gamepadconnected', this.alConectarMando);
    window.addEventListener('gamepaddisconnected', this.alDesconectarMando);
    surfaceEl.addEventListener('mousedown', this.onMouseDown);
    surfaceEl.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('mousemove', this.onPointerMove);
    window.addEventListener('mouseup', this.onMouseUp);
    surfaceEl.addEventListener('contextmenu', this.onContextMenu);
  }

  detach(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('gamepadconnected', this.alConectarMando);
    window.removeEventListener('gamepaddisconnected', this.alDesconectarMando);
    window.removeEventListener('mousemove', this.onPointerMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    if (this.attachedElement) {
      this.attachedElement.removeEventListener('mousedown', this.onMouseDown);
      this.attachedElement.removeEventListener('wheel', this.onWheel);
      this.attachedElement.removeEventListener('contextmenu', this.onContextMenu);
      this.attachedElement = null;
    }
  }

  setGamepadEnabled(enabled: boolean): void {
    this.gamepadEnabled = enabled;
    if (!enabled) {
      this.botonesMandoPrevios = [];
      this.identidadMandoPrevia = '';
      this.indiceMando = null;
    }
  }

  setMatchControlsEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  poll(): GameInputState {
    let moveX = 0;
    let moveY = 0;

    const pulsada = (accion: AccionTeclado): boolean =>
      this.virtualHeld.has(accion) ||
      teclasConAlternativas(accion, this.teclas[accion]).some((c) => this.keys.has(c));
    const acabaDePulsar = (accion: AccionTeclado): boolean =>
      this.virtualPressed.has(accion) ||
      teclasConAlternativas(accion, this.teclas[accion]).some((c) => this.pressedKeys.has(c));
    const acabaDeSoltar = (accion: AccionTeclado): boolean =>
      this.virtualReleased.has(accion) ||
      teclasConAlternativas(accion, this.teclas[accion]).some((c) => this.releasedKeys.has(c));

    if (pulsada('izquierda')) moveX -= 1;
    if (pulsada('derecha')) moveX += 1;
    if (pulsada('arriba')) moveY -= 1;
    if (pulsada('abajo')) moveY += 1;

    let sprint = pulsada('sprint');
    let flatHeld = pulsada('plano') || this.mouseLeftHeld;
    let topspinHeld = pulsada('liftado') || this.mouseRightHeld;
    let sliceHeld = pulsada('cortado');
    let lobHeld = pulsada('globo');
    const passingHeld = pulsada('passing');
    let flatPressed = acabaDePulsar('plano') || this.mouseLeftPressed;
    let topspinPressed = acabaDePulsar('liftado') || this.mouseRightPressed;
    let slicePressed = acabaDePulsar('cortado');
    let lobPressed = acabaDePulsar('globo');
    const passingPressed = acabaDePulsar('passing');
    let flatReleased = acabaDeSoltar('plano') || this.mouseLeftReleased;
    let topspinReleased = acabaDeSoltar('liftado') || this.mouseRightReleased;
    let sliceReleased = acabaDeSoltar('cortado');
    let lobReleased = acabaDeSoltar('globo');
    const passingReleased = acabaDeSoltar('passing');
    let specialPressed = acabaDePulsar('especial');
    let divePressed = acabaDePulsar('estirada');
    let orderPressed = acabaDePulsar('orden');
    let cameraPressed = acabaDePulsar('camara');
    let challengePressed = acabaDePulsar('halcon');
    const mutePressed = this.pressedKeys.has('KeyM');
    let pausePressed = acabaDePulsar('pausa');
    let anyConfirmPressed =
      this.pressedKeys.has('Enter') ||
      acabaDePulsar('especial') ||
      acabaDePulsar('plano') ||
      this.mouseLeftReleased;

    let gamepadConnected = false;
    let gamepadName = '';

    if (this.gamepadEnabled && typeof navigator !== 'undefined' && navigator.getGamepads) {
      const pads = navigator.getGamepads();
      const preferido =
        this.indiceMando === null ? null : (pads[this.indiceMando] ?? null);
      const pad =
        preferido?.connected
          ? preferido
          : Array.from(pads).find((p): p is Gamepad => p !== null && p.connected) ?? null;
      if (pad) {
        gamepadConnected = true;
        gamepadName = pad.id || 'Gamepad';
        this.indiceMando = pad.index;
        const identidad = `${pad.index}:${pad.id}`;
        const botonesAnteriores =
          this.identidadMandoPrevia === identidad ? this.botonesMandoPrevios : [];
        const mando = mapearEntradaMando(pad, botonesAnteriores);
        moveX += mando.moveX;
        moveY += mando.moveY;
        sprint ||= mando.sprint;
        flatHeld ||= mando.flatHeld;
        topspinHeld ||= mando.topspinHeld;
        sliceHeld ||= mando.sliceHeld;
        lobHeld ||= mando.lobHeld;
        flatPressed ||= mando.flatPressed;
        topspinPressed ||= mando.topspinPressed;
        slicePressed ||= mando.slicePressed;
        lobPressed ||= mando.lobPressed;
        specialPressed ||= mando.specialPressed;
        divePressed ||= mando.divePressed;
        orderPressed ||= mando.orderPressed;
        cameraPressed ||= mando.cameraPressed;
        challengePressed ||= mando.challengePressed;
        pausePressed ||= mando.pausePressed;
        flatReleased ||= mando.flatReleased;
        topspinReleased ||= mando.topspinReleased;
        sliceReleased ||= mando.sliceReleased;
        lobReleased ||= mando.lobReleased;
        anyConfirmPressed ||= mando.anyConfirmPressed;
        this.botonesMandoPrevios = mando.botones;
        this.identidadMandoPrevia = identidad;
      } else {
        this.botonesMandoPrevios = [];
        this.identidadMandoPrevia = '';
        this.indiceMando = null;
      }
    } else {
      this.botonesMandoPrevios = [];
      this.identidadMandoPrevia = '';
      this.indiceMando = null;
    }

    const len = Math.hypot(moveX, moveY);
    if (len > 1) {
      moveX /= len;
      moveY /= len;
    }

    const downHeld = moveY > 0.45;

    // Leer los flancos antes de limpiar los buffers del sondeo.
    let tecnicaSlot: number | undefined;
    if (this.pressedKeys.has('Digit1')) tecnicaSlot = 0;
    else if (this.pressedKeys.has('Digit2')) tecnicaSlot = 1;
    else if (this.pressedKeys.has('Digit3')) tecnicaSlot = 2;
    const skipPressed = this.pressedKeys.has('Enter');

    this.pressedKeys.clear();
    this.releasedKeys.clear();
    this.virtualPressed.clear();
    this.virtualReleased.clear();
    this.mouseLeftPressed = false;
    this.mouseRightPressed = false;
    this.mouseLeftReleased = false;
    this.mouseRightReleased = false;
    if (!this.mouseLeftHeld && !this.mouseLeftReleased) this.ratonGolpe = false;
    const ruedaDelta = this.ruedaDelta;
    this.ruedaDelta = 0;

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
      gamepadConnected,
      gamepadName,
      punteroX: this.punteroX,
      punteroY: this.punteroY,
      golpeRaton: this.golpeRaton,
      ratonGolpe: this.ratonGolpe || this.mouseLeftReleased,
      ruedaDelta,
      tecnicaSlot,
      skipPressed,
    };
  }
}
