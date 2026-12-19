// A small, forgiving physics engine made for slapstick: spheres (every
// loose prop, the pet, the people) against static boxes and against each
// other, with gravity, bounce, friction and a little spin for show.

import * as THREE from '../vendor/three.module.min.js';

const CELL = 8;
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _axis = new THREE.Vector3();

export class Body {
  constructor(opt) {
    this.pos = opt.pos ? opt.pos.clone() : new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.spin = new THREE.Vector3();
    this.radius = opt.radius ?? 0.5;
    this.mass = opt.mass ?? 1;
    this.restitution = opt.restitution ?? 0.35;
    this.friction = opt.friction ?? 4;
    this.mesh = opt.mesh || null;
    this.kind = opt.kind || 'prop';
    this.data = opt.data || {};
    this.offsetY = opt.offsetY ?? 0; // mesh origin relative to the sphere centre
    this.onGround = false;
    this.sleeping = !!opt.sleeping;
    this.sleepTime = 0;
    this.dynamic = opt.dynamic ?? true;
    this.gravity = opt.gravity ?? 1;
    this.held = false;
    this.removed = false;
    this.lastHit = 0;
    this.collidesBodies = opt.collidesBodies ?? true;
  }
  wake() { this.sleeping = false; this.sleepTime = 0; }
  impulse(v) { this.vel.addScaledVector(v, 1 / this.mass); this.wake(); }
}

export class Physics {
  constructor() {
    this.statics = [];
    this.grid = new Map();
    this.bodies = [];
    this.water = [];
    this.gravity = 22;
    this.bounciness = 1;
    this.slippery = 1;
    this.onImpact = null; // (body, speed, normal)
    this.bounds = 120;
  }

  clear() {
    this.statics.length = 0;
    this.grid.clear();
    this.bodies.length = 0;
    this.water.length = 0;
  }

  addBox(minX, minY, minZ, maxX, maxY, maxZ, tag = null) {
    const b = { minX, minY, minZ, maxX, maxY, maxZ, tag };
    this.statics.push(b);
    for (let gx = Math.floor(minX / CELL); gx <= Math.floor(maxX / CELL); gx++) {
      for (let gz = Math.floor(minZ / CELL); gz <= Math.floor(maxZ / CELL); gz++) {
        const k = gx * 10007 + gz;
        let list = this.grid.get(k);
        if (!list) this.grid.set(k, (list = []));
        list.push(b);
      }
    }
    return b;
  }

  // box from centre and size, optionally rotated by 0/90 degrees
  addBoxCentered(x, y, z, sx, sy, sz, tag) {
    return this.addBox(x - sx / 2, y - sy / 2, z - sz / 2, x + sx / 2, y + sy / 2, z + sz / 2, tag);
  }

  addWater(minX, minZ, maxX, maxZ, level = -0.2) { this.water.push({ minX, minZ, maxX, maxZ, level }); }

  inWater(p) {
    for (const w of this.water) if (p.x > w.minX && p.x < w.maxX && p.z > w.minZ && p.z < w.maxZ) return w;
    return null;
  }

  add(body) { this.bodies.push(body); return body; }
  remove(body) { body.removed = true; }

  nearStatics(p, r) {
    const out = new Set();
    for (let gx = Math.floor((p.x - r) / CELL); gx <= Math.floor((p.x + r) / CELL); gx++) {
      for (let gz = Math.floor((p.z - r) / CELL); gz <= Math.floor((p.z + r) / CELL); gz++) {
        const list = this.grid.get(gx * 10007 + gz);
        if (list) for (const b of list) out.add(b);
      }
    }
    return out;
  }

  // Push a sphere out of the ground and the static boxes. Returns info about
  // the contact so callers can detect landing, walls and hard impacts.
  collideSphere(pos, vel, radius, restitution = 0.2, friction = 0, dt = 0) {
    const res = { ground: false, wall: false, hitSpeed: 0, normal: null, ceiling: false, groundTag: null, wallTag: null };
    const floor = this.inWater(pos) ? -1.2 : 0;
    if (pos.y - radius < floor) {
      pos.y = floor + radius;
      if (vel.y < 0) {
        res.hitSpeed = Math.max(res.hitSpeed, -vel.y);
        vel.y = -vel.y * restitution * this.bounciness;
        if (vel.y < 1.5) vel.y = 0;
      }
      res.ground = true;
    }
    for (const b of this.nearStatics(pos, radius)) {
      const cx = Math.max(b.minX, Math.min(pos.x, b.maxX));
      const cy = Math.max(b.minY, Math.min(pos.y, b.maxY));
      const cz = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
      let dx = pos.x - cx, dy = pos.y - cy, dz = pos.z - cz;
      let d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= radius * radius) continue;
      let d = Math.sqrt(d2);
      if (d < 1e-5) {
        // centre inside the box: push out along the smallest axis
        const pen = [pos.x - b.minX, b.maxX - pos.x, pos.y - b.minY, b.maxY - pos.y, pos.z - b.minZ, b.maxZ - pos.z];
        let mi = 0;
        for (let i = 1; i < 6; i++) if (pen[i] < pen[mi]) mi = i;
        dx = dy = dz = 0;
        if (mi === 0) dx = -1; else if (mi === 1) dx = 1; else if (mi === 2) dy = -1; else if (mi === 3) dy = 1; else if (mi === 4) dz = -1; else dz = 1;
        d = 0;
        const push = pen[mi] + radius;
        pos.x += dx * push; pos.y += dy * push; pos.z += dz * push;
      } else {
        dx /= d; dy /= d; dz /= d;
        const push = radius - d;
        pos.x += dx * push; pos.y += dy * push; pos.z += dz * push;
      }
      const vn = vel.x * dx + vel.y * dy + vel.z * dz;
      if (vn < 0) {
        res.hitSpeed = Math.max(res.hitSpeed, -vn);
        const k = (1 + restitution * this.bounciness) * vn;
        vel.x -= k * dx; vel.y -= k * dy; vel.z -= k * dz;
      }
      if (dy > 0.6) { res.ground = true; if (b.tag) res.groundTag = b.tag; }
      else if (dy < -0.6) res.ceiling = true;
      else { res.wall = true; res.normal = new THREE.Vector3(dx, dy, dz); if (b.tag) res.wallTag = b.tag; }
    }
    if (res.ground && friction && dt) {
      const f = Math.exp(-friction * dt / this.slippery);
      vel.x *= f; vel.z *= f;
    }
    // world edge: a soft invisible fence
    const B = this.bounds;
    if (Math.abs(pos.x) > B) { pos.x = Math.sign(pos.x) * B; vel.x *= -0.5; res.wall = true; }
    if (Math.abs(pos.z) > B) { pos.z = Math.sign(pos.z) * B; vel.z *= -0.5; res.wall = true; }
    return res;
  }

  step(dt) {
    const bodies = this.bodies;
    for (let i = bodies.length - 1; i >= 0; i--) if (bodies[i].removed) bodies.splice(i, 1);
    for (const b of bodies) {
      if (!b.dynamic || b.sleeping || b.held) continue;
      const w = this.inWater(b.pos);
      b.vel.y -= this.gravity * b.gravity * dt;
      if (w && b.pos.y < w.level) { b.vel.y += this.gravity * 1.4 * dt; b.vel.multiplyScalar(Math.exp(-2 * dt)); }
      b.pos.addScaledVector(b.vel, dt);
      const r = this.collideSphere(b.pos, b.vel, b.radius, b.restitution, b.friction, dt);
      b.onGround = r.ground;
      if (r.hitSpeed > 4 && this.onImpact) this.onImpact(b, r.hitSpeed);
      if (b.onGround) {
        // roll: spin follows horizontal velocity
        b.spin.set(b.vel.z, 0, -b.vel.x).multiplyScalar(1 / Math.max(0.2, b.radius));
      } else b.spin.multiplyScalar(Math.exp(-0.3 * dt));
      const speed = b.vel.lengthSq();
      if (b.onGround && speed < 0.05) {
        b.sleepTime += dt;
        if (b.sleepTime > 0.6) { b.sleeping = true; b.vel.set(0, 0, 0); b.spin.set(0, 0, 0); }
      } else b.sleepTime = 0;
    }
    // body vs body (spatial hash on the fly)
    const hash = new Map();
    for (const b of bodies) {
      if (!b.collidesBodies || b.held) continue;
      const k = Math.floor(b.pos.x / 4) * 7919 + Math.floor(b.pos.z / 4);
      let l = hash.get(k);
      if (!l) hash.set(k, (l = []));
      l.push(b);
    }
    for (const b of bodies) {
      if (!b.collidesBodies || b.held || b.sleeping) continue;
      const bx = Math.floor(b.pos.x / 4), bz = Math.floor(b.pos.z / 4);
      for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
        const l = hash.get((bx + ox) * 7919 + (bz + oz));
        if (!l) continue;
        for (const o of l) {
          if (o === b) continue;
          if (!o.sleeping && o.id !== undefined && o.id < b.id) continue;
          this.resolvePair(b, o);
        }
      }
    }
    for (const b of bodies) {
      if (!b.mesh || b.sleeping) continue;
      b.mesh.position.set(b.pos.x, b.pos.y + b.offsetY, b.pos.z);
      const sl = b.spin.length();
      if (sl > 1e-3 && !b.data.upright) {
        _axis.copy(b.spin).divideScalar(sl);
        _q.setFromAxisAngle(_axis, sl * dt);
        b.mesh.quaternion.premultiply(_q);
      }
    }
  }

  resolvePair(a, b) {
    _v.subVectors(b.pos, a.pos);
    const r = a.radius + b.radius;
    const d2 = _v.lengthSq();
    if (d2 >= r * r || d2 < 1e-8) return;
    const d = Math.sqrt(d2);
    _v.divideScalar(d);
    const pen = r - d;
    const ia = a.dynamic && !a.held ? 1 / a.mass : 0;
    const ib = b.dynamic && !b.held ? 1 / b.mass : 0;
    const it = ia + ib;
    if (it === 0) return;
    a.pos.addScaledVector(_v, -pen * (ia / it));
    b.pos.addScaledVector(_v, pen * (ib / it));
    const rv = (b.vel.x - a.vel.x) * _v.x + (b.vel.y - a.vel.y) * _v.y + (b.vel.z - a.vel.z) * _v.z;
    if (rv < 0) {
      const j = (-(1 + 0.3) * rv) / it;
      a.vel.addScaledVector(_v, -j * ia);
      b.vel.addScaledVector(_v, j * ib);
      if (-rv > 2.5) { a.wake(); b.wake(); }
      if (-rv > 6 && this.onImpact) this.onImpact(b, -rv, a);
    }
  }

  query(pos, radius, filter) {
    const out = [];
    for (const b of this.bodies) {
      if (b.removed) continue;
      if (filter && !filter(b)) continue;
      if (b.pos.distanceToSquared(pos) < (radius + b.radius) ** 2) out.push(b);
    }
    return out;
  }

  // a cheap ray march against statics, used by the follow camera
  rayFree(from, to, radius = 0.25) {
    const steps = 12;
    const p = new THREE.Vector3();
    for (let i = 1; i <= steps; i++) {
      p.lerpVectors(from, to, i / steps);
      for (const b of this.nearStatics(p, radius)) {
        if (p.x > b.minX - radius && p.x < b.maxX + radius && p.y > b.minY - radius && p.y < b.maxY + radius && p.z > b.minZ - radius && p.z < b.maxZ + radius) {
          return (i - 1) / steps;
        }
      }
    }
    return 1;
  }
}

let nextId = 1;
export function makeBody(opt) { const b = new Body(opt); b.id = nextId++; return b; }
