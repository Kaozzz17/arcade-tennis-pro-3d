import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { COURT, SURFACES } from '../core/constants';
import type { TennisMatch } from '../engine/partido';
import { formatTennisPoints } from '../engine/partido';
import type { CameraMode, GraphicsQuality, SurfaceId } from '../types/game';
import { CourtFX } from './fx';
import { PlayerRig3D } from './playerRig';
import { StadiumBuilder } from './stadium';
import { createBallTexture } from './textures';

export class Renderer3D {
  private readonly container: HTMLElement;
  private readonly fallbackCanvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly stadium: StadiumBuilder;
  private readonly fx: CourtFX;
  private readonly ballMesh: THREE.Mesh;
  private readonly ballShadow: THREE.Mesh;
  private readonly ballTexture: THREE.CanvasTexture;
  private readonly rigs = new Map<string, PlayerRig3D>();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly raycaster = new THREE.Raycaster();
  private quality: GraphicsQuality = 'high';
  private cameraMode: CameraMode = 'pro';
  private contextLost = false;
  private heroOrbitAngle = 0;
  private timeSec = 0;
  private width = 1280;
  private height = 720;

  constructor(container: HTMLElement, fallbackCanvas: HTMLCanvasElement, surface: SurfaceId) {
    this.container = container;
    this.fallbackCanvas = fallbackCanvas;
    this.width = container.clientWidth || window.innerWidth;
    this.height = container.clientHeight || window.innerHeight;

    this.scene.background = new THREE.Color(0x05070c);
    this.scene.fog = new THREE.FogExp2(0x060a14, 0.012);

    this.camera = new THREE.PerspectiveCamera(46, this.width / Math.max(1, this.height), 0.2, 160);
    this.camera.position.set(0, 10.5, 22);

    // Three-point + hemisphere lighting
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.95);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 1.55);
    key.position.set(16, 26, 18);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 4;
    key.shadow.camera.far = 75;
    key.shadow.camera.left = -20;
    key.shadow.camera.right = 20;
    key.shadow.camera.top = 22;
    key.shadow.camera.bottom = -22;
    key.shadow.bias = -0.0005;
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0x38bdf8, 0.52);
    fill.position.set(-18, 12, -10);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0xd6fe00, 0.36);
    rim.position.set(0, 10, -24);
    this.scene.add(rim);

    // Stadium & FX
    this.stadium = new StadiumBuilder(surface);
    this.scene.add(this.stadium.root);
    this.fx = new CourtFX();
    this.scene.add(this.fx.root);

    // Tennis ball + shadow
    this.ballTexture = createBallTexture();
    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(COURT.BALL_RADIUS * 1.45, 16, 12),
      new THREE.MeshStandardMaterial({
        map: this.ballTexture,
        emissive: 0xd6fe00,
        emissiveIntensity: 0.25,
        roughness: 0.5,
      }),
    );
    this.ballMesh.castShadow = true;
    this.scene.add(this.ballMesh);

    this.ballShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.16, 12),
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      }),
    );
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.ballShadow.position.y = 0.025;
    this.scene.add(this.ballShadow);

    this.initWebGL();
  }

  private initWebGL(): void {
    try {
      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(this.width, this.height);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;

      renderer.domElement.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        this.contextLost = true;
        this.fallbackCanvas.classList.remove('hidden');
      });
      renderer.domElement.addEventListener('webglcontextrestored', () => {
        this.contextLost = false;
        this.fallbackCanvas.classList.add('hidden');
      });

      this.container.innerHTML = '';
      this.container.appendChild(renderer.domElement);
      this.renderer = renderer;

      this.setupComposer();
      this.fallbackCanvas.classList.add('hidden');
    } catch {
      this.renderer = null;
      this.contextLost = true;
      this.fallbackCanvas.classList.remove('hidden');
    }
  }

  private setupComposer(): void {
    if (!this.renderer) return;
    if (this.quality === 'low') {
      this.composer = null;
      this.bloomPass = null;
      return;
    }
    const composer = new EffectComposer(this.renderer);
    composer.addPass(new RenderPass(this.scene, this.camera));
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(this.width, this.height),
      this.quality === 'high' ? 0.28 : 0.16,
      0.45,
      0.86,
    );
    composer.addPass(bloom);
    this.composer = composer;
    this.bloomPass = bloom;
  }

  isFallbackActive(): boolean {
    return this.contextLost || !this.renderer;
  }

  setQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    if (this.renderer) {
      const pr = quality === 'low' ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      this.renderer.setPixelRatio(pr);
      this.renderer.shadowMap.enabled = quality !== 'low';
      this.setupComposer();
    }
  }

  setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
  }

  setSurface(surface: SurfaceId): void {
    this.stadium.setSurface(surface);
  }

  resize(): void {
    this.width = this.container.clientWidth || window.innerWidth;
    this.height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = this.width / Math.max(1, this.height);
    this.camera.updateProjectionMatrix();
    if (this.renderer) {
      this.renderer.setSize(this.width, this.height);
    }
    if (this.composer) {
      this.composer.setSize(this.width, this.height);
    }
    this.fallbackCanvas.width = this.width;
    this.fallbackCanvas.height = this.height;
  }

  spawnImpactBurst(x: number, y: number, z: number, colorHex: string, count = 14, speed = 3.6): void {
    this.fx.spawnBurst(x, y, z, colorHex, count, speed);
  }

  triggerCrowd(intensity: number): void {
    this.stadium.triggerCrowdExcitement(intensity);
  }

  /**
   * Intersección raycast con el plano horizontal de pista Z=0 (Y=0 en Three.js).
   */
  raycastGround(ndcX: number, ndcY: number): { x: number; y: number } | null {
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const hit = new THREE.Vector3();
    const ok = this.raycaster.ray.intersectPlane(this.groundPlane, hit);
    return ok ? { x: hit.x, y: hit.z } : null;
  }

  private syncRigs(match: TennisMatch, dt: number): void {
    const activeIds = new Set<string>();
    for (const actor of match.actors) {
      activeIds.add(actor.id);
      let rig = this.rigs.get(actor.id);
      if (!rig) {
        rig = new PlayerRig3D(actor);
        this.rigs.set(actor.id, rig);
        this.scene.add(rig.group);
      }
      rig.update(actor, this.timeSec, dt);
    }

    for (const [id, rig] of this.rigs.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(rig.group);
        this.rigs.delete(id);
      }
    }
  }

  render(match: TennisMatch, dt: number, isHeroMenu: boolean): void {
    this.timeSec += dt;
    this.stadium.setSurface(match.config.surface);
    this.syncRigs(match, dt);

    // Ball position & spin rotation
    this.ballMesh.position.set(match.ball.x, Math.max(COURT.BALL_RADIUS, match.ball.z), match.ball.y);
    this.ballMesh.rotation.x += match.ball.vy * dt * 1.4;
    this.ballMesh.rotation.z -= match.ball.vx * dt * 1.4;
    const isSpecial = match.ball.shotType === 'special' || match.ball.lastSpeedKmh >= 175;
    (this.ballMesh.material as THREE.MeshStandardMaterial).emissiveIntensity = isSpecial ? 0.9 : 0.22;

    this.ballShadow.position.set(match.ball.x, 0.024, match.ball.y);
    const shScale = Math.max(0.45, 1.15 - match.ball.z * 0.14);
    this.ballShadow.scale.setScalar(shScale);

    const [p0Pts, p1Pts] = formatTennisPoints(
      match.score.points,
      match.score.isTiebreak,
      match.score.tiebreakPoints,
    );
    const p0Name = match.actors.find((a) => a.team === 0)?.name ?? 'P1';
    const p1Name = match.actors.find((a) => a.team === 1)?.name ?? 'CPU';

    this.stadium.update(this.timeSec, dt, {
      title: match.config.tournamentName ?? SURFACES[match.config.surface].name.toUpperCase(),
      p0Name,
      p1Name,
      p0Games: match.score.games[0],
      p1Games: match.score.games[1],
      p0Pts,
      p1Pts,
      serverTeam: match.score.serverTeam,
      lastSpeedKmh: match.ball.lastSpeedKmh,
    });

    this.fx.update(dt, match.ball, match.marks, match.netRipple, match.hawkeye);

    // Camera choreography
    const shakeX = match.cameraShake > 0 ? (Math.random() - 0.5) * match.cameraShake * 0.55 : 0;
    const shakeY = match.cameraShake > 0 ? (Math.random() - 0.5) * match.cameraShake * 0.45 : 0;
    const targetPos = new THREE.Vector3();
    const lookAt = new THREE.Vector3(match.ball.x * 0.22, 1.1, 0);

    if (match.hawkeye.active) {
      targetPos.set(match.hawkeye.x + 2.4, 2.25, match.hawkeye.y + 3.2);
      lookAt.set(match.hawkeye.x, 0.12, match.hawkeye.y);
    } else if (isHeroMenu) {
      this.heroOrbitAngle += dt * 0.14;
      targetPos.set(Math.sin(this.heroOrbitAngle) * 14, 7.6, 17.5 + Math.cos(this.heroOrbitAngle) * 2.5);
      lookAt.set(0, 1.0, -1.5);
    } else if (this.cameraMode === 'broadcast') {
      targetPos.set(16.5, 11.2, 14.2);
      lookAt.set(0, 0.8, 0);
    } else if (this.cameraMode === 'low') {
      const followX = match.getHumanActor()?.x ?? match.ball.x * 0.35;
      targetPos.set(followX * 0.55, 4.1, 18.2);
      lookAt.set(match.ball.x * 0.25, 1.4, -3.5);
    } else {
      // Pro behind-baseline camera
      const human = match.getHumanActor();
      const followX = (human?.x ?? 0) * 0.38 + match.ball.x * 0.16;
      targetPos.set(followX, 8.8, 21.8);
      lookAt.set(followX * 0.25, 1.05, -2.0);
    }

    this.camera.position.lerp(targetPos, Math.min(1, dt * 6.5));
    this.camera.position.x += shakeX;
    this.camera.position.y += shakeY;
    this.camera.lookAt(lookAt);

    if (this.bloomPass) {
      this.bloomPass.strength = isSpecial ? 0.38 : this.quality === 'high' ? 0.26 : 0.14;
    }

    if (this.isFallbackActive()) {
      this.renderFallback2D(match);
      return;
    }

    if (this.composer && this.quality !== 'low') {
      this.composer.render();
    } else if (this.renderer) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private renderFallback2D(match: TennisMatch): void {
    const ctx = this.fallbackCanvas.getContext('2d');
    if (!ctx) return;
    const w = this.fallbackCanvas.width;
    const h = this.fallbackCanvas.height;
    const surf = SURFACES[match.config.surface];

    ctx.fillStyle = '#05070c';
    ctx.fillRect(0, 0, w, h);

    const scale = Math.min(w / 18, h / 32);
    const cx = w / 2;
    const cy = h / 2;
    const tx = (x: number) => cx + x * scale;
    const ty = (y: number) => cy + y * scale;

    ctx.fillStyle = surf.courtColor;
    ctx.fillRect(
      tx(-COURT.DOUBLES_HALF_X),
      ty(-COURT.HALF_Y),
      COURT.DOUBLES_HALF_X * 2 * scale,
      COURT.HALF_Y * 2 * scale,
    );
    ctx.strokeStyle = surf.lineColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(
      tx(-COURT.SINGLES_HALF_X),
      ty(-COURT.HALF_Y),
      COURT.SINGLES_HALF_X * 2 * scale,
      COURT.HALF_Y * 2 * scale,
    );
    ctx.beginPath();
    ctx.moveTo(tx(-COURT.DOUBLES_HALF_X), ty(0));
    ctx.lineTo(tx(COURT.DOUBLES_HALF_X), ty(0));
    ctx.stroke();

    for (const a of match.actors) {
      ctx.fillStyle = a.shirt;
      ctx.beginPath();
      ctx.arc(tx(a.x), ty(a.y), 9, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#d6fe00';
    ctx.beginPath();
    ctx.arc(tx(match.ball.x), ty(match.ball.y) - match.ball.z * 6, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  dispose(): void {
    this.stadium.dispose();
    this.fx.dispose();
    this.ballTexture.dispose();
    this.renderer?.dispose();
  }
}
