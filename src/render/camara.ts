import * as THREE from 'three';
import type { TennisMatch } from '../engine/partido';
import type { CameraMode } from '../types/game';

/**
 * Cámara con interpolación exponencial: el seguimiento no depende de la tasa
 * de refresco y amortigua tanto el encuadre como la mirada.
 */
export class CamaraPartido {
  private readonly camara: THREE.PerspectiveCamera;
  private readonly posicionObjetivo = new THREE.Vector3(0, 13.1, 34.5);
  private readonly miradaObjetivo = new THREE.Vector3(0, 1.1, -2);
  private readonly posicionSuave = new THREE.Vector3(0, 13.1, 34.5);
  private readonly miradaSuave = new THREE.Vector3(0, 1.1, -2);
  private modo: CameraMode = 'pro';

  constructor(camara: THREE.PerspectiveCamera) {
    this.camara = camara;
    this.camara.position.copy(this.posicionSuave);
    this.camara.lookAt(this.miradaSuave);
  }

  establecerModo(modo: CameraMode): void {
    this.modo = modo;
  }

  actualizar(
    partido: TennisMatch,
    dt: number,
    esMenu: boolean,
    tiempo: number,
  ): void {
    const humano = partido.getHumanActor();
    const seguimientoX = humano?.x ?? partido.ball.x * 0.25;
    let fov: number;

    if (partido.hawkeye.active) {
      this.posicionObjetivo.set(
        partido.hawkeye.x + 2.7,
        2.5,
        partido.hawkeye.y + 3.6,
      );
      this.miradaObjetivo.set(partido.hawkeye.x, 0.12, partido.hawkeye.y);
      fov = 38;
    } else if (esMenu) {
      this.posicionObjetivo.set(
        Math.sin(tiempo * 0.11) * 13,
        10.8,
        28.5 + Math.cos(tiempo * 0.11) * 2.5,
      );
      this.miradaObjetivo.set(0, 1.2, -2);
      fov = 45;
    } else if (this.modo === 'broadcast') {
      // Cámara alta diagonal para leer la táctica y las líneas a la vez.
      this.posicionObjetivo.set(-15.5, 21, 21);
      this.miradaObjetivo.set(0, 0.7, -0.2);
      fov = 47;
    } else if (this.modo === 'low') {
      // Cámara dinámica: más baja y con seguimiento moderado del intercambio.
      this.posicionObjetivo.set(seguimientoX * 0.22, 6.8, 21.5);
      this.miradaObjetivo.set(partido.ball.x * 0.2, 1.25, -2.8);
      fov = 46;
    } else {
      // Broadcast principal centrado detrás del fondo, con la pista rival despejada.
      const zoomSaque = partido.phase === 'serving' ? 1 : 0;
      this.posicionObjetivo.set(
        seguimientoX * 0.1 + partido.ball.x * 0.035 + 1,
        13.1 - zoomSaque * 0.55,
        34.5 - zoomSaque * 1.5,
      );
      this.miradaObjetivo.set(partido.ball.x * 0.08, 1.1, -2);
      fov = 45 - zoomSaque * 1.6;
    }

    const amortiguacion = 1 - Math.exp(-Math.max(0, dt) * 3.6);
    this.posicionSuave.lerp(this.posicionObjetivo, amortiguacion);
    this.miradaSuave.lerp(this.miradaObjetivo, amortiguacion);
    this.camara.position.copy(this.posicionSuave);

    // Vibración amortiguada y periódica, sin saltos aleatorios de encuadre.
    const fuerza = Math.max(0, partido.cameraShake);
    this.camara.position.x += Math.sin(tiempo * 37) * fuerza * 0.12;
    this.camara.position.y += Math.cos(tiempo * 31) * fuerza * 0.08;
    this.camara.lookAt(this.miradaSuave);

    if (Math.abs(this.camara.fov - fov) > 0.02) {
      this.camara.fov += (fov - this.camara.fov) * amortiguacion;
      this.camara.updateProjectionMatrix();
    }
  }
}
