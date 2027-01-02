/**
 * Servidor autoritativo de Arcade Tennis Pro (Cloudflare Workers + Durable Objects).
 *
 * - `SalaPartida`: una Durable Object por partida. Simula el partido con el mismo
 *   motor determinista del cliente, recibe solo entradas de los jugadores y difunde
 *   snapshots. Los clientes no calculan el marcador ni el resultado.
 * - `Lobby`: Durable Object global para emparejamiento, salas privadas y ranked.
 *
 * Endpoints HTTP:
 *   GET  /api/salud
 *   POST /api/salas                 (crea sala privada)
 *   GET  /api/ws/sala/:codigo       (WebSocket de la sala)
 *   GET  /api/ws/buscar             (WebSocket de emparejamiento)
 *   GET  /api/ranking?id=...        (clasificación global)
 */

import { MATCH_FORMATS, QUICK_MATCH_PRESETS } from '../../src/core/constants';
import {
  SistemaFasesRetro,
  debeCongelarGolpeParaActor,
  normalizarEfectoFase,
} from '../../src/engine/fasesRetro';
import { PartidaArcade } from '../../src/engine/partidaArcade';
import { formatScoreSummary } from '../../src/engine/partido';
import { crearRngSemilla, crearSnapshotPartido } from '../../src/engine/sincronizacion';
import type {
  ActorConfig,
  EventoRed,
  GameInputState,
  MatchConfig,
  MatchFormatId,
  MatchMode,
  ShotType,
  SnapshotPartido,
  SurfaceId,
} from '../../src/types/game';
import type { EstadoFaseOnline } from '../../src/types/online';

export interface Env {
  SALA: DurableObjectNamespace;
  LOBBY: DurableObjectNamespace;
}

type ModoSala = 'rapida' | 'ranked' | 'privada';

interface AsientoMeta {
  id: string;
  nombre: string;
  token: string;
  region: string;
  elo: number;
}

interface PerfilRanked {
  id: string;
  nombre: string;
  elo: number;
  region: string;
  partidas: number;
  ganadas: number;
}

interface DatosSala {
  superficie: SurfaceId;
  formatoId: MatchFormatId;
  modo: MatchMode;
  modoSala: ModoSala;
  nombreHost: string;
  nombreInvitado: string;
}

const CABECERAS_CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const SUPERFICIES: readonly SurfaceId[] = ['dura', 'tierra', 'hierba'];
const FORMATOS = Object.keys(MATCH_FORMATS) as MatchFormatId[];
const TIPOS_EVENTO = new Set([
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
]);
const CAMPOS_EDGE = [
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
const CAMPOS_BOOLEANOS = [
  'sprint',
  'downHeld',
  'flatHeld',
  'topspinHeld',
  'sliceHeld',
  'lobHeld',
  'passingHeld',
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
  'gamepadConnected',
] as const;

const PALABRAS_BLOQUEADAS = ['puta', 'puto', 'mierda', 'gilipollas', 'cabron', 'cabrón', 'fuck', 'shit', 'nigger', 'idiota'];

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CABECERAS_CORS },
  });
}

function sanitizarNombre(valor: unknown): string {
  const crudo = typeof valor === 'string' ? valor : '';
  // Conserva letras (con acentos), números, espacio y guion bajo; limita longitud.
  let limpio = '';
  for (const ch of crudo.normalize('NFC')) {
    if (/[\p{L}\p{N} _.-]/u.test(ch)) limpio += ch;
    if (limpio.length >= 16) break;
  }
  limpio = limpio.trim().replace(/\s+/g, ' ');
  const minus = limpio.toLowerCase();
  const ofensiva = PALABRAS_BLOQUEADAS.some((p) => minus.includes(p));
  if (ofensiva) limpio = limpio.replace(/[aeiouáéíóú]/gi, '*');
  return limpio || 'JUGADOR';
}

function limitar(valor: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, valor));
}

function tokenAleatorio(): string {
  return crypto.randomUUID().replace(/-/g, '');
}

function generarCodigoSala(): string {
  const alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  let salida = '';
  for (const b of bytes) salida += alfabeto[b % alfabeto.length] ?? 'A';
  return salida;
}

function parsearSalaConfig(valor: unknown): { superficie: SurfaceId; formatoId: MatchFormatId; modo: MatchMode } | null {
  if (typeof valor !== 'object' || valor === null) return null;
  const v = valor as Record<string, unknown>;
  if (typeof v.superficie !== 'string' || !SUPERFICIES.includes(v.superficie as SurfaceId)) return null;
  if (typeof v.formatoId !== 'string' || !FORMATOS.includes(v.formatoId as MatchFormatId)) return null;
  if (v.modo !== 'singles' && v.modo !== 'doubles') return null;
  return {
    superficie: v.superficie as SurfaceId,
    formatoId: v.formatoId as MatchFormatId,
    modo: v.modo,
  };
}

function entradaNeutral(): GameInputState {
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

function sanitizarEntrada(valor: unknown): GameInputState | null {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) return null;
  const v = valor as Record<string, unknown>;
  if (typeof v.moveX !== 'number' || !Number.isFinite(v.moveX)) return null;
  if (typeof v.moveY !== 'number' || !Number.isFinite(v.moveY)) return null;
  const salida = entradaNeutral();
  salida.moveX = limitar(v.moveX, -1, 1);
  salida.moveY = limitar(v.moveY, -1, 1);
  for (const campo of CAMPOS_BOOLEANOS) {
    salida[campo] = Boolean(v[campo]);
  }
  const golpesValidos: readonly string[] = ['flat', 'topspin', 'slice', 'lob', 'drop', 'passing'];
  if (typeof v.punteroX === 'number' && Number.isFinite(v.punteroX)) {
    salida.punteroX = limitar(v.punteroX, -1, 1);
  }
  if (typeof v.punteroY === 'number' && Number.isFinite(v.punteroY)) {
    salida.punteroY = limitar(v.punteroY, -1, 1);
  }
  if (typeof v.golpeRaton === 'string' && golpesValidos.includes(v.golpeRaton)) {
    salida.golpeRaton = v.golpeRaton as ShotType;
  }
  salida.ratonGolpe = Boolean(v.ratonGolpe);
  return salida;
}

function crearConfigSala(
  sala: DatosSala,
  asientos: readonly AsientoMeta[],
  semilla: number,
): MatchConfig {
  const preset = QUICK_MATCH_PRESETS[0]!;
  const presetRival = QUICK_MATCH_PRESETS[1]!;
  const statsBase = { pot: 0.78, pre: 0.78, saq: 0.76, vel: 0.78, res: 0.8 };
  const nombre0 = asientos[0]?.nombre ?? 'HOST';
  const nombre1 = asientos[1]?.nombre ?? 'INVITADO';
  const actor = (
    id: string,
    name: string,
    country: string,
    team: 0 | 1,
    controller: ActorConfig['controller'],
    doublesSide: ActorConfig['doublesSide'],
    shirt: string,
    pelo: string,
    piel: string,
  ): ActorConfig => ({
    id,
    name,
    country,
    team,
    controller,
    doublesSide,
    style: 'equilibrado',
    favSurface: sala.superficie,
    shirt,
    shorts: '#0f172a',
    pelo,
    piel,
    stats: { ...statsBase },
    difficulty: 'pro',
  });
  const actors: ActorConfig[] = [
    actor('host', nombre0, 'HST', 0, 'human', 'deuce', '#d6fe00', '#2c1d13', '#e0b48d'),
    actor('invitado', nombre1, 'RIV', 1, 'human', 'deuce', '#38bdf8', '#1f2937', '#f0c8a0'),
  ];
  if (sala.modo === 'doubles') {
    actors.push(
      actor('partner_host', preset.name, preset.country, 0, 'ai', 'ad', '#a3e635', preset.hair, preset.skin),
      actor('partner_invitado', presetRival.name, presetRival.country, 1, 'ai', 'ad', '#0ea5e9', presetRival.hair, presetRival.skin),
    );
  }
  return {
    context: 'multijugador',
    mode: sala.modo,
    surface: sala.superficie,
    difficulty: 'pro',
    format: { ...MATCH_FORMATS[sala.formatoId] },
    actors,
    tournamentName: `ONLINE · ${nombre0} vs ${nombre1}`,
    roundName: sala.modoSala === 'ranked' ? 'Ranked online' : 'Online global',
    matchSeed: semilla,
    tecnicasPermitidas: false,
  };
}

/* ============================ DURABLE OBJECT: SALA ============================ */

export class SalaPartida implements DurableObject {
  private readonly ctx: DurableObjectState;
  private readonly env: Env;
  private codigo = '';
  private sala: DatosSala | null = null;
  private asientos: AsientoMeta[] = [];
  private listos: [boolean, boolean] = [false, false];
  private autoInicio = false;
  private sockets: [WebSocket | null, WebSocket | null] = [null, null];
  private estado: 'espera' | 'jugando' | 'fin' = 'espera';
  private match: PartidaArcade | null = null;
  private temporizador: ReturnType<typeof setInterval> | null = null;
  private temporizadorAbandono: ReturnType<typeof setTimeout> | null = null;
  private ultimoTick = 0;
  private secuencia = 0;
  private ultimoSnapshot: SnapshotPartido | null = null;
  private eventosPendientes: EventoRed[] = [];
  private readonly entradas: [GameInputState, GameInputState] = [entradaNeutral(), entradaNeutral()];
  private readonly pendientes: [Set<string>, Set<string>] = [new Set(), new Set()];
  private readonly ventanaMensajes: [number[], number[]] = [[], []];
  private resultadoEnviado = false;
  private readonly fases = new SistemaFasesRetro();
  private faseAsiento: 0 | 1 | null = null;
  private faseInicioImpactoMs = 0;

  constructor(ctx: DurableObjectState, env: Env) {
    this.ctx = ctx;
    this.env = env;
    this.ctx.blockConcurrencyWhile(async () => {
      const guardado = await this.ctx.storage.get<{
        codigo: string;
        sala: DatosSala;
        asientos: AsientoMeta[];
        autoInicio: boolean;
      }>('sala');
      if (guardado) {
        this.codigo = guardado.codigo;
        this.sala = guardado.sala;
        this.asientos = guardado.asientos;
        this.autoInicio = guardado.autoInicio;
      }
    });
  }

  private async persistir(): Promise<void> {
    if (!this.sala) return;
    await this.ctx.storage.put('sala', {
      codigo: this.codigo,
      sala: this.sala,
      asientos: this.asientos,
      autoInicio: this.autoInicio,
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
      return this.manejarWebSocket(request, url);
    }
    if (url.pathname === '/crear' && request.method === 'POST') {
      try {
        const body = (await request.json()) as {
          codigo?: unknown;
          sala?: unknown;
          asientos?: unknown;
          autoInicio?: unknown;
        };
        const datos = parsearSalaConfig(body.sala);
        if (typeof body.codigo !== 'string' || !datos || !Array.isArray(body.asientos)) {
          return json({ ok: false, error: 'sala_invalida' }, 400);
        }
        const asientos: AsientoMeta[] = [];
        for (const bruto of body.asientos.slice(0, 2)) {
          if (typeof bruto !== 'object' || bruto === null) continue;
          const a = bruto as Record<string, unknown>;
          if (typeof a.token !== 'string' || typeof a.nombre !== 'string') return json({ ok: false, error: 'asiento_invalido' }, 400);
          asientos.push({
            id: typeof a.id === 'string' && a.id ? a.id.slice(0, 64) : crypto.randomUUID(),
            nombre: sanitizarNombre(a.nombre),
            token: a.token.slice(0, 80),
            region: typeof a.region === 'string' ? a.region.slice(0, 8) : '??',
            elo: typeof a.elo === 'number' && Number.isFinite(a.elo) ? limitar(Math.round(a.elo), 0, 4000) : 1000,
          });
        }
        if (asientos.length === 0) return json({ ok: false, error: 'sin_asientos' }, 400);
        if (!asientos[0] || !asientos[0].nombre) return json({ ok: false, error: 'sin_host' }, 400);
        this.codigo = body.codigo;
        const modoSalaBruto = (body.sala as Record<string, unknown>).modoSala;
        const modoSala: ModoSala =
          modoSalaBruto === 'rapida' || modoSalaBruto === 'ranked' || modoSalaBruto === 'privada'
            ? modoSalaBruto
            : 'privada';
        this.sala = {
          superficie: datos.superficie,
          formatoId: datos.formatoId,
          modo: datos.modo,
          modoSala,
          nombreHost: asientos[0].nombre,
          nombreInvitado: asientos[1]?.nombre ?? 'INVITADO',
        };
        this.asientos = asientos;
        this.autoInicio = Boolean(body.autoInicio);
        this.estado = 'espera';
        await this.persistir();
        return json({ ok: true, codigo: this.codigo });
      } catch {
        return json({ ok: false, error: 'json_invalido' }, 400);
      }
    }
    return json({ ok: false, error: 'no_encontrado' }, 404);
  }

  private manejarWebSocket(_request: Request, url: URL): Response {
    if (!this.sala) return json({ ok: false, error: 'sala_no_creada' }, 409);
    if (this.estado === 'fin') return json({ ok: false, error: 'partida_terminada' }, 409);
    const par = new WebSocketPair();
    const cliente = par[0];
    const servidor = par[1];
    const token = (url.searchParams.get('token') ?? '').slice(0, 80);
    let idx = this.asientos.findIndex((a) => a.token === token);
    if (idx < 0) {
      if (this.asientos.length < 2) {
        const nuevo: AsientoMeta = {
          id: (url.searchParams.get('id') ?? crypto.randomUUID()).slice(0, 64),
          nombre: sanitizarNombre(url.searchParams.get('nombre') ?? 'INVITADO'),
          token: token || tokenAleatorio(),
          region: (url.searchParams.get('region') ?? '??').slice(0, 8),
          elo: 1000,
        };
        idx = this.asientos.length;
        this.asientos.push(nuevo);
        if (this.sala) this.sala.nombreInvitado = nuevo.nombre;
        void this.persistir();
      } else {
        return json({ ok: false, error: 'sala_llena' }, 409);
      }
    }
    const asiento = idx as 0 | 1;
    // Si había un socket antiguo en ese asiento, se sustituye (reconexión).
    const anterior = this.sockets[asiento];
    this.sockets[asiento] = servidor;
    servidor.accept();
    servidor.addEventListener('message', (ev) => this.alRecibirMensaje(asiento, servidor, ev.data));
    servidor.addEventListener('close', () => this.alCerrar(asiento, servidor));
    servidor.addEventListener('error', () => this.alCerrar(asiento, servidor));
    if (anterior && anterior !== servidor) {
      try {
        anterior.close(4001, 'reemplazado');
      } catch {
        // ya cerrado
      }
    }
    if (this.temporizadorAbandono) {
      clearTimeout(this.temporizadorAbandono);
      this.temporizadorAbandono = null;
    }
    this.enviarA(servidor, {
      t: 'bienvenido',
      asiento,
      codigo: this.codigo,
      sala: this.sala,
      rival: this.asientos[asiento === 0 ? 1 : 0]?.nombre ?? null,
      estado: this.estado,
      token: this.asientos[asiento]?.token ?? token,
    });
    this.emitirEstadoSala();
    if (this.estado === 'jugando' && this.ultimoSnapshot) {
      this.enviarA(servidor, { t: 'estado', sec: this.secuencia, estado: this.ultimoSnapshot });
    }
    if (this.estado === 'jugando' && this.faseAsiento !== null) {
      this.enviarA(servidor, { t: 'fase', estado: this.estadoFaseOnline() });
    }
    if (this.estado === 'espera') {
      this.comprobarInicio();
    }
    return new Response(null, { status: 101, webSocket: cliente });
  }

  private alCerrar(asiento: 0 | 1, ws: WebSocket): void {
    if (this.sockets[asiento] !== ws) return;
    this.sockets[asiento] = null;
    if (this.estado === 'jugando' && !this.sockets[0] && !this.sockets[1]) {
      this.temporizadorAbandono = setTimeout(() => {
        if (this.estado === 'jugando' && !this.sockets[0] && !this.sockets[1]) {
          this.detenerTemporizador();
          this.estado = 'fin';
        }
      }, 45000);
    }
  }

  private alRecibirMensaje(asiento: 0 | 1, ws: WebSocket, datos: unknown): void {
    if (this.sockets[asiento] !== ws) return;
    if (typeof datos !== 'string' || datos.length > 4096) {
      this.enviarA(ws, { t: 'error', mensaje: 'Mensaje demasiado grande o inválido.' });
      return;
    }
    const ahora = Date.now();
    const ventana = this.ventanaMensajes[asiento];
    while (ventana.length > 0 && ahora - (ventana[0] ?? 0) > 1000) ventana.shift();
    if (ventana.length >= 80) return; // límite anti-abuso: 80 mensajes/s
    ventana.push(ahora);
    let msg: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(datos);
      if (typeof parsed !== 'object' || parsed === null) return;
      msg = parsed as Record<string, unknown>;
    } catch {
      return;
    }
    const t = msg.t;
    if (t === 'ping') {
      this.enviarA(ws, { t: 'pong', ts: msg.ts });
      return;
    }
    if (t === 'listo') {
      if (this.estado !== 'espera') return;
      this.listos[asiento] = Boolean(msg.listo);
      this.emitirEstadoSala();
      this.comprobarInicio();
      return;
    }
    if (t === 'input') {
      if (this.estado !== 'jugando' || this.faseAsiento !== null) return;
      const entrada = sanitizarEntrada(msg.input);
      if (!entrada) return;
      this.entradas[asiento] = entrada;
      const pendientes = this.pendientes[asiento];
      for (const campo of CAMPOS_EDGE) {
        if (entrada[campo]) pendientes.add(campo);
      }
      return;
    }
    if (t === 'fase_accion') {
      this.alRecibirAccionFase(asiento, msg);
      return;
    }
  }

  private estadoFaseOnline(): EstadoFaseOnline | null {
    if (this.faseAsiento === null) return null;
    const estado: EstadoFaseOnline = {
      asiento: this.faseAsiento,
      fase: this.fases.fase === 'impacto' ? 'impacto' : 'apuntar',
      tipo: this.fases.tipo,
    };
    if (this.fases.fase === 'impacto') {
      estado.duracion = this.fases.duracion;
      estado.factorRadio = this.fases.factorRadio;
      estado.clutch = this.fases.clutch;
    }
    return estado;
  }

  private alRecibirAccionFase(asiento: 0 | 1, msg: Record<string, unknown>): void {
    if (this.estado !== 'jugando' || !this.match) return;
    if (this.faseAsiento !== asiento) return;
    const accion = msg.accion;
    if (accion === 'apuntar') {
      if (this.fases.fase !== 'apuntar') return;
      if (typeof msg.potencia !== 'number' || !Number.isFinite(msg.potencia)) return;
      if (typeof msg.direccion !== 'number' || !Number.isFinite(msg.direccion)) return;
      const potencia = limitar(msg.potencia, 0, 1);
      const direccionVisual = limitar(msg.direccion, -1, 1);
      // El invitado ve la pista girada 180°: su izquierda/derecha visual se invierte en el mundo canónico.
      const direccion = asiento === 0 ? direccionVisual : -direccionVisual;
      if (!this.fases.aplicarApuntado(this.match.match, potencia, direccion)) return;
      this.faseInicioImpactoMs = Date.now();
      this.transmitir({ t: 'fase', estado: this.estadoFaseOnline() });
      return;
    }
    if (accion === 'impacto' || accion === 'fallo') {
      if (this.fases.fase !== 'impacto') return;
      const esSaque = this.fases.tipo === 'saque';
      const efectoBruto =
        typeof msg.efecto === 'string' ? (msg.efecto as ShotType) : 'flat';
      const efecto = normalizarEfectoFase(efectoBruto, esSaque);
      this.resolverFaseImpactoOnline(accion === 'fallo', efecto);
    }
  }

  private resolverFaseImpactoOnline(fallo: boolean, efecto: ShotType): void {
    if (!this.match || this.fases.fase !== 'impacto') return;
    const resultado = this.fases.resolverImpactoOnline(efecto, fallo);
    this.faseAsiento = null;
    this.faseInicioImpactoMs = 0;
    this.transmitir({ t: 'fase', estado: null });
    if (!resultado) return;
    if (resultado.tipo === 'saque') {
      this.match.ejecutarSaqueFases(resultado.shot, {
        potencia: resultado.potencia,
        objetivoX: resultado.saqueObjetivoX ?? resultado.aimX,
        objetivoY: resultado.saqueObjetivoY ?? resultado.aimY,
      });
    } else {
      this.match.ejecutarGolpeFases({
        shotType: resultado.shot,
        aimX: resultado.aimX,
        aimY: resultado.aimY,
        potencia: resultado.potencia,
        calidad: resultado.calidad,
        fallo: resultado.fallo,
      });
    }
    this.emitirSnapshotActual();
  }

  private iniciarFaseOnline(
    asiento: 0 | 1,
    tipo: 'golpe' | 'saque',
    actor: Parameters<typeof debeCongelarGolpeParaActor>[1],
  ): void {
    if (!this.match) return;
    this.fases.iniciarFase1(this.match.match, tipo, actor);
    this.faseAsiento = asiento;
    this.faseInicioImpactoMs = 0;
    this.entradas[0] = entradaNeutral();
    this.entradas[1] = entradaNeutral();
    this.pendientes[0].clear();
    this.pendientes[1].clear();
    this.transmitir({ t: 'fase', estado: this.estadoFaseOnline() });
  }

  private detectarFaseOnline(): boolean {
    if (this.faseAsiento !== null || !this.match) return this.faseAsiento !== null;
    const partido = this.match.match;
    if (partido.phase === 'serving') {
      const server = partido.getServerActor();
      if (server.controller === 'human') {
        const asiento: 0 | 1 = server.team === 0 ? 0 : 1;
        this.iniciarFaseOnline(asiento, 'saque', server);
        return true;
      }
      return false;
    }
    if (partido.phase === 'rally') {
      for (const actor of partido.actors) {
        if (actor.controller !== 'human') continue;
        if (debeCongelarGolpeParaActor(partido, actor)) {
          const asiento: 0 | 1 = actor.team === 0 ? 0 : 1;
          this.iniciarFaseOnline(asiento, 'golpe', actor);
          return true;
        }
      }
    }
    return false;
  }

  private emitirSnapshotActual(): void {
    if (!this.match) return;
    const partido = this.match.match;
    const eventos = this.match
      .drainEvents()
      .filter((ev) => TIPOS_EVENTO.has(ev.type))
      .map((ev) => ({ ...ev })) as EventoRed[];
    this.eventosPendientes.push(...eventos);
    const snapshot = crearSnapshotPartido(partido, this.eventosPendientes.splice(0));
    this.ultimoSnapshot = snapshot;
    this.secuencia += 1;
    this.transmitir({ t: 'estado', sec: this.secuencia, estado: snapshot });
    if (partido.phase === 'match_over') {
      void this.finalizarPartida();
    }
  }

  private enviarA(ws: WebSocket | null, datos: unknown): boolean {
    if (!ws) return false;
    try {
      ws.send(JSON.stringify(datos));
      return true;
    } catch {
      return false;
    }
  }

  private transmitir(datos: unknown): void {
    this.enviarA(this.sockets[0], datos);
    this.enviarA(this.sockets[1], datos);
  }

  private emitirEstadoSala(): void {
    this.transmitir({
      t: 'sala',
      codigo: this.codigo,
      estado: this.estado,
      sala: this.sala,
      listo: [this.listos[0], this.listos[1]],
      asientos: this.asientos.map((a) => ({
        nombre: a.nombre,
        region: a.region,
        elo: a.elo,
        conectado: false,
      })).map((a, i) => ({ ...a, conectado: Boolean(this.sockets[i as 0 | 1]) })),
    });
  }

  private comprobarInicio(): void {
    if (this.estado !== 'espera' || !this.sala) return;
    if (this.asientos.length < 2 || !this.sockets[0] || !this.sockets[1]) return;
    const debenEstarListos = !this.autoInicio;
    if (debenEstarListos && (!this.listos[0] || !this.listos[1])) return;
    void this.iniciarPartida();
  }

  private async iniciarPartida(): Promise<void> {
    if (this.estado !== 'espera' || !this.sala || this.asientos.length < 2) return;
    const semilla = Math.floor(Math.random() * 0x7fffffff) + 1;
    const config = crearConfigSala(this.sala, this.asientos, semilla);
    this.match = new PartidaArcade(
      config,
      { tecnicasActivas: false, tecnicasHumano: [], tecnicasRival: [] },
      crearRngSemilla(semilla),
    );
    this.estado = 'jugando';
    this.secuencia = 0;
    this.eventosPendientes = [];
    this.entradas[0] = entradaNeutral();
    this.entradas[1] = entradaNeutral();
    this.pendientes[0].clear();
    this.pendientes[1].clear();
    this.fases.reiniciar();
    this.faseAsiento = null;
    this.faseInicioImpactoMs = 0;
    this.ultimoTick = Date.now();
    this.transmitir({
      t: 'inicio',
      semilla,
      sala: this.sala,
      codigo: this.codigo,
      asientos: this.asientos.map((a) => a.nombre),
    });
    this.emitirEstadoSala();
    this.temporizador = setInterval(() => this.tick(), 40);
  }

  private consumirEntrada(asiento: 0 | 1): GameInputState {
    const base: GameInputState = { ...this.entradas[asiento] };
    for (const campo of this.pendientes[asiento]) {
      (base as unknown as Record<string, unknown>)[campo] = true;
    }
    this.pendientes[asiento].clear();
    return base;
  }

  private tick(): void {
    if (!this.match || this.estado !== 'jugando') return;
    const ahora = Date.now();
    // Parada total: mientras hay una fase activa el partido no avanza ni corre el reloj.
    if (this.faseAsiento !== null) {
      this.ultimoTick = ahora;
      if (
        this.fases.fase === 'impacto' &&
        this.faseInicioImpactoMs > 0 &&
        ahora - this.faseInicioImpactoMs > this.fases.duracion * 1000 + 600
      ) {
        this.resolverFaseImpactoOnline(true, 'flat');
      }
      return;
    }
    const dt = limitar((ahora - this.ultimoTick) / 1000, 0.01, 0.05);
    this.ultimoTick = ahora;
    // Antes de simular: si saca un humano, se congela en Fase 1 en vez de sacar en tiempo real.
    if (this.detectarFaseOnline()) return;
    const in0 = this.consumirEntrada(0);
    const in1Local = this.consumirEntrada(1);
    // El invitado ve la pista girada 180°: sus ejes se invierten en el mundo del host.
    const in1: GameInputState = {
      ...in1Local,
      moveX: -in1Local.moveX,
      moveY: -in1Local.moveY,
    };
    this.match.step(dt, in0, in1);
    this.emitirSnapshotActual();
    if (this.estado === 'jugando' && this.match && this.match.match.phase !== 'match_over') {
      // Tras el paso, si la bola ya llegó a un jugador humano, se congela en Fase 1.
      this.detectarFaseOnline();
    }
  }

  private detenerTemporizador(): void {
    if (this.temporizador) {
      clearInterval(this.temporizador);
      this.temporizador = null;
    }
  }

  private async finalizarPartida(): Promise<void> {
    if (!this.match || this.resultadoEnviado || !this.sala) return;
    this.resultadoEnviado = true;
    this.detenerTemporizador();
    this.faseAsiento = null;
    this.faseInicioImpactoMs = 0;
    this.fases.reiniciar();
    this.estado = 'fin';
    this.transmitir({ t: 'fase', estado: null });
    const summary = this.match.match.buildSummary();
    const ganador: 0 | 1 = summary.score.winnerTeam ?? 0;
    const marcador = formatScoreSummary(summary.score);

    let ranked: { elo: number; delta: number }[] | null = null;
    if (this.sala.modoSala === 'ranked' && this.asientos[0] && this.asientos[1]) {
      try {
        const lobby = this.env.LOBBY.get(this.env.LOBBY.idFromName('global'));
        const resp = await lobby.fetch('https://lobby/resultado', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            codigo: this.codigo,
            ganadorId: this.asientos[ganador]?.id,
            perdedorId: this.asientos[ganador === 0 ? 1 : 0]?.id,
            marcador,
          }),
        });
        if (resp.ok) {
          const datos = (await resp.json()) as {
            eloGanador?: number;
            deltaGanador?: number;
            eloPerdedor?: number;
            deltaPerdedor?: number;
          };
          if (this.asientos[0] && this.asientos[1]) {
            ranked = [
              ganador === 0
                ? { elo: datos.eloGanador ?? 1000, delta: datos.deltaGanador ?? 0 }
                : { elo: datos.eloPerdedor ?? 1000, delta: datos.deltaPerdedor ?? 0 },
              ganador === 1
                ? { elo: datos.eloGanador ?? 1000, delta: datos.deltaGanador ?? 0 }
                : { elo: datos.eloPerdedor ?? 1000, delta: datos.deltaPerdedor ?? 0 },
            ];
          }
        }
      } catch {
        // Si el lobby no responde, el resultado del partido sigue siendo válido.
      }
    }

    this.enviarA(this.sockets[0], { t: 'fin', ganador, marcador, ranked: ranked?.[0] ?? null });
    this.enviarA(this.sockets[1], { t: 'fin', ganador, marcador, ranked: ranked?.[1] ?? null });
    this.emitirEstadoSala();
  }
}

/* ============================ DURABLE OBJECT: LOBBY ============================ */

interface EnCola {
  ws: WebSocket;
  id: string;
  nombre: string;
  modo: 'rapida' | 'ranked';
  elo: number;
  region: string;
  formatoId: MatchFormatId;
  superficie: SurfaceId;
  desde: number;
}

export class Lobby implements DurableObject {
  private readonly ctx: DurableObjectState;
  private readonly env: Env;
  private cola: EnCola[] = [];
  private temporizador: ReturnType<typeof setInterval> | null = null;
  private emparejando = false;

  constructor(ctx: DurableObjectState, env: Env) {
    this.ctx = ctx;
    this.env = env;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
      return this.manejarWebSocket(request, url);
    }
    if (url.pathname === '/ranking' && request.method === 'GET') {
      const id = url.searchParams.get('id') ?? '';
      const datos = await this.obtenerRanking(id);
      return json(datos);
    }
    if (url.pathname === '/resultado' && request.method === 'POST') {
      try {
        const body = (await request.json()) as Record<string, unknown>;
        if (typeof body.ganadorId !== 'string' || typeof body.perdedorId !== 'string' || body.ganadorId === body.perdedorId) {
          return json({ ok: false, error: 'ids_invalidos' }, 400);
        }
        const res = await this.aplicarResultado(body.ganadorId, body.perdedorId);
        return json({ ok: true, ...res });
      } catch {
        return json({ ok: false, error: 'json_invalido' }, 400);
      }
    }
    return json({ ok: false, error: 'no_encontrado' }, 404);
  }

  private async obtenerPerfil(id: string, nombreDefecto = 'JUGADOR', regionDefecto = '??'): Promise<PerfilRanked> {
    const clave = `perfil:${id}`;
    const existente = await this.ctx.storage.get<PerfilRanked>(clave);
    if (existente) return existente;
    const nuevo: PerfilRanked = {
      id,
      nombre: sanitizarNombre(nombreDefecto),
      elo: 1000,
      region: regionDefecto.slice(0, 8),
      partidas: 0,
      ganadas: 0,
    };
    await this.ctx.storage.put(clave, nuevo);
    return nuevo;
  }

  private manejarWebSocket(_request: Request, url: URL): Response {
    const modo = url.searchParams.get('modo') === 'ranked' ? 'ranked' : 'rapida';
    const id = (url.searchParams.get('id') ?? crypto.randomUUID()).slice(0, 64);
    const nombre = sanitizarNombre(url.searchParams.get('nombre') ?? 'JUGADOR');
    const region = (url.searchParams.get('region') ?? '??').slice(0, 8).toUpperCase();
    const formatoBruto = url.searchParams.get('formatoId') ?? '';
    const formatoId: MatchFormatId = (FORMATOS as string[]).includes(formatoBruto)
      ? (formatoBruto as MatchFormatId)
      : 'rapido';
    const superficieBruta = url.searchParams.get('superficie') ?? '';
    const superficie: SurfaceId = SUPERFICIES.includes(superficieBruta as SurfaceId)
      ? (superficieBruta as SurfaceId)
      : 'dura';
    const eloCliente = Number(url.searchParams.get('elo'));
    const par = new WebSocketPair();
    const cliente = par[0];
    const servidor = par[1];
    servidor.accept();

    void (async () => {
      const perfil =
        modo === 'ranked'
          ? await this.obtenerPerfil(id, nombre, region)
          : {
              id,
              nombre,
              elo: Number.isFinite(eloCliente) ? limitar(Math.round(eloCliente), 0, 4000) : 1000,
              region,
              partidas: 0,
              ganadas: 0,
            };
      const entrada: EnCola = {
        ws: servidor,
        id,
        nombre: perfil.nombre,
        modo,
        elo: perfil.elo,
        region: perfil.region || region,
        formatoId: modo === 'ranked' ? 'pro' : formatoId,
        superficie: modo === 'ranked' ? 'dura' : superficie,
        desde: Date.now(),
      };
      this.cola.push(entrada);
      this.enviar(servidor, {
        t: 'espera',
        posicion: this.cola.filter((e) => e.modo === modo).length,
        elo: perfil.elo,
        modo,
      });
      servidor.addEventListener('close', () => this.quitarDeCola(servidor));
      servidor.addEventListener('error', () => this.quitarDeCola(servidor));
      servidor.addEventListener('message', (ev) => this.alMensaje(entrada, ev.data));
      this.asegurarTemporizador();
    })();

    return new Response(null, { status: 101, webSocket: cliente });
  }

  private enviar(ws: WebSocket, datos: unknown): boolean {
    try {
      ws.send(JSON.stringify(datos));
      return true;
    } catch {
      return false;
    }
  }

  private quitarDeCola(ws: WebSocket): void {
    this.cola = this.cola.filter((e) => e.ws !== ws);
    if (this.cola.length === 0) this.detenerTemporizador();
  }

  private alMensaje(entrada: EnCola, datos: unknown): void {
    if (typeof datos !== 'string' || datos.length > 512) return;
    try {
      const msg = JSON.parse(datos) as { t?: string; ts?: unknown };
      if (msg.t === 'ping') {
        this.enviar(entrada.ws, { t: 'pong', ts: msg.ts });
      } else if (msg.t === 'cancelar') {
        this.cola = this.cola.filter((e) => e.ws !== entrada.ws);
        this.enviar(entrada.ws, { t: 'cancelado' });
      }
    } catch {
      // ignora mensajes no JSON
    }
  }

  private asegurarTemporizador(): void {
    if (this.temporizador) return;
    this.temporizador = setInterval(() => void this.emparejar(), 500);
  }

  private detenerTemporizador(): void {
    if (this.temporizador) {
      clearInterval(this.temporizador);
      this.temporizador = null;
    }
  }

  private expirarSinRival(): void {
    const ahora = Date.now();
    const restantes: EnCola[] = [];
    for (const e of this.cola) {
      const espera = ahora - e.desde;
      if (espera >= 14000) {
        // Sin rival humano: el cliente ofrece jugar contra un bot local avisando de que lo es.
        this.enviar(e.ws, { t: 'sin_rival', bot: true, esperaMs: espera });
        try {
          e.ws.close(4002, 'sin_rival');
        } catch {
          // ya cerrado
        }
      } else {
        restantes.push(e);
      }
    }
    this.cola = restantes;
    if (this.cola.length === 0) this.detenerTemporizador();
  }

  private async emparejar(): Promise<void> {
    if (this.emparejando) return;
    this.emparejando = true;
    try {
      this.expirarSinRival();
      for (const modo of ['ranked', 'rapida'] as const) {
        for (;;) {
          const grupo = this.cola.filter((e) => e.modo === modo);
          if (grupo.length < 2) break;
          let pareja: [EnCola, EnCola] | null = null;
          if (modo === 'ranked') {
            let mejorDif = Infinity;
            for (let i = 0; i < grupo.length; i += 1) {
              for (let j = i + 1; j < grupo.length; j += 1) {
                const a = grupo[i]!;
                const b = grupo[j]!;
                const dif = Math.abs(a.elo - b.elo);
                const esperaMax = Math.max(a.desde, b.desde);
                const margen = Math.max(140, 60 + ((Date.now() - esperaMax) / 1000) * 120);
                if (dif <= margen && dif < mejorDif) {
                  mejorDif = dif;
                  pareja = [a, b];
                }
              }
            }
          } else {
            const a = grupo[0]!;
            const mismoRegion = grupo.find((e) => e !== a && e.region === a.region);
            const b = mismoRegion ?? grupo.find((e) => e !== a);
            if (b) pareja = [a, b];
          }
          if (!pareja) break;
          this.cola = this.cola.filter((e) => e !== pareja![0] && e !== pareja![1]);
          await this.crearSalaEmparejada(pareja[0], pareja[1]);
        }
      }
    } finally {
      this.emparejando = false;
      if (this.cola.length === 0) this.detenerTemporizador();
    }
  }

  private async crearSalaEmparejada(a: EnCola, b: EnCola): Promise<void> {
    const codigo = generarCodigoSala();
    const tokenA = tokenAleatorio();
    const tokenB = tokenAleatorio();
    const datosSala: DatosSala = {
      superficie: a.superficie,
      formatoId: a.formatoId,
      modo: 'singles',
      modoSala: a.modo,
      nombreHost: a.nombre,
      nombreInvitado: b.nombre,
    };
    try {
      const stub = this.env.SALA.get(this.env.SALA.idFromName(codigo));
      const resp = await stub.fetch('https://sala/crear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          codigo,
          sala: datosSala,
          autoInicio: true,
          asientos: [
            { id: a.id, nombre: a.nombre, token: tokenA, region: a.region, elo: a.elo },
            { id: b.id, nombre: b.nombre, token: tokenB, region: b.region, elo: b.elo },
          ],
        }),
      });
      if (!resp.ok) throw new Error('crear_sala');
      this.enviar(a.ws, {
        t: 'emparejado',
        codigo,
        token: tokenA,
        sala: datosSala,
        rival: b.nombre,
        region: b.region,
        eloRival: b.elo,
        asiento: 0,
      });
      this.enviar(b.ws, {
        t: 'emparejado',
        codigo,
        token: tokenB,
        sala: datosSala,
        rival: a.nombre,
        region: a.region,
        eloRival: a.elo,
        asiento: 1,
      });
      setTimeout(() => {
        try {
          a.ws.close(1000, 'emparejado');
          b.ws.close(1000, 'emparejado');
        } catch {
          // ya cerrado
        }
      }, 250);
    } catch {
      this.enviar(a.ws, { t: 'error', mensaje: 'No se pudo crear la sala. Inténtalo de nuevo.' });
      this.enviar(b.ws, { t: 'error', mensaje: 'No se pudo crear la sala. Inténtalo de nuevo.' });
    }
  }

  private async aplicarResultado(
    ganadorId: string,
    perdedorId: string,
  ): Promise<{
    eloGanador: number;
    deltaGanador: number;
    eloPerdedor: number;
    deltaPerdedor: number;
  }> {
    const ganador = await this.obtenerPerfil(ganadorId);
    const perdedor = await this.obtenerPerfil(perdedorId);
    const kGanador = ganador.partidas < 10 ? 40 : 32;
    const kPerdedor = perdedor.partidas < 10 ? 40 : 32;
    const esperadoGanador = 1 / (1 + 10 ** ((perdedor.elo - ganador.elo) / 400));
    const esperadoPerdedor = 1 - esperadoGanador;
    const deltaGanador = Math.round(kGanador * (1 - esperadoGanador));
    const deltaPerdedor = Math.round(kPerdedor * (0 - esperadoPerdedor));
    const eloGanador = limitar(ganador.elo + deltaGanador, 0, 4000);
    const eloPerdedor = limitar(perdedor.elo + deltaPerdedor, 0, 4000);
    ganador.elo = eloGanador;
    ganador.partidas += 1;
    ganador.ganadas += 1;
    perdedor.elo = eloPerdedor;
    perdedor.partidas += 1;
    await this.ctx.storage.put(`perfil:${ganadorId}`, ganador);
    await this.ctx.storage.put(`perfil:${perdedorId}`, perdedor);
    return { eloGanador, deltaGanador, eloPerdedor, deltaPerdedor };
  }

  private async obtenerRanking(id: string): Promise<{
    temporada: string;
    clasificacion: Array<{ pos: number; nombre: string; elo: number; region: string; partidas: number; ganadas: number }>;
    yo: PerfilRanked | null;
  }> {
    const mapa = await this.ctx.storage.list<PerfilRanked>({ prefix: 'perfil:' });
    const perfiles = [...mapa.values()].sort((a, b) => b.elo - a.elo);
    const ahora = new Date();
    const trimestre = Math.floor(ahora.getUTCMonth() / 3) + 1;
    return {
      temporada: `${ahora.getUTCFullYear()}-T${trimestre}`,
      clasificacion: perfiles.slice(0, 50).map((p, i) => ({
        pos: i + 1,
        nombre: p.nombre,
        elo: p.elo,
        region: p.region,
        partidas: p.partidas,
        ganadas: p.ganadas,
      })),
      yo: id ? (mapa.get(`perfil:${id}`) ?? null) : null,
    };
  }
}

/* ============================ WORKER PRINCIPAL ============================ */

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CABECERAS_CORS });
    }
    if (url.pathname === '/api/salud') {
      return json({ ok: true, servicio: 'arcade-tennis-online', version: 1 });
    }
    if (url.pathname === '/api/salas' && request.method === 'POST') {
      try {
        const texto = await request.text();
        if (texto.length > 4096) return json({ ok: false, error: 'cuerpo_demasiado_grande' }, 413);
        const body = JSON.parse(texto) as Record<string, unknown>;
        const datos = parsearSalaConfig({ ...body, modo: 'singles' });
        if (!datos) return json({ ok: false, error: 'sala_invalida' }, 400);
        const token = typeof body.token === 'string' && body.token ? body.token.slice(0, 80) : tokenAleatorio();
        const id = typeof body.id === 'string' && body.id ? body.id.slice(0, 64) : crypto.randomUUID();
        const nombre = sanitizarNombre(body.nombre);
        const region = typeof body.region === 'string' ? body.region.slice(0, 8).toUpperCase() : '??';
        const codigo = generarCodigoSala();
        const sala = {
          superficie: datos.superficie,
          formatoId: datos.formatoId,
          modo: datos.modo,
          modoSala: 'privada',
          nombreHost: nombre,
          nombreInvitado: 'INVITADO',
        };
        const stub = env.SALA.get(env.SALA.idFromName(codigo));
        const resp = await stub.fetch('https://sala/crear', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            codigo,
            sala,
            autoInicio: false,
            asientos: [{ id, nombre, token, region, elo: 1000 }],
          }),
        });
        if (!resp.ok) return json({ ok: false, error: 'no_se_pudo_crear' }, 500);
        return json({ ok: true, codigo, token });
      } catch {
        return json({ ok: false, error: 'json_invalido' }, 400);
      }
    }
    if (url.pathname.startsWith('/api/ws/sala/')) {
      const codigo = url.pathname.split('/').pop() ?? '';
      if (!/^[A-Z0-9]{4,8}$/i.test(codigo)) return json({ ok: false, error: 'codigo_invalido' }, 400);
      const stub = env.SALA.get(env.SALA.idFromName(codigo.toUpperCase()));
      return stub.fetch(request);
    }
    if (url.pathname === '/api/ws/buscar') {
      const lobby = env.LOBBY.get(env.LOBBY.idFromName('global'));
      return lobby.fetch(request);
    }
    if (url.pathname === '/api/ranking' && request.method === 'GET') {
      const lobby = env.LOBBY.get(env.LOBBY.idFromName('global'));
      return lobby.fetch(`https://lobby/ranking?id=${encodeURIComponent(url.searchParams.get('id') ?? '')}`);
    }
    return json({ ok: false, error: 'ruta_no_encontrada' }, 404);
  },
};
