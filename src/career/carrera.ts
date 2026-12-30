import {
  COACHES,
  LEGACY_KEY,
  MATCH_FORMATS,
  MAX_UPGRADE_LEVEL,
  PHYSIO_COST_INJURED,
  PHYSIO_COST_NORMAL,
  QUICK_MATCH_PRESETS,
  RACKETS,
  ROLLING_WINDOW,
  STORAGE_KEY,
  TIER_RULES,
  TOTAL_WEEKS,
} from '../core/constants';
import type {
  ActiveTournament,
  ActorConfig,
  AIStyle,
  BracketMatch,
  CalendarEvent,
  CareerSave,
  CoachId,
  DifficultyId,
  DrillId,
  MatchConfig,
  MatchFormatId,
  MatchMode,
  PlayerStats,
  PointLedgerEntry,
  RacketId,
  RankingEntry,
  StatKey,
  SurfaceId,
  TournamentTier,
} from '../types/game';
import {
  CareerSaveV3Schema,
  LegacySaveV2Schema,
  parseCareerV3,
  sanitizeCoach,
  sanitizeDrillRecords,
  sanitizeOwnedRackets,
  sanitizeSurface,
  sanitizeUpgradeLevels,
} from './schemas';

const FIRST_NAMES = [
  'Lucas',
  'Mateo',
  'Diego',
  'Carlos',
  'Pablo',
  'Iker',
  'Nicolás',
  'Bruno',
  'Adrián',
  'Gael',
  'Tomás',
  'Enzo',
  'Leo',
  'Martín',
  'David',
  'Javier',
  'Samuel',
  'Daniel',
  'Raúl',
  'Óscar',
  'Alex',
  'Marco',
  'Hugo',
  'Álvaro',
  'Stefan',
  'Lukas',
  'Jannik',
  'Henri',
  'Felix',
  'Casper',
];

const LAST_NAMES = [
  'García',
  'Martínez',
  'López',
  'Sánchez',
  'Ruiz',
  'Navarro',
  'Torres',
  'Molina',
  'Vega',
  'Ferrer',
  'Soler',
  'Ramos',
  'Gil',
  'Serrano',
  'Blanco',
  'Ortega',
  'Castro',
  'Rubio',
  'Delgado',
  'Vargas',
  'Silva',
  'Moreno',
  'Santos',
  'Costa',
  'Rossi',
  'Bauer',
  'Muller',
  'Novak',
  'Kovacs',
  'Laurent',
];

const COUNTRIES = ['ESP', 'ARG', 'FRA', 'ITA', 'GER', 'USA', 'BRA', 'GBR', 'MEX', 'CHI', 'AUS', 'JPN'];
const SHIRT_COLORS = ['#38bdf8', '#fb923c', '#f8fafc', '#a855f7', '#4ade80', '#facc15', '#ec4899'];
const SHORTS_COLORS = ['#0f172a', '#111827', '#1e293b', '#172554', '#0b1120'];
const HAIR_COLORS = ['#171210', '#3a2618', '#6b4423', '#b88a44', '#475569', '#991b1b'];
const SKIN_COLORS = ['#f0c8a0', '#e0b48d', '#d29e74', '#b98156', '#8d5b38', '#5e3a22'];
const STYLES: AIStyle[] = ['equilibrado', 'pegador', 'defensivo', 'sacador'];
const SURFACES_LIST: SurfaceId[] = ['dura', 'tierra', 'hierba'];

/**
 * Rostro/país/estilo de los primeros jugadores del circuito ATP.
 * TODO: completar semejanzas individuales (pelo, piel, equipación y rasgos) para los 250;
 * de momento los 60 primeros usan identidad real y el resto apariencia determinista.
 */
const ATP_REAL_ROSTER: ReadonlyArray<{
  name: string;
  country: string;
  style: AIStyle;
  surface: SurfaceId;
}> = [
  { name: 'JANNIK SINNER', country: 'ITA', style: 'pegador', surface: 'dura' },
  { name: 'CARLOS ALCARAZ', country: 'ESP', style: 'equilibrado', surface: 'tierra' },
  { name: 'NOVAK DJOKOVIC', country: 'SRB', style: 'equilibrado', surface: 'dura' },
  { name: 'ALEXANDER ZVEREV', country: 'GER', style: 'sacador', surface: 'dura' },
  { name: 'DANIIL MEDVEDEV', country: 'RUS', style: 'defensivo', surface: 'dura' },
  { name: 'CASPER RUUD', country: 'NOR', style: 'defensivo', surface: 'tierra' },
  { name: 'ANDREY RUBLEV', country: 'RUS', style: 'pegador', surface: 'dura' },
  { name: 'TAYLOR FRITZ', country: 'USA', style: 'sacador', surface: 'dura' },
  { name: 'HUBERT HURKACZ', country: 'POL', style: 'sacador', surface: 'hierba' },
  { name: 'GRIGOR DIMITROV', country: 'BUL', style: 'equilibrado', surface: 'dura' },
  { name: 'STEFANOS TSITSIPAS', country: 'GRE', style: 'equilibrado', surface: 'tierra' },
  { name: 'HOLGER RUNE', country: 'DEN', style: 'pegador', surface: 'tierra' },
  { name: 'BEN SHELTON', country: 'USA', style: 'sacador', surface: 'dura' },
  { name: 'ALEX DE MINAUR', country: 'AUS', style: 'defensivo', surface: 'dura' },
  { name: 'TOMMY PAUL', country: 'USA', style: 'equilibrado', surface: 'dura' },
  { name: 'LORENZO MUSETTI', country: 'ITA', style: 'equilibrado', surface: 'tierra' },
  { name: 'FRANCES TIAFOE', country: 'USA', style: 'pegador', surface: 'dura' },
  { name: 'JAKUB MENSIK', country: 'CZE', style: 'sacador', surface: 'dura' },
  { name: 'JACK DRAPER', country: 'GBR', style: 'pegador', surface: 'dura' },
  { name: 'KAREN KHACHANOV', country: 'RUS', style: 'pegador', surface: 'dura' },
  { name: 'UGO HUMBERT', country: 'FRA', style: 'equilibrado', surface: 'dura' },
  { name: 'ARTHUR FILS', country: 'FRA', style: 'pegador', surface: 'tierra' },
  { name: 'LORENZO SONEGO', country: 'ITA', style: 'pegador', surface: 'dura' },
  { name: 'MATTEO BERRETTINI', country: 'ITA', style: 'sacador', surface: 'hierba' },
  { name: 'JIRI LEHECKA', country: 'CZE', style: 'pegador', surface: 'dura' },
  { name: 'ALEJANDRO DAVIDOVICH', country: 'ESP', style: 'defensivo', surface: 'tierra' },
  { name: 'SEBASTIAN KORDA', country: 'USA', style: 'equilibrado', surface: 'dura' },
  { name: 'FLAVIO COBOLLI', country: 'ITA', style: 'pegador', surface: 'tierra' },
  { name: 'ALEXANDER BUBLIK', country: 'KAZ', style: 'sacador', surface: 'dura' },
  { name: 'FELIX AUGER-ALIASSIME', country: 'CAN', style: 'sacador', surface: 'dura' },
  { name: 'ROBERTO BAUTISTA AGUT', country: 'ESP', style: 'defensivo', surface: 'dura' },
  { name: 'PABLO CARRENO BUSTA', country: 'ESP', style: 'defensivo', surface: 'dura' },
  { name: 'DENIS SHAPOVALOV', country: 'CAN', style: 'pegador', surface: 'dura' },
  { name: 'ADRIAN MANNARINO', country: 'FRA', style: 'defensivo', surface: 'hierba' },
  { name: 'BORNA CORIC', country: 'CRO', style: 'equilibrado', surface: 'dura' },
  { name: 'MARIN CILIC', country: 'CRO', style: 'sacador', surface: 'hierba' },
  { name: 'STAN WAWRINKA', country: 'SUI', style: 'pegador', surface: 'tierra' },
  { name: 'GAEL MONFILS', country: 'FRA', style: 'defensivo', surface: 'dura' },
  { name: 'KEI NISHIKORI', country: 'JPN', style: 'defensivo', surface: 'dura' },
  { name: 'NICK KYRGIOS', country: 'AUS', style: 'sacador', surface: 'hierba' },
  { name: 'CAMERON NORRIE', country: 'GBR', style: 'defensivo', surface: 'dura' },
  { name: 'FRANCISCO CERUNDOLO', country: 'ARG', style: 'pegador', surface: 'tierra' },
  { name: 'NICOLAS JARRY', country: 'CHI', style: 'sacador', surface: 'tierra' },
  { name: 'TOMAS MARTIN ETCHEVERRY', country: 'ARG', style: 'defensivo', surface: 'tierra' },
  { name: 'SEBASTIAN BAEZ', country: 'ARG', style: 'defensivo', surface: 'tierra' },
  { name: 'MARIANO NAVONE', country: 'ARG', style: 'defensivo', surface: 'tierra' },
  { name: 'JAUME MUNAR', country: 'ESP', style: 'defensivo', surface: 'tierra' },
  { name: 'JOAO FONSECA', country: 'BRA', style: 'pegador', surface: 'dura' },
  { name: 'ALEXEI POPYRIN', country: 'AUS', style: 'sacador', surface: 'dura' },
  { name: 'TOMAS MACHAC', country: 'CZE', style: 'pegador', surface: 'dura' },
  { name: 'ALEJANDRO TABILO', country: 'CHI', style: 'pegador', surface: 'tierra' },
  { name: 'BRANDON NAKASHIMA', country: 'USA', style: 'defensivo', surface: 'dura' },
  { name: 'GIOVANNI MPETSHI PERRICARD', country: 'FRA', style: 'sacador', surface: 'dura' },
  { name: 'NUNO BORGES', country: 'POR', style: 'equilibrado', surface: 'tierra' },
  { name: 'JAN-LENNARD STRUFF', country: 'GER', style: 'sacador', surface: 'dura' },
  { name: 'PEDRO MARTINEZ', country: 'ESP', style: 'defensivo', surface: 'tierra' },
  { name: 'THIAGO SEYBOTH WILD', country: 'BRA', style: 'pegador', surface: 'hierba' },
  { name: 'YOSHIHITO NISHIOKA', country: 'JPN', style: 'defensivo', surface: 'dura' },
  { name: 'MARCOS GIRON', country: 'USA', style: 'equilibrado', surface: 'dura' },
  { name: 'RINKY HIJIKATA', country: 'AUS', style: 'equilibrado', surface: 'dura' },
];
const TOTAL_ATP_RANKING = 250;

const ROUND_LABELS = ['R16', 'QF', 'SF', 'F'] as const;

export function roundLabel(round: number): string {
  return ROUND_LABELS[Math.max(0, Math.min(3, round))] ?? 'R16';
}

function safeNum(v: unknown, fallback = 0): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function getStorage(provided?: Storage | null): Storage | null {
  if (provided !== undefined) return provided;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/**
 * Reparte los puntos iniciales en 5 bloques con startAbs = 52 para evitar
 * que los puntos caduquen de golpe en la semana 2.
 */
export function distributeInitialLedger(totalPts: number, startAbs = ROLLING_WINDOW): PointLedgerEntry[] {
  const total = Math.max(0, Math.round(safeNum(totalPts, 0)));
  if (total === 0) return [];
  const baseAbs = Math.max(ROLLING_WINDOW, Math.round(safeNum(startAbs, ROLLING_WINDOW)));
  const fractions = [0.16, 0.18, 0.2, 0.22, 0.24];
  const offsets = [0, 8, 16, 24, 32];
  const out: PointLedgerEntry[] = [];
  let remaining = total;
  for (let i = 0; i < 5; i += 1) {
    const share = i === 4 ? remaining : Math.floor(total * (fractions[i] ?? 0.2));
    remaining -= share;
    if (share > 0) {
      out.push({ absWeek: baseAbs + (offsets[i] ?? 0), pts: share });
    }
  }
  return out;
}

export function sumActiveLedger(ledger: PointLedgerEntry[] | undefined, currentAbsWeek: number): number {
  if (!Array.isArray(ledger)) return 0;
  const cutoff = safeNum(currentAbsWeek, ROLLING_WINDOW) - ROLLING_WINDOW;
  let total = 0;
  for (const entry of ledger) {
    if (!entry) continue;
    if (safeNum(entry.absWeek, 0) > cutoff) {
      total += Math.max(0, Math.round(safeNum(entry.pts, 0)));
    }
  }
  return total;
}

export function generateSeasonCalendar(): CalendarEvent[] {
  const named: Record<number, { name: string; city: string; tier: TournamentTier; surface: SurfaceId }> = {
    3: { name: 'Open de Australia', city: 'Melbourne', tier: 'GRAND SLAM', surface: 'dura' },
    7: { name: 'Masters 1000 Indian Wells', city: 'Indian Wells', tier: 'ATP 1000', surface: 'dura' },
    14: { name: 'Masters 1000 Madrid', city: 'Madrid', tier: 'ATP 1000', surface: 'tierra' },
    18: { name: 'Roland Garros', city: 'París', tier: 'GRAND SLAM', surface: 'tierra' },
    23: { name: 'Wimbledon', city: 'Londres', tier: 'GRAND SLAM', surface: 'hierba' },
    28: { name: 'Masters 1000 Cincinnati', city: 'Cincinnati', tier: 'ATP 1000', surface: 'dura' },
    32: { name: 'US Open', city: 'Nueva York', tier: 'GRAND SLAM', surface: 'dura' },
    36: { name: 'Masters 1000 Shanghái', city: 'Shanghái', tier: 'ATP 1000', surface: 'dura' },
    40: { name: 'ATP Finals Tour', city: 'Turín', tier: 'FINALS', surface: 'dura' },
  };

  const cities = ['Sevilla', 'Valencia', 'Lyon', 'Acapulco', 'Basilea', 'Estoril', 'Ginebra', 'Viena', 'Mallorca', 'Múnich'];
  const calendar: CalendarEvent[] = [];

  for (let w = 1; w <= TOTAL_WEEKS; w += 1) {
    const fixed = named[w];
    if (fixed) {
      calendar.push({
        week: w,
        name: fixed.name,
        city: fixed.city,
        tier: fixed.tier,
        surface: fixed.surface,
        mode: 'singles',
        played: false,
      });
      continue;
    }

    const tier: TournamentTier =
      w % 5 === 0 ? 'ATP 500' : w % 2 === 0 ? 'ATP 250' : 'CHALLENGER';
    const surface: SurfaceId =
      w <= 10 ? 'dura' : w <= 19 ? 'tierra' : w <= 25 ? 'hierba' : 'dura';
    // Doubles every 4 weeks except Grand Slam & Finals
    const isDoubles = w % 4 === 0;
    const city = cities[w % cities.length] ?? 'Madrid';

    calendar.push({
      week: w,
      name: isDoubles ? `Dobles de ${city}` : `Open de ${city}`,
      city,
      tier,
      surface,
      mode: isDoubles ? 'doubles' : 'singles',
      played: false,
    });
  }

  return calendar;
}

function createNpcRankingEntry(i: number): RankingEntry {
  const totalNpc = TOTAL_ATP_RANKING - 1;
  const t = (i - 1) / Math.max(1, totalNpc - 1);
  const pts = Math.max(
    4,
    Math.round(3250 * Math.pow(1 - t, 2.05) + (totalNpc - i) * 0.6 * t),
  );
  const real = ATP_REAL_ROSTER[i - 1];
  const fn = FIRST_NAMES[(i * 7) % FIRST_NAMES.length] ?? 'Alex';
  const ln =
    LAST_NAMES[(i * 11 + Math.floor(i / FIRST_NAMES.length) * 7 + 3) % LAST_NAMES.length] ?? 'Vega';
  const style = real?.style ?? STYLES[i % STYLES.length] ?? 'equilibrado';
  const favSurface = real?.surface ?? SURFACES_LIST[i % SURFACES_LIST.length] ?? 'dura';
  const baseSkill = clamp(0.95 - t * 0.43, 0.5, 0.95);
  const styleMod = (k: StatKey): number => {
    if (style === 'pegador' && (k === 'pot' || k === 'saq')) return 0.06;
    if (style === 'defensivo' && (k === 'vel' || k === 'res')) return 0.06;
    if (style === 'sacador' && k === 'saq') return 0.08;
    if (style === 'equilibrado' && k === 'pre') return 0.04;
    return 0;
  };
  const topBoost = i <= 3 ? 0.04 : 0;

  return {
    id: `npc_${i}`,
    name: real?.name ?? `${fn} ${ln}`.toUpperCase(),
    country: real?.country ?? COUNTRIES[i % COUNTRIES.length] ?? 'ESP',
    isPlayer: false,
    style,
    favSurface,
    weakSide: i % 2 === 0 ? 'backhand' : 'forehand',
    firstServePct: 58 + ((i * 5) % 18),
    shirt: SHIRT_COLORS[(i * 3) % SHIRT_COLORS.length] ?? '#38bdf8',
    shorts: SHORTS_COLORS[i % SHORTS_COLORS.length] ?? '#0f172a',
    pelo: HAIR_COLORS[(i * 5) % HAIR_COLORS.length] ?? '#171210',
    piel: SKIN_COLORS[(i * 2) % SKIN_COLORS.length] ?? '#d9a77e',
    stats: {
      pot: clamp(baseSkill + styleMod('pot') + topBoost, 0.42, 0.96),
      pre: clamp(baseSkill + styleMod('pre') + topBoost, 0.42, 0.96),
      saq: clamp(baseSkill + styleMod('saq') + topBoost, 0.42, 0.96),
      vel: clamp(baseSkill + styleMod('vel') + topBoost, 0.42, 0.96),
      res: clamp(baseSkill + styleMod('res') + topBoost, 0.42, 0.96),
    },
    rank: i,
    prevRank: i,
    points: pts,
    pointLedger: distributeInitialLedger(pts, ROLLING_WINDOW),
  };
}

export function generateInitialRankings(player: {
  name: string;
  country: string;
  style: AIStyle;
  favSurface: SurfaceId;
  shirt: string;
  shorts: string;
  pelo: string;
  piel: string;
  stats: PlayerStats;
}): RankingEntry[] {
  const list: RankingEntry[] = [];

  // #1..#249: roster ATP (60 identidades reales + cantera determinista hasta 250).
  for (let i = 1; i <= TOTAL_ATP_RANKING - 1; i += 1) {
    list.push(createNpcRankingEntry(i));
  }

  // Jugador #250 con 2 pts: empieza desde abajo para escalar el Top 250.
  list.push({
    id: 'player',
    name: player.name.trim().toUpperCase() || 'JUGADOR PRO',
    country: player.country || 'ESP',
    isPlayer: true,
    style: player.style,
    favSurface: player.favSurface,
    weakSide: 'backhand',
    firstServePct: 62,
    shirt: player.shirt,
    shorts: player.shorts,
    pelo: player.pelo,
    piel: player.piel,
    stats: { ...player.stats },
    rank: TOTAL_ATP_RANKING,
    prevRank: TOTAL_ATP_RANKING,
    points: 2,
    pointLedger: distributeInitialLedger(2, ROLLING_WINDOW),
  });

  return list;
}

/** Completa plantillas antiguas (Top 100) hasta 250 sin perder los puntos existentes. */
export function ensureFullRanking(data: CareerSave | null | undefined): void {
  if (!data || !Array.isArray(data.rankings)) return;
  if (data.rankings.length >= TOTAL_ATP_RANKING) return;
  const existingIds = new Set(data.rankings.map((r) => r.id));
  const hasPlayer = data.rankings.some((r) => r.isPlayer);
  for (let i = 1; i <= TOTAL_ATP_RANKING - 1; i += 1) {
    const id = `npc_${i}`;
    if (existingIds.has(id)) continue;
    data.rankings.push(createNpcRankingEntry(i));
    existingIds.add(id);
  }
  if (!hasPlayer) {
    data.rankings.push({
      id: 'player',
      name: data.playerName,
      country: data.country,
      isPlayer: true,
      style: data.style,
      favSurface: data.favSurface,
      weakSide: 'backhand',
      firstServePct: 62,
      shirt: data.shirt,
      shorts: data.shorts,
      pelo: data.pelo,
      piel: data.piel,
      stats: getEffectivePlayerStats(data),
      rank: TOTAL_ATP_RANKING,
      prevRank: TOTAL_ATP_RANKING,
      points: 2,
      pointLedger: distributeInitialLedger(2, ROLLING_WINDOW),
    });
  }
  recomputeRankings(data);
}

/**
 * Comparador estrictamente antisimétrico para ordenar el Ranking Top 250:
 * points (desc) -> isPlayer (desc) -> prevRank (asc) -> id (asc)
 */
export function compareRankingEntries(a: RankingEntry, b: RankingEntry): number {
  const pa = safeNum(a.points, 0);
  const pb = safeNum(b.points, 0);
  if (pb !== pa) return pb - pa;
  if (a.isPlayer !== b.isPlayer) return a.isPlayer ? -1 : 1;
  const ra = safeNum(a.prevRank, 999);
  const rb = safeNum(b.prevRank, 999);
  if (ra !== rb) return ra - rb;
  if (a.id < b.id) return -1;
  if (a.id > b.id) return 1;
  return 0;
}

export function recomputeRankings(data: CareerSave | null | undefined): RankingEntry[] {
  if (!data || !Array.isArray(data.rankings)) return [];
  const absWeek = Math.max(ROLLING_WINDOW, Math.round(safeNum(data.absWeek, ROLLING_WINDOW)));
  for (const r of data.rankings) {
    if (!r) continue;
    r.prevRank = clamp(Math.round(safeNum(r.rank, TOTAL_ATP_RANKING)), 1, TOTAL_ATP_RANKING);
    if (Array.isArray(r.pointLedger) && r.pointLedger.length > 0) {
      r.points = sumActiveLedger(r.pointLedger, absWeek);
    } else {
      r.points = Math.max(0, Math.round(safeNum(r.points, 0)));
    }
  }
  data.rankings.sort(compareRankingEntries);
  data.rankings.forEach((r, idx) => {
    r.rank = idx + 1;
  });
  return data.rankings;
}

export function createNewCareer(input: {
  playerName: string;
  country?: string;
  style?: AIStyle;
  favSurface?: SurfaceId;
  shirt?: string;
  shorts?: string;
  pelo?: string;
  piel?: string;
}): CareerSave {
  const baseStats: PlayerStats = {
    pot: 0.56,
    pre: 0.56,
    saq: 0.56,
    vel: 0.56,
    res: 0.56,
  };
  const name = (input.playerName || 'JUGADOR PRO').trim().slice(0, 22).toUpperCase();
  const country = (input.country || 'ESP').trim().slice(0, 3).toUpperCase();
  const style = input.style ?? 'equilibrado';
  const favSurface = input.favSurface ?? 'dura';
  const shirt = input.shirt ?? '#d6fe00';
  const shorts = input.shorts ?? '#0f172a';
  const pelo = input.pelo ?? '#2c1d13';
  const piel = input.piel ?? '#e0b48d';

  const save: CareerSave = {
    version: 3,
    playerName: name,
    country,
    shirt,
    shorts,
    pelo,
    piel,
    style,
    favSurface,
    week: 1,
    absWeek: ROLLING_WINDOW,
    season: 1,
    money: 650,
    upPts: 2,
    energy: 100,
    injuredWeeks: 0,
    currentStreak: 0,
    maxStreak: 0,
    bestServeKmh: 0,
    titles: 0,
    baseStats,
    upgradeLevels: { pot: 0, pre: 0, saq: 0, vel: 0, res: 0 },
    trainingBonus: { pot: 0, pre: 0, saq: 0, vel: 0, res: 0 },
    ownedRackets: ['basica'],
    equippedRacket: 'basica',
    coach: 'none',
    preferredPartnerId: null,
    surfaceStats: {
      dura: { wins: 0, losses: 0 },
      tierra: { wins: 0, losses: 0 },
      hierba: { wins: 0, losses: 0 },
    },
    h2h: {},
    history: [],
    calendar: generateSeasonCalendar(),
    rankings: generateInitialRankings({
      name,
      country,
      style,
      favSurface,
      shirt,
      shorts,
      pelo,
      piel,
      stats: baseStats,
    }),
    activeTournament: null,
    drillRecords: { precision: 0, serve_target: 0, blocks: 0, reflex: 0 },
  };
  recomputeRankings(save);
  return save;
}

export function getEffectivePlayerStats(
  data: CareerSave | null | undefined,
  surface?: SurfaceId,
): PlayerStats {
  const base: PlayerStats = { pot: 0.56, pre: 0.56, saq: 0.56, vel: 0.56, res: 0.56 };
  if (!data) return base;
  const racket = RACKETS[data.equippedRacket] ?? RACKETS.basica;
  const coach = COACHES[data.coach] ?? COACHES.none;
  const keys: StatKey[] = ['pot', 'pre', 'saq', 'vel', 'res'];
  const out: PlayerStats = { ...base };
  // Sinergia de carrera: afinidad con la superficie y racha positiva.
  const affinity = surface && data.favSurface === surface ? 0.03 : 0;
  const streakBonus = Math.min(0.05, Math.floor(Math.max(0, safeNum(data.currentStreak, 0)) / 2) * 0.01);

  for (const k of keys) {
    const b = safeNum(data.baseStats?.[k], 0.56);
    const up = clamp(safeNum(data.upgradeLevels?.[k], 0), 0, MAX_UPGRADE_LEVEL) * 0.04;
    const tr = clamp(safeNum(data.trainingBonus?.[k], 0), 0, 0.25);
    const rk = safeNum(racket.bonuses[k], 0);
    const co = safeNum(coach.bonuses[k], 0);
    const injuryPen = safeNum(data.injuredWeeks, 0) > 0 ? -0.1 : 0;
    const energyPen = safeNum(data.energy, 100) < 40 ? -0.05 : 0;
    out[k] =
      Math.round(
        clamp(
          b + up + tr + rk + co + injuryPen + energyPen + affinity + streakBonus,
          0.35,
          1.2,
        ) * 100,
      ) / 100;
  }
  return out;
}

export function getPlayerEntry(data: CareerSave | null | undefined): RankingEntry | null {
  if (!data || !Array.isArray(data.rankings)) return null;
  return data.rankings.find((r) => r && r.isPlayer) ?? null;
}

export function syncPlayerEntry(data: CareerSave | null | undefined): void {
  if (!data) return;
  const entry = getPlayerEntry(data);
  if (!entry) return;
  entry.name = data.playerName;
  entry.country = data.country;
  entry.style = data.style;
  entry.favSurface = data.favSurface;
  entry.shirt = data.shirt;
  entry.shorts = data.shorts;
  entry.pelo = data.pelo;
  entry.piel = data.piel;
  entry.stats = getEffectivePlayerStats(data);
}

export function saveCareer(data: CareerSave | null | undefined, storage?: Storage | null): boolean {
  if (!data) return false;
  const st = getStorage(storage);
  if (!st) return false;
  try {
    syncPlayerEntry(data);
    st.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

/**
 * Migra una partida v2 (o parcial/corrupta) a v3 validando con Zod,
 * desplazando los ledgers si absWeek < 52 y guardándola en v3.
 */
export function migrateSave(raw: unknown, storage?: Storage | null): CareerSave | null {
  if (!raw || typeof raw !== 'object') return null;
  const parsedV2 = LegacySaveV2Schema.safeParse(raw);
  if (!parsedV2.success) return null;
  const src = parsedV2.data;

  const base = createNewCareer({
    playerName: typeof src.playerName === 'string' && src.playerName.trim() ? src.playerName : 'JUGADOR PRO',
    country: typeof src.country === 'string' ? src.country : 'ESP',
    style:
      src.style === 'pegador' ||
      src.style === 'defensivo' ||
      src.style === 'sacador' ||
      src.style === 'equilibrado' ||
      src.style === 'jefe'
        ? src.style
        : 'equilibrado',
    favSurface: sanitizeSurface(src.favSurface),
    shirt: typeof src.shirt === 'string' ? src.shirt : '#d6fe00',
    shorts: typeof src.shorts === 'string' ? src.shorts : '#0f172a',
    pelo: typeof src.pelo === 'string' ? src.pelo : '#2c1d13',
    piel: typeof src.piel === 'string' ? src.piel : '#e0b48d',
  });

  const rawAbs = Math.round(safeNum(src.absWeek, ROLLING_WINDOW));
  const shift = rawAbs < ROLLING_WINDOW ? ROLLING_WINDOW - Math.max(0, rawAbs) : 0;
  const finalAbs = Math.max(ROLLING_WINDOW, rawAbs + shift);

  const mergedCandidate: Record<string, unknown> = {
    ...base,
    ...src,
    version: 3,
    week: clamp(Math.round(safeNum(src.week, 1)), 1, TOTAL_WEEKS),
    absWeek: finalAbs,
    season: Math.max(1, Math.round(safeNum(src.season, 1))),
    money: Math.max(0, Math.round(safeNum(src.money, base.money))),
    upPts: Math.max(0, Math.round(safeNum(src.upPts, 0))),
    energy: clamp(Math.round(safeNum(src.energy, 100)), 0, 100),
    injuredWeeks: clamp(Math.round(safeNum(src.injuredWeeks, 0)), 0, 10),
    currentStreak: Math.max(0, Math.round(safeNum(src.currentStreak, 0))),
    maxStreak: Math.max(0, Math.round(safeNum(src.maxStreak, 0))),
    bestServeKmh: Math.max(0, Math.round(safeNum(src.bestServeKmh, 0))),
    titles: Math.max(0, Math.round(safeNum(src.titles, 0))),
    baseStats: src.baseStats ? { ...base.baseStats, ...src.baseStats } : base.baseStats,
    upgradeLevels: sanitizeUpgradeLevels(src.upgradeLevels ?? base.upgradeLevels),
    trainingBonus: src.trainingBonus ? { ...base.trainingBonus, ...src.trainingBonus } : base.trainingBonus,
    ownedRackets: sanitizeOwnedRackets(src.ownedRackets),
    equippedRacket:
      typeof src.equippedRacket === 'string' && sanitizeOwnedRackets(src.ownedRackets).includes(src.equippedRacket as RacketId)
        ? src.equippedRacket
        : 'basica',
    coach: sanitizeCoach(src.coach),
    preferredPartnerId: typeof src.preferredPartnerId === 'string' ? src.preferredPartnerId : null,
    surfaceStats: src.surfaceStats ? { ...base.surfaceStats, ...src.surfaceStats } : base.surfaceStats,
    h2h: src.h2h ?? {},
    history: Array.isArray(src.history) ? src.history : [],
    calendar: Array.isArray(src.calendar) && src.calendar.length >= TOTAL_WEEKS ? src.calendar : base.calendar,
    drillRecords: sanitizeDrillRecords(src.drillRecords ?? base.drillRecords),
  };

  if (Array.isArray(src.rankings) && src.rankings.length > 0) {
    mergedCandidate.rankings = src.rankings.map((entry: unknown, idx: number) => {
      const obj = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
      const rawLedger = Array.isArray(obj.pointLedger) ? obj.pointLedger : [];
      const shiftedLedger =
        rawLedger.length > 0
          ? rawLedger.map((le: unknown) => {
              const l = (le && typeof le === 'object' ? le : {}) as Record<string, unknown>;
              return {
                absWeek: safeNum(l.absWeek, ROLLING_WINDOW) + shift,
                pts: Math.max(0, Math.round(safeNum(l.pts, 0))),
              };
            })
          : distributeInitialLedger(safeNum(obj.points, 0), finalAbs);

      return {
        id: typeof obj.id === 'string' && obj.id ? obj.id : `npc_mig_${idx + 1}`,
        name: typeof obj.name === 'string' && obj.name ? obj.name : `JUGADOR ${idx + 1}`,
        country: typeof obj.country === 'string' ? obj.country : 'ESP',
        isPlayer: Boolean(obj.isPlayer),
        style: obj.style ?? 'equilibrado',
        favSurface: sanitizeSurface(obj.favSurface),
        weakSide: obj.weakSide === 'forehand' ? 'forehand' : 'backhand',
        firstServePct: safeNum(obj.firstServePct, 64),
        shirt: typeof obj.shirt === 'string' ? obj.shirt : '#38bdf8',
        shorts: typeof obj.shorts === 'string' ? obj.shorts : '#0f172a',
        pelo: typeof obj.pelo === 'string' ? obj.pelo : '#2c1d13',
        piel: typeof obj.piel === 'string' ? obj.piel : '#d9a77e',
        stats: obj.stats ?? { pot: 0.6, pre: 0.6, saq: 0.6, vel: 0.6, res: 0.6 },
        rank: clamp(Math.round(safeNum(obj.rank, idx + 1)), 1, TOTAL_ATP_RANKING),
        prevRank: clamp(Math.round(safeNum(obj.prevRank, idx + 1)), 1, TOTAL_ATP_RANKING),
        points: Math.max(0, Math.round(safeNum(obj.points, 0))),
        pointLedger: shiftedLedger,
      };
    });
  } else {
    mergedCandidate.rankings = base.rankings;
  }

  const validated = CareerSaveV3Schema.safeParse(mergedCandidate);
  if (!validated.success) return null;
  const save = validated.data as CareerSave;
  save.ownedRackets = sanitizeOwnedRackets(save.ownedRackets);
  if (!save.ownedRackets.includes(save.equippedRacket)) save.equippedRacket = 'basica';
  recomputeRankings(save);
  saveCareer(save, storage);
  return save;
}

export function loadCareer(storage?: Storage | null): CareerSave | null {
  const st = getStorage(storage);
  if (!st) return null;

  // Try v3 first
  try {
    const rawV3 = st.getItem(STORAGE_KEY);
    if (rawV3) {
      const parsed = JSON.parse(rawV3) as unknown;
      const valid = parseCareerV3(parsed);
      if (valid && valid.rankings.length > 0 && valid.calendar.length >= TOTAL_WEEKS) {
        if (valid.absWeek < ROLLING_WINDOW) {
          const migrated = migrateSave(valid, st);
          if (migrated) {
            ensureFullRanking(migrated);
            saveCareer(migrated, st);
          }
          return migrated;
        }
        ensureFullRanking(valid);
        recomputeRankings(valid);
        return valid;
      }
    }
  } catch {
    // Fall through to legacy v2 fallback
  }

  // Fallback to v2
  try {
    const rawV2 = st.getItem(LEGACY_KEY);
    if (rawV2) {
      const parsedV2 = JSON.parse(rawV2) as unknown;
      const migrated = migrateSave(parsedV2, st);
      if (migrated) {
        ensureFullRanking(migrated);
        saveCareer(migrated, st);
      }
      return migrated;
    }
  } catch {
    return null;
  }

  return null;
}

export function deleteCareer(storage?: Storage | null): void {
  const st = getStorage(storage);
  if (!st) return;
  try {
    st.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function fisherYatesShuffle<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

export function getPartnerCandidates(data: CareerSave | null | undefined): RankingEntry[] {
  if (!data || !Array.isArray(data.rankings)) return [];
  const top24 = data.rankings.filter((r) => !r.isPlayer && r.rank <= 24);
  const prefId = data.preferredPartnerId;
  if (prefId && !top24.some((r) => r.id === prefId)) {
    const pref = data.rankings.find((r) => r.id === prefId && !r.isPlayer);
    if (pref) {
      return [pref, ...top24];
    }
  }
  return top24;
}

export function getCurrentEvent(data: CareerSave | null | undefined): CalendarEvent | null {
  if (!data || !Array.isArray(data.calendar)) return null;
  const w = clamp(Math.round(safeNum(data.week, 1)), 1, TOTAL_WEEKS);
  return data.calendar.find((ev) => ev.week === w) ?? null;
}

export function canEnterTier(data: CareerSave | null | undefined, tier: TournamentTier): boolean {
  if (!data) return false;
  const player = getPlayerEntry(data);
  if (!player) return false;
  return player.rank <= TIER_RULES[tier].minRank;
}

export function startTournament(
  data: CareerSave | null | undefined,
  eventWeek?: number,
  rng: () => number = Math.random,
): ActiveTournament | null {
  if (!data || !Array.isArray(data.rankings) || data.rankings.length < 16) return null;
  const ev = eventWeek
    ? data.calendar.find((c) => c.week === eventWeek)
    : getCurrentEvent(data);
  if (!ev || ev.played) return null;

  const player = getPlayerEntry(data);
  if (!player) return null;
  if (player.rank > TIER_RULES[ev.tier].minRank) return null;

  const partnerId =
    ev.mode === 'doubles'
      ? data.preferredPartnerId && data.rankings.some((r) => r.id === data.preferredPartnerId && !r.isPlayer)
        ? data.preferredPartnerId
        : (getPartnerCandidates(data)[0]?.id ?? null)
      : null;

  // Eligible NPCs (exclude player and partner) without duplicates
  const eligible = data.rankings
    .filter((r) => !r.isPlayer && r.id !== partnerId)
    .slice(0, Math.min(data.rankings.length - 1, Math.max(24, TIER_RULES[ev.tier].minRank)));

  const pool = eligible.length >= 15 ? eligible : data.rankings.filter((r) => !r.isPlayer && r.id !== partnerId);
  const shuffled = fisherYatesShuffle(pool, rng).slice(0, 15);
  const participants: string[] = [player.id, ...shuffled.map((e) => e.id)];

  const matches: BracketMatch[] = [];
  // Round 0 (R16): 8 matches
  for (let slot = 0; slot < 8; slot += 1) {
    matches.push({
      id: `r0_m${slot}`,
      round: 0,
      slot,
      aId: participants[slot * 2] ?? null,
      bId: participants[slot * 2 + 1] ?? null,
      winnerId: null,
      score: '',
    });
  }
  // Round 1 (QF): 4 matches
  for (let slot = 0; slot < 4; slot += 1) {
    matches.push({ id: `r1_m${slot}`, round: 1, slot, aId: null, bId: null, winnerId: null, score: '' });
  }
  // Round 2 (SF): 2 matches
  for (let slot = 0; slot < 2; slot += 1) {
    matches.push({ id: `r2_m${slot}`, round: 2, slot, aId: null, bId: null, winnerId: null, score: '' });
  }
  // Round 3 (F): 1 match
  matches.push({ id: 'r3_m0', round: 3, slot: 0, aId: null, bId: null, winnerId: null, score: '' });

  const tournament: ActiveTournament = {
    eventWeek: ev.week,
    name: ev.name,
    tier: ev.tier,
    surface: ev.surface,
    mode: ev.mode,
    partnerId,
    participants,
    matches,
    currentRound: 0,
    paidRoundReached: -1,
    playerEliminated: false,
    championId: null,
  };

  data.activeTournament = tournament;
  return tournament;
}

export function getPlayerCurrentMatch(data: CareerSave | null | undefined): BracketMatch | null {
  const t = data?.activeTournament;
  const player = getPlayerEntry(data);
  if (!t || !player || t.playerEliminated || t.championId) return null;
  return (
    t.matches.find(
      (m) =>
        m.round === t.currentRound &&
        !m.winnerId &&
        (m.aId === player.id || m.bId === player.id),
    ) ?? null
  );
}

function advanceWinnerToNextRound(t: ActiveTournament, match: BracketMatch, winnerId: string): void {
  if (match.round >= 3) {
    t.championId = winnerId;
    return;
  }
  const nextRound = match.round + 1;
  const nextSlot = Math.floor(match.slot / 2);
  const next = t.matches.find((m) => m.round === nextRound && m.slot === nextSlot);
  if (!next) return;
  if (match.slot % 2 === 0) next.aId = winnerId;
  else next.bId = winnerId;
}

function simulateNpcMatch(
  data: CareerSave,
  match: BracketMatch,
  rng: () => number,
): void {
  if (match.winnerId || !match.aId || !match.bId) return;
  const a = data.rankings.find((r) => r.id === match.aId);
  const b = data.rankings.find((r) => r.id === match.bId);
  if (!a || !b) {
    match.winnerId = match.aId ?? match.bId;
    match.score = 'W/O';
    return;
  }
  const ratingA = a.points * 0.6 + (101 - a.rank) * 20;
  const ratingB = b.points * 0.6 + (101 - b.rank) * 20;
  const probA = clamp(ratingA / Math.max(1, ratingA + ratingB), 0.25, 0.75);
  const aWins = rng() < probA;
  match.winnerId = aWins ? a.id : b.id;
  match.score = aWins ? '6-4' : '3-6';
}

export interface TournamentMatchOutcome {
  moneyDelta: number;
  upPtsDelta: number;
  ptsDelta: number;
  roundLabel: string;
  injuredTriggered: boolean;
  tournamentWon: boolean;
}

/**
 * Aplica el resultado de un partido de torneo pagando money y upPts de forma
 * incremental entre rondas (sin duplicar premios ya cobrados respecto a TIER_RULES)
 * y aplicando posibles lesiones *después* de advanceWeek().
 */
export function applyTournamentMatchResult(
  data: CareerSave | null | undefined,
  won: boolean,
  scoreText: string,
  bestServeKmh = 0,
  rng: () => number = Math.random,
): TournamentMatchOutcome | null {
  if (!data || !data.activeTournament) return null;
  const t = data.activeTournament;
  const player = getPlayerEntry(data);
  const match = getPlayerCurrentMatch(data);
  if (!player || !match) return null;

  const opponentId = match.aId === player.id ? match.bId : match.aId;
  const opponent = data.rankings.find((r) => r.id === opponentId);
  const rule = TIER_RULES[t.tier];
  const rIdx = clamp(t.currentRound, 0, 3);

  // Record H2H & history & surface stats
  if (opponent) {
    const prev = data.h2h[opponent.id] ?? { wins: 0, losses: 0, lastResult: '' };
    if (won) prev.wins += 1;
    else prev.losses += 1;
    prev.lastResult = `${scoreText} (${t.name})`;
    data.h2h[opponent.id] = prev;

    data.history.unshift({
      id: `m_${Date.now()}_${Math.floor(rng() * 1000)}`,
      week: data.week,
      tournament: t.name,
      tier: t.tier,
      surface: t.surface,
      opponentId: opponent.id,
      opponentName: opponent.name,
      won,
      score: scoreText,
      round: roundLabel(rIdx),
      mode: t.mode,
    });
    if (data.history.length > 60) data.history.length = 60;
  }

  const sStat = data.surfaceStats[t.surface];
  if (won) {
    sStat.wins += 1;
    data.currentStreak += 1;
    if (data.currentStreak > data.maxStreak) data.maxStreak = data.currentStreak;
  } else {
    sStat.losses += 1;
    data.currentStreak = 0;
  }
  if (safeNum(bestServeKmh, 0) > data.bestServeKmh) {
    data.bestServeKmh = Math.round(safeNum(bestServeKmh, 0));
  }

  // Energy expenditure
  data.energy = clamp(data.energy - (won ? 14 : 18), 0, 100);

  // Simulate remaining matches in the same round
  match.winnerId = won ? player.id : (opponentId ?? player.id);
  match.score = scoreText;
  advanceWinnerToNextRound(t, match, match.winnerId);

  for (const m of t.matches) {
    if (m.round === rIdx && m.id !== match.id && !m.winnerId) {
      simulateNpcMatch(data, m, rng);
      if (m.winnerId) advanceWinnerToNextRound(t, m, m.winnerId);
    }
  }

  // Incremental prize & upPts payout (no double paying!)
  let moneyDelta = 0;
  let upPtsDelta = 0;
  let ptsDelta = 0;
  const prevPaidIdx = t.paidRoundReached;

  if (won) {
    const newPrizeTotal = rule.prize[rIdx] ?? 0;
    const oldPrizeTotal = prevPaidIdx >= 0 ? (rule.prize[prevPaidIdx] ?? 0) : 0;
    const newUpTotal = rule.upPts[rIdx] ?? 0;
    const oldUpTotal = prevPaidIdx >= 0 ? (rule.upPts[prevPaidIdx] ?? 0) : 0;
    const newPtsTotal = rule.pts[rIdx] ?? 0;
    const oldPtsTotal = prevPaidIdx >= 0 ? (rule.pts[prevPaidIdx] ?? 0) : 0;

    moneyDelta = Math.max(0, newPrizeTotal - oldPrizeTotal);
    upPtsDelta = Math.max(0, newUpTotal - oldUpTotal);
    ptsDelta = Math.max(0, newPtsTotal - oldPtsTotal);
    t.paidRoundReached = rIdx;
  } else if (prevPaidIdx < 0) {
    // Eliminated in R16: small participation prize (40% of R16 winner tier)
    moneyDelta = Math.round((rule.prize[0] ?? 100) * 0.45);
    ptsDelta = Math.max(2, Math.round((rule.pts[0] ?? 8) * 0.35));
  }

  data.money += moneyDelta;
  data.upPts += upPtsDelta;
  if (ptsDelta > 0) {
    player.pointLedger.push({ absWeek: data.absWeek, pts: ptsDelta });
  }

  let tournamentWon = false;
  let injuredTriggered = false;

  if (won && rIdx < 3) {
    t.currentRound += 1;
    recomputeRankings(data);
  } else {
    // Tournament concluded for the player
    if (won && rIdx === 3) {
      tournamentWon = true;
      data.titles += 1;
      t.championId = player.id;
    } else {
      t.playerEliminated = true;
      // Finish simulating the rest of the bracket for NPCs
      for (let r = rIdx + 1; r <= 3; r += 1) {
        for (const m of t.matches) {
          if (m.round === r && !m.winnerId) {
            simulateNpcMatch(data, m, rng);
            if (m.winnerId) advanceWinnerToNextRound(t, m, m.winnerId);
          }
        }
      }
    }

    // Mark calendar event as played
    const ev = data.calendar.find((c) => c.week === t.eventWeek);
    if (ev) {
      ev.played = true;
      ev.result = tournamentWon ? 'CAMPEÓN' : roundLabel(rIdx);
    }

    // Award NPC tournament points
    if (t.championId && t.championId !== player.id) {
      const champ = data.rankings.find((r) => r.id === t.championId);
      if (champ) champ.pointLedger.push({ absWeek: data.absWeek, pts: rule.pts[3] ?? 70 });
    }

    data.activeTournament = null;

    // Advance week first, THEN apply possible injury (Requirement #8.3!)
    const shouldInjure = data.energy <= 20 && rng() < 0.38;
    advanceWeek(data);
    if (shouldInjure) {
      data.injuredWeeks = 2;
      injuredTriggered = true;
    }
  }

  return {
    moneyDelta,
    upPtsDelta,
    ptsDelta,
    roundLabel: tournamentWon ? 'CAMPEÓN' : roundLabel(rIdx),
    injuredTriggered,
    tournamentWon,
  };
}

export function advanceWeek(data: CareerSave | null | undefined): void {
  if (!data) return;
  data.absWeek = Math.round(safeNum(data.absWeek, ROLLING_WINDOW)) + 1;
  data.week = Math.round(safeNum(data.week, 1)) + 1;
  if (data.injuredWeeks > 0) {
    data.injuredWeeks = Math.max(0, data.injuredWeeks - 1);
  }
  data.energy = clamp(data.energy + 12, 0, 100);

  if (data.week > TOTAL_WEEKS) {
    data.season += 1;
    data.week = 1;
    data.calendar = generateSeasonCalendar();
  }

  recomputeRankings(data);
}

export function restWeek(data: CareerSave | null | undefined): boolean {
  if (!data || data.activeTournament) return false;
  const ev = getCurrentEvent(data);
  if (ev && !ev.played) {
    ev.played = true;
    ev.result = 'DESCANSO';
  }
  data.energy = clamp(data.energy + 38, 0, 100);
  advanceWeek(data);
  return true;
}

export function usePhysio(data: CareerSave | null | undefined): {
  ok: boolean;
  cost: number;
  message: string;
} {
  if (!data) return { ok: false, cost: 0, message: 'No hay carrera activa.' };
  const cost = data.injuredWeeks > 0 ? PHYSIO_COST_INJURED : PHYSIO_COST_NORMAL;
  if (data.money < cost) {
    return { ok: false, cost, message: `Necesitas ${cost}€ para el fisio.` };
  }
  data.money -= cost;
  data.energy = 100;
  const wasInjured = data.injuredWeeks > 0;
  data.injuredWeeks = 0;
  return {
    ok: true,
    cost,
    message: wasInjured
      ? 'Lesión recuperada y energía al 100%.'
      : 'Fisio express completado: energía al 100%.',
  };
}

export function buyOrEquipRacket(
  data: CareerSave | null | undefined,
  racketId: RacketId,
): { ok: boolean; message: string } {
  if (!data) return { ok: false, message: 'No hay carrera activa.' };
  const def = RACKETS[racketId];
  if (!def) return { ok: false, message: 'Raqueta no válida.' };
  if (data.ownedRackets.includes(racketId)) {
    data.equippedRacket = racketId;
    syncPlayerEntry(data);
    return { ok: true, message: `${def.name} equipada.` };
  }
  if (data.money < def.price) {
    return { ok: false, message: `Necesitas ${def.price}€.` };
  }
  data.money -= def.price;
  data.ownedRackets.push(racketId);
  data.equippedRacket = racketId;
  syncPlayerEntry(data);
  return { ok: true, message: `Has comprado y equipado ${def.name}.` };
}

export function hireCoach(
  data: CareerSave | null | undefined,
  coachId: CoachId,
): { ok: boolean; message: string } {
  if (!data) return { ok: false, message: 'No hay carrera activa.' };
  const def = COACHES[coachId];
  if (!def) return { ok: false, message: 'Entrenador no válido.' };
  if (data.coach === coachId) {
    return { ok: true, message: `${def.name} ya está activo.` };
  }
  if (coachId !== 'none' && data.money < def.fee) {
    return { ok: false, message: `Necesitas ${def.fee}€ para contratar a ${def.name}.` };
  }
  if (coachId !== 'none') data.money -= def.fee;
  data.coach = coachId;
  syncPlayerEntry(data);
  return { ok: true, message: `Entrenador actualizado: ${def.name}.` };
}

export function upgradeStat(
  data: CareerSave | null | undefined,
  stat: StatKey,
): { ok: boolean; message: string } {
  if (!data) return { ok: false, message: 'No hay carrera activa.' };
  const cur = clamp(Math.round(safeNum(data.upgradeLevels[stat], 0)), 0, MAX_UPGRADE_LEVEL);
  if (cur >= MAX_UPGRADE_LEVEL) {
    return { ok: false, message: 'Nivel máximo alcanzado (NV 8).' };
  }
  const cost = cur < 3 ? 1 : cur < 6 ? 2 : 3;
  if (data.upPts < cost) {
    return { ok: false, message: `Necesitas ${cost} punto(s) de mejora.` };
  }
  data.upPts -= cost;
  data.upgradeLevels[stat] = cur + 1;
  syncPlayerEntry(data);
  return { ok: true, message: `${stat.toUpperCase()} subió a NV ${cur + 1}.` };
}

export function recordDrillScore(
  data: CareerSave | null | undefined,
  drill: DrillId,
  score: number,
): { isNewRecord: boolean; bonusMoney: number; bonusStat?: StatKey } {
  const s = Math.max(0, Math.round(safeNum(score, 0)));
  if (!data) return { isNewRecord: false, bonusMoney: 0 };
  const prev = safeNum(data.drillRecords[drill], 0);
  const isNewRecord = s > prev;
  if (isNewRecord) data.drillRecords[drill] = s;
  const bonusMoney = Math.round(s * 0.45);
  data.money += bonusMoney;

  const statMap: Record<DrillId, StatKey> = {
    precision: 'pre',
    serve_target: 'saq',
    blocks: 'pot',
    reflex: 'vel',
  };
  const bonusStat = statMap[drill];
  // Cada 100 puntos de minijuego consolidan +0.01 de entrenamiento (hasta +0.25).
  const tramos = Math.floor(s / 100);
  if (tramos > 0) {
    const actual = data.trainingBonus[bonusStat] ?? 0;
    const nuevo = Math.min(0.25, Math.max(actual, Math.round(tramos * 0.01 * 100) / 100));
    if (nuevo !== actual) {
      data.trainingBonus[bonusStat] = nuevo;
      syncPlayerEntry(data);
    }
  }
  return { isNewRecord, bonusMoney, bonusStat };
}

/**
 * Construye una configuración de partido rápido clonando presets y stats sin mutar originales.
 * Si hay carrera cargada, conserva id, team, controller: 'human', doublesSide, pelo y piel.
 */
export function getQuickMatchConfig(params: {
  career: CareerSave | null | undefined;
  opponentPresetId: string;
  surface: SurfaceId;
  difficulty: DifficultyId;
  formatId: MatchFormatId;
  mode: MatchMode;
}): MatchConfig {
  const preset =
    QUICK_MATCH_PRESETS.find((p) => p.id === params.opponentPresetId) ?? QUICK_MATCH_PRESETS[0]!;
  const format = { ...MATCH_FORMATS[params.formatId] };

  const humanActor: ActorConfig = params.career
    ? {
        id: 'player',
        name: params.career.playerName,
        country: params.career.country,
        team: 0,
        controller: 'human',
        doublesSide: 'deuce',
        style: params.career.style,
        favSurface: params.career.favSurface,
        shirt: params.career.shirt,
        shorts: params.career.shorts,
        pelo: params.career.pelo,
        piel: params.career.piel,
        stats: { ...getEffectivePlayerStats(params.career, params.surface) },
        difficulty: params.difficulty,
        rank: getPlayerEntry(params.career)?.rank ?? TOTAL_ATP_RANKING,
      }
    : {
        id: 'player',
        name: 'TÚ (PRO)',
        country: 'ESP',
        team: 0,
        controller: 'human',
        doublesSide: 'deuce',
        style: 'equilibrado',
        favSurface: params.surface,
        shirt: '#d6fe00',
        shorts: '#0f172a',
        pelo: '#2c1d13',
        piel: '#e0b48d',
        stats: { pot: 0.78, pre: 0.78, saq: 0.76, vel: 0.78, res: 0.8 },
        difficulty: params.difficulty,
      };

  const oppActor: ActorConfig = {
    id: preset.id,
    name: preset.name,
    country: preset.country,
    team: 1,
    controller: 'ai',
    doublesSide: 'deuce',
    style: preset.style,
    favSurface: preset.favSurface,
    shirt: preset.shirt,
    shorts: preset.shorts,
    pelo: preset.hair,
    piel: preset.skin,
    stats: { ...preset.stats },
    difficulty: params.difficulty,
    rank: preset.rank,
  };

  const actors: ActorConfig[] = [humanActor, oppActor];

  if (params.mode === 'doubles') {
    const partnerPreset =
      QUICK_MATCH_PRESETS.find((p) => p.id !== preset.id) ?? QUICK_MATCH_PRESETS[1]!;
    const opp2Preset =
      QUICK_MATCH_PRESETS.find((p) => p.id !== preset.id && p.id !== partnerPreset.id) ??
      QUICK_MATCH_PRESETS[2]!;

    actors.push(
      {
        id: `partner_${partnerPreset.id}`,
        name: partnerPreset.name,
        country: partnerPreset.country,
        team: 0,
        controller: 'ai',
        doublesSide: 'ad',
        style: partnerPreset.style,
        favSurface: partnerPreset.favSurface,
        shirt: humanActor.shirt,
        shorts: humanActor.shorts,
        pelo: partnerPreset.hair,
        piel: partnerPreset.skin,
        stats: { ...partnerPreset.stats },
        difficulty: params.difficulty,
        rank: partnerPreset.rank,
      },
      {
        id: `opp2_${opp2Preset.id}`,
        name: opp2Preset.name,
        country: opp2Preset.country,
        team: 1,
        controller: 'ai',
        doublesSide: 'ad',
        style: opp2Preset.style,
        favSurface: opp2Preset.favSurface,
        shirt: oppActor.shirt,
        shorts: oppActor.shorts,
        pelo: opp2Preset.hair,
        piel: opp2Preset.skin,
        stats: { ...opp2Preset.stats },
        difficulty: params.difficulty,
        rank: opp2Preset.rank,
      },
    );
  }

  return {
    context: 'quick',
    mode: params.mode,
    surface: params.surface,
    difficulty: params.difficulty,
    format,
    actors,
  };
}

export function buildTournamentMatchConfig(data: CareerSave | null | undefined): MatchConfig | null {
  if (!data || !data.activeTournament) return null;
  const t = data.activeTournament;
  const player = getPlayerEntry(data);
  const match = getPlayerCurrentMatch(data);
  if (!player || !match) return null;

  const opponentId = match.aId === player.id ? match.bId : match.aId;
  const opp = data.rankings.find((r) => r.id === opponentId);
  if (!opp) return null;

  const rule = TIER_RULES[t.tier];
  const humanActor: ActorConfig = {
    id: player.id,
    name: data.playerName,
    country: data.country,
    team: 0,
    controller: 'human',
    doublesSide: 'deuce',
    style: data.style,
    favSurface: data.favSurface,
    shirt: data.shirt,
    shorts: data.shorts,
    pelo: data.pelo,
    piel: data.piel,
    stats: { ...getEffectivePlayerStats(data, t.surface) },
    difficulty: rule.diff,
    rank: player.rank,
  };

  const oppActor: ActorConfig = {
    id: opp.id,
    name: opp.name,
    country: opp.country,
    team: 1,
    controller: 'ai',
    doublesSide: 'deuce',
    style: opp.style,
    favSurface: opp.favSurface,
    shirt: opp.shirt,
    shorts: opp.shorts,
    pelo: opp.pelo,
    piel: opp.piel,
    stats: { ...opp.stats },
    difficulty: rule.diff,
    rank: opp.rank,
  };

  const actors: ActorConfig[] = [humanActor, oppActor];

  if (t.mode === 'doubles') {
    const partner =
      data.rankings.find((r) => r.id === t.partnerId && !r.isPlayer) ??
      getPartnerCandidates(data)[0];
    const opp2 = data.rankings.find(
      (r) => !r.isPlayer && r.id !== opp.id && r.id !== partner?.id,
    );
    if (partner && opp2) {
      actors.push(
        {
          id: partner.id,
          name: partner.name,
          country: partner.country,
          team: 0,
          controller: 'ai',
          doublesSide: 'ad',
          style: partner.style,
          favSurface: partner.favSurface,
          shirt: humanActor.shirt,
          shorts: humanActor.shorts,
          pelo: partner.pelo,
          piel: partner.piel,
          stats: { ...partner.stats },
          difficulty: rule.diff,
          rank: partner.rank,
        },
        {
          id: opp2.id,
          name: opp2.name,
          country: opp2.country,
          team: 1,
          controller: 'ai',
          doublesSide: 'ad',
          style: opp2.style,
          favSurface: opp2.favSurface,
          shirt: oppActor.shirt,
          shorts: oppActor.shorts,
          pelo: opp2.pelo,
          piel: opp2.piel,
          stats: { ...opp2.stats },
          difficulty: rule.diff,
          rank: opp2.rank,
        },
      );
    }
  }

  return {
    context: 'career',
    mode: t.mode,
    surface: t.surface,
    difficulty: rule.diff,
    format: {
      id: t.tier === 'CHALLENGER' ? 'rapido' : 'pro',
      label: `${t.tier} · ${rule.games} juegos`,
      gamesPerSet: rule.games,
      setsToWin: 1,
      winByTwo: rule.winByTwo,
      tiebreak: rule.tiebreak,
    },
    actors,
    tournamentName: t.name,
    tournamentTier: t.tier,
    roundName: roundLabel(t.currentRound),
  };
}

export function buildDemoMatchConfig(): MatchConfig {
  const a = QUICK_MATCH_PRESETS[2]!;
  const b = QUICK_MATCH_PRESETS[4]!;
  return {
    context: 'demo',
    mode: 'singles',
    surface: 'dura',
    difficulty: 'pro',
    format: { ...MATCH_FORMATS.pro },
    actors: [
      {
        id: 'demo_a',
        name: a.name,
        country: a.country,
        team: 0,
        controller: 'ai',
        doublesSide: 'deuce',
        style: a.style,
        favSurface: a.favSurface,
        shirt: a.shirt,
        shorts: a.shorts,
        pelo: a.hair,
        piel: a.skin,
        stats: { ...a.stats },
        difficulty: 'pro',
        rank: a.rank,
      },
      {
        id: 'demo_b',
        name: b.name,
        country: b.country,
        team: 1,
        controller: 'ai',
        doublesSide: 'deuce',
        style: b.style,
        favSurface: b.favSurface,
        shirt: b.shirt,
        shorts: b.shorts,
        pelo: b.hair,
        piel: b.skin,
        stats: { ...b.stats },
        difficulty: 'pro',
        rank: b.rank,
      },
    ],
  };
}
