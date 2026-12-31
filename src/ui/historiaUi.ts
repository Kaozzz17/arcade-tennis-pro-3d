/**
 * Interfaz del Modo Historia "EL ÚLTIMO SET":
 * portada/selector de capítulos, diálogos con retratos pixel art procedurales,
 * decisiones, misiones secundarias, partidos contra jefes y finales alternativos.
 */
import {
  CAPITULOS,
  FINALES,
  PERSONAJES,
  aplicarDecision,
  avanzarEscena,
  completarMisionSecundaria,
  crearEstadoHistoria,
  misionesDelCapitulo,
  obtenerEscena,
  resolverDerrota,
  resolverFinal,
  type EscenaHistoria,
  type EstadoHistoria,
  type Gesto,
  type LineaDialogo,
  type PartidoHistoria,
} from '../story/historia';
import { retratoDataUrl } from './retratos';

export interface AccionesHistoria {
  onIniciarPartido: (partido: PartidoHistoria, escena: EscenaHistoria) => void;
  onEstadoActualizado: (estado: EstadoHistoria) => void;
  onPasarACarrera: (estado: EstadoHistoria) => void;
  onSalir: () => void;
  onSonido: (tipo: 'click' | 'confirm' | 'error' | 'win') => void;
}

type ModoHistoria = 'portada' | 'escena' | 'final';

const GESTO_POR_DEFECTO: Record<string, Gesto> = {
  bruna: 'serio',
  mateo: 'feliz',
  kaito: 'serio',
  akira: 'neutral',
  vulkan: 'serio',
  leyenda: 'serio',
  narrador: 'neutral',
  tu: 'neutral',
  nora: 'feliz',
  prensa: 'neutral',
};

export class ControladorHistoria {
  private readonly root: HTMLElement;
  private readonly acciones: AccionesHistoria;
  private estado: EstadoHistoria | null = null;
  private abierto = false;
  private modo: ModoHistoria = 'portada';
  private indiceLinea = 0;
  private textoMostrado = '';
  private lineaCompleta = false;
  private respuestaActual: string | null = null;
  private decisionResuelta = false;
  private esperandoPartido = false;
  private tipoTimer: number | null = null;
  private mensajeMision: string | null = null;
  private nombreBorrador = 'ALEX VEGA';

  constructor(root: HTMLElement, acciones: AccionesHistoria, estadoInicial: EstadoHistoria | null) {
    this.root = root;
    this.acciones = acciones;
    this.estado = estadoInicial;
    this.nombreBorrador = estadoInicial?.nombreJugador ?? 'ALEX VEGA';
    window.addEventListener('keydown', this.alTeclado);
  }

  get estaAbierto(): boolean {
    return this.abierto;
  }

  getEstado(): EstadoHistoria | null {
    return this.estado;
  }

  abrir(): void {
    this.abierto = true;
    this.modo = this.estado ? (this.estado.flags.historia_completa ? 'final' : 'escena') : 'portada';
    if (this.modo === 'escena' && this.estado) this.cargarEscena();
    else if (this.modo === 'final' && this.estado) this.irAFinal();
    else this.renderPortada();
    this.root.classList.add('activo');
  }

  cerrar(): void {
    this.abierto = false;
    this.detenerTimer();
    this.root.classList.remove('activo');
    this.root.innerHTML = '';
  }

  private actualizarEstado(nuevo: EstadoHistoria): void {
    this.estado = nuevo;
    this.acciones.onEstadoActualizado(nuevo);
  }

  /* ==================== PORTADA ==================== */

  private renderPortada(): void {
    this.detenerTimer();
    const e = this.estado;
    const capActual = e ? CAPITULOS.find((c) => c.numero === Math.min(5, e.capitulo)) : null;
    const capitulosHtml = CAPITULOS.map((c) => {
      const desbloqueado =
        c.numero === 1 || (e ? e.capitulo >= c.numero || Boolean(e.flags[`cap${c.numero - 1}_completo`]) : false);
      const actual = e?.capitulo === c.numero && !e.flags.historia_completa;
      return `
        <button type="button" class="hist-cap ${desbloqueado ? '' : 'bloqueado'} ${actual ? 'actual' : ''}"
          data-accion="capitulo" data-cap="${c.numero}" ${desbloqueado ? '' : 'disabled'}>
          <span class="hist-cap-num">CAP. ${c.numero}</span>
          <strong>${c.titulo}</strong>
          <small>${desbloqueado ? c.subtitulo : 'Bloqueado · completa el capítulo anterior'}</small>
        </button>
      `;
    }).join('');

    this.root.innerHTML = `
      <div class="hist-portada hist-fondo-estadio">
        <div class="hist-portada-panel">
          <div class="hist-eyebrow">MODO HISTORIA · 5 CAPÍTULOS · FINALES ALTERNATIVOS</div>
          <h1 class="hist-titulo">EL ÚLTIMO <span>SET</span></h1>
          <p class="hist-sinopsis">
            Un joven hereda la raqueta rota de una leyenda que desapareció en plena final.
            El club de barrio va a cerrar y solo un gran torneo puede salvarlo.
          </p>
          ${
            e
              ? `<div class="hist-continuar">
                  <div class="hist-continuar-info">
                    <strong>${escapar(e.nombreJugador)}</strong>
                    <span>Capítulo ${e.capitulo} · ${capActual?.titulo ?? ''}</span>
                    <span>Equipo: ${e.equipo.length > 0 ? e.equipo.map((m) => escapar(PERSONAJES[m].nombre)).join(' · ') : 'aún sin reclutas'}</span>
                  </div>
                  <button type="button" class="btn btn-primary btn-lg" data-accion="continuar">
                    ${e.flags.historia_completa ? 'Ver final y pasar a Carrera' : 'Continuar historia'}
                  </button>
                </div>`
              : `<div class="hist-nuevo">
                  <label for="hist-nombre">Nombre del protagonista</label>
                  <input id="hist-nombre" class="hist-input" maxlength="24" value="${escapar(this.nombreBorrador)}" placeholder="ALEX VEGA" />
                  <button type="button" class="btn btn-primary btn-lg" data-accion="empezar">Comenzar historia</button>
                </div>`
          }
          <div class="hist-capitulos">${capitulosHtml}</div>
          <div class="hist-portada-pie">
            ${e ? '<button type="button" class="btn btn-sm" data-accion="reiniciar">Nueva partida</button>' : ''}
            <button type="button" class="btn btn-sm" data-accion="salir">Volver al menú</button>
          </div>
        </div>
      </div>
    `;
    this.bindPortada();
  }

  private bindPortada(): void {
    const input = this.root.querySelector<HTMLInputElement>('#hist-nombre');
    input?.addEventListener('input', () => {
      this.nombreBorrador = input.value;
    });
    this.root.querySelectorAll<HTMLElement>('[data-accion]').forEach((el) => {
      el.addEventListener('click', () => {
        const accion = el.dataset.accion;
        if (accion === 'empezar') {
          this.acciones.onSonido('confirm');
          this.actualizarEstado(crearEstadoHistoria(this.nombreBorrador));
          this.modo = 'escena';
          this.cargarEscena();
        } else if (accion === 'continuar') {
          this.acciones.onSonido('confirm');
          if (this.estado?.flags.historia_completa) {
            this.modo = 'final';
            this.irAFinal();
          } else {
            this.modo = 'escena';
            this.cargarEscena();
          }
        } else if (accion === 'capitulo') {
          const cap = Number(el.dataset.cap ?? '1');
          if (!this.estado) return;
          const info = CAPITULOS.find((c) => c.numero === cap);
          if (!info) return;
          this.acciones.onSonido('confirm');
          this.actualizarEstado({ ...this.estado, capitulo: cap, escenaId: info.inicio });
          this.modo = 'escena';
          this.cargarEscena();
        } else if (accion === 'reiniciar') {
          this.estado = null;
          this.acciones.onSonido('click');
          this.renderPortada();
        } else if (accion === 'salir') {
          this.acciones.onSonido('click');
          this.cerrar();
          this.acciones.onSalir();
        }
      });
    });
  }

  /* ==================== ESCENA ==================== */

  private cargarEscena(): void {
    if (!this.estado) return;
    this.detenerTimer();
    this.indiceLinea = 0;
    this.respuestaActual = null;
    this.decisionResuelta = false;
    this.esperandoPartido = false;
    this.mensajeMision = null;
    this.iniciarLinea();
    this.renderEscena();
  }

  private lineasVisibles(): LineaDialogo[] {
    if (!this.estado) return [];
    const escena = obtenerEscena(this.estado);
    const lineas = [...escena.lineas];
    if (this.respuestaActual) {
      lineas.push({ quien: 'narrador', texto: this.respuestaActual });
    }
    return lineas;
  }

  private iniciarLinea(): void {
    this.detenerTimer();
    const lineas = this.lineasVisibles();
    const linea = lineas[this.indiceLinea];
    if (!linea) {
      this.textoMostrado = '';
      this.lineaCompleta = true;
      return;
    }
    this.textoMostrado = '';
    this.lineaCompleta = false;
    let i = 0;
    this.tipoTimer = window.setInterval(() => {
      i += 1;
      this.textoMostrado = linea.texto.slice(0, i);
      if (i >= linea.texto.length) {
        this.detenerTimer();
        this.lineaCompleta = true;
        this.actualizarTextoDialogo();
        const visibles = this.lineasVisibles();
        if (this.indiceLinea >= visibles.length - 1) {
          this.renderEscena();
        }
        return;
      }
      this.actualizarTextoDialogo();
    }, 16);
  }

  private detenerTimer(): void {
    if (this.tipoTimer !== null) {
      window.clearInterval(this.tipoTimer);
      this.tipoTimer = null;
    }
  }

  private actualizarTextoDialogo(): void {
    const el = this.root.querySelector<HTMLElement>('[data-ref="hist-texto"]');
    if (el) el.textContent = this.textoMostrado;
    const cursor = this.root.querySelector<HTMLElement>('[data-ref="hist-cursor"]');
    if (cursor) cursor.classList.toggle('oculto', !this.lineaCompleta);
  }

  /** Avance por clic, Enter/Espacio o botón A del mando. */
  avanzar(): void {
    if (!this.abierto || this.modo !== 'escena' || !this.estado) return;
    const lineas = this.lineasVisibles();
    const escena = obtenerEscena(this.estado);
    if (this.textoMostrado.length === 0 && lineas.length === 0) return;
    if (!this.lineaCompleta) {
      this.detenerTimer();
      const linea = lineas[this.indiceLinea];
      this.textoMostrado = linea?.texto ?? '';
      this.lineaCompleta = true;
      this.actualizarTextoDialogo();
      if (this.indiceLinea >= lineas.length - 1) this.renderEscena();
      return;
    }
    if (this.indiceLinea < lineas.length - 1) {
      this.indiceLinea += 1;
      this.acciones.onSonido('click');
      this.iniciarLinea();
      this.renderEscena();
      return;
    }
    // Última línea mostrada: si hay decisión pendiente, no avanzar.
    if (escena.decision && !this.decisionResuelta) return;
    if (this.esperandoPartido) return;
    if (escena.partido) {
      // El botón de jugar partido se muestra en el panel de acción.
      return;
    }
    // Escena sin partido: continuar.
    this.completarEscenaYSiguiente();
  }

  private completarEscenaYSiguiente(): void {
    if (!this.estado) return;
    const antes = this.estado;
    const { estado: nuevo } = avanzarEscena(antes);
    this.actualizarEstado(nuevo);
    this.acciones.onSonido('confirm');
    if (nuevo.flags.historia_completa) {
      this.modo = 'final';
      this.irAFinal();
      return;
    }
    const capAntes = antes.capitulo;
    if (nuevo.capitulo !== capAntes) {
      this.modo = 'portada';
      this.renderPortada();
      return;
    }
    this.cargarEscena();
  }

  private elegirOpcion(indice: number): void {
    if (!this.estado || !this.abierto) return;
    const escena = obtenerEscena(this.estado);
    if (!escena.decision || this.decisionResuelta) return;
    const { estado: nuevo, opcion } = aplicarDecision(this.estado, escena.decision, indice);
    this.actualizarEstado(nuevo);
    this.decisionResuelta = true;
    this.respuestaActual = opcion.respuesta;
    this.acciones.onSonido('confirm');
    // Saltar al final de las líneas originales y mostrar la respuesta del narrador.
    const totalOriginal = escena.lineas.length;
    this.indiceLinea = totalOriginal;
    this.iniciarLinea();
    this.renderEscena();
  }

  private jugarMision(misionId: string): void {
    if (!this.estado) return;
    const mision = misionesDelCapitulo(this.estado.capitulo).find((m) => m.id === misionId);
    if (!mision) return;
    this.actualizarEstado(completarMisionSecundaria(this.estado, misionId));
    this.mensajeMision = `Misión completada: ${mision.titulo}. Recompensa: ${mision.recompensa}.`;
    this.acciones.onSonido('win');
    this.renderEscena();
  }

  private iniciarPartidoEscena(): void {
    if (!this.estado) return;
    const escena = obtenerEscena(this.estado);
    if (!escena.partido || this.esperandoPartido) return;
    this.esperandoPartido = true;
    this.acciones.onSonido('confirm');
    this.acciones.onIniciarPartido(escena.partido, escena);
  }

  /** Llamado por main cuando termina el partido de historia. */
  alRecibirResultado(ganado: boolean): void {
    if (!this.estado) return;
    const escena = obtenerEscena(this.estado);
    this.esperandoPartido = false;
    this.abierto = true;
    this.root.classList.add('activo');
    if (!ganado) {
      this.actualizarEstado(resolverDerrota(this.estado));
      this.modo = 'escena';
      this.cargarEscena();
      return;
    }
    // Victoria: recompensa de técnica del partido + avance de escena.
    const estadoVictoria: EstadoHistoria = {
      ...this.estado,
      flags: { ...this.estado.flags },
      tecnicas: [...this.estado.tecnicas],
    };
    const recompensaTecnica = escena.partido?.recompensaTecnica;
    if (recompensaTecnica && !estadoVictoria.tecnicas.includes(recompensaTecnica)) {
      estadoVictoria.tecnicas.push(recompensaTecnica);
    }
    const { estado: nuevo } = avanzarEscena(estadoVictoria);
    this.actualizarEstado(nuevo);
    this.acciones.onSonido('win');
    if (nuevo.flags.historia_completa) {
      this.modo = 'final';
      this.irAFinal();
      return;
    }
    this.modo = 'escena';
    this.cargarEscena();
  }

  private renderEscena(): void {
    if (!this.estado) return;
    const escena = obtenerEscena(this.estado);
    const lineas = this.lineasVisibles();
    const linea = lineas[this.indiceLinea] ?? lineas[lineas.length - 1];
    const todasMostradas = this.indiceLinea >= lineas.length - 1 && this.lineaCompleta;
    const personaje = PERSONAJES[linea?.quien ?? 'narrador'];
    const gesto: Gesto = linea?.gesto ?? GESTO_POR_DEFECTO[linea?.quien ?? 'narrador'] ?? 'neutral';
    const retrato = retratoDataUrl(linea?.quien ?? 'narrador', gesto);
    const cap = CAPITULOS.find((c) => c.numero === escena.capitulo);
    const misiones = misionesDelCapitulo(escena.capitulo).filter(
      (m) => !this.estado?.misionesCompletadas.includes(m.id),
    );

    const decisionPendiente =
      escena.decision && !this.decisionResuelta && todasMostradas && this.indiceLinea >= escena.lineas.length - 1;
    const mostrarAccionFinal =
      todasMostradas &&
      this.indiceLinea >= lineas.length - 1 &&
      !decisionPendiente &&
      !this.esperandoPartido;

    let panelAccion = '';
    if (this.esperandoPartido) {
      panelAccion = `
        <div class="hist-accion-final">
          <span class="hist-espera">Partido en juego…</span>
        </div>`;
    } else if (mostrarAccionFinal && escena.partido) {
      panelAccion = `
        <div class="hist-accion-final">
          <div class="hist-partido-card">
            <span class="hist-partido-tag">PRÓXIMO PARTIDO · ${escapar(escena.partido.subtitulo)}</span>
            <strong>${escapar(escena.partido.rivalNombre)}</strong>
            <small>Dificultad ${escapar(escena.partido.dificultad.toUpperCase())} · ${escapar(escena.partido.superficie.toUpperCase())} · Técnicas rivales: ${
              escena.partido.rivalTecnicas.length > 0 ? escapar(escena.partido.rivalTecnicas.join(', ')) : 'ninguna'
            }</small>
          </div>
          <button type="button" class="btn btn-primary btn-lg" data-accion="jugar-partido">▶ Jugar partido</button>
        </div>`;
    } else if (mostrarAccionFinal && !escena.partido) {
      panelAccion = `
        <div class="hist-accion-final">
          <button type="button" class="btn btn-primary btn-lg" data-accion="continuar-escena">Continuar ▶</button>
        </div>`;
    }

    const decisionHtml = decisionPendiente && escena.decision
      ? `<div class="hist-decision">
          <div class="hist-decision-pregunta">${escapar(escena.decision.pregunta)}</div>
          <div class="hist-decision-opciones">
            ${escena.decision.opciones
              .map(
                (op, i) => `
                <button type="button" class="hist-opcion" data-accion="opcion" data-idx="${i}">
                  <span class="hist-opcion-num">${i + 1}</span>
                  <span>${escapar(op.texto)}</span>
                </button>`,
              )
              .join('')}
          </div>
        </div>`
      : '';

    const misionesHtml = misiones.length > 0
      ? `<div class="hist-misiones">
          <span class="hist-misiones-titulo">Misiones secundarias del capítulo</span>
          ${misiones
            .map(
              (m) => `
              <div class="hist-mision">
                <div>
                  <strong>${escapar(m.titulo)}</strong>
                  <small>${escapar(m.descripcion)} · <em>${escapar(m.recompensa)}</em></small>
                </div>
                <button type="button" class="btn btn-sm" data-accion="mision" data-mision="${m.id}">Completar</button>
              </div>`,
            )
            .join('')}
        </div>`
      : '';

    this.root.innerHTML = `
      <div class="hist-escena hist-fondo-${escena.fondo}">
        <div class="hist-topbar">
          <button type="button" class="btn btn-sm" data-accion="portada">☰ Capítulos</button>
          <div class="hist-cap-tag">CAPÍTULO ${escena.capitulo} · ${escapar(cap?.titulo ?? '')}</div>
          <div class="hist-escena-titulo">${escapar(escena.titulo)}</div>
        </div>
        ${this.mensajeMision ? `<div class="hist-toast-mision">${escapar(this.mensajeMision)}</div>` : ''}
        <div class="hist-dialogo-zona">
          <div class="hist-retrato-marco">
            <img class="hist-retrato" src="${retrato}" alt="Retrato de ${escapar(personaje.nombre)}" />
            <div class="hist-nombre-placa" style="border-color:${personaje.acento}">
              <strong>${escapar(linea?.quien === 'tu' ? this.estado.nombreJugador : personaje.nombre)}</strong>
              <span>${escapar(personaje.rol)}</span>
            </div>
          </div>
          <div class="hist-caja-texto" data-accion="avanzar">
            <p class="hist-texto" data-ref="hist-texto">${escapar(this.textoMostrado)}</p>
            <span class="hist-cursor ${this.lineaCompleta ? 'oculto' : ''}" data-ref="hist-cursor">▼ clic / Enter para continuar</span>
          </div>
        </div>
        ${decisionHtml}
        ${panelAccion}
        ${misionesHtml}
        <div class="hist-progreso">Línea ${Math.min(this.indiceLinea + 1, lineas.length)} / ${lineas.length}</div>
      </div>
    `;

    // Si la línea ya estaba completa, mantener el texto completo visible.
    if (this.lineaCompleta) {
      const lineaActual = lineas[this.indiceLinea];
      this.textoMostrado = lineaActual?.texto ?? '';
      const el = this.root.querySelector<HTMLElement>('[data-ref="hist-texto"]');
      if (el) el.textContent = this.textoMostrado;
    } else if (this.tipoTimer === null) {
      this.iniciarLinea();
    }

    this.root.querySelectorAll<HTMLElement>('[data-accion]').forEach((el) => {
      el.addEventListener('click', (ev) => {
        const accion = el.dataset.accion;
        if (accion === 'avanzar') {
          ev.stopPropagation();
          this.avanzar();
        } else if (accion === 'opcion') {
          this.elegirOpcion(Number(el.dataset.idx ?? '0'));
        } else if (accion === 'jugar-partido') {
          this.iniciarPartidoEscena();
        } else if (accion === 'continuar-escena') {
          this.completarEscenaYSiguiente();
        } else if (accion === 'mision') {
          this.jugarMision(el.dataset.mision ?? '');
        } else if (accion === 'portada') {
          this.acciones.onSonido('click');
          this.modo = 'portada';
          this.renderPortada();
        }
      });
    });
  }

  /* ==================== FINAL ==================== */

  private irAFinal(): void {
    this.detenerTimer();
    if (!this.estado) return;
    const finalId =
      (Object.keys(FINALES) as Array<keyof typeof FINALES>).find((id) =>
        Boolean(this.estado?.flags[`final_${id}`]),
      ) ?? resolverFinal(this.estado);
    const final = FINALES[finalId];
    const e = this.estado;
    const retrato = retratoDataUrl('tu', 'feliz');
    const relaciones = Object.entries(e.relaciones)
      .map(
        ([k, v]) => `
          <div class="hist-rel">
            <span>${k.toUpperCase()}</span>
            <div class="hist-rel-track"><div class="hist-rel-fill" style="width:${Math.max(0, Math.min(100, v))}%"></div></div>
            <strong>${v}</strong>
          </div>`,
      )
      .join('');
    this.root.innerHTML = `
      <div class="hist-final hist-fondo-estadio">
        <div class="hist-final-panel">
          <div class="hist-eyebrow">MODO HISTORIA COMPLETADO</div>
          <h1 class="hist-final-titulo">${escapar(final.titulo)}</h1>
          <div class="hist-final-cuerpo">
            <img class="hist-retrato hist-retrato-grande" src="${retrato}" alt="Retrato del protagonista" />
            <div>
              <p class="hist-final-texto">${escapar(final.texto)}</p>
              <p class="hist-final-sub"><strong>${escapar(e.nombreJugador)}</strong> · Equipo: ${
                e.equipo.length > 0 ? e.equipo.map((m) => escapar(PERSONAJES[m].nombre)).join(', ') : 'en solitario'
              } · Técnicas dominadas: ${e.tecnicas.length}</p>
            </div>
          </div>
          <div class="hist-relaciones">${relaciones}</div>
          <div class="hist-final-nota">
            Finales alternativos descubiertos: ${e.finalesVistos.length} / 3. Tus decisiones y relaciones cambian el desenlace.
          </div>
          <div class="hist-final-acciones">
            <button type="button" class="btn btn-primary btn-lg" data-accion="carrera">Pasar mi personaje al Modo Carrera</button>
            <button type="button" class="btn" data-accion="portada">Volver a capítulos</button>
            <button type="button" class="btn btn-sm" data-accion="salir">Salir al menú</button>
          </div>
        </div>
      </div>
    `;
    this.root.querySelectorAll<HTMLElement>('[data-accion]').forEach((el) => {
      el.addEventListener('click', () => {
        const accion = el.dataset.accion;
        if (accion === 'carrera') {
          this.acciones.onSonido('win');
          if (this.estado) this.acciones.onPasarACarrera(this.estado);
        } else if (accion === 'portada') {
          this.modo = 'portada';
          this.renderPortada();
        } else if (accion === 'salir') {
          this.cerrar();
          this.acciones.onSalir();
        }
      });
    });
  }

  /* ==================== TECLADO ==================== */

  private readonly alTeclado = (ev: KeyboardEvent): void => {
    if (!this.abierto) return;
    const objetivo = ev.target;
    if (objetivo instanceof HTMLInputElement || objetivo instanceof HTMLTextAreaElement) return;
    if (this.modo === 'portada') {
      if (ev.code === 'Escape') {
        this.cerrar();
        this.acciones.onSalir();
      }
      return;
    }
    if (this.modo === 'escena') {
      if (ev.code === 'Enter' || ev.code === 'Space') {
        ev.preventDefault();
        if (!this.esperandoPartido) this.avanzar();
      } else if (ev.code === 'Escape') {
        this.modo = 'portada';
        this.renderPortada();
      } else if (ev.code === 'Digit1' || ev.code === 'Digit2' || ev.code === 'Digit3') {
        if (this.estado) {
          const escena = obtenerEscena(this.estado);
          if (escena.decision && !this.decisionResuelta) {
            this.elegirOpcion(Number(ev.code.slice(-1)) - 1);
          }
        }
      }
    }
    if (ev.code === 'Space') ev.preventDefault();
  };
}

function escapar(valor: string): string {
  return valor
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
