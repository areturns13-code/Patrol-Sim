// Patrol Sim 3D — original Babylon.js game. World logic in logic.js (2400x1800), 3D scale 0.1.
'use strict';
const L = window.PatrolLogic, W = L.WORLD, S = 0.1;
const $ = id => document.getElementById(id);
const to3 = (x, y) => new BABYLON.Vector3((x - W.w / 2) * S, 0, (y - W.h / 2) * S);
const canvas = $('renderCanvas');
const engine = new BABYLON.Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true });
const scene = new BABYLON.Scene(engine);
scene.clearColor = new BABYLON.Color4(0.45, 0.68, 0.92, 1);
scene.fogMode = BABYLON.Scene.FOGMODE_LINEAR; scene.fogStart = 90; scene.fogEnd = 260;
scene.fogColor = new BABYLON.Color3(0.62, 0.76, 0.92);
const camera = new BABYLON.FreeCamera('cam', new BABYLON.Vector3(0, 18, -30), scene);
camera.fov = 1.05; camera.maxZ = 600;
const hemi = new BABYLON.HemisphericLight('hemi', new BABYLON.Vector3(0, 1, 0), scene);
hemi.intensity = 0.95; hemi.groundColor = new BABYLON.Color3(0.35, 0.4, 0.35);
const sun = new BABYLON.DirectionalLight('sun', new BABYLON.Vector3(-0.5, -1, -0.35), scene);
sun.intensity = 1.15; sun.position = new BABYLON.Vector3(60, 90, 40);
const shadows = new BABYLON.ShadowGenerator(2048, sun);
shadows.useBlurExponentialShadowMap = true; shadows.blurKernel = 24;

function mat(name, r, g, b, emissive) {
  const m = new BABYLON.StandardMaterial(name, scene);
  m.diffuseColor = new BABYLON.Color3(r, g, b);
  m.specularColor = new BABYLON.Color3(0.12, 0.12, 0.12);
  if (emissive) m.emissiveColor = new BABYLON.Color3(emissive[0], emissive[1], emissive[2]);
  return m;
}
function box(name, w, h, d, x, y, z, material, parent) {
  const m = BABYLON.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
  m.position.set(x, y, z); if (material) m.material = material;
  if (parent) m.parent = parent;
  m.receiveShadows = true;
  return m;
}
const rng = L.seeded(20261230);
// Ground + roads
const ground = BABYLON.MeshBuilder.CreateGround('ground', { width: W.w * S + 80, height: W.h * S + 80 }, scene);
ground.material = mat('grass', 0.32, 0.55, 0.28); ground.receiveShadows = true;
const roadMat = mat('road', 0.16, 0.17, 0.2), lineMat = mat('line', 0.95, 0.85, 0.3), walkMat = mat('walk', 0.62, 0.64, 0.66);
for (let x = 0; x <= W.w; x += W.roadEvery) {
  const p = to3(x, W.h / 2);
  box('roadV', W.roadW * S, 0.06, W.h * S, p.x, 0.03, 0, roadMat);
  box('walkV', W.roadW * S + 1.6, 0.04, W.h * S, p.x, 0.015, 0, walkMat);
  for (let y = 40; y < W.h; y += 90) { const q = to3(x, y); box('dash', 0.22, 0.09, 2.6, q.x, 0.07, q.z, lineMat); }
}
for (let y = 0; y <= W.h; y += W.roadEvery) {
  const p = to3(W.w / 2, y);
  box('roadH', W.w * S, 0.06, W.roadW * S, 0, 0.035, p.z, roadMat);
  box('walkH', W.w * S, 0.04, W.roadW * S + 1.6, 0, 0.018, p.z, walkMat);
  for (let x = 40; x < W.w; x += 90) { const q = to3(x, y); box('dash', 2.6, 0.09, 0.22, q.x, 0.075, q.z, lineMat); }
}
// Buildings (AABB list for collision, world coords)
const buildings = [];
const palette = [[0.75,0.62,0.5],[0.55,0.65,0.78],[0.8,0.72,0.6],[0.62,0.58,0.72],[0.85,0.65,0.55],[0.5,0.7,0.68],[0.78,0.78,0.82]];
const winMat = mat('windows', 0.15, 0.28, 0.45, [0.1, 0.18, 0.3]);
for (let bx = 0; bx < W.w / W.roadEvery; bx++) for (let by = 0; by < W.h / W.roadEvery; by++) {
  const cx = bx * W.roadEvery + W.roadEvery / 2, cy = by * W.roadEvery + W.roadEvery / 2;
  if (bx === 3 && by === 2) continue; // police station block
  const n = 2 + Math.floor(rng() * 3);
  for (let i = 0; i < n; i++) {
    const bw = 70 + rng() * 70, bd = 70 + rng() * 70, bh = 90 + rng() * 340;
    const x = cx + (rng() - 0.5) * 110, y = cy + (rng() - 0.5) * 110;
    const p = to3(x, y), c = palette[Math.floor(rng() * palette.length)];
    const b = box('building', bw * S, bh * S, bd * S, p.x, bh * S / 2, p.z, mat('b', c[0], c[1], c[2]));
    shadows.addShadowCaster(b);
    box('roof', bw * S + 0.3, 0.35, bd * S + 0.3, p.x, bh * S + 0.15, p.z, mat('roof', 0.3, 0.3, 0.34));
    for (let f = 1; f < Math.min(6, bh / 70); f++)
      box('win', bw * S * 0.82, 0.55, bd * S + 0.06, p.x, f * 6.5, p.z, winMat);
    buildings.push({ x: x - bw / 2, y: y - bd / 2, w: bw, h: bd });
  }
  // trees + lamps on block corners
  for (let i = 0; i < 3; i++) {
    const x = cx + (rng() - 0.5) * 210, y = cy + (rng() - 0.5) * 210, p = to3(x, y);
    const trunk = BABYLON.MeshBuilder.CreateCylinder('trunk', { height: 1.6, diameter: 0.35 }, scene);
    trunk.position.set(p.x, 0.8, p.z); trunk.material = mat('trunk', 0.4, 0.28, 0.16);
    const top = BABYLON.MeshBuilder.CreateSphere('tree', { diameter: 2.6 + rng() * 1.4, segments: 10 }, scene);
    top.position.set(p.x, 3, p.z); top.material = mat('leaf', 0.16, 0.45, 0.2);
    shadows.addShadowCaster(top);
  }
}
// Police station
(function station() {
  const x = 3 * W.roadEvery + 150, y = 2 * W.roadEvery + 150, p = to3(x, y);
  const b = box('station', 17, 7, 13, p.x, 3.5, p.z, mat('station', 0.16, 0.3, 0.62));
  shadows.addShadowCaster(b);
  box('stationRoof', 18, 0.5, 14, p.x, 7.2, p.z, mat('sr', 0.1, 0.14, 0.3));
  const tex = new BABYLON.DynamicTexture('sign', { width: 1024, height: 128 }, scene);
  tex.drawText('★ POLICE STATION ★', null, 88, 'bold 72px Arial', '#ffffff', '#123a8f', true);
  const sign = BABYLON.MeshBuilder.CreatePlane('sign', { width: 15, height: 1.9 }, scene);
  sign.position.set(p.x, 5.6, p.z - 6.56); sign.rotation.y = Math.PI;
  const sm = new BABYLON.StandardMaterial('signMat', scene); sm.diffuseTexture = tex; sm.emissiveTexture = tex;
  sign.material = sm;
  buildings.push({ x: x - 85, y: y - 65, w: 170, h: 130 });
  window.__station = { x, y };
})();
const STATION = window.__station;

// Car factory (forward = +Z). opts: vehicle db entry {primary,secondary,stripe,label,body}
function makeCar(bodyColor, police, opts) {
  opts = opts || {};
  const primary = opts.primary || bodyColor;
  const secondary = opts.secondary || (police ? [0.94, 0.95, 0.97] : bodyColor);
  const stripeC = opts.stripe || [0.05, 0.25, 0.85];
  const type = opts.body || 'sedan';
  const root = new BABYLON.TransformNode('car', scene);
  const body = mat('body', primary[0], primary[1], primary[2]);
  const doors = mat('doors', secondary[0], secondary[1], secondary[2]);
  const dark = mat('dark', 0.08, 0.09, 0.12), glass = mat('glass', 0.1, 0.22, 0.38, [0.05, 0.1, 0.18]);
  const dims = { sedan: [2.0, 4.6, 0.62, 1.66], suv: [2.15, 4.9, 0.85, 2.05],
                 truck: [2.15, 5.3, 0.85, 1.95], van: [2.25, 5.2, 1.5, 2.45] }[type];
  const Wd = dims[0], Ld = dims[1], bodyH = dims[2], roofY = dims[3];
  const lower = box('lower', Wd, bodyH, Ld, 0, 0.35 + bodyH / 2, 0, body, root);
  if (police) { // white doors = two-tone Sheriff green/white, Police black/white
    box('doorL', 0.06, bodyH * 0.92, Ld * 0.52, -Wd / 2 - 0.01, 0.35 + bodyH / 2, -0.15, doors, root);
    box('doorR', 0.06, bodyH * 0.92, Ld * 0.52, Wd / 2 + 0.01, 0.35 + bodyH / 2, -0.15, doors, root);
  }
  if (type === 'van') {
    box('vanBox', Wd * 0.98, 1.15, Ld * 0.72, 0, roofY - 0.55, -0.55, body, root);
    box('windshield', Wd * 0.9, 0.8, 0.1, 0, roofY - 0.75, Ld * 0.32, glass, root);
  } else if (type === 'truck') {
    box('hood', Wd * 0.95, 0.42, 1.15, 0, 0.35 + bodyH + 0.1, Ld / 2 - 0.65, body, root);
    box('cab', Wd * 0.92, roofY - bodyH - 0.25, 1.7, 0, (roofY + bodyH) / 2 + 0.15, 0.75, glass, root);
    box('bed', Wd * 0.96, 0.55, 2.1, 0, 0.35 + bodyH + 0.18, -Ld / 2 + 1.15, body, root);
    box('bedIn', Wd * 0.82, 0.12, 1.9, 0, 0.35 + bodyH + 0.48, -Ld / 2 + 1.15, dark, root);
  } else {
    const cabLen = type === 'suv' ? 3.1 : 2.1, cabZ = type === 'suv' ? -0.45 : -0.25;
    box('hood', Wd * 0.95, 0.4, 1.1, 0, 0.35 + bodyH + 0.08, Ld / 2 - 0.62, body, root);
    box('cabin', Wd * 0.9, roofY - bodyH - 0.3, cabLen, 0, (roofY + bodyH) / 2 + 0.12, cabZ, glass, root);
    box('roofC', Wd * 0.94, 0.14, cabLen + 0.1, 0, roofY, cabZ, police ? body : body, root);
  }
  if (police) {
    const sm = mat('stripe', stripeC[0], stripeC[1], stripeC[2]);
    box('stripeL', 0.07, 0.3, Ld + 0.02, -Wd / 2 - 0.02, 0.52, 0, sm, root);
    box('stripeR', 0.07, 0.3, Ld + 0.02, Wd / 2 + 0.02, 0.52, 0, sm, root);
    box('pushbar', Wd * 0.95, 0.7, 0.18, 0, 0.55, Ld / 2 + 0.14, dark, root);
    if (opts.label) {
      const tex = new BABYLON.DynamicTexture('label', { width: 1024, height: 160 }, scene);
      const bg = 'rgb(' + secondary.map(v => Math.round(v * 255)).join(',') + ')';
      const fg = 'rgb(' + primary.map(v => Math.round(v * 255)).join(',') + ')';
      tex.drawText(opts.label, null, 112, 'bold 96px Arial', fg, bg, true);
      [-1, 1].forEach(side => {
        const p = BABYLON.MeshBuilder.CreatePlane('labelPlane', { width: Ld * 0.5, height: 0.62 }, scene);
        p.position.set(side * (Wd / 2 + 0.06), 0.35 + bodyH / 2 + 0.08, -0.15);
        p.rotation.y = side * Math.PI / 2; p.parent = root;
        const m = new BABYLON.StandardMaterial('labelMat', scene);
        m.diffuseTexture = tex; m.emissiveTexture = tex; p.material = m;
      });
    }
  }
  const hl = mat('head', 1, 0.95, 0.75, [1, 0.92, 0.6]), tl = mat('tail', 0.7, 0.05, 0.05, [0.8, 0.05, 0.05]);
  box('hl', 0.42, 0.22, 0.08, -Wd * 0.33, 0.72, Ld / 2 + 0.02, hl, root);
  box('hr', 0.42, 0.22, 0.08, Wd * 0.33, 0.72, Ld / 2 + 0.02, hl, root);
  box('tl', 0.42, 0.2, 0.08, -Wd * 0.33, 0.74, -Ld / 2 - 0.02, tl, root);
  box('tr', 0.42, 0.2, 0.08, Wd * 0.33, 0.74, -Ld / 2 - 0.02, tl, root);
  const wheels = [];
  const tire = mat('tire', 0.05, 0.05, 0.06), hub = mat('hub', 0.75, 0.78, 0.82);
  const wz = Ld / 2 - 0.85;
  [[-Wd / 2 + 0.05, wz], [Wd / 2 - 0.05, wz], [-Wd / 2 + 0.05, -wz], [Wd / 2 - 0.05, -wz]].forEach(([wx, wzz]) => {
    const w = BABYLON.MeshBuilder.CreateCylinder('wheel', { height: 0.34, diameter: 0.82, tessellation: 18 }, scene);
    w.rotation.z = Math.PI / 2; w.position.set(wx, 0.41, wzz); w.material = tire; w.parent = root;
    const h = BABYLON.MeshBuilder.CreateCylinder('hub', { height: 0.36, diameter: 0.42, tessellation: 12 }, scene);
    h.rotation.z = Math.PI / 2; h.position.set(wx, 0.41, wzz); h.material = hub; h.parent = root;
    wheels.push(w, h);
  });
  shadows.addShadowCaster(lower);
  let lightbar = null;
  if (police) {
    box('barBase', 1.5, 0.16, 0.5, 0, roofY + 0.14, -0.25, dark, root);
    const red = box('barRed', 0.68, 0.3, 0.44, -0.38, roofY + 0.34, -0.25, mat('red', 0.8, 0.05, 0.05, [0.5, 0, 0]), root);
    const blue = box('barBlue', 0.68, 0.3, 0.44, 0.38, roofY + 0.34, -0.25, mat('blue', 0.05, 0.2, 0.9, [0, 0.1, 0.5]), root);
    const rl = new BABYLON.PointLight('rl', new BABYLON.Vector3(-0.4, roofY + 0.6, -0.25), scene);
    rl.diffuse = new BABYLON.Color3(1, 0.1, 0.1); rl.intensity = 0; rl.range = 26; rl.parent = root;
    const bl = new BABYLON.PointLight('bl', new BABYLON.Vector3(0.4, roofY + 0.6, -0.25), scene);
    bl.diffuse = new BABYLON.Color3(0.15, 0.35, 1); bl.intensity = 0; bl.range = 26; bl.parent = root;
    lightbar = { red, blue, rl, bl };
  }
  return { root, wheels, lightbar };
}
const VDB = window.PatrolVehicles;
let selectedVehicle = VDB.vehicles.find(v => v.id === localStorage.getItem('patrolVehicle')) || VDB.vehicles[0];
let playerMesh = makeCar(selectedVehicle.primary, true, selectedVehicle);
function setVehicle(v) {
  selectedVehicle = v;
  localStorage.setItem('patrolVehicle', v.id);
  const old = playerMesh;
  playerMesh = makeCar(v.primary, true, v);
  old.root.dispose(false, true);
  const el = document.getElementById('vehName');
  if (el) el.textContent = v.name;
}
// Traffic
const trafficColors = [[0.85,0.2,0.2],[0.2,0.45,0.9],[0.95,0.75,0.15],[0.25,0.75,0.35],[0.9,0.5,0.12],[0.6,0.3,0.85],[0.85,0.85,0.88],[0.15,0.7,0.75]];
const traffic = [];
for (let i = 0; i < 14; i++) {
  const vertical = rng() < 0.5;
  const lane = Math.floor(rng() * 8) * W.roadEvery + (rng() < 0.5 ? -24 : 24);
  const t = { vertical, lane, pos: rng() * (vertical ? W.h : W.w), dir: rng() < 0.5 ? 1 : -1,
    speed: 120 + rng() * 90, mesh: makeCar(trafficColors[i % trafficColors.length], false) };
  traffic.push(t);
}
// Pedestrians
const peds = [];
for (let i = 0; i < 18; i++) {
  const root = new BABYLON.TransformNode('ped', scene);
  const c = trafficColors[i % trafficColors.length];
  const body = BABYLON.MeshBuilder.CreateCapsule('pedBody', { height: 1.55, radius: 0.32 }, scene);
  body.position.y = 0.85; body.material = mat('ped', c[0], c[1], c[2]); body.parent = root;
  const head = BABYLON.MeshBuilder.CreateSphere('pedHead', { diameter: 0.52, segments: 10 }, scene);
  head.position.y = 1.85; head.material = mat('skin', 0.92, 0.72, 0.55); head.parent = root;
  shadows.addShadowCaster(body);
  peds.push({ root, x: 100 + rng() * (W.w - 200), y: Math.floor(rng() * 7) * W.roadEvery + 62,
    dir: rng() < 0.5 ? 1 : -1, speed: 26 + rng() * 22, phase: rng() * 6 });
}
// Call marker: beam + ring + floating icon
const marker = new BABYLON.TransformNode('marker', scene);
const beam = BABYLON.MeshBuilder.CreateCylinder('beam', { height: 26, diameterTop: 1.2, diameterBottom: 4.6, tessellation: 24 }, scene);
beam.position.y = 13; beam.parent = marker;
const beamMat = new BABYLON.StandardMaterial('beamMat', scene);
beamMat.diffuseColor = new BABYLON.Color3(1, 0.8, 0.1); beamMat.emissiveColor = new BABYLON.Color3(1, 0.65, 0);
beamMat.alpha = 0.34; beam.material = beamMat;
const ring = BABYLON.MeshBuilder.CreateTorus('ring', { diameter: 8.6, thickness: 0.34, tessellation: 40 }, scene);
ring.rotation.x = Math.PI / 2; ring.position.y = 0.25; ring.parent = marker;
ring.material = mat('ring', 1, 0.8, 0.1, [0.9, 0.6, 0]);
const iconTex = new BABYLON.DynamicTexture('icon', { width: 256, height: 256 }, scene);
const iconPlane = BABYLON.MeshBuilder.CreatePlane('iconPlane', { size: 5.2 }, scene);
iconPlane.position.y = 8.4; iconPlane.parent = marker; iconPlane.billboardMode = BABYLON.Mesh.BILLBOARDMODE_ALL;
const iconMat = new BABYLON.StandardMaterial('iconMat', scene);
iconMat.diffuseTexture = iconTex; iconMat.emissiveTexture = iconTex; iconMat.opacityTexture = iconTex;
iconMat.disableLighting = true; iconPlane.material = iconMat;
marker.setEnabled(false);
function setMarkerIcon(icon) {
  const ctx = iconTex.getContext(); ctx.clearRect(0, 0, 256, 256);
  ctx.font = '190px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(icon, 128, 138); iconTex.update();
}

// ---- Game state ----
const demo = new URLSearchParams(location.search).has('demo');
let state = 'menu', paused = false, camMode = 0; // 0 chase 1 high 2 hood
let car, call = null, callId = 0, nextCallIn = 2, resolving = 0, resolveTotal = 0;
let xp = 0, money = 0, done = 0, missed = 0, damage = 0, shiftLeft = 300, lightsOn = false, soundOn = true;
let toastTimer = 0, elapsed = 0;
const keys = {};
function resetCar() { car = { x: STATION.x - 190, y: STATION.y + 150, angle: 0, speed: 0 }; }
resetCar();
function toast(msg, secs) {
  const t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
  toastTimer = secs || 3;
}
// Audio: siren + horn (WebAudio, created on first user gesture)
let AC = null, sirenOsc = null, sirenGain = null;
function audio() { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); return AC; }
function setSiren(on) {
  if (!soundOn) on = false;
  if (on && !sirenOsc) {
    const ac = audio(); sirenOsc = ac.createOscillator(); sirenGain = ac.createGain();
    sirenOsc.type = 'triangle'; sirenGain.gain.value = 0.045;
    const lfo = ac.createOscillator(), lg = ac.createGain();
    lfo.frequency.value = 0.55; lg.gain.value = 260;
    sirenOsc.frequency.value = 980; lfo.connect(lg); lg.connect(sirenOsc.frequency);
    sirenOsc.connect(sirenGain); sirenGain.connect(ac.destination);
    sirenOsc.start(); lfo.start(); sirenOsc._lfo = lfo;
  } else if (!on && sirenOsc) {
    try { sirenOsc.stop(); sirenOsc._lfo.stop(); } catch (e) {}
    sirenOsc = null;
  }
}
function horn() {
  if (!soundOn) return; const ac = audio();
  [370, 466].forEach(f => { const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(0.05, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.45);
    o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.5); });
}
function beep(f, d) {
  if (!soundOn) return; const ac = audio(), o = ac.createOscillator(), g = ac.createGain();
  o.frequency.value = f; g.gain.setValueAtTime(0.06, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + (d || 0.18));
  o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + (d || 0.18) + 0.05);
}

function startShift() {
  xp = 0; money = 0; done = 0; missed = 0; damage = 0; call = null; resolving = 0;
  shiftLeft = parseInt($('shiftLen').value, 10) || 300;
  nextCallIn = 1.5; resetCar(); state = 'play'; paused = false;
  $('menu').classList.add('hidden'); $('over').classList.add('hidden');
  ['hud', 'dispatch', 'minimap', 'speedo'].forEach(id => $(id).classList.remove('hidden'));
  if (matchMedia('(pointer:coarse)').matches) $('touch').classList.remove('hidden');
  toast('🚔 Shift started — patrol Palm City!', 3); audio(); beep(880, 0.15);
  updateDispatch();
}
function endShift() {
  state = 'over'; setSiren(false); lightsOn = false; marker.setEnabled(false);
  const rank = L.rankFor(xp).name;
  $('summary').innerHTML =
    '🏅 Final rank: <b>' + rank + '</b> (' + xp + ' XP)<br>' +
    '✅ Calls handled: <b>' + done + '</b> · ❌ Missed: <b>' + missed + '</b><br>' +
    '💵 Earned: <b>$' + money + '</b><br>🚗 Car damage: <b>' + Math.round(damage) + '%</b>';
  $('over').classList.remove('hidden');
  ['hud', 'dispatch', 'minimap', 'speedo', 'touch', 'prompt', 'resolve'].forEach(id => $(id).classList.add('hidden'));
}
function newCall() {
  call = L.makeCall(Math.random, car, ++callId);
  const p = to3(call.x, call.y); marker.position.set(p.x, 0, p.z);
  setMarkerIcon(call.icon); marker.setEnabled(true);
  beep(660, 0.12); setTimeout(() => beep(990, 0.14), 140);
  toast('📻 Dispatch: ' + call.code + ' — ' + call.title + ' at ' + call.street, 4);
  updateDispatch();
}
function updateDispatch() {
  if (!call) {
    $('dispTitle').textContent = 'No active call';
    $('dispDesc').textContent = 'Patrol Palm City in 3D. Dispatch will send calls.';
    $('dispMeta').textContent = ''; $('dispTimer').textContent = ''; $('dispBar').style.width = '100%';
    return;
  }
  $('dispTitle').textContent = call.icon + ' ' + call.title;
  $('dispDesc').textContent = call.desc;
  const d = Math.round(L.dist(car, call) * S * 10) / 10;
  $('dispMeta').textContent = '📍 ' + call.street + ' · ' + Math.round(L.dist(car, call)) + 'm · 💵 $' + call.reward + '+';
  $('dispTimer').textContent = L.fmtTime(call.timeLeft);
  $('dispBar').style.width = Math.max(0, call.timeLeft / call.timeTotal * 100) + '%';
}
function finishCall() {
  const earned = L.scoreCall(call, call.timeLeft, damage * 0.2);
  money += earned; xp += Math.round(earned / 2); done++;
  toast('✅ Call handled! +$' + earned + ' · +' + Math.round(earned / 2) + ' XP — ' + L.rankFor(xp).name, 4);
  beep(784, 0.15); setTimeout(() => beep(1046, 0.2), 150);
  call = null; resolving = 0; marker.setEnabled(false);
  $('resolve').classList.add('hidden'); nextCallIn = 4 + Math.random() * 5;
  updateDispatch();
}
function tryHandle() {
  if (state !== 'play' || !call || resolving) return;
  if (L.dist(car, call) < 95 && Math.abs(car.speed) < 25) {
    resolving = resolveTotal = 3.2;
    $('resolveTitle').textContent = call.icon + ' On scene — ' + call.title;
    $('resolveText').textContent = 'Handling the call…';
    $('resolve').classList.remove('hidden'); $('prompt').classList.add('hidden');
  }
}
function toggleLights() {
  lightsOn = !lightsOn; setSiren(lightsOn);
  toast(lightsOn ? '🚨 Lights & siren ON — traffic yields' : 'Lights off', 2);
}
addEventListener('keydown', e => {
  const k = e.key.toLowerCase(); keys[k] = true;
  if (['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k)) e.preventDefault();
  if (k === 'l' && state === 'play') toggleLights();
  if (k === 'h') horn();
  if (k === 'e') tryHandle();
  if (k === 'c') { camMode = (camMode + 1) % 3; toast('🎥 Camera: ' + ['Chase', 'High', 'Hood'][camMode], 1.6); }
  if (k === 'p' && state === 'play') { paused = !paused; toast(paused ? '⏸ Paused' : '▶ Resumed', 1.6); }
  if (k === 'enter' && state !== 'play') startShift();
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
document.querySelectorAll('#touch button').forEach(b => {
  const k = b.dataset.k;
  const on = e => { e.preventDefault();
    if (k === 'lights') toggleLights(); else if (k === 'action') tryHandle();
    else keys[{ up: 'w', down: 's', left: 'a', right: 'd' }[k]] = true; };
  const off = e => { e.preventDefault();
    if (['up','down','left','right'].includes(k)) keys[{ up: 'w', down: 's', left: 'a', right: 'd' }[k]] = false; };
  b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off);
  b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
});
$('btnStart').onclick = startShift;
$('btnAgain').onclick = startShift;
$('btnPause').onclick = () => { paused = !paused; toast(paused ? '⏸ Paused' : '▶ Resumed', 1.6); };
$('btnCam').onclick = () => { camMode = (camMode + 1) % 3; toast('🎥 Camera: ' + ['Chase', 'High', 'Hood'][camMode], 1.6); };
$('btnSound').onclick = () => { soundOn = !soundOn; $('btnSound').textContent = soundOn ? '🔊' : '🔇'; if (!soundOn) setSiren(false); else if (lightsOn) setSiren(true); };

function collideBuildings() {
  for (const b of buildings) {
    const nx = L.clamp(car.x, b.x, b.x + b.w), ny = L.clamp(car.y, b.y, b.y + b.h);
    const d = Math.hypot(car.x - nx, car.y - ny);
    if (d < 26) {
      if (Math.abs(car.speed) > 90) { damage = Math.min(100, damage + Math.abs(car.speed) / 28); beep(140, 0.2); }
      const push = 27 - d || 1;
      const ux = d > 0.01 ? (car.x - nx) / d : 1, uy = d > 0.01 ? (car.y - ny) / d : 0;
      car.x += ux * push; car.y += uy * push; car.speed *= -0.22;
    }
  }
}
function drawMinimap() {
  const cv = $('minimap'), ctx = cv.getContext('2d');
  const sx = cv.width / W.w, sy = cv.height / W.h;
  ctx.fillStyle = '#274b2a'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.fillStyle = '#3a3f47';
  for (let x = 0; x <= W.w; x += W.roadEvery) ctx.fillRect(x * sx - 3, 0, 6, cv.height);
  for (let y = 0; y <= W.h; y += W.roadEvery) ctx.fillRect(0, y * sy - 3, cv.width, 6);
  ctx.font = '11px Arial'; ctx.fillText('⭐', STATION.x * sx - 6, STATION.y * sy + 4);
  if (call) { ctx.font = '14px Arial'; ctx.fillText(call.icon, call.x * sx - 8, call.y * sy + 5);
    ctx.strokeStyle = '#f5c518'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(car.x * sx, car.y * sy); ctx.lineTo(call.x * sx, call.y * sy); ctx.stroke(); }
  ctx.save(); ctx.translate(car.x * sx, car.y * sy); ctx.rotate(car.angle);
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#0b5ed7'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-6, -5); ctx.lineTo(-6, 5); ctx.closePath();
  ctx.fill(); ctx.stroke(); ctx.restore();
}
let camPos = new BABYLON.Vector3(0, 16, -28), camTarget = new BABYLON.Vector3();
function placeMesh(mesh, x, y, angle) {
  const p = to3(x, y); mesh.root.position.set(p.x, 0, p.z);
  mesh.root.rotation.y = Math.atan2(Math.cos(angle), Math.sin(angle));
}
let last = performance.now();
engine.runRenderLoop(() => {
  const now = performance.now();
  let dt = Math.min(0.05, (now - last) / 1000); last = now;
  elapsed += dt;
  if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) $('toast').classList.add('hidden'); }

  if (state === 'play' && !paused) {
    shiftLeft -= dt;
    if (shiftLeft <= 0) { shiftLeft = 0; endShift(); }
    const input = {
      throttle: (keys.w || keys.arrowup ? 1 : 0) + (keys.s || keys.arrowdown ? -1 : 0),
      steer: (keys.a || keys.arrowleft ? -1 : 0) + (keys.d || keys.arrowright ? 1 : 0),
      handbrake: !!keys[' ']
    };
    const offRoad = !L.isOnRoad(car.x, car.y);
    L.stepCar(car, input, dt * (offRoad ? 0.72 : 1));
    if (offRoad) car.speed *= (1 - 0.9 * dt);
    collideBuildings();
    // station repair
    if (L.dist(car, STATION) < 210 && damage > 0) damage = Math.max(0, damage - 14 * dt);
    // calls
    if (!call) { nextCallIn -= dt; if (nextCallIn <= 0) newCall(); }
    else if (!resolving) {
      call.timeLeft -= dt;
      if (call.timeLeft <= 0) {
        missed++; toast('❌ Call expired — ' + call.title + ' missed', 3.5); beep(220, 0.3);
        call = null; marker.setEnabled(false); nextCallIn = 3.5; updateDispatch();
      }
    }
    if (resolving > 0) {
      resolving -= dt;
      $('resolveBar').style.width = (100 - resolving / resolveTotal * 100) + '%';
      if (resolving <= 0) finishCall();
    }
    const near = call && !resolving && L.dist(car, call) < 95;
    $('prompt').classList.toggle('hidden', !(near && Math.abs(car.speed) < 25));
    if (near && Math.abs(car.speed) >= 25) $('prompt').classList.remove('hidden'),
      $('prompt').innerHTML = 'Slow down & stop at the marker';
    else $('prompt').innerHTML = 'Press <b>E</b> to handle the call';
    // traffic
    for (const t of traffic) {
      const tp = t.vertical ? { x: t.lane, y: t.pos } : { x: t.pos, y: t.lane };
      const nearPlayer = L.dist(tp, car) < 260;
      const sp = (lightsOn && nearPlayer) ? t.speed * 0.18 : t.speed;
      t.pos += t.dir * sp * dt;
      const lim = t.vertical ? W.h : W.w;
      if (t.pos > lim + 60) t.pos = -60; if (t.pos < -60) t.pos = lim + 60;
      const angle = t.vertical ? (t.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (t.dir > 0 ? 0 : Math.PI);
      placeMesh(t.mesh, tp.x, tp.y, angle);
      t.mesh.wheels.forEach(w => w.rotation.x += sp * dt * S / 0.39);
      if (L.dist(tp, car) < 44 && Math.abs(car.speed) > 60) {
        damage = Math.min(100, damage + 4); car.speed *= 0.45; beep(160, 0.2);
        toast('💥 Collision! Damage ' + Math.round(damage) + '% — repair at ⭐ station', 2.5);
      }
    }
    for (const p of peds) {
      p.x += p.dir * p.speed * dt;
      if (p.x > W.w - 60) p.dir = -1; if (p.x < 60) p.dir = 1;
      const q = to3(p.x, p.y);
      p.root.position.set(q.x, Math.abs(Math.sin(elapsed * 7 + p.phase)) * 0.12, q.z);
      p.root.rotation.y = p.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    // HUD
    const rank = L.rankFor(xp);
    $('hudRank').textContent = '🏅 ' + rank.name + ' · ' + xp + ' XP' + (rank.next ? ' → ' + rank.next.name + ' ' + rank.next.at : '');
    $('hudMoney').textContent = '💵 $' + money;
    $('hudCalls').textContent = '✅ ' + done + ' · ❌ ' + missed;
    $('hudShift').textContent = '⏱ Shift ' + L.fmtTime(shiftLeft);
    $('speedVal').textContent = L.mph(car.speed);
    $('damageBar').style.width = (100 - damage) + '%';
    $('damageBar').style.background = damage > 65 ? '#ef4444' : damage > 35 ? '#f5c518' : '#22c55e';
    if (call && Math.floor(elapsed * 4) !== Math.floor((elapsed - dt) * 4)) updateDispatch();
    drawMinimap();
  }
  // player mesh + lightbar flash
  placeMesh(playerMesh, car.x, car.y, car.angle);
  playerMesh.wheels.forEach(w => w.rotation.x += car.speed * dt * S / 0.39);
  const lb = playerMesh.lightbar, flash = Math.floor(elapsed * 5) % 2 === 0;
  lb.rl.intensity = lightsOn && flash ? 2.4 : 0;
  lb.bl.intensity = lightsOn && !flash ? 2.4 : 0;
  lb.red.material.emissiveColor.set(lightsOn && flash ? 1.6 : 0.35, 0, 0);
  lb.blue.material.emissiveColor.set(0, 0.1, lightsOn && !flash ? 1.8 : 0.4);
  if (marker.isEnabled()) {
    // ring pulses via scaling below
    const sc = 1 + Math.sin(elapsed * 4) * 0.1; ring.scaling.set(sc, sc, 1);
    iconPlane.position.y = 8.4 + Math.sin(elapsed * 2.6) * 0.7;
    beamMat.alpha = 0.26 + Math.sin(elapsed * 4) * 0.1;
  }
  // camera
  const p = to3(car.x, car.y);
  const fwd = new BABYLON.Vector3(Math.cos(car.angle), 0, Math.sin(car.angle));
  let desired, look;
  if (state === 'menu') {
    const a = elapsed * 0.12;
    desired = new BABYLON.Vector3(p.x + Math.sin(a) * 26, 13, p.z + Math.cos(a) * 26);
    look = new BABYLON.Vector3(p.x, 2, p.z);
    camPos.copyFrom(desired);
  } else if (camMode === 2) {
    desired = p.add(fwd.scale(0.4)); desired.y = 1.75;
    look = p.add(fwd.scale(30)); look.y = 1.4; camPos.copyFrom(desired);
  } else {
    const back = camMode === 1 ? 34 : 15.5, up = camMode === 1 ? 30 : 7.2;
    desired = p.subtract(fwd.scale(back)); desired.y = up;
    camPos = BABYLON.Vector3.Lerp(camPos, desired, 1 - Math.pow(0.0015, dt));
    look = p.add(fwd.scale(9)); look.y = 1.6;
  }
  camera.position.copyFrom(camPos);
  camTarget = BABYLON.Vector3.Lerp(camTarget, look, state === 'menu' ? 1 : 1 - Math.pow(0.0005, dt));
  camera.setTarget(camTarget);
  scene.render();
});
addEventListener('resize', () => engine.resize());
// ---- Motor Pool: Sheriff / Police / Motor Pool tabs + category filter ----
let poolDept = selectedVehicle.dept, poolCat = 'all';
const rgb = c => 'rgb(' + c.map(v => Math.round(v * 255)).join(',') + ')';
function renderPool() {
  document.querySelectorAll('#deptTabs .tab').forEach(t =>
    t.classList.toggle('active', t.dataset.dept === poolDept));
  document.querySelectorAll('#catTabs .tab').forEach(t =>
    t.classList.toggle('active', t.dataset.cat === poolCat));
  const list = VDB.vehicles.filter(v => v.dept === poolDept &&
    (poolCat === 'all' || v.category === poolCat));
  $('vehGrid').innerHTML = list.length ? '' :
    '<p class="fine">No vehicles in this category for this department.</p>';
  for (const v of list) {
    const card = document.createElement('button');
    card.className = 'vehCard' + (v.id === selectedVehicle.id ? ' sel' : '');
    card.innerHTML =
      '<div class="vehSwatch" style="background:' + rgb(v.primary) + '">' +
        '<span style="background:' + rgb(v.secondary) + ';color:' + rgb(v.primary) + '">' +
        (v.label || 'UNMARKED') + '</span></div>' +
      '<h3>' + v.name + '</h3>' +
      '<div class="vehMeta">' + v.category.toUpperCase() + ' · ' +
        (v.cost ? '$' + v.cost.toLocaleString() : 'Starter') + ' · ' + v.rank + '</div>' +
      ['speed', 'handling', 'durability'].map(k =>
        '<div class="stat"><b>' + k + '</b><div class="bar"><div style="width:' +
        v[k] + '%"></div></div>' + v[k] + '</div>').join('') +
      '<div class="vehPick">' + (v.id === selectedVehicle.id ? '✓ Selected' : 'Tap to drive') + '</div>';
    card.onclick = () => {
      setVehicle(v); renderPool();
      toast('🚔 ' + v.name + ' ready', 2.5); beep(880, 0.12);
    };
    $('vehGrid').appendChild(card);
  }
}
document.querySelectorAll('#deptTabs .tab').forEach(t =>
  t.onclick = () => { poolDept = t.dataset.dept; renderPool(); });
document.querySelectorAll('#catTabs .tab').forEach(t =>
  t.onclick = () => { poolCat = t.dataset.cat; renderPool(); });
$('btnPool').onclick = () => { renderPool(); $('motorpool').classList.remove('hidden'); };
$('btnPoolClose').onclick = () => $('motorpool').classList.add('hidden');
$('vehName').textContent = selectedVehicle.name;
if (new URLSearchParams(location.search).has('pool')) {
  renderPool(); $('motorpool').classList.remove('hidden');
}

if (demo) {
  startShift();
  car.x = 900; car.y = 750; car.angle = -0.5; car.speed = 0;
  call = { id: 1, type: 'alarm', title: 'Store alarm', code: '10-90', icon: '🚨',
    desc: 'Silent alarm at a store. Check the building.', x: 900, y: 600,
    street: 'Harbor Blvd & 3rd St', reward: 170, timeLeft: 62, timeTotal: 70, status: 'active' };
  const p = to3(call.x, call.y); marker.position.set(p.x, 0, p.z);
  setMarkerIcon(call.icon); marker.setEnabled(true);
  setVehicle(VDB.vehicles.find(v=>v.id==='sheriff-explorer')); lightsOn = true; money = 340; xp = 420; done = 2;
  camPos.set(p.x + 14, 10, p.z + 24); camTarget.set(p.x, 2, p.z - 6);
  updateDispatch();
  window.__patrolReady = true;
}
window.__patrol = { scene, engine, get car() { return car; }, startShift };
