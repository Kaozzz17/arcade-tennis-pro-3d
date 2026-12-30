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

    const flat = { flatShading: true, roughness: 1, metalness: 0 };
    this.shirtMat = new THREE.MeshStandardMaterial({ color: actor.shirt, ...flat });
    this.shortsMat = new THREE.MeshStandardMaterial({ color: actor.shorts, ...flat });
    this.hairMat = new THREE.MeshStandardMaterial({ color: actor.pelo, ...flat });
    this.skinMat = new THREE.MeshStandardMaterial({ color: actor.piel, ...flat });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, ...flat });

    // Contact shadow (square voxel footprint)
    this.shadowBlob = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.95),
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
      }),
    );
    this.shadowBlob.rotation.x = -Math.PI / 2;
    this.shadowBlob.position.y = 0.02;
    this.group.add(this.shadowBlob);

    // Charge aura ring (Virtua Tennis "Charge Early") — square outline
    const ringGeo = new THREE.RingGeometry(0.48, 0.62, 4);
    ringGeo.rotateZ(Math.PI / 4);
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

    // Legs (blocky)
    const legGeo = new THREE.BoxGeometry(0.17, 0.56, 0.17);
    const lLeg = new THREE.Mesh(legGeo, this.skinMat);
    lLeg.position.y = -0.35;
    lLeg.castShadow = true;
    const lShoe = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.1, 0.3), shoeMat);
    lShoe.position.set(0, -0.68, 0.06);
    this.leftLegPivot.add(lLeg, lShoe);
    this.leftLegPivot.position.set(-0.15, 0.76, 0);

    const rLeg = new THREE.Mesh(legGeo, this.skinMat);
    rLeg.position.y = -0.35;
    rLeg.castShadow = true;
    const rShoe = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.1, 0.3), shoeMat);
    rShoe.position.set(0, -0.68, 0.06);
    this.rightLegPivot.add(rLeg, rShoe);
    this.rightLegPivot.position.set(0.15, 0.76, 0);
    this.group.add(this.leftLegPivot, this.rightLegPivot);

    // Shorts
    const shorts = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.3), this.shortsMat);
    shorts.position.y = 0.82;
    shorts.castShadow = true;
    this.group.add(shorts);

    // Torso (voxel block)
    this.torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.56, 0.26), this.shirtMat);
    this.torso.position.y = 1.24;
    this.torso.castShadow = true;
    this.group.add(this.torso);

    // Head + hair cap + headband (all cubes)
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), this.skinMat);
    head.castShadow = true;
    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.36), this.hairMat);
    hair.position.y = 0.15;
    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.08), this.hairMat);
    hairBack.position.set(0, 0.06, -0.16);
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(0.375, 0.055, 0.375),
      new THREE.MeshBasicMaterial({ color: actor.team === 0 ? 0xd6fe00 : 0xff4d4d }),
    );
    band.position.y = 0.07;
    this.headGroup.add(hairBack, head, hair, band);
    this.headGroup.position.y = 1.72;
    this.group.add(this.headGroup);

    // Left arm (blocky)
    const armGeo = new THREE.BoxGeometry(0.13, 0.5, 0.13);
    const lArm = new THREE.Mesh(armGeo, this.skinMat);
    lArm.position.y = -0.25;
    lArm.castShadow = true;
    this.leftArmPivot.add(lArm);
    this.leftArmPivot.position.set(-0.29, 1.46, 0);
    this.group.add(this.leftArmPivot);

    // Right arm + square voxel racket
    const rArm = new THREE.Mesh(armGeo, this.skinMat);
    rArm.position.y = -0.25;
    rArm.castShadow = true;
    const racket = new THREE.Group();
    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.42, 0.055),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, ...flat }),
    );
    handle.position.y = 0.2;
    const frameMat = new THREE.MeshStandardMaterial({
      color: actor.team === 0 ? 0xd6fe00 : 0x38bdf8,
      ...flat,
    });
    const frameW = 0.34;
    const frameH = 0.4;
    const bar = 0.05;
    const frameY = 0.58;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(frameW, bar, 0.055), frameMat);
    topBar.position.set(0, frameY + frameH / 2 - bar / 2, 0);
    const bottomBar = new THREE.Mesh(new THREE.BoxGeometry(frameW, bar, 0.055), frameMat);
    bottomBar.position.set(0, frameY - frameH / 2 + bar / 2, 0);
    const leftBar = new THREE.Mesh(new THREE.BoxGeometry(bar, frameH - bar * 2, 0.055), frameMat);
    leftBar.position.set(-frameW / 2 + bar / 2, frameY, 0);
    const rightBar = new THREE.Mesh(
      new THREE.BoxGeometry(bar, frameH - bar * 2, 0.055),
      frameMat,
    );
    rightBar.position.set(frameW / 2 - bar / 2, frameY, 0);
    const strings = new THREE.Mesh(
      new THREE.PlaneGeometry(frameW - bar * 2, frameH - bar * 2),
      new THREE.MeshBasicMaterial({
        color: 0xf8fafc,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
      }),
    );
    strings.position.y = frameY;
    racket.add(handle, strings, topBar, bottomBar, leftBar, rightBar);
    racket.position.set(0, -0.45, 0.05);
    racket.rotation.x = Math.PI * 0.42;
    this.rightArmPivot.add(rArm, racket);
    this.rightArmPivot.position.set(0.29, 1.46, 0);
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
