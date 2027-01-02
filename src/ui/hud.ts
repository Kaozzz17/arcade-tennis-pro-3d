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
 * HUD DOM mínimo: botones de acción táctiles y ayuda de controles pointer.
 * El marcador, medidores, redondel de saque, técnicas y avisos se dibujan en el canvas 2D.
 */
export class MatchHUD {
  private readonly root: HTMLElement;
  private built = false;
  private botonAudio: HTMLButtonElement | null = null;
  private botonPausa: HTMLButtonElement | null = null;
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
      <div class="hud-botones">
        <button type="button" class="hud-mini-btn" data-ref="audio" title="Silenciar (M)">Audio</button>
        <button type="button" class="hud-mini-btn" data-ref="pausa" title="Pausa o salir (Esc)">Pausa</button>
      </div>
    `;
    this.botonAudio = this.root.querySelector('[data-ref="audio"]');
    this.botonPausa = this.root.querySelector('[data-ref="pausa"]');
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
    if (this.botonAudio) {
      this.botonAudio.textContent = opts.muted ? 'Silencio' : 'Audio';
    }
  }
}
