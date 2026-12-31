/**
 * Repetición 2D ligera del mejor punto: dibuja fotogramas grabados durante el partido
 * sobre un canvas pequeño con la misma perspectiva broadcast.
 */
import { COURT, SURFACES } from '../core/constants';
import type { SurfaceId } from '../types/game';

export interface ActorReplay {
  x: number;
  y: number;
  shirt: string;
  team: number;
}

export interface FotogramaReplay {
  t: number;
  ball: [number, number, number];
  actors: ActorReplay[];
}

export function crearFotogramaReplay(datos: {
  t: number;
  ball: [number, number, number];
  actors: ActorReplay[];
}): FotogramaReplay {
  return { t: datos.t, ball: [...datos.ball] as [number, number, number], actors: datos.actors.map((a) => ({ ...a })) };
}

/**
 * Reproduce en bucle los fotogramas en el canvas indicado. Devuelve una función para detenerlo.
 */
export function reproducirReplay(
  canvas: HTMLCanvasElement,
  fotogramas: readonly FotogramaReplay[],
  superficie: SurfaceId,
): () => void {
  let raf = 0;
  let cancelado = false;
  const ctx = canvas.getContext('2d');
  if (!ctx || fotogramas.length < 2) return () => undefined;

  const surf = SURFACES[superficie];
  const primero = fotogramas[0]!;
  const ultimo = fotogramas[fotogramas.length - 1]!;
  const duracion = Math.max(0.5, ultimo.t - primero.t);
  const inicio = performance.now();

  const ajustar = (): void => {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(200, rect.width || 480);
    const h = Math.max(140, rect.height || 260);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return;
  };

  const dibujar = (ahora: number): void => {
    if (cancelado) return;
    ajustar();
    const rect = canvas.getBoundingClientRect();
    const W = Math.max(200, rect.width || 480);
    const H = Math.max(140, rect.height || 260);
    const total = 2 * (COURT.HALF_Y + COURT.RUNOFF_Y);
    const cx = W / 2;
    const yLejos = H * 0.1;
    const yCerca = H * 0.92;
    const unitX = Math.min(W * 0.45, H * 0.86) / (COURT.DOUBLES_HALF_X + COURT.RUNOFF_X);
    const unitZ = ((yCerca - yLejos) / total) * 3.15;
    const proy = (x: number, y: number, z = 0): { x: number; y: number; s: number; baseY: number } => {
      const d = Math.min(1, Math.max(0, (y + COURT.HALF_Y + COURT.RUNOFF_Y) / total));
      const s = 0.6 + 0.4 * d;
      const baseY = yLejos + (yCerca - yLejos) * d;
      return { x: cx + x * unitX * s, y: baseY - z * unitZ * s, s, baseY };
    };
    const quad = (x1: number, y1: number, x2: number, y2: number, color: string): void => {
      const a = proy(x1, y1);
      const b = proy(x2, y1);
      const c = proy(x2, y2);
      const d = proy(x1, y2);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    };

    // Fondo y pista.
    ctx.fillStyle = '#050b16';
    ctx.fillRect(0, 0, W, H);
    quad(-COURT.DOUBLES_HALF_X - COURT.RUNOFF_X, -COURT.HALF_Y - COURT.RUNOFF_Y, COURT.DOUBLES_HALF_X + COURT.RUNOFF_X, COURT.HALF_Y + COURT.RUNOFF_Y, surf.outerColor);
    quad(-COURT.DOUBLES_HALF_X, -COURT.HALF_Y, COURT.DOUBLES_HALF_X, COURT.HALF_Y, surf.courtColor);
    const gr = 0.07;
    for (const x of [-COURT.SINGLES_HALF_X, COURT.SINGLES_HALF_X, -COURT.DOUBLES_HALF_X, COURT.DOUBLES_HALF_X]) {
      quad(x - gr, -COURT.HALF_Y - gr, x + gr, COURT.HALF_Y + gr, surf.lineColor);
    }
    for (const y of [-COURT.HALF_Y, COURT.HALF_Y]) {
      quad(-COURT.DOUBLES_HALF_X - gr, y - gr, COURT.DOUBLES_HALF_X + gr, y + gr, surf.lineColor);
    }
    for (const y of [-COURT.SERVICE_Y, COURT.SERVICE_Y]) {
      quad(-COURT.SINGLES_HALF_X, y - gr, COURT.SINGLES_HALF_X, y + gr, surf.lineColor);
    }
    quad(-gr, -COURT.SERVICE_Y, gr, COURT.SERVICE_Y, surf.lineColor);

    // Interpolar fotograma.
    const transcurrido = ((ahora - inicio) / 1000) % (duracion + 0.7);
    const t = primero.t + Math.min(duracion, transcurrido);
    let i = 0;
    while (i < fotogramas.length - 2 && fotogramas[i + 1]!.t < t) i += 1;
    const fa = fotogramas[i]!;
    const fb = fotogramas[i + 1] ?? fa;
    const mezcla = fb.t > fa.t ? Math.min(1, Math.max(0, (t - fa.t) / (fb.t - fa.t))) : 1;
    const actores = fa.actors.map((a, idx) => {
      const b = fb.actors[idx] ?? a;
      return { x: a.x + (b.x - a.x) * mezcla, y: a.y + (b.y - a.y) * mezcla, shirt: a.shirt, team: a.team };
    });
    const ball: [number, number, number] = [
      fa.ball[0] + (fb.ball[0] - fa.ball[0]) * mezcla,
      fa.ball[1] + (fb.ball[1] - fa.ball[1]) * mezcla,
      fa.ball[2] + (fb.ball[2] - fa.ball[2]) * mezcla,
    ];

    const pintarActores = (lejanos: boolean): void => {
      for (const a of actores) {
        if (lejanos !== a.y < 0) continue;
        const pt = proy(a.x, a.y);
        const alto = unitZ * pt.s * 2.1;
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.beginPath();
        ctx.ellipse(pt.x, pt.baseY, alto * 0.22, alto * 0.08, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = a.shirt;
        ctx.fillRect(pt.x - alto * 0.14, pt.baseY - alto * 0.7, alto * 0.28, alto * 0.46);
        ctx.fillStyle = '#e8c39e';
        ctx.beginPath();
        ctx.arc(pt.x, pt.baseY - alto * 0.82, alto * 0.13, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    const pintarBola = (): void => {
      const sombra = proy(ball[0], ball[1], 0);
      const pt = proy(ball[0], ball[1], ball[2]);
      const r = Math.max(2.6, COURT.BALL_RADIUS * unitZ * pt.s * 2.6);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(sombra.x, sombra.baseY, r * 1.4, r * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e2f55a';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fill();
    };

    pintarActores(true);
    if (ball[1] < 0) pintarBola();
    // Red.
    const redA = proy(-COURT.DOUBLES_HALF_X - 0.5, 0, 0);
    const redB = proy(COURT.DOUBLES_HALF_X + 0.5, 0, 0);
    const redATop = proy(-COURT.DOUBLES_HALF_X - 0.5, 0, COURT.NET_HEIGHT_POST);
    const redBTop = proy(COURT.DOUBLES_HALF_X + 0.5, 0, COURT.NET_HEIGHT_POST);
    const redMed = proy(0, 0, COURT.NET_HEIGHT_CENTER);
    ctx.beginPath();
    ctx.moveTo(redA.x, redA.baseY);
    ctx.lineTo(redB.x, redB.baseY);
    ctx.lineTo(redBTop.x, redBTop.y);
    ctx.lineTo(redMed.x, redMed.y);
    ctx.lineTo(redATop.x, redATop.y);
    ctx.closePath();
    ctx.fillStyle = 'rgba(226,238,255,0.14)';
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(redATop.x, redATop.y);
    ctx.lineTo(redMed.x, redMed.y);
    ctx.lineTo(redBTop.x, redBTop.y);
    ctx.stroke();
    pintarActores(false);
    if (ball[1] >= 0) pintarBola();

    // Etiqueta de repetición.
    ctx.fillStyle = 'rgba(2,6,23,0.72)';
    ctx.fillRect(10, 10, 108, 22);
    ctx.fillStyle = '#fca5a5';
    ctx.font = '700 12px Rajdhani, Segoe UI, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('● REPETICIÓN', 18, 21.5);

    raf = requestAnimationFrame(dibujar);
  };

  raf = requestAnimationFrame(dibujar);
  return () => {
    cancelado = true;
    cancelAnimationFrame(raf);
  };
}
