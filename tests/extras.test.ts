import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MATCH_FORMATS } from '../src/core/constants';
import {
  calcularDeltaElo,
  cargarRanked,
  clasificacionRankedLocal,
  divisionDeElo,
  eloRivalSugerido,
  estadoRankedInicial,
  registrarPartidaRanked,
} from '../src/core/ranked';
import {
  LOGROS,
  cargarMeta,
  estadoMetaInicial,
  logrosCompletados,
  marcarRetoCompletado,
  registrarEventoMeta,
  retoDiario,
} from '../src/core/meta';
import {
  DRILL_CATALOG,
  estrellasMinijuego,
  loadMinigameRecords,
  saveMinigameRecord,
} from '../src/ui/drills';
import { getRadioBola, getShotGravity, configurarMutadoresFisica } from '../src/engine/physics';
import { COURT } from '../src/core/constants';
import { TennisMatch } from '../src/engine/partido';
import type { ActorConfig, MatchConfig } from '../src/types/game';
import {
  cargarPreferencias,
  guardarPreferencias,
  preferenciasPorDefecto,
} from '../src/core/preferencias';

class MemoriaStorage {
  private datos = new Map<string, string>();
  getItem(k: string): string | null {
    return this.datos.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.datos.set(k, String(v));
  }
  removeItem(k: string): void {
    this.datos.delete(k);
  }
  clear(): void {
    this.datos.clear();
  }
  key(i: number): string | null {
    return Array.from(this.datos.keys())[i] ?? null;
  }
  get length(): number {
    return this.datos.size;
  }
}

function actor(id: string, team: 0 | 1, human: boolean): ActorConfig {
  return {
    id,
    name: id,
    country: 'ESP',
    team,
    controller: human ? 'human' : 'ai',
    doublesSide: 'deuce',
    style: 'equilibrado',
    favSurface: 'dura',
    shirt: '#38bdf8',
    shorts: '#0f172a',
    pelo: '#171210',
    piel: '#e0b48d',
    stats: { pot: 0.7, pre: 0.7, saq: 0.7, vel: 0.7, res: 0.7 },
    difficulty: 'estandar',
  };
}

function configBase(overrides: Partial<MatchConfig> = {}): MatchConfig {
  return {
    context: 'quick',
    mode: 'singles',
    surface: 'dura',
    difficulty: 'estandar',
    format: { ...MATCH_FORMATS.rapido },
    actors: [actor('humano', 0, true), actor('rival', 1, false)],
    ...overrides,
  };
}

beforeEach(() => {
  const storage = new MemoriaStorage();
  (globalThis as unknown as { localStorage: Storage }).localStorage = storage as unknown as Storage;
});

afterEach(() => {
  configurarMutadoresFisica(undefined);
});

describe('ranked local', () => {
  it('calcula ELO esperado y delta coherente', () => {
    const iguales = calcularDeltaElo(1000, 1000, true, 1, 20);
    expect(iguales).toBe(16);
    const derrota = calcularDeltaElo(1000, 1000, false, 1, 20);
    expect(derrota).toBe(-16);
    const sorpresa = calcularDeltaElo(1000, 1400, true, 1, 20);
    expect(sorpresa).toBeGreaterThan(iguales);
  });

  it('registra victorias, rachas y divisiones Bronce→Leyenda', () => {
    const inicial = estadoRankedInicial('2027-T1');
    const res = registrarPartidaRanked(inicial, {
      gano: true,
      eloRival: 1000,
      rival: 'RIVAL TEST',
      marcador: '3-0',
    });
    expect(res.estado.elo).toBeGreaterThan(1000);
    expect(res.estado.victorias).toBe(1);
    expect(res.estado.racha).toBe(1);
    expect(res.estado.historial).toHaveLength(1);
    expect(divisionDeElo(0).nombre).toBe('Bronce');
    expect(divisionDeElo(1000).nombre).toBe('Plata');
    expect(divisionDeElo(2100).nombre).toBe('Leyenda');
    const guardado = cargarRanked();
    expect(guardado.elo).toBe(res.estado.elo);
  });

  it('empareja rivales cercanos y genera clasificación local con el jugador', () => {
    const elo = eloRivalSugerido(1200, 0.5);
    expect(elo).toBeGreaterThanOrEqual(1050);
    expect(elo).toBeLessThanOrEqual(1350);
    const clasificacion = clasificacionRankedLocal(estadoRankedInicial());
    expect(clasificacion).toHaveLength(16);
    expect(clasificacion.some((f) => f.esJugador)).toBe(true);
  });
});

describe('logros, reto diario y álbum', () => {
  it('el reto diario es determinista para una misma fecha', () => {
    const a = retoDiario(new Date(2027, 0, 2));
    const b = retoDiario(new Date(2027, 0, 2));
    expect(a).toEqual(b);
    expect(a.fecha).toBe('2027-01-02');
    expect(['dura', 'tierra', 'hierba']).toContain(a.surface);
    expect(['rapido', 'pro', 'tiebreak7']).toContain(a.formatId);
  });

  it('acumula estadísticas, desbloquea logros y marca el reto', () => {
    const meta = estadoMetaInicial();
    expect(logrosCompletados(meta).size).toBe(0);
    const tras = registrarEventoMeta('victoria', 1);
    expect(tras.victorias).toBe(1);
    expect(logrosCompletados(tras).has('primera_victoria')).toBe(true);
    registrarEventoMeta('ace', 100);
    const conAces = cargarMeta();
    expect(conAces.aces).toBe(100);
    expect(logrosCompletados(conAces).has('cien_aces')).toBe(true);
    expect(LOGROS.length).toBeGreaterThanOrEqual(10);
    marcarRetoCompletado(new Date(2027, 0, 2));
    expect(retoDiario(new Date(2027, 0, 2)).completado).toBe(true);
    expect(retoDiario(new Date(2027, 0, 3)).completado).toBe(false);
  });
});

describe('preferencias y controles', () => {
  it('guarda y carga preferencias con teclas personalizadas', () => {
    const prefs = preferenciasPorDefecto();
    prefs.crt = true;
    prefs.teclas.plano = 'KeyF';
    guardarPreferencias(prefs);
    const cargadas = cargarPreferencias();
    expect(cargadas.crt).toBe(true);
    expect(cargadas.teclas.plano).toBe('KeyF');
  });
});

describe('formatos especiales y mutadores', () => {
  it('tie-break a 7 empieza directamente en tie-break y se gana por 2', () => {
    const m = new TennisMatch(
      configBase({ format: { ...MATCH_FORMATS.tiebreak7 } }),
    );
    expect(m.score.isTiebreak).toBe(true);
    for (let i = 0; i < 6; i += 1) m.awardPoint(0);
    for (let i = 0; i < 6; i += 1) m.awardPoint(1);
    expect(m.score.matchOver).toBe(false); // 6-6
    m.awardPoint(0);
    expect(m.score.matchOver).toBe(false); // 7-6 todavía no decide
    m.awardPoint(0);
    expect(m.score.matchOver).toBe(true);
    expect(m.score.winnerTeam).toBe(0);
  });

  it('muerte súbita decide el partido en el primer punto', () => {
    const m = new TennisMatch(
      configBase({ format: { ...MATCH_FORMATS.muerte_subita } }),
    );
    expect(m.isMatchPoint()).toBe(true);
    m.awardPoint(1);
    expect(m.score.matchOver).toBe(true);
    expect(m.score.winnerTeam).toBe(1);
  });

  it('bola gigante amplía el radio y gravedad lunar reduce la gravedad', () => {
    configurarMutadoresFisica(undefined);
    expect(getRadioBola()).toBe(COURT.BALL_RADIUS);
    const gNormal = getShotGravity('flat');
    configurarMutadoresFisica({ bolaGigante: true, gravedadLunar: true });
    expect(getRadioBola()).toBeGreaterThan(COURT.BALL_RADIUS);
    expect(getShotGravity('flat')).toBeLessThan(gNormal);
  });
});

describe('catálogo de minijuegos', () => {
  it('incluye los 13 minijuegos con ids únicos, estrellas y récords', () => {
    const ids = DRILL_CATALOG.map((d) => d.id);
    expect(ids).toHaveLength(13);
    expect(new Set(ids).size).toBe(13);
    for (const meta of DRILL_CATALOG) {
      expect(estrellasMinijuego(meta.id, 0)).toBe(0);
      expect(estrellasMinijuego(meta.id, meta.estrellas[2])).toBe(3);
    }
    expect(saveMinigameRecord('billar', 500)).toBe(true);
    expect(saveMinigameRecord('billar', 400)).toBe(false);
    expect(loadMinigameRecords().billar).toBe(500);
    expect(saveMinigameRecord('precision', 700)).toBe(true);
    expect(loadMinigameRecords().precision).toBe(700);
  });
});
