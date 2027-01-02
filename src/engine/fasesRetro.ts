/**
 * Sistema por fases/turnos de Retro Slam: lógica pura (sin DOM) con parada total
 * del partido cuando la bola llega al jugador.
 *
 * Fase 1 (apuntar): el partido está congelado; el jugador mantiene pulsado y
 * arrastra hacia atrás. La distancia vertical fija la potencia y la horizontal
 * la dirección. No hay límite de tiempo.
 * Fase 2 (impacto): el partido sigue congelado; una bola grande vuela hacia un
 * punto de impacto. Tocar arriba = topspin, lados = slice, abajo = dejada/backspin,
 * centro = plano y deslizar hacia arriba = globo. Al impactar (o fallar) se
 * reanuda el partido con la potencia/dirección de la Fase 1 y el efecto de la 2.
 */
import { COURT } from '../core/constants';
import type { ActorState, ShotType, TimingQuality } from '../types/game';
import type { TennisMatch } from './partido';

export type FaseRetro = 'en_juego' | 'apuntar' | 'impacto';
export type TipoJugadaFase = 'golpe' | 'saque';
export type ZonaBolaGrande = 'centro' | 'arriba' | 'abajo' | 'izquierda' | 'derecha';

export interface BolaGrandeGeometria {
  /** Centro normalizado (0..1) respecto al ancho y alto del buffer. */
  x: number;
  y: number;
  /** Radio normalizado respecto al ancho del buffer. */
  r: number;
  /** Relación alto/ancho del lienzo (9/16 en el buffer 640×360). */
  aspecto: number;
  impactoX: number;
  impactoY: number;
}

export interface VistaFasesRetro {
  fase: FaseRetro;
  tipo: TipoJugadaFase;
  arrastrando: boolean;
  inicioX: number;
  inicioY: number;
  punteroX: number;
  punteroY: number;
  potencia: number;
  direccion: number;
  objetivoX: number;
  objetivoY: number;
  progreso: number;
  duracion: number;
  bolaGrande: BolaGrandeGeometria;
  clutch: boolean;
  factorRadio: number;
  equipoHumano: 0 | 1;
  puntoImpacto: { x: number; y: number } | null;
}

export interface ResultadoFaseGolpe {
  tipo: TipoJugadaFase;
  shot: ShotType;
  aimX: number;
  aimY: number;
  potencia: number;
  calidad: TimingQuality;
  fallo: boolean;
  saqueObjetivoX?: number;
  saqueObjetivoY?: number;
}

export const FASE_RETRO = {
  /** Arrastre vertical (fracción del alto) necesario para potencia máxima. */
  ARRASTRE_POTENCIA: 0.3,
  /** Arrastre horizontal (fracción del ancho) para dirección máxima. */
  ARRASTRE_DIRECCION: 0.3,
  POTENCIA_MINIMA: 0.08,
  /** Distancia en unidades de pista a la que se congela el partido al llegar la bola. */
  RADIO_LLEGADA: 1.35,
  /** Radio base de la bola de impacto (40% del tamaño visual anterior). */
  BOLA_GRANDE_RADIO: 0.064,
  BOLA_GRANDE_IMPACTO_X: 0.5,
  BOLA_GRANDE_IMPACTO_Y: 0.76,
  BOLA_GRANDE_INICIO_X: 0.5,
  BOLA_GRANDE_INICIO_Y: 0.35,
  DURACION_IMPACTO: 1.15,
  DURACION_MIN: 0.55,
  DURACION_MAX: 2.2,
  /** Deslizamiento vertical mínimo (fracción de altura) para detectar swipe up. */
  SWIPE_ARRIBA: 0.06,
  TOCAR_MARGEN: 1.24,
  ASPECTO: 360 / 640,
} as const;

function limitar(valor: number, minimo: number, maximo: number): number {
  return Math.max(minimo, Math.min(maximo, valor));
}

/** Objetivo exacto de un golpe de fondo según dirección y potencia (Fase 1). */
export function objetivoGolpe(
  equipo: 0 | 1,
  mediaPistaX: number,
  direccion: number,
  potencia: number,
  shot: ShotType = 'flat',
): { x: number; y: number } {
  const signoLado = equipo === 0 ? -1 : 1;
  const p = limitar(potencia, 0, 1);
  const x = limitar(direccion, -1, 1) * Math.max(0.5, mediaPistaX - 0.55);
  let profundidad: number;
  if (shot === 'drop') {
    profundidad = 2.5 + p * 1.5;
  } else if (shot === 'lob') {
    profundidad = COURT.HALF_Y - 1.15;
  } else if (shot === 'volley') {
    profundidad = 2.8 + p * (COURT.HALF_Y * 0.62 - 2.8);
  } else if (shot === 'smash') {
    profundidad = 3.2 + p * 2.4;
  } else {
    profundidad = 3.0 + p * (COURT.HALF_Y - 3.6);
  }
  profundidad = limitar(profundidad, 2.2, COURT.HALF_Y - 0.55);
  return { x, y: signoLado * profundidad };
}

/** Cuadro de servicio válido para el equipo que saca y el lado actual. */
function limitesCuadroSaque(
  equipo: 0 | 1,
  serveBox: 'deuce' | 'ad',
): { minX: number; maxX: number; centroX: number } {
  const halfX = COURT.SINGLES_HALF_X;
  const esDeuce = serveBox === 'deuce';
  // El saque siempre va en diagonal: equipo 0 saca a la izquierda en deuce y a la derecha en ventaja.
  const lado = (equipo === 0 ? 1 : -1) * (esDeuce ? -1 : 1);
  const minX = lado < 0 ? -halfX : 0;
  const maxX = lado > 0 ? halfX : 0;
  return { minX, maxX, centroX: (minX + maxX) / 2 };
}

/** Objetivo exacto del saque según dirección y potencia (Fase 1). */
export function objetivoSaque(
  equipo: 0 | 1,
  serveBox: 'deuce' | 'ad',
  direccion: number,
  potencia: number,
): { x: number; y: number } {
  const { minX, maxX, centroX } = limitesCuadroSaque(equipo, serveBox);
  const margen = 0.35;
  const offsetMax = Math.max(0.2, (maxX - minX) / 2 - margen);
  const x = limitar(centroX + limitar(direccion, -1, 1) * offsetMax, minX + margen, maxX - margen);
  const p = limitar(potencia, 0, 1);
  const profundidad = limitar(3.0 + p * (COURT.SERVICE_Y - 0.6 - 3.0), 2.2, COURT.SERVICE_Y - 0.4);
  const signoLado = equipo === 0 ? -1 : 1;
  return { x, y: signoLado * profundidad };
}

/** Geometría de la bola grande de la Fase 2 en coordenadas normalizadas. */
export function geometriaBolaGrande(
  progreso: number,
  factorRadio: number,
  esSaque = false,
): BolaGrandeGeometria {
  const t = limitar(progreso, 0, 1);
  const impactoX = FASE_RETRO.BOLA_GRANDE_IMPACTO_X;
  const impactoY = esSaque ? 0.72 : FASE_RETRO.BOLA_GRANDE_IMPACTO_Y;
  const inicioX = FASE_RETRO.BOLA_GRANDE_INICIO_X;
  const inicioY = FASE_RETRO.BOLA_GRANDE_INICIO_Y;
  // Aproximación lineal clara hacia el punto de impacto.
  const x = inicioX + (impactoX - inicioX) * t;
  const y = inicioY + (impactoY - inicioY) * t;
  const radioBase = FASE_RETRO.BOLA_GRANDE_RADIO * limitar(factorRadio, 0.6, 1.15);
  const r = radioBase * (0.68 + 0.32 * t);
  return { x, y, r, aspecto: FASE_RETRO.ASPECTO, impactoX, impactoY };
}

/** Zona de la bola grande tocada, a partir del desplazamiento relativo al radio. */
export function zonaBolaGrande(dxRel: number, dyRel: number): ZonaBolaGrande {
  const ax = Math.abs(dxRel);
  const ay = Math.abs(dyRel);
  if (ay >= 0.22 && ay >= ax * 0.68) return dyRel < 0 ? 'arriba' : 'abajo';
  if (ax >= 0.22) return dxRel < 0 ? 'izquierda' : 'derecha';
  return 'centro';
}

/** Efecto (tipo de golpe) asociado a la zona tocada en la Fase 2. */
export function efectoDesdeZona(zona: ZonaBolaGrande, esSaque: boolean): ShotType {
  if (zona === 'arriba') return 'topspin';
  if (zona === 'izquierda' || zona === 'derecha') return 'slice';
  if (zona === 'abajo') return esSaque ? 'slice' : 'drop';
  return 'flat';
}

/** ¿El gesto desde el inicio hasta el final es un swipe hacia arriba? */
export function esSwipeArriba(
  inicioX: number,
  inicioY: number,
  x: number,
  y: number,
  aspecto: number = FASE_RETRO.ASPECTO,
): boolean {
  const dx = x - inicioX;
  const dy = (y - inicioY) * aspecto;
  return dy <= -FASE_RETRO.SWIPE_ARRIBA * aspecto && Math.abs(dy) >= Math.abs(dx) * 1.05;
}

/** El partido debe congelarse cuando la bola ya está encima de un jugador concreto. */
export function debeCongelarGolpeParaActor(match: TennisMatch, humano: ActorState): boolean {
  if (!humano || match.phase !== 'rally' || !match.ball.inPlay) return false;
  if (match.ball.lastTeam === null || match.ball.lastTeam === humano.team) return false;
  if (humano.hitCooldown > 0) return false;
  const lado = humano.team === 0 ? 1 : -1;
  if (match.ball.y * lado < 0.15) return false;
  if (match.ball.z > 3.25) return false;
  // La bola debe haber botado, salvo que el jugador haya subido a la red para volear.
  const enZonaRed = Math.abs(humano.y) < COURT.HALF_Y * 0.55;
  if (match.ball.totalBounces < 1 && !enZonaRed) return false;
  return Math.hypot(match.ball.x - humano.x, match.ball.y - humano.y) <= FASE_RETRO.RADIO_LLEGADA;
}

/** El partido debe congelarse cuando la bola ya está encima del jugador humano. */
export function debeCongelarGolpe(match: TennisMatch): boolean {
  const humano = match.getHumanActor();
  return humano ? debeCongelarGolpeParaActor(match, humano) : false;
}

/** Limita el efecto pedido por red a los golpes válidos de cada tipo de jugada. */
export function normalizarEfectoFase(efecto: ShotType, esSaque: boolean): ShotType {
  if (efecto === 'topspin') return 'topspin';
  if (efecto === 'slice') return 'slice';
  if (!esSaque && efecto === 'drop') return 'drop';
  if (!esSaque && efecto === 'lob') return 'lob';
  return 'flat';
}

/**
 * Controlador puro de las dos fases de Retro Slam. El bucle principal es quien
 * detiene el step del partido mientras `activa` es true.
 */
export class SistemaFasesRetro {
  fase: FaseRetro = 'en_juego';
  tipo: TipoJugadaFase = 'golpe';
  arrastrando = false;
  inicioX = 0.5;
  inicioY = 0.8;
  punteroX = 0.5;
  punteroY = 0.8;
  potencia = 0;
  direccion = 0;
  objetivoX = 0;
  objetivoY = -6;
  progreso = 0;
  duracion: number = FASE_RETRO.DURACION_IMPACTO;
  factorRadio = 1;
  factorVelocidad = 1;
  clutch = false;
  /** Equipo usado para calcular objetivos (0 en la vista visual del cliente online). */
  equipo = 0 as 0 | 1;
  /** Equipo real del jugador local (para colocar el origen de la flecha en su actor). */
  equipoActor = 0 as 0 | 1;

  private anchoPista: number = COURT.SINGLES_HALF_X;
  private serveBox: 'deuce' | 'ad' = 'deuce';
  private impactoArrastrando = false;
  private impactoInicioX = 0;
  private impactoInicioY = 0;
  private impactoBola: BolaGrandeGeometria | null = null;
  private puntoImpacto: { x: number; y: number } | null = null;

  get activa(): boolean {
    return this.fase !== 'en_juego';
  }

  get bolaGrande(): BolaGrandeGeometria {
    return geometriaBolaGrande(this.progreso, this.factorRadio, this.tipo === 'saque');
  }

  reiniciar(): void {
    this.fase = 'en_juego';
    this.tipo = 'golpe';
    this.arrastrando = false;
    this.inicioX = 0.5;
    this.inicioY = 0.8;
    this.punteroX = 0.5;
    this.punteroY = 0.8;
    this.potencia = 0;
    this.direccion = 0;
    this.objetivoX = 0;
    this.objetivoY = -6;
    this.progreso = 0;
    this.duracion = FASE_RETRO.DURACION_IMPACTO;
    this.factorRadio = 1;
    this.factorVelocidad = 1;
    this.clutch = false;
    this.equipo = 0;
    this.equipoActor = 0;
    this.anchoPista = COURT.SINGLES_HALF_X;
    this.serveBox = 'deuce';
    this.impactoArrastrando = false;
    this.impactoInicioX = 0;
    this.impactoInicioY = 0;
    this.impactoBola = null;
    this.puntoImpacto = null;
  }

  vista(): VistaFasesRetro {
    return {
      fase: this.fase,
      tipo: this.tipo,
      arrastrando: this.arrastrando,
      inicioX: this.inicioX,
      inicioY: this.inicioY,
      punteroX: this.punteroX,
      punteroY: this.punteroY,
      potencia: this.potencia,
      direccion: this.direccion,
      objetivoX: this.objetivoX,
      objetivoY: this.objetivoY,
      progreso: this.progreso,
      duracion: this.duracion,
      bolaGrande: this.bolaGrande,
      clutch: this.clutch,
      factorRadio: this.factorRadio,
      equipoHumano: this.equipoActor,
      puntoImpacto: this.puntoImpacto,
    };
  }

  /** Entra en Fase 1 (apuntar) con el partido ya congelado por el bucle principal. */
  iniciarFase1(match: TennisMatch, tipo: TipoJugadaFase, actorForzado?: ActorState): void {
    const actor =
      actorForzado ?? (tipo === 'saque' ? match.getServerActor() : match.getHumanActor());
    if (!actor) return;
    this.fase = 'apuntar';
    this.tipo = tipo;
    this.equipo = actor.team;
    this.equipoActor = actor.team;
    this.arrastrando = false;
    this.inicioX = 0.5;
    this.inicioY = 0.8;
    this.punteroX = 0.5;
    this.punteroY = 0.8;
    this.potencia = 0;
    this.direccion = 0;
    this.progreso = 0;
    this.duracion = FASE_RETRO.DURACION_IMPACTO;
    this.factorRadio = 1;
    this.factorVelocidad = 1;
    this.clutch = false;
    this.anchoPista =
      match.config.mode === 'doubles' ? COURT.DOUBLES_HALF_X : COURT.SINGLES_HALF_X;
    this.serveBox = match.score.serveBox;
    this.impactoArrastrando = false;
    this.impactoInicioX = 0;
    this.impactoInicioY = 0;
    this.impactoBola = null;
    this.puntoImpacto = null;

    // Postura neutra: el jugador queda parado con la raqueta baja durante la pausa total.
    actor.vx = 0;
    actor.vy = 0;
    actor.charging = false;
    actor.charge = 0;
    actor.isPowerShot = false;
    actor.swingTimer = 0;
    this.recalcularObjetivo(0, 0);
  }

  private recalcularObjetivo(potencia: number, direccion: number): void {
    const obj =
      this.tipo === 'saque'
        ? objetivoSaque(this.equipo, this.serveBox, direccion, potencia)
        : objetivoGolpe(this.equipo, this.anchoPista, direccion, potencia, 'flat');
    this.objetivoX = obj.x;
    this.objetivoY = obj.y;
  }

  /** Pointer down durante la Fase 1: empieza el arrastre pull-back. */
  punteroAbajo(_match: TennisMatch, x: number, y: number): void {
    if (this.fase !== 'apuntar') return;
    this.arrastrando = true;
    this.inicioX = x;
    this.inicioY = y;
    this.punteroX = x;
    this.punteroY = y;
    this.potencia = 0;
    this.direccion = 0;
    this.recalcularObjetivo(0, 0);
  }

  /** Pointer move durante la Fase 1: distancia hacia atrás = potencia, lateral = dirección. */
  punteroMover(_match: TennisMatch, x: number, y: number): void {
    if (this.fase !== 'apuntar' || !this.arrastrando) return;
    this.punteroX = x;
    this.punteroY = y;
    this.potencia = limitar((y - this.inicioY) / FASE_RETRO.ARRASTRE_POTENCIA, 0, 1);
    this.direccion = limitar((x - this.inicioX) / FASE_RETRO.ARRASTRE_DIRECCION, -1, 1);
    this.recalcularObjetivo(this.potencia, this.direccion);
  }

  /** Pointer up durante la Fase 1: fija potencia/dirección y pasa a la Fase 2. */
  punteroArriba(match: TennisMatch, x: number, y: number): boolean {
    if (this.fase !== 'apuntar' || !this.arrastrando) return false;
    this.punteroMover(match, x, y);
    this.arrastrando = false;
    this.potencia = Math.max(FASE_RETRO.POTENCIA_MINIMA, this.potencia);
    this.recalcularObjetivo(this.potencia, this.direccion);
    this.iniciarFase2(match);
    return true;
  }

  /** Cancelación del pointer en Fase 1: se queda esperando un nuevo arrastre. */
  cancelarApuntado(_match: TennisMatch): void {
    if (this.fase !== 'apuntar') return;
    this.arrastrando = false;
    this.potencia = 0;
    this.direccion = 0;
    this.recalcularObjetivo(0, 0);
  }

  /**
   * Inicializa la vista local de Fase 1 en online: siempre se apunta hacia arriba
   * en la pantalla (el invitado ya recibe los snapshots girados 180°).
   */
  iniciarFaseVisual(
    tipo: TipoJugadaFase,
    serveBox: 'deuce' | 'ad',
    mediaPistaX: number,
    equipoActor: 0 | 1,
  ): void {
    this.fase = 'apuntar';
    this.tipo = tipo;
    this.equipo = 0;
    this.equipoActor = equipoActor;
    this.arrastrando = false;
    this.inicioX = 0.5;
    this.inicioY = 0.8;
    this.punteroX = 0.5;
    this.punteroY = 0.8;
    this.potencia = 0;
    this.direccion = 0;
    this.progreso = 0;
    this.duracion = FASE_RETRO.DURACION_IMPACTO;
    this.factorRadio = 1;
    this.factorVelocidad = 1;
    this.clutch = false;
    this.anchoPista = mediaPistaX;
    this.serveBox = serveBox;
    this.impactoArrastrando = false;
    this.impactoInicioX = 0;
    this.impactoInicioY = 0;
    this.impactoBola = null;
    this.puntoImpacto = null;
    this.recalcularObjetivo(0, 0);
  }

  /** Cierre de Fase 1 en online: devuelve potencia y dirección visuales para enviarlas al servidor. */
  fijarApuntadoVisual(
    _match: TennisMatch,
    x: number,
    y: number,
  ): { potencia: number; direccion: number } | null {
    if (this.fase !== 'apuntar' || !this.arrastrando) return null;
    this.punteroMover(_match, x, y);
    this.arrastrando = false;
    this.potencia = Math.max(FASE_RETRO.POTENCIA_MINIMA, this.potencia);
    this.recalcularObjetivo(this.potencia, this.direccion);
    return { potencia: this.potencia, direccion: this.direccion };
  }

  /** Servidor online: aplica el apuntado recibido y pasa a Fase 2 (impacto). */
  aplicarApuntado(match: TennisMatch, potencia: number, direccion: number): boolean {
    if (this.fase !== 'apuntar') return false;
    this.arrastrando = false;
    this.potencia = limitar(potencia, 0, 1);
    this.direccion = limitar(direccion, -1, 1);
    this.recalcularObjetivo(this.potencia, this.direccion);
    this.iniciarFase2(match);
    return true;
  }

  /** Cliente online: sincroniza la Fase 2 con la duración y tamaño autoritativos del servidor. */
  prepararImpactoVisual(
    duracion: number,
    factorRadio: number,
    clutch: boolean,
    tipo?: TipoJugadaFase,
  ): void {
    if (tipo) this.tipo = tipo;
    this.fase = 'impacto';
    this.arrastrando = false;
    this.progreso = 0;
    this.duracion = limitar(duracion, FASE_RETRO.DURACION_MIN, FASE_RETRO.DURACION_MAX);
    this.factorRadio = limitar(factorRadio, 0.6, 1.15);
    this.clutch = clutch;
    this.impactoArrastrando = false;
    this.impactoInicioX = 0;
    this.impactoInicioY = 0;
    this.impactoBola = null;
    this.puntoImpacto = null;
    this.recalcularObjetivo(this.potencia, this.direccion);
  }

  /** Servidor online: resuelve la Fase 2 con el efecto recibido (o fallo). */
  resolverImpactoOnline(efecto: ShotType, fallo: boolean): ResultadoFaseGolpe | null {
    if (this.fase !== 'impacto') return null;
    const esSaque = this.tipo === 'saque';
    const shot = fallo ? 'flat' : normalizarEfectoFase(efecto, esSaque);
    const calidad: TimingQuality = fallo ? (esSaque ? 'perfecto' : 'muy_tarde') : 'perfecto';
    return this.construirResultado(shot, fallo, calidad);
  }

  private iniciarFase2(match: TennisMatch): void {
    this.fase = 'impacto';
    this.progreso = 0;
    this.impactoArrastrando = false;
    this.impactoBola = null;
    this.clutch = match.esMomentoClutch();
    // En presión la bola grande se nota más rápida y pequeña; Focus compensa ambos.
    const velocidadBase = match.getFactorVelocidadClutch(this.equipo);
    const radioBase = match.getFactorRadioClutch(this.equipo);
    this.factorVelocidad = this.clutch
      ? limitar(1 + (velocidadBase - 1) * 6, 0.65, 1.55)
      : 1;
    this.factorRadio = this.clutch
      ? limitar(1 - (1 - radioBase) * 2.2, 0.78, 1.06)
      : 1;
    const duracion = FASE_RETRO.DURACION_IMPACTO / Math.max(0.5, this.factorVelocidad);
    this.duracion = limitar(duracion, FASE_RETRO.DURACION_MIN, FASE_RETRO.DURACION_MAX);
  }

  /** Pointer down en Fase 2: solo cuenta si cae sobre la bola grande. */
  impactoAbajo(x: number, y: number, bola: BolaGrandeGeometria): boolean {
    if (this.fase !== 'impacto' || this.impactoArrastrando) return false;
    const radio = Math.max(0.0001, bola.r);
    const dxRel = (x - bola.x) / radio;
    const dyRel = (y - bola.y) / (radio * bola.aspecto);
    if (Math.hypot(dxRel, dyRel) > FASE_RETRO.TOCAR_MARGEN) return false;
    this.impactoArrastrando = true;
    this.impactoInicioX = x;
    this.impactoInicioY = y;
    this.impactoBola = { ...bola };
    this.puntoImpacto = { x, y };
    return true;
  }

  /** Pointer up en Fase 2: decide efecto por zona o swipe up y resuelve el golpe. */
  impactoSoltar(x: number, y: number): ResultadoFaseGolpe | null {
    if (this.fase !== 'impacto' || !this.impactoArrastrando || !this.impactoBola) return null;
    const bola = this.impactoBola;
    const esSaque = this.tipo === 'saque';
    let shot: ShotType;
    if (esSwipeArriba(this.impactoInicioX, this.impactoInicioY, x, y)) {
      shot = esSaque ? 'topspin' : 'lob';
    } else {
      const radio = Math.max(0.0001, bola.r);
      const dxRel = (this.impactoInicioX - bola.x) / radio;
      const dyRel = (this.impactoInicioY - bola.y) / (radio * bola.aspecto);
      const zona = zonaBolaGrande(dxRel, dyRel);
      shot = efectoDesdeZona(zona, esSaque);
    }
    this.impactoArrastrando = false;
    this.impactoBola = null;
    return this.construirResultado(shot, false, 'perfecto');
  }

  impactoCancelar(): void {
    this.impactoArrastrando = false;
    this.impactoBola = null;
    this.puntoImpacto = null;
  }

  /** Avanza la bola grande; si llega al punto de impacto sin tocarla, resuelve como fallo. */
  impactoActualizar(dt: number): ResultadoFaseGolpe | null {
    if (this.fase !== 'impacto') return null;
    if (this.impactoArrastrando) return null;
    if (dt > 0) {
      this.progreso = Math.min(1, this.progreso + dt / Math.max(0.05, this.duracion));
    }
    if (this.progreso < 1) return null;
    // En el saque un despiste no provoca falta injusta: sale un saque plano seguro.
    if (this.tipo === 'saque') return this.construirResultado('flat', true, 'perfecto');
    return this.construirResultado('flat', true, 'muy_tarde');
  }

  private construirResultado(
    shot: ShotType,
    fallo: boolean,
    calidad: TimingQuality,
  ): ResultadoFaseGolpe {
    const esSaque = this.tipo === 'saque';
    const objetivo = esSaque
      ? objetivoSaque(this.equipo, this.serveBox, this.direccion, this.potencia)
      : objetivoGolpe(this.equipo, this.anchoPista, this.direccion, this.potencia, shot);
    const resultado: ResultadoFaseGolpe = {
      tipo: this.tipo,
      shot,
      aimX: objetivo.x,
      aimY: objetivo.y,
      potencia: this.potencia,
      calidad,
      fallo,
    };
    if (esSaque) {
      resultado.saqueObjetivoX = objetivo.x;
      resultado.saqueObjetivoY = objetivo.y;
    }
    this.fase = 'en_juego';
    this.arrastrando = false;
    this.impactoArrastrando = false;
    this.impactoBola = null;
    this.progreso = 0;
    return resultado;
  }

  /** Cancela el gesto activo (p. ej. al pausar) sin abandonar la fase actual. */
  cancelarGesto(): void {
    if (this.fase === 'apuntar') {
      this.arrastrando = false;
    } else if (this.fase === 'impacto') {
      this.impactoCancelar();
    }
  }
}
