import { DRILL_RECORDS_KEY } from '../core/constants';
import type { DrillId, StatKey } from '../types/game';

export type MinijuegoId =
  | DrillId
  | 'muro'
  | 'homerun'
  | 'voley'
  | 'canasta'
  | 'bolos'
  | 'golf'
  | 'curling'
  | 'billar'
  | 'padel';

const DRILL_RECORDS_EXTRA_KEY = 'arcade_tennis_drills_extra_v1';

export interface DrillMeta {
  id: MinijuegoId;
  title: string;
  subtitle: string;
  durationSec: number;
  bonusLabel: string;
  accent: string;
  stat: StatKey;
  /** Umbrales de puntuación para 1, 2 y 3 estrellas. */
  estrellas: [number, number, number];
}

export const DRILL_CATALOG: readonly DrillMeta[] = [
  {
    id: 'precision',
    title: 'Diana móvil',
    subtitle: 'Clic o toque sobre la diana en movimiento antes de que se agote su tiempo.',
    durationSec: 32,
    bonusLabel: '+PRE',
    accent: '#d6fe00',
    stat: 'pre',
    estrellas: [180, 420, 760],
  },
  {
    id: 'muro',
    title: 'Muro infinito',
    subtitle: 'Golpea cuando la bola entre en la franja verde para mantener el peloteo contra el muro.',
    durationSec: 30,
    bonusLabel: '+RES',
    accent: '#4ade80',
    stat: 'res',
    estrellas: [160, 380, 700],
  },
  {
    id: 'serve_target',
    title: 'Portero de saques',
    subtitle: 'Pulsa ESPACIO o clic cuando el marcador cruce la zona verde de la portería.',
    durationSec: 30,
    bonusLabel: '+SAQ',
    accent: '#38bdf8',
    stat: 'saq',
    estrellas: [180, 420, 720],
  },
  {
    id: 'homerun',
    title: 'Home run',
    subtitle: 'Batea la bola cuando cruce el punto de impacto: cuanto más centrado, más lejos.',
    durationSec: 30,
    bonusLabel: '+POT',
    accent: '#fb923c',
    stat: 'pot',
    estrellas: [160, 380, 680],
  },
  {
    id: 'voley',
    title: 'Vóley sin que toque tu suelo',
    subtitle: 'Devuelve la bola con clic o ESPACIO antes de que caiga al suelo. Se acelera.',
    durationSec: 30,
    bonusLabel: '+VEL',
    accent: '#facc15',
    stat: 'vel',
    estrellas: [160, 380, 680],
  },
  {
    id: 'canasta',
    title: 'Canasta',
    subtitle: 'Lanza cuando la flecha de potencia apunte al aro en movimiento.',
    durationSec: 30,
    bonusLabel: '+PRE',
    accent: '#fb7185',
    stat: 'pre',
    estrellas: [150, 360, 660],
  },
  {
    id: 'bolos',
    title: 'Bolos con saques',
    subtitle: 'Suelta el saque en el centro de la zona verde para derribar el mayor número de bolos.',
    durationSec: 30,
    bonusLabel: '+SAQ',
    accent: '#f59e0b',
    stat: 'saq',
    estrellas: [180, 420, 740],
  },
  {
    id: 'golf',
    title: 'Golf-tenis',
    subtitle: 'Detén la barra de potencia en el punto exacto para acercar la bola al hoyo.',
    durationSec: 30,
    bonusLabel: '+PRE',
    accent: '#84cc16',
    stat: 'pre',
    estrellas: [160, 380, 680],
  },
  {
    id: 'blocks',
    title: 'Rompebloques',
    subtitle: 'Destruye todos los bloques con clics certeros y encadena combos x2/x3.',
    durationSec: 32,
    bonusLabel: '+POT',
    accent: '#fb923c',
    stat: 'pot',
    estrellas: [220, 480, 820],
  },
  {
    id: 'curling',
    title: 'Curling con dejadas',
    subtitle: 'Mantén pulsado, suelta en el centro de la zona y desliza la dejada hasta la casa.',
    durationSec: 30,
    bonusLabel: '+PRE',
    accent: '#38bdf8',
    stat: 'pre',
    estrellas: [170, 390, 700],
  },
  {
    id: 'billar',
    title: 'Billar de rebotes',
    subtitle: 'Apunta con el ratón o toque: la bola rebota en las bandas y golpea las bolas de color.',
    durationSec: 30,
    bonusLabel: '+PRE',
    accent: '#c084fc',
    stat: 'pre',
    estrellas: [180, 400, 720],
  },
  {
    id: 'padel',
    title: 'Pádel con paredes',
    subtitle: 'Mueve la pala con el ratón o A/D y devuelve la bola antes de que cruce la pared.',
    durationSec: 30,
    bonusLabel: '+VEL',
    accent: '#2dd4bf',
    stat: 'vel',
    estrellas: [170, 390, 700],
  },
  {
    id: 'reflex',
    title: 'Jefe lanzapelotas',
    subtitle: 'Esquiva y devuelve las ráfagas del jefe cambiando de carril con A/D, flechas o clic.',
    durationSec: 30,
    bonusLabel: '+VEL',
    accent: '#f472b6',
    stat: 'vel',
    estrellas: [160, 380, 700],
  },
];

export const MINIJUEGO_CATALOG = DRILL_CATALOG;

/** IDs heredados que se guardan también en la carrera (CareerSave V3 intacto). */
export const DRILL_IDS_CARRERA: readonly DrillId[] = ['precision', 'serve_target', 'blocks', 'reflex'];

export function loadDrillRecords(): Record<DrillId, number> {
  const fallback: Record<DrillId, number> = {
    precision: 0,
    serve_target: 0,
    blocks: 0,
    reflex: 0,
  };
  try {
    const raw = localStorage.getItem(DRILL_RECORDS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<Record<DrillId, number>>;
    return {
      precision: Number.isFinite(parsed.precision) ? Math.max(0, Math.round(parsed.precision!)) : 0,
      serve_target: Number.isFinite(parsed.serve_target)
        ? Math.max(0, Math.round(parsed.serve_target!))
        : 0,
      blocks: Number.isFinite(parsed.blocks) ? Math.max(0, Math.round(parsed.blocks!)) : 0,
      reflex: Number.isFinite(parsed.reflex) ? Math.max(0, Math.round(parsed.reflex!)) : 0,
    };
  } catch {
    return fallback;
  }
}

export function saveDrillRecord(id: DrillId, score: number): boolean {
  const cur = loadDrillRecords();
  if (score > cur[id]) {
    cur[id] = Math.round(score);
    try {
      localStorage.setItem(DRILL_RECORDS_KEY, JSON.stringify(cur));
    } catch {
      // ignore storage errors
    }
    return true;
  }
  return false;
}

function loadExtraDrillRecords(): Partial<Record<MinijuegoId, number>> {
  try {
    const raw = localStorage.getItem(DRILL_RECORDS_EXTRA_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Partial<Record<MinijuegoId, number>> = {};
    for (const meta of DRILL_CATALOG) {
      const v = parsed[meta.id];
      if (typeof v === 'number' && Number.isFinite(v)) out[meta.id] = Math.max(0, Math.round(v));
    }
    return out;
  } catch {
    return {};
  }
}

export function loadMinigameRecords(): Record<MinijuegoId, number> {
  const base = loadDrillRecords();
  const extra = loadExtraDrillRecords();
  const out = {} as Record<MinijuegoId, number>;
  for (const meta of DRILL_CATALOG) {
    const heredado = (base as Record<string, number>)[meta.id] ?? 0;
    out[meta.id] = Math.max(heredado, extra[meta.id] ?? 0);
  }
  return out;
}

export function saveMinigameRecord(id: MinijuegoId, score: number): boolean {
  const actual = loadMinigameRecords()[id] ?? 0;
  if (score <= actual) return false;
  if (DRILL_IDS_CARRERA.includes(id as DrillId)) {
    saveDrillRecord(id as DrillId, score);
  }
  const extra = loadExtraDrillRecords();
  extra[id] = Math.round(score);
  try {
    localStorage.setItem(DRILL_RECORDS_EXTRA_KEY, JSON.stringify(extra));
  } catch {
    // ignore storage errors
  }
  return true;
}

export function estrellasMinijuego(id: MinijuegoId, score: number): number {
  const meta = DRILL_CATALOG.find((d) => d.id === id);
  if (!meta) return 0;
  if (score >= meta.estrellas[2]) return 3;
  if (score >= meta.estrellas[1]) return 2;
  if (score >= meta.estrellas[0]) return 1;
  return 0;
}

export interface ActiveDrillResult {
  drillId: MinijuegoId;
  score: number;
  comboMax: number;
  isRecord: boolean;
  estrellas: number;
}

/* ==================== MOTOR DE MINIJUEGOS ==================== */

const ANCHO = 640;
const ALTO = 360;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

interface ApiJuego {
  readonly tiempo: number;
  readonly combo: number;
  readonly mult: number;
  readonly punteroX: number;
  readonly punteroY: number;
  readonly teclaAccion: boolean;
  readonly teclaIzq: boolean;
  readonly teclaDer: boolean;
  readonly semilla: () => number;
  puntuar(base: number): void;
  fallar(): void;
  sonar(tipo: 'acierto' | 'fallo' | 'golpe'): void;
}

interface JuegoMinijuego {
  update(dt: number, api: ApiJuego): void;
  draw(ctx: CanvasRenderingContext2D, api: ApiJuego): void;
  onDown(x: number, y: number, api: ApiJuego): void;
  onUp?(x: number, y: number, api: ApiJuego): void;
  onMove?(x: number, y: number): void;
  onKey?(code: string, abajo: boolean, api: ApiJuego): void;
}

function pRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function pTexto(
  ctx: CanvasRenderingContext2D,
  texto: string,
  x: number,
  y: number,
  size: number,
  color: string,
  align: CanvasTextAlign = 'center',
): void {
  ctx.font = `bold ${size}px "Courier New", monospace`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#020617';
  ctx.fillText(texto, Math.round(x) + 2, Math.round(y) + 2);
  ctx.fillStyle = color;
  ctx.fillText(texto, Math.round(x), Math.round(y));
}

function pMarco(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, grosor = 3): void {
  pRect(ctx, x, y, w, grosor, color);
  pRect(ctx, x, y + h - grosor, w, grosor, color);
  pRect(ctx, x, y, grosor, h, color);
  pRect(ctx, x + w - grosor, y, grosor, h, color);
}

function pCaja(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fondo: string,
  borde: string,
  grosor = 3,
): void {
  pRect(ctx, x - grosor, y - grosor, w + grosor * 2, h + grosor * 2, '#0b1020');
  pRect(ctx, x, y, w, h, fondo);
  pMarco(ctx, x, y, w, h, borde, grosor);
}

function pCirculo(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(Math.round(x), Math.round(y), Math.max(1, r), 0, Math.PI * 2);
  ctx.fill();
}

function pAnillo(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, grosor = 3): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = grosor;
  ctx.beginPath();
  ctx.arc(Math.round(x), Math.round(y), Math.max(1, r), 0, Math.PI * 2);
  ctx.stroke();
}

function pBola(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color = '#d9f99d'): void {
  pCirculo(ctx, x, y, r + 2, '#0b1020');
  pCirculo(ctx, x, y, r, color);
  pRect(ctx, x - r * 0.5, y - r * 0.6, Math.max(1, r * 0.5), Math.max(1, r * 0.4), '#fefce8');
}

function fondoCancha(ctx: CanvasRenderingContext2D, color: string, linea = '#f8fafc'): void {
  pRect(ctx, 0, 0, ANCHO, ALTO, '#071120');
  pRect(ctx, 16, 16, ANCHO - 32, ALTO - 32, color);
  pMarco(ctx, 16, 16, ANCHO - 32, ALTO - 32, linea, 4);
}

function crearJuego(id: MinijuegoId): JuegoMinijuego {
  switch (id) {
    case 'precision':
      return juegoDiana();
    case 'muro':
      return juegoMuro();
    case 'serve_target':
      return juegoPortero();
    case 'homerun':
      return juegoHomerun();
    case 'voley':
      return juegoVoley();
    case 'canasta':
      return juegoCanasta();
    case 'bolos':
      return juegoBolos();
    case 'golf':
      return juegoGolf();
    case 'blocks':
      return juegoBloques();
    case 'curling':
      return juegoCurling();
    case 'billar':
      return juegoBillar();
    case 'padel':
      return juegoPadel();
    case 'reflex':
      return juegoJefe();
  }
}

/* ---------- 1. Diana móvil ---------- */
function juegoDiana(): JuegoMinijuego {
  let t = 0;
  let x = 320;
  let y = 180;
  let ttl = 2;
  let r = 34;
  let velocidad = 1;
  let fase = 0;
  const nuevo = (): void => {
    fase += 0.9;
    r = Math.max(22, 40 - fase * 1.2);
    ttl = 2.1;
    velocidad = 1 + fase * 0.13;
  };
  return {
    update(dt) {
      t += dt;
      ttl -= dt;
      x = 320 + Math.sin(t * 1.25 * velocidad) * 200;
      y = 180 + Math.sin(t * 1.9 * velocidad + 1.2) * 105;
      if (ttl <= 0) {
        // el fallo lo registra el runner mediante un evento interno
        (this as unknown as { _fallo?: boolean })._fallo = true;
        nuevo();
      }
    },
    draw(ctx, api) {
      fondoCancha(ctx, '#0f2744', '#38bdf8');
      for (let i = 0; i < 5; i += 1) pRect(ctx, 80 + i * 120, 44, 2, 272, 'rgba(255,255,255,0.05)');
      const pct = Math.max(0, ttl / 2.1);
      pAnillo(ctx, x, y, r + 10, 'rgba(2,6,23,0.8)', 8);
      pAnillo(ctx, x, y, r + 10, '#f8fafc', 3);
      pAnillo(ctx, x, y, r + 10, '#d6fe00', 4);
      ctx.strokeStyle = '#d6fe00';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(Math.round(x), Math.round(y), r + 10, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
      ctx.stroke();
      pCirculo(ctx, x, y, r, '#0b1020');
      pCirculo(ctx, x, y, r - 4, '#d6fe00');
      pCirculo(ctx, x, y, r * 0.42, '#ffffff');
      pTexto(ctx, 'CLIC', x, y + 1, 11, '#07120b');
      void api;
    },
    onDown(px, py, api) {
      if (Math.hypot(px - x, py - y) <= r + 14) {
        api.puntuar(25);
        nuevo();
      } else {
        api.fallar();
        api.sonar('fallo');
      }
    },
  };
}

/* ---------- 2. Muro infinito ---------- */
function juegoMuro(): JuegoMinijuego {
  let bolaY = 90;
  let bolaX = 320;
  let vel = 190;
  let dirX = 1;
  const zonaY = 278;
  let zonaX = 320;
  let rebote = 0;
  let espera = 0;
  return {
    update(dt, api) {
      if (espera > 0) {
        espera -= dt;
        if (espera <= 0) {
          bolaY = 90;
          bolaX = 120 + api.semilla() * 400;
          dirX = api.semilla() < 0.5 ? -1 : 1;
          vel = Math.min(330, 190 + api.combo * 8);
          zonaX = 120 + api.semilla() * 400;
        }
        return;
      }
      bolaY += vel * dt;
      bolaX += dirX * 150 * dt;
      if (bolaX < 70 || bolaX > 570) dirX *= -1;
      if (bolaY > zonaY - 12) {
        // Si cruza la zona sin golpear, fallo.
        if (rebote === 0) {
          api.fallar();
          api.sonar('fallo');
          espera = 0.45;
          rebote = 1;
        }
      }
    },
    draw(ctx, api) {
      fondoCancha(ctx, '#0d3320', '#4ade80');
      // Muro superior de ladrillos.
      for (let f = 0; f < 3; f += 1) {
        for (let c = 0; c < 10; c += 1) {
          pRect(ctx, 64 + c * 52, 40 + f * 18, 48, 14, f % 2 === 0 ? '#475569' : '#334155');
          pMarco(ctx, 64 + c * 52, 40 + f * 18, 48, 14, '#0b1020', 2);
        }
      }
      // Franja de golpeo.
      pRect(ctx, 60, zonaY - 16, 520, 32, 'rgba(74,222,128,0.28)');
      pMarco(ctx, 60, zonaY - 16, 520, 32, '#4ade80', 3);
      pTexto(ctx, 'GOLPEA AQUÍ', 320, zonaY + 28, 11, '#bbf7d0');
      // Raqueta del jugador debajo de la zona.
      pRect(ctx, zonaX - 42, zonaY + 48, 84, 10, '#0b1020');
      pRect(ctx, zonaX - 40, zonaY + 50, 80, 6, '#d6fe00');
      if (espera <= 0) {
        pBola(ctx, bolaX, bolaY, 11);
        pRect(ctx, bolaX - 14, bolaY + 12, 28, 4, 'rgba(0,0,0,0.25)');
      }
      pTexto(ctx, `VELOCIDAD x${(1 + (vel - 190) / 110).toFixed(1)}`, 320, 328, 11, '#d1fae5');
      void api;
    },
    onDown(_x, _y, api) {
      if (espera > 0) return;
      const dist = Math.abs(bolaY - zonaY);
      if (dist <= 26) {
        api.puntuar(dist <= 10 ? 40 : 25);
        api.sonar('golpe');
      } else {
        api.fallar();
        api.sonar('fallo');
      }
      espera = 0.3;
    },
  };
}

/* ---------- 3. Portero de saques ---------- */
function juegoPortero(): JuegoMinijuego {
  let cursor = 0.12;
  let dir = 1;
  let zona = 0.5;
  let anchoZona = 0.14;
  let portero = 0.5;
  let porteroDir = 1;
  const nuevo = (api: ApiJuego): void => {
    zona = 0.16 + api.semilla() * 0.68;
    anchoZona = 0.15;
    portero = api.semilla();
  };
  return {
    update(dt, api) {
      cursor += dir * dt * 0.88;
      if (cursor >= 0.92) {
        cursor = 0.92;
        dir = -1;
      } else if (cursor <= 0.08) {
        cursor = 0.08;
        dir = 1;
      }
      portero += porteroDir * dt * 0.55;
      if (portero >= 0.86 || portero <= 0.14) porteroDir *= -1;
      void api;
    },
    draw(ctx, api) {
      fondoCancha(ctx, '#0b2a1a', '#38bdf8');
      // Portería pixelada.
      pRect(ctx, 100, 70, 440, 150, '#071120');
      pMarco(ctx, 100, 70, 440, 150, '#f8fafc', 6);
      for (let i = 1; i < 12; i += 1) pRect(ctx, 100 + i * 36, 76, 1, 138, 'rgba(255,255,255,0.14)');
      for (let i = 1; i < 5; i += 1) pRect(ctx, 104, 70 + i * 28, 432, 1, 'rgba(255,255,255,0.14)');
      // Portero.
      const px = 120 + portero * 400;
      pRect(ctx, px - 18, 112, 36, 46, '#0b1020');
      pRect(ctx, px - 16, 114, 32, 42, '#facc15');
      pRect(ctx, px - 10, 98, 20, 18, '#0b1020');
      pRect(ctx, px - 8, 100, 16, 14, '#e0b48d');
      // Zona verde.
      const zx = 60 + zona * 520;
      const zw = anchoZona * 520;
      pRect(ctx, zx - zw / 2, 248, zw, 54, 'rgba(74,222,128,0.35)');
      pMarco(ctx, zx - zw / 2, 248, zw, 54, '#d6fe00', 3);
      // Marcador móvil.
      const cx = 60 + cursor * 520;
      pRect(ctx, cx - 5, 232, 10, 86, '#f8fafc');
      pRect(ctx, cx - 2, 232, 4, 86, '#38bdf8');
      pTexto(ctx, 'ESPACIO / CLIC EN LA ZONA VERDE', 320, 326, 12, '#e0f2fe');
      void api;
    },
    onDown(_x, _y, api) {
      const dist = Math.abs(cursor - zona);
      if (dist <= anchoZona * 0.34) {
        api.puntuar(35);
        api.sonar('acierto');
      } else if (dist <= anchoZona * 0.75) {
        api.puntuar(18);
      } else {
        api.fallar();
        api.sonar('fallo');
      }
      nuevo(api);
    },
    onKey(code, abajo, api) {
      if (abajo && (code === 'Space' || code === 'Enter')) this.onDown?.(0, 0, api);
    },
  };
}

/* ---------- 4. Home run ---------- */
function juegoHomerun(): JuegoMinijuego {
  let bolaX = 520;
  let bolaY = 90;
  let t = 0;
  let duracion = 0.9;
  let volando = false;
  let vuelo = 0;
  let vueloX = 0;
  let vueloY = 0;
  let resultado: 'home' | 'hit' | 'fallo' | null = null;
  let cartel = 0;
  const lanzar = (api: ApiJuego): void => {
    duracion = Math.max(0.48, 0.86 - api.combo * 0.025);
    t = 0;
    bolaX = 520;
    bolaY = 90;
    volando = false;
    resultado = null;
  };
  lanzar({ semilla: () => 0.5 } as ApiJuego);
  const puntoImpactoX = 250;
  const puntoImpactoY = 268;
  return {
    update(dt, api) {
      if (cartel > 0) {
        cartel -= dt;
        if (cartel <= 0) lanzar(api);
        return;
      }
      if (!volando) {
        t += dt;
        const k = Math.min(1, t / duracion);
        bolaX = 520 + (puntoImpactoX - 520) * k;
        bolaY = 90 + (puntoImpactoY - 90) * k * k + Math.sin(k * Math.PI) * -60;
        if (k >= 1) {
          api.fallar();
          api.sonar('fallo');
          resultado = 'fallo';
          cartel = 0.5;
        }
      } else {
        vuelo += dt;
        vueloX = puntoImpactoX + 380 * vuelo;
        vueloY = puntoImpactoY - 300 * vuelo + 260 * vuelo * vuelo;
        if (vuelo > 1.1) {
          cartel = 0.25;
        }
      }
    },
    draw(ctx, api) {
      fondoCancha(ctx, '#14532d', '#fde68a');
      // Cielo y grada del estadio.
      pRect(ctx, 16, 16, ANCHO - 32, 86, '#0c2340');
      for (let i = 0; i < 50; i += 1) {
        pRect(ctx, 24 + (i * 37) % 580, 24 + (i * 13) % 66, 4, 4, ['#f87171', '#facc15', '#38bdf8', '#f8fafc'][i % 4] ?? '#fff');
      }
      // Líneas del campo y valla.
      pRect(ctx, 16, 100, ANCHO - 32, 5, '#f8fafc');
      pRect(ctx, 250, 100, 4, 250, 'rgba(255,255,255,0.45)');
      pRect(ctx, 430, 120, 4, 210, 'rgba(255,255,255,0.2)');
      // Bateador.
      pRect(ctx, 282, 252, 22, 58, '#0b1020');
      pRect(ctx, 285, 255, 16, 52, '#f8fafc');
      pRect(ctx, 288, 222, 18, 22, '#0b1020');
      pRect(ctx, 291, 225, 12, 16, '#e0b48d');
      pRect(ctx, 303, 244, 46, 8, '#0b1020');
      pRect(ctx, 305, 246, 42, 4, '#d6fe00');
      // Zona de impacto.
      if (!volando && cartel <= 0) {
        pAnillo(ctx, puntoImpactoX, puntoImpactoY, 26, 'rgba(214,254,0,0.35)', 8);
        pAnillo(ctx, puntoImpactoX, puntoImpactoY, 26, '#d6fe00', 3);
        pBola(ctx, bolaX, bolaY, 10);
      } else if (volando) {
        pBola(ctx, vueloX, vueloY, 10);
      }
      if (resultado === 'home') pTexto(ctx, '¡HOME RUN!', 320, 160, 34, '#fde047');
      if (resultado === 'hit') pTexto(ctx, '¡BUEN BATAZO!', 320, 160, 28, '#4ade80');
      if (resultado === 'fallo') pTexto(ctx, 'FALLO', 320, 160, 28, '#f87171');
      pTexto(ctx, 'CLIC / ESPACIO AL CRUZAR EL ARO', 320, 338, 12, '#fef9c3');
      void api;
    },
    onDown(_x, _y, api) {
      if (volando || cartel > 0) return;
      const k = Math.min(1, t / duracion);
      const bx = 520 + (puntoImpactoX - 520) * k;
      const by = 90 + (puntoImpactoY - 90) * k * k + Math.sin(k * Math.PI) * -60;
      const dist = Math.hypot(bx - puntoImpactoX, by - puntoImpactoY);
      if (dist <= 26) {
        volando = true;
        vuelo = 0;
        resultado = 'home';
        api.puntuar(50);
        api.sonar('acierto');
      } else if (dist <= 58) {
        volando = true;
        vuelo = 0;
        resultado = 'hit';
        api.puntuar(22);
        api.sonar('golpe');
      } else {
        api.fallar();
        api.sonar('fallo');
        resultado = 'fallo';
        cartel = 0.5;
      }
    },
    onKey(code, abajo, api) {
      if (abajo && (code === 'Space' || code === 'Enter')) this.onDown?.(0, 0, api);
    },
  };
}

/* ---------- 5. Vóley ---------- */
function juegoVoley(): JuegoMinijuego {
  let bolaX = 320;
  let bolaY = -20;
  let vel = 130;
  let espera = 0.25;
  let elevada = 0;
  let rebotes = 0;
  const nueva = (api: ApiJuego): void => {
    bolaX = 110 + api.semilla() * 420;
    bolaY = 40;
    vel = Math.min(340, 140 + api.combo * 10);
    elevada = 0;
    rebotes = 0;
  };
  return {
    update(dt, api) {
      if (espera > 0) {
        espera -= dt;
        if (espera <= 0) nueva(api);
        return;
      }
      if (elevada > 0) {
        elevada -= dt;
        bolaY -= 260 * dt;
        if (elevada <= 0) {
          nueva(api);
        }
        return;
      }
      bolaY += vel * dt;
      if (bolaY > 292) {
        api.fallar();
        api.sonar('fallo');
        espera = 0.45;
      }
    },
    draw(ctx, api) {
      fondoCancha(ctx, '#0c4a6e', '#fde68a');
      // Red.
      pRect(ctx, 170, 120, 4, 200, '#f8fafc');
      pRect(ctx, 466, 120, 4, 200, '#f8fafc');
      for (let i = 0; i < 12; i += 1) pRect(ctx, 174, 126 + i * 16, 292, 2, 'rgba(255,255,255,0.35)');
      // Suelo y zona de recepción.
      pRect(ctx, 16, 292, 608, 8, '#fde68a');
      pRect(ctx, 16, 300, 608, 44, '#b45309');
      // Jugador.
      pRect(ctx, 270, 256, 100, 8, '#0b1020');
      pRect(ctx, 272, 258, 96, 4, '#d6fe00');
      pRect(ctx, 300, 268, 40, 28, '#0b1020');
      pRect(ctx, 303, 270, 34, 24, '#d6fe00');
      if (espera <= 0) {
        pCaja(ctx, 16, 330, 150, 18, '#0b2c3e', '#38bdf8', 2);
        pTexto(ctx, `COMBO x${api.mult}`, 91, 339, 11, '#bae6fd');
        pBola(ctx, bolaX, bolaY, 12, '#fef08a');
        pRect(ctx, bolaX - 14, 296, 28, 5, 'rgba(0,0,0,0.35)');
      }
      pTexto(ctx, 'CLIC / ESPACIO PARA DEVOLVER', 420, 340, 11, '#e0f2fe');
    },
    onDown(_x, _y, api) {
      if (espera > 0 || elevada > 0) return;
      if (bolaY >= 210) {
        api.puntuar(bolaY >= 252 ? 35 : 22);
        api.sonar('golpe');
        elevada = 0.28;
        rebotes += 1;
      } else {
        api.fallar();
        api.sonar('fallo');
        espera = 0.4;
      }
      void rebotes;
    },
    onKey(code, abajo, api) {
      if (abajo && (code === 'Space' || code === 'Enter')) this.onDown?.(0, 0, api);
    },
  };
}

/* ---------- 6. Canasta ---------- */
function juegoCanasta(): JuegoMinijuego {
  let aroX = 320;
  let aroDir = 1;
  let flecha = 0.5;
  let flechaDir = 1;
  let volando = 0;
  let desdeX = 320;
  let haciaX = 320;
  let resuelto: 'dentro' | 'fuera' | null = null;
  let cartel = 0;
  const nuevo = (api: ApiJuego): void => {
    aroX = 180 + api.semilla() * 280;
    flecha = 0.2;
    flechaDir = 1;
    resuelto = null;
    volando = 0;
    cartel = 0;
  };
  return {
    update(dt, api) {
      if (cartel > 0) {
        cartel -= dt;
        if (cartel <= 0) nuevo(api);
        return;
      }
      if (volando > 0) {
        volando -= dt;
        if (volando <= 0) {
          const dist = Math.abs((desdeX + (flecha - 0.5) * 360) - aroX);
          void dist;
          cartel = 0.35;
        }
        return;
      }
      aroX += aroDir * dt * (60 + api.combo * 4);
      if (aroX > 520 || aroX < 120) aroDir *= -1;
      flecha += flechaDir * dt * 0.95;
      if (flecha >= 0.95 || flecha <= 0.05) flechaDir *= -1;
    },
    draw(ctx, api) {
      fondoCancha(ctx, '#7c2d12', '#fde68a');
      // Aro y tablero.
      pRect(ctx, aroX - 34, 62, 68, 44, '#0b1020');
      pRect(ctx, aroX - 31, 65, 62, 38, '#f8fafc');
      pMarco(ctx, aroX - 15, 74, 30, 22, '#ef4444', 3);
      pRect(ctx, aroX - 22, 102, 44, 6, '#0b1020');
      pRect(ctx, aroX - 20, 103, 40, 4, '#f97316');
      // Red.
      for (let i = 0; i < 5; i += 1) pRect(ctx, aroX - 18 + i * 8, 108, 2, 18, 'rgba(255,255,255,0.6)');
      // Jugador y bola.
      pRect(ctx, 296, 250, 48, 70, '#0b1020');
      pRect(ctx, 300, 252, 40, 64, '#38bdf8');
      pRect(ctx, 308, 228, 24, 24, '#0b1020');
      pRect(ctx, 311, 231, 18, 18, '#e0b48d');
      if (resuelto && cartel > 0) {
        const tx = desdeX + (haciaX - desdeX) * 0.7;
        pBola(ctx, tx, 130, 11, '#f97316');
        pTexto(ctx, resuelto === 'dentro' ? '¡CANASTA!' : 'FUERA', 320, 190, 26, resuelto === 'dentro' ? '#4ade80' : '#f87171');
      } else {
        pBola(ctx, desdeX, 248, 11, '#f97316');
        // Flecha de potencia que apunta al aro.
        const fx = 80 + flecha * 480;
        pRect(ctx, 80, 300, 480, 22, '#0b1020');
        pRect(ctx, 84, 304, 472, 14, '#1e293b');
        pRect(ctx, 84, 304, (flecha * 472), 14, '#f97316');
        pRect(ctx, fx - 6, 286, 12, 44, '#f8fafc');
        pRect(ctx, aroX - 4, 286, 8, 44, '#4ade80');
        pTexto(ctx, 'CLIC / ESPACIO PARA LANZAR', 320, 338, 12, '#ffedd5');
      }
      void api;
    },
    onDown(_x, _y, api) {
      if (volando > 0 || cartel > 0) return;
      const fx = 80 + flecha * 480;
      const dist = Math.abs(fx - aroX);
      desdeX = 320;
      haciaX = aroX;
      volando = 0.42;
      if (dist <= 24) {
        resuelto = 'dentro';
        api.puntuar(35);
        api.sonar('acierto');
      } else if (dist <= 58) {
        resuelto = 'dentro';
        api.puntuar(18);
        api.sonar('golpe');
      } else {
        resuelto = 'fuera';
        api.fallar();
        api.sonar('fallo');
      }
      void haciaX;
    },
    onKey(code, abajo, api) {
      if (abajo && (code === 'Space' || code === 'Enter')) this.onDown?.(0, 0, api);
    },
  };
}

/* ---------- 7. Bolos con saques ---------- */
function juegoBolos(): JuegoMinijuego {
  interface Bolo {
    x: number;
    y: number;
    vivo: boolean;
  }
  const crearBolos = (): Bolo[] => {
    const out: Bolo[] = [];
    for (let f = 0; f < 4; f += 1) {
      for (let c = 0; c <= f; c += 1) {
        out.push({ x: 320 + (c - f / 2) * 34, y: 86 + f * 30, vivo: true });
      }
    }
    return out;
  };
  let bolos = crearBolos();
  let cursor = 0.15;
  let dir = 1;
  let zona = 0.5;
  let bola: { x: number; y: number; vx: number; vy: number; activa: boolean } = {
    x: 320,
    y: 320,
    vx: 0,
    vy: 0,
    activa: false,
  };
  let cartel = 0;
  let derribadosRonda = 0;
  const nuevo = (api: ApiJuego): void => {
    zona = 0.2 + api.semilla() * 0.6;
    cursor = 0.12;
    dir = 1;
    bola = { x: 320, y: 320, vx: 0, vy: 0, activa: false };
    if (bolos.every((b) => !b.vivo)) bolos = crearBolos();
  };
  return {
    update(dt, api) {
      if (cartel > 0) {
        cartel -= dt;
        if (cartel <= 0) {
          if (bolos.every((b) => !b.vivo)) bolos = crearBolos();
          nuevo(api);
        }
        return;
      }
      if (bola.activa) {
        bola.x += bola.vx * dt;
        bola.y += bola.vy * dt;
        for (const b of bolos) {
          if (b.vivo && Math.hypot(b.x - bola.x, b.y - bola.y) < 20) {
            b.vivo = false;
            derribadosRonda += 1;
          }
        }
        if (bola.y < 48 || bola.x < 40 || bola.x > 600) {
          bola.activa = false;
          if (derribadosRonda > 0) {
            api.puntuar(derribadosRonda * 12);
            api.sonar('golpe');
          } else {
            api.fallar();
            api.sonar('fallo');
          }
          cartel = 0.35;
        }
        return;
      }
      cursor += dir * dt * 0.95;
      if (cursor >= 0.94 || cursor <= 0.06) dir *= -1;
    },
    draw(ctx) {
      fondoCancha(ctx, '#3b2410', '#f59e0b');
      // Pista de bolos.
      pRect(ctx, 96, 50, 448, 258, '#b45309');
      pMarco(ctx, 96, 50, 448, 258, '#fde68a', 4);
      for (let i = 0; i < 6; i += 1) {
        pRect(ctx, 104, 70 + i * 40, 432, 2, 'rgba(0,0,0,0.2)');
      }
      // Bolos.
      for (const b of bolos) {
        if (!b.vivo) continue;
        pRect(ctx, b.x - 8, b.y - 16, 16, 26, '#0b1020');
        pRect(ctx, b.x - 6, b.y - 14, 12, 22, '#f8fafc');
        pRect(ctx, b.x - 5, b.y - 8, 10, 3, '#ef4444');
        pRect(ctx, b.x - 3, b.y - 12, 6, 8, '#f8fafc');
      }
      if (bola.activa) pBola(ctx, bola.x, bola.y, 12, '#d6fe00');
      else {
        pBola(ctx, 320, 320, 12, '#d6fe00');
        const zx = 80 + zona * 480;
        pRect(ctx, zx - 34, 296, 68, 22, 'rgba(214,254,0,0.3)');
        pMarco(ctx, zx - 34, 296, 68, 22, '#d6fe00', 2);
        pTexto(ctx, 'SAQUE', zx, 270, 10, '#d6fe00');
      }
      const cx = 80 + cursor * 480;
      pRect(ctx, 80, 334, 480, 14, '#0b1020');
      pRect(ctx, 83, 337, 474, 8, '#1e293b');
      pRect(ctx, 83, 337, cursor * 474, 8, '#f59e0b');
      pRect(ctx, cx - 4, 328, 8, 26, '#f8fafc');
      pTexto(ctx, 'CLIC / ESPACIO PARA SOLTAR EL SAQUE', 320, 28, 11, '#fde68a');
    },
    onDown(_x, _y, api) {
      if (bola.activa || cartel > 0) return;
      const dist = Math.abs(cursor - zona);
      if (dist <= 0.07) {
        bola = { x: 320, y: 320, vx: (cursor - 0.5) * 180, vy: -390, activa: true };
        derribadosRonda = 0;
        api.sonar('golpe');
      } else {
        api.fallar();
        api.sonar('fallo');
        cartel = 0.3;
        api.puntuar(0);
        // se fuerza nueva ronda tras el cartel
        derribadosRonda = 0;
        bola.activa = false;
        // lanzar bola desviada para animar el fallo
        bola = { x: 320, y: 320, vx: cursor < 0.5 ? -260 : 260, vy: -280, activa: true };
      }
    },
    onKey(code, abajo, api) {
      if (abajo && (code === 'Space' || code === 'Enter')) this.onDown?.(0, 0, api);
    },
  };
}

/* ---------- 8. Golf-tenis ---------- */
function juegoGolf(): JuegoMinijuego {
  const hoyoX = 548;
  const hoyoY = 180;
  let barra = 0.05;
  let dir = 1;
  let bolaX = 86;
  let bolaY = 180;
  let recorrido = 0;
  let fase: 'apuntar' | 'rodando' | 'resultado' = 'apuntar';
  let viento = 0;
  let cartel = 0;
  let puntos = 0;
  const nueva = (api: ApiJuego): void => {
    viento = (api.semilla() * 2 - 1) * 70;
    barra = 0.05;
    dir = 1;
    bolaX = 86;
    bolaY = 180;
    recorrido = 0;
    fase = 'apuntar';
    cartel = 0;
  };
  return {
    update(dt, api) {
      if (fase === 'resultado') {
        cartel -= dt;
        if (cartel <= 0) nueva(api);
        return;
      }
      if (fase === 'apuntar') {
        barra += dir * dt * 0.85;
        if (barra >= 0.98 || barra <= 0.02) dir *= -1;
        return;
      }
      recorrido += dt;
      const meta = 96 + barra * 380;
      const k = Math.min(1, recorrido / 1.05);
      const avance = meta * k;
      bolaX = 86 + avance;
      bolaY = 180 + Math.sin(k * Math.PI * 2) * 8 + (viento * k * k) / 26;
      if (k >= 1) {
        const dist = Math.hypot(bolaX - hoyoX, bolaY - hoyoY);
        fase = 'resultado';
        cartel = 0.65;
        if (dist < 34) {
          puntos = 45;
          api.puntuar(45);
          api.sonar('acierto');
        } else if (dist < 80) {
          puntos = 24;
          api.puntuar(24);
          api.sonar('golpe');
        } else if (dist < 140) {
          puntos = 10;
          api.puntuar(10);
        } else {
          api.fallar();
          api.sonar('fallo');
        }
      }
    },
    draw(ctx) {
      fondoCancha(ctx, '#3f7d20', '#d9f99d');
      // Green y bunker.
      pRect(ctx, 60, 112, 520, 136, '#65a30d');
      pRect(ctx, 490, 90, 118, 164, '#84cc16');
      pRect(ctx, 250, 74, 70, 34, '#fde68a');
      pTexto(ctx, 'BUNKER', 285, 91, 9, '#78350f');
      // Hoyo y bandera.
      pCirculo(ctx, hoyoX, hoyoY, 12, '#0b1020');
      pCirculo(ctx, hoyoX, hoyoY, 9, '#020617');
      pRect(ctx, hoyoX - 1, hoyoY - 62, 2, 62, '#f8fafc');
      pRect(ctx, hoyoX + 1, hoyoY - 62, 26, 14, '#ef4444');
      // Viento.
      pTexto(ctx, `VIENTO ${viento >= 0 ? '→' : '←'} ${Math.abs(Math.round(viento))}`, 320, 36, 12, '#ecfccb');
      // Bola y trayectoria.
      pBola(ctx, bolaX, bolaY, 9, '#fef08a');
      if (fase === 'apuntar') {
        const bx = 86;
        pRect(ctx, bx - 10, 70, 20, 220, '#0b1020');
        pRect(ctx, bx - 6, 74, 12, 212, '#14532d');
        pRect(ctx, bx - 6, 286 - barra * 212, 12, barra * 212, '#facc15');
        pRect(ctx, bx - 12, 286 - barra * 212 - 3, 24, 6, '#f8fafc');
        pTexto(ctx, 'CLIC / ESPACIO PARA EL SWING', 380, 320, 12, '#f7fee7');
        // Línea de distancia.
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(86, 180);
        ctx.lineTo(86 + (96 + barra * 380), 180);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (fase === 'resultado') {
        pTexto(ctx, puntos >= 45 ? '¡HOYO EN UNO!' : puntos > 0 ? 'CERCA DEL HOYO' : 'FUERA DEL GREEN', 320, 270, 20, puntos >= 45 ? '#fde047' : puntos > 0 ? '#d9f99d' : '#fca5a5');
      }
    },
    onDown(_x, _y, api) {
      if (fase !== 'apuntar') return;
      fase = 'rodando';
      recorrido = 0;
      api.sonar('golpe');
    },
    onKey(code, abajo, api) {
      if (abajo && (code === 'Space' || code === 'Enter')) this.onDown?.(0, 0, api);
    },
  };
}

/* ---------- 9. Rompebloques ---------- */
function juegoBloques(): JuegoMinijuego {
  interface Bloque {
    x: number;
    y: number;
    w: number;
    h: number;
    hp: number;
    color: string;
  }
  const colores = ['#d6fe00', '#38bdf8', '#fb923c'];
  const crear = (filaExtra = 0): Bloque[] => {
    const out: Bloque[] = [];
    for (let r = 0; r < 4 + filaExtra; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        out.push({
          x: 56 + c * 68,
          y: 52 + r * 36,
          w: 60,
          h: 28,
          hp: r < 2 ? 2 : 1,
          color: colores[r % colores.length] ?? '#d6fe00',
        });
      }
    }
    return out;
  };
  let bloques = crear();
  let nivel = 0;
  let destello = 0;
  return {
    update(dt) {
      if (destello > 0) destello -= dt;
    },
    draw(ctx) {
      fondoCancha(ctx, '#1e1b4b', '#a78bfa');
      for (const b of bloques) {
        if (b.hp <= 0) continue;
        pRect(ctx, b.x - 3, b.y - 3, b.w + 6, b.h + 6, '#0b1020');
        pRect(ctx, b.x, b.y, b.w, b.h, b.hp > 1 ? '#f8fafc' : b.color);
        pRect(ctx, b.x + 4, b.y + 4, b.w - 8, 4, 'rgba(255,255,255,0.45)');
        if (b.hp > 1) pTexto(ctx, '2', b.x + b.w / 2, b.y + b.h / 2 + 1, 12, '#0f172a');
      }
      pTexto(ctx, `NIVEL ${nivel + 1}`, 320, 330, 12, '#ddd6fe');
      void destello;
    },
    onDown(px, py, api) {
      let tocado = false;
      for (const b of bloques) {
        if (b.hp > 0 && px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
          b.hp -= 1;
          api.puntuar(20);
          api.sonar('golpe');
          tocado = true;
          destello = 0.1;
          break;
        }
      }
      if (!tocado) {
        api.fallar();
        api.sonar('fallo');
      }
      if (bloques.every((b) => b.hp <= 0)) {
        api.puntuar(80);
        nivel += 1;
        bloques = crear(Math.min(2, nivel));
      }
    },
  };
}

/* ---------- 10. Curling con dejadas ---------- */
function juegoCurling(): JuegoMinijuego {
  let cursor = 0.12;
  let dir = 1;
  let cargando = false;
  let deslizando = 0;
  let valor = 0.5;
  let fase: 'preparar' | 'deslizar' | 'resultado' = 'preparar';
  let cartel = 0;
  let mensaje = '';
  let puntos = 0;
  const nueva = (): void => {
    cursor = 0.12;
    dir = 1;
    cargando = false;
    fase = 'preparar';
    deslizando = 0;
  };
  return {
    update(dt, api) {
      if (fase === 'resultado') {
        cartel -= dt;
        if (cartel <= 0) nueva();
        return;
      }
      if (fase === 'preparar') {
        cursor += dir * dt * 0.9;
        if (cursor >= 0.94 || cursor <= 0.06) dir *= -1;
        void cargando;
        return;
      }
      deslizando += dt;
      if (deslizando >= 0.9) {
        fase = 'resultado';
        cartel = 0.7;
        const dist = Math.abs(valor - 0.5);
        if (dist <= 0.08) {
          puntos = 45;
          mensaje = '¡EN LA CASA!';
          api.puntuar(45);
          api.sonar('acierto');
        } else if (dist <= 0.2) {
          puntos = 24;
          mensaje = 'CERCA';
          api.puntuar(24);
          api.sonar('golpe');
        } else if (dist <= 0.34) {
          puntos = 10;
          mensaje = 'CORTINA';
          api.puntuar(10);
        } else {
          puntos = 0;
          mensaje = 'FUERA';
          api.fallar();
          api.sonar('fallo');
        }
      }
    },
    draw(ctx) {
      fondoCancha(ctx, '#dbeafe', '#38bdf8');
      // Pista de hielo.
      pRect(ctx, 140, 38, 360, 284, '#bae6fd');
      pMarco(ctx, 140, 38, 360, 284, '#0ea5e9', 4);
      // Casa (dianas concéntricas).
      pCirculo(ctx, 320, 120, 70, '#ef4444');
      pCirculo(ctx, 320, 120, 52, '#f8fafc');
      pCirculo(ctx, 320, 120, 34, '#3b82f6');
      pCirculo(ctx, 320, 120, 16, '#f8fafc');
      // Línea de salida y piedra.
      pRect(ctx, 140, 286, 360, 5, '#f8fafc');
      if (fase === 'preparar') {
        const k = Math.abs(cursor - 0.5) * 2;
        pBola(ctx, 320, 300, 12, '#94a3b8');
        const cx = 170 + cursor * 300;
        pRect(ctx, 170, 330, 300, 16, '#0b1020');
        pRect(ctx, 174, 334, 292, 8, '#1e293b');
        pRect(ctx, 174 + Math.max(0, cx - 176), 334, 8, 8, '#f8fafc');
        void k;
        pTexto(ctx, 'MANTÉN Y SUELTA EN EL CENTRO', 320, 24, 11, '#0c4a6e');
      } else {
        const k = fase === 'deslizar' ? Math.min(1, deslizando / 0.9) : 1;
        const x = lerp(320, 320 + (valor - 0.5) * 280, k);
        const y = lerp(300, 126, k);
        pBola(ctx, x, y, 12, '#94a3b8');
        // Barra de precisión con la zona central.
        pRect(ctx, 170, 330, 300, 16, '#0b1020');
        pRect(ctx, 174, 334, 292, 8, '#1e293b');
        pRect(ctx, 174 + 292 * 0.42, 334, 292 * 0.16, 8, '#22c55e');
        pRect(ctx, 174 + (fase === 'deslizar' ? cursor : valor) * 292, 334, 6, 8, '#f8fafc');
        if (fase === 'resultado') pTexto(ctx, mensaje, 320, 48, 20, puntos > 0 ? '#166534' : '#b91c1c');
      }
    },
    onDown(_x, _y, api) {
      if (fase !== 'preparar') return;
      if (!cargando) {
        cargando = true;
        return;
      }
      valor = cursor;
      cargando = false;
      fase = 'deslizar';
      deslizando = 0;
      api.sonar('golpe');
    },
    onUp(_x, _y, api) {
      if (fase === 'preparar' && cargando) {
        valor = cursor;
        cargando = false;
        fase = 'deslizar';
        deslizando = 0;
        api.sonar('golpe');
      }
    },
    onKey(code, abajo, api) {
      if (!abajo && (code === 'Space' || code === 'Enter')) {
        if (fase === 'preparar' && cargando) {
          valor = cursor;
          cargando = false;
          fase = 'deslizar';
          deslizando = 0;
          api.sonar('golpe');
        }
      } else if (abajo && (code === 'Space' || code === 'Enter') && fase === 'preparar') {
        cargando = true;
      }
      void api;
    },
  };
}

/* ---------- 11. Billar de rebotes ---------- */
function juegoBillar(): JuegoMinijuego {
  interface BolaBillar {
    x: number;
    y: number;
    viva: boolean;
    color: string;
  }
  const crearObjetivos = (): BolaBillar[] => {
    const colores = ['#facc15', '#ef4444', '#38bdf8', '#a855f7', '#4ade80', '#fb923c'];
    return colores.map((color, i) => ({
      x: 150 + (i % 3) * 170 + (i > 2 ? 60 : 0),
      y: 96 + Math.floor(i / 3) * 70,
      viva: true,
      color,
    }));
  };
  let objetivos = crearObjetivos();
  const bola = { x: 320, y: 292, vx: 0, vy: 0, activa: false, rebotes: 0 };
  let giro = 0;
  let punteroX = 320;
  let punteroY = 180;
  return {
    update(dt, api) {
      if (!bola.activa) return;
      giro += dt * 8;
      bola.x += bola.vx * dt;
      bola.y += bola.vy * dt;
      const izq = 64;
      const der = 576;
      const arriba = 46;
      const abajo = 314;
      if (bola.x < izq + 12) {
        bola.x = izq + 12;
        bola.vx = Math.abs(bola.vx);
        bola.rebotes += 1;
      } else if (bola.x > der - 12) {
        bola.x = der - 12;
        bola.vx = -Math.abs(bola.vx);
        bola.rebotes += 1;
      }
      if (bola.y < arriba + 12) {
        bola.y = arriba + 12;
        bola.vy = Math.abs(bola.vy);
        bola.rebotes += 1;
      } else if (bola.y > abajo - 12) {
        bola.y = abajo - 12;
        bola.vy = -Math.abs(bola.vy);
        bola.rebotes += 1;
      }
      let golpeada = false;
      for (const o of objetivos) {
        if (o.viva && Math.hypot(o.x - bola.x, o.y - bola.y) < 26) {
          o.viva = false;
          api.puntuar(30);
          api.sonar('golpe');
          golpeada = true;
          // redirige ligeramente hacia la siguiente bola viva
          const siguiente = objetivos.find((s) => s.viva);
          if (siguiente) {
            const ang = Math.atan2(siguiente.y - bola.y, siguiente.x - bola.x);
            const vel = Math.hypot(bola.vx, bola.vy);
            bola.vx = Math.cos(ang) * vel;
            bola.vy = Math.sin(ang) * vel;
          }
        }
      }
      if (golpeada) bola.rebotes = Math.max(0, bola.rebotes - 1);
      if (bola.rebotes >= 4 || (Math.hypot(bola.vx, bola.vy) < 60 && golpeada === false)) {
        bola.activa = false;
        if (objetivos.every((o) => !o.viva)) {
          objetivos = crearObjetivos();
          api.puntuar(60);
          api.sonar('acierto');
        }
      }
    },
    draw(ctx) {
      fondoCancha(ctx, '#064e3b', '#84cc16');
      // Mesa.
      pRect(ctx, 56, 38, 528, 284, '#78350f');
      pCaja(ctx, 64, 46, 512, 268, '#166534', '#a16207', 4);
      // Bolas objetivo.
      for (const o of objetivos) {
        if (!o.viva) continue;
        pBola(ctx, o.x, o.y, 12, o.color);
        pRect(ctx, o.x - 4, o.y - 4, 8, 8, 'rgba(255,255,255,0.5)');
      }
      pBola(ctx, bola.x, bola.y, 12, '#f8fafc');
      // Línea de mira mientras la bola está quieta.
      if (!bola.activa) {
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(Math.round(bola.x), Math.round(bola.y));
        ctx.lineTo(Math.round(punteroX), Math.round(punteroY));
        ctx.stroke();
        ctx.setLineDash([]);
      }
      pTexto(ctx, 'APUNTA CON EL RATÓN Y HAZ CLIC', 320, 334, 11, '#dcfce7');
      void giro;
    },
    onMove(x, y) {
      punteroX = x;
      punteroY = y;
    },
    onDown(x, y, api) {
      if (bola.activa) return;
      const dx = x - bola.x;
      const dy = y - bola.y;
      const len = Math.hypot(dx, dy);
      if (len < 8) return;
      bola.vx = (dx / len) * 420;
      bola.vy = (dy / len) * 420;
      bola.activa = true;
      bola.rebotes = 0;
      api.sonar('golpe');
    },
  };
}

/* ---------- 12. Pádel con paredes ---------- */
function juegoPadel(): JuegoMinijuego {
  let palaX = 320;
  let bolaX = 320;
  let bolaY = 120;
  let vx = 130;
  let vy = 145;
  let activa = true;
  let espera = 0.25;
  let puntoX = 0;
  let puntoY = 0;
  const nueva = (api: ApiJuego): void => {
    bolaX = 180 + api.semilla() * 280;
    bolaY = 60;
    vx = (api.semilla() < 0.5 ? -1 : 1) * (110 + api.combo * 6);
    vy = 135 + api.combo * 9;
    activa = true;
    puntoX = 0;
    puntoY = 0;
  };
  return {
    update(dt, api) {
      if (espera > 0) {
        espera -= dt;
        if (espera <= 0) nueva(api);
        return;
      }
      if (!activa) return;
      if (api.teclaIzq) palaX -= 360 * dt;
      if (api.teclaDer) palaX += 360 * dt;
      palaX = Math.max(96, Math.min(544, palaX));
      if (puntoX !== 0 || puntoY !== 0) {
        puntoX += (puntoX > 0 ? -1 : 1) * 320 * dt;
        puntoY -= 0;
        return;
      }
      bolaX += vx * dt;
      bolaY += vy * dt;
      if (bolaX < 96) {
        bolaX = 96;
        vx = Math.abs(vx);
      } else if (bolaX > 544) {
        bolaX = 544;
        vx = -Math.abs(vx);
      }
      if (bolaY < 64) {
        bolaY = 64;
        vy = Math.abs(vy);
      }
      if (bolaY > 280) {
        // Bola en zona de pala: si está alineada, sigue; si no, se pasa.
        if (bolaY > 322) {
          api.fallar();
          api.sonar('fallo');
          activa = false;
          espera = 0.4;
        }
      }
    },
    draw(ctx, api) {
      fondoCancha(ctx, '#115e59', '#5eead4');
      // Paredes de pádel (fondo y laterales).
      pRect(ctx, 80, 48, 480, 14, '#0f766e');
      pMarco(ctx, 80, 48, 480, 14, '#99f6e4', 2);
      pRect(ctx, 80, 48, 12, 250, '#0f766e');
      pRect(ctx, 548, 48, 12, 250, '#0f766e');
      // Red central.
      pRect(ctx, 80, 170, 480, 4, '#f8fafc');
      for (let i = 0; i < 16; i += 1) pRect(ctx, 80 + i * 30, 166, 2, 12, 'rgba(255,255,255,0.4)');
      // Pala del jugador.
      pCaja(ctx, palaX - 34, 292, 68, 26, '#0f172a', '#2dd4bf', 3);
      for (let i = 0; i < 4; i += 1) pRect(ctx, palaX - 24 + i * 14, 299, 8, 8, '#2dd4bf');
      pRect(ctx, palaX - 3, 318, 6, 18, '#e0b48d');
      if (espera <= 0 && activa) {
        pBola(ctx, bolaX, bolaY, 11, '#fef08a');
        if (bolaY > 250) pAnillo(ctx, palaX, 292, 44, 'rgba(45,212,191,0.5)', 4);
      }
      pTexto(ctx, 'MUEVE CON RATÓN O A/D · CLIC PARA DEVOLVER', 320, 344, 10, '#ccfbf1');
      void api;
    },
    onMove(x) {
      palaX = Math.max(96, Math.min(544, x));
    },
    onKey(code, abajo) {
      if (code === 'Space' || code === 'Enter') {
        void abajo;
      }
    },
    onDown(_x, _y, api) {
      if (espera > 0 || !activa) return;
      palaX = Math.max(96, Math.min(544, api.punteroX));
      if (bolaY >= 246 && Math.abs(bolaX - palaX) <= 56) {
        api.puntuar(bolaY >= 270 ? 30 : 20);
        api.sonar('golpe');
        // Rebote hacia la pared lateral en diagonal.
        vx = (bolaX < 320 ? -1 : 1) * (120 + api.combo * 6);
        vy = -(150 + api.combo * 10);
        puntoX = bolaX < 320 ? -1 : 1;
        puntoY = 1;
        espera = 0.08;
        // La bola sube y rebota en la pared; se relanza al cabo de un instante.
        window.setTimeout(() => {
          puntoX = 0;
          puntoY = 0;
          bolaX = 180 + Math.random() * 280;
          bolaY = 60;
          vx = (Math.random() < 0.5 ? -1 : 1) * (130 + api.combo * 6);
          vy = 150 + api.combo * 10;
          activa = true;
        }, 220);
      } else {
        api.fallar();
        api.sonar('fallo');
      }
    },
  };
}

/* ---------- 13. Jefe lanzapelotas ---------- */
function juegoJefe(): JuegoMinijuego {
  let carril = 1;
  let spawn = 0.4;
  let faseJefe = 0;
  const bolas: Array<{ carril: number; y: number; vel: number; jefe: boolean }> = [];
  return {
    update(dt, api) {
      faseJefe += dt;
      spawn -= dt;
      if (spawn <= 0) {
        spawn = Math.max(0.32, 0.82 - api.combo * 0.045);
        bolas.push({
          carril: Math.floor(api.semilla() * 3),
          y: 0,
          vel: 0.58 + api.combo * 0.06 + (api.semilla() < 0.15 ? 0.22 : 0),
          jefe: api.semilla() < 0.18,
        });
      }
      for (let i = bolas.length - 1; i >= 0; i -= 1) {
        const b = bolas[i];
        if (!b) continue;
        b.y += b.vel * dt;
        if (b.y >= 0.8 && b.y <= 0.92 && b.carril === carril) {
          api.puntuar(b.jefe ? 35 : 20);
          api.sonar('golpe');
          bolas.splice(i, 1);
        } else if (b.y > 0.98) {
          api.fallar();
          api.sonar('fallo');
          bolas.splice(i, 1);
        }
      }
      void faseJefe;
    },
    draw(ctx, api) {
      fondoCancha(ctx, '#3b0764', '#f472b6');
      const anchoCarril = 164;
      for (let l = 0; l < 3; l += 1) {
        const lx = 64 + l * anchoCarril;
        pRect(ctx, lx, 94, anchoCarril - 10, 236, l === carril ? 'rgba(244,114,182,0.18)' : 'rgba(255,255,255,0.03)');
        pMarco(ctx, lx, 94, anchoCarril - 10, 236, l === carril ? '#f472b6' : '#3f3f46', 3);
      }
      // Jefe lanzapelotas.
      pCaja(ctx, 220, 26, 200, 58, '#1f2937', '#f472b6', 4);
      pRect(ctx, 244, 42, 18, 18, '#f87171');
      pRect(ctx, 282, 42, 18, 18, '#f87171');
      pRect(ctx, 320, 42, 18, 18, '#f87171');
      pRect(ctx, 358, 42, 18, 18, '#f87171');
      pRect(ctx, 250, 68, 140, 8, '#0b1020');
      for (let l = 0; l < 3; l += 1) pRect(ctx, 64 + l * anchoCarril + anchoCarril / 2 - 20, 78, 22, 14, '#475569');
      // Jugador.
      const px = 64 + carril * anchoCarril + (anchoCarril - 10) / 2;
      pRect(ctx, px - 28, 302, 56, 12, '#0b1020');
      pRect(ctx, px - 26, 304, 52, 8, '#f472b6');
      pRect(ctx, px - 14, 318, 28, 20, '#0b1020');
      pRect(ctx, px - 11, 320, 22, 16, '#d6fe00');
      // Bolas.
      for (const b of bolas) {
        const bx = 64 + b.carril * anchoCarril + (anchoCarril - 10) / 2;
        const by = 94 + b.y * 226;
        pBola(ctx, bx, by, b.jefe ? 16 : 12, b.jefe ? '#f87171' : '#fde047');
        if (b.jefe) pTexto(ctx, '!', bx, by + 1, 14, '#0b1020');
      }
      pTexto(ctx, 'A/D · FLECHAS · CLIC PARA CAMBIAR DE CARRIL', 320, 348, 10, '#fce7f3');
      void api;
    },
    onDown(x) {
      carril = x < 64 + 164 ? 0 : x < 64 + 328 ? 1 : 2;
    },
    onKey(code) {
      if (code === 'KeyA' || code === 'ArrowLeft') carril = Math.max(0, carril - 1);
      if (code === 'KeyD' || code === 'ArrowRight') carril = Math.min(2, carril + 1);
    },
  };
}

export class DrillRunner {
  private readonly host: HTMLElement;
  private readonly onComplete: (result: ActiveDrillResult) => void;
  private readonly onExit: () => void;
  private rafId: number | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private score = 0;
  private combo = 0;
  private comboMax = 0;
  private timeLeft = 30;
  private lastTs = 0;
  private drillId: MinijuegoId = 'precision';
  private juego: JuegoMinijuego | null = null;
  private hudScore!: HTMLElement;
  private hudCombo!: HTMLElement;
  private hudTime!: HTMLElement;
  private punteroX = ANCHO / 2;
  private punteroY = ALTO / 2;
  private teclaAccion = false;
  private teclaIzq = false;
  private teclaDer = false;
  private semillaEstado = 123456789;
  private readonly alPulsarTecla = (e: KeyboardEvent): void => this.onKeyDown(e);
  private readonly alSoltarTecla = (e: KeyboardEvent): void => this.onKeyUp(e);

  constructor(
    host: HTMLElement,
    onComplete: (result: ActiveDrillResult) => void,
    onExit: () => void,
  ) {
    this.host = host;
    this.onComplete = onComplete;
    this.onExit = onExit;
  }

  private rng = (): number => {
    this.semillaEstado = (this.semillaEstado * 1664525 + 1013904223) >>> 0;
    return this.semillaEstado / 4294967296;
  };

  private api(): ApiJuego {
    return {
      tiempo: this.timeLeft,
      combo: this.combo,
      mult: this.getComboMult(),
      punteroX: this.punteroX,
      punteroY: this.punteroY,
      teclaAccion: this.teclaAccion,
      teclaIzq: this.teclaIzq,
      teclaDer: this.teclaDer,
      semilla: this.rng,
      puntuar: (base: number) => this.addHit(base),
      fallar: () => this.miss(),
      sonar: (tipo) => this.onSonar(tipo),
    };
  }

  /** Sonido opcional inyectable por el anfitrión (por defecto silencioso). */
  onSonar: (tipo: 'acierto' | 'fallo' | 'golpe') => void = () => undefined;

  start(drillId: MinijuegoId): void {
    this.stop();
    this.drillId = drillId;
    const meta = DRILL_CATALOG.find((d) => d.id === drillId) ?? DRILL_CATALOG[0]!;
    this.score = 0;
    this.combo = 0;
    this.comboMax = 0;
    this.timeLeft = meta.durationSec;
    this.teclaAccion = false;
    this.teclaIzq = false;
    this.teclaDer = false;
    this.semillaEstado = (Date.now() ^ 0x9e3779b9) >>> 0;
    this.juego = crearJuego(drillId);
    const record = loadMinigameRecords()[drillId] ?? 0;

    this.host.classList.add('active');
    this.host.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel medium">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">MINIJUEGO · ${meta.bonusLabel} · RÉCORD ${record}</div>
              <h2 class="screen-title">${meta.title}</h2>
            </div>
            <button type="button" class="btn btn-sm" data-action="exit">Salir</button>
          </div>
          <div class="screen-body" style="align-items:center;">
            <div class="drill-hud" style="position:static;transform:none;">
              <div class="drill-stat">PUNTOS <strong data-ref="dScore">0</strong></div>
              <div class="drill-combo" data-ref="dCombo">x1</div>
              <div class="drill-stat">TIEMPO <strong data-ref="dTime">${meta.durationSec}s</strong></div>
            </div>
            <canvas
              data-ref="dCanvas"
              width="${ANCHO}"
              height="${ALTO}"
              style="width:100%;max-width:820px;height:auto;aspect-ratio:16/9;border:4px solid var(--line-strong);box-shadow:6px 6px 0 #020617;background:#071120;image-rendering:pixelated;cursor:crosshair;touch-action:none;"
            ></canvas>
            <div class="card-sub" style="text-align:center;max-width:760px;">${meta.subtitle}</div>
            <div class="card-sub" style="text-align:center;">Objetivo 3 estrellas: ${meta.estrellas[2]} pts · 2★ ${meta.estrellas[1]} · 1★ ${meta.estrellas[0]}</div>
          </div>
        </div>
      </div>
    `;

    this.hudScore = this.host.querySelector('[data-ref="dScore"]')!;
    this.hudCombo = this.host.querySelector('[data-ref="dCombo"]')!;
    this.hudTime = this.host.querySelector('[data-ref="dTime"]')!;
    this.canvas = this.host.querySelector('[data-ref="dCanvas"]') as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d');
    if (this.ctx) this.ctx.imageSmoothingEnabled = false;

    this.host.querySelector('[data-action="exit"]')?.addEventListener('click', () => {
      this.stop();
      this.onExit();
    });

    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('keydown', this.alPulsarTecla);
    window.addEventListener('keyup', this.alSoltarTecla);

    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private getComboMult(): number {
    if (this.combo >= 8) return 3;
    if (this.combo >= 4) return 2;
    return 1;
  }

  private addHit(basePts: number): void {
    this.combo += 1;
    if (this.combo > this.comboMax) this.comboMax = this.combo;
    this.score += Math.round(basePts * this.getComboMult());
  }

  private miss(): void {
    this.combo = 0;
  }

  private coordenadas(e: PointerEvent): { x: number; y: number } {
    if (!this.canvas) return { x: ANCHO / 2, y: ALTO / 2 };
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * ANCHO,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * ALTO,
    };
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (!this.canvas) return;
    e.preventDefault();
    const { x, y } = this.coordenadas(e);
    this.punteroX = x;
    this.punteroY = y;
    this.canvas.setPointerCapture?.(e.pointerId);
    this.juego?.onDown?.(x, y, this.api());
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    const { x, y } = this.coordenadas(e);
    this.punteroX = x;
    this.punteroY = y;
    this.juego?.onMove?.(x, y);
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    const { x, y } = this.coordenadas(e);
    this.juego?.onUp?.(x, y, this.api());
  };

  private onKeyDown(e: KeyboardEvent): void {
    if (this.drillId === 'reflex' || this.drillId === 'padel') {
      if (['KeyA', 'ArrowLeft', 'KeyD', 'ArrowRight'].includes(e.code)) e.preventDefault();
    }
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      if (!e.repeat) {
        this.teclaAccion = true;
        this.juego?.onKey?.(e.code, true, this.api());
      }
      return;
    }
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.teclaIzq = true;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') this.teclaDer = true;
    this.juego?.onKey?.(e.code, true, this.api());
  }

  private onKeyUp(e: KeyboardEvent): void {
    if (e.code === 'Space' || e.code === 'Enter') {
      this.teclaAccion = false;
      this.juego?.onKey?.(e.code, false, this.api());
      return;
    }
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.teclaIzq = false;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') this.teclaDer = false;
    this.juego?.onKey?.(e.code, false, this.api());
  }

  private readonly loop = (ts: number): void => {
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    this.timeLeft = Math.max(0, this.timeLeft - dt);

    if (this.juego) {
      this.juego.update(dt, this.api());
      if ((this.juego as unknown as { _fallo?: boolean })._fallo) {
        (this.juego as unknown as { _fallo?: boolean })._fallo = false;
        this.miss();
      }
      this.draw();
    }
    this.hudScore.textContent = String(this.score);
    this.hudCombo.textContent = `x${this.getComboMult()}`;
    this.hudTime.textContent = `${Math.ceil(this.timeLeft)}s`;

    if (this.timeLeft <= 0) {
      const isRecord = saveMinigameRecord(this.drillId, this.score);
      const res: ActiveDrillResult = {
        drillId: this.drillId,
        score: this.score,
        comboMax: this.comboMax,
        isRecord,
        estrellas: estrellasMinijuego(this.drillId, this.score),
      };
      this.stop();
      this.onComplete(res);
      return;
    }
    this.rafId = requestAnimationFrame(this.loop);
  };

  private draw(): void {
    const ctx = this.ctx;
    const meta = DRILL_CATALOG.find((d) => d.id === this.drillId);
    if (!ctx || !meta || !this.juego) return;
    this.juego.draw(ctx, this.api());
    // Banda superior de estado.
    pRect(ctx, 0, 0, ANCHO, 18, 'rgba(2,6,23,0.72)');
    pTexto(ctx, `${meta.title.toUpperCase()}  ·  ★${estrellasMinijuego(this.drillId, this.score)}/3`, 12, 9, 10, '#f8fafc', 'left');
    pTexto(ctx, `${Math.ceil(this.timeLeft)}s`, ANCHO - 12, 9, 10, '#fde047', 'right');
    if (this.combo >= 4) {
      pTexto(ctx, `COMBO x${this.getComboMult()}`, ANCHO / 2, 9, 10, '#d6fe00');
    }
  }

  stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.canvas) {
      this.canvas.removeEventListener('pointerdown', this.onPointerDown);
      this.canvas.removeEventListener('pointermove', this.onPointerMove);
      this.canvas = null;
    }
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('keydown', this.alPulsarTecla);
    window.removeEventListener('keyup', this.alSoltarTecla);
    this.juego = null;
  }
}
