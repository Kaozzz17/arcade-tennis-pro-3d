import '@fontsource/rajdhani/500.css';
import '@fontsource/rajdhani/600.css';
import '@fontsource/rajdhani/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/700.css';

import './styles/tokens.css';
import './styles/style.css';
import './styles/menus.css';
import './styles/inmersion.css';
import './styles/pixel.css';
import './styles/retro.css';

import {
  applyTournamentMatchResult,
  buildDemoMatchConfig,
  buildTournamentMatchConfig,
  buyOrEquipRacket,
  createNewCareer,
  deleteCareer,
  getCurrentEvent,
  getPlayerCurrentMatch,
  getPlayerEntry,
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
import {
  aplicarCalentamiento,
  crearEstadoInmersion,
  generarPostPartido,
  iniciarLegado,
  type EstadoInmersion,
} from './career/inmersion';
import { cargarInmersion, guardarInmersion } from './career/esquemaInmersion';
import { defaultSettings, GameSettingsSchema } from './career/schemas';
import { ProceduralAudioEngine } from './core/audio';
import {
  AI_STYLE_LABELS,
  COURT,
  DIFICULTADES,
  HAIR_PALETTE,
  QUICK_MATCH_PRESETS,
  SETTINGS_KEY,
  SKIN_PALETTE,
} from './core/constants';
import {
  BALANCE_DEBUG_DEFECTO,
  balanceDebug,
  reiniciarBalanceDebug,
  type BalanceDebug,
} from './core/debug';
import { InputManager, type GestoPointerFase } from './core/input';
import {
  cargarMeta,
  descubrirRivalMeta,
  marcarRetoCompletado,
  registrarEventoMeta,
  retoDiario,
  type EstadoMeta,
} from './core/meta';
import {
  aplicarPreferenciasDom,
  cargarPreferencias,
  guardarPreferencias,
  preferenciasPorDefecto,
  type AccionTeclado,
  type PreferenciasJuego,
} from './core/preferencias';
import {
  cargarRanked,
  registrarPartidaRanked,
  eloRivalSugerido,
  type EstadoRanked,
} from './core/ranked';
import {
  enviarResultadoRankedRemoto,
  hayRankedRemotoConfigurado,
} from './core/rankedRemoto';
import { ClienteRedP2P } from './core/red';
import type { ErrorRed } from './core/red';
import { ORDEN_TECNICAS, TECNICAS, esTecnicaId, type TecnicaId } from './engine/arcade';
import {
  FASE_RETRO,
  SistemaFasesRetro,
  debeCongelarGolpe,
  esSwipeArriba,
  type ResultadoFaseGolpe,
} from './engine/fasesRetro';
import { PartidaArcade, type EventoPartida, type OpcionesArcade } from './engine/partidaArcade';
import { formatScoreSummary, TennisMatch } from './engine/partido';
import { configurarMutadoresFisica } from './engine/physics';
import {
  aplicarSnapshotPartido,
  crearRngSemilla,
  crearSnapshotPartido,
  espejarSnapshotPartido,
  sinBordesEntrada,
} from './engine/sincronizacion';
import { Renderer2D } from './render/renderer2d';
import { crearFotogramaReplay, type FotogramaReplay } from './render/replay2d';
import {
  exportarACarrera,
  type EstadoHistoria,
  type PartidoHistoria,
} from './story/historia';
import { cargarHistoria, guardarHistoria } from './story/guardado';
import type {
  CameraMode,
  CareerSave,
  ConfigSalaP2P,
  DifficultyId,
  DrillId,
  EstadoRedP2P,
  EventoRed,
  GameInputState,
  GameSettings,
  MatchConfig,
  MatchFormatId,
  MatchMode,
  MensajeEstadoPartido,
  MensajeRed,
  RolRed,
  ScreenId,
  SnapshotPartido,
  SurfaceId,
} from './types/game';
import { CasaUI } from './ui/casaUi';
import {
  DRILL_CATALOG,
  DrillRunner,
  type ActiveDrillResult,
  type MinijuegoId,
} from './ui/drills';
import { ControladorHistoria } from './ui/historiaUi';
import { MatchHUD } from './ui/hud';
import { PanelPostPartido, SecuenciaPrePartido } from './ui/inmersionUi';
import { OnlineUI } from './ui/onlineUi';
import { CarreraRetroUI, type SeccionCarreraRetro } from './ui/carreraRetroUi';
import {
  dificultadTorneo,
  felicidadInicialPartido,
  formatoTorneo,
  statsEfectivos,
  textoRonda,
  type EstadoCarreraRetro,
  type TorneoActivo,
} from './career/retro';
import type {
  AccionFaseOnline,
  ClienteOnline,
  DatosPartidaOnline,
  EstadoFaseOnline,
  MensajeOnline,
  ResultadoRankedOnline,
  SalaOnline,
} from './types/online';
import {
  ScreenManager,
  type MultiplayerUIState,
  type ScreenActions,
  type UIState,
} from './ui/pantallas';

const CLAVE_TECNICAS_CARRERA = 'arcade_tennis_tecnicas_carrera_v1';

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
    passingHeld: false,
    flatPressed: false,
    topspinPressed: false,
    slicePressed: false,
    lobPressed: false,
    passingPressed: false,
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
    passingReleased: false,
    anyConfirmPressed: false,
    gamepadConnected: false,
    gamepadName: '',
  };
}

const CAMPOS_EDGE_INPUT = [
  'flatPressed',
  'topspinPressed',
  'slicePressed',
  'lobPressed',
  'passingPressed',
  'specialPressed',
  'divePressed',
  'orderPressed',
  'cameraPressed',
  'challengePressed',
  'mutePressed',
  'pausePressed',
  'flatReleased',
  'topspinReleased',
  'sliceReleased',
  'lobReleased',
  'passingReleased',
  'anyConfirmPressed',
] as const;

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

function cargarTecnicasCarrera(): boolean {
  try {
    return localStorage.getItem(CLAVE_TECNICAS_CARRERA) !== '0';
  } catch {
    return true;
  }
}

function guardarTecnicasCarrera(activas: boolean): void {
  try {
    localStorage.setItem(CLAVE_TECNICAS_CARRERA, activas ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

function limitar(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

interface ExtraPartido {
  opciones?: OpcionesArcade;
  rng?: () => number;
  confianzaInicial?: number;
  fatigaInicial?: number;
  staminaInicial?: number;
  esCarreraInmersion?: boolean;
}

class ArcadeTennisApp {
  private readonly canvas = document.getElementById('pista-2d') as HTMLCanvasElement;
  private readonly hudRoot = document.getElementById('hud-root')!;
  private readonly uiRoot = document.getElementById('ui-root')!;
  private readonly onlineRoot = document.getElementById('online-root')!;
  private readonly retroRoot = document.getElementById('retro-root')!;
  private readonly historiaRoot = document.getElementById('historia-root')!;
  private readonly inmersionRoot = document.getElementById('inmersion-root')!;
  private readonly toastRoot = document.getElementById('toast-root')!;

  private readonly audio = new ProceduralAudioEngine();
  private readonly input = new InputManager();
  private readonly hud = new MatchHUD(this.hudRoot);
  private readonly screens = new ScreenManager(this.uiRoot);
  private readonly renderer: Renderer2D;
  private readonly drillRunner: DrillRunner;

  private settings: GameSettings = loadSettings();
  private career: CareerSave | null = loadCareer();
  private historiaEstado: EstadoHistoria | null = cargarHistoria();
  private inmersion: EstadoInmersion;
  private tecnicasCarreraActivas = cargarTecnicasCarrera();
  private extras: PreferenciasJuego = cargarPreferencias();
  private ranked: EstadoRanked = cargarRanked();
  private meta: EstadoMeta = cargarMeta();
  private rankedPendiente: { eloRival: number; rivalNombre: string } | null = null;
  private retoDiarioActivo = false;
  private readonly tactilRoot: HTMLElement | null = document.getElementById('tactil-root');

  private demoArcade: PartidaArcade;
  private activeMatch: TennisMatch | null = null;
  private activeArcade: PartidaArcade | null = null;
  private activeMatchConfig: MatchConfig | null = null;
  private readonly fasesRetro = new SistemaFasesRetro();
  private aproximacionRedTimer = 0;
  private faseOnline: EstadoFaseOnline | null = null;
  private faseOnlineAccionEnviada = false;
  private paused = false;
  private lastTs = 0;
  private uiState: UIState;
  private readonly actions: ScreenActions;
  private readonly red: ClienteRedP2P;

  private readonly historia: ControladorHistoria;
  private readonly casa: CasaUI;
  private readonly prePartido: SecuenciaPrePartido;
  private readonly postPartido: PanelPostPartido;
  private readonly onlineUi: OnlineUI;
  private readonly retroUi: CarreraRetroUI;
  private retroPartidoPendiente: { estado: EstadoCarreraRetro; activo: TorneoActivo } | null = null;

  // Partida online autoritativa (Cloudflare Workers + Durable Objects).
  private online: {
    asiento: 0 | 1;
    cliente: ClienteOnline;
    nombreLocal: string;
    nombreRival: string;
    codigo: string;
    sala: SalaOnline;
    finalizado: boolean;
  } | null = null;
  private ultimoPartidoOnline = false;
  private onlineInputPendiente: GameInputState = crearEntradaNeutral();
  private onlineAcumEnvio = 0;
  private onlineRankedPendiente: ResultadoRankedOnline | null = null;

  private opcionesPartidoActual = {
    esCarreraInmersion: false,
    esHistoria: false,
  };
  private cfgCarreraPendientePre: MatchConfig | null = null;
  private pantallaPreviaCarrera: ScreenId = 'casa';

  // Grabación del mejor punto y avisos inmersivos durante el partido.
  private grabacion: FotogramaReplay[] = [];
  private mejorPunto: FotogramaReplay[] = [];
  private mejorRally = 0;
  private perfectosSeguidos = 0;
  private publicoCoreado = false;
  private puntosHumanoSeguidos = 0;
  private puntosRivalSeguidos = 0;
  private rivalPicadoAvisado = false;
  private raquetaRotaAvisada = false;
  private entrenadorAvisoContador = 0;
  private ultimaVxHumano = 0;
  private ultimoSqueak = -10;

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
  private menuPadConfirm = false;
  private ultimoHoverUi = 0;

  constructor() {
    this.renderer = new Renderer2D(this.canvas, 'dura');
    this.renderer.setQuality(this.settings.quality);
    this.renderer.setCameraMode(this.settings.camera);
    this.aplicarExtrasAlEntorno();
    this.audio.startMusic('menu');
    this.audio.setVolumes(
      this.settings.masterVol,
      this.settings.sfxVol,
      this.settings.crowdVol,
      this.settings.uiVol,
      this.settings.muted,
    );
    this.input.setGamepadEnabled(this.settings.gamepadEnabled);
    this.input.attach(this.canvas);
    this.montarPanelDebugOculto();

    this.inmersion =
      cargarInmersion() ??
      crearEstadoInmersion(this.historiaEstado?.nombreJugador ?? this.career?.playerName ?? 'ALEX VEGA');

    this.demoArcade = new PartidaArcade(buildDemoMatchConfig(), { tecnicasActivas: false });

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
        tecnicas: true,
        escenario: 'dura',
        clima: 'despejado',
        bolaGigante: false,
        gravedadLunar: false,
      },
      extras: this.extras,
      ranked: this.ranked,
      meta: this.meta,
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

    this.onlineUi = new OnlineUI(this.onlineRoot, {
      onIniciarPartida: (datos) => this.iniciarPartidaOnline(datos),
      onJugarBot: (modo, sala) => this.jugarBotOnline(modo, sala),
      onCerrar: () => this.navigate('principal'),
      onRankedActualizado: (res) => {
        const signo = res.delta >= 0 ? '+' : '';
        this.toast(`Ranked online: ${signo}${res.delta} ELO · ${res.elo} ELO en el servidor`, res.delta >= 0 ? 'ok' : 'info');
      },
      onSonido: (tipo) => this.sonidoUi(tipo),
      getNombrePorDefecto: () => this.career?.playerName ?? this.inmersion.nombre ?? 'JUGADOR',
    });

    this.retroUi = new CarreraRetroUI(this.retroRoot, {
      onIniciarPartido: (estado, activo, rival) => this.iniciarPartidoRetro(estado, activo, rival),
      onCerrar: () => this.navigate('principal'),
      onSonido: (tipo) => this.sonidoUi(tipo),
      getNombrePorDefecto: () => this.career?.playerName ?? this.inmersion.nombre ?? 'ALEX VEGA',
      getPrefill: () =>
        this.career
          ? {
              nombre: this.career.playerName,
              pais: this.career.country,
              estilo: this.career.style,
              superficieFav: this.career.favSurface,
              shirt: this.career.shirt,
              shorts: this.career.shorts,
              pelo: this.career.pelo,
              piel: this.career.piel,
            }
          : null,
    });

    this.drillRunner = new DrillRunner(
      this.uiRoot,
      (res) => {
        this.audio.playCall(res.isRecord ? 'win' : 'in');
        this.meta = registrarEventoMeta('minijuego');
        this.uiState.meta = this.meta;
        const bonus = this.registrarMinijuegoEnCarrera(res);
        const estrellas = '★'.repeat(res.estrellas) + '☆'.repeat(3 - res.estrellas);
        this.toast(
          `${res.isRecord ? '¡NUEVO RÉCORD!' : 'Minijuego completado'}: ${res.score} pts ${estrellas} (combo máx. x${Math.max(1, res.comboMax >= 8 ? 3 : res.comboMax >= 4 ? 2 : 1)})${bonus > 0 ? ` · +${bonus}€` : ''}`,
          'ok',
        );
        this.navigate('entrenar');
      },
      () => {
        this.navigate('entrenar');
      },
    );
    this.drillRunner.onSonar = (tipo) => {
      if (tipo === 'fallo') this.audio.playUiClick('error');
      else this.audio.playCall('in');
    };

    /* ==================== OVERLAYS: HISTORIA E INMERSIÓN ==================== */

    this.historia = new ControladorHistoria(
      this.historiaRoot,
      {
        onIniciarPartido: (partido, _escena) => this.iniciarPartidoHistoria(partido),
        onEstadoActualizado: (estado) => {
          this.historiaEstado = estado;
          guardarHistoria(estado);
        },
        onPasarACarrera: (estado) => this.pasarHistoriaACarrera(estado),
        onSalir: () => this.navigate('principal'),
        onSonido: (tipo) => this.sonidoUi(tipo),
      },
      this.historiaEstado,
    );

    this.casa = new CasaUI(this.uiRoot, {
      onActualizar: (estado) => {
        this.inmersion = estado;
        guardarInmersion(estado);
      },
      onNavegar: (screen) => this.navigate(screen),
      onJugarPartidoCarrera: () => this.iniciarPartidoCarrera(),
      onDescansarSemana: () => this.descansarSemanaCasa(),
      onCrearSucesor: (nombre, tecnica) => this.crearSucesorLegado(nombre, tecnica),
      onSincronizarDineroCarrera: (delta) => {
        this.setInmersion({ ...this.inmersion, dinero: Math.max(0, this.inmersion.dinero + delta) });
      },
      getTecnicasCarrera: () => this.tecnicasCarreraActivas,
      onToggleTecnicasCarrera: () => {
        this.tecnicasCarreraActivas = !this.tecnicasCarreraActivas;
        guardarTecnicasCarrera(this.tecnicasCarreraActivas);
        return this.tecnicasCarreraActivas;
      },
      getCarrera: () => ({
        hayCarrera: Boolean(this.career),
        nombre: this.career?.playerName ?? this.inmersion.nombre,
        semana: this.career?.week ?? 1,
        ranking: getPlayerEntry(this.career)?.rank ?? 250,
        torneoActual: this.career?.activeTournament?.name ?? null,
        partidoPendiente: Boolean(this.career?.activeTournament && getPlayerCurrentMatch(this.career)),
        proximoTorneo: getCurrentEvent(this.career)?.name ?? null,
        dineroCarrera: this.career?.money ?? 0,
      }),
      onSonido: (tipo) => this.sonidoUi(tipo),
    });

    this.casa.sincronizar(this.inmersion);

    this.prePartido = new SecuenciaPrePartido(this.inmersionRoot, {
      onViajar: () => this.casa.consumirViaje(),
      onCalentamiento: (calidad) => {
        const res = aplicarCalentamiento(this.inmersion, calidad);
        this.setInmersion(res.estado);
        return res.texto;
      },
      onListo: (calidad) => this.lanzarPartidoCarreraTrasCalentamiento(calidad),
      onCancelar: () => {
        this.cfgCarreraPendientePre = null;
        this.navigate(this.pantallaPreviaCarrera === 'cuadro' ? 'cuadro' : 'casa');
      },
      onSonido: (tipo) => this.sonidoUi(tipo),
    });

    this.postPartido = new PanelPostPartido(this.inmersionRoot, {
      onResponderPrensa: (estilo) => this.casa.responderPrensaEnCasa(estilo),
      onCerrar: () => {
        if (this.career?.activeTournament) this.navigate('cuadro');
        else this.navigate('casa');
      },
      onSonido: (tipo) => this.sonidoUi(tipo),
    });

    this.actions = {
      navigate: (screen) => this.navigate(screen),
      abrirOnline: () => this.abrirOnline(),
      abrirCarreraRetro: (vista) => this.abrirCarreraRetro(vista),
      startQuickMatch: () => this.startQuickMatch(),
      updateQuickDraft: (patch) => {
        this.uiState.quickDraft = { ...this.uiState.quickDraft, ...patch };
        this.renderUI();
      },
      createCareer: (payload) => {
        this.career = createNewCareer(payload);
        saveCareer(this.career);
        this.uiState.career = this.career;
        if (!cargarInmersion()) this.setInmersion(crearEstadoInmersion(payload.playerName));
        this.audio.playCall('win');
        this.toast(`¡Bienvenido al circuito, ${this.career.playerName}!`, 'ok');
        this.navigate('casa');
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
        this.uiState.career = this.career;
        this.audio.playUiClick('confirm');
        this.toast(`Cuadro sorteado para ${t.name}.`, 'ok');
        this.navigate('cuadro');
      },
      playTournamentMatch: () => {
        this.iniciarPartidoCarrera();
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
        cfg.tecnicasPermitidas = this.tecnicasCarreraActivas;
        this.startMatch(cfg);
      },
      restWeek: () => {
        if (restWeek(this.career)) {
          saveCareer(this.career);
          this.uiState.career = this.career;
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
      launchDrill: (id: MinijuegoId) => {
        this.hud.hide();
        this.drillRunner.start(id);
      },
      updateExtras: (patch) => {
        this.extras = { ...this.extras, ...patch };
        guardarPreferencias(this.extras);
        this.uiState.extras = this.extras;
        this.aplicarExtrasAlEntorno();
        this.renderUI();
      },
      setTecla: (accion, codigo) => {
        if (!codigo) return;
        const teclas = { ...this.extras.teclas };
        for (const key of Object.keys(teclas) as AccionTeclado[]) {
          if (key !== accion && teclas[key] === codigo) teclas[key] = preferenciasPorDefecto().teclas[key];
        }
        teclas[accion] = codigo;
        this.extras = { ...this.extras, teclas };
        guardarPreferencias(this.extras);
        this.uiState.extras = this.extras;
        this.aplicarExtrasAlEntorno();
        this.toast(`Tecla asignada: ${codigo.replace('Key', '').replace('Digit', '')}`, 'ok');
        this.renderUI();
      },
      resetTeclas: () => {
        this.extras = { ...this.extras, teclas: preferenciasPorDefecto().teclas };
        guardarPreferencias(this.extras);
        this.uiState.extras = this.extras;
        this.aplicarExtrasAlEntorno();
        this.toast('Teclas restauradas.', 'info');
        this.renderUI();
      },
      playRanked: () => this.iniciarPartidaRanked(),
      playDaily: () => this.iniciarRetoDiario(),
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
        if (this.ultimoPartidoOnline) {
          this.ultimoPartidoOnline = false;
          this.activeMatchConfig = null;
          this.abrirOnline();
          return;
        }
        if (this.activeMatchConfig?.context === 'multijugador') {
          this.salirDeMultijugador();
          this.activeMatchConfig = null;
          this.toast('Para la revancha P2P crea una nueva sala.', 'info');
          this.navigate('multijugador');
          return;
        }
        if (this.activeMatchConfig?.context === 'ranked') {
          this.iniciarPartidaRanked();
          return;
        }
        if (this.activeMatchConfig) {
          this.startMatch(structuredClone(this.activeMatchConfig));
        } else {
          this.startQuickMatch();
        }
      },
      quitMatchToMenu: () => {
        const eraOnline = Boolean(this.online);
        const eraRetro = Boolean(this.retroPartidoPendiente);
        const eraMultijugador = this.activeMatchConfig?.context === 'multijugador' && !eraOnline;
        const eraCarreraInmersion = this.opcionesPartidoActual.esCarreraInmersion;
        if (eraRetro) {
          this.retroPartidoPendiente = null;
          this.activeMatchConfig = null;
        }
        if (eraOnline) {
          this.cerrarSesionOnline();
          this.activeMatchConfig = null;
        }
        if (eraMultijugador) {
          this.limpiarRedYEstadoMp();
          this.activeMatchConfig = null;
        }
        this.ultimoPartidoOnline = false;
        this.activeMatch = null;
        this.activeArcade = null;
        this.paused = false;
        this.uiState.inActiveMatch = false;
        configurarMutadoresFisica(undefined);
        this.hud.hide();
        this.input.setMatchControlsEnabled(false);
        if (eraRetro) {
          this.navigate('principal');
          this.abrirCarreraRetro();
          return;
        }
        if (eraCarreraInmersion) {
          this.opcionesPartidoActual.esCarreraInmersion = false;
          this.navigate('casa');
          return;
        }
        this.navigate(this.career?.activeTournament ? 'carrera' : 'principal');
      },
      afterResultAction: () => {
        const wasOnline = this.ultimoPartidoOnline;
        const wasCareer = this.uiState.lastSummary?.config.context === 'career';
        const wasMultiplayer = this.uiState.lastSummary?.config.context === 'multijugador';
        const wasRanked = this.uiState.lastSummary?.config.context === 'ranked';
        this.activeMatch = null;
        this.activeArcade = null;
        this.uiState.inActiveMatch = false;
        this.ultimoPartidoOnline = false;
        this.hud.hide();
        if (wasOnline) {
          this.activeMatchConfig = null;
          this.navigate('principal');
        } else if (wasMultiplayer) {
          this.limpiarRedYEstadoMp();
          this.activeMatchConfig = null;
          this.navigate('principal');
        } else if (wasRanked) {
          this.navigate('ranked');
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

    this.hud.conectarAvisos((titulo, sub, tono, duracion) => {
      this.renderer.showCallout(titulo, sub, tono, duracion);
    });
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

    // El primer gesto del usuario desbloquea Web Audio API.
    const unlock = () => {
      this.audio.unlock();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);

    // Navegación de menús con flechas y sonido hover/click.
    window.addEventListener('keydown', (e) => {
      if (this.activeMatch || this.historia.estaAbierto || this.prePartido.estaActivo) return;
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
      if (this.uiState.screen === 'casa' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') {
        // En la casa las flechas laterales no cambian de foco arbitrariamente.
      }
      const dir = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1;
      if (this.moverFocoMenu(dir)) e.preventDefault();
    });
    for (const raiz of [this.uiRoot, this.historiaRoot, this.inmersionRoot]) {
      raiz.addEventListener('pointerover', (e) => {
        const objetivo = e.target;
        if (!(objetivo instanceof Element)) return;
        if (!objetivo.closest('button, .card.clickable, [data-nav]')) return;
        const ahora = performance.now();
        if (ahora - this.ultimoHoverUi < 70) return;
        this.ultimoHoverUi = ahora;
        this.audio.playUiClick('hover');
      });
      raiz.addEventListener('click', (e) => {
        const objetivo = e.target;
        if (!(objetivo instanceof Element)) return;
        if (objetivo.closest('button, .card.clickable, [data-nav]')) {
          this.audio.playUiClick('click');
        }
      });
    }

    // Hook de depuración solo en desarrollo (no se incluye en el build de producción).
    if (import.meta.env.DEV) {
      (window as unknown as { __atp?: unknown }).__atp = this;
    }

    this.navigate('principal');
    this.lastTs = performance.now();
    requestAnimationFrame(this.loop);
  }

  private aplicarExtrasAlEntorno(): void {
    aplicarPreferenciasDom(this.extras);
    this.audio.setMusicVolume(this.extras.musicaVol);
    this.renderer.setPreferenciasVisuales({
      sinTemblor: this.extras.sinTemblor || this.settings.reducedMotion,
      sinDestellos: this.extras.sinDestellos || this.settings.reducedMotion,
      ayudas: this.extras.ayudas,
      raquetaColor: this.extras.raquetaColor,
      cintaColor: this.extras.cintaColor,
      zapatillaColor: this.extras.zapatillaColor,
    });
    this.input.setTeclas(this.extras.teclas);
    if (typeof document !== 'undefined') {
      document.body.classList.toggle('tactil-on', this.extras.tactil);
    }
  }

  /** Panel de balance oculto: se abre con Ctrl+Shift+D o F9 y ajusta la física en vivo. */
  private montarPanelDebugOculto(): void {
    const panel = document.createElement('div');
    panel.id = 'debug-panel';
    const etiquetas: Record<keyof BalanceDebug, string> = {
      velocidadBola: 'Velocidad bola',
      gravedad: 'Gravedad',
      dispersionGolpe: 'Dispersión golpe',
      errorIA: 'Error IA',
      regeneracionEstamina: 'Regen. estamina',
    };
    const filas = (Object.keys(BALANCE_DEBUG_DEFECTO) as (keyof BalanceDebug)[])
      .map(
        (clave) => `
          <label style="display:grid;grid-template-columns:130px 1fr 44px;gap:8px;align-items:center;margin:4px 0;font-size:12px;">
            <span>${etiquetas[clave]}</span>
            <input type="range" min="0.4" max="2" step="0.05" value="${balanceDebug[clave]}" data-debug="${clave}" />
            <strong data-debug-val="${clave}">${balanceDebug[clave].toFixed(2)}</strong>
          </label>
        `,
      )
      .join('');
    panel.innerHTML = `
      <div style="font-weight:700;letter-spacing:.08em;margin-bottom:6px;">BALANCE EN VIVO · DEBUG</div>
      ${filas}
      <div style="display:flex;gap:6px;margin-top:8px;">
        <button type="button" data-debug-reset style="flex:1;">Restaurar</button>
        <button type="button" data-debug-close style="flex:1;">Cerrar</button>
      </div>
    `;
    Object.assign(panel.style, {
      position: 'fixed',
      top: '12px',
      right: '12px',
      width: '330px',
      maxWidth: 'calc(100vw - 24px)',
      padding: '12px 14px',
      background: 'rgba(3,8,20,0.94)',
      color: '#e2e8f0',
      border: '2px solid #22d3ee',
      borderRadius: '10px',
      zIndex: '9999',
      fontFamily: 'monospace',
      pointerEvents: 'auto',
      display: 'none',
    } satisfies Partial<CSSStyleDeclaration>);
    document.body.appendChild(panel);

    panel.querySelectorAll<HTMLInputElement>('[data-debug]').forEach((input) => {
      input.addEventListener('input', () => {
        const clave = input.dataset.debug as keyof BalanceDebug;
        const valor = Number(input.value);
        if (!Number.isFinite(valor)) return;
        balanceDebug[clave] = valor;
        const etiqueta = panel.querySelector(`[data-debug-val="${clave}"]`);
        if (etiqueta) etiqueta.textContent = valor.toFixed(2);
      });
    });
    panel.querySelector('[data-debug-reset]')?.addEventListener('click', () => {
      reiniciarBalanceDebug();
      panel.querySelectorAll<HTMLInputElement>('[data-debug]').forEach((input) => {
        const clave = input.dataset.debug as keyof BalanceDebug;
        input.value = String(balanceDebug[clave]);
        const etiqueta = panel.querySelector(`[data-debug-val="${clave}"]`);
        if (etiqueta) etiqueta.textContent = balanceDebug[clave].toFixed(2);
      });
    });
    panel.querySelector('[data-debug-close]')?.addEventListener('click', () => {
      panel.style.display = 'none';
    });
    window.addEventListener('keydown', (e) => {
      const esAtajo = (e.ctrlKey && e.shiftKey && e.code === 'KeyD') || e.code === 'F9';
      if (!esAtajo) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      e.preventDefault();
      panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
    });
  }

  private registrarMinijuegoEnCarrera(res: ActiveDrillResult): number {
    if (!this.career) return 0;
    const meta = DRILL_CATALOG.find((d) => d.id === res.drillId);
    const esHeredado =
      res.drillId === 'precision' ||
      res.drillId === 'serve_target' ||
      res.drillId === 'blocks' ||
      res.drillId === 'reflex';
    if (esHeredado) {
      const info = recordDrillScore(this.career, res.drillId as DrillId, res.score);
      saveCareer(this.career);
      this.uiState.career = this.career;
      return info.bonusMoney;
    }
    let bonus = 0;
    if (res.isRecord) {
      bonus = Math.round(res.score * 0.45);
      this.career.money += bonus;
    }
    const stat = meta?.stat ?? 'pre';
    const tramos = Math.floor(res.score / 100);
    if (tramos > 0) {
      const actual = this.career.trainingBonus[stat] ?? 0;
      const nuevo = Math.min(0.25, Math.max(actual, Math.round(tramos * 0.01 * 100) / 100));
      if (nuevo !== actual) this.career.trainingBonus[stat] = nuevo;
    }
    saveCareer(this.career);
    this.uiState.career = this.career;
    return bonus;
  }

  private sonidoUi(tipo: 'click' | 'hover' | 'confirm' | 'error' | 'win'): void {
    if (tipo === 'win') this.audio.playCall('win');
    else this.audio.playUiClick(tipo);
  }

  private setInmersion(estado: EstadoInmersion): void {
    this.inmersion = estado;
    guardarInmersion(estado);
    this.casa.sincronizar(estado);
  }

  private toast(msg: string, tone: 'ok' | 'error' | 'info' = 'info'): void {
    const el = document.createElement('div');
    el.className = `toast-item ${tone}`;
    el.textContent = msg;
    this.toastRoot.appendChild(el);
    window.setTimeout(() => el.remove(), 3400);
  }

  /* ==================== NAVEGACIÓN ==================== */

  private navigate(screen: ScreenId): void {
    this.drillRunner.stop();
    if (this.onlineUi.estaActivo) this.onlineUi.ocultar();
    if (this.retroUi.estaActivo) this.retroUi.ocultar();
    this.audio.playUiClick('click');
    if (!this.activeMatch) {
      this.audio.startMusic(screen === 'historia' ? 'historia' : 'menu');
      this.tactilRoot?.classList.remove('visible');
    }
    if (screen === 'ranked') {
      this.ranked = cargarRanked();
      this.uiState.ranked = this.ranked;
    }
    if (screen === 'logros' || screen === 'album') {
      this.meta = cargarMeta();
      this.uiState.meta = this.meta;
    }
    if (screen !== 'casa') this.casa.ocultar();
    if (screen !== 'historia' && this.historia.estaAbierto) this.historia.cerrar();
    this.uiState.screen = screen;
    this.input.setMatchControlsEnabled(false);
    if (screen === 'casa') {
      this.screens.hide();
      this.uiRoot.classList.add('active');
      this.casa.mostrar(this.inmersion);
      return;
    }
    if (screen === 'historia') {
      this.screens.hide();
      this.historia.abrir();
      return;
    }
    this.renderUI();
  }

  private renderUI(): void {
    if (this.uiState.screen === 'casa') {
      this.screens.hide();
      this.uiRoot.classList.add('active');
      this.casa.mostrar(this.inmersion);
      return;
    }
    if (this.uiState.screen === 'historia') {
      this.screens.hide();
      return;
    }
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
    const raiz = this.uiRoot.classList.contains('active') ? this.uiRoot : this.historiaRoot;
    return Array.from(
      raiz.querySelectorAll<HTMLElement>(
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

  /** Navegación de menús solo con ratón, táctil y teclado: sin Gamepad. */
  private navegarMenuConMando(_padInput: GameInputState): void {
    // Intencionalmente vacío: el mando está desactivado en esta versión.
  }

  /* ==================== PARTIDOS ==================== */

  private tecnicasJugadorCarrera(): TecnicaId[] {
    const set = new Set<TecnicaId>(['meteoro_carmesi', 'serpiente_esmeralda', 'muralla_hielo']);
    if (this.historiaEstado) {
      for (const t of this.historiaEstado.tecnicas) {
        if (esTecnicaId(t)) set.add(t);
      }
    }
    if (this.inmersion.legado?.tecnicaHeredada) set.add(this.inmersion.legado.tecnicaHeredada);
    return [...set];
  }

  private tecnicasRivalPorDificultad(d: DifficultyId): TecnicaId[] {
    if (d === 'leyenda') return ['serpiente_esmeralda', 'huracan_fantasma', 'red_espejo', 'trueno_vertical'];
    if (d === 'pro') return ['serpiente_esmeralda', 'muralla_hielo'];
    return ['muralla_hielo'];
  }

  private opcionesArcadeDesdeConfig(
    cfg: MatchConfig,
    override?: Partial<OpcionesArcade>,
  ): OpcionesArcade {
    const activasPorDefecto = cfg.context !== 'multijugador' && cfg.context !== 'demo';
    const activas =
      cfg.context === 'multijugador' || cfg.context === 'ranked'
        ? false
        : cfg.context === 'quick' || cfg.context === 'exhibition'
          ? (cfg.tecnicasPermitidas ?? true)
          : cfg.context === 'career' || cfg.context === 'historia'
            ? (cfg.tecnicasPermitidas ?? true)
            : activasPorDefecto;
    const dificultad = cfg.difficulty;
    const humanas =
      cfg.context === 'quick' || cfg.context === 'exhibition'
        ? [...ORDEN_TECNICAS]
        : this.tecnicasJugadorCarrera();
    // Química de dobles: en historia sale de las relaciones con Mateo/Kaito; en carrera
    // de la vida de equipo (mejor amigo y entrenador); en amistosos, una pareja compenetrada.
    let quimicaDobles = 65;
    if (cfg.context === 'historia' && this.historiaEstado) {
      const r = this.historiaEstado.relaciones;
      quimicaDobles = Math.round((r.mateo + r.kaito + r.bruna) / 3);
    } else if (cfg.context === 'career') {
      const r = this.inmersion.relaciones;
      quimicaDobles = Math.round((r.mejorAmigo + r.entrenador) / 2);
    }
    const base: OpcionesArcade = {
      tecnicasActivas: activas,
      tecnicasHumano: activas ? humanas : [],
      tecnicasRival: activas ? this.tecnicasRivalPorDificultad(dificultad) : [],
      velocidadChoqueIA: dificultad === 'leyenda' ? 0.56 : dificultad === 'pro' ? 0.43 : 0.32,
      respuestaIA: dificultad === 'leyenda' ? 0.82 : dificultad === 'pro' ? 0.58 : 0.38,
      quimicaDobles,
    };
    return { ...base, ...override };
  }

  private startQuickMatch(): void {
    const d = this.uiState.quickDraft;
    // Ajustes Retro Slam: menos sets / partidos cortos y modo difícil.
    const formatosLargos = new Set(['set', 'partido', 'cinco_sets', 'pro']);
    const formatoEfectivo =
      this.extras.partidosCortos && formatosLargos.has(d.formatId) ? 'rapido' : d.formatId;
    let dificultadEfectiva = d.difficulty;
    if (this.extras.modoDificil) {
      const idx = DIFICULTADES.indexOf(d.difficulty);
      dificultadEfectiva = DIFICULTADES[Math.min(DIFICULTADES.length - 1, idx + 1)] ?? d.difficulty;
    }
    const cfg = getQuickMatchConfig({
      career: this.career,
      opponentPresetId: d.opponentPresetId,
      surface: d.surface,
      difficulty: dificultadEfectiva,
      formatId: formatoEfectivo,
      mode: d.mode,
      escenario: d.escenario,
      clima: d.clima,
      mutadores: {
        bolaGigante: d.bolaGigante,
        gravedadLunar: d.gravedadLunar,
      },
    });
    cfg.tecnicasPermitidas = d.tecnicas;
    this.retoDiarioActivo = false;
    this.rankedPendiente = null;
    this.startMatch(cfg);
  }

  /** Reinicia el contador de grabación y avisos inmersivos. */
  private iniciarPartidaRanked(): void {
    this.audio.unlock();
    this.ranked = cargarRanked();
    const eloPropio = this.ranked.elo;
    const eloRival = eloRivalSugerido(eloPropio);
    const preset = QUICK_MATCH_PRESETS[Math.abs(Math.round(eloRival / 5)) % QUICK_MATCH_PRESETS.length] ?? QUICK_MATCH_PRESETS[0]!;
    const dif = eloRival < 850 ? 'novato' : eloRival < 1100 ? 'estandar' : eloRival < 1400 ? 'pro' : eloRival < 1700 ? 'experto' : 'leyenda';
    const superficies = ['dura', 'tierra', 'hierba'] as const;
    const escenarios = ['dura', 'tierra', 'hierba', 'hielo', 'azotea', 'playa', 'nocturno'] as const;
    const cfg = getQuickMatchConfig({
      career: this.career,
      opponentPresetId: preset.id,
      surface: superficies[Math.abs(eloRival) % 3] ?? 'dura',
      difficulty: dif,
      formatId: eloRival >= 1400 ? 'pro' : 'rapido',
      mode: 'singles',
      escenario: escenarios[Math.abs(eloRival) % escenarios.length] ?? 'dura',
      clima: 'despejado',
    });
    cfg.context = 'ranked';
    cfg.tecnicasPermitidas = false;
    // Estadísticas igualadas: ranked mide juego, no progresión de carrera.
    for (const actor of cfg.actors) {
      actor.stats = { pot: 0.76, pre: 0.76, saq: 0.76, vel: 0.76, res: 0.78 };
    }
    const humano = cfg.actors.find((a) => a.team === 0);
    const rival = cfg.actors.find((a) => a.team === 1);
    if (humano) {
      humano.name = this.career?.playerName ?? 'TU TENISTA';
      humano.stats = { pot: 0.76, pre: 0.76, saq: 0.76, vel: 0.76, res: 0.78 };
    }
    if (rival) rival.name = `${preset.name} · RANKED`;
    this.rankedPendiente = { eloRival, rivalNombre: rival?.name ?? preset.name };
    this.retoDiarioActivo = false;
    this.toast(`Ranked: rival ${rival?.name ?? preset.name} · ${eloRival} ELO`, 'info');
    this.startMatch(cfg);
  }

  /** Lanza el reto diario con la configuración determinista del día. */
  private iniciarRetoDiario(): void {
    const reto = retoDiario();
    const presets = QUICK_MATCH_PRESETS;
    const letra = reto.fecha.charCodeAt(reto.fecha.length - 1) || 1;
    const preset = presets[letra % presets.length] ?? presets[0]!;
    const cfg = getQuickMatchConfig({
      career: this.career,
      opponentPresetId: preset.id,
      surface: reto.surface,
      difficulty: reto.difficulty,
      formatId: reto.formatId,
      mode: 'singles',
      escenario: reto.escenario,
      clima: reto.escenario === 'playa' ? 'hojas' : reto.escenario === 'azotea' ? 'viento' : 'despejado',
      mutadores: {
        bolaGigante: reto.mutador === 'bolaGigante',
        gravedadLunar: reto.mutador === 'gravedadLunar',
      },
    });
    cfg.context = 'quick';
    cfg.tecnicasPermitidas = !reto.sinTecnicas;
    cfg.tournamentName = 'RETO DIARIO';
    this.rankedPendiente = null;
    this.retoDiarioActivo = true;
    this.toast(`Reto diario: ${reto.descripcion}`, 'info');
    this.startMatch(cfg);
  }

  private startMatch(cfg: MatchConfig, extra?: ExtraPartido): void {
    this.audio.unlock();
    this.ultimoPartidoOnline = false;
    this.drillRunner.stop();
    if (this.historia.estaAbierto) this.historia.cerrar();
    this.casa.ocultar();
    this.activeMatchConfig = structuredClone(cfg);
    const opciones = extra?.opciones ?? this.opcionesArcadeDesdeConfig(cfg);
    this.activeArcade = new PartidaArcade(cfg, opciones, extra?.rng);
    this.activeMatch = this.activeArcade.match;
    if (extra?.confianzaInicial !== undefined) {
      const humano = this.activeMatch.getHumanActor();
      if (humano) humano.con = limitar(extra.confianzaInicial, 0, 100);
    }
    if (extra?.fatigaInicial !== undefined) {
      // La fatiga acumulada en la gira se nota desde el primer punto.
      const humano = this.activeMatch.getHumanActor();
      if (humano) humano.stamina = limitar(100 - extra.fatigaInicial * 0.28, 55, 100);
    }
    if (extra?.staminaInicial !== undefined) {
      // Energía real de la Carrera Retro: amarilla (<55) o roja (<25) desde el saque.
      const humano = this.activeMatch.getHumanActor();
      if (humano) humano.stamina = limitar(extra.staminaInicial, 10, 100);
    }
    this.opcionesPartidoActual = {
      esCarreraInmersion: extra?.esCarreraInmersion ?? false,
      esHistoria: cfg.context === 'historia',
    };
    this.reiniciarGrabacionYAnimos();
    this.paused = false;
    this.uiState.inActiveMatch = true;
    this.screens.hide();
    this.hud.show();
    this.input.setMatchControlsEnabled(true);
    this.renderer.setSurface(cfg.surface);
    this.renderer.setAmbiente(cfg.escenario ?? cfg.surface, cfg.clima ?? 'despejado');
    this.renderer.setPreferenciasVisuales({
      sinTemblor: this.extras.sinTemblor || this.settings.reducedMotion,
      sinDestellos: this.extras.sinDestellos || this.settings.reducedMotion,
      ayudas: this.extras.ayudas,
      raquetaColor: this.extras.raquetaColor,
      cintaColor: this.extras.cintaColor,
      zapatillaColor: this.extras.zapatillaColor,
    });
    this.tactilRoot?.classList.add('visible');
    this.audio.startMusic('partido');
    for (const actor of cfg.actors) {
      if (actor.team === 1) {
        descubrirRivalMeta(actor.id, actor.name, actor.country, AI_STYLE_LABELS[actor.style] ?? actor.style);
      }
    }
    this.meta = cargarMeta();
    this.uiState.meta = this.meta;
    this.hud.showCallout(
      cfg.tournamentName ?? 'PARTIDO EN VIVO',
      cfg.format.label,
      'lime',
      1.6,
    );
  }

  private reiniciarGrabacionYAnimos(): void {
    this.fasesRetro.reiniciar();
    this.aproximacionRedTimer = 0;
    this.renderer.setVistaFasesRetro(null);
    this.grabacion = [];
    this.mejorPunto = [];
    this.mejorRally = 0;
    this.perfectosSeguidos = 0;
    this.publicoCoreado = false;
    this.puntosHumanoSeguidos = 0;
    this.puntosRivalSeguidos = 0;
    this.rivalPicadoAvisado = false;
    this.raquetaRotaAvisada = false;
    this.entrenadorAvisoContador = 0;
    this.ultimaVxHumano = 0;
    this.ultimoSqueak = -10;
  }

  /** Flujo de carrera con inmersión: viaje → vestuario → calentamiento → pista. */
  private iniciarPartidoCarrera(): void {
    const cfg = buildTournamentMatchConfig(this.career);
    if (!cfg) {
      this.toast('No hay partido pendiente en el torneo.', 'error');
      return;
    }
    this.audio.unlock();
    this.pantallaPreviaCarrera = this.casa.estaActivo ? 'casa' : this.uiState.screen;
    this.cfgCarreraPendientePre = structuredClone(cfg);
    const rival = cfg.actors.find((a) => a.team === 1 && a.doublesSide === 'deuce');
    this.screens.hide();
    this.casa.ocultar();
    this.prePartido.iniciar({
      torneo: cfg.tournamentName ?? 'Torneo ATP',
      rival: rival?.name ?? 'RIVAL',
      ronda: cfg.roundName ?? 'Ronda',
      superficie: cfg.surface,
    });
  }

  private lanzarPartidoCarreraTrasCalentamiento(_calidad: number): void {
    const cfg = this.cfgCarreraPendientePre;
    this.cfgCarreraPendientePre = null;
    if (!cfg) return;
    const cfgConTecnicas: MatchConfig = {
      ...cfg,
      tecnicasPermitidas: this.tecnicasCarreraActivas,
    };
    this.startMatch(cfgConTecnicas, {
      esCarreraInmersion: true,
      confianzaInicial: this.inmersion.cuerpo.confianza,
      fatigaInicial: this.inmersion.cuerpo.fatiga,
    });
  }

  private descansarSemanaCasa(): string {
    if (!this.career) return 'Sin carrera activa: descansas en casa.';
    const ok = restWeek(this.career);
    saveCareer(this.career);
    this.uiState.career = this.career;
    return ok ? 'Carrera: semana de descanso (+38% energía).' : 'Carrera: no se pudo descansar esta semana.';
  }

  private crearSucesorLegado(nombre: string, tecnica: TecnicaId): boolean {
    const res = iniciarLegado(this.inmersion, nombre, tecnica);
    if (!res.ok) return false;
    this.setInmersion(res.estado);
    const sucesor = res.estado.legado?.sucesorNombre ?? nombre.trim().toUpperCase();
    this.career = createNewCareer({
      playerName: sucesor,
      country: 'ESP',
      style: 'equilibrado',
      favSurface: 'tierra',
      shirt: '#a3e635',
      pelo: HAIR_PALETTE[1] ?? '#3a2618',
      piel: SKIN_PALETTE[1] ?? '#e0b48d',
    });
    saveCareer(this.career);
    this.uiState.career = this.career;
    this.audio.playCall('win');
    this.toast(res.detalle, 'ok');
    this.casa.mostrar(this.inmersion);
    return true;
  }

  /* ==================== MODO HISTORIA ==================== */

  private iniciarPartidoHistoria(partido: PartidoHistoria): void {
    const cfg = getQuickMatchConfig({
      career: null,
      opponentPresetId: 'preset_marco',
      surface: partido.superficie,
      difficulty: partido.dificultad,
      formatId: partido.formatoId,
      mode: 'singles',
    });
    cfg.context = 'historia';
    cfg.tournamentName = partido.titulo;
    cfg.roundName = partido.subtitulo;
    cfg.tecnicasPermitidas = true;
    const rival = cfg.actors.find((a) => a.team === 1 && a.doublesSide === 'deuce');
    if (rival) {
      rival.id = `hist_${partido.rivalNombre.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
      rival.name = partido.rivalNombre;
      rival.country = partido.rivalPais;
      rival.style = partido.estiloRival;
      rival.favSurface = partido.superficie;
    }
    const tecnicasRival = partido.rivalTecnicas.filter(esTecnicaId);
    const base = this.opcionesArcadeDesdeConfig(cfg);
    const tecnicasHistoria = (this.historiaEstado?.tecnicas ?? []).filter(esTecnicaId);
    const opciones: OpcionesArcade = {
      ...base,
      tecnicasActivas: true,
      tecnicasHumano: [...new Set(tecnicasHistoria)],
      tecnicasRival,
      velocidadChoqueIA:
        partido.dificultad === 'leyenda' ? 0.56 : partido.dificultad === 'pro' ? 0.44 : 0.32,
      respuestaIA: partido.dificultad === 'leyenda' ? 0.82 : partido.dificultad === 'pro' ? 0.58 : 0.36,
    };
    this.historia.cerrar();
    this.startMatch(cfg, { opciones });
  }

  private pasarHistoriaACarrera(estado: EstadoHistoria): void {
    const exp = exportarACarrera(estado);
    this.career = createNewCareer({
      playerName: exp.playerName,
      country: exp.country,
      style: exp.style,
      favSurface: exp.favSurface,
      shirt: '#a3e635',
      pelo: HAIR_PALETTE[1] ?? '#3a2618',
      piel: SKIN_PALETTE[1] ?? '#e0b48d',
    });
    saveCareer(this.career);
    this.uiState.career = this.career;
    this.setInmersion(crearEstadoInmersion(exp.playerName));
    this.historia.cerrar();
    this.audio.playCall('win');
    this.toast(
      `¡${exp.playerName} da el salto al circuito profesional con ${exp.tecnicas.length} técnicas!`,
      'ok',
    );
    this.navigate('casa');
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
      this.toast(
        this.online
          ? 'La pausa no está disponible en partidas online autoritativas.'
          : 'La pausa no está disponible en partidas multijugador P2P.',
        'info',
      );
      return;
    }
    if (this.postPartido.estaActivo) return;
    this.paused = !this.paused;
    if (this.paused) {
      this.fasesRetro.cancelarGesto();
      this.input.setMatchControlsEnabled(false);
      this.uiState.screen = 'pausa';
      this.renderUI();
    } else {
      this.actions.resumeMatch();
    }
  }

  private procesarEventosMatch(
    events: readonly (EventoPartida | EventoRed)[],
    silentAudio: boolean,
  ): void {
    const superficie = this.activeMatch?.config.surface ?? this.demoArcade.match.config.surface;
    for (const ev of events) {
      if (ev.type === 'hit') {
        const calidad = ev.quality ?? 'perfecto';
        if (!silentAudio && ev.shot && ev.quality) {
          this.audio.playHit(ev.shot, ev.quality, ev.power ?? 1);
        }
        const esMalo = calidad === 'muy_temprano' || calidad === 'muy_tarde';
        const colorPorGolpe: Record<string, string> = {
          flat: '#f8fafc',
          topspin: '#facc15',
          slice: '#38bdf8',
          lob: '#86efac',
          drop: '#f472b6',
          passing: '#e879f9',
          volley: '#fbbf24',
          smash: '#fb923c',
          special: '#fde047',
        };
        const colorImpacto = esMalo
          ? '#ff4d4d'
          : (colorPorGolpe[ev.shot ?? 'flat'] ?? '#4ade80');
        const esPuntoDecisivo = esMalo
          ? false
          : (this.activeMatch?.esMomentoClutch() ?? false);
        this.renderer.spawnImpactBurst(
          ev.x ?? 0,
          ev.y ?? 0,
          ev.z ?? 1,
          esPuntoDecisivo && calidad === 'perfecto' ? '#ffffff' : colorImpacto,
          ev.shot === 'special' ? 24 : esPuntoDecisivo ? 22 : calidad === 'perfecto' ? 16 : esMalo ? 6 : 10,
          ev.shot === 'special' ? 5.2 : esPuntoDecisivo ? 4.8 : calidad === 'perfecto' ? 4.2 : esMalo ? 2.2 : 3.0,
        );
      } else if (ev.type === 'bounce') {
        if (!silentAudio) this.audio.playBounce(superficie, ev.speed ?? 12);
        this.renderer.spawnImpactBurst(ev.x ?? 0, ev.y ?? 0, 0.08, ev.color ?? '#bae6fd', 10, 2.5);
        if (typeof ev.x === 'number' && typeof ev.y === 'number') {
          this.renderer.marcarBote(ev.x, ev.y, ev.color ?? '#bae6fd');
        }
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
      } else if (ev.type === 'tecnica') {
        const def = TECNICAS[ev.id];
        if (!silentAudio) {
          this.meta = registrarEventoMeta('tecnica');
          this.uiState.meta = this.meta;
          this.input.vibrar(80, 0.55);
          this.audio.playTechnique(def.elemento);
          this.audio.playCrowdReaction(0.85);
        }
        this.renderer.triggerCrowd(0.9);
        this.renderer.spawnImpactBurst(
          this.activeMatch?.ball.x ?? 0,
          this.activeMatch?.ball.y ?? 0,
          this.activeMatch?.ball.z ?? 1,
          def.color,
          26,
          5,
        );
      } else if (ev.type === 'choque_inicio') {
        if (!silentAudio) this.audio.playTechnique(ev.estado.defensor.elemento);
        this.renderer.triggerCrowd(0.8);
      } else if (ev.type === 'choque_fin') {
        if (!silentAudio) {
          this.audio.playClash(ev.humanaGana);
          this.audio.playCrowdReaction(ev.humanaGana ? 1 : 0.4);
        }
      }
    }
  }

  /** Avisos inmersivos dentro del partido: público, entrenador y reacciones del rival. */
  private actualizarInmersionDurantePartido(eventos: readonly EventoPartida[]): void {
    const match = this.activeMatch;
    if (!match || match.config.context === 'multijugador' || match.config.context === 'historia') return;
    const humano = match.getHumanActor();
    const rival = match.actors.find((a) => a.team === 1 && a.doublesSide === 'deuce') ?? match.actors[1];
    const nombre = (humano?.name ?? this.inmersion.nombre).toUpperCase();
    const nombreRival = (rival?.name ?? 'EL RIVAL').toUpperCase();

    for (const ev of eventos) {
      if (ev.type === 'hit' && ev.quality === 'perfecto') {
        this.perfectosSeguidos += 1;
        if (this.perfectosSeguidos === 3 && !this.publicoCoreado) {
          this.publicoCoreado = true;
          this.renderer.showCallout(`¡LA GRADA COREA: ${nombre}!`, 'El público conecta contigo', 'gold', 1.8);
          this.audio.playCrowdReaction(1);
        }
      } else if (ev.type === 'point_end') {
        this.perfectosSeguidos = 0;
        if (ev.won === false) {
          this.puntosHumanoSeguidos += 1;
          this.puntosRivalSeguidos = 0;
          if (this.puntosHumanoSeguidos >= 2 && this.puntosHumanoSeguidos % 2 === 0) {
            this.entrenadorAvisoContador += 1;
            this.toast(
              this.entrenadorAvisoContador % 2 === 1
                ? '🧑‍🏫 Bruna gesticula desde la banda: «¡Mueve los pies y espera el bote!»'
                : '🧑‍🏫 Bruna se levanta y da palmadas: «¡Tranquilo, queda partido!»',
              'info',
            );
          }
        } else {
          this.puntosRivalSeguidos += 1;
          this.puntosHumanoSeguidos = 0;
          if (this.puntosRivalSeguidos >= 2 && !this.rivalPicadoAvisado) {
            this.rivalPicadoAvisado = true;
            this.toast(`😠 ${nombreRival} se pica: golpea la pista con la raqueta y mira al banquillo.`, 'info');
          }
          if (this.puntosRivalSeguidos >= 4 && !this.raquetaRotaAvisada) {
            this.raquetaRotaAvisada = true;
            this.renderer.showCallout(`¡${nombreRival} ROMPE SU RAQUETA!`, 'La frustración le pasa factura', 'danger', 1.9);
            this.audio.playCrowdReaction(0.9);
          }
          if (this.puntosRivalSeguidos >= 2 && this.puntosRivalSeguidos % 2 === 0) {
            this.toast('🧑‍🏫 Bruna aplaude desde la banda: «¡Así se juega!»', 'info');
          }
        }
      }
    }
  }

  /** Chirrido de zapatillas al frenar o cambiar de dirección con velocidad. */
  private actualizarSonidosCancha(): void {
    const m = this.activeMatch;
    if (!m || m.config.context === 'multijugador') return;
    const humano = m.getHumanActor();
    if (!humano) return;
    const vx = humano.vx;
    const antes = this.ultimaVxHumano;
    if (
      Math.abs(vx) > 1 &&
      Math.abs(antes) > 3.2 &&
      Math.sign(vx) !== Math.sign(antes) &&
      m.elapsedSec - this.ultimoSqueak > 0.45
    ) {
      this.ultimoSqueak = m.elapsedSec;
      this.audio.playSqueak();
    }
    this.ultimaVxHumano = Math.abs(vx) > 0.9 ? vx : 0;
  }

  private registrarFotograma(eventos: readonly EventoPartida[]): void {
    const m = this.activeMatch;
    if (!m) return;
    if (m.phase === 'rally' || m.phase === 'point_over') {
      this.grabacion.push(
        crearFotogramaReplay({
          t: m.elapsedSec,
          ball: [m.ball.x, m.ball.y, m.ball.z],
          actors: m.actors.map((a) => ({ x: a.x, y: a.y, shirt: a.shirt, team: a.team })),
        }),
      );
      if (this.grabacion.length > 240) this.grabacion.shift();
      const primero = this.grabacion[0];
      if (primero && m.elapsedSec - primero.t > 7.5) this.grabacion.shift();
    }
    for (const ev of eventos) {
      if (ev.type === 'point_end' && this.grabacion.length > 6 && m.rallyHits >= this.mejorRally) {
        this.mejorRally = m.rallyHits;
        this.mejorPunto = [...this.grabacion];
      }
    }
    if (m.phase === 'serving' || m.phase === 'match_over') this.grabacion = [];
  }

  /* ==================== CARRERA RETRO SLAM ==================== */

  private abrirCarreraRetro(vistaInicial?: SeccionCarreraRetro): void {
    this.audio.playUiClick('click');
    this.drillRunner.stop();
    if (!this.activeMatch) {
      this.audio.startMusic('menu');
      this.tactilRoot?.classList.remove('visible');
    }
    this.casa.ocultar();
    if (this.historia.estaAbierto) this.historia.cerrar();
    this.screens.hide();
    if (this.onlineUi.estaActivo) this.onlineUi.ocultar();
    this.retroUi.mostrar(vistaInicial);
  }

  private iniciarPartidoRetro(
    estado: EstadoCarreraRetro,
    activo: TorneoActivo,
    rival: { nombre: string; pais: string; presetId: string },
  ): void {
    const cortos = this.extras.partidosCortos;
    const formatoId = formatoTorneo(activo.categoria, cortos);
    let dificultad = dificultadTorneo(estado, activo.categoria);
    if (this.extras.modoDificil) {
      const idx = DIFICULTADES.indexOf(dificultad);
      dificultad = DIFICULTADES[Math.min(DIFICULTADES.length - 1, idx + 1)] ?? dificultad;
    }
    const cfg = getQuickMatchConfig({
      career: null,
      opponentPresetId: rival.presetId,
      surface: activo.superficie,
      difficulty: dificultad,
      formatId: formatoId,
      mode: 'singles',
      escenario: activo.superficie,
      clima: 'despejado',
    });
    const humano = cfg.actors.find((a) => a.team === 0);
    if (humano) {
      humano.id = 'retro_human';
      humano.name = estado.nombre;
      humano.country = estado.pais;
      humano.style = estado.estilo;
      humano.favSurface = estado.superficieFav;
      humano.shirt = estado.aspecto.shirt;
      humano.shorts = estado.aspecto.shorts;
      humano.pelo = estado.aspecto.pelo;
      humano.piel = estado.aspecto.piel;
      humano.stats = statsEfectivos(estado);
      // El jugador humano usa todo su atributo Velocidad sin penalización artificial de dificultad.
      humano.difficulty = 'leyenda';
    }
    const rivalActor = cfg.actors.find((a) => a.team === 1);
    if (rivalActor) {
      rivalActor.name = rival.nombre;
      rivalActor.country = rival.pais;
      rivalActor.difficulty = dificultad;
    }
    cfg.context = 'career';
    cfg.tecnicasPermitidas = false;
    cfg.tournamentName = `${activo.nombre} · ${textoRonda(activo)}`;
    cfg.roundName = textoRonda(activo);
    this.retroPartidoPendiente = { estado: structuredClone(estado), activo: structuredClone(activo) };
    this.retroUi.ocultar();
    this.audio.playCall('whistle');
    this.startMatch(cfg, {
      confianzaInicial: felicidadInicialPartido(estado),
      staminaInicial: Math.max(10, estado.energia),
    });
    this.hud.showCallout(
      activo.nombre.toUpperCase(),
      `${textoRonda(activo)} · vs ${rival.nombre} · ${this.extras.partidosCortos ? 'partido corto' : 'formato completo'}`,
      activo.categoria === 'Grand Slam' ? 'gold' : 'lime',
      1.8,
    );
  }

  /* ==================== MULTIJUGADOR ONLINE (SERVIDOR AUTORITATIVO) ==================== */

  private abrirOnline(): void {
    this.audio.playUiClick('click');
    this.drillRunner.stop();
    if (!this.activeMatch) {
      this.audio.startMusic('menu');
      this.tactilRoot?.classList.remove('visible');
    }
    this.casa.ocultar();
    if (this.historia.estaAbierto) this.historia.cerrar();
    this.screens.hide();
    this.onlineUi.mostrar();
  }

  private cerrarSesionOnline(): void {
    const sesion = this.online;
    if (!sesion) return;
    this.online = null;
    sesion.finalizado = true;
    sesion.cliente.setCallbacks({
      onMensaje: () => undefined,
      onEstado: () => undefined,
    });
    sesion.cliente.desconectar();
  }

  private abandonarPartidaOnline(mensaje: string): void {
    if (!this.online) return;
    this.cerrarSesionOnline();
    this.activeMatch = null;
    this.activeArcade = null;
    this.activeMatchConfig = null;
    this.ultimoPartidoOnline = false;
    this.faseOnline = null;
    this.faseOnlineAccionEnviada = false;
    this.paused = false;
    this.uiState.inActiveMatch = false;
    this.mpFinalizarInvitadoPendiente = false;
    this.mpSnapshotPrevio = null;
    this.mpSnapshotActual = null;
    configurarMutadoresFisica(undefined);
    this.hud.hide();
    this.tactilRoot?.classList.remove('visible');
    this.audio.startMusic('menu');
    this.input.setMatchControlsEnabled(false);
    this.toast(mensaje, 'error');
    this.navigate('principal');
  }

  private iniciarPartidaOnline(datos: DatosPartidaOnline): void {
    this.audio.unlock();
    this.drillRunner.stop();
    if (this.historia.estaAbierto) this.historia.cerrar();
    this.casa.ocultar();
    const sala = datos.sala;
    const cfg = this.crearConfigMultijugador(
      {
        superficie: sala.superficie,
        formatoId: sala.formatoId,
        modo: sala.modo,
        nombreHost: sala.nombreHost,
        nombreInvitado: sala.nombreInvitado,
      },
      'host',
      datos.semilla,
    );
    cfg.tournamentName =
      sala.modoSala === 'ranked'
        ? `RANKED ONLINE · ${sala.nombreHost} vs ${sala.nombreInvitado}`
        : `ONLINE · ${sala.nombreHost} vs ${sala.nombreInvitado}`;
    cfg.roundName =
      sala.modoSala === 'ranked' ? 'Ranked online · servidor autoritativo' : 'Online · servidor autoritativo';

    this.ultimoPartidoOnline = true;
    this.online = {
      asiento: datos.asiento,
      cliente: datos.cliente,
      nombreLocal: datos.nombreLocal,
      nombreRival: datos.nombreRival,
      codigo: datos.codigo,
      sala,
      finalizado: false,
    };
    this.activeMatchConfig = structuredClone(cfg);
    this.activeArcade = null;
    this.activeMatch = new TennisMatch(cfg);
    this.opcionesPartidoActual = { esCarreraInmersion: false, esHistoria: false };
    this.reiniciarGrabacionYAnimos();
    this.faseOnline = null;
    this.faseOnlineAccionEnviada = false;
    this.paused = false;
    this.uiState.inActiveMatch = true;
    this.mpInputRemoto = null;
    this.mpEventosPendientes = [];
    this.mpSnapshotPrevio = null;
    this.mpSnapshotActual = null;
    this.mpTiempoSnapshotActual = 0;
    this.mpFinalizarInvitadoPendiente = false;
    this.mpSolicitudChallengeInvitado = false;
    this.onlineInputPendiente = crearEntradaNeutral();
    this.onlineAcumEnvio = 0;
    this.onlineRankedPendiente = null;

    this.screens.hide();
    this.hud.show();
    this.input.setMatchControlsEnabled(true);
    this.renderer.setSurface(cfg.surface);
    this.renderer.setAmbiente(cfg.escenario ?? cfg.surface, cfg.clima ?? 'despejado');
    this.renderer.setPreferenciasVisuales({
      sinTemblor: this.extras.sinTemblor || this.settings.reducedMotion,
      sinDestellos: this.extras.sinDestellos || this.settings.reducedMotion,
      ayudas: this.extras.ayudas,
      raquetaColor: this.extras.raquetaColor,
      cintaColor: this.extras.cintaColor,
      zapatillaColor: this.extras.zapatillaColor,
    });
    this.tactilRoot?.classList.add('visible');
    this.audio.startMusic('partido');
    for (const actor of cfg.actors) {
      if (actor.team === 1) {
        descubrirRivalMeta(actor.id, actor.name, actor.country, AI_STYLE_LABELS[actor.style] ?? actor.style);
      }
    }
    this.meta = cargarMeta();
    this.uiState.meta = this.meta;
    datos.cliente.setCallbacks({
      onMensaje: (msg) => this.alRecibirMensajeOnline(msg),
      onEstado: (estado, detalle) => this.alEstadoOnline(estado, detalle),
      onLatencia: () => undefined,
    });
    this.hud.showCallout(
      sala.modoSala === 'ranked' ? 'RANKED ONLINE · SERVIDOR AUTORITATIVO' : 'ONLINE · SERVIDOR AUTORITATIVO',
      `${datos.nombreLocal} vs ${datos.nombreRival} · sin técnicas arcade`,
      'lime',
      2.2,
    );
  }

  private enviarInputOnline(padInput: GameInputState, dt: number): void {
    const sesion = this.online;
    if (!sesion || sesion.finalizado) return;
    const pend = this.onlineInputPendiente;
    pend.moveX = padInput.moveX;
    pend.moveY = padInput.moveY;
    pend.sprint = padInput.sprint;
    pend.downHeld = padInput.downHeld;
    pend.flatHeld = padInput.flatHeld;
    pend.topspinHeld = padInput.topspinHeld;
    pend.sliceHeld = padInput.sliceHeld;
    pend.lobHeld = padInput.lobHeld;
    pend.passingHeld = Boolean(padInput.passingHeld);
    pend.punteroX = padInput.punteroX;
    pend.punteroY = padInput.punteroY;
    pend.golpeRaton = padInput.golpeRaton;
    pend.ratonGolpe = Boolean(padInput.ratonGolpe || pend.ratonGolpe);
    for (const campo of CAMPOS_EDGE_INPUT) {
      if (padInput[campo]) (pend as unknown as Record<string, unknown>)[campo] = true;
    }
    this.onlineAcumEnvio += dt;
    if (this.onlineAcumEnvio < 0.04) return;
    this.onlineAcumEnvio = 0;
    const envio: GameInputState = { ...pend };
    for (const campo of CAMPOS_EDGE_INPUT) {
      (envio as unknown as Record<string, unknown>)[campo] = Boolean(
        (pend as unknown as Record<string, unknown>)[campo],
      );
      (pend as unknown as Record<string, unknown>)[campo] = false;
    }
    const enviado = sesion.cliente.enviar({ t: 'input', input: envio });
    if (!enviado) return;
    if (!envio.flatHeld && !envio.topspinHeld && !envio.sliceHeld && !envio.lobHeld) {
      pend.ratonGolpe = false;
    }
  }

  private enviarAccionFaseOnline(accion: AccionFaseOnline): void {
    const sesion = this.online;
    if (!sesion || sesion.finalizado) return;
    sesion.cliente.enviar(accion);
    this.faseOnlineAccionEnviada = true;
  }

  private aplicarFaseOnline(estado: EstadoFaseOnline | null): void {
    const sesion = this.online;
    const match = this.activeMatch;
    const anterior = this.faseOnline;
    this.faseOnline = estado;
    if (!sesion || !match) {
      if (this.fasesRetro.activa) this.fasesRetro.reiniciar();
      this.faseOnlineAccionEnviada = false;
      return;
    }
    if (!estado) {
      if (this.fasesRetro.activa) this.fasesRetro.reiniciar();
      this.faseOnlineAccionEnviada = false;
      return;
    }
    const esMio = estado.asiento === sesion.asiento;
    if (!esMio) {
      if (this.fasesRetro.activa) this.fasesRetro.reiniciar();
      this.faseOnlineAccionEnviada = false;
      return;
    }
    const mediaPistaX =
      match.config.mode === 'doubles' ? COURT.DOUBLES_HALF_X : COURT.SINGLES_HALF_X;
    if (estado.fase === 'apuntar') {
      if (!anterior || anterior.fase !== 'apuntar' || anterior.tipo !== estado.tipo) {
        this.fasesRetro.iniciarFaseVisual(
          estado.tipo,
          match.score.serveBox,
          mediaPistaX,
          sesion.asiento,
        );
        this.onlineInputPendiente = crearEntradaNeutral();
        this.onlineAcumEnvio = 0;
      }
      this.faseOnlineAccionEnviada = false;
      return;
    }
    if (anterior?.fase === 'impacto' && this.fasesRetro.fase === 'impacto') return;
    if (this.fasesRetro.fase !== 'apuntar' && this.fasesRetro.fase !== 'impacto') {
      this.fasesRetro.iniciarFaseVisual(
        estado.tipo,
        match.score.serveBox,
        mediaPistaX,
        sesion.asiento,
      );
    }
    this.fasesRetro.prepararImpactoVisual(
      estado.duracion ?? FASE_RETRO.DURACION_IMPACTO,
      estado.factorRadio ?? 1,
      Boolean(estado.clutch),
      estado.tipo,
    );
    this.faseOnlineAccionEnviada = false;
  }

  private actualizarFaseOnline(dt: number, gesto: GestoPointerFase): void {
    const sesion = this.online;
    const estado = this.faseOnline;
    const match = this.activeMatch;
    if (!sesion || !estado || !match) return;
    if (estado.asiento !== sesion.asiento || this.faseOnlineAccionEnviada) return;
    const faseLocal = this.fasesRetro.fase;

    if (estado.fase === 'apuntar' && faseLocal === 'apuntar') {
      if (
        gesto.inicio ||
        (gesto.presionado && !gesto.fin && !this.fasesRetro.arrastrando)
      ) {
        this.fasesRetro.punteroAbajo(match, gesto.inicioX, gesto.inicioY);
      }
      if (gesto.presionado) this.fasesRetro.punteroMover(match, gesto.x, gesto.y);
      if (gesto.fin) {
        const apuntado = this.fasesRetro.fijarApuntadoVisual(match, gesto.x, gesto.y);
        if (apuntado) {
          this.enviarAccionFaseOnline({
            t: 'fase_accion',
            accion: 'apuntar',
            potencia: apuntado.potencia,
            direccion: apuntado.direccion,
          });
        }
      } else if (gesto.cancelado) {
        this.fasesRetro.cancelarApuntado(match);
      }
      return;
    }

    if (estado.fase === 'impacto' && faseLocal === 'impacto') {
      if (gesto.inicio) {
        const geometria = this.renderer.obtenerBolaFase(match, this.fasesRetro.vista());
        if (this.fasesRetro.impactoAbajo(gesto.inicioX, gesto.inicioY, geometria)) {
          this.renderer.marcarToqueFase(gesto.inicioX, gesto.inicioY);
        }
      }
      if (gesto.fin) {
        const resultado = this.fasesRetro.impactoSoltar(gesto.x, gesto.y);
        if (resultado) {
          const efecto: 'flat' | 'topspin' | 'slice' | 'lob' | 'drop' =
            resultado.shot === 'topspin' ||
            resultado.shot === 'slice' ||
            resultado.shot === 'lob' ||
            resultado.shot === 'drop'
              ? resultado.shot
              : 'flat';
          this.enviarAccionFaseOnline({ t: 'fase_accion', accion: 'impacto', efecto });
          return;
        }
      } else if (gesto.cancelado) {
        this.fasesRetro.impactoCancelar();
      }
      if (this.fasesRetro.fase === 'impacto' && !this.faseOnlineAccionEnviada) {
        const fallo = this.fasesRetro.impactoActualizar(dt);
        if (fallo) this.enviarAccionFaseOnline({ t: 'fase_accion', accion: 'fallo' });
      }
    }
  }

  private alRecibirMensajeOnline(msg: MensajeOnline): void {
    if (msg.t === 'fase') {
      this.aplicarFaseOnline(msg.estado);
      return;
    }
    if (msg.t === 'estado') {
      if (!this.online || !this.activeMatch) return;
      const espejado = this.online.asiento === 1;
      const estado = espejado ? espejarSnapshotPartido(msg.estado) : msg.estado;
      this.mpSnapshotPrevio = this.mpSnapshotActual ?? estado;
      this.mpSnapshotActual = estado;
      this.mpTiempoSnapshotActual = performance.now();
      if (estado.eventos.length > 0) {
        const eventos: EventoRed[] = espejado
          ? estado.eventos.map((ev) => (typeof ev.won === 'boolean' ? { ...ev, won: !ev.won } : ev))
          : estado.eventos;
        this.procesarEventosMatch(eventos, false);
      }
      if (estado.fase === 'match_over') {
        this.mpFinalizarInvitadoPendiente = true;
      }
      return;
    }
    if (msg.t === 'fin') {
      if (msg.ranked) {
        this.onlineRankedPendiente = msg.ranked;
        this.onlineUi.registrarEloServidor(msg.ranked.elo);
      }
      return;
    }
    if (msg.t === 'error') {
      this.toast(msg.mensaje, 'error');
    }
  }

  private alEstadoOnline(estado: string, detalle?: string): void {
    if (!this.online || this.online.finalizado) return;
    if (estado === 'error' || (estado === 'desconectado' && this.activeMatch)) {
      const mensaje = detalle ?? 'Se perdió la conexión con el servidor online.';
      this.abandonarPartidaOnline(`Partida online interrumpida: ${mensaje}`);
    }
  }

  private jugarBotOnline(
    modo: 'rapida' | 'ranked',
    sala: { superficie: SurfaceId; formatoId: MatchFormatId; modo: MatchMode; dificultad: DifficultyId },
  ): void {
    const cfg = getQuickMatchConfig({
      career: this.career,
      opponentPresetId: 'preset_hugo',
      surface: sala.superficie,
      difficulty: sala.dificultad,
      formatId: modo === 'ranked' ? 'pro' : sala.formatoId,
      mode: sala.modo,
    });
    cfg.context = 'quick';
    cfg.tecnicasPermitidas = false;
    cfg.tournamentName =
      modo === 'ranked'
        ? 'BOT ONLINE · PRÁCTICA (NO CUENTA PARA RANKED)'
        : 'BOT ONLINE · PRÁCTICA';
    cfg.roundName = 'Rival controlado por IA · se avisa que es un bot';
    this.startMatch(cfg);
    this.ultimoPartidoOnline = true;
    this.toast('Modo práctica online: tu rival es un BOT, no un jugador humano.', 'info');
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
      this.activeArcade = null;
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
    // Regla competitiva: habilidades arcade desactivadas en P2P/ranked.
    cfg.tecnicasPermitidas = false;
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
    this.ultimoPartidoOnline = false;
    this.drillRunner.stop();
    this.casa.ocultar();
    this.mpSala = { ...sala };
    this.uiState.multijugador.superficie = sala.superficie;
    this.uiState.multijugador.formatoId = sala.formatoId;
    this.uiState.multijugador.modo = sala.modo ?? 'singles';
    this.uiState.multijugador.listoLocal = false;
    this.uiState.multijugador.listoRival = false;
    this.uiState.multijugador.rivalNombre = rol === 'host' ? sala.nombreInvitado : sala.nombreHost;

    const cfg = this.crearConfigMultijugador(sala, rol, semilla);
    this.activeMatchConfig = structuredClone(cfg);
    if (rol === 'host') {
      this.activeArcade = new PartidaArcade(
        cfg,
        { tecnicasActivas: false, tecnicasHumano: [], tecnicasRival: [] },
        crearRngSemilla(semilla),
      );
      this.activeMatch = this.activeArcade.match;
    } else {
      this.activeArcade = null;
      this.activeMatch = new TennisMatch(cfg);
    }
    this.opcionesPartidoActual = { esCarreraInmersion: false, esHistoria: false };
    this.reiniciarGrabacionYAnimos();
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
      `${sala.nombreHost} vs ${sala.nombreInvitado} · sin habilidades arcade`,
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
      this.activeArcade = null;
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
                passingHeld: nuevo.passingHeld || anterior.passingHeld,
                passingPressed: nuevo.passingPressed || anterior.passingPressed,
                passingReleased: nuevo.passingReleased || anterior.passingReleased,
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
    this.fasesRetro.reiniciar();
    this.aproximacionRedTimer = 0;
    this.faseOnline = null;
    this.faseOnlineAccionEnviada = false;
    this.renderer.setVistaFasesRetro(null);
    this.renderer.setAvisoFaseOnline(null);
    const summary = match.buildSummary();
    const retroPendiente = this.retroPartidoPendiente;
    this.retroPartidoPendiente = null;
    if (retroPendiente) {
      // Carrera Retro Slam: el partido alimenta el torneo, misiones de entrenadora,
      // desgaste de equipo y la rueda de prensa (no pasa por la pantalla de resultado clásica).
      this.meta = registrarEventoMeta('partido');
      if (summary.won) this.meta = registrarEventoMeta('victoria');
      if (summary.stats.aces > 0) this.meta = registrarEventoMeta('ace', summary.stats.aces);
      if (summary.stats.perfectHits > 0) {
        this.meta = registrarEventoMeta('golpePerfecto', summary.stats.perfectHits);
      }
      this.uiState.meta = this.meta;
      this.uiState.lastSummary = summary;
      configurarMutadoresFisica(undefined);
      this.hud.hide();
      this.tactilRoot?.classList.remove('visible');
      this.audio.startMusic('menu');
      this.input.setMatchControlsEnabled(false);
      this.uiState.inActiveMatch = false;
      this.activeMatch = null;
      this.activeArcade = null;
      this.activeMatchConfig = null;
      this.paused = false;
      this.opcionesPartidoActual = { esCarreraInmersion: false, esHistoria: false };
      this.retroUi.mostrarResultadoPartido({
        gano: summary.won,
        marcador: summary.scoreText,
        topSpins: summary.stats.topspins ?? 0,
        lobs: summary.stats.lobs ?? 0,
        matchPointsSaved: summary.stats.matchPointsSaved ?? 0,
      });
      return;
    }
    const eraOnline = Boolean(this.online);
    const asientoOnline = this.online?.asiento ?? 0;
    const rankedOnline = this.onlineRankedPendiente;
    this.onlineRankedPendiente = null;
    const espejarResumen =
      (summary.config.context === 'multijugador' && !eraOnline && this.uiState.red.rol === 'invitado') ||
      (eraOnline && asientoOnline === 1);
    if (espejarResumen) {
      summary.won = summary.score.winnerTeam === 1;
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
    const eraCarrera = summary.config.context === 'career';
    const eraHistoria = summary.config.context === 'historia';
    const eraCarreraInmersion = this.opcionesPartidoActual.esCarreraInmersion && eraCarrera;
    let reward: ReturnType<typeof applyTournamentMatchResult> = null;
    if (eraCarrera && this.career) {
      reward = applyTournamentMatchResult(
        this.career,
        summary.won,
        summary.scoreText,
        summary.stats.maxSpeedKmh,
      );
      if (reward) summary.rewardInfo = reward;
      saveCareer(this.career);
      this.uiState.career = this.career;
    }

    // Progreso global: logros, reto diario y ranked local.
    this.meta = registrarEventoMeta('partido');
    if (summary.won) this.meta = registrarEventoMeta('victoria');
    if (summary.stats.aces > 0) this.meta = registrarEventoMeta('ace', summary.stats.aces);
    if (summary.stats.perfectHits > 0) {
      this.meta = registrarEventoMeta('golpePerfecto', summary.stats.perfectHits);
    }
    if (summary.config.context === 'ranked' && this.rankedPendiente) {
      const res = registrarPartidaRanked(this.ranked, {
        gano: summary.won,
        eloRival: this.rankedPendiente.eloRival,
        rival: this.rankedPendiente.rivalNombre,
        marcador: summary.scoreText,
      });
      this.ranked = res.estado;
      this.uiState.ranked = this.ranked;
      if (summary.won) this.meta = registrarEventoMeta('rankedVictoria');
      const signo = res.delta >= 0 ? '+' : '';
      this.toast(
        `Ranked: ${signo}${res.delta} ELO (${res.estado.elo}) · ${res.divisionDespues.nombre}${res.subio ? ' · ¡ASCENSO!' : res.bajo ? ' · baja de división' : ''}`,
        res.delta >= 0 ? 'ok' : 'info',
      );
      if (hayRankedRemotoConfigurado()) {
        const pendiente = this.rankedPendiente;
        void enviarResultadoRankedRemoto({
          nombre: this.career?.playerName ?? 'TU TENISTA',
          rival: pendiente.rivalNombre,
          eloRival: pendiente.eloRival,
          gano: summary.won,
          marcador: summary.scoreText,
          temporada: res.estado.temporada,
        }).then((remoto) => {
          if (!remoto.ok) {
            this.toast(`Ranked global no disponible (${remoto.error ?? 'error'}); progreso guardado en local.`, 'info');
          }
        });
      }
      this.rankedPendiente = null;
    }
    if (this.retoDiarioActivo) {
      if (summary.won) {
        marcarRetoCompletado();
        this.meta = cargarMeta();
        this.toast('¡Reto diario completado! Vuelve mañana para el siguiente.', 'ok');
      } else {
        this.toast('Reto diario no superado. Puedes intentarlo de nuevo cuando quieras.', 'info');
      }
      this.retoDiarioActivo = false;
    }
    if (eraOnline) {
      this.ultimoPartidoOnline = true;
      this.cerrarSesionOnline();
      this.activeMatchConfig = null;
      if (rankedOnline) {
        if (summary.won) this.meta = registrarEventoMeta('rankedVictoria');
        this.uiState.meta = this.meta;
      }
    }
    this.uiState.meta = this.meta;
    this.uiState.lastSummary = summary;
    configurarMutadoresFisica(undefined);
    this.hud.hide();
    this.tactilRoot?.classList.remove('visible');
    this.audio.startMusic('menu');
    this.input.setMatchControlsEnabled(false);
    this.uiState.inActiveMatch = false;
    this.activeMatch = null;
    this.activeArcade = null;
    this.paused = false;

    if (eraHistoria) {
      this.opcionesPartidoActual.esHistoria = false;
      this.historia.alRecibirResultado(summary.won);
      return;
    }

    if (eraCarreraInmersion && this.career) {
      this.opcionesPartidoActual.esCarreraInmersion = false;
      const rival = summary.config.actors.find((a) => a.team === 1 && a.doublesSide === 'deuce');
      const torneo = summary.config.tournamentName ?? 'Torneo ATP';
      const post = generarPostPartido(this.inmersion, {
        won: summary.won,
        rivalNombre: rival?.name ?? 'RIVAL',
        torneo,
        marcador: summary.scoreText,
        superficie: summary.config.surface,
        esFinalTorneo: Boolean(reward?.tournamentWon),
      });
      this.setInmersion(post.estado);
      this.postPartido.mostrar({
        torneo,
        rival: rival?.name ?? 'RIVAL',
        marcador: summary.scoreText,
        won: summary.won,
        esFinal: Boolean(reward?.tournamentWon),
        premio: post.premio,
        portada: post.portada,
        redes: post.redes,
        patrociniosCumplidos: post.patrociniosCumplidos,
        fotogramas: this.extras.repeticiones ? this.mejorPunto : [],
        superficie: summary.config.surface,
      });
      return;
    }

    this.navigate('resultado');
  }

  /* ==================== RETRO SLAM: FASES CON PAUSA TOTAL ==================== */

  /** Las fases solo se aplican a partidas offline con jugador humano; nunca a multijugador/online. */
  private esPartidaElegibleFases(): boolean {
    const match = this.activeMatch;
    const cfg = this.activeMatchConfig;
    if (!match || !cfg) return false;
    if (this.online) return false;
    if (cfg.context === 'multijugador' || cfg.context === 'demo') return false;
    const humano = match.getHumanActor();
    return Boolean(humano && humano.team === 0);
  }

  private detectarInicioFase(match: TennisMatch): boolean {
    if (this.fasesRetro.activa) return true;
    if (match.phase === 'serving') {
      const server = match.getServerActor();
      const humano = match.getHumanActor();
      if (humano && server.id === humano.id && server.controller === 'human') {
        this.aproximacionRedTimer = 0;
        this.fasesRetro.iniciarFase1(match, 'saque');
        return true;
      }
      return false;
    }
    if (match.phase === 'rally' && debeCongelarGolpe(match)) {
      this.aproximacionRedTimer = 0;
      this.fasesRetro.iniciarFase1(match, 'golpe');
      return true;
    }
    return false;
  }

  private puedeSubirRed(match: TennisMatch): boolean {
    const humano = match.getHumanActor();
    if (!humano || match.phase !== 'rally' || !match.ball.inPlay) return false;
    if (match.ball.lastTeam === null || match.ball.lastTeam === humano.team) return false;
    return true;
  }

  private crearEntradaAutoRun(match: TennisMatch, dt: number): GameInputState {
    const entrada = crearEntradaNeutral();
    if (this.aproximacionRedTimer > 0) {
      this.aproximacionRedTimer = Math.max(0, this.aproximacionRedTimer - dt);
      if (this.puedeSubirRed(match)) entrada.moveY = -1;
    }
    return entrada;
  }

  private pasoPartidaOffline(dt: number, entrada: GameInputState): EventoPartida[] {
    if (this.activeArcade) {
      this.activeArcade.step(dt, entrada);
      return this.activeArcade.drainEvents();
    }
    const match = this.activeMatch;
    if (!match) return [];
    match.step(dt, entrada);
    return match.drainEvents();
  }

  private procesarEventosPartidaOffline(eventos: EventoPartida[]): void {
    this.procesarEventosMatch(eventos, false);
    this.actualizarInmersionDurantePartido(eventos);
    this.actualizarSonidosCancha();
    this.registrarFotograma(eventos);
    if (this.activeMatch && this.activeMatch.phase === 'match_over') {
      this.finalizarPartidoLocal(this.activeMatch);
    }
  }

  private ejecutarResultadoFase(resultado: ResultadoFaseGolpe): void {
    const match = this.activeMatch;
    if (!match) return;
    let eventos: EventoPartida[];
    if (resultado.tipo === 'saque') {
      const opcionesSaque = {
        potencia: resultado.potencia,
        objetivoX: resultado.saqueObjetivoX ?? resultado.aimX,
        objetivoY: resultado.saqueObjetivoY ?? resultado.aimY,
      };
      if (this.activeArcade) {
        this.activeArcade.ejecutarSaqueFases(resultado.shot, opcionesSaque);
        eventos = this.activeArcade.drainEvents();
      } else {
        const server = match.getServerActor();
        match.executeServe(server, resultado.shot, resultado.calidad, 0, opcionesSaque);
        eventos = match.drainEvents();
      }
    } else {
      const opcionesGolpe = {
        shotType: resultado.shot,
        aimX: resultado.aimX,
        aimY: resultado.aimY,
        potencia: resultado.potencia,
        calidad: resultado.calidad,
        fallo: resultado.fallo,
      };
      if (this.activeArcade) {
        this.activeArcade.ejecutarGolpeFases(opcionesGolpe);
        eventos = this.activeArcade.drainEvents();
      } else {
        match.ejecutarGolpeFases(opcionesGolpe);
        eventos = match.drainEvents();
      }
    }
    this.procesarEventosPartidaOffline(eventos);
  }

  /** Bucle de juego offline: congelado en Fase 1/Fase 2; auto-run y peloteo en el resto. */
  private actualizarPartidoConFases(dt: number, gesto: GestoPointerFase): void {
    const match = this.activeMatch;
    if (!match) return;
    const fase = this.fasesRetro.fase;

    if (fase === 'apuntar') {
      if (
        gesto.inicio ||
        (gesto.presionado && !gesto.fin && !this.fasesRetro.arrastrando)
      ) {
        this.fasesRetro.punteroAbajo(match, gesto.inicioX, gesto.inicioY);
      }
      if (gesto.presionado) this.fasesRetro.punteroMover(match, gesto.x, gesto.y);
      if (gesto.fin) {
        this.fasesRetro.punteroArriba(match, gesto.x, gesto.y);
      } else if (gesto.cancelado) {
        this.fasesRetro.cancelarApuntado(match);
      }
      return;
    }

    if (fase === 'impacto') {
      if (gesto.inicio) {
        const geometria = this.renderer.obtenerBolaFase(match, this.fasesRetro.vista());
        if (this.fasesRetro.impactoAbajo(gesto.inicioX, gesto.inicioY, geometria)) {
          this.renderer.marcarToqueFase(gesto.inicioX, gesto.inicioY);
        }
      }
      if (gesto.fin) {
        const resultado = this.fasesRetro.impactoSoltar(gesto.x, gesto.y);
        if (resultado) this.ejecutarResultadoFase(resultado);
      } else if (gesto.cancelado) {
        this.fasesRetro.impactoCancelar();
      }
      if (this.fasesRetro.fase === 'impacto') {
        const resultado = this.fasesRetro.impactoActualizar(dt);
        if (resultado) this.ejecutarResultadoFase(resultado);
      }
      return;
    }

    // Fase de carrera automática: opcional swipe arriba para subir a la red.
    if (
      gesto.fin &&
      this.puedeSubirRed(match) &&
      esSwipeArriba(gesto.inicioX, gesto.inicioY, gesto.x, gesto.y)
    ) {
      this.aproximacionRedTimer = 0.95;
    }

    if (this.detectarInicioFase(match)) return;

    const entrada = this.crearEntradaAutoRun(match, dt);
    const eventos = this.pasoPartidaOffline(dt, entrada);
    this.procesarEventosPartidaOffline(eventos);
    if (this.activeMatch === match) {
      this.detectarInicioFase(match);
    }
  }

  /* ==================== BUCLE PRINCIPAL ==================== */

  private readonly loop = (ts: number): void => {
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    // Contexto para la zona de contacto pointer: posición real de la bola en pantalla.
    this.renderer.asegurarTamano();
    const conFases = this.esPartidaElegibleFases();
    const faseOnlineActiva = Boolean(this.online && this.faseOnline);
    const faseOnlineMia = faseOnlineActiva && this.online?.asiento === this.faseOnline?.asiento;
    const usarModoFases = conFases || faseOnlineActiva;
    this.input.setModoFases(usarModoFases);
    if (!conFases && !faseOnlineActiva) {
      if (this.fasesRetro.activa) this.fasesRetro.reiniciar();
      this.renderer.setVistaFasesRetro(null);
      this.renderer.setAvisoFaseOnline(null);
    }
    if (this.activeMatch) {
      this.input.setContextoCombate({
        bola: this.renderer.obtenerBolaPantalla(this.activeMatch),
        esSaque: this.activeMatch.phase === 'serving',
      });
    } else {
      this.input.setContextoCombate({ bola: null, esSaque: false });
    }
    const padInput = this.input.poll();
    const gestoFases = this.input.getGestoFases();
    this.renderer.setIndicadorPointer(
      this.activeMatch && !usarModoFases ? this.input.getIndicadorPointer() : null,
    );
    this.uiState.gamepadName = '';

    if (padInput.mutePressed) this.toggleMute();
    if (padInput.cameraPressed) this.cycleCamera();

    // Confirmación con mando en overlays (historia / pre-partido).
    const confirmarPad = Boolean(padInput.anyConfirmPressed);
    if (this.historia.estaAbierto) {
      if (confirmarPad && !this.menuPadConfirm) this.historia.avanzar();
      this.menuPadConfirm = confirmarPad;
    } else if (this.prePartido.estaActivo) {
      if (confirmarPad && !this.menuPadConfirm) this.prePartido.alConfirmar();
      this.menuPadConfirm = confirmarPad;
    } else if (!this.activeMatch && !this.postPartido.estaActivo) {
      if (padInput.pausePressed && this.uiState.screen === 'pausa') this.togglePause();
      this.navegarMenuConMando(padInput);
    }

    if (padInput.pausePressed && this.activeMatch) this.togglePause();

    if (this.activeMatch) {
      const esOnline = Boolean(this.online);
      const esMultijugador = this.activeMatchConfig?.context === 'multijugador' && !esOnline;
      const esInvitado = esMultijugador && this.uiState.red.rol === 'invitado';
      if (!this.paused) {
        if (esOnline || esInvitado) {
          this.actualizarRenderInvitado();
          if (esOnline && faseOnlineActiva) {
            this.actualizarFaseOnline(dt, gestoFases);
          } else if (!this.mpFinalizarInvitadoPendiente) {
            if (esOnline) this.enviarInputOnline(padInput, dt);
            else this.enviarInputInvitado(padInput);
          }
          if (this.mpFinalizarInvitadoPendiente) {
            this.finalizarPartidoInvitado();
          }
        } else if (conFases) {
          this.actualizarPartidoConFases(dt, gestoFases);
        } else {
          let inputRemoto: GameInputState | undefined;
          if (esMultijugador) {
            const remoto = this.mpInputRemoto;
            if (remoto) {
              inputRemoto = remoto;
              this.mpInputRemoto = sinBordesEntrada(remoto);
            }
          }
          let eventos: EventoPartida[];
          if (this.activeArcade) {
            this.activeArcade.step(dt, padInput, inputRemoto);
            eventos = this.activeArcade.drainEvents();
          } else {
            this.activeMatch.step(dt, padInput, inputRemoto);
            eventos = this.activeMatch.drainEvents();
          }
          this.procesarEventosMatch(eventos, false);
          this.actualizarInmersionDurantePartido(eventos);
          this.actualizarSonidosCancha();
          if (!esMultijugador) this.registrarFotograma(eventos);

          if (esMultijugador && this.activeMatch) {
            for (const ev of eventos) {
              if (
                ev.type === 'tecnica' ||
                ev.type === 'choque_inicio' ||
                ev.type === 'choque_fin' ||
                ev.type === 'espiritu'
              ) {
                continue;
              }
              this.mpEventosPendientes.push({ ...ev });
            }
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
        const vista = this.activeArcade && !esInvitado ? this.activeArcade.getVista() : null;
        const sc = partidoActual.score;
        const momentoCaliente =
          !sc.matchOver &&
          (partidoActual.isMatchPoint() ||
            (sc.isTiebreak && Math.max(sc.tiebreakPoints[0], sc.tiebreakPoints[1]) >= 6) ||
            (!sc.isTiebreak && sc.points[0] >= 3 && sc.points[1] >= 3));
        if (!this.paused && !esInvitado) {
          this.audio.startMusic(momentoCaliente ? 'decisivo' : 'partido');
        }
        if (conFases) {
          this.renderer.setVistaFasesRetro(this.paused ? null : this.fasesRetro.vista());
          this.renderer.setAvisoFaseOnline(null);
        } else if (faseOnlineActiva) {
          if (this.paused) {
            this.renderer.setVistaFasesRetro(null);
            this.renderer.setAvisoFaseOnline(null);
          } else if (faseOnlineMia) {
            const mostrarVista = this.fasesRetro.fase !== 'en_juego';
            this.renderer.setVistaFasesRetro(mostrarVista ? this.fasesRetro.vista() : null);
            this.renderer.setAvisoFaseOnline(
              mostrarVista
                ? null
                : {
                    titulo: 'GOLPE ENVIADO',
                    subtitulo: 'EL SERVIDOR REANUDA EL PARTIDO',
                    color: '#a3e635',
                  },
            );
          } else {
            this.renderer.setVistaFasesRetro(null);
            const estadoOnline = this.faseOnline;
            this.renderer.setAvisoFaseOnline(
              estadoOnline
                ? {
                    titulo:
                      estadoOnline.fase === 'apuntar'
                        ? 'RIVAL · FASE 1 · APUNTANDO'
                        : 'RIVAL · FASE 2 · IMPACTO',
                    subtitulo:
                      estadoOnline.tipo === 'saque'
                        ? 'SAQUE EN PAUSA TOTAL · ESPERA AL RIVAL'
                        : 'PARTIDO CONGELADO · ESPERA AL RIVAL',
                    color: estadoOnline.clutch ? '#f87171' : '#38bdf8',
                  }
                : null,
            );
          }
        } else {
          this.renderer.setVistaFasesRetro(null);
          this.renderer.setAvisoFaseOnline(null);
        }
        const congelarRender =
          faseOnlineActiva || (conFases && (this.fasesRetro.activa || this.paused));
        const renderDt = congelarRender ? 0 : dt;
        this.renderer.render(partidoActual, renderDt, false, vista);
        this.hud.update(partidoActual, dt, {
          muted: this.settings.muted,
          camera: this.settings.camera,
          mandoConectado: false,
          nombreMando: '',
        });
      } else {
        this.demoArcade.step(dt, crearEntradaNeutral());
        this.demoArcade.drainEvents();
        if (this.demoArcade.match.phase === 'match_over') {
          this.demoArcade = new PartidaArcade(buildDemoMatchConfig(), { tecnicasActivas: false });
        }
        this.renderer.render(this.demoArcade.match, dt, true, null);
      }
    } else {
      // Demo IA vs IA 2D en vivo detrás de todos los menús.
      if (!this.paused) {
        this.demoArcade.step(dt, crearEntradaNeutral());
        this.demoArcade.drainEvents();
        if (this.demoArcade.match.phase === 'match_over') {
          this.demoArcade = new PartidaArcade(buildDemoMatchConfig(), { tecnicasActivas: false });
        }
      }
      this.renderer.render(this.demoArcade.match, dt, true, null);
    }

    requestAnimationFrame(this.loop);
  };
}

new ArcadeTennisApp();
