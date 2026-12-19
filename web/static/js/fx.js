// Visual effects: pooled particles (dust, stars, confetti, smoke, fire,
// feathers), floating score popups and speech bubbles drawn in the DOM,
// and camera shake.

import * as THREE from '../vendor/three.module.min.js';
import { tex } from './textures.js';
import { el } from './util.js';

const _p = new THREE.Vector3();

export class FX {
  constructor(game, layer) {
    this.game = game;
    this.layer = layer; // DOM overlay for popups and bubbles
    this.pool = [];
    this.live = [];
    this.popups = [];
    this.bubbles = new Map();
    this.shake = 0;
    const soft = tex.soft(), star = tex.star();
    for (let i = 0; i < 420; i++) {
      const mat = new THREE.SpriteMaterial({ map: i % 4 === 0 ? star : soft, transparent: true, depthWrite: false });
      const s = new THREE.Sprite(mat);
      s.visible = false;
      s.userData = { vel: new THREE.Vector3(), life: 0, max: 1, size: 1, grow: 0, grav: 0, spin: 0, drag: 0 };
      this.pool.push(s);
    }
    this.added = false;
  }

  attach(scene) {
    for (const s of this.pool) scene.add(s);
    for (const s of this.live) { s.visible = false; this.pool.push(s); }
    this.live = [];
  }

  clear() {
    for (const s of this.live) { s.visible = false; this.pool.push(s); }
    this.live.length = 0;
    for (const p of this.popups) p.el.remove();
    this.popups.length = 0;
    for (const b of this.bubbles.values()) b.el.remove();
    this.bubbles.clear();
    this.shake = 0;
  }

  spawn(pos, o) {
    const s = this.pool.pop() || this.live.shift();
    if (!s) return;
    const u = s.userData;
    s.position.copy(pos);
    u.vel.set(o.vx ?? 0, o.vy ?? 0, o.vz ?? 0);
    u.life = u.max = o.life ?? 1;
    u.size = o.size ?? 0.4;
    u.grow = o.grow ?? 0;
    u.grav = o.grav ?? 0;
    u.drag = o.drag ?? 1;
    u.fade = o.fade ?? true;
    s.material.color.set(o.color ?? '#ffffff');
    s.material.opacity = o.opacity ?? 1;
    s.material.blending = o.additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    s.material.rotation = Math.random() * 6.28;
    u.spin = o.spin ?? 0;
    s.scale.setScalar(u.size);
    s.visible = true;
    this.live.push(s);
  }

  burst(pos, kind, n = 12, extra = {}) {
    const r = Math.random;
    for (let i = 0; i < n; i++) {
      switch (kind) {
        case 'dust':
          this.spawn(_p.copy(pos).add(new THREE.Vector3((r() - 0.5) * 0.6, 0.1, (r() - 0.5) * 0.6)), { vx: (r() - 0.5) * 3, vy: r() * 1.5, vz: (r() - 0.5) * 3, life: 0.6 + r() * 0.4, size: 0.35 + r() * 0.3, grow: 1.2, color: '#d8c9a8', opacity: 0.7, drag: 3 });
          break;
        case 'stars':
          this.spawn(pos, { vx: (r() - 0.5) * 8, vy: 3 + r() * 5, vz: (r() - 0.5) * 8, life: 0.8, size: 0.35, grav: 12, color: ['#ffd23f', '#ffffff', '#ff8fab'][i % 3], additive: true, spin: 6 });
          break;
        case 'confetti':
          this.spawn(_p.copy(pos).add(new THREE.Vector3(0, 0.5, 0)), { vx: (r() - 0.5) * 10, vy: 6 + r() * 7, vz: (r() - 0.5) * 10, life: 1.8, size: 0.22, grav: 9, drag: 1.2, color: ['#ff006e', '#ffbe0b', '#3a86ff', '#8338ec', '#06d6a0'][i % 5], spin: 10 });
          break;
        case 'smoke':
          this.spawn(_p.copy(pos).add(new THREE.Vector3((r() - 0.5), r(), (r() - 0.5))), { vx: (r() - 0.5) * 2, vy: 1 + r() * 2, vz: (r() - 0.5) * 2, life: 1.6, size: 1.2, grow: 2.2, color: '#555', opacity: 0.6 });
          break;
        case 'fire':
          this.spawn(pos, { vx: (r() - 0.5) * 12, vy: r() * 10, vz: (r() - 0.5) * 12, life: 0.7, size: 1.4, grow: 1.5, color: ['#ffb703', '#fb8500', '#ff4d00'][i % 3], additive: true, drag: 4 });
          break;
        case 'hearts':
          this.spawn(_p.copy(pos).add(new THREE.Vector3((r() - 0.5), 0.5, (r() - 0.5))), { vx: (r() - 0.5), vy: 1.5 + r(), vz: (r() - 0.5), life: 1.4, size: 0.3, color: '#ff5d8f', additive: true });
          break;
        case 'sparkle':
          this.spawn(_p.copy(pos).add(new THREE.Vector3((r() - 0.5) * 1.2, r() * 1.2, (r() - 0.5) * 1.2)), { vy: 0.8, life: 0.7, size: 0.25, color: extra.color || '#fff7a8', additive: true, spin: 4 });
          break;
        case 'splash':
          this.spawn(pos, { vx: (r() - 0.5) * 5, vy: 4 + r() * 4, vz: (r() - 0.5) * 5, life: 0.8, size: 0.3, grav: 14, color: '#bfe9ff', opacity: 0.8 });
          break;
        case 'wool':
          this.spawn(pos, { vx: (r() - 0.5) * 4, vy: 1 + r() * 3, vz: (r() - 0.5) * 4, life: 1.2, size: 0.3, grav: 2, color: '#ffffff', drag: 2 });
          break;
        case 'ring':
          { const a = (i / n) * Math.PI * 2; this.spawn(pos, { vx: Math.cos(a) * 14, vy: 0.5, vz: Math.sin(a) * 14, life: 0.5, size: 0.8, grow: 1, color: extra.color || '#ffffff', opacity: 0.8, additive: true, drag: 3 }); }
          break;
      }
    }
  }

  explosion(pos, size = 1) {
    this.burst(pos, 'fire', Math.round(26 * size));
    this.burst(pos, 'smoke', Math.round(12 * size));
    this.burst(pos, 'stars', 10);
    this.addShake(0.6 * size);
  }

  addShake(a) { this.shake = Math.min(1.2, this.shake + a); }

  popup(pos, text, cls = '') {
    const e = el('div', { class: 'popup ' + cls, text });
    this.layer.append(e);
    this.popups.push({ el: e, pos: pos.clone().add(new THREE.Vector3(0, 1.2, 0)), life: 1.4 });
  }

  bubble(npc, text, dur) {
    let b = this.bubbles.get(npc);
    if (!b) {
      b = { el: el('div', { class: 'bubble' }), npc };
      this.layer.append(b.el);
      this.bubbles.set(npc, b);
    }
    b.el.textContent = text;
    b.life = dur;
    b.el.classList.remove('gone');
  }
  dropBubble(npc) {
    const b = this.bubbles.get(npc);
    if (b) { b.el.remove(); this.bubbles.delete(npc); }
  }

  update(dt, camera, w, h) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const s = this.live[i];
      const u = s.userData;
      u.life -= dt;
      if (u.life <= 0) { s.visible = false; this.live.splice(i, 1); this.pool.push(s); continue; }
      u.vel.y -= u.grav * dt;
      u.vel.multiplyScalar(Math.exp(-u.drag * dt));
      s.position.addScaledVector(u.vel, dt);
      const k = u.life / u.max;
      s.scale.setScalar(u.size * (1 + u.grow * (1 - k)));
      if (u.fade) s.material.opacity = Math.min(1, k * 1.6);
      s.material.rotation += u.spin * dt;
    }
    const project = (p) => {
      _p.copy(p).project(camera);
      return { x: (_p.x * 0.5 + 0.5) * w, y: (-_p.y * 0.5 + 0.5) * h, vis: _p.z < 1 && _p.z > -1 };
    };
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life -= dt;
      p.pos.y += dt * 1.2;
      if (p.life <= 0) { p.el.remove(); this.popups.splice(i, 1); continue; }
      const s = project(p.pos);
      p.el.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -50%) scale(${0.8 + Math.min(1, (1.4 - p.life) * 6) * 0.3})`;
      p.el.style.opacity = s.vis ? Math.min(1, p.life * 2) : 0;
    }
    for (const [npc, b] of this.bubbles) {
      b.life -= dt;
      if (b.life <= 0 || npc.removed) { b.el.classList.add('gone'); if (b.life < -1 || npc.removed) { b.el.remove(); this.bubbles.delete(npc); } continue; }
      const head = _p.set(npc.root.position.x, npc.root.position.y + (npc.isAnimal ? 1.4 : 2.25 * (npc.def.scale || 1)), npc.root.position.z);
      const dist = head.distanceTo(camera.position);
      const s = project(head);
      b.el.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -100%)`;
      b.el.style.opacity = s.vis && dist < 40 ? 1 : 0;
    }
    this.shake = Math.max(0, this.shake - dt * 2.2);
  }
}
