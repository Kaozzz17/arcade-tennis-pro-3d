import { describe, expect, it } from 'vitest';
import { COURT, MATCH_FORMATS, QUICK_MATCH_PRESETS } from '../src/core/constants';
import {
  FASE_RETRO,
  SistemaFasesRetro,
  debeCongelarGolpe,
  efectoDesdeZona,
  esSwipeArriba,
  geometriaBolaGrande,
  objetivoGolpe,
  objetivoSaque,
  zonaBolaGrande,
} from '../src/engine/fasesRetro';
import { TennisMatch } from '../src/engine/partido';
import { solveBallisticShot, stepBallPhysics } from '../src/engine/physics';
import type { GameInputState, MatchConfig } from '../src/types/game';

function configBase(formatId: keyof typeof MATCH_FORMATS = 'rapido'): MatchConfig {
  const p = QUICK_MATCH_PRESETS[0]!;
  const actor = (team: 0 | 1, controller: 'human' | 'ai'): MatchConfig['actors'][number] => ({
    id: team === 0 ? 'humano' : 'rival',
    name: team === 0 ? 'HUMANO' : 'RIVAL',
    country: 'ESP',
    team,
    controller,
    doublesSide: 'deuce',
    style: 'equilibrado',
    favSurface: 'dura',
    shirt: '#22d3ee',
    shorts: '#0f172a',
    pelo: '#171210',
    piel: '#e0b48d',
    stats: { ...p.stats },
    difficulty: 'estandar',
  });
  return {
    context: 'quick',
    mode: 'singles',
    surface: 'dura',
    difficulty: 'estandar',
    format: { ...MATCH_FORMATS[formatId] },
    actors: [actor(0, 'human'), actor(1, 'ai')],
  };
}

/** Deja el partido en rally con la bola ya encima del jugador humano. */
function prepararLlegada(match: TennisMatch): void {
  const humano = match.getHumanActor()!;
  match.phase = 'rally';
  humano.x = 0;
  humano.y = 9.2;
  humano.vx = 0;
  humano.vy = 0;
  humano.charge = 0;
  humano.charging = false;
  humano.hitCooldown = 0;
  humano.swingTimer = 0;
  match.hitstopTimer = 0;
  const b = match.ball;
  b.inPlay = true;
  b.serveActive = false;
  b.lastTeam = 1;
  b.lastActorId = 'rival';
  b.x = 0;
  b.y = humano.y - 1.1;
  b.z = 1.1;
  b.vx = 0;
  b.vy = 0;
  b.vz = 0;
  b.totalBounces = 1;
  b.age = 0;
  match.drainEvents();
}

function llegarAFase2(match: TennisMatch, esSaque = false): SistemaFasesRetro {
  const sistema = new SistemaFasesRetro();
  sistema.iniciarFase1(match, esSaque ? 'saque' : 'golpe');
  // Arrastre hacia abajo y a la derecha: potencia alta y dirección derecha.
  sistema.punteroAbajo(match, 0.4, 0.4);
  sistema.punteroMover(match, 0.62, 0.7);
  expect(sistema.punteroArriba(match, 0.62, 0.7)).toBe(true);
  expect(sistema.fase).toBe('impacto');
  return sistema;
}

function tapBola(
  sistema: SistemaFasesRetro,
  dxRel: number,
  dyRel: number,
  swipeArriba = false,
): ReturnType<SistemaFasesRetro['impactoSoltar']> {
  const bola = sistema.bolaGrande;
  const x = bola.x + dxRel * bola.r;
  const y = bola.y + dyRel * bola.r * bola.aspecto;
  expect(sistema.impactoAbajo(x, y, bola)).toBe(true);
  if (swipeArriba) {
    return sistema.impactoSoltar(x, y - 0.12);
  }
  return sistema.impactoSoltar(x, y);
}

describe('Retro Slam: Fase 1 (apuntar y potencia con pausa total)', () => {
  it('arrastrar hacia abajo y a los lados fija potencia y dirección exactas', () => {
    const match = new TennisMatch(configBase(), () => 0.5);
    prepararLlegada(match);
    const sistema = new SistemaFasesRetro();
    sistema.iniciarFase1(match, 'golpe');
    expect(sistema.fase).toBe('apuntar');

    sistema.punteroAbajo(match, 0.5, 0.4);
    sistema.punteroMover(match, 0.7, 0.55);
    const potenciaMedia = sistema.potencia;
    const direccionDerecha = sistema.direccion;
    expect(potenciaMedia).toBeGreaterThan(0.3);
    expect(potenciaMedia).toBeLessThan(0.7);
    expect(direccionDerecha).toBeGreaterThan(0.3);
    expect(sistema.objetivoX).toBeGreaterThan(0);
    expect(sistema.objetivoY).toBeLessThan(0);

    sistema.punteroMover(match, 0.3, 0.8);
    expect(sistema.potencia).toBeGreaterThan(potenciaMedia);
    expect(sistema.direccion).toBeLessThan(0);
    expect(sistema.objetivoX).toBeLessThan(0);

    // Sin límite de tiempo en Fase 1: avanzar el reloj no cambia nada.
    const potenciaAntes = sistema.potencia;
    expect(sistema.impactoActualizar(999)).toBeNull();
    expect(sistema.fase).toBe('apuntar');
    expect(sistema.potencia).toBe(potenciaAntes);
    expect(sistema.progreso).toBe(0);

    expect(sistema.punteroArriba(match, 0.3, 0.8)).toBe(true);
    expect(sistema.fase).toBe('impacto');
    expect(sistema.potencia).toBeCloseTo(potenciaAntes, 6);
  });

  it('la potencia corta deja la bola corta y la larga la deja profunda', () => {
    const corta = objetivoGolpe(0, COURT.SINGLES_HALF_X, 0, 0.05);
    const larga = objetivoGolpe(0, COURT.SINGLES_HALF_X, 0, 1);
    expect(corta.y).toBeLessThan(0);
    expect(larga.y).toBeLessThan(corta.y);
    expect(Math.abs(larga.y)).toBeGreaterThan(Math.abs(corta.y) + 5);
    const izquierda = objetivoGolpe(0, COURT.SINGLES_HALF_X, -1, 0.5);
    const derecha = objetivoGolpe(0, COURT.SINGLES_HALF_X, 1, 0.5);
    expect(izquierda.x).toBeLessThan(0);
    expect(derecha.x).toBeGreaterThan(0);
  });

  it('el objetivo de saque siempre cae dentro del cuadro de servicio', () => {
    for (const box of ['deuce', 'ad'] as const) {
      for (const dir of [-1, -0.5, 0, 0.5, 1]) {
        const obj = objetivoSaque(0, box, dir, 0.7);
        expect(obj.y).toBeLessThan(0);
        expect(Math.abs(obj.y)).toBeLessThanOrEqual(COURT.SERVICE_Y);
        if (box === 'deuce') expect(obj.x).toBeLessThanOrEqual(0);
        else expect(obj.x).toBeGreaterThanOrEqual(0);
        expect(Math.abs(obj.x)).toBeLessThan(COURT.SINGLES_HALF_X);
      }
    }
  });
});

describe('Retro Slam: Fase 2 (bola grande, efecto y clutch)', () => {
  it('detecta el efecto por zona: arriba topspin, lados slice, abajo dejada, centro plano', () => {
    const match = new TennisMatch(configBase(), () => 0.5);
    prepararLlegada(match);
    const sistema = llegarAFase2(match);

    expect(tapBola(sistema, 0, -0.65)?.shot).toBe('topspin');
    expect(sistema.fase).toBe('en_juego');

    const otra = llegarAFase2(match);
    expect(tapBola(otra, 0.7, 0)?.shot).toBe('slice');
    const otra2 = llegarAFase2(match);
    expect(tapBola(otra2, -0.7, 0)?.shot).toBe('slice');
    const otra3 = llegarAFase2(match);
    expect(tapBola(otra3, 0, 0.65)?.shot).toBe('drop');
    const otra4 = llegarAFase2(match);
    expect(tapBola(otra4, 0, 0)?.shot).toBe('flat');
  });

  it('deslizar hacia arriba sobre la bola ejecuta un globo (lob)', () => {
    const match = new TennisMatch(configBase(), () => 0.5);
    prepararLlegada(match);
    const sistema = llegarAFase2(match);
    const res = tapBola(sistema, 0, 0, true);
    expect(res?.shot).toBe('lob');
    expect(res?.fallo).toBe(false);
    expect(esSwipeArriba(0.5, 0.6, 0.5, 0.45)).toBe(true);
    expect(esSwipeArriba(0.5, 0.6, 0.5, 0.7)).toBe(false);
  });

  it('si la bola grande llega al punto de impacto sin tocarla se resuelve como fallo', () => {
    const match = new TennisMatch(configBase(), () => 0.5);
    prepararLlegada(match);
    const sistema = llegarAFase2(match);
    expect(sistema.progreso).toBe(0);
    expect(sistema.impactoActualizar(sistema.duracion * 0.5)).toBeNull();
    expect(sistema.fase).toBe('impacto');
    expect(sistema.progreso).toBeCloseTo(0.5, 3);
    const fallo = sistema.impactoActualizar(sistema.duracion);
    expect(fallo?.fallo).toBe(true);
    expect(fallo?.shot).toBe('flat');
    expect(fallo?.calidad).toBe('muy_tarde');
    expect(sistema.fase).toBe('en_juego');
  });

  it('en punto de presión la bola grande es más rápida y pequeña; Concentración la agranda y frena', () => {
    const normal = new TennisMatch(configBase(), () => 0.5);
    prepararLlegada(normal);
    const sNormal = llegarAFase2(normal);
    const rNormal = geometriaBolaGrande(0.5, sNormal.factorRadio).r;
    const dNormal = sNormal.duracion;
    expect(sNormal.clutch).toBe(false);

    const presion = new TennisMatch(configBase(), () => 0.5);
    for (let i = 0; i < 3; i += 1) presion.awardPoint(1);
    expect(presion.esMomentoClutch()).toBe(true);
    prepararLlegada(presion);
    const sPresion = llegarAFase2(presion);
    const rPresion = geometriaBolaGrande(0.5, sPresion.factorRadio).r;
    expect(sPresion.clutch).toBe(true);
    expect(rPresion).toBeLessThan(rNormal);
    expect(sPresion.duracion).toBeLessThan(dNormal);

    const concentrado = new TennisMatch(configBase(), () => 0.5);
    for (let i = 0; i < 3; i += 1) concentrado.awardPoint(1);
    for (const a of concentrado.actors) a.stats.saq = 1.15;
    prepararLlegada(concentrado);
    const sConcentrado = llegarAFase2(concentrado);
    expect(sConcentrado.factorRadio).toBeGreaterThan(sPresion.factorRadio);
    expect(sConcentrado.duracion).toBeGreaterThan(sPresion.duracion);
  });

  it('las funciones puras de zona y geometría son coherentes', () => {
    expect(zonaBolaGrande(0, -0.7)).toBe('arriba');
    expect(zonaBolaGrande(0, 0.7)).toBe('abajo');
    expect(zonaBolaGrande(0.7, 0)).toBe('derecha');
    expect(zonaBolaGrande(-0.7, 0)).toBe('izquierda');
    expect(zonaBolaGrande(0.05, 0.05)).toBe('centro');
    expect(efectoDesdeZona('arriba', false)).toBe('topspin');
    expect(efectoDesdeZona('izquierda', false)).toBe('slice');
    expect(efectoDesdeZona('abajo', false)).toBe('drop');
    expect(efectoDesdeZona('centro', false)).toBe('flat');
    expect(efectoDesdeZona('abajo', true)).toBe('slice');
    const g0 = geometriaBolaGrande(0, 1);
    const g1 = geometriaBolaGrande(1, 1);
    expect(g1.y).toBeGreaterThan(g0.y);
    expect(g1.r).toBeGreaterThan(g0.r);
    expect(g0.impactoY).toBeGreaterThan(g0.y);
  });
});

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
  };
}

describe('Retro Slam: congelación y ejecución del golpe/saque', () => {
  it('el auto-run persigue la bola, bota y el partido se congela al llegar al jugador', () => {
    const match = new TennisMatch(configBase(), () => 0.5);
    const humano = match.getHumanActor()!;
    match.phase = 'rally';
    humano.x = -1.5;
    humano.y = 10.5;
    humano.vx = 0;
    humano.vy = 0;
    humano.stamina = 100;
    humano.hitCooldown = 0;
    const solved = solveBallisticShot({
      startX: -1,
      startY: -12,
      startZ: 1.4,
      targetX: 1.6,
      targetY: 7,
      shotType: 'flat',
      spinX: 0,
      spinY: 0.1,
      speedScale: 1,
    });
    const b = match.ball;
    b.inPlay = true;
    b.serveActive = false;
    b.lastTeam = 1;
    b.lastActorId = 'rival';
    b.x = -1;
    b.y = -12;
    b.z = 1.4;
    b.vx = solved.vx;
    b.vy = solved.vy;
    b.vz = solved.vz;
    b.spinX = 0;
    b.spinY = 0.1;
    b.totalBounces = 0;
    b.bouncesOnSide = [0, 0];
    b.age = 0;
    b.trail = [];

    let congelado = false;
    for (let i = 0; i < 400; i += 1) {
      match.step(1 / 60, entradaNeutral());
      if (match.phase !== 'rally') break;
      if (debeCongelarGolpe(match)) {
        congelado = true;
        break;
      }
    }
    expect(match.phase).toBe('rally');
    expect(congelado).toBe(true);
    expect(match.ball.totalBounces).toBeGreaterThanOrEqual(1);
    expect(Math.hypot(match.ball.x - humano.x, match.ball.y - humano.y)).toBeLessThanOrEqual(
      FASE_RETRO.RADIO_LLEGADA,
    );
  });

  it('cualquier saque de Fase 2 (cuadro, dirección y efecto) bota dentro sin falta', () => {
    for (const box of ['deuce', 'ad'] as const) {
      for (const direccion of [-0.8, 0, 0.8]) {
        for (const efecto of ['flat', 'topspin', 'slice'] as const) {
          const match = new TennisMatch(configBase(), () => 0.5);
          match.score.serveBox = box;
          match.ball.serveBox = box;
          const sistema = new SistemaFasesRetro();
          sistema.iniciarFase1(match, 'saque');
          sistema.punteroAbajo(match, 0.5, 0.4);
          sistema.punteroMover(match, 0.5 + direccion * FASE_RETRO.ARRASTRE_DIRECCION, 0.65);
          sistema.punteroArriba(match, 0.5 + direccion * FASE_RETRO.ARRASTRE_DIRECCION, 0.65);
          const dx = efecto === 'slice' ? 0.7 : 0;
          const dy = efecto === 'topspin' ? -0.65 : 0;
          const res = tapBola(sistema, dx, dy);
          expect(res?.shot).toBe(efecto);
          match.executeServe(match.getServerActor(), res!.shot, res!.calidad, 0, {
            potencia: res!.potencia,
            objetivoX: res!.saqueObjetivoX!,
            objetivoY: res!.saqueObjetivoY!,
          });
          let bote: { inBounds: boolean } | null = null;
          for (let i = 0; i < 600 && !bote; i += 1) {
            const paso = stepBallPhysics(match.ball, 1 / 120, match.config.surface, match.config.mode);
            if (paso.bounces.length > 0) bote = { inBounds: paso.bounces[0]!.inBounds };
          }
          expect(bote?.inBounds, `${box} ${direccion} ${efecto}`).toBe(true);
        }
      }
    }
  });

  it('detecta cuándo la bola llega al jugador y no congela si va hacia el rival', () => {
    const match = new TennisMatch(configBase(), () => 0.5);
    prepararLlegada(match);
    expect(debeCongelarGolpe(match)).toBe(true);

    const humano = match.getHumanActor()!;
    match.ball.lastTeam = 0;
    expect(debeCongelarGolpe(match)).toBe(false);
    match.ball.lastTeam = 1;
    match.ball.y = -2;
    expect(debeCongelarGolpe(match)).toBe(false);
    match.ball.y = humano.y - 1.1;
    match.ball.x = 20;
    expect(debeCongelarGolpe(match)).toBe(false);

    // En el fondo hay que esperar al bote; en la red se puede volear antes del bote.
    match.ball.x = 0;
    match.ball.totalBounces = 0;
    expect(debeCongelarGolpe(match)).toBe(false);
    humano.y = 2.5;
    match.ball.y = humano.y - 1.1;
    expect(debeCongelarGolpe(match)).toBe(true);
  });

  it('el golpe de Fase 2 sale con la potencia/dirección de Fase 1 y el efecto elegido', () => {
    const match = new TennisMatch(configBase(), () => 0.5);
    prepararLlegada(match);
    const sistema = llegarAFase2(match);
    const res = tapBola(sistema, 0, -0.65);
    expect(res).not.toBeNull();
    expect(res?.shot).toBe('topspin');
    expect(res?.potencia).toBeGreaterThan(0.5);
    expect(res?.aimX).toBeGreaterThan(0);
    expect(res?.aimY).toBeLessThan(0);

    expect(
      match.ejecutarGolpeFases({
        shotType: res!.shot,
        aimX: res!.aimX,
        aimY: res!.aimY,
        potencia: res!.potencia,
        calidad: res!.calidad,
        fallo: res!.fallo,
      }),
    ).toBe(true);
    expect(match.phase).toBe('rally');
    expect(match.ball.inPlay).toBe(true);
    expect(match.ball.lastTeam).toBe(0);
    expect(match.ball.shotType).toBe('topspin');
    expect(match.ball.vy).toBeLessThan(0);
    expect(match.ball.spinY).toBeGreaterThan(0);
    const hit = match.drainEvents().find((ev) => ev.type === 'hit');
    expect(hit?.quality).toBe('perfecto');
  });

  it('el saque de Fase 2 es seguro, sale con dirección del arrastre y sin falta injusta', () => {
    const match = new TennisMatch(configBase(), () => 0.5);
    const sistema = llegarAFase2(match, true);
    expect(sistema.tipo).toBe('saque');
    const res = tapBola(sistema, 0, 0);
    expect(res?.tipo).toBe('saque');
    expect(res?.shot).toBe('flat');
    expect(res?.fallo).toBe(false);
    expect(res?.saqueObjetivoX).toBeGreaterThan(-COURT.SINGLES_HALF_X);
    expect(res?.saqueObjetivoX).toBeLessThanOrEqual(0);
    expect(res?.saqueObjetivoY).toBeLessThan(0);
    expect(res?.saqueObjetivoY).toBeGreaterThanOrEqual(-COURT.SERVICE_Y);

    const server = match.getServerActor();
    match.executeServe(server, res!.shot, res!.calidad, 0, {
      potencia: res!.potencia,
      objetivoX: res!.saqueObjetivoX!,
      objetivoY: res!.saqueObjetivoY!,
    });
    expect(match.phase).toBe('rally');
    expect(match.ball.inPlay).toBe(true);
    expect(match.ball.serveActive).toBe(true);
    expect(match.ball.vy).toBeLessThan(0);

    let primerBote: { x: number; y: number; inBounds: boolean } | null = null;
    for (let i = 0; i < 600 && !primerBote; i += 1) {
      const resPaso = stepBallPhysics(match.ball, 1 / 120, match.config.surface, match.config.mode);
      if (resPaso.bounces.length > 0) {
        const b = resPaso.bounces[0]!;
        primerBote = { x: b.x, y: b.y, inBounds: b.inBounds };
      }
    }
    expect(primerBote).not.toBeNull();
    expect(primerBote!.inBounds).toBe(true);
    expect(match.score.serveFaults).toBe(0);
  });

  it('flujo online: vista visual del invitado, apuntado canónico y resolución de efecto', () => {
    const match = new TennisMatch(configBase(), () => 0.5);
    const visual = new SistemaFasesRetro();
    visual.iniciarFaseVisual('golpe', 'deuce', COURT.SINGLES_HALF_X, 1);
    visual.punteroAbajo(match, 0.5, 0.4);
    visual.punteroMover(match, 0.68, 0.7);
    expect(visual.objetivoX).toBeGreaterThan(0);
    expect(visual.objetivoY).toBeLessThan(0);
    const apuntado = visual.fijarApuntadoVisual(match, 0.68, 0.7);
    expect(apuntado).not.toBeNull();
    expect(apuntado!.direccion).toBeGreaterThan(0.3);
    visual.prepararImpactoVisual(1, 0.95, false, 'golpe');
    expect(visual.fase).toBe('impacto');
    const geometria = visual.bolaGrande;
    expect(visual.impactoAbajo(geometria.x, geometria.y, geometria)).toBe(true);
    const resVisual = visual.impactoSoltar(geometria.x, geometria.y);
    expect(resVisual?.shot).toBe('flat');

    // Servidor canónico: el invitado (team 1) invierte su dirección visual para apuntar al lado correcto.
    const servidor = new SistemaFasesRetro();
    servidor.iniciarFase1(match, 'golpe', match.actors.find((a) => a.team === 1));
    expect(servidor.equipo).toBe(1);
    expect(servidor.aplicarApuntado(match, apuntado!.potencia, -apuntado!.direccion)).toBe(true);
    expect(servidor.fase).toBe('impacto');
    expect(servidor.objetivoX).toBeLessThan(0);
    expect(servidor.objetivoY).toBeGreaterThan(0);
    const res = servidor.resolverImpactoOnline('topspin', false);
    expect(res?.shot).toBe('topspin');
    expect(res?.tipo).toBe('golpe');
    expect(res?.aimX).toBeLessThan(0);
    expect(res?.aimY).toBeGreaterThan(0);

    // En saque solo se permiten plano, topspin y slice; un efecto inválido cae a plano.
    const saque = new SistemaFasesRetro();
    saque.iniciarFase1(match, 'saque', match.actors.find((a) => a.team === 0));
    saque.aplicarApuntado(match, 0.6, 0);
    const resSaque = saque.resolverImpactoOnline('drop', false);
    expect(resSaque?.shot).toBe('flat');
    expect(resSaque?.tipo).toBe('saque');
    expect(resSaque?.saqueObjetivoY).toBeLessThan(0);
  });

  it('la Fase 2 de saque sin tocar la bola resuelve un saque plano seguro', () => {
    const match = new TennisMatch(configBase(), () => 0.5);
    const sistema = llegarAFase2(match, true);
    const res = sistema.impactoActualizar(FASE_RETRO.DURACION_MAX * 2);
    expect(res?.tipo).toBe('saque');
    expect(res?.shot).toBe('flat');
    expect(res?.calidad).toBe('perfecto');
    expect(sistema.fase).toBe('en_juego');
  });
});
