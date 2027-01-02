/**
 * Cliente opcional para ranked global con Supabase (REST, sin dependencias).
 * La configuración (URL + anon key pública) se guarda SOLO en localStorage
 * del navegador. Nunca se incluyen claves secretas en el repositorio.
 */

export const RANKED_REMOTO_KEY = 'arcade_tennis_ranked_remoto_v1';
const SESION_REMOTA_KEY = 'arcade_tennis_ranked_sesion_v1';

export interface ConfigRankedRemoto {
  proveedor: 'supabase';
  url: string;
  anonKey: string;
}

export interface PerfilRankedRemoto {
  id: string;
  nombre: string;
  elo: number;
  elo_pico: number;
  temporada: string;
  victorias: number;
  derrotas: number;
  racha: number;
}

export interface EntradaClasificacionRemota {
  pos: number;
  nombre: string;
  elo: number;
  victorias: number;
  derrotas: number;
}

export interface ResultadoEnvioRemoto {
  ok: boolean;
  perfil?: PerfilRankedRemoto;
  error?: string;
}

function esUrlSupabaseValida(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.hostname === 'localhost' || u.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

export function leerConfigRankedRemoto(): ConfigRankedRemoto | null {
  try {
    const raw = localStorage.getItem(RANKED_REMOTO_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<ConfigRankedRemoto>;
    if (data.proveedor !== 'supabase') return null;
    if (typeof data.url !== 'string' || typeof data.anonKey !== 'string' || !data.anonKey) return null;
    if (!esUrlSupabaseValida(data.url)) return null;
    return {
      proveedor: 'supabase',
      url: data.url.replace(/\/+$/, ''),
      anonKey: data.anonKey,
    };
  } catch {
    return null;
  }
}

export function guardarConfigRankedRemoto(config: ConfigRankedRemoto): void {
  if (!esUrlSupabaseValida(config.url) || !config.anonKey) {
    throw new Error('Configuración de ranked remoto inválida');
  }
  localStorage.setItem(
    RANKED_REMOTO_KEY,
    JSON.stringify({ ...config, url: config.url.replace(/\/+$/, '') }),
  );
}

function leerTokenSesion(): string | null {
  try {
    return localStorage.getItem(SESION_REMOTA_KEY);
  } catch {
    return null;
  }
}

function guardarTokenSesion(token: string): void {
  try {
    localStorage.setItem(SESION_REMOTA_KEY, token);
  } catch {
    // almacenamiento no disponible
  }
}

function cabeceras(config: ConfigRankedRemoto, token: string | null): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    apikey: config.anonKey,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

/** Inicia sesión anónima de Supabase (requiere Anonymous Sign-Ins activado). */
export async function iniciarSesionAnonimaRemota(
  config: ConfigRankedRemoto,
  fetchImpl: typeof fetch = fetch,
): Promise<string | null> {
  const existente = leerTokenSesion();
  if (existente) return existente;
  try {
    const res = await fetchImpl(`${config.url}/auth/v1/signup`, {
      method: 'POST',
      headers: cabeceras(config, null),
      body: JSON.stringify({}),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { access_token?: string; session?: { access_token?: string } };
    const token = data.access_token ?? data.session?.access_token ?? null;
    if (token) guardarTokenSesion(token);
    return token;
  } catch {
    return null;
  }
}

/**
 * Envía un resultado ranked a la función RPC `ranked_apply_result`.
 * Si falla (sin red, RLS, configuración ausente) devuelve ok:false sin romper el juego.
 */
export async function enviarResultadoRankedRemoto(
  params: {
    nombre: string;
    rival: string;
    eloRival: number;
    gano: boolean;
    marcador: string;
    temporada: string;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<ResultadoEnvioRemoto> {
  const config = leerConfigRankedRemoto();
  if (!config) return { ok: false, error: 'sin_configuracion' };
  const token = await iniciarSesionAnonimaRemota(config, fetchImpl);
  if (!token) return { ok: false, error: 'sin_sesion' };
  try {
    const res = await fetchImpl(`${config.url}/rest/v1/rpc/ranked_apply_result`, {
      method: 'POST',
      headers: cabeceras(config, token),
      body: JSON.stringify({
        p_nombre: params.nombre.slice(0, 20),
        p_rival: params.rival.slice(0, 40),
        p_elo_rival: Math.max(0, Math.round(params.eloRival)),
        p_gano: params.gano,
        p_marcador: params.marcador.slice(0, 32),
        p_temporada: params.temporada,
      }),
    });
    if (!res.ok) return { ok: false, error: `http_${res.status}` };
    const perfil = (await res.json()) as PerfilRankedRemoto | PerfilRankedRemoto[];
    return { ok: true, perfil: Array.isArray(perfil) ? perfil[0] : perfil };
  } catch {
    return { ok: false, error: 'red' };
  }
}

/** Lee la clasificación global (vista pública `ranked_leaderboard`). */
export async function obtenerClasificacionRemota(
  limite = 50,
  fetchImpl: typeof fetch = fetch,
): Promise<EntradaClasificacionRemota[]> {
  const config = leerConfigRankedRemoto();
  if (!config) return [];
  try {
    const res = await fetchImpl(
      `${config.url}/rest/v1/ranked_leaderboard?select=pos,nombre,elo,victorias,derrotas&order=pos.asc&limit=${Math.max(1, Math.min(100, limite))}`,
      { headers: cabeceras(config, leerTokenSesion()) },
    );
    if (!res.ok) return [];
    const data = (await res.json()) as EntradaClasificacionRemota[];
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export function hayRankedRemotoConfigurado(): boolean {
  return leerConfigRankedRemoto() !== null;
}
