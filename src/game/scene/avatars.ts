import * as THREE from 'three';
import type { AvatarConfig, AvatarEmote, ProtectorStyle } from '../types';

export interface AvatarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  eyelids: THREE.Mesh[];
  seatChair: THREE.Group;
  phaseOffset: number;
  emote: AvatarEmote;
  emoteTimer: number;
  currentTurnWeight: number;
  blinkTimer: number;
  dispose: () => void;
}

function disposeGroupResources(group: THREE.Group): void {
  const mats = new Set<THREE.Material>();
  const geos = new Set<THREE.BufferGeometry>();
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) geos.add(mesh.geometry);
      if (Array.isArray(mesh.material)) mesh.material.forEach((m) => mats.add(m));
      else if (mesh.material) mats.add(mesh.material);
    }
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

/** Build a luxury tufted leather swivel poker chair anchored at y = 0 */
export function buildPokerChair(leatherHex = '#1b1d23', brassHex = '#c8a346'): THREE.Group {
  const chair = new THREE.Group();

  const leatherMat = new THREE.MeshStandardMaterial({
    color: leatherHex,
    roughness: 0.56,
    metalness: 0.08,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: brassHex,
    roughness: 0.28,
    metalness: 0.88,
  });

  // Base pedestal & 5-spoke casters
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.42, 16), metalMat);
  hub.position.y = 0.24;
  chair.add(hub);

  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.38), metalMat);
    leg.position.set(Math.sin(a) * 0.19, 0.08, Math.cos(a) * 0.19);
    leg.rotation.y = a;
    leg.rotation.x = 0.08;
    chair.add(leg);

    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 10), leatherMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(Math.sin(a) * 0.35, 0.035, Math.cos(a) * 0.35);
    chair.add(wheel);
  }

  // Seat cushion
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 0.1, 20), leatherMat);
  seat.scale.set(1.05, 1, 0.96);
  seat.position.y = 0.48;
  seat.castShadow = true;
  seat.receiveShadow = true;
  chair.add(seat);

  // Curved backrest
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.62, 0.11), leatherMat);
  back.position.set(0, 0.86, -0.32);
  back.rotation.x = -0.14;
  back.castShadow = true;
  chair.add(back);

  const headrest = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.42, 6, 12), leatherMat);
  headrest.rotation.z = Math.PI / 2;
  headrest.position.set(0, 1.18, -0.37);
  chair.add(headrest);

  // Brass trim bar on chair back
  const trim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.014, 8, 24, Math.PI), metalMat);
  trim.position.set(0, 1.05, -0.37);
  chair.add(trim);

  // Armrests
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.24, 10), metalMat);
    post.position.set(side * 0.35, 0.6, -0.05);
    chair.add(post);

    const pad = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.34, 5, 10), leatherMat);
    pad.rotation.x = Math.PI / 2;
    pad.position.set(side * 0.35, 0.72, -0.02);
    chair.add(pad);
  }

  return chair;
}

/** Build a composite multi-part stylized 3D poker avatar facing +Z toward the table */
export function buildAvatarRig(config: AvatarConfig, seatIndex: number): AvatarRig {
  const root = new THREE.Group();
  const seatChair = buildPokerChair('#1a1d24', '#c29f46');
  root.add(seatChair);

  const bodyGroup = new THREE.Group();
  // Seated hip pivot above seat cushion
  bodyGroup.position.set(0, 0.56, 0.0);
  root.add(bodyGroup);

  const populateAvatar = (cfg: AvatarConfig) => {
    const skinMat = new THREE.MeshStandardMaterial({
      color: cfg.skinTone,
      roughness: 0.62,
      metalness: 0.02,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: cfg.hairColor,
      roughness: 0.78,
      metalness: 0.05,
    });
    const outfitMat = new THREE.MeshPhysicalMaterial({
      color: cfg.outfitColor,
      roughness: cfg.outfitStyle === 'jacket' ? 0.38 : cfg.outfitStyle === 'hoodie' ? 0.88 : 0.72,
      metalness: cfg.outfitStyle === 'jacket' ? 0.14 : 0.03,
      sheen: cfg.outfitStyle === 'tuxedo' || cfg.outfitStyle === 'waistcoat' ? 0.45 : 0.1,
      sheenRoughness: 0.55,
    });
    const shirtMat = new THREE.MeshStandardMaterial({
      color: cfg.outfitStyle === 'hoodie' ? cfg.accentColor : '#f2efe9',
      roughness: 0.76,
      metalness: 0.0,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: cfg.accentColor,
      roughness: 0.36,
      metalness: cfg.accentColor.toLowerCase() === '#d4af37' ? 0.75 : 0.2,
    });
    const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: '#f5f5f5', roughness: 0.2 });
    const irisMat = new THREE.MeshStandardMaterial({ color: cfg.eyeColor, roughness: 0.18 });
    const pupilMat = new THREE.MeshStandardMaterial({ color: '#111318', roughness: 0.12 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: '#1a1e26', roughness: 0.82 });

    // Legs (seated bent forward toward table)
    for (const side of [-1, 1]) {
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.28, 6, 12), pantsMat);
      thigh.rotation.x = Math.PI / 2;
      thigh.position.set(side * 0.13, 0.02, 0.18);
      bodyGroup.add(thigh);
    }

    const sw = THREE.MathUtils.clamp(cfg.shoulderWidth || 1, 0.88, 1.15);

    // Primary Torso Silhouette
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.245 * sw, 0.205, 0.54, 18), outfitMat);
    torso.scale.set(1.06, 1, 0.72);
    torso.position.set(0, 0.31, 0);
    torso.castShadow = true;
    torso.receiveShadow = true;
    bodyGroup.add(torso);

    // Rounded shoulders cap
    const shoulders = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.125, 0.36 * sw, 8, 14),
      outfitMat,
    );
    shoulders.rotation.z = Math.PI / 2;
    shoulders.scale.set(1, 1, 0.84);
    shoulders.position.set(0, 0.54, 0);
    shoulders.castShadow = true;
    bodyGroup.add(shoulders);

    // Outfit specific details
    if (cfg.outfitStyle === 'suit' || cfg.outfitStyle === 'tuxedo' || cfg.outfitStyle === 'waistcoat') {
      // Shirt V-insert
      const shirt = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.03, 0.3, 10), shirtMat);
      shirt.scale.set(1, 1, 0.45);
      shirt.position.set(0, 0.44, 0.145);
      bodyGroup.add(shirt);

      // Crisp lapels
      for (const side of [-1, 1]) {
        const lapelMat = cfg.outfitStyle === 'tuxedo'
          ? new THREE.MeshStandardMaterial({ color: '#111419', roughness: 0.26, metalness: 0.18 })
          : outfitMat;
        const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.31, 0.032), lapelMat);
        lapel.position.set(side * 0.072, 0.43, 0.156);
        lapel.rotation.z = side * 0.22;
        bodyGroup.add(lapel);
      }

      if (cfg.outfitStyle === 'tuxedo') {
        // Bowtie
        for (const side of [-1, 1]) {
          const wing = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.065, 8), accentMat);
          wing.rotation.z = side * (Math.PI / 2);
          wing.position.set(side * 0.036, 0.555, 0.18);
          bodyGroup.add(wing);
        }
        const knot = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), accentMat);
        knot.position.set(0, 0.555, 0.186);
        bodyGroup.add(knot);
      } else {
        // Silk necktie
        const knot = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.05, 6), accentMat);
        knot.rotation.x = Math.PI;
        knot.position.set(0, 0.535, 0.182);
        bodyGroup.add(knot);

        const tie = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.22, 0.018), accentMat);
        tie.position.set(0, 0.41, 0.182);
        bodyGroup.add(tie);
      }

      // Pocket square
      const square = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.032, 0.012), accentMat);
      square.position.set(-0.125, 0.42, 0.165);
      square.rotation.z = 0.08;
      bodyGroup.add(square);
    } else if (cfg.outfitStyle === 'jacket') {
      // Metallic zipper & popped collar
      const zip = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.42, 0.025), accentMat);
      zip.position.set(0, 0.36, 0.168);
      bodyGroup.add(zip);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.032, 8, 20, Math.PI * 1.45), outfitMat);
      collar.rotation.x = Math.PI / 2;
      collar.rotation.z = Math.PI * 0.78;
      collar.position.set(0, 0.59, -0.01);
      bodyGroup.add(collar);
    } else if (cfg.outfitStyle === 'hoodie') {
      // Hood rim behind neck + drawstrings
      const hood = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.052, 10, 22), outfitMat);
      hood.rotation.x = Math.PI / 2.2;
      hood.position.set(0, 0.61, -0.04);
      bodyGroup.add(hood);
      for (const side of [-1, 1]) {
        const string = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 6), accentMat);
        string.position.set(side * 0.055, 0.47, 0.18);
        bodyGroup.add(string);
      }
    } else {
      // Polo collar & buttons
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.024, 8, 18), outfitMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 0.585, 0);
      bodyGroup.add(collar);
      const placket = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.16, 0.018), accentMat);
      placket.position.set(0, 0.5, 0.168);
      bodyGroup.add(placket);
    }

    // Neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.14, 14), skinMat);
    neck.position.set(0, 0.64, 0.0);
    bodyGroup.add(neck);

    // Arms resting comfortably forward on the poker table rail
    const buildArm = (side: -1 | 1): THREE.Group => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.27 * sw, 0.53, 0.01);

      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.25, 6, 12), outfitMat);
      upper.position.set(side * 0.03, -0.14, 0.08);
      upper.rotation.x = -0.45;
      upper.rotation.z = side * 0.15;
      upper.castShadow = true;
      arm.add(upper);

      const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.24, 6, 12), outfitMat);
      fore.position.set(side * 0.01, -0.25, 0.28);
      fore.rotation.x = 1.48;
      fore.rotation.z = -side * 0.28;
      fore.castShadow = true;
      arm.add(fore);

      // Watch / cuff accent on left wrist
      if (side === -1) {
        const watch = new THREE.Mesh(
          new THREE.CylinderGeometry(0.056, 0.056, 0.025, 14),
          new THREE.MeshStandardMaterial({ color: '#d4af37', roughness: 0.22, metalness: 0.9 }),
        );
        watch.rotation.x = Math.PI / 2;
        watch.position.set(-0.04, -0.255, 0.39);
        arm.add(watch);
      }

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 10), skinMat);
      hand.scale.set(0.95, 0.72, 1.12);
      hand.position.set(side * -0.055, -0.25, 0.44);
      arm.add(hand);

      return arm;
    };

    const leftArm = buildArm(-1);
    const rightArm = buildArm(1);
    bodyGroup.add(leftArm, rightArm);

    // HEAD GROUP
    const headGroup = new THREE.Group();
    const hs = THREE.MathUtils.clamp(cfg.headScale || 1, 0.9, 1.1);
    headGroup.position.set(0, 0.85, 0.01);
    headGroup.scale.setScalar(hs);
    bodyGroup.add(headGroup);

    // Sculpted head + jawline
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.185, 24, 22), skinMat);
    head.scale.set(0.92, 1.07, 0.96);
    head.castShadow = true;
    headGroup.add(head);

    // Ears
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), skinMat);
      ear.scale.set(0.45, 0.95, 0.75);
      ear.position.set(side * 0.168, -0.01, -0.01);
      headGroup.add(ear);
    }

    // Nose
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.072, 10), skinMat);
    nose.position.set(0, -0.012, 0.184);
    nose.rotation.x = Math.PI * 0.36;
    headGroup.add(nose);

    // Eyes & blinkable eyelids
    const eyelids: THREE.Mesh[] = [];
    for (const side of [-1, 1]) {
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.029, 12, 10), eyeWhiteMat);
      sclera.position.set(side * 0.062, 0.032, 0.156);
      headGroup.add(sclera);

      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 10), irisMat);
      iris.position.set(side * 0.062, 0.032, 0.178);
      headGroup.add(iris);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), pupilMat);
      pupil.position.set(side * 0.062, 0.032, 0.189);
      headGroup.add(pupil);

      // Eyebrow
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.016, 0.022), hairMat);
      brow.position.set(side * 0.062, 0.074, 0.162);
      brow.rotation.z = side * -0.08;
      headGroup.add(brow);

      // Eyelid (scales Y down to blink)
      const lid = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), skinMat);
      lid.position.set(side * 0.062, 0.036, 0.158);
      lid.scale.set(1.02, 0.05, 1.02);
      headGroup.add(lid);
      eyelids.push(lid);
    }

    // Subtle composed smile mouth
    const mouth = new THREE.Mesh(
      new THREE.TorusGeometry(0.032, 0.007, 6, 12, Math.PI * 0.72),
      new THREE.MeshStandardMaterial({ color: '#7a4038', roughness: 0.6 }),
    );
    mouth.position.set(0, -0.074, 0.158);
    mouth.rotation.z = Math.PI * 1.14;
    headGroup.add(mouth);

    // Facial hair options
    if (cfg.facialHair === 'stubble') {
      const stub = new THREE.Mesh(
        new THREE.SphereGeometry(0.168, 16, 14, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.4),
        new THREE.MeshStandardMaterial({
          color: cfg.hairColor,
          roughness: 0.9,
          transparent: true,
          opacity: 0.35,
        }),
      );
      stub.scale.set(0.95, 1.02, 0.97);
      stub.position.set(0, -0.02, 0.012);
      headGroup.add(stub);
    } else if (cfg.facialHair === 'beard') {
      const beard = new THREE.Mesh(new THREE.SphereGeometry(0.172, 16, 14), hairMat);
      beard.scale.set(0.92, 0.68, 0.9);
      beard.position.set(0, -0.105, 0.032);
      headGroup.add(beard);
      const stache = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.075, 4, 8), hairMat);
      stache.rotation.z = Math.PI / 2;
      stache.position.set(0, -0.052, 0.168);
      headGroup.add(stache);
    } else if (cfg.facialHair === 'mustache') {
      for (const side of [-1, 1]) {
        const curl = new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.048, 4, 8), hairMat);
        curl.rotation.z = side * (Math.PI / 2.2);
        curl.position.set(side * 0.03, -0.055, 0.172);
        headGroup.add(curl);
      }
    } else if (cfg.facialHair === 'goatee') {
      const chin = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), hairMat);
      chin.scale.set(0.95, 1.15, 0.8);
      chin.position.set(0, -0.132, 0.125);
      headGroup.add(chin);
      const stache = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.062, 4, 8), hairMat);
      stache.rotation.z = Math.PI / 2;
      stache.position.set(0, -0.052, 0.168);
      headGroup.add(stache);
    }

    // Hairstyles
    if (cfg.hairStyle !== 'bald') {
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.194, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.54),
        hairMat,
      );
      cap.scale.set(0.94, 1.05, 0.99);
      cap.position.set(0, 0.022, -0.008);
      headGroup.add(cap);

      if (cfg.hairStyle === 'slick') {
        const sweep = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.21, 6, 12), hairMat);
        sweep.rotation.z = Math.PI / 2;
        sweep.rotation.y = 0.08;
        sweep.position.set(0, 0.165, 0.035);
        headGroup.add(sweep);
        const back = new THREE.Mesh(new THREE.SphereGeometry(0.172, 16, 12), hairMat);
        back.scale.set(0.96, 0.86, 0.85);
        back.position.set(0, -0.01, -0.055);
        headGroup.add(back);
      } else if (cfg.hairStyle === 'pompadour') {
        const wave = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.16, 8, 12), hairMat);
        wave.rotation.z = Math.PI / 2;
        wave.position.set(0, 0.195, 0.085);
        headGroup.add(wave);
      } else if (cfg.hairStyle === 'crop') {
        const fringe = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.052, 0.095), hairMat);
        fringe.position.set(0, 0.145, 0.132);
        fringe.rotation.x = 0.22;
        headGroup.add(fringe);
      } else if (cfg.hairStyle === 'curly') {
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2;
          const curl = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 10), hairMat);
          curl.position.set(Math.cos(a) * 0.12, 0.155 + (i % 2) * 0.03, Math.sin(a) * 0.12);
          headGroup.add(curl);
        }
      } else if (cfg.hairStyle === 'bob') {
        for (const side of [-1, 1]) {
          const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.18, 6, 10), hairMat);
          lock.position.set(side * 0.165, -0.035, -0.02);
          lock.rotation.z = side * -0.1;
          headGroup.add(lock);
        }
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.14), hairMat);
        back.position.set(0, -0.05, -0.115);
        headGroup.add(back);
      } else if (cfg.hairStyle === 'long') {
        for (const side of [-1, 1]) {
          const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.36, 6, 12), hairMat);
          lock.position.set(side * 0.168, -0.14, -0.045);
          headGroup.add(lock);
        }
        const drape = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.44, 0.14), hairMat);
        drape.position.set(0, -0.16, -0.125);
        headGroup.add(drape);
      }
    }

    // Eyewear
    if (cfg.eyewear !== 'none') {
      const frameMat = new THREE.MeshStandardMaterial({
        color: cfg.eyewearColor || '#d4af37',
        roughness: 0.22,
        metalness: 0.85,
      });
      const lensMat = new THREE.MeshPhysicalMaterial({
        color: cfg.eyewear === 'aviator' || cfg.eyewear === 'visor' ? '#121822' : '#d8e6f2',
        roughness: 0.08,
        metalness: cfg.eyewear === 'aviator' || cfg.eyewear === 'visor' ? 0.65 : 0.1,
        transparent: true,
        opacity: cfg.eyewear === 'aviator' || cfg.eyewear === 'visor' ? 0.88 : 0.28,
        clearcoat: 1,
      });

      if (cfg.eyewear === 'visor') {
        const shield = new THREE.Mesh(new THREE.BoxGeometry(0.275, 0.078, 0.04), lensMat);
        shield.position.set(0, 0.036, 0.184);
        headGroup.add(shield);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.295, 0.014, 0.045), frameMat);
        bar.position.set(0, 0.076, 0.186);
        headGroup.add(bar);
      } else {
        for (const side of [-1, 1]) {
          const ringGeo = cfg.eyewear === 'classic'
            ? new THREE.BoxGeometry(0.098, 0.068, 0.018)
            : new THREE.TorusGeometry(0.044, 0.006, 8, 18);
          const rim = new THREE.Mesh(ringGeo, frameMat);
          rim.position.set(side * 0.064, 0.032, 0.185);
          headGroup.add(rim);

          const lens = new THREE.Mesh(new THREE.CircleGeometry(0.041, 16), lensMat);
          lens.position.set(side * 0.064, 0.032, 0.188);
          headGroup.add(lens);

          // Temple arm
          const temple = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.175), frameMat);
          temple.position.set(side * 0.128, 0.036, 0.098);
          temple.rotation.y = side * -0.14;
          headGroup.add(temple);
        }
        const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.009, 0.01), frameMat);
        bridge.position.set(0, 0.04, 0.19);
        headGroup.add(bridge);
      }
    }

    // Headwear
    if (cfg.headwear !== 'none') {
      const hatMat = new THREE.MeshStandardMaterial({
        color: cfg.headwearColor || '#1f242d',
        roughness: 0.78,
        metalness: 0.04,
      });
      const bandMat = new THREE.MeshStandardMaterial({
        color: cfg.accentColor,
        roughness: 0.38,
        metalness: 0.45,
      });

      if (cfg.headwear === 'fedora') {
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.31, 0.022, 26), hatMat);
        brim.scale.set(0.95, 1, 1.08);
        brim.position.set(0, 0.155, 0.01);
        headGroup.add(brim);

        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.185, 0.145, 22), hatMat);
        crown.position.set(0, 0.23, 0);
        headGroup.add(crown);

        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.187, 0.189, 0.032, 22), bandMat);
        band.position.set(0, 0.182, 0);
        headGroup.add(band);
      } else if (cfg.headwear === 'cowboy') {
        const brim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 8, 24), hatMat);
        brim.rotation.x = Math.PI / 2;
        brim.scale.set(1.08, 1.24, 0.32);
        brim.position.set(0, 0.16, 0.01);
        headGroup.add(brim);

        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.19, 0.19, 18), hatMat);
        crown.position.set(0, 0.245, -0.01);
        headGroup.add(crown);

        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.193, 0.03, 18), bandMat);
        band.position.set(0, 0.175, -0.01);
        headGroup.add(band);
      } else if (cfg.headwear === 'cap') {
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(0.198, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
          hatMat,
        );
        dome.scale.set(0.95, 0.96, 1.0);
        dome.position.set(0, 0.06, 0);
        headGroup.add(dome);
        const bill = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.016, 18, 1, false, -1.0, 2.0), hatMat);
        bill.position.set(0, 0.115, 0.125);
        bill.rotation.x = 0.09;
        headGroup.add(bill);
      } else if (cfg.headwear === 'beanie') {
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.202, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), hatMat);
        dome.scale.set(0.96, 1.12, 1.0);
        dome.position.set(0, 0.075, -0.015);
        headGroup.add(dome);
        const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.184, 0.034, 8, 24), hatMat);
        cuff.rotation.x = Math.PI / 2;
        cuff.position.set(0, 0.125, 0);
        headGroup.add(cuff);
      } else if (cfg.headwear === 'bandana') {
        const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.188, 0.028, 8, 24), bandMat);
        wrap.rotation.x = Math.PI / 2;
        wrap.position.set(0, 0.12, 0.0);
        headGroup.add(wrap);
      }
    }

    return { headGroup, leftArm, rightArm, eyelids };
  };

  const parts = populateAvatar(config);

  return {
    root,
    bodyGroup,
    headGroup: parts.headGroup,
    leftArm: parts.leftArm,
    rightArm: parts.rightArm,
    eyelids: parts.eyelids,
    seatChair,
    phaseOffset: seatIndex * 1.15,
    emote: 'idle',
    emoteTimer: 0,
    currentTurnWeight: 0,
    blinkTimer: 1.5 + Math.random() * 3.5,
    dispose: () => disposeGroupResources(root),
  };
}

/** Build a custom 3D poker card protector sitting flush on the felt beside each seat's cards */
export function buildCardProtector(style: ProtectorStyle): THREE.Group {
  const g = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#d4af37',
    roughness: 0.22,
    metalness: 0.92,
  });
  const emeraldMat = new THREE.MeshPhysicalMaterial({
    color: '#177553',
    roughness: 0.25,
    metalness: 0.15,
    clearcoat: 0.9,
  });
  const ivoryMat = new THREE.MeshStandardMaterial({
    color: '#f5f1e6',
    roughness: 0.35,
    metalness: 0.05,
  });

  if (style === 'gold_coin') {
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.028, 24), goldMat);
    coin.position.y = 0.014;
    coin.castShadow = true;
    g.add(coin);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.008, 8, 24), goldMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.029;
    g.add(ring);
  } else if (style === 'lucky_die') {
    const die = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.115, 0.115), new THREE.MeshPhysicalMaterial({
      color: '#b42336',
      roughness: 0.16,
      metalness: 0.08,
      clearcoat: 1,
    }));
    die.position.y = 0.058;
    die.rotation.y = 0.4;
    die.castShadow = true;
    g.add(die);
    const pip = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), ivoryMat);
    pip.position.set(0, 0.116, 0);
    g.add(pip);
  } else if (style === 'trophy') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.082, 0.04, 16), new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.45 }));
    base.position.y = 0.02;
    g.add(base);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.032, 0.09, 12), goldMat);
    stem.position.y = 0.08;
    g.add(stem);
    const cup = new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(0.02, 0),
      new THREE.Vector2(0.068, 0.05),
      new THREE.Vector2(0.075, 0.11),
      new THREE.Vector2(0.062, 0.11),
    ], 16), goldMat);
    cup.position.y = 0.115;
    cup.castShadow = true;
    g.add(cup);
  } else if (style === 'emerald_chip') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.03, 24), emeraldMat);
    base.position.y = 0.015;
    base.castShadow = true;
    g.add(base);
    const inlay = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.033, 20), goldMat);
    inlay.position.y = 0.016;
    g.add(inlay);
  } else {
    const shoe = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.02, 10, 20, Math.PI * 1.45), goldMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.rotation.z = Math.PI * 0.78;
    shoe.position.y = 0.022;
    shoe.castShadow = true;
    g.add(shoe);
  }

  return g;
}

/** Update avatar pose every frame using smooth damping & procedural idle/emote motion */
export function updateAvatarRig(
  rig: AvatarRig,
  delta: number,
  elapsed: number,
  isActiveTurn: boolean,
  isFolded: boolean,
): void {
  const targetTurn = isActiveTurn ? 1 : 0;
  rig.currentTurnWeight = THREE.MathUtils.damp(rig.currentTurnWeight, targetTurn, 5, delta);

  if (rig.emoteTimer > 0) {
    rig.emoteTimer = Math.max(0, rig.emoteTimer - delta);
    if (rig.emoteTimer === 0) rig.emote = 'idle';
  }

  const t = elapsed + rig.phaseOffset;
  const breath = Math.sin(t * 1.6) * 0.012;

  let targetLeanX = 0.05 + rig.currentTurnWeight * 0.1;
  let targetBodyY = 0.56 + breath;
  let targetHeadY = Math.sin(t * 0.55) * 0.11;
  let targetHeadX = Math.sin(t * 0.8) * 0.03 + rig.currentTurnWeight * 0.06;
  let targetHeadZ = 0;
  let rightArmLift = 0;

  if (isFolded) {
    targetLeanX = -0.14;
    targetHeadX = -0.05;
  }

  if (rig.emote === 'bet' || rig.emote === 'allin') {
    const pulse = Math.sin(Math.min(1, rig.emoteTimer * 2.2) * Math.PI);
    targetLeanX = 0.22 * pulse + 0.08;
    rightArmLift = 0.18 * pulse;
  } else if (rig.emote === 'win') {
    const cheer = Math.sin(elapsed * 8) * 0.04;
    targetBodyY = 0.59 + Math.abs(cheer);
    targetHeadX = -0.12;
    targetHeadZ = Math.sin(elapsed * 4) * 0.08;
    rightArmLift = 0.35;
  } else if (rig.emote === 'fold') {
    targetHeadY = Math.sin(elapsed * 12) * 0.22;
    targetLeanX = -0.18;
  } else if (rig.emote === 'check') {
    rightArmLift = Math.abs(Math.sin(elapsed * 10)) * 0.08;
  }

  rig.bodyGroup.position.y = THREE.MathUtils.damp(rig.bodyGroup.position.y, targetBodyY, 6, delta);
  rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, targetLeanX, 5, delta);

  rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, targetHeadY, 4, delta);
  rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, targetHeadX, 4, delta);
  rig.headGroup.rotation.z = THREE.MathUtils.damp(rig.headGroup.rotation.z, targetHeadZ, 4, delta);

  rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -rightArmLift, 7, delta);
  rig.leftArm.rotation.x = THREE.MathUtils.damp(
    rig.leftArm.rotation.x,
    rig.emote === 'win' ? -0.35 : 0,
    7,
    delta,
  );

  // Subtle realistic blinking
  rig.blinkTimer -= delta;
  if (rig.blinkTimer <= 0) {
    rig.blinkTimer = 2.6 + Math.random() * 3.8;
  }
  const lidScale = rig.blinkTimer < 0.14 ? 1.05 : 0.05;
  for (const lid of rig.eyelids) {
    lid.scale.y = THREE.MathUtils.damp(lid.scale.y, lidScale, 28, delta);
  }
}
