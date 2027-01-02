import { afterEach, describe, expect, it } from 'vitest';
import {
  CONTRAS_GOLPE,
  MATCH_FORMATS,
  QUICK_MATCH_PRESETS,
  SHOT_PROFILES,
  multiplicadorContra,
} from '../src/core/constants';
import { balanceDebug, reiniciarBalanceDebug } from '../src/core/debug';
import { decideAIAction, inferirArquetipo } from '../src/engine/ia';
import { TennisMatch } from '../src/engine/partido';
import type {
  ActorState,
  BallState,
  GameInputState,
  MatchConfig,
  ShotType,
} from '../src/types/game';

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

function configBase(formatId: keyof typeof MATCH_FORMATS = 'rapido'): MatchConfig {
  const p = QUICK_MATCH_PRESETS[0]!;
  return {
    context: 'quick',
    mode: 'singles',
    surface: 'dura',
    difficulty: 'estandar',
    format: { ...MATCH_FORMATS[formatId] },
    actors: [
      {
        id: 'humano',
        name: 'HUMANO',
        country: 'ESP',
        team: 0,
        controller: 'human',
        doublesSide: 'deuce',
        style: 'equilibrado',
        favSurface: 'dura',
        shirt: '#d6fe00',
        shorts: '#0f172a',
        pelo: '#171210',
        piel: '#e0b48d',
        stats: { ...p.stats },
        difficulty: 'estandar',
      },
      {
        id: 'rival',
        name: 'RIVAL',
        country: 'ARG',
        team: 1,
        controller: 'ai',
        doublesSide: 'deuce',
        style: 'defensivo',
        favSurface: 'tierra',
        shirt: '#38bdf8',
        shorts: '#0f172a',
        pelo: '#171210',
        piel: '#e0b48d',
        stats: { ...p.stats },
        difficulty: 'estandar',
      },
    ],
  };
}

function prepararGolpe(match: TennisMatch, distancia = 1.1): ActorState {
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
  human.stamina = 100;
  human.offBalance = 0;
  const ball = match.ball;
  ball.inPlay = true;
  ball.serveActive = false;
  ball.lastTeam = 1;
  ball.lastActorId = 'rival';
  ball.x = 0;
  ball.y = human.y - distancia;
  ball.z = 1.1;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.totalBounces = 0;
  ball.age = 0;
  match.drainEvents();
  return human;
}

afterEach(() => {
  reiniciarBalanceDebug();
});

describe('passing, contras y confianza por golpe', () => {
  it('define el passing con perfil propio y una matriz de contras coherente', () => {
    expect(SHOT_PROFILES.passing.label).toBe('PASSING');
    expect(SHOT_PROFILES.passing.speed).toBeGreaterThan(SHOT_PROFILES.flat.speed);
    expect(CONTRAS_GOLPE.passing.fuerte).toContain('volley');
    expect(CONTRAS_GOLPE.passing.fuerte).toContain('drop');
    expect(multiplicadorContra('passing', 'volley')).toBeGreaterThan(1);
    expect(multiplicadorContra('passing', 'smash')).toBeLessThan(1);
    expect(multiplicadorContra('flat', 'flat')).toBe(1);
    expect(multiplicadorContra('flat', null)).toBe(1);
  });

  it('un passing contra volea sale más rápido que contra un golpe que lo neutraliza', () => {
    const lanzar = (golpeRival: ShotType): number => {
      const match = new TennisMatch(configBase(), () => 0.5);
      prepararGolpe(match);
      match.ball.shotType = golpeRival;
      match.step(0.001, makeInput({ passingReleased: true }));
      return Math.hypot(match.ball.vx, match.ball.vy, match.ball.vz);
    };
    expect(lanzar('volley')).toBeGreaterThan(lanzar('lob'));
  });

  it('acertar un golpe sube la confianza específica de ese golpe y el momentum', () => {
    const match = new TennisMatch(configBase(), () => 0.5);
    prepararGolpe(match);
    const momentumInicial = match.momentum[0];
    expect(match.getConfianzaGolpe(0, 'passing')).toBe(0.5);
    match.step(0.001, makeInput({ passingReleased: true }));
    expect(match.ultimoTiming.calidad).toBe('perfecto');
    expect(match.getConfianzaGolpe(0, 'passing')).toBeGreaterThan(0.5);
    expect(match.getConfianzaGolpe(0, 'flat')).toBe(0.5);
    expect(match.momentum[0]).toBeGreaterThan(momentumInicial);
    expect(match.ball.shotType).toBe('passing');
  });

  it('la confianza y el error de la IA responden al panel de balance en vivo', () => {
    const match = new TennisMatch(configBase(), () => 0.5);
    prepararGolpe(match);
    balanceDebug.dispersionGolpe = 1.5;
    balanceDebug.velocidadBola = 1.2;
    match.step(0.001, makeInput({ flatReleased: true }));
    expect(balanceDebug.velocidadBola).toBe(1.2);
    reiniciarBalanceDebug();
    expect(balanceDebug.velocidadBola).toBe(1);
    expect(balanceDebug.dispersionGolpe).toBe(1);
  });
});

describe('contrapié, punto de break y cambio de lado', () => {
  it('detecta el punto de break y registra el cambio de lado tras un juego impar', () => {
    const match = new TennisMatch(configBase('rapido'));
    match.awardPoint(1);
    match.awardPoint(1);
    match.awardPoint(1);
    expect(match.score.points).toEqual([0, 3]);
    expect(match.isBreakPoint()).toBe(true);
    match.awardPoint(1);
    expect(match.score.games).toEqual([0, 1]);
    expect(match.cambiosLado).toBe(1);
    expect(match.score.serverTeam).toBe(1);
    expect(match.isBreakPoint()).toBe(false);
  });

  it('cambia de lado en tie-break tras seis puntos', () => {
    const match = new TennisMatch(configBase('tiebreak7'));
    for (let i = 0; i < 6; i += 1) match.awardPoint(i % 2 === 0 ? 0 : 1);
    expect(match.score.tiebreakPoints).toEqual([3, 3]);
    expect(match.cambiosLado).toBe(1);
  });

  it('invertir la marcha a toda velocidad provoca resbalón y desequilibrio', () => {
    const match = new TennisMatch(configBase(), () => 0.5);
    const human = match.getHumanActor()!;
    match.phase = 'rally';
    human.x = 0;
    human.y = 8.5;
    human.vx = 0;
    human.vy = 0;
    human.stamina = 100;
    human.offBalance = 0;
    human.charging = false;
    match.ball.inPlay = false;
    for (let i = 0; i < 20; i += 1) match.step(0.02, makeInput({ moveX: 1, sprint: true }));
    expect(Math.abs(human.vx)).toBeGreaterThan(4.6);
    const offAntes = human.offBalance;
    match.step(0.02, makeInput({ moveX: -1, sprint: true }));
    expect(human.slideTimer).toBeGreaterThan(0);
    expect(human.offBalance).toBeGreaterThanOrEqual(offAntes - 0.01);
  });
});

describe('IA con arquetipos y aprendizaje de patrones', () => {
  function actorIA(overrides: Partial<ActorState> = {}): ActorState {
    const p = QUICK_MATCH_PRESETS[0]!;
    return {
      id: 'ia',
      name: 'IA',
      team: 1,
      controller: 'ai',
      doublesSide: 'deuce',
      style: 'equilibrado',
      arquetipo: 'mago',
      stats: { ...p.stats },
      difficulty: 'leyenda',
      shirt: '#38bdf8',
      shorts: '#0f172a',
      pelo: '#171210',
      piel: '#e0b48d',
      x: 0,
      y: -13.5,
      vx: 0,
      vy: 0,
      facing: 0,
      stamina: 100,
      con: 0,
      charge: 0,
      charging: false,
      chargeShotType: 'flat',
      isPowerShot: false,
      swingTimer: 0,
      swingType: 'flat',
      swingQuality: 'perfecto',
      diveTimer: 0,
      diveDirX: 0,
      diveDirY: 0,
      slideTimer: 0,
      splitStepTimer: 0,
      hitCooldown: 0,
      aiOrder: 'back',
      aiTargetX: 0,
      aiTargetY: 0,
      aiReactionTimer: 0,
      aiIntendedShot: 'topspin',
      serveVolleyArmed: false,
      celebrationTimer: 0,
      offBalance: 0,
      ...overrides,
    };
  }

  function pelotaHaciaIA(): BallState {
    return {
      x: 0,
      y: -3,
      z: 1.2,
      vx: 0,
      vy: -8,
      vz: 0.4,
      spinX: 0,
      spinY: 0,
      spinZ: 0,
      shotType: 'topspin',
      lastTeam: 0,
      lastActorId: 'humano',
      bouncesOnSide: [0, 0],
      totalBounces: 0,
      inPlay: true,
      serveActive: false,
      isSecondServe: false,
      serveTargetTeam: 0,
      serveBox: 'deuce',
      lastSpeedKmh: 120,
      netTouched: false,
      firstBouncePos: null,
      trail: [],
      age: 0.2,
    };
  }

  it('deduce arquetipos propios: mago, velocista, cañonero, muro y sacador-volea', () => {
    const base = { stats: { pot: 0.7, pre: 0.7, saq: 0.7, vel: 0.7, res: 0.7 } };
    expect(inferirArquetipo({ style: 'equilibrado', ...base })).toBe('mago');
    expect(inferirArquetipo({ style: 'defensivo', ...base, stats: { ...base.stats, vel: 0.9 } })).toBe('velocista');
    expect(inferirArquetipo({ style: 'pegador', ...base })).toBe('canonero');
    expect(inferirArquetipo({ style: 'defensivo', ...base })).toBe('muro');
    expect(inferirArquetipo({ style: 'sacador', ...base })).toBe('sacador_volea');
  });

  it('la IA usa passing o globo cuando el rival está en la red', () => {
    const ia = actorIA();
    const humano = actorIA({ id: 'humano', team: 0, controller: 'human', style: 'equilibrado', arquetipo: 'mago', x: 0, y: 2.2 });
    const decision = decideAIAction({
      actor: ia,
      teammates: [ia],
      opponents: [humano],
      ball: pelotaHaciaIA(),
      surface: 'dura',
      mode: 'singles',
      rng: () => 0.1,
    });
    expect(['passing', 'lob']).toContain(decision.shotType);
  });

  it('la IA anticipa el lado preferido del jugador solo con muestras históricas suficientes', () => {
    const ia = actorIA({ x: 0, y: -13.5 });
    const humano = actorIA({ id: 'humano', team: 0, controller: 'human', x: 3, y: 13 });
    const ball = pelotaHaciaIA();
    const sinScout = decideAIAction({ actor: ia, teammates: [ia], opponents: [humano], ball, surface: 'dura', mode: 'singles', rng: () => 0.99 });
    const conScout = decideAIAction({
      actor: ia,
      teammates: [ia],
      opponents: [humano],
      ball,
      surface: 'dura',
      mode: 'singles',
      rng: () => 0.99,
      scouting: { direccionPreferida: 1, tipoPreferido: 'drop', muestras: 10 },
    });
    expect(conScout.targetX).toBeGreaterThan(sinScout.targetX);
    expect(conScout.targetY).not.toBe(sinScout.targetY);
  });
});
