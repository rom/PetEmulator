// Bosses: every tenth level a big silly machine with a big silly human.
// The pattern is the same for all of them so it can be learned: they chase,
// wind up and charge; a charge into a wall (or a tired boss) leaves them
// dizzy, and a dizzy boss takes full damage. Explosive barrels and thrown
// props always hurt. Each boss adds its own projectiles and minions, and the
// Vacuum Overlord adds suction and three phases.

import * as THREE from '../vendor/three.module.min.js';
import { BOSSES } from './levels.js';
import { buildHuman } from './npcs.js';
import { audio } from './audio.js';
import { makeProp } from './world.js';
import { tex } from './textures.js';
import { TAU, dampAngle, angleDiff } from './util.js';
import { t } from './i18n.js';

function std(color, o = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...o }); }
function add(parent, geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; }

function labelTex(text, bg, fg) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 512, 128);
  g.fillStyle = fg; g.font = 'bold 54px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 66);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildModel(id, rng) {
  const root = new THREE.Group();
  const parts = { spinners: [], eyes: [] };
  if (id === 'chief') {
    const body = add(root, new THREE.BoxGeometry(5.6, 2.6, 2.8), std('#f4f4f4', { metalness: 0.3 }), 0, 1.9, 0);
    body.rotation.y = Math.PI / 2;
    const side = add(root, new THREE.PlaneGeometry(5.2, 1.2), new THREE.MeshStandardMaterial({ map: labelTex(t('bosses.sign'), '#6b7d3a', '#ffffff') }), 1.41, 2, 0);
    side.rotation.y = Math.PI / 2;
    const side2 = side.clone(); side2.position.x = -1.41; side2.rotation.y = -Math.PI / 2; root.add(side2);
    add(root, new THREE.BoxGeometry(2.6, 1.2, 1.6), std('#bde0fe', { metalness: 0.4, roughness: 0.1 }), 0, 2.3, 2.3);
    for (const [x, z] of [[1.3, 1.8], [-1.3, 1.8], [1.3, -1.8], [-1.3, -1.8]]) { const w = add(root, new THREE.CylinderGeometry(0.6, 0.6, 0.4, 16), std('#1b1b1b'), x, 0.6, z); w.rotation.z = Math.PI / 2; parts.spinners.push(w); }
    const siren = add(root, new THREE.BoxGeometry(1.2, 0.3, 0.4), std('#ff0000', { emissive: '#ff0000', emissiveIntensity: 1 }), 0, 3.35, 1);
    parts.siren = siren;
    const chief = buildHuman('officer', rng);
    chief.root.scale.setScalar(1.25);
    chief.root.position.set(0, 3.2, -0.6);
    root.add(chief.root);
    parts.human = chief;
  } else if (id === 'munchinator') {
    add(root, new THREE.BoxGeometry(3.4, 2.6, 5), std('#2b9348', { metalness: 0.3 }), 0, 2.2, -0.5);
    add(root, new THREE.BoxGeometry(2, 1.8, 1.8), std('#bde0fe', { roughness: 0.1 }), 0, 4.2, 0.2);
    const reel = add(root, new THREE.CylinderGeometry(0.9, 0.9, 5, 12), std('#ffbe0b'), 0, 1.1, 2.8);
    reel.rotation.z = Math.PI / 2;
    for (let i = 0; i < 6; i++) { const b = add(reel, new THREE.BoxGeometry(0.2, 4.8, 0.6), std('#d00000', { metalness: 0.7 }), 0, 0, 0); b.rotation.y = 0; b.position.set(Math.cos(i) * 0.9, 0, Math.sin(i) * 0.9); b.rotation.set(0, 0, 0); }
    parts.reel = reel;
    for (const s of [1, -1]) { const e = add(root, new THREE.SphereGeometry(0.35, 12, 8), std('#ff0000', { emissive: '#ff2200', emissiveIntensity: 1.5 }), s * 1, 2.8, 2.05); parts.eyes.push(e); }
    for (const [x, z, r] of [[1.8, -1.5, 1.1], [-1.8, -1.5, 1.1], [1.8, 1.3, 0.7], [-1.8, 1.3, 0.7]]) { const w = add(root, new THREE.CylinderGeometry(r, r, 0.6, 16), std('#1b1b1b'), x, r, z); w.rotation.z = Math.PI / 2; parts.spinners.push(w); }
    add(root, new THREE.CylinderGeometry(0.3, 0.3, 2, 10), std('#555'), 1.2, 4.5, -2.5);
    const farmer = buildHuman('farmer', rng);
    farmer.root.position.set(0, 3.3, 0.2);
    root.add(farmer.root);
    parts.human = farmer;
  } else if (id === 'mower') {
    const purple = std('#8338ec', { metalness: 0.6, roughness: 0.3 });
    const torso = add(root, new THREE.BoxGeometry(3.6, 2.4, 3), purple, 0, 4.4, 0);
    parts.torso = torso;
    add(root, new THREE.BoxGeometry(3.7, 0.5, 3.1), std('#ffd60a', { metalness: 0.7 }), 0, 3.2, 0);
    parts.legs = [];
    for (const s of [1, -1]) {
      const hip = new THREE.Group(); hip.position.set(s * 1.3, 3.2, 0); root.add(hip);
      add(hip, new THREE.CylinderGeometry(0.35, 0.45, 3, 10), std('#555', { metalness: 0.8 }), 0, -1.5, 0);
      add(hip, new THREE.BoxGeometry(1.2, 0.4, 1.8), purple, 0, -3, 0.2);
      parts.legs.push(hip);
    }
    const blade = add(root, new THREE.CylinderGeometry(2.4, 2.4, 0.1, 24), std('#c0c7cf', { metalness: 0.9, roughness: 0.2 }), 0, 0.4, 2.2);
    parts.spinners.push(blade);
    parts.blade = blade;
    for (const s of [1, -1]) { const e = add(root, new THREE.SphereGeometry(0.3, 12, 8), std('#06d6a0', { emissive: '#06d6a0', emissiveIntensity: 1.5 }), s * 0.9, 4.8, 1.52); parts.eyes.push(e); }
    const mayor = buildHuman('tourist', rng);
    mayor.root.position.set(0, 5.6, -0.4);
    // a magnificent pompadour
    add(mayor.head, new THREE.SphereGeometry(0.24, 14, 10), std('#ffd60a'), 0, 0.28, 0.08).scale.set(1, 0.7, 1.6);
    root.add(mayor.root);
    parts.human = mayor;
  } else {
    // THE VACUUM OVERLORD
    const red = std('#e63946', { metalness: 0.5, roughness: 0.25 });
    const body = add(root, new THREE.CapsuleGeometry(2.2, 4.5, 8, 24), red, 0, 5.2, -0.6);
    parts.torso = body;
    add(root, new THREE.CylinderGeometry(2.3, 2.3, 0.8, 24), std('#1b1b1b'), 0, 2.6, -0.6);
    add(root, new THREE.CylinderGeometry(0.25, 0.25, 6, 10), std('#888', { metalness: 0.9 }), 0, 10.5, -1.8).rotation.x = -0.25;
    add(root, new THREE.BoxGeometry(3, 0.5, 0.5), std('#1b1b1b'), 0, 13.4, -2.6);
    const head = add(root, new THREE.BoxGeometry(6, 1.4, 3), std('#2b2d42', { metalness: 0.6, roughness: 0.3 }), 0, 0.9, 2.2);
    parts.head = head;
    const mouth = add(root, new THREE.BoxGeometry(5.2, 0.5, 0.2), std('#000000', { emissive: '#ff1a1a', emissiveIntensity: 0.6 }), 0, 0.7, 3.72);
    parts.mouth = mouth;
    for (const s of [1, -1]) { const e = add(root, new THREE.SphereGeometry(0.55, 16, 12), std('#ff0000', { emissive: '#ff0000', emissiveIntensity: 2 }), s * 1.1, 6.6, 1.5); parts.eyes.push(e); }
    // writhing hoses
    parts.hoses = [];
    for (const s of [1, -1]) {
      let parent = new THREE.Group(); parent.position.set(s * 2.2, 6, -0.6); root.add(parent);
      const chain = [];
      for (let i = 0; i < 7; i++) { const seg = new THREE.Group(); seg.position.set(0, i === 0 ? 0 : 0.9, 0); parent.add(seg); add(seg, new THREE.CylinderGeometry(0.35, 0.35, 0.95, 10), std('#555', { map: tex.stripes('#444444', '#666666') }), 0, 0.45, 0); chain.push(seg); parent = seg; }
      chain[0].rotation.z = s * 1.2;
      parts.hoses.push({ chain, s });
    }
    // a dust bag that inflates with rage
    const bag = add(root, new THREE.SphereGeometry(1.8, 18, 14), std('#adb5bd', { roughness: 1 }), 0, 6, -3.2);
    parts.bag = bag;
  }
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { root, parts };
}

export class Boss {
  constructor(game, id) {
    this.game = game;
    this.id = id;
    this.def = BOSSES[id];
    this.maxHp = Math.round(this.def.hp * game.diff.bossHp);
    this.hp = this.maxHp;
    const m = buildModel(id, game.rng);
    this.root = m.root;
    this.parts = m.parts;
    this.pos = new THREE.Vector3(0, 0, 30);
    this.vel = new THREE.Vector3();
    this.heading = Math.PI;
    this.radius = id === 'vacuum' ? 3.4 : 2.6;
    this.state = 'intro';
    this.timer = 3;
    this.stun = 0;
    this.attackTimer = 4;
    this.minionTimer = 10;
    this.projectiles = [];
    this.minions = [];
    this.phase = 1;
    this.hurtFlash = 0;
    this.deadTime = 0;
    this.speedBase = { chief: 7, munchinator: 6, mower: 7.5, vacuum: 6.5 }[id];
    this.root.position.copy(this.pos);
    game.scene.add(this.root);
    game.ui.bossBar(this.def.name, 1);
    audio.sfx('roar', { pitch: id === 'vacuum' ? 0.7 : 1 });
    game.toast(this.def.name, 'boss');
    // explosive barrels around the arena are the best friend of a small pet
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      makeProp(game, 'tnt', new THREE.Vector3(Math.cos(a) * 20, 0, Math.sin(a) * 20 + 12));
    }
  }

  update(dt) {
    const g = this.game;
    const P = g.player.body.pos;
    const now = g.time;
    // spinning bits
    for (const s of this.parts.spinners) s.rotation.x += dt * this.vel.length() * 0.8;
    if (this.parts.blade) this.parts.blade.rotation.y += dt * 25;
    if (this.parts.reel) this.parts.reel.rotation.x += dt * 8;
    if (this.parts.siren) this.parts.siren.material.emissive.setHSL((Math.sin(now * 12) > 0 ? 0 : 0.62), 1, 0.5);
    if (this.parts.hoses) for (const h of this.parts.hoses) h.chain.forEach((seg, i) => { if (i) seg.rotation.z = Math.sin(now * 3 + i * 0.7) * 0.35 * h.s; seg.rotation.x = Math.cos(now * 2.3 + i) * 0.2; });
    if (this.parts.legs) { const w = this.vel.length() > 0.5 ? Math.sin(now * 6) * 0.4 : 0; this.parts.legs[0].rotation.x = w; this.parts.legs[1].rotation.x = -w; }
    if (this.parts.bag) this.parts.bag.scale.setScalar(1 + (1 - this.hp / this.maxHp) * 0.5 + Math.sin(now * 4) * 0.04);
    if (this.parts.human) { const a = this.parts.human.arms[0]; a.sh.rotation.set(-2.6 + Math.sin(now * 8) * 0.5, 0, 0); }
    // hurt flash
    if (this.hurtFlash > 0) { this.hurtFlash -= dt; this.root.visible = Math.floor(this.hurtFlash * 20) % 2 === 0; } else this.root.visible = true;

    if (this.hp <= 0) {
      this.deadTime += dt;
      this.root.rotation.z += dt * 2;
      this.root.position.y -= dt * 0.8;
      if (Math.random() < dt * 8) g.fx.explosion(this.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 6, 2 + Math.random() * 3, (Math.random() - 0.5) * 6)), 0.5);
      this.updateProjectiles(dt);
      return;
    }

    const toP = new THREE.Vector3().subVectors(P, this.pos).setY(0);
    const dist = toP.length();
    const want = Math.atan2(toP.x, toP.z);
    const speedMul = g.diff.enemySpeed * (1 + (this.phase - 1) * 0.25);
    this.timer -= dt;
    let speed = 0;
    switch (this.state) {
      case 'intro':
        this.heading = dampAngle(this.heading, want, 2, dt);
        if (this.timer < 0) this.state = 'chase', this.timer = 3;
        break;
      case 'chase':
        this.heading = dampAngle(this.heading, want, 2.5, dt);
        speed = this.speedBase * 0.7 * speedMul;
        if (this.timer < 0 && dist < 40) { this.state = 'windup'; this.timer = 1.1 / Math.min(1.5, speedMul); audio.sfx(this.id === 'vacuum' ? 'vacuum' : 'honk', { pitch: 0.7 }); }
        break;
      case 'windup':
        this.heading = dampAngle(this.heading, want, 6, dt);
        this.root.position.y = Math.abs(Math.sin(now * 30)) * 0.15;
        if (this.timer < 0) { this.state = 'charge'; this.timer = 2.2; this.chargeDir = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading)); }
        break;
      case 'charge':
        speed = this.speedBase * 2.6 * speedMul;
        if (this.timer < 0) { this.state = 'tired'; this.timer = 2.2; }
        break;
      case 'tired':
        if (Math.random() < dt * 6) g.fx.burst(this.pos.clone().setY(this.radius * 2.2), 'stars', 1);
        if (this.timer < 0) { this.state = 'chase'; this.timer = 3 + g.rng() * 2; }
        break;
      case 'stunned':
        this.stun -= dt;
        if (Math.random() < dt * 10) g.fx.burst(this.pos.clone().setY(this.radius * 2.4), 'stars', 1);
        this.root.rotation.z = Math.sin(now * 10) * 0.08;
        if (this.stun <= 0) { this.state = 'chase'; this.timer = 2; this.root.rotation.z = 0; }
        break;
    }
    const dir = this.state === 'charge' ? this.chargeDir : new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
    if (this.state === 'charge') this.heading = Math.atan2(dir.x, dir.z);
    this.vel.copy(dir).multiplyScalar(speed);
    this.pos.addScaledVector(this.vel, dt);
    const res = g.physics.collideSphere(this.pos.setY(this.radius), this.vel, this.radius, 0, 0, 0);
    this.pos.y = 0;
    if (this.state === 'charge' && res.wall) {
      // crashed into something: dizzy!
      this.state = 'stunned';
      this.stun = 3.5;
      g.fx.addShake(0.7);
      g.fx.burst(this.pos.clone().setY(2), 'stars', 20);
      audio.sfx('crash');
      audio.sfx('bonk', { pitch: 0.5 });
      g.toast(t('bosses.dizzy'), '');
    }
    this.root.position.set(this.pos.x, this.state === 'windup' ? this.root.position.y : 0, this.pos.z);
    this.root.rotation.y = this.heading;

    // contact damage
    if (dist < this.radius + g.player.body.radius + 0.2 && this.state !== 'stunned' && this.state !== 'intro') {
      const push = toP.clone().normalize().multiplyScalar(this.state === 'charge' ? 22 : 12).setY(8);
      g.hurtPlayer(this.state === 'charge' ? 1 : 0.5, push);
    }
    // knock props out of the way (and set off barrels)
    for (const b of g.physics.query(this.pos.clone().setY(1), this.radius + 0.4, (b) => b.kind === 'prop')) {
      const away = new THREE.Vector3().subVectors(b.pos, this.pos).setY(0).normalize();
      b.impulse(away.multiplyScalar(10 * b.mass).setY(6 * b.mass));
      if (b.data.explosive === true && this.vel.length() > 3) g.explode(b);
    }
    // vacuum suction in phase 2+
    if (this.id === 'vacuum' && this.phase >= 2 && this.state === 'chase' && dist < 30) {
      const pull = toP.clone().normalize().multiplyScalar(-9 * dt * (this.phase === 3 ? 1.5 : 1));
      g.player.body.vel.add(pull);
      if (Math.random() < dt * 30) g.fx.spawn(P.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 2, (Math.random() - 0.5) * 4)), { vx: -toP.x * 0.5, vz: -toP.z * 0.5, life: 0.6, size: 0.25, color: '#cccccc', opacity: 0.6 });
    }
    // ranged attacks and minions
    this.attackTimer -= dt * speedMul;
    if (this.attackTimer < 0 && this.state !== 'stunned' && this.state !== 'intro') { this.attackTimer = (this.phase === 3 ? 2 : 3.5) + g.rng() * 2; this.rangedAttack(P); }
    this.minionTimer -= dt;
    if (this.minionTimer < 0) { this.minionTimer = 16; this.spawnMinions(); }
    this.updateProjectiles(dt);
    this.minions = this.minions.filter((m) => !m.removed);
  }

  rangedAttack(P) {
    const g = this.game;
    const kinds = { chief: 'net', munchinator: 'hay', mower: 'clip', vacuum: 'dust' };
    const kind = kinds[this.id];
    const n = this.id === 'vacuum' ? 3 + this.phase : this.id === 'mower' ? 5 : 3;
    for (let i = 0; i < n; i++) {
      const from = this.pos.clone().setY(3.5);
      const target = P.clone().add(new THREE.Vector3(g.rng.range(-3, 3), 0, g.rng.range(-3, 3)));
      const flight = 1.1 + g.rng() * 0.3;
      const vel = new THREE.Vector3().subVectors(target, from).divideScalar(flight);
      vel.y = (target.y - from.y) / flight + 0.5 * 22 * flight;
      const mesh = new THREE.Mesh(
        kind === 'net' ? new THREE.IcosahedronGeometry(0.5, 0) : kind === 'hay' ? new THREE.CylinderGeometry(0.55, 0.55, 0.9, 12) : new THREE.SphereGeometry(kind === 'dust' ? 0.6 : 0.3, 10, 8),
        kind === 'net' ? new THREE.MeshStandardMaterial({ color: '#ffffff', wireframe: true }) : std(kind === 'hay' ? '#e9c46a' : kind === 'clip' ? '#52b788' : '#adb5bd', { roughness: 1 }));
      mesh.castShadow = true;
      mesh.position.copy(from);
      g.scene.add(mesh);
      this.projectiles.push({ mesh, vel, kind, life: 4 });
    }
    audio.sfx(kind === 'net' ? 'net' : 'whoosh');
  }

  spawnMinions() {
    const g = this.game;
    if (this.minions.length >= 4) return;
    const type = { chief: 'officer', munchinator: 'farmer', mower: 'jogger', vacuum: 'officer' }[this.id];
    const n = this.id === 'vacuum' ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const m = g.spawnNPC(type, this.pos.clone().add(new THREE.Vector3(g.rng.range(-5, 5), 0, g.rng.range(-5, 5))), { state: 'chase', role: 'boss-minion' });
      m.alwaysChase = true;
      m.catcher = true;
      m.say(this.id === 'vacuum' ? t('bosses.minionMega') : t('bosses.minion'), 2);
      this.minions.push(m);
    }
  }

  updateProjectiles(dt) {
    const g = this.game;
    const P = g.player.body.pos;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.vel.y -= 22 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 5;
      p.life -= dt;
      let hit = false;
      if (p.mesh.position.distanceTo(P) < 1.2 + g.player.body.radius) {
        hit = true;
        g.hurtPlayer(p.kind === 'net' ? 1 : 0.5, p.vel.clone().setY(0).normalize().multiplyScalar(8).setY(6));
        if (p.kind === 'net') g.player.netted(1.5);
      }
      if (hit || p.mesh.position.y < 0.3 || p.life < 0) {
        if (!hit) g.fx.burst(p.mesh.position, p.kind === 'hay' ? 'dust' : 'dust', 6);
        g.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  // player attacks land here; returns true if it hit
  hit(amount, from, kind = 'attack') {
    if (this.hp <= 0 || this.state === 'intro') return false;
    const g = this.game;
    let dmg = amount;
    if (kind === 'attack' && this.state !== 'stunned' && this.state !== 'tired') {
      dmg *= 0.2;
      g.toast(t('bosses.clang'));
      audio.sfx('bonk', { pitch: 0.4 });
    } else audio.sfx('crash');
    this.hp -= dmg;
    this.hurtFlash = 0.4;
    g.fx.burst(this.pos.clone().setY(2.5), 'stars', 14);
    g.addScore(Math.round(dmg * 200), dmg >= 1 ? t('bosses.hit') : t('bosses.tink'), this.pos.clone().setY(3));
    g.ui.bossBar(this.def.name, Math.max(0, this.hp / this.maxHp));
    const frac = this.hp / this.maxHp;
    const newPhase = this.def.mega ? (frac < 0.33 ? 3 : frac < 0.66 ? 2 : 1) : (frac < 0.5 ? 2 : 1);
    if (newPhase !== this.phase) {
      this.phase = newPhase;
      audio.sfx('roar', { pitch: 0.6 + this.phase * 0.1 });
      g.toast(this.def.mega ? (this.phase === 2 ? t('bosses.phase2') : t('bosses.phase3')) : t('bosses.angry'), 'boss');
      g.fx.addShake(1);
      this.state = 'chase';
      this.stun = 0;
      this.spawnMinions();
    }
    if (this.hp <= 0) {
      this.hp = 0;
      audio.sfx('explosion');
      audio.sfx('roar', { pitch: 1.5 });
      g.toast(t('bosses.defeated', { name: this.def.name }), 'boss');
      g.ui.bossBar(null);
      for (const m of this.minions) { m.state = 'flee'; m.alwaysChase = false; m.catcher = false; m.say(t('bosses.flee'), 3); }
      for (const p of this.projectiles) g.scene.remove(p.mesh);
      this.projectiles = [];
      if (this.parts.human) this.parts.human.root.visible = true;
    }
    return true;
  }

  dispose() {
    this.game.scene.remove(this.root);
    for (const p of this.projectiles) this.game.scene.remove(p.mesh);
    this.game.ui.bossBar(null);
  }
}
export { angleDiff };
