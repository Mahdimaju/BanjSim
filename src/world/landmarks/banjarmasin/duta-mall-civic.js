import * as THREE from 'three';
import { BANJSIM_ANCHORS, toXZ } from '../../../core/banjsim-datum.js';
import { registerParcelExclusion } from '../../arch/parcel-ledger.js';
import { tubeBetween } from '../../arch/tectonic-kernel.js';

export function getDutaMallSpec() {
  const [dx, dz] = toXZ(...BANJSIM_ANCHORS.dutaMall);
  const [bx, bz] = toXZ(...BANJSIM_ANCHORS.balaiKota);
  const [rx, rz] = toXZ(...BANJSIM_ANCHORS.rsudUlin);
  const [lx, lz] = toXZ(...BANJSIM_ANCHORS.bundaranLiangAnggang);
  return {
    dutaMall: { name: 'Duta Mall & Mercure Hotel Banjarmasin', cx: dx, cz: dz, plinthY: -0.45, heightM: 44.0 },
    balaiKota: { name: 'Balai Kota Banjarmasin', cx: bx, cz: bz, plinthY: -0.45, heightM: 21.0 },
    rsudUlin: { name: 'RSUD Ulin Banjarmasin', cx: rx, cz: rz, plinthY: -0.45, heightM: 34.0 },
    liangAnggang: { name: 'Bundaran Liang Anggang (Tugu Intan)', cx: lx, cz: lz, plinthY: -0.45, heightM: 18.5 },
  };
}

export async function initDutaMallCivic(ctx) {
  const {
    LK, LMK, addFeat, goldM, lampLM, marble, solidMat, glassMat, nightGlowMat,
    spireM, stoneLM, tileM, woodLM,
  } = ctx;
  const { frame, box, cyl, gable, hip } = LK;
  const specs = getDutaMallSpec();

  const warmPlaster = solidMat(0xebe6dc, { roughness: 0.58, metalness: 0.05, floodK: 1.05 });
  const mallAlucobond = solidMat(0xdbe1e6, { roughness: 0.42, metalness: 0.34, floodK: 1.05 });
  const mallSlate = solidMat(0x464e58, { roughness: 0.56, metalness: 0.22, floodK: 0.75 });
  const mercurePlum = solidMat(0x6d3258, { roughness: 0.48, metalness: 0.16, floodK: 1.0 });
  const hospitalWhite = solidMat(0xf2f5f7, { roughness: 0.48, metalness: 0.06, floodK: 1.0 });
  const medicalTeal = solidMat(0x1b7c74, { roughness: 0.44, metalness: 0.24, floodK: 0.95 });
  const emergencyRed = solidMat(0xc42d2d, { roughness: 0.46, metalness: 0.16, floodK: 1.0 });
  const banjarTerracotta = solidMat(0x9a3d28, { roughness: 0.68, metalness: 0.08, floodK: 0.85 });
  const diamondSilver = solidMat(0xdcebf4, { roughness: 0.18, metalness: 0.84, floodK: 1.35 });
  const glassCyan = glassMat(0x1f3c4c, { flH: 3.6, bayW: 2.4, envB: 1.5, nLit: 1.0, warm: false });
  const glassWarm = glassMat(0x283640, { flH: 3.4, bayW: 2.2, envB: 1.45, nLit: 1.05, warm: true });
  const ledGold = nightGlowMat(0xffcc62, 1.85, 0.06);
  const ledCyan = nightGlowMat(0x40e0ff, 1.8, 0.04);
  const ledMagenta = nightGlowMat(0xf052a8, 1.75, 0.04);
  const ledGreen = nightGlowMat(0x38e880, 1.75, 0.06);

  /* =========================================================================
     1. DUTA MALL BANJARMASIN + MERCURE HOTEL TOWER
     ========================================================================= */
  {
    const { cx, cz, plinthY } = specs.dutaMall;
    const ang = 0.54; // Aligned with Jl. Ahmad Yani Km 2 corridor
    const fr = frame(cx, cz, ang);
    const fid = addFeat('landmark', {
      n: 'Duta Mall & Mercure Banjarmasin',
      cat: 'Pusat Perbelanjaan & Hotel',
      desc: 'Mal terbesar di Kalimantan Selatan & Hotel Mercure di koridor Jl. Ahmad Yani Km 2',
    }, [cx, cz], 45.0);
    registerParcelExclusion(ctx, cx, cz, 84, 58, ang, 'duta_mall_mercure');

    // Grounded expansive commercial podium base
    LMK.put(stoneLM, box(fr, 0, 0, plinthY, 152, 0.95, 102), fid, { keepMacro: true });
    // Main 4-level Duta Mall retail podium (138 m x 86 m x 19.5 m)
    LMK.put(mallAlucobond, box(fr, -4, 0, 0.5, 136, 18.8, 84), fid, { keepMacro: true });
    LMK.put(mallSlate, box(fr, -4, 0, 19.3, 137.4, 1.25, 85.4), fid, { keepMacro: true });

    // Sweeping front entrance rotunda drum + recessed glazed retail atrium facing Jl. A. Yani (-v)
    const [rotX, rotZ] = fr.P(-18, -42.5);
    LMK.put(glassWarm, cyl(rotX, rotZ, 0.5, 17.5, 15.2, 15.2, 24), fid, { keepMacro: true });
    LMK.put(mallAlucobond, cyl(rotX, rotZ, 18.0, 2.2, 16.4, 16.8, 24), fid, { keepMacro: true });
    LMK.put(ledGold, new THREE.TorusGeometry(16.7, 0.22, 6, 32).rotateX(Math.PI / 2).translate(rotX, 19.3, rotZ), fid);
    // Rotunda cantilevered porte-cochere canopy
    LMK.put(mallSlate, cyl(rotX, rotZ, 5.4, 0.72, 19.8, 19.4, 24), fid);
    LMK.put(ledMagenta, new THREE.TorusGeometry(19.6, 0.14, 6, 32).rotateX(Math.PI / 2).translate(rotX, 5.75, rotZ), fid);

    // Recessed facade storefront bays + glowing architectural fascia ribbons along front
    for (let i = -3; i <= 3; i++) {
      const du = -4 + i * 17.5;
      if (Math.abs(du + 18) < 16) continue;
      LMK.put(glassWarm, box(fr, du, -41.7, 1.4, 12.6, 15.4, 1.2), fid);
      LMK.put(mallAlucobond, box(fr, du - 6.8, -42.2, 0.5, 1.35, 18.8, 1.35), fid);
    }
    LMK.put(ledCyan, box(fr, 24, -42.3, 18.2, 74, 0.34, 0.28), fid);
    LMK.put(ledGold, box(fr, 24, -42.3, 13.4, 74, 0.26, 0.24), fid);

    // Barrel-vaulted glass atrium skylight running along mall roof
    const [skX, skZ] = fr.P(-6, 0);
    LMK.put(glassCyan, new THREE.CylinderGeometry(7.2, 7.2, 84, 14, 1, false, 0, Math.PI).rotateZ(Math.PI * 0.5).rotateY(fr.ry).translate(skX, 20.4, skZ), fid);

    // 10-Story Mercure Banjarmasin Hotel Tower rising on East Wing (y = 19.3 -> 44.0 m)
    const tU = 38, tV = 12, tW = 42, tD = 20, tY0 = 19.3, tH = 24.2;
    LMK.put(glassWarm, box(fr, tU, tV, tY0, tW - 1.4, tH, tD - 1.4), fid, { keepMacro: true });
    // Continuous horizontal floor slab fins + vertical structural corner blades + Mercure plum crown band
    for (let fl = 0; fl <= 6; fl++) {
      const fy = tY0 + fl * (tH / 6);
      LMK.put(warmPlaster, box(fr, tU, tV, fy, tW + 0.6, 0.55, tD + 0.6), fid);
    }
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        LMK.put(warmPlaster, box(fr, tU + sx * (tW * 0.48), tV + sz * (tD * 0.48), tY0, 1.8, tH + 1.2, 1.8), fid);
      }
    }
    LMK.put(mercurePlum, box(fr, tU, tV, tY0 + tH, tW + 1.2, 2.4, tD + 1.2), fid, { keepMacro: true });
    LMK.put(ledMagenta, box(fr, tU, tV - tD * 0.5 - 0.68, tY0 + tH + 1.2, tW * 0.72, 0.34, 0.22), fid);
  }

  /* =========================================================================
     2. BALAI KOTA BANJARMASIN (BANJAR BUBUNGAN TINGGI CIVIC HALL)
     ========================================================================= */
  {
    const { cx, cz, plinthY } = specs.balaiKota;
    const ang = 0.04; // Facing North-East / Jl. R.E. Martadinata
    const fr = frame(cx, cz, ang);
    const fid = addFeat('landmark', {
      n: 'Balai Kota Banjarmasin',
      cat: 'Pemerintahan Kota',
      desc: 'Kantor Pemerintah Kota Banjarmasin bergaya arsitektur Rumah Banjar Bubungan Tinggi',
    }, [cx, cz], 22.0);
    registerParcelExclusion(ctx, cx, cz, 44, 34, ang, 'balai_kota_banjarmasin');

    // Grounded civic stone terrace & ceremonial forecourt plaza
    LMK.put(stoneLM, box(fr, 0, 0, plinthY, 76, 1.05, 56), fid, { keepMacro: true });
    LMK.put(marble, box(fr, 0, -4, 0.60, 58, 0.55, 28), fid, { keepMacro: true });
    const baseY = 1.15;

    // Symmetrical 3-story civic main wing + recessed colonnaded front facade
    LMK.put(warmPlaster, box(fr, 0, -4, baseY, 52, 10.6, 22), fid, { keepMacro: true });
    LMK.put(glassCyan, box(fr, 0, -14.8, baseY + 1.1, 44, 8.2, 0.6), fid);
    // 10 rhythmic classical-Banjar front portico piers + porte-cochere
    for (let i = 0; i < 10; i++) {
      const du = -22.5 + (i / 9) * 45.0;
      LMK.put(marble, box(fr, du, -15.6, baseY, 0.85, 10.6, 0.85), fid);
    }
    // Projecting ceremonial front porch + stairs
    LMK.put(marble, box(fr, 0, -19.2, baseY, 16.0, 5.2, 6.8), fid);
    LMK.put(warmPlaster, box(fr, 0, -19.2, baseY + 5.2, 17.6, 0.75, 7.6), fid);
    for (let s = 0; s < 4; s++) {
      LMK.put(stoneLM, box(fr, 0, -22.8 - s * 0.55, 0.1 + (3 - s) * 0.25, 11.0, 0.30, 0.65), fid);
    }

    // Authentic Steep-Pitched Rumah Banjar Bubungan Tinggi Central Roof + Lower Side Hip Wings
    LMK.put(tileM, hip(fr, -28.0, 28.0, -17.0, 9.0, baseY + 10.5, baseY + 14.4), fid, { keepMacro: true });
    const bubungan = gable(fr, -10.5, 10.5, 9.2, baseY + 12.2, baseY + 19.6, 0.9);
    LMK.put(banjarTerracotta, bubungan.roof, fid, { keepMacro: true });
    LMK.put(warmPlaster, bubungan.ends, fid);
    // Crossed golden Jamang / Layang-layang finials at both high ridge peaks
    for (const du of [-11.2, 11.2]) {
      const p0 = fr.P3(du, -4, baseY + 19.2);
      LMK.put(goldM, tubeBetween(p0, fr.P3(du + Math.sign(du) * 0.6, -5.5, baseY + 21.2), 0.14, 6), fid);
      LMK.put(goldM, tubeBetween(p0, fr.P3(du + Math.sign(du) * 0.6, -2.5, baseY + 21.2), 0.14, 6), fid);
    }
    // Forecourt ceremonial flagpole (Sang Saka Merah Putih mast)
    const [fpx, fpz] = fr.P(0, 18.0);
    LMK.put(stoneLM, cyl(fpx, fpz, 0.60, 0.85, 1.8, 1.5, 8), fid);
    LMK.put(spireM, cyl(fpx, fpz, 1.45, 15.5, 0.14, 0.06, 8), fid);
    LMK.put(emergencyRed, box(fr, 1.3, 18.0, 15.6, 2.5, 0.85, 0.08), fid);
    LMK.put(hospitalWhite, box(fr, 1.3, 18.0, 14.75, 2.5, 0.85, 0.08), fid);
  }

  /* =========================================================================
     3. RSUD ULIN BANJARMASIN (PROVINCIAL HOSPITAL TOWER + ROOFTOP HELIPAD)
     ========================================================================= */
  {
    const { cx, cz, plinthY } = specs.rsudUlin;
    const ang = 0.54;
    const fr = frame(cx, cz, ang);
    const fid = addFeat('landmark', {
      n: 'RSUD Ulin Banjarmasin',
      cat: 'Rumah Sakit Rujukan',
      desc: 'Rumah Sakit Umum Daerah Ulin Kalimantan Selatan dengan menara medis & helipad atap',
    }, [cx, cz], 35.5);
    registerParcelExclusion(ctx, cx, cz, 52, 36, ang, 'rsud_ulin');

    LMK.put(stoneLM, box(fr, 0, 0, plinthY, 92, 0.90, 62), fid, { keepMacro: true });
    // Podium wings + main 8-story clinical tower
    LMK.put(hospitalWhite, box(fr, 0, 0, 0.45, 82, 12.0, 48), fid, { keepMacro: true });
    LMK.put(hospitalWhite, box(fr, -6, 2, 12.45, 48, 21.0, 26), fid, { keepMacro: true });
    // Recessed ribbon medical windows & teal structural sunshades
    for (let fl = 0; fl < 6; fl++) {
      const fy = 13.4 + fl * 3.35;
      LMK.put(glassCyan, box(fr, -6, 2, fy, 48.3, 1.85, 26.3), fid);
      LMK.put(medicalTeal, box(fr, -6, 2, fy + 1.95, 49.4, 0.34, 27.4), fid);
    }
    // Red-accent IGD Emergency entrance canopy
    LMK.put(emergencyRed, box(fr, 14, -26.5, 4.8, 22, 0.85, 7.2), fid);
    for (const du of [5, 23]) LMK.put(hospitalWhite, box(fr, du, -29.2, 0.45, 0.65, 4.4, 0.65), fid);

    // Rooftop Helipad with crisp white H marking & green perimeter approach lights
    const [hx, hz] = fr.P(-6, 2);
    const heliY = 33.45;
    LMK.put(mallSlate, cyl(hx, hz, heliY, 0.65, 9.6, 9.6, 24), fid, { keepMacro: true });
    LMK.put(goldM, new THREE.TorusGeometry(8.1, 0.24, 6, 28).rotateX(Math.PI / 2).translate(hx, heliY + 0.68, hz), fid);
    // Bold 'H' marking on helipad
    LMK.put(hospitalWhite, box(fr, -8.5, 2, heliY + 0.66, 1.1, 0.10, 7.4), fid);
    LMK.put(hospitalWhite, box(fr, -3.5, 2, heliY + 0.66, 1.1, 0.10, 7.4), fid);
    LMK.put(hospitalWhite, box(fr, -6.0, 2, heliY + 0.66, 4.2, 0.10, 1.1), fid);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      LMK.put(ledGreen, new THREE.SphereGeometry(0.24, 6, 6).translate(hx + Math.cos(a) * 9.3, heliY + 0.78, hz + Math.sin(a) * 9.3), fid);
    }
  }

  /* =========================================================================
     4. BUNDARAN LIANG ANGGANG (BANJARBARU / BDJ AIRPORT GATEWAY MONUMENT)
     ========================================================================= */
  {
    const { cx, cz, plinthY } = specs.liangAnggang;
    const fid = addFeat('landmark', {
      n: 'Bundaran Liang Anggang',
      cat: 'Gerbang Bandara BDJ',
      desc: 'Bundaran simpang empat utama menuju Bandara Internasional Syamsudin Noor & Banjarbaru',
    }, [cx, cz], 19.5);
    registerParcelExclusion(ctx, cx, cz, 30, 30, 0, 'bundaran_liang_anggang');

    // Landscaped circular traffic island + stepped granite monument base
    LMK.put(stoneLM, cyl(cx, cz, plinthY, 0.95, 25.5, 24.8, 32), fid, { keepMacro: true });
    LMK.put(medicalTeal, cyl(cx, cz, 0.50, 0.35, 22.8, 22.4, 32), fid);
    LMK.put(marble, cyl(cx, cz, 0.85, 1.65, 9.4, 8.2, 16), fid, { keepMacro: true });
    LMK.put(goldM, cyl(cx, cz, 2.50, 0.42, 7.4, 7.0, 16), fid);

    // 4 Sweeping White Architectural Gateway Ribs cradling a Faceted Martapura Diamond (Intan) Crown!
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI * 0.25;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(cx + Math.cos(a) * 6.8, 2.6, cz + Math.sin(a) * 6.8),
        new THREE.Vector3(cx + Math.cos(a) * 5.2, 8.8, cz + Math.sin(a) * 5.2),
        new THREE.Vector3(cx + Math.cos(a) * 2.1, 13.8, cz + Math.sin(a) * 2.1),
      ]);
      LMK.put(hospitalWhite, new THREE.TubeGeometry(curve, 12, 0.58, 7), fid, { keepMacro: true });
      LMK.put(ledGold, new THREE.TubeGeometry(curve, 10, 0.16, 5), fid);
    }
    // Iconic Faceted Martapura Intan (Octahedron Diamond) floating in cradle
    LMK.put(diamondSilver, new THREE.OctahedronGeometry(3.2, 0).scale(1.0, 1.35, 1.0).translate(cx, 15.2, cz), fid, { keepMacro: true });
    LMK.put(ledCyan, new THREE.TorusGeometry(4.2, 0.16, 6, 24).rotateX(Math.PI / 2).translate(cx, 12.2, cz), fid);
    LMK.put(lampLM, new THREE.SphereGeometry(0.45, 8, 8).translate(cx, 19.6, cz), fid);
  }
}
