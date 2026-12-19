// Unified input: remappable keyboard + mouse, pointer lock look, touch
// joystick and buttons, and the Gamepad API. The game reads actions, never keys.

import { settings } from './settings.js';
import { clamp } from './util.js';

const PAD_BUTTONS = {
  jump: [0], attack: [1], special: [2], interact: [3], grab: [4], sprint: [5, 7], trick: [6],
  camera: [8], pause: [9], ragdoll: [10], answer1: [12], answer2: [15], answer3: [13], answer4: [14],
};

class Input {
  constructor() {
    this.held = new Set(); // codes
    this.edges = new Set(); // actions pressed since last frame
    this.touchHeld = new Set();
    this.padHeld = new Set();
    this.lookX = 0;
    this.lookY = 0;
    this.touchMove = { x: 0, y: 0 };
    this.padMove = { x: 0, y: 0 };
    this.enabled = false;
    this.capture = null; // rebinding callback
    this.locked = false;
    this.canvas = null;
    this.lastPadButtons = [];
    this.usingPad = false;
    this.usingTouch = matchMedia('(pointer: coarse)').matches;
    this.dragLook = null;

    addEventListener('keydown', (e) => this.onKey(e, true), true);
    addEventListener('keyup', (e) => this.onKey(e, false), true);
    addEventListener('blur', () => this.releaseAll());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.releaseAll(); });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
    });
  }

  attach(canvas) {
    this.canvas = canvas;
    canvas.addEventListener('mousedown', (e) => {
      if (e.pointerType === 'touch') return;
      if (this.capture) return;
      if (this.enabled && !this.locked && settings.camera !== 'none') this.requestLock();
      this.onCode('Mouse' + e.button, true);
    });
    addEventListener('mouseup', (e) => this.onCode('Mouse' + e.button, false));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      if (this.locked) {
        this.lookX += e.movementX;
        this.lookY += e.movementY;
      } else if (this.dragLook) {
        this.lookX += e.clientX - this.dragLook.x;
        this.lookY += e.clientY - this.dragLook.y;
        this.dragLook = { x: e.clientX, y: e.clientY };
      }
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && !this.locked) this.dragLook = { x: e.clientX, y: e.clientY };
    });
    addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') this.dragLook = null; });
  }

  requestLock() {
    if (!this.canvas || this.usingTouch) return;
    try {
      const p = this.canvas.requestPointerLock?.({ unadjustedMovement: true });
      if (p && p.catch) p.catch(() => { try { this.canvas.requestPointerLock(); } catch { /* framed without permission: drag to look */ } });
    } catch { /* ignore */ }
  }
  releaseLock() { if (document.pointerLockElement) document.exitPointerLock?.(); }

  onKey(e, down) {
    if (this.capture && down) {
      e.preventDefault();
      e.stopPropagation();
      const cb = this.capture;
      this.capture = null;
      cb(e.code);
      return;
    }
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (this.onCode(e.code, down, e.repeat) && this.enabled) e.preventDefault();
  }

  onCode(code, down, repeat = false) {
    let mapped = false;
    if (down) {
      if (!this.held.has(code) && !repeat) {
        for (const [action, codes] of Object.entries(settings.keys)) {
          if (codes.includes(code)) { this.edges.add(action); mapped = true; }
        }
      }
      this.held.add(code);
    } else this.held.delete(code);
    for (const codes of Object.values(settings.keys)) if (codes.includes(code)) mapped = true;
    if (down) { this.usingPad = false; }
    return mapped;
  }

  releaseAll() {
    this.held.clear();
    this.touchHeld.clear();
    this.touchMove.x = this.touchMove.y = 0;
  }

  down(action) {
    if (this.touchHeld.has(action) || this.padHeld.has(action)) return true;
    const codes = settings.keys[action] || [];
    for (const c of codes) if (this.held.has(c)) return true;
    return false;
  }

  // edge-triggered: true once per press
  pressed(action) {
    if (this.edges.has(action)) { this.edges.delete(action); return true; }
    return false;
  }
  press(action) { this.edges.add(action); }
  clearEdges() { this.edges.clear(); }

  // movement in camera space: x = right, y = forward
  move() {
    let x = 0, y = 0;
    if (this.down('forward')) y += 1;
    if (this.down('back')) y -= 1;
    if (this.down('right')) x += 1;
    if (this.down('left')) x -= 1;
    x += this.touchMove.x + this.padMove.x;
    y += this.touchMove.y + this.padMove.y;
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return { x, y };
  }

  consumeLook() {
    const s = settings.sensitivity;
    const dx = this.lookX * 0.0024 * s;
    const dy = this.lookY * 0.0024 * s * (settings.invertY ? -1 : 1);
    this.lookX = 0;
    this.lookY = 0;
    return { dx, dy };
  }

  pollGamepad(dt) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let pad = null;
    for (const p of pads) if (p && p.connected) { pad = p; break; }
    this.padHeld.clear();
    this.padMove.x = this.padMove.y = 0;
    if (!pad) return;
    const dz = (v) => (Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82);
    const lx = dz(pad.axes[0] || 0), ly = dz(pad.axes[1] || 0);
    const rx = dz(pad.axes[2] || 0), ry = dz(pad.axes[3] || 0);
    this.padMove.x = lx;
    this.padMove.y = -ly;
    if (rx || ry) {
      this.lookX += rx * 900 * dt;
      this.lookY += ry * 650 * dt;
    }
    const buttons = pad.buttons.map((b) => b.pressed || b.value > 0.5);
    for (const [action, idx] of Object.entries(PAD_BUTTONS)) {
      for (const i of idx) {
        if (buttons[i]) {
          this.padHeld.add(action);
          if (!this.lastPadButtons[i]) { this.edges.add(action); this.usingPad = true; }
        }
      }
    }
    if (buttons[12] && !this.lastPadButtons[12]) this.edges.add('menuUp');
    if (buttons[13] && !this.lastPadButtons[13]) this.edges.add('menuDown');
    if (buttons[0] && !this.lastPadButtons[0]) this.edges.add('menuOk');
    if (buttons[1] && !this.lastPadButtons[1]) this.edges.add('menuBack');
    if (lx || ly || rx || ry) this.usingPad = true;
    this.lastPadButtons = buttons;
  }

  // ------------------------------------------------------------- touch --
  setupTouch(root) {
    const stick = root.querySelector('.touch-stick');
    const knob = root.querySelector('.touch-knob');
    let stickId = null, origin = null;
    const R = () => stick.getBoundingClientRect().width * 0.42;
    stick.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      stickId = e.pointerId;
      stick.setPointerCapture(e.pointerId);
      const r = stick.getBoundingClientRect();
      origin = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      moveStick(e);
    });
    const moveStick = (e) => {
      if (e.pointerId !== stickId) return;
      const r = R();
      let dx = e.clientX - origin.x, dy = e.clientY - origin.y;
      const len = Math.hypot(dx, dy);
      if (len > r) { dx *= r / len; dy *= r / len; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.touchMove.x = clamp(dx / r, -1, 1);
      this.touchMove.y = clamp(-dy / r, -1, 1);
      this.touchHeld.delete('sprint');
      if (Math.hypot(dx, dy) > r * 0.95) this.touchHeld.add('sprint');
    };
    stick.addEventListener('pointermove', moveStick);
    const endStick = (e) => {
      if (e.pointerId !== stickId) return;
      stickId = null;
      knob.style.transform = '';
      this.touchMove.x = this.touchMove.y = 0;
      this.touchHeld.delete('sprint');
    };
    stick.addEventListener('pointerup', endStick);
    stick.addEventListener('pointercancel', endStick);

    const look = root.querySelector('.touch-look');
    let lookId = null, last = null;
    look.addEventListener('pointerdown', (e) => {
      lookId = e.pointerId;
      last = { x: e.clientX, y: e.clientY };
      look.setPointerCapture(e.pointerId);
    });
    look.addEventListener('pointermove', (e) => {
      if (e.pointerId !== lookId) return;
      this.lookX += (e.clientX - last.x) * 1.6;
      this.lookY += (e.clientY - last.y) * 1.6;
      last = { x: e.clientX, y: e.clientY };
    });
    const endLook = (e) => { if (e.pointerId === lookId) lookId = null; };
    look.addEventListener('pointerup', endLook);
    look.addEventListener('pointercancel', endLook);

    for (const b of root.querySelectorAll('[data-touch]')) {
      const action = b.dataset.touch;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        b.setPointerCapture(e.pointerId);
        b.classList.add('on');
        this.touchHeld.add(action);
        this.edges.add(action);
        this.usingTouch = true;
      });
      const up = () => { b.classList.remove('on'); this.touchHeld.delete(action); };
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
    }
  }
}

export const input = new Input();
