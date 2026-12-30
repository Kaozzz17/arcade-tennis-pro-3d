import * as THREE from 'three';
import type { ActorState } from '../types/game';

export class PlayerRig3D {
  readonly group = new THREE.Group();
  readonly actorId: string;
  private readonly torso: THREE.Mesh;
  private readonly headGroup = new THREE.Group();
  private readonly rightArmPivot = new THREE.Group();
  private readonly leftArmPivot = new THREE.Group();
  private readonly leftLegPivot = new THREE.Group();
  private readonly rightLegPivot = new THREE.Group();
  private readonly chargeRing: THREE.Mesh;
  private readonly shadowBlob: THREE.Mesh;
  private readonly shirtMat: THREE.MeshStandardMaterial;
  private readonly shortsMat: THREE.MeshStandardMaterial;
  private readonly hairMat: THREE.MeshStandardMaterial;
  private readonly skinMat: THREE.MeshStandardMaterial;
  private stridePhase = 0;

  constructor(actor: ActorState) {
    this.actorId = actor.id;

    const ropa = { roughness: 0.72, metalness: 0.02 };
    const piel = { roughness: 0.86, metalness: 0 };
    this.shirtMat = new THREE.MeshStandardMaterial({ color: actor.shirt, ...ropa });
    this.shortsMat = new THREE.MeshStandardMaterial({ color: actor.shorts, ...ropa });
    this.hairMat = new THREE.MeshStandardMaterial({ color: actor.pelo, ...piel });
    this.skinMat = new THREE.MeshStandardMaterial({ color: actor.piel, ...piel });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0xe9eeeb, roughness: 0.54 });
    const suelaMat = new THREE.MeshStandardMaterial({ color: 0x182226, roughness: 0.85 });

    // Sombra circular suave de contacto.
    this.shadowBlob = new THREE.Mesh(
      new THREE.CircleGeometry(0.48, 28),
      new THREE.MeshBasicMaterial({
        color: 0x07100d,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      }),
    );
    this.shadowBlob.rotation.x = -Math.PI / 2;
    this.shadowBlob.position.y = 0.02;
    this.group.add(this.shadowBlob);

    // Aura fina y circular para carga de golpe.
    const ringGeo = new THREE.RingGeometry(0.48, 0.54, 48);
    this.chargeRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0xd6fe00,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.chargeRing.rotation.x = -Math.PI / 2;
    this.chargeRing.position.y = 0.04;
    this.group.add(this.chargeRing);

    // Piernas articuladas con silueta curva y zapatillas con suela separada.
    const legGeo = new THREE.CapsuleGeometry(0.085, 0.34, 4, 8);
    const lLeg = new THREE.Mesh(legGeo, this.skinMat);
    lLeg.position.y = -0.31;
    lLeg.castShadow = true;
    const lShoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.19, 3, 8), shoeMat);
    lShoe.rotation.x = Math.PI / 2;
    lShoe.position.set(0, -0.57, 0.13);
    const lSole = new THREE.Mesh(new THREE.CapsuleGeometry(0.092, 0.19, 3, 8), suelaMat);
    lSole.rotation.x = Math.PI / 2;
    lSole.position.set(0, -0.615, 0.13);
    this.leftLegPivot.add(lLeg, lShoe, lSole);
    this.leftLegPivot.position.set(-0.15, 0.76, 0);

    const rLeg = new THREE.Mesh(legGeo, this.skinMat);
    rLeg.position.y = -0.31;
    rLeg.castShadow = true;
    const rShoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.19, 3, 8), shoeMat);
    rShoe.rotation.x = Math.PI / 2;
    rShoe.position.set(0, -0.57, 0.13);
    const rSole = new THREE.Mesh(new THREE.CapsuleGeometry(0.092, 0.19, 3, 8), suelaMat);
    rSole.rotation.x = Math.PI / 2;
    rSole.position.set(0, -0.615, 0.13);
    this.rightLegPivot.add(rLeg, rShoe, rSole);
    this.rightLegPivot.position.set(0.15, 0.76, 0);
    this.group.add(this.leftLegPivot, this.rightLegPivot);

    // Pantalón y torso con volúmenes orgánicos de atleta estilizado.
    const shorts = new THREE.Mesh(new THREE.CapsuleGeometry(0.23, 0.12, 4, 10), this.shortsMat);
    shorts.scale.set(1, 0.68, 0.76);
    shorts.position.y = 0.87;
    shorts.castShadow = true;
    this.group.add(shorts);

    this.torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.235, 0.34, 5, 10), this.shirtMat);
    this.torso.scale.z = 0.76;
    this.torso.position.y = 1.28;
    this.torso.castShadow = true;
    this.group.add(this.torso);

    // Rostro, cabello y cinta con geometrías suaves.
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12), this.skinMat);
    head.castShadow = true;
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.176, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      this.hairMat,
    );
    hair.position.y = 0.04;
    const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.155, 12, 10), this.hairMat);
    hair.scale.set(1, 0.75, 1);
    hairBack.position.set(0, -0.025, -0.035);
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.164, 0.018, 6, 20),
      new THREE.MeshBasicMaterial({ color: actor.team === 0 ? 0xd6fe00 : 0xff4d4d }),
    );
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.065;
    this.headGroup.add(hairBack, head, hair, band);
    this.headGroup.position.y = 1.78;
    this.group.add(this.headGroup);

    // Brazos con volumen cilíndrico articulado.
    const armGeo = new THREE.CapsuleGeometry(0.065, 0.34, 4, 8);
    const lArm = new THREE.Mesh(armGeo, this.skinMat);
    lArm.position.y = -0.19;
    lArm.castShadow = true;
    this.leftArmPivot.add(lArm);
    this.leftArmPivot.position.set(-0.29, 1.48, 0);
    this.group.add(this.leftArmPivot);

    // Brazo dominante y raqueta ovalada con cuerdas.
    const rArm = new THREE.Mesh(armGeo, this.skinMat);
    rArm.position.y = -0.19;
    rArm.castShadow = true;
    const racket = new THREE.Group();
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.023, 0.028, 0.42, 8),
      new THREE.MeshStandardMaterial({ color: 0x182429, roughness: 0.7 }),
    );
    handle.position.y = 0.2;
    const frameMat = new THREE.MeshStandardMaterial({
      color: actor.team === 0 ? 0xd6fe00 : 0x38bdf8,
      roughness: 0.46,
      metalness: 0.22,
    });
    const marco = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 8, 28), frameMat);
    marco.scale.set(0.78, 1.18, 1);
    marco.position.y = 0.58;
    const puntosCuerda: THREE.Vector3[] = [];
    for (let i = -3; i <= 3; i += 1) {
      const x = i * 0.045;
      const semiAlto = 0.19 * Math.sqrt(Math.max(0, 1 - (x * x) / 0.032));
      puntosCuerda.push(
        new THREE.Vector3(x, 0.58 - semiAlto, 0.008),
        new THREE.Vector3(x, 0.58 + semiAlto, 0.008),
      );
    }
    for (let i = -4; i <= 4; i += 1) {
      const y = 0.58 + i * 0.04;
      const semiAncho = 0.15 * Math.sqrt(Math.max(0, 1 - ((y - 0.58) ** 2) / 0.052));
      puntosCuerda.push(
        new THREE.Vector3(-semiAncho, y, 0.009),
        new THREE.Vector3(semiAncho, y, 0.009),
      );
    }
    const cuerdasGeo = new THREE.BufferGeometry().setFromPoints(puntosCuerda);
    const cuerdas = new THREE.LineSegments(
      cuerdasGeo,
      new THREE.LineBasicMaterial({ color: 0xeaf0ed, transparent: true, opacity: 0.64 }),
    );
    racket.add(handle, marco, cuerdas);
    racket.position.set(0, -0.45, 0.05);
    racket.rotation.x = Math.PI * 0.42;
    this.rightArmPivot.add(rArm, racket);
    this.rightArmPivot.position.set(0.29, 1.48, 0);
    this.group.add(this.rightArmPivot);
  }

  update(actor: ActorState, timeSec: number, dt: number): void {
    // Sync appearance
    this.shirtMat.color.set(actor.shirt);
    this.shortsMat.color.set(actor.shorts);
    this.hairMat.color.set(actor.pelo);
    this.skinMat.color.set(actor.piel);

    // Coordinate mapping: sim (x, y, z) -> Three.js (x, z, y)
    this.group.position.set(actor.x, 0, actor.y);

    const speed = Math.hypot(actor.vx, actor.vy);
    const faceAngle = actor.team === 0 ? Math.PI : 0;
    this.group.rotation.y = faceAngle;

    // Reset dynamic pose
    this.group.rotation.z = 0;
    this.group.rotation.x = 0;
    this.torso.rotation.z = 0;
    let bodyY: number;

    if (actor.diveTimer > 0) {
      // Acrobatic dive plank
      this.group.rotation.z = actor.diveDirX >= 0 ? -0.95 : 0.95;
      bodyY = 0.35;
      this.rightArmPivot.rotation.set(-1.3, 0, -0.4);
      this.leftArmPivot.rotation.set(-0.8, 0, 0.35);
    } else if (actor.celebrationTimer > 0) {
      // Trophy / fist pump bounce
      bodyY = Math.abs(Math.sin(timeSec * 9)) * 0.26;
      this.rightArmPivot.rotation.set(-2.6 + Math.sin(timeSec * 13) * 0.25, 0, -0.2);
      this.leftArmPivot.rotation.set(-2.1 + Math.cos(timeSec * 11) * 0.2, 0, 0.35);
    } else if (speed > 0.4) {
      this.stridePhase += dt * (4.5 + speed * 1.6);
      const s = Math.sin(this.stridePhase);
      this.leftLegPivot.rotation.x = s * 0.62;
      this.rightLegPivot.rotation.x = -s * 0.62;
      this.leftArmPivot.rotation.x = -s * 0.5;
      bodyY = Math.abs(Math.cos(this.stridePhase)) * 0.09;
      this.torso.rotation.z = actor.vx * -0.025;
      if (actor.slideTimer > 0) {
        this.group.rotation.x = -0.2;
        this.group.rotation.z = actor.vx >= 0 ? -0.12 : 0.12;
      }
    } else {
      this.leftLegPivot.rotation.x *= 0.8;
      this.rightLegPivot.rotation.x *= 0.8;
      this.leftArmPivot.rotation.x *= 0.8;
      const splitBounce = actor.splitStepTimer > 0 ? Math.sin(timeSec * 22) * 0.1 : Math.sin(timeSec * 3.5) * 0.025;
      bodyY = Math.max(0, splitBounce);
    }

    // Swing animation (pose diferenciada por tipo de golpe)
    if (actor.swingTimer > 0) {
      const p = Math.max(0, Math.min(1, 1 - actor.swingTimer / 0.32));
      const arc = Math.sin(p * Math.PI);
      switch (actor.swingType) {
        case 'smash':
          this.rightArmPivot.rotation.set(-2.75 + p * 2.7, 0, -0.15);
          this.leftArmPivot.rotation.set(-0.9 + p * 0.4, 0, 0.25);
          this.torso.rotation.x = -0.16 + p * 0.38;
          bodyY = Math.max(bodyY, arc * 0.16);
          break;
        case 'special':
          this.rightArmPivot.rotation.set(-2.9 + p * 3.2, -0.8 + p * 1.6, -0.6);
          this.leftArmPivot.rotation.set(-1.2 + p * 0.5, 0.5, 0.4);
          this.torso.rotation.y = -0.7 + p * 1.4;
          this.torso.rotation.x = 0.12;
          bodyY = Math.max(bodyY, arc * 0.14);
          break;
        case 'topspin':
          this.rightArmPivot.rotation.set(-1.35 + arc * 0.4, -1.25 + p * 2.7, -0.35);
          this.leftArmPivot.rotation.set(-0.5, 0.2, 0.3);
          this.torso.rotation.y = -0.38 + p * 0.78;
          bodyY = Math.max(bodyY, arc * 0.07);
          break;
        case 'slice':
          this.rightArmPivot.rotation.set(-0.2 - p * 1.2, -1.3 + p * 2.4, -0.55);
          this.leftArmPivot.rotation.set(-0.4, 0.25, 0.35);
          this.torso.rotation.y = -0.28 + p * 0.52;
          this.torso.rotation.x = 0.1;
          break;
        case 'lob':
        case 'drop':
          this.rightArmPivot.rotation.set(-0.7 - arc * 0.9, -1.0 + p * 2.0, -0.4);
          this.torso.rotation.y = -0.2 + p * 0.4;
          break;
        case 'volley':
          this.rightArmPivot.rotation.set(-1.1, -0.9 + p * 1.5, -0.3);
          this.leftArmPivot.rotation.set(-0.6, 0.15, 0.35);
          this.torso.rotation.y = -0.18 + p * 0.36;
          break;
        default:
          this.rightArmPivot.rotation.set(-0.95 - arc * 0.55, -1.25 + p * 2.85, -0.35);
          this.leftArmPivot.rotation.set(-0.45, 0.2, 0.3);
          this.torso.rotation.y = -0.32 + p * 0.68;
          break;
      }
    } else if (actor.charging) {
      this.rightArmPivot.rotation.set(-0.55, -1.1, -0.45);
      this.leftArmPivot.rotation.set(-0.3, 0.2, 0.25);
      this.torso.rotation.y = -0.35;
      this.torso.rotation.x = 0.06;
    } else if (actor.celebrationTimer <= 0 && actor.diveTimer <= 0) {
      this.rightArmPivot.rotation.set(-0.4, 0.25, -0.2);
      this.leftArmPivot.rotation.set(0, 0, 0);
      this.torso.rotation.y *= 0.85;
      this.torso.rotation.x *= 0.85;
    }

    this.group.position.y = bodyY;

    // Early charge / Special ready aura ring
    const ringMat = this.chargeRing.material as THREE.MeshBasicMaterial;
    if (actor.charging) {
      ringMat.opacity = 0.45 + actor.charge * 0.45;
      ringMat.color.setHex(actor.isPowerShot ? 0xfb923c : 0xd6fe00);
      const sc = 0.9 + actor.charge * 0.65;
      this.chargeRing.scale.setScalar(sc);
    } else if (actor.con >= 60 && actor.controller === 'human') {
      ringMat.opacity = 0.25 + Math.sin(timeSec * 8) * 0.14;
      ringMat.color.setHex(0xd6fe00);
      this.chargeRing.scale.setScalar(1.15);
    } else {
      ringMat.opacity = 0;
    }
  }
}
