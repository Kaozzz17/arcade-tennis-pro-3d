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
  const width = 512;
  const height = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const totalX = (COURT.DOUBLES_HALF_X + COURT.RUNOFF_X) * 2;
  const totalY = (COURT.HALF_Y + COURT.RUNOFF_Y) * 2;

  const toPxX = (x: number): number => Math.round(((x + totalX / 2) / totalX) * width);
  const toPxY = (y: number): number => Math.round(((y + totalY / 2) / totalY) * height);

  // Outer runoff in pixel blocks with subtle checker texture
  ctx.fillStyle = surf.outerColor;
  ctx.fillRect(0, 0, width, height);
  for (let gy = 0; gy < height; gy += 16) {
    for (let gx = 0; gx < width; gx += 16) {
      if (((gx / 16) + (gy / 16)) % 2 === 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.035)';
        ctx.fillRect(gx, gy, 16, 16);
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

  // Surface-specific detail
  if (surface === 'hierba') {
    const stripes = 24;
    const sh = Math.max(1, Math.round((y1 - y0) / stripes));
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.09)';
      const sy = y0 + i * sh;
      ctx.fillRect(x0, sy, x1 - x0, Math.min(sh, y1 - sy));
    }
    const rand = seededRandom(11);
    for (let i = 0; i < 2600; i += 1) {
      const gx = x0 + Math.floor(rand() * (x1 - x0));
      const gy = y0 + Math.floor(rand() * (y1 - y0));
      ctx.fillStyle = i % 2 === 0 ? 'rgba(210,255,140,0.22)' : 'rgba(20,70,20,0.22)';
      ctx.fillRect(gx, gy, 3, 3);
    }
    // Zonas de desgaste en fondos y zona de saque
    ctx.fillStyle = 'rgba(120,95,50,0.16)';
    ctx.fillRect(x0, y0, x1 - x0, 18);
    ctx.fillRect(x0, y1 - 18, x1 - x0, 18);
    ctx.fillStyle = 'rgba(240,255,220,0.05)';
    ctx.fillRect(toPxX(-COURT.SINGLES_HALF_X), toPxY(-COURT.SERVICE_Y), toPxX(COURT.SINGLES_HALF_X) - toPxX(-COURT.SINGLES_HALF_X), toPxY(COURT.SERVICE_Y) - toPxY(-COURT.SERVICE_Y));
  } else if (surface === 'tierra') {
    const grad = ctx.createLinearGradient(0, y0, 0, y1);
    grad.addColorStop(0, 'rgba(255,170,100,0.10)');
    grad.addColorStop(0.5, 'rgba(120,40,10,0.06)');
    grad.addColorStop(1, 'rgba(255,170,100,0.10)');
    ctx.fillStyle = grad;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    const rand = seededRandom(37);
    for (let i = 0; i < 5200; i += 1) {
      const gx = x0 + Math.floor(rand() * (x1 - x0));
      const gy = y0 + Math.floor(rand() * (y1 - y0));
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,196,128,0.24)' : 'rgba(70,24,8,0.22)';
      ctx.fillRect(gx, gy, 3, 3);
    }
    // Barrido de rastrillo característico de tierra batida
    ctx.strokeStyle = 'rgba(255,205,155,0.12)';
    ctx.lineWidth = 3;
    for (let i = 1; i <= 6; i += 1) {
      ctx.beginPath();
      ctx.ellipse(width / 2, height / 2, 70 + i * 34, 130 + i * 62, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Líneas de cal más claras junto a fondos
    ctx.fillStyle = 'rgba(255,220,180,0.16)';
    ctx.fillRect(x0, y0, x1 - x0, 8);
    ctx.fillRect(x0, y1 - 8, x1 - x0, 8);
  } else {
    // Hardcourt: damero de bloques + zona interior más clara + logo central
    for (let gy = y0; gy < y1; gy += 16) {
      for (let gx = x0; gx < x1; gx += 16) {
        const col = Math.floor((gx - x0) / 16);
        const row = Math.floor((gy - y0) / 16);
        ctx.fillStyle =
          (col + row) % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(10,25,60,0.10)';
        ctx.fillRect(gx, gy, Math.min(16, x1 - gx), Math.min(16, y1 - gy));
      }
    }
    const ix0 = toPxX(-COURT.SINGLES_HALF_X);
    const ix1 = toPxX(COURT.SINGLES_HALF_X);
    ctx.fillStyle = 'rgba(255,255,255,0.055)';
    ctx.fillRect(ix0, y0, ix1 - ix0, y1 - y0);
    // Círculo y logo de pista
    ctx.strokeStyle = 'rgba(214,254,0,0.32)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(width / 2, height / 2, 88, 175, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.font = '800 44px "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ARCADE TENNIS PRO', 0, 0);
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fillRect(x0, y0 + Math.round((y1 - y0) / 2) - 10, x1 - x0, 20);
  }

  // Branding lateral en el runoff
  ctx.save();
  ctx.translate(toPxX(-COURT.DOUBLES_HALF_X) - 34, height / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  ctx.font = '800 30px "Arial Black", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ATP 250 · ARCADE TENNIS PRO 3D', 0, 0);
  ctx.restore();
  ctx.save();
  ctx.translate(toPxX(COURT.DOUBLES_HALF_X) + 34, height / 2);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  ctx.font = '800 30px "Arial Black", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ATP 250 · ARCADE TENNIS PRO 3D', 0, 0);
  ctx.restore();

  // ITF lines as crisp pixel rectangles (same coordinates as COURT constants).
  // Se dibuja primero una sombra oscura y después la línea clara para un borde nítido.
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
  ctx.fillStyle = 'rgba(240, 244, 252, 0.95)';
  for (let x = 2; x < width; x += 4) {
    ctx.fillRect(x, 5, 1, height - 5);
  }
  for (let y = 8; y < height; y += 3) {
    ctx.fillRect(0, y, width, 1);
  }

  // White top tape with darker under-edge for a crisp, visible cable
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, width, 5);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(0, 5, width, 1);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.fillRect(0, 6, width, 1);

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
