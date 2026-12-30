import { describe, expect, it } from 'vitest';
import { MATCH_FORMATS, QUICK_MATCH_PRESETS } from '../src/core/constants';
import {
  ClienteRedP2P,
  codificarCodigoSala,
  decodificarCodigoSala,
  ErrorRed,
  etiquetaEstadoRed,
  parsearMensajeRed,
  serializarMensaje,
  validarMensajeRed,
} from '../src/core/red';
import { TennisMatch } from '../src/engine/partido';
import {
  aplicarSnapshotPartido,
  crearSnapshotPartido,
  espejarSnapshotPartido,
  sinBordesEntrada,
} from '../src/engine/sincronizacion';
import type {
  ConfigSalaP2P,
  GameInputState,
  MatchConfig,
  MensajeRed,
  SnapshotPartido,
} from '../src/types/game';

function aBase64Url(texto: string): string {
  return Buffer.from(texto, 'utf8').toString('base64url');
}

function capturarErrorRed(fn: () => unknown): ErrorRed {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(ErrorRed);
    return error as ErrorRed;
  }
  throw new Error('Se esperaba un ErrorRed');
}

function makeInput(overrides: Partial<GameInputState> = {}): GameInputState {
  return {
    moveX: 0,
    moveY: 0,
    sprint: false,
    downHeld: false,
    flatHeld: false,
    topspinHeld: false,
    sliceHeld: false,
    lobHeld: false,
    flatPressed: false,
    topspinPressed: false,
    slicePressed: false,
    lobPressed: false,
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
    anyConfirmPressed: false,
    gamepadConnected: false,
    gamepadName: '',
    ...overrides,
  };
}

function makeSala(overrides: Partial<ConfigSalaP2P> = {}): ConfigSalaP2P {
  return {
    superficie: 'tierra',
    formatoId: 'pro',
    nombreHost: 'ANA',
    nombreInvitado: 'LUIS',
    ...overrides,
  };
}

function makeSnapshot(overrides: Partial<SnapshotPartido> = {}): SnapshotPartido {
  return {
    fase: 'rally',
    phaseTimer: 0.2,
    hitstopTimer: 0,
    slowMoTimer: 0,
    cameraShake: 0,
    flashTimer: 0,
    rallyHits: 3,
    elapsedSec: 42.5,
    serveAimOffset: 0,
    serveTimingPhase: 1.2,
    serveTossActive: false,
    serveTossTime: 0,
    pelota: {
      x: 0.4,
      y: 2.1,
      z: 1.3,
      vx: -1.5,
      vy: -14.2,
      vz: 2.1,
      spinX: 0.1,
      spinY: 0.2,
      spinZ: 0,
      shotType: 'topspin',
      lastTeam: 0,
      lastActorId: 'host',
      bouncesOnSide: [1, 0],
      totalBounces: 1,
      inPlay: true,
      serveActive: false,
      isSecondServe: false,
      serveTargetTeam: 1,
      serveBox: 'deuce',
      lastSpeedKmh: 132,
      netTouched: false,
      firstBouncePos: { x: 0.2, y: -6.3, inBounds: true, distCm: 42, team: 1 },
      trail: [{ x: 0.1, y: 4, z: 1.5, special: false }],
      age: 0.6,
    },
    actores: [
      {
        id: 'host',
        x: 1.2,
        y: 10.4,
        vx: 0,
        vy: 0,
        facing: 3.14,
        stamina: 86,
        con: 40,
        charge: 0.2,
        charging: false,
        chargeShotType: 'flat',
        isPowerShot: false,
        swingTimer: 0,
        swingType: 'topspin',
        swingQuality: 'perfecto',
        diveTimer: 0,
        diveDirX: 0,
        diveDirY: 0,
        slideTimer: 0,
        splitStepTimer: 0,
        hitCooldown: 0,
        celebrationTimer: 0,
        offBalance: 0,
        serveVolleyArmed: false,
      },
      {
        id: 'invitado',
        x: -1.1,
        y: -10.2,
        vx: 0.4,
        vy: -0.2,
        facing: 0,
        stamina: 92,
        con: 25,
        charge: 0,
        charging: false,
        chargeShotType: 'flat',
        isPowerShot: false,
        swingTimer: 0.1,
        swingType: 'flat',
        swingQuality: 'tarde',
        diveTimer: 0,
        diveDirX: 0,
        diveDirY: 0,
        slideTimer: 0,
        splitStepTimer: 0,
        hitCooldown: 0.2,
        celebrationTimer: 0,
        offBalance: 0,
        serveVolleyArmed: false,
      },
    ],
    marcador: {
      sets: [0, 0],
      setGames: [],
      games: [1, 0],
      points: [2, 1],
      isTiebreak: false,
      tiebreakPoints: [0, 0],
      serverTeam: 0,
      serverActorIdx: [0, 0],
      serveBox: 'deuce',
      serveFaults: 0,
      challengesLeft: [3, 3],
      matchOver: false,
      winnerTeam: null,
    },
    estadisticas: {
      aces: 1,
      doubleFaults: 0,
      winners: 2,
      unforcedErrors: 1,
      perfectHits: 2,
      smashes: 0,
      drops: 0,
      volleys: 0,
      pointsWon: 5,
      pointsLost: 3,
      firstServesIn: 4,
      firstServesTotal: 6,
      maxSpeedKmh: 168,
      longestRally: 7,
      rivalAces: 0,
      rivalWinners: 1,
    },
    marcas: [{ x: 0.2, y: -6.3, age: 0.4, surface: 'tierra', kind: 'bounce', angle: 0.3 }],
    hawkeye: {
      active: false,
      timer: 0,
      duration: 2.2,
      x: 0,
      y: 0,
      inBounds: true,
      distCm: 0,
      team: 0,
      savedChallenge: false,
    },
    ultimaDecision: null,
    timingHud: {
      visible: false,
      cursor: 0.5,
      perfectStart: 0.42,
      perfectEnd: 0.58,
      goodStart: 0.28,
      goodEnd: 0.72,
      label: 'CONTROL SHOT',
      quality: 'perfecto',
    },
    ultimoTiming: { calidad: 'perfecto', valorNormalizado: 0.02, timestamp: 1200 },
    netRipple: { active: false, x: 0, intensity: 0, age: 0 },
    eventos: [],
    ...overrides,
  };
}

describe('Códigos de sala P2P (base64url compacto)', () => {
  it('codifica y decodifica una oferta SDP conservando el texto exacto', () => {
    const sdp =
      'v=0\r\no=- 4611731400430051336 2 IN IP4 127.0.0.1\r\ns=-\r\n' +
      't=0 0\r\na=group:BUNDLE 0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n';
    const codigo = codificarCodigoSala({ tipo: 'offer', sdp });
    expect(codigo).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(codigo).not.toMatch(/[+/=]/);
    const descripcion = decodificarCodigoSala(codigo);
    expect(descripcion).toEqual({ tipo: 'offer', sdp });
  });

  it('codifica y decodifica una respuesta SDP y tolera espacios/saltos al pegarla', () => {
    const sdp = 'v=0\r\na=answer\r\na=ice-ufrag:abcd\r\na=candidate:1 1 udp 2122260223 192.168.1.4 54545 typ host\r\n';
    const codigo = codificarCodigoSala({ tipo: 'answer', sdp });
    const conEspacios = `  ${codigo.slice(0, 12)}\n${codigo.slice(12)}  `;
    expect(decodificarCodigoSala(conEspacios)).toEqual({ tipo: 'answer', sdp });
  });

  it('comprime el código compacto respecto al JSON base64url antiguo', () => {
    const sdp =
      'v=0\r\no=- 4611731400430051336 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n' +
      'a=group:BUNDLE 0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n' +
      'c=IN IP4 0.0.0.0\r\na=rtcp-mux\r\na=ice-ufrag:abcd\r\na=ice-pwd:1234567890abcdefghijklmnop\r\n' +
      'a=fingerprint:sha-256 AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99\r\n' +
      'a=setup:actpass\r\na=mid:0\r\na=sctp-port:5000\r\na=max-message-size:262144\r\n' +
      'a=candidate:1234567890 1 udp 2122260223 192.168.1.4 54545 typ host generation 0\r\n' +
      'a=end-of-candidates\r\n';
    const codigo = codificarCodigoSala({ tipo: 'offer', sdp });
    const legacy = aBase64Url(JSON.stringify({ v: 1, t: 'o', s: sdp }));
    expect(codigo.length).toBeLessThan(legacy.length * 0.7);
    expect(decodificarCodigoSala(codigo)).toEqual({ tipo: 'offer', sdp });
  });

  it('extrae el código aunque venga envuelto en texto de chat, fences o comillas', () => {
    const sdp = 'v=0\r\na=answer\r\na=ice-ufrag:chat\r\n';
    const codigo = codificarCodigoSala({ tipo: 'answer', sdp });
    const envuelto =
      'Aquí tienes el código de respuesta:\n\n' +
      `\`\`\`\n${codigo.slice(0, 25)}\n${codigo.slice(25)}\n\`\`\`\n\n` +
      'Pégalo en la pantalla del Host.';
    expect(decodificarCodigoSala(envuelto)).toEqual({ tipo: 'answer', sdp });

    const conTextoYPadding = `Código: "${codigo}=" ¡listo!`;
    expect(decodificarCodigoSala(conTextoYPadding)).toEqual({ tipo: 'answer', sdp });
  });

  it('rechaza códigos vacíos con error tipado codigo_vacio', () => {
    expect(capturarErrorRed(() => decodificarCodigoSala('')).codigo).toBe('codigo_vacio');
    expect(capturarErrorRed(() => decodificarCodigoSala('   \n\t ')).codigo).toBe('codigo_vacio');
  });

  it('rechaza códigos corruptos, incompletos o con caracteres no permitidos', () => {
    expect(capturarErrorRed(() => decodificarCodigoSala('@@@$$$')).codigo).toBe('codigo_invalido');
    expect(capturarErrorRed(() => decodificarCodigoSala('abc')).codigo).toBe('codigo_invalido');
    expect(
      capturarErrorRed(() => decodificarCodigoSala(aBase64Url('esto no es json'))).codigo,
    ).toBe('codigo_invalido');
  });

  it('rechaza paquetes JSON con versión, tipo o SDP inválidos', () => {
    const versionMala = aBase64Url(JSON.stringify({ v: 2, t: 'o', s: 'v=0' }));
    const tipoMalo = aBase64Url(JSON.stringify({ v: 1, t: 'x', s: 'v=0' }));
    const sdpVacio = aBase64Url(JSON.stringify({ v: 1, t: 'o', s: '   ' }));
    const sinSdp = aBase64Url(JSON.stringify({ v: 1, t: 'a' }));
    expect(capturarErrorRed(() => decodificarCodigoSala(versionMala)).codigo).toBe('codigo_invalido');
    expect(capturarErrorRed(() => decodificarCodigoSala(tipoMalo)).codigo).toBe('codigo_invalido');
    expect(capturarErrorRed(() => decodificarCodigoSala(sdpVacio)).codigo).toBe('codigo_invalido');
    expect(capturarErrorRed(() => decodificarCodigoSala(sinSdp)).codigo).toBe('codigo_invalido');
  });

  it('rechaza descripciones inválidas al codificar', () => {
    expect(capturarErrorRed(() => codificarCodigoSala({ tipo: 'offer', sdp: '   ' })).codigo).toBe(
      'codigo_invalido',
    );
  });
});

describe('Protocolo de mensajes P2P', () => {
  it('acepta y serializa todos los tipos de mensaje válidos', () => {
    const mensajes: MensajeRed[] = [
      { tipo: 'hola', nombre: 'ANA', version: 1 },
      { tipo: 'config_sala', ...makeSala() },
      { tipo: 'listo', listo: true },
      { tipo: 'iniciar_partido', semilla: 123456, sala: makeSala() },
      { tipo: 'input_jugador', secuencia: 7, input: makeInput({ moveX: 0.5, flatPressed: true }) },
      {
        tipo: 'estado_partido',
        secuencia: 12,
        tiempo: 99999,
        estado: makeSnapshot({ eventos: [{ type: 'call', label: '15-0', sub: 'Punto' }] }),
      },
      { tipo: 'ping', tiempo: 1234 },
      { tipo: 'pong', tiempo: 1234 },
    ];

    for (const mensaje of mensajes) {
      expect(validarMensajeRed(mensaje)).toBe(true);
      const texto = serializarMensaje(mensaje);
      const parseado = parsearMensajeRed(texto);
      expect(parseado).toEqual(mensaje);
    }
  });

  it('rechaza valores que no son mensajes válidos', () => {
    expect(validarMensajeRed(null)).toBe(false);
    expect(validarMensajeRed([])).toBe(false);
    expect(validarMensajeRed('hola')).toBe(false);
    expect(validarMensajeRed({ tipo: 'desconocido' })).toBe(false);
    expect(validarMensajeRed({})).toBe(false);
  });

  it('valida los campos obligatorios de cada mensaje del protocolo', () => {
    expect(validarMensajeRed({ tipo: 'hola', nombre: 'ANA', version: 2 })).toBe(false);
    expect(validarMensajeRed({ tipo: 'hola', nombre: 123, version: 1 })).toBe(false);
    expect(validarMensajeRed({ tipo: 'config_sala', ...makeSala(), superficie: 'cesped' })).toBe(false);
    expect(validarMensajeRed({ tipo: 'config_sala', ...makeSala(), formatoId: 'maraton' })).toBe(false);
    expect(validarMensajeRed({ tipo: 'listo', listo: 'sí' })).toBe(false);
    expect(validarMensajeRed({ tipo: 'iniciar_partido', semilla: 'x', sala: makeSala() })).toBe(false);
    expect(validarMensajeRed({ tipo: 'iniciar_partido', semilla: 1, sala: { superficie: 'dura' } })).toBe(false);
    expect(validarMensajeRed({ tipo: 'ping', tiempo: 'ahora' })).toBe(false);
    expect(validarMensajeRed({ tipo: 'pong' })).toBe(false);
  });

  it('rechaza entradas de jugador incompletas o con tipos incorrectos', () => {
    expect(validarMensajeRed({ tipo: 'input_jugador', secuencia: 1, input: {} })).toBe(false);
    expect(
      validarMensajeRed({
        tipo: 'input_jugador',
        secuencia: 1,
        input: makeInput({ moveX: 'derecha' as unknown as number }),
      }),
    ).toBe(false);
    const sinCampo: Record<string, unknown> = { ...makeInput() };
    delete sinCampo.flatHeld;
    expect(
      validarMensajeRed({ tipo: 'input_jugador', secuencia: 1, input: sinCampo }),
    ).toBe(false);
    expect(
      validarMensajeRed({
        tipo: 'input_jugador',
        secuencia: 1,
        input: makeInput({ flatHeld: true, gamepadConnected: true, gamepadName: 'Mando' }),
      }),
    ).toBe(true);
  });

  it('rechaza snapshots de partido corruptos o incompletos', () => {
    const valido: MensajeRed = {
      tipo: 'estado_partido',
      secuencia: 1,
      tiempo: 100,
      estado: makeSnapshot(),
    };
    expect(validarMensajeRed(valido)).toBe(true);

    const faseInvalida = makeSnapshot({ fase: 'inventada' as SnapshotPartido['fase'] });
    expect(
      validarMensajeRed({ tipo: 'estado_partido', secuencia: 1, tiempo: 1, estado: faseInvalida }),
    ).toBe(false);

    const actorSinCampo = makeSnapshot();
    const actor = { ...actorSinCampo.actores[0]! } as Record<string, unknown>;
    delete actor.stamina;
    expect(
      validarMensajeRed({
        tipo: 'estado_partido',
        secuencia: 1,
        tiempo: 1,
        estado: { ...actorSinCampo, actores: [actor] },
      }),
    ).toBe(false);

    const pelotaInvalida = makeSnapshot();
    expect(
      validarMensajeRed({
        tipo: 'estado_partido',
        secuencia: 1,
        tiempo: 1,
        estado: { ...pelotaInvalida, pelota: { ...pelotaInvalida.pelota, inPlay: 'sí' } },
      }),
    ).toBe(false);

    const eventoInvalido = makeSnapshot({
      eventos: [{ type: 'explosion' as unknown as 'call' }],
    });
    expect(
      validarMensajeRed({
        tipo: 'estado_partido',
        secuencia: 1,
        tiempo: 1,
        estado: eventoInvalido,
      }),
    ).toBe(false);

    const marcadorInvalido = makeSnapshot({
      marcador: { ...makeSnapshot().marcador, serverTeam: 2 as unknown as 0 },
    });
    expect(
      validarMensajeRed({
        tipo: 'estado_partido',
        secuencia: 1,
        tiempo: 1,
        estado: marcadorInvalido,
      }),
    ).toBe(false);
  });

  it('parsearMensajeRed lanza ErrorRed con código mensaje_invalido', () => {
    expect(capturarErrorRed(() => parsearMensajeRed('')).codigo).toBe('mensaje_invalido');
    expect(capturarErrorRed(() => parsearMensajeRed('   ')).codigo).toBe('mensaje_invalido');
    expect(capturarErrorRed(() => parsearMensajeRed('{roto')).codigo).toBe('mensaje_invalido');
    expect(capturarErrorRed(() => parsearMensajeRed('{"tipo":"unknown"}')).codigo).toBe(
      'mensaje_invalido',
    );
    expect(
      capturarErrorRed(() => parsearMensajeRed('{"tipo":"listo","listo":"no"}')).codigo,
    ).toBe('mensaje_invalido');
  });

  it('expone etiquetas legibles para los estados de conexión', () => {
    expect(etiquetaEstadoRed('desconectado')).toBe('Desconectado');
    expect(etiquetaEstadoRed('generando_codigo')).toContain('Generando');
    expect(etiquetaEstadoRed('esperando_respuesta')).toContain('Esperando');
    expect(etiquetaEstadoRed('conectando')).toContain('Conectando');
    expect(etiquetaEstadoRed('conectado')).toBe('Conectado');
    expect(etiquetaEstadoRed('error')).toContain('Error');
  });
});

describe('Entrada remota del Invitado en el motor autoritativo', () => {
  function makeConfigMp(): MatchConfig {
    const p = QUICK_MATCH_PRESETS[0]!;
    const base = {
      country: 'ESP',
      doublesSide: 'deuce' as const,
      style: 'equilibrado' as const,
      favSurface: 'dura' as const,
      shirt: '#d6fe00',
      shorts: '#000',
      pelo: '#000',
      piel: '#d9a77e',
      stats: { ...p.stats },
      difficulty: 'pro' as const,
    };
    return {
      context: 'multijugador',
      matchSeed: 1,
      mode: 'singles',
      surface: 'dura',
      difficulty: 'pro',
      format: { ...MATCH_FORMATS.pro },
      actors: [
        { ...base, id: 'host', name: 'HOST', team: 0, controller: 'human' },
        { ...base, id: 'invitado', name: 'INVITADO', team: 1, controller: 'human' },
      ],
    };
  }

  it('el actor de team 1 golpea con inputRemoto y espera si no recibe entrada', () => {
    const match = new TennisMatch(makeConfigMp());
    const invitado = match.actors.find((a) => a.team === 1)!;
    invitado.x = 0;
    invitado.y = -9.2;
    invitado.vx = 0;
    invitado.vy = 0;
    invitado.charge = 0;
    invitado.charging = false;
    invitado.isPowerShot = false;
    invitado.hitCooldown = 0;
    invitado.stamina = 100;
    invitado.offBalance = 0;

    match.phase = 'rally';
    match.ball.inPlay = true;
    match.ball.serveActive = false;
    match.ball.lastTeam = 0;
    match.ball.lastActorId = 'host';
    match.ball.x = 0;
    match.ball.y = -8.2;
    match.ball.z = 1.1;
    match.ball.vx = 0;
    match.ball.vy = 0;
    match.ball.vz = 0;
    match.ball.totalBounces = 0;
    match.ball.age = 0;
    match.drainEvents();

    // Sin flanco de golpeo no hay impacto aunque la bola esté en su mitad.
    match.step(0.001, makeInput(), makeInput());
    expect(match.drainEvents().some((ev) => ev.type === 'hit')).toBe(false);

    // Con soltar el botón en inputRemoto, el Invitado golpea hacia el lado del Host (y > 0).
    match.step(0.001, makeInput(), makeInput({ flatReleased: true }));
    expect(match.drainEvents().some((ev) => ev.type === 'hit')).toBe(true);
    expect(match.ball.lastTeam).toBe(1);
    expect(match.ball.vy).toBeGreaterThan(0);
  });
});

class FakeRTCPeerConnection {
  static ultimoCanal: RTCDataChannel | null = null;
  static mensajesEnviados: string[] = [];

  iceGatheringState: RTCIceGatheringState = 'complete';
  iceConnectionState: RTCIceConnectionState = 'new';
  connectionState: RTCPeerConnectionState = 'new';
  localDescription: RTCSessionDescriptionInit | null = null;

  createDataChannel(): RTCDataChannel {
    FakeRTCPeerConnection.mensajesEnviados = [];
    const canal = {
      readyState: 'connecting' as RTCDataChannelState,
      onopen: null,
      onclose: null,
      onerror: null,
      onmessage: null,
      close: (): void => {
        canal.readyState = 'closed';
      },
      send: (mensaje: string): void => {
        FakeRTCPeerConnection.mensajesEnviados.push(mensaje);
      },
    };
    FakeRTCPeerConnection.ultimoCanal = canal as unknown as RTCDataChannel;
    return FakeRTCPeerConnection.ultimoCanal;
  }

  async createOffer(): Promise<RTCSessionDescriptionInit> {
    return { type: 'offer', sdp: 'v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n' };
  }

  async createAnswer(): Promise<RTCSessionDescriptionInit> {
    return { type: 'answer', sdp: 'v=0\r\no=- 2 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n' };
  }

  async setLocalDescription(descripcion: RTCSessionDescriptionInit): Promise<void> {
    this.localDescription = descripcion;
  }

  async setRemoteDescription(): Promise<void> {
    // Simula la aplicación de la descripción remota sin establecer ICE real.
  }

  addEventListener(): void {
    // Sin eventos ICE: el estado de gathering ya es "complete".
  }

  removeEventListener(): void {
    // Sin listeners que retirar.
  }

  close(): void {
    this.connectionState = 'closed';
  }
}

function conPeerSimulado<T>(fn: () => Promise<T>): Promise<T> {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'RTCPeerConnection');
  Object.defineProperty(globalThis, 'RTCPeerConnection', {
    configurable: true,
    writable: true,
    value: FakeRTCPeerConnection,
  });
  return fn().finally(() => {
    if (descriptor) {
      Object.defineProperty(globalThis, 'RTCPeerConnection', descriptor);
    } else {
      delete (globalThis as { RTCPeerConnection?: unknown }).RTCPeerConnection;
    }
  });
}

describe('Cliente P2P con WebRTC simulado', () => {
  it('conecta Host, intercambia saludos/ping e informa la desconexión del Invitado', async () => {
    await conPeerSimulado(async () => {
      const recibidos: MensajeRed[] = [];
      const estados: string[] = [];
      const cliente = new ClienteRedP2P(
        {
          onMensaje: (mensaje) => recibidos.push(mensaje),
          onEstado: (estado) => estados.push(estado.estado),
        },
        { intervaloPingMs: 60_000, conexionTimeoutMs: 60_000 },
      );
      const invitacion = await cliente.crearSalaHost('HOST', makeSala());
      expect(decodificarCodigoSala(invitacion).tipo).toBe('offer');
      expect(cliente.obtenerEstado().estado).toBe('esperando_respuesta');

      const respuesta = codificarCodigoSala({
        tipo: 'answer',
        sdp: 'v=0\r\na=answer\r\n',
      });
      await cliente.conectarRespuestaHost(respuesta);
      expect(cliente.obtenerEstado().estado).toBe('conectando');

      const canal = FakeRTCPeerConnection.ultimoCanal;
      expect(canal).not.toBeNull();
      if (!canal) throw new Error('El Host no creó un canal de datos.');
      Object.defineProperty(canal, 'readyState', { configurable: true, value: 'open' });
      canal.onopen?.(new Event('open'));
      expect(cliente.obtenerEstado().estado).toBe('conectado');
      const mensajesIniciales = FakeRTCPeerConnection.mensajesEnviados.map((texto) =>
        JSON.parse(texto),
      );
      expect(mensajesIniciales.map((mensaje: { tipo: string }) => mensaje.tipo)).toEqual([
        'ping',
        'hola',
        'config_sala',
      ]);
      expect(mensajesIniciales[1]).toEqual({ tipo: 'hola', nombre: 'HOST', version: 1 });
      expect(mensajesIniciales[2]).toEqual({ tipo: 'config_sala', ...makeSala() });

      canal.onmessage?.(
        new MessageEvent('message', {
          data: JSON.stringify({ tipo: 'ping', tiempo: 1234 }),
        }),
      );
      expect(JSON.parse(FakeRTCPeerConnection.mensajesEnviados.at(-1) ?? '{}')).toEqual({
        tipo: 'pong',
        tiempo: 1234,
      });

      const inputRemoto: MensajeRed = {
        tipo: 'input_jugador',
        secuencia: 1,
        input: makeInput({ moveX: -1, topspinReleased: true }),
      };
      canal.onmessage?.(
        new MessageEvent('message', { data: JSON.stringify(inputRemoto) }),
      );
      expect(recibidos).toContainEqual(inputRemoto);

      canal.onclose?.(new Event('close'));
      expect(cliente.obtenerEstado().estado).toBe('error');
      expect(cliente.obtenerEstado().rivalConectado).toBe(false);
      expect(estados).toContain('conectado');
      cliente.desconectar();
    });
  });

  it('el Invitado genera su código de respuesta y lo expone en el estado', async () => {
    await conPeerSimulado(async () => {
      const cliente = new ClienteRedP2P();
      const oferta = codificarCodigoSala({ tipo: 'offer', sdp: 'v=0\r\na=offer\r\n' });
      const codigo = await cliente.unirseSalaInvitado(oferta, 'LUIS');
      const estado = cliente.obtenerEstado();
      expect(estado.rol).toBe('invitado');
      expect(estado.estado).toBe('esperando_respuesta');
      expect(estado.codigoRespuesta).toBe(codigo);
      expect(decodificarCodigoSala(codigo).tipo).toBe('answer');
      cliente.desconectar();
      expect(estado.codigoRespuesta).toBe(codigo);
    });
  });

  it('el Host cancela la conexión si ICE no conecta dentro del tiempo límite', async () => {
    await conPeerSimulado(async () => {
      const errores: ErrorRed[] = [];
      const cliente = new ClienteRedP2P(
        { onError: (error) => errores.push(error) },
        { conexionTimeoutMs: 15, iceTimeoutMs: 10 },
      );
      await cliente.crearSalaHost('HOST', makeSala());
      const respuesta = codificarCodigoSala({
        tipo: 'answer',
        sdp: 'v=0\r\na=answer\r\n',
      });
      await cliente.conectarRespuestaHost(respuesta);
      expect(cliente.obtenerEstado().estado).toBe('conectando');
      await new Promise((resolve) => setTimeout(resolve, 60));
      const estado = cliente.obtenerEstado();
      expect(estado.estado).toBe('error');
      expect(estado.error).toContain('No se pudo establecer la conexión P2P');
      expect(estado.codigoInvitacion).toBe('');
      expect(errores.at(-1)?.codigo).toBe('conexion_fallida');
      cliente.desconectar();
      expect(cliente.obtenerEstado().estado).toBe('desconectado');
    });
  });
});

describe('Cliente P2P sin WebRTC disponible', () => {
  it('falla con error tipado sin_webrtc y queda en estado error', async () => {
    const original = globalThis.RTCPeerConnection;
    // En Node no existe RTCPeerConnection: se fuerza ausencia para probar el error controlado.
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'RTCPeerConnection');
    Object.defineProperty(globalThis, 'RTCPeerConnection', {
      configurable: true,
      writable: true,
      value: undefined,
    });
    try {
      const cliente = new ClienteRedP2P({ onError: () => undefined });
      await expect(
        cliente.crearSalaHost('HOST', makeSala()),
      ).rejects.toMatchObject({ codigo: 'sin_webrtc' });
      expect(cliente.obtenerEstado().estado).toBe('error');
      cliente.desconectar();
      expect(cliente.obtenerEstado().estado).toBe('desconectado');
    } finally {
      if (descriptor) {
        Object.defineProperty(globalThis, 'RTCPeerConnection', descriptor);
      } else {
        delete (globalThis as { RTCPeerConnection?: unknown }).RTCPeerConnection;
      }
      expect(globalThis.RTCPeerConnection).toBe(original);
    }
  });
});

describe('Sincronización de partido P2P', () => {
  function makeConfig(): MatchConfig {
    const p = QUICK_MATCH_PRESETS[0]!;
    const base = {
      country: 'ESP',
      doublesSide: 'deuce' as const,
      style: 'equilibrado' as const,
      favSurface: 'dura' as const,
      shirt: '#d6fe00',
      shorts: '#000',
      pelo: '#000',
      piel: '#d9a77e',
      stats: { ...p.stats },
      difficulty: 'pro' as const,
    };
    return {
      context: 'multijugador',
      matchSeed: 1,
      mode: 'singles',
      surface: 'dura',
      difficulty: 'pro',
      format: { ...MATCH_FORMATS.pro },
      actors: [
        { ...base, id: 'host', name: 'HOST', team: 0, controller: 'human' },
        { ...base, id: 'invitado', name: 'INVITADO', team: 1, controller: 'human' },
      ],
    };
  }

  it('espeja un snapshot 180° invirtiendo posiciones y efecto lateral', () => {
    const snapshot = makeSnapshot();
    snapshot.pelota.x = 3;
    snapshot.pelota.y = 6;
    snapshot.pelota.spinX = 0.8;
    const espejado = espejarSnapshotPartido(snapshot);
    expect(espejado.pelota.x).toBe(-3);
    expect(espejado.pelota.y).toBe(-6);
    expect(espejado.pelota.spinX).toBe(-0.8);
    // El marcador (puntos/sets) no es espacial: se conserva.
    expect(espejado.marcador.points).toEqual(snapshot.marcador.points);
  });

  it('aplica un snapshot con interpolación al 50% entre el anterior y el actual', () => {
    const match = new TennisMatch(makeConfig());
    const antes = makeSnapshot();
    antes.pelota.x = 0;
    const ahora = makeSnapshot();
    ahora.pelota.x = 10;
    aplicarSnapshotPartido(match, ahora, antes, 0.5);
    expect(match.ball.x).toBeCloseTo(5, 5);
    expect(match.phase).toBe(ahora.fase);
  });

  it('sinBordesEntrada limpia flancos pero conserva los estados mantenidos', () => {
    const entrada: GameInputState = makeInput({
      flatHeld: true,
      sprint: true,
      flatReleased: true,
      specialPressed: true,
      moveX: 0.7,
    });
    const sinBordes = sinBordesEntrada(entrada);
    expect(sinBordes.flatHeld).toBe(true);
    expect(sinBordes.sprint).toBe(true);
    expect(sinBordes.flatReleased).toBe(false);
    expect(sinBordes.specialPressed).toBe(false);
    expect(sinBordes.moveX).toBe(0.7);
  });

  it('crea un snapshot serializable que supera la validación del protocolo', () => {
    const match = new TennisMatch(makeConfig());
    const snapshot = crearSnapshotPartido(match, []);
    const mensaje: MensajeRed = {
      tipo: 'estado_partido',
      secuencia: 1,
      tiempo: Date.now(),
      estado: snapshot,
    };
    expect(validarMensajeRed(mensaje)).toBe(true);
    // Y el espejado también sigue siendo válido (lo que recibe el Invitado).
    expect(validarMensajeRed({ ...mensaje, estado: espejarSnapshotPartido(snapshot) })).toBe(true);
  });
});
