import { COURT, ESTAMINA, SURFACES } from '../core/constants';
import type { TennisMatch } from '../engine/partido';
import { formatTennisPoints } from '../engine/partido';
import type { CameraMode, TimingQuality } from '../types/game';

const ETIQUETAS_TIMING: Record<TimingQuality, { clase: string; texto: string }> = {
  muy_temprano: { clase: 'muy-temprano', texto: 'TEMPRANO' },
  temprano: { clase: 'temprano', texto: 'BIEN · TEMPRANO' },
  perfecto: { clase: 'perfecto', texto: 'PERFECTO' },
  tarde: { clase: 'tarde', texto: 'BIEN · TARDE' },
  muy_tarde: { clase: 'muy-tarde', texto: 'TARDE' },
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
  private timingTrail!: HTMLElement;
  private timingQuality!: HTMLElement;
  private controlsHintEl!: HTMLElement;
  private estadoMando!: HTMLElement;
  private pauseBtn!: HTMLButtonElement;
  private ultimoCursorTiming = 0.5;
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
        <div class="hud-mando-estado" data-ref="estadoMando" aria-live="polite">
          <span class="hud-mando-luz"></span><span data-ref="etiquetaMando">Sin mando</span>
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
        <div class="timing-meter-heading">
          <div class="timing-label" data-ref="timingLabel">TIMING DE GOLPE</div>
          <strong class="timing-quality" data-ref="timingQuality">PREPARADO</strong>
        </div>
        <div class="timing-bar" aria-hidden="true">
          <div class="timing-bar-gradient"></div>
          <div class="timing-zone-good" data-ref="timingGood"></div>
          <div class="timing-zone-perfect" data-ref="timingPerf"></div>
          <div class="timing-trail" data-ref="timingTrail"></div>
          <div class="timing-cursor" data-ref="timingCursor"></div>
          <div class="timing-tick" style="left:25%"></div>
          <div class="timing-tick" style="left:50%"></div>
          <div class="timing-tick" style="left:75%"></div>
        </div>
        <div class="timing-meter-legend">
          <span>PRONTO</span><span class="timing-perfect-caption">VENTANA ÓPTIMA</span><span>TARDE</span>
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
    this.timingTrail = q('timingTrail');
    this.timingQuality = q('timingQuality');
    this.controlsHintEl = q('controlsHint');
    this.estadoMando = q('estadoMando');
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
        <span><kbd>R3</kbd> Ojo de Halcón</span>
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
      mandoConectado?: boolean;
      nombreMando?: string;
    },
  ): void {
    if (!this.built) return;
    this.calloutTimer = Math.max(0, this.calloutTimer - dt);
    const mandoConectado = Boolean(opts.mandoConectado);
    this.actualizarGuiaMando(mandoConectado);
    this.estadoMando.classList.toggle('connected', mandoConectado);
    const etiquetaMando = this.estadoMando.querySelector('[data-ref="etiquetaMando"]');
    if (etiquetaMando) {
      etiquetaMando.textContent = mandoConectado
        ? `Mando · ${opts.nombreMando || 'Conectado'}`
        : 'Sin mando';
    }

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
      pro: 'Broadcast',
      broadcast: 'Táctica',
      low: 'Cercana',
    };
    this.chalBtn.textContent = `${mandoConectado ? 'R3' : 'C'} · Retar`;
    this.camBtn.textContent = `${mandoConectado ? 'L3' : 'V'} · ${camLabel[opts.camera]}`;
    this.muteBtn.textContent = opts.muted ? 'M · Silencio' : 'M · Audio';
    this.pauseBtn.textContent = mandoConectado ? 'START · Pausa' : 'ESC · Pausa';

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

    // El anillo de saque vive en el mundo 3D; el medidor horizontal es solo de peloteo.
    const tm = match.timingHud;
    const mostrarTimingPeloteo = match.phase === 'rally' && tm.visible;
    this.timingWrap.classList.toggle('visible', mostrarTimingPeloteo);
    if (mostrarTimingPeloteo) {
      this.timingLabel.textContent = tm.label;
      this.timingGood.style.left = `${tm.goodStart * 100}%`;
      this.timingGood.style.width = `${(tm.goodEnd - tm.goodStart) * 100}%`;
      this.timingPerf.style.left = `${tm.perfectStart * 100}%`;
      this.timingPerf.style.width = `${(tm.perfectEnd - tm.perfectStart) * 100}%`;
      const cursor = Math.max(0, Math.min(1, tm.cursor));
      const cursorPct = cursor * 100;
      const prevPct = this.ultimoCursorTiming * 100;
      this.timingCursor.style.left = `${cursorPct}%`;
      this.timingTrail.style.left = `${Math.min(cursorPct, prevPct)}%`;
      this.timingTrail.style.width = `${Math.abs(cursorPct - prevPct)}%`;
      this.ultimoCursorTiming = cursor;
      const etiqueta = ETIQUETAS_TIMING[tm.quality] ?? ETIQUETAS_TIMING.perfecto;
      this.timingQuality.textContent = etiqueta.texto;
      this.timingWrap.dataset.quality = etiqueta.clase;
    } else {
      this.ultimoCursorTiming = 0.5;
      this.timingTrail.style.width = '0%';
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
