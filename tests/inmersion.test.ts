import { describe, expect, it } from 'vitest';
import {
  CATALOGO_PATROCINIOS,
  SEGUROS,
  avanzarSemanaInmersion,
  aplicarCalentamiento,
  cambiarEquipacion,
  comprarBillete,
  crearEstadoInmersion,
  firmarPatrocinio,
  generarPostPartido,
  iniciarLegado,
  marcarMensajeLeido,
  mensajeNoLeidos,
  pagarViaje,
  puedeRetirarse,
  reservarHotel,
  responderPrensa,
} from '../src/career/inmersion';
import {
  cargarInmersion,
  guardarInmersion,
} from '../src/career/esquemaInmersion';

class MemoriaStorage implements Storage {
  private datos = new Map<string, string>();
  get length(): number {
    return this.datos.size;
  }
  clear(): void {
    this.datos.clear();
  }
  getItem(key: string): string | null {
    return this.datos.get(key) ?? null;
  }
  key(index: number): string | null {
    return Array.from(this.datos.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.datos.delete(key);
  }
  setItem(key: string, value: string): void {
    this.datos.set(key, value);
  }
}

describe('Carrera inmersiva: economía, cuerpo, relaciones y mundo vivo', () => {
  it('arranca con mensajes sin leer que se pueden marcar como leídos', () => {
    const e = crearEstadoInmersion('ALEX VEGA');
    expect(e.mensajes.length).toBeGreaterThanOrEqual(2);
    const noLeidos = mensajeNoLeidos(e);
    expect(noLeidos).toBe(e.mensajes.length);
    const primero = e.mensajes[0]!;
    const actualizado = marcarMensajeLeido(e, primero.id);
    expect(mensajeNoLeidos(actualizado)).toBe(noLeidos - 1);
    // Inmutable: el estado original no cambia.
    expect(e.mensajes[0]?.leido).toBe(false);
  });

  it('el calentamiento jugable mejora confianza y reduce nervios', () => {
    const e = crearEstadoInmersion('ALEX');
    const bueno = aplicarCalentamiento(e, 1);
    const malo = aplicarCalentamiento(e, 0);
    expect(bueno.bonusConfianza).toBeGreaterThan(malo.bonusConfianza);
    expect(bueno.estado.cuerpo.confianza).toBeGreaterThan(e.cuerpo.confianza);
    expect(bueno.estado.cuerpo.nervios).toBeLessThan(e.cuerpo.nervios);
    expect(bueno.texto.length).toBeGreaterThan(5);
  });

  it('viajes, billetes y hoteles consumen y reponen según la caja', () => {
    const e = crearEstadoInmersion('ALEX');
    const conBillete = pagarViaje(e);
    expect(conBillete.ok).toBe(true);
    expect(conBillete.estado.billetes).toBe(e.billetes - 1);

    const sinNada = { ...e, billetes: 0, dinero: 0 };
    expect(pagarViaje(sinNada).ok).toBe(false);

    const comprado = comprarBillete(e);
    expect(comprado.ok).toBe(true);
    expect(comprado.estado.billetes).toBe(e.billetes + 1);
    expect(comprado.estado.dinero).toBe(e.dinero - SEGUROS.COSTE_BILLETE);

    const hotel = reservarHotel(e, 2);
    expect(hotel.ok).toBe(true);
    expect(hotel.estado.dinero).toBe(e.dinero - 260);
    expect(hotel.estado.cuerpo.fatiga).toBeLessThan(e.cuerpo.fatiga);
    expect(reservarHotel(sinNada, 3).ok).toBe(false);
  });

  it('tras un partido genera portada, redes, premio, trofeo y mensaje del rival', () => {
    const e = crearEstadoInmersion('ALEX');
    const post = generarPostPartido(e, {
      won: true,
      rivalNombre: 'KAITO',
      torneo: 'Open de Valencia',
      marcador: '6-4 / 6-3',
      superficie: 'tierra',
      esFinalTorneo: true,
    });
    expect(post.premio).toBe(SEGUROS.PREMIO_PARTIDO_GANADO + SEGUROS.PREMIO_TORNEO_GANADO);
    expect(post.estado.dinero).toBe(e.dinero + post.premio);
    expect(post.portada.titular.length).toBeGreaterThan(10);
    expect(post.portada.veredicto).toBe('elogio');
    expect(post.redes).toHaveLength(4);
    expect(post.estado.trofeos).toHaveLength(1);
    expect(post.estado.trofeos[0]?.torneo).toBe('Open de Valencia');
    expect(post.estado.mensajes[0]?.de).toBe('rival');
    expect(post.estado.relaciones.prensa).toBeGreaterThan(e.relaciones.prensa);
    expect(post.estado.cuerpo.fatiga).toBeGreaterThan(e.cuerpo.fatiga);

    const derrota = generarPostPartido(e, {
      won: false,
      rivalNombre: 'KAITO',
      torneo: 'Open de Valencia',
      marcador: '3-6 / 4-6',
      superficie: 'tierra',
      esFinalTorneo: false,
    });
    expect(derrota.premio).toBe(90);
    expect(derrota.estado.trofeos).toHaveLength(0);
    expect(derrota.estado.cuerpo.confianza).toBeLessThan(e.cuerpo.confianza);
  });

  it('la rueda de prensa tiene consecuencias distintas según el estilo', () => {
    const e = crearEstadoInmersion('ALEX');
    const humilde = responderPrensa(e, 'humilde');
    const rebelde = responderPrensa(e, 'rebelde');
    expect(humilde.estado.relaciones.prensa).toBeGreaterThan(e.relaciones.prensa);
    expect(rebelde.estado.relaciones.prensa).toBeLessThan(e.relaciones.prensa);
    expect(rebelde.estado.relaciones.rival).toBeGreaterThan(humilde.estado.relaciones.rival);
    expect(humilde.estado.portadas[0]?.veredicto).toBe('elogio');
    expect(rebelde.estado.portadas[0]?.veredicto).toBe('critica');
    expect(humilde.titular.length).toBeGreaterThan(5);
  });

  it('firma patrocinios con exigencias y los paga al cumplirse', () => {
    const e = crearEstadoInmersion('ALEX');
    const id = CATALOGO_PATROCINIOS[0]!.id;
    const firma = firmarPatrocinio(e, id);
    expect(firma.ok).toBe(true);
    expect(firma.estado.patrocinios[0]?.activo).toBe(true);
    // Tres victorias seguidas cumplen la exigencia del patrocinador.
    let estado = firma.estado;
    for (let i = 0; i < 3; i += 1) {
      estado = generarPostPartido(estado, {
        won: true,
        rivalNombre: 'RIVAL',
        torneo: 'Challenger',
        marcador: '6-1 / 6-2',
        superficie: 'dura',
        esFinalTorneo: false,
      }).estado;
    }
    expect(estado.patrocinios[0]?.activo).toBe(false);
    // El patrocinador de torneos no firma con mala prensa.
    const malaPrensa = { ...e, relaciones: { ...e.relaciones, prensa: 5 } };
    expect(firmarPatrocinio(malaPrensa, CATALOGO_PATROCINIOS[2]!.id).ok).toBe(false);
  });

  it('el mundo vivo genera noticias y la semana paga sueldos y recupera cuerpo', () => {
    const e = crearEstadoInmersion('ALEX');
    const avance = avanzarSemanaInmersion(e, { descansar: true });
    expect(avance.estado.semana).toBe(e.semana + 1);
    expect(avance.noticias.length).toBeGreaterThanOrEqual(2);
    expect(avance.estado.noticias.length).toBe(avance.noticias.length);
    expect(avance.resumen.some((r) => r.includes('Sueldo'))).toBe(true);
    expect(avance.estado.cuerpo.fatiga).toBeLessThanOrEqual(e.cuerpo.fatiga);
    const tipos = new Set(avance.noticias.map((n) => n.tipo));
    expect(tipos.size).toBeGreaterThanOrEqual(1);
  });

  it('permite cambiar de equipación y retirarse para crear un sucesor con técnica heredada', () => {
    const e = crearEstadoInmersion('ALEX');
    const cambio = cambiarEquipacion(e, 2);
    expect(cambio.armario.equipada).toBe(2);

    expect(puedeRetirarse(e)).toBe(false);
    expect(iniciarLegado(e, 'NUEVO', 'meteoro_carmesi').ok).toBe(false);

    // Con 2 trofeos ya puede retirarse.
    const conTrofeos = {
      ...e,
      trofeos: [
        { id: 't1', titulo: 'T1', torneo: 'A', superficie: 'dura' as const, semana: 2 },
        { id: 't2', titulo: 'T2', torneo: 'B', superficie: 'tierra' as const, semana: 3 },
      ],
    };
    expect(puedeRetirarse(conTrofeos)).toBe(true);
    expect(iniciarLegado(conTrofeos, '', 'meteoro_carmesi').ok).toBe(false);
    const legado = iniciarLegado(conTrofeos, 'lucia', 'serpiente_esmeralda');
    expect(legado.ok).toBe(true);
    expect(legado.estado.legado?.sucesorNombre).toBe('LUCIA');
    expect(legado.estado.legado?.tecnicaHeredada).toBe('serpiente_esmeralda');
    expect(legado.estado.legado?.palmares).toBe(2);
  });

  it('persiste el estado de inmersión con validación Zod', () => {
    const storage = new MemoriaStorage();
    const e = crearEstadoInmersion('PERSISTENTE');
    const post = generarPostPartido(e, {
      won: true,
      rivalNombre: 'RIVAL',
      torneo: 'Torneo',
      marcador: '6-0 / 6-0',
      superficie: 'hierba',
      esFinalTorneo: true,
    });
    expect(guardarInmersion(post.estado, storage)).toBe(true);
    const cargado = cargarInmersion(storage);
    expect(cargado?.nombre).toBe('PERSISTENTE');
    expect(cargado?.trofeos).toHaveLength(1);
    expect(cargado?.portadas[0]?.titular).toBe(post.portada.titular);
    storage.setItem('arcade_tennis_inmersion_v1', '{malformado');
    expect(cargarInmersion(storage)).toBeNull();
  });
});
