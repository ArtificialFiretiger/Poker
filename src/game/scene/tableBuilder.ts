import * as THREE from 'three';
import type { TableTheme } from '../types';
import {
  createCarpetTexture,
  createContactShadowTexture,
  createDealerButtonTexture,
  createLeatherTexture,
  createTableFeltTexture,
  createWoodTexture,
  getChipFaceTexture,
} from './textures';

export const TABLE_RX = 3.15;
export const TABLE_RZ = 1.78;
export const TABLE_SURFACE_Y = 0.84;

export interface SeatLayout {
  seatIndex: number;
  avatarPos: THREE.Vector3;
  avatarRotY: number;
  cardPos: THREE.Vector3;
  betPos: THREE.Vector3;
  stackPos: THREE.Vector3;
  protectorPos: THREE.Vector3;
  dealerBtnPos: THREE.Vector3;
  plateWorldPos: THREE.Vector3;
}

/** 6-max oval table layout with Hero at seat 0 (+Z bottom center) clockwise */
export function getSeatLayouts(): SeatLayout[] {
  // Angles in radians around the oval (0 = +Z Hero, clockwise as viewed from top)
  const angles = [
    0,              // 0: Hero (front center)
    -Math.PI * 0.34, // 1: Front-left
    -Math.PI * 0.68, // 2: Back-left
    Math.PI,         // 3: Back center (across from hero)
    Math.PI * 0.68,  // 4: Back-right
    Math.PI * 0.34,  // 5: Front-right
  ];

  return angles.map((a, seatIndex) => {
    const sin = Math.sin(a);
    const cos = Math.cos(a);

    const chairRx = TABLE_RX + 0.88;
    const chairRz = TABLE_RZ + 0.82;
    const avatarPos = new THREE.Vector3(sin * chairRx, 0, cos * chairRz);
    // Face directly inward toward the center of the table
    const avatarRotY = Math.atan2(-avatarPos.x, -avatarPos.z);

    const cardRx = TABLE_RX - 0.82;
    const cardRz = TABLE_RZ - 0.63;
    const cardPos = new THREE.Vector3(sin * cardRx, TABLE_SURFACE_Y + 0.005, cos * cardRz);

    // Local horizontal basis facing inward from the seat toward table center
    const forward = new THREE.Vector3(-cardPos.x, 0, -cardPos.z).normalize();
    // Player's right = forward x up; player's left = -right
    const right = new THREE.Vector3(-forward.z, 0, forward.x).normalize();
    const left = right.clone().negate();

    const betRx = TABLE_RX - 1.58;
    const betRz = TABLE_RZ - 1.04;
    const betPos = new THREE.Vector3(sin * betRx, TABLE_SURFACE_Y, cos * betRz);

    // Chip stack cleanly to the player's LEFT side, well clear of hole cards
    const stackPos = cardPos
      .clone()
      .addScaledVector(left, 0.72)
      .addScaledVector(forward, -0.04);
    stackPos.y = TABLE_SURFACE_Y;

    // Card protector cleanly to the player's RIGHT of their hole cards
    const protectorPos = cardPos
      .clone()
      .addScaledVector(right, 0.46)
      .addScaledVector(forward, 0.02);
    protectorPos.y = TABLE_SURFACE_Y;

    const dealerBtnPos = cardPos
      .clone()
      .addScaledVector(right, 0.64)
      .addScaledVector(forward, 0.24);
    dealerBtnPos.y = TABLE_SURFACE_Y + 0.015;

    // World anchor for floating nameplate (above shoulder/head for AI, near rail for Hero)
    const plateWorldPos = seatIndex === 0
      ? new THREE.Vector3(0, TABLE_SURFACE_Y + 0.08, TABLE_RZ + 0.58)
      : new THREE.Vector3(sin * (chairRx + 0.18), 1.88, cos * (chairRz + 0.15));

    return {
      seatIndex,
      avatarPos,
      avatarRotY,
      cardPos,
      betPos,
      stackPos,
      protectorPos,
      dealerBtnPos,
      plateWorldPos,
    };
  });
}

function createOvalShape(rx: number, rz: number, segments = 72): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i <= segments; i++) {
    const t = (i / segments) * Math.PI * 2;
    const x = Math.cos(t) * rx;
    const y = Math.sin(t) * rz;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  return shape;
}

function createOvalRingShape(outerRx: number, outerRz: number, innerRx: number, innerRz: number): THREE.Shape {
  const shape = createOvalShape(outerRx, outerRz, 80);
  const hole = new THREE.Path();
  for (let i = 0; i <= 80; i++) {
    const t = (i / 80) * Math.PI * 2;
    const x = Math.cos(t) * innerRx;
    const y = Math.sin(t) * innerRz;
    if (i === 0) hole.moveTo(x, y);
    else hole.lineTo(x, y);
  }
  shape.holes.push(hole);
  return shape;
}

export interface TableBuildResult {
  group: THREE.Group;
  feltMat: THREE.MeshStandardMaterial;
  leatherMat: THREE.MeshStandardMaterial;
  woodMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
  carpetMat: THREE.MeshStandardMaterial;
  dealerButton: THREE.Mesh;
  turnRing: THREE.Mesh;
  lampGlowMat: THREE.MeshStandardMaterial;
  sconceMat: THREE.MeshStandardMaterial;
  applyTheme: (theme: TableTheme, anisotropy: number) => void;
  dispose: () => void;
}

/** Build the complete luxury poker table, chandelier pendant, dealer deck tray, and casino lounge room */
export function buildPokerRoomAndTable(theme: TableTheme, anisotropy = 4): TableBuildResult {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const carpetTex = createCarpetTexture(theme.carpetColor, anisotropy);
  const feltTex = createTableFeltTexture(theme, anisotropy);
  const leatherTex = createLeatherTexture(theme.leatherColor, anisotropy);
  const woodTex = createWoodTexture(theme.railWood, anisotropy);
  const wallWoodTex = createWoodTexture('#241812', anisotropy);
  wallWoodTex.repeat.set(6, 2);
  const shadowTex = createContactShadowTexture();
  const dealerBtnTex = createDealerButtonTexture(anisotropy);

  disposables.push(carpetTex, feltTex, leatherTex, woodTex, wallWoodTex, shadowTex, dealerBtnTex);

  // --- FLOOR & CASINO LOUNGE ---
  const carpetMat = new THREE.MeshStandardMaterial({
    map: carpetTex,
    roughness: 0.92,
    metalness: 0.02,
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(22, 48), carpetMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // Soft radial contact shadow under the table
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(TABLE_RX * 2.8, TABLE_RZ * 3.1),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.85 }),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.008;
  group.add(contactShadow);

  // Cylindrical luxury lounge perimeter wall with mahogany wainscoting & brass pillars
  const roomRadius = 11.5;
  const wallMat = new THREE.MeshStandardMaterial({
    color: '#181c22',
    roughness: 0.84,
    metalness: 0.08,
    side: THREE.BackSide,
  });
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(roomRadius, roomRadius, 8.2, 36, 1, true), wallMat);
  wall.position.y = 4.1;
  group.add(wall);

  const wainscotMat = new THREE.MeshStandardMaterial({
    map: wallWoodTex,
    roughness: 0.54,
    metalness: 0.08,
    side: THREE.BackSide,
  });
  const wainscot = new THREE.Mesh(new THREE.CylinderGeometry(roomRadius - 0.05, roomRadius - 0.05, 2.3, 36, 1, true), wainscotMat);
  wainscot.position.y = 1.15;
  group.add(wainscot);

  const trimMat = new THREE.MeshStandardMaterial({
    color: theme.trimMetal,
    roughness: 0.24,
    metalness: 0.9,
  });

  // Brass chair rail molding around the lounge wall
  const wallRail = new THREE.Mesh(new THREE.TorusGeometry(roomRadius - 0.08, 0.055, 8, 64), trimMat);
  wallRail.rotation.x = Math.PI / 2;
  wallRail.position.y = 2.32;
  group.add(wallRail);

  // Warm ambient wall sconces around the perimeter
  const sconceMat = new THREE.MeshStandardMaterial({
    color: '#ffe8bf',
    emissive: '#ffb95e',
    emissiveIntensity: 1.8,
    roughness: 0.25,
  });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const sx = Math.sin(a) * (roomRadius - 0.3);
    const sz = Math.cos(a) * (roomRadius - 0.3);

    const pilaster = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 7.2, 0.28),
      new THREE.MeshStandardMaterial({ color: '#221712', roughness: 0.62 }),
    );
    pilaster.position.set(sx * 1.01, 3.6, sz * 1.01);
    pilaster.rotation.y = a;
    group.add(pilaster);

    const fixture = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.42, 12), sconceMat);
    fixture.position.set(Math.sin(a) * (roomRadius - 0.52), 3.1, Math.cos(a) * (roomRadius - 0.52));
    group.add(fixture);

    const brassCap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 12), trimMat);
    brassCap.position.set(fixture.position.x, 3.33, fixture.position.z);
    group.add(brassCap);
  }

  // --- POKER TABLE PEDESTAL ---
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.32,
    metalness: 0.12,
  });

  // Two sculpted mahogany pedestal columns with brass footrest ring
  for (const px of [-1.28, 1.28]) {
    const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 0.12, 24), woodMat);
    basePlate.position.set(px, 0.06, 0);
    basePlate.receiveShadow = true;
    basePlate.castShadow = true;
    group.add(basePlate);

    const baseRing = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.025, 8, 32), trimMat);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.set(px, 0.12, 0);
    group.add(baseRing);

    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.62, 20), woodMat);
    col.position.set(px, 0.42, 0);
    col.castShadow = true;
    group.add(col);
  }
  const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 0.42), woodMat);
  crossBeam.position.set(0, 0.42, 0);
  group.add(crossBeam);

  // Brass oval footrest bar
  const footrestGeo = new THREE.ExtrudeGeometry(
    createOvalRingShape(1.88, 0.88, 1.8, 0.8),
    { depth: 0.035, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 },
  );
  footrestGeo.rotateX(Math.PI / 2);
  const footrest = new THREE.Mesh(footrestGeo, trimMat);
  footrest.position.y = 0.24;
  group.add(footrest);

  // --- UNDER-TABLE APRON (strictly below felt so wood never tears through baize) ---
  const apronGeo = new THREE.ExtrudeGeometry(createOvalShape(TABLE_RX + 0.18, TABLE_RZ + 0.18), {
    depth: 0.14,
    bevelEnabled: true,
    bevelSize: 0.02,
    bevelThickness: 0.02,
    bevelSegments: 2,
  });
  apronGeo.rotateX(Math.PI / 2);
  // After rotateX(PI/2), local Y spans [-(depth + bevelThickness), +bevelThickness] = [-0.16, +0.02]
  // So top sits at position.y + 0.02 = TABLE_SURFACE_Y - 0.03 (0.03m cleanly below the felt)
  const apron = new THREE.Mesh(apronGeo, woodMat);
  apron.position.y = TABLE_SURFACE_Y - 0.05;
  apron.castShadow = true;
  apron.receiveShadow = true;
  group.add(apron);

  // Dark matte sub-felt bed tucked safely below the playable felt surface
  const subFeltGeo = new THREE.CircleGeometry(1, 80);
  subFeltGeo.rotateX(-Math.PI / 2);
  const subFelt = new THREE.Mesh(
    subFeltGeo,
    new THREE.MeshStandardMaterial({ color: '#090d10', roughness: 0.96, metalness: 0 }),
  );
  subFelt.scale.set(TABLE_RX - 0.25, 1, TABLE_RZ - 0.25);
  subFelt.position.y = TABLE_SURFACE_Y - 0.014;
  group.add(subFelt);

  // --- PLAYABLE BAIZE FELT SURFACE ---
  const feltMat = new THREE.MeshStandardMaterial({
    map: feltTex,
    roughness: 0.9,
    metalness: 0.02,
  });

  // Planar UV-mapped circle scaled to exact oval dimensions so canvas artwork aligns cleanly
  const feltGeo = new THREE.CircleGeometry(1, 80);
  feltGeo.rotateX(-Math.PI / 2);
  const feltMesh = new THREE.Mesh(feltGeo, feltMat);
  feltMesh.scale.set(TABLE_RX - 0.34, 1, TABLE_RZ - 0.34);
  feltMesh.position.y = TABLE_SURFACE_Y;
  feltMesh.receiveShadow = true;
  group.add(feltMesh);

  // --- LACQUERED WOOD RACETRACK BEZEL (inner hole sits strictly outside felt edge) ---
  const trackGeo = new THREE.ExtrudeGeometry(
    createOvalRingShape(TABLE_RX + 0.02, TABLE_RZ + 0.02, TABLE_RX - 0.32, TABLE_RZ - 0.32),
    { depth: 0.045, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 3 },
  );
  trackGeo.rotateX(Math.PI / 2);
  // Spans y in [position.y - 0.055, position.y + 0.01] = [0.830, 0.895]
  const track = new THREE.Mesh(trackGeo, woodMat);
  track.position.y = TABLE_SURFACE_Y + 0.045;
  track.receiveShadow = true;
  track.castShadow = true;
  group.add(track);

  // Brass inlay ring cleanly bridging the seam between felt and racetrack
  const innerBrassGeo = new THREE.ExtrudeGeometry(
    createOvalRingShape(TABLE_RX - 0.315, TABLE_RZ - 0.315, TABLE_RX - 0.365, TABLE_RZ - 0.365),
    { depth: 0.028, bevelEnabled: false },
  );
  innerBrassGeo.rotateX(Math.PI / 2);
  // Spans y in [position.y - 0.028, position.y] = [0.842, 0.870], strictly above felt (0.840)
  const innerBrass = new THREE.Mesh(innerBrassGeo, trimMat);
  innerBrass.position.y = TABLE_SURFACE_Y + 0.03;
  group.add(innerBrass);

  // --- PADDED STITCHED LEATHER ARMREST RAIL ---
  const leatherMat = new THREE.MeshStandardMaterial({
    map: leatherTex,
    roughness: 0.44,
    metalness: 0.08,
  });
  const railGeo = new THREE.ExtrudeGeometry(
    createOvalRingShape(TABLE_RX + 0.34, TABLE_RZ + 0.34, TABLE_RX - 0.02, TABLE_RZ - 0.02),
    { depth: 0.1, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.045, bevelSegments: 5 },
  );
  railGeo.rotateX(Math.PI / 2);
  const rail = new THREE.Mesh(railGeo, leatherMat);
  rail.position.y = TABLE_SURFACE_Y + 0.14;
  rail.castShadow = true;
  rail.receiveShadow = true;
  group.add(rail);

  // Recessed brass cup holders along the racetrack
  const cupMat = new THREE.MeshStandardMaterial({ color: '#c8a346', roughness: 0.2, metalness: 0.92 });
  const layouts = getSeatLayouts();
  layouts.forEach((seat, idx) => {
    const a = Math.atan2(seat.avatarPos.x / (TABLE_RX + 0.88), seat.avatarPos.z / (TABLE_RZ + 0.82)) + 0.23;
    const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.08, 0.03, 16), cupMat);
    ch.position.set(Math.sin(a) * (TABLE_RX - 0.18), TABLE_SURFACE_Y + 0.048, Math.cos(a) * (TABLE_RZ - 0.18));
    group.add(ch);
    const chInner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.072, 0.034, 16),
      new THREE.MeshStandardMaterial({ color: '#111418', roughness: 0.6 }),
    );
    chInner.position.set(ch.position.x, ch.position.y + 0.002, ch.position.z);
    group.add(chInner);
    void idx;
  });

  // --- DEALER SHOE / DECK ON FELT ---
  const deckBlock = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.07, 0.34),
    new THREE.MeshStandardMaterial({ color: '#f3eee2', roughness: 0.48 }),
  );
  deckBlock.position.set(-1.32, TABLE_SURFACE_Y + 0.036, -0.78);
  deckBlock.rotation.y = 0.28;
  deckBlock.castShadow = true;
  group.add(deckBlock);

  const deckCap = new THREE.Mesh(
    new THREE.BoxGeometry(0.244, 0.01, 0.344),
    new THREE.MeshStandardMaterial({ color: '#1e242e', roughness: 0.35 }),
  );
  deckCap.position.set(deckBlock.position.x, TABLE_SURFACE_Y + 0.074, deckBlock.position.z);
  deckCap.rotation.y = deckBlock.rotation.y;
  group.add(deckCap);

  // --- DEALER BUTTON ---
  const dealerMat = new THREE.MeshStandardMaterial({
    map: dealerBtnTex,
    roughness: 0.26,
    metalness: 0.08,
  });
  const dealerEdgeMat = new THREE.MeshStandardMaterial({ color: '#d4af37', roughness: 0.25, metalness: 0.85 });
  const dealerButton = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115, 0.115, 0.028, 28),
    [dealerEdgeMat, dealerMat, dealerEdgeMat],
  );
  dealerButton.position.copy(layouts[0].dealerBtnPos);
  dealerButton.castShadow = true;
  group.add(dealerButton);

  // --- ACTIVE TURN HIGHLIGHT RING ON FELT ---
  const turnRing = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.34, 32),
    new THREE.MeshBasicMaterial({
      color: '#f2c94c',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  turnRing.rotation.x = -Math.PI / 2;
  turnRing.position.set(0, TABLE_SURFACE_Y + 0.012, 0);
  turnRing.visible = false;
  group.add(turnRing);

  // --- OVERHEAD CHAMPIONSHIP PENDANT CHANDELIER ---
  const pendantGroup = new THREE.Group();
  pendantGroup.position.set(0, 4.15, 0);
  const shadeMat = new THREE.MeshStandardMaterial({
    color: '#1b1e25',
    roughness: 0.38,
    metalness: 0.65,
  });
  const shadeGeo = new THREE.ExtrudeGeometry(
    createOvalRingShape(2.15, 1.05, 1.85, 0.78),
    { depth: 0.26, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 },
  );
  shadeGeo.rotateX(Math.PI / 2);
  const shade = new THREE.Mesh(shadeGeo, shadeMat);
  pendantGroup.add(shade);

  const lampGlowMat = new THREE.MeshStandardMaterial({
    color: '#fff6e0',
    emissive: theme.lightTint,
    emissiveIntensity: 2.0,
    roughness: 0.2,
  });
  const diffuser = new THREE.Mesh(new THREE.CircleGeometry(1, 48), lampGlowMat);
  diffuser.rotation.x = Math.PI / 2;
  diffuser.scale.set(1.88, 0.8, 1);
  diffuser.position.y = -0.22;
  pendantGroup.add(diffuser);

  const brassRim = new THREE.Mesh(
    new THREE.ExtrudeGeometry(
      createOvalRingShape(2.18, 1.08, 2.08, 0.98),
      { depth: 0.04, bevelEnabled: false },
    ).rotateX(Math.PI / 2),
    trimMat,
  );
  brassRim.position.y = -0.24;
  pendantGroup.add(brassRim);

  for (const rodX of [-1.2, 1.2]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 4.2, 8), trimMat);
    rod.position.set(rodX, 2.1, 0);
    pendantGroup.add(rod);
  }
  group.add(pendantGroup);

  const applyTheme = (nextTheme: TableTheme, aniso: number) => {
    const prevFelt = feltMat.map;
    const prevLeather = leatherMat.map;
    const prevWood = woodMat.map;
    const prevCarpet = carpetMat.map;

    feltMat.map = createTableFeltTexture(nextTheme, aniso);
    feltMat.needsUpdate = true;
    leatherMat.map = createLeatherTexture(nextTheme.leatherColor, aniso);
    leatherMat.needsUpdate = true;
    woodMat.map = createWoodTexture(nextTheme.railWood, aniso);
    woodMat.needsUpdate = true;
    carpetMat.map = createCarpetTexture(nextTheme.carpetColor, aniso);
    carpetMat.needsUpdate = true;
    trimMat.color.set(nextTheme.trimMetal);
    lampGlowMat.emissive.set(nextTheme.lightTint);

    prevFelt?.dispose();
    prevLeather?.dispose();
    prevWood?.dispose();
    prevCarpet?.dispose();
  };

  return {
    group,
    feltMat,
    leatherMat,
    woodMat,
    trimMat,
    carpetMat,
    dealerButton,
    turnRing,
    lampGlowMat,
    sconceMat,
    applyTheme,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material?.dispose();
        }
      });
    },
  };
}

/** Build a realistic stack of clay casino chips representing an arbitrary dollar amount */
export function buildChipStackGroup(amount: number, anisotropy = 4): THREE.Group {
  const g = new THREE.Group();
  if (amount <= 0) return g;

  const denoms = [
    { val: 1000, color: '#1f232b', stripe: '#d4af37', label: '1K' },
    { val: 500, color: '#4c266e', stripe: '#f4f0e4', label: '500' },
    { val: 100, color: '#155e43', stripe: '#e7cf91', label: '100' },
    { val: 25, color: '#b42336', stripe: '#f5f2ea', label: '25' },
    { val: 5, color: '#24508f', stripe: '#f5f2ea', label: '5' },
  ];

  const chipGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.017, 18);
  let remaining = Math.min(amount, 25000);
  const stacks: Array<{ denom: (typeof denoms)[number]; count: number }> = [];

  for (const d of denoms) {
    if (remaining >= d.val) {
      const cnt = Math.min(10, Math.floor(remaining / d.val));
      if (cnt > 0) {
        stacks.push({ denom: d, count: cnt });
        remaining -= cnt * d.val;
      }
    }
    if (stacks.length >= 4) break;
  }

  if (stacks.length === 0) {
    stacks.push({ denom: denoms[4], count: Math.min(6, Math.max(1, Math.ceil(amount / 5))) });
  }

  const spacing = 0.15;
  const startX = -((stacks.length - 1) * spacing) / 2;

  stacks.forEach((s, si) => {
    const faceTex = getChipFaceTexture(s.denom.color, s.denom.stripe, s.denom.label, anisotropy);
    const sideMat = new THREE.MeshStandardMaterial({ color: s.denom.color, roughness: 0.42, metalness: 0.08 });
    const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.36, metalness: 0.06 });
    const ox = startX + si * spacing;
    const oz = (si % 2) * 0.055;

    for (let i = 0; i < s.count; i++) {
      const chip = new THREE.Mesh(chipGeo, [sideMat, faceMat, sideMat]);
      chip.position.set(ox + Math.sin(i * 2.1 + si) * 0.004, 0.009 + i * 0.0175, oz + Math.cos(i * 1.7) * 0.004);
      chip.rotation.y = (i * 0.5 + si) % (Math.PI * 2);
      chip.castShadow = i === s.count - 1;
      chip.receiveShadow = true;
      g.add(chip);
    }
  });

  return g;
}
