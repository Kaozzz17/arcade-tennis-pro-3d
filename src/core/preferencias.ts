export const PREFERENCIAS_KEY = 'arcade_tennis_preferencias_v1';

export type AccionTeclado =
  | 'arriba'
  | 'abajo'
  | 'izquierda'
  | 'derecha'
  | 'sprint'
  | 'plano'
  | 'liftado'
  | 'cortado'
  | 'globo'
  | 'passing'
  | 'especial'
  | 'estirada'
  | 'orden'
  | 'camara'
  | 'halcon'
  | 'pausa';

export interface PreferenciasJuego {
  crt: boolean;
  textoGrande: boolean;
  daltonico: boolean;
  sinTemblor: boolean;
  sinDestellos: boolean;
  ayudas: boolean;
  tactil: boolean;
  musicaVol: number;
  teclas: Record<AccionTeclado, string>;
  cintaColor: string;
  raquetaColor: string;
  zapatillaColor: string;
}

export const TECLAS_POR_DEFECTO: Record<AccionTeclado, string> = {
  arriba: 'KeyW',
  abajo: 'KeyS',
  izquierda: 'KeyA',
  derecha: 'KeyD',
  sprint: 'ShiftLeft',
  plano: 'KeyJ',
  liftado: 'KeyK',
  cortado: 'KeyU',
  globo: 'KeyL',
  passing: 'KeyI',
  especial: 'Space',
  estirada: 'KeyE',
  orden: 'KeyQ',
  camara: 'KeyV',
  halcon: 'KeyC',
  pausa: 'Escape',
};

export const ETIQUETAS_ACCION: Record<AccionTeclado, string> = {
  arriba: 'Mover arriba',
  abajo: 'Mover abajo',
  izquierda: 'Mover izquierda',
  derecha: 'Mover derecha',
  sprint: 'Esprintar',
  plano: 'Golpe plano (mantener/soltar)',
  liftado: 'Golpe liftado',
  cortado: 'Golpe cortado',
  globo: 'Globo',
  passing: 'Passing',
  especial: 'Técnica / confirmar',
  estirada: 'Estirada',
  orden: 'Orden de dobles / saque-volea',
  camara: 'Cambiar cámara',
  halcon: 'Ojo de Halcón',
  pausa: 'Pausa',
};

export function preferenciasPorDefecto(): PreferenciasJuego {
  return {
    crt: false,
    textoGrande: false,
    daltonico: false,
    sinTemblor: false,
    sinDestellos: false,
    ayudas: true,
    tactil: false,
    musicaVol: 0.35,
    teclas: { ...TECLAS_POR_DEFECTO },
    cintaColor: '#d6fe00',
    raquetaColor: '#d6fe00',
    zapatillaColor: '#f8fafc',
  };
}

export function cargarPreferencias(): PreferenciasJuego {
  const base = preferenciasPorDefecto();
  try {
    const raw = localStorage.getItem(PREFERENCIAS_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<PreferenciasJuego>;
    const teclas = { ...base.teclas };
    if (parsed.teclas && typeof parsed.teclas === 'object') {
      for (const key of Object.keys(teclas) as AccionTeclado[]) {
        const val = (parsed.teclas as Record<string, unknown>)[key];
        if (typeof val === 'string' && val.length > 0) teclas[key] = val;
      }
    }
    return {
      crt: Boolean(parsed.crt),
      textoGrande: Boolean(parsed.textoGrande),
      daltonico: Boolean(parsed.daltonico),
      sinTemblor: Boolean(parsed.sinTemblor),
      sinDestellos: Boolean(parsed.sinDestellos),
      ayudas: parsed.ayudas !== false,
      tactil: Boolean(parsed.tactil),
      musicaVol:
        typeof parsed.musicaVol === 'number' && Number.isFinite(parsed.musicaVol)
          ? Math.max(0, Math.min(1, parsed.musicaVol))
          : base.musicaVol,
      teclas,
      cintaColor: typeof parsed.cintaColor === 'string' ? parsed.cintaColor : base.cintaColor,
      raquetaColor:
        typeof parsed.raquetaColor === 'string' ? parsed.raquetaColor : base.raquetaColor,
      zapatillaColor:
        typeof parsed.zapatillaColor === 'string' ? parsed.zapatillaColor : base.zapatillaColor,
    };
  } catch {
    return base;
  }
}

export function guardarPreferencias(prefs: PreferenciasJuego): void {
  try {
    localStorage.setItem(PREFERENCIAS_KEY, JSON.stringify(prefs));
  } catch {
    // almacenamiento no disponible
  }
}

/** Aplica las clases de accesibilidad/estilo al documento. */
export function aplicarPreferenciasDom(prefs: PreferenciasJuego): void {
  if (typeof document === 'undefined') return;
  const body = document.body;
  body.classList.toggle('crt-on', prefs.crt);
  body.classList.toggle('texto-grande', prefs.textoGrande);
  body.classList.toggle('modo-daltonico', prefs.daltonico);
  body.classList.toggle('sin-movimiento', prefs.sinTemblor || prefs.sinDestellos);
}

/** Acepta las teclas alternativas históricas (flechas) sin perder el mapeo por defecto. */
export function teclasConAlternativas(accion: AccionTeclado, codigo: string): readonly string[] {
  if (accion === 'arriba') return [codigo, 'ArrowUp'];
  if (accion === 'abajo') return [codigo, 'ArrowDown'];
  if (accion === 'izquierda') return [codigo, 'ArrowLeft'];
  if (accion === 'derecha') return [codigo, 'ArrowRight'];
  if (accion === 'sprint') return [codigo, 'ShiftRight'];
  return [codigo];
}
