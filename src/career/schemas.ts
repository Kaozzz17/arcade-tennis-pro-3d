import { z } from 'zod';
import type {
  CareerSave,
  CoachId,
  DrillId,
  GameSettings,
  RacketId,
  StatKey,
  SurfaceId,
} from '../types/game';

const finiteNum = (fallback: number, min = -Infinity, max = Infinity) =>
  z.preprocess(
    (v) => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v)),
    z.number().finite().catch(fallback),
  ).transform((n) => Math.max(min, Math.min(max, n)));

export const StatsSchema = z.object({
  pot: finiteNum(0.55, 0, 1.5),
  pre: finiteNum(0.55, 0, 1.5),
  saq: finiteNum(0.55, 0, 1.5),
  vel: finiteNum(0.55, 0, 1.5),
  res: finiteNum(0.55, 0, 1.5),
});

export const UpgradeLevelsSchema = z.object({
  pot: finiteNum(0, 0, 8),
  pre: finiteNum(0, 0, 8),
  saq: finiteNum(0, 0, 8),
  vel: finiteNum(0, 0, 8),
  res: finiteNum(0, 0, 8),
});

export const PointLedgerEntrySchema = z.object({
  absWeek: finiteNum(52, 0, 100000),
  pts: finiteNum(0, 0, 20000),
});

export const SurfaceIdSchema = z.enum(['dura', 'tierra', 'hierba']).catch('dura');
export const AIStyleSchema = z
  .enum(['equilibrado', 'pegador', 'defensivo', 'sacador', 'jefe'])
  .catch('equilibrado');
export const TournamentTierSchema = z
  .enum(['CHALLENGER', 'ATP 250', 'ATP 500', 'ATP 1000', 'GRAND SLAM', 'FINALS'])
  .catch('CHALLENGER');
export const MatchModeSchema = z.enum(['singles', 'doubles']).catch('singles');
export const RacketIdSchema = z
  .enum(['basica', 'control', 'potencia', 'pro', 'leyenda'])
  .catch('basica');
export const CoachIdSchema = z
  .enum(['none', 'counter', 'serve_volley', 'baseliner'])
  .catch('none');

export const RankingEntrySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).default('JUGADOR'),
  country: z.string().default('ESP'),
  isPlayer: z.boolean().default(false),
  style: AIStyleSchema.default('equilibrado'),
  favSurface: SurfaceIdSchema.default('dura'),
  weakSide: z.enum(['forehand', 'backhand']).catch('backhand').default('backhand'),
  firstServePct: finiteNum(64, 40, 95),
  shirt: z.string().default('#38bdf8'),
  shorts: z.string().default('#0f172a'),
  pelo: z.string().default('#2c1d13'),
  piel: z.string().default('#d9a77e'),
  stats: StatsSchema.default({ pot: 0.6, pre: 0.6, saq: 0.6, vel: 0.6, res: 0.6 }),
  rank: finiteNum(100, 1, 100),
  prevRank: finiteNum(100, 1, 100),
  points: finiteNum(0, 0, 50000),
  pointLedger: z.array(PointLedgerEntrySchema).default([]),
});

export const SurfaceRecordSchema = z.object({
  wins: finiteNum(0, 0, 10000),
  losses: finiteNum(0, 0, 10000),
});

export const H2HRecordSchema = z.object({
  wins: finiteNum(0, 0, 10000),
  losses: finiteNum(0, 0, 10000),
  lastResult: z.string().default(''),
});

export const HistoryEntrySchema = z.object({
  id: z.string(),
  week: finiteNum(1, 1, 10000),
  tournament: z.string(),
  tier: z
    .enum(['CHALLENGER', 'ATP 250', 'ATP 500', 'ATP 1000', 'GRAND SLAM', 'FINALS', 'QUICK', 'EXHIBITION'])
    .catch('CHALLENGER'),
  surface: SurfaceIdSchema,
  opponentId: z.string(),
  opponentName: z.string(),
  won: z.boolean(),
  score: z.string(),
  round: z.string(),
  mode: MatchModeSchema,
});

export const CalendarEventSchema = z.object({
  week: finiteNum(1, 1, 40),
  name: z.string(),
  city: z.string().default('Tour'),
  tier: TournamentTierSchema,
  surface: SurfaceIdSchema,
  mode: MatchModeSchema,
  played: z.boolean().default(false),
  result: z.string().optional(),
});

export const BracketMatchSchema = z.object({
  id: z.string(),
  round: finiteNum(0, 0, 3),
  slot: finiteNum(0, 0, 15),
  aId: z.string().nullable(),
  bId: z.string().nullable(),
  winnerId: z.string().nullable(),
  score: z.string().default(''),
});

export const ActiveTournamentSchema = z.object({
  eventWeek: finiteNum(1, 1, 40),
  name: z.string(),
  tier: TournamentTierSchema,
  surface: SurfaceIdSchema,
  mode: MatchModeSchema,
  partnerId: z.string().nullable().default(null),
  participants: z.array(z.string()),
  matches: z.array(BracketMatchSchema),
  currentRound: finiteNum(0, 0, 3),
  paidRoundReached: finiteNum(-1, -1, 3),
  playerEliminated: z.boolean().default(false),
  championId: z.string().nullable().default(null),
});

export const DrillRecordsSchema = z.object({
  precision: finiteNum(0, 0, 1000000),
  serve_target: finiteNum(0, 0, 1000000),
  blocks: finiteNum(0, 0, 1000000),
  reflex: finiteNum(0, 0, 1000000),
});

export const CareerSaveV3Schema = z.object({
  version: z.literal(3).catch(3),
  playerName: z.string().min(1).default('JUGADOR PRO'),
  country: z.string().min(2).max(4).default('ESP'),
  shirt: z.string().default('#d6fe00'),
  shorts: z.string().default('#0f172a'),
  pelo: z.string().default('#2c1d13'),
  piel: z.string().default('#e0b48d'),
  style: AIStyleSchema.default('equilibrado'),
  favSurface: SurfaceIdSchema.default('dura'),
  week: finiteNum(1, 1, 40),
  absWeek: finiteNum(52, 0, 100000),
  season: finiteNum(1, 1, 1000),
  money: finiteNum(600, 0, 100000000),
  upPts: finiteNum(0, 0, 10000),
  energy: finiteNum(100, 0, 100),
  injuredWeeks: finiteNum(0, 0, 10),
  currentStreak: finiteNum(0, 0, 10000),
  maxStreak: finiteNum(0, 0, 10000),
  bestServeKmh: finiteNum(0, 0, 260),
  titles: finiteNum(0, 0, 1000),
  baseStats: StatsSchema.default({ pot: 0.56, pre: 0.56, saq: 0.56, vel: 0.56, res: 0.56 }),
  upgradeLevels: UpgradeLevelsSchema.default({ pot: 0, pre: 0, saq: 0, vel: 0, res: 0 }),
  trainingBonus: StatsSchema.default({ pot: 0, pre: 0, saq: 0, vel: 0, res: 0 }),
  ownedRackets: z.array(RacketIdSchema).default(['basica']),
  equippedRacket: RacketIdSchema.default('basica'),
  coach: CoachIdSchema.default('none'),
  preferredPartnerId: z.string().nullable().default(null),
  surfaceStats: z
    .object({
      dura: SurfaceRecordSchema.default({ wins: 0, losses: 0 }),
      tierra: SurfaceRecordSchema.default({ wins: 0, losses: 0 }),
      hierba: SurfaceRecordSchema.default({ wins: 0, losses: 0 }),
    })
    .default({
      dura: { wins: 0, losses: 0 },
      tierra: { wins: 0, losses: 0 },
      hierba: { wins: 0, losses: 0 },
    }),
  h2h: z.record(z.string(), H2HRecordSchema).default({}),
  history: z.array(HistoryEntrySchema).default([]),
  calendar: z.array(CalendarEventSchema).default([]),
  rankings: z.array(RankingEntrySchema).default([]),
  activeTournament: ActiveTournamentSchema.nullable().default(null),
  drillRecords: DrillRecordsSchema.default({
    precision: 0,
    serve_target: 0,
    blocks: 0,
    reflex: 0,
  }),
});

export const LegacySaveV2Schema = z
  .object({
    playerName: z.string().optional(),
    country: z.string().optional(),
    shirt: z.string().optional(),
    shorts: z.string().optional(),
    pelo: z.string().optional(),
    piel: z.string().optional(),
    style: z.string().optional(),
    favSurface: z.string().optional(),
    week: z.number().optional(),
    absWeek: z.number().optional(),
    season: z.number().optional(),
    money: z.number().optional(),
    upPts: z.number().optional(),
    energy: z.number().optional(),
    injuredWeeks: z.number().optional(),
    currentStreak: z.number().optional(),
    maxStreak: z.number().optional(),
    bestServeKmh: z.number().optional(),
    titles: z.number().optional(),
    baseStats: z.record(z.string(), z.number()).optional(),
    upgradeLevels: z.record(z.string(), z.number()).optional(),
    trainingBonus: z.record(z.string(), z.number()).optional(),
    ownedRackets: z.array(z.string()).optional(),
    equippedRacket: z.string().optional(),
    coach: z.string().optional(),
    preferredPartnerId: z.string().nullable().optional(),
    surfaceStats: z.record(z.string(), z.any()).optional(),
    h2h: z.record(z.string(), z.any()).optional(),
    history: z.array(z.any()).optional(),
    calendar: z.array(z.any()).optional(),
    rankings: z.array(z.any()).optional(),
    activeTournament: z.any().nullable().optional(),
    drillRecords: z.record(z.string(), z.number()).optional(),
  })
  .passthrough();

export const GameSettingsSchema = z.object({
  masterVol: finiteNum(0.72, 0, 1),
  sfxVol: finiteNum(0.85, 0, 1),
  crowdVol: finiteNum(0.55, 0, 1),
  uiVol: finiteNum(0.6, 0, 1),
  muted: z.boolean().catch(false),
  quality: z.enum(['low', 'medium', 'high']).catch('high'),
  camera: z.enum(['pro', 'broadcast', 'low']).catch('pro'),
  gamepadEnabled: z.boolean().catch(true),
  reducedMotion: z.boolean().catch(false),
});

export function defaultSettings(): GameSettings {
  return {
    masterVol: 0.72,
    sfxVol: 0.85,
    crowdVol: 0.55,
    uiVol: 0.6,
    muted: false,
    quality: 'high',
    camera: 'pro',
    gamepadEnabled: true,
    reducedMotion: false,
  };
}

export function sanitizeOwnedRackets(list: unknown): RacketId[] {
  const valid = new Set<RacketId>(['basica', 'control', 'potencia', 'pro', 'leyenda']);
  const out = new Set<RacketId>(['basica']);
  if (Array.isArray(list)) {
    for (const r of list) {
      if (typeof r === 'string' && valid.has(r as RacketId)) out.add(r as RacketId);
    }
  }
  return Array.from(out);
}

export function sanitizeCoach(val: unknown): CoachId {
  const parsed = CoachIdSchema.safeParse(val);
  return parsed.success ? parsed.data : 'none';
}

export function sanitizeSurface(val: unknown): SurfaceId {
  const parsed = SurfaceIdSchema.safeParse(val);
  return parsed.success ? parsed.data : 'dura';
}

export function sanitizeUpgradeLevels(val: unknown): Record<StatKey, number> {
  const parsed = UpgradeLevelsSchema.safeParse(val ?? {});
  return parsed.success ? parsed.data : { pot: 0, pre: 0, saq: 0, vel: 0, res: 0 };
}

export function sanitizeDrillRecords(val: unknown): Record<DrillId, number> {
  const parsed = DrillRecordsSchema.safeParse(val ?? {});
  return parsed.success
    ? parsed.data
    : { precision: 0, serve_target: 0, blocks: 0, reflex: 0 };
}

export function parseCareerV3(raw: unknown): CareerSave | null {
  const parsed = CareerSaveV3Schema.safeParse(raw);
  if (!parsed.success) return null;
  const save = parsed.data as CareerSave;
  save.ownedRackets = sanitizeOwnedRackets(save.ownedRackets);
  if (!save.ownedRackets.includes(save.equippedRacket)) {
    save.equippedRacket = 'basica';
  }
  return save;
}
