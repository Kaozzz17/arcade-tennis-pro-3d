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
}

export class CourtFX {
  readonly root = new THREE.Group();
  private readonly netGeo: THREE.PlaneGeometry;
  private readonly netBaseY: Float32Array;
  private readonly netTexture: THREE.CanvasTexture;
  private readonly trailGeo: THREE.BufferGeometry;
  private readonly trailMat: THREE.LineBasicMaterial;
  private readonly marksGroup = new THREE.Group();
  private readonly markMeshPool: THREE.Mesh[] = [];
  private readonly particlePoints: THREE.Points;
  private readonly particlePositions: Float32Array;
  private readonly particleColors: Float32Array;
  private readonly particles: Particle[] = [];
  private readonly maxParticles = 180;
  private readonly hawkeyeGroup = new THREE.Group();
  private readonly hawkeyeRing: THREE.Mesh;
  private readonly hawkeyeDot: THREE.Mesh;

  constructor() {
    // Catenary 3D net mesh
    const netWidth = (COURT.DOUBLES_HALF_X + 0.48) * 2;
    this.netGeo = new THREE.PlaneGeometry(netWidth, COURT.NET_HEIGHT_POST, 32, 6);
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
      roughness: 0.8,
    });
    const netMesh = new THREE.Mesh(this.netGeo, netMat);
    netMesh.castShadow = true;
    this.root.add(netMesh);

    // Ball trail ribbon (Line)
    this.trailGeo = new THREE.BufferGeometry();
    const maxPts = 24;
    this.trailGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(maxPts * 3), 3),
    );
    this.trailMat = new THREE.LineBasicMaterial({
      color: 0xd6fe00,
      transparent: true,
      opacity: 0.85,
    });
    const trailLine = new THREE.Line(this.trailGeo, this.trailMat);
    this.root.add(trailLine);

    // Clay footprint/bounce mark pool
    this.root.add(this.marksGroup);
    const markGeo = new THREE.CircleGeometry(0.16, 12);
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

    // Particle pool (dust & sparks)
    this.particlePositions = new Float32Array(this.maxParticles * 3);
    this.particleColors = new Float32Array(this.maxParticles * 3);
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(this.particlePositions, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(this.particleColors, 3));
    const pMat = new THREE.PointsMaterial({
      size: 0.14,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.particlePoints = new THREE.Points(pGeo, pMat);
    this.particlePoints.frustumCulled = false;
    this.root.add(this.particlePoints);

    // Hawk-Eye 3D landing marker
    this.hawkeyeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.28, 32),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, side: THREE.DoubleSide }),
    );
    this.hawkeyeRing.rotation.x = -Math.PI / 2;
    this.hawkeyeRing.position.y = 0.03;

    this.hawkeyeDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.08, 18),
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
      });
      const idx = (this.particles.length - 1) * 3;
      this.particleColors[idx] = col.r;
      this.particleColors[idx + 1] = col.g;
      this.particleColors[idx + 2] = col.b;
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

    // 2. Ball trail
    const trailPos = this.trailGeo.attributes.position as THREE.BufferAttribute;
    const len = ball.trail.length;
    let isSpecial = false;
    for (let i = 0; i < 24; i += 1) {
      const pt = ball.trail[Math.max(0, len - 24 + i)];
      if (pt) {
        trailPos.setXYZ(i, pt.x, pt.z, pt.y);
        if (pt.special) isSpecial = true;
      } else {
        trailPos.setXYZ(i, ball.x, ball.z, ball.y);
      }
    }
    trailPos.needsUpdate = true;
    this.trailGeo.setDrawRange(0, ball.inPlay ? Math.min(24, len) : 0);
    this.trailMat.color.setHex(isSpecial ? 0xd6fe00 : 0xffffff);
    this.trailMat.opacity = isSpecial ? 0.92 : 0.45;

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

    // 4. Particles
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
        this.particlePositions[i * 3] = p.x;
        this.particlePositions[i * 3 + 1] = p.y;
        this.particlePositions[i * 3 + 2] = p.z;
      } else {
        this.particlePositions[i * 3] = 0;
        this.particlePositions[i * 3 + 1] = -99;
        this.particlePositions[i * 3 + 2] = 0;
      }
    }
    (this.particlePoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.particlePoints.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;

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
  }
}
