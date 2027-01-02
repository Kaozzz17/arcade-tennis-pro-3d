/**
 * Modo Carrera Retro Slam: lógica pura (sin DOM) de una carrera adictiva y rápida.
 * Mantiene intactos los esquemas Zod de la carrera clásica (schemas.ts / migrateSave);
 * este estado se guarda aparte con su propia versión y saneado tolerante.
 */
import { DIFICULTADES, QUICK_MATCH_PRESETS, STAT_LABELS } from '../core/constants';
import type {
  AIStyle,
  DifficultyId,
  MatchFormatId,
  PlayerStats,
  StatKey,
  SurfaceId,
} from '../types/game';

export const CLAVE_CARRERA_RETRO = 'arcade_tennis_carrera_retro_v1';

export type CategoriaTorneo = '250' | '500' | 'Grand Slam';
export type TipoEquipo = 'raqueta' | 'zapatillas' | 'ropa';
export type TipoEntrenamiento = 'dianas' | 'voleas' | 'saques' | 'slices';
export type CalidadEntrevista = 'amarillo' | 'verde' | 'blanco' | 'rojo';

export interface AspectoJugador {
  shirt: string;
  shorts: string;
  pelo: string;
  piel: string;
}

export interface EquipoItem {
  id: string;
  nombre: string;
  tipo: TipoEquipo;
  precio: number;
  bonus: Partial<PlayerStats>;
  bonoSeguidores: number;
  desgasteMax: number;
  descripcion: string;
}

export interface TorneoRetro {
  id: string;
  nombre: string;
  ciudad: string;
  categoria: CategoriaTorneo;
  superficie: SurfaceId;
  semana: number;
  cuota: number;
  premio: number;
  puntos: number;
  rivales: number;
  energiaViaje: number;
  rondas: number;
}

export interface TorneoActivo {
  torneoId: string;
  nombre: string;
  categoria: CategoriaTorneo;
  superficie: SurfaceId;
  ronda: number;
  totalRondas: number;
  rivales: number;
  energiaViaje: number;
  premio: number;
  puntos: number;
}

export interface MisionCoach {
  id: string;
  texto: string;
  tipo: 'topspin' | 'lob' | 'match_point_saved';
  objetivo: number;
  progreso: number;
  completada: boolean;
}

export interface EntrenadorRetro {
  id: string;
  nombre: string;
  lema: string;
  misiones: MisionCoach[];
}

export interface PatrocinioDef {
  id: string;
  marca: string;
  pagoInicial: number;
  bonoVictoria: number;
  duracionEventos: number;
  requisitoRondas: number;
  requisitoSeguidores: number;
  descripcion: string;
}

export interface PatrocinioEstado {
  firmado: boolean;
  restantes: number;
}

export interface DilemaRetro {
  id: string;
  titulo: string;
  texto: string;
  opciones: Array<{
    texto: string;
    efectos: {
      energia?: number;
      felicidad?: number;
      monedas?: number;
      seguidores?: number;
      xp?: number;
      bebidas?: number;
    };
  }>;
}

export interface HistorialTemporada {
  temporada: number;
  edad: number;
  titulos: number;
  finales: number;
  torneosJugados: number;
  victorias: number;
  derrotas: number;
  puntos: number;
  titulosPorSuperficie: Record<SurfaceId, number>;
}

export interface TotalesCarrera {
  temporadasJugadas: number;
  torneosJugados: number;
  torneosGanados: number;
  finales: number;
  victorias: number;
  derrotas: number;
  rondasGanadas: number;
  titulosPorSuperficie: Record<SurfaceId, number>;
  dineroGanado: number;
  seguidoresMax: number;
}

export interface EstadoCarreraRetro {
  version: 1;
  nombre: string;
  pais: string;
  estilo: AIStyle;
  superficieFav: SurfaceId;
  aspecto: AspectoJugador;
  edad: number;
  temporada: number;
  semana: number;
  monedas: number;
  energia: number;
  felicidad: number;
  seguidores: number;
  rankingPuntos: number;
  stats: PlayerStats;
  xp: number;
  nivel: number;
  bebidas: number;
  equipo: Record<TipoEquipo, string>;
  equipoPropio: string[];
  /** Partidos restantes de cada artículo antes de romperse (0 = sin bonus). */
  desgasteEquipo: Record<string, number>;
  estiloVida: number;
  redes: { posts: number; seguidoresGanados: number };
  patrocinios: Record<string, PatrocinioEstado>;
  patrocinadorActivo: string | null;
  coach: EntrenadorRetro;
  torneoActivo: TorneoActivo | null;
  historialTemporadas: HistorialTemporada[];
  totales: TotalesCarrera;
  temporadaActual: {
    titulos: number;
    finales: number;
    torneosJugados: number;
    victorias: number;
    derrotas: number;
    puntos: number;
    titulosPorSuperficie: Record<SurfaceId, number>;
  };
  entrevistaPendiente: boolean;
  dilemaPendiente: DilemaRetro | null;
}

export interface ResultadoPartidoRetro {
  gano: boolean;
  marcador: string;
  topSpins: number;
  lobs: number;
  matchPointsSaved: number;
}

export interface ResultadoRegistroPartido {
  estado: EstadoCarreraRetro;
  mensajes: string[];
  premio: number;
  campeon: boolean;
  eliminado: boolean;
  entrevistaDisponible: boolean;
  siguienteRival: string | null;
  rondaTexto: string;
}

export const CATALOGO_EQUIPO: readonly EquipoItem[] = [
  {
    id: 'raqueta_club',
    nombre: 'Raqueta Club',
    tipo: 'raqueta',
    precio: 0,
    bonus: {},
    bonoSeguidores: 0,
    desgasteMax: 16,
    descripcion: 'Equilibrada de iniciación. Aguanta 16 partidos.',
  },
  {
    id: 'raqueta_control',
    nombre: 'Precision Tour',
    tipo: 'raqueta',
    precio: 450,
    bonus: { pre: 0.08, pot: 0.03 },
    bonoSeguidores: 60,
    desgasteMax: 20,
    descripcion: '+0.08 Efecto, +0.03 Potencia. 20 partidos.',
  },
  {
    id: 'raqueta_potencia',
    nombre: 'Aero Force GT',
    tipo: 'raqueta',
    precio: 650,
    bonus: { pot: 0.11, saq: 0.04 },
    bonoSeguidores: 110,
    desgasteMax: 22,
    descripcion: '+0.11 Potencia, +0.04 Concentración. 22 partidos.',
  },
  {
    id: 'zapatillas_grip',
    nombre: 'Grip Pro',
    tipo: 'zapatillas',
    precio: 320,
    bonus: { vel: 0.09, res: 0.02 },
    bonoSeguidores: 40,
    desgasteMax: 18,
    descripcion: '+0.09 Velocidad, +0.02 Físico. 18 partidos.',
  },
  {
    id: 'zapatillas_elite',
    nombre: 'Sprint Elite',
    tipo: 'zapatillas',
    precio: 620,
    bonus: { vel: 0.13, res: 0.04 },
    bonoSeguidores: 90,
    desgasteMax: 24,
    descripcion: '+0.13 Velocidad, +0.04 Físico. 24 partidos.',
  },
  {
    id: 'ropa_club',
    nombre: 'Equipación Club',
    tipo: 'ropa',
    precio: 0,
    bonus: {},
    bonoSeguidores: 0,
    desgasteMax: 18,
    descripcion: 'Ropa de entrenamiento. 18 partidos.',
  },
  {
    id: 'ropa_tour',
    nombre: 'Equipación Tour',
    tipo: 'ropa',
    precio: 280,
    bonus: { saq: 0.05, res: 0.04 },
    bonoSeguidores: 80,
    desgasteMax: 20,
    descripcion: '+0.05 Concentración, +0.04 Físico. 20 partidos.',
  },
  {
    id: 'ropa_aurora',
    nombre: 'Equipación Aurora',
    tipo: 'ropa',
    precio: 540,
    bonus: { saq: 0.08, res: 0.06, vel: 0.03 },
    bonoSeguidores: 170,
    desgasteMax: 26,
    descripcion: '+0.08 Concentración, +0.06 Físico, +0.03 Velocidad. 26 partidos.',
  },
];

export const PATROCINIOS: readonly PatrocinioDef[] = [
  {
    id: 'pulso',
    marca: 'Pulso Energía',
    pagoInicial: 300,
    bonoVictoria: 140,
    duracionEventos: 4,
    requisitoRondas: 0,
    requisitoSeguidores: 0,
    descripcion: 'Bebida oficial del circuito. Pago inicial y bono por evento ganado.',
  },
  {
    id: 'kestrel',
    marca: 'Raquetas Kestrel',
    pagoInicial: 700,
    bonoVictoria: 240,
    duracionEventos: 5,
    requisitoRondas: 3,
    requisitoSeguidores: 400,
    descripcion: 'Marca de raquetas premium. Requiere 3 rondas ganadas y 400 seguidores.',
  },
  {
    id: 'aero',
    marca: 'Aero Líneas',
    pagoInicial: 1400,
    bonoVictoria: 420,
    duracionEventos: 6,
    requisitoRondas: 8,
    requisitoSeguidores: 2000,
    descripcion: 'Aerolínea del Circuito Aurora. Requiere 8 rondas ganadas y 2000 seguidores.',
  },
  {
    id: 'banco',
    marca: 'Banco Aurora',
    pagoInicial: 2600,
    bonoVictoria: 700,
    duracionEventos: 8,
    requisitoRondas: 14,
    requisitoSeguidores: 7000,
    descripcion: 'Patrocinador principal del tour. Requiere 14 rondas ganadas y 7000 seguidores.',
  },
];

export const ESTILOS_VIDA: readonly { nivel: number; nombre: string; coste: number; multiplicador: number; descripcion: string }[] = [
  { nivel: 0, nombre: 'Piso de estudiante', coste: 0, multiplicador: 1, descripcion: 'Sin multiplicador de seguidores.' },
  { nivel: 1, nombre: 'Apartamento moderno', coste: 600, multiplicador: 1.5, descripcion: 'x1.5 seguidores ganados.' },
  { nivel: 2, nombre: 'Ático con gimnasio', coste: 1500, multiplicador: 2, descripcion: 'x2 seguidores ganados.' },
  { nivel: 3, nombre: 'Villa del Circuito', coste: 3500, multiplicador: 3, descripcion: 'x3 seguidores ganados.' },
];

export const DILEMAS_RETRO: readonly DilemaRetro[] = [
  {
    id: 'fiesta',
    titulo: 'Fiesta tras el torneo',
    texto: 'Tus amigos te llaman para celebrar hasta tarde. Mañana entrenas a primera hora.',
    opciones: [
      { texto: 'Ir a la fiesta', efectos: { felicidad: 12, energia: -15, seguidores: 120 } },
      { texto: 'Descansar en casa', efectos: { energia: 10, felicidad: -3 } },
    ],
  },
  {
    id: 'prensa',
    titulo: 'Declaraciones picantes',
    texto: 'Un periodista te pregunta si tu próximo rival está sobrevalorado.',
    opciones: [
      { texto: 'Responder con seguridad', efectos: { seguidores: 180, felicidad: -2, xp: 10 } },
      { texto: 'Quedar bien con todos', efectos: { felicidad: 4, monedas: 60 } },
    ],
  },
  {
    id: 'patro',
    titulo: 'Sesión de fotos extra',
    texto: 'Tu patrocinador quiere una sesión de fotos justo antes de la siguiente ronda.',
    opciones: [
      { texto: 'Aceptar el extra', efectos: { monedas: 180, energia: -10, seguidores: 80 } },
      { texto: 'Rechazar y entrenar', efectos: { xp: 25, energia: -5 } },
    ],
  },
  {
    id: 'nino',
    titulo: 'Un aficionado en el club',
    texto: 'Un niño del barrio te pide una clase rápida antes de tu partido.',
    opciones: [
      { texto: 'Dar la clase', efectos: { felicidad: 10, seguidores: 90, energia: -8 } },
      { texto: 'Firmar una pelota y seguir', efectos: { seguidores: 30 } },
    ],
  },
];

const NOMBRES_RIVALES = [
  'Dante Falcón',
  'Milo Cárdenas',
  'Ivo Kestrel',
  'Soren Halcones',
  'Kaito Aranda',
  'Bastián Lobo',
  'Nico Vento',
  'León Arcano',
  'Teo Marea',
  'Ruy Cometa',
  'Ariel Zafiro',
  'Marco Ímpetu',
];

const FECHAS_EVENTOS: readonly Omit<TorneoRetro, 'semana'>[] = [
  { id: 'barrio', nombre: 'Abierto de Barrio', ciudad: 'Valdeluz', categoria: '250', superficie: 'dura', cuota: 40, premio: 480, puntos: 250, rivales: 32, energiaViaje: 5, rondas: 3 },
  { id: 'costa', nombre: 'Challenger de la Costa', ciudad: 'Puerto Faro', categoria: '250', superficie: 'tierra', cuota: 60, premio: 720, puntos: 250, rivales: 32, energiaViaje: 10, rondas: 3 },
  { id: 'puerto', nombre: 'Masters del Puerto', ciudad: 'Puerto Faro', categoria: '500', superficie: 'dura', cuota: 120, premio: 1400, puntos: 500, rivales: 48, energiaViaje: 14, rondas: 4 },
  { id: 'jardines', nombre: 'Torneo de los Jardines', ciudad: 'Verdevalle', categoria: '500', superficie: 'hierba', cuota: 140, premio: 1600, puntos: 500, rivales: 64, energiaViaje: 18, rondas: 4 },
  { id: 'sol', nombre: 'Gran Slam del Sol', ciudad: 'Costa Ámbar', categoria: 'Grand Slam', superficie: 'tierra', cuota: 240, premio: 3200, puntos: 1000, rivales: 128, energiaViaje: 26, rondas: 5 },
  { id: 'luces', nombre: 'Gran Slam de las Luces', ciudad: 'Neópolis', categoria: 'Grand Slam', superficie: 'dura', cuota: 240, premio: 3500, puntos: 1000, rivales: 128, energiaViaje: 30, rondas: 5 },
  { id: 'medianoche', nombre: 'Abierto de Medianoche', ciudad: 'Neópolis', categoria: '500', superficie: 'dura', cuota: 160, premio: 1800, puntos: 500, rivales: 64, energiaViaje: 20, rondas: 4 },
  { id: 'prados', nombre: 'Gran Slam de los Prados', ciudad: 'Verdevalle', categoria: 'Grand Slam', superficie: 'hierba', cuota: 260, premio: 3600, puntos: 1000, rivales: 128, energiaViaje: 34, rondas: 5 },
  { id: 'invierno', nombre: 'Masters de Invierno', ciudad: 'Cumbre Nevada', categoria: '500', superficie: 'dura', cuota: 180, premio: 2000, puntos: 500, rivales: 64, energiaViaje: 26, rondas: 4 },
  { id: 'arcilla', nombre: 'Gran Slam de Arcilla', ciudad: 'Tierra Roja', categoria: 'Grand Slam', superficie: 'tierra', cuota: 280, premio: 3800, puntos: 1000, rivales: 128, energiaViaje: 36, rondas: 5 },
  { id: 'finales', nombre: 'Finales del Circuito', ciudad: 'Aurora Central', categoria: '500', superficie: 'dura', cuota: 200, premio: 2400, puntos: 750, rivales: 16, energiaViaje: 22, rondas: 4 },
];

const SEMANAS_EVENTOS = [1, 4, 8, 11, 15, 19, 23, 27, 31, 35, 38];

export function calendarioRetro(temporada = 1): TorneoRetro[] {
  const desplazamiento = Math.max(0, temporada - 1) % FECHAS_EVENTOS.length;
  return FECHAS_EVENTOS.map((base, i) => {
    const giro = FECHAS_EVENTOS[(i + desplazamiento) % FECHAS_EVENTOS.length] ?? base;
    return { ...giro, semana: SEMANAS_EVENTOS[i] ?? 38 };
  }).sort((a, b) => a.semana - b.semana);
}

export function eventosDisponibles(estado: EstadoCarreraRetro): TorneoRetro[] {
  return calendarioRetro(estado.temporada).filter((e) => e.semana >= estado.semana);
}

function statsBase(): PlayerStats {
  return { pot: 0.58, pre: 0.58, saq: 0.58, vel: 0.6, res: 0.6 };
}

function totalesVacios(): TotalesCarrera {
  return {
    temporadasJugadas: 0,
    torneosJugados: 0,
    torneosGanados: 0,
    finales: 0,
    victorias: 0,
    derrotas: 0,
    rondasGanadas: 0,
    titulosPorSuperficie: { dura: 0, tierra: 0, hierba: 0 },
    dineroGanado: 0,
    seguidoresMax: 0,
  };
}

function temporadaVacia(): EstadoCarreraRetro['temporadaActual'] {
  return {
    titulos: 0,
    finales: 0,
    torneosJugados: 0,
    victorias: 0,
    derrotas: 0,
    puntos: 0,
    titulosPorSuperficie: { dura: 0, tierra: 0, hierba: 0 },
  };
}

export function crearEntrenadorRetro(): EntrenadorRetro {
  return {
    id: 'marta',
    nombre: 'Marta Ríos',
    lema: '«El talento abre la puerta; la constancia te sienta a la mesa.»',
    misiones: [
      { id: 'topspins', texto: 'Golpea 5 topspins en partido', tipo: 'topspin', objetivo: 5, progreso: 0, completada: false },
      { id: 'lobs', texto: 'Coloca 3 globos en partido', tipo: 'lob', objetivo: 3, progreso: 0, completada: false },
      { id: 'salvar', texto: 'Salva 1 punto de partido', tipo: 'match_point_saved', objetivo: 1, progreso: 0, completada: false },
    ],
  };
}

export function crearCarreraRetro(datos: {
  nombre: string;
  pais: string;
  estilo: AIStyle;
  superficieFav: SurfaceId;
  aspecto: AspectoJugador;
}): EstadoCarreraRetro {
  const equipoInicial = CATALOGO_EQUIPO.filter((i) => i.precio === 0).map((i) => i.id);
  return {
    version: 1,
    nombre: datos.nombre.trim().slice(0, 20) || 'ALEX VEGA',
    pais: (datos.pais || 'ESP').toUpperCase().slice(0, 3),
    estilo: datos.estilo,
    superficieFav: datos.superficieFav,
    aspecto: { ...datos.aspecto },
    edad: 18,
    temporada: 1,
    semana: 1,
    monedas: 700,
    energia: 100,
    felicidad: 65,
    seguidores: 120,
    rankingPuntos: 0,
    stats: statsBase(),
    xp: 0,
    nivel: 1,
    bebidas: 1,
    equipo: { raqueta: 'raqueta_club', zapatillas: 'zapatillas_grip', ropa: 'ropa_club' },
    equipoPropio: equipoInicial,
    desgasteEquipo: Object.fromEntries(
      CATALOGO_EQUIPO.map((i) => [i.id, i.desgasteMax]),
    ),
    estiloVida: 0,
    redes: { posts: 0, seguidoresGanados: 0 },
    patrocinios: {},
    patrocinadorActivo: null,
    coach: crearEntrenadorRetro(),
    torneoActivo: null,
    historialTemporadas: [],
    totales: totalesVacios(),
    temporadaActual: temporadaVacia(),
    entrevistaPendiente: false,
    dilemaPendiente: null,
  };
}

function limitar(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function entero(v: unknown, defecto: number, min: number, max: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : Number(v);
  if (!Number.isFinite(n)) return defecto;
  return Math.round(limitar(n, min, max));
}

function esObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Saneado tolerante de partidas guardadas (mantiene compatibilidad de versiones). */
export function sanearCarreraRetro(bruto: unknown): EstadoCarreraRetro | null {
  if (!esObjeto(bruto) || bruto.version !== 1) return null;
  const base = crearCarreraRetro({
    nombre: typeof bruto.nombre === 'string' ? bruto.nombre : 'ALEX VEGA',
    pais: typeof bruto.pais === 'string' ? bruto.pais : 'ESP',
    estilo: (typeof bruto.estilo === 'string' ? bruto.estilo : 'equilibrado') as AIStyle,
    superficieFav: (typeof bruto.superficieFav === 'string' ? bruto.superficieFav : 'dura') as SurfaceId,
    aspecto: esObjeto(bruto.aspecto)
      ? {
          shirt: typeof bruto.aspecto.shirt === 'string' ? bruto.aspecto.shirt : '#22d3ee',
          shorts: typeof bruto.aspecto.shorts === 'string' ? bruto.aspecto.shorts : '#0f172a',
          pelo: typeof bruto.aspecto.pelo === 'string' ? bruto.aspecto.pelo : '#2c1d13',
          piel: typeof bruto.aspecto.piel === 'string' ? bruto.aspecto.piel : '#e0b48d',
        }
      : { shirt: '#22d3ee', shorts: '#0f172a', pelo: '#2c1d13', piel: '#e0b48d' },
  });
  const statsBruto = esObjeto(bruto.stats) ? bruto.stats : {};
  const stats: PlayerStats = {
    pot: limitar(typeof statsBruto.pot === 'number' ? statsBruto.pot : base.stats.pot, 0, 1.5),
    pre: limitar(typeof statsBruto.pre === 'number' ? statsBruto.pre : base.stats.pre, 0, 1.5),
    saq: limitar(typeof statsBruto.saq === 'number' ? statsBruto.saq : base.stats.saq, 0, 1.5),
    vel: limitar(typeof statsBruto.vel === 'number' ? statsBruto.vel : base.stats.vel, 0, 1.5),
    res: limitar(typeof statsBruto.res === 'number' ? statsBruto.res : base.stats.res, 0, 1.5),
  };
  const equipoPropio = Array.isArray(bruto.equipoPropio)
    ? bruto.equipoPropio.filter((id): id is string => typeof id === 'string' && CATALOGO_EQUIPO.some((i) => i.id === id))
    : base.equipoPropio;
  const equipoBruto = esObjeto(bruto.equipo) ? bruto.equipo : {};
  const equipo: Record<TipoEquipo, string> = {
    raqueta: base.equipo.raqueta,
    zapatillas: base.equipo.zapatillas,
    ropa: base.equipo.ropa,
  };
  for (const tipo of ['raqueta', 'zapatillas', 'ropa'] as const) {
    const id = equipoBruto[tipo];
    if (typeof id === 'string' && equipoPropio.includes(id)) equipo[tipo] = id;
  }
  const desgasteBruto = esObjeto(bruto.desgasteEquipo) ? bruto.desgasteEquipo : {};
  const desgasteEquipo: Record<string, number> = {};
  for (const item of CATALOGO_EQUIPO) {
    const valor = desgasteBruto[item.id];
    desgasteEquipo[item.id] =
      typeof valor === 'number' && Number.isFinite(valor)
        ? Math.round(limitar(valor, 0, item.desgasteMax))
        : item.desgasteMax;
  }
  const totalesBruto = esObjeto(bruto.totales) ? bruto.totales : {};
  const superficies = ['dura', 'tierra', 'hierba'] as const;
  const titulosPorSuperficie = (valor: unknown): Record<SurfaceId, number> => {
    const obj = esObjeto(valor) ? valor : {};
    return {
      dura: entero(obj.dura, 0, 0, 100000),
      tierra: entero(obj.tierra, 0, 0, 100000),
      hierba: entero(obj.hierba, 0, 0, 100000),
    };
  };
  const temporadaBruto = esObjeto(bruto.temporadaActual) ? bruto.temporadaActual : {};
  const torneoBruto = esObjeto(bruto.torneoActivo) ? bruto.torneoActivo : null;
  const torneoActivo: TorneoActivo | null =
    torneoBruto && typeof torneoBruto.torneoId === 'string'
      ? {
          torneoId: torneoBruto.torneoId,
          nombre: typeof torneoBruto.nombre === 'string' ? torneoBruto.nombre : 'Torneo',
          categoria: (torneoBruto.categoria === '500' || torneoBruto.categoria === 'Grand Slam' ? torneoBruto.categoria : '250') as CategoriaTorneo,
          superficie: superficies.includes(torneoBruto.superficie as SurfaceId) ? (torneoBruto.superficie as SurfaceId) : 'dura',
          ronda: entero(torneoBruto.ronda, 1, 1, 10),
          totalRondas: entero(torneoBruto.totalRondas, 3, 1, 10),
          rivales: entero(torneoBruto.rivales, 32, 2, 256),
          energiaViaje: entero(torneoBruto.energiaViaje, 5, 0, 100),
          premio: entero(torneoBruto.premio, 500, 0, 1000000),
          puntos: entero(torneoBruto.puntos, 250, 0, 100000),
        }
      : null;
  const historial = Array.isArray(bruto.historialTemporadas)
    ? bruto.historialTemporadas.filter(esObjeto).map((h): HistorialTemporada => ({
        temporada: entero(h.temporada, 1, 1, 1000),
        edad: entero(h.edad, 18, 14, 80),
        titulos: entero(h.titulos, 0, 0, 1000),
        finales: entero(h.finales, 0, 0, 1000),
        torneosJugados: entero(h.torneosJugados, 0, 0, 1000),
        victorias: entero(h.victorias, 0, 0, 100000),
        derrotas: entero(h.derrotas, 0, 0, 100000),
        puntos: entero(h.puntos, 0, 0, 1000000),
        titulosPorSuperficie: titulosPorSuperficie(h.titulosPorSuperficie),
      }))
    : [];
  const patrociniosBruto = esObjeto(bruto.patrocinios) ? bruto.patrocinios : {};
  const patrocinios: Record<string, PatrocinioEstado> = {};
  for (const p of PATROCINIOS) {
    const e = patrociniosBruto[p.id];
    if (esObjeto(e)) {
      patrocinios[p.id] = { firmado: Boolean(e.firmado), restantes: entero(e.restantes, 0, 0, 100) };
    }
  }
  const coachBruto = esObjeto(bruto.coach) ? bruto.coach : null;
  const coachBase = crearEntrenadorRetro();
  const dilemaBruto = esObjeto(bruto.dilemaPendiente) ? bruto.dilemaPendiente : null;
  const dilemaId = dilemaBruto && typeof dilemaBruto.id === 'string' ? dilemaBruto.id : null;
  const misiones = coachBruto && Array.isArray(coachBruto.misiones)
    ? coachBase.misiones.map((m) => {
        const g = coachBruto.misiones && Array.isArray(coachBruto.misiones)
          ? (coachBruto.misiones as unknown[]).find((x): x is Record<string, unknown> => esObjeto(x) && x.id === m.id)
          : undefined;
        if (!g) return m;
        const progreso = entero(g.progreso, 0, 0, m.objetivo);
        return { ...m, progreso, completada: progreso >= m.objetivo };
      })
    : coachBase.misiones;
  return {
    ...base,
    nombre: base.nombre,
    pais: base.pais,
    estilo: base.estilo,
    superficieFav: base.superficieFav,
    aspecto: base.aspecto,
    edad: entero(bruto.edad, 18, 14, 80),
    temporada: entero(bruto.temporada, 1, 1, 1000),
    semana: entero(bruto.semana, 1, 1, 40),
    monedas: entero(bruto.monedas, 700, 0, 100000000),
    energia: entero(bruto.energia, 100, 0, 100),
    felicidad: entero(bruto.felicidad, 65, 0, 100),
    seguidores: entero(bruto.seguidores, 120, 0, 100000000),
    rankingPuntos: entero(bruto.rankingPuntos, 0, 0, 10000000),
    stats,
    xp: entero(bruto.xp, 0, 0, 10000000),
    nivel: entero(bruto.nivel, 1, 1, 1000),
    bebidas: entero(bruto.bebidas, 1, 0, 999),
    equipo,
    equipoPropio,
    desgasteEquipo,
    estiloVida: entero(bruto.estiloVida, 0, 0, 3),
    redes: esObjeto(bruto.redes)
      ? {
          posts: entero(bruto.redes.posts, 0, 0, 100000),
          seguidoresGanados: entero(bruto.redes.seguidoresGanados, 0, 0, 100000000),
        }
      : { posts: 0, seguidoresGanados: 0 },
    patrocinios,
    patrocinadorActivo: typeof bruto.patrocinadorActivo === 'string' && PATROCINIOS.some((p) => p.id === bruto.patrocinadorActivo)
      ? bruto.patrocinadorActivo
      : null,
    coach: {
      ...coachBase,
      nombre: typeof coachBruto?.nombre === 'string' ? coachBruto.nombre : coachBase.nombre,
      misiones,
    },
    torneoActivo,
    historialTemporadas: historial,
    totales: {
      temporadasJugadas: entero(totalesBruto.temporadasJugadas, 0, 0, 1000),
      torneosJugados: entero(totalesBruto.torneosJugados, 0, 0, 100000),
      torneosGanados: entero(totalesBruto.torneosGanados, 0, 0, 100000),
      finales: entero(totalesBruto.finales, 0, 0, 100000),
      victorias: entero(totalesBruto.victorias, 0, 0, 1000000),
      derrotas: entero(totalesBruto.derrotas, 0, 0, 1000000),
      rondasGanadas: entero(totalesBruto.rondasGanadas, 0, 0, 1000000),
      titulosPorSuperficie: titulosPorSuperficie(totalesBruto.titulosPorSuperficie),
      dineroGanado: entero(totalesBruto.dineroGanado, 0, 0, 100000000),
      seguidoresMax: entero(totalesBruto.seguidoresMax, 120, 0, 100000000),
    },
    temporadaActual: {
      titulos: entero(temporadaBruto.titulos, 0, 0, 1000),
      finales: entero(temporadaBruto.finales, 0, 0, 1000),
      torneosJugados: entero(temporadaBruto.torneosJugados, 0, 0, 1000),
      victorias: entero(temporadaBruto.victorias, 0, 0, 100000),
      derrotas: entero(temporadaBruto.derrotas, 0, 0, 100000),
      puntos: entero(temporadaBruto.puntos, 0, 0, 1000000),
      titulosPorSuperficie: titulosPorSuperficie(temporadaBruto.titulosPorSuperficie),
    },
    entrevistaPendiente: Boolean(bruto.entrevistaPendiente),
    dilemaPendiente: dilemaId ? (DILEMAS_RETRO.find((d) => d.id === dilemaId) ?? null) : null,
  };
}

export function guardarCarreraRetro(estado: EstadoCarreraRetro, storage?: Storage | null): void {
  try {
    const s = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    s?.setItem(CLAVE_CARRERA_RETRO, JSON.stringify(estado));
  } catch {
    // almacenamiento no disponible
  }
}

export function cargarCarreraRetro(storage?: Storage | null): EstadoCarreraRetro | null {
  try {
    const s = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    const raw = s?.getItem(CLAVE_CARRERA_RETRO);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return sanearCarreraRetro(parsed);
  } catch {
    return null;
  }
}

/* ==================== CONSULTAS DERIVADAS ==================== */

export function itemEquipo(id: string): EquipoItem | null {
  return CATALOGO_EQUIPO.find((i) => i.id === id) ?? null;
}

export function desgasteItem(estado: EstadoCarreraRetro, tipo: TipoEquipo): { actual: number; max: number } {
  const item = itemEquipo(estado.equipo[tipo]);
  if (!item) return { actual: 0, max: 0 };
  const actual = estado.desgasteEquipo[item.id];
  return {
    actual: typeof actual === 'number' ? limitar(actual, 0, item.desgasteMax) : item.desgasteMax,
    max: item.desgasteMax,
  };
}

function mapaDesgaste(estado: EstadoCarreraRetro): Record<string, number> {
  for (const id of estado.equipoPropio) {
    if (typeof estado.desgasteEquipo[id] !== 'number') {
      const item = itemEquipo(id);
      estado.desgasteEquipo[id] = item ? item.desgasteMax : 0;
    }
  }
  return estado.desgasteEquipo;
}

/** Stats efectivos = base + bonus del equipo equipado que aún no está roto. */
export function statsEfectivos(estado: EstadoCarreraRetro): PlayerStats {
  const salida: PlayerStats = { ...estado.stats };
  const mapa = mapaDesgaste(estado);
  for (const tipo of ['raqueta', 'zapatillas', 'ropa'] as const) {
    const item = itemEquipo(estado.equipo[tipo]);
    if (!item) continue;
    const restante = mapa[item.id] ?? item.desgasteMax;
    if (restante <= 0) continue;
    for (const key of Object.keys(item.bonus) as StatKey[]) {
      salida[key] = limitar(salida[key] + (item.bonus[key] ?? 0), 0, 1.5);
    }
  }
  return salida;
}

export function bonoSeguidoresEquipo(estado: EstadoCarreraRetro): number {
  const mapa = mapaDesgaste(estado);
  let total = 0;
  for (const tipo of ['raqueta', 'zapatillas', 'ropa'] as const) {
    const item = itemEquipo(estado.equipo[tipo]);
    if (item && (mapa[item.id] ?? item.desgasteMax) > 0) total += item.bonoSeguidores;
  }
  return total;
}

export function nivelEstrella(seguidores: number): number {
  if (seguidores >= 15000) return 5;
  if (seguidores >= 6000) return 4;
  if (seguidores >= 2000) return 3;
  if (seguidores >= 500) return 2;
  return 1;
}

export function posicionRankingRetro(estado: EstadoCarreraRetro): number {
  return Math.max(1, 250 - Math.floor(estado.rankingPuntos / 12));
}

export function multiplicadorEstiloVida(estado: EstadoCarreraRetro): number {
  return ESTILOS_VIDA[limitar(estado.estiloVida, 0, ESTILOS_VIDA.length - 1)]?.multiplicador ?? 1;
}

export function felicidadInicialPartido(estado: EstadoCarreraRetro): number {
  // A más felicidad, mejor arranque mental: +hasta 25 de confianza inicial.
  return limitar(20 + Math.round(estado.felicidad * 0.25), 20, 45);
}

export function dificultadTorneo(estado: EstadoCarreraRetro, categoria: CategoriaTorneo): DifficultyId {
  const base = categoria === 'Grand Slam' ? 2 : categoria === '500' ? 1 : 0;
  const nivelExtra = Math.floor(estado.rankingPuntos / 1400);
  return DIFICULTADES[limitar(base + nivelExtra, 0, DIFICULTADES.length - 1)] ?? 'pro';
}

export function formatoTorneo(categoria: CategoriaTorneo, cortos: boolean): MatchFormatId {
  if (cortos) return categoria === 'Grand Slam' ? 'pro' : 'rapido';
  return categoria === 'Grand Slam' ? 'partido' : categoria === '500' ? 'set' : 'pro';
}

export function rivalDeRonda(estado: EstadoCarreraRetro): { nombre: string; pais: string; presetId: string } {
  const activo = estado.torneoActivo;
  const semilla = (estado.temporada * 7 + estado.rankingPuntos + (activo?.ronda ?? 1) * 13) % NOMBRES_RIVALES.length;
  const nombre = NOMBRES_RIVALES[Math.abs(semilla)] ?? 'Rival Circuito';
  const preset = QUICK_MATCH_PRESETS[Math.abs(semilla + 1) % QUICK_MATCH_PRESETS.length] ?? QUICK_MATCH_PRESETS[0]!;
  return { nombre, pais: preset.country, presetId: preset.id };
}

function sumarXp(estado: EstadoCarreraRetro, xp: number): void {
  estado.xp += Math.max(0, Math.round(xp));
  estado.nivel = Math.max(1, 1 + Math.floor(Math.sqrt(estado.xp / 80)));
}

function sumarSeguidores(estado: EstadoCarreraRetro, base: number): number {
  const factorVida = multiplicadorEstiloVida(estado);
  const factorFelicidad = 0.85 + estado.felicidad / 400;
  const ganados = Math.round(base * factorVida * factorFelicidad) + bonoSeguidoresEquipo(estado);
  estado.seguidores = Math.max(0, estado.seguidores + ganados);
  estado.redes.seguidoresGanados += Math.max(0, ganados);
  estado.totales.seguidoresMax = Math.max(estado.totales.seguidoresMax, estado.seguidores);
  return ganados;
}

function aplicarEfectos(
  estado: EstadoCarreraRetro,
  efectos: NonNullable<DilemaRetro['opciones'][number]['efectos']>,
): void {
  if (efectos.energia) estado.energia = limitar(estado.energia + efectos.energia, 0, 100);
  if (efectos.felicidad) estado.felicidad = limitar(estado.felicidad + efectos.felicidad, 0, 100);
  if (efectos.monedas) estado.monedas = Math.max(0, estado.monedas + efectos.monedas);
  if (efectos.seguidores) {
    estado.seguidores = Math.max(0, estado.seguidores + efectos.seguidores);
    estado.redes.seguidoresGanados += Math.max(0, efectos.seguidores);
  }
  if (efectos.xp) sumarXp(estado, efectos.xp);
  if (efectos.bebidas) estado.bebidas = Math.max(0, estado.bebidas + efectos.bebidas);
}

/* ==================== ACCIONES DE CARRERA ==================== */

export function inscribirTorneo(
  estado: EstadoCarreraRetro,
  torneoId: string,
): { ok: boolean; mensaje: string; estado: EstadoCarreraRetro } {
  const copia = structuredClone(estado);
  if (copia.torneoActivo) return { ok: false, mensaje: 'Ya estás disputando un torneo.', estado: copia };
  const torneo = calendarioRetro(copia.temporada).find((t) => t.id === torneoId && t.semana >= copia.semana);
  if (!torneo) return { ok: false, mensaje: 'Ese torneo ya no está disponible en el calendario.', estado: copia };
  if (copia.monedas < torneo.cuota) {
    return { ok: false, mensaje: `Faltan monedas para la inscripción (${torneo.cuota}).`, estado: copia };
  }
  if (copia.energia < torneo.energiaViaje) {
    return { ok: false, mensaje: `Necesitas ${torneo.energiaViaje}% de energía para el viaje.`, estado: copia };
  }
  copia.monedas -= torneo.cuota;
  copia.energia = limitar(copia.energia - torneo.energiaViaje, 0, 100);
  copia.semana = Math.max(copia.semana, torneo.semana);
  copia.torneoActivo = {
    torneoId: torneo.id,
    nombre: torneo.nombre,
    categoria: torneo.categoria,
    superficie: torneo.superficie,
    ronda: 1,
    totalRondas: torneo.rondas,
    rivales: torneo.rivales,
    energiaViaje: torneo.energiaViaje,
    premio: torneo.premio,
    puntos: torneo.puntos,
  };
  copia.totales.torneosJugados += 1;
  copia.temporadaActual.torneosJugados += 1;
  return {
    ok: true,
    mensaje: `Inscrito en ${torneo.nombre} (${torneo.categoria} · ${torneo.superficie}). Viaje: -${torneo.energiaViaje}% energía, -${torneo.cuota} monedas.`,
    estado: copia,
  };
}

export function textoRonda(activo: TorneoActivo): string {
  const restantes = activo.totalRondas - activo.ronda + 1;
  if (restantes === 1) return 'Final';
  if (restantes === 2) return 'Semifinal';
  if (restantes === 3) return 'Cuartos de final';
  return `Ronda ${activo.ronda} de ${activo.totalRondas}`;
}

function archivarTemporada(estado: EstadoCarreraRetro): void {
  const t = estado.temporadaActual;
  estado.historialTemporadas.push({
    temporada: estado.temporada,
    edad: estado.edad,
    titulos: t.titulos,
    finales: t.finales,
    torneosJugados: t.torneosJugados,
    victorias: t.victorias,
    derrotas: t.derrotas,
    puntos: t.puntos,
    titulosPorSuperficie: { ...t.titulosPorSuperficie },
  });
  estado.totales.temporadasJugadas += 1;
  estado.temporada += 1;
  estado.edad += 1;
  estado.semana = 1;
  estado.temporadaActual = temporadaVacia();
}

function avanzarSemanaTrasTorneo(estado: EstadoCarreraRetro): void {
  if (estado.semana >= 40) {
    archivarTemporada(estado);
  } else {
    estado.semana = Math.min(40, estado.semana + 1);
  }
}

export function registrarPartidoRetro(
  estadoOriginal: EstadoCarreraRetro,
  resultado: ResultadoPartidoRetro,
  rng: () => number = Math.random,
): ResultadoRegistroPartido {
  const estado = structuredClone(estadoOriginal);
  const mensajes: string[] = [];
  const activo = estado.torneoActivo;
  if (!activo) {
    return {
      estado,
      mensajes: ['No hay torneo activo.'],
      premio: 0,
      campeon: false,
      eliminado: false,
      entrevistaDisponible: false,
      siguienteRival: null,
      rondaTexto: '',
    };
  }
  const rondaTexto = textoRonda(activo);
  let premio = 0;
  let campeon = false;
  let eliminado = false;

  // Desgaste del equipo equipado (raqueta, zapatillas y ropa).
  const mapa = mapaDesgaste(estado);
  for (const tipo of ['raqueta', 'zapatillas', 'ropa'] as const) {
    const item = itemEquipo(estado.equipo[tipo]);
    if (!item) continue;
    const antes = mapa[item.id] ?? item.desgasteMax;
    if (antes > 0) {
      mapa[item.id] = antes - 1;
      if (mapa[item.id] === 0) {
        mensajes.push(`${item.nombre} se ha desgastado por completo: ya no da bonus.`);
      }
    }
  }

  // Misiones del entrenador (se progresan con lo hecho en el partido).
  if (estado.coach) {
    const aportes: Record<MisionCoach['tipo'], number> = {
      topspin: resultado.topSpins,
      lob: resultado.lobs,
      match_point_saved: resultado.matchPointsSaved,
    };
    for (const m of estado.coach.misiones) {
      if (m.completada) continue;
      const aporte = aportes[m.tipo] ?? 0;
      if (aporte > 0) {
        m.progreso = Math.min(m.objetivo, m.progreso + aporte);
        if (m.progreso >= m.objetivo) {
          m.completada = true;
          estado.monedas += 40;
          estado.bebidas += 1;
          sumarXp(estado, 60);
          mensajes.push(`Misión de entrenadora completada: ${m.texto}. +40 monedas, +1 bebida, +60 XP.`);
        }
      }
    }
  }

  if (resultado.gano) {
    estado.totales.victorias += 1;
    estado.totales.rondasGanadas += 1;
    estado.temporadaActual.victorias += 1;
    sumarXp(estado, 35);
    const seguidoresGanados = sumarSeguidores(
      estado,
      activo.categoria === 'Grand Slam' ? 180 : activo.categoria === '500' ? 110 : 70,
    );
    estado.energia = limitar(estado.energia - 4, 0, 100);
    mensajes.push(`Victoria en ${rondaTexto} (${resultado.marcador}). +35 XP, +${seguidoresGanados} seguidores.`);

    if (activo.ronda >= activo.totalRondas) {
      campeon = true;
      estado.totales.torneosGanados += 1;
      estado.totales.finales += 1;
      estado.temporadaActual.titulos += 1;
      estado.temporadaActual.finales += 1;
      estado.temporadaActual.titulosPorSuperficie[activo.superficie] += 1;
      estado.totales.titulosPorSuperficie[activo.superficie] += 1;
      premio = activo.premio;
      estado.monedas += premio;
      estado.totales.dineroGanado += premio;
      estado.rankingPuntos += activo.puntos;
      estado.temporadaActual.puntos += activo.puntos;
      sumarXp(estado, activo.categoria === 'Grand Slam' ? 180 : 100);
      const extra = sumarSeguidores(estado, activo.categoria === 'Grand Slam' ? 1200 : activo.categoria === '500' ? 650 : 320);
      mensajes.push(`¡CAMPEÓN de ${activo.nombre}! Premio +${premio} monedas, +${activo.puntos} puntos, +${extra} seguidores.`);
      estado.torneoActivo = null;
      // Patrocinador activo: bono por victoria de evento y descuento de duración.
      if (estado.patrocinadorActivo) {
        const idPatro = estado.patrocinadorActivo;
        const def = PATROCINIOS.find((p) => p.id === idPatro);
        const p = estado.patrocinios[idPatro] ?? { firmado: true, restantes: 0 };
        if (def && p.restantes > 0) {
          estado.monedas += def.bonoVictoria;
          estado.totales.dineroGanado += def.bonoVictoria;
          p.restantes -= 1;
          mensajes.push(`Bono de patrocinio ${def.marca}: +${def.bonoVictoria} monedas.`);
        }
        estado.patrocinios[idPatro] = p;
        if (p.restantes <= 0) {
          estado.patrocinadorActivo = null;
          if (def) mensajes.push(`El contrato con ${def.marca} ha finalizado.`);
        }
      }
      avanzarSemanaTrasTorneo(estado);
    } else {
      activo.ronda += 1;
    }
  } else {
    eliminado = true;
    estado.totales.derrotas += 1;
    estado.temporadaActual.derrotas += 1;
    estado.felicidad = limitar(estado.felicidad - 4, 0, 100);
    sumarXp(estado, 15);
    sumarSeguidores(estado, 15);
    estado.energia = limitar(estado.energia - 4, 0, 100);
    mensajes.push(`Derrota en ${rondaTexto} (${resultado.marcador}). +15 XP.`);
    estado.torneoActivo = null;
    if (estado.patrocinadorActivo) {
      const p = estado.patrocinios[estado.patrocinadorActivo] ?? { firmado: true, restantes: 0 };
      if (p.restantes > 0) {
        p.restantes -= 1;
        estado.patrocinios[estado.patrocinadorActivo] = p;
        if (p.restantes <= 0) {
          estado.patrocinadorActivo = null;
          mensajes.push('Tu contrato de patrocinio ha finalizado.');
        }
      }
    }
    avanzarSemanaTrasTorneo(estado);
  }

  estado.entrevistaPendiente = true;
  // Dilema aleatorio tras eliminatoria o campeonato (35 % de probabilidad).
  if ((campeon || eliminado) && rng() < 0.45) {
    const dilema = DILEMAS_RETRO[Math.floor(rng() * DILEMAS_RETRO.length)] ?? DILEMAS_RETRO[0]!;
    estado.dilemaPendiente = dilema;
  }
  estado.totales.seguidoresMax = Math.max(estado.totales.seguidoresMax, estado.seguidores);
  return {
    estado,
    mensajes,
    premio,
    campeon,
    eliminado,
    entrevistaDisponible: true,
    siguienteRival: estado.torneoActivo ? rivalDeRonda(estado).nombre : null,
    rondaTexto,
  };
}

export function aplicarEntrevista(
  estadoOriginal: EstadoCarreraRetro,
  calidad: CalidadEntrevista,
): { estado: EstadoCarreraRetro; mensaje: string } {
  const estado = structuredClone(estadoOriginal);
  estado.entrevistaPendiente = false;
  estado.redes.posts += 1;
  let mensaje: string;
  if (calidad === 'amarillo') {
    const seg = sumarSeguidores(estado, 320);
    estado.felicidad = limitar(estado.felicidad + 8, 0, 100);
    estado.monedas += 100;
    sumarXp(estado, 35);
    mensaje = `¡Entrevista brillante! +${seg} seguidores, +100 monedas, +35 XP, felicidad +8.`;
  } else if (calidad === 'verde') {
    const seg = sumarSeguidores(estado, 160);
    estado.felicidad = limitar(estado.felicidad + 4, 0, 100);
    estado.monedas += 40;
    sumarXp(estado, 20);
    mensaje = `Buena entrevista: +${seg} seguidores, +40 monedas, +20 XP.`;
  } else if (calidad === 'blanco') {
    sumarSeguidores(estado, 30);
    estado.felicidad = limitar(estado.felicidad - 1, 0, 100);
    sumarXp(estado, 8);
    mensaje = 'Entrevista correcta pero sosa: pocos seguidores nuevos.';
  } else {
    estado.seguidores = Math.max(0, estado.seguidores - 80);
    estado.felicidad = limitar(estado.felicidad - 6, 0, 100);
    mensaje = 'Desastre en la entrevista: -80 seguidores y felicidad -6.';
  }
  estado.totales.seguidoresMax = Math.max(estado.totales.seguidoresMax, estado.seguidores);
  return { estado, mensaje };
}

export function aplicarDilema(
  estadoOriginal: EstadoCarreraRetro,
  opcion: number,
): { estado: EstadoCarreraRetro; mensaje: string } {
  const estado = structuredClone(estadoOriginal);
  const dilema = estado.dilemaPendiente;
  if (!dilema) return { estado, mensaje: 'No hay ningún dilema pendiente.' };
  const elegida = dilema.opciones[limitar(opcion, 0, dilema.opciones.length - 1)];
  if (!elegida) return { estado, mensaje: 'Opción no válida.' };
  aplicarEfectos(estado, elegida.efectos);
  estado.dilemaPendiente = null;
  return { estado, mensaje: `Decisión tomada: ${elegida.texto}.` };
}

export function usarBebida(estadoOriginal: EstadoCarreraRetro): { ok: boolean; estado: EstadoCarreraRetro; mensaje: string } {
  const estado = structuredClone(estadoOriginal);
  if (estado.bebidas <= 0) return { ok: false, estado, mensaje: 'No te quedan bebidas energéticas.' };
  if (estado.energia >= 100) return { ok: false, estado, mensaje: 'Ya tienes la energía al máximo.' };
  estado.bebidas -= 1;
  estado.energia = limitar(estado.energia + 40, 0, 100);
  return { ok: true, estado, mensaje: 'Bebida energética usada: +40% de energía.' };
}

export function comprarBebida(estadoOriginal: EstadoCarreraRetro): { ok: boolean; estado: EstadoCarreraRetro; mensaje: string } {
  const estado = structuredClone(estadoOriginal);
  const coste = 120;
  if (estado.monedas < coste) return { ok: false, estado, mensaje: `Una bebida cuesta ${coste} monedas.` };
  estado.monedas -= coste;
  estado.bebidas += 1;
  return { ok: true, estado, mensaje: `Bebida comprada con monedas del juego (-${coste}). Sin pagos reales.` };
}

export function descansarSemana(
  estadoOriginal: EstadoCarreraRetro,
  exitoMinijuego: boolean,
): { ok: boolean; estado: EstadoCarreraRetro; mensaje: string } {
  const estado = structuredClone(estadoOriginal);
  if (estado.torneoActivo) {
    return { ok: false, estado, mensaje: 'Estás en pleno torneo: termínalo antes de descansar.' };
  }
  const recuperacion = exitoMinijuego ? 48 : 35;
  estado.energia = limitar(estado.energia + recuperacion, 0, 100);
  estado.felicidad = limitar(estado.felicidad + (exitoMinijuego ? 6 : 3), 0, 100);
  if (exitoMinijuego) {
    estado.bebidas += 1;
    estado.monedas += 25;
  }
  sumarXp(estado, 10);
  if (estado.semana >= 40) {
    archivarTemporada(estado);
  } else {
    estado.semana += 1;
  }
  return {
    ok: true,
    estado,
    mensaje: `Semana de descanso: +${recuperacion}% energía${exitoMinijuego ? ', +1 bebida, +25 monedas' : ''}.`,
  };
}

export function contactoRetro(
  estadoOriginal: EstadoCarreraRetro,
  exitoMinijuego: boolean,
): { ok: boolean; estado: EstadoCarreraRetro; mensaje: string } {
  const estado = structuredClone(estadoOriginal);
  if (estado.energia < 25) return { ok: false, estado, mensaje: 'Necesitas al menos 25% de energía.' };
  estado.energia -= 25;
  if (exitoMinijuego) {
    estado.felicidad = limitar(estado.felicidad + 22, 0, 100);
    estado.bebidas += 1;
    sumarXp(estado, 25);
    sumarSeguidores(estado, 40);
    return { ok: true, estado, mensaje: '¡Plan perfecto! Felicidad +22, +1 bebida, +25 XP.' };
  }
  estado.felicidad = limitar(estado.felicidad + 9, 0, 100);
  sumarXp(estado, 10);
  return { ok: true, estado, mensaje: 'Rato agradable: Felicidad +9, +10 XP.' };
}

export function entrenamientoRetro(
  estadoOriginal: EstadoCarreraRetro,
  tipo: TipoEntrenamiento,
  puntuacion: number,
  comboMax: number,
): { ok: boolean; estado: EstadoCarreraRetro; mensaje: string; stat: StatKey; ganancia: number } {
  const estado = structuredClone(estadoOriginal);
  const statPorTipo: Record<TipoEntrenamiento, StatKey> = {
    dianas: 'pre',
    voleas: 'vel',
    saques: 'saq',
    slices: 'pot',
  };
  const stat = statPorTipo[tipo];
  if (estado.energia < 40) {
    return { ok: false, estado, mensaje: 'Necesitas al menos 40% de energía para entrenar.', stat, ganancia: 0 };
  }
  estado.energia -= 40;
  const puntos = Math.max(0, Math.round(puntuacion));
  const bonusCombo = comboMax >= 4 ? 1.25 : comboMax >= 2 ? 1.1 : 1;
  const ganancia = Math.min(0.05, Math.max(0.012, 0.014 + puntos * 0.00045)) * bonusCombo;
  estado.stats[stat] = limitar(estado.stats[stat] + ganancia, 0.2, 1.5);
  const xpGanado = Math.round(20 + puntos * 0.25) + (comboMax >= 4 ? 15 : 0);
  sumarXp(estado, xpGanado);
  const seg = sumarSeguidores(estado, 20 + puntos * 0.15);
  return {
    ok: true,
    estado,
    mensaje: `Entrenamiento completado: ${STAT_LABELS[stat]} +${ganancia.toFixed(3)}, +${xpGanado} XP, +${seg} seguidores.`,
    stat,
    ganancia,
  };
}

export function comprarEquipo(
  estadoOriginal: EstadoCarreraRetro,
  itemId: string,
): { ok: boolean; estado: EstadoCarreraRetro; mensaje: string } {
  const estado = structuredClone(estadoOriginal);
  const item = itemEquipo(itemId);
  if (!item) return { ok: false, estado, mensaje: 'Artículo no encontrado.' };
  if (estado.equipoPropio.includes(itemId)) return { ok: false, estado, mensaje: 'Ya tienes ese artículo.' };
  if (estado.monedas < item.precio) return { ok: false, estado, mensaje: `Faltan monedas (${item.precio}).` };
  estado.monedas -= item.precio;
  estado.equipoPropio.push(item.id);
  mapaDesgaste(estado)[item.id] = item.desgasteMax;
  estado.equipo[item.tipo] = item.id;
  return { ok: true, estado, mensaje: `${item.nombre} comprado y equipado.` };
}

export function equiparItem(
  estadoOriginal: EstadoCarreraRetro,
  itemId: string,
): { ok: boolean; estado: EstadoCarreraRetro; mensaje: string } {
  const estado = structuredClone(estadoOriginal);
  const item = itemEquipo(itemId);
  if (!item || !estado.equipoPropio.includes(itemId)) {
    return { ok: false, estado, mensaje: 'No posees ese artículo.' };
  }
  estado.equipo[item.tipo] = itemId;
  return { ok: true, estado, mensaje: `${item.nombre} equipado.` };
}

export function comprarSiguienteEstiloVida(
  estadoOriginal: EstadoCarreraRetro,
): { ok: boolean; estado: EstadoCarreraRetro; mensaje: string } {
  const estado = structuredClone(estadoOriginal);
  const siguiente = ESTILOS_VIDA[estado.estiloVida + 1];
  if (!siguiente) return { ok: false, estado, mensaje: 'Ya tienes el estilo de vida máximo.' };
  if (estado.monedas < siguiente.coste) return { ok: false, estado, mensaje: `Faltan monedas (${siguiente.coste}).` };
  estado.monedas -= siguiente.coste;
  estado.estiloVida = siguiente.nivel;
  sumarSeguidores(estado, 100 * siguiente.nivel);
  return { ok: true, estado, mensaje: `Nuevo estilo de vida: ${siguiente.nombre} (${siguiente.descripcion}).` };
}

export function firmarPatrocinio(
  estadoOriginal: EstadoCarreraRetro,
  patrocinioId: string,
): { ok: boolean; estado: EstadoCarreraRetro; mensaje: string } {
  const estado = structuredClone(estadoOriginal);
  const def = PATROCINIOS.find((p) => p.id === patrocinioId);
  if (!def) return { ok: false, estado, mensaje: 'Patrocinador no encontrado.' };
  if (estado.patrocinadorActivo) return { ok: false, estado, mensaje: 'Ya tienes un patrocinador activo.' };
  const previo = estado.patrocinios[def.id];
  if (previo?.firmado && previo.restantes > 0) {
    return { ok: false, estado, mensaje: 'Ese contrato sigue activo.' };
  }
  if (estado.totales.rondasGanadas < def.requisitoRondas) {
    return { ok: false, estado, mensaje: `Necesitas ${def.requisitoRondas} rondas ganadas.` };
  }
  if (estado.seguidores < def.requisitoSeguidores) {
    return { ok: false, estado, mensaje: `Necesitas ${def.requisitoSeguidores} seguidores.` };
  }
  estado.monedas += def.pagoInicial;
  estado.totales.dineroGanado += def.pagoInicial;
  estado.patrocinios[def.id] = { firmado: true, restantes: def.duracionEventos };
  estado.patrocinadorActivo = def.id;
  sumarSeguidores(estado, Math.round(def.pagoInicial * 0.25));
  return {
    ok: true,
    estado,
    mensaje: `Firmado con ${def.marca}: +${def.pagoInicial} monedas y bono de ${def.bonoVictoria} por evento ganado (${def.duracionEventos} eventos).`,
  };
}

export function patrocinioDisponible(estado: EstadoCarreraRetro, def: PatrocinioDef): boolean {
  const previo = estado.patrocinios[def.id];
  if (previo?.firmado && previo.restantes > 0) return false;
  return estado.totales.rondasGanadas >= def.requisitoRondas && estado.seguidores >= def.requisitoSeguidores;
}
