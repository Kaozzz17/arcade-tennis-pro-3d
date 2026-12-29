import * as THREE from 'three';
import { COURT, SURFACES } from '../core/constants';
import type { SurfaceId } from '../types/game';
import {
  createCourtTexture,
  createLedBoardTexture,
  LiveScoreboardTexture,
  type ScoreboardTextureData,
} from './textures';

export class StadiumBuilder {
  readonly root = new THREE.Group();
  readonly liveScoreboard = new LiveScoreboardTexture();
  private courtMesh: THREE.Mesh;
  private courtTexture: THREE.CanvasTexture;
  private ledTexture: THREE.CanvasTexture;
  private crowdMesh: THREE.InstancedMesh;
  private crowdBasePositions: Array<{ x: number; y: number; z: number; phase: number; speed: number }> = [];
  private currentSurface: SurfaceId;
  private excitement = 0;

  constructor(surface: SurfaceId) {
    this.currentSurface = surface;

    const totalW = (COURT.DOUBLES_HALF_X + COURT.RUNOFF_X) * 2;
    const totalL = (COURT.HALF_Y + COURT.RUNOFF_Y) * 2;

    // Ground arena apron
    const apronGeo = new THREE.PlaneGeometry(78, 92);
    const apronMat = new THREE.MeshStandardMaterial({
      color: 0x0b111d,
      roughness: 0.92,
      metalness: 0.08,
    });
    const apron = new THREE.Mesh(apronGeo, apronMat);
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.02;
    apron.receiveShadow = true;
    this.root.add(apron);

    // Main court plane
    this.courtTexture = createCourtTexture(surface);
    const courtGeo = new THREE.PlaneGeometry(totalW, totalL);
    const courtMat = new THREE.MeshStandardMaterial({
      map: this.courtTexture,
      roughness: surface === 'hierba' ? 0.92 : surface === 'tierra' ? 0.95 : 0.72,
      metalness: 0.02,
    });
    this.courtMesh = new THREE.Mesh(courtGeo, courtMat);
    this.courtMesh.rotation.x = -Math.PI / 2;
    this.courtMesh.receiveShadow = true;
    this.root.add(this.courtMesh);

    // LED perimeter boards
    this.ledTexture = createLedBoardTexture(
      `ARCADE TENNIS PRO · ${SURFACES[surface].name.toUpperCase()}`,
      '#d6fe00',
    );
    const ledMat = new THREE.MeshStandardMaterial({
      map: this.ledTexture,
      emissive: 0xffffff,
      emissiveMap: this.ledTexture,
      emissiveIntensity: 0.42,
      roughness: 0.4,
    });
    const backLedGeo = new THREE.BoxGeometry(totalW + 0.8, 1.05, 0.25);
    const backLed = new THREE.Mesh(backLedGeo, ledMat);
    backLed.position.set(0, 0.52, -totalL / 2 - 0.15);
    this.root.add(backLed);

    const sideLedGeo = new THREE.BoxGeometry(0.25, 1.0, totalL + 0.5);
    const leftLed = new THREE.Mesh(sideLedGeo, ledMat);
    leftLed.position.set(-totalW / 2 - 0.15, 0.5, 0);
    const rightLed = new THREE.Mesh(sideLedGeo, ledMat);
    rightLed.position.set(totalW / 2 + 0.15, 0.5, 0);
    this.root.add(leftLed, rightLed);

    // Stadium tiered stands
    const standMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.88,
      metalness: 0.12,
    });
    for (let tier = 0; tier < 4; tier += 1) {
      const h = 1.45 + tier * 1.4;
      const offset = 2.6 + tier * 1.65;
      const sideStand = new THREE.BoxGeometry(1.7, h, totalL + 8 + tier * 2);
      const lMesh = new THREE.Mesh(sideStand, standMat);
      lMesh.position.set(-totalW / 2 - offset, h / 2, 0);
      const rMesh = new THREE.Mesh(sideStand, standMat);
      rMesh.position.set(totalW / 2 + offset, h / 2, 0);
      this.root.add(lMesh, rMesh);

      const farStand = new THREE.BoxGeometry(totalW + 10 + tier * 4, h, 1.7);
      const fMesh = new THREE.Mesh(farStand, standMat);
      fMesh.position.set(0, h / 2, -totalL / 2 - offset);
      this.root.add(fMesh);
    }

    // Instanced animated crowd
    const crowdGeo = new THREE.CapsuleGeometry(0.24, 0.42, 4, 6);
    const crowdMat = new THREE.MeshStandardMaterial({
      roughness: 0.78,
      metalness: 0.05,
    });

    const crowdSlots: Array<{ x: number; y: number; z: number; phase: number; speed: number }> = [];
    for (let tier = 0; tier < 4; tier += 1) {
      const y = 1.85 + tier * 1.4;
      const offset = 2.55 + tier * 1.65;
      for (let z = -totalL / 2; z <= totalL / 2; z += 1.35) {
        crowdSlots.push({
          x: -totalW / 2 - offset,
          y,
          z: z + (Math.random() - 0.5) * 0.25,
          phase: Math.random() * Math.PI * 2,
          speed: 1.8 + Math.random() * 1.4,
        });
        crowdSlots.push({
          x: totalW / 2 + offset,
          y,
          z: z + (Math.random() - 0.5) * 0.25,
          phase: Math.random() * Math.PI * 2,
          speed: 1.8 + Math.random() * 1.4,
        });
      }
      for (let x = -totalW / 2; x <= totalW / 2; x += 1.35) {
        crowdSlots.push({
          x: x + (Math.random() - 0.5) * 0.25,
          y,
          z: -totalL / 2 - offset,
          phase: Math.random() * Math.PI * 2,
          speed: 1.8 + Math.random() * 1.4,
        });
      }
    }

    this.crowdBasePositions = crowdSlots;
    this.crowdMesh = new THREE.InstancedMesh(crowdGeo, crowdMat, crowdSlots.length);
    const dummy = new THREE.Object3D();
    const palette = [0x38bdf8, 0xf8fafc, 0xfacc15, 0x94a3b8, 0xfb923c, 0xd6fe00, 0x475569, 0xef4444];
    const tmpColor = new THREE.Color();

    crowdSlots.forEach((slot, i) => {
      dummy.position.set(slot.x, slot.y, slot.z);
      dummy.scale.setScalar(0.9 + Math.random() * 0.22);
      dummy.updateMatrix();
      this.crowdMesh.setMatrixAt(i, dummy.matrix);
      tmpColor.setHex(palette[i % palette.length] ?? 0x94a3b8);
      this.crowdMesh.setColorAt(i, tmpColor);
    });
    this.crowdMesh.instanceMatrix.needsUpdate = true;
    if (this.crowdMesh.instanceColor) this.crowdMesh.instanceColor.needsUpdate = true;
    this.root.add(this.crowdMesh);

    // Live 3D scoreboard on the far stand
    const boardFrame = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 3.6, 0.35),
      new THREE.MeshStandardMaterial({ color: 0x0b101b, metalness: 0.5, roughness: 0.4 }),
    );
    boardFrame.position.set(0, 8.6, -totalL / 2 - 4.2);
    this.root.add(boardFrame);

    const boardFace = new THREE.Mesh(
      new THREE.PlaneGeometry(6.8, 3.3),
      new THREE.MeshBasicMaterial({ map: this.liveScoreboard.texture }),
    );
    boardFace.position.set(0, 8.6, -totalL / 2 - 4.0);
    this.root.add(boardFace);

    // Umpire chair
    const chairMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.4 });
    const chair = new THREE.Group();
    const legGeo = new THREE.CylinderGeometry(0.06, 0.06, 2.25, 8);
    const offsets = [
      [-0.4, -0.4],
      [0.4, -0.4],
      [-0.4, 0.4],
      [0.4, 0.4],
    ];
    for (const [ox, oz] of offsets) {
      const leg = new THREE.Mesh(legGeo, chairMat);
      leg.position.set(ox!, 1.12, oz!);
      chair.add(leg);
    }
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.95), chairMat);
    seat.position.set(0, 2.25, 0);
    const back = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.85, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xd6fe00, roughness: 0.5 }),
    );
    back.position.set(0, 2.7, -0.42);
    chair.add(seat, back);
    chair.position.set(-(COURT.DOUBLES_HALF_X + 1.45), 0, 0);
    this.root.add(chair);

    // 4 stadium floodlight towers
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.35 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfefce8 });
    const towerCoords = [
      [-totalW / 2 - 8.5, -totalL / 2 - 7],
      [totalW / 2 + 8.5, -totalL / 2 - 7],
      [-totalW / 2 - 8.5, totalL / 2 + 7],
      [totalW / 2 + 8.5, totalL / 2 + 7],
    ];
    for (const [tx, tz] of towerCoords) {
      const tower = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.4, 17, 10), poleMat);
      pole.position.y = 8.5;
      const head = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.3, 0.5), poleMat);
      head.position.y = 17;
      head.lookAt(0, 0, 0);
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 1.0), bulbMat);
      panel.position.set(0, 0, 0.28);
      head.add(panel);
      tower.add(pole, head);
      tower.position.set(tx!, 0, tz!);
      this.root.add(tower);
    }

    // Net posts
    const postMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 });
    const postGeo = new THREE.CylinderGeometry(0.06, 0.06, COURT.NET_HEIGHT_POST + 0.06, 12);
    const lPost = new THREE.Mesh(postGeo, postMat);
    lPost.position.set(-(COURT.DOUBLES_HALF_X + 0.48), COURT.NET_HEIGHT_POST / 2, 0);
    lPost.castShadow = true;
    const rPost = new THREE.Mesh(postGeo, postMat);
    rPost.position.set(COURT.DOUBLES_HALF_X + 0.48, COURT.NET_HEIGHT_POST / 2, 0);
    rPost.castShadow = true;
    this.root.add(lPost, rPost);
  }

  setSurface(surface: SurfaceId): void {
    if (surface === this.currentSurface) return;
    this.currentSurface = surface;

    const oldCourt = this.courtTexture;
    this.courtTexture = createCourtTexture(surface);
    const mat = this.courtMesh.material as THREE.MeshStandardMaterial;
    mat.map = this.courtTexture;
    mat.roughness = surface === 'hierba' ? 0.92 : surface === 'tierra' ? 0.95 : 0.72;
    mat.needsUpdate = true;
    oldCourt.dispose();

    this.ledTexture.dispose();
    this.ledTexture = createLedBoardTexture(
      `ARCADE TENNIS PRO · ${SURFACES[surface].name.toUpperCase()}`,
      surface === 'tierra' ? '#fb923c' : surface === 'hierba' ? '#4ade80' : '#d6fe00',
    );
  }

  triggerCrowdExcitement(intensity: number): void {
    this.excitement = Math.max(this.excitement, Math.min(1, intensity));
  }

  update(timeSec: number, dt: number, scoreboardData?: ScoreboardTextureData): void {
    this.excitement = Math.max(0, this.excitement - dt * 0.65);
    this.ledTexture.offset.x = (timeSec * 0.04) % 1;

    if (scoreboardData) {
      this.liveScoreboard.update(scoreboardData);
    }

    const dummy = new THREE.Object3D();
    const amp = 0.05 + this.excitement * 0.24;
    for (let i = 0; i < this.crowdBasePositions.length; i += 1) {
      const slot = this.crowdBasePositions[i]!;
      const bob = Math.abs(Math.sin(timeSec * (slot.speed + this.excitement * 4) + slot.phase)) * amp;
      dummy.position.set(slot.x, slot.y + bob, slot.z);
      dummy.rotation.set(0, 0, Math.sin(timeSec * 1.4 + slot.phase) * 0.05);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      this.crowdMesh.setMatrixAt(i, dummy.matrix);
    }
    this.crowdMesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.courtTexture.dispose();
    this.ledTexture.dispose();
    this.liveScoreboard.dispose();
  }
}
