import { COURT, ESTAMINA, SURFACES } from '../core/constants';
import type { TennisMatch } from '../engine/partido';
import { formatTennisPoints } from '../engine/partido';
import type { CameraMode } from '../types/game';

export interface HudCallbacks {
  onToggleCamera: () => void;
  onToggleMute: () => void;
  onChallenge: () => void;
  onPause: () => void;
}

export class MatchHUD {
  private readonly root: HTMLElement;
  private calloutTimer = 0;
  private calloutTitle = '';
  private calloutSub = '';
  private calloutTone: 'lime' | 'danger' | 'cyan' | 'gold' = 'lime';
  private built = false;

  private sbMeta!: HTMLElement;
  private sbRows!: HTMLElement;
  private speedVal!: HTMLElement;
  private chalVal!: HTMLElement;
  private rallyVal!: HTMLElement;
  private stamFill!: HTMLElement;
  private stamTxt!: HTMLElement;
  private conFill!: HTMLElement;
  private conTxt!: HTMLElement;
  private timingWrap!: HTMLElement;
  private timingLabel!: HTMLElement;
  private timingGood!: HTMLElement;
  private timingPerf!: HTMLElement;
  private timingCursor!: HTMLElement;
  private calloutWrap!: HTMLElement;
  private calloutTitleEl!: HTMLElement;
  private calloutSubEl!: HTMLElement;
  private hawkeyeEl!: HTMLElement;
  private hawkeyeVerdict!: HTMLElement;
  private hawkeyeDist!: HTMLElement;
  private flashEl!: HTMLElement;
  private chalBtn!: HTMLButtonElement;
  private muteBtn!: HTMLButtonElement;
  private camBtn!: HTMLButtonElement;

  constructor(root: HTMLElement) {
    this.root = root;
  }

  mount(callbacks: HudCallbacks): void {
    this.root.innerHTML = `
      <div class="impact-flash" data-ref="flash"></div>

      <div class="tv-scoreboard">
        <div class="tv-meta-bar" data-ref="sbMeta"></div>
        <div class="tv-rows" data-ref="sbRows"></div>
      </div>

      <div class="hud-telemetry">
        <div class="hud-pill-row">
          <div class="hud-pill speed">VEL <strong data-ref="speedVal">--</strong> km/h</div>
          <div class="hud-pill">RALLY <strong data-ref="rallyVal">0</strong></div>
          <div class="hud-pill challenge">HALCÓN <strong data-ref="chalVal">3</strong></div>
        </div>
        <div class="hud-actions-mini">
          <button type="button" class="hud-mini-btn" data-ref="chalBtn">C · Retar</button>
          <button type="button" class="hud-mini-btn" data-ref="camBtn">V · Pro</button>
          <button type="button" class="hud-mini-btn" data-ref="muteBtn">M · Audio</button>
          <button type="button" class="hud-mini-btn" data-ref="pauseBtn">ESC · Pausa</button>
        </div>
      </div>

      <div class="hud-callout" data-ref="callout">
        <div class="hud-callout-title" data-ref="calloutTitle"></div>
        <div class="hud-callout-sub" data-ref="calloutSub"></div>
      </div>

      <div class="hawkeye-overlay hidden" data-ref="hawkeye">
        <div class="hawkeye-title">OJO DE HALCÓN · REPETICIÓN 3D</div>
        <div class="hawkeye-verdict" data-ref="hawkeyeVerdict">IN</div>
        <div class="hawkeye-dist" data-ref="hawkeyeDist"></div>
      </div>

      <div class="timing-meter-wrap" data-ref="timingWrap">
        <div class="timing-label" data-ref="timingLabel">CONTROL SHOT</div>
        <div class="timing-bar">
          <div class="timing-zone-good" data-ref="timingGood"></div>
          <div class="timing-zone-perfect" data-ref="timingPerf"></div>
          <div class="timing-cursor" data-ref="timingCursor"></div>
        </div>
      </div>

      <div class="hud-bottom">
        <div class="hud-meters">
          <div class="meter-row">
            <span>EST</span>
            <div class="meter-track"><div class="meter-fill stamina" data-ref="stamFill"></div></div>
            <span data-ref="stamTxt">100%</span>
          </div>
          <div class="meter-row">
            <span>CON</span>
            <div class="meter-track"><div class="meter-fill con" data-ref="conFill"></div></div>
            <span data-ref="conTxt">25%</span>
          </div>
        </div>

        <div class="hud-controls-hint">
          <span><kbd>WASD</kbd> Mover</span>
          <span><kbd>SHIFT</kbd> Sprint</span>
          <span><kbd>J</kbd>/<kbd>LMB</kbd> Plano</span>
          <span><kbd>K</kbd>/<kbd>RMB</kbd> Topspin</span>
          <span><kbd>S+K</kbd> Slice</span>
          <span><kbd>L</kbd> Globo</span>
          <span><kbd>S+L</kbd> Dejada</span>
          <span><kbd>E</kbd> Dive</span>
          <span><kbd>ESP</kbd> Especial</span>
          <span><kbd>Q</kbd> Orden/S&amp;V</span>
        </div>
      </div>
    `;

    const q = <T extends HTMLElement>(ref: string): T =>
      this.root.querySelector(`[data-ref="${ref}"]`) as T;

    this.sbMeta = q('sbMeta');
    this.sbRows = q('sbRows');
    this.speedVal = q('speedVal');
    this.chalVal = q('chalVal');
    this.rallyVal = q('rallyVal');
    this.stamFill = q('stamFill');
    this.stamTxt = q('stamTxt');
    this.conFill = q('conFill');
    this.conTxt = q('conTxt');
    this.timingWrap = q('timingWrap');
    this.timingLabel = q('timingLabel');
    this.timingGood = q('timingGood');
    this.timingPerf = q('timingPerf');
    this.timingCursor = q('timingCursor');
    this.calloutWrap = q('callout');
    this.calloutTitleEl = q('calloutTitle');
    this.calloutSubEl = q('calloutSub');
    this.hawkeyeEl = q('hawkeye');
    this.hawkeyeVerdict = q('hawkeyeVerdict');
    this.hawkeyeDist = q('hawkeyeDist');
    this.flashEl = q('flash');
    this.chalBtn = q('chalBtn');
    this.muteBtn = q('muteBtn');
    this.camBtn = q('camBtn');

    this.chalBtn.addEventListener('click', callbacks.onChallenge);
    this.camBtn.addEventListener('click', callbacks.onToggleCamera);
    this.muteBtn.addEventListener('click', callbacks.onToggleMute);
    q('pauseBtn').addEventListener('click', callbacks.onPause);
    this.built = true;
  }

  hide(): void {
    this.root.classList.add('hidden');
  }

  show(): void {
    this.root.classList.remove('hidden');
  }

  showCallout(
    title: string,
    sub = '',
    tone: 'lime' | 'danger' | 'cyan' | 'gold' = 'lime',
    duration = 1.4,
  ): void {
    this.calloutTitle = title;
    this.calloutSub = sub;
    this.calloutTone = tone;
    this.calloutTimer = duration;
  }

  update(
    match: TennisMatch,
    dt: number,
    opts: { muted: boolean; camera: CameraMode },
  ): void {
    if (!this.built) return;
    this.calloutTimer = Math.max(0, this.calloutTimer - dt);

    const surfName = SURFACES[match.config.surface].shortName;
    const tourTitle = match.config.tournamentName
      ? `${match.config.tournamentName} · ${match.config.roundName ?? ''}`
      : match.config.mode === 'doubles'
        ? `DOBLES 2v2 · ${surfName}`
        : `EXHIBICIÓN · ${surfName}`;

    this.sbMeta.innerHTML = `
      <span class="badge-live">● EN VIVO</span>
      <span>${tourTitle}</span>
      ${match.score.isTiebreak ? '<span class="badge-tb">TIE-BREAK</span>' : ''}
    `;

    const [p0Pts, p1Pts] = formatTennisPoints(
      match.score.points,
      match.score.isTiebreak,
      match.score.tiebreakPoints,
    );
    const p0Actors = match.config.actors.filter((a) => a.team === 0);
    const p1Actors = match.config.actors.filter((a) => a.team === 1);
    const p0Name = p0Actors.map((a) => a.name.split(' ')[0] ?? a.name).join(' / ');
    const p1Name = p1Actors.map((a) => a.name.split(' ')[0] ?? a.name).join(' / ');
    const p0Rank = p0Actors[0]?.rank ? `#${p0Actors[0].rank}` : '';
    const p1Rank = p1Actors[0]?.rank ? `#${p1Actors[0].rank}` : '';

    this.sbRows.innerHTML = `
      <div class="tv-row">
        <span class="tv-serve-dot ${match.score.serverTeam === 0 ? 'active' : ''}"></span>
        <span class="tv-name">${p0Name} <span class="tv-rank">${p0Rank}</span></span>
        <span class="tv-cell">${match.score.sets[0]}</span>
        <span class="tv-cell">${match.score.games[0]}</span>
        <span class="tv-cell pts">${p0Pts}</span>
      </div>
      <div class="tv-row">
        <span class="tv-serve-dot ${match.score.serverTeam === 1 ? 'active' : ''}"></span>
        <span class="tv-name">${p1Name} <span class="tv-rank">${p1Rank}</span></span>
        <span class="tv-cell">${match.score.sets[1]}</span>
        <span class="tv-cell">${match.score.games[1]}</span>
        <span class="tv-cell pts rival">${p1Pts}</span>
      </div>
    `;

    const human = match.getHumanActor() ?? match.actors[0];
    const humanTeam = human?.team ?? 0;
    this.speedVal.textContent = match.ball.lastSpeedKmh > 0 ? String(match.ball.lastSpeedKmh) : '--';
    this.rallyVal.textContent = String(match.rallyHits);
    this.chalVal.textContent = String(match.score.challengesLeft[humanTeam]);

    const canChallenge =
      match.phase === 'point_over' &&
      Boolean(match.lastCall?.challengeable) &&
      match.lastCall?.challengedBy === null &&
      match.score.challengesLeft[humanTeam] > 0;
    this.chalBtn.disabled = !canChallenge;

    const camLabel: Record<CameraMode, string> = {
      pro: 'Pro',
      broadcast: 'TV',
      low: 'Baja',
    };
    this.camBtn.textContent = `V · ${camLabel[opts.camera]}`;
    this.muteBtn.textContent = opts.muted ? 'M · Silencio' : 'M · Audio';

    if (human) {
      const stam = Math.round(human.stamina);
      const con = Math.round(human.con);
      this.stamFill.style.width = `${stam}%`;
      this.stamFill.classList.toggle('low', stam < ESTAMINA.UMBRAL_BAJO);
      this.stamTxt.textContent = `${stam}%`;

      this.conFill.style.width = `${con}%`;
      this.conFill.classList.toggle('ready', con >= COURT.SPECIAL_COST);
      this.conTxt.textContent = con >= COURT.SPECIAL_COST ? 'LISTO' : `${con}%`;
    }

    // Timing meter
    const tm = match.timingHud;
    this.timingWrap.classList.toggle('visible', tm.visible);
    if (tm.visible) {
      this.timingLabel.textContent = tm.label;
      this.timingGood.style.left = `${tm.goodStart * 100}%`;
      this.timingGood.style.width = `${(tm.goodEnd - tm.goodStart) * 100}%`;
      this.timingPerf.style.left = `${tm.perfectStart * 100}%`;
      this.timingPerf.style.width = `${(tm.perfectEnd - tm.perfectStart) * 100}%`;
      this.timingCursor.style.left = `${tm.cursor * 100}%`;
    }

    // Callout
    this.calloutWrap.classList.toggle('visible', this.calloutTimer > 0);
    this.calloutWrap.classList.remove('danger', 'cyan', 'gold');
    if (this.calloutTone !== 'lime') this.calloutWrap.classList.add(this.calloutTone);
    this.calloutTitleEl.textContent = this.calloutTitle;
    this.calloutSubEl.textContent = this.calloutSub;
    this.calloutSubEl.classList.toggle('hidden', !this.calloutSub);

    // Hawk-Eye overlay
    this.hawkeyeEl.classList.toggle('hidden', !match.hawkeye.active);
    if (match.hawkeye.active) {
      this.hawkeyeVerdict.textContent = match.hawkeye.inBounds ? 'IN · DENTRO' : 'OUT · FUERA';
      this.hawkeyeVerdict.className = `hawkeye-verdict ${match.hawkeye.inBounds ? 'in' : 'out'}`;
      this.hawkeyeDist.textContent = `${match.hawkeye.distCm.toFixed(1)} cm de la línea · ${
        match.hawkeye.savedChallenge ? 'Conservas challenge' : 'Challenge consumido'
      }`;
    }

    this.flashEl.classList.toggle('active', match.flashTimer > 0);
  }
}
