import '@fontsource/rajdhani/500.css';
import '@fontsource/rajdhani/600.css';
import '@fontsource/rajdhani/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/700.css';

import './styles/tokens.css';
import './styles/style.css';
import './styles/menus.css';

import {
  applyTournamentMatchResult,
  buildDemoMatchConfig,
  buildTournamentMatchConfig,
  buyOrEquipRacket,
  createNewCareer,
  deleteCareer,
  getQuickMatchConfig,
  hireCoach,
  loadCareer,
  recordDrillScore,
  restWeek,
  saveCareer,
  startTournament,
  upgradeStat,
  usePhysio,
} from './career/carrera';
import { defaultSettings, GameSettingsSchema } from './career/schemas';
import { ProceduralAudioEngine } from './core/audio';
import { SETTINGS_KEY } from './core/constants';
import { InputManager } from './core/input';
import { TennisMatch } from './engine/partido';
import { Renderer3D } from './render/renderer3d';
import type {
  CameraMode,
  CareerSave,
  DrillId,
  GameSettings,
  MatchConfig,
  ScreenId,
} from './types/game';
import { DrillRunner } from './ui/drills';
import { MatchHUD } from './ui/hud';
import { ScreenManager, type ScreenActions, type UIState } from './ui/pantallas';

function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaultSettings();
    const parsed = GameSettingsSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : defaultSettings();
  } catch {
    return defaultSettings();
  }
}

function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

class ArcadeTennisApp {
  private readonly viewportEl = document.getElementById('viewport-3d')!;
  private readonly fallbackCanvas = document.getElementById('fallback-2d') as HTMLCanvasElement;
  private readonly hudRoot = document.getElementById('hud-root')!;
  private readonly uiRoot = document.getElementById('ui-root')!;
  private readonly toastRoot = document.getElementById('toast-root')!;

  private readonly audio = new ProceduralAudioEngine();
  private readonly input = new InputManager();
  private readonly hud = new MatchHUD(this.hudRoot);
  private readonly screens = new ScreenManager(this.uiRoot);
  private readonly renderer: Renderer3D;
  private readonly drillRunner: DrillRunner;

  private settings: GameSettings = loadSettings();
  private career: CareerSave | null = loadCareer();
  private demoMatch: TennisMatch = new TennisMatch(buildDemoMatchConfig());
  private activeMatch: TennisMatch | null = null;
  private activeMatchConfig: MatchConfig | null = null;
  private paused = false;
  private lastTs = 0;
  private uiState: UIState;
  private readonly actions: ScreenActions;

  constructor() {
    this.renderer = new Renderer3D(this.viewportEl, this.fallbackCanvas, 'dura');
    this.renderer.setQuality(this.settings.quality);
    this.renderer.setCameraMode(this.settings.camera);
    this.audio.setVolumes(
      this.settings.masterVol,
      this.settings.sfxVol,
      this.settings.crowdVol,
      this.settings.uiVol,
      this.settings.muted,
    );
    this.input.setGamepadEnabled(this.settings.gamepadEnabled);
    this.input.attach(this.viewportEl);

    this.uiState = {
      screen: 'principal',
      career: this.career,
      settings: this.settings,
      quickDraft: {
        opponentPresetId: 'preset_marco',
        surface: 'dura',
        difficulty: 'pro',
        formatId: 'pro',
        mode: 'singles',
      },
      inspectPlayerId: null,
      rankingSearch: '',
      rankingStyleFilter: 'all',
      rankingSurfaceFilter: 'all',
      lastSummary: null,
      inActiveMatch: false,
      gamepadName: '',
    };

    this.drillRunner = new DrillRunner(
      this.uiRoot,
      (res) => {
        this.audio.playCall(res.isRecord ? 'win' : 'in');
        const info = recordDrillScore(this.career, res.drillId, res.score);
        if (this.career) saveCareer(this.career);
        this.toast(
          `${res.isRecord ? '¡NUEVO RÉCORD!' : 'Entrenamiento completado'}: ${res.score} pts (combo x${Math.max(1, res.comboMax >= 8 ? 3 : res.comboMax >= 4 ? 2 : 1)})${info.bonusMoney > 0 ? ` · +${info.bonusMoney}€` : ''}`,
          'ok',
        );
        this.navigate('entrenar');
      },
      () => {
        this.navigate('entrenar');
      },
    );

    this.actions = {
      navigate: (screen) => this.navigate(screen),
      startQuickMatch: () => this.startQuickMatch(),
      updateQuickDraft: (patch) => {
        this.uiState.quickDraft = { ...this.uiState.quickDraft, ...patch };
        this.renderUI();
      },
      createCareer: (payload) => {
        this.career = createNewCareer(payload);
        saveCareer(this.career);
        this.uiState.career = this.career;
        this.audio.playCall('win');
        this.toast(`¡Bienvenido al circuito, ${this.career.playerName}!`, 'ok');
        this.navigate('carrera');
      },
      deleteCareer: () => {
        deleteCareer();
        this.career = null;
        this.uiState.career = null;
        this.toast('Carrera reiniciada.', 'info');
        this.navigate('principal');
      },
      enterTournament: () => {
        const t = startTournament(this.career);
        if (!t) {
          this.toast('No se pudo inscribir en el torneo.', 'error');
          return;
        }
        saveCareer(this.career);
        this.audio.playUiClick('confirm');
        this.toast(`Cuadro sorteado para ${t.name}.`, 'ok');
        this.navigate('cuadro');
      },
      playTournamentMatch: () => {
        const cfg = buildTournamentMatchConfig(this.career);
        if (!cfg) {
          this.toast('No hay partido pendiente en el torneo.', 'error');
          return;
        }
        this.startMatch(cfg);
      },
      startExhibition: () => {
        const cfg = getQuickMatchConfig({
          career: this.career,
          opponentPresetId: 'preset_hugo',
          surface: this.career?.favSurface ?? 'tierra',
          difficulty: 'pro',
          formatId: 'rapido',
          mode: 'singles',
        });
        cfg.context = 'exhibition';
        this.startMatch(cfg);
      },
      restWeek: () => {
        if (restWeek(this.career)) {
          saveCareer(this.career);
          this.toast('Semana de descanso: +38% de energía.', 'ok');
          this.renderUI();
        }
      },
      usePhysio: () => {
        const res = usePhysio(this.career);
        if (res.ok) {
          saveCareer(this.career);
          this.audio.playUiClick('confirm');
          this.toast(res.message, 'ok');
        } else {
          this.audio.playUiClick('error');
          this.toast(res.message, 'error');
        }
        this.renderUI();
      },
      setPartner: (id) => {
        if (!this.career) return;
        this.career.preferredPartnerId = id || null;
        saveCareer(this.career);
        this.toast(id ? 'Compañero de dobles fijado.' : 'Compañero en modo automático.', 'ok');
        this.renderUI();
      },
      upgradeStat: (stat) => {
        const res = upgradeStat(this.career, stat);
        if (res.ok) {
          saveCareer(this.career);
          this.audio.playUiClick('confirm');
          this.toast(res.message, 'ok');
        } else {
          this.audio.playUiClick('error');
          this.toast(res.message, 'error');
        }
        this.renderUI();
      },
      buyOrEquipRacket: (id) => {
        const res = buyOrEquipRacket(this.career, id);
        if (res.ok) {
          saveCareer(this.career);
          this.audio.playUiClick('confirm');
          this.toast(res.message, 'ok');
        } else {
          this.audio.playUiClick('error');
          this.toast(res.message, 'error');
        }
        this.renderUI();
      },
      hireCoach: (id) => {
        const res = hireCoach(this.career, id);
        if (res.ok) {
          saveCareer(this.career);
          this.audio.playUiClick('confirm');
          this.toast(res.message, 'ok');
        } else {
          this.audio.playUiClick('error');
          this.toast(res.message, 'error');
        }
        this.renderUI();
      },
      launchDrill: (id: DrillId) => {
        this.hud.hide();
        this.drillRunner.start(id);
      },
      inspectPlayer: (id) => {
        this.uiState.inspectPlayerId = id;
      },
      setRankingSearch: (q) => {
        this.uiState.rankingSearch = q;
        this.renderUI();
      },
      setRankingStyleFilter: (f) => {
        this.uiState.rankingStyleFilter = f;
        this.renderUI();
      },
      setRankingSurfaceFilter: (f) => {
        this.uiState.rankingSurfaceFilter = f;
        this.renderUI();
      },
      updateSettings: (patch) => {
        this.settings = { ...this.settings, ...patch };
        this.uiState.settings = this.settings;
        saveSettings(this.settings);
        this.audio.setVolumes(
          this.settings.masterVol,
          this.settings.sfxVol,
          this.settings.crowdVol,
          this.settings.uiVol,
          this.settings.muted,
        );
        this.renderer.setQuality(this.settings.quality);
        this.renderer.setCameraMode(this.settings.camera);
        this.input.setGamepadEnabled(this.settings.gamepadEnabled);
        this.renderUI();
      },
      resumeMatch: () => {
        this.paused = false;
        this.screens.hide();
        this.hud.show();
        this.input.setMatchControlsEnabled(true);
      },
      restartMatch: () => {
        if (this.activeMatchConfig) {
          this.startMatch(structuredClone(this.activeMatchConfig));
        } else {
          this.startQuickMatch();
        }
      },
      quitMatchToMenu: () => {
        this.activeMatch = null;
        this.paused = false;
        this.uiState.inActiveMatch = false;
        this.hud.hide();
        this.navigate(this.career?.activeTournament ? 'carrera' : 'principal');
      },
      afterResultAction: () => {
        const wasCareer = this.uiState.lastSummary?.config.context === 'career';
        this.activeMatch = null;
        this.uiState.inActiveMatch = false;
        this.hud.hide();
        if (wasCareer && this.career) {
          this.navigate(this.career.activeTournament ? 'cuadro' : 'carrera');
        } else {
          this.navigate('principal');
        }
      },
    };

    this.hud.mount({
      onToggleCamera: () => this.cycleCamera(),
      onToggleMute: () => this.toggleMute(),
      onChallenge: () => {
        if (this.activeMatch?.triggerChallenge(0)) {
          this.audio.playCall('whistle');
        }
      },
      onPause: () => this.togglePause(),
    });
    this.hud.hide();

    // First user gesture unlocks Web Audio API
    const unlock = () => {
      this.audio.unlock();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);

    window.addEventListener('resize', () => this.renderer.resize());
    this.navigate('principal');

    this.lastTs = performance.now();
    requestAnimationFrame(this.loop);
  }

  private toast(msg: string, tone: 'ok' | 'error' | 'info' = 'info'): void {
    const el = document.createElement('div');
    el.className = `toast-item ${tone}`;
    el.textContent = msg;
    this.toastRoot.appendChild(el);
    window.setTimeout(() => el.remove(), 3400);
  }

  private navigate(screen: ScreenId): void {
    this.drillRunner.stop();
    this.audio.playUiClick('click');
    this.uiState.screen = screen;
    this.input.setMatchControlsEnabled(false);
    this.renderUI();
  }

  private renderUI(): void {
    this.screens.render(this.uiState, this.actions);
  }

  private startQuickMatch(): void {
    const d = this.uiState.quickDraft;
    const cfg = getQuickMatchConfig({
      career: this.career,
      opponentPresetId: d.opponentPresetId,
      surface: d.surface,
      difficulty: d.difficulty,
      formatId: d.formatId,
      mode: d.mode,
    });
    this.startMatch(cfg);
  }

  private startMatch(cfg: MatchConfig): void {
    this.audio.unlock();
    this.drillRunner.stop();
    this.activeMatchConfig = structuredClone(cfg);
    this.activeMatch = new TennisMatch(cfg);
    this.paused = false;
    this.uiState.inActiveMatch = true;
    this.screens.hide();
    this.hud.show();
    this.input.setMatchControlsEnabled(true);
    this.renderer.setSurface(cfg.surface);
    this.hud.showCallout(cfg.tournamentName ?? 'PARTIDO EN VIVO', cfg.format.label, 'lime', 1.6);
  }

  private cycleCamera(): void {
    const order: CameraMode[] = ['pro', 'broadcast', 'low'];
    const next = order[(order.indexOf(this.settings.camera) + 1) % order.length] ?? 'pro';
    this.settings.camera = next;
    saveSettings(this.settings);
    this.renderer.setCameraMode(next);
    this.toast(`Cámara: ${next.toUpperCase()}`, 'info');
  }

  private toggleMute(): void {
    this.settings.muted = !this.settings.muted;
    saveSettings(this.settings);
    this.audio.setVolumes(
      this.settings.masterVol,
      this.settings.sfxVol,
      this.settings.crowdVol,
      this.settings.uiVol,
      this.settings.muted,
    );
  }

  private togglePause(): void {
    if (!this.activeMatch || this.activeMatch.phase === 'match_over') return;
    this.paused = !this.paused;
    if (this.paused) {
      this.input.setMatchControlsEnabled(false);
      this.uiState.screen = 'pausa';
      this.renderUI();
    } else {
      this.actions.resumeMatch();
    }
  }

  private processMatchEvents(match: TennisMatch, silentAudio: boolean): void {
    const events = match.drainEvents();
    for (const ev of events) {
      if (ev.type === 'hit') {
        if (!silentAudio && ev.shot && ev.quality) {
          this.audio.playHit(ev.shot, ev.quality, ev.power ?? 1);
        }
        if (ev.quality === 'perfect' || ev.shot === 'special') {
          this.renderer.spawnImpactBurst(
            ev.x ?? 0,
            ev.y ?? 0,
            ev.z ?? 1,
            '#d6fe00',
            ev.shot === 'special' ? 24 : 14,
            ev.shot === 'special' ? 5.2 : 3.6,
          );
        }
      } else if (ev.type === 'bounce') {
        if (!silentAudio) this.audio.playBounce(match.config.surface, ev.speed ?? 12);
        this.renderer.spawnImpactBurst(ev.x ?? 0, ev.y ?? 0, 0.08, ev.color ?? '#bae6fd', 10, 2.5);
      } else if (ev.type === 'net') {
        if (!silentAudio) this.audio.playNet();
      } else if (ev.type === 'crowd') {
        this.renderer.triggerCrowd(ev.intensity ?? 0.5);
        if (!silentAudio) this.audio.playCrowdReaction(ev.intensity ?? 0.5);
      } else if (ev.type === 'call') {
        if (!silentAudio && ev.label) {
          this.hud.showCallout(ev.label, ev.sub ?? '', 'cyan', 1.15);
        }
      } else if (ev.type === 'point_end') {
        if (!silentAudio && ev.label) {
          const tone = ev.won === false ? 'danger' : ev.label === 'ACE' ? 'gold' : 'lime';
          this.hud.showCallout(ev.label, ev.sub ?? '', tone, 1.35);
          this.audio.playCall(ev.label === 'ACE' ? 'ace' : ev.won ? 'in' : 'out');
        }
      } else if (ev.type === 'hawkeye_start') {
        if (!silentAudio) this.audio.playCall('whistle');
      } else if (ev.type === 'hawkeye_verdict') {
        if (!silentAudio && ev.label) {
          this.hud.showCallout(
            ev.label,
            ev.sub ?? '',
            ev.label.startsWith('IN') ? 'lime' : 'danger',
            1.6,
          );
        }
      } else if (ev.type === 'match_end' && !silentAudio) {
        this.audio.playCall(ev.won ? 'win' : 'lose');
      }
    }
  }

  private readonly loop = (ts: number): void => {
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    const padInput = this.input.poll();
    this.uiState.gamepadName = padInput.gamepadConnected ? padInput.gamepadName : '';

    if (padInput.mutePressed) this.toggleMute();
    if (padInput.cameraPressed) this.cycleCamera();
    if (padInput.pausePressed && this.activeMatch) this.togglePause();

    if (this.activeMatch) {
      if (!this.paused) {
        this.activeMatch.step(dt, padInput);
        this.processMatchEvents(this.activeMatch, false);

        if (this.activeMatch.phase === 'match_over') {
          const summary = this.activeMatch.buildSummary();
          if (summary.config.context === 'career' && this.career) {
            const reward = applyTournamentMatchResult(
              this.career,
              summary.won,
              summary.scoreText,
              summary.stats.maxSpeedKmh,
            );
            if (reward) summary.rewardInfo = reward;
            saveCareer(this.career);
          }
          this.uiState.lastSummary = summary;
          this.hud.hide();
          this.activeMatch = null;
          this.navigate('resultado');
        }
      }
      if (this.activeMatch) {
        this.hud.update(this.activeMatch, dt, {
          muted: this.settings.muted,
          camera: this.settings.camera,
        });
        this.renderer.render(this.activeMatch, dt, false);
      } else {
        this.renderer.render(this.demoMatch, dt, true);
      }
    } else {
      // Live AI vs AI 3D demo running behind ALL menus
      const neutralInput = {
        moveX: 0,
        moveY: 0,
        sprint: false,
        downHeld: false,
        flatHeld: false,
        topspinHeld: false,
        lobHeld: false,
        specialPressed: false,
        divePressed: false,
        orderPressed: false,
        cameraPressed: false,
        challengePressed: false,
        mutePressed: false,
        pausePressed: false,
        flatReleased: false,
        topspinReleased: false,
        lobReleased: false,
        anyConfirmPressed: false,
        gamepadConnected: false,
        gamepadName: '',
      };
      this.demoMatch.step(dt, neutralInput);
      this.processMatchEvents(this.demoMatch, true);
      if (this.demoMatch.phase === 'match_over') {
        this.demoMatch = new TennisMatch(buildDemoMatchConfig());
      }
      this.renderer.render(this.demoMatch, dt, true);
    }

    requestAnimationFrame(this.loop);
  };
}

new ArcadeTennisApp();
