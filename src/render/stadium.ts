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
  private ledMat: THREE.MeshStandardMaterial;
  private readonly gradaTrimMat = new THREE.MeshStandardMaterial({
    color: 0x6a9c8b,
    emissive: 0x18382d,
    emissiveIntensity: 0.62,
    roughness: 0.56,
    metalness: 0.14,
  });
  private crowdMesh: THREE.InstancedMesh;
  private crowdHeadMesh: THREE.InstancedMesh;
  private readonly crowdDummy = new THREE.Object3D();
  private readonly crowdHeadDummy = new THREE.Object3D();
  private crowdBasePositions: Array<{ x: number; y: number; z: number; phase: number; speed: number }> = [];
  private currentSurface: SurfaceId;
  private excitement = 0;

  constructor(surface: SurfaceId) {
    this.currentSurface = surface;
    this.gradaTrimMat.color.setHex(
      surface === 'tierra' ? 0xb77a58 : surface === 'hierba' ? 0x70a47a : 0x6a9c8b,
    );

    const totalW = (COURT.DOUBLES_HALF_X + COURT.RUNOFF_X) * 2;
    const totalL = (COURT.HALF_Y + COURT.RUNOFF_Y) * 2;
    const concreto = { roughness: 0.92, metalness: 0.015 };

    // Pavimento perimetral de la arena.
    const apronGeo = new THREE.PlaneGeometry(88, 108);
    const apronMat = new THREE.MeshStandardMaterial({
      color: 0x172b32,
      ...concreto,
    });
    const apron = new THREE.Mesh(apronGeo, apronMat);
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.02;
    apron.receiveShadow = true;
    this.root.add(apron);

    // Plano principal de la pista.
    this.courtTexture = createCourtTexture(surface);
    const courtGeo = new THREE.PlaneGeometry(totalW, totalL);
    const courtMat = new THREE.MeshStandardMaterial({
      map: this.courtTexture,
      color: 0xffffff,
      roughness: 0.84,
      metalness: 0,
    });
    this.courtMesh = new THREE.Mesh(courtGeo, courtMat);
    this.courtMesh.rotation.x = -Math.PI / 2;
    this.courtMesh.receiveShadow = true;
    this.root.add(this.courtMesh);

    // Paneles LED del perímetro.
    this.ledTexture = createLedBoardTexture(
      `ARCADE TENNIS PRO · ${SURFACES[surface].name.toUpperCase()}`,
      '#d6fe00',
    );
    this.ledMat = new THREE.MeshStandardMaterial({
      map: this.ledTexture,
      emissive: 0xffffff,
      emissiveMap: this.ledTexture,
      emissiveIntensity: 0.38,
      roughness: 0.68,
      metalness: 0.08,
    });
    const backLedGeo = new THREE.BoxGeometry(totalW + 0.8, 0.62, 0.2);
    const backLed = new THREE.Mesh(backLedGeo, this.ledMat);
    backLed.position.set(0, 0.34, -totalL / 2 - 0.15);
    this.root.add(backLed);

    const sideLedGeo = new THREE.BoxGeometry(0.2, 0.62, totalL + 0.5);
    const leftLed = new THREE.Mesh(sideLedGeo, this.ledMat);
    leftLed.position.set(-totalW / 2 - 0.15, 0.34, 0);
    const rightLed = new THREE.Mesh(sideLedGeo, this.ledMat);
    rightLed.position.set(totalW / 2 + 0.15, 0.34, 0);
    this.root.add(leftLed, rightLed);

    // Gradas escalonadas de hormigón oscuro con pasillos iluminados.
    const tierColors = [0x364950, 0x2c4047, 0x23373e, 0x1c3037];
    for (let tier = 0; tier < 4; tier += 1) {
      const baseY = tier * 1.28;
      const h = 1.18;
      const offset = 2.6 + tier * 1.65;
      const standMat = new THREE.MeshStandardMaterial({
        color: tierColors[tier] ?? 0x233468,
        ...concreto,
      });
      const sideStand = new THREE.BoxGeometry(1.7, h, totalL + 8 + tier * 2);
      const lMesh = new THREE.Mesh(sideStand, standMat);
      lMesh.position.set(-totalW / 2 - offset, baseY + h / 2, 0);
      const rMesh = new THREE.Mesh(sideStand, standMat);
      rMesh.position.set(totalW / 2 + offset, baseY + h / 2, 0);
      this.root.add(lMesh, rMesh);

      const farStand = new THREE.BoxGeometry(totalW + 10 + tier * 4, h, 1.7);
      const fMesh = new THREE.Mesh(farStand, standMat);
      fMesh.position.set(0, baseY + h / 2, -totalL / 2 - offset);
      this.root.add(fMesh);

      // Filetes de luz procedurales que separan visualmente los niveles de grada.
      const trimY = baseY + h + 0.035;
      const sideTrimGeo = new THREE.BoxGeometry(0.055, 0.07, totalL + 8 + tier * 2);
      const leftTrim = new THREE.Mesh(sideTrimGeo, this.gradaTrimMat);
      leftTrim.position.set(-totalW / 2 - offset + 0.88, trimY, 0);
      const rightTrim = new THREE.Mesh(sideTrimGeo, this.gradaTrimMat);
      rightTrim.position.set(totalW / 2 + offset - 0.88, trimY, 0);
      const farTrim = new THREE.Mesh(
        new THREE.BoxGeometry(totalW + 10 + tier * 4, 0.07, 0.055),
        this.gradaTrimMat,
      );
      farTrim.position.set(0, trimY, -totalL / 2 - offset + 0.88);
      this.root.add(leftTrim, rightTrim, farTrim);
    }

    // Público procedural en lotes instanciados: siluetas humanas, no bloques de color.
    const crowdGeo = new THREE.CapsuleGeometry(0.12, 0.34, 4, 7);
    const crowdMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0,
    });
    const crowdHeadGeo = new THREE.SphereGeometry(0.115, 8, 6);
    const crowdHeadMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });

    const crowdSlots: Array<{ x: number; y: number; z: number; phase: number; speed: number }> = [];
    let semillaPublico = 8241;
    const azarPublico = (): number => {
      semillaPublico = (semillaPublico * 1664525 + 1013904223) >>> 0;
      return semillaPublico / 4294967296;
    };
    for (let tier = 0; tier < 4; tier += 1) {
      const y = tier * 1.28 + 1.55;
      const offset = 2.55 + tier * 1.65;
      for (let z = -totalL / 2; z <= totalL / 2; z += 0.95) {
        crowdSlots.push({
          x: -totalW / 2 - offset,
          y,
          z: z + (azarPublico() - 0.5) * 0.25,
          phase: azarPublico() * Math.PI * 2,
          speed: 1.2 + azarPublico() * 0.75,
        });
        crowdSlots.push({
          x: totalW / 2 + offset,
          y,
          z: z + (azarPublico() - 0.5) * 0.25,
          phase: azarPublico() * Math.PI * 2,
          speed: 1.2 + azarPublico() * 0.75,
        });
      }
      for (let x = -totalW / 2; x <= totalW / 2; x += 0.95) {
        crowdSlots.push({
          x: x + (azarPublico() - 0.5) * 0.25,
          y,
          z: -totalL / 2 - offset,
          phase: azarPublico() * Math.PI * 2,
          speed: 1.2 + azarPublico() * 0.75,
        });
      }
    }

    this.crowdBasePositions = crowdSlots;
    this.crowdMesh = new THREE.InstancedMesh(crowdGeo, crowdMat, crowdSlots.length);
    this.crowdHeadMesh = new THREE.InstancedMesh(crowdHeadGeo, crowdHeadMat, crowdSlots.length);
    const paletaRopa = [0x66818a, 0xd5d4cb, 0x9b6955, 0x596b88, 0x829677, 0xc07b58, 0x727b84, 0xb5a37c];
    const paletaPiel = [0xe3bd9e, 0xc58b67, 0x8c5a43, 0x6e493a, 0xd6a980];
    const tmpColor = new THREE.Color();

    crowdSlots.forEach((slot, i) => {
      this.crowdDummy.position.set(slot.x, slot.y, slot.z);
      this.crowdDummy.rotation.set(0, 0, 0);
      this.crowdDummy.scale.setScalar(0.84 + azarPublico() * 0.24);
      this.crowdDummy.updateMatrix();
      this.crowdMesh.setMatrixAt(i, this.crowdDummy.matrix);
      this.crowdHeadDummy.position.set(slot.x, slot.y + 0.36, slot.z);
      this.crowdHeadDummy.scale.setScalar(0.82 + azarPublico() * 0.25);
      this.crowdHeadDummy.updateMatrix();
      this.crowdHeadMesh.setMatrixAt(i, this.crowdHeadDummy.matrix);
      tmpColor.setHex(paletaRopa[Math.floor(azarPublico() * paletaRopa.length)] ?? 0x94a3b8);
      this.crowdMesh.setColorAt(i, tmpColor);
      tmpColor.setHex(paletaPiel[Math.floor(azarPublico() * paletaPiel.length)] ?? 0xc58b67);
      this.crowdHeadMesh.setColorAt(i, tmpColor);
    });
    this.crowdMesh.instanceMatrix.needsUpdate = true;
    this.crowdHeadMesh.instanceMatrix.needsUpdate = true;
    if (this.crowdMesh.instanceColor) this.crowdMesh.instanceColor.needsUpdate = true;
    if (this.crowdHeadMesh.instanceColor) this.crowdHeadMesh.instanceColor.needsUpdate = true;
    this.crowdMesh.castShadow = false;
    this.crowdHeadMesh.castShadow = false;
    this.root.add(this.crowdMesh, this.crowdHeadMesh);

    // Marcador 3D en la grada opuesta.
    const boardFrame = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 3.6, 0.35),
      new THREE.MeshStandardMaterial({ color: 0x15272c, ...concreto }),
    );
    boardFrame.position.set(0, 8.6, -totalL / 2 - 4.2);
    this.root.add(boardFrame);

    const boardFace = new THREE.Mesh(
      new THREE.PlaneGeometry(6.8, 3.3),
      new THREE.MeshBasicMaterial({ map: this.liveScoreboard.texture }),
    );
    boardFace.position.set(0, 8.6, -totalL / 2 - 4.0);
    this.root.add(boardFace);

    // Silla elevada del juez de silla.
    const chairMat = new THREE.MeshStandardMaterial({ color: 0x2b4146, ...concreto });
    const chair = new THREE.Group();
    const legGeo = new THREE.BoxGeometry(0.13, 2.25, 0.13);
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
      new THREE.MeshStandardMaterial({ color: 0xd6fe00, roughness: 0.45, metalness: 0.08 }),
    );
    back.position.set(0, 2.7, -0.42);
    chair.add(seat, back);
    chair.position.set(-(COURT.DOUBLES_HALF_X + 1.45), 0, 0);
    this.root.add(chair);

    // Cuatro torres de iluminación del estadio.
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x344c53, ...concreto });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff9c4 });
    const towerCoords = [
      [-totalW / 2 - 8.5, -totalL / 2 - 7],
      [totalW / 2 + 8.5, -totalL / 2 - 7],
      [-totalW / 2 - 8.5, totalL / 2 + 7],
      [totalW / 2 + 8.5, totalL / 2 + 7],
    ];
    for (const [tx, tz] of towerCoords) {
      const tower = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.4, 0.9), poleMat);
      base.position.y = 0.7;
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.42, 17, 0.42), poleMat);
      pole.position.y = 8.5;
      const head = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.3, 0.5), poleMat);
      head.position.y = 17;
      head.lookAt(0, 0, 0);
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 1.0), bulbMat);
      panel.position.set(0, 0, 0.28);
      head.add(panel);
      tower.add(base, pole, head);
      tower.position.set(tx!, 0, tz!);
      this.root.add(tower);
    }

    // Postes de red.
    const postMat = new THREE.MeshStandardMaterial({ color: 0x283a40, ...concreto });
    const postGeo = new THREE.BoxGeometry(0.14, COURT.NET_HEIGHT_POST + 0.06, 0.14);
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
    this.gradaTrimMat.color.setHex(
      surface === 'tierra' ? 0xb77a58 : surface === 'hierba' ? 0x70a47a : 0x6a9c8b,
    );

    const oldCourt = this.courtTexture;
    this.courtTexture = createCourtTexture(surface);
    const mat = this.courtMesh.material as THREE.MeshStandardMaterial;
    mat.map = this.courtTexture;
    mat.needsUpdate = true;
    oldCourt.dispose();

    this.ledTexture.dispose();
    this.ledTexture = createLedBoardTexture(
      `ARCADE TENNIS PRO · ${SURFACES[surface].name.toUpperCase()}`,
      surface === 'tierra' ? '#fb923c' : surface === 'hierba' ? '#4ade80' : '#d6fe00',
    );
    this.ledMat.map = this.ledTexture;
    this.ledMat.emissiveMap = this.ledTexture;
    this.ledMat.needsUpdate = true;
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

    const amp = 0.05 + this.excitement * 0.24;
    for (let i = 0; i < this.crowdBasePositions.length; i += 1) {
      const slot = this.crowdBasePositions[i]!;
      const bob = Math.abs(Math.sin(timeSec * (slot.speed + this.excitement * 4) + slot.phase)) * amp;
      this.crowdDummy.position.set(slot.x, slot.y + bob, slot.z);
      this.crowdDummy.rotation.set(0, 0, Math.sin(timeSec * 1.4 + slot.phase) * 0.025);
      this.crowdDummy.scale.setScalar(0.94);
      this.crowdDummy.updateMatrix();
      this.crowdMesh.setMatrixAt(i, this.crowdDummy.matrix);
      this.crowdHeadDummy.position.set(slot.x, slot.y + 0.36 + bob, slot.z);
      this.crowdHeadDummy.rotation.set(0, 0, 0);
      this.crowdHeadDummy.scale.setScalar(0.92);
      this.crowdHeadDummy.updateMatrix();
      this.crowdHeadMesh.setMatrixAt(i, this.crowdHeadDummy.matrix);
    }
    this.crowdMesh.instanceMatrix.needsUpdate = true;
    this.crowdHeadMesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.courtTexture.dispose();
    this.ledTexture.dispose();
    this.liveScoreboard.dispose();
    this.gradaTrimMat.dispose();
  }
}
