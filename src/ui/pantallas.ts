import {
  getCurrentEvent,
  getEffectivePlayerStats,
  getPartnerCandidates,
  getPlayerCurrentMatch,
  getPlayerEntry,
  roundLabel,
} from '../career/carrera';
import {
  AI_STYLE_LABELS,
  COACHES,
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
  CoachId,
  DifficultyId,
  DrillId,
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
import { DRILL_CATALOG, loadDrillRecords } from './drills';

export interface QuickDraft {
  opponentPresetId: string;
  surface: SurfaceId;
  difficulty: DifficultyId;
  formatId: MatchFormatId;
  mode: MatchMode;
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
}

export interface ScreenActions {
  navigate: (screen: ScreenId) => void;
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
  launchDrill: (id: DrillId) => void;
  inspectPlayer: (id: string) => void;
  setRankingSearch: (q: string) => void;
  setRankingStyleFilter: (f: AIStyle | 'all') => void;
  setRankingSurfaceFilter: (f: SurfaceId | 'all') => void;
  updateSettings: (patch: Partial<GameSettings>) => void;
  resumeMatch: () => void;
  restartMatch: () => void;
  quitMatchToMenu: () => void;
  afterResultAction: () => void;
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
    }
  }

  private renderPrincipal(state: UIState, actions: ScreenActions): void {
    const hasCareer = Boolean(state.career);
    const p = getPlayerEntry(state.career);
    this.root.innerHTML = `
      <div class="menu-backdrop hero-mode">
        <div class="hero-stack">
          <div class="hero-eyebrow">● LIVE 3D STADIUM · DEMO EN VIVO</div>
          <h1 class="hero-title">ARCADE<br/>TENNIS <span>PRO 3D</span></h1>
          <p class="hero-subtitle">
            Física determinista Magnus, Timing Meter TopSpin, Ojo de Halcón 3D y Modo Carrera Top 100 ATP a 60 FPS en el navegador.
          </p>
          <div class="hero-actions">
            <button type="button" class="btn btn-primary btn-lg" data-nav="${hasCareer ? 'carrera' : 'crear_jugador'}">
              ${hasCareer ? `Continuar Carrera (#${p?.rank ?? 100})` : 'Nueva Carrera Top 100'}
            </button>
            <button type="button" class="btn btn-lg" data-nav="rapido">Partido Rápido</button>
            <button type="button" class="btn" data-nav="entrenar">Minijuegos World Tour</button>
            <button type="button" class="btn" data-nav="como_jugar">Cómo Jugar</button>
          </div>
          <div class="hero-footer-links">
            <button type="button" class="btn btn-sm" data-nav="ajustes">Ajustes</button>
            ${hasCareer ? `<button type="button" class="btn btn-sm" data-nav="ranking">Ranking ATP</button>` : ''}
            ${hasCareer ? `<button type="button" class="btn btn-sm" data-nav="crear_jugador">Nuevo Jugador</button>` : ''}
          </div>
        </div>
      </div>
    `;
    this.bindNav(actions);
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
                  <label>Dificultad IA</label>
                  <div class="segmented">
                    ${(['estandar', 'pro', 'leyenda'] as DifficultyId[])
                      .map(
                        (diff) =>
                          `<button type="button" class="seg-btn ${d.difficulty === diff ? 'active' : ''}" data-diff="${diff}">${diff.toUpperCase()}</button>`,
                      )
                      .join('')}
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
    this.root.querySelector('[data-action="playQuick"]')?.addEventListener('click', () => {
      actions.startQuickMatch();
    });
  }

  private renderCrearJugador(actions: ScreenActions): void {
    const cd = this.createDraft;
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
            <div class="grid-2">
              <div class="field">
                <label>Nombre completo</label>
                <input class="input" maxlength="22" data-ref="cName" value="${cd.playerName}" />
              </div>
              <div class="field">
                <label>País (código 3 letras)</label>
                <input class="input" maxlength="3" data-ref="cCountry" value="${cd.country}" />
              </div>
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
            <button type="button" class="btn btn-primary btn-lg" data-action="createSubmit">Empezar Temporada #100</button>
          </div>
        </div>
      </div>
    `;
    this.bindNav(actions);
    const rerender = () => this.renderCrearJugador(actions);
    this.root.querySelector('[data-ref="cName"]')?.addEventListener('input', (e) => {
      this.createDraft.playerName = (e.target as HTMLInputElement).value;
    });
    this.root.querySelector('[data-ref="cCountry"]')?.addEventListener('input', (e) => {
      this.createDraft.country = (e.target as HTMLInputElement).value.toUpperCase();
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
                  <span class="chip lime">${c.activeTournament ? c.activeTournament.tier : (ev?.tier ?? 'LIBRE')}</span>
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
                      : `<button type="button" class="btn btn-primary" data-nav="torneo" ${canEnter ? '' : 'disabled'}>${canEnter ? 'Ir al Torneo' : ev?.played ? 'Semana completada' : `Requiere Top ${rule?.minRank ?? 100}`}</button>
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
              <button type="button" class="btn" data-nav="ranking">Ranking Top 100</button>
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
    const records = loadDrillRecords();
    const careerRecords = state.career?.drillRecords;

    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel medium">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">Inspirado en Virtua Tennis</div>
              <h2 class="screen-title">Minijuegos World Tour</h2>
            </div>
            <button type="button" class="btn btn-sm" data-nav="${state.career ? 'carrera' : 'principal'}">Volver</button>
          </div>
          <div class="screen-body">
            <div class="grid-2">
              ${DRILL_CATALOG.map((d) => {
                const best = Math.max(records[d.id], careerRecords?.[d.id] ?? 0);
                return `
                  <div class="card clickable" data-drill="${d.id}">
                    <div class="card-title">
                      <span>${d.title}</span>
                      <span class="chip lime">${d.bonusLabel}</span>
                    </div>
                    <div class="card-sub">${d.subtitle}</div>
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;">
                      <span class="chip gold">Récord: ${best}</span>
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
        actions.launchDrill((el as HTMLElement).dataset.drill as DrillId);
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
              <h2 class="screen-title">Ranking Top 100 ATP</h2>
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
              <div class="card-title">Audio Web Audio API (Buses independientes)</div>
              <div class="range-row"><span>Volumen Master</span><input type="range" min="0" max="1" step="0.05" value="${st.masterVol}" data-set="masterVol" /><span>${Math.round(st.masterVol * 100)}%</span></div>
              <div class="range-row"><span>Efectos (SFX)</span><input type="range" min="0" max="1" step="0.05" value="${st.sfxVol}" data-set="sfxVol" /><span>${Math.round(st.sfxVol * 100)}%</span></div>
              <div class="range-row"><span>Estadio / Público</span><input type="range" min="0" max="1" step="0.05" value="${st.crowdVol}" data-set="crowdVol" /><span>${Math.round(st.crowdVol * 100)}%</span></div>
              <div class="range-row"><span>Interfaz (UI)</span><input type="range" min="0" max="1" step="0.05" value="${st.uiVol}" data-set="uiVol" /><span>${Math.round(st.uiVol * 100)}%</span></div>
            </div>

            <div class="card">
              <div class="card-title">Gráficos Three.js &amp; Cámara</div>
              <div class="field">
                <label>Calidad gráfica / Bloom post-procesado</label>
                <div class="segmented">
                  ${(['low', 'medium', 'high'] as GraphicsQuality[])
                    .map((q) => `<button type="button" class="seg-btn ${st.quality === q ? 'active' : ''}" data-qual="${q}">${q === 'low' ? 'Bajo' : q === 'medium' ? 'Medio' : 'Alto (Bloom)'}</button>`)
                    .join('')}
                </div>
              </div>
              <div class="field">
                <label>Cámara por defecto</label>
                <div class="segmented">
                  ${(['pro', 'broadcast', 'low'] as CameraMode[])
                    .map((cam) => `<button type="button" class="seg-btn ${st.camera === cam ? 'active' : ''}" data-cam="${cam}">${cam === 'pro' ? 'Pro' : cam === 'broadcast' ? 'Estadio TV' : 'Acción Baja'}</button>`)
                    .join('')}
                </div>
              </div>
              <div class="field">
                <label>Gamepad API</label>
                <div style="display:flex;gap:10px;align-items:center;">
                  <button type="button" class="seg-btn ${st.gamepadEnabled ? 'active' : ''}" data-toggle="gamepad">
                    ${st.gamepadEnabled ? 'Habilitado' : 'Deshabilitado'}
                  </button>
                  <span class="card-sub">${state.gamepadName ? `Conectado: ${state.gamepadName}` : 'Sin mando detectado'}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
    this.bindNav(actions);
    this.root.querySelectorAll('[data-set]').forEach((el) => {
      el.addEventListener('input', (e) => {
        const key = (el as HTMLElement).dataset.set as 'masterVol' | 'sfxVol' | 'crowdVol' | 'uiVol';
        actions.updateSettings({ [key]: Number((e.target as HTMLInputElement).value) });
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
    this.root.querySelector('[data-toggle="gamepad"]')?.addEventListener('click', () => {
      actions.updateSettings({ gamepadEnabled: !state.settings.gamepadEnabled });
    });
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
            <div class="data-table-wrap">
              <table class="data-table">
                <thead><tr><th>Acción</th><th>Teclado / Ratón</th><th>Gamepad</th></tr></thead>
                <tbody>
                  <tr><td>Moverse / Apuntar saque</td><td>WASD / Flechas</td><td>Stick izq / D-Pad</td></tr>
                  <tr><td>Sprint</td><td>SHIFT</td><td>LT / RT</td></tr>
                  <tr><td>Plano / Smash</td><td>J / Click Izq</td><td>A / X</td></tr>
                  <tr><td>Liftado (Topspin)</td><td>K / Click Der</td><td>B</td></tr>
                  <tr><td>Cortado (Slice)</td><td>S/↓ + K</td><td>Abajo + B</td></tr>
                  <tr><td>Globo (Lob)</td><td>L</td><td>Y</td></tr>
                  <tr><td>Dejada (Drop Shot)</td><td>S/↓ + L</td><td>Abajo + Y</td></tr>
                  <tr><td>Estirada acrobática</td><td>E</td><td>RB</td></tr>
                  <tr><td>Golpe Especial (CON ≥ 60%)</td><td>ESPACIO</td><td>LB</td></tr>
                  <tr><td>Orden Dobles / Saque y Volea</td><td>Q</td><td>R3 / Select</td></tr>
                  <tr><td>Cambiar Cámara 3D</td><td>V</td><td>L3</td></tr>
                  <tr><td>Ojo de Halcón (3/set)</td><td>C</td><td>D-Pad Der</td></tr>
                  <tr><td>Silenciar / Pausa</td><td>M / ESC</td><td>— / Start</td></tr>
                </tbody>
              </table>
            </div>
            <div class="inline-note">
              Mantén pulsado el botón de golpe para cargar un <strong>Power Shot</strong> (más velocidad, ventana PERFECTO más estrecha). Pulsación corta = <strong>Control Shot</strong> (máxima precisión). ¡Cargar antes genera el aro Virtua Tennis!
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

  private bindNav(actions: ScreenActions): void {
    this.root.querySelectorAll('[data-nav]').forEach((el) => {
      el.addEventListener('click', () => {
        const target = (el as HTMLElement).dataset.nav as ScreenId | undefined;
        if (target) actions.navigate(target);
      });
    });
  }
}
