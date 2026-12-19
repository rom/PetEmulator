// Difficulties, mutators and the 40 levels. Levels are generated from the
// level number and the chosen pet, so every animal gets its own flavour of
// adventure (and its own jokes) while the structure stays the same:
// four worlds of ten levels, a boss on every tenth, the megaboss on 40.

import { rng, hashStr } from './util.js';
import { PETS } from './pets.js';

export const DIFFICULTIES = [
  { id: 'super-easy', name: 'Super Easy', desc: 'For tiny paws. Slow humans, long timers, lots of hearts.', enemySpeed: 0.55, damage: 0.5, time: 2.0, hearts: 3, score: 0.5, bossHp: 0.5, xpMult: 0.6 },
  { id: 'easy', name: 'Easy', desc: 'A relaxed stroll with occasional mayhem.', enemySpeed: 0.75, damage: 0.75, time: 1.5, hearts: 1, score: 0.75, bossHp: 0.75, xpMult: 0.8 },
  { id: 'normal', name: 'Normal', desc: 'The way nature (and the developers) intended.', enemySpeed: 1, damage: 1, time: 1, hearts: 0, score: 1, bossHp: 1, xpMult: 1 },
  { id: 'hard', name: 'Hard', desc: 'Animal Control has been drinking espresso.', enemySpeed: 1.15, damage: 1.25, time: 0.85, hearts: 0, score: 1.5, bossHp: 1.3, xpMult: 1.25 },
  { id: 'super-hard', name: 'Super Hard', desc: 'Neighbours with cardio. Bosses with grudges.', enemySpeed: 1.3, damage: 1.5, time: 0.72, hearts: -1, score: 2, bossHp: 1.6, xpMult: 1.5 },
  { id: 'insane', name: 'Insane', desc: 'One heart. Zero chill. Maximum points.', enemySpeed: 1.5, damage: 2, time: 0.6, hearts: -9, score: 3, bossHp: 2, xpMult: 2 },
];
export const difficulty = (id) => DIFFICULTIES.find((d) => d.id === id) || DIFFICULTIES[2];

export const MUTATORS = {
  lowgrav: { name: 'Low Gravity Tuesday', desc: 'Gravity took the day off.' },
  bouncy: { name: 'Everything Is Bouncy', desc: 'Someone replaced the ground with trampoline.' },
  fishrain: { name: 'Raining Fish', desc: 'Meteorologists are baffled. Cats are delighted.' },
  cowrain: { name: 'Cows From Above', desc: 'Udderly unexpected.' },
  giant: { name: 'Mega Pet', desc: 'You ate something weird. You are now huge.' },
  tiny: { name: 'Pocket Pet', desc: 'You are tiny. The world is enormous. Good luck.' },
  disco: { name: 'Disco Inferno', desc: 'The sun has been replaced with a disco ball.' },
  slippery: { name: 'Butter Day', desc: 'The town was buttered. Nobody knows why.' },
  melons: { name: 'Explosive Melons', desc: 'Melons explode. Do not ask why. Do ask for more.' },
  hyper: { name: 'Sugar Rush', desc: 'Everyone had pet candy for breakfast. Everyone.' },
};

const WORLDS = [
  { theme: 'suburb', name: 'Maple Cul-de-sac' },
  { theme: 'farm', name: 'Old McRonald\'s Farm' },
  { theme: 'city', name: 'Big Bark City' },
  { theme: 'carnival', name: 'Wacky Carnival & Space Port' },
];
export const WORLD_NAMES = WORLDS.map((w) => w.name);

export const BOSSES = {
  chief: { level: 10, name: 'Chief Netterson & the Catch-o-Matic', title: 'Head of Animal Control. Owns 400 nets. Loves none of them.', hp: 12, color: '#6b7d3a' },
  munchinator: { level: 20, name: 'Farmer Fergus\'s MUNCHINATOR', title: 'A combine harvester with anger issues and a farmer with worse ones.', hp: 16, color: '#2b9348' },
  mower: { level: 30, name: 'Mayor Pompadour\'s Mecha-Mower 9000', title: 'Re-election campaign: "A lawn without animals."', hp: 20, color: '#8338ec' },
  vacuum: { level: 40, name: 'THE VACUUM OVERLORD', title: 'The ancient nemesis of every pet. It has been waiting. It is LOUD.', hp: 34, color: '#e63946', mega: true },
};
const BOSS_ORDER = ['chief', 'munchinator', 'mower', 'vacuum'];

// where each pet considers "home"
const HOMES = {
  goat: ['barn', 'shelter', 'box'], sheep: ['pen', 'barn', 'shelter'], cat: ['box', 'bed'], kitten: ['box', 'bed'],
  dog: ['doghouse'], puppy: ['bed', 'doghouse'], frog: ['pond'],
};

// Every pet has its own signature errands: the same mission types, told
// differently, weighted differently and with different items.
const FLAVOUR = {
  goat: {
    weights: { collect: 3, chaos: 5, beg: 2, escape: 3, quiz: 2, friend: 2, flee: 3, deliver: 2, reach: 2, push: 1 },
    friend: 'Gertrude, your goat bestie', friends: 'escaped goat kids', item: 'tin can', items: 'tin cans', candy: 'goat candy',
    deliver: [['mailman', 'granny', 'a soggy parcel', 'Eat it? No. DELIVER it. (Then maybe eat it.)'], ['chef', 'tourist', 'a suspicious casserole', 'It smells like victory and old socks.']],
    chaos: ['Headbutt the neighbourhood into a modern art installation', 'Prove that gravity is just a suggestion', 'Redecorate. Violently.'],
    collect: ['Eat {n} {items}. Doctors hate this one trick.', 'Snack time: {n} {items}, no forks required.'],
  },
  sheep: {
    weights: { collect: 3, chaos: 2, beg: 2, escape: 3, quiz: 2, friend: 5, flee: 2, deliver: 2, reach: 3, push: 2 },
    friend: 'Dolly, the most dramatic sheep', friends: 'lost lambs', item: 'clover', items: 'four-leaf clovers', candy: 'sheep candy',
    deliver: [['farmer', 'granny', 'a ball of wool (yours)', 'Knitting supplies, ethically sourced from your own back.'], ['clown', 'kid', 'a slightly deflated balloon', 'It still has some joy left in it.']],
    chaos: ['Cause enough chaos to distract the shearers', 'Bounce. On. Everything.'],
    collect: ['Graze {n} {items}. Chew thoughtfully.', 'Find {n} {items} for luck. You will need it.'],
  },
  cat: {
    weights: { collect: 4, chaos: 4, beg: 2, escape: 2, quiz: 2, friend: 2, flee: 3, deliver: 2, reach: 3, push: 2 },
    friend: 'Duchess, your rival and frenemy', friends: 'kittens of questionable origin', item: 'fish', items: 'fish', candy: 'catnip candy',
    deliver: [['chef', 'professor', 'a stolen fish (returned, reluctantly)', 'Return it. Look innocent. You are not innocent.'], ['mailman', 'granny', 'a letter you sat on', 'It is warm now. Granny will appreciate that.']],
    chaos: ['Knock everything off everything', 'Assert dominance over loose objects', 'Things on tables are an insult. Fix it.'],
    collect: ['Steal {n} {items}. It is not stealing if you are a cat.', 'Liberate {n} {items} from the humans.'],
  },
  kitten: {
    weights: { collect: 3, chaos: 2, beg: 5, escape: 2, quiz: 2, friend: 3, flee: 2, deliver: 2, reach: 3, push: 3 },
    friend: 'Mama Cat', friends: 'sibling kittens', item: 'milk', items: 'saucers of milk', candy: 'kitty treats',
    deliver: [['kid', 'granny', 'a ball of yarn', 'Granny dropped it. You played with it. Now return it.'], ['tourist', 'chef', 'a lost mitten', 'It is your size. Sadly you must return it.']],
    chaos: ['Be a tiny tornado of destruction', 'Attack the scary loose objects before they attack you'],
    collect: ['Lap up {n} {items}. Leave milk moustaches.', 'Find {n} {items}. You are a growing kitten.'],
  },
  dog: {
    weights: { collect: 3, chaos: 2, beg: 3, escape: 3, quiz: 2, friend: 3, flee: 2, deliver: 5, reach: 2, push: 3 },
    friend: 'Princess Fluffington, the poodle next door', friends: 'runaway pups', item: 'bone', items: 'bones', candy: 'dog biscuits',
    deliver: [['mailman', 'granny', 'the newspaper', 'Fetch the paper. Do not chew it. Okay chew it a bit.'], ['jogger', 'kid', 'a frisbee', 'FRISBEE! Bring it back. Good boy!'], ['chef', 'granny', 'a string of sausages', 'Deliver them intact. This is your greatest test.']],
    chaos: ['Zoom through the neighbourhood like a furry wrecking ball', 'Find out what is inside the trash. All of it.'],
    collect: ['Dig up {n} {items} you buried in 2019.', 'Gather {n} {items}. You know you want to.'],
  },
  puppy: {
    weights: { collect: 4, chaos: 3, beg: 4, escape: 2, quiz: 2, friend: 3, flee: 2, deliver: 2, reach: 3, push: 3 },
    friend: 'Captain Squeaky, a squeaky toy you love', friends: 'littermates', item: 'sock', items: 'socks', candy: 'puppy chow',
    deliver: [['kid', 'granny', 'a chewed slipper', 'It was like this when you found it. Probably.'], ['mailman', 'professor', 'a very important letter', 'It says URGENT. You can read? No. You smell urgency.']],
    chaos: ['Zoomies! Knock over everything in your path', 'Prove you are a big dog now'],
    collect: ['Steal {n} {items}. Every sock is YOUR sock.', 'Hoard {n} {items}. For reasons.'],
  },
  frog: {
    weights: { collect: 5, chaos: 2, beg: 2, escape: 2, quiz: 3, friend: 3, flee: 2, deliver: 2, reach: 3, push: 2 },
    friend: 'Lady Croaksworth', friends: 'tadpoles on an adventure', item: 'fly', items: 'juicy flies', candy: 'bug bonbons',
    deliver: [['professor', 'granny', 'an important lily pad', 'Treat it with the respect it deserves.'], ['tourist', 'clown', 'a tiny monocle', 'A gentleman returns what is lost.']],
    chaos: ['Hop on things until they fall over. Classy.', 'Demonstrate the power of the leg day'],
    collect: ['Catch {n} {items} with your magnificent tongue.', 'Lunch is airborne: {n} {items}.'],
  },
};

const OBJ_TEXT = {
  reach: (f, o) => ({ home: `Get home to ${o.whereName}. It's been a long day.`, shelter: `Find shelter at ${o.whereName} before the weird weather hits!`, friend: `Find ${f.friend}.` }[o.mode]),
  beg: (f, o) => `Find the kid with ${f.candy} and do ${o.tricks} cute tricks (T) until they share.`,
  escape: (f, o) => `Animal Control is here! Don't get netted for ${o.seconds} seconds.`,
  flee: (f, o) => `You annoyed the neighbour. Run to ${o.whereName} before they catch you!`,
  quiz: (f, o) => `Find Professor Quizzleworth and answer ${o.need} of ${o.count} questions right.`,
  friend: (f, o) => (o.count === 1 ? `Round up one of the ${f.friends} and lead it to ${o.whereName}.` : `Round up ${o.count} ${f.friends} and lead them to ${o.whereName}.`),
  deliver: (f, o) => `Get ${o.itemName} from the ${o.fromName} and bring it to the ${o.toName}. ${o.quip}`,
  push: (f, o) => `Push the giant ${o.object} into the goal. Sports!`,
  chaos: (f, o) => `${o.flavour}: cause ${o.points.toLocaleString('en-US')} points of chaos.`,
  collect: (f, o) => o.flavour.replace('{n}', o.count).replace('{items}', f.items),
  boss: (f, o) => `Defeat ${BOSSES[o.boss].name}!`,
};

const LANDMARK_NAMES = { barn: 'the barn', shelter: 'the bus shelter', box: 'the cardboard box', bed: 'your comfy bed', doghouse: 'the doghouse', pond: 'the pond', pen: 'the sheep pen', rocket: 'the rocket', fountain: 'the fountain' };
const NPC_NAMES = { mailman: 'mail carrier', granny: 'granny', chef: 'chef', tourist: 'tourist', kid: 'kid', jogger: 'jogger', professor: 'professor', farmer: 'farmer', clown: 'clown' };

const LEVEL_NAMES = [
  // suburb
  'Breakfast of Champions', 'The Gnome Incident', 'Candy Crushers', 'Net Gains', 'Pop Quiz, Hotshot', 'Friends in Low Places', 'Lawn Order', 'Special Delivery', 'The Great Escape', 'BOSS: The Catch-o-Matic',
  // farm
  'Hay There', 'Barnyard Brawl', 'Tractor Beam', 'Udder Chaos', 'Field Trip', 'Sheepish Behaviour', 'The Hen-tagon Papers', 'Moo-ving Day', 'Harvest Moon-walk', 'BOSS: The Munchinator',
  // city
  'Concrete Jungle Gym', 'Rush Hour', 'Hot Dog!', 'Downtown Abbey', 'Fountain of Youth', 'Paws and Effect', 'The Pigeon Situation', 'Bark Avenue', 'City of Floofs', 'BOSS: Mecha-Mower 9000',
  // carnival
  'Roll Up, Roll Up', 'Cotton Candy Crime', 'Bouncy Castle Siege', 'Clowning Around', 'Ferris Wheel of Fortune', 'Lost in Space Port', 'The Big Top Heist', 'Countdown to Liftoff', 'One Small Hop', 'MEGABOSS: Vacuum Overlord',
];

export function levelCount() { return 40; }

export function makeLevel(n, petId) {
  const pet = PETS[petId];
  const f = FLAVOUR[petId];
  const act = Math.ceil(n / 10);
  const idx = (n - 1) % 10;
  const world = WORLDS[act - 1];
  const r = rng(n * 7919 + hashStr(petId));
  const L = {
    n, act, theme: world.theme, worldName: world.name, title: LEVEL_NAMES[n - 1], pet: petId,
    time: act === 1 ? (idx >= 6 ? 'sunset' : 'day') : act === 2 ? (idx % 3 === 2 ? 'sunset' : 'day') : act === 3 ? (idx >= 4 ? 'sunset' : 'day') : 'sunset',
    objectives: [], mutators: [], boss: null, music: world.theme, musicSeed: n * 101 + hashStr(petId) % 97,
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
    for (const [t, w] of Object.entries(f.weights)) for (let i = 0; i < w; i++) pool.push(t);
    while (types.length < count) {
      const t = r.pick(pool);
      if (types.includes(t)) continue;
      if ((t === 'escape' && types.includes('flee')) || (t === 'flee' && types.includes('escape'))) continue;
      types.push(t);
    }
    // the reach/flee objectives read best at the end
    types.sort((a, b) => (a === 'reach' || a === 'flee') - (b === 'reach' || b === 'flee'));
    for (const t of types) L.objectives.push(makeObjective(t, n, act, petId, f, r));
    // mutators: none early, more later
    const mutPool = Object.keys(MUTATORS).filter((m) => !(m === 'giant' && petId === 'sheep' && false));
    const nm = n < 4 ? 0 : act === 1 ? (r() < 0.35 ? 1 : 0) : act === 2 ? (r() < 0.6 ? 1 : 0) : r() < 0.4 ? 2 : 1;
    const mp = r.shuffle(mutPool);
    for (let i = 0; i < nm; i++) {
      if (mp[i] === 'giant' && L.mutators.includes('tiny')) continue;
      if (mp[i] === 'tiny' && L.mutators.includes('giant')) continue;
      L.mutators.push(mp[i]);
    }
    L.intro = r.pick(INTROS[petId]);
  }
  for (const o of L.objectives) o.text = OBJ_TEXT[o.type](f, o);
  L.baseTime = L.objectives.reduce((s, o) => s + o.time, 0);
  return L;
}

function makeObjective(type, n, act, petId, f, r) {
  const hard = 1 + (n - 1) / 39; // 1 .. 2
  const homes = HOMES[petId];
  const where = (list) => r.pick(list);
  switch (type) {
    case 'collect': {
      const count = Math.round(3 + hard * 3 + r.int(0, 2));
      return { type, count, item: petId, flavour: r.pick(f.collect), time: 25 + count * 12 };
    }
    case 'chaos': {
      const points = Math.round((1500 + n * 250) / 250) * 250;
      return { type, points, flavour: r.pick(f.chaos), time: 60 + n * 1.5 };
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
      return { type, where: w, whereName: LANDMARK_NAMES[w] || 'safety', chasers: Math.min(4, 1 + Math.floor(n / 12)), time: 50 };
    }
    case 'quiz': {
      const count = 3 + Math.floor(n / 14);
      return { type, count, need: Math.ceil(count * 0.6), time: 60 + count * 12 };
    }
    case 'friend': {
      const count = Math.min(4, 1 + Math.floor(n / 9));
      const w = where(homes);
      return { type, count, where: w, whereName: LANDMARK_NAMES[w], time: 50 + count * 25 };
    }
    case 'deliver': {
      const [from, to, itemName, quip] = r.pick(f.deliver);
      return { type, from, to, itemName, quip, fromName: NPC_NAMES[from], toName: NPC_NAMES[to], time: 90 };
    }
    case 'push': {
      const object = r.pick(['beach ball', 'yarn ball', 'pumpkin', 'snowball (in summer?)', 'disco ball']);
      return { type, object, time: 80 };
    }
    case 'reach':
    default: {
      const mode = r.pick(['home', 'shelter', 'friend']);
      const w = mode === 'home' ? where(homes) : mode === 'shelter' ? 'shelter' : null;
      return { type: 'reach', mode, where: w, whereName: LANDMARK_NAMES[w] || '', time: 50 };
    }
  }
}

const INTROS = {
  goat: ['You woke up hungry. You are always hungry. Today is no different.', 'The neighbourhood has been too tidy lately. Time to fix that.', 'A goat\'s work is never done, mostly because nobody asked for it.', 'Somewhere, a fence is still standing. Unacceptable.'],
  sheep: ['The shearers are coming. Look busy. Look fluffy.', 'You knitted a new sweater. Now show it off, aggressively.', 'Counting humans helps you sleep. Today you count chaos.', 'Baa means yes. Baa also means no. Baa means adventure.'],
  cat: ['The humans have been awake for five minutes. That is enough humans.', 'You saw a dot. The dot must be found.', 'Today\'s agenda: things, edges, gravity.', 'You have been plotting this since nap number seven.'],
  kitten: ['Everything is new and everything must be attacked.', 'You are small but your ambitions are enormous.', 'Mama said stay inside. Mama is not the boss of you.', 'Your tiny paws were made for big trouble.'],
  dog: ['WALK? Did someone say WALK? Nobody said walk. You are going anyway.', 'Best day ever! (Again!)', 'There is a squirrel out there that owes you money.', 'You are a good boy and today you will prove it, chaotically.'],
  puppy: ['Zoomies detected. Containment failed.', 'The world is a chew toy and you are teething.', 'You have one goal: find a forever home. Also socks.', 'Puppy eyes: loaded. Cuteness: maximum. Mission: GO.'],
  frog: ['A gentleman does not hurry. A gentleman hops. Vigorously.', 'The pond is lovely but adventure calls. It says "ribbit".', 'Top hat polished. Tongue stretched. Let us begin.', 'Today you will show the land-dwellers what a frog can do.'],
};
