import { describe, expect, it } from 'vitest';
import {
  CAPITULOS,
  ESCENAS_POR_ID,
  MISIONES_SECUNDARIAS,
  aplicarDecision,
  avanzarEscena,
  completarMisionSecundaria,
  crearEstadoHistoria,
  exportarACarrera,
  obtenerEscena,
  resolverDerrota,
  resolverFinal,
  type EstadoHistoria,
} from '../src/story/historia';
import {
  EstadoHistoriaSchema,
  borrarHistoria,
  cargarHistoria,
  guardarHistoria,
} from '../src/story/guardado';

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

/** Recorre la historia aplicando siempre la primera opción de cada decisión. */
function recorrerHistoria(estadoInicial: EstadoHistoria, opcion = 0): EstadoHistoria {
  let estado = estadoInicial;
  let pasos = 0;
  while (!estado.flags.historia_completa && pasos < 120) {
    const escena = obtenerEscena(estado);
    if (escena.decision && !estado.flags[`dec_${escena.decision.id}`]) {
      const res = aplicarDecision(estado, escena.decision, opcion);
      estado = res.estado;
      estado.flags[`dec_${escena.decision.id}`] = true;
    }
    estado = avanzarEscena(estado).estado;
    pasos += 1;
  }
  return estado;
}

describe('Modo Historia: El Último Set', () => {
  it('tiene 5 capítulos enlazados y todas las escenas referenciadas existen', () => {
    expect(CAPITULOS).toHaveLength(5);
    for (const cap of CAPITULOS) {
      expect(ESCENAS_POR_ID[cap.inicio]).toBeDefined();
    }
    for (const escena of Object.values(ESCENAS_POR_ID)) {
      if (escena.siguiente !== 'FIN_CAPITULO' && escena.siguiente !== 'FINAL') {
        expect(ESCENAS_POR_ID[escena.siguiente], `${escena.id} -> ${escena.siguiente}`).toBeDefined();
      }
      if (escena.escenaDerrota) {
        expect(ESCENAS_POR_ID[escena.escenaDerrota]).toBeDefined();
      }
    }
    expect(MISIONES_SECUNDARIAS.length).toBeGreaterThanOrEqual(5);
  });

  it('el Capítulo 1 enseña el peloteo, las técnicas y recluta al equipo inicial', () => {
    let estado = crearEstadoHistoria('ALEX VEGA');
    expect(estado.capitulo).toBe(1);
    expect(obtenerEscena(estado).id).toBe('c1_intro');
    const decision = obtenerEscena(estado).decision;
    expect(decision).toBeDefined();
    if (decision) {
      const res = aplicarDecision(estado, decision, 1);
      estado = res.estado;
      expect(estado.flags.motivo_barrio).toBe(true);
      expect(estado.relaciones.familia).toBeGreaterThan(60);
    }
    estado = avanzarEscena(estado).estado;
    expect(obtenerEscena(estado).id).toBe('c1_entreno');
    expect(obtenerEscena(estado).partido?.rivalNombre).toBe('MÁQUINA DE BRUNA');

    // Derrota: se puede reintentar sin perder el progreso.
    const trasDerrota = resolverDerrota(estado);
    expect(obtenerEscena(trasDerrota).id).toBe('c1_derrota');
    expect(obtenerEscena(trasDerrota).partido).toBeDefined();

    // Victoria de la prueba: aprende Meteoro Carmesí y conoce a Mateo.
    estado = avanzarEscena(estado).estado;
    expect(obtenerEscena(estado).id).toBe('c1_tecnica');
    estado = avanzarEscena(estado).estado;
    expect(estado.tecnicas).toContain('meteoro_carmesi');
    expect(obtenerEscena(estado).id).toBe('c1_mateo');
    // Misión secundaria del capítulo 1: Muralla de Hielo.
    estado = completarMisionSecundaria(estado, 'm1_raqueta');
    expect(estado.tecnicas).toContain('muralla_hielo');

    // Recorrido completo del capítulo 1.
    while (estado.capitulo === 1 && !estado.flags.cap1_completo) {
      const escena = obtenerEscena(estado);
      if (escena.decision && !estado.flags[`dec_${escena.decision.id}`]) {
        estado = aplicarDecision(estado, escena.decision, 0).estado;
        estado.flags[`dec_${escena.decision.id}`] = true;
      }
      estado = avanzarEscena(estado).estado;
    }
    expect(estado.flags.cap1_completo).toBe(true);
    expect(estado.capitulo).toBe(2);
    expect(estado.equipo).toEqual(expect.arrayContaining(['mateo', 'nora']));
    expect(estado.tecnicas).toContain('meteoro_carmesi');
    expect(estado.flags.cap1_completo).toBe(true);
    expect(obtenerEscena(estado).id).toBe('c2_intro');
  });

  it('los jefes de los capítulos 2 a 5 tienen técnicas propias', () => {
    const jefes = Object.values(ESCENAS_POR_ID).filter((e) => e.partido && e.partido.rivalTecnicas.length > 0);
    expect(jefes.length).toBeGreaterThanOrEqual(5);
    const cap3 = Object.values(ESCENAS_POR_ID).find((e) => e.id === 'c3_vulkan');
    expect(cap3?.partido?.rivalTecnicas).toContain('huracan_fantasma');
    const cap5 = Object.values(ESCENAS_POR_ID).find((e) => e.id === 'c5_final');
    expect(cap5?.partido?.rivalNombre).toBe('LA LEYENDA');
    expect(cap5?.partido?.rivalTecnicas.length).toBeGreaterThanOrEqual(4);
  });

  it('se puede completar la historia y resolver finales alternativos', () => {
    const finalClub = recorrerHistoria(crearEstadoHistoria('ALEX VEGA'), 1);
    // La opción 1 del epílogo es "quedarse a dirigir el club".
    expect(finalClub.flags.historia_completa).toBe(true);
    expect(finalClub.finalesVistos.length).toBeGreaterThan(0);
    expect(finalClub.capitulo).toBe(5);
    expect(finalClub.equipo).toEqual(expect.arrayContaining(['mateo', 'nora', 'kaito']));
    expect(finalClub.tecnicas.length).toBeGreaterThanOrEqual(4);

    const base = crearEstadoHistoria('TEST');
    expect(resolverFinal({ ...base, flags: { final_gira: true } })).toBe('campeon_leyenda');
    expect(resolverFinal({ ...base, flags: { final_club: true } })).toBe('corazon_del_club');
    expect(resolverFinal({ ...base, flags: { final_compartido: true } })).toBe('nuevo_comienzo');
    expect(resolverFinal({ ...base, flags: { promesa_club: true }, relaciones: { ...base.relaciones, bruna: 90, mateo: 90, nora: 90, kaito: 60 } })).toBe('corazon_del_club');
  });

  it('exporta el personaje al modo carrera con sus técnicas', () => {
    const estado = recorrerHistoria(crearEstadoHistoria('MARIA SOL'), 0);
    const exp = exportarACarrera(estado);
    expect(exp.playerName).toBe('MARIA SOL');
    expect(exp.tecnicas.length).toBeGreaterThanOrEqual(3);
    expect(exp.tecnicas).toContain(exp.tecnicaHeredada);
  });

  it('guarda y carga la historia con validación Zod', () => {
    const storage = new MemoriaStorage();
    const estado = recorrerHistoria(crearEstadoHistoria('GUARDADO'), 0);
    expect(guardarHistoria(estado, storage)).toBe(true);
    const cargado = cargarHistoria(storage);
    expect(cargado).not.toBeNull();
    expect(cargado?.nombreJugador).toBe('GUARDADO');
    expect(cargado?.flags.historia_completa).toBe(true);
    storage.setItem('arcade_tennis_historia_v1', '{"version":99}');
    expect(cargarHistoria(storage)).toBeNull();
    expect(EstadoHistoriaSchema.safeParse({}).success).toBe(false);
    borrarHistoria(storage);
    expect(cargarHistoria(storage)).toBeNull();
  });
});
