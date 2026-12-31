/**
 * Retratos pixel art 100 % procedurales (Canvas 2D -> data URL en caché).
 * Sin imágenes externas: cada personaje se dibuja a partir de su paleta y accesorio.
 */
import { PERSONAJES, type Gesto, type PersonajeId } from '../story/historia';

const cache = new Map<string, string>();
const RESOLUCION = 20;

function pintarPixel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  ancho = 1,
  alto = 1,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, ancho, alto);
}

function aclarar(hex: string, factor: number): string {
  const limpio = hex.replace('#', '');
  const r = parseInt(limpio.slice(0, 2), 16) || 0;
  const g = parseInt(limpio.slice(2, 4), 16) || 0;
  const b = parseInt(limpio.slice(4, 6), 16) || 0;
  const f = (v: number): number => Math.max(0, Math.min(255, Math.round(v + (255 - v) * factor)));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

function oscurecer(hex: string, factor: number): string {
  const limpio = hex.replace('#', '');
  const r = parseInt(limpio.slice(0, 2), 16) || 0;
  const g = parseInt(limpio.slice(2, 4), 16) || 0;
  const b = parseInt(limpio.slice(4, 6), 16) || 0;
  const f = (v: number): number => Math.max(0, Math.min(255, Math.round(v * (1 - factor))));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

function dibujarRetrato(id: PersonajeId, gesto: Gesto): string {
  const def = PERSONAJES[id];
  const canvas = document.createElement('canvas');
  canvas.width = RESOLUCION;
  canvas.height = RESOLUCION;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.imageSmoothingEnabled = false;

  // Fondo con degradado pixelado.
  for (let y = 0; y < RESOLUCION; y += 1) {
    for (let x = 0; x < RESOLUCION; x += 1) {
      const dx = Math.abs(x - RESOLUCION / 2);
      const dy = Math.abs(y - RESOLUCION / 2);
      const dist = (dx + dy) / RESOLUCION;
      ctx.fillStyle = dist > 0.55 ? oscurecer(def.fondo, 0.35) : dist > 0.38 ? def.fondo : aclarar(def.fondo, 0.08);
      ctx.fillRect(x, y, 1, 1);
    }
  }
  if (id === 'narrador') {
    // Silueta enmarcada del narrador.
    pintarPixel(ctx, 5, 5, '#1e293b', 10, 10);
    pintarPixel(ctx, 7, 8, def.acento, 1, 2);
    pintarPixel(ctx, 12, 8, def.acento, 1, 2);
    pintarPixel(ctx, 7, 12, def.acento, 6, 1);
    return canvas.toDataURL();
  }

  const piel = def.piel;
  const pielSombra = oscurecer(piel, 0.18);
  const pelo = def.pelo;
  const ropa = def.ropa;

  // Hombros / ropa.
  pintarPixel(ctx, 3, 16, ropa, 14, 4);
  pintarPixel(ctx, 5, 15, aclarar(ropa, 0.14), 10, 1);
  pintarPixel(ctx, 9, 16, def.acento, 2, 4);
  pintarPixel(ctx, 2, 17, oscurecer(ropa, 0.25), 2, 3);
  pintarPixel(ctx, 16, 17, oscurecer(ropa, 0.25), 2, 3);
  // Cuello.
  pintarPixel(ctx, 8, 14, pielSombra, 4, 2);

  // Cara base 10x10 en (5..14, 4..13).
  pintarPixel(ctx, 5, 5, piel, 10, 9);
  pintarPixel(ctx, 6, 14, piel, 8, 1);
  pintarPixel(ctx, 6, 5, pielSombra, 1, 8);
  pintarPixel(ctx, 14, 5, pielSombra, 1, 8);
  // Orejas.
  pintarPixel(ctx, 4, 9, piel, 1, 2);
  pintarPixel(ctx, 15, 9, piel, 1, 2);

  // Pelo base.
  if (def.accesorio !== 'calvo' && def.accesorio !== 'casco') {
    pintarPixel(ctx, 5, 3, pelo, 10, 3);
    pintarPixel(ctx, 6, 2, pelo, 8, 1);
    pintarPixel(ctx, 4, 5, pelo, 1, 4);
    pintarPixel(ctx, 15, 5, pelo, 1, 4);
    pintarPixel(ctx, 7, 3, aclarar(pelo, 0.2), 3, 1);
  }

  // Accesorios.
  switch (def.accesorio) {
    case 'gorra':
      pintarPixel(ctx, 5, 2, ropa, 10, 3);
      pintarPixel(ctx, 8, 1, aclarar(ropa, 0.2), 4, 1);
      pintarPixel(ctx, 14, 5, oscurecer(ropa, 0.25), 4, 1);
      pintarPixel(ctx, 9, 4, def.acento, 2, 1);
      break;
    case 'coleta':
      pintarPixel(ctx, 14, 6, pelo, 3, 6);
      pintarPixel(ctx, 16, 11, pelo, 2, 3);
      pintarPixel(ctx, 15, 5, def.acento, 1, 1);
      break;
    case 'gafas':
      pintarPixel(ctx, 6, 8, '#0f172a', 4, 3);
      pintarPixel(ctx, 11, 8, '#0f172a', 4, 3);
      pintarPixel(ctx, 10, 9, '#0f172a', 1, 1);
      pintarPixel(ctx, 7, 9, 'rgba(186,230,253,0.85)', 2, 1);
      pintarPixel(ctx, 12, 9, 'rgba(186,230,253,0.85)', 2, 1);
      break;
    case 'calvo':
      pintarPixel(ctx, 7, 4, aclarar(piel, 0.22), 3, 1);
      pintarPixel(ctx, 4, 6, pelo, 1, 3);
      pintarPixel(ctx, 15, 6, pelo, 1, 3);
      break;
    case 'barba':
      pintarPixel(ctx, 6, 12, pelo, 8, 2);
      pintarPixel(ctx, 7, 14, pelo, 6, 1);
      pintarPixel(ctx, 8, 12, pielSombra, 4, 1);
      break;
    case 'casco':
      pintarPixel(ctx, 4, 2, '#334155', 12, 4);
      pintarPixel(ctx, 5, 1, '#475569', 10, 1);
      pintarPixel(ctx, 6, 6, def.acento, 2, 1);
      pintarPixel(ctx, 12, 6, def.acento, 2, 1);
      pintarPixel(ctx, 4, 7, '#1e293b', 1, 3);
      pintarPixel(ctx, 15, 7, '#1e293b', 1, 3);
      break;
    case 'cinta':
      pintarPixel(ctx, 5, 5, def.acento, 10, 1);
      pintarPixel(ctx, 15, 5, def.acento, 2, 1);
      break;
    case 'mascara':
      pintarPixel(ctx, 5, 4, '#334155', 10, 10);
      break;
    case 'ninguno':
      break;
  }

  // Ojos según gesto.
  const ojosX = [7, 12];
  for (const ox of ojosX) {
    if (gesto === 'feliz') {
      pintarPixel(ctx, ox, 9, '#0f172a', 1, 1);
      pintarPixel(ctx, ox + 1, 8, '#0f172a', 1, 1);
      pintarPixel(ctx, ox + 2, 9, '#0f172a', 1, 1);
    } else if (gesto === 'sorprendido') {
      pintarPixel(ctx, ox, 8, '#f8fafc', 3, 3);
      pintarPixel(ctx, ox + 1, 9, '#0f172a', 1, 1);
    } else {
      pintarPixel(ctx, ox, 9, '#f8fafc', 3, 2);
      pintarPixel(ctx, ox + 1, 9, '#0f172a', 1, 2);
    }
  }
  // Cejas.
  const cejaColor = def.accesorio === 'calvo' || def.accesorio === 'coleta' ? '#64748b' : oscurecer(pelo, 0.2);
  if (gesto === 'enfadado') {
    pintarPixel(ctx, 6, 7, cejaColor, 3, 1);
    pintarPixel(ctx, 7, 8, cejaColor, 2, 1);
    pintarPixel(ctx, 12, 8, cejaColor, 2, 1);
    pintarPixel(ctx, 13, 7, cejaColor, 1, 1);
  } else if (gesto === 'triste') {
    pintarPixel(ctx, 7, 7, cejaColor, 2, 1);
    pintarPixel(ctx, 6, 8, cejaColor, 1, 1);
    pintarPixel(ctx, 11, 7, cejaColor, 2, 1);
    pintarPixel(ctx, 13, 8, cejaColor, 1, 1);
  } else if (gesto === 'sorprendido') {
    pintarPixel(ctx, 6, 6, cejaColor, 3, 1);
    pintarPixel(ctx, 11, 6, cejaColor, 3, 1);
  } else {
    pintarPixel(ctx, 6, 7, cejaColor, 3, 1);
    pintarPixel(ctx, 11, 7, cejaColor, 3, 1);
  }

  // Boca.
  if (gesto === 'feliz') {
    pintarPixel(ctx, 8, 12, '#7f1d1d', 4, 1);
    pintarPixel(ctx, 7, 11, '#7f1d1d', 1, 1);
    pintarPixel(ctx, 12, 11, '#7f1d1d', 1, 1);
  } else if (gesto === 'enfadado') {
    pintarPixel(ctx, 8, 12, '#7f1d1d', 4, 1);
    pintarPixel(ctx, 7, 11, '#7f1d1d', 1, 1);
    pintarPixel(ctx, 12, 11, '#7f1d1d', 1, 1);
  } else if (gesto === 'triste' || gesto === 'serio') {
    pintarPixel(ctx, 8, 12, '#7f1d1d', 4, 1);
  } else if (gesto === 'sorprendido') {
    pintarPixel(ctx, 9, 12, '#7f1d1d', 2, 2);
  } else {
    pintarPixel(ctx, 8, 12, '#7f1d1d', 4, 1);
  }

  // Brillo de mejilla.
  pintarPixel(ctx, 6, 11, aclarar(piel, 0.25), 1, 1);
  pintarPixel(ctx, 13, 11, aclarar(piel, 0.25), 1, 1);

  // Marco.
  ctx.strokeStyle = aclarar(def.fondo, 0.35);
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, RESOLUCION - 1, RESOLUCION - 1);

  return canvas.toDataURL();
}

/** Devuelve (y cachea) el data URL del retrato pixel art. */
export function retratoDataUrl(id: PersonajeId, gesto: Gesto = 'neutral'): string {
  const clave = `${id}:${gesto}`;
  const existente = cache.get(clave);
  if (existente) return existente;
  const url = dibujarRetrato(id, gesto);
  cache.set(clave, url);
  return url;
}
