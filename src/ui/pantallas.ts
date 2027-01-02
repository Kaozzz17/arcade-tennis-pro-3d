import {
  getCurrentEvent,
  getEffectivePlayerStats,
  getPartnerCandidates,
  getPlayerCurrentMatch,
  getPlayerEntry,
  roundLabel,
} from '../career/carrera';
import { cargarCarreraRetro, nivelEstrella } from '../career/retro';
import {
  AI_STYLE_LABELS,
  CLIMAS,
  CLIMA_LABELS,
  COACHES,
  DIFICULTADES,
  DIFFICULTY_LABELS,
  ESCENARIOS,
  ESCENARIO_LABELS,
  HAIR_PALETTE,
  MATCH_FORMATS,
  MAX_UPGRADE_LEVEL,
  PHYSIO_COST_INJURED,
  PHYSIO_COST_NORMAL,
  QUICK_MATCH_PRESETS,
  RACKETS,
  SHIRT_PALETTE,
  SKIN_PALETTE,
  STAT_LABELS,
  SURFACES,
  TIER_RULES,
  TOTAL_WEEKS,
} from '../core/constants';
import type {
  AIStyle,
  CameraMode,
  CareerSave,
  ClimaId,
  CoachId,
  DifficultyId,
  EscenarioId,
  EstadoRedP2P,
  GameSettings,
  GraphicsQuality,
  MatchFormatId,
  MatchMode,
  MatchSummary,
  RacketId,
  RankingEntry,
  ScreenId,
  StatKey,
  SurfaceId,
} from '../types/game';
import { etiquetaEstadoRed } from '../core/red';
import { crearTenistaFicticio, TOTAL_TENISTAS_FICTICIOS } from '../career/tenistas';
import {
  clasificacionRankedLocal,
  divisionDeElo,
  progresoDivision,
  type EstadoRanked,
} from '../core/ranked';
import {
  COSMETICOS_COLOR,
  LOGROS,
  fechaHoyClave,
  logrosCompletados,
  retoDiario,
  type EstadoMeta,
} from '../core/meta';
import {
  COLORES_INTERFAZ,
  ETIQUETAS_ACCION,
  type AccionTeclado,
  type PreferenciasJuego,
} from '../core/preferencias';
import {
  DRILL_CATALOG,
  estrellasMinijuego,
  loadMinigameRecords,
  type MinijuegoId,
} from './drills';
import type { SeccionCarreraRetro } from './carreraRetroUi';

export interface QuickDraft {
  opponentPresetId: string;
  surface: SurfaceId;
  difficulty: DifficultyId;
  formatId: MatchFormatId;
  mode: MatchMode;
  /** Habilidades arcade (Espíritu y técnicas): opcionales en partido rápido. */
  tecnicas: boolean;
  escenario: EscenarioId;
  clima: ClimaId;
  bolaGigante: boolean;
  gravedadLunar: boolean;
}

export interface MultiplayerUIState {
  nombreLocal: string;
  superficie: SurfaceId;
  formatoId: MatchFormatId;
  modo: MatchMode;
  codigoInvitacion: string;
  codigoRespuesta: string;
  listoLocal: boolean;
  listoRival: boolean;
  rivalNombre: string;
  mensajeDesconexion: string;
}

export interface UIState {
  screen: ScreenId;
  career: CareerSave | null;
  settings: GameSettings;
  quickDraft: QuickDraft;
  inspectPlayerId: string | null;
  rankingSearch: string;
  rankingStyleFilter: AIStyle | 'all';
  rankingSurfaceFilter: SurfaceId | 'all';
  lastSummary: MatchSummary | null;
  inActiveMatch: boolean;
  gamepadName: string;
  red: EstadoRedP2P;
  multijugador: MultiplayerUIState;
  extras: PreferenciasJuego;
  ranked: EstadoRanked;
  meta: EstadoMeta;
}

export interface ScreenActions {
  navigate: (screen: ScreenId) => void;
  abrirOnline: () => void;
  abrirCarreraRetro: (vista?: SeccionCarreraRetro) => void;
  startQuickMatch: () => void;
  updateQuickDraft: (patch: Partial<QuickDraft>) => void;
  createCareer: (payload: {
    playerName: string;
    country: string;
    style: AIStyle;
    favSurface: SurfaceId;
    shirt: string;
    pelo: string;
    piel: string;
  }) => void;
  deleteCareer: () => void;
  enterTournament: () => void;
  playTournamentMatch: () => void;
  startExhibition: () => void;
  restWeek: () => void;
  usePhysio: () => void;
  setPartner: (id: string) => void;
  upgradeStat: (stat: StatKey) => void;
  buyOrEquipRacket: (id: RacketId) => void;
  hireCoach: (id: CoachId) => void;
  launchDrill: (id: MinijuegoId) => void;
  updateExtras: (patch: Partial<PreferenciasJuego>) => void;
  setTecla: (accion: AccionTeclado, codigo: string | null) => void;
  resetTeclas: () => void;
  playRanked: () => void;
  playDaily: () => void;
  inspectPlayer: (id: string) => void;
  setRankingSearch: (q: string) => void;
  setRankingStyleFilter: (f: AIStyle | 'all') => void;
  setRankingSurfaceFilter: (f: SurfaceId | 'all') => void;
  updateSettings: (patch: Partial<GameSettings>) => void;
  resumeMatch: () => void;
  restartMatch: () => void;
  quitMatchToMenu: () => void;
  afterResultAction: () => void;
  setMpDraft: (patch: Partial<MultiplayerUIState>) => void;
  setMpConfig: (
    patch: Partial<Pick<MultiplayerUIState, 'superficie' | 'formatoId' | 'modo'>>,
  ) => void;
  entrarComoHost: () => void;
  entrarComoInvitado: () => void;
  crearSalaHost: () => void;
  conectarRespuestaHost: () => void;
  generarRespuestaInvitado: () => void;
  copiarCodigoMp: (campo: 'invitacion' | 'respuesta') => void;
  alternarListoMp: () => void;
  iniciarPartidoMp: () => void;
  desconectarMp: () => void;
  volverAlMenuDesdeMp: () => void;
  irAlHubMp: () => void;
}

function escaparHtml(valor: string): string {
  return valor
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderRadarSvg(stats: Record<StatKey, number>, color = '#d6fe00'): string {
  const keys: StatKey[] = ['pot', 'saq', 'vel', 'res', 'pre'];
  const labels = ['POT', 'SAQ', 'VEL', 'RES', 'PRE'];
  const cx = 110;
  const cy = 110;
  const maxR = 76;

  const poly = (scale: number): string =>
    keys
      .map((_, i) => {
        const ang = -Math.PI / 2 + (i * Math.PI * 2) / 5;
        const r = maxR * scale;
        return `${cx + Math.cos(ang) * r},${cy + Math.sin(ang) * r}`;
      })
      .join(' ');

  const dataPoly = keys
    .map((k, i) => {
      const ang = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      const val = Math.max(0.2, Math.min(1.05, stats[k] ?? 0.5));
      const r = maxR * val;
      return `${cx + Math.cos(ang) * r},${cy + Math.sin(ang) * r}`;
    })
    .join(' ');

  const textNodes = labels
    .map((lbl, i) => {
      const ang = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      const r = maxR + 20;
      const x = cx + Math.cos(ang) * r;
      const y = cy + Math.sin(ang) * r + 4;
      return `<text x="${x}" y="${y}" text-anchor="middle" fill="#94a3b8" font-family="monospace" font-size="11" font-weight="700">${lbl}</text>`;
    })
    .join('');

  return `
    <svg viewBox="0 0 220 220" width="210" height="210" aria-label="Gráfico radar">
      <polygon points="${poly(1)}" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="1"/>
      <polygon points="${poly(0.66)}" fill="none" stroke="rgba(255,255,255,0.1)" stroke-width="1"/>
      <polygon points="${poly(0.33)}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>
      <polygon points="${dataPoly}" fill="rgba(214,254,0,0.2)" stroke="${color}" stroke-width="2.5"/>
      ${textNodes}
    </svg>
  `;
}

function statPct(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v * 100)));
}

function renderStatBars(stats: Record<StatKey, number>): string {
  const keys: StatKey[] = ['pot', 'pre', 'saq', 'vel', 'res'];
  return keys
    .map((k) => {
      const pct = statPct(stats[k] ?? 0.5);
      return `
        <div class="stat-bar-row">
          <span>${STAT_LABELS[k]}</span>
          <div class="stat-bar-track"><div class="stat-bar-fill" style="width:${pct}%"></div></div>
          <strong>${pct}</strong>
        </div>
      `;
    })
    .join('');
}

function getInspectedEntry(state: UIState): RankingEntry | null {
  const c = state.career;
  if (!c) return null;
  if (state.inspectPlayerId) {
    return c.rankings.find((r) => r.id === state.inspectPlayerId) ?? getPlayerEntry(c);
  }
  return getPlayerEntry(c);
}

export class ScreenManager {
  private readonly root: HTMLElement;
  private createDraft = {
    playerName: 'ALEX VEGA',
    country: 'ESP',
    style: 'equilibrado' as AIStyle,
    favSurface: 'dura' as SurfaceId,
    shirt: '#d6fe00',
    pelo: HAIR_PALETTE[1]!,
    piel: SKIN_PALETTE[1]!,
  };

  constructor(root: HTMLElement) {
    this.root = root;
  }

  hide(): void {
    this.root.classList.remove('active');
    this.root.innerHTML = '';
  }

  render(state: UIState, actions: ScreenActions): void {
    this.root.classList.add('active');
    const s = state.screen;

    if (s === 'principal') {
      this.renderPrincipal(state, actions);
    } else if (s === 'rapido') {
      this.renderRapido(state, actions);
    } else if (s === 'crear_jugador') {
      this.renderCrearJugador(actions);
    } else if (s === 'carrera') {
      this.renderCarrera(state, actions);
    } else if (s === 'torneo') {
      this.renderTorneo(state, actions);
    } else if (s === 'cuadro') {
      this.renderCuadro(state, actions);
    } else if (s === 'calendario') {
      this.renderCalendario(state, actions);
    } else if (s === 'entrenar') {
      this.renderEntrenar(state, actions);
    } else if (s === 'mejoras') {
      this.renderMejoras(state, actions);
    } else if (s === 'raquetas') {
      this.renderRaquetas(state, actions);
    } else if (s === 'ranking') {
      this.renderRanking(state, actions);
    } else if (s === 'ficha') {
      this.renderFicha(state, actions);
    } else if (s === 'historial') {
      this.renderHistorial(state, actions);
    } else if (s === 'ajustes') {
      this.renderAjustes(state, actions);
    } else if (s === 'como_jugar') {
      this.renderComoJugar(actions);
    } else if (s === 'pausa') {
      this.renderPausa(state, actions);
    } else if (s === 'resultado') {
      this.renderResultado(state, actions);
    } else if (s === 'multijugador') {
      this.renderMultijugadorHub(state, actions);
    } else if (s === 'multijugador_host') {
      this.renderMultijugadorHost(state, actions);
    } else if (s === 'multijugador_unir') {
      this.renderMultijugadorUnir(state, actions);
    } else if (s === 'multijugador_lobby') {
      this.renderMultijugadorLobby(state, actions);
    } else if (s === 'multijugador_desconectado') {
      this.renderMultijugadorDesconectado(state, actions);
    } else if (s === 'ranked') {
      this.renderRanked(state, actions);
    } else if (s === 'logros') {
      this.renderLogros(state, actions);
    } else if (s === 'album') {
      this.renderAlbum(state, actions);
    }
  }

  private renderPrincipal(state: UIState, actions: ScreenActions): void {
    const hasCareer = Boolean(state.career);
    const p = getPlayerEntry(state.career);
    const carreraRetro = cargarCarreraRetro();
    const nivel = carreraRetro ? nivelEstrella(carreraRetro.seguidores) : 1;
    const energia = carreraRetro?.energia ?? 100;
    const monedas = carreraRetro?.monedas ?? 700;
    const seguidoresNivel = [0, 500, 2000, 6000, 15000][nivel - 1] ?? 0;
    const seguidoresSiguiente = [500, 2000, 6000, 15000, 15000][nivel - 1] ?? 15000;
    const progresoEstrella = carreraRetro
      ? seguidoresSiguiente > seguidoresNivel
        ? Math.min(
            100,
            Math.round(
              ((carreraRetro.seguidores - seguidoresNivel) /
                (seguidoresSiguiente - seguidoresNivel)) *
              100,
            ),
          )
        : 100
      : 12;
    this.root.innerHTML = `
      <div class="retro-launcher-shell">
        <main class="retro-device" aria-label="Menú principal">
          <div class="retro-device-screen">
            <div class="retro-device-status">
              <span>◀ CIRCUITO</span>
              <span>● ${monedas}</span>
              <span>SEM ${carreraRetro?.semana ?? 1}/40</span>
              <span>▰ 100%</span>
            </div>
            <div class="retro-device-brand">
              <span class="retro-brand-signal">▮▮▮ ATP</span>
              <strong>ARCADE SLAM</strong>
              <span>▰</span>
            </div>
            <div class="retro-app-grid" aria-label="Secciones">
              <button type="button" class="retro-app-icon" data-nav="ajustes">
                <span class="retro-app-glyph">⚙</span><span>AJUSTES</span>
              </button>
              <button type="button" class="retro-app-icon" data-action="abrirCarreraRetro" data-retro-vista="calendario">
                <span class="retro-app-glyph">▦</span><span>CALENDARIO</span>
              </button>
              <button type="button" class="retro-app-icon" data-nav="rapido">
                <span class="retro-app-glyph">🎾</span><span>PARTIDOS</span>
              </button>
              <button type="button" class="retro-app-icon" data-action="abrirCarreraRetro" data-retro-vista="patrocinios">
                <span class="retro-app-glyph">✦</span><span>PATROCINIOS</span>
              </button>
              <button type="button" class="retro-app-icon" data-action="abrirCarreraRetro" data-retro-vista="calendario">
                <span class="retro-app-glyph">🏁</span><span>CIRCUITO</span>
              </button>
              <button type="button" class="retro-app-icon" data-action="abrirCarreraRetro" data-retro-vista="equipo">
                <span class="retro-app-glyph">🎾</span><span>EQUIPO</span>
              </button>
              <button type="button" class="retro-app-icon" data-action="abrirCarreraRetro" data-retro-vista="contactos">
                <span class="retro-app-glyph">☎</span><span>CONTACTOS</span>
              </button>
              <button type="button" class="retro-app-icon" data-action="abrirCarreraRetro" data-retro-vista="lifestyle">
                <span class="retro-app-glyph">▤</span><span>ESTILO DE VIDA</span>
              </button>
              <button type="button" class="retro-app-icon" data-action="abrirCarreraRetro" data-retro-vista="lifestyle">
                <span class="retro-app-glyph">●●●</span><span>REDES</span>
              </button>
            </div>
            <div class="retro-device-meters">
              <div class="retro-device-meter">
                <span>NIVEL ESTRELLA ${nivel}</span>
                <div class="retro-device-track"><i style="width:${progresoEstrella}%"></i></div>
              </div>
              <div class="retro-device-meter">
                <span>ENERGÍA <b>${energia}%</b></span>
                <div class="retro-device-track retro-energy-track"><i style="width:${energia}%"></i></div>
              </div>
            </div>
            <div class="retro-device-actions">
              <button type="button" class="retro-small-action" data-nav="entrenar">
                <span>★</span><b>ENTRENAR</b>
              </button>
              <button type="button" class="retro-small-action" data-action="abrirCarreraRetro">
                <span>⚡</span><b>BEBIDAS</b>
              </button>
              <button type="button" class="retro-play-action" data-nav="rapido">
                JUGAR <span>●</span>
              </button>
            </div>
            <details class="retro-more-modes">
              <summary>MÁS MODOS Y OPCIONES</summary>
              <div>
                <button type="button" data-nav="multijugador">Multijugador online y P2P</button>
                <button type="button" data-nav="historia">Modo historia</button>
                <button type="button" data-nav="ranked">Clasificación</button>
                <button type="button" data-nav="logros">Logros</button>
                <button type="button" data-nav="album">Tenistas</button>
                <button type="button" data-nav="como_jugar">Cómo jugar</button>
                <button type="button" data-nav="casa">Carrera clásica</button>
                <button type="button" data-nav="${hasCareer ? 'carrera' : 'crear_jugador'}">
                  ${hasCareer ? `Carrera clásica · #${p?.rank ?? 250}` : 'Crear carrera clásica'}
                </button>
                ${hasCareer ? `<button type="button" data-nav="ranking">Ranking ATP</button>` : ''}
              </div>
            </details>
          </div>
        </main>
      </div>
    `;
    this.bindNav(actions);
    this.root.querySelector('[data-action="abrirOnline"]')?.addEventListener('click', actions.abrirOnline);
    this.root.querySelectorAll<HTMLButtonElement>('[data-action="abrirCarreraRetro"]').forEach((boton) => {
      boton.addEventListener('click', () =>
        actions.abrirCarreraRetro(boton.dataset.retroVista as SeccionCarreraRetro | undefined),
      );
    });
  }

  private renderRapido(state: UIState, actions: ScreenActions): void {
    const d = state.quickDraft;
    const preset = QUICK_MATCH_PRESETS.find((p) => p.id === d.opponentPresetId) ?? QUICK_MATCH_PRESETS[0]!;
    const h2h = state.career?.h2h[preset.id];

    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">Exhibición inmediata</div>
              <h2 class="screen-title">Partido Rápido</h2>
            </div>
            <button type="button" class="btn btn-sm" data-nav="principal">Volver</button>
          </div>
          <div class="screen-body">
            <div class="grid-3">
              ${QUICK_MATCH_PRESETS.map(
                (p) => `
                <div class="card clickable ${p.id === d.opponentPresetId ? 'selected' : ''}" data-preset="${p.id}">
                  <div class="card-title">
                    <span>${p.name}</span>
                    <span class="chip ${p.rank === 1 ? 'danger' : 'lime'}">#${p.rank}</span>
                  </div>
                  <div class="card-sub">${p.country} · ${AI_STYLE_LABELS[p.style]} · ${SURFACES[p.favSurface].shortName}</div>
                  <div class="card-sub">1º saque: ${p.firstServePct}% · Lado débil: ${p.weakSide === 'backhand' ? 'Revés' : 'Derecha'}</div>
                </div>
              `,
              ).join('')}
            </div>

            <div class="grid-2">
              <div class="card">
                <div class="card-title">Configuración del partido</div>
                <div class="field">
                  <label>Superficie</label>
                  <div class="segmented">
                    ${(['dura', 'tierra', 'hierba'] as SurfaceId[])
                      .map(
                        (surf) =>
                          `<button type="button" class="seg-btn ${d.surface === surf ? 'active' : ''}" data-surf="${surf}">${SURFACES[surf].name}</button>`,
                      )
                      .join('')}
                  </div>
                </div>
                <div class="field">
                  <label>Nivel de la IA (5 dificultades)</label>
                  <div class="segmented">
                    ${DIFICULTADES.map(
                      (diff) =>
                        `<button type="button" class="seg-btn ${d.difficulty === diff ? 'active' : ''}" data-diff="${diff}">${DIFFICULTY_LABELS[diff]}</button>`,
                    ).join('')}
                  </div>
                </div>
                <div class="field">
                  <label>Modalidad</label>
                  <div class="segmented">
                    <button type="button" class="seg-btn ${d.mode === 'singles' ? 'active' : ''}" data-mode="singles">Individuales</button>
                    <button type="button" class="seg-btn ${d.mode === 'doubles' ? 'active' : ''}" data-mode="doubles">Dobles 2v2</button>
                  </div>
                </div>
                <div class="field">
                  <label>Formato</label>
                  <select class="select" data-ref="formatSel">
                    ${(Object.keys(MATCH_FORMATS) as MatchFormatId[])
                      .map(
                        (fid) =>
                          `<option value="${fid}" ${d.formatId === fid ? 'selected' : ''}>${MATCH_FORMATS[fid].label}</option>`,
                      )
                      .join('')}
                  </select>
                </div>
                <div class="field">
                  <label>Habilidades Arcade (Espíritu y técnicas)</label>
                  <div class="segmented">
                    <button type="button" class="seg-btn ${d.tecnicas ? 'active' : ''}" data-tecnicas="on">Activadas</button>
                    <button type="button" class="seg-btn ${!d.tecnicas ? 'active' : ''}" data-tecnicas="off">Desactivadas</button>
                  </div>
                  <div class="inline-note">Opcionales en partido rápido y carrera. Desactivadas siempre en competitivo P2P y ranked.</div>
                </div>
                <div class="field">
                  <label>Escenario visual</label>
                  <select class="select" data-ref="escenarioSel">
                    ${ESCENARIOS.map(
                      (esc) =>
                        `<option value="${esc}" ${d.escenario === esc ? 'selected' : ''}>${ESCENARIO_LABELS[esc]}</option>`,
                    ).join('')}
                  </select>
                </div>
                <div class="grid-2">
                  <div class="field">
                    <label>Clima</label>
                    <select class="select" data-ref="climaSel">
                      ${CLIMAS.map(
                        (cl) =>
                          `<option value="${cl}" ${d.clima === cl ? 'selected' : ''}>${CLIMA_LABELS[cl]}</option>`,
                      ).join('')}
                    </select>
                  </div>
                  <div class="field">
                    <label>Mutadores</label>
                    <div class="segmented">
                      <button type="button" class="seg-btn ${d.bolaGigante ? 'active' : ''}" data-mut="bolaGigante">Bola gigante</button>
                      <button type="button" class="seg-btn ${d.gravedadLunar ? 'active' : ''}" data-mut="gravedadLunar">Gravedad lunar</button>
                    </div>
                  </div>
                </div>
              </div>

              <div class="card">
                <div class="card-title">
                  <span>Scouting: ${preset.name}</span>
                  <span class="chip cyan">H2H ${h2h ? `${h2h.wins}-${h2h.losses}` : '0-0'}</span>
                </div>
                ${renderStatBars(preset.stats)}
                <div class="inline-note">
                  ${state.career ? `Usando tu jugador de Carrera: ${state.career.playerName} (conservando equipo, aspecto y stats).` : 'Modo exhibición: usa el perfil Pro estándar o crea una Carrera.'}
                </div>
              </div>
            </div>
          </div>
          <div class="screen-footer">
            <button type="button" class="btn" data-nav="principal">Cancelar</button>
            <button type="button" class="btn btn-primary btn-lg" data-action="playQuick">Jugar Partido</button>
          </div>
        </div>
      </div>
    `;

    this.bindNav(actions);
    this.root.querySelectorAll('[data-preset]').forEach((el) => {
      el.addEventListener('click', () =>
        actions.updateQuickDraft({ opponentPresetId: (el as HTMLElement).dataset.preset! }),
      );
    });
    this.root.querySelectorAll('[data-surf]').forEach((el) => {
      el.addEventListener('click', () =>
        actions.updateQuickDraft({ surface: (el as HTMLElement).dataset.surf as SurfaceId }),
      );
    });
    this.root.querySelectorAll('[data-diff]').forEach((el) => {
      el.addEventListener('click', () =>
        actions.updateQuickDraft({ difficulty: (el as HTMLElement).dataset.diff as DifficultyId }),
      );
    });
    this.root.querySelectorAll('[data-mode]').forEach((el) => {
      el.addEventListener('click', () =>
        actions.updateQuickDraft({ mode: (el as HTMLElement).dataset.mode as MatchMode }),
      );
    });
    this.root.querySelector('[data-ref="formatSel"]')?.addEventListener('change', (e) => {
      actions.updateQuickDraft({ formatId: (e.target as HTMLSelectElement).value as MatchFormatId });
    });
    this.root.querySelectorAll('[data-tecnicas]').forEach((el) => {
      el.addEventListener('click', () =>
        actions.updateQuickDraft({ tecnicas: (el as HTMLElement).dataset.tecnicas === 'on' }),
      );
    });
    this.root.querySelector('[data-ref="escenarioSel"]')?.addEventListener('change', (e) => {
      actions.updateQuickDraft({ escenario: (e.target as HTMLSelectElement).value as EscenarioId });
    });
    this.root.querySelector('[data-ref="climaSel"]')?.addEventListener('change', (e) => {
      actions.updateQuickDraft({ clima: (e.target as HTMLSelectElement).value as ClimaId });
    });
    this.root.querySelectorAll('[data-mut]').forEach((el) => {
      el.addEventListener('click', () => {
        const clave = (el as HTMLElement).dataset.mut as 'bolaGigante' | 'gravedadLunar';
        actions.updateQuickDraft({ [clave]: !d[clave] } as Partial<QuickDraft>);
      });
    });
    this.root.querySelector('[data-action="playQuick"]')?.addEventListener('click', () => {
      actions.startQuickMatch();
    });
  }

  private renderCrearJugador(actions: ScreenActions): void {
    const cd = this.createDraft;
    const nombreValido = cd.playerName.trim().length >= 3;
    const paisValido = /^[A-Za-z]{3}$/.test(cd.country.trim());
    const puedeCrear = nombreValido && paisValido;
    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel medium">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">Inicio de Carrera ATP</div>
              <h2 class="screen-title">Crear Jugador</h2>
            </div>
            <button type="button" class="btn btn-sm" data-nav="principal">Volver</button>
          </div>
          <div class="screen-body">
            <div class="inline-note">
              <strong>Modo Carrera:</strong> crea tu personaje antes de empezar. Debes indicar un nombre (mínimo 3 letras) y un país de 3 letras para fichar por la ATP y comenzar en el puesto #250.
            </div>
            <div class="grid-2">
              <div class="field">
                <label>Nombre completo</label>
                <input class="input" maxlength="22" data-ref="cName" value="${cd.playerName}" placeholder="Ej. ALEX VEGA" />
              </div>
              <div class="field">
                <label>País (código 3 letras)</label>
                <input class="input" maxlength="3" data-ref="cCountry" value="${cd.country}" placeholder="ESP" />
              </div>
            </div>
            <div class="inline-note" data-ref="cError" style="color:#fecaca;border-left-color:var(--danger);display:${puedeCrear ? 'none' : 'block'};">
              Completa tu nombre (mínimo 3 letras) y un país válido de 3 letras para crear el personaje.
            </div>

            <div class="field">
              <label>Estilo táctico</label>
              <div class="segmented">
                ${(['equilibrado', 'pegador', 'defensivo', 'sacador'] as AIStyle[])
                  .map(
                    (st) =>
                      `<button type="button" class="seg-btn ${cd.style === st ? 'active' : ''}" data-cstyle="${st}">${AI_STYLE_LABELS[st]}</button>`,
                  )
                  .join('')}
              </div>
            </div>

            <div class="field">
              <label>Superficie favorita</label>
              <div class="segmented">
                ${(['dura', 'tierra', 'hierba'] as SurfaceId[])
                  .map(
                    (sf) =>
                      `<button type="button" class="seg-btn ${cd.favSurface === sf ? 'active' : ''}" data-csurf="${sf}">${SURFACES[sf].name}</button>`,
                  )
                  .join('')}
              </div>
            </div>

            <div class="grid-3">
              <div class="field">
                <label>Camiseta</label>
                <div class="swatch-row">
                  ${SHIRT_PALETTE.map((c) => `<button type="button" class="swatch-btn ${cd.shirt === c ? 'active' : ''}" style="background:${c}" data-cshirt="${c}"></button>`).join('')}
                </div>
              </div>
              <div class="field">
                <label>Pelo</label>
                <div class="swatch-row">
                  ${HAIR_PALETTE.map((c) => `<button type="button" class="swatch-btn ${cd.pelo === c ? 'active' : ''}" style="background:${c}" data-chair="${c}"></button>`).join('')}
                </div>
              </div>
              <div class="field">
                <label>Piel</label>
                <div class="swatch-row">
                  ${SKIN_PALETTE.map((c) => `<button type="button" class="swatch-btn ${cd.piel === c ? 'active' : ''}" style="background:${c}" data-cskin="${c}"></button>`).join('')}
                </div>
              </div>
            </div>
          </div>
          <div class="screen-footer">
            <button type="button" class="btn" data-nav="principal">Cancelar</button>
            <button type="button" class="btn btn-primary btn-lg" data-action="createSubmit" ${puedeCrear ? '' : 'disabled'}>Empezar Temporada #250</button>
          </div>
        </div>
      </div>
    `;
    this.bindNav(actions);
    const rerender = () => this.renderCrearJugador(actions);
    const validarBorrador = (): boolean => {
      const okNombre = this.createDraft.playerName.trim().length >= 3;
      const okPais = /^[A-Za-z]{3}$/.test(this.createDraft.country.trim());
      const ok = okNombre && okPais;
      const btn = this.root.querySelector<HTMLButtonElement>('[data-action="createSubmit"]');
      if (btn) btn.disabled = !ok;
      const err = this.root.querySelector<HTMLElement>('[data-ref="cError"]');
      if (err) err.style.display = ok ? 'none' : 'block';
      return ok;
    };
    this.root.querySelector('[data-ref="cName"]')?.addEventListener('input', (e) => {
      this.createDraft.playerName = (e.target as HTMLInputElement).value;
      validarBorrador();
    });
    this.root.querySelector('[data-ref="cCountry"]')?.addEventListener('input', (e) => {
      this.createDraft.country = (e.target as HTMLInputElement).value.toUpperCase();
      validarBorrador();
    });
    this.root.querySelectorAll('[data-cstyle]').forEach((el) => {
      el.addEventListener('click', () => {
        this.createDraft.style = (el as HTMLElement).dataset.cstyle as AIStyle;
        rerender();
      });
    });
    this.root.querySelectorAll('[data-csurf]').forEach((el) => {
      el.addEventListener('click', () => {
        this.createDraft.favSurface = (el as HTMLElement).dataset.csurf as SurfaceId;
        rerender();
      });
    });
    this.root.querySelectorAll('[data-cshirt]').forEach((el) => {
      el.addEventListener('click', () => {
        this.createDraft.shirt = (el as HTMLElement).dataset.cshirt!;
        rerender();
      });
    });
    this.root.querySelectorAll('[data-chair]').forEach((el) => {
      el.addEventListener('click', () => {
        this.createDraft.pelo = (el as HTMLElement).dataset.chair!;
        rerender();
      });
    });
    this.root.querySelectorAll('[data-cskin]').forEach((el) => {
      el.addEventListener('click', () => {
        this.createDraft.piel = (el as HTMLElement).dataset.cskin!;
        rerender();
      });
    });
    this.root.querySelector('[data-action="createSubmit"]')?.addEventListener('click', () => {
      if (!validarBorrador()) return;
      actions.createCareer({ ...this.createDraft });
    });
  }

  private renderCarrera(state: UIState, actions: ScreenActions): void {
    const c = state.career;
    if (!c) {
      this.renderCrearJugador(actions);
      return;
    }
    const p = getPlayerEntry(c)!;
    const ev = getCurrentEvent(c);
    const rule = ev ? TIER_RULES[ev.tier] : null;
    const canEnter = ev && rule ? p.rank <= rule.minRank && !ev.played : false;
    const physioCost = c.injuredWeeks > 0 ? PHYSIO_COST_INJURED : PHYSIO_COST_NORMAL;
    const partners = getPartnerCandidates(c);
    const stats = getEffectivePlayerStats(c);

    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">Temporada ${c.season} · Semana ${c.week}/${TOTAL_WEEKS} · ${c.country}</div>
              <h2 class="screen-title">${c.playerName}</h2>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-sm" data-nav="ficha" data-inspect="player">Mi Ficha</button>
              <button type="button" class="btn btn-sm" data-nav="principal">Menú Principal</button>
            </div>
          </div>
          <div class="screen-body">
            <div class="kpi-strip">
              <div class="kpi-box"><div class="kpi-label">Ranking ATP</div><div class="kpi-val lime">#${p.rank}</div></div>
              <div class="kpi-box"><div class="kpi-label">Puntos 52s</div><div class="kpi-val">${p.points}</div></div>
              <div class="kpi-box"><div class="kpi-label">Presupuesto</div><div class="kpi-val gold">${c.money}€</div></div>
              <div class="kpi-box"><div class="kpi-label">Pts Mejora</div><div class="kpi-val cyan">${c.upPts}</div></div>
              <div class="kpi-box"><div class="kpi-label">Energía</div><div class="kpi-val" style="color:${c.energy < 40 ? 'var(--danger)' : 'var(--ok)'}">${c.energy}%</div></div>
              <div class="kpi-box"><div class="kpi-label">Títulos</div><div class="kpi-val gold">${c.titles}</div></div>
            </div>

            ${c.injuredWeeks > 0 ? `<div class="inline-note" style="border-left-color:var(--danger);color:#fecaca;">⚠️ Estás lesionado (${c.injuredWeeks} semana(s) restantes, -10% stats). Usa Fisio Express o Descansa.</div>` : ''}

            <div class="grid-2">
              <div class="card active">
                <div class="card-title">
                  <span>${c.activeTournament ? c.activeTournament.name : (ev?.name ?? 'Descanso')}</span>
                  <span class="chip lime">${c.activeTournament ? c.activeTournament.tier : (ev?.tier ?? 'TOP 250')}</span>
                </div>
                <div class="card-sub">
                  ${c.activeTournament ? `Ronda actual: ${roundLabel(c.activeTournament.currentRound)} · ${SURFACES[c.activeTournament.surface].name}` : `${ev ? `${ev.city} · ${SURFACES[ev.surface].name} · ${ev.mode === 'doubles' ? 'DOBLES 2v2' : 'INDIVIDUALES'}` : ''}`}
                </div>
                ${rule && !c.activeTournament ? `<div class="card-sub">Requisito ranking: Top ${rule.minRank} · Premio campeón: ${rule.prize[3]}€ · ${rule.pts[3]} pts</div>` : ''}
                <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
                  ${
                    c.activeTournament
                      ? `<button type="button" class="btn btn-primary" data-nav="torneo">Continuar Torneo</button>
                         <button type="button" class="btn" data-nav="cuadro">Ver Cuadro</button>`
                      : `<button type="button" class="btn btn-primary" data-nav="torneo" ${canEnter ? '' : 'disabled'}>${canEnter ? 'Ir al Torneo' : ev?.played ? 'Semana completada' : `Requiere Top ${rule?.minRank ?? 250}`}</button>
                         <button type="button" class="btn" data-action="restWeek">Descansar (+38%)</button>`
                  }
                  <button type="button" class="btn btn-cyan" data-action="exhibition">Exhibición</button>
                </div>
              </div>

              <div class="card">
                <div class="card-title">
                  <span>Equipo &amp; Preparación</span>
                  <span class="chip gold">${COACHES[c.coach].name}</span>
                </div>
                ${renderStatBars(stats)}
                <div class="field" style="margin-top:4px;">
                  <label>Compañero de Dobles (mantiene favorito aunque salga del Top 24)</label>
                  <select class="select" data-ref="partnerSel">
                    <option value="">Automático (mejor disponible)</option>
                    ${partners
                      .map(
                        (pt) =>
                          `<option value="${pt.id}" ${c.preferredPartnerId === pt.id ? 'selected' : ''}>#${pt.rank} ${pt.name} (${AI_STYLE_LABELS[pt.style]})</option>`,
                      )
                      .join('')}
                  </select>
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  <button type="button" class="btn btn-sm btn-gold" data-action="physio">Fisio Express (${physioCost}€)</button>
                  <button type="button" class="btn btn-sm" data-nav="mejoras">Mejoras / Coach</button>
                  <button type="button" class="btn btn-sm" data-nav="raquetas">Raquetas</button>
                </div>
              </div>
            </div>

            <div class="grid-4">
              <button type="button" class="btn" data-nav="calendario">Calendario 40 sem</button>
              <button type="button" class="btn" data-nav="ranking">Ranking Top 250</button>
              <button type="button" class="btn" data-nav="entrenar">Entrenar (4 juegos)</button>
              <button type="button" class="btn" data-nav="historial">Historial &amp; Stats</button>
            </div>
          </div>
          <div class="screen-footer">
            <span class="card-sub">Racha: ${c.currentStreak} (Máx ${c.maxStreak}) · Récord saque: ${c.bestServeKmh} km/h</span>
            <button type="button" class="btn btn-danger btn-sm" data-action="deleteCareer">Reiniciar Carrera</button>
          </div>
        </div>
      </div>
    `;
    this.bindNav(actions);
    this.root.querySelector('[data-action="restWeek"]')?.addEventListener('click', actions.restWeek);
    this.root.querySelector('[data-action="physio"]')?.addEventListener('click', actions.usePhysio);
    this.root.querySelector('[data-action="exhibition"]')?.addEventListener('click', actions.startExhibition);
    this.root.querySelector('[data-action="deleteCareer"]')?.addEventListener('click', () => {
      if (confirm('¿Seguro que quieres borrar la carrera guardada?')) actions.deleteCareer();
    });
    this.root.querySelector('[data-ref="partnerSel"]')?.addEventListener('change', (e) => {
      actions.setPartner((e.target as HTMLSelectElement).value);
    });
    this.root.querySelector('[data-inspect="player"]')?.addEventListener('click', () => {
      actions.inspectPlayer('player');
    });
  }

  private renderTorneo(state: UIState, actions: ScreenActions): void {
    const c = state.career;
    if (!c) {
      actions.navigate('carrera');
      return;
    }
    const ev = getCurrentEvent(c);
    const active = c.activeTournament;
    const rule = TIER_RULES[active?.tier ?? ev?.tier ?? 'CHALLENGER'];
    const match = getPlayerCurrentMatch(c);
    const player = getPlayerEntry(c);
    const oppId = match && player ? (match.aId === player.id ? match.bId : match.aId) : null;
    const opp = oppId ? c.rankings.find((r) => r.id === oppId) : null;
    const h2h = opp ? c.h2h[opp.id] : null;

    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel medium">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">${active ? active.tier : (ev?.tier ?? 'TORNEO')}</div>
              <h2 class="screen-title">${active ? active.name : (ev?.name ?? 'Torneo')}</h2>
            </div>
            <button type="button" class="btn btn-sm" data-nav="carrera">Volver</button>
          </div>
          <div class="screen-body">
            <div class="kpi-strip">
              <div class="kpi-box"><div class="kpi-label">Superficie</div><div class="kpi-val">${SURFACES[active?.surface ?? ev?.surface ?? 'dura'].shortName}</div></div>
              <div class="kpi-box"><div class="kpi-label">Modalidad</div><div class="kpi-val">${(active?.mode ?? ev?.mode) === 'doubles' ? 'Dobles' : 'Singles'}</div></div>
              <div class="kpi-box"><div class="kpi-label">Juegos/Set</div><div class="kpi-val">${rule.games}</div></div>
              <div class="kpi-box"><div class="kpi-label">Campeón</div><div class="kpi-val gold">${rule.prize[3]}€</div></div>
            </div>

            ${
              active && opp
                ? `<div class="card active">
                    <div class="card-title">
                      <span>Previa ${roundLabel(active.currentRound)}: vs ${opp.name} (#${opp.rank})</span>
                      <span class="chip cyan">H2H ${h2h ? `${h2h.wins}-${h2h.losses}` : '0-0'}</span>
                    </div>
                    <div class="card-sub">${opp.country} · ${AI_STYLE_LABELS[opp.style]} · Favorita: ${SURFACES[opp.favSurface].name} · 1º saque: ${opp.firstServePct}%</div>
                    ${renderStatBars(opp.stats)}
                  </div>`
                : `<div class="card">
                    <div class="card-title">Premios por ronda (pago incremental)</div>
                    <div class="grid-4">
                      ${(['R16', 'QF', 'SF', 'F'] as const)
                        .map(
                          (rl, i) => `
                          <div class="kpi-box">
                            <div class="kpi-label">${rl}</div>
                            <div class="kpi-val gold" style="font-size:1.1rem">${rule.prize[i]}€</div>
                            <div class="card-sub">${rule.pts[i]} pts · +${rule.upPts[i]} mej</div>
                          </div>
                        `,
                        )
                        .join('')}
                    </div>
                  </div>`
            }
          </div>
          <div class="screen-footer">
            <button type="button" class="btn" data-nav="cuadro" ${active ? '' : 'disabled'}>Ver Cuadro</button>
            ${
              active
                ? `<button type="button" class="btn btn-primary btn-lg" data-action="playTour">Jugar Partido</button>`
                : `<button type="button" class="btn btn-primary btn-lg" data-action="enterTour">Inscribirse y Sortear Cuadro</button>`
            }
          </div>
        </div>
      </div>
    `;
    this.bindNav(actions);
    this.root.querySelector('[data-action="enterTour"]')?.addEventListener('click', actions.enterTournament);
    this.root.querySelector('[data-action="playTour"]')?.addEventListener('click', actions.playTournamentMatch);
  }

  private renderCuadro(state: UIState, actions: ScreenActions): void {
    const c = state.career;
    const t = c?.activeTournament;
    if (!c || !t) {
      actions.navigate('carrera');
      return;
    }
    const nameOf = (id: string | null): string => {
      if (!id) return 'TBD';
      const e = c.rankings.find((r) => r.id === id);
      return e ? `#${e.rank} ${e.name.split(' ')[0]}` : id;
    };

    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">${t.tier} · ${SURFACES[t.surface].name}</div>
              <h2 class="screen-title">Cuadro: ${t.name}</h2>
            </div>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-primary btn-sm" data-action="playTour">Jugar Mi Partido</button>
              <button type="button" class="btn btn-sm" data-nav="torneo">Volver</button>
            </div>
          </div>
          <div class="screen-body">
            <div class="bracket-grid">
              ${[0, 1, 2, 3]
                .map((r) => {
                  const matches = t.matches.filter((m) => m.round === r);
                  return `
                    <div class="bracket-col">
                      <div class="bracket-col-title">${roundLabel(r)}</div>
                      ${matches
                        .map((m) => {
                          const isPlayerMatch = m.aId === 'player' || m.bId === 'player';
                          const aCls = m.winnerId ? (m.winnerId === m.aId ? 'winner' : 'loser') : '';
                          const bCls = m.winnerId ? (m.winnerId === m.bId ? 'winner' : 'loser') : '';
                          return `
                            <div class="bracket-match ${isPlayerMatch ? 'player-match' : ''}">
                              <div class="bracket-slot ${aCls}"><span>${nameOf(m.aId)}</span><span>${m.winnerId === m.aId ? '✓' : ''}</span></div>
                              <div class="bracket-slot ${bCls}"><span>${nameOf(m.bId)}</span><span>${m.winnerId === m.bId ? '✓' : ''}</span></div>
                            </div>
                          `;
                        })
                        .join('')}
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>
        </div>
      </div>
    `;
    this.bindNav(actions);
    this.root.querySelector('[data-action="playTour"]')?.addEventListener('click', actions.playTournamentMatch);
  }

  private renderCalendario(state: UIState, actions: ScreenActions): void {
    const c = state.career;
    if (!c) {
      actions.navigate('carrera');
      return;
    }
    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">Temporada ${c.season} · 40 Semanas</div>
              <h2 class="screen-title">Calendario ATP</h2>
            </div>
            <button type="button" class="btn btn-sm" data-nav="carrera">Volver</button>
          </div>
          <div class="screen-body">
            <div class="data-table-wrap">
              <table class="data-table">
                <thead>
                  <tr><th>Sem</th><th>Torneo</th><th>Categoría</th><th>Superficie</th><th>Modalidad</th><th>Estado</th></tr>
                </thead>
                <tbody>
                  ${c.calendar
                    .map((ev) => {
                      const cls = ev.week === c.week ? 'is-player' : '';
                      const tierTone =
                        ev.tier === 'GRAND SLAM'
                          ? 'gold'
                          : ev.tier === 'FINALS'
                            ? 'danger'
                            : ev.tier === 'ATP 1000'
                              ? 'cyan'
                              : '';
                      return `
                        <tr class="${cls}">
                          <td>S${ev.week}</td>
                          <td><strong>${ev.name}</strong></td>
                          <td><span class="chip ${tierTone}">${ev.tier}</span></td>
                          <td>${SURFACES[ev.surface].shortName}</td>
                          <td>${ev.mode === 'doubles' ? 'Dobles' : 'Singles'}</td>
                          <td>${ev.played ? `<span class="chip ok">${ev.result ?? 'OK'}</span>` : ev.week === c.week ? '<span class="chip lime">ACTUAL</span>' : '-'}</td>
                        </tr>
                      `;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    `;
    this.bindNav(actions);
  }

  private renderEntrenar(state: UIState, actions: ScreenActions): void {
    const records = loadMinigameRecords();
    const careerRecords = state.career?.drillRecords as Record<string, number> | undefined;
    const totalEstrellas = DRILL_CATALOG.reduce(
      (acc, d) => acc + estrellasMinijuego(d.id, Math.max(records[d.id] ?? 0, careerRecords?.[d.id] ?? 0)),
      0,
    );
    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">13 minijuegos · récords y 3 estrellas · ${totalEstrellas}/${DRILL_CATALOG.length * 3} ★</div>
              <h2 class="screen-title">Minijuegos World Tour</h2>
            </div>
            <button type="button" class="btn btn-sm" data-nav="${state.career ? 'carrera' : 'principal'}">Volver</button>
          </div>
          <div class="screen-body">
            <div class="inline-note">Cada minijuego entrena un atributo distinto (+PRE, +SAQ, +POT, +VEL o +RES). Supera tus marcas para ganar dinero y mejorar tu entrenamiento en la carrera.</div>
            <div class="grid-2">
              ${DRILL_CATALOG.map((d) => {
                const best = Math.max(records[d.id] ?? 0, careerRecords?.[d.id] ?? 0);
                const estrellas = estrellasMinijuego(d.id, best);
                const estrellasTxt = '★'.repeat(estrellas) + '☆'.repeat(3 - estrellas);
                return `
                  <div class="card clickable" data-drill="${d.id}">
                    <div class="card-title">
                      <span>${d.title}</span>
                      <span class="chip lime">${d.bonusLabel}</span>
                    </div>
                    <div class="card-sub">${d.subtitle}</div>
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;gap:8px;flex-wrap:wrap;">
                      <span class="chip gold">Récord: ${best} · <span style="color:#fde047">${estrellasTxt}</span></span>
                      <button type="button" class="btn btn-primary btn-sm">Jugar (${d.durationSec}s)</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
    this.bindNav(actions);
    this.root.querySelectorAll('[data-drill]').forEach((el) => {
      el.addEventListener('click', () => {
        actions.launchDrill((el as HTMLElement).dataset.drill as MinijuegoId);
      });
    });
  }

  private renderMejoras(state: UIState, actions: ScreenActions): void {
    const c = state.career;
    if (!c) {
      actions.navigate('carrera');
      return;
    }
    const keys: StatKey[] = ['pot', 'pre', 'saq', 'vel', 'res'];
    const eff = getEffectivePlayerStats(c);

    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">Desarrollo del jugador</div>
              <h2 class="screen-title">Mejoras &amp; Entrenador</h2>
            </div>
            <div style="display:flex;gap:8px;align-items:center;">
              <span class="chip cyan">${c.upPts} Pts Mejora</span>
              <span class="chip gold">${c.money}€</span>
              <button type="button" class="btn btn-sm" data-nav="carrera">Volver</button>
            </div>
          </div>
          <div class="screen-body">
            <div class="grid-2">
              <div class="card">
                <div class="card-title">Atributos (NV máx ${MAX_UPGRADE_LEVEL})</div>
                ${keys
                  .map((k) => {
                    const lv = c.upgradeLevels[k];
                    const cost = lv < 3 ? 1 : lv < 6 ? 2 : 3;
                    const canBuy = lv < MAX_UPGRADE_LEVEL && c.upPts >= cost;
                    return `
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.07);">
                        <div>
                          <strong>${STAT_LABELS[k]}</strong>
                          <div class="card-sub">NV ${lv}/${MAX_UPGRADE_LEVEL} · Total ${statPct(eff[k])}</div>
                        </div>
                        <button type="button" class="btn btn-sm ${canBuy ? 'btn-primary' : ''}" data-up="${k}" ${canBuy ? '' : 'disabled'}>
                          ${lv >= MAX_UPGRADE_LEVEL ? 'MAX' : `Subir (${cost} pt)`}
                        </button>
                      </div>
                    `;
                  })
                  .join('')}
              </div>

              <div class="card">
                <div class="card-title">Entrenador Personal</div>
                ${(Object.keys(COACHES) as CoachId[])
                  .map((cid) => {
                    const def = COACHES[cid];
                    const active = c.coach === cid;
                    return `
                      <div class="card ${active ? 'selected' : ''}" style="padding:10px;">
                        <div class="card-title">
                          <span>${def.name}</span>
                          <span class="chip ${active ? 'lime' : 'gold'}">${active ? 'ACTIVO' : `${def.fee}€`}</span>
                        </div>
                        <div class="card-sub">${def.tagline}</div>
                        ${
                          !active
                            ? `<button type="button" class="btn btn-sm btn-primary" data-coach="${cid}" ${cid !== 'none' && c.money < def.fee ? 'disabled' : ''}>${cid === 'none' ? 'Despedir' : 'Contratar'}</button>`
                            : ''
                        }
                      </div>
                    `;
                  })
                  .join('')}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
    this.bindNav(actions);
    this.root.querySelectorAll('[data-up]').forEach((el) => {
      el.addEventListener('click', () => actions.upgradeStat((el as HTMLElement).dataset.up as StatKey));
    });
    this.root.querySelectorAll('[data-coach]').forEach((el) => {
      el.addEventListener('click', () => actions.hireCoach((el as HTMLElement).dataset.coach as CoachId));
    });
  }

  private renderRaquetas(state: UIState, actions: ScreenActions): void {
    const c = state.career;
    if (!c) {
      actions.navigate('carrera');
      return;
    }
    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">Pro Shop</div>
              <h2 class="screen-title">Raquetas</h2>
            </div>
            <div style="display:flex;gap:8px;align-items:center;">
              <span class="chip gold">${c.money}€</span>
              <button type="button" class="btn btn-sm" data-nav="carrera">Volver</button>
            </div>
          </div>
          <div class="screen-body">
            <div class="grid-3">
              ${(Object.keys(RACKETS) as RacketId[])
                .map((rid) => {
                  const r = RACKETS[rid];
                  const owned = c.ownedRackets.includes(rid);
                  const eq = c.equippedRacket === rid;
                  const fmt = (n: number) => `${n >= 0 ? '+' : ''}${Math.round(n * 100)}`;
                  return `
                    <div class="card ${eq ? 'selected' : ''}">
                      <div class="card-title">
                        <span>${r.name}</span>
                        <span class="chip ${eq ? 'lime' : owned ? 'ok' : 'gold'}">${eq ? 'EQUIPADA' : owned ? 'TUYA' : `${r.price}€`}</span>
                      </div>
                      <div class="card-sub">${r.tagline}</div>
                      <div class="card-sub" style="color:var(--text);">
                        POT ${fmt(r.bonuses.pot)} · PRE ${fmt(r.bonuses.pre)} · SAQ ${fmt(r.bonuses.saq)} · VEL ${fmt(r.bonuses.vel)} · RES ${fmt(r.bonuses.res)}
                      </div>
                      <button type="button" class="btn btn-sm ${eq ? '' : 'btn-primary'}" data-racket="${rid}" ${eq || (!owned && c.money < r.price) ? 'disabled' : ''}>
                        ${eq ? 'Equipada' : owned ? 'Equipar' : `Comprar (${r.price}€)`}
                      </button>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>
        </div>
      </div>
    `;
    this.bindNav(actions);
    this.root.querySelectorAll('[data-racket]').forEach((el) => {
      el.addEventListener('click', () =>
        actions.buyOrEquipRacket((el as HTMLElement).dataset.racket as RacketId),
      );
    });
  }

  private renderRanking(state: UIState, actions: ScreenActions): void {
    const c = state.career;
    if (!c) {
      actions.navigate('principal');
      return;
    }
    const q = state.rankingSearch.trim().toLowerCase();
    const filtered = c.rankings.filter((r) => {
      if (q && !r.name.toLowerCase().includes(q) && !r.country.toLowerCase().includes(q)) return false;
      if (state.rankingStyleFilter !== 'all' && r.style !== state.rankingStyleFilter) return false;
      if (state.rankingSurfaceFilter !== 'all' && r.favSurface !== state.rankingSurfaceFilter) return false;
      return true;
    });

    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">Clasificación rodante 52 semanas</div>
              <h2 class="screen-title">Ranking Top 250 ATP</h2>
            </div>
            <button type="button" class="btn btn-sm" data-nav="carrera">Volver</button>
          </div>
          <div class="screen-body">
            <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
              <input class="input" style="flex:1;min-width:190px;" placeholder="Buscar jugador o país..." data-ref="rSearch" value="${state.rankingSearch}" />
              <select class="select" data-ref="rStyle">
                <option value="all">Todos los estilos</option>
                ${(['equilibrado', 'pegador', 'defensivo', 'sacador', 'jefe'] as AIStyle[])
                  .map((st) => `<option value="${st}" ${state.rankingStyleFilter === st ? 'selected' : ''}>${AI_STYLE_LABELS[st]}</option>`)
                  .join('')}
              </select>
              <select class="select" data-ref="rSurf">
                <option value="all">Todas las superficies</option>
                ${(['dura', 'tierra', 'hierba'] as SurfaceId[])
                  .map((sf) => `<option value="${sf}" ${state.rankingSurfaceFilter === sf ? 'selected' : ''}>${SURFACES[sf].name}</option>`)
                  .join('')}
              </select>
            </div>
            <div class="data-table-wrap">
              <table class="data-table">
                <thead><tr><th>#</th><th>Δ</th><th>Jugador</th><th>País</th><th>Estilo</th><th>Fav</th><th>Pts</th><th></th></tr></thead>
                <tbody>
                  ${filtered
                    .map((r) => {
                      const diff = r.prevRank - r.rank;
                      const delta = diff > 0 ? `+${diff}` : diff < 0 ? `${diff}` : '—';
                      return `
                        <tr class="${r.isPlayer ? 'is-player' : ''}">
                          <td><strong>#${r.rank}</strong></td>
                          <td style="color:${diff > 0 ? 'var(--ok)' : diff < 0 ? 'var(--danger)' : 'var(--muted)'}">${delta}</td>
                          <td><strong>${r.name}</strong></td>
                          <td>${r.country}</td>
                          <td>${AI_STYLE_LABELS[r.style]}</td>
                          <td>${SURFACES[r.favSurface].shortName}</td>
                          <td><strong>${r.points}</strong></td>
                          <td><button type="button" class="btn btn-sm" data-view="${r.id}">Ficha</button></td>
                        </tr>
                      `;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    `;
    this.bindNav(actions);
    this.root.querySelector('[data-ref="rSearch"]')?.addEventListener('input', (e) => {
      actions.setRankingSearch((e.target as HTMLInputElement).value);
    });
    this.root.querySelector('[data-ref="rStyle"]')?.addEventListener('change', (e) => {
      actions.setRankingStyleFilter((e.target as HTMLSelectElement).value as AIStyle | 'all');
    });
    this.root.querySelector('[data-ref="rSurf"]')?.addEventListener('change', (e) => {
      actions.setRankingSurfaceFilter((e.target as HTMLSelectElement).value as SurfaceId | 'all');
    });
    this.root.querySelectorAll('[data-view]').forEach((el) => {
      el.addEventListener('click', () => {
        actions.inspectPlayer((el as HTMLElement).dataset.view!);
        actions.navigate('ficha');
      });
    });
  }

  private renderFicha(state: UIState, actions: ScreenActions): void {
    const entry = getInspectedEntry(state);
    if (!entry || !state.career) {
      actions.navigate('carrera');
      return;
    }
    const h2h = entry.isPlayer ? null : state.career.h2h[entry.id];
    const effStats = entry.isPlayer ? getEffectivePlayerStats(state.career) : entry.stats;

    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel medium">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">${entry.country} · Ranking #${entry.rank} (${entry.points} pts)</div>
              <h2 class="screen-title">${entry.name}</h2>
            </div>
            <button type="button" class="btn btn-sm" data-nav="ranking">Volver</button>
          </div>
          <div class="screen-body">
            <div class="grid-2">
              <div class="radar-wrap">${renderRadarSvg(effStats)}</div>
              <div class="card">
                <div class="card-title">
                  <span>Perfil &amp; Scouting</span>
                  <span class="chip lime">${AI_STYLE_LABELS[entry.style]}</span>
                </div>
                ${renderStatBars(effStats)}
                <div class="card-sub">Superficie favorita: <strong>${SURFACES[entry.favSurface].name}</strong></div>
                ${entry.id.startsWith('npc_') ? `<div class="card-sub">Personalidad: <strong>${crearTenistaFicticio(Number(entry.id.replace('npc_', '')) - 1).personalidad}</strong></div>` : ''}
                <div class="card-sub">Lado débil: <strong>${entry.weakSide === 'backhand' ? 'Revés' : 'Derecha'}</strong></div>
                <div class="card-sub">% 1º saque: <strong>${entry.firstServePct}%</strong></div>
                ${
                  h2h
                    ? `<div class="chip cyan">H2H contra ti: ${h2h.wins}V - ${h2h.losses}D (${h2h.lastResult})</div>`
                    : !entry.isPlayer
                      ? `<div class="chip">H2H contra ti: 0V - 0D</div>`
                      : ''
                }
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
    this.bindNav(actions);
  }

  private renderHistorial(state: UIState, actions: ScreenActions): void {
    const c = state.career;
    if (!c) {
      actions.navigate('carrera');
      return;
    }
    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">Registro profesional</div>
              <h2 class="screen-title">Historial &amp; Estadísticas</h2>
            </div>
            <button type="button" class="btn btn-sm" data-nav="carrera">Volver</button>
          </div>
          <div class="screen-body">
            <div class="grid-3">
              ${(['dura', 'tierra', 'hierba'] as SurfaceId[])
                .map((sf) => {
                  const r = c.surfaceStats[sf];
                  const tot = r.wins + r.losses;
                  const pct = tot > 0 ? Math.round((r.wins / tot) * 100) : 0;
                  return `
                    <div class="kpi-box">
                      <div class="kpi-label">${SURFACES[sf].name}</div>
                      <div class="kpi-val">${r.wins}V - ${r.losses}D</div>
                      <div class="card-sub">${pct}% victorias</div>
                    </div>
                  `;
                })
                .join('')}
            </div>

            <div class="data-table-wrap">
              <table class="data-table">
                <thead><tr><th>Sem</th><th>Torneo</th><th>Ronda</th><th>Rival</th><th>Superficie</th><th>Resultado</th></tr></thead>
                <tbody>
                  ${
                    c.history.length === 0
                      ? '<tr><td colspan="6" style="text-align:center;color:var(--muted);">Aún no has disputado partidos de torneo.</td></tr>'
                      : c.history
                          .map(
                            (m) => `
                          <tr>
                            <td>S${m.week}</td>
                            <td>${m.tournament}</td>
                            <td>${m.round}</td>
                            <td>${m.opponentName}</td>
                            <td>${SURFACES[m.surface].shortName}</td>
                            <td><span class="chip ${m.won ? 'ok' : 'danger'}">${m.won ? 'V' : 'D'} · ${m.score}</span></td>
                          </tr>
                        `,
                          )
                          .join('')
                  }
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    `;
    this.bindNav(actions);
  }

  private renderAjustes(state: UIState, actions: ScreenActions): void {
    const st = state.settings;
    const ex = state.extras;
    let capturando: AccionTeclado | null = null;
    const completados = logrosCompletados(state.meta).size;
    const cosmeticos = COSMETICOS_COLOR.map(
      (c) =>
        `<button type="button" class="swatch-btn ${ex.raquetaColor === c.hex ? 'active' : ''}" style="background:${c.hex}" title="${c.nombre}" data-cosmetico="${c.hex}" ${completados < c.logrosRequeridos ? 'disabled' : ''}></button>`,
    ).join('');
    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel medium">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">Preferencias</div>
              <h2 class="screen-title">Ajustes</h2>
            </div>
            <button type="button" class="btn btn-sm" data-nav="${state.inActiveMatch ? 'pausa' : 'principal'}">Volver</button>
          </div>
          <div class="screen-body">
            <div class="card">
              <div class="card-title">Audio (Web Audio procedural + chiptune)</div>
              <div class="range-row"><span>Volumen Master</span><input type="range" min="0" max="1" step="0.05" value="${st.masterVol}" data-set="masterVol" /><span>${Math.round(st.masterVol * 100)}%</span></div>
              <div class="range-row"><span>Efectos (SFX)</span><input type="range" min="0" max="1" step="0.05" value="${st.sfxVol}" data-set="sfxVol" /><span>${Math.round(st.sfxVol * 100)}%</span></div>
              <div class="range-row"><span>Estadio / Público</span><input type="range" min="0" max="1" step="0.05" value="${st.crowdVol}" data-set="crowdVol" /><span>${Math.round(st.crowdVol * 100)}%</span></div>
              <div class="range-row"><span>Interfaz (UI)</span><input type="range" min="0" max="1" step="0.05" value="${st.uiVol}" data-set="uiVol" /><span>${Math.round(st.uiVol * 100)}%</span></div>
              <div class="range-row"><span>Música chiptune</span><input type="range" min="0" max="1" step="0.05" value="${ex.musicaVol}" data-set="musicaVol" /><span>${Math.round(ex.musicaVol * 100)}%</span></div>
              <div class="inline-note">La música original se genera en tiempo real con Web Audio: menús, partido, puntos decisivos e historia.</div>
            </div>

            <div class="card">
              <div class="card-title">Imagen, accesibilidad y cámara</div>
              <div class="field">
                <label>Calidad de la demo de fondo</label>
                <div class="segmented">
                  ${(['low', 'medium', 'high'] as GraphicsQuality[])
                    .map((q) => `<button type="button" class="seg-btn ${st.quality === q ? 'active' : ''}" data-qual="${q}">${q === 'low' ? 'Bajo' : q === 'medium' ? 'Medio' : 'Alto'}</button>`)
                    .join('')}
                </div>
              </div>
              <div class="field">
                <label>Cámara por defecto</label>
                <div class="segmented">
                  ${(['pro', 'broadcast', 'low'] as CameraMode[])
                    .map(
                      (cam) =>
                        `<button type="button" class="seg-btn ${st.camera === cam ? 'active' : ''}" data-cam="${cam}">${cam === 'pro' ? 'Pro' : cam === 'broadcast' ? 'Alta' : 'Baja'}</button>`,
                    )
                    .join('')}
                </div>
              </div>
              <div class="field">
                <label>Juego Retro Slam: ritmo y dificultad</label>
                <div class="segmented" style="flex-wrap:wrap;">
                  <button type="button" class="seg-btn ${ex.partidosCortos ? 'active' : ''}" data-extra="partidosCortos">Partidos cortos / menos sets: ${ex.partidosCortos ? 'Sí' : 'No'}</button>
                  <button type="button" class="seg-btn ${ex.modoDificil ? 'active' : ''}" data-extra="modoDificil">Modo difícil: ${ex.modoDificil ? 'Sí' : 'No'}</button>
                  <button type="button" class="seg-btn ${ex.repeticiones ? 'active' : ''}" data-extra="repeticiones">Repeticiones del mejor punto: ${ex.repeticiones ? 'Sí' : 'No'}</button>
                  <button type="button" class="seg-btn ${ex.ayudas ? 'active' : ''}" data-extra="ayudas">Marcador de bote: ${ex.ayudas ? 'Sí' : 'No'}</button>
                </div>
                <div class="inline-note">Los partidos cortos convierten formatos largos en Rápido (3 juegos). El modo difícil sube un nivel a la IA. La Carrera Retro usa estos ajustes en sus torneos.</div>
              </div>
              <div class="field">
                <label>Color de la interfaz</label>
                <div class="swatch-row">
                  ${COLORES_INTERFAZ.map((c) => `<button type="button" class="swatch-btn ${ex.colorInterfaz === c.hex ? 'active' : ''}" style="background:${c.hex}" title="${c.nombre}" data-colorui="${c.hex}"></button>`).join('')}
                </div>
                <div class="card-sub">Acento de menús, botones, HUD y paneles de carrera. Se aplica al instante y se guarda.</div>
              </div>
              <div class="field">
                <label>Accesibilidad y ayudas</label>
                <div class="segmented" style="flex-wrap:wrap;">
                  <button type="button" class="seg-btn ${ex.crt ? 'active' : ''}" data-extra="crt">Filtro CRT: ${ex.crt ? 'Sí' : 'No'}</button>
                  <button type="button" class="seg-btn ${ex.textoGrande ? 'active' : ''}" data-extra="textoGrande">Textos grandes: ${ex.textoGrande ? 'Sí' : 'No'}</button>
                  <button type="button" class="seg-btn ${ex.daltonico ? 'active' : ''}" data-extra="daltonico">Modo daltónico: ${ex.daltonico ? 'Sí' : 'No'}</button>
                  <button type="button" class="seg-btn ${ex.sinTemblor ? 'active' : ''}" data-extra="sinTemblor">Quitar temblor: ${ex.sinTemblor ? 'Sí' : 'No'}</button>
                  <button type="button" class="seg-btn ${ex.sinDestellos ? 'active' : ''}" data-extra="sinDestellos">Quitar destellos: ${ex.sinDestellos ? 'Sí' : 'No'}</button>
                </div>
                <div class="inline-note">Controles: ratón y táctil con Pointer Events. El soporte de mando/Gamepad está desactivado en esta versión.</div>
              </div>
              <div class="field">
                <label>Cosméticos de raqueta y cinta (desbloqueados con logros: ${completados}/${LOGROS.length})</label>
                <div class="swatch-row">${cosmeticos}</div>
                <button type="button" class="btn btn-sm" data-color="ambos">Cambiar al siguiente color desbloqueado</button>
                <div class="card-sub">Raqueta: <strong style="color:${ex.raquetaColor}">${ex.raquetaColor}</strong> · Cinta: <strong style="color:${ex.cintaColor}">${ex.cintaColor}</strong></div>
              </div>
            </div>

            <div class="card">
              <div class="card-title">Controles reasignables (teclado)</div>
              <div class="data-table-wrap">
                <table class="data-table">
                  <thead><tr><th>Acción</th><th>Tecla actual</th><th></th></tr></thead>
                  <tbody>
                    ${(Object.keys(ETIQUETAS_ACCION) as AccionTeclado[])
                      .map(
                        (acc) => `
                          <tr>
                            <td>${ETIQUETAS_ACCION[acc]}</td>
                            <td><strong data-keylabel="${acc}">${ex.teclas[acc].replace('Key', '').replace('Digit', '')}</strong></td>
                            <td><button type="button" class="btn btn-sm" data-key="${acc}">Reasignar</button></td>
                          </tr>
                        `,
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>
              <div class="card-sub" data-ref="keyStatus">Haz clic en «Reasignar» y pulsa la nueva tecla. Las flechas siempre funcionan como alternativa para moverse.</div>
              <button type="button" class="btn btn-sm" data-action="resetKeys">Restaurar teclas por defecto</button>
            </div>
          </div>
        </div>
      </div>
    `;
    this.bindNav(actions);
    this.root.querySelectorAll('[data-set]').forEach((el) => {
      el.addEventListener('input', (e) => {
        const key = (el as HTMLElement).dataset.set as 'masterVol' | 'sfxVol' | 'crowdVol' | 'uiVol' | 'musicaVol';
        if (key === 'musicaVol') actions.updateExtras({ musicaVol: Number((e.target as HTMLInputElement).value) });
        else actions.updateSettings({ [key]: Number((e.target as HTMLInputElement).value) });
      });
    });
    this.root.querySelectorAll('[data-qual]').forEach((el) => {
      el.addEventListener('click', () =>
        actions.updateSettings({ quality: (el as HTMLElement).dataset.qual as GraphicsQuality }),
      );
    });
    this.root.querySelectorAll('[data-cam]').forEach((el) => {
      el.addEventListener('click', () =>
        actions.updateSettings({ camera: (el as HTMLElement).dataset.cam as CameraMode }),
      );
    });
    this.root.querySelectorAll('[data-extra]').forEach((el) => {
      el.addEventListener('click', () => {
        const key = (el as HTMLElement).dataset.extra as
          | 'crt'
          | 'textoGrande'
          | 'daltonico'
          | 'sinTemblor'
          | 'sinDestellos'
          | 'ayudas'
          | 'partidosCortos'
          | 'modoDificil'
          | 'repeticiones';
        actions.updateExtras({ [key]: !ex[key] });
      });
    });
    this.root.querySelectorAll('[data-colorui]').forEach((el) => {
      el.addEventListener('click', () => {
        actions.updateExtras({ colorInterfaz: (el as HTMLElement).dataset.colorui ?? '#22d3ee' });
      });
    });
    this.root.querySelectorAll('[data-cosmetico]').forEach((el) => {
      el.addEventListener('click', () => {
        capturando = null;
        // El color elegido se aplica a raqueta y cinta a la vez para que el cambio se vea al instante.
        actions.updateExtras({
          raquetaColor: (el as HTMLElement).dataset.cosmetico!,
          cintaColor: (el as HTMLElement).dataset.cosmetico!,
        });
      });
    });
    this.root.querySelectorAll('[data-color]').forEach((el) => {
      el.addEventListener('click', () => {
        // Botones informativos: ciclan el cosmético activo entre los desbloqueados.
        const disponibles = COSMETICOS_COLOR.filter((c) => c.logrosRequeridos <= completados).map((c) => c.hex);
        const actual = ex.raquetaColor;
        const idx = (disponibles.indexOf(actual) + 1) % Math.max(1, disponibles.length);
        const nuevo = disponibles[idx] ?? actual;
        actions.updateExtras({ raquetaColor: nuevo, cintaColor: nuevo });
      });
    });
    this.root.querySelectorAll('[data-key]').forEach((el) => {
      el.addEventListener('click', () => {
        capturando = (el as HTMLElement).dataset.key as AccionTeclado;
        const status = this.root.querySelector('[data-ref="keyStatus"]');
        if (status) status.textContent = `Pulsa una tecla para «${ETIQUETAS_ACCION[capturando]}»… (ESC cancela)`;
      });
    });
    this.root.querySelector('[data-action="resetKeys"]')?.addEventListener('click', () => {
      capturando = null;
      actions.resetTeclas();
    });
    const alCapturar = (e: KeyboardEvent): void => {
      if (!capturando) return;
      e.preventDefault();
      e.stopPropagation();
      const accion = capturando;
      capturando = null;
      window.removeEventListener('keydown', alCapturar, true);
      if (e.code === 'Escape') {
        actions.updateExtras({});
        return;
      }
      actions.setTecla(accion, e.code);
    };
    window.addEventListener('keydown', alCapturar, true);
  }

  private renderComoJugar(actions: ScreenActions): void {
    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel medium">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">Manual de controles</div>
              <h2 class="screen-title">Cómo Jugar</h2>
            </div>
            <button type="button" class="btn btn-sm" data-nav="principal">Volver</button>
          </div>
          <div class="screen-body">
            <div class="inline-note">
              <strong>Controles unificados de ratón y táctil (Pointer Events). Sin mando/Gamepad.</strong>
              El tenista corre automáticamente hacia la bola según su atributo Velocidad. En cuanto la bola llega a tu posición, el partido se detiene por completo: no corre el reloj ni se mueve el rival y puedes apuntar con calma.
            </div>
            <div class="data-table-wrap">
              <table class="data-table">
                <thead><tr><th>Acción</th><th>Ratón / Táctil</th></tr></thead>
                <tbody>
                  <tr><td>Correr hacia la bola</td><td>Automático (Velocidad + Físico + energía). Mientras la bola viaja hacia ti puedes deslizar hacia arriba para subir a la red y volear antes del bote.</td></tr>
                  <tr><td>Fase 1 · Apuntar y potencia</td><td>Cuando la bola te llega, el partido se congela al 100% y no hay límite de tiempo. Mantén pulsado y arrastra hacia abajo/atrás: la distancia hacia atrás marca la potencia (corta = bola corta/suave; larga = fuerte/profunda) y la dirección izquierda/derecha se muestra con una flecha y una diana sobre la pista rival. Al soltar se fijan potencia y dirección y pasas a la Fase 2.</td></tr>
                  <tr><td>Fase 2 · Impacto y efecto</td><td>El partido sigue congelado mientras una bola grande vuela hacia el punto de impacto. Toca o haz clic sobre la bola para golpear: parte SUPERIOR = topspin, LATERALES = slice/cortado, parte INFERIOR = backspin/dejada, CENTRO = plano. Deslizar hacia arriba sobre la bola = globo (lob). Solo entonces se reanuda el partido con la potencia y dirección de la Fase 1 más el efecto de la Fase 2.</td></tr>
                  <tr><td>Fallo en Fase 2</td><td>Si dejas pasar la bola grande hasta el punto de impacto sin tocarla, sale un golpe débil y desviado y el partido se reanuda igualmente.</td></tr>
                  <tr><td>Saque</td><td>También empieza en pausa total: mantén y arrastra hacia abajo para elegir potencia y dirección, y suelta. Después toca la bola grande de saque: centro = seguro dentro; arriba = topspin; lados o abajo = slice. Sin fallos injustos.</td></tr>
                  <tr><td>Puntos de presión</td><td>En bola de partido, break point, tie-break o 40-40 la bola grande de la Fase 2 llega más rápida y más pequeña; tu atributo Concentración la hace más grande y más lenta.</td></tr>
                  <tr><td>Teclado (alternativa de menús)</td><td>ESC pausa, V cámara, M silenciar. El juego de pista se controla con ratón o táctil.</td></tr>
                </tbody>
              </table>
            </div>
            <div class="inline-note">
              <strong>Lectura de la pista:</strong> la corona de colores alrededor de la bola grande marca las zonas de efecto (dorado arriba, azul en los lados, rosa abajo). La diana dorada de la Fase 1 indica el punto exacto de caída en la pista rival y la bola grande de la Fase 2 se acerca al aro de IMPACTO.
              <strong>Energía:</strong> con stamina amarilla (&lt;55) rindes al 75% y con roja (&lt;25) al 50% en potencia, velocidad y efecto. <strong>Clutch:</strong> en bola de partido, break point, tie-break o 40-40 la bola grande llega más rápida y pequeña; la Concentración lo mitiga.
            </div>
          </div>
        </div>
      </div>
    `;
    this.bindNav(actions);
  }

  private renderPausa(state: UIState, actions: ScreenActions): void {
    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel narrow">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">Partido en pausa</div>
              <h2 class="screen-title">Pausa</h2>
            </div>
          </div>
          <div class="screen-body">
            <button type="button" class="btn btn-primary btn-lg" data-action="resume">Reanudar</button>
            <button type="button" class="btn" data-nav="ajustes">Ajustes</button>
            <button type="button" class="btn" data-action="restart">Reiniciar Partido</button>
            <button type="button" class="btn btn-danger" data-action="quit">${state.career?.activeTournament ? 'Abandonar y volver a Carrera' : 'Salir al Menú Principal'}</button>
          </div>
        </div>
      </div>
    `;
    this.bindNav(actions);
    this.root.querySelector('[data-action="resume"]')?.addEventListener('click', actions.resumeMatch);
    this.root.querySelector('[data-action="restart"]')?.addEventListener('click', actions.restartMatch);
    this.root.querySelector('[data-action="quit"]')?.addEventListener('click', actions.quitMatchToMenu);
  }

  private renderResultado(state: UIState, actions: ScreenActions): void {
    const sum = state.lastSummary;
    if (!sum) {
      actions.navigate('principal');
      return;
    }
    const st = sum.stats;
    const firstServePct =
      st.firstServesTotal > 0 ? Math.round((st.firstServesIn / st.firstServesTotal) * 100) : 0;

    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel medium">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">${sum.config.tournamentName ?? 'Partido finalizado'}</div>
              <h2 class="screen-title">${sum.won ? '¡VICTORIA!' : 'DERROTA'}</h2>
            </div>
            <span class="chip ${sum.won ? 'lime' : 'danger'}" style="font-size:1rem;">${sum.scoreText}</span>
          </div>
          <div class="screen-body">
            ${
              sum.rewardInfo
                ? `<div class="result-banner ${sum.won ? '' : 'loss'}">
                    <div>
                      <strong>${sum.rewardInfo.tournamentWon ? '🏆 CAMPEÓN DEL TORNEO' : `Ronda: ${sum.rewardInfo.roundLabel}`}</strong>
                      <div class="card-sub">${sum.rewardInfo.injuredTriggered ? '⚠️ Lesión detectada (2 semanas) tras el desgaste.' : 'Recompensa acreditada de forma incremental.'}</div>
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                      <span class="chip gold">+${sum.rewardInfo.moneyDelta}€</span>
                      <span class="chip cyan">+${sum.rewardInfo.upPtsDelta} mej</span>
                      <span class="chip lime">+${sum.rewardInfo.ptsDelta} pts</span>
                    </div>
                  </div>`
                : ''
            }

            <div class="grid-3">
              <div class="kpi-box"><div class="kpi-label">Aces / Rival</div><div class="kpi-val lime">${st.aces} / ${st.rivalAces}</div></div>
              <div class="kpi-box"><div class="kpi-label">Winners / Rival</div><div class="kpi-val cyan">${st.winners} / ${st.rivalWinners}</div></div>
              <div class="kpi-box"><div class="kpi-label">Saque máx</div><div class="kpi-val gold">${st.maxSpeedKmh} km/h</div></div>
              <div class="kpi-box"><div class="kpi-label">Dobles faltas</div><div class="kpi-val">${st.doubleFaults}</div></div>
              <div class="kpi-box"><div class="kpi-label">Errores no forz.</div><div class="kpi-val">${st.unforcedErrors}</div></div>
              <div class="kpi-box"><div class="kpi-label">1º saque %</div><div class="kpi-val">${firstServePct}%</div></div>
              <div class="kpi-box"><div class="kpi-label">Golpes PERFECT</div><div class="kpi-val lime">${st.perfectHits}</div></div>
              <div class="kpi-box"><div class="kpi-label">Smash / Drop / Vol</div><div class="kpi-val">${st.smashes} / ${st.drops} / ${st.volleys}</div></div>
              <div class="kpi-box"><div class="kpi-label">Puntos / Rally máx</div><div class="kpi-val">${st.pointsWon}-${st.pointsLost} / ${st.longestRally}</div></div>
            </div>
          </div>
          <div class="screen-footer">
            <button type="button" class="btn" data-action="restart">Revancha</button>
            <button type="button" class="btn btn-primary btn-lg" data-action="afterResult">Continuar</button>
          </div>
        </div>
      </div>
    `;
    this.root.querySelector('[data-action="restart"]')?.addEventListener('click', actions.restartMatch);
    this.root.querySelector('[data-action="afterResult"]')?.addEventListener('click', actions.afterResultAction);
  }

  private renderMultijugadorHub(_state: UIState, actions: ScreenActions): void {
    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel medium">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">Circuito mundial · Online autoritativo + P2P WebRTC</div>
              <h2 class="screen-title">Multijugador</h2>
            </div>
            <button type="button" class="btn btn-sm" data-nav="principal">Volver</button>
          </div>
          <div class="screen-body">
            <div class="card">
              <div class="card-title"><span>🌐 Multijugador Online · Emparejamiento mundial</span><span class="chip cyan">ONLINE</span></div>
              <div class="card-sub">Servidor autoritativo en Cloudflare Workers: partida rápida por región y nivel, ranked global con ELO, salas privadas por código, reconexión y bot claramente avisado si no hay rivales. Técnicas arcade desactivadas.</div>
              <button type="button" class="btn btn-cyan btn-lg" data-action="mpOnline">Abrir Multijugador Online</button>
            </div>
            <div class="inline-note">
              <strong>P2P directo entre navegadores (WebRTC):</strong> sin servidor intermedio. Un jugador crea la sala como <strong>Host</strong> y comparte un código de invitación; el otro se une como <strong>Invitado</strong> pegando ese código y devolviendo su respuesta. La lógica de conexión, códigos, sincronización y protocolo se mantiene intacta.
            </div>
            <div class="grid-2">
              <div class="card">
                <div class="card-title"><span>Crear sala P2P</span><span class="chip lime">HOST</span></div>
                <div class="card-sub">Elige superficie y formato. Genera el código de invitación y espera la respuesta del rival.</div>
                <button type="button" class="btn btn-primary" data-action="mpHost">Crear sala (Host)</button>
              </div>
              <div class="card">
                <div class="card-title"><span>Unirse a sala P2P</span><span class="chip cyan">INVITADO</span></div>
                <div class="card-sub">Pega el código de invitación del Host, genera tu respuesta y envíasela.</div>
                <button type="button" class="btn btn-cyan" data-action="mpGuest">Unirse (Invitado)</button>
              </div>
            </div>
            <div class="inline-note">
              La conexión P2P usa <strong>STUN público</strong> para descubrir rutas directas. Algunas redes corporativas o NAT simétricos muy restrictivos pueden bloquearla (haría falta TURN).
            </div>
          </div>
        </div>
      </div>
    `;
    this.bindNav(actions);
    this.root.querySelector('[data-action="mpHost"]')?.addEventListener('click', actions.entrarComoHost);
    this.root.querySelector('[data-action="mpGuest"]')?.addEventListener('click', actions.entrarComoInvitado);
    this.root.querySelector('[data-action="mpOnline"]')?.addEventListener('click', actions.abrirOnline);
  }

  private renderMultijugadorHost(state: UIState, actions: ScreenActions): void {
    const d = state.multijugador;
    const red = state.red;
    const generando = red.estado === 'generando_codigo';
    const esperando = red.estado === 'esperando_respuesta';
    const conectando = red.estado === 'conectando';
    const conectado = red.estado === 'conectado';
    const enCurso = generando || esperando || conectando || conectado;
    // Mientras espera la respuesta del Invitado, el Host debe poder pegarla.
    const bloqueoRespuesta = generando || conectando || conectado;
    const nombre = escaparHtml(d.nombreLocal);
    const codigoInvitacion = red.codigoInvitacion;
    const codigoRespuesta = d.codigoRespuesta;
    const errorHtml = red.error ? `<div class="mp-status danger">${escaparHtml(red.error)}</div>` : '';

    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">Crear sala · Host autoritativo</div>
              <h2 class="screen-title">Multijugador P2P</h2>
            </div>
            <span class="chip lime">HOST</span>
          </div>
          <div class="screen-body">
            <div class="grid-2">
              <div class="card">
                <div class="card-title">Configuración de la sala</div>
                <div class="field">
                  <label>Tu nombre (Host)</label>
                  <input class="input" maxlength="20" data-ref="mpNombre" value="${nombre}" ${enCurso ? 'disabled' : ''} />
                </div>
                <div class="field">
                  <label>Superficie</label>
                  <div class="segmented">
                    ${(['dura', 'tierra', 'hierba'] as SurfaceId[])
                      .map(
                        (surf) =>
                          `<button type="button" class="seg-btn ${d.superficie === surf ? 'active' : ''}" data-mp-surf="${surf}" ${enCurso ? 'disabled' : ''}>${SURFACES[surf].name}</button>`,
                      )
                      .join('')}
                  </div>
                </div>
                <div class="field">
                  <label>Formato</label>
                  <select class="select" data-ref="mpFormato" ${enCurso ? 'disabled' : ''}>
                    ${(Object.keys(MATCH_FORMATS) as MatchFormatId[])
                      .map(
                        (fid) =>
                          `<option value="${fid}" ${d.formatoId === fid ? 'selected' : ''}>${MATCH_FORMATS[fid].label}</option>`,
                      )
                      .join('')}
                  </select>
                </div>
                <div class="field">
                  <label>Modalidad</label>
                  <div class="segmented">
                    <button type="button" class="seg-btn ${d.modo === 'singles' ? 'active' : ''}" data-mp-modo="singles" ${enCurso ? 'disabled' : ''}>Individuales</button>
                    <button type="button" class="seg-btn ${d.modo === 'doubles' ? 'active' : ''}" data-mp-modo="doubles" ${enCurso ? 'disabled' : ''}>Dobles 2v2</button>
                  </div>
                </div>
                <div class="mp-status ${red.estado === 'error' ? 'danger' : conectado ? 'ok' : ''}">
                  Estado: <strong>${escaparHtml(etiquetaEstadoRed(red.estado))}</strong>
                </div>
                ${errorHtml}
                <button type="button" class="btn btn-primary" data-action="mpCrear" ${generando || conectando || conectado ? 'disabled' : ''}>
                  ${esperando ? 'Generar nuevo código' : generando ? 'Generando…' : 'Generar código de invitación'}
                </button>
              </div>

              <div class="card">
                <div class="card-title">Pasar códigos entre jugadores</div>
                <div class="field">
                  <label>1 · Código de invitación (envíaselo al Invitado)</label>
                  <textarea class="input code-box" data-ref="mpCodigoInvitacion" readonly rows="4" placeholder="Pulsa «Generar código de invitación»">${escaparHtml(codigoInvitacion)}</textarea>
                  <button type="button" class="btn btn-sm" data-action="mpCopiarInvitacion" ${codigoInvitacion ? '' : 'disabled'}>Copiar invitación</button>
                </div>
                <div class="field">
                  <label>2 · Respuesta del Invitado (pégala aquí)</label>
                  <textarea class="input code-box" data-ref="mpCodigoRespuesta" rows="4" placeholder="Pega aquí el código de respuesta del Invitado" ${bloqueoRespuesta ? 'disabled' : ''}>${escaparHtml(codigoRespuesta)}</textarea>
                  <button type="button" class="btn btn-cyan" data-action="mpConectar" ${!codigoInvitacion || !codigoRespuesta.trim() || bloqueoRespuesta ? 'disabled' : ''}>Conectar con el Invitado</button>
                </div>
                <div class="inline-note">Cuando ambos códigos se intercambien, la conexión directa se abrirá y pasarás automáticamente a la sala de espera.</div>
              </div>
            </div>
          </div>
          <div class="screen-footer">
            <button type="button" class="btn" data-action="mpSalir">Cancelar y volver al hub</button>
            <span class="card-sub">WebRTC nativo · DataChannel ordenado · STUN público</span>
          </div>
        </div>
      </div>
    `;

    const q = <T extends HTMLElement>(ref: string): T =>
      this.root.querySelector(`[data-ref="${ref}"]`) as T;

    q<HTMLInputElement>('mpNombre').addEventListener('input', (e) => {
      actions.setMpDraft({ nombreLocal: (e.target as HTMLInputElement).value });
    });
    this.root.querySelectorAll('[data-mp-surf]').forEach((el) => {
      el.addEventListener('click', () => {
        const surf = (el as HTMLElement).dataset.mpSurf as SurfaceId | undefined;
        if (surf) actions.setMpConfig({ superficie: surf });
      });
    });
    this.root.querySelectorAll('[data-mp-modo]').forEach((el) => {
      el.addEventListener('click', () => {
        const modo = (el as HTMLElement).dataset.mpModo as MatchMode | undefined;
        if (modo) actions.setMpConfig({ modo });
      });
    });
    q<HTMLSelectElement>('mpFormato').addEventListener('change', (e) => {
      actions.setMpConfig({ formatoId: (e.target as HTMLSelectElement).value as MatchFormatId });
    });
    this.root.querySelector('[data-action="mpCrear"]')?.addEventListener('click', actions.crearSalaHost);
    this.root.querySelector('[data-action="mpCopiarInvitacion"]')?.addEventListener('click', () => {
      actions.copiarCodigoMp('invitacion');
    });
    q<HTMLTextAreaElement>('mpCodigoRespuesta').addEventListener('input', (e) => {
      const valor = (e.target as HTMLTextAreaElement).value;
      actions.setMpDraft({ codigoRespuesta: valor });
      const btn = this.root.querySelector<HTMLButtonElement>('[data-action="mpConectar"]');
      if (btn) btn.disabled = !red.codigoInvitacion || !valor.trim() || bloqueoRespuesta;
    });
    this.root.querySelector('[data-action="mpConectar"]')?.addEventListener('click', () => {
      actions.conectarRespuestaHost();
    });
    this.root.querySelector('[data-action="mpSalir"]')?.addEventListener('click', actions.desconectarMp);
  }

  private renderMultijugadorUnir(state: UIState, actions: ScreenActions): void {
    const d = state.multijugador;
    const red = state.red;
    const generando = red.estado === 'generando_codigo';
    const esperando = red.estado === 'esperando_respuesta';
    const conectando = red.estado === 'conectando';
    const conectado = red.estado === 'conectado';
    const enCurso = generando || esperando || conectando || conectado;
    const nombre = escaparHtml(d.nombreLocal);
    const codigoInvitacion = d.codigoInvitacion;
    const codigoRespuesta = red.codigoRespuesta;
    const errorHtml = red.error ? `<div class="mp-status danger">${escaparHtml(red.error)}</div>` : '';

    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">Unirse a sala · Invitado</div>
              <h2 class="screen-title">Multijugador P2P</h2>
            </div>
            <span class="chip cyan">INVITADO</span>
          </div>
          <div class="screen-body">
            <div class="grid-2">
              <div class="card">
                <div class="card-title">Tus datos</div>
                <div class="field">
                  <label>Tu nombre (Invitado)</label>
                  <input class="input" maxlength="20" data-ref="mpNombre" value="${nombre}" ${enCurso ? 'disabled' : ''} />
                </div>
                <div class="field">
                  <label>1 · Código de invitación del Host</label>
                  <textarea class="input code-box" data-ref="mpCodigoInvitacion" rows="5" placeholder="Pega aquí el código de invitación que te ha enviado el Host" ${enCurso ? 'disabled' : ''}>${escaparHtml(codigoInvitacion)}</textarea>
                </div>
                <div class="mp-status ${red.estado === 'error' ? 'danger' : conectado ? 'ok' : ''}">
                  Estado: <strong>${escaparHtml(etiquetaEstadoRed(red.estado))}</strong>
                </div>
                ${errorHtml}
                <button type="button" class="btn btn-primary" data-action="mpGenerarRespuesta" ${!codigoInvitacion.trim() || generando || conectando || conectado ? 'disabled' : ''}>
                  ${esperando ? 'Regenerar respuesta' : generando ? 'Generando…' : 'Generar código de respuesta'}
                </button>
              </div>

              <div class="card">
                <div class="card-title">Respuesta para el Host</div>
                <div class="field">
                  <label>2 · Código de respuesta (envíaselo al Host)</label>
                  <textarea class="input code-box" data-ref="mpCodigoRespuesta" readonly rows="5" placeholder="Aquí aparecerá tu código de respuesta">${escaparHtml(codigoRespuesta)}</textarea>
                  <button type="button" class="btn btn-sm" data-action="mpCopiarRespuesta" ${codigoRespuesta ? '' : 'disabled'}>Copiar respuesta</button>
                </div>
                <div class="inline-note">Envía el código de respuesta al Host. Cuando lo pegue y conecte, la sala de espera se abrirá automáticamente en ambos navegadores.</div>
              </div>
            </div>
          </div>
          <div class="screen-footer">
            <button type="button" class="btn" data-action="mpSalir">Cancelar y volver al hub</button>
            <span class="card-sub">WebRTC nativo · DataChannel ordenado · STUN público</span>
          </div>
        </div>
      </div>
    `;

    const q = <T extends HTMLElement>(ref: string): T =>
      this.root.querySelector(`[data-ref="${ref}"]`) as T;

    q<HTMLInputElement>('mpNombre').addEventListener('input', (e) => {
      actions.setMpDraft({ nombreLocal: (e.target as HTMLInputElement).value });
    });
    q<HTMLTextAreaElement>('mpCodigoInvitacion').addEventListener('input', (e) => {
      const valor = (e.target as HTMLTextAreaElement).value;
      actions.setMpDraft({ codigoInvitacion: valor });
      const btn = this.root.querySelector<HTMLButtonElement>('[data-action="mpGenerarRespuesta"]');
      if (btn) btn.disabled = !valor.trim() || generando || conectando || conectado;
    });
    this.root.querySelector('[data-action="mpGenerarRespuesta"]')?.addEventListener('click', () => {
      actions.generarRespuestaInvitado();
    });
    this.root.querySelector('[data-action="mpCopiarRespuesta"]')?.addEventListener('click', () => {
      actions.copiarCodigoMp('respuesta');
    });
    this.root.querySelector('[data-action="mpSalir"]')?.addEventListener('click', actions.desconectarMp);
  }

  private renderMultijugadorLobby(state: UIState, actions: ScreenActions): void {
    const d = state.multijugador;
    const red = state.red;
    const esHost = red.rol === 'host';
    const nombreHost = esHost ? d.nombreLocal.trim() || 'HOST' : d.rivalNombre.trim() || 'HOST';
    const nombreInvitado = esHost
      ? d.rivalNombre.trim() || 'INVITADO'
      : d.nombreLocal.trim() || 'INVITADO';
    const conectado = red.estado === 'conectado';
    const listoParaIniciar = esHost && conectado && d.listoLocal && d.listoRival;
    const pingTexto = red.latenciaMs !== null ? `${red.latenciaMs} ms` : 'Midiendo…';
    const errorHtml = red.error ? `<div class="mp-status danger">${escaparHtml(red.error)}</div>` : '';
    const chipListo = (listo: boolean): string =>
      `<span class="chip ${listo ? 'ok' : 'danger'}">${listo ? 'LISTO' : 'NO LISTO'}</span>`;

    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel medium">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">Sala de espera P2P</div>
              <h2 class="screen-title">Lobby</h2>
            </div>
            <span class="chip ${esHost ? 'lime' : 'cyan'}">${esHost ? 'HOST' : 'INVITADO'}</span>
          </div>
          <div class="screen-body">
            <div class="kpi-strip">
              <div class="kpi-box">
                <div class="kpi-label">Host</div>
                <div class="kpi-val" style="font-size:1.05rem;">${escaparHtml(nombreHost)}</div>
              </div>
              <div class="kpi-box">
                <div class="kpi-label">Invitado / Rival</div>
                <div class="kpi-val" style="font-size:1.05rem;">${escaparHtml(nombreInvitado)}</div>
              </div>
              <div class="kpi-box">
                <div class="kpi-label">Conexión</div>
                <div class="kpi-val ${conectado ? 'lime' : 'gold'}" style="font-size:1.05rem;">${escaparHtml(etiquetaEstadoRed(red.estado))}</div>
              </div>
              <div class="kpi-box">
                <div class="kpi-label">Ping P2P</div>
                <div class="kpi-val cyan" style="font-size:1.25rem;">${escaparHtml(pingTexto)}</div>
              </div>
            </div>
            ${errorHtml}
            <div class="card">
              <div class="card-title">
                <span>Partido configurado por el Host</span>
                <span class="chip">${d.modo === 'doubles' ? 'DOBLES 2v2' : 'INDIVIDUALES'} · ${SURFACES[d.superficie].shortName} · ${MATCH_FORMATS[d.formatoId].label}</span>
              </div>
              <div class="mp-ready-row">
                <div><strong>Tú</strong> (${esHost ? 'Host' : 'Invitado'}) ${chipListo(d.listoLocal)}</div>
                <div><strong>Rival</strong> ${chipListo(d.listoRival)}</div>
              </div>
              <div class="inline-note">
                ${esHost ? 'Cuando ambos estén listos podrás iniciar el partido. El Host simula el partido y envía el estado al Invitado.' : 'Pulsa «Estoy listo» y espera a que el Host inicie el partido.'}
              </div>
            </div>
            <div class="card-sub">
              ${d.listoLocal ? 'Puedes cancelar tu estado de listo mientras esperas.' : 'Marca que estás listo para jugar cuando el rival también lo esté.'}
            </div>
          </div>
          <div class="screen-footer">
            <button type="button" class="btn" data-action="mpSalir">Salir de la sala</button>
            <div class="mp-footer-actions">
              <button type="button" class="btn ${d.listoLocal ? 'btn-gold' : 'btn-cyan'}" data-action="mpToggleListo" ${conectado ? '' : 'disabled'}>
                ${d.listoLocal ? 'Cancelar listo' : 'Estoy listo'}
              </button>
              <button type="button" class="btn btn-primary btn-lg" data-action="mpIniciar" ${listoParaIniciar ? '' : 'disabled'}>
                ${esHost ? 'Iniciar partido' : 'Esperando al Host…'}
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('[data-action="mpSalir"]')?.addEventListener('click', actions.desconectarMp);
    this.root.querySelector('[data-action="mpToggleListo"]')?.addEventListener('click', actions.alternarListoMp);
    this.root.querySelector('[data-action="mpIniciar"]')?.addEventListener('click', actions.iniciarPartidoMp);
  }

  private renderMultijugadorDesconectado(state: UIState, actions: ScreenActions): void {
    const mensaje = state.multijugador.mensajeDesconexion.trim();
    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel narrow">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">Multijugador P2P</div>
              <h2 class="screen-title">Conexión perdida</h2>
            </div>
            <span class="chip danger">DESCONECTADO</span>
          </div>
          <div class="screen-body">
            <div class="mp-disconnect-box">
              <strong>El rival se ha desconectado de la partida.</strong>
              <p>${escaparHtml(mensaje || 'La conexión directa P2P se ha cerrado antes de terminar el partido.')}</p>
              <p class="card-sub">Puedes volver al menú principal y crear una nueva sala para jugar otra partida.</p>
            </div>
          </div>
          <div class="screen-footer">
            <button type="button" class="btn" data-action="mpHub">Ir al hub P2P</button>
            <button type="button" class="btn btn-primary btn-lg" data-action="mpMenu">Volver al menú principal</button>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('[data-action="mpMenu"]')?.addEventListener('click', actions.volverAlMenuDesdeMp);
    this.root.querySelector('[data-action="mpHub"]')?.addEventListener('click', actions.irAlHubMp);
  }

  private renderRanked(state: UIState, actions: ScreenActions): void {
    const r = state.ranked;
    const div = divisionDeElo(r.elo);
    const prog = progresoDivision(r.elo);
    const clasificacion = clasificacionRankedLocal(r);
    const total = r.victorias + r.derrotas;
    const winrate = total > 0 ? Math.round((r.victorias / total) * 100) : 0;
    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">Temporada ${r.temporada} · Ranked local ELO</div>
              <h2 class="screen-title">Ranked</h2>
            </div>
            <button type="button" class="btn btn-sm" data-nav="principal">Volver</button>
          </div>
          <div class="screen-body">
            <div class="ranked-hero">
              <div class="card active">
                <div class="card-title">
                  <span>División actual</span>
                  <span class="chip cyan">${r.elo} ELO</span>
                </div>
                <div class="ranked-division" style="color:${div.color}">${div.nombre.toUpperCase()}</div>
                <div class="card-sub">Pico de temporada: ${r.eloPico} ELO · Inicio: ${r.eloInicioTemporada} ELO</div>
                <div class="ranked-barra" style="margin:10px 0;"><div style="width:${Math.round(prog.progreso * 100)}%"></div></div>
                <div class="card-sub">${prog.siguiente ? `Faltan ${Math.max(0, prog.siguiente.minElo - r.elo)} ELO para ${prog.siguiente.nombre}` : '¡Has alcanzado la división máxima!'}</div>
                <div class="grid-3" style="margin-top:10px;">
                  <div class="kpi-box"><div class="kpi-label">Victorias</div><div class="kpi-val lime">${r.victorias}</div></div>
                  <div class="kpi-box"><div class="kpi-label">Derrotas</div><div class="kpi-val">${r.derrotas}</div></div>
                  <div class="kpi-box"><div class="kpi-label">% Victorias</div><div class="kpi-val cyan">${winrate}%</div></div>
                </div>
              </div>
              <div class="card">
                <div class="card-title">Partida ranked</div>
                <div class="card-sub">Estadísticas igualadas para ambos jugadores, sin técnicas arcade y con ELO en juego. Un rival de tu nivel aparece emparejado al instante.</div>
                <div class="inline-note">Racha actual: <strong>${r.racha > 0 ? '+' + r.racha : r.racha}</strong> · K = ${total < 10 ? 40 : 32} (provisional durante las 10 primeras partidas).</div>
                <button type="button" class="btn btn-primary btn-lg" data-action="playRanked" style="width:100%;margin-top:10px;">Jugar partida ranked</button>
                <div class="card-sub" style="margin-top:8px;">La clasificación global en línea requiere Supabase/Firebase; consulta <strong>docs/RANKED_ONLINE.md</strong>. Este ranked local funciona sin conexión y guarda tu progreso.</div>
              </div>
            </div>

            <div class="grid-2">
              <div class="card">
                <div class="card-title">Clasificación de tu división</div>
                <div class="data-table-wrap">
                  <table class="data-table">
                    <thead><tr><th>#</th><th>Jugador</th><th>División</th><th>ELO</th></tr></thead>
                    <tbody>
                      ${clasificacion.slice(0, 12).map((f) => `
                        <tr class="${f.esJugador ? 'is-player' : ''}">
                          <td>${f.pos}</td>
                          <td><strong>${f.nombre}</strong></td>
                          <td>${f.division}</td>
                          <td><strong>${f.elo}</strong></td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                </div>
              </div>
              <div class="card">
                <div class="card-title">Historial reciente</div>
                ${r.historial.length === 0
                  ? '<div class="card-sub">Aún no has jugado partidas ranked. ¡Rompe el hielo!</div>'
                  : `<div class="data-table-wrap"><table class="data-table">
                      <thead><tr><th>Rival</th><th>Resultado</th><th>ELO</th></tr></thead>
                      <tbody>
                        ${r.historial.slice(0, 10).map((h) => `
                          <tr>
                            <td>${escaparHtml(h.rival)}</td>
                            <td><span class="chip ${h.ganada ? 'ok' : 'danger'}">${h.ganada ? 'V' : 'D'} · ${escaparHtml(h.marcador)}</span></td>
                            <td style="color:${h.deltaElo >= 0 ? 'var(--ok)' : 'var(--danger)'}"><strong>${h.deltaElo >= 0 ? '+' : ''}${h.deltaElo}</strong></td>
                          </tr>
                        `).join('')}
                      </tbody>
                    </table></div>`}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
    this.bindNav(actions);
    this.root.querySelector('[data-action="playRanked"]')?.addEventListener('click', actions.playRanked);
  }

  private renderLogros(state: UIState, actions: ScreenActions): void {
    const meta = state.meta;
    const completados = logrosCompletados(meta);
    const reto = retoDiario();
    const retoHoy = reto.fecha === fechaHoyClave();
    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">Progreso, reto diario y estadísticas</div>
              <h2 class="screen-title">Logros y reto diario</h2>
            </div>
            <button type="button" class="btn btn-sm" data-nav="principal">Volver</button>
          </div>
          <div class="screen-body">
            <div class="daily-card">
              <div class="card-title" style="margin-bottom:4px;">
                <span>${reto.titulo}</span>
                <span class="chip ${reto.completado ? 'ok' : 'gold'}">${reto.completado ? 'COMPLETADO' : 'PENDIENTE'}</span>
              </div>
              <div class="card-sub" style="color:#fef3c7;">${reto.descripcion}</div>
              <div class="card-sub" style="color:#fde68a;">Semilla diaria: mismo reto para todo el mundo durante el día. Ganar lo marca como completado.</div>
              <button type="button" class="btn btn-gold btn-lg" data-action="playDaily" style="margin-top:10px;">${reto.completado ? 'Repetir reto de hoy' : 'Jugar reto de hoy'}</button>
            </div>

            <div class="grid-4">
              <div class="kpi-box"><div class="kpi-label">Partidos</div><div class="kpi-val">${meta.partidos}</div></div>
              <div class="kpi-box"><div class="kpi-label">Victorias</div><div class="kpi-val lime">${meta.victorias}</div></div>
              <div class="kpi-box"><div class="kpi-label">Aces</div><div class="kpi-val gold">${meta.aces}</div></div>
              <div class="kpi-box"><div class="kpi-label">Golpes perfectos</div><div class="kpi-val cyan">${meta.golpesPerfectos}</div></div>
            </div>
            <div class="grid-4">
              <div class="kpi-box"><div class="kpi-label">Técnicas</div><div class="kpi-val">${meta.tecnicas}</div></div>
              <div class="kpi-box"><div class="kpi-label">Minijuegos</div><div class="kpi-val">${meta.minijuegos}</div></div>
              <div class="kpi-box"><div class="kpi-label">Ranked ganadas</div><div class="kpi-val lime">${meta.rankedVictorias}</div></div>
              <div class="kpi-box"><div class="kpi-label">Rivales descubiertos</div><div class="kpi-val cyan">${Object.keys(meta.album).length}</div></div>
            </div>

            <div class="card-title" style="margin-top:6px;">Logros (${completados.size}/${LOGROS.length})</div>
            ${LOGROS.map((l) => {
              const valor = Math.min(l.objetivo, l.valor(meta));
              const hecho = completados.has(l.id);
              const pct = Math.round((valor / l.objetivo) * 100);
              return `
                <div class="logro-card ${hecho ? 'completo' : ''}">
                  <div class="logro-icono">${hecho ? '★' : '·'}</div>
                  <div>
                    <strong>${l.nombre}</strong>
                    <div class="card-sub">${l.descripcion} · Recompensa: ${l.recompensa}</div>
                    <div class="stat-bar-track" style="height:8px;margin-top:4px;"><div class="stat-bar-fill" style="width:${pct}%;height:100%;background:${hecho ? 'var(--gold)' : 'var(--cyan)'};"></div></div>
                  </div>
                  <div class="chip ${hecho ? 'gold' : ''}">${valor}/${l.objetivo}</div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;
    this.bindNav(actions);
    this.root.querySelector('[data-action="playDaily"]')?.addEventListener('click', actions.playDaily);
    void retoHoy;
  }

  private renderAlbum(state: UIState, actions: ScreenActions): void {
    const meta = state.meta;
    const carrera = state.career;
    const entradas = [] as Array<{ id: string; nombre: string; pais: string; estilo: string; personalidad: string; descubierto: boolean }>;
    for (let i = 1; i <= TOTAL_TENISTAS_FICTICIOS - 1 && i <= 249; i += 1) {
      const p = crearTenistaFicticio(i - 1);
      const id = `npc_${i}`;
      const enCarrera = Boolean(carrera?.h2h[id]);
      const descubierto = Boolean(meta.album[id]) || enCarrera;
      entradas.push({
        id,
        nombre: p.nombre,
        pais: p.pais,
        estilo: AI_STYLE_LABELS[p.estilo] ?? p.estilo,
        personalidad: p.personalidad,
        descubierto,
      });
    }
    const descubiertos = entradas.filter((e) => e.descubierto).length;
    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">Cantera ficticia · ${descubiertos}/${entradas.length} descubiertos</div>
              <h2 class="screen-title">Álbum de rivales</h2>
            </div>
            <button type="button" class="btn btn-sm" data-nav="principal">Volver</button>
          </div>
          <div class="screen-body">
            <div class="inline-note">Cada rival al que te enfrentas en partido rápido, carrera, historia o ranked queda registrado aquí con su país, estilo y personalidad. Los que aún no conoces aparecen como «???».</div>
            <div class="album-grid">
              ${entradas.map((e) => `
                <div class="album-card ${e.descubierto ? 'descubierto' : ''}">
                  <div class="card-title" style="font-size:0.86rem;margin-bottom:2px;">
                    <span>${e.descubierto ? escaparHtml(e.nombre) : '???'}</span>
                    <span class="chip">#${e.id.replace('npc_', '')}</span>
                  </div>
                  ${e.descubierto
                    ? `<div class="card-sub">${e.pais} ? ${e.estilo}</div><div class="card-sub">Personalidad: ${e.personalidad}</div>`
                    : '<div class="card-sub">Enfréntate a este tenista para descubrirlo.</div>'}
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
    this.bindNav(actions);
  }

  private bindNav(actions: ScreenActions): void {
    this.root.querySelectorAll('[data-nav]').forEach((el) => {
      el.addEventListener('click', () => {
        const target = (el as HTMLElement).dataset.nav as ScreenId | undefined;
        if (target) actions.navigate(target);
      });
    });
  }
}
