// All sound is synthesized with WebAudio: no audio files. A seeded song
// generator writes a different tune for every level in the style of its
// world (suburb pluck-pop, farm hoedown, city funk, carnival waltz, boss
// metal), and a set of synthesizers makes the effects (bleats, meows,
// barks, ribbits, bonks, explosions and a sad trombone).

import { rng, clamp } from './util.js';
import { settings, onSettings } from './settings.js';

const A4 = 440;
const midiHz = (m) => A4 * Math.pow(2, (m - 69) / 12);

const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  minor: [0, 2, 3, 5, 7, 8, 10],
  harmonic: [0, 2, 3, 5, 7, 8, 11],
  lydian: [0, 2, 4, 6, 7, 9, 11],
};

const PROGRESSIONS = {
  happy: [[0, 5, 3, 4], [0, 3, 4, 0], [0, 4, 5, 3], [3, 4, 0, 5], [0, 1, 4, 0], [0, 3, 0, 4]],
  sad: [[0, 5, 2, 6], [0, 3, 6, 4], [0, 6, 5, 4], [0, 3, 4, 4], [5, 3, 0, 4]],
};

export const STYLES = {
  menu: { tempo: 104, scale: 'major', prog: 'happy', lead: 'whistle', chords: 'pad', bass: 'round', drums: 'chill', meter: 4, swing: 0.12 },
  suburb: { tempo: [112, 128], scale: ['major', 'lydian'], prog: 'happy', lead: ['kazoo', 'marimba', 'whistle'], chords: 'pluck', bass: 'round', drums: 'pop', meter: 4, swing: 0.08 },
  farm: { tempo: [136, 152], scale: ['major', 'mixolydian'], prog: 'happy', lead: ['banjo', 'kazoo'], chords: 'banjo', bass: 'oompa', drums: 'hoedown', meter: 4, swing: 0 },
  city: { tempo: [98, 110], scale: ['dorian', 'minor'], prog: 'sad', lead: ['brass', 'square'], chords: 'stab', bass: 'funk', drums: 'funk', meter: 4, swing: 0.16 },
  carnival: { tempo: [150, 170], scale: ['major', 'harmonic'], prog: 'happy', lead: ['calliope', 'kazoo'], chords: 'calliope', bass: 'oompa', drums: 'waltz', meter: 3, swing: 0 },
  boss: { tempo: [148, 162], scale: ['minor', 'harmonic'], prog: 'sad', lead: ['saw'], chords: 'power', bass: 'drive', drums: 'metal', meter: 4, swing: 0 },
  mega: { tempo: 168, scale: 'harmonic', prog: 'sad', lead: 'saw', chords: 'choir', bass: 'drive', drums: 'metal', meter: 4, swing: 0 },
};

class Audio {
  constructor() {
    this.ctx = null;
    this.song = null;
    this.timer = null;
    this.noiseBuf = null;
    this.muffled = false;
    onSettings(() => this.applyVolumes());
  }

  // must be called from a user gesture
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.master = ctx.createDynamicsCompressor();
    this.master.threshold.value = -14;
    this.master.ratio.value = 4;
    this.master.connect(ctx.destination);
    this.musicBus = ctx.createGain();
    this.musicFilter = ctx.createBiquadFilter();
    this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.value = 18000;
    this.musicBus.connect(this.musicFilter).connect(this.master);
    this.sfxBus = ctx.createGain();
    this.sfxBus.connect(this.master);
    // a short generated room reverb
    this.reverb = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 1.6);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    this.reverb.buffer = ir;
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.22;
    this.reverbSend.connect(this.reverb).connect(this.master);
    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.applyVolumes();
  }

  applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.musicBus.gain.setTargetAtTime(settings.music ? settings.musicVolume * 0.42 : 0, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(settings.sfx ? settings.sfxVolume * 0.9 : 0, t, 0.02);
  }

  // muffle the music (pause menu, quiz)
  muffle(on) {
    if (!this.ctx || this.muffled === on) return;
    this.muffled = on;
    this.musicFilter.frequency.setTargetAtTime(on ? 700 : 18000, this.ctx.currentTime, 0.15);
  }

  // ------------------------------------------------------------- music --
  playSong(styleName, seed) {
    if (!this.ctx) return;
    const key = styleName + ':' + seed;
    if (this.song && this.song.key === key) return;
    this.stopSong();
    this.song = composeSong(STYLES[styleName] || STYLES.suburb, seed);
    this.song.key = key;
    this.song.step = 0;
    this.song.next = this.ctx.currentTime + 0.12;
    this.song.out = this.ctx.createGain();
    this.song.out.gain.value = 1;
    this.song.out.connect(this.musicBus);
    const send = this.ctx.createGain();
    send.gain.value = 0.5;
    this.song.out.connect(send).connect(this.reverbSend);
    this.timer = setInterval(() => this.schedule(), 25);
  }

  stopSong(fade = 0.4) {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.song && this.ctx) {
      const out = this.song.out;
      out.gain.setTargetAtTime(0, this.ctx.currentTime, fade / 4);
      setTimeout(() => out.disconnect(), fade * 1000 + 200);
    }
    this.song = null;
  }

  schedule() {
    const s = this.song;
    if (!s || !this.ctx) return;
    const ahead = this.ctx.currentTime + 0.15;
    while (s.next < ahead) {
      const step = s.step % s.length;
      const sw = step % 2 === 1 ? s.swing * s.stepDur : 0;
      this.playStep(s, step, s.next + sw);
      s.next += s.stepDur;
      s.step++;
    }
  }

  playStep(s, step, t) {
    for (const ev of s.events[step] || []) {
      const d = ev.len * s.stepDur;
      switch (ev.kind) {
        case 'lead': this.inst(s.style.lead, midiHz(ev.note), t, d, ev.vel, s.out); break;
        case 'chord': for (const n of ev.notes) this.inst(s.style.chords, midiHz(n), t, d, ev.vel / ev.notes.length * 1.6, s.out); break;
        case 'bass': this.inst('bass:' + s.style.bass, midiHz(ev.note), t, d, ev.vel, s.out); break;
        case 'drum': this.drum(ev.drum, t, ev.vel, s.out); break;
      }
    }
  }

  osc(type, freq, t, out) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (out) o.connect(out);
    return o;
  }
  env(t, a, peak, dur, rel, out) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
    g.gain.setTargetAtTime(0.0001, t + a + dur, rel);
    if (out) g.connect(out);
    return g;
  }

  inst(name, f, t, d, vel, out) {
    const c = this.ctx;
    const end = t + d + 1.2;
    const v = clamp(vel, 0, 1);
    switch (name) {
      case 'pluck':
      case 'banjo': {
        const g = this.env(t, 0.004, 0.22 * v, 0.01, name === 'banjo' ? 0.09 : 0.16, out);
        const lp = c.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(f * 8, t);
        lp.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.25);
        lp.connect(g);
        const o1 = this.osc(name === 'banjo' ? 'sawtooth' : 'triangle', f, t, lp);
        const o2 = this.osc('square', f * 2.005, t, lp);
        const g2 = c.createGain(); g2.gain.value = 0.25; o2.disconnect(); o2.connect(g2).connect(lp);
        o1.start(t); o2.start(t); o1.stop(end); o2.stop(end);
        break;
      }
      case 'marimba': {
        const g = this.env(t, 0.003, 0.3 * v, 0.02, 0.18, out);
        const o1 = this.osc('sine', f, t, g);
        const g2 = this.env(t, 0.002, 0.08 * v, 0.005, 0.03, out);
        const o2 = this.osc('sine', f * 3.9, t, g2);
        o1.start(t); o2.start(t); o1.stop(end); o2.stop(end);
        break;
      }
      case 'whistle': {
        const g = this.env(t, 0.05, 0.16 * v, d * 0.7, 0.08, out);
        const o = this.osc('sine', f * 2, t, g);
        const lfo = this.osc('sine', 5.5, t);
        const lg = c.createGain(); lg.gain.value = f * 0.025;
        lfo.connect(lg).connect(o.frequency);
        o.start(t); lfo.start(t); o.stop(end); lfo.stop(end);
        break;
      }
      case 'kazoo': {
        // buzzy saw through two formant filters with wobbly vibrato
        const g = this.env(t, 0.03, 0.2 * v, d * 0.8, 0.06, out);
        const bp1 = c.createBiquadFilter(); bp1.type = 'bandpass'; bp1.frequency.value = 900; bp1.Q.value = 3;
        const bp2 = c.createBiquadFilter(); bp2.type = 'bandpass'; bp2.frequency.value = 2400; bp2.Q.value = 4;
        bp1.connect(g); bp2.connect(g);
        const o = this.osc('sawtooth', f, t);
        o.frequency.setValueAtTime(f * 0.94, t);
        o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
        o.connect(bp1); o.connect(bp2);
        const lfo = this.osc('sine', 6.2, t);
        const lg = c.createGain(); lg.gain.value = f * 0.03;
        lfo.connect(lg).connect(o.frequency);
        o.start(t); lfo.start(t); o.stop(end); lfo.stop(end);
        break;
      }
      case 'square':
      case 'calliope': {
        const g = this.env(t, 0.01, (name === 'calliope' ? 0.09 : 0.08) * v, d * 0.85, 0.05, out);
        const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = f * 6; lp.connect(g);
        const o = this.osc(name === 'calliope' ? 'triangle' : 'square', f, t, lp);
        const o2 = this.osc('square', f * 2, t);
        const g2 = c.createGain(); g2.gain.value = name === 'calliope' ? 0.35 : 0.1;
        o2.connect(g2).connect(lp);
        const lfo = this.osc('sine', 7, t);
        const lg = c.createGain(); lg.gain.value = f * 0.012;
        lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
        o.start(t); o2.start(t); lfo.start(t); o.stop(end); o2.stop(end); lfo.stop(end);
        break;
      }
      case 'brass':
      case 'stab': {
        const g = this.env(t, 0.02, (name === 'stab' ? 0.1 : 0.14) * v, name === 'stab' ? 0.05 : d * 0.8, 0.07, out);
        const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2;
        lp.frequency.setValueAtTime(f * 1.2, t);
        lp.frequency.exponentialRampToValueAtTime(f * 7, t + 0.06);
        lp.frequency.exponentialRampToValueAtTime(f * 3, t + 0.3);
        lp.connect(g);
        const o = this.osc('sawtooth', f, t, lp);
        const o2 = this.osc('sawtooth', f * 1.006, t, lp);
        o.start(t); o2.start(t); o.stop(end); o2.stop(end);
        break;
      }
      case 'saw':
      case 'power': {
        const g = this.env(t, 0.01, (name === 'power' ? 0.07 : 0.11) * v, d * 0.8, 0.06, out);
        const sh = c.createWaveShaper(); sh.curve = DIST_CURVE;
        const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = name === 'power' ? 2200 : 3800;
        sh.connect(lp).connect(g);
        for (const det of [0.997, 1.003]) {
          const o = this.osc('sawtooth', f * det, t, sh);
          o.start(t); o.stop(end);
        }
        if (name === 'power') { const o = this.osc('sawtooth', f * 1.498, t, sh); o.start(t); o.stop(end); }
        break;
      }
      case 'pad':
      case 'choir': {
        const g = this.env(t, 0.25, 0.06 * v, d * 0.7, 0.4, out);
        const lp = c.createBiquadFilter(); lp.type = name === 'choir' ? 'bandpass' : 'lowpass';
        lp.frequency.value = name === 'choir' ? 1100 : f * 3; lp.Q.value = name === 'choir' ? 1.4 : 0.7;
        lp.connect(g);
        for (const det of [0.994, 1, 1.006]) { const o = this.osc('sawtooth', f * det, t, lp); o.start(t); o.stop(end + 1); }
        break;
      }
      default: {
        if (name.startsWith('bass:')) {
          const kind = name.slice(5);
          const g = this.env(t, 0.006, (kind === 'drive' ? 0.22 : 0.3) * v, Math.min(d * 0.8, 0.5), 0.05, out);
          const lp = c.createBiquadFilter(); lp.type = 'lowpass';
          lp.frequency.setValueAtTime(kind === 'funk' ? f * 9 : f * 4, t);
          lp.frequency.exponentialRampToValueAtTime(f * 2, t + 0.18);
          lp.Q.value = kind === 'funk' ? 6 : 1;
          lp.connect(g);
          const o = this.osc(kind === 'round' || kind === 'oompa' ? 'triangle' : 'sawtooth', f, t, lp);
          const sub = this.osc('sine', f, t, g);
          o.start(t); sub.start(t); o.stop(end); sub.stop(end);
        }
      }
    }
  }

  noise(t, dur, out) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.connect(out);
    s.start(t, Math.random() * 1.5, dur + 0.05);
    return s;
  }

  drum(kind, t, vel, out) {
    const c = this.ctx;
    const v = clamp(vel, 0, 1.2);
    if (kind === 'kick') {
      const g = this.env(t, 0.002, 0.9 * v, 0.02, 0.09, out);
      const o = this.osc('sine', 150, t, g);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      o.start(t); o.stop(t + 0.5);
    } else if (kind === 'snare' || kind === 'clap') {
      const g = this.env(t, 0.002, (kind === 'clap' ? 0.4 : 0.5) * v, 0.01, kind === 'clap' ? 0.05 : 0.07, out);
      const bp = c.createBiquadFilter(); bp.type = kind === 'clap' ? 'bandpass' : 'highpass';
      bp.frequency.value = kind === 'clap' ? 1500 : 1200;
      bp.connect(g);
      this.noise(t, 0.25, bp);
      if (kind === 'snare') {
        const g2 = this.env(t, 0.002, 0.25 * v, 0.01, 0.04, out);
        const o = this.osc('triangle', 210, t, g2);
        o.start(t); o.stop(t + 0.2);
      }
    } else if (kind === 'hat' || kind === 'openhat') {
      const g = this.env(t, 0.001, 0.13 * v, 0.005, kind === 'openhat' ? 0.09 : 0.022, out);
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7500;
      hp.connect(g);
      this.noise(t, 0.3, hp);
    } else if (kind === 'wood') {
      const g = this.env(t, 0.001, 0.25 * v, 0.005, 0.025, out);
      const o = this.osc('sine', 1100, t, g);
      o.start(t); o.stop(t + 0.15);
    } else if (kind === 'crash') {
      const g = this.env(t, 0.002, 0.18 * v, 0.05, 0.5, out);
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 4000;
      hp.connect(g);
      this.noise(t, 1.8, hp);
    }
  }

  // ------------------------------------------------------------ effects --
  sfx(name, opt = {}) {
    if (!this.ctx || !settings.sfx) return;
    const c = this.ctx;
    const t = c.currentTime + 0.005;
    const out = c.createGain();
    out.gain.value = opt.vol ?? 1;
    out.connect(this.sfxBus);
    const p = opt.pitch ?? 1;
    const rv = c.createGain(); rv.gain.value = 0.25; out.connect(rv).connect(this.reverbSend);
    const fx = SFX[name];
    if (fx) fx(this, t, out, p, opt);
    setTimeout(() => { out.disconnect(); rv.disconnect(); }, 4000);
  }

  sweep(type, f0, f1, t, dur, peak, out) {
    const g = this.env(t, 0.005, peak, dur * 0.6, dur * 0.25, out);
    const o = this.osc(type, f0, t, g);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    o.start(t); o.stop(t + dur + 0.6);
    return o;
  }
}

const DIST_CURVE = (() => {
  const n = 1024, curve = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i / n) * 2 - 1; curve[i] = Math.tanh(x * 3.2); }
  return curve;
})();

// voice helper: a buzzy source through a moving formant filter
function voice(a, t, out, { f0, f1, dur, formant0, formant1, vib = 0, vibRate = 7, type = 'sawtooth', peak = 0.35, q = 5 }) {
  const c = a.ctx;
  const g = a.env(t, 0.02, peak, dur * 0.75, dur * 0.15, out);
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
  bp.frequency.setValueAtTime(formant0, t);
  bp.frequency.linearRampToValueAtTime(formant1, t + dur);
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = formant1 * 2.5;
  bp.connect(g);
  lp.connect(g);
  const o = a.osc(type, f0, t);
  o.frequency.linearRampToValueAtTime(f1, t + dur);
  o.connect(bp);
  const og = c.createGain(); og.gain.value = 0.25; o.connect(og).connect(lp);
  if (vib) {
    const lfo = a.osc('sine', vibRate, t);
    const lg = c.createGain(); lg.gain.value = vib;
    lfo.connect(lg).connect(o.frequency);
    lfo.start(t); lfo.stop(t + dur + 0.5);
  }
  o.start(t); o.stop(t + dur + 0.5);
}

const SFX = {
  bleat: (a, t, out, p) => voice(a, t, out, { f0: 330 * p, f1: 300 * p, dur: 0.7, formant0: 700, formant1: 1100, vib: 38 * p, vibRate: 11 }),
  baa: (a, t, out, p) => voice(a, t, out, { f0: 240 * p, f1: 210 * p, dur: 0.75, formant0: 600, formant1: 950, vib: 22 * p, vibRate: 9 }),
  meow: (a, t, out, p) => voice(a, t, out, { f0: 520 * p, f1: 420 * p, dur: 0.55, formant0: 900, formant1: 2200, type: 'triangle', peak: 0.45, q: 3 }),
  bark: (a, t, out, p) => {
    voice(a, t, out, { f0: 240 * p, f1: 150 * p, dur: 0.16, formant0: 1200, formant1: 600, peak: 0.6, q: 2 });
    const bp = a.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900 * p;
    const g = a.env(t, 0.003, 0.3, 0.04, 0.03, out); bp.connect(g); a.noise(t, 0.15, bp);
  },
  yip: (a, t, out, p) => voice(a, t, out, { f0: 700 * p, f1: 500 * p, dur: 0.12, formant0: 1800, formant1: 1200, peak: 0.5, q: 2 }),
  ribbit: (a, t, out, p) => {
    for (let i = 0; i < 2; i++) voice(a, t + i * 0.16, out, { f0: 120 * p, f1: 140 * p, dur: 0.12, formant0: 500, formant1: 900, type: 'square', peak: 0.4, q: 3, vib: 60, vibRate: 45 });
  },
  jump: (a, t, out, p) => a.sweep('square', 220 * p, 660 * p, t, 0.16, 0.08, out),
  boing: (a, t, out, p) => {
    const o = a.sweep('sine', 150 * p, 600 * p, t, 0.35, 0.35, out);
    const lfo = a.osc('sine', 22, t); const lg = a.ctx.createGain(); lg.gain.value = 60;
    lfo.connect(lg).connect(o.frequency); lfo.start(t); lfo.stop(t + 0.5);
  },
  land: (a, t, out) => { const g = a.env(t, 0.002, 0.25, 0.01, 0.04, out); const lp = a.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; lp.connect(g); a.noise(t, 0.1, lp); },
  bonk: (a, t, out, p) => {
    a.sweep('sine', 380 * p, 120 * p, t, 0.18, 0.6, out);
    const g = a.env(t, 0.001, 0.4, 0.005, 0.03, out); const bp = a.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2500; bp.connect(g); a.noise(t, 0.06, bp);
  },
  whoosh: (a, t, out, p) => {
    const bp = a.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.5;
    bp.frequency.setValueAtTime(400 * p, t); bp.frequency.exponentialRampToValueAtTime(2600 * p, t + 0.25);
    const g = a.env(t, 0.08, 0.35, 0.08, 0.08, out); bp.connect(g); a.noise(t, 0.4, bp);
  },
  crash: (a, t, out, p) => {
    for (let i = 0; i < 5; i++) {
      const bp = a.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = (900 + Math.random() * 4000) * p; bp.Q.value = 6;
      const g = a.env(t + i * 0.03, 0.002, 0.35, 0.02, 0.12, out); bp.connect(g); a.noise(t + i * 0.03, 0.4, bp);
    }
  },
  explosion: (a, t, out) => {
    const lp = a.ctx.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3000, t); lp.frequency.exponentialRampToValueAtTime(120, t + 1.2);
    const g = a.env(t, 0.005, 1.0, 0.15, 0.45, out); lp.connect(g); a.noise(t, 1.8, lp);
    a.sweep('sine', 120, 30, t, 0.6, 0.8, out);
  },
  pickup: (a, t, out, p) => { a.sweep('square', 880 * p, 880 * p, t, 0.06, 0.07, out); a.sweep('square', 1320 * p, 1320 * p, t + 0.07, 0.12, 0.07, out); },
  chomp: (a, t, out, p) => { for (let i = 0; i < 3; i++) { const g = a.env(t + i * 0.09, 0.002, 0.3, 0.02, 0.03, out); const bp = a.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700 * p; bp.connect(g); a.noise(t + i * 0.09, 0.08, bp); } },
  powerup: (a, t, out, p) => { [0, 4, 7, 12].forEach((n, i) => a.sweep('triangle', 523 * p * Math.pow(2, n / 12), 523 * p * Math.pow(2, n / 12), t + i * 0.07, 0.1, 0.12, out)); },
  objective: (a, t, out) => { [0, 4, 7, 12, 16].forEach((n, i) => a.sweep('square', 392 * Math.pow(2, n / 12), 392 * Math.pow(2, n / 12), t + i * 0.08, 0.14, 0.07, out)); },
  right: (a, t, out) => { [0, 7, 12].forEach((n, i) => a.sweep('triangle', 660 * Math.pow(2, n / 12), 660 * Math.pow(2, n / 12), t + i * 0.09, 0.15, 0.18, out)); },
  wrong: (a, t, out) => { a.sweep('sawtooth', 180, 90, t, 0.5, 0.2, out); },
  trombone: (a, t, out) => {
    // wah wah wah waaaah
    [[311, 0.35], [294, 0.35], [277, 0.35], [262, 1.3]].reduce((tt, [f, d]) => {
      voice(a, tt, out, { f0: f, f1: f * (d > 1 ? 0.97 : 1), dur: d, formant0: 500, formant1: 900, vib: d > 1 ? 9 : 0, vibRate: 5, peak: 0.4, q: 2 });
      return tt + d + 0.05;
    }, t);
  },
  fanfare: (a, t, out) => {
    [[0, 0.12], [0, 0.12], [0, 0.12], [5, 0.36], [9, 0.2], [7, 0.12], [12, 0.6]].reduce((tt, [n, d]) => {
      a.inst('brass', 392 * Math.pow(2, n / 12), tt, d, 1, out);
      return tt + d;
    }, t);
  },
  hey: (a, t, out, p) => voice(a, t, out, { f0: 160 * p, f1: 120 * p, dur: 0.3, formant0: 700, formant1: 1600, peak: 0.4, q: 3 }),
  aww: (a, t, out, p) => voice(a, t, out, { f0: 260 * p, f1: 190 * p, dur: 0.9, formant0: 800, formant1: 600, peak: 0.35, q: 3, vib: 6, vibRate: 5 }),
  honk: (a, t, out, p) => { voice(a, t, out, { f0: 330 * p, f1: 330 * p, dur: 0.35, formant0: 1200, formant1: 1200, type: 'square', peak: 0.35, q: 1.5 }); voice(a, t, out, { f0: 415 * p, f1: 415 * p, dur: 0.35, formant0: 1200, formant1: 1200, type: 'square', peak: 0.25, q: 1.5 }); },
  splash: (a, t, out) => { const lp = a.ctx.createBiquadFilter(); lp.type = 'bandpass'; lp.frequency.setValueAtTime(2500, t); lp.frequency.exponentialRampToValueAtTime(500, t + 0.5); const g = a.env(t, 0.01, 0.5, 0.1, 0.2, out); lp.connect(g); a.noise(t, 0.9, lp); },
  net: (a, t, out) => a.sweep('sawtooth', 900, 200, t, 0.3, 0.12, out),
  hurt: (a, t, out, p) => { a.sweep('square', 600 * p, 150 * p, t, 0.25, 0.15, out); },
  roar: (a, t, out, p) => {
    voice(a, t, out, { f0: 80 * p, f1: 55 * p, dur: 1.2, formant0: 400, formant1: 300, peak: 0.6, q: 1.2, vib: 8, vibRate: 16 });
    const lp = a.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; const g = a.env(t, 0.1, 0.4, 0.8, 0.3, out); lp.connect(g); a.noise(t, 1.4, lp);
  },
  vacuum: (a, t, out) => { const bp = a.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(3000, t + 1.5); bp.Q.value = 3; const g = a.env(t, 0.3, 0.5, 1.2, 0.3, out); bp.connect(g); a.noise(t, 2, bp); },
  click: (a, t, out) => a.sweep('square', 1400, 1400, t, 0.025, 0.05, out),
  select: (a, t, out) => { a.sweep('triangle', 660, 990, t, 0.08, 0.15, out); },
  tick: (a, t, out) => a.sweep('sine', 1800, 1800, t, 0.03, 0.1, out),
  levelup: (a, t, out) => { [0, 4, 7, 11, 12, 16, 19, 24].forEach((n, i) => a.sweep('square', 330 * Math.pow(2, n / 12), 330 * Math.pow(2, n / 12), t + i * 0.06, 0.09, 0.06, out)); },
  fart: (a, t, out) => { voice(a, t, out, { f0: 95, f1: 70, dur: 0.55, formant0: 250, formant1: 180, type: 'sawtooth', peak: 0.55, q: 1, vib: 25, vibRate: 32 }); },
  quack: (a, t, out, p) => voice(a, t, out, { f0: 420 * p, f1: 300 * p, dur: 0.18, formant0: 1400, formant1: 900, type: 'square', peak: 0.4, q: 4 }),
};

// ---------------------------------------------------------------------------
// Song generator: a 16 bar loop (A A' B B') from a seed and a style.

function composeSong(style, seed) {
  const r = rng(seed * 7919 + 17);
  const pickv = (v) => (Array.isArray(v) ? r.pick(v) : v);
  const tempo = Array.isArray(style.tempo) ? r.int(style.tempo[0], style.tempo[1]) : style.tempo;
  const scaleName = pickv(style.scale);
  const scale = SCALES[scaleName];
  const root = 48 + r.int(0, 11) - (r() < 0.5 ? 0 : 0);
  const meter = style.meter;
  const stepsPerBar = meter * 4;
  const bars = 16;
  const st = { lead: pickv(style.lead), chords: style.chords, bass: style.bass, drums: style.drums };
  const progs = PROGRESSIONS[scaleName === 'major' || scaleName === 'lydian' || scaleName === 'mixolydian' ? 'happy' : style.prog];
  const progA = r.pick(progs), progB = r.pick(progs);
  const events = Array.from({ length: bars * stepsPerBar }, () => []);
  const deg = (d, oct = 0) => root + scale[((d % 7) + 7) % 7] + 12 * (Math.floor(d / 7) + oct);

  // rhythm templates for the melody (per bar, 1 = note start)
  const rhythms4 = [
    [1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    [1, 0, 1, 0, 1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0],
    [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 0, 0],
    [0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0],
    [1, 1, 1, 0, 1, 0, 0, 0, 1, 1, 1, 0, 1, 0, 0, 0],
    [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0],
  ];
  const rhythms3 = [
    [1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0],
    [1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0],
  ];
  const rhythms = meter === 3 ? rhythms3 : rhythms4;
  const motifA = [r.pick(rhythms), r.pick(rhythms)];
  const motifB = [r.pick(rhythms), r.pick(rhythms)];
  let mel = 7 + r.int(0, 4);

  for (let bar = 0; bar < bars; bar++) {
    const section = bar < 8 ? 'A' : 'B';
    const prog = section === 'A' ? progA : progB;
    const chordDeg = prog[bar % 4];
    const base = bar * stepsPerBar;
    const chordTones = [chordDeg, chordDeg + 2, chordDeg + 4];
    // chords
    if (st.chords === 'pad' || st.chords === 'choir') {
      events[base].push({ kind: 'chord', notes: chordTones.map((d) => deg(d, 1)), len: stepsPerBar, vel: 0.8 });
    } else if (st.chords === 'calliope' || meter === 3) {
      for (const b of [1, 2]) events[base + b * 4].push({ kind: 'chord', notes: chordTones.map((d) => deg(d, 1)), len: 2, vel: 0.5 });
    } else if (st.chords === 'stab') {
      for (const s of [2, 6, 11, 14]) if (r() < 0.8) events[base + s].push({ kind: 'chord', notes: chordTones.map((d) => deg(d, 1)), len: 1, vel: 0.6 });
    } else if (st.chords === 'power') {
      events[base].push({ kind: 'chord', notes: [deg(chordDeg, 0), deg(chordDeg + 7, 0)], len: 8, vel: 0.7 });
      events[base + 8].push({ kind: 'chord', notes: [deg(chordDeg, 0), deg(chordDeg + 7, 0)], len: 8, vel: 0.7 });
    } else {
      // pluck / banjo arpeggio
      const pattern = st.chords === 'banjo' ? [0, 1, 2, 1, 0, 2, 1, 2] : [0, 1, 2, 1];
      const every = st.chords === 'banjo' ? 2 : 4;
      for (let s = 0, i = 0; s < stepsPerBar; s += every, i++) {
        events[base + s].push({ kind: 'chord', notes: [deg(chordTones[pattern[i % pattern.length]], 1)], len: every, vel: 0.5 });
      }
    }
    // bass
    if (st.bass === 'oompa') {
      for (let b = 0; b < meter; b++) {
        const note = b === 0 ? deg(chordDeg, -1) : (meter === 3 ? null : deg(chordDeg + 4, -1));
        if (note && (b % 2 === 0 || meter === 4)) events[base + b * 4].push({ kind: 'bass', note: b % 2 ? deg(chordDeg + 4, -1) : deg(chordDeg, -1), len: 2, vel: 0.8 });
      }
    } else if (st.bass === 'funk') {
      const fp = [0, 3, 6, 8, 10, 11, 14];
      for (const s of fp) if (s === 0 || r() < 0.7) events[base + s].push({ kind: 'bass', note: deg(chordDeg + (s === 10 ? 7 : s === 14 ? 6 : 0), -1), len: 1, vel: s === 0 ? 1 : 0.7 });
    } else if (st.bass === 'drive') {
      for (let s = 0; s < stepsPerBar; s += 2) events[base + s].push({ kind: 'bass', note: deg(chordDeg, -1), len: 1.6, vel: 0.8 });
    } else {
      events[base].push({ kind: 'bass', note: deg(chordDeg, -1), len: 6, vel: 0.9 });
      events[base + Math.floor(stepsPerBar * 0.625)].push({ kind: 'bass', note: deg(chordDeg + 4, -1), len: 2, vel: 0.7 });
    }
    // drums
    addDrums(events, base, stepsPerBar, st.drums, bar, r);
    // melody: chord tones on strong beats, stepwise motion otherwise
    const motif = (section === 'A' ? motifA : motifB)[bar % 2];
    const variation = bar % 8 >= 4;
    for (let s = 0; s < stepsPerBar; s++) {
      if (!motif[s]) continue;
      if (variation && r() < 0.15) continue;
      const strong = s % 4 === 0;
      if (strong) {
        let best = mel, bd = 99;
        for (const ct of chordTones) for (const o of [0, 7, 14]) { const c2 = ct + o; const dd = Math.abs(c2 - mel); if (dd < bd && c2 >= 4 && c2 <= 16) { bd = dd; best = c2; } }
        mel = best;
      } else {
        mel += r.pick([-2, -1, -1, 1, 1, 2, 0]);
        mel = clamp(mel, 4, 16);
      }
      let len = 1;
      while (s + len < stepsPerBar && !motif[s + len] && len < 4) len++;
      events[base + s].push({ kind: 'lead', note: deg(mel, 1), len: len * 0.9, vel: strong ? 0.9 : 0.7 });
    }
    // phrase ending: land on the root
    if (bar % 4 === 3) {
      const s = stepsPerBar - 4;
      events[base + s] = events[base + s].filter((e) => e.kind !== 'lead');
      events[base + s].push({ kind: 'lead', note: deg(section === 'A' ? 7 : 9, 1), len: 3.5, vel: 0.8 });
    }
  }
  return {
    style: st,
    events,
    length: events.length,
    stepDur: 60 / tempo / 4,
    swing: style.swing || 0,
  };
}

function addDrums(events, base, n, kind, bar, r) {
  const put = (s, drum, vel = 1) => events[base + s].push({ kind: 'drum', drum, vel });
  const fill = bar % 4 === 3;
  if (kind === 'waltz') {
    put(0, 'kick'); put(4, 'hat', 0.8); put(8, 'hat', 0.8);
    if (bar % 2) put(10, 'wood', 0.7);
    if (fill) put(8, 'snare', 0.8);
    return;
  }
  if (kind === 'chill') {
    put(0, 'kick', 0.8); put(8, 'clap', 0.5);
    for (let s = 2; s < n; s += 4) put(s, 'hat', 0.6);
    if (r() < 0.5) put(10, 'kick', 0.5);
    return;
  }
  if (kind === 'hoedown') {
    for (let s = 0; s < n; s += 4) put(s, 'kick', 0.9);
    for (let s = 2; s < n; s += 4) put(s, 'snare', 0.55);
    for (let s = 0; s < n; s += 2) put(s, 'wood', 0.25);
    if (fill) for (let s = 12; s < 16; s++) put(s, 'snare', 0.5);
    return;
  }
  if (kind === 'funk') {
    put(0, 'kick'); put(7, 'kick', 0.6); put(10, 'kick', 0.8);
    put(4, 'snare'); put(12, 'snare');
    for (let s = 0; s < n; s++) put(s, s % 4 === 2 ? 'openhat' : 'hat', s % 2 ? 0.35 : 0.6);
    if (fill) { put(14, 'snare', 0.6); put(15, 'snare', 0.8); }
    return;
  }
  if (kind === 'metal') {
    for (let s = 0; s < n; s += 2) put(s, 'kick', 0.85);
    put(4, 'snare'); put(12, 'snare');
    for (let s = 0; s < n; s += 2) put(s, 'hat', 0.5);
    if (bar % 8 === 0) put(0, 'crash');
    if (fill) for (let s = 8; s < 16; s += 1) put(s, 'snare', 0.4 + s / 30);
    return;
  }
  // pop
  put(0, 'kick'); put(8, 'kick'); if (r() < 0.6) put(10, 'kick', 0.6);
  put(4, 'clap', 0.7); put(12, 'clap', 0.7);
  for (let s = 0; s < n; s += 2) put(s, 'hat', s % 4 ? 0.4 : 0.6);
  if (fill) { put(13, 'snare', 0.5); put(14, 'snare', 0.6); put(15, 'snare', 0.8); }
  if (bar % 8 === 0) put(0, 'crash', 0.6);
}

export const audio = new Audio();
