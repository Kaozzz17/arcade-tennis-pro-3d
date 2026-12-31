import { describe, expect, it } from 'vitest';
import {
  ChoqueTecnicas,
  SistemaArcade,
  TECNICAS,
  TECNICAS_PELOTEO,
  costeTecnica,
  crearEstadoTecnicas,
  nivelPorUsos,
  ventajaElemental,
} from '../src/engine/arcade';
import { PartidaArcade } from '../src/engine/partidaArcade';
import { getQuickMatchConfig } from '../src/career/carrera';
import { crearRngSemilla } from '../src/engine/sincronizacion';
import type { GameInputState, MatchConfig } from '../src/types/game';

function entradaNeutral(patch: Partial<GameInputState> = {}): GameInputState {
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
    ...patch,
  };
}

function configRapida(): MatchConfig {
  return getQuickMatchConfig({
    career: null,
    opponentPresetId: 'preset_marco',
    surface: 'dura',
    difficulty: 'estandar',
    formatId: 'rapido',
    mode: 'singles',
  });
}

/** Deja la bola lista para que el jugador humano golpee con técnica. */
function prepararBolaParaHumano(partida: PartidaArcade): void {
  const match = partida.match;
  const humano = match.getHumanActor();
  const rival = match.actors.find((a) => a.team === 1);
  if (!humano || !rival) throw new Error('Faltan actores');
  match.phase = 'rally';
  match.hitstopTimer = 0;
  match.phaseTimer = 0;
  match.ball.inPlay = true;
  match.ball.serveActive = false;
  match.ball.lastTeam = 1;
  match.ball.lastActorId = rival.id;
  match.ball.x = humano.x;
  match.ball.y = humano.y;
  match.ball.z = 1.2;
  match.ball.vx = 0;
  match.ball.vy = 2;
  match.ball.vz = 0;
  match.ball.totalBounces = 0;
  match.ball.bouncesOnSide = [0, 0];
  match.ball.age = 0;
  humano.con = 90;
  humano.hitCooldown = 0;
  humano.charge = 0;
  humano.charging = false;
  humano.swingTimer = 0;
}

describe('habilidades arcade: catálogo y reglas', () => {
  it('define las 8 técnicas originales con categorías, elementos y costes', () => {
    expect(Object.keys(TECNICAS)).toHaveLength(8);
    expect(TECNICAS_PELOTEO).toHaveLength(6);
    expect(TECNICAS.meteoro_carmesi.elemento).toBe('fuego');
    expect(TECNICAS.serpiente_esmeralda.elemento).toBe('bosque');
    expect(TECNICAS.huracan_fantasma.elemento).toBe('viento');
    expect(TECNICAS.muralla_hielo.categoria).toBe('defensa');
    expect(TECNICAS.trueno_vertical.categoria).toBe('saque');
    expect(TECNICAS.luna_falsa.categoria).toBe('saque');
  });

  it('respeta el triángulo elemental: Fuego > Bosque > Viento > Fuego', () => {
    expect(ventajaElemental('fuego', 'bosque')).toBe(1);
    expect(ventajaElemental('bosque', 'viento')).toBe(1);
    expect(ventajaElemental('viento', 'fuego')).toBe(1);
    expect(ventajaElemental('fuego', 'viento')).toBe(-1);
    expect(ventajaElemental('bosque', 'fuego')).toBe(-1);
    expect(ventajaElemental('fuego', 'fuego')).toBe(0);
  });

  it('evoluciona técnicas con el uso y reduce su coste', () => {
    expect(nivelPorUsos(0)).toBe(1);
    expect(nivelPorUsos(2)).toBe(2);
    expect(nivelPorUsos(4)).toBe(3);
    expect(nivelPorUsos(999)).toBe(4);
    expect(costeTecnica('meteoro_carmesi', 2)).toBeLessThan(costeTecnica('meteoro_carmesi', 1));
    const estados = crearEstadoTecnicas(['meteoro_carmesi']);
    expect(estados.meteoro_carmesi.desbloqueada).toBe(true);
    expect(estados.serpiente_esmeralda.desbloqueada).toBe(false);
  });

  it('gestiona Espíritu, activación, consumo y subida de nivel', () => {
    const sistema = new SistemaArcade({
      humano: ['meteoro_carmesi', 'serpiente_esmeralda'],
      equipadasHumano: ['meteoro_carmesi'],
      espirituHumano: 40,
      espirituRival: 0,
    });
    expect(sistema.puedeActivar(0, 'meteoro_carmesi', 'tiro')).toBe(false);
    sistema.ganarEspiritu(0, 20);
    expect(sistema.equipos[0].espiritu).toBe(60);
    expect(sistema.puedeActivar(0, 'meteoro_carmesi', 'tiro')).toBe(true);
    const res = sistema.activarPeloteo(0, 'meteoro_carmesi');
    expect(res.ok).toBe(true);
    expect(sistema.equipos[0].espiritu).toBe(15);
    const uso1 = sistema.registrarUso(0, 'meteoro_carmesi');
    expect(uso1).toEqual({ nivel: 1, subioNivel: false });
    const uso2 = sistema.registrarUso(0, 'meteoro_carmesi');
    expect(uso2).toEqual({ nivel: 2, subioNivel: true });
    // Tope de Espíritu en 100.
    sistema.ganarEspiritu(0, 999);
    expect(sistema.equipos[0].espiritu).toBe(100);
  });

  it('la Muralla de Hielo neutraliza el siguiente tiro rival', () => {
    const sistema = new SistemaArcade({
      humano: ['muralla_hielo'],
      rival: ['meteoro_carmesi'],
      espirituHumano: 100,
      espirituRival: 100,
    });
    sistema.equipos[0].escudoHielo = true;
    const res = sistema.lanzarEnVuelo({
      id: 'meteoro_carmesi',
      equipo: 1,
      nivel: 1,
      edad: 0,
      potencia: 1,
    });
    expect(res.neutralizada).toBe(true);
    expect(sistema.enVuelo).toBeNull();
    expect(sistema.equipos[0].escudoHielo).toBe(false);
  });
});

describe('choque de técnicas', () => {
  it('el humano gana pulsando rápido y pierde si no pulsa', () => {
    const rapido = new ChoqueTecnicas({
      atacante: { equipo: 1, id: 'serpiente_esmeralda', nivel: 1, potencia: 1 },
      defensor: { equipo: 0, id: 'meteoro_carmesi', nivel: 1, potencia: 1 },
      velocidadIA: 0.2,
    });
    for (let i = 0; i < 26; i += 1) {
      rapido.pulsarHumano();
      rapido.actualizar(0.016);
    }
    expect(rapido.estado.resuelto).toBe(true);
    expect(rapido.estado.resultado).toBe(0);

    const pasivo = new ChoqueTecnicas({
      atacante: { equipo: 1, id: 'serpiente_esmeralda', nivel: 1, potencia: 1 },
      defensor: { equipo: 0, id: 'meteoro_carmesi', nivel: 1, potencia: 1 },
      velocidadIA: 0.5,
    });
    while (pasivo.actualizar(0.05)) {
      // sin pulsaciones
    }
    expect(pasivo.estado.resuelto).toBe(true);
    expect(pasivo.estado.resultado).toBe(1);
  });

  it('aplica la ventaja elemental al progreso del humano', () => {
    const conVentaja = new ChoqueTecnicas({
      atacante: { equipo: 1, id: 'serpiente_esmeralda', nivel: 1, potencia: 1 },
      defensor: { equipo: 0, id: 'meteoro_carmesi', nivel: 1, potencia: 1 },
      velocidadIA: 0.1,
    });
    const sinVentaja = new ChoqueTecnicas({
      atacante: { equipo: 1, id: 'meteoro_carmesi', nivel: 1, potencia: 1 },
      defensor: { equipo: 0, id: 'serpiente_esmeralda', nivel: 1, potencia: 1 },
      velocidadIA: 0.1,
    });
    expect(conVentaja.estado.ventajaDefensor).toBe(1);
    expect(sinVentaja.estado.ventajaDefensor).toBe(-1);
    conVentaja.pulsarHumano();
    sinVentaja.pulsarHumano();
    expect(conVentaja.estado.progreso[0]).toBeGreaterThan(sinVentaja.estado.progreso[0]);
  });
});

describe('PartidaArcade: integración con el motor', () => {
  function crearPartida(tecnicasActivas = true): PartidaArcade {
    return new PartidaArcade(
      configRapida(),
      {
        tecnicasActivas,
        tecnicasHumano: ['meteoro_carmesi', 'serpiente_esmeralda', 'muralla_hielo', 'trueno_vertical'],
        tecnicasRival: ['serpiente_esmeralda', 'muralla_hielo'],
        saqueHumano: 'trueno_vertical',
        espirituHumano: 100,
        espirituRival: 0,
        respuestaIA: 0,
        velocidadChoqueIA: 0.2,
      },
      crearRngSemilla(12345),
    );
  }

  it('activa Meteoro Carmesí al pulsar especial cerca de la bola y gasta Espíritu', () => {
    const partida = crearPartida();
    prepararBolaParaHumano(partida);
    partida.step(0.016, entradaNeutral({ specialPressed: true }));
    const eventos = partida.drainEvents();
    const tecnica = eventos.find((e) => e.type === 'tecnica');
    expect(tecnica).toBeDefined();
    if (tecnica && tecnica.type === 'tecnica') {
      expect(tecnica.id).toBe('meteoro_carmesi');
      expect(tecnica.equipo).toBe(0);
    }
    expect(partida.arcade.enVuelo?.id).toBe('meteoro_carmesi');
    expect(partida.arcade.equipos[0].espiritu).toBeLessThan(100);
    expect(partida.arcade.equipos[0].tecnicas.meteoro_carmesi.usos).toBe(1);
    const vista = partida.getVista();
    expect(vista.espiritu[0]).toBe(partida.arcade.equipos[0].espiritu);
    expect(vista.humano.actual).toBe('meteoro_carmesi');
  });

  it('cambia de técnica equipada con el ciclo (Q/Back) y con las teclas 1-3', () => {
    const partida = crearPartida();
    const match = partida.match;
    match.phase = 'rally';
    const inicial = partida.getVista().humano.slot;
    partida.step(0.016, entradaNeutral({ orderPressed: true }));
    expect(partida.getVista().humano.slot).toBe((inicial + 1) % 3);
    partida.step(0.016, entradaNeutral({ tecnicaSlot: 2 }));
    expect(partida.getVista().humano.slot).toBe(2);
    expect(partida.getVista().humano.actual).toBe('muralla_hielo');
  });

  it('inicia un choque de técnicas si el humano responde a una técnica rival en vuelo', () => {
    const partida = crearPartida();
    const match = partida.match;
    prepararBolaParaHumano(partida);
    partida.arcade.enVuelo = {
      id: 'serpiente_esmeralda',
      equipo: 1,
      nivel: 1,
      edad: 0.2,
      potencia: 1,
    };
    match.ball.lastTeam = 1;
    match.ball.lastActorId = match.actors.find((a) => a.team === 1)?.id ?? null;
    partida.arcade.ganarEspiritu(1, 100);
    partida.step(0.016, entradaNeutral({ specialPressed: true }));
    const vista = partida.getVista();
    expect(vista.choque).not.toBeNull();
    expect(vista.choque?.activo).toBe(true);
    expect(vista.choque?.atacante.id).toBe('serpiente_esmeralda');
    expect(vista.choque?.defensor.id).toBe('meteoro_carmesi');

    // El humano pulsa con fuerza y gana el choque.
    let seguridad = 0;
    while (partida.choqueActivo && seguridad < 200) {
      partida.step(0.016, entradaNeutral({ specialPressed: true }));
      seguridad += 1;
    }
    const eventos = partida.drainEvents();
    const fin = eventos.find((e) => e.type === 'choque_fin');
    expect(fin).toBeDefined();
    if (fin && fin.type === 'choque_fin') {
      expect(fin.ganador).toBe(0);
      expect(fin.humanaGana).toBe(true);
    }
    expect(partida.arcade.enVuelo?.equipo).toBe(0);
    expect(partida.choqueActivo).toBe(false);
  });

  it('no ofrece técnicas cuando están desactivadas (regla competitiva)', () => {
    const partida = crearPartida(false);
    expect(partida.tecnicasActivas).toBe(false);
    prepararBolaParaHumano(partida);
    partida.step(0.016, entradaNeutral({ specialPressed: true }));
    const eventos = partida.drainEvents();
    expect(eventos.some((e) => e.type === 'tecnica')).toBe(false);
    expect(partida.getVista().activa).toBe(false);
    expect(partida.arcade.enVuelo).toBeNull();
  });

  it('apunta con el ratón y usa el golpe elegido con la rueda (clic izquierdo)', () => {
    const partida = crearPartida(false);
    prepararBolaParaHumano(partida);
    const raton = {
      ratonGolpe: true,
      golpeRaton: 'flat' as const,
      punteroX: 0.55,
      punteroY: -0.45,
    };
    partida.step(0.016, entradaNeutral({ ...raton, flatHeld: true, flatPressed: true }));
    partida.step(0.016, entradaNeutral({ ...raton, flatReleased: true }));
    const match = partida.match;
    expect(match.ball.shotType).toBe('flat');
    // Puntero a la derecha (x>0) y arriba (profundidad): la bola va hacia la derecha y al fondo.
    expect(match.ball.vx).toBeGreaterThan(0);
    expect(match.ball.vy).toBeLessThan(0);
    expect(match.rallyHits).toBe(1);

    // La rueda del ratón cambia el golpe del clic izquierdo (aquí, slice).
    prepararBolaParaHumano(partida);
    const ratonSlice = { ...raton, golpeRaton: 'slice' as const };
    partida.step(0.016, entradaNeutral({ ...ratonSlice, flatHeld: true, flatPressed: true }));
    partida.step(0.016, entradaNeutral({ ...ratonSlice, flatReleased: true }));
    expect(match.ball.shotType).toBe('slice');
    expect(match.ball.vy).toBeLessThan(0);
    expect(match.rallyHits).toBe(2);
  });

  it('los combos de dobles potencian la técnica si la química de la pareja es alta', () => {
    const cfg = getQuickMatchConfig({
      career: null,
      opponentPresetId: 'preset_marco',
      surface: 'dura',
      difficulty: 'estandar',
      formatId: 'rapido',
      mode: 'doubles',
    });
    const conQuimica = new PartidaArcade(
      cfg,
      {
        tecnicasActivas: true,
        tecnicasHumano: ['meteoro_carmesi'],
        tecnicasRival: [],
        espirituHumano: 100,
        espirituRival: 0,
        respuestaIA: 0,
        quimicaDobles: 80,
      },
      crearRngSemilla(77),
    );
    prepararBolaParaHumano(conQuimica);
    conQuimica.step(0.016, entradaNeutral({ specialPressed: true }));
    const eventos = conQuimica.drainEvents();
    const tecnica = eventos.find((e) => e.type === 'tecnica');
    expect(tecnica).toBeDefined();
    if (tecnica && tecnica.type === 'tecnica') {
      expect(tecnica.potencia).toBeGreaterThan(1.2);
    }
    expect(conQuimica.getVista().banner?.etiqueta).toContain('COMBO DE DOBLES');
    // Saltar la animación con Enter limpia el banner.
    conQuimica.step(0.016, entradaNeutral({ skipPressed: true }));
    expect(conQuimica.getVista().banner).toBeNull();

    const sinQuimica = new PartidaArcade(
      cfg,
      {
        tecnicasActivas: true,
        tecnicasHumano: ['meteoro_carmesi'],
        tecnicasRival: [],
        espirituHumano: 100,
        espirituRival: 0,
        respuestaIA: 0,
        quimicaDobles: 20,
      },
      crearRngSemilla(78),
    );
    prepararBolaParaHumano(sinQuimica);
    sinQuimica.step(0.016, entradaNeutral({ specialPressed: true }));
    expect(sinQuimica.getVista().banner?.etiqueta).not.toContain('COMBO DE DOBLES');
    expect(sinQuimica.getVista().banner?.nombre).toBe('Meteoro Carmesí');
  });

  it('ejecuta la técnica de saque Trueno Vertical al servir con el Espíritu cargado', () => {
    const partida = crearPartida();
    const match = partida.match;
    expect(match.phase).toBe('serving');
    expect(match.getServerActor().controller).toBe('human');
    // Cargar la técnica de saque con el botón de especial.
    partida.step(0.016, entradaNeutral({ specialPressed: true }));
    partida.drainEvents();
    // Mantener pulsado el golpe para lanzar la bola.
    partida.step(0.016, entradaNeutral({ flatHeld: true, flatPressed: true }));
    expect(match.serveTossActive).toBe(true);
    // Mantener hasta cerca del ápice (0.9 s).
    for (let i = 0; i < 50; i += 1) {
      partida.step(0.016, entradaNeutral({ flatHeld: true }));
    }
    partida.drainEvents();
    // Soltar en el ápice: saque válido + técnica de saque.
    partida.step(0.016, entradaNeutral({ flatReleased: true }));
    const eventos = partida.drainEvents();
    const tecnica = eventos.find((e) => e.type === 'tecnica');
    expect(tecnica).toBeDefined();
    if (tecnica && tecnica.type === 'tecnica') {
      expect(tecnica.id).toBe('trueno_vertical');
    }
    expect(partida.arcade.enVuelo?.id).toBe('trueno_vertical');
    expect(partida.arcade.equipos[0].espiritu).toBeLessThan(100);
  });
});
