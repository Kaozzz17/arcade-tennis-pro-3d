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
import { ClienteRedP2P } from './core/red';
import type { ErrorRed } from './core/red';
import { formatScoreSummary, TennisMatch } from './engine/partido';
import type { MatchEvent } from './engine/partido';
import {
  aplicarSnapshotPartido,
  crearRngSemilla,
  crearSnapshotPartido,
  espejarSnapshotPartido,
  sinBordesEntrada,
} from './engine/sincronizacion';
import { Renderer3D } from './render/renderer3d';
import type {
  CameraMode,
  CareerSave,
  ConfigSalaP2P,
  DrillId,
  EstadoRedP2P,
  EventoRed,
  GameInputState,
  GameSettings,
  MatchConfig,
  MensajeEstadoPartido,
  MensajeRed,
  RolRed,
  ScreenId,
  SnapshotPartido,
} from './types/game';
import { DrillRunner } from './ui/drills';
import { MatchHUD } from './ui/hud';
import {
  ScreenManager,
  type MultiplayerUIState,
  type ScreenActions,
  type UIState,
} from './ui/pantallas';

function crearEntradaNeutral(): GameInputState {
  return {
    moveX: 0,
    moveY: 0,
    sprint: false,
    downHeld: false,
    flatHeld: false,
    topspinHeld: false,
    sliceHeld: false,
    lobHeld: false,
    flatPressed: false,
    topspinPressed: false,
    slicePressed: false,
    lobPressed: false,
    specialPressed: false,
    divePressed: false,
    orderPressed: false,
    cameraPressed: false,
    challengePressed: false,
    mutePressed: false,
    pausePressed: false,
    flatReleased: false,
    topspinReleased: false,
    sliceReleased: false,
    lobReleased: false,
    anyConfirmPressed: false,
    gamepadConnected: false,
    gamepadName: '',
  };
}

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
  private readonly red: ClienteRedP2P;

  private readonly intervaloSnapshot = 0.04;
  private mpSala: ConfigSalaP2P = {
    superficie: 'dura',
    formatoId: 'pro',
    nombreHost: 'HOST',
    nombreInvitado: 'INVITADO',
  };
  private mpInputRemoto: GameInputState | null = null;
  private mpUltimaSecuenciaInput = 0;
  private mpSecuenciaEnvioInput = 0;
  private mpSecuenciaSnapshot = 0;
  private mpAcumSnapshot = 0;
  private mpEventosPendientes: EventoRed[] = [];
  private mpSnapshotPrevio: SnapshotPartido | null = null;
  private mpSnapshotActual: SnapshotPartido | null = null;
  private mpTiempoSnapshotActual = 0;
  private mpFinalizarInvitadoPendiente = false;
  private mpLimpiandoRed = false;
  private mpSolicitudChallengeInvitado = false;
  private menuPadX = 0;
  private menuPadY = 0;
  private menuPadConfirm = false;
  private ultimoHoverUi = 0;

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
      red: {
        rol: 'host',
        estado: 'desconectado',
        codigoInvitacion: '',
        codigoRespuesta: '',
        error: null,
        latenciaMs: null,
        rivalConectado: false,
      },
      multijugador: {
        nombreLocal: this.career?.playerName ?? '',
        superficie: 'dura',
        formatoId: 'pro',
        modo: 'singles',
        codigoInvitacion: '',
        codigoRespuesta: '',
        listoLocal: false,
        listoRival: false,
        rivalNombre: '',
        mensajeDesconexion: '',
      },
    };

    this.red = new ClienteRedP2P({
      onEstado: (estado) => this.alCambiarEstadoRed(estado),
      onMensaje: (mensaje) => this.alRecibirMensajeRed(mensaje),
      onError: (error) => this.alErrorRed(error),
      onDesconexion: () => this.alDesconectarseRival(),
    });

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
        if (this.activeMatchConfig?.context === 'multijugador') {
          this.salirDeMultijugador();
          this.activeMatchConfig = null;
          this.toast('Para la revancha P2P crea una nueva sala.', 'info');
          this.navigate('multijugador');
          return;
        }
        if (this.activeMatchConfig) {
          this.startMatch(structuredClone(this.activeMatchConfig));
        } else {
          this.startQuickMatch();
        }
      },
      quitMatchToMenu: () => {
        const eraMultijugador = this.activeMatchConfig?.context === 'multijugador';
        if (eraMultijugador) {
          this.limpiarRedYEstadoMp();
          this.activeMatchConfig = null;
        }
        this.activeMatch = null;
        this.paused = false;
        this.uiState.inActiveMatch = false;
        this.hud.hide();
        this.navigate(this.career?.activeTournament ? 'carrera' : 'principal');
      },
      afterResultAction: () => {
        const wasCareer = this.uiState.lastSummary?.config.context === 'career';
        const wasMultiplayer = this.uiState.lastSummary?.config.context === 'multijugador';
        this.activeMatch = null;
        this.uiState.inActiveMatch = false;
        this.hud.hide();
        if (wasMultiplayer) {
          this.limpiarRedYEstadoMp();
          this.activeMatchConfig = null;
          this.navigate('principal');
        } else if (wasCareer && this.career) {
          this.navigate(this.career.activeTournament ? 'cuadro' : 'carrera');
        } else {
          this.navigate('principal');
        }
      },
      setMpDraft: (patch) => this.actualizarDraftMp(patch),
      setMpConfig: (patch) => this.configurarSalaMp(patch),
      entrarComoHost: () => this.entrarComoHost(),
      entrarComoInvitado: () => this.entrarComoInvitado(),
      crearSalaHost: () => {
        void this.crearSalaHostMp();
      },
      conectarRespuestaHost: () => {
        void this.conectarHostMp();
      },
      generarRespuestaInvitado: () => {
        void this.generarRespuestaInvitadoMp();
      },
      copiarCodigoMp: (campo) => this.copiarCodigoMp(campo),
      alternarListoMp: () => this.alternarListoMp(),
      iniciarPartidoMp: () => this.iniciarPartidoMp(),
      desconectarMp: () => {
        this.salirDeMultijugador();
        this.navigate('multijugador');
      },
      volverAlMenuDesdeMp: () => {
        this.limpiarRedYEstadoMp();
        this.activeMatchConfig = null;
        this.uiState.multijugador.mensajeDesconexion = '';
        this.navigate('principal');
      },
      irAlHubMp: () => {
        this.limpiarRedYEstadoMp();
        this.activeMatchConfig = null;
        this.uiState.multijugador.mensajeDesconexion = '';
        this.navigate('multijugador');
      },
    };

    this.hud.mount({
      onToggleCamera: () => this.cycleCamera(),
      onToggleMute: () => this.toggleMute(),
      onChallenge: () => {
        if (
          this.activeMatchConfig?.context === 'multijugador' &&
          this.uiState.red.rol === 'invitado'
        ) {
          this.mpSolicitudChallengeInvitado = true;
          return;
        }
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
    // Navegación de menús con teclado (flechas) y sonido hover/click.
    window.addEventListener('keydown', (e) => {
      if (this.activeMatch) return;
      const objetivo = e.target;
      if (
        objetivo instanceof HTMLInputElement ||
        objetivo instanceof HTMLSelectElement ||
        objetivo instanceof HTMLTextAreaElement ||
        (objetivo instanceof HTMLElement && objetivo.isContentEditable)
      ) {
        return;
      }
      const teclas = ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'];
      if (!teclas.includes(e.key)) return;
      const dir = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1;
      if (this.moverFocoMenu(dir)) e.preventDefault();
    });
    this.uiRoot.addEventListener('pointerover', (e) => {
      const objetivo = e.target;
      if (!(objetivo instanceof Element)) return;
      if (!objetivo.closest('button, .card.clickable, [data-nav]')) return;
      const ahora = performance.now();
      if (ahora - this.ultimoHoverUi < 70) return;
      this.ultimoHoverUi = ahora;
      this.audio.playUiClick('hover');
    });
    this.uiRoot.addEventListener('click', (e) => {
      const objetivo = e.target;
      if (!(objetivo instanceof Element)) return;
      if (objetivo.closest('button, .card.clickable, [data-nav]')) {
        this.audio.playUiClick('click');
      }
    });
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
    const activoAntes = document.activeElement;
    const refActivo =
      activoAntes instanceof HTMLElement && this.uiRoot.contains(activoAntes)
        ? activoAntes.dataset.ref
        : undefined;
    const seleccionInicio = activoAntes instanceof HTMLInputElement ? activoAntes.selectionStart : null;
    const seleccionFin = activoAntes instanceof HTMLInputElement ? activoAntes.selectionEnd : null;

    this.screens.render(this.uiState, this.actions);

    if (refActivo) {
      const restaurado = this.uiRoot.querySelector<HTMLElement>(`[data-ref="${refActivo}"]`);
      if (restaurado) {
        restaurado.focus({ preventScroll: true });
        if (restaurado instanceof HTMLInputElement) {
          const fin = seleccionFin ?? restaurado.value.length;
          try {
            restaurado.setSelectionRange(seleccionInicio ?? fin, fin);
          } catch {
            // Algunos tipos de input (number, etc.) no soportan setSelectionRange.
          }
        }
        return;
      }
    }
    if (!this.activeMatch && this.uiState.screen !== 'resultado') {
      const activo = document.activeElement;
      if (!activo || activo === document.body || !this.uiRoot.contains(activo)) {
        this.enfocarPrimeroMenu();
      }
    }
  }

  private elementosMenu(): HTMLElement[] {
    return Array.from(
      this.uiRoot.querySelectorAll<HTMLElement>(
        'button:not(:disabled), .card.clickable, [data-nav]:not(:disabled)',
      ),
    ).filter((el) => !el.hasAttribute('disabled') && el.offsetParent !== null);
  }

  private enfocarPrimeroMenu(): void {
    const els = this.elementosMenu();
    els[0]?.focus({ preventScroll: true });
  }

  private moverFocoMenu(dir: number): boolean {
    const els = this.elementosMenu();
    if (els.length === 0) return false;
    const actual = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    let idx = actual ? els.indexOf(actual) : -1;
    if (idx < 0) idx = dir > 0 ? 0 : els.length - 1;
    else idx = (idx + dir + els.length) % els.length;
    els[idx]?.focus({ preventScroll: true });
    this.audio.playUiClick('hover');
    return true;
  }

  private navegarMenuConMando(padInput: GameInputState): void {
    if (!padInput.gamepadConnected || this.activeMatch) return;
    const objetivo = document.activeElement;
    if (
      objetivo instanceof HTMLInputElement ||
      objetivo instanceof HTMLSelectElement ||
      objetivo instanceof HTMLTextAreaElement
    ) {
      return;
    }
    const axisY = Math.abs(padInput.moveY) > 0.55 ? Math.sign(padInput.moveY) : 0;
    const axisX = Math.abs(padInput.moveX) > 0.55 ? Math.sign(padInput.moveX) : 0;
    if (axisY !== this.menuPadY) {
      if (axisY !== 0) this.moverFocoMenu(axisY);
      this.menuPadY = axisY;
    }
    if (axisX !== this.menuPadX) {
      if (axisX !== 0) this.moverFocoMenu(axisX);
      this.menuPadX = axisX;
    }
    const confirmar = Boolean(padInput.anyConfirmPressed);
    if (confirmar && !this.menuPadConfirm) {
      const els = this.elementosMenu();
      const activo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (activo && els.includes(activo)) {
        activo.click();
      } else if (els[0]) {
        els[0].focus({ preventScroll: true });
      }
    }
    this.menuPadConfirm = confirmar;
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
    if (this.activeMatchConfig?.context === 'multijugador') {
      this.toast('La pausa no está disponible en partidas multijugador P2P.', 'info');
      return;
    }
    this.paused = !this.paused;
    if (this.paused) {
      this.input.setMatchControlsEnabled(false);
      this.uiState.screen = 'pausa';
      this.renderUI();
    } else {
      this.actions.resumeMatch();
    }
  }

  private processMatchEvents(match: TennisMatch, silentAudio: boolean): MatchEvent[] {
    const events = match.drainEvents();
    this.procesarEventosMatch(events, silentAudio);
    return events;
  }

  private procesarEventosMatch(
    events: readonly (MatchEvent | EventoRed)[],
    silentAudio: boolean,
  ): void {
    const superficie = this.activeMatch?.config.surface ?? this.demoMatch.config.surface;
    for (const ev of events) {
      if (ev.type === 'hit') {
        const calidad = ev.quality ?? 'perfecto';
        if (!silentAudio && ev.shot && ev.quality) {
          this.audio.playHit(ev.shot, ev.quality, ev.power ?? 1);
        }
        // Feedback visual de color según la calidad del golpe/saque.
        const colorImpacto =
          calidad === 'perfecto'
            ? '#4ade80'
            : calidad === 'temprano' || calidad === 'tarde'
              ? '#facc15'
              : '#ff4d4d';
        const esMalo = calidad === 'muy_temprano' || calidad === 'muy_tarde';
        this.renderer.spawnImpactBurst(
          ev.x ?? 0,
          ev.y ?? 0,
          ev.z ?? 1,
          colorImpacto,
          ev.shot === 'special' ? 24 : calidad === 'perfecto' ? 16 : esMalo ? 6 : 10,
          ev.shot === 'special' ? 5.2 : calidad === 'perfecto' ? 4.2 : esMalo ? 2.2 : 3.0,
        );
      } else if (ev.type === 'bounce') {
        if (!silentAudio) this.audio.playBounce(superficie, ev.speed ?? 12);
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

  /* ==================== MULTIJUGADOR P2P ==================== */

  private pantallaMpVisible(): boolean {
    if (this.uiState.inActiveMatch || this.activeMatch) return false;
    const s = this.uiState.screen;
    return (
      s === 'multijugador' ||
      s === 'multijugador_host' ||
      s === 'multijugador_unir' ||
      s === 'multijugador_lobby' ||
      s === 'multijugador_desconectado'
    );
  }

  private actualizarDraftMp(patch: Partial<MultiplayerUIState>): void {
    this.uiState.multijugador = { ...this.uiState.multijugador, ...patch };
  }

  private limpiarRedYEstadoMp(): void {
    this.mpLimpiandoRed = true;
    this.red.desconectar();
    this.mpLimpiandoRed = false;
    this.uiState.red = this.red.obtenerEstado();
    this.uiState.multijugador.listoLocal = false;
    this.uiState.multijugador.listoRival = false;
    this.uiState.multijugador.codigoInvitacion = '';
    this.uiState.multijugador.codigoRespuesta = '';
    this.uiState.multijugador.rivalNombre = '';
    this.mpInputRemoto = null;
    this.mpUltimaSecuenciaInput = 0;
    this.mpSecuenciaEnvioInput = 0;
    this.mpSecuenciaSnapshot = 0;
    this.mpAcumSnapshot = 0;
    this.mpEventosPendientes = [];
    this.mpSnapshotPrevio = null;
    this.mpSnapshotActual = null;
    this.mpFinalizarInvitadoPendiente = false;
    this.mpSolicitudChallengeInvitado = false;
  }

  private salirDeMultijugador(): void {
    if (this.activeMatchConfig?.context === 'multijugador') {
      this.activeMatch = null;
      this.activeMatchConfig = null;
      this.paused = false;
      this.uiState.inActiveMatch = false;
      this.hud.hide();
      this.input.setMatchControlsEnabled(false);
    }
    this.limpiarRedYEstadoMp();
  }

  private entrarComoHost(): void {
    this.limpiarRedYEstadoMp();
    this.uiState.multijugador.codigoInvitacion = '';
    this.uiState.multijugador.codigoRespuesta = '';
    this.uiState.multijugador.listoLocal = false;
    this.uiState.multijugador.listoRival = false;
    this.uiState.multijugador.mensajeDesconexion = '';
    this.uiState.red = { ...this.red.obtenerEstado(), rol: 'host' };
    this.navigate('multijugador_host');
  }

  private entrarComoInvitado(): void {
    this.limpiarRedYEstadoMp();
    this.uiState.multijugador.codigoInvitacion = '';
    this.uiState.multijugador.codigoRespuesta = '';
    this.uiState.multijugador.listoLocal = false;
    this.uiState.multijugador.listoRival = false;
    this.uiState.multijugador.mensajeDesconexion = '';
    this.uiState.red = { ...this.red.obtenerEstado(), rol: 'invitado' };
    this.navigate('multijugador_unir');
  }

  private configurarSalaMp(
    patch: Partial<Pick<MultiplayerUIState, 'superficie' | 'formatoId' | 'modo'>>,
  ): void {
    const estado = this.uiState.red.estado;
    if (estado !== 'desconectado' && estado !== 'error') {
      this.limpiarRedYEstadoMp();
    }
    this.uiState.multijugador = { ...this.uiState.multijugador, ...patch };
    this.renderUI();
  }

  private async crearSalaHostMp(): Promise<void> {
    const estado = this.uiState.red.estado;
    if (estado === 'generando_codigo' || estado === 'conectando' || estado === 'conectado') {
      return;
    }
    const d = this.uiState.multijugador;
    const nombreHost = d.nombreLocal.trim() || 'HOST';
    this.mpSala = {
      superficie: d.superficie,
      formatoId: d.formatoId,
      modo: d.modo,
      nombreHost,
      nombreInvitado: 'INVITADO',
    };
    this.uiState.multijugador.listoLocal = false;
    this.uiState.multijugador.listoRival = false;
    this.uiState.multijugador.codigoRespuesta = '';
    try {
      await this.red.crearSalaHost(nombreHost, this.mpSala);
    } catch {
      // ErrorRed ya notificado en onError/onEstado
    }
  }

  private async conectarHostMp(): Promise<void> {
    const codigo = this.uiState.multijugador.codigoRespuesta.trim();
    if (!codigo) {
      this.toast('Pega primero el código de respuesta del Invitado.', 'error');
      return;
    }
    if (!this.uiState.red.codigoInvitacion) {
      this.toast('Genera primero un código de invitación.', 'error');
      return;
    }
    try {
      await this.red.conectarRespuestaHost(codigo);
    } catch {
      // ErrorRed ya notificado en onError/onEstado
    }
  }

  private async generarRespuestaInvitadoMp(): Promise<void> {
    const estado = this.uiState.red.estado;
    if (estado === 'generando_codigo' || estado === 'conectando' || estado === 'conectado') {
      return;
    }
    const d = this.uiState.multijugador;
    const codigo = d.codigoInvitacion.trim();
    if (!codigo) {
      this.toast('Pega primero el código de invitación del Host.', 'error');
      return;
    }
    this.uiState.multijugador.listoLocal = false;
    this.uiState.multijugador.listoRival = false;
    try {
      await this.red.unirseSalaInvitado(codigo, d.nombreLocal.trim() || 'INVITADO');
    } catch {
      // ErrorRed ya notificado en onError/onEstado
    }
  }

  private copiarCodigoMp(campo: 'invitacion' | 'respuesta'): void {
    const texto =
      campo === 'invitacion'
        ? this.uiState.red.codigoInvitacion
        : this.uiState.red.codigoRespuesta;
    const etiqueta = campo === 'invitacion' ? 'Código de invitación' : 'Código de respuesta';
    void this.copiarAlPortapapeles(texto, etiqueta);
  }

  private async copiarAlPortapapeles(texto: string, etiqueta: string): Promise<void> {
    if (!texto) {
      this.toast('No hay ningún código para copiar.', 'info');
      return;
    }
    try {
      await navigator.clipboard.writeText(texto);
      this.toast(`${etiqueta} copiado al portapapeles.`, 'ok');
      return;
    } catch {
      // Fallback para contextos sin permisos de Clipboard API
    }
    try {
      const area = document.createElement('textarea');
      area.value = texto;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      if (!ok) throw new Error('copy');
      this.toast(`${etiqueta} copiado al portapapeles.`, 'ok');
    } catch {
      this.toast('No se pudo copiar. Selecciona el código manualmente.', 'error');
    }
  }

  private alternarListoMp(): void {
    if (this.uiState.red.estado !== 'conectado') return;
    const nuevo = !this.uiState.multijugador.listoLocal;
    this.uiState.multijugador.listoLocal = nuevo;
    this.red.enviar({ tipo: 'listo', listo: nuevo });
    this.renderUI();
  }

  private iniciarPartidoMp(): void {
    const d = this.uiState.multijugador;
    const red = this.uiState.red;
    if (red.rol !== 'host' || red.estado !== 'conectado' || !d.listoLocal || !d.listoRival) {
      this.toast('Espera a que ambos jugadores estén listos.', 'info');
      return;
    }
    const semilla = Math.floor(Math.random() * 0x7fffffff) + 1;
    const sala: ConfigSalaP2P = {
      superficie: d.superficie,
      formatoId: d.formatoId,
      modo: d.modo,
      nombreHost: d.nombreLocal.trim() || this.mpSala.nombreHost || 'HOST',
      nombreInvitado: d.rivalNombre.trim() || this.mpSala.nombreInvitado || 'INVITADO',
    };
    const enviado = this.red.enviar({ tipo: 'iniciar_partido', semilla, sala });
    if (!enviado) {
      this.toast('No se pudo iniciar: el canal P2P no está abierto.', 'error');
      return;
    }
    this.iniciarPartidoMultijugador(sala, semilla, 'host');
  }

  private crearConfigMultijugador(
    sala: ConfigSalaP2P,
    rol: RolRed,
    semilla: number,
  ): MatchConfig {
    const modo = sala.modo ?? 'singles';
    const cfg = getQuickMatchConfig({
      career: null,
      opponentPresetId: 'preset_marco',
      surface: sala.superficie,
      difficulty: 'pro',
      formatId: sala.formatoId,
      mode: modo,
    });
    const nombreHost = sala.nombreHost.trim() || 'HOST';
    const nombreInvitado = sala.nombreInvitado.trim() || 'INVITADO';
    cfg.context = 'multijugador';
    cfg.tournamentName =
      modo === 'doubles'
        ? `P2P DOBLES · ${nombreHost} vs ${nombreInvitado}`
        : `P2P · ${nombreHost} vs ${nombreInvitado}`;
    cfg.roundName = modo === 'doubles' ? 'Multijugador P2P · Dobles 2v2' : 'Multijugador P2P';
    cfg.matchSeed = semilla;

    const statsBase = { pot: 0.78, pre: 0.78, saq: 0.76, vel: 0.78, res: 0.8 };
    const host = cfg.actors.find((a) => a.team === 0 && a.doublesSide === 'deuce');
    const invitado = cfg.actors.find((a) => a.team === 1 && a.doublesSide === 'deuce');
    if (host) {
      host.id = 'host';
      host.name = nombreHost;
      host.country = 'HST';
      host.team = 0;
      host.controller = rol === 'host' ? 'human' : 'ai';
      host.doublesSide = 'deuce';
      host.style = 'equilibrado';
      host.favSurface = sala.superficie;
      host.shirt = '#d6fe00';
      host.shorts = '#0f172a';
      host.pelo = '#2c1d13';
      host.piel = '#e0b48d';
      host.stats = { ...statsBase };
      host.rank = undefined;
    }
    if (invitado) {
      invitado.id = 'invitado';
      invitado.name = nombreInvitado;
      invitado.country = 'RIV';
      invitado.team = 1;
      invitado.controller = 'human';
      invitado.doublesSide = 'deuce';
      invitado.style = 'equilibrado';
      invitado.favSurface = sala.superficie;
      invitado.shirt = '#38bdf8';
      invitado.shorts = '#0f172a';
      invitado.pelo = '#1f2937';
      invitado.piel = '#f0c8a0';
      invitado.stats = { ...statsBase };
      invitado.rank = undefined;
    }
    if (modo === 'doubles') {
      const parejaHost = cfg.actors.find((a) => a.team === 0 && a.doublesSide === 'ad');
      const parejaInvitado = cfg.actors.find((a) => a.team === 1 && a.doublesSide === 'ad');
      if (parejaHost) {
        parejaHost.id = 'partner_host';
        parejaHost.name = parejaHost.name || 'COMPAÑERO HOST';
        parejaHost.country = 'HST';
        parejaHost.team = 0;
        parejaHost.controller = 'ai';
        parejaHost.doublesSide = 'ad';
        parejaHost.favSurface = sala.superficie;
        parejaHost.shirt = '#a3e635';
        parejaHost.shorts = '#0f172a';
        parejaHost.stats = { ...statsBase };
        parejaHost.rank = undefined;
      }
      if (parejaInvitado) {
        parejaInvitado.id = 'partner_invitado';
        parejaInvitado.name = parejaInvitado.name || 'COMPAÑERO RIVAL';
        parejaInvitado.country = 'RIV';
        parejaInvitado.team = 1;
        parejaInvitado.controller = 'ai';
        parejaInvitado.doublesSide = 'ad';
        parejaInvitado.favSurface = sala.superficie;
        parejaInvitado.shirt = '#0ea5e9';
        parejaInvitado.shorts = '#0f172a';
        parejaInvitado.stats = { ...statsBase };
        parejaInvitado.rank = undefined;
      }
    }
    return cfg;
  }

  private iniciarPartidoMultijugador(sala: ConfigSalaP2P, semilla: number, rol: RolRed): void {
    this.audio.unlock();
    this.drillRunner.stop();
    this.mpSala = { ...sala };
    this.uiState.multijugador.superficie = sala.superficie;
    this.uiState.multijugador.formatoId = sala.formatoId;
    this.uiState.multijugador.modo = sala.modo ?? 'singles';
    this.uiState.multijugador.listoLocal = false;
    this.uiState.multijugador.listoRival = false;
    this.uiState.multijugador.rivalNombre = rol === 'host' ? sala.nombreInvitado : sala.nombreHost;

    const cfg = this.crearConfigMultijugador(sala, rol, semilla);
    this.activeMatchConfig = structuredClone(cfg);
    this.activeMatch = new TennisMatch(cfg, rol === 'host' ? crearRngSemilla(semilla) : undefined);
    this.paused = false;
    this.uiState.inActiveMatch = true;
    this.mpInputRemoto = sinBordesEntrada(crearEntradaNeutral());
    this.mpUltimaSecuenciaInput = 0;
    this.mpSecuenciaEnvioInput = 0;
    this.mpSecuenciaSnapshot = 0;
    this.mpAcumSnapshot = this.intervaloSnapshot;
    this.mpEventosPendientes = [];
    this.mpSnapshotPrevio = null;
    this.mpSnapshotActual = null;
    this.mpTiempoSnapshotActual = 0;
    this.mpFinalizarInvitadoPendiente = false;
    this.mpSolicitudChallengeInvitado = false;

    this.screens.hide();
    this.hud.show();
    this.input.setMatchControlsEnabled(true);
    this.renderer.setSurface(cfg.surface);
    this.hud.showCallout(
      rol === 'host' ? 'MULTIJUGADOR P2P · HOST' : 'MULTIJUGADOR P2P · INVITADO',
      `${sala.nombreHost} vs ${sala.nombreInvitado}`,
      'lime',
      2.2,
    );
  }

  private alCambiarEstadoRed(estado: EstadoRedP2P): void {
    if (this.mpLimpiandoRed) {
      this.uiState.red = estado;
      return;
    }
    const anterior = this.uiState.red.estado;
    this.uiState.red = estado;
    if (estado.estado === 'error' && estado.error) {
      this.uiState.multijugador.mensajeDesconexion = estado.error;
    }
    if (estado.estado === 'conectado' && anterior !== 'conectado') {
      this.uiState.multijugador.listoLocal = false;
      this.uiState.multijugador.listoRival = false;
      if (
        this.uiState.screen === 'multijugador_host' ||
        this.uiState.screen === 'multijugador_unir'
      ) {
        this.uiState.screen = 'multijugador_lobby';
        this.audio.playUiClick('confirm');
        this.renderUI();
        return;
      }
    }
    if (this.pantallaMpVisible()) this.renderUI();
  }

  private alErrorRed(error: ErrorRed): void {
    const enPartidaMp = Boolean(
      this.activeMatch && this.activeMatchConfig?.context === 'multijugador',
    );
    const enResultadoMp =
      this.uiState.screen === 'resultado' &&
      this.uiState.lastSummary?.config.context === 'multijugador';
    // La pantalla de desconexión o el fin de partida ya informan del cierre remoto.
    if (error.codigo === 'desconexion_remota' && (enPartidaMp || enResultadoMp)) return;
    this.toast(error.message, 'error');
    this.uiState.multijugador.mensajeDesconexion = error.message;
  }

  private alDesconectarseRival(): void {
    const estabaEnPartida = Boolean(
      this.activeMatch && this.activeMatchConfig?.context === 'multijugador',
    );
    const enResultadoMp =
      this.uiState.screen === 'resultado' &&
      this.uiState.lastSummary?.config.context === 'multijugador';
    const mensaje = this.uiState.red.error ?? 'El rival cerró la conexión P2P.';
    this.mpLimpiandoRed = true;
    this.red.desconectar();
    this.mpLimpiandoRed = false;
    this.uiState.red = this.red.obtenerEstado();
    this.uiState.multijugador.listoLocal = false;
    this.uiState.multijugador.listoRival = false;
    this.mpInputRemoto = null;
    this.mpEventosPendientes = [];
    this.mpSnapshotPrevio = null;
    this.mpSnapshotActual = null;
    this.mpFinalizarInvitadoPendiente = false;

    if (estabaEnPartida) {
      this.activeMatch = null;
      this.activeMatchConfig = null;
      this.paused = false;
      this.uiState.inActiveMatch = false;
      this.hud.hide();
      this.input.setMatchControlsEnabled(false);
      this.uiState.multijugador.mensajeDesconexion = `${mensaje} El partido se ha interrumpido.`;
      this.uiState.screen = 'multijugador_desconectado';
      this.audio.playUiClick('error');
      this.renderUI();
      return;
    }
    if (this.pantallaMpVisible()) {
      this.uiState.multijugador.mensajeDesconexion = `${mensaje} La sala P2P se ha cerrado.`;
      this.uiState.screen = 'multijugador_desconectado';
      this.renderUI();
      return;
    }
    if (enResultadoMp) return;
    this.toast('El rival cerró la conexión P2P.', 'error');
  }

  private alRecibirMensajeRed(mensaje: MensajeRed): void {
    switch (mensaje.tipo) {
      case 'hola': {
        const nombre = mensaje.nombre.trim() || (this.uiState.red.rol === 'host' ? 'INVITADO' : 'HOST');
        this.uiState.multijugador.rivalNombre = nombre;
        if (this.uiState.red.rol === 'host') {
          this.mpSala = { ...this.mpSala, nombreInvitado: nombre };
          this.red.enviar({ tipo: 'config_sala', ...this.mpSala });
        }
        if (this.uiState.screen === 'multijugador_lobby' && this.pantallaMpVisible()) {
          this.renderUI();
        }
        break;
      }
      case 'config_sala': {
        if (this.uiState.red.rol === 'invitado') {
          this.mpSala = {
            superficie: mensaje.superficie,
            formatoId: mensaje.formatoId,
            modo: mensaje.modo ?? 'singles',
            nombreHost: mensaje.nombreHost.trim() || 'HOST',
            nombreInvitado:
              mensaje.nombreInvitado.trim() || this.uiState.multijugador.nombreLocal.trim() || 'INVITADO',
          };
          this.uiState.multijugador.superficie = this.mpSala.superficie;
          this.uiState.multijugador.formatoId = this.mpSala.formatoId;
          this.uiState.multijugador.modo = this.mpSala.modo ?? 'singles';
          this.uiState.multijugador.rivalNombre = this.mpSala.nombreHost;
          if (this.uiState.screen === 'multijugador_lobby' && this.pantallaMpVisible()) {
            this.renderUI();
          }
        }
        break;
      }
      case 'listo': {
        this.uiState.multijugador.listoRival = mensaje.listo;
        if (this.uiState.screen === 'multijugador_lobby' && this.pantallaMpVisible()) {
          this.renderUI();
        }
        break;
      }
      case 'iniciar_partido': {
        if (this.uiState.red.rol === 'invitado') {
          this.mpSala = { ...mensaje.sala, modo: mensaje.sala.modo ?? 'singles' };
          this.uiState.multijugador.superficie = mensaje.sala.superficie;
          this.uiState.multijugador.formatoId = mensaje.sala.formatoId;
          this.uiState.multijugador.modo = mensaje.sala.modo ?? 'singles';
          this.uiState.multijugador.rivalNombre = mensaje.sala.nombreHost;
          this.iniciarPartidoMultijugador(mensaje.sala, mensaje.semilla, 'invitado');
        }
        break;
      }
      case 'input_jugador': {
        if (this.uiState.red.rol === 'host' && mensaje.secuencia > this.mpUltimaSecuenciaInput) {
          this.mpUltimaSecuenciaInput = mensaje.secuencia;
          const anterior = this.mpInputRemoto;
          const nuevo = mensaje.input;
          // Conserva los flancos aún no consumidos por el bucle del Host si llegan varios paquetes por frame.
          this.mpInputRemoto = anterior
            ? {
                ...nuevo,
                flatPressed: nuevo.flatPressed || anterior.flatPressed,
                topspinPressed: nuevo.topspinPressed || anterior.topspinPressed,
                slicePressed: nuevo.slicePressed || anterior.slicePressed,
                lobPressed: nuevo.lobPressed || anterior.lobPressed,
                specialPressed: nuevo.specialPressed || anterior.specialPressed,
                divePressed: nuevo.divePressed || anterior.divePressed,
                orderPressed: nuevo.orderPressed || anterior.orderPressed,
                cameraPressed: nuevo.cameraPressed || anterior.cameraPressed,
                challengePressed: nuevo.challengePressed || anterior.challengePressed,
                mutePressed: nuevo.mutePressed || anterior.mutePressed,
                pausePressed: nuevo.pausePressed || anterior.pausePressed,
                flatReleased: nuevo.flatReleased || anterior.flatReleased,
                topspinReleased: nuevo.topspinReleased || anterior.topspinReleased,
                sliceReleased: nuevo.sliceReleased || anterior.sliceReleased,
                lobReleased: nuevo.lobReleased || anterior.lobReleased,
                anyConfirmPressed: nuevo.anyConfirmPressed || anterior.anyConfirmPressed,
              }
            : nuevo;
        }
        break;
      }
      case 'estado_partido': {
        this.alRecibirEstadoPartido(mensaje);
        break;
      }
      case 'ping':
      case 'pong':
        break;
    }
  }

  private alRecibirEstadoPartido(mensaje: MensajeEstadoPartido): void {
    if (
      this.activeMatchConfig?.context !== 'multijugador' ||
      this.uiState.red.rol !== 'invitado' ||
      !this.activeMatch
    ) {
      return;
    }
    // El Invitado ve la pista girada 180° respecto al Host para tener su propio POV.
    const estadoInvitado = espejarSnapshotPartido(mensaje.estado);
    this.mpSnapshotPrevio = this.mpSnapshotActual ?? estadoInvitado;
    this.mpSnapshotActual = estadoInvitado;
    this.mpTiempoSnapshotActual = performance.now();
    if (estadoInvitado.eventos.length > 0) {
      const eventos: EventoRed[] = estadoInvitado.eventos.map((ev) =>
        typeof ev.won === 'boolean' ? { ...ev, won: !ev.won } : ev,
      );
      this.procesarEventosMatch(eventos, false);
    }
    if (estadoInvitado.fase === 'match_over') {
      this.mpFinalizarInvitadoPendiente = true;
    }
  }

  private actualizarRenderInvitado(): void {
    if (!this.activeMatch || !this.mpSnapshotActual) return;
    const alpha = Math.max(
      0,
      Math.min(
        1,
        (performance.now() - this.mpTiempoSnapshotActual) / (this.intervaloSnapshot * 1000),
      ),
    );
    aplicarSnapshotPartido(
      this.activeMatch,
      this.mpSnapshotActual,
      this.mpSnapshotPrevio ?? this.mpSnapshotActual,
      alpha,
    );
  }

  private enviarInputInvitado(padInput: GameInputState): void {
    const red = this.uiState.red;
    if (red.rol !== 'invitado' || red.estado !== 'conectado') return;
    this.mpSecuenciaEnvioInput += 1;
    const input: GameInputState = {
      ...padInput,
      // La vista del Invitado está girada 180°: su derecha/arriba es -x/-y en el mundo del Host.
      moveX: -padInput.moveX,
      moveY: -padInput.moveY,
      challengePressed: padInput.challengePressed || this.mpSolicitudChallengeInvitado,
    };
    this.mpSolicitudChallengeInvitado = false;
    this.red.enviar({ tipo: 'input_jugador', secuencia: this.mpSecuenciaEnvioInput, input });
  }

  private enviarSnapshotHost(forzar: boolean): void {
    if (!this.activeMatch) return;
    if (!forzar && this.mpAcumSnapshot < this.intervaloSnapshot) return;
    const eventos = this.mpEventosPendientes.splice(0, this.mpEventosPendientes.length);
    const snapshot = crearSnapshotPartido(this.activeMatch, eventos);
    this.mpSecuenciaSnapshot += 1;
    this.red.enviar({
      tipo: 'estado_partido',
      secuencia: this.mpSecuenciaSnapshot,
      tiempo: performance.now(),
      estado: snapshot,
    });
    this.mpAcumSnapshot = 0;
  }

  private finalizarPartidoInvitado(): void {
    this.mpFinalizarInvitadoPendiente = false;
    const snapshot = this.mpSnapshotActual;
    if (!this.activeMatch || !snapshot) return;
    aplicarSnapshotPartido(this.activeMatch, snapshot, this.mpSnapshotPrevio ?? snapshot, 1);
    this.mpSnapshotPrevio = null;
    this.mpSnapshotActual = null;
    this.finalizarPartidoLocal(this.activeMatch);
  }

  private finalizarPartidoLocal(match: TennisMatch): void {
    const summary = match.buildSummary();
    if (summary.config.context === 'multijugador' && this.uiState.red.rol === 'invitado') {
      summary.won = summary.score.winnerTeam === 1;
      // Invierte marcador y estadísticas para mostrarlos desde la perspectiva del Invitado (team 1).
      summary.score.sets = [summary.score.sets[1], summary.score.sets[0]];
      summary.score.setGames = summary.score.setGames.map(([a, b]): [number, number] => [b, a]);
      summary.score.games = [summary.score.games[1], summary.score.games[0]];
      summary.score.points = [summary.score.points[1], summary.score.points[0]];
      summary.score.tiebreakPoints = [
        summary.score.tiebreakPoints[1],
        summary.score.tiebreakPoints[0],
      ];
      const st = summary.stats;
      summary.stats = {
        ...st,
        aces: st.rivalAces,
        rivalAces: st.aces,
        winners: st.rivalWinners,
        rivalWinners: st.winners,
        pointsWon: st.pointsLost,
        pointsLost: st.pointsWon,
      };
      summary.scoreText = formatScoreSummary(summary.score);
    }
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
    this.uiState.inActiveMatch = false;
    this.activeMatch = null;
    this.navigate('resultado');
  }

  private readonly loop = (ts: number): void => {
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    const padInput = this.input.poll();
    this.uiState.gamepadName = padInput.gamepadConnected ? padInput.gamepadName : '';

    if (padInput.mutePressed) this.toggleMute();
    if (padInput.cameraPressed) this.cycleCamera();
    if (padInput.pausePressed && this.activeMatch) this.togglePause();
    if (!this.activeMatch) this.navegarMenuConMando(padInput);

    if (this.activeMatch) {
      const esMultijugador = this.activeMatchConfig?.context === 'multijugador';
      const esInvitado = esMultijugador && this.uiState.red.rol === 'invitado';
      if (!this.paused) {
        if (esInvitado) {
          this.actualizarRenderInvitado();
          if (!this.mpFinalizarInvitadoPendiente) {
            this.enviarInputInvitado(padInput);
          }
          if (this.mpFinalizarInvitadoPendiente) {
            this.finalizarPartidoInvitado();
          }
        } else {
          let inputRemoto: GameInputState | undefined;
          if (esMultijugador) {
            const remoto = this.mpInputRemoto;
            if (remoto) {
              inputRemoto = remoto;
              this.mpInputRemoto = sinBordesEntrada(remoto);
            }
          }
          this.activeMatch.step(dt, padInput, inputRemoto);
          const eventos = this.activeMatch.drainEvents();
          this.procesarEventosMatch(eventos, false);

          if (esMultijugador && this.activeMatch) {
            for (const ev of eventos) this.mpEventosPendientes.push({ ...ev });
            this.mpAcumSnapshot += dt;
            if (this.activeMatch.phase === 'match_over') {
              this.enviarSnapshotHost(true);
            } else if (this.mpAcumSnapshot >= this.intervaloSnapshot) {
              this.enviarSnapshotHost(false);
            }
          }

          if (this.activeMatch && this.activeMatch.phase === 'match_over') {
            this.finalizarPartidoLocal(this.activeMatch);
          }
        }
      }
      if (this.activeMatch) {
        const partidoActual = this.activeMatch;
        this.renderer.render(partidoActual, dt, false);
        const humano = partidoActual.getHumanActor() ?? partidoActual.actors[0];
        const humanScreen = humano
          ? this.renderer.projectToScreen(humano.x, 2.55, humano.y)
          : null;
        this.hud.update(partidoActual, dt, {
          muted: this.settings.muted,
          camera: this.settings.camera,
          gamepadConnected: padInput.gamepadConnected,
          humanScreen,
        });
      } else {
        this.renderer.render(this.demoMatch, dt, true);
      }
    } else {
      // Live AI vs AI 3D demo running behind ALL menus
      this.demoMatch.step(dt, crearEntradaNeutral());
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
