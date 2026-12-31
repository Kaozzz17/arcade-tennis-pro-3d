/**
 * Habilidades Arcade originales (estilo Inazuma Eleven):
 * barra de Espíritu, triángulo elemental, técnicas con nivel y choque de técnicas.
 * Lógica pura, sin DOM ni acceso a red.
 */

export type Elemento = 'fuego' | 'bosque' | 'viento';

export type CategoriaTecnica = 'tiro' | 'defensa' | 'saque';

export type TecnicaId =
  | 'meteoro_carmesi'
  | 'serpiente_esmeralda'
  | 'huracan_fantasma'
  | 'muralla_hielo'
  | 'paso_relampago'
  | 'red_espejo'
  | 'trueno_vertical'
  | 'luna_falsa';

export interface TecnicaDef {
  id: TecnicaId;
  nombre: string;
  categoria: CategoriaTecnica;
  elemento: Elemento;
  coste: number;
  descripcion: string;
  /** Cómo contrarrestarla, mostrado en la ficha de la técnica. */
  contrarresta: string;
  color: string;
  colorSecundario: string;
  icono: string;
}

export const TECNICAS: Record<TecnicaId, TecnicaDef> = {
  meteoro_carmesi: {
    id: 'meteoro_carmesi',
    nombre: 'Meteoro Carmesí',
    categoria: 'tiro',
    elemento: 'fuego',
    coste: 45,
    descripcion: 'Tiro en llamas: acelera la bola y la envuelve en fuego. Gana a las técnicas de Bosque.',
    contrarresta: 'Débil contra Muralla de Hielo y Red Espejo. Se neutraliza con Paso Relámpago.',
    color: '#ff5a1f',
    colorSecundario: '#ffd166',
    icono: '☄',
  },
  serpiente_esmeralda: {
    id: 'serpiente_esmeralda',
    nombre: 'Serpiente Esmeralda',
    categoria: 'tiro',
    elemento: 'bosque',
    coste: 40,
    descripcion: 'Tiro en zigzag: la bola serpentea en el aire y rompe la lectura del rival. Gana al Viento.',
    contrarresta: 'Débil contra Meteoro Carmesí. Paso Relámpago la alcanza igualmente.',
    color: '#22c55e',
    colorSecundario: '#bbf7d0',
    icono: '🐍',
  },
  huracan_fantasma: {
    id: 'huracan_fantasma',
    nombre: 'Huracán Fantasma',
    categoria: 'tiro',
    elemento: 'viento',
    coste: 50,
    descripcion: 'La bola desaparece un instante y reaparece pegada a la línea. Gana al Fuego.',
    contrarresta: 'Débil contra Serpiente Esmeralda. Muralla de Hielo lo frena.',
    color: '#38bdf8',
    colorSecundario: '#e0f2fe',
    icono: '🌀',
  },
  muralla_hielo: {
    id: 'muralla_hielo',
    nombre: 'Muralla de Hielo',
    categoria: 'defensa',
    elemento: 'bosque',
    coste: 35,
    descripcion: 'Escudo de escarcha: frena el siguiente tiro rival y devuelve una bola helada y baja.',
    contrarresta: 'Frena Meteoro Carmesí y Huracán Fantasma. El Paso Relámpago la supera.',
    color: '#7dd3fc',
    colorSecundario: '#f0f9ff',
    icono: '❄',
  },
  paso_relampago: {
    id: 'paso_relampago',
    nombre: 'Paso Relámpago',
    categoria: 'defensa',
    elemento: 'viento',
    coste: 35,
    descripcion: 'Paso eléctrico: recuperas la posición central al instante y devuelves la bola con velocidad.',
    contrarresta: 'Neutraliza Serpiente Esmeralda. El Meteoro Carmesí lo supera en potencia.',
    color: '#facc15',
    colorSecundario: '#fef9c3',
    icono: '⚡',
  },
  red_espejo: {
    id: 'red_espejo',
    nombre: 'Red Espejo',
    categoria: 'defensa',
    elemento: 'viento',
    coste: 50,
    descripcion: 'Devuelve el efecto del tiro rival: si te llega una técnica, la refleja con su mismo poder.',
    contrarresta: 'Refleja cualquier tiro. El choque de técnicas decide el duelo.',
    color: '#c084fc',
    colorSecundario: '#f3e8ff',
    icono: '🪞',
  },
  trueno_vertical: {
    id: 'trueno_vertical',
    nombre: 'Trueno Vertical',
    categoria: 'saque',
    elemento: 'viento',
    coste: 35,
    descripcion: 'Saque rayo: sale como un latigazo vertical imposible de leer.',
    contrarresta: 'Red Espejo puede devolverlo. Muralla de Hielo lo amortigua.',
    color: '#fde047',
    colorSecundario: '#fefce8',
    icono: '🌩',
  },
  luna_falsa: {
    id: 'luna_falsa',
    nombre: 'Luna Falsa',
    categoria: 'saque',
    elemento: 'fuego',
    coste: 35,
    descripcion: 'Saque con parábola altísima que cae de golpe como un meteorito plateado.',
    contrarresta: 'Paso Relámpago llega al bote. Serpiente Esmeralda lo castiga.',
    color: '#f472b6',
    colorSecundario: '#fdf2f8',
    icono: '🌙',
  },
};

export const ORDEN_TECNICAS: readonly TecnicaId[] = [
  'meteoro_carmesi',
  'serpiente_esmeralda',
  'huracan_fantasma',
  'muralla_hielo',
  'paso_relampago',
  'red_espejo',
  'trueno_vertical',
  'luna_falsa',
];

/** Técnicas que se pueden activar durante el peloteo (tiros y defensas). */
export const TECNICAS_PELOTEO: readonly TecnicaId[] = [
  'meteoro_carmesi',
  'serpiente_esmeralda',
  'huracan_fantasma',
  'muralla_hielo',
  'paso_relampago',
  'red_espejo',
];

/** Técnicas de saque. */
export const TECNICAS_SAQUE: readonly TecnicaId[] = ['trueno_vertical', 'luna_falsa'];

export function esTecnicaId(valor: string): valor is TecnicaId {
  return (ORDEN_TECNICAS as readonly string[]).includes(valor);
}

/** Combos de dobles: se desbloquean si la química de la pareja supera el umbral. */
export interface ComboDoblesDef {
  id: string;
  nombre: string;
  tecnicaRequerida: TecnicaId;
  elemento: Elemento;
  descripcion: string;
  quimicaMinima: number;
  multiplicador: number;
}

export const COMBOS_DOBLES: readonly ComboDoblesDef[] = [
  {
    id: 'combo_meteoro_gemelo',
    nombre: 'Meteoro Gemelo',
    tecnicaRequerida: 'meteoro_carmesi',
    elemento: 'fuego',
    descripcion: 'Combo de dobles: dos Meteoros Carmesí cruzan la pista en cadena.',
    quimicaMinima: 55,
    multiplicador: 1.28,
  },
  {
    id: 'combo_serpiente_bicefala',
    nombre: 'Serpiente Bicéfala',
    tecnicaRequerida: 'serpiente_esmeralda',
    elemento: 'bosque',
    descripcion: 'Combo de dobles: dos Serpientes Esmeralda serpentean a la vez.',
    quimicaMinima: 55,
    multiplicador: 1.28,
  },
  {
    id: 'combo_ojo_huracan',
    nombre: 'Ojo del Huracán',
    tecnicaRequerida: 'huracan_fantasma',
    elemento: 'viento',
    descripcion: 'Combo de dobles: la bola desaparece entre ráfagas cruzadas.',
    quimicaMinima: 62,
    multiplicador: 1.32,
  },
];

/** Devuelve el combo de dobles disponible para una técnica según la química de la pareja. */
export function comboParaTecnica(id: TecnicaId, quimica: number): ComboDoblesDef | null {
  const combo = COMBOS_DOBLES.find((c) => c.tecnicaRequerida === id);
  if (!combo) return null;
  return quimica >= combo.quimicaMinima ? combo : null;
}

/** Fuego gana a Bosque, Bosque a Viento, Viento a Fuego. */
export function ventajaElemental(a: Elemento, b: Elemento): -1 | 0 | 1 {
  if (a === b) return 0;
  if (
    (a === 'fuego' && b === 'bosque') ||
    (a === 'bosque' && b === 'viento') ||
    (a === 'viento' && b === 'fuego')
  ) {
    return 1;
  }
  return -1;
}

export const ESPIRITU = {
  MAX: 100,
  INICIAL_HUMANO: 45,
  INICIAL_RIVAL: 30,
  GANANCIA_GOLPE: 4,
  GANANCIA_PERFECTO: 5,
  GANANCIA_PUNTO_GANADO: 10,
  GANANCIA_PUNTO_ARRIESGADO: 8,
  GANANCIA_REMONTADA: 8,
  GANANCIA_PUNTO_PERDIDO: 5,
  GANANCIA_SAQUE_PERFECTO: 6,
} as const;

export const NIVEL_TECNICA = {
  MAX: 4,
  USOS_POR_NIVEL: 2,
  BONUS_POR_NIVEL: 0.08,
  REDUCCION_COSTE_POR_NIVEL: 2,
} as const;

export interface EstadoTecnica {
  id: TecnicaId;
  desbloqueada: boolean;
  usos: number;
  nivel: number;
}

export function nivelPorUsos(usos: number): number {
  return Math.min(
    NIVEL_TECNICA.MAX,
    1 + Math.floor(Math.max(0, usos) / NIVEL_TECNICA.USOS_POR_NIVEL),
  );
}

export function costeTecnica(id: TecnicaId, nivel: number): number {
  const def = TECNICAS[id];
  return Math.max(15, def.coste - (Math.max(1, nivel) - 1) * NIVEL_TECNICA.REDUCCION_COSTE_POR_NIVEL);
}

export function multiplicadorTecnica(nivel: number): number {
  return 1 + (Math.max(1, nivel) - 1) * NIVEL_TECNICA.BONUS_POR_NIVEL;
}

export function crearEstadoTecnicas(desbloqueadas: readonly TecnicaId[] = []): Record<TecnicaId, EstadoTecnica> {
  const out = {} as Record<TecnicaId, EstadoTecnica>;
  for (const id of ORDEN_TECNICAS) {
    out[id] = { id, desbloqueada: desbloqueadas.includes(id), usos: 0, nivel: 1 };
  }
  return out;
}

export interface EstadoEquipoArcade {
  espiritu: number;
  tecnicas: Record<TecnicaId, EstadoTecnica>;
  /** Técnicas elegidas para el peloteo (se activan con la tecla de técnica). */
  equipadas: TecnicaId[];
  /** Técnica de saque elegida. */
  saqueEquipado: TecnicaId | null;
  /** Escudo de Muralla de Hielo activo (frena el próximo tiro rival). */
  escudoHielo: boolean;
}

export interface TecnicaEnVuelo {
  id: TecnicaId;
  equipo: 0 | 1;
  nivel: number;
  /** Tiempo de vuelo restante estimado (solo informativo). */
  edad: number;
  /** Multiplicador de potencia aplicado al golpe. */
  potencia: number;
  /** Si la técnica es Red Espejo, efecto de la técnica rival que refleja. */
  reflejoDe?: TecnicaId;
}

export class SistemaArcade {
  readonly equipos: [EstadoEquipoArcade, EstadoEquipoArcade];
  /** Técnica que viaja actualmente en la bola (o null si es un golpe normal). */
  enVuelo: TecnicaEnVuelo | null = null;
  /** Técnica pendiente de aplicar al próximo golpe (para saques). */
  pendienteSaque: { equipo: 0 | 1; id: TecnicaId } | null = null;

  constructor(opciones?: {
    humano?: readonly TecnicaId[];
    rival?: readonly TecnicaId[];
    equipadasHumano?: readonly TecnicaId[];
    equipadasRival?: readonly TecnicaId[];
    saqueHumano?: TecnicaId | null;
    saqueRival?: TecnicaId | null;
    espirituHumano?: number;
    espirituRival?: number;
  }) {
    const humano = opciones?.humano ?? ['meteoro_carmesi', 'serpiente_esmeralda', 'muralla_hielo'];
    const rival = opciones?.rival ?? [];
    const eqHumano = this.crearEquipo(
      humano,
      opciones?.equipadasHumano ?? humano.filter((id) => TECNICAS[id].categoria !== 'saque'),
      opciones?.saqueHumano ?? humano.find((id) => TECNICAS[id].categoria === 'saque') ?? null,
      opciones?.espirituHumano ?? ESPIRITU.INICIAL_HUMANO,
    );
    const eqRival = this.crearEquipo(
      rival,
      opciones?.equipadasRival ?? rival.filter((id) => TECNICAS[id].categoria !== 'saque'),
      opciones?.saqueRival ?? rival.find((id) => TECNICAS[id].categoria === 'saque') ?? null,
      opciones?.espirituRival ?? ESPIRITU.INICIAL_RIVAL,
    );
    this.equipos = [eqHumano, eqRival];
  }

  private crearEquipo(
    desbloqueadas: readonly TecnicaId[],
    equipadas: readonly TecnicaId[],
    saque: TecnicaId | null,
    espiritu: number,
  ): EstadoEquipoArcade {
    const tecnicas = crearEstadoTecnicas(desbloqueadas);
    const equipadasValidas = equipadas.filter((id) => tecnicas[id].desbloqueada);
    return {
      espiritu: Math.max(0, Math.min(ESPIRITU.MAX, espiritu)),
      tecnicas,
      equipadas: equipadasValidas.length > 0 ? [...equipadasValidas] : [],
      saqueEquipado: saque && tecnicas[saque]?.desbloqueada ? saque : null,
      escudoHielo: false,
    };
  }

  /** Añade espíritu al equipo (con tope en el máximo). Devuelve el nuevo valor. */
  ganarEspiritu(equipo: 0 | 1, cantidad: number): number {
    const eq = this.equipos[equipo];
    eq.espiritu = Math.max(0, Math.min(ESPIRITU.MAX, eq.espiritu + cantidad));
    return eq.espiritu;
  }

  /** ¿Puede el equipo activar esta técnica ahora mismo? */
  puedeActivar(equipo: 0 | 1, id: TecnicaId, categoria: CategoriaTecnica): boolean {
    const eq = this.equipos[equipo];
    const est = eq.tecnicas[id];
    if (!est?.desbloqueada) return false;
    if (TECNICAS[id].categoria !== categoria) return false;
    return eq.espiritu >= costeTecnica(id, est.nivel);
  }

  /** Descuenta el coste de espíritu. Devuelve el nivel con el que se lanzó. */
  consumir(equipo: 0 | 1, id: TecnicaId): number {
    const eq = this.equipos[equipo];
    const est = eq.tecnicas[id];
    const nivel = est.nivel;
    eq.espiritu = Math.max(0, eq.espiritu - costeTecnica(id, nivel));
    return nivel;
  }

  /** Registra un uso: la técnica evoluciona con la práctica. */
  registrarUso(equipo: 0 | 1, id: TecnicaId): { nivel: number; subioNivel: boolean } {
    const est = this.equipos[equipo].tecnicas[id];
    est.usos += 1;
    const nivelAnterior = est.nivel;
    est.nivel = nivelPorUsos(est.usos);
    return { nivel: est.nivel, subioNivel: est.nivel > nivelAnterior };
  }

  /** Cambia la técnica activa del peloteo para un equipo. */
  equipar(equipo: 0 | 1, id: TecnicaId): boolean {
    const eq = this.equipos[equipo];
    if (!eq.tecnicas[id]?.desbloqueada) return false;
    if (TECNICAS[id].categoria === 'saque') {
      eq.saqueEquipado = id;
      return true;
    }
    if (!eq.equipadas.includes(id)) eq.equipadas.push(id);
    return true;
  }

  desbloquear(equipo: 0 | 1, id: TecnicaId): void {
    const eq = this.equipos[equipo];
    eq.tecnicas[id].desbloqueada = true;
    if (TECNICAS[id].categoria === 'saque') {
      eq.saqueEquipado = id;
    } else if (!eq.equipadas.includes(id)) {
      eq.equipadas.push(id);
    }
  }

  /** Dispara una técnica de peloteo equipada y devuelve su definición. */
  activarPeloteo(
    equipo: 0 | 1,
    id: TecnicaId,
  ): { ok: boolean; nivel: number; potencia: number } {
    const est = this.equipos[equipo].tecnicas[id];
    if (!est?.desbloqueada) return { ok: false, nivel: 1, potencia: 1 };
    const coste = costeTecnica(id, est.nivel);
    if (this.equipos[equipo].espiritu < coste) return { ok: false, nivel: est.nivel, potencia: 1 };
    const nivel = this.consumir(equipo, id);
    const potencia = multiplicadorTecnica(nivel);
    return { ok: true, nivel, potencia };
  }

  /** Fija la técnica en vuelo y aplica el escudo de hielo si corresponde. */
  lanzarEnVuelo(tecnica: TecnicaEnVuelo): { neutralizada: boolean } {
    const rival = tecnica.equipo === 0 ? 1 : 0;
    if (this.equipos[rival].escudoHielo) {
      this.equipos[rival].escudoHielo = false;
      // La Muralla de Hielo neutraliza el efecto del tiro rival.
      this.enVuelo = null;
      return { neutralizada: true };
    }
    if (tecnica.id === 'muralla_hielo') {
      this.equipos[tecnica.equipo].escudoHielo = true;
    }
    this.enVuelo = tecnica;
    return { neutralizada: false };
  }
}

/* ==================== CHOQUE DE TÉCNICAS ==================== */

export interface EstadoChoque {
  activo: boolean;
  tiempo: number;
  duracion: number;
  /** Técnica del atacante (la que viajaba en la bola). */
  atacante: { equipo: 0 | 1; id: TecnicaId; elemento: Elemento; nivel: number };
  /** Técnica del defensor que responde. */
  defensor: { equipo: 0 | 1; id: TecnicaId; elemento: Elemento; nivel: number };
  /** Progreso 0..1 del equipo del jugador humano y del rival. */
  progreso: [number, number];
  /** Ventaja elemental aplicada (-1, 0 o 1) desde el punto de vista del defensor. */
  ventajaDefensor: -1 | 0 | 1;
  pulsacionesHumano: number;
  resultado: 0 | 1 | null;
  resuelto: boolean;
}

/**
 * Minijuego de pulsación del choque de técnicas.
 * El humano (equipo 0) gana pulsando rápido antes que la IA; la ventaja elemental
 * y el nivel modulan la velocidad de llenado.
 */
export class ChoqueTecnicas {
  readonly estado: EstadoChoque;
  private readonly dificultadRival: number;

  constructor(params: {
    atacante: { equipo: 0 | 1; id: TecnicaId; nivel: number; potencia: number };
    defensor: { equipo: 0 | 1; id: TecnicaId; nivel: number; potencia: number };
    /** Velocidad de llenado de la IA (0.28 fácil, 0.42 normal, 0.58 leyenda). */
    velocidadIA?: number;
    duracion?: number;
  }) {
    const atkEl = TECNICAS[params.atacante.id].elemento;
    const defEl = TECNICAS[params.defensor.id].elemento;
    const ventaja = ventajaElemental(defEl, atkEl);
    this.dificultadRival = params.velocidadIA ?? 0.4;
    this.estado = {
      activo: true,
      tiempo: 0,
      duracion: params.duracion ?? 2.6,
      atacante: {
        equipo: params.atacante.equipo,
        id: params.atacante.id,
        elemento: atkEl,
        nivel: params.atacante.nivel,
      },
      defensor: {
        equipo: params.defensor.equipo,
        id: params.defensor.id,
        elemento: defEl,
        nivel: params.defensor.nivel,
      },
      progreso: [0, 0],
      ventajaDefensor: ventaja,
      pulsacionesHumano: 0,
      resultado: null,
      resuelto: false,
    };
    this._potenciaDefensor = params.defensor.potencia;
    this._potenciaAtacante = params.atacante.potencia;
  }

  private readonly _potenciaDefensor: number;
  private readonly _potenciaAtacante: number;

  /** El humano pulsa: suma progreso a su equipo (el que sea el humano, equipo 0). */
  pulsarHumano(): void {
    const e = this.estado;
    if (!e.activo || e.resuelto) return;
    e.pulsacionesHumano += 1;
    // El humano siempre controla al equipo 0.
    const esDefensor = e.defensor.equipo === 0;
    const bonus =
      esDefensor && e.ventajaDefensor > 0
        ? 1.28
        : !esDefensor && e.ventajaDefensor < 0
          ? 1.28
          : esDefensor && e.ventajaDefensor < 0
            ? 0.82
            : !esDefensor && e.ventajaDefensor > 0
              ? 0.82
              : 1;
    const nivelHumano = esDefensor ? e.defensor.nivel : e.atacante.nivel;
    const incremento = 0.058 * bonus * multiplicadorTecnica(nivelHumano);
    e.progreso[0] = Math.min(1, e.progreso[0] + incremento);
    this.comprobarFinal();
  }

  /** Avanza el minijuego. `dt` en segundos. Devuelve true si sigue activo. */
  actualizar(dt: number): boolean {
    const e = this.estado;
    if (!e.activo || e.resuelto) return false;
    e.tiempo += dt;
    const esRivalDefensor = e.defensor.equipo === 1;
    const bonusRival =
      esRivalDefensor && e.ventajaDefensor > 0
        ? 1.25
        : !esRivalDefensor && e.ventajaDefensor < 0
          ? 1.25
          : esRivalDefensor && e.ventajaDefensor < 0
            ? 0.84
            : !esRivalDefensor && e.ventajaDefensor > 0
              ? 0.84
              : 1;
    const nivelRival = esRivalDefensor ? e.defensor.nivel : e.atacante.nivel;
    const potenciaRival = esRivalDefensor ? this._potenciaDefensor : this._potenciaAtacante;
    const ritmo =
      this.dificultadRival * bonusRival * multiplicadorTecnica(nivelRival) * potenciaRival;
    e.progreso[1] = Math.min(1, e.progreso[1] + ritmo * dt);
    this.comprobarFinal();
    if (!e.resuelto && e.tiempo >= e.duracion) {
      e.resultado = e.progreso[0] >= e.progreso[1] ? 0 : 1;
      e.resuelto = true;
      e.activo = false;
    }
    return e.activo;
  }

  private comprobarFinal(): void {
    const e = this.estado;
    if (e.resuelto) return;
    if (e.progreso[0] >= 1) {
      e.resultado = 0;
      e.resuelto = true;
      e.activo = false;
    } else if (e.progreso[1] >= 1) {
      e.resultado = 1;
      e.resuelto = true;
      e.activo = false;
    }
  }
}
