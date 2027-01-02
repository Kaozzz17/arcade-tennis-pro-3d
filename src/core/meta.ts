import type { DifficultyId, EscenarioId, MatchFormatId, SurfaceId } from '../types/game';

export const META_KEY = 'arcade_tennis_meta_v1';

export type EventoMeta =
  | 'partido'
  | 'victoria'
  | 'ace'
  | 'golpePerfecto'
  | 'tecnica'
  | 'minijuego'
  | 'rankedVictoria'
  | 'historiaCompleta'
  | 'rivalDescubierto';

export interface EstadoMeta {
  version: 1;
  partidos: number;
  victorias: number;
  aces: number;
  golpesPerfectos: number;
  tecnicas: number;
  minijuegos: number;
  rankedVictorias: number;
  historiaCompleta: boolean;
  retoFecha: string;
  retoCompletado: boolean;
  album: Record<string, { nombre: string; pais: string; estilo: string }>;
}

export function estadoMetaInicial(): EstadoMeta {
  return {
    version: 1,
    partidos: 0,
    victorias: 0,
    aces: 0,
    golpesPerfectos: 0,
    tecnicas: 0,
    minijuegos: 0,
    rankedVictorias: 0,
    historiaCompleta: false,
    retoFecha: '',
    retoCompletado: false,
    album: {},
  };
}

export function cargarMeta(): EstadoMeta {
  const base = estadoMetaInicial();
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return base;
    const p = JSON.parse(raw) as Partial<EstadoMeta>;
    const num = (v: unknown, def = 0): number =>
      typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.round(v)) : def;
    const album: EstadoMeta['album'] = {};
    if (p.album && typeof p.album === 'object') {
      for (const [id, val] of Object.entries(p.album)) {
        if (val && typeof val === 'object') {
          const v = val as Record<string, unknown>;
          if (typeof v.nombre === 'string') {
            album[id] = {
              nombre: v.nombre,
              pais: typeof v.pais === 'string' ? v.pais : '---',
              estilo: typeof v.estilo === 'string' ? v.estilo : 'Equilibrado',
            };
          }
        }
      }
    }
    return {
      version: 1,
      partidos: num(p.partidos),
      victorias: num(p.victorias),
      aces: num(p.aces),
      golpesPerfectos: num(p.golpesPerfectos),
      tecnicas: num(p.tecnicas),
      minijuegos: num(p.minijuegos),
      rankedVictorias: num(p.rankedVictorias),
      historiaCompleta: Boolean(p.historiaCompleta),
      retoFecha: typeof p.retoFecha === 'string' ? p.retoFecha : '',
      retoCompletado: Boolean(p.retoCompletado),
      album,
    };
  } catch {
    return base;
  }
}

export function guardarMeta(estado: EstadoMeta): void {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(estado));
  } catch {
    // almacenamiento no disponible
  }
}

export function registrarEventoMeta(evento: EventoMeta, cantidad = 1): EstadoMeta {
  const estado = cargarMeta();
  const n = Math.max(0, Math.round(cantidad));
  switch (evento) {
    case 'partido':
      estado.partidos += n;
      break;
    case 'victoria':
      estado.victorias += n;
      break;
    case 'ace':
      estado.aces += n;
      break;
    case 'golpePerfecto':
      estado.golpesPerfectos += n;
      break;
    case 'tecnica':
      estado.tecnicas += n;
      break;
    case 'minijuego':
      estado.minijuegos += n;
      break;
    case 'rankedVictoria':
      estado.rankedVictorias += n;
      break;
    case 'historiaCompleta':
      estado.historiaCompleta = true;
      break;
    case 'rivalDescubierto':
      break;
  }
  guardarMeta(estado);
  return estado;
}

export function descubrirRivalMeta(id: string, nombre: string, pais: string, estilo: string): void {
  const estado = cargarMeta();
  if (estado.album[id]) return;
  estado.album[id] = { nombre, pais, estilo };
  guardarMeta(estado);
}

export interface LogroDef {
  id: string;
  nombre: string;
  descripcion: string;
  objetivo: number;
  valor: (m: EstadoMeta) => number;
  recompensa: string;
}

export const LOGROS: readonly LogroDef[] = [
  { id: 'primer_punto', nombre: 'Primer saque', descripcion: 'Disputa tu primer partido.', objetivo: 1, valor: (m) => m.partidos, recompensa: 'Cinta dorada' },
  { id: 'primera_victoria', nombre: 'Sabor a gloria', descripcion: 'Gana un partido.', objetivo: 1, valor: (m) => m.victorias, recompensa: 'Raqueta dorada' },
  { id: 'diez_victorias', nombre: 'Tomando ritmo', descripcion: 'Gana 10 partidos.', objetivo: 10, valor: (m) => m.victorias, recompensa: 'Cinta cyan' },
  { id: 'cincuenta_victorias', nombre: 'Dueño de la pista', descripcion: 'Gana 50 partidos.', objetivo: 50, valor: (m) => m.victorias, recompensa: 'Raqueta violeta' },
  { id: 'cien_aces', nombre: 'Cañón', descripcion: 'Suma 100 aces.', objetivo: 100, valor: (m) => m.aces, recompensa: 'Raqueta fuego' },
  { id: 'perfectos_200', nombre: 'Mano de seda', descripcion: 'Logra 200 golpes perfectos.', objetivo: 200, valor: (m) => m.golpesPerfectos, recompensa: 'Zapatillas neón' },
  { id: 'tecnicas_20', nombre: 'Espíritu indomable', descripcion: 'Usa 20 técnicas arcade.', objetivo: 20, valor: (m) => m.tecnicas, recompensa: 'Cinta esmeralda' },
  { id: 'minijuegos_10', nombre: 'Ratón de gimnasio', descripcion: 'Juega 10 minijuegos.', objetivo: 10, valor: (m) => m.minijuegos, recompensa: 'Raqueta hielo' },
  { id: 'ranked_5', nombre: 'Clasificado', descripcion: 'Gana 5 partidos ranked.', objetivo: 5, valor: (m) => m.rankedVictorias, recompensa: 'Cinta escarlata' },
  { id: 'album_25', nombre: 'Cazador de rivales', descripcion: 'Descubre 25 rivales en el álbum.', objetivo: 25, valor: (m) => Object.keys(m.album).length, recompensa: 'Cinta solar' },
  { id: 'leyenda_club', nombre: 'El último set', descripcion: 'Completa la historia El Último Set.', objetivo: 1, valor: (m) => (m.historiaCompleta ? 1 : 0), recompensa: 'Cinta leyenda' },
];

export function logrosCompletados(meta: EstadoMeta): Set<string> {
  const out = new Set<string>();
  for (const l of LOGROS) {
    if (l.valor(meta) >= l.objetivo) out.add(l.id);
  }
  return out;
}

export function fechaHoyClave(fecha = new Date()): string {
  const y = fecha.getFullYear();
  const m = String(fecha.getMonth() + 1).padStart(2, '0');
  const d = String(fecha.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface RetoDiario {
  fecha: string;
  titulo: string;
  descripcion: string;
  surface: SurfaceId;
  escenario: EscenarioId;
  formatId: MatchFormatId;
  difficulty: DifficultyId;
  mutador: 'ninguno' | 'bolaGigante' | 'gravedadLunar';
  sinTecnicas: boolean;
  completado: boolean;
}

function hashTexto(texto: string): number {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i += 1) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function retoDiario(fecha = new Date()): RetoDiario {
  const clave = fechaHoyClave(fecha);
  const h = hashTexto(clave);
  const superficies: SurfaceId[] = ['dura', 'tierra', 'hierba'];
  const escenarios: EscenarioId[] = ['dura', 'tierra', 'hierba', 'hielo', 'azotea', 'playa', 'nocturno'];
  const formatos: MatchFormatId[] = ['rapido', 'pro', 'tiebreak7'];
  const dificultades: DifficultyId[] = ['estandar', 'pro'];
  const mutadores: RetoDiario['mutador'][] = ['ninguno', 'bolaGigante', 'gravedadLunar'];
  const surface = superficies[h % superficies.length] ?? 'dura';
  const escenario = escenarios[(h >>> 3) % escenarios.length] ?? 'dura';
  const formatId = formatos[(h >>> 7) % formatos.length] ?? 'rapido';
  const difficulty = dificultades[(h >>> 11) % dificultades.length] ?? 'pro';
  const mutador = mutadores[(h >>> 14) % mutadores.length] ?? 'ninguno';
  const sinTecnicas = ((h >>> 17) & 1) === 1;
  const meta = cargarMeta();
  const completado = meta.retoFecha === clave && meta.retoCompletado;
  const descripcion = `${formatId === 'tiebreak7' ? 'Tie-break a 7' : formatId === 'rapido' ? 'Rápido a 3 juegos' : 'Pro a 4 juegos'} en ${escenario}${mutador === 'bolaGigante' ? ' · Bola gigante' : mutador === 'gravedadLunar' ? ' · Gravedad lunar' : ''}${sinTecnicas ? ' · Sin técnicas' : ' · Con técnicas'}`;
  return {
    fecha: clave,
    titulo: `Reto del ${clave.split('-').reverse().join('/')}`,
    descripcion,
    surface,
    escenario,
    formatId,
    difficulty,
    mutador,
    sinTecnicas,
    completado,
  };
}

export function marcarRetoCompletado(fecha = new Date()): void {
  const meta = cargarMeta();
  meta.retoFecha = fechaHoyClave(fecha);
  meta.retoCompletado = true;
  guardarMeta(meta);
}

export interface CosmeticoColor {
  hex: string;
  nombre: string;
  logrosRequeridos: number;
}

/** Colores cosméticos desbloqueables según el número de logros completados. */
export const COSMETICOS_COLOR: readonly CosmeticoColor[] = [
  { hex: '#d6fe00', nombre: 'Lima clásica', logrosRequeridos: 0 },
  { hex: '#38bdf8', nombre: 'Cyan hielo', logrosRequeridos: 0 },
  { hex: '#f8fafc', nombre: 'Blanco pista', logrosRequeridos: 0 },
  { hex: '#facc15', nombre: 'Oro', logrosRequeridos: 1 },
  { hex: '#f472b6', nombre: 'Rosa neón', logrosRequeridos: 3 },
  { hex: '#a855f7', nombre: 'Violeta místico', logrosRequeridos: 5 },
  { hex: '#f97316', nombre: 'Fuego', logrosRequeridos: 7 },
  { hex: '#10b981', nombre: 'Esmeralda', logrosRequeridos: 9 },
];
