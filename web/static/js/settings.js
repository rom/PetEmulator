// Player settings (keys, look, sound, graphics) and progress, in localStorage.

import { t, list } from './i18n.js';

const KEY = 'petemulator.settings.v1';
const PROGRESS = 'petemulator.progress.v1';

// the remappable actions; their labels are in the catalogue under actions.*
export const ACTION_IDS = [
  'forward', 'back', 'left', 'right', 'jump', 'sprint', 'attack', 'special', 'interact', 'grab', 'trick',
  'ragdoll', 'camera', 'pause', 'answer1', 'answer2', 'answer3', 'answer4',
];
export const actionLabel = (id) => t(`actions.${id}`);

export const DEFAULT_KEYS = {
  forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  jump: ['Space'], sprint: ['ShiftLeft', 'ShiftRight'], attack: ['KeyJ', 'Mouse0'], special: ['KeyQ', 'Mouse2'],
  interact: ['KeyE'], grab: ['KeyF'], trick: ['KeyT'], ragdoll: ['KeyR'], camera: ['KeyV'], pause: ['KeyP', 'Escape'],
  answer1: ['Digit1'], answer2: ['Digit2'], answer3: ['Digit3'], answer4: ['Digit4'],
};

export const THEME_IDS = ['sunny', 'midnight', 'bubblegum', 'retro', 'carrot', 'contrast'];
export const FUR_TINT_IDS = ['natural', 'gold', 'choc', 'midnight', 'pink', 'mint', 'rainbow'];

const DEFAULTS = {
  keys: DEFAULT_KEYS,
  theme: 'sunny',
  furTint: 'natural',
  musicVolume: 0.55,
  sfxVolume: 0.8,
  music: true,
  sfx: true,
  quality: 'auto', // low | medium | high | ultra | auto
  shadows: true,
  fov: 70,
  sensitivity: 1.0,
  invertY: false,
  camera: 'follow',
  cameraShake: true,
  showFps: false,
  uiScale: 1,
  minimap: true,
  touchControls: 'auto', // auto | on | off
  language: 'auto', // auto | en | sv
  name: '',
  difficulty: '',
  pet: '',
};

function load(key) {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
}
function save(key, v) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode */ }
}

export const settings = Object.assign(structuredClone(DEFAULTS), load(KEY) || {});
settings.keys = Object.assign(structuredClone(DEFAULT_KEYS), settings.keys || {});

const listeners = new Set();
export function onSettings(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function saveSettings() {
  save(KEY, settings);
  for (const fn of listeners) fn(settings);
}
export function resetSettings() {
  const keep = { name: settings.name, difficulty: settings.difficulty, pet: settings.pet };
  for (const k of Object.keys(settings)) delete settings[k];
  Object.assign(settings, structuredClone(DEFAULTS), keep);
  saveSettings();
}
export function applyServerDefaults(cfg) {
  const stored = load(KEY) || {};
  if (stored.music === undefined && typeof cfg.music === 'boolean') settings.music = cfg.music;
  if (stored.sfx === undefined && typeof cfg.sfx === 'boolean') settings.sfx = cfg.sfx;
  if (!stored.camera && cfg.defaultCamera) settings.camera = cfg.defaultCamera;
  if (!settings.difficulty) settings.difficulty = cfg.defaultDifficulty || 'normal';
  if (!settings.pet) settings.pet = cfg.defaultPet || 'goat';
}

export function keyLabel(code) {
  if (!code) return '—';
  const arrows = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backspace: '⌫' };
  if (arrows[code]) return arrows[code];
  const named = t(`keys.${code}`);
  if (named !== `keys.${code}`) return named;
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return t('keys.numpad', { k: code.slice(6) });
  return code;
}

// ---------------------------------------------------------------------------
// Progress: per pet, the highest level unlocked and the stats that grow with
// every level won (XP, stamina, strength).

export const BASE_STATS = { xp: 0, stamina: 100, strength: 10, wins: 0, unlocked: 1, best: 0 };

const progress = load(PROGRESS) || {};
export function petProgress(pet) {
  if (!progress[pet]) progress[pet] = structuredClone(BASE_STATS);
  return progress[pet];
}
export function saveProgress() { save(PROGRESS, progress); }

export function levelGains(level, diff) {
  // every won level makes the pet a bit stronger: more on later levels
  return {
    xp: Math.round((100 + level * 25) * diff.xpMult),
    stamina: 4 + Math.floor(level / 8),
    strength: 1 + Math.floor(level / 10),
  };
}

const RANK_XP = [0, 500, 1500, 3500, 7000, 12000, 20000, 32000];
export function rankFor(xp) {
  let r = 0;
  RANK_XP.forEach((min, i) => { if (xp >= min) r = i; });
  return list('ranks')[r] || '';
}
