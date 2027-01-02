import type {
  ConfigSalaP2P,
  EstadoRed,
  EstadoRedP2P,
  GameInputState,
  MatchFormatId,
  MensajeRed,
  ResultadoTiming,
  RolRed,
  ShotType,
  SurfaceId,
  TimingQuality,
} from '../types/game';

export type CodigoErrorRed =
  | 'sin_webrtc'
  | 'codigo_vacio'
  | 'codigo_invalido'
  | 'invitacion_invalida'
  | 'respuesta_invalida'
  | 'mensaje_invalido'
  | 'conexion_fallida'
  | 'desconexion_remota';

/** Error tipado de la capa P2P con mensajes en español. */
export class ErrorRed extends Error {
  readonly codigo: CodigoErrorRed;

  constructor(codigo: CodigoErrorRed, mensaje: string) {
    super(mensaje);
    this.name = 'ErrorRed';
    this.codigo = codigo;
  }
}

export interface DescripcionSala {
  tipo: 'offer' | 'answer';
  sdp: string;
}

export const ICE_SERVERS_POR_DEFECTO: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
];

export interface CallbacksRed {
  onEstado?: (estado: EstadoRedP2P) => void;
  onMensaje?: (mensaje: MensajeRed) => void;
  onError?: (error: ErrorRed) => void;
  onDesconexion?: () => void;
}

export interface OpcionesRed {
  iceServers?: RTCIceServer[];
  iceTimeoutMs?: number;
  intervaloPingMs?: number;
  conexionTimeoutMs?: number;
}

/* ==================== CODIFICACIÓN BASE64URL ==================== */

function codificarBytesBase64Url(bytes: Uint8Array): string {
  let binario = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binario += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binario).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function decodificarBase64UrlBytes(codigo: string): Uint8Array {
  let base64 = codigo.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4 !== 0) base64 += '=';
  const binario = atob(base64);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i += 1) {
    bytes[i] = binario.charCodeAt(i);
  }
  return bytes;
}

/* ==================== COMPRESIÓN COMPACTA DE SDP ==================== */

const MAGIA_CODIGO_COMPACTO = 0x01;
const ESCAPE_SDP = 0xff;

/** Diccionario de fragmentos SDP frecuentes (se sustituyen por 1 byte 0x80..0xfe). */
const TOKENS_SDP: readonly string[] = [
  'm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n',
  'a=fingerprint:sha-256 ',
  'a=max-message-size:262144\r\n',
  'a=ice-options:trickle\r\n',
  'a=group:BUNDLE 0\r\n',
  'a=end-of-candidates\r\n',
  'a=extmap-allow-mixed\r\n',
  'a=sctp-port:5000\r\n',
  'a=setup:actpass\r\n',
  'a=setup:active\r\n',
  'o=- ',
  ' 2 IN IP4 127.0.0.1\r\n',
  'c=IN IP4 0.0.0.0\r\n',
  'a=rtcp-mux\r\n',
  'a=ice-ufrag:',
  'a=ice-pwd:',
  'a=candidate:',
  'a=sendrecv\r\n',
  'a=mid:0\r\n',
  ' generation 0',
  ' network-cost ',
  ' raddr 0.0.0.0',
  ' typ host',
  ' typ srflx',
  ' typ prflx',
  ' rport 0',
  ' ufrag ',
  's=-\r\n',
  't=0 0\r\n',
  'v=0\r\n',
  ' udp ',
  ' tcp ',
  ' foundation ',
  ' priority ',
  ' component-id 1',
  'a=',
  '\r\n',
];
const TOKENS_SDP_BYTES = TOKENS_SDP.map((t) => new TextEncoder().encode(t)).sort(
  (a, b) => b.length - a.length,
);

function comprimirSdp(sdp: string): Uint8Array {
  const src = new TextEncoder().encode(sdp);
  const out: number[] = [];
  let i = 0;
  while (i < src.length) {
    let encontrado = false;
    for (let t = 0; t < TOKENS_SDP_BYTES.length; t += 1) {
      const token = TOKENS_SDP_BYTES[t]!;
      if (i + token.length > src.length) continue;
      let igual = true;
      for (let k = 0; k < token.length; k += 1) {
        if (src[i + k] !== token[k]) {
          igual = false;
          break;
        }
      }
      if (igual) {
        out.push(0x80 + t);
        i += token.length;
        encontrado = true;
        break;
      }
    }
    if (encontrado) continue;
    const byte = src[i] ?? 0;
    if (byte >= 0x80) {
      out.push(ESCAPE_SDP, byte);
    } else {
      out.push(byte);
    }
    i += 1;
  }
  return Uint8Array.from(out);
}

function descomprimirSdp(bytes: Uint8Array): string {
  let resultado = '';
  for (let i = 0; i < bytes.length; i += 1) {
    const byte = bytes[i] ?? 0;
    if (byte === ESCAPE_SDP) {
      i += 1;
      resultado += String.fromCharCode(bytes[i] ?? 0);
    } else if (byte >= 0x80) {
      const token = TOKENS_SDP_BYTES[byte - 0x80];
      if (!token) throw new ErrorRed('codigo_invalido', 'El código de sala está corrupto o incompleto.');
      resultado += new TextDecoder().decode(token);
    } else {
      resultado += String.fromCharCode(byte);
    }
  }
  return resultado;
}

/**
 * Convierte una oferta o respuesta SDP en un código base64url compacto y seguro para pegar.
 * Formato nuevo: [0x01][tipo o/a][SDP comprimido con diccionario] en base64url.
 */
export function codificarCodigoSala(descripcion: DescripcionSala): string {
  if (
    !descripcion ||
    (descripcion.tipo !== 'offer' && descripcion.tipo !== 'answer') ||
    typeof descripcion.sdp !== 'string' ||
    !descripcion.sdp.trim()
  ) {
    throw new ErrorRed('codigo_invalido', 'La descripción de la sala no es válida.');
  }
  const comprimido = comprimirSdp(descripcion.sdp);
  const paquete = new Uint8Array(2 + comprimido.length);
  paquete[0] = MAGIA_CODIGO_COMPACTO;
  paquete[1] = descripcion.tipo === 'offer' ? 0x6f : 0x61;
  paquete.set(comprimido, 2);
  return codificarBytesBase64Url(paquete);
}

/** Prefijo base64url de `{"v":1,"t":"` (paquete generado por `codificarCodigoSala`). */
const PREFIJO_PAQUETE_SALA = 'eyJ2IjoxLCJ0Ijoi';

function decodificarCompacto(codigo: string): DescripcionSala {
  const limpio = codigo.replace(/=+$/, '');
  if (!/^[A-Za-z0-9_-]+$/.test(limpio)) {
    throw new ErrorRed('codigo_invalido', 'El código contiene caracteres no permitidos.');
  }

  let bytes: Uint8Array;
  try {
    bytes = decodificarBase64UrlBytes(limpio);
  } catch {
    throw new ErrorRed('codigo_invalido', 'El código de sala está corrupto o incompleto.');
  }

  // Formato compacto nuevo: [0x01][o|a][SDP comprimido]
  if (bytes.length >= 2 && bytes[0] === MAGIA_CODIGO_COMPACTO) {
    const tipoByte = bytes[1];
    if (tipoByte !== 0x6f && tipoByte !== 0x61) {
      throw new ErrorRed('codigo_invalido', 'El tipo de descripción SDP no es válido.');
    }
    let sdp: string;
    try {
      sdp = descomprimirSdp(bytes.subarray(2));
    } catch (error) {
      if (error instanceof ErrorRed) throw error;
      throw new ErrorRed('codigo_invalido', 'El código de sala está corrupto o incompleto.');
    }
    if (!sdp.trim()) {
      throw new ErrorRed('codigo_invalido', 'La descripción SDP del código está vacía.');
    }
    return { tipo: tipoByte === 0x6f ? 'offer' : 'answer', sdp };
  }

  // Formato legacy: JSON `{v,t,s}` codificado en base64url.
  let texto: string;
  try {
    texto = new TextDecoder().decode(bytes);
  } catch {
    throw new ErrorRed('codigo_invalido', 'El código de sala está corrupto o incompleto.');
  }

  let datos: unknown;
  try {
    datos = JSON.parse(texto);
  } catch {
    throw new ErrorRed('codigo_invalido', 'El código de sala no contiene datos válidos.');
  }

  if (!esObjeto(datos) || datos.v !== 1) {
    throw new ErrorRed('codigo_invalido', 'La versión del código de sala no es compatible.');
  }
  if (datos.t !== 'o' && datos.t !== 'a') {
    throw new ErrorRed('codigo_invalido', 'El tipo de descripción SDP no es válido.');
  }
  if (typeof datos.s !== 'string' || !datos.s.trim()) {
    throw new ErrorRed('codigo_invalido', 'La descripción SDP del código está vacía.');
  }

  return {
    tipo: datos.t === 'o' ? 'offer' : 'answer',
    sdp: datos.s,
  };
}

/**
 * Extrae posibles códigos cuando el usuario pega un mensaje de chat que envuelve el código
 * con texto, comillas, fences o saltos de línea. Devuelve candidatos de mayor a menor longitud.
 */
function extraerCandidatosCodigo(texto: string): string[] {
  const candidatos: string[] = [];
  if (texto.length > 20000) return candidatos;
  const runs = (texto.match(/[A-Za-z0-9_-]{16,}/g) ?? [])
    .sort((a, b) => b.length - a.length)
    .slice(0, 24);
  let total = 0;
  for (const run of runs) {
    const inicios = new Set<number>([0]);
    let desde = 0;
    while (desde < run.length) {
      const idx = run.indexOf(PREFIJO_PAQUETE_SALA, desde);
      if (idx < 0) break;
      inicios.add(idx);
      desde = idx + 1;
    }
    for (let i = 0; i < run.length - 1; i += 1) {
      if (run[i] === 'A' && run[i + 1] === 'W') inicios.add(i);
    }
    for (const inicio of Array.from(inicios).sort((a, b) => a - b)) {
      const secuencia = run.slice(inicio);
      if (secuencia.length < 16) continue;
      const recortesMaximos = Math.min(secuencia.length - 16, 512);
      for (let recorte = 0; recorte <= recortesMaximos; recorte += 1) {
        candidatos.push(secuencia.slice(0, secuencia.length - recorte));
        total += 1;
        if (total >= 2400) return candidatos;
      }
    }
  }
  return candidatos;
}

/**
 * Decodifica y valida un código de invitación o respuesta generado por esta capa.
 * Tolera códigos copiados desde chats: espacios, saltos de línea, comillas, fences,
 * caracteres invisibles y texto alrededor del código.
 */
export function decodificarCodigoSala(codigo: string): DescripcionSala {
  if (typeof codigo !== 'string') {
    throw new ErrorRed('codigo_invalido', 'El código de sala no es válido.');
  }
  let limpio = codigo.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  limpio = limpio.replace(/^```[A-Za-z0-9_-]*\s*/, '').replace(/```\s*$/, '').trim();
  for (let i = 0; i < 2; i += 1) {
    if (
      limpio.length >= 2 &&
      ((limpio.startsWith('"') && limpio.endsWith('"')) ||
        (limpio.startsWith("'") && limpio.endsWith("'")))
    ) {
      limpio = limpio.slice(1, -1).trim();
    }
  }
  const compacto = limpio.replace(/\s+/g, '');
  if (!compacto) {
    throw new ErrorRed('codigo_vacio', 'El código de sala está vacío.');
  }
  if (/^[A-Za-z0-9_-]+$/.test(compacto)) {
    return decodificarCompacto(compacto);
  }
  for (const candidato of extraerCandidatosCodigo(compacto)) {
    try {
      return decodificarCompacto(candidato);
    } catch {
      // Sigue recortando el final hasta encontrar el código completo.
    }
  }
  throw new ErrorRed('codigo_invalido', 'El código contiene caracteres no permitidos.');
}

/* ==================== VALIDACIÓN DEL PROTOCOLO ==================== */

const SUPERFICIES_VALIDAS: readonly SurfaceId[] = ['dura', 'tierra', 'hierba'];
const FORMATOS_VALIDOS: readonly MatchFormatId[] = [
  'tiebreak7',
  'muerte_subita',
  'rapido',
  'pro',
  'set',
  'partido',
  'cinco_sets',
];
const GOLPES_VALIDOS: readonly ShotType[] = [
  'flat',
  'topspin',
  'slice',
  'lob',
  'drop',
  'volley',
  'smash',
  'passing',
  'special',
];
const CALIDADES_VALIDAS: readonly TimingQuality[] = [
  'muy_temprano',
  'temprano',
  'perfecto',
  'tarde',
  'muy_tarde',
];
const FASES_VALIDAS = ['serving', 'rally', 'point_over', 'hawkeye', 'match_over'] as const;
const EVENTOS_VALIDOS = [
  'hit',
  'bounce',
  'net',
  'call',
  'crowd',
  'point_end',
  'game_end',
  'match_end',
  'hawkeye_start',
  'hawkeye_verdict',
] as const;

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function esNumeroFinito(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isFinite(valor);
}

function esBooleano(valor: unknown): valor is boolean {
  return typeof valor === 'boolean';
}

function esSuperficie(valor: unknown): valor is SurfaceId {
  return typeof valor === 'string' && SUPERFICIES_VALIDAS.includes(valor as SurfaceId);
}

function esFormatoId(valor: unknown): valor is MatchFormatId {
  return typeof valor === 'string' && FORMATOS_VALIDOS.includes(valor as MatchFormatId);
}

function esGolpe(valor: unknown): valor is ShotType {
  return typeof valor === 'string' && GOLPES_VALIDOS.includes(valor as ShotType);
}

function esCalidadTiming(valor: unknown): valor is TimingQuality {
  return typeof valor === 'string' && CALIDADES_VALIDAS.includes(valor as TimingQuality);
}

function esEntradaValida(valor: unknown): valor is GameInputState {
  if (!esObjeto(valor)) return false;
  if (!esNumeroFinito(valor.moveX) || !esNumeroFinito(valor.moveY)) return false;
  const booleanos = [
    'sprint',
    'downHeld',
    'flatHeld',
    'topspinHeld',
    'sliceHeld',
    'lobHeld',
    'flatPressed',
    'topspinPressed',
    'slicePressed',
    'lobPressed',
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
    'anyConfirmPressed',
    'gamepadConnected',
  ] as const;
  for (const campo of booleanos) {
    if (!esBooleano(valor[campo])) return false;
  }
  return typeof valor.gamepadName === 'string';
}

function esConfigSala(valor: unknown): valor is ConfigSalaP2P {
  if (!esObjeto(valor)) return false;
  return (
    esSuperficie(valor.superficie) &&
    esFormatoId(valor.formatoId) &&
    typeof valor.nombreHost === 'string' &&
    typeof valor.nombreInvitado === 'string' &&
    (valor.modo === undefined || valor.modo === 'singles' || valor.modo === 'doubles')
  );
}

function esResultadoTiming(valor: unknown): valor is ResultadoTiming {
  if (!esObjeto(valor)) return false;
  return (
    esCalidadTiming(valor.calidad) &&
    esNumeroFinito(valor.valorNormalizado) &&
    esNumeroFinito(valor.timestamp)
  );
}

function esPelotaValida(valor: unknown): boolean {
  if (!esObjeto(valor)) return false;
  return (
    esNumeroFinito(valor.x) &&
    esNumeroFinito(valor.y) &&
    esNumeroFinito(valor.z) &&
    esNumeroFinito(valor.vx) &&
    esNumeroFinito(valor.vy) &&
    esNumeroFinito(valor.vz) &&
    esGolpe(valor.shotType) &&
    esBooleano(valor.inPlay) &&
    esBooleano(valor.serveActive) &&
    esBooleano(valor.isSecondServe) &&
    esNumeroFinito(valor.lastSpeedKmh) &&
    esNumeroFinito(valor.totalBounces) &&
    Array.isArray(valor.trail) &&
    (valor.lastTeam === null || valor.lastTeam === 0 || valor.lastTeam === 1)
  );
}

function esActorRed(valor: unknown): boolean {
  if (!esObjeto(valor)) return false;
  if (typeof valor.id !== 'string') return false;
  const numeros = [
    'x',
    'y',
    'vx',
    'vy',
    'facing',
    'stamina',
    'con',
    'charge',
    'swingTimer',
    'diveTimer',
    'diveDirX',
    'diveDirY',
    'slideTimer',
    'splitStepTimer',
    'hitCooldown',
    'celebrationTimer',
    'offBalance',
  ] as const;
  for (const campo of numeros) {
    if (!esNumeroFinito(valor[campo])) return false;
  }
  const booleanos = ['charging', 'isPowerShot', 'serveVolleyArmed'] as const;
  for (const campo of booleanos) {
    if (!esBooleano(valor[campo])) return false;
  }
  return (
    esGolpe(valor.chargeShotType) &&
    esGolpe(valor.swingType) &&
    esCalidadTiming(valor.swingQuality)
  );
}

function esMarcadorValido(valor: unknown): boolean {
  if (!esObjeto(valor)) return false;
  return (
    Array.isArray(valor.sets) &&
    Array.isArray(valor.setGames) &&
    Array.isArray(valor.games) &&
    Array.isArray(valor.points) &&
    Array.isArray(valor.tiebreakPoints) &&
    esBooleano(valor.isTiebreak) &&
    (valor.serverTeam === 0 || valor.serverTeam === 1) &&
    esBooleano(valor.matchOver) &&
    (valor.winnerTeam === null || valor.winnerTeam === 0 || valor.winnerTeam === 1)
  );
}

function esTimingHudValido(valor: unknown): boolean {
  if (!esObjeto(valor)) return false;
  const numeros = ['cursor', 'perfectStart', 'perfectEnd', 'goodStart', 'goodEnd'] as const;
  for (const campo of numeros) {
    if (!esNumeroFinito(valor[campo])) return false;
  }
  return (
    esBooleano(valor.visible) &&
    typeof valor.label === 'string' &&
    esCalidadTiming(valor.quality)
  );
}

function esEventoRed(valor: unknown): boolean {
  if (!esObjeto(valor) || typeof valor.type !== 'string') return false;
  return (EVENTOS_VALIDOS as readonly string[]).includes(valor.type);
}

function esSnapshotValido(valor: unknown): boolean {
  if (!esObjeto(valor)) return false;
  if (
    typeof valor.fase !== 'string' ||
    !(FASES_VALIDAS as readonly string[]).includes(valor.fase)
  ) {
    return false;
  }
  const numeros = [
    'phaseTimer',
    'hitstopTimer',
    'slowMoTimer',
    'cameraShake',
    'flashTimer',
    'rallyHits',
    'elapsedSec',
    'serveAimOffset',
    'serveTimingPhase',
    'serveTossTime',
  ] as const;
  for (const campo of numeros) {
    if (!esNumeroFinito(valor[campo])) return false;
  }
  if (!esBooleano(valor.serveTossActive)) return false;
  if (!esPelotaValida(valor.pelota)) return false;
  if (!Array.isArray(valor.actores) || !valor.actores.every(esActorRed)) return false;
  if (!esMarcadorValido(valor.marcador)) return false;
  if (!esObjeto(valor.estadisticas)) return false;
  if (!Array.isArray(valor.marcas)) return false;
  if (!esObjeto(valor.hawkeye)) return false;
  if (!(valor.ultimaDecision === null || esObjeto(valor.ultimaDecision))) return false;
  if (!esTimingHudValido(valor.timingHud)) return false;
  if (!esResultadoTiming(valor.ultimoTiming)) return false;
  if (!esObjeto(valor.netRipple) || !esBooleano(valor.netRipple.active)) return false;
  if (!Array.isArray(valor.eventos) || !valor.eventos.every(esEventoRed)) return false;
  return true;
}

/** Valida de forma estructural un mensaje recibido por el DataChannel. */
export function validarMensajeRed(valor: unknown): valor is MensajeRed {
  if (!esObjeto(valor) || typeof valor.tipo !== 'string') return false;
  switch (valor.tipo) {
    case 'hola':
      return typeof valor.nombre === 'string' && valor.version === 1;
    case 'config_sala':
      return esConfigSala(valor);
    case 'listo':
      return esBooleano(valor.listo);
    case 'iniciar_partido':
      return esNumeroFinito(valor.semilla) && esConfigSala(valor.sala);
    case 'input_jugador':
      return esNumeroFinito(valor.secuencia) && esEntradaValida(valor.input);
    case 'estado_partido':
      return (
        esNumeroFinito(valor.secuencia) &&
        esNumeroFinito(valor.tiempo) &&
        esSnapshotValido(valor.estado)
      );
    case 'ping':
      return esNumeroFinito(valor.tiempo);
    case 'pong':
      return esNumeroFinito(valor.tiempo);
    default:
      return false;
  }
}

export function serializarMensaje(mensaje: MensajeRed): string {
  return JSON.stringify(mensaje);
}

export function parsearMensajeRed(texto: string): MensajeRed {
  if (typeof texto !== 'string' || !texto.trim()) {
    throw new ErrorRed('mensaje_invalido', 'El mensaje recibido está vacío.');
  }
  let datos: unknown;
  try {
    datos = JSON.parse(texto);
  } catch {
    throw new ErrorRed('mensaje_invalido', 'El mensaje recibido no es un JSON válido.');
  }
  if (!validarMensajeRed(datos)) {
    throw new ErrorRed('mensaje_invalido', 'El mensaje recibido no cumple el protocolo P2P.');
  }
  return datos;
}

/* ==================== CLIENTE WEBRTC NATIVO ==================== */

function normalizarError(error: unknown, prefijo: string): ErrorRed {
  if (error instanceof ErrorRed) return error;
  if (error instanceof Error && error.message) {
    return new ErrorRed('conexion_fallida', `${prefijo} ${error.message}`);
  }
  return new ErrorRed('conexion_fallida', prefijo);
}

export class ClienteRedP2P {
  private readonly callbacks: CallbacksRed;
  private readonly iceServers: RTCIceServer[];
  private readonly iceTimeoutMs: number;
  private readonly intervaloPingMs: number;
  private readonly conexionTimeoutMs: number;

  private pc: RTCPeerConnection | null = null;
  private canal: RTCDataChannel | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private conexionTimer: ReturnType<typeof setTimeout> | null = null;
  private cerrandoLocal = false;
  private sesionId = 0;
  private nombreLocal = '';
  private configSalaLocal: ConfigSalaP2P | null = null;

  private estadoRed: EstadoRedP2P = {
    rol: 'host',
    estado: 'desconectado',
    codigoInvitacion: '',
    codigoRespuesta: '',
    error: null,
    latenciaMs: null,
    rivalConectado: false,
  };

  constructor(callbacks: CallbacksRed = {}, opciones: OpcionesRed = {}) {
    this.callbacks = callbacks;
    this.iceServers = opciones.iceServers ?? ICE_SERVERS_POR_DEFECTO;
    this.iceTimeoutMs = opciones.iceTimeoutMs ?? 3500;
    this.intervaloPingMs = opciones.intervaloPingMs ?? 1500;
    this.conexionTimeoutMs = opciones.conexionTimeoutMs ?? 15000;
  }

  obtenerEstado(): EstadoRedP2P {
    return { ...this.estadoRed };
  }

  estaConectado(): boolean {
    return this.estadoRed.estado === 'conectado';
  }

  private actualizarEstado(parcial: Partial<EstadoRedP2P>): void {
    this.estadoRed = { ...this.estadoRed, ...parcial };
    this.callbacks.onEstado?.({ ...this.estadoRed });
  }

  private crearPeer(rol: RolRed): RTCPeerConnection {
    if (typeof RTCPeerConnection === 'undefined') {
      throw new ErrorRed(
        'sin_webrtc',
        'Este navegador no permite WebRTC (RTCPeerConnection). Ábrelo en HTTPS o localhost con un navegador actualizado.',
      );
    }

    this.limpiarConexion();
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    this.pc = pc;
    this.estadoRed = {
      ...this.estadoRed,
      rol,
      error: null,
      latenciaMs: null,
      rivalConectado: false,
    };

    pc.onconnectionstatechange = () => {
      if (this.cerrandoLocal || this.pc !== pc) return;
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.alFallarConexionPeer(
          'Se perdió la conexión P2P con el rival.',
          'No se pudo establecer la conexión P2P con el rival. Revisa el código de respuesta o genera una nueva invitación.',
        );
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (this.cerrandoLocal || this.pc !== pc) return;
      if (pc.iceConnectionState === 'failed') {
        this.alFallarConexionPeer(
          'No se pudo establecer la conexión P2P con el rival.',
          'No se pudo establecer la conexión P2P con el rival. Revisa el código de respuesta o genera una nueva invitación.',
        );
      }
    };

    if (rol === 'host') {
      const canal = pc.createDataChannel('arcade-tennis', { ordered: true });
      this.configurarCanal(canal);
    } else {
      pc.ondatachannel = (evento) => {
        if (!this.cerrandoLocal) this.configurarCanal(evento.channel);
      };
    }

    return pc;
  }

  private configurarCanal(canal: RTCDataChannel): void {
    this.canal = canal;
    canal.onopen = () => {
      if (!this.cerrandoLocal) this.alAbrirCanal();
    };
    canal.onclose = () => {
      if (this.canal !== canal) return;
      this.canal = null;
      if (!this.cerrandoLocal) this.desconexionRemota('El rival cerró la conexión.');
    };
    canal.onerror = () => {
      if (this.cerrandoLocal) return;
      this.callbacks.onError?.(
        new ErrorRed('conexion_fallida', 'Error en el canal de datos P2P.'),
      );
    };
    canal.onmessage = (evento) => {
      if (typeof evento.data === 'string') {
        this.recibirTexto(evento.data);
      } else {
        this.callbacks.onError?.(
          new ErrorRed('mensaje_invalido', 'Se recibió un mensaje binario no soportado.'),
        );
      }
    };
  }

  private alAbrirCanal(): void {
    if (this.cerrandoLocal) return;
    this.detenerTemporizadorConexion();
    this.iniciarPing();
    this.actualizarEstado({
      estado: 'conectado',
      rivalConectado: true,
      error: null,
      latenciaMs: null,
    });
    this.enviar({ tipo: 'hola', nombre: this.nombreLocal, version: 1 });
    if (this.estadoRed.rol === 'host' && this.configSalaLocal) {
      this.enviar({ tipo: 'config_sala', ...this.configSalaLocal });
    }
  }

  private iniciarPing(): void {
    this.detenerPing();
    const enviarPing = (): void => {
      if (this.canal?.readyState === 'open') {
        this.enviar({ tipo: 'ping', tiempo: Date.now() });
      }
    };
    enviarPing();
    this.pingTimer = setInterval(enviarPing, this.intervaloPingMs);
  }

  private detenerPing(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private detenerTemporizadorConexion(): void {
    if (this.conexionTimer !== null) {
      clearTimeout(this.conexionTimer);
      this.conexionTimer = null;
    }
  }

  private iniciarTemporizadorConexion(pc: RTCPeerConnection, sesion: number): void {
    this.detenerTemporizadorConexion();
    this.conexionTimer = setTimeout(() => {
      this.conexionTimer = null;
      if (
        this.cerrandoLocal ||
        this.pc !== pc ||
        this.sesionId !== sesion ||
        this.estadoRed.estado === 'conectado'
      ) {
        return;
      }
      this.abortarConexion(
        'No se pudo establecer la conexión P2P con el rival. Revisa el código de respuesta o genera una nueva invitación.',
      );
    }, this.conexionTimeoutMs);
  }

  /** Si el Host aún está conectando, vuelve a la pantalla de sala con error recuperable. */
  private alFallarConexionPeer(mensajeEnPartida: string, mensajeConectando: string): void {
    if (this.estadoRed.estado === 'conectando') {
      this.abortarConexion(mensajeConectando);
      return;
    }
    this.desconexionRemota(mensajeEnPartida);
  }

  private abortarConexion(mensaje: string): void {
    this.sesionId += 1;
    this.cerrandoLocal = true;
    this.limpiarConexion();
    this.cerrandoLocal = false;
    this.estadoRed.codigoInvitacion = '';
    this.fallar(new ErrorRed('conexion_fallida', mensaje));
  }

  private recibirTexto(texto: string): void {
    let mensaje: MensajeRed;
    try {
      mensaje = parsearMensajeRed(texto);
    } catch (error) {
      this.callbacks.onError?.(normalizarError(error, 'Mensaje recibido no válido.'));
      return;
    }

    if (mensaje.tipo === 'ping') {
      this.enviar({ tipo: 'pong', tiempo: mensaje.tiempo });
      return;
    }
    if (mensaje.tipo === 'pong') {
      const latencia = Math.max(0, Math.round(Date.now() - mensaje.tiempo));
      this.actualizarEstado({ latenciaMs: latencia });
      return;
    }
    this.callbacks.onMensaje?.(mensaje);
  }

  /** Encola un mensaje en el DataChannel; devuelve false si aún no está abierto. */
  enviar(mensaje: MensajeRed): boolean {
    if (!this.canal || this.canal.readyState !== 'open') return false;
    try {
      this.canal.send(serializarMensaje(mensaje));
      return true;
    } catch {
      return false;
    }
  }

  private esperarIceCompleta(pc: RTCPeerConnection): Promise<void> {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve) => {
      let resuelto = false;
      let temporizador: ReturnType<typeof setTimeout> | null = null;

      function finalizar(): void {
        if (resuelto) return;
        resuelto = true;
        if (temporizador !== null) clearTimeout(temporizador);
        pc.removeEventListener('icegatheringstatechange', alCambiarEstado);
        pc.removeEventListener('icecandidate', alCandidato);
        resolve();
      }

      function alCambiarEstado(): void {
        if (pc.iceGatheringState === 'complete') finalizar();
      }

      function alCandidato(evento: RTCPeerConnectionIceEvent): void {
        if (evento.candidate === null) finalizar();
      }

      pc.addEventListener('icegatheringstatechange', alCambiarEstado);
      pc.addEventListener('icecandidate', alCandidato);
      temporizador = setTimeout(finalizar, this.iceTimeoutMs);
    });
  }

  private limpiarConexion(): void {
    this.detenerPing();
    this.detenerTemporizadorConexion();
    if (this.canal) {
      this.canal.onopen = null;
      this.canal.onclose = null;
      this.canal.onerror = null;
      this.canal.onmessage = null;
      try {
        this.canal.close();
      } catch {
        // el canal ya estaba cerrado
      }
      this.canal = null;
    }
    if (this.pc) {
      this.pc.onconnectionstatechange = null;
      this.pc.oniceconnectionstatechange = null;
      this.pc.ondatachannel = null;
      try {
        this.pc.close();
      } catch {
        // la conexión ya estaba cerrada
      }
      this.pc = null;
    }
  }

  private fallar(error: ErrorRed): ErrorRed {
    this.actualizarEstado({
      estado: 'error',
      error: error.message,
      rivalConectado: false,
      latenciaMs: null,
    });
    this.callbacks.onError?.(error);
    return error;
  }

  private desconexionRemota(mensaje: string): void {
    if (this.cerrandoLocal) return;
    this.sesionId += 1;
    this.cerrandoLocal = true;
    this.limpiarConexion();
    this.cerrandoLocal = false;
    this.actualizarEstado({
      estado: 'error',
      error: mensaje,
      rivalConectado: false,
      latenciaMs: null,
    });
    const error = new ErrorRed('desconexion_remota', mensaje);
    this.callbacks.onError?.(error);
    this.callbacks.onDesconexion?.();
  }

  /** Crea una oferta SDP como Host y devuelve el código de invitación base64url. */
  async crearSalaHost(nombre: string, configSala: ConfigSalaP2P): Promise<string> {
    this.cerrandoLocal = false;
    this.nombreLocal = nombre.trim() || 'HOST';
    this.configSalaLocal = { ...configSala };
    this.actualizarEstado({
      rol: 'host',
      estado: 'generando_codigo',
      codigoInvitacion: '',
      codigoRespuesta: '',
      error: null,
      latenciaMs: null,
      rivalConectado: false,
    });

    const sesion = ++this.sesionId;
    try {
      const pc = this.crearPeer('host');
      const oferta = await pc.createOffer();
      await pc.setLocalDescription(oferta);
      if (this.pc !== pc || this.sesionId !== sesion) {
        throw new ErrorRed('conexion_fallida', 'La generación del código fue cancelada.');
      }
      await this.esperarIceCompleta(pc);
      if (this.pc !== pc || this.sesionId !== sesion) {
        throw new ErrorRed('conexion_fallida', 'La generación del código fue cancelada.');
      }
      const sdp = pc.localDescription?.sdp ?? oferta.sdp ?? '';
      if (!sdp.trim()) {
        throw new ErrorRed('conexion_fallida', 'No se pudo obtener la oferta SDP.');
      }
      const codigo = codificarCodigoSala({ tipo: 'offer', sdp });
      this.actualizarEstado({
        estado: 'esperando_respuesta',
        codigoInvitacion: codigo,
        error: null,
      });
      return codigo;
    } catch (error) {
      if (this.sesionId !== sesion) {
        throw normalizarError(error, 'La generación del código fue cancelada.');
      }
      this.limpiarConexion();
      throw this.fallar(
        normalizarError(error, 'No se pudo generar el código de invitación.'),
      );
    }
  }

  /** Aplica el código de respuesta del invitado y abre el DataChannel. */
  async conectarRespuestaHost(codigoRespuesta: string): Promise<void> {
    let descripcion: DescripcionSala;
    try {
      descripcion = decodificarCodigoSala(codigoRespuesta);
    } catch (error) {
      throw this.fallar(
        normalizarError(error, 'El código de respuesta no es válido.'),
      );
    }
    if (descripcion.tipo !== 'answer') {
      throw this.fallar(
        new ErrorRed(
          'respuesta_invalida',
          'Ese código es una invitación de Host, no una respuesta. Pide al Invitado su código de respuesta.',
        ),
      );
    }
    const pc = this.pc;
    if (!pc) {
      throw this.fallar(
        new ErrorRed(
          'conexion_fallida',
          'Primero genera un código de invitación como Host.',
        ),
      );
    }

    const sesion = ++this.sesionId;
    this.actualizarEstado({ estado: 'conectando', error: null });
    try {
      await pc.setRemoteDescription({ type: 'answer', sdp: descripcion.sdp });
    } catch (error) {
      if (this.sesionId !== sesion) {
        throw normalizarError(error, 'La conexión fue cancelada.');
      }
      this.limpiarConexion();
      this.estadoRed.codigoInvitacion = '';
      throw this.fallar(
        normalizarError(
          error,
          'No se pudo conectar con el rival. Revisa el código de respuesta.',
        ),
      );
    }
    if (this.pc !== pc || this.sesionId !== sesion || this.cerrandoLocal) return;
    if (this.estadoRed.estado === 'conectando') {
      this.iniciarTemporizadorConexion(pc, sesion);
    }
  }

  /** Procesa la invitación como Invitado y devuelve el código de respuesta base64url. */
  async unirseSalaInvitado(codigoInvitacion: string, nombre: string): Promise<string> {
    let oferta: DescripcionSala;
    try {
      oferta = decodificarCodigoSala(codigoInvitacion);
    } catch (error) {
      throw this.fallar(
        normalizarError(error, 'El código de invitación no es válido.'),
      );
    }
    if (oferta.tipo !== 'offer') {
      throw this.fallar(
        new ErrorRed(
          'invitacion_invalida',
          'Ese código es una respuesta de Invitado, no una invitación de Host. Pide al Host que te envíe su código de invitación.',
        ),
      );
    }

    this.cerrandoLocal = false;
    this.nombreLocal = nombre.trim() || 'INVITADO';
    this.configSalaLocal = null;
    this.actualizarEstado({
      rol: 'invitado',
      estado: 'generando_codigo',
      codigoInvitacion: codigoInvitacion.trim().replace(/\s+/g, ''),
      codigoRespuesta: '',
      error: null,
      latenciaMs: null,
      rivalConectado: false,
    });

    const sesion = ++this.sesionId;
    try {
      const pc = this.crearPeer('invitado');
      await pc.setRemoteDescription({ type: 'offer', sdp: oferta.sdp });
      if (this.pc !== pc || this.sesionId !== sesion) {
        throw new ErrorRed('conexion_fallida', 'La generación del código fue cancelada.');
      }
      const respuesta = await pc.createAnswer();
      await pc.setLocalDescription(respuesta);
      if (this.pc !== pc || this.sesionId !== sesion) {
        throw new ErrorRed('conexion_fallida', 'La generación del código fue cancelada.');
      }
      await this.esperarIceCompleta(pc);
      if (this.pc !== pc || this.sesionId !== sesion) {
        throw new ErrorRed('conexion_fallida', 'La generación del código fue cancelada.');
      }
      const sdp = pc.localDescription?.sdp ?? respuesta.sdp ?? '';
      if (!sdp.trim()) {
        throw new ErrorRed('conexion_fallida', 'No se pudo obtener la respuesta SDP.');
      }
      const codigo = codificarCodigoSala({ tipo: 'answer', sdp });
      this.actualizarEstado({
        estado: 'esperando_respuesta',
        codigoRespuesta: codigo,
        error: null,
      });
      return codigo;
    } catch (error) {
      if (this.sesionId !== sesion) {
        throw normalizarError(error, 'La generación del código fue cancelada.');
      }
      this.limpiarConexion();
      throw this.fallar(
        normalizarError(error, 'No se pudo generar el código de respuesta.'),
      );
    }
  }

  /** Cierra DataChannel y PeerConnection y deja la sesión en estado desconectado. */
  desconectar(): void {
    this.sesionId += 1;
    this.cerrandoLocal = true;
    this.limpiarConexion();
    this.nombreLocal = '';
    this.configSalaLocal = null;
    this.estadoRed = {
      rol: this.estadoRed.rol,
      estado: 'desconectado',
      codigoInvitacion: '',
      codigoRespuesta: '',
      error: null,
      latenciaMs: null,
      rivalConectado: false,
    };
    this.cerrandoLocal = false;
    this.callbacks.onEstado?.({ ...this.estadoRed });
  }
}

/** Devuelve la etiqueta legible en español de un estado de conexión. */
export function etiquetaEstadoRed(estado: EstadoRed): string {
  switch (estado) {
    case 'desconectado':
      return 'Desconectado';
    case 'generando_codigo':
      return 'Generando código…';
    case 'esperando_respuesta':
      return 'Esperando respuesta del rival…';
    case 'conectando':
      return 'Conectando con el rival…';
    case 'conectado':
      return 'Conectado';
    case 'error':
      return 'Error de conexión';
  }
}
