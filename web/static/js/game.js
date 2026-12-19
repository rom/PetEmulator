// The game: renderer, scene, camera (follow and first-person), the update
// loop, scoring and chaos combos, explosions, mutators and the level flow.

import * as THREE from '../vendor/three.module.min.js';
import { Physics } from './physics.js';
import { buildWorld, makeProp } from './world.js';
import { Player } from './player.js';
import { NPC } from './npcs.js';
import { FX } from './fx.js';
import { makeObjective } from './missions.js';
import { audio } from './audio.js';
import { input } from './input.js';
import { settings } from './settings.js';
import { setAnisotropy, tex } from './textures.js';
import { buildSnout, buildPet, PETS } from './pets.js';
import { MUTATORS } from './levels.js';
import { rng, clamp, damp, TAU } from './util.js';

const QUALITY = {
  low: { pr: 0.75, shadows: false, shadowMap: 1024, grass: 0.15, props: 0.6, aa: false },
  medium: { pr: 1, shadows: true, shadowMap: 1024, grass: 0.45, props: 0.8, aa: true },
  high: { pr: 1.5, shadows: true, shadowMap: 2048, grass: 1, props: 1, aa: true },
  ultra: { pr: 2, shadows: true, shadowMap: 4096, grass: 1.6, props: 1.2, aa: true },
};

const AMBIENT = {
  suburb: ['kid', 'granny', 'mailman', 'jogger', 'neighbour', 'kid', 'tourist', 'neighbour'],
  farm: ['farmer', 'farmer', 'kid', 'granny', 'tourist'],
  city: ['chef', 'tourist', 'jogger', 'mailman', 'kid', 'granny', 'officer'],
  carnival: ['clown', 'clown', 'kid', 'tourist', 'astronaut', 'kid', 'chef'],
};

export class Game {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ui = ui;
    this.quality = this.pickQuality();
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.quality.aa, powerPreference: 'high-performance', stencil: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    setAnisotropy(Math.min(8, this.renderer.capabilities.getMaxAnisotropy()));
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(settings.fov, 1, 0.08, 700);
    this.scene.add(this.camera);
    this.physics = new Physics();
    this.physics.onImpact = (b, speed, other) => this.onImpact(b, speed, other);
    this.fx = new FX(this, ui.fxLayer);
    this.timeUniform = { value: 0 };
    this.time = 0;
    this.running = false;
    this.paused = false;
    this.camYaw = 0;
    this.camPitch = 0.25;
    this.camDist = 6;
    this.camPos = new THREE.Vector3(0, 5, -8);
    this.fpsAvg = 60;
    this.prScale = 1;
    this.lastFrame = performance.now();
    this.arrow = this.makeArrow();
    this.resize();
    addEventListener('resize', () => this.resize());
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  pickQuality() {
    let q = settings.quality;
    if (q === 'auto') {
      const mobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/.test(navigator.userAgent);
      q = mobile ? 'medium' : 'high';
    }
    const Q = { ...QUALITY[q] || QUALITY.high, name: q };
    Q.shadows = Q.shadows && settings.shadows;
    return Q;
  }

  applySettings() {
    const q = this.pickQuality();
    const needReload = q.name !== this.quality.name;
    this.quality = q;
    this.camera.fov = settings.fov;
    this.camera.updateProjectionMatrix();
    if (this.world) this.world.sun.castShadow = q.shadows;
    this.resize();
    return needReload;
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    // keep the pixel count sane on 4K TVs and phones with 3x screens
    let pr = Math.min(devicePixelRatio || 1, this.quality.pr) * this.prScale;
    const maxPixels = 3840 * 2160 * 0.75;
    if (w * h * pr * pr > maxPixels) pr = Math.sqrt(maxPixels / (w * h));
    this.renderer.setPixelRatio(Math.max(0.5, pr));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.w = w; this.h = h;
  }

  makeArrow() {
    // a flat glowing chevron that circles the pet and points at the goal
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.55); shape.lineTo(0.42, -0.25); shape.lineTo(0, -0.05); shape.lineTo(-0.42, -0.25); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false });
    geo.rotateX(Math.PI / 2);
    const m = new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.92, depthTest: false });
    const chevron = new THREE.Mesh(geo, m);
    chevron.renderOrder = 20;
    const g = new THREE.Group();
    chevron.rotation.y = Math.PI;
    chevron.position.z = 0;
    const holder = new THREE.Group();
    holder.add(chevron);
    g.add(holder);
    g.userData.holder = holder;
    return g;
  }

  // ------------------------------------------------------------ level --

  startLevel(level, run, progress) {
    this.cleanup();
    this.level = level;
    this.run = run;
    this.diff = run.diff;
    this.rng = rng(level.n * 1337 + 7);
    this.levelFlavour = { candy: { goat: 'goat candy', sheep: 'sheep candy', cat: 'catnip candy', kitten: 'kitty treats', dog: 'dog biscuits', puppy: 'puppy chow', frog: 'bug bonbons' }[run.pet] };
    this.props = [];
    this.npcs = [];
    this.boss = null;
    this.chaos = 0;
    this.levelScore = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.time = 0;
    this.gravityScale = 1;
    this.speedScale = 1;
    this.jumpScale = 1;
    this.physics.gravity = 22;
    this.physics.bounciness = 1;
    this.physics.slippery = 1;
    this.disco = false;
    this.rain = null;
    this.scene.add(this.camera);
    this.scene.add(this.arrow);
    this.fx.attach(this.scene);
    this.world = buildWorld(this, level);
    // the pet
    this.pet = { id: run.pet, def: PETS[run.pet] };
    this.player = new Player(this, run.pet, progress);
    this.scene.add(this.player.root);
    this.physics.add(this.player.body);
    const hearts = Math.max(1, this.pet.def.hearts + this.diff.hearts + Math.floor((progress.wins || 0) / 15));
    this.maxHearts = hearts;
    this.hearts = hearts;
    const sp = this.world.spawn.clone();
    for (let i = 0; i < 30; i++) {
      let blocked = false;
      for (const b of this.physics.nearStatics(sp, 1.5)) if (sp.x > b.minX - 1.5 && sp.x < b.maxX + 1.5 && sp.z > b.minZ - 1.5 && sp.z < b.maxZ + 1.5) blocked = true;
      if (!blocked && !this.physics.inWater(sp)) break;
      sp.z += 2;
    }
    this.world.spawn.copy(sp);
    this.player.spawn(sp);
    this.camYaw = 0;
    this.snout = buildSnout(run.pet, settings.furTint);
    this.camera.add(this.snout);
    this.snout.visible = false;
    // mutators
    for (const m of level.mutators) this.applyMutator(m);
    // ambient townsfolk
    const types = AMBIENT[level.theme];
    const n = level.boss ? 4 : 12;
    for (let i = 0; i < n; i++) {
      const p = this.rng.pick(this.world.spots);
      this.spawnNPC(this.rng.pick(types), p, { state: 'wander' });
    }
    // objectives
    this.objectives = level.objectives.map((o) => makeObjective(this, o));
    this.objIndex = 0;
    this.objectives[0].start();
    this.timeLeft = Math.round(level.baseTime * this.diff.time);
    this.state = 'play';
    this.running = true;
    this.paused = false;
    audio.playSong(level.music, level.musicSeed);
    this.ui.objectives(this.objectives, 0);
    this.ui.showHud(true);
  }

  // a little stage for the menus: the chosen pet on a grassy podium
  showcase(petId, theme = 'suburb') {
    this.cleanup();
    this.ui.showHud(false);
    const s = this.scene;
    const T = { suburb: ['#4f9ee8', '#cfe9ff', '#63b33f'], farm: ['#5aa6e6', '#ffe9c4', '#86b844'], city: ['#3d6fb6', '#ffc89a', '#4f9e3a'], carnival: ['#2a1b5e', '#ff8a5c', '#5aa845'] }[theme] || ['#4f9ee8', '#cfe9ff', '#63b33f'];
    s.background = new THREE.Color(T[1]);
    s.fog = new THREE.Fog(T[1], 18, 60);
    s.add(new THREE.HemisphereLight('#e8f4ff', '#5a7a3a', 1.2));
    const sun = new THREE.DirectionalLight('#fff3d6', 2.6);
    sun.position.set(5, 9, 6);
    sun.castShadow = this.quality.shadows;
    sun.shadow.mapSize.set(1024, 1024);
    const sc = sun.shadow.camera; sc.left = sc.bottom = -6; sc.right = sc.top = 6;
    s.add(sun);
    const grass = tex.grass(T[2]).clone(); grass.needsUpdate = true; grass.repeat.set(12, 12);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 48), new THREE.MeshStandardMaterial({ map: grass, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; s.add(ground);
    const podium = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.8, 0.4, 40), new THREE.MeshStandardMaterial({ color: '#ffd23f', roughness: 0.35, metalness: 0.3 }));
    podium.position.y = 0.2; podium.castShadow = podium.receiveShadow = true; s.add(podium);
    const pet = buildPet(petId, settings.furTint);
    pet.root.position.y = 0.4;
    s.add(pet.root);
    // a few things to knock over later
    const deco = [];
    for (let i = 0; i < 14; i++) {
      const a = Math.PI + (i / 13) * Math.PI, r = 7 + (i % 3) * 3;
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1 + (i % 2) * 0.5, 1), new THREE.MeshStandardMaterial({ color: ['#3f8f3a', '#4fa344', '#2f7a35'][i % 3], flatShading: true }));
      m.position.set(Math.cos(a) * r, 1.2 + (i % 2), Math.sin(a) * r - 4); m.castShadow = true; s.add(m);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, 1.4, 8), new THREE.MeshStandardMaterial({ color: '#7a5534' }));
      trunk.position.set(m.position.x, 0.7, m.position.z); s.add(trunk);
      deco.push(m);
    }
    s.add(this.camera);
    this.fx.attach(s);
    this.show = { pet, t: 0, nextVoice: 2 };
  }

  updateShowcase(dt) {
    const sh = this.show;
    sh.t += dt;
    this.timeUniform.value += dt;
    const moving = Math.sin(sh.t * 0.4) > 0.6;
    sh.pet.animate(dt, { speed: moving ? 3 : 0, grounded: true });
    sh.pet.root.rotation.y = sh.t * 0.5;
    sh.nextVoice -= dt;
    if (sh.nextVoice < 0) { sh.nextVoice = 5 + Math.random() * 6; sh.pet.state.trick = 1.2; sh.pet.state.trickKind = Math.floor(Math.random() * 3); this.fx.burst(new THREE.Vector3(0, 1.4, 0), 'sparkle', 8); }
    const wide = this.w / this.h > 1.2;
    const a = Math.sin(sh.t * 0.15) * 0.5;
    const d = wide ? 4.6 : 6.2;
    this.camera.position.set(Math.sin(a) * d + (wide ? -1.4 : 0), 1.7, Math.cos(a) * d);
    this.camera.lookAt(wide ? -1.2 : 0, 0.9, 0);
    this.fx.update(dt, this.camera, this.w, this.h);
    this.renderer.render(this.scene, this.camera);
  }

  cleanup() {
    this.show = null;
    this.running = false;
    for (const n of this.npcs || []) n.dispose();
    this.npcs = [];
    this.fx.clear();
    if (this.boss) this.boss.dispose();
    this.boss = null;
    if (this.snout) this.camera.remove(this.snout);
    // dispose geometries/materials that are not shared caches
    this.scene.traverse((o) => {
      if (o.isInstancedMesh) { o.geometry.dispose(); }
    });
    this.scene.clear();
    this.scene.fog = null;
    this.physics.clear();
    this.renderer.renderLists.dispose();
  }

  applyMutator(id) {
    const P = this.physics;
    switch (id) {
      case 'lowgrav': this.gravityScale = 0.4; P.gravity = 22 * 0.45; break;
      case 'bouncy': P.bounciness = 2.4; break;
      case 'slippery': P.slippery = 5; break;
      case 'giant': this.player.setScale(2.2); break;
      case 'tiny': this.player.setScale(0.5); this.jumpScale = 1.15; break;
      case 'hyper': this.speedScale = 1.25; for (const n of this.npcs) n.speedMul = 1.4; break;
      case 'disco': this.disco = true; break;
      case 'fishrain': this.rain = { kind: 'fish', every: 0.5, t: 0 }; break;
      case 'cowrain': this.rain = { kind: 'cow', every: 4, t: 2 }; break;
      case 'melons': for (let i = 0; i < 25; i++) { const p = this.rng.pick(this.world.spots); makeProp(this, 'melon', p.clone().add(new THREE.Vector3(this.rng.range(-3, 3), 0, this.rng.range(-3, 3)))); } break;
    }
    this.ui.toast(`${MUTATORS[id].name}: ${MUTATORS[id].desc}`, 'mutator');
  }

  spawnNPC(type, pos, opts = {}) {
    const n = new NPC(this, type === 'animal' ? 'animal' : type, pos.clone(), opts);
    this.npcs.push(n);
    return n;
  }

  // ----------------------------------------------------------- events --

  toast(text, cls) { this.ui.toast(text, cls); }

  addScore(n, label, pos) {
    const pts = Math.round(n * this.diff.score);
    this.levelScore += pts;
    if (label && pos) this.fx.popup(pos, `${label} +${pts}`, 'score');
  }

  // chaos: everything the pet breaks, with a combo multiplier
  addChaos(n, label, pos, show = true) {
    this.combo = this.comboTimer > 0 ? this.combo + 1 : 1;
    this.comboTimer = 2.2;
    const mult = 1 + Math.min(9, Math.floor(this.combo / 3)) * 0.5;
    const pts = Math.round(n * mult);
    this.chaos += pts;
    this.levelScore += Math.round(pts * this.diff.score);
    if (show && pos) this.fx.popup(pos, `${label ? label + ' ' : ''}+${pts}${mult > 1 ? ` ×${mult}` : ''}`, mult >= 3 ? 'combo' : 'chaos');
  }

  onImpact(b, speed, other) {
    if (b.kind !== 'prop') return;
    if (speed > 7) audio.sfx(speed > 14 ? 'crash' : 'land', { vol: Math.min(0.7, speed / 25), pitch: 0.8 + Math.random() * 0.5 });
    // chain reactions caused by the pet count as chaos
    if (this.time - b.lastHit < 3 || (other && this.time - other.lastHit < 3)) {
      if (this.time - (b.data.lastChaos || 0) > 0.5) { b.data.lastChaos = this.time; this.addChaos(15, null, b.pos, false); }
      b.lastHit = this.time;
    }
    // thrown props hurt bosses and topple people
    if (b.data.thrown && this.time - b.data.thrown < 2.5) {
      if (this.boss && b.pos.distanceTo(this.boss.pos) < this.boss.radius + b.radius + 1) { this.boss.hit(1, b.pos, 'thrown'); b.data.thrown = 0; }
    }
    if (b.data.explosive && speed > 13 && !b.held) this.explode(b);
  }

  explode(b) {
    if (b.removed) return;
    this.physics.remove(b);
    this.scene.remove(b.mesh);
    const melon = b.data.explosive === 'melon';
    const R = melon ? 3.5 : 6.5;
    const F = melon ? 10 : 22;
    if (melon) { this.fx.burst(b.pos, 'splash', 20); this.fx.burst(b.pos, 'stars', 6); audio.sfx('splash'); this.fx.addShake(0.2); }
    else { this.fx.explosion(b.pos, 1); audio.sfx('explosion'); }
    this.addChaos(melon ? 120 : 400, melon ? 'SPLAT!' : 'KABOOM!', b.pos, true);
    for (const o of this.physics.query(b.pos, R, (o) => o !== b && (o.kind === 'prop' || o.kind === 'npc'))) {
      const to = new THREE.Vector3().subVectors(o.pos, b.pos);
      const d = Math.max(0.5, to.length());
      const imp = to.normalize().multiplyScalar(F * (1 - d / (R + 1))).setY(F * 0.7);
      if (o.kind === 'npc') { o.data.npc.knock(imp, 10); continue; }
      o.lastHit = this.time;
      o.impulse(imp.multiplyScalar(o.mass));
      o.spin.set(Math.random() * 15, Math.random() * 15, Math.random() * 15);
      if (o.data.explosive === true && d < R * 0.7) setTimeout(() => this.explode(o), 120 + Math.random() * 250);
    }
    const pd = this.player.body.pos.distanceTo(b.pos);
    if (pd < R) {
      const dir = new THREE.Vector3().subVectors(this.player.body.pos, b.pos).setY(0).normalize();
      this.player.startRagdoll(dir.multiplyScalar(F * 0.7).setY(F * 0.8), 14, 2.6);
    }
    if (this.boss && this.boss.pos.distanceTo(b.pos) < R + this.boss.radius) this.boss.hit(melon ? 1 : 3, b.pos, 'explosion');
  }

  hurtPlayer(amount, push) {
    const p = this.player;
    if (p.invuln > 0 || p.specialKind === 'zoomies' || this.state !== 'play') return;
    p.invuln = 1.6;
    this.hearts -= amount * this.diff.damage;
    audio.sfx('hurt', { pitch: this.pet.def.pitch });
    audio.sfx(this.pet.def.voice, { pitch: this.pet.def.pitch * 1.4 });
    this.fx.addShake(0.5);
    this.ui.flash();
    if (push) p.startRagdoll(push, 8, 1.3);
    if (this.hearts <= 0) { this.hearts = 0; this.fail('Out of hearts! The humans won this round.'); }
  }

  onTrick() {
    const o = this.objectives[this.objIndex];
    if (o) o.trick();
    // tricks near people make them happy (score)
    for (const n of this.npcs) if (!n.isAnimal && n.pos.distanceTo(this.player.body.pos) < 6 && n.awww <= 0) { n.awww = 1; n.say(this.rng.pick(['Aww!', 'Cute!', 'Good animal!', 'Did it just bow?']), 1.5); this.addScore(40, 'Cute!', n.pos); }
  }

  interact() {
    const pp = this.player.body.pos;
    let best = null, bd = 3.4 * Math.max(1, this.player.scale);
    for (const n of this.npcs) { const d = n.pos.distanceTo(pp); if (d < bd && n.knocked <= 0) { bd = d; best = n; } }
    if (!best) return;
    const o = this.objectives[this.objIndex];
    if (o && o.interact(best)) return;
    if (best.isAnimal) { best.say(this.rng.pick(['*happy noises*', '*sniff sniff*', '*wags*']), 2); audio.sfx(this.pet.def.voice, { pitch: this.pet.def.pitch * 1.3 }); return; }
    best.say(this.rng.pick(['What do you want, animal?', 'Shoo! Shoo!', 'Are you… talking to me?', 'I don\'t have any snacks. Probably.', 'Who\'s a good… whatever you are?', 'Go bother the mail carrier.']), 2.5);
    audio.sfx(this.pet.def.voice, { pitch: this.pet.def.pitch });
  }

  nearestInteract() {
    const pp = this.player.body.pos;
    const o = this.objectives[this.objIndex];
    for (const n of this.npcs) {
      if (n.pos.distanceTo(pp) > 3.4 * Math.max(1, this.player.scale)) continue;
      if (o && ((o.prof === n && !o.questions) || (o.from === n && !o.has) || (o.to === n && o.has))) return n;
    }
    return null;
  }

  completeObjective() {
    audio.sfx('objective');
    this.objIndex++;
    this.addScore(500, null, null);
    if (this.objIndex >= this.objectives.length) { this.win(); return; }
    this.objectives[this.objIndex].start();
    this.ui.objectives(this.objectives, this.objIndex);
    this.toast('Next: ' + this.objectives[this.objIndex].spec.text, 'objective');
  }

  win() {
    if (this.state !== 'play') return;
    this.state = 'won';
    const timeBonus = Math.round(Math.max(0, this.timeLeft) * 10 * this.diff.score);
    const heartBonus = Math.round(this.hearts * 250 * this.diff.score);
    this.levelScore += timeBonus + heartBonus;
    audio.stopSong(0.3);
    audio.sfx('fanfare');
    this.fx.burst(this.player.body.pos.clone().setY(1), 'confetti', 80);
    this.player.model.state.trick = 1.2;
    this.player.model.state.trickKind = 0;
    setTimeout(() => this.ui.levelComplete({ timeBonus, heartBonus, chaos: this.chaos, levelScore: this.levelScore }), 1600);
  }

  fail(reason) {
    if (this.state !== 'play') return;
    this.state = 'lost';
    audio.stopSong(0.2);
    audio.sfx('trombone');
    this.player.startRagdoll(new THREE.Vector3(0, 8, 0), 10, 99);
    setTimeout(() => this.ui.levelFailed(reason), 2200);
  }

  pause(on) {
    if (this.state !== 'play' && on) return;
    this.paused = on;
    audio.muffle(on);
    if (on) input.releaseLock();
  }

  // ------------------------------------------------------------- loop --

  loop(now) {
    requestAnimationFrame(this.loop);
    let dt = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    if (dt > 0.1) dt = 0.1;
    if (dt <= 0) return;
    this.fpsAvg = this.fpsAvg * 0.95 + (1 / dt) * 0.05;
    this.adaptResolution(dt);
    input.pollGamepad(dt);
    if (this.show) { this.updateShowcase(dt); return; }
    if (this.running && !this.paused) this.update(dt);
    else if (this.running && this.paused) input.consumeLook();
    if (this.running) {
      this.render(dt);
      this.ui.updateHud(this, dt);
    }
    input.clearEdges();
  }

  adaptResolution(dt) {
    // dynamic resolution: keep the frame rate up on slow GPUs
    this.adaptT = (this.adaptT || 0) + dt;
    if (this.adaptT < 2.5 || !this.running || this.paused) return;
    this.adaptT = 0;
    if (this.fpsAvg < 38 && this.prScale > 0.55) { this.prScale -= 0.15; this.resize(); }
    else if (this.fpsAvg > 57 && this.prScale < 1) { this.prScale = Math.min(1, this.prScale + 0.1); this.resize(); }
  }

  update(dt) {
    this.time += dt;
    this.timeUniform.value = this.time;
    const look = input.consumeLook();
    this.camYaw -= look.dx;
    this.camPitch = clamp(this.camPitch + look.dy, -0.55, 1.25);
    if (settings.camera === 'fpv') this.camPitch = clamp(this.camPitch, -1.3, 1.3);
    if (this.ui.quizOpen) {
      // the world holds its breath while the professor asks
      for (let i = 1; i <= 4; i++) if (input.pressed('answer' + i)) this.ui.quizAnswer(i - 1);
      this.fx.update(dt, this.camera, this.w, this.h);
      return;
    }
    if (input.pressed('camera')) this.toggleCamera();
    if (input.pressed('pause')) { this.ui.pauseMenu(); return; }
    if (input.pressed('interact')) this.interact();

    if (this.state === 'play') {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) { this.timeLeft = 0; this.fail('Time\'s up! You got distracted by a butterfly.'); }
    }
    this.comboTimer -= dt;
    if (this.comboTimer <= 0) this.combo = 0;

    this.player.update(dt, this.camYaw);
    this.physics.step(dt);
    for (const n of this.npcs) {
      n.update(dt);
      // catchers (animal control, angry neighbours, boss minions)
      if (n.catcher && n.knocked <= 0 && n.stun <= 0 && n.awww <= 0 && this.player.ragdoll <= 0 && n.pos.distanceTo(this.player.body.pos) < n.radius + this.player.body.radius + 0.5) {
        const push = new THREE.Vector3().subVectors(this.player.body.pos, n.pos).setY(0).normalize().multiplyScalar(10).setY(7);
        n.stun = 2.2;
        n.say(n.type === 'officer' ? 'GOTCHA! …wait.' : 'TAKE THAT!', 2);
        if (n.type === 'officer') { audio.sfx('net'); this.player.netted(1.2); }
        this.hurtPlayer(1, push);
      }
    }
    this.npcs = this.npcs.filter((n) => !n.removed);
    // the active objective
    const o = this.objectives[this.objIndex];
    if (o && !o.done && this.state === 'play') { o.update(dt); if (o.done) this.completeObjective(); }
    // world animation, traffic, weather
    for (const fn of this.world.animated) fn(this.time, dt);
    for (const c of this.world.clouds) { c.position.x += dt * 1.5; if (c.position.x > 240) c.position.x = -240; }
    if (this.world.traffic) this.updateTraffic(dt);
    if (this.rain) {
      this.rain.t -= dt;
      if (this.rain.t < 0) {
        this.rain.t = this.rain.every;
        const p = this.player.body.pos.clone().add(new THREE.Vector3(this.rng.range(-14, 14), this.rain.kind === 'cow' ? 30 : 18, this.rng.range(-14, 14)));
        const b = makeProp(this, this.rain.kind, p, { awake: true, points: 30 });
        if (this.rain.kind === 'cow') { b.vel.set(0, -5, 0); audio.sfx('roar', { pitch: 2.4, vol: 0.4 }); }
      }
      // limit the pile of fish
      if (this.props.length > 260) { const old = this.props.shift(); this.physics.remove(old); this.scene.remove(old.mesh); }
    }
    if (this.disco) {
      const h = (this.time * 0.3) % 1;
      this.world.sun.color.setHSL(h, 0.9, 0.6);
    }
    // keep the shadow camera on the pet
    const pp = this.player.body.pos;
    this.world.sun.position.copy(pp).addScaledVector(this.world.sunDir, 60);
    this.world.sun.target.position.copy(pp);
    this.world.sky.position.copy(this.camera.position);
    this.fx.update(dt, this.camera, this.w, this.h);
    // waypoint arrow
    const t = o && !o.done ? o.target() : null;
    this.arrow.visible = !!t && settings.camera !== 'fpv' && this.state === 'play';
    if (t) {
      const size = this.player.scale * this.pet.def.size;
      const dir = new THREE.Vector3(t.x - pp.x, 0, t.z - pp.z);
      const dist = dir.length();
      dir.normalize();
      const ring = 1.1 + size * 0.6 + Math.sin(this.time * 5) * 0.12;
      this.arrow.position.set(pp.x + dir.x * ring, pp.y - this.player.body.radius + 0.25, pp.z + dir.z * ring);
      this.arrow.rotation.set(0, Math.atan2(dir.x, dir.z) + Math.PI, 0);
      this.arrow.scale.setScalar(Math.max(0.8, size) * (dist < 4 ? 0.6 : 1));
    }
    this.ui.prompt(this.nearestInteract() ? 'Press E to talk' : null);
  }

  updateTraffic(dt) {
    const pp = this.player.body.pos;
    for (const c of this.world.traffic) {
      c.t += c.speed * dt;
      if (c.t > 100) c.t = -100;
      if (c.t < -100) c.t = 100;
      if (c.along) { c.mesh.position.set(c.t, 0, c.lane); c.mesh.rotation.y = c.speed > 0 ? Math.PI / 2 : -Math.PI / 2; }
      else { c.mesh.position.set(c.lane, 0, c.t); c.mesh.rotation.y = c.speed > 0 ? 0 : Math.PI; }
      const dx = pp.x - c.mesh.position.x, dz = pp.z - c.mesh.position.z;
      if (Math.abs(c.along ? dx : dz) < 2.4 && Math.abs(c.along ? dz : dx) < 1.4 && pp.y < 2.5 && this.player.ragdoll <= 0) {
        const dir = c.along ? new THREE.Vector3(Math.sign(c.speed), 0, Math.sign(dz) || 1) : new THREE.Vector3(Math.sign(dx) || 1, 0, Math.sign(c.speed));
        audio.sfx('honk');
        this.player.startRagdoll(dir.multiplyScalar(14).setY(12), 14, 2.5);
        this.addChaos(300, 'HIT AND RUN!', pp, true);
      }
      for (const n of this.npcs) {
        if (n.knocked > 0) continue;
        const ex = n.pos.x - c.mesh.position.x, ez = n.pos.z - c.mesh.position.z;
        if (Math.abs(c.along ? ex : ez) < 2.4 && Math.abs(c.along ? ez : ex) < 1.4) n.knock(new THREE.Vector3(c.along ? Math.sign(c.speed) * 10 : ex * 3, 9, c.along ? ez * 3 : Math.sign(c.speed) * 10));
      }
      for (const b of this.physics.query(c.mesh.position.clone().setY(0.7), 2.2, (b) => b.kind === 'prop')) b.impulse(new THREE.Vector3(c.along ? Math.sign(c.speed) * 12 : 0, 6, c.along ? 0 : Math.sign(c.speed) * 12).multiplyScalar(b.mass));
    }
  }

  toggleCamera() {
    settings.camera = settings.camera === 'fpv' ? 'follow' : 'fpv';
    this.toast(settings.camera === 'fpv' ? 'First-person view' : 'Follow camera');
    audio.sfx('click');
  }

  render(dt) {
    const p = this.player;
    const pp = p.body.pos;
    const fpv = settings.camera === 'fpv' && p.ragdoll <= 0;
    p.root.visible = !fpv;
    if (p.carrying) p.carrying.visible = !fpv;
    this.snout.visible = fpv;
    const size = p.scale * p.def.size;
    if (fpv) {
      const head = p.model.headWorld(new THREE.Vector3());
      const fwd = new THREE.Vector3(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
      this.camera.position.copy(head).addScaledVector(fwd, 0.15 * size).add(new THREE.Vector3(0, 0.12 * size, 0));
      const look = this.camera.position.clone().add(new THREE.Vector3(Math.sin(this.camYaw) * Math.cos(this.camPitch), -Math.sin(this.camPitch), Math.cos(this.camYaw) * Math.cos(this.camPitch)));
      this.camera.lookAt(look);
      this.snout.scale.setScalar(Math.max(0.5, size));
      this.snout.position.set(0, 0, 0);
    } else {
      const dist = (4.2 + size * 2.6) * (p.specialKind === 'zoomies' || p.sprinting ? 1.12 : 1);
      this.camDist = damp(this.camDist, dist, 4, dt);
      const pitch = this.camPitch;
      const target = new THREE.Vector3(pp.x, pp.y + 0.6 * size + 0.3, pp.z);
      const want = new THREE.Vector3(
        target.x - Math.sin(this.camYaw) * Math.cos(pitch) * this.camDist,
        target.y + Math.sin(pitch) * this.camDist,
        target.z - Math.cos(this.camYaw) * Math.cos(pitch) * this.camDist,
      );
      // don't put the camera inside a house
      const free = this.physics.rayFree(target, want, 0.3);
      if (free < 1) want.lerpVectors(target, want, Math.max(0.15, free - 0.05));
      if (want.y < 0.4) want.y = 0.4;
      this.camPos.lerp(want, 1 - Math.exp(-14 * dt));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(target);
    }
    if (this.fx.shake > 0 && settings.cameraShake) {
      const s = this.fx.shake * 0.25;
      this.camera.position.add(new THREE.Vector3((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s));
    }
    const fov = settings.fov + (p.specialKind === 'dash' || p.specialKind === 'zoomies' ? 12 : p.sprinting ? 5 : 0);
    if (Math.abs(this.camera.fov - fov) > 0.1) { this.camera.fov = damp(this.camera.fov, fov, 6, dt); this.camera.updateProjectionMatrix(); }
    this.renderer.render(this.scene, this.camera);
  }
}

export { TAU };
