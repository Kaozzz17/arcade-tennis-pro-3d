import type {
  ClimaId,
  CoachDef,
  CoachId,
  DiffMod,
  DifficultyId,
  EscenarioId,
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
  TimingQuality,
  TournamentTier,
} from '../types/game';

export const COURT = {
  // Pista ampliada (~15% más) y con mayor espacio de carrera: se lee el bote,
  // se llega con tiempo y los intercambios se alargan con sensación pesada.
  SINGLES_HALF_X: 5.35,
  DOUBLES_HALF_X: 7.0,
  HALF_Y: 15.2,
  SERVICE_Y: 8.2,
  NET_HEIGHT_CENTER: 0.914,
  NET_HEIGHT_POST: 1.07,
  GRAVITY: 11.8,
  SPECIAL_COST: 60,
  MIN_CLEAR_Y: 0.25,
  BALL_RADIUS: 0.068,
  RUNOFF_X: 5.4,
  RUNOFF_Y: 7.8,
} as const;

export const SURFACES: Record<SurfaceId, SurfaceConfig> = {
  dura: {
    id: 'dura',
    name: 'Pista Dura',
    shortName: 'Dura',
    restitution: 0.78,
    friction: 0.95,
    movementSpeed: 1.0,
    movementGrip: 1.0,
    dustHex: '#bae6fd',
    courtColor: '#1e5ba8',
    outerColor: '#0d2038',
    lineColor: '#f8fafc',
    hasFootprints: false,
    speedRating: 'Rápida / Bote medio',
  },
  tierra: {
    id: 'tierra',
    name: 'Tierra Batida',
    shortName: 'Tierra',
    restitution: 0.9,
    friction: 0.77,
    movementSpeed: 0.86,
    movementGrip: 0.78,
    dustHex: '#f29952',
    courtColor: '#c05a2a',
    outerColor: '#743318',
    lineColor: '#fff7ed',
    hasFootprints: true,
    speedRating: 'Lenta / Bote alto',
  },
  hierba: {
    id: 'hierba',
    name: 'Hierba',
    shortName: 'Hierba',
    restitution: 0.6,
    friction: 1.08,
    movementSpeed: 1.06,
    movementGrip: 0.9,
    dustHex: '#73db80',
    courtColor: '#2f7a3c',
    outerColor: '#1b4523',
    lineColor: '#f8fafc',
    hasFootprints: false,
    speedRating: 'Muy rápida / Bote bajo',
  },
};

/**
 * Parámetros centralizados de la física de la bola.
 * Unidades del motor: metros, segundos y radianes/efecto adimensional.
 */
export const FISICA_BOLA = {
  // Integración
  SUBPASOS_INTEGRACION: 4,

  // Vuelo: arrastre y Magnus (más arrastre = bola más pesada, peloteos largos)
  ARRASTRE_AIRE: 0.1,
  MAGNUS_LATERAL: 0.058,
  MAGNUS_VERTICAL: 0.15,
  MAGNUS_VELOCIDAD_MAXIMA: 23,
  DECAIMIENTO_SPIN_AIRE_LATERAL: 0.08,
  DECAIMIENTO_SPIN_AIRE_VERTICAL: 0.05,

  // Bote: restitución vertical, retención horizontal y efecto lateral
  EFECTO_TOPSPIN_BOTE: 0.21,
  EFECTO_BACKSPIN_BOTE: 0.38,
  RESTITUCION_BOTE_EFECTO_MIN: 0.6,
  RESTITUCION_BOTE_EFECTO_MAX: 1.3,
  EFECTO_SPIN_BOTE_HORIZONTAL: 0.07,
  RETENCION_BOTE_HORIZONTAL_MIN: 0.55,
  RETENCION_BOTE_HORIZONTAL_MAX: 1,
  IMPULSO_LATERAL_BOTE: 0.12,
  DECAIMIENTO_SPIN_BOTE_LATERAL: 0.55,
  DECAIMIENTO_SPIN_BOTE_VERTICAL: 0.65,
  VELOCIDAD_REPOSO_VERTICAL: 1,
  FRICCION_REPOSO: 0.85,

  // Red
  RED_MARGEN_LATERAL: 0.5,
  RED_ZONA_CINTA: 0.14,
  RED_VELOCIDAD_MINIMA_CINTA: 6,
  RED_CINTA_RESTITUCION_VERTICAL: 0.62,
  RED_CINTA_REDIRECCION: 0.45,
  RED_CINTA_EMPUJE: 1.8,
  RED_CINTA_VELOCIDAD_MINIMA: 2.1,
  RED_CINTA_ALTURA: 0.04,
  RED_GOLPE_RESTITUCION: -0.18,
  RED_GOLPE_RETENCION_LATERAL: 0.45,
  RED_GOLPE_RETENCION_FRONTAL: 0.25,
  RED_GOLPE_TOPE_FRONTAL: 1.2,
  RED_GOLPE_ALTURA: 0.08,

  // Resolución balística
  VELOCIDAD_MINIMA_LANZAMIENTO: 7.5,
  ITERACIONES_SOLVER: 5,
  PASO_INTEGRACION_SOLVER: 0.004,
  SUBPASOS_SOLVER_MIN: 8,
  SUBPASOS_SOLVER_MAX: 600,
  RED_PASO_CORRECCION: 1.05,
  RED_ITERACIONES_MAX: 24,

  // Predicción de trayectoria (IA)
  TIEMPO_PREDICCION_MAX: 3.2,
  PASO_PREDICCION: 0.016,
  RED_MARGEN_PREDICCION: 0.12,

  // Velocidad y efecto de golpeo
  INCREMENTO_SPIN_CARGA: 0.25,
  IMPULSO_VELOCIDAD_CARGA: 0.16,
  ESCALA_VELOCIDAD_SAQUE_PLANO: 1.1,
  ESCALA_VELOCIDAD_SAQUE_EFECTO: 0.96,
  ESCALA_VELOCIDAD_SAQUE: 1.18,
  ESCALA_VELOCIDAD_KMH: 5.65,
  VELOCIDAD_KMH_MIN: 58,
  VELOCIDAD_KMH_MAX: 238,
} as const;

/**
 * Parámetros centralizados del timing de golpeo (estilo TopSpin 2K25).
 * El valor normalizado es negativo si se golpea antes de tiempo y positivo si es tarde.
 */
export const TIMING_GOLPE = {
  // Ventanas más generosas y "permisivas cerca del verde": soltar cerca de la
  // zona perfecta ya da un golpe sólido; solo los extremos castigan de verdad.
  DISTANCIA_IDEAL: 1.25,
  ESCALA_DISTANCIA: 2.2,
  RADIO_PERFECTO: 0.15,
  RADIO_BUENO: 0.44,
  REDUCCION_VENTANA_ESTAMINA: 0.45,
  REDUCCION_VENTANA_BUENA_ESTAMINA: 0.18,
  DISPERSION_POTENCIA_EXTRA: 0.25,
  ERROR_LARGO_MIN: 0.35,
  ERROR_LARGO_RANGO: 0.85,
  ERROR_ANCHO_MIN: 0.22,
  ERROR_ANCHO_RANGO: 0.55,
  VELOCIDAD: {
    muy_temprano: 0.78,
    temprano: 0.99,
    perfecto: 1.12,
    tarde: 0.98,
    muy_tarde: 0.76,
  } as Record<TimingQuality, number>,
  PROFUNDIDAD: {
    muy_temprano: 0.6,
    temprano: 0.9,
    perfecto: 1,
    tarde: 0.88,
    muy_tarde: 0.55,
  } as Record<TimingQuality, number>,
  ANGULO: {
    muy_temprano: 0.75,
    temprano: 0.96,
    perfecto: 1.08,
    tarde: 0.95,
    muy_tarde: 0.72,
  } as Record<TimingQuality, number>,
  DISPERSION: {
    muy_temprano: 1.4,
    temprano: 0.45,
    perfecto: 0.16,
    tarde: 0.5,
    muy_tarde: 1.5,
  } as Record<TimingQuality, number>,
  RIESGO_ERROR_NO_FORZADO: {
    muy_temprano: 0.32,
    temprano: 0.08,
    perfecto: 0,
    tarde: 0.08,
    muy_tarde: 0.38,
  } as Record<TimingQuality, number>,
  VALOR_REPRESENTATIVO: {
    muy_temprano: -0.85,
    temprano: -0.5,
    perfecto: 0,
    tarde: 0.5,
    muy_tarde: 0.85,
  } as Record<TimingQuality, number>,
} as const;

/**
 * Parámetros de la carga directa por potencia (estilo Tiebreak).
 * La potencia empieza a acumularse desde el primer instante en que se mantiene el botón.
 */
export const CARGA_GOLPE = {
  VELOCIDAD_CARGA: 2.6,
  UMBRAL_CONTROL: 0.22,
  UMBRAL_SOBRECARGA: 0.8,
  VELOCIDAD_MIN: 0.78,
  VELOCIDAD_EXTRA_MAX: 0.52,
  PROFUNDIDAD_EXTRA_MAX: 1.45,
  DISPERSION_BASE: 0.08,
  DISPERSION_EXTRA: 0.08,
  DISPERSION_SOBRECARGA: 0.72,
  RIESGO_SOBRECARGA: 0.34,
} as const;

/**
 * Ventanas y parámetros del saque en dos pasos (lanzamiento + golpeo en el ápex).
 */
export const SAQUE = {
  ALTURA_MANO: 1.05,
  ALTURA_APEX: 3.35,
  ALTURA_MINIMA_GOLPEO: 1.5,
  ALTURA_GOLPEO_DEFECTO: 3.2,
  MARGEN_ALTURA_MAX: 0.2,
  // Lanzamiento cómodo: la bola sube hasta el ápice en 0.9 s y baja en otros 0.9 s.
  TIEMPO_APEX: 0.9,
  ESCALA_TIEMPO: 0.55,
  RADIO_PERFECTO: 0.18,
  RADIO_BUENO: 0.48,
  DURACION_MAX_TOSQUISTA: 1.9,
  VELOCIDAD_AIM: 2.4,
  LIMITE_AIM: 1.8,
  BONUS_BASE: 0.86,
  BONUS_SAQ: 0.34,
  IA_DELAY_DEMO: 0.85,
  IA_DELAY_PARTIDO: 1.05,
  FALTA_LARGA_MIN: 0.4,
  FALTA_LARGA_RANGO: 0.8,
  FALTA_ANCHA_MIN: 0.35,
  FALTA_ANCHA_RANGO: 0.55,
  MARGEN_RED_MIN: 0.62,
  MARGEN_RED_CERCA: 0.14,
  PRIMER_SAQUE: {
    VELOCIDAD: 1,
    DISPERSION: 1,
    MARGEN_SERVICIO: 0.95,
    RIESGO_FALTA_MULT: 1,
  },
  SEGUNDO_SAQUE: {
    VELOCIDAD: 0.86,
    DISPERSION: 0.62,
    MARGEN_SERVICIO: 1.45,
    RIESGO_FALTA_MULT: 0.72,
  },
  MULT_VELOCIDAD_CALIDAD: {
    muy_temprano: 0.86,
    temprano: 0.94,
    perfecto: 1.12,
    tarde: 0.95,
    muy_tarde: 0.84,
  } as Record<TimingQuality, number>,
  DISPERSION_CALIDAD: {
    muy_temprano: 1.15,
    temprano: 0.38,
    perfecto: 0.04,
    tarde: 0.4,
    muy_tarde: 1.2,
  } as Record<TimingQuality, number>,
  RIESGO_FALTA: {
    muy_temprano: 0.55,
    temprano: 0.06,
    perfecto: 0,
    tarde: 0.07,
    muy_tarde: 0.58,
  } as Record<TimingQuality, number>,
} as const;

/**
 * Parámetros centralizados de resistencia: drenaje, recuperación y penalizaciones.
 */
export const ESTAMINA = {
  MAX: 100,
  UMBRAL_BAJO: 55,
  UMBRAL_CRITICO: 25,
  UMBRAL_SPRINT: 8,
  UMBRAL_MOVIMIENTO: 0.8,
  VELOCIDAD_MIN_SPRINT: 2.2,
  MULTIPLICADOR_SPRINT: 1.32,
  DRENAJE_SPRINT: 10.5,
  DRENAJE_SPRINT_IA: 7.5,
  DRENAJE_CARGA: 3.4,
  UMBRAL_CARGA_POTENTE: 0.42,
  COSTE_EXTRA_CARGA_GOLPE: 0.35,
  UMBRAL_ALCANCE_FORZADO: 1.7,
  COSTE_ALCANCE_FORZADO: 4.5,
  COSTE_BUCEO: 12,
  COSTE_SAQUE_PRIMER: 4.5,
  COSTE_SAQUE_SEGUNDO: 2.2,
  COSTE_SAQUE_AGRESIVO_EXTRA: 1.5,
  REGEN_REPOSO: 5.8,
  REGEN_MOVIMIENTO: 2.1,
  REGEN_ENTRE_PUNTOS: 12.5,
  PENALIZACION_PRECISION_MAX: 0.34,
  PENALIZACION_MOVILIDAD_MAX: 0.24,
} as const;

export const DIFICULTADES: readonly DifficultyId[] = [
  'novato',
  'estandar',
  'pro',
  'experto',
  'leyenda',
];

export const DIFFICULTY_LABELS: Record<DifficultyId, string> = {
  novato: 'Novato',
  estandar: 'Estándar',
  pro: 'Pro',
  experto: 'Experto',
  leyenda: 'Leyenda',
};

export const DIFF_MODS: Record<DifficultyId, DiffMod> = {
  novato: { speed: 0.68, delay: 1.9, error: 2.15, iq: 0.28, reach: 1.32 },
  estandar: { speed: 0.78, delay: 1.58, error: 1.75, iq: 0.42, reach: 1.42 },
  pro: { speed: 0.9, delay: 1.26, error: 1.32, iq: 0.62, reach: 1.58 },
  experto: { speed: 0.96, delay: 1.1, error: 1.12, iq: 0.72, reach: 1.66 },
  leyenda: { speed: 1.0, delay: 0.98, error: 0.96, iq: 0.8, reach: 1.74 },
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
    speed: 18.4,
    arcClear: 0.48,
    effG: 0.99,
    spinX: 0,
    spinY: 0.14,
    staminaCost: 2.2,
    label: 'PLANO',
  },
  topspin: {
    speed: 16.0,
    arcClear: 1.28,
    effG: 1.06,
    spinX: 0.18,
    spinY: 0.98,
    staminaCost: 2.9,
    label: 'LIFTADO',
  },
  slice: {
    speed: 13.2,
    arcClear: 0.58,
    effG: 0.94,
    spinX: 1.15,
    spinY: -0.68,
    staminaCost: 2.1,
    label: 'CORTADO',
  },
  lob: {
    speed: 11.0,
    arcClear: 4.8,
    effG: 1.0,
    spinX: 0.05,
    spinY: 0.12,
    staminaCost: 2.5,
    label: 'GLOBO',
  },
  drop: {
    speed: 8.4,
    arcClear: 0.84,
    effG: 1.03,
    spinX: 0.35,
    spinY: -1.05,
    staminaCost: 2.0,
    label: 'DEJADA',
  },
  volley: {
    speed: 15.6,
    arcClear: 0.3,
    effG: 0.97,
    spinX: 0.14,
    spinY: -0.25,
    staminaCost: 2.2,
    label: 'VOLEA',
  },
  smash: {
    speed: 24.5,
    arcClear: 0.22,
    effG: 1.02,
    spinX: 0.08,
    spinY: 0.25,
    staminaCost: 4.0,
    label: 'SMASH',
  },
  passing: {
    speed: 19.2,
    arcClear: 0.52,
    effG: 0.98,
    spinX: 0.12,
    spinY: 0.36,
    staminaCost: 2.8,
    label: 'PASSING',
  },
  special: {
    speed: 26.0,
    arcClear: 0.38,
    effG: 1.04,
    spinX: 1.35,
    spinY: 1.0,
    staminaCost: 5.5,
    label: 'ESPECIAL',
  },
};

/**
 * Matriz de contras entre golpes (piedra-papel-tijera tenístico):
 * «fuerte» son los golpes rivales a los que este golpe domina; «debil», los que lo neutralizan.
 * Se aplica de forma determinista a dispersión, riesgo y velocidad del golpe.
 */
export const CONTRAS_GOLPE: Record<ShotType, { fuerte: readonly ShotType[]; debil: readonly ShotType[] }> = {
  flat: { fuerte: ['lob', 'drop'], debil: ['slice', 'passing'] },
  topspin: { fuerte: ['slice', 'drop'], debil: ['flat', 'passing'] },
  slice: { fuerte: ['flat', 'topspin'], debil: ['lob', 'smash'] },
  lob: { fuerte: ['volley', 'drop'], debil: ['smash', 'passing'] },
  drop: { fuerte: ['lob'], debil: ['passing', 'flat'] },
  volley: { fuerte: ['flat', 'topspin'], debil: ['passing', 'lob'] },
  smash: { fuerte: ['lob', 'drop'], debil: ['passing', 'slice'] },
  passing: { fuerte: ['volley', 'drop'], debil: ['smash', 'lob'] },
  special: { fuerte: ['flat', 'slice'], debil: [] },
};

/** Multiplicador de efectividad del golpe elegido frente al golpe rival entrante. */
export function multiplicadorContra(golpe: ShotType, golpeRival: ShotType | null): number {
  if (!golpeRival) return 1;
  const tabla = CONTRAS_GOLPE[golpe];
  if (tabla.fuerte.includes(golpeRival)) return 1.14;
  if (tabla.debil.includes(golpeRival)) return 0.88;
  return 1;
}

export const MATCH_FORMATS: Record<MatchFormatId, MatchFormat> = {
  tiebreak7: {
    id: 'tiebreak7',
    label: 'Tie-break a 7',
    gamesPerSet: 1,
    setsToWin: 1,
    winByTwo: true,
    tiebreak: true,
    soloTiebreak: true,
  },
  muerte_subita: {
    id: 'muerte_subita',
    label: 'Muerte súbita (1 punto)',
    gamesPerSet: 1,
    setsToWin: 1,
    winByTwo: false,
    tiebreak: false,
    muerteSubita: true,
  },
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
  cinco_sets: {
    id: 'cinco_sets',
    label: 'Grand Slam (Mejor de 5 sets)',
    gamesPerSet: 6,
    setsToWin: 3,
    winByTwo: true,
    tiebreak: true,
  },
};

export const ESCENARIOS: readonly EscenarioId[] = [
  'dura',
  'tierra',
  'hierba',
  'hielo',
  'azotea',
  'playa',
  'nocturno',
];

export const ESCENARIO_LABELS: Record<EscenarioId, string> = {
  dura: 'Pista Dura',
  tierra: 'Tierra Batida',
  hierba: 'Hierba',
  hielo: 'Pista de Hielo',
  azotea: 'Azotea',
  playa: 'Playa',
  nocturno: 'Estadio Nocturno',
};

export const CLIMAS: readonly ClimaId[] = ['despejado', 'viento', 'lluvia', 'hojas'];

export const CLIMA_LABELS: Record<ClimaId, string> = {
  despejado: 'Despejado',
  viento: 'Viento',
  lluvia: 'Lluvia',
  hojas: 'Hojas',
  atardecer: 'Atardecer',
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

/**
 * Los 5 atributos clave del jugador estilo Retro Slam. Se mantienen las claves
 * históricas del guardado Zod (pot/pre/saq/vel/res) para no romper partidas:
 * pre = Efecto (spin + precisión), saq = Concentración (saque + clutch), res = Físico.
 */
export const STAT_LABELS: Record<StatKey, string> = {
  pot: 'Potencia',
  pre: 'Efecto',
  saq: 'Concentración',
  vel: 'Velocidad',
  res: 'Físico',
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
    minRank: 250,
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
    minRank: 180,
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
    minRank: 120,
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
    minRank: 60,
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
    minRank: 30,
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
    name: 'DANTE FALCÓN',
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
    name: 'MILO CÁRDENAS',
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
    name: 'IVO KESTREL',
    country: 'ITA',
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
    name: 'SOREN HALCONES',
    country: 'POL',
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
    name: 'KAITO ARANDA',
    country: 'JPN',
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
  equilibrado: 'Mago del efecto',
  pegador: 'Cañonero',
  defensivo: 'Muro',
  sacador: 'Sacador-Volea',
  jefe: 'Jefe Nº1',
} as const;

export const ARQUETIPO_LABELS = {
  canonero: 'Cañonero',
  muro: 'Muro',
  sacador_volea: 'Sacador-Volea',
  mago: 'Mago del efecto',
  velocista: 'Velocista',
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
