// World building: four procedurally laid out places (Maple Cul-de-sac,
// Old McRonald's Farm, Big Bark City and the Wacky Carnival & Space Port),
// a sky, lights, weather and every loose prop that can be knocked over.

import * as THREE from '../vendor/three.module.min.js';
import { tex } from './textures.js';
import { makeBody } from './physics.js';
import { TAU } from './util.js';

const mats = new Map();
function std(color, o = {}) {
  const key = color + JSON.stringify(Object.keys(o).length ? Object.entries(o).map(([k, v]) => [k, v && v.uuid ? v.uuid : v]) : '');
  if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.82, ...o }));
  return mats.get(key);
}
const geoCache = new Map();
function geo(key, make) { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key); }

export const THEMES = {
  suburb: { name: 'Maple Cul-de-sac', grass: '#63b33f', sky: ['#4f9ee8', '#cfe9ff'], fog: '#cfe9ff', sun: '#fff3d6', hemi: ['#d7ecff', '#5a7a3a'], music: 'suburb' },
  farm: { name: 'Old McRonald\'s Farm', grass: '#86b844', sky: ['#5aa6e6', '#ffe9c4'], fog: '#f4e6c8', sun: '#ffe8b8', hemi: ['#fff1d6', '#7a6a3a'], music: 'farm' },
  city: { name: 'Big Bark City', grass: '#4f9e3a', sky: ['#3d6fb6', '#ffc89a'], fog: '#e8c9b0', sun: '#ffd2a1', hemi: ['#ffe3c8', '#4a4a5a'], music: 'city' },
  carnival: { name: 'Wacky Carnival & Space Port', grass: '#5aa845', sky: ['#2a1b5e', '#ff8a5c'], fog: '#c97a7a', sun: '#ffb38a', hemi: ['#ffc0a0', '#3a2a5a'], music: 'carnival' },
};

// ----------------------------------------------------------------- sky --

function makeSky(top, bottom) {
  const g = new THREE.SphereGeometry(400, 32, 16);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(top) }, bottom: { value: new THREE.Color(bottom) }, sunDir: { value: new THREE.Vector3(0.4, 0.6, 0.3).normalize() }, time: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform vec3 top; uniform vec3 bottom; uniform vec3 sunDir; varying vec3 vP;
      void main(){ float h = clamp(vP.y*1.4+0.12,0.0,1.0); vec3 c = mix(bottom, top, pow(h,0.8));
      float s = max(dot(normalize(vP), sunDir),0.0); c += vec3(1.0,0.85,0.6)*pow(s,600.0)*2.0 + vec3(1.0,0.7,0.4)*pow(s,8.0)*0.35;
      gl_FragColor = vec4(c,1.0); }`,
  });
  const sky = new THREE.Mesh(g, m);
  sky.renderOrder = -1;
  return sky;
}

// ---------------------------------------------------------------- props --

// Loose things the pet can knock, lick and throw. Each returns a mesh centred
// on its physics sphere.
const PROP_KINDS = {
  crate: { r: 0.45, mass: 2, make: () => new THREE.Mesh(geo('crate', () => new THREE.BoxGeometry(0.8, 0.8, 0.8)), std('#ffffff', { map: tex.wood('#b07a45') })) },
  barrel: { r: 0.45, mass: 3, make: () => new THREE.Mesh(geo('barrel', () => new THREE.CylinderGeometry(0.38, 0.38, 0.95, 16)), std('#3d6fb6', { metalness: 0.4, roughness: 0.5 })) },
  tnt: { r: 0.45, mass: 3, explosive: true, make: () => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(geo('barrel', () => new THREE.CylinderGeometry(0.38, 0.38, 0.95, 16)), std('#d62828', { metalness: 0.3, roughness: 0.45 })));
    const band = new THREE.Mesh(geo('band', () => new THREE.CylinderGeometry(0.39, 0.39, 0.18, 16)), std('#ffd23f', { emissive: '#553300' }));
    g.add(band);
    return g;
  } },
  ball: { r: 0.45, mass: 0.4, bouncy: true, make: () => new THREE.Mesh(geo('ball', () => new THREE.SphereGeometry(0.45, 20, 14)), std('#ffffff', { map: tex.stripes('#ff006e', '#ffffff'), roughness: 0.3 })) },
  trashcan: { r: 0.45, mass: 2.5, make: () => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(geo('can', () => new THREE.CylinderGeometry(0.38, 0.32, 0.9, 14)), std('#7a8590', { metalness: 0.6, roughness: 0.4 })));
    const lid = new THREE.Mesh(geo('lid', () => new THREE.CylinderGeometry(0.42, 0.42, 0.08, 14)), std('#5c656e', { metalness: 0.6 }));
    lid.position.y = 0.48; g.add(lid);
    return g;
  } },
  gnome: { r: 0.32, mass: 0.8, make: () => {
    const g = new THREE.Group();
    const b = new THREE.Mesh(geo('gnomeb', () => new THREE.ConeGeometry(0.22, 0.4, 12)), std('#3a86ff')); b.position.y = -0.1; g.add(b);
    const h = new THREE.Mesh(geo('gnomeh', () => new THREE.SphereGeometry(0.13, 12, 10)), std('#f1c7a5')); h.position.y = 0.16; g.add(h);
    const beard = new THREE.Mesh(geo('gnomebd', () => new THREE.ConeGeometry(0.12, 0.2, 10)), std('#ffffff')); beard.position.set(0, 0.06, 0.07); beard.rotation.x = Math.PI; g.add(beard);
    const hat = new THREE.Mesh(geo('gnomehat', () => new THREE.ConeGeometry(0.14, 0.3, 12)), std('#e63946')); hat.position.y = 0.36; g.add(hat);
    return g;
  } },
  cone: { r: 0.3, mass: 0.5, make: () => {
    const g = new THREE.Group();
    const c = new THREE.Mesh(geo('cone', () => new THREE.ConeGeometry(0.25, 0.6, 14)), std('#ff7b00', { map: tex.stripes('#ff7b00', '#ffffff') })); g.add(c);
    return g;
  } },
  melon: { r: 0.35, mass: 1, explosive: 'melon', make: () => {
    const m = new THREE.Mesh(geo('melon', () => new THREE.SphereGeometry(0.35, 18, 12)), std('#2d6a4f', { map: tex.stripes('#2d6a4f', '#74c69d') }));
    m.scale.set(1, 0.85, 1.25); return m;
  } },
  haybale: { r: 0.55, mass: 3, make: () => {
    const m = new THREE.Mesh(geo('hay', () => new THREE.CylinderGeometry(0.55, 0.55, 0.9, 16)), std('#e9c46a', { roughness: 1 }));
    m.rotation.z = Math.PI / 2; const g = new THREE.Group(); g.add(m); return g;
  } },
  pumpkin: { r: 0.4, mass: 1.5, make: () => {
    const g = new THREE.Group();
    const m = new THREE.Mesh(geo('pump', () => new THREE.SphereGeometry(0.4, 16, 12)), std('#f77f00')); m.scale.y = 0.8; g.add(m);
    const st = new THREE.Mesh(geo('stem', () => new THREE.CylinderGeometry(0.04, 0.05, 0.15, 6)), std('#386641')); st.position.y = 0.35; g.add(st);
    return g;
  } },
  chair: { r: 0.45, mass: 1.2, make: () => {
    const g = new THREE.Group();
    const m = std('#ffffff', { map: tex.stripes('#2a9d8f', '#ffffff') });
    const seat = new THREE.Mesh(geo('seat', () => new THREE.BoxGeometry(0.6, 0.08, 0.6)), m); g.add(seat);
    const back = new THREE.Mesh(geo('back', () => new THREE.BoxGeometry(0.6, 0.6, 0.08)), m); back.position.set(0, 0.3, -0.28); g.add(back);
    for (const [x, z] of [[0.25, 0.25], [-0.25, 0.25], [0.25, -0.25], [-0.25, -0.25]]) { const l = new THREE.Mesh(geo('cleg', () => new THREE.CylinderGeometry(0.025, 0.025, 0.4, 6)), std('#cccccc', { metalness: 0.7 })); l.position.set(x, -0.22, z); g.add(l); }
    return g;
  } },
  duck: { r: 0.3, mass: 0.3, bouncy: true, make: () => {
    const g = new THREE.Group();
    const y = std('#ffd60a', { roughness: 0.3 });
    const b = new THREE.Mesh(geo('duckb', () => new THREE.SphereGeometry(0.28, 14, 10)), y); b.scale.set(1, 0.8, 1.2); g.add(b);
    const h = new THREE.Mesh(geo('duckh', () => new THREE.SphereGeometry(0.17, 12, 10)), y); h.position.set(0, 0.25, 0.15); g.add(h);
    const bk = new THREE.Mesh(geo('duckbk', () => new THREE.ConeGeometry(0.06, 0.14, 8)), std('#fb8500')); bk.position.set(0, 0.23, 0.33); bk.rotation.x = Math.PI / 2; g.add(bk);
    return g;
  } },
  tire: { r: 0.45, mass: 1.5, bouncy: true, make: () => new THREE.Mesh(geo('tire', () => new THREE.TorusGeometry(0.32, 0.14, 10, 20)), std('#222222', { roughness: 0.9 })) },
  box: { r: 0.4, mass: 0.6, make: () => new THREE.Mesh(geo('cardbox', () => new THREE.BoxGeometry(0.7, 0.55, 0.7)), std('#c8a26b', { roughness: 1 })) },
  present: { r: 0.35, mass: 0.6, make: () => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(geo('pres', () => new THREE.BoxGeometry(0.6, 0.6, 0.6)), std('#8338ec')));
    const rb = new THREE.Mesh(geo('presr', () => new THREE.BoxGeometry(0.62, 0.62, 0.12)), std('#ffbe0b')); g.add(rb);
    const rb2 = rb.clone(); rb2.rotation.y = Math.PI / 2; g.add(rb2);
    return g;
  } },
  cow: { r: 1.0, mass: 8, make: () => {
    // a ridiculous falling cow (mutator)
    const g = new THREE.Group();
    const b = new THREE.Mesh(geo('cowb', () => new THREE.CapsuleGeometry(0.55, 0.9, 6, 12)), std('#ffffff', { map: tex.fur('#f4f4f4', 'patches', 3) })); b.rotation.z = Math.PI / 2; g.add(b);
    const h = new THREE.Mesh(geo('cowh', () => new THREE.SphereGeometry(0.4, 14, 10)), std('#f4f4f4')); h.position.set(1.05, 0.25, 0); g.add(h);
    const n = new THREE.Mesh(geo('cown', () => new THREE.SphereGeometry(0.25, 12, 8)), std('#f4a3b4')); n.position.set(1.35, 0.15, 0); g.add(n);
    for (const [x, z] of [[0.6, 0.3], [0.6, -0.3], [-0.6, 0.3], [-0.6, -0.3]]) { const l = new THREE.Mesh(geo('cowl', () => new THREE.CylinderGeometry(0.1, 0.1, 0.6, 8)), std('#f4f4f4')); l.position.set(x, -0.7, z); g.add(l); }
    return g;
  } },
  fish: { r: 0.35, mass: 0.5, bouncy: true, make: () => {
    const g = new THREE.Group();
    const m = std('#8ecae6', { metalness: 0.5, roughness: 0.3 });
    const b = new THREE.Mesh(geo('fishb', () => new THREE.SphereGeometry(0.25, 12, 8)), m); b.scale.set(0.6, 0.8, 1.5); g.add(b);
    const t = new THREE.Mesh(geo('fisht', () => new THREE.ConeGeometry(0.18, 0.3, 4)), m); t.position.z = -0.45; t.rotation.x = -Math.PI / 2; g.add(t);
    return g;
  } },
};

export function makeProp(game, kind, pos, opts = {}) {
  const K = PROP_KINDS[kind];
  const mesh = K.make();
  mesh.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  if (opts.scale) mesh.scale.setScalar(opts.scale);
  const r = K.r * (opts.scale || 1);
  const p = pos.clone();
  p.y = Math.max(p.y, r);
  mesh.position.copy(p);
  mesh.rotation.y = game.rng() * TAU;
  game.scene.add(mesh);
  const body = makeBody({ pos: p, radius: r, mass: K.mass * (opts.scale || 1) ** 2, restitution: K.bouncy ? 0.75 : 0.3, friction: 3, mesh, kind: 'prop', sleeping: !opts.awake, data: { kind, explosive: K.explosive, points: opts.points ?? 25, ...opts.data } });
  game.physics.add(body);
  game.props.push(body);
  return body;
}

// ---------------------------------------------------------------- build --

export function buildWorld(game, level) {
  const scene = game.scene;
  const physics = game.physics;
  const r = game.rng;
  const theme = THEMES[level.theme];
  const W = { theme, spots: [], landmarks: {}, animated: [], lights: [], spawn: new THREE.Vector3(0, 0.6, 0), clouds: [] };
  physics.bounds = 96;

  // sky, fog, lights
  let skyTop = theme.sky[0], skyBot = theme.sky[1], fog = theme.fog;
  if (level.time === 'sunset') { skyTop = '#4a5bb0'; skyBot = '#ffb07a'; fog = '#f0b89a'; }
  if (level.time === 'storm') { skyTop = '#1d1035'; skyBot = '#7a3b8f'; fog = '#5a3a6a'; }
  const sky = makeSky(skyTop, skyBot);
  scene.add(sky);
  W.sky = sky;
  scene.fog = new THREE.Fog(fog, 60, 230);
  scene.background = new THREE.Color(fog);
  const hemi = new THREE.HemisphereLight(theme.hemi[0], theme.hemi[1], level.time === 'storm' ? 0.7 : 1.15);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(theme.sun, level.time === 'storm' ? 1.4 : 2.6);
  const sunDir = new THREE.Vector3(level.time === 'sunset' ? 0.8 : 0.45, level.time === 'sunset' ? 0.35 : 0.75, 0.35).normalize();
  sky.material.uniforms.sunDir.value.copy(sunDir);
  sun.position.copy(sunDir).multiplyScalar(60);
  sun.castShadow = game.quality.shadows;
  const sm = game.quality.shadowMap;
  sun.shadow.mapSize.set(sm, sm);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -38; sc.right = sc.top = 38; sc.near = 1; sc.far = 160;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);
  scene.add(sun.target);
  W.sun = sun;
  W.sunDir = sunDir;

  // ground
  const groundTex = tex.grass(theme.grass);
  groundTex.repeat.set(70, 70);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), std('#ffffff', { map: groundTex, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // clouds
  const cloudMat = new THREE.SpriteMaterial({ map: tex.cloud(), transparent: true, depthWrite: false, fog: false, opacity: level.time === 'storm' ? 0.5 : 0.9, color: level.time === 'storm' ? '#8a6a9a' : '#ffffff' });
  for (let i = 0; i < 26; i++) {
    const c = new THREE.Sprite(cloudMat);
    c.position.set(r.range(-220, 220), r.range(55, 95), r.range(-220, 220));
    c.scale.set(r.range(40, 80), r.range(18, 30), 1);
    scene.add(c);
    W.clouds.push(c);
  }

  const ctx = { game, scene, physics, r, W, level };
  const builders = { suburb: buildSuburb, farm: buildFarm, city: buildCity, carnival: buildCarnival };
  builders[level.theme](ctx);
  scatterNature(ctx);
  // loose props everywhere
  const propKinds = { suburb: ['crate', 'trashcan', 'gnome', 'ball', 'chair', 'tnt', 'melon', 'box', 'duck'], farm: ['haybale', 'crate', 'pumpkin', 'barrel', 'tnt', 'melon', 'tire'], city: ['cone', 'trashcan', 'crate', 'box', 'tnt', 'barrel', 'chair'], carnival: ['ball', 'duck', 'present', 'tnt', 'crate', 'melon', 'cone'] }[level.theme];
  const nProps = Math.round(70 * game.quality.props);
  for (let i = 0; i < nProps; i++) {
    const p = freeSpot(ctx, 1);
    if (!p) continue;
    const kind = r.chance(0.12) ? 'tnt' : r.pick(propKinds);
    makeProp(game, kind, p);
    // small stacks of crates, just asking to be knocked over
    if (kind === 'crate' && r.chance(0.35)) { makeProp(game, 'crate', p.clone().setY(1.25)); if (r.chance(0.5)) makeProp(game, 'crate', p.clone().setY(2.1)); }
  }
  // open spots for objectives
  for (let i = 0; i < 80; i++) { const p = freeSpot(ctx, 2); if (p) W.spots.push(p); }
  return W;
}

// is a spot clear of static boxes?
function isFree(ctx, p, rad) {
  for (const b of ctx.physics.nearStatics(p, rad)) {
    if (p.x > b.minX - rad && p.x < b.maxX + rad && p.z > b.minZ - rad && p.z < b.maxZ + rad && b.minY < 2) return false;
  }
  if (ctx.physics.inWater(p)) return false;
  return true;
}
export function freeSpot(ctx, rad = 1, near = null, spread = 80) {
  for (let i = 0; i < 40; i++) {
    const p = near
      ? new THREE.Vector3(near.x + ctx.r.range(-spread, spread), 0, near.z + ctx.r.range(-spread, spread))
      : new THREE.Vector3(ctx.r.range(-88, 88), 0, ctx.r.range(-88, 88));
    if (Math.abs(p.x) > 90 || Math.abs(p.z) > 90) continue;
    if (p.length() < 6) continue; // keep the spawn clear
    if (isFree(ctx, p, rad)) return p;
  }
  return null;
}

function addMesh(ctx, mesh, cast = true) {
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  ctx.scene.add(mesh);
  return mesh;
}
function box(ctx, x, y, z, sx, sy, sz, mat, { collide = true, tag = null, cast = true, rotY = 0 } = {}) {
  const m = addMesh(ctx, new THREE.Mesh(geo(`b${sx},${sy},${sz}`, () => new THREE.BoxGeometry(sx, sy, sz)), mat), cast);
  m.position.set(x, y, z);
  m.rotation.y = rotY;
  if (collide) {
    const swap = Math.abs(Math.sin(rotY)) > 0.7;
    ctx.physics.addBoxCentered(x, y, z, swap ? sz : sx, sy, swap ? sx : sz, tag);
  }
  return m;
}
function cyl(ctx, x, y, z, rt, rb, h, mat, { collide = true, seg = 16, tag = null } = {}) {
  const m = addMesh(ctx, new THREE.Mesh(geo(`c${rt},${rb},${h},${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)), mat));
  m.position.set(x, y, z);
  if (collide) { const rr = Math.max(rt, rb) * 0.85; ctx.physics.addBoxCentered(x, y, z, rr * 2, h, rr * 2, tag); }
  return m;
}
function prism(ctx, x, y, z, w, h, d, mat, rotY = 0) {
  // gable roof: a triangular prism along z
  const g = geo(`prism${w},${h},${d}`, () => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.lineTo(-w / 2, 0);
    const e = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
    e.translate(0, 0, -d / 2);
    // planar UVs so the shingles look right
    const uv = e.attributes.uv, pos = e.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getZ(i) * 0.5, (pos.getY(i) + Math.abs(pos.getX(i))) * 0.5);
    return e;
  });
  const m = addMesh(ctx, new THREE.Mesh(g, mat));
  m.position.set(x, y, z);
  m.rotation.y = rotY;
  return m;
}

function road(ctx, x, z, w, l, alongX) {
  const at = tex.asphalt().clone();
  at.needsUpdate = true;
  at.repeat.set(alongX ? l / 6 : w / 6, alongX ? w / 6 : l / 6);
  const m = addMesh(ctx, new THREE.Mesh(new THREE.PlaneGeometry(alongX ? l : w, alongX ? w : l), new THREE.MeshStandardMaterial({ map: at, roughness: 0.95 })), false);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, 0.02, z);
  // dashed centre line
  const dashes = Math.floor(l / 4);
  const dm = std('#ffe066', { emissive: '#332200' });
  for (let i = 0; i < dashes; i++) {
    const d = addMesh(ctx, new THREE.Mesh(geo('dash', () => new THREE.PlaneGeometry(0.25, 1.6)), dm), false);
    d.rotation.x = -Math.PI / 2;
    if (alongX) { d.rotation.z = Math.PI / 2; d.position.set(x - l / 2 + i * 4 + 2, 0.03, z); } else d.position.set(x, 0.03, z - l / 2 + i * 4 + 2);
  }
  // sidewalks
  for (const s of [1, -1]) {
    const st = tex.sidewalk().clone();
    st.needsUpdate = true;
    st.repeat.set(alongX ? l / 2 : 1, alongX ? 1 : l / 2);
    const sw = addMesh(ctx, new THREE.Mesh(new THREE.BoxGeometry(alongX ? l : 2, 0.16, alongX ? 2 : l), new THREE.MeshStandardMaterial({ map: st, roughness: 0.9 })), false);
    sw.position.set(alongX ? x : x + s * (w / 2 + 1), 0.08, alongX ? z + s * (w / 2 + 1) : z);
  }
}

function house(ctx, x, z, rotY, opts = {}) {
  const r = ctx.r;
  const w = opts.w || r.range(8, 11), d = opts.d || r.range(7, 9), h = opts.h || r.range(3.6, 4.4);
  const sidings = ['#f2e6c9', '#cfe8ef', '#f7d6e0', '#d8f3dc', '#fff3b0', '#e2ece9', '#ffd6a5'];
  const roofs = ['#8a3b2e', '#3d405b', '#6b705c', '#2f3e46', '#9c6644'];
  const wallMat = std('#ffffff', { map: tex.siding(r.pick(sidings)) });
  const swap = Math.abs(Math.sin(rotY)) > 0.7;
  const W2 = swap ? d : w, D2 = swap ? w : d;
  box(ctx, x, h / 2, z, W2, h, D2, wallMat);
  const roofMat = std('#ffffff', { map: tex.roof(r.pick(roofs)) });
  const roof = prism(ctx, x, h, z, (swap ? D2 : W2) + 0.8, 2.6, (swap ? W2 : D2) + 0.8, roofMat, swap ? 0 : Math.PI / 2);
  roof.rotation.y = swap ? Math.PI / 2 : 0;
  // a walkable roof top (the cat will love it)
  ctx.physics.addBoxCentered(x, h + 0.9, z, W2 * 0.55, 1.8, D2 * 0.55, 'roof');
  // chimney
  box(ctx, x + W2 * 0.25, h + 2, z + D2 * 0.15, 0.8, 2.2, 0.8, std('#ffffff', { map: tex.brick() }));
  // door + windows on the front (facing +rotY direction)
  const fx = Math.sin(rotY), fz = Math.cos(rotY);
  const front = (swap ? W2 : D2) / 2 + 0.02;
  const door = box(ctx, x + fx * front, 1.1, z + fz * front, 1.2, 2.2, 0.1, std(r.pick(['#9d0208', '#264653', '#e9c46a', '#6a4c93'])), { collide: false, rotY });
  door.castShadow = false;
  const glass = std('#a9d6f5', { roughness: 0.1, metalness: 0.3, emissive: '#1b3a55', emissiveIntensity: 0.3 });
  for (const s of [-1, 1]) {
    const ox = Math.cos(rotY) * s * 2.6, oz = -Math.sin(rotY) * s * 2.6;
    box(ctx, x + fx * front + ox, 2.1, z + fz * front + oz, 1.5, 1.2, 0.08, glass, { collide: false, rotY, cast: false });
  }
  // front lawn bits: mailbox and a gnome
  const mx = x + fx * (front + 5) + Math.cos(rotY) * 3.5, mz = z + fz * (front + 5) - Math.sin(rotY) * 3.5;
  cyl(ctx, mx, 0.6, mz, 0.06, 0.06, 1.2, std('#555'), { collide: false, seg: 6 });
  box(ctx, mx, 1.3, mz, 0.4, 0.35, 0.6, std(r.pick(['#1d3557', '#e63946', '#2a9d8f'])), { collide: true, rotY });
  makeProp(ctx.game, 'gnome', new THREE.Vector3(x + fx * (front + 2.5) - Math.cos(rotY) * 3, 0, z + fz * (front + 2.5) + Math.sin(rotY) * 3));
  return { x, z, door: new THREE.Vector3(x + fx * (front + 1.5), 0, z + fz * (front + 1.5)) };
}

function picketFence(ctx, x0, z0, x1, z1, gapAt = -1) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.floor(len / 0.5);
  const mat = std('#fbfbfb');
  const g = geo('picket', () => new THREE.BoxGeometry(0.12, 1.0, 0.05));
  const im = new THREE.InstancedMesh(g, mat, n);
  const m4 = new THREE.Matrix4();
  const ang = Math.atan2(x1 - x0, z1 - z0);
  let k = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    if (gapAt >= 0 && Math.abs(t - gapAt) < 0.08) continue;
    m4.makeRotationY(ang + Math.PI / 2).setPosition(x0 + (x1 - x0) * t, 0.5, z0 + (z1 - z0) * t);
    im.setMatrixAt(k++, m4);
  }
  im.count = k;
  im.castShadow = true;
  ctx.scene.add(im);
  // rails
  for (const y of [0.3, 0.75]) {
    const rail = box(ctx, (x0 + x1) / 2, y, (z0 + z1) / 2, 0.06, 0.08, len, mat, { collide: false, rotY: ang });
    rail.castShadow = false;
  }
  // collision, split around the gap
  const seg = (a, b) => {
    const ax = x0 + (x1 - x0) * a, az = z0 + (z1 - z0) * a, bx = x0 + (x1 - x0) * b, bz = z0 + (z1 - z0) * b;
    ctx.physics.addBox(Math.min(ax, bx) - 0.08, 0, Math.min(az, bz) - 0.08, Math.max(ax, bx) + 0.08, 1.0, Math.max(az, bz) + 0.08, 'fence');
  };
  if (gapAt >= 0) { seg(0, gapAt - 0.08); seg(gapAt + 0.08, 1); } else seg(0, 1);
}

function trampoline(ctx, x, z) {
  cyl(ctx, x, 0.35, z, 1.6, 1.6, 0.1, std('#222222'), { tag: 'bouncy', seg: 24 });
  const ring = addMesh(ctx, new THREE.Mesh(geo('tramp', () => new THREE.TorusGeometry(1.65, 0.1, 8, 28)), std('#3a86ff')));
  ring.rotation.x = Math.PI / 2;
  ring.position.set(x, 0.42, z);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; cyl(ctx, x + Math.cos(a) * 1.55, 0.18, z + Math.sin(a) * 1.55, 0.04, 0.04, 0.36, std('#999'), { collide: false, seg: 6 }); }
}

function landmark(ctx, kind, x, z) {
  const g = ctx.game;
  switch (kind) {
    case 'doghouse': {
      box(ctx, x, 0.9, z - 0.6, 2.4, 1.8, 0.2, std('#ffffff', { map: tex.wood('#b5523b') }));
      box(ctx, x - 1.1, 0.9, z + 0.5, 0.2, 1.8, 2.4, std('#ffffff', { map: tex.wood('#b5523b') }));
      box(ctx, x + 1.1, 0.9, z + 0.5, 0.2, 1.8, 2.4, std('#ffffff', { map: tex.wood('#b5523b') }));
      prism(ctx, x, 1.8, z + 0.5, 2.8, 1.2, 2.8, std('#ffffff', { map: tex.roof('#3d405b') }));
      break;
    }
    case 'box': {
      // the classic cardboard box: irresistible shelter
      box(ctx, x, 0.6, z - 0.9, 2, 1.2, 0.08, std('#c8a26b'));
      box(ctx, x - 1, 0.6, z, 0.08, 1.2, 1.8, std('#c8a26b'));
      box(ctx, x + 1, 0.6, z, 0.08, 1.2, 1.8, std('#c8a26b'));
      box(ctx, x, 1.22, z, 2, 0.06, 1.8, std('#b8925b'), { tag: 'roof' });
      break;
    }
    case 'pond': {
      const water = addMesh(ctx, new THREE.Mesh(new THREE.CircleGeometry(7, 40), std('#ffffff', { map: tex.water(), transparent: true, opacity: 0.85, roughness: 0.05, metalness: 0.2 })), false);
      water.rotation.x = -Math.PI / 2;
      water.position.set(x, 0.04, z);
      ctx.W.animated.push((t) => { water.material.map.offset.set(t * 0.02, t * 0.013); });
      ctx.physics.addWater(x - 5.5, z - 5.5, x + 5.5, z + 5.5);
      const pad = std('#2d6a4f');
      for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; const l = addMesh(ctx, new THREE.Mesh(geo('pad', () => new THREE.CircleGeometry(0.8, 16, 0.3, TAU - 0.6)), pad), false); l.rotation.x = -Math.PI / 2; l.position.set(x + Math.cos(a) * 4, 0.08, z + Math.sin(a) * 4); }
      for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; cyl(ctx, x + Math.cos(a) * 7.2, 0.25, z + Math.sin(a) * 7.2, 0.5, 0.6, 0.5, std('#8d99ae'), { collide: false, seg: 7 }); }
      break;
    }
    case 'bed': {
      const bed = addMesh(ctx, new THREE.Mesh(geo('bed', () => new THREE.TorusGeometry(1, 0.35, 10, 24)), std('#e76f51', { roughness: 1 })));
      bed.rotation.x = Math.PI / 2; bed.position.set(x, 0.35, z);
      cyl(ctx, x, 0.15, z, 1, 1, 0.3, std('#f4a261', { roughness: 1 }), { collide: false });
      break;
    }
    case 'shelter': {
      // a bus stop: Pet Transit Authority
      box(ctx, x, 2.6, z, 4.2, 0.2, 2.2, std('#2a9d8f'), { tag: 'roof' });
      box(ctx, x, 1.3, z - 1, 4.2, 2.6, 0.1, std('#bde0fe', { transparent: true, opacity: 0.45, roughness: 0.05 }));
      cyl(ctx, x - 2, 1.3, z + 1, 0.06, 0.06, 2.6, std('#666'), { seg: 6 });
      cyl(ctx, x + 2, 1.3, z + 1, 0.06, 0.06, 2.6, std('#666'), { seg: 6 });
      box(ctx, x, 0.5, z - 0.6, 3, 0.1, 0.6, std('#e9c46a'));
      break;
    }
  }
  return new THREE.Vector3(x, 0, z);
}
export { landmark };

function tree(ctx, x, z, kind = 'round', s = 1) {
  const trunkMat = std('#7a5534');
  cyl(ctx, x, 1.2 * s, z, 0.18 * s, 0.28 * s, 2.4 * s, trunkMat, { seg: 8 });
  const leaves = [std('#3f8f3a', { flatShading: true }), std('#4fa344', { flatShading: true }), std('#2f7a35', { flatShading: true })];
  if (kind === 'pine') {
    for (let i = 0; i < 3; i++) {
      const c = addMesh(ctx, new THREE.Mesh(geo(`pine${i}`, () => new THREE.ConeGeometry(1.6 - i * 0.35, 1.8, 8)), std('#2d6a4f', { flatShading: true })));
      c.position.set(x, (2.4 + i * 1.1) * s, z); c.scale.setScalar(s);
    }
  } else {
    for (let i = 0; i < 4; i++) {
      const f = addMesh(ctx, new THREE.Mesh(geo('leaf', () => new THREE.IcosahedronGeometry(1.2, 1)), leaves[i % 3]));
      f.position.set(x + ctx.r.range(-0.8, 0.8) * s, (3 + ctx.r.range(0, 1.2)) * s, z + ctx.r.range(-0.8, 0.8) * s);
      f.scale.setScalar(s * ctx.r.range(0.8, 1.25));
      f.rotation.set(ctx.r() * 3, ctx.r() * 3, 0);
    }
  }
  // tree canopy you can land on
  ctx.physics.addBoxCentered(x, 3.8 * s, z, 1.6 * s, 0.6, 1.6 * s, 'tree');
}

function scatterNature(ctx) {
  const { r, game, level } = ctx;
  const nTrees = Math.round(36 * game.quality.props);
  for (let i = 0; i < nTrees; i++) {
    const p = freeSpot(ctx, 2.2);
    if (p) tree(ctx, p.x, p.z, level.theme === 'farm' && r.chance(0.4) ? 'pine' : 'round', r.range(0.8, 1.3));
  }
  // grass tufts and flowers, instanced, swaying in the wind
  const n = Math.round(5000 * game.quality.grass);
  if (!n) return;
  const blade = new THREE.ConeGeometry(0.06, 0.45, 3);
  blade.translate(0, 0.22, 0);
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.time = game.timeUniform;
    sh.vertexShader = 'uniform float time;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 wp = instanceMatrix * vec4(0.0,0.0,0.0,1.0);
      float sway = sin(time*2.0 + wp.x*0.3 + wp.z*0.2) * 0.12 * position.y * 2.0;
      transformed.x += sway; transformed.z += sway*0.5;`);
  };
  const im = new THREE.InstancedMesh(blade, mat, n);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3();
  const col = new THREE.Color();
  const flowers = ['#ff5d8f', '#ffd60a', '#ffffff', '#9b5de5', '#ff7b00'];
  let k = 0;
  for (let i = 0; i < n * 1.5 && k < n; i++) {
    pos.set(r.range(-95, 95), 0, r.range(-95, 95));
    if (!isFree(ctx, pos, 0.2)) continue;
    // avoid roads: roads are flat planes without colliders, so keep a list
    if (ctx.W.roads && ctx.W.roads.some((rd) => Math.abs(pos.x - rd.x) < rd.hw && Math.abs(pos.z - rd.z) < rd.hl)) continue;
    const flower = r.chance(0.07);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * TAU);
    sc.set(flower ? 1.6 : 1, flower ? 0.9 : r.range(0.7, 1.4), flower ? 1.6 : 1);
    m4.compose(pos, q, sc);
    im.setMatrixAt(k, m4);
    im.setColorAt(k, flower ? col.set(r.pick(flowers)) : col.setHSL(0.27 + r.range(-0.03, 0.04), 0.55, r.range(0.3, 0.45)));
    k++;
  }
  im.count = k;
  im.receiveShadow = true;
  ctx.scene.add(im);
}

// ------------------------------------------------------------- suburb --

function buildSuburb(ctx) {
  const { r, W } = ctx;
  W.roads = [];
  const addRoad = (x, z, w, l, alongX) => { road(ctx, x, z, w, l, alongX); W.roads.push({ x, z, hw: alongX ? l / 2 : w / 2 + 2, hl: alongX ? w / 2 + 2 : l / 2 }); };
  addRoad(0, 0, 8, 200, true);
  addRoad(0, 0, 8, 200, false);
  addRoad(0, 55, 7, 200, true);
  addRoad(0, -55, 7, 200, true);
  const homes = [];
  for (const zRow of [-30, 30, -80, 80]) {
    for (const xCol of [-75, -45, -15, 15, 45, 75]) {
      if (r.chance(0.12)) continue;
      const faceRoad = zRow > 0 ? Math.PI : 0;
      const hx = xCol + r.range(-2, 2), hz = zRow;
      const h = house(ctx, hx, hz, faceRoad);
      homes.push(h);
      // back-yard fence
      if (r.chance(0.6)) {
        const bz = hz - Math.cos(faceRoad) * 8;
        picketFence(ctx, hx - 9, bz, hx + 9, bz, r.chance(0.5) ? 0.5 : -1);
      }
      if (r.chance(0.18)) trampoline(ctx, hx + r.range(-6, 6), hz - Math.cos(faceRoad) * 12);
    }
  }
  W.homes = homes;
  // a park with a pond in one corner
  W.landmarks.pond = landmark(ctx, 'pond', 60 + r.range(-6, 6), -8 + r.range(-3, 3));
  W.landmarks.doghouse = landmark(ctx, 'doghouse', -60, 12);
  W.landmarks.shelter = landmark(ctx, 'shelter', 20, 8);
  W.landmarks.box = landmark(ctx, 'box', -22, -12);
  W.landmarks.bed = landmark(ctx, 'bed', -38, 14);
  // parked cars
  for (let i = 0; i < 10; i++) car(ctx, r.range(-90, 90), r.pick([-6, 6, 50, 60, -50, -60]), r.pick([0, Math.PI]) + Math.PI / 2);
  // hydrants
  for (let i = 0; i < 6; i++) cyl(ctx, r.range(-90, 90), 0.4, r.pick([5.4, -5.4]), 0.18, 0.22, 0.8, std('#d62828'), { seg: 10 });
}

function car(ctx, x, z, rotY, color) {
  const c = color || ctx.r.pick(['#e63946', '#457b9d', '#f1c453', '#2a9d8f', '#e9ecef', '#6a4c93']);
  const g = new THREE.Group();
  const body = new THREE.Mesh(geo('carb', () => new THREE.BoxGeometry(4.2, 1, 1.9)), std(c, { metalness: 0.5, roughness: 0.35 }));
  body.position.y = 0.75; g.add(body);
  const cab = new THREE.Mesh(geo('carc', () => new THREE.BoxGeometry(2.2, 0.8, 1.7)), std('#bde0fe', { metalness: 0.3, roughness: 0.1 }));
  cab.position.set(-0.2, 1.6, 0); g.add(cab);
  for (const [wx, wz] of [[1.3, 0.95], [-1.3, 0.95], [1.3, -0.95], [-1.3, -0.95]]) {
    const w = new THREE.Mesh(geo('wheel', () => new THREE.CylinderGeometry(0.4, 0.4, 0.3, 14)), std('#1b1b1b'));
    w.rotation.x = Math.PI / 2; w.position.set(wx, 0.4, wz); g.add(w);
  }
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  ctx.scene.add(g);
  const swap = Math.abs(Math.cos(rotY)) < 0.7;
  ctx.physics.addBoxCentered(x, 0.9, z, swap ? 1.9 : 4.2, 1.8, swap ? 4.2 : 1.9, 'car');
  return g;
}

// --------------------------------------------------------------- farm --

function buildFarm(ctx) {
  const { r, W } = ctx;
  W.roads = [];
  // dirt track
  const track = addMesh(ctx, new THREE.Mesh(new THREE.PlaneGeometry(6, 200), std('#ffffff', { map: tex.dirt() })), false);
  track.material.map.repeat.set(2, 40);
  track.rotation.x = -Math.PI / 2; track.position.y = 0.02;
  W.roads.push({ x: 0, z: 0, hw: 3, hl: 100 });
  // the big red barn (enterable through its doors)
  const bx = -30, bz = -20;
  const red = std('#ffffff', { map: tex.wood('#b23a2e') });
  box(ctx, bx, 4, bz - 8, 16, 8, 0.4, red);
  box(ctx, bx - 8, 4, bz, 0.4, 8, 16, red);
  box(ctx, bx + 8, 4, bz, 0.4, 8, 16, red);
  box(ctx, bx - 5, 4, bz + 8, 6, 8, 0.4, red);
  box(ctx, bx + 5, 4, bz + 8, 6, 8, 0.4, red);
  box(ctx, bx, 6.5, bz + 8, 4, 3, 0.4, red);
  const roof = prism(ctx, bx, 8, bz, 17.5, 5, 17.5, std('#ffffff', { map: tex.roof('#5a5a5a') }));
  roof.rotation.y = Math.PI / 2;
  ctx.physics.addBoxCentered(bx, 8.5, bz, 10, 1, 17, 'roof');
  box(ctx, bx, 2.5, bz - 4, 8, 0.3, 6, std('#ffffff', { map: tex.wood('#9b6b3d') })); // hayloft
  for (let i = 0; i < 6; i++) makeProp(ctx.game, 'haybale', new THREE.Vector3(bx + r.range(-6, 6), 0, bz + r.range(-6, 4)));
  W.landmarks.barn = new THREE.Vector3(bx, 0, bz);
  W.landmarks.shelter = new THREE.Vector3(bx, 0, bz);
  // silos
  for (const [sx, sz] of [[-14, -30], [-10, -36]]) {
    cyl(ctx, sx, 7, sz, 3, 3, 14, std('#c0c7cf', { metalness: 0.6, roughness: 0.35 }), { seg: 24 });
    const dome = addMesh(ctx, new THREE.Mesh(geo('dome', () => new THREE.SphereGeometry(3, 24, 12, 0, TAU, 0, Math.PI / 2)), std('#9aa5b1', { metalness: 0.7, roughness: 0.3 })));
    dome.position.set(sx, 14, sz);
  }
  // windmill
  const wx = 40, wz = -40;
  cyl(ctx, wx, 6, wz, 0.4, 1.2, 12, std('#dddddd', { metalness: 0.3 }), { seg: 8 });
  const hub = new THREE.Group();
  hub.position.set(wx, 12, wz + 1);
  for (let i = 0; i < 8; i++) {
    const b = new THREE.Mesh(geo('blade', () => new THREE.BoxGeometry(0.5, 4.5, 0.08)), std('#e9ecef'));
    b.position.y = 2.3; const p = new THREE.Group(); p.rotation.z = (i / 8) * TAU; p.add(b); hub.add(p);
  }
  ctx.scene.add(hub);
  W.animated.push((t, dt) => { hub.rotation.z += dt * 1.5; });
  // fields of crops with fences
  const crop = new THREE.InstancedMesh(new THREE.ConeGeometry(0.3, 1.2, 5), std('#c9b52e', { flatShading: true }), 900);
  const m4 = new THREE.Matrix4();
  let k = 0;
  for (const [fx, fz] of [[30, 30], [-40, 45]]) {
    for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) { if (k < 900) { m4.makeTranslation(fx - 14 + i * 1.5, 0.6, fz - 14 + j * 1.5); crop.setMatrixAt(k++, m4); } }
    picketFence(ctx, fx - 16, fz - 16, fx + 16, fz - 16, 0.5);
    picketFence(ctx, fx - 16, fz + 16, fx + 16, fz + 16);
    picketFence(ctx, fx - 16, fz - 16, fx - 16, fz + 16);
    picketFence(ctx, fx + 16, fz - 16, fx + 16, fz + 16, 0.3);
  }
  crop.count = k; crop.castShadow = true; ctx.scene.add(crop);
  // the sheep pen
  picketFence(ctx, 10, -10, 26, -10, 0.5);
  picketFence(ctx, 10, -26, 26, -26);
  picketFence(ctx, 10, -26, 10, -10);
  picketFence(ctx, 26, -26, 26, -10);
  W.landmarks.pen = new THREE.Vector3(18, 0, -18);
  W.landmarks.pond = landmark(ctx, 'pond', 55 + r.range(-5, 5), 10);
  W.landmarks.doghouse = landmark(ctx, 'doghouse', -12, 14);
  W.landmarks.box = landmark(ctx, 'box', 8, 22);
  W.landmarks.bed = landmark(ctx, 'bed', -20, 8);
  // farmhouse
  W.homes = [house(ctx, -55, 30, Math.PI / 2)];
  // tractor
  const tr = new THREE.Group();
  const tb = new THREE.Mesh(geo('trb', () => new THREE.BoxGeometry(3, 1.4, 1.6)), std('#2b9348', { metalness: 0.3 })); tb.position.y = 1.3; tr.add(tb);
  const tc = new THREE.Mesh(geo('trc', () => new THREE.BoxGeometry(1.4, 1.4, 1.4)), std('#bde0fe', { roughness: 0.1 })); tc.position.set(-0.6, 2.6, 0); tr.add(tc);
  for (const [x, z, rr] of [[-0.9, 0.9, 0.9], [-0.9, -0.9, 0.9], [1.1, 0.9, 0.5], [1.1, -0.9, 0.5]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, 0.4, 16), std('#1b1b1b')); w.rotation.x = Math.PI / 2; w.position.set(x, rr, z); tr.add(w); }
  tr.position.set(12, 0, 40);
  tr.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  ctx.scene.add(tr);
  ctx.physics.addBoxCentered(12, 1.3, 40, 3.4, 2.6, 2.4, 'car');
  for (let i = 0; i < 5; i++) trampoline(ctx, r.range(-80, 80), r.range(-80, 80));
}

// --------------------------------------------------------------- city --

function buildCity(ctx) {
  const { r, W } = ctx;
  W.roads = [];
  for (const v of [-60, -20, 20, 60]) {
    road(ctx, 0, v, 9, 200, true); W.roads.push({ x: 0, z: v, hw: 100, hl: 6.5 });
    road(ctx, v, 0, 9, 200, false); W.roads.push({ x: v, z: 0, hw: 6.5, hl: 100 });
  }
  const winLit = ctx.level.time === 'sunset' ? 0.45 : 0.2;
  const blocks = [-80, -40, 0, 40, 80];
  for (const bx of blocks) for (const bz of blocks) {
    if (bx === 0 && bz === 0) continue; // central park
    if (r.chance(0.12)) continue;
    const n = r.int(1, 3);
    for (let i = 0; i < n; i++) {
      const w = r.range(9, 14), d = r.range(9, 14), h = r.range(8, 34);
      const x = bx + (n > 1 ? (i - (n - 1) / 2) * 12 : 0) * (r.chance(0.5) ? 1 : 0.9), z = bz + r.range(-6, 6);
      const mat = std('#ffffff', { map: tex.windows(winLit), roughness: 0.6, metalness: 0.2 });
      const m = box(ctx, x, h / 2, z, Math.min(w, 22 / n), h, d, mat);
      m.material = mat.clone();
      m.material.map = mat.map.clone();
      m.material.map.needsUpdate = true;
      m.material.map.repeat.set(Math.max(1, Math.round(w / 6)), Math.max(1, Math.round(h / 6)));
      // rooftop
      box(ctx, x, h + 0.4, z, 2, 0.8, 2, std('#888'));
    }
  }
  // central park + fountain
  const fountain = cyl(ctx, 0, 0.5, 0, 4, 4.4, 1, std('#c9c6be'), { seg: 28 });
  fountain.castShadow = true;
  const fw = addMesh(ctx, new THREE.Mesh(new THREE.CircleGeometry(3.8, 28), std('#ffffff', { map: tex.water(), transparent: true, opacity: 0.85, roughness: 0.05 })), false);
  fw.rotation.x = -Math.PI / 2; fw.position.y = 1.02;
  cyl(ctx, 0, 1.8, 0, 0.4, 0.6, 2.6, std('#c9c6be'), { seg: 12 });
  W.animated.push((t) => { fw.material.map.offset.set(t * 0.05, 0); });
  W.landmarks.fountain = new THREE.Vector3(0, 0, 0);
  W.landmarks.shelter = landmark(ctx, 'shelter', 26, 26);
  W.landmarks.box = landmark(ctx, 'box', -26, 28);
  W.landmarks.doghouse = landmark(ctx, 'doghouse', 28, -27);
  W.landmarks.bed = landmark(ctx, 'bed', -27, -26);
  W.landmarks.pond = landmark(ctx, 'pond', -6, 30);
  W.homes = [{ x: -27, z: -26, door: new THREE.Vector3(-27, 0, -22) }];
  // parked cars and moving traffic
  for (let i = 0; i < 14; i++) { const v = r.pick([-60, -20, 20, 60]); if (r.chance(0.5)) car(ctx, r.range(-90, 90), v + r.pick([-3.2, 3.2]), Math.PI / 2); else car(ctx, v + r.pick([-3.2, 3.2]), r.range(-90, 90), 0); }
  W.traffic = [];
  for (let i = 0; i < 6; i++) {
    const lane = r.pick([-60, -20, 20, 60]);
    const along = r.chance(0.5);
    const c = car({ ...ctx, physics: { addBoxCentered() {} } }, 0, 0, along ? Math.PI / 2 : 0);
    W.traffic.push({ mesh: c, lane: lane + (i % 2 ? 2 : -2), along, t: r.range(-100, 100), speed: r.range(9, 15) * (i % 2 ? 1 : -1) });
  }
  // benches and hydrants
  for (let i = 0; i < 12; i++) { const p = freeSpot(ctx, 1.5); if (p) box(ctx, p.x, 0.45, p.z, 2, 0.15, 0.6, std('#ffffff', { map: tex.wood('#8d6e4c') })); }
  for (let i = 0; i < 10; i++) { const v = r.pick([-60, -20, 20, 60]); cyl(ctx, r.range(-90, 90), 0.4, v + 5.6, 0.18, 0.22, 0.8, std('#ffd60a'), { seg: 10 }); }
}

// ----------------------------------------------------------- carnival --

function buildCarnival(ctx) {
  const { r, W } = ctx;
  W.roads = [];
  // ferris wheel
  const fx = -35, fz = -35;
  for (const s of [1, -1]) {
    const leg = addMesh(ctx, new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 16, 8), std('#e9ecef', { metalness: 0.6 })));
    leg.position.set(fx - 4, 7.5, fz + s * 2); leg.rotation.x = s * 0.15;
    const leg2 = leg.clone(); leg2.position.x = fx + 4; ctx.scene.add(leg2);
  }
  const wheel = new THREE.Group();
  wheel.position.set(fx, 15, fz);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(12, 0.25, 8, 48), std('#ff006e', { emissive: '#ff006e', emissiveIntensity: 0.4 }));
  wheel.add(rim);
  const cars = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.15, 12, 0.15), std('#ffffff'));
    spoke.rotation.z = a; spoke.position.set(Math.sin(-a) * 6, Math.cos(a) * 6, 0); wheel.add(spoke);
    const gondola = new THREE.Mesh(geo('gond', () => new THREE.CylinderGeometry(0.9, 0.7, 1.2, 10)), std(['#ffbe0b', '#3a86ff', '#8338ec', '#06d6a0'][i % 4]));
    gondola.castShadow = true;
    ctx.scene.add(gondola);
    cars.push({ g: gondola, a });
  }
  ctx.scene.add(wheel);
  ctx.physics.addBoxCentered(fx, 1, fz, 9, 2, 5, null);
  W.animated.push((t, dt) => {
    wheel.rotation.z += dt * 0.15;
    for (const c of cars) { const a = c.a + wheel.rotation.z; c.g.position.set(fx + Math.cos(a) * 12, 15 + Math.sin(a) * 12 - 1, fz); }
  });
  // circus tents
  for (const [tx, tz, s] of [[30, -30, 1.4], [-50, 30, 1], [40, 40, 1.1], [0, 55, 0.9]]) {
    cyl(ctx, tx, 3 * s, tz, 7 * s, 7 * s, 6 * s, std('#ffffff', { map: tex.stripes('#e63946', '#ffffff') }), { seg: 16 });
    const top = addMesh(ctx, new THREE.Mesh(new THREE.ConeGeometry(7.6 * s, 5 * s, 16), std('#ffffff', { map: tex.stripes('#e63946', '#ffffff') })));
    top.position.set(tx, 8.5 * s, tz);
    ctx.physics.addBoxCentered(tx, 8 * s, tz, 6 * s, 1, 6 * s, 'roof');
    const flag = addMesh(ctx, new THREE.Mesh(geo('flag', () => new THREE.BoxGeometry(1, 0.6, 0.05)), std('#ffbe0b')));
    flag.position.set(tx + 0.5, 11.8 * s, tz);
  }
  // rocket on the launch pad (space port)
  const rx = 55, rz = -55;
  cyl(ctx, rx, 0.5, rz, 7, 7, 1, std('#6c757d'), { seg: 24, tag: 'roof' });
  const rocket = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 14, 24), std('#f8f9fa', { metalness: 0.4, roughness: 0.3 })); hull.position.y = 8; rocket.add(hull);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(2, 5, 24), std('#e63946')); nose.position.y = 17.5; rocket.add(nose);
  for (let i = 0; i < 4; i++) { const fin = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4, 3), std('#e63946')); fin.position.set(Math.cos(i * Math.PI / 2) * 2.4, 2.5, Math.sin(i * Math.PI / 2) * 2.4); fin.rotation.y = -i * Math.PI / 2; rocket.add(fin); }
  const win = new THREE.Mesh(new THREE.CircleGeometry(0.7, 20), std('#90e0ef', { emissive: '#1b4965' })); win.position.set(0, 11, 2.01); rocket.add(win);
  rocket.position.set(rx, 1, rz);
  rocket.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  ctx.scene.add(rocket);
  ctx.physics.addBoxCentered(rx, 9, rz, 3.6, 16, 3.6, null);
  W.landmarks.rocket = new THREE.Vector3(rx, 0, rz + 8);
  // balloons drifting up
  const bal = [];
  for (let i = 0; i < 30; i++) {
    const b = addMesh(ctx, new THREE.Mesh(geo('balloon', () => new THREE.SphereGeometry(0.5, 14, 10)), std(r.pick(['#ff006e', '#ffbe0b', '#3a86ff', '#8338ec', '#06d6a0']), { roughness: 0.2 })), false);
    b.scale.y = 1.2;
    b.position.set(r.range(-80, 80), r.range(2, 60), r.range(-80, 80));
    bal.push(b);
  }
  W.animated.push((t, dt) => { for (const b of bal) { b.position.y += dt * 1.5; if (b.position.y > 70) b.position.y = 1; } });
  // fairy lights between poles
  const bulbMat = std('#ffe8a8', { emissive: '#ffcc55', emissiveIntensity: 1.2 });
  for (let i = 0; i < 8; i++) {
    const x0 = r.range(-70, 70), z0 = r.range(-70, 70), x1 = x0 + r.range(-20, 20), z1 = z0 + r.range(-20, 20);
    cyl(ctx, x0, 2.5, z0, 0.1, 0.1, 5, std('#555'), { seg: 6 });
    cyl(ctx, x1, 2.5, z1, 0.1, 0.1, 5, std('#555'), { seg: 6 });
    for (let k = 0; k <= 12; k++) { const t = k / 12; const b = addMesh(ctx, new THREE.Mesh(geo('bulb', () => new THREE.SphereGeometry(0.12, 8, 6)), bulbMat), false); b.position.set(x0 + (x1 - x0) * t, 5 - Math.sin(t * Math.PI) * 1.2, z0 + (z1 - z0) * t); }
  }
  // bouncy castle
  const bcx = -20, bcz = 20;
  box(ctx, bcx, 0.6, bcz, 8, 1.2, 8, std('#ffbe0b', { roughness: 0.4 }), { tag: 'bouncy' });
  for (const [x, z] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) cyl(ctx, bcx + x, 2.2, bcz + z, 0.8, 0.8, 4.4, std('#3a86ff', { roughness: 0.4 }), { seg: 12 });
  W.landmarks.shelter = landmark(ctx, 'shelter', 16, -6);
  W.landmarks.box = landmark(ctx, 'box', -8, -24);
  W.landmarks.doghouse = landmark(ctx, 'doghouse', 22, 18);
  W.landmarks.bed = landmark(ctx, 'bed', -30, 0);
  W.landmarks.pond = landmark(ctx, 'pond', 60, 20);
  W.homes = [{ x: 22, z: 18, door: new THREE.Vector3(22, 0, 21) }];
  for (let i = 0; i < 8; i++) trampoline(ctx, r.range(-80, 80), r.range(-80, 80));
  // game booths
  for (let i = 0; i < 6; i++) {
    const p = freeSpot(ctx, 3); if (!p) continue;
    box(ctx, p.x, 1, p.z, 3, 2, 2, std('#ffffff', { map: tex.stripes(r.pick(['#3a86ff', '#8338ec', '#06d6a0']), '#ffffff') }));
    box(ctx, p.x, 2.8, p.z, 3.4, 0.3, 2.4, std('#ff006e'), { tag: 'roof' });
  }
}
