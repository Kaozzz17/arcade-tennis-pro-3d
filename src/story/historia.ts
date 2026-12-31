/**
 * Modo Historia "EL ÚLTIMO SET": datos de capítulos, escenas, decisiones,
 * jefes con técnicas propias, misiones secundarias y finales alternativos.
 * Lógica pura (sin DOM).
 */
import type { AIStyle, DifficultyId, SurfaceId } from '../types/game';
import type { TecnicaId } from '../engine/arcade';

export type PersonajeId =
  | 'tu'
  | 'bruna'
  | 'mateo'
  | 'nora'
  | 'kaito'
  | 'akira'
  | 'vulkan'
  | 'leyenda'
  | 'prensa'
  | 'narrador';

export type Gesto = 'neutral' | 'feliz' | 'enfadado' | 'sorprendido' | 'triste' | 'serio';

export interface PersonajeDef {
  id: PersonajeId;
  nombre: string;
  rol: string;
  piel: string;
  pelo: string;
  ropa: string;
  acento: string;
  fondo: string;
  accesorio: 'ninguno' | 'gorra' | 'coleta' | 'gafas' | 'calvo' | 'barba' | 'casco' | 'mascara' | 'cinta';
}

export const PERSONAJES: Record<PersonajeId, PersonajeDef> = {
  tu: {
    id: 'tu',
    nombre: 'TÚ',
    rol: 'Heredero de la raqueta rota',
    piel: '#f0c8a0',
    pelo: '#2b1a12',
    ropa: '#a3e635',
    acento: '#ecfccb',
    fondo: '#14532d',
    accesorio: 'cinta',
  },
  bruna: {
    id: 'bruna',
    nombre: 'BRUNA',
    rol: 'Entrenadora gruñona del club',
    piel: '#d9a273',
    pelo: '#9ca3af',
    ropa: '#7f1d1d',
    acento: '#fca5a5',
    fondo: '#3b0a0a',
    accesorio: 'coleta',
  },
  mateo: {
    id: 'mateo',
    nombre: 'MATEO',
    rol: 'Compañero de dobles',
    piel: '#c98f63',
    pelo: '#111827',
    ropa: '#0ea5e9',
    acento: '#bae6fd',
    fondo: '#0c2a4a',
    accesorio: 'gorra',
  },
  nora: {
    id: 'nora',
    nombre: 'NORA',
    rol: 'Mecánica de raquetas',
    piel: '#8d5b38',
    pelo: '#7c2d12',
    ropa: '#f59e0b',
    acento: '#fde68a',
    fondo: '#3b2206',
    accesorio: 'gafas',
  },
  kaito: {
    id: 'kaito',
    nombre: 'KAITO',
    rol: 'Primer rival y futuro aliado',
    piel: '#e7b98f',
    pelo: '#1e3a8a',
    ropa: '#ef4444',
    acento: '#fecaca',
    fondo: '#3b0f16',
    accesorio: 'ninguno',
  },
  akira: {
    id: 'akira',
    nombre: 'DIRECTOR AKIRA',
    rol: 'Academia de élite',
    piel: '#e2c4a6',
    pelo: '#e5e7eb',
    ropa: '#1f2937',
    acento: '#e5e7eb',
    fondo: '#111827',
    accesorio: 'gafas',
  },
  vulkan: {
    id: 'vulkan',
    nombre: 'VULKAN',
    rol: 'Jugador máquina de la Academia',
    piel: '#c7a17b',
    pelo: '#0f172a',
    ropa: '#334155',
    acento: '#38bdf8',
    fondo: '#0b1220',
    accesorio: 'casco',
  },
  leyenda: {
    id: 'leyenda',
    nombre: 'LA LEYENDA',
    rol: 'El campeón que desapareció en plena final',
    piel: '#d6a77a',
    pelo: '#6b7280',
    ropa: '#f8fafc',
    acento: '#fde047',
    fondo: '#1e1b4b',
    accesorio: 'barba',
  },
  prensa: {
    id: 'prensa',
    nombre: 'PRENSA',
    rol: 'Periodistas del circuito',
    piel: '#e5b58d',
    pelo: '#3f3f46',
    ropa: '#475569',
    acento: '#cbd5e1',
    fondo: '#1e293b',
    accesorio: 'ninguno',
  },
  narrador: {
    id: 'narrador',
    nombre: 'NARRADOR',
    rol: '',
    piel: '#94a3b8',
    pelo: '#94a3b8',
    ropa: '#334155',
    acento: '#e2e8f0',
    fondo: '#0f172a',
    accesorio: 'mascara',
  },
};

export interface LineaDialogo {
  quien: PersonajeId;
  texto: string;
  gesto?: Gesto;
}

export interface OpcionDecision {
  texto: string;
  flag?: string;
  relaciones?: Partial<RelacionesHistoria>;
  tecnica?: TecnicaId;
  respuesta: string;
}

export interface DecisionHistoria {
  id: string;
  pregunta: string;
  opciones: OpcionDecision[];
}

export interface PartidoHistoria {
  rivalNombre: string;
  rivalPais: string;
  dificultad: DifficultyId;
  superficie: SurfaceId;
  formatoId: 'rapido' | 'pro';
  rivalTecnicas: TecnicaId[];
  /** Estilo del rival (jefe para los bosses con técnica). */
  estiloRival: AIStyle;
  titulo: string;
  subtitulo: string;
  /** Técnica que aprende el jugador al ganar (además de las recompensas de escena). */
  recompensaTecnica?: TecnicaId;
}

export interface EscenaHistoria {
  id: string;
  capitulo: number;
  titulo: string;
  fondo: 'club' | 'pista' | 'taller' | 'academia' | 'estadio' | 'hospital' | 'lluvia' | 'aula';
  lineas: LineaDialogo[];
  decision?: DecisionHistoria;
  partido?: PartidoHistoria;
  /** Escena a la que saltar si se pierde el partido (por defecto se reintenta). */
  escenaDerrota?: string;
  /** Al completar la escena (antes de pasar a la siguiente) se aplican estos efectos. */
  recompensa?: {
    flag?: string;
    tecnica?: TecnicaId;
    reclutar?: 'bruna' | 'mateo' | 'nora' | 'kaito';
    relaciones?: Partial<RelacionesHistoria>;
    misionCompletada?: string;
    final?: string;
  };
  /** Siguiente escena; 'FIN_CAPITULO' avanza de capítulo; 'FINAL' resuelve el final. */
  siguiente: string;
}

export interface RelacionesHistoria {
  bruna: number;
  mateo: number;
  nora: number;
  kaito: number;
  prensa: number;
  familia: number;
}

export interface MisionSecundaria {
  id: string;
  capitulo: number;
  titulo: string;
  descripcion: string;
  recompensa: string;
  tecnica?: TecnicaId;
  relaciones?: Partial<RelacionesHistoria>;
}

export interface EstadoHistoria {
  version: 1;
  nombreJugador: string;
  capitulo: number;
  escenaId: string;
  flags: Record<string, boolean>;
  relaciones: RelacionesHistoria;
  equipo: Array<'bruna' | 'mateo' | 'nora' | 'kaito'>;
  tecnicas: TecnicaId[];
  misionesCompletadas: string[];
  finalesVistos: string[];
  dinero: number;
}

export const CAPITULOS: Array<{ numero: number; titulo: string; subtitulo: string; inicio: string }> = [
  { numero: 1, titulo: 'El club del barrio', subtitulo: 'Aprende a jugar y reúne a tu equipo', inicio: 'c1_intro' },
  { numero: 2, titulo: 'Torneos regionales', subtitulo: 'Un rival que acabará siendo aliado', inicio: 'c2_intro' },
  { numero: 3, titulo: 'La Academia de élite', subtitulo: 'Jugadores entrenados como máquinas', inicio: 'c3_intro' },
  { numero: 4, titulo: 'Lesión y caída', subtitulo: 'La caída más dura y el regreso con una técnica nueva', inicio: 'c4_intro' },
  { numero: 5, titulo: 'El Último Set', subtitulo: 'La gran final contra la leyenda desaparecida', inicio: 'c5_intro' },
];

export const MISIONES_SECUNDARIAS: readonly MisionSecundaria[] = [
  {
    id: 'm1_raqueta',
    capitulo: 1,
    titulo: 'La raqueta rota',
    descripcion: 'Ayuda a Nora a restaurar la raqueta de la leyenda en el taller.',
    recompensa: 'Relación con Nora +12 · Técnica Muralla de Hielo',
    tecnica: 'muralla_hielo',
    relaciones: { nora: 12 },
  },
  {
    id: 'm2_lluvia',
    capitulo: 2,
    titulo: 'Entrenar bajo la lluvia',
    descripcion: 'Acepta el entrenamiento extra de Bruna antes del torneo regional.',
    recompensa: 'Relación con Bruna +10 · Técnica Paso Relámpago',
    tecnica: 'paso_relampago',
    relaciones: { bruna: 10 },
  },
  {
    id: 'm3_pergamino',
    capitulo: 3,
    titulo: 'El pergamino de la Academia',
    descripcion: 'Examina el archivo prohibido de la Academia de élite.',
    recompensa: 'Técnica Trueno Vertical',
    tecnica: 'trueno_vertical',
  },
  {
    id: 'm4_rehabilitacion',
    capitulo: 4,
    titulo: 'Rehabilitación con Mateo',
    descripcion: 'Completa la sesión de recuperación con tu compañero de dobles.',
    recompensa: 'Relación con Mateo +12 · Técnica Red Espejo',
    tecnica: 'red_espejo',
    relaciones: { mateo: 12 },
  },
  {
    id: 'm5_vinculo',
    capitulo: 5,
    titulo: 'Cena de equipo',
    descripcion: 'Reúne a todo el equipo la noche antes de la final.',
    recompensa: 'Todas las relaciones +8 · Técnica Luna Falsa',
    tecnica: 'luna_falsa',
    relaciones: { bruna: 8, mateo: 8, nora: 8, kaito: 8, familia: 8 },
  },
];

const ESCENAS: EscenaHistoria[] = [
  /* ==================== CAPÍTULO 1 ==================== */
  {
    id: 'c1_intro',
    capitulo: 1,
    titulo: 'La raqueta rota',
    fondo: 'club',
    lineas: [
      { quien: 'narrador', texto: 'Barrio de siempre. El Club Relámpago huele a tierra mojada y a cierre inminente. En la pared, un cartel: «Se vende el local».' },
      { quien: 'bruna', texto: '¡Eh, tú, el de la raqueta rota! ¿Piensas quedarte mirando o vas a ayudar a salvar el club?', gesto: 'enfadado' },
      { quien: 'tu', texto: 'Esta raqueta era de mi ídolo... la leyenda que desapareció en plena final. La encontré en el desván del club.' },
      { quien: 'bruna', texto: '¿Esa reliquia? Si el club cierra, ni raqueta ni leyenda ni nada. Solo hay una forma de salvarlo: ganar el Torneo Regional y llegar a la gran final.', gesto: 'serio' },
      { quien: 'bruna', texto: 'Pero antes debo ver si sirves para algo. A la pista. Ahora.', gesto: 'neutral' },
    ],
    decision: {
      id: 'c1_intro_dec',
      pregunta: '¿Por qué quieres salvar el club?',
      opciones: [
        { texto: 'Por la leyenda que me dejó esta raqueta.', flag: 'motivo_leyenda', relaciones: { bruna: 5 }, respuesta: 'Bruna resopla: «La leyenda se fue sin dar la cara. Tú tendrás que dar la tuya».' },
        { texto: 'Por la gente del barrio.', flag: 'motivo_barrio', relaciones: { familia: 8, bruna: 3 }, respuesta: 'Bruna asiente despacio: «Eso ya es algo. El barrio se merece un último set».' },
        { texto: 'Porque no pienso perder contra nadie.', flag: 'motivo_orgullo', relaciones: { bruna: -2 }, respuesta: 'Bruna se ríe sin gracia: «Orgullo. Bien. A ver si te dura el primer peloteo».' },
      ],
    },
    siguiente: 'c1_entreno',
  },
  {
    id: 'c1_entreno',
    capitulo: 1,
    titulo: 'Primer peloteo: la máquina de Bruna',
    fondo: 'pista',
    lineas: [
      { quien: 'bruna', texto: 'Esto es una máquina lanzapelotas con carácter. Muévete con WASD o el stick, carga el golpe y suéltalo cuando el medidor cruce el verde.' },
      { quien: 'bruna', texto: 'Tres cosas: el medidor estirado solo sale en el peloteo. En el saque, solo verás un redondel cerrándose sobre la bola. Mantén, y suelta en el verde.' },
      { quien: 'tu', texto: '¿Y si me paso de tiempo?' },
      { quien: 'bruna', texto: 'El aro se cierra del todo y sacas tarde. Penalizado. Como en la vida misma.', gesto: 'serio' },
      { quien: 'bruna', texto: 'Venga, primer set rápido contra mi chatarra. Si pierdes, repetimos. No tengo prisa... bueno, sí la tengo.' },
    ],
    partido: {
      rivalNombre: 'MÁQUINA DE BRUNA',
      rivalPais: 'CLUB',
      dificultad: 'estandar',
      superficie: 'dura',
      formatoId: 'rapido',
      rivalTecnicas: [],
      estiloRival: 'equilibrado',
      titulo: 'PRUEBA DE BRUNA',
      subtitulo: 'Aprende el peloteo y el saque Tiebreak',
    },
    escenaDerrota: 'c1_derrota',
    recompensa: { flag: 'prueba_superada', relaciones: { bruna: 8 } },
    siguiente: 'c1_tecnica',
  },
  {
    id: 'c1_derrota',
    capitulo: 1,
    titulo: 'Otra vez a la pista',
    fondo: 'pista',
    lineas: [
      { quien: 'bruna', texto: '¿Ya está? ¿Tan poco? La máquina ni ha sudado. Respira, mira el bote y suelta en el verde.', gesto: 'enfadado' },
      { quien: 'tu', texto: 'Dame otra oportunidad. Lo tengo.' },
      { quien: 'bruna', texto: 'El club no se salva con excusas. A la pista otra vez.' },
    ],
    partido: {
      rivalNombre: 'MÁQUINA DE BRUNA',
      rivalPais: 'CLUB',
      dificultad: 'estandar',
      superficie: 'dura',
      formatoId: 'rapido',
      rivalTecnicas: [],
      estiloRival: 'equilibrado',
      titulo: 'REVANCHA ANTE LA MÁQUINA',
      subtitulo: 'Suelta en el verde y busca la esquina libre',
    },
    escenaDerrota: 'c1_derrota',
    recompensa: { flag: 'prueba_superada', relaciones: { bruna: 5 } },
    siguiente: 'c1_tecnica',
  },
  {
    id: 'c1_tecnica',
    capitulo: 1,
    titulo: 'El Espíritu de la raqueta',
    fondo: 'club',
    lineas: [
      { quien: 'bruna', texto: 'No está mal. La raqueta rota ha reaccionado a tu Espíritu. Mira.' },
      { quien: 'narrador', texto: 'La raqueta vibra. Una llama carmesí recorre el cordaje y se apaga con un chispazo.' },
      { quien: 'bruna', texto: 'Se llama Meteoro Carmesí. Es una técnica de Fuego: gasta Espíritu, acelera la bola y quema al rival. Se llena peloteando, con golpes perfectos y remontadas.' },
      { quien: 'bruna', texto: 'Pulsa 1, 2 o 3 para elegir técnica; Espacio o LB para lanzarla. Y recuerda el triángulo: Fuego gana a Bosque, Bosque a Viento y Viento a Fuego.' },
      { quien: 'tu', texto: '¿Y si el rival también lanza una técnica?' },
      { quien: 'bruna', texto: 'Entonces chocan. Salta un duelo de pulsaciones: quien llene antes la barra se lleva el punto... o algo mejor.', gesto: 'serio' },
    ],
    recompensa: { flag: 'aprende_meteoro', tecnica: 'meteoro_carmesi' },
    siguiente: 'c1_mateo',
  },
  {
    id: 'c1_mateo',
    capitulo: 1,
    titulo: 'El chico de los dobles',
    fondo: 'pista',
    lineas: [
      { quien: 'mateo', texto: '¡Eh! ¿Eres tú el que juega con la raqueta de la leyenda? ¡Soy Mateo, el mejor doblista del barrio! Bueno... el único.' },
      { quien: 'tu', texto: '¿Quieres jugar un set? Necesito practicar con alguien que se mueva.' },
      { quien: 'mateo', texto: '¿Practicar? Yo juego en serio. Si me ganas, te acompaño al Torneo Regional como compañero de dobles. Si gano yo... me invitas a refrescos todo el año.' },
    ],
    decision: {
      id: 'c1_mateo_dec',
      pregunta: 'Mateo te tiende la mano antes del partido.',
      opciones: [
        { texto: 'Trato hecho, sin trampas.', flag: 'mateo_trato', relaciones: { mateo: 8 }, respuesta: '«¡Así me gusta! Aunque te aviso: mi revés es mortal».' },
        { texto: 'Juego contigo, pero sin apuestas.', flag: 'mateo_serio', relaciones: { mateo: 2 }, respuesta: 'Mateo se encoge de hombros: «Vale, vale. Juego limpio».' },
      ],
    },
    partido: {
      rivalNombre: 'MATEO',
      rivalPais: 'CLUB',
      dificultad: 'estandar',
      superficie: 'tierra',
      formatoId: 'rapido',
      rivalTecnicas: [],
      estiloRival: 'equilibrado',
      titulo: 'DUELO DE DOBLISTAS',
      subtitulo: 'Gana a Mateo para que se una al equipo',
    },
    escenaDerrota: 'c1_mateo_derrota',
    recompensa: { flag: 'mateo_reclutado', reclutar: 'mateo', relaciones: { mateo: 10 } },
    siguiente: 'c1_nora',
  },
  {
    id: 'c1_mateo_derrota',
    capitulo: 1,
    titulo: 'Refrescos y revancha',
    fondo: 'pista',
    lineas: [
      { quien: 'mateo', texto: '¡Toma! Agua de horchata para el campeón... y para el que casi lo es. Pero no pienso irme así: ¡revancha!' },
      { quien: 'tu', texto: 'Vale. Pero si gano yo, te vienes al torneo.' },
      { quien: 'mateo', texto: 'Si ganas, te llevo hasta en la mochila. ¡Vamos!' },
    ],
    partido: {
      rivalNombre: 'MATEO',
      rivalPais: 'CLUB',
      dificultad: 'estandar',
      superficie: 'tierra',
      formatoId: 'rapido',
      rivalTecnicas: [],
      estiloRival: 'equilibrado',
      titulo: 'REVANCHA CONTRA MATEO',
      subtitulo: 'El último punto decide quién invita',
    },
    escenaDerrota: 'c1_mateo_derrota',
    recompensa: { flag: 'mateo_reclutado', reclutar: 'mateo', relaciones: { mateo: 8 } },
    siguiente: 'c1_nora',
  },
  {
    id: 'c1_nora',
    capitulo: 1,
    titulo: 'El taller de Nora',
    fondo: 'taller',
    lineas: [
      { quien: 'narrador', texto: 'Un taller minúsculo lleno de cordajes, botes de pintura y una radio vieja. Nora limpia una raqueta con la manga.' },
      { quien: 'nora', texto: '¿Esa raqueta? Madre mía, lleva diez años sin ver un cordaje decente. Y este marco... ¿es de la leyenda? ¡Es una joya rota!' },
      { quien: 'mateo', texto: 'Nora, es la reliquia del club. Necesitamos que aguante un torneo entero.' },
      { quien: 'nora', texto: 'Puedo restaurarla, pero los materiales cuestan dinero. Y el club no tiene ni para vendas.' },
    ],
    decision: {
      id: 'c1_nora_dec',
      pregunta: '¿Cómo convences a Nora para que se una al equipo?',
      opciones: [
        { texto: 'Le ofrezco mis ahorros para los materiales.', flag: 'nora_pago', relaciones: { nora: 10 }, respuesta: 'Nora sonríe: «Contigo no se pierde. Os haré la mejor raqueta del circuito»... ' },
        { texto: 'Le prometo que su nombre irá en el marco.', flag: 'nora_firma', relaciones: { nora: 6 }, respuesta: '«¿Mi nombre en la raqueta que gane el regional? Trato hecho, chico listo».' },
        { texto: 'Le pido que nos acompañe como mecánica oficial.', flag: 'nora_equipo', relaciones: { nora: 8, mateo: 4 }, respuesta: '«¿Mecánica oficial? Tendré que hacer maletas... ¡y un delantal nuevo!».' },
      ],
    },
    recompensa: { flag: 'nora_reclutada', reclutar: 'nora', relaciones: { nora: 6 } },
    siguiente: 'c1_cierre',
  },
  {
    id: 'c1_cierre',
    capitulo: 1,
    titulo: 'Equipo formado',
    fondo: 'club',
    lineas: [
      { quien: 'bruna', texto: 'A ver, equipo: una entrenadora gruñona, un doblista bocazas, una mecánica milagro y un novato con una raqueta rota. El Torneo Regional nos espera.', gesto: 'feliz' },
      { quien: 'mateo', texto: '¡Y yo que pensaba que este verano iba a ser aburrido!' },
      { quien: 'nora', texto: 'La raqueta aguantará. Tú solo tienes que golpear fuerte... y no romperla otra vez.' },
      { quien: 'narrador', texto: 'Capítulo 1 completado. El club Relámpago ya tiene equipo. Primer destino: los torneos regionales.' },
    ],
    recompensa: { flag: 'cap1_completo', relaciones: { bruna: 5, mateo: 4, nora: 4 } },
    siguiente: 'FIN_CAPITULO',
  },

  /* ==================== CAPÍTULO 2 ==================== */
  {
    id: 'c2_intro',
    capitulo: 2,
    titulo: 'Torneo Regional: Kaito',
    fondo: 'pista',
    lineas: [
      { quien: 'narrador', texto: 'Pabellón regional. Las gradas se llenan. En la otra esquina, un chico de mirada afilada gira la raqueta con gesto desafiante.' },
      { quien: 'kaito', texto: 'Así que tú eres el heredero de la raqueta rota. Kaito, número uno de la región. Mi Serpiente Esmeralda no perdona.' },
      { quien: 'tu', texto: 'Serpiente Esmeralda... técnica de Bosque. Mi Meteoro Carmesí tiene ventaja sobre ella.' },
      { quien: 'kaito', texto: '¿Conoces el triángulo? Bien. Entonces sabrás lo que es perder contra alguien que sí entrenó de verdad.' },
    ],
    decision: {
      id: 'c2_intro_dec',
      pregunta: 'Kaito te provoca delante del público.',
      opciones: [
        { texto: 'Devuelvo la provocación: «Habla en la pista».', flag: 'kaito_pique', relaciones: { kaito: -4, prensa: 4 }, respuesta: 'El público ríe. Kaito entrecierra los ojos: «Me vas a caer mal... hasta que te gane».' },
        { texto: 'Le respondo con respeto: «Que gane el mejor».', flag: 'kaito_respeto', relaciones: { kaito: 8, prensa: 2 }, respuesta: 'Kaito baja la raqueta un segundo: «Al menos tienes modales. Eso no te salvará».' },
      ],
    },
    partido: {
      rivalNombre: 'KAITO',
      rivalPais: 'JPN',
      dificultad: 'pro',
      superficie: 'tierra',
      formatoId: 'rapido',
      rivalTecnicas: ['serpiente_esmeralda'],
      estiloRival: 'jefe',
      titulo: 'TORNEO REGIONAL · FINAL',
      subtitulo: 'Kaito domina la Serpiente Esmeralda (Bosque)',
      recompensaTecnica: 'serpiente_esmeralda',
    },
    escenaDerrota: 'c2_revancha',
    recompensa: { flag: 'kaito_ganado', relaciones: { kaito: 6, prensa: 6 }, tecnica: 'serpiente_esmeralda' },
    siguiente: 'c2_aliado',
  },
  {
    id: 'c2_revancha',
    capitulo: 2,
    titulo: 'La revancha del regional',
    fondo: 'pista',
    lineas: [
      { quien: 'kaito', texto: 'Casi, heredero. Pero la Serpiente Esmeralda serpentea demasiado para ti. ¿Otra vez?' },
      { quien: 'bruna', texto: '¡No persigas la bola como un pollo sin cabeza! Espera el bote y usa el Meteoro cuando la tengas cerca.', gesto: 'enfadado' },
    ],
    partido: {
      rivalNombre: 'KAITO',
      rivalPais: 'JPN',
      dificultad: 'pro',
      superficie: 'tierra',
      formatoId: 'rapido',
      rivalTecnicas: ['serpiente_esmeralda'],
      estiloRival: 'jefe',
      titulo: 'REVANCHA · FINAL REGIONAL',
      subtitulo: 'Fuego gana a Bosque: usa Meteoro Carmesí',
      recompensaTecnica: 'serpiente_esmeralda',
    },
    escenaDerrota: 'c2_revancha',
    recompensa: { flag: 'kaito_ganado', relaciones: { kaito: 4, prensa: 6 }, tecnica: 'serpiente_esmeralda' },
    siguiente: 'c2_aliado',
  },
  {
    id: 'c2_aliado',
    capitulo: 2,
    titulo: 'De rival a aliado',
    fondo: 'pista',
    lineas: [
      { quien: 'kaito', texto: 'He perdido... y no me duele tanto como pensaba. Has jugado como alguien que quiere algo más que un trofeo.' },
      { quien: 'kaito', texto: 'La Academia de élite anda reclutando campeones regionales. Convierten a los jugadores en máquinas. Si vas a por ellos, quiero estar a tu lado.' },
      { quien: 'mateo', texto: '¡Un fichaje de lujo! Kaito y yo haremos una pareja de dobles demoledora.' },
      { quien: 'bruna', texto: 'No nos adelantemos. La Academia no juega limpio. Pero un aliado así viene de perlas.', gesto: 'serio' },
    ],
    recompensa: { flag: 'kaito_aliado', reclutar: 'kaito', relaciones: { kaito: 10 } },
    siguiente: 'FIN_CAPITULO',
  },

  /* ==================== CAPÍTULO 3 ==================== */
  {
    id: 'c3_intro',
    capitulo: 3,
    titulo: 'La Academia de élite',
    fondo: 'academia',
    lineas: [
      { quien: 'narrador', texto: 'Muros de cristal, pistas idénticas, pasillos cronometrados. En la Academia de élite nadie sonríe.' },
      { quien: 'akira', texto: 'Bienvenidos, campeones regionales. Aquí medimos cada latido. Nuestros jugadores no fallan porque no sienten. Vulkan será vuestro examen.' },
      { quien: 'vulkan', texto: 'Protocolo de victoria: activado. Huracán Fantasma. No verás la bola. No verás el punto.' },
      { quien: 'kaito', texto: 'Ese tío no parpadea. Me pone los pelos de punta... pero un Viento también se puede atrapar.' },
    ],
    decision: {
      id: 'c3_intro_dec',
      pregunta: 'El director Akira te ofrece una plaza en la Academia si abandonas el club.',
      opciones: [
        { texto: 'Rechazo la oferta: «Mi equipo no se toca».', flag: 'rechaza_academia', relaciones: { bruna: 8, mateo: 8, kaito: 6, prensa: 4 }, respuesta: 'Akira ni se inmuta: «La lealtad es un lastre estadístico».' },
        { texto: 'Finjo interés para espiar su método.', flag: 'espia_academia', relaciones: { kaito: 4, prensa: 8 }, respuesta: 'Akira sonríe: «Curiosidad... bien. Observa y aprende». Nadie sospecha nada.' },
      ],
    },
    siguiente: 'c3_vulkan',
  },
  {
    id: 'c3_vulkan',
    capitulo: 3,
    titulo: 'Vulkan, el jugador máquina',
    fondo: 'academia',
    lineas: [
      { quien: 'akira', texto: 'Vulkan: 4.000 horas de entrenamiento simulado, cero emociones. Veamos si el corazón aguanta la presión.' },
      { quien: 'vulkan', texto: 'Tu patrón de movimiento ha sido calculado. Huracán Fantasma: ejecutando.' },
      { quien: 'bruna', texto: '¡No te dejes hipnotizar por la bola que desaparece! Cuando reaparezca, ya está cerca de la línea. Llega antes de que caiga.', gesto: 'serio' },
    ],
    partido: {
      rivalNombre: 'VULKAN',
      rivalPais: 'ACADEMIA',
      dificultad: 'pro',
      superficie: 'dura',
      formatoId: 'rapido',
      rivalTecnicas: ['huracan_fantasma', 'muralla_hielo'],
      estiloRival: 'jefe',
      titulo: 'ACADEMIA · EXAMEN DE VULKAN',
      subtitulo: 'Huracán Fantasma (Viento) desaparece un instante',
      recompensaTecnica: 'huracan_fantasma',
    },
    escenaDerrota: 'c3_revancha',
    recompensa: { flag: 'vulkan_vencido', relaciones: { prensa: 6, kaito: 4 }, tecnica: 'huracan_fantasma' },
    siguiente: 'c3_akira',
  },
  {
    id: 'c3_revancha',
    capitulo: 3,
    titulo: 'Reajuste de protocolo',
    fondo: 'academia',
    lineas: [
      { quien: 'vulkan', texto: 'Anomalía detectada: tu Espíritu no disminuye. Recalculando...' },
      { quien: 'bruna', texto: '¡Bien! Le has hecho dudar. Un rival que duda es un rival al que se le puede ganar. ¡Otra vez!' },
    ],
    partido: {
      rivalNombre: 'VULKAN',
      rivalPais: 'ACADEMIA',
      dificultad: 'pro',
      superficie: 'dura',
      formatoId: 'rapido',
      rivalTecnicas: ['huracan_fantasma', 'muralla_hielo'],
      estiloRival: 'jefe',
      titulo: 'REVANCHA · VULKAN',
      subtitulo: 'Rompe el protocolo de la máquina',
      recompensaTecnica: 'huracan_fantasma',
    },
    escenaDerrota: 'c3_revancha',
    recompensa: { flag: 'vulkan_vencido', relaciones: { prensa: 6, kaito: 4 }, tecnica: 'huracan_fantasma' },
    siguiente: 'c3_akira',
  },
  {
    id: 'c3_akira',
    capitulo: 3,
    titulo: 'El director sale a la pista',
    fondo: 'academia',
    lineas: [
      { quien: 'akira', texto: 'Vulkan ha fallado. Un error de calibración sin importancia. Tendré que demostraros personalmente la superioridad de la Academia.' },
      { quien: 'kaito', texto: 'El director... ¿juega? Ese saque suyo dicen que cae del cielo como una luna falsa.' },
      { quien: 'akira', texto: 'Luna Falsa: una parábola altísima que se desploma de golpe. Y si te atreves a responder, mi Red Espejo devolverá tu propia técnica.' },
    ],
    partido: {
      rivalNombre: 'DIRECTOR AKIRA',
      rivalPais: 'ACADEMIA',
      dificultad: 'leyenda',
      superficie: 'dura',
      formatoId: 'rapido',
      rivalTecnicas: ['luna_falsa', 'red_espejo', 'trueno_vertical'],
      estiloRival: 'jefe',
      titulo: 'ACADEMIA · DUELO CONTRA AKIRA',
      subtitulo: 'Luna Falsa y Trueno Vertical: dos saques imposibles',
      recompensaTecnica: 'luna_falsa',
    },
    escenaDerrota: 'c3_akira_revancha',
    recompensa: { flag: 'akira_vencido', relaciones: { prensa: 8, kaito: 6 }, tecnica: 'luna_falsa' },
    siguiente: 'c3_cierre',
  },
  {
    id: 'c3_akira_revancha',
    capitulo: 3,
    titulo: 'Cuestión de orgullo',
    fondo: 'academia',
    lineas: [
      { quien: 'akira', texto: 'Interesante. Tu juego no sigue ningún modelo. Insisto: demostraré que el método vence al instinto.' },
      { quien: 'tu', texto: 'Y yo te demostraré que el instinto también se entrena.' },
    ],
    partido: {
      rivalNombre: 'DIRECTOR AKIRA',
      rivalPais: 'ACADEMIA',
      dificultad: 'leyenda',
      superficie: 'dura',
      formatoId: 'rapido',
      rivalTecnicas: ['luna_falsa', 'red_espejo', 'trueno_vertical'],
      estiloRival: 'jefe',
      titulo: 'REVANCHA · DIRECTOR AKIRA',
      subtitulo: 'Gana al hombre que convirtió el tenis en un algoritmo',
      recompensaTecnica: 'luna_falsa',
    },
    escenaDerrota: 'c3_akira_revancha',
    recompensa: { flag: 'akira_vencido', relaciones: { prensa: 8, kaito: 6 }, tecnica: 'luna_falsa' },
    siguiente: 'c3_cierre',
  },
  {
    id: 'c3_cierre',
    capitulo: 3,
    titulo: 'La grieta de la máquina',
    fondo: 'academia',
    lineas: [
      { quien: 'akira', texto: 'Imposible... mis datos no contemplaban... emoción. Retiraos. Pero esto no ha terminado.' },
      { quien: 'nora', texto: 'Chicos, he revisado los archivos de la Academia mientras jugabais. Hay algo raro: todos los jugadores fueron reclutados por la misma persona... alguien que pagó la fianza del club hace años.' },
      { quien: 'narrador', texto: 'Capítulo 3 completado. La sombra de la leyenda desaparecida empieza a tomar forma.' },
    ],
    recompensa: { flag: 'cap3_completo' },
    siguiente: 'FIN_CAPITULO',
  },

  /* ==================== CAPÍTULO 4 ==================== */
  {
    id: 'c4_intro',
    capitulo: 4,
    titulo: 'La caída',
    fondo: 'lluvia',
    lineas: [
      { quien: 'narrador', texto: 'Lluvia. Un entrenamiento más antes del gran torneo. En una carrera al fondo de la pista, el tobillo derecho cruje.' },
      { quien: 'tu', texto: '¡Aaah! No... ahora no. ¡No puedo moverme!' },
      { quien: 'bruna', texto: '¡Quieto ahí! Se acabó entrenar. Es una rotura fibrilar: fuera de las pistas seis semanas, mínimo.', gesto: 'triste' },
      { quien: 'mateo', texto: '¿Y el torneo? ¿Y el club? No puedes rendirte justo ahora...' },
    ],
    siguiente: 'c4_caida',
  },
  {
    id: 'c4_caida',
    capitulo: 4,
    titulo: 'Suelo, dudas y prensa',
    fondo: 'hospital',
    lineas: [
      { quien: 'prensa', texto: '«El heredero de la leyenda se rompe antes de la gran cita». Mañana en todas las portadas, chaval.' },
      { quien: 'tu', texto: 'Quizá tenían razón... quizá la raqueta rota solo era una casualidad.' },
      { quien: 'kaito', texto: 'Yo también perdí contra ti y no me rompí. Escucha: la caída no es el final. Es donde decides si vuelves.' },
    ],
    decision: {
      id: 'c4_caida_dec',
      pregunta: '¿Cómo afrontas la lesión?',
      opciones: [
        { texto: 'Rehabilitación paciente, día a día.', flag: 'vuelve_paciencia', relaciones: { bruna: 8, mateo: 6 }, respuesta: 'Bruna te mira con orgullo: «Por fin piensas como un profesional».' },
        { texto: 'Entreno a escondidas por la noche.', flag: 'vuelve_obsesion', relaciones: { bruna: -4, mateo: 4 }, respuesta: 'Mateo te descubre en la pista: «Estás loco... pero si vas a hacerlo, al menos no lo hagas solo».' },
        { texto: 'Pido ayuda a todo el equipo.', flag: 'vuelve_equipo', relaciones: { bruna: 4, mateo: 8, nora: 6, kaito: 6 }, respuesta: 'Nora aparece con una bota ortopédica custom: «Hecha a mano. No falla».' },
      ],
    },
    siguiente: 'c4_regreso',
  },
  {
    id: 'c4_regreso',
    capitulo: 4,
    titulo: 'Regreso con una técnica nueva',
    fondo: 'pista',
    lineas: [
      { quien: 'narrador', texto: 'Seis semanas después. La pista vuelve a estar seca. El tobillo aguanta. Algo ha cambiado.' },
      { quien: 'bruna', texto: 'Durante la rehabilitación has aprendido a esperar, a leer el bote y a golpear sin desesperarte. Eso tiene un nombre: Paso Relámpago.' },
      { quien: 'tu', texto: 'Un paso eléctrico hasta el punto de caída... y una devolución que quema.' },
      { quien: 'bruna', texto: 'Eso es. Ahora demuéstrame que el jugador que volvió es mejor que el que se lesionó. Partido de comprobación contra Kaito.' },
    ],
    recompensa: { flag: 'aprende_paso', tecnica: 'paso_relampago' },
    siguiente: 'c4_partido',
  },
  {
    id: 'c4_partido',
    capitulo: 4,
    titulo: 'Prueba de regreso',
    fondo: 'pista',
    lineas: [
      { quien: 'kaito', texto: 'No voy a tener compasión. Si quieres volver a la final, tendrás que ganarme con el tobillo bueno y con el malo.' },
      { quien: 'tu', texto: 'Sin compasión. Como en la final.' },
    ],
    partido: {
      rivalNombre: 'KAITO',
      rivalPais: 'JPN',
      dificultad: 'pro',
      superficie: 'tierra',
      formatoId: 'rapido',
      rivalTecnicas: ['serpiente_esmeralda', 'paso_relampago'],
      estiloRival: 'jefe',
      titulo: 'PRUEBA DE REGRESO',
      subtitulo: 'Kaito ahora también domina el Paso Relámpago',
    },
    escenaDerrota: 'c4_derrota',
    recompensa: { flag: 'regreso_logrado', relaciones: { kaito: 8, bruna: 6 } },
    siguiente: 'c4_cierre',
  },
  {
    id: 'c4_derrota',
    capitulo: 4,
    titulo: 'El tobillo aguanta, la mente también',
    fondo: 'pista',
    lineas: [
      { quien: 'kaito', texto: 'Has vuelto cojeando... pero has vuelto. Eso ya es más de lo que muchos aguantarían. Otra vez, y esta vez dame guerra de verdad.' },
      { quien: 'bruna', texto: '¡Mueve los pies antes de que bote! El Paso Relámpago es para llegar, no para mirar.' },
    ],
    partido: {
      rivalNombre: 'KAITO',
      rivalPais: 'JPN',
      dificultad: 'pro',
      superficie: 'tierra',
      formatoId: 'rapido',
      rivalTecnicas: ['serpiente_esmeralda', 'paso_relampago'],
      estiloRival: 'jefe',
      titulo: 'REVANCHA · PRUEBA DE REGRESO',
      subtitulo: 'Demuestra que la lesión quedó atrás',
    },
    escenaDerrota: 'c4_derrota',
    recompensa: { flag: 'regreso_logrado', relaciones: { kaito: 6, bruna: 6 } },
    siguiente: 'c4_cierre',
  },
  {
    id: 'c4_cierre',
    capitulo: 4,
    titulo: 'De vuelta al camino',
    fondo: 'club',
    lineas: [
      { quien: 'nora', texto: '¡He encontrado algo! La leyenda no desapareció: fue expulsado del circuito y se escondió en la Academia. Akira le robó la idea de las técnicas...' },
      { quien: 'bruna', texto: 'El gran torneo se celebra en el Estadio Central. El campeón se enfrenta al invitado de honor: la leyenda. El mismo que desapareció en plena final.' },
      { quien: 'mateo', texto: '¡Pues vamos a por él! Y esta vez, todos juntos.' },
    ],
    recompensa: { flag: 'cap4_completo', relaciones: { bruna: 4, mateo: 4, nora: 4, kaito: 4 } },
    siguiente: 'FIN_CAPITULO',
  },

  /* ==================== CAPÍTULO 5 ==================== */
  {
    id: 'c5_intro',
    capitulo: 5,
    titulo: 'Víspera de la gran final',
    fondo: 'estadio',
    lineas: [
      { quien: 'narrador', texto: 'Estadio Central. 15.000 personas. En el vestuario, la raqueta restaurada brilla como si tuviera vida propia.' },
      { quien: 'bruna', texto: 'Mañana es el Último Set. Si ganamos, el club se salva y tu nombre entra en la historia. Si perdemos... al menos que sepan que jugamos como personas.', gesto: 'feliz' },
      { quien: 'leyenda', texto: 'Así que tú eres quien empuña mi vieja raqueta. La rompí la noche que descubrí que el tenis se había convertido en un negocio de máquinas. Espero que tú no la rompas igual.' },
      { quien: 'tu', texto: 'Usted desapareció en plena final. ¿Por qué volver ahora?' },
      { quien: 'leyenda', texto: 'Porque alguien ha vuelto a jugar por algo que no sea un contrato. Y quiero ver hasta dónde llega. En la final, no pienso regalar nada.' },
    ],
    decision: {
      id: 'c5_intro_dec',
      pregunta: 'La leyenda te ofrece un consejo antes de la final.',
      opciones: [
        { texto: 'Escuchar su consejo sobre el saque:', flag: 'consejo_saque', relaciones: { familia: 4 }, respuesta: '«El aro se cierra siempre. No mires el marcador: mira la bola».' },
        { texto: 'Pedirle que juegue limpio:', flag: 'pacto_limpio', relaciones: { prensa: 6 }, respuesta: '«Siempre. La única regla que nunca rompí fue esa».' },
        { texto: 'Prometerle que el club seguirá abierto:', flag: 'promesa_club', relaciones: { bruna: 6, mateo: 6, nora: 6 }, respuesta: 'La leyenda sonríe por primera vez: «Entonces ya hemos ganado algo».' },
      ],
    },
    siguiente: 'c5_semifinal',
  },
  {
    id: 'c5_semifinal',
    capitulo: 5,
    titulo: 'Semifinal: el guardián de la Academia',
    fondo: 'estadio',
    lineas: [
      { quien: 'narrador', texto: 'En la semifinal espera el campeón defensor: un jugador reconstruido por la Academia, con todas las técnicas robadas.' },
      { quien: 'vulkan', texto: 'Unidad de combate actualizada. Todas las técnicas disponibles. Iniciando Último Set.' },
      { quien: 'kaito', texto: '¡Vulkan otra vez! Pero ahora no eres una máquina: eres un rival. Y a los rivales se les gana.' },
    ],
    partido: {
      rivalNombre: 'VULKAN MK-II',
      rivalPais: 'ACADEMIA',
      dificultad: 'leyenda',
      superficie: 'dura',
      formatoId: 'rapido',
      rivalTecnicas: ['huracan_fantasma', 'trueno_vertical', 'red_espejo', 'muralla_hielo'],
      estiloRival: 'jefe',
      titulo: 'ESTADIO CENTRAL · SEMIFINAL',
      subtitulo: 'Vulkan MK-II domina todas las técnicas',
      recompensaTecnica: 'red_espejo',
    },
    escenaDerrota: 'c5_semi_revancha',
    recompensa: { flag: 'semifinal_ganada', relaciones: { prensa: 8 } },
    siguiente: 'c5_final',
  },
  {
    id: 'c5_semi_revancha',
    capitulo: 5,
    titulo: 'La última oportunidad',
    fondo: 'estadio',
    lineas: [
      { quien: 'bruna', texto: '¡No hemos venido hasta aquí para caer en la semifinal! Respira, lee la bola y juega tu tenis.', gesto: 'enfadado' },
      { quien: 'mateo', texto: '¡El estadio entero está con nosotros! ¡Vamos!' },
    ],
    partido: {
      rivalNombre: 'VULKAN MK-II',
      rivalPais: 'ACADEMIA',
      dificultad: 'leyenda',
      superficie: 'dura',
      formatoId: 'rapido',
      rivalTecnicas: ['huracan_fantasma', 'trueno_vertical', 'red_espejo', 'muralla_hielo'],
      estiloRival: 'jefe',
      titulo: 'REVANCHA · SEMIFINAL DEL ESTADIO CENTRAL',
      subtitulo: 'Solo queda una plaza para la final',
      recompensaTecnica: 'red_espejo',
    },
    escenaDerrota: 'c5_semi_revancha',
    recompensa: { flag: 'semifinal_ganada', relaciones: { prensa: 8 } },
    siguiente: 'c5_final',
  },
  {
    id: 'c5_final',
    capitulo: 5,
    titulo: 'EL ÚLTIMO SET',
    fondo: 'estadio',
    lineas: [
      { quien: 'narrador', texto: 'La grada se pone en pie. Al otro lado de la red, la leyenda que desapareció en plena final sostiene una raqueta gemela a la tuya.' },
      { quien: 'leyenda', texto: 'Hace diez años perdí aquí por miedo. Hoy no voy a regalarte nada... pero tampoco voy a esconderme. Que empiece el Último Set.' },
      { quien: 'tu', texto: 'Gracias por la raqueta. Ahora te toca a ti ver lo que se puede hacer con ella.' },
    ],
    partido: {
      rivalNombre: 'LA LEYENDA',
      rivalPais: 'LEYENDA',
      dificultad: 'leyenda',
      superficie: 'hierba',
      formatoId: 'pro',
      rivalTecnicas: ['meteoro_carmesi', 'serpiente_esmeralda', 'huracan_fantasma', 'red_espejo', 'trueno_vertical', 'luna_falsa'],
      estiloRival: 'jefe',
      titulo: 'GRAN FINAL · EL ÚLTIMO SET',
      subtitulo: 'La leyenda domina todas las técnicas. Gana para salvar el club',
    },
    escenaDerrota: 'c5_final_derrota',
    recompensa: { flag: 'final_ganada', relaciones: { prensa: 10, familia: 10 } },
    siguiente: 'c5_epilogo',
  },
  {
    id: 'c5_final_derrota',
    capitulo: 5,
    titulo: 'Un set más',
    fondo: 'estadio',
    lineas: [
      { quien: 'leyenda', texto: 'Buen intento, chaval. Pero el Último Set no se gana con ganas: se gana con cabeza fría. ¿Quieres otro?' },
      { quien: 'bruna', texto: '¡El club depende de este set! ¡Y tu equipo también! ¡Vamos!' },
    ],
    partido: {
      rivalNombre: 'LA LEYENDA',
      rivalPais: 'LEYENDA',
      dificultad: 'leyenda',
      superficie: 'hierba',
      formatoId: 'rapido',
      rivalTecnicas: ['meteoro_carmesi', 'serpiente_esmeralda', 'huracan_fantasma', 'red_espejo', 'trueno_vertical', 'luna_falsa'],
      estiloRival: 'jefe',
      titulo: 'REVANCHA · EL ÚLTIMO SET',
      subtitulo: 'Todo o nada por el Club Relámpago',
    },
    escenaDerrota: 'c5_final_derrota',
    recompensa: { flag: 'final_ganada', relaciones: { prensa: 10, familia: 10 } },
    siguiente: 'c5_epilogo',
  },
  {
    id: 'c5_epilogo',
    capitulo: 5,
    titulo: 'El último set del club',
    fondo: 'club',
    lineas: [
      { quien: 'narrador', texto: 'La bola toca la línea. Silencio. Después, el estadio entero estalla. El Club Relámpago no se vende: se llena de niños con raquetas prestadas.' },
      { quien: 'leyenda', texto: 'Has hecho lo que yo no supe hacer: ganar sin dejar de ser tú. El club es tuyo... y mi historia también.' },
      { quien: 'bruna', texto: 'No te emociones demasiado. Mañana a las siete: entrenamiento. Ahora mismo.' },
    ],
    decision: {
      id: 'c5_final_dec',
      pregunta: '¿Qué haces con la leyenda y el futuro del club?',
      opciones: [
        { texto: 'Le devuelvo la raqueta restaurada y le pido que entrene al equipo.', flag: 'final_compartido', relaciones: { prensa: 6, familia: 6 }, respuesta: 'La leyenda acepta: «Entrenaré a los chavales del barrio. Y tú irás al circuito profesional».' },
        { texto: 'Me quedo a dirigir el club del barrio con mi equipo.', flag: 'final_club', relaciones: { bruna: 10, mateo: 8, nora: 8, kaito: 6 }, respuesta: 'El club se convierte en la cantera más prometedora del país. Los trofeos llenan la vitrina.' },
        { texto: 'Le propongo crear una gira juntos: leyenda y heredero.', flag: 'final_gira', relaciones: { prensa: 10, kaito: 6 }, respuesta: 'La prensa enloquece: «La leyenda y el heredero, juntos en la gira mundial». El club queda salvado para siempre.' },
      ],
    },
    recompensa: { flag: 'historia_completa', final: 'resolver' },
    siguiente: 'FINAL',
  },
];

export const ESCENAS_POR_ID: Record<string, EscenaHistoria> = Object.fromEntries(
  ESCENAS.map((e) => [e.id, e]),
);

export function crearEstadoHistoria(nombreJugador: string): EstadoHistoria {
  return {
    version: 1,
    nombreJugador: nombreJugador.trim() || 'ALEX VEGA',
    capitulo: 1,
    escenaId: 'c1_intro',
    flags: {},
    relaciones: { bruna: 30, mateo: 20, nora: 20, kaito: 0, prensa: 15, familia: 60 },
    equipo: [],
    // Al inicio de la historia el protagonista aún no domina ninguna técnica:
    // las aprende con Bruna (capítulo 1) y con los maestros del resto de capítulos.
    tecnicas: [],
    misionesCompletadas: [],
    finalesVistos: [],
    dinero: 250,
  };
}

export function obtenerEscena(estado: EstadoHistoria): EscenaHistoria {
  return ESCENAS_POR_ID[estado.escenaId] ?? ESCENAS[0]!;
}

export function misionesDelCapitulo(capitulo: number): MisionSecundaria[] {
  return MISIONES_SECUNDARIAS.filter((m) => m.capitulo === capitulo);
}

export function aplicarDecision(
  estado: EstadoHistoria,
  decision: DecisionHistoria,
  indiceOpcion: number,
): { estado: EstadoHistoria; opcion: OpcionDecision } {
  const opcion = decision.opciones[indiceOpcion] ?? decision.opciones[0]!;
  const copia: EstadoHistoria = {
    ...estado,
    flags: { ...estado.flags },
    relaciones: { ...estado.relaciones },
    equipo: [...estado.equipo],
    tecnicas: [...estado.tecnicas],
    misionesCompletadas: [...estado.misionesCompletadas],
    finalesVistos: [...estado.finalesVistos],
  };
  if (opcion.flag) copia.flags[opcion.flag] = true;
  if (opcion.relaciones) {
    for (const [clave, delta] of Object.entries(opcion.relaciones)) {
      const k = clave as keyof RelacionesHistoria;
      copia.relaciones[k] = limitarRelacion(copia.relaciones[k] + (delta ?? 0));
    }
  }
  if (opcion.tecnica && !copia.tecnicas.includes(opcion.tecnica)) {
    copia.tecnicas.push(opcion.tecnica);
  }
  return { estado: copia, opcion };
}

function limitarRelacion(v: number): number {
  return Math.max(0, Math.min(100, v));
}

/**
 * Aplica la recompensa de la escena y avanza a la siguiente.
 * Devuelve el estado nuevo y si la historia terminó (final resuelto).
 */
export function avanzarEscena(
  estado: EstadoHistoria,
  forzarFinal?: 'campeon_leyenda' | 'corazon_del_club' | 'nuevo_comienzo',
): { estado: EstadoHistoria } {
  const escena = obtenerEscena(estado);
  const copia: EstadoHistoria = {
    ...estado,
    flags: { ...estado.flags },
    relaciones: { ...estado.relaciones },
    equipo: [...estado.equipo],
    tecnicas: [...estado.tecnicas],
    misionesCompletadas: [...estado.misionesCompletadas],
    finalesVistos: [...estado.finalesVistos],
  };
  const r = escena.recompensa;
  if (r) {
    if (r.flag) copia.flags[r.flag] = true;
    if (r.tecnica && !copia.tecnicas.includes(r.tecnica)) copia.tecnicas.push(r.tecnica);
    if (r.reclutar && !copia.equipo.includes(r.reclutar)) copia.equipo.push(r.reclutar);
    if (r.relaciones) {
      for (const [clave, delta] of Object.entries(r.relaciones)) {
        const k = clave as keyof RelacionesHistoria;
        copia.relaciones[k] = limitarRelacion(copia.relaciones[k] + (delta ?? 0));
      }
    }
    if (r.misionCompletada && !copia.misionesCompletadas.includes(r.misionCompletada)) {
      copia.misionesCompletadas.push(r.misionCompletada);
    }
  }

  if (escena.siguiente === 'FINAL') {
    const finalId = forzarFinal ?? resolverFinal(copia);
    if (!copia.finalesVistos.includes(finalId)) copia.finalesVistos.push(finalId);
    copia.flags[`final_${finalId}`] = true;
    copia.flags.historia_completa = true;
    copia.escenaId = escena.id;
    return { estado: copia };
  }

  if (escena.siguiente === 'FIN_CAPITULO') {
    const siguienteCap = Math.min(CAPITULOS.length, copia.capitulo + 1);
    if (siguienteCap > copia.capitulo) {
      copia.flags[`cap${copia.capitulo}_completo`] = true;
      copia.capitulo = siguienteCap;
      const cap = CAPITULOS.find((c) => c.numero === siguienteCap);
      copia.escenaId = cap?.inicio ?? escena.id;
    }
    return { estado: copia };
  }

  copia.escenaId = escena.siguiente;
  return { estado: copia };
}

/** Mueve el estado a la escena de derrota o lo deja listo para reintentar. */
export function resolverDerrota(estado: EstadoHistoria): EstadoHistoria {
  const escena = obtenerEscena(estado);
  if (escena.escenaDerrota) {
    return { ...estado, escenaId: escena.escenaDerrota };
  }
  return estado;
}

/** Finales alternativos según decisiones, relaciones y misión secundaria. */
export function resolverFinal(estado: EstadoHistoria): 'campeon_leyenda' | 'corazon_del_club' | 'nuevo_comienzo' {
  const r = estado.relaciones;
  const sumaEquipo = r.bruna + r.mateo + r.nora + r.kaito;
  if (estado.flags.final_gira) return 'campeon_leyenda';
  if (estado.flags.final_club || (estado.flags.promesa_club && sumaEquipo >= 260)) return 'corazon_del_club';
  if (estado.flags.final_compartido || estado.flags.pacto_limpio) return 'nuevo_comienzo';
  return sumaEquipo >= 220 ? 'corazon_del_club' : 'campeon_leyenda';
}

export const FINALES: Record<
  'campeon_leyenda' | 'corazon_del_club' | 'nuevo_comienzo',
  { titulo: string; texto: string }
> = {
  campeon_leyenda: {
    titulo: 'FINAL: EL NUEVO CAMPEÓN',
    texto: 'La leyenda y el heredero recorren el circuito juntos. El Club Relámpago se salva y tu nombre queda grabado junto al suyo.',
  },
  corazon_del_club: {
    titulo: 'FINAL: EL CORAZÓN DEL CLUB',
    texto: 'Rechazas la fama fácil y te quedas en el barrio. El Club Relámpago se convierte en la cantera más querida del país.',
  },
  nuevo_comienzo: {
    titulo: 'FINAL: UN NUEVO COMIENZO',
    texto: 'Perdonas a la leyenda y compartes la raqueta restaurada. El tenis vuelve a ser un juego para todos.',
  },
};

export function completarMisionSecundaria(estado: EstadoHistoria, misionId: string): EstadoHistoria {
  const mision = MISIONES_SECUNDARIAS.find((m) => m.id === misionId);
  if (!mision || estado.misionesCompletadas.includes(misionId)) return estado;
  const copia: EstadoHistoria = {
    ...estado,
    flags: { ...estado.flags },
    relaciones: { ...estado.relaciones },
    tecnicas: [...estado.tecnicas],
    misionesCompletadas: [...estado.misionesCompletadas],
  };
  copia.misionesCompletadas.push(misionId);
  copia.flags[`mision_${misionId}`] = true;
  if (mision.tecnica && !copia.tecnicas.includes(mision.tecnica)) copia.tecnicas.push(mision.tecnica);
  if (mision.relaciones) {
    for (const [clave, delta] of Object.entries(mision.relaciones)) {
      const k = clave as keyof RelacionesHistoria;
      copia.relaciones[k] = limitarRelacion(copia.relaciones[k] + (delta ?? 0));
    }
  }
  return copia;
}

/** Personaje jugable listo para el modo carrera tras completar la historia. */
export interface ExportacionCarrera {
  playerName: string;
  country: string;
  style: AIStyle;
  favSurface: SurfaceId;
  tecnicaHeredada: TecnicaId;
  tecnicas: TecnicaId[];
}

export function exportarACarrera(
  estado: EstadoHistoria,
  estilo: AIStyle = 'equilibrado',
  superficie: SurfaceId = 'dura',
): ExportacionCarrera {
  const heredada: TecnicaId = estado.tecnicas[0] ?? 'meteoro_carmesi';
  return {
    playerName: estado.nombreJugador,
    country: 'ESP',
    style: estilo,
    favSurface: superficie,
    tecnicaHeredada: heredada,
    tecnicas: [...estado.tecnicas],
  };
}
