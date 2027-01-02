/**
 * Interfaz del Modo Carrera Retro Slam: hub con paneles rápidos, calendario Race,
 * contactos/felicidad, entrenamientos jugables, equipamiento con desgaste,
 * lifestyle/redes, patrocinios, misiones de entrenadora, entrevistas con timing,
 * dilemas, bebidas energéticas y estadísticas históricas.
 * Todo se maneja con clic/toque (Pointer Events); sin Gamepad.
 */
import { ESTILOS_VIDA, PATROCINIOS } from '../career/retro';
import {
  CATALOGO_EQUIPO,
  DILEMAS_RETRO,
  aplicarDilema,
  aplicarEntrevista,
  cargarCarreraRetro,
  comprarBebida,
  comprarEquipo,
  comprarSiguienteEstiloVida,
  contactoRetro,
  crearCarreraRetro,
  descansarSemana,
  desgasteItem,
  dificultadTorneo,
  entrenamientoRetro,
  equiparItem,
  eventosDisponibles,
  felicidadInicialPartido,
  firmarPatrocinio,
  guardarCarreraRetro,
  inscribirTorneo,
  itemEquipo,
  nivelEstrella,
  patrocinioDisponible,
  posicionRankingRetro,
  registrarPartidoRetro,
  rivalDeRonda,
  statsEfectivos,
  textoRonda,
  usarBebida,
  type CalidadEntrevista,
  type EstadoCarreraRetro,
  type ResultadoPartidoRetro,
  type ResultadoRegistroPartido,
  type TipoEntrenamiento,
  type TorneoActivo,
} from '../career/retro';
import {
  HAIR_PALETTE,
  SHIRT_PALETTE,
  SKIN_PALETTE,
  STAT_LABELS,
  SURFACES,
} from '../core/constants';
import type { AIStyle, StatKey, SurfaceId } from '../types/game';

export interface AccionesCarreraRetro {
  onIniciarPartido: (
    estado: EstadoCarreraRetro,
    activo: TorneoActivo,
    rival: { nombre: string; pais: string; presetId: string },
  ) => void;
  onCerrar: () => void;
  onSonido: (tipo: 'click' | 'hover' | 'confirm' | 'error' | 'win') => void;
  getNombrePorDefecto: () => string;
  getPrefill?: () => {
    nombre: string;
    pais: string;
    estilo: AIStyle;
    superficieFav: SurfaceId;
    shirt: string;
    shorts: string;
    pelo: string;
    piel: string;
  } | null;
}

type VistaRetro =
  | 'crear'
  | 'hub'
  | 'calendario'
  | 'contactos'
  | 'entrenamiento'
  | 'equipo'
  | 'lifestyle'
  | 'patrocinios'
  | 'coach'
  | 'stats'
  | 'minijuego'
  | 'entrevista'
  | 'dilema'
  | 'resumen';

export type SeccionCarreraRetro = Extract<
  VistaRetro,
  'calendario' | 'contactos' | 'entrenamiento' | 'equipo' | 'lifestyle' | 'patrocinios' | 'coach' | 'stats'
>;

type TipoMinijuego = 'contacto' | 'descanso' | 'dianas' | 'voleas' | 'saques' | 'slices' | 'entrevista';

interface MinijuegoActivo {
  tipo: TipoMinijuego;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  raf: number;
  inicio: number;
  ultimo: number;
  marcador: number;
  combo: number;
  comboMax: number;
  intentos: number;
  maxIntentos: number;
  marcadorPos: number;
  direccion: number;
  objetivo: { x: number; y: number; r: number; vida: number; maxVida: number; activa: boolean };
  siguienteObjetivo: number;
  bolaProgreso: number;
  bolaPausa: number;
  bolaLanzada: boolean;
  terminado: boolean;
  mensaje: string;
  calidadEntrevista: CalidadEntrevista | null;
}

const ETIQUETAS_ESTILO: Record<AIStyle, string> = {
  equilibrado: 'Mago del efecto',
  pegador: 'Cañonero',
  defensivo: 'Muro',
  sacador: 'Sacador-Volea',
  jefe: 'Jefe Nº1',
};

function escapar(v: string): string {
  return v
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function barra(valor: number, max: number, color: string, etiqueta: string): string {
  const pct = max > 0 ? Math.max(0, Math.min(100, (valor / max) * 100)) : 0;
  return `
    <div class="retro-barra-fila">
      <span>${escapar(etiqueta)}</span>
      <div class="retro-barra-track"><div class="retro-barra-fill" style="width:${pct}%;background:${color}"></div></div>
      <strong>${Math.round(valor)}</strong>
    </div>`;
}

const ETIQUETAS_ESTADIO: Record<string, string> = {
  dura: 'Pista Dura',
  tierra: 'Tierra Batida',
  hierba: 'Hierba',
};

export class CarreraRetroUI {
  private readonly root: HTMLElement;
  private readonly acciones: AccionesCarreraRetro;
  private activo = false;
  private estado: EstadoCarreraRetro | null = null;
  private vista: VistaRetro = 'hub';
  private mensaje = '';
  private minijuego: MinijuegoActivo | null = null;
  private temporizadorMinijuego: ReturnType<typeof setTimeout> | null = null;
  private resultadoPendiente: ResultadoRegistroPartido | null = null;
  private entrevistaResultado: { mensaje: string; calidad: CalidadEntrevista } | null = null;
  private tipoMinijuegoActual: TipoMinijuego = 'contacto';
  private borrador = {
    nombre: '',
    pais: 'ESP',
    estilo: 'equilibrado' as AIStyle,
    superficieFav: 'dura' as SurfaceId,
    shirt: SHIRT_PALETTE[1] ?? '#38bdf8',
    shorts: '#0f172a',
    pelo: HAIR_PALETTE[1] ?? '#3a2618',
    piel: SKIN_PALETTE[1] ?? '#e0b48d',
  };

  constructor(root: HTMLElement, acciones: AccionesCarreraRetro) {
    this.root = root;
    this.acciones = acciones;
  }

  get estaActivo(): boolean {
    return this.activo;
  }

  getEstado(): EstadoCarreraRetro | null {
    return this.estado;
  }

  mostrar(vistaInicial?: SeccionCarreraRetro): void {
    this.estado = cargarCarreraRetro();
    this.activo = true;
    this.mensaje = '';
    this.detenerMinijuego();
    if (!this.estado) {
      const prefill = this.acciones.getPrefill?.();
      const nombre = prefill?.nombre || this.acciones.getNombrePorDefecto() || 'ALEX VEGA';
      this.borrador = {
        nombre,
        pais: prefill?.pais || 'ESP',
        estilo: prefill?.estilo ?? 'equilibrado',
        superficieFav: prefill?.superficieFav ?? 'dura',
        shirt: prefill?.shirt || this.borrador.shirt,
        shorts: prefill?.shorts || '#0f172a',
        pelo: prefill?.pelo || this.borrador.pelo,
        piel: prefill?.piel || this.borrador.piel,
      };
      this.vista = 'crear';
    } else {
      this.vista = vistaInicial ?? 'hub';
    }
    this.root.classList.add('active');
    this.render();
  }

  ocultar(): void {
    this.detenerMinijuego();
    this.activo = false;
    this.root.classList.remove('active');
    this.root.innerHTML = '';
  }

  cerrar(): void {
    this.detenerMinijuego();
    this.activo = false;
    this.root.classList.remove('active');
    this.root.innerHTML = '';
    this.acciones.onCerrar();
  }

  /** Llamado por main al terminar un partido de torneo Retro. */
  mostrarResultadoPartido(resultado: ResultadoPartidoRetro): void {
    if (!this.estado) this.estado = cargarCarreraRetro();
    if (!this.estado) return;
    const registro = registrarPartidoRetro(this.estado, resultado);
    this.estado = registro.estado;
    this.guardar();
    this.resultadoPendiente = registro;
    this.entrevistaResultado = null;
    this.vista = 'resumen';
    this.activo = true;
    this.root.classList.add('active');
    this.mensaje = '';
    this.render();
  }

  private guardar(): void {
    if (this.estado) guardarCarreraRetro(this.estado);
  }

  private actualizar(nuevo: EstadoCarreraRetro, mensaje?: string): void {
    this.estado = nuevo;
    this.guardar();
    if (mensaje !== undefined) this.mensaje = mensaje;
    if (mensaje) {
      const bueno = !/Faltan|Necesitas|No |Ya |sin |Derrota|desastre/i.test(mensaje);
      this.acciones.onSonido(bueno ? 'confirm' : 'error');
    }
  }

  private irA(vista: VistaRetro): void {
    this.detenerMinijuego();
    this.vista = vista;
    this.acciones.onSonido('click');
    this.render();
  }

  /* ==================== RENDER PRINCIPAL ==================== */

  private render(): void {
    if (!this.activo) return;
    if (this.vista === 'crear' || !this.estado) this.renderCrear();
    else if (this.vista === 'hub') this.renderHub();
    else if (this.vista === 'calendario') this.renderCalendario();
    else if (this.vista === 'contactos') this.renderContactos();
    else if (this.vista === 'entrenamiento') this.renderEntrenamiento();
    else if (this.vista === 'equipo') this.renderEquipo();
    else if (this.vista === 'lifestyle') this.renderLifestyle();
    else if (this.vista === 'patrocinios') this.renderPatrocinios();
    else if (this.vista === 'coach') this.renderCoach();
    else if (this.vista === 'stats') this.renderStats();
    else if (this.vista === 'minijuego') this.renderMinijuego();
    else if (this.vista === 'entrevista') this.renderEntrevista();
    else if (this.vista === 'dilema') this.renderDilema();
    else if (this.vista === 'resumen') this.renderResumen();
  }

  private bind(handler: (accion: string, el: HTMLElement) => void): void {
    this.root.querySelectorAll<HTMLElement>('[data-retro]').forEach((el) => {
      el.addEventListener('click', () => handler(el.dataset.retro ?? '', el));
    });
  }

  private cabecera(titulo: string, subtitulo: string, volver: VistaRetro | null = 'hub'): string {
    return `
      <div class="screen-header">
        <div class="screen-title-group">
          <div class="screen-eyebrow">${escapar(subtitulo)}</div>
          <h2 class="screen-title">${escapar(titulo)}</h2>
        </div>
        ${volver ? `<button type="button" class="btn btn-sm" data-retro="ir:${volver}">Volver</button>` : '<button type="button" class="btn btn-sm" data-retro="cerrar">Salir</button>'}
      </div>`;
  }

  private bindIrYVolver(extra?: (accion: string, el: HTMLElement) => void): void {
    this.bind((accion, el) => {
      if (accion.startsWith('ir:')) {
        this.irA(accion.slice(3) as VistaRetro);
        return;
      }
      if (accion === 'cerrar') {
        this.cerrar();
        return;
      }
      this.acciones.onSonido('click');
      extra?.(accion, el);
    });
  }

  /* ==================== CREAR JUGADOR ==================== */

  private renderCrear(): void {
    const b = this.borrador;
    const estilos: AIStyle[] = ['equilibrado', 'pegador', 'defensivo', 'sacador'];
    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel medium">
          ${this.cabecera('Nueva Carrera · Camino al Nº1', 'Crea tu tenista y empieza en el Circuito Aurora', null)}
          <div class="screen-body">
            <div class="retro-form-grid">
              <div class="field">
                <label>Nombre del tenista</label>
                <input class="input" maxlength="20" data-retro-input="nombre" value="${escapar(b.nombre)}" placeholder="ALEX VEGA" />
              </div>
              <div class="field">
                <label>País (3 letras)</label>
                <input class="input" maxlength="3" data-retro-input="pais" value="${escapar(b.pais)}" />
              </div>
            </div>
            <div class="field">
              <label>Estilo de juego</label>
              <div class="segmented">
                ${estilos.map((e) => `<button type="button" class="seg-btn ${b.estilo === e ? 'active' : ''}" data-retro="estilo" data-valor="${e}">${escapar(ETIQUETAS_ESTILO[e])}</button>`).join('')}
              </div>
            </div>
            <div class="field">
              <label>Superficie favorita</label>
              <div class="segmented">
                ${(['dura', 'tierra', 'hierba'] as SurfaceId[]).map((s) => `<button type="button" class="seg-btn ${b.superficieFav === s ? 'active' : ''}" data-retro="superficie" data-valor="${s}">${SURFACES[s].name}</button>`).join('')}
              </div>
            </div>
            <div class="retro-form-grid">
              <div class="field">
                <label>Camiseta</label>
                <div class="swatch-row">
                  ${SHIRT_PALETTE.map((c) => `<button type="button" class="swatch-btn ${b.shirt === c ? 'active' : ''}" style="background:${c}" data-retro="shirt" data-valor="${c}"></button>`).join('')}
                </div>
              </div>
              <div class="field">
                <label>Pelo</label>
                <div class="swatch-row">
                  ${HAIR_PALETTE.map((c) => `<button type="button" class="swatch-btn ${b.pelo === c ? 'active' : ''}" style="background:${c}" data-retro="pelo" data-valor="${c}"></button>`).join('')}
                </div>
              </div>
              <div class="field">
                <label>Piel</label>
                <div class="swatch-row">
                  ${SKIN_PALETTE.map((c) => `<button type="button" class="swatch-btn ${b.piel === c ? 'active' : ''}" style="background:${c}" data-retro="piel" data-valor="${c}"></button>`).join('')}
                </div>
              </div>
            </div>
            <div class="inline-note">
              Empiezas con 18 años, 700 monedas, 1 bebida energética y una raqueta del club. Juega torneos 250, 500 y Grand Slam, entrena, cuida tu felicidad y haz crecer tu estrella.
            </div>
          </div>
          <div class="screen-footer">
            <button type="button" class="btn" data-retro="cerrar">Volver al menú</button>
            <button type="button" class="btn btn-primary btn-lg" data-retro="crear">Empezar Carrera</button>
          </div>
        </div>
      </div>
    `;
    this.root.querySelectorAll<HTMLInputElement>('[data-retro-input]').forEach((input) => {
      input.addEventListener('input', () => {
        if (input.dataset.retroInput === 'nombre') this.borrador.nombre = input.value;
        if (input.dataset.retroInput === 'pais') this.borrador.pais = input.value.toUpperCase();
      });
    });
    this.bind((accion, el) => {
      if (accion === 'cerrar') {
        this.cerrar();
      } else if (accion === 'estilo') {
        this.borrador.estilo = (el.dataset.valor as AIStyle) ?? 'equilibrado';
        this.render();
      } else if (accion === 'superficie') {
        this.borrador.superficieFav = (el.dataset.valor as SurfaceId) ?? 'dura';
        this.render();
      } else if (accion === 'shirt' || accion === 'pelo' || accion === 'piel') {
        const color = el.dataset.valor ?? '#ffffff';
        if (accion === 'shirt') this.borrador.shirt = color;
        if (accion === 'pelo') this.borrador.pelo = color;
        if (accion === 'piel') this.borrador.piel = color;
        this.render();
      } else if (accion === 'crear') {
        const nombre = this.borrador.nombre.trim();
        const pais = this.borrador.pais.trim().toUpperCase();
        if (nombre.length < 3 || !/^[A-Z]{3}$/.test(pais)) {
          this.mensaje = 'Escribe un nombre (mínimo 3 letras) y un país de 3 letras.';
          this.render();
          return;
        }
        this.estado = crearCarreraRetro({
          nombre,
          pais,
          estilo: this.borrador.estilo,
          superficieFav: this.borrador.superficieFav,
          aspecto: {
            shirt: this.borrador.shirt,
            shorts: this.borrador.shorts,
            pelo: this.borrador.pelo,
            piel: this.borrador.piel,
          },
        });
        this.guardar();
        this.mensaje = '¡Bienvenido al Circuito Aurora! Tu primera parada: Abierto de Barrio.';
        this.acciones.onSonido('win');
        this.vista = 'hub';
        this.render();
      }
    });
  }

  /* ==================== HUB ==================== */

  private renderHub(): void {
    const e = this.estado;
    if (!e) return;
    const estrella = nivelEstrella(e.seguidores);
    const pos = posicionRankingRetro(e);
    const estrellas = '★'.repeat(estrella) + '☆'.repeat(5 - estrella);
    const energiaClase = e.energia < 25 ? 'danger' : e.energia < 55 ? 'gold' : 'ok';
    const activo = e.torneoActivo;
    const rival = activo ? rivalDeRonda(e) : null;
    this.root.innerHTML = `
      <div class="menu-backdrop retro-backdrop">
        <div class="screen-panel retro-hub">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">Circuito Aurora · Temporada ${e.temporada} · Semana ${e.semana}/40 · ${e.edad} años</div>
              <h2 class="screen-title">${escapar(e.nombre)} <span class="retro-star">${estrellas}</span></h2>
            </div>
            <button type="button" class="btn btn-sm" data-retro="cerrar">Menú principal</button>
          </div>
          <div class="screen-body">
            <div class="retro-kpi-grid">
              <div class="retro-kpi"><span>MONEDAS</span><strong class="gold">${e.monedas}</strong></div>
              <div class="retro-kpi"><span>ENERGÍA</span><strong class="${energiaClase}">${e.energia}%</strong></div>
              <div class="retro-kpi"><span>FELICIDAD</span><strong class="cyan">${e.felicidad}%</strong></div>
              <div class="retro-kpi"><span>SEGUIDORES</span><strong class="lime">${e.seguidores}</strong></div>
              <div class="retro-kpi"><span>RANKING</span><strong>#${pos} · ${e.rankingPuntos} pts</strong></div>
              <div class="retro-kpi"><span>BEBIDAS</span><strong>${e.bebidas} 🥤</strong></div>
            </div>
            ${this.mensaje ? `<div class="retro-aviso">${escapar(this.mensaje)}</div>` : ''}
            ${activo ? `
              <div class="retro-active-tournament">
                <div>
                  <div class="retro-eyebrow">TORNEO EN CURSO · ${escapar(activo.categoria)} · ${escapar(ETIQUETAS_ESTADIO[activo.superficie] ?? activo.superficie)}</div>
                  <div class="retro-active-title">${escapar(activo.nombre)}</div>
                  <div class="card-sub">${escapar(textoRonda(activo))} · Rival: <strong>${escapar(rival?.nombre ?? 'Por sortear')}</strong> · Premio: ${activo.premio} monedas · ${activo.puntos} pts</div>
                </div>
                <button type="button" class="btn btn-primary btn-lg" data-retro="jugarTorneo">▶ Jugar ${escapar(textoRonda(activo))}</button>
              </div>
            ` : `<div class="retro-aviso info">Sin torneo activo. Elige uno en <strong>Calendario Race</strong> o recupera energía descansando.</div>`}
            <div class="retro-actions-grid">
              <button type="button" class="retro-action" data-retro="ir:calendario"><b>📅 Calendario Race</b><span>Torneos 250 · 500 · Grand Slam, cuota, premio, rivales y viaje</span></button>
              <button type="button" class="retro-action" data-retro="ir:contactos"><b>💬 Contactos</b><span>Familia, amigos y pareja: +Felicidad por 25% energía</span></button>
              <button type="button" class="retro-action" data-retro="ir:entrenamiento"><b>🎯 Entrenamiento</b><span>Dianas x2, voleas, saques y slices: sube atributos por 40% energía</span></button>
              <button type="button" class="retro-action" data-retro="ir:equipo"><b>🎾 Equipamiento</b><span>Raquetas, zapatillas y ropa con bonus y desgaste</span></button>
              <button type="button" class="retro-action" data-retro="ir:lifestyle"><b>🌆 Lifestyle y Redes</b><span>Compras por niveles que multiplican seguidores + panel social</span></button>
              <button type="button" class="retro-action" data-retro="ir:patrocinios"><b>🤝 Patrocinios</b><span>Ofertas con pago inicial, bono por victoria y duración</span></button>
              <button type="button" class="retro-action" data-retro="ir:coach"><b>🧢 Entrenadora</b><span>Misiones en partido: topspins, globos y salvar punto de partido</span></button>
              <button type="button" class="retro-action" data-retro="ir:stats"><b>📊 Estadísticas</b><span>Temporada, carrera total, títulos por superficie e historial</span></button>
            </div>
            <div class="retro-quick-row">
              <button type="button" class="btn btn-cyan" data-retro="usarBebida" ${e.bebidas > 0 && e.energia < 100 ? '' : 'disabled'}>Usar bebida (+40 energía)</button>
              <button type="button" class="btn" data-retro="comprarBebida">Comprar bebida (120 monedas)</button>
              <button type="button" class="btn btn-gold" data-retro="ir:calendario" ${activo ? 'disabled' : ''}>Descansar semana</button>
              <span class="card-sub">Confianza inicial de partido: <strong>${felicidadInicialPartido(e)}</strong> · Partidos cortos y modo difícil se configuran en Ajustes.</span>
            </div>
          </div>
        </div>
      </div>
    `;
    this.bindIrYVolver((accion) => {
      if (accion === 'jugarTorneo') {
        if (!this.estado?.torneoActivo) return;
        const activoActual = this.estado.torneoActivo;
        const rivalActual = rivalDeRonda(this.estado);
        this.detenerMinijuego();
        this.acciones.onIniciarPartido(this.estado, activoActual, rivalActual);
      } else if (accion === 'usarBebida') {
        if (!this.estado) return;
        const res = usarBebida(this.estado);
        this.actualizar(res.estado, res.mensaje);
        this.render();
      } else if (accion === 'comprarBebida') {
        if (!this.estado) return;
        const res = comprarBebida(this.estado);
        this.actualizar(res.estado, res.mensaje);
        this.render();
      }
    });
  }

  /* ==================== CALENDARIO / RACE ==================== */

  private renderCalendario(): void {
    const e = this.estado;
    if (!e) return;
    const eventos = eventosDisponibles(e);
    const activo = e.torneoActivo;
    const tarjetas = activo
      ? `<div class="retro-active-tournament">
          <div>
            <div class="retro-eyebrow">TORNEO EN CURSO</div>
            <div class="retro-active-title">${escapar(activo.nombre)}</div>
            <div class="card-sub">${escapar(textoRonda(activo))} · ${escapar(ETIQUETAS_ESTADIO[activo.superficie] ?? activo.superficie)} · Rival: ${escapar(rivalDeRonda(e).nombre)}</div>
          </div>
          <button type="button" class="btn btn-primary btn-lg" data-retro="jugarTorneo">▶ Jugar ronda</button>
        </div>`
      : eventos.length === 0
        ? `<div class="retro-aviso info">No quedan torneos esta temporada. Descansa para cerrar el año y empezar la siguiente.</div>`
        : `<div class="retro-tour-grid">${eventos
            .map((t) => {
              const dif = dificultadTorneo(e, t.categoria);
              const puede = e.monedas >= t.cuota && e.energia >= t.energiaViaje;
              return `
                <div class="retro-tour-card">
                  <div class="retro-tour-top"><span class="chip ${t.categoria === 'Grand Slam' ? 'gold' : t.categoria === '500' ? 'cyan' : 'lime'}">${t.categoria}</span><span class="chip">Semana ${t.semana}</span></div>
                  <div class="retro-tour-name">${escapar(t.nombre)}</div>
                  <div class="card-sub">${escapar(t.ciudad)} · ${escapar(ETIQUETAS_ESTADIO[t.superficie] ?? t.superficie)} · ${t.rondas} rondas · ${t.rivales} rivales</div>
                  <div class="retro-tour-data">
                    <span>Inscripción <strong>${t.cuota}</strong></span>
                    <span>Premio <strong class="gold">${t.premio}</strong></span>
                    <span>Puntos <strong class="cyan">${t.puntos}</strong></span>
                    <span>Viaje <strong class="${e.energia >= t.energiaViaje ? 'lime' : 'danger'}">-${t.energiaViaje}%</strong></span>
                  </div>
                  <div class="card-sub">Dificultad: <strong>${dif}</strong> · Cuota y viaje se pagan al inscribirse.</div>
                  <button type="button" class="btn btn-primary" data-retro="inscribir:${t.id}" ${puede ? '' : 'disabled'}>${puede ? 'Inscribirse y viajar' : 'Sin monedas o energía'}</button>
                </div>`;
            })
            .join('')}</div>`;
    this.root.innerHTML = `
      <div class="menu-backdrop retro-backdrop">
        <div class="screen-panel retro-hub">
          ${this.cabecera('Calendario Race · Camino al Nº1', `Temporada ${e.temporada} · Semana ${e.semana}/40 · Ranking #${posicionRankingRetro(e)} (${e.rankingPuntos} pts)`)}
          <div class="screen-body">
            <div class="retro-kpi-grid">
              <div class="retro-kpi"><span>MONEDAS</span><strong class="gold">${e.monedas}</strong></div>
              <div class="retro-kpi"><span>ENERGÍA</span><strong class="${e.energia < 55 ? 'gold' : 'ok'}">${e.energia}%</strong></div>
              <div class="retro-kpi"><span>FELICIDAD</span><strong class="cyan">${e.felicidad}%</strong></div>
              <div class="retro-kpi"><span>BEBIDAS</span><strong>${e.bebidas}</strong></div>
            </div>
            ${this.mensaje ? `<div class="retro-aviso">${escapar(this.mensaje)}</div>` : ''}
            ${tarjetas}
            ${activo ? '' : `
              <div class="retro-rest-card">
                <div>
                  <div class="retro-active-title">Descansar esta semana</div>
                  <div class="card-sub">Recupera energía (+35% o +48% si clavas el minijuego de la bebida energética), sube felicidad y avanza la semana. Si clavas el minijuego ganas 1 bebida y 25 monedas.</div>
                </div>
                <button type="button" class="btn btn-gold btn-lg" data-retro="descansar">😴 Descansar · Minijuego bebida</button>
              </div>`}
          </div>
        </div>
      </div>
    `;
    this.bindIrYVolver((accion) => {
      if (accion.startsWith('inscribir:')) {
        if (!this.estado) return;
        const id = accion.slice('inscribir:'.length);
        const res = inscribirTorneo(this.estado, id);
        this.actualizar(res.estado, res.mensaje);
        this.render();
      } else if (accion === 'jugarTorneo') {
        if (!this.estado?.torneoActivo) return;
        const activoActual = this.estado.torneoActivo;
        const rivalActual = rivalDeRonda(this.estado);
        this.acciones.onIniciarPartido(this.estado, activoActual, rivalActual);
      } else if (accion === 'descansar') {
        if (!this.estado) return;
        this.iniciarMinijuego('descanso');
      }
    });
  }

  /* ==================== CONTACTOS ==================== */

  private renderContactos(): void {
    const e = this.estado;
    if (!e) return;
    const contactos = [
      { id: 'familia', nombre: 'Familia', icono: '🏠', texto: 'Comida en casa y una charla tranquila. Sube mucho la felicidad.' },
      { id: 'amigos', nombre: 'Amigos', icono: '🎮', texto: 'Tarde de juegos y risas. Buen equilibrio entre felicidad y energía.' },
      { id: 'pareja', nombre: 'Pareja', icono: '💞', texto: 'Escapada romántica: felicidad al máximo y algún seguidor extra.' },
    ];
    this.root.innerHTML = `
      <div class="menu-backdrop retro-backdrop">
        <div class="screen-panel retro-hub">
          ${this.cabecera('Contactos y Felicidad', `Felicidad ${e.felicidad}% · Energía ${e.energia}% · Cada plan cuesta 25% de energía`)}
          <div class="screen-body">
            ${this.mensaje ? `<div class="retro-aviso">${escapar(this.mensaje)}</div>` : ''}
            <div class="retro-tour-grid">
              ${contactos.map((c) => `
                <div class="retro-tour-card">
                  <div class="retro-tour-name">${c.icono} ${c.nombre}</div>
                  <div class="card-sub">${c.texto}</div>
                  <div class="retro-tour-data"><span>Coste <strong class="gold">-25% energía</strong></span><span>Recompensa <strong class="cyan">+Felicidad</strong></span></div>
                  <button type="button" class="btn btn-primary" data-retro="contacto:${c.id}" ${e.energia >= 25 ? '' : 'disabled'}>${e.energia >= 25 ? 'Pasar tiempo juntos' : 'Sin energía (25%)'}</button>
                </div>`).join('')}
            </div>
            <div class="inline-note">La felicidad mejora tu confianza inicial en cada partido (hasta 45) y multiplica ligeramente los seguidores que ganas. Acertar el minijuego puede darte una bebida energética.</div>
          </div>
        </div>
      </div>
    `;
    this.bindIrYVolver((accion) => {
      if (accion.startsWith('contacto:')) {
        if (!this.estado) return;
        this.iniciarMinijuego('contacto');
      }
    });
  }

  /* ==================== ENTRENAMIENTO ==================== */

  private renderEntrenamiento(): void {
    const e = this.estado;
    if (!e) return;
    const juegos: Array<{ tipo: TipoEntrenamiento; nombre: string; icono: string; stat: StatKey; texto: string }> = [
      { tipo: 'dianas', nombre: 'Dianas con combo x2', icono: '🎯', stat: 'pre', texto: 'Toca las dianas rápido; los aciertos seguidos valen x2.' },
      { tipo: 'voleas', nombre: 'Voleas en la red', icono: '🏐', stat: 'vel', texto: 'Golpea cuando la bola cruce la zona verde junto a la red.' },
      { tipo: 'saques', nombre: 'Saques de precisión', icono: '🎾', stat: 'saq', texto: 'Detén la aguja en el centro para clavar el saque.' },
      { tipo: 'slices', nombre: 'Slices con efecto', icono: '🌀', stat: 'pot', texto: 'Ajusta la aguja al centro para castigar el cortado.' },
    ];
    const stats = statsEfectivos(e);
    this.root.innerHTML = `
      <div class="menu-backdrop retro-backdrop">
        <div class="screen-panel retro-hub">
          ${this.cabecera('Entrenamiento', `Cada sesión cuesta 40% de energía · Energía actual ${e.energia}%`)}
          <div class="screen-body">
            ${this.mensaje ? `<div class="retro-aviso">${escapar(this.mensaje)}</div>` : ''}
            <div class="retro-stats-inline">
              ${(Object.keys(STAT_LABELS) as StatKey[]).map((k) => `<span><strong>${STAT_LABELS[k]}</strong> ${stats[k].toFixed(2)}</span>`).join('')}
            </div>
            <div class="retro-tour-grid">
              ${juegos.map((j) => `
                <div class="retro-tour-card">
                  <div class="retro-tour-top"><span class="chip cyan">+${STAT_LABELS[j.stat]}</span><span class="chip">40% energía</span></div>
                  <div class="retro-tour-name">${j.icono} ${j.nombre}</div>
                  <div class="card-sub">${j.texto}</div>
                  <div class="retro-tour-data"><span>Mejora <strong class="lime">${STAT_LABELS[j.stat]}</strong></span><span>Gana <strong class="cyan">XP y seguidores</strong></span></div>
                  <button type="button" class="btn btn-primary" data-retro="entrenar:${j.tipo}" ${e.energia >= 40 ? '' : 'disabled'}>${e.energia >= 40 ? 'Entrenar ahora' : 'Sin energía (40%)'}</button>
                </div>`).join('')}
            </div>
            <div class="inline-note">Los atributos suben de forma permanente (hasta 1.50). Con 4 o más aciertos seguidos recibes bonus de combo x2 y más XP.</div>
          </div>
        </div>
      </div>
    `;
    this.bindIrYVolver((accion) => {
      if (accion.startsWith('entrenar:')) {
        const tipo = accion.slice('entrenar:'.length) as TipoEntrenamiento;
        this.iniciarMinijuego(tipo);
      }
    });
  }

  /* ==================== EQUIPAMIENTO ==================== */

  private renderEquipo(): void {
    const e = this.estado;
    if (!e) return;
    const stats = statsEfectivos(e);
    const base = e.stats;
    const grupos = [
      { tipo: 'raqueta' as const, titulo: 'Raquetas' },
      { tipo: 'zapatillas' as const, titulo: 'Zapatillas' },
      { tipo: 'ropa' as const, titulo: 'Ropa' },
    ];
    this.root.innerHTML = `
      <div class="menu-backdrop retro-backdrop">
        <div class="screen-panel retro-hub">
          ${this.cabecera('Equipamiento con desgaste', `Monedas ${e.monedas} · El equipo pierde 1 punto de desgaste por partido`)}
          <div class="screen-body">
            ${this.mensaje ? `<div class="retro-aviso">${escapar(this.mensaje)}</div>` : ''}
            <div class="retro-two-col">
              <div class="card">
                <div class="card-title">Atributos efectivos</div>
                ${(Object.keys(STAT_LABELS) as StatKey[]).map((k) => barra(stats[k] * 100, 150, 'var(--ui-accent, #22d3ee)', `${STAT_LABELS[k]} (base ${base[k].toFixed(2)})`)).join('')}
                <div class="card-sub">Los bonus solo se aplican si el artículo aún tiene desgaste &gt; 0.</div>
              </div>
              <div class="card">
                <div class="card-title">Estado del equipo equipado</div>
                ${(['raqueta', 'zapatillas', 'ropa'] as const).map((tipo) => {
                  const item = itemEquipo(e.equipo[tipo]);
                  const d = desgasteItem(e, tipo);
                  return `<div class="retro-wear-row"><div><strong>${escapar(item?.nombre ?? '—')}</strong><div class="card-sub">${escapar(item?.descripcion ?? '')}</div></div><div class="retro-wear-bar"><div class="retro-barra-track"><div class="retro-barra-fill" style="width:${d.max > 0 ? (d.actual / d.max) * 100 : 0}%;background:${d.actual <= 0 ? 'var(--danger)' : d.actual <= 4 ? 'var(--gold)' : 'var(--ok)'}"></div></div><strong>${d.actual}/${d.max} partidos</strong></div></div>`;
                }).join('')}
              </div>
            </div>
            ${grupos.map((g) => `
              <div class="card">
                <div class="card-title">${g.titulo}</div>
                <div class="retro-shop-grid">
                  ${CATALOGO_EQUIPO.filter((i) => i.tipo === g.tipo).map((i) => {
                    const tiene = e.equipoPropio.includes(i.id);
                    const equipado = e.equipo[g.tipo] === i.id;
                    const restante = e.desgasteEquipo[i.id] ?? i.desgasteMax;
                    return `<div class="retro-shop-item ${equipado ? 'equipped' : ''}">
                      <div><strong>${escapar(i.nombre)}</strong><div class="card-sub">${escapar(i.descripcion)}</div></div>
                      <div class="retro-tour-data"><span>Precio <strong class="gold">${i.precio}</strong></span><span>Desgaste <strong>${tiene ? `${restante}/${i.desgasteMax}` : `${i.desgasteMax}`}</strong></span></div>
                      ${equipado ? '<span class="chip ok">EQUIPADO</span>' : tiene ? `<button type="button" class="btn btn-sm btn-cyan" data-retro="equipar:${i.id}">Equipar</button>` : `<button type="button" class="btn btn-sm btn-primary" data-retro="comprarEquipo:${i.id}" ${e.monedas >= i.precio ? '' : 'disabled'}>Comprar (${i.precio})</button>`}
                    </div>`;
                  }).join('')}
                </div>
              </div>`).join('')}
          </div>
        </div>
      </div>
    `;
    this.bindIrYVolver((accion) => {
      if (!this.estado) return;
      if (accion.startsWith('equipar:')) {
        const res = equiparItem(this.estado, accion.slice(8));
        this.actualizar(res.estado, res.mensaje);
        this.render();
      } else if (accion.startsWith('comprarEquipo:')) {
        const res = comprarEquipo(this.estado, accion.slice(14));
        this.actualizar(res.estado, res.mensaje);
        this.render();
      }
    });
  }

  /* ==================== LIFESTYLE Y REDES ==================== */

  private renderLifestyle(): void {
    const e = this.estado;
    if (!e) return;
    const actual = ESTILOS_VIDA[e.estiloVida] ?? ESTILOS_VIDA[0]!;
    const siguiente = ESTILOS_VIDA[e.estiloVida + 1];
    this.root.innerHTML = `
      <div class="menu-backdrop retro-backdrop">
        <div class="screen-panel retro-hub">
          ${this.cabecera('Lifestyle y Redes Sociales', `Estilo de vida actual: ${actual.nombre} · x${actual.multiplicador} seguidores`)}
          <div class="screen-body">
            ${this.mensaje ? `<div class="retro-aviso">${escapar(this.mensaje)}</div>` : ''}
            <div class="retro-two-col">
              <div class="card">
                <div class="card-title">Panel de redes sociales</div>
                ${barra(e.seguidores, Math.max(15000, e.seguidores), 'var(--ui-accent, #22d3ee)', 'Seguidores totales')}
                <div class="retro-kpi-grid">
                  <div class="retro-kpi"><span>NIVEL ESTRELLA</span><strong class="gold">${'★'.repeat(nivelEstrella(e.seguidores))}</strong></div>
                  <div class="retro-kpi"><span>PUBLICACIONES</span><strong>${e.redes.posts}</strong></div>
                  <div class="retro-kpi"><span>SEGUIDORES GANADOS</span><strong class="lime">${e.redes.seguidoresGanados}</strong></div>
                  <div class="retro-kpi"><span>MULTIPLICADOR VIDA</span><strong class="cyan">x${actual.multiplicador}</strong></div>
                </div>
                <div class="card-sub">Las entrevistas post-partido y los contactos alimentan tus redes. Subir de nivel de vida multiplica todos los seguidores que ganas.</div>
              </div>
              <div class="card">
                <div class="card-title">Siguiente mejora de estilo de vida</div>
                ${siguiente ? `
                  <div class="retro-active-title">${siguiente.nombre}</div>
                  <div class="card-sub">${siguiente.descripcion}</div>
                  <div class="retro-tour-data"><span>Coste <strong class="gold">${siguiente.coste} monedas</strong></span><span>Ahora tienes <strong>${e.monedas}</strong></span></div>
                  <button type="button" class="btn btn-primary btn-lg" data-retro="comprarLifestyle" ${e.monedas >= siguiente.coste ? '' : 'disabled'}>Comprar mejora</button>
                ` : '<div class="retro-aviso info">Ya disfrutas de la Villa del Circuito: multiplicador máximo x3.</div>'}
              </div>
            </div>
            <div class="retro-tour-grid">
              ${ESTILOS_VIDA.map((n) => `<div class="retro-tour-card ${n.nivel === e.estiloVida ? 'equipped' : ''}"><div class="retro-tour-top"><span class="chip ${n.nivel <= e.estiloVida ? 'ok' : ''}">Nivel ${n.nivel}</span><span class="chip cyan">x${n.multiplicador}</span></div><div class="retro-tour-name">${n.nombre}</div><div class="card-sub">${n.descripcion}</div><div class="retro-tour-data"><span>Coste <strong class="gold">${n.coste}</strong></span></div></div>`).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
    this.bindIrYVolver((accion) => {
      if (accion === 'comprarLifestyle' && this.estado) {
        const res = comprarSiguienteEstiloVida(this.estado);
        this.actualizar(res.estado, res.mensaje);
        this.render();
      }
    });
  }

  /* ==================== PATROCINIOS ==================== */

  private renderPatrocinios(): void {
    const e = this.estado;
    if (!e) return;
    const activoDef = PATROCINIOS.find((p) => p.id === e.patrocinadorActivo) ?? null;
    this.root.innerHTML = `
      <div class="menu-backdrop retro-backdrop">
        <div class="screen-panel retro-hub">
          ${this.cabecera('Patrocinios', `Rondas ganadas: ${e.totales.rondasGanadas} · Seguidores: ${e.seguidores}`)}
          <div class="screen-body">
            ${this.mensaje ? `<div class="retro-aviso">${escapar(this.mensaje)}</div>` : ''}
            ${activoDef ? `<div class="retro-aviso info"><strong>Patrocinador activo: ${escapar(activoDef.marca)}</strong> · Bono por evento ganado: ${activoDef.bonoVictoria} monedas · Eventos restantes: ${e.patrocinios[activoDef.id]?.restantes ?? 0}</div>` : '<div class="retro-aviso info">No tienes patrocinador activo. Las ofertas se desbloquean al ganar rondas y seguidores.</div>'}
            <div class="retro-tour-grid">
              ${PATROCINIOS.map((p) => {
                const disponible = patrocinioDisponible(e, p);
                const estadoP = e.patrocinios[p.id];
                const activoEste = e.patrocinadorActivo === p.id;
                return `<div class="retro-tour-card ${activoEste ? 'equipped' : ''}">
                  <div class="retro-tour-top"><span class="chip ${disponible ? 'lime' : 'gold'}">${activoEste ? 'ACTIVO' : disponible ? 'DISPONIBLE' : 'BLOQUEADO'}</span><span class="chip">${p.duracionEventos} eventos</span></div>
                  <div class="retro-tour-name">${escapar(p.marca)}</div>
                  <div class="card-sub">${escapar(p.descripcion)}</div>
                  <div class="retro-tour-data">
                    <span>Pago inicial <strong class="gold">${p.pagoInicial}</strong></span>
                    <span>Bono/victoria <strong class="lime">${p.bonoVictoria}</strong></span>
                    <span>Requisito <strong>${p.requisitoRondas} rondas · ${p.requisitoSeguidores} seg.</strong></span>
                  </div>
                  ${activoEste ? `<div class="card-sub">Contrato activo: quedan ${estadoP?.restantes ?? 0} eventos.</div>` : `<button type="button" class="btn btn-primary" data-retro="firmar:${p.id}" ${disponible && !e.patrocinadorActivo ? '' : 'disabled'}>${e.patrocinadorActivo ? 'Ya tienes patrocinador' : disponible ? 'Firmar contrato' : 'Sigue ganando rondas'}</button>`}
                </div>`;
              }).join('')}
            </div>
            <div class="inline-note">El pago inicial se cobra al firmar. Cada evento que ganes mientras el contrato siga activo suma su bono; al agotar su duración queda libre para volver a firmarlo.</div>
          </div>
        </div>
      </div>
    `;
    this.bindIrYVolver((accion) => {
      if (accion.startsWith('firmar:') && this.estado) {
        const res = firmarPatrocinio(this.estado, accion.slice(7));
        this.actualizar(res.estado, res.mensaje);
        this.render();
      }
    });
  }

  /* ==================== COACH QUESTS ==================== */

  private renderCoach(): void {
    const e = this.estado;
    if (!e) return;
    const coach = e.coach;
    this.root.innerHTML = `
      <div class="menu-backdrop retro-backdrop">
        <div class="screen-panel retro-hub">
          ${this.cabecera('Entrenadora · Misiones', `Cada misión completada da +60 XP, +40 monedas y +1 bebida`)}
          <div class="screen-body">
            ${this.mensaje ? `<div class="retro-aviso">${escapar(this.mensaje)}</div>` : ''}
            <div class="card">
              <div class="card-title">${escapar(coach.nombre)}</div>
              <div class="card-sub" style="font-size:1rem;">${escapar(coach.lema)}</div>
              <div class="retro-missions">
                ${coach.misiones.map((m) => `
                  <div class="retro-mission ${m.completada ? 'done' : ''}">
                    <div><strong>${m.completada ? '✅' : '▫'} ${escapar(m.texto)}</strong><div class="card-sub">Progreso: ${m.progreso}/${m.objetivo}</div></div>
                    <div style="min-width:160px;flex:1;">${barra(m.progreso, m.objetivo, m.completada ? 'var(--ok)' : 'var(--ui-accent, #22d3ee)', m.completada ? 'Completada' : 'En curso')}</div>
                  </div>`).join('')}
              </div>
              <div class="inline-note">Las misiones avanzan jugando partidos de torneo: los topspins y globos se cuentan al golpear y salvar un punto de partido se registra cuando levantas una bola de partido en contra.</div>
            </div>
          </div>
        </div>
      </div>
    `;
    this.bindIrYVolver();
  }

  /* ==================== ESTADÍSTICAS ==================== */

  private renderStats(): void {
    const e = this.estado;
    if (!e) return;
    const t = e.temporadaActual;
    const tot = e.totales;
    const fila = (nombre: string, temporada: number | string, carrera: number | string): string =>
      `<tr><td>${escapar(nombre)}</td><td><strong>${temporada}</strong></td><td><strong>${carrera}</strong></td></tr>`;
    this.root.innerHTML = `
      <div class="menu-backdrop retro-backdrop">
        <div class="screen-panel retro-hub">
          ${this.cabecera('Estadísticas Históricas', `Temporada ${e.temporada} · ${e.edad} años · Ranking #${posicionRankingRetro(e)}`)}
          <div class="screen-body">
            <div class="retro-two-col">
              <div class="card">
                <div class="card-title">Temporada actual vs Carrera total</div>
                <div class="data-table-wrap"><table class="data-table">
                  <thead><tr><th>Métrica</th><th>Temporada</th><th>Carrera</th></tr></thead>
                  <tbody>
                    ${fila('Torneos jugados', t.torneosJugados, tot.torneosJugados)}
                    ${fila('Torneos ganados', t.titulos, tot.torneosGanados)}
                    ${fila('Finales disputadas', t.finales, tot.finales)}
                    ${fila('Partidos ganados', t.victorias, tot.victorias)}
                    ${fila('Partidos perdidos', t.derrotas, tot.derrotas)}
                    ${fila('Puntos de ranking', t.puntos, e.rankingPuntos)}
                    ${fila('Títulos en Dura', t.titulosPorSuperficie.dura, tot.titulosPorSuperficie.dura)}
                    ${fila('Títulos en Tierra', t.titulosPorSuperficie.tierra, tot.titulosPorSuperficie.tierra)}
                    ${fila('Títulos en Hierba', t.titulosPorSuperficie.hierba, tot.titulosPorSuperficie.hierba)}
                    ${fila('Rondas ganadas', '—', tot.rondasGanadas)}
                    ${fila('Dinero ganado', '—', `${tot.dineroGanado} monedas`)}
                    ${fila('Seguidores máximos', e.seguidores, tot.seguidoresMax)}
                  </tbody>
                </table></div>
              </div>
              <div class="card">
                <div class="card-title">Historial de temporadas</div>
                ${e.historialTemporadas.length === 0 ? '<div class="card-sub">Aún no has cerrado ninguna temporada. Completa la semana 40 para archivar tu primera temporada.</div>' : `
                  <div class="data-table-wrap"><table class="data-table">
                    <thead><tr><th>Año</th><th>Edad</th><th>Títulos</th><th>Finales</th><th>V-D</th><th>Puntos</th></tr></thead>
                    <tbody>${e.historialTemporadas.slice().reverse().map((h) => `<tr><td>${h.temporada}</td><td>${h.edad}</td><td><strong>${h.titulos}</strong></td><td>${h.finales}</td><td>${h.victorias}-${h.derrotas}</td><td>${h.puntos}</td></tr>`).join('')}</tbody>
                  </table></div>`}
                <div class="card-sub">Temporadas completadas: ${tot.temporadasJugadas} · Títulos totales: ${tot.torneosGanados} · Reparto: ${tot.titulosPorSuperficie.dura} dura / ${tot.titulosPorSuperficie.tierra} tierra / ${tot.titulosPorSuperficie.hierba} hierba.</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
    this.bindIrYVolver();
  }

  /* ==================== MINIJUEGOS JUGABLES ==================== */

  private iniciarMinijuego(tipo: MinijuegoActivo['tipo']): void {
    if (!this.estado) return;
    this.detenerMinijuego();
    this.tipoMinijuegoActual = tipo;
    this.vista = 'minijuego';
    this.acciones.onSonido('confirm');
    this.render();
    const canvas = this.root.querySelector<HTMLCanvasElement>('[data-retro-canvas]');
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) {
      this.vista = 'hub';
      this.render();
      return;
    }
    const activo: MinijuegoActivo = {
      tipo,
      canvas,
      ctx,
      raf: 0,
      inicio: performance.now(),
      ultimo: performance.now(),
      marcador: 0,
      combo: 0,
      comboMax: 0,
      intentos: 0,
      maxIntentos: tipo === 'voleas' ? 8 : tipo === 'dianas' ? 1 : 6,
      marcadorPos: 0,
      direccion: 1,
      objetivo: { x: 0, y: 0, r: 26, vida: 0, maxVida: 1.5, activa: false },
      siguienteObjetivo: 0,
      bolaProgreso: 0,
      bolaPausa: 0.3,
      bolaLanzada: false,
      terminado: false,
      mensaje: '',
      calidadEntrevista: null,
    };
    this.minijuego = activo;
    canvas.addEventListener('pointerdown', this.alPunteroMinijuego);
    this.rafMinijuego(performance.now());
  }

  private readonly alPunteroMinijuego = (ev: PointerEvent): void => {
    ev.preventDefault();
    const m = this.minijuego;
    if (!m || m.terminado) return;
    const rect = m.canvas.getBoundingClientRect();
    const nx = rect.width > 0 ? (ev.clientX - rect.left) / rect.width : 0.5;
    const ny = rect.height > 0 ? (ev.clientY - rect.top) / rect.height : 0.5;
    if (m.tipo === 'dianas') {
      const dx = nx - m.objetivo.x;
      const dy = ny - m.objetivo.y;
      const rx = m.objetivo.r / 640;
      if (m.objetivo.activa && Math.hypot(dx, dy) <= rx * 1.35) {
        m.combo += 1;
        m.comboMax = Math.max(m.comboMax, m.combo);
        m.marcador += 10 * (m.combo >= 2 ? 2 : 1);
        m.objetivo.activa = false;
        m.siguienteObjetivo = 0.25;
        this.acciones.onSonido('confirm');
      } else {
        m.combo = 0;
        this.acciones.onSonido('error');
      }
      return;
    }
    if (m.tipo === 'voleas') {
      if (!m.bolaLanzada || m.bolaPausa > 0) return;
      const p = m.bolaProgreso;
      let puntos = 0;
      if (p >= 0.7 && p <= 0.87) puntos = 10;
      else if ((p >= 0.55 && p < 0.7) || (p > 0.87 && p <= 0.97)) puntos = 5;
      if (puntos > 0) {
        m.combo += 1;
        m.comboMax = Math.max(m.comboMax, m.combo);
        m.marcador += puntos * (m.combo >= 2 ? 2 : 1);
        this.acciones.onSonido('confirm');
      } else {
        m.combo = 0;
        this.acciones.onSonido('error');
      }
      m.intentos += 1;
      m.bolaLanzada = false;
      m.bolaPausa = 0.45;
      if (m.intentos >= m.maxIntentos) this.finalizarMinijuego();
      return;
    }
    // Juegos de aguja: contacto, descanso, saques, slices y entrevista.
    const pos = m.marcadorPos;
    if (m.tipo === 'entrevista') {
      let calidad: CalidadEntrevista = 'rojo';
      const d = Math.abs(pos - 0.5);
      if (d <= 0.08) calidad = 'amarillo';
      else if (d <= 0.17) calidad = 'verde';
      else if (d <= 0.3) calidad = 'blanco';
      m.calidadEntrevista = calidad;
      m.marcador = Math.round((1 - d * 2) * 100);
      this.finalizarMinijuego();
      return;
    }
    const d = Math.abs(pos - 0.5);
    const esSimple = m.tipo === 'contacto' || m.tipo === 'descanso';
    if (esSimple) {
      const exito = d <= 0.15;
      m.marcador = exito ? 10 : 3;
      m.combo = exito ? 1 : 0;
      m.comboMax = exito ? 1 : 0;
      m.mensaje = exito ? '¡Momento perfecto!' : 'Casi…';
      this.finalizarMinijuego();
      return;
    }
    // saques / slices: 6 intentos.
    const puntos = d <= 0.09 ? 10 : d <= 0.18 ? 6 : d <= 0.28 ? 3 : 0;
    if (puntos > 0) {
      m.combo += 1;
      m.comboMax = Math.max(m.comboMax, m.combo);
      m.marcador += puntos * (m.combo >= 2 ? 2 : 1);
      this.acciones.onSonido('confirm');
    } else {
      m.combo = 0;
      this.acciones.onSonido('error');
    }
    m.intentos += 1;
    if (m.intentos >= m.maxIntentos) this.finalizarMinijuego();
    else {
      m.marcadorPos = 0;
      m.direccion = 1;
    }
  };

  private readonly rafMinijuego = (ts: number): void => {
    const m = this.minijuego;
    if (!m) return;
    const dt = Math.min(0.05, Math.max(0.001, (ts - m.ultimo) / 1000));
    m.ultimo = ts;
    this.actualizarMinijuego(m, dt, ts);
    if (this.minijuego === m) m.raf = requestAnimationFrame(this.rafMinijuego);
  };

  private actualizarMinijuego(m: MinijuegoActivo, dt: number, ts: number): void {
    const ctx = m.ctx;
    const W = 640;
    const H = 360;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#04101f';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (m.tipo === 'dianas') {
      const restante = Math.max(0, 12 - (ts - m.inicio) / 1000);
      if (restante <= 0) {
        this.finalizarMinijuego();
        return;
      }
      m.siguienteObjetivo -= dt;
      if (!m.objetivo.activa && m.siguienteObjetivo <= 0) {
        m.objetivo = {
          x: 0.14 + Math.random() * 0.72,
          y: 0.2 + Math.random() * 0.58,
          r: 24 + Math.random() * 10,
          vida: 1.45,
          maxVida: 1.45,
          activa: true,
        };
      }
      if (m.objetivo.activa) {
        m.objetivo.vida -= dt;
        if (m.objetivo.vida <= 0) {
          m.objetivo.activa = false;
          m.combo = 0;
          m.siguienteObjetivo = 0.2;
        }
      }
      ctx.fillStyle = '#0a2542';
      ctx.fillRect(30, 58, W - 60, H - 92);
      // Pista decorativa.
      ctx.strokeStyle = '#1b4d80';
      ctx.lineWidth = 2;
      ctx.strokeRect(70, 86, W - 140, H - 150);
      ctx.beginPath();
      ctx.moveTo(W / 2, 86);
      ctx.lineTo(W / 2, H - 64);
      ctx.moveTo(70, (86 + H - 64) / 2);
      ctx.lineTo(W - 70, (86 + H - 64) / 2);
      ctx.stroke();
      if (m.objetivo.activa) {
        const ox = m.objetivo.x * W;
        const oy = m.objetivo.y * H;
        const p = Math.max(0, m.objetivo.vida / m.objetivo.maxVida);
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.arc(ox, oy, m.objetivo.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0b1324';
        ctx.beginPath();
        ctx.arc(ox, oy, m.objetivo.r * 0.68, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.arc(ox, oy, m.objetivo.r * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ox, oy, m.objetivo.r + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
        ctx.stroke();
      }
      this.textoMinijuego(ctx, 'DIANAS · COMBO x2', `Puntos: ${m.marcador}   Combo x${Math.max(1, m.combo)}   Tiempo: ${restante.toFixed(1)}s`, W);
      return;
    }

    if (m.tipo === 'voleas') {
      if (m.bolaPausa > 0 && !m.bolaLanzada) {
        m.bolaPausa -= dt;
        if (m.bolaPausa <= 0) {
          m.bolaProgreso = 0;
          m.bolaLanzada = true;
        }
      }
      if (m.bolaLanzada) {
        m.bolaProgreso += dt / 1.35;
        if (m.bolaProgreso >= 1) {
          m.bolaLanzada = false;
          m.bolaPausa = 0.45;
          m.intentos += 1;
          m.combo = 0;
          if (m.intentos >= m.maxIntentos) {
            this.finalizarMinijuego();
            return;
          }
        }
      }
      // Pista simplificada: red en el centro; zona verde de golpeo.
      ctx.fillStyle = '#124a35';
      ctx.fillRect(40, 80, W - 80, H - 120);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(40, (80 + H - 40) / 2 - 2, W - 80, 4);
      ctx.fillStyle = 'rgba(214,254,0,0.28)';
      ctx.fillRect(W * 0.62, 80, W * 0.14, H - 120);
      ctx.strokeStyle = '#d6fe00';
      ctx.lineWidth = 2;
      ctx.strokeRect(W * 0.62, 80, W * 0.14, H - 120);
      if (m.bolaLanzada) {
        const p = Math.min(1, m.bolaProgreso);
        const bx = W * 0.18 + (W * 0.78 - W * 0.18) * p;
        const by = H * 0.72 - Math.sin(p * Math.PI) * 80;
        ctx.fillStyle = '#04101f';
        ctx.beginPath();
        ctx.ellipse(bx, H * 0.78, 12, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(bx, by, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff7cc';
        ctx.fillRect(bx - 7, by - 3, 5, 5);
      }
      this.textoMinijuego(ctx, 'VOLEAS EN LA RED', `Toca cuando la bola cruce la franja verde · Puntos: ${m.marcador} · ${m.intentos}/${m.maxIntentos}`, W);
      return;
    }

    // Juegos de aguja (barra de timing).
    const velocidad =
      m.tipo === 'entrevista' ? 1.15 : m.tipo === 'saques' ? 0.95 : m.tipo === 'slices' ? 1.05 : 0.85;
    m.marcadorPos += m.direccion * dt * velocidad;
    if (m.marcadorPos >= 1) {
      m.marcadorPos = 1;
      m.direccion = -1;
    } else if (m.marcadorPos <= 0) {
      m.marcadorPos = 0;
      m.direccion = 1;
    }
    const barX = 70;
    const barY = 236;
    const barW = W - 140;
    const barH = 30;
    ctx.fillStyle = '#0b1a2e';
    ctx.fillRect(barX - 4, barY - 4, barW + 8, barH + 8);
    if (m.tipo === 'entrevista') {
      const zonas: Array<[number, number, string]> = [
        [0, 0.2, '#ef4444'],
        [0.2, 0.36, '#f8fafc'],
        [0.36, 0.42, '#22c55e'],
        [0.42, 0.58, '#facc15'],
        [0.58, 0.64, '#22c55e'],
        [0.64, 0.8, '#f8fafc'],
        [0.8, 1, '#ef4444'],
      ];
      for (const [a, b, color] of zonas) {
        ctx.fillStyle = color;
        ctx.fillRect(barX + barW * a, barY, barW * (b - a), barH);
      }
    } else {
      const anchoVerde = m.tipo === 'contacto' || m.tipo === 'descanso' ? 0.3 : 0.18;
      ctx.fillStyle = '#1e3a5f';
      ctx.fillRect(barX, barY, barW, barH);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(barX + barW * (0.5 - anchoVerde), barY, barW * anchoVerde * 2, barH);
      ctx.fillStyle = '#a3e635';
      ctx.fillRect(barX + barW * (0.5 - anchoVerde * 0.45), barY, barW * anchoVerde * 0.9, barH);
    }
    const mx = barX + barW * m.marcadorPos;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(mx - 2, barY - 9, 4, barH + 18);
    ctx.fillStyle = '#04101f';
    ctx.fillRect(mx - 1, barY - 9, 2, barH + 18);
    const titulos: Record<string, string> = {
      contacto: 'PLAN CON CONTACTOS',
      descanso: 'MINIJUEGO DE LA BEBIDA ENERGÉTICA',
      saques: 'SAQUES DE PRECISIÓN',
      slices: 'SLICES CON EFECTO',
      entrevista: 'ENTREVISTA · RUEDA DE PRENSA',
    };
    const instrucciones: Record<string, string> = {
      contacto: 'Toca o haz clic cuando la aguja cruce la zona verde central',
      descanso: 'Toca cuando la aguja esté en el centro para servir la bebida perfecta (+48% energía, +1 bebida)',
      saques: `Toca en el centro · Puntos: ${m.marcador} · Intento ${m.intentos + 1}/${m.maxIntentos}`,
      slices: `Corta con efecto · Puntos: ${m.marcador} · Intento ${m.intentos + 1}/${m.maxIntentos}`,
      entrevista: 'Amarillo = genial · Verde = bien · Blanco = sosa · Rojo = desastre',
    };
    this.textoMinijuego(ctx, titulos[m.tipo] ?? 'ENTRENAMIENTO', instrucciones[m.tipo] ?? '', W);
  }

  private textoMinijuego(ctx: CanvasRenderingContext2D, titulo: string, sub: string, W: number): void {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#22d3ee';
    ctx.font = '800 20px Rajdhani, Segoe UI, sans-serif';
    ctx.fillText(titulo, W / 2, 34);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 13px Rajdhani, Segoe UI, sans-serif';
    ctx.fillText(sub, W / 2, 60);
  }

  private finalizarMinijuego(): void {
    const m = this.minijuego;
    if (!m || m.terminado) return;
    m.terminado = true;
    if (this.estado) {
      if (m.tipo === 'contacto') {
        const res = contactoRetro(this.estado, m.marcador >= 10);
        this.actualizar(res.estado, res.mensaje);
        this.mensaje = res.mensaje;
      } else if (m.tipo === 'descanso') {
        const res = descansarSemana(this.estado, m.marcador >= 10);
        this.actualizar(res.estado, res.mensaje);
        this.mensaje = res.mensaje;
      } else if (m.tipo === 'dianas' || m.tipo === 'voleas' || m.tipo === 'saques' || m.tipo === 'slices') {
        const res = entrenamientoRetro(this.estado, m.tipo, m.marcador, m.comboMax);
        if (!res.ok) {
          this.mensaje = res.mensaje;
        } else {
          this.actualizar(res.estado, res.mensaje);
          this.mensaje = res.mensaje;
        }
      } else if (m.tipo === 'entrevista') {
        const calidad = m.calidadEntrevista ?? 'rojo';
        const res = aplicarEntrevista(this.estado, calidad);
        this.actualizar(res.estado, res.mensaje);
        this.entrevistaResultado = { mensaje: res.mensaje, calidad };
        this.detenerMinijuego(false);
        this.vista = 'entrevista';
        this.render();
        return;
      }
    }
    this.detenerMinijuego();
    this.vista = 'hub';
    this.render();
  }

  private detenerMinijuego(limpiarCanvas = true): void {
    if (this.temporizadorMinijuego) {
      clearTimeout(this.temporizadorMinijuego);
      this.temporizadorMinijuego = null;
    }
    const m = this.minijuego;
    if (!m) return;
    cancelAnimationFrame(m.raf);
    m.canvas.removeEventListener('pointerdown', this.alPunteroMinijuego);
    this.minijuego = null;
    if (limpiarCanvas) {
      // El canvas se reemplaza en el siguiente render.
    }
  }

  private renderMinijuego(): void {
    const e = this.estado;
    if (!e) return;
    const titulos: Record<string, string> = {
      contacto: 'Contactos · Minijuego',
      descanso: 'Descanso · Bebida energética',
      dianas: 'Entrenamiento · Dianas x2',
      voleas: 'Entrenamiento · Voleas en la red',
      saques: 'Entrenamiento · Saques',
      slices: 'Entrenamiento · Slices',
      entrevista: 'Entrevista · Rueda de prensa',
    };
    this.root.innerHTML = `
      <div class="menu-backdrop retro-backdrop">
        <div class="screen-panel medium">
          ${this.cabecera(titulos[this.tipoMinijuegoActual] ?? 'Minijuego', 'Toca o haz clic en el canvas · sin mando', 'hub')}
          <div class="screen-body">
            <div class="retro-canvas-wrap"><canvas data-retro-canvas width="640" height="360" class="retro-canvas"></canvas></div>
            <div class="inline-note">Energía actual: <strong>${e.energia}%</strong>. El minijuego se juega con clic o toque directo sobre el canvas.</div>
          </div>
          <div class="screen-footer">
            <button type="button" class="btn" data-retro="cancelarMinijuego">Cancelar</button>
          </div>
        </div>
      </div>
    `;
    this.root.querySelectorAll<HTMLElement>('[data-retro]').forEach((el) => {
      const accion = el.dataset.retro ?? '';
      el.addEventListener('click', () => {
        if (accion === 'cancelarMinijuego') {
          this.detenerMinijuego();
          this.irA('hub');
        } else if (accion.startsWith('ir:')) {
          this.detenerMinijuego();
          this.irA(accion.slice(3) as VistaRetro);
        } else if (accion === 'cerrar') {
          this.cerrar();
        }
      });
    });
  }

  /* ==================== RESULTADO / ENTREVISTA / DILEMA ==================== */

  private renderResumen(): void {
    const r = this.resultadoPendiente;
    const e = this.estado;
    if (!r || !e) {
      this.vista = 'hub';
      this.render();
      return;
    }
    this.root.innerHTML = `
      <div class="menu-backdrop retro-backdrop">
        <div class="screen-panel medium">
          ${this.cabecera(r.campeon ? '¡Campeón del torneo!' : r.eliminado ? 'Eliminado del torneo' : 'Ronda superada', `${r.rondaTexto} · Circuito Aurora`, 'hub')}
          <div class="screen-body">
            <div class="retro-aviso ${r.eliminado ? 'danger' : 'ok'}">
              <strong>${r.campeon ? `¡Has ganado ${r.premio} monedas!` : r.eliminado ? 'Toca reponerse y volver más fuerte.' : `Siguiente ronda: ${escapar(r.siguienteRival ?? 'por sortear')}`}</strong>
            </div>
            <div class="retro-messages">${r.mensajes.map((m) => `<div class="retro-msg">${escapar(m)}</div>`).join('')}</div>
            <div class="retro-kpi-grid">
              <div class="retro-kpi"><span>MONEDAS</span><strong class="gold">${e.monedas}</strong></div>
              <div class="retro-kpi"><span>ENERGÍA</span><strong>${e.energia}%</strong></div>
              <div class="retro-kpi"><span>FELICIDAD</span><strong class="cyan">${e.felicidad}%</strong></div>
              <div class="retro-kpi"><span>SEGUIDORES</span><strong class="lime">${e.seguidores}</strong></div>
            </div>
          </div>
          <div class="screen-footer">
            <button type="button" class="btn btn-primary btn-lg" data-retro="continuarResumen">${e.entrevistaPendiente ? 'Ir a la entrevista →' : 'Volver al hub'}</button>
          </div>
        </div>
      </div>
    `;
    this.bindIrYVolver((accion) => {
      if (accion === 'continuarResumen') {
        this.resultadoPendiente = null;
        if (this.estado?.entrevistaPendiente) this.iniciarMinijuego('entrevista');
        else this.irA('hub');
      }
    });
  }

  private renderEntrevista(): void {
    const e = this.estado;
    if (!e) return;
    if (this.entrevistaResultado) {
      const res = this.entrevistaResultado;
      const nombres: Record<CalidadEntrevista, string> = {
        amarillo: 'AMARILLO · GENIAL',
        verde: 'VERDE · BIEN',
        blanco: 'BLANCO · SOSA',
        rojo: 'ROJO · DESASTRE',
      };
      const colores: Record<CalidadEntrevista, string> = {
        amarillo: '#facc15',
        verde: '#4ade80',
        blanco: '#f8fafc',
        rojo: '#f87171',
      };
      this.root.innerHTML = `
        <div class="menu-backdrop retro-backdrop">
          <div class="screen-panel medium">
            ${this.cabecera('Rueda de prensa', 'Resultado de la entrevista', 'hub')}
            <div class="screen-body">
              <div class="retro-aviso" style="border-color:${colores[res.calidad]};"><strong style="color:${colores[res.calidad]};">${nombres[res.calidad]}</strong><br/>${escapar(res.mensaje)}</div>
              <div class="inline-note">La entrevista sube o baja seguidores, felicidad y monedas según tu timing. Las redes sociales multiplican los seguidores cuando mejoras tu estilo de vida.</div>
            </div>
            <div class="screen-footer">
              <button type="button" class="btn btn-primary btn-lg" data-retro="trasEntrevista">Continuar</button>
            </div>
          </div>
        </div>
      `;
      this.bindIrYVolver((accion) => {
        if (accion === 'trasEntrevista') {
          this.entrevistaResultado = null;
          if (this.estado?.dilemaPendiente) this.irA('dilema');
          else this.irA('hub');
        }
      });
      return;
    }
    this.root.innerHTML = `
      <div class="menu-backdrop retro-backdrop">
        <div class="screen-panel medium">
          ${this.cabecera('Rueda de prensa', 'Entrevista post-partido · barra de timing', 'hub')}
          <div class="screen-body">
            <div class="inline-note">Pulsa o toca cuando la aguja esté en la zona <strong style="color:#facc15;">amarilla (genial)</strong>, <strong style="color:#4ade80;">verde (bien)</strong>, <strong>blanca (sosa)</strong> o <strong style="color:#f87171;">roja (desastre)</strong>.</div>
            <div class="retro-canvas-wrap"><canvas data-retro-canvas width="640" height="360" class="retro-canvas"></canvas></div>
          </div>
          <div class="screen-footer">
            <button type="button" class="btn" data-retro="saltarEntrevista">Saltar entrevista</button>
          </div>
        </div>
      </div>
    `;
    this.bindIrYVolver((accion) => {
      if (accion === 'saltarEntrevista') {
        if (this.estado) {
          this.estado.entrevistaPendiente = false;
          this.guardar();
        }
        this.detenerMinijuego();
        this.irA('hub');
      }
    });
    this.iniciarCanvasEntrevista();
  }

  private iniciarCanvasEntrevista(): void {
    const canvas = this.root.querySelector<HTMLCanvasElement>('[data-retro-canvas]');
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const activo: MinijuegoActivo = {
      tipo: 'entrevista',
      canvas,
      ctx,
      raf: 0,
      inicio: performance.now(),
      ultimo: performance.now(),
      marcador: 0,
      combo: 0,
      comboMax: 0,
      intentos: 0,
      maxIntentos: 1,
      marcadorPos: 0.5,
      direccion: 1,
      objetivo: { x: 0, y: 0, r: 0, vida: 0, maxVida: 1, activa: false },
      siguienteObjetivo: 0,
      bolaProgreso: 0,
      bolaPausa: 0,
      bolaLanzada: false,
      terminado: false,
      mensaje: '',
      calidadEntrevista: null,
    };
    this.minijuego = activo;
    canvas.addEventListener('pointerdown', this.alPunteroMinijuego);
    this.rafMinijuego(performance.now());
  }

  private renderDilema(): void {
    const e = this.estado;
    const dilema = e?.dilemaPendiente ?? DILEMAS_RETRO[0]!;
    this.root.innerHTML = `
      <div class="menu-backdrop retro-backdrop">
        <div class="screen-panel medium">
          ${this.cabecera(dilema.titulo, 'Dilema aleatorio · elige rápido', 'hub')}
          <div class="screen-body">
            <div class="retro-aviso info" style="font-size:1.05rem;">${escapar(dilema.texto)}</div>
            <div class="retro-dilema-options">
              ${dilema.opciones.map((op, i) => `<button type="button" class="btn btn-lg ${i === 0 ? 'btn-primary' : 'btn-cyan'}" data-retro="dilema:${i}">${escapar(op.texto)}</button>`).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
    this.bindIrYVolver((accion) => {
      if (accion.startsWith('dilema:') && this.estado) {
        const idx = Number(accion.slice(7));
        const res = aplicarDilema(this.estado, Number.isFinite(idx) ? idx : 0);
        this.actualizar(res.estado, res.mensaje);
        this.irA('hub');
      }
    });
  }
}
