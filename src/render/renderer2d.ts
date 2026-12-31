/**
 * Renderizador 2D de perspectiva broadcast/isometría estilizada sobre HTML5 Canvas HiDPI.
 * Pista en trapecio 2.5D, sombras nítidas, marcador de bote, 3 superficies procedurales,
 * HUD de transmisión, redondel de saque Tiebreak y medidor de timing estirado (solo peloteo).
 */
import { COURT, SAQUE, SURFACES, TIMING_GOLPE } from '../core/constants';
import { TECNICAS, type TecnicaId } from '../engine/arcade';
import type { VistaArcade } from '../engine/partidaArcade';
import { predictBallLanding } from '../engine/physics';
import { formatTennisPoints, type TennisMatch } from '../engine/partido';
import type {
  ActorState,
  BallState,
  CameraMode,
  GraphicsQuality,
  SurfaceId,
  TimingQuality,
} from '../types/game';

interface Proyeccion {
  cx: number;
  yLejos: number;
  yCerca: number;
  unitX: number;
  unitZ: number;
  lejura: number;
}

interface Particula {
  x: number;
  y: number;
  vx: number;
  vy: number;
  vida: number;
  vidaMax: number;
  color: string;
  tam: number;
}

interface Aviso {
  titulo: string;
  sub: string;
  tono: 'lime' | 'danger' | 'cyan' | 'gold';
  vida: number;
  duracion: number;
}

type Lienzo = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function limitar(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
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

function conAlfa(hex: string, alfa: number): string {
  const limpio = hex.replace('#', '');
  const completo =
    limpio.length === 3
      ? limpio
          .split('')
          .map((c) => c + c)
          .join('')
      : limpio;
  const r = parseInt(completo.slice(0, 2), 16) || 0;
  const g = parseInt(completo.slice(2, 4), 16) || 0;
  const b = parseInt(completo.slice(4, 6), 16) || 0;
  return `rgba(${r},${g},${b},${limitar(alfa, 0, 1)})`;
}

function rectRedondeado(
  ctx: Lienzo,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radio = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radio, y);
  ctx.lineTo(x + w - radio, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radio);
  ctx.lineTo(x + w, y + h - radio);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radio, y + h);
  ctx.lineTo(x + radio, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radio);
  ctx.lineTo(x, y + radio);
  ctx.quadraticCurveTo(x, y, x + radio, y);
  ctx.closePath();
}

const ETIQUETA_CALIDAD: Record<TimingQuality, { texto: string; color: string }> = {
  muy_temprano: { texto: 'MUY PRONTO', color: '#ff4d4d' },
  temprano: { texto: 'BIEN · PRONTO', color: '#facc15' },
  perfecto: { texto: '¡PERFECTO!', color: '#4ade80' },
  tarde: { texto: 'BIEN · TARDE', color: '#facc15' },
  muy_tarde: { texto: 'MUY TARDE', color: '#ff4d4d' },
};

const TONOS_AVISO: Record<Aviso['tono'], { fondo: string; borde: string; texto: string }> = {
  lime: { fondo: 'rgba(8,20,10,0.86)', borde: '#a3e635', texto: '#d9f99d' },
  danger: { fondo: 'rgba(28,6,8,0.86)', borde: '#f87171', texto: '#fecaca' },
  cyan: { fondo: 'rgba(6,18,28,0.86)', borde: '#38bdf8', texto: '#bae6fd' },
  gold: { fondo: 'rgba(28,20,4,0.88)', borde: '#fbbf24', texto: '#fde68a' },
};

export class Renderer2D {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private fondo: HTMLCanvasElement;
  private ancho = 1280;
  private alto = 720;
  private dpr = 1;
  private superficie: SurfaceId;
  private calidad: GraphicsQuality = 'high';
  private camara: CameraMode = 'broadcast';
  private proy: Proyeccion = { cx: 640, yLejos: 100, yCerca: 620, unitX: 46, unitZ: 45, lejura: 0.6 };
  private tiempo = 0;

  private particulas: Particula[] = [];
  private aviso: Aviso | null = null;
  private pulsoPublico = 0;
  private destello = 0;
  private ultimoFlash = 0;
  private marcadorPunto: { x: number; y: number; vida: number; color: string } | null = null;

  private readonly alRedimensionar = (): void => this.resize();

  constructor(canvas: HTMLCanvasElement, superficie: SurfaceId = 'dura') {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D no disponible');
    this.ctx = ctx;
    this.superficie = superficie;
    this.fondo = document.createElement('canvas');
    this.resize();
    window.addEventListener('resize', this.alRedimensionar);
  }

  destroy(): void {
    window.removeEventListener('resize', this.alRedimensionar);
  }

  setQuality(calidad: GraphicsQuality): void {
    if (this.calidad === calidad) return;
    this.calidad = calidad;
    this.resize();
  }

  setCameraMode(modo: CameraMode): void {
    if (this.camara === modo) return;
    this.camara = modo;
    this.calcularLayout();
    this.construirFondo();
  }

  setSurface(superficie: SurfaceId): void {
    if (this.superficie === superficie) return;
    this.superficie = superficie;
    this.construirFondo();
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(320, rect.width || window.innerWidth || 1280);
    const h = Math.max(220, rect.height || window.innerHeight || 720);
    const topeDpr = this.calidad === 'low' ? 1 : this.calidad === 'medium' ? 1.5 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, topeDpr);
    const escalaPixeles = Math.min(1, Math.sqrt(2_600_000 / (w * h * dpr * dpr)));
    const dprFinal = Math.max(0.75, dpr * escalaPixeles);
    if (this.ancho === w && this.alto === h && this.dpr === dprFinal) return;
    this.ancho = w;
    this.alto = h;
    this.dpr = dprFinal;
    this.canvas.width = Math.round(w * dprFinal);
    this.canvas.height = Math.round(h * dprFinal);
    this.calcularLayout();
    this.construirFondo();
  }

  /** El HUD DOM se limpia entre pantallas, pero el canvas conserva su tamaño. */
  asegurarTamano(): void {
    const rect = this.canvas.getBoundingClientRect();
    if (
      Math.abs(rect.width - this.ancho) > 1 ||
      Math.abs(rect.height - this.alto) > 1
    ) {
      this.resize();
    }
  }

  private calcularLayout(): void {
    const W = this.ancho;
    const H = this.alto;
    const total = 2 * (COURT.HALF_Y + COURT.RUNOFF_Y);
    const lejura = this.camara === 'broadcast' ? 0.6 : this.camara === 'pro' ? 0.55 : 0.5;
    const yLejos = H * (this.camara === 'low' ? 0.15 : 0.135);
    const yCerca = H * 0.87;
    const unitX = Math.min(W * 0.45, H * 0.86) / (COURT.DOUBLES_HALF_X + COURT.RUNOFF_X);
    const unitZ = ((yCerca - yLejos) / total) * 3.15;
    this.proy = { cx: W / 2, yLejos, yCerca, unitX, unitZ, lejura };
  }

  private proyectar(x: number, y: number, z = 0): { x: number; y: number; s: number; baseY: number } {
    const p = this.proy;
    const total = 2 * (COURT.HALF_Y + COURT.RUNOFF_Y);
    // d = 1 en el borde cercano (y positiva, lado del jugador humano) y 0 en el fondo.
    const d = limitar((y + COURT.HALF_Y + COURT.RUNOFF_Y) / total, 0, 1);
    const s = lerp(p.lejura, 1, d);
    const px = p.cx + x * p.unitX * s;
    const baseY = p.yLejos + (p.yCerca - p.yLejos) * d;
    return { x: px, y: baseY - z * p.unitZ * s, s, baseY };
  }

  /** Convierte un punto del mundo (x,y) a coordenadas normalizadas del puntero. */
  mundoAPuntero(x: number, y: number): { x: number; y: number } {
    const p = this.proyectar(x, y, 0);
    return { x: (p.x / this.ancho) * 2 - 1, y: (p.y / this.alto) * 2 - 1 };
  }

  /* ==================== FONDO PROCEDURAL ==================== */

  private construirFondo(): void {
    const W = this.ancho;
    const H = this.alto;
    this.fondo.width = Math.round(W * this.dpr);
    this.fondo.height = Math.round(H * this.dpr);
    const ctx = this.fondo.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const surf = SURFACES[this.superficie];
    const p = this.proy;
    const rng = rngSemilla(
      this.superficie === 'dura' ? 1337 : this.superficie === 'tierra' ? 4242 : 9001,
    );

    // 1. Fondo del pabellón con tinte según superficie.
    const gradFondo = ctx.createLinearGradient(0, 0, 0, H);
    if (this.superficie === 'tierra') {
      gradFondo.addColorStop(0, '#1a0d08');
      gradFondo.addColorStop(0.45, '#2a140c');
      gradFondo.addColorStop(1, '#120806');
    } else if (this.superficie === 'hierba') {
      gradFondo.addColorStop(0, '#06140c');
      gradFondo.addColorStop(0.45, '#0b2216');
      gradFondo.addColorStop(1, '#04100a');
    } else {
      gradFondo.addColorStop(0, '#050a18');
      gradFondo.addColorStop(0.45, '#081428');
      gradFondo.addColorStop(1, '#040812');
    }
    ctx.fillStyle = gradFondo;
    ctx.fillRect(0, 0, W, H);

    // 2. Focos del estadio.
    for (let i = 0; i < 4; i += 1) {
      const fx = W * (0.12 + i * 0.25);
      const foco = ctx.createRadialGradient(fx, 0, 0, fx, 0, H * 0.55);
      foco.addColorStop(0, 'rgba(255,255,255,0.16)');
      foco.addColorStop(0.4, 'rgba(255,255,255,0.04)');
      foco.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = foco;
      ctx.fillRect(fx - W * 0.3, 0, W * 0.6, H * 0.6);
    }

    // 3. Graderíos (fondo) con público procedural.
    const altoGrada = p.yLejos + 26;
    const paletaPublico = ['#f8fafc', '#fbbf24', '#38bdf8', '#f472b6', '#a3e635', '#fb7185', '#e2e8f0', '#c084fc'];
    ctx.fillStyle = 'rgba(2,6,14,0.72)';
    ctx.fillRect(0, 0, W, altoGrada);
    for (let fila = 0; fila < 7; fila += 1) {
      const fy = 6 + (fila / 7) * (altoGrada - 8);
      const luz = 0.05 + fila * 0.014;
      ctx.fillStyle = `rgba(148,163,184,${luz})`;
      ctx.fillRect(0, fy, W, (altoGrada / 7) * 0.58);
      // Pasillos.
      ctx.fillStyle = 'rgba(2,6,14,0.65)';
      ctx.fillRect(0, fy + (altoGrada / 7) * 0.6, W, 2);
    }
    const totalAsientos = Math.round((W * altoGrada) / 150);
    for (let i = 0; i < totalAsientos; i += 1) {
      const fx = rng() * W;
      const fy = 8 + rng() * (altoGrada - 14);
      const color = paletaPublico[Math.floor(rng() * paletaPublico.length)] ?? '#e2e8f0';
      const tam = 1.4 + rng() * 1.9;
      const ausente = rng() < 0.16;
      if (ausente) continue;
      ctx.fillStyle = conAlfa(color, 0.55 + rng() * 0.4);
      ctx.beginPath();
      ctx.arc(fx, fy, tam, 0, Math.PI * 2);
      ctx.fill();
      // Cabeza.
      ctx.fillStyle = `rgba(226,190,160,${0.5 + rng() * 0.3})`;
      ctx.beginPath();
      ctx.arc(fx, fy - tam * 0.9, tam * 0.62, 0, Math.PI * 2);
      ctx.fill();
    }
    // Barandilla y vallas LED.
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, altoGrada - 6, W, 8);
    const yLed = altoGrada - 30;
    const gradLed = ctx.createLinearGradient(0, yLed, W, yLed);
    if (this.superficie === 'tierra') {
      gradLed.addColorStop(0, '#2a1206');
      gradLed.addColorStop(0.5, '#5b2a0a');
      gradLed.addColorStop(1, '#2a1206');
    } else if (this.superficie === 'hierba') {
      gradLed.addColorStop(0, '#052e16');
      gradLed.addColorStop(0.5, '#166534');
      gradLed.addColorStop(1, '#052e16');
    } else {
      gradLed.addColorStop(0, '#0c1a33');
      gradLed.addColorStop(0.5, '#1d4ed8');
      gradLed.addColorStop(1, '#0c1a33');
    }
    ctx.fillStyle = gradLed;
    ctx.fillRect(0, yLed, W, 22);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, yLed + 0.5, W - 1, 21);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, yLed, W, 22);
    ctx.clip();
    ctx.font = `700 ${Math.round(12 * (H / 720) + 9)}px Rajdhani, Segoe UI, sans-serif`;
    ctx.textBaseline = 'middle';
    const lema = 'ARCADE TENNIS PRO  ·  GIRA MUNDIAL  ·  EL ÚLTIMO SET  ·  HABILIDADES ARCADE  ·  ';
    const anchoTexto = ctx.measureText(lema).width;
    const desplazamiento = (this.tiempo * 40) % anchoTexto;
    ctx.fillStyle = this.superficie === 'tierra' ? '#fed7aa' : this.superficie === 'hierba' ? '#bbf7d0' : '#bae6fd';
    for (let x = -desplazamiento; x < W; x += anchoTexto) {
      ctx.fillText(lema, x, yLed + 12);
    }
    ctx.restore();

    // 4. Suelo exterior (run-off) y pista.
    this.rellenarQuad(ctx, -COURT.DOUBLES_HALF_X - COURT.RUNOFF_X, -COURT.HALF_Y - COURT.RUNOFF_Y, COURT.DOUBLES_HALF_X + COURT.RUNOFF_X, COURT.HALF_Y + COURT.RUNOFF_Y, surf.outerColor);

    // Textura exterior según superficie.
    if (this.superficie === 'tierra') {
      this.pintarMotasTierra(ctx, rng, COURT.DOUBLES_HALF_X + COURT.RUNOFF_X, COURT.HALF_Y + COURT.RUNOFF_Y, 900);
    } else if (this.superficie === 'hierba') {
      this.pintarFranjasHierba(ctx, COURT.DOUBLES_HALF_X + COURT.RUNOFF_X, COURT.HALF_Y + COURT.RUNOFF_Y, true);
    }

    // Pista interior (azul ATP / arcilla / hierba).
    this.rellenarQuad(ctx, -COURT.DOUBLES_HALF_X, -COURT.HALF_Y, COURT.DOUBLES_HALF_X, COURT.HALF_Y, surf.courtColor);

    if (this.superficie === 'dura') {
      // Brillo acrílico y degradado de iluminación.
      const centro = this.proyectar(0, 0, 0);
      const brillo = ctx.createRadialGradient(centro.x, centro.baseY, 10, centro.x, centro.baseY, W * 0.42);
      brillo.addColorStop(0, 'rgba(255,255,255,0.14)');
      brillo.addColorStop(0.55, 'rgba(255,255,255,0.03)');
      brillo.addColorStop(1, 'rgba(0,0,0,0.22)');
      ctx.save();
      this.trazarQuad(ctx, -COURT.DOUBLES_HALF_X, -COURT.HALF_Y, COURT.DOUBLES_HALF_X, COURT.HALF_Y);
      ctx.clip();
      ctx.fillStyle = brillo;
      ctx.fillRect(0, 0, W, H);
      // Bandas de cuadrantes de servicio ligeramente distintas.
      this.rellenarQuad(ctx, -COURT.SINGLES_HALF_X, -COURT.SERVICE_Y, 0, 0, 'rgba(255,255,255,0.035)');
      this.rellenarQuad(ctx, 0, 0, COURT.SINGLES_HALF_X, COURT.SERVICE_Y, 'rgba(255,255,255,0.035)');
      ctx.restore();
      // Marca de pista patrocinada.
      const logo = this.proyectar(0, -10.6, 0);
      ctx.save();
      ctx.globalAlpha = 0.13;
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.round(30 * (H / 720))}px Rajdhani, Segoe UI, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('ARCADE TENNIS PRO', logo.x, logo.y);
      ctx.restore();
    } else if (this.superficie === 'tierra') {
      this.pintarMotasTierra(ctx, rng, COURT.DOUBLES_HALF_X, COURT.HALF_Y, 1500);
      // Líneas de arrastre de la red de arrastre y zonas más pisadas.
      ctx.save();
      this.trazarQuad(ctx, -COURT.DOUBLES_HALF_X, -COURT.HALF_Y, COURT.DOUBLES_HALF_X, COURT.HALF_Y);
      ctx.clip();
      for (let i = 0; i < 26; i += 1) {
        const bx = (rng() * 2 - 1) * (COURT.DOUBLES_HALF_X - 0.4);
        const by = (rng() < 0.5 ? -1 : 1) * (COURT.HALF_Y - 1.4 + rng() * 1.0);
        const pt = this.proyectar(bx, by, 0);
        ctx.fillStyle = 'rgba(255,225,190,0.07)';
        ctx.beginPath();
        ctx.ellipse(pt.x, pt.baseY, 42 * pt.s * (W / 1280), 9 * pt.s * (W / 1280), 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else {
      this.pintarFranjasHierba(ctx, COURT.DOUBLES_HALF_X, COURT.HALF_Y, false);
      ctx.save();
      this.trazarQuad(ctx, -COURT.DOUBLES_HALF_X, -COURT.HALF_Y, COURT.DOUBLES_HALF_X, COURT.HALF_Y);
      ctx.clip();
      for (const by of [-COURT.HALF_Y + 1.1, COURT.HALF_Y - 1.1]) {
        const pt = this.proyectar(0, by, 0);
        const desgaste = ctx.createRadialGradient(pt.x, pt.baseY, 4, pt.x, pt.baseY, W * 0.13);
        desgaste.addColorStop(0, 'rgba(180,160,80,0.24)');
        desgaste.addColorStop(1, 'rgba(180,160,80,0)');
        ctx.fillStyle = desgaste;
        ctx.fillRect(pt.x - W * 0.2, pt.baseY - H * 0.05, W * 0.4, H * 0.1);
      }
      ctx.restore();
    }

    // 5. Líneas reglamentarias.
    const gr = 0.075;
    const blanco = conAlfa(surf.lineColor, 0.94);
    // Líneas laterales de individuales y dobles.
    for (const x of [-COURT.SINGLES_HALF_X, COURT.SINGLES_HALF_X, -COURT.DOUBLES_HALF_X, COURT.DOUBLES_HALF_X]) {
      this.rellenarQuad(ctx, x - gr, -COURT.HALF_Y - gr, x + gr, COURT.HALF_Y + gr, blanco);
    }
    // Líneas de fondo.
    for (const y of [-COURT.HALF_Y, COURT.HALF_Y]) {
      this.rellenarQuad(ctx, -COURT.DOUBLES_HALF_X - gr, y - gr, COURT.DOUBLES_HALF_X + gr, y + gr, blanco);
    }
    // Líneas de servicio y línea central.
    for (const y of [-COURT.SERVICE_Y, COURT.SERVICE_Y]) {
      this.rellenarQuad(ctx, -COURT.SINGLES_HALF_X, y - gr, COURT.SINGLES_HALF_X, y + gr, blanco);
    }
    this.rellenarQuad(ctx, -gr, -COURT.SERVICE_Y, gr, COURT.SERVICE_Y, blanco);
    // Marcas centrales de fondo.
    this.rellenarQuad(ctx, -gr, -COURT.HALF_Y - 0.3, gr, -COURT.HALF_Y, blanco);
    this.rellenarQuad(ctx, -gr, COURT.HALF_Y, gr, COURT.HALF_Y + 0.3, blanco);

    // 6. Viñeta para centrar la mirada.
    const vineta = ctx.createRadialGradient(W / 2, H * 0.52, Math.min(W, H) * 0.32, W / 2, H * 0.52, Math.max(W, H) * 0.72);
    vineta.addColorStop(0, 'rgba(0,0,0,0)');
    vineta.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = vineta;
    ctx.fillRect(0, 0, W, H);
  }

  private pintarMotasTierra(
    ctx: Lienzo,
    rng: () => number,
    halfX: number,
    halfY: number,
    cantidad: number,
  ): void {
    for (let i = 0; i < cantidad; i += 1) {
      const x = (rng() * 2 - 1) * halfX;
      const y = (rng() * 2 - 1) * halfY;
      const pt = this.proyectar(x, y, 0);
      const claro = rng() < 0.5;
      ctx.fillStyle = claro
        ? `rgba(255,224,190,${0.05 + rng() * 0.09})`
        : `rgba(70,24,10,${0.05 + rng() * 0.1})`;
      const tam = (0.8 + rng() * 1.8) * pt.s * (this.ancho / 1280);
      ctx.fillRect(pt.x - tam / 2, pt.baseY - tam / 2, tam, Math.max(0.6, tam * 0.5));
    }
  }

  private pintarFranjasHierba(ctx: Lienzo, halfX: number, halfY: number, exterior: boolean): void {
    const anchoBanda = 1.9;
    let indice = 0;
    for (let y = -halfY; y < halfY; y += anchoBanda) {
      const y2 = Math.min(halfY, y + anchoBanda);
      const claro = indice % 2 === 0;
      const color = exterior
        ? claro
          ? 'rgba(255,255,255,0.045)'
          : 'rgba(0,0,0,0.12)'
        : claro
          ? 'rgba(160,230,140,0.13)'
          : 'rgba(0,30,10,0.16)';
      this.rellenarQuad(ctx, -halfX, y, halfX, y2, color);
      indice += 1;
    }
  }

  private trazarQuad(ctx: Lienzo, x1: number, y1: number, x2: number, y2: number): void {
    const a = this.proyectar(x1, y1, 0);
    const b = this.proyectar(x2, y1, 0);
    const c = this.proyectar(x2, y2, 0);
    const d = this.proyectar(x1, y2, 0);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.lineTo(d.x, d.y);
    ctx.closePath();
  }

  private rellenarQuad(
    ctx: Lienzo,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
  ): void {
    this.trazarQuad(ctx, x1, y1, x2, y2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  /* ==================== EFECTOS ==================== */

  spawnImpactBurst(
    x: number,
    y: number,
    z: number,
    color: string,
    count = 10,
    speed = 3,
  ): void {
    const pt = this.proyectar(x, y, Math.max(0, z));
    const u = Math.min(this.ancho, this.alto) / 720;
    for (let i = 0; i < count; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const vel = (0.5 + Math.random()) * speed * 26 * u;
      this.particulas.push({
        x: pt.x,
        y: pt.y,
        vx: Math.cos(ang) * vel,
        vy: Math.sin(ang) * vel * 0.55 - 40 * u,
        vida: 0.35 + Math.random() * 0.35,
        vidaMax: 0.7,
        color,
        tam: (2 + Math.random() * 3.4) * pt.s * u,
      });
    }
    if (this.particulas.length > 260) this.particulas.splice(0, this.particulas.length - 260);
  }

  triggerCrowd(intensity: number): void {
    this.pulsoPublico = Math.max(this.pulsoPublico, limitar(intensity, 0, 1));
  }

  /** Marca visual de bote en el suelo (para eventos de bote o fallos). */
  marcarBote(x: number, y: number, color: string): void {
    this.marcadorPunto = { x, y, vida: 1.1, color };
  }

  showCallout(
    titulo: string,
    sub: string,
    tono: 'lime' | 'danger' | 'cyan' | 'gold' = 'lime',
    duracion = 1.3,
  ): void {
    this.aviso = { titulo, sub, tono, vida: duracion, duracion };
    if (tono === 'gold' || tono === 'lime') this.pulsoPublico = Math.max(this.pulsoPublico, 0.55);
  }

  /* ==================== RENDER PRINCIPAL ==================== */

  render(
    match: TennisMatch,
    dt: number,
    isDemo: boolean,
    arcade: VistaArcade | null = null,
  ): void {
    this.asegurarTamano();
    this.tiempo += dt;

    const ctx = this.ctx;
    const W = this.ancho;
    const H = this.alto;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Actualizar efectos.
    this.pulsoPublico = Math.max(0, this.pulsoPublico - dt * 0.75);
    if (this.aviso) {
      this.aviso.vida -= dt;
      if (this.aviso.vida <= 0) this.aviso = null;
    }
    if (this.marcadorPunto) {
      this.marcadorPunto.vida -= dt;
      if (this.marcadorPunto.vida <= 0) this.marcadorPunto = null;
    }
    for (let i = this.particulas.length - 1; i >= 0; i -= 1) {
      const p = this.particulas[i];
      if (!p) continue;
      p.vida -= dt;
      if (p.vida <= 0) {
        this.particulas.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 130 * dt;
      p.vx *= 1 - 1.6 * dt;
    }

    // Flash de golpe.
    if (match.flashTimer > 0.08 && this.ultimoFlash <= 0.08) this.destello = 0.35;
    this.ultimoFlash = match.flashTimer;
    this.destello = Math.max(0, this.destello - dt * 2.4);

    // Sacudida de cámara determinista.
    const sacudida = match.cameraShake * 9 * (isDemo ? 0.4 : 1);
    ctx.save();
    if (sacudida > 0.1) {
      ctx.translate(
        Math.sin(this.tiempo * 71) * sacudida,
        Math.cos(this.tiempo * 53) * sacudida * 0.7,
      );
    }

    // Fondo pre-renderizado (estadio + pista + líneas).
    ctx.drawImage(this.fondo, 0, 0, W, H);

    // Público animado: pulsos de luz durante puntos emocionantes.
    if (this.pulsoPublico > 0.02) {
      const grad = ctx.createLinearGradient(0, 0, 0, this.proy.yLejos + 26);
      grad.addColorStop(0, `rgba(255,255,255,${0.1 * this.pulsoPublico})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, this.proy.yLejos + 26);
    }

    // Marcas de tierra (botes y deslizamientos).
    this.dibujarMarcas(ctx, match);

    // Marcador de bote previsto.
    if (!isDemo) this.dibujarMarcadorBote(ctx, match, arcade);

    // Ojo de Halcón: círculo en pista.
    if (match.hawkeye.active) this.dibujarMarcaHalcon(ctx, match);

    // Sombra de la bola (siempre sobre el suelo, debajo de todo).
    this.dibujarSombraBola(ctx, match, arcade);

    const actoresLejanos = match.actors.filter((a) => a.y < 0).sort((a, b) => a.y - b.y);
    const actoresCercanos = match.actors.filter((a) => a.y >= 0).sort((a, b) => a.y - b.y);
    const bola = match.ball;
    const bolaLejana = bola.y < 0;
    const esHumano = (a: ActorState): boolean => !isDemo && a.controller === 'human';

    // Capa lejana.
    for (const actor of actoresLejanos) this.dibujarJugador(ctx, actor, esHumano(actor), match);
    if (bolaLejana) this.dibujarBola(ctx, match.ball, isDemo, arcade);

    // Red (siempre entre ambos lados).
    this.dibujarRed(ctx, match);

    // Capa cercana.
    for (const actor of actoresCercanos) this.dibujarJugador(ctx, actor, esHumano(actor), match);
    if (!bolaLejana) this.dibujarBola(ctx, match.ball, isDemo, arcade);

    // Partículas de impacto.
    for (const p of this.particulas) {
      const alfa = limitar(p.vida / p.vidaMax, 0, 1);
      ctx.globalAlpha = alfa;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.tam * (0.5 + alfa * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // Destello de impacto.
    if (this.destello > 0.01) {
      ctx.fillStyle = `rgba(255,255,255,${this.destello * 0.5})`;
      ctx.fillRect(0, 0, W, H);
    }

    // HUD dibujado en canvas.
    if (!isDemo) {
      this.dibujarHud(ctx, match, arcade);
    }
  }

  private dibujarMarcas(ctx: CanvasRenderingContext2D, match: TennisMatch): void {
    for (const m of match.marks) {
      const alfa = limitar(1 - m.age / 28, 0, 1) * 0.55;
      const pt = this.proyectar(m.x, m.y, 0);
      const u = (this.ancho / 1280) * pt.s;
      ctx.save();
      ctx.translate(pt.x, pt.baseY);
      ctx.rotate(m.angle + Math.PI / 2);
      ctx.fillStyle =
        m.kind === 'slide'
          ? `rgba(60,24,10,${alfa})`
          : match.config.surface === 'tierra'
            ? `rgba(255,225,190,${alfa})`
            : `rgba(255,255,255,${alfa * 0.5})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, (m.kind === 'slide' ? 16 : 5) * u, (m.kind === 'slide' ? 5 : 2.4) * u, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private dibujarMarcadorBote(
    ctx: CanvasRenderingContext2D,
    match: TennisMatch,
    arcade: VistaArcade | null,
  ): void {
    const ball = match.ball;
    if (!ball.inPlay || match.phase !== 'rally') return;
    if (ball.lastTeam === null || ball.totalBounces > 0) return;
    const pred = predictBallLanding(ball, match.config.surface, 2.4);
    if (pred.hitNet) return;
    const pt = this.proyectar(pred.bounceX, pred.bounceY, 0);
    const pulso = 0.5 + 0.5 * Math.sin(this.tiempo * 12);
    const rx = 0.52 * this.proy.unitX * pt.s;
    const ry = rx * ((this.proy.yCerca - this.proy.yLejos) / (2 * (COURT.HALF_Y + COURT.RUNOFF_Y))) / this.proy.unitX;
    const halfX = match.config.mode === 'doubles' ? COURT.DOUBLES_HALF_X : COURT.SINGLES_HALF_X;
    const dentro = Math.abs(pred.bounceX) <= halfX + 0.05 && Math.abs(pred.bounceY) <= COURT.HALF_Y + 0.05;
    const colorTec = arcade?.enVuelo ? TECNICAS[arcade.enVuelo.id].color : null;
    const color = colorTec ?? (dentro ? '#e2f7ff' : '#ff5c5c');

    ctx.save();
    ctx.strokeStyle = conAlfa(color.startsWith('#') ? color : '#e2f7ff', 0.85);
    ctx.lineWidth = Math.max(1.6, 2.4 * pt.s);
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.baseY, rx * (1 + pulso * 0.12), Math.max(2.5, ry * (1 + pulso * 0.12)), 0, 0, Math.PI * 2);
    ctx.stroke();
    if (dentro) {
      ctx.fillStyle = conAlfa(color.startsWith('#') ? color : '#e2f7ff', 0.18);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.baseY, rx * 0.28, Math.max(1.2, ry * 0.28), 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(pt.x - rx * 0.45, pt.baseY - Math.max(2, ry * 0.45));
      ctx.lineTo(pt.x + rx * 0.45, pt.baseY + Math.max(2, ry * 0.45));
      ctx.moveTo(pt.x + rx * 0.45, pt.baseY - Math.max(2, ry * 0.45));
      ctx.lineTo(pt.x - rx * 0.45, pt.baseY + Math.max(2, ry * 0.45));
      ctx.stroke();
    }
    ctx.restore();
  }

  private dibujarMarcaHalcon(ctx: CanvasRenderingContext2D, match: TennisMatch): void {
    const h = match.hawkeye;
    const pt = this.proyectar(h.x, h.y, 0);
    const rx = 0.75 * this.proy.unitX * pt.s;
    const ry = rx * 0.42;
    ctx.save();
    ctx.strokeStyle = h.inBounds ? '#4ade80' : '#f87171';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.baseY, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = h.inBounds ? 'rgba(74,222,128,0.2)' : 'rgba(248,113,113,0.25)';
    ctx.fill();
    ctx.restore();
  }

  private dibujarSombraBola(
    ctx: CanvasRenderingContext2D,
    match: TennisMatch,
    arcade: VistaArcade | null,
  ): void {
    const ball = match.ball;
    if (arcade && !arcade.bolaVisible) return;
    const pt = this.proyectar(ball.x, ball.y, 0);
    const r = Math.max(3.4, COURT.BALL_RADIUS * this.proy.unitZ * pt.s * 2.6) * (1 + ball.z * 0.09);
    const alfa = limitar(0.42 - ball.z * 0.055, 0.1, 0.42);
    ctx.save();
    ctx.fillStyle = `rgba(0,0,0,${alfa})`;
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.baseY, r * 1.25, r * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
    if (arcade?.enVuelo) {
      const def = TECNICAS[arcade.enVuelo.id];
      ctx.strokeStyle = conAlfa(def.color, 0.6);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.baseY, r * 1.6, r * 0.62, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private dibujarRed(ctx: CanvasRenderingContext2D, match: TennisMatch): void {
    const half = COURT.DOUBLES_HALF_X + 0.55;
    const segmentos = 28;
    const puntos: Array<{ x: number; baseY: number; topY: number; s: number }> = [];
    for (let i = 0; i <= segmentos; i += 1) {
      const x = -half + (i / segmentos) * half * 2;
      const altura = COURT.NET_HEIGHT_CENTER + (COURT.NET_HEIGHT_POST - COURT.NET_HEIGHT_CENTER) * Math.abs(x / half);
      const pie = this.proyectar(x, 0, 0);
      const arriba = this.proyectar(x, 0, altura);
      let topY = arriba.y;
      if (match.netRipple.active) {
        const dist = Math.abs(x - match.netRipple.x);
        const influencia = Math.exp(-(dist * dist) / 2.2) * match.netRipple.intensity;
        topY += Math.sin(dist * 9 - this.tiempo * 34) * influencia * 9 * Math.sin(this.tiempo * 30);
      }
      puntos.push({ x: pie.x, baseY: pie.baseY, topY, s: pie.s });
    }
    const primero = puntos[0];
    const ultimo = puntos[puntos.length - 1];
    if (!primero || !ultimo) return;

    // Malla translúcida.
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(primero.x, primero.baseY);
    for (const p of puntos) ctx.lineTo(p.x, p.baseY);
    for (let i = puntos.length - 1; i >= 0; i -= 1) {
      const p = puntos[i];
      if (p) ctx.lineTo(p.x, p.topY);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(226,238,255,0.12)';
    ctx.fill();

    // Hilos verticales.
    ctx.strokeStyle = 'rgba(226,238,255,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const p of puntos) {
      ctx.moveTo(p.x, p.baseY);
      ctx.lineTo(p.x, p.topY);
    }
    ctx.stroke();

    // Hilos horizontales.
    const filas = 6;
    for (let f = 1; f < filas; f += 1) {
      const t = f / filas;
      ctx.beginPath();
      for (let i = 0; i < puntos.length; i += 1) {
        const p = puntos[i];
        if (!p) continue;
        const yy = lerp(p.baseY, p.topY, t);
        if (i === 0) ctx.moveTo(p.x, yy);
        else ctx.lineTo(p.x, yy);
      }
      ctx.strokeStyle = 'rgba(226,238,255,0.16)';
      ctx.stroke();
    }

    // Cinta superior blanca.
    ctx.beginPath();
    for (let i = 0; i < puntos.length; i += 1) {
      const p = puntos[i];
      if (!p) continue;
      if (i === 0) ctx.moveTo(p.x, p.topY);
      else ctx.lineTo(p.x, p.topY);
    }
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = Math.max(3, 5 * (this.ancho / 1280));
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = 'rgba(15,23,42,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Postes.
    for (const lado of [-1, 1]) {
      const x = lado * half;
      const pie = this.proyectar(x, 0, 0);
      const arriba = this.proyectar(x, 0, COURT.NET_HEIGHT_POST + 0.04);
      const anchoPoste = Math.max(4, 7 * pie.s * (this.ancho / 1280));
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(pie.x - anchoPoste / 2, arriba.y, anchoPoste, pie.baseY - arriba.y);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(pie.x - anchoPoste / 2, arriba.y, anchoPoste, anchoPoste * 0.9);
    }
    ctx.restore();
  }

  private dibujarJugador(
    ctx: CanvasRenderingContext2D,
    actor: ActorState,
    esHumano: boolean,
    match: TennisMatch,
  ): void {
    const pie = this.proyectar(actor.x, actor.y, 0);
    const s = pie.s;
    const u = Math.min(this.ancho, this.alto) / 720;
    const altura = 1.86 * this.proy.unitZ * s * 1.62;
    const ancho = altura * 0.36;
    const velocidad = Math.hypot(actor.vx, actor.vy);
    const faseCarrera = this.tiempo * 11 + actor.x * 1.3;
    const balanceo = velocidad > 0.8 ? Math.sin(faseCarrera) : 0;
    const inclinacion = limitar(actor.vx / 14, -0.32, 0.32) + actor.offBalance * 0.16 * Math.sign(actor.x || 1);

    // Sombra en el suelo.
    ctx.save();
    ctx.fillStyle = `rgba(0,0,0,${esHumano ? 0.42 : 0.36})`;
    ctx.beginPath();
    ctx.ellipse(pie.x, pie.baseY + 2, ancho * 0.72, ancho * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    // Aro indicador del jugador humano.
    if (esHumano) {
      ctx.strokeStyle = 'rgba(163,230,53,0.9)';
      ctx.lineWidth = Math.max(1.8, 2.6 * u * s);
      ctx.beginPath();
      ctx.ellipse(pie.x, pie.baseY + 2, ancho * 0.95, ancho * 0.32, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(163,230,53,0.16)';
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(pie.x, pie.baseY);
    // Estirada / buceo.
    if (actor.diveTimer > 0) {
      const dir = actor.diveDirX >= 0 ? 1 : -1;
      ctx.rotate(dir * 0.95);
      ctx.translate(0, -altura * 0.28);
    } else {
      ctx.rotate(inclinacion);
    }

    // Piernas.
    const piernaLargo = altura * 0.44;
    const piernaAncho = Math.max(2.4, ancho * 0.26);
    for (const lado of [-1, 1]) {
      const paso = lado * balanceo * altura * 0.09;
      ctx.strokeStyle = actor.piel;
      ctx.lineWidth = piernaAncho;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(lado * ancho * 0.2 - altura * 0.03, -piernaLargo);
      ctx.lineTo(lado * ancho * 0.22 + paso - altura * 0.02, -altura * 0.06);
      ctx.stroke();
      // Zapatilla.
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(lado * ancho * 0.24 + paso + altura * 0.02, -altura * 0.035, ancho * 0.22, altura * 0.035, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Pantalón corto.
    ctx.fillStyle = actor.shorts;
    rectRedondeado(ctx, -ancho * 0.42, -altura * 0.56, ancho * 0.84, altura * 0.2, ancho * 0.12);
    ctx.fill();

    // Torso.
    const torsoY = -altura * 0.86;
    const torsoAlto = altura * 0.36;
    const gradTorso = ctx.createLinearGradient(-ancho / 2, torsoY, ancho / 2, torsoY + torsoAlto);
    gradTorso.addColorStop(0, actor.shirt);
    gradTorso.addColorStop(1, conAlfa(actor.shirt, 0.75));
    ctx.fillStyle = gradTorso;
    rectRedondeado(ctx, -ancho * 0.46, torsoY, ancho * 0.92, torsoAlto, ancho * 0.2);
    ctx.fill();
    // Franja deportiva.
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(-ancho * 0.08, torsoY + 2, ancho * 0.16, torsoAlto - 4);

    // Cabeza y pelo.
    const cabezaR = ancho * 0.34;
    const cabezaY = torsoY - cabezaR * 0.85;
    ctx.fillStyle = actor.piel;
    ctx.beginPath();
    ctx.arc(0, cabezaY, cabezaR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = actor.pelo;
    ctx.beginPath();
    ctx.arc(0, cabezaY - cabezaR * 0.14, cabezaR * 1.02, Math.PI * 1.02, Math.PI * 1.98);
    ctx.fill();
    if (esHumano) {
      // Cinta del jugador.
      ctx.fillStyle = '#a3e635';
      ctx.fillRect(-cabezaR, cabezaY - cabezaR * 0.28, cabezaR * 2, cabezaR * 0.3);
    }

    // Brazo y raqueta.
    const swing = actor.swingTimer > 0 ? 1 - actor.swingTimer / 0.32 : -1;
    const hombroX = ancho * 0.38;
    const hombroY = torsoY + torsoAlto * 0.22;
    const anguloBase = esHumano ? -0.5 : -2.2;
    const anguloGolpe = esHumano
      ? lerp(-2.1, 0.9, limitar(swing, 0, 1))
      : lerp(-2.6, -0.9, limitar(swing, 0, 1));
    const anguloBrazo = swing >= 0 ? anguloGolpe : anguloBase;
    const largoBrazo = altura * 0.3;
    const manoX = hombroX + Math.cos(anguloBrazo) * largoBrazo;
    const manoY = hombroY + Math.sin(anguloBrazo) * largoBrazo;
    ctx.strokeStyle = actor.piel;
    ctx.lineWidth = Math.max(2, ancho * 0.2);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hombroX, hombroY);
    ctx.lineTo(manoX, manoY);
    ctx.stroke();
    // Raqueta.
    const anguloRaqueta = anguloBrazo + (swing >= 0 ? 0.35 : 0.55);
    const largoMango = altura * 0.16;
    const mangoX = manoX + Math.cos(anguloRaqueta) * largoMango;
    const mangoY = manoY + Math.sin(anguloRaqueta) * largoMango;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = Math.max(1.6, ancho * 0.11);
    ctx.beginPath();
    ctx.moveTo(manoX, manoY);
    ctx.lineTo(mangoX, mangoY);
    ctx.stroke();
    const cabezaRaquetaX = mangoX + Math.cos(anguloRaqueta) * altura * 0.11;
    const cabezaRaquetaY = mangoY + Math.sin(anguloRaqueta) * altura * 0.11;
    ctx.save();
    ctx.translate(cabezaRaquetaX, cabezaRaquetaY);
    ctx.rotate(anguloRaqueta + Math.PI / 2);
    ctx.strokeStyle = esHumano ? '#a3e635' : '#f87171';
    ctx.lineWidth = Math.max(1.8, ancho * 0.12);
    ctx.beginPath();
    ctx.ellipse(0, 0, ancho * 0.32, ancho * 0.44, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(226,232,240,0.3)';
    ctx.fill();
    ctx.restore();

    // Estela de técnica al golpear.
    if (actor.swingTimer > 0.08 && actor.swingType === 'special') {
      ctx.strokeStyle = conAlfa(esHumano ? '#fbbf24' : '#f87171', actor.swingTimer * 2.2);
      ctx.lineWidth = Math.max(2, ancho * 0.18);
      ctx.beginPath();
      ctx.arc(0, hombroY, altura * 0.42, -2.3, 0.8);
      ctx.stroke();
    }
    // Celebración: brazos arriba.
    if (actor.celebrationTimer > 0) {
      ctx.fillStyle = conAlfa('#fde047', 0.9);
      ctx.font = `800 ${Math.round(20 * u * s)}px Rajdhani, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('¡VAMOS!', 0, cabezaY - cabezaR * 2.4);
    }
    // Fatiga visible: gotas si la estamina es baja.
    if (actor.stamina < 35 && match.phase === 'rally') {
      ctx.fillStyle = 'rgba(125,211,252,0.85)';
      ctx.beginPath();
      ctx.arc(cabezaR * 1.1, cabezaY - cabezaR * 0.2 + Math.sin(this.tiempo * 8) * 2, Math.max(1.4, cabezaR * 0.16), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private dibujarBola(
    ctx: CanvasRenderingContext2D,
    ball: BallState,
    isDemo: boolean,
    arcade: VistaArcade | null,
  ): void {
    if (!ball.inPlay && !ball.serveActive && ball.z <= 0.15) {
      // Bola muerta en el suelo.
    }
    if (arcade && !arcade.bolaVisible) {
      // Huracán Fantasma: distorsión tenue cuando la bola desaparece.
      if (!isDemo) {
        const pt = this.proyectar(ball.x, ball.y, ball.z);
        ctx.save();
        ctx.strokeStyle = 'rgba(56,189,248,0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 14 * pt.s + Math.sin(this.tiempo * 20) * 2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      return;
    }

    const pt = this.proyectar(ball.x, ball.y, ball.z);
    const u = (this.ancho / 1280) * pt.s;
    const r = Math.max(3.4, COURT.BALL_RADIUS * this.proy.unitZ * pt.s * 2.5);
    const enVuelo = arcade?.enVuelo ?? null;
    const real = enVuelo ? (enVuelo.reflejoDe ?? enVuelo.id) : null;
    const colorTec = enVuelo ? TECNICAS[enVuelo.id].color : null;

    // Estela.
    if (ball.trail.length > 1) {
      const colorEstela =
        real === 'meteoro_carmesi'
          ? '#ff6a1f'
          : real === 'serpiente_esmeralda'
            ? '#22c55e'
            : real === 'huracan_fantasma'
              ? '#38bdf8'
              : real === 'muralla_hielo'
                ? '#7dd3fc'
                : real === 'trueno_vertical'
                  ? '#fde047'
                  : real === 'luna_falsa'
                    ? '#f472b6'
                    : real === 'red_espejo'
                      ? '#c084fc'
                      : ball.shotType === 'special'
                        ? '#fbbf24'
                        : '#d9f99d';
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 1; i < ball.trail.length; i += 1) {
        const a = ball.trail[i - 1];
        const b = ball.trail[i];
        if (!a || !b) continue;
        const pa = this.proyectar(a.x, a.y, a.z);
        const pb = this.proyectar(b.x, b.y, b.z);
        const t = i / ball.trail.length;
        ctx.strokeStyle = conAlfa(colorEstela, t * 0.7);
        ctx.lineWidth = Math.max(1, (real ? 7 : 4) * t * u);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Halo de técnica.
    if (colorTec) {
      const halo = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, r * (real === 'meteoro_carmesi' ? 6.5 : 4.6));
      halo.addColorStop(0, conAlfa(colorTec, 0.85));
      halo.addColorStop(1, conAlfa(colorTec, 0));
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r * 6.5, 0, Math.PI * 2);
      ctx.fill();
      // Chispas alrededor para fuego / electricidad.
      if (real === 'meteoro_carmesi' || real === 'trueno_vertical') {
        ctx.strokeStyle = conAlfa(real === 'meteoro_carmesi' ? '#ffd166' : '#fef9c3', 0.85);
        ctx.lineWidth = Math.max(1, 1.6 * u);
        for (let k = 0; k < 5; k += 1) {
          const ang = this.tiempo * 9 + k * 1.35;
          const dist = r * (2.2 + Math.sin(this.tiempo * 15 + k) * 0.9);
          ctx.beginPath();
          ctx.moveTo(pt.x + Math.cos(ang) * dist, pt.y + Math.sin(ang) * dist);
          ctx.lineTo(pt.x + Math.cos(ang + 0.5) * dist * 1.5, pt.y + Math.sin(ang + 0.5) * dist * 1.5);
          ctx.stroke();
        }
      }
      // Escudo de hielo: cristales alrededor.
      if (real === 'muralla_hielo') {
        ctx.strokeStyle = 'rgba(224,242,254,0.85)';
        ctx.lineWidth = Math.max(1, 1.4 * u);
        for (let k = 0; k < 6; k += 1) {
          const ang = this.tiempo * 2 + (k * Math.PI) / 3;
          const x1 = pt.x + Math.cos(ang) * r * 2.2;
          const y1 = pt.y + Math.sin(ang) * r * 2.2;
          const x2 = pt.x + Math.cos(ang) * r * 3.6;
          const y2 = pt.y + Math.sin(ang) * r * 3.6;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
      }
    }

    // Cuerpo de la bola.
    const grad = ctx.createRadialGradient(pt.x - r * 0.35, pt.y - r * 0.35, r * 0.1, pt.x, pt.y, r);
    grad.addColorStop(0, '#fefce8');
    grad.addColorStop(0.55, '#d9f99d');
    grad.addColorStop(1, '#65a30d');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = Math.max(0.8, r * 0.2);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r * 0.78, 0.3, 2.4);
    ctx.stroke();
  }

  /* ==================== HUD EN CANVAS ==================== */

  private dibujarHud(
    ctx: CanvasRenderingContext2D,
    match: TennisMatch,
    arcade: VistaArcade | null,
  ): void {
    const W = this.ancho;
    const H = this.alto;
    const u = Math.min(W, H) / 720;
    ctx.save();
    ctx.textBaseline = 'middle';

    this.dibujarMarcador(ctx, match, u, W);
    this.dibujarPanelesJugador(ctx, match, arcade, u, W, H);
    if (match.phase === 'serving') {
      this.dibujarRedondelSaque(ctx, match, u);
    } else if (match.phase === 'rally') {
      this.dibujarMedidorTiming(ctx, match, u, W, H);
    }
    this.dibujarPresion(ctx, match, u);
    if (arcade) {
      this.dibujarBannerTecnica(ctx, arcade, u, W, H);
      if (arcade.choque) this.dibujarChoque(ctx, arcade.choque, u, W, H);
    }
    if (match.hawkeye.active) this.dibujarHalconOverlay(ctx, match, u, W, H);
    this.dibujarAviso(ctx, u, W, H);
    ctx.restore();
  }

  private dibujarMarcador(
    ctx: CanvasRenderingContext2D,
    match: TennisMatch,
    u: number,
    W: number,
  ): void {
    const score = match.score;
    const [p0, p1] = formatTennisPoints(score.points, score.isTiebreak, score.tiebreakPoints);
    const nombreEquipo = (team: 0 | 1): string => {
      const a = match.actors.find((x) => x.team === team);
      return (a?.name ?? (team === 0 ? 'JUGADOR' : 'RIVAL')).toUpperCase().slice(0, 14);
    };
    const ancho = Math.min(390 * u, W * 0.42);
    const alto = 86 * u;
    const x = 18 * u;
    const y = 16 * u;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 18 * u;
    ctx.fillStyle = 'rgba(4,10,22,0.86)';
    rectRedondeado(ctx, x, y, ancho, alto, 12 * u);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(148,163,184,0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // Franja superior.
    const grad = ctx.createLinearGradient(x, y, x + ancho, y);
    grad.addColorStop(0, '#a3e635');
    grad.addColorStop(0.5, '#38bdf8');
    grad.addColorStop(1, '#a855f7');
    ctx.fillStyle = grad;
    ctx.fillRect(x + 12 * u, y, ancho - 24 * u, 3 * u);

    // Cabecera.
    ctx.fillStyle = '#94a3b8';
    ctx.font = `700 ${10.5 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.textAlign = 'left';
    const torneo = (match.config.tournamentName ?? (match.config.context === 'demo' ? 'DEMO' : match.config.context === 'historia' ? 'EL ÚLTIMO SET' : 'PARTIDO EN VIVO')).toUpperCase();
    ctx.fillText(`● ${torneo} · ${SURFACES[match.config.surface].shortName.toUpperCase()}`, x + 14 * u, y + 17 * u);
    if (score.isTiebreak) {
      ctx.fillStyle = '#fbbf24';
      ctx.textAlign = 'right';
      ctx.fillText('TIE-BREAK', x + ancho - 14 * u, y + 17 * u);
    }

    const filas: Array<{ team: 0 | 1; nombre: string; sets: number; games: number; pts: string; color: string }> = [
      { team: 0, nombre: nombreEquipo(0), sets: score.sets[0], games: score.games[0], pts: p0, color: '#a3e635' },
      { team: 1, nombre: nombreEquipo(1), sets: score.sets[1], games: score.games[1], pts: p1, color: '#38bdf8' },
    ];
    filas.forEach((f, idx) => {
      const fy = y + (40 + idx * 26) * u;
      const sirve = score.serverTeam === f.team && !score.matchOver;
      if (sirve) {
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        rectRedondeado(ctx, x + 8 * u, fy - 11 * u, ancho - 16 * u, 22 * u, 6 * u);
        ctx.fill();
      }
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.arc(x + 19 * u, fy, 4.5 * u, 0, Math.PI * 2);
      ctx.fill();
      if (sirve) {
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(x + 28 * u, fy, 3.2 * u, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#f1f5f9';
      ctx.font = `700 ${15.5 * u}px Rajdhani, Segoe UI, sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText(f.nombre, x + 37 * u, fy + 1);
      // Columnas sets / games / puntos.
      ctx.textAlign = 'center';
      ctx.fillStyle = '#cbd5e1';
      ctx.font = `700 ${14.5 * u}px Rajdhani, Segoe UI, sans-serif`;
      ctx.fillText(String(f.sets), x + ancho - 92 * u, fy + 1);
      ctx.fillText(String(f.games), x + ancho - 62 * u, fy + 1);
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${17 * u}px Rajdhani, Segoe UI, sans-serif`;
      ctx.fillText(f.pts, x + ancho - 28 * u, fy + 1);
    });
    // Pie: rally y velocidad.
    ctx.fillStyle = 'rgba(148,163,175,0.9)';
    ctx.font = `600 ${10 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.textAlign = 'right';
    ctx.fillText(`RALLY ${match.rallyHits}  ·  ${match.ball.lastSpeedKmh} km/h`, x + ancho - 14 * u, y + 79 * u);
    ctx.restore();
  }

  private dibujarPanelesJugador(
    ctx: CanvasRenderingContext2D,
    match: TennisMatch,
    arcade: VistaArcade | null,
    u: number,
    W: number,
    H: number,
  ): void {
    const humano = match.getHumanActor() ?? match.actors[0];
    const rival = match.actors.find((a) => a.team !== (humano?.team ?? 0)) ?? match.actors[1];
    if (!humano || !rival) return;

    // Panel inferior izquierdo: estamina + espíritu + técnicas.
    const numSlots = Math.max(1, arcade?.humano.equipadas.length ?? 0);
    const panelW = Math.min(Math.max(300 * u, numSlots * 62 * u + 40 * u), W * 0.44);
    const panelH = (arcade?.activa ? 118 : 70) * u;
    const px = 18 * u;
    const py = H - panelH - 16 * u;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 14 * u;
    ctx.fillStyle = 'rgba(4,10,22,0.82)';
    rectRedondeado(ctx, px, py, panelW, panelH, 12 * u);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(148,163,184,0.3)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Nombre + estado mental.
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f8fafc';
    ctx.font = `700 ${13.5 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.fillText(humano.name.toUpperCase(), px + 14 * u, py + 16 * u);
    const confianza = Math.round(humano.con);
    ctx.textAlign = 'right';
    ctx.fillStyle = confianza >= 60 ? '#a3e635' : confianza >= 30 ? '#fbbf24' : '#f87171';
    ctx.font = `700 ${11 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.fillText(`CONFIANZA ${confianza}`, px + panelW - 14 * u, py + 16 * u);

    // Barra de estamina.
    const barX = px + 14 * u;
    const barW = panelW - 28 * u;
    const barY = py + 28 * u;
    const barH = 12 * u;
    ctx.fillStyle = 'rgba(148,163,184,0.2)';
    rectRedondeado(ctx, barX, barY, barW, barH, 6 * u);
    ctx.fill();
    const st = limitar(humano.stamina / 100, 0, 1);
    const colorSt = st > 0.55 ? '#a3e635' : st > 0.25 ? '#fbbf24' : '#f87171';
    ctx.fillStyle = colorSt;
    rectRedondeado(ctx, barX, barY, Math.max(barH, barW * st), barH, 6 * u);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.font = `800 ${9.5 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(`ESTAMINA ${Math.round(humano.stamina)}%`, barX + 6 * u, barY + barH / 2 + 0.5);

    if (arcade?.activa) {
      // Barra de Espíritu.
      const espY = barY + 19 * u;
      const espH = 12 * u;
      ctx.fillStyle = 'rgba(148,163,184,0.2)';
      rectRedondeado(ctx, barX, espY, barW, espH, 6 * u);
      ctx.fill();
      const sp = limitar(arcade.espiritu[0] / 100, 0, 1);
      const gradEsp = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      gradEsp.addColorStop(0, '#f97316');
      gradEsp.addColorStop(0.5, '#facc15');
      gradEsp.addColorStop(1, '#38bdf8');
      ctx.fillStyle = gradEsp;
      rectRedondeado(ctx, barX, espY, Math.max(espH, barW * sp), espH, 6 * u);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = `800 ${9.5 * u}px Rajdhani, Segoe UI, sans-serif`;
      ctx.fillText(`ESPÍRITU ${Math.round(arcade.espiritu[0])}`, barX + 6 * u, espY + espH / 2 + 0.5);

      // Ranuras de técnicas.
      const slotsY = espY + 22 * u;
      const eq = arcade.humano.equipadas;
      if (eq.length === 0) {
        ctx.fillStyle = '#94a3b8';
        ctx.font = `600 ${11 * u}px Rajdhani, Segoe UI, sans-serif`;
        ctx.fillText('Sin técnicas equipadas', barX, slotsY + 12 * u);
      } else {
        const slotW = (barW - (eq.length - 1) * 5 * u) / Math.max(1, eq.length);
        eq.forEach((id, idx) => {
          const def = TECNICAS[id];
          const sx = barX + idx * (slotW + 5 * u);
          const activa = idx === arcade.humano.slot % eq.length;
          const puede =
            arcade.espiritu[0] >= (activa ? arcade.humano.costeActual : def.coste);
          ctx.fillStyle = activa ? conAlfa(def.color, 0.3) : 'rgba(30,41,59,0.7)';
          rectRedondeado(ctx, sx, slotsY, slotW, 30 * u, 6 * u);
          ctx.fill();
          ctx.strokeStyle = activa ? def.color : 'rgba(148,163,184,0.3)';
          ctx.lineWidth = activa ? 1.8 : 1;
          ctx.stroke();
          ctx.fillStyle = puede ? '#f8fafc' : '#64748b';
          ctx.font = `700 ${8.4 * u}px Rajdhani, Segoe UI, sans-serif`;
          ctx.textAlign = 'left';
          const nombreCorto = (def.nombre.split(' ')[0] ?? def.nombre).slice(0, 7);
          ctx.fillText(`${idx + 1} ${nombreCorto.toUpperCase()}`, sx + 4 * u, slotsY + 10 * u);
          ctx.fillStyle = puede ? def.color : '#64748b';
          ctx.font = `600 ${8.2 * u}px Rajdhani, Segoe UI, sans-serif`;
          ctx.fillText(
            `${def.icono} ${def.coste} esp.`,
            sx + 4 * u,
            slotsY + 22 * u,
          );
        });
      }
    }
    ctx.restore();

    // Panel superior derecho: rival.
    const rW = Math.min(230 * u, W * 0.26);
    const rH = (arcade?.activa ? 68 : 48) * u;
    const rx = W - rW - 18 * u;
    const ry = 16 * u;
    ctx.save();
    ctx.fillStyle = 'rgba(4,10,22,0.76)';
    rectRedondeado(ctx, rx, ry, rW, rH, 10 * u);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148,163,184,0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f8fafc';
    ctx.font = `700 ${12.5 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.fillText(`RIVAL · ${rival.name.toUpperCase().slice(0, 17)}`, rx + 12 * u, ry + 15 * u);
    // Estamina rival.
    const rbX = rx + 12 * u;
    const rbW = rW - 24 * u;
    const rbY = ry + 26 * u;
    ctx.fillStyle = 'rgba(148,163,184,0.2)';
    rectRedondeado(ctx, rbX, rbY, rbW, 9 * u, 4.5 * u);
    ctx.fill();
    const rst = limitar(rival.stamina / 100, 0, 1);
    ctx.fillStyle = rst > 0.55 ? '#38bdf8' : rst > 0.25 ? '#fbbf24' : '#f87171';
    rectRedondeado(ctx, rbX, rbY, Math.max(9 * u, rbW * rst), 9 * u, 4.5 * u);
    ctx.fill();
    if (arcade?.activa) {
      const reY = rbY + 14 * u;
      ctx.fillStyle = 'rgba(148,163,184,0.2)';
      rectRedondeado(ctx, rbX, reY, rbW, 9 * u, 4.5 * u);
      ctx.fill();
      const rsp = limitar(arcade.espiritu[1] / 100, 0, 1);
      ctx.fillStyle = '#f472b6';
      rectRedondeado(ctx, rbX, reY, Math.max(9 * u, rbW * rsp), 9 * u, 4.5 * u);
      ctx.fill();
      ctx.fillStyle = 'rgba(248,250,252,0.92)';
      ctx.font = `700 ${8 * u}px Rajdhani, Segoe UI, sans-serif`;
      ctx.fillText(`ESP. ${Math.round(arcade.espiritu[1])}`, rbX + 5 * u, reY + 4.5 * u);
    }
    ctx.restore();
  }

  /**
   * Saque 100% Tiebreak: SOLO el redondel que se cierra sobre la bola.
   * Nunca se dibuja el medidor de peloteo durante el saque.
   */
  private dibujarRedondelSaque(ctx: CanvasRenderingContext2D, match: TennisMatch, u: number): void {
    const server = match.getServerActor();
    if (server.controller !== 'human') return;
    const ball = match.ball;
    const pt = this.proyectar(ball.x, ball.y, ball.z);
    const radioPerfecto = 24 * u;
    const radioMax = 92 * u;
    const bandaTotal = radioMax - radioPerfecto;
    const fraccionBueno = (SAQUE.RADIO_BUENO * SAQUE.ESCALA_TIEMPO) / SAQUE.TIEMPO_APEX;
    const fraccionPerfecto = (SAQUE.RADIO_PERFECTO * SAQUE.ESCALA_TIEMPO) / SAQUE.TIEMPO_APEX;
    const bandaBuena = bandaTotal * fraccionBueno;
    const bandaPerfecta = bandaTotal * fraccionPerfecto;

    ctx.save();
    ctx.translate(pt.x, pt.y);
    const colorAro = match.ball.isSecondServe ? '#38bdf8' : '#a3e635';

    // Blanco de fondo para legibilidad.
    ctx.fillStyle = 'rgba(2,6,23,0.36)';
    ctx.beginPath();
    ctx.arc(0, 0, radioMax + 10 * u, 0, Math.PI * 2);
    ctx.fill();

    // Zona verde (buena) y núcleo (perfecta).
    ctx.strokeStyle = 'rgba(163,230,53,0.28)';
    ctx.lineWidth = bandaBuena;
    ctx.beginPath();
    ctx.arc(0, 0, radioPerfecto + bandaBuena / 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(74,222,128,0.78)';
    ctx.lineWidth = bandaPerfecta;
    ctx.beginPath();
    ctx.arc(0, 0, radioPerfecto + bandaPerfecta / 2, 0, Math.PI * 2);
    ctx.stroke();
    // Aro objetivo nítido.
    ctx.strokeStyle = '#ecfccb';
    ctx.lineWidth = 2.2 * u;
    ctx.beginPath();
    ctx.arc(0, 0, radioPerfecto, 0, Math.PI * 2);
    ctx.stroke();

    if (match.serveTossActive) {
      const t = match.serveTossTime;
      const fraccion = limitar(t / SAQUE.TIEMPO_APEX, 0, 1.6);
      const radioCierre = Math.max(0, radioPerfecto + bandaTotal * (1 - fraccion));
      const tarde = t >= SAQUE.TIEMPO_APEX;
      const colorCierre = tarde ? '#ff4d4d' : t > SAQUE.TIEMPO_APEX - SAQUE.RADIO_PERFECTO * SAQUE.ESCALA_TIEMPO ? '#4ade80' : '#ffffff';
      ctx.strokeStyle = colorCierre;
      ctx.lineWidth = 5.5 * u;
      ctx.shadowColor = colorCierre;
      ctx.shadowBlur = 16 * u;
      ctx.beginPath();
      ctx.arc(0, 0, radioCierre, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
      if (tarde) {
        ctx.strokeStyle = 'rgba(255,77,77,0.5)';
        ctx.lineWidth = 2 * u;
        ctx.beginPath();
        ctx.arc(0, 0, radioCierre + 6 * u, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      // Objetivo latiendo a la espera de mantener pulsado.
      const pulso = 0.5 + 0.5 * Math.sin(this.tiempo * 5);
      ctx.strokeStyle = conAlfa(colorAro, 0.5 + pulso * 0.4);
      ctx.lineWidth = (2 + pulso * 1.6) * u;
      ctx.beginPath();
      ctx.arc(0, 0, radioMax, 0, Math.PI * 2);
      ctx.stroke();
      // Anillo guía que marca el inicio del cierre.
      ctx.setLineDash([6 * u, 8 * u]);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.5 * u;
      ctx.beginPath();
      ctx.arc(0, 0, radioMax, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    // Texto de ayuda bajo el redondel (sin medidor).
    const etiqueta = match.serveTossActive
      ? match.serveTossTime >= SAQUE.TIEMPO_APEX
        ? '¡TARDE! EL ARO SE CERRÓ'
        : '¡SUELTA CUANDO TOQUE EL VERDE!'
      : match.ball.isSecondServe
        ? '2º SAQUE · MANTÉN PULSADO PARA LANZAR'
        : '1º SAQUE · MANTÉN PULSADO PARA LANZAR';
    ctx.save();
    ctx.font = `700 ${12 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.textAlign = 'center';
    const anchoTxt = ctx.measureText(etiqueta).width + 28 * u;
    const ty = Math.min(this.alto - 40 * u, pt.y + radioMax + 28 * u);
    ctx.fillStyle = 'rgba(2,6,23,0.72)';
    rectRedondeado(ctx, pt.x - anchoTxt / 2, ty - 12 * u, anchoTxt, 24 * u, 8 * u);
    ctx.fill();
    ctx.fillStyle = match.serveTossActive && match.serveTossTime >= SAQUE.TIEMPO_APEX ? '#fca5a5' : '#e2e8f0';
    ctx.fillText(etiqueta, pt.x, ty + 0.5);
    ctx.restore();
  }

  /** Medidor de timing estirado (horizontal), visible SOLO durante el peloteo. */
  private dibujarMedidorTiming(
    ctx: CanvasRenderingContext2D,
    match: TennisMatch,
    u: number,
    W: number,
    H: number,
  ): void {
    const hud = match.timingHud;
    if (!hud.visible) return;
    const ancho = Math.min(560 * u, W * 0.5);
    const alto = 20 * u;
    const x = (W - ancho) / 2;
    const y = H - 62 * u;
    const calidad = ETIQUETA_CALIDAD[hud.quality];

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 14 * u;
    ctx.fillStyle = 'rgba(4,10,22,0.86)';
    rectRedondeado(ctx, x - 16 * u, y - 34 * u, ancho + 32 * u, 78 * u, 14 * u);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(148,163,184,0.32)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Etiqueta y calidad.
    ctx.font = `700 ${12 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(hud.label.toUpperCase(), x, y - 17 * u);
    ctx.textAlign = 'right';
    ctx.fillStyle = calidad.color;
    ctx.fillText(calidad.texto, x + ancho, y - 17 * u);

    // Fondo de la barra.
    ctx.fillStyle = 'rgba(30,41,59,0.95)';
    rectRedondeado(ctx, x, y, ancho, alto, alto / 2);
    ctx.fill();

    // Zonas.
    const zGoodX = x + hud.goodStart * ancho;
    const zGoodW = Math.max(2, (hud.goodEnd - hud.goodStart) * ancho);
    const zPerfX = x + hud.perfectStart * ancho;
    const zPerfW = Math.max(2, (hud.perfectEnd - hud.perfectStart) * ancho);
    ctx.save();
    rectRedondeado(ctx, x, y, ancho, alto, alto / 2);
    ctx.clip();
    ctx.fillStyle = 'rgba(250,204,21,0.62)';
    ctx.fillRect(zGoodX, y, zGoodW, alto);
    ctx.fillStyle = 'rgba(74,222,128,0.95)';
    ctx.fillRect(zPerfX, y, zPerfW, alto);
    // Brillo central.
    const grad = ctx.createLinearGradient(0, y, 0, y + alto);
    grad.addColorStop(0, 'rgba(255,255,255,0.28)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, ancho, alto);
    // Marcas.
    ctx.fillStyle = 'rgba(15,23,42,0.35)';
    for (const t of [0.25, 0.5, 0.75]) {
      ctx.fillRect(x + t * ancho - 1, y, 2, alto);
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(226,232,240,0.5)';
    ctx.lineWidth = 1.4;
    rectRedondeado(ctx, x, y, ancho, alto, alto / 2);
    ctx.stroke();

    // Cursor (aguja) con estela.
    const cx = x + limitar(hud.cursor, 0, 1) * ancho;
    const colorCursor = calidad.color;
    ctx.fillStyle = conAlfa(colorCursor, 0.28);
    rectRedondeado(ctx, cx - 8 * u, y - 2 * u, 16 * u, alto + 4 * u, 6 * u);
    ctx.fill();
    ctx.fillStyle = colorCursor;
    rectRedondeado(ctx, cx - 2.4 * u, y - 5 * u, 4.8 * u, alto + 10 * u, 2.4 * u);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx, y - 9 * u);
    ctx.lineTo(cx - 6 * u, y - 17 * u);
    ctx.lineTo(cx + 6 * u, y - 17 * u);
    ctx.closePath();
    ctx.fill();

    // Leyenda.
    ctx.font = `600 ${9.5 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'left';
    ctx.fillText('PRONTO', x, y + alto + 12 * u);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#bbf7d0';
    ctx.fillText('VENTANA ÓPTIMA', x + ancho / 2, y + alto + 12 * u);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('TARDE', x + ancho, y + alto + 12 * u);
    ctx.restore();
  }

  /** Aviso de punto decisivo (nervios): se muestra bajo el marcador. */
  private dibujarPresion(ctx: CanvasRenderingContext2D, match: TennisMatch, u: number): void {
    if (match.phase !== 'rally' && match.phase !== 'serving') return;
    const s = match.score;
    if (s.matchOver) return;
    const decisivo =
      match.isMatchPoint() ||
      (s.isTiebreak && Math.max(s.tiebreakPoints[0], s.tiebreakPoints[1]) >= 8) ||
      (!s.isTiebreak && s.points[0] >= 3 && s.points[1] >= 3) ||
      (s.games[0] === s.games[1] && s.games[0] >= 4);
    if (!decisivo) return;
    const pulso = 0.7 + 0.3 * Math.sin(this.tiempo * 7);
    const texto = match.isMatchPoint() ? '● PUNTO DE PARTIDO · NERVIOS' : '● PUNTO DECISIVO · NERVIOS';
    ctx.save();
    ctx.font = `800 ${10.5 * u}px Rajdhani, Segoe UI, sans-serif`;
    const anchoTxt = ctx.measureText(texto).width + 22 * u;
    const y = 112 * u;
    ctx.fillStyle = `rgba(120,53,15,${0.75 * pulso + 0.15})`;
    rectRedondeado(ctx, 18 * u, y - 11 * u, anchoTxt, 22 * u, 7 * u);
    ctx.fill();
    ctx.strokeStyle = `rgba(251,191,36,${pulso})`;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(texto, 18 * u + 11 * u, y + 0.5);
    ctx.restore();
  }

  private dibujarBannerTecnica(
    ctx: CanvasRenderingContext2D,
    arcade: VistaArcade,
    u: number,
    W: number,
    H: number,
  ): void {
    const b = arcade.banner;
    if (!b) return;
    const t = b.edad / b.duracion;
    const alfa = t < 0.12 ? t / 0.12 : t > 0.8 ? Math.max(0, (1 - t) / 0.2) : 1;
    const escala = t < 0.15 ? 0.82 + (t / 0.15) * 0.18 : 1;
    const y = H * 0.24;
    ctx.save();
    ctx.globalAlpha = alfa;
    ctx.translate(W / 2, y);
    ctx.scale(escala, escala);
    ctx.font = `800 ${36 * u}px Rajdhani, Segoe UI, sans-serif`;
    const ancho = Math.min(W * 0.92, Math.max(380 * u, ctx.measureText(b.nombre.toUpperCase()).width + 150 * u));
    // Banda diagonal.
    const grad = ctx.createLinearGradient(-ancho / 2, 0, ancho / 2, 0);
    grad.addColorStop(0, 'rgba(2,6,23,0)');
    grad.addColorStop(0.16, 'rgba(2,6,23,0.88)');
    grad.addColorStop(0.84, 'rgba(2,6,23,0.88)');
    grad.addColorStop(1, 'rgba(2,6,23,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(-ancho / 2, -44 * u, ancho, 92 * u);
    ctx.fillStyle = b.color;
    ctx.fillRect(-ancho * 0.36, -44 * u, 5 * u, 92 * u);
    ctx.fillRect(ancho * 0.36 - 5 * u, -44 * u, 5 * u, 92 * u);

    ctx.textAlign = 'center';
    ctx.font = `700 ${12 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.fillStyle = b.colorSecundario;
    ctx.fillText(b.etiqueta, 0, -25 * u);
    ctx.font = `800 ${36 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.shadowColor = b.color;
    ctx.shadowBlur = 24 * u;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(b.nombre.toUpperCase(), 0, 6 * u);
    ctx.shadowBlur = 0;
    ctx.font = `600 ${11.5 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(`${b.icono}  ${b.descripcion}`, 0, 30 * u);
    ctx.font = `600 ${8.5 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.fillStyle = 'rgba(148,163,184,0.9)';
    ctx.fillText('ENTER · saltar animación', 0, 43 * u);
    ctx.restore();
  }

  private dibujarChoque(
    ctx: CanvasRenderingContext2D,
    choque: NonNullable<VistaArcade['choque']>,
    u: number,
    W: number,
    H: number,
  ): void {
    const atk = TECNICAS[choque.atacante.id];
    const def = TECNICAS[choque.defensor.id];
    const panelW = Math.min(720 * u, W * 0.86);
    const panelH = Math.min(300 * u, H * 0.46);
    const x = (W - panelW) / 2;
    const y = (H - panelH) / 2;

    ctx.save();
    ctx.fillStyle = 'rgba(2,6,23,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 30 * u;
    ctx.fillStyle = 'rgba(6,12,26,0.96)';
    rectRedondeado(ctx, x, y, panelW, panelH, 18 * u);
    ctx.fill();
    ctx.shadowBlur = 0;
    const grad = ctx.createLinearGradient(x, y, x + panelW, y);
    grad.addColorStop(0, atk.color);
    grad.addColorStop(0.5, '#f8fafc');
    grad.addColorStop(1, def.color);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 3 * u;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = `800 ${13 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.fillStyle = '#fde047';
    ctx.fillText('¡CHOQUE DE TÉCNICAS!', W / 2, y + 24 * u);
    ctx.font = `700 ${10.5 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.fillStyle = '#cbd5e1';
    const ventaja =
      choque.ventajaDefensor > 0
        ? `Ventaja elemental para ${def.nombre.toUpperCase()} (${def.elemento} > ${atk.elemento})`
        : choque.ventajaDefensor < 0
          ? `Ventaja elemental para ${atk.nombre.toUpperCase()} (${atk.elemento} > ${def.elemento})`
          : 'Sin ventaja elemental';
    ctx.fillText(ventaja, W / 2, y + 44 * u);

    // Nombres de las técnicas.
    const colW = panelW * 0.36;
    const cy = y + 76 * u;
    ctx.textAlign = 'left';
    ctx.font = `800 ${20 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.fillStyle = atk.color;
    ctx.fillText(atk.nombre.toUpperCase(), x + 24 * u, cy);
    ctx.font = `600 ${10 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(choque.atacante.equipo === 0 ? 'TU TÉCNICA (ATACANTE)' : 'TÉCNICA RIVAL (ATACANTE)', x + 24 * u, cy + 17 * u);

    ctx.textAlign = 'right';
    ctx.font = `800 ${20 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.fillStyle = def.color;
    ctx.fillText(def.nombre.toUpperCase(), x + panelW - 24 * u, cy);
    ctx.font = `600 ${10 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(choque.defensor.equipo === 0 ? 'TU TÉCNICA (DEFENSA)' : 'TÉCNICA RIVAL (DEFENSA)', x + panelW - 24 * u, cy + 17 * u);
    ctx.textAlign = 'center';
    ctx.font = `800 ${13 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.fillStyle = '#f8fafc';
    ctx.fillText('VS', W / 2, cy + 4 * u);
    void colW;

    // Barras de progreso.
    const barW = panelW * 0.38;
    const barH = 18 * u;
    const barY = y + panelH * 0.56;
    const dibujarBarra = (bx: number, progreso: number, color: string, etiqueta: string, alReves: boolean): void => {
      ctx.fillStyle = 'rgba(30,41,59,0.95)';
      rectRedondeado(ctx, bx, barY, barW, barH, barH / 2);
      ctx.fill();
      ctx.save();
      rectRedondeado(ctx, bx, barY, barW, barH, barH / 2);
      ctx.clip();
      ctx.fillStyle = color;
      const relleno = barW * limitar(progreso, 0, 1);
      ctx.fillRect(alReves ? bx + barW - relleno : bx, barY, relleno, barH);
      const brillo = ctx.createLinearGradient(0, barY, 0, barY + barH);
      brillo.addColorStop(0, 'rgba(255,255,255,0.35)');
      brillo.addColorStop(1, 'rgba(0,0,0,0.2)');
      ctx.fillStyle = brillo;
      ctx.fillRect(bx, barY, barW, barH);
      ctx.restore();
      ctx.strokeStyle = 'rgba(226,232,240,0.5)';
      ctx.lineWidth = 1.2;
      rectRedondeado(ctx, bx, barY, barW, barH, barH / 2);
      ctx.stroke();
      ctx.font = `700 ${10 * u}px Rajdhani, Segoe UI, sans-serif`;
      ctx.fillStyle = '#e2e8f0';
      ctx.textAlign = alReves ? 'right' : 'left';
      ctx.fillText(`${etiqueta} ${Math.round(progreso * 100)}%`, alReves ? bx + barW : bx, barY - 10 * u);
    };
    dibujarBarra(x + 24 * u, choque.progreso[0], '#a3e635', 'TÚ', false);
    dibujarBarra(x + panelW - 24 * u - barW, choque.progreso[1], '#f472b6', 'RIVAL', true);

    // Prompt y tiempo.
    ctx.textAlign = 'center';
    const pulso = 0.75 + 0.25 * Math.sin(this.tiempo * 16);
    ctx.font = `800 ${17 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.fillStyle = conAlfa('#fde047', pulso);
    ctx.fillText('¡PULSA ESPECIAL / CLIC IZQUIERDO RÁPIDO!', W / 2, y + panelH * 0.72);
    const restante = Math.max(0, 1 - choque.tiempo / choque.duracion);
    const tW = panelW * 0.7;
    const tX = (W - tW) / 2;
    const tY = y + panelH * 0.8;
    ctx.fillStyle = 'rgba(30,41,59,0.95)';
    rectRedondeado(ctx, tX, tY, tW, 8 * u, 4 * u);
    ctx.fill();
    ctx.fillStyle = restante > 0.3 ? '#38bdf8' : '#f87171';
    rectRedondeado(ctx, tX, tY, Math.max(8 * u, tW * restante), 8 * u, 4 * u);
    ctx.fill();
    ctx.font = `600 ${9.5 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('Gana quien llene antes su barra. La ventaja elemental y el nivel de la técnica inclinan el duelo.', W / 2, y + panelH * 0.92);
    ctx.restore();
  }

  private dibujarHalconOverlay(
    ctx: CanvasRenderingContext2D,
    match: TennisMatch,
    u: number,
    W: number,
    H: number,
  ): void {
    const h = match.hawkeye;
    const w = Math.min(360 * u, W * 0.6);
    const hh = 88 * u;
    const x = (W - w) / 2;
    const y = H * 0.56;
    ctx.save();
    ctx.fillStyle = 'rgba(4,10,22,0.9)';
    rectRedondeado(ctx, x, y, w, hh, 14 * u);
    ctx.fill();
    ctx.strokeStyle = h.inBounds ? '#4ade80' : '#f87171';
    ctx.lineWidth = 2 * u;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = `700 ${11 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('OJO DE HALCÓN · REVISIÓN DE LÍNEA', W / 2, y + 18 * u);
    ctx.font = `800 ${30 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.fillStyle = h.inBounds ? '#4ade80' : '#f87171';
    ctx.fillText(h.inBounds ? 'DENTRO' : 'FUERA', W / 2, y + 48 * u);
    ctx.font = `600 ${11 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(`Margen: ${h.distCm.toFixed(1)} cm · pulsa cualquier botón para continuar`, W / 2, y + 72 * u);
    ctx.restore();
  }

  private dibujarAviso(
    ctx: CanvasRenderingContext2D,
    u: number,
    W: number,
    H: number,
  ): void {
    const a = this.aviso;
    if (!a) return;
    const t = 1 - a.vida / a.duracion;
    const alfa = t < 0.1 ? t / 0.1 : t > 0.78 ? Math.max(0, (1 - t) / 0.22) : 1;
    const escala = t < 0.12 ? 0.8 + (t / 0.12) * 0.2 : 1;
    const tono = TONOS_AVISO[a.tono];
    const y = H * 0.4;
    ctx.save();
    ctx.globalAlpha = alfa;
    ctx.translate(W / 2, y);
    ctx.scale(escala, escala);
    const ancho = Math.min(W * 0.7, Math.max(300 * u, a.titulo.length * 26 * u));
    ctx.fillStyle = tono.fondo;
    rectRedondeado(ctx, -ancho / 2, -40 * u, ancho, 80 * u, 14 * u);
    ctx.fill();
    ctx.strokeStyle = tono.borde;
    ctx.lineWidth = 2.4 * u;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = `800 ${40 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.shadowColor = tono.borde;
    ctx.shadowBlur = 18 * u;
    ctx.fillStyle = tono.texto;
    ctx.fillText(a.titulo, 0, -6 * u);
    ctx.shadowBlur = 0;
    ctx.font = `600 ${13 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(a.sub, 0, 22 * u);
    ctx.restore();
  }
}

export function esEtiquetaTecnica(id: TecnicaId): string {
  return TECNICAS[id].nombre;
}

// Constantes usadas por el HUD de timing (referencia para futuros ajustes de UI).
export const REFERENCIA_TIMING = {
  radioPerfecto: TIMING_GOLPE.RADIO_PERFECTO,
  radioBueno: TIMING_GOLPE.RADIO_BUENO,
} as const;
