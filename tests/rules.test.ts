import { describe, expect, it } from 'vitest';
import {
  COURT,
  ESTAMINA,
  MATCH_FORMATS,
  QUICK_MATCH_PRESETS,
  SAQUE,
  SHOT_PROFILES,
  TIMING_GOLPE,
} from '../src/core/constants';
import { getMobilityFactor } from '../src/engine/ia';
import { formatTennisPoints, TennisMatch } from '../src/engine/partido';
import { evaluateLineCall, solveBallisticShot, stepBallPhysics } from '../src/engine/physics';
import { evaluarTiming } from '../src/engine/timing';
import type {
  ActorState,
  BallState,
  GameInputState,
  MatchConfig,
  ShotType,
  SurfaceId,
} from '../src/types/game';

function makeTestConfig(formatId: keyof typeof MATCH_FORMATS = 'pro'): MatchConfig {
  const p = QUICK_MATCH_PRESETS[0]!;
  return {
    context: 'quick',
    mode: 'singles',
    surface: 'dura',
    difficulty: 'pro',
    format: { ...MATCH_FORMATS[formatId] },
    actors: [
      {
        id: 'player',
        name: 'P1',
        country: 'ESP',
        team: 0,
        controller: 'human',
        doublesSide: 'deuce',
        style: 'equilibrado',
        favSurface: 'dura',
        shirt: '#d6fe00',
        shorts: '#000',
        pelo: '#000',
        piel: '#d9a77e',
        stats: { ...p.stats },
        difficulty: 'pro',
      },
      {
        id: 'cpu',
        name: 'CPU',
        country: 'ARG',
        team: 1,
        controller: 'ai',
        doublesSide: 'deuce',
        style: 'equilibrado',
        favSurface: 'tierra',
        shirt: '#38bdf8',
        shorts: '#000',
        pelo: '#000',
        piel: '#d9a77e',
        stats: { ...p.stats },
        difficulty: 'pro',
      },
    ],
  };
}

function makeInput(overrides: Partial<GameInputState> = {}): GameInputState {
  return {
    moveX: 0,
    moveY: 0,
    sprint: false,
    downHeld: false,
    flatHeld: false,
    topspinHeld: false,
    sliceHeld: false,
    lobHeld: false,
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
    gamepadConnected: false,
    gamepadName: '',
    ...overrides,
  };
}

function prepararGolpe(match: TennisMatch, distancia: number, stamina = 100): ActorState {
  const human = match.getHumanActor()!;
  match.phase = 'rally';
  human.x = 0;
  human.y = 9.2;
  human.vx = 0;
  human.vy = 0;
  human.charge = 0;
  human.charging = false;
  human.isPowerShot = false;
  human.hitCooldown = 0;
  human.stamina = stamina;
  human.offBalance = 0;

  const ball = match.ball;
  ball.inPlay = true;
  ball.serveActive = false;
  ball.lastTeam = 1;
  ball.lastActorId = 'cpu';
  ball.x = 0;
  ball.y = human.y - distancia;
  ball.z = 1.1;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.totalBounces = 0;
  ball.age = 0;

  return human;
}

function dispararHumano(match: TennisMatch, distancia: number): {
  speed: number;
  calidad: string;
} {
  prepararGolpe(match, distancia);
  match.drainEvents();
  match.step(0.001, makeInput({ flatReleased: true }));
  const hit = match.drainEvents().find((ev) => ev.type === 'hit');
  return {
    speed: match.ball.lastSpeedKmh,
    calidad: hit?.quality ?? match.ultimoTiming.calidad,
  };
}

function simularPrimerBote(
  ball: BallState,
  surface: SurfaceId,
  mode: 'singles' | 'doubles',
): { x: number; y: number; inBounds: boolean } {
  for (let i = 0; i < 1800; i += 1) {
    const res = stepBallPhysics(ball, 1 / 120, surface, mode);
    if (res.bounces.length > 0) {
      const b = res.bounces[0]!;
      return { x: b.x, y: b.y, inBounds: b.inBounds };
    }
    if (!ball.inPlay) break;
  }
  throw new Error('La bola no llegó a botar');
}

interface ResultadoGolpe {
  apexVuelo: number;
  apexBote: number;
  boteX: number;
  boteY: number;
  tiempoBote: number;
}

function simularGolpe(
  shotType: ShotType,
  surface: SurfaceId,
  opciones?: { targetX?: number; targetY?: number; spinX?: number },
): ResultadoGolpe {
  const perfil = SHOT_PROFILES[shotType];
  const spinX = opciones?.spinX ?? perfil.spinX;
  const startX = 0;
  const startY = 8.5;
  const startZ = 1;
  const targetX = opciones?.targetX ?? 2;
  const targetY = opciones?.targetY ?? -8.5;
  const solved = solveBallisticShot({
    startX,
    startY,
    startZ,
    targetX,
    targetY,
    shotType,
    spinX,
    spinY: perfil.spinY,
  });

  const ball: BallState = {
    x: startX,
    y: startY,
    z: startZ,
    vx: solved.vx,
    vy: solved.vy,
    vz: solved.vz,
    spinX,
    spinY: perfil.spinY,
    spinZ: 0,
    shotType,
    lastTeam: 0,
    lastActorId: 'p1',
    bouncesOnSide: [0, 0],
    totalBounces: 0,
    inPlay: true,
    serveActive: false,
    isSecondServe: false,
    serveTargetTeam: 1,
    serveBox: 'deuce',
    lastSpeedKmh: solved.speedKmh,
    netTouched: false,
    firstBouncePos: null,
    trail: [],
    age: 0,
  };

  let apexVuelo = startZ;
  let apexBote = 0;
  let boteX = startX;
  let boteY = startY;
  let tiempoBote = 0;
  let primerBote = false;
  let t = 0;
  const dt = 1 / 120;

  for (let i = 0; i < 1200; i += 1) {
    const res = stepBallPhysics(ball, dt, surface, 'singles');
    t += dt;
    if (!primerBote) {
      apexVuelo = Math.max(apexVuelo, ball.z);
      if (res.bounces.length > 0) {
        const bote = res.bounces[0]!;
        primerBote = true;
        boteX = bote.x;
        boteY = bote.y;
        tiempoBote = t;
      }
    } else {
      apexBote = Math.max(apexBote, ball.z);
      if (ball.vz <= 0) break;
    }
  }

  return { apexVuelo, apexBote, boteX, boteY, tiempoBote };
}

describe('Física de la bola y sensación de peloteo', () => {
  it('el solver balístico aterriza en el objetivo con arrastre y Magnus', () => {
    for (const shotType of ['flat', 'topspin', 'slice'] as const) {
      const res = simularGolpe(shotType, 'dura', { targetX: 2.4, targetY: -8.2, spinX: 0.6 });
      expect(Math.abs(res.boteX - 2.4)).toBeLessThan(0.35);
      expect(Math.abs(res.boteY + 8.2)).toBeLessThan(0.35);
    }
  });

  it('topspin bota más alto que plano y slice bota más bajo y flota más', () => {
    for (const surface of ['dura', 'tierra', 'hierba'] as const) {
      const plano = simularGolpe('flat', surface);
      const liftado = simularGolpe('topspin', surface);
      const cortado = simularGolpe('slice', surface);

      expect(liftado.apexBote).toBeGreaterThan(plano.apexBote * 1.3);
      expect(cortado.apexBote).toBeLessThan(plano.apexBote * 0.9);
      expect(liftado.tiempoBote).toBeLessThan(cortado.tiempoBote);
    }
  });

  it('la superficie modula el bote: tierra alta > dura media > hierba baja', () => {
    for (const shotType of ['flat', 'topspin', 'slice'] as const) {
      const tierra = simularGolpe(shotType, 'tierra');
      const dura = simularGolpe(shotType, 'dura');
      const hierba = simularGolpe(shotType, 'hierba');

      expect(tierra.apexBote).toBeGreaterThan(dura.apexBote);
      expect(dura.apexBote).toBeGreaterThan(hierba.apexBote);
    }
  });
});

describe('Timing de golpeo (estilo TopSpin 2K25)', () => {
  it('clasifica los cinco estados: muy temprano, temprano, perfecto, tarde y muy tarde', () => {
    const rp = TIMING_GOLPE.RADIO_PERFECTO;
    const rb = TIMING_GOLPE.RADIO_BUENO;
    expect(evaluarTiming(0, 100, rp, rb).calidad).toBe('perfecto');
    expect(evaluarTiming(-(rp + rb) / 2, 100, rp, rb).calidad).toBe('temprano');
    expect(evaluarTiming((rp + rb) / 2, 100, rp, rb).calidad).toBe('tarde');
    expect(evaluarTiming(-(rb + 0.2), 100, rp, rb).calidad).toBe('muy_temprano');
    expect(evaluarTiming(rb + 0.2, 100, rp, rb).calidad).toBe('muy_tarde');
  });

  it('la baja stamina estrecha la ventana perfecta', () => {
    const rp = TIMING_GOLPE.RADIO_PERFECTO;
    const rb = TIMING_GOLPE.RADIO_BUENO;
    const valor = rp * 0.85;
    expect(evaluarTiming(valor, 100, rp, rb).calidad).toBe('perfecto');
    expect(evaluarTiming(valor, 0, rp, rb).calidad).toBe('tarde');
  });

  it('perfecto acelera el golpe frente a temprano/tardío y los extremos lo frenan', () => {
    const idea = TIMING_GOLPE.DISTANCIA_IDEAL;
    const escala = TIMING_GOLPE.ESCALA_DISTANCIA;
    const casos: Array<[number, string]> = [
      [idea, 'perfecto'],
      [idea + 0.22 * escala, 'temprano'],
      [idea - 0.22 * escala, 'tarde'],
      [idea + 0.45 * escala, 'muy_temprano'],
      [idea - 0.45 * escala, 'muy_tarde'],
    ];
    const velocidades: Record<string, number> = {};
    for (const [distancia, esperada] of casos) {
      const match = new TennisMatch(makeTestConfig('pro'), () => 0.5);
      const res = dispararHumano(match, distancia);
      expect(res.calidad).toBe(esperada);
      expect(match.ultimoTiming.calidad).toBe(esperada);
      expect(match.ultimoTiming.valorNormalizado).toBeGreaterThanOrEqual(-1);
      expect(match.ultimoTiming.valorNormalizado).toBeLessThanOrEqual(1);
      velocidades[esperada] = res.speed;
    }
    expect(velocidades['perfecto']!).toBeGreaterThan(velocidades['temprano']!);
    expect(velocidades['temprano']!).toBeGreaterThan(velocidades['muy_temprano']!);
    expect(velocidades['perfecto']!).toBeGreaterThan(velocidades['tarde']!);
    expect(velocidades['tarde']!).toBeGreaterThan(velocidades['muy_tarde']!);
  });

  it('perfecto da más profundidad y ángulo; temprano/muy temprano los reducen', () => {
    const medir = (distancia: number) => {
      const match = new TennisMatch(makeTestConfig('pro'), () => 0.5);
      prepararGolpe(match, distancia);
      match.step(0.001, makeInput({ flatReleased: true, moveX: 1 }));
      return simularPrimerBote(match.ball, match.config.surface, match.config.mode);
    };
    const idea = TIMING_GOLPE.DISTANCIA_IDEAL;
    const escala = TIMING_GOLPE.ESCALA_DISTANCIA;
    const perfecto = medir(idea);
    const temprano = medir(idea + 0.22 * escala);
    const muyTemprano = medir(idea + 0.45 * escala);

    expect(Math.abs(perfecto.y)).toBeGreaterThan(Math.abs(temprano.y));
    expect(Math.abs(temprano.y)).toBeGreaterThan(Math.abs(muyTemprano.y));
    expect(Math.abs(perfecto.x)).toBeGreaterThan(Math.abs(temprano.x));
    expect(Math.abs(temprano.x)).toBeGreaterThan(Math.abs(muyTemprano.x));
  });

  it('muy temprano/muy tardío añaden riesgo real de error no forzado', () => {
    const idea = TIMING_GOLPE.DISTANCIA_IDEAL;
    const escala = TIMING_GOLPE.ESCALA_DISTANCIA;

    // rng=0 dispara el riesgo de error forzado con timing muy temprano
    const matchError = new TennisMatch(makeTestConfig('pro'), () => 0);
    dispararHumano(matchError, idea + 0.45 * escala);
    const boteError = simularPrimerBote(
      matchError.ball,
      matchError.config.surface,
      matchError.config.mode,
    );
    expect(boteError.inBounds).toBe(false);

    // rng=0.5 sin riesgo con timing perfecto: la bola queda dentro
    const matchOk = new TennisMatch(makeTestConfig('pro'), () => 0.5);
    dispararHumano(matchOk, idea);
    const boteOk = simularPrimerBote(matchOk.ball, matchOk.config.surface, matchOk.config.mode);
    expect(boteOk.inBounds).toBe(true);
  });
});

describe('Saque en dos pasos, efectos y faltas', () => {
  it('exige lanzar y permite soltar justo antes del cierre para un saque perfecto', () => {
    const match = new TennisMatch(makeTestConfig('pro'), () => 0.5);

    // Mantener un botón de golpeo inicia el lanzamiento.
    match.step(1 / 60, makeInput({ flatHeld: true }));
    expect(match.phase).toBe('serving');
    expect(match.serveTossActive).toBe(true);
    expect(match.ball.z).toBeCloseTo(SAQUE.ALTURA_MANO, 2);

    // Manteniendo, la bola sube hasta el ápice.
    const pasosApex = Math.round(SAQUE.TIEMPO_APEX * 60);
    for (let i = 0; i < pasosApex - 1; i += 1) {
      match.step(1 / 60, makeInput({ flatHeld: true }));
    }
    expect(match.serveTossActive).toBe(true);
    expect(match.ball.z).toBeGreaterThan(SAQUE.ALTURA_APEX - 0.1);

    // Soltar en el ápice => saque perfecto.
    match.step(1 / 60, makeInput({ flatReleased: true }));
    expect(match.phase).toBe('rally');
    expect(match.ball.inPlay).toBe(true);
    expect(match.ball.serveActive).toBe(true);
    expect(match.ultimoTiming.calidad).toBe('perfecto');
    expect(match.stats.firstServesTotal).toBe(1);
    expect(match.ball.lastSpeedKmh).toBeGreaterThan(120);
  });

  it('soltar muy pronto penaliza y el cierre del anillo ejecuta un saque tardío automático', () => {
    const match = new TennisMatch(makeTestConfig('pro'), () => 0.5);

    // Lanzar y soltar casi de inmediato => muy temprano.
    match.step(1 / 60, makeInput({ flatHeld: true }));
    match.step(1 / 60, makeInput({ flatReleased: true }));
    expect(match.phase).toBe('rally');
    expect(match.ultimoTiming.calidad).toBe('muy_temprano');

    // Mantener hasta que se cierre el anillo ejecuta el saque sin otra pulsación.
    const automatico = new TennisMatch(makeTestConfig('pro'), () => 0.5);
    automatico.step(1 / 60, makeInput({ flatHeld: true }));
    const pasosCierre = Math.round(SAQUE.TIEMPO_APEX * 60);
    for (let i = 0; i < pasosCierre; i += 1) {
      automatico.step(1 / 60, makeInput({ flatHeld: true }));
    }
    expect(automatico.phase).toBe('rally');
    expect(automatico.serveTossActive).toBe(false);
    expect(automatico.ball.inPlay).toBe(true);
    expect(automatico.ultimoTiming.calidad).toBe('tarde');
  });

  it('el 1º saque es más rápido y arriesgado que el 2º, con dirección y efecto', () => {
    const primero = new TennisMatch(makeTestConfig('pro'), () => 0.5);
    primero.ball.isSecondServe = false;
    primero.executeServe(primero.actors[0]!, 'flat', 'perfecto', 0);
    const velocidad1 = primero.ball.lastSpeedKmh;
    const rumbo1 = Math.abs(primero.ball.vx);

    const segundo = new TennisMatch(makeTestConfig('pro'), () => 0.5);
    segundo.ball.isSecondServe = true;
    segundo.executeServe(segundo.actors[0]!, 'flat', 'perfecto', 0);
    const velocidad2 = segundo.ball.lastSpeedKmh;
    const rumbo2 = Math.abs(segundo.ball.vx);

    expect(velocidad1).toBeGreaterThan(velocidad2);
    expect(primero.stats.firstServesTotal).toBe(1);
    expect(segundo.stats.firstServesTotal).toBe(0);
    expect(primero.ball.lastSpeedKmh).toBeGreaterThan(0);
    expect(Number.isFinite(rumbo1) && Number.isFinite(rumbo2)).toBe(true);

    const kick = new TennisMatch(makeTestConfig('pro'), () => 0.5);
    kick.executeServe(kick.actors[0]!, 'topspin', 'perfecto');
    const slice = new TennisMatch(makeTestConfig('pro'), () => 0.5);
    slice.executeServe(slice.actors[0]!, 'slice', 'perfecto');
    expect(kick.ball.shotType).toBe('topspin');
    expect(slice.ball.shotType).toBe('slice');
    expect(kick.ball.spinY).toBeGreaterThan(slice.ball.spinY);
    expect(slice.ball.spinX).not.toBe(0);

    const direccion = new TennisMatch(makeTestConfig('pro'), () => 0.5);
    direccion.step(1 / 60, makeInput({ flatPressed: true }));
    direccion.step(1 / 60, makeInput({ moveX: 1 }));
    expect(direccion.serveAimOffset).toBeGreaterThan(0);
  });

  it('respeta faltas, segundo saque y doble falta', () => {
    const cfg = makeTestConfig('pro');
    cfg.actors[1]!.controller = 'human';
    const match = new TennisMatch(cfg, () => 0);
    match.ball.isSecondServe = false;
    match.ball.serveBox = match.score.serveBox;
    match.ball.serveTargetTeam = 1;
    match.executeServe(match.getServerActor(), 'flat', 'muy_temprano', -0.9);

    for (let i = 0; i < 600 && match.phase === 'rally'; i += 1) {
      match.step(1 / 60, makeInput());
    }
    expect(match.phase).toBe('point_over');
    expect(match.score.serveFaults).toBe(1);

    for (let i = 0; i < 100 && match.phase !== 'serving'; i += 1) {
      match.step(1 / 60, makeInput({ anyConfirmPressed: true }));
    }
    expect(match.phase).toBe('serving');
    expect(match.ball.isSecondServe).toBe(true);

    match.ball.serveBox = match.score.serveBox;
    match.ball.serveTargetTeam = 1;
    match.executeServe(match.getServerActor(), 'flat', 'muy_temprano', -0.9);
    for (let i = 0; i < 600 && match.phase === 'rally'; i += 1) {
      match.step(1 / 60, makeInput());
    }
    expect(match.stats.doubleFaults).toBe(1);
    expect(match.score.points[1]).toBe(1);
  });
});

describe('Stamina: drenaje, recuperación y penalizaciones', () => {
  it('recupera entre puntos y más despacio mientras se mueve', () => {
    const entrePuntos = new TennisMatch(makeTestConfig('pro'));
    const h0 = entrePuntos.getHumanActor()!;
    h0.stamina = 40;
    entrePuntos.phase = 'point_over';
    entrePuntos.phaseTimer = 10;
    entrePuntos.step(0.05, makeInput());
    expect(h0.stamina).toBeGreaterThan(40);

    const moviendo = new TennisMatch(makeTestConfig('pro'));
    const h1 = moviendo.getHumanActor()!;
    h1.stamina = 40;
    h1.vx = 5;
    moviendo.phase = 'rally';
    moviendo.step(0.05, makeInput({ moveX: 1 }));
    const trasMover = h1.stamina;

    const parado = new TennisMatch(makeTestConfig('pro'));
    const h2 = parado.getHumanActor()!;
    h2.stamina = 40;
    parado.phase = 'rally';
    parado.step(0.05, makeInput());
    expect(h2.stamina).toBeGreaterThan(trasMover);
  });

  it('drena al esprintar, cargar golpes potentes, llegar forzado y sacar agresivo', () => {
    const sprint = new TennisMatch(makeTestConfig('pro'));
    const hs = sprint.getHumanActor()!;
    sprint.phase = 'rally';
    for (let i = 0; i < 20; i += 1) {
      sprint.step(0.05, makeInput({ moveX: 1, sprint: true }));
    }
    expect(hs.stamina).toBeLessThan(95);

    const carga = new TennisMatch(makeTestConfig('pro'), () => 0.5);
    const hc = carga.getHumanActor()!;
    carga.phase = 'rally';
    hc.x = 0;
    hc.y = 9;
    const bc = carga.ball;
    bc.inPlay = false;
    bc.serveActive = false;
    bc.lastTeam = 1;
    bc.x = 0;
    bc.y = -2;
    bc.z = 1.2;
    bc.vx = 0;
    bc.vy = 0;
    bc.vz = 0;
    for (let i = 0; i < 60; i += 1) {
      carga.step(0.05, makeInput({ flatHeld: true }));
    }
    expect(hc.charging).toBe(true);
    expect(hc.isPowerShot).toBe(true);
    expect(hc.stamina).toBeLessThan(95);

    const cerca = new TennisMatch(makeTestConfig('pro'), () => 0.5);
    const hCerca = prepararGolpe(cerca, TIMING_GOLPE.DISTANCIA_IDEAL, 80);
    cerca.step(0.016, makeInput({ flatReleased: true }));
    const deltaCerca = 80 - hCerca.stamina;

    const forzado = new TennisMatch(makeTestConfig('pro'), () => 0.5);
    const hForzado = prepararGolpe(forzado, 2.1, 80);
    forzado.step(0.016, makeInput({ flatReleased: true }));
    const deltaForzado = 80 - hForzado.stamina;
    expect(deltaForzado).toBeGreaterThan(deltaCerca + ESTAMINA.COSTE_ALCANCE_FORZADO - 0.5);

    const saque1 = new TennisMatch(makeTestConfig('pro'), () => 0.5);
    const s1 = saque1.actors[0]!;
    saque1.executeServe(s1, 'flat', 'perfecto', 0);
    const costeSaque1 = 100 - s1.stamina;

    const saque2 = new TennisMatch(makeTestConfig('pro'), () => 0.5);
    const s2 = saque2.actors[0]!;
    saque2.ball.isSecondServe = true;
    saque2.executeServe(s2, 'flat', 'perfecto', 0);
    const costeSaque2 = 100 - s2.stamina;
    expect(costeSaque1).toBeGreaterThan(costeSaque2);
  });

  it('la baja stamina reduce la movilidad máxima y la precisión', () => {
    const stats = { pot: 0.8, pre: 0.8, saq: 0.8, vel: 0.8, res: 0.8 };
    const fresca = getMobilityFactor({ stats, stamina: 100, difficulty: 'pro' });
    const agotada = getMobilityFactor({ stats, stamina: 10, difficulty: 'pro' });
    expect(agotada).toBeLessThan(fresca);
  });
});

describe('Reglas ITF y puntuación', () => {
  it('incluye formato Grand Slam al mejor de 5 sets', () => {
    expect(MATCH_FORMATS.cinco_sets.setsToWin).toBe(3);
    expect(MATCH_FORMATS.cinco_sets.gamesPerSet).toBe(6);
    expect(MATCH_FORMATS.cinco_sets.winByTwo).toBe(true);
  });

  it('progresa 0 -> 15 -> 30 -> 40 -> Deuce -> Ventaja -> Juego', () => {
    const match = new TennisMatch(makeTestConfig('set'));
    match.awardPoint(0);
    expect(formatTennisPoints(match.score.points, false, [0, 0])).toEqual(['15', '0']);
    match.awardPoint(0);
    expect(formatTennisPoints(match.score.points, false, [0, 0])).toEqual(['30', '0']);
    match.awardPoint(0);
    expect(formatTennisPoints(match.score.points, false, [0, 0])).toEqual(['40', '0']);

    // Reach Deuce (40-40)
    match.awardPoint(1);
    match.awardPoint(1);
    match.awardPoint(1);
    expect(formatTennisPoints(match.score.points, false, [0, 0])).toEqual(['40', '40']);

    // Advantage & back to Deuce
    match.awardPoint(0);
    expect(formatTennisPoints(match.score.points, false, [0, 0])).toEqual(['AD', '40']);
    match.awardPoint(1);
    expect(formatTennisPoints(match.score.points, false, [0, 0])).toEqual(['40', '40']);

    // Win game after AD
    match.awardPoint(0);
    match.awardPoint(0);
    expect(match.score.games).toEqual([1, 0]);
    expect(match.score.serverTeam).toBe(1);
  });

  it('activa Tie-Break a 7 con diferencia de 2 al empatar juegos', () => {
    const match = new TennisMatch(makeTestConfig('pro'));
    const winGame = (team: 0 | 1) => {
      for (let i = 0; i < 4; i += 1) match.awardPoint(team);
    };
    winGame(0);
    winGame(1);
    winGame(0);
    winGame(1);
    winGame(0);
    winGame(1);
    winGame(0);
    winGame(1);

    expect(match.score.games).toEqual([4, 4]);
    expect(match.score.isTiebreak).toBe(true);

    for (let i = 0; i < 6; i += 1) {
      match.awardPoint(0);
      match.awardPoint(1);
    }
    expect(match.score.matchOver).toBe(false);
    match.awardPoint(0);
    expect(match.score.matchOver).toBe(false);
    match.awardPoint(0);
    expect(match.score.matchOver).toBe(true);
    expect(match.score.winnerTeam).toBe(0);
  });

  it('detecta líneas IN/OUT con precisión ITF y distancia en cm', () => {
    const inside = evaluateLineCall(COURT.SINGLES_HALF_X - 0.2, 5.0, 'singles', false, 'deuce', 1);
    expect(inside.inBounds).toBe(true);
    const outside = evaluateLineCall(COURT.SINGLES_HALF_X + 0.35, 5.0, 'singles', false, 'deuce', 1);
    expect(outside.inBounds).toBe(false);
    expect(outside.distCm).toBeGreaterThan(10);
  });

  it('Ojo de Halcón conserva challenge al corregir y descuenta al confirmar', () => {
    const match = new TennisMatch(makeTestConfig('pro'), () => 0.1);
    match.lastCall = {
      type: 'OUT',
      label: 'FUERA',
      sub: '1.2 cm',
      distCm: 1.2,
      pos: { x: 4.12, y: 2.0 },
      challengeable: true,
      challengedBy: null,
    };
    const ok = match.triggerChallenge(0);
    expect(ok).toBe(true);
    expect(match.hawkeye.savedChallenge).toBe(true);
    expect(match.score.challengesLeft[0]).toBe(3);

    const matchConfirm = new TennisMatch(makeTestConfig('pro'), () => 0.99);
    matchConfirm.lastCall = {
      type: 'OUT',
      label: 'FUERA',
      sub: '8.5 cm',
      distCm: 8.5,
      pos: { x: 4.2, y: 2.0 },
      challengeable: true,
      challengedBy: null,
    };
    matchConfirm.triggerChallenge(0);
    expect(matchConfirm.hawkeye.savedChallenge).toBe(false);
    expect(matchConfirm.score.challengesLeft[0]).toBe(2);
  });
});
