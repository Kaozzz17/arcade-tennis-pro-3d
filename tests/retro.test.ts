import { describe, expect, it } from 'vitest';
import {
  CLAVE_CARRERA_RETRO,
  PATROCINIOS,
  aplicarDilema,
  aplicarEntrevista,
  calendarioRetro,
  cargarCarreraRetro,
  comprarBebida,
  comprarEquipo,
  comprarSiguienteEstiloVida,
  contactoRetro,
  crearCarreraRetro,
  descansarSemana,
  desgasteItem,
  entrenamientoRetro,
  eventosDisponibles,
  firmarPatrocinio,
  guardarCarreraRetro,
  inscribirTorneo,
  registrarPartidoRetro,
  statsEfectivos,
  usarBebida,
  type EstadoCarreraRetro,
} from '../src/career/retro';

class MemoriaStorage {
  private datos = new Map<string, string>();
  getItem(k: string): string | null {
    return this.datos.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.datos.set(k, String(v));
  }
  removeItem(k: string): void {
    this.datos.delete(k);
  }
  clear(): void {
    this.datos.clear();
  }
  key(i: number): string | null {
    return Array.from(this.datos.keys())[i] ?? null;
  }
  get length(): number {
    return this.datos.size;
  }
}

function nuevaCarrera(): EstadoCarreraRetro {
  return crearCarreraRetro({
    nombre: 'LUCIA VEGA',
    pais: 'ESP',
    estilo: 'equilibrado',
    superficieFav: 'tierra',
    aspecto: { shirt: '#22d3ee', shorts: '#0f172a', pelo: '#3a2618', piel: '#e0b48d' },
  });
}

function memoria(): Storage {
  return new MemoriaStorage() as unknown as Storage;
}

describe('Carrera Retro: creación, guardado y compatibilidad', () => {
  it('crea una carrera inicial coherente con 5 atributos y equipo básico', () => {
    const e = nuevaCarrera();
    expect(e.version).toBe(1);
    expect(e.monedas).toBe(700);
    expect(e.energia).toBe(100);
    expect(e.edad).toBe(18);
    expect(Object.keys(e.stats).sort()).toEqual(['pot', 'pre', 'res', 'saq', 'vel']);
    expect(e.equipoPropio).toContain('raqueta_club');
    expect(e.coach.misiones).toHaveLength(3);
    expect(eventosDisponibles(e).length).toBeGreaterThan(3);
    expect(calendarioRetro(1)[0]?.semana).toBe(1);
  });

  it('guarda, carga y sanea partidas con campos ausentes sin romper la versión', () => {
    const storage = memoria();
    const e = nuevaCarrera();
    e.monedas = 1234;
    e.stats.pot = 0.77;
    e.desgasteEquipo.raqueta_control = 9;
    guardarCarreraRetro(e, storage);
    expect(storage.getItem(CLAVE_CARRERA_RETRO)).not.toBeNull();
    const cargada = cargarCarreraRetro(storage);
    expect(cargada?.monedas).toBe(1234);
    expect(cargada?.stats.pot).toBe(0.77);

    // Guardado antiguo/incompleto: solo campos mínimos.
    storage.setItem(CLAVE_CARRERA_RETRO, JSON.stringify({ version: 1, nombre: 'VIEJO', monedas: 50 }));
    const saneada = cargarCarreraRetro(storage);
    expect(saneada?.nombre).toBe('VIEJO');
    expect(saneada?.monedas).toBe(50);
    expect(saneada?.stats.vel).toBeGreaterThan(0);
    expect(saneada?.torneoActivo).toBeNull();
    expect(saneada?.equipo.raqueta).toBe('raqueta_club');

    // Versión desconocida: no carga.
    storage.setItem(CLAVE_CARRERA_RETRO, JSON.stringify({ version: 99 }));
    expect(cargarCarreraRetro(storage)).toBeNull();
  });
});

describe('Carrera Retro: calendario, torneos y desgaste', () => {
  it('inscribe descontando cuota y energía de viaje', () => {
    const e = nuevaCarrera();
    const evento = eventosDisponibles(e)[0]!;
    const res = inscribirTorneo(e, evento.id);
    expect(res.ok).toBe(true);
    expect(res.estado.monedas).toBe(e.monedas - evento.cuota);
    expect(res.estado.energia).toBe(e.energia - evento.energiaViaje);
    expect(res.estado.torneoActivo?.totalRondas).toBe(evento.rondas);
    expect(res.estado.totales.torneosJugados).toBe(1);
    // No se puede inscribir en dos a la vez.
    expect(inscribirTorneo(res.estado, evento.id).ok).toBe(false);
  });

  it('rechaza inscripción sin monedas o sin energía suficiente', () => {
    const e = nuevaCarrera();
    e.monedas = 0;
    expect(inscribirTorneo(e, 'barrio').ok).toBe(false);
    const e2 = nuevaCarrera();
    e2.energia = 2;
    expect(inscribirTorneo(e2, 'barrio').ok).toBe(false);
  });

  it('ganar rondas y el título da premio, puntos, seguidores y desgasta equipo', () => {
    let e = nuevaCarrera();
    e = inscribirTorneo(e, 'barrio').estado;
    const desgasteRaqueta = desgasteItem(e, 'raqueta').actual;
    // Cuartos y semifinal.
    for (let r = 1; r <= 2; r += 1) {
      const reg = registrarPartidoRetro(e, {
        gano: true,
        marcador: '3-1',
        topSpins: 1,
        lobs: 0,
        matchPointsSaved: 0,
      }, () => 0.99);
      expect(reg.campeon).toBe(false);
      expect(reg.eliminado).toBe(false);
      expect(reg.estado.torneoActivo?.ronda).toBe(r + 1);
      e = reg.estado;
    }
    expect(desgasteItem(e, 'raqueta').actual).toBe(desgasteRaqueta - 2);
    const monedasAntes = e.monedas;
    const puntosAntes = e.rankingPuntos;
    const segAntes = e.seguidores;
    const final = registrarPartidoRetro(e, {
      gano: true,
      marcador: '3-2',
      topSpins: 1,
      lobs: 0,
      matchPointsSaved: 0,
    }, () => 0.99);
    expect(final.campeon).toBe(true);
    expect(final.premio).toBe(480);
    expect(final.estado.torneoActivo).toBeNull();
    expect(final.estado.monedas).toBe(monedasAntes + 480);
    expect(final.estado.rankingPuntos).toBe(puntosAntes + 250);
    expect(final.estado.seguidores).toBeGreaterThan(segAntes);
    expect(final.estado.totales.torneosGanados).toBe(1);
    expect(final.estado.totales.titulosPorSuperficie.dura).toBe(1);
    expect(final.estado.entrevistaPendiente).toBe(true);
    expect(final.estado.semana).toBe(2);
    expect(final.estado.temporadaActual.titulos).toBe(1);
  });

  it('una derrota elimina del torneo, avanza la semana y no da premio', () => {
    let e = nuevaCarrera();
    e = inscribirTorneo(e, 'barrio').estado;
    const monedasAntes = e.monedas;
    const reg = registrarPartidoRetro(e, {
      gano: false,
      marcador: '1-3',
      topSpins: 0,
      lobs: 0,
      matchPointsSaved: 0,
    }, () => 0.99);
    expect(reg.eliminado).toBe(true);
    expect(reg.premio).toBe(0);
    expect(reg.estado.torneoActivo).toBeNull();
    expect(reg.estado.monedas).toBe(monedasAntes);
    expect(reg.estado.semana).toBe(2);
    expect(reg.estado.felicidad).toBeLessThan(e.felicidad);
  });

  it('las misiones de entrenadora progresan y recompensan al completarse', () => {
    let e = inscribirTorneo(nuevaCarrera(), 'barrio').estado;
    const bebidasAntes = e.bebidas;
    const reg = registrarPartidoRetro(e, {
      gano: true,
      marcador: '3-0',
      topSpins: 5,
      lobs: 3,
      matchPointsSaved: 1,
    }, () => 0.99);
    e = reg.estado;
    expect(e.coach.misiones.every((m) => m.completada)).toBe(true);
    expect(e.bebidas).toBeGreaterThanOrEqual(bebidasAntes + 3);
    expect(reg.mensajes.some((m) => m.includes('Misión de entrenadora'))).toBe(true);
  });
});

describe('Carrera Retro: energía, contactos, entrenamiento y equipo', () => {
  it('las bebidas se compran con monedas del juego y recuperan 40% de energía', () => {
    let e = nuevaCarrera();
    const compra = comprarBebida(e);
    expect(compra.ok).toBe(true);
    expect(compra.estado.bebidas).toBe(e.bebidas + 1);
    expect(compra.estado.monedas).toBe(e.monedas - 120);
    e = compra.estado;
    e.energia = 30;
    const uso = usarBebida(e);
    expect(uso.ok).toBe(true);
    expect(uso.estado.energia).toBe(70);
    expect(uso.estado.bebidas).toBe(e.bebidas - 1);
    // Sin monedas no hay bebida.
    const sinMonedas = { ...e, monedas: 0 };
    expect(comprarBebida(sinMonedas).ok).toBe(false);
  });

  it('contactos gasta 25% de energía y sube felicidad; el éxito da bebida', () => {
    const e = nuevaCarrera();
    const res = contactoRetro(e, true);
    expect(res.ok).toBe(true);
    expect(res.estado.energia).toBe(75);
    expect(res.estado.felicidad).toBeGreaterThan(e.felicidad);
    expect(res.estado.bebidas).toBe(e.bebidas + 1);
    const cansado = { ...e, energia: 20 };
    expect(contactoRetro(cansado, false).ok).toBe(false);
  });

  it('entrenar gasta 40% de energía, sube el atributo asociado y da XP', () => {
    const e = nuevaCarrera();
    const res = entrenamientoRetro(e, 'dianas', 60, 6);
    expect(res.ok).toBe(true);
    expect(res.estado.energia).toBe(60);
    expect(res.estado.stats.pre).toBeGreaterThan(e.stats.pre);
    expect(res.estado.xp).toBeGreaterThan(e.xp);
    const bajo = { ...e, energia: 30 };
    expect(entrenamientoRetro(bajo, 'saques', 50, 2).ok).toBe(false);
  });

  it('descansar recupera energía, avanza la semana y el éxito del minijuego da bebida', () => {
    const e = nuevaCarrera();
    e.energia = 30;
    const res = descansarSemana(e, true);
    expect(res.ok).toBe(true);
    expect(res.estado.energia).toBe(78);
    expect(res.estado.semana).toBe(2);
    expect(res.estado.bebidas).toBe(e.bebidas + 1);
    // En torneo activo no se puede descansar.
    const enTorneo = inscribirTorneo(nuevaCarrera(), 'barrio').estado;
    expect(descansarSemana(enTorneo, false).ok).toBe(false);
  });

  it('el equipamiento da bonus, se desgasta y deja de rendir a 0', () => {
    let e = nuevaCarrera();
    const base = statsEfectivos(e);
    e.monedas = 2000;
    const compra = comprarEquipo(e, 'raqueta_potencia');
    expect(compra.ok).toBe(true);
    e = compra.estado;
    const conRaqueta = statsEfectivos(e);
    expect(conRaqueta.pot).toBeGreaterThan(base.pot);
    expect(e.equipo.raqueta).toBe('raqueta_potencia');
    // Desgastar hasta 0 con partidos de torneo.
    e = inscribirTorneo(e, 'barrio').estado;
    for (let i = 0; i < 25; i += 1) {
      if (!e.torneoActivo) {
        e.semana = 1;
        e.energia = 100;
        e.monedas = Math.max(e.monedas, 100);
        e = inscribirTorneo(e, 'barrio').estado;
      }
      e = registrarPartidoRetro(e, {
        gano: true,
        marcador: '3-0',
        topSpins: 0,
        lobs: 0,
        matchPointsSaved: 0,
      }, () => 0.99).estado;
    }
    expect(desgasteItem(e, 'raqueta').actual).toBe(0);
    const roto = statsEfectivos(e);
    expect(roto.pot).toBeCloseTo(e.stats.pot, 5);
  });

  it('lifestyle multiplica seguidores y se compra por niveles', () => {
    let e = nuevaCarrera();
    e.monedas = 5000;
    const antes = e.seguidores;
    const compra = comprarSiguienteEstiloVida(e);
    expect(compra.ok).toBe(true);
    e = compra.estado;
    expect(e.estiloVida).toBe(1);
    expect(e.seguidores).toBeGreaterThan(antes);
    // Con multiplicador x1.5, una victoria da más seguidores que con x1.
    const base = inscribirTorneo(nuevaCarrera(), 'barrio').estado;
    const conVida = inscribirTorneo(compra.estado, 'barrio').estado;
    const rBase = registrarPartidoRetro(base, { gano: true, marcador: '3-0', topSpins: 0, lobs: 0, matchPointsSaved: 0 }, () => 0.99).estado;
    const rVida = registrarPartidoRetro(conVida, { gano: true, marcador: '3-0', topSpins: 0, lobs: 0, matchPointsSaved: 0 }, () => 0.99).estado;
    expect(rVida.seguidores - conVida.seguidores).toBeGreaterThan(rBase.seguidores - base.seguidores);
  });
});

describe('Carrera Retro: patrocinios, entrevista, dilemas e histórico', () => {
  it('firma patrocinio, cobra el pago inicial y da bono al ganar un torneo', () => {
    let e = nuevaCarrera();
    const pulso = PATROCINIOS[0]!;
    const firma = firmarPatrocinio(e, pulso.id);
    expect(firma.ok).toBe(true);
    expect(firma.estado.monedas).toBe(e.monedas + pulso.pagoInicial);
    expect(firma.estado.patrocinadorActivo).toBe(pulso.id);
    e = firma.estado;
    e = inscribirTorneo(e, 'barrio').estado;
    for (let i = 0; i < 3; i += 1) {
      e = registrarPartidoRetro(e, { gano: true, marcador: '3-0', topSpins: 0, lobs: 0, matchPointsSaved: 0 }, () => 0.99).estado;
    }
    expect(e.monedas).toBeGreaterThan(firma.estado.monedas);
    expect(e.patrocinios[pulso.id]?.restantes).toBe(pulso.duracionEventos - 1);
    // No se puede firmar otro con uno activo.
    expect(firmarPatrocinio(e, PATROCINIOS[1]!.id).ok).toBe(false);
  });

  it('bloquea patrocinios que exigen rondas o seguidores', () => {
    const e = nuevaCarrera();
    const kestrel = PATROCINIOS[1]!;
    expect(firmarPatrocinio(e, kestrel.id).ok).toBe(false);
  });

  it('la entrevista con timing modifica seguidores, felicidad y monedas según la zona', () => {
    const base = nuevaCarrera();
    const genial = aplicarEntrevista(base, 'amarillo');
    const bien = aplicarEntrevista(base, 'verde');
    const sosa = aplicarEntrevista(base, 'blanco');
    const desastre = aplicarEntrevista(base, 'rojo');
    expect(genial.estado.seguidores).toBeGreaterThan(bien.estado.seguidores);
    expect(bien.estado.seguidores).toBeGreaterThan(sosa.estado.seguidores);
    expect(desastre.estado.seguidores).toBeLessThan(base.seguidores);
    expect(genial.estado.entrevistaPendiente).toBe(false);
    expect(genial.mensaje).toContain('brillante');
  });

  it('los dilemas aplican la opción elegida y se limpian', () => {
    const e = nuevaCarrera();
    e.dilemaPendiente = {
      id: 'test',
      titulo: 'Test',
      texto: 'Elige',
      opciones: [
        { texto: 'A', efectos: { monedas: 100, felicidad: 5 } },
        { texto: 'B', efectos: { energia: -10 } },
      ],
    };
    const res = aplicarDilema(e, 0);
    expect(res.estado.monedas).toBe(e.monedas + 100);
    expect(res.estado.felicidad).toBe(e.felicidad + 5);
    expect(res.estado.dilemaPendiente).toBeNull();
  });

  it('al superar la semana 40 archiva la temporada y empieza la siguiente con más edad', () => {
    const e = nuevaCarrera();
    e.semana = 40;
    e.temporadaActual.titulos = 2;
    e.temporadaActual.victorias = 9;
    const res = descansarSemana(e, false);
    expect(res.ok).toBe(true);
    expect(res.estado.temporada).toBe(2);
    expect(res.estado.edad).toBe(19);
    expect(res.estado.semana).toBe(1);
    expect(res.estado.historialTemporadas).toHaveLength(1);
    expect(res.estado.historialTemporadas[0]?.titulos).toBe(2);
    expect(res.estado.totales.temporadasJugadas).toBe(1);
    expect(res.estado.temporadaActual.titulos).toBe(0);
  });
});
