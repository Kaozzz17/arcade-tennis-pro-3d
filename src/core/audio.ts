import type { ShotType, SurfaceId, TimingQuality } from '../types/game';

/**
 * Interfaz preparada para acoplar un motor de audio con samples CC0 (ej. Howler.js)
 * sin modificar el resto del juego.
 */
export interface AudioBackendAdapter {
  playHit(shot: ShotType, quality: TimingQuality, power: number): void;
  playBounce(surface: SurfaceId, speed: number): void;
  playNet(): void;
  playCall(type: 'in' | 'out' | 'ace' | 'win' | 'lose' | 'whistle'): void;
  playCrowdReaction(intensity: number): void;
  playUiClick(kind: 'click' | 'hover' | 'confirm' | 'error'): void;
  setVolumes(master: number, sfx: number, crowd: number, ui: number, muted: boolean): void;
}

export type EscenaMusica = 'menu' | 'partido' | 'decisivo' | 'historia';

/** Patrón de 16 pasos (nota MIDI, 0 = silencio) y bajo por compás. */
const PATRONES_MUSICA: Record<
  EscenaMusica,
  { melodia: readonly number[]; bajo: readonly number[]; intervaloMs: number; onda: OscillatorType }
> = {
  menu: {
    melodia: [76, 0, 79, 0, 83, 0, 79, 0, 74, 0, 78, 0, 81, 0, 78, 0],
    bajo: [52, 0, 0, 0, 57, 0, 0, 0, 50, 0, 0, 0, 55, 0, 0, 0],
    intervaloMs: 165,
    onda: 'triangle',
  },
  partido: {
    melodia: [69, 72, 76, 72, 74, 76, 79, 76, 67, 71, 74, 71, 72, 74, 76, 74],
    bajo: [45, 0, 45, 0, 50, 0, 50, 0, 43, 0, 43, 0, 48, 0, 48, 0],
    intervaloMs: 125,
    onda: 'square',
  },
  decisivo: {
    melodia: [81, 81, 84, 81, 83, 81, 79, 81, 80, 80, 83, 80, 84, 86, 88, 86],
    bajo: [57, 57, 0, 57, 55, 55, 0, 55, 53, 53, 0, 53, 55, 55, 57, 57],
    intervaloMs: 105,
    onda: 'square',
  },
  historia: {
    melodia: [74, 0, 77, 76, 74, 0, 69, 0, 72, 0, 76, 74, 72, 0, 67, 0],
    bajo: [50, 0, 0, 0, 0, 0, 45, 0, 48, 0, 0, 0, 0, 0, 43, 0],
    intervaloMs: 185,
    onda: 'triangle',
  },
};

function frecuenciaMidi(nota: number): number {
  return 440 * Math.pow(2, (nota - 69) / 12);
}

export class ProceduralAudioEngine implements AudioBackendAdapter {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private crowdGain: GainNode | null = null;
  private uiGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private externalAdapter: AudioBackendAdapter | null = null;
  private menuTimer: ReturnType<typeof setInterval> | null = null;
  private menuEscena: EscenaMusica | null = null;
  private menuPaso = 0;
  private musicVol = 0.35;

  private masterVol = 0.72;
  private sfxVol = 0.85;
  private crowdVol = 0.55;
  private uiVol = 0.6;
  private muted = false;

  attachExternalAdapter(adapter: AudioBackendAdapter | null): void {
    this.externalAdapter = adapter;
    adapter?.setVolumes(this.masterVol, this.sfxVol, this.crowdVol, this.uiVol, this.muted);
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      this.ctx = new AudioCtor();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.crowdGain = this.ctx.createGain();
      this.uiGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();

      this.sfxGain.connect(this.masterGain);
      this.crowdGain.connect(this.masterGain);
      this.uiGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      const sampleRate = this.ctx.sampleRate;
      const len = sampleRate * 1.5;
      const buf = this.ctx.createBuffer(1, len, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
    if (this.menuEscena && this.menuTimer === null) this.iniciarSecuenciador();
  }

  /** Volumen independiente de la música chiptune (0..1). */
  setMusicVolume(vol: number): void {
    this.musicVol = Math.max(0, Math.min(1, Number.isFinite(vol) ? vol : 0.35));
    this.applyVolumes();
  }

  /** Cambia la pista chiptune procedural según el contexto (menú, partido, decisivo, historia). */
  startMusic(escena: EscenaMusica): void {
    if (this.menuEscena === escena && this.menuTimer !== null) return;
    this.menuEscena = escena;
    this.menuPaso = 0;
    if (this.menuTimer !== null) {
      clearInterval(this.menuTimer);
      this.menuTimer = null;
    }
    if (this.ctx) this.iniciarSecuenciador();
  }

  stopMusic(): void {
    this.menuEscena = null;
    if (this.menuTimer !== null) {
      clearInterval(this.menuTimer);
      this.menuTimer = null;
    }
  }

  private iniciarSecuenciador(): void {
    if (!this.menuEscena || !this.ctx || this.menuTimer !== null) return;
    const patron = PATRONES_MUSICA[this.menuEscena];
    this.menuTimer = setInterval(() => this.tocarPasoMusical(), patron.intervaloMs);
    this.tocarPasoMusical();
  }

  private tocarPasoMusical(): void {
    if (!this.ctx || !this.musicGain || !this.menuEscena || this.muted) return;
    const patron = PATRONES_MUSICA[this.menuEscena];
    const paso = this.menuPaso % 16;
    this.menuPaso += 1;
    const ahora = this.ctx.currentTime + 0.02;
    const nota = patron.melodia[paso] ?? 0;
    if (nota > 0) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = patron.onda;
      osc.frequency.setValueAtTime(frecuenciaMidi(nota), ahora);
      g.gain.setValueAtTime(0.001, ahora);
      g.gain.linearRampToValueAtTime(0.085, ahora + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, ahora + 0.16);
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(ahora);
      osc.stop(ahora + 0.18);
    }
    const bajo = patron.bajo[paso] ?? 0;
    if (bajo > 0) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(frecuenciaMidi(bajo), ahora);
      g.gain.setValueAtTime(0.001, ahora);
      g.gain.linearRampToValueAtTime(0.11, ahora + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, ahora + 0.22);
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(ahora);
      osc.stop(ahora + 0.24);
    }
    // Percusión chip muy suave en los tiempos fuertes.
    if (this.menuEscena !== 'menu' && this.menuEscena !== 'historia' && paso % 4 === 0) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(paso % 8 === 0 ? 120 : 72, ahora);
      osc.frequency.exponentialRampToValueAtTime(42, ahora + 0.08);
      g.gain.setValueAtTime(0.12, ahora);
      g.gain.exponentialRampToValueAtTime(0.001, ahora + 0.09);
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(ahora);
      osc.stop(ahora + 0.1);
    }
  }

  setVolumes(master: number, sfx: number, crowd: number, ui: number, muted: boolean): void {
    this.masterVol = Math.max(0, Math.min(1, Number.isFinite(master) ? master : 0.7));
    this.sfxVol = Math.max(0, Math.min(1, Number.isFinite(sfx) ? sfx : 0.8));
    this.crowdVol = Math.max(0, Math.min(1, Number.isFinite(crowd) ? crowd : 0.55));
    this.uiVol = Math.max(0, Math.min(1, Number.isFinite(ui) ? ui : 0.6));
    this.muted = Boolean(muted);
    this.applyVolumes();
    this.externalAdapter?.setVolumes(
      this.masterVol,
      this.sfxVol,
      this.crowdVol,
      this.uiVol,
      this.muted,
    );
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.crowdGain || !this.uiGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVol, now, 0.02);
    this.sfxGain.gain.setTargetAtTime(this.sfxVol, now, 0.02);
    this.crowdGain.gain.setTargetAtTime(this.crowdVol, now, 0.02);
    this.uiGain.gain.setTargetAtTime(this.uiVol, now, 0.02);
    this.musicGain?.gain.setTargetAtTime(this.musicVol * 0.55, now, 0.04);
  }

  playHit(shot: ShotType, quality: TimingQuality, power = 0.8): void {
    this.externalAdapter?.playHit(shot, quality, power);
    if (!this.ctx || !this.sfxGain || this.muted) return;

    const now = this.ctx.currentTime;
    const p = Math.max(0.3, Math.min(1.4, power));
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    const baseFreq =
      shot === 'smash' || shot === 'special'
        ? 195
        : shot === 'drop' || shot === 'lob'
          ? 340
          : shot === 'slice'
            ? 290
            : 245;

    osc.type = shot === 'special' ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(baseFreq * (quality === 'perfecto' ? 1.24 : 1), now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.09);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(shot === 'special' ? 1900 : 1200, now);
    filter.Q.setValueAtTime(1.4, now);

    // Un golpe fallido suena más apagado; el perfecto, más seco y contundente.
    const factorCalidad =
      quality === 'perfecto' ? 1.18 : quality === 'temprano' || quality === 'tarde' ? 1 : 0.72;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.34 * p * factorCalidad, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.12);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const nf = this.ctx.createBiquadFilter();
      nf.type = 'highpass';
      nf.frequency.setValueAtTime(shot === 'slice' ? 2400 : 1500, now);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.16 * p, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + (shot === 'slice' ? 0.12 : 0.06));
      n.connect(nf);
      nf.connect(ng);
      ng.connect(this.sfxGain);
      n.start(now);
      n.stop(now + 0.13);
    }

    // Cuerpo grave del impacto: da pegada a planos, smashes y especiales.
    const cuerpo = this.ctx.createOscillator();
    const cuerpoGain = this.ctx.createGain();
    cuerpo.type = 'sine';
    cuerpo.frequency.setValueAtTime(shot === 'smash' || shot === 'special' ? 110 : 86, now);
    cuerpo.frequency.exponentialRampToValueAtTime(42, now + 0.13);
    const fuerzaCuerpo =
      shot === 'smash' || shot === 'special' ? 0.42 * p : shot === 'drop' ? 0.06 : 0.2 * p;
    cuerpoGain.gain.setValueAtTime(0.001, now);
    cuerpoGain.gain.linearRampToValueAtTime(fuerzaCuerpo, now + 0.006);
    cuerpoGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    cuerpo.connect(cuerpoGain);
    cuerpoGain.connect(this.sfxGain);
    cuerpo.start(now);
    cuerpo.stop(now + 0.16);

    if (quality === 'perfecto' || shot === 'special') {
      const chime = this.ctx.createOscillator();
      const cg = this.ctx.createGain();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(shot === 'special' ? 740 : 620, now);
      chime.frequency.exponentialRampToValueAtTime(shot === 'special' ? 1180 : 940, now + 0.12);
      cg.gain.setValueAtTime(0.12, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      chime.connect(cg);
      cg.connect(this.sfxGain);
      chime.start(now);
      chime.stop(now + 0.19);
    } else if (quality === 'muy_temprano' || quality === 'muy_tarde') {
      // "Flub" apagado y disonante para un fallo de timing claro.
      const off = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      off.type = 'sawtooth';
      off.frequency.setValueAtTime(165, now);
      off.frequency.exponentialRampToValueAtTime(72, now + 0.14);
      og.gain.setValueAtTime(0.14 * p, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      off.connect(og);
      og.connect(this.sfxGain);
      off.start(now);
      off.stop(now + 0.17);
    }
  }

  playBounce(surface: SurfaceId, speed = 12): void {
    this.externalAdapter?.playBounce(surface, speed);
    if (!this.ctx || !this.sfxGain || this.muted) return;

    const now = this.ctx.currentTime;
    const amp = Math.max(0.08, Math.min(0.28, speed / 55));
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    const startFreq = surface === 'dura' ? 185 : surface === 'tierra' ? 132 : 112;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.065);
    gain.gain.setValueAtTime(amp, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playNet(): void {
    this.externalAdapter?.playNet();
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(620, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    n.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    n.start(now);
    n.stop(now + 0.15);
  }

  playCall(type: 'in' | 'out' | 'ace' | 'win' | 'lose' | 'whistle'): void {
    this.externalAdapter?.playCall(type);
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes: number[] =
      type === 'ace'
        ? [523, 659, 784]
        : type === 'win'
          ? [523, 659, 784, 1046]
          : type === 'lose'
            ? [320, 260, 200]
            : type === 'out'
              ? [280, 210]
              : type === 'in'
                ? [580, 720]
                : [880];

    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type === 'out' || type === 'lose' ? 'sawtooth' : 'triangle';
      const t = now + idx * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  playCrowdReaction(intensity = 0.6): void {
    this.externalAdapter?.playCrowdReaction(intensity);
    if (!this.ctx || !this.crowdGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const level = Math.max(0.1, Math.min(1, intensity));
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(750 + level * 420, now);
    f.Q.setValueAtTime(0.85, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24 * level, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.55 + level * 0.75);
    n.connect(f);
    f.connect(g);
    g.connect(this.crowdGain);
    n.start(now);
    n.stop(now + 1.35);
  }

  /** Chirrido de zapatillas al frenar/cambiar de dirección (sprint o slide). */
  playSqueak(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(1800, now);
    f.Q.setValueAtTime(6, now);
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(1240, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.16);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.06, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  /** Fanfarria sintetizada al activar una técnica arcade. */
  playTechnique(elemento: 'fuego' | 'bosque' | 'viento'): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const base = elemento === 'fuego' ? 392 : elemento === 'bosque' ? 330 : 494;
    const ratios = elemento === 'fuego' ? [1, 1.26, 1.5, 2] : elemento === 'bosque' ? [1, 1.2, 1.5, 1.8] : [1, 1.5, 2, 2.5];
    ratios.forEach((ratio, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const t = now + idx * 0.055;
      osc.type = elemento === 'fuego' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(base * ratio, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.09, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.22);
    });
  }

  /** Golpe de choque de técnicas: tenso y metálico, victoria o derrota. */
  playClash(win: boolean): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = win ? [440, 660, 990] : [330, 220, 146];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const t = now + idx * 0.07;
      osc.type = win ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.13, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.27);
    });
  }

  playUiClick(kind: 'click' | 'hover' | 'confirm' | 'error' = 'click'): void {
    this.externalAdapter?.playUiClick(kind);
    if (!this.ctx || !this.uiGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const freq =
      kind === 'confirm' ? 760 : kind === 'error' ? 190 : kind === 'hover' ? 420 : 560;
    osc.type = kind === 'error' ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (kind === 'confirm') osc.frequency.exponentialRampToValueAtTime(980, now + 0.07);
    g.gain.setValueAtTime(kind === 'hover' ? 0.03 : 0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (kind === 'hover' ? 0.035 : 0.085));
    osc.connect(g);
    g.connect(this.uiGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }
}
