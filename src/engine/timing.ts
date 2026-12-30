import { ESTAMINA, SAQUE, TIMING_GOLPE } from '../core/constants';
import type { TimingQuality } from '../types/game';

export interface EvaluacionTiming {
  calidad: TimingQuality;
  /** Desviación firmada: negativa = temprano, positiva = tarde. */
  valorNormalizado: number;
  radioPerfecto: number;
  radioBueno: number;
}

export interface VentanaTiming {
  radioPerfecto: number;
  radioBueno: number;
}

function limitar(valor: number, minimo: number, maximo: number): number {
  return Math.min(maximo, Math.max(minimo, valor));
}

/**
 * Calcula la ventana efectiva de timing según la stamina.
 * Con fatiga (< umbral bajo) se estrechan las zonas perfecta y buena.
 */
export function ventanaTimingPorEstamina(
  stamina: number,
  radioPerfectoBase: number,
  radioBuenoBase: number,
): VentanaTiming {
  const s = Number.isFinite(stamina) ? limitar(stamina, 0, ESTAMINA.MAX) : ESTAMINA.MAX;
  const fatiga =
    s < ESTAMINA.UMBRAL_BAJO ? (ESTAMINA.UMBRAL_BAJO - s) / ESTAMINA.UMBRAL_BAJO : 0;
  const radioPerfecto =
    radioPerfectoBase * (1 - fatiga * TIMING_GOLPE.REDUCCION_VENTANA_ESTAMINA);
  const radioBueno = Math.max(
    radioPerfecto + 0.01,
    radioBuenoBase * (1 - fatiga * TIMING_GOLPE.REDUCCION_VENTANA_BUENA_ESTAMINA),
  );
  return { radioPerfecto, radioBueno };
}

/**
 * Clasifica un timing normalizado en las cinco calidades del juego.
 */
export function evaluarTiming(
  valorNormalizado: number,
  stamina: number,
  radioPerfectoBase: number,
  radioBuenoBase: number,
): EvaluacionTiming {
  const valor = limitar(
    Number.isFinite(valorNormalizado) ? valorNormalizado : 0,
    -1,
    1,
  );
  const { radioPerfecto, radioBueno } = ventanaTimingPorEstamina(
    stamina,
    radioPerfectoBase,
    radioBuenoBase,
  );
  const absoluto = Math.abs(valor);
  let calidad: TimingQuality;
  if (absoluto <= radioPerfecto) {
    calidad = 'perfecto';
  } else if (absoluto <= radioBueno) {
    calidad = valor < 0 ? 'temprano' : 'tarde';
  } else {
    calidad = valor < 0 ? 'muy_temprano' : 'muy_tarde';
  }
  return { calidad, valorNormalizado: valor, radioPerfecto, radioBueno };
}

/**
 * Convierte la distancia actual a la bola en un valor de timing de golpeo.
 * Lejos del contacto ideal => negativo (temprano); demasiado cerca => positivo (tarde).
 */
export function valorTimingGolpe(distancia: number): number {
  const escala = TIMING_GOLPE.ESCALA_DISTANCIA;
  if (escala <= 0) return 0;
  return limitar((TIMING_GOLPE.DISTANCIA_IDEAL - distancia) / escala, -1, 1);
}

/**
 * Convierte el tiempo transcurrido desde el lanzamiento en un valor de timing de saque.
 */
export function valorTimingSaque(tiempoTosquista: number): number {
  const escala = SAQUE.ESCALA_TIEMPO;
  if (escala <= 0) return 0;
  return limitar((tiempoTosquista - SAQUE.TIEMPO_APEX) / escala, -1, 1);
}

export function valorRepresentativoTiming(calidad: TimingQuality): number {
  return TIMING_GOLPE.VALOR_REPRESENTATIVO[calidad];
}
