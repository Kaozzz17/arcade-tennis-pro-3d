import type {
  MatchFormatId,
  MatchMode,
  SnapshotPartido,
  SurfaceId,
} from './game';

export type ModoSalaOnline = 'rapida' | 'ranked' | 'privada';
export type EstadoConexionOnline = 'desconectado' | 'conectando' | 'conectado' | 'error';

export interface PerfilOnline {
  id: string;
  nombre: string;
  region: string;
  elo: number;
}

export interface SalaOnline {
  superficie: SurfaceId;
  formatoId: MatchFormatId;
  modo: MatchMode;
  modoSala: ModoSalaOnline;
  nombreHost: string;
  nombreInvitado: string;
}

export interface AsientoSalaOnline {
  nombre: string;
  region: string;
  elo: number;
  conectado: boolean;
}

export interface ResultadoRankedOnline {
  elo: number;
  delta: number;
}

/** Estado de la fase Retro Slam activa en el servidor online (null si no hay pausa). */
export interface EstadoFaseOnline {
  asiento: 0 | 1;
  fase: 'apuntar' | 'impacto';
  tipo: 'golpe' | 'saque';
  duracion?: number;
  factorRadio?: number;
  clutch?: boolean;
}

/** Acción de fase que envía el cliente al servidor online. */
export type AccionFaseOnline =
  | { t: 'fase_accion'; accion: 'apuntar'; potencia: number; direccion: number }
  | { t: 'fase_accion'; accion: 'impacto'; efecto: 'flat' | 'topspin' | 'slice' | 'lob' | 'drop' }
  | { t: 'fase_accion'; accion: 'fallo' };

export type MensajeOnline =
  | {
      t: 'bienvenido';
      asiento: 0 | 1;
      codigo: string;
      sala: SalaOnline;
      rival: string | null;
      estado: 'espera' | 'jugando' | 'fin';
      token: string;
    }
  | {
      t: 'sala';
      codigo: string;
      estado: 'espera' | 'jugando' | 'fin';
      sala: SalaOnline;
      listo: [boolean, boolean];
      asientos: AsientoSalaOnline[];
    }
  | {
      t: 'inicio';
      semilla: number;
      sala: SalaOnline;
      codigo: string;
      asientos: string[];
    }
  | { t: 'estado'; sec: number; estado: SnapshotPartido }
  | { t: 'fase'; estado: EstadoFaseOnline | null }
  | {
      t: 'fin';
      ganador: 0 | 1;
      marcador: string;
      ranked: ResultadoRankedOnline | null;
    }
  | { t: 'espera'; posicion: number; elo: number; modo: 'rapida' | 'ranked' }
  | {
      t: 'emparejado';
      codigo: string;
      token: string;
      sala: SalaOnline;
      rival: string;
      region: string;
      eloRival: number;
      asiento: 0 | 1;
    }
  | { t: 'sin_rival'; bot: boolean; esperaMs: number }
  | { t: 'cancelado' }
  | { t: 'error'; mensaje: string }
  | { t: 'pong'; ts: number };

export interface RankingOnline {
  temporada: string;
  clasificacion: Array<{
    pos: number;
    nombre: string;
    elo: number;
    region: string;
    partidas: number;
    ganadas: number;
  }>;
  yo: {
    id: string;
    nombre: string;
    elo: number;
    region: string;
    partidas: number;
    ganadas: number;
  } | null;
}

export interface DatosPartidaOnline {
  sala: SalaOnline;
  semilla: number;
  codigo: string;
  asiento: 0 | 1;
  nombreLocal: string;
  nombreRival: string;
  cliente: ClienteOnline;
}

export interface ClienteOnline {
  estado: EstadoConexionOnline;
  setCallbacks: (callbacks: {
    onMensaje: (mensaje: MensajeOnline) => void;
    onEstado: (estado: EstadoConexionOnline, detalle?: string) => void;
    onLatencia?: (ms: number | null) => void;
  }) => void;
  crearSala: (
    url: string,
    perfil: PerfilOnline,
    sala: { superficie: SurfaceId; formatoId: MatchFormatId; modo: MatchMode },
  ) => Promise<{ codigo: string; token: string }>;
  obtenerRanking: (url: string, id?: string) => Promise<RankingOnline>;
  conectarSala: (params: {
    url: string;
    codigo: string;
    token: string;
    perfil: PerfilOnline;
    permitirReconexion?: boolean;
  }) => void;
  buscar: (params: {
    url: string;
    perfil: PerfilOnline;
    modo: 'rapida' | 'ranked';
    formatoId?: MatchFormatId;
    superficie?: SurfaceId;
  }) => void;
  enviar: (datos: unknown) => boolean;
  cancelarBusqueda: () => void;
  cerrarSocket: () => void;
  desconectar: () => void;
}
