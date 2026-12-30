import * as THREE from 'three';
import { COURT, SURFACES } from '../core/constants';
import type { SurfaceId } from '../types/game';

export interface ScoreboardTextureData {
  title: string;
  p0Name: string;
  p1Name: string;
  p0Games: number;
  p1Games: number;
  p0Pts: string;
  p1Pts: string;
  serverTeam: 0 | 1;
  lastSpeedKmh: number;
}

/** Textura procedural con filtrado suave y anisotropía para el ángulo de retransmisión. */
function crearTexturaProcedural(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Generador pseudoaleatorio determinista para que la textura sea siempre igual. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function createCourtTexture(surface: SurfaceId): THREE.CanvasTexture {
  const surf = SURFACES[surface];
  const width = 1024;
  const height = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;

  const totalX = (COURT.DOUBLES_HALF_X + COURT.RUNOFF_X) * 2;
  const totalY = (COURT.HALF_Y + COURT.RUNOFF_Y) * 2;

  const toPxX = (x: number): number => ((x + totalX / 2) / totalX) * width;
  const toPxY = (y: number): number => ((y + totalY / 2) / totalY) * height;

  // Pavimento exterior con variación de luz y grano fino, sin damero pixelado.
  const colorExterior = ctx.createLinearGradient(0, 0, width, height);
  colorExterior.addColorStop(0, surf.outerColor);
  colorExterior.addColorStop(0.52, surface === 'tierra' ? '#783b29' : surface === 'hierba' ? '#17462d' : '#173b61');
  colorExterior.addColorStop(1, surf.outerColor);
  ctx.fillStyle = colorExterior;
  ctx.fillRect(0, 0, width, height);
  const granoExterior = seededRandom(2026);
  for (let i = 0; i < 12000; i += 1) {
    const claro = granoExterior() > 0.52;
    ctx.fillStyle = claro ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
    const tamano = 1 + granoExterior() * 2;
    ctx.fillRect(granoExterior() * width, granoExterior() * height, tamano, tamano);
  }

  // Rectángulo de dobles y zona interior con tonos de torneo.
  const x0 = toPxX(-COURT.DOUBLES_HALF_X);
  const x1 = toPxX(COURT.DOUBLES_HALF_X);
  const y0 = toPxY(-COURT.HALF_Y);
  const y1 = toPxY(COURT.HALF_Y);
  const colorPista = ctx.createLinearGradient(x0, y0, x1, y1);
  colorPista.addColorStop(0, surface === 'tierra' ? '#bd6240' : surface === 'hierba' ? '#2b7440' : '#2469b3');
  colorPista.addColorStop(0.5, surf.courtColor);
  colorPista.addColorStop(1, surface === 'tierra' ? '#a84e32' : surface === 'hierba' ? '#235f38' : '#1d5b9e');
  ctx.fillStyle = colorPista;
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);

  // Surface-specific detail
  if (surface === 'hierba') {
    const stripes = 16;
    const sh = (y1 - y0) / stripes;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(210,255,190,0.065)' : 'rgba(0,30,8,0.075)';
      const sy = y0 + i * sh;
      ctx.fillRect(x0, sy, x1 - x0, Math.min(sh, y1 - sy));
    }
    const rand = seededRandom(11);
    for (let i = 0; i < 9000; i += 1) {
      const gx = x0 + Math.floor(rand() * (x1 - x0));
      const gy = y0 + Math.floor(rand() * (y1 - y0));
      ctx.fillStyle = i % 2 === 0 ? 'rgba(206,242,160,0.12)' : 'rgba(10,48,20,0.12)';
      ctx.fillRect(gx, gy, 1 + rand() * 2, 1 + rand() * 3);
    }
    // Desgaste suave en fondos y zona de saque.
    const xInterior = toPxX(-COURT.SINGLES_HALF_X);
    const anchoInterior = toPxX(COURT.SINGLES_HALF_X) - xInterior;
    ctx.fillStyle = 'rgba(170,145,86,0.13)';
    ctx.fillRect(x0, y0, x1 - x0, 28);
    ctx.fillRect(x0, y1 - 28, x1 - x0, 28);
    ctx.fillStyle = 'rgba(240,255,220,0.055)';
    ctx.fillRect(xInterior, toPxY(-COURT.SERVICE_Y), anchoInterior, toPxY(COURT.SERVICE_Y) - toPxY(-COURT.SERVICE_Y));
  } else if (surface === 'tierra') {
    const grad = ctx.createLinearGradient(0, y0, 0, y1);
    grad.addColorStop(0, 'rgba(255,190,132,0.11)');
    grad.addColorStop(0.5, 'rgba(110,43,23,0.035)');
    grad.addColorStop(1, 'rgba(255,190,132,0.11)');
    ctx.fillStyle = grad;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    const rand = seededRandom(37);
    for (let i = 0; i < 18000; i += 1) {
      const gx = x0 + Math.floor(rand() * (x1 - x0));
      const gy = y0 + Math.floor(rand() * (y1 - y0));
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,210,157,0.16)' : 'rgba(76,32,20,0.13)';
      ctx.fillRect(gx, gy, 1 + rand() * 2, 1 + rand() * 3);
    }
    // Marcas de rastrillo muy finas y desgaste natural, sin círculos decorativos.
    ctx.strokeStyle = 'rgba(255,218,180,0.10)';
    ctx.lineWidth = 1;
    for (let y = y0 + 34; y < y1; y += 86) {
      ctx.beginPath();
      ctx.moveTo(x0 + 8, y);
      ctx.lineTo(x1 - 8, y + Math.sin(y * 0.02) * 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,220,180,0.10)';
    ctx.fillRect(x0, y0, x1 - x0, 14);
    ctx.fillRect(x0, y1 - 14, x1 - x0, 14);
  } else {
    // Acrílico duro: zona de individuales ligeramente más clara y desgaste mate.
    const ix0 = toPxX(-COURT.SINGLES_HALF_X);
    const ix1 = toPxX(COURT.SINGLES_HALF_X);
    ctx.fillStyle = 'rgba(126,190,245,0.095)';
    ctx.fillRect(ix0, y0, ix1 - ix0, y1 - y0);
    const granoPista = seededRandom(93);
    for (let i = 0; i < 11000; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(210,238,255,0.065)' : 'rgba(2,27,64,0.075)';
      ctx.fillRect(
        x0 + granoPista() * (x1 - x0),
        y0 + granoPista() * (y1 - y0),
        1 + granoPista() * 2,
        1 + granoPista() * 2,
      );
    }
  }

  // Líneas reglamentarias de alto contraste con halo de contacto muy discreto.
  const line = (ax: number, ay: number, bx: number, by: number, thickness: number): void => {
    const pax = toPxX(ax);
    const pay = toPxY(ay);
    const pbx = toPxX(bx);
    const pby = toPxY(by);
    const paint = (extra: number, color: string): void => {
      ctx.fillStyle = color;
      if (pay === pby) {
        const sx = Math.min(pax, pbx);
        ctx.fillRect(sx - extra, pay - Math.floor(thickness / 2) - extra, Math.abs(pbx - pax) + 1 + extra * 2, thickness + extra * 2);
      } else {
        const sy = Math.min(pay, pby);
        ctx.fillRect(pax - Math.floor(thickness / 2) - extra, sy - extra, thickness + extra * 2, Math.abs(pby - pay) + 1 + extra * 2);
      }
    };
    paint(1, 'rgba(0,0,0,0.32)');
    paint(0, surf.lineColor);
  };

  // Baselines
  line(-COURT.DOUBLES_HALF_X, -COURT.HALF_Y, COURT.DOUBLES_HALF_X, -COURT.HALF_Y, 7);
  line(-COURT.DOUBLES_HALF_X, COURT.HALF_Y, COURT.DOUBLES_HALF_X, COURT.HALF_Y, 7);

  // Doubles sidelines
  line(-COURT.DOUBLES_HALF_X, -COURT.HALF_Y, -COURT.DOUBLES_HALF_X, COURT.HALF_Y, 5);
  line(COURT.DOUBLES_HALF_X, -COURT.HALF_Y, COURT.DOUBLES_HALF_X, COURT.HALF_Y, 5);

  // Singles sidelines
  line(-COURT.SINGLES_HALF_X, -COURT.HALF_Y, -COURT.SINGLES_HALF_X, COURT.HALF_Y, 5);
  line(COURT.SINGLES_HALF_X, -COURT.HALF_Y, COURT.SINGLES_HALF_X, COURT.HALF_Y, 5);

  // Service lines
  line(-COURT.SINGLES_HALF_X, -COURT.SERVICE_Y, COURT.SINGLES_HALF_X, -COURT.SERVICE_Y, 5);
  line(-COURT.SINGLES_HALF_X, COURT.SERVICE_Y, COURT.SINGLES_HALF_X, COURT.SERVICE_Y, 5);

  // Center service line
  line(0, -COURT.SERVICE_Y, 0, COURT.SERVICE_Y, 5);

  // Center marks on baselines
  line(0, -COURT.HALF_Y, 0, -COURT.HALF_Y + 0.42, 5);
  line(0, COURT.HALF_Y, 0, COURT.HALF_Y - 0.42, 5);

  return crearTexturaProcedural(canvas);
}

export function createNetTexture(): THREE.CanvasTexture {
  const width = 256;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, width, height);

  // Malla de nylon fina con nudos densos y cinta superior de doble costura.
  ctx.fillStyle = 'rgba(239, 244, 242, 0.88)';
  for (let x = 2; x < width; x += 6) {
    ctx.fillRect(x, 9, 1, height - 9);
  }
  for (let y = 12; y < height; y += 6) {
    ctx.fillRect(0, y, width, 1);
  }

  ctx.fillStyle = '#f7f8f4';
  ctx.fillRect(0, 0, width, 8);
  ctx.fillStyle = '#aab4b1';
  ctx.fillRect(0, 8, width, 2);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.44)';
  ctx.fillRect(0, 10, width, 2);

  const tex = crearTexturaProcedural(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

export function createBallTexture(): THREE.CanvasTexture {
  const width = 256;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const felt = ctx.createRadialGradient(width * 0.34, height * 0.25, 4, width * 0.5, height * 0.5, width * 0.72);
  felt.addColorStop(0, '#e8f58b');
  felt.addColorStop(0.48, '#c6d94d');
  felt.addColorStop(1, '#82952c');
  ctx.fillStyle = felt;
  ctx.fillRect(0, 0, width, height);
  const pelusa = seededRandom(58);
  for (let i = 0; i < 3200; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(247,255,190,0.12)' : 'rgba(45,63,12,0.1)';
    ctx.fillRect(pelusa() * width, pelusa() * height, 1, 1);
  }

  // Costuras curvas dobles, reconocibles sin convertir la pelota en un píxel luminoso.
  ctx.strokeStyle = 'rgba(255,255,239,0.92)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(width * 0.06, height * 0.2);
  ctx.bezierCurveTo(width * 0.42, height * 0.68, width * 0.58, height * 0.68, width * 0.94, height * 0.2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(width * 0.06, height * 0.8);
  ctx.bezierCurveTo(width * 0.42, height * 0.32, width * 0.58, height * 0.32, width * 0.94, height * 0.8);
  ctx.stroke();

  return crearTexturaProcedural(canvas);
}

export function crearTexturaSombraPelota(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const sombra = ctx.createRadialGradient(64, 64, 5, 64, 64, 62);
  sombra.addColorStop(0, 'rgba(5,12,14,0.68)');
  sombra.addColorStop(0.38, 'rgba(5,12,14,0.42)');
  sombra.addColorStop(0.72, 'rgba(5,12,14,0.14)');
  sombra.addColorStop(1, 'rgba(5,12,14,0)');
  ctx.fillStyle = sombra;
  ctx.fillRect(0, 0, 128, 128);
  return crearTexturaProcedural(canvas);
}

export function createLedBoardTexture(label: string, accentHex = '#d6fe00'): THREE.CanvasTexture {
  const width = 512;
  const height = 64;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#101b1c';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, width, 3);
  ctx.fillRect(0, height - 3, width, 3);

  ctx.font = '700 18px "Arial", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e9efea';
  ctx.fillText(label.slice(0, 30), 256, 32);

  const tex = crearTexturaProcedural(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

export class LiveScoreboardTexture {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly texture: THREE.CanvasTexture;
  private lastSignature = '';

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 256;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = crearTexturaProcedural(this.canvas);
  }

  update(data: ScoreboardTextureData): void {
    const sig = `${data.title}|${data.p0Name}|${data.p1Name}|${data.p0Games}|${data.p1Games}|${data.p0Pts}|${data.p1Pts}|${data.serverTeam}|${data.lastSpeedKmh}`;
    if (sig === this.lastSignature) return;
    this.lastSignature = sig;

    const c = this.ctx;
    c.imageSmoothingEnabled = true;
    c.fillStyle = '#10191c';
    c.fillRect(0, 0, 512, 256);

    // Marco fino y oscuro con acento de color de torneo.
    const border = '#3a514a';
    c.fillStyle = border;
    c.fillRect(4, 4, 504, 2);
    c.fillRect(4, 250, 504, 2);
    c.fillRect(4, 4, 2, 248);
    c.fillRect(506, 4, 2, 248);

    c.fillStyle = '#243b32';
    c.fillRect(8, 8, 496, 40);
    c.fillStyle = '#e8eee8';
    c.font = '700 20px "Arial", sans-serif';
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillText(data.title.slice(0, 26), 18, 29);

    const drawRow = (
      y: number,
      name: string,
      games: number,
      pts: string,
      serving: boolean,
      highlight: boolean,
    ): void => {
      c.fillStyle = '#1b292b';
      c.fillRect(14, y, 484, 74);
      c.fillStyle = '#172326';
      c.fillRect(17, y + 3, 478, 68);

      if (serving) {
        c.fillStyle = '#d6fe00';
        c.beginPath();
        c.arc(35, y + 36, 6, 0, Math.PI * 2);
        c.fill();
      }

      c.fillStyle = '#f8fafc';
      c.font = '700 23px "Arial", sans-serif';
      c.textAlign = 'left';
      c.fillText(name.slice(0, 14), 56, y + 39);

      c.fillStyle = '#aebbb7';
      c.font = '700 28px "Arial", sans-serif';
      c.textAlign = 'center';
      c.fillText(String(games), 360, y + 39);

      c.fillStyle = highlight ? '#d6fe00' : '#263638';
      c.fillRect(404, y + 10, 80, 54);
      c.fillStyle = highlight ? '#10191c' : '#f0f3ef';
      c.font = '700 28px "Arial", sans-serif';
      c.fillText(pts, 444, y + 39);
    };

    drawRow(56, data.p0Name, data.p0Games, data.p0Pts, data.serverTeam === 0, true);
    drawRow(140, data.p1Name, data.p1Games, data.p1Pts, data.serverTeam === 1, false);

    c.fillStyle = '#a9bbb5';
    c.font = '600 14px "Arial", sans-serif';
    c.textAlign = 'right';
    c.fillText(data.lastSpeedKmh > 0 ? `SERVE ${data.lastSpeedKmh} KM/H` : 'LIVE STADIUM', 496, 232);

    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}
