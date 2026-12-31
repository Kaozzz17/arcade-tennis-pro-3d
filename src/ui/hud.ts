import type { TennisMatch } from '../engine/partido';
import type { CameraMode } from '../types/game';

export interface HudCallbacks {
  onToggleCamera: () => void;
  onToggleMute: () => void;
  onChallenge: () => void;
  onPause: () => void;
}

export interface HudUpdateOptions {
  muted: boolean;
  camera: CameraMode;
  mandoConectado: boolean;
  nombreMando: string;
}

type AvisoSink = (
  titulo: string,
  sub: string,
  tono: 'lime' | 'danger' | 'cyan' | 'gold',
  duracion: number,
) => void;

/**
 * HUD DOM mínimo: botones de acción y estado del mando.
 * El marcador, medidores, redondel de saque, técnicas y avisos se dibujan en el canvas 2D.
 */
export class MatchHUD {
  private readonly root: HTMLElement;
  private built = false;
  private botonRetar: HTMLButtonElement | null = null;
  private botonCamara: HTMLButtonElement | null = null;
  private botonAudio: HTMLButtonElement | null = null;
  private botonPausa: HTMLButtonElement | null = null;
  private estadoMando: HTMLElement | null = null;
  private callbacks: HudCallbacks | null = null;
  private avisoSink: AvisoSink | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
  }

  conectarAvisos(sink: AvisoSink): void {
    this.avisoSink = sink;
  }

  mount(callbacks: HudCallbacks): void {
    this.callbacks = callbacks;
    this.root.innerHTML = `
      <div class="hud-mando-pill" data-ref="mando" aria-live="polite">
        <span class="hud-mando-luz"></span><span data-ref="mandoTexto">Buscando mando…</span>
      </div>
      <div class="hud-botones">
        <button type="button" class="hud-mini-btn" data-ref="retar" title="Ojo de Halcón (C)">C · Ojo de Halcón</button>
        <button type="button" class="hud-mini-btn" data-ref="camara" title="Cambiar cámara (V)">V · Cámara</button>
        <button type="button" class="hud-mini-btn" data-ref="audio" title="Silenciar (M)">M · Audio</button>
        <button type="button" class="hud-mini-btn" data-ref="pausa" title="Pausa (Esc)">ESC · Pausa</button>
      </div>
    `;
    this.estadoMando = this.root.querySelector('[data-ref="mando"]');
    this.botonRetar = this.root.querySelector('[data-ref="retar"]');
    this.botonCamara = this.root.querySelector('[data-ref="camara"]');
    this.botonAudio = this.root.querySelector('[data-ref="audio"]');
    this.botonPausa = this.root.querySelector('[data-ref="pausa"]');
    this.botonRetar?.addEventListener('click', () => this.callbacks?.onChallenge());
    this.botonCamara?.addEventListener('click', () => this.callbacks?.onToggleCamera());
    this.botonAudio?.addEventListener('click', () => this.callbacks?.onToggleMute());
    this.botonPausa?.addEventListener('click', () => this.callbacks?.onPause());
    this.built = true;
  }

  hide(): void {
    this.root.classList.add('hidden');
  }

  show(): void {
    if (!this.built) return;
    this.root.classList.remove('hidden');
  }

  /** Los avisos grandes se pintan en el canvas 2D para integrarse con la pista. */
  showCallout(
    titulo: string,
    sub: string,
    tono: 'lime' | 'danger' | 'cyan' | 'gold' = 'lime',
    duracion = 1.3,
  ): void {
    this.avisoSink?.(titulo, sub, tono, duracion);
  }

  update(_partido: TennisMatch, _dt: number, opts: HudUpdateOptions): void {
    if (!this.built) return;
    if (this.botonCamara) {
      const etiqueta: Record<CameraMode, string> = {
        pro: 'Pro',
        broadcast: 'Broadcast',
        low: 'Baja',
      };
      this.botonCamara.textContent = `V · ${etiqueta[opts.camera]}`;
    }
    if (this.botonAudio) {
      this.botonAudio.textContent = opts.muted ? 'M · Silencio' : 'M · Audio';
    }
    if (this.estadoMando) {
      const texto = this.estadoMando.querySelector('[data-ref="mandoTexto"]');
      this.estadoMando.classList.toggle('conectado', opts.mandoConectado);
      if (texto) {
        texto.textContent = opts.mandoConectado
          ? `Mando conectado · ${opts.nombreMando.slice(0, 26)}`
          : 'Mando desconectado (pulsa un botón para activarlo)';
      }
    }
  }
}
