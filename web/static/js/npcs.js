// People (and friendly animals) of the world: procedurally dressed humans
// with walk, run, wave, rage, "aww" and ragdoll animations, plus the simple
// brains that make them wander, chase, flee and get flattened.

import * as THREE from '../vendor/three.module.min.js';
import { makeBody } from './physics.js';
import { buildPet } from './pets.js';
import { tex } from './textures.js';
import { TAU, lerp, dampAngle, clamp } from './util.js';

function std(color, o = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o }); }
function mesh(geo, mat, x, y, z, parent) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}
function pivot(parent, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }

const SKIN = ['#f1c7a5', '#e0ac85', '#c68863', '#8d5a3b', '#5c3a24', '#ffdbc0'];
const HAIR = ['#2b1d14', '#6b3e1f', '#d9b35b', '#b23a1b', '#e8e2d5', '#1a1a1a', '#7a5c3a'];

export const NPC_TYPES = {
  kid: { name: 'Kid', scale: 0.62, shirt: ['#ff6b6b', '#4ecdc4', '#ffd166', '#a06cd5'], pants: '#3a5a98', speed: 3.4, prop: 'lollipop', hat: 'cap' },
  neighbour: { name: 'Angry Neighbour', scale: 1, shirt: ['#8ecae6'], pants: '#6d597a', speed: 5.4, prop: 'broom', hat: 'curlers', robe: '#d9a7c7' },
  officer: { name: 'Animal Control', scale: 1.02, shirt: ['#6b7d3a'], pants: '#3d4527', speed: 5.6, prop: 'net', hat: 'cap', capColor: '#3d4527' },
  granny: { name: 'Granny', scale: 0.86, shirt: ['#c77dff', '#90be6d'], pants: '#6c757d', speed: 2.2, prop: 'cane', hat: 'bun', hair: '#e8e2d5' },
  mailman: { name: 'Mail Carrier', scale: 1, shirt: ['#5e8bc0'], pants: '#2f3e5c', speed: 3.6, prop: 'bag', hat: 'cap', capColor: '#2f3e5c' },
  farmer: { name: 'Farmer', scale: 1.04, shirt: ['#d62828', '#e76f51'], pants: '#3a6ea5', speed: 3.4, prop: 'pitchfork', hat: 'straw', overalls: true },
  chef: { name: 'Chef', scale: 1, shirt: ['#ffffff'], pants: '#333333', speed: 3.2, prop: 'pan', hat: 'chef' },
  clown: { name: 'Clown', scale: 1, shirt: ['#ffbe0b', '#fb5607'], pants: '#3a86ff', speed: 3.8, prop: 'balloon', hat: 'clown', nose: true },
  professor: { name: 'Professor Quizzleworth', scale: 0.95, shirt: ['#7f5539'], pants: '#3d2b1f', speed: 2.4, prop: 'book', hat: 'mortar', glasses: true },
  tourist: { name: 'Tourist', scale: 1, shirt: ['#06d6a0', '#ef476f', '#ffd166'], pants: '#e9c46a', speed: 3, prop: 'camera', hat: 'sun' },
  astronaut: { name: 'Astronaut', scale: 1.05, shirt: ['#f1f1f1'], pants: '#e5e5e5', speed: 3, prop: null, hat: 'helmet' },
  jogger: { name: 'Jogger', scale: 1, shirt: ['#00b4d8', '#ff006e'], pants: '#222', speed: 6.2, prop: null, hat: 'band' },
};

export function buildHuman(type, r) {
  const T = NPC_TYPES[type];
  const root = new THREE.Group();
  const skin = std(r.pick(SKIN), { roughness: 0.6 });
  const shirt = std(r.pick(T.shirt));
  const pants = std(T.pants);
  const hair = std(T.hair || r.pick(HAIR));
  const shoe = std('#2b2b2b');
  const hips = pivot(root, 0, 0.9, 0);
  const torso = pivot(hips, 0, 0, 0);
  // torso + belly (some people have more belly than others)
  const belly = r.range(0.95, 1.25);
  const t1 = mesh(new THREE.CapsuleGeometry(0.22, 0.38, 6, 16), T.robe ? std(T.robe) : shirt, 0, 0.32, 0, torso);
  t1.scale.set(belly, 1, belly * 0.8);
  if (T.overalls) {
    const ov = mesh(new THREE.CapsuleGeometry(0.225, 0.22, 6, 16), pants, 0, 0.2, 0.005, torso);
    ov.scale.set(belly, 1, belly * 0.82);
  }
  // neck + head
  const head = pivot(torso, 0, 0.78, 0);
  mesh(new THREE.SphereGeometry(0.2, 22, 16), skin, 0, 0.05, 0, head).scale.set(0.95, 1.08, 1);
  mesh(new THREE.SphereGeometry(0.045, 10, 8), skin, 0, 0.02, 0.2, head);
  for (const s of [1, -1]) {
    mesh(new THREE.SphereGeometry(0.035, 10, 8), std('#ffffff', { roughness: 0.2 }), s * 0.075, 0.09, 0.17, head);
    mesh(new THREE.SphereGeometry(0.02, 8, 6), std('#111111', { roughness: 0.1 }), s * 0.075, 0.09, 0.2, head);
    const brow = mesh(new THREE.BoxGeometry(0.07, 0.015, 0.02), hair, s * 0.075, 0.15, 0.185, head);
    brow.userData.side = s;
    head.userData['brow' + s] = brow;
  }
  const mouth = mesh(new THREE.TorusGeometry(0.04, 0.01, 6, 12, Math.PI), std('#7a2e2e'), 0, -0.04, 0.18, head);
  mouth.rotation.z = Math.PI;
  head.userData.mouth = mouth;
  if (T.nose) mesh(new THREE.SphereGeometry(0.05, 12, 10), std('#e63946', { roughness: 0.3 }), 0, 0.03, 0.22, head);
  if (T.glasses) {
    for (const s of [1, -1]) {
      const gl = mesh(new THREE.TorusGeometry(0.045, 0.008, 6, 16), std('#222'), s * 0.075, 0.09, 0.2, head);
      gl.rotation.y = 0;
    }
  }
  // hair / hats
  const hairCap = mesh(new THREE.SphereGeometry(0.205, 20, 12, 0, TAU, 0, Math.PI * 0.55), hair, 0, 0.07, -0.01, head);
  hairCap.rotation.x = -0.25;
  switch (T.hat) {
    case 'cap': {
      const cc = std(T.capColor || r.pick(['#e63946', '#1d3557', '#2a9d8f']));
      mesh(new THREE.SphereGeometry(0.215, 18, 10, 0, TAU, 0, Math.PI / 2), cc, 0, 0.1, 0, head);
      mesh(new THREE.BoxGeometry(0.22, 0.02, 0.16), cc, 0, 0.11, 0.2, head);
      break;
    }
    case 'curlers':
      for (let i = 0; i < 5; i++) { const c = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 10), std(['#ff8fab', '#a2d2ff', '#ffc8dd'][i % 3]), -0.12 + i * 0.06, 0.25, -0.03, head); c.rotation.z = Math.PI / 2; }
      break;
    case 'bun': mesh(new THREE.SphereGeometry(0.09, 12, 10), hair, 0, 0.25, -0.1, head); break;
    case 'straw': {
      const st = std('#e9c46a', { roughness: 1 });
      mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.02, 24), st, 0, 0.17, 0, head);
      mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.14, 20), st, 0, 0.24, 0, head);
      break;
    }
    case 'chef': {
      const w = std('#ffffff');
      mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.16, 18), w, 0, 0.26, 0, head);
      mesh(new THREE.SphereGeometry(0.2, 16, 10), w, 0, 0.38, 0, head).scale.set(1, 0.6, 1);
      break;
    }
    case 'clown': {
      mesh(new THREE.ConeGeometry(0.13, 0.32, 16), std('#ff006e', { map: tex.stripes('#ff006e', '#ffbe0b') }), 0, 0.36, 0, head);
      for (const s of [1, -1]) mesh(new THREE.SphereGeometry(0.12, 10, 8), std('#ff7b00'), s * 0.17, 0.1, -0.03, head);
      break;
    }
    case 'mortar': {
      const b = std('#1b1b1b');
      mesh(new THREE.BoxGeometry(0.4, 0.03, 0.4), b, 0, 0.27, 0, head).rotation.y = Math.PI / 4;
      mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.1, 16), b, 0, 0.22, 0, head);
      mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.2, 6), std('#ffd23f'), 0.17, 0.2, 0, head);
      break;
    }
    case 'sun': mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.015, 20), std('#ffffff'), 0, 0.2, 0, head); mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.08, 16), std('#ffffff'), 0, 0.24, 0, head); break;
    case 'helmet': mesh(new THREE.SphereGeometry(0.29, 22, 16), std('#bde0fe', { transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.3 }), 0, 0.05, 0, head); break;
    case 'band': mesh(new THREE.TorusGeometry(0.2, 0.025, 6, 20), std('#ff006e'), 0, 0.14, 0, head).rotation.x = Math.PI / 2; break;
  }
  // arms
  const arms = [];
  for (const s of [1, -1]) {
    const sh = pivot(torso, s * 0.3, 0.58, 0);
    mesh(new THREE.CapsuleGeometry(0.065, 0.3, 4, 10), T.robe ? std(T.robe) : shirt, 0, -0.18, 0, sh);
    const fore = pivot(sh, 0, -0.36, 0);
    mesh(new THREE.CapsuleGeometry(0.055, 0.22, 4, 10), skin, 0, -0.12, 0, fore);
    mesh(new THREE.SphereGeometry(0.06, 10, 8), skin, 0, -0.27, 0, fore);
    sh.rotation.z = s * 0.12;
    arms.push({ sh, fore, s });
  }
  // legs
  const legs = [];
  for (const s of [1, -1]) {
    const hip = pivot(hips, s * 0.11, 0.02, 0);
    mesh(new THREE.CapsuleGeometry(0.085, 0.32, 4, 10), pants, 0, -0.2, 0, hip);
    const knee = pivot(hip, 0, -0.42, 0);
    mesh(new THREE.CapsuleGeometry(0.07, 0.3, 4, 10), T.robe ? skin : pants, 0, -0.18, 0, knee);
    mesh(new THREE.BoxGeometry(0.12, 0.08, 0.24), shoe, 0, -0.42, 0.05, knee);
    legs.push({ hip, knee, s });
  }
  // held prop in the right hand
  const hand = pivot(arms[0].fore, 0, -0.28, 0.02);
  let propMesh = null;
  switch (T.prop) {
    case 'lollipop': {
      propMesh = pivot(hand, 0, 0, 0);
      mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.35, 6), std('#ffffff'), 0, 0.15, 0, propMesh);
      mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 20), std('#ff4d9d', { map: tex.stripes('#ff4d9d', '#fff1f7'), emissive: '#ff4d9d', emissiveIntensity: 0.15 }), 0, 0.36, 0, propMesh).rotation.x = Math.PI / 2;
      break;
    }
    case 'broom': {
      propMesh = pivot(hand, 0, 0, 0);
      mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.3, 8), std('#8d6e4c'), 0, 0.1, 0, propMesh);
      mesh(new THREE.ConeGeometry(0.14, 0.32, 10), std('#e9c46a', { roughness: 1 }), 0, -0.65, 0, propMesh).rotation.x = Math.PI;
      propMesh.rotation.x = 0.4;
      break;
    }
    case 'net': {
      propMesh = pivot(hand, 0, 0, 0);
      mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.4, 8), std('#888'), 0, 0.7, 0, propMesh);
      const ring = mesh(new THREE.TorusGeometry(0.25, 0.02, 6, 20), std('#444'), 0, 1.6, 0, propMesh);
      ring.rotation.x = Math.PI / 2;
      mesh(new THREE.ConeGeometry(0.24, 0.4, 12, 1, true), std('#ffffff', { wireframe: true }), 0, 1.4, 0, propMesh).rotation.x = Math.PI;
      propMesh.rotation.x = 0.6;
      break;
    }
    case 'cane': propMesh = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.8, 8), std('#5c3d2e'), 0, -0.3, 0, hand); break;
    case 'bag': propMesh = mesh(new THREE.BoxGeometry(0.3, 0.25, 0.12), std('#a47148'), 0.1, 0.25, 0, torso); break;
    case 'pitchfork': {
      propMesh = pivot(hand, 0, 0, 0);
      mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.4, 8), std('#8d6e4c'), 0, 0.4, 0, propMesh);
      for (const x of [-0.08, 0, 0.08]) mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.25, 6), std('#999', { metalness: 0.8 }), x, 1.2, 0, propMesh);
      break;
    }
    case 'pan': propMesh = pivot(hand, 0, 0, 0); mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.05, 18), std('#333', { metalness: 0.7, roughness: 0.4 }), 0, 0.3, 0, propMesh); mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 6), std('#222'), 0, 0.1, 0, propMesh); break;
    case 'balloon': {
      propMesh = pivot(hand, 0, 0, 0);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0)]), new THREE.LineBasicMaterial({ color: '#fff' }));
      propMesh.add(line);
      mesh(new THREE.SphereGeometry(0.2, 16, 12), std(r.pick(['#ff006e', '#3a86ff', '#ffbe0b']), { roughness: 0.2 }), 0, 1.15, 0, propMesh).scale.set(1, 1.2, 1);
      break;
    }
    case 'book': propMesh = mesh(new THREE.BoxGeometry(0.2, 0.26, 0.05), std('#9d0208'), 0, 0, 0.05, hand); break;
    case 'camera': propMesh = mesh(new THREE.BoxGeometry(0.16, 0.1, 0.08), std('#222'), 0, -0.02, 0.06, hand); break;
  }
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  root.scale.setScalar(T.scale);
  return { root, hips, torso, head, arms, legs, propMesh, type, def: T };
}

// ------------------------------------------------------------------- NPC --

export class NPC {
  constructor(game, type, pos, opts = {}) {
    this.game = game;
    this.type = type;
    this.isAnimal = !!opts.animal;
    if (this.isAnimal) {
      this.model = buildPet(opts.animal, opts.tint || 'natural');
      this.root = this.model.root;
      this.def = { name: opts.name || 'Friend', speed: 5, scale: 1 };
    } else {
      this.model = buildHuman(type, game.rng);
      this.root = this.model.root;
      this.def = NPC_TYPES[type];
    }
    this.name = opts.name || this.def.name;
    this.root.position.copy(pos);
    game.scene.add(this.root);
    const radius = this.isAnimal ? 0.45 : 0.42 * this.def.scale;
    this.body = makeBody({ pos: pos.clone().setY(radius), radius, mass: this.isAnimal ? 2 : 5, restitution: 0.4, friction: 3, kind: 'npc', dynamic: false, data: { npc: this } });
    this.body.offsetY = -radius;
    game.physics.add(this.body);
    this.home = pos.clone();
    this.heading = game.rng() * TAU;
    this.state = opts.state || 'wander';
    this.role = opts.role || null;
    this.target = null;
    this.timer = game.rng.range(0, 3);
    this.speedMul = 1;
    this.walk = 0;
    this.knocked = 0;
    this.stun = 0;
    this.anger = 0;
    this.awww = 0;
    this.wave = 0;
    this.talkCooldown = 0;
    this.bubbleCooldown = game.rng.range(2, 8);
    this.lines = opts.lines || null;
    this.carrying = null;
    this.follow = false;
    this.marker = null;
    this.vel = new THREE.Vector3();
    this.radius = radius;
    this.hp = 1;
    this.removed = false;
  }

  get pos() { return this.body.pos; }

  knock(impulse, spin = 6) {
    if (this.isAnimal && this.follow) return;
    this.knocked = 2.2;
    this.body.dynamic = true;
    this.body.wake();
    this.body.vel.copy(impulse);
    this.body.spin.set(this.game.rng.range(-spin, spin), this.game.rng.range(-spin, spin), this.game.rng.range(-spin, spin));
    this.anger = Math.min(3, this.anger + 1);
  }

  update(dt) {
    const g = this.game;
    const m = this.model;
    this.timer -= dt;
    this.talkCooldown -= dt;
    this.bubbleCooldown -= dt;
    let speed = 0;
    const tmp = new THREE.Vector3();

    if (this.knocked > 0) {
      // ragdolling around under physics control
      this.knocked -= dt;
      this.root.position.set(this.body.pos.x, this.body.pos.y - this.radius, this.body.pos.z);
      this.root.quaternion.copy(this.body.mesh ? this.body.mesh.quaternion : this.root.quaternion);
      const sl = this.body.spin.length();
      if (sl > 0.01) {
        const q = new THREE.Quaternion().setFromAxisAngle(tmp.copy(this.body.spin).divideScalar(sl), sl * dt);
        this.root.quaternion.premultiply(q);
      }
      if (this.body.onGround) this.body.spin.multiplyScalar(Math.exp(-4 * dt));
      if (!m.hips) { /* animal */ } else for (const a of m.arms) a.sh.rotation.x = Math.sin(g.time * 20 + a.s) * 1.2;
      if (this.knocked <= 0) {
        this.body.dynamic = false;
        this.body.vel.set(0, 0, 0);
        this.body.spin.set(0, 0, 0);
        this.body.pos.y = this.radius;
        this.root.rotation.set(0, this.heading, 0);
        if (this.role === 'boss-minion' || this.state === 'chase') this.stun = 0.6;
        else if (!this.isAnimal) this.say(g.rng.pick(GETUP_LINES), 2.2);
      }
      return;
    }

    if (this.stun > 0) { this.stun -= dt; }
    else if (this.awww > 0) { this.awww -= dt; }
    else this.think(dt);

    // movement
    if (this.target && this.stun <= 0 && this.awww <= 0) {
      tmp.subVectors(this.target, this.body.pos); tmp.y = 0;
      const d = tmp.length();
      const arrive = this.arriveDist ?? 0.6;
      if (d > arrive) {
        const want = Math.atan2(tmp.x, tmp.z);
        this.heading = dampAngle(this.heading, want, 8, dt);
        speed = this.def.speed * this.speedMul * (this.state === 'chase' || this.state === 'flee' ? g.diff.enemySpeed : 1);
        if (this.follow) speed = clamp(d * 2, 0, 9);
        this.vel.set(Math.sin(this.heading) * speed, 0, Math.cos(this.heading) * speed);
        this.body.pos.addScaledVector(this.vel, dt);
      } else { this.target = this.state === 'wander' ? null : this.target; speed = 0; }
    }
    const res = g.physics.collideSphere(this.body.pos, this.vel, this.radius, 0, 0, 0);
    if (res.wall && this.state === 'wander') this.target = null;
    this.body.pos.y = this.radius;
    this.root.position.set(this.body.pos.x, 0, this.body.pos.z);
    this.root.rotation.set(0, this.heading, 0);
    this.root.quaternion.setFromEuler(this.root.rotation);

    // animation
    if (this.isAnimal) { this.model.animate(dt, { speed, grounded: true }); return; }
    this.walk += dt * (2 + speed * 1.8);
    const a = Math.min(1, speed / 3.5);
    const w = this.walk;
    for (const L of m.legs) { L.hip.rotation.x = Math.sin(w + (L.s > 0 ? 0 : Math.PI)) * 0.7 * a; L.knee.rotation.x = Math.max(0, -Math.sin(w + (L.s > 0 ? 0 : Math.PI))) * 0.9 * a; }
    m.hips.position.y = 0.9 + Math.abs(Math.sin(w)) * 0.05 * a;
    m.torso.rotation.x = speed > 5 ? 0.25 : 0;
    const angry = this.state === 'chase' && this.type === 'neighbour';
    for (const A of m.arms) {
      if (this.awww > 0) { A.sh.rotation.set(-2.3, 0, A.s * -0.5); A.fore.rotation.x = -1.6; }
      else if (this.wave > 0) { if (A.s > 0) { A.sh.rotation.set(0, 0, 2.6 + Math.sin(g.time * 12) * 0.4); A.fore.rotation.x = 0; } }
      else if (angry && A.s < 0) { A.sh.rotation.set(-2.6 + Math.sin(g.time * 14) * 0.5, 0, 0); A.fore.rotation.x = -0.5; }
      else { A.sh.rotation.x = -Math.sin(w + (A.s > 0 ? Math.PI : 0)) * 0.6 * a; A.sh.rotation.z = A.s * 0.12; A.fore.rotation.x = -0.3 - a * 0.5; }
    }
    if (this.wave > 0) this.wave -= dt;
    const browTilt = this.anger > 0 || angry ? 0.5 : 0;
    const b1 = m.head.userData.brow1, b2 = m.head.userData['brow-1'];
    if (b1) { b1.rotation.z = -browTilt; b2.rotation.z = browTilt; }
    m.head.userData.mouth.rotation.z = angry || this.anger > 1 ? 0 : Math.PI;
    m.head.rotation.y = this.awww > 0 ? Math.sin(g.time * 3) * 0.3 : 0;
  }

  think(dt) {
    const g = this.game;
    const p = g.player.body.pos;
    const d = this.body.pos.distanceTo(p);
    switch (this.state) {
      case 'wander':
        if (!this.target && this.timer < 0) {
          const r = g.rng;
          this.target = this.home.clone().add(new THREE.Vector3(r.range(-8, 8), 0, r.range(-8, 8)));
          this.timer = r.range(2, 6);
          this.speedMul = 0.6;
        }
        if (this.bubbleCooldown < 0 && d < 14) {
          this.bubbleCooldown = g.rng.range(8, 16);
          const lines = this.lines || IDLE_LINES[this.type] || IDLE_LINES.default;
          this.say(g.rng.pick(lines), 2.8);
        }
        if (this.anger > 1.5 && d < 10 && this.type !== 'granny' && this.type !== 'kid' && this.role !== 'boss-minion') {
          // bonk someone twice and they come after you
          this.state = 'chase';
          this.catcher = true;
          this.say(this.type === 'neighbour' ? 'THAT\'S IT! YOU\'RE GOING DOWN!' : 'Right. That\'s it!', 2.5);
        }
        break;
      case 'idle':
        this.target = null;
        if (d < 8) this.heading = dampAngle(this.heading, Math.atan2(p.x - this.body.pos.x, p.z - this.body.pos.z), 4, dt);
        if (this.bubbleCooldown < 0 && d < 10 && this.lines) { this.bubbleCooldown = g.rng.range(6, 12); this.say(g.rng.pick(this.lines), 3); }
        break;
      case 'chase': {
        const detect = 26 * g.pet.def.sneak;
        if (d < detect || this.alwaysChase) {
          this.target = p.clone();
          this.speedMul = 1;
          if (this.bubbleCooldown < 0) { this.bubbleCooldown = g.rng.range(3, 6); this.say(g.rng.pick(CHASE_LINES[this.type] || CHASE_LINES.default), 2); }
        } else if (!this.target || this.timer < 0) {
          this.target = this.home.clone().add(new THREE.Vector3(g.rng.range(-10, 10), 0, g.rng.range(-10, 10)));
          this.timer = 3;
          this.speedMul = 0.5;
        }
        if (this.anger > 0) this.anger = Math.max(0, this.anger - dt * 0.1);
        if (!this.alwaysChase && this.anger < 0.5 && this.catcher && this.role !== 'boss-minion') { this.state = 'wander'; this.catcher = false; this.say('Hmph. Not worth it.', 2); }
        break;
      }
      case 'flee':
        if (d < 9) {
          const away = new THREE.Vector3().subVectors(this.body.pos, p).setY(0).normalize().multiplyScalar(6);
          this.target = this.body.pos.clone().add(away);
          this.speedMul = 1.1;
        }
        break;
      case 'follow':
        this.follow = true;
        if (d > 2.2) { this.target = p.clone(); } else this.target = null;
        break;
    }
  }

  say(text, dur = 2.5) { this.game.fx.bubble(this, text, dur); }

  dispose() {
    this.removed = true;
    this.game.scene.remove(this.root);
    this.game.physics.remove(this.body);
    this.game.fx.dropBubble(this);
  }
}

const IDLE_LINES = {
  default: ['Lovely weather for it.', 'Did I leave the oven on?', 'Is that animal wearing a hat?', 'I should really call my mother.', '*whistles badly*', 'Ugh, Mondays.'],
  kid: ['I have CANDY and you can\'t have it!', 'Mom said no pets. Mom isn\'t here.', 'Do a trick! Do a trick!', 'I\'m gonna be a dinosaur when I grow up.', 'This lollipop is my best friend.'],
  neighbour: ['My begonias!', 'If I see ONE more animal on my lawn…', 'I am writing a strongly worded letter.', 'Kids these days. Animals these days.', 'GERALD! The lawn!'],
  officer: ['Nothing escapes Animal Control.', 'I have a net and I\'m not afraid to use it.', 'Report: suspicious floof spotted.', 'Twenty years on the job. Never lost a goat.'],
  granny: ['Back in my day animals paid rent.', 'Oh what a sweet little monster.', 'Who wants a butterscotch?', 'My hip says rain.'],
  mailman: ['Neither rain nor snow nor goats…', 'Why is it always the dogs?', 'Package for… "Occupant". Classic.'],
  farmer: ['Them crops ain\'t gonna water themselves.', 'Where\'d all my sheep go?', 'Tractor\'s been makin\' that noise again.'],
  chef: ['Mamma mia, the sauce!', 'Who stole my fish?!', 'Ze soufflé is RISING!'],
  clown: ['Honk honk.', 'Wanna see a balloon giraffe? It\'s a sausage.', 'My shoes are size 47.'],
  tourist: ['Is this the famous goat?', '*click* *click* *click*', 'Where is the gift shop?'],
  astronaut: ['One small step for… was that a frog?', 'Houston, we have a floof.', 'Countdown in T-minus snack.'],
  jogger: ['On your left!', 'Personal best! Probably!', 'Huff… huff… cardio…'],
  professor: ['Knowledge is the greatest treat.', 'Hmm, fascinating specimen.', 'Pop quiz time!'],
};
const CHASE_LINES = {
  default: ['HEY! Come back here!', 'Stop that animal!', 'Somebody grab it!'],
  neighbour: ['GET OFF MY LAWN!', 'I\'LL TURN YOU INTO A RUG!', 'THAT WAS A PRIZE-WINNING GNOME!', 'You owe me a fence!'],
  officer: ['Halt! In the name of Animal Control!', 'You\'re coming with me, fuzzball!', 'Suspect is fleeing on four legs!', 'Get the big net!'],
  farmer: ['Git back in the pen!', 'Dagnabbit!'],
  chef: ['MY FISH!', 'Zat is NOT on ze menu!'],
};
const GETUP_LINES = ['Ow. My dignity.', 'Did that just happen?', 'I need a lie-down.', 'Who raised you?!', 'I\'m calling my lawyer.', 'Not the face!', 'Ouchie.', 'I\'m OK!'];
