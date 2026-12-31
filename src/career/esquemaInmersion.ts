import { z } from 'zod';
import type { EstadoInmersion } from './inmersion';

export const CLAVE_GUARDADO_INMERSION = 'arcade_tennis_inmersion_v1';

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

const SuperficieSchema = z.enum(['dura', 'tierra', 'hierba']);

const EstadoInmersionSchema = z.object({
  version: z.literal(1),
  nombre: z.string().min(1),
  semana: z.number().int().min(1),
  relaciones: z.object({
    entrenador: z.number(),
    familia: z.number(),
    mejorAmigo: z.number(),
    rival: z.number(),
    prensa: z.number(),
  }),
  dinero: z.number(),
  billetes: z.number(),
  hotelNivel: z.number().int().min(0).max(3),
  patrocinios: z.array(
    z.object({
      id: z.string(),
      nombre: z.string(),
      lema: z.string(),
      exigencia: z.string(),
      tipoExigencia: z.enum(['victorias', 'torneo', 'confianza']),
      objetivo: z.number(),
      pagoSemanal: z.number(),
      progreso: z.number(),
      activo: z.boolean(),
      incumplido: z.boolean(),
    }),
  ),
  cuerpo: z.object({
    fatiga: z.number(),
    molestias: z.number(),
    confianza: z.number(),
    nervios: z.number(),
  }),
  mensajes: z.array(
    z.object({
      id: z.string(),
      de: z.enum(['entrenador', 'familia', 'amigo', 'rival', 'prensa', 'patrocinador', 'club']),
      texto: z.string(),
      leido: z.boolean(),
      semana: z.number(),
    }),
  ),
  trofeos: z.array(
    z.object({
      id: z.string(),
      titulo: z.string(),
      torneo: z.string(),
      superficie: SuperficieSchema,
      semana: z.number(),
    }),
  ),
  armario: z.object({
    equipaciones: z.array(z.object({ nombre: z.string(), color: z.string(), detalle: z.string() })),
    equipada: z.number(),
  }),
  noticias: z.array(
    z.object({
      semana: z.number(),
      titular: z.string(),
      tipo: z.enum(['ascenso', 'caida', 'lesion', 'retiro', 'promesa']),
    }),
  ),
  portadas: z.array(
    z.object({
      semana: z.number(),
      titular: z.string(),
      sumario: z.string(),
      veredicto: z.enum(['elogio', 'critica', 'neutral']),
    }),
  ),
  legado: z
    .object({
      retirado: z.boolean(),
      sucesorNombre: z.string(),
      tecnicaHeredada: TecnicaSchema,
      palmares: z.number(),
      semanaRetiro: z.number(),
    })
    .nullable(),
});

export function guardarInmersion(estado: EstadoInmersion, storage?: Storage | null): boolean {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return false;
  try {
    const validado = EstadoInmersionSchema.safeParse(estado);
    if (!validado.success) return false;
    store.setItem(CLAVE_GUARDADO_INMERSION, JSON.stringify(validado.data));
    return true;
  } catch {
    return false;
  }
}

export function cargarInmersion(storage?: Storage | null): EstadoInmersion | null {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return null;
  try {
    const bruto = store.getItem(CLAVE_GUARDADO_INMERSION);
    if (!bruto) return null;
    const parseado: unknown = JSON.parse(bruto);
    const validado = EstadoInmersionSchema.safeParse(parseado);
    if (!validado.success) return null;
    return validado.data as EstadoInmersion;
  } catch {
    return null;
  }
}

export function borrarInmersion(storage?: Storage | null): void {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return;
  try {
    store.removeItem(CLAVE_GUARDADO_INMERSION);
  } catch {
    // Sin almacenamiento.
  }
}
