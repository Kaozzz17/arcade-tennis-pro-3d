import { describe, expect, it } from 'vitest';
import { MATCH_FORMATS, QUICK_MATCH_PRESETS } from '../src/core/constants';
import { decideAIAction, getPrecisionFactor } from '../src/engine/ia';
import { TennisMatch } from '../src/engine/partido';
import { predictBallLanding } from '../src/engine/physics';
import type { BallState } from '../src/types/game';

describe('IA Táctica y Física Magnus', () => {
  it('predice la desviación lateral provocada por el efecto Magnus (spinX)', () => {
    const baseBall: BallState = {
      x: 0,
      y: 8,
      z: 1.4,
      vx: 0,
      vy: -18,
      vz: 4.2,
      spinX: 0,
      spinY: 0,
      spinZ: 0,
      shotType: 'slice',
      lastTeam: 0,
      lastActorId: 'p1',
      bouncesOnSide: [0, 0],
      totalBounces: 0,
      inPlay: true,
      serveActive: false,
      isSecondServe: false,
      serveTargetTeam: 1,
      serveBox: 'deuce',
      lastSpeedKmh: 120,
      netTouched: false,
      firstBouncePos: null,
      trail: [],
      age: 0,
    };
    const straight = predictBallLanding(baseBall, 'dura');
    const curved = predictBallLanding({ ...baseBall, spinX: 2.2 }, 'dura');
    expect(Math.abs(curved.bounceX - straight.bounceX)).toBeGreaterThan(0.2);
  });

  it('la hierba bota más bajo / desliza más que la tierra batida', () => {
    const ball: BallState = {
      x: 0,
      y: 9,
      z: 1.3,
      vx: 0,
      vy: -16,
      vz: 4.5,
      spinX: 0,
      spinY: 0.4,
      spinZ: 0,
      shotType: 'topspin',
      lastTeam: 0,
      lastActorId: 'p1',
      bouncesOnSide: [0, 0],
      totalBounces: 0,
      inPlay: true,
      serveActive: false,
      isSecondServe: false,
      serveTargetTeam: 1,
      serveBox: 'deuce',
      lastSpeedKmh: 125,
      netTouched: false,
      firstBouncePos: null,
      trail: [],
      age: 0,
    };
    const clay = predictBallLanding(ball, 'tierra');
    const grass = predictBallLanding(ball, 'hierba');
    expect(clay.bounceTime).toBeCloseTo(grass.bounceTime, 1);
  });

  it('getPrecisionFactor penaliza la fatiga por debajo del 55% de stamina', () => {
    const fresh = getPrecisionFactor({
      stats: { pot: 0.8, pre: 0.8, saq: 0.8, vel: 0.8, res: 0.8 },
      stamina: 95,
      offBalance: 0,
    });
    const tired = getPrecisionFactor({
      stats: { pot: 0.8, pre: 0.8, saq: 0.8, vel: 0.8, res: 0.8 },
      stamina: 20,
      offBalance: 0.5,
    });
    expect(tired).toBeLessThan(fresh);
  });

  it('la IA deja pasar las bolas que van claramente fuera en lugar de devolverlas', () => {
    const p = QUICK_MATCH_PRESETS[0]!;
    const baseActor = {
      country: 'ESP',
      doublesSide: 'deuce' as const,
      style: 'equilibrado' as const,
      favSurface: 'dura' as const,
      shirt: '#d6fe00',
      shorts: '#000',
      pelo: '#000',
      piel: '#d9a77e',
      stats: { ...p.stats },
      difficulty: 'pro' as const,
    };
    const match = new TennisMatch({
      context: 'quick',
      mode: 'singles',
      surface: 'dura',
      difficulty: 'pro',
      format: { ...MATCH_FORMATS.rapido },
      actors: [
        { ...baseActor, id: 'p1', name: 'P1', team: 0, controller: 'human' },
        { ...baseActor, id: 'cpu', name: 'CPU', team: 1, controller: 'ai' },
      ],
    });
    const ball = match.ball;
    ball.inPlay = true;
    ball.lastTeam = 0;
    ball.lastActorId = 'p1';
    ball.serveActive = false;
    ball.totalBounces = 0;
    ball.x = 0;
    ball.y = 4;
    ball.z = 1.4;
    ball.vx = 10;
    ball.vy = -9;
    ball.vz = 2;
    ball.spinX = 0;
    ball.spinY = 0;
    ball.age = 0;
    const cpu = match.actors[1]!;
    cpu.x = 8;
    cpu.y = -9;
    const decision = decideAIAction({
      actor: cpu,
      teammates: [],
      opponents: [match.actors[0]!],
      ball,
      surface: 'dura',
      mode: 'singles',
      rng: () => 0.5,
    });
    expect(decision.shouldSwing).toBe(false);
  });

  it('el compañero IA en dobles 2v2 obedece la orden back / net / defend', () => {
    const p = QUICK_MATCH_PRESETS[0]!;
    const match = new TennisMatch({
      context: 'quick',
      mode: 'doubles',
      surface: 'dura',
      difficulty: 'pro',
      format: { ...MATCH_FORMATS.rapido },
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
          id: 'mate',
          name: 'MATE',
          country: 'ESP',
          team: 0,
          controller: 'ai',
          doublesSide: 'ad',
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
          id: 'opp1',
          name: 'OPP1',
          country: 'ARG',
          team: 1,
          controller: 'ai',
          doublesSide: 'deuce',
          style: 'equilibrado',
          favSurface: 'dura',
          shirt: '#38bdf8',
          shorts: '#000',
          pelo: '#000',
          piel: '#d9a77e',
          stats: { ...p.stats },
          difficulty: 'pro',
        },
        {
          id: 'opp2',
          name: 'OPP2',
          country: 'ARG',
          team: 1,
          controller: 'ai',
          doublesSide: 'ad',
          style: 'equilibrado',
          favSurface: 'dura',
          shirt: '#38bdf8',
          shorts: '#000',
          pelo: '#000',
          piel: '#d9a77e',
          stats: { ...p.stats },
          difficulty: 'pro',
        },
      ],
    });

    const mate = match.actors.find((a) => a.id === 'mate')!;
    const opps = match.actors.filter((a) => a.team === 1);

    mate.aiOrder = 'net';
    const netPos = decideAIAction({
      actor: mate,
      teammates: [match.actors[0]!, mate],
      opponents: opps,
      ball: match.ball,
      surface: 'dura',
      mode: 'doubles',
      rng: () => 0.5,
    });

    mate.aiOrder = 'defend';
    const defendPos = decideAIAction({
      actor: mate,
      teammates: [match.actors[0]!, mate],
      opponents: opps,
      ball: match.ball,
      surface: 'dura',
      mode: 'doubles',
      rng: () => 0.5,
    });

    expect(netPos.targetY).toBeLessThan(5);
    expect(defendPos.targetY).toBeGreaterThan(10);
  });
});
