import * as THREE from 'three';
import { BANJSIM_ANCHORS, toXZ } from '../../../core/banjsim-datum.js';
import { registerParcelExclusion } from '../../arch/parcel-ledger.js';
import { tubeBetween } from '../../arch/tectonic-kernel.js';

const _rw10 = toXZ(...BANJSIM_ANCHORS.bdjRunway10);
const _rw28 = toXZ(...BANJSIM_ANCHORS.bdjRunway28);
const _rwDx = _rw28[0] - _rw10[0];
const _rwDz = _rw28[1] - _rw10[1];
const _rwLen = Math.hypot(_rwDx, _rwDz);
const _rwAng = Math.atan2(_rwDz, _rwDx);

export const BDJ_RUNWAY_SPEC = Object.freeze({
  icao: 'WAOO',
  iata: 'BDJ',
  name: 'Bandara Internasional Syamsudin Noor',
  rw10: Object.freeze([_rw10[0], _rw10[1]]),
  rw28: Object.freeze([_rw28[0], _rw28[1]]),
  center: Object.freeze([(_rw10[0] + _rw28[0]) * 0.5, (_rw10[1] + _rw28[1]) * 0.5]),
  lengthM: Math.max(2500, Math.round(_rwLen)),
  widthM: 45,
  angleRad: _rwAng,
  dirX: _rwDx / (_rwLen || 1),
  dirZ: _rwDz / (_rwLen || 1),
});

export function getBdjSpec() {
  const [tx, tz] = toXZ(...BANJSIM_ANCHORS.bdjTerminal);
  const atcX = tx + 195, atcZ = tz + 82;
  return {
    name: 'Bandara Internasional Syamsudin Noor (BDJ)',
    terminal: { name: 'Terminal Penumpang BDJ (Atap Intan & Jukung)', cx: tx, cz: tz, plinthY: -0.45, heightM: 21.5 },
    atcTower: { name: 'Menara ATC AirNav Syamsudin Noor', cx: atcX, cz: atcZ, plinthY: -0.45, heightM: 36.5 },
    garbarataCount: 6,
    parkedAircraftCount: 5,
    runway: BDJ_RUNWAY_SPEC,
  };
}

/**
 * Derive live Runway 10/28 geometry from OSM aeroway if extracted, else fall back to verified BDJ_RUNWAY_SPEC.
 */
function resolveActiveRunway(ctx) {
  const aes = ctx.REC?.ae;
  if (Array.isArray(aes) && aes.length) {
    const Qd = ctx.Qd || 0.5;
    let best = null, bestLen = 1500;
    for (const a of aes) {
      if (a.k !== 'rw' || !a.p || a.p.length < 4) continue;
      const x0 = a.p[0] * Qd, z0 = a.p[1] * Qd;
      const x1 = a.p[a.p.length - 2] * Qd, z1 = a.p[a.p.length - 1] * Qd;
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (len > bestLen) {
        bestLen = len;
        const westFirst = x0 <= x1;
        const rw10 = westFirst ? [x0, z0] : [x1, z1];
        const rw28 = westFirst ? [x1, z1] : [x0, z0];
        const dx = rw28[0] - rw10[0], dz = rw28[1] - rw10[1];
        best = {
          rw10,
          rw28,
          center: [(rw10[0] + rw28[0]) * 0.5, (rw10[1] + rw28[1]) * 0.5],
          lengthM: len,
          widthM: 45,
          angleRad: Math.atan2(dz, dx),
          dirX: dx / len,
          dirZ: dz / len,
        };
      }
    }
    if (best) return best;
  }
  return BDJ_RUNWAY_SPEC;
}

export async function initBandaraSyamsudinNoor(ctx) {
  const {
    LK, LMK, addFeat, solidMat, glassMat, nightGlowMat, spireM,
  } = ctx;
  const { frame, box, cyl, tris, quad } = LK;
  const spec = getBdjSpec();
  const rw = resolveActiveRunway(ctx);
  ctx.BDJ_RUNWAY = rw;

  // Materials — all batched into shared archSolidPBR / archGlassPBR / lmkNightGlow shaders!
  const rwAsphalt = solidMat(0x2d3138, { roughness: 0.86, metalness: 0.04, floodK: 0.25 });
  const apronConcrete = solidMat(0xbec2c6, { roughness: 0.78, metalness: 0.05, floodK: 0.40 });
  const paintWhite = solidMat(0xf4f6f8, { roughness: 0.62, metalness: 0.02, floodK: 0.65 });
  const paintYellow = solidMat(0xe8b923, { roughness: 0.58, metalness: 0.04, floodK: 0.75 });
  const roofSilver = solidMat(0xdde4ea, { roughness: 0.30, metalness: 0.64, floodK: 1.20, doubleSide: true });
  const roofGoldRib = solidMat(0xcba04e, { roughness: 0.34, metalness: 0.68, floodK: 1.15 });
  const termWall = solidMat(0xeef1f4, { roughness: 0.52, metalness: 0.08, floodK: 1.05 });
  const steelDark = solidMat(0x464e56, { roughness: 0.44, metalness: 0.58, floodK: 0.75 });
  const atcConcrete = solidMat(0xe6e8ea, { roughness: 0.56, metalness: 0.08, floodK: 1.10 });
  const hangarRoof = solidMat(0x4a6984, { roughness: 0.48, metalness: 0.36, floodK: 0.65 });
  const termGlass = glassMat(0x1b374a, { flH: 4.5, bayW: 2.8, envB: 1.55, nLit: 1.05, warm: true });
  const atcGlass = glassMat(0x164442, { flH: 3.2, bayW: 2.0, envB: 1.65, nLit: 0.95, warm: false });

  // Runway & Apron Night Lighting
  const rwLightWhite = nightGlowMat(0xfff6e0, 2.2, 0.14);
  const rwLightGreen = nightGlowMat(0x2ef078, 2.2, 0.14);
  const rwLightRed = nightGlowMat(0xff3838, 2.3, 0.22);
  const rwLightBlue = nightGlowMat(0x3096ff, 1.9, 0.10);
  const termNightCyan = nightGlowMat(0x52e0ff, 1.75, 0.04);
  const termNightGold = nightGlowMat(0xffcf6a, 1.85, 0.05);

  // Airliner Livery Materials
  const fuseWhite = solidMat(0xf4f6f8, { roughness: 0.32, metalness: 0.25, floodK: 0.9 });
  const wingGrey = solidMat(0xc2c8ce, { roughness: 0.38, metalness: 0.45, floodK: 0.8 });
  const liveryTails = [
    solidMat(0x0b5d9e, { roughness: 0.36, metalness: 0.22, floodK: 0.95 }), // Garuda Indonesia blue/teal
    solidMat(0xd42b2b, { roughness: 0.38, metalness: 0.20, floodK: 0.95 }), // Lion Air red
    solidMat(0x289942, { roughness: 0.38, metalness: 0.20, floodK: 0.95 }), // Citilink green
    solidMat(0x3a266e, { roughness: 0.38, metalness: 0.24, floodK: 0.95 }), // Batik Air indigo
    solidMat(0xe02626, { roughness: 0.36, metalness: 0.22, floodK: 0.95 }), // AirAsia red
  ];

  /* =========================================================================
     1. RUNWAY 10/28 (2,500 m x 45 m), PARALLEL TAXIWAY & NIGHT LIGHTING
     ========================================================================= */
  {
    const [rcx, rcz] = rw.center;
    const rfr = frame(rcx, rcz, rw.angleRad);
    const L = rw.lengthM, W = rw.widthM;
    const fid = addFeat('landmark', {
      n: 'Landasan Pacu 10/28 Bandara Syamsudin Noor (BDJ)',
      cat: 'Bandara Internasional',
      desc: `Runway 10/28 (${Math.round(L)} m × ${W} m) Bandara Internasional Syamsudin Noor, Banjarbaru`,
    }, [rcx, rcz], 4.0);
    registerParcelExclusion(ctx, rcx, rcz, L * 0.52, 130, rw.angleRad, 'bdj_runway_10_28');

    // Grounded asphalt runway deck & paved shoulders
    LMK.put(rwAsphalt, box(rfr, 0, 0, -0.35, L + 90, 0.46, W + 14), fid, { keepMacro: true });
    // Parallel Taxiway Alpha (~155 m north of runway centerline, -v side toward terminal) + 5 connector taxiways
    const twV = -155;
    LMK.put(rwAsphalt, box(rfr, 0, twV, -0.35, L - 120, 0.44, 24), fid, { keepMacro: true });
    for (const cu of [-L * 0.46, -L * 0.22, 0, L * 0.22, L * 0.46]) {
      LMK.put(rwAsphalt, box(rfr, cu, twV * 0.5, -0.35, 24, 0.43, Math.abs(twV)), fid);
      // Yellow taxiway centerline stripe
      LMK.put(paintYellow, box(rfr, cu, twV * 0.5, 0.11, 0.45, 0.04, Math.abs(twV) - 10), fid);
    }
    LMK.put(paintYellow, box(rfr, 0, twV, 0.11, L - 140, 0.04, 0.45), fid);

    // Crisp White Runway Markings: Threshold Piano Keys, Aiming Points, Touchdown Zones & Dashed Centerline
    for (const end of [-1, 1]) {
      const threshU = end * (L * 0.5 - 32);
      // 12 Threshold Piano Keys across width
      for (let k = -5; k <= 5; k++) {
        if (k === 0) continue;
        LMK.put(paintWhite, box(rfr, threshU, k * 3.6, 0.12, 32, 0.05, 1.8), fid);
      }
      // Aiming Point Bold Rectangles (300 m past threshold)
      const aimU = end * (L * 0.5 - 310);
      for (const sd of [-1, 1]) {
        LMK.put(paintWhite, box(rfr, aimU, sd * 10.5, 0.12, 48, 0.05, 6.2), fid);
      }
      // Touchdown Zone Bars (150 m & 450 m past threshold)
      for (const tdOff of [160, 460]) {
        const tdU = end * (L * 0.5 - tdOff);
        for (const sd of [-1, 1]) {
          LMK.put(paintWhite, box(rfr, tdU, sd * 11.5, 0.12, 22, 0.05, 3.2), fid);
        }
      }
      // Runway Edge White Lines (left & right)
      LMK.put(paintWhite, box(rfr, 0, end * (W * 0.48), 0.12, L - 20, 0.05, 0.9), fid);

      // Green Threshold Lights & Red Runway End Lights
      for (let k = -4; k <= 4; k++) {
        const [gx, gz] = rfr.P(end * (L * 0.5 - 2), k * 5.0);
        LMK.put(end === -1 ? rwLightGreen : rwLightRed, new THREE.BoxGeometry(0.55, 0.55, 0.55).translate(gx, 0.35, gz), fid);
      }
      // Sequenced Approach Light System (ALS) extending 360 m beyond each threshold
      for (let a = 1; a <= 6; a++) {
        const au = end * (L * 0.5 + a * 58);
        const barW = a === 3 ? 28 : 11;
        LMK.put(rwLightWhite, box(rfr, au, 0, 0.45, 0.85, 0.55, barW), fid);
      }
      // PAPI 4-Box Precision Approach Path Indicator (left side of touchdown zone)
      for (let p = 0; p < 4; p++) {
        const [px, pz] = rfr.P(end * (L * 0.5 - 280), -W * 0.65 - p * 4.2);
        LMK.put(p < 2 ? rwLightRed : rwLightWhite, new THREE.BoxGeometry(1.1, 0.8, 1.1).translate(px, 0.45, pz), fid);
      }
    }

    // Dashed Centerline Stripes + Night Runway Edge Lights (every 60 m along both edges)
    const nDash = Math.floor((L - 180) / 56);
    for (let i = 0; i < nDash; i++) {
      const du = -(L * 0.5 - 95) + (i + 0.5) * ((L - 190) / nDash);
      LMK.put(paintWhite, box(rfr, du, 0, 0.12, 30, 0.05, 0.95), fid);
      if (i % 2 === 0) {
        for (const sd of [-1, 1]) {
          const [ex, ez] = rfr.P(du, sd * (W * 0.5 + 1.8));
          LMK.put(rwLightWhite, new THREE.BoxGeometry(0.55, 0.62, 0.55).translate(ex, 0.36, ez), fid);
        }
        // Blue taxiway edge lights along parallel Taxiway Alpha
        const [tx, tz] = rfr.P(du, twV - 13.0);
        LMK.put(rwLightBlue, new THREE.BoxGeometry(0.45, 0.50, 0.45).translate(tx, 0.32, tz), fid);
      }
    }
  }

  /* =========================================================================
     2. ICONIC BDJ PASSENGER TERMINAL ("INTAN & JUKUNG" FACETED ROOF + 6 GARBARATA)
     ========================================================================= */
  {
    const { cx, cz, plinthY } = spec.terminal;
    const tfr = frame(cx, cz, rw.angleRad);
    const fid = addFeat('landmark', {
      n: 'Terminal Penumpang Bandara Internasional Syamsudin Noor (BDJ)',
      cat: 'Bandara Internasional',
      desc: 'Terminal baru Bandara Syamsudin Noor (2019) dengan atap bergelombang motif Intan & Perahu Jukung serta 6 garbarata',
    }, [cx, cz], 22.5);
    registerParcelExclusion(ctx, cx, cz, 195, 130, rw.angleRad, 'bdj_terminal_apron');

    // Expansive Concrete Aircraft Apron (+v = south toward Taxiway Alpha & Runway 10/28)
    LMK.put(apronConcrete, box(tfr, 0, 92, plinthY, 440, 0.60, 175), fid, { keepMacro: true });
    // Apron lead-in taxi lines & stand boxes
    for (let g = 0; g < 6; g++) {
      const gu = -96 + g * 38.4;
      LMK.put(paintYellow, box(tfr, gu, 98, 0.16, 0.55, 0.04, 86), fid);
      LMK.put(paintYellow, box(tfr, gu, 68, 0.16, 12.0, 0.04, 0.55), fid);
    }

    // Grounded Terminal Podium & Concourse Hall (232 m x 68 m)
    LMK.put(apronConcrete, box(tfr, 0, -4, plinthY, 248, 0.95, 86), fid, { keepMacro: true });
    // Recessed Double-Height Curtain-Wall Glass Concourse (recessed 4.5 m beneath sculpted roof eaves)
    LMK.put(termGlass, box(tfr, 0, -4, 0.50, 218, 12.2, 56), fid, { keepMacro: true });
    // Mezzanine structural floor slab & concrete end cores
    LMK.put(termWall, box(tfr, 0, -4, 6.2, 220, 0.85, 57.5), fid);
    for (const su of [-109, 109]) {
      LMK.put(termWall, box(tfr, su, -4, 0.50, 14.0, 12.6, 59.0), fid, { keepMacro: true });
    }

    // Iconic Angled Structural V-Tree Columns along Airside (+v) and Landside (-v) Concourse Fronts
    for (let i = -5; i <= 5; i++) {
      const cu = i * 21.0;
      for (const sd of [-1, 1]) {
        const cv = -4 + sd * 31.0;
        const pBase = tfr.P3(cu, cv, 0.50);
        const pL = tfr.P3(cu - 3.6, cv + sd * 1.4, 13.6);
        const pR = tfr.P3(cu + 3.6, cv + sd * 1.4, 13.6);
        LMK.put(termWall, tubeBetween(pBase, pL, 0.42, 7), fid);
        LMK.put(termWall, tubeBetween(pBase, pR, 0.42, 7), fid);
      }
    }

    // Sculpted Faceted Diamond ("Intan") & Curved "Jukung" Wave Terminal Roof Shell (246 m x 78 m)
    const NU = 24, NV = 8, halfL = 123, halfW = 39;
    const roofY = (s, t) => {
      // Sweeping triple-wave jukung silhouette rising higher at the central departure hall (s=0 -> ~20.8m)
      const waveU = Math.cos(s * Math.PI * 1.5) * 2.4 + Math.cos(s * Math.PI * 0.5) * 4.2;
      const facetV = (1 - Math.abs(t)) * 2.8 + Math.abs(Math.sin(s * Math.PI * 6)) * 0.65;
      return 13.2 + waveU + facetV;
    };
    const rPts = [];
    const Q = (i, j) => {
      const s = (i / NU) * 2 - 1, t = (j / NV) * 2 - 1;
      return tfr.P3(s * halfL, -4 + t * halfW, roofY(s, t));
    };
    for (let i = 0; i < NU; i++) {
      for (let j = 0; j < NV; j++) {
        const a = Q(i, j), b = Q(i + 1, j), c = Q(i + 1, j + 1), d = Q(i, j + 1);
        rPts.push(...quad(a, b, c, d));
      }
    }
    LMK.put(roofSilver, tris(rPts, true), fid, { keepMacro: true });
    // Golden architectural fascia ribs tracing the front & airside wave profile + night cyan/gold LEDs
    for (const jEdge of [0, NV]) {
      const edgePts = [];
      for (let i = 0; i <= NU; i++) {
        const q = Q(i, jEdge);
        edgePts.push(new THREE.Vector3(q[0], q[1], q[2]));
      }
      const curve = new THREE.CatmullRomCurve3(edgePts);
      LMK.put(roofGoldRib, new THREE.TubeGeometry(curve, 24, 0.42, 6), fid, { keepMacro: true });
      LMK.put(jEdge === 0 ? termNightGold : termNightCyan, new THREE.TubeGeometry(curve, 20, 0.16, 5), fid);
    }

    // Landside Departure Drop-off Canopy (-v)
    LMK.put(roofSilver, box(tfr, 0, -45.5, 6.8, 178, 0.72, 13.5), fid, { keepMacro: true });
    LMK.put(termNightGold, box(tfr, 0, -52.0, 6.8, 174, 0.22, 0.22), fid);

    // 6 Articulated Garbarata Jetbridges extending South (+v) onto Apron Stands
    for (let g = 0; g < spec.garbarataCount; g++) {
      const gu = -96 + g * 38.4;
      // Fixed pier connector + circular rotunda
      LMK.put(termWall, box(tfr, gu, 31.0, 4.4, 4.2, 3.6, 13.0), fid);
      const [rx, rz] = tfr.P(gu, 38.5);
      LMK.put(steelDark, cyl(rx, rz, 0.15, 7.9, 2.4, 2.4, 12), fid);
      // Articulated glazed boarding tunnel reaching aircraft door
      LMK.put(termWall, box(tfr, gu + 1.8, 51.5, 4.3, 3.2, 3.2, 23.0), fid, { keepMacro: true });
      LMK.put(termGlass, box(tfr, gu + 1.8, 51.5, 5.1, 3.35, 1.5, 18.0), fid);
      // Grounded dual-wheel telescoping support bogie
      const [bx, bz] = tfr.P(gu + 1.8, 59.5);
      LMK.put(steelDark, cyl(bx, bz, 0.15, 4.3, 0.45, 0.40, 8), fid);
      LMK.put(steelDark, box(tfr, gu + 1.8, 59.5, 0.15, 3.2, 0.95, 1.4), fid);
    }

    /* 3. Five Parked Indonesian Commercial Airliners (B737/A320 scale) at Apron Bays */
    const addParkedAirliner = (au, av, heading, liveryMat) => {
      const afr = frame(...tfr.P(au, av), rw.angleRad + heading);
      const yFus = 3.2;
      // Sleek cylindrical fuselage + tapered nose cone + tailcone
      const [fx, fz] = afr.P(0, 0);
      LMK.put(fuseWhite, new THREE.CylinderGeometry(1.92, 1.92, 27.0, 12).rotateZ(Math.PI * 0.5).rotateY(afr.ry).translate(fx, yFus, fz), fid, { keepMacro: true });
      const [nx, nz] = afr.P(16.2, 0);
      LMK.put(fuseWhite, new THREE.ConeGeometry(1.92, 6.2, 12).rotateZ(-Math.PI * 0.5).rotateY(afr.ry).translate(nx, yFus - 0.15, nz), fid);
      const [tx, tz] = afr.P(-16.5, 0);
      LMK.put(fuseWhite, new THREE.ConeGeometry(1.92, 7.0, 12).rotateZ(Math.PI * 0.5).rotateY(afr.ry).translate(tx, yFus + 0.25, tz), fid);
      // Swept Main Wings (34 m wingspan) + Winglets
      for (const sd of [-1, 1]) {
        const w0 = afr.P3(4.5, sd * 1.6, yFus - 0.55);
        const w1 = afr.P3(-2.8, sd * 1.6, yFus - 0.55);
        const w2 = afr.P3(-6.2, sd * 17.2, yFus + 0.55);
        const w3 = afr.P3(-3.8, sd * 17.2, yFus + 0.55);
        LMK.put(wingGrey, tris(quad(w0, w1, w2, w3), true), fid, { keepMacro: true });
        // Blended vertical winglet in airline livery color
        LMK.put(liveryMat, box(afr, -5.0, sd * 17.1, yFus + 0.45, 2.2, 2.2, 0.22), fid);
        // Underwing turbofan engine nacelle
        const [ex, ez] = afr.P(1.4, sd * 6.2);
        LMK.put(liveryMat, new THREE.CylinderGeometry(0.92, 0.86, 4.2, 10).rotateZ(Math.PI * 0.5).rotateY(afr.ry).translate(ex, yFus - 1.35, ez), fid);
      }
      // Vertical Tail Fin (airline livery) + Horizontal Stabilizers
      LMK.put(liveryMat, box(afr, -15.6, 0, yFus + 1.2, 5.4, 6.8, 0.42), fid, { keepMacro: true });
      LMK.put(wingGrey, box(afr, -16.2, 0, yFus + 0.65, 3.2, 0.24, 12.6), fid);
      // Grounded Landing Gear Struts
      LMK.put(steelDark, box(afr, 11.5, 0, 0.15, 0.45, 2.2, 0.45), fid);
      LMK.put(steelDark, box(afr, -1.5, -3.2, 0.15, 0.55, 2.4, 0.55), fid);
      LMK.put(steelDark, box(afr, -1.5, 3.2, 0.15, 0.55, 2.4, 0.55), fid);
    };

    for (let p = 0; p < spec.parkedAircraftCount; p++) {
      const gu = -96 + p * 38.4;
      addParkedAirliner(gu, 78.5, -Math.PI * 0.5, liveryTails[p % liveryTails.length]);
    }
  }

  /* =========================================================================
     4. AIRNAV ATC CONTROL TOWER (36.5 m) & CARGO / MAINTENANCE HANGARS
     ========================================================================= */
  {
    const { cx, cz, plinthY } = spec.atcTower;
    const afr = frame(cx, cz, rw.angleRad);
    const fid = addFeat('landmark', {
      n: 'Menara ATC AirNav Syamsudin Noor (WAOO)',
      cat: 'Navigasi Penerbangan',
      desc: 'Menara pemandu lalu lintas udara setinggi 36 meter Bandara Syamsudin Noor',
    }, [cx, cz], 38.0);
    registerParcelExclusion(ctx, cx, cz, 26, 26, rw.angleRad, 'bdj_atc_tower');

    // Grounded operational base building
    LMK.put(atcConcrete, box(afr, 0, 0, plinthY, 26, 6.2, 22), fid, { keepMacro: true });
    LMK.put(termGlass, box(afr, 0, 11.0, 1.4, 18, 3.4, 0.5), fid);
    // Tapered sculptural reinforced-concrete ATC shaft (y = 5.7 -> 27.5 m)
    LMK.put(atcConcrete, cyl(cx, cz, 5.7, 21.8, 4.4, 3.3, 8), fid, { keepMacro: true });
    // Flared equipment gallery + catwalk balcony + 12-sided canted panoramic control cab
    LMK.put(atcConcrete, cyl(cx, cz, 26.8, 2.4, 3.6, 6.2, 12), fid, { keepMacro: true });
    LMK.put(steelDark, cyl(cx, cz, 29.2, 0.45, 7.0, 7.0, 12), fid);
    LMK.put(atcGlass, cyl(cx, cz, 29.65, 3.6, 5.4, 6.4, 12), fid, { keepMacro: true });
    // Overhanging sun-visor roof + rotating white radar radome + red aviation beacon
    LMK.put(roofSilver, cyl(cx, cz, 33.25, 0.85, 7.3, 6.6, 12), fid, { keepMacro: true });
    LMK.put(paintWhite, new THREE.SphereGeometry(2.1, 14, 10).translate(cx, 35.8, cz), fid);
    LMK.put(spireM, cyl(cx + 3.2, cz, 34.1, 4.2, 0.14, 0.05, 6), fid);
    LMK.put(rwLightRed, new THREE.SphereGeometry(0.38, 8, 6).translate(cx + 3.2, 38.5, cz), fid);

    // Adjacent Cargo Terminal & Maintenance Hangars East of Terminal
    const [hgX, hgZ] = afr.P(115, -30);
    const hfr = frame(hgX, hgZ, rw.angleRad);
    LMK.put(termWall, box(hfr, 0, 0, -0.45, 74, 12.5, 42), fid, { keepMacro: true });
    LMK.put(hangarRoof, box(hfr, 0, 0, 12.05, 76, 1.6, 44), fid, { keepMacro: true });
    LMK.put(steelDark, box(hfr, 0, 21.1, 0.15, 46, 10.2, 0.55), fid);
  }
}
