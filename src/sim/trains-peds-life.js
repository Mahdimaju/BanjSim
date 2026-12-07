import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BANJSIM_ANCHORS } from '../core/banjsim-datum.js';
import { createTransJakartaNpcController } from './transjakarta-npc-events.js';

export async function initTrainsPedsLife(ctx) {
  const {
    CFD_EDGES, CFG, CITY_SCHED, DRIVE_E, HALTE_OSM, HSTAND, OJOL, PL, R, RAILPL, REC, ROADS, SLAB_CLIP, STOPS, SX0, SX1, SZ0, SZ1, U, VGEO, WORLD_ANCHORS, _isThamrinSudirman, beamGeo, centroid, colorize, fillAttr, inBld, inRing, inView, loaderSet, nkey, orient, patch, pick, pts2, rainAtSafe, renderer, rep, roadNear, rr, scene, sigState, spireM, tick0, toXZ, vehMat, windAt
  } = ctx;
/* Banjarmasin has no KRL/MRT/LRT railways — clean zero-rail stub preserving ctx contract! */
const TRAINS = [];
const RAIL_STATIONS = [];
const TRAIN_MESHES = [];
const railCrossings = { update() {}, summary: () => ({ crossings: 0, active: 0 }) };
const stepTrain = () => {};
const trainAt = () => null;
const trainAtInto = () => false;
const _pedAt = new Float32Array(4), _pedOpts = [];


/* ============================================================================
   PEJALAN KAKI JAKARTA: GRAF TROTOAR BERSIH + ZEBRA CROSS + KURSI/BANGKU NYATA
   - 100% trotoar bebas aspal & gedung (WORLD_ANCHORS.sidewalks + pure footway)
   - Menyeberang nyata di zebra cross (tunggu lampu merah kendaraan -> langkah cepat -> mobil mengalah!)
   - Duduk HANYA di bangku/kursi/warung/amfiteater nyata (WORLD_ANCHORS.seats, NOL duduk di udara!)
   - Gestur hidup: jalan, lari jogging, ngobrol berpasangan, cek HP/foto, toleh kiri-kanan di zebra cross, duduk
   ============================================================================ */
loaderSet('Pejalan kaki & kehidupan kota…', 0.82); await tick0();

const MONAS_C = toXZ(...BANJSIM_ANCHORS.menaraPandang);
const HI_C = toXZ(...BANJSIM_ANCHORS.dutaMall);
const HALTE_DECKS = WORLD_ANCHORS?.halteDecks || [];
const SEATS = WORLD_ANCHORS?.seats || [];
const CROSSWALKS = WORLD_ANCHORS?.crosswalks || [];
const SIDEWALKS = WORLD_ANCHORS?.sidewalks || [];

const inMonasBlocked = () => false;
const inHalteDeck = (deckId, x, z) => {
  if (deckId == null || deckId < 0 || deckId >= HALTE_DECKS.length) return false;
  const d = HALTE_DECKS[deckId];
  if (d.kind === 'disc') return Math.hypot(x - d.cx, z - d.cz) <= d.r;
  if (d.kind === 'poly') return inRing(x, z, d.ring);
  if (d.kind === 'obb') {
    const dx = x - d.cx, dz = z - d.cz;
    return Math.abs(dx * d.tx + dz * d.tz) <= d.hl && Math.abs(dx * d.nx + dz * d.nz) <= d.hw;
  }
  return false;
};
const pointBlockedGround = (x, z, pad = 0.55) => {
  if (roadNear(x, z, -1, pad)) return true;
  if (inBld && inBld(x, z, Math.max(0.35, pad * 0.75))) return true;
  if (inMonasBlocked(x, z)) return true;
  return false;
};
const segmentClearOfRoad = (x0, z0, x1, z1, pad = 0.50) => {
  const dist = Math.hypot(x1 - x0, z1 - z0);
  const steps = Math.max(2, Math.ceil(dist / 2.0));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (pointBlockedGround(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, pad)) return false;
  }
  return true;
};

/* --- Spatial Index Kursi & Bangku Nyata (WORLD_ANCHORS.seats) --- */
const SEAT_CELL = 28, SEAT_GRID = new Map();
for (let i = 0; i < SEATS.length; i++) {
  const st = SEATS[i];
  st.occ = -1;
  const k = Math.floor(st.x / SEAT_CELL) + ',' + Math.floor(st.z / SEAT_CELL);
  if (!SEAT_GRID.has(k)) SEAT_GRID.set(k, []);
  SEAT_GRID.get(k).push(i);
}
function reserveNearestSeat(pedId, x, z, maxR = 14, allowedKinds = null, skipRoadCheck = false) {
  const cx0 = Math.floor(x / SEAT_CELL), cz0 = Math.floor(z / SEAT_CELL);
  const radC = Math.ceil(maxR / SEAT_CELL);
  let bestIdx = -1, bestD = maxR;
  for (let dx = -radC; dx <= radC; dx++) {
    for (let dz = -radC; dz <= radC; dz++) {
      const list = SEAT_GRID.get((cx0 + dx) + ',' + (cz0 + dz));
      if (!list) continue;
      for (let i = 0; i < list.length; i++) {
        const idx = list[i], st = SEATS[idx];
        if (st.occ >= 0) continue;
        if (allowedKinds && !allowedKinds.has(st.kind)) continue;
        const d = Math.hypot(st.x - x, st.z - z);
        if (d >= bestD) continue;
        if (!skipRoadCheck && st.y < 0.75 && !segmentClearOfRoad(x, z, st.x, st.z, 0.35)) continue;
        bestD = d; bestIdx = idx;
      }
    }
  }
  if (bestIdx >= 0) SEATS[bestIdx].occ = pedId;
  return bestIdx;
}
const releaseSeat = p => {
  if (p.seatIdx >= 0 && p.seatIdx < SEATS.length && SEATS[p.seatIdx].occ === p.id) SEATS[p.seatIdx].occ = -1;
  p.seatIdx = -1;
};

/* --- Graf Trotoar Bersih + Jalur Pejalan Kaki Murni + Zebra Cross --- */
const PURE_FOOT = new Set(['footway', 'pedestrian', 'path', 'steps']);
const WALK_SEGS = [], XW_SEGS = [];
const addWalkSeg = (pl, y, kind, c, name, extra = null) => {
  if (!pl || pl.L < 2.2) return null;
  pl.atInto(pl.L * 0.5, _pedAt);
  const seg = {
    id: WALK_SEGS.length, pl, y, kind, c,
    isCfd: _isThamrinSudirman(_pedAt[0], _pedAt[1], name),
    midX: _pedAt[0], midZ: _pedAt[1],
    p0: pl.p[0], p1: pl.p[pl.p.length - 1],
    out: [[], []], midXws: null, midExit: [null, null],
    xw: extra?.xw || null
  };
  WALK_SEGS.push(seg);
  return seg;
};
for (let i = 0; i < SIDEWALKS.length; i++) {
  const sw = SIDEWALKS[i];
  addWalkSeg(sw.pl, sw.y ?? 0.235, 'sw', sw.c || 'sidewalk', sw.n || '');
}
for (let i = 0; i < ROADS.length; i++) {
  const rd = ROADS[i], r = rd.r;
  if (!PURE_FOOT.has(r.c) || r.y || r.underpass || rd.pl.L < 6.0) continue;
  rd.pl.atInto(rd.pl.L * 0.5, _pedAt);
  if (roadNear(_pedAt[0], _pedAt[1], -1, 0.20) || inMonasBlocked(_pedAt[0], _pedAt[1])) continue;
  addWalkSeg(rd.pl, Math.max(0.23, rd.y0 + 0.02), 'foot', r.c, r.n || '');
}
const NON_XW_COUNT = WALK_SEGS.length;
for (let i = 0; i < CROSSWALKS.length; i++) {
  const xw = CROSSWALKS[i];
  if (!xw.pl || xw.pl.L < 2.2) continue;
  const seg = addWalkSeg(xw.pl, 0.245, 'xw', 'crosswalk', '', { xw });
  if (seg) XW_SEGS.push(seg);
}

/* Spatial endpoint stitching (Trotoar <-> Trotoar aman aspal, Zebra Cross <-> Trotoar 2 arah + mid-block!) */
{
  const EP_CELL = 14, epGrid = new Map();
  const addEp = (seg, endIdx) => {
    const p = endIdx === 0 ? seg.p0 : seg.p1;
    const k = Math.floor(p[0] / EP_CELL) + ',' + Math.floor(p[1] / EP_CELL);
    if (!epGrid.has(k)) epGrid.set(k, []);
    epGrid.get(k).push([seg, endIdx, p[0], p[1]]);
  };
  for (let i = 0; i < NON_XW_COUNT; i++) { addEp(WALK_SEGS[i], 0); addEp(WALK_SEGS[i], 1); }

  /* 1) Sambung ujung trotoar/footway sesama sisi jalan (<= 4.5 m & tidak memotong aspal!) */
  for (let i = 0; i < NON_XW_COUNT; i++) {
    const sA = WALK_SEGS[i];
    for (let eA = 0; eA < 2; eA++) {
      const pA = eA === 0 ? sA.p0 : sA.p1;
      const gx = Math.floor(pA[0] / EP_CELL), gz = Math.floor(pA[1] / EP_CELL);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const list = epGrid.get((gx + dx) + ',' + (gz + dz));
        if (!list) continue;
        for (let j = 0; j < list.length; j++) {
          const [sB, eB, bx, bz] = list[j];
          if (sB.id <= sA.id) continue;
          const d = Math.hypot(bx - pA[0], bz - pA[1]);
          if (d <= 4.6 && (d < 1.8 || !roadNear((pA[0] + bx) * 0.5, (pA[1] + bz) * 0.5, -1, 0.10))) {
            sA.out[eA].push({ seg: sB, enterEnd: eB });
            sB.out[eB].push({ seg: sA, enterEnd: eA });
          }
        }
      }
    }
  }

  /* 2) Sambung ujung zebra cross ke ujung trotoar (<= 11.5 m) + mid-block trotoar panjang! */
  const swSegGrid = new Map(), SW_CELL = 36;
  for (let i = 0; i < NON_XW_COUNT; i++) {
    const seg = WALK_SEGS[i];
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const p of seg.pl.p) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < z0) z0 = p[1]; if (p[1] > z1) z1 = p[1]; }
    for (let cx = Math.floor((x0 - 8) / SW_CELL); cx <= Math.floor((x1 + 8) / SW_CELL); cx++) {
      for (let cz = Math.floor((z0 - 8) / SW_CELL); cz <= Math.floor((z1 + 8) / SW_CELL); cz++) {
        const k = cx + ',' + cz; if (!swSegGrid.has(k)) swSegGrid.set(k, []); swSegGrid.get(k).push(seg);
      }
    }
  }
  const projSeg = (pl, x, z) => {
    let bestD = 1e9, bestS = 0;
    const pts = pl.p;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
      const u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
      const d = Math.hypot(a[0] + dx * u - x, a[1] + dz * u - z);
      if (d < bestD) { bestD = d; bestS = pl.c[i] + u * Math.sqrt(l2); }
    }
    return [bestD, bestS];
  };
  for (let i = 0; i < XW_SEGS.length; i++) {
    const xwSeg = XW_SEGS[i];
    for (let eX = 0; eX < 2; eX++) {
      const pX = eX === 0 ? xwSeg.p0 : xwSeg.p1;
      const gx = Math.floor(pX[0] / EP_CELL), gz = Math.floor(pX[1] / EP_CELL);
      const nearEps = [];
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const list = epGrid.get((gx + dx) + ',' + (gz + dz));
        if (!list) continue;
        for (let j = 0; j < list.length; j++) {
          const [sB, eB, bx, bz] = list[j];
          const d = Math.hypot(bx - pX[0], bz - pX[1]);
          if (d <= 11.5) nearEps.push([d, sB, eB]);
        }
      }
      nearEps.sort((a, b) => a[0] - b[0]);
      for (let j = 0; j < Math.min(3, nearEps.length); j++) {
        const [, sB, eB] = nearEps[j];
        xwSeg.out[eX].push({ seg: sB, enterEnd: eB });
        sB.out[eB].push({ seg: xwSeg, enterEnd: eX });
      }
      /* Cek sambungan mid-block pada trotoar panjang di dekat ujung zebra cross */
      const cands = swSegGrid.get(Math.floor(pX[0] / SW_CELL) + ',' + Math.floor(pX[1] / SW_CELL)) || [];
      let bestMidD = 7.2, bestMidSeg = null, bestMidS = 0;
      for (let j = 0; j < cands.length; j++) {
        const sw = cands[j];
        const [d, s] = projSeg(sw.pl, pX[0], pX[1]);
        if (d < bestMidD && s > 3.5 && s < sw.pl.L - 3.5) { bestMidD = d; bestMidSeg = sw; bestMidS = s; }
      }
      if (bestMidSeg) {
        if (!bestMidSeg.midXws) bestMidSeg.midXws = [];
        bestMidSeg.midXws.push({ s: bestMidS, xwSeg, enterEnd: eX });
        xwSeg.midExit[eX] = { seg: bestMidSeg, s: bestMidS };
      }
    }
  }
}

/* ============================================================================
   GEOMETRI PEJALAN KAKI BARU: SENDI SIKU + TAS RANSEL OPSIONAL + SILUET HALUS
   aPart: 0=torso, 1=kepala+rambut/hijab, 2=panggul+sabuk, 3/4=paha L/R, 5/6=betis+sepatu L/R,
          7/8=lengan atas L/R, 9=ransel komuter opsional, 10/11=lengan bawah+tangan L/R (tekuk siku!)
   ============================================================================ */
const pedGeo = (() => {
  const gs = [];
  const part = (g, id, col, paint) => {
    if (g.attributes.uv) g.deleteAttribute('uv');
    const n = g.index ? g.toNonIndexed() : g;
    if (!n.attributes.normal) n.computeVertexNormals();
    colorize(n, () => col);
    fillAttr(n, 'aPart', 1, [id]);
    fillAttr(n, 'aPaint', 1, [paint]);
    gs.push(n);
  };
  const SK = [0.64, 0.46, 0.34], PN = [1, 1, 1];
  /* Lean 4-sided tapered limbs (~148 tris/ped vs 604 tris/ped -> saves 5.2M tris while keeping all 12 animated joints!) */
  const limb = (rTop, rBot, h, x, y, z, sx = 1, sz = 1) => new THREE.CylinderGeometry(rTop, rBot, h, 4).scale(sx, 1, sz).translate(x, y, z);
  const V2 = (a, b) => new THREE.Vector2(a, b);
  /* Torso pahatan berpinggang-bahu */
  part(new THREE.LatheGeometry([
    V2(0.01, 0.91), V2(0.145, 0.94), V2(0.142, 1.13),
    V2(0.192, 1.40), V2(0.062, 1.50)
  ], 5).scale(0.68, 1, 1.08), 0, [1, 1, 1], 1);
  /* Kepala oval + rambut/hijab tudung */
  part(new THREE.SphereGeometry(0.104, 5, 4).scale(0.96, 1.12, 0.92).translate(0, 1.61, 0), 1, SK, 0);
  part(new THREE.SphereGeometry(0.114, 5, 3, 0, Math.PI * 2, 0, 1.68).scale(1.03, 1.06, 0.96).translate(-0.012, 1.625, 0), 1, [0.08, 0.06, 0.05], 0);
  /* Panggul */
  part(limb(0.115, 0.11, 0.24, 0, 0.895, 0, 0.86, 1.34), 2, PN, 2);
  /* Paha, betis & sneakers */
  for (const [sd, th, sn] of [[1, 3, 5], [-1, 4, 6]]) {
    part(limb(0.074, 0.064, 0.38, 0, 0.70, 0.092 * sd), th, PN, 2);
    part(limb(0.058, 0.048, 0.40, 0, 0.27, 0.092 * sd), sn, PN, 2);
    part(new THREE.BoxGeometry(0.22, 0.082, 0.105).translate(0.052, 0.044, 0.092 * sd), sn, [0.14, 0.14, 0.16], 0);
  }
  /* Lengan atas (7/8) & lengan bawah+tangan (10/11) */
  for (const [sd, upId, loId] of [[1, 7, 10], [-1, 8, 11]]) {
    part(limb(0.048, 0.042, 0.24, 0, 1.285, 0.238 * sd), upId, [1, 1, 1], 1);
    part(limb(0.040, 0.034, 0.26, 0, 0.98, 0.242 * sd), loId, SK, 0);
  }
  /* Ransel komuter opsional (aPart = 9) */
  part(new THREE.BoxGeometry(0.16, 0.35, 0.25).translate(-0.16, 1.20, 0), 9, [0.16, 0.19, 0.25], 0);
  return mergeGeometries(gs);
})();

const pedMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, clippingPlanes: SLAB_CLIP, clipShadows: true }), 'ped3', sh => {
  sh.vertexShader = rep(sh.vertexShader, '#include <common>', `#include <common>
    attribute vec4 aPed; attribute float aPart; attribute float aPaint; varying float vPedY;
    vec2 rotP(vec2 p, vec2 c, float a){ p -= c; float s = sin(a), co = cos(a); return vec2(co * p.x - s * p.y, s * p.x + co * p.y) + c; }`);
  sh.vertexShader = rep(sh.vertexShader, '#include <begin_vertex>', `#include <begin_vertex>
    vPedY = position.y;
    float _pedZoomK = smoothstep(0.88, 1.36, uZoom);
    /* aPed = (phase, mv, sitK, actMode: 0=jalan/diam, 1=ngobrol, 2=HP/foto, 3=jogging, 4=tunggu zebra cross/halte) */
    float mv = aPed.y, sitK = aPed.z, actM = aPed.w;
    float isJog = step(2.5, actM) * step(actM, 3.5) * mv;
    float isChat = step(0.5, actM) * step(actM, 1.5) * (1.0 - mv);
    float isPhone = step(1.5, actM) * step(actM, 2.5) * (1.0 - mv);
    float isWaitXw = step(3.5, actM) * (1.0 - mv);
    float freq = mix(5.8, 8.8, isJog);
    float ph = uTime * freq + aPed.x, idle = (1.0 - mv) * (1.0 - sitK);
    float sd = (aPart == 3.0 || aPart == 5.0 || aPart == 7.0 || aPart == 10.0) ? 1.0 : -1.0;
    float legPh = ph + (sd > 0.0 ? 0.0 : 3.14159);
    float thWalk = mix(0.44, 0.72, isJog) * sin(legPh) * mv;
    float knWalk = mix(0.76, 1.22, isJog) * max(0.0, cos(legPh)) * mv;
    /* Duduk mulus pada bangku/kursi nyata (paha +1.42 rad, betis -1.38 rad) */
    float th = mix(thWalk, 1.42, sitK);
    float knee = mix(knWalk, 1.38, sitK);
    /* Ransel komuter opsional (hilang mulus saat duduk agar tak menembus sandaran bangku!) */
    if (aPart > 8.5 && aPart < 9.5) {
      float hasBag = step(0.62, fract(aPed.x * 0.517)) * (1.0 - step(0.25, sitK));
      transformed *= hasBag;
    }
    if (aPart == 5.0 || aPart == 6.0) {
      transformed.xy = rotP(transformed.xy, vec2(0.0, 0.48), -knee);
      transformed.xy = rotP(transformed.xy, vec2(0.0, 0.92), th);
    } else if (aPart == 3.0 || aPart == 4.0) {
      transformed.xy = rotP(transformed.xy, vec2(0.0, 0.92), th);
    } else if (aPart == 7.0 || aPart == 8.0 || aPart == 10.0 || aPart == 11.0) {
      float armW = -mix(0.36, 0.72, isJog) * sin(legPh) * mv + idle * 0.05 * sin(uTime * 1.1 + aPed.x * 3.0 + sd);
      float armChat = (0.30 + 0.24 * sin(uTime * 3.6 + aPed.x * 2.0 + sd * 1.5)) * isChat;
      float armPhone = (sd > 0.0 ? 0.42 : 0.24) * isPhone;
      float armSit = (0.28 + 0.08 * sin(uTime * 1.6 + aPed.x + sd)) * sitK * (1.0 - max(isChat, isPhone) * 0.5);
      float arm = armW + armChat + armPhone + armSit;
      if (aPart == 10.0 || aPart == 11.0) {
        float elbW = (0.18 + 0.22 * max(0.0, -sin(legPh))) * mv;
        float elbJog = 1.28 * isJog;
        float elbChat = (0.88 + 0.36 * sin(uTime * 3.8 + aPed.x * 2.3 - sd)) * isChat;
        float elbPhone = (sd > 0.0 ? 1.48 : 1.08) * isPhone;
        float elbSit = 0.86 * sitK;
        float elbow = max(max(elbW, elbJog), max(max(elbChat, elbPhone), elbSit));
        transformed.xy = rotP(transformed.xy, vec2(0.0, 1.15), elbow);
      }
      transformed.xy = rotP(transformed.xy, vec2(0.0, 1.42), arm);
    }
    if (aPart == 1.0) {
      float lookIdle = (idle + sitK * 0.5) * 0.62 * sin(uTime * 0.44 + aPed.x * 5.0) * smoothstep(0.25, 0.9, sin(uTime * 0.24 + aPed.x));
      float lookXw = isWaitXw * 0.84 * sin(uTime * 1.65 + aPed.x * 3.0);
      float look = mix(lookIdle, lookXw, isWaitXw);
      float nod = (isChat * 0.14 * sin(uTime * 3.2 + aPed.x) - isPhone * 0.24);
      vec2 hz = transformed.xz; float s = sin(look), c = cos(look); transformed.xz = vec2(c * hz.x - s * hz.y, s * hz.x + c * hz.y);
      transformed.xy = rotP(transformed.xy, vec2(0.0, 1.50), nod);
    }
    if (aPart != 3.0 && aPart != 4.0 && aPart != 5.0 && aPart != 6.0) {
      transformed.y += abs(cos(ph)) * mix(0.045, 0.085, isJog) * mv;
      transformed.z += (idle + isChat * 0.6) * 0.032 * sin(uTime * 0.65 + aPed.x * 2.0) * (transformed.y / 1.6);
      transformed.x += (mv * mix(0.04, 0.12, isJog) - sitK * 0.04) * (transformed.y - 0.9);
    }
    transformed.y -= sitK * 0.38;
    transformed *= _pedZoomK;`);
  sh.vertexShader = rep(sh.vertexShader, '#include <color_vertex>', `vColor = vec3(1.0); vColor *= color;
    #ifdef USE_INSTANCING_COLOR
    float hp = fract(aPed.x * 0.159), h2 = fract(aPed.x * 0.371), h3 = fract(aPed.x * 0.713);
    vec3 pants = hp < 0.24 ? vec3(0.08, 0.09, 0.12) : hp < 0.44 ? vec3(0.11, 0.15, 0.24) : hp < 0.60 ? vec3(0.32, 0.28, 0.22) : hp < 0.76 ? vec3(0.20, 0.28, 0.40) : hp < 0.88 ? vec3(0.22, 0.23, 0.25) : vec3(0.18, 0.15, 0.12);
    float isSkin = step(aPaint, 0.5) * step(0.30, color.r);
    vec3 skinTone = mix(vec3(0.84, 0.76, 0.68), vec3(1.16, 1.08, 0.98), h2);
    float isHairCap = step(0.5, aPart) * step(aPart, 1.5) * step(1.54, position.y) * step(color.r, 0.20);
    vec3 hijabCol = h3 < 0.16 ? vec3(0.72, 0.47, 0.51) : h3 < 0.32 ? vec3(0.85, 0.80, 0.72) : h3 < 0.48 ? vec3(0.15, 0.23, 0.36) : h3 < 0.64 ? vec3(0.42, 0.52, 0.44) : h3 < 0.80 ? vec3(0.46, 0.16, 0.21) : vec3(0.74, 0.58, 0.24);
    float hasHijab = isHairCap * step(h2, 0.38);
    float isShirt = step(0.5, aPaint) * step(aPaint, 1.5);
    float batikPat = step(0.78, h3) * (0.86 + 0.28 * sin(position.y * 36.0 + position.z * 28.0 + aPed.x));
    vec3 shirtCol = instanceColor.xyz * (isShirt * step(0.78, h3) > 0.5 ? mix(vec3(1.0), vec3(0.86, 0.68, 0.48) * batikPat, 0.55) : vec3(1.0));
    vColor = aPaint > 1.5 ? vColor * pants : (hasHijab > 0.5 ? hijabCol : vColor * mix(mix(vec3(1.0), skinTone, isSkin), shirtCol, aPaint));
    #endif`);
  sh.fragmentShader = rep(sh.fragmentShader, '#include <common>', '#include <common>\nvarying float vPedY;');
  sh.fragmentShader = rep(sh.fragmentShader, '#include <aomap_fragment>', `#include <aomap_fragment>
    {
      float _footAO = mix(0.58, 1.0, smoothstep(0.0, 0.38, vPedY));
      reflectedLight.indirectDiffuse *= _footAO;
      float _litP = smoothstep(0.02, 0.22, dot(reflectedLight.directDiffuse, vec3(0.2126, 0.7152, 0.0722)));
      vec3 _Vp = normalize(vViewPosition), _Np = normalize(normal);
      float _clothRim = pow(1.0 - clamp(dot(_Np, _Vp), 0.0, 1.0), 2.2) * smoothstep(0.75, 1.55, vPedY);
      reflectedLight.directDiffuse += diffuseColor.rgb * uSunCol * _clothRim * _litP * 0.58 * (1.0 - uNight * 0.9) * (1.0 - uCel);
    }`);
});

/* ---- SIMPUL KEPADATAN SE-BANJARMASIN HINGGA BANDARA SYAMSUDIN NOOR ---- */
const JAK_HUBS = [
  { name: 'Siring Menara Pandang',       p: toXZ(...BANJSIM_ANCHORS.menaraPandang),      r: 240, w: 8.8, stand: 92 },
  { name: 'Patung Bekantan & Siring',    p: toXZ(...BANJSIM_ANCHORS.patungBekantan),     r: 200, w: 8.2, stand: 74 },
  { name: 'Masjid Raya Sabilal Muhtadin',p: toXZ(...BANJSIM_ANCHORS.sabilalMuhtadin),    r: 250, w: 7.8, stand: 88 },
  { name: 'Balai Kota & Sudimampir',     p: toXZ(...BANJSIM_ANCHORS.balaiKota),          r: 220, w: 7.2, stand: 64 },
  { name: 'Duta Mall Banjarmasin',       p: toXZ(...BANJSIM_ANCHORS.dutaMall),           r: 260, w: 9.2, stand: 108 },
  { name: 'RSUD Ulin & Jl. A. Yani Km 2',p: toXZ(...BANJSIM_ANCHORS.rsudUlin),           r: 210, w: 7.0, stand: 54 },
  { name: 'Pasar Lama & Jl. Sulawesi',   p: toXZ(...BANJSIM_ANCHORS.jembatanPasarLama),  r: 220, w: 7.4, stand: 62 },
  { name: 'Sentra Antasari & Pasar Baru',p: toXZ(...BANJSIM_ANCHORS.jembatanAntasari),   r: 230, w: 8.0, stand: 76 },
  { name: 'Taman Kamboja Banjarmasin',   p: toXZ(114.5975, -3.3208),                     r: 210, w: 7.4, stand: 68 },
  { name: 'Kampus ULM & Kayu Tangi',     p: toXZ(...BANJSIM_ANCHORS.bundaranKayuTangi),  r: 280, w: 8.2, stand: 82 },
  { name: 'Jembatan Sungai Alalak',      p: toXZ(...BANJSIM_ANCHORS.jembatanAlalak),     r: 210, w: 6.4, stand: 42 },
  { name: 'Pasar Terapung Muara Kuin',   p: toXZ(...BANJSIM_ANCHORS.pasarTerapungKuin),  r: 220, w: 7.0, stand: 58 },
  { name: 'Pelabuhan Trisakti Barito',   p: toXZ(...BANJSIM_ANCHORS.pelabuhanTrisakti),  r: 250, w: 6.6, stand: 52 },
  { name: 'Terminal Induk Pal 6',        p: toXZ(114.6295, -3.3568),                     r: 240, w: 7.4, stand: 64 },
  { name: 'Bundaran Liang Anggang',      p: toXZ(...BANJSIM_ANCHORS.bundaranLiangAnggang), r: 220, w: 6.2, stand: 42 },
  { name: 'Terminal Bandara Syamsudin Noor', p: toXZ(...BANJSIM_ANCHORS.bdjTerminal),    r: 280, w: 8.6, stand: 88 },
];
const HALTE_HUBS = HALTE_OSM.map(h => h.c).concat(STOPS.map(s => [s.x, s.z]));
const SW_ONLY = WALK_SEGS.slice(0, NON_XW_COUNT);
const WALK_W = SW_ONLY.map(seg => {
  let mult = seg.kind === 'foot' ? 1.55 : 1.0;
  for (const h of JAK_HUBS) { const d = Math.hypot(seg.midX - h.p[0], seg.midZ - h.p[1]); if (d < h.r) mult = Math.max(mult, h.w); }
  for (const hc of HALTE_HUBS) { if (Math.hypot(seg.midX - hc[0], seg.midZ - hc[1]) < 65) { mult = Math.max(mult, 3.0); break; } }
  if (seg.midXws || seg.out[0].some(o => o.seg.kind === 'xw') || seg.out[1].some(o => o.seg.kind === 'xw')) mult *= 1.35;
  return seg.pl.L * mult;
});
/* Partisi regional (Jakpus / Jakbar / Jaksel) agar pejalan kaki trotoar terjamin padat & merata ke SELURUH wilayah! */
const SW_REG = { jakpus: [], jakbar: [], jaksel: [] };
const SW_REG_W = { jakpus: [], jakbar: [], jaksel: [] };
const SW_REG_TOT = { jakpus: 0, jakbar: 0, jaksel: 0 };
for (let i = 0; i < SW_ONLY.length; i++) {
  const seg = SW_ONLY[i], w = WALK_W[i];
  const rg = seg.midZ > 2600 ? 'jaksel' : seg.midX < -1300 ? 'jakbar' : 'jakpus';
  seg.reg = rg;
  SW_REG[rg].push(seg);
  SW_REG_W[rg].push(w);
  SW_REG_TOT[rg] += w;
}
const WALKW = WALK_W.reduce((s, w) => s + w, 0);
const pickWalkSeg = (rg = null) => {
  if (rg && SW_REG[rg] && SW_REG[rg].length) {
    const arr = SW_REG[rg], ws = SW_REG_W[rg];
    let t = R() * SW_REG_TOT[rg];
    for (let i = 0; i < arr.length; i++) { t -= ws[i]; if (t <= 0) return arr[i]; }
    return arr[arr.length - 1];
  }
  let t = R() * WALKW;
  for (let i = 0; i < SW_ONLY.length; i++) { t -= WALK_W[i]; if (t <= 0) return SW_ONLY[i]; }
  return SW_ONLY[0];
};

const PEDS = [];
const UMB_PAL = ['#c62828', '#1565c0', '#f9a825', '#00838f', '#6a1b9a', '#cfd8dc', '#2e7d32', '#ad1457'];
const KOKO_PAL = ['#f5f5f2', '#ecebe4', '#e3ebe6', '#f2efe6', '#dde5e8'];
const SPORT_PAL = ['#ff5252', '#2979ff', '#00e676', '#ffab00', '#f5f5f5', '#00bcd4', '#e040fb'];
const COMMUTER_PAL = ['#f3f4f6', '#dbeafe', '#1e3a5f', '#374151', '#8b5e3c', '#991b1b', '#0f766e', '#d97706', '#e5e7eb', '#4338ca', '#b45309', '#be185d'];
const BENCH_KINDS = new Set(['bench', 'monas', 'amphi', 'shelter', 'skydeck', 'ojol', 'halte']);
const WARUNG_KINDS = new Set(['warung', 'pkl']);
const makeUmbCol = () => new THREE.Color(pick(UMB_PAL, UMB_PAL.map(() => 1)));
const makePedCol = () => (R() < 0.65 ? new THREE.Color(pick(COMMUTER_PAL, COMMUTER_PAL.map(() => 1))) : new THREE.Color().setHSL(R(), rr(0.18, 0.62), rr(0.32, 0.78)));

/* 1) Pejalan kaki trotoar + penyeberang zebra cross + pelari (seimbang antar wilayah: 28% Jakpus, 27% Jakbar, 45% Jaksel!) */
const _pedScale = CFG.mobileUltra ? 0.18 : (CFG.mobileLite ? 0.32 : 1.0);
const _sPed = n => Math.max(1, Math.round(n * _pedScale));
const NP = SW_ONLY.length ? CFG.peds : 0;
const PED_REG_QUOTA = [['jakpus', 0.28], ['jakbar', 0.27], ['jaksel', 0.45]];
for (const [rg, frac] of PED_REG_QUOTA) {
  const cnt = Math.round(NP * frac);
  for (let i = 0; i < cnt; i++) {
    const seg = pickWalkSeg(rg);
    if (!seg) continue;
    const s0 = R() * seg.pl.L;
    const d0 = R() < 0.5 ? 1 : -1;
    seg.pl.atInto(s0, _pedAt);
    const lat = rr(-0.32, 0.32);
    const isJogger = R() < (rg === 'jaksel' ? 0.085 : 0.060);
    PEDS.push({
      id: PEDS.length, stand: 0, seg, s: s0, d: d0,
      v: isJogger ? rr(2.15, 2.75) : rr(1.05, 1.58),
      isJogger, lat,
      x: _pedAt[0] + _pedAt[3] * lat, y: seg.y, z: _pedAt[1] - _pedAt[2] * lat,
      yaw: Math.atan2(-_pedAt[3] * d0, _pedAt[2] * d0), mv: 1,
      ph: rr(0, 62.8), st: 'walk', stT: rr(8, 26), sitK: 0, seatIdx: -1,
      nextSeg: null, nextEnterEnd: 0, waitXwT: 0, tx: 0, tz: 0,
      col: isJogger ? new THREE.Color(pick(SPORT_PAL, SPORT_PAL.map(() => 1))) : makePedCol(),
      hasUmb: R() < 0.72, umbK: 0, umbCol: makeUmbCol()
    });
  }
}

/* 1B) EVENT KOTA HARIAN 1: PELARI SIRING MARTAPURA & TAMAN KAMBOJA (05:30-09:15 Pagi & 16:15-19:45 Sore WITA!) */
const GBK_C = toXZ(114.5975, -3.3208); // Taman Kamboja & Siring jogging ring
{
  const GBK_SW = SW_ONLY.filter(seg => Math.hypot(seg.midX - GBK_C[0], seg.midZ - GBK_C[1]) < 360);
  if (GBK_SW.length) {
    const _nGbk = _sPed(155);
    for (let i = 0; i < _nGbk; i++) {
      const seg = GBK_SW[Math.floor(R() * GBK_SW.length)];
      const s0 = R() * seg.pl.L, d0 = R() < 0.65 ? 1 : -1, lat = rr(-0.32, 0.32);
      seg.pl.atInto(s0, _pedAt);
      PEDS.push({
        id: PEDS.length, role: 'gbk_jog', stand: 0, seg, s: s0, d: d0,
        v: rr(2.25, 3.15), isJogger: true, lat,
        x: _pedAt[0] + _pedAt[3] * lat, y: seg.y, z: _pedAt[1] - _pedAt[2] * lat,
        yaw: Math.atan2(-_pedAt[3] * d0, _pedAt[2] * d0), mv: 1,
        ph: rr(0, 62.8), st: 'walk', stT: 99, sitK: 0, seatIdx: -1,
        nextSeg: null, nextEnterEnd: 0, waitXwT: 0, tx: 0, tz: 0,
        col: new THREE.Color(pick(SPORT_PAL, SPORT_PAL.map(() => 1))),
        hasUmb: false, umbK: 0, umbCol: makeUmbCol()
      });
    }
  }
}

/* 1B2) PENGUNJUNG AKTIF TRIBECA PARK & GARDEN SHOPPING ARCADE (berjalan santai di jalur berliku Tribeca & bulevar GSA siang-malam!) */
{
  const TRIB_SW = SW_ONLY.filter(seg => seg.midX > -4330 && seg.midX < -4025 && seg.midZ > -890 && seg.midZ < -605);
  if (TRIB_SW.length) {
    const _nTrib = _sPed(68);
    for (let i = 0; i < _nTrib; i++) {
      const seg = TRIB_SW[Math.floor(R() * TRIB_SW.length)];
      const s0 = R() * seg.pl.L, d0 = R() < 0.5 ? 1 : -1, lat = rr(-0.28, 0.28);
      seg.pl.atInto(s0, _pedAt);
      PEDS.push({
        id: PEDS.length, stand: 0, seg, s: s0, d: d0,
        v: rr(0.95, 1.42), isJogger: false, lat,
        x: _pedAt[0] + _pedAt[3] * lat, y: seg.y, z: _pedAt[1] - _pedAt[2] * lat,
        yaw: Math.atan2(-_pedAt[3] * d0, _pedAt[2] * d0), mv: 1,
        ph: rr(0, 62.8), st: 'walk', stT: rr(8, 22), sitK: 0, seatIdx: -1,
        nextSeg: null, nextEnterEnd: 0, waitXwT: 0, tx: 0, tz: 0,
        col: makePedCol(), hasUmb: R() < 0.65, umbK: 0, umbCol: makeUmbCol()
      });
    }
  }
}

/* 1C) EVENT KOTA HARIAN 2: ARUS KOMUTER KANTOR JAM SIBUK & MAKAN SIANG BANJARMASIN */
{
  const RUSH_ZONES = [
    toXZ(...BANJSIM_ANCHORS.dutaMall),
    toXZ(...BANJSIM_ANCHORS.balaiKota),
    toXZ(...BANJSIM_ANCHORS.menaraPandang),
    toXZ(...BANJSIM_ANCHORS.sabilalMuhtadin),
    toXZ(...BANJSIM_ANCHORS.rsudUlin),
    toXZ(...BANJSIM_ANCHORS.bundaranKayuTangi),
    toXZ(...BANJSIM_ANCHORS.jembatanAntasari),
    toXZ(...BANJSIM_ANCHORS.bdjTerminal),
  ];
  const RUSH_SW = SW_ONLY.filter(seg => RUSH_ZONES.some(z => Math.hypot(seg.midX - z[0], seg.midZ - z[1]) < 240));
  const OFFICE_PAL = ['#f8fafc', '#e2e8f0', '#dbeafe', '#1e3a5f', '#1e293b', '#334155', '#0f766e', '#7c2d12', '#f1f5f9'];
  if (RUSH_SW.length) {
    const _nRush = _sPed(240);
    for (let i = 0; i < _nRush; i++) {
      const seg = RUSH_SW[Math.floor(R() * RUSH_SW.length)];
      const s0 = R() * seg.pl.L, d0 = R() < 0.5 ? 1 : -1, lat = rr(-0.34, 0.34);
      seg.pl.atInto(s0, _pedAt);
      PEDS.push({
        id: PEDS.length, role: 'rush_commuter', stand: 0, seg, s: s0, d: d0,
        v: rr(1.38, 1.82), lat,
        x: _pedAt[0] + _pedAt[3] * lat, y: seg.y, z: _pedAt[1] - _pedAt[2] * lat,
        yaw: Math.atan2(-_pedAt[3] * d0, _pedAt[2] * d0), mv: 1,
        ph: rr(0, 62.8), st: 'walk', stT: rr(12, 30), sitK: 0, seatIdx: -1,
        nextSeg: null, nextEnterEnd: 0, waitXwT: 0, tx: 0, tz: 0,
        col: new THREE.Color(pick(OFFICE_PAL, OFFICE_PAL.map(() => 1))),
        hasUmb: R() < 0.80, umbK: 0, umbCol: makeUmbCol()
      });
    }
  }
}

/* 2) Jumat Siang Masjid Raya Sabilal Muhtadin: 180 jamaah berjalan menuju kompleks masjid */
const IST_POS = toXZ(...BANJSIM_ANCHORS.sabilalMuhtadin);
const IST_WALK = SW_ONLY.filter(seg => Math.hypot(seg.midX - IST_POS[0], seg.midZ - IST_POS[1]) < 480);
if (IST_WALK.length) {
  const _nIst = _sPed(180);
  for (let i = 0; i < _nIst; i++) {
    const seg = IST_WALK[Math.floor(R() * IST_WALK.length)];
    const s0 = R() * seg.pl.L, d0 = R() < 0.5 ? 1 : -1, lat = rr(-0.30, 0.30);
    seg.pl.atInto(s0, _pedAt);
    PEDS.push({
      id: PEDS.length, role: 'jumat', stand: 0, seg, s: s0, d: d0, v: rr(1.05, 1.45), lat,
      x: _pedAt[0] + _pedAt[3] * lat, y: seg.y, z: _pedAt[1] - _pedAt[2] * lat,
      yaw: Math.atan2(-_pedAt[3] * d0, _pedAt[2] * d0), mv: 1,
      ph: rr(0, 62.8), st: 'walk', stT: 99, sitK: 0, seatIdx: -1,
      nextSeg: null, nextEnterEnd: 0, waitXwT: 0, tx: 0, tz: 0,
      col: new THREE.Color(pick(KOKO_PAL, KOKO_PAL.map(() => 1))),
      hasUmb: R() < 0.65, umbK: 0, umbCol: makeUmbCol()
    });
  }
}

/* 3) Minggu Pagi CFD Thamrin-Sudirman: 220 pelari & pejalan kaki di koridor CFD tertutup kendaraan */
if (CFD_EDGES.length) {
  const _nCfd = _sPed(220);
  for (let i = 0; i < _nCfd; i++) {
    const e = CFD_EDGES[Math.floor(R() * CFD_EDGES.length)];
    const s0 = R() * e.pl.L, d0 = R() < 0.5 ? 1 : -1;
    const lat = rr(-0.42, 0.42) * Math.max(2.0, e.r.w);
    e.pl.atInto(s0, _pedAt);
    PEDS.push({
      id: PEDS.length, role: 'cfd', stand: 0, cfdE: e, s: s0, d: d0, v: rr(1.55, 2.85), lat,
      x: _pedAt[0] + _pedAt[3] * lat, y: e.rd.y0 + 0.02, z: _pedAt[1] - _pedAt[2] * lat,
      yaw: Math.atan2(-_pedAt[3] * d0, _pedAt[2] * d0), mv: 1,
      ph: rr(0, 62.8), st: 'walk', stT: 99, sitK: 0, seatIdx: -1,
      col: new THREE.Color(pick(SPORT_PAL, SPORT_PAL.map(() => 1))),
      hasUmb: R() < 0.40, umbK: 0, umbCol: makeUmbCol()
    });
  }
}

/* 4) PENGUNJUNG DUDUK NYATA DI BANGKU MONAS, AMFITEATER BANTENG, SKYDECK HI, HALTE, TROTOAR, WARUNG & PKL!
      100% terikat pada WORLD_ANCHORS.seats (kursi nyata, posisi + arah hadap persis!) */
const PKL_DATA = window.__PKL_SPOTS || [];
{
  const seatBuckets = { warung: [], pkl: [], monas: [], amphi: [], skydeck: [], shelter: [], bench: [], ojol: [] };
  for (let i = 0; i < SEATS.length; i++) {
    const k = SEATS[i].kind;
    if (seatBuckets[k]) seatBuckets[k].push(i);
  }
  const spawnSeated = (indices, count, role = undefined, standProb = 0.0) => {
    if (!indices || !indices.length) return;
    const n = Math.min(count, indices.length);
    for (let i = 0, tries = 0; i < n && tries < n * 4; tries++) {
      const idx = indices[Math.floor(R() * indices.length)];
      const st = SEATS[idx];
      if (st.occ >= 0) continue;
      const pid = PEDS.length;
      st.occ = pid;
      const isSit = R() >= standProb;
      PEDS.push({
        id: pid, role, stand: 1, onDeck: st.y >= 0.75, deckId: -1,
        hx: st.x, hz: st.z, x: st.x, y: st.y, z: st.z, tx: st.x, tz: st.z,
        yaw: st.yaw + rr(-0.18, 0.18), mv: 0,
        st: isSit ? 'sit' : 'chat', stT: rr(8, 22), sitK: isSit ? 1 : 0, seatIdx: idx,
        sitAct: R() < 0.45 ? 1 : R() < 0.78 ? 2 : 0,
        v: rr(0.95, 1.35), ph: rr(0, 62.8), col: makePedCol(),
        hasUmb: st.y < 0.6 && st.kind === 'bench' && R() < 0.55, umbK: 0, umbCol: makeUmbCol()
      });
      i++;
    }
  };
  spawnSeated(seatBuckets.monas, _sPed(36));
  spawnSeated(seatBuckets.amphi, _sPed(82));
  spawnSeated(seatBuckets.skydeck, _sPed(10));
  spawnSeated(seatBuckets.shelter, _sPed(78));
  spawnSeated(seatBuckets.ojol, _sPed(22));
  spawnSeated(seatBuckets.warung, _sPed(54), 'warung');
  spawnSeated(seatBuckets.pkl, _sPed(68), 'pkl');
  /* Bangku trotoar utama yang dekat simpul Jakarta Pusat, Tribeca Park & halte */
  const hotBenches = seatBuckets.bench.filter(idx => {
    const s = SEATS[idx];
    if (s.x > -4260 && s.x < -4020 && s.z > -820 && s.z < -620) return true;
    for (const h of JAK_HUBS) if (Math.hypot(s.x - h.p[0], s.z - h.p[1]) < h.r * 1.15) return true;
    return R() < 0.08;
  });
  spawnSeated(hotBenches, _sPed(190));
}

/* 5) Kerumunan plaza & trotoar simpul Jakarta Pusat (berkelompok berpasangan ngobrol/foto + bebas aspal/podium/kolam!) */
const EXTRA_STAND = [];
for (const h of JAK_HUBS) {
  const [hx, hz] = h.p;
  const hStand = _sPed(h.stand);
  if (h.plazaR) {
    for (let k = 0, tries = 0; k < hStand && tries < 650; tries++) {
      const grp = Math.min(hStand - k, 2 + Math.floor(R() * 2));
      const a = R() * 6.283, rad = rr(h.plazaR[0], h.plazaR[1]);
      const cx = hx + Math.cos(a) * rad, cz = hz + Math.sin(a) * rad;
      if (pointBlockedGround(cx, cz, 1.0)) continue;
      for (let g = 0; g < grp; g++) {
        const ga = (g / grp) * 6.283 + R() * 0.35, gr = rr(0.45, 0.85);
        const px = cx + Math.cos(ga) * gr, pz = cz + Math.sin(ga) * gr;
        if (!pointBlockedGround(px, pz, 0.65)) { EXTRA_STAND.push([px, 0.235, pz, ga + Math.PI + rr(-0.22, 0.22), -1, grp >= 2 ? 'chat' : 'phone']); k++; }
      }
    }
  } else if (h.ringR) {
    for (let k = 0, tries = 0; k < hStand && tries < 650; tries++) {
      const a = R() * 6.283, rad = rr(h.ringR[0], h.ringR[1]);
      const px = hx + Math.cos(a) * rad, pz = hz + Math.sin(a) * rad;
      if (pointBlockedGround(px, pz, 0.75)) continue;
      /* Menghadap ke Monumen Selamat Datang di pusat Bundaran HI (cek HP / berfoto!) */
      const yawToHI = Math.atan2(-(hz - pz), hx - px) + rr(-0.35, 0.35);
      EXTRA_STAND.push([px, 0.235, pz, yawToHI, -1, R() < 0.55 ? 'phone' : 'chat']); k++;
    }
  } else {
    const nearSw = SW_ONLY.filter(seg => Math.hypot(seg.midX - hx, seg.midZ - hz) < h.r);
    if (nearSw.length) {
      for (let k = 0, tries = 0; k < hStand && tries < 650; tries++) {
        const seg = nearSw[Math.floor(R() * nearSw.length)];
        const s0 = R() * seg.pl.L;
        seg.pl.atInto(s0, _pedAt);
        const cx = _pedAt[0], cz = _pedAt[1];
        if (pointBlockedGround(cx, cz, 0.55)) continue;
        const grp = Math.min(hStand - k, 2 + Math.floor(R() * 2));
        for (let g = 0; g < grp; g++) {
          const ga = (g / grp) * 6.283 + R() * 0.4, gr = rr(0.32, 0.60);
          const px = cx + Math.cos(ga) * gr, pz = cz + Math.sin(ga) * gr;
          if (!pointBlockedGround(px, pz, 0.45)) { EXTRA_STAND.push([px, seg.y, pz, ga + Math.PI + rr(-0.25, 0.25), -1, grp >= 2 ? 'chat' : 'phone']); k++; }
        }
      }
    }
  }
}

/* Pengunjung kawasan wisata, kampus, pelabuhan & bandara Banjarmasin */
const WEST_HANGOUTS = [
  [114.59309, -3.31683, 44, 30], // Siring Menara Pandang
  [114.59225, -3.31443, 36, 26], // Patung Maskot Bekantan Siring
  [114.59125, -3.31901, 42, 34], // Pelataran Masjid Raya Sabilal Muhtadin
  [114.58820, -3.31880, 22, 24], // Balai Kota Banjarmasin
  [114.60356, -3.32336, 48, 34], // Plaza Duta Mall & Mercure Banjarmasin
  [114.60420, -3.32210, 24, 22], // RSUD Ulin Banjarmasin
  [114.59750, -3.32080, 32, 30], // Taman Kamboja
  [114.59640, -3.32570, 28, 26], // Pasar Sentra Antasari & Pasar Baru
  [114.59255, -3.31190, 24, 22], // Pasar Lama & Tepian Sungai Martapura
  [114.58930, -3.28960, 34, 30], // Bundaran Kayu Tangi & Kampus ULM
  [114.56792, -3.29167, 22, 24], // Tepian Pasar Terapung Muara Kuin
  [114.55694, -3.33417, 26, 28], // Pelabuhan Trisakti Banjarmasin
  [114.62950, -3.35680, 26, 26], // Terminal Induk Pal 6
  [114.75680, -3.43860, 40, 32], // Drop-off Terminal Bandara Syamsudin Noor (BDJ)
];
for (const [lon, lat, rawCnt, rad] of WEST_HANGOUTS) {
  const cnt = _sPed(rawCnt);
  const [hx, hz] = toXZ(lon, lat);
  for (let k = 0, tries = 0; k < cnt && tries < cnt * 8; tries++) {
    const a = R() * 6.283, r = Math.sqrt(R()) * rad;
    const px = hx + Math.cos(a) * r, pz = hz + Math.sin(a) * r;
    if (pointBlockedGround(px, pz, 0.70)) continue;
    EXTRA_STAND.push([px, 0.235, pz, R() * 6.283, -1, R() < 0.5 ? 'chat' : 'phone']);
    k++;
  }
}

/* EVENT KOTA HARIAN 3: KERAMAIAN MALAM BANJARMASIN (Siring Pierre Tendean, Kuliner Soto Banjar, Duta Mall, Taman Kamboja, Pasar Lama) */
const NIGHT_HANGOUT_ZONES = [
  [114.59309, -3.31683, 46, 30], // Siring Menara Pandang Night Promenade
  [114.59225, -3.31443, 38, 28], // Patung Bekantan & Kuliner Tepian Sungai
  [114.60356, -3.32336, 44, 30], // Duta Mall Banjarmasin Evening Crowd
  [114.59750, -3.32080, 34, 28], // Taman Kamboja & Air Mancur Menari
  [114.59255, -3.31190, 28, 24], // Kuliner Malam Pasar Lama & Soto Banjar
  [114.58930, -3.28960, 28, 26], // Kafe & Kuliner Mahasiswa Kayu Tangi
  [114.75680, -3.43860, 24, 28], // Penjemputan Malam Terminal Bandara BDJ
];
for (const [lon, lat, rawCnt, rad] of NIGHT_HANGOUT_ZONES) {
  const cnt = _sPed(rawCnt);
  const [hx, hz] = toXZ(lon, lat);
  for (let k = 0, tries = 0; k < cnt && tries < cnt * 8; tries++) {
    const a = R() * 6.283, r = Math.sqrt(R()) * rad;
    const px = hx + Math.cos(a) * r, pz = hz + Math.sin(a) * r;
    if (pointBlockedGround(px, pz, 0.70)) continue;
    PEDS.push({
      id: PEDS.length, role: 'night_hangout', stand: 1, onDeck: false, deckId: -1,
      hx: px, hz: pz, x: px, y: 0.235, z: pz, tx: px, tz: pz,
      yaw: R() * 6.283, mv: 0, st: R() < 0.56 ? 'chat' : 'phone', stT: rr(4, 14),
      sitK: 0, seatIdx: -1, sitAct: 0, v: rr(0.95, 1.35), ph: rr(0, 62.8),
      col: makePedCol(), hasUmb: R() < 0.55, umbK: 0, umbCol: makeUmbCol(), boardFade: 1.0
    });
    k++;
  }
}

/* Gabungkan HSTAND (peron halte + shelter) & EXTRA_STAND (plaza/hub) — NOL duduk di udara! */
const _hStandStep = CFG.mobileUltra ? 5 : (CFG.mobileLite ? 3 : 1);
const ALL_STAND = _hStandStep > 1
  ? [...HSTAND.filter((_, idx) => idx % _hStandStep === 0), ...EXTRA_STAND]
  : [...HSTAND, ...EXTRA_STAND];
for (const entry of ALL_STAND) {
  const x = entry[0], y = entry[1], z = entry[2], yaw = entry[3];
  const deckId = entry.length >= 5 && typeof entry[4] === 'number' ? entry[4] : -1;
  const prefSt = entry.length >= 6 ? entry[5] : null;
  const onDeck = y >= 0.75 || deckId >= 0;
  if (!onDeck && pointBlockedGround(x, z, 0.50)) continue;
  const r0 = R();
  const st0 = prefSt
    ? prefSt
    : onDeck
      ? (r0 < 0.36 ? 'phone' : r0 < 0.68 ? 'chat' : r0 < 0.84 ? 'wait_halte' : 'walk')
      : (r0 < 0.38 ? 'walk' : r0 < 0.72 ? 'chat' : 'phone');
  PEDS.push({
    id: PEDS.length, stand: 1, onDeck, deckId, hx: x, hz: z, x, y, z, tx: x, tz: z,
    yaw, mv: 0, st: st0, stT: rr(3.0, 12.0), sitK: 0, seatIdx: -1, sitAct: 0,
    v: rr(0.95, 1.40), ph: rr(0, 62.8), col: makePedCol(),
    hasUmb: !onDeck && y < 0.6 && R() < 0.62, umbK: 0, umbCol: makeUmbCol(),
    boardFade: 1.0
  });
}

/* Controller Event Real-Time Halte TransJakarta (Boarding/Alighting, Tap Turnstile, Skydeck, Petugas Halte) */
const tjNpcCtrl = createTransJakartaNpcController(ctx, { inHalteDeck, reserveNearestSeat, releaseSeat, SEATS });
tjNpcCtrl.spawnAttendants(PEDS);

if (CFG.mobileLite) {
  const maxMobilePeds = CFG.mobileUltra ? 650 : 1400;
  if (PEDS.length > maxMobilePeds) {
    const kept = [];
    const stride = PEDS.length / maxMobilePeds;
    for (let i = 0; i < maxMobilePeds; i++) {
      const p = PEDS[Math.min(PEDS.length - 1, Math.floor(i * stride))];
      p.id = i;
      if (p.seatIdx >= 0 && SEATS[p.seatIdx]) SEATS[p.seatIdx].occ = i;
      kept.push(p);
    }
    PEDS.length = 0;
    for (let i = 0; i < kept.length; i++) PEDS.push(kept[i]);
  }
}

/* O(k_visible) 256m Spatial Pedestrian Grid (eliminates 11,200-ped full-city scan every frame!) */
const PED_TILE_SZ = 256;
const _ptNx = Math.max(1, Math.ceil((SX1 - SX0) / PED_TILE_SZ));
const _ptNz = Math.max(1, Math.ceil((SZ1 - SZ0) / PED_TILE_SZ));
const PED_TILE_GRID = new Array(_ptNx * _ptNz);
const PED_TILES = [];
const _pedTileKey = (x, z) => {
  const gx = Math.max(0, Math.min(_ptNx - 1, Math.floor((x - SX0) / PED_TILE_SZ)));
  const gz = Math.max(0, Math.min(_ptNz - 1, Math.floor((z - SZ0) / PED_TILE_SZ)));
  return gz * _ptNx + gx;
};
const _pedEnsureTile = tk => {
  let tl = PED_TILE_GRID[tk];
  if (!tl) {
    const gx = tk % _ptNx, gz = (tk - gx) / _ptNx;
    tl = {
      idx: PED_TILES.length,
      cx: SX0 + (gx + 0.5) * PED_TILE_SZ,
      cz: SZ0 + (gz + 0.5) * PED_TILE_SZ,
      half: PED_TILE_SZ * 0.72,
      list: [],
    };
    PED_TILE_GRID[tk] = tl;
    PED_TILES.push(tl);
  }
  return tl;
};
const _pedRebucket = p => {
  const nk = _pedTileKey(p.x, p.z);
  if (nk === p._tk) return;
  const oldTl = PED_TILE_GRID[p._tk];
  if (oldTl) {
    const oi = p._ti, arr = oldTl.list, last = arr.length - 1;
    if (oi >= 0 && oi <= last && arr[oi] === p) {
      if (oi !== last) { const m = arr[last]; arr[oi] = m; m._ti = oi; }
      arr.pop();
    }
  }
  const newTl = _pedEnsureTile(nk);
  p._tk = nk;
  p._ti = newTl.list.length;
  newTl.list.push(p);
};
for (let i = 0; i < PEDS.length; i++) {
  const p = PEDS[i];
  const tk = _pedTileKey(p.x, p.z);
  const tl = _pedEnsureTile(tk);
  p._tk = tk;
  p._ti = tl.list.length;
  p._stepF = -1;
  tl.list.push(p);
}
let _pedStepId = 0;

const NPT = PEDS.length;
const pedMesh = new THREE.InstancedMesh(pedGeo, pedMat, Math.max(1, NPT)); pedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
const pedAttr = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, NPT) * 4), 4); pedAttr.setUsage(THREE.DynamicDrawUsage); pedMesh.geometry.setAttribute('aPed', pedAttr);
PEDS.forEach((p, i) => pedMesh.setColorAt(i, p.col)); if (pedMesh.instanceColor) pedMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
pedMesh.castShadow = true; pedMesh.userData.dyn = true; pedMesh.receiveShadow = true; pedMesh.frustumCulled = false; pedMesh.layers.set(1); scene.add(pedMesh);

/* Payung pejalan kaki saat hujan lokal */
const umbGeo = (() => {
  const g1 = new THREE.ConeGeometry(0.58, 0.22, 8, 1, true).translate(0, 0.11, 0).toNonIndexed();
  colorize(g1, () => [1, 1, 1]);
  const g2 = new THREE.CylinderGeometry(0.016, 0.016, 0.68, 5).translate(0, -0.24, 0).toNonIndexed();
  colorize(g2, () => [0.22, 0.22, 0.24]);
  return mergeGeometries([g1, g2]);
})();
const umbMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.06, side: THREE.DoubleSide, clippingPlanes: SLAB_CLIP, clipShadows: true }), 'umb', sh => {
  sh.vertexShader = rep(sh.vertexShader, '#include <begin_vertex>', '#include <begin_vertex>\ntransformed *= smoothstep(0.88, 1.36, uZoom);');
});
const umbMesh = new THREE.InstancedMesh(umbGeo, umbMat, Math.max(1, NPT));
umbMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
umbMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, NPT) * 3), 3); umbMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
umbMesh.frustumCulled = false; umbMesh.castShadow = false; umbMesh.receiveShadow = true; umbMesh.layers.set(1); umbMesh.count = 0; scene.add(umbMesh);

const _pedM = new THREE.Matrix4(), _pedQ = new THREE.Quaternion(), _pedY = new THREE.Vector3(0, 1, 0), _pedS = new THREE.Vector3(1.05, 1.05, 1.05), _pedP = new THREE.Vector3(), _umbS = new THREE.Vector3();
const _nearShelter = (x, z) => { for (let i = 0; i < HALTE_HUBS.length; i++) if (Math.hypot(x - HALTE_HUBS[i][0], z - HALTE_HUBS[i][1]) < 22) return true; return false; };

function stepPeds(dt) {
  const { CAM, ENV } = ctx;
  const writeReal = U.uCel.value <= 0.35;
  const M = _pedM, Q = _pedQ, Y = _pedY, S = _pedS, P = _pedP, US = _umbS;
  let vis = 0, nUmb = 0;
  const jumatOn = CITY_SCHED.jumat, cfdOn = CITY_SCHED.cfd, midOn = CITY_SCHED.midday, pklOn = CITY_SCHED.nightPKL;
  const hNow = ENV.hour;
  const ss = THREE.MathUtils.smoothstep;
  /* Event schedules: GBK daily joggers (pagi 05:30-09:15 & sore 16:15-19:45), Rush/Lunch office surge, & Jaksel evening hangout (16:45-23:45)! */
  const gbkJogK = Math.max(ss(hNow, 5.2, 6.0) * (1 - ss(hNow, 8.7, 9.5)), ss(hNow, 15.9, 16.6) * (1 - ss(hNow, 19.2, 20.1)), cfdOn);
  const rushCommK = Math.max(CITY_SCHED.rush, midOn * 0.85, 0.22 * (1 - CITY_SCHED.lateNight));
  const nightHangK = Math.max(ss(hNow, 16.5, 17.8) * (1 - ss(hNow, 23.0, 23.95)), 1 - ss(hNow, 0.0, 1.2)) * 0.95 + 0.16 * (1 - CITY_SCHED.lateNight);
  const jumatOut = ENV.hour > 12.85;
  const hasAnyRain = (ENV.anyRain || 0) > 0.02;

  /* Reset counter activePeds setiap frame -> INVARIAN ANTI-LEAK (tidak mungkin ada mobil macet selamanya!) */
  for (let i = 0; i < CROSSWALKS.length; i++) CROSSWALKS[i].activePeds = 0;
  tjNpcCtrl.beginFrame();

  const stepId = ++_pedStepId;
  const offSlice = stepId & 15;
  const offDt = Math.min(0.45, dt * 16);

  for (let ti = 0; ti < PED_TILES.length; ti++) {
    const tl = PED_TILES[ti];
    const list = tl.list;
    if (!list.length) continue;
    const tlVis = inView(tl.cx, tl.cz, tl.half + 95);
    if (!tlVis) {
      if ((tl.idx & 15) !== offSlice) continue;
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        if (p._stepF === stepId) continue;
        p._stepF = stepId;
        if (p.stand) continue;
        if (p.role === 'cfd' && p.cfdE) {
          if (cfdOn < 0.04) { p.mv = 0; continue; }
          p.s += p.v * 1.15 * p.d * offDt;
          if (p.s > p.cfdE.pl.L || p.s < 0) {
            const outs = p.cfdE.out.filter(o => o.cfdClosed);
            if (outs.length && p.d > 0) { p.cfdE = outs[Math.floor(R() * outs.length)]; p.s = 0; }
            else { p.d *= -1; p.s = Math.max(0, Math.min(p.cfdE.pl.L, p.s)); }
          }
          p.cfdE.pl.atInto(p.s, _pedAt);
          p.x = _pedAt[0] + _pedAt[3] * p.lat; p.z = _pedAt[1] - _pedAt[2] * p.lat; p.y = p.cfdE.rd.y0 + 0.02;
          _pedRebucket(p);
          continue;
        }
        if (!p.seg || p.st === 'sit_bench' || p.st === 'wait_xw') continue;
        p.s += (p.v || 1.1) * p.d * offDt;
        if (p.s > p.seg.pl.L || p.s < 0) {
          const endIdx = p.s > p.seg.pl.L ? 1 : 0;
          const opts = p.seg.out[endIdx];
          if (opts.length) {
            const ch = opts[Math.floor(R() * opts.length)];
            p.seg = ch.seg; p.s = ch.enterEnd === 0 ? 0.1 : Math.max(0, ch.seg.pl.L - 0.1); p.d = ch.enterEnd === 0 ? 1 : -1;
          } else { p.d *= -1; p.s = Math.max(0, Math.min(p.seg.pl.L, p.s)); }
          p.seg.pl.atInto(p.s, _pedAt);
          p.x = _pedAt[0] + _pedAt[3] * p.lat; p.z = _pedAt[1] - _pedAt[2] * p.lat; p.y = p.seg.y;
          _pedRebucket(p);
        }
      }
      continue;
    }

    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      if (p._stepF === stepId) continue;
      p._stepF = stepId;
      let mv = 0, roleScale = 1.0, actM = 0;
    if (p.role === 'jumat') { if (jumatOn < 0.04) { p.mv = 0; continue; } roleScale = jumatOn; }
    else if (p.role === 'cfd') { if (cfdOn < 0.04) { p.mv = 0; continue; } roleScale = cfdOn; }
    else if (p.role === 'gbk_jog') { if (gbkJogK < 0.05) { p.mv = 0; continue; } roleScale = gbkJogK; }
    else if (p.role === 'rush_commuter') { if (rushCommK < 0.08) { p.mv = 0; continue; } roleScale = rushCommK; }
    else if (p.role === 'night_hangout') { if (nightHangK < 0.08) { p.mv = 0; continue; } roleScale = Math.min(1.0, nightHangK); }
    else if (p.role === 'warung') { const wk = Math.max(midOn, pklOn * 0.55); if (wk < 0.08) { p.mv = 0; continue; } roleScale = wk; }
    else if (p.role === 'pkl') { if (pklOn < 0.08) { p.mv = 0; continue; } roleScale = pklOn; }

    /* ======================== MODE A: PLAZA / HALTE / BANGKU / WARUNG ======================== */
    if (p.stand) {
      if (!inView(p.x, p.z, 36)) continue;
      const locR = hasAnyRain ? rainAtSafe(p.x, p.z) : 0;
      const isWarung = p.role === 'warung' || p.role === 'pkl';
      p.stT = (p.stT ?? rr(4, 12)) - dt;

      /* TransJakarta Halte Living Event Controller (boarding/alighting, tap turnstile, skydeck selfie, Petugas Halte) */
      const tjRes = tjNpcCtrl.stepHalteNpc(p, dt);
      if (tjRes && tjRes.handled) {
        p.sitK = Math.max(0, (p.sitK || 0) - dt * 4.0);
        p.mv = tjRes.mv;
        if (writeReal && tjRes.scaleMul > 0.03) {
          const k = vis++; Q.setFromAxisAngle(Y, p.yaw); P.set(p.x, p.y, p.z); S.setScalar(1.05 * roleScale * tjRes.scaleMul);
          M.compose(P, Q, S); pedMesh.setMatrixAt(k, M); pedMesh.setColorAt(k, p.col);
          pedAttr.array[k * 4] = p.ph; pedAttr.array[k * 4 + 1] = tjRes.mv; pedAttr.array[k * 4 + 2] = p.sitK; pedAttr.array[k * 4 + 3] = tjRes.actM;
        }
        continue;
      }

      if (p.st === 'to_seat') {
        if (p.seatIdx < 0) { p.st = 'chat'; p.stT = rr(4, 9); }
        else {
          const st = SEATS[p.seatIdx];
          const dx = st.x - p.x, dz = st.z - p.z, dist = Math.hypot(dx, dz);
          if (dist < 0.25) {
            p.x = st.x; p.z = st.z; p.y = st.y;
            p.st = 'sit'; p.stT = rr(10, 24);
            p.sitAct = R() < 0.45 ? 1 : R() < 0.78 ? 2 : 0;
          } else {
            const spd = (p.v || 1.15) * (locR > 0.22 ? 1.25 : 1.0);
            p.x += (dx / dist) * Math.min(dist, spd * dt);
            p.z += (dz / dist) * Math.min(dist, spd * dt);
            mv = 1;
            const ya = Math.atan2(-dz, dx); let dy = ya - p.yaw; dy -= Math.round(dy / 6.2832) * 6.2832; p.yaw += dy * Math.min(1, dt * 6);
          }
        }
      } else if (p.st === 'sit') {
        if (p.seatIdx < 0 || locR > 0.24) {
          releaseSeat(p); p.st = 'walk'; p.stT = 0;
        } else {
          const st = SEATS[p.seatIdx];
          p.x = st.x; p.z = st.z; p.y = st.y;
          let dy = st.yaw - p.yaw; dy -= Math.round(dy / 6.2832) * 6.2832; p.yaw += dy * Math.min(1, dt * 5);
          if (p.stT <= 0) {
            /* Bangkit berdiri & lepas kursi jika bukan pengunjung duduk permanen skydeck, atau ganti aktivitas! */
            if (isWarung && R() < 0.65) { p.stT = rr(8, 18); p.sitAct = R() < 0.55 ? 1 : 2; }
            else {
              releaseSeat(p);
              p.st = R() < 0.55 ? 'chat' : 'phone';
              p.stT = rr(4, 10);
            }
          }
        }
      } else if (p.st === 'walk') {
        const dx = p.tx - p.x, dz = p.tz - p.z, dist = Math.hypot(dx, dz);
        if (dist < 0.40 || p.stT <= 0) {
          const q = R();
          if (p.onDeck) p.st = q < 0.36 ? 'phone' : q < 0.68 ? 'chat' : 'wait_halte';
          else if (!locR && q < 0.28) {
            /* Coba cari kursi/bangku NYATA terdekat (NOL duduk di udara!) */
            const sIdx = reserveNearestSeat(p.id, p.x, p.z, 15, isWarung ? WARUNG_KINDS : BENCH_KINDS, false);
            if (sIdx >= 0) { p.seatIdx = sIdx; p.st = 'to_seat'; p.stT = 16; }
            else { p.st = q < 0.14 ? 'chat' : 'phone'; p.stT = rr(4, 11); }
          } else {
            p.st = q < 0.62 ? 'chat' : 'phone';
            p.stT = rr(4, 11);
          }
        } else {
          const spd = (p.v || 1.15) * (locR > 0.22 ? 1.25 : 1.0);
          p.x += (dx / dist) * Math.min(dist, spd * dt);
          p.z += (dz / dist) * Math.min(dist, spd * dt);
          mv = 1;
          const ya = Math.atan2(-dz, dx); let dy = ya - p.yaw; dy -= Math.round(dy / 6.2832) * 6.2832; p.yaw += dy * Math.min(1, dt * 6);
        }
      } else if (p.stT <= 0) {
        /* Selesai ngobrol / cek HP / tunggu halte -> jalan ke titik baru yang DIJAMIN bebas jalan & dalam dek halte, ATAU cari bangku nyata! */
        if (!p.onDeck && locR < 0.20 && R() < 0.26) {
          const sIdx = reserveNearestSeat(p.id, p.x, p.z, 16, isWarung ? WARUNG_KINDS : BENCH_KINDS, false);
          if (sIdx >= 0) { p.seatIdx = sIdx; p.st = 'to_seat'; p.stT = 16; }
        }
        if (p.st !== 'to_seat') {
          const rad = p.onDeck ? 2.8 : (isWarung ? 3.2 : 10.5);
          let found = false;
          for (let tries = 0; tries < 7; tries++) {
            const a = R() * 6.283, d = rr(rad * 0.25, rad);
            const cx = (p.hx ?? p.x) + Math.cos(a) * d, cz = (p.hz ?? p.z) + Math.sin(a) * d;
            if (p.onDeck) {
              if (p.deckId >= 0 ? inHalteDeck(p.deckId, cx, cz) : Math.hypot(cx - p.hx, cz - p.hz) < 1.6) {
                p.tx = cx; p.tz = cz; found = true; break;
              }
            } else if (!pointBlockedGround(cx, cz, 0.70) && segmentClearOfRoad(p.x, p.z, cx, cz, 0.50)) {
              p.tx = cx; p.tz = cz; found = true; break;
            }
          }
          if (found) { p.st = 'walk'; p.stT = rr(5, 13); }
          else { p.st = p.st === 'chat' ? 'phone' : 'chat'; p.stT = rr(4, 10); }
        }
      }

      /* INVARIAN MUTLAK: sitK > 0 HANYA bila memegang p.seatIdx nyata! */
      const wantSit = (p.st === 'sit' && p.seatIdx >= 0 && !mv && locR < 0.24) ? 1 : 0;
      p.sitK = (p.sitK || 0) + (wantSit - (p.sitK || 0)) * Math.min(1, dt * 3.0);
      p.mv = mv;
      if (mv) _pedRebucket(p);
      actM = mv ? 0 : (p.st === 'sit' ? (p.sitAct || 0) : p.st === 'chat' ? 1 : p.st === 'phone' ? 2 : p.st === 'wait_halte' ? 4 : 0);
      const wantUmb = (p.hasUmb && locR > 0.20) ? 1 : 0;
      p.umbK = (p.umbK || 0) + (wantUmb - (p.umbK || 0)) * Math.min(1, dt * 3.5);
      if (writeReal) {
        const k = vis++; Q.setFromAxisAngle(Y, p.yaw); P.set(p.x, p.y, p.z); S.setScalar(1.05 * roleScale);
        M.compose(P, Q, S); pedMesh.setMatrixAt(k, M); pedMesh.setColorAt(k, p.col);
        pedAttr.array[k * 4] = p.ph; pedAttr.array[k * 4 + 1] = mv; pedAttr.array[k * 4 + 2] = p.sitK; pedAttr.array[k * 4 + 3] = actM;
        if (p.umbK > 0.04) {
          const bob = mv ? Math.abs(Math.cos(U.uTime.value * 5.8 + p.ph)) * 0.045 : 0;
          P.set(p.x, p.y + (1.84 - p.sitK * 0.38 + bob) * roleScale, p.z); US.setScalar(p.umbK * roleScale);
          M.compose(P, Q, US); umbMesh.setMatrixAt(nUmb, M); umbMesh.setColorAt(nUmb++, p.umbCol);
        }
      }
      continue;
    }

    /* ======================== MODE B: CFD MINGGU PAGI (JOGGING THAMRIN-SUDIRMAN) ======================== */
    if (p.role === 'cfd' && p.cfdE) {
      p.s += p.v * 1.15 * p.d * dt; mv = 1;
      if (p.s > p.cfdE.pl.L || p.s < 0) {
        const outs = p.cfdE.out.filter(o => o.cfdClosed);
        if (outs.length && p.d > 0) { p.cfdE = outs[Math.floor(R() * outs.length)]; p.s = 0; }
        else { p.d *= -1; p.s = Math.max(0, Math.min(p.cfdE.pl.L, p.s)); }
      }
      p.cfdE.pl.atInto(p.s, _pedAt);
      const px = _pedAt[0] + _pedAt[3] * p.lat, pz = _pedAt[1] - _pedAt[2] * p.lat, py = p.cfdE.rd.y0 + 0.02;
      const ya = Math.atan2(-_pedAt[3] * p.d, _pedAt[2] * p.d);
      let dy = ya - p.yaw; dy -= Math.round(dy / 6.2832) * 6.2832; p.yaw += dy * Math.min(1, dt * 6);
      p.x = px; p.y = py; p.z = pz; p.mv = 1;
      _pedRebucket(p);
      if (!writeReal || !inView(px, pz, 36)) continue;
      const k = vis++; Q.setFromAxisAngle(Y, p.yaw); P.set(px, py, pz); S.setScalar(1.05 * roleScale);
      M.compose(P, Q, S); pedMesh.setMatrixAt(k, M); pedMesh.setColorAt(k, p.col);
      pedAttr.array[k * 4] = p.ph; pedAttr.array[k * 4 + 1] = 1; pedAttr.array[k * 4 + 2] = 0; pedAttr.array[k * 4 + 3] = 3;
      continue;
    }

    /* ======================== MODE C: PEJALAN KAKI TROTOAR + ZEBRA CROSS + SINGGAH BANGKU ======================== */
    if (!p.seg) continue;
    if (!inView(p.x, p.z, 95)) {
      if ((stepId & 3) === 0 && p.st !== 'sit_bench' && p.st !== 'wait_xw') {
        p.s += (p.v || 1.1) * p.d * dt * 4;
        if (p.s > p.seg.pl.L || p.s < 0) {
          const endIdx = p.s > p.seg.pl.L ? 1 : 0;
          const opts = p.seg.out[endIdx];
          if (opts.length) {
            const ch = opts[Math.floor(R() * opts.length)];
            p.seg = ch.seg; p.s = ch.enterEnd === 0 ? 0.1 : Math.max(0, ch.seg.pl.L - 0.1); p.d = ch.enterEnd === 0 ? 1 : -1;
          } else { p.d *= -1; p.s = Math.max(0, Math.min(p.seg.pl.L, p.s)); }
          p.seg.pl.atInto(p.s, _pedAt);
          p.x = _pedAt[0] + _pedAt[3] * p.lat; p.z = _pedAt[1] - _pedAt[2] * p.lat; p.y = p.seg.y;
          _pedRebucket(p);
        }
      }
      continue;
    }
    const locR = hasAnyRain ? rainAtSafe(p.x, p.z) : 0;

    if (p.st === 'to_seat') {
      if (p.seatIdx < 0 || locR > 0.22) { releaseSeat(p); p.st = 'from_seat'; }
      else {
        const st = SEATS[p.seatIdx];
        const dx = st.x - p.x, dz = st.z - p.z, dist = Math.hypot(dx, dz);
        if (dist < 0.25) {
          p.x = st.x; p.z = st.z; p.y = st.y; p.st = 'sit_bench'; p.stT = rr(10, 22);
          p.sitAct = R() < 0.55 ? 2 : 0;
        } else {
          const spd = p.v;
          p.x += (dx / dist) * Math.min(dist, spd * dt);
          p.z += (dz / dist) * Math.min(dist, spd * dt);
          mv = 1;
          const ya = Math.atan2(-dz, dx); let dy = ya - p.yaw; dy -= Math.round(dy / 6.2832) * 6.2832; p.yaw += dy * Math.min(1, dt * 6);
        }
      }
    } else if (p.st === 'from_seat') {
      p.seg.pl.atInto(p.s, _pedAt);
      const rx = _pedAt[0] + _pedAt[3] * p.lat, rz = _pedAt[1] - _pedAt[2] * p.lat;
      const dx = rx - p.x, dz = rz - p.z, dist = Math.hypot(dx, dz);
      if (dist < 0.30 || dist > 10.0) {
        p.x = rx; p.z = rz; p.y = p.seg.y; p.st = 'walk'; p.stT = rr(16, 38);
      } else {
        const spd = p.v;
        p.x += (dx / dist) * Math.min(dist, spd * dt);
        p.z += (dz / dist) * Math.min(dist, spd * dt);
        p.y = p.seg.y; mv = 1;
        const ya = Math.atan2(-dz, dx); let dy = ya - p.yaw; dy -= Math.round(dy / 6.2832) * 6.2832; p.yaw += dy * Math.min(1, dt * 6);
      }
    } else if (p.st === 'sit_bench') {
      p.stT -= dt;
      if (p.seatIdx < 0 || p.stT <= 0 || locR > 0.24) {
        releaseSeat(p);
        p.st = 'from_seat';
      } else {
        const st = SEATS[p.seatIdx];
        p.x = st.x; p.z = st.z; p.y = st.y;
        let dy = st.yaw - p.yaw; dy -= Math.round(dy / 6.2832) * 6.2832; p.yaw += dy * Math.min(1, dt * 5);
      }
    } else if (p.st === 'wait_xw') {
      /* Berhenti di bibir trotoar menghadap zebra cross, menoleh kiri-kanan (actM = 4) menunggu lampu merah kendaraan! */
      const xwSeg = p.nextSeg, xw = xwSeg?.xw;
      p.waitXwT = (p.waitXwT || 0) + dt;
      let canCross = false;
      if (!xw) canCross = true;
      else if (xw.sig) {
        const vst = sigState(xw.sig, xw.vehGrp || 0);
        if (vst === 'r' || p.waitXwT > 24.0) canCross = true;
      } else {
        if (p.waitXwT >= (p.xwPause || 1.1)) canCross = true;
      }
      if (canCross && xwSeg) {
        p.seg = xwSeg;
        p.s = p.nextEnterEnd === 0 ? 0.05 : Math.max(0, xwSeg.pl.L - 0.05);
        p.d = p.nextEnterEnd === 0 ? 1 : -1;
        p.lat = rr(-0.85, 0.85); /* tersebar alami selebar zebra cross 3.2 m */
        p.st = 'cross_xw';
        p.nextSeg = null;
        p.waitXwT = 0;
        if (xw) xw.activePeds++;
        p.seg.pl.atInto(p.s, _pedAt);
        p.x = _pedAt[0] + _pedAt[3] * p.lat; p.z = _pedAt[1] - _pedAt[2] * p.lat; p.y = p.seg.y;
        mv = 1;
      } else if (xwSeg) {
        xwSeg.pl.atInto(p.nextEnterEnd === 0 ? 0 : xwSeg.pl.L, _pedAt);
        const dirSign = p.nextEnterEnd === 0 ? 1 : -1;
        const ya = Math.atan2(-_pedAt[3] * dirSign, _pedAt[2] * dirSign);
        let dy = ya - p.yaw; dy -= Math.round(dy / 6.2832) * 6.2832; p.yaw += dy * Math.min(1, dt * 6);
        actM = 4;
      }
    } else {
      const isCrossing = p.st === 'cross_xw';
      if (isCrossing && p.seg.xw) p.seg.xw.activePeds++;
      const sheltering = !isCrossing && !p.hasUmb && locR > 0.22 && _nearShelter(p.x, p.z);
      if (sheltering) {
        mv = 0; actM = 2;
      } else if (p.st === 'pause') {
        p.stT -= dt;
        mv = 0; actM = p.ph % 2 > 1 ? 2 : 1;
        if (p.stT <= 0) { p.st = 'walk'; p.stT = rr(14, 34); }
      } else {
        const sPrev = p.s;
        const spdMul = isCrossing ? 1.38 : (locR > 0.22 ? (p.hasUmb ? 1.18 : 1.48) : 1.0);
        p.s += p.v * spdMul * p.d * dt;
        mv = 1;

        /* Cek zebra cross tengah ruas (mid-block crossing seperti depan Halte TJ Thamrin / Monas!) */
        if (!isCrossing && p.seg.midXws) {
          for (let mi = 0; mi < p.seg.midXws.length; mi++) {
            const mx = p.seg.midXws[mi];
            const crossed = (p.d > 0 && sPrev < mx.s && p.s >= mx.s) || (p.d < 0 && sPrev > mx.s && p.s <= mx.s);
            if (crossed && R() < 0.30) {
              p.s = mx.s;
              p.nextSeg = mx.xwSeg; p.nextEnterEnd = mx.enterEnd;
              p.st = 'wait_xw'; p.waitXwT = 0; p.xwPause = rr(0.6, 1.5);
              mv = 0; actM = 4;
              break;
            }
          }
        }

        /* Pejalan kaki trotoar sesekali singgah duduk di bangku pinggir jalan/halte NYATA! */
        if (mv && !isCrossing && !p.isJogger && p.role !== 'jumat' && locR < 0.18) {
          p.stT -= dt;
          if (p.stT <= 0) {
            if (R() < 0.24) {
              const sIdx = reserveNearestSeat(p.id, p.x, p.z, 6.2, BENCH_KINDS, false);
              if (sIdx >= 0) { p.seatIdx = sIdx; p.st = 'to_seat'; mv = 1; }
              else { p.st = 'pause'; p.stT = rr(2.5, 6.0); }
            } else {
              p.stT = rr(14, 32);
            }
          }
        }

        /* Sampai ujung segmen trotoar atau ujung zebra cross */
        if (mv && (p.s > p.seg.pl.L || p.s < 0)) {
          const endIdx = p.s > p.seg.pl.L ? 1 : 0;
          const opts = p.seg.out[endIdx];
          if (isCrossing) {
            /* Selesai menyeberang zebra cross -> turun rapi ke trotoar seberang! */
            p.st = 'walk';
            p.lat = rr(-0.32, 0.32);
            if (opts.length) {
              const ch = opts[Math.floor(R() * opts.length)];
              p.seg = ch.seg; p.s = ch.enterEnd === 0 ? 0.1 : Math.max(0, ch.seg.pl.L - 0.1); p.d = ch.enterEnd === 0 ? 1 : -1;
            } else if (p.seg.midExit[endIdx]) {
              const me = p.seg.midExit[endIdx];
              p.seg = me.seg; p.s = me.s; p.d = R() < 0.5 ? 1 : -1;
            } else {
              p.d *= -1; p.s = Math.max(0, Math.min(p.seg.pl.L, p.s));
            }
          } else if (opts.length) {
            let chosen = opts[Math.floor(R() * opts.length)];
            if (p.role === 'jumat' && opts.length > 1 && R() < 0.78) {
              let bestScore = -1e9;
              for (let j = 0; j < opts.length; j++) {
                const o = opts[j].seg;
                const dIst = Math.hypot(o.midX - IST_POS[0], o.midZ - IST_POS[1]);
                const sc = jumatOut ? dIst : -dIst;
                if (sc > bestScore) { bestScore = sc; chosen = opts[j]; }
              }
            } else if (p.role === 'gbk_jog' && opts.length > 1) {
              /* Jaga pelari GBK tetap berputar di sekitar kawasan Ring Road SUGBK & Hutan Kota! */
              const nearOpts = opts.filter(o => o.seg.kind !== 'xw' && Math.hypot(o.seg.midX - GBK_C[0], o.seg.midZ - GBK_C[1]) < 390);
              if (nearOpts.length) chosen = nearOpts[Math.floor(R() * nearOpts.length)];
            }
            if (chosen.seg.kind === 'xw') {
              /* Berhenti dulu di bibir trotoar sebelum menginjak zebra cross! */
              p.s = endIdx === 1 ? p.seg.pl.L : 0;
              p.nextSeg = chosen.seg; p.nextEnterEnd = chosen.enterEnd;
              p.st = 'wait_xw'; p.waitXwT = 0; p.xwPause = rr(0.6, 1.5);
              mv = 0; actM = 4;
            } else {
              p.seg = chosen.seg;
              p.s = chosen.enterEnd === 0 ? 0.05 : Math.max(0, chosen.seg.pl.L - 0.05);
              p.d = chosen.enterEnd === 0 ? 1 : -1;
              p.lat = rr(-0.32, 0.32);
              if (p.role !== 'jumat' && !p.isJogger && R() < 0.10) { p.st = 'pause'; p.stT = rr(1.8, 4.5); }
            }
          } else {
            p.d *= -1; p.s = Math.max(0, Math.min(p.seg.pl.L, p.s));
          }
        }
      }

      if (p.st !== 'to_seat' && p.st !== 'sit_bench') {
        p.seg.pl.atInto(p.s, _pedAt);
        p.x = _pedAt[0] + _pedAt[3] * p.lat;
        p.z = _pedAt[1] - _pedAt[2] * p.lat;
        p.y = p.seg.y;
        if (mv) {
          const ya = Math.atan2(-_pedAt[3] * p.d, _pedAt[2] * p.d);
          let dy = ya - p.yaw; dy -= Math.round(dy / 6.2832) * 6.2832; p.yaw += dy * Math.min(1, dt * 7);
        }
      }
    }

    const wantSitW = (p.st === 'sit_bench' && p.seatIdx >= 0 && !mv && locR < 0.24) ? 1 : 0;
    p.sitK = (p.sitK || 0) + (wantSitW - (p.sitK || 0)) * Math.min(1, dt * 3.0);
    p.mv = mv;
    if (mv) _pedRebucket(p);
    if (!writeReal || !inView(p.x, p.z, 36)) continue;

    Q.setFromAxisAngle(Y, p.yaw);
    const k = vis++; P.set(p.x, p.y, p.z); S.setScalar(1.05 * roleScale);
    M.compose(P, Q, S); pedMesh.setMatrixAt(k, M); pedMesh.setColorAt(k, p.col);
    const finalAct = mv ? (p.isJogger && p.st !== 'cross_xw' ? 3 : 0) : (p.st === 'sit_bench' ? (p.sitAct || 0) : actM);
    pedAttr.array[k * 4] = p.ph; pedAttr.array[k * 4 + 1] = mv; pedAttr.array[k * 4 + 2] = p.sitK; pedAttr.array[k * 4 + 3] = finalAct;
    const wantUmb = (p.hasUmb && locR > 0.20) ? 1 : 0;
    p.umbK = (p.umbK || 0) + (wantUmb - (p.umbK || 0)) * Math.min(1, dt * 3.5);
    if (p.umbK > 0.04) {
      const bob = mv ? Math.abs(Math.cos(U.uTime.value * 5.8 + p.ph)) * 0.045 : 0;
      P.set(p.x, p.y + (1.84 - p.sitK * 0.38 + bob) * roleScale, p.z); US.setScalar(p.umbK * roleScale);
      M.compose(P, Q, US); umbMesh.setMatrixAt(nUmb, M); umbMesh.setColorAt(nUmb++, p.umbCol);
    }
    }
  }
  if (writeReal) {
    pedMesh.count = vis;
    if (vis > 0) { _uploadRange(pedMesh.instanceMatrix, vis); _uploadRange(pedAttr, vis); if (pedMesh.instanceColor) _uploadRange(pedMesh.instanceColor, vis); }
    umbMesh.visible = nUmb > 0 && CAM.cur.zoom > 0.88; umbMesh.count = nUmb;
    if (umbMesh.visible) { _uploadRange(umbMesh.instanceMatrix, nUmb); if (umbMesh.instanceColor) _uploadRange(umbMesh.instanceColor, nUmb); }
  }
  pedMesh.castShadow = U.uPpm.value > 0.95;
}

/* ---------- MINGGU PAGI CFD: 150 PESEPEDA GOWES DI THAMRIN-SUDIRMAN + LAMPU PKL MALAM + OJOL NGETEM STASIUN ---------- */
const bikeGeo = (() => {
  const gs = [], addG = (g, col, pt = 0) => { if (g.attributes.uv) g.deleteAttribute('uv'); const n = g.index ? g.toNonIndexed() : g; if (!n.attributes.normal) n.computeVertexNormals(); colorize(n, () => col); fillAttr(n, 'aLight', 1, [0]); fillAttr(n, 'aPaint', 1, [pt]); gs.push(n); };
  for (const x of [-0.55, 0.55]) addG(new THREE.TorusGeometry(0.32, 0.04, 5, 10).translate(x, 0.34, 0), [0.08, 0.08, 0.09]);
  addG(new THREE.BoxGeometry(1.05, 0.06, 0.06).translate(0, 0.62, 0), [0.85, 0.85, 0.88], 1);
  addG(new THREE.BoxGeometry(0.06, 0.52, 0.06).translate(0.42, 0.66, 0), [0.22, 0.22, 0.24]);
  addG(new THREE.BoxGeometry(0.06, 0.06, 0.48).translate(0.45, 0.92, 0), [0.15, 0.15, 0.16]);
  addG(new THREE.CapsuleGeometry(0.14, 0.42, 2, 6).rotateZ(-0.35).translate(-0.08, 1.24, 0), [1, 1, 1], 1);
  addG(new THREE.SphereGeometry(0.12, 8, 6).translate(0.08, 1.62, 0), [0.95, 0.95, 0.95], 1);
  return mergeGeometries(gs);
})();
const CFD_BIKES = [];
if (CFD_EDGES.length) {
  for (let i = 0; i < 150; i++) {
    const e = CFD_EDGES[Math.floor(R() * CFD_EDGES.length)];
    CFD_BIKES.push({ e, s: R() * e.pl.L, v: rr(4.2, 7.6), lat: rr(-0.42, 0.42) * Math.max(2.0, e.r.w), col: new THREE.Color(pick(SPORT_PAL, SPORT_PAL.map(() => 1))) });
  }
}
const cfdBikeMesh = new THREE.InstancedMesh(bikeGeo, vehMat, Math.max(1, CFD_BIKES.length));
cfdBikeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
cfdBikeMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, CFD_BIKES.length) * 3), 3); cfdBikeMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
const cfdBikeBrake = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, CFD_BIKES.length)), 1);
cfdBikeMesh.geometry.setAttribute('aBrake', cfdBikeBrake);
cfdBikeMesh.frustumCulled = false; cfdBikeMesh.castShadow = true; cfdBikeMesh.userData.dyn = true; cfdBikeMesh.receiveShadow = true; cfdBikeMesh.layers.set(1); cfdBikeMesh.count = 0; scene.add(cfdBikeMesh);

/* Ojol ngetem di simpul ramai Banjarmasin & Bandara BDJ */
const OJOL_STANDS = [];
const OJOL_HUB_COORDS = [
  [114.60356, -3.32336, 16], // Duta Mall Banjarmasin
  [114.60420, -3.32210, 12], // RSUD Ulin
  [114.59309, -3.31683, 12], // Siring Menara Pandang
  [114.59125, -3.31901, 10], // Masjid Raya Sabilal Muhtadin
  [114.59640, -3.32570, 12], // Pasar Sentra Antasari
  [114.59255, -3.31190, 10], // Pasar Lama
  [114.58930, -3.28960, 14], // Kampus ULM & Kayu Tangi
  [114.62950, -3.35680, 12], // Terminal Induk Pal 6
  [114.55694, -3.33417, 10], // Pelabuhan Trisakti
  [114.75680, -3.43860, 14], // Bandara Syamsudin Noor (BDJ)
];
for (const [lon, lat, cnt] of OJOL_HUB_COORDS) {
  const [hx, hz] = toXZ(lon, lat);
  const nearE = DRIVE_E.filter(e => { const [mx, mz] = e.pl.at(e.pl.L * 0.5); return !e.isToll && !e.rd.yfn && Math.hypot(mx - hx, mz - hz) < 110; });
  if (!nearE.length) continue;
  for (let k = 0, tries = 0; k < cnt && tries < cnt * 5; tries++) {
    const e = nearE[tries % nearE.length], s = e.pl.L * (0.18 + 0.64 * ((tries * 0.37) % 1));
    const [px, pz, tx, tz] = e.pl.at(s), side = (tries % 2 ? 1 : -1) * (e.r.w * 0.5 + 0.65);
    const ox = px + tz * side, oz = pz - tx * side;
    if (roadNear(ox, oz, -1, 0.25) || (inBld && inBld(ox, oz, 0.35))) continue;
    OJOL_STANDS.push({ x: ox, y: e.rd.y0 + 0.03, z: oz, yaw: Math.atan2(-tz, tx) + rr(-0.22, 0.22), col: new THREE.Color(pick(OJOL, [1, 1, 1])), rainCol: new THREE.Color('#00e060'), _wet: false });
    k++;
  }
}
const ojolQueueMesh = new THREE.InstancedMesh(VGEO.moto.clone(), vehMat, Math.max(1, OJOL_STANDS.length));
const ojolBrake = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, OJOL_STANDS.length)), 1);
ojolQueueMesh.geometry.setAttribute('aBrake', ojolBrake);
ojolQueueMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, OJOL_STANDS.length) * 3), 3);
ojolQueueMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
/* Matriks statis ojol ngetem di-bake SEKALI saat init (0 upload instanceMatrix per frame!) */
{ const om = new THREE.Matrix4(), oq = new THREE.Quaternion(), op = new THREE.Vector3(), os = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < OJOL_STANDS.length; i++) {
    const o = OJOL_STANDS[i];
    oq.setFromAxisAngle(_pedY, o.yaw); op.set(o.x, o.y, o.z); om.compose(op, oq, os);
    ojolQueueMesh.setMatrixAt(i, om); ojolQueueMesh.setColorAt(i, o.col);
  }
  if (OJOL_STANDS.length > 0) { ojolQueueMesh.instanceMatrix.needsUpdate = true; ojolQueueMesh.instanceColor.needsUpdate = true; } }
ojolQueueMesh.frustumCulled = false; ojolQueueMesh.castShadow = true; ojolQueueMesh.userData.dyn = true; ojolQueueMesh.receiveShadow = true; ojolQueueMesh.layers.set(1); ojolQueueMesh.count = 0; scene.add(ojolQueueMesh);
let _ojolAnyWet = false;

/* Lampu hangat tungsten PKL & Warung malam (2700K glow di bawah tenda PKL & gerobak seluruh Jakarta Pusat!) */
const pklGlowU = { uPklK: { value: 0 } };
const pklGlowMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { uTime: U.uTime, uWet: U.uWet, uPklK: pklGlowU.uPklK },
  vertexShader: `varying vec2 vUv; varying float vId; void main(){ vUv = uv; vId = float(gl_InstanceID); gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform float uTime, uWet, uPklK; varying vec2 vUv; varying float vId;
    void main(){
      float r = length((vUv - 0.5) * 2.0);
      float pool = pow(max(1.0 - r, 0.0), 1.85);
      float bulb = exp(-r * r * 14.0) * 0.75;
      float flick = 0.92 + 0.08 * sin(uTime * 3.1 + vId * 7.7);
      float a = (pool * 0.72 + bulb) * flick * uPklK * (0.85 + 0.45 * uWet);
      if (a < 0.005) discard;
      gl_FragColor = vec4(vec3(1.05, 0.62, 0.22) * a, 1.0);
    }`
});
/* Tambahkan pendar hangat tungsten kuliner malam & nightlife regional Jaksel (Little Tokyo Melawai, Gultik Bulungan, M Bloc, Taman Literasi, Benhil, Palmerah, SPARK, Senopati!) */
const REGIONAL_PKL_COORDS = [
  [106.79770, -6.24150, 1], [106.79745, -6.24185, 2], [106.79815, -6.24125, 2], // M Bloc Space courtyard festoon glow
  [106.79820, -6.24350, 1], [106.79860, -6.24330, 2],                           // Taman Literasi Blok M evening plaza
  [106.80170, -6.24440, 1], [106.80210, -6.24410, 1], [106.80135, -6.24470, 2], // Little Tokyo Melawai izakaya & street food
  [106.79955, -6.24465, 1], [106.79910, -6.24395, 1], [106.80015, -6.24490, 2], // Blok M Square & Gultik Bulungan!
  [106.80380, -6.21210, 1], [106.80330, -6.21245, 2],                           // Senayan Park (SPARK) lakeside promenade
  [106.80650, -6.21990, 2], [106.80680, -6.22920, 2],                           // Hutan Kota GBK & SCBD Ashta
  [106.81120, -6.23450, 2], [106.81160, -6.23520, 2],                           // Senopati & Gunawarman cafes
  [106.81240, -6.20820, 1], [106.81205, -6.20865, 1],                           // Kuliner Malam Pasar Benhil
  [106.79740, -6.20730, 1], [106.79785, -6.20770, 2],                           // Angkringan & PKL Stasiun Palmerah
  [106.79850, -6.23920, 2],                                                      // CSW / ASEAN evening stalls
];
const ALL_PKL_DATA = [...PKL_DATA];
for (const [lon, lat, kind] of REGIONAL_PKL_COORDS) {
  const [px, pz] = toXZ(lon, lat);
  ALL_PKL_DATA.push([px, 0.24, pz, kind]);
}
const pklGlowMesh = new THREE.InstancedMesh(beamGeo, pklGlowMat, Math.max(1, ALL_PKL_DATA.length));
{ const pm = new THREE.Matrix4(), pq = new THREE.Quaternion(), pp = new THREE.Vector3(), ps = new THREE.Vector3();
  ALL_PKL_DATA.forEach((sp, i) => { const sz = sp[3] === 1 ? 6.6 : sp[3] === 2 ? 5.4 : 4.2; pm.compose(pp.set(sp[0], sp[1] + 0.16, sp[2]), pq, ps.set(sz, 1, sz)); pklGlowMesh.setMatrixAt(i, pm); });
  pklGlowMesh.instanceMatrix.needsUpdate = true; }
pklGlowMesh.frustumCulled = false; pklGlowMesh.layers.set(1); pklGlowMesh.renderOrder = 2; pklGlowMesh.count = ALL_PKL_DATA.length; scene.add(pklGlowMesh);

function stepLivingCity(dt) {
  const { CAM, ENV } = ctx;
  const M = _pedM, Q = _pedQ, Y = _pedY, P = _pedP, S = _pedS;
  const writeReal = U.uCel.value <= 0.35;
  /* 1. Lampu PKL & Warung malam (menyala hangat jam 17:30 - 01:00 se-Jakarta termasuk Blok M / Melawai / Benhil!) */
  pklGlowU.uPklK.value = CITY_SCHED.nightPKL * (0.25 + 0.75 * U.uNight.value);
  pklGlowMesh.visible = writeReal && pklGlowU.uPklK.value > 0.02 && ALL_PKL_DATA.length > 0;
  /* 2. Ojol ngetem di pintu stasiun & MRT: matriks statis dibekukan pasca-init, hanya update count/vis & warna jas hujan saat status hujan berubah! */
  const nOjolWant = (writeReal && CAM.cur.zoom > 0.85) ? Math.min(OJOL_STANDS.length, Math.round(OJOL_STANDS.length * CITY_SCHED.ojolK)) : 0;
  ojolQueueMesh.count = nOjolWant;
  ojolQueueMesh.visible = nOjolWant > 0;
  const hasAnyRain = (ENV.anyRain || 0) > 0.02;
  if (nOjolWant > 0 && (hasAnyRain || _ojolAnyWet)) {
    let dirty = false, anyWet = false, maxDirty = 0;
    for (let i = 0; i < OJOL_STANDS.length; i++) {
      const o = OJOL_STANDS[i];
      const wet = hasAnyRain && rainAtSafe(o.x, o.z) > 0.20;
      if (wet) anyWet = true;
      if (wet !== o._wet) { o._wet = wet; ojolQueueMesh.setColorAt(i, wet ? o.rainCol : o.col); dirty = true; maxDirty = i + 1; }
    }
    _ojolAnyWet = anyWet;
    if (dirty && ojolQueueMesh.instanceColor) _uploadRange(ojolQueueMesh.instanceColor, maxDirty);
  }
  /* 3. Minggu Pagi CFD: 150 pesepeda gowes memenuhi Thamrin-Sudirman! */
  const cfdK = CITY_SCHED.cfd;
  let nbk = 0;
  if (writeReal && cfdK > 0.04 && CFD_BIKES.length) {
    for (let i = 0; i < CFD_BIKES.length; i++) {
      const b = CFD_BIKES[i];
      b.s += b.v * dt;
      if (b.s >= b.e.pl.L) {
        let nexts = b.e._cfdOut;
        if (!nexts) nexts = b.e._cfdOut = b.e.out.filter(o => o.cfdClosed);
        if (nexts.length) { b.s -= b.e.pl.L; b.e = nexts[Math.floor(R() * nexts.length)]; }
        else b.s = 0;
      }
      b.e.pl.atInto(b.s, _pedAt);
      const x = _pedAt[0], z = _pedAt[1], tx = _pedAt[2], tz = _pedAt[3];
      const px = x + tz * b.lat, pz = z - tx * b.lat;
      if (!inView(px, pz, 45)) continue;
      Q.setFromAxisAngle(Y, Math.atan2(-tz, tx)); P.set(px, b.e.yat(b.s), pz); S.setScalar(cfdK); M.compose(P, Q, S);
      cfdBikeMesh.setMatrixAt(nbk, M); cfdBikeMesh.setColorAt(nbk++, b.col);
    }
  }
  cfdBikeMesh.visible = nbk > 0; cfdBikeMesh.count = nbk;
  if (nbk > 0) { _uploadRange(cfdBikeMesh.instanceMatrix, nbk); if (cfdBikeMesh.instanceColor) _uploadRange(cfdBikeMesh.instanceColor, nbk); }
}

/* ---------- burung: merpati (boids di atas Monas) + elang bondol (fauna maskot Jakarta) melayang di termal.
   Sayap 2 segmen (bahu + siku) dikepak di vertex shader dengan fase berbeda; tubuh miring (banking) mengikuti belokan ---------- */
const NPG = CFG.birds, NKITE = 3, NB = NPG + NKITE;
const birdGeo = (() => { const P = [], PT = []; const tri = (a, b, c, pt) => { P.push(...a, ...b, ...c); PT.push(pt, pt, pt); };
  const N = [0, 0, 0.5], T = [0, 0, -0.42], U1 = [0, 0.085, 0.02], D1 = [0, -0.075, 0.06], Lx = [-0.075, 0, 0.02], Rx = [0.075, 0, 0.02];
  for (const [a, b] of [[U1, Rx], [Rx, D1], [D1, Lx], [Lx, U1]]) { tri(N, a, b, 3); tri(T, b, a, 0); } // kepala (3) & badan (0)
  for (const sd of [-1, 1]) { const S0 = [sd * 0.07, 0.02, 0.13], S1 = [sd * 0.07, 0.02, -0.12], E0 = [sd * 0.45, 0.03, 0.07], E1 = [sd * 0.45, 0.03, -0.17], T0 = [sd * 0.92, 0.0, -0.06], T1 = [sd * 0.78, 0.0, -0.24];
    tri(S0, E0, S1, 1); tri(S1, E0, E1, 1); tri(E0, T0, E1, 2); tri(E1, T0, T1, 2); }
  tri([0, 0.01, -0.36], [-0.15, 0.0, -0.64], [0.15, 0.0, -0.64], 4); // ekor
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(PT, 1)); g.computeVertexNormals();
  const ab = new Float32Array(NB * 4); for (let i = 0; i < NB; i++) { const kite = i >= NPG; ab.set([R() * 6.28, kite ? 0.15 : 1, kite ? 4.2 : 13 + R() * 3, kite ? 1 : 0], i * 4); }
  g.setAttribute('aB', new THREE.InstancedBufferAttribute(ab, 4)); return g; })();
const birdMat = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, side: THREE.DoubleSide }), 'bird2', sh => {
  sh.vertexShader = rep(sh.vertexShader, '#include <common>', '#include <common>\nattribute float aPart; attribute vec4 aB; varying float vPart; varying float vSp; varying float vSide;');
  sh.vertexShader = rep(sh.vertexShader, '#include <begin_vertex>', `#include <begin_vertex>
    vPart = aPart; vSp = aB.w; vSide = sign(position.x);
    float fl = aB.y * (0.55 + 0.45 * smoothstep(-0.4, 0.4, sin(uTime * 0.35 + aB.x * 3.0))); // fase luncur: amplitudo turun berkala
    float a1 = sin(uTime * aB.z + aB.x) * 0.8 * fl + 0.14, a2 = sin(uTime * aB.z + aB.x - 0.9) * 0.6 * fl + 0.06 - (1.0 - fl) * 0.1;
    if (aPart > 0.5 && aPart < 2.5) { float sd = sign(position.x); vec2 r = vec2(abs(position.x) - 0.07, position.y - 0.02);
      if (aPart > 1.5) { vec2 e = vec2(0.38, 0.01), d = r - e; d = vec2(d.x * cos(a2) - d.y * sin(a2), d.x * sin(a2) + d.y * cos(a2)); r = e + d; }
      r = vec2(r.x * cos(a1) - r.y * sin(a1), r.x * sin(a1) + r.y * cos(a1)); transformed.x = sd * (0.07 + r.x); transformed.y = 0.02 + r.y; }
    transformed.y += aPart < 0.5 ? -sin(uTime * aB.z + aB.x) * 0.02 * fl : 0.0;`);
  sh.fragmentShader = rep(sh.fragmentShader, '#include <common>', '#include <common>\nvarying float vPart; varying float vSp; varying float vSide;');
  sh.fragmentShader = rep(sh.fragmentShader, '#include <color_fragment>', `#include <color_fragment>
    vec3 pg = vPart < 0.5 ? vec3(0.50, 0.52, 0.56) : vPart < 1.5 ? vec3(0.62, 0.64, 0.67) : vPart < 2.5 ? vec3(0.30, 0.31, 0.34) : vPart < 3.5 ? vec3(0.36, 0.40, 0.42) : vec3(0.34, 0.35, 0.38);
    vec3 kt = vPart < 0.5 ? vec3(0.50, 0.24, 0.12) : vPart < 1.5 ? vec3(0.56, 0.27, 0.13) : vPart < 2.5 ? vec3(0.14, 0.09, 0.07) : vPart < 3.5 ? vec3(0.93, 0.91, 0.86) : vec3(0.58, 0.31, 0.16);
    diffuseColor.rgb = pow(mix(pg, kt, vSp), vec3(2.2)) * (gl_FrontFacing ? 1.0 : 0.82);`); });
const birdMesh = new THREE.InstancedMesh(birdGeo, birdMat, NB); birdMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); birdMesh.frustumCulled = false; birdMesh.castShadow = birdMesh.receiveShadow = true; birdMesh.userData.dyn = true; scene.add(birdMesh);
const BC = new THREE.Vector3(MONAS_C[0], 95, MONAS_C[1]);
const GBK_BIRD_C = (() => { const p = toXZ(...BANJSIM_ANCHORS.pulauKembang); return new THREE.Vector3(p[0], 92, p[1]); })();
const BLOKM_BIRD_C = (() => { const p = toXZ(...BANJSIM_ANCHORS.dutaMall); return new THREE.Vector3(p[0], 88, p[1]); })();
const BIRD_HUBS = [BC, GBK_BIRD_C, BLOKM_BIRD_C];
const BIRDS = [];
for (let i = 0; i < NB; i++) {
  const kite = i >= NPG;
  const hub = kite ? BIRD_HUBS[i % BIRD_HUBS.length] : (i < NPG * 0.56 ? BC : i < NPG * 0.82 ? GBK_BIRD_C : BLOKM_BIRD_C);
  BIRDS.push(kite
    ? { kite, hub, a: R() * 6.28, rad: rr(55, 95), w: rr(0.16, 0.22) * (R() < 0.5 ? -1 : 1), y: rr(85, 130), cx: hub.x + rr(-80, 80), cz: hub.z + rr(-80, 80), p: new THREE.Vector3(), v: new THREE.Vector3(1, 0, 0), roll: 0 }
    : { hub, p: new THREE.Vector3(hub.x + rr(-120, 120), rr(55, 140), hub.z + rr(-120, 120)), v: new THREE.Vector3(rr(-1, 1), rr(-0.2, 0.2), rr(-1, 1)).setLength(rr(8, 12)), roll: 0 });
}
const BTMP = { M: new THREE.Matrix4(), Q: new THREE.Quaternion(), Qr: new THREE.Quaternion(), F: new THREE.Vector3(), A: new THREE.Vector3(), C: new THREE.Vector3(), S: new THREE.Vector3(), t: new THREE.Vector3(), Z: new THREE.Vector3(0, 0, 1), sc: new THREE.Vector3(), pv: new THREE.Vector3() };
function stepBirds(dt, t) { const { M, Q, Qr, F, A, C, S, t: tmp, Z, sc, pv } = BTMP;
  for (let i = 0; i < NB; i++) { const b = BIRDS[i], hb = b.hub || BC; pv.copy(b.v);
    if (b.kite) {
      const w = windAt(b.cx, b.cz, t); b.cx += w[0] * dt * 1.5; b.cz += w[1] * dt * 1.5; if (Math.hypot(b.cx - hb.x, b.cz - hb.z) > 260) { b.cx += (hb.x - b.cx) * dt * 0.05; b.cz += (hb.z - b.cz) * dt * 0.05; }
      b.a += b.w * dt; const np = tmp.set(b.cx + Math.cos(b.a) * b.rad, b.y + Math.sin(t * 0.07 + i) * 14, b.cz + Math.sin(b.a) * b.rad); b.v.subVectors(np, b.p).divideScalar(Math.max(dt, 1e-3)); if (b.p.lengthSq() === 0) b.v.set(-Math.sin(b.a), 0, Math.cos(b.a)); b.p.copy(np);
      if (b.v.lengthSq() < 1e-4) b.v.set(1, 0, 0); }
    else { A.set(0, 0, 0); C.set(0, 0, 0); S.set(0, 0, 0); let n = 0;
      for (let k = 0; k < NPG; k++) { const o = BIRDS[k]; if (o === b) continue; const d = b.p.distanceTo(o.p); if (d < 26) { n++; A.add(o.v); C.add(o.p); if (d < 6) S.add(tmp.subVectors(b.p, o.p).divideScalar(d * d + 0.1)); } }
      F.set(0, 0, 0); if (n) { F.add(A.divideScalar(n).sub(b.v).multiplyScalar(0.6)); F.add(C.divideScalar(n).sub(b.p).multiplyScalar(0.12)); }
      F.add(S.multiplyScalar(28)); tmp.subVectors(hb, b.p); const dc = tmp.length(); if (dc > 160) F.add(tmp.multiplyScalar(0.02 * (dc - 160) / dc));
      if (b.p.y < 55) F.y += (55 - b.p.y) * 0.3; if (b.p.y > 150) F.y -= (b.p.y - 150) * 0.3;
      for (let k = NPG; k < NB; k++) { const kp = BIRDS[k].p, d = b.p.distanceTo(kp); if (d < 45) F.add(tmp.subVectors(b.p, kp).multiplyScalar(30 / (d * d + 1))); }
      const w = windAt(b.p.x, b.p.z, t); F.x += w[0] * 0.5; F.z += w[1] * 0.5;
      b.v.addScaledVector(F, dt); b.v.setLength(Math.min(15, Math.max(7, b.v.length()))); b.p.addScaledVector(b.v, dt); }
    const turn = (pv.x * b.v.z - pv.z * b.v.x) / Math.max(1e-3, pv.length() * b.v.length() * Math.max(dt, 1e-3)); b.roll += (THREE.MathUtils.clamp(-turn * (b.kite ? 1.6 : 0.5), -0.85, 0.85) - b.roll) * Math.min(1, dt * 3);
    Q.setFromUnitVectors(Z, tmp.copy(b.v).normalize()); Qr.setFromAxisAngle(Z, b.roll); Q.multiply(Qr); const s0 = b.kite ? 4.4 : 2.5; sc.set(s0, s0, s0); M.compose(b.p, Q, sc); birdMesh.setMatrixAt(i, M); }
  birdMesh.instanceMatrix.needsUpdate = true;
}

  window.__npcAudit = () => {
    const byReg = { pusat: 0, utara: 0, barat: 0, timur_bdj: 0 };
    const byRole = {};
    for (let i = 0; i < PEDS.length; i++) {
      const p = PEDS[i];
      const rg = p.x > 6000 ? 'timur_bdj' : p.z < -2200 ? 'utara' : p.x < -1400 ? 'barat' : 'pusat';
      byReg[rg]++;
      const rk = p.role || (p.stand ? 'stand' : 'walk');
      byRole[rk] = (byRole[rk] || 0) + 1;
    }
    return { totalPeds: PEDS.length, byReg, byRole, ojolStands: OJOL_STANDS.length, pklGlows: ALL_PKL_DATA.length, birds: BIRDS.length };
  };

  window.__railAudit = () => {
    const activeByService = { krl: 0, kai: 0, ars: 0, mrt: 0, lrt: 0 };
    const trains = [];
    for (let i = 0; i < TRAINS.length; i++) {
      const T = TRAINS[i];
      if (T.idle <= 0) activeByService[T.service] = (activeByService[T.service] || 0) + 1;
      const p = T.c.pl.at(Math.max(0, Math.min(T.c.pl.L, T.h)));
      trains.push({
        id: T.id, svc: T.service, series: T.series, corr: T.c.corrName,
        x: Math.round(p[0]), y: +(T.c.yAt(Math.max(0, Math.min(T.c.pl.L, T.h)))).toFixed(1), z: Math.round(p[1]),
        v: +(T.v || 0).toFixed(1), idle: +(T.idle || 0).toFixed(1), dwell: +(T.dwell || 0).toFixed(1),
        doorOpen: +(T.doorOpen || 0).toFixed(2), stop: T.stopInfo?.name || null,
      });
    }
    return {
      corridors: (TRAINS.MAIN || []).map(c => ({ name: c.corrName, lenM: Math.round(c.pl.L), stops: c.stopsBySvc })),
      totalTrains: TRAINS.length,
      activeByService,
      stations: RAIL_STATIONS.length,
      ...railCrossings.summary(),
      trains,
    };
  };

  Object.assign(ctx, {
    BIRDS, CFD_BIKES, PEDS, RAIL_STATIONS, TRAINS, TRAIN_MESHES, _pedY, cfdBikeMesh, ojolQueueMesh, pedMesh, pklGlowMesh, railCrossings, stepBirds, stepLivingCity, stepPeds, stepTrain, trainAt, trainAtInto, umbMesh
  });
}
