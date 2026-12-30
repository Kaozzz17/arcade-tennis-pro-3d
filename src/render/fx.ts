import * as THREE from 'three';
import { COURT } from '../core/constants';
import type { BallState, CourtMark, HawkeyeState } from '../types/game';
import { createNetTexture } from './textures';

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  cr: number;
  cg: number;
  cb: number;
}

export class CourtFX {
  readonly root = new THREE.Group();
  private readonly netGeo: THREE.PlaneGeometry;
  private readonly netBaseY: Float32Array;
  private readonly netTexture: THREE.CanvasTexture;
  private readonly trailGeo: THREE.BufferGeometry;
  private readonly trailMat: THREE.MeshBasicMaterial;
  private readonly trailMesh: THREE.InstancedMesh;
  private readonly trailDummy = new THREE.Object3D();
  private readonly trailColor = new THREE.Color();
  private readonly trailHeadNormal = new THREE.Color(0xeaffff);
  private readonly trailTailNormal = new THREE.Color(0x24b7d2);
  private readonly trailHeadEspecial = new THREE.Color(0xe7ff38);
  private readonly trailTailEspecial = new THREE.Color(0xff4dc8);
  private readonly trailMax = 24;
  private readonly marksGroup = new THREE.Group();
  private readonly markMeshPool: THREE.Mesh[] = [];
  private readonly particleGeo: THREE.BufferGeometry;
  private readonly particleMesh: THREE.InstancedMesh;
  private readonly particleDummy = new THREE.Object3D();
  private readonly particleColor = new THREE.Color();
  private readonly particles: Particle[] = [];
  private readonly maxParticles = 180;
  private readonly hawkeyeGroup = new THREE.Group();
  private readonly hawkeyeRing: THREE.Mesh;
  private readonly hawkeyeDot: THREE.Mesh;

  constructor() {
    // Malla de red con curvatura tensada y textura procedural de alta resolución.
    const netWidth = (COURT.DOUBLES_HALF_X + 0.48) * 2;
    this.netGeo = new THREE.PlaneGeometry(netWidth, COURT.NET_HEIGHT_POST, 64, 12);
    this.netTexture = createNetTexture();
    const pos = this.netGeo.attributes.position as THREE.BufferAttribute;
    this.netBaseY = new Float32Array(pos.count);

    for (let i = 0; i < pos.count; i += 1) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const normX = Math.min(1, Math.abs(px) / (netWidth / 2));
      const topH =
        COURT.NET_HEIGHT_CENTER + (COURT.NET_HEIGHT_POST - COURT.NET_HEIGHT_CENTER) * normX;
      // Map y from [-H/2, H/2] to [0, topH]
      const t = (py + COURT.NET_HEIGHT_POST / 2) / COURT.NET_HEIGHT_POST;
      const newY = t * topH;
      pos.setY(i, newY);
      this.netBaseY[i] = newY;
    }
    pos.needsUpdate = true;

    const netMat = new THREE.MeshStandardMaterial({
      map: this.netTexture,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide,
      roughness: 0.88,
      metalness: 0,
    });
    const netMesh = new THREE.Mesh(this.netGeo, netMat);
    netMesh.castShadow = true;
    this.root.add(netMesh);

    // Estela de partículas redondas con degradado según velocidad y efecto.
    this.trailGeo = new THREE.SphereGeometry(0.085, 10, 8);
    this.trailMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.trailMesh = new THREE.InstancedMesh(this.trailGeo, this.trailMat, this.trailMax);
    this.trailMesh.frustumCulled = false;
    for (let i = 0; i < this.trailMax; i += 1) {
      this.trailDummy.position.set(0, -99, 0);
      this.trailDummy.scale.setScalar(0);
      this.trailDummy.updateMatrix();
      this.trailMesh.setMatrixAt(i, this.trailDummy.matrix);
      this.trailMesh.setColorAt(i, this.trailHeadNormal);
    }
    this.trailMesh.instanceMatrix.needsUpdate = true;
    if (this.trailMesh.instanceColor) this.trailMesh.instanceColor.needsUpdate = true;
    this.root.add(this.trailMesh);

    // Clay footprint/bounce mark pool (square voxel decals)
    this.root.add(this.marksGroup);
    const markGeo = new THREE.PlaneGeometry(0.32, 0.32);
    for (let i = 0; i < 48; i += 1) {
      const mesh = new THREE.Mesh(
        markGeo,
        new THREE.MeshBasicMaterial({
          color: 0x3b180a,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        }),
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.markMeshPool.push(mesh);
      this.marksGroup.add(mesh);
    }

    // Partículas de polvo y destello con facetas suaves, agrupadas por instancias.
    this.particleGeo = new THREE.IcosahedronGeometry(0.085, 0);
    const pMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    this.particleMesh = new THREE.InstancedMesh(this.particleGeo, pMat, this.maxParticles);
    this.particleMesh.frustumCulled = false;
    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < this.maxParticles; i += 1) {
      this.particleDummy.position.set(0, -99, 0);
      this.particleDummy.scale.setScalar(0);
      this.particleDummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.particleDummy.matrix);
      this.particleMesh.setColorAt(i, white);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.root.add(this.particleMesh);

    // Hawk-Eye 3D landing marker (square pixel frame + square dot)
    const hkRingGeo = new THREE.RingGeometry(0.22, 0.34, 4);
    hkRingGeo.rotateZ(Math.PI / 4);
    this.hawkeyeRing = new THREE.Mesh(
      hkRingGeo,
      new THREE.MeshBasicMaterial({ color: 0x4ade80, side: THREE.DoubleSide }),
    );
    this.hawkeyeRing.rotation.x = -Math.PI / 2;
    this.hawkeyeRing.position.y = 0.03;

    this.hawkeyeDot = new THREE.Mesh(
      new THREE.PlaneGeometry(0.16, 0.16),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, side: THREE.DoubleSide }),
    );
    this.hawkeyeDot.rotation.x = -Math.PI / 2;
    this.hawkeyeDot.position.y = 0.04;

    this.hawkeyeGroup.add(this.hawkeyeRing, this.hawkeyeDot);
    this.hawkeyeGroup.visible = false;
    this.root.add(this.hawkeyeGroup);
  }

  spawnBurst(x: number, y: number, z: number, colorHex: string, count = 14, speed = 3.6): void {
    const col = new THREE.Color(colorHex);
    for (let i = 0; i < count; i += 1) {
      if (this.particles.length >= this.maxParticles) {
        this.particles.shift();
      }
      const angle = Math.random() * Math.PI * 2;
      const spd = (0.4 + Math.random() * 0.8) * speed;
      this.particles.push({
        x,
        y: Math.max(0.05, z),
        z: y,
        vx: Math.cos(angle) * spd,
        vy: 1.2 + Math.random() * 2.5,
        vz: Math.sin(angle) * spd,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.28,
        cr: col.r,
        cg: col.g,
        cb: col.b,
      });
    }
  }

  update(
    dt: number,
    ball: BallState,
    marks: CourtMark[],
    netRipple: { active: boolean; x: number; intensity: number; age: number },
    hawkeye: HawkeyeState,
  ): void {
    // 1. Net ripple deformation
    const pos = this.netGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i += 1) {
      const px = pos.getX(i);
      const baseH = this.netBaseY[i] ?? 0;
      if (netRipple.active && baseH > 0.05) {
        const dist = Math.abs(px - netRipple.x);
        const falloff = Math.exp(-dist * 0.55);
        const wave = Math.sin(netRipple.age * 36 - dist * 2.2) * 0.16 * netRipple.intensity * falloff;
        pos.setZ(i, wave * (baseH / COURT.NET_HEIGHT_POST));
      } else {
        pos.setZ(i, 0);
      }
    }
    pos.needsUpdate = true;

    // 2. Ball trail (voxel cubes, scaled up towards the ball)
    const len = ball.trail.length;
    const active = ball.inPlay ? Math.min(this.trailMax, len) : 0;
    const inicioTraza = Math.max(0, len - active);
    const isSpecial = ball.trail.slice(inicioTraza).some((pt) => pt.special);
    const cabeza = isSpecial ? this.trailHeadEspecial : this.trailHeadNormal;
    const cola = isSpecial ? this.trailTailEspecial : this.trailTailNormal;
    for (let i = 0; i < this.trailMax; i += 1) {
      if (i < active) {
        const pt = ball.trail[Math.max(0, len - this.trailMax + i)]!;
        const t = active > 1 ? i / (active - 1) : 1;
        this.trailDummy.position.set(pt.x, pt.z, pt.y);
        this.trailDummy.rotation.set(i * 0.4, i * 0.25, i * 0.3);
        this.trailDummy.scale.setScalar(0.35 + t * 0.75);
        this.trailColor.copy(cola).lerp(cabeza, t);
      } else {
        this.trailDummy.position.set(0, -99, 0);
        this.trailDummy.scale.setScalar(0);
        this.trailColor.copy(this.trailHeadNormal);
      }
      this.trailDummy.updateMatrix();
      this.trailMesh.setMatrixAt(i, this.trailDummy.matrix);
      this.trailMesh.setColorAt(i, this.trailColor);
    }
    this.trailMesh.instanceMatrix.needsUpdate = true;
    if (this.trailMesh.instanceColor) this.trailMesh.instanceColor.needsUpdate = true;
    this.trailMat.color.setHex(0xffffff);
    this.trailMat.opacity = isSpecial ? 0.9 : 0.68;

    // 3. Clay court marks
    for (let i = 0; i < this.markMeshPool.length; i += 1) {
      const mesh = this.markMeshPool[i]!;
      const mark = marks[i];
      if (!mark) {
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;
      mesh.position.set(mark.x, 0.014, mark.y);
      mesh.scale.set(mark.kind === 'slide' ? 2.4 : 1.0, mark.kind === 'slide' ? 0.6 : 1.0, 1);
      mesh.rotation.z = mark.angle;
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, 0.52 * (1 - mark.age / 28));
    }

    // 4. Particles (voxel cubes)
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i]!;
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 9.5 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.02, p.y + p.vy * dt);
      p.z += p.vz * dt;
    }

    for (let i = 0; i < this.maxParticles; i += 1) {
      const p = this.particles[i];
      if (p) {
        const remaining = 1 - p.life / p.maxLife;
        this.particleDummy.position.set(p.x, p.y, p.z);
        this.particleDummy.rotation.set(p.life * 9 + i, p.life * 7, i * 0.5);
        this.particleDummy.scale.setScalar(0.55 + remaining * 0.75);
        this.particleColor.setRGB(p.cr, p.cg, p.cb);
      } else {
        this.particleDummy.position.set(0, -99, 0);
        this.particleDummy.scale.setScalar(0);
        this.particleColor.setRGB(1, 1, 1);
      }
      this.particleDummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.particleDummy.matrix);
      this.particleMesh.setColorAt(i, this.particleColor);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;

    // 5. Hawk-Eye marker
    if (hawkeye.active) {
      this.hawkeyeGroup.visible = true;
      this.hawkeyeGroup.position.set(hawkeye.x, 0, hawkeye.y);
      const col = hawkeye.inBounds ? 0x4ade80 : 0xff4d4d;
      (this.hawkeyeRing.material as THREE.MeshBasicMaterial).color.setHex(col);
      (this.hawkeyeDot.material as THREE.MeshBasicMaterial).color.setHex(col);
      const pulse = 1 + Math.sin(hawkeye.timer * 10) * 0.25;
      this.hawkeyeRing.scale.setScalar(pulse);
    } else {
      this.hawkeyeGroup.visible = false;
    }
  }

  dispose(): void {
    this.netGeo.dispose();
    this.netTexture.dispose();
    this.trailGeo.dispose();
    this.particleGeo.dispose();
    this.markMeshPool[0]?.geometry.dispose();
  }
}
