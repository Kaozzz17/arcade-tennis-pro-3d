import { COURT, FISICA_BOLA, SHOT_PROFILES, SURFACES } from '../core/constants';
import { balanceDebug } from '../core/debug';
import type {
  BallState,
  MatchMode,
  MutadoresPartido,
  ShotType,
  SurfaceConfig,
  SurfaceId,
} from '../types/game';

// Mutadores de física (partido rápido). Como solo hay un partido activo a la vez,
// se configuran al construir el motor y los comparten simulación, solver e IA.
let gravedadMutador = 1;
let radioBolaMutador: number = COURT.BALL_RADIUS;
let factorRadioPresion = 1;

export function configurarMutadoresFisica(mutadores?: MutadoresPartido): void {
  gravedadMutador = mutadores?.gravedadLunar ? 0.42 : 1;
  radioBolaMutador = mutadores?.bolaGigante ? COURT.BALL_RADIUS * 1.85 : COURT.BALL_RADIUS;
  factorRadioPresion = 1;
}

/** Factor de tamaño de bola en puntos clutch (más pequeña); 1 fuera de presión. */
export function configurarFactorRadioPresion(factor: number): void {
  factorRadioPresion = Number.isFinite(factor) ? Math.max(0.7, Math.min(1.2, factor)) : 1;
}

export function getFactorRadioPresion(): number {
  return factorRadioPresion;
}

export function getRadioBola(): number {
  return radioBolaMutador * factorRadioPresion;
}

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
  return COURT.GRAVITY * gravedadMutador * balanceDebug.gravedad * SHOT_PROFILES[shotType].effG;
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
  const tol = getRadioBola() * 0.72;

  const dxIn = Math.min(x - (b.minX - tol), b.maxX + tol - x);
  const dyIn = Math.min(y - (b.minY - tol), b.maxY + tol - y);
  const minMargin = Math.min(dxIn, dyIn);

  return {
    inBounds: minMargin >= 0,
    distCm: Math.round(Math.abs(minMargin) * 1000) / 10,
  };
}

function limitar(valor: number, minimo: number, maximo: number): number {
  return Math.min(maximo, Math.max(minimo, valor));
}

interface AceleracionAire {
  ax: number;
  ay: number;
  az: number;
}

/**
 * Arrastre + Magnus compartidos por la simulación, la predicción y el solver balístico.
 * spinY > 0 (topspin) hunde la bola; spinY < 0 (slice) la sostiene y hace que flote.
 */
function calcularAceleracionAire(
  vx: number,
  vy: number,
  vz: number,
  spinX: number,
  spinY: number,
  gravedad: number,
): AceleracionAire {
  const velocidadAvance = Math.min(FISICA_BOLA.MAGNUS_VELOCIDAD_MAXIMA, Math.hypot(vx, vy));
  const direccionAvance = vy >= 0 ? 1 : -1;
  const magnusLateral = spinX * direccionAvance * velocidadAvance * FISICA_BOLA.MAGNUS_LATERAL;
  const magnusVertical = -spinY * velocidadAvance * FISICA_BOLA.MAGNUS_VERTICAL;
  return {
    ax: magnusLateral - vx * FISICA_BOLA.ARRASTRE_AIRE,
    ay: -vy * FISICA_BOLA.ARRASTRE_AIRE,
    az: -gravedad + magnusVertical - vz * FISICA_BOLA.ARRASTRE_AIRE,
  };
}

function decaerSpinAire(
  dt: number,
  spinX: number,
  spinY: number,
): { spinX: number; spinY: number } {
  return {
    spinX: spinX * Math.max(0, 1 - FISICA_BOLA.DECAIMIENTO_SPIN_AIRE_LATERAL * dt),
    spinY: spinY * Math.max(0, 1 - FISICA_BOLA.DECAIMIENTO_SPIN_AIRE_VERTICAL * dt),
  };
}

interface ResultadoBote {
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinY: number;
}

/**
 * Resuelve el bote con la restitución y fricción de la superficie.
 * El topspin aumenta el bote vertical y el avance; el slice bota más bajo y frena.
 * Nunca se añade energía horizontal: la retención queda limitada a 1.
 */
function calcularBote(
  vx: number,
  vy: number,
  vz: number,
  spinX: number,
  spinY: number,
  surf: SurfaceConfig,
): ResultadoBote {
  const efectoVertical =
    spinY >= 0
      ? spinY * FISICA_BOLA.EFECTO_TOPSPIN_BOTE
      : spinY * FISICA_BOLA.EFECTO_BACKSPIN_BOTE;
  const factorRestitucion = limitar(
    1 + efectoVertical,
    FISICA_BOLA.RESTITUCION_BOTE_EFECTO_MIN,
    FISICA_BOLA.RESTITUCION_BOTE_EFECTO_MAX,
  );
  const retencionHorizontal = limitar(
    surf.friction + spinY * FISICA_BOLA.EFECTO_SPIN_BOTE_HORIZONTAL,
    FISICA_BOLA.RETENCION_BOTE_HORIZONTAL_MIN,
    FISICA_BOLA.RETENCION_BOTE_HORIZONTAL_MAX,
  );
  const direccionAvance = vy >= 0 ? 1 : -1;
  return {
    vx: vx * retencionHorizontal + spinX * FISICA_BOLA.IMPULSO_LATERAL_BOTE * direccionAvance,
    vy: vy * retencionHorizontal,
    vz: Math.abs(vz) * surf.restitution * factorRestitucion,
    spinX: spinX * FISICA_BOLA.DECAIMIENTO_SPIN_BOTE_LATERAL,
    spinY: spinY * FISICA_BOLA.DECAIMIENTO_SPIN_BOTE_VERTICAL,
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
  const substeps = FISICA_BOLA.SUBPASOS_INTEGRACION;
  const subDt = dt / substeps;

  for (let s = 0; s < substeps; s += 1) {
    const prevY = ball.y;
    const prevZ = ball.z;

    const aire = calcularAceleracionAire(ball.vx, ball.vy, ball.vz, ball.spinX, ball.spinY, g);
    ball.vx += aire.ax * subDt;
    ball.vy += aire.ay * subDt;
    ball.vz += aire.az * subDt;

    const giro = decaerSpinAire(subDt, ball.spinX, ball.spinY);
    ball.spinX = giro.spinX;
    ball.spinY = giro.spinY;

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

      if (
        Math.abs(crossX) <= COURT.DOUBLES_HALF_X + FISICA_BOLA.RED_MARGEN_LATERAL &&
        crossZ < netH
      ) {
        const clippedTop =
          crossZ >= netH - FISICA_BOLA.RED_ZONA_CINTA &&
          Math.abs(ball.vy) > FISICA_BOLA.RED_VELOCIDAD_MINIMA_CINTA;
        ball.netTouched = true;
        if (clippedTop) {
          ball.vy *= FISICA_BOLA.RED_CINTA_RESTITUCION_VERTICAL;
          ball.vz = Math.max(
            FISICA_BOLA.RED_CINTA_VELOCIDAD_MINIMA,
            ball.vz * FISICA_BOLA.RED_CINTA_REDIRECCION + FISICA_BOLA.RED_CINTA_EMPUJE,
          );
          ball.z = netH + FISICA_BOLA.RED_CINTA_ALTURA;
          netEvent = { hit: true, clippedTop: true, x: crossX, z: crossZ };
        } else {
          ball.vy *= FISICA_BOLA.RED_GOLPE_RESTITUCION;
          ball.vx *= FISICA_BOLA.RED_GOLPE_RETENCION_LATERAL;
          ball.vz = Math.min(
            FISICA_BOLA.RED_GOLPE_TOPE_FRONTAL,
            Math.abs(ball.vz) * FISICA_BOLA.RED_GOLPE_RETENCION_FRONTAL,
          );
          ball.y = prevY > 0 ? FISICA_BOLA.RED_GOLPE_ALTURA : -FISICA_BOLA.RED_GOLPE_ALTURA;
          netEvent = { hit: true, clippedTop: false, x: crossX, z: crossZ };
        }
      }
    }

    // Ground bounce at z = BALL_RADIUS (o radio mutado por Bola Gigante)
    const radioSuelo = getRadioBola();
    if (ball.z <= radioSuelo && ball.vz < 0) {
      ball.z = radioSuelo;
      const impactSpeed = Math.hypot(ball.vx, ball.vy, ball.vz);

      const bote = calcularBote(ball.vx, ball.vy, ball.vz, ball.spinX, ball.spinY, surf);
      ball.vx = bote.vx;
      ball.vy = bote.vy;
      ball.vz = bote.vz;
      ball.spinX = bote.spinX;
      ball.spinY = bote.spinY;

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

      if (Math.abs(ball.vz) < FISICA_BOLA.VELOCIDAD_REPOSO_VERTICAL) {
        ball.vz = 0;
        ball.vx *= FISICA_BOLA.FRICCION_REPOSO;
        ball.vy *= FISICA_BOLA.FRICCION_REPOSO;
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

interface SimulacionVuelo {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinY: number;
  zEnRed: number | null;
  xEnRed: number | null;
}

/**
 * Integra un vuelo libre con las mismas ecuaciones que stepBallPhysics para que
 * el solver, la predicción y la simulación real coincidan.
 */
function simularVueloLibre(
  inicio: { x: number; y: number; z: number; vx: number; vy: number; vz: number; spinX: number; spinY: number },
  duracion: number,
  gravedad: number,
): SimulacionVuelo {
  const pasos = Math.min(
    FISICA_BOLA.SUBPASOS_SOLVER_MAX,
    Math.max(
      FISICA_BOLA.SUBPASOS_SOLVER_MIN,
      Math.ceil(duracion / FISICA_BOLA.PASO_INTEGRACION_SOLVER),
    ),
  );
  const dt = duracion / pasos;

  let { x, y, z, vx, vy, vz, spinX, spinY } = inicio;
  let zEnRed: number | null = null;
  let xEnRed: number | null = null;

  for (let i = 0; i < pasos; i += 1) {
    const prevX = x;
    const prevY = y;
    const prevZ = z;

    const aire = calcularAceleracionAire(vx, vy, vz, spinX, spinY, gravedad);
    vx += aire.ax * dt;
    vy += aire.ay * dt;
    vz += aire.az * dt;

    const giro = decaerSpinAire(dt, spinX, spinY);
    spinX = giro.spinX;
    spinY = giro.spinY;

    x += vx * dt;
    y += vy * dt;
    z += vz * dt;

    if (zEnRed === null && ((prevY > 0 && y <= 0) || (prevY < 0 && y >= 0))) {
      const denom = Math.abs(y - prevY) || 1e-6;
      const t = Math.abs(prevY) / denom;
      xEnRed = prevX + (x - prevX) * t;
      zEnRed = prevZ + (z - prevZ) * t;
    }
  }

  return { x, y, z, vx, vy, vz, spinX, spinY, zEnRed, xEnRed };
}

interface VelocidadResuelta {
  vx: number;
  vy: number;
  vz: number;
  zEnRed: number | null;
  xEnRed: number | null;
}

function resolverVelocidadParaTiempo(
  params: {
    startX: number;
    startY: number;
    startZ: number;
    targetX: number;
    targetY: number;
    spinX: number;
    spinY: number;
  },
  gravedad: number,
  vuelo: number,
): VelocidadResuelta {
  const dx = params.targetX - params.startX;
  const dy = params.targetY - params.startY;
  let vx = dx / vuelo;
  let vy = dy / vuelo;
  let vz =
    (getRadioBola() - params.startZ + 0.5 * gravedad * vuelo * vuelo) / vuelo;

  let simulacion = simularVueloLibre(
    {
      x: params.startX,
      y: params.startY,
      z: params.startZ,
      vx,
      vy,
      vz,
      spinX: params.spinX,
      spinY: params.spinY,
    },
    vuelo,
    gravedad,
  );

  for (let i = 0; i < FISICA_BOLA.ITERACIONES_SOLVER; i += 1) {
    vx -= (simulacion.x - params.targetX) / vuelo;
    vy -= (simulacion.y - params.targetY) / vuelo;
    vz -= (simulacion.z - getRadioBola()) / vuelo;

    simulacion = simularVueloLibre(
      {
        x: params.startX,
        y: params.startY,
        z: params.startZ,
        vx,
        vy,
        vz,
        spinX: params.spinX,
        spinY: params.spinY,
      },
      vuelo,
      gravedad,
    );
  }

  return {
    vx,
    vy,
    vz,
    zEnRed: simulacion.zEnRed,
    xEnRed: simulacion.xEnRed,
  };
}

/**
 * Calcula una trayectoria determinista con arrastre y Magnus que aterriza en
 * (targetX, targetY) superando la red con el margen arcClear del perfil de golpe.
 */
export function solveBallisticShot(params: {
  startX: number;
  startY: number;
  startZ: number;
  targetX: number;
  targetY: number;
  shotType: ShotType;
  spinX: number;
  spinY?: number;
  speedScale?: number;
  /** Margen extra sobre la red; si se omite se usa el del perfil de golpe. */
  margenRed?: number;
}): SolvedTrajectory {
  const profile = SHOT_PROFILES[params.shotType];
  const g = getShotGravity(params.shotType);
  const spinY = params.spinY ?? profile.spinY;
  const dx = params.targetX - params.startX;
  const dy = params.targetY - params.startY;
  const dist = Math.max(2.0, Math.hypot(dx, dy));

  const speed = Math.max(
    FISICA_BOLA.VELOCIDAD_MINIMA_LANZAMIENTO,
    profile.speed * (params.speedScale ?? 1) * balanceDebug.velocidadBola,
  );
  let flightTime = dist / speed;

  const crossingNet = params.startY * params.targetY < 0;
  const netXFrac = Math.abs(params.startY) / Math.max(0.01, Math.abs(dy));

  let resuelta = resolverVelocidadParaTiempo(
    {
      startX: params.startX,
      startY: params.startY,
      startZ: params.startZ,
      targetX: params.targetX,
      targetY: params.targetY,
      spinX: params.spinX,
      spinY,
    },
    g,
    flightTime,
  );

  if (crossingNet) {
    let guard = 0;
    while (guard < FISICA_BOLA.RED_ITERACIONES_MAX) {
      const xRed = resuelta.xEnRed ?? params.startX + dx * netXFrac;
      const alturaMinima =
        getNetHeightAt(xRed) + (params.margenRed ?? profile.arcClear);
      if (resuelta.zEnRed === null || resuelta.zEnRed >= alturaMinima) break;
      flightTime *= FISICA_BOLA.RED_PASO_CORRECCION;
      resuelta = resolverVelocidadParaTiempo(
        {
          startX: params.startX,
          startY: params.startY,
          startZ: params.startZ,
          targetX: params.targetX,
          targetY: params.targetY,
          spinX: params.spinX,
          spinY,
        },
        g,
        flightTime,
      );
      guard += 1;
    }
  }

  const { vx, vy, vz } = resuelta;
  const launchSpeed = Math.hypot(vx, vy, vz);
  const speedKmh = Math.min(
    FISICA_BOLA.VELOCIDAD_KMH_MAX,
    Math.max(
      FISICA_BOLA.VELOCIDAD_KMH_MIN,
      Math.round(launchSpeed * FISICA_BOLA.ESCALA_VELOCIDAD_KMH),
    ),
  );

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
  maxTime: number = FISICA_BOLA.TIEMPO_PREDICCION_MAX,
  interceptY?: number,
): PredictedLanding {
  const surf = SURFACES[surface];
  const g = getShotGravity(ball.shotType);
  const dt = FISICA_BOLA.PASO_PREDICCION;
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

    const aire = calcularAceleracionAire(vx, vy, vz, spinX, spinY, g);
    vx += aire.ax * dt;
    vy += aire.ay * dt;
    vz += aire.az * dt;

    const giro = decaerSpinAire(dt, spinX, spinY);
    spinX = giro.spinX;
    spinY = giro.spinY;

    x += vx * dt;
    y += vy * dt;
    z += vz * dt;

    if (!hitNet && ((prevY > 0 && y <= 0) || (prevY < 0 && y >= 0))) {
      const netH = getNetHeightAt(x);
      if (
        Math.abs(x) <= COURT.DOUBLES_HALF_X + FISICA_BOLA.RED_MARGEN_LATERAL &&
        z < netH - FISICA_BOLA.RED_MARGEN_PREDICCION
      ) {
        hitNet = true;
      }
    }

    const radioPred = getRadioBola();
    if (z <= radioPred && vz < 0) {
      z = radioPred;
      if (!bounced) {
        bounced = true;
        bounceX = x;
        bounceY = y;
        bounceTime = t;
      }
      const bote = calcularBote(vx, vy, vz, spinX, spinY, surf);
      vx = bote.vx;
      vy = bote.vy;
      vz = bote.vz;
      spinX = bote.spinX;
      spinY = bote.spinY;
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
