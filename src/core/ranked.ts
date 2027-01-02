export const RANKED_KEY = 'arcade_tennis_ranked_v1';

export interface DivisionRanked {
  id: 'bronce' | 'plata' | 'oro' | 'platino' | 'diamante' | 'maestro' | 'leyenda';
  nombre: string;
  minElo: number;
  color: string;
}

export const DIVISIONES_RANKED: readonly DivisionRanked[] = [
  { id: 'bronce', nombre: 'Bronce', minElo: 0, color: '#c08457' },
  { id: 'plata', nombre: 'Plata', minElo: 850, color: '#cbd5e1' },
  { id: 'oro', nombre: 'Oro', minElo: 1100, color: '#facc15' },
  { id: 'platino', nombre: 'Platino', minElo: 1350, color: '#5eead4' },
  { id: 'diamante', nombre: 'Diamante', minElo: 1600, color: '#60a5fa' },
  { id: 'maestro', nombre: 'Maestro', minElo: 1850, color: '#c084fc' },
  { id: 'leyenda', nombre: 'Leyenda', minElo: 2100, color: '#f87171' },
];

export interface EntradaHistorialRanked {
  fecha: string;
  rival: string;
  eloRival: number;
  ganada: boolean;
  deltaElo: number;
  marcador: string;
  division: string;
}

export interface EstadoRanked {
  version: 1;
  elo: number;
  eloPico: number;
  temporada: string;
  eloInicioTemporada: number;
  victorias: number;
  derrotas: number;
  racha: number;
  historial: EntradaHistorialRanked[];
}

export interface ResultadoRanked {
  estado: EstadoRanked;
  delta: number;
  divisionAntes: DivisionRanked;
  divisionDespues: DivisionRanked;
  subio: boolean;
  bajo: boolean;
}

const ELO_INICIAL = 1000;

export function temporadaActual(fecha = new Date()): string {
  return `${fecha.getFullYear()}-T${Math.floor(fecha.getMonth() / 3) + 1}`;
}

export function estadoRankedInicial(temporada = temporadaActual()): EstadoRanked {
  return {
    version: 1,
    elo: ELO_INICIAL,
    eloPico: ELO_INICIAL,
    temporada,
    eloInicioTemporada: ELO_INICIAL,
    victorias: 0,
    derrotas: 0,
    racha: 0,
    historial: [],
  };
}

export function divisionDeElo(elo: number): DivisionRanked {
  let actual = DIVISIONES_RANKED[0]!;
  for (const d of DIVISIONES_RANKED) {
    if (elo >= d.minElo) actual = d;
  }
  return actual;
}

export function cargarRanked(): EstadoRanked {
  const temporada = temporadaActual();
  try {
    const raw = localStorage.getItem(RANKED_KEY);
    if (!raw) return estadoRankedInicial(temporada);
    const data = JSON.parse(raw) as Partial<EstadoRanked>;
    const elo = Number.isFinite(data.elo) ? Math.max(0, Math.round(Number(data.elo))) : ELO_INICIAL;
    const base: EstadoRanked = {
      version: 1,
      elo,
      eloPico: Number.isFinite(data.eloPico) ? Math.max(elo, Math.round(Number(data.eloPico))) : elo,
      temporada: typeof data.temporada === 'string' ? data.temporada : temporada,
      eloInicioTemporada: Number.isFinite(data.eloInicioTemporada)
        ? Math.round(Number(data.eloInicioTemporada))
        : elo,
      victorias: Number.isFinite(data.victorias) ? Math.max(0, Math.round(Number(data.victorias))) : 0,
      derrotas: Number.isFinite(data.derrotas) ? Math.max(0, Math.round(Number(data.derrotas))) : 0,
      racha: Number.isFinite(data.racha) ? Math.round(Number(data.racha)) : 0,
      historial: Array.isArray(data.historial)
        ? data.historial
            .filter((h): h is EntradaHistorialRanked => Boolean(h && typeof h === 'object'))
            .slice(0, 30)
        : [],
    };
    if (base.temporada !== temporada) {
      // Reinicio suave de temporada: se conserva la mitad del progreso por encima de 1000.
      const nuevoElo = Math.max(0, Math.round(ELO_INICIAL + (base.elo - ELO_INICIAL) * 0.5));
      return {
        ...base,
        temporada,
        elo: nuevoElo,
        eloInicioTemporada: nuevoElo,
        eloPico: Math.max(nuevoElo, base.eloPico),
        racha: 0,
      };
    }
    return base;
  } catch {
    return estadoRankedInicial(temporada);
  }
}

export function guardarRanked(estado: EstadoRanked): void {
  try {
    localStorage.setItem(RANKED_KEY, JSON.stringify(estado));
  } catch {
    // almacenamiento no disponible
  }
}

export function eloEsperado(eloPropio: number, eloRival: number): number {
  return 1 / (1 + Math.pow(10, (eloRival - eloPropio) / 400));
}

export function calcularDeltaElo(
  eloPropio: number,
  eloRival: number,
  gano: boolean,
  margen = 1,
  partidasJugadas = 0,
): number {
  const k = partidasJugadas < 10 ? 40 : 32;
  const esperado = eloEsperado(eloPropio, eloRival);
  const resultado = gano ? 1 : 0;
  const factorMargen = gano ? 1 + Math.max(0, Math.min(0.35, (margen - 1) * 0.12)) : 1;
  return Math.round(k * factorMargen * (resultado - esperado));
}

export function eloRivalSugerido(eloPropio: number, semilla = Math.random()): number {
  const variacion = (semilla * 2 - 1) * 110;
  const division = divisionDeElo(eloPropio);
  const centro = Math.max(700, eloPropio + variacion + (division.id === 'bronce' ? -40 : 0));
  return Math.round(centro / 5) * 5;
}

export function registrarPartidaRanked(
  estado: EstadoRanked,
  params: { gano: boolean; eloRival: number; rival: string; marcador: string; margen?: number },
): ResultadoRanked {
  const antes = divisionDeElo(estado.elo);
  const delta = calcularDeltaElo(
    estado.elo,
    params.eloRival,
    params.gano,
    params.margen ?? 1,
    estado.victorias + estado.derrotas,
  );
  const nuevoElo = Math.max(0, estado.elo + delta);
  const despues = divisionDeElo(nuevoElo);
  const entrada: EntradaHistorialRanked = {
    fecha: new Date().toISOString(),
    rival: params.rival,
    eloRival: params.eloRival,
    ganada: params.gano,
    deltaElo: delta,
    marcador: params.marcador,
    division: despues.nombre,
  };
  const nuevo: EstadoRanked = {
    ...estado,
    elo: nuevoElo,
    eloPico: Math.max(estado.eloPico, nuevoElo),
    victorias: estado.victorias + (params.gano ? 1 : 0),
    derrotas: estado.derrotas + (params.gano ? 0 : 1),
    racha: params.gano ? (estado.racha >= 0 ? estado.racha + 1 : 1) : estado.racha <= 0 ? estado.racha - 1 : -1,
    historial: [entrada, ...estado.historial].slice(0, 30),
  };
  guardarRanked(nuevo);
  return {
    estado: nuevo,
    delta,
    divisionAntes: antes,
    divisionDespues: despues,
    subio: despues.id !== antes.id && nuevoElo > estado.elo,
    bajo: despues.id !== antes.id && nuevoElo < estado.elo,
  };
}

export interface EntradaClasificacionRanked {
  pos: number;
  nombre: string;
  elo: number;
  division: string;
  esJugador: boolean;
}

const BOTS_RANKED = [
  'KAITO ARANDA', 'DANTE FALCÓN', 'IVO KESTREL', 'SOREN HALCONES', 'MILO CÁRDENAS',
  'CIRO BELMONTE', 'ARI DELFINO', 'HALEY ESTRADA', 'NILO GAVIRA', 'TEO ILLANES',
  'ORFEO JARAMA', 'RÍO LUNA', 'XAVI ONDARRA', 'YURI PRADO', 'ZENO QUIROGA',
];

/** Clasificación local simulada: los rivales virtuales flotan alrededor del ELO del jugador. */
export function clasificacionRankedLocal(estado: EstadoRanked): EntradaClasificacionRanked[] {
  const filas: EntradaClasificacionRanked[] = BOTS_RANKED.map((nombre, i) => {
    const offset = (BOTS_RANKED.length - i) * 46 - 340;
    const elo = Math.max(620, Math.round((estado.elo + offset) / 5) * 5);
    return {
      pos: 0,
      nombre,
      elo,
      division: divisionDeElo(elo).nombre,
      esJugador: false,
    };
  });
  filas.push({
    pos: 0,
    nombre: 'TÚ',
    elo: estado.elo,
    division: divisionDeElo(estado.elo).nombre,
    esJugador: true,
  });
  filas.sort((a, b) => b.elo - a.elo);
  filas.forEach((f, idx) => {
    f.pos = idx + 1;
  });
  return filas;
}

/** Progreso 0..1 dentro de la división actual (para la barra de la UI). */
export function progresoDivision(elo: number): { division: DivisionRanked; siguiente: DivisionRanked | null; progreso: number } {
  const division = divisionDeElo(elo);
  const idx = DIVISIONES_RANKED.findIndex((d) => d.id === division.id);
  const siguiente = DIVISIONES_RANKED[idx + 1] ?? null;
  if (!siguiente) return { division, siguiente: null, progreso: 1 };
  return {
    division,
    siguiente,
    progreso: Math.max(0, Math.min(1, (elo - division.minElo) / (siguiente.minElo - division.minElo))),
  };
}
