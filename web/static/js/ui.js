// HUD widgets: hearts, stamina, timer, score, combo, objective panel,
// minimap, boss bar, toasts, prompts and the quiz dialog.

import { $, el, fmtTime, fmtNum } from './util.js';
import { settings } from './settings.js';
import { t } from './i18n.js';
import { audio } from './audio.js';

export class Hud {
  constructor() {
    this.fxLayer = $('#fx-layer');
    this.hearts = $('#hud-hearts');
    this.stamina = $('#hud-stamina');
    this.timer = $('#hud-timer');
    this.score = $('#hud-score');
    this.comboEl = $('#hud-combo');
    this.objective = $('#hud-objective');
    this.toastsEl = $('#toasts');
    this.promptEl = $('#hud-prompt');
    this.mini = $('#minimap');
    this.miniCtx = this.mini.getContext('2d');
    this.fps = $('#fps');
    this.quizOpen = false;
    this.quizCb = null;
    this.lastHearts = -1;
    this.lastPrompt = undefined;
    this.miniT = 0;
  }

  showHud(on) {
    $('#hud').classList.toggle('show', on);
    this.updateTouchVisibility(on);
  }

  updateTouchVisibility(on) {
    const mode = settings.touchControls;
    const touch = mode === 'on' || (mode === 'auto' && matchMedia('(pointer: coarse)').matches);
    $('#touch').classList.toggle('show', on && touch);
  }

  objectives(list, active) {
    this.objList = list;
    this.objective.replaceChildren(
      el('div', { class: 'obj-head', text: t('hud.objective', { i: Math.min(active + 1, list.length), n: list.length }) }),
      ...list.map((o, i) => el('div', { class: 'obj' + (i < active ? ' done' : i === active ? ' active' : '') },
        el('span', { class: 'obj-check', text: i < active ? '✔' : i === active ? '➤' : '○' }),
        el('span', { class: 'obj-text', text: o.spec.text }),
        i === active ? el('span', { class: 'obj-prog', dataset: { prog: '1' } }) : null)),
    );
    this.progEl = this.objective.querySelector('[data-prog]');
  }

  updateHud(game, dt) {
    if (!game.player) return;
    const p = game.player;
    const h = Math.ceil(game.hearts * 2) / 2;
    if (h !== this.lastHearts || game.maxHearts !== this.lastMax) {
      this.lastHearts = h;
      this.lastMax = game.maxHearts;
      const items = [];
      for (let i = 0; i < game.maxHearts; i++) items.push(el('span', { class: 'heart' + (h >= i + 1 ? '' : h >= i + 0.5 ? ' half' : ' empty'), text: '♥' }));
      this.hearts.replaceChildren(...items);
    }
    this.stamina.style.width = `${(p.stamina / p.maxStamina) * 100}%`;
    this.stamina.classList.toggle('low', p.exhausted);
    this.timer.textContent = fmtTime(game.timeLeft);
    this.timer.classList.toggle('urgent', game.timeLeft < 15);
    this.score.textContent = fmtNum(game.run.score + game.levelScore);
    const mult = 1 + Math.min(9, Math.floor(game.combo / 3)) * 0.5;
    this.comboEl.textContent = game.combo > 2 ? t('hud.combo', { mult }) : '';
    const o = game.objectives[game.objIndex];
    if (o && this.progEl) this.progEl.textContent = o.progress();
    this.fps.textContent = settings.showFps ? t('hud.fps', { n: Math.round(game.fpsAvg) }) : '';
    $('#crosshair').classList.toggle('show', settings.camera === 'fpv');
    this.miniT -= dt;
    if (settings.minimap && this.miniT <= 0) { this.miniT = 0.1; this.drawMinimap(game); }
    this.mini.classList.toggle('hidden', !settings.minimap);
  }

  drawMinimap(game) {
    const c = this.miniCtx;
    const S = this.mini.width;
    const pp = game.player.body.pos;
    const scale = S / 90; // 90 m across
    const yaw = game.camYaw;
    c.clearRect(0, 0, S, S);
    c.save();
    c.beginPath(); c.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2); c.clip();
    c.fillStyle = 'rgba(20,40,25,0.72)'; c.fillRect(0, 0, S, S);
    c.translate(S / 2, S / 2);
    c.rotate(yaw + Math.PI);
    const tx = (p) => [(p.x - pp.x) * scale * -1, (p.z - pp.z) * scale];
    // statics (houses etc.)
    c.fillStyle = 'rgba(255,255,255,0.22)';
    for (const b of game.physics.statics) {
      if (b.maxY < 1.2 || b.tag === 'tree' || b.tag === 'roof') continue;
      const x0 = (b.minX - pp.x) * scale * -1, x1 = (b.maxX - pp.x) * scale * -1, z0 = (b.minZ - pp.z) * scale, z1 = (b.maxZ - pp.z) * scale;
      if (Math.abs(x0) > S || Math.abs(z0) > S) continue;
      c.fillRect(Math.min(x0, x1), Math.min(z0, z1), Math.abs(x1 - x0), Math.abs(z1 - z0));
    }
    const dot = (p, color, r = 4) => { const [x, y] = tx(p); c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); };
    for (const n of game.npcs) dot(n.pos, n.catcher ? '#ff4d4d' : n.isAnimal ? '#ff8fc4' : 'rgba(255,255,255,0.65)', n.catcher ? 4 : 2.5);
    const o = game.objectives[game.objIndex];
    if (o && o.markers) for (const m of o.markers()) dot(m, '#ffd23f', 3.5);
    if (game.boss) dot(game.boss.pos, '#ff2d55', 8);
    const t = o && !o.done ? o.target() : null;
    if (t) {
      let [x, y] = tx(t);
      const d = Math.hypot(x, y), R = S / 2 - 10;
      if (d > R) { x *= R / d; y *= R / d; }
      c.fillStyle = '#ffd23f'; c.strokeStyle = '#000'; c.lineWidth = 2;
      c.beginPath(); c.arc(x, y, 7, 0, Math.PI * 2); c.fill(); c.stroke();
    }
    c.restore();
    // the player arrow, always pointing up the screen = camera forward
    c.save();
    c.translate(S / 2, S / 2);
    c.rotate(-(game.player.heading - yaw));
    c.fillStyle = '#7ed957'; c.strokeStyle = '#fff'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, -9); c.lineTo(7, 7); c.lineTo(0, 3); c.lineTo(-7, 7); c.closePath(); c.fill(); c.stroke();
    c.restore();
    c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 3;
    c.beginPath(); c.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2); c.stroke();
  }

  toast(text, cls = '') {
    const t = el('div', { class: 'toast ' + cls, text });
    this.toastsEl.append(t);
    while (this.toastsEl.children.length > 4) this.toastsEl.firstChild.remove();
    setTimeout(() => t.classList.add('out'), cls === 'big' || cls === 'boss' || cls === 'mutator' ? 2600 : 1800);
    setTimeout(() => t.remove(), 3200);
  }

  prompt(text) {
    if (text === this.lastPrompt) return;
    this.lastPrompt = text;
    this.promptEl.textContent = text || '';
    this.promptEl.classList.toggle('hidden', !text);
  }

  flash() {
    const f = $('#flash');
    f.classList.remove('on');
    void f.offsetWidth;
    f.classList.add('on');
  }

  bossBar(name, frac) {
    const bar = $('#boss-bar');
    if (!name) { bar.classList.add('hidden'); return; }
    bar.classList.remove('hidden');
    $('#boss-name').textContent = name;
    $('#boss-fill').style.width = `${Math.max(0, frac) * 100}%`;
  }

  quiz(q, i, n, cb) {
    this.quizOpen = true;
    this.quizCb = cb;
    this.quizLocked = false;
    $('#quiz-count').textContent = `(${i}/${n})`;
    $('#quiz-q').textContent = q.q;
    $('#quiz-answers').replaceChildren(...q.answers.map((a, k) => el('button', { class: 'btn answer', onclick: () => this.quizAnswer(k) }, el('kbd', { text: String(k + 1) }), ' ', a)));
    $('#quiz').classList.add('show');
    audio.muffle(true);
  }
  quizAnswer(k) {
    if (!this.quizOpen || this.quizLocked) return;
    this.quizLocked = true;
    const btns = $('#quiz-answers').children;
    if (btns[k]) btns[k].classList.add('picked');
    const cb = this.quizCb;
    if (cb) cb(k);
  }
  quizClose() {
    this.quizOpen = false;
    $('#quiz').classList.remove('show');
    audio.muffle(false);
  }
}
