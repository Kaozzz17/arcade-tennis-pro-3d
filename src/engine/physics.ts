import { COURT, SHOT_PROFILES, SURFACES } from '../core/constants';
import type { BallState, MatchMode, ShotType, SurfaceId } from '../types/game';

export interface BounceEvent {
  x: number;
  y: number;
  speed: number;
  inBounds: boolean;
  distCm: number;
  side: 0 | 1;
}

export interface NetEvent {
  hit: boolean;
  clippedTop: boolean;
  x: number;
  z: number;
}

export interface StepBallResult {
  bounces: BounceEvent[];
  netEvent: NetEvent | null;
}

export function getNetHeightAt(x: number): number {
  const halfSpan = COURT.DOUBLES_HALF_X + 0.45;
  const clamped = Math.min(1, Math.abs(x) / halfSpan);
  return COURT.NET_HEIGHT_CENTER + (COURT.NET_HEIGHT_POST - COURT.NET_HEIGHT_CENTER) * clamped;
}

export function getShotGravity(shotType: ShotType): number {
  return COURT.GRAVITY * SHOT_PROFILES[shotType].effG;
}

export function getCourtBounds(
  mode: MatchMode,
  isServe: boolean,
  serveBox: 'deuce' | 'ad',
  serveTargetTeam: 0 | 1,
): { minX: number; maxX: number; minY: number; maxY: number } {
  if (isServe) {
    // Team 0 defends y > 0 (near side), Team 1 defends y < 0 (far side)
    if (serveTargetTeam === 1) {
      // Serving toward y < 0 (from Team 0)
      const isDeuce = serveBox === 'deuce';
      return {
        minX: isDeuce ? -COURT.SINGLES_HALF_X : 0,
        maxX: isDeuce ? 0 : COURT.SINGLES_HALF_X,
        minY: -COURT.SERVICE_Y,
        maxY: 0,
      };
    }
    // Serving toward y > 0 (from Team 1)
    const isDeuce = serveBox === 'deuce';
    return {
      minX: isDeuce ? 0 : -COURT.SINGLES_HALF_X,
      maxX: isDeuce ? COURT.SINGLES_HALF_X : 0,
      minY: 0,
      maxY: COURT.SERVICE_Y,
    };
  }

  const halfX = mode === 'doubles' ? COURT.DOUBLES_HALF_X : COURT.SINGLES_HALF_X;
  return {
    minX: -halfX,
    maxX: halfX,
    minY: -COURT.HALF_Y,
    maxY: COURT.HALF_Y,
  };
}

/**
 * Calcula si el bote está dentro considerando el radio de la pelota (ITF: tocar línea es IN)
 * y devuelve la distancia firmada a la línea más cercana en centímetros.
 */
export function evaluateLineCall(
  x: number,
  y: number,
  mode: MatchMode,
  isServe: boolean,
  serveBox: 'deuce' | 'ad',
  serveTargetTeam: 0 | 1,
): { inBounds: boolean; distCm: number } {
  const b = getCourtBounds(mode, isServe, serveBox, serveTargetTeam);
  const tol = COURT.BALL_RADIUS * 0.72;

  const dxIn = Math.min(x - (b.minX - tol), b.maxX + tol - x);
  const dyIn = Math.min(y - (b.minY - tol), b.maxY + tol - y);
  const minMargin = Math.min(dxIn, dyIn);

  return {
    inBounds: minMargin >= 0,
    distCm: Math.round(Math.abs(minMargin) * 1000) / 10,
  };
}

export function stepBallPhysics(
  ball: BallState,
  dt: number,
  surface: SurfaceId,
  mode: MatchMode,
): StepBallResult {
  const bounces: BounceEvent[] = [];
  let netEvent: NetEvent | null = null;

  if (!ball.inPlay) {
    return { bounces, netEvent };
  }

  const surf = SURFACES[surface];
  const g = getShotGravity(ball.shotType);
  const substeps = 4;
  const subDt = dt / substeps;

  for (let s = 0; s < substeps; s += 1) {
    const prevY = ball.y;
    const prevZ = ball.z;

    // Magnus lateral acceleration from spinX (proportional to forward speed)
    const magnusAccelX = ball.spinX * Math.sign(ball.vy || 1) * Math.min(18, Math.abs(ball.vy)) * 0.14;
    const drag = 0.015;

    ball.vx += (magnusAccelX - ball.vx * drag) * subDt;
    ball.vy -= ball.vy * drag * subDt;
    ball.vz -= g * subDt;

    ball.x += ball.vx * subDt;
    ball.y += ball.vy * subDt;
    ball.z += ball.vz * subDt;
    ball.age += subDt;

    // Net plane crossing at y = 0
    if ((prevY > 0 && ball.y <= 0) || (prevY < 0 && ball.y >= 0)) {
      const denom = Math.abs(ball.y - prevY) || 1e-6;
      const t = Math.abs(prevY) / denom;
      const crossX = ball.x - ball.vx * subDt * (1 - t);
      const crossZ = prevZ + (ball.z - prevZ) * t;
      const netH = getNetHeightAt(crossX);

      if (Math.abs(crossX) <= COURT.DOUBLES_HALF_X + 0.5 && crossZ < netH) {
        const clippedTop = crossZ >= netH - 0.14 && Math.abs(ball.vy) > 6;
        ball.netTouched = true;
        if (clippedTop) {
          ball.vy *= 0.62;
          ball.vz = Math.max(2.1, ball.vz * 0.45 + 1.8);
          ball.z = netH + 0.04;
          netEvent = { hit: true, clippedTop: true, x: crossX, z: crossZ };
        } else {
          ball.vy *= -0.18;
          ball.vx *= 0.45;
          ball.vz = Math.min(1.2, Math.abs(ball.vz) * 0.25);
          ball.y = prevY > 0 ? 0.08 : -0.08;
          netEvent = { hit: true, clippedTop: false, x: crossX, z: crossZ };
        }
      }
    }

    // Ground bounce at z = BALL_RADIUS
    if (ball.z <= COURT.BALL_RADIUS && ball.vz < 0) {
      ball.z = COURT.BALL_RADIUS;
      const impactSpeed = Math.hypot(ball.vx, ball.vy, ball.vz);

      // Surface restitution & friction + topspin/backspin effect
      const spinBounceMod = 1 + ball.spinY * 0.08;
      ball.vz = Math.abs(ball.vz) * surf.restitution * spinBounceMod;
      const speedKick = surf.friction + ball.spinY * 0.06;
      ball.vx *= Math.min(1.06, Math.max(0.7, speedKick));
      ball.vy *= Math.min(1.08, Math.max(0.7, speedKick));
      // Lateral kick from slice/special spinX on bounce
      ball.vx += ball.spinX * 0.52 * (ball.vy >= 0 ? 1 : -1);
      ball.spinX *= 0.62;
      ball.spinY *= 0.68;

      const side: 0 | 1 = ball.y >= 0 ? 0 : 1;
      const call = evaluateLineCall(
        ball.x,
        ball.y,
        mode,
        ball.serveActive && ball.totalBounces === 0,
        ball.serveBox,
        ball.serveTargetTeam,
      );

      ball.totalBounces += 1;
      ball.bouncesOnSide[side] += 1;

      if (!ball.firstBouncePos) {
        ball.firstBouncePos = {
          x: ball.x,
          y: ball.y,
          inBounds: call.inBounds,
          distCm: call.distCm,
          team: side,
        };
      }

      bounces.push({
        x: ball.x,
        y: ball.y,
        speed: impactSpeed,
        inBounds: call.inBounds,
        distCm: call.distCm,
        side,
      });

      if (Math.abs(ball.vz) < 1.1) {
        ball.vz = 0;
        ball.vx *= 0.85;
        ball.vy *= 0.85;
      }
    }
  }

  return { bounces, netEvent };
}

export interface SolvedTrajectory {
  vx: number;
  vy: number;
  vz: number;
  flightTime: number;
  speedKmh: number;
}

/**
 * Calcula una trayectoria balística determinista con compensación Magnus para alcanzar (targetX, targetY)
 * superando la red con al menos MIN_CLEAR_Y de margen.
 */
export function solveBallisticShot(params: {
  startX: number;
  startY: number;
  startZ: number;
  targetX: number;
  targetY: number;
  shotType: ShotType;
  spinX: number;
  speedScale?: number;
}): SolvedTrajectory {
  const profile = SHOT_PROFILES[params.shotType];
  const g = getShotGravity(params.shotType);
  const dx = params.targetX - params.startX;
  const dy = params.targetY - params.startY;
  const dist = Math.max(2.0, Math.hypot(dx, dy));

  const speed = Math.max(8.5, profile.speed * (params.speedScale ?? 1));
  let flightTime = dist / speed;

  // Ensure sufficient vertical apex to clear net comfortably
  const crossingNet = params.startY * params.targetY < 0;
  if (crossingNet) {
    const tNet = Math.abs(params.startY) / Math.max(0.01, Math.abs(dy));
    const netX = params.startX + dx * tNet;
    const minNetZ = getNetHeightAt(netX) + COURT.MIN_CLEAR_Y + (params.shotType === 'lob' ? 2.4 : 0);

    const calcVz = (T: number): number => (0 - params.startZ + 0.5 * g * T * T) / T;
    const calcZAtNet = (T: number): number => {
      const vz0 = calcVz(T);
      const tAbs = T * tNet;
      return params.startZ + vz0 * tAbs - 0.5 * g * tAbs * tAbs;
    };

    let guard = 0;
    while (calcZAtNet(flightTime) < minNetZ && guard < 24) {
      flightTime *= 1.06;
      guard += 1;
    }
  }

  // Compensate slightly for Magnus lateral drift so the ball lands where aimed
  const vyApprox = dy / flightTime;
  const magnusDrift =
    0.5 *
    params.spinX *
    Math.sign(vyApprox || 1) *
    Math.min(18, Math.abs(vyApprox)) *
    0.14 *
    flightTime *
    flightTime;

  const vx = (dx - magnusDrift) / flightTime;
  const vy = dy / flightTime;
  const vz = Math.max(
    params.shotType === 'smash' ? -6.5 : 0.6,
    (COURT.BALL_RADIUS - params.startZ + 0.5 * g * flightTime * flightTime) / flightTime +
      (params.shotType === 'lob' ? 0.55 : 0),
  );

  const launchSpeed = Math.hypot(vx, vy, vz);
  // Scale to realistic ATP km/h presentation
  const speedKmh = Math.min(238, Math.max(58, Math.round(launchSpeed * 5.65)));

  return { vx, vy, vz, flightTime, speedKmh };
}

export interface PredictedLanding {
  x: number;
  y: number;
  time: number;
  bounceX: number;
  bounceY: number;
  bounceTime: number;
  hitNet: boolean;
}

/**
 * Predice el bote y el punto de intercepción exacto simulando efecto Magnus y fricción de superficie.
 */
export function predictBallLanding(
  ball: BallState,
  surface: SurfaceId,
  maxTime = 3.2,
  interceptY?: number,
): PredictedLanding {
  const surf = SURFACES[surface];
  const g = getShotGravity(ball.shotType);
  const dt = 0.016;
  const steps = Math.ceil(maxTime / dt);

  let x = ball.x;
  let y = ball.y;
  let z = ball.z;
  let vx = ball.vx;
  let vy = ball.vy;
  let vz = ball.vz;
  let spinX = ball.spinX;
  let spinY = ball.spinY;
  let hitNet = false;

  let bounceX = x;
  let bounceY = y;
  let bounceTime = maxTime;
  let bounced = false;
  let interceptX = x;
  let interceptTime = maxTime;
  let intercepted = false;

  for (let i = 1; i <= steps; i += 1) {
    const t = i * dt;
    const prevY = y;

    const magnusAccelX = spinX * Math.sign(vy || 1) * Math.min(18, Math.abs(vy)) * 0.14;
    const drag = 0.015;
    vx += (magnusAccelX - vx * drag) * dt;
    vy -= vy * drag * dt;
    vz -= g * dt;

    x += vx * dt;
    y += vy * dt;
    z += vz * dt;

    if (!hitNet && ((prevY > 0 && y <= 0) || (prevY < 0 && y >= 0))) {
      const netH = getNetHeightAt(x);
      if (Math.abs(x) <= COURT.DOUBLES_HALF_X + 0.5 && z < netH - 0.12) {
        hitNet = true;
      }
    }

    if (z <= COURT.BALL_RADIUS && vz < 0) {
      z = COURT.BALL_RADIUS;
      if (!bounced) {
        bounced = true;
        bounceX = x;
        bounceY = y;
        bounceTime = t;
      }
      vz = Math.abs(vz) * surf.restitution * (1 + spinY * 0.08);
      const kick = surf.friction + spinY * 0.06;
      vx *= Math.min(1.06, Math.max(0.7, kick));
      vy *= Math.min(1.08, Math.max(0.7, kick));
      vx += spinX * 0.52 * (vy >= 0 ? 1 : -1);
      spinX *= 0.62;
      spinY *= 0.68;
    }

    if (!intercepted && interceptY !== undefined) {
      const crossed = (prevY <= interceptY && y >= interceptY) || (prevY >= interceptY && y <= interceptY);
      if (crossed) {
        intercepted = true;
        interceptX = x;
        interceptTime = t;
      }
    }

    if (bounced && (intercepted || interceptY === undefined)) {
      break;
    }
  }

  return {
    x: intercepted ? interceptX : bounceX,
    y: intercepted ? (interceptY ?? bounceY) : bounceY,
    time: intercepted ? interceptTime : bounceTime,
    bounceX,
    bounceY,
    bounceTime,
    hitNet,
  };
}
