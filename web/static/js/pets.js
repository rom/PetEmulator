// The seven playable animals: stats, abilities and procedurally built,
// animated models (legs, tails, ears, blinking eyes and silly accessories).

import * as THREE from '../vendor/three.module.min.js';
import { tex } from './textures.js';
import { TAU, lerp } from './util.js';

export const PETS = {
  goat: {
    name: 'Gary', species: 'Goat', blurb: 'Headbutts first, asks questions never. Will lick anything.',
    adventure: 'Suburban vandalism with a side of tin cans', size: 1, radius: 0.5, speed: 7.2, sprint: 12, jump: 8.8,
    doubleJump: false, hearts: 3, mass: 3, power: 1.35, voice: 'bleat', pitch: 1, grabRange: 2.6, sneak: 1,
    attack: 'Headbutt', special: 'Rocket Ram', specialCost: 30, color: '#ece5d6', pattern: 'patches', food: 'tin can',
  },
  sheep: {
    name: 'Shirley', species: 'Sheep', blurb: 'A fluffy cloud with legs and a sweater she knitted herself.',
    adventure: 'Escaping the farm, one bounce at a time', size: 1, radius: 0.55, speed: 6.4, sprint: 10.5, jump: 8.4,
    doubleJump: true, hearts: 4, mass: 2.5, power: 1.0, voice: 'baa', pitch: 1, grabRange: 2.2, sneak: 1,
    attack: 'Fluff Bump', special: 'Wool Ball Roll', specialCost: 25, color: '#f6f3ec', pattern: 'plain', food: 'clover',
  },
  cat: {
    name: 'Mr. Whiskers', species: 'Cat', blurb: 'Knocks things off tables professionally. Has nine lives (well, five hearts).',
    adventure: 'Heists, high places and stolen fish', size: 1, radius: 0.4, speed: 7.8, sprint: 12.5, jump: 10.5,
    doubleJump: true, hearts: 5, mass: 1.4, power: 0.95, voice: 'meow', pitch: 1, grabRange: 2.2, sneak: 0.8,
    attack: 'Claw Swipe', special: 'Pounce', specialCost: 20, color: '#e8964a', pattern: 'tabby', food: 'fish',
  },
  kitten: {
    name: 'Pickles', species: 'Kitten', blurb: 'Tiny. Fluffy. Weaponised cuteness. Humans cannot resist.',
    adventure: 'Being adorable at people until they give up', size: 0.62, radius: 0.3, speed: 7, sprint: 11.5, jump: 8.6,
    doubleJump: true, hearts: 3, mass: 0.7, power: 0.7, voice: 'meow', pitch: 1.6, grabRange: 1.8, sneak: 0.55,
    attack: 'Tiny Swipe', special: 'Cute Overload', specialCost: 30, color: '#9aa1ab', pattern: 'tabby', food: 'milk',
  },
  dog: {
    name: 'Sir Barksalot', species: 'Dog', blurb: 'A very good boy. The best boy. Possibly the fastest boy.',
    adventure: 'Fetch quests, mail carriers and the eternal squirrel', size: 1, radius: 0.48, speed: 8.4, sprint: 13.6, jump: 8.4,
    doubleJump: false, hearts: 4, mass: 2.6, power: 1.15, voice: 'bark', pitch: 1, grabRange: 2.4, sneak: 1.1,
    attack: 'Tackle', special: 'MEGA BARK', specialCost: 35, color: '#d9a55a', pattern: 'plain', food: 'bone',
  },
  puppy: {
    name: 'Biscuit', species: 'Puppy', blurb: 'Has never once walked when running was an option. Chews shoes.',
    adventure: 'Zoomies, socks and finding a forever home', size: 0.66, radius: 0.32, speed: 7.6, sprint: 12.2, jump: 7.8,
    doubleJump: false, hearts: 3, mass: 0.9, power: 0.8, voice: 'yip', pitch: 1.2, grabRange: 1.9, sneak: 0.8,
    attack: 'Puppy Pounce', special: 'Zoomies', specialCost: 30, color: '#f4efe6', pattern: 'spots', food: 'sausage',
  },
  frog: {
    name: 'Sir Hops-a-Lot', species: 'Frog', blurb: 'A gentleman in a top hat with a tongue longer than his CV.',
    adventure: 'Ponds, flies and very, very high places', size: 0.7, radius: 0.34, speed: 6, sprint: 9.5, jump: 13.5,
    doubleJump: false, hearts: 3, mass: 0.8, power: 0.85, voice: 'ribbit', pitch: 1, grabRange: 7, sneak: 0.9,
    attack: 'Tongue Lash', special: 'Mega Hop', specialCost: 25, color: '#5fbf3f', pattern: 'frog', food: 'fly',
  },
};
export const PET_IDS = Object.keys(PETS);

const TINTS = {
  natural: null, gold: '#e8b54a', choc: '#6b4226', midnight: '#2b2f3a', pink: '#ff8fc4', mint: '#8fe3c4', rainbow: 'rainbow',
};

function std(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...opts });
}

function mesh(geo, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}

function pivot(parent, x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

function eye(parent, x, y, z, r, goat = false) {
  const g = pivot(parent, x, y, z);
  mesh(new THREE.SphereGeometry(r, 16, 12), std('#ffffff', { roughness: 0.25 }), 0, 0, 0, g);
  const pupilMat = std('#111111', { roughness: 0.15 });
  const pupil = goat
    ? mesh(new THREE.BoxGeometry(r * 0.9, r * 0.32, r * 0.3), pupilMat, 0, 0, r * 0.82, g)
    : mesh(new THREE.SphereGeometry(r * 0.55, 12, 10), pupilMat, 0, 0, r * 0.58, g);
  mesh(new THREE.SphereGeometry(r * 0.18, 8, 6), std('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.6 }), r * 0.25, r * 0.3, r * 0.95, g);
  g.userData.pupil = pupil;
  return g;
}

// Builds the model; returns an object with the root group and an animate()
export function buildPet(id, tintName = 'natural') {
  const P = PETS[id];
  let color = P.color;
  const tint = TINTS[tintName];
  const rainbow = tint === 'rainbow';
  if (tint && !rainbow) color = tint;
  const furTex = id === 'sheep' ? tex.wool() : tex.fur(color, P.pattern, 1);
  const fur = id === 'sheep' ? std(tint && !rainbow ? tint : '#f7f4ee', { map: furTex, roughness: 1 }) : std('#ffffff', { map: furTex, roughness: 0.9 });
  const dark = std(id === 'sheep' ? '#2b2724' : new THREE.Color(color).offsetHSL(0, -0.1, -0.35));
  const pink = std('#f2a0a8', { roughness: 0.5 });
  const hoof = std('#3a2e28', { roughness: 0.6 });

  const root = new THREE.Group();
  const body = pivot(root, 0, 0, 0);
  const parts = { root, body, legs: [], ears: [], eyes: [], tail: [], head: null, tongue: null, extras: {} };
  let legLen;

  if (id === 'frog') buildFrog(parts, fur, pink, color);
  else {
    const cfg = {
      goat: { bodyR: 0.3, bodyLen: 0.55, legLen: 0.48, legR: 0.055, headR: 0.19, snout: 0.2, ear: 'side', tail: 'short' },
      sheep: { bodyR: 0.4, bodyLen: 0.4, legLen: 0.36, legR: 0.055, headR: 0.17, snout: 0.14, ear: 'side', tail: 'short' },
      cat: { bodyR: 0.19, bodyLen: 0.5, legLen: 0.3, legR: 0.05, headR: 0.18, snout: 0.05, ear: 'point', tail: 'long' },
      kitten: { bodyR: 0.19, bodyLen: 0.3, legLen: 0.24, legR: 0.055, headR: 0.25, snout: 0.04, ear: 'point', tail: 'long' },
      dog: { bodyR: 0.25, bodyLen: 0.55, legLen: 0.4, legR: 0.065, headR: 0.2, snout: 0.2, ear: 'flop', tail: 'wag' },
      puppy: { bodyR: 0.23, bodyLen: 0.34, legLen: 0.27, legR: 0.07, headR: 0.25, snout: 0.13, ear: 'flop', tail: 'wag' },
    }[id];
    legLen = cfg.legLen;
    body.position.y = legLen + cfg.bodyR * 0.8;
    // torso
    if (id === 'sheep') {
      const wool = std('#ffffff', { map: tex.wool(), roughness: 1 });
      const torso = new THREE.Group();
      body.add(torso);
      const blobs = [[0, 0, 0, 0.42], [0, 0.08, 0.22, 0.33], [0, 0.08, -0.22, 0.33], [0.2, 0.05, 0, 0.3], [-0.2, 0.05, 0, 0.3], [0, 0.22, 0, 0.3], [0.15, 0.15, 0.2, 0.22], [-0.15, 0.15, -0.2, 0.22], [0.15, 0.15, -0.2, 0.22], [-0.15, 0.15, 0.2, 0.22]];
      for (const [x, y, z, r] of blobs) mesh(new THREE.IcosahedronGeometry(r, 2), wool, x, y, z, torso);
      // the hand-knitted sweater (it is a sheep wearing wool, yes)
      const sweater = mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.38, 24, 1, true), std('#e2425b', { map: tex.stripes('#e2425b', '#ffd23f'), side: THREE.DoubleSide, roughness: 1 }), 0, 0.02, 0, torso);
      sweater.rotation.x = Math.PI / 2;
      parts.extras.wool = torso;
    } else {
      const torso = mesh(new THREE.CapsuleGeometry(cfg.bodyR, cfg.bodyLen, 8, 20), fur, 0, 0, 0, body);
      torso.rotation.x = Math.PI / 2;
      // belly
      mesh(new THREE.SphereGeometry(cfg.bodyR * 0.9, 16, 12), std(new THREE.Color(color).offsetHSL(0, -0.1, 0.12)), 0, -cfg.bodyR * 0.25, 0, body).scale.set(1, 0.8, 1.6);
    }
    // legs
    const legX = cfg.bodyR * 0.62, legZ = cfg.bodyLen * 0.48 + (id === 'sheep' ? 0.12 : 0);
    const legMat = id === 'sheep' ? dark : fur;
    for (const [sx, sz, ph] of [[1, 1, 0], [-1, 1, Math.PI], [1, -1, Math.PI], [-1, -1, 0]]) {
      const hip = pivot(body, sx * legX, -cfg.bodyR * 0.3, sz * legZ);
      const len = body.position.y - cfg.bodyR * 0.3;
      mesh(new THREE.CapsuleGeometry(cfg.legR, len - cfg.legR * 2, 4, 10), legMat, 0, -len / 2, 0, hip);
      const footMat = id === 'goat' || id === 'sheep' ? hoof : (id === 'dog' || id === 'puppy' || id === 'cat' || id === 'kitten') && P.pattern !== 'spots' ? std(new THREE.Color(color).offsetHSL(0, -0.2, 0.2)) : fur;
      mesh(new THREE.SphereGeometry(cfg.legR * 1.35, 10, 8), footMat, 0, -len + cfg.legR * 0.6, cfg.legR * 0.4, hip).scale.set(1, 0.7, 1.3);
      parts.legs.push({ g: hip, phase: ph, front: sz > 0 });
    }
    // neck + head
    const neck = pivot(body, 0, cfg.bodyR * 0.5, cfg.bodyLen * 0.5 + cfg.bodyR * 0.5);
    const head = pivot(neck, 0, cfg.headR * 0.6, cfg.headR * 0.4);
    parts.head = head;
    parts.neck = neck;
    const headMat = id === 'sheep' ? dark : fur;
    mesh(new THREE.SphereGeometry(cfg.headR, 24, 18), headMat, 0, 0, 0, head).scale.set(1, 0.95, id === 'cat' || id === 'kitten' ? 0.92 : 1.05);
    if (id === 'sheep') {
      const tuft = std('#ffffff', { map: tex.wool(), roughness: 1 });
      for (const [x, z] of [[0, 0], [0.07, -0.04], [-0.07, -0.04]]) mesh(new THREE.IcosahedronGeometry(0.09, 1), tuft, x, cfg.headR * 0.9, z, head);
    }
    // snout
    if (cfg.snout > 0.08) {
      const sn = mesh(new THREE.CapsuleGeometry(cfg.headR * 0.55, cfg.snout, 6, 14), id === 'sheep' ? dark : fur, 0, -cfg.headR * 0.25, cfg.headR * 0.75, head);
      sn.rotation.x = Math.PI / 2 - 0.25;
      mesh(new THREE.SphereGeometry(cfg.headR * 0.22, 12, 10), std('#2a1d1a', { roughness: 0.3 }), 0, -cfg.headR * 0.12, cfg.headR * 0.85 + cfg.snout, head).scale.set(1.3, 0.85, 0.8);
    } else {
      // cat muzzle
      mesh(new THREE.SphereGeometry(cfg.headR * 0.38, 14, 10), std(new THREE.Color(color).offsetHSL(0, -0.2, 0.25)), 0, -cfg.headR * 0.3, cfg.headR * 0.72, head).scale.set(1.3, 0.8, 0.8);
      mesh(new THREE.ConeGeometry(cfg.headR * 0.1, cfg.headR * 0.1, 3), pink, 0, -cfg.headR * 0.12, cfg.headR * 0.98, head).rotation.x = Math.PI;
      // whiskers
      const wm = new THREE.LineBasicMaterial({ color: '#ffffff' });
      for (const s of [1, -1]) for (const dy of [-0.02, 0.02]) {
        const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(s * cfg.headR * 0.25, -cfg.headR * 0.25 + dy, cfg.headR * 0.85), new THREE.Vector3(s * cfg.headR * 1.3, -cfg.headR * 0.2 + dy * 3, cfg.headR * 0.7)]);
        head.add(new THREE.Line(geo, wm));
      }
    }
    // tongue (used for licking / panting)
    const tongue = mesh(new THREE.CapsuleGeometry(cfg.headR * 0.16, cfg.headR * 0.5, 4, 8), pink, 0, -cfg.headR * 0.55, cfg.headR * 0.9 + cfg.snout * 0.7, head);
    tongue.rotation.x = Math.PI / 2 + 0.6;
    tongue.visible = id === 'dog' || id === 'puppy';
    parts.tongue = tongue;
    // eyes
    const er = cfg.headR * (id === 'kitten' || id === 'puppy' ? 0.32 : 0.25);
    for (const s of [1, -1]) {
      const e = eye(head, s * cfg.headR * 0.45, cfg.headR * 0.2, cfg.headR * 0.72, er, id === 'goat');
      e.rotation.y = s * 0.35;
      parts.eyes.push(e);
    }
    // ears
    for (const s of [1, -1]) {
      let ear;
      if (cfg.ear === 'point') {
        ear = pivot(head, s * cfg.headR * 0.55, cfg.headR * 0.7, -cfg.headR * 0.05);
        mesh(new THREE.ConeGeometry(cfg.headR * 0.35, cfg.headR * 0.65, 4), headMat, 0, cfg.headR * 0.25, 0, ear).rotation.y = Math.PI / 4;
        mesh(new THREE.ConeGeometry(cfg.headR * 0.2, cfg.headR * 0.4, 4), pink, 0, cfg.headR * 0.2, cfg.headR * 0.08, ear).rotation.y = Math.PI / 4;
        ear.rotation.z = -s * 0.25;
      } else if (cfg.ear === 'flop') {
        ear = pivot(head, s * cfg.headR * 0.8, cfg.headR * 0.45, -cfg.headR * 0.05);
        const m = mesh(new THREE.CapsuleGeometry(cfg.headR * 0.28, cfg.headR * 0.6, 4, 10), id === 'puppy' ? std('#6b4a2b') : dark, 0, -cfg.headR * 0.45, 0, ear);
        m.scale.set(0.45, 1, 1);
        ear.rotation.z = s * 0.25;
      } else {
        ear = pivot(head, s * cfg.headR * 0.85, cfg.headR * 0.35, -cfg.headR * 0.1);
        const m = mesh(new THREE.CapsuleGeometry(cfg.headR * 0.2, cfg.headR * 0.5, 4, 10), headMat, s * cfg.headR * 0.3, 0, 0, ear);
        m.rotation.z = Math.PI / 2;
        m.scale.set(1, 1, 0.5);
        ear.rotation.z = -s * 0.3;
      }
      ear.userData.side = s;
      parts.ears.push(ear);
    }
    // goat: horns and beard
    if (id === 'goat') {
      const hornMat = std('#b8a58a', { roughness: 0.5 });
      for (const s of [1, -1]) {
        const h = mesh(new THREE.TorusGeometry(0.13, 0.035, 8, 16, Math.PI * 1.1), hornMat, s * 0.08, cfg.headR * 0.75, -0.06, head);
        h.rotation.set(0, Math.PI / 2, -0.4);
      }
      const beard = mesh(new THREE.ConeGeometry(0.05, 0.16, 8), std('#cfc7b8'), 0, -cfg.headR * 0.8, cfg.headR * 0.85, head);
      beard.rotation.x = Math.PI;
    }
    // accessories
    if (id === 'dog') {
      const band = mesh(new THREE.TorusGeometry(cfg.headR * 0.75, 0.04, 8, 24), std('#d62828', { map: tex.checker('#d62828', '#ffffff') }), 0, cfg.bodyR * 0.55, cfg.bodyLen * 0.5 + 0.15, body);
      band.rotation.x = Math.PI / 2 - 0.5;
    }
    if (id === 'cat' || id === 'kitten') {
      const collar = mesh(new THREE.TorusGeometry(cfg.headR * 0.62, 0.025, 8, 24), std('#3a86ff'), 0, -cfg.headR * 0.65, -cfg.headR * 0.05, head);
      collar.rotation.x = Math.PI / 2;
      mesh(new THREE.SphereGeometry(0.04, 10, 8), std('#ffd23f', { metalness: 0.9, roughness: 0.25 }), 0, -cfg.headR * 0.85, cfg.headR * 0.5, head);
    }
    if (id === 'kitten') {
      const crown = mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.06, 5, 1, true), std('#ffd23f', { metalness: 0.9, roughness: 0.2, side: THREE.DoubleSide }), 0.06, cfg.headR * 0.98, 0, head);
      crown.rotation.z = -0.3;
    }
    if (id === 'puppy') {
      const bow = pivot(head, 0, cfg.headR * 0.92, 0.02);
      for (const s of [1, -1]) mesh(new THREE.ConeGeometry(0.06, 0.12, 4), std('#ff5fa2'), s * 0.06, 0, 0, bow).rotation.z = s * Math.PI / 2;
      mesh(new THREE.SphereGeometry(0.03, 8, 6), std('#ff5fa2'), 0, 0, 0, bow);
    }
    // tail
    const tailBase = pivot(body, 0, cfg.bodyR * 0.3, -cfg.bodyLen * 0.5 - cfg.bodyR * 0.8);
    parts.tailBase = tailBase;
    if (cfg.tail === 'long' || cfg.tail === 'wag') {
      const segs = cfg.tail === 'long' ? 8 : 5;
      const segLen = cfg.tail === 'long' ? 0.075 * (id === 'kitten' ? 0.8 : 1) : 0.07;
      let parent = tailBase;
      for (let i = 0; i < segs; i++) {
        const seg = pivot(parent, 0, 0, i === 0 ? 0 : -segLen);
        const r = (cfg.tail === 'long' ? 0.04 : 0.045) * (1 - i / (segs * 1.6));
        mesh(new THREE.SphereGeometry(r * 1.25, 8, 6), fur, 0, 0, -segLen / 2, seg).scale.set(1, 1, 1.6);
        parts.tail.push(seg);
        parent = seg;
      }
      tailBase.rotation.x = cfg.tail === 'long' ? -0.9 : -0.6;
    } else {
      mesh(new THREE.SphereGeometry(id === 'sheep' ? 0.12 : 0.07, 10, 8), id === 'sheep' ? std('#ffffff', { map: tex.wool() }) : fur, 0, 0.03, -0.02, tailBase).scale.set(1, id === 'goat' ? 1.6 : 1, 1);
      tailBase.rotation.x = -0.8;
      parts.tail.push(tailBase);
    }
  }

  if (rainbow) parts.rainbow = root;
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  root.scale.setScalar(P.size);
  const state = { t: Math.random() * 10, gait: 0, blink: 2, wag: 0, earFlop: 0, lean: 0, attack: 0, trick: 0, trickKind: 0 };
  return {
    id, def: P, root, parts, state,
    headWorld(target) { (parts.head || body).getWorldPosition(target); return target; },
    animate(dt, s) { animatePet(this, dt, s); },
  };
}

function buildFrog(parts, skin, pink, color) {
  const { body } = parts;
  body.position.y = 0.32;
  const belly = std(new THREE.Color(color).offsetHSL(0.05, -0.2, 0.3));
  const torso = mesh(new THREE.SphereGeometry(0.36, 24, 18), skin, 0, 0, 0, body);
  torso.scale.set(1.1, 0.72, 1.05);
  mesh(new THREE.SphereGeometry(0.3, 18, 12), belly, 0, -0.08, 0.08, body).scale.set(1, 0.6, 1);
  const head = pivot(body, 0, 0.12, 0.2);
  parts.head = head;
  parts.neck = head;
  mesh(new THREE.SphereGeometry(0.3, 24, 16), skin, 0, 0, 0.05, head).scale.set(1.15, 0.65, 0.9);
  // mouth line
  const mouth = mesh(new THREE.TorusGeometry(0.27, 0.012, 6, 24, Math.PI), std('#2c4a1f'), 0, -0.05, 0.08, head);
  mouth.rotation.set(Math.PI / 2 + 0.25, 0, Math.PI);
  for (const s of [1, -1]) {
    const bump = mesh(new THREE.SphereGeometry(0.11, 14, 10), skin, s * 0.17, 0.15, 0.05, head);
    bump.scale.set(1, 1, 1);
    const e = eye(head, s * 0.17, 0.2, 0.1, 0.085);
    e.rotation.y = s * 0.3;
    parts.eyes.push(e);
  }
  // top hat, monocle-free
  const hat = pivot(head, 0, 0.21, -0.02);
  const hatMat = std('#1b1b22', { roughness: 0.45 });
  mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.02, 24), hatMat, 0, 0, 0, hat);
  mesh(new THREE.CylinderGeometry(0.11, 0.115, 0.2, 24), hatMat, 0, 0.1, 0, hat);
  mesh(new THREE.CylinderGeometry(0.117, 0.117, 0.04, 24), std('#c1121f'), 0, 0.03, 0, hat);
  hat.rotation.z = 0.15;
  const tongue = mesh(new THREE.CylinderGeometry(0.03, 0.04, 1, 8), pink, 0, -0.05, 0.3, head);
  tongue.rotation.x = Math.PI / 2;
  tongue.geometry.translate(0, 0.5, 0);
  tongue.visible = false;
  parts.tongue = tongue;
  // legs: front short, back long and folded
  for (const s of [1, -1]) {
    const fl = pivot(body, s * 0.22, -0.1, 0.22);
    mesh(new THREE.CapsuleGeometry(0.045, 0.18, 4, 8), skin, 0, -0.1, 0, fl);
    mesh(new THREE.SphereGeometry(0.07, 10, 6), belly, 0, -0.2, 0.04, fl).scale.set(1.3, 0.4, 1.3);
    parts.legs.push({ g: fl, phase: s > 0 ? 0 : Math.PI, front: true });
    const bl = pivot(body, s * 0.3, -0.05, -0.18);
    const thigh = mesh(new THREE.CapsuleGeometry(0.09, 0.2, 4, 10), skin, 0, 0, 0.05, bl);
    thigh.rotation.x = 1.2;
    const shin = pivot(bl, 0, -0.08, 0.15);
    mesh(new THREE.CapsuleGeometry(0.055, 0.22, 4, 8), skin, 0, -0.08, -0.1, shin).rotation.x = -1;
    mesh(new THREE.SphereGeometry(0.1, 10, 6), belly, 0, -0.2, -0.05, shin).scale.set(1.4, 0.35, 1.8);
    parts.legs.push({ g: bl, phase: 0, front: false, frogBack: true, shin });
  }
  parts.tailBase = null;
}

const _c = new THREE.Color();

// s: { speed, grounded, vy, sprint, attacking, trick, lick, ragdoll, rolling, dt }
function animatePet(pet, dt, s) {
  const st = pet.state;
  const p = pet.parts;
  st.t += dt;
  const speed = s.speed || 0;
  const moving = speed > 0.4;
  const frog = pet.id === 'frog';
  st.gait += dt * (frog ? speed * 1.6 : 2.4 + speed * 1.55);
  const g = st.gait;
  const amp = Math.min(1, speed / 6) * (s.sprint ? 0.95 : 0.65);

  // body bob and lean
  const baseY = frog ? 0.32 : p.body.userData.baseY ?? (p.body.userData.baseY = p.body.position.y);
  if (frog) {
    const hop = moving && s.grounded ? Math.abs(Math.sin(g)) * 0.45 : 0;
    p.body.position.y = 0.32 + hop;
    p.body.rotation.x = moving ? -Math.cos(g) * 0.25 : 0;
  } else {
    p.body.position.y = baseY + (moving ? Math.abs(Math.sin(g)) * 0.05 * amp * 2 : Math.sin(st.t * 2) * 0.008);
    p.body.rotation.x = lerp(p.body.rotation.x, s.grounded ? (s.sprint ? 0.05 : 0) : -(s.vy || 0) * 0.025, 0.15);
  }
  p.body.rotation.z = lerp(p.body.rotation.z, s.turn ? -s.turn * 0.08 : 0, 0.1);

  // legs
  for (const L of p.legs) {
    if (frog) {
      if (L.frogBack) {
        const ext = !s.grounded ? 0.9 : moving ? Math.max(0, Math.sin(g + Math.PI / 2)) * 0.9 : 0;
        L.g.rotation.x = -ext * 0.6;
        L.shin.rotation.x = -ext;
      } else L.g.rotation.x = moving ? Math.sin(g) * 0.5 : 0;
      continue;
    }
    if (!s.grounded) {
      L.g.rotation.x = lerp(L.g.rotation.x, L.front ? -0.7 : 0.7, 0.2);
    } else if (moving) {
      const gallop = s.sprint ? (L.front ? 0 : 0.6) : L.phase;
      L.g.rotation.x = Math.sin(g + gallop) * amp;
    } else L.g.rotation.x = lerp(L.g.rotation.x, 0, 0.2);
  }

  // head: bob, attack lunge, look around when idle
  if (p.head) {
    st.attack = Math.max(0, st.attack - dt * 3.5);
    const lunge = Math.sin(Math.min(1, st.attack) * Math.PI);
    p.neck.rotation.x = moving ? Math.sin(g * 2) * 0.05 : Math.sin(st.t * 0.7) * 0.05;
    p.neck.rotation.x += lunge * (pet.id === 'goat' ? 0.9 : 0.5);
    p.head.rotation.y = moving ? 0 : Math.sin(st.t * 0.45) * 0.35;
    p.head.rotation.z = st.trick > 0 ? Math.sin(st.t * 6) * 0.3 : 0;
  }
  // blink
  st.blink -= dt;
  const closing = st.blink < 0.12;
  if (st.blink < 0) st.blink = 1.5 + Math.random() * 3.5;
  for (const e of p.eyes) e.scale.y = closing ? 0.12 : 1;
  // ears
  for (const e of p.ears) e.rotation.x = Math.sin(st.t * 3 + e.userData.side) * 0.08 + (moving ? Math.sin(g * 2) * 0.15 : 0);
  // tail
  const wagSpeed = pet.id === 'dog' || pet.id === 'puppy' ? (moving ? 14 : 9) : 3;
  p.tail.forEach((seg, i) => {
    if (p.tail.length > 1) {
      seg.rotation.y = Math.sin(st.t * wagSpeed - i * 0.6) * (pet.id === 'cat' || pet.id === 'kitten' ? 0.18 : 0.3);
      if (pet.id === 'cat' || pet.id === 'kitten') seg.rotation.x = i === 0 ? 0 : -0.12;
    } else seg.rotation.y = Math.sin(st.t * 10) * 0.2;
  });
  // tongue for licking / panting
  if (p.tongue) {
    if (frog) {
      p.tongue.visible = s.lick > 0;
      p.tongue.scale.set(1, Math.max(0.01, s.lickLen || 0), 1);
    } else {
      const panting = (pet.id === 'dog' || pet.id === 'puppy') || s.sprint;
      p.tongue.visible = panting || s.lick > 0;
      p.tongue.scale.set(1, 1 + (s.lick > 0 ? 1.4 : Math.sin(st.t * 12) * 0.15), 1);
    }
  }
  // sheep in wool-ball mode: tuck everything into a ball
  if (pet.id === 'sheep' && p.extras.wool) {
    const r = s.rolling ? 1 : 0;
    for (const L of p.legs) L.g.visible = !r;
    if (p.neck) p.neck.visible = !r;
    p.extras.wool.scale.setScalar(1 + r * 0.25);
  }
  // tricks: a spin, a hind-leg stand or a roll over
  if (st.trick > 0) {
    st.trick -= dt;
    const k = 1 - Math.max(0, st.trick) / 1.2;
    if (st.trickKind === 0) p.body.rotation.y = k * TAU;
    else if (st.trickKind === 1) { p.body.rotation.x = -Math.sin(k * Math.PI) * 0.9; }
    else p.body.rotation.z = k * TAU;
    if (st.trick <= 0) p.body.rotation.y = p.body.rotation.z = 0;
  }
  if (p.rainbow) {
    _c.setHSL((st.t * 0.25) % 1, 0.8, 0.6);
    p.rainbow.traverse((o) => { if (o.isMesh && o.material.map && o.material.color) o.material.color.copy(_c); });
  }
}

// a little snout drawn in front of the FPV camera
export function buildSnout(id, tintName = 'natural') {
  const P = PETS[id];
  const g = new THREE.Group();
  const col = TINTS[tintName] && TINTS[tintName] !== 'rainbow' ? TINTS[tintName] : P.color;
  const m = std(id === 'sheep' ? '#2b2724' : col, { map: id === 'sheep' ? null : tex.fur(col, P.pattern, 1) });
  if (id === 'frog') {
    for (const s of [1, -1]) mesh(new THREE.SphereGeometry(0.06, 12, 8), m, s * 0.13, 0.05, -0.25, g);
    mesh(new THREE.SphereGeometry(0.17, 16, 10), m, 0, -0.17, -0.3, g).scale.set(1.4, 0.4, 1);
  } else if (id === 'cat' || id === 'kitten') {
    mesh(new THREE.SphereGeometry(0.08, 12, 8), m, 0, -0.16, -0.25, g).scale.set(1.3, 0.8, 1);
    mesh(new THREE.ConeGeometry(0.02, 0.02, 3), std('#f2a0a8'), 0, -0.12, -0.18, g).rotation.x = Math.PI / 2;
  } else {
    const sn = mesh(new THREE.CapsuleGeometry(0.07, 0.12, 6, 12), m, 0, -0.17, -0.27, g);
    sn.rotation.x = Math.PI / 2 - 0.2;
    mesh(new THREE.SphereGeometry(0.035, 10, 8), std('#2a1d1a', { roughness: 0.3 }), 0, -0.14, -0.38, g).scale.set(1.3, 0.8, 0.8);
    if (id === 'goat') for (const s of [1, -1]) {
      const h = mesh(new THREE.TorusGeometry(0.1, 0.025, 8, 12, Math.PI), std('#b8a58a'), s * 0.22, 0.12, -0.2, g);
      h.rotation.set(0, Math.PI / 2, 0.4 * s);
    }
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.renderOrder = 10; } });
  return g;
}
