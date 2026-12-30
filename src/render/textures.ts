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

/** Textura pixel-art: filtro Nearest y sin mipmaps para un acabado retro nítido. */
function createPixelTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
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
  const width = 256;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const totalX = (COURT.DOUBLES_HALF_X + COURT.RUNOFF_X) * 2;
  const totalY = (COURT.HALF_Y + COURT.RUNOFF_Y) * 2;

  const toPxX = (x: number): number => Math.round(((x + totalX / 2) / totalX) * width);
  const toPxY = (y: number): number => Math.round(((y + totalY / 2) / totalY) * height);

  // Outer runoff in pixel blocks
  ctx.fillStyle = surf.outerColor;
  ctx.fillRect(0, 0, width, height);
  for (let gy = 0; gy < height; gy += 8) {
    for (let gx = 0; gx < width; gx += 8) {
      if (((gx / 8) + (gy / 8)) % 2 === 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.03)';
        ctx.fillRect(gx, gy, 8, 8);
      }
    }
  }

  // Playable doubles rectangle
  const x0 = toPxX(-COURT.DOUBLES_HALF_X);
  const x1 = toPxX(COURT.DOUBLES_HALF_X);
  const y0 = toPxY(-COURT.HALF_Y);
  const y1 = toPxY(COURT.HALF_Y);
  ctx.fillStyle = surf.courtColor;
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);

  // Surface-specific pixel detail
  if (surface === 'hierba') {
    const stripes = 16;
    const sh = Math.max(1, Math.round((y1 - y0) / stripes));
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
      const sy = y0 + i * sh;
      ctx.fillRect(x0, sy, x1 - x0, Math.min(sh, y1 - sy));
    }
    const rand = seededRandom(11);
    for (let i = 0; i < 380; i += 1) {
      const gx = x0 + Math.floor(rand() * (x1 - x0));
      const gy = y0 + Math.floor(rand() * (y1 - y0));
      ctx.fillStyle = i % 2 === 0 ? 'rgba(210,255,140,0.22)' : 'rgba(20,70,20,0.22)';
      ctx.fillRect(gx, gy, 2, 2);
    }
  } else if (surface === 'tierra') {
    const rand = seededRandom(37);
    for (let i = 0; i < 1500; i += 1) {
      const gx = x0 + Math.floor(rand() * (x1 - x0));
      const gy = y0 + Math.floor(rand() * (y1 - y0));
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,196,128,0.26)' : 'rgba(70,24,8,0.24)';
      ctx.fillRect(gx, gy, 2, 2);
    }
    // Líneas de cal más claras junto a fondos
    ctx.fillStyle = 'rgba(255,220,180,0.14)';
    ctx.fillRect(x0, y0, x1 - x0, 4);
    ctx.fillRect(x0, y1 - 4, x1 - x0, 4);
  } else {
    // Hardcourt: damero de bloques y bandas de tono
    for (let gy = y0; gy < y1; gy += 8) {
      for (let gx = x0; gx < x1; gx += 8) {
        const col = Math.floor((gx - x0) / 8);
        const row = Math.floor((gy - y0) / 8);
        ctx.fillStyle =
          (col + row) % 2 === 0 ? 'rgba(255,255,255,0.055)' : 'rgba(10,25,60,0.09)';
        ctx.fillRect(gx, gy, Math.min(8, x1 - gx), Math.min(8, y1 - gy));
      }
    }
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fillRect(x0, y0 + Math.round((y1 - y0) / 2) - 6, x1 - x0, 12);
  }

  // ITF lines as crisp pixel rectangles (same coordinates as COURT constants)
  ctx.fillStyle = surf.lineColor;
  const line = (ax: number, ay: number, bx: number, by: number, thickness: number): void => {
    const pax = toPxX(ax);
    const pay = toPxY(ay);
    const pbx = toPxX(bx);
    const pby = toPxY(by);
    if (pay === pby) {
      const sx = Math.min(pax, pbx);
      ctx.fillRect(sx, pay - Math.floor(thickness / 2), Math.abs(pbx - pax) + 1, thickness);
    } else {
      const sy = Math.min(pay, pby);
      ctx.fillRect(pax - Math.floor(thickness / 2), sy, thickness, Math.abs(pby - pay) + 1);
    }
  };

  // Baselines
  line(-COURT.DOUBLES_HALF_X, -COURT.HALF_Y, COURT.DOUBLES_HALF_X, -COURT.HALF_Y, 3);
  line(-COURT.DOUBLES_HALF_X, COURT.HALF_Y, COURT.DOUBLES_HALF_X, COURT.HALF_Y, 3);

  // Doubles sidelines
  line(-COURT.DOUBLES_HALF_X, -COURT.HALF_Y, -COURT.DOUBLES_HALF_X, COURT.HALF_Y, 2);
  line(COURT.DOUBLES_HALF_X, -COURT.HALF_Y, COURT.DOUBLES_HALF_X, COURT.HALF_Y, 2);

  // Singles sidelines
  line(-COURT.SINGLES_HALF_X, -COURT.HALF_Y, -COURT.SINGLES_HALF_X, COURT.HALF_Y, 2);
  line(COURT.SINGLES_HALF_X, -COURT.HALF_Y, COURT.SINGLES_HALF_X, COURT.HALF_Y, 2);

  // Service lines
  line(-COURT.SINGLES_HALF_X, -COURT.SERVICE_Y, COURT.SINGLES_HALF_X, -COURT.SERVICE_Y, 2);
  line(-COURT.SINGLES_HALF_X, COURT.SERVICE_Y, COURT.SINGLES_HALF_X, COURT.SERVICE_Y, 2);

  // Center service line
  line(0, -COURT.SERVICE_Y, 0, COURT.SERVICE_Y, 2);

  // Center marks on baselines
  line(0, -COURT.HALF_Y, 0, -COURT.HALF_Y + 0.35, 2);
  line(0, COURT.HALF_Y, 0, COURT.HALF_Y - 0.35, 2);

  return createPixelTexture(canvas);
}

export function createNetTexture(): THREE.CanvasTexture {
  const width = 64;
  const height = 32;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, width, height);

  // Pixel mesh grid (1px blocks) with transparent holes
  ctx.fillStyle = 'rgba(235, 240, 248, 0.92)';
  for (let x = 2; x < width; x += 4) {
    ctx.fillRect(x, 5, 1, height - 5);
  }
  for (let y = 8; y < height; y += 4) {
    ctx.fillRect(0, y, width, 1);
  }

  // White top tape
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, width, 4);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.fillRect(0, 4, width, 1);

  const tex = createPixelTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

export function createBallTexture(): THREE.CanvasTexture {
  const width = 64;
  const height = 32;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Base lima muy vivo con damero pixelado
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      const even = ((x / 2) + (y / 2)) % 2 === 0;
      ctx.fillStyle = even ? '#e2ff2e' : '#cdf400';
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // White pixel seam (bloques de 3px) para que la pelota siga siendo inconfundible
  ctx.fillStyle = '#ffffff';
  for (let x = 0; x < width; x += 1) {
    const seamY = 16 - Math.round(Math.sin((x / width) * Math.PI * 2) * 7);
    ctx.fillRect(x, seamY - 1, 1, 3);
  }

  return createPixelTexture(canvas);
}

export function createLedBoardTexture(label: string, accentHex = '#d6fe00'): THREE.CanvasTexture {
  const width = 512;
  const height = 64;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, 0, width, height);

  // Subtle LED pixel grid
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let x = 4; x < width; x += 8) {
    for (let y = 4; y < height; y += 8) {
      ctx.fillRect(x, y, 1, 1);
    }
  }

  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, width, 3);
  ctx.fillRect(0, height - 3, width, 3);

  ctx.font = '800 30px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(label, 256, 34);
  ctx.fillStyle = accentHex;
  ctx.fillText('ATP PRO 3D', 768, 34);

  const tex = createPixelTexture(canvas);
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
    this.texture = createPixelTexture(this.canvas);
  }

  update(data: ScoreboardTextureData): void {
    const sig = `${data.title}|${data.p0Name}|${data.p1Name}|${data.p0Games}|${data.p1Games}|${data.p0Pts}|${data.p1Pts}|${data.serverTeam}|${data.lastSpeedKmh}`;
    if (sig === this.lastSignature) return;
    this.lastSignature = sig;

    const c = this.ctx;
    c.imageSmoothingEnabled = false;
    c.fillStyle = '#05080f';
    c.fillRect(0, 0, 512, 256);

    // Hard pixel frame
    const border = '#d6fe00';
    c.fillStyle = border;
    c.fillRect(4, 4, 504, 4);
    c.fillRect(4, 248, 504, 4);
    c.fillRect(4, 4, 4, 248);
    c.fillRect(504, 4, 4, 248);

    c.fillStyle = '#d6fe00';
    c.fillRect(8, 8, 496, 40);
    c.fillStyle = '#05070c';
    c.font = '800 22px "Courier New", monospace';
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
      c.fillStyle = '#24356b';
      c.fillRect(14, y, 484, 74);
      c.fillStyle = '#0d1730';
      c.fillRect(17, y + 3, 478, 68);

      if (serving) {
        c.fillStyle = '#d6fe00';
        c.fillRect(28, y + 29, 14, 14);
      }

      c.fillStyle = '#f8fafc';
      c.font = '800 26px "Courier New", monospace';
      c.textAlign = 'left';
      c.fillText(name.slice(0, 14), 56, y + 39);

      c.fillStyle = '#a9b6e0';
      c.font = '800 32px "Courier New", monospace';
      c.textAlign = 'center';
      c.fillText(String(games), 360, y + 39);

      c.fillStyle = highlight ? '#d6fe00' : '#24356b';
      c.fillRect(404, y + 10, 80, 54);
      c.fillStyle = highlight ? '#05070c' : '#f8fafc';
      c.font = '800 32px "Courier New", monospace';
      c.fillText(pts, 444, y + 39);
    };

    drawRow(56, data.p0Name, data.p0Games, data.p0Pts, data.serverTeam === 0, true);
    drawRow(140, data.p1Name, data.p1Games, data.p1Pts, data.serverTeam === 1, false);

    c.fillStyle = '#38bdf8';
    c.font = '700 16px "Courier New", monospace';
    c.textAlign = 'right';
    c.fillText(data.lastSpeedKmh > 0 ? `SERVE ${data.lastSpeedKmh} KM/H` : 'LIVE STADIUM', 496, 232);

    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}
