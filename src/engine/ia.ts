import { COURT, DIFF_MODS, ESTAMINA } from '../core/constants';
import { balanceDebug } from '../core/debug';
import type {
  ActorState,
  ArquetipoIA,
  BallState,
  DifficultyId,
  DoublesOrder,
  MatchMode,
  ShotType,
  SurfaceId,
} from '../types/game';
import { evaluateLineCall, predictBallLanding } from './physics';

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Energía real del jugador: amarillo (stamina < 55) rinde al 75 % y rojo (< 25) al 50 %
 * en potencia, velocidad y efecto. Por encima del umbral rinde al 100 %.
 */
export function getEnergyFactor(stamina: number): number {
  const s = Number.isFinite(stamina) ? clamp(stamina, 0, ESTAMINA.MAX) : ESTAMINA.MAX;
  if (s < ESTAMINA.UMBRAL_CRITICO) return 0.5;
  if (s < ESTAMINA.UMBRAL_BAJO) return 0.75;
  return 1;
}

/** El atributo Físico (res) reduce el desgaste y acelera la recuperación (0.7x–1.3x). */
export function getFitnessFactor(res: number): number {
  const r = Number.isFinite(res) ? clamp(res, 0.2, 1.25) : 0.65;
  return 0.7 + 0.5 * r;
}

/**
 * Factor de precisión combinado teniendo en cuenta la estadística del jugador,
 * la fatiga (< 55% stamina penaliza precisión y movilidad) y el desequilibrio postural.
 */
export function getPrecisionFactor(actor: Pick<ActorState, 'stats' | 'stamina' | 'offBalance'>): number {
  const basePre = Number.isFinite(actor.stats.pre) ? clamp(actor.stats.pre, 0.2, 1.25) : 0.6;
  const stamina = Number.isFinite(actor.stamina) ? clamp(actor.stamina, 0, ESTAMINA.MAX) : ESTAMINA.MAX;
  const fatiguePenalty =
    stamina < ESTAMINA.UMBRAL_BAJO
      ? ((ESTAMINA.UMBRAL_BAJO - stamina) / ESTAMINA.UMBRAL_BAJO) *
        ESTAMINA.PENALIZACION_PRECISION_MAX
      : 0;
  const posturePenalty = clamp(actor.offBalance ?? 0, 0, 1) * 0.22;
  const energia = getEnergyFactor(stamina);
  return clamp(basePre * (1 - fatiguePenalty - posturePenalty) * (0.78 + 0.22 * energia), 0.28, 1.2);
}

export function getMobilityFactor(actor: Pick<ActorState, 'stats' | 'stamina' | 'difficulty'>): number {
  const diff = DIFF_MODS[actor.difficulty];
  const vel = Number.isFinite(actor.stats.vel) ? clamp(actor.stats.vel, 0.2, 1.25) : 0.65;
  const stamina = Number.isFinite(actor.stamina) ? clamp(actor.stamina, 0, ESTAMINA.MAX) : ESTAMINA.MAX;
  const staminaPenalty =
    stamina < ESTAMINA.UMBRAL_BAJO
      ? ((ESTAMINA.UMBRAL_BAJO - stamina) / ESTAMINA.UMBRAL_BAJO) *
        ESTAMINA.PENALIZACION_MOVILIDAD_MAX
      : 0;
  void staminaPenalty;
  // La energía real ya aplica -25% (amarillo) / -50% (rojo) de forma directa.
  const energia = getEnergyFactor(stamina);
  return clamp((0.68 + vel * 0.52) * diff.speed * energia, 0.3, 1.55);
}

export interface AIDecision {
  targetX: number;
  targetY: number;
  aimX: number;
  aimY: number;
  shotType: ShotType;
  shouldSwing: boolean;
  sprint: boolean;
}

/**
 * Patrones históricos del jugador (nunca la intención actual: solo lo ya golpeado).
 * La IA los usa para anticipar porcentualmente cuando la dificultad tiene IQ suficiente.
 */
export interface ScoutingJugador {
  direccionPreferida: -1 | 0 | 1;
  tipoPreferido: ShotType | null;
  muestras: number;
}

export function inferirArquetipo(actor: {
  style: ActorState['style'];
  arquetipo?: ArquetipoIA;
  stats: ActorState['stats'];
}): ArquetipoIA {
  if (actor.arquetipo) return actor.arquetipo;
  switch (actor.style) {
    case 'pegador':
      return 'canonero';
    case 'defensivo':
      return actor.stats.vel >= 0.84 ? 'velocista' : 'muro';
    case 'sacador':
      return 'sacador_volea';
    case 'jefe':
      return 'jefe';
    default:
      return 'mago';
  }
}

export function getBaseHomePosition(
  actor: ActorState,
  mode: MatchMode,
  order: DoublesOrder,
): { x: number; y: number } {
  const sideSign = actor.team === 0 ? 1 : -1;
  if (mode === 'singles') {
    const arquetipo = inferirArquetipo(actor);
    const styleOffset =
      arquetipo === 'sacador_volea'
        ? -1.4
        : arquetipo === 'muro' || arquetipo === 'velocista'
          ? 0.6
          : arquetipo === 'mago'
            ? 0.15
            : 0;
    return {
      x: 0,
      y: sideSign * (COURT.HALF_Y - 1.25 + styleOffset),
    };
  }

  const laneX = actor.doublesSide === 'deuce' ? (actor.team === 0 ? 2.1 : -2.1) : actor.team === 0 ? -2.1 : 2.1;
  if (order === 'net') {
    return { x: laneX * 0.85, y: sideSign * 2.9 };
  }
  if (order === 'defend') {
    return { x: laneX * 0.72, y: sideSign * (COURT.HALF_Y - 0.55) };
  }
  return { x: laneX, y: sideSign * (COURT.HALF_Y - 1.45) };
}

export function decideAIAction(params: {
  actor: ActorState;
  teammates: ActorState[];
  opponents: ActorState[];
  ball: BallState;
  surface: SurfaceId;
  mode: MatchMode;
  rng?: () => number;
  scouting?: ScoutingJugador;
}): AIDecision {
  const { actor, teammates, opponents, ball, surface, mode } = params;
  const rng = params.rng ?? Math.random;
  const diff: { speed: number; delay: number; error: number; iq: number; reach: number } =
    DIFF_MODS[actor.difficulty as DifficultyId] ?? DIFF_MODS.pro;
  const arquetipo = inferirArquetipo(actor);

  const sideSign = actor.team === 0 ? 1 : -1;
  const ballComingToMySide =
    ball.inPlay &&
    ball.lastTeam !== actor.team &&
    (actor.team === 0 ? ball.vy > 0.25 : ball.vy < -0.25);

  const effectiveOrder: DoublesOrder =
    mode === 'doubles' && actor.team === 0 ? actor.aiOrder : actor.style === 'sacador' ? 'net' : 'back';

  const home = getBaseHomePosition(actor, mode, effectiveOrder);
  let targetX = home.x;
  let targetY = home.y;
  let shouldSwing = false;
  let sprint = false;
  let shotType: ShotType = actor.style === 'pegador' ? 'flat' : 'topspin';

  if (ballComingToMySide) {
    const desiredInterceptY =
      effectiveOrder === 'net' ? sideSign * 3.1 : sideSign * (COURT.HALF_Y - 1.4);
    const pred = predictBallLanding(ball, surface, 2.8, desiredInterceptY);
    // Si el golpe rival va claramente fuera o a la red, se deja pasar: no se regala un golpe imposible.
    const antesDelBote = ball.totalBounces === 0;
    const landing = evaluateLineCall(
      pred.bounceX,
      pred.bounceY,
      mode,
      ball.serveActive && antesDelBote,
      ball.serveBox,
      ball.serveTargetTeam,
    );
    const bolaFuera = antesDelBote && !landing.inBounds;
    const bolaRed = antesDelBote && pred.hitNet;

    // Choose who chases the ball in doubles
    let assignedToMe = !bolaFuera && !bolaRed;
    if (assignedToMe && mode === 'doubles' && teammates.length > 0) {
      const myDist = Math.hypot(actor.x - pred.bounceX, actor.y - pred.bounceY);
      for (const mate of teammates) {
        if (mate.id === actor.id) continue;
        const mateDist = Math.hypot(mate.x - pred.bounceX, mate.y - pred.bounceY);
        if (mateDist + 0.65 < myDist && mate.controller === 'ai') {
          assignedToMe = false;
        }
      }
    }

    if (assignedToMe) {
      // If ball bounces short, step inside baseline
      const useBounce =
        (actor.team === 0 && pred.bounceY < COURT.HALF_Y - 0.5 && pred.bounceY > 0.5) ||
        (actor.team === 1 && pred.bounceY > -(COURT.HALF_Y - 0.5) && pred.bounceY < -0.5);

      if (effectiveOrder === 'net' && pred.bounceY * sideSign > 5.8) {
        targetX = pred.x;
        targetY = pred.y;
      } else if (useBounce) {
        targetX = pred.bounceX;
        targetY = pred.bounceY + sideSign * (actor.style === 'defensivo' ? 1.5 : 0.85);
      } else {
        targetX = pred.x;
        targetY = clamp(pred.y, -COURT.HALF_Y - 2.6, COURT.HALF_Y + 2.6);
      }

      // Lectura de patrones ya golpeados por el rival: la IA se inclina hacia su lado
      // preferido y ajusta la altura de espera, pero no conoce el botón antes del golpe.
      const scouting = params.scouting;
      if (scouting && scouting.muestras >= 2) {
        const peso = diff.iq * Math.min(1, scouting.muestras / 5);
        targetX += scouting.direccionPreferida * 1.25 * peso;
        if (scouting.tipoPreferido === 'drop') targetY += sideSign * 1.15 * peso;
        else if (scouting.tipoPreferido === 'lob') targetY -= sideSign * 0.9 * peso;
      }

      const distToBall = Math.hypot(ball.x - actor.x, ball.y - actor.y);
      const distToTarget = Math.hypot(targetX - actor.x, targetY - actor.y);
      const umbralSprint = arquetipo === 'velocista' ? 2.1 : 3.2;
      sprint = distToTarget > umbralSprint && actor.stamina > 25;

      const reachable = distToBall <= diff.reach * 1.06 && ball.z <= 2.95;
      const rightDepth = ball.y * sideSign > 0.8;
      if (reachable && rightDepth && actor.hitCooldown <= 0) {
        shouldSwing = true;
      }
    }
  } else {
    // Track gently toward opponent horizontal position
    if (opponents.length > 0) {
      targetX = clamp(home.x + (ball.x - home.x) * 0.22, -COURT.DOUBLES_HALF_X, COURT.DOUBLES_HALF_X);
    }
  }

  // Pick tactical shot and aim based on precision, fatigue, and style
  const preFactor = getPrecisionFactor(actor);
  const halfX = mode === 'doubles' ? COURT.DOUBLES_HALF_X : COURT.SINGLES_HALF_X;
  const oppSideSign = actor.team === 0 ? -1 : 1;

  const primaryOpp = opponents[0];
  let aimX = (rng() * 2 - 1) * halfX * 0.62;
  let aimY = oppSideSign * (COURT.HALF_Y - 1.8 - rng() * 2.2);

  if (primaryOpp) {
    // Target open court away from opponent based on IQ
    if (rng() < diff.iq) {
      aimX = primaryOpp.x >= 0 ? -halfX * (0.58 + rng() * 0.26) : halfX * (0.58 + rng() * 0.26);
    }
    const oppDeep = Math.abs(primaryOpp.y) > COURT.HALF_Y - 2.2;
    const oppAtNet = Math.abs(primaryOpp.y) < 5.0;
    const scouting = params.scouting;
    const leePatron = Boolean(scouting && scouting.muestras >= 3 && rng() < diff.iq * 0.7);

    if (ball.z > 2.05 && Math.abs(actor.y) < COURT.HALF_Y * 0.56) {
      shotType = 'smash';
      aimY = oppSideSign * 6.8;
    } else if (actor.con >= COURT.SPECIAL_COST && arquetipo === 'jefe' && rng() < 0.28) {
      shotType = 'special';
    } else if (oppAtNet && rng() < 0.34 + diff.iq * 0.34) {
      // Passing o globo cuando el rival sube a la red: dos respuestas con contra distinta.
      const prefiereGlobo =
        arquetipo === 'muro' || arquetipo === 'mago' || (leePatron && scouting?.tipoPreferido === 'lob');
      shotType = prefiereGlobo && rng() < 0.56 ? 'lob' : 'passing';
      if (shotType === 'lob') {
        aimY = oppSideSign * (COURT.HALF_Y - 1.4);
      } else {
        aimX = primaryOpp.x >= 0 ? halfX * (0.68 + rng() * 0.2) : -halfX * (0.72 + rng() * 0.18);
        aimY = oppSideSign * (COURT.HALF_Y - 3.2);
      }
    } else if (oppDeep && arquetipo !== 'muro' && rng() < 0.16 * diff.iq) {
      shotType = 'drop';
      aimY = oppSideSign * 3.1;
    } else if (Math.abs(actor.y) < COURT.HALF_Y * 0.33 && ball.totalBounces === 0) {
      shotType = 'volley';
      aimY = oppSideSign * 6.5;
    } else if (arquetipo === 'mago') {
      // Mago del efecto: construye con cortados, dejadas y liftados con ángulo.
      const r = rng();
      if (r < 0.36) {
        shotType = 'slice';
      } else if (r < 0.52 && oppDeep) {
        shotType = 'drop';
        aimY = oppSideSign * 3.0;
      } else {
        shotType = 'topspin';
        if (rng() < diff.iq * 0.5) aimX = (aimX >= 0 ? 1 : -1) * halfX * (0.7 + rng() * 0.18);
      }
    } else if (arquetipo === 'velocista') {
      // Velocista: peloteo físico, bolas profundas y abiertas para hacer correr al rival.
      const r = rng();
      if (r < 0.28 && oppDeep) {
        shotType = 'drop';
        aimY = oppSideSign * 3.2;
      } else if (r < 0.46 && oppAtNet) {
        shotType = 'passing';
      } else {
        shotType = r < 0.74 ? 'topspin' : 'flat';
        aimX = (primaryOpp.x >= 0 ? -1 : 1) * halfX * (0.66 + rng() * 0.2);
      }
    } else if (arquetipo === 'muro' && rng() < 0.42) {
      shotType = rng() < 0.72 ? 'slice' : 'lob';
      if (shotType === 'lob') aimY = oppSideSign * (COURT.HALF_Y - 1.5);
    } else if (arquetipo === 'canonero' && rng() < 0.58) {
      shotType = 'flat';
    } else if (arquetipo === 'sacador_volea' && rng() < 0.3) {
      shotType = rng() < 0.5 ? 'slice' : 'volley';
    } else {
      shotType = rng() < 0.68 ? 'topspin' : 'flat';
    }
  }

  // Apply precision/fatigue dispersion error
  const errorSpread = (diff.error * balanceDebug.errorIA * 1.08) / Math.max(0.45, preFactor);
  aimX = clamp(aimX + (rng() * 2 - 1) * errorSpread * 0.55, -halfX - 0.38, halfX + 0.38);
  aimY = clamp(
    aimY + (rng() * 2 - 1) * errorSpread * 0.55,
    oppSideSign === -1 ? -COURT.HALF_Y - 0.45 : 2.1,
    oppSideSign === -1 ? -2.1 : COURT.HALF_Y + 0.45,
  );

  // Guard net/side runoffs
  targetX = clamp(targetX, -COURT.DOUBLES_HALF_X - 2.8, COURT.DOUBLES_HALF_X + 2.8);
  targetY =
    actor.team === 0
      ? clamp(targetY, 1.15, COURT.HALF_Y + 4.4)
      : clamp(targetY, -COURT.HALF_Y - 4.4, -1.15);

  return {
    targetX,
    targetY,
    aimX,
    aimY,
    shotType,
    shouldSwing,
    sprint,
  };
}
