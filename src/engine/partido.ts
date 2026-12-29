import { COURT, SHOT_PROFILES, SURFACES } from '../core/constants';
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
  ScoreState,
  ShotType,
  TimingQuality,
} from '../types/game';
import { clamp, decideAIAction, getMobilityFactor, getPrecisionFactor } from './ia';
import { solveBallisticShot, stepBallPhysics } from './physics';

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
    quality: 'good' as TimingQuality,
  };
  playerOrder: DoublesOrder = 'back';
  replayCooldown = 0;
  private lastPointLoser: 0 | 1 | null = null;
  private readonly rng: () => number;

  constructor(config: MatchConfig, rng?: () => number) {
    this.config = config;
    this.rng = rng ?? Math.random;

    for (const a of config.actors) {
      this.actors.push({
        id: a.id,
        name: a.name,
        team: a.team,
        controller: a.controller,
        doublesSide: a.doublesSide,
        style: a.style,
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
        stamina: 100,
        con: 25,
        charge: 0,
        charging: false,
        chargeShotType: 'flat',
        isPowerShot: false,
        swingTimer: 0,
        swingType: 'flat',
        swingQuality: 'good',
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
    };

    this.setupServePositions();
  }

  getServerActor(): ActorState {
    const teamActors = this.actors.filter((a) => a.team === this.score.serverTeam);
    const idx = this.score.serverActorIdx[this.score.serverTeam] % Math.max(1, teamActors.length);
    return teamActors[idx] ?? this.actors[0]!;
  }

  getHumanActor(): ActorState | undefined {
    return this.actors.find((a) => a.controller === 'human');
  }

  private setupServePositions(): void {
    this.phase = 'serving';
    this.phaseTimer = 0.25;
    this.rallyHits = 0;
    this.serveAimOffset = 0;
    this.serveTimingPhase = 0;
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
    this.ball.z = 1.05;
  }

  private emit(ev: MatchEvent): void {
    this.pendingEvents.push(ev);
  }

  drainEvents(): MatchEvent[] {
    const out = this.pendingEvents;
    this.pendingEvents = [];
    return out;
  }

  step(rawDt: number, input: GameInputState): void {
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

    // Actor cooldowns & stamina regen
    for (const actor of this.actors) {
      actor.swingTimer = Math.max(0, actor.swingTimer - effDt);
      actor.diveTimer = Math.max(0, actor.diveTimer - effDt);
      actor.slideTimer = Math.max(0, actor.slideTimer - effDt);
      actor.splitStepTimer = Math.max(0, actor.splitStepTimer - effDt);
      actor.hitCooldown = Math.max(0, actor.hitCooldown - effDt);
      actor.celebrationTimer = Math.max(0, actor.celebrationTimer - effDt);
      const regen = actor.team === 0 && this.phase === 'serving' ? 14 : 6.5;
      if (Math.hypot(actor.vx, actor.vy) < 0.8) {
        actor.stamina = Math.min(100, actor.stamina + regen * effDt);
        actor.offBalance = Math.max(0, actor.offBalance - effDt * 3.8);
      } else {
        actor.stamina = Math.min(100, actor.stamina + 2.2 * effDt);
      }
    }

    if (this.phase === 'hawkeye') {
      this.hawkeye.timer += dt;
      if (this.hawkeye.timer >= this.hawkeye.duration || input.anyConfirmPressed) {
        this.finishChallenge();
      }
      return;
    }

    if (this.phase === 'point_over') {
      this.phaseTimer -= dt;
      this.stepBallDuringDead(effDt);
      if (this.phaseTimer <= 0 || (this.phaseTimer < 1.1 && input.anyConfirmPressed)) {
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
      this.stepServing(effDt, input);
      return;
    }

    // Rally phase
    this.stepRally(effDt, input);
  }

  private stepBallDuringDead(dt: number): void {
    if (!this.ball.inPlay) return;
    stepBallPhysics(this.ball, dt, this.config.surface, this.config.mode);
    if (this.ball.age > 3.5 || Math.abs(this.ball.y) > COURT.HALF_Y + 9) {
      this.ball.inPlay = false;
    }
  }

  private stepServing(dt: number, input: GameInputState): void {
    const server = this.getServerActor();
    this.phaseTimer = Math.max(0, this.phaseTimer - dt);
    this.serveTimingPhase += dt * 1.9;
    const osc = 0.5 + 0.5 * Math.sin(this.serveTimingPhase * Math.PI);

    if (server.controller === 'human') {
      // Allow subtle aiming left/right inside the service box
      this.serveAimOffset = clamp(this.serveAimOffset + input.moveX * dt * 2.4, -1.8, 1.8);
      this.ball.x = server.x + 0.35;
      this.ball.y = server.y - 0.32;
      this.ball.z = 1.05 + (input.flatHeld || input.topspinHeld ? 0.55 * osc : 0);

      this.timingHud.visible = true;
      this.timingHud.cursor = osc;
      this.timingHud.perfectStart = 0.43;
      this.timingHud.perfectEnd = 0.57;
      this.timingHud.goodStart = 0.28;
      this.timingHud.goodEnd = 0.72;
      this.timingHud.label = this.ball.isSecondServe ? '2º SAQUE' : '1º SAQUE';

      const released = input.flatReleased || input.topspinReleased || input.lobReleased;
      if (released && this.phaseTimer <= 0) {
        const serveType: ShotType = input.topspinReleased
          ? input.downHeld
            ? 'slice'
            : 'topspin'
          : input.lobReleased
            ? 'topspin'
            : 'flat';
        const quality = this.evaluateTiming(osc, 0.43, 0.57, 0.28, 0.72);
        this.executeServe(server, serveType, quality);
      }
    } else {
      this.timingHud.visible = false;
      // AI serves quickly in demo or match
      const delay = this.config.context === 'demo' ? 0.45 : 0.75;
      this.serveTimingPhase += dt * 0.5;
      if (this.serveTimingPhase > delay * 2.2) {
        const serveType: ShotType =
          server.style === 'sacador' || this.rng() < 0.55
            ? 'flat'
            : this.rng() < 0.5
              ? 'slice'
              : 'topspin';
        const qRoll = this.rng();
        const quality: TimingQuality =
          server.difficulty === 'leyenda' && qRoll < 0.45
            ? 'perfect'
            : qRoll < 0.85
              ? 'good'
              : 'early';
        this.serveAimOffset = (this.rng() * 2 - 1) * 1.4;
        this.executeServe(server, serveType, quality);
      }
    }
  }

  private evaluateTiming(
    cursor: number,
    pStart: number,
    pEnd: number,
    gStart: number,
    gEnd: number,
  ): TimingQuality {
    if (cursor >= pStart && cursor <= pEnd) return 'perfect';
    if (cursor >= gStart && cursor <= gEnd) return 'good';
    return cursor < pStart ? 'early' : 'late';
  }

  executeServe(server: ActorState, shotType: ShotType, quality: TimingQuality): void {
    this.phase = 'rally';
    this.timingHud.visible = false;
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

    if (!this.ball.isSecondServe && server.team === 0) {
      this.stats.firstServesTotal += 1;
    }

    const sideSign = server.team === 0 ? -1 : 1;
    const isDeuce = this.score.serveBox === 'deuce';
    const boxCenterX =
      server.team === 0 ? (isDeuce ? -2.0 : 2.0) : isDeuce ? 2.0 : -2.0;

    const preFactor = getPrecisionFactor(server);
    const qualityMult = quality === 'perfect' ? 1.15 : quality === 'good' ? 1.0 : 0.88;
    const secondServeSafety = this.ball.isSecondServe ? 0.86 : 1.0;

    const riskSpread =
      (quality === 'early' || quality === 'late' ? 0.85 : quality === 'perfect' ? 0.18 : 0.42) /
      Math.max(0.55, preFactor);

    const aimX =
      boxCenterX + this.serveAimOffset * (server.team === 0 ? 1 : -1) + (this.rng() * 2 - 1) * riskSpread;
    const aimY = sideSign * (COURT.SERVICE_Y - 1.25 - (this.ball.isSecondServe ? 0.65 : 0));

    const saqBonus = 0.86 + clamp(server.stats.saq, 0.3, 1.2) * 0.34;
    const speedScale = saqBonus * qualityMult * secondServeSafety * (shotType === 'flat' ? 1.1 : 0.96);
    const spinX =
      shotType === 'slice'
        ? (isDeuce ? 2.2 : -2.2)
        : shotType === 'topspin'
          ? 0.9
          : 0;

    const solved = solveBallisticShot({
      startX: server.x + 0.25,
      startY: server.y,
      startZ: 2.35,
      targetX: aimX,
      targetY: aimY,
      shotType,
      spinX,
      speedScale,
    });

    this.ball.x = server.x + 0.25;
    this.ball.y = server.y;
    this.ball.z = 2.35;
    this.ball.vx = solved.vx;
    this.ball.vy = solved.vy;
    this.ball.vz = solved.vz;
    this.ball.spinX = spinX;
    this.ball.spinY = shotType === 'topspin' ? 0.95 : shotType === 'slice' ? -0.4 : 0.15;
    this.ball.lastSpeedKmh = Math.min(238, Math.round(solved.speedKmh * 1.18));

    if (server.team === 0 && this.ball.lastSpeedKmh > this.stats.maxSpeedKmh) {
      this.stats.maxSpeedKmh = this.ball.lastSpeedKmh;
    }

    server.swingTimer = 0.32;
    server.swingType = shotType;
    server.swingQuality = quality;
    server.hitCooldown = 0.28;
    server.con = Math.min(100, server.con + (quality === 'perfect' ? 12 : 4));

    if (server.serveVolleyArmed) {
      server.vy = sideSign * 6.5;
    }

    // Split-step for receivers
    for (const actor of this.actors) {
      if (actor.team !== server.team) {
        actor.splitStepTimer = 0.28;
      }
    }

    if (quality === 'perfect') {
      if (server.team === 0) this.stats.perfectHits += 1;
      this.hitstopTimer = 0.036;
      this.cameraShake = 0.28;
      this.flashTimer = 0.12;
    }

    this.emit({
      type: 'hit',
      shot: shotType,
      quality,
      power: qualityMult,
      x: this.ball.x,
      y: this.ball.y,
      z: this.ball.z,
      hitstopMs: quality === 'perfect' ? 36 : 0,
      shake: quality === 'perfect' ? 0.28 : 0.08,
      flash: quality === 'perfect',
    });
  }

  private stepRally(dt: number, input: GameInputState): void {
    // 1. Update actors (human or AI)
    for (const actor of this.actors) {
      if (actor.controller === 'human') {
        this.updateHumanActor(actor, dt, input);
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
          this.phaseTimer = 1.05;
          return;
        }
        if (!b.inBounds) {
          this.lastCall = {
            type: 'FAULT',
            label: 'FALTA',
            sub: `${b.distCm.toFixed(1)} cm fuera`,
            distCm: b.distCm,
            pos: { x: b.x, y: b.y },
            challengeable: b.distCm <= 18 && this.score.serverTeam === 0,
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
    const mob = getMobilityFactor(actor);
    const baseSpeed = 6.7 * mob;
    const sprintMult = input.sprint && actor.stamina > 8 ? 1.32 : 1.0;

    if (actor.diveTimer > 0) {
      actor.x += actor.diveDirX * 10.2 * dt;
      actor.y += actor.diveDirY * 10.2 * dt;
    } else if (input.divePressed && actor.stamina > 12 && actor.diveTimer <= 0) {
      const dx = input.moveX || Math.sign(this.ball.x - actor.x);
      const dy = input.moveY || Math.sign(this.ball.y - actor.y);
      const len = Math.hypot(dx, dy) || 1;
      actor.diveDirX = dx / len;
      actor.diveDirY = dy / len;
      actor.diveTimer = 0.34;
      actor.stamina = Math.max(0, actor.stamina - 12);
      actor.offBalance = 0.85;
      if (this.canHumanHit(actor, 2.55)) {
        this.executeRallyShot(actor, 'slice', 0, -COURT.HALF_Y + 3.2, 'good', 0.2);
      }
    } else {
      const speed = baseSpeed * sprintMult * (actor.charging ? 0.68 : 1.0);
      const targetVx = input.moveX * speed;
      const targetVy = input.moveY * speed;
      const accel = actor.slideTimer > 0 ? 5.5 : 14.5;
      actor.vx += (targetVx - actor.vx) * Math.min(1, accel * dt);
      actor.vy += (targetVy - actor.vy) * Math.min(1, accel * dt);
      actor.x += actor.vx * dt;
      actor.y += actor.vy * dt;

      // Clay slide detection
      if (
        SURFACES[this.config.surface].hasFootprints &&
        Math.hypot(actor.vx, actor.vy) > 6.2 &&
        input.moveX * actor.vx < 0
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

      if (input.sprint && Math.hypot(actor.vx, actor.vy) > 2.2) {
        actor.stamina = Math.max(0, actor.stamina - 10.5 * dt);
      }
      const moving = Math.hypot(actor.vx, actor.vy) / 9;
      actor.offBalance = clamp(moving * 0.65, 0, 1);
    }

    // Clamp inside playable arena
    actor.x = clamp(actor.x, -COURT.DOUBLES_HALF_X - 3.2, COURT.DOUBLES_HALF_X + 3.2);
    actor.y = clamp(actor.y, 0.95, COURT.HALF_Y + 4.8);

    // Special shot instant trigger
    if (
      input.specialPressed &&
      actor.con >= COURT.SPECIAL_COST &&
      this.canHumanHit(actor, 2.35)
    ) {
      actor.con = Math.max(0, actor.con - COURT.SPECIAL_COST);
      const aimX = clamp(input.moveX * 3.85, -COURT.SINGLES_HALF_X + 0.35, COURT.SINGLES_HALF_X - 0.35);
      this.executeRallyShot(actor, 'special', aimX, -COURT.HALF_Y + 2.2, 'perfect', 1.0);
      return;
    }

    // Early charge mechanic (Virtua Tennis + TopSpin Control vs Power)
    const chargingNow = input.flatHeld || input.topspinHeld || input.lobHeld;
    if (chargingNow && this.ball.lastTeam !== actor.team) {
      actor.charging = true;
      actor.charge = Math.min(1, actor.charge + dt * 1.45);
      actor.isPowerShot = actor.charge >= 0.42;
      actor.chargeShotType = input.lobHeld
        ? input.downHeld
          ? 'drop'
          : 'lob'
        : input.topspinHeld
          ? input.downHeld
            ? 'slice'
            : 'topspin'
          : 'flat';

      // Show dynamic Timing Meter relative to ball proximity
      const dist = Math.hypot(this.ball.x - actor.x, this.ball.y - actor.y);
      const proximity = clamp(1 - (dist - 1.1) / 7.5, 0, 1);
      const perfectHalf = actor.isPowerShot ? 0.07 : 0.11;
      this.timingHud.visible = true;
      this.timingHud.cursor = proximity;
      this.timingHud.perfectStart = 0.72 - perfectHalf;
      this.timingHud.perfectEnd = 0.72 + perfectHalf;
      this.timingHud.goodStart = 0.48;
      this.timingHud.goodEnd = 0.94;
      this.timingHud.label = actor.isPowerShot ? 'POWER SHOT' : 'CONTROL SHOT';
    } else if (!chargingNow) {
      this.timingHud.visible = false;
    }

    const released = input.flatReleased || input.topspinReleased || input.lobReleased;
    const hitWindow = this.canHumanHit(actor, 2.25);

    if ((released || (chargingNow && actor.charge > 0.18 && this.ball.y > 0 && Math.hypot(this.ball.x - actor.x, this.ball.y - actor.y) < 1.15)) && hitWindow) {
      let shot: ShotType = actor.chargeShotType;
      if (input.flatReleased) {
        shot = this.ball.z > 2.05 && actor.y < 7.2 ? 'smash' : 'flat';
      } else if (input.topspinReleased) {
        shot = input.downHeld ? 'slice' : 'topspin';
      } else if (input.lobReleased) {
        shot = input.downHeld ? 'drop' : 'lob';
      }

      if (actor.y < 4.5 && this.ball.totalBounces === 0 && shot !== 'smash' && shot !== 'lob') {
        shot = 'volley';
      }

      const dist = Math.hypot(this.ball.x - actor.x, this.ball.y - actor.y);
      const proximity = clamp(1 - (dist - 0.8) / 3.0, 0, 1);
      const quality: TimingQuality =
        proximity >= 0.48 && proximity <= 0.86 && (!actor.isPowerShot || actor.charge > 0.55)
          ? 'perfect'
          : proximity >= 0.25
            ? 'good'
            : proximity < 0.25
              ? 'early'
              : 'late';

      const halfX = this.config.mode === 'doubles' ? COURT.DOUBLES_HALF_X : COURT.SINGLES_HALF_X;
      const aimX = clamp(
        input.moveX * (halfX - 0.35) + (quality === 'perfect' ? input.moveX * 0.3 : 0),
        -halfX + 0.12,
        halfX - 0.12,
      );
      const depth =
        shot === 'drop'
          ? -2.8
          : shot === 'lob'
            ? -(COURT.HALF_Y - 1.2)
            : -(COURT.HALF_Y - 1.9 + (input.downHeld ? 1.8 : 0) - actor.charge * 1.1);

      this.executeRallyShot(actor, shot, aimX, depth, quality, actor.charge);
      actor.charging = false;
      actor.charge = 0;
      this.timingHud.visible = false;
    } else if (released) {
      actor.charging = false;
      actor.charge = 0;
      this.timingHud.visible = false;
    }
  }

  private canHumanHit(actor: ActorState, reach: number): boolean {
    if (actor.hitCooldown > 0 || !this.ball.inPlay) return false;
    if (this.ball.lastTeam === actor.team) return false;
    if (this.ball.y < 0.15) return false;
    if (this.ball.z > 3.25) return false;
    return Math.hypot(this.ball.x - actor.x, this.ball.y - actor.y) <= reach;
  }

  private updateAIActor(actor: ActorState, dt: number): void {
    const teammates = this.actors.filter((a) => a.team === actor.team);
    const opponents = this.actors.filter((a) => a.team !== actor.team);

    const decision = decideAIAction({
      actor,
      teammates,
      opponents,
      ball: this.ball,
      surface: this.config.surface,
      mode: this.config.mode,
      rng: this.rng,
    });

    const mob = getMobilityFactor(actor);
    const maxSpeed = 6.5 * mob * (decision.sprint ? 1.24 : 1.0);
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
        actor.stamina = Math.max(0, actor.stamina - 7.5 * dt);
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
      const qRoll = this.rng();
      const quality: TimingQuality =
        actor.difficulty === 'leyenda' && qRoll < 0.36
          ? 'perfect'
          : qRoll < 0.84
            ? 'good'
            : 'early';
      this.executeRallyShot(
        actor,
        decision.shotType,
        decision.aimX,
        decision.aimY,
        quality,
        actor.difficulty === 'leyenda' ? 0.72 : 0.45,
      );
    }
  }

  private executeRallyShot(
    actor: ActorState,
    shotType: ShotType,
    aimX: number,
    aimY: number,
    quality: TimingQuality,
    charge: number,
  ): void {
    const preFactor = getPrecisionFactor(actor);
    const qualityMult =
      quality === 'perfect' ? 1.14 : quality === 'good' ? 1.0 : 0.86;
    const potBonus = 0.84 + clamp(actor.stats.pot, 0.3, 1.2) * 0.32;
    const chargeBoost = 1 + charge * 0.16;

    // Dispersion from posture, fatigue & timing
    const spread =
      ((quality === 'early' || quality === 'late' ? 0.95 : quality === 'perfect' ? 0.12 : 0.38) +
        (actor.isPowerShot ? 0.25 : 0)) /
      Math.max(0.5, preFactor);
    const finalX = aimX + (this.rng() * 2 - 1) * spread * 0.55;
    const finalY = aimY + (this.rng() * 2 - 1) * spread * 0.42;

    const baseSpinX = SHOT_PROFILES[shotType].spinX;
    const spinX = baseSpinX * (this.ball.x >= 0 ? -1 : 1) * (1 + charge * 0.25);

    const solved = solveBallisticShot({
      startX: this.ball.x,
      startY: this.ball.y,
      startZ: Math.max(0.55, Math.min(2.7, this.ball.z)),
      targetX: finalX,
      targetY: finalY,
      shotType,
      spinX,
      speedScale: potBonus * qualityMult * chargeBoost,
    });

    this.ball.vx = solved.vx;
    this.ball.vy = solved.vy;
    this.ball.vz = solved.vz;
    this.ball.spinX = spinX;
    this.ball.spinY = SHOT_PROFILES[shotType].spinY * (1 + charge * 0.25);
    this.ball.shotType = shotType;
    this.ball.lastTeam = actor.team;
    this.ball.lastActorId = actor.id;
    this.ball.serveActive = false;
    this.ball.totalBounces = 0;
    this.ball.bouncesOnSide = [0, 0];
    this.ball.netTouched = false;
    this.ball.firstBouncePos = null;
    this.ball.lastSpeedKmh = solved.speedKmh;
    this.ball.age = 0;

    actor.swingTimer = 0.28;
    actor.swingType = shotType;
    actor.swingQuality = quality;
    actor.hitCooldown = 0.34;
    actor.stamina = Math.max(0, actor.stamina - SHOT_PROFILES[shotType].staminaCost * (1 + charge * 0.35));
    actor.con = Math.min(100, actor.con + (quality === 'perfect' ? 12 : shotType === 'special' ? 0 : 6));

    this.rallyHits += 1;
    if (this.rallyHits > this.stats.longestRally) {
      this.stats.longestRally = this.rallyHits;
    }
    if (actor.team === 0) {
      if (quality === 'perfect') this.stats.perfectHits += 1;
      if (shotType === 'smash') this.stats.smashes += 1;
      if (shotType === 'drop') this.stats.drops += 1;
      if (shotType === 'volley') this.stats.volleys += 1;
      if (solved.speedKmh > this.stats.maxSpeedKmh) {
        this.stats.maxSpeedKmh = solved.speedKmh;
      }
    }

    const isCinematic = quality === 'perfect' || shotType === 'smash' || shotType === 'special';
    if (isCinematic) {
      this.hitstopTimer = shotType === 'special' ? 0.05 : 0.038;
      this.cameraShake = shotType === 'special' ? 0.52 : 0.34;
      this.flashTimer = shotType === 'special' ? 0.16 : 0.1;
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
      hitstopMs: isCinematic ? Math.round(this.hitstopTimer * 1000) : 0,
      shake: isCinematic ? this.cameraShake : 0.06,
      flash: isCinematic,
    });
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
    this.phaseTimer = 1.1;
    this.emit({
      type: 'call',
      label: 'FALTA',
      sub: isNet ? 'Red · 2º saque' : 'Fuera · 2º saque',
    });
  }

  private endPoint(winner: 0 | 1, label: string, sub: string, challengeable: boolean): void {
    this.lastPointLoser = winner === 0 ? 1 : 0;
    this.ball.inPlay = false;
    this.score.serveFaults = 0;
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
    this.phaseTimer = this.score.matchOver ? 1.85 : 1.35;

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

    this.switchServer();
  }

  private switchServer(): void {
    const nextServer: 0 | 1 = this.score.serverTeam === 0 ? 1 : 0;
    this.score.serverTeam = nextServer;
    if (this.config.mode === 'doubles') {
      this.score.serverActorIdx[nextServer] = (this.score.serverActorIdx[nextServer] + 1) % 2;
    }
  }

  isMatchPoint(): boolean {
    if (this.score.matchOver) return false;
    const fmt = this.config.format;
    for (const team of [0, 1] as const) {
      const opp: 0 | 1 = team === 0 ? 1 : 0;
      const needsSet = this.score.sets[team] === fmt.setsToWin - 1;
      if (!needsSet) continue;
      if (this.score.isTiebreak) {
        if (
          this.score.tiebreakPoints[team] >= 6 &&
          this.score.tiebreakPoints[team] - this.score.tiebreakPoints[opp] >= 1
        ) {
          return true;
        }
      } else {
        const gamePoint =
          this.score.points[team] >= 3 &&
          this.score.points[team] - this.score.points[opp] >= 1;
        const setGame =
          fmt.winByTwo
            ? this.score.games[team] >= fmt.gamesPerSet - 1 &&
              this.score.games[team] - this.score.games[opp] >= 1
            : this.score.games[team] >= fmt.gamesPerSet - 1;
        if (gamePoint && setGame) return true;
      }
    }
    return false;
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
          : `Decisión confirmada · Quedan ${this.score.challengesLeft[0]}`,
      });
    }
    this.phase = 'point_over';
    this.phaseTimer = 0.7;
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
