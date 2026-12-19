// Player settings (keys, look, sound, graphics) and progress, in localStorage.

const KEY = 'petemulator.settings.v1';
const PROGRESS = 'petemulator.progress.v1';

export const ACTIONS = [
  ['forward', 'Move forward'], ['back', 'Move back'], ['left', 'Move left'], ['right', 'Move right'],
  ['jump', 'Jump'], ['sprint', 'Sprint'], ['attack', 'Attack (headbutt, bark…)'], ['special', 'Special ability'],
  ['interact', 'Talk / interact'], ['grab', 'Lick / grab / throw'], ['trick', 'Do a cute trick'],
  ['ragdoll', 'Ragdoll flop'], ['camera', 'Switch camera (FPV / follow)'], ['pause', 'Pause'],
  ['answer1', 'Quiz answer 1'], ['answer2', 'Quiz answer 2'], ['answer3', 'Quiz answer 3'], ['answer4', 'Quiz answer 4'],
];

export const DEFAULT_KEYS = {
  forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  jump: ['Space'], sprint: ['ShiftLeft', 'ShiftRight'], attack: ['KeyJ', 'Mouse0'], special: ['KeyQ', 'Mouse2'],
  interact: ['KeyE'], grab: ['KeyF'], trick: ['KeyT'], ragdoll: ['KeyR'], camera: ['KeyV'], pause: ['KeyP', 'Escape'],
  answer1: ['Digit1'], answer2: ['Digit2'], answer3: ['Digit3'], answer4: ['Digit4'],
};

export const THEMES = [
  ['sunny', 'Sunny Meadow'], ['midnight', 'Midnight Snack'], ['bubblegum', 'Bubblegum'],
  ['retro', 'Retro Terminal'], ['carrot', 'Carrot Cake'], ['contrast', 'High Contrast'],
];

export const FUR_TINTS = [
  ['natural', 'Natural'], ['gold', 'Golden'], ['choc', 'Chocolate'], ['midnight', 'Midnight'],
  ['pink', 'Bubblegum pink'], ['mint', 'Mint'], ['rainbow', 'Disco rainbow'],
];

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
  const map = {
    Space: 'Space', ShiftLeft: 'L-Shift', ShiftRight: 'R-Shift', ControlLeft: 'L-Ctrl', ControlRight: 'R-Ctrl',
    AltLeft: 'L-Alt', AltRight: 'R-Alt', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
    Escape: 'Esc', Enter: 'Enter', Tab: 'Tab', Backspace: '⌫', Mouse0: 'Left click', Mouse1: 'Middle click', Mouse2: 'Right click',
  };
  if (map[code]) return map[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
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

const RANKS = [
  [0, 'Fresh Hatchling'], [500, 'Lawn Menace'], [1500, 'Garden Gremlin'], [3500, 'Neighbourhood Legend'],
  [7000, 'Certified Chaos Agent'], [12000, 'Supreme Snack Bandit'], [20000, 'Mythical Floof'], [32000, 'G.O.A.T.'],
];
export function rankFor(xp) {
  let r = RANKS[0][1];
  for (const [min, name] of RANKS) if (xp >= min) r = name;
  return r;
}
