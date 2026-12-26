import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  AvatarConfig,
  CameraPresetId,
  Card,
  DeckStyle,
  GameSnapshot,
  MoodLightingPreset,
  TableTheme,
} from '../types';
import {
  buildAvatarRig,
  buildCardProtector,
  updateAvatarRig,
  type AvatarRig,
} from './avatars';
import {
  buildChipStackGroup,
  buildPokerRoomAndTable,
  getSeatLayouts,
  TABLE_SURFACE_Y,
  type SeatLayout,
  type TableBuildResult,
} from './tableBuilder';
import {
  createCardBackTexture,
  disposeCachedCardTextures,
  getCardFaceTexture,
} from './textures';

interface AnimatedCard {
  mesh: THREE.Group;
  frontMat: THREE.MeshStandardMaterial;
  backMat: THREE.MeshStandardMaterial;
  startPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  startRot: THREE.Euler;
  targetRot: THREE.Euler;
  progress: number;
  speed: number;
  faceUp: boolean;
  flipProgress: number;
  targetFlip: number;
  delay: number;
}

export interface ProjectedSeatAnchor {
  seatIndex: number;
  x: number;
  y: number;
  visible: boolean;
}

const _projVec = new THREE.Vector3();
const _camTargetVec = new THREE.Vector3();
const _camPosVec = new THREE.Vector3();
const _targetDealerPos = new THREE.Vector3();
const _tmpColor = new THREE.Color();
const _deckOrigin = new THREE.Vector3(-1.32, TABLE_SURFACE_Y + 0.14, -0.78);

const CAMERA_PRESETS: Record<CameraPresetId, { pos: [number, number, number]; target: [number, number, number] }> = {
  seat: { pos: [0, 3.85, 5.95], target: [0, 0.85, -0.25] },
  broadcast: { pos: [0, 4.95, 6.9], target: [0, 0.85, 0.0] },
  overhead: { pos: [0, 7.6, 2.2], target: [0, 0.8, 0.0] },
  rail: { pos: [4.2, 2.55, 4.35], target: [0, 0.92, -0.1] },
  // Studio close-up right in front of Hero avatar facing them across the rail!
  avatar_studio: { pos: [0, 1.56, 0.95], target: [0, 1.32, 2.6] },
};

export class PokerSceneController {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private table: TableBuildResult;
  private layouts: SeatLayout[];
  private isSoftwareGl: boolean;
  private anisotropy: number;

  private avatarRigs: AvatarRig[] = [];
  private protectorGroups: THREE.Group[] = [];
  private stackGroups: THREE.Group[] = [];
  private betChipGroups: THREE.Group[] = [];
  private potChipGroup: THREE.Group;

  private cardGeo: THREE.BoxGeometry;
  private cardBackTex: THREE.CanvasTexture;
  private holeCardMeshes: Map<string, AnimatedCard> = new Map();
  private boardCardMeshes: Map<string, AnimatedCard> = new Map();
  private cardLayer: THREE.Group;
  private chipLayer: THREE.Group;

  private activePreset: CameraPresetId = 'seat';
  private transitioningCamera = false;
  private studioOrbitAngle = 0;

  private lastSnapshot: GameSnapshot | null = null;
  private lastDealerSeat = -1;
  private lastHandNumber = -1;
  private lastPotAmount = -1;
  private lastStackValues: number[] = [-1, -1, -1, -1, -1, -1];
  private lastBetValues: number[] = [-1, -1, -1, -1, -1, -1];
  private lastProtectorStyles: string[] = [];

  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private onProjectAnchors?: (anchors: ProjectedSeatAnchor[]) => void;
  private onHeroClicked?: () => void;

  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private tableSpot: THREE.SpotLight;
  private studioFaceLight: THREE.PointLight;
  private targetLighting: MoodLightingPreset;
  private resizeObserver: ResizeObserver;
  private boundContextLost: (e: Event) => void;
  private boundContextRestored: () => void;

  constructor(
    container: HTMLElement,
    initialTheme: TableTheme,
    initialDeck: DeckStyle,
    initialLighting: MoodLightingPreset,
    initialSnapshot: GameSnapshot,
    callbacks?: {
      onProjectAnchors?: (anchors: ProjectedSeatAnchor[]) => void;
      onHeroClicked?: () => void;
    },
  ) {
    this.container = container;
    this.onProjectAnchors = callbacks?.onProjectAnchors;
    this.onHeroClicked = callbacks?.onHeroClicked;

    // Software WebGL probe (SwiftShader / llvmpipe / WARP) — only adjusts rendering cost
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    container.appendChild(this.renderer.domElement);
    this.boundContextLost = (e) => e.preventDefault();
    this.boundContextRestored = () => {};
    this.renderer.domElement.addEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.boundContextRestored);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0c1016');
    this.scene.fog = new THREE.FogExp2('#0c1016', 0.042);

    // Zero-dependency procedural studio environment map for crisp metallic & glass reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 60);
    const preset = CAMERA_PRESETS.seat;
    this.camera.position.set(...preset.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.minDistance = 2.0;
    this.controls.maxDistance = 10.5;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.target.set(...preset.target);
    this.controls.update();

    // Cancel camera preset transitions immediately when user takes control
    this.controls.addEventListener('start', () => {
      if (this.activePreset !== 'avatar_studio') {
        this.transitioningCamera = false;
      }
    });

    this.targetLighting = initialLighting;
    this.scene.background = new THREE.Color(initialLighting.backgroundHex);
    this.scene.fog = new THREE.FogExp2(initialLighting.backgroundHex, initialLighting.fogDensity);
    this.renderer.toneMappingExposure = initialLighting.exposure;

    // Studio 3-point warm/cool lighting rig (driven smoothly by MoodLightingPreset)
    this.hemiLight = new THREE.HemisphereLight(
      initialLighting.hemiSky,
      initialLighting.hemiGround,
      initialLighting.hemiIntensity,
    );
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(initialLighting.keyColor, initialLighting.keyIntensity);
    this.keyLight.position.set(3.2, 6.4, 4.1);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 16;
    const d = 5.6;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight(initialLighting.fillColor, initialLighting.fillIntensity);
    this.fillLight.position.set(-5.0, 4.2, -3.5);
    this.scene.add(this.fillLight);

    this.tableSpot = new THREE.SpotLight(
      initialLighting.spotColor,
      initialLighting.spotIntensity,
      12,
      initialLighting.spotAngle,
      initialLighting.spotPenumbra,
      1.4,
    );
    this.tableSpot.position.set(0, 3.85, 0);
    this.tableSpot.target.position.set(0, TABLE_SURFACE_Y, 0);
    this.scene.add(this.tableSpot, this.tableSpot.target);

    // Subtle soft front fill so Hero avatar face is crisp in Avatar Studio preview
    this.studioFaceLight = new THREE.PointLight(
      initialLighting.faceLightColor,
      initialLighting.faceLightIntensity * 0.22,
      6.0,
      1.6,
    );
    this.studioFaceLight.position.set(0.45, 1.95, 1.35);
    this.scene.add(this.studioFaceLight);

    // Build table & room
    this.layouts = getSeatLayouts();
    this.table = buildPokerRoomAndTable(initialTheme, this.anisotropy);
    this.table.sconceMat.emissive.set(initialLighting.sconceEmissive);
    this.table.sconceMat.emissiveIntensity = initialLighting.sconceIntensity;
    this.table.lampGlowMat.emissive.set(initialLighting.lampEmissive);
    this.table.lampGlowMat.emissiveIntensity = initialLighting.lampIntensity;
    this.scene.add(this.table.group);

    this.cardLayer = new THREE.Group();
    this.chipLayer = new THREE.Group();
    this.potChipGroup = new THREE.Group();
    this.potChipGroup.position.set(0, TABLE_SURFACE_Y, -0.66);
    this.scene.add(this.cardLayer, this.chipLayer, this.potChipGroup);

    // 80% of original 0.38 x 0.008 x 0.54 card dimensions
    this.cardGeo = new THREE.BoxGeometry(0.304, 0.008, 0.432);
    this.cardBackTex = createCardBackTexture(initialDeck, this.anisotropy);

    // Mount all 6 seated avatars & initial stacks/protectors
    for (let i = 0; i < 6; i++) {
      const seat = initialSnapshot.players[i];
      const layout = this.layouts[i];
      const rig = buildAvatarRig(seat.avatar, i);
      rig.root.position.copy(layout.avatarPos);
      rig.root.rotation.y = layout.avatarRotY;
      this.scene.add(rig.root);
      this.avatarRigs.push(rig);

      const prot = buildCardProtector(seat.avatar.protector);
      prot.position.copy(layout.protectorPos);
      this.scene.add(prot);
      this.protectorGroups.push(prot);
      this.lastProtectorStyles.push(seat.avatar.protector);

      const sg = new THREE.Group();
      sg.position.copy(layout.stackPos);
      this.chipLayer.add(sg);
      this.stackGroups.push(sg);

      const bg = new THREE.Group();
      bg.position.copy(layout.betPos);
      this.chipLayer.add(bg);
      this.betChipGroups.push(bg);
    }

    this.syncSnapshot(initialSnapshot);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    // Click avatar 0 (or anywhere near them) shortcut optionally
    void this.onHeroClicked;

    this.clock.start();
    this.tick();
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  public setCameraPreset(preset: CameraPresetId): void {
    this.activePreset = preset;
    this.transitioningCamera = true;
    this.studioOrbitAngle = 0;
  }

  public applyTheme(theme: TableTheme): void {
    this.table.applyTheme(theme, this.anisotropy);
    // Keep mood lighting's pendant tint active
    this.table.lampGlowMat.emissive.set(this.targetLighting.lampEmissive);
  }

  public applyMoodLighting(preset: MoodLightingPreset): void {
    this.targetLighting = preset;
  }

  public applyDeckStyle(deck: DeckStyle): void {
    const oldTex = this.cardBackTex;
    this.cardBackTex = createCardBackTexture(deck, this.anisotropy);
    this.holeCardMeshes.forEach((ac) => {
      ac.backMat.map = this.cardBackTex;
      ac.backMat.needsUpdate = true;
    });
    this.boardCardMeshes.forEach((ac) => {
      ac.backMat.map = this.cardBackTex;
      ac.backMat.needsUpdate = true;
    });
    oldTex.dispose();
  }

  public updateHeroAvatar(avatar: AvatarConfig): void {
    const layout = this.layouts[0];
    const oldRig = this.avatarRigs[0];
    if (oldRig) {
      this.scene.remove(oldRig.root);
      oldRig.dispose();
    }
    const newRig = buildAvatarRig(avatar, 0);
    newRig.root.position.copy(layout.avatarPos);
    newRig.root.rotation.y = layout.avatarRotY;
    this.scene.add(newRig.root);
    this.avatarRigs[0] = newRig;

    // Update Hero's 3D card protector if changed
    if (this.lastProtectorStyles[0] !== avatar.protector) {
      const oldProt = this.protectorGroups[0];
      if (oldProt) {
        this.scene.remove(oldProt);
        this.disposeGroupSimple(oldProt);
      }
      const nextProt = buildCardProtector(avatar.protector);
      nextProt.position.copy(layout.protectorPos);
      this.scene.add(nextProt);
      this.protectorGroups[0] = nextProt;
      this.lastProtectorStyles[0] = avatar.protector;
    }
  }

  private createCardMesh(card: Card, faceUp: boolean, targetPos: THREE.Vector3, targetRot: THREE.Euler, delay = 0): AnimatedCard {
    const faceTex = getCardFaceTexture(card, this.anisotropy);
    const edgeMat = new THREE.MeshStandardMaterial({ color: '#2b2824', roughness: 0.85, metalness: 0.0, envMapIntensity: 0.12 });
    const frontMat = new THREE.MeshStandardMaterial({
      map: faceTex,
      color: '#f2efe8',
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.08,
    });
    const backMat = new THREE.MeshStandardMaterial({
      map: this.cardBackTex,
      roughness: 0.82,
      metalness: 0.02,
      envMapIntensity: 0.18,
    });

    // BoxGeometry material order: +x, -x, +y (top), -y (bottom), +z, -z
    const mesh = new THREE.Mesh(this.cardGeo, [edgeMat, edgeMat, frontMat, backMat, edgeMat, edgeMat]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const group = new THREE.Group();
    group.add(mesh);
    group.position.copy(_deckOrigin);
    group.rotation.set(0, 0, Math.PI); // Start face-down
    this.cardLayer.add(group);

    return {
      mesh: group,
      frontMat,
      backMat,
      startPos: _deckOrigin.clone(),
      targetPos: targetPos.clone(),
      startRot: new THREE.Euler(0, Math.PI * 0.25, Math.PI),
      targetRot: targetRot.clone(),
      progress: 0,
      speed: 3.1,
      faceUp,
      flipProgress: faceUp ? 0 : 1,
      targetFlip: faceUp ? 0 : 1,
      delay,
    };
  }

  private disposeGroupSimple(g: THREE.Group): void {
    g.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) m.material.forEach((x) => x.dispose());
        else m.material?.dispose();
      }
    });
  }

  private clearCards(map: Map<string, AnimatedCard>): void {
    map.forEach((ac) => {
      this.cardLayer.remove(ac.mesh);
      ac.frontMat.dispose();
      ac.backMat.dispose();
    });
    map.clear();
  }

  public syncSnapshot(snapshot: GameSnapshot): void {
    this.lastSnapshot = snapshot;

    // Trigger emotes on players when actions happen
    if (snapshot.lastEvent?.seatIndex !== undefined) {
      const idx = snapshot.lastEvent.seatIndex;
      const rig = this.avatarRigs[idx];
      if (rig) {
        if (snapshot.lastEvent.type === 'bet') {
          rig.emote = 'bet';
          rig.emoteTimer = 0.85;
        } else if (snapshot.lastEvent.type === 'allin') {
          rig.emote = 'allin';
          rig.emoteTimer = 1.25;
        } else if (snapshot.lastEvent.type === 'check') {
          rig.emote = 'check';
          rig.emoteTimer = 0.65;
        } else if (snapshot.lastEvent.type === 'fold') {
          rig.emote = 'fold';
          rig.emoteTimer = 0.9;
        } else if (snapshot.lastEvent.type === 'win' || snapshot.lastEvent.type === 'showdown') {
          rig.emote = 'win';
          rig.emoteTimer = 2.6;
        }
      }
    }

    // Clear cards at start of new hand
    if (snapshot.handNumber !== this.lastHandNumber) {
      this.lastHandNumber = snapshot.handNumber;
      this.clearCards(this.holeCardMeshes);
      this.clearCards(this.boardCardMeshes);
    }

    // Sync hole cards for all seats (track fold muck stack so folded cards sit neatly beside the pot)
    const muckOrder = new Map<string, number>();
    let muckSlot = 0;
    snapshot.players.forEach((p, seatIdx) => {
      if (!p.folded) return;
      p.cards.forEach((card, cIdx) => {
        muckOrder.set(`${seatIdx}_${cIdx}_${card.id}`, muckSlot++);
      });
    });

    const MUCK_CENTER_X = 0.68;
    const MUCK_CENTER_Z = -0.66;

    snapshot.players.forEach((p, seatIdx) => {
      const layout = this.layouts[seatIdx];
      p.cards.forEach((card, cIdx) => {
        const key = `${seatIdx}_${cIdx}_${card.id}`;
        let ac = this.holeCardMeshes.get(key);
        // Tight clean pairing scaled for 80% cards (width 0.304)
        const sideOffset = (cIdx - 0.5) * (seatIdx === 0 ? 0.335 : 0.215);
        const perp = new THREE.Vector3(Math.cos(layout.avatarRotY), 0, -Math.sin(layout.avatarRotY));
        const pos = layout.cardPos.clone().addScaledVector(perp, sideOffset);
        pos.y = TABLE_SURFACE_Y + 0.005 + cIdx * 0.009;

        const shouldShow = p.isHuman || p.showCards || snapshot.street === 'showdown';
        // Flush flat on the table surface in front of every player
        const rot = new THREE.Euler(
          0,
          layout.avatarRotY + (cIdx - 0.5) * -0.1,
          0,
        );

        if (!ac) {
          ac = this.createCardMesh(card, shouldShow, pos, rot, (seatIdx * 0.07) + cIdx * 0.14);
          this.holeCardMeshes.set(key, ac);
        }

        if (p.folded) {
          // Neat casino muck pile right beside the pot, clear of all 5 community cards
          const stackIdx = muckOrder.get(key) ?? 0;
          const jitterX = Math.sin(seatIdx * 2.3 + cIdx * 1.7) * 0.038;
          const jitterZ = Math.cos(seatIdx * 1.9 + cIdx * 2.1) * 0.028;
          ac.targetPos.set(
            MUCK_CENTER_X + jitterX,
            TABLE_SURFACE_Y + 0.005 + stackIdx * 0.0095,
            MUCK_CENTER_Z + jitterZ,
          );
          ac.targetRot.set(0, -0.24 + Math.sin(seatIdx * 1.7 + cIdx) * 0.18, Math.PI);
          ac.targetFlip = 1;
          ac.faceUp = false;
        } else {
          ac.targetPos.copy(pos);
          ac.targetRot.copy(rot);
          ac.targetFlip = shouldShow ? 0 : 1;
          ac.faceUp = shouldShow;
        }
      });
    });

    // Sync community board cards (spaced to match 80% card size)
    snapshot.communityCards.forEach((card, i) => {
      const key = `board_${i}_${card.id}`;
      if (!this.boardCardMeshes.has(key)) {
        const bx = (i - 2) * 0.38;
        const pos = new THREE.Vector3(bx, TABLE_SURFACE_Y + 0.005, 0.0);
        const rot = new THREE.Euler(0, 0, 0);
        const ac = this.createCardMesh(card, true, pos, rot, (i % 3) * 0.11);
        ac.speed = 3.6;
        this.boardCardMeshes.set(key, ac);
      }
    });

    // Sync dealer button seat
    this.lastDealerSeat = snapshot.dealerSeat;

    // Sync chip stacks (only rebuild geometry when dollar value changes!)
    snapshot.players.forEach((p, i) => {
      if (this.lastStackValues[i] !== p.stack) {
        this.lastStackValues[i] = p.stack;
        const container = this.stackGroups[i];
        while (container.children.length) {
          const child = container.children.pop()!;
          this.disposeGroupSimple(child as THREE.Group);
        }
        if (p.stack > 0) {
          container.add(buildChipStackGroup(p.stack, this.anisotropy));
        }
      }
      if (this.lastBetValues[i] !== p.bet) {
        this.lastBetValues[i] = p.bet;
        const container = this.betChipGroups[i];
        while (container.children.length) {
          const child = container.children.pop()!;
          this.disposeGroupSimple(child as THREE.Group);
        }
        if (p.bet > 0) {
          container.add(buildChipStackGroup(p.bet, this.anisotropy));
        }
      }
    });

    // Sync central pot stack
    if (this.lastPotAmount !== snapshot.pot) {
      this.lastPotAmount = snapshot.pot;
      while (this.potChipGroup.children.length) {
        const child = this.potChipGroup.children.pop()!;
        this.disposeGroupSimple(child as THREE.Group);
      }
      if (snapshot.pot > 0) {
        this.potChipGroup.add(buildChipStackGroup(snapshot.pot, this.anisotropy));
      }
    }

    // Highlight active seat ring
    if (snapshot.activeSeat >= 0 && snapshot.activeSeat < 6) {
      const lp = this.layouts[snapshot.activeSeat].cardPos;
      this.table.turnRing.position.set(lp.x, TABLE_SURFACE_Y + 0.011, lp.z);
      this.table.turnRing.visible = true;
    } else {
      this.table.turnRing.visible = false;
    }
  }

  private updateCardAnimations(map: Map<string, AnimatedCard>, delta: number): void {
    map.forEach((ac) => {
      if (ac.delay > 0) {
        ac.delay -= delta;
        return;
      }
      ac.progress = Math.min(1, ac.progress + delta * ac.speed);
      const t = 1 - Math.pow(1 - ac.progress, 3);
      const arc = Math.sin(t * Math.PI) * 0.42;

      if (ac.progress < 1) {
        ac.mesh.position.lerpVectors(ac.startPos, ac.targetPos, t);
        ac.mesh.position.y += arc;
      } else {
        ac.mesh.position.x = THREE.MathUtils.damp(ac.mesh.position.x, ac.targetPos.x, 9, delta);
        ac.mesh.position.y = THREE.MathUtils.damp(ac.mesh.position.y, ac.targetPos.y, 9, delta);
        ac.mesh.position.z = THREE.MathUtils.damp(ac.mesh.position.z, ac.targetPos.z, 9, delta);
      }

      ac.flipProgress = THREE.MathUtils.damp(ac.flipProgress, ac.targetFlip, 8, delta);
      ac.mesh.rotation.x = THREE.MathUtils.damp(ac.mesh.rotation.x, ac.targetRot.x, 9, delta);
      ac.mesh.rotation.y = THREE.MathUtils.damp(ac.mesh.rotation.y, ac.targetRot.y, 9, delta);
      ac.mesh.rotation.z = ac.flipProgress * Math.PI;
    });
  }

  private tick = (): void => {
    if (this.disposed) return;
    const delta = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;

    // Camera transition damping
    if (this.activePreset === 'avatar_studio') {
      // Gentle living showcase orbit framing Hero in the open left space beside the Avatar Studio panel
      this.studioOrbitAngle += delta * 0.28;
      const sway = Math.sin(this.studioOrbitAngle) * 0.42;
      _camPosVec.set(sway - 0.12, 1.56, 0.72);
      _camTargetVec.set(-0.34, 1.29, this.layouts[0].avatarPos.z);
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camPosVec.x, 6, delta);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camPosVec.y, 6, delta);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camPosVec.z, 6, delta);
      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, _camTargetVec.x, 6, delta);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, _camTargetVec.y, 6, delta);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, _camTargetVec.z, 6, delta);
    } else if (this.transitioningCamera) {
      const preset = CAMERA_PRESETS[this.activePreset];
      _camPosVec.set(...preset.pos);
      _camTargetVec.set(...preset.target);
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camPosVec.x, 5.5, delta);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camPosVec.y, 5.5, delta);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camPosVec.z, 5.5, delta);
      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, _camTargetVec.x, 5.5, delta);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, _camTargetVec.y, 5.5, delta);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, _camTargetVec.z, 5.5, delta);
      if (this.camera.position.distanceTo(_camPosVec) < 0.03) {
        this.transitioningCamera = false;
      }
    }
    this.controls.update();

    // Smooth dealer button movement
    if (this.lastDealerSeat >= 0 && this.lastDealerSeat < 6) {
      _targetDealerPos.copy(this.layouts[this.lastDealerSeat].dealerBtnPos);
      this.table.dealerButton.position.x = THREE.MathUtils.damp(this.table.dealerButton.position.x, _targetDealerPos.x, 7, delta);
      this.table.dealerButton.position.z = THREE.MathUtils.damp(this.table.dealerButton.position.z, _targetDealerPos.z, 7, delta);
    }

    // Subtle rotation on active turn ring
    if (this.table.turnRing.visible) {
      const s = 1 + Math.sin(elapsed * 4.2) * 0.06;
      this.table.turnRing.scale.setScalar(s);
    }

    // Animate seated avatars
    this.avatarRigs.forEach((rig, i) => {
      const p = this.lastSnapshot?.players[i];
      updateAvatarRig(rig, delta, elapsed, this.lastSnapshot?.activeSeat === i, Boolean(p?.folded));
    });

    // Smooth mood lighting cross-fade
    const ml = this.targetLighting;
    const lf = 1 - Math.exp(-4.5 * delta);
    _tmpColor.set(ml.backgroundHex);
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.lerp(_tmpColor, lf);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.lerp(_tmpColor, lf);
      this.scene.fog.density = THREE.MathUtils.damp(this.scene.fog.density, ml.fogDensity, 4.5, delta);
    }
    _tmpColor.set(ml.hemiSky);
    this.hemiLight.color.lerp(_tmpColor, lf);
    _tmpColor.set(ml.hemiGround);
    this.hemiLight.groundColor.lerp(_tmpColor, lf);
    this.hemiLight.intensity = THREE.MathUtils.damp(this.hemiLight.intensity, ml.hemiIntensity, 4.5, delta);

    _tmpColor.set(ml.keyColor);
    this.keyLight.color.lerp(_tmpColor, lf);
    this.keyLight.intensity = THREE.MathUtils.damp(this.keyLight.intensity, ml.keyIntensity, 4.5, delta);

    _tmpColor.set(ml.fillColor);
    this.fillLight.color.lerp(_tmpColor, lf);
    this.fillLight.intensity = THREE.MathUtils.damp(this.fillLight.intensity, ml.fillIntensity, 4.5, delta);

    _tmpColor.set(ml.spotColor);
    this.tableSpot.color.lerp(_tmpColor, lf);
    this.tableSpot.intensity = THREE.MathUtils.damp(this.tableSpot.intensity, ml.spotIntensity, 4.5, delta);
    this.tableSpot.angle = THREE.MathUtils.damp(this.tableSpot.angle, ml.spotAngle, 4.5, delta);
    this.tableSpot.penumbra = THREE.MathUtils.damp(this.tableSpot.penumbra, ml.spotPenumbra, 4.5, delta);

    _tmpColor.set(ml.faceLightColor);
    this.studioFaceLight.color.lerp(_tmpColor, lf);
    const faceLightTarget = this.activePreset === 'avatar_studio' ? ml.faceLightIntensity : ml.faceLightIntensity * 0.22;
    this.studioFaceLight.intensity = THREE.MathUtils.damp(this.studioFaceLight.intensity, faceLightTarget, 4.5, delta);

    _tmpColor.set(ml.sconceEmissive);
    this.table.sconceMat.emissive.lerp(_tmpColor, lf);
    this.table.sconceMat.emissiveIntensity = THREE.MathUtils.damp(
      this.table.sconceMat.emissiveIntensity,
      ml.sconceIntensity,
      4.5,
      delta,
    );

    _tmpColor.set(ml.lampEmissive);
    this.table.lampGlowMat.emissive.lerp(_tmpColor, lf);
    this.table.lampGlowMat.emissiveIntensity = THREE.MathUtils.damp(
      this.table.lampGlowMat.emissiveIntensity,
      ml.lampIntensity,
      4.5,
      delta,
    );
    this.renderer.toneMappingExposure = THREE.MathUtils.damp(
      this.renderer.toneMappingExposure,
      ml.exposure,
      4.5,
      delta,
    );

    // Animate playing cards
    this.updateCardAnimations(this.holeCardMeshes, delta);
    this.updateCardAnimations(this.boardCardMeshes, delta);

    this.renderer.render(this.scene, this.camera);

    // Project 3D seat anchor positions for floating nameplates
    if (this.onProjectAnchors) {
      const width = this.container.clientWidth || window.innerWidth;
      const height = this.container.clientHeight || window.innerHeight;
      const anchors: ProjectedSeatAnchor[] = this.layouts.map((layout, seatIndex) => {
        _projVec.copy(layout.plateWorldPos).project(this.camera);
        const visible = _projVec.z >= -1 && _projVec.z <= 1 && this.activePreset !== 'avatar_studio';
        return {
          seatIndex,
          x: (_projVec.x * 0.5 + 0.5) * width,
          y: (-_projVec.y * 0.5 + 0.5) * height,
          visible,
        };
      });
      this.onProjectAnchors(anchors);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.boundContextRestored);

    this.clearCards(this.holeCardMeshes);
    this.clearCards(this.boardCardMeshes);
    this.cardGeo.dispose();
    this.cardBackTex.dispose();
    disposeCachedCardTextures();

    this.avatarRigs.forEach((r) => r.dispose());
    this.protectorGroups.forEach((p) => this.disposeGroupSimple(p));
    this.stackGroups.forEach((s) => this.disposeGroupSimple(s));
    this.betChipGroups.forEach((b) => this.disposeGroupSimple(b));
    this.disposeGroupSimple(this.potChipGroup);

    this.table.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
