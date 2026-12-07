import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Trans Banjarbakula & DAMRI BDJ Procedural Fleet Livery System for BanjSim.
 * Generates ONE crisp 2048x1536 CanvasTexture atlas (albedo + emissive) at runtime
 * covering 6 authentic Banjarmasin–Banjarbaru–BDJ BRT & airport shuttle liveries:
 *   Row 0: Trans Banjarbakula Koridor 1 (KM 6 – GAMBUT – BANJARBARU, Emerald-Gold)
 *   Row 1: Trans Banjarbakula Koridor 2 (BANDARA SYAMSUDIN NOOR – SIRING, Cyan-Gold)
 *   Row 2: BISKITA Banjarmasin Koridor 3 (KAYU TANGI – ALALAK, Warm Orange-Cream)
 *   Row 3: Teman Bus Kalsel Koridor 4 (PELABUHAN TRISAKTI – LINGKAR SELATAN, Crimson)
 *   Row 4: DAMRI Ekspres Bandara BDJ (BANDARA SYAMSUDIN NOOR – DUTA MALL, Navy-Gold)
 *   Row 5: EV Banjarbakula Listrik (SABILAL MUHTADIN – PASAR LAMA, Mint-Teal)
 */

const N_ROWS = 6;

export const BANJARBAKULA_FLEET_PALETTE = [
  new THREE.Color('#137A54'), // Row 0: Trans Banjarbakula Emerald
  new THREE.Color('#0E6EA8'), // Row 1: Koridor Bandara BDJ Cyan-Blue
  new THREE.Color('#DF6A22'), // Row 2: BISKITA Banjarmasin Orange
  new THREE.Color('#C42E2E'), // Row 3: Teman Bus Kalsel Crimson
  new THREE.Color('#143A78'), // Row 4: DAMRI Bandara BDJ Navy
  new THREE.Color('#00A88A'), // Row 5: EV Banjarbakula Mint-Teal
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
    // Canvas y=0 is top (WebGL v=1), so row index r maps from bottom to top matching shader `(v + row) / N_ROWS`
    const y0 = (N_ROWS - 1 - r) * rowH;

    // 1) Side waist band (0..1024px)
    a.fillStyle = '#f5f7f8';
    a.fillRect(0, y0, 1024 * sc, rowH);
    a.fillStyle = spec.bg;
    a.fillRect(0, y0 + rowH * 0.42, 1024 * sc, rowH * 0.58);
    // Sasirangan-inspired diagonal gold/accent speed stripe
    a.fillStyle = spec.accent;
    a.beginPath();
    a.moveTo(0, y0 + rowH * 0.36);
    a.lineTo(1024 * sc, y0 + rowH * 0.36);
    a.lineTo(1024 * sc, y0 + rowH * 0.45);
    a.lineTo(0, y0 + rowH * 0.45);
    a.closePath();
    a.fill();

    a.fillStyle = spec.bg;
    a.font = `800 ${Math.round(52 * sc)}px system-ui, sans-serif`;
    a.textBaseline = 'middle';
    a.fillText(spec.brand, 46 * sc, y0 + rowH * 0.21);

    a.fillStyle = '#ffffff';
    a.font = `700 ${Math.round(30 * sc)}px system-ui, sans-serif`;
    a.fillText(spec.route, 48 * sc, y0 + rowH * 0.72);

    // 2) Front & Rear LED matrices (1024..1792px)
    a.fillStyle = '#181c22';
    a.fillRect(1024 * sc, y0, 768 * sc, rowH);
    // Top amber LED strip (v:[0.66..0.96] -> top 34% of row)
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

    // Nose & Rear Brand Badge
    a.fillStyle = spec.bg;
    a.fillRect(1036 * sc, y0 + rowH * 0.37, 356 * sc, rowH * 0.27);
    a.fillRect(1420 * sc, y0 + rowH * 0.37, 356 * sc, rowH * 0.35);
    a.fillStyle = '#ffffff';
    a.font = `800 ${Math.round(26 * sc)}px system-ui, sans-serif`;
    a.fillText(spec.brand.slice(0, 18), 1054 * sc, y0 + rowH * 0.50);
    a.fillText(spec.brand.slice(0, 18), 1438 * sc, y0 + rowH * 0.54);

    // Yellow South Kalimantan Commercial Plate ('DA xxxx Bx')
    a.fillStyle = '#f2c12e';
    a.fillRect(1100 * sc, y0 + rowH * 0.72, 226 * sc, rowH * 0.22);
    a.fillRect(1488 * sc, y0 + rowH * 0.76, 220 * sc, rowH * 0.20);
    a.fillStyle = '#111111';
    a.font = `800 ${Math.round(28 * sc)}px monospace`;
    a.fillText(spec.plate, 1126 * sc, y0 + rowH * 0.83);
    a.fillText(spec.plate, 1510 * sc, y0 + rowH * 0.86);

    // 3) Roof Branding Strip (1792..1968px)
    a.fillStyle = spec.bg;
    a.fillRect(1796 * sc, y0, 168 * sc, rowH);
    a.fillStyle = spec.accent;
    a.fillRect(1796 * sc, y0, 18 * sc, rowH);
    a.fillRect(1946 * sc, y0, 18 * sc, rowH);

    // 4) Boarding Door Warm Glow Strip (1968..2048px)
    a.fillStyle = '#ffe5aa';
    a.fillRect(1972 * sc, y0 + rowH * 0.04, 72 * sc, rowH * 0.92);
    e.fillStyle = '#ffcf70';
    e.fillRect(1972 * sc, y0 + rowH * 0.04, 72 * sc, rowH * 0.92);
  }

  return { cvA, cvE };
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
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    clippingPlanes: SLAB_CLIP,
  }), 'banjarbakulaLiv', sh => {
    sh.vertexShader = rep(sh.vertexShader, '#include <common>', `#include <common>
      attribute float aLiv;
      attribute float aDwell;
      attribute float aDoor;
      varying float vDwell;
      varying float vDoor;
      varying vec2 vAtlasUv;`);
    sh.vertexShader = rep(sh.vertexShader, '#include <uv_vertex>', `#include <uv_vertex>
      vDwell = aDwell;
      vDoor = aDoor;
      vec2 _tjUv = vec2(uv.x, (uv.y + clamp(floor(aLiv + 0.5), 0.0, ${(N_ROWS - 1).toFixed(1)})) / ${N_ROWS.toFixed(1)});
      vAtlasUv = _tjUv;
      #ifdef USE_MAP
        vMapUv = _tjUv;
      #endif
      #ifdef USE_EMISSIVEMAP
        vEmissiveMapUv = _tjUv;
      #endif`);
    sh.fragmentShader = rep(sh.fragmentShader, '#include <common>', `#include <common>
      varying float vDwell;
      varying float vDoor;
      varying vec2 vAtlasUv;`);
    sh.fragmentShader = rep(sh.fragmentShader, '#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      vec3 _emS = texture2D(emissiveMap, vAtlasUv).rgb;
      float _ledPow = mix(0.85, 2.25, uNight);
      totalEmissiveRadiance += _emS * _ledPow;`);
  });

  const doorMat = patch(new THREE.MeshBasicMaterial({
    map: emissiveTex,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -3,
    clippingPlanes: SLAB_CLIP,
  }), 'banjarbakulaDoorGlow', sh => {
    sh.vertexShader = rep(sh.vertexShader, '#include <common>', `#include <common>
      attribute float aLiv;
      attribute float aDwell;
      varying float vDwell;
      varying vec2 vAtlasUv;`);
    sh.vertexShader = rep(sh.vertexShader, '#include <uv_vertex>', `#include <uv_vertex>
      vDwell = aDwell;
      vec2 _tjUv = vec2(uv.x, (uv.y + clamp(floor(aLiv + 0.5), 0.0, ${(N_ROWS - 1).toFixed(1)})) / ${N_ROWS.toFixed(1)});
      vAtlasUv = _tjUv;
      #ifdef USE_MAP
        vMapUv = _tjUv;
      #endif`);
    sh.fragmentShader = rep(sh.fragmentShader, '#include <common>', `#include <common>
      varying float vDwell;
      varying vec2 vAtlasUv;`);
    sh.fragmentShader = rep(sh.fragmentShader, '#include <opaque_fragment>', `
      float _dGlow = vDwell * mix(0.35, 1.0, uNight);
      if (_dGlow < 0.02) discard;
      outgoingLight *= (1.4 * _dGlow);
      diffuseColor.a *= _dGlow;
      #include <opaque_fragment>`);
  });

  const N = Math.max(1, maxBuses);
  const mkInst = (geo, material, renderOrder = 0) => {
    const g = geo.clone();
    const liv = new THREE.InstancedBufferAttribute(new Float32Array(N), 1).setUsage(THREE.DynamicDrawUsage);
    const dw = new THREE.InstancedBufferAttribute(new Float32Array(N), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aLiv', liv);
    g.setAttribute('aDwell', dw);
    const m = new THREE.InstancedMesh(g, material, N);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    m.castShadow = false;
    m.receiveShadow = false;
    m.renderOrder = renderOrder;
    m.count = 0;
    scene.add(m);
    return { mesh: m, liv, dw };
  };

  const front = mkInst(buildBusDecalGeoFront(), mat, 1);
  const rear = mkInst(buildBusDecalGeoRear(), mat, 1);
  const frontDoor = mkInst(buildBusDoorGlowGeoFront(), doorMat, 2);
  const rearDoor = mkInst(buildBusDoorGlowGeoRear(), doorMat, 2);

  let nF = 0, nR = 0, nFD = 0, nRD = 0;
  return {
    meshes: [front.mesh, rear.mesh, frontDoor.mesh, rearDoor.mesh],
    beginFrame() { nF = nR = nFD = nRD = 0; },
    pushFront(mat4, livIdx, dwell) {
      if (nF >= N) return;
      front.mesh.setMatrixAt(nF, mat4);
      front.liv.array[nF] = livIdx;
      front.dw.array[nF] = dwell;
      nF++;
      if (dwell > 0.04 && nFD < N) {
        frontDoor.mesh.setMatrixAt(nFD, mat4);
        frontDoor.liv.array[nFD] = livIdx;
        frontDoor.dw.array[nFD] = dwell;
        nFD++;
      }
    },
    pushRear(mat4, livIdx, dwell) {
      if (nR >= N) return;
      rear.mesh.setMatrixAt(nR, mat4);
      rear.liv.array[nR] = livIdx;
      rear.dw.array[nR] = dwell;
      nR++;
      if (dwell > 0.04 && nRD < N) {
        rearDoor.mesh.setMatrixAt(nRD, mat4);
        rearDoor.liv.array[nRD] = livIdx;
        rearDoor.dw.array[nRD] = dwell;
        nRD++;
      }
    },
    endFrame() {
      const sync = (slot, cnt) => {
        slot.mesh.count = cnt;
        slot.mesh.visible = cnt > 0;
        if (cnt > 0) {
          slot.mesh.instanceMatrix.needsUpdate = true;
          slot.liv.needsUpdate = true;
          slot.dw.needsUpdate = true;
        }
      };
      sync(front, nF);
      sync(rear, nR);
      sync(frontDoor, nFD);
      sync(rearDoor, nRD);
    },
    dispose() {
      for (const s of [front, rear, frontDoor, rearDoor]) {
        scene.remove(s.mesh);
        s.mesh.geometry.dispose();
      }
      mat.dispose();
      doorMat.dispose();
      albedoTex.dispose();
      emissiveTex.dispose();
    },
  };
}

export const createTransJakartaLiverySystem = createBanjarbakulaLiverySystem;
