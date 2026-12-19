// The player's pet: movement, jumping, sprinting, the seven attack and
// special abilities, licking and throwing, tricks and the all-important
// ragdoll flop.

import * as THREE from '../vendor/three.module.min.js';
import { makeBody } from './physics.js';
import { buildPet } from './pets.js';
import { audio } from './audio.js';
import { input } from './input.js';
import { settings } from './settings.js';
import { clamp, dampAngle, TAU } from './util.js';

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class Player {
  constructor(game, petId, stats) {
    this.game = game;
    this.id = petId;
    this.model = buildPet(petId, settings.furTint);
    this.def = this.model.def;
    this.root = this.model.root;
    this.scale = 1;
    this.baseScale = this.def.size;
    this.body = makeBody({ pos: new THREE.Vector3(0, 1, 0), radius: this.def.radius, mass: this.def.mass * 4, kind: 'player', dynamic: false, data: { player: true } });
    this.stats = stats;
    this.maxStamina = stats.stamina;
    this.stamina = this.maxStamina;
    this.strength = stats.strength;
    this.heading = 0;
    this.grounded = false;
    this.jumps = 0;
    this.ragdoll = 0;
    this.ragdollSpin = new THREE.Vector3();
    this.ragdollAngle = 0;
    this.attackCd = 0;
    this.specialT = 0;
    this.specialKind = null;
    this.invuln = 0;
    this.net = 0;
    this.lickT = 0;
    this.held = null;
    this.carrying = null;
    this.rush = 0;
    this.airTime = 0;
    this.lastVy = 0;
    this.speedNow = 0;
    this.trickCd = 0;
    this.sprinting = false;
    this.exhausted = false;
    this.slamPending = false;
    this.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  }

  setScale(s) {
    this.scale = s;
    this.root.scale.setScalar(this.baseScale * s);
    this.body.radius = this.def.radius * s;
  }

  spawn(pos) {
    this.body.pos.copy(pos).setY(this.body.radius + 0.5);
    this.body.vel.set(0, 0, 0);
    this.ragdoll = 0;
    this.root.quaternion.identity();
    this.root.position.copy(this.body.pos);
  }

  get power() { return this.def.power * (1 + (this.strength - 10) * 0.03) * (this.scale > 1 ? 2 : this.scale < 1 ? 0.6 : 1); }

  forward(out = new THREE.Vector3()) { return out.set(Math.sin(this.heading), 0, Math.cos(this.heading)); }

  update(dt, camYaw) {
    const g = this.game;
    const b = this.body;
    const P = g.physics;
    this.attackCd -= dt;
    this.trickCd -= dt;
    this.invuln -= dt;
    this.lickT -= dt;
    this.rush -= dt;
    if (this.net > 0) this.net -= dt;

    // ---- ragdoll: the pet is a bouncy sack of fluff until it recovers ----
    if (this.ragdoll > 0) {
      this.ragdoll -= dt;
      b.vel.y -= P.gravity * dt * g.gravityScale;
      b.pos.addScaledVector(b.vel, dt);
      const res = P.collideSphere(b.pos, b.vel, b.radius, 0.55, 2, dt);
      if (res.hitSpeed > 6) { audio.sfx('land', { vol: 0.6 }); g.fx.burst(b.pos.clone().setY(0.2), 'dust', 5); }
      this.ragdollAngle += this.ragdollSpin.length() * dt;
      const sl = this.ragdollSpin.length();
      if (sl > 0.01) this.root.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(_v.copy(this.ragdollSpin).divideScalar(sl), sl * dt));
      if (res.ground) this.ragdollSpin.multiplyScalar(Math.exp(-3 * dt));
      if (!res.ground) this.airTime += dt;
      else this.awardAir();
      this.knockAround(b.vel.length() * 0.6);
      if ((this.ragdoll <= 0 || (input.pressed('ragdoll') && this.ragdoll < 2.6)) && res.ground) this.endRagdoll();
      this.place();
      this.model.animate(dt, { speed: 0, grounded: res.ground });
      return;
    }

    // ---- movement ----
    const mv = input.move();
    const fwd = _v.set(Math.sin(camYaw), 0, Math.cos(camYaw));
    const right = _w.set(-Math.cos(camYaw), 0, Math.sin(camYaw));
    const wish = new THREE.Vector3().addScaledVector(fwd, mv.y).addScaledVector(right, -mv.x);
    const wishLen = Math.min(1, wish.length());
    if (wishLen > 0.01) wish.normalize();
    let canSprint = !this.exhausted && this.stamina > 0;
    this.sprinting = input.down('sprint') && canSprint && wishLen > 0.2;
    if (this.sprinting) { this.stamina -= dt * 18; if (this.stamina <= 0) { this.stamina = 0; this.exhausted = true; g.toast('Out of breath!'); } }
    else this.stamina = Math.min(this.maxStamina, this.stamina + dt * (this.grounded ? 14 : 6));
    if (this.exhausted && this.stamina > this.maxStamina * 0.3) this.exhausted = false;

    let maxSpeed = (this.sprinting ? this.def.sprint : this.def.speed) * Math.sqrt(this.scale) * g.speedScale;
    if (this.rush > 0) maxSpeed *= 1.45;
    if (this.specialKind === 'zoomies' || this.specialKind === 'roll') maxSpeed *= 1.9;
    if (this.net > 0) maxSpeed *= 0.25;
    if (P.inWater(b.pos) && this.id !== 'frog') maxSpeed *= 0.55;
    if (this.carrying) maxSpeed *= 0.92;
    const accel = (this.grounded ? 45 : 14) / g.physics.slippery;
    const targetVx = wish.x * maxSpeed * wishLen, targetVz = wish.z * maxSpeed * wishLen;
    const k = 1 - Math.exp(-accel * dt / Math.max(4, maxSpeed));
    if (this.specialKind !== 'dash' && this.specialKind !== 'pounce') {
      b.vel.x += (targetVx - b.vel.x) * Math.min(1, k * 2.4);
      b.vel.z += (targetVz - b.vel.z) * Math.min(1, k * 2.4);
    }
    if (wishLen > 0.1) this.heading = dampAngle(this.heading, Math.atan2(wish.x, wish.z), settings.camera === 'fpv' ? 30 : 12, dt);
    if (settings.camera === 'fpv') this.heading = camYaw;

    // ---- jumping ----
    if (input.pressed('jump') && this.net <= 0) {
      const canDouble = this.def.doubleJump && this.jumps < 2;
      if (this.grounded || this.coyote > 0 || canDouble) {
        const jp = this.def.jump * Math.sqrt(this.scale) * g.jumpScale * (this.jumps >= 1 ? 0.85 : 1);
        b.vel.y = jp;
        this.jumps = this.grounded || this.coyote > 0 ? 1 : this.jumps + 1;
        this.grounded = false;
        this.coyote = 0;
        audio.sfx(this.jumps > 1 ? 'boing' : 'jump', { pitch: this.id === 'frog' ? 0.8 : 1.2 / this.def.size, vol: 0.6 });
        if (this.jumps > 1) g.fx.burst(b.pos.clone(), this.id === 'sheep' ? 'wool' : 'dust', 8);
      }
    }

    // ---- gravity and collisions ----
    const gScale = g.gravityScale * (this.id === 'sheep' && b.vel.y < 0 && input.down('jump') ? 0.45 : 1);
    b.vel.y -= P.gravity * gScale * dt;
    if (this.specialKind === 'roll') { /* rolling sheep keep momentum */ }
    b.pos.addScaledVector(b.vel, dt);
    const preVy = b.vel.y;
    const res = P.collideSphere(b.pos, b.vel, b.radius, g.physics.bounciness > 1 ? 0.6 : 0.0, this.grounded && wishLen < 0.1 ? 10 / P.slippery : 0, dt);
    const wasGrounded = this.grounded;
    this.grounded = res.ground;
    this.coyote = this.grounded ? 0.12 : (this.coyote || 0) - dt;
    if (res.ground) {
      if (!wasGrounded) this.land(-preVy, res.groundTag);
      this.jumps = 0;
      if (res.groundTag === 'bouncy') {
        b.vel.y = Math.max(16, -preVy * 1.05);
        this.grounded = false;
        audio.sfx('boing', { pitch: 0.8 + Math.random() * 0.4 });
        g.addChaos(30, 'Boing!', b.pos, false);
      }
    } else this.airTime += dt;
    if (P.inWater(b.pos) && !this.wasInWater) { audio.sfx('splash'); g.fx.burst(b.pos.clone(), 'splash', 14); }
    this.wasInWater = !!P.inWater(b.pos);
    // wall bonk at speed
    if (res.wall && res.hitSpeed > 11) {
      audio.sfx('bonk', { pitch: 0.8 });
      g.fx.burst(b.pos.clone().add(new THREE.Vector3(0, 0.4, 0)), 'stars', 6);
      if (this.specialKind === 'dash') { this.specialKind = null; this.specialT = 0; }
    }
    // fell off something tall into the void? (should not happen, but just in case)
    if (b.pos.y < -10) this.spawn(g.world.spawn);

    // ---- abilities ----
    if (input.pressed('attack') && this.attackCd <= 0 && this.net <= 0) this.attack();
    if (input.pressed('special') && this.net <= 0) this.special();
    if (input.pressed('grab')) this.grab();
    if (input.pressed('trick')) this.trick();
    if (input.pressed('ragdoll')) this.startRagdoll(b.vel.clone().add(new THREE.Vector3(0, 4, 0)), 6);
    this.updateSpecial(dt);
    if (this.rush > 0 && Math.random() < dt * 20) g.fx.burst(b.pos.clone(), 'sparkle', 1, { color: '#ff8fc4' });

    // ---- held object follows the mouth ----
    if (this.held) {
      if (this.held.removed) this.held = null;
      else {
        const head = this.model.headWorld(new THREE.Vector3());
        const target = head.add(this.forward(new THREE.Vector3()).multiplyScalar(this.held.radius + 0.3 * this.scale));
        this.held.pos.lerp(target, 1 - Math.exp(-25 * dt));
        this.held.vel.copy(b.vel);
        if (this.held.mesh) this.held.mesh.position.copy(this.held.pos);
      }
    }
    if (this.carrying) this.carrying.position.copy(b.pos).add(new THREE.Vector3(0, 1.1 * this.scale * this.def.size + 0.6, 0));

    this.speedNow = Math.hypot(b.vel.x, b.vel.z);
    this.place();
    this.model.animate(dt, {
      speed: this.speedNow, grounded: this.grounded, vy: b.vel.y, sprint: this.sprinting || this.specialKind === 'zoomies',
      lick: this.lickT, lickLen: this.lickT > 0 ? this.lickLen : 0, rolling: this.specialKind === 'roll',
    });
    // a rolling sheep is a ball
    if (this.specialKind === 'roll') this.model.parts.body.rotation.x += dt * this.speedNow * 2;
  }

  place() {
    const b = this.body;
    const r = this.body.radius;
    this.root.position.set(b.pos.x, b.pos.y - r, b.pos.z);
    if (this.ragdoll <= 0) this.root.quaternion.setFromAxisAngle(UP, this.heading);
    else this.root.position.y = b.pos.y - r * 0.5;
  }

  land(speed, tag) {
    const g = this.game;
    this.awardAir();
    if (speed > 8) { audio.sfx('land', { vol: Math.min(1, speed / 20) }); g.fx.burst(this.body.pos.clone().setY(0.1), 'dust', Math.min(16, Math.round(speed))); }
    if (this.slamPending) {
      this.slamPending = false;
      this.shockwave(6, 18, 'Ground slam!');
      g.fx.addShake(0.6);
    }
    if (this.specialKind === 'pounce') { this.specialKind = null; this.shockwave(3, 10, 'Pounce!'); }
  }

  awardAir() {
    const g = this.game;
    const flips = Math.floor(this.ragdollAngle / TAU);
    if (flips >= 1) g.addChaos(flips * 150, flips === 1 ? 'Flip!' : flips === 2 ? 'Double flip!' : flips === 3 ? 'TRIPLE FLIP!' : `${flips}x MEGA FLIP!`, this.body.pos, true);
    else if (this.airTime > 1.6) g.addChaos(Math.round(this.airTime * 80), 'Big air!', this.body.pos, true);
    this.ragdollAngle = 0;
    this.airTime = 0;
  }

  startRagdoll(vel, spin = 8, dur = 3) {
    if (this.ragdoll > 0) { this.body.vel.add(vel); return; }
    this.ragdoll = dur;
    this.body.vel.copy(vel);
    this.ragdollSpin.set((Math.random() - 0.5) * spin, (Math.random() - 0.5) * spin, (Math.random() - 0.5) * spin);
    this.ragdollAngle = 0;
    this.airTime = 0;
    this.specialKind = null;
    if (this.held) this.drop();
    audio.sfx(this.def.voice, { pitch: this.def.pitch * 1.25 });
  }
  endRagdoll() {
    this.ragdoll = 0;
    this.awardAir();
    this.root.quaternion.setFromAxisAngle(UP, this.heading);
    this.body.vel.set(0, 0, 0);
  }

  // impulse helpers ---------------------------------------------------------

  // hit everything in a cone in front of the pet
  strike(range, force, arc = 0.35, lift = 0.5, label = null) {
    const g = this.game;
    const b = this.body;
    const fwd = this.forward();
    let hits = 0;
    const center = b.pos.clone().addScaledVector(fwd, range * 0.5);
    for (const o of g.physics.query(center, range, (o) => o.kind === 'prop' || o.kind === 'npc')) {
      const to = _v.subVectors(o.pos, b.pos).setY(0);
      const d = to.length();
      if (d > range + o.radius) continue;
      to.normalize();
      if (to.dot(fwd) < arc) continue;
      const imp = to.clone().multiplyScalar(force).setY(force * lift);
      this.hitBody(o, imp, label);
      hits++;
    }
    if (g.boss) {
      const d = _v.subVectors(g.boss.pos, b.pos).setY(0);
      if (d.length() < range + g.boss.radius && d.normalize().dot(fwd) > 0) { g.boss.hit(force / 14 * this.power, b.pos, 'attack'); hits++; }
    }
    return hits;
  }

  shockwave(radius, force, label) {
    const g = this.game;
    const b = this.body;
    g.fx.burst(b.pos.clone().setY(0.3), 'ring', 24);
    let hits = 0;
    for (const o of g.physics.query(b.pos, radius, (o) => o.kind === 'prop' || o.kind === 'npc')) {
      const to = _v.subVectors(o.pos, b.pos).setY(0);
      const d = Math.max(0.5, to.length());
      const imp = to.normalize().multiplyScalar(force * (1 - d / (radius + 1))).setY(force * 0.6);
      this.hitBody(o, imp, null);
      hits++;
    }
    if (g.boss && g.boss.pos.distanceTo(b.pos) < radius + g.boss.radius) g.boss.hit(1.2 * this.power, b.pos, 'attack');
    if (hits && label) g.addChaos(100 + hits * 40, label, b.pos, true);
    return hits;
  }

  hitBody(o, imp, label) {
    const g = this.game;
    imp.multiplyScalar(this.power);
    if (o.kind === 'npc') {
      const npc = o.data.npc;
      if (!npc || npc.removed) return;
      if (npc.follow) return;
      npc.knock(imp.clone().divideScalar(1.2).setY(Math.max(5, imp.y)), 8);
      audio.sfx('hey', { pitch: 0.9 + Math.random() * 0.4 });
      g.addChaos(250, label || g.rng.pick(['Bonk!', 'Yeet!', 'Human bowling!', 'Sorry not sorry!', 'Flattened!']), o.pos, true);
      if (npc.catcher) npc.stun = 2.5;
      return;
    }
    o.impulse(imp.multiplyScalar(o.mass * 0.6 + 0.4));
    o.spin.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
    o.lastHit = g.time;
    const elevated = o.pos.y > 1.3;
    const pts = (o.data.points || 25) * (elevated ? 3 : 1);
    g.addChaos(pts, elevated && (this.id === 'cat' || this.id === 'kitten') ? 'Off the table!' : label, o.pos, !!label || elevated);
    if (o.data.explosive) setTimeout(() => g.explode(o), 350);
  }

  // knock stuff over while dashing / rolling / ragdolling
  knockAround(force) {
    if (force < 5) return;
    const g = this.game;
    const b = this.body;
    for (const o of g.physics.query(b.pos, b.radius + 0.5, (o) => o.kind === 'prop' || o.kind === 'npc')) {
      if (o.kind === 'npc' && (o.data.npc.knocked > 0 || o.data.npc.follow)) continue;
      if (o.kind === 'prop' && g.time - o.lastHit < 0.4) continue;
      const imp = _v.subVectors(o.pos, b.pos).setY(0).normalize().multiplyScalar(force).setY(force * 0.5);
      this.hitBody(o, imp.clone(), null);
    }
  }

  // ---- attack: each pet's basic move ----
  attack() {
    const g = this.game;
    const id = this.id;
    this.model.state.attack = 1;
    this.attackCd = 0.45;
    if (this.held) { this.throwHeld(); return; }
    switch (id) {
      case 'goat': audio.sfx('whoosh', { pitch: 0.9 }); if (this.strike(2.3 * this.scale, 16, 0.3, 0.55, 'HEADBUTT!')) { audio.sfx('bonk'); g.fx.addShake(0.25); } break;
      case 'sheep': audio.sfx('boing', { pitch: 1.3 }); this.shockwave(2.2 * this.scale, 11, null); g.fx.burst(this.body.pos.clone().setY(0.6), 'wool', 10); break;
      case 'cat': audio.sfx('whoosh', { pitch: 1.6 }); if (this.strike(1.9 * this.scale, 11, 0.2, 0.9, null)) audio.sfx('bonk', { pitch: 1.4 }); break;
      case 'kitten': audio.sfx('whoosh', { pitch: 2 }); if (this.strike(1.4 * this.scale, 8, 0.2, 0.9, null)) audio.sfx('bonk', { pitch: 1.8 }); break;
      case 'dog': {
        audio.sfx('bark');
        this.body.vel.addScaledVector(this.forward(), 9);
        this.body.vel.y = Math.max(this.body.vel.y, 3);
        if (this.strike(2 * this.scale, 14, 0.3, 0.5, 'TACKLE!')) audio.sfx('bonk');
        break;
      }
      case 'puppy': {
        audio.sfx('yip', { pitch: 1.2 });
        this.body.vel.addScaledVector(this.forward(), 6);
        this.body.vel.y = Math.max(this.body.vel.y, 5);
        this.strike(1.6 * this.scale, 9, 0.3, 0.6, null);
        break;
      }
      case 'frog': {
        // tongue lash: long range, pulls things in
        this.lickT = 0.35;
        this.lickLen = 1;
        audio.sfx('whoosh', { pitch: 2.2 });
        const range = this.def.grabRange * this.scale;
        const fwd = this.forward();
        let best = null, bd = Infinity;
        for (const o of g.physics.query(this.body.pos, range, (o) => o.kind === 'prop' || o.kind === 'npc')) {
          const to = _v.subVectors(o.pos, this.body.pos).setY(0);
          const d = to.length();
          if (to.normalize().dot(fwd) < 0.75) continue;
          if (d < bd) { bd = d; best = o; }
        }
        this.lickLen = best ? bd / 1.0 : range * 0.7;
        if (best) {
          if (best.kind === 'prop') { best.impulse(_v.subVectors(this.body.pos, best.pos).setY(0).normalize().multiplyScalar(best.mass * 10).setY(best.mass * 6)); g.addChaos(40, 'Slurp!', best.pos, false); best.lastHit = g.time; }
          else this.hitBody(best, _v.subVectors(best.pos, this.body.pos).setY(0).normalize().multiplyScalar(7).setY(4), 'Tongue slap!');
        }
        if (g.boss && g.boss.pos.distanceTo(this.body.pos) < range + g.boss.radius) g.boss.hit(0.9 * this.power, this.body.pos, 'attack');
        break;
      }
    }
  }

  // is the frog's tongue reaching for this point right now?
  tongueReach(p) {
    if (this.id !== 'frog' || this.lickT <= 0) return false;
    const to = _v.subVectors(p, this.body.pos);
    const d = to.length();
    return d < this.def.grabRange * this.scale && to.setY(0).normalize().dot(this.forward()) > 0.7;
  }

  // ---- special abilities ----
  special() {
    const g = this.game;
    const cost = this.def.specialCost;
    if (this.specialT > 0) return;
    if (this.stamina < cost) { g.toast('Not enough stamina!'); audio.sfx('wrong'); return; }
    this.stamina -= cost;
    const b = this.body;
    switch (this.id) {
      case 'goat':
        this.specialKind = 'dash'; this.specialT = 0.7;
        b.vel.copy(this.forward().multiplyScalar(26 * Math.sqrt(this.scale))).setY(2);
        audio.sfx('bleat', { pitch: 0.8 }); audio.sfx('whoosh', { pitch: 0.6 });
        g.toast('ROCKET RAM!', 'big');
        break;
      case 'sheep':
        this.specialKind = 'roll'; this.specialT = 4.5;
        audio.sfx('baa', { pitch: 1.3 });
        g.toast('WOOL BALL ROLL!', 'big');
        break;
      case 'cat':
        this.specialKind = 'pounce'; this.specialT = 1.2;
        b.vel.copy(this.forward().multiplyScalar(16)).setY(11 * g.jumpScale);
        this.grounded = false;
        audio.sfx('meow', { pitch: 0.8 });
        break;
      case 'kitten': {
        this.specialT = 0.5;
        audio.sfx('meow', { pitch: 2.2 }); audio.sfx('aww');
        g.fx.burst(b.pos.clone().setY(0.8), 'hearts', 30);
        let n = 0;
        for (const npc of g.npcs) if (!npc.isAnimal && npc.pos.distanceTo(b.pos) < 16) { npc.awww = 4.5; npc.say(g.rng.pick(['AWWWWW!', 'I can\'t… it\'s too cute…', '*melts*', 'My heart!']), 3); n++; }
        if (g.boss && g.boss.pos.distanceTo(b.pos) < 20) { g.boss.state = 'stunned'; g.boss.stun = 3; g.toast('Even the machine says "aww". Attack!', 'big'); }
        g.addChaos(100 + n * 80, 'CUTE OVERLOAD!', b.pos, true);
        break;
      }
      case 'dog':
        this.specialT = 0.5;
        audio.sfx('bark', { pitch: 0.6, vol: 1.4 });
        g.fx.addShake(0.6);
        this.shockwave(9 * this.scale, 20, 'MEGA BARK!');
        for (const npc of g.npcs) if (!npc.isAnimal && npc.pos.distanceTo(b.pos) < 12 && npc.catcher) npc.stun = 3;
        if (g.boss && g.boss.state === 'charge') { g.boss.state = 'stunned'; g.boss.stun = 2; }
        break;
      case 'puppy':
        this.specialKind = 'zoomies'; this.specialT = 4.5;
        audio.sfx('yip', { pitch: 1.6 });
        g.toast('ZOOMIES!', 'big');
        break;
      case 'frog':
        this.specialT = 0.3;
        b.vel.y = this.def.jump * 1.9 * Math.sqrt(this.scale) * g.jumpScale;
        this.grounded = false;
        this.slamPending = true;
        audio.sfx('ribbit', { pitch: 0.7 }); audio.sfx('boing', { pitch: 0.5 });
        break;
    }
  }

  updateSpecial(dt) {
    if (this.specialT <= 0) return;
    this.specialT -= dt;
    const k = this.specialKind;
    if (k === 'dash' || k === 'roll' || k === 'zoomies' || k === 'pounce') {
      this.knockAround(k === 'dash' ? 22 : k === 'pounce' ? 12 : 15);
      if (this.game.boss && this.game.boss.pos.distanceTo(this.body.pos) < this.game.boss.radius + this.body.radius + 0.3 && this.game.time - (this.lastBossBump || 0) > 0.6) {
        this.lastBossBump = this.game.time;
        this.game.boss.hit(k === 'dash' ? 2 * this.power : 1.2 * this.power, this.body.pos, 'attack');
        this.body.vel.multiplyScalar(-0.6).setY(6);
      }
      if (Math.random() < dt * 30) this.game.fx.burst(this.body.pos.clone().setY(0.3), k === 'roll' ? 'wool' : 'dust', 1);
    }
    if (this.specialT <= 0) this.specialKind = null;
  }

  // ---- lick / grab / throw ----
  grab() {
    const g = this.game;
    if (this.held) { this.throwHeld(0.4); return; }
    const range = (this.id === 'frog' ? this.def.grabRange : this.def.grabRange) * this.scale;
    const fwd = this.forward();
    let best = null, bd = Infinity;
    for (const o of g.physics.query(this.body.pos, range, (o) => o.kind === 'prop' && !o.removed)) {
      if (o.radius > 1.3 * this.scale + 0.3) continue;
      const to = _v.subVectors(o.pos, this.body.pos);
      const d = to.length();
      if (to.setY(0).normalize().dot(fwd) < 0.3) continue;
      if (d < bd) { bd = d; best = o; }
    }
    this.lickT = 0.3;
    this.lickLen = best ? bd : 1;
    if (!best) { audio.sfx('whoosh', { pitch: 2 }); return; }
    best.held = true;
    best.wake();
    best.data.upright = true;
    this.held = best;
    audio.sfx('chomp', { pitch: 1.4 });
    g.addChaos(20, 'Lick!', best.pos, false);
  }
  throwHeld(f = 1) {
    const o = this.held;
    if (!o) return;
    this.held = null;
    o.held = false;
    o.data.upright = false;
    o.lastHit = this.game.time;
    o.vel.copy(this.forward().multiplyScalar(18 * f * this.power / Math.sqrt(o.mass))).setY(7 * f + 2);
    o.vel.add(this.body.vel);
    o.spin.set(8, 2, 1);
    o.wake();
    o.data.thrown = this.game.time;
    audio.sfx('whoosh');
  }
  drop() { if (this.held) { this.held.held = false; this.held.data.upright = false; this.held.wake(); this.held = null; } }

  trick() {
    if (this.trickCd > 0 || !this.grounded) return;
    const g = this.game;
    this.trickCd = 1.2;
    this.model.state.trick = 1.2;
    this.model.state.trickKind = g.rng.int(0, 2);
    audio.sfx(this.def.voice, { pitch: this.def.pitch * (1 + Math.random() * 0.3) });
    g.fx.burst(this.body.pos.clone().setY(1), 'sparkle', 10);
    g.onTrick();
  }

  carry(mesh) {
    if (this.carrying) this.game.scene.remove(this.carrying);
    this.carrying = mesh;
    if (mesh) this.game.scene.add(mesh);
  }

  candyRush(sec) { this.rush = sec; this.stamina = this.maxStamina; }

  netted(sec) { this.net = Math.max(this.net, sec); }
}
