/**
 * Renderizador 2D de perspectiva broadcast/isometría estilizada sobre HTML5 Canvas HiDPI.
 * Pista en trapecio 2.5D, sombras nítidas, marcador de bote, 3 superficies procedurales,
 * HUD de transmisión, redondel de saque Tiebreak y carga de potencia junto al jugador.
 */
import { CARGA_GOLPE, COURT, SAQUE, SURFACES } from '../core/constants';
import type { IndicadorPointer } from '../core/input';
import { TECNICAS, type TecnicaId } from '../engine/arcade';
import { geometriaBolaGrande, type VistaFasesRetro } from '../engine/fasesRetro';
import type { VistaArcade } from '../engine/partidaArcade';
import { getFactorRadioPresion, getRadioBola, predictBallLanding } from '../engine/physics';
import { formatTennisPoints, type TennisMatch } from '../engine/partido';
import type {
  ActorState,
  BallState,
  CameraMode,
  ClimaId,
  EscenarioId,
  GraphicsQuality,
  SurfaceId,
} from '../types/game';

interface TemaEscenario {
  nombre: string;
  cieloArriba: string;
  cieloAbajo: string;
  pista: string;
  exterior: string;
  lineas: string;
  luz: string;
  foco: number;
  noche: boolean;
  particulasClima: ClimaId;
}

/** Temas visuales pixelados: 3 superficies base + hielo, azotea, playa y estadio nocturno. */
const TEMAS_ESCENARIO: Record<EscenarioId, TemaEscenario> = {
  dura: {
    nombre: 'PISTA DURA',
    cieloArriba: '#04101f',
    cieloAbajo: '#0a2342',
    pista: '#1658c8',
    exterior: '#06162e',
    lineas: '#ffffff',
    luz: '#ffe9b0',
    foco: 0.12,
    noche: false,
    particulasClima: 'despejado',
  },
  tierra: {
    nombre: 'TIERRA BATIDA',
    cieloArriba: '#1d0e08',
    cieloAbajo: '#3d1c0e',
    pista: '#d1602b',
    exterior: '#6b2e13',
    lineas: '#fffaf2',
    luz: '#ffb96b',
    foco: 0.1,
    noche: false,
    particulasClima: 'despejado',
  },
  hierba: {
    nombre: 'HIERBA',
    cieloArriba: '#04150c',
    cieloAbajo: '#0c2c1a',
    pista: '#2f8f45',
    exterior: '#103a1e',
    lineas: '#ffffff',
    luz: '#d9ffd0',
    foco: 0.1,
    noche: false,
    particulasClima: 'despejado',
  },
  hielo: {
    nombre: 'PISTA DE HIELO',
    cieloArriba: '#081c2c',
    cieloAbajo: '#16405c',
    pista: '#a8e6ff',
    exterior: '#d9f4ff',
    lineas: '#ffffff',
    luz: '#e0f7ff',
    foco: 0.2,
    noche: true,
    particulasClima: 'despejado',
  },
  azotea: {
    nombre: 'AZOTEA URBANA',
    cieloArriba: '#2b4b8a',
    cieloAbajo: '#ff9f68',
    pista: '#2563a8',
    exterior: '#26354a',
    lineas: '#fff7ed',
    luz: '#ffd9a0',
    foco: 0.14,
    noche: false,
    particulasClima: 'viento',
  },
  playa: {
    nombre: 'PISTA DE PLAYA',
    cieloArriba: '#1e4e8c',
    cieloAbajo: '#ffb56b',
    pista: '#e9c98c',
    exterior: '#d8ad68',
    lineas: '#1f5fae',
    luz: '#ffe2a8',
    foco: 0.1,
    noche: false,
    particulasClima: 'hojas',
  },
  nocturno: {
    nombre: 'ESTADIO NOCTURNO',
    cieloArriba: '#030712',
    cieloAbajo: '#0e1d45',
    pista: '#1a4f9c',
    exterior: '#081426',
    lineas: '#f1f5ff',
    luz: '#e8f0ff',
    foco: 0.3,
    noche: true,
    particulasClima: 'despejado',
  },
};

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
  /** Resolución interna baja (16:9) escalada por números enteros con pixelado nítido. */
  private static readonly BASE_W = 640;
  private static readonly BASE_H = 360;
  private ancho = Renderer2D.BASE_W;
  private alto = Renderer2D.BASE_H;
  private ventanaW = 0;
  private ventanaH = 0;
  private superficie: SurfaceId;
  private escenario: EscenarioId;
  private clima: ClimaId = 'despejado';
  private calidad: GraphicsQuality = 'high';
  private camara: CameraMode = 'broadcast';
  private proy: Proyeccion = { cx: 320, yLejos: 40, yCerca: 344, unitX: 46, unitZ: 45, lejura: 0.6 };
  private tiempo = 0;
  private sinTemblor = false;
  private sinDestellos = false;
  private ayudas = true;
  private raquetaColor = '#d6fe00';
  private cintaColor = '#d6fe00';
  private zapatillaColor = '#f8fafc';
  private boteAnimo = { x: 0, y: 0, vida: 0, color: '#ffffff' };

  private particulas: Particula[] = [];
  private aviso: Aviso | null = null;
  private pulsoPublico = 0;
  private destello = 0;
  private ultimoFlash = 0;
  private marcadorPunto: { x: number; y: number; vida: number; color: string } | null = null;
  private asientosPublico: Array<{ x: number; y: number; fila: number; color: string; piel: string; pelo: string }> = [];
  private climaEfectivo: ClimaId = 'despejado';
  private ultimoBoteTotal = -1;
  private indicadorPointer: IndicadorPointer | null = null;
  private vistaFases: VistaFasesRetro | null = null;
  private avisoFaseOnline: { titulo: string; subtitulo: string; color: string } | null = null;

  private readonly alRedimensionar = (): void => this.resize();

  constructor(canvas: HTMLCanvasElement, superficie: SurfaceId = 'dura') {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D no disponible');
    this.ctx = ctx;
    this.superficie = superficie;
    this.escenario = superficie;
    ctx.imageSmoothingEnabled = false;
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

  /** Indicador de arrastre/aim y zona de contacto activa del pointer. */
  setIndicadorPointer(indicador: IndicadorPointer | null): void {
    this.indicadorPointer = indicador;
  }

  /** Estado visual del sistema de fases Retro Slam (Fase 1 tirachinas y Fase 2 bola grande). */
  setVistaFasesRetro(vista: VistaFasesRetro | null): void {
    this.vistaFases = vista;
  }

  /** Aviso de pausa total cuando es el rival online quien está en su fase. */
  setAvisoFaseOnline(aviso: { titulo: string; subtitulo: string; color: string } | null): void {
    this.avisoFaseOnline = aviso;
  }

  setSurface(superficie: SurfaceId): void {
    if (this.superficie === superficie && this.escenario === superficie) return;
    this.superficie = superficie;
    if (this.escenario === 'dura' || this.escenario === 'tierra' || this.escenario === 'hierba') {
      this.escenario = superficie;
    }
    this.construirFondo();
  }

  /** Cambia escenario visual (incluye hielo, azotea, playa y nocturno) y clima. */
  setAmbiente(escenario: EscenarioId, clima: ClimaId = 'despejado'): void {
    if (this.escenario === escenario && this.clima === clima) return;
    this.escenario = escenario;
    this.clima = clima;
    this.construirFondo();
  }

  /** Preferencias de accesibilidad y cosméticos del jugador. */
  setPreferenciasVisuales(opts: {
    sinTemblor?: boolean;
    sinDestellos?: boolean;
    ayudas?: boolean;
    raquetaColor?: string;
    cintaColor?: string;
    zapatillaColor?: string;
  }): void {
    if (opts.sinTemblor !== undefined) this.sinTemblor = opts.sinTemblor;
    if (opts.sinDestellos !== undefined) this.sinDestellos = opts.sinDestellos;
    if (opts.ayudas !== undefined) this.ayudas = opts.ayudas;
    if (opts.raquetaColor) this.raquetaColor = opts.raquetaColor;
    if (opts.cintaColor) this.cintaColor = opts.cintaColor;
    if (opts.zapatillaColor) this.zapatillaColor = opts.zapatillaColor;
  }

  resize(): void {
    const vw = Math.max(240, window.innerWidth || 1280);
    const vh = Math.max(180, window.innerHeight || 720);
    if (this.ventanaW === vw && this.ventanaH === vh) return;
    this.ventanaW = vw;
    this.ventanaH = vh;
    this.ancho = Renderer2D.BASE_W;
    this.alto = Renderer2D.BASE_H;
    // Buffer lógico pixel-art 640×360; el CSS escala a pantalla completa manteniendo 16:9.
    // Se cuantiza al píxel físico (devicePixelRatio) para que el escalado sea nítido.
    const dpr = Math.max(1, Math.min(4, window.devicePixelRatio || 1));
    this.canvas.width = this.ancho;
    this.canvas.height = this.alto;
    const bruto = Math.min(vw / this.ancho, vh / this.alto);
    const cssW = Math.max(1, Math.round((this.ancho * bruto * dpr)) / dpr);
    const cssH = Math.max(1, Math.round((this.alto * bruto * dpr)) / dpr);
    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;
    this.canvas.style.left = `${Math.floor(((vw - cssW) / 2) * dpr) / dpr}px`;
    this.canvas.style.top = `${Math.floor(((vh - cssH) / 2) * dpr) / dpr}px`;
    this.canvas.style.imageRendering = 'pixelated';
    this.calcularLayout();
    this.construirFondo();
  }

  /** El HUD DOM se limpia entre pantallas, pero el canvas conserva su tamaño. */
  asegurarTamano(): void {
    if (this.ventanaW !== window.innerWidth || this.ventanaH !== window.innerHeight) {
      this.resize();
    }
  }

  private calcularLayout(): void {
    const W = this.ancho;
    const H = this.alto;
    const total = 2 * (COURT.HALF_Y + COURT.RUNOFF_Y);
    const lejura = this.camara === 'broadcast' ? 0.6 : this.camara === 'pro' ? 0.55 : 0.5;
    // Pista ampliada: ocupa casi todo el ancho útil y deja una franja superior limpia
    // para gradas y vallas, sin invadir el público.
    const yLejos = H * (this.camara === 'low' ? 0.13 : 0.115);
    const yCerca = H * 0.955;
    const unitX = Math.min(W * 0.492, H * 1.12) / (COURT.DOUBLES_HALF_X + COURT.RUNOFF_X);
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

  /** Posición normalizada de la bola en pantalla y radio visual para la zona de contacto táctil. */
  obtenerBolaPantalla(match: TennisMatch): { x: number; y: number; r: number } {
    const b = match.ball;
    const pt = this.proyectar(b.x, b.y, Math.max(0, b.z));
    const factor = this.factorRadioVisual(match);
    const rPx = Math.max(
      3.4,
      this.radioBaseBola() * factor * this.proy.unitZ * pt.s * 2.7 * (this.ancho / 1280),
    );
    return { x: pt.x / this.ancho, y: pt.y / this.alto, r: rPx / this.ancho };
  }

  private radioBaseBola(): number {
    return getRadioBola() / Math.max(0.1, getFactorRadioPresion());
  }

  private factorRadioVisual(match: TennisMatch): number {
    if (!match.ball.inPlay || match.ball.lastTeam === null) return 1;
    const receptor: 0 | 1 = match.ball.lastTeam === 0 ? 1 : 0;
    return match.getFactorRadioClutch(receptor);
  }

  /* ==================== FONDO PROCEDURAL ==================== */

  private construirFondo(): void {
    const W = this.ancho;
    const H = this.alto;
    this.fondo.width = this.ancho;
    this.fondo.height = this.alto;
    const ctx = this.fondo.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    const tema = TEMAS_ESCENARIO[this.escenario];
    const surf = SURFACES[this.superficie];
    const p = this.proy;
    const rng = rngSemilla(
      (this.escenario === 'dura' ? 1337 : this.escenario === 'tierra' ? 4242 : this.escenario === 'hierba' ? 9001 : this.escenario === 'hielo' ? 222 : this.escenario === 'azotea' ? 333 : this.escenario === 'playa' ? 444 : 555),
    );
    const clima = this.clima === 'despejado' ? tema.particulasClima : this.clima;
    this.climaEfectivo = clima;
    const paletaPublico = ['#f8fafc', '#fbbf24', '#38bdf8', '#f472b6', '#a3e635', '#fb7185', '#e2e8f0', '#c084fc'];
    const paletaPiel = ['#f0c8a0', '#e0b48d', '#d29e74', '#b98156', '#8d5b38', '#5e3a22'];
    const paletaPelo = ['#171210', '#3a2618', '#6b4423', '#b88a44', '#e5e7eb', '#991b1b'];

    // 1. Cielo / techo del pabellón en bandas pixeladas (sin degradados suaves).
    ctx.fillStyle = tema.cieloArriba;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = tema.cieloAbajo;
    ctx.fillRect(0, Math.floor(H * 0.16), W, H);
    ctx.fillStyle = tema.cieloArriba;
    for (let i = 0; i < 5; i += 1) ctx.fillRect(0, Math.floor(H * 0.16) + i * 3, W, 1);

    if (tema.noche) {
      for (let i = 0; i < 46; i += 1) {
        const sx = Math.floor(rng() * W);
        const sy = Math.floor(rng() * Math.max(8, p.yLejos - 12));
        ctx.fillStyle = rng() < 0.3 ? '#fef9c3' : 'rgba(255,255,255,0.65)';
        ctx.fillRect(sx, sy, rng() < 0.25 ? 2 : 1, 1);
      }
      // Luna pixelada.
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(W - 62, 10, 12, 12);
      ctx.fillStyle = tema.cieloArriba;
      ctx.fillRect(W - 57, 8, 9, 9);
    }
    if (this.escenario === 'playa') {
      // Mar y sol de atardecer.
      ctx.fillStyle = '#1d6f9e';
      ctx.fillRect(0, Math.floor(H * 0.105), W, Math.floor(H * 0.08));
      ctx.fillStyle = '#7dd3fc';
      for (let i = 0; i < 9; i += 1) {
        const wx = ((i * 91 + 17) % W);
        ctx.fillRect(wx, Math.floor(H * 0.12) + (i % 3) * 4, 14 + (i % 4) * 5, 1);
      }
      ctx.fillStyle = '#ffd27d';
      ctx.fillRect(W - 86, 16, 16, 16);
      ctx.fillStyle = '#ffb56b';
      ctx.fillRect(W - 82, 14, 8, 4);
    }
    if (this.escenario === 'azotea') {
      // Skyline de la ciudad al amanecer.
      const alturas = [14, 24, 18, 30, 12, 22, 34, 16, 26, 20, 28, 15];
      for (let i = 0; i < alturas.length; i += 1) {
        const bw = Math.ceil(W / alturas.length) + 1;
        const bh = alturas[i] ?? 18;
        const bx = Math.floor((i * W) / alturas.length);
        ctx.fillStyle = i % 2 === 0 ? '#182740' : '#1f3352';
        ctx.fillRect(bx, Math.floor(H * 0.11) - bh, bw - 1, bh + 4);
        ctx.fillStyle = 'rgba(255,214,120,0.65)';
        for (let wy = Math.floor(H * 0.11) - bh + 3; wy < Math.floor(H * 0.11) - 2; wy += 5) {
          for (let wx = bx + 2; wx < bx + bw - 3; wx += 5) {
            if (rng() < 0.4) ctx.fillRect(wx, wy, 2, 2);
          }
        }
      }
    }

    // 2. Focos / iluminación según escenario.
    if (tema.noche || this.escenario === 'azotea' || this.escenario === 'playa') {
      for (let i = 0; i < 4; i += 1) {
        const fx = W * (0.12 + i * 0.25);
        ctx.fillStyle = conAlfa(tema.luz, tema.foco);
        ctx.fillRect(fx - 58, 0, 116, H * 0.55);
        ctx.fillStyle = conAlfa(tema.luz, tema.foco * 1.3);
        ctx.fillRect(fx - 34, 0, 68, H * 0.42);
        ctx.fillStyle = '#fef9c3';
        ctx.fillRect(fx - 8, 2, 16, 4);
        ctx.fillStyle = 'rgba(2,6,23,0.7)';
        ctx.fillRect(fx - 1, 0, 2, 10);
      }
    }

    // 3. Graderío y público (el público se pinta animado en cada frame).
    const alturaValla = 16;
    const yValla = Math.max(8, Math.round(p.yLejos - alturaValla));
    const altoGrada = Math.max(0, yValla - 2);
    this.asientosPublico = [];
    ctx.fillStyle = '#060b16';
    ctx.fillRect(0, 0, W, altoGrada);
    const filas = 4;
    for (let fila = 0; fila < filas; fila += 1) {
      const fy = Math.floor((fila / filas) * altoGrada);
      ctx.fillStyle = fila % 2 === 0 ? '#111c2f' : '#0c1525';
      ctx.fillRect(0, fy, W, Math.max(3, Math.floor(altoGrada / filas) - 1));
      ctx.fillStyle = '#04070f';
      ctx.fillRect(0, fy + Math.floor(altoGrada / filas) - 1, W, 1);
    }
    // Pasillos verticales.
    for (let i = 0; i <= 10; i += 1) {
      const ax = Math.floor((i / 10) * W);
      ctx.fillStyle = 'rgba(2,6,16,0.75)';
      ctx.fillRect(ax - 2, 0, 4, altoGrada);
    }
    this.asientosPublico = [];
    const sepX = 9;
    const sepY = Math.max(6, Math.floor(altoGrada / filas));
    for (let fila = 0; fila < filas; fila += 1) {
      const fy = 3 + fila * sepY;
      for (let x = 4 + (fila % 2) * 4; x < W - 4; x += sepX) {
        if (Math.abs((x % Math.floor(W / 10)) - 0) < 5) continue;
        if (rng() < 0.13) continue;
        this.asientosPublico.push({
          x,
          y: fy,
          fila,
          color: paletaPublico[Math.floor(rng() * paletaPublico.length)] ?? '#e2e8f0',
          piel: paletaPiel[Math.floor(rng() * paletaPiel.length)] ?? '#e0b48d',
          pelo: paletaPelo[Math.floor(rng() * paletaPelo.length)] ?? '#171210',
        });
      }
    }
    // Barandilla.
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, altoGrada, W, 2);

    // Valla publicitaria con marcas ficticias.
    ctx.fillStyle = this.escenario === 'tierra' || this.escenario === 'playa' ? '#5a2a10' : this.escenario === 'hierba' ? '#0f4a26' : this.escenario === 'azotea' || this.escenario === 'hielo' ? '#1f4f8a' : '#12306b';
    ctx.fillRect(0, yValla, W, alturaValla);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(0, yValla, W, 1);
    ctx.fillRect(0, yValla + alturaValla - 1, W, 1);
    const marcas = '  ESPIRITU  *  CAFES FARO  *  RAQUETAS KESTREL  *  CLINICA SOL  *  TORNEO ARCADE  *  NEO SAQUE  *  RACQUET ZEN  *  CITRICO FC  *';
    ctx.font = 'bold 8px "Courier New", monospace';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const anchoMarcas = ctx.measureText(marcas).width;
    const desplazamiento = (this.tiempo * 26) % anchoMarcas;
    ctx.fillStyle = this.escenario === 'tierra' || this.escenario === 'playa' ? '#ffe4c4' : this.escenario === 'hierba' ? '#d9f99d' : '#e0f2fe';
    for (let x = -desplazamiento; x < W; x += anchoMarcas) {
      ctx.fillText(marcas, Math.floor(x), yValla + Math.floor(alturaValla / 2));
    }

    // 4. Suelo exterior y pista.
    const fuera = -COURT.DOUBLES_HALF_X - COURT.RUNOFF_X;
    const dentro = COURT.DOUBLES_HALF_X + COURT.RUNOFF_X;
    const fondo = -COURT.HALF_Y - COURT.RUNOFF_Y;
    const techo = COURT.HALF_Y + COURT.RUNOFF_Y;
    this.rellenarQuad(ctx, fuera, fondo, dentro, techo, tema.exterior);

    if (this.escenario === 'tierra') {
      this.pintarMotasTierra(ctx, rng, COURT.DOUBLES_HALF_X + COURT.RUNOFF_X, COURT.HALF_Y + COURT.RUNOFF_Y, 520);
    } else if (this.escenario === 'hierba') {
      this.pintarFranjasHierba(ctx, COURT.DOUBLES_HALF_X + COURT.RUNOFF_X, COURT.HALF_Y + COURT.RUNOFF_Y, true);
    } else if (this.escenario === 'playa') {
      ctx.save();
      for (let i = 0; i < 220; i += 1) {
        const x = (rng() * 2 - 1) * (COURT.DOUBLES_HALF_X + 4);
        const y = (rng() * 2 - 1) * (COURT.HALF_Y + 6);
        const pt = this.proyectar(x, y, 0);
        ctx.fillStyle = rng() < 0.5 ? 'rgba(255,244,214,0.28)' : 'rgba(150,100,50,0.22)';
        ctx.fillRect(Math.round(pt.x), Math.round(pt.baseY), 1, 1);
      }
      ctx.restore();
    } else if (this.escenario === 'hielo') {
      ctx.save();
      for (let i = 0; i < 70; i += 1) {
        const x = (rng() * 2 - 1) * (COURT.DOUBLES_HALF_X + 4);
        const y = (rng() * 2 - 1) * (COURT.HALF_Y + 6);
        const pt = this.proyectar(x, y, 0);
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fillRect(Math.round(pt.x), Math.round(pt.baseY), 1, 1);
      }
      ctx.restore();
    }

    this.rellenarQuad(ctx, -COURT.DOUBLES_HALF_X, -COURT.HALF_Y, COURT.DOUBLES_HALF_X, COURT.HALF_Y, tema.pista);

    if (this.escenario === 'dura' || this.escenario === 'nocturno' || this.escenario === 'azotea') {
      // Cuadrantes de servicio con ligero contraste y brillo pixelado central.
      this.rellenarQuad(ctx, -COURT.SINGLES_HALF_X, -COURT.SERVICE_Y, 0, 0, 'rgba(255,255,255,0.045)');
      this.rellenarQuad(ctx, 0, 0, COURT.SINGLES_HALF_X, COURT.SERVICE_Y, 'rgba(255,255,255,0.045)');
      this.rellenarQuad(ctx, -COURT.SINGLES_HALF_X, 0, 0, COURT.SERVICE_Y, 'rgba(0,0,0,0.06)');
      this.rellenarQuad(ctx, 0, -COURT.SERVICE_Y, COURT.SINGLES_HALF_X, 0, 'rgba(0,0,0,0.06)');
    } else if (this.escenario === 'tierra') {
      this.pintarMotasTierra(ctx, rng, COURT.DOUBLES_HALF_X, COURT.HALF_Y, 720);
    } else if (this.escenario === 'hierba') {
      this.pintarFranjasHierba(ctx, COURT.DOUBLES_HALF_X, COURT.HALF_Y, false);
    } else if (this.escenario === 'hielo') {
      // Marcas de patinaje y reflejos de hielo.
      ctx.save();
      this.trazarQuad(ctx, -COURT.DOUBLES_HALF_X, -COURT.HALF_Y, COURT.DOUBLES_HALF_X, COURT.HALF_Y);
      ctx.clip();
      for (let i = 0; i < 24; i += 1) {
        const x = (rng() * 2 - 1) * COURT.SINGLES_HALF_X;
        const y = (rng() * 2 - 1) * (COURT.HALF_Y - 1);
        const pt = this.proyectar(x, y, 0);
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fillRect(Math.round(pt.x), Math.round(pt.baseY), 8 + Math.floor(rng() * 12), 1);
      }
      ctx.restore();
    } else if (this.escenario === 'playa') {
      // Líneas de arena rastrillada y sombrillas fuera de la pista.
      ctx.save();
      this.trazarQuad(ctx, -COURT.DOUBLES_HALF_X, -COURT.HALF_Y, COURT.DOUBLES_HALF_X, COURT.HALF_Y);
      ctx.clip();
      for (let i = 0; i < 18; i += 1) {
        const y = -COURT.HALF_Y + 0.8 + i * 1.7;
        const a = this.proyectar(-COURT.DOUBLES_HALF_X, y, 0);
        const c = this.proyectar(COURT.DOUBLES_HALF_X, y, 0);
        ctx.strokeStyle = 'rgba(160,110,55,0.22)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(Math.round(a.x), Math.round(a.baseY));
        ctx.lineTo(Math.round(c.x), Math.round(c.baseY));
        ctx.stroke();
      }
      ctx.restore();
    }

    // Desgaste junto a fondos y marcas de pista.
    for (const by of [-COURT.HALF_Y + 0.8, COURT.HALF_Y - 0.8]) {
      const pt = this.proyectar(0, by, 0);
      ctx.fillStyle = this.escenario === 'tierra' ? 'rgba(255,225,190,0.12)' : this.escenario === 'hierba' ? 'rgba(180,160,80,0.22)' : 'rgba(0,0,0,0.1)';
      for (let k = -3; k <= 3; k += 1) {
        ctx.fillRect(Math.round(pt.x + k * 22), Math.round(pt.baseY) - 1, 14, 2);
      }
    }

    // Logotipo pixelado en el centro de la pista.
    const logo = this.proyectar(0, -10.6, 0);
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ARCADE TENNIS PRO', Math.round(logo.x), Math.round(logo.y));
    ctx.restore();

    // 5. Líneas reglamentarias.
    const gr = 0.075;
    const blanco = tema.lineas;
    for (const x of [-COURT.SINGLES_HALF_X, COURT.SINGLES_HALF_X, -COURT.DOUBLES_HALF_X, COURT.DOUBLES_HALF_X]) {
      this.rellenarQuad(ctx, x - gr, -COURT.HALF_Y - gr, x + gr, COURT.HALF_Y + gr, blanco);
    }
    for (const y of [-COURT.HALF_Y, COURT.HALF_Y]) {
      this.rellenarQuad(ctx, -COURT.DOUBLES_HALF_X - gr, y - gr, COURT.DOUBLES_HALF_X + gr, y + gr, blanco);
    }
    for (const y of [-COURT.SERVICE_Y, COURT.SERVICE_Y]) {
      this.rellenarQuad(ctx, -COURT.SINGLES_HALF_X, y - gr, COURT.SINGLES_HALF_X, y + gr, blanco);
    }
    this.rellenarQuad(ctx, -gr, -COURT.SERVICE_Y, gr, COURT.SERVICE_Y, blanco);
    this.rellenarQuad(ctx, -gr, -COURT.HALF_Y - 0.3, gr, -COURT.HALF_Y, blanco);
    this.rellenarQuad(ctx, -gr, COURT.HALF_Y, gr, COURT.HALF_Y + 0.3, blanco);

    // 6. Vida alrededor de la pista: juez de silla, recogepelotas, jueces de línea, banquillos y cámaras.
    this.dibujarVidaEstadio(ctx, tema);
    void surf;
    void clima;
  }

  /** Figuras pixeladas estáticas (el público y el clima se animan en render). */
  private dibujarVidaEstadio(ctx: CanvasRenderingContext2D, tema: TemaEscenario): void {
    const pixel = (x: number, y: number, w: number, h: number, color: string): void => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    };
    const persona = (x: number, y: number, camiseta: string, piel: string, escala = 1): void => {
      const u = escala;
      // Piernas, torso, brazos, cabeza y contorno oscuro.
      pixel(x - 4 * u - 1, y - 15 * u - 1, 8 * u + 2, 15 * u + 2, '#0b1020');
      pixel(x - 3 * u, y - 5 * u, 2 * u, 5 * u, piel);
      pixel(x + 1 * u, y - 5 * u, 2 * u, 5 * u, piel);
      pixel(x - 4 * u, y - 12 * u, 8 * u, 8 * u, camiseta);
      pixel(x - 6 * u, y - 11 * u, 2 * u, 6 * u, piel);
      pixel(x + 4 * u, y - 11 * u, 2 * u, 6 * u, piel);
      pixel(x - 3 * u - 1, y - 19 * u - 1, 6 * u + 2, 6 * u + 2, '#0b1020');
      pixel(x - 2 * u, y - 18 * u, 4 * u, 4 * u, piel);
      pixel(x - 3 * u, y - 20 * u, 6 * u, 2 * u, '#1f2937');
    };

    // Juez de silla junto al poste izquierdo sobre una silla elevada.
    const juez = this.proyectar(-COURT.DOUBLES_HALF_X - 1.6, -0.8, 0);
    pixel(juez.x - 7, juez.baseY - 18, 14, 18, '#0b1020');
    pixel(juez.x - 5, juez.baseY - 16, 10, 10, '#e2e8f0');
    pixel(juez.x - 4, juez.baseY - 6, 8, 6, '#1d4ed8');
    pixel(juez.x - 4, juez.baseY - 27, 8, 11, '#0b1020');
    pixel(juez.x - 3, juez.baseY - 26, 6, 9, '#2563eb');
    pixel(juez.x - 2, juez.baseY - 23, 4, 4, '#e0b48d');
    pixel(juez.x - 3, juez.baseY - 24, 6, 2, '#f8fafc');

    // Recogepelotas en las cuatro esquinas del fondo.
    const nino = (x: number, y: number, color: string): void => {
      const pt = this.proyectar(x, y, 0);
      pixel(pt.x - 4, pt.baseY - 12, 8, 12, '#0b1020');
      pixel(pt.x - 3, pt.baseY - 11, 6, 4, color);
      pixel(pt.x - 2, pt.baseY - 7, 4, 4, color);
      pixel(pt.x - 2, pt.baseY - 10, 4, 3, '#e0b48d');
      pixel(pt.x - 3, pt.baseY - 11, 6, 1, '#facc15');
    };
    nino(-COURT.DOUBLES_HALF_X - 2.2, -COURT.HALF_Y - 1.2, '#facc15');
    nino(COURT.DOUBLES_HALF_X + 2.2, -COURT.HALF_Y - 1.2, '#facc15');
    // Recogepelotas agachados junto a la red, con balón en la mano.
    const ninoAgachado = (x: number, y: number, color: string): void => {
      const pt = this.proyectar(x, y, 0);
      const k = Math.max(0.85, pt.s * 0.95);
      pixel(pt.x - 3 * k, pt.baseY - 6 * k, 6 * k, 6 * k, color);
      pixel(pt.x - 3 * k, pt.baseY - 3 * k, 2 * k, 3 * k, '#0b1020');
      pixel(pt.x + 1 * k, pt.baseY - 3 * k, 2 * k, 3 * k, '#0b1020');
      pixel(pt.x - 2 * k, pt.baseY - 12 * k, 4 * k, 4 * k, '#e0b48d');
      pixel(pt.x - 3 * k, pt.baseY - 13 * k, 6 * k, 2 * k, color);
      pixel(pt.x - 4 * k, pt.baseY - 9 * k, 2 * k, 4 * k, '#e0b48d');
      pixel(pt.x + 2 * k, pt.baseY - 9 * k, 2 * k, 4 * k, '#e0b48d');
      pixel(pt.x + 4 * k, pt.baseY - 7 * k, 2 * k, 2 * k, '#d6fe00');
    };
    ninoAgachado(-COURT.DOUBLES_HALF_X - 2.5, 0.7, '#38bdf8');
    ninoAgachado(COURT.DOUBLES_HALF_X + 2.5, 0.7, '#38bdf8');

    // Jueces de línea en los laterales.
    for (const [lx, ly] of [
      [-COURT.SINGLES_HALF_X - 1.2, -COURT.HALF_Y - 0.2],
      [COURT.SINGLES_HALF_X + 1.2, -COURT.HALF_Y - 0.2],
      [-COURT.SINGLES_HALF_X - 1.2, COURT.HALF_Y + 0.4],
      [COURT.SINGLES_HALF_X + 1.2, COURT.HALF_Y + 0.4],
    ] as const) {
      const pt = this.proyectar(lx, ly, 0);
      persona(pt.x, pt.baseY, '#f8fafc', '#d29e74', 0.6);
    }

    // Banquillos de jugador a ambos lados de la red.
    for (const lado of [-1, 1]) {
      for (const ladoY of [-1, 1]) {
        const b = this.proyectar(lado * (COURT.DOUBLES_HALF_X + 1.5), ladoY * 2.6, 0);
        pixel(b.x - 11, b.baseY - 10, 22, 4, '#0b1020');
        pixel(b.x - 10, b.baseY - 9, 20, 2, lado === 0 ? '#f8fafc' : '#facc15');
        pixel(b.x - 9, b.baseY - 5, 2, 5, '#0b1020');
        pixel(b.x + 7, b.baseY - 5, 2, 5, '#0b1020');
        // Bolsa de tenis, botella y toalla en la banda.
        const colorBolsa = lado < 0 ? '#2563eb' : '#ea580c';
        pixel(b.x - 17, b.baseY - 8, 11, 7, '#0b1020');
        pixel(b.x - 16, b.baseY - 7, 9, 5, colorBolsa);
        pixel(b.x - 12, b.baseY - 9, 3, 2, '#f8fafc');
        pixel(b.x + 11, b.baseY - 9, 3, 9, '#0b1020');
        pixel(b.x + 12, b.baseY - 8, 1, 7, '#7dd3fc');
        pixel(b.x + 12, b.baseY - 10, 1, 2, '#f8fafc');
        pixel(b.x + 16, b.baseY - 5, 5, 4, '#e2e8f0');
        pixel(b.x + 16, b.baseY - 3, 5, 1, '#38bdf8');
      }
    }

    // Cámaras de televisión en dos esquinas superiores.
    for (const cx of [COURT.DOUBLES_HALF_X + 3.4, -COURT.DOUBLES_HALF_X - 3.4]) {
      const c = this.proyectar(cx, -COURT.HALF_Y - 2.6, 0);
      pixel(c.x - 6, c.baseY - 12, 12, 8, '#0b1020');
      pixel(c.x - 5, c.baseY - 11, 10, 6, '#334155');
      pixel(c.x - 2, c.baseY - 9, 4, 4, '#38bdf8');
      pixel(c.x - 1, c.baseY - 4, 2, 4, '#0b1020');
      pixel(c.x - 4, c.baseY - 4, 8, 2, '#0b1020');
      // Luz roja de retransmisión.
      pixel(c.x + 4, c.baseY - 11, 2, 2, '#ef4444');
    }

    // Marcador auxiliar del fondo.
    const marcadorX = this.ancho / 2 - 40;
    pixel(marcadorX - 2, 3, 84, 16, '#0b1020');
    pixel(marcadorX, 5, 80, 12, '#111c2f');
    pixel(marcadorX + 2, 7, 76, 8, tema.noche ? '#0f2a4a' : '#17365d');
    ctx.save();
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 8px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ARCADE TOUR', Math.round(this.ancho / 2), 11.5);
    ctx.restore();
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
          ? 'rgba(190,255,160,0.22)'
          : 'rgba(0,42,16,0.26)';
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
    // El buffer lógico siempre es 640×360; el DPR solo cuantiza el tamaño CSS.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;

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
    if (this.boteAnimo.vida > 0) this.boteAnimo.vida = Math.max(0, this.boteAnimo.vida - dt);
    if (match.ball.totalBounces !== this.ultimoBoteTotal) {
      if (match.ball.totalBounces > 0) {
        this.boteAnimo = {
          x: match.ball.x,
          y: match.ball.y,
          vida: 0.28,
          color: TECNICAS[arcade?.enVuelo?.id ?? 'meteoro_carmesi']?.color ?? '#ffffff',
        };
        if (match.config.surface === 'tierra') {
          // Pequeña nube de polvo de arcilla al botar.
          this.spawnImpactBurst(match.ball.x, match.ball.y, 0.1, '#f2b27d', 8, 1.35);
        }
      }
      this.ultimoBoteTotal = match.ball.totalBounces;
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

    // Flash de golpe (desactivable por accesibilidad).
    if (!this.sinDestellos) {
      if (match.flashTimer > 0.08 && this.ultimoFlash <= 0.08) this.destello = 0.35;
      this.ultimoFlash = match.flashTimer;
      this.destello = Math.max(0, this.destello - dt * 2.4);
    } else {
      this.destello = 0;
      this.ultimoFlash = match.flashTimer;
    }

    // Sacudida de cámara determinista (desactivable).
    const sacudida = this.sinTemblor ? 0 : match.cameraShake * 9 * (isDemo ? 0.4 : 1);
    ctx.save();
    if (sacudida > 0.1) {
      const sx = Math.round(Math.sin(this.tiempo * 71) * sacudida);
      const sy = Math.round(Math.cos(this.tiempo * 53) * sacudida * 0.7);
      ctx.translate(sx, sy);
    }

    // Fondo pre-renderizado (estadio + pista + líneas).
    ctx.drawImage(this.fondo, 0, 0, W, H);
    this.dibujarPublicoAnimado(ctx);

    // Marcas de tierra (botes y deslizamientos).
    this.dibujarMarcas(ctx, match);

    // Polvo de arcilla al deslizar o frenar sobre tierra batida.
    if (match.config.surface === 'tierra') {
      for (const actor of match.actors) {
        if (actor.slideTimer > 0.02 && Math.sin(this.tiempo * 42 + actor.x * 3) > 0.35) {
          const pt = this.proyectar(actor.x, actor.y, 0.05);
          const u = Math.min(W, H) / 360;
          this.particulas.push({
            x: pt.x + (Math.random() - 0.5) * 8 * u,
            y: pt.baseY - Math.random() * 3 * u,
            vx: (Math.random() - 0.5) * 18 * u,
            vy: -10 - Math.random() * 16 * u,
            vida: 0.35,
            vidaMax: 0.35,
            color: '#f2c39b',
            tam: 2 * pt.s,
          });
          if (this.particulas.length > 260) this.particulas.shift();
        }
      }
    }

    // Marcador de bote previsto (ayuda opcional).
    if (!isDemo && this.ayudas) this.dibujarMarcadorBote(ctx, match, arcade);

    // Ojo de Halcón: círculo en pista.
    if (match.hawkeye.active) this.dibujarMarcaHalcon(ctx, match);

    // Sombra de la bola (siempre sobre el suelo, debajo de todo).
    this.dibujarSombraBola(ctx, match, arcade);
    this.dibujarMarcasBote(ctx);

    const actoresLejanos = match.actors.filter((a) => a.y < 0).sort((a, b) => a.y - b.y);
    const actoresCercanos = match.actors.filter((a) => a.y >= 0).sort((a, b) => a.y - b.y);
    const bola = match.ball;
    const bolaLejana = bola.y < 0;
    const esHumano = (a: ActorState): boolean => !isDemo && a.controller === 'human';

    const factorRadio = this.factorRadioVisual(match);

    // Capa lejana.
    for (const actor of actoresLejanos) this.dibujarJugador(ctx, actor, esHumano(actor), match);
    if (bolaLejana) this.dibujarBola(ctx, match.ball, isDemo, arcade, factorRadio);

    // Red (siempre entre ambos lados).
    this.dibujarRed(ctx, match);

    // Capa cercana.
    for (const actor of actoresCercanos) this.dibujarJugador(ctx, actor, esHumano(actor), match);
    if (!bolaLejana) this.dibujarBola(ctx, match.ball, isDemo, arcade, factorRadio);

    // Partículas de impacto pixeladas.
    for (const p of this.particulas) {
      const alfa = limitar(p.vida / p.vidaMax, 0, 1);
      const lado = Math.max(1, Math.round(p.tam * (0.5 + alfa * 0.6) * 2));
      ctx.globalAlpha = alfa;
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x - lado / 2), Math.round(p.y - lado / 2), lado, lado);
    }
    ctx.globalAlpha = 1;

    this.dibujarClima(ctx, dt, W, H);
    ctx.restore();

    // Destello de impacto.
    if (this.destello > 0.01) {
      ctx.fillStyle = `rgba(255,255,255,${this.destello * 0.5})`;
      ctx.fillRect(0, 0, W, H);
    }

    // Indicador táctil/ratón: zona de contacto, arrastre, potencia y punto de mira.
    if (!isDemo) {
      this.dibujarIndicadorPointer(ctx, match, W, H);
    }

    // HUD dibujado en canvas.
    if (!isDemo) {
      this.dibujarHud(ctx, match, arcade);
    }

    // Overlay del sistema por fases Retro Slam (pausa total, tirachinas y bola grande).
    if (!isDemo && this.vistaFases) {
      this.dibujarFasesRetro(ctx, match, this.vistaFases, W, H);
    } else if (!isDemo && this.avisoFaseOnline) {
      const esc = H / 360;
      ctx.save();
      ctx.fillStyle = 'rgba(2,8,20,0.18)';
      ctx.fillRect(0, 0, W, H);
      this.dibujarBannerFase(
        ctx,
        W,
        esc,
        this.avisoFaseOnline.titulo,
        this.avisoFaseOnline.subtitulo,
        this.avisoFaseOnline.color,
      );
      this.dibujarLeyendaFase(
        ctx,
        W,
        H,
        esc,
        'PARTIDO CONGELADO · ESPERA AL RIVAL PARA REANUDAR',
        this.avisoFaseOnline.color,
      );
      ctx.restore();
    }
  }

  /** Público pixelado con ola y balanceo sutil; reacciona a los puntos emocionantes. */
  private dibujarPublicoAnimado(ctx: CanvasRenderingContext2D): void {
    const pulso = this.pulsoPublico;
    for (const a of this.asientosPublico) {
      const ola =
        pulso > 0.04
          ? Math.max(0, Math.sin(this.tiempo * 7.5 - a.x * 0.045 - a.fila * 0.5)) * 7 * pulso
          : 0;
      const bob = pulso > 0.04 ? 0 : Math.round(Math.sin(this.tiempo * 1.8 + a.x * 0.08 + a.fila) * 0.7);
      const x = Math.round(a.x);
      const y = Math.round(a.y - ola - bob);
      ctx.fillStyle = '#04070f';
      ctx.fillRect(x - 1, y - 1, 6, 8);
      ctx.fillStyle = a.color;
      ctx.fillRect(x, y + 2, 4, 4);
      ctx.fillStyle = a.piel;
      ctx.fillRect(x, y - 2, 4, 4);
      ctx.fillStyle = a.pelo;
      ctx.fillRect(x, y - 3, 4, 2);
      if (ola > 0.6) {
        ctx.fillStyle = a.piel;
        ctx.fillRect(x - 2, y - 4, 2, 3);
        ctx.fillRect(x + 4, y - 4, 2, 3);
      }
    }
  }

  /** Lluvia, viento, hojas, nieve y luz de atardecer, todo procedural y en pixel art. */
  private dibujarClima(ctx: CanvasRenderingContext2D, _dt: number, W: number, H: number): void {
    const t = this.tiempo;
    const clima = this.climaEfectivo;
    if (clima === 'atardecer') {
      ctx.fillStyle = 'rgba(255,150,70,0.12)';
      ctx.fillRect(0, 0, W, H);
    }
    if (clima === 'lluvia') {
      ctx.fillStyle = 'rgba(56,189,248,0.65)';
      for (let i = 0; i < 86; i += 1) {
        const vel = 250 + (i % 5) * 38;
        const x = Math.round((i * 97 + t * 80) % (W + 40) - 20);
        const y = Math.round((i * 61 + t * vel) % (H + 20) - 10);
        ctx.fillRect(x, y, 1, 5);
      }
      ctx.fillStyle = 'rgba(15,23,42,0.18)';
      ctx.fillRect(0, 0, W, H);
    } else if (clima === 'viento') {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      for (let i = 0; i < 22; i += 1) {
        const x = Math.round(((i * 113 + t * (170 + (i % 4) * 40)) % (W + 60)) - 30);
        const y = Math.round((i * 67 + Math.sin(t * 2 + i) * 16) % H);
        ctx.fillRect(x, y, 8 + (i % 3) * 4, 1);
      }
    } else if (clima === 'hojas') {
      const colores = ['#f97316', '#facc15', '#4ade80', '#fb7185', '#f59e0b'];
      for (let i = 0; i < 28; i += 1) {
        const x = Math.round(((i * 83 + t * (46 + (i % 4) * 14)) % (W + 30)) - 15);
        const y = Math.round((H * 0.25 + ((i * 47) % (H * 0.7)) + Math.sin(t * 2.2 + i) * 22) % H);
        ctx.fillStyle = colores[i % colores.length] ?? '#f97316';
        ctx.fillRect(x, y, 2, 2);
        ctx.fillRect(x + 1, y + 1, 2, 1);
      }
    } else if (this.escenario === 'hielo') {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 42; i += 1) {
        const x = Math.round((i * 89 + Math.sin(t * 0.8 + i) * 24 + t * 18) % W);
        const y = Math.round((i * 43 + t * (34 + (i % 3) * 16)) % H);
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  /** Marca de bote y anillo de impacto reciente. */
  private dibujarMarcasBote(ctx: CanvasRenderingContext2D): void {
    const m = this.marcadorPunto;
    if (m && m.vida > 0) {
      const pt = this.proyectar(m.x, m.y, 0);
      const t = 1 - m.vida / 1.1;
      const r = 4 + t * 12;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.strokeStyle = m.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(Math.round(pt.x), Math.round(pt.baseY), r, Math.max(1.5, r * 0.42), 0, 0, Math.PI * 2);
      ctx.stroke();
      // Destello central nítido en el punto exacto del bote.
      if (t < 0.45) {
        const tf = 1 - t / 0.45;
        ctx.globalAlpha = tf * 0.95;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(Math.round(pt.x), Math.round(pt.baseY), 5 * tf + 1.5, (5 * tf + 1.5) * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(Math.round(pt.x) - 1, Math.round(pt.baseY - 9 * tf), 2, 18 * tf);
        ctx.fillRect(Math.round(pt.x - 9 * tf), Math.round(pt.baseY) - 1, 18 * tf, 2);
      }
      ctx.restore();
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
    const factorSombra = match.ball.inPlay && match.ball.lastTeam !== null
      ? match.getFactorRadioClutch(match.ball.lastTeam === 0 ? 1 : 0)
      : 1;
    const r = Math.max(3.4, this.radioBaseBola() * factorSombra * this.proy.unitZ * pt.s * 2.9) * (1 + ball.z * 0.09);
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

  /**
   * Muñeco pixel art con contorno oscuro, cabezón y expresivo.
   * Pose según estado: reposo, carrera, deslizamiento, estirada, carga, saque,
   * derecha/revés, globo, dejada, volea, remate, celebración y cansancio.
   */
  private dibujarJugador(
    ctx: CanvasRenderingContext2D,
    actor: ActorState,
    esHumano: boolean,
    match: TennisMatch,
  ): void {
    const pie = this.proyectar(actor.x, actor.y, 0);
    const s = pie.s;
    const altura = 1.86 * this.proy.unitZ * s * 1.95;
    const u = Math.max(1.4, altura / 16);
    const ancho = u * 8;
    const velocidad = Math.hypot(actor.vx, actor.vy);
    const fase = this.tiempo * 13 + actor.x * 1.7;
    const corriendo = velocidad > 0.8 && actor.slideTimer <= 0 && actor.diveTimer <= 0;
    const balanceo = corriendo ? Math.sin(fase) : 0;
    const mirando: 1 | -1 = actor.vx > 0.4 ? 1 : actor.vx < -0.4 ? -1 : match.ball.x >= actor.x ? 1 : -1;
    const cansado = actor.stamina < 38;
    const celebrando = actor.celebrationTimer > 0;
    const deslizando = actor.slideTimer > 0;
    const buceando = actor.diveTimer > 0;
    const inclinacion = limitar(actor.vx / 16, -0.22, 0.22) + actor.offBalance * 0.14 * mirando + (deslizando ? 0.35 * mirando : 0);
    const contorno = '#0b1020';
    const piel = actor.piel;
    const camiseta = actor.shirt;
    const pantalon = actor.shorts;
    const colorRaqueta = esHumano ? this.raquetaColor : '#f87171';
    const colorCinta = esHumano ? this.cintaColor : '#f87171';
    const colorZapatilla = esHumano ? this.zapatillaColor : '#e2e8f0';

    const px = (x: number, y: number, w: number, h: number, color: string): void => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
    };
    const bloque = (x: number, y: number, w: number, h: number, color: string, borde = contorno, g = 1): void => {
      px(x - g, y - g, w + g * 2, h + g * 2, borde);
      px(x, y, w, h, color);
    };

    // Sombra en el suelo y aro del jugador humano.
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(Math.round(pie.x), Math.round(pie.baseY + 1), ancho * 0.62, Math.max(2, ancho * 0.2), 0, 0, Math.PI * 2);
    ctx.fill();
    if (esHumano) {
      ctx.strokeStyle = conAlfa(this.cintaColor, 0.95);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(Math.round(pie.x), Math.round(pie.baseY + 1), ancho * 1.05, Math.max(3, ancho * 0.34), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(Math.round(pie.x), Math.round(pie.baseY));

    if (buceando) {
      ctx.rotate((actor.diveDirX >= 0 ? 1 : -1) * 1.05);
      ctx.translate(0, -altura * 0.2);
    } else if (deslizando) {
      ctx.rotate(inclinacion);
      // Polvo del deslizamiento.
      px(-u * 9, -u * 2, u * 3, u * 2, 'rgba(255,240,220,0.55)');
      px(-u * 12, -u * 4, u * 2, u * 2, 'rgba(255,240,220,0.35)');
    } else {
      ctx.rotate(inclinacion);
    }

    const saltoCelebracion = celebrando ? Math.abs(Math.sin(this.tiempo * 12)) * 3 * u : 0;
    ctx.translate(0, -saltoCelebracion);

    // Piernas y zapatillas.
    const piernaLargo = u * 4.6;
    const caderaY = -u * 4.4;
    for (const lado of [-1, 1] as const) {
      const paso = balanceo * lado * u * 1.7;
      const pieX = lado * u * 1.9 + (corriendo ? paso : deslizando ? lado * u * 2.6 : 0);
      const rodillaX = lado * u * 1.9 + (corriendo ? paso * 0.5 : 0);
      px(rodillaX - u * 0.9 - 1, caderaY - 1, u * 1.8 + 2, piernaLargo + 2, contorno);
      px(rodillaX - u * 0.9, caderaY, u * 1.8, piernaLargo, piel);
      bloque(pieX - u * 1.5, -u * 1.5, u * 3, u * 1.5, colorZapatilla);
      px(pieX - u * 1.5, -u * 0.4, u * 3, u * 0.4, colorCinta);
    }

    // Pantalón corto.
    bloque(-u * 3.8, -u * 6.2, u * 7.6, u * 2.9, pantalon);

    // Torso con franja deportiva.
    const torsoY = -u * 10.2;
    bloque(-u * 3.6, torsoY, u * 7.2, u * 4.7, camiseta);
    px(-u * 0.7, torsoY + u * 0.2, u * 1.4, u * 4.1, 'rgba(255,255,255,0.55)');
    px(-u * 3.6, torsoY + u * 4.1, u * 7.2, u * 0.6, 'rgba(0,0,0,0.22)');
    // Dorsal / escudo.
    if (esHumano) px(u * 1.5, torsoY + u * 1.1, u * 1.3, u * 1.3, '#ffffff');

    // Determinamos golpe y lado (derecha/revés) para el brazo y la raqueta.
    const swing = actor.swingTimer > 0 ? 1 - actor.swingTimer / 0.32 : -1;
    const enGolpe = swing >= 0;
    const esSaque = match.phase === 'serving' && actor.id === match.getServerActor().id;
    const enSaque = esSaque && (match.serveTossActive || actor.swingTimer > 0);
    const tipo = actor.swingType;
    const esRemate = tipo === 'smash' || tipo === 'special';
    const esVolea = tipo === 'volley';
    const esGlobo = tipo === 'lob';
    const esDejada = tipo === 'drop';
    const ladoGolpe: 1 | -1 = match.ball.x >= actor.x ? 1 : -1;
    const ladoBrazo = enGolpe || actor.charging ? ladoGolpe : mirando;
    const hombroX = ladoBrazo * u * 3.0;
    const hombroY = torsoY + u * 1.4;
    const largoBrazo = u * 3.4;

    let anguloBrazo = 0.85;
    if (enGolpe) {
      const prog = limitar(swing, 0, 1);
      if (esSaque || esRemate) {
        anguloBrazo = lerp(-2.4, 0.55, prog);
      } else if (esVolea) {
        anguloBrazo = lerp(-1.2, 0.35, prog);
      } else if (esGlobo) {
        anguloBrazo = lerp(-1.9, -0.35, prog);
      } else if (esDejada) {
        anguloBrazo = lerp(-1.3, 0.65, prog);
      } else {
        anguloBrazo = lerp(-2.05, 0.8, prog);
      }
    } else if (enSaque) {
      anguloBrazo = -2.35;
    } else if (actor.charging) {
      anguloBrazo = lerp(0.5, -1.75, limitar(actor.charge, 0, 1));
    } else if (celebrando) {
      anguloBrazo = -1.45;
    } else if (cansado) {
      anguloBrazo = 1.15;
    }
    const dirX = ladoBrazo;
    const manoX = hombroX + Math.cos(anguloBrazo) * largoBrazo * dirX;
    const manoY = Math.min(hombroY + Math.sin(anguloBrazo) * largoBrazo, -u * 1.4);
    // Brazo con contorno.
    const pasosBrazo = Math.max(2, Math.round(largoBrazo / u));
    for (let i = 0; i <= pasosBrazo; i += 1) {
      const t = i / pasosBrazo;
      const bx = lerp(hombroX, manoX, t);
      const by = lerp(hombroY, manoY, t);
      px(bx - u - 1, by - u - 1, u * 2 + 2, u * 2 + 2, contorno);
      px(bx - u, by - u, u * 2, u * 2, piel);
    }
    // Mano.
    bloque(manoX - u * 0.9, manoY - u * 0.9, u * 1.8, u * 1.8, piel);

    // Brazo libre (equilibrio o celebración).
    const hombroLibreX = -ladoBrazo * u * 3.0;
    const hombroLibreY = torsoY + u * 1.5;
    let libreAng = 1.0;
    if (celebrando) libreAng = -1.5;
    else if (corriendo) libreAng = Math.sin(fase * 2) * 0.7 + 0.4;
    else if (cansado) libreAng = 1.25;
    else if (actor.charging) libreAng = -0.9;
    const libreX = hombroLibreX + Math.cos(libreAng) * u * 3.0 * -ladoBrazo;
    const libreY = hombroLibreY + Math.sin(libreAng) * u * 3.0;
    for (let i = 0; i <= 3; i += 1) {
      const t = i / 3;
      const bx = lerp(hombroLibreX, libreX, t);
      const by = lerp(hombroLibreY, libreY, t);
      px(bx - u - 1, by - u - 1, u * 2 + 2, u * 2 + 2, contorno);
      px(bx - u, by - u, u * 2, u * 2, piel);
    }

    // Raqueta pixelada (mango + aro octogonal + cordaje).
    const anguloRaqueta = anguloBrazo + (enGolpe ? 0.35 : actor.charging ? 0.4 : 0.2);
    ctx.save();
    ctx.translate(Math.round(manoX), Math.round(manoY));
    ctx.rotate(anguloRaqueta * dirX);
    const mangoLargo = u * 3.2;
    px(-u * 0.7 - 1, -1, u * 1.4 + 2, mangoLargo + 2, contorno);
    px(-u * 0.7, 0, u * 1.4, mangoLargo, '#e2e8f0');
    px(-u * 0.7, u * 1.1, u * 1.4, u * 1.0, '#1f2937');
    const cx = 0;
    const cy = mangoLargo + u * 3.3;
    const rw = u * 2.9;
    const rh = u * 3.8;
    // Interior translúcido.
    px(cx - rw, cy - rh, rw * 2, rh * 2, 'rgba(241,245,249,0.22)');
    // Aro exterior grueso.
    px(cx - rw - u * 0.8, cy - rh - u * 0.8, rw * 2 + u * 1.6, u * 1.1, colorRaqueta);
    px(cx - rw - u * 0.8, cy + rh - u * 0.3, rw * 2 + u * 1.6, u * 1.1, colorRaqueta);
    px(cx - rw - u * 0.8, cy - rh, u * 1.1, rh * 2, colorRaqueta);
    px(cx + rw - u * 0.3, cy - rh, u * 1.1, rh * 2, colorRaqueta);
    px(cx - rw - u * 0.8, cy - rh - u * 0.8, u * 1.6, u * 1.6, colorRaqueta);
    px(cx + rw - u * 0.8, cy - rh - u * 0.8, u * 1.6, u * 1.6, colorRaqueta);
    px(cx - rw - u * 0.8, cy + rh - u * 0.8, u * 1.6, u * 1.6, colorRaqueta);
    px(cx + rw - u * 0.8, cy + rh - u * 0.8, u * 1.6, u * 1.6, colorRaqueta);
    // Cordaje.
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(Math.round(cx - rw * 0.4), Math.round(cy - rh * 0.7));
    ctx.lineTo(Math.round(cx - rw * 0.4), Math.round(cy + rh * 0.7));
    ctx.moveTo(Math.round(cx + rw * 0.3), Math.round(cy - rh * 0.7));
    ctx.lineTo(Math.round(cx + rw * 0.3), Math.round(cy + rh * 0.7));
    ctx.moveTo(Math.round(cx - rw * 0.7), Math.round(cy));
    ctx.lineTo(Math.round(cx + rw * 0.7), Math.round(cy));
    ctx.stroke();
    ctx.restore();

    // Cabeza cabezona y expresiva.
    const cabezaW = u * 7.2;
    const cabezaH = u * 6.2;
    const cabezaX = -cabezaW / 2 + mirando * u * 0.35;
    const cabezaY = torsoY - cabezaH - u * 0.6;
    bloque(cabezaX, cabezaY, cabezaW, cabezaH, piel);
    // Pelo.
    px(cabezaX - 1, cabezaY - 1, cabezaW + 2, u * 1.9, contorno);
    px(cabezaX, cabezaY - u * 0.2, cabezaW, u * 1.3, actor.pelo);
    px(cabezaX, cabezaY + u * 0.9, u * 1.2, u * 1.6, actor.pelo);
    px(cabezaX + cabezaW - u * 1.2, cabezaY + u * 0.9, u * 1.2, u * 1.6, actor.pelo);
    // Cinta.
    if (esHumano) {
      px(cabezaX - 1, cabezaY + u * 1.2, cabezaW + 2, u * 0.95, colorCinta);
      px(cabezaX - u * 2.0, cabezaY + u * 1.35, u * 1.3, u * 0.7, colorCinta);
    }
    // Ojos y boca.
    const ojoY = cabezaY + u * 2.6;
    px(cabezaX + cabezaW * 0.28, ojoY, u * 0.95, u * 0.95, contorno);
    px(cabezaX + cabezaW * 0.64, ojoY, u * 0.95, u * 0.95, contorno);
    if (celebrando) {
      px(cabezaX + cabezaW * 0.36, cabezaY + u * 4.2, u * 2.4, u * 0.8, contorno);
    } else if (cansado) {
      px(cabezaX + cabezaW * 0.4, cabezaY + u * 4.4, u * 1.6, u * 0.5, contorno);
      // Gotas de sudor.
      px(cabezaX + cabezaW + u * 0.4, cabezaY + u * 1.6 + Math.sin(this.tiempo * 8) * u, u * 0.8, u * 1.2, '#7dd3fc');
    } else if (actor.offBalance > 0.55) {
      px(cabezaX + cabezaW * 0.36, cabezaY + u * 4.2, u * 1.4, u * 0.6, contorno);
      px(cabezaX + cabezaW * 0.54, cabezaY + u * 4.5, u * 1.2, u * 0.6, contorno);
    } else {
      px(cabezaX + cabezaW * 0.38, cabezaY + u * 4.2, u * 2.2, u * 0.7, contorno);
    }

    // Carga de potencia: barra pixelada junto al jugador.
    if (actor.charging) {
      const carga = limitar(actor.charge, 0, 1);
      const bw = u * 8;
      const bh = u * 1.4;
      const bx = -bw / 2;
      const by = cabezaY - u * 3.2;
      const colorCarga =
        carga > CARGA_GOLPE.UMBRAL_SOBRECARGA
          ? '#f87171'
          : carga >= CARGA_GOLPE.UMBRAL_CONTROL
            ? '#facc15'
            : '#a3e635';
      px(bx - 2, by - 2, bw + 4, bh + 4, contorno);
      px(bx, by, bw, bh, '#1e293b');
      px(bx, by, Math.max(2, bw * carga), bh, colorCarga);
      px(bx + bw * 0.22, by - 1, 1, bh + 2, '#ffffff');
      px(bx + bw * 0.8, by - 1, 1, bh + 2, '#f87171');
    }

    // Estela de técnica.
    if (actor.swingTimer > 0.08 && actor.swingType === 'special') {
      px(-u * 8, hombroY - u * 2, u * 16, u * 1.4, conAlfa(esHumano ? '#fbbf24' : '#f87171', actor.swingTimer * 2));
    }
    // Celebración: texto pixelado y estrellas.
    if (celebrando) {
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 8px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(esHumano ? '?VAMOS!' : '?S?!', 0, cabezaY - u * 3.4);
      px(-u * 5, cabezaY - u * 1.5, 2, 2, '#fde047');
      px(u * 5, cabezaY - u * 2.2, 2, 2, '#fde047');
    }
    ctx.restore();
  }

  private dibujarBola(
    ctx: CanvasRenderingContext2D,
    ball: BallState,
    isDemo: boolean,
    arcade: VistaArcade | null,
    factorRadio = 1,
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
    const r = Math.max(2.8, this.radioBaseBola() * factorRadio * this.proy.unitZ * pt.s * 2.7);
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
                        : ball.shotType === 'topspin'
                          ? '#facc15'
                          : ball.shotType === 'slice'
                            ? '#38bdf8'
                            : ball.shotType === 'lob'
                              ? '#86efac'
                              : ball.shotType === 'drop'
                                ? '#fca5a5'
                                : ball.shotType === 'smash'
                                  ? '#fb923c'
                                  : ball.shotType === 'passing'
                                    ? '#e879f9'
                                    : '#f8fafc';
      ctx.save();
      ctx.lineCap = 'butt';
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

    // Cuerpo de la bola con contorno oscuro y aplastamiento al botar.
    const squash =
      this.boteAnimo.vida > 0 && Math.hypot(ball.x - this.boteAnimo.x, ball.y - this.boteAnimo.y) < 1.4
        ? this.boteAnimo.vida / 0.28
        : 0;
    const rx = r * (1 + squash * 0.45);
    const ry = r * (1 - squash * 0.38);
    ctx.fillStyle = '#0b1020';
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y, rx + 1.5, ry + 1.5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (colorTec) {
      ctx.fillStyle = colorTec;
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#d9f99d';
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fefce8';
    ctx.fillRect(Math.round(pt.x - rx * 0.58), Math.round(pt.y - ry * 0.62), Math.max(1, Math.round(rx * 0.5)), Math.max(1, Math.round(ry * 0.42)));
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = Math.max(1, r * 0.22);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, Math.max(1, Math.min(rx, ry) * 0.62), 0.3, 2.3);
    ctx.stroke();
  }

  /* ==================== HUD EN CANVAS ==================== */

  /** Zona de contacto de la bola, arrastre pull-back, potencia y punto de mira. */
  private dibujarIndicadorPointer(
    ctx: CanvasRenderingContext2D,
    match: TennisMatch,
    W: number,
    H: number,
  ): void {
    const ind = this.indicadorPointer;
    if (!ind || !ind.active) return;
    const u = Math.min(W, H) / 720;
    const humano = match.getHumanActor();
    const carga = humano ? limitar(humano.charge, 0, 1) : 0;
    const coloresGolpe: Record<string, string> = {
      flat: '#f8fafc',
      topspin: '#facc15',
      slice: '#38bdf8',
      lob: '#86efac',
      drop: '#f472b6',
      passing: '#e879f9',
      volley: '#fbbf24',
      smash: '#fb923c',
      special: '#fde047',
    };
    const colorGolpe = coloresGolpe[ind.shot] ?? '#f8fafc';
    const etiquetas: Record<string, string> = {
      flat: 'PLANO',
      topspin: 'TOPSPIN',
      slice: 'SLICE',
      lob: 'GLOBO',
      drop: 'DEJADA',
      passing: 'PASSING',
      volley: 'VOLEA',
      smash: 'REMATE',
      special: 'ESPECIAL',
    };

    // 1) Zona de contacto alrededor de la bola (para leer arriba/lados/abajo).
    const bola = this.obtenerBolaPantalla(match);
    const bx = bola.x * W;
    const by = bola.y * H;
    const br = bola.r * W;
    const radio = Math.max(42, Math.min(W, H) * 0.145, br * 2.8);
    ctx.save();
    ctx.fillStyle = 'rgba(2,8,20,0.30)';
    ctx.beginPath();
    ctx.arc(bx, by, radio, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, 2.2 * u);
    ctx.strokeStyle = 'rgba(248,250,252,0.85)';
    ctx.beginPath();
    ctx.arc(bx, by, radio, 0, Math.PI * 2);
    ctx.stroke();

    const arco = (desde: number, hasta: number, color: string, grosor: number): void => {
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, grosor);
      ctx.beginPath();
      ctx.arc(bx, by, radio - Math.max(3, 5 * u), desde, hasta);
      ctx.stroke();
    };
    // Arriba = topspin/globo; lados = slice; abajo = dejada; centro = plano.
    const esArriba = ind.shot === 'topspin' || ind.shot === 'lob';
    const esLado = ind.shot === 'slice';
    const esAbajo = ind.shot === 'drop';
    const esCentro = ind.shot === 'flat' || ind.shot === 'passing';
    arco(-Math.PI * 0.72, -Math.PI * 0.28, '#facc15', esArriba ? 7 * u + 2 : 3);
    arco(Math.PI * 0.72, Math.PI * 1.28, '#f472b6', esAbajo ? 7 * u + 2 : 3);
    arco(-Math.PI * 0.22, Math.PI * 0.22, '#38bdf8', esLado ? 7 * u + 2 : 3);
    arco(Math.PI * 0.78, Math.PI * 1.22, '#38bdf8', esLado ? 7 * u + 2 : 3);
    if (esCentro) {
      ctx.fillStyle = 'rgba(248,250,252,0.28)';
      ctx.beginPath();
      ctx.arc(bx, by, radio * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = colorGolpe;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bx, by, radio * 0.32, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Etiqueta del golpe seleccionado bajo la zona.
    const textoGolpe = etiquetas[ind.shot] ?? ind.shot.toUpperCase();
    ctx.font = `800 ${9 * u + 2}px Rajdhani, Segoe UI, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const anchoEtiqueta = ctx.measureText(textoGolpe).width + 12 * u + 6;
    ctx.fillStyle = 'rgba(2,8,20,0.82)';
    rectRedondeado(ctx, bx - anchoEtiqueta / 2, by + radio + 4 * u, anchoEtiqueta, 13 * u + 6, 4 * u);
    ctx.fill();
    ctx.fillStyle = colorGolpe;
    ctx.fillText(textoGolpe, bx, by + radio + 10.5 * u + 3);

    // 2) Línea de arrastre pull-back, potencia y punto de mira.
    if (ind.charging) {
      const sx = ind.startX * W;
      const sy = ind.startY * H;
      const cx = ind.x * W;
      const cy = ind.y * H;
      const colorCarga =
        carga > CARGA_GOLPE.UMBRAL_SOBRECARGA
          ? '#f87171'
          : carga >= CARGA_GOLPE.UMBRAL_CONTROL
            ? '#facc15'
            : '#a3e635';
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(2,8,20,0.65)';
      ctx.lineWidth = Math.max(4, 7 * u);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(cx, cy);
      ctx.stroke();
      ctx.strokeStyle = colorCarga;
      ctx.lineWidth = Math.max(2, 3.5 * u);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(cx, cy);
      ctx.stroke();
      // Círculo de origen y de arrastre.
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(3, 5 * u), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = colorCarga;
      ctx.strokeStyle = '#04101f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(5, 8 * u), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Barra de potencia junto al punto de arrastre.
      const barW = 64 * u + 8;
      const barH = 7 * u + 2;
      const barX = cx - barW / 2;
      const barY = cy + 14 * u;
      ctx.fillStyle = 'rgba(2,8,20,0.85)';
      rectRedondeado(ctx, barX - 2, barY - 2, barW + 4, barH + 4, 3);
      ctx.fill();
      ctx.fillStyle = colorCarga;
      rectRedondeado(ctx, barX, barY, Math.max(3, barW * carga), barH, 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.font = `800 ${8 * u + 2}px Rajdhani, Segoe UI, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(`POTENCIA ${Math.round(carga * 100)}%`, cx, barY + barH + 9 * u + 2);

      // Punto de mira aproximado en la pista contraria (siempre al fondo rival).
      const halfX = match.config.mode === 'doubles' ? COURT.DOUBLES_HALF_X : COURT.SINGLES_HALF_X;
      const targetX = limitar(ind.aimX, -1, 1) * (halfX - 0.35);
      const fraccion = limitar(0.5 - ind.aimY * 0.5, 0, 1);
      const profMax = ind.shot === 'drop' ? 3.6 : ind.shot === 'lob' ? COURT.HALF_Y - 1.2 : COURT.HALF_Y - 0.7;
      const profundidad = 2.4 + fraccion * (profMax - 2.4);
      const marca = this.proyectar(targetX, -profundidad, 0);
      const rMarca = Math.max(5, 9 * u);
      ctx.strokeStyle = colorGolpe;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(marca.x, marca.baseY, rMarca, rMarca * 0.48, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(marca.x - rMarca * 1.4, marca.baseY);
      ctx.lineTo(marca.x + rMarca * 1.4, marca.baseY);
      ctx.moveTo(marca.x, marca.baseY - rMarca * 0.75);
      ctx.lineTo(marca.x, marca.baseY + rMarca * 0.75);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* ==================== OVERLAY RETRO SLAM (FASES) ==================== */

  private dibujarFasesRetro(
    ctx: CanvasRenderingContext2D,
    match: TennisMatch,
    vista: VistaFasesRetro,
    W: number,
    H: number,
  ): void {
    const esc = H / 360;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (vista.fase === 'en_juego') {
      const humano = match.getHumanActor();
      if (
        match.phase === 'rally' &&
        humano &&
        match.ball.inPlay &&
        match.ball.lastTeam !== null &&
        match.ball.lastTeam !== humano.team
      ) {
        this.dibujarLeyendaFase(
          ctx,
          W,
          H,
          esc,
          'AUTO-RUN · DESLIZA ↑ MIENTRAS LLEGA LA BOLA PARA SUBIR A LA RED',
          '#a3e635',
        );
      }
      ctx.restore();
      return;
    }

    ctx.fillStyle = 'rgba(2,8,20,0.18)';
    ctx.fillRect(0, 0, W, H);

    if (vista.fase === 'apuntar') {
      this.dibujarFaseApuntar(ctx, match, vista, W, H, esc);
    } else {
      this.dibujarFaseImpacto(ctx, vista, W, H, esc);
    }
    ctx.restore();
  }

  private dibujarBannerFase(
    ctx: CanvasRenderingContext2D,
    W: number,
    esc: number,
    titulo: string,
    subtitulo: string,
    color: string,
  ): void {
    const bw = Math.min(W - 40 * esc, 390 * esc);
    const bh = 32 * esc;
    const x = Math.round((W - bw) / 2);
    const y = Math.round(54 * esc);
    ctx.save();
    ctx.fillStyle = 'rgba(4,10,22,0.92)';
    rectRedondeado(ctx, x, y, bw, bh, 8 * esc);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.5, 2 * esc);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.font = `800 ${11 * esc}px Rajdhani, Segoe UI, sans-serif`;
    ctx.fillText(titulo, W / 2, y + 11 * esc);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = `600 ${8.5 * esc}px Rajdhani, Segoe UI, sans-serif`;
    ctx.fillText(subtitulo, W / 2, y + 23 * esc);
    ctx.restore();
  }

  private dibujarLeyendaFase(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    esc: number,
    texto: string,
    color: string,
  ): void {
    ctx.save();
    const minX = 298 * esc;
    const maxAncho = Math.max(160 * esc, W - minX - 8 * esc);
    let tamFuente = 8.5 * esc;
    ctx.font = `800 ${tamFuente}px Rajdhani, Segoe UI, sans-serif`;
    let anchoTexto = ctx.measureText(texto).width;
    const anchoUtil = Math.max(80 * esc, maxAncho - 18 * esc);
    if (anchoTexto > anchoUtil) {
      tamFuente = Math.max(5.5 * esc, tamFuente * (anchoUtil / anchoTexto));
      ctx.font = `800 ${tamFuente}px Rajdhani, Segoe UI, sans-serif`;
      anchoTexto = ctx.measureText(texto).width;
    }
    const bw = Math.min(maxAncho, anchoTexto + 18 * esc);
    const bh = 20 * esc;
    const x = Math.round(W - bw - 8 * esc);
    const y = Math.round(H - bh - 6 * esc);
    ctx.fillStyle = 'rgba(4,10,22,0.9)';
    rectRedondeado(ctx, x, y, bw, bh, 6 * esc);
    ctx.fill();
    ctx.strokeStyle = conAlfa(color, 0.85);
    ctx.lineWidth = Math.max(1, 1.5 * esc);
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(texto, x + bw / 2, y + bh / 2 + 0.5);
    ctx.restore();
  }

  private dibujarDiana(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    radio: number,
    color: string,
    esc: number,
  ): void {
    ctx.save();
    ctx.lineWidth = Math.max(2, 2.4 * esc);
    ctx.strokeStyle = 'rgba(4,10,22,0.8)';
    ctx.beginPath();
    ctx.ellipse(px, py + 1.5 * esc, radio * 1.2, radio * 0.55, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.ellipse(px, py, radio * 1.2, radio * 0.55, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(px, py, radio * 0.72, radio * 0.33, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(px - radio * 1.7, py);
    ctx.lineTo(px - radio * 1.35, py);
    ctx.moveTo(px + radio * 1.35, py);
    ctx.lineTo(px + radio * 1.7, py);
    ctx.moveTo(px, py - radio * 0.95);
    ctx.lineTo(px, py - radio * 0.68);
    ctx.moveTo(px, py + radio * 0.68);
    ctx.lineTo(px, py + radio * 0.95);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(px, py, radio * 0.18, radio * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private dibujarFaseApuntar(
    ctx: CanvasRenderingContext2D,
    match: TennisMatch,
    vista: VistaFasesRetro,
    W: number,
    H: number,
    esc: number,
  ): void {
    const esSaque = vista.tipo === 'saque';
    const color = esSaque ? '#38bdf8' : '#facc15';
    this.dibujarBannerFase(
      ctx,
      W,
      esc,
      esSaque ? 'SAQUE · FASE 1 · PAUSA TOTAL' : 'FASE 1 · PAUSA TOTAL · APUNTA Y CARGA',
      esSaque
        ? 'Mantén y arrastra hacia atrás · izq/der = dirección del saque'
        : 'Distancia hacia atrás = potencia · izquierda/derecha = dirección',
      color,
    );

    const actorLocal =
      match.actors.find((a) => a.team === vista.equipoHumano && a.controller === 'human') ??
      match.actors.find((a) => a.team === vista.equipoHumano) ??
      match.getHumanActor() ??
      match.getServerActor();
    const origen = this.proyectar(actorLocal.x, actorLocal.y, 1.1);
    const destino = this.proyectar(vista.objetivoX, vista.objetivoY, 0);

    // Línea/flecha discreta hacia el punto de caída y diana limpia en la pista rival.
    ctx.save();
    ctx.setLineDash([5 * esc, 4 * esc]);
    ctx.lineWidth = Math.max(1.5, 2 * esc);
    ctx.strokeStyle = 'rgba(4,10,22,0.72)';
    ctx.beginPath();
    ctx.moveTo(origen.x, origen.y + 1.5 * esc);
    ctx.lineTo(destino.x, destino.baseY + 1.5 * esc);
    ctx.stroke();
    ctx.strokeStyle = conAlfa(color, 0.95);
    ctx.beginPath();
    ctx.moveTo(origen.x, origen.y);
    ctx.lineTo(destino.x, destino.baseY);
    ctx.stroke();
    ctx.setLineDash([]);
    const ang = Math.atan2(destino.baseY - origen.y, destino.x - origen.x);
    const ah = 7 * esc;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(destino.x, destino.baseY);
    ctx.lineTo(destino.x - Math.cos(ang - 0.5) * ah, destino.baseY - Math.sin(ang - 0.5) * ah);
    ctx.lineTo(destino.x - Math.cos(ang + 0.5) * ah, destino.baseY - Math.sin(ang + 0.5) * ah);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    const radioDiana = 22 * esc * Math.max(0.6, destino.s);
    this.dibujarDiana(ctx, destino.x, destino.baseY, radioDiana, color, esc);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${8 * esc}px Rajdhani, Segoe UI, sans-serif`;
    ctx.fillStyle = 'rgba(4,10,22,0.9)';
    ctx.fillRect(
      Math.round(destino.x - 24 * esc),
      Math.round(destino.baseY + radioDiana * 0.72),
      Math.round(48 * esc),
      Math.round(10 * esc),
    );
    ctx.fillStyle = color;
    ctx.fillText(esSaque ? 'SAQUE' : 'OBJETIVO', destino.x, destino.baseY + radioDiana * 0.72 + 5.5 * esc);
    ctx.restore();

    if (vista.arrastrando) {
      const sx = vista.inicioX * W;
      const sy = vista.inicioY * H;
      const cx = vista.punteroX * W;
      const cy = vista.punteroY * H;
      const colorPot =
        vista.potencia > 0.85 ? '#f87171' : vista.potencia >= 0.5 ? '#facc15' : '#a3e635';
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(4,10,22,0.75)';
      ctx.lineWidth = Math.max(4, 7 * esc);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(cx, cy);
      ctx.stroke();
      ctx.strokeStyle = colorPot;
      ctx.lineWidth = Math.max(2, 3.5 * esc);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(cx, cy);
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(3, 4.5 * esc), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = colorPot;
      ctx.strokeStyle = '#04101f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(4, 6.5 * esc), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const barW = 118 * esc;
      const barH = 9 * esc;
      let bx = cx - barW / 2;
      bx = limitar(bx, 8 * esc, W - barW - 8 * esc);
      let by = cy + 18 * esc;
      if (by + barH + 24 * esc > H - 32 * esc) by = cy - 30 * esc;
      ctx.fillStyle = 'rgba(4,10,22,0.88)';
      rectRedondeado(ctx, bx - 3 * esc, by - 3 * esc, barW + 6 * esc, barH + 6 * esc, 3 * esc);
      ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(Math.round(bx), Math.round(by), Math.round(barW), Math.round(barH));
      ctx.fillStyle = colorPot;
      ctx.fillRect(
        Math.round(bx),
        Math.round(by),
        Math.max(2, Math.round(barW * limitar(vista.potencia, 0, 1))),
        Math.round(barH),
      );
      ctx.fillStyle = '#f8fafc';
      ctx.font = `800 ${8.5 * esc}px Rajdhani, Segoe UI, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const dirTexto =
        vista.direccion < -0.12
          ? 'IZQUIERDA'
          : vista.direccion > 0.12
            ? 'DERECHA'
            : 'CENTRO';
      ctx.fillText(
        `POTENCIA ${Math.round(vista.potencia * 100)}% · ${dirTexto}`,
        bx + barW / 2,
        by + barH + 10 * esc,
      );
      ctx.restore();
    }

    this.dibujarLeyendaFase(
      ctx,
      W,
      H,
      esc,
      vista.arrastrando
        ? 'SUELTA PARA FIJAR POTENCIA Y DIRECCIÓN Y PASAR A LA FASE 2'
        : esSaque
          ? 'MANTÉN PULSADO Y ARRASTRA HACIA ABAJO · IZQ/DER = DIRECCIÓN DEL SAQUE'
          : 'MANTÉN PULSADO Y ARRASTRA HACIA ABAJO · IZQ/DER = DIRECCIÓN · SIN LÍMITE DE TIEMPO',
      color,
    );
  }

  private dibujarFaseImpacto(
    ctx: CanvasRenderingContext2D,
    vista: VistaFasesRetro,
    W: number,
    H: number,
    esc: number,
  ): void {
    const esSaque = vista.tipo === 'saque';
    const geom = vista.bolaGrande;
    const bx = geom.x * W;
    const by = geom.y * H;
    const br = geom.r * W;
    const ix = geom.impactoX * W;
    const iy = geom.impactoY * H;
    const color = vista.clutch ? '#f87171' : esSaque ? '#38bdf8' : '#facc15';

    this.dibujarBannerFase(
      ctx,
      W,
      esc,
      esSaque ? 'SAQUE · FASE 2 · PAUSA TOTAL · TOCA LA BOLA' : 'FASE 2 · PAUSA TOTAL · TOCA LA BOLA',
      vista.clutch
        ? 'PUNTO DE PRESIÓN · BOLA MÁS RÁPIDA Y PEQUEÑA · CONCENTRACIÓN AYUDA'
        : esSaque
          ? 'Centro = seguro dentro · arriba = topspin · lados/abajo = slice · desliza ↑'
          : 'Arriba topspin · lados slice · abajo dejada · centro plano · desliza ↑ globo',
      color,
    );

    // Punto de impacto claro con anillo de progreso.
    ctx.save();
    ctx.lineWidth = Math.max(1, 3 * esc);
    ctx.strokeStyle = 'rgba(148,163,184,0.3)';
    ctx.beginPath();
    ctx.arc(ix, iy, 27 * esc, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(ix, iy, 27 * esc, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - vista.progreso));
    ctx.stroke();
    ctx.lineWidth = Math.max(1.5, 2 * esc);
    ctx.beginPath();
    ctx.arc(ix, iy, 12 * esc, 0, Math.PI * 2);
    ctx.moveTo(ix - 19 * esc, iy);
    ctx.lineTo(ix - 8 * esc, iy);
    ctx.moveTo(ix + 8 * esc, iy);
    ctx.lineTo(ix + 19 * esc, iy);
    ctx.moveTo(ix, iy - 19 * esc);
    ctx.lineTo(ix, iy - 8 * esc);
    ctx.moveTo(ix, iy + 8 * esc);
    ctx.lineTo(ix, iy + 19 * esc);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ix, iy, 3.2 * esc, 0, Math.PI * 2);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${8.5 * esc}px Rajdhani, Segoe UI, sans-serif`;
    ctx.fillStyle = 'rgba(4,10,22,0.9)';
    ctx.fillRect(Math.round(ix - 28 * esc), Math.round(iy + 31 * esc), Math.round(56 * esc), Math.round(11 * esc));
    ctx.fillStyle = '#f8fafc';
    ctx.fillText('IMPACTO', ix, iy + 36.5 * esc);
    ctx.restore();

    // Estela de la bola grande acercándose.
    for (let i = 3; i >= 1; i -= 1) {
      const atras = Math.max(0, vista.progreso - i * 0.055);
      if (atras >= vista.progreso) continue;
      const g = geometriaBolaGrande(atras, vista.factorRadio, esSaque);
      const gx = g.x * W;
      const gy = g.y * H;
      const gr = g.r * W;
      ctx.fillStyle = `rgba(217,249,157,${0.16 - i * 0.035})`;
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      ctx.fill();
    }

    this.dibujarBolaGrandeFase(ctx, bx, by, br, esc, esSaque);

    this.dibujarLeyendaFase(
      ctx,
      W,
      H,
      esc,
      esSaque
        ? 'CENTRO = SEGURO DENTRO · ARRIBA = TOPSPIN · LADOS/ABAJO = SLICE · ↑ = TOPSPIN'
        : 'TOCA LA BOLA → ARRIBA: TOPSPIN · LADOS: SLICE · ABAJO: DEJADA · CENTRO: PLANO · ↑: GLOBO',
      color,
    );
  }

  private dibujarBolaGrandeFase(
    ctx: CanvasRenderingContext2D,
    bx: number,
    by: number,
    br: number,
    esc: number,
    esSaque: boolean,
  ): void {
    ctx.save();
    // Sombra pixelada.
    ctx.fillStyle = 'rgba(2,8,20,0.38)';
    ctx.beginPath();
    ctx.arc(bx + 3 * esc, by + 5 * esc, br + 3 * esc, 0, Math.PI * 2);
    ctx.fill();
    // Borde y cuerpo de la bola.
    ctx.fillStyle = '#0b1020';
    ctx.beginPath();
    ctx.arc(bx, by, br + 2.5 * esc, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d9f99d';
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = 'rgba(132,204,22,0.65)';
    ctx.beginPath();
    ctx.arc(bx + br * 0.72, by + br * 0.72, br * 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath();
    ctx.arc(bx - br * 0.34, by - br * 0.36, br * 0.26, 0, Math.PI * 2);
    ctx.fill();
    // Costuras blancas de tenis.
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = Math.max(2, br * 0.09);
    ctx.beginPath();
    ctx.arc(bx - br * 1.02, by, br * 1.2, -0.72, 0.72);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(bx + br * 1.02, by, br * 1.2, Math.PI - 0.72, Math.PI + 0.72);
    ctx.stroke();
    ctx.restore();

    // Guías de zona alrededor de la bola grande.
    const arco = (desde: number, hasta: number, color: string, grosor: number): void => {
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.5, grosor);
      ctx.beginPath();
      ctx.arc(bx, by, br + 5 * esc, desde, hasta);
      ctx.stroke();
    };
    arco(-Math.PI * 0.74, -Math.PI * 0.26, '#facc15', 3.2 * esc);
    arco(-Math.PI * 0.24, Math.PI * 0.24, '#38bdf8', 2.6 * esc);
    arco(Math.PI * 0.76, Math.PI * 1.24, '#38bdf8', 2.6 * esc);
    arco(Math.PI * 0.26, Math.PI * 0.74, esSaque ? '#a3e635' : '#f472b6', 3.2 * esc);
    ctx.fillStyle = 'rgba(248,250,252,0.85)';
    ctx.strokeStyle = '#0b1020';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(bx, by, Math.max(5, br * 0.22), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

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
    const enFaseRetro = this.vistaFases !== null && this.vistaFases.fase !== 'en_juego';
    if (match.phase === 'serving' && !enFaseRetro) {
      this.dibujarRedondelSaque(ctx, match, u);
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
    const momentum = Math.round(match.momentum[humano.team]);
    ctx.textAlign = 'right';
    ctx.fillStyle = confianza >= 60 ? '#a3e635' : confianza >= 30 ? '#fbbf24' : '#f87171';
    ctx.font = `700 ${11 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.fillText(
      `CONF ${confianza} · MOM ${momentum}`,
      px + panelW - 14 * u,
      py + 16 * u,
    );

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

  /** Aviso de punto decisivo (nervios): se muestra bajo el marcador. */
  private dibujarPresion(ctx: CanvasRenderingContext2D, match: TennisMatch, u: number): void {
    if (match.phase !== 'rally' && match.phase !== 'serving') return;
    const s = match.score;
    if (s.matchOver) return;
    const esBreak = match.isBreakPoint();
    const decisivo =
      esBreak ||
      match.isMatchPoint() ||
      (s.isTiebreak && Math.max(s.tiebreakPoints[0], s.tiebreakPoints[1]) >= 8) ||
      (!s.isTiebreak && s.points[0] >= 3 && s.points[1] >= 3) ||
      (s.games[0] === s.games[1] && s.games[0] >= 4);
    if (!decisivo) return;
    const pulso = 0.7 + 0.3 * Math.sin(this.tiempo * 7);
    const texto = match.isMatchPoint()
      ? '● PUNTO DE PARTIDO · NERVIOS'
      : esBreak
        ? '● PUNTO DE BREAK · PRESIÓN EN EL SAQUE'
        : '● PUNTO DECISIVO · NERVIOS';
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
