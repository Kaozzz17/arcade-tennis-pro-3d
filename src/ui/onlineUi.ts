/**
 * Pantalla de multijugador online global: emparejamiento, ranked, salas privadas,
 * clasificación mundial y oferta de bot cuando no hay rivales humanos.
 * La UI no simula partidas: solo delega en el servidor autoritativo.
 */
import {
  ClienteOnlineRealtime,
  cargarPerfilOnline,
  guardarPerfilOnline,
  guardarUrlOnline,
  leerUrlOnline,
} from '../core/online';
import { MATCH_FORMATS, SURFACES } from '../core/constants';
import type {
  AsientoSalaOnline,
  DatosPartidaOnline,
  MensajeOnline,
  PerfilOnline,
  RankingOnline,
  SalaOnline,
} from '../types/online';
import type { DifficultyId, MatchFormatId, MatchMode, SurfaceId } from '../types/game';

export interface AccionesOnline {
  onIniciarPartida: (datos: DatosPartidaOnline) => void;
  onJugarBot: (modo: 'rapida' | 'ranked', sala: { superficie: SurfaceId; formatoId: MatchFormatId; modo: MatchMode; dificultad: DifficultyId }) => void;
  onCerrar: () => void;
  onRankedActualizado: (resultado: { elo: number; delta: number }) => void;
  onSonido: (tipo: 'click' | 'hover' | 'confirm' | 'error') => void;
  getNombrePorDefecto: () => string;
}

type VistaOnline = 'inicio' | 'buscando' | 'sala';

function escapar(valor: string): string {
  return valor
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const SEGUNDOS_BOT = 8;

export class OnlineUI {
  private readonly root: HTMLElement;
  private readonly acciones: AccionesOnline;
  private readonly cliente: ClienteOnlineRealtime;
  private activo = false;
  private vista: VistaOnline = 'inicio';
  private perfil: PerfilOnline;
  private url = '';
  private urlInput = '';
  private ranking: RankingOnline | null = null;
  private cargandoRanking = false;
  private errorRanking = '';

  private superficie: SurfaceId = 'dura';
  private formatoId: MatchFormatId = 'rapido';
  private modo: MatchMode = 'singles';
  private dificultadBot: DifficultyId = 'pro';

  private codigoUnirse = '';
  private busquedaModo: 'rapida' | 'ranked' | null = null;
  private segundosBusqueda = 0;
  private posicionCola = 0;
  private botOfrecido = false;
  private temporizadorSegundos: ReturnType<typeof setInterval> | null = null;

  private codigoSala = '';
  private salaActual: SalaOnline | null = null;
  private asiento: 0 | 1 = 0;
  private rival = '';
  private asientos: AsientoSalaOnline[] = [];
  private listo: [boolean, boolean] = [false, false];
  private conectadoSala = false;
  private mensajeEstado = '';
  private latencia: number | null = null;

  constructor(root: HTMLElement, acciones: AccionesOnline) {
    this.root = root;
    this.acciones = acciones;
    this.perfil = cargarPerfilOnline(acciones.getNombrePorDefecto());
    this.cliente = new ClienteOnlineRealtime({
      onMensaje: (msg) => this.alRecibir(msg),
      onEstado: (estado, detalle) => this.alEstadoConexion(estado, detalle),
      onLatencia: (ms) => {
        this.latencia = ms;
      },
    });
  }

  get estaActivo(): boolean {
    return this.activo;
  }

  get clienteOnline(): ClienteOnlineRealtime {
    return this.cliente;
  }

  mostrar(): void {
    this.perfil = cargarPerfilOnline(this.acciones.getNombrePorDefecto());
    this.url = leerUrlOnline();
    this.urlInput = this.url;
    this.vista = 'inicio';
    this.activo = true;
    this.mensajeEstado = '';
    this.botOfrecido = false;
    this.ranking = null;
    this.errorRanking = '';
    this.root.classList.add('active');
    this.render();
    if (this.url) void this.refrescarRanking();
  }

  ocultar(): void {
    this.detenerTimers();
    this.activo = false;
    this.root.classList.remove('active');
    this.root.innerHTML = '';
  }

  /** Cierra la conexión y sale al menú principal. */
  cerrar(): void {
    this.detenerTimers();
    this.cliente.desconectar();
    this.activo = false;
    this.root.classList.remove('active');
    this.root.innerHTML = '';
    this.acciones.onCerrar();
  }

  /** Se llama al terminar una partida online para guardar el ELO que dictó el servidor. */
  registrarEloServidor(elo: number): void {
    this.perfil.elo = elo;
    guardarPerfilOnline(this.perfil);
  }

  private detenerTimers(): void {
    if (this.temporizadorSegundos) {
      clearInterval(this.temporizadorSegundos);
      this.temporizadorSegundos = null;
    }
  }

  private refrescarRanking(): void {
    if (!this.url) return;
    this.cargandoRanking = true;
    this.errorRanking = '';
    this.render();
    void this.cliente
      .obtenerRanking(this.url, this.perfil.id)
      .then((ranking) => {
        this.ranking = ranking;
        this.cargandoRanking = false;
        if (ranking.yo) {
          this.perfil.elo = ranking.yo.elo;
          guardarPerfilOnline(this.perfil);
        }
        if (this.activo) this.render();
      })
      .catch((err: unknown) => {
        this.cargandoRanking = false;
        this.errorRanking = err instanceof Error ? err.message : 'No se pudo contactar con el servidor.';
        if (this.activo) this.render();
      });
  }

  private alEstadoConexion(estado: string, detalle?: string): void {
    if (estado === 'conectado') {
      this.conectadoSala = true;
      if (this.vista === 'sala') this.mensajeEstado = 'Conectado al servidor.';
      if (this.vista === 'buscando') this.mensajeEstado = 'Conectado. Buscando rival…';
    } else if (estado === 'conectando') {
      if (this.vista === 'sala') this.mensajeEstado = detalle ?? 'Conectando…';
    } else if (estado === 'desconectado' || estado === 'error') {
      if (this.vista === 'sala' && !this.salaActual) this.mensajeEstado = detalle ?? 'Conexión cerrada.';
      if (this.vista === 'buscando') this.mensajeEstado = detalle ?? 'Sin conexión con el servidor.';
    }
    if (this.activo) this.render();
  }

  private alRecibir(msg: MensajeOnline): void {
    switch (msg.t) {
      case 'bienvenido': {
        this.asiento = msg.asiento;
        this.codigoSala = msg.codigo;
        this.salaActual = msg.sala;
        if (msg.rival) this.rival = msg.rival;
        this.conectadoSala = true;
        this.vista = 'sala';
        this.mensajeEstado = 'Conectado a la sala.';
        this.render();
        break;
      }
      case 'sala': {
        this.salaActual = msg.sala;
        this.asientos = msg.asientos;
        this.listo = msg.listo;
        this.codigoSala = msg.codigo;
        const otro = msg.asientos[this.asiento === 0 ? 1 : 0];
        if (otro) this.rival = otro.nombre;
        if (this.activo) this.render();
        break;
      }
      case 'inicio': {
        this.detenerTimers();
        const nombreLocal = this.asientos[this.asiento]?.nombre ?? this.perfil.nombre;
        const nombreRival = msg.asientos[this.asiento === 0 ? 1 : 0] ?? this.rival ?? 'RIVAL';
        this.salaActual = msg.sala;
        this.codigoSala = msg.codigo;
        this.rival = nombreRival;
        const datos: DatosPartidaOnline = {
          sala: msg.sala,
          semilla: msg.semilla,
          codigo: msg.codigo,
          asiento: this.asiento,
          nombreLocal,
          nombreRival,
          cliente: this.cliente,
        };
        // Oculta la UI sin cerrar el WebSocket: el partido usará esta misma conexión.
        this.detenerTimers();
        this.activo = false;
        this.root.classList.remove('active');
        this.root.innerHTML = '';
        this.acciones.onSonido('confirm');
        this.acciones.onIniciarPartida(datos);
        break;
      }
      case 'espera': {
        this.posicionCola = msg.posicion;
        if (this.activo) this.render();
        break;
      }
      case 'emparejado': {
        this.detenerTimers();
        this.codigoSala = msg.codigo;
        this.salaActual = msg.sala;
        this.asiento = msg.asiento;
        this.rival = msg.rival;
        this.vista = 'sala';
        this.mensajeEstado = `Rival encontrado: ${msg.rival} (${msg.region || '??'} · ${msg.eloRival} ELO). Conectando a la sala…`;
        this.acciones.onSonido('confirm');
        this.cliente.conectarSala({
          url: this.url,
          codigo: msg.codigo,
          token: msg.token,
          perfil: this.perfil,
          permitirReconexion: true,
        });
        this.render();
        break;
      }
      case 'sin_rival': {
        this.detenerTimers();
        this.botOfrecido = true;
        this.mensajeEstado = 'No hay rivales humanos disponibles ahora mismo.';
        if (this.activo) this.render();
        break;
      }
      case 'fin': {
        if (msg.ranked) {
          this.registrarEloServidor(msg.ranked.elo);
          this.acciones.onRankedActualizado(msg.ranked);
        }
        break;
      }
      case 'error': {
        this.mensajeEstado = msg.mensaje;
        this.acciones.onSonido('error');
        if (this.activo) this.render();
        break;
      }
      default:
        break;
    }
  }

  private guardarPerfil(): void {
    this.perfil.nombre = this.perfil.nombre.trim().slice(0, 16) || 'JUGADOR';
    guardarPerfilOnline(this.perfil);
  }

  private iniciarBusqueda(modo: 'rapida' | 'ranked'): void {
    if (!this.url) return;
    this.guardarPerfil();
    this.busquedaModo = modo;
    this.vista = 'buscando';
    this.segundosBusqueda = 0;
    this.posicionCola = 0;
    this.botOfrecido = false;
    this.mensajeEstado = 'Conectando con el emparejamiento mundial…';
    this.acciones.onSonido('click');
    this.detenerTimers();
    this.temporizadorSegundos = setInterval(() => {
      this.segundosBusqueda += 1;
      if (this.segundosBusqueda >= SEGUNDOS_BOT) this.botOfrecido = true;
      if (this.activo && this.vista === 'buscando') this.render();
    }, 1000);
    this.cliente.buscar({
      url: this.url,
      perfil: this.perfil,
      modo,
      formatoId: modo === 'ranked' ? 'pro' : this.formatoId,
      superficie: this.superficie,
    });
    this.render();
  }

  private cancelarBusqueda(): void {
    this.detenerTimers();
    this.cliente.cancelarBusqueda();
    this.busquedaModo = null;
    this.vista = 'inicio';
    this.mensajeEstado = 'Búsqueda cancelada.';
    this.render();
  }

  private async crearSalaPrivada(): Promise<void> {
    if (!this.url) return;
    this.guardarPerfil();
    this.mensajeEstado = 'Creando sala privada…';
    this.render();
    try {
      const res = await this.cliente.crearSala(this.url, this.perfil, {
        superficie: this.superficie,
        formatoId: this.formatoId,
        modo: this.modo,
      });
      this.codigoSala = res.codigo;
      this.asiento = 0;
      this.rival = '';
      this.salaActual = null;
      this.asientos = [];
      this.listo = [false, false];
      this.vista = 'sala';
      this.mensajeEstado = 'Comparte el código con tu rival y esperad a que ambos estéis listos.';
      this.cliente.conectarSala({
        url: this.url,
        codigo: res.codigo,
        token: res.token,
        perfil: this.perfil,
        permitirReconexion: true,
      });
    } catch (err) {
      this.mensajeEstado = err instanceof Error ? err.message : 'No se pudo crear la sala.';
      this.acciones.onSonido('error');
    }
    if (this.activo) this.render();
  }

  private unirseSala(): void {
    const codigo = this.codigoUnirse.trim().toUpperCase();
    if (!codigo) {
      this.mensajeEstado = 'Introduce un código de sala.';
      this.render();
      return;
    }
    this.guardarPerfil();
    this.codigoSala = codigo;
    this.asiento = 1;
    this.rival = '';
    this.salaActual = null;
    this.asientos = [];
    this.listo = [false, false];
    this.vista = 'sala';
    this.mensajeEstado = 'Conectando a la sala…';
    this.acciones.onSonido('click');
    // El invitado no reserva token: el servidor le asigna el segundo asiento.
    this.cliente.conectarSala({
      url: this.url,
      codigo,
      token: '',
      perfil: this.perfil,
      permitirReconexion: false,
    });
    this.render();
  }

  private salirDeSala(): void {
    this.cliente.desconectar();
    this.vista = 'inicio';
    this.salaActual = null;
    this.codigoSala = '';
    this.mensajeEstado = '';
    this.render();
    void this.refrescarRanking();
  }

  private alternarListo(): void {
    const nuevo = !this.listo[this.asiento];
    const copia: [boolean, boolean] = [...this.listo] as [boolean, boolean];
    copia[this.asiento] = nuevo;
    this.listo = copia;
    this.cliente.enviar({ t: 'listo', listo: nuevo });
    this.acciones.onSonido('click');
    this.render();
  }

  private render(): void {
    if (!this.activo) return;
    if (this.vista === 'buscando') this.renderBuscando();
    else if (this.vista === 'sala') this.renderSala();
    else this.renderInicio();
  }

  private bind(handler: (accion: string, el: HTMLElement) => void): void {
    this.root.querySelectorAll<HTMLElement>('[data-online]').forEach((el) => {
      el.addEventListener('click', () => {
        const accion = el.dataset.online ?? '';
        handler(accion, el);
      });
    });
  }

  private renderInicio(): void {
    const formatos = Object.keys(MATCH_FORMATS) as MatchFormatId[];
    const r = this.ranking;
    const filas = r?.clasificacion.length
      ? r.clasificacion
          .slice(0, 10)
          .map(
            (f) =>
              `<tr><td>${f.pos}</td><td><strong>${escapar(f.nombre)}</strong></td><td>${escapar(f.region)}</td><td><strong>${f.elo}</strong></td><td>${f.ganadas}/${f.partidas}</td></tr>`,
          )
          .join('')
      : `<tr><td colspan="5" style="text-align:center;">${this.cargandoRanking ? 'Cargando clasificación…' : 'Aún no hay jugadores clasificados. ¡Sé el primero!'}</td></tr>`;
    const configurada = Boolean(this.url);
    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">Circuito Aurora · Servidor autoritativo</div>
              <h2 class="screen-title">Multijugador Online</h2>
            </div>
            <button type="button" class="btn btn-sm" data-online="cerrar">Volver al menú</button>
          </div>
          <div class="screen-body">
            <div class="card">
              <div class="card-title">
                <span>Tu perfil online (invitado)</span>
                <span class="chip ${configurada ? 'ok' : 'gold'}">${configurada ? 'SERVIDOR CONFIGURADO' : 'SIN SERVIDOR'}</span>
              </div>
              <div class="grid-3">
                <div class="field">
                  <label>Apodo (se guarda en este navegador)</label>
                  <input class="input" maxlength="16" data-online-input="nombre" value="${escapar(this.perfil.nombre)}" placeholder="JUGADOR" />
                </div>
                <div class="field">
                  <label>Región estimada</label>
                  <input class="input" value="${escapar(this.perfil.region)}" readonly />
                </div>
                <div class="field">
                  <label>ELO ranked (servidor)</label>
                  <input class="input" value="${this.perfil.elo}" readonly />
                </div>
              </div>
              <div class="field">
                <label>URL del Worker de Cloudflare (se guarda en este navegador)</label>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  <input class="input" style="flex:1;min-width:240px;" data-online-input="url" value="${escapar(this.urlInput)}" placeholder="https://arcade-tennis-online.TU-SUBDOMINIO.workers.dev" />
                  <button type="button" class="btn btn-sm" data-online="guardarUrl">Guardar URL</button>
                  <button type="button" class="btn btn-sm" data-online="refrescarRanking" ${configurada ? '' : 'disabled'}>Probar conexión</button>
                </div>
                <div class="inline-note">
                  ${configurada ? `Conectado a <strong>${escapar(this.url)}</strong> · Latencia: ${this.latencia !== null ? `${this.latencia} ms` : 'midiendo…'}` : 'Aún no hay servidor configurado. El juego offline sigue funcionando; sigue la guía docs/ONLINE_CLOUDFLARE.md o arranca el Worker local con <code>cd server &amp;&amp; npm run dev</code> y usa http://127.0.0.1:8787.'}
                </div>
              </div>
            </div>

            ${configurada ? `
            <div class="grid-2">
              <div class="card">
                <div class="card-title"><span>Partida rápida mundial</span><span class="chip lime">ONLINE</span></div>
                <div class="card-sub">Emparejamiento por región y nivel. Si en ${SEGUNDOS_BOT} s no hay rival humano, se te ofrecerá un bot avisando de que lo es.</div>
                <div class="grid-2">
                  <div class="field">
                    <label>Superficie</label>
                    <div class="segmented">
                      ${(['dura', 'tierra', 'hierba'] as SurfaceId[]).map((s) => `<button type="button" class="seg-btn ${this.superficie === s ? 'active' : ''}" data-online="surf" data-valor="${s}">${SURFACES[s].shortName}</button>`).join('')}
                    </div>
                  </div>
                  <div class="field">
                    <label>Formato</label>
                    <select class="select" data-online-select="formato">
                      ${formatos.map((f) => `<option value="${f}" ${this.formatoId === f ? 'selected' : ''}>${MATCH_FORMATS[f].label}</option>`).join('')}
                    </select>
                  </div>
                </div>
                <button type="button" class="btn btn-primary btn-lg" data-online="buscarRapida" style="width:100%;">Buscar partida rápida</button>
              </div>

              <div class="card">
                <div class="card-title"><span>Ranked global</span><span class="chip cyan">ELO SERVIDOR</span></div>
                <div class="card-sub">Estadísticas igualadas, sin técnicas arcade. El servidor simula el partido y actualiza tu ELO y la clasificación mundial.</div>
                <div class="inline-note">Temporada ${r?.temporada ?? 'actual'} · Tu ELO: <strong>${r?.yo?.elo ?? this.perfil.elo}</strong> · Partidas: ${r?.yo?.partidas ?? 0}</div>
                <button type="button" class="btn btn-gold btn-lg" data-online="buscarRanked" style="width:100%;">Buscar partida ranked</button>
                <div class="card-sub" style="margin-top:8px;">Al no encontrar rival en ${SEGUNDOS_BOT} s se ofrecerá un bot claramente identificado (no cuenta como ranked real).</div>
              </div>
            </div>

            <div class="grid-2">
              <div class="card">
                <div class="card-title"><span>Sala privada por código</span><span class="chip">AMIGOS</span></div>
                <div class="field">
                  <label>Modalidad de la sala</label>
                  <div class="segmented">
                    <button type="button" class="seg-btn ${this.modo === 'singles' ? 'active' : ''}" data-online="modo" data-valor="singles">Individuales</button>
                    <button type="button" class="seg-btn ${this.modo === 'doubles' ? 'active' : ''}" data-online="modo" data-valor="doubles">Dobles 2v2</button>
                  </div>
                </div>
                <div class="field">
                  <label>Formato</label>
                  <select class="select" data-online-select="formato">
                    ${formatos.map((f) => `<option value="${f}" ${this.formatoId === f ? 'selected' : ''}>${MATCH_FORMATS[f].label}</option>`).join('')}
                  </select>
                </div>
                <button type="button" class="btn btn-primary" data-online="crearSala" style="width:100%;">Crear sala privada</button>
                <div class="field" style="margin-top:10px;">
                  <label>Unirse con código</label>
                  <div style="display:flex;gap:8px;">
                    <input class="input" style="flex:1;text-transform:uppercase;" maxlength="8" data-online-input="codigo" value="${escapar(this.codigoUnirse)}" placeholder="ABC12" />
                    <button type="button" class="btn btn-cyan" data-online="unirseSala">Unirse</button>
                  </div>
                </div>
              </div>

              <div class="card">
                <div class="card-title"><span>Clasificación mundial</span><span class="chip">TOP 10</span></div>
                ${this.errorRanking ? `<div class="mp-status danger">${escapar(this.errorRanking)}</div>` : ''}
                <div class="data-table-wrap">
                  <table class="data-table">
                    <thead><tr><th>#</th><th>Jugador</th><th>Región</th><th>ELO</th><th>V/D</th></tr></thead>
                    <tbody>${filas}</tbody>
                  </table>
                </div>
              </div>
            </div>
            ` : ''}

            ${this.mensajeEstado ? `<div class="mp-status">${escapar(this.mensajeEstado)}</div>` : ''}
            <div class="inline-note">
              <strong>Juego responsable y cuota:</strong> el servidor usa el plan gratuito de Cloudflare y mensajes compactos (25 Hz solo durante el partido).
              Cada jugador recibe su propio asiento y token de reconexión; las técnicas arcade quedan desactivadas en online.
            </div>
          </div>
        </div>
      </div>
    `;

    const nombreInput = this.root.querySelector<HTMLInputElement>('[data-online-input="nombre"]');
    nombreInput?.addEventListener('input', () => {
      this.perfil.nombre = nombreInput.value;
      this.guardarPerfil();
    });
    const urlInput = this.root.querySelector<HTMLInputElement>('[data-online-input="url"]');
    urlInput?.addEventListener('input', () => {
      this.urlInput = urlInput.value;
    });
    const codigoInput = this.root.querySelector<HTMLInputElement>('[data-online-input="codigo"]');
    codigoInput?.addEventListener('input', () => {
      this.codigoUnirse = codigoInput.value.toUpperCase();
    });
    this.root.querySelectorAll<HTMLSelectElement>('[data-online-select]').forEach((sel) => {
      sel.addEventListener('change', () => {
        if (sel.dataset.onlineSelect === 'formato') {
          this.formatoId = sel.value as MatchFormatId;
        }
      });
    });

    this.bind((accion, el) => {
      this.acciones.onSonido('click');
      switch (accion) {
        case 'cerrar':
          this.cerrar();
          break;
        case 'guardarUrl': {
          const normalizada = guardarUrlOnline(this.urlInput);
          this.url = normalizada ?? '';
          this.urlInput = this.url;
          this.mensajeEstado = normalizada ? 'URL guardada. Probando conexión…' : 'URL no válida. Ejemplo: https://mi-worker.workers.dev';
          this.acciones.onSonido(normalizada ? 'confirm' : 'error');
          this.render();
          if (normalizada) void this.refrescarRanking();
          break;
        }
        case 'refrescarRanking':
          void this.refrescarRanking();
          break;
        case 'surf':
          this.superficie = (el.dataset.valor as SurfaceId) ?? 'dura';
          this.render();
          break;
        case 'modo':
          this.modo = (el.dataset.valor as MatchMode) ?? 'singles';
          this.render();
          break;
        case 'buscarRapida':
          if (this.url) this.iniciarBusqueda('rapida');
          break;
        case 'buscarRanked':
          if (this.url) this.iniciarBusqueda('ranked');
          break;
        case 'crearSala':
          void this.crearSalaPrivada();
          break;
        case 'unirseSala':
          this.unirseSala();
          break;
        default:
          break;
      }
    });
  }

  private renderBuscando(): void {
    const modo = this.busquedaModo ?? 'rapida';
    const puedeBot = this.botOfrecido && (modo === 'rapida' || modo === 'ranked');
    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel narrow">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">Emparejamiento mundial · ${modo === 'ranked' ? 'Ranked' : 'Partida rápida'}</div>
              <h2 class="screen-title">Buscando rival…</h2>
            </div>
            <span class="chip cyan">${this.latencia !== null ? `${this.latencia} ms` : 'MIDIENDO PING'}</span>
          </div>
          <div class="screen-body">
            <div class="kpi-strip">
              <div class="kpi-box"><div class="kpi-label">Tiempo</div><div class="kpi-val cyan">${this.segundosBusqueda}s</div></div>
              <div class="kpi-box"><div class="kpi-label">En cola</div><div class="kpi-val">${this.posicionCola || 1}º</div></div>
              <div class="kpi-box"><div class="kpi-label">Región</div><div class="kpi-val">${escapar(this.perfil.region)}</div></div>
              <div class="kpi-box"><div class="kpi-label">ELO</div><div class="kpi-val lime">${this.perfil.elo}</div></div>
            </div>
            <div class="inline-note">${escapar(this.mensajeEstado || 'Conectando con el emparejamiento mundial…')}</div>
            ${puedeBot ? `
              <div class="mp-disconnect-box">
                <strong>No hay rivales humanos disponibles ahora mismo.</strong>
                <p>Puedes seguir esperando o jugar contra un <strong>bot</strong>. El juego avisará claramente de que es un bot${modo === 'ranked' ? ' y esta partida no modificará tu ELO ranked online' : ''}.</p>
                <button type="button" class="btn btn-gold" data-online="jugarBot">Jugar contra bot (modo práctica)</button>
              </div>
            ` : `<div class="card-sub">Si no aparece un rival humano en ${SEGUNDOS_BOT} segundos, se ofrecerá un bot claramente identificado.</div>`}
          </div>
          <div class="screen-footer">
            <button type="button" class="btn" data-online="cancelarBusqueda">Cancelar búsqueda</button>
          </div>
        </div>
      </div>
    `;
    this.bind((accion) => {
      this.acciones.onSonido('click');
      if (accion === 'cancelarBusqueda') this.cancelarBusqueda();
      else if (accion === 'jugarBot') {
        const modoActual = this.busquedaModo ?? 'rapida';
        this.detenerTimers();
        this.cliente.cancelarBusqueda();
        this.busquedaModo = null;
        this.activo = false;
        this.root.classList.remove('active');
        this.root.innerHTML = '';
        this.acciones.onJugarBot(modoActual, {
          superficie: this.superficie,
          formatoId: this.formatoId,
          modo: this.modo,
          dificultad: this.dificultadBot,
        });
      }
    });
  }

  private renderSala(): void {
    const s = this.salaActual;
    const esHost = this.asiento === 0;
    const otroIdx = this.asiento === 0 ? 1 : 0;
    const nombreHost = s?.nombreHost ?? this.asientos[0]?.nombre ?? (esHost ? this.perfil.nombre : this.rival || 'HOST');
    const nombreInvitado = s?.nombreInvitado ?? this.asientos[1]?.nombre ?? (!esHost ? this.perfil.nombre : this.rival || 'ESPERANDO…');
    const listoHtml = (ok: boolean): string => `<span class="chip ${ok ? 'ok' : 'danger'}">${ok ? 'LISTO' : 'NO LISTO'}</span>`;
    const conectadoOtro = this.asientos[otroIdx]?.conectado ?? false;
    const ambosListos = this.listo[0] && this.listo[1];
    this.root.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel medium">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">${s?.modoSala === 'privada' ? 'Sala privada' : 'Sala online'} · ${s?.modoSala === 'ranked' ? 'Ranked' : s?.modoSala === 'rapida' ? 'Partida rápida' : 'Por código'}</div>
              <h2 class="screen-title">${escapar(this.codigoSala || 'Sala')}</h2>
            </div>
            <button type="button" class="btn btn-sm" data-online="copiarCodigo">Copiar código</button>
          </div>
          <div class="screen-body">
            <div class="kpi-strip">
              <div class="kpi-box"><div class="kpi-label">Tú</div><div class="kpi-val" style="font-size:1rem;">${escapar(this.perfil.nombre)} ${listoHtml(this.listo[this.asiento])}</div></div>
              <div class="kpi-box"><div class="kpi-label">Rival</div><div class="kpi-val" style="font-size:1rem;">${escapar(esHost ? nombreInvitado : nombreHost)} ${conectadoOtro ? listoHtml(this.listo[otroIdx]) : '<span class="chip gold">ESPERANDO</span>'}</div></div>
              <div class="kpi-box"><div class="kpi-label">Conexión</div><div class="kpi-val ${this.conectadoSala ? 'lime' : 'gold'}" style="font-size:1rem;">${this.conectadoSala ? 'ONLINE' : 'CONECTANDO'}</div></div>
              <div class="kpi-box"><div class="kpi-label">Ping</div><div class="kpi-val cyan">${this.latencia !== null ? `${this.latencia} ms` : '—'}</div></div>
            </div>
            ${s ? `<div class="inline-note">${s.modo === 'doubles' ? 'Dobles 2v2' : 'Individuales'} · ${SURFACES[s.superficie].shortName} · ${MATCH_FORMATS[s.formatoId].label} · Sin técnicas arcade</div>` : ''}
            ${this.mensajeEstado ? `<div class="mp-status">${escapar(this.mensajeEstado)}</div>` : ''}
            ${s?.modoSala === 'privada' ? `<div class="inline-note"><strong>Código de sala:</strong> <span style="font-size:1.25rem;letter-spacing:.16em;color:var(--accent-lime);">${escapar(this.codigoSala)}</span> · Compártelo con tu rival. Cuando ambos estéis listos, el servidor iniciará el partido automáticamente.</div>` : ''}
            ${s?.modoSala === 'ranked' ? '<div class="inline-note">Partida ranked: el resultado y el ELO se calculan en el servidor. Si la partida no llega a empezar, vuelve al inicio y prueba de nuevo.</div>' : ''}
            ${ambosListos && s?.modoSala === 'privada' ? '<div class="mp-status ok">¡Ambos listos! Iniciando partido…</div>' : ''}
          </div>
          <div class="screen-footer">
            <button type="button" class="btn" data-online="salirSala">Salir de la sala</button>
            <button type="button" class="btn ${this.listo[this.asiento] ? 'btn-gold' : 'btn-cyan'}" data-online="listo" ${this.conectadoSala ? '' : 'disabled'}>
              ${this.listo[this.asiento] ? 'Cancelar listo' : 'Estoy listo'}
            </button>
          </div>
        </div>
      </div>
    `;
    this.bind((accion) => {
      this.acciones.onSonido('click');
      if (accion === 'listo') this.alternarListo();
      else if (accion === 'salirSala') this.salirDeSala();
      else if (accion === 'copiarCodigo') {
        void navigator.clipboard?.writeText(this.codigoSala).catch(() => undefined);
      }
    });
  }
}
