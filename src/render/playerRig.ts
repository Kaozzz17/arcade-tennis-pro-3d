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

    this.shirtMat = new THREE.MeshStandardMaterial({ color: actor.shirt, roughness: 0.62 });
    this.shortsMat = new THREE.MeshStandardMaterial({ color: actor.shorts, roughness: 0.72 });
    this.hairMat = new THREE.MeshStandardMaterial({ color: actor.pelo, roughness: 0.85 });
    this.skinMat = new THREE.MeshStandardMaterial({ color: actor.piel, roughness: 0.68 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });

    // Contact shadow
    this.shadowBlob = new THREE.Mesh(
      new THREE.CircleGeometry(0.46, 16),
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      }),
    );
    this.shadowBlob.rotation.x = -Math.PI / 2;
    this.shadowBlob.position.y = 0.02;
    this.group.add(this.shadowBlob);

    // Charge aura ring (Virtua Tennis "Charge Early")
    this.chargeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.48, 0.62, 28),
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

    // Legs
    const legGeo = new THREE.CapsuleGeometry(0.09, 0.46, 4, 8);
    const lLeg = new THREE.Mesh(legGeo, this.skinMat);
    lLeg.position.y = -0.34;
    lLeg.castShadow = true;
    const lShoe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.28), shoeMat);
    lShoe.position.set(0, -0.68, 0.06);
    this.leftLegPivot.add(lLeg, lShoe);
    this.leftLegPivot.position.set(-0.15, 0.76, 0);

    const rLeg = new THREE.Mesh(legGeo, this.skinMat);
    rLeg.position.y = -0.34;
    rLeg.castShadow = true;
    const rShoe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.28), shoeMat);
    rShoe.position.set(0, -0.68, 0.06);
    this.rightLegPivot.add(rLeg, rShoe);
    this.rightLegPivot.position.set(0.15, 0.76, 0);
    this.group.add(this.leftLegPivot, this.rightLegPivot);

    // Shorts
    const shorts = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.28, 0.28), this.shortsMat);
    shorts.position.y = 0.82;
    shorts.castShadow = true;
    this.group.add(shorts);

    // Torso
    this.torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.34, 6, 10), this.shirtMat);
    this.torso.position.y = 1.24;
    this.torso.castShadow = true;
    this.group.add(this.torso);

    // Head + hair + headband
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.175, 14, 12), this.skinMat);
    head.castShadow = true;
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.185, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
      this.hairMat,
    );
    hair.position.y = 0.02;
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.172, 0.022, 6, 18),
      new THREE.MeshBasicMaterial({ color: actor.team === 0 ? 0xd6fe00 : 0xff4d4d }),
    );
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.07;
    this.headGroup.add(head, hair, band);
    this.headGroup.position.y = 1.72;
    this.group.add(this.headGroup);

    // Left arm
    const armGeo = new THREE.CapsuleGeometry(0.065, 0.42, 4, 8);
    const lArm = new THREE.Mesh(armGeo, this.skinMat);
    lArm.position.y = -0.22;
    lArm.castShadow = true;
    this.leftArmPivot.add(lArm);
    this.leftArmPivot.position.set(-0.29, 1.46, 0);
    this.group.add(this.leftArmPivot);

    // Right arm + Racket
    const rArm = new THREE.Mesh(armGeo, this.skinMat);
    rArm.position.y = -0.22;
    rArm.castShadow = true;
    const racket = new THREE.Group();
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.026, 0.46, 6),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }),
    );
    handle.position.y = 0.22;
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.165, 0.018, 6, 18),
      new THREE.MeshStandardMaterial({
        color: actor.team === 0 ? 0xd6fe00 : 0x38bdf8,
        roughness: 0.25,
        metalness: 0.65,
      }),
    );
    rim.scale.set(0.84, 1.15, 1);
    rim.position.y = 0.56;
    const strings = new THREE.Mesh(
      new THREE.CircleGeometry(0.155, 14),
      new THREE.MeshBasicMaterial({
        color: 0xf8fafc,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
      }),
    );
    strings.scale.set(0.84, 1.15, 1);
    strings.position.y = 0.56;
    racket.add(handle, rim, strings);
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
    let bodyY: number;

    if (actor.diveTimer > 0) {
      // Acrobatic dive plank
      this.group.rotation.z = actor.diveDirX >= 0 ? -0.95 : 0.95;
      bodyY = 0.35;
      this.rightArmPivot.rotation.set(-1.3, 0, -0.4);
    } else if (actor.celebrationTimer > 0) {
      // Trophy / fist pump bounce
      bodyY = Math.abs(Math.sin(timeSec * 8)) * 0.22;
      this.rightArmPivot.rotation.set(-2.5 + Math.sin(timeSec * 12) * 0.2, 0, -0.2);
      this.leftArmPivot.rotation.set(-1.8, 0, 0.3);
    } else if (speed > 0.4) {
      this.stridePhase += dt * (4 + speed * 1.4);
      const s = Math.sin(this.stridePhase);
      this.leftLegPivot.rotation.x = s * 0.58;
      this.rightLegPivot.rotation.x = -s * 0.58;
      this.leftArmPivot.rotation.x = -s * 0.45;
      bodyY = Math.abs(Math.cos(this.stridePhase)) * 0.08;
      if (actor.slideTimer > 0) {
        this.group.rotation.x = -0.18;
      }
    } else {
      this.leftLegPivot.rotation.x *= 0.8;
      this.rightLegPivot.rotation.x *= 0.8;
      this.leftArmPivot.rotation.x *= 0.8;
      const splitBounce = actor.splitStepTimer > 0 ? Math.sin(timeSec * 22) * 0.09 : Math.sin(timeSec * 3.5) * 0.025;
      bodyY = Math.max(0, splitBounce);
    }

    // Swing animation
    if (actor.swingTimer > 0) {
      const p = 1 - actor.swingTimer / 0.3;
      if (actor.swingType === 'smash' || actor.swingType === 'special') {
        this.rightArmPivot.rotation.set(-2.6 + p * 2.4, 0, -0.15);
        this.torso.rotation.x = 0.14;
      } else {
        this.rightArmPivot.rotation.set(-0.9 - Math.sin(p * Math.PI) * 0.7, -1.2 + p * 2.8, -0.35);
        this.torso.rotation.y = -0.3 + p * 0.65;
      }
    } else if (actor.charging) {
      this.rightArmPivot.rotation.set(-0.55, -1.1, -0.45);
      this.torso.rotation.y = -0.35;
      this.torso.rotation.x = 0.06;
    } else if (actor.celebrationTimer <= 0 && actor.diveTimer <= 0) {
      this.rightArmPivot.rotation.set(-0.4, 0.25, -0.2);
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
