// Difficulties, mutators and the 40 levels. Levels are generated from the
// level number and the chosen pet, so every animal gets its own flavour of
// adventure (and its own jokes) while the structure stays the same:
// four worlds of ten levels, a boss on every tenth, the megaboss on 40.

import { rng, hashStr, fmtNum } from './util.js';
import { t, list, localise } from './i18n.js';

export const DIFFICULTIES = [
  { id: 'super-easy', enemySpeed: 0.55, damage: 0.5, time: 2.0, hearts: 3, score: 0.5, bossHp: 0.5, xpMult: 0.6 },
  { id: 'easy', enemySpeed: 0.75, damage: 0.75, time: 1.5, hearts: 1, score: 0.75, bossHp: 0.75, xpMult: 0.8 },
  { id: 'normal', enemySpeed: 1, damage: 1, time: 1, hearts: 0, score: 1, bossHp: 1, xpMult: 1 },
  { id: 'hard', enemySpeed: 1.15, damage: 1.25, time: 0.85, hearts: 0, score: 1.5, bossHp: 1.3, xpMult: 1.25 },
  { id: 'super-hard', enemySpeed: 1.3, damage: 1.5, time: 0.72, hearts: -1, score: 2, bossHp: 1.6, xpMult: 1.5 },
  { id: 'insane', enemySpeed: 1.5, damage: 2, time: 0.6, hearts: -9, score: 3, bossHp: 2, xpMult: 2 },
];
for (const d of DIFFICULTIES) localise(d, `difficulties.${d.id}`, ['name', 'desc']);
export const difficulty = (id) => DIFFICULTIES.find((d) => d.id === id) || DIFFICULTIES[2];

export const MUTATORS = { lowgrav: {}, bouncy: {}, fishrain: {}, cowrain: {}, giant: {}, tiny: {}, disco: {}, slippery: {}, melons: {}, hyper: {} };
for (const id of Object.keys(MUTATORS)) localise(MUTATORS[id], `mutators.${id}`, ['name', 'desc']);

const WORLDS = ['suburb', 'farm', 'city', 'carnival'];

export const BOSSES = {
  chief: { level: 10, hp: 12, color: '#6b7d3a' },
  munchinator: { level: 20, hp: 16, color: '#2b9348' },
  mower: { level: 30, hp: 20, color: '#8338ec' },
  vacuum: { level: 40, hp: 34, color: '#e63946', mega: true },
};
for (const id of Object.keys(BOSSES)) localise(BOSSES[id], `bosses.${id}`, ['name', 'title']);
const BOSS_ORDER = ['chief', 'munchinator', 'mower', 'vacuum'];

// where each pet considers "home"
const HOMES = {
  goat: ['barn', 'shelter', 'box'], sheep: ['pen', 'barn', 'shelter'], cat: ['box', 'bed'], kitten: ['box', 'bed'],
  dog: ['doghouse'], puppy: ['bed', 'doghouse'], frog: ['pond'],
};

// Every pet has its own signature errands: the same mission types, weighted
// differently, with different people and items. The text (items, jokes,
// intros) is in the language catalogue under flavour.<pet>; levels pick
// entries by position so a level is the same in every language.
const FLAVOUR = {
  goat: {
    weights: { collect: 3, chaos: 5, beg: 2, escape: 3, quiz: 2, friend: 2, flee: 3, deliver: 2, reach: 2, push: 1 },
    deliver: [['mailman', 'granny'], ['chef', 'tourist']],
  },
  sheep: {
    weights: { collect: 3, chaos: 2, beg: 2, escape: 3, quiz: 2, friend: 5, flee: 2, deliver: 2, reach: 3, push: 2 },
    deliver: [['farmer', 'granny'], ['clown', 'kid']],
  },
  cat: {
    weights: { collect: 4, chaos: 4, beg: 2, escape: 2, quiz: 2, friend: 2, flee: 3, deliver: 2, reach: 3, push: 2 },
    deliver: [['chef', 'professor'], ['mailman', 'granny']],
  },
  kitten: {
    weights: { collect: 3, chaos: 2, beg: 5, escape: 2, quiz: 2, friend: 3, flee: 2, deliver: 2, reach: 3, push: 3 },
    deliver: [['kid', 'granny'], ['tourist', 'chef']],
  },
  dog: {
    weights: { collect: 3, chaos: 2, beg: 3, escape: 3, quiz: 2, friend: 3, flee: 2, deliver: 5, reach: 2, push: 3 },
    deliver: [['mailman', 'granny'], ['jogger', 'kid'], ['chef', 'granny']],
  },
  puppy: {
    weights: { collect: 4, chaos: 3, beg: 4, escape: 2, quiz: 2, friend: 3, flee: 2, deliver: 2, reach: 3, push: 3 },
    deliver: [['kid', 'granny'], ['mailman', 'professor']],
  },
  frog: {
    weights: { collect: 5, chaos: 2, beg: 2, escape: 2, quiz: 3, friend: 3, flee: 2, deliver: 2, reach: 3, push: 2 },
    deliver: [['professor', 'granny'], ['tourist', 'clown']],
  },
};

/** The mission flavour text of a pet in the current language. */
export function flavourText(petId) {
  const k = `flavour.${petId}`;
  return { friend: t(`${k}.friend`), friends: t(`${k}.friends`), items: t(`${k}.items`), candy: t(`${k}.candy`) };
}

const place = (w) => t(`places.${w || 'safety'}`);
const person = (p) => t(`people.${p}`);
const indices = (key) => list(key).map((_, i) => i);

// the objective sentence, in the current language
function objectiveText(petId, o) {
  const f = flavourText(petId);
  switch (o.type) {
    case 'reach':
      if (o.mode === 'home') return t('objectives.reachHome', { where: place(o.where) });
      if (o.mode === 'shelter') return t('objectives.reachShelter', { where: place(o.where) });
      return t('objectives.reachFriend', { friend: f.friend });
    case 'beg': return t('objectives.beg', { candy: f.candy, tricks: o.tricks });
    case 'escape': return t('objectives.escape', { seconds: o.seconds });
    case 'flee': return t('objectives.flee', { where: o.whereName });
    case 'quiz': return t('objectives.quiz', { need: o.need, count: o.count });
    case 'friend': return t('objectives.friend', { count: o.count, friends: f.friends, where: o.whereName });
    case 'deliver': return t('objectives.deliver', { item: o.itemName, from: o.fromName, to: o.toName, quip: o.quip });
    case 'push': return t('objectives.push', { object: o.object });
    case 'chaos': return t('objectives.chaos', { flavour: list(`flavour.${petId}.chaos`)[o.flavour], points: fmtNum(o.points) });
    case 'collect': return t(`flavour.${petId}.collect.${o.flavour}`, { n: o.count, items: f.items });
    case 'boss': return t('objectives.boss', { boss: BOSSES[o.boss].name });
    default: return '';
  }
}

export function levelCount() { return 40; }

/** Builds level n for a pet. Its text is in the language active at the time. */
export function makeLevel(n, petId) {
  const f = FLAVOUR[petId];
  const act = Math.ceil(n / 10);
  const idx = (n - 1) % 10;
  const theme = WORLDS[act - 1];
  const r = rng(n * 7919 + hashStr(petId));
  const L = {
    n, act, theme, worldName: t(`worlds.${theme}`), title: list('levels')[n - 1] || String(n), pet: petId,
    time: act === 1 ? (idx >= 6 ? 'sunset' : 'day') : act === 2 ? (idx % 3 === 2 ? 'sunset' : 'day') : act === 3 ? (idx >= 4 ? 'sunset' : 'day') : 'sunset',
    objectives: [], mutators: [], boss: null, music: theme, musicSeed: n * 101 + hashStr(petId) % 97,
  };
  if (idx === 9) {
    L.boss = BOSS_ORDER[act - 1];
    L.music = act === 4 ? 'mega' : 'boss';
    if (act === 4) L.time = 'storm';
    L.objectives.push({ type: 'boss', boss: L.boss, time: 150 + act * 30 });
    L.intro = BOSSES[L.boss].title;
  } else {
    // a fixed teaching order for the first world, then weighted by pet
    const firstWorld = ['collect', 'chaos', 'beg', 'escape', 'quiz', 'friend', 'flee', 'deliver', 'reach'];
    const count = Math.min(4, 1 + Math.floor(idx / 3) + (act >= 3 ? 1 : 0));
    const types = [];
    if (act === 1) types.push(firstWorld[idx]);
    const pool = [];
    for (const [ty, w] of Object.entries(f.weights)) for (let i = 0; i < w; i++) pool.push(ty);
    while (types.length < count) {
      const ty = r.pick(pool);
      if (types.includes(ty)) continue;
      if ((ty === 'escape' && types.includes('flee')) || (ty === 'flee' && types.includes('escape'))) continue;
      types.push(ty);
    }
    // the reach/flee objectives read best at the end
    types.sort((a, b) => (a === 'reach' || a === 'flee') - (b === 'reach' || b === 'flee'));
    for (const ty of types) L.objectives.push(makeObjective(ty, n, act, petId, f, r));
    // mutators: none early, more later
    const mutPool = Object.keys(MUTATORS);
    const nm = n < 4 ? 0 : act === 1 ? (r() < 0.35 ? 1 : 0) : act === 2 ? (r() < 0.6 ? 1 : 0) : r() < 0.4 ? 2 : 1;
    const mp = r.shuffle(mutPool);
    for (let i = 0; i < nm; i++) {
      if (mp[i] === 'giant' && L.mutators.includes('tiny')) continue;
      if (mp[i] === 'tiny' && L.mutators.includes('giant')) continue;
      L.mutators.push(mp[i]);
    }
    L.intro = list(`flavour.${petId}.intros`)[r.pick(indices(`flavour.${petId}.intros`))];
  }
  for (const o of L.objectives) o.text = objectiveText(petId, o);
  L.baseTime = L.objectives.reduce((s, o) => s + o.time, 0);
  return L;
}

function makeObjective(type, n, act, petId, f, r) {
  const hard = 1 + (n - 1) / 39; // 1 .. 2
  const homes = HOMES[petId];
  const where = (opts) => r.pick(opts);
  const k = `flavour.${petId}`;
  switch (type) {
    case 'collect': {
      const count = Math.round(3 + hard * 3 + r.int(0, 2));
      return { type, count, item: petId, flavour: r.pick(indices(`${k}.collect`)), time: 25 + count * 12 };
    }
    case 'chaos': {
      const points = Math.round((1500 + n * 250) / 250) * 250;
      return { type, points, flavour: r.pick(indices(`${k}.chaos`)), time: 60 + n * 1.5 };
    }
    case 'beg': {
      const tricks = Math.min(5, 2 + Math.floor(n / 12));
      return { type, tricks, time: 60 };
    }
    case 'escape': {
      const seconds = Math.round(25 + n * 0.9);
      return { type, seconds, chasers: Math.min(6, 1 + Math.floor(n / 8)), time: seconds + 10 };
    }
    case 'flee': {
      const w = where(['shelter', ...homes]);
      return { type, where: w, whereName: place(w), chasers: Math.min(4, 1 + Math.floor(n / 12)), time: 50 };
    }
    case 'quiz': {
      const count = 3 + Math.floor(n / 14);
      return { type, count, need: Math.ceil(count * 0.6), time: 60 + count * 12 };
    }
    case 'friend': {
      const count = Math.min(4, 1 + Math.floor(n / 9));
      const w = where(homes);
      return { type, count, where: w, whereName: place(w), time: 50 + count * 25 };
    }
    case 'deliver': {
      const i = r.pick(f.deliver.map((_, j) => j));
      const [from, to] = f.deliver[i];
      const [itemName, quip] = list(`${k}.deliver`)[i] || ['', ''];
      return { type, from, to, itemName, quip, fromName: person(from), toName: person(to), time: 90 };
    }
    case 'push': {
      const object = list('pushables')[r.pick(indices('pushables'))];
      return { type, object, time: 80 };
    }
    case 'reach':
    default: {
      const mode = r.pick(['home', 'shelter', 'friend']);
      const w = mode === 'home' ? where(homes) : mode === 'shelter' ? 'shelter' : null;
      return { type: 'reach', mode, where: w, whereName: w ? place(w) : '', time: 50 };
    }
  }
}
