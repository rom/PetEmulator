// Mission runtime: each objective of a level becomes one of these. They are
// played in order; the active one drives the waypoint arrow, the minimap
// marker and the objective panel.

import * as THREE from '../vendor/three.module.min.js';
import { audio } from './audio.js';
import { makeProp } from './world.js';
import { pickQuestions, rightLines, wrongLines } from './quiz.js';
import { Boss } from './bosses.js';
import { tex } from './textures.js';
import { TAU, fmtNum } from './util.js';
import { t, list } from './i18n.js';

function std(color, o = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o }); }

// collectible items, one look per pet
function itemMesh(kind) {
  const g = new THREE.Group();
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  switch (kind) {
    case 'goat': // tin can
      add(new THREE.CylinderGeometry(0.2, 0.2, 0.4, 16), std('#c0c7cf', { metalness: 0.9, roughness: 0.25 }));
      add(new THREE.CylinderGeometry(0.205, 0.205, 0.22, 16), std('#e63946'));
      break;
    case 'sheep': { // four-leaf clover
      const m = std('#2bb24c', { emissive: '#0b4d1c', emissiveIntensity: 0.4 });
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; const l = add(new THREE.SphereGeometry(0.15, 10, 8), m, Math.cos(a) * 0.14, 0, Math.sin(a) * 0.14); l.scale.set(1, 0.3, 1); }
      add(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 6), m, 0, -0.15, 0);
      break;
    }
    case 'cat': { // fish
      const m = std('#8ecae6', { metalness: 0.6, roughness: 0.25 });
      add(new THREE.SphereGeometry(0.18, 12, 8), m).scale.set(0.5, 0.8, 1.6);
      const t = add(new THREE.ConeGeometry(0.15, 0.25, 4), m, 0, 0, -0.35); t.rotation.x = -Math.PI / 2;
      break;
    }
    case 'kitten': // saucer of milk
      add(new THREE.CylinderGeometry(0.3, 0.2, 0.08, 20), std('#ff8fab'));
      add(new THREE.CylinderGeometry(0.26, 0.26, 0.02, 20), std('#ffffff', { roughness: 0.2 }), 0, 0.04, 0);
      break;
    case 'dog': { // bone
      const m = std('#f8f1e3');
      add(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 10), m).rotation.z = Math.PI / 2;
      for (const x of [-0.27, 0.27]) for (const z of [-0.06, 0.06]) add(new THREE.SphereGeometry(0.09, 10, 8), m, x, 0, z);
      break;
    }
    case 'puppy': { // sock
      const m = std('#ffffff', { map: tex.stripes('#e63946', '#ffffff') });
      add(new THREE.CapsuleGeometry(0.1, 0.35, 4, 10), m, 0, 0.1, 0);
      add(new THREE.CapsuleGeometry(0.1, 0.18, 4, 10), m, 0, -0.12, 0.12).rotation.x = Math.PI / 2;
      break;
    }
    case 'frog': { // fly
      add(new THREE.SphereGeometry(0.1, 10, 8), std('#222'));
      add(new THREE.SphereGeometry(0.05, 8, 6), std('#c1121f', { emissive: '#600' }), 0, 0.02, 0.09);
      const wm = std('#e0f7ff', { transparent: true, opacity: 0.6, roughness: 0.1 });
      for (const s of [1, -1]) { const w = add(new THREE.SphereGeometry(0.1, 8, 6), wm, s * 0.1, 0.08, 0); w.scale.set(1, 0.15, 0.6); w.userData.wing = s; }
      break;
    }
    case 'candy': {
      add(new THREE.CylinderGeometry(0.01, 0.01, 0.4, 6), std('#ffffff'), 0, -0.2, 0);
      const c = add(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 20), std('#ff4d9d', { map: tex.stripes('#ff4d9d', '#fff1f7'), emissive: '#ff4d9d', emissiveIntensity: 0.3 }));
      c.rotation.x = Math.PI / 2;
      break;
    }
    default: // parcel
      add(new THREE.BoxGeometry(0.45, 0.35, 0.45), std('#c8a26b'));
      add(new THREE.BoxGeometry(0.47, 0.37, 0.08), std('#e63946'));
  }
  // a glowing ring so items are easy to see
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.04, 8, 32), new THREE.MeshBasicMaterial({ color: '#fff27a', transparent: true, opacity: 0.8 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.45;
  g.add(ring);
  g.userData.ring = ring;
  return g;
}

function marker(color = '#ffd23f') {
  // a tall translucent beam marks the destination
  const g = new THREE.Group();
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 30, 32, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.y = 15;
  g.add(beam);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.12, 8, 48), new THREE.MeshBasicMaterial({ color }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.15;
  g.add(ring);
  g.userData.ring = ring;
  return g;
}

class Objective {
  constructor(game, spec) { this.game = game; this.spec = spec; this.done = false; this.cleanup = []; }
  start() {}
  update() {}
  progress() { return ''; }
  target() { return null; }
  interact() { return false; }
  trick() {}
  answer() {}
  finish() {
    this.done = true;
    for (const fn of this.cleanup) fn();
  }
  addMesh(m) { this.game.scene.add(m); this.cleanup.push(() => this.game.scene.remove(m)); return m; }
  spot(near, min = 12, max = 45) {
    const g = this.game;
    const p = near || g.player.body.pos;
    const spots = g.world.spots.filter((s) => { const d = s.distanceTo(p); return d > min && d < max; });
    return (spots.length ? g.rng.pick(spots) : g.rng.pick(g.world.spots)).clone();
  }
  landmark(name) {
    const L = this.game.world.landmarks;
    return (L[name] || L.shelter || L.box || new THREE.Vector3(20, 0, 20)).clone();
  }
}

class Collect extends Objective {
  start() {
    const g = this.game;
    this.items = [];
    this.got = 0;
    const n = this.spec.count + 2;
    for (let i = 0; i < n; i++) {
      const p = this.spot(null, 8, 60);
      const m = itemMesh(this.spec.item);
      const flying = this.spec.item === 'frog';
      m.position.set(p.x, flying ? 1.5 + g.rng() * 2 : 0.6, p.z);
      m.userData.base = m.position.clone();
      m.userData.phase = g.rng() * TAU;
      this.addMesh(m);
      this.items.push(m);
    }
  }
  update(dt) {
    const g = this.game;
    const pp = g.player.body.pos;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const m = this.items[i];
      const u = m.userData;
      m.rotation.y += dt * 2;
      if (this.spec.item === 'frog') {
        m.position.set(u.base.x + Math.sin(g.time * 1.3 + u.phase) * 1.5, u.base.y + Math.sin(g.time * 2.1 + u.phase) * 0.6, u.base.z + Math.cos(g.time * 1.1 + u.phase) * 1.5);
        m.traverse((o) => { if (o.userData.wing) o.rotation.z = Math.sin(g.time * 60) * 0.6 * o.userData.wing; });
      } else m.position.y = u.base.y + Math.sin(g.time * 3 + u.phase) * 0.15;
      const reach = g.player.tongueReach(m.position) ? 99 : 1.3 * g.player.scale + 0.3;
      if (m.position.distanceTo(pp) < reach || (this.spec.item === 'frog' && m.position.distanceTo(pp) < 2 * g.player.scale)) {
        g.scene.remove(m);
        this.items.splice(i, 1);
        this.got++;
        audio.sfx('chomp', { pitch: 1 + this.got * 0.05 });
        g.fx.burst(m.position, 'sparkle', 10);
        g.addScore(100, `Yum! ${this.got}/${this.spec.count}`, m.position);
        if (this.got >= this.spec.count) this.finish();
      }
    }
  }
  progress() { return t('missions.collectProgress', { n: this.got, total: this.spec.count }); }
  target() {
    const pp = this.game.player.body.pos;
    let best = null, bd = Infinity;
    for (const m of this.items) { const d = m.position.distanceToSquared(pp); if (d < bd) { bd = d; best = m.position; } }
    return best;
  }
  markers() { return this.items.map((m) => m.position); }
}

class Chaos extends Objective {
  start() { this.base = this.game.chaos; }
  progress() { return t('missions.collectProgress', { n: fmtNum(Math.min(this.spec.points, Math.round(this.game.chaos - this.base))), total: fmtNum(this.spec.points) }); }
  update() { if (this.game.chaos - this.base >= this.spec.points) this.finish(); }
  target() {
    // point at the nearest explosive barrel, as a hint
    const pp = this.game.player.body.pos;
    let best = null, bd = 60 * 60;
    for (const b of this.game.props) { if (b.removed || !b.data.explosive || b.data.explosive === 'melon') continue; const d = b.pos.distanceToSquared(pp); if (d < bd) { bd = d; best = b.pos; } }
    return best;
  }
}

class Beg extends Objective {
  start() {
    const g = this.game;
    this.kid = g.spawnNPC('kid', this.spot(null, 15, 40), { state: 'idle', lines: list('missions.beg.lines').map((l) => l.replace('{candy}', g.levelFlavour.candy)) });
    this.cleanup.push(() => { if (this.phase !== 'gone') this.kid.state = 'wander'; });
    this.tricks = 0;
    this.phase = 'tricks';
    this.candy = null;
  }
  trick() {
    if (this.phase !== 'tricks') return;
    const g = this.game;
    if (this.kid.pos.distanceTo(g.player.body.pos) > 6) { g.toast(t('missions.beg.closer')); return; }
    this.tricks++;
    this.kid.awww = 1.2;
    this.kid.say(list('missions.beg.reactions')[Math.min(4, this.tricks - 1)], 1.8);
    audio.sfx('aww', { pitch: 1.5 });
    g.fx.burst(this.kid.pos.clone().setY(1.6), 'hearts', 8);
    g.addScore(150, t('missions.beg.cute'), this.kid.pos);
    if (this.tricks >= this.spec.tricks) {
      this.phase = 'candy';
      this.kid.say(t('missions.beg.share'), 2.5);
      this.kid.wave = 1.5;
      const m = itemMesh('candy');
      m.position.copy(this.kid.pos).add(new THREE.Vector3(0, 2, 0));
      this.candy = this.addMesh(m);
      this.candyVel = new THREE.Vector3().subVectors(g.player.body.pos, this.kid.pos).setY(0).normalize().multiplyScalar(2).setY(5);
    }
  }
  update(dt) {
    const g = this.game;
    if (this.candy) {
      const c = this.candy;
      if (c.position.y > 0.5 || this.candyVel.y > 0) {
        this.candyVel.y -= 14 * dt;
        c.position.addScaledVector(this.candyVel, dt);
        c.rotation.z += dt * 8;
        if (c.position.y < 0.5) c.position.y = 0.5;
      } else c.rotation.y += dt * 3;
      if (c.position.distanceTo(g.player.body.pos) < 1.4 * g.player.scale + 0.3) {
        g.scene.remove(c);
        this.candy = null;
        audio.sfx('powerup');
        g.player.candyRush(6);
        g.toast(t('missions.beg.candyToast'), 'big');
        g.addScore(400, t('missions.beg.candy'), c.position);
        this.finish();
      }
    }
  }
  progress() { return this.phase === 'tricks' ? t('missions.beg.progressTricks', { n: this.tricks, total: this.spec.tricks }) : t('missions.beg.progressCandy'); }
  target() { return this.candy ? this.candy.position : this.kid.pos; }
}

class Escape extends Objective {
  start() {
    const g = this.game;
    this.left = this.spec.seconds;
    this.officers = [];
    for (let i = 0; i < this.spec.chasers; i++) {
      const a = (i / this.spec.chasers) * TAU + g.rng();
      const p = g.player.body.pos.clone().add(new THREE.Vector3(Math.cos(a) * 26, 0, Math.sin(a) * 26));
      p.x = THREE.MathUtils.clamp(p.x, -85, 85); p.z = THREE.MathUtils.clamp(p.z, -85, 85);
      const o = g.spawnNPC('officer', p, { state: 'chase' });
      o.alwaysChase = true;
      o.catcher = true;
      this.officers.push(o);
    }
    g.toast(t('missions.escape.toast'), 'big');
    audio.sfx('honk');
  }
  update(dt) {
    this.left -= dt;
    if (Math.floor(this.left + dt) !== Math.floor(this.left) && this.left < 5 && this.left > 0) audio.sfx('tick');
    if (this.left <= 0) {
      for (const o of this.officers) { o.state = 'wander'; o.alwaysChase = false; o.catcher = false; o.say(t('missions.escape.shiftOver'), 3); }
      this.game.addScore(600, t('missions.escape.escaped'), this.game.player.body.pos);
      this.finish();
    }
  }
  progress() { return t('missions.escape.progress', { n: Math.ceil(Math.max(0, this.left)) }); }
  target() { return null; }
  threats() { return this.officers.map((o) => o.pos); }
}

class Flee extends Objective {
  start() {
    const g = this.game;
    this.dest = this.landmark(this.spec.where);
    this.mark = this.addMesh(marker('#7ed957'));
    this.mark.position.copy(this.dest);
    this.chasers = [];
    for (let i = 0; i < this.spec.chasers; i++) {
      const p = g.player.body.pos.clone().add(new THREE.Vector3(g.rng.range(-1, 1), 0, g.rng.range(-1, 1)).normalize().multiplyScalar(14));
      const n = g.spawnNPC('neighbour', p, { state: 'chase' });
      n.alwaysChase = true;
      n.catcher = true;
      n.say(t('missions.flee.shout'), 3);
      this.chasers.push(n);
    }
    audio.sfx('hey', { pitch: 0.8 });
  }
  update() {
    if (this.game.player.body.pos.distanceTo(this.dest) < 3.5) {
      for (const n of this.chasers) { n.state = 'wander'; n.alwaysChase = false; n.catcher = false; n.say(t('missions.flee.stayOut'), 3); }
      this.game.addScore(500, t('missions.flee.safe'), this.dest);
      this.finish();
    }
  }
  progress() { return t('missions.distance', { n: Math.round(this.game.player.body.pos.distanceTo(this.dest)) }); }
  target() { return this.dest; }
  threats() { return this.chasers.map((o) => o.pos); }
}

class Quiz extends Objective {
  start() {
    const g = this.game;
    this.prof = g.spawnNPC('professor', this.spot(null, 12, 35), { state: 'idle', lines: list('missions.quiz.lines') });
    this.questions = null;
    this.right = 0;
  }
  interact(npc) {
    if (npc !== this.prof || this.questions) return false;
    this.questions = pickQuestions(this.game.rng, this.spec.count);
    this.i = 0;
    this.right = 0;
    this.ask();
    return true;
  }
  ask() {
    const q = this.questions[this.i];
    this.game.ui.quiz(q, this.i + 1, this.questions.length, (choice) => this.answer(choice));
  }
  answer(choice) {
    const g = this.game;
    const q = this.questions[this.i];
    const ok = choice === q.correct;
    if (ok) { this.right++; audio.sfx('right'); this.prof.say(g.rng.pick(rightLines()), 2.5); g.addScore(300, t('missions.quiz.smart'), this.prof.pos); g.fx.burst(this.prof.pos.clone().setY(2), 'confetti', 20); }
    else {
      audio.sfx('wrong');
      this.prof.say(g.rng.pick(wrongLines()), 2.5);
      // a wrong answer makes it rain rubber ducks
      for (let k = 0; k < 8; k++) makeProp(g, 'duck', g.player.body.pos.clone().add(new THREE.Vector3(g.rng.range(-4, 4), 12 + k, g.rng.range(-4, 4))), { awake: true });
    }
    this.i++;
    if (this.i < this.questions.length) setTimeout(() => this.ask(), 700);
    else {
      g.ui.quizClose();
      if (this.right >= this.spec.need) { g.toast(t('missions.quiz.passed', { right: this.right, total: this.questions.length }), 'big'); this.prof.wave = 2; this.finish(); }
      else { g.toast(t('missions.quiz.failed', { right: this.right, total: this.questions.length })); this.prof.say(t('missions.quiz.study'), 3); this.questions = null; }
    }
  }
  progress() { return this.questions ? t('missions.quiz.progressRight', { n: this.right }) : t('missions.quiz.progressFind'); }
  target() { return this.prof.pos; }
  finish() { super.finish(); this.game.ui.quizClose(); }
}

class Friend extends Objective {
  start() {
    const g = this.game;
    this.friends = [];
    const tints = ['natural', 'gold', 'choc', 'pink', 'mint', 'midnight'];
    for (let i = 0; i < this.spec.count; i++) {
      const f = g.spawnNPC('animal', this.spot(null, 15, 60), { animal: g.pet.id, tint: tints[(i + 1) % tints.length], state: 'idle', name: t('missions.friend.name') });
      f.root.scale.multiplyScalar(0.8);
      this.friends.push(f);
    }
    this.dest = this.landmark(this.spec.where);
    this.mark = null;
  }
  update() {
    const g = this.game;
    const pp = g.player.body.pos;
    let following = 0;
    for (const f of this.friends) {
      if (f.state !== 'follow' && f.pos.distanceTo(pp) < 2.8) {
        f.state = 'follow';
        audio.sfx(g.pet.def.voice, { pitch: g.pet.def.pitch * 1.3 });
        g.fx.burst(f.pos.clone().setY(1), 'hearts', 10);
        g.addScore(200, t('missions.friend.found'), f.pos);
      }
      if (f.state === 'follow') following++;
    }
    this.following = following;
    if (following === this.friends.length && !this.mark) { this.mark = this.addMesh(marker('#ff8fc4')); this.mark.position.copy(this.dest); g.toast(t('missions.friend.everyone', { where: this.spec.whereName })); }
    if (this.mark && pp.distanceTo(this.dest) < 4) {
      for (const f of this.friends) { f.state = 'idle'; f.follow = false; f.home.copy(this.dest); }
      g.fx.burst(this.dest.clone().setY(1), 'confetti', 40);
      g.addScore(500, t('missions.friend.home'), this.dest);
      this.finish();
    }
  }
  progress() { return t('missions.friend.progress', { n: this.following || 0, total: this.friends.length }); }
  target() {
    if (this.mark) return this.dest;
    const pp = this.game.player.body.pos;
    let best = null, bd = Infinity;
    for (const f of this.friends) if (f.state !== 'follow') { const d = f.pos.distanceToSquared(pp); if (d < bd) { bd = d; best = f.pos; } }
    return best;
  }
  markers() { return this.friends.filter((f) => f.state !== 'follow').map((f) => f.pos); }
}

class Deliver extends Objective {
  start() {
    const g = this.game;
    this.from = g.spawnNPC(this.spec.from, this.spot(null, 12, 40), { state: 'idle', lines: list('missions.deliver.fromLines') });
    this.to = g.spawnNPC(this.spec.to, this.spot(this.from.pos, 25, 55), { state: 'idle', lines: list('missions.deliver.toLines') });
    this.has = false;
    this.parcel = null;
  }
  interact(npc) {
    const g = this.game;
    if (!this.has && npc === this.from) {
      this.has = true;
      this.from.say(t('missions.deliver.take', { item: this.spec.itemName, to: this.spec.toName }), 3);
      this.parcel = itemMesh('parcel');
      this.parcel.userData.ring.visible = false;
      g.player.carry(this.parcel);
      audio.sfx('pickup');
      return true;
    }
    if (this.has && npc === this.to) {
      g.player.carry(null);
      this.to.say(t('missions.deliver.thanks'), 3);
      this.to.wave = 2;
      g.fx.burst(this.to.pos.clone().setY(1.5), 'confetti', 30);
      g.addScore(700, t('missions.deliver.delivered'), this.to.pos);
      audio.sfx('objective');
      this.finish();
      return true;
    }
    return false;
  }
  progress() { return this.has ? t('missions.deliver.progressBring', { to: this.spec.toName }) : t('missions.deliver.progressTalk', { from: this.spec.fromName }); }
  target() { return this.has ? this.to.pos : this.from.pos; }
  finish() { super.finish(); this.game.player.carry(null); }
}

class Push extends Objective {
  start() {
    const g = this.game;
    const p = this.spot(null, 6, 18);
    this.ball = makeProp(g, 'ball', p, { scale: 2.6, awake: true });
    this.ball.mass = 2;
    this.goal = this.spot(p, 20, 35);
    const gm = new THREE.Group();
    const post = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 });
    for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 3.5, 10), post); m.position.set(s * 3.5, 1.75, 0); m.castShadow = true; gm.add(m); }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 7, 10), post); bar.rotation.z = Math.PI / 2; bar.position.y = 3.5; gm.add(bar);
    gm.add(marker('#3a86ff'));
    gm.position.copy(this.goal);
    gm.lookAt(p.x, 0, p.z);
    this.addMesh(gm);
  }
  update() {
    const b = this.ball.pos;
    if (Math.hypot(b.x - this.goal.x, b.z - this.goal.z) < 3.2) {
      const g = this.game;
      g.fx.burst(this.goal.clone().setY(2), 'confetti', 50);
      audio.sfx('fanfare');
      g.toast(t('missions.push.goalToast'), 'big');
      g.addScore(800, t('missions.push.goal'), this.goal);
      this.finish();
    }
  }
  progress() { return t('missions.push.progress', { n: Math.round(this.ball.pos.distanceTo(this.goal)) }); }
  target() { return this.ball.pos.distanceTo(this.game.player.body.pos) > 6 ? this.ball.pos : this.goal; }
}

class Reach extends Objective {
  start() {
    const g = this.game;
    if (this.spec.mode === 'friend') {
      this.friend = g.spawnNPC('animal', this.spot(null, 30, 70), { animal: g.pet.id, tint: 'pink', state: 'idle', name: t('missions.reach.bestie') });
      this.dest = this.friend.pos;
    } else {
      this.dest = this.landmark(this.spec.where);
      this.mark = this.addMesh(marker(this.spec.mode === 'shelter' ? '#8ecae6' : '#7ed957'));
      this.mark.position.copy(this.dest);
    }
    this.rain = 0;
  }
  update(dt) {
    const g = this.game;
    if (this.spec.mode === 'shelter') {
      // the "weird weather" is rubber ducks and the occasional fish
      this.rain -= dt;
      if (this.rain < 0) {
        this.rain = 0.35;
        makeProp(g, g.rng.chance(0.8) ? 'duck' : 'fish', g.player.body.pos.clone().add(new THREE.Vector3(g.rng.range(-10, 10), 16, g.rng.range(-10, 10))), { awake: true });
      }
    }
    if (g.player.body.pos.distanceTo(this.dest) < 3) {
      if (this.friend) { this.friend.state = 'follow'; g.fx.burst(this.dest.clone().setY(1), 'hearts', 16); audio.sfx(g.pet.def.voice, { pitch: g.pet.def.pitch * 1.2 }); }
      else g.fx.burst(this.dest.clone().setY(1), 'confetti', 30);
      g.addScore(500, this.friend ? t('missions.reach.hug') : t('missions.reach.madeIt'), this.dest);
      this.finish();
    }
  }
  progress() { return t('missions.distance', { n: Math.round(this.game.player.body.pos.distanceTo(this.dest)) }); }
  target() { return this.dest; }
}

class BossFight extends Objective {
  start() { this.boss = new Boss(this.game, this.spec.boss); this.game.boss = this.boss; }
  update(dt) { this.boss.update(dt); if (this.boss.hp <= 0 && this.boss.deadTime > 3) this.finish(); }
  progress() { return t('missions.bossHp', { n: Math.max(0, Math.ceil(this.boss.hp)) }); }
  target() { return this.boss.pos; }
  finish() { super.finish(); this.boss.dispose(); this.game.boss = null; }
}

const TYPES = { collect: Collect, chaos: Chaos, beg: Beg, escape: Escape, flee: Flee, quiz: Quiz, friend: Friend, deliver: Deliver, push: Push, reach: Reach, boss: BossFight };

export function makeObjective(game, spec) { return new TYPES[spec.type](game, spec); }
export { itemMesh, marker };
