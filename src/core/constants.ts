import type {
  CoachDef,
  CoachId,
  DiffMod,
  DifficultyId,
  MatchFormat,
  MatchFormatId,
  PlayerPreset,
  RacketDef,
  RacketId,
  ShotType,
  StatKey,
  SurfaceConfig,
  SurfaceId,
  TierRule,
  TournamentTier,
} from '../types/game';

export const COURT = {
  SINGLES_HALF_X: 4.115,
  DOUBLES_HALF_X: 5.485,
  HALF_Y: 11.885,
  SERVICE_Y: 6.4,
  NET_HEIGHT_CENTER: 0.914,
  NET_HEIGHT_POST: 1.07,
  GRAVITY: 14.5,
  SPECIAL_COST: 60,
  MIN_CLEAR_Y: 0.25,
  BALL_RADIUS: 0.068,
  RUNOFF_X: 4.2,
  RUNOFF_Y: 6.2,
} as const;

export const SURFACES: Record<SurfaceId, SurfaceConfig> = {
  dura: {
    id: 'dura',
    name: 'Pista Dura',
    shortName: 'Dura',
    restitution: 0.78,
    friction: 0.93,
    dustHex: '#bae6fd',
    courtColor: '#1d4f8a',
    outerColor: '#11263d',
    lineColor: '#f8fafc',
    hasFootprints: false,
    speedRating: 'Rápida',
  },
  tierra: {
    id: 'tierra',
    name: 'Tierra Batida',
    shortName: 'Tierra',
    restitution: 0.85,
    friction: 0.8,
    dustHex: '#f29952',
    courtColor: '#b4532a',
    outerColor: '#6d3018',
    lineColor: '#fff7ed',
    hasFootprints: true,
    speedRating: 'Lenta / Bote alto',
  },
  hierba: {
    id: 'hierba',
    name: 'Hierba',
    shortName: 'Hierba',
    restitution: 0.66,
    friction: 1.04,
    dustHex: '#73db80',
    courtColor: '#2d6a36',
    outerColor: '#1c4423',
    lineColor: '#f8fafc',
    hasFootprints: false,
    speedRating: 'Muy rápida / Bote bajo',
  },
};

export const DIFF_MODS: Record<DifficultyId, DiffMod> = {
  estandar: { speed: 0.85, delay: 1.42, error: 1.42, iq: 0.58, reach: 1.62 },
  pro: { speed: 0.95, delay: 1.12, error: 1.05, iq: 0.78, reach: 1.78 },
  leyenda: { speed: 1.05, delay: 0.85, error: 0.72, iq: 0.92, reach: 1.94 },
};

export const SHOT_PROFILES: Record<
  ShotType,
  {
    speed: number;
    arcClear: number;
    effG: number;
    spinX: number;
    spinY: number;
    staminaCost: number;
    label: string;
  }
> = {
  flat: {
    speed: 23.2,
    arcClear: 0.55,
    effG: 1.0,
    spinX: 0,
    spinY: 0.25,
    staminaCost: 2.2,
    label: 'PLANO',
  },
  topspin: {
    speed: 20.6,
    arcClear: 1.15,
    effG: 1.24,
    spinX: 0.25,
    spinY: 0.85,
    staminaCost: 2.8,
    label: 'LIFTADO',
  },
  slice: {
    speed: 17.8,
    arcClear: 0.72,
    effG: 0.78,
    spinX: 1.35,
    spinY: -0.42,
    staminaCost: 2.1,
    label: 'CORTADO',
  },
  lob: {
    speed: 13.8,
    arcClear: 4.3,
    effG: 0.92,
    spinX: 0.05,
    spinY: 0.3,
    staminaCost: 2.5,
    label: 'GLOBO',
  },
  drop: {
    speed: 10.6,
    arcClear: 0.9,
    effG: 1.15,
    spinX: 0.45,
    spinY: -0.85,
    staminaCost: 2.0,
    label: 'DEJADA',
  },
  volley: {
    speed: 19.6,
    arcClear: 0.36,
    effG: 0.95,
    spinX: 0.25,
    spinY: -0.25,
    staminaCost: 2.3,
    label: 'VOLEA',
  },
  smash: {
    speed: 29.8,
    arcClear: 0.25,
    effG: 1.16,
    spinX: 0.15,
    spinY: 0.35,
    staminaCost: 4.0,
    label: 'SMASH',
  },
  special: {
    speed: 31.5,
    arcClear: 0.42,
    effG: 1.28,
    spinX: 1.8,
    spinY: 1.0,
    staminaCost: 5.5,
    label: 'ESPECIAL',
  },
};

export const MATCH_FORMATS: Record<MatchFormatId, MatchFormat> = {
  rapido: {
    id: 'rapido',
    label: 'Rápido (3 juegos)',
    gamesPerSet: 3,
    setsToWin: 1,
    winByTwo: false,
    tiebreak: false,
  },
  pro: {
    id: 'pro',
    label: 'Pro (4 juegos + TB)',
    gamesPerSet: 4,
    setsToWin: 1,
    winByTwo: false,
    tiebreak: true,
  },
  set: {
    id: 'set',
    label: 'Set (6 juegos + TB)',
    gamesPerSet: 6,
    setsToWin: 1,
    winByTwo: true,
    tiebreak: true,
  },
  partido: {
    id: 'partido',
    label: 'Partido (Mejor de 3 sets)',
    gamesPerSet: 6,
    setsToWin: 2,
    winByTwo: true,
    tiebreak: true,
  },
};

export const STORAGE_KEY = 'arcade_tennis_career_v3';
export const LEGACY_KEY = 'arcade_tennis_career_v2';
export const SETTINGS_KEY = 'arcade_tennis_settings_v1';
export const DRILL_RECORDS_KEY = 'arcade_tennis_drills_v1';

export const TOTAL_WEEKS = 40;
export const ROLLING_WINDOW = 52;
export const MAX_UPGRADE_LEVEL = 8;

export const PHYSIO_COST_NORMAL = 380;
export const PHYSIO_COST_INJURED = 550;

export const STAT_LABELS: Record<StatKey, string> = {
  pot: 'Potencia',
  pre: 'Precisión',
  saq: 'Saque',
  vel: 'Velocidad',
  res: 'Resistencia',
};

export const RACKETS: Record<RacketId, RacketDef> = {
  basica: {
    id: 'basica',
    name: 'Raqueta Club',
    price: 0,
    tagline: 'Equilibrada de iniciación para dar tus primeros pasos.',
    bonuses: { pot: 0.0, pre: 0.0, saq: 0.0, vel: 0.0, res: 0.0 },
  },
  control: {
    id: 'control',
    name: 'Precision Tour',
    price: 800,
    tagline: 'Marco estable orientado a control quirúrgico y ángulos.',
    bonuses: { pot: 0.02, pre: 0.12, saq: 0.02, vel: 0.02, res: 0.02 },
  },
  potencia: {
    id: 'potencia',
    name: 'Aero Force GT',
    price: 1450,
    tagline: 'Cabeza pesada con salida explosiva para dominadores.',
    bonuses: { pot: 0.14, pre: 0.0, saq: 0.12, vel: 0.0, res: -0.02 },
  },
  pro: {
    id: 'pro',
    name: 'Carbon Pro V3',
    price: 2600,
    tagline: 'Fibra de carbono trenzada de circuito ATP.',
    bonuses: { pot: 0.11, pre: 0.11, saq: 0.1, vel: 0.07, res: 0.06 },
  },
  leyenda: {
    id: 'leyenda',
    name: 'Kaelar Pro Tour',
    price: 4200,
    tagline: 'Ingeniería élite de campeonato para aspirar al Nº1.',
    bonuses: { pot: 0.18, pre: 0.17, saq: 0.17, vel: 0.11, res: 0.11 },
  },
};

export const COACHES: Record<CoachId, CoachDef> = {
  none: {
    id: 'none',
    name: 'Sin entrenador',
    fee: 0,
    tagline: 'Entrenamiento autónomo sin bonificación táctica.',
    bonuses: { pot: 0, pre: 0, saq: 0, vel: 0, res: 0 },
  },
  counter: {
    id: 'counter',
    name: 'Contragolpeador',
    fee: 950,
    tagline: 'Mejora defensa, movilidad y precisión bajo presión.',
    bonuses: { pot: 0.0, pre: 0.05, saq: 0.0, vel: 0.05, res: 0.06 },
  },
  serve_volley: {
    id: 'serve_volley',
    name: 'Sacador-Voleador',
    fee: 1100,
    tagline: 'Potencia el saque y acelera la transición a la red.',
    bonuses: { pot: 0.04, pre: 0.02, saq: 0.09, vel: 0.03, res: 0.0 },
  },
  baseliner: {
    id: 'baseliner',
    name: 'Dominador de Fondo',
    fee: 1250,
    tagline: 'Optimiza pegada liftada, consistencia y potencia de fondo.',
    bonuses: { pot: 0.08, pre: 0.06, saq: 0.02, vel: 0.02, res: 0.0 },
  },
};

export const TIER_RULES: Record<TournamentTier, TierRule> = {
  CHALLENGER: {
    tier: 'CHALLENGER',
    minRank: 100,
    games: 2,
    winByTwo: false,
    tiebreak: false,
    pts: [8, 22, 42, 70],
    prize: [130, 290, 560, 1000],
    upPts: [0, 1, 1, 2],
    diff: 'estandar',
  },
  'ATP 250': {
    tier: 'ATP 250',
    minRank: 80,
    games: 3,
    winByTwo: false,
    tiebreak: true,
    pts: [15, 45, 95, 165],
    prize: [260, 580, 1100, 2100],
    upPts: [1, 1, 2, 3],
    diff: 'pro',
  },
  'ATP 500': {
    tier: 'ATP 500',
    minRank: 55,
    games: 3,
    winByTwo: false,
    tiebreak: true,
    pts: [28, 85, 180, 320],
    prize: [480, 1050, 2100, 3900],
    upPts: [1, 2, 2, 3],
    diff: 'pro',
  },
  'ATP 1000': {
    tier: 'ATP 1000',
    minRank: 35,
    games: 4,
    winByTwo: false,
    tiebreak: true,
    pts: [55, 160, 330, 580],
    prize: [860, 1900, 3800, 7200],
    upPts: [1, 2, 3, 4],
    diff: 'leyenda',
  },
  'GRAND SLAM': {
    tier: 'GRAND SLAM',
    minRank: 22,
    games: 4,
    winByTwo: true,
    tiebreak: true,
    pts: [95, 290, 620, 1150],
    prize: [1500, 3500, 7200, 14000],
    upPts: [2, 2, 3, 5],
    diff: 'leyenda',
  },
  FINALS: {
    tier: 'FINALS',
    minRank: 8,
    games: 4,
    winByTwo: true,
    tiebreak: true,
    pts: [150, 420, 820, 1450],
    prize: [2400, 5200, 9800, 18000],
    upPts: [2, 3, 4, 6],
    diff: 'leyenda',
  },
};

export const QUICK_MATCH_PRESETS: readonly PlayerPreset[] = [
  {
    id: 'preset_marco',
    name: 'MARCO VEGA',
    country: 'ESP',
    style: 'equilibrado',
    favSurface: 'tierra',
    weakSide: 'backhand',
    firstServePct: 64,
    shirt: '#38bdf8',
    shorts: '#0f172a',
    hair: '#2c1d13',
    skin: '#d9a77e',
    stats: { pot: 0.72, pre: 0.74, saq: 0.68, vel: 0.75, res: 0.76 },
    rank: 28,
    diffHint: 'estandar',
  },
  {
    id: 'preset_hugo',
    name: 'HUGO FERRER',
    country: 'ARG',
    style: 'defensivo',
    favSurface: 'tierra',
    weakSide: 'forehand',
    firstServePct: 69,
    shirt: '#fb923c',
    shorts: '#1e293b',
    hair: '#1f1916',
    skin: '#cfa077',
    stats: { pot: 0.66, pre: 0.82, saq: 0.65, vel: 0.84, res: 0.86 },
    rank: 19,
    diffHint: 'estandar',
  },
  {
    id: 'preset_alvaro',
    name: 'ÁLVARO SOLER',
    country: 'ESP',
    style: 'pegador',
    favSurface: 'dura',
    weakSide: 'backhand',
    firstServePct: 62,
    shirt: '#d6fe00',
    shorts: '#111827',
    hair: '#3a2618',
    skin: '#e0b48d',
    stats: { pot: 0.88, pre: 0.72, saq: 0.82, vel: 0.74, res: 0.74 },
    rank: 12,
    diffHint: 'pro',
  },
  {
    id: 'preset_leo',
    name: 'LEO NAVARRO',
    country: 'MEX',
    style: 'sacador',
    favSurface: 'hierba',
    weakSide: 'backhand',
    firstServePct: 74,
    shirt: '#a855f7',
    shorts: '#0f172a',
    hair: '#171210',
    skin: '#c89268',
    stats: { pot: 0.84, pre: 0.75, saq: 0.92, vel: 0.72, res: 0.72 },
    rank: 7,
    diffHint: 'pro',
  },
  {
    id: 'npc_1',
    name: 'SANDRO REY',
    country: 'ESP',
    style: 'jefe',
    favSurface: 'dura',
    weakSide: 'forehand',
    firstServePct: 76,
    shirt: '#ff4d4d',
    shorts: '#09090b',
    hair: '#1c1512',
    skin: '#d29e74',
    stats: { pot: 0.95, pre: 0.94, saq: 0.93, vel: 0.94, res: 0.95 },
    rank: 1,
    diffHint: 'leyenda',
  },
];

export const AI_STYLE_LABELS = {
  equilibrado: 'Equilibrado',
  pegador: 'Pegador',
  defensivo: 'Defensivo',
  sacador: 'Sacador',
  jefe: 'Jefe Nº1',
} as const;

export const SKIN_PALETTE = ['#f0c8a0', '#e0b48d', '#d29e74', '#b98156', '#8d5b38', '#5e3a22'];
export const HAIR_PALETTE = ['#171210', '#3a2618', '#6b4423', '#b88a44', '#64748b', '#991b1b'];
export const SHIRT_PALETTE = [
  '#d6fe00',
  '#38bdf8',
  '#f8fafc',
  '#ff4d4d',
  '#fb923c',
  '#a855f7',
  '#4ade80',
];
