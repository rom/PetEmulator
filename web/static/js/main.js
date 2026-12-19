// App controller: boot, screens and menus, the run (score, continues,
// progress), the Top 10, settings pages and arcade launcher integration.

import { Game } from './game.js';
import { Hud } from './ui.js';
import { audio } from './audio.js';
import { input } from './input.js';
import {
  settings, saveSettings, resetSettings, applyServerDefaults, ACTIONS, DEFAULT_KEYS, THEMES, FUR_TINTS,
  keyLabel, petProgress, saveProgress, levelGains, rankFor,
} from './settings.js';
import { PETS, PET_IDS } from './pets.js';
import { DIFFICULTIES, difficulty, makeLevel, MUTATORS, BOSSES } from './levels.js';
import { $, $$, el, fmtNum, fmtTime, isFramed } from './util.js';

const TIPS = [
  'Reticulating goat splines…', 'Teaching the sheep to knit…', 'Hiding tin cans in the suburbs…', 'Waxing the frog\'s top hat…',
  'Calibrating ragdoll floppiness…', 'Bribing Animal Control…', 'Inflating the bouncy castle…', 'Untangling the vacuum hoses…',
  'Convincing gravity to take a break…', 'Polishing the gnomes for maximum knockability…',
];

let server = { title: 'PetEmulator', difficulties: DIFFICULTIES.map((d) => d.id), levels: 40, unlockedLevel: 1, scoresPerTable: 10, scoreSubmit: true, maxNameLength: 16 };
let game, hud;
let run = null;
let current = 'loading';
const backStack = [];
let selected = { pet: 'goat', diff: 'normal', level: 1 };

// ------------------------------------------------------------- screens --

function show(id, { push = true } = {}) {
  if (push && current && current !== id && current !== 'loading') backStack.push(current);
  for (const s of $$('.screen')) s.classList.toggle('show', s.id === id);
  current = id;
  document.body.dataset.screen = id;
  if (id === 'select') renderSelect();
  if (id === 'scores') renderScores(selected.diff);
  if (id === 'settings') renderSettings('controls');
  if (id === 'help') renderHelp();
  const first = $(`#${id} .btn.primary, #${id} button`);
  if (first && !matchMedia('(pointer: coarse)').matches) setTimeout(() => first.focus({ preventScroll: true }), 30);
}
function back() {
  const prev = backStack.pop() || 'title';
  if (prev === 'pause' && run && game.running) { show('pause', { push: false }); return; }
  show(prev, { push: false });
}

function applyLook() {
  document.documentElement.dataset.theme = settings.theme;
  document.documentElement.style.setProperty('--ui-scale', settings.uiScale);
  document.documentElement.classList.toggle('framed', isFramed());
}

// --------------------------------------------------------------- select --

function renderSelect() {
  const list = $('#pet-list');
  list.replaceChildren(...PET_IDS.map((id) => {
    const P = PETS[id];
    const prog = petProgress(id);
    return el('button', {
      class: 'pet-card' + (id === selected.pet ? ' on' : ''), role: 'radio', 'aria-checked': id === selected.pet ? 'true' : 'false',
      onclick: () => { selected.pet = id; settings.pet = id; saveSettings(); selected.level = Math.min(selected.level, unlockedFor(id)); audio.sfx(P.voice, { pitch: P.pitch }); renderSelect(); game.showcase(id); },
    },
    el('span', { class: 'pet-emoji', text: EMOJI[id] }),
    el('span', { class: 'pet-name', text: P.name }),
    el('span', { class: 'pet-species', text: P.species }),
    el('span', { class: 'pet-lvl', text: `Lv ${prog.unlocked}/40` }));
  }));
  const P = PETS[selected.pet];
  const prog = petProgress(selected.pet);
  const stat = (label, v, max) => { const f = el('div', { class: 'fill' }); f.style.width = `${Math.min(100, (v / max) * 100)}%`; return el('div', { class: 'stat' }, el('span', { text: label }), el('div', { class: 'bar' }, f)); };
  $('#pet-info').replaceChildren(
    el('div', { class: 'pet-desc' },
      el('h3', { text: `${P.name} the ${P.species}` }),
      el('p', { text: P.blurb }),
      el('p', { class: 'muted', text: `Adventure style: ${P.adventure}` }),
      el('p', { class: 'abilities' }, el('b', { text: 'Attack: ' }), P.attack, ' · ', el('b', { text: 'Special: ' }), P.special, P.doubleJump ? ' · Double jump' : '')),
    el('div', { class: 'pet-stats' },
      stat('Speed', P.sprint, 14), stat('Jump', P.jump, 14), stat('Power', P.power, 1.4), stat('Hearts', P.hearts, 5),
      el('p', { class: 'rank' }, el('b', { text: rankFor(prog.xp) }), ` · XP ${fmtNum(prog.xp)} · Stamina ${prog.stamina} · Strength ${prog.strength} · Wins ${prog.wins}`)),
  );
  $('#diff-list').replaceChildren(...DIFFICULTIES.map((d) => el('button', {
    class: 'diff' + (d.id === selected.diff ? ' on' : ''), role: 'radio', 'aria-checked': d.id === selected.diff ? 'true' : 'false', dataset: { diff: d.id },
    onclick: () => { selected.diff = d.id; settings.difficulty = d.id; saveSettings(); audio.sfx('select'); renderSelect(); },
  }, d.name)));
  $('#diff-desc').textContent = `${difficulty(selected.diff).desc} Score ×${difficulty(selected.diff).score}.`;
  const unlocked = unlockedFor(selected.pet);
  $('#level-hint').textContent = `(unlocked ${unlocked}/40)`;
  $('#level-list').replaceChildren(...Array.from({ length: 40 }, (_, i) => {
    const n = i + 1;
    const locked = n > unlocked;
    const boss = n % 10 === 0;
    return el('button', {
      class: 'lvl' + (n === selected.level ? ' on' : '') + (locked ? ' locked' : '') + (boss ? ' boss' : '') + (n === 40 ? ' mega' : ''),
      disabled: locked, title: locked ? 'Locked' : makeLevel(n, selected.pet).title,
      onclick: () => { selected.level = n; audio.sfx('click'); renderSelect(); },
    }, locked ? '🔒' : boss ? (n === 40 ? '👑' : '💀') : String(n));
  }));
}
function unlockedFor(pet) { return Math.max(petProgress(pet).unlocked, Math.min(40, server.unlockedLevel || 1)); }
const EMOJI = { goat: '🐐', sheep: '🐑', cat: '🐈', kitten: '🐱', dog: '🐕', puppy: '🐶', frog: '🐸' };

// ------------------------------------------------------------------ run --

function startRun() {
  audio.unlock();
  run = { pet: selected.pet, diff: difficulty(selected.diff), level: selected.level, score: 0, continues: 3, started: performance.now(), startLevel: selected.level, xp: 0, finished: false };
  briefing();
}

function briefing() {
  const L = makeLevel(run.level, run.pet);
  run.def = L;
  $('#brief-world').textContent = `World ${L.act}: ${L.worldName} · Level ${L.n}/40`;
  $('#brief-title').textContent = L.title;
  $('#brief-intro').textContent = L.intro;
  $('#brief-objs').replaceChildren(...L.objectives.map((o) => el('li', { text: o.text })));
  $('#brief-muts').replaceChildren(...L.mutators.map((m) => el('p', { class: 'mutator-tag' }, el('b', { text: '⚡ ' + MUTATORS[m].name }), ' — ' + MUTATORS[m].desc)));
  const time = Math.round(L.baseTime * run.diff.time);
  $('#brief-meta').textContent = `${PETS[run.pet].name} the ${PETS[run.pet].species} · ${run.diff.name} · Time limit ${fmtTime(time)} · Score so far ${fmtNum(run.score)}`;
  show('briefing');
  game.showcase(run.pet, L.theme);
  audio.playSong(L.music === 'mega' ? 'boss' : 'menu', L.musicSeed);
}

function play() {
  audio.unlock();
  hud.showHud(true);
  show('hud', { push: false });
  for (const s of $$('.screen')) s.classList.remove('show');
  current = 'game';
  document.body.dataset.screen = 'game';
  run.levelStarted = performance.now();
  game.startLevel(run.def, run, petProgress(run.pet));
  input.enabled = true;
  input.requestLock();
}

const ui = {
  toast: (t, c) => hud.toast(t, c),
  levelComplete(s) {
    input.enabled = false;
    input.releaseLock();
    hud.showHud(false);
    const prog = petProgress(run.pet);
    const gains = levelGains(run.level, run.diff);
    prog.xp += gains.xp; prog.stamina += gains.stamina; prog.strength += gains.strength; prog.wins += 1;
    prog.unlocked = Math.max(prog.unlocked, Math.min(40, run.level + 1));
    run.score += s.levelScore;
    run.xp += gains.xp;
    prog.best = Math.max(prog.best || 0, run.score);
    saveProgress();
    $('#done-title').textContent = `${run.def.title}`;
    const row = (k, v) => el('div', { class: 'stat-row' }, el('span', { text: k }), el('b', { text: v }));
    $('#done-stats').replaceChildren(
      row('Chaos caused', fmtNum(s.chaos)), row('Time bonus', '+' + fmtNum(s.timeBonus)), row('Heart bonus', '+' + fmtNum(s.heartBonus)),
      row('Level score', fmtNum(s.levelScore)), row('Total score', fmtNum(run.score)));
    $('#done-gains').replaceChildren(
      el('span', { class: 'gain', text: `+${gains.xp} XP` }), el('span', { class: 'gain', text: `+${gains.stamina} Stamina` }), el('span', { class: 'gain', text: `+${gains.strength} Strength` }),
      el('span', { class: 'gain rank', text: rankFor(prog.xp) }));
    const last = run.level >= 40;
    $('#next-btn').textContent = last ? '🏆 Finish!' : 'Next level ▶';
    audio.sfx('levelup');
    show('complete', { push: false });
    audio.playSong('menu', run.level);
  },
  levelFailed(reason) {
    input.enabled = false;
    input.releaseLock();
    hud.showHud(false);
    $('#fail-reason').textContent = reason;
    $('#fail-info').textContent = run.continues > 0 ? `Continues left: ${run.continues}. Retrying keeps your total score (${fmtNum(run.score)}) but loses this level's points.` : 'No continues left!';
    $('#retry-btn').disabled = run.continues <= 0;
    show('failed', { push: false });
  },
  pauseMenu() { pause(); },
};

function pause() {
  if (!game.running || game.state !== 'play') return;
  game.pause(true);
  input.enabled = false;
  hud.showHud(false);
  $('#pause-info').textContent = `${run.def.title} · Level ${run.level} · Score ${fmtNum(run.score + game.levelScore)}`;
  show('pause', { push: false });
  backStack.length = 0;
}
function resume() {
  for (const s of $$('.screen')) s.classList.remove('show');
  current = 'game';
  document.body.dataset.screen = 'game';
  hud.showHud(true);
  input.enabled = true;
  input.clearEdges();
  game.pause(false);
  input.requestLock();
}

function nextLevel() {
  if (run.level >= 40) { run.finished = true; endRun(true); return; }
  run.level += 1;
  briefing();
}

function endRun(victory) {
  if (game.running) game.cleanup();
  input.enabled = false;
  hud.showHud(false);
  game.showcase(run.pet);
  $('#go-kicker').textContent = victory ? '🎉 YOU BEAT THE VACUUM OVERLORD! 🎉' : 'Game over';
  $('#go-score').textContent = `${fmtNum(run.score)} points`;
  $('#go-info').textContent = `${PETS[run.pet].name} the ${PETS[run.pet].species} · ${run.diff.name} · reached level ${run.level} · +${fmtNum(run.xp)} XP this run`;
  $('#name-input').value = settings.name || '';
  $('#submit-status').textContent = run.score > 0 ? '' : 'Score something first to enter the Top 10!';
  $('#name-form').classList.toggle('hidden', run.score <= 0 || !server.scoreSubmit);
  run.submitted = false;
  show('gameover', { push: false });
  audio.playSong('menu', 7);
  if (victory) audio.sfx('fanfare');
}

async function submitScore(e) {
  e.preventDefault();
  if (!run || run.submitted) return;
  const name = $('#name-input').value.trim().slice(0, server.maxNameLength || 16);
  if (!name) return;
  settings.name = name;
  saveSettings();
  const status = $('#submit-status');
  status.textContent = 'Submitting…';
  try {
    const res = await fetch('api/scores', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, score: Math.round(run.score), level: run.level, pet: run.pet, difficulty: run.diff.id, xp: petProgress(run.pet).xp, durationSec: Math.round((performance.now() - run.started) / 1000) }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    run.submitted = true;
    status.textContent = data.rank ? `You placed #${data.rank} on the ${run.diff.name} Top 10!` : `Not quite Top 10 this time. Score saved in your heart.`;
    selected.diff = run.diff.id;
    audio.sfx(data.rank ? 'fanfare' : 'click');
  } catch (err) {
    status.textContent = `Could not submit: ${err.message}`;
  }
}

// --------------------------------------------------------------- scores --

async function renderScores(diffId) {
  $('#score-tabs').replaceChildren(...['all', ...DIFFICULTIES.map((d) => d.id)].map((id) => el('button', {
    class: 'tab' + (id === diffId ? ' on' : ''), role: 'tab', onclick: () => renderScores(id),
  }, id === 'all' ? 'All' : difficulty(id).name)));
  const body = $('#score-body');
  body.replaceChildren(el('tr', {}, el('td', { colspan: 6, class: 'muted', text: 'Loading…' })));
  try {
    const res = await fetch(`api/scores?difficulty=${encodeURIComponent(diffId)}`);
    const data = await res.json();
    const rows = (data.scores || []).slice(0, diffId === 'all' ? 10 : server.scoresPerTable || 10);
    if (!rows.length) { body.replaceChildren(el('tr', {}, el('td', { colspan: 6, class: 'muted', text: 'No scores yet. Be the first legend!' }))); return; }
    body.replaceChildren(...rows.map((r, i) => el('tr', { class: i < 3 ? `medal m${i + 1}` : '' },
      el('td', { text: i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : String(i + 1) }),
      el('td', { text: r.name }),
      el('td', { class: 'num', text: fmtNum(r.score) }),
      el('td', { text: `${EMOJI[r.pet] || ''} ${PETS[r.pet] ? PETS[r.pet].species : r.pet}${diffId === 'all' ? ' · ' + difficulty(r.difficulty).name : ''}` }),
      el('td', { text: String(r.level) }),
      el('td', { text: r.date ? new Date(r.date).toLocaleDateString() : '' }))));
  } catch {
    body.replaceChildren(el('tr', {}, el('td', { colspan: 6, class: 'muted', text: 'The scoreboard is napping (server unreachable).' })));
  }
}

// ------------------------------------------------------------- settings --

function renderSettings(tab) {
  for (const b of $$('#settings-tabs .tab')) b.classList.toggle('on', b.dataset.tab === tab);
  const body = $('#settings-body');
  const row = (label, control, hint) => el('label', { class: 'set-row' }, el('span', { class: 'set-label' }, label, hint ? el('small', { text: hint }) : null), control);
  const toggle = (key, onchange) => { const i = el('input', { type: 'checkbox', class: 'switch' }); i.checked = !!settings[key]; i.addEventListener('change', () => { settings[key] = i.checked; saveSettings(); onchange && onchange(); }); return i; };
  const range = (key, min, max, step, onchange) => { const i = el('input', { type: 'range', min, max, step }); i.value = settings[key]; const out = el('output', { text: String(settings[key]) }); i.addEventListener('input', () => { settings[key] = Number(i.value); out.textContent = i.value; saveSettings(); onchange && onchange(); }); return el('span', { class: 'range' }, i, out); };
  const select = (key, opts, onchange) => { const s = el('select', {}, ...opts.map(([v, l]) => el('option', { value: v, text: l }))); s.value = settings[key]; s.addEventListener('change', () => { settings[key] = s.value; saveSettings(); onchange && onchange(); }); return s; };
  let content;
  switch (tab) {
    case 'controls':
      content = el('div', { class: 'binds' }, el('p', { class: 'muted', text: 'Click a key to rebind it, then press the new key (or mouse button). Esc cancels. Each action has a primary and a secondary key.' }),
        ...ACTIONS.map(([action, label]) => el('div', { class: 'bind-row' }, el('span', { text: label }),
          ...[0, 1].map((slot) => el('button', {
            class: 'btn key', onclick: (e) => {
              const btn = e.currentTarget;
              btn.textContent = 'press a key…';
              btn.classList.add('wait');
              const onMouse = (ev) => { ev.preventDefault(); removeEventListener('mousedown', onMouse, true); input.capture = null; finish('Mouse' + ev.button); };
              setTimeout(() => addEventListener('mousedown', onMouse, true), 50);
              const finish = (code) => {
                removeEventListener('mousedown', onMouse, true);
                if (code !== 'Escape' || action === 'pause') {
                  // a key can only do one thing: remove it from other actions
                  for (const k of Object.keys(settings.keys)) settings.keys[k] = settings.keys[k].filter((c) => c !== code);
                  const keys = settings.keys[action].slice();
                  keys[slot] = code;
                  settings.keys[action] = keys.filter(Boolean);
                  saveSettings();
                }
                renderSettings('controls');
              };
              input.capture = finish;
            },
          }, keyLabel(settings.keys[action][slot]))))),
        el('div', { class: 'row' },
          el('button', { class: 'btn', text: 'Preset: WASD', onclick: () => { settings.keys = structuredClone(DEFAULT_KEYS); saveSettings(); renderSettings('controls'); } }),
          el('button', { class: 'btn', text: 'Preset: arrows + ZXC', onclick: () => { settings.keys = { ...structuredClone(DEFAULT_KEYS), forward: ['ArrowUp'], back: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], jump: ['KeyZ', 'Space'], attack: ['KeyX'], special: ['KeyC'], grab: ['KeyA'], interact: ['KeyS'], trick: ['KeyD'], sprint: ['ShiftLeft'], ragdoll: ['KeyR'], camera: ['KeyV'] }; saveSettings(); renderSettings('controls'); } }),
          el('button', { class: 'btn', text: 'Preset: left-handed (IJKL)', onclick: () => { settings.keys = { ...structuredClone(DEFAULT_KEYS), forward: ['KeyI'], back: ['KeyK'], left: ['KeyJ'], right: ['KeyL'], jump: ['Space'], attack: ['KeyU', 'Mouse0'], special: ['KeyO', 'Mouse2'], grab: ['KeyH'], interact: ['KeyY'], trick: ['KeyN'], sprint: ['ShiftRight'], ragdoll: ['KeyP'], camera: ['KeyM'], pause: ['Escape', 'Backspace'] }; saveSettings(); renderSettings('controls'); } })));
      break;
    case 'look':
      content = el('div', {},
        row('Theme', el('div', { class: 'swatches' }, ...THEMES.map(([id, name]) => el('button', { class: 'swatch' + (settings.theme === id ? ' on' : ''), dataset: { theme: id }, title: name, onclick: () => { settings.theme = id; saveSettings(); applyLook(); renderSettings('look'); } }, name)))),
        row('Fur colour', select('furTint', FUR_TINTS, () => game.showcase(selected.pet)), 'Applies to your pet from the next level'),
        row('Interface size', range('uiScale', 0.75, 2, 0.05, applyLook), 'Bigger for TVs, smaller for phones'),
        row('Minimap', toggle('minimap')));
      break;
    case 'sound':
      content = el('div', {},
        row('Music', toggle('music', () => audio.applyVolumes())),
        row('Music volume', range('musicVolume', 0, 1, 0.05, () => audio.applyVolumes())),
        row('Sound effects', toggle('sfx', () => audio.applyVolumes())),
        row('Effects volume', range('sfxVolume', 0, 1, 0.05, () => { audio.applyVolumes(); audio.sfx('bleat'); })));
      break;
    case 'graphics':
      content = el('div', {},
        row('Quality', select('quality', [['auto', 'Auto'], ['low', 'Low (phones, old laptops)'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra (4K TVs, big GPUs)']], () => game.applySettings()), 'Grass, props and shadows apply from the next level'),
        row('Shadows', toggle('shadows', () => game.applySettings())),
        row('Field of view', range('fov', 50, 100, 1, () => game.applySettings())),
        row('Camera shake', toggle('cameraShake')),
        row('Show FPS', toggle('showFps')));
      break;
    case 'gameplay':
      content = el('div', {},
        row('Camera', select('camera', [['follow', 'Follow (third person)'], ['fpv', 'First-person (FPV)']]), 'V switches during play'),
        row('Look sensitivity', range('sensitivity', 0.2, 3, 0.05)),
        row('Invert look up/down', toggle('invertY')),
        row('Touch controls', select('touchControls', [['auto', 'Auto'], ['on', 'Always'], ['off', 'Never']])),
        row('Player name', (() => { const i = el('input', { maxlength: 16, value: settings.name || '' }); i.addEventListener('change', () => { settings.name = i.value.trim(); saveSettings(); }); return i; })()));
      break;
  }
  body.replaceChildren(content);
}

function renderHelp() {
  $('#help-keys').replaceChildren(...ACTIONS.filter(([a]) => !a.startsWith('answer')).map(([a, label]) => el('tr', {}, el('td', {}, ...settings.keys[a].map((k) => el('kbd', { text: keyLabel(k) }))), el('td', { text: label }))),
    el('tr', {}, el('td', {}, el('kbd', { text: '1' }), el('kbd', { text: '–' }), el('kbd', { text: '4' })), el('td', { text: 'Quiz answers' })),
    el('tr', {}, el('td', {}, el('kbd', { text: 'Mouse' })), el('td', { text: 'Look around (click the game to capture the mouse)' })));
}

// ---------------------------------------------------------------- arcade --

function exitToArcade() {
  if (!isFramed()) return;
  let target = '*';
  try { if (location.ancestorOrigins && location.ancestorOrigins.length) target = location.ancestorOrigins[0]; } catch { /* ignore */ }
  input.releaseLock();
  try { window.parent.postMessage({ source: 'arcade-bridge', type: 'exit', reason: 'menu', game: 'petemulator' }, target); } catch { /* not framed */ }
}

// ----------------------------------------------------------------- boot --

function wire() {
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-go],[data-action],[data-back]');
    if (!t) return;
    audio.unlock();
    audio.sfx('click');
    if (t.hasAttribute('data-back')) { back(); return; }
    if (t.dataset.go) {
      if (t.dataset.go === 'title' && run && game.running) { game.cleanup(); run = null; }
      if (t.dataset.go === 'title') { game.showcase(selected.pet); audio.playSong('menu', 1); backStack.length = 0; }
      show(t.dataset.go);
      return;
    }
    switch (t.dataset.action) {
      case 'exit-arcade': exitToArcade(); break;
      case 'pause': pause(); break;
      case 'resume': resume(); break;
      case 'settings-from-pause': show('settings'); break;
      case 'help-from-pause': show('help'); break;
      case 'restart': game.cleanup(); play(); break;
      case 'quit': game.cleanup(); endRun(false); break;
      case 'quit-submit': endRun(false); break;
      case 'give-up': endRun(false); break;
    }
  });
  $('#start-btn').addEventListener('click', () => { audio.sfx('select'); startRun(); });
  $('#brief-go').addEventListener('click', () => { audio.sfx('select'); play(); });
  $('#next-btn').addEventListener('click', () => { audio.sfx('select'); nextLevel(); });
  $('#retry-btn').addEventListener('click', () => { if (run.continues <= 0) return; run.continues--; play(); });
  $('#name-form').addEventListener('submit', submitScore);
  $('#reset-settings').addEventListener('click', () => { resetSettings(); applyLook(); audio.applyVolumes(); game.applySettings(); renderSettings('controls'); });
  for (const b of $$('#settings-tabs .tab')) b.addEventListener('click', () => renderSettings(b.dataset.tab));
  // keyboard / gamepad shortcuts in menus
  addEventListener('keydown', (e) => {
    if (input.capture) return;
    if (current === 'game') return;
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    if (e.code === 'Escape') {
      if (current === 'pause') { resume(); e.preventDefault(); }
      else if (['settings', 'scores', 'help'].includes(current)) { back(); e.preventDefault(); }
      else if (current === 'select' || current === 'briefing') { show('title', { push: false }); backStack.length = 0; }
    }
    if ((e.code === 'Enter' || e.code === 'NumpadEnter') && current === 'title') { audio.unlock(); show('select'); e.preventDefault(); }
    if (['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.code)) moveFocus(e.code);
  });
  // gamepad navigation in menus
  setInterval(() => {
    if (current === 'game' || current === 'loading') return;
    const ed = input.edges;
    if (ed.has('menuDown')) moveFocus('ArrowDown');
    if (ed.has('menuUp')) moveFocus('ArrowUp');
    if (ed.has('menuOk') && document.activeElement && document.activeElement.click) document.activeElement.click();
    if (ed.has('menuBack')) { if (current === 'pause') resume(); else back(); }
    if (ed.has('pause') && current === 'pause') resume();
    input.clearEdges();
  }, 50);
  addEventListener('blur', () => { if (current === 'game') pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && current === 'game') pause(); });
  // the arcade launcher's bridge freezes us in boss mode via visibilitychange; pausing is right
}

function moveFocus(code) {
  const screen = $(`#${current}`);
  if (!screen) return;
  const items = $$('button:not([disabled]), input, select', screen).filter((b) => b.offsetParent !== null);
  if (!items.length) return;
  const i = items.indexOf(document.activeElement);
  const d = code === 'ArrowDown' || code === 'ArrowRight' ? 1 : -1;
  const next = items[(i + d + items.length) % items.length];
  next.focus();
  next.scrollIntoView({ block: 'nearest' });
}

async function boot() {
  applyLook();
  $('#loading-tip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)];
  try {
    const res = await fetch('api/config');
    if (res.ok) server = { ...server, ...(await res.json()) };
  } catch { /* standalone file mode: defaults */ }
  applyServerDefaults(server);
  selected.pet = PETS[settings.pet] ? settings.pet : 'goat';
  selected.diff = difficulty(settings.difficulty).id;
  selected.level = Math.min(unlockedFor(selected.pet), 40);
  hud = new Hud();
  Object.assign(ui, {
    fxLayer: hud.fxLayer,
    showHud: (on) => hud.showHud(on), updateHud: (g, dt) => hud.updateHud(g, dt), objectives: (l, a) => hud.objectives(l, a),
    prompt: (t) => hud.prompt(t), flash: () => hud.flash(), bossBar: (n, f) => hud.bossBar(n, f),
    quiz: (...a) => hud.quiz(...a), quizClose: () => hud.quizClose(), quizAnswer: (k) => hud.quizAnswer(k),
  });
  Object.defineProperty(ui, 'quizOpen', { get: () => hud.quizOpen });
  const canvas = $('#view');
  try {
    game = new Game(canvas, ui);
  } catch (err) {
    $('#loading-tip').textContent = 'WebGL is not available. The goat cannot render. Try another browser.';
    console.error(err);
    return;
  }
  input.attach(canvas);
  input.setupTouch($('#touch'));
  wire();
  game.showcase(selected.pet);
  $('#tagline').textContent = server.title && server.title !== 'PetEmulator' ? server.title : 'Be the pet. Cause the chaos.';
  setTimeout(() => {
    show('title', { push: false });
    // music needs a gesture; start it on the first one
    const start = () => { audio.unlock(); if (current !== 'game') audio.playSong('menu', 1); removeEventListener('pointerdown', start); removeEventListener('keydown', start); };
    addEventListener('pointerdown', start);
    addEventListener('keydown', start);
  }, 600);
}

boot().then(() => {
  // test hook: ?debug exposes a tiny API for automated smoke tests
  if (!/[?&]debug\b/.test(location.search)) return;
  window.__petemu = {
    game,
    run: () => run,
    play(n, pet = 'goat', diff = 'normal') { selected.pet = pet; selected.diff = diff; selected.level = n; startRun(); play(); },
    finishObjective() { const o = game.objectives[game.objIndex]; if (o && !o.done) o.finish(); if (o) game.completeObjective(); },
    state: () => ({ screen: current, state: game.state, obj: game.objIndex, score: run && run.score, hearts: game.hearts }),
  };
});
export { BOSSES };
