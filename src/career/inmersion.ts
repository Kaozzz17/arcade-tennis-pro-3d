/**
 * Carrera Inmersiva: hub diegético (casa/habitación), relaciones con consecuencias,
 * economía de gira, cuerpo y mente, mundo vivo y legado. Lógica pura (sin DOM).
 */
import type { SurfaceId } from '../types/game';
import type { TecnicaId } from '../engine/arcade';

export interface RelacionesInmersion {
  entrenador: number;
  familia: number;
  mejorAmigo: number;
  rival: number;
  prensa: number;
}

export interface MensajeMovil {
  id: string;
  de: 'entrenador' | 'familia' | 'amigo' | 'rival' | 'prensa' | 'patrocinador' | 'club';
  texto: string;
  leido: boolean;
  semana: number;
}

export interface Trofeo {
  id: string;
  titulo: string;
  torneo: string;
  superficie: SurfaceId;
  semana: number;
}

export interface Patrocinio {
  id: string;
  nombre: string;
  lema: string;
  exigencia: string;
  tipoExigencia: 'victorias' | 'torneo' | 'confianza';
  objetivo: number;
  pagoSemanal: number;
  progreso: number;
  activo: boolean;
  incumplido: boolean;
}

export interface NoticiaMundo {
  semana: number;
  titular: string;
  tipo: 'ascenso' | 'caida' | 'lesion' | 'retiro' | 'promesa';
}

export interface PortadaPeriodico {
  semana: number;
  titular: string;
  sumario: string;
  veredicto: 'elogio' | 'critica' | 'neutral';
}

export interface PostRedSocial {
  usuario: string;
  texto: string;
  likes: number;
  tono: 'fan' | 'critico' | 'prensa' | 'rival';
}

export interface Legado {
  retirado: boolean;
  sucesorNombre: string;
  tecnicaHeredada: TecnicaId;
  palmares: number;
  semanaRetiro: number;
}

export interface EstadoInmersion {
  version: 1;
  nombre: string;
  semana: number;
  relaciones: RelacionesInmersion;
  dinero: number;
  billetes: number;
  hotelNivel: number;
  patrocinios: Patrocinio[];
  cuerpo: {
    fatiga: number;
    molestias: number;
    confianza: number;
    nervios: number;
  };
  mensajes: MensajeMovil[];
  trofeos: Trofeo[];
  armario: {
    equipaciones: Array<{ nombre: string; color: string; detalle: string }>;
    equipada: number;
  };
  noticias: NoticiaMundo[];
  portadas: PortadaPeriodico[];
  legado: Legado | null;
}

export const CATALOGO_PATROCINIOS: ReadonlyArray<Omit<Patrocinio, 'progreso' | 'activo' | 'incumplido'>> = [
  {
    id: 'pat_raqueta_norte',
    nombre: 'Raqueta Norte',
    lema: 'Potencia artesanal',
    exigencia: 'Gana 3 partidos seguidos en el circuito',
    tipoExigencia: 'victorias',
    objetivo: 3,
    pagoSemanal: 240,
  },
  {
    id: 'pat_bebida_ace',
    nombre: 'Bebida Ace',
    lema: 'Energía de campeón',
    exigencia: 'Mantén la confianza por encima de 60',
    tipoExigencia: 'confianza',
    objetivo: 60,
    pagoSemanal: 180,
  },
  {
    id: 'pat_reloj_tempo',
    nombre: 'Relojes Tempo',
    lema: 'Cada punto cuenta',
    exigencia: 'Gana un torneo ATP 250 o superior',
    tipoExigencia: 'torneo',
    objetivo: 1,
    pagoSemanal: 360,
  },
];

export const SEGUROS = {
  COSTE_SUELDO_EQUIPO: 160,
  COSTE_VIAJE_DINERO: 90,
  COSTE_BILLETE: 130,
  HOTELES: [
    { nivel: 0, nombre: 'Casa / pensión del club', coste: 0, alivioFatiga: 12, confianza: 0 },
    { nivel: 1, nombre: 'Hotel de carretera', coste: 120, alivioFatiga: 24, confianza: 2 },
    { nivel: 2, nombre: 'Hotel 4 estrellas', coste: 260, alivioFatiga: 36, confianza: 4 },
    { nivel: 3, nombre: 'Suite del torneo', coste: 460, alivioFatiga: 46, confianza: 7 },
  ],
  PREMIO_PARTIDO_GANADO: 420,
  PREMIO_TORNEO_GANADO: 1400,
} as const;

export const EQUIPACIONES_INICIALES = [
  { nombre: 'Local · Relámpago', color: '#a3e635', detalle: 'Diseño del club del barrio' },
  { nombre: 'Visitante · Noche', color: '#38bdf8', detalle: 'Ideal para pistas rápidas' },
  { nombre: 'Gala · Leyenda', color: '#fbbf24', detalle: 'Inspirada en la raqueta rota' },
];

function limitar(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function rngSemilla(semilla: number): () => number {
  let estado = semilla >>> 0 || 1;
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function crearEstadoInmersion(nombre: string): EstadoInmersion {
  const n = nombre.trim() || 'ALEX VEGA';
  return {
    version: 1,
    nombre: n,
    semana: 1,
    relaciones: { entrenador: 45, familia: 60, mejorAmigo: 40, rival: 35, prensa: 40 },
    dinero: 1200,
    billetes: 2,
    hotelNivel: 0,
    patrocinios: [],
    cuerpo: { fatiga: 15, molestias: 5, confianza: 55, nervios: 30 },
    mensajes: [
      { id: 'm_bienvenida', de: 'club', texto: '¡Bienvenido a tu primer año en el circuito! El club cuenta contigo.', leido: false, semana: 1 },
      { id: 'm_familia_1', de: 'familia', texto: 'Cuelga una foto tuya en la vitrina cuando ganes el primero. ¡Estamos muy orgullosos!', leido: false, semana: 1 },
    ],
    trofeos: [],
    armario: { equipaciones: EQUIPACIONES_INICIALES.map((e) => ({ ...e })), equipada: 0 },
    noticias: [],
    portadas: [],
    legado: null,
  };
}

function clonar(estado: EstadoInmersion): EstadoInmersion {
  return {
    ...estado,
    relaciones: { ...estado.relaciones },
    cuerpo: { ...estado.cuerpo },
    patrocinios: estado.patrocinios.map((p) => ({ ...p })),
    mensajes: estado.mensajes.map((m) => ({ ...m })),
    trofeos: estado.trofeos.map((t) => ({ ...t })),
    armario: { ...estado.armario, equipaciones: estado.armario.equipaciones.map((e) => ({ ...e })) },
    noticias: estado.noticias.map((n) => ({ ...n })),
    portadas: estado.portadas.map((p) => ({ ...p })),
    legado: estado.legado ? { ...estado.legado } : null,
  };
}

export function mensajeNoLeidos(estado: EstadoInmersion): number {
  return estado.mensajes.filter((m) => !m.leido).length;
}

export function marcarMensajeLeido(estado: EstadoInmersion, id: string): EstadoInmersion {
  const copia = clonar(estado);
  const m = copia.mensajes.find((x) => x.id === id);
  if (m) m.leido = true;
  return copia;
}

/** Rueda de prensa: tres estilos de respuesta con consecuencias en relaciones. */
export function responderPrensa(
  estado: EstadoInmersion,
  estilo: 'humilde' | 'seguro' | 'rebelde',
): { estado: EstadoInmersion; titular: string; efecto: string } {
  const copia = clonar(estado);
  let titular: string;
  let efecto: string;
  if (estilo === 'humilde') {
    copia.relaciones.prensa = limitar(copia.relaciones.prensa + 8, 0, 100);
    copia.relaciones.rival = limitar(copia.relaciones.rival + 5, 0, 100);
    copia.relaciones.entrenador = limitar(copia.relaciones.entrenador + 4, 0, 100);
    copia.cuerpo.confianza = limitar(copia.cuerpo.confianza + 3, 0, 100);
    titular = '«El equipo y el club son los verdaderos protagonistas»';
    efecto = 'Prensa +8 · Rival +5 · Entrenador +4';
  } else if (estilo === 'seguro') {
    copia.relaciones.prensa = limitar(copia.relaciones.prensa + 4, 0, 100);
    copia.relaciones.rival = limitar(copia.relaciones.rival - 5, 0, 100);
    copia.cuerpo.confianza = limitar(copia.cuerpo.confianza + 8, 0, 100);
    copia.cuerpo.nervios = limitar(copia.cuerpo.nervios + 4, 0, 100);
    titular = '«No he venido a participar: he venido a ganar»';
    efecto = 'Prensa +4 · Confianza +8 · Rival −5';
  } else {
    copia.relaciones.prensa = limitar(copia.relaciones.prensa - 8, 0, 100);
    copia.relaciones.rival = limitar(copia.relaciones.rival + 10, 0, 100);
    copia.relaciones.entrenador = limitar(copia.relaciones.entrenador - 4, 0, 100);
    copia.cuerpo.confianza = limitar(copia.cuerpo.confianza + 5, 0, 100);
    titular = '«Que se preparen: voy a por todos»';
    efecto = 'Rival +10 · Confianza +5 · Prensa −8';
  }
  copia.portadas.unshift({ semana: copia.semana, titular, sumario: 'Rueda de prensa tras el partido', veredicto: estilo === 'humilde' ? 'elogio' : estilo === 'seguro' ? 'neutral' : 'critica' });
  if (copia.portadas.length > 8) copia.portadas.pop();
  return { estado: copia, titular, efecto };
}

export interface ResultadoPartidoInmersion {
  won: boolean;
  rivalNombre: string;
  torneo: string;
  marcador: string;
  superficie: SurfaceId;
  /** true si el partido cierra un torneo (final). */
  esFinalTorneo: boolean;
}

export interface PostPartidoGenerado {
  estado: EstadoInmersion;
  portada: PortadaPeriodico;
  redes: PostRedSocial[];
  premio: number;
  patrociniosCumplidos: string[];
  mensajeRival: string;
}

/** Genera portada de periódico, redes ficticias y reparto económico tras un partido. */
export function generarPostPartido(
  estado: EstadoInmersion,
  res: ResultadoPartidoInmersion,
): PostPartidoGenerado {
  const copia = clonar(estado);
  const nombre = copia.nombre.toUpperCase();
  const rng = rngSemilla((copia.semana * 7919 + (res.won ? 17 : 3)) >>> 0);
  let premio = res.won ? SEGUROS.PREMIO_PARTIDO_GANADO : 90;
  if (res.won && res.esFinalTorneo) premio += SEGUROS.PREMIO_TORNEO_GANADO;
  copia.dinero += premio;

  // Cuerpo y mente.
  copia.cuerpo.fatiga = limitar(copia.cuerpo.fatiga + (res.esFinalTorneo ? 26 : 16), 0, 100);
  copia.cuerpo.molestias = limitar(copia.cuerpo.molestias + (res.esFinalTorneo ? 12 : 6), 0, 100);
  copia.cuerpo.confianza = limitar(copia.cuerpo.confianza + (res.won ? 9 : -7), 0, 100);
  copia.cuerpo.nervios = limitar(copia.cuerpo.nervios + (res.esFinalTorneo ? -4 : 2), 0, 100);

  // Relaciones.
  if (res.won) {
    copia.relaciones.entrenador = limitar(copia.relaciones.entrenador + 5, 0, 100);
    copia.relaciones.mejorAmigo = limitar(copia.relaciones.mejorAmigo + 4, 0, 100);
    copia.relaciones.familia = limitar(copia.relaciones.familia + 5, 0, 100);
    copia.relaciones.rival = limitar(copia.relaciones.rival + 2, 0, 100);
  } else {
    copia.relaciones.entrenador = limitar(copia.relaciones.entrenador - 2, 0, 100);
    copia.relaciones.familia = limitar(copia.relaciones.familia + 2, 0, 100);
    copia.relaciones.rival = limitar(copia.relaciones.rival + 4, 0, 100);
  }

  // Patrocinios: progreso y pago semanal.
  const patrociniosCumplidos: string[] = [];
  for (const p of copia.patrocinios) {
    if (!p.activo) continue;
    if (p.tipoExigencia === 'victorias' && res.won) p.progreso += 1;
    if (p.tipoExigencia === 'torneo' && res.won && res.esFinalTorneo) p.progreso += 1;
    if (p.tipoExigencia === 'confianza') p.progreso = copia.cuerpo.confianza;
    if (p.progreso >= p.objetivo) {
      patrociniosCumplidos.push(p.nombre);
      copia.dinero += Math.round(p.pagoSemanal * 1.5);
      p.activo = false;
    }
  }

  // Portada de periódico.
  const veredicto: PortadaPeriodico['veredicto'] =
    res.won && res.esFinalTorneo ? 'elogio' : res.won ? (copia.relaciones.prensa >= 45 ? 'elogio' : 'neutral') : copia.relaciones.prensa < 35 ? 'critica' : 'neutral';
  const titularesGanar = [
    `${nombre} SONRÍE EN ${res.torneo.toUpperCase()}: ${res.marcador}`,
    `EL HEREDERO RESPONDE: VICTORIA ANTE ${res.rivalNombre.toUpperCase()}`,
    `${nombre} CONQUISTA ${res.torneo.toUpperCase()} Y EL PÚBLICO SE RINDE`,
  ];
  const titularesPerder = [
    `${nombre} TROPIEZA ANTE ${res.rivalNombre.toUpperCase()} (${res.marcador})`,
    `DURO REVÉS PARA ${nombre} EN ${res.torneo.toUpperCase()}`,
    `¿DEMASIADA PRESIÓN? ${res.rivalNombre.toUpperCase()} SUPERA A ${nombre}`,
  ];
  const lista = res.won ? titularesGanar : titularesPerder;
  const titular = lista[Math.floor(rng() * lista.length)] ?? lista[0]!;
  const portada: PortadaPeriodico = {
    semana: copia.semana,
    titular,
    sumario: res.won
      ? res.esFinalTorneo
        ? `Título en ${res.torneo} (${res.superficie}) y premio de ${premio} €. El circuito empieza a hablar de ${nombre}.`
        : `Victoria sólida en ${res.torneo} (${res.superficie}) ante ${res.rivalNombre}. Suma ${premio} € a la caja de gira.`
      : `Derrota en ${res.torneo} ante ${res.rivalNombre}. La gira continúa: ${premio} € de consolación y lecciones por aprender.`,
    veredicto: res.won && res.esFinalTorneo ? 'elogio' : veredicto,
  };
  copia.portadas.unshift(portada);
  if (copia.portadas.length > 8) copia.portadas.pop();

  // Trofeo si se gana un torneo.
  if (res.won && res.esFinalTorneo) {
    copia.trofeos.unshift({
      id: `trofeo_${copia.semana}_${copia.trofeos.length}`,
      titulo: `${res.torneo} · Campeón`,
      torneo: res.torneo,
      superficie: res.superficie,
      semana: copia.semana,
    });
    copia.relaciones.prensa = limitar(copia.relaciones.prensa + 8, 0, 100);
  }

  // Redes sociales ficticias.
  const redes: PostRedSocial[] = [
    {
      usuario: '@clubrelampago',
      texto: res.won
        ? `¡${nombre} nos vuelve a hacer soñar! El club entero celebrándolo. 💚🎾`
        : `Cabeza alta, ${nombre}. El club está contigo hasta el último set. 💚`,
      likes: Math.round(120 + rng() * 900),
      tono: 'fan',
    },
    {
      usuario: '@tenis_al_dia',
      texto: res.won
        ? `Análisis: ${nombre} ganó los puntos largos y sacó adelante el encuentro. ¿Nueva promesa del circuito?`
        : `${res.rivalNombre} supo castigar los errores no forzados de ${nombre}. Habrá revancha.`,
      likes: Math.round(80 + rng() * 500),
      tono: 'prensa',
    },
    {
      usuario: `@${res.rivalNombre.toLowerCase().replace(/[^a-z0-9]/g, '')}_fan`,
      texto: res.won
        ? `Nos ha dolido, pero hay que reconocer que juega bonito. Nos vemos en la próxima.`
        : `¡Gran victoria! Aunque ${nombre} nos ha hecho sudar hasta el último punto.`,
      likes: Math.round(50 + rng() * 400),
      tono: 'rival',
    },
    {
      usuario: '@fan_numero_1',
      texto: copia.relaciones.prensa < 35
        ? `La prensa exagera. ${nombre} tiene carácter y eso también se entrena.`
        : `¡Qué manera de competir! Este chico va a dar que hablar.`,
      likes: Math.round(30 + rng() * 250),
      tono: 'critico',
    },
  ];

  // Mensaje del rival.
  const mensajeRival = res.won
    ? `${nombre}, buena victoria. La próxima vez no te lo pondré tan fácil.`
    : `${nombre}, hoy me llevo yo el punto. Sigue entrenando, quiero revanchas duras.`;
  copia.mensajes.unshift({
    id: `m_rival_${copia.semana}_${copia.mensajes.length}`,
    de: 'rival',
    texto: mensajeRival,
    leido: false,
    semana: copia.semana,
  });
  if (copia.mensajes.length > 30) copia.mensajes.pop();

  return { estado: copia, portada, redes, premio, patrociniosCumplidos, mensajeRival };
}

/** Calentamiento jugable previo al partido (calidad 0..1): ajusta cuerpo y mente. */
export function aplicarCalentamiento(
  estado: EstadoInmersion,
  calidad: number,
): { estado: EstadoInmersion; bonusConfianza: number; texto: string } {
  const copia = clonar(estado);
  const q = limitar(calidad, 0, 1);
  copia.cuerpo.fatiga = limitar(copia.cuerpo.fatiga - 4 + q * 4, 0, 100);
  copia.cuerpo.molestias = limitar(copia.cuerpo.molestias - 2 + q * 1, 0, 100);
  const bonusConfianza = Math.round(q * 12);
  copia.cuerpo.confianza = limitar(copia.cuerpo.confianza + bonusConfianza, 0, 100);
  copia.cuerpo.nervios = limitar(copia.cuerpo.nervios - Math.round(q * 8), 0, 100);
  const texto =
    q >= 0.75
      ? 'Calentamiento impecable: llegas a la pista con el cuerpo suelto y la mente afilada.'
      : q >= 0.4
        ? 'Buen calentamiento: los nervios bajan y el ritmo de bola aparece.'
        : 'Calentamiento flojo: las piernas pesan un poco al entrar a pista.';
  return { estado: copia, bonusConfianza, texto };
}

/** Coste del viaje al torneo: consume billete o dinero. */
export function pagarViaje(estado: EstadoInmersion): { estado: EstadoInmersion; ok: boolean; detalle: string } {
  const copia = clonar(estado);
  if (copia.billetes > 0) {
    copia.billetes -= 1;
    return { estado: copia, ok: true, detalle: 'Billete canjeado. Viaje de gira confirmado.' };
  }
  if (copia.dinero >= SEGUROS.COSTE_VIAJE_DINERO) {
    copia.dinero -= SEGUROS.COSTE_VIAJE_DINERO;
    return { estado: copia, ok: true, detalle: `Billete comprado por ${SEGUROS.COSTE_VIAJE_DINERO} €.` };
  }
  return { estado: copia, ok: false, detalle: 'Sin billetes ni dinero suficiente para viajar. Descansa una semana para cobrar la ayuda del club.' };
}

export function comprarBillete(estado: EstadoInmersion): { estado: EstadoInmersion; ok: boolean } {
  const copia = clonar(estado);
  if (copia.dinero < SEGUROS.COSTE_BILLETE) return { estado: copia, ok: false };
  copia.dinero -= SEGUROS.COSTE_BILLETE;
  copia.billetes += 1;
  return { estado: copia, ok: true };
}

export function reservarHotel(
  estado: EstadoInmersion,
  nivel: number,
): { estado: EstadoInmersion; ok: boolean; detalle: string } {
  const hotel = SEGUROS.HOTELES.find((h) => h.nivel === nivel) ?? SEGUROS.HOTELES[0]!;
  const copia = clonar(estado);
  if (copia.dinero < hotel.coste) {
    return { estado: copia, ok: false, detalle: 'No hay dinero suficiente para ese hotel.' };
  }
  copia.dinero -= hotel.coste;
  copia.hotelNivel = hotel.nivel;
  copia.cuerpo.fatiga = limitar(copia.cuerpo.fatiga - hotel.alivioFatiga, 0, 100);
  copia.cuerpo.molestias = limitar(copia.cuerpo.molestias - Math.round(hotel.alivioFatiga * 0.4), 0, 100);
  copia.cuerpo.confianza = limitar(copia.cuerpo.confianza + hotel.confianza, 0, 100);
  return { estado: copia, ok: true, detalle: `${hotel.nombre}: fatiga −${hotel.alivioFatiga}, confianza +${hotel.confianza}.` };
}

export function firmarPatrocinio(
  estado: EstadoInmersion,
  id: string,
): { estado: EstadoInmersion; ok: boolean; detalle: string } {
  const copia = clonar(estado);
  if (copia.patrocinios.some((p) => p.id === id && p.activo)) {
    return { estado: copia, ok: false, detalle: 'Ya tienes ese patrocinio activo.' };
  }
  const base = CATALOGO_PATROCINIOS.find((p) => p.id === id);
  if (!base) return { estado: copia, ok: false, detalle: 'Patrocinador no disponible.' };
  if (copia.relaciones.prensa < 30 && base.tipoExigencia === 'torneo') {
    return { estado: copia, ok: false, detalle: 'Los patrocinadores grandes no firman a alguien con mala prensa.' };
  }
  const existente = copia.patrocinios.find((p) => p.id === id);
  if (existente) {
    existente.activo = true;
    existente.incumplido = false;
    existente.progreso = base.tipoExigencia === 'confianza' ? copia.cuerpo.confianza : 0;
  } else {
    copia.patrocinios.push({
      ...base,
      progreso: base.tipoExigencia === 'confianza' ? copia.cuerpo.confianza : 0,
      activo: true,
      incumplido: false,
    });
  }
  copia.mensajes.unshift({
    id: `m_pat_${id}_${copia.mensajes.length}`,
    de: 'patrocinador',
    texto: `${base.nombre}: bienvenido al equipo. Exigencia: ${base.exigencia}. Pago semanal: ${base.pagoSemanal} €.`,
    leido: false,
    semana: copia.semana,
  });
  return { estado: copia, ok: true, detalle: `Patrocinio firmado con ${base.nombre}.` };
}

export function cambiarEquipacion(estado: EstadoInmersion, indice: number): EstadoInmersion {
  const copia = clonar(estado);
  copia.armario.equipada = limitar(indice, 0, copia.armario.equipaciones.length - 1);
  return copia;
}

const NOTICIAS_ASCENSO = [
  'Lucas Ferran remonta dos sets y entra en el Top 40: «Voy a por el número uno».',
  'Mira Sokolova gana su tercer torneo del año y roza el récord de victorias consecutivas.',
  'El joven Dario Ponce sorprende a todos con un título en tierra batida.',
];
const NOTICIAS_CAIDA = [
  'El excampeón Iván Duvak cae en primera ronda por tercera vez esta temporada.',
  'La prensa cuestiona la preparación física de Hana Mori tras su última derrota.',
];
const NOTICIAS_LESION = [
  'Tobillo maltrecho: Bruno Salas causa baja indefinida por una rotura de ligamentos.',
  'Sasha Kim se retira entre lágrimas de su último torneo por una lesión de muñeca.',
];
const NOTICIAS_RETIRO = [
  'La veterana Elena Costa anuncia su retiro tras 18 temporadas y seis Grand Slams.',
  'El histórico capitán del circuito, Marco Ferri, cuelga la raqueta a los 36 años.',
];
const NOTICIAS_PROMESA = [
  'Promesa del circuito: la academia del norte presenta a un juvenil de 17 años con un saque de 210 km/h.',
  'Una promesa del tenis de barrio firma su primer contrato profesional: «Entrenaba en una pista sin red».',
];

/** Mundo vivo: cada semana otros jugadores suben, bajan, se lesionan, se retiran o aparecen promesas. */
export function simularMundoVivo(estado: EstadoInmersion, semana: number): { estado: EstadoInmersion; noticias: NoticiaMundo[] } {
  const copia = clonar(estado);
  const rng = rngSemilla((semana * 2654435761) >>> 0);
  const tipos: NoticiaMundo['tipo'][] = ['ascenso', 'caida', 'lesion', 'retiro', 'promesa'];
  const cantidad = 2 + Math.floor(rng() * 2);
  const nuevas: NoticiaMundo[] = [];
  for (let i = 0; i < cantidad; i += 1) {
    const tipo = tipos[Math.floor(rng() * tipos.length)] ?? 'ascenso';
    const pool =
      tipo === 'ascenso'
        ? NOTICIAS_ASCENSO
        : tipo === 'caida'
          ? NOTICIAS_CAIDA
          : tipo === 'lesion'
            ? NOTICIAS_LESION
            : tipo === 'retiro'
              ? NOTICIAS_RETIRO
              : NOTICIAS_PROMESA;
    const titular = pool[Math.floor(rng() * pool.length)] ?? pool[0]!;
    nuevas.push({ semana, titular, tipo });
  }
  copia.noticias = [...nuevas, ...copia.noticias].slice(0, 14);
  return { estado: copia, noticias: nuevas };
}

/** Avance de semana en la vida del tenista: sueldo del equipo, patrocinios, descanso y mundo vivo. */
export function avanzarSemanaInmersion(
  estado: EstadoInmersion,
  opciones?: { descansar?: boolean },
): { estado: EstadoInmersion; resumen: string[]; noticias: NoticiaMundo[] } {
  let copia = clonar(estado);
  copia.semana += 1;
  const resumen: string[] = [];

  // Sueldo del equipo.
  const sueldo = copia.relaciones.entrenador >= 50 ? SEGUROS.COSTE_SUELDO_EQUIPO : Math.round(SEGUROS.COSTE_SUELDO_EQUIPO * 0.7);
  copia.dinero = Math.max(0, copia.dinero - sueldo);
  resumen.push(`Sueldo del equipo: −${sueldo} €`);

  // Patrocinios activos: pagan una parte semanal y pueden incumplirse.
  for (const p of copia.patrocinios) {
    if (!p.activo) continue;
    const pago = Math.round(p.pagoSemanal * 0.35);
    copia.dinero += pago;
    resumen.push(`${p.nombre}: +${pago} €`);
    if (p.tipoExigencia === 'victorias' && p.progreso === 0) {
      p.incumplido = true;
      copia.relaciones.prensa = limitar(copia.relaciones.prensa - 3, 0, 100);
    }
  }

  // Ayuda del club si la caja está vacía.
  if (copia.dinero < 100) {
    copia.dinero += 180;
    copia.relaciones.familia = limitar(copia.relaciones.familia + 2, 0, 100);
    resumen.push('Ayuda del club y la familia: +180 €');
  }

  // Cuerpo y mente.
  const descanso = opciones?.descansar ?? true;
  copia.cuerpo.fatiga = limitar(copia.cuerpo.fatiga - (descanso ? 28 : 14), 0, 100);
  copia.cuerpo.molestias = limitar(copia.cuerpo.molestias - (descanso ? 14 : 6), 0, 100);
  copia.cuerpo.nervios = limitar(copia.cuerpo.nervios - 6, 0, 100);
  if (descanso) copia.cuerpo.confianza = limitar(copia.cuerpo.confianza + 1, 0, 100);

  // Mensajes de familia/amigo según relaciones.
  if (copia.relaciones.familia >= 55 && copia.semana % 3 === 0) {
    copia.mensajes.unshift({
      id: `m_familia_${copia.semana}`,
      de: 'familia',
      texto: '¡No te olvides de comer bien y dormir! Te vemos en la tele el domingo.',
      leido: false,
      semana: copia.semana,
    });
  }
  if (copia.relaciones.mejorAmigo >= 50 && copia.semana % 4 === 1) {
    copia.mensajes.unshift({
      id: `m_amigo_${copia.semana}`,
      de: 'amigo',
      texto: '¿Cuándo volvemos a entrenar juntos? Tengo ganas de revancha.',
      leido: false,
      semana: copia.semana,
    });
  }
  if (copia.relaciones.rival >= 60 && copia.semana % 3 === 1) {
    copia.mensajes.unshift({
      id: `m_rival_amistoso_${copia.semana}`,
      de: 'rival',
      texto: 'Oye, he visto tu último partido. ¿Te apetece una exhibición benéfica para el club?',
      leido: false,
      semana: copia.semana,
    });
  }
  if (copia.mensajes.length > 30) copia.mensajes.splice(30);

  const mundo = simularMundoVivo(copia, copia.semana);
  const { estado: conNoticias, noticias } = mundo;
  copia = conNoticias;
  return { estado: copia, resumen, noticias };
}

/** ¿Puede retirarse ya? (Al menos 2 trofeos o semana 8 en adelante). */
export function puedeRetirarse(estado: EstadoInmersion): boolean {
  return estado.trofeos.length >= 2 || estado.semana >= 8;
}

/** Legado: al retirarte eliges sucesor y técnica heredada. */
export function iniciarLegado(
  estado: EstadoInmersion,
  sucesorNombre: string,
  tecnicaHeredada: TecnicaId,
): { estado: EstadoInmersion; ok: boolean; detalle: string } {
  const copia = clonar(estado);
  const nombre = sucesorNombre.trim();
  if (nombre.length < 2) return { estado: copia, ok: false, detalle: 'Escribe el nombre de tu sucesor.' };
  if (!puedeRetirarse(copia)) {
    return { estado: copia, ok: false, detalle: 'Aún no es momento de retirarse: gana al menos 2 trofeos o llega a la semana 8.' };
  }
  copia.legado = {
    retirado: true,
    sucesorNombre: nombre.toUpperCase(),
    tecnicaHeredada,
    palmares: copia.trofeos.length,
    semanaRetiro: copia.semana,
  };
  copia.relaciones.familia = limitar(copia.relaciones.familia + 10, 0, 100);
  copia.relaciones.entrenador = limitar(copia.relaciones.entrenador + 8, 0, 100);
  return {
    estado: copia,
    ok: true,
    detalle: `${copia.nombre} se retira como leyenda del club. ${copia.legado.sucesorNombre} hereda la técnica ${tecnicaHeredada} y su legado (${copia.trofeos.length} trofeos).`,
  };
}
