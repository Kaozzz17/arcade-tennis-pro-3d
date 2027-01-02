/**
 * Cliente del multijugador online global (Cloudflare Workers + Durable Objects).
 * Solo envía entradas y recibe snapshots autoritativos del servidor.
 * Si no hay URL configurada, el resto del juego sigue funcionando sin conexión.
 */
import type {
  ClienteOnline,
  DatosPartidaOnline,
  MensajeOnline,
  PerfilOnline,
  RankingOnline,
  SalaOnline,
} from '../types/online';
import type { MatchFormatId, MatchMode, SurfaceId } from '../types/game';

export const ONLINE_URL_KEY = 'arcade_tennis_online_url_v1';
export const ONLINE_PERFIL_KEY = 'arcade_tennis_online_perfil_v1';

export interface CallbacksOnline {
  onMensaje: (mensaje: MensajeOnline) => void;
  onEstado: (estado: ClienteOnline['estado'], detalle?: string) => void;
  onLatencia?: (ms: number | null) => void;
}

function entornoOnline(): string {
  try {
    const env = import.meta.env.VITE_ONLINE_URL;
    return typeof env === 'string' ? env.trim() : '';
  } catch {
    return '';
  }
}

/** URL base del Worker (sin barra final) o cadena vacía si no está configurada. */
export function leerUrlOnline(): string {
  let guardada: string;
  try {
    guardada = (localStorage.getItem(ONLINE_URL_KEY) ?? '').trim();
  } catch {
    guardada = '';
  }
  return normalizarUrlOnline(guardada) ?? normalizarUrlOnline(entornoOnline()) ?? '';
}

export function normalizarUrlOnline(valor: string): string | null {
  const limpio = valor.trim().replace(/\/+$/, '');
  if (!limpio) return null;
  try {
    const conProtocolo = /^https?:\/\//i.test(limpio) ? limpio : `https://${limpio}`;
    const url = new URL(conProtocolo);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, '')}`;
  } catch {
    return null;
  }
}

export function guardarUrlOnline(valor: string): string | null {
  const normalizada = normalizarUrlOnline(valor);
  try {
    if (normalizada) localStorage.setItem(ONLINE_URL_KEY, normalizada);
    else localStorage.removeItem(ONLINE_URL_KEY);
  } catch {
    // sin almacenamiento
  }
  return normalizada;
}

function urlSocket(base: string, ruta: string): string {
  // `base` ya está normalizada como http(s)://host[/ruta]; WebSocket usa ws(s)://.
  return `${base.replace(/^http/i, 'ws')}${ruta}`;
}

export function regionAproximada(): string {
  try {
    const zona = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
    const partes = zona.split('/');
    const ciudad = (partes[partes.length - 1] ?? '').replace(/[^A-Za-z]/g, '');
    if (ciudad) return ciudad.slice(0, 3).toUpperCase();
  } catch {
    // sin Intl
  }
  try {
    const idioma = navigator.language || 'es-ES';
    const pais = idioma.split('-')[1];
    if (pais) return pais.slice(0, 2).toUpperCase();
  } catch {
    // sin navigator
  }
  return 'GEN';
}

function idAleatorio(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    // fallback
  }
  return `u-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
}

export function cargarPerfilOnline(nombreDefecto = 'JUGADOR'): PerfilOnline {
  const base: PerfilOnline = {
    id: idAleatorio(),
    nombre: (nombreDefecto || 'JUGADOR').slice(0, 16),
    region: regionAproximada(),
    elo: 1000,
  };
  try {
    const raw = localStorage.getItem(ONLINE_PERFIL_KEY);
    if (!raw) {
      localStorage.setItem(ONLINE_PERFIL_KEY, JSON.stringify(base));
      return base;
    }
    const parsed = JSON.parse(raw) as Partial<PerfilOnline>;
    const perfil: PerfilOnline = {
      id: typeof parsed.id === 'string' && parsed.id ? parsed.id : base.id,
      nombre:
        typeof parsed.nombre === 'string' && parsed.nombre.trim()
          ? parsed.nombre.trim().slice(0, 16)
          : base.nombre,
      region:
        typeof parsed.region === 'string' && parsed.region.trim()
          ? parsed.region.trim().slice(0, 3).toUpperCase()
          : base.region,
      elo:
        typeof parsed.elo === 'number' && Number.isFinite(parsed.elo)
          ? Math.max(0, Math.min(4000, Math.round(parsed.elo)))
          : 1000,
    };
    return perfil;
  } catch {
    return base;
  }
}

export function guardarPerfilOnline(perfil: PerfilOnline): void {
  try {
    localStorage.setItem(ONLINE_PERFIL_KEY, JSON.stringify(perfil));
  } catch {
    // sin almacenamiento
  }
}

function parsearMensaje(texto: string): MensajeOnline | null {
  try {
    const valor: unknown = JSON.parse(texto);
    if (typeof valor !== 'object' || valor === null) return null;
    const msg = valor as Record<string, unknown>;
    if (typeof msg.t !== 'string') return null;
    return msg as unknown as MensajeOnline;
  } catch {
    return null;
  }
}

export class ClienteOnlineRealtime implements ClienteOnline {
  estado: ClienteOnline['estado'] = 'desconectado';
  private callbacks: CallbacksOnline;
  private ws: WebSocket | null = null;
  private manual = false;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private reconexionTimer: ReturnType<typeof setTimeout> | null = null;
  private parametrosUrl: string | null = null;
  private reintentos = 0;
  private permitirReconexion = false;

  constructor(callbacks: CallbacksOnline) {
    this.callbacks = callbacks;
  }

  setCallbacks(callbacks: CallbacksOnline): void {
    this.callbacks = callbacks;
  }

  private cambiarEstado(estado: ClienteOnline['estado'], detalle?: string): void {
    this.estado = estado;
    this.callbacks.onEstado(estado, detalle);
  }

  async crearSala(
    url: string,
    perfil: PerfilOnline,
    sala: { superficie: SurfaceId; formatoId: MatchFormatId; modo: MatchMode },
  ): Promise<{ codigo: string; token: string }> {
    const resp = await fetch(`${url}/api/salas`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: perfil.id,
        nombre: perfil.nombre,
        token: '',
        region: perfil.region,
        superficie: sala.superficie,
        formatoId: sala.formatoId,
        modo: sala.modo,
      }),
    });
    if (!resp.ok) throw new Error(`El servidor respondió ${resp.status}.`);
    const datos = (await resp.json()) as { ok?: boolean; codigo?: string; token?: string };
    if (!datos.ok || !datos.codigo || !datos.token) throw new Error('No se pudo crear la sala.');
    return { codigo: datos.codigo, token: datos.token };
  }

  async obtenerRanking(url: string, id?: string): Promise<RankingOnline> {
    const resp = await fetch(`${url}/api/ranking${id ? `?id=${encodeURIComponent(id)}` : ''}`);
    if (!resp.ok) throw new Error(`Ranking no disponible (${resp.status}).`);
    return (await resp.json()) as RankingOnline;
  }

  conectarSala(params: {
    url: string;
    codigo: string;
    token: string;
    perfil: PerfilOnline;
    permitirReconexion?: boolean;
  }): void {
    this.cerrarSocket();
    this.manual = false;
    this.permitirReconexion = params.permitirReconexion !== false;
    this.reintentos = 0;
    const qs = new URLSearchParams({
      token: params.token,
      id: params.perfil.id,
      nombre: params.perfil.nombre,
      region: params.perfil.region,
    });
    this.abrirSocket(
      urlSocket(params.url, `/api/ws/sala/${encodeURIComponent(params.codigo)}?${qs.toString()}`),
    );
  }

  buscar(params: {
    url: string;
    perfil: PerfilOnline;
    modo: 'rapida' | 'ranked';
    formatoId?: MatchFormatId;
    superficie?: SurfaceId;
  }): void {
    this.cerrarSocket();
    this.manual = false;
    this.permitirReconexion = false;
    this.reintentos = 0;
    const qs = new URLSearchParams({
      id: params.perfil.id,
      nombre: params.perfil.nombre,
      region: params.perfil.region,
      modo: params.modo,
      elo: String(params.perfil.elo),
    });
    if (params.formatoId) qs.set('formatoId', params.formatoId);
    if (params.superficie) qs.set('superficie', params.superficie);
    this.abrirSocket(urlSocket(params.url, `/api/ws/buscar?${qs.toString()}`));
  }

  private abrirSocket(url: string): void {
    this.parametrosUrl = url;
    this.cambiarEstado('conectando');
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      this.cambiarEstado('error', 'No se pudo abrir la conexión online.');
      return;
    }
    this.ws = ws;
    ws.addEventListener('open', () => {
      if (this.ws !== ws) return;
      this.reintentos = 0;
      this.cambiarEstado('conectado');
      this.iniciarPing();
    });
    ws.addEventListener('message', (ev) => {
      if (this.ws !== ws) return;
      const msg = parsearMensaje(String(ev.data));
      if (!msg) return;
      if (msg.t === 'pong') {
        this.callbacks.onLatencia?.(Date.now() - msg.ts);
        return;
      }
      this.callbacks.onMensaje(msg);
    });
    ws.addEventListener('close', (ev) => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.detenerPing();
      this.callbacks.onLatencia?.(null);
      if (this.manual) {
        this.cambiarEstado('desconectado');
        return;
      }
      if (this.permitirReconexion && ev.code !== 4002 && this.reintentos < 4) {
        this.reintentos += 1;
        this.cambiarEstado('conectando', `Reconectando (${this.reintentos}/4)…`);
        this.reconexionTimer = setTimeout(() => {
          if (this.parametrosUrl && !this.manual) this.abrirSocket(this.parametrosUrl);
        }, 900 * this.reintentos);
        return;
      }
      this.cambiarEstado('desconectado', 'La conexión online se ha cerrado.');
    });
    ws.addEventListener('error', () => {
      if (this.ws !== ws) return;
      // El evento close posterior se encarga de la reconexión o del error final.
    });
  }

  private iniciarPing(): void {
    this.detenerPing();
    this.enviar({ t: 'ping', ts: Date.now() });
    this.pingTimer = setInterval(() => {
      this.enviar({ t: 'ping', ts: Date.now() });
    }, 3000);
  }

  private detenerPing(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  enviar(datos: unknown): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(JSON.stringify(datos));
      return true;
    } catch {
      return false;
    }
  }

  cancelarBusqueda(): void {
    this.enviar({ t: 'cancelar' });
    this.desconectar();
  }

  cerrarSocket(): void {
    this.detenerPing();
    if (this.reconexionTimer) {
      clearTimeout(this.reconexionTimer);
      this.reconexionTimer = null;
    }
    const ws = this.ws;
    this.ws = null;
    if (ws) {
      try {
        ws.close(1000, 'cliente');
      } catch {
        // ya cerrado
      }
    }
  }

  desconectar(): void {
    this.manual = true;
    this.permitirReconexion = false;
    this.cerrarSocket();
    this.cambiarEstado('desconectado');
  }
}

export type { DatosPartidaOnline, MensajeOnline, PerfilOnline, RankingOnline, SalaOnline };
