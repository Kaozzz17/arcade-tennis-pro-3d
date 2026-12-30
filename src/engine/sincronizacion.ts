import type { TennisMatch } from './partido';
import type {
  ActorRed,
  ActorState,
  EventoRed,
  GameInputState,
  SnapshotPartido,
} from '../types/game';

function limitar(valor: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, valor));
}

function interpolar(a: number, b: number, alpha: number): number {
  return a + (b - a) * alpha;
}

function crearActorRed(actor: ActorState): ActorRed {
  return {
    id: actor.id,
    x: actor.x,
    y: actor.y,
    vx: actor.vx,
    vy: actor.vy,
    facing: actor.facing,
    stamina: actor.stamina,
    con: actor.con,
    charge: actor.charge,
    charging: actor.charging,
    chargeShotType: actor.chargeShotType,
    isPowerShot: actor.isPowerShot,
    swingTimer: actor.swingTimer,
    swingType: actor.swingType,
    swingQuality: actor.swingQuality,
    diveTimer: actor.diveTimer,
    diveDirX: actor.diveDirX,
    diveDirY: actor.diveDirY,
    slideTimer: actor.slideTimer,
    splitStepTimer: actor.splitStepTimer,
    hitCooldown: actor.hitCooldown,
    celebrationTimer: actor.celebrationTimer,
    offBalance: actor.offBalance,
    serveVolleyArmed: actor.serveVolleyArmed,
  };
}

/**
 * Extrae un snapshot serializable del estado autoritativo del partido (Host).
 * No incluye referencias internas ni funciones: solo datos planos clonables.
 */
export function crearSnapshotPartido(
  match: TennisMatch,
  eventos: readonly EventoRed[],
): SnapshotPartido {
  return {
    fase: match.phase,
    phaseTimer: match.phaseTimer,
    hitstopTimer: match.hitstopTimer,
    slowMoTimer: match.slowMoTimer,
    cameraShake: match.cameraShake,
    flashTimer: match.flashTimer,
    rallyHits: match.rallyHits,
    elapsedSec: match.elapsedSec,
    serveAimOffset: match.serveAimOffset,
    serveTimingPhase: match.serveTimingPhase,
    serveTossActive: match.serveTossActive,
    serveTossTime: match.serveTossTime,
    pelota: structuredClone(match.ball),
    actores: match.actors.map(crearActorRed),
    marcador: structuredClone(match.score),
    estadisticas: structuredClone(match.stats),
    marcas: match.marks.map((m) => ({ ...m })),
    hawkeye: { ...match.hawkeye },
    ultimaDecision: match.lastCall ? structuredClone(match.lastCall) : null,
    timingHud: { ...match.timingHud },
    ultimoTiming: { ...match.ultimoTiming },
    netRipple: { ...match.netRipple },
    eventos: eventos.map((ev) => ({ ...ev })),
  };
}

function aplicarActorRed(actor: ActorState, datos: ActorRed): void {
  actor.vx = datos.vx;
  actor.vy = datos.vy;
  actor.stamina = datos.stamina;
  actor.con = datos.con;
  actor.charge = datos.charge;
  actor.charging = datos.charging;
  actor.chargeShotType = datos.chargeShotType;
  actor.isPowerShot = datos.isPowerShot;
  actor.swingTimer = datos.swingTimer;
  actor.swingType = datos.swingType;
  actor.swingQuality = datos.swingQuality;
  actor.diveTimer = datos.diveTimer;
  actor.diveDirX = datos.diveDirX;
  actor.diveDirY = datos.diveDirY;
  actor.slideTimer = datos.slideTimer;
  actor.splitStepTimer = datos.splitStepTimer;
  actor.hitCooldown = datos.hitCooldown;
  actor.celebrationTimer = datos.celebrationTimer;
  actor.offBalance = datos.offBalance;
  actor.serveVolleyArmed = datos.serveVolleyArmed;
}

/**
 * Aplica un snapshot del Host sobre el partido local del Invitado.
 * Si recibe el snapshot anterior y un alpha (0..1), interpola posiciones de pelota y actores
 * para un render suave entre paquetes de red.
 */
export function aplicarSnapshotPartido(
  match: TennisMatch,
  snapshot: SnapshotPartido,
  previo: SnapshotPartido | null,
  alpha: number,
): void {
  const t = limitar(alpha, 0, 1);

  match.phase = snapshot.fase;
  match.phaseTimer = snapshot.phaseTimer;
  match.hitstopTimer = snapshot.hitstopTimer;
  match.slowMoTimer = snapshot.slowMoTimer;
  match.cameraShake = snapshot.cameraShake;
  match.flashTimer = snapshot.flashTimer;
  match.rallyHits = snapshot.rallyHits;
  match.elapsedSec = snapshot.elapsedSec;
  match.serveAimOffset = snapshot.serveAimOffset;
  match.serveTimingPhase = snapshot.serveTimingPhase;
  match.serveTossActive = snapshot.serveTossActive;
  match.serveTossTime = snapshot.serveTossTime;

  Object.assign(match.ball, structuredClone(snapshot.pelota));
  if (previo) {
    match.ball.x = interpolar(previo.pelota.x, snapshot.pelota.x, t);
    match.ball.y = interpolar(previo.pelota.y, snapshot.pelota.y, t);
    match.ball.z = interpolar(previo.pelota.z, snapshot.pelota.z, t);
  }

  for (const datos of snapshot.actores) {
    const actor = match.actors.find((a) => a.id === datos.id);
    if (!actor) continue;
    aplicarActorRed(actor, datos);
    const anterior = previo?.actores.find((a) => a.id === datos.id);
    if (anterior) {
      actor.x = interpolar(anterior.x, datos.x, t);
      actor.y = interpolar(anterior.y, datos.y, t);
      actor.facing = interpolar(anterior.facing, datos.facing, t);
    } else {
      actor.x = datos.x;
      actor.y = datos.y;
      actor.facing = datos.facing;
    }
  }

  Object.assign(match.score, structuredClone(snapshot.marcador));
  Object.assign(match.stats, structuredClone(snapshot.estadisticas));

  match.marks.length = 0;
  for (const marca of snapshot.marcas) {
    match.marks.push({ ...marca });
  }

  Object.assign(match.hawkeye, snapshot.hawkeye);
  match.lastCall = snapshot.ultimaDecision ? structuredClone(snapshot.ultimaDecision) : null;
  Object.assign(match.timingHud, snapshot.timingHud);
  Object.assign(match.ultimoTiming, snapshot.ultimoTiming);
  Object.assign(match.netRipple, snapshot.netRipple);
}

/**
 * Gira 180° el snapshot (x, y -> -x, -y) para que el Invitado lo renderice desde su
 * propio punto de vista: su jugador queda abajo (cerca de cámara) y el Host arriba.
 */
export function espejarSnapshotPartido(snapshot: SnapshotPartido): SnapshotPartido {
  const copia = structuredClone(snapshot);
  const invertirPunto = (p: { x: number; y: number }): void => {
    p.x = -p.x;
    p.y = -p.y;
  };

  copia.pelota.x = -copia.pelota.x;
  copia.pelota.y = -copia.pelota.y;
  copia.pelota.vx = -copia.pelota.vx;
  copia.pelota.vy = -copia.pelota.vy;
  // El efecto lateral (Magnus) también debe invertirse con el eje X.
  copia.pelota.spinX = -copia.pelota.spinX;
  for (const punto of copia.pelota.trail) invertirPunto(punto);
  if (copia.pelota.firstBouncePos) invertirPunto(copia.pelota.firstBouncePos);

  for (const actor of copia.actores) {
    actor.x = -actor.x;
    actor.y = -actor.y;
    actor.vx = -actor.vx;
    actor.vy = -actor.vy;
    actor.diveDirX = -actor.diveDirX;
    actor.diveDirY = -actor.diveDirY;
    actor.facing = actor.facing + Math.PI;
  }

  for (const marca of copia.marcas) {
    marca.x = -marca.x;
    marca.y = -marca.y;
    marca.angle = marca.angle + Math.PI;
  }

  copia.hawkeye.x = -copia.hawkeye.x;
  copia.hawkeye.y = -copia.hawkeye.y;
  copia.netRipple.x = -copia.netRipple.x;
  if (copia.ultimaDecision) invertirPunto(copia.ultimaDecision.pos);
  for (const ev of copia.eventos) {
    if (typeof ev.x === 'number') ev.x = -ev.x;
    if (typeof ev.y === 'number') ev.y = -ev.y;
  }
  return copia;
}

/** Devuelve una copia de la entrada con los flancos de pulsación ya consumidos. */
export function sinBordesEntrada(input: GameInputState): GameInputState {
  return {
    ...input,
    flatPressed: false,
    topspinPressed: false,
    slicePressed: false,
    lobPressed: false,
    specialPressed: false,
    divePressed: false,
    orderPressed: false,
    cameraPressed: false,
    challengePressed: false,
    mutePressed: false,
    pausePressed: false,
    flatReleased: false,
    topspinReleased: false,
    sliceReleased: false,
    lobReleased: false,
    anyConfirmPressed: false,
  };
}

/** Generador pseudoaleatorio determinista (mulberry32) a partir de una semilla entera. */
export function crearRngSemilla(semilla: number): () => number {
  let estado = (semilla >>> 0) || 1;
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
