import {
  CARGA_GOLPE,
  COURT,
  ESTAMINA,
  FISICA_BOLA,
  multiplicadorContra,
  SAQUE,
  SHOT_PROFILES,
  SURFACES,
  TIMING_GOLPE,
} from '../core/constants';
import { balanceDebug } from '../core/debug';
import type {
  ActorState,
  BallState,
  CourtMark,
  DoublesOrder,
  GameInputState,
  HawkeyeState,
  LastCallInfo,
  MatchConfig,
  MatchStats,
  MatchSummary,
  ResultadoTiming,
  ScoreState,
  ShotType,
  TimingQuality,
} from '../types/game';
import {
  clamp,
  decideAIAction,
  getEnergyFactor,
  getFitnessFactor,
  getMobilityFactor,
  getPrecisionFactor,
  inferirArquetipo,
  type ScoutingJugador,
} from './ia';

const TODOS_LOS_GOLPES: readonly ShotType[] = [
  'flat',
  'topspin',
  'slice',
  'lob',
  'drop',
  'volley',
  'smash',
  'passing',
  'special',
];

function crearConfianzaGolpes(): Record<ShotType, number> {
  const salida = {} as Record<ShotType, number>;
  for (const golpe of TODOS_LOS_GOLPES) salida[golpe] = 0.5;
  return salida;
}
import {
  configurarFactorRadioPresion,
  configurarMutadoresFisica,
  predictBallLanding,
  solveBallisticShot,
  stepBallPhysics,
} from './physics';
import { resolverTipoSaque } from './saque';
import {
  evaluarTiming,
  valorRepresentativoTiming,
  valorTimingGolpe,
  valorTimingSaque,
  ventanaTimingPorEstamina,
} from './timing';

export type MatchPhase =
  | 'serving'
  | 'rally'
  | 'point_over'
  | 'hawkeye'
  | 'match_over';

export interface MatchEvent {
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

export interface OpcionesSaqueFase {
  potencia: number;
  objetivoX: number;
  objetivoY: number;
}

export interface OpcionesGolpeFase {
  shotType: ShotType;
  aimX: number;
  aimY: number;
  potencia: number;
  calidad?: TimingQuality;
  fallo?: boolean;
}

export function formatTennisPoints(
  points: [number, number],
  isTiebreak: boolean,
  tiebreakPoints: [number, number],
): [string, string] {
  if (isTiebreak) {
    return [String(tiebreakPoints[0]), String(tiebreakPoints[1])];
  }
  const labels = ['0', '15', '30', '40'];
  const p0 = points[0];
  const p1 = points[1];
  if (p0 >= 3 && p1 >= 3) {
    if (p0 === p1) return ['40', '40'];
    return p0 > p1 ? ['AD', '40'] : ['40', 'AD'];
  }
  return [labels[p0] ?? '40', labels[p1] ?? '40'];
}

export function formatScoreSummary(score: ScoreState): string {
  const parts = score.setGames.map(([a, b]) => `${a}-${b}`);
  if (!score.matchOver || parts.length === 0) {
    parts.push(`${score.games[0]}-${score.games[1]}`);
  }
  return parts.join(' / ');
}

export class TennisMatch {
  readonly config: MatchConfig;
  readonly actors: ActorState[] = [];
  readonly ball: BallState;
  readonly score: ScoreState;
  readonly stats: MatchStats;
  readonly marks: CourtMark[] = [];
  readonly hawkeye: HawkeyeState = {
    active: false,
    timer: 0,
    duration: 2.2,
    x: 0,
    y: 0,
    inBounds: true,
    distCm: 0,
    team: 0,
    savedChallenge: false,
  };

  phase: MatchPhase = 'serving';
  phaseTimer = 0;
  hitstopTimer = 0;
  slowMoTimer = 0;
  cameraShake = 0;
  flashTimer = 0;
  rallyHits = 0;
  elapsedSec = 0;
  lastCall: LastCallInfo | null = null;
  serveAimOffset = 0;
  serveTimingPhase = 0;
  serveTossActive = false;
  serveTossTime = 0;
  ultimoTiming: ResultadoTiming = {
    calidad: 'perfecto',
    valorNormalizado: 0,
    timestamp: 0,
  };
  pendingEvents: MatchEvent[] = [];
  netRipple = { active: false, x: 0, intensity: 0, age: 0 };
  timingHud = {
    visible: false,
    cursor: 0.5,
    perfectStart: 0.42,
    perfectEnd: 0.58,
    goodStart: 0.28,
    goodEnd: 0.72,
    label: '',
    quality: 'perfecto' as TimingQuality,
  };
  playerOrder: DoublesOrder = 'back';
  replayCooldown = 0;
  /** Confianza específica por tipo de golpe y equipo (0..1). Aciertos la suben; fallos la bajan. */
  readonly confianzaGolpe: [Record<ShotType, number>, Record<ShotType, number>] = [
    crearConfianzaGolpes(),
    crearConfianzaGolpes(),
  ];
  /** Momentum del partido (0..100 por equipo): sube con puntos y golpes perfectos. */
  momentum: [number, number] = [50, 50];
  /** Número de cambios de lado (juegos impares y tie-break). */
  cambiosLado = 0;
  private cambioLadoPendiente = false;
  private ultimoPuntoGanador: 0 | 1 | null = null;
  private readonly direccionPreviaHumano = new Map<string, number>();
  private readonly registroDireccion: Array<{ equipo: 0 | 1; x: -1 | 0 | 1 }> = [];
  private readonly registroTipo: Array<{ equipo: 0 | 1; tipo: ShotType }> = [];
  private lastPointLoser: 0 | 1 | null = null;
  private bufferGolpe: {
    actorId: string;
    shot: ShotType;
    aimX: number;
    aimY: number;
    charge: number;
    ttl: number;
  } | null = null;
  private readonly rng: () => number;

  constructor(config: MatchConfig, rng?: () => number) {
    this.config = config;
    this.rng = rng ?? Math.random;
    configurarMutadoresFisica(config.mutadores);
    configurarFactorRadioPresion(1);

    for (const a of config.actors) {
      this.actors.push({
        id: a.id,
        name: a.name,
        team: a.team,
        controller: a.controller,
        doublesSide: a.doublesSide,
        style: a.style,
        arquetipo: inferirArquetipo(a),
        stats: { ...a.stats },
        difficulty: a.difficulty,
        shirt: a.shirt,
        shorts: a.shorts,
        pelo: a.pelo,
        piel: a.piel,
        x: 0,
        y: a.team === 0 ? COURT.HALF_Y - 0.8 : -(COURT.HALF_Y - 0.8),
        vx: 0,
        vy: 0,
        facing: a.team === 0 ? Math.PI : 0,
        stamina: ESTAMINA.MAX,
        con: 25,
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
        aiTargetY: a.team === 0 ? COURT.HALF_Y - 1.2 : -(COURT.HALF_Y - 1.2),
        aiReactionTimer: 0,
        aiIntendedShot: 'topspin',
        serveVolleyArmed: false,
        celebrationTimer: 0,
        offBalance: 0,
      });
    }

    this.ball = {
      x: 0,
      y: COURT.HALF_Y,
      z: 1.0,
      vx: 0,
      vy: 0,
      vz: 0,
      spinX: 0,
      spinY: 0,
      spinZ: 0,
      shotType: 'flat',
      lastTeam: null,
      lastActorId: null,
      bouncesOnSide: [0, 0],
      totalBounces: 0,
      inPlay: false,
      serveActive: false,
      isSecondServe: false,
      serveTargetTeam: 1,
      serveBox: 'deuce',
      lastSpeedKmh: 0,
      netTouched: false,
      firstBouncePos: null,
      trail: [],
      age: 0,
    };

    this.score = {
      sets: [0, 0],
      setGames: [],
      games: [0, 0],
      points: [0, 0],
      isTiebreak: false,
      tiebreakPoints: [0, 0],
      serverTeam: 0,
      serverActorIdx: [0, 0],
      serveBox: 'deuce',
      serveFaults: 0,
      challengesLeft: [3, 3],
      matchOver: false,
      winnerTeam: null,
    };

    if (this.config.format.soloTiebreak) {
      this.score.isTiebreak = true;
    }

    this.stats = {
      aces: 0,
      doubleFaults: 0,
      winners: 0,
      unforcedErrors: 0,
      perfectHits: 0,
      smashes: 0,
      drops: 0,
      volleys: 0,
      pointsWon: 0,
      pointsLost: 0,
      firstServesIn: 0,
      firstServesTotal: 0,
      maxSpeedKmh: 0,
      longestRally: 0,
      rivalAces: 0,
      rivalWinners: 0,
      topspins: 0,
      lobs: 0,
      matchPointsSaved: 0,
    };

    this.setupServePositions();
  }

  getServerActor(): ActorState {
    const teamActors = this.actors.filter((a) => a.team === this.score.serverTeam);
    const idx = this.score.serverActorIdx[this.score.serverTeam] % Math.max(1, teamActors.length);
    return teamActors[idx] ?? this.actors[0]!;
  }

  /** Punto de alta presión (clutch): bola de partido, break point, tie-break o 40-40. */
  esMomentoClutch(): boolean {
    if (this.score.matchOver) return false;
    const s = this.score;
    if (this.config.format.muerteSubita) return true;
    if (this.isMatchPoint() || this.isBreakPoint()) return true;
    if (s.isTiebreak) return true;
    return s.points[0] >= 3 && s.points[1] >= 3;
  }

  /** Concentración media (stat saq) del equipo que recibe la bola. */
  getFocusEquipo(team: 0 | 1): number {
    const miembros = this.actors.filter((a) => a.team === team);
    if (miembros.length === 0) return 0.65;
    const media = miembros.reduce((acc, a) => acc + clamp(a.stats.saq, 0.2, 1.25), 0) / miembros.length;
    return media;
  }

  /** En clutch la bola llega más rápida; la Concentración del receptor la ralentiza. */
  getFactorVelocidadClutch(teamReceptor: 0 | 1): number {
    if (!this.esMomentoClutch()) return 1;
    return clamp(1.12 - 0.16 * this.getFocusEquipo(teamReceptor), 0.9, 1.12);
  }

  /** En clutch la bola es algo más pequeña; la Concentración del receptor amplía el margen. */
  getFactorRadioClutch(teamReceptor: 0 | 1): number {
    if (!this.esMomentoClutch()) return 1;
    return clamp(0.88 + 0.12 * this.getFocusEquipo(teamReceptor), 0.88, 1.02);
  }

  private aplicarRadioPresionPartido(): void {
    if (!this.ball.inPlay || this.ball.lastTeam === null) {
      configurarFactorRadioPresion(1);
      return;
    }
    const receptor: 0 | 1 = this.ball.lastTeam === 0 ? 1 : 0;
    configurarFactorRadioPresion(this.getFactorRadioClutch(receptor));
  }

  /** Destino automático del jugador humano según la trayectoria real de la bola. */
  private calcularObjetivoAutoRun(actor: ActorState): { x: number; y: number } | null {
    if (this.phase !== 'rally' || !this.ball.inPlay) return null;
    const sideSign = actor.team === 0 ? 1 : -1;
    const homeY = sideSign * (COURT.HALF_Y - 1.45);
    if (this.ball.lastTeam === actor.team) {
      // Tras golpear, vuelve de forma natural a la posición de espera.
      if (Math.hypot(actor.x, actor.y - homeY) > 1.1) return { x: 0, y: homeY };
      return null;
    }
    if (this.ball.lastTeam === null) return null;
    // Si la bola aún no ha cruzado la red hacia mi campo, mantén la posición de espera.
    if (this.ball.y * sideSign < -1.2) {
      return Math.hypot(actor.x, actor.y - homeY) > 1.2 ? { x: 0, y: homeY } : null;
    }
    const interceptY = sideSign * (COURT.HALF_Y - 1.15);
    const pred = predictBallLanding(this.ball, this.config.surface, 2.6, interceptY);
    let tx = pred.x;
    let ty = pred.y;
    // Bola ya en mi campo y cerca: ataca el punto de contacto real (volea/estirada).
    if (this.ball.y * sideSign > 0.6) {
      const distBola = Math.hypot(this.ball.x - actor.x, this.ball.y - actor.y);
      if (distBola < 6.5 && this.ball.z < 3.0) {
        tx = this.ball.x;
        ty = this.ball.y + sideSign * 0.35;
      } else {
        ty = clamp(ty + sideSign * 0.85, sideSign > 0 ? 0.95 : -(COURT.HALF_Y + 4.5), sideSign > 0 ? COURT.HALF_Y + 4.5 : -0.95);
      }
    } else {
      ty = pred.bounceY + sideSign * 0.85;
    }
    tx = clamp(tx, -COURT.SINGLES_HALF_X - 2.4, COURT.SINGLES_HALF_X + 2.4);
    ty = clamp(
      ty,
      sideSign > 0 ? 0.95 : -(COURT.HALF_Y + 4.6),
      sideSign > 0 ? COURT.HALF_Y + 4.6 : -0.95,
    );
    return { x: tx, y: ty };
  }

  getHumanActor(): ActorState | undefined {
    return this.actors.find((a) => a.controller === 'human');
  }

  private setupServePositions(): void {
    this.phase = 'serving';
    this.phaseTimer = 0.12;
    this.rallyHits = 0;
    this.serveAimOffset = 0;
    this.serveTimingPhase = 0;
    this.serveTossActive = false;
    this.serveTossTime = 0;
    this.bufferGolpe = null;
    this.timingHud.visible = false;
    configurarFactorRadioPresion(1);
    this.ball.inPlay = false;
    this.ball.serveActive = false;
    this.ball.totalBounces = 0;
    this.ball.bouncesOnSide = [0, 0];
    this.ball.netTouched = false;
    this.ball.firstBouncePos = null;
    this.ball.trail = [];
    this.ball.isSecondServe = this.score.serveFaults > 0;
    this.ball.serveBox = this.score.serveBox;
    this.ball.serveTargetTeam = this.score.serverTeam === 0 ? 1 : 0;

    const isDeuce = this.score.serveBox === 'deuce';
    const server = this.getServerActor();

    for (const actor of this.actors) {
      actor.vx = 0;
      actor.vy = 0;
      actor.charging = false;
      actor.charge = 0;
      actor.isPowerShot = false;
      actor.swingTimer = 0;
      actor.diveTimer = 0;
      actor.slideTimer = 0;
      actor.hitCooldown = 0;
      actor.serveVolleyArmed = false;
      actor.facing = actor.team === 0 ? Math.PI : 0;

      const sideSign = actor.team === 0 ? 1 : -1;
      if (actor.id === server.id) {
        actor.x = isDeuce ? sideSign * 1.45 : -sideSign * 1.45;
        actor.y = sideSign * (COURT.HALF_Y + 0.35);
      } else if (actor.team === server.team) {
        // Doubles partner at net opposite side
        actor.x = isDeuce ? -sideSign * 2.15 : sideSign * 2.15;
        actor.y = sideSign * 3.1;
      } else {
        // Receivers
        if (this.config.mode === 'singles') {
          actor.x = isDeuce ? sideSign * 2.45 : -sideSign * 2.45;
          actor.y = sideSign * (COURT.HALF_Y - 0.55);
        } else {
          const isDeuceSide = actor.doublesSide === 'deuce';
          actor.x = isDeuceSide ? sideSign * 2.3 : -sideSign * 2.3;
          const isPrimaryReceiver = (isDeuce && isDeuceSide) || (!isDeuce && !isDeuceSide);
          actor.y = isPrimaryReceiver ? sideSign * (COURT.HALF_Y - 0.55) : sideSign * 3.5;
        }
      }
    }

    this.ball.x = server.x + (server.team === 0 ? 0.35 : -0.35);
    this.ball.y = server.y - (server.team === 0 ? 0.32 : -0.32);
    this.ball.z = SAQUE.ALTURA_MANO;
  }

  private emit(ev: MatchEvent): void {
    this.pendingEvents.push(ev);
  }

  drainEvents(): MatchEvent[] {
    const out = this.pendingEvents;
    this.pendingEvents = [];
    return out;
  }

  step(rawDt: number, input: GameInputState, inputRemoto?: GameInputState): void {
    const dt = Math.min(0.05, Math.max(0, rawDt));
    if (dt === 0) return;

    // Decay screen FX
    this.cameraShake = Math.max(0, this.cameraShake - dt * 2.8);
    this.flashTimer = Math.max(0, this.flashTimer - dt);
    if (this.replayCooldown > 0) this.replayCooldown = Math.max(0, this.replayCooldown - dt);

    if (this.netRipple.active) {
      this.netRipple.age += dt;
      this.netRipple.intensity = Math.max(0, this.netRipple.intensity - dt * 2.2);
      if (this.netRipple.intensity <= 0.01) this.netRipple.active = false;
    }

    // Age clay court marks
    for (let i = this.marks.length - 1; i >= 0; i -= 1) {
      const m = this.marks[i];
      if (!m) continue;
      m.age += dt;
      if (m.age > 28) this.marks.splice(i, 1);
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    const timeScale = this.slowMoTimer > 0 ? 0.38 : 1;
    if (this.slowMoTimer > 0) this.slowMoTimer = Math.max(0, this.slowMoTimer - dt);
    const effDt = dt * timeScale;
    this.aplicarRadioPresionPartido();

    if (!this.score.matchOver) {
      this.elapsedSec += dt;
    }

    // Order toggle (Q) for Doubles or Serve & Volley
    if (input.orderPressed) {
      const human = this.getHumanActor();
      if (human) {
        if (this.config.mode === 'doubles') {
          const cycle: DoublesOrder[] = ['back', 'net', 'defend'];
          const next = cycle[(cycle.indexOf(this.playerOrder) + 1) % cycle.length] ?? 'back';
          this.playerOrder = next;
          for (const a of this.actors) {
            if (a.team === 0 && a.controller === 'ai') a.aiOrder = next;
          }
          const labels: Record<DoublesOrder, string> = {
            back: 'COMPAÑERO: FONDO',
            net: 'COMPAÑERO: RED',
            defend: 'COMPAÑERO: DEFENSA',
          };
          this.emit({ type: 'call', label: labels[next], sub: 'Orden táctica 2v2' });
        } else if (this.phase === 'serving' && this.getServerActor().id === human.id) {
          human.serveVolleyArmed = !human.serveVolleyArmed;
          this.emit({
            type: 'call',
            label: human.serveVolleyArmed ? 'SAQUE Y VOLEA' : 'SAQUE DE FONDO',
            sub: human.serveVolleyArmed ? 'Subida automática tras saque' : 'Permanece en línea',
          });
        }
      }
    }

    // Mismo atajo táctico para el jugador remoto (Invitado en multijugador).
    if (inputRemoto?.orderPressed && this.config.mode === 'singles') {
      const remoto = this.actors.find((a) => a.team === 1 && a.controller === 'human');
      if (
        remoto &&
        this.phase === 'serving' &&
        this.getServerActor().id === remoto.id
      ) {
        remoto.serveVolleyArmed = !remoto.serveVolleyArmed;
        this.emit({
          type: 'call',
          label: remoto.serveVolleyArmed ? 'SAQUE Y VOLEA' : 'SAQUE DE FONDO',
          sub: remoto.serveVolleyArmed ? 'Subida automática tras saque' : 'Permanece en línea',
        });
      }
    }

    // Hawk-Eye challenge (C)
    if (
      input.challengePressed &&
      this.phase === 'point_over' &&
      this.lastCall?.challengeable &&
      this.lastCall.challengedBy === null &&
      this.score.challengesLeft[0] > 0
    ) {
      this.triggerChallenge(0);
    }

    if (
      inputRemoto?.challengePressed &&
      this.phase === 'point_over' &&
      this.lastCall?.challengeable &&
      this.lastCall.challengedBy === null &&
      this.score.challengesLeft[1] > 0
    ) {
      this.triggerChallenge(1);
    }

    // Actor cooldowns & stamina regen
    for (const actor of this.actors) {
      actor.swingTimer = Math.max(0, actor.swingTimer - effDt);
      actor.diveTimer = Math.max(0, actor.diveTimer - effDt);
      actor.slideTimer = Math.max(0, actor.slideTimer - effDt);
      actor.splitStepTimer = Math.max(0, actor.splitStepTimer - effDt);
      actor.hitCooldown = Math.max(0, actor.hitCooldown - effDt);
      actor.celebrationTimer = Math.max(0, actor.celebrationTimer - effDt);
      const velocidad = Math.hypot(actor.vx, actor.vy);
      const moviendo = velocidad >= ESTAMINA.UMBRAL_MOVIMIENTO;
      const regen = actor.charging
        ? 0
        : this.phase === 'point_over'
          ? ESTAMINA.REGEN_ENTRE_PUNTOS
          : moviendo
            ? ESTAMINA.REGEN_MOVIMIENTO
            : ESTAMINA.REGEN_REPOSO;
      actor.stamina = Math.min(
        ESTAMINA.MAX,
        actor.stamina +
          regen * getFitnessFactor(actor.stats.res) * balanceDebug.regeneracionEstamina * effDt,
      );
      if (!moviendo || this.phase === 'point_over') {
        actor.offBalance = Math.max(0, actor.offBalance - effDt * 3.8);
      }
    }

    if (this.phase === 'hawkeye') {
      this.hawkeye.timer += dt;
      if (
        this.hawkeye.timer >= this.hawkeye.duration ||
        input.anyConfirmPressed ||
        inputRemoto?.anyConfirmPressed
      ) {
        this.finishChallenge();
      }
      return;
    }

    if (this.phase === 'point_over') {
      this.phaseTimer -= dt;
      this.stepBallDuringDead(effDt);
      if (
        this.phaseTimer <= 0 ||
        (this.phaseTimer < 1.1 && (input.anyConfirmPressed || inputRemoto?.anyConfirmPressed))
      ) {
        if (this.score.matchOver) {
          this.phase = 'match_over';
        } else {
          this.setupServePositions();
        }
      }
      return;
    }

    if (this.phase === 'match_over') {
      this.timingHud.visible = false;
      return;
    }

    if (this.phase === 'serving') {
      this.stepServing(effDt, input, inputRemoto);
      return;
    }

    // Rally phase
    this.stepRally(effDt, input, inputRemoto);
  }

  private stepBallDuringDead(dt: number): void {
    if (!this.ball.inPlay) return;
    stepBallPhysics(this.ball, dt, this.config.surface, this.config.mode);
    if (this.ball.age > 3.5 || Math.abs(this.ball.y) > COURT.HALF_Y + 9) {
      this.ball.inPlay = false;
    }
  }

  private stepServing(dt: number, input: GameInputState, inputRemoto?: GameInputState): void {
    const server = this.getServerActor();
    this.phaseTimer = Math.max(0, this.phaseTimer - dt);

    if (server.controller === 'human') {
      const control = server.team === 0 ? input : inputRemoto;
      if (!control) return;

      // Dirección del saque: izquierda/derecha dentro del cuadro de servicio
      this.serveAimOffset = clamp(
        this.serveAimOffset + control.moveX * dt * SAQUE.VELOCIDAD_AIM,
        -SAQUE.LIMITE_AIM,
        SAQUE.LIMITE_AIM,
      );

      const ventana = ventanaTimingPorEstamina(
        server.stamina,
        SAQUE.RADIO_PERFECTO,
        SAQUE.RADIO_BUENO,
      );

      if (!this.serveTossActive) {
        // Reposo: desplazamiento lateral por la línea de fondo dentro del lado de saque.
        const halfX =
          this.config.mode === 'doubles' ? COURT.DOUBLES_HALF_X : COURT.SINGLES_HALF_X;
        const signoEquipo = server.team === 0 ? 1 : -1;
        const esLadoIguales = this.score.serveBox === 'deuce';
        const limiteLateral =
          (esLadoIguales ? signoEquipo : -signoEquipo) * Math.max(0.5, halfX - 0.18);
        const minX = Math.min(0, limiteLateral);
        const maxX = Math.max(0, limiteLateral);
        const velocidadLateral = 3.8 * SURFACES[this.config.surface].movementSpeed;
        const nuevoX = clamp(
          server.x + control.moveX * velocidadLateral * dt,
          minX,
          maxX,
        );
        server.vx = dt > 0 ? (nuevoX - server.x) / dt : 0;
        server.x = nuevoX;
        server.vy = 0;
        server.y = signoEquipo * (COURT.HALF_Y + 0.35);

        // La bola espera en la mano y se apunta antes de lanzar.
        this.ball.x = server.x + (server.team === 0 ? 0.35 : -0.35);
        this.ball.y = server.y - (server.team === 0 ? 0.32 : -0.32);
        this.ball.z = SAQUE.ALTURA_MANO;
        this.serveTossTime = 0;
        this.timingHud.visible = true;
        this.timingHud.cursor = 0;
        this.timingHud.quality = 'perfecto';
        this.timingHud.perfectStart = 0.5 - ventana.radioPerfecto * 0.5;
        this.timingHud.perfectEnd = 0.5 + ventana.radioPerfecto * 0.5;
        this.timingHud.goodStart = 0.5 - ventana.radioBueno * 0.5;
        this.timingHud.goodEnd = 0.5 + ventana.radioBueno * 0.5;
        this.timingHud.label = this.ball.isSecondServe
          ? '2º SAQUE · MANTÉN Y SUELTA EN VERDE'
          : '1º SAQUE · MANTÉN Y SUELTA EN VERDE';

        // Paso 1: MANTENER cualquier botón de golpeo inicia el lanzamiento.
        const manteniendo =
          control.flatHeld ||
          control.topspinHeld ||
          control.sliceHeld ||
          control.lobHeld ||
          Boolean(control.passingHeld);
        if (manteniendo) {
          this.serveTossActive = true;
          this.serveTossTime = 0;
        }
        return;
      }

      // Con la bola en el aire se bloquea el desplazamiento horizontal durante la ejecución.
      server.vx = 0;
      server.vy = 0;

      // Paso 2: la bola sube y baja; SOLTAR cerca del ápice da el timing óptimo.
      this.serveTossTime += dt;
      const t = this.serveTossTime;
      const gToss =
        (2 * (SAQUE.ALTURA_APEX - SAQUE.ALTURA_MANO)) / (SAQUE.TIEMPO_APEX * SAQUE.TIEMPO_APEX);
      this.ball.z = Math.max(
        SAQUE.ALTURA_MANO * 0.75,
        SAQUE.ALTURA_MANO + gToss * SAQUE.TIEMPO_APEX * t - 0.5 * gToss * t * t,
      );

      const valor = valorTimingSaque(t);
      const vistaTiming = evaluarTiming(
        valor,
        server.stamina,
        SAQUE.RADIO_PERFECTO,
        SAQUE.RADIO_BUENO,
      );
      this.timingHud.visible = true;
      this.timingHud.cursor = clamp(0.5 + valor * 0.5, 0, 1);
      this.timingHud.quality = vistaTiming.calidad;
      this.timingHud.perfectStart = 0.5 - ventana.radioPerfecto * 0.5;
      this.timingHud.perfectEnd = 0.5 + ventana.radioPerfecto * 0.5;
      this.timingHud.goodStart = 0.5 - ventana.radioBueno * 0.5;
      this.timingHud.goodEnd = 0.5 + ventana.radioBueno * 0.5;
      this.timingHud.label = this.ball.isSecondServe
        ? '2º SAQUE · SUELTA EN VERDE'
        : '1º SAQUE · SUELTA EN VERDE';

      // El efecto lo decide el botón que se suelta: K = liftado, S+K = cortado, resto plano.
      const soltado =
        control.flatReleased ||
        control.topspinReleased ||
        control.sliceReleased ||
        control.lobReleased ||
        Boolean(control.passingReleased);
      const serveType = control.passingReleased && !control.flatReleased &&
        !control.topspinReleased && !control.sliceReleased && !control.lobReleased
        ? 'flat'
        : resolverTipoSaque(control);
      if (soltado) {
        this.serveTossActive = false;
        this.serveTossTime = 0;
        this.executeServe(server, serveType, vistaTiming.calidad, valor);
        return;
      }

      if (t >= SAQUE.TIEMPO_APEX) {
        // Si el jugador no suelta, el cierre completa el saque automáticamente.
        // Se clasifica como tardío para que esperar no conceda un timing perfecto gratis.
        this.serveTossActive = false;
        this.serveTossTime = 0;
        const valorCierre = Math.min(1, vistaTiming.radioBueno + 0.08);
        this.executeServe(server, serveType, 'tarde', valorCierre);
      }
    } else {
      this.timingHud.visible = false;
      const delay =
        this.config.context === 'demo' ? SAQUE.IA_DELAY_DEMO : SAQUE.IA_DELAY_PARTIDO;
      this.serveTimingPhase += dt;
      if (this.serveTimingPhase >= delay) {
        let serveType: ShotType;
        if (this.ball.isSecondServe) {
          const r = this.rng();
          serveType = r < 0.58 ? 'topspin' : r < 0.94 ? 'slice' : 'flat';
        } else if (server.style === 'sacador' || this.rng() < 0.55) {
          serveType = 'flat';
        } else {
          serveType = this.rng() < 0.5 ? 'slice' : 'topspin';
        }
        const quality = this.elegirCalidadTimingIA(server);
        this.serveAimOffset = (this.rng() * 2 - 1) * SAQUE.LIMITE_AIM * 0.8;
        this.ball.z = SAQUE.ALTURA_GOLPEO_DEFECTO;
        this.executeServe(
          server,
          serveType,
          quality,
          valorRepresentativoTiming(quality),
        );
      }
    }
  }

  executeServe(
    server: ActorState,
    shotType: ShotType,
    quality: TimingQuality,
    valorNormalizado?: number,
    opcionesFase?: OpcionesSaqueFase,
  ): void {
    this.phase = 'rally';
    this.timingHud.visible = false;
    this.serveTossActive = false;
    this.serveTossTime = 0;
    this.registrarTiming(quality, valorNormalizado);

    const esSegundoSaque = this.ball.isSecondServe;
    const calidadFiable =
      quality === 'perfecto' || quality === 'temprano' || quality === 'tarde';
    const alturaGolpeo =
      this.ball.z >= SAQUE.ALTURA_MINIMA_GOLPEO
        ? Math.min(
            SAQUE.ALTURA_APEX + SAQUE.MARGEN_ALTURA_MAX,
            calidadFiable
              ? Math.max(this.ball.z, SAQUE.ALTURA_GOLPEO_DEFECTO)
              : this.ball.z,
          )
        : SAQUE.ALTURA_GOLPEO_DEFECTO;

    this.ball.inPlay = true;
    this.ball.serveActive = true;
    this.ball.lastTeam = server.team;
    this.ball.lastActorId = server.id;
    this.ball.shotType = shotType;
    this.ball.totalBounces = 0;
    this.ball.bouncesOnSide = [0, 0];
    this.ball.netTouched = false;
    this.ball.firstBouncePos = null;
    this.ball.age = 0;

    if (!esSegundoSaque && server.team === 0) {
      this.stats.firstServesTotal += 1;
    }

    const sideSign = server.team === 0 ? -1 : 1;
    const isDeuce = this.score.serveBox === 'deuce';
    const centroCuadro = COURT.SINGLES_HALF_X * 0.49;
    const boxCenterX =
      server.team === 0
        ? isDeuce
          ? -centroCuadro
          : centroCuadro
        : isDeuce
          ? centroCuadro
          : -centroCuadro;

    const preFactor = getPrecisionFactor(server);
    const configSaque = esSegundoSaque ? SAQUE.SEGUNDO_SAQUE : SAQUE.PRIMER_SAQUE;
    const qualitySpeed = SAQUE.MULT_VELOCIDAD_CALIDAD[quality];

    const halfX = COURT.SINGLES_HALF_X;
    const boxMinX =
      server.team === 0 ? (isDeuce ? -halfX : 0) : isDeuce ? 0 : halfX;
    const boxMaxX =
      server.team === 0 ? (isDeuce ? 0 : halfX) : isDeuce ? -halfX : 0;
    const direccionRelativa = Math.abs(this.serveAimOffset) / SAQUE.LIMITE_AIM;
    const extremoDireccion = clamp((direccionRelativa - 0.72) / 0.28, 0, 1);
    const presionDireccion =
      extremoDireccion * clamp((0.55 - preFactor) / 0.23, 0, 1);

    // Diferencia real 1º vs 2º saque: velocidad, dispersión y margen al servicio
    const presionSaque =
      this.isBreakPoint() && server.team === this.score.serverTeam
        ? 0.1 + 0.15 * (1 - this.momentum[server.team] / 100)
        : 0;
    const confianzaSaque = this.confianzaGolpe[server.team][shotType] ?? 0.5;
    const riskSpread =
      (SAQUE.DISPERSION_CALIDAD[quality] * configSaque.DISPERSION + presionSaque) /
      Math.max(0.55, preFactor * (0.9 + 0.2 * confianzaSaque));
    const spreadEfectivo =
      riskSpread * balanceDebug.dispersionGolpe * (1 + presionDireccion * 0.8);
    const minBoxX = Math.min(boxMinX, boxMaxX);
    const maxBoxX = Math.max(boxMinX, boxMaxX);
    let aimX: number;
    let aimY: number;
    if (opcionesFase) {
      // Saque del sistema por fases: objetivo exacto de la Fase 1, siempre dentro del cuadro.
      aimX = clamp(opcionesFase.objetivoX, minBoxX + 0.2, maxBoxX - 0.2);
      aimY = sideSign * clamp(Math.abs(opcionesFase.objetivoY), 1.6, COURT.SERVICE_Y - 0.35);
    } else {
      aimX = clamp(
        boxCenterX + this.serveAimOffset + (this.rng() * 2 - 1) * spreadEfectivo,
        boxMinX + 0.12,
        boxMaxX - 0.12,
      );
      aimY = sideSign * (COURT.SERVICE_Y - configSaque.MARGEN_SERVICIO);

      // Riesgo realista de falta: muy pronto/tarde o forzar dirección extrema sin precisión
      const riesgoFalta =
        (SAQUE.RIESGO_FALTA[quality] * configSaque.RIESGO_FALTA_MULT) /
          Math.max(0.6, preFactor) +
        presionDireccion * (quality === 'perfecto' ? 0.12 : 0.2) +
        presionSaque * 0.55;
      if (riesgoFalta > 0 && this.rng() < riesgoFalta) {
        const forzarAncha = presionDireccion > 0.25 && this.rng() < 0.65;
        if (!forzarAncha && (presionDireccion > 0.25 || this.rng() < 0.55)) {
          aimY =
            sideSign *
            (COURT.SERVICE_Y + SAQUE.FALTA_LARGA_MIN + this.rng() * SAQUE.FALTA_LARGA_RANGO);
        } else {
          const lado = Math.sign(boxCenterX) || 1;
          aimX =
            lado *
            (COURT.SINGLES_HALF_X + SAQUE.FALTA_ANCHA_MIN + this.rng() * SAQUE.FALTA_ANCHA_RANGO);
        }
      }
    }

    const saqBonus =
      SAQUE.BONUS_BASE + clamp(server.stats.saq, 0.3, 1.2) * SAQUE.BONUS_SAQ;
    const perfilSaque = SHOT_PROFILES[shotType];
    const receptorSaque: 0 | 1 = server.team === 0 ? 1 : 0;
    const factorEnergiaSaque = getEnergyFactor(server.stamina);
    const factorPotenciaFase = opcionesFase
      ? 0.82 + 0.26 * clamp(opcionesFase.potencia, 0, 1)
      : 1;
    const speedScale =
      saqBonus *
      configSaque.VELOCIDAD *
      qualitySpeed *
      factorPotenciaFase *
      this.getFactorVelocidadClutch(receptorSaque) *
      (shotType === 'flat'
        ? FISICA_BOLA.ESCALA_VELOCIDAD_SAQUE_PLANO
        : FISICA_BOLA.ESCALA_VELOCIDAD_SAQUE_EFECTO);
    const spinX =
      shotType === 'slice'
        ? perfilSaque.spinX * (isDeuce ? 1 : -1)
        : perfilSaque.spinX;

    const startX = server.x + (server.team === 0 ? 0.25 : -0.25);
    const margenRed =
      Math.max(perfilSaque.arcClear, SAQUE.MARGEN_RED_MIN) +
      (calidadFiable ? SAQUE.MARGEN_RED_CERCA : 0);
    const solved = solveBallisticShot({
      startX,
      startY: server.y,
      startZ: alturaGolpeo,
      targetX: aimX,
      targetY: aimY,
      shotType,
      spinX,
      spinY: perfilSaque.spinY,
      speedScale,
      margenRed,
    });

    this.ball.x = startX;
    this.ball.y = server.y;
    this.ball.z = alturaGolpeo;
    this.ball.vx = solved.vx * factorEnergiaSaque;
    this.ball.vy = solved.vy * factorEnergiaSaque;
    this.ball.vz = solved.vz * factorEnergiaSaque;
    this.ball.spinX = spinX;
    this.ball.spinY = perfilSaque.spinY;
    this.ball.lastSpeedKmh = Math.min(
      FISICA_BOLA.VELOCIDAD_KMH_MAX,
      Math.round(solved.speedKmh * FISICA_BOLA.ESCALA_VELOCIDAD_SAQUE * factorEnergiaSaque),
    );

    if (server.team === 0 && this.ball.lastSpeedKmh > this.stats.maxSpeedKmh) {
      this.stats.maxSpeedKmh = this.ball.lastSpeedKmh;
    }

    const costeSaque = esSegundoSaque
      ? ESTAMINA.COSTE_SAQUE_SEGUNDO
      : ESTAMINA.COSTE_SAQUE_PRIMER;
    const extraAgresivo =
      !esSegundoSaque && shotType === 'flat' ? ESTAMINA.COSTE_SAQUE_AGRESIVO_EXTRA : 0;
    server.stamina = Math.max(
      0,
      server.stamina - (costeSaque + extraAgresivo) / getFitnessFactor(server.stats.res),
    );

    server.swingTimer = 0.32;
    server.swingType = shotType;
    server.swingQuality = quality;
    server.hitCooldown = 0.28;
    const esPerfecto = quality === 'perfecto';
    server.con = Math.min(100, server.con + (esPerfecto ? 12 : 4));
    // Feedback táctil del saque: golpe seco y contundente.
    this.hitstopTimer = esPerfecto ? 0.05 : 0.018;
    this.cameraShake = esPerfecto ? 0.42 : 0.16;
    this.flashTimer = esPerfecto ? 0.1 : 0.035;

    if (server.serveVolleyArmed) {
      server.vy = sideSign * 6.8;
    }

    // Split-step for receivers
    for (const actor of this.actors) {
      if (actor.team !== server.team) {
        actor.splitStepTimer = 0.28;
      }
    }

    if (esPerfecto) {
      if (server.team === 0) this.stats.perfectHits += 1;
      this.hitstopTimer = 0.036;
      this.cameraShake = 0.28;
      this.flashTimer = 0.12;
    }

    this.emit({
      type: 'hit',
      shot: shotType,
      quality,
      power: qualitySpeed,
      x: this.ball.x,
      y: this.ball.y,
      z: this.ball.z,
      hitstopMs: esPerfecto ? 36 : 0,
      shake: esPerfecto ? 0.28 : 0.08,
      flash: esPerfecto,
    });
  }

  private stepRally(dt: number, input: GameInputState, inputRemoto?: GameInputState): void {
    // 1. Update actors (human or AI)
    for (const actor of this.actors) {
      if (actor.controller === 'human') {
        const control = actor.team === 0 ? input : inputRemoto;
        if (control) this.updateHumanActor(actor, dt, control);
      } else {
        this.updateAIActor(actor, dt);
      }
    }

    // 2. Step ball physics
    const res = stepBallPhysics(this.ball, dt, this.config.surface, this.config.mode);

    // Record electric trail
    this.ball.trail.push({
      x: this.ball.x,
      y: this.ball.y,
      z: this.ball.z,
      special: this.ball.shotType === 'special' || this.ball.lastSpeedKmh >= 175,
    });
    if (this.ball.trail.length > 22) this.ball.trail.shift();

    // Handle net event
    if (res.netEvent?.hit) {
      this.netRipple = {
        active: true,
        x: res.netEvent.x,
        intensity: res.netEvent.clippedTop ? 0.65 : 1.0,
        age: 0,
      };
      this.emit({ type: 'net', x: res.netEvent.x, y: 0, z: res.netEvent.z });

      if (!res.netEvent.clippedTop) {
        if (this.ball.serveActive && this.ball.totalBounces === 0) {
          this.handleServeFault(true);
        } else {
          const winner: 0 | 1 = this.ball.lastTeam === 0 ? 1 : 0;
          if (this.ball.lastTeam === 0) this.stats.unforcedErrors += 1;
          this.endPoint(winner, 'RED', 'Bola a la red', false);
        }
        return;
      }
    }

    // Handle bounces
    for (const b of res.bounces) {
      this.emit({
        type: 'bounce',
        x: b.x,
        y: b.y,
        speed: b.speed,
        color: SURFACES[this.config.surface].dustHex,
      });

      if (SURFACES[this.config.surface].hasFootprints) {
        this.marks.push({
          x: b.x,
          y: b.y,
          age: 0,
          surface: this.config.surface,
          kind: 'bounce',
          angle: Math.atan2(this.ball.vx, this.ball.vy),
        });
        if (this.marks.length > 48) this.marks.shift();
      }

      // Serve first bounce checks
      if (this.ball.serveActive && this.ball.totalBounces === 1) {
        if (this.ball.netTouched && b.inBounds) {
          this.emit({ type: 'call', label: 'LET', sub: 'Repite saque' });
          this.ball.inPlay = false;
          this.phase = 'point_over';
          this.phaseTimer = 0.7;
          return;
        }
        if (!b.inBounds) {
          this.lastCall = {
            type: 'FAULT',
            label: 'FALTA',
            sub: `${b.distCm.toFixed(1)} cm fuera`,
            distCm: b.distCm,
            pos: { x: b.x, y: b.y },
            challengeable: b.distCm <= 18,
            challengedBy: null,
          };
          this.handleServeFault(false);
          return;
        }
        // Serve landed in!
        if (!this.ball.isSecondServe && this.ball.lastTeam === 0) {
          this.stats.firstServesIn += 1;
        }
        this.ball.serveActive = false;
      } else if (this.ball.totalBounces === 1) {
        // Did it land on opponent side?
        if (this.ball.lastTeam !== null && b.side === this.ball.lastTeam) {
          const winner: 0 | 1 = this.ball.lastTeam === 0 ? 1 : 0;
          if (this.ball.lastTeam === 0) this.stats.unforcedErrors += 1;
          this.endPoint(winner, 'FUERA', 'No cruzó la red', false);
          return;
        }
        if (!b.inBounds) {
          const winner: 0 | 1 = this.ball.lastTeam === 0 ? 1 : 0;
          if (this.ball.lastTeam === 0) this.stats.unforcedErrors += 1;
          this.lastCall = {
            type: 'OUT',
            label: 'FUERA',
            sub: `${b.distCm.toFixed(1)} cm fuera`,
            distCm: b.distCm,
            pos: { x: b.x, y: b.y },
            challengeable: b.distCm <= 18,
            challengedBy: null,
          };
          this.endPoint(winner, 'FUERA', `${b.distCm.toFixed(1)} cm`, this.lastCall.challengeable);
          return;
        }
      } else if (this.ball.totalBounces >= 2) {
        // Double bounce! Point won by last hitter
        const winner: 0 | 1 = this.ball.lastTeam ?? 0;
        const wasAce = this.rallyHits === 0;
        if (wasAce) {
          if (winner === 0) this.stats.aces += 1;
          else this.stats.rivalAces += 1;
          this.endPoint(winner, 'ACE', `${this.ball.lastSpeedKmh} km/h`, false);
        } else {
          if (winner === 0) this.stats.winners += 1;
          else this.stats.rivalWinners += 1;
          this.endPoint(winner, 'WINNER', `${this.ball.lastSpeedKmh} km/h`, false);
        }
        return;
      }
    }

    // Out of arena safety boundary
    if (
      Math.abs(this.ball.x) > COURT.DOUBLES_HALF_X + 7 ||
      Math.abs(this.ball.y) > COURT.HALF_Y + 9
    ) {
      if (this.ball.totalBounces === 0) {
        const winner: 0 | 1 = this.ball.lastTeam === 0 ? 1 : 0;
        if (this.ball.serveActive) {
          this.handleServeFault(false);
        } else {
          if (this.ball.lastTeam === 0) this.stats.unforcedErrors += 1;
          this.endPoint(winner, 'FUERA', 'Larga fuera de pista', false);
        }
      } else {
        const winner: 0 | 1 = this.ball.lastTeam ?? 0;
        const wasAce = this.rallyHits === 0;
        if (wasAce) {
          if (winner === 0) this.stats.aces += 1;
          else this.stats.rivalAces += 1;
          this.endPoint(winner, 'ACE', `${this.ball.lastSpeedKmh} km/h`, false);
        } else {
          if (winner === 0) this.stats.winners += 1;
          else this.stats.rivalWinners += 1;
          this.endPoint(winner, 'WINNER', `${this.ball.lastSpeedKmh} km/h`, false);
        }
      }
    }
  }

  private updateHumanActor(actor: ActorState, dt: number, input: GameInputState): void {
    if (this.bufferGolpe) {
      if (this.bufferGolpe.actorId !== actor.id) {
        // El buffer pertenece a otro actor humano (p. ej. dobles con dos humanos).
      } else {
        this.bufferGolpe.ttl -= dt;
        if (this.bufferGolpe.ttl <= 0) this.bufferGolpe = null;
      }
    }
    const mob = getMobilityFactor(actor);
    const superficie = SURFACES[this.config.surface];
    const baseSpeed = 7.0 * mob * superficie.movementSpeed;
    // Movimiento unificado: si el jugador no manda ejes (ratón/táctil), corre solo hacia la bola.
    let moveX = input.moveX;
    let moveY = input.moveY;
    let sprintEfectivo = input.sprint;
    const manual = Math.abs(input.moveX) > 0.25 || Math.abs(input.moveY) > 0.25;
    if (!manual) {
      const objetivo = this.calcularObjetivoAutoRun(actor);
      if (objetivo) {
        const dx = objetivo.x - actor.x;
        const dy = objetivo.y - actor.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.2) {
          const intensidad = clamp(dist / 1.15, 0.22, 1);
          moveX = (dx / dist) * intensidad;
          moveY = (dy / dist) * intensidad;
          if (dist > 3.0 && actor.stamina > ESTAMINA.UMBRAL_SPRINT + 10) sprintEfectivo = true;
        }
      }
    }
    const sprintMult =
      sprintEfectivo && actor.stamina > ESTAMINA.UMBRAL_SPRINT
        ? ESTAMINA.MULTIPLICADOR_SPRINT
        : 1.0;

    if (actor.diveTimer > 0) {
      actor.x += actor.diveDirX * 10.9 * dt;
      actor.y += actor.diveDirY * 10.9 * dt;
    } else if (
      input.divePressed &&
      actor.stamina > ESTAMINA.UMBRAL_SPRINT &&
      actor.diveTimer <= 0
    ) {
      const dx = input.moveX || Math.sign(this.ball.x - actor.x);
      const dy = input.moveY || Math.sign(this.ball.y - actor.y);
      const len = Math.hypot(dx, dy) || 1;
      actor.diveDirX = dx / len;
      actor.diveDirY = dy / len;
      actor.diveTimer = 0.34;
      actor.stamina = Math.max(0, actor.stamina - ESTAMINA.COSTE_BUCEO);
      actor.offBalance = 0.85;
      if (this.canHumanHit(actor, 2.55)) {
        this.executeRallyShot(
          actor,
          'slice',
          0,
          -COURT.HALF_Y + 3.2,
          'temprano',
          0.2,
          valorRepresentativoTiming('temprano'),
        );
      }
    } else {
      // Contrapié: si el jugador invierte la marcha a toda velocidad, la inercia lo hace resbalar.
      const direccionX = Math.abs(moveX) > 0.25 ? Math.sign(moveX) : 0;
      const direccionPrevia = this.direccionPreviaHumano.get(actor.id) ?? 0;
      if (
        direccionX !== 0 &&
        direccionPrevia !== 0 &&
        direccionX !== direccionPrevia &&
        Math.hypot(actor.vx, actor.vy) > 4.6
      ) {
        actor.slideTimer = Math.max(actor.slideTimer, 0.24);
        actor.offBalance = clamp(actor.offBalance + 0.35, 0, 1);
        actor.vx *= 0.48;
        actor.vy *= 0.62;
        actor.stamina = Math.max(0, actor.stamina - 1.6);
        if (superficie.hasFootprints) {
          this.marks.push({
            x: actor.x,
            y: actor.y,
            age: 0,
            surface: this.config.surface,
            kind: 'slide',
            angle: Math.atan2(actor.vx, actor.vy),
          });
        }
      }
      this.direccionPreviaHumano.set(actor.id, direccionX);

      const speed = baseSpeed * sprintMult * (actor.charging ? 0.74 : 1.0);
      const targetVx = moveX * speed;
      const targetVy = moveY * speed;
      const accel = (actor.slideTimer > 0 ? 4.8 : 13.5) * superficie.movementGrip;
      actor.vx += (targetVx - actor.vx) * Math.min(1, accel * dt);
      actor.vy += (targetVy - actor.vy) * Math.min(1, accel * dt);
      actor.x += actor.vx * dt;
      actor.y += actor.vy * dt;

      // Clay slide detection
      if (
        SURFACES[this.config.surface].hasFootprints &&
        Math.hypot(actor.vx, actor.vy) > 6.2 &&
        moveX * actor.vx < 0
      ) {
        actor.slideTimer = 0.24;
        this.marks.push({
          x: actor.x,
          y: actor.y,
          age: 0,
          surface: this.config.surface,
          kind: 'slide',
          angle: Math.atan2(actor.vx, actor.vy),
        });
      }

      if (
        sprintEfectivo &&
        Math.hypot(actor.vx, actor.vy) > ESTAMINA.VELOCIDAD_MIN_SPRINT
      ) {
        actor.stamina = Math.max(
          0,
          actor.stamina - (ESTAMINA.DRENAJE_SPRINT / getFitnessFactor(actor.stats.res)) * dt,
        );
      }
      const moving = Math.hypot(actor.vx, actor.vy) / 9;
      // Conserva el desequilibrio extra de un resbalón/contrapié mientras siga en movimiento.
      actor.offBalance = Math.max(actor.offBalance, clamp(moving * 0.65, 0, 1));
    }

    // Clamp inside playable arena (cada equipo en su mitad de la pista)
    actor.x = clamp(actor.x, -COURT.DOUBLES_HALF_X - 3.2, COURT.DOUBLES_HALF_X + 3.2);
    const minY = actor.team === 0 ? 0.95 : -(COURT.HALF_Y + 4.8);
    const maxY = actor.team === 0 ? COURT.HALF_Y + 4.8 : -0.95;
    actor.y = clamp(actor.y, minY, maxY);

    // Special shot instant trigger
    if (
      input.specialPressed &&
      actor.con >= COURT.SPECIAL_COST &&
      this.canHumanHit(actor, 2.35)
    ) {
      actor.con = Math.max(0, actor.con - COURT.SPECIAL_COST);
      const aimX = clamp(input.moveX * 3.85, -COURT.SINGLES_HALF_X + 0.35, COURT.SINGLES_HALF_X - 0.35);
      const aimY = actor.team === 0 ? -COURT.HALF_Y + 2.2 : COURT.HALF_Y - 2.2;
      this.executeRallyShot(actor, 'special', aimX, aimY, 'perfecto', 1.0, 0);
      return;
    }

    // Mecánica de carga mantenida (control vs potencia)
    const chargingNow =
      input.flatHeld ||
      input.topspinHeld ||
      input.sliceHeld ||
      input.lobHeld ||
      Boolean(input.passingHeld);
    if (chargingNow && this.ball.lastTeam !== actor.team) {
      actor.charging = true;
      actor.charge = Math.min(1, actor.charge + dt * CARGA_GOLPE.VELOCIDAD_CARGA);
      actor.isPowerShot = actor.charge >= ESTAMINA.UMBRAL_CARGA_POTENTE;
      actor.chargeShotType =
        input.ratonGolpe && input.golpeRaton
          ? input.golpeRaton
          : input.passingHeld
            ? 'passing'
            : input.lobHeld
              ? input.downHeld
                ? 'drop'
                : 'lob'
              : input.sliceHeld
                ? 'slice'
                : input.topspinHeld
                  ? input.downHeld
                    ? 'slice'
                    : 'topspin'
                  : 'flat';

      // Cargar golpes potentes consume stamina
      if (actor.isPowerShot) {
        actor.stamina = Math.max(0, actor.stamina - ESTAMINA.DRENAJE_CARGA * dt);
      }
    }
    // Sin barra de timing en peloteo: la carga se muestra junto al jugador.
    this.timingHud.visible = false;

    const released =
      input.flatReleased ||
      input.topspinReleased ||
      input.sliceReleased ||
      input.lobReleased ||
      Boolean(input.passingReleased);
    const hitWindow = this.canHumanHit(actor, 2.35);
    const autoContact =
      chargingNow &&
      actor.charge > 0.18 &&
      (actor.team === 0 ? this.ball.y > 0 : this.ball.y < 0) &&
      Math.hypot(this.ball.x - actor.x, this.ball.y - actor.y) < 1.15;

    const resolverGolpe = (): { shot: ShotType; aimX: number; aimY: number } => {
      // El tipo de golpe se fija al cargar (chargeShotType), no al soltar: así
      // soltar S antes que K no convierte un cortado en liftado.
      const usarRaton = Boolean(
        input.ratonGolpe &&
          input.golpeRaton &&
          input.punteroX !== undefined &&
          input.punteroY !== undefined,
      );
      let shot: ShotType = input.ratonGolpe && input.golpeRaton ? input.golpeRaton : actor.chargeShotType;
      if (actor.charge <= 0 && !input.ratonGolpe) {
        if (input.passingReleased) shot = 'passing';
        else if (input.sliceReleased) shot = 'slice';
        else if (input.topspinReleased) shot = input.downHeld ? 'slice' : 'topspin';
        else if (input.lobReleased) shot = input.downHeld ? 'drop' : 'lob';
        else shot = 'flat';
      }
      if (
        shot === 'flat' &&
        this.ball.z > 2.05 &&
        Math.abs(actor.y) < COURT.HALF_Y * 0.56
      ) {
        shot = 'smash';
      }
      if (
        Math.abs(actor.y) < COURT.HALF_Y * 0.33 &&
        this.ball.totalBounces === 0 &&
        shot !== 'smash' &&
        shot !== 'lob' &&
        shot !== 'drop'
      ) {
        shot = 'volley';
      }
      const halfX = this.config.mode === 'doubles' ? COURT.DOUBLES_HALF_X : COURT.SINGLES_HALF_X;
      if (usarRaton) {
        // Puntería con ratón: el puntero sobre la pista fija el punto de destino.
        const px = clamp(input.punteroX ?? 0, -1, 1);
        const py = clamp(input.punteroY ?? 0, -1, 1);
        const mouseX = clamp(px * (halfX - 0.35), -halfX + 0.12, halfX - 0.12);
        const fraccionProfundidad = clamp(0.5 - py * 0.5, 0, 1);
        const profMax =
          shot === 'drop' ? 3.6 : shot === 'lob' ? COURT.HALF_Y - 1.2 : COURT.HALF_Y - 0.7;
        const profundidad = 2.4 + fraccionProfundidad * (profMax - 2.4);
        const mouseY = actor.team === 0 ? -profundidad : profundidad;
        return { shot, aimX: mouseX, aimY: mouseY };
      }
      const aimX = clamp(input.moveX * (halfX - 0.35), -halfX + 0.12, halfX - 0.12);
      const profundidad =
        shot === 'drop'
          ? 3.1
          : shot === 'lob'
            ? COURT.HALF_Y - 1.3
            : shot === 'volley'
              ? COURT.HALF_Y * 0.62
              : clamp(
                  COURT.HALF_Y -
                    2.0 +
                    (input.downHeld ? 1.9 : 0) +
                    actor.charge * CARGA_GOLPE.PROFUNDIDAD_EXTRA_MAX,
                  2.4,
                  COURT.HALF_Y - 0.35,
                );
      const aimY = actor.team === 0 ? -profundidad : profundidad;
      return { shot, aimX, aimY };
    };

    const evaluarCalidadGolpe = (
      chargeGolpe: number,
    ): { calidad: TimingQuality; valorNormalizado: number } => {
      if (chargeGolpe > 0.001) {
        const calidad: TimingQuality =
          chargeGolpe < CARGA_GOLPE.UMBRAL_CONTROL
            ? 'temprano'
            : chargeGolpe > CARGA_GOLPE.UMBRAL_SOBRECARGA
              ? 'tarde'
              : 'perfecto';
        return {
          calidad,
          valorNormalizado: clamp(chargeGolpe * 2 - 1, -1, 1),
        };
      }
      const dist = Math.hypot(this.ball.x - actor.x, this.ball.y - actor.y);
      const valor = valorTimingGolpe(dist);
      const evaluacion = evaluarTiming(
        valor,
        actor.stamina,
        TIMING_GOLPE.RADIO_PERFECTO,
        TIMING_GOLPE.RADIO_BUENO,
      );
      return {
        calidad: evaluacion.calidad,
        valorNormalizado: evaluacion.valorNormalizado,
      };
    };

    const ejecutarGolpe = (shot: ShotType, aimX: number, aimY: number, charge: number): void => {
      const evaluacion = evaluarCalidadGolpe(charge);
      this.executeRallyShot(
        actor,
        shot,
        aimX,
        aimY,
        evaluacion.calidad,
        charge,
        evaluacion.valorNormalizado,
        charge > 0.001,
      );
      actor.charging = false;
      actor.charge = 0;
      actor.isPowerShot = false;
      this.bufferGolpe = null;
      this.timingHud.visible = false;
    };

    // Golpe en buffer: si soltaste justo antes de entrar en alcance, se ejecuta al llegar.
    if (
      this.bufferGolpe &&
      this.bufferGolpe.actorId === actor.id &&
      hitWindow &&
      !released &&
      !autoContact
    ) {
      const guardado = this.bufferGolpe;
      ejecutarGolpe(guardado.shot, guardado.aimX, guardado.aimY, guardado.charge);
    } else if ((released || autoContact) && hitWindow) {
      const { shot, aimX, aimY } = resolverGolpe();
      ejecutarGolpe(shot, aimX, aimY, actor.charge);
    } else if (released) {
      // Ventana de buffer de 0.26 s para que un golpe ligeramente adelantado no se pierda.
      const { shot, aimX, aimY } = resolverGolpe();
      this.bufferGolpe = {
        actorId: actor.id,
        shot,
        aimX,
        aimY,
        charge: actor.charge,
        ttl: 0.26,
      };
      actor.charging = false;
      actor.charge = 0;
      actor.isPowerShot = false;
      this.timingHud.visible = false;
    }
  }

  private canHumanHit(actor: ActorState, reach: number): boolean {
    if (actor.hitCooldown > 0 || !this.ball.inPlay) return false;
    if (this.ball.lastTeam === actor.team) return false;
    // La bola debe estar en la mitad de la pista del jugador (team 0: y > 0; team 1: y < 0)
    const lado = actor.team === 0 ? 1 : -1;
    if (this.ball.y * lado < 0.15) return false;
    if (this.ball.z > 3.25) return false;
    return Math.hypot(this.ball.x - actor.x, this.ball.y - actor.y) <= reach;
  }

  /** Construye el scout histórico de patrones del equipo rival (solo golpes ya ejecutados). */
  private construirScouting(equipoRival: 0 | 1): ScoutingJugador {
    const conteoDir: Record<string, number> = { '-1': 0, '0': 0, '1': 0 };
    const conteoTipo = new Map<ShotType, number>();
    let muestras = 0;
    for (let i = this.registroDireccion.length - 1; i >= 0 && muestras < 14; i -= 1) {
      const entrada = this.registroDireccion[i];
      if (!entrada || entrada.equipo !== equipoRival) continue;
      conteoDir[String(entrada.x)] = (conteoDir[String(entrada.x)] ?? 0) + 1;
      muestras += 1;
    }
    for (let i = this.registroTipo.length - 1; i >= 0; i -= 1) {
      const entrada = this.registroTipo[i];
      if (!entrada || entrada.equipo !== equipoRival) continue;
      conteoTipo.set(entrada.tipo, (conteoTipo.get(entrada.tipo) ?? 0) + 1);
    }
    let tipoPreferido: ShotType | null = null;
    let maxTipo = 0;
    for (const [tipo, veces] of conteoTipo) {
      if (veces > maxTipo) {
        maxTipo = veces;
        tipoPreferido = tipo;
      }
    }
    const izquierda = conteoDir['-1'] ?? 0;
    const derecha = conteoDir['1'] ?? 0;
    let direccionPreferida: -1 | 0 | 1 = 0;
    if (derecha >= 3 && derecha > izquierda * 1.35) direccionPreferida = 1;
    else if (izquierda >= 3 && izquierda > derecha * 1.35) direccionPreferida = -1;
    return {
      direccionPreferida,
      tipoPreferido: maxTipo >= 3 ? tipoPreferido : null,
      muestras,
    };
  }

  private updateAIActor(actor: ActorState, dt: number): void {
    const teammates = this.actors.filter((a) => a.team === actor.team);
    const opponents = this.actors.filter((a) => a.team !== actor.team);
    const equipoRival: 0 | 1 = actor.team === 0 ? 1 : 0;
    const hayHumanoRival = opponents.some((o) => o.controller === 'human');

    const decision = decideAIAction({
      actor,
      teammates,
      opponents,
      ball: this.ball,
      surface: this.config.surface,
      mode: this.config.mode,
      rng: this.rng,
      scouting: hayHumanoRival ? this.construirScouting(equipoRival) : undefined,
    });

    const mob = getMobilityFactor(actor);
    const maxSpeed =
      6.8 * mob * (decision.sprint ? 1.24 : 1.0) * SURFACES[this.config.surface].movementSpeed;
    const dx = decision.targetX - actor.x;
    const dy = decision.targetY - actor.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 0.12) {
      const targetVx = (dx / dist) * Math.min(maxSpeed, dist * 5.2);
      const targetVy = (dy / dist) * Math.min(maxSpeed, dist * 5.2);
      actor.vx += (targetVx - actor.vx) * Math.min(1, 10.5 * dt);
      actor.vy += (targetVy - actor.vy) * Math.min(1, 10.5 * dt);
      actor.x += actor.vx * dt;
      actor.y += actor.vy * dt;
      if (decision.sprint) {
        actor.stamina = Math.max(
          0,
          actor.stamina - (ESTAMINA.DRENAJE_SPRINT_IA / getFitnessFactor(actor.stats.res)) * dt,
        );
      }
      actor.offBalance = clamp(Math.hypot(actor.vx, actor.vy) / 10, 0, 0.85);
    } else {
      actor.vx *= 0.8;
      actor.vy *= 0.8;
      actor.offBalance = Math.max(0, actor.offBalance - dt * 2.5);
    }

    if (decision.shouldSwing && this.ball.lastTeam !== actor.team && this.ball.inPlay) {
      if (decision.shotType === 'special' && actor.con >= COURT.SPECIAL_COST) {
        actor.con = Math.max(0, actor.con - COURT.SPECIAL_COST);
      }
      const quality = this.elegirCalidadTimingIA(actor);
      this.executeRallyShot(
        actor,
        decision.shotType,
        decision.aimX,
        decision.aimY,
        quality,
        actor.difficulty === 'leyenda' ? 0.72 : 0.45,
        valorRepresentativoTiming(quality),
      );
    }
  }

  /** Distribución de timing de la IA según dificultad (más humana y falible). */
  private elegirCalidadTimingIA(actor: ActorState): TimingQuality {
    const r = this.rng();
    if (actor.difficulty === 'leyenda') {
      if (r < 0.24) return 'perfecto';
      if (r < 0.62) return 'temprano';
      if (r < 0.84) return 'tarde';
      return r < 0.94 ? 'muy_temprano' : 'muy_tarde';
    }
    if (actor.difficulty === 'pro') {
      if (r < 0.12) return 'perfecto';
      if (r < 0.48) return 'temprano';
      if (r < 0.78) return 'tarde';
      return r < 0.91 ? 'muy_temprano' : 'muy_tarde';
    }
    if (r < 0.05) return 'perfecto';
    if (r < 0.36) return 'temprano';
    if (r < 0.66) return 'tarde';
    return r < 0.85 ? 'muy_temprano' : 'muy_tarde';
  }

  private registrarTiming(calidad: TimingQuality, valorNormalizado?: number): void {
    this.ultimoTiming = {
      calidad,
      valorNormalizado: valorNormalizado ?? valorRepresentativoTiming(calidad),
      timestamp: this.elapsedSec,
    };
  }

  private executeRallyShot(
    actor: ActorState,
    shotType: ShotType,
    aimX: number,
    aimY: number,
    quality: TimingQuality,
    charge: number,
    valorNormalizado?: number,
    porPotencia = false,
    opcionesFase?: { sinRiesgo?: boolean; sinSobrecarga?: boolean; sinDesviacion?: boolean },
  ): void {
    this.registrarTiming(quality, valorNormalizado);
    const golpeRival = this.ball.shotType;
    const contra = multiplicadorContra(shotType, golpeRival);
    const confianza = this.confianzaGolpe[actor.team][shotType] ?? 0.5;
    const momentumEquipo = this.momentum[actor.team];
    const presion =
      this.isBreakPoint() && actor.team === this.score.serverTeam
        ? 0.08 + 0.14 * (1 - momentumEquipo / 100)
        : 0;
    const preFactor = getPrecisionFactor(actor);
    const factorEnergia = getEnergyFactor(actor.stamina);
    const receptorGolpe: 0 | 1 = actor.team === 0 ? 1 : 0;
    const qualityMult = porPotencia ? 1 : TIMING_GOLPE.VELOCIDAD[quality];
    const potBonus = 0.84 + clamp(actor.stats.pot, 0.3, 1.2) * 0.32;
    const chargeBoost = porPotencia
      ? CARGA_GOLPE.VELOCIDAD_MIN + charge * CARGA_GOLPE.VELOCIDAD_EXTRA_MAX
      : 1 + charge * FISICA_BOLA.IMPULSO_VELOCIDAD_CARGA;
    const sobrecarga =
      porPotencia && !opcionesFase?.sinSobrecarga
        ? clamp(
            (charge - CARGA_GOLPE.UMBRAL_SOBRECARGA) /
              (1 - CARGA_GOLPE.UMBRAL_SOBRECARGA),
            0,
            1,
          )
        : 0;

    // Con carga directa la potencia manda; sin carga se conserva el ajuste por timing.
    const aimXAjustado = aimX * (porPotencia ? 1 : TIMING_GOLPE.ANGULO[quality]);
    const aimYAjustado = aimY * (porPotencia ? 1 : TIMING_GOLPE.PROFUNDIDAD[quality]);

    // Dispersión por postura, fatiga, timing/potencia y sobrecarga.
    const dispersionBase = porPotencia
      ? CARGA_GOLPE.DISPERSION_BASE +
        charge * CARGA_GOLPE.DISPERSION_EXTRA +
        sobrecarga * CARGA_GOLPE.DISPERSION_SOBRECARGA
      : TIMING_GOLPE.DISPERSION[quality] +
        (actor.isPowerShot ? TIMING_GOLPE.DISPERSION_POTENCIA_EXTRA : 0);
    const spread =
      ((dispersionBase + presion) * balanceDebug.dispersionGolpe) /
      Math.max(0.5, preFactor * contra * (0.86 + 0.28 * confianza));
    const desviacion = opcionesFase?.sinDesviacion ? 0 : 1;
    let finalX = aimXAjustado + (this.rng() * 2 - 1) * spread * 0.55 * desviacion;
    let finalY = aimYAjustado + (this.rng() * 2 - 1) * spread * 0.42 * desviacion;

    // Riesgo realista de error: timing extremo o sobrecarga extrema de potencia.
    const riesgoBase = porPotencia ? 0 : TIMING_GOLPE.RIESGO_ERROR_NO_FORZADO[quality];
    const riesgoSobrecarga =
      sobrecarga > 0
        ? (sobrecarga * CARGA_GOLPE.RIESGO_SOBRECARGA) / Math.max(0.55, preFactor)
        : 0;
    const riesgo =
      opcionesFase?.sinRiesgo
        ? 0
        : ((riesgoBase > 0 ? riesgoBase / Math.max(0.55, preFactor * contra) : 0) +
            riesgoSobrecarga) *
          (1.25 - 0.5 * confianza) *
          (1 + presion * 1.5);
    if (riesgo > 0 && this.rng() < riesgo) {
      const ladoFondo = actor.team === 0 ? -1 : 1;
      if (this.rng() < 0.55) {
        finalY =
          ladoFondo *
          (COURT.HALF_Y +
            TIMING_GOLPE.ERROR_LARGO_MIN +
            this.rng() * TIMING_GOLPE.ERROR_LARGO_RANGO);
      } else {
        const halfX =
          this.config.mode === 'doubles' ? COURT.DOUBLES_HALF_X : COURT.SINGLES_HALF_X;
        const direccion = this.rng() < 0.5 ? -1 : 1;
        finalX =
          direccion *
          (halfX + TIMING_GOLPE.ERROR_ANCHO_MIN + this.rng() * TIMING_GOLPE.ERROR_ANCHO_RANGO);
      }
    }

    // El atributo Efecto (pre) y la energía real modulan topspin, slice y curva.
    const factorSpin =
      (1 + charge * FISICA_BOLA.INCREMENTO_SPIN_CARGA) *
      (0.72 + 0.42 * clamp(actor.stats.pre, 0.2, 1.25)) *
      factorEnergia;
    const perfil = SHOT_PROFILES[shotType];
    const spinX = perfil.spinX * (this.ball.x >= 0 ? -1 : 1) * factorSpin;
    const spinY = perfil.spinY * factorSpin;

    const solved = solveBallisticShot({
      startX: this.ball.x,
      startY: this.ball.y,
      startZ: Math.max(0.55, Math.min(2.7, this.ball.z)),
      targetX: finalX,
      targetY: finalY,
      shotType,
      spinX,
      spinY,
      speedScale:
        potBonus *
        qualityMult *
        chargeBoost *
        (0.94 + 0.08 * contra) *
        this.getFactorVelocidadClutch(receptorGolpe),
    });

    // La energía real multiplica directamente la velocidad final (amarillo 75%, rojo 50%).
    this.ball.vx = solved.vx * factorEnergia;
    this.ball.vy = solved.vy * factorEnergia;
    this.ball.vz = solved.vz * factorEnergia;
    this.ball.spinX = spinX;
    this.ball.spinY = spinY;
    this.ball.shotType = shotType;
    this.ball.lastTeam = actor.team;
    this.ball.lastActorId = actor.id;
    this.ball.serveActive = false;
    this.ball.totalBounces = 0;
    this.ball.bouncesOnSide = [0, 0];
    this.ball.netTouched = false;
    this.ball.firstBouncePos = null;
    this.ball.lastSpeedKmh = solved.speedKmh * factorEnergia;
    this.ball.age = 0;

    // Confianza por golpe + momentum + scout de patrones (solo lo ya golpeado).
    const esPerfectoGolpe = quality === 'perfecto';
    const deltaConfianza = esPerfectoGolpe
      ? 0.06
      : quality === 'temprano' || quality === 'tarde'
        ? 0.02
        : -0.035;
    this.confianzaGolpe[actor.team][shotType] = clamp(confianza + deltaConfianza, 0.15, 1);
    this.momentum[actor.team] = clamp(
      momentumEquipo + (esPerfectoGolpe ? 2.5 : shotType === 'passing' ? 1.5 : 0.4),
      0,
      100,
    );
    const direccionGolpe: -1 | 0 | 1 =
      Math.abs(finalX) < 1.1 ? 0 : finalX > 0 ? 1 : -1;
    this.registroDireccion.push({ equipo: actor.team, x: direccionGolpe });
    this.registroTipo.push({ equipo: actor.team, tipo: shotType });
    if (this.registroDireccion.length > 24) this.registroDireccion.shift();
    if (this.registroTipo.length > 24) this.registroTipo.shift();

    // Contrapié: si el golpe va al lado contrario de la carrera del rival, este resbala.
    for (const rival of this.actors) {
      if (rival.team === actor.team) continue;
      const ladoRival = rival.team === 0 ? 1 : -1;
      const dx = finalX - rival.x;
      if (
        Math.abs(rival.vx) > 3.0 &&
        rival.y * ladoRival > 0 &&
        Math.abs(dx) > 1.4 &&
        Math.sign(dx) === -Math.sign(rival.vx)
      ) {
        rival.offBalance = clamp(rival.offBalance + 0.38, 0, 1);
        rival.slideTimer = Math.max(rival.slideTimer, 0.18);
      }
    }

    actor.swingTimer = 0.28;
    actor.swingType = shotType;
    actor.swingQuality = quality;
    actor.hitCooldown = 0.34;

    // Coste de stamina: golpe base + carga + llegada forzada
    const distanciaGolpeo = Math.hypot(this.ball.x - actor.x, this.ball.y - actor.y);
    const costeAlcance =
      distanciaGolpeo >= ESTAMINA.UMBRAL_ALCANCE_FORZADO ? ESTAMINA.COSTE_ALCANCE_FORZADO : 0;
    const costeGolpe =
      (perfil.staminaCost * (1 + charge * ESTAMINA.COSTE_EXTRA_CARGA_GOLPE) + costeAlcance) /
      getFitnessFactor(actor.stats.res);
    actor.stamina = Math.max(0, actor.stamina - costeGolpe);

    const esPerfecto = quality === 'perfecto';
    actor.con = Math.min(100, actor.con + (esPerfecto ? 12 : shotType === 'special' ? 0 : 6));

    this.rallyHits += 1;
    if (this.rallyHits > this.stats.longestRally) {
      this.stats.longestRally = this.rallyHits;
    }
    if (actor.team === 0) {
      if (esPerfecto) this.stats.perfectHits += 1;
      if (shotType === 'smash') this.stats.smashes += 1;
      if (shotType === 'drop') this.stats.drops += 1;
      if (shotType === 'volley') this.stats.volleys += 1;
      if (shotType === 'topspin') this.stats.topspins = (this.stats.topspins ?? 0) + 1;
      if (shotType === 'lob') this.stats.lobs = (this.stats.lobs ?? 0) + 1;
      if (solved.speedKmh > this.stats.maxSpeedKmh) {
        this.stats.maxSpeedKmh = solved.speedKmh;
      }
    }

    const isCinematic = esPerfecto || shotType === 'smash' || shotType === 'special';
    if (shotType === 'special') {
      this.hitstopTimer = 0.085;
      this.cameraShake = 0.78;
      this.flashTimer = 0.18;
    } else if (shotType === 'smash') {
      this.hitstopTimer = 0.07;
      this.cameraShake = 0.62;
      this.flashTimer = 0.14;
    } else if (esPerfecto) {
      this.hitstopTimer = 0.058;
      this.cameraShake = 0.46;
      this.flashTimer = 0.12;
    } else if (quality === 'temprano' || quality === 'tarde') {
      this.hitstopTimer = 0.026;
      this.cameraShake = 0.2;
      this.flashTimer = 0.05;
    } else {
      this.hitstopTimer = 0.012;
      this.cameraShake = 0.1;
      this.flashTimer = 0.02;
    }

    // Trigger opponent split-step
    for (const other of this.actors) {
      if (other.team !== actor.team) {
        other.splitStepTimer = 0.24;
      }
    }

    this.emit({
      type: 'hit',
      shot: shotType,
      quality,
      power: qualityMult * chargeBoost,
      x: this.ball.x,
      y: this.ball.y,
      z: this.ball.z,
      hitstopMs: Math.round(this.hitstopTimer * 1000),
      shake: this.cameraShake,
      flash: isCinematic,
    });
  }

  /**
   * Golpe resuelto por el sistema de fases (Retro Slam, Fase 1 + Fase 2).
   * Con acierto usa la potencia y dirección exactas elegidas; con fallo sale un
   * golpe débil y desviado para reanudar el partido sin bloquearlo.
   */
  ejecutarGolpeFases(opciones: OpcionesGolpeFase): boolean {
    const actor = this.getHumanActor();
    if (!actor || this.phase !== 'rally' || !this.ball.inPlay) return false;
    const fallo = Boolean(opciones.fallo);
    const potencia = clamp(opciones.potencia, 0, 1);
    const calidad: TimingQuality = opciones.calidad ?? (fallo ? 'muy_tarde' : 'perfecto');
    actor.charge = fallo ? clamp(potencia * 0.35, 0, 1) : potencia;
    actor.charging = false;
    actor.isPowerShot = false;
    actor.chargeShotType = opciones.shotType;
    this.executeRallyShot(
      actor,
      opciones.shotType,
      opciones.aimX,
      opciones.aimY,
      calidad,
      actor.charge,
      fallo ? undefined : 0,
      !fallo,
      fallo
        ? undefined
        : { sinRiesgo: true, sinSobrecarga: true, sinDesviacion: true },
    );
    actor.charge = 0;
    actor.charging = false;
    actor.isPowerShot = false;
    this.bufferGolpe = null;
    this.timingHud.visible = false;
    this.phase = 'rally';
    return true;
  }

  private handleServeFault(isNet: boolean): void {
    this.score.serveFaults += 1;
    this.ball.inPlay = false;

    if (this.score.serveFaults >= 2) {
      const winner: 0 | 1 = this.score.serverTeam === 0 ? 1 : 0;
      if (this.score.serverTeam === 0) this.stats.doubleFaults += 1;
      this.score.serveFaults = 0;
      this.endPoint(winner, 'DOBLE FALTA', isNet ? 'Dos faltas en red' : 'Dos saques fuera', false);
      return;
    }

    this.phase = 'point_over';
    this.phaseTimer = 0.7;
    this.emit({
      type: 'call',
      label: 'FALTA',
      sub: isNet ? 'Red · 2º saque' : 'Fuera · 2º saque',
    });
  }

  private endPoint(winner: 0 | 1, label: string, sub: string, challengeable: boolean): void {
    this.lastPointLoser = winner === 0 ? 1 : 0;
    this.bufferGolpe = null;
    this.ball.inPlay = false;
    this.score.serveFaults = 0;
    if (winner === 0 && this.isMatchPointForTeam(1)) {
      this.stats.matchPointsSaved = (this.stats.matchPointsSaved ?? 0) + 1;
    }
    this.awardPoint(winner);

    if (winner === 0) this.stats.pointsWon += 1;
    else this.stats.pointsLost += 1;

    this.lastCall = {
      type:
        label === 'ACE'
          ? 'ACE'
          : label === 'WINNER'
            ? 'WINNER'
            : label === 'DOBLE FALTA'
              ? 'DOUBLE_FAULT'
              : 'OUT',
      label,
      sub,
      distCm: this.lastCall?.distCm ?? 0,
      pos: this.lastCall?.pos ?? { x: this.ball.x, y: this.ball.y },
      challengeable,
      challengedBy: null,
    };

    const matchPointNow = this.isMatchPoint();
    if (matchPointNow || this.score.matchOver) {
      this.slowMoTimer = this.score.matchOver ? 0.95 : 0.45;
    }

    this.phase = this.score.matchOver ? 'point_over' : 'point_over';
    this.phaseTimer = this.score.matchOver ? 1.25 : 0.85;
    if (this.cambioLadoPendiente && !this.score.matchOver) {
      this.cambioLadoPendiente = false;
      this.phaseTimer = Math.max(this.phaseTimer, 2.25);
      this.emit({
        type: 'call',
        label: 'CAMBIO DE LADO',
        sub: 'Descanso · nueva dirección de ataque',
      });
    }

    for (const a of this.actors) {
      if (a.team === winner) a.celebrationTimer = 1.25;
    }

    this.emit({
      type: 'point_end',
      label: this.score.matchOver ? 'JUEGO, SET Y PARTIDO' : label,
      sub,
      won: winner === 0,
      intensity: this.score.matchOver ? 1.0 : label === 'ACE' || label === 'WINNER' ? 0.8 : 0.45,
    });
    this.emit({
      type: 'crowd',
      intensity: this.score.matchOver ? 1 : label === 'ACE' || label === 'WINNER' ? 0.82 : 0.42,
    });

    if (this.score.matchOver) {
      this.emit({ type: 'match_end', won: this.score.winnerTeam === 0 });
    }
  }

  /**
   * Suma un punto siguiendo estrictamente reglas ITF (15/30/40, Deuce/Ventaja, Tie-break a 7).
   */
  awardPoint(winner: 0 | 1): void {
    if (this.score.matchOver) return;
    const loser: 0 | 1 = winner === 0 ? 1 : 0;
    this.ultimoPuntoGanador = winner;
    this.momentum[winner] = clamp(this.momentum[winner] + 7, 0, 100);
    this.momentum[loser] = clamp(this.momentum[loser] - 5, 0, 100);

    // Muerte súbita: el primer punto del partido lo decide todo.
    if (this.config.format.muerteSubita) {
      this.awardGame(winner, true);
      return;
    }

    if (this.score.isTiebreak) {
      this.score.tiebreakPoints[winner] += 1;
      const totalTb = this.score.tiebreakPoints[0] + this.score.tiebreakPoints[1];
      // Tie-break serve alternates after 1st point, then every 2 points
      if (totalTb === 1 || (totalTb > 1 && totalTb % 2 === 1)) {
        this.switchServer();
      }
      this.score.serveBox = totalTb % 2 === 0 ? 'deuce' : 'ad';

      if (
        this.score.tiebreakPoints[winner] >= 7 &&
        this.score.tiebreakPoints[winner] - this.score.tiebreakPoints[loser] >= 2
      ) {
        this.awardGame(winner, true);
      } else if (totalTb % 6 === 0) {
        // En tie-break se cambia de lado cada 6 puntos.
        this.cambioLadoPendiente = true;
        this.cambiosLado += 1;
      }
      return;
    }

    this.score.points[winner] += 1;
    const pw = this.score.points[winner];
    const pl = this.score.points[loser];
    const totalPts = pw + pl;
    this.score.serveBox = totalPts % 2 === 0 ? 'deuce' : 'ad';

    if (pw >= 4 && pw - pl >= 2) {
      this.awardGame(winner, false);
    }
  }

  private awardGame(winner: 0 | 1, fromTiebreak: boolean): void {
    const loser: 0 | 1 = winner === 0 ? 1 : 0;
    this.score.points = [0, 0];
    this.score.tiebreakPoints = [0, 0];
    this.score.isTiebreak = false;
    this.score.serveBox = 'deuce';
    this.score.games[winner] += 1;

    const fmt = this.config.format;
    const gw = this.score.games[winner];
    const gl = this.score.games[loser];

    this.emit({ type: 'game_end', won: winner === 0 });

    const setWon = fromTiebreak
      ? true
      : fmt.winByTwo || fmt.tiebreak
        ? gw >= fmt.gamesPerSet && gw - gl >= 2
        : gw >= fmt.gamesPerSet;

    if (setWon) {
      this.score.setGames.push([this.score.games[0], this.score.games[1]]);
      this.score.sets[winner] += 1;
      this.score.games = [0, 0];
      this.score.challengesLeft = [3, 3];

      if (this.score.sets[winner] >= fmt.setsToWin) {
        this.score.matchOver = true;
        this.score.winnerTeam = winner;
        return;
      }
    } else if (fmt.tiebreak && gw === fmt.gamesPerSet && gl === fmt.gamesPerSet) {
      this.score.isTiebreak = true;
    }

    // Cambio de lado tras juegos impares del set (si el set continúa).
    if (!setWon && !this.score.matchOver && (gw + gl) % 2 === 1) {
      this.cambioLadoPendiente = true;
      this.cambiosLado += 1;
    }

    this.switchServer();
  }

  private switchServer(): void {
    const nextServer: 0 | 1 = this.score.serverTeam === 0 ? 1 : 0;
    this.score.serverTeam = nextServer;
    if (this.config.mode === 'doubles') {
      this.score.serverActorIdx[nextServer] = (this.score.serverActorIdx[nextServer] + 1) % 2;
    }
  }

  /** ¿El equipo está a un punto de ganar el juego actual? */
  isGamePointFor(team: 0 | 1): boolean {
    if (this.score.matchOver) return false;
    const opp: 0 | 1 = team === 0 ? 1 : 0;
    if (this.config.format.muerteSubita) return true;
    if (this.score.isTiebreak) {
      return (
        this.score.tiebreakPoints[team] >= 6 &&
        this.score.tiebreakPoints[team] > this.score.tiebreakPoints[opp]
      );
    }
    return this.score.points[team] >= 3 && this.score.points[team] > this.score.points[opp];
  }

  /** Punto de break: el restador está a un punto de romper el saque. */
  isBreakPoint(): boolean {
    if (this.score.matchOver || this.score.isTiebreak || this.config.format.muerteSubita) {
      return false;
    }
    const receptor: 0 | 1 = this.score.serverTeam === 0 ? 1 : 0;
    return this.isGamePointFor(receptor);
  }

  getConfianzaGolpe(team: 0 | 1, shot: ShotType): number {
    return this.confianzaGolpe[team][shot] ?? 0.5;
  }

  getUltimoPuntoGanador(): 0 | 1 | null {
    return this.ultimoPuntoGanador;
  }

  isMatchPointForTeam(team: 0 | 1): boolean {
    if (this.score.matchOver) return false;
    const fmt = this.config.format;
    if (fmt.muerteSubita) return true;
    const opp: 0 | 1 = team === 0 ? 1 : 0;
    const needsSet = this.score.sets[team] === fmt.setsToWin - 1;
    if (!needsSet) return false;
    if (this.score.isTiebreak) {
      return (
        this.score.tiebreakPoints[team] >= 6 &&
        this.score.tiebreakPoints[team] - this.score.tiebreakPoints[opp] >= 1
      );
    }
    const gamePoint =
      this.score.points[team] >= 4 ||
      (this.score.points[team] === 3 && this.score.points[opp] <= 2) ||
      (this.score.points[team] >= 3 &&
        this.score.points[team] - this.score.points[opp] >= 1);
    const setGame = fmt.winByTwo
      ? this.score.games[team] >= fmt.gamesPerSet - 1 &&
        this.score.games[team] - this.score.games[opp] >= 1
      : this.score.games[team] >= fmt.gamesPerSet - 1;
    return Boolean(gamePoint && setGame);
  }

  isMatchPoint(): boolean {
    return this.isMatchPointForTeam(0) || this.isMatchPointForTeam(1);
  }

  /**
   * Lanza el Ojo de Halcón (límite 3 challenges por set; si acierta se conserva).
   */
  triggerChallenge(team: 0 | 1): boolean {
    if (!this.lastCall || !this.lastCall.challengeable) return false;
    if (this.score.challengesLeft[team] <= 0) return false;

    const pos = this.lastCall.pos;
    // Slight dramatic fidelity: if very close (< 2.5cm), occasional overturn makes Hawk-Eye thrilling
    const overturned = this.lastCall.distCm > 0 && this.lastCall.distCm <= 2.4 && this.rng() < 0.35;
    const inBounds = overturned ? this.lastCall.type !== 'IN' : this.lastCall.type === 'IN';

    this.lastCall.challengedBy = team;
    this.lastCall.verdict = inBounds ? 'IN' : 'OUT';

    const challengerWasWrong = !overturned;
    if (challengerWasWrong) {
      this.score.challengesLeft[team] = Math.max(0, this.score.challengesLeft[team] - 1);
    }

    this.hawkeye.active = true;
    this.hawkeye.timer = 0;
    this.hawkeye.duration = 2.4;
    this.hawkeye.x = pos.x;
    this.hawkeye.y = pos.y;
    this.hawkeye.inBounds = inBounds;
    this.hawkeye.distCm = Math.max(0.2, this.lastCall.distCm);
    this.hawkeye.team = team;
    this.hawkeye.savedChallenge = !challengerWasWrong;

    this.phase = 'hawkeye';
    this.emit({ type: 'hawkeye_start', x: pos.x, y: pos.y });
    return true;
  }

  private finishChallenge(): void {
    this.hawkeye.active = false;
    if (this.lastCall) {
      this.lastCall.challengeable = false;
      this.emit({
        type: 'hawkeye_verdict',
        label: this.hawkeye.inBounds ? 'IN · DENTRO' : 'OUT · FUERA',
        sub: this.hawkeye.savedChallenge
          ? 'Decisión corregida · Conservas challenge'
          : `Decisión confirmada · Quedan ${this.score.challengesLeft[this.hawkeye.team]}`,
      });
    }
    this.phase = 'point_over';
    this.phaseTimer = 0.5;
    if (this.lastPointLoser !== null && this.hawkeye.savedChallenge) {
      // Clear last point flag on overturned replay
      this.lastPointLoser = null;
    }
  }

  buildSummary(): MatchSummary {
    return {
      config: this.config,
      score: structuredClone(this.score),
      stats: { ...this.stats },
      won: this.score.winnerTeam === 0,
      scoreText: formatScoreSummary(this.score),
      durationSec: Math.round(this.elapsedSec),
    };
  }
}
