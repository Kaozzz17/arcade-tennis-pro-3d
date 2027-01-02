import { afterEach, describe, expect, it } from 'vitest';
import { COURT, MATCH_FORMATS, QUICK_MATCH_PRESETS } from '../src/core/constants';
import { getEnergyFactor, getMobilityFactor, getPrecisionFactor } from '../src/engine/ia';
import { TennisMatch } from '../src/engine/partido';
import {
  configurarFactorRadioPresion,
  configurarMutadoresFisica,
  getRadioBola,
} from '../src/engine/physics';
import type { ActorState, GameInputState, MatchConfig } from '../src/types/game';

function configBase(formatId: keyof typeof MATCH_FORMATS = 'rapido'): MatchConfig {
  const p = QUICK_MATCH_PRESETS[0]!;
  const actor = (team: 0 | 1, controller: 'human' | 'ai'): MatchConfig['actors'][number] => ({
    id: team === 0 ? 'humano' : 'rival',
    name: team === 0 ? 'HUMANO' : 'RIVAL',
    country: 'ESP',
    team,
    controller,
    doublesSide: 'deuce',
    style: 'equilibrado',
    favSurface: 'dura',
    shirt: '#22d3ee',
    shorts: '#0f172a',
    pelo: '#171210',
    piel: '#e0b48d',
    stats: { ...p.stats },
    difficulty: 'estandar',
  });
  return {
    context: 'quick',
    mode: 'singles',
    surface: 'dura',
    difficulty: 'estandar',
    format: { ...MATCH_FORMATS[formatId] },
    actors: [actor(0, 'human'), actor(1, 'ai')],
  };
}

function input(overrides: Partial<GameInputState> = {}): GameInputState {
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

function prepararGolpe(match: TennisMatch, stamina = 100): ActorState {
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
  human.swingTimer = 0;
  match.hitstopTimer = 0;
  match.slowMoTimer = 0;
  const ball = match.ball;
  ball.inPlay = true;
  ball.serveActive = false;
  ball.lastTeam = 1;
  ball.lastActorId = 'rival';
  ball.x = 0;
  ball.y = human.y - 1.1;
  ball.z = 1.1;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.totalBounces = 0;
  ball.age = 0;
  ball.shotType = 'flat';
  match.drainEvents();
  return human;
}

afterEach(() => {
  configurarMutadoresFisica(undefined);
  configurarFactorRadioPresion(1);
});

describe('Retro Slam: energía real en partido', () => {
  it('amarillo rinde al 75% y rojo al 50% en velocidad y precisión', () => {
    expect(getEnergyFactor(90)).toBe(1);
    expect(getEnergyFactor(40)).toBe(0.75);
    expect(getEnergyFactor(10)).toBe(0.5);
    const base = {
      stats: { pot: 0.8, pre: 0.8, saq: 0.8, vel: 0.8, res: 0.8 },
      offBalance: 0,
      difficulty: 'estandar' as const,
    };
    const verde = getMobilityFactor({ ...base, stamina: 95 });
    const amarillo = getMobilityFactor({ ...base, stamina: 40 });
    const rojo = getMobilityFactor({ ...base, stamina: 10 });
    expect(amarillo).toBeCloseTo(verde * 0.75, 4);
    expect(rojo).toBeCloseTo(verde * 0.5, 4);
    expect(getPrecisionFactor({ ...base, stamina: 20 })).toBeLessThan(
      getPrecisionFactor({ ...base, stamina: 95 }),
    );
  });

  it('la energía reduce la potencia y el efecto del golpe (velocidad y spin)', () => {
    const lanzar = (stamina: number, shot: 'flat' | 'topspin' = 'flat') => {
      const match = new TennisMatch(configBase(), () => 0.5);
      prepararGolpe(match, stamina);
      if (shot === 'topspin') match.step(0.001, input({ topspinReleased: true }));
      else match.step(0.001, input({ flatReleased: true }));
      return {
        speed: Math.hypot(match.ball.vx, match.ball.vy, match.ball.vz),
        spin: Math.abs(match.ball.spinY),
      };
    };
    const fresca = lanzar(100);
    const roja = lanzar(15);
    expect(roja.speed).toBeLessThan(fresca.speed * 0.65);
    const topFresco = lanzar(100, 'topspin');
    const topRojo = lanzar(15, 'topspin');
    expect(topRojo.spin).toBeLessThan(topFresco.spin * 0.65);
  });

  it('el atributo Efecto (pre) aumenta el spin del topspin', () => {
    const lanzar = (pre: number): number => {
      const cfg = configBase();
      cfg.actors[0]!.stats.pre = pre;
      const match = new TennisMatch(cfg, () => 0.5);
      prepararGolpe(match, 100);
      match.step(0.001, input({ topspinReleased: true }));
      return Math.abs(match.ball.spinY);
    };
    expect(lanzar(1.1)).toBeGreaterThan(lanzar(0.4));
  });

  it('el atributo Físico (res) reduce el coste de stamina del golpe', () => {
    const coste = (res: number): number => {
      const cfg = configBase();
      cfg.actors[0]!.stats.res = res;
      const match = new TennisMatch(cfg, () => 0.5);
      prepararGolpe(match, 100);
      match.step(0.001, input({ flatReleased: true }));
      return 100 - match.getHumanActor()!.stamina;
    };
    expect(coste(1.1)).toBeLessThan(coste(0.4));
  });
});

describe('Retro Slam: momentos clutch y Concentración', () => {
  it('detecta clutch en break point, tie-break y 40-40', () => {
    const m = new TennisMatch(configBase('rapido'));
    expect(m.esMomentoClutch()).toBe(false);
    for (let i = 0; i < 3; i += 1) m.awardPoint(1);
    expect(m.isBreakPoint()).toBe(true);
    expect(m.esMomentoClutch()).toBe(true);
    for (let i = 0; i < 3; i += 1) m.awardPoint(0);
    expect(m.score.points).toEqual([3, 3]);
    expect(m.esMomentoClutch()).toBe(true);
    const tb = new TennisMatch(configBase('tiebreak7'));
    for (let i = 0; i < 5; i += 1) tb.awardPoint(i % 2 === 0 ? 0 : 1);
    expect(tb.score.tiebreakPoints).toEqual([3, 2]);
    expect(tb.esMomentoClutch()).toBe(true);
  });

  it('más Concentración ralentiza la bola clutch y amplía el margen de tamaño', () => {
    const m = new TennisMatch(configBase('rapido'));
    for (let i = 0; i < 3; i += 1) m.awardPoint(1);
    expect(m.esMomentoClutch()).toBe(true);
    const velBaja = m.getFactorVelocidadClutch(0);
    const radBaja = m.getFactorRadioClutch(0);
    for (const a of m.actors) a.stats.saq = 1.1;
    const velAlta = m.getFactorVelocidadClutch(0);
    const radAlta = m.getFactorRadioClutch(0);
    expect(velAlta).toBeLessThan(velBaja);
    expect(radAlta).toBeGreaterThan(radBaja);
    expect(velAlta).toBeLessThan(1);
    expect(velBaja).toBeGreaterThan(1);
    expect(radAlta).toBeLessThanOrEqual(1.02);
  });

  it('el factor de radio de presión encoge la bola física y se puede restaurar', () => {
    configurarMutadoresFisica(undefined);
    expect(getRadioBola()).toBe(COURT.BALL_RADIUS);
    configurarFactorRadioPresion(0.88);
    expect(getRadioBola()).toBeCloseTo(COURT.BALL_RADIUS * 0.88, 5);
    configurarMutadoresFisica(undefined);
    expect(getRadioBola()).toBe(COURT.BALL_RADIUS);
  });
});

describe('Retro Slam: auto-run y contadores de misión', () => {
  it('el jugador corre automáticamente hacia la bola si no manda ejes', () => {
    const match = new TennisMatch(configBase(), () => 0.5);
    const human = match.getHumanActor()!;
    match.phase = 'rally';
    human.x = 0;
    human.y = 12.5;
    human.vx = 0;
    human.vy = 0;
    human.stamina = 100;
    const b = match.ball;
    b.inPlay = true;
    b.lastTeam = 1;
    b.serveActive = false;
    b.x = 3.2;
    b.y = 1.5;
    b.z = 1.4;
    b.vx = 0;
    b.vy = 6.5;
    b.vz = 1.2;
    b.totalBounces = 0;
    b.age = 0;
    for (let i = 0; i < 25; i += 1) match.step(0.02, input());
    expect(human.x).toBeGreaterThan(0.5);
    expect(human.y).toBeGreaterThan(10);
    expect(human.x).toBeLessThan(4.5);
  });

  it('sin ejes manuales, un swipe hacia arriba (moveY=-1) permite subir a la red', () => {
    const match = new TennisMatch(configBase(), () => 0.5);
    const human = match.getHumanActor()!;
    match.phase = 'rally';
    human.x = 0;
    human.y = 12;
    human.vx = 0;
    human.vy = 0;
    human.stamina = 100;
    match.ball.inPlay = false;
    for (let i = 0; i < 20; i += 1) match.step(0.02, input({ moveY: -1 }));
    expect(human.y).toBeLessThan(11);
  });

  it('cuenta topspins y globos del jugador para las misiones de entrenadora', () => {
    const match = new TennisMatch(configBase(), () => 0.5);
    prepararGolpe(match);
    match.step(0.001, input({ topspinReleased: true }));
    expect(match.stats.topspins).toBe(1);
    prepararGolpe(match);
    match.step(0.001, input({ lobReleased: true }));
    expect(match.stats.lobs).toBe(1);
    expect(match.ball.shotType).toBe('lob');
  });
});
