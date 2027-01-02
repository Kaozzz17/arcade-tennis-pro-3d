export type SurfaceId = 'dura' | 'tierra' | 'hierba';

export type DifficultyId = 'novato' | 'estandar' | 'pro' | 'experto' | 'leyenda';

/** Escenario visual de la pista (las superficies de juego siguen siendo 3). */
export type EscenarioId = SurfaceId | 'hielo' | 'azotea' | 'playa' | 'nocturno';

/** Clima y ambiente visual (no altera la física del partido). */
export type ClimaId = 'despejado' | 'viento' | 'lluvia' | 'hojas' | 'atardecer';

/** Mutadores opcionales de partido rápido. */
export interface MutadoresPartido {
  bolaGigante?: boolean;
  gravedadLunar?: boolean;
  dosBolas?: boolean;
  portales?: boolean;
}

export type AIStyle = 'equilibrado' | 'pegador' | 'defensivo' | 'sacador' | 'jefe';

/** Arquetipos tácticos de IA que afinan el comportamiento sin cambiar el estilo guardado. */
export type ArquetipoIA = 'canonero' | 'muro' | 'sacador_volea' | 'mago' | 'velocista' | 'jefe';

export type ShotType =
  | 'flat'
  | 'topspin'
  | 'slice'
  | 'lob'
  | 'drop'
  | 'volley'
  | 'smash'
  | 'passing'
  | 'special';

export type TimingQuality = 'muy_temprano' | 'temprano' | 'perfecto' | 'tarde' | 'muy_tarde';

export interface ResultadoTiming {
  calidad: TimingQuality;
  /** Desviación firmada respecto al contacto ideal: -1 muy temprano, 0 perfecto, +1 muy tarde. */
  valorNormalizado: number;
  timestamp: number;
}

export type DoublesOrder = 'back' | 'net' | 'defend';

export type CameraMode = 'pro' | 'broadcast' | 'low';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type MatchFormatId =
  | 'tiebreak7'
  | 'muerte_subita'
  | 'rapido'
  | 'pro'
  | 'set'
  | 'partido'
  | 'cinco_sets';

export type MatchMode = 'singles' | 'doubles';

export type MatchContextType =
  | 'demo'
  | 'quick'
  | 'career'
  | 'historia'
  | 'exhibition'
  | 'ranked'
  | 'drill'
  | 'multijugador';

export type CoachId = 'none' | 'counter' | 'serve_volley' | 'baseliner';

export type RacketId = 'basica' | 'control' | 'potencia' | 'pro' | 'leyenda';

export type StatKey = 'pot' | 'pre' | 'saq' | 'vel' | 'res';

export type TournamentTier =
  | 'CHALLENGER'
  | 'ATP 250'
  | 'ATP 500'
  | 'ATP 1000'
  | 'GRAND SLAM'
  | 'FINALS';

export type ScreenId =
  | 'principal'
  | 'rapido'
  | 'historia'
  | 'casa'
  | 'crear_jugador'
  | 'carrera'
  | 'torneo'
  | 'cuadro'
  | 'calendario'
  | 'entrenar'
  | 'mejoras'
  | 'raquetas'
  | 'ranking'
  | 'ficha'
  | 'historial'
  | 'ajustes'
  | 'como_jugar'
  | 'pausa'
  | 'resultado'
  | 'multijugador'
  | 'multijugador_host'
  | 'multijugador_unir'
  | 'multijugador_lobby'
  | 'multijugador_desconectado'
  | 'ranked'
  | 'logros'
  | 'album';

export type DrillId = 'precision' | 'serve_target' | 'blocks' | 'reflex';

export interface PlayerStats {
  pot: number;
  pre: number;
  saq: number;
  vel: number;
  res: number;
}

export interface RacketDef {
  id: RacketId;
  name: string;
  price: number;
  tagline: string;
  bonuses: PlayerStats;
}

export interface CoachDef {
  id: CoachId;
  name: string;
  fee: number;
  tagline: string;
  bonuses: PlayerStats;
}

export interface SurfaceConfig {
  id: SurfaceId;
  name: string;
  shortName: string;
  restitution: number;
  friction: number;
  /** Multiplicador de velocidad de desplazamiento del jugador (1 = estándar). */
  movementSpeed: number;
  /** Multiplicador de aceleración/frenado (1 = estándar; <1 = más resbaladizo). */
  movementGrip: number;
  dustHex: string;
  courtColor: string;
  outerColor: string;
  lineColor: string;
  hasFootprints: boolean;
  speedRating: string;
}

export interface DiffMod {
  speed: number;
  delay: number;
  error: number;
  iq: number;
  reach: number;
}

export interface TierRule {
  tier: TournamentTier;
  minRank: number;
  games: number;
  winByTwo: boolean;
  tiebreak: boolean;
  pts: [number, number, number, number];
  prize: [number, number, number, number];
  upPts: [number, number, number, number];
  diff: DifficultyId;
}

export interface MatchFormat {
  id: MatchFormatId;
  label: string;
  gamesPerSet: number;
  setsToWin: number;
  winByTwo: boolean;
  tiebreak: boolean;
  /** Formato de solo tie-break (sin juegos previos). */
  soloTiebreak?: boolean;
  /** Muerte súbita: el primer punto decide el partido. */
  muerteSubita?: boolean;
}

export interface PlayerPreset {
  id: string;
  name: string;
  country: string;
  style: AIStyle;
  favSurface: SurfaceId;
  weakSide: 'forehand' | 'backhand';
  firstServePct: number;
  shirt: string;
  shorts: string;
  hair: string;
  skin: string;
  stats: PlayerStats;
  rank: number;
  diffHint: DifficultyId;
}

export interface ActorConfig {
  id: string;
  name: string;
  country: string;
  team: 0 | 1;
  controller: 'human' | 'ai';
  doublesSide: 'deuce' | 'ad';
  style: AIStyle;
  favSurface: SurfaceId;
  shirt: string;
  shorts: string;
  pelo: string;
  piel: string;
  stats: PlayerStats;
  difficulty: DifficultyId;
  rank?: number;
  /** Arquetipo táctico opcional (por defecto se deduce del estilo). */
  arquetipo?: ArquetipoIA;
}

export interface MatchConfig {
  context: MatchContextType;
  mode: MatchMode;
  surface: SurfaceId;
  difficulty: DifficultyId;
  format: MatchFormat;
  actors: ActorConfig[];
  tournamentName?: string;
  tournamentTier?: TournamentTier;
  roundName?: string;
  matchSeed?: number;
  /** Habilidades arcade (estilo Inazuma). Desactivadas por defecto en competitivo P2P. */
  tecnicasPermitidas?: boolean;
  /** Escenario visual (hielo, azotea, playa, nocturno) y clima opcionales. */
  escenario?: EscenarioId;
  clima?: ClimaId;
  /** Mutadores lúdicos de partido rápido. */
  mutadores?: MutadoresPartido;
}

export interface BallState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  shotType: ShotType;
  lastTeam: 0 | 1 | null;
  lastActorId: string | null;
  bouncesOnSide: [number, number];
  totalBounces: number;
  inPlay: boolean;
  serveActive: boolean;
  isSecondServe: boolean;
  serveTargetTeam: 0 | 1;
  serveBox: 'deuce' | 'ad';
  lastSpeedKmh: number;
  netTouched: boolean;
  firstBouncePos: { x: number; y: number; inBounds: boolean; distCm: number; team: 0 | 1 } | null;
  trail: Array<{ x: number; y: number; z: number; special: boolean }>;
  age: number;
}

export interface ActorState {
  id: string;
  name: string;
  team: 0 | 1;
  controller: 'human' | 'ai';
  doublesSide: 'deuce' | 'ad';
  style: AIStyle;
  arquetipo: ArquetipoIA;
  stats: PlayerStats;
  difficulty: DifficultyId;
  shirt: string;
  shorts: string;
  pelo: string;
  piel: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  stamina: number;
  con: number;
  charge: number;
  charging: boolean;
  chargeShotType: ShotType;
  isPowerShot: boolean;
  swingTimer: number;
  swingType: ShotType;
  swingQuality: TimingQuality;
  diveTimer: number;
  diveDirX: number;
  diveDirY: number;
  slideTimer: number;
  splitStepTimer: number;
  hitCooldown: number;
  aiOrder: DoublesOrder;
  aiTargetX: number;
  aiTargetY: number;
  aiReactionTimer: number;
  aiIntendedShot: ShotType;
  serveVolleyArmed: boolean;
  celebrationTimer: number;
  offBalance: number;
}

export interface MatchStats {
  aces: number;
  doubleFaults: number;
  winners: number;
  unforcedErrors: number;
  perfectHits: number;
  smashes: number;
  drops: number;
  volleys: number;
  pointsWon: number;
  pointsLost: number;
  firstServesIn: number;
  firstServesTotal: number;
  maxSpeedKmh: number;
  longestRally: number;
  rivalAces: number;
  rivalWinners: number;
  /** Contadores para misiones de entrenador del modo Carrera Retro. */
  topspins?: number;
  lobs?: number;
  matchPointsSaved?: number;
}

export interface ScoreState {
  sets: [number, number];
  setGames: Array<[number, number]>;
  games: [number, number];
  points: [number, number];
  isTiebreak: boolean;
  tiebreakPoints: [number, number];
  serverTeam: 0 | 1;
  serverActorIdx: [number, number];
  serveBox: 'deuce' | 'ad';
  serveFaults: number;
  challengesLeft: [number, number];
  matchOver: boolean;
  winnerTeam: 0 | 1 | null;
}

export interface LastCallInfo {
  type: 'IN' | 'OUT' | 'LET' | 'FAULT' | 'ACE' | 'WINNER' | 'DOUBLE_FAULT' | 'SMASH' | 'SPECIAL';
  label: string;
  sub: string;
  distCm: number;
  pos: { x: number; y: number };
  challengeable: boolean;
  challengedBy: 0 | 1 | null;
  verdict?: 'IN' | 'OUT';
}

export interface HawkeyeState {
  active: boolean;
  timer: number;
  duration: number;
  x: number;
  y: number;
  inBounds: boolean;
  distCm: number;
  team: 0 | 1;
  savedChallenge: boolean;
}

export interface CourtMark {
  x: number;
  y: number;
  age: number;
  surface: SurfaceId;
  kind: 'bounce' | 'slide';
  angle: number;
}

export interface PointLedgerEntry {
  absWeek: number;
  pts: number;
}

export interface SurfaceRecord {
  wins: number;
  losses: number;
}

export interface H2HRecord {
  wins: number;
  losses: number;
  lastResult: string;
}

export interface MatchHistoryEntry {
  id: string;
  week: number;
  tournament: string;
  tier: TournamentTier | 'QUICK' | 'EXHIBITION';
  surface: SurfaceId;
  opponentId: string;
  opponentName: string;
  won: boolean;
  score: string;
  round: string;
  mode: MatchMode;
}

export interface RankingEntry {
  id: string;
  name: string;
  country: string;
  isPlayer: boolean;
  style: AIStyle;
  favSurface: SurfaceId;
  weakSide: 'forehand' | 'backhand';
  firstServePct: number;
  shirt: string;
  shorts: string;
  pelo: string;
  piel: string;
  stats: PlayerStats;
  rank: number;
  prevRank: number;
  points: number;
  pointLedger: PointLedgerEntry[];
}

export interface CalendarEvent {
  week: number;
  name: string;
  city: string;
  tier: TournamentTier;
  surface: SurfaceId;
  mode: MatchMode;
  played: boolean;
  result?: string;
}

export interface BracketMatch {
  id: string;
  round: number;
  slot: number;
  aId: string | null;
  bId: string | null;
  winnerId: string | null;
  score: string;
}

export interface ActiveTournament {
  eventWeek: number;
  name: string;
  tier: TournamentTier;
  surface: SurfaceId;
  mode: MatchMode;
  partnerId: string | null;
  participants: string[];
  matches: BracketMatch[];
  currentRound: number;
  paidRoundReached: number;
  playerEliminated: boolean;
  championId: string | null;
}

export interface CareerSave {
  version: 3;
  playerName: string;
  country: string;
  shirt: string;
  shorts: string;
  pelo: string;
  piel: string;
  style: AIStyle;
  favSurface: SurfaceId;
  week: number;
  absWeek: number;
  season: number;
  money: number;
  upPts: number;
  energy: number;
  injuredWeeks: number;
  currentStreak: number;
  maxStreak: number;
  bestServeKmh: number;
  titles: number;
  baseStats: PlayerStats;
  upgradeLevels: Record<StatKey, number>;
  trainingBonus: PlayerStats;
  ownedRackets: RacketId[];
  equippedRacket: RacketId;
  coach: CoachId;
  preferredPartnerId: string | null;
  surfaceStats: Record<SurfaceId, SurfaceRecord>;
  h2h: Record<string, H2HRecord>;
  history: MatchHistoryEntry[];
  calendar: CalendarEvent[];
  rankings: RankingEntry[];
  activeTournament: ActiveTournament | null;
  drillRecords: Record<DrillId, number>;
}

export interface GameSettings {
  masterVol: number;
  sfxVol: number;
  crowdVol: number;
  uiVol: number;
  muted: boolean;
  quality: GraphicsQuality;
  camera: CameraMode;
  gamepadEnabled: boolean;
  reducedMotion: boolean;
}

export interface GameInputState {
  moveX: number;
  moveY: number;
  sprint: boolean;
  downHeld: boolean;
  flatHeld: boolean;
  topspinHeld: boolean;
  sliceHeld: boolean;
  lobHeld: boolean;
  /** Passing explícito (opcional por compatibilidad con entradas antiguas). */
  passingHeld?: boolean;
  flatPressed: boolean;
  topspinPressed: boolean;
  slicePressed: boolean;
  lobPressed: boolean;
  passingPressed?: boolean;
  specialPressed: boolean;
  divePressed: boolean;
  orderPressed: boolean;
  cameraPressed: boolean;
  challengePressed: boolean;
  mutePressed: boolean;
  pausePressed: boolean;
  flatReleased: boolean;
  topspinReleased: boolean;
  sliceReleased: boolean;
  lobReleased: boolean;
  passingReleased?: boolean;
  anyConfirmPressed: boolean;
  gamepadConnected: boolean;
  gamepadName: string;
  /** Puntero normalizado del ratón sobre la pista: -1..1 en ambos ejes. */
  punteroX?: number;
  punteroY?: number;
  /** Golpe elegido con la rueda del ratón para el clic izquierdo. */
  golpeRaton?: ShotType;
  /** El botón izquierdo del ratón está gestionando el golpe actual. */
  ratonGolpe?: boolean;
  /** Delta acumulado de la rueda en este sondeo (para menús/minijuegos). */
  ruedaDelta?: number;
  /** Ranura de técnica arcade seleccionada con las teclas 1-3 (0..2). */
  tecnicaSlot?: number;
  /** Enter: saltar la animación corta de técnica / cartel de golpe. */
  skipPressed?: boolean;
}

export interface MatchSummary {
  config: MatchConfig;
  score: ScoreState;
  stats: MatchStats;
  won: boolean;
  scoreText: string;
  durationSec: number;
  rewardInfo?: {
    moneyDelta: number;
    upPtsDelta: number;
    ptsDelta: number;
    roundLabel: string;
    injuredTriggered: boolean;
    tournamentWon: boolean;
  };
}

/* ==================== MULTIJUGADOR P2P ==================== */

export type RolRed = 'host' | 'invitado';

export type EstadoRed =
  | 'desconectado'
  | 'generando_codigo'
  | 'esperando_respuesta'
  | 'conectando'
  | 'conectado'
  | 'error';

export interface EstadoRedP2P {
  rol: RolRed;
  estado: EstadoRed;
  codigoInvitacion: string;
  codigoRespuesta: string;
  error: string | null;
  latenciaMs: number | null;
  rivalConectado: boolean;
}

export interface ConfigSalaP2P {
  superficie: SurfaceId;
  formatoId: MatchFormatId;
  nombreHost: string;
  nombreInvitado: string;
  /** Modalidad de la sala; ausente en códigos antiguos = individuales. */
  modo?: MatchMode;
}

export interface ActorRed {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  stamina: number;
  con: number;
  charge: number;
  charging: boolean;
  chargeShotType: ShotType;
  isPowerShot: boolean;
  swingTimer: number;
  swingType: ShotType;
  swingQuality: TimingQuality;
  diveTimer: number;
  diveDirX: number;
  diveDirY: number;
  slideTimer: number;
  splitStepTimer: number;
  hitCooldown: number;
  celebrationTimer: number;
  offBalance: number;
  serveVolleyArmed: boolean;
}

export interface TimingHudRed {
  visible: boolean;
  cursor: number;
  perfectStart: number;
  perfectEnd: number;
  goodStart: number;
  goodEnd: number;
  label: string;
  quality: TimingQuality;
}

export interface EventoRed {
  type:
    | 'hit'
    | 'bounce'
    | 'net'
    | 'call'
    | 'crowd'
    | 'point_end'
    | 'game_end'
    | 'match_end'
    | 'hawkeye_start'
    | 'hawkeye_verdict';
  shot?: ShotType;
  quality?: TimingQuality;
  power?: number;
  x?: number;
  y?: number;
  z?: number;
  speed?: number;
  color?: string;
  label?: string;
  sub?: string;
  intensity?: number;
  hitstopMs?: number;
  shake?: number;
  flash?: boolean;
  won?: boolean;
}

export interface SnapshotPartido {
  fase: 'serving' | 'rally' | 'point_over' | 'hawkeye' | 'match_over';
  phaseTimer: number;
  hitstopTimer: number;
  slowMoTimer: number;
  cameraShake: number;
  flashTimer: number;
  rallyHits: number;
  elapsedSec: number;
  serveAimOffset: number;
  serveTimingPhase: number;
  serveTossActive: boolean;
  serveTossTime: number;
  pelota: BallState;
  actores: ActorRed[];
  marcador: ScoreState;
  estadisticas: MatchStats;
  marcas: CourtMark[];
  hawkeye: HawkeyeState;
  ultimaDecision: LastCallInfo | null;
  timingHud: TimingHudRed;
  ultimoTiming: ResultadoTiming;
  netRipple: { active: boolean; x: number; intensity: number; age: number };
  eventos: EventoRed[];
}

export interface MensajeHola {
  tipo: 'hola';
  nombre: string;
  version: 1;
}

export interface MensajeConfigSala extends ConfigSalaP2P {
  tipo: 'config_sala';
}

export interface MensajeListo {
  tipo: 'listo';
  listo: boolean;
}

export interface MensajeIniciarPartido {
  tipo: 'iniciar_partido';
  semilla: number;
  sala: ConfigSalaP2P;
}

export interface MensajeInputJugador {
  tipo: 'input_jugador';
  secuencia: number;
  input: GameInputState;
}

export interface MensajeEstadoPartido {
  tipo: 'estado_partido';
  secuencia: number;
  tiempo: number;
  estado: SnapshotPartido;
}

export interface MensajePing {
  tipo: 'ping';
  tiempo: number;
}

export interface MensajePong {
  tipo: 'pong';
  tiempo: number;
}

export type MensajeRed =
  | MensajeHola
  | MensajeConfigSala
  | MensajeListo
  | MensajeIniciarPartido
  | MensajeInputJugador
  | MensajeEstadoPartido
  | MensajePing
  | MensajePong;
