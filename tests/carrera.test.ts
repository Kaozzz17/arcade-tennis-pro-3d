import { describe, expect, it } from 'vitest';
import {
  advanceWeek,
  applyTournamentMatchResult,
  buildTournamentMatchConfig,
  compareRankingEntries,
  createNewCareer,
  distributeInitialLedger,
  getPartnerCandidates,
  getPlayerEntry,
  getQuickMatchConfig,
  loadCareer,
  migrateSave,
  recomputeRankings,
  startTournament,
} from '../src/career/carrera';
import { LEGACY_KEY, QUICK_MATCH_PRESETS, ROLLING_WINDOW, STORAGE_KEY, TIER_RULES } from '../src/core/constants';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

describe('Carrera Top 250 ATP', () => {
  it('crea exactamente 250 jugadores ficticios con npc_1 KAITO ARANDA (3250 pts) y jugador #250 (2 pts)', () => {
    const career = createNewCareer({ playerName: 'TEST PRO' });
    expect(career.rankings).toHaveLength(250);
    const boss = career.rankings.find((r) => r.id === 'npc_1');
    expect(boss?.name).toBe('KAITO ARANDA');
    expect(boss?.rank).toBe(1);
    expect(boss?.points).toBe(3250);
    const player = getPlayerEntry(career);
    expect(player?.rank).toBe(250);
    expect(player?.points).toBe(2);
    expect(career.calendar).toHaveLength(40);
  });

  it('distributeInitialLedger reparte puntos en 5 bloques desde absWeek = 52', () => {
    const ledger = distributeInitialLedger(1000, ROLLING_WINDOW);
    expect(ledger).toHaveLength(5);
    expect(ledger.every((e) => e.absWeek >= ROLLING_WINDOW)).toBe(true);
    const total = ledger.reduce((acc, e) => acc + e.pts, 0);
    expect(total).toBe(1000);
  });

  it('migrateSave valida con Zod, desplaza ledgers si absWeek < 52 y hace fallback de v3 corrupto a v2', () => {
    const storage = new MemoryStorage();
    const legacyV2 = {
      playerName: 'LEGACY ACE',
      week: 4,
      absWeek: 10,
      money: 999,
      rankings: [
        { id: 'npc_1', name: 'SANDRO REY', points: 3250, rank: 1, pointLedger: [{ absWeek: 5, pts: 3250 }] },
        { id: 'player', name: 'LEGACY ACE', isPlayer: true, points: 50, rank: 2, pointLedger: [{ absWeek: 6, pts: 50 }] },
      ],
    };
    storage.setItem(STORAGE_KEY, '{corrupt json!!!');
    storage.setItem(LEGACY_KEY, JSON.stringify(legacyV2));

    const loaded = loadCareer(storage);
    expect(loaded).not.toBeNull();
    expect(loaded?.version).toBe(3);
    expect(loaded?.absWeek).toBeGreaterThanOrEqual(ROLLING_WINDOW);
    expect(loaded?.ownedRackets).toContain('basica');
    expect(loaded?.coach).toBe('none');
    expect(loaded?.rankings[0]?.pointLedger[0]?.absWeek).toBeGreaterThanOrEqual(47);
    expect(storage.getItem(STORAGE_KEY)).toContain('"version":3');
  });

  it('recomputeRankings usa un comparador estrictamente antisimétrico', () => {
    const career = createNewCareer({ playerName: 'ANTISYM' });
    const a = { ...career.rankings[1]!, points: 500, prevRank: 20, id: 'b_id', isPlayer: false };
    const b = { ...career.rankings[2]!, points: 500, prevRank: 20, id: 'a_id', isPlayer: false };
    expect(compareRankingEntries(a, b)).toBe(-compareRankingEntries(b, a));
    expect(compareRankingEntries(a, a)).toBe(0);

    recomputeRankings(career);
    expect(career.rankings[0]?.rank).toBe(1);
    expect(career.rankings[249]?.rank).toBe(250);
  });

  it('startTournament baraja sin duplicar NPCs en el cuadro', () => {
    const career = createNewCareer({ playerName: 'DRAW CHECK' });
    const t = startTournament(career, 1, () => 0.42);
    expect(t).not.toBeNull();
    expect(t!.participants).toHaveLength(16);
    expect(new Set(t!.participants).size).toBe(16);
  });

  it('applyTournamentMatchResult paga money y upPts de forma incremental sin duplicar', () => {
    const career = createNewCareer({ playerName: 'PRIZE CHECK' });
    career.money = 0;
    career.upPts = 0;
    const t = startTournament(career, 1, () => 0.25);
    expect(t).not.toBeNull();
    const rule = TIER_RULES[t!.tier];

    const r0 = applyTournamentMatchResult(career, true, '2-0', 180, () => 0.9);
    const r1 = applyTournamentMatchResult(career, true, '2-1', 185, () => 0.9);
    const r2 = applyTournamentMatchResult(career, true, '2-0', 190, () => 0.9);
    const r3 = applyTournamentMatchResult(career, true, '2-0', 195, () => 0.9);

    const totalMoney = (r0?.moneyDelta ?? 0) + (r1?.moneyDelta ?? 0) + (r2?.moneyDelta ?? 0) + (r3?.moneyDelta ?? 0);
    const totalUp = (r0?.upPtsDelta ?? 0) + (r1?.upPtsDelta ?? 0) + (r2?.upPtsDelta ?? 0) + (r3?.upPtsDelta ?? 0);

    expect(totalMoney).toBe(rule.prize[3]);
    expect(totalUp).toBe(rule.upPts[3]);
    expect(career.money).toBe(rule.prize[3]);
    expect(career.titles).toBe(1);
  });

  it('lesión (injuredWeeks = 2) se aplica después de advanceWeek()', () => {
    const career = createNewCareer({ playerName: 'INJURY TEST' });
    career.energy = 10; // low energy triggers injury with rng = 0.05
    startTournament(career, 1, () => 0.3);
    const res = applyTournamentMatchResult(career, false, '0-2', 150, () => 0.05);
    expect(res?.injuredTriggered).toBe(true);
    expect(career.injuredWeeks).toBe(2);
    advanceWeek(career);
    expect(career.injuredWeeks).toBe(1);
  });

  it('getQuickMatchConfig y buildTournamentMatchConfig clonan sin mutar presets y conservan identidad', () => {
    const presetOrig = structuredClone(QUICK_MATCH_PRESETS[0]!);
    const career = createNewCareer({ playerName: 'CLONE HERO', pelo: '#111111', piel: '#e0b48d' });
    const quick = getQuickMatchConfig({
      career,
      opponentPresetId: presetOrig.id,
      surface: 'tierra',
      difficulty: 'pro',
      formatId: 'pro',
      mode: 'doubles',
    });

    quick.actors[1]!.stats.pot = 0.01;
    expect(QUICK_MATCH_PRESETS[0]!.stats.pot).toBe(presetOrig.stats.pot);
    expect(quick.actors[0]!.id).toBe('player');
    expect(quick.actors[0]!.team).toBe(0);
    expect(quick.actors[0]!.controller).toBe('human');
    expect(quick.actors[0]!.doublesSide).toBe('deuce');
    expect(quick.actors[0]!.pelo).toBe('#111111');
    expect(quick.actors[0]!.piel).toBe('#e0b48d');

    startTournament(career, 1, () => 0.5);
    const tourCfg = buildTournamentMatchConfig(career);
    expect(tourCfg).not.toBeNull();
    tourCfg!.actors[0]!.stats.saq = 0.01;
    expect(career.baseStats.saq).toBeCloseTo(0.56, 2);
  });

  it('getPartnerCandidates mantiene visible preferredPartnerId fuera del Top 24', () => {
    const career = createNewCareer({ playerName: 'DOUBLES' });
    const outsideTop24 = career.rankings.find((r) => !r.isPlayer && r.rank === 65)!;
    career.preferredPartnerId = outsideTop24.id;
    const candidates = getPartnerCandidates(career);
    expect(candidates.some((c) => c.id === outsideTop24.id)).toBe(true);
  });

  it('protege métodos públicos frente a null y NaN', () => {
    expect(recomputeRankings(null)).toEqual([]);
    expect(migrateSave(null)).toBeNull();
    expect(getPlayerEntry(undefined)).toBeNull();
    expect(startTournament(null)).toBeNull();
  });
});
