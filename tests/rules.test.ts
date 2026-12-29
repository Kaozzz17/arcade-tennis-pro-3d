import { describe, expect, it } from 'vitest';
import { MATCH_FORMATS, QUICK_MATCH_PRESETS } from '../src/core/constants';
import { formatTennisPoints, TennisMatch } from '../src/engine/partido';
import { evaluateLineCall } from '../src/engine/physics';
import type { MatchConfig } from '../src/types/game';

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

describe('Reglas ITF y puntuación', () => {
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
    const inside = evaluateLineCall(4.0, 5.0, 'singles', false, 'deuce', 1);
    expect(inside.inBounds).toBe(true);
    const outside = evaluateLineCall(4.35, 5.0, 'singles', false, 'deuce', 1);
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
