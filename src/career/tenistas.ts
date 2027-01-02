import type { AIStyle, SurfaceId } from '../types/game';

export interface TenistaFicticio {
  nombre: string;
  pais: string;
  estilo: AIStyle;
  superficie: SurfaceId;
  personalidad: string;
  camiseta: string;
  pantalon: string;
  pelo: string;
  piel: string;
  cinta: boolean;
}

/**
 * Cantera propia de tenistas ficticios (más de 128 identidades únicas).
 * Ningún nombre, marca o aspecto procede de personas reales.
 */
const NOMBRES = [
  'Kaito', 'Dante', 'Milo', 'Ivo', 'Soren', 'Ari', 'Ciro', 'Bastian', 'Elias', 'Faro',
  'Gael', 'Hugo', 'Iker', 'Jano', 'Kian', 'Lirio', 'Marco', 'Nilo', 'Orfeo', 'Pau',
  'Quin', 'Río', 'Sami', 'Teo', 'Ulises', 'Valen', 'Wilo', 'Xavi', 'Yuri', 'Zeno',
  'Aurel', 'Biel', 'Cato', 'Dov', 'Eron', 'Feyn', 'Garo', 'Hale', 'Jarek', 'Kova',
  'Luan', 'Milos', 'Ner', 'Oren', 'Piero', 'Quilo', 'Rune', 'Taro', 'Ugo', 'Wynn',
] as const;

const APELLIDOS = [
  'Aranda', 'Falcón', 'Cárdenas', 'Kestrel', 'Belmonte', 'Delfino', 'Estrada', 'Gavira', 'Halcones', 'Ibarra',
  'Jarama', 'Lumbreras', 'Mendieta', 'Neruda', 'Ocampo', 'Palomar', 'Quintero', 'Robledo', 'Sarmiento', 'Tavira',
  'Urbina', 'Valdés', 'Weller', 'Xandri', 'Yáñez', 'Zamorano', 'Agramonte', 'Bustelo', 'Cisneros', 'Dorn',
  'Elipe', 'Ferrán', 'Gredos', 'Herrera', 'Jovellanos', 'Kruger', 'Leyva', 'Marañón', 'Nogales', 'Otero',
  'Peralta', 'Quirós', 'Roldán', 'Serrat', 'Tudela', 'Urdiales', 'Vilanova', 'Werther', 'Zúñiga', 'Solano',
] as const;

const PAISES = [
  'JPN', 'ESP', 'ARG', 'ITA', 'NOR', 'POL', 'FRA', 'USA', 'BRA', 'GBR',
  'MEX', 'CHI', 'AUS', 'GER', 'CAN', 'POR', 'NED', 'SWE', 'CZE', 'KOR',
  'IND', 'GRE', 'MAR', 'SUI',
] as const;

const PERSONALIDADES = [
  'Frío', 'Pasional', 'Táctico', 'Showman', 'Guerrero', 'Analítico',
  'Impulsivo', 'Sereno', 'Competitivo', 'Místico', 'Trabajador', 'Chulesco',
] as const;

const CAMISETAS = ['#38bdf8', '#fb923c', '#f8fafc', '#a855f7', '#4ade80', '#facc15', '#ec4899', '#22d3ee'];
const PANTALONES = ['#0f172a', '#111827', '#1e293b', '#172554', '#0b1120'];
const PELOS = ['#171210', '#3a2618', '#6b4423', '#b88a44', '#475569', '#991b1b', '#e5e7eb'];
const PIELES = ['#f0c8a0', '#e0b48d', '#d29e74', '#b98156', '#8d5b38', '#5e3a22'];

const ESTILOS: AIStyle[] = ['equilibrado', 'pegador', 'defensivo', 'sacador'];
const SUPERFICIES: SurfaceId[] = ['dura', 'tierra', 'hierba'];

export const TOTAL_TENISTAS_FICTICIOS = 250;

export function crearTenistaFicticio(indice: number): TenistaFicticio {
  const i = ((Math.trunc(indice) % TOTAL_TENISTAS_FICTICIOS) + TOTAL_TENISTAS_FICTICIOS) % TOTAL_TENISTAS_FICTICIOS;
  const nombre = NOMBRES[i % NOMBRES.length] ?? 'Kaito';
  const apellido = APELLIDOS[(i * 7 + Math.floor(i / NOMBRES.length) * 13) % APELLIDOS.length] ?? 'Aranda';
  return {
    nombre: `${nombre} ${apellido}`.toUpperCase(),
    pais: PAISES[(i * 5 + 3) % PAISES.length] ?? 'ESP',
    estilo: i === 0 ? 'jefe' : (ESTILOS[i % ESTILOS.length] ?? 'equilibrado'),
    superficie: i === 0 ? 'dura' : (SUPERFICIES[(i * 2 + 1) % SUPERFICIES.length] ?? 'dura'),
    personalidad: PERSONALIDADES[(i * 5 + 1) % PERSONALIDADES.length] ?? 'Competitivo',
    camiseta: CAMISETAS[(i * 3) % CAMISETAS.length] ?? '#38bdf8',
    pantalon: PANTALONES[i % PANTALONES.length] ?? '#0f172a',
    pelo: PELOS[(i * 5) % PELOS.length] ?? '#171210',
    piel: PIELES[(i * 2) % PIELES.length] ?? '#d9a77e',
    cinta: i % 3 === 0,
  };
}

/** Lista completa (200 identidades) para rankings, álbum y emparejamientos. */
export const TENISTAS_FICTICIOS: readonly TenistaFicticio[] = Array.from(
  { length: TOTAL_TENISTAS_FICTICIOS },
  (_, i) => crearTenistaFicticio(i),
);
