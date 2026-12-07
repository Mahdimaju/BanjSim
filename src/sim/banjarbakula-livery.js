import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Trans Banjarbakula & DAMRI BDJ Procedural Fleet Livery System for BanjSim.
 * Generates ONE crisp 2048x1536 CanvasTexture atlas (albedo + emissive) at runtime
 * covering 6 authentic Banjarmasin–Banjarbaru–BDJ BRT & airport shuttle liveries:
 *   Row 0: Trans Banjarbakula Koridor 1 (KM 6 – GAMBUT – BANJARBARU, Emerald-Gold)
 *   Row 1: Trans Banjarbakula Koridor 2 (SIRING – BANDARA SYAMSUDIN NOOR, Cyan-Gold)
 *   Row 2: BISKITA Banjarmasin Koridor 3 (KAYU TANGI – ALALAK, Warm Orange-Cream)
 *   Row 3: Teman Bus Kalsel Koridor 4 (PELABUHAN TRISAKTI – LINGKAR SELATAN, Crimson)
 *   Row 4: DAMRI Ekspres Bandara BDJ (DUTA MALL – BANDARA SYAMSUDIN NOOR, Navy-Gold)
 *   Row 5: EV Banjarbakula Listrik (SABILAL MUHTADIN – PASAR LAMA, Mint-Teal)
 */

const N_ROWS = 6;

export const BANJARBAKULA_FLEET_PALETTE = [
  new THREE.Color('#137A54'),
  new THREE.Color('#0E6EA8'),
  new THREE.Color('#DF6A22'),
  new THREE.Color('#C42E2E'),
  new THREE.Color('#143A78'),
  new THREE.Color('#00A88A'),
];

export const TJ_FLEET_PALETTE = BANJARBAKULA_FLEET_PALETTE;

const FLEET_ROWS = [
  { bg: '#137a54', accent: '#f0be3c', brand: 'TRANS BANJARBAKULA', route: 'K1  KM 6 — GAMBUT — BANJARBARU', plate: 'DA 7001 BA' },
  { bg: '#0e6ea8', accent: '#ffd24c', brand: 'TRANS BANJARBAKULA', route: 'K2  SIRING — BANDARA BDJ',       plate: 'DA 7012 BB' },
  { bg: '#df6a22', accent: '#fff2cf', brand: 'BISKITA BANJARMASIN', route: 'K3  KAYU TANGI — ALALAK',       plate: 'DA 7024 BC' },
  { bg: '#c42e2e', accent: '#f7d66b', brand: 'TEMAN BUS KALSEL',   route: 'K4  TRISAKTI — LINGKAR SELATAN', plate: 'DA 7035 BD' },
  { bg: '#143a78', accent: '#f4c430', brand: 'DAMRI BANDARA BDJ',  route: 'EKSPRES  DUTA MALL — BDJ',       plate: 'DA 7048 BE' },
  { bg: '#00a88a', accent: '#e6fff7', brand: 'EV BANJARBAKULA',    route: 'K5  SABILAL — PASAR LAMA',       plate: 'DA 7060 BF' },
];

function makeDecalQuad(w, h, u0, u1, v0, v1, rx, ry, rz, tx, ty, tz, isDoor = 0) {
  const g = new THREE.PlaneGeometry(w, h).toNonIndexed();
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const lu = uv.getX(i), lv = uv.getY(i);
    uv.setXY(i, u0 + lu * (u1 - u0), v0 + lv * (v1 - v0));
  }
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(tx, ty, tz);
  const n = g.attributes.position.count;
  const dm = new Float32Array(n);
  dm.fill(isDoor);
  g.setAttribute('aDoor', new THREE.BufferAttribute(dm, 1));
  return g;
}

function buildBusDecalGeoFront() {
  const parts = [];
  parts.push(makeDecalQuad(5.56, 1.06, 0.002, 0.498, 0.01, 0.99, 0, 0, 0, 0.16, 1.18, 1.305, 0));
  parts.push(makeDecalQuad(5.56, 1.06, 0.002, 0.498, 0.01, 0.99, 0, Math.PI, 0, 0.16, 1.18, -1.305, 0));
  parts.push(makeDecalQuad(1.68, 0.25, 0.507, 0.680, 0.668, 0.960, 0, 0, 0, 0.28, 1.98, 1.302, 0));
  parts.push(makeDecalQuad(1.68, 0.25, 0.507, 0.680, 0.668, 0.960, 0, Math.PI, 0, 0.28, 1.98, -1.302, 0));
  parts.push(makeDecalQuad(1.30, 4.35, 0.878, 0.958, 0.02, 0.98, -Math.PI * 0.5, -Math.PI * 0.5, 0, 0.56, 3.612, 0, 0));
  parts.push(makeDecalQuad(2.04, 0.34, 0.506, 0.682, 0.665, 0.960, 0, Math.PI * 0.5, 0.13, 4.735, 2.86, 0, 0));
  parts.push(makeDecalQuad(1.64, 0.32, 0.503, 0.685, 0.355, 0.630, 0, Math.PI * 0.5, 0, 4.875, 1.16, 0, 0));
  parts.push(makeDecalQuad(0.72, 0.21, 0.535, 0.652, 0.045, 0.305, 0, Math.PI * 0.5, 0, 4.875, 0.72, 0, 0));
  return mergeGeometries(parts);
}

function buildBusDecalGeoRear() {
  const parts = [];
  parts.push(makeDecalQuad(6.42, 1.06, 0.002, 0.498, 0.01, 0.99, 0, 0, 0, -0.96, 1.18, 1.305, 0));
  parts.push(makeDecalQuad(6.42, 1.06, 0.002, 0.498, 0.01, 0.99, 0, Math.PI, 0, -0.96, 1.18, -1.305, 0));
  parts.push(makeDecalQuad(1.26, 3.60, 0.878, 0.958, 0.02, 0.98, -Math.PI * 0.5, -Math.PI * 0.5, 0, 0.68, 3.612, 0, 0));
  parts.push(makeDecalQuad(1.88, 0.32, 0.695, 0.868, 0.680, 0.955, 0, -Math.PI * 0.5, 0, -4.645, 2.84, 0, 0));
  parts.push(makeDecalQuad(1.96, 0.56, 0.690, 0.872, 0.265, 0.638, 0, -Math.PI * 0.5, 0, -4.655, 1.62, 0, 0));
  parts.push(makeDecalQuad(0.68, 0.20, 0.728, 0.836, 0.035, 0.235, 0, -Math.PI * 0.5, 0, -4.660, 0.78, 0, 0));
  return mergeGeometries(parts);
}

function buildBusDoorGlowGeoFront() {
  const parts = [];
  for (const sd of [-1, 1]) {
    parts.push(makeDecalQuad(0.98, 1.92, 0.964, 0.996, 0.05, 0.95, 0, sd > 0 ? 0 : Math.PI, 0, 3.68, 1.78, sd * 1.325, 1));
    parts.push(makeDecalQuad(1.36, 1.92, 0.964, 0.996, 0.05, 0.95, 0, sd > 0 ? 0 : Math.PI, 0, -3.48, 1.78, sd * 1.325, 1));
  }
  return mergeGeometries(parts);
}

function buildBusDoorGlowGeoRear() {
  const parts = [];
  for (const sd of [-1, 1]) {
    parts.push(makeDecalQuad(1.36, 1.92, 0.964, 0.996, 0.05, 0.95, 0, sd > 0 ? 0 : Math.PI, 0, 3.28, 1.78, sd * 1.325, 1));
  }
  return mergeGeometries(parts);
}

function buildProceduralBanjarbakulaAtlas(isMobile) {
  const W = isMobile ? 1024 : 2048;
  const H = isMobile ? 768 : 1536;
  const sc = W / 2048;
  const rowH = H / N_ROWS;

  const cvA = document.createElement('canvas');
  cvA.width = W; cvA.height = H;
  const a = cvA.getContext('2d');

  const cvE = document.createElement('canvas');
  cvE.width = W; cvE.height = H;
  const e = cvE.getContext('2d');
  e.fillStyle = '#000000';
  e.fillRect(0, 0, W, H);

  for (let r = 0; r < N_ROWS; r++) {
    const spec = FLEET_ROWS[r];
    /* Row 0 sits at TOP of canvas (canvas y=0 -> WebGL v=1), matching shader `(1.0 - (_row + 1.0) / N_ROWS) + _vIn / N_ROWS` */
    const y0 = r * rowH;

    a.fillStyle = '#f5f7f8';
    a.fillRect(0, y0, 1024 * sc, rowH);
    a.fillStyle = spec.bg;
    a.fillRect(0, y0 + rowH * 0.42, 1024 * sc, rowH * 0.58);
    a.fillStyle = spec.accent;
    a.fillRect(0, y0 + rowH * 0.36, 1024 * sc, rowH * 0.09);

    a.fillStyle = spec.bg;
    a.font = `800 ${Math.round(52 * sc)}px system-ui, sans-serif`;
    a.textBaseline = 'middle';
    a.fillText(spec.brand, 46 * sc, y0 + rowH * 0.21);

    a.fillStyle = '#ffffff';
    a.font = `700 ${Math.round(30 * sc)}px system-ui, sans-serif`;
    a.fillText(spec.route, 48 * sc, y0 + rowH * 0.72);

    a.fillStyle = '#181c22';
    a.fillRect(1024 * sc, y0, 768 * sc, rowH);
    a.fillStyle = '#0c0f12';
    a.fillRect(1036 * sc, y0 + rowH * 0.04, 356 * sc, rowH * 0.30);
    a.fillRect(1420 * sc, y0 + rowH * 0.04, 356 * sc, rowH * 0.30);

    a.fillStyle = '#ffbf3c';
    e.fillStyle = '#ffaa22';
    a.font = `700 ${Math.round(24 * sc)}px monospace`;
    e.font = `700 ${Math.round(24 * sc)}px monospace`;
    a.fillText(spec.route.slice(0, 22), 1048 * sc, y0 + rowH * 0.19);
    e.fillText(spec.route.slice(0, 22), 1048 * sc, y0 + rowH * 0.19);
    a.fillText(spec.route.slice(0, 22), 1432 * sc, y0 + rowH * 0.19);
    e.fillText(spec.route.slice(0, 22), 1432 * sc, y0 + rowH * 0.19);

    a.fillStyle = spec.bg;
    a.fillRect(1036 * sc, y0 + rowH * 0.37, 356 * sc, rowH * 0.27);
    a.fillRect(1420 * sc, y0 + rowH * 0.37, 356 * sc, rowH * 0.35);
    a.fillStyle = '#ffffff';
    a.font = `800 ${Math.round(26 * sc)}px system-ui, sans-serif`;
    a.fillText(spec.brand.slice(0, 18), 1054 * sc, y0 + rowH * 0.50);
    a.fillText(spec.brand.slice(0, 18), 1438 * sc, y0 + rowH * 0.54);

    a.fillStyle = '#f2c12e';
    a.fillRect(1100 * sc, y0 + rowH * 0.72, 226 * sc, rowH * 0.22);
    a.fillRect(1488 * sc, y0 + rowH * 0.76, 220 * sc, rowH * 0.20);
    a.fillStyle = '#111111';
    a.font = `800 ${Math.round(28 * sc)}px monospace`;
    a.fillText(spec.plate, 1126 * sc, y0 + rowH * 0.83);
    a.fillText(spec.plate, 1510 * sc, y0 + rowH * 0.86);

    a.fillStyle = spec.bg;
    a.fillRect(1796 * sc, y0, 168 * sc, rowH);
    a.fillStyle = spec.accent;
    a.fillRect(1796 * sc, y0, 18 * sc, rowH);
    a.fillRect(1946 * sc, y0, 18 * sc, rowH);

    a.fillStyle = '#ffe5aa';
    a.fillRect(1972 * sc, y0 + rowH * 0.04, 72 * sc, rowH * 0.92);
    e.fillStyle = '#ffcf70';
    e.fillRect(1972 * sc, y0 + rowH * 0.04, 72 * sc, rowH * 0.92);
  }

  return { cvA, cvE };
}

/**
 * Geographically authentic Trans Banjarbakula & DAMRI BDJ fleet distribution by corridor.
 */
export function pickBanjarbakulaLiveryForPos(x, z, rng) {
  const r = rng();
  // East / Gambut / Landasan Ulin / Bandara Syamsudin Noor (BDJ) corridor
  if (x > 5500) {
    if (r < 0.40) return 4; // DAMRI Ekspres Bandara BDJ
    if (r < 0.72) return 1; // Trans Banjarbakula Koridor 2 Bandara
    return 0;               // Trans Banjarbakula Koridor 1 Banjarbaru
  }
  // North / Kayu Tangi / ULM / Jembatan Alalak corridor
  if (z < -1800) {
    if (r < 0.45) return 2; // BISKITA Banjarmasin Koridor 3
    if (r < 0.78) return 0; // Trans Banjarbakula Emerald
    return 5;               // EV Banjarbakula Mint
  }
  // West / Pelabuhan Trisakti / Lingkar Selatan / Basirih corridor
  if (x < -1800) {
    if (r < 0.48) return 3; // Teman Bus Kalsel Koridor 4 Trisakti
    if (r < 0.80) return 0; // Trans Banjarbakula Emerald
    return 2;               // BISKITA
  }
  // Downtown Siring / Sabilal Muhtadin / Duta Mall / Jl. Achmad Yani spine
  if (r < 0.30) return 0; // Trans Banjarbakula Emerald
  if (r < 0.52) return 1; // Koridor Bandara BDJ Cyan
  if (r < 0.70) return 5; // EV Banjarbakula Mint
  if (r < 0.84) return 2; // BISKITA Orange
  if (r < 0.94) return 4; // DAMRI Bandara BDJ
  return 3;               // Teman Bus Crimson
}

export function createBanjarbakulaLiverySystem(ctx, maxBuses, slabClip) {
  const { patch, renderer, rep, scene } = ctx;
  const SLAB_CLIP = slabClip || ctx.SLAB_CLIP;
  const maxAniso = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 8;
  const { cvA, cvE } = buildProceduralBanjarbakulaAtlas(!!ctx.MOBILE);

  const albedoTex = new THREE.CanvasTexture(cvA);
  albedoTex.colorSpace = THREE.SRGBColorSpace;
  albedoTex.anisotropy = maxAniso;
  albedoTex.needsUpdate = true;

  const emissiveTex = new THREE.CanvasTexture(cvE);
  emissiveTex.anisotropy = Math.min(4, maxAniso);
  emissiveTex.needsUpdate = true;

  const mat = patch(new THREE.MeshStandardMaterial({
    map: albedoTex,
    emissiveMap: emissiveTex,
    emissive: new THREE.Color('#000000'),
    emissiveIntensity: 1.0,
    roughness: 0.24,
    metalness: 0.10,
    transparent: false,
    depthWrite: true,
    polygonOffset: true,
    polygonOffsetFactor: 0,
    polygonOffsetUnits: -5,
    clippingPlanes: SLAB_CLIP,
    clipShadows: false,
  }), 'tjLivery', sh => {
    sh.vertexShader = rep(sh.vertexShader, '#include <common>', `#include <common>
      attribute vec2 aLivery;
      varying vec2 vAtlasUv;
      varying float vBusY;`);
    sh.vertexShader = rep(sh.vertexShader, '#include <uv_vertex>', `#include <uv_vertex>
      vBusY = position.y;
      float _row = clamp(floor(aLivery.x + 0.5), 0.0, ${(N_ROWS - 1).toFixed(1)});
      float _vIn = mix(0.008, 0.992, uv.y);
      vAtlasUv = vec2(uv.x, (1.0 - (_row + 1.0) / ${N_ROWS.toFixed(1)}) + _vIn / ${N_ROWS.toFixed(1)});`);
    sh.fragmentShader = rep(sh.fragmentShader, '#include <common>', `#include <common>
      varying vec2 vAtlasUv;
      varying float vBusY;`);
    sh.fragmentShader = rep(sh.fragmentShader, '#include <map_fragment>', `#ifdef USE_MAP
      vec4 sampledDiffuseColor = texture2D( map, vAtlasUv );
      diffuseColor *= sampledDiffuseColor;
      #endif
      float _tjWet = wetAt(vWPos.xz);
      float _tjSpray = (1.0 - smoothstep(0.35, 1.15, vBusY)) * _tjWet * 0.14;
      diffuseColor.rgb *= (1.0 - 0.13 * _tjWet - _tjSpray);`);
    sh.fragmentShader = rep(sh.fragmentShader, '#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      float _tjRain = rainAt(vWPos.xz);
      roughnessFactor = mix(roughnessFactor, mix(0.13, 0.19, clamp(_tjRain, 0.0, 1.0)), _tjWet * 0.72);`);
    sh.fragmentShader = rep(sh.fragmentShader, '#include <emissivemap_fragment>', `#ifdef USE_EMISSIVEMAP
      vec4 emissiveColor = texture2D( emissiveMap, vAtlasUv );
      float _tjLed = max(smoothstep(0.05, 0.65, uNight), overcastAt(vWPos.xz) * 0.45);
      totalEmissiveRadiance = emissiveColor.rgb * mix(0.55, 3.00, _tjLed) + diffuseColor.rgb * (0.01 + 0.12 * uNight);
      #endif`);
  });

  const doorMat = patch(new THREE.MeshStandardMaterial({
    map: albedoTex,
    emissiveMap: emissiveTex,
    emissive: new THREE.Color('#000000'),
    emissiveIntensity: 1.0,
    roughness: 0.4,
    metalness: 0.0,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: 0,
    polygonOffsetUnits: -6,
    clippingPlanes: SLAB_CLIP,
    clipShadows: false,
  }), 'tjDoorGlow', sh => {
    sh.vertexShader = rep(sh.vertexShader, '#include <common>', `#include <common>
      attribute vec2 aLivery;
      varying float vDwell;
      varying vec2 vAtlasUv;`);
    sh.vertexShader = rep(sh.vertexShader, '#include <uv_vertex>', `#include <uv_vertex>
      vDwell = aLivery.y;
      float _row = clamp(floor(aLivery.x + 0.5), 0.0, ${(N_ROWS - 1).toFixed(1)});
      float _vIn = mix(0.008, 0.992, uv.y);
      vAtlasUv = vec2(uv.x, (1.0 - (_row + 1.0) / ${N_ROWS.toFixed(1)}) + _vIn / ${N_ROWS.toFixed(1)});`);
    sh.fragmentShader = rep(sh.fragmentShader, '#include <common>', `#include <common>
      varying float vDwell;
      varying vec2 vAtlasUv;`);
    sh.fragmentShader = rep(sh.fragmentShader, '#include <map_fragment>', `#ifdef USE_MAP
      if (vDwell < 0.03) discard;
      vec4 sampledDiffuseColor = texture2D( map, vAtlasUv );
      diffuseColor *= sampledDiffuseColor;
      diffuseColor.a *= vDwell * 0.72;
      #endif`);
    sh.fragmentShader = rep(sh.fragmentShader, '#include <emissivemap_fragment>', `#ifdef USE_EMISSIVEMAP
      vec4 emissiveColor = texture2D( emissiveMap, vAtlasUv );
      totalEmissiveRadiance = emissiveColor.rgb * vDwell * (0.95 + 2.1 * uNight);
      #endif`);
  });

  const N = Math.max(1, maxBuses);
  const geoF = buildBusDecalGeoFront();
  const geoR = buildBusDecalGeoRear();
  const geoDF = buildBusDoorGlowGeoFront();
  const geoDR = buildBusDoorGlowGeoRear();
  const attrF = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2);
  const attrR = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2);
  const attrDF = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2);
  const attrDR = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2);
  attrF.setUsage(THREE.DynamicDrawUsage);
  attrR.setUsage(THREE.DynamicDrawUsage);
  attrDF.setUsage(THREE.DynamicDrawUsage);
  attrDR.setUsage(THREE.DynamicDrawUsage);
  geoF.setAttribute('aLivery', attrF);
  geoR.setAttribute('aLivery', attrR);
  geoDF.setAttribute('aLivery', attrDF);
  geoDR.setAttribute('aLivery', attrDR);

  const frontMesh = new THREE.InstancedMesh(geoF, mat, N);
  const rearMesh = new THREE.InstancedMesh(geoR, mat, N);
  const frontDoorMesh = new THREE.InstancedMesh(geoDF, doorMat, N);
  const rearDoorMesh = new THREE.InstancedMesh(geoDR, doorMat, N);
  for (const m of [frontMesh, rearMesh]) {
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    m.frustumCulled = false;
    m.castShadow = false;
    m.receiveShadow = true;
    m.userData.dyn = true;
    scene.add(m);
  }
  for (const m of [frontDoorMesh, rearDoorMesh]) {
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    m.frustumCulled = false;
    m.castShadow = false;
    m.receiveShadow = false;
    m.userData.dyn = true;
    m.renderOrder = 2;
    scene.add(m);
  }

  let _nDF = 0;
  let _nDR = 0;

  function pickLiveryForPos(x, z, rng) {
    return pickBanjarbakulaLiveryForPos(x, z, rng);
  }

  function updateBusFront(idx, mat4, rowIdx, dwellGlow) {
    if (idx < 0 || idx >= N) return;
    frontMesh.setMatrixAt(idx, mat4);
    attrF.array[idx * 2] = rowIdx;
    attrF.array[idx * 2 + 1] = dwellGlow;
    if (dwellGlow > 0.03 && _nDF < N) {
      frontDoorMesh.setMatrixAt(_nDF, mat4);
      attrDF.array[_nDF * 2] = rowIdx;
      attrDF.array[_nDF * 2 + 1] = dwellGlow;
      _nDF++;
    }
  }

  function updateBusRear(idx, mat4, rowIdx, dwellGlow) {
    if (idx < 0 || idx >= N) return;
    rearMesh.setMatrixAt(idx, mat4);
    attrR.array[idx * 2] = rowIdx;
    attrR.array[idx * 2 + 1] = dwellGlow;
    if (dwellGlow > 0.03 && _nDR < N) {
      rearDoorMesh.setMatrixAt(_nDR, mat4);
      attrDR.array[_nDR * 2] = rowIdx;
      attrDR.array[_nDR * 2 + 1] = dwellGlow;
      _nDR++;
    }
  }

  function _upload(attr, count) {
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, count * attr.itemSize);
    attr.needsUpdate = true;
  }

  function finalize(nF, nR, show) {
    const cf = show ? Math.min(nF, N) : 0;
    const cr = show ? Math.min(nR, N) : 0;
    const cdf = show ? Math.min(_nDF, N) : 0;
    const cdr = show ? Math.min(_nDR, N) : 0;
    _nDF = 0;
    _nDR = 0;

    frontMesh.count = cf;
    rearMesh.count = cr;
    frontMesh.visible = cf > 0;
    rearMesh.visible = cr > 0;
    if (cf > 0) {
      _upload(frontMesh.instanceMatrix, cf);
      _upload(attrF, cf);
    }
    if (cr > 0) {
      _upload(rearMesh.instanceMatrix, cr);
      _upload(attrR, cr);
    }

    frontDoorMesh.count = cdf;
    rearDoorMesh.count = cdr;
    frontDoorMesh.visible = cdf > 0;
    rearDoorMesh.visible = cdr > 0;
    if (cdf > 0) {
      _upload(frontDoorMesh.instanceMatrix, cdf);
      _upload(attrDF, cdf);
    }
    if (cdr > 0) {
      _upload(rearDoorMesh.instanceMatrix, cdr);
      _upload(attrDR, cdr);
    }
  }

  function dispose() {
    for (const m of [frontMesh, rearMesh, frontDoorMesh, rearDoorMesh]) {
      scene.remove(m);
      m.geometry.dispose();
    }
    mat.dispose();
    doorMat.dispose();
    albedoTex.dispose();
    emissiveTex.dispose();
  }

  return {
    frontMesh,
    rearMesh,
    frontDoorMesh,
    rearDoorMesh,
    pickLiveryForPos,
    updateBusFront,
    updateBusRear,
    finalize,
    dispose,
  };
}

export const createTransJakartaLiverySystem = createBanjarbakulaLiverySystem;
