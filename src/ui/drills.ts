import { DRILL_RECORDS_KEY } from '../core/constants';
import type { DrillId } from '../types/game';

export interface DrillMeta {
  id: DrillId;
  title: string;
  subtitle: string;
  durationSec: number;
  bonusLabel: string;
  accent: string;
}

export const DRILL_CATALOG: readonly DrillMeta[] = [
  {
    id: 'precision',
    title: 'Aro de Precisión',
    subtitle: 'Haz clic en los aros iluminados antes de que desaparezcan para encadenar combos x2/x3.',
    durationSec: 32,
    bonusLabel: '+PRE',
    accent: '#d6fe00',
  },
  {
    id: 'serve_target',
    title: 'Diana de Saque',
    subtitle: 'Pulsa ESPACIO o clic cuando el cursor cruce la zona lima para clavar el saque.',
    durationSec: 30,
    bonusLabel: '+SAQ',
    accent: '#38bdf8',
  },
  {
    id: 'blocks',
    title: 'Demolición de Bloques',
    subtitle: 'Destruye bloques de colores en la pista contraria con tiros rápidos y racha.',
    durationSec: 32,
    bonusLabel: '+POT',
    accent: '#fb923c',
  },
  {
    id: 'reflex',
    title: 'Reflejos de 3 Carriles',
    subtitle: 'Cambia de carril (A/D o Flechas / Clic) para devolver las bolas de la lanzabolas.',
    durationSec: 30,
    bonusLabel: '+VEL',
    accent: '#4ade80',
  },
];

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

export interface ActiveDrillResult {
  drillId: DrillId;
  score: number;
  comboMax: number;
  isRecord: boolean;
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
  private drillId: DrillId = 'precision';
  private hudScore!: HTMLElement;
  private hudCombo!: HTMLElement;
  private hudTime!: HTMLElement;

  // Game-specific states
  private target = { x: 0.5, y: 0.45, r: 0.08, ttl: 2.0 };
  private cursor = { pos: 0.5, dir: 1, zoneCenter: 0.5, zoneWidth: 0.14 };
  private blocks: Array<{ x: number; y: number; w: number; h: number; hp: number; color: string }> = [];
  private lane = 1; // 0, 1, 2
  private balls: Array<{ lane: number; y: number; speed: number }> = [];
  private spawnTimer = 0.6;
  private keyHandler: ((e: KeyboardEvent) => void) | null = null;

  constructor(
    host: HTMLElement,
    onComplete: (result: ActiveDrillResult) => void,
    onExit: () => void,
  ) {
    this.host = host;
    this.onComplete = onComplete;
    this.onExit = onExit;
  }

  start(drillId: DrillId): void {
    this.stop();
    this.drillId = drillId;
    const meta = DRILL_CATALOG.find((d) => d.id === drillId) ?? DRILL_CATALOG[0]!;
    this.score = 0;
    this.combo = 0;
    this.comboMax = 0;
    this.timeLeft = meta.durationSec;
    this.lane = 1;
    this.balls = [];
    this.spawnTimer = 0.4;
    this.resetTarget();
    this.resetBlocks();

    this.host.classList.add('active');
    this.host.innerHTML = `
      <div class="menu-backdrop">
        <div class="screen-panel medium">
          <div class="screen-header">
            <div class="screen-title-group">
              <div class="screen-eyebrow">WORLD TOUR · MINIJUEGO ${meta.bonusLabel}</div>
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
              width="760"
              height="400"
              style="width:100%;max-width:760px;height:auto;border-radius:12px;border:1px solid var(--line-strong);cursor:crosshair;background:#0a1322;"
            ></canvas>
            <div class="card-sub">${meta.subtitle}</div>
          </div>
        </div>
      </div>
    `;

    this.hudScore = this.host.querySelector('[data-ref="dScore"]')!;
    this.hudCombo = this.host.querySelector('[data-ref="dCombo"]')!;
    this.hudTime = this.host.querySelector('[data-ref="dTime"]')!;
    this.canvas = this.host.querySelector('[data-ref="dCanvas"]') as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d');

    this.host.querySelector('[data-action="exit"]')?.addEventListener('click', () => {
      this.stop();
      this.onExit();
    });

    this.canvas.addEventListener('mousedown', this.onCanvasClick);
    this.keyHandler = (e: KeyboardEvent) => {
      if (this.drillId === 'serve_target' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        this.handleServeHit();
      } else if (this.drillId === 'reflex') {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.lane = Math.max(0, this.lane - 1);
        if (e.code === 'ArrowRight' || e.code === 'KeyD') this.lane = Math.min(2, this.lane + 1);
      } else if (e.code === 'Escape') {
        this.stop();
        this.onExit();
      }
    };
    window.addEventListener('keydown', this.keyHandler);

    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private resetTarget(): void {
    this.target = {
      x: 0.16 + Math.random() * 0.68,
      y: 0.2 + Math.random() * 0.56,
      r: 0.068,
      ttl: 1.9,
    };
  }

  private resetBlocks(): void {
    this.blocks = [];
    const cols = 6;
    const rows = 3;
    const colors = ['#d6fe00', '#38bdf8', '#fb923c'];
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        this.blocks.push({
          x: 0.08 + c * 0.145,
          y: 0.14 + r * 0.14,
          w: 0.125,
          h: 0.1,
          hp: rows - r > 2 ? 2 : 1,
          color: colors[r] ?? '#d6fe00',
        });
      }
    }
  }

  private getComboMult(): number {
    if (this.combo >= 8) return 3;
    if (this.combo >= 4) return 2;
    return 1;
  }

  private addHit(basePts: number): void {
    this.combo += 1;
    if (this.combo > this.comboMax) this.comboMax = this.combo;
    this.score += basePts * this.getComboMult();
  }

  private miss(): void {
    this.combo = 0;
  }

  private handleServeHit(): void {
    const dist = Math.abs(this.cursor.pos - this.cursor.zoneCenter);
    if (dist <= this.cursor.zoneWidth * 0.35) {
      this.addHit(30);
    } else if (dist <= this.cursor.zoneWidth * 0.72) {
      this.addHit(15);
    } else {
      this.miss();
    }
    this.cursor.zoneCenter = 0.2 + Math.random() * 0.6;
  }

  private readonly onCanvasClick = (e: MouseEvent): void => {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;

    if (this.drillId === 'precision') {
      const dist = Math.hypot((nx - this.target.x) * (760 / 400), ny - this.target.y);
      if (dist <= this.target.r * 1.35) {
        this.addHit(25);
        this.resetTarget();
      } else {
        this.miss();
      }
    } else if (this.drillId === 'serve_target') {
      this.handleServeHit();
    } else if (this.drillId === 'blocks') {
      let hit = false;
      for (const b of this.blocks) {
        if (b.hp > 0 && nx >= b.x && nx <= b.x + b.w && ny >= b.y && ny <= b.y + b.h) {
          b.hp -= 1;
          this.addHit(20);
          hit = true;
          break;
        }
      }
      if (!hit) this.miss();
      if (this.blocks.every((b) => b.hp <= 0)) {
        this.score += 60;
        this.resetBlocks();
      }
    } else if (this.drillId === 'reflex') {
      this.lane = nx < 0.33 ? 0 : nx < 0.66 ? 1 : 2;
    }
  };

  private readonly loop = (ts: number): void => {
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    this.timeLeft = Math.max(0, this.timeLeft - dt);

    if (this.drillId === 'precision') {
      this.target.ttl -= dt;
      if (this.target.ttl <= 0) {
        this.miss();
        this.resetTarget();
      }
    } else if (this.drillId === 'serve_target') {
      this.cursor.pos += this.cursor.dir * dt * (0.95 + this.getComboMult() * 0.2);
      if (this.cursor.pos >= 0.94) {
        this.cursor.pos = 0.94;
        this.cursor.dir = -1;
      } else if (this.cursor.pos <= 0.06) {
        this.cursor.pos = 0.06;
        this.cursor.dir = 1;
      }
    } else if (this.drillId === 'reflex') {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = Math.max(0.38, 0.88 - this.getComboMult() * 0.12);
        this.balls.push({
          lane: Math.floor(Math.random() * 3),
          y: 0.08,
          speed: 0.56 + this.getComboMult() * 0.12,
        });
      }
      for (let i = this.balls.length - 1; i >= 0; i -= 1) {
        const b = this.balls[i]!;
        b.y += b.speed * dt;
        if (b.y >= 0.82 && b.y <= 0.92 && b.lane === this.lane) {
          this.addHit(20);
          this.balls.splice(i, 1);
        } else if (b.y > 0.96) {
          this.miss();
          this.balls.splice(i, 1);
        }
      }
    }

    this.draw();
    this.hudScore.textContent = String(this.score);
    this.hudCombo.textContent = `x${this.getComboMult()}`;
    this.hudTime.textContent = `${Math.ceil(this.timeLeft)}s`;

    if (this.timeLeft <= 0) {
      const isRecord = saveDrillRecord(this.drillId, this.score);
      const res: ActiveDrillResult = {
        drillId: this.drillId,
        score: this.score,
        comboMax: this.comboMax,
        isRecord,
      };
      this.stop();
      this.onComplete(res);
      return;
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private draw(): void {
    const ctx = this.ctx;
    const c = this.canvas;
    if (!ctx || !c) return;
    const w = c.width;
    const h = c.height;

    ctx.fillStyle = '#0f2744';
    ctx.fillRect(0, 0, w, h);

    // Subtle court lines
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 3;
    ctx.strokeRect(36, 28, w - 72, h - 56);
    ctx.beginPath();
    ctx.moveTo(w / 2, 28);
    ctx.lineTo(w / 2, h - 28);
    ctx.stroke();

    if (this.drillId === 'precision') {
      const x = this.target.x * w;
      const y = this.target.y * h;
      const r = this.target.r * h;
      const pct = Math.max(0, this.target.ttl / 1.9);

      ctx.beginPath();
      ctx.arc(x, y, r * 1.45, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(214,254,0,0.35)';
      ctx.lineWidth = 6;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x, y, r * 1.45, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
      ctx.strokeStyle = '#d6fe00';
      ctx.lineWidth = 6;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x, y, r * 0.72, 0, Math.PI * 2);
      ctx.fillStyle = '#d6fe00';
      ctx.fill();
    } else if (this.drillId === 'serve_target') {
      const barY = h * 0.5;
      const barX = w * 0.06;
      const barW = w * 0.88;
      ctx.fillStyle = 'rgba(5,8,14,0.85)';
      ctx.fillRect(barX, barY - 26, barW, 52);

      const zx = this.cursor.zoneCenter * w;
      const zw = this.cursor.zoneWidth * w;
      ctx.fillStyle = 'rgba(56,189,248,0.45)';
      ctx.fillRect(zx - zw * 0.72, barY - 24, zw * 1.44, 48);
      ctx.fillStyle = '#d6fe00';
      ctx.fillRect(zx - zw * 0.35, barY - 24, zw * 0.7, 48);

      const cx = this.cursor.pos * w;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 5, barY - 38, 10, 76);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 18px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('PULSA ESPACIO O CLIC EN LA ZONA LIMA', w / 2, h * 0.78);
    } else if (this.drillId === 'blocks') {
      for (const b of this.blocks) {
        if (b.hp <= 0) continue;
        ctx.fillStyle = b.hp > 1 ? '#ffffff' : b.color;
        ctx.fillRect(b.x * w, b.y * h, b.w * w, b.h * h);
        ctx.strokeStyle = '#05070c';
        ctx.lineWidth = 3;
        ctx.strokeRect(b.x * w, b.y * h, b.w * w, b.h * h);
      }
    } else if (this.drillId === 'reflex') {
      const laneW = (w - 120) / 3;
      for (let l = 0; l < 3; l += 1) {
        const lx = 60 + l * laneW;
        ctx.fillStyle = l === this.lane ? 'rgba(214,254,0,0.12)' : 'rgba(255,255,255,0.03)';
        ctx.fillRect(lx, 30, laneW - 10, h - 60);
      }
      // Player paddle
      const px = 60 + this.lane * laneW + (laneW - 10) / 2;
      ctx.fillStyle = '#d6fe00';
      ctx.fillRect(px - 44, h * 0.84, 88, 18);

      // Incoming balls
      for (const b of this.balls) {
        const bx = 60 + b.lane * laneW + (laneW - 10) / 2;
        const by = b.y * h;
        ctx.beginPath();
        ctx.arc(bx, by, 14, 0, Math.PI * 2);
        ctx.fillStyle = '#d6fe00';
        ctx.fill();
        ctx.strokeStyle = '#05070c';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.canvas) {
      this.canvas.removeEventListener('mousedown', this.onCanvasClick);
      this.canvas = null;
    }
    if (this.keyHandler) {
      window.removeEventListener('keydown', this.keyHandler);
      this.keyHandler = null;
    }
  }
}
