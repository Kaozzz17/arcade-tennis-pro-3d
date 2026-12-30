import { COURT, ESTAMINA, SURFACES } from '../core/constants';
import type { TennisMatch } from '../engine/partido';
import { formatTennisPoints } from '../engine/partido';
import type { CameraMode, TimingQuality } from '../types/game';

type PantallaPunto = { x: number; y: number; visible: boolean } | null;

interface DatosTimingFlotante {
  cursor: number;
  goodStart: number;
  goodEnd: number;
  perfectStart: number;
  perfectEnd: number;
  label: string;
  quality: TimingQuality;
}

const CALIDADES_RING: Record<TimingQuality, { clase: string; texto: string }> = {
  muy_temprano: { clase: 'muy-temprano', texto: 'MUY TEMPRANO' },
  temprano: { clase: 'temprano', texto: 'TEMPRANO' },
  perfecto: { clase: 'perfecto', texto: '¡PERFECTO!' },
  tarde: { clase: 'tarde', texto: 'TARDE' },
  muy_tarde: { clase: 'muy-tarde', texto: 'MUY TARDE' },
};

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
  private floatWrap!: HTMLElement;
  private floatRingGood!: SVGCircleElement;
  private floatRingPerf!: SVGCircleElement;
  private floatRingDot!: SVGCircleElement;
  private floatRingLabel!: HTMLElement;
  private floatRingQuality!: HTMLElement;
  private floatStamFill!: HTMLElement;
  private floatStamWrap!: HTMLElement;
  private controlsHintEl!: HTMLElement;
  private pauseBtn!: HTMLButtonElement;
  private floatHoldTimer = 0;
  private floatData: DatosTimingFlotante | null = null;
  private lastGamepadMode = false;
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

      <div class="float-meter" data-ref="floatWrap">
        <div class="float-stamina" data-ref="floatStamWrap"><div class="float-stamina-fill" data-ref="floatStamFill"></div></div>
        <div class="float-ring">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle class="ring-track" cx="50" cy="50" r="39" pathLength="100"></circle>
            <g transform="rotate(135 50 50)">
              <circle class="ring-good" data-ref="floatRingGood" cx="50" cy="50" r="39" pathLength="100"></circle>
              <circle class="ring-perfect" data-ref="floatRingPerf" cx="50" cy="50" r="39" pathLength="100"></circle>
            </g>
            <circle class="ring-dot" data-ref="floatRingDot" cx="50" cy="50" r="5"></circle>
          </svg>
          <div class="float-ring-quality" data-ref="floatRingQuality"></div>
        </div>
        <div class="float-ring-label" data-ref="floatRingLabel"></div>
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

        <div class="hud-controls-hint" data-ref="controlsHint">
          <span><kbd>WASD</kbd> Mover</span>
          <span><kbd>SHIFT</kbd> Sprint</span>
          <span><kbd>J</kbd> Plano</span>
          <span><kbd>K</kbd> Topspin</span>
          <span><kbd>S+K</kbd> Slice</span>
          <span><kbd>L</kbd> Globo</span>
          <span><kbd>S+L</kbd> Dejada</span>
          <span><kbd>E</kbd> Estirada</span>
          <span><kbd>ESPACIO</kbd> Especial</span>
          <span><kbd>Q</kbd> Orden/S&amp;V</span>
          <span><kbd>C</kbd> Ojo de Halcón</span>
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
    this.floatWrap = q('floatWrap');
    this.floatRingGood = q('floatRingGood') as unknown as SVGCircleElement;
    this.floatRingPerf = q('floatRingPerf') as unknown as SVGCircleElement;
    this.floatRingDot = q('floatRingDot') as unknown as SVGCircleElement;
    this.floatRingLabel = q('floatRingLabel');
    this.floatRingQuality = q('floatRingQuality');
    this.floatStamFill = q('floatStamFill');
    this.floatStamWrap = q('floatStamWrap');
    this.controlsHintEl = q('controlsHint');
    this.pauseBtn = q('pauseBtn');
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

  private actualizarGuiaMando(conectado: boolean): void {
    if (conectado === this.lastGamepadMode) return;
    this.lastGamepadMode = conectado;
    if (conectado) {
      this.controlsHintEl.innerHTML = `
        <span><kbd>STICK</kbd> Mover</span>
        <span><kbd>RT/LT</kbd> Sprint</span>
        <span><kbd>A</kbd> Plano/Smash</span>
        <span><kbd>B</kbd> Topspin</span>
        <span><kbd>↓+B</kbd> Slice</span>
        <span><kbd>Y</kbd> Globo</span>
        <span><kbd>↓+Y</kbd> Dejada</span>
        <span><kbd>RB</kbd> Estirada</span>
        <span><kbd>LB</kbd> Especial</span>
        <span><kbd>SELECT</kbd> Orden/S&amp;V</span>
        <span><kbd>D-PAD →</kbd> Halcón</span>
      `;
    } else {
      this.controlsHintEl.innerHTML = `
        <span><kbd>WASD</kbd> Mover</span>
        <span><kbd>SHIFT</kbd> Sprint</span>
        <span><kbd>J</kbd> Plano</span>
        <span><kbd>K</kbd> Topspin</span>
        <span><kbd>S+K</kbd> Slice</span>
        <span><kbd>L</kbd> Globo</span>
        <span><kbd>S+L</kbd> Dejada</span>
        <span><kbd>E</kbd> Estirada</span>
        <span><kbd>ESPACIO</kbd> Especial</span>
        <span><kbd>Q</kbd> Orden/S&amp;V</span>
        <span><kbd>C</kbd> Ojo de Halcón</span>
      `;
    }
  }

  update(
    match: TennisMatch,
    dt: number,
    opts: {
      muted: boolean;
      camera: CameraMode;
      gamepadConnected?: boolean;
      humanScreen?: PantallaPunto;
    },
  ): void {
    if (!this.built) return;
    this.calloutTimer = Math.max(0, this.calloutTimer - dt);
    const gamepad = Boolean(opts.gamepadConnected);
    this.actualizarGuiaMando(gamepad);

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
    this.chalBtn.textContent = `${gamepad ? 'A' : 'C'} · Retar`;
    this.camBtn.textContent = `${gamepad ? 'L3' : 'V'} · ${camLabel[opts.camera]}`;
    this.muteBtn.textContent = opts.muted ? 'M · Silencio' : 'M · Audio';
    this.pauseBtn.textContent = gamepad ? 'START · Pausa' : 'ESC · Pausa';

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

    // Timing meter (barra clásica oculta; el medidor visible es el anillo sobre la cabeza)
    const tm = match.timingHud;
    this.timingWrap.classList.toggle('visible', false);
    if (tm.visible) {
      this.timingLabel.textContent = tm.label;
      this.timingGood.style.left = `${tm.goodStart * 100}%`;
      this.timingGood.style.width = `${(tm.goodEnd - tm.goodStart) * 100}%`;
      this.timingPerf.style.left = `${tm.perfectStart * 100}%`;
      this.timingPerf.style.width = `${(tm.perfectEnd - tm.perfectStart) * 100}%`;
      this.timingCursor.style.left = `${tm.cursor * 100}%`;
      this.floatData = {
        cursor: tm.cursor,
        goodStart: tm.goodStart,
        goodEnd: tm.goodEnd,
        perfectStart: tm.perfectStart,
        perfectEnd: tm.perfectEnd,
        label: tm.label,
        quality: tm.quality,
      };
      this.floatHoldTimer = 0.32;
    } else {
      this.floatHoldTimer = Math.max(0, this.floatHoldTimer - dt);
    }

    // Medidor flotante transparente sobre la cabeza del jugador
    const anclaje = opts.humanScreen;
    const mostrarFlotante = Boolean(anclaje?.visible) && (tm.visible || this.floatHoldTimer > 0);
    this.floatWrap.classList.toggle('visible', mostrarFlotante && Boolean(this.floatData));
    this.floatWrap.classList.toggle('timing-on', tm.visible);
    if (anclaje) {
      this.floatWrap.style.left = `${Math.round(anclaje.x)}px`;
      this.floatWrap.style.top = `${Math.round(anclaje.y)}px`;
    }
    if (this.floatData) {
      const d = this.floatData;
      const goodLen = Math.max(0, d.goodEnd - d.goodStart);
      const perfLen = Math.max(0, d.perfectEnd - d.perfectStart);
      this.floatRingGood.setAttribute('stroke-dasharray', `${goodLen * 100} ${100 - goodLen * 100}`);
      this.floatRingGood.setAttribute('stroke-dashoffset', `${-d.goodStart * 100}`);
      this.floatRingPerf.setAttribute('stroke-dasharray', `${perfLen * 100} ${100 - perfLen * 100}`);
      this.floatRingPerf.setAttribute('stroke-dashoffset', `${-d.perfectStart * 100}`);
      const angulo = ((135 + d.cursor * 270) * Math.PI) / 180;
      this.floatRingDot.setAttribute('cx', String(50 + Math.cos(angulo) * 39));
      this.floatRingDot.setAttribute('cy', String(50 + Math.sin(angulo) * 39));
      this.floatRingLabel.textContent = d.label;
      const qInfo = CALIDADES_RING[d.quality] ?? CALIDADES_RING.perfecto;
      const esperandoLanzamiento = d.label.includes('MANTÉN');
      this.floatRingQuality.textContent = esperandoLanzamiento ? 'LISTO' : qInfo.texto;
      this.floatWrap.dataset.quality = esperandoLanzamiento ? 'perfecto' : qInfo.clase;
      this.floatWrap.classList.toggle(
        'flash',
        tm.visible && d.quality === 'perfecto' && !esperandoLanzamiento,
      );
    }
    if (human) {
      const stamPct = Math.max(0, Math.min(100, human.stamina));
      this.floatStamFill.style.width = `${stamPct}%`;
      this.floatStamWrap.classList.toggle('low', stamPct < ESTAMINA.UMBRAL_BAJO);
      this.floatStamWrap.classList.toggle('critical', stamPct < ESTAMINA.UMBRAL_CRITICO);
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
