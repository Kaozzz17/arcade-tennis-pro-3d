/**
 * Flujo inmersivo alrededor del partido de carrera:
 *  - Antes: viaje → vestuario → calentamiento jugable → salida a pista → presentación del locutor.
 *  - Después: rueda de prensa (decisiones), portada de periódico, redes ficticias y repetición del mejor punto.
 */
import type { PortadaPeriodico, PostRedSocial } from '../career/inmersion';
import type { SurfaceId } from '../types/game';
import { reproducirReplay, type FotogramaReplay } from '../render/replay2d';

function escapar(v: string): string {
  return v
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface DatosPrePartido {
  torneo: string;
  rival: string;
  ronda: string;
  superficie: SurfaceId;
}

export interface AccionesPrePartido {
  onViajar: () => string;
  onCalentamiento: (calidad: number) => string;
  onListo: (calidad: number) => void;
  onCancelar: () => void;
  onSonido: (tipo: 'click' | 'confirm' | 'error' | 'win') => void;
}

type PasoPre = 'viaje' | 'vestuario' | 'calentamiento' | 'entrada' | 'presentacion';

/** Secuencia previa al partido de carrera con calentamiento jugable. */
export class SecuenciaPrePartido {
  private readonly root: HTMLElement;
  private readonly acciones: AccionesPrePartido;
  private activo = false;
  private paso: PasoPre = 'viaje';
  private datos: DatosPrePartido = { torneo: '', rival: '', ronda: '', superficie: 'dura' };
  private detalleViaje = '';
  private textoCalentamiento = '';
  private calidad = 0;
  private aciertos: Array<boolean | null> = [null, null, null];
  private intento = 0;
  private marcadorPos = 0.5;
  private rafCalentamiento = 0;
  private inicioIntento = 0;

  constructor(root: HTMLElement, acciones: AccionesPrePartido) {
    this.root = root;
    this.acciones = acciones;
  }

  get estaActivo(): boolean {
    return this.activo;
  }

  iniciar(datos: DatosPrePartido): void {
    this.datos = datos;
    this.activo = true;
    this.paso = 'viaje';
    this.detalleViaje = '';
    this.textoCalentamiento = '';
    this.calidad = 0;
    this.aciertos = [null, null, null];
    this.intento = 0;
    this.root.classList.add('activo');
    this.render();
  }

  cancelar(): void {
    if (!this.activo) return;
    this.detenerAnimacion();
    this.activo = false;
    this.root.classList.remove('activo');
    this.root.innerHTML = '';
    this.acciones.onCancelar();
  }

  /** Confirmación por teclado, clic o mando. */
  alConfirmar(): void {
    if (!this.activo) return;
    if (this.paso === 'calentamiento') {
      this.intentarCalentamiento();
      return;
    }
    const btn = this.root.querySelector<HTMLButtonElement>('[data-ref="pre-siguiente"]');
    btn?.click();
  }

  private detenerAnimacion(): void {
    if (this.rafCalentamiento) {
      cancelAnimationFrame(this.rafCalentamiento);
      this.rafCalentamiento = 0;
    }
  }

  private render(): void {
    this.detenerAnimacion();
    if (!this.activo) return;
    const d = this.datos;
    let contenido: string;
    if (this.paso === 'viaje') {
      contenido = `
        <div class="pre-icono">🚌</div>
        <div class="pre-eyebrow">ANTES DEL PARTIDO · VIAJE DE GIRA</div>
        <h2>Camino a ${escapar(d.torneo)}</h2>
        <p>${escapar(d.ronda)} ante <strong>${escapar(d.rival)}</strong> · superficie ${escapar(d.superficie.toUpperCase())}.</p>
        ${this.detalleViaje ? `<p class="pre-detalle">${escapar(this.detalleViaje)}</p>` : '<p class="pre-detalle">Prepara los billetes, la raqueta y la cabeza. El viaje forma parte del torneo.</p>'}
        <div class="pre-acciones">
          <button type="button" class="btn btn-primary btn-lg" data-ref="pre-siguiente">${this.detalleViaje ? 'Llegar al vestuario' : 'Iniciar viaje'}</button>
          <button type="button" class="btn btn-sm" data-ref="pre-cancelar">Cancelar</button>
        </div>`;
    } else if (this.paso === 'vestuario') {
      contenido = `
        <div class="pre-icono">🧢</div>
        <div class="pre-eyebrow">VESTUARIO</div>
        <h2>Últimos rituales</h2>
        <p>Venda el tobillo, comprueba el cordaje y escucha el murmullo del público tras la puerta. Tu entrenador Asiente con la cabeza.</p>
        <div class="pre-checklist">
          <span>✔ Raqueta restaurada por Nora</span>
          <span>✔ Botella y toalla</span>
          <span>✔ Mente en el siguiente punto</span>
        </div>
        <div class="pre-acciones">
          <button type="button" class="btn btn-primary btn-lg" data-ref="pre-siguiente">Salir a calentar</button>
        </div>`;
    } else if (this.paso === 'calentamiento') {
      contenido = `
        <div class="pre-eyebrow">CALENTAMIENTO JUGABLE · 3 GOLPEOS</div>
        <h2>Encuentra el ritmo</h2>
        <p>Pulsa <strong>ESPACIO</strong>, haz clic o pulsa <strong>A</strong> en el mando cuando la aguja cruce la zona verde.</p>
        <div class="cal-barra" data-ref="cal-barra">
          <div class="cal-zona"></div>
          <div class="cal-perfecto"></div>
          <div class="cal-aguja" data-ref="cal-aguja"></div>
        </div>
        <div class="cal-puntos">
          ${this.aciertos.map((a) => `<span class="cal-punto ${a === true ? 'ok' : a === false ? 'fallo' : ''}">${a === true ? '✔' : a === false ? '✕' : '•'}</span>`).join('')}
        </div>
        <p class="pre-detalle">${escapar(this.intento < 3 ? `Golpe ${this.intento + 1} de 3` : this.textoCalentamiento)}</p>
        <div class="pre-acciones">
          <button type="button" class="btn btn-sm" data-ref="pre-cancelar">Cancelar</button>
        </div>`;
    } else if (this.paso === 'entrada') {
      contenido = `
        <div class="pre-icono">🚪</div>
        <div class="pre-eyebrow">SALIDA A PISTA</div>
        <h2>La luz del estadio te ciega un instante</h2>
        <p>El rugido de la grada cae como una ola. ${escapar(d.torneo)} te espera.</p>
        <div class="pre-acciones">
          <button type="button" class="btn btn-primary btn-lg" data-ref="pre-siguiente">Entrar a la pista</button>
        </div>`;
    } else {
      contenido = `
        <div class="pre-icono">🎙</div>
        <div class="pre-eyebrow">PRESENTACIÓN DEL LOCUTOR</div>
        <h2>«¡Damas y caballeros!»</h2>
        <p class="pre-locutor">«...Directo desde ${escapar(d.torneo)}, ${escapar(d.ronda)} del torneo. A un lado de la red, ${escapar(d.rival)}. Al otro, el heredero de la raqueta rota. ¡Que empiece el espectáculo!»</p>
        <div class="pre-acciones">
          <button type="button" class="btn btn-primary btn-lg" data-ref="pre-siguiente">¡Que empiece el partido!</button>
        </div>`;
    }

    this.root.innerHTML = `
      <div class="pre-overlay">
        <div class="pre-panel">
          <div class="pre-pasos">
            ${(['viaje', 'vestuario', 'calentamiento', 'entrada', 'presentacion'] as PasoPre[])
              .map((p, i) => `<span class="${p === this.paso ? 'actual' : ''}">${i + 1}. ${p.toUpperCase()}</span>`)
              .join('<i>›</i>')}
          </div>
          ${contenido}
        </div>
      </div>`;

    this.root.querySelector('[data-ref="pre-cancelar"]')?.addEventListener('click', () => this.cancelar());
    this.root.querySelector('[data-ref="pre-siguiente"]')?.addEventListener('click', () => this.siguiente());
    if (this.paso === 'calentamiento') {
      this.iniciarAnimacionCalentamiento();
    }
  }

  private siguiente(): void {
    this.acciones.onSonido('click');
    if (this.paso === 'viaje') {
      if (!this.detalleViaje) {
        this.detalleViaje = this.acciones.onViajar();
        this.render();
        return;
      }
      this.paso = 'vestuario';
      this.render();
    } else if (this.paso === 'vestuario') {
      this.paso = 'calentamiento';
      this.intento = 0;
      this.aciertos = [null, null, null];
      this.render();
    } else if (this.paso === 'entrada') {
      this.paso = 'presentacion';
      this.render();
    } else if (this.paso === 'presentacion') {
      this.detenerAnimacion();
      this.activo = false;
      this.root.classList.remove('activo');
      this.root.innerHTML = '';
      this.acciones.onListo(this.calidad);
    }
  }

  private iniciarAnimacionCalentamiento(): void {
    const aguja = this.root.querySelector<HTMLElement>('[data-ref="cal-aguja"]');
    if (!aguja) return;
    this.inicioIntento = performance.now();
    const paso = (ahora: number): void => {
      if (!this.activo || this.paso !== 'calentamiento') return;
      const periodo = 1.15 - this.intento * 0.12;
      const t = ((ahora - this.inicioIntento) / 1000 / periodo) % 1;
      // Onda triangular 0→1→0.
      const pos = t < 0.5 ? t * 2 : 2 - t * 2;
      this.marcadorPos = pos;
      aguja.style.left = `${(pos * 100).toFixed(2)}%`;
      this.rafCalentamiento = requestAnimationFrame(paso);
    };
    this.rafCalentamiento = requestAnimationFrame(paso);
  }

  private intentarCalentamiento(): void {
    if (this.intento >= 3) return;
    const dist = Math.abs(this.marcadorPos - 0.5);
    const acierto = dist <= 0.12;
    this.aciertos[this.intento] = acierto;
    this.acciones.onSonido(acierto ? 'confirm' : 'error');
    this.intento += 1;
    if (this.intento >= 3) {
      const total = this.aciertos.filter((a) => a === true).length;
      this.calidad = total / 3;
      this.textoCalentamiento = this.acciones.onCalentamiento(this.calidad);
      this.detenerAnimacion();
      this.paso = 'entrada';
      this.render();
      return;
    }
    this.render();
  }
}

export interface DatosPostPartido {
  torneo: string;
  rival: string;
  marcador: string;
  won: boolean;
  esFinal: boolean;
  premio: number;
  portada: PortadaPeriodico;
  redes: PostRedSocial[];
  patrociniosCumplidos: string[];
  fotogramas: readonly FotogramaReplay[];
  superficie: SurfaceId;
}

export interface AccionesPostPartido {
  onResponderPrensa: (estilo: 'humilde' | 'seguro' | 'rebelde') => { titular: string; efecto: string } | null;
  onCerrar: () => void;
  onSonido: (tipo: 'click' | 'confirm' | 'error' | 'win') => void;
}

/** Panel posterior al partido: prensa, periódico, redes y repetición. */
export class PanelPostPartido {
  private readonly root: HTMLElement;
  private readonly acciones: AccionesPostPartido;
  private activo = false;
  private datos: DatosPostPartido | null = null;
  private respuestaPrensa: { titular: string; efecto: string } | null = null;
  private pararReplay: (() => void) | null = null;

  constructor(root: HTMLElement, acciones: AccionesPostPartido) {
    this.root = root;
    this.acciones = acciones;
  }

  get estaActivo(): boolean {
    return this.activo;
  }

  mostrar(datos: DatosPostPartido): void {
    this.detenerReplay();
    this.datos = datos;
    this.respuestaPrensa = null;
    this.activo = true;
    this.root.classList.add('activo');
    this.render();
  }

  cerrar(): void {
    this.detenerReplay();
    this.activo = false;
    this.datos = null;
    this.root.classList.remove('activo');
    this.root.innerHTML = '';
  }

  private detenerReplay(): void {
    this.pararReplay?.();
    this.pararReplay = null;
  }

  private render(): void {
    this.detenerReplay();
    const d = this.datos;
    if (!d) return;
    const veredictoClase = d.portada.veredicto === 'elogio' ? 'elogio' : d.portada.veredicto === 'critica' ? 'critica' : 'neutral';
    this.root.innerHTML = `
      <div class="post-overlay">
        <div class="post-panel">
          <div class="post-cabecera">
            <div>
              <div class="pre-eyebrow">DESPUÉS DEL PARTIDO · ${d.won ? 'VICTORIA' : 'DERROTA'}</div>
              <h2>${d.won ? '¡Gran partido!' : 'Cabeza alta'} · ${escapar(d.torneo)}</h2>
              <p>${escapar(d.rival)} · ${escapar(d.marcador)} · Premio: <strong>+${d.premio} €</strong>${
                d.patrociniosCumplidos.length > 0 ? ` · Patrocinios cumplidos: ${escapar(d.patrociniosCumplidos.join(', '))}` : ''
              }</p>
            </div>
            <button type="button" class="btn btn-primary btn-lg" data-ref="post-cerrar">Continuar ▶</button>
          </div>
          <div class="post-grid">
            <section class="post-card post-periodico ${veredictoClase}">
              <div class="post-card-titulo">PORTADA DEL PERIÓDICO</div>
              <div class="periodico-cabecera">EL DIARIO DEL TENIS · SEMANA ${d.portada.semana}</div>
              <h3>${escapar(d.portada.titular)}</h3>
              <p>${escapar(d.portada.sumario)}</p>
              <div class="periodico-sello ${veredictoClase}">${d.portada.veredicto.toUpperCase()}</div>
            </section>
            <section class="post-card">
              <div class="post-card-titulo">REDES SOCIALES · #ELÚLTIMOSET</div>
              <div class="redes-lista">
                ${d.redes
                  .map(
                    (r) => `
                  <div class="red-post ${r.tono}">
                    <strong>${escapar(r.usuario)}</strong>
                    <p>${escapar(r.texto)}</p>
                    <small>♥ ${r.likes} · ${r.tono === 'fan' ? 'afición' : r.tono === 'prensa' ? 'prensa' : r.tono === 'rival' ? 'rival' : 'opinión'}</small>
                  </div>`,
                  )
                  .join('')}
              </div>
            </section>
            <section class="post-card">
              <div class="post-card-titulo">RUEDA DE PRENSA</div>
              ${
                this.respuestaPrensa
                  ? `<div class="prensa-resultado">
                      <div class="prensa-titular">«${escapar(this.respuestaPrensa.titular.replace(/^«|»$/g, ''))}»</div>
                      <p>${escapar(this.respuestaPrensa.efecto)}</p>
                      <small>Mañana en portada. Tus palabras ya corren por el circuito.</small>
                    </div>`
                  : `<p class="post-intro">Los periodistas te rodean. ¿Qué respondes?</p>
                     <div class="prensa-opciones">
                       <button type="button" class="prensa-btn" data-prensa="humilde"><strong>Humilde</strong><span>«El equipo y el club son los protagonistas»</span></button>
                       <button type="button" class="prensa-btn" data-prensa="seguro"><strong>Seguro</strong><span>«He venido a ganar, no a participar»</span></button>
                       <button type="button" class="prensa-btn" data-prensa="rebelde"><strong>Rebelde</strong><span>«Que se preparen: voy a por todos»</span></button>
                     </div>`
              }
            </section>
            <section class="post-card">
              <div class="post-card-titulo">REPETICIÓN DEL MEJOR PUNTO</div>
              <canvas class="post-replay" data-ref="post-replay" aria-label="Repetición del mejor punto"></canvas>
              <p class="post-intro">${d.fotogramas.length > 3 ? 'Grabación del punto más disputado del partido.' : 'No hubo un punto lo bastante largo para la repetición.'}</p>
            </section>
          </div>
        </div>
      </div>`;

    this.root.querySelector('[data-ref="post-cerrar"]')?.addEventListener('click', () => {
      this.acciones.onSonido('confirm');
      this.cerrar();
      this.acciones.onCerrar();
    });
    this.root.querySelectorAll<HTMLElement>('[data-prensa]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const estilo = btn.dataset.prensa;
        if (estilo !== 'humilde' && estilo !== 'seguro' && estilo !== 'rebelde') return;
        const res = this.acciones.onResponderPrensa(estilo);
        if (res) {
          this.respuestaPrensa = res;
          this.acciones.onSonido('confirm');
          this.render();
        }
      });
    });
    const canvas = this.root.querySelector<HTMLCanvasElement>('[data-ref="post-replay"]');
    if (canvas && d.fotogramas.length > 3) {
      this.pararReplay = reproducirReplay(canvas, d.fotogramas, d.superficie);
    }
  }
}
