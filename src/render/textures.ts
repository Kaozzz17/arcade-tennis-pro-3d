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

export function createCourtTexture(surface: SurfaceId): THREE.CanvasTexture {
  const surf = SURFACES[surface];
  const width = 1024;
  const height = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const totalX = (COURT.DOUBLES_HALF_X + COURT.RUNOFF_X) * 2;
  const totalY = (COURT.HALF_Y + COURT.RUNOFF_Y) * 2;

  const toPxX = (x: number): number => ((x + totalX / 2) / totalX) * width;
  const toPxY = (y: number): number => ((y + totalY / 2) / totalY) * height;

  // Outer runoff
  ctx.fillStyle = surf.outerColor;
  ctx.fillRect(0, 0, width, height);

  // Subtle runoff grain
  for (let i = 0; i < 4800; i += 1) {
    const gx = Math.random() * width;
    const gy = Math.random() * height;
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(gx, gy, 2, 2);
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
    const stripes = 18;
    const sh = (y1 - y0) / stripes;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle =
        i % 2 === 0 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(x0, y0 + i * sh, x1 - x0, sh);
    }
    // Slight baseline wear
    ctx.fillStyle = 'rgba(180,145,95,0.16)';
    ctx.fillRect(toPxX(-3.2), y0 - 6, toPxX(3.2) - toPxX(-3.2), 34);
    ctx.fillRect(toPxX(-3.2), y1 - 28, toPxX(3.2) - toPxX(-3.2), 34);
  } else if (surface === 'tierra') {
    for (let i = 0; i < 6500; i += 1) {
      const gx = x0 + Math.random() * (x1 - x0);
      const gy = y0 + Math.random() * (y1 - y0);
      ctx.fillStyle =
        i % 3 === 0 ? 'rgba(242,153,82,0.13)' : 'rgba(65,24,10,0.14)';
      ctx.fillRect(gx, gy, 3, 2);
    }
  } else {
    // Hardcourt micro texture & inner tone
    const grad = ctx.createLinearGradient(x0, y0, x1, y1);
    grad.addColorStop(0, 'rgba(56,189,248,0.08)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.02)');
    grad.addColorStop(1, 'rgba(15,23,42,0.12)');
    ctx.fillStyle = grad;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  }

  // Crisp ITF lines
  ctx.strokeStyle = surf.lineColor;
  ctx.lineWidth = 7;

  const line = (ax: number, ay: number, bx: number, by: number): void => {
    ctx.beginPath();
    ctx.moveTo(toPxX(ax), toPxY(ay));
    ctx.lineTo(toPxX(bx), toPxY(by));
    ctx.stroke();
  };

  // Baselines
  ctx.lineWidth = 10;
  line(-COURT.DOUBLES_HALF_X, -COURT.HALF_Y, COURT.DOUBLES_HALF_X, -COURT.HALF_Y);
  line(-COURT.DOUBLES_HALF_X, COURT.HALF_Y, COURT.DOUBLES_HALF_X, COURT.HALF_Y);

  // Doubles sidelines
  ctx.lineWidth = 7;
  line(-COURT.DOUBLES_HALF_X, -COURT.HALF_Y, -COURT.DOUBLES_HALF_X, COURT.HALF_Y);
  line(COURT.DOUBLES_HALF_X, -COURT.HALF_Y, COURT.DOUBLES_HALF_X, COURT.HALF_Y);

  // Singles sidelines
  line(-COURT.SINGLES_HALF_X, -COURT.HALF_Y, -COURT.SINGLES_HALF_X, COURT.HALF_Y);
  line(COURT.SINGLES_HALF_X, -COURT.HALF_Y, COURT.SINGLES_HALF_X, COURT.HALF_Y);

  // Service lines
  line(-COURT.SINGLES_HALF_X, -COURT.SERVICE_Y, COURT.SINGLES_HALF_X, -COURT.SERVICE_Y);
  line(-COURT.SINGLES_HALF_X, COURT.SERVICE_Y, COURT.SINGLES_HALF_X, COURT.SERVICE_Y);

  // Center service line
  line(0, -COURT.SERVICE_Y, 0, COURT.SERVICE_Y);

  // Center marks on baselines
  line(0, -COURT.HALF_Y, 0, -COURT.HALF_Y + 0.35);
  line(0, COURT.HALF_Y, 0, COURT.HALF_Y - 0.35);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createNetTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 128);

  // Mesh grid
  ctx.strokeStyle = 'rgba(235, 240, 248, 0.72)';
  ctx.lineWidth = 2;
  const step = 12;
  for (let x = 0; x <= 512; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 14);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }
  for (let y = 14; y <= 128; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // White top tape
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 16);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
  ctx.fillRect(0, 14, 512, 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

export function createBallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#d6fe00';
  ctx.fillRect(0, 0, 256, 128);

  // Felt fuzz
  for (let i = 0; i < 1600; i += 1) {
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(90,110,0,0.09)';
    ctx.fillRect(Math.random() * 256, Math.random() * 128, 2, 2);
  }

  // White curved tennis seam
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(0, 24);
  ctx.bezierCurveTo(64, 18, 64, 110, 128, 104);
  ctx.bezierCurveTo(192, 98, 192, 18, 256, 24);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLedBoardTexture(label: string, accentHex = '#d6fe00'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, 0, 1024, 128);

  // Subtle LED dot grid
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let x = 8; x < 1024; x += 12) {
    for (let y = 8; y < 128; y += 12) {
      ctx.fillRect(x, y, 2, 2);
    }
  }

  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 1024, 6);
  ctx.fillRect(0, 122, 1024, 6);

  ctx.font = '800 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(label, 256, 66);
  ctx.fillStyle = accentHex;
  ctx.fillText('ATP PRO 3D', 768, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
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
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
  }

  update(data: ScoreboardTextureData): void {
    const sig = `${data.title}|${data.p0Name}|${data.p1Name}|${data.p0Games}|${data.p1Games}|${data.p0Pts}|${data.p1Pts}|${data.serverTeam}|${data.lastSpeedKmh}`;
    if (sig === this.lastSignature) return;
    this.lastSignature = sig;

    const c = this.ctx;
    c.fillStyle = '#05080f';
    c.fillRect(0, 0, 512, 256);

    c.strokeStyle = 'rgba(214,254,0,0.6)';
    c.lineWidth = 6;
    c.strokeRect(3, 3, 506, 250);

    c.fillStyle = '#d6fe00';
    c.fillRect(6, 6, 500, 42);
    c.fillStyle = '#05070c';
    c.font = '800 22px monospace';
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillText(data.title.slice(0, 26), 18, 28);

    const drawRow = (
      y: number,
      name: string,
      games: number,
      pts: string,
      serving: boolean,
      highlight: boolean,
    ): void => {
      c.fillStyle = 'rgba(255,255,255,0.06)';
      c.fillRect(16, y, 480, 74);

      if (serving) {
        c.fillStyle = '#d6fe00';
        c.beginPath();
        c.arc(36, y + 37, 8, 0, Math.PI * 2);
        c.fill();
      }

      c.fillStyle = '#f8fafc';
      c.font = '800 28px sans-serif';
      c.textAlign = 'left';
      c.fillText(name.slice(0, 14), 56, y + 39);

      c.fillStyle = '#94a3b8';
      c.font = '800 34px monospace';
      c.textAlign = 'center';
      c.fillText(String(games), 360, y + 39);

      c.fillStyle = highlight ? '#d6fe00' : 'rgba(255,255,255,0.14)';
      c.fillRect(404, y + 10, 80, 54);
      c.fillStyle = highlight ? '#05070c' : '#f8fafc';
      c.font = '800 34px monospace';
      c.fillText(pts, 444, y + 39);
    };

    drawRow(60, data.p0Name, data.p0Games, data.p0Pts, data.serverTeam === 0, true);
    drawRow(144, data.p1Name, data.p1Games, data.p1Pts, data.serverTeam === 1, false);

    c.fillStyle = '#38bdf8';
    c.font = '700 18px monospace';
    c.textAlign = 'right';
    c.fillText(data.lastSpeedKmh > 0 ? `SERVE ${data.lastSpeedKmh} KM/H` : 'LIVE STADIUM', 494, 236);

    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}
