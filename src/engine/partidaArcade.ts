import { COURT } from '../core/constants';
import { solveBallisticShot } from './physics';
import { TennisMatch } from './partido';
import type { MatchEvent, OpcionesGolpeFase, OpcionesSaqueFase } from './partido';
import {
  ChoqueTecnicas,
  ESPIRITU,
  SistemaArcade,
  TECNICAS,
  comboParaTecnica,
  costeTecnica,
  esTecnicaId,
  type ComboDoblesDef,
  type Elemento,
  type EstadoChoque,
  type EstadoEquipoArcade,
  type TecnicaEnVuelo,
  type TecnicaId,
} from './arcade';
import type { GameInputState, MatchConfig, MatchSummary, ShotType } from '../types/game';

export type EventoArcade =
  | {
      type: 'tecnica';
      equipo: 0 | 1;
      id: TecnicaId;
      nivel: number;
      potencia: number;
      subioNivel: boolean;
      neutralizada: boolean;
      reflejoDe?: TecnicaId;
    }
  | { type: 'choque_inicio'; estado: EstadoChoque }
  | { type: 'choque_fin'; ganador: 0 | 1; estado: EstadoChoque; humanaGana: boolean }
  | { type: 'espiritu'; equipo: 0 | 1; valor: number; delta: number };

export type EventoPartida = MatchEvent | EventoArcade;

export interface VistaArcade {
  activa: boolean;
  espiritu: [number, number];
  enVuelo: TecnicaEnVuelo | null;
  efectoReal: TecnicaId | null;
  bolaVisible: boolean;
  escudoHielo: [boolean, boolean];
  choque: EstadoChoque | null;
  banner: {
    nombre: string;
    elemento: Elemento;
    equipo: 0 | 1;
    edad: number;
    duracion: number;
    etiqueta: string;
    descripcion: string;
    color: string;
    colorSecundario: string;
    icono: string;
  } | null;
  /** Punto decisivo (bola de partido, ventaja, tie-break igualado): nervios a flor de piel. */
  presion: boolean;
  humano: {
    equipadas: TecnicaId[];
    slot: number;
    actual: TecnicaId | null;
    saque: TecnicaId | null;
    costeActual: number;
    nivelActual: number;
  };
  rival: {
    equipadas: TecnicaId[];
    saque: TecnicaId | null;
  };
}

export interface OpcionesArcade {
  tecnicasActivas: boolean;
  tecnicasHumano?: TecnicaId[];
  tecnicasRival?: TecnicaId[];
  equipadasHumano?: TecnicaId[];
  equipadasRival?: TecnicaId[];
  saqueHumano?: TecnicaId | null;
  saqueRival?: TecnicaId | null;
  espirituHumano?: number;
  espirituRival?: number;
  /** Velocidad de llenado de la IA en el choque de técnicas. */
  velocidadChoqueIA?: number;
  /** Probabilidad base de que la IA responda con técnica a un tiro especial. */
  respuestaIA?: number;
  /** Química de la pareja de dobles (0-100) para desbloquear combos. */
  quimicaDobles?: number;
  rng?: () => number;
}

interface ActivacionPendiente {
  equipo: 0 | 1;
  id: TecnicaId;
  potencia: number;
  nivel: number;
}

interface PlanRespuestaIA {
  demora: number;
  id: TecnicaId;
  nivel: number;
  potencia: number;
}

const DURACION_BANNER = 1.7;

/** Velocidad base que aplica cada técnica al golpe (multiplicador horizontal). */
const VELOCIDAD_TECNICA: Record<TecnicaId, number> = {
  meteoro_carmesi: 1.14,
  serpiente_esmeralda: 1.04,
  huracan_fantasma: 1.18,
  muralla_hielo: 0.82,
  paso_relampago: 1.1,
  red_espejo: 1.06,
  trueno_vertical: 1.22,
  luna_falsa: 0.9,
};

export function tecnicaContrarresta(defensora: TecnicaId, atacante: TecnicaId): boolean {
  switch (defensora) {
    case 'muralla_hielo':
      return atacante === 'meteoro_carmesi' || atacante === 'huracan_fantasma';
    case 'paso_relampago':
      return atacante === 'serpiente_esmeralda';
    case 'red_espejo':
      return true;
    default:
      return false;
  }
}

/**
 * Coordinador de partido + habilidades arcade. Envuelve a TennisMatch (motor puro)
 * y añade Espíritu, técnicas, choque de técnicas y efectos sobre la bola.
 */
export class PartidaArcade {
  readonly match: TennisMatch;
  readonly arcade: SistemaArcade;
  readonly tecnicasActivas: boolean;

  private readonly rng: () => number;
  private readonly velocidadChoqueIA: number;
  private readonly probabilisticaRespuestaIA: number;
  private readonly quimicaDobles: number;

  private eventos: EventoPartida[] = [];
  private slotHumano = 0;
  private activacionPendiente: ActivacionPendiente | null = null;
  private saquePendiente: { equipo: 0 | 1; id: TecnicaId } | null = null;
  private planRespuestaIA: PlanRespuestaIA | null = null;
  private choque: ChoqueTecnicas | null = null;
  private banner: VistaArcade['banner'] = null;
  private faseAnterior: TennisMatch['phase'] = 'serving';
  private saqueInicialResuelto = false;

  constructor(config: MatchConfig, opciones: OpcionesArcade, rng?: () => number) {
    this.match = new TennisMatch(config, rng);
    this.tecnicasActivas = opciones.tecnicasActivas;
    this.rng = rng ?? Math.random;
    this.velocidadChoqueIA = opciones.velocidadChoqueIA ?? 0.4;
    this.probabilisticaRespuestaIA = opciones.respuestaIA ?? 0.55;
    this.quimicaDobles = opciones.quimicaDobles ?? 50;

    const humano = this.tecnicasActivas
      ? (opciones.tecnicasHumano ?? ['meteoro_carmesi', 'serpiente_esmeralda', 'muralla_hielo'])
      : [];
    const rival = this.tecnicasActivas
      ? (opciones.tecnicasRival ?? ['serpiente_esmeralda', 'muralla_hielo'])
      : [];
    this.arcade = new SistemaArcade({
      humano,
      rival,
      equipadasHumano: opciones.equipadasHumano,
      equipadasRival: opciones.equipadasRival,
      saqueHumano: opciones.saqueHumano,
      saqueRival: opciones.saqueRival,
      espirituHumano: opciones.espirituHumano,
      espirituRival: opciones.espirituRival,
    });

    if (this.tecnicasActivas) {
      // Los rivales con técnicas propias usan el estilo jefe para atreverse con ellas.
      for (const actor of this.match.actors) {
        if (actor.team === 1 && actor.controller === 'ai' && this.arcade.equipos[1].equipadas.length > 0) {
          actor.style = 'jefe';
        }
      }
    }
  }

  get choqueActivo(): boolean {
    return Boolean(this.choque?.estado.activo);
  }

  private getEquipo(equipo: 0 | 1): EstadoEquipoArcade {
    return this.arcade.equipos[equipo];
  }

  private tecnicaHumanaActual(): TecnicaId | null {
    const eq = this.getEquipo(0);
    if (eq.equipadas.length === 0) return null;
    return eq.equipadas[this.slotHumano % eq.equipadas.length] ?? null;
  }

  /** Cambia la técnica seleccionada del jugador (rueda/teclas 1-3). */
  seleccionarSlot(slot: number): void {
    const eq = this.getEquipo(0);
    if (eq.equipadas.length === 0) return;
    this.slotHumano = ((slot % eq.equipadas.length) + eq.equipadas.length) % eq.equipadas.length;
  }

  private darEspiritu(equipo: 0 | 1, delta: number): void {
    if (!this.tecnicasActivas || delta === 0) return;
    const antes = this.getEquipo(equipo).espiritu;
    const valor = this.arcade.ganarEspiritu(equipo, delta);
    if (valor !== antes) {
      this.eventos.push({ type: 'espiritu', equipo, valor, delta: valor - antes });
    }
  }

  /* ==================== BUCLE PRINCIPAL ==================== */

  step(rawDt: number, inputOriginal: GameInputState, inputRemoto?: GameInputState): void {
    const dt = Math.min(0.05, Math.max(0, rawDt));
    if (dt <= 0) return;

    // Saltar la animación corta de técnica (Enter) y liberar el hitstop.
    if (this.banner && inputOriginal.skipPressed) {
      this.banner = null;
      this.match.hitstopTimer = 0;
    }

    // 1. Choque de técnicas: congela el partido mientras dura el minijuego.
    if (this.choque) {
      const estado = this.choque.estado;
      if (estado.activo) {
        if (inputOriginal.specialPressed || inputOriginal.anyConfirmPressed || inputOriginal.flatPressed) {
          this.choque.pulsarHumano();
        }
        const sigue = this.choque.actualizar(dt);
        this.eventos.push({ type: 'choque_inicio', estado: clonarChoque(estado) });
        if (!sigue) this.resolverChoque();
        return;
      }
      this.resolverChoque();
      return;
    }

    if (this.banner) {
      this.banner.edad += dt;
      if (this.banner.edad >= this.banner.duracion) this.banner = null;
    }

    if (!this.tecnicasActivas) {
      const entradaLimpia: GameInputState = { ...inputOriginal, specialPressed: false };
      const remotoLimpio = inputRemoto ? { ...inputRemoto, specialPressed: false } : undefined;
      this.match.step(dt, entradaLimpia, remotoLimpio);
      this.aplicarNervios();
      for (const ev of this.match.drainEvents()) {
        if (ev.type === 'hit' && ev.shot === 'special') continue;
        this.eventos.push(ev);
      }
      this.faseAnterior = this.match.phase;
      return;
    }

    const entrada: GameInputState = { ...inputOriginal };
    if (inputRemoto) {
      inputRemoto = { ...inputRemoto, specialPressed: false };
    }
    const humano = this.match.getHumanActor();
    const eqHumano = this.getEquipo(0);
    const esHumanoRival = !humano;

    // 2. Selección de técnica: teclas 1-3 o ciclo con Q/Back en individuales.
    if (entrada.tecnicaSlot !== undefined && Number.isFinite(entrada.tecnicaSlot)) {
      this.seleccionarSlot(Math.trunc(entrada.tecnicaSlot));
    } else if (
      entrada.orderPressed &&
      this.match.config.mode === 'singles' &&
      this.match.phase === 'rally' &&
      eqHumano.equipadas.length > 1
    ) {
      this.seleccionarSlot(this.slotHumano + 1);
      entrada.orderPressed = false;
      const nueva = this.tecnicaHumanaActual();
      if (nueva) {
        this.eventos.push({
          type: 'call',
          label: `TÉCNICA: ${TECNICAS[nueva].nombre.toUpperCase()}`,
          sub: `${TECNICAS[nueva].elemento.toUpperCase()} · pulsa ESPECIAL (Espacio/LB) para lanzarla`,
        });
      }
    }

    // 3. Activación de técnica humana.
    this.activacionPendiente = null;
    if (entrada.specialPressed) {
      if (this.match.phase === 'serving' && humano && this.match.getServerActor().id === humano.id) {
        const saque = eqHumano.saqueEquipado;
        if (saque && this.arcade.puedeActivar(0, saque, 'saque')) {
          this.saquePendiente = { equipo: 0, id: saque };
          this.eventos.push({
            type: 'call',
            label: `${TECNICAS[saque].nombre.toUpperCase()} CARGADO`,
            sub: 'Saca para ejecutar la técnica de saque',
          });
        }
        entrada.specialPressed = false;
      } else if (this.match.phase === 'rally' && humano && !esHumanoRival) {
        const elegida = this.tecnicaHumanaActual();
        const puede =
          elegida !== null &&
          TECNICAS[elegida].categoria !== 'saque' &&
          this.arcade.puedeActivar(0, elegida, TECNICAS[elegida].categoria);
        if (elegida && puede) {
          // El motor exige "con" para disparar el golpe especial: lo garantizamos.
          humano.con = Math.max(humano.con, COURT.SPECIAL_COST);
          this.activacionPendiente = {
            equipo: 0,
            id: elegida,
            nivel: eqHumano.tecnicas[elegida].nivel,
            potencia: 1,
          };
        } else {
          entrada.specialPressed = false;
          if (elegida) {
            const coste = costeTecnica(elegida, eqHumano.tecnicas[elegida].nivel);
            this.eventos.push({
              type: 'call',
              label: 'SIN ESPÍRITU SUFICIENTE',
              sub: `${TECNICAS[elegida].nombre} necesita ${coste} de Espíritu`,
            });
          }
        }
      } else {
        entrada.specialPressed = false;
      }
    }

    // 4. La IA rival también acumula "con" para desatar sus técnicas.
    this.prepareRivalTecnicas();

    // 5. Avanza el motor puro.
    this.faseAnterior = this.match.phase;
    this.match.step(dt, entrada, inputRemoto);
    this.procesarEventosMotor();
    this.postPaso(dt);
  }

  /** Ejecuta el golpe de fondo resuelto por las fases Retro Slam (partido congelado). */
  ejecutarGolpeFases(opciones: OpcionesGolpeFase): boolean {
    this.faseAnterior = this.match.phase;
    const ok = this.match.ejecutarGolpeFases(opciones);
    if (!ok) return false;
    if (this.tecnicasActivas) {
      this.procesarEventosMotor();
      this.postPaso(0);
    } else {
      for (const ev of this.match.drainEvents()) {
        if (ev.type === 'hit' && ev.shot === 'special') continue;
        this.eventos.push(ev);
      }
    }
    this.faseAnterior = this.match.phase;
    return true;
  }

  /** Ejecuta el saque resuelto por las fases Retro Slam (sin faltas injustas). */
  ejecutarSaqueFases(shotType: ShotType, opciones: OpcionesSaqueFase): boolean {
    const server = this.match.getServerActor();
    if (this.match.phase !== 'serving' || server.controller !== 'human') return false;
    this.faseAnterior = this.match.phase;
    this.match.executeServe(server, shotType, 'perfecto', 0, opciones);
    if (this.tecnicasActivas) {
      this.procesarEventosMotor();
      this.postPaso(0);
    } else {
      for (const ev of this.match.drainEvents()) {
        if (ev.type === 'hit' && ev.shot === 'special') continue;
        this.eventos.push(ev);
      }
    }
    this.faseAnterior = this.match.phase;
    return true;
  }

  private prepareRivalTecnicas(): void {
    const eqRival = this.getEquipo(1);
    if (this.match.phase !== 'rally') return;
    if (eqRival.equipadas.length === 0) return;
    for (const actor of this.match.actors) {
      if (actor.team !== 1 || actor.controller !== 'ai') continue;
      const alguna = eqRival.equipadas.some((id) => {
        const cat = TECNICAS[id].categoria;
        return cat !== 'saque' && this.arcade.puedeActivar(1, id, cat);
      });
      if (alguna) actor.con = Math.max(actor.con, COURT.SPECIAL_COST);
    }
  }

  private procesarEventosMotor(): void {
    const eventosMotor = this.match.drainEvents();
    const recienServido = this.faseAnterior === 'serving' && this.match.phase !== 'serving';

    for (const ev of eventosMotor) {
      if (ev.type === 'hit') {
        const actor = this.match.actors.find((a) => a.id === this.match.ball.lastActorId);
        const equipo = (actor?.team ?? 0) as 0 | 1;

        if (ev.shot === 'special') {
          this.procesarGolpeEspecial(equipo);
        } else if (recienServido && this.saquePendiente && this.saquePendiente.equipo === equipo) {
          const { id } = this.saquePendiente;
          this.saquePendiente = null;
          if (this.arcade.puedeActivar(equipo, id, 'saque')) {
            const nivel = this.arcade.consumir(equipo, id);
            const potencia = 1 + (nivel - 1) * 0.08;
            const uso = this.arcade.registrarUso(equipo, id);
            this.aplicarEfecto(equipo, id, nivel, potencia, { esSaque: true });
            this.emitirTecnica(equipo, id, nivel, potencia, uso.subioNivel, false);
            this.saquePendiente = null;
          }
        }

        // Espíritu por peloteo y timing perfecto.
        if (ev.quality === 'perfecto') {
          this.darEspiritu(equipo, ESPIRITU.GANANCIA_GOLPE + ESPIRITU.GANANCIA_PERFECTO);
        } else {
          this.darEspiritu(equipo, ESPIRITU.GANANCIA_GOLPE);
        }
      } else if (ev.type === 'bounce') {
        // Primer bote: la técnica en vuelo se apaga (el efecto ya hizo su trabajo).
        const enVuelo = this.arcade.enVuelo;
        if (enVuelo && this.match.ball.totalBounces >= 1) {
          this.arcade.enVuelo = null;
        }
      } else if (ev.type === 'point_end') {
        const ganador: 0 | 1 = ev.won === false ? 1 : 0;
        const perdedor: 0 | 1 = ganador === 0 ? 1 : 0;
        const riesgoso =
          ev.label === 'ACE' || ev.label === 'WINNER' || this.match.lastCall?.type === 'WINNER';
        this.darEspiritu(
          ganador,
          ESPIRITU.GANANCIA_PUNTO_GANADO + (riesgoso ? ESPIRITU.GANANCIA_PUNTO_ARRIESGADO : 0),
        );
        this.darEspiritu(perdedor, ESPIRITU.GANANCIA_PUNTO_PERDIDO);
        this.arcade.enVuelo = null;
        this.planRespuestaIA = null;
        this.activacionPendiente = null;
        this.saquePendiente = null;
      } else if (ev.type === 'call' && (ev.label === 'FALTA' || ev.label === 'LET')) {
        this.saquePendiente = null;
        this.arcade.enVuelo = null;
      }
      this.eventos.push(ev);
    }
  }

  /** En puntos decisivos la mano tiembla un poco más si la confianza es baja. */
  private aplicarNervios(): void {
    if (this.match.phase !== 'rally' || !this.match.timingHud.visible) return;
    if (!this.esPuntoDecisivo()) return;
    const humano = this.match.getHumanActor();
    if (!humano) return;
    const nervios = 1 - Math.min(100, Math.max(0, humano.con)) / 100;
    const temblor = Math.sin(this.match.elapsedSec * 12.3) * 0.05 * (0.3 + nervios * 0.7);
    this.match.timingHud.cursor = Math.min(1, Math.max(0, this.match.timingHud.cursor + temblor));
  }

  private esPuntoDecisivo(): boolean {
    const s = this.match.score;
    if (this.match.isMatchPoint()) return true;
    if (s.isTiebreak && Math.max(s.tiebreakPoints[0], s.tiebreakPoints[1]) >= 8) return true;
    if (!s.isTiebreak && s.points[0] >= 3 && s.points[1] >= 3) return true;
    return s.games[0] === s.games[1] && s.games[0] >= 4;
  }

  private emitirTecnica(
    equipo: 0 | 1,
    id: TecnicaId,
    nivel: number,
    potencia: number,
    subioNivel: boolean,
    neutralizada: boolean,
    reflejoDe?: TecnicaId,
    combo?: ComboDoblesDef | null,
  ): void {
    const def = TECNICAS[id];
    this.banner = {
      nombre: combo ? combo.nombre : def.nombre,
      elemento: def.elemento,
      equipo,
      edad: 0,
      duracion: combo ? DURACION_BANNER + 0.4 : DURACION_BANNER,
      etiqueta: combo
        ? `COMBO DE DOBLES · ${def.elemento.toUpperCase()} · ${def.categoria.toUpperCase()}`
        : `${equipo === 0 ? 'TU TÉCNICA' : 'TÉCNICA RIVAL'} · ${def.elemento.toUpperCase()} · ${def.categoria.toUpperCase()}`,
      descripcion: combo
        ? `${combo.descripcion} Poder ×${combo.multiplicador.toFixed(2)}`
        : def.descripcion,
      color: def.color,
      colorSecundario: def.colorSecundario,
      icono: def.icono,
    };
    this.eventos.push({
      type: 'tecnica',
      equipo,
      id,
      nivel,
      potencia,
      subioNivel,
      neutralizada,
      reflejoDe,
    });
  }

  /** Golpe especial detectado por el motor: técnica humana, respuesta o técnica IA. */
  private procesarGolpeEspecial(equipo: 0 | 1): void {
    const enVuelo = this.arcade.enVuelo;
    const esRivalEnVuelo = enVuelo !== null && enVuelo.equipo !== equipo;

    // A) El golpe especial responde a una técnica rival en vuelo → CHOQUE.
    if (esRivalEnVuelo && enVuelo) {
      if (this.activacionPendiente && this.activacionPendiente.equipo === equipo) {
        const pend = this.activacionPendiente;
        this.activacionPendiente = null;
        if (this.arcade.puedeActivar(equipo, pend.id, TECNICAS[pend.id].categoria)) {
          const nivel = this.arcade.consumir(equipo, pend.id);
          const potencia = 1 + (nivel - 1) * 0.08;
          const uso = this.arcade.registrarUso(equipo, pend.id);
          if (uso.subioNivel) {
            this.eventos.push({
              type: 'call',
              label: `¡${TECNICAS[pend.id].nombre.toUpperCase()} SUBIÓ A NIVEL ${uso.nivel}!`,
              sub: 'La técnica evoluciona con el uso',
            });
          }
          this.iniciarChoque(
            { equipo: enVuelo.equipo, id: enVuelo.id, nivel: enVuelo.nivel, potencia: enVuelo.potencia },
            { equipo, id: pend.id, nivel, potencia },
          );
          return;
        }
      }
      if (equipo === 1) {
        // La IA responde a un tiro especial humano: elige la mejor técnica disponible.
        const respuesta = this.elegirTecnicaRival(enVuelo.id, 'respuesta');
        if (respuesta && this.arcade.puedeActivar(1, respuesta, TECNICAS[respuesta].categoria)) {
          const nivel = this.arcade.consumir(1, respuesta);
          const potencia = 1 + (nivel - 1) * 0.08;
          this.arcade.registrarUso(1, respuesta);
          this.iniciarChoque(
            { equipo: enVuelo.equipo, id: enVuelo.id, nivel: enVuelo.nivel, potencia: enVuelo.potencia },
            { equipo, id: respuesta, nivel, potencia },
          );
          return;
        }
      }
    }

    // B) Técnica humana ofensiva/de defensa sin choque.
    if (equipo === 0) {
      const pend = this.activacionPendiente;
      this.activacionPendiente = null;
      if (!pend) return;
      if (!this.arcade.puedeActivar(0, pend.id, TECNICAS[pend.id].categoria)) return;
      const nivel = this.arcade.consumir(0, pend.id);
      let potencia = 1 + (nivel - 1) * 0.08;
      const uso = this.arcade.registrarUso(0, pend.id);
      const reflejoDe = this.reflejoDisponible(0, pend.id);
      // Combo de dobles según la química de la pareja.
      let combo: ComboDoblesDef | null = null;
      if (this.match.config.mode === 'doubles') {
        const humano = this.match.getHumanActor();
        const companero = this.match.actors.find((a) => a.team === 0 && a.id !== humano?.id);
        combo = comboParaTecnica(pend.id, this.quimicaDobles);
        if (combo && companero) {
          potencia *= combo.multiplicador;
          companero.con = Math.max(companero.con, COURT.SPECIAL_COST);
        } else {
          combo = null;
        }
      }
      const res = this.aplicarEfecto(0, pend.id, nivel, potencia, { reflejoDe });
      this.emitirTecnica(0, pend.id, nivel, potencia, uso.subioNivel, res.neutralizada, reflejoDe, combo);
      if (combo) {
        this.eventos.push({
          type: 'call',
          label: `¡COMBO DE DOBLES: ${combo.nombre.toUpperCase()}!`,
          sub: 'La química de la pareja potencia la técnica',
        });
      }
      if (res.neutralizada) {
        this.eventos.push({
          type: 'call',
          label: '¡MURALLA DE HIELO RIVAL!',
          sub: 'El escudo helado ha neutralizado tu técnica',
        });
      } else {
        this.programarRespuestaIA(pend.id);
      }
      return;
    }

    // C) Técnica ofensiva de la IA.
    const idRival = this.elegirTecnicaRival(null, 'ataque');
    if (!idRival) return;
    if (!this.arcade.puedeActivar(1, idRival, TECNICAS[idRival].categoria)) return;
    const nivel = this.arcade.consumir(1, idRival);
    const potencia = 1 + (nivel - 1) * 0.08;
    const uso = this.arcade.registrarUso(1, idRival);
    const reflejoDe = this.reflejoDisponible(1, idRival);
    const res = this.aplicarEfecto(1, idRival, nivel, potencia, { reflejoDe });
    this.emitirTecnica(1, idRival, nivel, potencia, uso.subioNivel, res.neutralizada, reflejoDe);
    if (res.neutralizada) {
      this.eventos.push({
        type: 'call',
        label: '¡MURALLA DE HIELO!',
        sub: 'Tu escudo helado ha frenado la técnica rival',
      });
    }
  }

  /** Si la técnica es Red Espejo y hay una técnica rival en vuelo, la refleja. */
  private reflejoDisponible(equipo: 0 | 1, id: TecnicaId): TecnicaId | undefined {
    if (id !== 'red_espejo') return undefined;
    const enVuelo = this.arcade.enVuelo;
    if (enVuelo && enVuelo.equipo !== equipo) return enVuelo.reflejoDe ?? enVuelo.id;
    return this.ultimaTecnicaRival[equipo === 0 ? 1 : 0] ?? undefined;
  }

  private ultimaTecnicaRival: [TecnicaId | null, TecnicaId | null] = [null, null];

  /** Elige una técnica del rival: para responder prefiere contrarrestos. */
  private elegirTecnicaRival(
    tecnicaEnemiga: TecnicaId | null,
    modo: 'ataque' | 'respuesta',
  ): TecnicaId | null {
    const eq = this.getEquipo(1);
    const disponibles = eq.equipadas.filter((id) => {
      const cat = TECNICAS[id].categoria;
      return cat !== 'saque' && this.arcade.puedeActivar(1, id, cat);
    });
    if (disponibles.length === 0) return null;
    if (tecnicaEnemiga) {
      const counter = disponibles.find((id) => tecnicaContrarresta(id, tecnicaEnemiga));
      if (counter) return counter;
    }
    if (modo === 'respuesta') {
      return disponibles[this.rng() < 0.5 ? 0 : disponibles.length - 1] ?? disponibles[0] ?? null;
    }
    // Ataque: mezcla aleatoria, ligeramente sesgada a la primera técnica equipada.
    if (disponibles.length === 1) return disponibles[0] ?? null;
    const idx = Math.floor(this.rng() * disponibles.length) % disponibles.length;
    return disponibles[idx] ?? disponibles[0] ?? null;
  }

  private programarRespuestaIA(tecnicaHumana: TecnicaId): void {
    const eq = this.getEquipo(1);
    const candidatas = eq.equipadas.filter((id) => {
      const cat = TECNICAS[id].categoria;
      return cat !== 'saque' && this.arcade.puedeActivar(1, id, cat);
    });
    if (candidatas.length === 0) return;
    const tieneCounter = candidatas.some((id) => tecnicaContrarresta(id, tecnicaHumana));
    const prob = Math.min(0.95, this.probabilisticaRespuestaIA * (tieneCounter ? 1.25 : 1));
    if (this.rng() > prob) return;
    const elegida = candidatas.find((id) => tecnicaContrarresta(id, tecnicaHumana)) ?? candidatas[0];
    if (!elegida) return;
    const nivel = eq.tecnicas[elegida].nivel;
    this.planRespuestaIA = {
      demora: 0.42 + this.rng() * 0.25,
      id: elegida,
      nivel,
      potencia: 1 + (nivel - 1) * 0.08,
    };
  }

  /* ==================== EFECTOS SOBRE LA BOLA ==================== */

  private aplicarEfecto(
    equipo: 0 | 1,
    id: TecnicaId,
    nivel: number,
    potencia: number,
    opciones?: { reflejoDe?: TecnicaId; esSaque?: boolean },
  ): { neutralizada: boolean } {
    const ball = this.match.ball;
    const reflejoDe = opciones?.reflejoDe;
    const real = reflejoDe ?? id;
    const actor = this.match.actors.find((a) => a.team === equipo && a.controller === (equipo === 0 ? 'human' : 'ai'))
      ?? this.match.actors.find((a) => a.team === equipo);
    this.ultimaTecnicaRival[equipo] = real;

    const velocidad = VELOCIDAD_TECNICA[real] * (1 + (nivel - 1) * 0.04);
    ball.vx *= velocidad;
    ball.vy *= velocidad;

    if (real === 'luna_falsa' && opciones?.esSaque) {
      // Parábola altísima: sube mucho y cae de golpe al pasar el punto más alto.
      ball.vx *= 0.92;
      ball.vy *= 0.92;
      ball.vz = Math.max(ball.vz, 9.5);
    } else if (real === 'trueno_vertical' && opciones?.esSaque) {
      ball.vz = Math.min(ball.vz, 0.9);
      ball.vx *= 1.08;
      ball.vy *= 1.08;
    } else if (real === 'meteoro_carmesi') {
      ball.vz -= 1.1;
    } else if (real === 'huracan_fantasma') {
      ball.vx *= 1.05;
      ball.vy *= 1.05;
    } else if (real === 'muralla_hielo') {
      ball.vz *= 0.8;
    }

    // Escudo de hielo rival: neutraliza el efecto antes de que nazca.
    const res = this.arcade.lanzarEnVuelo({
      id,
      equipo,
      nivel,
      edad: 0,
      potencia,
      reflejoDe,
    });
    if (res.neutralizada) {
      return { neutralizada: true };
    }

    if (real === 'paso_relampago' && actor) {
      // Recuperación instantánea a la posición base (paso eléctrico).
      actor.x = 0;
      actor.y = equipo === 0 ? COURT.HALF_Y - 1.3 : -(COURT.HALF_Y - 1.3);
      actor.diveTimer = 0;
    }

    return { neutralizada: false };
  }

  private postPaso(dt: number): void {
    const ball = this.match.ball;
    const enVuelo = this.arcade.enVuelo;

    // Nueva jugada / nuevo saque: reiniciar escudos y planear saque rival.
    if (this.match.phase === 'serving' && this.faseAnterior !== 'serving') {
      this.getEquipo(0).escudoHielo = false;
      this.getEquipo(1).escudoHielo = false;
      this.planRespuestaIA = null;
      this.saquePendiente = null;
      this.activacionPendiente = null;
      this.saquearRivalSiProcede();
    }
    if (!this.saqueInicialResuelto) {
      this.saqueInicialResuelto = true;
      if (this.match.phase === 'serving') this.saquearRivalSiProcede();
    }

    if (enVuelo && ball.inPlay && this.match.phase === 'rally') {
      if (ball.lastTeam !== enVuelo.equipo) {
        this.arcade.enVuelo = null;
      } else {
        enVuelo.edad += dt;
        const real = enVuelo.reflejoDe ?? enVuelo.id;
        if (real === 'serpiente_esmeralda') {
          // Zigzag lateral determinista basado en la edad de la bola.
          const fase = ball.age * 10.5 + enVuelo.equipo * Math.PI;
          ball.vx += Math.cos(fase) * 21 * dt;
        } else if (real === 'luna_falsa') {
          if (ball.vz < 1.2) ball.vz -= 17 * dt;
        } else if (real === 'trueno_vertical') {
          if (enVuelo.edad < 0.45) ball.vz -= 6.5 * dt;
        } else if (real === 'meteoro_carmesi') {
          ball.vz -= 1.4 * dt;
        }
      }
    } else if (!ball.inPlay || this.match.phase === 'point_over' || this.match.phase === 'serving') {
      if (this.match.phase === 'point_over' || this.match.phase === 'match_over') {
        this.arcade.enVuelo = null;
      }
    }

    this.aplicarNervios();

    // Respuesta de la IA a un tiro especial humano.
    if (this.planRespuestaIA && this.match.phase === 'rally' && ball.inPlay) {
      const enVueloAhora = this.arcade.enVuelo;
      if (!enVueloAhora || enVueloAhora.equipo !== 0) {
        this.planRespuestaIA = null;
      } else {
        this.planRespuestaIA.demora -= dt;
        if (this.planRespuestaIA.demora <= 0) {
          const plan = this.planRespuestaIA;
          this.planRespuestaIA = null;
          if (this.arcade.puedeActivar(1, plan.id, TECNICAS[plan.id].categoria)) {
            const nivel = this.arcade.consumir(1, plan.id);
            const potencia = 1 + (nivel - 1) * 0.08;
            this.arcade.registrarUso(1, plan.id);
            this.iniciarChoque(
              {
                equipo: 0,
                id: enVueloAhora.id,
                nivel: enVueloAhora.nivel,
                potencia: enVueloAhora.potencia,
              },
              { equipo: 1, id: plan.id, nivel, potencia },
            );
          }
        }
      }
    }
  }

  private saquearRivalSiProcede(): void {
    const eqRival = this.getEquipo(1);
    const saque = eqRival.saqueEquipado;
    if (!saque) return;
    const server = this.match.getServerActor();
    if (server.team !== 1) return;
    if (!this.arcade.puedeActivar(1, saque, 'saque')) return;
    if (this.rng() < 0.55) {
      this.saquePendiente = { equipo: 1, id: saque };
    }
  }

  /* ==================== CHOQUE DE TÉCNICAS ==================== */

  private iniciarChoque(
    atacante: { equipo: 0 | 1; id: TecnicaId; nivel: number; potencia: number },
    defensor: { equipo: 0 | 1; id: TecnicaId; nivel: number; potencia: number },
  ): void {
    this.arcade.registrarUso(defensor.equipo, defensor.id);
    this.choque = new ChoqueTecnicas({
      atacante,
      defensor,
      velocidadIA: this.velocidadChoqueIA,
    });
    this.eventos.push({ type: 'choque_inicio', estado: clonarChoque(this.choque.estado) });
  }

  /** Entrada de pulsación del minijuego de choque (botones/teclado). */
  pulsarChoque(): void {
    if (this.choque?.estado.activo) {
      this.choque.pulsarHumano();
    }
  }

  private resolverChoque(): void {
    const choque = this.choque;
    if (!choque) return;
    this.choque = null;
    const e = choque.estado;
    const ganador: 0 | 1 = e.resultado ?? (e.progreso[0] >= e.progreso[1] ? 0 : 1);
    const tecnicaGanadora = ganador === e.defensor.equipo ? e.defensor : e.atacante;
    const perdedor: 0 | 1 = ganador === 0 ? 1 : 0;

    // El ganador relanza su técnica desde su raqueta hacia el campo rival.
    this.relanzarTecnica(
      ganador,
      perdedor,
      {
        id: tecnicaGanadora.id,
        nivel: tecnicaGanadora.nivel,
        potencia: 1 + (tecnicaGanadora.nivel - 1) * 0.08,
      },
      e.atacante.id,
    );

    this.darEspiritu(ganador, 10);
    this.darEspiritu(perdedor, 4);

    const estadoFinal = clonarChoque(e);
    this.eventos.push({
      type: 'choque_fin',
      ganador,
      estado: estadoFinal,
      humanaGana: ganador === 0,
    });
    this.eventos.push({
      type: 'call',
      label: ganador === 0 ? '¡CHOQUE GANADO!' : 'CHOQUE PERDIDO',
      sub:
        ganador === 0
          ? `${TECNICAS[tecnicaGanadora.id].nombre} se impone`
          : `La técnica rival ${TECNICAS[tecnicaGanadora.id].nombre} sigue viva`,
    });
  }

  private relanzarTecnica(
    ganador: 0 | 1,
    perdedor: 0 | 1,
    tecnica: { id: TecnicaId; nivel: number; potencia: number },
    tecnicaAtacante: TecnicaId,
  ): void {
    const ball = this.match.ball;
    const rng = this.rng;
    const halfX = this.match.config.mode === 'doubles' ? COURT.DOUBLES_HALF_X : COURT.SINGLES_HALF_X;
    const lanzador =
      this.match.actors.find((a) => a.team === ganador && a.controller === (ganador === 0 ? 'human' : 'ai')) ??
      this.match.actors.find((a) => a.team === ganador);
    if (!lanzador) return;

    const signo = ganador === 0 ? -1 : 1;
    const targetX = (rng() * 2 - 1) * halfX * 0.62;
    const targetY = signo * (COURT.HALF_Y - 2.2 - rng() * 1.6);
    const startX = lanzador.x;
    const startY = ganador === 0 ? Math.min(lanzador.y, COURT.HALF_Y - 0.2) : Math.max(lanzador.y, -(COURT.HALF_Y - 0.2));
    const startZ = 1.25;

    // Red Espejo: si gana el choque, refleja el efecto de la técnica atacante.
    const reflejo =
      tecnica.id === 'red_espejo' && tecnicaAtacante !== 'red_espejo'
        ? tecnicaAtacante
        : undefined;

    const solved = solveBallisticShot({
      startX,
      startY,
      startZ,
      targetX,
      targetY,
      shotType: 'special',
      spinX: 0,
      spinY: 0.1,
      speedScale: 1.05 * tecnica.potencia,
    });

    ball.x = startX;
    ball.y = startY;
    ball.z = startZ;
    ball.vx = solved.vx;
    ball.vy = solved.vy;
    ball.vz = solved.vz;
    ball.spinX = 0;
    ball.spinY = 0.1;
    ball.shotType = 'special';
    ball.lastTeam = ganador;
    ball.lastActorId = lanzador.id;
    ball.serveActive = false;
    ball.totalBounces = 0;
    ball.bouncesOnSide = [0, 0];
    ball.netTouched = false;
    ball.firstBouncePos = null;
    ball.inPlay = true;
    ball.age = 0;
    ball.trail = [];
    ball.lastSpeedKmh = solved.speedKmh;

    lanzador.swingTimer = 0.32;
    lanzador.swingType = 'special';
    lanzador.hitCooldown = 0.3;

    // El perdedor del choque queda desequilibrado un instante.
    for (const a of this.match.actors) {
      if (a.team === perdedor) {
        a.offBalance = 0.9;
        a.splitStepTimer = 0.3;
      }
    }

    this.match.hitstopTimer = 0.08;
    this.match.cameraShake = 0.7;
    this.match.flashTimer = 0.16;

    this.arcade.enVuelo = null;
    const res = this.aplicarEfecto(ganador, tecnica.id, tecnica.nivel, tecnica.potencia, {
      reflejoDe: reflejo,
    });
    const uso = this.arcade.registrarUso(ganador, tecnica.id);
    this.emitirTecnica(ganador, tecnica.id, tecnica.nivel, tecnica.potencia, uso.subioNivel, res.neutralizada, reflejo);
  }

  /* ==================== CONSULTAS ==================== */

  drainEvents(): EventoPartida[] {
    const out = this.eventos;
    this.eventos = [];
    return out;
  }

  buildSummary(): MatchSummary {
    return this.match.buildSummary();
  }

  getVista(): VistaArcade {
    const eqH = this.getEquipo(0);
    const eqR = this.getEquipo(1);
    const enVuelo = this.arcade.enVuelo;
    const real = enVuelo ? (enVuelo.reflejoDe ?? enVuelo.id) : null;
    const bolaVisible = !(
      real === 'huracan_fantasma' &&
      enVuelo !== null &&
      enVuelo.edad > 0.09 &&
      enVuelo.edad < 0.36
    );
    const actual = this.tecnicaHumanaActual();
    const costeActual = actual ? costeTecnica(actual, eqH.tecnicas[actual].nivel) : 0;
    return {
      activa: this.tecnicasActivas,
      espiritu: [eqH.espiritu, eqR.espiritu],
      enVuelo: enVuelo ? { ...enVuelo } : null,
      efectoReal: real,
      bolaVisible,
      escudoHielo: [eqH.escudoHielo, eqR.escudoHielo],
      choque: this.choque ? clonarChoque(this.choque.estado) : null,
      banner: this.banner ? { ...this.banner } : null,
      presion: this.esPuntoDecisivo(),
      humano: {
        equipadas: [...eqH.equipadas],
        slot: this.slotHumano,
        actual,
        saque: eqH.saqueEquipado,
        costeActual,
        nivelActual: actual ? eqH.tecnicas[actual].nivel : 1,
      },
      rival: {
        equipadas: [...eqR.equipadas],
        saque: eqR.saqueEquipado,
      },
    };
  }
}

function clonarChoque(e: EstadoChoque): EstadoChoque {
  return {
    ...e,
    atacante: { ...e.atacante },
    defensor: { ...e.defensor },
    progreso: [e.progreso[0], e.progreso[1]],
  };
}

/** Helper defensivo para técnicas personalizadas por historia/carrera. */
export function normalizarTecnicas(valores: readonly string[]): TecnicaId[] {
  const out: TecnicaId[] = [];
  for (const v of valores) {
    if (esTecnicaId(v) && !out.includes(v)) out.push(v);
  }
  return out;
}


