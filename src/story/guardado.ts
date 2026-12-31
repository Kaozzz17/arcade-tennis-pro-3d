import { z } from 'zod';
import type { EstadoHistoria } from './historia';

export const CLAVE_GUARDADO_HISTORIA = 'arcade_tennis_historia_v1';

const TecnicaSchema = z.enum([
  'meteoro_carmesi',
  'serpiente_esmeralda',
  'huracan_fantasma',
  'muralla_hielo',
  'paso_relampago',
  'red_espejo',
  'trueno_vertical',
  'luna_falsa',
]);

const RelacionesSchema = z.object({
  bruna: z.number(),
  mateo: z.number(),
  nora: z.number(),
  kaito: z.number(),
  prensa: z.number(),
  familia: z.number(),
});

export const EstadoHistoriaSchema = z.object({
  version: z.literal(1),
  nombreJugador: z.string().min(1).max(24),
  capitulo: z.number().int().min(1).max(5),
  escenaId: z.string().min(1),
  flags: z.record(z.string(), z.boolean()),
  relaciones: RelacionesSchema,
  equipo: z.array(z.enum(['bruna', 'mateo', 'nora', 'kaito'])),
  tecnicas: z.array(TecnicaSchema),
  misionesCompletadas: z.array(z.string()),
  finalesVistos: z.array(z.string()),
  dinero: z.number(),
});

export function guardarHistoria(estado: EstadoHistoria, storage?: Storage | null): boolean {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return false;
  try {
    const validado = EstadoHistoriaSchema.safeParse(estado);
    if (!validado.success) return false;
    store.setItem(CLAVE_GUARDADO_HISTORIA, JSON.stringify(validado.data));
    return true;
  } catch {
    return false;
  }
}

export function cargarHistoria(storage?: Storage | null): EstadoHistoria | null {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return null;
  try {
    const bruto = store.getItem(CLAVE_GUARDADO_HISTORIA);
    if (!bruto) return null;
    const parseado: unknown = JSON.parse(bruto);
    const validado = EstadoHistoriaSchema.safeParse(parseado);
    if (!validado.success) return null;
    return validado.data as EstadoHistoria;
  } catch {
    return null;
  }
}

export function borrarHistoria(storage?: Storage | null): void {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return;
  try {
    store.removeItem(CLAVE_GUARDADO_HISTORIA);
  } catch {
    // Sin almacenamiento disponible.
  }
}
