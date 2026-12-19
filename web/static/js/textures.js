// Procedural canvas textures: nothing is downloaded, everything is painted
// at start-up (and cached).

import * as THREE from '../vendor/three.module.min.js';
import { rng } from './util.js';

const cache = new Map();
let anisotropy = 4;
export function setAnisotropy(a) { anisotropy = a; }

function make(key, size, paint, { repeat = 1, srgb = true } = {}) {
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  paint(g, size, rng(key.length * 977 + size));
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = anisotropy;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, t);
  return t;
}

function speckle(g, s, r, colors, n, rmin, rmax, alpha = 1) {
  g.globalAlpha = alpha;
  for (let i = 0; i < n; i++) {
    g.fillStyle = r.pick(colors);
    const x = r() * s, y = r() * s, rad = r.range(rmin, rmax);
    g.beginPath();
    g.arc(x, y, rad, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}

export const tex = {
  grass: (tint = '#5fae3c') => make('grass' + tint, 512, (g, s, r) => {
    g.fillStyle = tint; g.fillRect(0, 0, s, s);
    speckle(g, s, r, ['#4f9a30', '#6fbf48', '#7ccf52', '#3f8a2a', '#8fd660'], 2600, 1, 5, 0.5);
    g.lineWidth = 1.2;
    for (let i = 0; i < 2600; i++) {
      const x = r() * s, y = r() * s;
      g.strokeStyle = r.pick(['#3d7f25', '#86d35a', '#5aa83a', '#a3e070']);
      g.globalAlpha = 0.55;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + r.range(-2, 2), y - r.range(3, 8)); g.stroke();
    }
    g.globalAlpha = 1;
  }),
  dirt: () => make('dirt', 256, (g, s, r) => {
    g.fillStyle = '#a77b4f'; g.fillRect(0, 0, s, s);
    speckle(g, s, r, ['#8c6340', '#b98d5f', '#7a5536', '#c9a070'], 1400, 1, 4, 0.6);
  }),
  asphalt: () => make('asphalt', 256, (g, s, r) => {
    g.fillStyle = '#4a4d55'; g.fillRect(0, 0, s, s);
    speckle(g, s, r, ['#3e4048', '#5a5d66', '#666a73', '#33353b'], 3000, 0.5, 1.8, 0.7);
  }),
  sidewalk: () => make('sidewalk', 256, (g, s, r) => {
    g.fillStyle = '#c9c6be'; g.fillRect(0, 0, s, s);
    speckle(g, s, r, ['#bdb9b0', '#d6d3cb', '#b0aca3'], 1500, 0.5, 2, 0.6);
    g.strokeStyle = '#9d998f'; g.lineWidth = 3;
    g.strokeRect(0, 0, s, s);
  }),
  brick: (base = '#b5523b') => make('brick' + base, 256, (g, s, r) => {
    g.fillStyle = '#d8cfc0'; g.fillRect(0, 0, s, s);
    const bh = s / 8, bw = s / 4;
    for (let row = 0; row < 8; row++) {
      for (let col = -1; col < 5; col++) {
        const x = col * bw + (row % 2 ? bw / 2 : 0);
        const c = new THREE.Color(base).offsetHSL(r.range(-0.02, 0.02), r.range(-0.1, 0.05), r.range(-0.08, 0.06));
        g.fillStyle = '#' + c.getHexString();
        g.fillRect(x + 2, row * bh + 2, bw - 4, bh - 4);
      }
    }
    speckle(g, s, r, ['#000'], 400, 0.5, 1.5, 0.12);
  }),
  siding: (base = '#f2e6c9') => make('siding' + base, 256, (g, s, r) => {
    g.fillStyle = base; g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += s / 10) {
      const grd = g.createLinearGradient(0, y, 0, y + s / 10);
      grd.addColorStop(0, 'rgba(255,255,255,0.15)'); grd.addColorStop(0.85, 'rgba(0,0,0,0.0)'); grd.addColorStop(1, 'rgba(0,0,0,0.22)');
      g.fillStyle = grd; g.fillRect(0, y, s, s / 10);
    }
    speckle(g, s, r, ['#000'], 300, 0.5, 1.2, 0.05);
  }),
  roof: (base = '#8a3b2e') => make('roof' + base, 256, (g, s, r) => {
    g.fillStyle = base; g.fillRect(0, 0, s, s);
    const rows = 8, w = s / 6;
    for (let row = 0; row < rows; row++) {
      for (let col = -1; col < 7; col++) {
        const x = col * w + (row % 2 ? w / 2 : 0), y = row * (s / rows);
        const c = new THREE.Color(base).offsetHSL(0, 0, r.range(-0.07, 0.05));
        g.fillStyle = '#' + c.getHexString();
        g.beginPath(); g.roundRect(x + 1, y + 1, w - 2, s / rows - 1, [0, 0, 6, 6]); g.fill();
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + 1, y + s / rows - 3, w - 2, 2);
      }
    }
  }),
  wood: (base = '#9b6b3d') => make('wood' + base, 256, (g, s, r) => {
    g.fillStyle = base; g.fillRect(0, 0, s, s);
    const planks = 4;
    for (let p = 0; p < planks; p++) {
      const x0 = (p * s) / planks;
      const c = new THREE.Color(base).offsetHSL(0, 0, r.range(-0.06, 0.06));
      g.fillStyle = '#' + c.getHexString(); g.fillRect(x0, 0, s / planks, s);
      g.strokeStyle = 'rgba(60,30,10,0.35)'; g.lineWidth = 1;
      for (let i = 0; i < 9; i++) {
        g.beginPath();
        const xx = x0 + r() * (s / planks);
        g.moveTo(xx, 0);
        for (let y = 0; y <= s; y += 16) g.lineTo(xx + Math.sin(y * 0.05 + i) * 3, y);
        g.stroke();
      }
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x0, 0, 2, s);
    }
  }),
  fur: (base, pattern = 'plain', seed = 1) => make(`fur${base}${pattern}${seed}`, 256, (g, s, r) => {
    const col = new THREE.Color(base);
    g.fillStyle = base; g.fillRect(0, 0, s, s);
    if (pattern === 'tabby') {
      g.fillStyle = '#' + col.clone().offsetHSL(0, 0.05, -0.18).getHexString();
      for (let i = 0; i < 9; i++) {
        const y = (i / 9) * s;
        g.beginPath();
        g.moveTo(0, y);
        for (let x = 0; x <= s; x += 16) g.lineTo(x, y + Math.sin(x * 0.04 + i) * 6);
        g.lineTo(s, y + 10); g.lineTo(0, y + 10); g.fill();
      }
    } else if (pattern === 'spots') {
      speckle(g, s, r, ['#1d1d1f', '#2a2622'], 22, 7, 16, 0.95);
    } else if (pattern === 'patches') {
      speckle(g, s, r, ['#' + col.clone().offsetHSL(0, 0, -0.32).getHexString()], 7, 22, 46, 0.9);
    } else if (pattern === 'frog') {
      speckle(g, s, r, ['#' + col.clone().offsetHSL(0, 0.1, -0.15).getHexString(), '#' + col.clone().offsetHSL(0.05, 0.1, 0.1).getHexString()], 60, 4, 12, 0.7);
    }
    // fur strands
    for (let i = 0; i < 3500; i++) {
      const x = r() * s, y = r() * s;
      const l = r.range(-0.1, 0.12);
      g.strokeStyle = '#' + col.clone().offsetHSL(0, 0, l).getHexString();
      g.globalAlpha = 0.35;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + r.range(-1.5, 1.5), y + r.range(2, 5)); g.stroke();
    }
    g.globalAlpha = 1;
  }),
  wool: () => make('wool', 256, (g, s, r) => {
    g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i++) {
      const x = r() * s, y = r() * s, rad = r.range(3, 9);
      const grd = g.createRadialGradient(x - rad * 0.3, y - rad * 0.3, 1, x, y, rad);
      grd.addColorStop(0, '#ffffff'); grd.addColorStop(1, 'rgba(200,195,185,0.6)');
      g.fillStyle = grd; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    }
  }),
  soft: () => make('soft', 128, (g, s) => {
    const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.4, 'rgba(255,255,255,0.6)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, s, s);
  }, { srgb: false }),
  star: () => make('star', 128, (g, s) => {
    g.translate(s / 2, s / 2); g.fillStyle = '#fff';
    g.beginPath();
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? s * 0.2 : s * 0.48; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    g.fill();
  }, { srgb: false }),
  cloud: () => make('cloud', 256, (g, s, r) => {
    for (let i = 0; i < 14; i++) {
      const x = s * r.range(0.25, 0.75), y = s * r.range(0.4, 0.62), rad = s * r.range(0.1, 0.22);
      const grd = g.createRadialGradient(x, y, 0, x, y, rad);
      grd.addColorStop(0, 'rgba(255,255,255,0.9)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    }
  }),
  water: () => make('water', 256, (g, s, r) => {
    g.fillStyle = '#3aa7d8'; g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2;
    for (let i = 0; i < 40; i++) { const x = r() * s, y = r() * s; g.beginPath(); g.arc(x, y, r.range(6, 20), 0.2, 1.4); g.stroke(); }
  }, { repeat: 1 }),
  stripes: (a = '#ff4d6d', b = '#ffffff') => make('stripes' + a + b, 128, (g, s) => {
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect((i * s) / 8, 0, s / 8, s); }
  }),
  checker: (a = '#222', b = '#eee') => make('checker' + a + b, 128, (g, s) => {
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? a : b; g.fillRect((x * s) / 8, (y * s) / 8, s / 8, s / 8); }
  }),
  windows: (lit = 0.3) => make('windows' + lit, 256, (g, s, r) => {
    g.fillStyle = '#6d7f94'; g.fillRect(0, 0, s, s);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
      g.fillStyle = r() < lit ? '#ffe9a8' : '#2c3e57';
      g.fillRect(x * 64 + 10, y * 32 + 6, 44, 20);
      g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x * 64 + 10, y * 32 + 6, 44, 5);
    }
  }),
};
