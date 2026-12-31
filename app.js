// Patrol Sim 3D — original Babylon.js game. World logic in logic.js (2400x1800), 3D scale 0.1.
// Ultra-realistic web rendering: procedural PBR textures (generated in code, no external
// assets), clearcoat car paint, reflective glass, ACES tone mapping, bloom, soft shadows,
// environment reflections from a probe of the procedural sky.
'use strict';
const L = window.PatrolLogic, W = L.WORLD, S = 0.1;
const $ = id => document.getElementById(id);
const to3 = (x, y) => new BABYLON.Vector3((x - W.w / 2) * S, 0, (y - W.h / 2) * S);
const canvas = $('renderCanvas');
const IS_TOUCH = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
const IS_PHONE = IS_TOUCH && Math.min(screen.width, screen.height) <= 820;
const QUALITY = new URLSearchParams(location.search).get('quality') ||
  localStorage.getItem('patrolQuality') ||
  (IS_PHONE ? 'balanced' : IS_TOUCH ? 'high' : 'ultra');
const engine = new BABYLON.Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true, antialias: true });
engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1,
  QUALITY === 'ultra' ? 2 : QUALITY === 'high' ? 1.5 : 1));
const scene = new BABYLON.Scene(engine);
scene.clearColor = new BABYLON.Color4(0.55, 0.72, 0.92, 1);
scene.fogMode = BABYLON.Scene.FOGMODE_LINEAR; scene.fogStart = 190; scene.fogEnd = 560;
scene.fogColor = new BABYLON.Color3(0.74, 0.82, 0.92);
scene.environmentIntensity = 0.78;
scene.imageProcessingConfiguration.toneMappingEnabled = true;
scene.imageProcessingConfiguration.toneMappingType = BABYLON.ImageProcessingConfiguration.TONEMAPPING_ACES;
scene.imageProcessingConfiguration.exposure = 1.12;
scene.imageProcessingConfiguration.contrast = 1.06;
const camera = new BABYLON.FreeCamera('cam', new BABYLON.Vector3(0, 18, -30), scene);
camera.fov = 1.02; camera.maxZ = 900; camera.minZ = 0.1;
// Late-afternoon sun (warm key) + sky/ground bounce fill.
const hemi = new BABYLON.HemisphericLight('hemi', new BABYLON.Vector3(0.25, 1, 0.15), scene);
hemi.intensity = 0.58; hemi.diffuse = new BABYLON.Color3(0.88, 0.93, 1);
hemi.groundColor = new BABYLON.Color3(0.42, 0.44, 0.36);
const sun = new BABYLON.DirectionalLight('sun', new BABYLON.Vector3(-0.55, -1, -0.4), scene);
sun.intensity = 2.95; sun.diffuse = new BABYLON.Color3(1, 0.93, 0.82);
sun.position = new BABYLON.Vector3(45, 68, 32);
sun.shadowMinZ = 8; sun.shadowMaxZ = 190;
sun.autoUpdateExtends = false;
sun.orthoLeft = -58; sun.orthoRight = 58; sun.orthoTop = 58; sun.orthoBottom = -58;
const shadows = new BABYLON.ShadowGenerator(QUALITY === 'ultra' ? 4096 : QUALITY === 'high' ? 2048 : 1024, sun);
shadows.useBlurExponentialShadowMap = true; shadows.blurKernel = 32;
shadows.bias = 0.0004; shadows.normalBias = 0.02; shadows.darkness = 0.38; shadows.usePercentageCloserFiltering = true; shadows.filteringQuality = BABYLON.ShadowGenerator.QUALITY_HIGH;
// Cinematic post: ACES filmic tone mapping, bloom on lights, vignette, FXAA.
try {
  if (QUALITY === 'balanced') throw new Error('balanced: no post pipeline');
  const pipeline = new BABYLON.DefaultRenderingPipeline('pipeline', true, scene, [camera]);
  pipeline.fxaaEnabled = true;
  pipeline.bloomEnabled = QUALITY !== 'balanced';
  pipeline.bloomThreshold = 0.82; pipeline.bloomWeight = 0.32;
  pipeline.bloomKernel = 64; pipeline.bloomScale = 0.5;
  const ip = pipeline.imageProcessing;
  ip.toneMappingEnabled = true;
  ip.toneMappingType = BABYLON.ImageProcessingConfiguration.TONEMAPPING_ACES;
  ip.exposure = 1.12; ip.contrast = 1.07;
  ip.vignetteEnabled = true; ip.vignetteWeight = 0.55; ip.vignetteStretch = 0.6;
  ip.vignetteColor = new BABYLON.Color4(0.02, 0.04, 0.09, 0);
  if (QUALITY === 'ultra') { pipeline.sharpenEnabled = true; pipeline.sharpen.edgeAmount = 0.22;
    pipeline.chromaticAberrationEnabled = true; pipeline.chromaticAberration.aberrationAmount = 6;
    pipeline.grainEnabled = true; pipeline.grain.intensity = 4; pipeline.grain.animated = true; }
  window.__patrolPipeline = pipeline;
  // SSAO grounds cars/buildings like a showcase renderer (snowoperator-style depth).
  try { const ssao = new BABYLON.SSAO2RenderingPipeline('ssao', scene,
      { ssaoRatio: QUALITY === 'ultra' ? 0.75 : 0.5, blurRatio: 0.5 }, [camera]);
    ssao.radius = 1.6; ssao.totalStrength = 0.65; ssao.samples = QUALITY === 'ultra' ? 16 : 8;
    ssao.expensiveBlur = QUALITY === 'ultra'; window.__patrolSSAO = ssao; } catch (e) {}
} catch (e) { /* post-processing is enhancement only */ }

// ---------- Procedural PBR textures (canvas-generated, tileable) ----------
const texRng = L.seeded(987654);
function canvasTex(name, w, h, draw, ru, rv) {
  const t = new BABYLON.DynamicTexture(name, { width: w, height: h }, scene, true);
  const ctx = t.getContext(); draw(ctx, w, h); t.update();
  t.gammaSpace = true;
  t.wrapU = t.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
  t.uScale = ru || 1; t.vScale = rv || 1;
  t.anisotropicFilteringLevel = 16;
  return t;
}
function cloneTex(t) { // DynamicTexture.clone() does NOT copy the canvas; copy it manually
  const size = t.getSize();
  const n = new BABYLON.DynamicTexture(t.name + 'Copy', { width: size.width, height: size.height }, scene, true);
  n.getContext().drawImage(t.getContext().canvas, 0, 0);
  n.update(); n.gammaSpace = true;
  n.wrapU = n.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
  n.anisotropicFilteringLevel = 8;
  return n;
}
function speckle(ctx, w, h, n, colors, sMin, sMax, alpha) {
  for (let i = 0; i < n; i++) {
    ctx.globalAlpha = alpha * (0.4 + texRng() * 0.6);
    ctx.fillStyle = colors[Math.floor(texRng() * colors.length)];
    const s = sMin + texRng() * (sMax - sMin);
    ctx.fillRect(texRng() * w, texRng() * h, s, s * (0.5 + texRng()));
  }
  ctx.globalAlpha = 1;
}
const asphaltTex = canvasTex('asphalt', 512, 512, (c, w, h) => {
  c.fillStyle = '#5d646e'; c.fillRect(0, 0, w, h);
  speckle(c, w, h, 26000, ['#3a3f47', '#5a616b', '#666e79', '#2f333a', '#767f8a'], 1, 3.2, 0.8);
  for (let i = 0; i < 16; i++) { // cracks + patches + oil stains
    c.strokeStyle = 'rgba(18,20,24,0.55)'; c.lineWidth = 1 + texRng() * 1.6;
    c.beginPath(); let x = texRng() * w, y = texRng() * h; c.moveTo(x, y);
    for (let j = 0; j < 6; j++) { x += (texRng() - 0.5) * 90; y += (texRng() - 0.5) * 90; c.lineTo(x, y); }
    c.stroke();
    const ox = texRng() * w, oy = texRng() * h, orad = 26 + texRng() * 54;
    const g = c.createRadialGradient(ox, oy, 2, ox, oy, orad);
    g.addColorStop(0, 'rgba(12,13,16,0.32)'); g.addColorStop(1, 'rgba(12,13,16,0)');
    c.fillStyle = g; c.beginPath(); c.arc(ox, oy, orad, 0, 7); c.fill();
  }
});
const concreteTex = canvasTex('concrete', 512, 512, (c, w, h) => {
  c.fillStyle = '#9aa0a3'; c.fillRect(0, 0, w, h);
  speckle(c, w, h, 7000, ['#878e92', '#aab0b2', '#7c8387', '#b6bcbe'], 1, 3, 0.7);
  c.strokeStyle = 'rgba(70,76,80,0.8)'; c.lineWidth = 3;
  c.strokeRect(0, 0, w, h); c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h);
  c.moveTo(0, h / 2); c.lineTo(w, h / 2); c.stroke();
  speckle(c, w, h, 240, ['#6d7377', '#5c6266'], 2, 9, 0.35);
});
const grassTex = canvasTex('grass', 512, 512, (c, w, h) => {
  c.fillStyle = '#4a7a38'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 34000; i++) {
    c.strokeStyle = ['#3c662c', '#5a8f42', '#6aa34e', '#2f5524', '#7fae56'][Math.floor(texRng() * 5)];
    c.globalAlpha = 0.5 + texRng() * 0.5; c.lineWidth = 1.4;
    const x = texRng() * w, y = texRng() * h;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + (texRng() - 0.5) * 5, y - 3 - texRng() * 6); c.stroke();
  }
  c.globalAlpha = 1; speckle(c, w, h, 160, ['#5d4a2e', '#6b5836'], 2, 8, 0.3);
});
const gravelTex = canvasTex('gravel', 256, 256, (c, w, h) => {
  c.fillStyle = '#55504a'; c.fillRect(0, 0, w, h);
  speckle(c, w, h, 5200, ['#443f39', '#655e55', '#776f63', '#38332e'], 1, 3.4, 0.9);
});
const leafTex = canvasTex('leaf', 512, 512, (c, w, h) => {
  c.fillStyle = '#2e5c26'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    c.fillStyle = ['#244a1e', '#3a7030', '#4c8a3c', '#1d3d18', '#5da04a'][Math.floor(texRng() * 5)];
    c.globalAlpha = 0.55 + texRng() * 0.45;
    c.beginPath(); c.ellipse(texRng() * w, texRng() * h, 3 + texRng() * 6, 2 + texRng() * 3.5, texRng() * 3, 0, 7); c.fill();
  }
  c.globalAlpha = 1;
});
const barkTex = canvasTex('bark', 512, 512, (c, w, h) => {
  c.fillStyle = '#5d4630'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 420; i++) {
    c.strokeStyle = ['#46331f', '#755a3c', '#86684a', '#382818'][Math.floor(texRng() * 4)];
    c.globalAlpha = 0.5 + texRng() * 0.5; c.lineWidth = 1 + texRng() * 3;
    const x = texRng() * w; c.beginPath(); c.moveTo(x, texRng() * h);
    c.lineTo(x + (texRng() - 0.5) * 14, texRng() * h); c.stroke();
  }
  c.globalAlpha = 1;
});
const paintFlakeTex = canvasTex('flake', 256, 256, (c, w, h) => {
  c.fillStyle = '#f2f2f2'; c.fillRect(0, 0, w, h);
  speckle(c, w, h, 2600, ['#ffffff', '#d9d9d9', '#c4c4c4'], 0.6, 1.6, 0.55);
});
// Building facades: brick / concrete office / glass curtain / stucco. Windows have
// frames, mullions, varied sky reflection and a few warm-lit interiors.
function facadeTex(name, wall, style) {
  return canvasTex(name, 512, 512, (c, w, h) => {
    c.fillStyle = wall; c.fillRect(0, 0, w, h);
    if (style === 'brick') {
      const bh = 16, bw = 52;
      for (let y = 0, r = 0; y < h; y += bh, r++)
        for (let x = -bw; x < w; x += bw) {
          c.fillStyle = ['#8a4f3a', '#7c4634', '#96593f', '#71402f'][Math.floor(texRng() * 4)];
          c.fillRect(x + (r % 2) * bw / 2 + 1, y + 1, bw - 2, bh - 2);
        }
      speckle(c, w, h, 1600, ['#5f3527', '#a06a4d'], 1, 3, 0.4);
    } else if (style === 'glass') {
      const g = c.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#7fa8c8'); g.addColorStop(0.45, '#3d6488');
      g.addColorStop(0.72, '#8fb6d4'); g.addColorStop(1, '#2e4f6e');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    } else {
      speckle(c, w, h, 5200, ['rgba(0,0,0,0.14)', 'rgba(255,255,255,0.16)'], 1, 3, 0.6);
      c.strokeStyle = 'rgba(0,0,0,0.22)'; c.lineWidth = 2;
      for (let y = 0; y <= h; y += 128) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    }
    const cols = style === 'glass' ? 6 : 4, rows = 4, cw = w / cols, ch = h / rows;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const x = i * cw + cw * 0.16, y = j * ch + ch * 0.15, ww = cw * 0.68, hh = ch * 0.66;
      c.fillStyle = 'rgba(20,24,28,0.92)'; c.fillRect(x - 4, y - 4, ww + 8, hh + 8);
      const lit = texRng() < 0.025;
      const g = c.createLinearGradient(x, y, x + ww, y + hh);
      if (lit) { g.addColorStop(0, '#ffd98a'); g.addColorStop(1, '#c98f3e'); }
      else {
        const t = texRng();
        g.addColorStop(0, t < 0.5 ? '#a8c8e2' : '#6d93b4');
        g.addColorStop(0.5, '#33526e'); g.addColorStop(1, '#16283a');
      }
      c.fillStyle = g; c.fillRect(x, y, ww, hh);
      c.fillStyle = 'rgba(255,255,255,0.20)';
      c.beginPath(); c.moveTo(x, y + hh); c.lineTo(x + ww * 0.55, y);
      c.lineTo(x + ww * 0.8, y); c.lineTo(x + ww * 0.25, y + hh); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(15,18,22,0.9)'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(x + ww / 2, y); c.lineTo(x + ww / 2, y + hh);
      c.moveTo(x, y + hh / 2); c.lineTo(x + ww, y + hh / 2); c.stroke();
      if (style !== 'glass') { c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillRect(x - 6, y + hh + 4, ww + 12, 6); }
    }
  });
}
const facades = [
  facadeTex('facBrick', '#7c4634', 'brick'),
  facadeTex('facGlass', '#3d6488', 'glass'),
  facadeTex('facConcrete', '#b3a894', 'concrete'),
  facadeTex('facStucco', '#cbb59a', 'stucco'),
  facadeTex('facSlate', '#7e8a94', 'concrete'),
  facadeTex('facSand', '#c2a878', 'stucco'),
];
// Procedural sky dome with sun glow + clouds; also the environment reflection source.
const skyTex = canvasTex('sky', 1024, 512, (c, w, h) => {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#2e63b8'); g.addColorStop(0.42, '#6fa8dc');
  g.addColorStop(0.62, '#c4dff2'); g.addColorStop(0.72, '#f2e2c4');
  g.addColorStop(0.78, '#8a9a7a'); g.addColorStop(1, '#4c5c42');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  const sg = c.createRadialGradient(w * 0.72, h * 0.34, 4, w * 0.72, h * 0.34, 190);
  sg.addColorStop(0, 'rgba(255,252,235,1)'); sg.addColorStop(0.08, 'rgba(255,240,200,0.9)');
  sg.addColorStop(1, 'rgba(255,240,200,0)');
  c.fillStyle = sg; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) { // soft clouds
    const x = texRng() * w, y = h * (0.1 + texRng() * 0.42), r = 22 + texRng() * 74;
    const cg = c.createRadialGradient(x, y, 2, x, y, r);
    cg.addColorStop(0, 'rgba(255,255,255,' + (0.34 + texRng() * 0.3) + ')');
    cg.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = cg;
    c.beginPath(); c.ellipse(x, y, r * 1.9, r * 0.52, 0, 0, 7); c.fill();
  }
});
const sky = BABYLON.MeshBuilder.CreateSphere('sky', { diameter: 760, segments: 24 }, scene);
sky.infiniteDistance = true; sky.isPickable = false;
const skyMat = new BABYLON.StandardMaterial('skyMat', scene);
skyMat.diffuseTexture = skyTex; skyMat.emissiveTexture = skyTex;
skyMat.disableLighting = true; skyMat.backFaceCulling = false; skyMat.fogEnabled = false;
sky.material = skyMat;

// ---------- PBR material helpers ----------
const _pbrCache = new Map(), _texIds = new WeakMap(); let _texSeq = 0;
function pbr(name, r, g, b, o) {
  o = o || {};
  let cacheKey = null;
  if (!o.noCache) {
    let tid = 0;
    if (o.tex) { tid = _texIds.get(o.tex) || ++_texSeq; _texIds.set(o.tex, tid); }
    cacheKey = [name, r, g, b, o.metal, o.rough, o.env, o.alpha, o.clearcoat, o.double,
      o.emissive && o.emissive.join(','), o.emissiveI, tid, o.bump, o.bumpLevel].join('|');
    if (_pbrCache.has(cacheKey)) return _pbrCache.get(cacheKey);
  }
  const m = new BABYLON.PBRMaterial(name, scene);
  m.albedoColor = new BABYLON.Color3(r * r, g * g, b * b); // authored sRGB -> linear
  m.metallic = o.metal !== undefined ? o.metal : 0.0;
  m.roughness = o.rough !== undefined ? o.rough : 0.72;
  m.environmentIntensity = o.env !== undefined ? o.env : 0.62;
  m.specularIntensity = o.spec !== undefined ? o.spec : (m.roughness > 0.6 ? 0.3 : 0.75);
  if (o.tex) { m.albedoTexture = o.tex; if (o.bump !== false) { m.bumpTexture = o.tex; m.bumpLevel = o.bumpLevel || 0.35; } }
  if (o.emissive) { m.emissiveColor = new BABYLON.Color3(o.emissive[0], o.emissive[1], o.emissive[2]);
    m.emissiveIntensity = o.emissiveI || 1; }
  if (o.clearcoat) { m.clearCoat.isEnabled = true; m.clearCoat.intensity = 1;
    m.clearCoat.roughness = 0.04; }
  if (o.alpha !== undefined) { m.alpha = o.alpha; m.transparencyMode = BABYLON.Material.MATERIAL_ALPHATEST; m.alphaCutOff = 0.45; }
  if (o.double) m.backFaceCulling = false;
  if (cacheKey) _pbrCache.set(cacheKey, m);
  return m;
}
// Back-compat flat-color helper, now PBR. Named surfaces get real textures.
function mat(name, r, g, b, emissive) {
  const known = {
    road: () => pbr(name, 1, 1, 1, { tex: asphaltTex, rough: 0.94 }),
    walk: () => pbr(name, 1, 1, 1, { tex: concreteTex, rough: 0.9 }),
    grass: () => pbr(name, 1, 1, 1, { tex: grassTex, rough: 1 }),
    leaf: () => pbr(name, 1, 1, 1, { tex: leafTex, rough: 0.95 }),
    trunk: () => pbr(name, 1, 1, 1, { tex: barkTex, rough: 0.95 }),
    roof: () => pbr(name, 1, 1, 1, { tex: gravelTex, rough: 0.97 }),
    windows: () => pbr(name, 0.1, 0.2, 0.34, { rough: 0.06, metal: 0.35, env: 1.4 }),
    glass: () => pbr(name, 0.07, 0.13, 0.2, { rough: 0.04, metal: 0.1, alpha: 0.58, env: 1.6 }),
    tire: () => pbr(name, 0.03, 0.03, 0.035, { rough: 0.96 }),
    hub: () => pbr(name, 0.72, 0.75, 0.8, { rough: 0.28, metal: 0.95, env: 1.3 }),
    dark: () => pbr(name, 0.05, 0.055, 0.065, { rough: 0.62, metal: 0.25 }),
  };
  if (known[name]) return known[name]();
  return pbr(name, r, g, b, { rough: 0.66, emissive: emissive, emissiveI: emissive ? 1.1 : 1 });
}
const _paintCache = new Map();
function paintMat(name, c) { // metallic-flake clearcoat automotive paint (cached per color)
  const key = c.join(',');
  if (_paintCache.has(key)) return _paintCache.get(key);
  const m = pbr(name, c[0], c[1], c[2], { rough: 0.3, metal: 0.0, clearcoat: true, env: 1.25, spec: 0.85, noCache: true });
  // metallic flake is in the clearcoat specular; no bump map (it washed paint white)
  _paintCache.set(key, m);
  return m;
}
function box(name, w, h, d, x, y, z, material, parent) {
  const m = BABYLON.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
  m.position.set(x, y, z); if (material) m.material = material;
  if (parent) m.parent = parent;
  m.receiveShadows = true;
  return m;
}
function cyl(name, h, dia, x, y, z, material, parent, seg) {
  const m = BABYLON.MeshBuilder.CreateCylinder(name,
    { height: h, diameter: dia, tessellation: seg || 14 }, scene);
  m.position.set(x, y, z); if (material) m.material = material;
  if (parent) m.parent = parent;
  m.receiveShadows = true;
  return m;
}
const rng = L.seeded(20261230);

// ---------- City: PBR ground, roads with painted markings, detailed buildings ----------
const buildings = [], trafficLights = [], flags = [], clouds = [], spawnKiosks = [];
const ground = BABYLON.MeshBuilder.CreateGround('ground', { width: W.w * S + 170, height: W.h * S + 170 }, scene);
const grassT = grassTex; grassT.uScale = 56; grassT.vScale = 56;
ground.material = pbr('grass', 1, 1, 1, { tex: grassT, rough: 1, bumpLevel: 0.18 });
ground.receiveShadows = true;
// Environment reflections captured from the procedural sky + ground.
try {
  if (QUALITY === 'balanced') throw new Error('balanced: no env probe');
  const probe = new BABYLON.ReflectionProbe('envProbe', 256, scene);
  probe.position.set(0, 14, 0);
  probe.renderList.push(sky, ground);
  probe.refreshRate = BABYLON.RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
  scene.environmentTexture = probe.cubeTexture;
} catch (e) { /* PBR still lit by sun/hemi without probe */ }
// Drifting cloud billboards for parallax depth.
const cloudTex = canvasTex('cloud', 256, 128, (c, w, h) => {
  c.clearRect(0, 0, w, h);
  for (let i = 0; i < 16; i++) {
    const x = 30 + texRng() * (w - 60), y = h * 0.38 + (texRng() - 0.5) * 34, r = 16 + texRng() * 34;
    const g = c.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.beginPath(); c.ellipse(x, y, r * 1.7, r * 0.55, 0, 0, 7); c.fill();
  }
});
for (let i = 0; i < 14; i++) {
  const cl = BABYLON.MeshBuilder.CreatePlane('cloud', { width: 46 + rng() * 54, height: 13 + rng() * 12 }, scene);
  cl.position.set((rng() - 0.5) * 420, 72 + rng() * 42, (rng() - 0.5) * 360);
  cl.billboardMode = BABYLON.Mesh.BILLBOARDMODE_ALL; cl.isPickable = false;
  const cm = new BABYLON.StandardMaterial('cloudMat', scene);
  cm.diffuseTexture = cloudTex; cm.emissiveTexture = cloudTex; cm.opacityTexture = cloudTex;
  cm.disableLighting = true; cm.backFaceCulling = false; cm.fogEnabled = false; cm.alpha = 0.85;
  cl.material = cm; clouds.push(cl);
}
// Road surface texture: worn asphalt + edge lines + double-yellow + dashed lane lines.
const roadTex = canvasTex('roadSurface', 512, 512, (c, w, h) => {
  // Draw asphalt directly: drawImage of a DynamicTexture canvas renders black.
  c.fillStyle = '#494f57'; c.fillRect(0, 0, w, h);
  speckle(c, w, h, 24000, ['#454b54', '#646c76', '#707882', '#383e46', '#7e8791'], 1, 3.2, 0.8);
  for (let i = 0; i < 12; i++) {
    c.strokeStyle = 'rgba(24,27,32,0.5)'; c.lineWidth = 1 + texRng() * 1.6;
    c.beginPath(); let x = texRng() * w, y = texRng() * h; c.moveTo(x, y);
    for (let j = 0; j < 6; j++) { x += (texRng() - 0.5) * 120; y += (texRng() - 0.5) * 120; c.lineTo(x, y); }
    c.stroke();
  }
  const worn = (x, ww, color) => {
    c.fillStyle = color; c.fillRect(x, 0, ww, h);
    speckle(c, w, h, 60, ['#33373d'], 1, 4, 0.5);
  };
  worn(w * 0.045, 7, 'rgba(235,238,240,0.85)'); worn(w * 0.94, 7, 'rgba(235,238,240,0.85)');
  worn(w * 0.487, 6, 'rgba(232,186,52,0.92)'); worn(w * 0.513, 6, 'rgba(232,186,52,0.92)');
  c.fillStyle = 'rgba(235,238,240,0.8)';
  [0.27, 0.715].forEach(fx => { c.fillRect(w * fx, h * 0.06, 6, h * 0.34); c.fillRect(w * fx, h * 0.56, 6, h * 0.34); });
  // tire-polished dark tracks in each lane
  [0.16, 0.38, 0.62, 0.84].forEach(fx => {
    const g = c.createLinearGradient(w * (fx - 0.05), 0, w * (fx + 0.05), 0);
    g.addColorStop(0, 'rgba(10,11,13,0)'); g.addColorStop(0.5, 'rgba(10,11,13,0.28)');
    g.addColorStop(1, 'rgba(10,11,13,0)'); c.fillStyle = g; c.fillRect(w * (fx - 0.05), 0, w * 0.1, h);
  });
});
const _roadMatCache = {};
function roadMaterial(horizontal, len) {
  const key = (horizontal ? 'h' : 'v') + Math.round(len / 30);
  if (_roadMatCache[key]) return _roadMatCache[key];
  const t = horizontal ? cloneTex(roadTex) : roadTex;
  t.uScale = 1; t.vScale = Math.max(1, Math.round(len / 30));
  if (horizontal) t.wAng = Math.PI / 2;
  return _roadMatCache[key] = pbr('road', 1, 1, 1, { tex: t, rough: 0.95, env: 0.55, bump: false, noCache: true });
}
const _walkMatCache = {};
function walkMaterial(len) {
  const key = Math.round(len / 7);
  if (_walkMatCache[key]) return _walkMatCache[key];
  const t = concreteTex; t.uScale = 2; t.vScale = Math.max(1, key);
  return _walkMatCache[key] = pbr('walk', 1, 1, 1, { tex: t, rough: 0.92, bumpLevel: 0.18, noCache: true });
}
for (let x = 0; x <= W.w; x += W.roadEvery) {
  const p = to3(x, W.h / 2);
  box('walkV', W.roadW * S + 2.4, 0.14, W.h * S, p.x, 0.07, 0, walkMaterial(W.h * S));
  box('roadV', W.roadW * S, 0.16, W.h * S, p.x, 0.08, 0, roadMaterial(false, W.h * S));
}
for (let y = 0; y <= W.h; y += W.roadEvery) {
  const p = to3(W.w / 2, y);
  box('walkH', W.w * S, 0.14, W.roadW * S + 2.4, 0, 0.075, p.z, walkMaterial(W.w * S));
  box('roadH', W.w * S, 0.16, W.roadW * S, 0, 0.085, p.z, roadMaterial(true, W.w * S));
}
// Painted lane markings as crisp geometry: double-yellow center + white edge lines.
const yellowPaint = pbr('yellowPaint', 0.92, 0.72, 0.16, { rough: 0.85, spec: 0.2 });
const whitePaintLine = pbr('whitePaintLine', 0.92, 0.94, 0.95, { rough: 0.85, spec: 0.2 });
for (let x = 0; x <= W.w; x += W.roadEvery) {
  const p = to3(x, W.h / 2);
  [-0.22, 0.22].forEach(dx => box('centerLine', 0.16, 0.03, W.h * S, p.x + dx, 0.18, 0, yellowPaint));
  [-4.25, 4.25].forEach(dx => box('edgeLine', 0.18, 0.03, W.h * S, p.x + dx, 0.18, 0, whitePaintLine));
}
for (let y = 0; y <= W.h; y += W.roadEvery) {
  const p = to3(W.w / 2, y);
  [-0.22, 0.22].forEach(dz => box('centerLine', W.w * S, 0.03, 0.16, 0, 0.185, p.z + dz, yellowPaint));
  [-4.25, 4.25].forEach(dz => box('edgeLine', W.w * S, 0.03, 0.18, 0, 0.185, p.z + dz, whitePaintLine));
}
// Crosswalks at every intersection (one textured plane each).
const crossTex = canvasTex('crosswalk', 256, 256, (c, w, h) => {
  c.clearRect(0, 0, w, h); c.fillStyle = 'rgba(238,240,242,0.88)';
  for (let i = 0; i < 6; i++) {
    const o = 18 + i * 38;
    c.fillRect(o, 6, 22, 34); c.fillRect(o, h - 40, 22, 34);
    c.fillRect(6, o, 34, 22); c.fillRect(w - 40, o, 34, 22);
  }
  speckle(c, w, h, 500, ['#33373d'], 1, 4, 0.45);
});
const crossMat = pbr('crosswalk', 1, 1, 1, { rough: 0.9, bump: false });
crossMat.albedoTexture = crossTex; crossMat.useAlphaFromAlbedoTexture = true;
crossMat.transparencyMode = BABYLON.Material.MATERIAL_ALPHATEST; crossMat.alphaCutOff = 0.45;
for (let x = 0; x <= W.w; x += W.roadEvery) for (let y = 0; y <= W.h; y += W.roadEvery) {
  const p = to3(x, y);
  const cw = BABYLON.MeshBuilder.CreatePlane('crosswalk', { width: W.roadW * S + 1.6, height: W.roadW * S + 1.6 }, scene);
  cw.rotation.x = Math.PI / 2; cw.position.set(p.x, 0.19, p.z);
  cw.material = crossMat; cw.receiveShadows = true;
}
// Bay water + beach on the east edge (Palm City is coastal Florida).
const waterTex = canvasTex('water', 256, 256, (c, w, h) => {
  const g = c.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#1d5f7a'); g.addColorStop(0.5, '#2a7d9c'); g.addColorStop(1, '#174e68');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 700; i++) {
    c.strokeStyle = 'rgba(210,240,250,' + (0.12 + texRng() * 0.3) + ')';
    c.lineWidth = 1 + texRng() * 1.6;
    const x = texRng() * w, y = texRng() * h;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + 8 + texRng() * 26, y + (texRng() - 0.5) * 4); c.stroke();
  }
});
waterTex.uScale = 10; waterTex.vScale = 26;
const water = BABYLON.MeshBuilder.CreateGround('water', { width: 90, height: W.h * S + 170 }, scene);
water.position.set(W.w * S / 2 + 52, 0.05, 0);
water.material = pbr('water', 1, 1, 1, { tex: waterTex, rough: 0.07, metal: 0.12, env: 1.7, alpha: 0.96, bumpLevel: 0.7 });
const sandTex = canvasTex('sand', 256, 256, (c, w, h) => {
  c.fillStyle = '#d9c49a'; c.fillRect(0, 0, w, h);
  speckle(c, w, h, 6000, ['#c9ae7e', '#e8d6ae', '#bfa06e'], 1, 2.6, 0.8);
});
sandTex.uScale = 3; sandTex.vScale = 40;
const beach = BABYLON.MeshBuilder.CreateGround('beach', { width: 13, height: W.h * S + 170 }, scene);
beach.position.set(W.w * S / 2 + 6, 0.09, 0);
beach.material = pbr('sand', 1, 1, 1, { tex: sandTex, rough: 0.98 });

// Trees: Florida palms (curved trunk, drooping fronds) + live oaks (branching canopy).
const palmTrunkMat = pbr('palmTrunk', 0.62, 0.55, 0.45, { tex: barkTex, rough: 0.95 });
const frondMat = pbr('frond', 0.16, 0.42, 0.18, { tex: leafTex, rough: 0.9, double: true });
const oakLeafMat = pbr('oakLeaf', 1, 1, 1, { tex: leafTex, rough: 0.95 });
function palmTree(x, y, scale) {
  const p = to3(x, y), root = new BABYLON.TransformNode('palm', scene);
  root.position.set(p.x, 0, p.z); root.rotation.y = rng() * 6.28;
  const lean = (rng() - 0.5) * 0.22, H = (5.6 + rng() * 2.4) * (scale || 1);
  let px = 0, py = 0;
  for (let i = 0; i < 5; i++) {
    const seg = cyl('trunkSeg', H / 5 + 0.15, 0.42 - i * 0.045, px, py + H / 10, 0, palmTrunkMat, root, 9);
    seg.rotation.z = lean * (i / 4 + 0.4); px += Math.sin(lean) * H / 5 * (i / 3 + 0.6); py += H / 5;
    shadows.addShadowCaster(seg);
  }
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2 + rng() * 0.3;
    const fr = BABYLON.MeshBuilder.CreateCylinder('frond',
      { height: 3.3, diameterTop: 0.02, diameterBottom: 0.62, tessellation: 6 }, scene);
    fr.scaling.z = 0.2; fr.parent = root;
    fr.position.set(px + Math.cos(a) * 1.35, py + 0.55 - (i % 3) * 0.16, Math.sin(a) * 1.35);
    fr.rotation.set(Math.sin(a) * 1.18, 0, -Math.cos(a) * 1.18);
    fr.material = frondMat;
  }
  for (let i = 0; i < 2; i++) {
    const nut = BABYLON.MeshBuilder.CreateSphere('coconut', { diameter: 0.34, segments: 8 }, scene);
    nut.position.set(px + (rng() - 0.5) * 0.6, py - 0.15, (rng() - 0.5) * 0.6);
    nut.material = pbr('coconut', 0.42, 0.34, 0.16, { rough: 0.9 }); nut.parent = root;
  }
  return root;
}
function oakTree(x, y, scale) {
  const p = to3(x, y), root = new BABYLON.TransformNode('oak', scene);
  root.position.set(p.x, 0, p.z); const sc = scale || 1;
  const trunk = cyl('oakTrunk', 2.6 * sc, 0.62 * sc, 0, 1.3 * sc, 0, palmTrunkMat, root, 10);
  shadows.addShadowCaster(trunk);
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + rng();
    const br = cyl('branch', 2.2 * sc, 0.3 * sc, Math.cos(a) * 0.8 * sc, 3 * sc, Math.sin(a) * 0.8 * sc, palmTrunkMat, root, 8);
    br.rotation.set(Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7);
  }
  for (let i = 0; i < 4; i++) {
    const s = BABYLON.MeshBuilder.CreateSphere('canopy',
      { diameter: (3.4 + rng() * 1.8) * sc, segments: 12 }, scene);
    s.position.set((rng() - 0.5) * 2.6 * sc, (4.1 + rng() * 1.3) * sc, (rng() - 0.5) * 2.6 * sc);
    s.scaling.y = 0.92; s.material = oakLeafMat; s.parent = root;
    if (i === 0) shadows.addShadowCaster(s);
  }
  return root;
}
function hedge(x, y, w, d) {
  const p = to3(x, y);
  const m = BABYLON.MeshBuilder.CreateSphere('hedge', { diameter: 1, segments: 10 }, scene);
  m.scaling.set(w * S, 1.05, d * S); m.position.set(p.x, 0.5, p.z);
  m.material = oakLeafMat; shadows.addShadowCaster(m);
  return m;
}
// Streetlights + traffic signals.
const poleMat = pbr('pole', 0.32, 0.35, 0.38, { rough: 0.42, metal: 0.85, env: 1.1 });
const lampLensMat = pbr('lampLens', 1, 0.94, 0.8, { rough: 0.3, emissive: [1, 0.9, 0.66], emissiveI: 0.55 });
function streetlight(x, y, angle) {
  const p = to3(x, y), root = new BABYLON.TransformNode('streetlight', scene);
  root.position.set(p.x, 0, p.z); root.rotation.y = angle;
  cyl('pole', 7.6, 0.22, 0, 3.8, 0, poleMat, root, 10);
  const arm = cyl('arm', 2.6, 0.14, 1.15, 7.55, 0, poleMat, root, 8);
  arm.rotation.z = Math.PI / 2 - 0.14;
  box('lampHead', 1.15, 0.2, 0.44, 2.35, 7.72, 0, poleMat, root);
  box('lampLens', 0.95, 0.09, 0.34, 2.35, 7.6, 0, lampLensMat, root);
  shadows.addShadowCaster(root.getChildren()[0]);
}
for (let x = 0; x <= W.w; x += W.roadEvery)
  for (let y = 150; y < W.h; y += 600)
    streetlight(x + ((y / 600) % 2 ? 58 : -58), y, (y / 600) % 2 ? Math.PI : 0);
function trafficSignal(x, y) {
  const p = to3(x, y), root = new BABYLON.TransformNode('signal', scene);
  root.position.set(p.x, 0, p.z);
  cyl('sigPole', 6.4, 0.26, 0, 3.2, 0, poleMat, root, 10);
  const arm = cyl('sigArm', 6.4, 0.18, 3.1, 6.3, 0, poleMat, root, 8);
  arm.rotation.z = Math.PI / 2;
  const housing = box('sigBox', 0.52, 1.5, 0.42, 5.6, 5.35, 0,
    pbr('sigHousing', 0.09, 0.1, 0.11, { rough: 0.55, metal: 0.4 }), root);
  shadows.addShadowCaster(housing);
  const lamps = [[0.9, 0.08, 0.06], [0.95, 0.65, 0.08], [0.1, 0.8, 0.25]].map((c, i) => {
    const m = pbr('sigLamp', c[0], c[1], c[2], { rough: 0.25, emissive: c, emissiveI: 0.12 });
    const lamp = cyl('sigLampMesh', 0.1, 0.34, 5.6, 5.82 - i * 0.47, -0.24, m, root, 16);
    lamp.rotation.x = Math.PI / 2;
    return m;
  });
  trafficLights.push(lamps);
}
for (let x = 300; x < W.w; x += 600) for (let y = 300; y < W.h; y += 600)
  trafficSignal(x + 58, y + 58);
// Small street furniture: hydrants, benches, trash cans, stop signs.
const hydrantMat = pbr('hydrant', 0.78, 0.12, 0.1, { rough: 0.42, metal: 0.3, clearcoat: true });
for (let i = 0; i < 16; i++) {
  const x = Math.floor(rng() * 9) * 300 + (rng() < 0.5 ? -58 : 58), y = 90 + rng() * (W.h - 180);
  const p = to3(x, y);
  if (i % 3 === 0) {
    cyl('hydrant', 0.72, 0.34, p.x, 0.36, p.z, hydrantMat, null, 12);
    const cap = BABYLON.MeshBuilder.CreateSphere('hydCap', { diameter: 0.36, segments: 10 }, scene);
    cap.position.set(p.x, 0.78, p.z); cap.material = hydrantMat;
  } else if (i % 3 === 1) {
    cyl('trash', 0.95, 0.62, p.x, 0.48, p.z, pbr('trash', 0.16, 0.3, 0.2, { rough: 0.5, metal: 0.6 }), null, 14);
  } else {
    const benchMat = pbr('bench', 0.42, 0.3, 0.18, { tex: barkTex, rough: 0.85 });
    box('benchSeat', 2.1, 0.12, 0.55, p.x, 0.55, p.z, benchMat);
    box('benchBack', 2.1, 0.55, 0.1, p.x, 0.95, p.z - 0.28, benchMat);
    box('benchLeg', 0.12, 0.55, 0.5, p.x - 0.85, 0.28, p.z, poleMat);
    box('benchLeg', 0.12, 0.55, 0.5, p.x + 0.85, 0.28, p.z, poleMat);
  }
}
const stopTex = canvasTex('stop', 128, 128, (c, w, h) => {
  c.clearRect(0, 0, w, h); c.fillStyle = '#b91c1c';
  c.beginPath();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8;
    const x = 64 + Math.cos(a) * 60, y = 64 + Math.sin(a) * 60;
    i ? c.lineTo(x, y) : c.moveTo(x, y); }
  c.closePath(); c.fill();
  c.strokeStyle = '#fff'; c.lineWidth = 5; c.stroke();
  c.fillStyle = '#fff'; c.font = 'bold 40px Arial'; c.textAlign = 'center';
  c.fillText('STOP', 64, 78);
});
for (let x = 300; x < W.w; x += 600) for (let y = 300; y < W.h; y += 600) {
  const p = to3(x - 58, y - 58);
  cyl('stopPole', 3.1, 0.11, p.x, 1.55, p.z, poleMat, null, 8);
  const sign = BABYLON.MeshBuilder.CreatePlane('stopSign', { width: 0.95, height: 0.95 }, scene);
  sign.position.set(p.x, 3.15, p.z); sign.rotation.y = Math.PI;
  const sm = pbr('stopMat', 1, 1, 1, { rough: 0.4, bump: false, double: true });
  sm.albedoTexture = stopTex; sm.useAlphaFromAlbedoTexture = true;
  sm.transparencyMode = BABYLON.Material.MATERIAL_ALPHATEST; sm.alphaCutOff = 0.45; sign.material = sm;
}
// Buildings with facade PBR, parapets, rooftop plant, storefronts. Taller downtown.
const shopNames = ['PALM MARKET', 'CAFÉ SOL', 'AUTO PARTS', 'BEACH SUPPLY', 'DINER', 'PHARMACY',
  'SURF SHOP', 'BAKERY', 'HARDWARE', 'BOOKS', 'PIZZA', 'FLORIST'];
const signCache = {};
function shopSign(name) {
  if (signCache[name]) return signCache[name];
  const t = new BABYLON.DynamicTexture('shop', { width: 1024, height: 128 }, scene);
  const cols = ['#123a8f', '#14532d', '#7c2d12', '#581c87', '#0f4c5c', '#831843'];
  t.drawText(name, null, 88, 'bold 72px Arial', '#ffffff',
    cols[Math.floor(rng() * cols.length)], true);
  return signCache[name] = t;
}
const facadeMatCache = {};
const _roofTexShared = gravelTex; _roofTexShared.uScale = 4; _roofTexShared.vScale = 4;
const roofMatShared = pbr('roof', 1, 1, 1, { tex: _roofTexShared, rough: 0.97, noCache: true });
const POLICE_BLOCK = { bx: 3, by: 2 }, SHERIFF_BLOCK = { bx: 0, by: 5 };
for (let bx = 0; bx < W.w / W.roadEvery; bx++) for (let by = 0; by < W.h / W.roadEvery; by++) {
  const cx = bx * W.roadEvery + W.roadEvery / 2, cy = by * W.roadEvery + W.roadEvery / 2;
  if (bx === POLICE_BLOCK.bx && by === POLICE_BLOCK.by) continue;
  if (bx === SHERIFF_BLOCK.bx && by === SHERIFF_BLOCK.by) continue;
  const downtown = 1 - Math.min(1, Math.hypot(bx - 3.5, by - 2.5) / 4.2);
  const n = 2 + Math.floor(rng() * 2);
  for (let i = 0; i < n; i++) {
    const bw = 72 + rng() * 68, bd = 72 + rng() * 68;
    const bh = 80 + rng() * 150 + downtown * downtown * 430 * rng();
    const x = cx + (rng() - 0.5) * 104, y = cy + (rng() - 0.5) * 104;
    const p = to3(x, y);
    const fi = Math.floor(rng() * facades.length);
    const fkey = fi; // one shared material per facade style (texture copies are costly)
    if (!facadeMatCache[fkey]) {
      const ft = facades[fi]; ft.uScale = 3; ft.vScale = 3;
      facadeMatCache[fkey] = pbr('building', 1, 1, 1,
        { tex: ft, rough: 0.74, metal: 0.04, env: 0.8, bumpLevel: 0.12, noCache: true });
    }
    const bmat = facadeMatCache[fkey];
    const b = box('building', bw * S, bh * S, bd * S, p.x, bh * S / 2, p.z, bmat);
    shadows.addShadowCaster(b);
    box('parapet', bw * S + 0.34, 0.42, bd * S + 0.34, p.x, bh * S + 0.18, p.z, roofMatShared);
    if (bh > 260) { // setback crown tier on towers
      const tier = box('crown', bw * S * 0.62, 3.4, bd * S * 0.62, p.x, bh * S + 1.9, p.z, bmat);
      shadows.addShadowCaster(tier);
      box('crownRoof', bw * S * 0.66, 0.36, bd * S * 0.66, p.x, bh * S + 3.75, p.z,
        pbr('roof2', 0.3, 0.31, 0.34, { rough: 0.9 }));
    }
    for (let a = 0; a < 2; a++) // rooftop AC units + vents
      if (rng() < 0.75) box('acUnit', 1.5 + rng(), 0.9, 1.2 + rng(),
        p.x + (rng() - 0.5) * bw * S * 0.6, bh * S + 0.85, p.z + (rng() - 0.5) * bd * S * 0.6,
        pbr('acMetal', 0.58, 0.61, 0.64, { rough: 0.45, metal: 0.8 }));
    if (bh < 190) { // storefront: glass band, awning, sign
      const glassBand = box('storefront', bw * S * 0.9, 2.5, 0.18, p.x, 1.35, p.z + bd * S / 2 + 0.06,
        pbr('shopGlass', 0.08, 0.16, 0.24, { rough: 0.05, metal: 0.2, alpha: 0.72, env: 1.5 }));
      glassBand.receiveShadows = true;
      const awn = box('awning', bw * S * 0.94, 0.12, 1.7, p.x, 2.95, p.z + bd * S / 2 + 0.8,
        pbr('awning', [0.65, 0.16, 0.14, 0.1, 0.35, 0.55][Math.floor(rng() * 3)],
          0.32, 0.3, { rough: 0.82 }));
      awn.rotation.x = 0.32; shadows.addShadowCaster(awn);
      const sign = BABYLON.MeshBuilder.CreatePlane('shopSign', { width: bw * S * 0.9, height: 1.05 }, scene);
      sign.position.set(p.x, 3.85, p.z + bd * S / 2 + 0.1);
      const sm = new BABYLON.StandardMaterial('shopSignMat', scene);
      const st = shopSign(shopNames[Math.floor(rng() * shopNames.length)]);
      sm.diffuseTexture = st; sm.emissiveTexture = st; sm.emissiveColor = new BABYLON.Color3(0.55, 0.55, 0.55);
      sign.material = sm;
    }
    buildings.push({ x: x - bw / 2, y: y - bd / 2, w: bw, h: bd });
  }
  for (let i = 0; i < 2; i++) {
    const x = cx + (rng() - 0.5) * 218, y = cy + (rng() - 0.5) * 218;
    if (rng() < 0.55) palmTree(x, y); else oakTree(x, y, 0.9 + rng() * 0.5);
  }
  if (rng() < 0.7) hedge(cx + (rng() - 0.5) * 180, cy + 118, 90 + rng() * 70, 16);
}
// Flag (waving in the render loop) + spawn-car kiosk like the reference photo.
const flagTex = canvasTex('flag', 256, 136, (c, w, h) => {
  for (let i = 0; i < 13; i++) { c.fillStyle = i % 2 ? '#f4f4f4' : '#b22234';
    c.fillRect(0, i * h / 13, w, h / 13 + 1); }
  c.fillStyle = '#3c3b6e'; c.fillRect(0, 0, w * 0.42, h * 7 / 13);
  c.fillStyle = '#fff';
  for (let r = 0; r < 5; r++) for (let s = 0; s < 6; s++) {
    c.beginPath(); c.arc(12 + s * 17, 10 + r * 14, 3.1, 0, 7); c.fill();
  }
});
function flagPole(x, y) {
  const p = to3(x, y);
  cyl('flagPole', 11, 0.14, p.x, 5.5, p.z, poleMat, null, 10);
  const flag = BABYLON.MeshBuilder.CreatePlane('flag',
    { width: 3.1, height: 1.65, subdivisionsX: 14, subdivisionsY: 6 }, scene);
  flag.position.set(p.x + 1.6, 10, p.z);
  const fm = pbr('flag', 1, 1, 1, { rough: 0.85, bump: false, double: true });
  fm.albedoTexture = flagTex; flag.material = fm; shadows.addShadowCaster(flag);
  flag.userData = { base: flag.getVerticesData(BABYLON.VertexBuffer.PositionKind).slice() };
  flags.push(flag);
}
function spawnKiosk(x, y, label) {
  const p = to3(x, y), root = new BABYLON.TransformNode('kiosk', scene);
  root.position.set(p.x, 0, p.z);
  const bodyM = pbr('kioskBody', 0.07, 0.09, 0.13, { rough: 0.32, metal: 0.55, clearcoat: true, env: 1.3 });
  const kb = box('kiosk', 0.95, 2.05, 0.42, 0, 1.05, 0, bodyM, root);
  shadows.addShadowCaster(kb);
  const scrTex = new BABYLON.DynamicTexture('kioskScreen', { width: 256, height: 384 }, scene);
  const sc = scrTex.getContext();
  sc.fillStyle = '#0a1626'; sc.fillRect(0, 0, 256, 384);
  sc.fillStyle = '#38bdf8'; sc.font = 'bold 30px Arial'; sc.textAlign = 'center';
  sc.fillText('MOTOR POOL', 128, 52);
  sc.fillStyle = '#e2f2ff'; sc.font = 'bold 24px Arial'; sc.fillText(label, 128, 92);
  for (let r = 0; r < 4; r++) for (let col = 0; col < 3; col++) {
    sc.fillStyle = ['#14532d', '#123a8f', '#334155'][(r + col) % 3];
    sc.fillRect(22 + col * 74, 122 + r * 58, 62, 44);
    sc.fillStyle = '#fff'; sc.font = '20px Arial'; sc.fillText('🚔', 53 + col * 74, 152 + r * 58);
  }
  scrTex.update();
  const scr = BABYLON.MeshBuilder.CreatePlane('kioskScreen', { width: 0.8, height: 1.2 }, scene);
  scr.position.set(0, 1.28, -0.23); scr.rotation.y = Math.PI; scr.parent = root;
  const sm = new BABYLON.StandardMaterial('kioskScrMat', scene);
  sm.diffuseTexture = scrTex; sm.emissiveTexture = scrTex;
  sm.emissiveColor = new BABYLON.Color3(0.9, 0.9, 0.9); scr.material = sm;
  const ringM = pbr('spawnRing', 0.1, 0.65, 0.95, { rough: 0.3, emissive: [0.1, 0.7, 1], emissiveI: 1.6 });
  const ring = BABYLON.MeshBuilder.CreateTorus('spawnRing', { diameter: 4.6, thickness: 0.13, tessellation: 44 }, scene);
  ring.position.y = 0.22; ring.material = ringM; ring.parent = root;
  const labelTex = new BABYLON.DynamicTexture('spawnLabel', { width: 1024, height: 220 }, scene);
  const lc = labelTex.getContext();
  lc.fillStyle = 'rgba(5,12,24,0.92)';
  lc.beginPath(); lc.roundRect(6, 6, 1012, 208, 42); lc.fill();
  lc.strokeStyle = '#38bdf8'; lc.lineWidth = 7; lc.stroke();
  lc.fillStyle = '#38bdf8'; lc.beginPath(); lc.arc(118, 110, 72, 0, 7); lc.fill();
  lc.font = '74px Arial'; lc.textAlign = 'center'; lc.fillText('🚔', 118, 136);
  lc.fillStyle = '#ffffff'; lc.font = 'italic bold 84px Arial'; lc.textAlign = 'left';
  lc.fillText('SPAWN CAR', 222, 108);
  lc.fillStyle = '#38bdf8'; lc.font = 'bold 46px Arial'; lc.fillText('MOTOR POOL', 226, 172);
  labelTex.update();
  const lp = BABYLON.MeshBuilder.CreatePlane('spawnLabel', { width: 6.4, height: 1.38 }, scene);
  lp.position.set(0, 3.6, 0); lp.parent = root; lp.billboardMode = BABYLON.Mesh.BILLBOARDMODE_Y;
  const lm = new BABYLON.StandardMaterial('spawnLabelMat', scene);
  lm.diffuseTexture = labelTex; lm.emissiveTexture = labelTex; lm.opacityTexture = labelTex;
  lm.disableLighting = true; lm.backFaceCulling = false; lp.material = lm;
  spawnKiosks.push({ x, y, ring });
  return root;
}
function parkingLot(x, y, w, d) {
  const p = to3(x, y);
  const t = canvasTex('lot', 512, 512, (c, cw, ch) => {
    c.fillStyle = '#565d66'; c.fillRect(0, 0, cw, ch); speckle(c, cw, ch, 20000, ['#454b54','#646c76','#707882','#383e46'], 1, 3, 0.8);
    c.strokeStyle = 'rgba(240,242,244,0.85)'; c.lineWidth = 5;
    for (let i = 0; i <= 8; i++) { c.beginPath(); c.moveTo(i * cw / 8, 0);
      c.lineTo(i * cw / 8, ch * 0.42); c.stroke();
      c.beginPath(); c.moveTo(i * cw / 8, ch); c.lineTo(i * cw / 8, ch * 0.58); c.stroke(); }
    c.fillStyle = 'rgba(56,189,248,0.9)'; c.font = 'bold 44px Arial'; c.textAlign = 'center';
    c.fillText('♿', cw / 16, ch * 0.3);
  });
  const lot = BABYLON.MeshBuilder.CreateGround('parkingLot', { width: w * S, height: d * S }, scene);
  lot.position.set(p.x, 0.13, p.z);
  lot.material = pbr('lot', 1, 1, 1, { tex: t, rough: 0.93, bumpLevel: 0.18 });
  lot.receiveShadows = true;
}
function stationBuilding(bx, by, opts) {
  const x = bx * W.roadEvery + 150, y = by * W.roadEvery + 150, p = to3(x, y);
  const ft = facades[opts.facade]; ft.uScale = 3; ft.vScale = 3;
  const main = box('station', 17, 6.4, 12.5, p.x, 3.2, p.z,
    pbr('stationWall', 1, 1, 1, { tex: ft, rough: 0.55, env: 1.05, bumpLevel: 0.2 }));
  shadows.addShadowCaster(main);
  const rt = gravelTex; rt.uScale = 4; rt.vScale = 4;
  box('stationRoof', 17.7, 0.45, 13.2, p.x, 6.6, p.z, pbr('stationRoof', 1, 1, 1, { tex: rt, rough: 0.95 }));
  // Glass entrance + canopy on columns (south face).
  box('entrance', 7.5, 3.6, 0.24, p.x, 1.85, p.z + 6.32,
    pbr('entryGlass', 0.07, 0.15, 0.23, { rough: 0.04, metal: 0.15, alpha: 0.66, env: 1.7 }));
  const canopy = box('canopy', 9.5, 0.28, 3.4, p.x, 4.05, p.z + 7.9,
    pbr('canopy', opts.accent[0], opts.accent[1], opts.accent[2], { rough: 0.4, metal: 0.5, clearcoat: true }));
  shadows.addShadowCaster(canopy);
  [-4.2, 4.2].forEach(dx => cyl('column', 3.95, 0.34, p.x + dx, 1.98, p.z + 9.3, poleMat, null, 12));
  const tex = new BABYLON.DynamicTexture('stationSign', { width: 1400, height: 150 }, scene);
  tex.drawText(opts.sign, null, 102, 'bold 84px Arial', '#ffffff', opts.signBg, true);
  const sign = BABYLON.MeshBuilder.CreatePlane('stationSign', { width: 15.5, height: 1.66 }, scene);
  sign.position.set(p.x, 5.55, p.z + 6.32);
  const sm = new BABYLON.StandardMaterial('stationSignMat', scene);
  sm.diffuseTexture = tex; sm.emissiveTexture = tex;
  sm.emissiveColor = new BABYLON.Color3(0.6, 0.6, 0.6); sign.material = sm;
  parkingLot(x, y + 118, 250, 84);
  flagPole(x - 112, y + 92);
  spawnKiosk(x + 62, y + 118, opts.kiosk);
  hedge(x - 60, y + 72, 110, 15); hedge(x + 78, y + 72, 70, 15);
  palmTree(x - 118, y - 78); palmTree(x + 118, y - 78); oakTree(x + 122, y + 40, 1.05);
  buildings.push({ x: x - 85, y: y - 63, w: 170, h: 126 });
  return { x, y };
}
// Police station in the city; Sheriff's office out of the city (rural corner).
const STATION = stationBuilding(POLICE_BLOCK.bx, POLICE_BLOCK.by, {
  facade: 1, sign: '★ PALM CITY POLICE ★', signBg: '#123a8f',
  accent: [0.07, 0.23, 0.56], kiosk: 'POLICE' });
const SHERIFF_STATION = stationBuilding(SHERIFF_BLOCK.bx, SHERIFF_BLOCK.by, {
  facade: 3, sign: "★ SHERIFF'S OFFICE ★", signBg: '#14532d',
  accent: [0.05, 0.42, 0.22], kiosk: 'SHERIFF' });
// Rural touches around the sheriff's office: split-rail fence + dirt shoulder.
(function rural() {
  const fenceMat = pbr('fence', 0.5, 0.4, 0.28, { tex: barkTex, rough: 0.92 });
  for (let x = 24; x < 292; x += 34) {
    const p = to3(x, 1762);
    box('fencePost', 0.22, 1.35, 0.22, p.x, 0.68, p.z, fenceMat);
    if (x < 258) { const q = to3(x + 17, 1762);
      box('fenceRail', 3.4, 0.16, 0.1, q.x, 1.08, q.z, fenceMat);
      box('fenceRail', 3.4, 0.16, 0.1, q.x, 0.62, q.z, fenceMat); }
  }
  for (let i = 0; i < 7; i++) oakTree(40 + rng() * 230, 1510 + rng() * 90, 1 + rng() * 0.6);
})();


// ---------- Detailed car factory (forward = +Z) ----------
// Body shells are extruded side profiles (real sedan/SUV/truck/van silhouettes, not
// boxes), metallic-flake clearcoat PBR paint, reflective glass with visible interior,
// door decals with star + lettering, projector headlights, spoked wheels with brake
// discs, tubular push bar and a segmented LED lightbar. opts = vehicle db entry.
function profileMesh(name, pts, width, material, parent) {
  // Manual prism: profile points are [forward, up]; caps at x=±width/2 + side walls.
  // (Babylon's ExtrudePolygon needs the external earcut lib, which is not bundled.)
  const n = pts.length, hw = width / 2;
  const cy = pts.reduce((a, p) => a + p[1], 0) / n;
  const cz = pts.reduce((a, p) => a + p[0], 0) / n;
  const pos = [], uv = [], idx = [];
  // Cap vertices: left ring, right ring, then two centroids for fan triangulation.
  [-hw, hw].forEach(x => pts.forEach(p => { pos.push(x, p[1], p[0]); uv.push(p[0] * 0.22, p[1] * 0.5); }));
  pos.push(-hw, cy, cz, hw, cy, cz); uv.push(0.5, 0.5, 0.5, 0.5);
  const cL = 2 * n, cR = 2 * n + 1;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    idx.push(cL, j, i);              // left cap (faces -X)
    idx.push(cR, n + i, n + j);      // right cap (faces +X)
    idx.push(i, j, n + j, i, n + j, n + i); // side wall quad
  }
  const normals = [];
  BABYLON.VertexData.ComputeNormals(pos, idx, normals);
  const vd = new BABYLON.VertexData();
  vd.positions = pos; vd.indices = idx; vd.normals = normals; vd.uvs = uv;
  const m = new BABYLON.Mesh(name, scene);
  vd.applyToMesh(m);
  m.material = material; m.parent = parent; m.receiveShadows = true;
  return m;
}
const grilleTex = canvasTex('grille', 256, 128, (c, w, h) => {
  c.fillStyle = '#0b0d10'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#2c3138';
  for (let x = 6; x < w; x += 18) for (let y = 6; y < h; y += 18) {
    c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill();
  }
  c.fillStyle = '#c8ccd2'; c.fillRect(0, h / 2 - 5, w, 10);
});
function doorDecalTex(v) {
  const t = new BABYLON.DynamicTexture('doorDecal', { width: 1024, height: 300 }, scene);
  const c = t.getContext(), sec = 'rgb(' + v.secondary.map(n => Math.round(n * 255)).join(',') + ')';
  const pri = 'rgb(' + v.primary.map(n => Math.round(n * 255)).join(',') + ')';
  const stripe = 'rgb(' + v.stripe.map(n => Math.round(n * 255)).join(',') + ')';
  c.clearRect(0, 0, 1024, 300);
  c.fillStyle = sec; // white door panel with slanted leading edge
  c.beginPath(); c.moveTo(70, 26); c.lineTo(880, 26); c.lineTo(968, 120);
  c.lineTo(968, 274); c.lineTo(70, 274); c.closePath(); c.fill();
  c.fillStyle = stripe; c.fillRect(70, 238, 898, 22); // department stripe
  c.strokeStyle = 'rgba(20,24,30,0.55)'; c.lineWidth = 4; // door seams
  [70, 512, 968].forEach(x => { c.beginPath(); c.moveTo(x, 26); c.lineTo(x, 274); c.stroke(); });
  c.fillStyle = 'rgba(20,24,30,0.8)'; // handles
  c.fillRect(430, 66, 62, 13); c.fillRect(880, 66, 62, 13);
  // Gold/blue star badge
  c.fillStyle = stripe; c.strokeStyle = pri; c.lineWidth = 5;
  c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 34 : 78;
    const x = 205 + Math.cos(a) * r, y = 150 + Math.sin(a) * r;
    i ? c.lineTo(x, y) : c.moveTo(x, y); }
  c.closePath(); c.fill(); c.stroke();
  c.fillStyle = pri; c.textAlign = 'left';
  c.font = '900 92px Arial'; c.fillText(v.label || '', 315, 152);
  c.font = 'bold 40px Arial';
  c.fillText(v.dept === 'sheriff' ? 'PALM COUNTY' : v.dept === 'police' ? 'PALM CITY' : 'PALM CITY FLEET', 320, 208);
  t.update(); t.gammaSpace = true;
  t.wrapU = t.wrapV = BABYLON.Texture.CLAMP_ADDRESSMODE;
  return t;
}
function plateTex(text) {
  const t = new BABYLON.DynamicTexture('plate', { width: 256, height: 128 }, scene);
  const c = t.getContext();
  c.fillStyle = '#f2f5f7'; c.fillRect(0, 0, 256, 128);
  c.strokeStyle = '#123a8f'; c.lineWidth = 8; c.strokeRect(4, 4, 248, 120);
  c.fillStyle = '#123a8f'; c.font = 'bold 30px Arial'; c.textAlign = 'center';
  c.fillText('FLORIDA', 128, 40);
  c.fillStyle = '#111827'; c.font = '900 52px Arial'; c.fillText(text, 128, 98);
  t.update(); t.gammaSpace = true; return t;
}
const CAR_DIMS = {
  sedan: { W: 2.02, L: 4.92, belt: 1.04, roof: 1.5, barZ: -0.18,
    lower: [[-2.46,0.4],[-2.5,0.74],[-2.36,0.99],[-1.65,1.05],[0.92,1.03],[1.78,0.97],[2.34,0.79],[2.5,0.56],[2.44,0.34],[1.85,0.25],[-1.85,0.25]],
    cabin: [[-1.58,1.0],[-1.28,1.39],[-0.76,1.5],[0.36,1.5],[0.98,1.19],[1.2,1.0]], cabW: 1.74, roofL: 1.5, roofZ: -0.2 },
  suv: { W: 2.16, L: 5.08, belt: 1.2, roof: 1.94, barZ: -0.35,
    lower: [[-2.54,0.42],[-2.56,0.92],[-2.44,1.16],[-1.2,1.21],[1.05,1.2],[1.85,1.12],[2.42,0.92],[2.56,0.62],[2.5,0.36],[1.9,0.27],[-1.9,0.27]],
    cabin: [[-2.3,1.16],[-2.34,1.83],[-1.98,1.94],[0.58,1.94],[1.3,1.47],[1.54,1.16]], cabW: 1.92, roofL: 2.55, roofZ: -0.68 },
  truck: { W: 2.18, L: 5.45, belt: 1.2, roof: 1.94, barZ: 0.62,
    lower: [[-2.72,0.42],[-2.74,0.95],[-2.6,1.17],[0.2,1.2],[1.35,1.19],[2.05,1.1],[2.58,0.9],[2.74,0.6],[2.66,0.36],[2.0,0.27],[-2.0,0.27]],
    cabin: [[-0.28,1.16],[-0.24,1.84],[0.05,1.94],[1.05,1.94],[1.62,1.44],[1.82,1.16]], cabW: 1.94, roofL: 1.25, roofZ: 0.55 },
  van: { W: 2.28, L: 5.3, belt: 1.35, roof: 2.52, barZ: -0.3,
    lower: [[-2.65,0.42],[-2.67,1.3],[-2.55,1.38],[1.3,1.36],[2.15,1.2],[2.58,0.92],[2.68,0.58],[2.6,0.36],[1.95,0.27],[-1.95,0.27]],
    cabin: [[-2.62,1.32],[-2.62,2.42],[-2.3,2.52],[1.15,2.52],[1.95,1.78],[2.2,1.32]], cabW: 2.1, roofL: 3.5, roofZ: -0.55 },
};
const contactTex = canvasTex('contactShadow', 256, 256, (c, w, h) => {
  const g = c.createRadialGradient(w/2, h/2, 8, w/2, h/2, w/2);
  g.addColorStop(0, 'rgba(0,0,0,0.62)'); g.addColorStop(0.62, 'rgba(0,0,0,0.34)');
  g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
});
const treadTex = canvasTex('tireTread', 256, 128, (c, w, h) => {
  c.fillStyle = '#17181a'; c.fillRect(0, 0, w, h); c.fillStyle = '#26282c';
  for (let x = -20; x < w + 20; x += 26) { c.save(); c.translate(x, h/2); c.rotate(0.5);
    c.fillRect(-7, -h, 13, h * 2); c.restore(); }
  speckle(c, w, h, 1600, ['#0c0d0f', '#33363b'], 1, 2.4, 0.7);
});
treadTex.uScale = 10; treadTex.vScale = 1;
function makeCar(bodyColor, police, opts) {
  opts = opts || {};
  const detail = opts.detail !== false;
  const primary = opts.primary || bodyColor;
  const type = opts.body || 'sedan', D = CAR_DIMS[type];
  const root = new BABYLON.TransformNode('car', scene);
  const contact = BABYLON.MeshBuilder.CreatePlane('contactShadow', { width: D.W + 1.15, height: D.L + 0.9 }, scene);
  contact.rotation.x = Math.PI / 2; contact.position.y = 0.21; contact.parent = root; contact.isPickable = false;
  const cm2 = new BABYLON.StandardMaterial('contactMat', scene);
  cm2.diffuseTexture = contactTex; cm2.opacityTexture = contactTex; cm2.disableLighting = true;
  cm2.depthWrite = false; contact.material = cm2; contact.renderingGroupId = 1;
  const paint = paintMat('carPaint', primary);
  const whitePaint = paintMat('whitePaint', opts.secondary || [0.95, 0.96, 0.97]);
  const chrome = pbr('chrome', 0.82, 0.85, 0.9, { rough: 0.14, metal: 1, env: 1.6 });
  const blackTrim = pbr('blackTrim', 0.045, 0.05, 0.06, { rough: 0.58, metal: 0.3 });
  const glass = pbr('carGlass', 0.16, 0.28, 0.4, { rough: 0.035, metal: 0.12, alpha: detail ? 0.86 : 0.88, env: 1.9 });
  const lower = profileMesh('lowerBody', D.lower, D.W, paint, root);
  shadows.addShadowCaster(lower);
  const cabin = profileMesh('cabinGlass', D.cabin, D.cabW, glass, root);
  shadows.addShadowCaster(cabin);
  const roof = box('roofPanel', D.cabW + 0.08, 0.1, D.roofL, 0, D.roof + 0.02, D.roofZ,
    police && opts.secondary ? whitePaint : paint, root);
  shadows.addShadowCaster(roof);
  // Pillars + window chrome trim
  [-1, 1].forEach(side => {
    box('pillarB', 0.07, D.roof - D.belt + 0.06, 0.14, side * (D.cabW / 2 + 0.01),
      (D.roof + D.belt) / 2, D.roofZ - 0.1, blackTrim, root);
    box('winTrim', 0.05, 0.06, D.roofL + 0.7, side * (D.cabW / 2 + 0.02), D.belt + 0.03, D.roofZ, chrome, root);
    // Mirrors
    box('mirrorArm', 0.22, 0.06, 0.08, side * (D.W / 2 + 0.08), D.belt + 0.24, D.roofZ + D.roofL / 2 + 0.28, blackTrim, root);
    box('mirror', 0.1, 0.3, 0.42, side * (D.W / 2 + 0.2), D.belt + 0.26, D.roofZ + D.roofL / 2 + 0.28, paint, root);
    box('mirrorGlass', 0.04, 0.24, 0.36, side * (D.W / 2 + 0.26), D.belt + 0.26, D.roofZ + D.roofL / 2 + 0.28, chrome, root);
    // Side skirt + door handles
    box('skirt', 0.08, 0.2, D.L * 0.62, side * (D.W / 2 - 0.02), 0.3, -0.1, blackTrim, root);
    if (detail) [-0.75, 0.55].forEach(z =>
      box('handle', 0.06, 0.06, 0.3, side * (D.W / 2 + 0.03), D.belt - 0.16, z, chrome, root));
  });
  if (type === 'truck') { // open bed with walls + tailgate
    box('bedFloor', D.W * 0.86, 0.1, 2.25, 0, D.belt - 0.28, -1.5, blackTrim, root);
    [-1, 1].forEach(s => box('bedWall', 0.1, 0.52, 2.3, s * (D.W / 2 - 0.06), D.belt - 0.02, -1.5, paint, root));
    box('tailgate', D.W * 0.94, 0.56, 0.1, 0, D.belt - 0.02, -2.66, paint, root);
    [-1, 1].forEach(s => { const rb = cyl('runBoard', 2.4, 0.16, s * (D.W / 2 + 0.12), 0.42, 0.7, chrome, root, 10);
      rb.rotation.x = Math.PI / 2; });
  }
  if (type === 'suv') [-1, 1].forEach(s => { // roof rails
    const rail = cyl('roofRail', 2.5, 0.07, s * 0.72, D.roof + 0.16, D.roofZ, chrome, root, 8);
    rail.rotation.x = Math.PI / 2;
  });
  if (detail) { // interior visible through the glass
    const leather = pbr('leather', 0.24, 0.27, 0.33, { rough: 0.82 });
    [-0.45, 0.45].forEach(x => {
      box('seat', 0.62, 0.22, 0.62, x, 0.72, D.roofZ + 0.15, leather, root);
      const back = box('seatBack', 0.62, 0.85, 0.2, x, 1.12, D.roofZ - 0.22, leather, root);
      back.rotation.x = -0.16;
      box('headrest', 0.36, 0.26, 0.16, x, D.roof - 0.22, D.roofZ - 0.3, leather, root);
    });
    box('rearBench', D.cabW * 0.82, 0.55, 0.55, 0, 0.85, D.roofZ - D.roofL / 2 + 0.1, leather, root);
    box('dash', D.cabW * 0.9, 0.34, 0.5, 0, D.belt + 0.05, D.roofZ + D.roofL / 2 + 0.42, blackTrim, root);
    const wheel = BABYLON.MeshBuilder.CreateTorus('steering', { diameter: 0.52, thickness: 0.06, tessellation: 20 }, scene);
    wheel.position.set(-0.45, D.belt + 0.12, D.roofZ + D.roofL / 2 + 0.18);
    wheel.rotation.x = 1.15; wheel.material = leather; wheel.parent = root;
    const screen = box('dashScreen', 0.52, 0.34, 0.05, 0.05, D.belt + 0.16, D.roofZ + D.roofL / 2 + 0.3,
      pbr('dashScreen', 0.05, 0.2, 0.4, { rough: 0.2, emissive: [0.15, 0.45, 0.85], emissiveI: 0.9 }), root);
    screen.rotation.x = -0.25;
  }
  // Door decals (two-tone white doors + stripe + star + lettering)
  if (police && opts.label) {
    const tex = doorDecalTex(opts);
    [-1, 1].forEach(side => {
      const t = tex;
      const m = pbr('doorDecal', 1, 1, 1, { rough: 0.3, metal: 0.1, clearcoat: true, env: 1.2, bump: false, noCache: true });
      m.albedoTexture = t; m.useAlphaFromAlbedoTexture = true;
      m.transparencyMode = BABYLON.Material.MATERIAL_ALPHATEST; m.alphaCutOff = 0.45; m.backFaceCulling = false;
      const p = BABYLON.MeshBuilder.CreatePlane('doorDecal', { width: D.L * 0.58, height: 0.84 }, scene);
      p.position.set(side * (D.W / 2 + 0.025), 0.68, -0.12);
      p.rotation.y = side * Math.PI / 2; if (side < 0) p.scaling.x = -1; p.material = m; p.parent = root;
    });
  }
  // Front fascia: grille, projector headlights with LED strip, valance, fog lamps
  const fz = D.L / 2;
  const grille = box('grille', D.W * 0.52, 0.42, 0.1, 0, 0.74, fz + 0.01,
    pbr('grille', 1, 1, 1, { tex: grilleTex, rough: 0.4, metal: 0.6, bumpLevel: 0.3 }), root);
  const emblem = cyl('emblem', 0.06, 0.24, 0, 0.74, fz + 0.08, chrome, root, 20);
  emblem.rotation.x = Math.PI / 2;
  const lensMat = pbr('headLens', 0.85, 0.92, 1, { rough: 0.08, metal: 0.2, alpha: 0.85, env: 1.8,
    emissive: [1, 0.96, 0.85], emissiveI: 0.55 });
  [-1, 1].forEach(side => {
    const housing = box('headHousing', 0.58, 0.3, 0.16, side * D.W * 0.34, 0.8, fz - 0.02, blackTrim, root);
    housing.rotation.y = -side * 0.16;
    box('headLens', 0.52, 0.22, 0.06, side * D.W * 0.34, 0.8, fz + 0.07, lensMat, root);
    if (detail) [-0.14, 0.1].forEach(dx => {
      const proj = cyl('projector', 0.08, 0.15, side * D.W * 0.34 + dx, 0.8, fz + 0.1, chrome, root, 14);
      proj.rotation.x = Math.PI / 2;
    });
    box('ledStrip', 0.5, 0.05, 0.05, side * D.W * 0.34, 0.94, fz + 0.08,
      pbr('led', 0.9, 0.97, 1, { emissive: [0.85, 0.94, 1], emissiveI: 2.2, rough: 0.2 }), root);
    const fog = cyl('fogLamp', 0.07, 0.17, side * D.W * 0.36, 0.42, fz + 0.03, lensMat, root, 14);
    fog.rotation.x = Math.PI / 2;
    // Taillights: segmented red lenses
    box('tailHousing', 0.6, 0.26, 0.12, side * D.W * 0.33, 0.84, -fz + 0.01, blackTrim, root);
    (detail ? [0, 1, 2] : [1]).forEach(i => box('tailSeg', 0.16, 0.18, 0.06,
      side * D.W * 0.33 + (i - 1) * 0.19, 0.84, -fz - 0.04,
      pbr('tailLens', 0.55, 0.04, 0.05, { rough: 0.15, emissive: [0.85, 0.05, 0.06], emissiveI: 0.85, clearcoat: true }), root));
    if (detail) { const exh = cyl('exhaust', 0.3, 0.13, side * D.W * 0.34, 0.3, -fz - 0.05, chrome, root, 14);
      exh.rotation.x = Math.PI / 2; }
  });
  box('frontValance', D.W * 0.94, 0.3, 0.22, 0, 0.36, fz - 0.06, blackTrim, root);
  box('rearValance', D.W * 0.94, 0.3, 0.2, 0, 0.36, -fz + 0.05, blackTrim, root);
  if (type === 'sedan') { // lip spoiler
    const sp = box('spoiler', D.W * 0.86, 0.07, 0.34, 0, 1.1, -fz + 0.22, paint, root);
    sp.rotation.x = 0.14;
  }
  const plate = BABYLON.MeshBuilder.CreatePlane('plate', { width: 0.62, height: 0.31 }, scene);
  plate.position.set(0, 0.62, -fz - 0.07); plate.rotation.y = Math.PI; plate.parent = root;
  const pm = pbr('plate', 1, 1, 1, { rough: 0.35, bump: false, noCache: true });
  pm.albedoTexture = plateTex(police ? 'PALM-911' : 'FL-' + Math.floor(100 + rng() * 900));
  plate.material = pm;
  const fin = BABYLON.MeshBuilder.CreateCylinder('antenna',
    { height: 0.24, diameterTop: 0.02, diameterBottom: 0.16, tessellation: 8 }, scene);
  fin.scaling.z = 2.1; fin.position.set(0, D.roof + 0.16, D.roofZ - D.roofL / 2 + 0.25);
  fin.material = paint; fin.parent = root;
  // Wheels: torus tire, spoked alloy rim, brake disc; front pair steers.
  const wheels = [], frontWheels = [];
  const tireMat = pbr('tire', 1, 1, 1, { tex: treadTex, rough: 0.94, bumpLevel: 0.55 });
  const rimMat = police ? pbr('steelWheel', 0.08, 0.08, 0.09, { rough: 0.42, metal: 0.8, env: 1.1 })
                        : pbr('alloy', 0.52, 0.55, 0.6, { rough: 0.32, metal: 1, env: 1.3 });
  const discMat = pbr('brakeDisc', 0.55, 0.57, 0.6, { rough: 0.38, metal: 0.95 });
  const wz = D.L / 2 - 0.92, wr = type === 'sedan' ? 0.4 : 0.44;
  [[-1, wz, true], [1, wz, true], [-1, -wz, false], [1, -wz, false]].forEach(([side, z, front]) => {
    const steerG = new BABYLON.TransformNode('wheelSteer', scene);
    steerG.position.set(side * (D.W / 2 - 0.1), wr, z); steerG.parent = root;
    const spinG = new BABYLON.TransformNode('wheelSpin', scene); spinG.parent = steerG;
    const tire = BABYLON.MeshBuilder.CreateTorus('tire',
      { diameter: wr * 2 - 0.26, thickness: 0.27, tessellation: 28 }, scene);
    tire.rotation.z = Math.PI / 2; tire.material = tireMat; tire.parent = spinG;
    shadows.addShadowCaster(tire);
    const disc = cyl('brakeDisc', 0.06, wr * 1.05, 0, 0, 0, discMat, spinG, 20);
    disc.rotation.z = Math.PI / 2;
    const rim = cyl('rim', 0.3, wr * 1.02, side * 0.02, 0, 0, rimMat, spinG, 20);
    rim.rotation.z = Math.PI / 2;
    for (let i = 0; i < (detail ? 5 : 0); i++) {
      const a = i / 5 * Math.PI * 2;
      const spoke = box('spoke', 0.34, wr * 1.14, 0.15, side * 0.05, 0, 0, rimMat, spinG);
      spoke.rotation.x = a;
    }
    const cap = cyl('hubCap', 0.36, 0.2, side * 0.05, 0, 0, chrome, spinG, 14);
    cap.rotation.z = Math.PI / 2;
    // Wheel-arch trim
    if (detail) {
      const pts = [];
      for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI;
        pts.push(new BABYLON.Vector3(side * (D.W / 2 + 0.01), wr + Math.sin(a) * (wr + 0.13), z + Math.cos(a) * (wr + 0.13))); }
      const arch = BABYLON.MeshBuilder.CreateTube('arch', { path: pts, radius: 0.055, tessellation: 8 }, scene);
      arch.material = blackTrim; arch.parent = root;
    }
    wheels.push(spinG); if (front) frontWheels.push(steerG);
  });
  if (detail) [-1, 1].forEach(side => { // real headlight beams on the road
    const beam = new BABYLON.SpotLight('headBeam', new BABYLON.Vector3(side * D.W * 0.34, 0.82, fz),
      new BABYLON.Vector3(side * 0.06, -0.16, 1), 0.62, 2.2, scene);
    beam.diffuse = new BABYLON.Color3(1, 0.95, 0.84); beam.intensity = 55; beam.range = 34;
    beam.parent = root;
  });
  let lightbar = null;
  if (police) {
    // Tubular push bar
    [-0.56, 0.56].forEach(x => cyl('pushPost', 0.92, 0.11, x, 0.62, fz + 0.24, blackTrim, root, 10));
    [0.42, 0.82].forEach(y => { const bar = cyl('pushBar', 1.5, 0.1, 0, y, fz + 0.24, blackTrim, root, 10);
      bar.rotation.z = Math.PI / 2; });
    // A-pillar spotlight
    const spot = cyl('spotlight', 0.24, 0.2, -(D.cabW / 2 + 0.14), D.belt + 0.34, D.roofZ + D.roofL / 2 + 0.3, blackTrim, root, 12);
    spot.rotation.x = Math.PI / 2 - 0.2;
    // Low-profile segmented LED lightbar
    box('barBase', 1.52, 0.09, 0.46, 0, D.roof + 0.12, D.barZ, blackTrim, root);
    const redMat = pbr('barRed', 0.6, 0.04, 0.04, { rough: 0.12, clearcoat: true, emissive: [1, 0.06, 0.05], emissiveI: 0.35 });
    const blueMat = pbr('barBlue', 0.04, 0.14, 0.7, { rough: 0.12, clearcoat: true, emissive: [0.1, 0.3, 1], emissiveI: 0.35 });
    const whiteMat = pbr('barWhite', 0.92, 0.95, 1, { rough: 0.12, clearcoat: true, emissive: [1, 0.98, 0.92], emissiveI: 0.25 });
    for (let i = 0; i < 8; i++) {
      const m = i < 3 ? redMat : i > 4 ? blueMat : whiteMat;
      box('barSeg', 0.165, 0.17, 0.4, -0.66 + i * 0.189, D.roof + 0.25, D.barZ, m, root);
    }
    const rl = new BABYLON.PointLight('rl', new BABYLON.Vector3(-0.45, D.roof + 0.55, D.barZ), scene);
    rl.diffuse = new BABYLON.Color3(1, 0.12, 0.1); rl.intensity = 0; rl.range = 17; rl.parent = root;
    const bl = new BABYLON.PointLight('bl', new BABYLON.Vector3(0.45, D.roof + 0.55, D.barZ), scene);
    bl.diffuse = new BABYLON.Color3(0.15, 0.35, 1); bl.intensity = 0; bl.range = 17; bl.parent = root;
    lightbar = { red: { material: redMat }, blue: { material: blueMat }, rl, bl };
  }
  return { root, wheels, frontWheels, lightbar };
}

const VDB = window.PatrolVehicles;
let bank = parseInt(localStorage.getItem('patrolBank') || '0', 10) || 0;
let totalXP = parseInt(localStorage.getItem('patrolTotalXP') || '0', 10) || 0;
let ownedVehicles = [];
try { ownedVehicles = JSON.parse(localStorage.getItem('patrolOwned') || '[]'); } catch (e) { ownedVehicles = []; }
['sheriff-caprice', 'police-caprice'].forEach(id => { if (!ownedVehicles.includes(id)) ownedVehicles.push(id); });
function saveProgress() {
  localStorage.setItem('patrolBank', String(bank));
  localStorage.setItem('patrolTotalXP', String(totalXP));
  localStorage.setItem('patrolOwned', JSON.stringify(ownedVehicles));
}
let selectedVehicle = VDB.vehicles.find(v => v.id === localStorage.getItem('patrolVehicle')) || VDB.vehicles[0];
if (!L.vehicleUnlock(selectedVehicle, totalXP, bank, ownedVehicles).unlocked)
  selectedVehicle = VDB.vehicles[0]; // locked save from an older build -> free starter
let playerMesh = makeCar(selectedVehicle.primary, true, selectedVehicle);
function setVehicle(v) {
  selectedVehicle = v;
  localStorage.setItem('patrolVehicle', v.id);
  const old = playerMesh;
  playerMesh = makeCar(v.primary, true, v);
  old.root.dispose(false, false); // materials are cached/shared — do not dispose them
  const el = document.getElementById('vehName');
  if (el) el.textContent = v.name;
}
// Traffic
const trafficColors = [[0.85,0.2,0.2],[0.2,0.45,0.9],[0.95,0.75,0.15],[0.25,0.75,0.35],[0.9,0.5,0.12],[0.6,0.3,0.85],[0.85,0.85,0.88],[0.15,0.7,0.75]];
const traffic = [];
for (let i = 0; i < 10; i++) {
  const vertical = rng() < 0.5;
  const lane = Math.floor(rng() * 8) * W.roadEvery + (rng() < 0.5 ? -24 : 24);
  const t = { vertical, lane, pos: rng() * (vertical ? W.h : W.w), dir: rng() < 0.5 ? 1 : -1,
    speed: 120 + rng() * 90, mesh: makeCar(trafficColors[i % trafficColors.length], false, { detail: false }) };
  traffic.push(t);
}
// Parked cars: patrol units at both stations + civilian cars along streets.
(function parkedCars() {
  const byId = id => VDB.vehicles.find(v => v.id === id);
  const spots = [
    { v: byId('police-caprice'), x: STATION.x - 78, y: STATION.y + 118, a: 0 },
    { v: byId('police-explorer'), x: STATION.x + 96, y: STATION.y + 118, a: Math.PI },
    { v: byId('sheriff-caprice'), x: SHERIFF_STATION.x - 78, y: SHERIFF_STATION.y + 118, a: 0 },
    { v: byId('sheriff-explorer'), x: SHERIFF_STATION.x + 96, y: SHERIFF_STATION.y + 118, a: Math.PI },
  ];
  spots.forEach(sp => {
    const m = makeCar(sp.v.primary, true, Object.assign({}, sp.v, { detail: false }));
    placeMesh(m, sp.x, sp.y, sp.a);
  });
  for (let i = 0; i < 6; i++) {
    const vertical = rng() < 0.5;
    const road = Math.floor(rng() * 8) * W.roadEvery;
    const along = 140 + rng() * ((vertical ? W.h : W.w) - 280);
    const x = vertical ? road + (rng() < 0.5 ? -38 : 38) : along;
    const y = vertical ? along : road + (rng() < 0.5 ? -38 : 38);
    const m = makeCar(trafficColors[i % trafficColors.length], false,
      { detail: false, body: ['sedan', 'suv', 'truck'][i % 3] });
    placeMesh(m, x, y, vertical ? Math.PI / 2 : 0);
  }
})();
// Pedestrians: articulated people (swinging arms/legs, hair, shoes), varied outfits.
const peds = [];
const skinTones = [[0.96,0.76,0.6],[0.78,0.56,0.4],[0.55,0.38,0.26],[0.38,0.26,0.18]];
const hairColors = [[0.08,0.06,0.05],[0.32,0.2,0.1],[0.62,0.48,0.28],[0.75,0.75,0.78]];
for (let i = 0; i < 12; i++) {
  const root = new BABYLON.TransformNode('ped', scene);
  const shirt = trafficColors[i % trafficColors.length];
  const pants = [[0.16,0.2,0.34],[0.12,0.12,0.14],[0.42,0.36,0.28],[0.3,0.34,0.3]][i % 4];
  const skin = skinTones[i % skinTones.length];
  const shirtMat = pbr('shirt', shirt[0], shirt[1], shirt[2], { rough: 0.92 });
  const pantsMat = pbr('pants', pants[0], pants[1], pants[2], { rough: 0.94 });
  const skinMat = pbr('skin', skin[0], skin[1], skin[2], { rough: 0.62 });
  const torso = BABYLON.MeshBuilder.CreateCapsule('torso', { height: 0.78, radius: 0.27 }, scene);
  torso.position.y = 1.18; torso.scaling.z = 0.72; torso.material = shirtMat; torso.parent = root;
  shadows.addShadowCaster(torso);
  const head = BABYLON.MeshBuilder.CreateSphere('head', { diameter: 0.44, segments: 14 }, scene);
  head.position.y = 1.78; head.scaling.y = 1.12; head.material = skinMat; head.parent = root;
  const hairC = hairColors[i % hairColors.length];
  const hair = BABYLON.MeshBuilder.CreateSphere('hair', { diameter: 0.47, segments: 14 }, scene);
  hair.position.set(0, 1.86, -0.035); hair.scaling.set(1, 0.82, 1);
  hair.material = pbr('hair', hairC[0], hairC[1], hairC[2], { rough: 0.88 }); hair.parent = root;
  const limbs = [];
  [-1, 1].forEach(side => {
    const hip = new BABYLON.TransformNode('hip', scene);
    hip.position.set(side * 0.14, 0.92, 0); hip.parent = root;
    const leg = cyl('leg', 0.86, 0.19, 0, -0.43, 0, pantsMat, hip, 10);
    leg.scaling.z = 0.85;
    box('shoe', 0.17, 0.11, 0.34, 0, -0.88, 0.06,
      pbr('shoe', 0.92, 0.92, 0.94, { rough: 0.7 }), hip);
    const shoulder = new BABYLON.TransformNode('shoulder', scene);
    shoulder.position.set(side * 0.34, 1.46, 0); shoulder.parent = root;
    cyl('arm', 0.72, 0.14, 0, -0.36, 0, i % 3 ? skinMat : shirtMat, shoulder, 10);
    const hand = BABYLON.MeshBuilder.CreateSphere('hand', { diameter: 0.15, segments: 8 }, scene);
    hand.position.y = -0.76; hand.material = skinMat; hand.parent = shoulder;
    limbs.push({ hip, shoulder, side });
  });
  peds.push({ root, limbs, x: 100 + rng() * (W.w - 200),
    y: Math.floor(rng() * 7) * W.roadEvery + 62,
    dir: rng() < 0.5 ? 1 : -1, speed: 26 + rng() * 22, phase: rng() * 6 });
}

// Call marker: beam + ring + floating icon
const marker = new BABYLON.TransformNode('marker', scene);
const beam = BABYLON.MeshBuilder.CreateCylinder('beam', { height: 22, diameterTop: 0.9, diameterBottom: 3.4, tessellation: 24 }, scene);
beam.position.y = 11; beam.parent = marker;
const beamMat = new BABYLON.StandardMaterial('beamMat', scene);
beamMat.diffuseColor = new BABYLON.Color3(1, 0.8, 0.1); beamMat.emissiveColor = new BABYLON.Color3(1, 0.65, 0);
beamMat.alpha = 0.12; beam.material = beamMat;
const ring = BABYLON.MeshBuilder.CreateTorus('ring', { diameter: 7.2, thickness: 0.26, tessellation: 40 }, scene);
ring.position.y = 0.25; ring.parent = marker;
ring.material = mat('ring', 1, 0.8, 0.1, [0.9, 0.6, 0]);
const iconTex = new BABYLON.DynamicTexture('icon', { width: 256, height: 256 }, scene);
const iconPlane = BABYLON.MeshBuilder.CreatePlane('iconPlane', { size: 2.7 }, scene);
iconPlane.position.y = 7.2; iconPlane.parent = marker; iconPlane.billboardMode = BABYLON.Mesh.BILLBOARDMODE_ALL;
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
const showcase = new URLSearchParams(location.search).has('showcase');
const clayParams = new URLSearchParams(location.search);
const clayParam = clayParams.get('clay');
const CLAY_WEAPONS = [ // ids/names/ranks mirror gun/catalog.json (12 items)
  { id: 'duty-handgun', name: 'Duty Handgun', rank: 'Cadet', needXP: 0, halfH: 1.55, halfW: 2.1, cy: -0.05 },
  { id: 'taser', name: 'Taser', rank: 'Cadet', needXP: 0, halfH: 1.45, halfW: 2.2, cy: 0.0 },
  { id: 'pepper-spray', name: 'Pepper Spray', rank: 'Cadet', needXP: 0, halfH: 2.10, halfW: 1.2, cy: 0.15 },
  { id: 'expandable-baton', name: 'Expandable Baton', rank: 'Officer', needXP: 300, halfH: 1.05, halfW: 3.0, cy: 0.0 },
  { id: 'pump-shotgun', name: 'Pump Shotgun', rank: 'Officer', needXP: 300, halfH: 1.30, halfW: 3.0, cy: 0.05 },
  { id: 'beanbag-shotgun', name: 'Beanbag Shotgun', rank: 'Senior Officer', needXP: 800, halfH: 1.35, halfW: 3.0, cy: 0.10 },
  { id: 'patrol-rifle', name: 'Patrol Rifle', rank: 'Senior Officer', needXP: 800, halfH: 1.34, halfW: 3.05, cy: 0.02 },
  { id: 'pepperball-launcher', name: 'PepperBall Launcher', rank: 'Corporal', needXP: 1500, halfH: 1.85, halfW: 2.9, cy: 0.35 },
  { id: 'compact-smg', name: 'Compact SMG', rank: 'Corporal', needXP: 1500, halfH: 1.35, halfW: 3.0, cy: 0.0 },
  { id: 'marksman-rifle', name: 'Marksman Rifle', rank: 'Sergeant', needXP: 2500, halfH: 1.45, halfW: 3.6, cy: 0.15 },
  { id: 'swat-rifle', name: 'SWAT Rifle', rank: 'Sergeant', needXP: 2500, halfH: 1.40, halfW: 3.25, cy: 0.05 },
  { id: 'breaching-shotgun', name: 'Breaching Shotgun', rank: 'Lieutenant', needXP: 4000, halfH: 1.30, halfW: 2.6, cy: 0.0 }
];
const clayWeapon = CLAY_WEAPONS.find(w => w.id === clayParams.get('weapon') ||
  w.id === clayParam) || CLAY_WEAPONS.find(w => w.id === 'patrol-rifle');
const clay = clayParam !== null; // ?clay=1 pickup, ?clay=corvette, ?clay=silverado, ?clay=gun
const clayGun = clayParam === 'gun' || clayParam === 'rifle' ||
  CLAY_WEAPONS.some(w => w.id === clayParam);
const clayCam = clayGun ? { az: 2.78, el: 0.28, zoom: 1 } : { az: -0.70, el: 0.38, zoom: 1 };
let state = 'menu', paused = false, camMode = 0; // 0 chase 1 high 2 hood
let car, call = null, callId = 0, nextCallIn = 2, resolving = 0, resolveTotal = 0;
let xp = 0, money = 0, done = 0, missed = 0, damage = 0, shiftLeft = 300, lightsOn = false, soundOn = true;
let toastTimer = 0, elapsed = 0;
const keys = {};
function resetCar() {
  const st = selectedVehicle.dept === 'sheriff' ? SHERIFF_STATION : STATION;
  car = { x: st.x - 30, y: st.y + 118, angle: 0, speed: 0 };
}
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
  const _lk=document.getElementById('locker'); if(_lk) _lk.classList.add('hidden');
  ['hud', 'dispatch', 'minimap', 'speedo'].forEach(id => $(id).classList.remove('hidden'));
  if (IS_TOUCH) $('touch').classList.remove('hidden');
  toast('🌴 Palm Patrol shift started — patrol Palm City!', 3); audio(); beep(880, 0.15);
  updateDispatch();
}
function endShift() {
  state = 'over'; setSiren(false); lightsOn = false; marker.setEnabled(false);
  const rank = L.rankFor(totalXP).name;
  $('summary').innerHTML =
    '🏅 Final rank: <b>' + rank + '</b> (' + totalXP + ' total XP · bank $' + bank + ')<br>' +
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
  bank += earned; totalXP += Math.round(earned / 2); saveProgress();
  toast('✅ Call handled! +$' + earned + ' · +' + Math.round(earned / 2) + ' XP — ' + L.rankFor(totalXP).name, 4);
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
  if (clay) return; // clay viewport: drag to orbit, no driving/HUD keys
  if (['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k)) e.preventDefault();
  if (k === 'l' && state === 'play') toggleLights();
  if (k === 'h') horn();
  if (k === 'e') tryHandle();
  if (k === 'c') { camMode = (camMode + 1) % 3; toast('🎥 Camera: ' + ['Chase', 'High', 'Hood'][camMode], 1.6); }
  if (k === 'm') openPool();
  if (k === 'p' && state === 'play') { paused = !paused; toast(paused ? '⏸ Paused' : '▶ Resumed', 1.6); }
  if (k === 'enter' && state !== 'play') startShift();
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
document.querySelectorAll('#touch button').forEach(b => {
  const k = b.dataset.k;
  const on = e => { e.preventDefault();
    if (k === 'lights') toggleLights(); else if (k === 'action') tryHandle();
    else if (k === 'horn') horn();
    else keys[{ up: 'w', down: 's', left: 'a', right: 'd', brake: ' ' }[k]] = true; };
  const off = e => { e.preventDefault();
    if (['up','down','left','right','brake'].includes(k)) keys[{ up: 'w', down: 's', left: 'a', right: 'd', brake: ' ' }[k]] = false; };
  b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off);
  b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
  b.addEventListener('contextmenu', e => e.preventDefault());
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
  ctx.fillStyle = '#4ade80'; ctx.font = 'bold 10px Arial';
  ctx.fillText('SHERIFF', Math.max(2, SHERIFF_STATION.x * sx - 16), SHERIFF_STATION.y * sy + 4);
  if (call) { ctx.font = '14px Arial'; ctx.fillText(call.icon, call.x * sx - 8, call.y * sy + 5);
    ctx.strokeStyle = '#f5c518'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(car.x * sx, car.y * sy); ctx.lineTo(call.x * sx, call.y * sy); ctx.stroke(); }
  ctx.save(); ctx.translate(car.x * sx, car.y * sy); ctx.rotate(car.angle);
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#0b5ed7'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-6, -5); ctx.lineTo(-6, 5); ctx.closePath();
  ctx.fill(); ctx.stroke(); ctx.restore();
}
let camPos = new BABYLON.Vector3(0, 16, -28), camTarget = new BABYLON.Vector3(), steerVis = 0;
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
    if ((L.dist(car, STATION) < 210 || L.dist(car, SHERIFF_STATION) < 210) && damage > 0) damage = Math.max(0, damage - 14 * dt);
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
      p.root.position.set(q.x, Math.abs(Math.sin(elapsed * 7 + p.phase)) * 0.05, q.z);
      p.limbs.forEach(lm => { const sw = Math.sin(elapsed * 7 + p.phase) * 0.55 * lm.side;
        lm.hip.rotation.x = sw; lm.shoulder.rotation.x = -sw * 0.8; });
      p.root.rotation.y = p.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    // HUD
    const rank = L.rankFor(totalXP);
    $('hudRank').textContent = innerWidth <= 640
      ? '🏅 ' + rank.name + ' · ' + totalXP + ' XP'
      : '🏅 ' + rank.name + ' · ' + totalXP + ' XP' + (rank.next ? ' → ' + rank.next.name + ' ' + rank.next.at : '');
    $('hudMoney').textContent = '💵 $' + money;
    $('hudCalls').textContent = '✅ ' + done + ' · ❌ ' + missed;
    $('hudShift').textContent = (innerWidth <= 640 ? '⏱ ' : '⏱ Shift ') + L.fmtTime(shiftLeft);
    $('speedVal').textContent = L.mph(car.speed);
    $('damageBar').style.width = (100 - damage) + '%';
    $('damageBar').style.background = damage > 65 ? '#ef4444' : damage > 35 ? '#f5c518' : '#22c55e';
    if (call && Math.floor(elapsed * 4) !== Math.floor((elapsed - dt) * 4)) updateDispatch();
    drawMinimap();
  }
  // player mesh + lightbar flash
  placeMesh(playerMesh, car.x, car.y, car.angle);
  const pp = to3(car.x, car.y);
  sun.position.set(pp.x + 45, 68, pp.z + 32);
  playerMesh.wheels.forEach(w => w.rotation.x += car.speed * dt * S / 0.39);
  const steerIn = (keys.a || keys.arrowleft ? -1 : 0) + (keys.d || keys.arrowright ? 1 : 0);
  steerVis += ((-steerIn * 0.42) - steerVis) * Math.min(1, dt * 10);
  if (playerMesh.frontWheels) playerMesh.frontWheels.forEach(w => w.rotation.y = steerVis);
  const lb = playerMesh.lightbar, flash = Math.floor(elapsed * 5) % 2 === 0;
  lb.rl.intensity = lightsOn && flash ? 0.85 : 0;
  lb.bl.intensity = lightsOn && !flash ? 0.85 : 0;
  lb.red.material.emissiveIntensity = lightsOn && flash ? 3.2 : 0.35;
  lb.blue.material.emissiveIntensity = lightsOn && !flash ? 3.2 : 0.35;
  if (marker.isEnabled()) {
    // ring pulses via scaling below
    const sc = 1 + Math.sin(elapsed * 4) * 0.1; ring.scaling.set(sc, sc, 1);
    iconPlane.position.y = 7.2 + Math.sin(elapsed * 2.6) * 0.55;
    beamMat.alpha = 0.1 + Math.sin(elapsed * 4) * 0.04;
  }
  // camera
  const p = to3(car.x, car.y);
  const fwd = new BABYLON.Vector3(Math.cos(car.angle), 0, Math.sin(car.angle));
  let desired, look;
  if (clay) { // orthographic Blender-viewport 3/4, drag to orbit
    const aspect = engine.getRenderWidth() / Math.max(1, engine.getRenderHeight());
    const halfH = (clayGun ? Math.max(clayWeapon.halfH, clayWeapon.halfW / aspect)
      : clayParam === 'corvette' ? Math.max(1.45, 3.45 / aspect)
      : Math.max(1.85, 3.5 / aspect)) / clayCam.zoom;
    camera.orthoTop = halfH; camera.orthoBottom = -halfH;
    camera.orthoLeft = -halfH * aspect; camera.orthoRight = halfH * aspect;
    const ce = Math.cos(clayCam.el), cy = clayGun ? clayWeapon.cy : clayParam === 'corvette' ? 0.60 : 0.92;
    desired = new BABYLON.Vector3(Math.sin(clayCam.az) * ce, Math.sin(clayCam.el),
      Math.cos(clayCam.az) * ce).scale(26).add(new BABYLON.Vector3(0, cy, 0));
    look = new BABYLON.Vector3(0, cy, 0);
    camPos.copyFrom(desired); camTarget.copyFrom(look);
  } else if (state === 'menu' || showcase) {
    const a = elapsed * 0.16 + 0.7; // low showcase orbit, like snowoperator's yard
    const r = 9.6 + Math.sin(elapsed * 0.23) * 1.1;
    desired = new BABYLON.Vector3(p.x + Math.sin(a) * r, 2.35 + Math.sin(elapsed * 0.31) * 0.75, p.z + Math.cos(a) * r);
    look = new BABYLON.Vector3(p.x, 0.95, p.z);
    camPos.copyFrom(desired);
  } else if (camMode === 2) {
    desired = p.add(fwd.scale(0.4)); desired.y = 1.75;
    look = p.add(fwd.scale(30)); look.y = 1.4; camPos.copyFrom(desired);
  } else {
    const back = camMode === 1 ? 34 : 12.5, up = camMode === 1 ? 30 : 5.3;
    desired = p.subtract(fwd.scale(back)); desired.y = up;
    camPos = BABYLON.Vector3.Lerp(camPos, desired, 1 - Math.pow(0.0015, dt));
    look = p.add(fwd.scale(7.5)); look.y = 1.5;
  }
  const targetFov = showcase || state === 'menu' ? 0.92 : 1.02 + Math.min(0.16, Math.abs(car.speed) / 2600);
  camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 3);
  camera.position.copyFrom(camPos);
  camTarget = BABYLON.Vector3.Lerp(camTarget, look, state === 'menu' ? 1 : 1 - Math.pow(0.0005, dt));
  camera.setTarget(camTarget);
  // Ambient life: waving flags, drifting clouds, moving water, cycling signals.
  for (const flag of flags) {
    const pos = flag.getVerticesData(BABYLON.VertexBuffer.PositionKind);
    const base = flag.userData.base;
    for (let i = 0; i < pos.length; i += 3) {
      const bx = base[i];
      pos[i + 2] = Math.sin(bx * 2.1 + elapsed * 6) * 0.13 * ((bx + 1.55) / 3.1);
    }
    flag.updateVerticesData(BABYLON.VertexBuffer.PositionKind, pos);
  }
  for (const cl of clouds) { cl.position.x += dt * 1.1; if (cl.position.x > 260) cl.position.x = -260; }
  waterTex.uOffset += dt * 0.008; waterTex.vOffset += dt * 0.005;
  const sigT = elapsed % 7, sigState = sigT < 3 ? 2 : sigT < 4 ? 1 : 0; // green, yellow, red
  trafficLights.forEach((lamps, i) => {
    const st = i % 2 ? (sigState === 2 ? 0 : sigState === 0 ? 2 : 1) : sigState;
    lamps.forEach((m, j) => m.emissiveIntensity = j === st ? 2.4 : 0.12);
  });
  scene.render();
});
addEventListener('resize', () => engine.resize());
addEventListener('orientationchange', () => setTimeout(() => engine.resize(), 250));
if (window.visualViewport) visualViewport.addEventListener('resize', () => engine.resize());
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
  const wallet = document.getElementById('poolWallet');
  if (wallet) wallet.textContent = '🏅 ' + L.rankFor(totalXP).name + ' · ' + totalXP +
    ' XP · 💵 Bank $' + bank.toLocaleString() + ' — earn XP + money on calls to unlock vehicles. Starter Caprice is free.';
  for (const v of list) {
    const un = L.vehicleUnlock(v, totalXP, bank, ownedVehicles);
    const card = document.createElement('button');
    card.className = 'vehCard' + (v.id === selectedVehicle.id ? ' sel' : '') + (un.unlocked ? '' : ' locked');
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
      '<div class="vehPick">' + (v.id === selectedVehicle.id ? '✓ Selected'
        : un.unlocked ? 'Tap to drive'
        : un.canBuy ? '🔓 Unlock for $' + v.cost.toLocaleString()
        : '🔒 ' + v.rank + ' · ' + un.needXP + ' XP · $' + v.cost.toLocaleString()) + '</div>';
    card.onclick = () => {
      const u = L.vehicleUnlock(v, totalXP, bank, ownedVehicles);
      if (!u.unlocked) {
        if (u.canBuy) {
          bank -= v.cost; ownedVehicles.push(v.id); saveProgress();
          toast('🔓 Unlocked ' + v.name + '!', 3); beep(1046, 0.18);
        } else {
          toast('🔒 ' + v.name + ' needs ' + v.rank + ' (' + u.needXP + ' XP) + $' +
            v.cost.toLocaleString() + ' — you have ' + totalXP + ' XP · $' + bank, 4);
          beep(220, 0.2); return;
        }
      }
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
let poolWasPlaying = false;
function openPool() {
  renderPool(); $('motorpool').classList.remove('hidden');
  if (state === 'play' && !paused) { paused = true; poolWasPlaying = true; }
}
function closePool() {
  $('motorpool').classList.add('hidden');
  if (poolWasPlaying) { paused = false; poolWasPlaying = false; }
}
$('btnPool').onclick = openPool;
$('btnPoolClose').onclick = closePool;
const btnPoolHud = document.getElementById('btnPoolHud');
if (btnPoolHud) btnPoolHud.onclick = openPool;
const qualitySel = document.getElementById('qualitySel');
if (qualitySel) {
  qualitySel.value = QUALITY;
  qualitySel.onchange = () => { localStorage.setItem('patrolQuality', qualitySel.value); location.reload(); };
}
$('vehName').textContent = selectedVehicle.name;
if (new URLSearchParams(location.search).has('pool')) {
  renderPool(); $('motorpool').classList.remove('hidden');
}

if (showcase) { // ?showcase=1 — orbiting hero shot, no menu/HUD
  $('menu').classList.add('hidden');
  setVehicle(VDB.vehicles.find(v => v.id === 'sheriff-explorer'));
  car.x = 900; car.y = 725; car.angle = -1.38; car.speed = 0; lightsOn = true;
  const badge = document.getElementById('showcaseBadge');
  if (badge) { badge.classList.remove('hidden');
    badge.style.cursor = 'pointer';
    badge.onclick = () => { badge.classList.add('hidden'); startShift(); }; }
  window.__patrolReady = true;
}
if (demo) {
  startShift();
  car.x = 900; car.y = 725; car.angle = -1.38; car.speed = 0;
  call = { id: 1, type: 'alarm', title: 'Store alarm', code: '10-90', icon: '🚨',
    desc: 'Silent alarm at a store. Check the building.', x: 900, y: 600,
    street: 'Harbor Blvd & 3rd St', reward: 170, timeLeft: 62, timeTotal: 70, status: 'active' };
  const p = to3(call.x, call.y); marker.position.set(p.x, 0, p.z);
  setMarkerIcon(call.icon); marker.setEnabled(true);
  setVehicle(VDB.vehicles.find(v=>v.id==='sheriff-explorer')); lightsOn = true; money = 340; xp = 420; totalXP = 420; bank = 340; done = 2;
  const cp = to3(car.x, car.y);
  camPos.set(cp.x - Math.cos(car.angle) * 10.5 + Math.sin(car.angle) * 1.6, 4.1, cp.z - Math.sin(car.angle) * 10.5 - Math.cos(car.angle) * 1.6);
  camTarget.set(cp.x + Math.cos(car.angle) * 8, 1.5, cp.z + Math.sin(car.angle) * 8);
  updateDispatch();
    window.__patrolReady = true;
}
// ---------- Clay + wireframe pickup showcase (?clay=1) ----------
// Blender-viewport style: matte BLACK smooth clay like the guns, crisp thin
// LIGHT-GRAY quad edge loops over the whole truck, flat #333333, no city/sky,
// orthographic front 3/4. Body/cab are smooth lofts (subdivided cross-sections,
// not boxes); wireframe lines are the loft's longitudinal + transverse loops.
function clayPickupShowcase() {
  const corvette = clayParam === 'corvette'; // black smooth clay Corvette vehicle
  const silverado = clayParam === 'silverado'; // white 2500HD crew cab like Ji photo
  // Flat viewport: kill city, post-processing, fog, color lights.
  scene.meshes.slice().forEach(m => m.setEnabled(false));
  scene.lights.slice().forEach(l => l.setEnabled(l === hemi || l === sun));
  try { if (window.__patrolPipeline) window.__patrolPipeline.dispose(); } catch (e) {}
  try { if (window.__patrolSSAO) window.__patrolSSAO.dispose(); } catch (e) {}
  scene.clearColor = new BABYLON.Color4(0.2, 0.2, 0.2, 1); // #333333
  scene.fogMode = BABYLON.Scene.FOGMODE_NONE;
  scene.shadowsEnabled = false;
  scene.environmentIntensity = 0;
  scene.imageProcessingConfiguration.toneMappingEnabled = false;
  scene.imageProcessingConfiguration.exposure = 1;
  scene.imageProcessingConfiguration.contrast = 1;
  scene.ambientColor = new BABYLON.Color3(0.10, 0.10, 0.10);
  hemi.intensity = 0.92; hemi.diffuse = new BABYLON.Color3(1, 1, 1);
  hemi.groundColor = new BABYLON.Color3(0.34, 0.34, 0.34);
  sun.intensity = 0.95; sun.diffuse = new BABYLON.Color3(1, 1, 1);
  sun.direction = new BABYLON.Vector3(0.45, -1, -0.35); // key light from camera side
  document.body.style.background = '#333333';
  document.title = 'Patrol Sim — ' + (silverado ? 'Silverado 2500HD Showcase' : 'Clay Wireframe ' + (corvette ? 'Corvette' : 'Pickup'));
  camera.mode = BABYLON.Camera.ORTHOGRAPHIC_CAMERA;
  canvas.style.cursor = 'grab';

  const V3 = (x, y, z) => new BABYLON.Vector3(x, y, z);
  const clayMat = (name, g) => {
    const m = new BABYLON.StandardMaterial(name, scene);
    m.diffuseColor = new BABYLON.Color3(g, g, g * 1.01);
    m.specularColor = new BABYLON.Color3(0.22, 0.22, 0.22); // soft sheen reads form on black
    m.backFaceCulling = false;
    return m;
  };
  const BLACK_CLAY = { body: 0.075, dark: 0.028, glass: 0.11, light: 0.16, wire: 0.80 };
  const SILVERADO_WHITE = { body: 0.93, dark: 0.045, glass: 0.07, light: 0.72, wire: 0.28 };
  const CLAY_PALETTE = silverado ? SILVERADO_WHITE : BLACK_CLAY;
  const VEHICLE_SMOOTH = { loftStep: 0.17, cylTessellation: 64,
    torusTessellation: 64, tubeTessellation: 32 };
  const clay = clayMat('clayBody', CLAY_PALETTE.body);       // matte black clay vehicle / white Silverado
  const clayDark = clayMat('clayDark', CLAY_PALETTE.dark);   // recesses: grille, wells, bed floor
  const clayGlass = clayMat('clayGlass', CLAY_PALETTE.glass); // recessed window panels, black
  const clayLight = clayMat('clayLight', CLAY_PALETTE.light); // headlight lenses, black accents / silver steel wheels
  const root = new BABYLON.TransformNode(silverado ? 'silverado2500HD' : corvette ? 'clayCorvette' : 'clayPickup', scene);
  let wireLoops = 0;
  function clayLines(lines, parent) {
    wireLoops += lines.length;
    const ls = BABYLON.MeshBuilder.CreateLineSystem('clayWire', { lines }, scene);
    ls.color = new BABYLON.Color3(CLAY_PALETTE.wire, CLAY_PALETTE.wire, CLAY_PALETTE.wire); // light-gray loops visible on black, dark loops on white Silverado
    ls.parent = parent || root; ls.isPickable = false;
    return ls;
  }
  const seg = (a, b) => [a, b];
  function rectLines(pts) { return [pts.concat([pts[0]])]; }
  // Subdivided box with quad grid lines on every face (bed walls, bumpers, bars).
  function clayBox(name, w, h, d, x, y, z, mat, grid) {
    const m = BABYLON.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
    m.position.set(x, y, z); m.material = mat || clay; m.parent = root;
    const nx = grid === false ? 1 : Math.max(1, Math.min(9, Math.round(w / 0.34)));
    const ny = grid === false ? 1 : Math.max(1, Math.min(6, Math.round(h / 0.34)));
    const nz = grid === false ? 1 : Math.max(1, Math.min(9, Math.round(d / 0.34)));
    const lines = [], e = 0.006;
    for (const sz of [-1, 1]) {
      for (let i = 0; i <= nx; i++) { const lx = -w / 2 + w * i / nx;
        lines.push(seg(V3(lx, -h / 2, sz * (d / 2 + e)), V3(lx, h / 2, sz * (d / 2 + e)))); }
      for (let j = 0; j <= ny; j++) { const ly = -h / 2 + h * j / ny;
        lines.push(seg(V3(-w / 2, ly, sz * (d / 2 + e)), V3(w / 2, ly, sz * (d / 2 + e)))); }
    }
    for (const sx of [-1, 1]) {
      for (let i = 0; i <= nz; i++) { const lz = -d / 2 + d * i / nz;
        lines.push(seg(V3(sx * (w / 2 + e), -h / 2, lz), V3(sx * (w / 2 + e), h / 2, lz))); }
      for (let j = 0; j <= ny; j++) { const ly = -h / 2 + h * j / ny;
        lines.push(seg(V3(sx * (w / 2 + e), ly, -d / 2), V3(sx * (w / 2 + e), ly, d / 2))); }
    }
    for (const sy of [-1, 1]) {
      for (let i = 0; i <= nx; i++) { const lx = -w / 2 + w * i / nx;
        lines.push(seg(V3(lx, sy * (h / 2 + e), -d / 2), V3(lx, sy * (h / 2 + e), d / 2))); }
      for (let i = 0; i <= nz; i++) { const lz = -d / 2 + d * i / nz;
        lines.push(seg(V3(-w / 2, sy * (h / 2 + e), lz), V3(w / 2, sy * (h / 2 + e), lz))); }
    }
    clayLines(lines, m);
    return m;
  }
  // Cylinder (axis Y before caller rotates it) with ring + longitudinal loops.
  function clayCyl(name, r, h, x, y, z, mat) {
    const m = BABYLON.MeshBuilder.CreateCylinder(name,
      { height: h, diameter: r * 2, tessellation: VEHICLE_SMOOTH.cylTessellation }, scene);
    m.position.set(x, y, z); m.material = mat || clay; m.parent = root;
    const lines = [];
    for (const ly of [-h / 2, 0, h / 2]) {
      const ring = [];
      for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2;
        ring.push(V3(Math.cos(a) * (r + 0.006), ly, Math.sin(a) * (r + 0.006))); }
      lines.push(ring);
    }
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2;
      lines.push(seg(V3(Math.cos(a) * (r + 0.006), -h / 2, Math.sin(a) * (r + 0.006)),
                     V3(Math.cos(a) * (r + 0.006), h / 2, Math.sin(a) * (r + 0.006)))); }
    clayLines(lines, m);
    return m;
  }
  // Flat polygon panel (windows, wheel wells) with a light-gray border loop.
  function clayPoly(name, pts, mat) {
    const pos = [], idx = [];
    pts.forEach(p => pos.push(p.x, p.y, p.z));
    for (let i = 1; i < pts.length - 1; i++) idx.push(0, i, i + 1);
    const normals = [];
    BABYLON.VertexData.ComputeNormals(pos, idx, normals);
    const vd = new BABYLON.VertexData();
    vd.positions = pos; vd.indices = idx; vd.normals = normals;
    const m = new BABYLON.Mesh(name, scene);
    vd.applyToMesh(m); m.material = mat; m.parent = root;
    clayLines(rectLines(pts));
    return m;
  }
  // Smooth loft: raw sections [z, halfWidth, yBottom, yTop, topScale?],
  // subdivided so transverse loops land every ~step metres like clean topology.
  const PROFILE = [[-0.72,0],[-0.94,0.03],[-1,0.16],[-1,0.55],[-0.99,0.82],[-0.93,0.94],
    [-0.78,1],[-0.52,1.015],[-0.26,1.02],[0,1.02],[0.26,1.02],[0.52,1.015],[0.78,1],
    [0.93,0.94],[0.99,0.82],[1,0.55],[1,0.16],[0.94,0.03],[0.72,0],[0.36,0],[0,0],[-0.36,0]];
  function clayLoft(name, raw, step) {
    const secs = [];
    for (let i = 0; i < raw.length - 1; i++) {
      const a = raw[i], b = raw[i + 1];
      const n = Math.max(1, Math.ceil(Math.abs(b[0] - a[0]) / step));
      for (let j = 0; j < n; j++) { const t = j / n;
        secs.push(a.map((v, k) => v + ((b[k] === undefined ? 1 : b[k]) - (v === undefined ? 1 : v)) * t)); }
    }
    secs.push(raw[raw.length - 1]);
    const ringPts = s => PROFILE.map(([u, v]) => {
      let uu = u;
      const ts = s[4] === undefined ? 1 : s[4];
      if (v > 0.75) uu *= 1 - Math.min(1, (v - 0.75) / 0.27) * (1 - ts);
      return V3(uu * s[1], s[2] + v * (s[3] - s[2]), s[0]);
    });
    const rings = secs.map(ringPts), P = PROFILE.length;
    const pos = [], idx = [];
    rings.forEach(r => r.forEach(p => pos.push(p.x, p.y, p.z)));
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < P; j++) {
      const k = (j + 1) % P, a = i * P + j, b = i * P + k, c = (i + 1) * P + k, d = (i + 1) * P + j;
      idx.push(a, c, b, a, d, c);
    }
    // End caps (fan to centroid) — clay only, loops stay quad-clean.
    [0, rings.length - 1].forEach((ri, capI) => {
      const c = rings[ri].reduce((acc, p) => acc.add(p), V3(0, 0, 0)).scale(1 / P);
      const ci = pos.length / 3; pos.push(c.x, c.y, c.z);
      for (let j = 0; j < P; j++) { const k = (j + 1) % P;
        if (capI === 0) idx.push(ci, ri * P + j, ri * P + k);
        else idx.push(ci, ri * P + k, ri * P + j); }
    });
    const normals = [];
    BABYLON.VertexData.ComputeNormals(pos, idx, normals);
    const vd = new BABYLON.VertexData();
    vd.positions = pos; vd.indices = idx; vd.normals = normals;
    const m = new BABYLON.Mesh(name, scene);
    vd.applyToMesh(m); m.material = clay; m.parent = root;
    // Quad wireframe: longitudinal lines + transverse loops, offset off surface.
    const off = (p, s) => {
      const cy = (s[2] + s[3]) / 2, dx = p.x, dy = p.y - cy;
      const len = Math.hypot(dx, dy) || 1;
      return V3(p.x + dx / len * 0.009, p.y + dy / len * 0.009, p.z);
    };
    const lines = [];
    for (let j = 0; j < P; j++)
      lines.push(rings.map((r, i) => off(r[j], secs[i])));
    rings.forEach((r, i) => lines.push(r.map(p => off(p, secs[i])).concat([off(r[0], secs[i])])));
    clayLines(lines);
    return m;
  }
  // Lower body: pickup nose/bed, or Corvette low long nose + rear haunches/deck.
  clayLoft(corvette ? 'corvetteLowerBody' : 'clayLowerBody', corvette ? [
    [2.92,0.72,0.24,0.52],[2.84,0.94,0.18,0.60],[2.62,1.03,0.16,0.68],
    [2.25,1.07,0.15,0.74],[1.80,1.08,0.15,0.78],[1.25,1.05,0.15,0.80],
    [0.55,1.03,0.15,0.81],[-0.15,1.04,0.15,0.82],[-0.85,1.07,0.15,0.84],
    [-1.45,1.10,0.15,0.86],[-2.05,1.11,0.16,0.87],[-2.55,1.08,0.18,0.86],
    [-2.84,1.00,0.22,0.84],[-2.92,0.90,0.28,0.80]] : [
    [2.78,0.92,0.42,0.92],[2.72,1.02,0.34,1.02],[2.55,1.07,0.30,1.12],
    [2.30,1.09,0.28,1.18],[1.90,1.10,0.27,1.22],[1.55,1.10,0.27,1.25],
    [1.20,1.09,0.27,1.24],[0.60,1.09,0.27,1.24],[0.00,1.09,0.27,1.24],
    [-0.45,1.09,0.27,1.24],[-0.58,1.09,0.27,0.88],[-1.20,1.10,0.27,0.88],
    [-1.90,1.11,0.27,0.88],[-2.55,1.09,0.27,0.88],[-2.72,1.05,0.32,0.92],
    [-2.78,0.98,0.40,0.90]], VEHICLE_SMOOTH.loftStep);
  // Cab: crew cab, or Corvette low canopy + fastback rear glass slope.
  clayLoft(corvette ? 'corvetteCanopy' : 'clayCab', corvette ? [
    [1.18,0.82,0.72,0.84,0.94],[0.88,0.90,0.72,1.05,0.88],
    [0.48,0.94,0.72,1.20,0.84],[0.05,0.95,0.72,1.24,0.83],
    [-0.45,0.94,0.72,1.22,0.84],[-0.95,0.90,0.72,1.10,0.88],
    [-1.45,0.84,0.72,0.94,0.94],[-1.85,0.76,0.72,0.86,0.98]] : [
    [1.48,0.94,1.16,1.32,0.96],[1.28,0.98,1.16,1.68,0.90],[1.06,1.00,1.16,1.94,0.84],
    [0.82,1.01,1.16,1.98,0.82],[0.30,1.02,1.16,1.99,0.82],[-0.25,1.02,1.16,1.99,0.82],
    [-0.57,1.01,1.16,1.97,0.82],[-0.68,0.99,1.16,1.90,0.85]], VEHICLE_SMOOTH.loftStep);
  // Recessed window panels + frames.
  if (corvette) {
    for (const side of [-1, 1]) {
      const x = side * 0.965;
      clayPoly('corvetteSideGlass', [V3(x,0.84,0.82),V3(x,1.13,0.38),V3(x,1.16,-0.42),V3(x,0.86,-0.92)], clayGlass);
      const xi = side * 0.972;
      clayLines(rectLines([V3(xi,0.90,0.68),V3(xi,1.09,0.34),V3(xi,1.11,-0.36),V3(xi,0.91,-0.76)]));
      // Side intake scoop behind door (mid-engine Corvette cue), black recess.
      clayBox('corvetteSideIntake', 0.06, 0.30, 0.72, side * 1.075, 0.62, -0.78, clayDark, true);
      clayBox('corvetteMirror', 0.09, 0.16, 0.28, side * 1.13, 0.94, 0.72, clay, true);
      clayBox('corvetteDoorHandle', 0.05, 0.045, 0.24, side * 1.055, 0.74, -0.28, clayDark, false);
      clayLines(rectLines([V3(side*1.055,0.28,0.92),V3(side*1.055,0.78,0.92),
        V3(side*1.055,0.80,-0.42),V3(side*1.055,0.28,-0.42)]));
    }
    clayPoly('corvetteWindshield', [V3(-0.76,0.82,1.10),V3(0.76,0.82,1.10),V3(0.68,1.20,0.42),V3(-0.68,1.20,0.42)], clayGlass);
    clayLines([-0.38, 0, 0.38].map(x => seg(V3(x, 0.83, 1.105), V3(x * 0.9, 1.19, 0.43))));
    clayPoly('corvetteRearGlass', [V3(-0.66,1.18,-0.55),V3(0.66,1.18,-0.55),V3(0.72,0.88,-1.72),V3(-0.72,0.88,-1.72)], clayGlass);
    // Front intake + angular headlights, rear lights, spoiler, quad exhaust.
    clayBox('corvetteFrontIntake', 1.55, 0.24, 0.10, 0, 0.38, 2.90, clayDark, true);
    clayBox('corvetteSplitter', 1.95, 0.07, 0.34, 0, 0.20, 2.82, clayDark, true);
    for (const side of [-1, 1]) {
      const hl = clayBox('corvetteHeadlight', 0.58, 0.13, 0.10, side * 0.62, 0.66, 2.76, clayLight, true);
      hl.rotation.y = -side * 0.22;
      clayBox('corvetteTaillight', 0.62, 0.14, 0.09, side * 0.55, 0.72, -2.91, clayDark, true);
      clayBox('corvetteSpoilerPost', 0.09, 0.20, 0.28, side * 0.72, 0.94, -2.72, clay, false);
      for (const dx of [0.18, 0.42]) {
        const ex = clayCyl('corvetteExhaust', 0.055, 0.26, side * dx, 0.30, -2.98, clayLight);
        ex.rotation.x = Math.PI / 2;
      }
    }
    const spoiler = clayBox('corvetteSpoiler', 1.82, 0.06, 0.34, 0, 1.00, -2.80, clay, true);
    spoiler.rotation.x = -0.10;
    clayLines([seg(V3(-0.62,0.80,2.45),V3(-0.55,0.83,1.15)), seg(V3(0.62,0.80,2.45),V3(0.55,0.83,1.15)),
               seg(V3(-0.62,0.80,2.45),V3(0.62,0.80,2.45))]); // hood loops
  } else {
    // Recessed window panels + frames (front/rear side glass, windshield, rear glass).
    for (const side of [-1, 1]) {
      const x = side * 1.028;
      clayPoly('clayWindowF', [V3(x,1.32,1.20),V3(x,1.86,0.98),V3(x,1.88,0.37),V3(x,1.32,0.33)], clayGlass);
      clayPoly('clayWindowR', [V3(x,1.32,0.17),V3(x,1.88,0.17),V3(x,1.88,-0.49),V3(x,1.32,-0.53)], clayGlass);
      const xi = side * 1.034; // inner frame loop
      clayLines(rectLines([V3(xi,1.38,1.12),V3(xi,1.80,0.96),V3(xi,1.82,0.43),V3(xi,1.38,0.39)]));
      clayLines(rectLines([V3(xi,1.38,0.11),V3(xi,1.82,0.11),V3(xi,1.82,-0.43),V3(xi,1.38,-0.47)]));
    }
    clayPoly('clayWindshield', [V3(-0.88,1.33,1.42),V3(0.88,1.33,1.42),V3(0.79,1.93,1.00),V3(-0.79,1.93,1.00)], clayGlass);
    clayLines([-0.44, 0, 0.44].map(x =>
      seg(V3(x, 1.34, 1.425), V3(x * 0.92, 1.92, 1.005))));
    clayPoly('clayRearGlass', [V3(-0.80,1.36,-0.69),V3(0.80,1.36,-0.69),V3(0.78,1.85,-0.69),V3(-0.78,1.85,-0.69)], clayGlass);
    clayLines([-0.4, 0, 0.4].map(x => seg(V3(x, 1.37, -0.698), V3(x, 1.84, -0.698))));
  }
  if (!corvette) {
    // Open bed: side walls + rail caps, front wall, tailgate, ribbed floor, wheel tubs.
    for (const side of [-1, 1]) {
      clayBox('bedWall', 0.12, 0.44, 2.00, side * 1.03, 1.06, -1.70, clay, true);
      clayBox('bedRail', 0.20, 0.07, 2.06, side * 1.03, 1.30, -1.70, clay, true);
      const tub = clayCyl('bedWheelTub', 0.30, 0.95, side * 0.78, 0.84, -1.80, clay);
      tub.rotation.x = Math.PI / 2;
    }
    clayBox('bedFrontWall', 2.02, 0.44, 0.12, 0, 1.06, -0.76, clay, true);
    clayBox('tailgate', 2.10, 0.48, 0.12, 0, 1.04, -2.70, clay, true);
    clayBox('bedFloor', 1.96, 0.08, 1.98, 0, 0.88, -1.71, clayDark, true);
    clayBox('tailgateHandle', 0.42, 0.09, 0.06, 0, 1.18, -2.78, clayDark, false);
    // Front fascia: recessed grille + bars, headlights, bumper, tubular push bar.
    clayBox(silverado ? 'silveradoBlackGrille' : 'clayGrille',
      silverado ? 1.52 : 1.16, silverado ? 0.58 : 0.44, 0.12, 0, 0.82, 2.80, clayDark, true);
    [0.64, 0.76, 0.88, 1.00].forEach(y => clayBox('grilleBar',
      silverado ? 1.44 : 1.10, 0.045, 0.05, 0, y, 2.87, clayDark, false));
    if (silverado) { // gold bowtie-style emblem + hood scoop + black bumper like photo
      const gold = new BABYLON.StandardMaterial('silveradoGoldEmblem', scene);
      gold.diffuseColor = new BABYLON.Color3(0.85, 0.62, 0.15);
      gold.specularColor = new BABYLON.Color3(0.5, 0.4, 0.1); gold.backFaceCulling = false;
      clayPoly('silveradoGoldEmblem', [V3(-0.22,0.82,2.90),V3(-0.07,0.90,2.90),
        V3(0.07,0.90,2.90),V3(0.22,0.82,2.90),V3(0.07,0.74,2.90),V3(-0.07,0.74,2.90)], gold);
      clayBox('silveradoHoodScoop', 0.72, 0.07, 0.55, 0, 1.27, 2.05, clayDark, true);
      clayBox('silveradoHoodVent', 0.58, 0.04, 0.34, 0, 1.31, 2.05, clayDark, true);
    }
    for (const side of [-1, 1]) {
      clayBox(silverado ? 'silveradoSplitHeadlight' : 'clayHeadlight', 0.52,
        silverado ? 0.16 : 0.30, 0.10, side * 0.79, silverado ? 1.02 : 0.90, 2.77, clayLight, true);
      if (silverado) clayBox('silveradoLowerHeadlight', 0.40, 0.30, 0.10, side * 0.82, 0.72, 2.78, clayLight, true);
      clayBox('clayTaillight', 0.34, 0.44, 0.09, side * 0.88, 0.98, -2.78, clayDark, true);
      if (!silverado) {
        const post = clayCyl('pushBarPost', 0.055, 0.98, side * 0.56, 0.68, 3.04, clay);
        const ret = clayCyl('pushBarReturn', 0.05, 0.34, side * 0.72, 0.90, 2.90, clay);
        ret.rotation.x = Math.PI / 2;
      }
      clayBox(silverado ? 'silveradoTowMirror' : 'clayMirror', silverado ? 0.16 : 0.10,
        silverado ? 0.42 : 0.26, silverado ? 0.30 : 0.34, side * (silverado ? 1.30 : 1.22), 1.52, 1.17,
        silverado ? clayDark : clay, true);
      clayBox('mirrorArm', 0.24, 0.06, 0.08, side * 1.09, 1.46, 1.17, clay, false);
      clayBox('sideStep', 0.20, 0.09, 1.95, side * 1.13, 0.36, 0.30, clay, true);
      clayBox('doorHandleF', 0.06, 0.06, 0.32, side * 1.11, 1.08, 0.47, clayDark, false);
      clayBox('doorHandleR', 0.06, 0.06, 0.32, side * 1.11, 1.08, -0.39, clayDark, false);
    }
    clayBox(silverado ? 'silveradoBlackBumper' : 'frontBumper', 2.18, silverado ? 0.42 : 0.34, 0.26, 0, 0.42, 2.80, silverado ? clayDark : clay, true);
    clayBox('rearBumper', 2.18, 0.30, 0.24, 0, 0.46, -2.84, clay, true);
    if (!silverado) [0.44, 0.90].forEach(y => {
      const bar = clayCyl('pushBar', 0.05, 1.48, 0, y, 3.04, clay);
      bar.rotation.z = Math.PI / 2;
    });
    // Segmented lightbar (black clay, segment loops) + antenna fin.
    if (!silverado) {
      clayBox('lightbarBase', 1.52, 0.08, 0.42, 0, 2.04, 0.30, clayDark, true);
      for (let i = 0; i < 8; i++)
        clayBox('lightbarSeg', 0.165, 0.13, 0.36, -0.66 + i * 0.189, 2.145, 0.30, clayLight, false);
    } else { // bed side step + black wheel-arch trim like 2500HD photo
      for (const side of [-1, 1]) {
        clayBox('silveradoBedStep', 0.10, 0.30, 0.55, side * 1.10, 0.62, -2.28, clayDark, true);
        clayBox('silveradoDoorBadge', 0.04, 0.07, 0.34, side * 1.11, 0.88, 0.72, clayDark, false);
        clayBox('silverado4x4Badge', 0.04, 0.10, 0.34, side * 1.11, 1.12, -2.42, clayDark, false);
      }
    }
    const fin = silverado ? null : clayCyl('antennaFin', 0.055, 0.14, 0, 2.05, -0.43, clay);
    if (fin) fin.scaling.z = 2.2;
    // Door seams, side crease (broken at wheel arches), hood + roof panel loops.
    for (const side of [-1, 1]) {
      const x = side * 1.104;
      clayLines(rectLines([V3(x,0.40,1.17),V3(x,1.22,1.17),V3(x,1.22,0.27),V3(x,0.40,0.27)]));
      clayLines(rectLines([V3(x,0.40,0.17),V3(x,1.22,0.17),V3(x,1.22,-0.59),V3(x,0.40,-0.59)]));
      clayLines([seg(V3(x,1.02,2.45),V3(x,1.02,1.42)), seg(V3(x,1.02,1.10),V3(x,1.02,-1.10)),
                 seg(V3(x,1.02,-2.48),V3(x,1.02,-2.62)), seg(V3(x,0.58,1.10),V3(x,0.58,-1.10))]);
    }
    clayLines([seg(V3(-0.72,1.285,1.33),V3(-0.72,1.17,2.52)), seg(V3(0.72,1.285,1.33),V3(0.72,1.17,2.52)),
               seg(V3(-0.72,1.17,2.52),V3(0.72,1.17,2.52))]);
    clayLines(rectLines([V3(-0.74,2.035,0.73),V3(0.74,2.035,0.73),V3(0.74,2.035,-0.53),V3(-0.74,2.035,-0.53)]));
    // Fuel door loop on the left bed side.
    const fuel = [];
    for (let i = 0; i <= 20; i++) { const a = i / 20 * Math.PI * 2;
      fuel.push(V3(-1.104, 1.02 + Math.sin(a) * 0.13, -1.05 + Math.cos(a) * 0.13)); }
    clayLines([fuel]);
  }
  // Wheels: torus tire, separated spokes, hub, brake disc, arch well + flare.
  function clayWheel(side, z, scale = 1, wy = 0.46) {
    const g = new BABYLON.TransformNode('clayWheel', scene);
    g.position.set(side * 1.00, wy, z); g.scaling.setAll(scale); g.parent = root;
    const tire = BABYLON.MeshBuilder.CreateTorus('clayTire',
      { diameter: 0.62, thickness: 0.30, tessellation: VEHICLE_SMOOTH.torusTessellation }, scene);
    tire.rotation.z = Math.PI / 2; tire.material = clayDark; tire.parent = g;
    const disc = clayCyl('clayBrakeDisc', 0.20, 0.06, 0, 0, 0, clay);
    disc.parent = g; disc.position.set(-side * 0.06, 0, 0); disc.rotation.z = Math.PI / 2;
    for (let i = 0; i < 3; i++) { // 3 diameter bars = 6 separated spokes
      const spoke = clayBox(silverado ? 'silveradoSteelWheel' : 'claySpoke', 0.30, 0.54, 0.14, 0, 0, 0, silverado ? clayLight : clay, false);
      spoke.parent = g; spoke.position.set(side * 0.03, 0, 0); spoke.rotation.x = i * Math.PI / 3;
    }
    const rimRing = BABYLON.MeshBuilder.CreateTorus('clayRimRing',
      { diameter: 0.54, thickness: 0.07, tessellation: VEHICLE_SMOOTH.torusTessellation }, scene);
    rimRing.rotation.z = Math.PI / 2; rimRing.position.x = side * 0.10;
    rimRing.material = clay; rimRing.parent = g;
    const hub = clayCyl('clayHub', 0.10, 0.36, 0, 0, 0, clay);
    hub.parent = g; hub.position.set(side * 0.03, 0, 0); hub.rotation.z = Math.PI / 2;
    const lines = [];
    for (const r of [0.46, 0.375, 0.28]) {
      const ring = [];
      for (let i = 0; i <= 36; i++) { const a = i / 36 * Math.PI * 2;
        ring.push(V3(side * 0.165, Math.sin(a) * r, Math.cos(a) * r)); }
      lines.push(ring);
    }
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; // tread loops
      lines.push(seg(V3(-0.155, Math.sin(a) * 0.465, Math.cos(a) * 0.465),
                     V3(0.155, Math.sin(a) * 0.465, Math.cos(a) * 0.465))); }
    clayLines(lines, g);
    // Wheel well (dark recess) + fender flare arc on the body side.
    const well = [V3(side * 1.098, wy - 0.22 * scale, z - 0.58 * scale)];
    for (let i = 0; i <= 16; i++) { const a = Math.PI - i / 16 * Math.PI;
      well.push(V3(side * 1.098, wy + Math.sin(a) * 0.58 * scale, z + Math.cos(a) * 0.58 * scale)); }
    well.push(V3(side * 1.098, wy - 0.22 * scale, z + 0.58 * scale));
    clayPoly('clayWheelWell', well, clayDark);
    const arc = [];
    for (let i = 0; i <= 18; i++) { const a = -0.12 + i / 18 * (Math.PI + 0.24);
      arc.push(V3(side * 1.115, wy + Math.sin(a) * 0.61 * scale, z + Math.cos(a) * 0.61 * scale)); }
    const flare = BABYLON.MeshBuilder.CreateTube('clayFenderFlare',
      { path: arc, radius: 0.045, tessellation: VEHICLE_SMOOTH.tubeTessellation }, scene);
    flare.material = clay; flare.parent = root;
    clayLines([arc.map(p => V3(p.x + side * 0.05, p.y, p.z))]);
  }
  for (const side of [-1, 1]) {
    if (corvette) { clayWheel(side, 1.88, 0.92, 0.42); clayWheel(side, -1.88, 1.00, 0.46); }
    else { clayWheel(side, 1.78); clayWheel(side, -1.80); }
  }
  if (!corvette) {
    const exh = clayCyl('clayExhaust', 0.065, 0.34, 0.72, 0.28, -2.92, clayDark);
    exh.rotation.x = Math.PI / 2;
  }
  // Drag to orbit, scroll to zoom (orthographic scale).
  let dragging = false, px = 0, py = 0;
  const clayPointers = new Map(); let pinchDist = 0;
  canvas.addEventListener('pointerdown', e => { dragging = true; px = e.clientX; py = e.clientY;
    clayPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (clayPointers.size === 2) { const [a, b] = [...clayPointers.values()];
      pinchDist = Math.hypot(a.x - b.x, a.y - b.y); }
    canvas.style.cursor = 'grabbing'; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (!dragging) return;
    if (clayPointers.has(e.pointerId)) clayPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (clayPointers.size === 2) { // pinch to zoom on phone/tablet
      const [a, b] = [...clayPointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDist > 0 && d > 0)
        clayCam.zoom = Math.max(0.55, Math.min(2.6, clayCam.zoom * d / pinchDist));
      pinchDist = d; px = e.clientX; py = e.clientY; return; }
    clayCam.az -= (e.clientX - px) * 0.006;
    clayCam.el = Math.max(0.06, Math.min(1.25, clayCam.el + (e.clientY - py) * 0.005));
    px = e.clientX; py = e.clientY; });
  const clayUp = e => { clayPointers.delete(e.pointerId); pinchDist = 0;
    if (!clayPointers.size) { dragging = false; canvas.style.cursor = 'grab'; } };
  canvas.addEventListener('pointerup', clayUp);
  canvas.addEventListener('pointercancel', clayUp);
  canvas.addEventListener('wheel', e => { e.preventDefault();
    clayCam.zoom = Math.max(0.55, Math.min(2.6, clayCam.zoom * (e.deltaY < 0 ? 1.1 : 0.9))); },
    { passive: false });
  ['menu','over','motorpool','serverDetail','allServers','teamMenu','createServer','hud','dispatch','minimap','speedo','touch','toast','prompt','resolve']
    .forEach(id => { const el = $(id); if (el) el.classList.add('hidden'); });
  const badge = document.getElementById('showcaseBadge');
  if (badge) { badge.textContent = silverado ? '● SILVERADO 2500HD — white crew cab · black grille · drag to orbit' : '● CLAY WIREFRAME — ' + (corvette ? 'Corvette' : 'Pickup') + ' · drag to orbit · pinch/scroll to zoom';
    badge.classList.remove('hidden'); }
  window.__patrolClay = { root, wireLoops };
  window.__patrolReady = true;
}
// ---------- Black clay + wireframe tactical rifle showcase (?clay=gun) ----------
// Blender-viewport style: matte BLACK clay weapons (all 12), crisp thin
// LIGHT-GRAY quad edge loops so the wireframe stays visible on black, flat
// #333333 background, no table/
// floor/sky/reflections/shadows, orthographic side 3/4. Procedural Babylon.js
// hard-surface parts (extruded stock/magazine/grip, receivers, rail slots,
// barrel) — not a Blender-exported or scanned model.
function clayGunShowcase() {
  scene.meshes.slice().forEach(m => m.setEnabled(false));
  scene.lights.slice().forEach(l => l.setEnabled(l === hemi || l === sun));
  try { if (window.__patrolPipeline) window.__patrolPipeline.dispose(); } catch (e) {}
  try { if (window.__patrolSSAO) window.__patrolSSAO.dispose(); } catch (e) {}
  scene.clearColor = new BABYLON.Color4(0.2, 0.2, 0.2, 1); // #333333
  scene.fogMode = BABYLON.Scene.FOGMODE_NONE;
  scene.shadowsEnabled = false;
  scene.environmentIntensity = 0;
  scene.imageProcessingConfiguration.toneMappingEnabled = false;
  scene.imageProcessingConfiguration.exposure = 1;
  scene.imageProcessingConfiguration.contrast = 1;
  scene.ambientColor = new BABYLON.Color3(0.15, 0.15, 0.15);
  hemi.intensity = 0.92; hemi.diffuse = new BABYLON.Color3(1, 1, 1);
  hemi.groundColor = new BABYLON.Color3(0.34, 0.34, 0.34);
  sun.intensity = 0.95; sun.diffuse = new BABYLON.Color3(1, 1, 1);
  sun.direction = new BABYLON.Vector3(0.45, -1, -0.35);
  document.body.style.background = '#333333';
  document.title = 'Patrol Sim — Clay Wireframe ' + clayWeapon.name;
  camera.mode = BABYLON.Camera.ORTHOGRAPHIC_CAMERA;
  canvas.style.cursor = 'grab';

  const V3 = (x, y, z) => new BABYLON.Vector3(x, y, z);
  const clayMat = (name, g) => {
    const m = new BABYLON.StandardMaterial(name, scene);
    m.diffuseColor = new BABYLON.Color3(g, g, g * 1.01);
    m.specularColor = new BABYLON.Color3(0.22, 0.22, 0.22); // soft sheen reads form on black
    m.backFaceCulling = false;
    return m;
  };
  const BLACK_CLAY = { body: 0.075, dark: 0.028, light: 0.16, wire: 0.80 };
  const clay = clayMat('rifleClayBody', BLACK_CLAY.body);      // matte black clay
  const clayDark = clayMat('rifleClayDark', BLACK_CLAY.dark);  // recesses: slots, port, wells
  const clayLight = clayMat('rifleClayLight', BLACK_CLAY.light); // black accents, still black
  const root = new BABYLON.TransformNode('clayWeapon', scene);
  let wireLoops = 0;
  function clayLines(lines, parent) {
    wireLoops += lines.length;
    const ls = BABYLON.MeshBuilder.CreateLineSystem('rifleClayWire', { lines }, scene);
    ls.color = new BABYLON.Color3(BLACK_CLAY.wire, BLACK_CLAY.wire, BLACK_CLAY.wire); // light-gray loops visible on black
    ls.parent = parent || root; ls.isPickable = false;
    return ls;
  }
  const seg = (a, b) => [a, b];
  // SMOOTH clay primitives (all 12 weapons): subdivided rounded boxes,
  // beveled cylinders, Chaikin-smoothed extrusions — smooth-shaded normals,
  // beveled edges, finer quad loops. No sharp box/cylinder primitives.
  const SMOOTH = { boxStep: 0.09, cylTessellation: 64, sphereSegments: 48,
    torusTessellation: 64, tubeTessellation: 32, chaikinIterations: 2 };
  function smoothMesh(name, pos, idx, normals, mat) {
    const vd = new BABYLON.VertexData();
    vd.positions = pos; vd.indices = idx; vd.normals = normals;
    const m = new BABYLON.Mesh(name, scene);
    vd.applyToMesh(m); m.material = mat || clay; m.parent = root;
    return m;
  }
  // Rounded box: subdivided cube faces projected onto a rounded-box surface
  // (clamp to inner box + radius), smooth normals, quad loops follow bevel.
  function rBox(name, w, h, d, x, y, z, mat, step) {
    const half = [w / 2, h / 2, d / 2];
    const r = Math.min(half[0], half[1], half[2]) * 0.42;
    const inner = half.map(v => Math.max(0.001, v - r));
    const roundPt = (px, py, pz) => {
      const p = [px, py, pz];
      const q = p.map((v, i) => Math.max(-inner[i], Math.min(inner[i], v)));
      const diff = p.map((v, i) => v - q[i]);
      const len = Math.hypot(diff[0], diff[1], diff[2]) || 1;
      const n = diff.map(v => v / len);
      return { p: q.map((v, i) => v + n[i] * r), n };
    };
    const axisVals = (axis) => {
      const n = Math.max(4, Math.min(30, Math.round(half[axis] * 2 / SMOOTH.boxStep)));
      const vals = new Set();
      for (let i = 0; i <= n; i++) vals.add(-half[axis] + half[axis] * 2 * i / n);
      vals.add(-inner[axis]); vals.add(inner[axis]); // bevel start lines
      return [...vals].sort((a, b) => a - b);
    };
    const vals = [axisVals(0), axisVals(1), axisVals(2)];
    // faces: [fixedAxis, sign, uAxis, vAxis] with u x v = outward normal
    const faces = [[2,1,0,1],[2,-1,1,0],[0,1,1,2],[0,-1,2,1],[1,1,2,0],[1,-1,0,2]];
    const pos = [], nor = [], idx = [];
    for (const [fa, sign, ua, va] of faces) {
      const base = pos.length / 3, us = vals[ua], vs = vals[va];
      for (const vv of vs) for (const uu of us) {
        const c = [0, 0, 0]; c[fa] = sign * half[fa]; c[ua] = uu; c[va] = vv;
        const { p, n } = roundPt(c[0], c[1], c[2]);
        pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]);
      }
      for (let j = 0; j < vs.length - 1; j++) for (let i = 0; i < us.length - 1; i++) {
        const a = base + j * us.length + i, b = a + 1, c2 = a + us.length, d2 = c2 + 1;
        idx.push(a, b, d2, a, d2, c2);
      }
    }
    const m = smoothMesh(name, pos, idx, nor, mat);
    m.position.set(x, y, z);
    // Finer quad loops, sampled along the rounded surface (offset on normal).
    const sStep = (step || 0.24) * 0.72, e = 0.005, lines = [];
    const wireLine = (a, b) => {
      const pts = [], N = 24;
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const { p, n } = roundPt(a[0] + (b[0] - a[0]) * t,
          a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
        pts.push(V3(p[0] + n[0] * e, p[1] + n[1] * e, p[2] + n[2] * e));
      }
      lines.push(pts);
    };
    const cnt = (len) => Math.max(1, Math.min(22, Math.round(len / sStep)));
    const nx = cnt(w), ny = cnt(h), nz = cnt(d);
    for (const sz of [-1, 1]) {
      for (let i = 0; i <= nx; i++) { const lx = -w / 2 + w * i / nx;
        wireLine([lx, -h / 2, sz * d / 2], [lx, h / 2, sz * d / 2]); }
      for (let j = 0; j <= ny; j++) { const ly = -h / 2 + h * j / ny;
        wireLine([-w / 2, ly, sz * d / 2], [w / 2, ly, sz * d / 2]); }
    }
    for (const sx of [-1, 1]) {
      for (let i = 0; i <= nz; i++) { const lz = -d / 2 + d * i / nz;
        wireLine([sx * w / 2, -h / 2, lz], [sx * w / 2, h / 2, lz]); }
      for (let j = 0; j <= ny; j++) { const ly = -h / 2 + h * j / ny;
        wireLine([sx * w / 2, ly, -d / 2], [sx * w / 2, ly, d / 2]); }
    }
    for (const sy of [-1, 1]) {
      for (let i = 0; i <= nx; i++) { const lx = -w / 2 + w * i / nx;
        wireLine([lx, sy * h / 2, -d / 2], [lx, sy * h / 2, d / 2]); }
      for (let i = 0; i <= nz; i++) { const lz = -d / 2 + d * i / nz;
        wireLine([-w / 2, sy * h / 2, lz], [w / 2, sy * h / 2, lz]); }
    }
    clayLines(lines, m);
    return m;
  }
  // Beveled cylinder along x/y/z: lathe profile with rounded cap edges,
  // 64 tessellation, smooth normals, radial + longitudinal loops.
  function rCyl(name, r, len, x, y, z, axis, mat) {
    const tess = SMOOTH.cylTessellation;
    const bev = Math.min(r * 0.5, len * 0.3);
    const prof = [[0, -len / 2]]; // [radius, y] cap centre -> side -> cap
    for (let i = 0; i <= 6; i++) { const t = i / 6 * Math.PI / 2;
      prof.push([(r - bev) + bev * Math.sin(t), -len / 2 + bev - bev * Math.cos(t)]); }
    const sideN = Math.max(2, Math.min(16, Math.round(len / 0.1)));
    for (let i = 1; i < sideN; i++)
      prof.push([r, -len / 2 + bev + (len - 2 * bev) * i / sideN]);
    for (let i = 0; i <= 6; i++) { const t = i / 6 * Math.PI / 2;
      prof.push([(r - bev) + bev * Math.cos(t), len / 2 - bev + bev * Math.sin(t)]); }
    prof.push([0, len / 2]);
    const pos = [], nor = [], idx = [];
    prof.forEach(([pr, py], j) => {
      const [qr, qy] = prof[Math.min(j + 1, prof.length - 1)];
      const [wr, wy] = prof[Math.max(j - 1, 0)];
      let tr = qr - wr, ty = qy - wy; const tl = Math.hypot(tr, ty) || 1;
      tr /= tl; ty /= tl;
      const nr = ty, ny = -tr; // outward profile normal
      for (let i = 0; i <= tess; i++) { const a = i / tess * Math.PI * 2;
        pos.push(Math.cos(a) * pr, py, Math.sin(a) * pr);
        nor.push(Math.cos(a) * nr, ny, Math.sin(a) * nr); }
    });
    for (let j = 0; j < prof.length - 1; j++)
      for (let i = 0; i < tess; i++) {
        const a = j * (tess + 1) + i, b = a + 1, c = a + tess + 1, d2 = c + 1;
        idx.push(a, c, d2, a, d2, b);
      }
    const m = smoothMesh(name, pos, idx, nor, mat);
    m.position.set(x, y, z);
    if (axis === 'x') m.rotation.z = Math.PI / 2;
    if (axis === 'z') m.rotation.x = Math.PI / 2;
    const lines = [], e = 0.005;
    const rings = Math.max(3, Math.min(14, Math.round(len / 0.12)));
    for (let j = 0; j <= rings; j++) {
      const ly = -len / 2 + bev + (len - 2 * bev) * j / rings, ring = [];
      for (let i = 0; i <= tess; i++) { const a = i / tess * Math.PI * 2;
        ring.push(V3(Math.cos(a) * (r + e), ly, Math.sin(a) * (r + e))); }
      lines.push(ring);
    }
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2;
      lines.push(prof.filter(([pr]) => pr > 0.001).map(([pr, py]) =>
        V3(Math.cos(a) * (pr + e), py, Math.sin(a) * (pr + e)))); }
    clayLines(lines, m);
    return m;
  }
  // Extruded side profile (stock, magazine, grip): Chaikin corner-cutting
  // subdivides + smooths the outline, beveled depth layers, smooth normals.
  function rExtrude(name, rawPts, depth, mat) {
    let pts = rawPts;
    for (let it = 0; it < SMOOTH.chaikinIterations; it++) {
      const out = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        out.push([a[0] * 0.90 + b[0] * 0.10, a[1] * 0.90 + b[1] * 0.10]);
        out.push([a[0] * 0.10 + b[0] * 0.90, a[1] * 0.10 + b[1] * 0.90]);
      }
      pts = out;
    }
    const n = pts.length;
    const cx = pts.reduce((a, p) => a + p[0], 0) / n;
    const cy = pts.reduce((a, p) => a + p[1], 0) / n;
    const maxDist = Math.max(...pts.map(p => Math.hypot(p[0] - cx, p[1] - cy)), 0.001);
    const bev = Math.min(0.05, depth * 0.24);
    const inset = bev * 0.85 / maxDist; // face inset fraction toward centroid
    const layers = [ // [z, insetFactor] beveled edge profile
      [-depth / 2, 1], [-depth / 2 + bev * 0.45, 0.45], [-depth / 2 + bev, 0],
      [depth / 2 - bev, 0], [depth / 2 - bev * 0.45, 0.45], [depth / 2, 1]];
    const layerPt = (p, f) => [cx + (p[0] - cx) * (1 - inset * f),
                               cy + (p[1] - cy) * (1 - inset * f)];
    const pos = [], idx = [];
    layers.forEach(([lz, f]) => pts.forEach(p => {
      const q = layerPt(p, f); pos.push(q[0], q[1], lz); }));
    for (let j = 0; j < layers.length - 1; j++)
      for (let i = 0; i < n; i++) { const k = (i + 1) % n;
        const a = j * n + i, b = j * n + k, c = (j + 1) * n + k, d2 = (j + 1) * n + i;
        idx.push(a, b, c, a, c, d2); }
    const normals = [];
    BABYLON.VertexData.ComputeNormals(pos, idx, normals); // smooth side/bevel
    // Flat caps with own vertices + z normals (fan from first point).
    for (const [lz, f, nz] of [[-depth / 2, 1, -1], [depth / 2, 1, 1]]) {
      const base = pos.length / 3;
      pts.forEach(p => { const q = layerPt(p, f);
        pos.push(q[0], q[1], lz); normals.push(0, 0, nz); });
      for (let i = 1; i < n - 1; i++)
        if (nz > 0) idx.push(base, base + i, base + i + 1);
        else idx.push(base, base + i + 1, base + i);
    }
    const m = smoothMesh(name, pos, idx, normals, mat);
    const lines = [], e = 0.006;
    for (const zz of [-depth / 2 - e, depth / 2 + e])
      for (const sc of [1, 0.86, 0.72, 0.58, 0.44])
        lines.push(pts.map(p => V3(cx + (p[0] - cx) * sc, cy + (p[1] - cy) * sc, zz))
          .concat([V3(cx + (pts[0][0] - cx) * sc, cy + (pts[0][1] - cy) * sc, zz)]));
    for (const zz of [-depth / 2 + bev, depth / 2 - bev]) // bevel loops
      lines.push(pts.map(p => V3(p[0], p[1], zz))
        .concat([V3(pts[0][0], pts[0][1], zz)]));
    pts.forEach((p, i) => { if (i % 2 === 0)
      lines.push(seg(V3(p[0], p[1], -depth / 2 - e), V3(p[0], p[1], depth / 2 + e))); });
    clayLines(lines);
    return m;
  }
  function buildPatrolRifle() {
  const BORE = 0.62; // barrel centreline height

  // ---- Stock: buttstock profile, butt pad, cheek riser, buffer tube ----
  rExtrude('rifleStock', [[-2.62,0.72],[-2.08,0.70],[-1.76,0.57],[-1.84,0.34],
    [-2.10,0.06],[-2.38,-0.28],[-2.62,-0.31]], 0.30);
  const pad = rBox('rifleButtPad', 0.09, 1.06, 0.34, -2.67, 0.20, 0, clayDark, 0.3);
  pad.rotation.z = 0.03;
  const cheek = rBox('rifleCheekRiser', 0.66, 0.09, 0.34, -2.28, 0.75, 0, clay, 0.22);
  cheek.rotation.z = -0.04;
  rBox('rifleStockLever', 0.32, 0.07, 0.08, -2.16, 0.10, 0.17, clayDark, 0.16);
  rCyl('rifleQdSocket', 0.055, 0.36, -2.42, 0.28, 0, 'z', clayDark);
  rCyl('rifleBufferTube', 0.105, 0.72, -1.62, BORE, 0, 'x');
  rCyl('rifleCastleNut', 0.14, 0.10, -1.34, BORE, 0, 'x', clayDark);
  rBox('rifleEndPlate', 0.07, 0.34, 0.30, -1.27, BORE - 0.04, 0, clay, 0.17);

  // ---- Upper receiver: body, ejection port, deflector, forward assist ----
  rBox('rifleUpperReceiver', 1.86, 0.37, 0.34, -0.49, 0.64, 0, clay, 0.23);
  rBox('rifleUpperBevel', 1.86, 0.09, 0.40, -0.49, 0.47, 0, clay, 0.23);
  rBox('rifleEjectionPort', 0.58, 0.19, 0.03, 0.02, 0.67, 0.175, clayDark, 0.19);
  const deflector = rBox('rifleShellDeflector', 0.20, 0.20, 0.10, -0.38, 0.66, 0.20, clay, 0.2);
  deflector.rotation.y = -0.5;
  const fwdAssist = rCyl('rifleForwardAssist', 0.065, 0.24, -0.52, 0.60, 0.22, 'z', clayDark);
  fwdAssist.rotation.y = 0.55;
  rBox('rifleChargingHandle', 0.16, 0.09, 0.52, -1.50, 0.76, 0, clayDark, 0.16);
  rCyl('rifleRearPin', 0.045, 0.40, -1.18, 0.44, 0, 'z', clayDark);
  rCyl('rifleFrontPin', 0.045, 0.40, 0.22, 0.44, 0, 'z', clayDark);

  // ---- Lower receiver: body, magwell, selector, mag release, bolt catch ----
  rBox('rifleLowerReceiver', 1.38, 0.43, 0.32, -0.69, 0.28, 0, clay, 0.23);
  const magwell = rBox('rifleMagwell', 0.56, 0.34, 0.34, -0.24, 0.02, 0, clay, 0.19);
  magwell.rotation.z = -0.10;
  rBox('rifleMagwellLip', 0.62, 0.07, 0.38, -0.22, -0.16, 0, clayDark, 0.2);
  const selector = rCyl('rifleSelector', 0.05, 0.42, -0.98, 0.34, 0, 'z', clayDark);
  const selLever = rBox('rifleSelectorLever', 0.26, 0.06, 0.05, -1.06, 0.30, 0.22, clayDark, 0.13);
  selLever.rotation.z = 0.18;
  rCyl('rifleMagRelease', 0.055, 0.10, -0.18, 0.30, 0.20, 'z', clayDark);
  rBox('rifleBoltCatch', 0.09, 0.24, 0.05, -0.42, 0.38, -0.185, clayDark, 0.12);
  rBox('rifleTriggerGuardTop', 0.62, 0.06, 0.10, -0.40, 0.05, 0, clay, 0.2);

  // ---- Trigger guard (tube arc) + trigger blade ----
  const guardPath = [V3(-0.70,0.06,0),V3(-0.68,-0.16,0),V3(-0.48,-0.26,0),
    V3(-0.24,-0.22,0),V3(-0.12,-0.04,0),V3(-0.10,0.08,0)];
  const guard = BABYLON.MeshBuilder.CreateTube('rifleTriggerGuard',
    { path: guardPath, radius: 0.037, tessellation: SMOOTH.tubeTessellation }, scene);
  guard.material = clay; guard.parent = root;
  clayLines([guardPath.map(p => V3(p.x, p.y, 0.045)),
             guardPath.map(p => V3(p.x, p.y, -0.045))]);
  const trigger = rBox('rifleTrigger', 0.07, 0.30, 0.06, -0.50, -0.06, 0, clayDark, 0.15);
  trigger.rotation.z = 0.28;

  // ---- Pistol grip: extruded raked profile + base plate + texture loops ----
  rExtrude('riflePistolGrip', [[-1.06,0.16],[-0.80,0.12],[-0.86,-0.24],
    [-1.00,-0.66],[-1.26,-0.72],[-1.26,-0.30],[-1.18,0.04]], 0.27);
  const gripBase = rBox('rifleGripBase', 0.38, 0.08, 0.31, -1.12, -0.74, 0, clayDark, 0.19);
  gripBase.rotation.z = 0.18;
  for (const zz of [-0.145, 0.145])
    clayLines([-0.18,-0.34,-0.50].map(y =>
      seg(V3(-1.22, y, zz), V3(-0.92, y + 0.10, zz))));

  // ---- Curved magazine: extruded banana profile + ribs + base plate ----
  rExtrude('rifleMagazine', [[-0.50,0.18],[-0.10,0.12],[-0.02,-0.40],
    [-0.08,-0.92],[-0.26,-1.06],[-0.54,-0.96],[-0.58,-0.40]], 0.26);
  for (const zz of [-0.14, 0.14])
    clayLines([[-0.56,-0.28,-0.04,-0.34],[-0.56,-0.52,-0.04,-0.58],
               [-0.55,-0.76,-0.06,-0.82]].map(([x1,y1,x2,y2]) =>
      seg(V3(x1, y1, zz), V3(x2, y2, zz))));
  const magBase = rBox('rifleMagBase', 0.40, 0.09, 0.32, -0.32, -1.05, 0, clayDark, 0.2);
  magBase.rotation.z = -0.22;

  // ---- Handguard: body, bevel strips, M-LOK slots, side/bottom rails ----
  rBox('rifleHandguard', 1.62, 0.44, 0.42, 1.23, BORE, 0, clay, 0.23);
  for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const bevel = rBox('rifleHandguardBevel', 1.62, 0.10, 0.10, 1.23,
      BORE + sy * 0.21, sz * 0.20, clay, 0.27);
    bevel.rotation.x = Math.PI / 4;
  }
  rBox('rifleHandguardCap', 0.08, 0.48, 0.46, 2.06, BORE, 0, clayDark, 0.24);
  for (const sz of [-1, 1])
    for (let i = 0; i < 5; i++)
      for (const yy of [BORE - 0.12, BORE + 0.12])
        rBox('rifleMlokSlot', 0.20, 0.055, 0.03, 0.66 + i * 0.30, yy, sz * 0.22, clayDark, 0.2);
  for (let i = 0; i < 5; i++)
    rBox('rifleMlokBottom', 0.20, 0.03, 0.10, 0.66 + i * 0.30, BORE - 0.24, 0, clayDark, 0.2);
  for (const sz of [-1, 1]) {
    rBox('rifleSideRail', 1.30, 0.09, 0.06, 1.30, BORE, sz * 0.26, clayDark, 0.22);
    for (let i = 0; i < 7; i++)
      rBox('rifleSideRailSlot', 0.07, 0.13, 0.05, 0.78 + i * 0.18, BORE, sz * 0.27, clay, 0.13);
  }

  // ---- Top Picatinny rail: base + cross slots receiver-to-handguard ----
  rBox('rifleRailBase', 3.48, 0.07, 0.30, 0.30, 0.865, 0, clayDark, 0.24);
  for (let i = 0; i < 21; i++)
    rBox('rifleRailSlot', 0.085, 0.065, 0.32, -1.34 + i * 0.165, 0.925, 0, clay, 0.16);

  // ---- Iron sights: rear aperture + front post, protective ears ----
  function ironSight(name, x, rear) {
    rBox(name + 'Base', 0.30, 0.10, 0.34, x, 1.00, 0, clayDark, 0.15);
    for (const sz of [-1, 1])
      rBox(name + 'Ear', 0.10, 0.24, 0.06, x, 1.15, sz * 0.13, clay, 0.12);
    if (rear) {
      const ring = BABYLON.MeshBuilder.CreateTorus(name + 'Aperture',
        { diameter: 0.17, thickness: 0.045, tessellation: SMOOTH.torusTessellation }, scene);
      ring.position.set(x, 1.20, 0); ring.rotation.y = Math.PI / 2;
      ring.material = clay; ring.parent = root;
      const loop = [];
      for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2;
        loop.push(V3(x + 0.04, 1.20 + Math.sin(a) * 0.11, Math.cos(a) * 0.11)); }
      clayLines([loop]);
      rCyl(name + 'WindageKnob', 0.06, 0.12, x, 1.06, 0.24, 'z', clayDark);
    } else {
      rCyl(name + 'Post', 0.022, 0.30, x, 1.20, 0, 'y', clayDark);
      rCyl(name + 'PostTip', 0.035, 0.07, x, 1.36, 0, 'y', clayLight);
    }
  }
  ironSight('rifleRearSight', -1.14, true);
  ironSight('rifleFrontSight', 1.86, false);

  // ---- Barrel, gas block/tube, muzzle brake with slots ----
  rCyl('rifleBarrel', 0.072, 0.78, 2.36, BORE, 0, 'x');
  rBox('rifleGasBlock', 0.22, 0.26, 0.20, 2.10, BORE + 0.04, 0, clay, 0.13);
  rCyl('rifleGasTube', 0.028, 1.55, 1.28, BORE + 0.17, 0, 'x', clayDark);
  rCyl('rifleMuzzleBrake', 0.105, 0.38, 2.82, BORE, 0, 'x');
  rCyl('rifleMuzzleRing', 0.12, 0.07, 2.65, BORE, 0, 'x', clayDark);
  for (let i = 0; i < 3; i++)
    for (const sz of [-1, 1])
      rBox('rifleMuzzleSlot', 0.055, 0.10, 0.04, 2.74 + i * 0.11, BORE, sz * 0.10, clayDark, 0.1);
  rCyl('rifleBore', 0.042, 0.03, 3.02, BORE, 0, 'x', clayDark);

  } // buildPatrolRifle
  // ---- Shared hard-surface helpers for the other 11 catalog weapons ----
  function rSphere(name, d, x, y, z, sx, sy, sz, mat) {
    const m = BABYLON.MeshBuilder.CreateSphere(name,
      { diameter: d, segments: SMOOTH.sphereSegments }, scene);
    m.position.set(x, y, z); m.scaling.set(sx || 1, sy || 1, sz || 1);
    m.material = mat || clay; m.parent = root;
    const lines = [];
    for (let j = 1; j < 10; j++) { const phi = j / 10 * Math.PI, ring = [];
      for (let i = 0; i <= 48; i++) { const a = i / 48 * Math.PI * 2;
        ring.push(V3(Math.cos(a) * Math.sin(phi) * (d / 2 + 0.005),
          Math.cos(phi) * (d / 2 + 0.005),
          Math.sin(a) * Math.sin(phi) * (d / 2 + 0.005))); }
      lines.push(ring); }
    for (let j = 0; j < 12; j++) { const a = j / 12 * Math.PI, ring = [];
      for (let i = 0; i <= 48; i++) { const t = i / 48 * Math.PI * 2;
        ring.push(V3(Math.cos(t) * Math.cos(a) * (d / 2 + 0.005),
          Math.sin(t) * (d / 2 + 0.005),
          Math.cos(t) * Math.sin(a) * (d / 2 + 0.005))); }
      lines.push(ring); }
    clayLines(lines, m);
    return m;
  }
  function gStock(x0, topY, drop) { // buttstock profile anchored at receiver x0
    rExtrude('clayStock', [[x0 - 1.55, topY], [x0 - 0.55, topY - 0.03],
      [x0 - 0.08, topY - 0.22], [x0 - 0.16, topY - 0.48],
      [x0 - 0.55, topY - 0.78], [x0 - 1.28, topY - drop],
      [x0 - 1.55, topY - drop - 0.04]], 0.30);
    const pad = rBox('clayButtPad', 0.09, drop + 0.14, 0.34,
      x0 - 1.60, topY - drop / 2, 0, clayDark, 0.3);
    pad.rotation.z = 0.03;
    rCyl('clayBufferTube', 0.10, 0.55, x0 - 0.18, topY - 0.14, 0, 'x');
  }
  function gGrip(x, y, len) { // raked pistol grip, top at (x, y)
    const L = len || 0.85;
    rExtrude('clayGrip', [[x - 0.14, y], [x + 0.16, y - 0.04],
      [x + 0.08, y - L * 0.45], [x - 0.06, y - L],
      [x - 0.34, y - L - 0.05], [x - 0.34, y - L * 0.4],
      [x - 0.26, y - 0.10]], 0.27);
    const base = rBox('clayGripBase', 0.40, 0.08, 0.31, x - 0.18, y - L - 0.07, 0, clayDark, 0.2);
    base.rotation.z = 0.16;
    for (const zz of [-0.145, 0.145])
      clayLines([0.3, 0.5, 0.7].map(t =>
        seg(V3(x - 0.30, y - L * t, zz), V3(x + 0.02, y - L * t + 0.09, zz))));
  }
  function gTrigger(x, y, w) { // trigger guard arc + blade, guard spans w
    const path = [V3(x, y, 0), V3(x + 0.03, y - 0.24, 0),
      V3(x + w * 0.4, y - 0.33, 0), V3(x + w * 0.82, y - 0.26, 0),
      V3(x + w, y - 0.05, 0), V3(x + w, y + 0.05, 0)];
    const guard = BABYLON.MeshBuilder.CreateTube('clayTriggerGuard',
      { path, radius: 0.037, tessellation: SMOOTH.tubeTessellation }, scene);
    guard.material = clay; guard.parent = root;
    clayLines([path.map(p => V3(p.x, p.y, 0.045)),
               path.map(p => V3(p.x, p.y, -0.045))]);
    const blade = rBox('clayTrigger', 0.07, 0.30, 0.06, x + w * 0.42, y - 0.12, 0, clayDark, 0.15);
    blade.rotation.z = 0.28;
  }
  function gRail(x1, x2, y) { // Picatinny base + cross slots
    rBox('clayRailBase', x2 - x1, 0.07, 0.30, (x1 + x2) / 2, y, 0, clayDark, 0.24);
    const n = Math.max(2, Math.floor((x2 - x1) / 0.165));
    for (let i = 0; i <= n; i++)
      rBox('clayRailSlot', 0.085, 0.065, 0.32, x1 + i * (x2 - x1) / n, y + 0.065, 0, clay, 0.16);
  }
  function gMag(x, y, len) { // curved magazine hanging from (x, y)
    const L = len || 1.05;
    rExtrude('clayMagazine', [[x - 0.24, y], [x + 0.18, y - 0.05],
      [x + 0.24, y - L * 0.55], [x + 0.16, y - L],
      [x - 0.08, y - L - 0.12], [x - 0.30, y - L * 0.9],
      [x - 0.32, y - L * 0.45]], 0.26);
    for (const zz of [-0.14, 0.14])
      clayLines([0.3, 0.55, 0.8].map(t =>
        seg(V3(x - 0.30, y - L * t, zz), V3(x + 0.20, y - L * t - 0.05, zz))));
    const base = rBox('clayMagBase', 0.42, 0.09, 0.32, x - 0.06, y - L - 0.10, 0, clayDark, 0.2);
    base.rotation.z = -0.20;
  }
  function gOptic(x, y) { // red-dot sight on a riser
    rBox('clayOpticMount', 0.34, 0.14, 0.30, x, y, 0, clayDark, 0.17);
    rBox('clayOpticBody', 0.52, 0.42, 0.36, x, y + 0.28, 0, clay, 0.18);
    rCyl('clayOpticLens', 0.135, 0.04, x + 0.27, y + 0.30, 0, 'x', clayDark);
    rCyl('clayOpticDial', 0.07, 0.10, x - 0.05, y + 0.53, 0, 'y', clayDark);
    rCyl('clayOpticKnob', 0.06, 0.10, x + 0.08, y + 0.30, -0.22, 'z', clayDark);
  }
  function gShellCarrier(x, y, count) { // spare shells in a side carrier (-Z face)
    rBox('clayShellCarrier', count * 0.19 + 0.08, 0.34, 0.07, x, y, -0.20, clayDark, 0.19);
    for (let i = 0; i < count; i++)
      rCyl('clayShell', 0.062, 0.30, x - (count - 1) * 0.095 + i * 0.19, y, -0.26, 'y', clayLight);
  }

  // ---- 1. Duty Handgun ----
  function buildHandgun() { // Glock-style duty handgun like Ji photo, black
    // Long flat slide, squared muzzle, rear/front serrations both sides.
    rBox('handgunSlide', 3.35, 0.44, 0.46, 0.08, 0.80, 0, clay, 0.24);
    rBox('handgunSlideTop', 3.35, 0.09, 0.36, 0.08, 1.05, 0, clay, 0.24);
    rBox('handgunSlideBevel', 0.28, 0.36, 0.42, 1.72, 0.78, 0, clay, 0.18);
    rBox('handgunEjectionPort', 0.72, 0.24, 0.03, -0.18, 0.84, -0.24, clayDark, 0.18);
    rBox('handgunBarrelHood', 0.58, 0.16, 0.30, -0.18, 0.96, 0, clayLight, 0.18);
    for (const sz of [-1, 1]) for (let i = 0; i < 6; i++) {
      rBox('handgunRearSerration', 0.055, 0.36, 0.03, -1.48 + i * 0.13, 0.80, sz * 0.24, clayDark, 0.16);
      rBox('handgunFrontSerration', 0.055, 0.32, 0.03, 1.02 + i * 0.13, 0.80, sz * 0.24, clayDark, 0.15);
    }
    rBox('handgunRearSight', 0.24, 0.17, 0.36, -1.52, 1.16, 0, clayDark, 0.11);
    rBox('handgunFrontSight', 0.09, 0.19, 0.10, 1.66, 1.17, 0, clayDark, 0.09);
    rCyl('handgunBore', 0.075, 0.04, 1.88, 0.84, 0, 'x', clayDark);
    rCyl('handgunGuideRod', 0.04, 0.04, 1.88, 0.62, 0, 'x', clayDark);
    // Polymer frame + dust cover + accessory rail, squared trigger guard.
    rBox('handgunFrame', 2.75, 0.36, 0.44, -0.02, 0.40, 0, clay, 0.24);
    rBox('handgunDustCover', 1.30, 0.32, 0.42, 1.12, 0.42, 0, clay, 0.22);
    for (let i = 0; i < 3; i++)
      rBox('handgunRailSlot', 0.09, 0.11, 0.36, 0.86 + i * 0.30, 0.20, 0, clayDark, 0.12);
    rBox('handgunSlideStop', 0.36, 0.09, 0.06, -0.58, 0.54, -0.25, clayDark, 0.16);
    rBox('handgunTakedownLever', 0.30, 0.08, 0.50, 0.28, 0.50, 0, clayDark, 0.14);
    rCyl('handgunTakedownPin', 0.05, 0.50, 0.42, 0.42, 0, 'z', clayDark);
    rCyl('handgunMagRelease', 0.085, 0.08, -0.68, 0.24, -0.25, 'z', clayDark);
    gTrigger(-0.32, 0.18, 0.92);
    rBox('handgunTriggerSafety', 0.07, 0.34, 0.08, -0.28, -0.08, 0, clayDark, 0.08);
    // Angled grip, beavertail, stippled texture dots, flared mag base.
    rExtrude('handgunGrip', [[-1.55,0.44],[-0.72,0.30],[-0.60,-0.34],
      [-0.78,-1.12],[-1.38,-1.26],[-1.60,-0.48],[-1.62,0.12]], 0.42);
    for (const zz of [-0.22, 0.22]) {
      clayLines([-0.18,-0.46,-0.74,-1.00].map(y =>
        seg(V3(-1.48, y, zz), V3(-0.80, y + 0.16, zz))));
      for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++)
        rCyl('handgunStipple', 0.022, 0.02, -1.38 + c * 0.17 + r * 0.03,
          -0.28 - r * 0.18, zz, 'z', clayDark);
    }
    const base = rBox('handgunMagBase', 0.70, 0.13, 0.48, -1.08, -1.28, 0, clayDark, 0.18);
    base.rotation.z = 0.13;
    rBox('handgunBeavertail', 0.34, 0.15, 0.38, -1.66, 0.54, 0, clay, 0.14);
    rBox('handgunBackstrap', 0.16, 0.95, 0.40, -1.58, -0.28, 0, clay, 0.16);
  }

  // ---- 2. Taser ----
  function buildTaser() {
    rBox('taserBody', 2.30, 0.62, 0.46, -0.10, 0.55, 0, clay, 0.26);
    rBox('taserTopRail', 1.30, 0.12, 0.34, -0.35, 0.92, 0, clayDark, 0.22);
    rBox('taserCartridge', 0.62, 0.72, 0.52, 1.32, 0.52, 0, clay, 0.24);
    for (const yy of [0.68, 0.36]) {
      rCyl('taserProbeDoor', 0.11, 0.05, 1.65, yy, 0, 'x', clayDark);
      rCyl('taserProbe', 0.028, 0.16, 1.72, yy, 0, 'x', clayLight);
    }
    rBox('taserDisplay', 0.55, 0.30, 0.03, -0.55, 0.62, -0.24, clayDark, 0.18);
    rBox('taserSafety', 0.30, 0.10, 0.07, -0.95, 0.86, -0.24, clayDark, 0.15);
    rCyl('taserLaser', 0.07, 0.30, 0.95, 0.16, 0, 'x', clayDark);
    rCyl('taserLight', 0.09, 0.22, 0.60, 0.14, 0, 'x', clayLight);
    gTrigger(-0.28, 0.26, 0.62);
    gGrip(-0.72, 0.28, 0.95);
    rBox('taserBattery', 0.52, 0.22, 0.40, -0.92, -0.82, 0, clayDark, 0.2);
    for (const sz of [-1, 1]) for (let i = 0; i < 4; i++)
      rBox('taserVent', 0.06, 0.30, 0.03, 0.35 + i * 0.16, 0.58, sz * 0.24, clayDark, 0.15);
  }

  // ---- 3. Pepper Spray ----
  function buildPepperSpray() {
    rCyl('sprayCanister', 0.58, 2.15, 0, -0.25, 0, 'y');
    rCyl('sprayBaseRing', 0.60, 0.14, 0, -1.30, 0, 'y', clayDark);
    rCyl('sprayShoulder', 0.42, 0.34, 0, 0.98, 0, 'y');
    rCyl('sprayCap', 0.50, 0.52, 0, 1.38, 0, 'y', clayDark);
    rBox('sprayActuator', 0.55, 0.18, 0.42, 0.10, 1.72, 0, clay, 0.18);
    rCyl('sprayNozzle', 0.09, 0.34, 0.48, 1.66, 0, 'x', clayDark);
    rBox('spraySafetyTab', 0.10, 0.42, 0.30, -0.48, 1.48, 0, clayLight, 0.14);
    rBox('sprayLabel', 0.78, 1.15, 0.04, 0, -0.30, -0.58, clayLight, 0.26);
    clayLines([seg(V3(-0.30, 0.05, -0.61), V3(0.30, 0.05, -0.61)),
               seg(V3(-0.30, -0.25, -0.61), V3(0.30, -0.25, -0.61)),
               seg(V3(-0.30, -0.55, -0.61), V3(0.30, -0.55, -0.61))]);
    const clip = rBox('sprayBeltClip', 0.08, 1.30, 0.30, -0.64, -0.20, 0, clayDark, 0.26);
    clip.rotation.z = 0.05;
  }

  // ---- 4. Expandable Baton ----
  function buildBaton() {
    rCyl('batonHandle', 0.23, 1.65, -1.55, 0, 0, 'x');
    for (let i = 0; i < 6; i++)
      rCyl('batonGripRing', 0.245, 0.07, -2.15 + i * 0.24, 0, 0, 'x', clayDark);
    rCyl('batonEndCap', 0.26, 0.18, -2.46, 0, 0, 'x', clayDark);
    rCyl('batonShaft1', 0.155, 1.55, 0.05, 0, 0, 'x');
    rCyl('batonCollar', 0.19, 0.16, -0.68, 0, 0, 'x', clayDark);
    rCyl('batonShaft2', 0.115, 1.45, 1.55, 0, 0, 'x');
    rCyl('batonCollar2', 0.145, 0.14, 0.86, 0, 0, 'x', clayDark);
    rSphere('batonTip', 0.30, 2.36, 0, 0, 1.25, 1, 1, clayDark);
    rBox('batonPocketClip', 0.95, 0.06, 0.16, -1.70, 0.30, 0, clayDark, 0.24);
    const loop = BABYLON.MeshBuilder.CreateTorus('batonLanyardLoop',
      { diameter: 0.34, thickness: 0.045, tessellation: SMOOTH.torusTessellation }, scene);
    loop.position.set(-2.72, -0.18, 0); loop.rotation.z = 0.5;
    loop.material = clayDark; loop.parent = root;
  }

  // ---- Shotguns: pump / beanbag / breaching variants ----
  function buildShotgun(variant) {
    const breaching = variant === 'breaching';
    const beanbag = variant === 'beanbag';
    if (breaching) { // pistol-grip only, no stock
      rBox('shotgunReceiver', 1.25, 0.46, 0.36, -0.85, 0.42, 0, clay, 0.24);
      gGrip(-1.28, 0.22, 0.90);
      rBox('shotgunSlingPlate', 0.10, 0.40, 0.30, -1.52, 0.42, 0, clayDark, 0.2);
    } else {
      gStock(-1.05, 0.74, 1.02);
      rBox('shotgunReceiver', 1.35, 0.48, 0.36, -0.42, 0.44, 0, clay, 0.24);
      rExtrude('shotgunWrist', [[-1.18,0.30],[-0.88,0.26],[-0.92,-0.30],
        [-1.18,-0.62],[-1.42,-0.52],[-1.36,0.02]], 0.28);
    }
    rBox('shotgunEjectionPort', 0.55, 0.24, 0.03, -0.30, 0.50, -0.19, clayDark, 0.18);
    rBox('shotgunLoadingPort', 0.60, 0.06, 0.24, -0.25, 0.18, 0, clayDark, 0.2);
    const barrelEnd = breaching ? 1.85 : 2.75;
    const barrelStart = breaching ? -0.35 : 0.1;
    rCyl('shotgunBarrel', 0.095, barrelEnd - barrelStart,
      (barrelEnd + barrelStart) / 2, 0.70, 0, 'x');
    rCyl('shotgunMagTube', 0.080, barrelEnd - 0.45 - barrelStart,
      (barrelEnd - 0.45 + barrelStart) / 2, 0.42, 0, 'x');
    rCyl('shotgunMagCap', 0.10, 0.14, barrelEnd - 0.28, 0.42, 0, 'x', clayDark);
    const pump = rBox('shotgunPumpForend', 1.05, 0.34, 0.40, breaching ? 0.72 : 1.05, 0.42, 0, clay, 0.2);
    for (let i = 0; i < 6; i++)
      rBox('shotgunPumpRib', 0.07, 0.38, 0.44, (breaching ? 0.29 : 0.62) + i * 0.17, 0.42, 0, clayDark, 0.19);
    gTrigger(breaching ? -1.05 : -0.78, 0.20, 0.60);
    rCyl('shotgunSafety', 0.05, 0.44, breaching ? -1.18 : -0.92, 0.30, 0, 'z', clayDark);
    if (beanbag) { // heat shield + ghost-ring sight + shell carrier
      rBox('beanbagHeatShield', 1.70, 0.16, 0.26, 1.55, 0.86, 0, clayDark, 0.22);
      for (let i = 0; i < 7; i++)
        rCyl('beanbagShieldHole', 0.04, 0.30, 0.90 + i * 0.22, 0.86, 0, 'z', clay);
      gRail(-0.95, 0.15, 0.72);
      rBox('beanbagGhostRingBase', 0.26, 0.12, 0.30, -0.55, 0.86, 0, clayDark, 0.13);
      const ring = BABYLON.MeshBuilder.CreateTorus('beanbagGhostRing',
        { diameter: 0.20, thickness: 0.05, tessellation: SMOOTH.torusTessellation }, scene);
      ring.position.set(-0.55, 1.05, 0); ring.rotation.y = Math.PI / 2;
      ring.material = clay; ring.parent = root;
      gShellCarrier(-1.85, 0.28, 5);
      rBox('beanbagMarkingPanel', 0.85, 0.30, 0.03, -0.42, 0.44, 0.19, clayLight, 0.22);
    } else if (breaching) { // stand-off muzzle device with crown teeth
      rCyl('breachingMuzzle', 0.15, 0.42, 2.02, 0.70, 0, 'x', clayDark);
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2;
        rBox('breachingTooth', 0.20, 0.07, 0.07, 2.30,
          0.70 + Math.sin(a) * 0.13, Math.cos(a) * 0.13, clay, 0.1); }
      gRail(-1.35, -0.25, 0.70);
      gShellCarrier(-0.85, 0.42, 4);
      rCyl('breachingFrontSight', 0.035, 0.16, 1.72, 0.86, 0, 'y', clayDark);
    } else { // patrol pump: bead sight + shell carrier
      rCyl('shotgunBeadSight', 0.045, 0.10, 2.62, 0.84, 0, 'y', clayLight);
      rBox('shotgunSightRib', 2.20, 0.05, 0.10, 1.55, 0.80, 0, clayDark, 0.28);
      gShellCarrier(-0.42, 0.44, 5);
    }
  }

  // ---- 8. PepperBall Launcher ----
  function buildPepperBall() {
    gStock(-1.05, 0.72, 0.95);
    rBox('pepperballReceiver', 1.85, 0.52, 0.44, -0.05, 0.42, 0, clay, 0.26);
    rCyl('pepperballBarrel', 0.11, 1.55, 1.70, 0.55, 0, 'x');
    rCyl('pepperballShroud', 0.17, 0.95, 1.35, 0.55, 0, 'x', clayDark);
    for (let i = 0; i < 5; i++)
      rCyl('pepperballShroudRing', 0.185, 0.06, 0.98 + i * 0.19, 0.55, 0, 'x', clay);
    rCyl('pepperballMuzzle', 0.14, 0.22, 2.55, 0.55, 0, 'x', clayDark);
    rCyl('pepperballFeedNeck', 0.17, 0.42, 0.15, 0.88, 0, 'y');
    rSphere('pepperballHopper', 1.05, 0.15, 1.55, 0, 1.25, 0.92, 0.95);
    rCyl('pepperballHopperLid', 0.34, 0.12, 0.15, 2.02, 0, 'y', clayDark);
    rBox('pepperballHopperWindow', 0.70, 0.34, 0.04, 0.15, 1.48, -0.50, clayDark, 0.24);
    rCyl('pepperballAirTank', 0.24, 1.35, -1.55, 0.02, 0, 'x');
    rCyl('pepperballTankValve', 0.10, 0.24, -0.82, 0.02, 0, 'x', clayDark);
    gRail(-0.85, 0.75, 0.72);
    gTrigger(-0.55, 0.16, 0.60);
    gGrip(-0.85, 0.18, 0.88);
    const fore = rCyl('pepperballForegrip', 0.11, 0.62, 0.95, -0.02, 0, 'y');
    fore.rotation.z = 0.15;
    rCyl('pepperballGauge', 0.09, 0.08, -0.35, 0.30, -0.26, 'z', clayLight);
  }

  // ---- 9. Compact SMG ----
  function buildSmg() {
    rBox('smgReceiver', 1.95, 0.52, 0.42, -0.25, 0.48, 0, clay, 0.25);
    rBox('smgHandguard', 0.95, 0.46, 0.46, 1.15, 0.48, 0, clay, 0.24);
    for (const sz of [-1, 1]) for (let i = 0; i < 3; i++)
      rBox('smgMlokSlot', 0.20, 0.06, 0.03, 0.88 + i * 0.30, 0.48, sz * 0.24, clayDark, 0.2);
    rCyl('smgSuppressor', 0.17, 0.95, 2.08, 0.52, 0, 'x');
    for (let i = 0; i < 4; i++)
      rCyl('smgSuppressorRing', 0.185, 0.06, 1.78 + i * 0.22, 0.52, 0, 'x', clayDark);
    rCyl('smgBore', 0.05, 0.04, 2.57, 0.52, 0, 'x', clayDark);
    for (const sz of [-1, 1]) { // folding wire stock
      const bar = rCyl('smgStockBar', 0.045, 1.35, -1.90, 0.55, sz * 0.16, 'x');
      bar.rotation.z = Math.PI / 2 - 0.06;
    }
    rBox('smgButtPlate', 0.09, 0.72, 0.42, -2.58, 0.42, 0, clayDark, 0.24);
    rBox('smgStockHinge', 0.22, 0.40, 0.40, -1.30, 0.50, 0, clayDark, 0.2);
    gRail(-1.05, 1.55, 0.78);
    gOptic(-0.15, 0.88);
    rBox('smgEjectionPort', 0.50, 0.20, 0.03, 0.35, 0.55, -0.22, clayDark, 0.18);
    rCyl('smgChargingHandle', 0.05, 0.34, -1.05, 0.66, -0.30, 'z', clayDark);
    rCyl('smgSelector', 0.05, 0.50, -0.72, 0.36, 0, 'z', clayDark);
    gTrigger(-0.55, 0.22, 0.58);
    gGrip(-0.88, 0.24, 0.85);
    gMag(0.28, 0.24, 1.10);
    const fore = rCyl('smgForegrip', 0.11, 0.66, 1.25, -0.05, 0, 'y');
    fore.rotation.z = 0.12;
  }

  // ---- 10. Marksman Rifle ----
  function buildMarksman() {
    rExtrude('marksmanStock', [[-2.70,0.70],[-1.95,0.68],[-1.45,0.52],
      [-1.52,0.24],[-1.95,-0.12],[-2.42,-0.42],[-2.70,-0.45]], 0.32);
    const pad = rBox('marksmanButtPad', 0.10, 1.20, 0.36, -2.76, 0.12, 0, clayDark, 0.3);
    pad.rotation.z = 0.03;
    const cheek = rBox('marksmanCheekRiser', 0.80, 0.12, 0.38, -2.20, 0.76, 0, clay, 0.27);
    cheek.rotation.z = -0.03;
    rBox('marksmanReceiver', 1.45, 0.42, 0.36, -0.62, 0.46, 0, clay, 0.24);
    rBox('marksmanEjectionPort', 0.55, 0.20, 0.03, -0.35, 0.52, -0.19, clayDark, 0.18);
    const bolt = rCyl('marksmanBoltHandle', 0.045, 0.42, -0.95, 0.44, -0.32, 'z', clayDark);
    bolt.rotation.x = Math.PI / 2 + 0.35;
    rSphere('marksmanBoltKnob', 0.17, -0.95, 0.36, -0.55, 1, 1, 1, clayDark);
    rBox('marksmanHandguard', 1.75, 0.38, 0.40, 0.95, 0.46, 0, clay, 0.25);
    for (const sz of [-1, 1]) for (let i = 0; i < 5; i++)
      rBox('marksmanMlokSlot', 0.20, 0.055, 0.03, 0.38 + i * 0.32, 0.46, sz * 0.21, clayDark, 0.2);
    rCyl('marksmanBarrel', 0.065, 1.55, 2.55, 0.56, 0, 'x');
    rCyl('marksmanMuzzleBrake', 0.10, 0.36, 3.42, 0.56, 0, 'x', clayDark);
    for (let i = 0; i < 3; i++)
      rBox('marksmanBrakeSlot', 0.05, 0.12, 0.05, 3.32 + i * 0.11, 0.56, -0.10, clay, 0.1);
    gRail(-1.25, 1.75, 0.70);
    // Scope: tube, objective/ocular bells, turrets, rings
    rCyl('marksmanScopeTube', 0.125, 1.55, -0.45, 1.08, 0, 'x');
    rCyl('marksmanScopeObjective', 0.19, 0.42, 0.42, 1.08, 0, 'x');
    rCyl('marksmanScopeLens', 0.155, 0.04, 0.65, 1.08, 0, 'x', clayDark);
    rCyl('marksmanScopeOcular', 0.155, 0.34, -1.32, 1.08, 0, 'x');
    rCyl('marksmanScopeEyecup', 0.17, 0.12, -1.54, 1.08, 0, 'x', clayDark);
    rCyl('marksmanElevationTurret', 0.11, 0.22, -0.45, 1.30, 0, 'y', clayDark);
    rCyl('marksmanWindageTurret', 0.11, 0.20, -0.45, 1.08, -0.20, 'z', clayDark);
    for (const xx of [-0.95, 0.05]) {
      rCyl('marksmanScopeRing', 0.165, 0.14, xx, 1.08, 0, 'x', clayDark);
      rBox('marksmanScopeMount', 0.16, 0.24, 0.24, xx, 0.84, 0, clayDark, 0.12);
    }
    gTrigger(-0.72, 0.24, 0.55);
    gGrip(-1.02, 0.26, 0.82);
    gMag(-0.18, 0.26, 0.78);
    for (const sz of [-1, 1]) { // bipod legs splayed forward/down
      const leg = rCyl('marksmanBipodLeg', 0.045, 1.05, 1.63, -0.26, sz * 0.14, 'y');
      leg.rotation.z = 0.37; leg.rotation.x = -sz * 0.25;
      rBox('marksmanBipodFoot', 0.30, 0.07, 0.16, 1.83, -0.78, sz * 0.28, clayDark, 0.15);
    }
    rBox('marksmanBipodMount', 0.30, 0.18, 0.30, 1.45, 0.20, 0, clayDark, 0.15);
  }

  // ---- 11. SWAT Rifle ----
  function buildSwatRifle() {
    gStock(-1.28, 0.74, 1.00);
    rBox('swatUpperReceiver', 1.70, 0.37, 0.34, -0.42, 0.62, 0, clay, 0.23);
    rBox('swatLowerReceiver', 1.30, 0.42, 0.32, -0.62, 0.27, 0, clay, 0.23);
    rBox('swatEjectionPort', 0.55, 0.19, 0.03, 0.05, 0.65, -0.18, clayDark, 0.19);
    rCyl('swatSelector', 0.05, 0.44, -0.92, 0.33, 0, 'z', clayDark);
    rBox('swatHandguard', 1.35, 0.44, 0.44, 1.08, 0.60, 0, clay, 0.23);
    for (const sz of [-1, 1]) for (let i = 0; i < 4; i++)
      rBox('swatMlokSlot', 0.20, 0.055, 0.03, 0.66 + i * 0.30, 0.60, sz * 0.23, clayDark, 0.2);
    rCyl('swatBarrel', 0.07, 0.45, 1.95, 0.62, 0, 'x');
    rCyl('swatSuppressor', 0.16, 0.95, 2.58, 0.62, 0, 'x');
    for (let i = 0; i < 4; i++)
      rCyl('swatSuppressorRing', 0.175, 0.06, 2.28 + i * 0.22, 0.62, 0, 'x', clayDark);
    rCyl('swatBore', 0.05, 0.04, 3.07, 0.62, 0, 'x', clayDark);
    gRail(-1.20, 1.72, 0.84);
    gOptic(-0.30, 0.94);
    rCyl('swatWeaponLight', 0.09, 0.42, 1.55, 0.60, -0.34, 'x', clayDark);
    rCyl('swatLightLens', 0.075, 0.04, 1.78, 0.60, -0.34, 'x', clayLight);
    const fore = rBox('swatAngledForegrip', 0.42, 0.30, 0.24, 1.05, 0.22, 0, clayDark, 0.15);
    fore.rotation.z = -0.35;
    gTrigger(-0.48, 0.06, 0.58);
    gGrip(-0.82, 0.10, 0.85);
    gMag(-0.05, 0.08, 1.02);
    rBox('swatChargingHandle', 0.15, 0.09, 0.50, -1.36, 0.74, 0, clayDark, 0.15);
  }

  const CLAY_BUILDERS = {
    'duty-handgun': buildHandgun,
    'taser': buildTaser,
    'pepper-spray': buildPepperSpray,
    'expandable-baton': buildBaton,
    'pump-shotgun': () => buildShotgun('pump'),
    'beanbag-shotgun': () => buildShotgun('beanbag'),
    'patrol-rifle': buildPatrolRifle,
    'pepperball-launcher': buildPepperBall,
    'compact-smg': buildSmg,
    'marksman-rifle': buildMarksman,
    'swat-rifle': buildSwatRifle,
    'breaching-shotgun': () => buildShotgun('breaching')
  };
  (CLAY_BUILDERS[clayWeapon.id] || buildPatrolRifle)();
  if (clayWeapon.id === 'expandable-baton') root.rotation.z = -0.14;
  if (clayWeapon.scale) root.scaling.setAll(clayWeapon.scale);

  // Selector bar: all 12 catalog weapons, click to view each clay model.
  const bar = document.createElement('nav');
  bar.id = 'clayWeaponBar';
  bar.setAttribute('aria-label', 'Clay wireframe weapons');
  for (const w of CLAY_WEAPONS) {
    const a = document.createElement('a');
    a.href = '?clay=gun&weapon=' + w.id;
    a.textContent = w.name;
    a.title = w.rank + ' · ' + w.needXP + ' XP';
    if (w.id === clayWeapon.id) a.className = 'active';
    bar.appendChild(a);
  }
  document.body.appendChild(bar);
  // Drag to orbit, pinch/scroll to zoom (orthographic scale).
  let dragging = false, px = 0, py = 0;
  const pointers = new Map(); let pinchDist = 0;
  canvas.addEventListener('pointerdown', e => { dragging = true; px = e.clientX; py = e.clientY;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) { const [a, b] = [...pointers.values()];
      pinchDist = Math.hypot(a.x - b.x, a.y - b.y); }
    canvas.style.cursor = 'grabbing'; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (!dragging) return;
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDist > 0 && d > 0)
        clayCam.zoom = Math.max(0.55, Math.min(2.6, clayCam.zoom * d / pinchDist));
      pinchDist = d; px = e.clientX; py = e.clientY; return; }
    clayCam.az -= (e.clientX - px) * 0.006;
    clayCam.el = Math.max(0.06, Math.min(1.25, clayCam.el + (e.clientY - py) * 0.005));
    px = e.clientX; py = e.clientY; });
  const up = e => { pointers.delete(e.pointerId); pinchDist = 0;
    if (!pointers.size) { dragging = false; canvas.style.cursor = 'grab'; } };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { e.preventDefault();
    clayCam.zoom = Math.max(0.55, Math.min(2.6, clayCam.zoom * (e.deltaY < 0 ? 1.1 : 0.9))); },
    { passive: false });
  ['menu','over','motorpool','serverDetail','allServers','teamMenu','createServer','hud','dispatch','minimap','speedo','touch','toast','prompt','resolve']
    .forEach(id => { const el = $(id); if (el) el.classList.add('hidden'); });
  const badge = document.getElementById('showcaseBadge');
  if (badge) { badge.textContent = '● CLAY WIREFRAME — ' + clayWeapon.name +
      ' · ' + clayWeapon.rank + ' · ' + clayWeapon.needXP +
      ' XP · drag to orbit · pinch/scroll to zoom';
    badge.classList.remove('hidden'); }
  window.__patrolClay = { root, wireLoops, gun: true, weapon: clayWeapon.id };
  window.__patrolReady = true;
}

// ---------- Original server detail menu (?server=1) ----------
// Layout inspired by Ji photo; original Patrol Sim branding, honest local
// preview values (no fake player/friend counts, no Roblox branding).
let currentServer = null;
function showServerDetail(sv) {
  const el = document.getElementById('serverDetail');
  if (!el) return;
  currentServer = sv || null;
  const minXP = sv && sv.minXP != null ? sv.minXP : 1500;
  const minLevel = sv && sv.minLevel != null ? sv.minLevel : 3;
  const set = (id, t) => { const e = document.getElementById(id);
    if (e) e.textContent = t; };
  set('serverName', sv ? sv.name : 'Palm State Patrol');
  set('serverHost', sv && sv.mine
    ? 'Your server · saved on this device · backend needed to go online'
    : 'Hosted by Patrol Sim · Local preview');
  set('serverCode', sv && sv.code ? sv.code : 'LOCAL');
  set('serverVoice', sv ? (sv.voiceLabel || (sv.voice ? 'ENABLED' : 'DISABLED'))
    : 'ENABLED');
  set('serverLiveries', String(sv ? sv.liveries : 12));
  set('serverLiveriesSub', sv && sv.liveryNames
    ? sv.liveryNames.join(' · ') : 'vehicle catalog');
  set('serverUniforms', String(sv && sv.uniforms ? sv.uniforms.length : 3));
  set('serverUniformsSub', sv && sv.uniforms
    ? sv.uniforms.join(' · ') : 'Police · Sheriff · SWAT');
  const xpEl = document.getElementById('serverYourXP');
  if (xpEl) xpEl.textContent = totalXP.toLocaleString() + ' / ' +
    minXP.toLocaleString() + ' XP';
  const lvl = Math.max(1, Math.floor(totalXP / 500) + 1);
  const lvlEl = document.getElementById('serverYourLevel');
  if (lvlEl) lvlEl.textContent = lvl + ' / ' + minLevel;
  el.classList.remove('hidden');
  const menu = document.getElementById('menu'); if (menu) menu.classList.add('hidden');
  document.title = 'Patrol Sim — Palm State Patrol Server';
  window.__patrolReady = true;
}
const btnServer = document.getElementById('btnServer');
if (btnServer) btnServer.onclick = showServerDetail;
const btnServerBack = document.getElementById('btnServerBack');
if (btnServerBack) btnServerBack.onclick = () => {
  document.getElementById('serverDetail').classList.add('hidden');
  document.getElementById('menu').classList.remove('hidden');
};
const btnServerJoin = document.getElementById('btnServerJoin');
if (btnServerJoin) btnServerJoin.onclick = () => {
  document.getElementById('serverDetail').classList.add('hidden');
  const sv = currentServer;
  if (sv && sv.code && sv.code !== 'LOCAL')
    patrolApi('/api/servers/' + sv.code + '/join', { method:'POST',
      body: JSON.stringify({ xp: totalXP, playerId: patrolPlayerId, canTalk:false }) })
      .then(() => toast('Joined ' + sv.name + ' on Cloudflare · local shift', 4))
      .catch(e => toast('Join: ' + e.message + ' · local shift', 4));
  else toast('Local shift — pick a Cloudflare server to join online', 4);
  startShift();
};

// Ultra-realistic metal menu buttons (PLAY/CONTINUE/OPTIONS/CREDITS/EXIT/EXTRAS)
const pixelNote = document.getElementById('pixelNote');
const pxNote = t => { if (pixelNote) pixelNote.textContent = t; };
const px = id => document.getElementById(id);
if (px('pxPlay')) px('pxPlay').onclick = () => px('btnServerJoin').click();
if (px('pxContinue')) px('pxContinue').onclick = () => {
  pxNote('CONTINUE: ' + totalXP.toLocaleString() + ' XP · bank $' + bank +
    ' saved on this device — PLAY to patrol'); };
if (px('pxOptions')) px('pxOptions').onclick = () => {
  document.getElementById('serverDetail').classList.add('hidden');
  document.getElementById('menu').classList.remove('hidden');
  const q = document.getElementById('qualitySel'); if (q) q.focus();
  toast('OPTIONS: graphics quality in menu', 3); };
if (px('pxCredits')) px('pxCredits').onclick = () =>
  pxNote('CREDITS: Patrol Sim — original Babylon.js game, procedural models, no copied assets');
if (px('pxExit')) px('pxExit').onclick = () => px('btnServerBack').click();
if (px('pxExtras')) px('pxExtras').onclick = () => { location.search = '?clay=silverado'; };
if (new URLSearchParams(location.search).has('server')) showServerDetail();

// ---------- Cloudflare backend (server + teams menus) ----------
// Worker: cloudflare/src/index.js. Falls back to local catalog/device
// servers when API is not deployed/down — never fake counts.
const PATROL_API = (localStorage.getItem('patrolApiUrl') ||
  'https://patrol-sim-api.areturns13.workers.dev').replace(/\/$/,'');
let patrolPlayerId = localStorage.getItem('patrolPlayerId');
if (!patrolPlayerId) { patrolPlayerId = 'player-' + Math.random().toString(36).slice(2,10);
  localStorage.setItem('patrolPlayerId', patrolPlayerId); }
let remoteServers = null, apiOnline = false;
async function patrolApi(path, opts) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 3500);
  try {
    const r = await fetch(PATROL_API + path, { ...opts, signal: ctl.signal,
      headers: { 'content-type':'application/json',
        'x-owner-id': patrolPlayerId, ...(opts && opts.headers || {}) } });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || ('HTTP ' + r.status));
    apiOnline = true; return data;
  } finally { clearTimeout(t); }
}
async function loadRemoteServers() {
  try { const d = await patrolApi('/api/servers');
    remoteServers = d.servers || []; }
  catch (e) { remoteServers = null; apiOnline = false; }
  return remoteServers;
}

// ---------- All Servers menu (?servers=1) ----------
// Original layout like Ji photo. Local catalog only: players/can-talk/
// friends are null (—) until a multiplayer backend is connected.
const SERVER_CATALOG = [
  { name:'South Beach RP', host:'Patrol Sim · local preview', featured:true,
    plus:true, voice:true, xp:'1.5K XP', liveries:12, friends:false,
    art:'assets/menu/south-beach-rp.jpg' },
  { name:'Pacific Coast RP', host:'Patrol Sim · local preview', featured:true,
    plus:true, voice:true, xp:'1.5K XP', liveries:12, friends:false,
    art:'assets/menu/pacific-coast-rp.jpg' },
  { name:'Bayside Patrol', host:'Patrol Sim · local preview', featured:true,
    plus:true, voice:true, xp:'1.5K XP', liveries:12, friends:false,
    art:'assets/menu/bayside-patrol.jpg' },
  { name:'Sheriff County Patrol', host:'Patrol Sim · local preview',
    plus:false, voice:false, xp:'500 XP', liveries:12, friends:false },
  { name:'Highway Patrol Nights', host:'Patrol Sim · local preview',
    plus:true, voice:true, xp:'2K XP', liveries:12, friends:false },
];
const asState = { hideFull:false, hideEmpty:false, friends:false,
  talk:false, liveries:false, mine:false };
const escHtml = s => String(s).replace(/[&<>"']/g,
  c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function allServersList() { const mine=loadMyServers(); const base=remoteServers||SERVER_CATALOG;
  const codes=new Set(mine.map(s=>s.code));
  return [...mine, ...base.filter(s=>!codes.has(s.code))]; }
function renderAllServers() {
  const q = (document.getElementById('asSearch').value || '').toLowerCase();
  const sort = document.getElementById('asSortSel').value;
  let rows = allServersList().filter(sv =>
    (!q || sv.name.toLowerCase().includes(q) ||
      (sv.code || '').toLowerCase().includes(q)) &&
    (!asState.talk || sv.voice) &&
    (!asState.liveries || sv.liveries > 0) &&
    (!asState.friends || sv.friends) &&
    (!asState.mine || sv.mine));
  if (asState.hideFull) rows = rows.filter(sv => !sv.online || sv.players < (sv.maxPlayers||15));
  if (asState.hideEmpty) rows = rows.filter(sv => !sv.online || sv.players > 0);
  if (sort === 'name') rows = [...rows].sort((a,b)=>a.name.localeCompare(b.name));
  if (sort === 'liveries') rows = [...rows].sort((a,b)=>b.liveries-a.liveries);
  document.getElementById('asCards').innerHTML =
    allServersList().filter(sv=>sv.featured).slice(0,3).map(sv =>
      `<button class="asCard" data-sv="${sv.name}" style="background-image:linear-gradient(180deg,rgba(5,8,14,.05),rgba(5,8,14,.72) 85%),url('${sv.art}')">
        ${sv.plus?'<span class="plus">PLUS</span>':''}
        <h4>${escHtml(sv.name)}</h4><span class="asPills"><span>👥 ${sv.online?sv.players:'—'} / ${sv.maxPlayers||15}</span>
        <span>💬 ${sv.online?sv.canTalk:'—'}</span></span></button>`).join('');
  document.getElementById('asList').innerHTML = rows.length ? rows.map((sv,i) =>
    `<div class="asRow" data-row="${i}" role="button" tabindex="0"><span class="star">★</span>
      <span><span class="nm">${escHtml(sv.name)}</span>
      ${sv.mine?'<span class="asMineBadge">MY SERVER</span>':''}
      ${sv.plus?'<span class="asBadge">PLUS</span>':''}
      <div class="host">${escHtml(sv.host)}${sv.code?' · CODE '+escHtml(sv.code):''}</div></span>
      <span class="grow"></span>
      ${sv.voice?`<span class="asVoice">✓ VOICE + ${escHtml(sv.xp)}</span>`:''}
      <span class="asStat">${sv.online?sv.players:'—'} / ${sv.maxPlayers || 15}</span><span class="asStat">💬 ${sv.online?sv.canTalk:'—'}</span>
      <span class="asStat">🚔 ${sv.liveries}</span>
      ${sv.mine?`<button class="asDelete" data-del="${escHtml(sv.code)}" type="button">DELETE</button>`:''}
      </div>`).join('')
    : '<p class="asHonest">' + (asState.mine
      ? 'No servers yet — tap ＋ CREATE SERVER to make one with liveries, uniforms and teams.'
      : 'No local servers match — live list needs a backend.') + '</p>';
  document.getElementById('asCount').textContent =
    rows.length + (apiOnline ? ' SERVERS · Cloudflare online' : ' LOCAL SERVERS · Cloudflare offline, local fallback');
  document.querySelectorAll('[data-row]').forEach(el =>
    el.onclick = e => { if (e.target.dataset.del) return;
      document.getElementById('allServers').classList.add('hidden');
      showServerDetail(rows[+el.dataset.row]); });
  document.querySelectorAll('[data-sv]').forEach(el =>
    el.onclick = () => { document.getElementById('allServers').classList.add('hidden');
      showServerDetail(allServersList().find(sv => sv.name === el.dataset.sv)); });
  document.querySelectorAll('[data-del]').forEach(el =>
    el.onclick = e => { e.stopPropagation();
      saveMyServers(loadMyServers().filter(sv => sv.code !== el.dataset.del));
      renderAllServers(); toast('Server deleted from this device', 3); });
}
function showAllServers() {
  const _lo=document.getElementById('loading'); if(_lo) _lo.style.display='none';
  document.getElementById('allServers').classList.remove('hidden');
  document.getElementById('menu').classList.add('hidden');
  document.getElementById('serverDetail').classList.add('hidden');
  const cs=document.getElementById('createServer'); if(cs) cs.classList.add('hidden');
  renderAllServers();
  loadRemoteServers().then(() => { if (!document.getElementById('allServers').classList.contains('hidden')) renderAllServers(); });
  document.title = 'Patrol Sim — All Servers';
  window.__patrolReady = true;
}
if (btnServer) btnServer.onclick = showAllServers;
const asClose = document.getElementById('asClose');
if (asClose) asClose.onclick = () => {
  document.getElementById('allServers').classList.add('hidden');
  document.getElementById('menu').classList.remove('hidden'); };
const asMy = document.getElementById('asMy');
if (asMy) asMy.onclick = () => { asState.mine = !asState.mine;
  asMy.textContent = asState.mine ? 'ALL SERVERS' : 'MY SERVERS'; renderAllServers(); };
['asSearch','asSortSel'].forEach(id => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('input', renderAllServers); });
[['asHideFull','hideFull'],['asHideEmpty','hideEmpty'],['asFriends','friends'],
 ['asTalk','talk'],['asLiveries','liveries']].forEach(([id,key]) => {
  const el = document.getElementById(id);
  if (el) el.onclick = () => { asState[key] = !asState[key];
    el.setAttribute('aria-pressed', String(asState[key]));
    if ((key==='hideFull'||key==='hideEmpty') && asState[key])
      document.getElementById('asNote').textContent =
        'Player counts are — until a multiplayer backend is connected, so HIDE FULL / HIDE EMPTY cannot hide on a guess.';
    renderAllServers(); }; });
const asRefresh = document.getElementById('asRefresh');
if (asRefresh) asRefresh.onclick = () => { renderAllServers();
  loadRemoteServers().then(()=>{renderAllServers(); toast(apiOnline?'Cloudflare server list refreshed':'Cloudflare offline — local list',3);}); };
const asCodeJoin = document.getElementById('asCodeJoin');
if (asCodeJoin) asCodeJoin.onclick = () => {
  const code = (document.getElementById('asCode').value || '').trim().toUpperCase();
  const mine = loadMyServers().find(sv => sv.code === code);
  if (mine) {
    document.getElementById('allServers').classList.add('hidden');
    showServerDetail(mine);
  } else if (code === 'LOCAL' || code === '') {
    document.getElementById('allServers').classList.add('hidden');
    startShift(); toast('Local shift — multiplayer server backend not connected yet', 4);
  } else {
    patrolApi('/api/servers/' + code).then(d => {
      document.getElementById('allServers').classList.add('hidden');
      showServerDetail(d.server);
    }).catch(() => toast('Code ' + code + ': not found (Cloudflare ' +
      (apiOnline ? 'online' : 'offline/local') + ')', 4));
  } };
if (new URLSearchParams(location.search).has('servers')) showAllServers();


// ---------- Create Server (?create=1) ----------
// Ji: making a server has options to add livery and more. Saved on this
// device (localStorage patrolMyServers), listed under MY SERVERS; going
// online for other players needs a multiplayer backend (honest, no fake
// live counts or fake online code).
const LIVERY_OPTIONS = [
  { id:'police-bw', name:'Police black/white', body:'#111111', door:'#ffffff', stripe:'#2563eb' },
  { id:'sheriff-gw', name:'Sheriff green/white', body:'#14532d', door:'#ffffff', stripe:'#f5c518' },
  { id:'highway', name:'Highway Patrol', body:'#1d3a5f', door:'#dbe7ff', stripe:'#f5c518' },
  { id:'unmarked', name:'Unmarked', body:'#1f2937', door:'#1f2937', stripe:'#1f2937' },
  { id:'swat', name:'S.W.A.T black', body:'#0a0a0a', door:'#262626', stripe:'#dc2626' },
  { id:'k9', name:'K-9 unit', body:'#111111', door:'#ffffff', stripe:'#f59e0b' },
  { id:'marine', name:'Marine blue/white', body:'#0e4a5f', door:'#ffffff', stripe:'#38bdf8' },
  { id:'custom', name:'Custom livery (colors below)', body:'#14532d', door:'#ffffff', stripe:'#f5c518' },
];
const UNIFORM_OPTIONS = ['Police','Sheriff','Highway Patrol','Detective',
  'K-9','S.W.A.T','Marine','FBI','Custom uniform'];
const TEAM_OPTIONS = ['Metro Police','County Sheriff','State Troopers',
  'Coast Guard','Investigations','K-9 Unit','Tactical','Aviation','Federal'];
function loadMyServers() {
  try { const v = JSON.parse(localStorage.getItem('patrolMyServers') || '[]');
    return Array.isArray(v) ? v : []; } catch (e) { return []; }
}
function saveMyServers(list) {
  localStorage.setItem('patrolMyServers', JSON.stringify(list));
}
function genServerCode() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++)
    code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}
const csChecked = id => [...document.querySelectorAll('#' + id +
  ' input:checked')].map(el => el.value);
function csPreview() {
  const name = document.getElementById('csName').value.trim() || 'Your Server';
  const code = (document.getElementById('csCode').value.trim() || 'CODE')
    .toUpperCase();
  const liv = csChecked('csLiveries'), uni = csChecked('csUniforms'),
    teams = csChecked('csTeams');
  document.getElementById('csPrevName').textContent = name;
  document.getElementById('csPrevMeta').textContent = 'CODE ' + code +
    ' · — / ' + document.getElementById('csMax').value + ' · ' +
    document.getElementById('csVoice').selectedOptions[0].textContent +
    ' · ' + document.getElementById('csMinXP').value + ' XP · LVL ' +
    document.getElementById('csMinLevel').value;
  document.getElementById('csPrevDetail').textContent =
    'Liveries ' + liv.length + ' · Uniforms ' + uni.length +
    ' · Teams ' + teams.length +
    (teams.length ? ' · ' + teams.join(', ') : '');
  const body = document.querySelector('.csCarBody');
  body.style.background = 'linear-gradient(90deg,' +
    document.getElementById('csLivBody').value + ' 0 28%,' +
    document.getElementById('csLivDoor').value + ' 28% 72%,' +
    document.getElementById('csLivBody').value + ' 72% 100%)';
  document.querySelector('.csCarStripe').style.background =
    document.getElementById('csLivStripe').value;
  document.getElementById('csCarText').textContent =
    document.getElementById('csLivText').value.trim().toUpperCase() || 'PATROL';
}
function buildCreateServer() {
  const livEl = document.getElementById('csLiveries');
  if (!livEl || livEl.children.length) { csPreview(); return; }
  livEl.innerHTML = LIVERY_OPTIONS.map((l,i) =>
    `<label class="csChip"><input type="checkbox" value="${l.id}"
      ${i<2?'checked':''}><span class="sw" style="background:linear-gradient(90deg,${l.body} 0 40%,${l.door} 40% 75%,${l.stripe} 75%)"></span>${l.name}</label>`).join('');
  document.getElementById('csUniforms').innerHTML = UNIFORM_OPTIONS.map((u,i) =>
    `<label class="csChip"><input type="checkbox" value="${u}"
      ${i<2?'checked':''}>👮 ${u}</label>`).join('');
  document.getElementById('csTeams').innerHTML = TEAM_OPTIONS.map((t,i) =>
    `<label class="csChip"><input type="checkbox" value="${t}"
      ${i<2?'checked':''}>⭐ ${t}</label>`).join('');
  if (!document.getElementById('csCode').value)
    document.getElementById('csCode').value = genServerCode();
  document.querySelectorAll('#createServer input, #createServer select')
    .forEach(el => el.addEventListener('input', csPreview));
  csPreview();
}
function showCreateServer() {
  buildCreateServer();
  document.getElementById('createServer').classList.remove('hidden');
  document.getElementById('allServers').classList.add('hidden');
  document.getElementById('menu').classList.add('hidden');
  document.getElementById('serverDetail').classList.add('hidden');
  document.title = 'Patrol Sim — Create Server';
  window.__patrolReady = true;
}
function hideCreateServer() {
  document.getElementById('createServer').classList.add('hidden');
  showAllServers();
}
const asCreate = document.getElementById('asCreate');
if (asCreate) asCreate.onclick = showCreateServer;
['csClose','csCancel'].forEach(id => {
  const el = document.getElementById(id);
  if (el) el.onclick = hideCreateServer; });
const csGenCode = document.getElementById('csGenCode');
if (csGenCode) csGenCode.onclick = () => {
  document.getElementById('csCode').value = genServerCode(); csPreview(); };
const csSave = document.getElementById('csSave');
if (csSave) csSave.onclick = () => {
  const err = document.getElementById('csError');
  const name = document.getElementById('csName').value.trim();
  const code = document.getElementById('csCode').value.trim().toUpperCase();
  const livIds = csChecked('csLiveries'), uniforms = csChecked('csUniforms'),
    teams = csChecked('csTeams');
  const fail = m => { err.textContent = m; };
  if (name.length < 3) return fail('Give your server a name (3+ letters).');
  if (!/^[A-Z0-9]{4,8}$/.test(code))
    return fail('Code must be 4–8 letters/numbers.');
  if (code === 'LOCAL' || loadMyServers().some(sv => sv.code === code))
    return fail('That code is taken on this device — tap NEW CODE.');
  if (!livIds.length) return fail('Pick at least 1 livery.');
  if (!uniforms.length) return fail('Pick at least 1 uniform.');
  if (!teams.length) return fail('Pick at least 1 team.');
  err.textContent = '';
  const voiceSel = document.getElementById('csVoice');
  const server = {
    name, code, mine:true, featured:false, plus:false, friends:false,
    host:'Your server · saved on this device',
    voice: voiceSel.value !== 'disabled',
    voiceLabel: voiceSel.selectedOptions[0].textContent.toUpperCase(),
    visibility: document.getElementById('csVis').value,
    maxPlayers: +document.getElementById('csMax').value,
    minXP: Math.max(0, +document.getElementById('csMinXP').value || 0),
    minLevel: Math.max(1, +document.getElementById('csMinLevel').value || 1),
    xp: (+document.getElementById('csMinXP').value || 0).toLocaleString() + ' XP',
    liveries: livIds.length,
    liveryNames: livIds.map(id =>
      (LIVERY_OPTIONS.find(l => l.id === id) || {}).name || id),
    customLivery: {
      body: document.getElementById('csLivBody').value,
      door: document.getElementById('csLivDoor').value,
      stripe: document.getElementById('csLivStripe').value,
      style: document.getElementById('csLivStyle').value,
      text: document.getElementById('csLivText').value.trim().toUpperCase(),
    },
    uniforms,
    uniformColor: document.getElementById('csUniColor').value,
    teams,
    createdAt: new Date().toISOString(),
  };
  saveMyServers([server, ...loadMyServers()]);
  patrolApi('/api/servers', { method:'POST', body: JSON.stringify({
    ...server, liveryIds: livIds, ownerId: patrolPlayerId }) })
    .then(() => { server.online = true; server.host = 'Your server · Cloudflare';
      saveMyServers(loadMyServers().map(sv => sv.code===server.code?server:sv));
      loadRemoteServers().then(renderAllServers);
      toast(name + ' created on Cloudflare · CODE ' + code, 5); })
    .catch(e => toast(name + ' saved on device · Cloudflare: ' + e.message, 5));
  document.getElementById('createServer').classList.add('hidden');
  asState.mine = true;
  const myBtn = document.getElementById('asMy');
  if (myBtn) myBtn.textContent = 'ALL SERVERS';
  showAllServers();
  toast(name + ' created · CODE ' + code + ' · saving to Cloudflare…', 5);
};
if (new URLSearchParams(location.search).has('create')) showCreateServer();

// ---------- Team cards menu (?teams=1) ----------
// Original cards; XP locks use the player's real saved totalXP.
const TEAMS = [
  { id:'police', name:'Metro Police', art:'assets/menu/metro-police.jpg', ico:'🚔', needXP:0, desc:'City patrol · station in the city',
    grad:'linear-gradient(150deg,#1d3a5f,#0a0d12 72%)' },
  { id:'sheriff', name:'County Sheriff', art:'assets/menu/county-sheriff.jpg', ico:'⭐', needXP:0, desc:'County patrol · station out of the city',
    grad:'linear-gradient(150deg,#14532d,#0a0d12 72%)' },
  { id:'highway', name:'State Troopers', art:'assets/menu/state-troopers.jpg', ico:'🛣️', needXP:40000, desc:'Interstate traffic enforcement',
    grad:'linear-gradient(150deg,#334155,#0a0d12 72%)' },
  { id:'marine', name:'Coast Guard', art:'assets/menu/coast-guard.jpg', ico:'🚤', needXP:25000, desc:'Boat patrol · bay and coast',
    grad:'linear-gradient(150deg,#0e4a5f,#0a0d12 72%)' },
  { id:'detective', name:'Investigations', art:'assets/menu/investigations.jpg', ico:'🕵️', needXP:15000, desc:'Cases and evidence',
    grad:'linear-gradient(150deg,#3b2f4a,#0a0d12 72%)' },
  { id:'k9', name:'K-9 Unit', art:'assets/menu/k9-unit.jpg', ico:'🐕', needXP:5000, desc:'K-9 unit · Tahoe K9',
    grad:'linear-gradient(150deg,#4a3414,#0a0d12 72%)' },
  { id:'swat', name:'Tactical', art:'assets/menu/tactical.jpg', ico:'🛡️', needXP:80000, desc:'Special weapons and tactics',
    grad:'linear-gradient(150deg,#3d1d22,#0a0d12 72%)' },
  { id:'air', name:'Aviation', art:'assets/menu/aviation.jpg', ico:'🚁', needXP:60000, desc:'Helicopter patrol',
    grad:'linear-gradient(150deg,#17303d,#0a0d12 72%)' },
  { id:'fbi', name:'Federal', art:'assets/menu/federal.jpg', ico:'🏛️', needXP:100000, desc:'Federal cases',
    grad:'linear-gradient(150deg,#26324d,#0a0d12 72%)' },
  { id:'custom', name:'Custom Servers', art:'assets/menu/custom-servers.jpg', ico:'🖥️', needXP:0, desc:'Your own server · backend needed',
    grad:'linear-gradient(150deg,#1a1e28,#0a0d12 72%)' },
];
function renderTeams() {
  document.getElementById('tmXP').textContent =
    totalXP.toLocaleString() + ' XP';
  document.getElementById('tmGrid').innerHTML = TEAMS.map((t,ti) => {
    const size = t.id==='custom' ? 'tmTall' : ti<3 ? 'tmBig' : 'tmSmall';
    const locked = totalXP < t.needXP;
    const pct = t.needXP ? Math.min(100, totalXP / t.needXP * 100) : 100;
    return `<button class="tmCard ${size}${locked?' locked':''}" data-team="${t.id}"
      style="background-image:linear-gradient(180deg,rgba(5,8,14,.02),rgba(5,8,14,.90) 80%),url('${t.art}')">
      <h3>${t.name}</h3><p>${t.desc}</p>
      <span class="xpbar"><i style="width:${pct}%"></i></span>
      <span class="xptext">${locked
        ? totalXP.toLocaleString() + ' / ' + t.needXP.toLocaleString() + ' XP'
        : '✓ UNLOCKED'}</span>
      ${locked ? '<span class="lock">🔒</span>' : ''}</button>`;
  }).join('');
  document.querySelectorAll('[data-team]').forEach(el => el.onclick = () => {
    const t = TEAMS.find(x => x.id === el.dataset.team);
    if (totalXP < t.needXP) {
      document.getElementById('tmNote').textContent = t.name + ' locked — need ' +
        t.needXP.toLocaleString() + ' XP, you have ' + totalXP.toLocaleString() +
        ' XP. Earn XP on calls.';
      return;
    }
    if (t.id === 'custom') {
      document.getElementById('teamMenu').classList.add('hidden');
      showAllServers(); return;
    }
    document.getElementById('teamMenu').classList.add('hidden');
    startShift();
    toast(t.name + (apiOnline ? ' — Cloudflare XP checked · local shift' : ' — local shift, Cloudflare offline'), 4);
  });
}
function showTeams() {
  const _lo=document.getElementById('loading'); if(_lo) _lo.style.display='none';
  document.getElementById('teamMenu').classList.remove('hidden');
  document.getElementById('menu').classList.add('hidden');
  document.getElementById('allServers').classList.add('hidden');
  document.getElementById('serverDetail').classList.add('hidden');
  renderTeams();
  patrolApi('/api/teams?xp=' + totalXP).then(d => {
    (d.teams||[]).forEach(rt => { const t = TEAMS.find(x=>x.id===rt.id);
      if (t) t.needXP = rt.needXP; });
    patrolApi('/api/xp', { method:'POST', body: JSON.stringify(
      { playerId: patrolPlayerId, xp: totalXP }) }).catch(()=>{});
    if (!document.getElementById('teamMenu').classList.contains('hidden')) renderTeams();
  }).catch(()=>{});
  document.title = 'Patrol Sim — Choose Your Team';
  window.__patrolReady = true;
}
const btnTeams = document.getElementById('btnTeams');
if (btnTeams) btnTeams.onclick = showTeams;
const tmClose = document.getElementById('tmClose');
if (tmClose) tmClose.onclick = () => {
  document.getElementById('teamMenu').classList.add('hidden');
  document.getElementById('menu').classList.remove('hidden'); };
if (new URLSearchParams(location.search).has('teams')) showTeams();


// ---------- Palm Patrol locker room + clay menu (Wally original) ----------
const LOCKER_GEAR = [ // mirrors gun/catalog.json (12 items)
  {id:'duty-handgun',name:'Duty Handgun',cat:'Handgun',rank:'Cadet',needXP:0,cost:0,icon:'🔫'},
  {id:'taser',name:'Taser',cat:'Less-lethal',rank:'Cadet',needXP:0,cost:0,icon:'⚡'},
  {id:'pepper-spray',name:'Pepper Spray',cat:'Less-lethal',rank:'Cadet',needXP:0,cost:150,icon:'🌶️'},
  {id:'expandable-baton',name:'Expandable Baton',cat:'Less-lethal',rank:'Officer',needXP:300,cost:250,icon:'🥢'},
  {id:'pump-shotgun',name:'Pump Shotgun',cat:'Shotgun',rank:'Officer',needXP:300,cost:900,icon:'💥'},
  {id:'beanbag-shotgun',name:'Beanbag Shotgun',cat:'Less-lethal',rank:'Senior Officer',needXP:800,cost:1100,icon:'🫘'},
  {id:'patrol-rifle',name:'Patrol Rifle',cat:'Rifle',rank:'Senior Officer',needXP:800,cost:1600,icon:'🎯'},
  {id:'pepperball-launcher',name:'PepperBall Launcher',cat:'Less-lethal',rank:'Corporal',needXP:1500,cost:1400,icon:'🟠'},
  {id:'compact-smg',name:'Compact SMG',cat:'SMG',rank:'Corporal',needXP:1500,cost:2200,icon:'🔥'},
  {id:'marksman-rifle',name:'Marksman Rifle',cat:'Precision',rank:'Sergeant',needXP:2500,cost:3200,icon:'🔭'},
  {id:'swat-rifle',name:'SWAT Rifle',cat:'Rifle',rank:'Sergeant',needXP:2500,cost:3800,icon:'🛡️'},
  {id:'breaching-shotgun',name:'Breaching Shotgun',cat:'Shotgun',rank:'Lieutenant',needXP:4000,cost:4200,icon:'🚪'}
];
let ownedGear = ['duty-handgun','taser'];
try { ownedGear = [...new Set([...ownedGear, ...JSON.parse(localStorage.getItem('palmOwnedGear')||'[]')])]; } catch(e) {}
let equippedGear = localStorage.getItem('palmEquippedGear') || 'duty-handgun';
function saveGear(){ localStorage.setItem('palmOwnedGear',JSON.stringify(ownedGear));
  localStorage.setItem('palmEquippedGear',equippedGear); }
function renderLocker(){
  const w=document.getElementById('lockerWallet');
  if(w) w.textContent='🏅 '+L.rankFor(totalXP).name+' · '+totalXP.toLocaleString()+' XP · 💵 Bank $'+bank.toLocaleString();
  const eq=LOCKER_GEAR.find(g=>g.id===equippedGear);
  const en=document.getElementById('equippedName');
  if(en) en.textContent=eq?('Equipped: '+eq.icon+' '+eq.name):'';
  const grid=document.getElementById('gunGrid'); if(!grid) return;
  grid.innerHTML='';
  for(const g of LOCKER_GEAR){
    const owned=ownedGear.includes(g.id), canBuy=!owned&&totalXP>=g.needXP&&bank>=g.cost;
    const card=document.createElement('button');
    card.className='gunCard'+(g.id===equippedGear?' sel':'')+(owned||canBuy?'':' locked');
    card.innerHTML='<h3>'+g.icon+' '+g.name+'</h3><div class="gunMeta">'+g.cat+' · '+g.rank+
      ' · '+g.needXP.toLocaleString()+' XP'+(g.cost?' · $'+g.cost.toLocaleString():' · FREE')+'</div>'+
      '<div class="gunPick">'+(g.id===equippedGear?'✓ Equipped':owned?'Tap to equip':
      canBuy?'🔓 Unlock for $'+g.cost.toLocaleString():'🔒 '+g.rank+' · '+g.needXP.toLocaleString()+' XP · $'+g.cost.toLocaleString())+'</div>';
    card.onclick=()=>{
      if(!ownedGear.includes(g.id)){
        if(totalXP>=g.needXP&&bank>=g.cost){ bank-=g.cost; ownedGear.push(g.id); saveProgress();
          toast('🔓 Unlocked '+g.name+'!',3); beep(1046,0.18); }
        else { toast('🔒 '+g.name+' needs '+g.needXP.toLocaleString()+' XP + $'+g.cost.toLocaleString()+
          ' — you have '+totalXP.toLocaleString()+' XP · $'+bank.toLocaleString(),4); beep(220,0.2); return; }
      }
      equippedGear=g.id; saveGear(); renderLocker();
      toast(g.icon+' '+g.name+' equipped',2.5); beep(880,0.12);
    };
    grid.appendChild(card);
  }
}
function showLocker(){
  const _lo=document.getElementById('loading'); if(_lo) _lo.style.display='none';
  renderLocker();
  document.getElementById('locker').classList.remove('hidden');
  document.title='Palm Patrol — Locker Room'; window.__patrolReady=true;
}
const btnLocker=document.getElementById('btnLocker');
if(btnLocker) btnLocker.onclick=showLocker;
const btnLockerClose=document.getElementById('btnLockerClose');
if(btnLockerClose) btnLockerClose.onclick=()=>document.getElementById('locker').classList.add('hidden');
const uniformSel=document.getElementById('uniformSel'), uniformColor=document.getElementById('uniformColor');
if(uniformSel){ uniformSel.value=localStorage.getItem('palmUniform')||uniformSel.value;
  uniformSel.onchange=()=>{ localStorage.setItem('palmUniform',uniformSel.value);
    toast('👮 Uniform: '+uniformSel.value,2); }; }
if(uniformColor){ uniformColor.value=localStorage.getItem('palmUniformColor')||uniformColor.value;
  uniformColor.onchange=()=>localStorage.setItem('palmUniformColor',uniformColor.value); }
const btnClayMenu=document.getElementById('btnClayMenu');
if(btnClayMenu) btnClayMenu.onclick=()=>document.getElementById('clayMenu').classList.toggle('hidden');
if(new URLSearchParams(location.search).has('locker')) showLocker();


if (clayGun) clayGunShowcase();
else if (clay) clayPickupShowcase();
window.__patrol = { scene, engine, get car() { return car; }, startShift };
requestAnimationFrame(() => requestAnimationFrame(() => {
  const lo = document.getElementById('loading');
  if (lo) { lo.classList.add('done'); setTimeout(() => lo.remove(), 650); }
}));
