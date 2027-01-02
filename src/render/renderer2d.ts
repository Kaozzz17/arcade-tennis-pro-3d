/**
 * Renderizador 2D de perspectiva broadcast/isometría estilizada sobre HTML5 Canvas HiDPI.
 * Pista en trapecio 2.5D, sombras nítidas, marcador de bote, 3 superficies procedurales,
 * HUD de transmisión, redondel de saque Tiebreak y carga de potencia junto al jugador.
 */
import { CARGA_GOLPE, COURT, SURFACES } from '../core/constants';
import type { IndicadorPointer } from '../core/input';
import { TECNICAS, type TecnicaId } from '../engine/arcade';
import type { VistaFasesRetro } from '../engine/fasesRetro';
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
  ShotType,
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
    cieloArriba: '#176a9b',
    cieloAbajo: '#58bce8',
    pista: '#1686cf',
    exterior: '#43b7e5',
    lineas: '#ffffff',
    luz: '#ffe9b0',
    foco: 0.06,
    noche: false,
    particulasClima: 'despejado',
  },
  tierra: {
    nombre: 'TIERRA BATIDA',
    cieloArriba: '#1d0e08',
    cieloAbajo: '#3d1c0e',
    pista: '#c95f35',
    exterior: '#df8657',
    lineas: '#fffaf2',
    luz: '#ffb96b',
    foco: 0.1,
    noche: false,
    particulasClima: 'despejado',
  },
  hierba: {
    nombre: 'HIERBA',
    cieloArriba: '#286d32',
    cieloAbajo: '#72aa48',
    pista: '#329d43',
    exterior: '#286f36',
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
  /** Resolución lógica vertical, adaptada a la altura en escritorio y móvil. */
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
  private puntoToqueFase: { x: number; y: number; vida: number } | null = null;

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

  /** Conserva brevemente el punto exacto del toque al salir de la pausa de impacto. */
  marcarToqueFase(x: number, y: number): void {
    this.puntoToqueFase = { x, y, vida: 0.28 };
  }

  /** Geometría idéntica para dibujar y detectar el toque sobre la bola de Fase 2. */
  obtenerBolaFase(match: TennisMatch, vista: VistaFasesRetro): VistaFasesRetro['bolaGrande'] {
    const base = vista.bolaGrande;
    const W = this.ancho;
    const H = this.alto;
    const bola = match.ball;
    const destino = this.proyectar(bola.x, bola.y, Math.max(0, bola.z));
    const impactoX = destino.x / W;
    const impactoY = limitar(destino.y / H, 0.12, 0.78);
    let inicioX = impactoX;
    let inicioY = impactoY - 0.19;

    if (vista.tipo !== 'saque' && bola.trail.length > 1) {
      const actual = bola.trail[bola.trail.length - 1];
      const anterior = bola.trail[Math.max(0, bola.trail.length - 5)];
      if (actual && anterior) {
        const puntoActual = this.proyectar(actual.x, actual.y, Math.max(0, actual.z));
        const puntoAnterior = this.proyectar(anterior.x, anterior.y, Math.max(0, anterior.z));
        const dx = puntoActual.x - puntoAnterior.x;
        const dy = puntoActual.y - puntoAnterior.y;
        const modulo = Math.hypot(dx, dy);
        if (modulo > 0.5) {
          const factorDistancia =
            bola.shotType === 'drop' ? 0.105 : bola.shotType === 'slice' ? 0.14 : bola.shotType === 'lob' ? 0.19 : 0.16;
          const distancia = W * factorDistancia;
          inicioX = impactoX - (dx / modulo) * (distancia / W);
          inicioY = impactoY - (dy / modulo) * (distancia / H);
        }
      }
    }

    inicioX = limitar(inicioX, 0.06, 0.94);
    inicioY = limitar(inicioY, 0.07, 0.83);
    const t = limitar(vista.progreso, 0, 1);
    const suave =
      bola.shotType === 'lob'
        ? t * (0.72 + 0.28 * t)
        : vista.tipo === 'saque'
          ? t
          : t * t * (3 - 2 * t);
    const x = lerp(inicioX, impactoX, suave);
    let y = lerp(inicioY, impactoY, suave);
    const arco = Math.sin(Math.PI * suave);

    if (bola.shotType === 'lob') {
      y -= arco * 0.095;
    } else if (bola.shotType === 'drop') {
      y += Math.sin((Math.PI * suave) / 2) * (1 - suave) * 0.08;
    } else if (bola.shotType === 'slice') {
      y -= arco * 0.016;
    } else if (bola.shotType === 'topspin') {
      y += arco * 0.024;
    }

    return {
      ...base,
      x,
      y: limitar(y, 0.06, 0.84),
      impactoX,
      impactoY,
    };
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
    const aspecto = vw / vh;
    // Retro Slam se diseña en vertical. En móvil se adapta a la altura disponible;
    // en escritorio conserva un marco vertical en vez de estirar la pista a 16:9.
    this.ancho = 360;
    this.alto = aspecto < 1 ? Math.round(360 / aspecto) : 640;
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
    const vertical = W < H;
    const yLejos = H * (vertical ? 0.22 : this.camara === 'low' ? 0.18 : 0.17);
    const yCerca = H * (vertical ? 0.78 : 0.82);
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
    const vertical = W < H;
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
    const paletaPublico = ['#d7e3ed', '#c9a56d', '#4d91aa', '#b86a55', '#8794a2', '#526982', '#e6dbbb'];
    const paletaPiel = ['#f0c8a0', '#e0b48d', '#d29e74', '#b98156', '#8d5b38', '#5e3a22'];
    const paletaPelo = ['#171210', '#3a2618', '#6b4423', '#b88a44', '#d8d2c3'];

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

    if (this.escenario === 'dura' || this.escenario === 'tierra' || this.escenario === 'hierba') {
      const arbol = (x: number, y: number, k: number): void => {
        ctx.fillStyle = '#5b3b27';
        ctx.fillRect(x + 7 * k, y + 13 * k, 4 * k, 13 * k);
        ctx.fillStyle = '#174c35';
        ctx.fillRect(x + 2 * k, y + 7 * k, 14 * k, 12 * k);
        ctx.fillStyle = '#286844';
        ctx.fillRect(x + 5 * k, y + 2 * k, 11 * k, 12 * k);
        ctx.fillRect(x, y + 9 * k, 9 * k, 8 * k);
        ctx.fillStyle = '#3a8050';
        ctx.fillRect(x + 6 * k, y + 4 * k, 6 * k, 4 * k);
      };
      const tamArbol = vertical ? 1.6 : 0.72;
      arbol(Math.round(W * 0.02), Math.round(H * 0.01), tamArbol);
      arbol(Math.round(W * 0.92), Math.round(H * 0.015), tamArbol);
    }

    // 3. Graderíos arriba y abajo; asientos numerados y público sentado.
    const alturaValla = vertical ? 18 : 15;
    const yValla = Math.max(8, Math.round(p.yLejos - alturaValla));
    const yVallaBaja = Math.min(H - alturaValla - 4, Math.round(p.yCerca + 3));
    const filasGrada = vertical ? 4 : 2;
    this.asientosPublico = [];
    const dibujarGrada = (inicio: number, fin: number, desplazamientoFila: number): void => {
      const alto = Math.max(0, fin - inicio);
      if (alto < 8) return;
      ctx.fillStyle = '#10263a';
      ctx.fillRect(0, inicio, W, alto);
      const altoFila = alto / filasGrada;
      for (let fila = 0; fila < filasGrada; fila += 1) {
        const fy = Math.floor(inicio + fila * altoFila);
        const sillaY = Math.floor(fy + altoFila * 0.52);
        ctx.fillStyle = fila % 2 === 0 ? '#1c3b55' : '#17334b';
        ctx.fillRect(0, fy, W, Math.max(1, Math.floor(altoFila - 1)));
        for (let x = 6 + (fila % 2) * 7; x < W - 6; x += 15) {
          if (Math.abs(x - W / 2) < 5 || rng() < 0.16) continue;
          // Asiento individual con respaldo y borde de luz, nunca manchas sueltas.
          ctx.fillStyle = '#0b1c2b';
          ctx.fillRect(x - 5, sillaY - 5, 11, 10);
          ctx.fillStyle = fila % 2 === 0 ? '#42647b' : '#35576e';
          ctx.fillRect(x - 4, sillaY - 4, 9, 6);
          ctx.fillStyle = '#69879a';
          ctx.fillRect(x - 4, sillaY + 2, 9, 1);
          if (rng() < 0.2) continue;
          this.asientosPublico.push({
            x,
            y: sillaY - 12,
            fila: fila + desplazamientoFila,
            color: paletaPublico[Math.floor(rng() * paletaPublico.length)] ?? '#d7e3ed',
            piel: paletaPiel[Math.floor(rng() * paletaPiel.length)] ?? '#e0b48d',
            pelo: paletaPelo[Math.floor(rng() * paletaPelo.length)] ?? '#171210',
          });
        }
      }
      for (let i = 1; i < 10; i += 1) {
        const pasilloX = Math.floor((i * W) / 10);
        ctx.fillStyle = 'rgba(4,12,22,0.7)';
        ctx.fillRect(pasilloX - 2, inicio, 4, alto);
      }
    };
    const colorValla =
      this.escenario === 'tierra' || this.escenario === 'playa'
        ? '#75452f'
        : this.escenario === 'hierba'
          ? '#20533c'
          : '#31566b';
    const dibujarValla = (y: number): void => {
      ctx.fillStyle = '#0b1c2b';
      ctx.fillRect(0, y - 2, W, alturaValla + 4);
      ctx.fillStyle = colorValla;
      ctx.fillRect(0, y, W, alturaValla);
      ctx.fillStyle = 'rgba(221,238,245,0.42)';
      ctx.fillRect(0, y, W, 1);
      ctx.fillRect(0, y + alturaValla - 1, W, 1);
      const logos = ['CAFÉ FARO', 'RETRO SLAM', 'RAQUETAS KESTREL'];
      const panelW = W / logos.length;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `bold ${vertical ? 8 : 7}px "Courier New", monospace`;
      ctx.fillStyle = '#d7e3e7';
      logos.forEach((logo, indice) => {
        if (indice > 0) {
          ctx.fillStyle = 'rgba(220,236,242,0.2)';
          ctx.fillRect(Math.floor(indice * panelW), y + 3, 1, alturaValla - 6);
          ctx.fillStyle = '#d7e3e7';
        }
        ctx.fillText(logo, panelW * (indice + 0.5), y + alturaValla / 2);
      });
    };
    dibujarGrada(vertical ? 18 : 3, yValla - 2, 0);
    dibujarGrada(yVallaBaja + alturaValla + 8, H - 12, filasGrada);
    dibujarValla(yValla);
    dibujarValla(yVallaBaja);

    // 4. Suelo exterior y pista.
    const lateralExterior = Math.max(
      COURT.DOUBLES_HALF_X + COURT.RUNOFF_X,
      this.ancho / (2 * this.proy.unitX * this.proy.lejura) + 1.2,
    );
    const fuera = -lateralExterior;
    const dentro = lateralExterior;
    const fondo = -COURT.HALF_Y - COURT.RUNOFF_Y;
    const techo = COURT.HALF_Y + COURT.RUNOFF_Y;
    this.rellenarQuad(ctx, fuera, fondo, dentro, techo, tema.exterior);

    // Marca del torneo grabada con discreción en ambos pasillos exteriores.
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = tema.lineas;
    ctx.font = 'bold 9px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const y of [-COURT.HALF_Y - 1.65, COURT.HALF_Y + 1.65]) {
      const marca = this.proyectar(0, y, 0);
      ctx.fillText('RETRO SLAM TENNIS', Math.round(marca.x), Math.round(marca.baseY));
    }
    ctx.restore();

    if (this.escenario === 'tierra') {
      this.pintarMotasTierra(ctx, rng, lateralExterior, COURT.HALF_Y + COURT.RUNOFF_Y, 520);
    } else if (this.escenario === 'hierba') {
      this.pintarFranjasHierba(ctx, lateralExterior, COURT.HALF_Y + COURT.RUNOFF_Y, true);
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
    this.dibujarVidaEstadio(ctx);
    void surf;
    void clima;
  }

  /** Figuras pixeladas estáticas (el público y el clima se animan en render). */
  private dibujarVidaEstadio(ctx: CanvasRenderingContext2D): void {
    const pixel = (x: number, y: number, w: number, h: number, color: string): void => {
      ctx.fillStyle = color;
      ctx.fillRect(
        Math.round(x),
        Math.round(y),
        Math.max(1, Math.round(w)),
        Math.max(1, Math.round(h)),
      );
    };
    // Juez de silla junto al lateral de la red, sobre una silla y escalera visibles.
    const juez = this.proyectar(-COURT.DOUBLES_HALF_X - 1.1, -0.6, 0);
    const s = Math.max(0.68, juez.s);
    const pixelJuez = (dx: number, dy: number, w: number, h: number, color: string): void => {
      pixel(juez.x + dx * s, juez.baseY + dy * s, w * s, h * s, color);
    };
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.beginPath();
    ctx.ellipse(juez.x, juez.baseY + s, 5 * s, 1.7 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    pixelJuez(-3, -9, 6, 2, '#d7e3ed');
    pixelJuez(-2.5, -7, 1, 6, '#172c3c');
    pixelJuez(1.5, -7, 1, 6, '#172c3c');
    pixelJuez(-3.5, -12, 7, 1, '#315a70');
    pixelJuez(-2, -15, 4, 3, '#e0b48d');
    pixelJuez(-2.5, -16, 5, 1, '#171210');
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
    // El buffer lógico es vertical; el DPR solo cuantiza el tamaño CSS.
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
    if (this.puntoToqueFase && dt > 0) {
      this.puntoToqueFase.vida -= dt;
      if (this.puntoToqueFase.vida <= 0) this.puntoToqueFase = null;
    }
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
      const esc = Math.min(W, H) / 360;
      const etiqueta = this.avisoFaseOnline.titulo.replace('RIVAL · ', '').slice(0, 20);
      const ancho = Math.min(W * 0.38, 156 * esc);
      ctx.save();
      ctx.fillStyle = 'rgba(5,15,20,0.78)';
      ctx.fillRect(W - ancho - 8 * esc, 34 * esc, ancho, 17 * esc);
      ctx.fillStyle = this.avisoFaseOnline.color;
      ctx.fillRect(W - ancho - 8 * esc, 34 * esc, 2 * esc, 17 * esc);
      ctx.fillStyle = '#f1f5f9';
      ctx.font = `700 ${8 * esc}px Rajdhani, Segoe UI, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(etiqueta, W - ancho / 2 - 8 * esc, 42.5 * esc, ancho - 8 * esc);
      ctx.restore();
    }
    if (!isDemo && this.puntoToqueFase) {
      this.dibujarPuntoToqueFase(ctx, this.puntoToqueFase, W, H);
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
      // Cabeza y hombros con silueta, pelo y camiseta; público sentado en su fila.
      ctx.fillStyle = '#091725';
      ctx.fillRect(x - 4, y - 1, 8, 8);
      ctx.fillStyle = a.piel;
      ctx.fillRect(x - 2, y, 5, 5);
      ctx.fillStyle = a.pelo;
      ctx.fillRect(x - 3, y - 2, 6, 2);
      ctx.fillRect(x - 3, y, 1, 2);
      ctx.fillStyle = '#091725';
      ctx.fillRect(x - 6, y + 4, 12, 7);
      ctx.fillStyle = a.color;
      ctx.fillRect(x - 5, y + 5, 10, 5);
      ctx.fillStyle = conAlfa(a.color, 0.72);
      ctx.fillRect(x - 7, y + 5, 2, 3);
      ctx.fillRect(x + 5, y + 5, 2, 3);
      if (ola > 0.6) {
        ctx.fillStyle = a.piel;
        ctx.fillRect(x - 6, y - 1, 2, 4);
        ctx.fillRect(x + 5, y - 1, 2, 4);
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
    const escalaPantalla = Math.min(this.ancho, this.alto) / 360;
    const altura = Math.min(40 * escalaPantalla, this.proy.unitZ * s * 0.96);
    const u = Math.max(1.05, altura / 24);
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
    const espalda = actor.y > 0;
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

    // Sombra ovalada discreta en el suelo, sin aro de neón.
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    ctx.ellipse(Math.round(pie.x), Math.round(pie.baseY + 1), ancho * 0.7, Math.max(2, ancho * 0.22), 0, 0, Math.PI * 2);
    ctx.fill();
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
    // Dorsal sencillo en la espalda y pequeño escudo en la camiseta rival.
    if (espalda) {
      px(-u * 0.55, torsoY + u * 1.2, u * 1.1, u * 2.2, 'rgba(255,255,255,0.78)');
    } else {
      px(-u * 2.35, torsoY + u * 1.1, u * 1.25, u * 1.25, '#f8fafc');
    }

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

    let anguloBrazo = espalda && !enGolpe && !actor.charging && !celebrando ? 0.45 : 0.85;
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

    // Raqueta fina y proporcionada (mango + cabeza ovalada + cordaje discreto).
    const anguloRaqueta = anguloBrazo + (enGolpe ? 0.35 : actor.charging ? 0.4 : 0.2);
    ctx.save();
    ctx.translate(Math.round(manoX), Math.round(manoY));
    ctx.rotate(anguloRaqueta * dirX);
    const mangoLargo = u * 3.2;
    ctx.strokeStyle = contorno;
    ctx.lineWidth = Math.max(1.2, u * 0.75);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, mangoLargo + u * 0.3);
    ctx.stroke();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = Math.max(0.8, u * 0.36);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, mangoLargo + u * 0.3);
    ctx.stroke();
    ctx.strokeStyle = colorRaqueta;
    ctx.lineWidth = Math.max(1.1, u * 0.52);
    ctx.beginPath();
    ctx.ellipse(0, mangoLargo + u * 3.3, u * 2.15, u * 2.95, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(241,245,249,0.42)';
    ctx.lineWidth = Math.max(0.6, u * 0.2);
    ctx.beginPath();
    ctx.moveTo(-u * 0.85, mangoLargo + u * 1.1);
    ctx.lineTo(-u * 0.85, mangoLargo + u * 5.5);
    ctx.moveTo(0, mangoLargo + u * 0.55);
    ctx.lineTo(0, mangoLargo + u * 6.05);
    ctx.moveTo(u * 0.85, mangoLargo + u * 1.1);
    ctx.lineTo(u * 0.85, mangoLargo + u * 5.5);
    ctx.moveTo(-u * 1.7, mangoLargo + u * 2.1);
    ctx.lineTo(u * 1.7, mangoLargo + u * 2.1);
    ctx.moveTo(-u * 2.0, mangoLargo + u * 3.3);
    ctx.lineTo(u * 2.0, mangoLargo + u * 3.3);
    ctx.moveTo(-u * 1.7, mangoLargo + u * 4.5);
    ctx.lineTo(u * 1.7, mangoLargo + u * 4.5);
    ctx.stroke();
    ctx.restore();

    // Cabeza cabezona y expresiva.
    const cabezaW = u * 5.8;
    const cabezaH = u * 5.2;
    const cabezaX = -cabezaW / 2 + mirando * u * 0.35;
    const cabezaY = torsoY - cabezaH - u * 0.6;
    px(cabezaX + u * 0.55, cabezaY - u * 0.8, cabezaW - u * 1.1, cabezaH + u * 1.6, contorno);
    px(cabezaX - u * 0.2, cabezaY + u * 0.5, cabezaW + u * 0.4, cabezaH - u, contorno);
    px(cabezaX + u * 0.45, cabezaY, cabezaW - u * 0.9, cabezaH, piel);
    // Pelo.
    px(cabezaX + u * 0.1, cabezaY - u * 0.9, cabezaW - u * 0.2, u * 1.7, contorno);
    px(cabezaX + u * 0.45, cabezaY - u * 0.4, cabezaW - u * 0.9, u * 1.1, actor.pelo);
    px(cabezaX + u * 0.1, cabezaY + u * 0.7, u * 1.1, u * 1.7, actor.pelo);
    px(cabezaX + cabezaW - u * 1.2, cabezaY + u * 0.7, u * 1.1, u * 1.7, actor.pelo);
    // Cinta.
    if (esHumano) {
      px(cabezaX - 1, cabezaY + u * 1.2, cabezaW + 2, u * 0.95, colorCinta);
      px(cabezaX - u * 2.0, cabezaY + u * 1.35, u * 1.3, u * 0.7, colorCinta);
    }
    // El jugador cercano se muestra de espaldas; el rival conserva una cara de perfil.
    if (!espalda) {
      const ojoX = mirando > 0 ? cabezaX + cabezaW * 0.62 : cabezaX + cabezaW * 0.25;
      const ojoY = cabezaY + u * 2.6;
      px(ojoX, ojoY, u * 0.95, u * 0.95, contorno);
      if (celebrando) {
        px(cabezaX + cabezaW * 0.36, cabezaY + u * 4.2, u * 2.4, u * 0.8, contorno);
      } else if (cansado) {
        px(cabezaX + cabezaW * 0.4, cabezaY + u * 4.4, u * 1.6, u * 0.5, contorno);
        px(cabezaX + cabezaW + u * 0.4, cabezaY + u * 1.6 + Math.sin(this.tiempo * 8) * u, u * 0.8, u * 1.2, '#7dd3fc');
      } else if (actor.offBalance > 0.55) {
        px(cabezaX + cabezaW * 0.36, cabezaY + u * 4.2, u * 1.4, u * 0.6, contorno);
        px(cabezaX + cabezaW * 0.54, cabezaY + u * 4.5, u * 1.2, u * 0.6, contorno);
      } else {
        px(cabezaX + cabezaW * 0.38, cabezaY + u * 4.2, u * 2.2, u * 0.7, contorno);
      }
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
    ctx.fillStyle = '#d9ed3c';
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
    const esc = Math.min(W, H) / 360;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (vista.fase === 'en_juego') {
      ctx.restore();
      return;
    }
    if (vista.fase === 'apuntar') {
      this.dibujarFaseApuntar(ctx, match, vista, W, H, esc);
    } else {
      ctx.fillStyle = 'rgba(2,8,20,0.46)';
      ctx.fillRect(0, 0, W, H);
      this.dibujarFaseImpacto(ctx, match, vista, W, H, esc);
    }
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
    const actor =
      match.actors.find((a) => a.team === vista.equipoHumano && a.controller === 'human') ??
      match.actors.find((a) => a.team === vista.equipoHumano) ??
      match.getHumanActor() ??
      match.getServerActor();
    const pie = this.proyectar(actor.x, actor.y, 0);
    const altura = Math.min(40 * (Math.min(W, H) / 360), this.proy.unitZ * pie.s * 0.96);
    const u = Math.max(1.05, altura / 24);
    const espalda = actor.y > 0;
    const deslizando = actor.slideTimer > 0;
    const buceando = actor.diveTimer > 0;
    const mirando: 1 | -1 =
      actor.vx > 0.4 ? 1 : actor.vx < -0.4 ? -1 : match.ball.x >= actor.x ? 1 : -1;
    const anguloBrazo = espalda ? 0.45 : 0.85;
    const hombroX = mirando * u * 3;
    const hombroY = -u * 10.2 + u * 1.4;
    const manoX = hombroX + Math.cos(anguloBrazo) * u * 3.4 * mirando;
    const manoY = Math.min(hombroY + Math.sin(anguloBrazo) * u * 3.4, -u * 1.4);
    const anguloRaqueta = (anguloBrazo + 0.2) * mirando;
    const centroRaquetaY = u * 6.5;
    const raquetaX = -Math.sin(anguloRaqueta) * centroRaquetaY;
    const raquetaY = Math.cos(anguloRaqueta) * centroRaquetaY;
    const inclinacion =
      limitar(actor.vx / 16, -0.22, 0.22) +
      actor.offBalance * 0.14 * mirando +
      (deslizando ? 0.35 * mirando : 0);
    const giroCuerpo = buceando
      ? (actor.diveDirX >= 0 ? 1 : -1) * 1.05
      : inclinacion;
    const ajusteBuceoY = buceando ? -altura * 0.2 : 0;
    const origen = {
      x:
        pie.x +
        Math.cos(giroCuerpo) * (manoX + raquetaX) -
        Math.sin(giroCuerpo) * (manoY + raquetaY + ajusteBuceoY),
      y:
        pie.baseY +
        Math.sin(giroCuerpo) * (manoX + raquetaX) +
        Math.cos(giroCuerpo) * (manoY + raquetaY + ajusteBuceoY),
    };
    const destino = this.proyectar(vista.objetivoX, vista.objetivoY, 0);
    const dx = destino.x - origen.x;
    const dy = destino.baseY - origen.y;
    const distancia = Math.hypot(dx, dy);
    const dirX = dx / Math.max(1, distancia);
    const dirY = dy / Math.max(1, distancia);
    const potenciaSuave = vista.potencia * vista.potencia * (3 - 2 * vista.potencia);
    const largo = Math.min(distancia, (22 + 72 * potenciaSuave) * esc);
    const punta = Math.min(10 * esc, largo * 0.34);
    const puntaX = origen.x + dirX * largo;
    const puntaY = origen.y + dirY * largo;
    const basePuntaX = puntaX - dirX * punta;
    const basePuntaY = puntaY - dirY * punta;
    const anchoPunta = punta * 0.55;

    // Flecha fina desde el centro de la raqueta, alineada con el objetivo real.
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,87,76,0.28)';
    ctx.lineWidth = Math.max(3, 4 * esc);
    ctx.beginPath();
    ctx.moveTo(origen.x, origen.y);
    ctx.lineTo(basePuntaX, basePuntaY);
    ctx.stroke();
    ctx.strokeStyle = '#ff5147';
    ctx.lineWidth = Math.max(1.6, 2.5 * esc);
    ctx.beginPath();
    ctx.moveTo(origen.x, origen.y);
    ctx.lineTo(basePuntaX, basePuntaY);
    ctx.stroke();
    ctx.fillStyle = '#ff5147';
    ctx.beginPath();
    ctx.moveTo(puntaX, puntaY);
    ctx.lineTo(basePuntaX - dirY * anchoPunta, basePuntaY + dirX * anchoPunta);
    ctx.lineTo(basePuntaX + dirY * anchoPunta, basePuntaY - dirX * anchoPunta);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Medidor vertical: verde oscuro vacío y relleno rojo ascendente del 0 al 100%.
    const barraW = 10 * esc;
    const barraH = Math.min(112 * esc, H * 0.28);
    const barraX = W - 18 * esc - barraW;
    const barraY = (H - barraH) / 2;
    ctx.fillStyle = 'rgba(3,12,16,0.78)';
    ctx.fillRect(barraX - 3 * esc, barraY - 3 * esc, barraW + 6 * esc, barraH + 6 * esc);
    ctx.fillStyle = '#103c26';
    ctx.fillRect(barraX, barraY, barraW, barraH);
    const relleno = barraH * limitar(vista.potencia, 0, 1);
    if (relleno > 0) {
      ctx.fillStyle = '#f0443e';
      ctx.fillRect(barraX, barraY + barraH - relleno, barraW, relleno);
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1, esc);
    ctx.strokeRect(barraX, barraY, barraW, barraH);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${7 * esc}px Rajdhani, Segoe UI, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`${Math.round(vista.potencia * 100)}%`, barraX + barraW / 2, barraY - 5 * esc);
  }

  private dibujarFaseImpacto(
    ctx: CanvasRenderingContext2D,
    match: TennisMatch,
    vista: VistaFasesRetro,
    W: number,
    H: number,
    esc: number,
  ): void {
    const geom = this.obtenerBolaFase(match, vista);
    const bx = geom.x * W;
    const by = geom.y * H;
    const br = geom.r * W;
    const tipo = match.ball.shotType;
    const giro =
      vista.tipo === 'saque'
        ? 7.5
        : tipo === 'topspin'
          ? 16
          : tipo === 'slice'
            ? -4.5
            : tipo === 'drop'
              ? -3.2
              : tipo === 'lob'
                ? 3.8
                : 5;
    this.dibujarBolaGrandeFase(
      ctx,
      bx,
      by,
      br,
      esc,
      vista.progreso * giro,
      tipo,
      vista.clutch,
    );

    // El punto verde coincide con la coordenada exacta del primer toque sobre la bola.
    if (vista.puntoImpacto) {
      this.dibujarPuntoToqueFase(ctx, { ...vista.puntoImpacto, vida: 0.28 }, W, H);
    }
  }

  private dibujarPuntoToqueFase(
    ctx: CanvasRenderingContext2D,
    punto: { x: number; y: number; vida: number },
    W: number,
    H: number,
  ): void {
    const alfa = limitar(punto.vida / 0.28, 0, 1);
    const px = punto.x * W;
    const py = punto.y * H;
    const radio = Math.max(2.2, Math.min(W, H) / 150);
    ctx.save();
    ctx.globalAlpha = alfa;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(px, py, radio + 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(px, py, radio, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  private dibujarBolaGrandeFase(
    ctx: CanvasRenderingContext2D,
    bx: number,
    by: number,
    br: number,
    esc: number,
    angulo: number,
    tipo: ShotType,
    clutch: boolean,
  ): void {
    ctx.save();
    // Estela corta y tenue, más perceptible en golpes con rotación.
    if (tipo === 'topspin' || tipo === 'slice' || tipo === 'lob') {
      ctx.strokeStyle = conAlfa(
        tipo === 'topspin' ? '#d9ed3c' : '#f8fafc',
        tipo === 'topspin' ? 0.28 : 0.18,
      );
      ctx.lineWidth = Math.max(1, br * 0.1);
      ctx.beginPath();
      ctx.moveTo(bx - br * 1.15, by - br * 0.2);
      ctx.quadraticCurveTo(bx - br * 0.55, by + br * 0.08, bx - br * 0.1, by);
      ctx.stroke();
    }
    // Sombra pequeña, sin rectángulos ni manchas detrás de la bola.
    ctx.fillStyle = 'rgba(2,8,20,0.2)';
    ctx.beginPath();
    ctx.ellipse(bx + br * 0.16, by + br * 0.3, br * 0.82, br * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    // Borde y cuerpo de la bola.
    ctx.fillStyle = '#0b1020';
    ctx.beginPath();
    ctx.arc(bx, by, br + Math.max(1, esc), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d9ed3c';
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,220,0.5)';
    ctx.beginPath();
    ctx.arc(bx - br * 0.34, by - br * 0.36, br * 0.26, 0, Math.PI * 2);
    ctx.fill();
    // Las dos costuras curvas, separadas y propias de una pelota de tenis.
    const giroVertical = tipo === 'topspin' ? 0.28 + Math.abs(Math.sin(angulo)) * 0.72 : 1;
    ctx.translate(bx, by);
    ctx.rotate(angulo);
    ctx.scale(giroVertical, 1);
    ctx.strokeStyle = 'rgba(255,255,245,0.92)';
    ctx.lineWidth = Math.max(1, br * 0.045);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-br * 0.14, -br * 0.9);
    ctx.bezierCurveTo(-br * 0.82, -br * 0.55, -br * 0.82, br * 0.55, -br * 0.14, br * 0.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(br * 0.14, -br * 0.9);
    ctx.bezierCurveTo(br * 0.82, -br * 0.55, br * 0.82, br * 0.55, br * 0.14, br * 0.9);
    ctx.stroke();
    ctx.restore();

    if (clutch) {
      ctx.globalAlpha = 0.28;
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(bx, by, br + 2 * esc, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private dibujarHud(
    ctx: CanvasRenderingContext2D,
    match: TennisMatch,
    arcade: VistaArcade | null,
  ): void {
    const W = this.ancho;
    const H = this.alto;
    const u = Math.min(W, H) / 360;
    ctx.save();
    ctx.textBaseline = 'middle';

    this.dibujarMarcador(ctx, match, u, W);
    this.dibujarEnergia(ctx, match, u, W, H);
    this.dibujarPresion(ctx, match, u);
    if (arcade) {
      this.dibujarBannerTecnica(ctx, arcade, W, H);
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
    const ancho = Math.max(0, W - 16 * u);
    const alto = 52 * u;
    const x = 8 * u;
    const y = 8 * u;
    ctx.save();
    ctx.fillStyle = 'rgba(5,16,24,0.97)';
    ctx.fillRect(x, y, ancho, alto);
    ctx.fillStyle = '#246b44';
    ctx.fillRect(x, y, ancho, 2 * u);
    ctx.strokeStyle = '#d7e3ed';
    ctx.lineWidth = Math.max(1, u);
    ctx.strokeRect(x, y, ancho, alto);

    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${8 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.textAlign = 'left';
    const torneo = (
      match.config.tournamentName ??
      (match.config.context === 'demo'
        ? 'EXHIBICIÓN'
        : match.config.context === 'historia'
          ? 'HISTORIA'
          : 'RONDA 1')
    )
      .toUpperCase()
      .slice(0, 23);
    ctx.fillText(
      `${torneo} · ${SURFACES[match.config.surface].shortName.toUpperCase()}`,
      x + 7 * u,
      y + 8 * u,
      ancho - 76 * u,
    );
    if (score.isTiebreak) {
      ctx.fillStyle = '#a3e635';
      ctx.textAlign = 'right';
      ctx.fillText('DESEMPATE', x + ancho - 6 * u, y + 8 * u);
    }

    const filas: Array<{ team: 0 | 1; nombre: string; sets: number; games: number; pts: string; color: string }> = [
      { team: 0, nombre: nombreEquipo(0), sets: score.sets[0], games: score.games[0], pts: p0, color: '#a3e635' },
      { team: 1, nombre: nombreEquipo(1), sets: score.sets[1], games: score.games[1], pts: p1, color: '#38bdf8' },
    ];
    ctx.fillStyle = '#aebfca';
    ctx.font = `700 ${6.5 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('SETS', x + ancho - 89 * u, y + 17 * u);
    ctx.fillText('JUEGOS', x + ancho - 56 * u, y + 17 * u);
    ctx.fillText('PUNTOS', x + ancho - 21 * u, y + 17 * u);
    filas.forEach((f, idx) => {
      const fy = y + (28 + idx * 13) * u;
      const sirve = score.serverTeam === f.team && !score.matchOver;
      if (sirve) {
        ctx.fillStyle = 'rgba(255,255,255,0.1)';
        ctx.fillRect(x + 2 * u, fy - 5 * u, ancho - 4 * u, 11 * u);
      }
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.arc(x + 7 * u, fy, 2.5 * u, 0, Math.PI * 2);
      ctx.fill();
      if (sirve) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x + 11 * u, fy - u, 2 * u, 2 * u);
      }
      ctx.fillStyle = '#f1f5f9';
      ctx.font = `700 ${10 * u}px Rajdhani, Segoe UI, sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText(f.nombre, x + 16 * u, fy + 1, Math.max(34 * u, ancho - 116 * u));
      ctx.textAlign = 'center';
      ctx.fillStyle = '#cbd5e1';
      ctx.font = `700 ${11 * u}px Rajdhani, Segoe UI, sans-serif`;
      ctx.fillText(String(f.sets), x + ancho - 89 * u, fy + 1);
      ctx.fillText(String(f.games), x + ancho - 56 * u, fy + 1);
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${12 * u}px Rajdhani, Segoe UI, sans-serif`;
      ctx.fillText(f.pts, x + ancho - 21 * u, fy + 1);
    });
    ctx.restore();
  }

  private dibujarEnergia(ctx: CanvasRenderingContext2D, match: TennisMatch, u: number, W: number, H: number): void {
    const humano = match.getHumanActor() ?? match.actors[0];
    if (!humano) return;
    const ancho = Math.min(W * 0.72, 420 * u);
    const alto = 12 * u;
    const x = Math.round((W - ancho) / 2);
    const y = H - 19 * u;
    const fraccion = limitar(humano.stamina / 100, 0, 1);
    ctx.save();
    ctx.fillStyle = 'rgba(5,15,20,0.9)';
    ctx.fillRect(x - 3 * u, y - 3 * u, ancho + 6 * u, alto + 6 * u);
    ctx.fillStyle = '#122a1b';
    ctx.fillRect(x, y, ancho, alto);
    ctx.fillStyle = '#37dd43';
    ctx.fillRect(x + u, y + u, Math.max(0, (ancho - 2 * u) * fraccion), alto - 2 * u);
    const segmentos = 12;
    for (let i = 1; i < segmentos; i += 1) {
      const sx = x + (ancho * i) / segmentos;
      ctx.fillStyle = 'rgba(5,20,15,0.72)';
      ctx.fillRect(Math.round(sx), y + u, Math.max(1, u), alto - 2 * u);
    }
    ctx.strokeStyle = '#d7e3ed';
    ctx.lineWidth = Math.max(1, u);
    ctx.strokeRect(x - u, y - u, ancho + 2 * u, alto + 2 * u);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${9 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ENERGÍA', W / 2, y + alto / 2);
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
    W: number,
    H: number,
  ): void {
    const b = arcade.banner;
    if (!b) return;
    const t = b.edad / b.duracion;
    const alfa = t < 0.12 ? t / 0.12 : t > 0.8 ? Math.max(0, (1 - t) / 0.2) : 1;
    const escala = Math.min(W, H) / 360;
    const y = Math.min(H * 0.22, 74 * escala);
    ctx.save();
    ctx.globalAlpha = alfa;
    ctx.translate(W / 2, y);
    ctx.scale(escala, escala);
    const ancho = Math.min(W * 0.58 / escala, 320);
    const alto = 19;
    ctx.fillStyle = 'rgba(5,15,20,0.82)';
    ctx.fillRect(-ancho / 2, -alto / 2, ancho, alto);
    ctx.fillStyle = b.color;
    ctx.fillRect(-ancho / 2, -alto / 2, 3, alto);
    ctx.fillRect(ancho / 2 - 3, -alto / 2, 3, alto);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 10px Rajdhani, Segoe UI, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${b.etiqueta} · ${b.nombre.toUpperCase()}`, 0, 0, ancho - 18);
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
    const tono = TONOS_AVISO[a.tono];
    const y = H - 48 * u;
    ctx.save();
    ctx.globalAlpha = alfa;
    const ancho = Math.min(W * 0.82, 420 * u);
    const alto = 18 * u;
    const texto = `${a.titulo} · ${a.sub}`.trim();
    ctx.fillStyle = tono.fondo;
    ctx.fillRect((W - ancho) / 2, y, ancho, alto);
    ctx.strokeStyle = tono.borde;
    ctx.lineWidth = Math.max(1, u);
    ctx.strokeRect((W - ancho) / 2, y, ancho, alto);
    ctx.fillStyle = tono.borde;
    ctx.fillRect((W - ancho) / 2, y, 3 * u, alto);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${9 * u}px Rajdhani, Segoe UI, sans-serif`;
    ctx.fillStyle = tono.texto;
    ctx.fillText(texto, W / 2, y + alto / 2, ancho - 12 * u);
    ctx.restore();
  }
}

export function esEtiquetaTecnica(id: TecnicaId): string {
  return TECNICAS[id].nombre;
}
