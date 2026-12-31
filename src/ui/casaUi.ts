/**
 * Hub diegético de la Carrera Inmersiva: una habitación/casa como menú principal.
 * Objetos interactivos: móvil con mensajes, calendario en la pared, vitrina de trofeos,
 * armario, patrocinios, viajes/hoteles, mundo vivo y legado.
 */
import {
  CATALOGO_PATROCINIOS,
  SEGUROS,
  avanzarSemanaInmersion,
  cambiarEquipacion,
  comprarBillete,
  firmarPatrocinio,
  marcarMensajeLeido,
  mensajeNoLeidos,
  pagarViaje,
  puedeRetirarse,
  reservarHotel,
  responderPrensa,
  type EstadoInmersion,
} from '../career/inmersion';
import { ORDEN_TECNICAS, TECNICAS, type TecnicaId } from '../engine/arcade';
import type { ScreenId } from '../types/game';

export interface ResumenCarreraCasa {
  hayCarrera: boolean;
  nombre: string;
  semana: number;
  ranking: number;
  torneoActual: string | null;
  partidoPendiente: boolean;
  proximoTorneo: string | null;
  dineroCarrera: number;
}

export interface AccionesCasa {
  onActualizar: (estado: EstadoInmersion) => void;
  onNavegar: (screen: ScreenId) => void;
  onJugarPartidoCarrera: () => void;
  onDescansarSemana: () => string;
  onCrearSucesor: (nombre: string, tecnica: TecnicaId) => boolean;
  onSincronizarDineroCarrera: (delta: number) => void;
  getTecnicasCarrera: () => boolean;
  onToggleTecnicasCarrera: () => boolean;
  getCarrera: () => ResumenCarreraCasa;
  onSonido: (tipo: 'click' | 'hover' | 'confirm' | 'error' | 'win') => void;
}

type SeccionCasa = 'ninguna' | 'movil' | 'calendario' | 'vitrina' | 'armario' | 'patrocinios' | 'viajes' | 'mundo' | 'legado';

function escapar(v: string): string {
  return v
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function barra(valor: number, color: string, etiqueta: string, max = 100): string {
  const pct = Math.max(0, Math.min(100, (valor / max) * 100));
  return `
    <div class="casa-barra-fila">
      <span>${etiqueta}</span>
      <div class="casa-barra-track"><div class="casa-barra-fill" style="width:${pct}%;background:${color}"></div></div>
      <strong>${Math.round(valor)}</strong>
    </div>`;
}

export class CasaUI {
  private readonly root: HTMLElement;
  private readonly acciones: AccionesCasa;
  private activo = false;
  private inmersion: EstadoInmersion | null = null;
  private seccion: SeccionCasa = 'ninguna';
  private mensajeSistema = '';
  private sucesorNombre = '';
  private tecnicaSucesor: TecnicaId = 'meteoro_carmesi';

  constructor(root: HTMLElement, acciones: AccionesCasa) {
    this.root = root;
    this.acciones = acciones;
  }

  get estaActivo(): boolean {
    return this.activo;
  }

  mostrar(estado: EstadoInmersion): void {
    this.inmersion = estado;
    this.activo = true;
    this.seccion = 'ninguna';
    this.mensajeSistema = '';
    this.root.classList.add('active');
    this.render();
  }

  ocultar(): void {
    this.activo = false;
    this.root.classList.remove('active');
    this.root.innerHTML = '';
  }

  /** Mantiene el estado interno sincronizado aunque la casa no esté visible. */
  sincronizar(estado: EstadoInmersion): void {
    this.inmersion = estado;
  }

  private actualizar(nuevo: EstadoInmersion): void {
    this.inmersion = nuevo;
    this.acciones.onActualizar(nuevo);
    this.render();
  }

  private render(): void {
    const e = this.inmersion;
    if (!e || !this.activo) return;
    const carrera = this.acciones.getCarrera();
    const noLeidos = mensajeNoLeidos(e);
    const rel = e.relaciones;

    this.root.innerHTML = `
      <div class="casa-screen">
        <header class="casa-topbar">
          <div>
            <div class="casa-eyebrow">CARRERA INMERSIVA · HUB DIEGÉTICO</div>
            <h1>La casa de <span>${escapar(e.nombre)}</span></h1>
          </div>
          <div class="casa-recursos">
            <span class="casa-chip" title="Dinero de gira">💶 ${e.dinero} €</span>
            <span class="casa-chip" title="Billetes de viaje">🎫 ${e.billetes} billetes</span>
            <span class="casa-chip" title="Semana">📅 Semana ${e.semana}</span>
            <span class="casa-chip" title="Puesto ATP">🏆 ${carrera.hayCarrera ? `#${carrera.ranking} ATP` : 'Sin carrera'}</span>
            <button type="button" class="btn btn-sm" data-casa="salir">Volver al menú</button>
          </div>
        </header>

        ${this.mensajeSistema ? `<div class="casa-aviso">${escapar(this.mensajeSistema)}</div>` : ''}

        <div class="casa-layout">
          <section class="casa-habitacion" aria-label="Habitación">
            <div class="casa-ventana"><span class="casa-sol"></span><span class="casa-ciudad"></span></div>
            <div class="casa-poster">EL ÚLTIMO SET<br/><small>Club Relámpago</small></div>

            <button type="button" class="casa-objeto casa-calendario ${this.seccion === 'calendario' ? 'activo' : ''}" data-casa="seccion" data-seccion="calendario">
              <span class="casa-obj-icono">📅</span>
              <span class="casa-obj-nombre">Calendario</span>
              <small>Semana ${e.semana} · ${carrera.torneoActual ?? carrera.proximoTorneo ?? 'Torneos'}</small>
            </button>

            <button type="button" class="casa-objeto casa-vitrina ${this.seccion === 'vitrina' ? 'activo' : ''}" data-casa="seccion" data-seccion="vitrina">
              <span class="casa-obj-icono">🏆</span>
              <span class="casa-obj-nombre">Vitrina de trofeos</span>
              <small>${e.trofeos.length} ${e.trofeos.length === 1 ? 'trofeo' : 'trofeos'}</small>
            </button>

            <button type="button" class="casa-objeto casa-armario ${this.seccion === 'armario' ? 'activo' : ''}" data-casa="seccion" data-seccion="armario">
              <span class="casa-obj-icono">👕</span>
              <span class="casa-obj-nombre">Armario</span>
              <small>${escapar(e.armario.equipaciones[e.armario.equipada]?.nombre ?? 'Equipación')}</small>
            </button>

            <button type="button" class="casa-objeto casa-movil ${this.seccion === 'movil' ? 'activo' : ''}" data-casa="seccion" data-seccion="movil">
              <span class="casa-obj-icono">📱</span>
              <span class="casa-obj-nombre">Móvil</span>
              <small>${noLeidos > 0 ? `${noLeidos} mensaje${noLeidos === 1 ? '' : 's'} sin leer` : 'Sin mensajes nuevos'}</small>
              ${noLeidos > 0 ? `<span class="casa-badge">${noLeidos}</span>` : ''}
            </button>

            <button type="button" class="casa-objeto casa-mesa ${this.seccion === 'patrocinios' ? 'activo' : ''}" data-casa="seccion" data-seccion="patrocinios">
              <span class="casa-obj-icono">🤝</span>
              <span class="casa-obj-nombre">Patrocinios</span>
              <small>${e.patrocinios.filter((p) => p.activo).length} activos</small>
            </button>

            <button type="button" class="casa-objeto casa-maleta ${this.seccion === 'viajes' ? 'activo' : ''}" data-casa="seccion" data-seccion="viajes">
              <span class="casa-obj-icono">🧳</span>
              <span class="casa-obj-nombre">Viajes y hotel</span>
              <small>${escapar(SEGUROS.HOTELES[e.hotelNivel]?.nombre ?? 'Hotel')}</small>
            </button>

            <button type="button" class="casa-objeto casa-radio ${this.seccion === 'mundo' ? 'activo' : ''}" data-casa="seccion" data-seccion="mundo">
              <span class="casa-obj-icono">📻</span>
              <span class="casa-obj-nombre">Radio del circuito</span>
              <small>Mundo vivo</small>
            </button>

            <button type="button" class="casa-objeto casa-leyenda ${this.seccion === 'legado' ? 'activo' : ''}" data-casa="seccion" data-seccion="legado">
              <span class="casa-obj-icono">🎾</span>
              <span class="casa-obj-nombre">Legado</span>
              <small>${e.legado ? `Sucesor: ${escapar(e.legado.sucesorNombre)}` : 'Entrenar sucesor'}</small>
            </button>
          </section>

          <aside class="casa-sidebar">
            <div class="casa-side-card">
              <h3>Cuerpo y mente</h3>
              ${barra(e.cuerpo.fatiga, e.cuerpo.fatiga > 70 ? '#f87171' : '#fbbf24', 'Fatiga')}
              ${barra(e.cuerpo.molestias, e.cuerpo.molestias > 50 ? '#f87171' : '#38bdf8', 'Molestias')}
              ${barra(e.cuerpo.confianza, '#a3e635', 'Confianza')}
              ${barra(e.cuerpo.nervios, e.cuerpo.nervios > 60 ? '#f472b6' : '#c084fc', 'Nervios')}
            </div>
            <div class="casa-side-card">
              <h3>Relaciones</h3>
              ${barra(rel.entrenador, '#f59e0b', 'Entrenador')}
              ${barra(rel.familia, '#4ade80', 'Familia')}
              ${barra(rel.mejorAmigo, '#38bdf8', 'Mejor amigo')}
              ${barra(rel.rival, '#f87171', 'Rival')}
              ${barra(rel.prensa, '#c084fc', 'Prensa')}
            </div>
            <div class="casa-side-card casa-mundo-card">
              <h3>Última hora</h3>
              ${
                e.noticias.length > 0
                  ? e.noticias
                      .slice(0, 3)
                      .map((n) => `<p class="casa-noticia"><span class="casa-noticia-tipo ${n.tipo}">${n.tipo.toUpperCase()}</span> ${escapar(n.titular)}</p>`)
                      .join('')
                  : '<p class="casa-noticia">El circuito está tranquilo. Avanza la semana para ver movimientos.</p>'
              }
            </div>
          </aside>
        </div>

        <section class="casa-panel">${this.renderSeccion(e, carrera)}</section>
      </div>
    `;
    this.bind(e, carrera);
  }

  private renderSeccion(e: EstadoInmersion, carrera: ResumenCarreraCasa): string {
    switch (this.seccion) {
      case 'ninguna':
        return `<div class="casa-vacio">Elige un objeto de tu habitación: el <strong>móvil</strong>, el <strong>calendario</strong>, la <strong>vitrina</strong>, el <strong>armario</strong> o la <strong>maleta</strong>. Tu equipo y tu legado también cuentan.</div>`;
      case 'movil': {
        if (e.mensajes.length === 0) return '<div class="casa-vacio">No tienes mensajes.</div>';
        return `
          <h2>📱 Móvil</h2>
          <div class="casa-mensajes">
            ${e.mensajes
              .map((m) => {
                const remitente: Record<string, string> = {
                  entrenador: 'Bruna (entrenadora)',
                  familia: 'Familia',
                  amigo: 'Mejor amigo',
                  rival: 'Rival',
                  prensa: 'Prensa',
                  patrocinador: 'Patrocinador',
                  club: 'Club Relámpago',
                };
                return `
                  <button type="button" class="casa-mensaje ${m.leido ? 'leido' : 'nuevo'}" data-casa="leer-mensaje" data-id="${escapar(m.id)}">
                    <span class="casa-mensaje-de">${escapar(remitente[m.de] ?? m.de)} · sem. ${m.semana}</span>
                    <span class="casa-mensaje-texto">${escapar(m.texto)}</span>
                  </button>`;
              })
              .join('')}
          </div>`;
      }
      case 'calendario': {
        const pendiente = carrera.partidoPendiente;
        return `
          <h2>📅 Calendario · Semana ${e.semana}</h2>
          <div class="casa-calendario-grid">
            <div class="casa-calendario-info">
              <p><strong>Próximo torneo:</strong> ${escapar(carrera.torneoActual ?? carrera.proximoTorneo ?? 'Consulta el calendario del circuito')}</p>
              <p><strong>Carrera:</strong> ${carrera.hayCarrera ? `${escapar(carrera.nombre)} · puesto #${carrera.ranking} ATP · caja ${carrera.dineroCarrera} €` : 'Aún no tienes carrera profesional. Crea tu jugador o termina la historia.'}</p>
              <p><strong>Partido pendiente:</strong> ${pendiente ? '¡Listo para jugar!' : 'Ninguno. Inscríbete en un torneo.'}</p>
            </div>
            <div class="casa-calendario-acciones">
              <button type="button" class="btn btn-primary" data-casa="jugar-carrera" ${pendiente ? '' : 'disabled'}>▶ Jugar partido de carrera</button>
              <button type="button" class="btn" data-casa="nav" data-screen="torneo">Torneos e inscripción</button>
              <button type="button" class="btn" data-casa="nav" data-screen="cuadro">Cuadro del torneo</button>
              <button type="button" class="btn" data-casa="nav" data-screen="entrenar">Entrenar (minijuegos)</button>
              <button type="button" class="btn" data-casa="descansar">Descansar y avanzar semana</button>
              <button type="button" class="btn" data-casa="toggle-tecnicas">Habilidades arcade en carrera: ${this.acciones.getTecnicasCarrera() ? 'ACTIVADAS' : 'DESACTIVADAS'}</button>
              <button type="button" class="btn" data-casa="nav" data-screen="carrera">Gestión completa de carrera</button>
              ${
                carrera.hayCarrera
                  ? ''
                  : `<button type="button" class="btn btn-cyan" data-casa="nav" data-screen="crear_jugador">Crear jugador de carrera</button>`
              }
            </div>
          </div>
          <div class="casa-mundo-lista casa-calendario-extra">
            <h3>Mundo vivo esta semana</h3>
            ${e.noticias
              .slice(0, 4)
              .map((n) => `<p class="casa-noticia"><span class="casa-noticia-tipo ${n.tipo}">${n.tipo.toUpperCase()}</span> ${escapar(n.titular)}</p>`)
              .join('')}
          </div>`;
      }
      case 'vitrina': {
        return `
          <h2>🏆 Vitrina de trofeos</h2>
          ${
            e.trofeos.length === 0
              ? '<div class="casa-vacio">La vitrina está vacía. Gana un torneo para colocar tu primer trofeo.</div>'
              : `<div class="casa-trofeos">
                  ${e.trofeos
                    .map(
                      (t) => `
                    <div class="casa-trofeo">
                      <span class="casa-trofeo-icono">🏆</span>
                      <strong>${escapar(t.titulo)}</strong>
                      <small>${escapar(t.torneo)} · ${escapar(t.superficie.toUpperCase())} · semana ${t.semana}</small>
                    </div>`,
                    )
                    .join('')}
                </div>`
          }`;
      }
      case 'armario': {
        return `
          <h2>👕 Armario</h2>
          <div class="casa-armario-grid">
            ${e.armario.equipaciones
              .map(
                (eq, i) => `
              <div class="casa-equipacion ${i === e.armario.equipada ? 'equipada' : ''}">
                <span class="casa-equipacion-color" style="background:${eq.color}"></span>
                <strong>${escapar(eq.nombre)}</strong>
                <small>${escapar(eq.detalle)}</small>
                <button type="button" class="btn btn-sm" data-casa="equipar" data-idx="${i}" ${i === e.armario.equipada ? 'disabled' : ''}>${i === e.armario.equipada ? 'Equipada' : 'Equipar'}</button>
              </div>`,
              )
              .join('')}
          </div>`;
      }
      case 'patrocinios': {
        return `
          <h2>🤝 Patrocinios</h2>
          <p class="casa-texto-ayuda">Las marcas pagan cada semana, pero exigen resultados. Si incumples, la prensa lo castiga.</p>
          <div class="casa-patrocinios">
            ${CATALOGO_PATROCINIOS.map((base) => {
              const activo = e.patrocinios.find((p) => p.id === base.id);
              const firmado = Boolean(activo?.activo);
              return `
                <div class="casa-patrocinio ${firmado ? 'activo' : ''}">
                  <strong>${escapar(base.nombre)}</strong>
                  <small>${escapar(base.lema)}</small>
                  <p><b>Exigencia:</b> ${escapar(base.exigencia)}</p>
                  <p><b>Pago semanal:</b> ${base.pagoSemanal} €</p>
                  ${
                    activo
                      ? `<div class="casa-patrocinio-progreso">Progreso: ${Math.min(activo.progreso, activo.objetivo)} / ${activo.objetivo}</div>`
                      : ''
                  }
                  <button type="button" class="btn btn-sm" data-casa="patrocinio" data-id="${base.id}" ${firmado ? 'disabled' : ''}>${firmado ? 'Activo' : activo ? 'Reactivar' : 'Firmar'}</button>
                </div>`;
            }).join('')}
          </div>`;
      }
      case 'viajes': {
        return `
          <h2>🧳 Viajes y hotel</h2>
          <p class="casa-texto-ayuda">Cada partido de carrera fuera de casa consume un billete (o 90 €). Dormir bien baja la fatiga y las molestias antes de competir.</p>
          <div class="casa-viajes-grid">
            <div class="casa-viaje-card">
              <h3>Billetes de viaje</h3>
              <p>Tienes <strong>${e.billetes}</strong> billetes y <strong>${e.dinero} €</strong>.</p>
              <button type="button" class="btn" data-casa="comprar-billete">Comprar billete (${SEGUROS.COSTE_BILLETE} €)</button>
              <p class="casa-texto-ayuda">Hotel actual: ${escapar(SEGUROS.HOTELES[e.hotelNivel]?.nombre ?? '')}</p>
              ${SEGUROS.HOTELES.map(
                (h) => `
                <div class="casa-hotel-fila">
                  <div>
                    <strong>${escapar(h.nombre)}</strong>
                    <small>${h.coste === 0 ? 'Gratis' : `${h.coste} €`} · fatiga −${h.alivioFatiga} · confianza +${h.confianza}</small>
                  </div>
                  <button type="button" class="btn btn-sm" data-casa="hotel" data-nivel="${h.nivel}" ${e.dinero < h.coste ? 'disabled' : ''}>${e.hotelNivel === h.nivel ? 'Repetir' : 'Reservar'}</button>
                </div>`,
              ).join('')}
            </div>
          </div>`;
      }
      case 'mundo': {
        return `
          <h2>📻 Radio del circuito · Mundo vivo</h2>
          <div class="casa-mundo-lista">
            ${
              e.noticias.length === 0
                ? '<div class="casa-vacio">Sin noticias todavía. Avanza la semana para que el circuito se mueva: ascensos, lesiones, retiradas y promesas.</div>'
                : e.noticias
                    .map(
                      (n) => `<p class="casa-noticia"><span class="casa-noticia-tipo ${n.tipo}">${n.tipo.toUpperCase()}</span> <small>sem. ${n.semana}</small> ${escapar(n.titular)}</p>`,
                    )
                    .join('')
            }
          </div>`;
      }
      case 'legado': {
        const puede = puedeRetirarse(e);
        return `
          <h2>🎾 Legado</h2>
          ${
            e.legado
              ? `<div class="casa-legado-activo">
                  <p><strong>${escapar(e.nombre)}</strong> se retiró en la semana ${e.legado.semanaRetiro} con ${e.legado.palmares} trofeos.</p>
                  <p>Su sucesor <strong>${escapar(e.legado.sucesorNombre)}</strong> heredó la técnica <strong>${escapar(TECNICAS[e.legado.tecnicaHeredada].nombre)}</strong> y continúa la dinastía.</p>
                </div>`
              : `<p class="casa-texto-ayuda">Al retirarte, entrenarás a tu sucesor y le legarás una de tus técnicas. Podrás continuar la Carrera con él heredando esa técnica. ${
                  puede ? '¡Ya puedes retirarte!' : 'Necesitas al menos 2 trofeos o llegar a la semana 8.'
                }</p>
                <div class="casa-legado-form">
                  <label>Nombre del sucesor
                    <input type="text" class="hist-input" maxlength="20" data-ref="legado-nombre" value="${escapar(this.sucesorNombre)}" placeholder="NUEVO TALENTO" />
                  </label>
                  <label>Técnica heredada
                    <select class="hist-input" data-ref="legado-tecnica">
                      ${ORDEN_TECNICAS.map(
                        (id) =>
                          `<option value="${id}" ${id === this.tecnicaSucesor ? 'selected' : ''}>${escapar(TECNICAS[id].nombre)} (${TECNICAS[id].elemento})</option>`,
                      ).join('')}
                    </select>
                  </label>
                  <button type="button" class="btn btn-primary" data-casa="retirar" ${puede ? '' : 'disabled'}>Retirarme y crear sucesor</button>
                </div>`
          }`;
      }
      default:
        return '';
    }
  }

  private bind(e: EstadoInmersion, _carrera: ResumenCarreraCasa): void {
    this.root.querySelectorAll<HTMLElement>('[data-casa]').forEach((el) => {
      el.addEventListener('click', () => {
        const accion = el.dataset.casa;
        if (accion === 'seccion') {
          const sec = el.dataset.seccion as SeccionCasa;
          this.seccion = this.seccion === sec ? 'ninguna' : sec;
          this.acciones.onSonido('click');
          this.render();
        } else if (accion === 'salir') {
          this.acciones.onSonido('click');
          this.acciones.onNavegar('principal');
        } else if (accion === 'nav') {
          const screen = el.dataset.screen as ScreenId;
          this.acciones.onSonido('click');
          this.acciones.onNavegar(screen);
        } else if (accion === 'jugar-carrera') {
          this.acciones.onSonido('confirm');
          this.acciones.onJugarPartidoCarrera();
        } else if (accion === 'descansar') {
          const resumen = this.acciones.onDescansarSemana();
          if (this.inmersion) {
            const avance = avanzarSemanaInmersion(this.inmersion, { descansar: true });
            this.mensajeSistema = `Semana avanzada. ${resumen} | ${avance.resumen.join(' · ')}`;
            this.actualizar(avance.estado);
          }
        } else if (accion === 'toggle-tecnicas') {
          const activas = this.acciones.onToggleTecnicasCarrera();
          this.acciones.onSonido('click');
          this.mensajeSistema = activas
            ? 'Habilidades arcade activadas en carrera (opcionales; en P2P competitivo siguen desactivadas).'
            : 'Habilidades arcade desactivadas en carrera: tenis clásico puro.';
          this.render();
        } else if (accion === 'leer-mensaje') {
          this.acciones.onSonido('click');
          this.actualizar(marcarMensajeLeido(e, el.dataset.id ?? ''));
        } else if (accion === 'equipar') {
          this.acciones.onSonido('click');
          this.actualizar(cambiarEquipacion(e, Number(el.dataset.idx ?? '0')));
        } else if (accion === 'patrocinio') {
          const res = firmarPatrocinio(e, el.dataset.id ?? '');
          this.acciones.onSonido(res.ok ? 'confirm' : 'error');
          this.mensajeSistema = res.detalle;
          this.actualizar(res.estado);
        } else if (accion === 'comprar-billete') {
          const res = comprarBillete(e);
          this.acciones.onSonido(res.ok ? 'confirm' : 'error');
          this.mensajeSistema = res.ok ? 'Billete comprado.' : 'No hay dinero suficiente.';
          this.actualizar(res.estado);
        } else if (accion === 'hotel') {
          const res = reservarHotel(e, Number(el.dataset.nivel ?? '0'));
          this.acciones.onSonido(res.ok ? 'confirm' : 'error');
          this.mensajeSistema = res.detalle;
          this.actualizar(res.estado);
        } else if (accion === 'retirar') {
          const nombreInput = this.root.querySelector<HTMLInputElement>('[data-ref="legado-nombre"]');
          const tecnicaSelect = this.root.querySelector<HTMLSelectElement>('[data-ref="legado-tecnica"]');
          const nombre = nombreInput?.value ?? this.sucesorNombre;
          const tecnica = (tecnicaSelect?.value ?? this.tecnicaSucesor) as TecnicaId;
          this.sucesorNombre = nombre;
          this.tecnicaSucesor = tecnica;
          const ok = this.acciones.onCrearSucesor(nombre, tecnica);
          if (!ok) {
            this.mensajeSistema = 'Necesitas al menos 2 trofeos o llegar a la semana 8 para retirarte.';
            this.acciones.onSonido('error');
            this.render();
          }
        }
      });
    });
    const inputNombre = this.root.querySelector<HTMLInputElement>('[data-ref="legado-nombre"]');
    inputNombre?.addEventListener('input', () => {
      this.sucesorNombre = inputNombre.value;
    });
    const selectTecnica = this.root.querySelector<HTMLSelectElement>('[data-ref="legado-tecnica"]');
    selectTecnica?.addEventListener('change', () => {
      this.tecnicaSucesor = selectTecnica.value as TecnicaId;
    });
  }

  /** Para pruebas/uso desde main: avanza la semana de inmersión y del mundo vivo. */
  aplicarAvanceSemana(descansar: boolean): void {
    if (!this.inmersion) return;
    const avance = avanzarSemanaInmersion(this.inmersion, { descansar });
    this.actualizar(avance.estado);
  }

  /** Viaje de gira consumido por la secuencia pre-partido. */
  consumirViaje(): string {
    if (!this.inmersion) return 'Viaje de gira confirmado.';
    const res = pagarViaje(this.inmersion);
    this.inmersion = res.estado;
    this.acciones.onActualizar(res.estado);
    return res.detalle;
  }

  /** Respuesta de rueda de prensa desde el panel post-partido. */
  responderPrensaEnCasa(estilo: 'humilde' | 'seguro' | 'rebelde'): { titular: string; efecto: string } | null {
    if (!this.inmersion) return null;
    const res = responderPrensa(this.inmersion, estilo);
    this.inmersion = res.estado;
    this.acciones.onActualizar(res.estado);
    return { titular: res.titular, efecto: res.efecto };
  }

  getInmersion(): EstadoInmersion | null {
    return this.inmersion;
  }
}
