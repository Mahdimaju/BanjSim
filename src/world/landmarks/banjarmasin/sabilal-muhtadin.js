import * as THREE from 'three';
import { BANJSIM_ANCHORS, toXZ } from '../../../core/banjsim-datum.js';
import { registerParcelExclusion } from '../../arch/parcel-ledger.js';

export function getSabilalSpec() {
  const [cx, cz] = toXZ(...BANJSIM_ANCHORS.sabilalMuhtadin);
  return {
    name: 'Masjid Raya Sabilal Muhtadin',
    cx,
    cz,
    plinthY: -0.45,
    heightM: 46.5,
    mainDomeR: 16.5,
    mainMinaretH: 45.5,
    cornerMinaretH: 21.8,
  };
}

export async function initSabilalMuhtadin(ctx) {
  const {
    LK, LMK, ORN, addFeat, goldM, lampLM, marble, solidMat, glassMat, nightGlowMat,
    stoneLM, waterMat,
  } = ctx;
  const { frame, box, cyl } = LK;
  const spec = getSabilalSpec();
  const { cx, cz, plinthY, mainDomeR, mainMinaretH, cornerMinaretH } = spec;

  // Oriented toward Qibla from Banjarmasin (~292.5 deg WNW -> ~22.5 deg north of West)
  const qiblaAng = -0.39;
  const fr = frame(cx, cz, qiblaAng);
  const fid = addFeat('landmark', {
    n: 'Masjid Raya Sabilal Muhtadin',
    cat: 'Masjid Ikonik',
    desc: 'Masjid Raya Provinsi Kalimantan Selatan (1981), kubah tembaga-emas & menara 45 meter',
  }, [cx, cz], mainMinaretH + 3.5);
  registerParcelExclusion(ctx, cx, cz, 56, 52, qiblaAng, 'sabilal_muhtadin');

  const creamWall = solidMat(0xefeae0, { roughness: 0.56, metalness: 0.04, floodK: 1.15 });
  const graniteBase = solidMat(0x5b6064, { roughness: 0.72, metalness: 0.06, floodK: 0.65 });
  const plazaMarble = solidMat(0xe0dacd, { roughness: 0.52, metalness: 0.05, floodK: 0.75 });
  const copperGoldDome = solidMat(0xc7923a, { roughness: 0.28, metalness: 0.76, floodK: 1.35 });
  const copperRib = solidMat(0x8e6224, { roughness: 0.34, metalness: 0.72, floodK: 1.15 });
  const emeraldTrim = solidMat(0x1f6b4b, { roughness: 0.44, metalness: 0.26, floodK: 1.05 });
  const kerawangBronze = solidMat(0x7c5a2c, { roughness: 0.38, metalness: 0.65, floodK: 1.0 });
  const mosqueGlass = glassMat(0x1b3438, { flH: 4.2, bayW: 2.6, envB: 1.4, nLit: 1.05, warm: true });
  const emeraldNightLed = nightGlowMat(0x3be095, 1.65, 0.03);
  const goldNightLed = nightGlowMat(0xffcf6e, 1.85, 0.05);

  const V2 = (a, b) => new THREE.Vector2(a, b);

  /* 1. Grounded Grand Courtyard Podium (104 m x 92 m) + Flanking Reflecting Pools */
  LMK.put(graniteBase, box(fr, 0, 0, plinthY, 104, 1.05, 92), fid, { keepMacro: true });
  LMK.put(plazaMarble, box(fr, 0, 0, 0.60, 98, 0.95, 86), fid, { keepMacro: true });
  const podTop = 1.55;

  // Ceremonial East Approach Steps (facing Jl. Jenderal Sudirman & Sungai Martapura)
  for (let s = 0; s < 5; s++) {
    LMK.put(plazaMarble, box(fr, 49.5 + s * 0.7, 0, 0.2 + (4 - s) * 0.26, 0.85, 0.34, 24.0 + s * 1.0), fid);
  }
  // Twin Reflecting Pools flanking the eastern courtyard plaza
  for (const sd of [-1, 1]) {
    LMK.put(marble, box(fr, 34.5, sd * 24.0, podTop, 18.0, 0.52, 12.0), fid);
    LMK.put(waterMat || emeraldTrim, box(fr, 34.5, sd * 24.0, podTop + 0.14, 16.6, 0.34, 10.6), fid);
  }

  /* 2. Monumental Two-Tier Main Prayer Hall (54 m x 54 m) with Deep Recessed Colonnade */
  const hallW = 54.0, hallH1 = 7.4, hallH2 = 6.2;
  // Ground gallery stepped podium
  LMK.put(marble, box(fr, -4, 0, podTop, hallW + 6.0, 0.75, hallW + 6.0), fid, { keepMacro: true });
  const hallY0 = podTop + 0.75;

  // Recessed glazed prayer hall inner core (recessed 3.2m behind perimeter colonnade -> bold depth & shadow!)
  LMK.put(mosqueGlass, box(fr, -4, 0, hallY0, hallW - 6.4, hallH1 + hallH2 - 0.6, hallW - 6.4), fid, { keepMacro: true });
  // Lower solid cornice plinth & intermediate mezzanine slab
  LMK.put(creamWall, box(fr, -4, 0, hallY0, hallW - 5.2, 1.35, hallW - 5.2), fid);
  LMK.put(creamWall, box(fr, -4, 0, hallY0 + hallH1, hallW + 1.8, 0.92, hallW + 1.8), fid, { keepMacro: true });
  LMK.put(emeraldTrim, box(fr, -4, 0, hallY0 + hallH1 + 0.82, hallW + 2.2, 0.26, hallW + 2.2), fid);

  // Upper cantilevered roof deck + iconic wide shading eaves
  const roofY = hallY0 + hallH1 + hallH2;
  LMK.put(creamWall, box(fr, -4, 0, roofY, hallW + 4.4, 1.25, hallW + 4.4), fid, { keepMacro: true });
  LMK.put(emeraldTrim, box(fr, -4, 0, roofY + 1.18, hallW + 4.8, 0.34, hallW + 4.8), fid);
  LMK.put(goldNightLed, box(fr, -4, 0, roofY - 0.10, hallW + 3.0, 0.14, hallW + 3.0), fid);

  // Perimeter Structural Colonnade Piers + Bronze Kerawang Screens (all 4 facades)
  const nBays = 8;
  const colSpan = hallW * 0.48;
  for (let i = 0; i <= nBays; i++) {
    const t = (i / nBays - 0.5) * (colSpan * 2);
    for (const sd of [-1, 1]) {
      // North/South colonnade columns
      LMK.put(creamWall, box(fr, -4 + t, sd * colSpan, hallY0, 0.92, hallH1 + hallH2, 0.92), fid);
      // East/West colonnade columns
      if (i > 0 && i < nBays) {
        LMK.put(creamWall, box(fr, -4 + sd * colSpan, t, hallY0, 0.92, hallH1 + hallH2, 0.92), fid);
      }
      // Bronze geometric arch screen transoms between columns
      if (i < nBays) {
        const tm = ((i + 0.5) / nBays - 0.5) * (colSpan * 2);
        const bayL = (colSpan * 2) / nBays - 0.95;
        LMK.put(kerawangBronze, box(fr, -4 + tm, sd * (colSpan - 0.45), hallY0 + hallH1 - 1.35, bayL, 1.15, 0.24), fid);
        LMK.put(kerawangBronze, box(fr, -4 + tm, sd * (colSpan - 0.45), roofY - 1.35, bayL, 1.15, 0.24), fid);
        LMK.put(kerawangBronze, box(fr, -4 + sd * (colSpan - 0.45), tm, hallY0 + hallH1 - 1.35, 0.24, 1.15, bayL), fid);
        LMK.put(kerawangBronze, box(fr, -4 + sd * (colSpan - 0.45), tm, roofY - 1.35, 0.24, 1.15, bayL), fid);
      }
    }
  }

  /* 3. Sculpted Copper-Gold Ribbed Onion Dome + 24-Arch Clerestory Drum + Bulan-Bintang Mastaka */
  const buildDome = (dx, dz, yBase, R, isMain) => {
    const drumH = isMain ? 5.2 : 2.1;
    const domeH = isMain ? R * 0.96 : R * 0.92;
    // Octagonal transition plinth under drum
    LMK.put(creamWall, cyl(dx, dz, yBase, isMain ? 1.8 : 0.7, R * 1.18, R * 1.12, 8), fid, { keepMacro: isMain });
    const dY = yBase + (isMain ? 1.8 : 0.7);
    // Clerestory drum with dark glazed window ring & rhythmic pilasters
    LMK.put(mosqueGlass, cyl(dx, dz, dY, drumH - 0.5, R * 0.95, R * 0.95, isMain ? 28 : 16), fid);
    const nPil = isMain ? 24 : 12;
    for (let k = 0; k < nPil; k++) {
      const a = (k / nPil) * Math.PI * 2;
      const px = dx + Math.cos(a) * R * 0.99;
      const pz = dz + Math.sin(a) * R * 0.99;
      LMK.put(creamWall, new THREE.BoxGeometry(isMain ? 0.62 : 0.34, drumH, isMain ? 0.54 : 0.32).rotateY(-a).translate(px, dY + drumH * 0.5, pz), fid);
    }
    // Emerald & gold cornice ring at dome springline
    LMK.put(emeraldTrim, cyl(dx, dz, dY + drumH - 0.45, 0.62, R * 1.05, R * 1.06, isMain ? 32 : 16), fid);
    if (isMain) {
      LMK.put(emeraldNightLed, new THREE.TorusGeometry(R * 1.04, 0.14, 6, 36).rotateX(Math.PI / 2).translate(dx, dY + drumH + 0.18, dz), fid);
    }

    // Authentic Sabilal Muhtadin pointed-onion copper-gold dome profile via LatheGeometry
    const domeY0 = dY + drumH;
    const prof = [
      V2(R * 0.98, 0.0),
      V2(R * 1.04, domeH * 0.16),
      V2(R * 1.02, domeH * 0.34),
      V2(R * 0.91, domeH * 0.54),
      V2(R * 0.70, domeH * 0.74),
      V2(R * 0.40, domeH * 0.89),
      V2(R * 0.14, domeH * 0.97),
      V2(0.01, domeH * 1.04),
    ];
    LMK.put(copperGoldDome, new THREE.LatheGeometry(prof, isMain ? 32 : 18).translate(dx, domeY0, dz), fid, { keepMacro: true });

    // Meridian metallic ribs accentuating the dome silhouette
    const nRibs = isMain ? 16 : 8;
    for (let k = 0; k < nRibs; k++) {
      const a = (k / nRibs) * Math.PI * 2;
      const pts = prof.slice(0, 7).map(p => new THREE.Vector3(
        dx + Math.cos(a) * (p.x + (isMain ? 0.12 : 0.07)),
        domeY0 + p.y,
        dz + Math.sin(a) * (p.x + (isMain ? 0.12 : 0.07)),
      ));
      LMK.put(copperRib, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), isMain ? 10 : 6, isMain ? 0.18 : 0.09, 5), fid);
    }

    // Golden Mastaka Spire + Crescent & Star Finial
    const tipY = domeY0 + domeH * 1.02;
    const spireH = isMain ? 5.6 : 2.6;
    LMK.put(goldM, cyl(dx, dz, tipY, spireH, isMain ? 0.24 : 0.12, 0.05, 8), fid);
    LMK.put(goldM, new THREE.SphereGeometry(isMain ? 0.65 : 0.30, 10, 8).translate(dx, tipY + spireH * 0.45, dz), fid);
    if (isMain && ORN?.crescent && ORN?.star5) {
      LMK.put(goldM, ORN.crescent(1.15, 0.18).rotateY(qiblaAng).translate(dx, tipY + spireH + 0.95, dz), fid);
      LMK.put(goldM, ORN.star5(0.42, 0.18, 0.14).rotateY(qiblaAng).translate(dx, tipY + spireH + 1.15, dz), fid);
    }
  };

  // Main Grand Dome centered over prayer hall
  const [mainDX, mainDZ] = fr.P(-4, 0);
  buildDome(mainDX, mainDZ, roofY + 1.25, mainDomeR, true);

  // 4 Flanking Corner Pavilion Cupolas
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const [cdx, cdz] = fr.P(-4 + sx * 19.8, sz * 19.8);
      buildDome(cdx, cdz, roofY + 1.25, 5.2, false);
    }
  }

  /* 4. Five Signature Minarets: 4 Corner Minarets (21.8 m) + 1 Tall Central Minaret (45.5 m) */
  const buildMinaret = (mx, mz, totalH, baseR, isMain) => {
    const baseH = isMain ? 6.5 : 4.2;
    const shaftH = totalH - baseH - (isMain ? 10.5 : 6.2);
    // Grounded octagonal granite & marble pedestal
    LMK.put(graniteBase, cyl(mx, mz, plinthY, baseH - plinthY, baseR * 1.38, baseR * 1.22, 8), fid, { keepMacro: true });
    LMK.put(creamWall, cyl(mx, mz, baseH, shaftH, baseR, baseR * 0.78, isMain ? 12 : 8), fid, { keepMacro: true });

    // Vertical structural ribs along minaret shaft
    const nFlutes = isMain ? 8 : 4;
    for (let k = 0; k < nFlutes; k++) {
      const a = (k / nFlutes) * Math.PI * 2;
      const fx = mx + Math.cos(a) * baseR * 0.92;
      const fz = mz + Math.sin(a) * baseR * 0.92;
      LMK.put(emeraldTrim, new THREE.BoxGeometry(0.26, shaftH, 0.34).rotateY(-a).translate(fx, baseH + shaftH * 0.5, fz), fid);
    }

    // Cantilevered Muadzin Balconies (2 galleries on main 45m minaret, 1 on corner minarets)
    const galleries = isMain ? [baseH + shaftH * 0.68, baseH + shaftH] : [baseH + shaftH];
    for (const gy of galleries) {
      const gR = baseR * (isMain ? 1.36 : 1.32);
      LMK.put(creamWall, cyl(mx, mz, gy - 0.6, 0.75, baseR * 0.85, gR, 12), fid);
      LMK.put(marble, cyl(mx, mz, gy + 0.15, 0.95, gR, gR, 12), fid);
      LMK.put(goldNightLed, new THREE.TorusGeometry(gR + 0.04, 0.09, 6, 20).rotateX(Math.PI / 2).translate(mx, gy + 0.16, mz), fid);
    }

    // Open Lantern Pavilion + Copper-Gold Minaret Cupola + Golden Finial
    const lanY = baseH + shaftH + 1.1;
    const lanH = isMain ? 4.4 : 2.6;
    const lanR = baseR * 0.78;
    LMK.put(mosqueGlass, cyl(mx, mz, lanY, lanH, lanR * 0.78, lanR * 0.78, 10), fid);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      LMK.put(creamWall, cyl(mx + Math.cos(a) * lanR * 0.95, mz + Math.sin(a) * lanR * 0.95, lanY, lanH, 0.16, 0.14, 6), fid);
    }
    const capY = lanY + lanH;
    const capH = isMain ? 4.2 : 2.5;
    const capProf = [
      V2(lanR * 1.1, 0), V2(lanR * 1.15, capH * 0.25), V2(lanR * 0.82, capH * 0.62), V2(0.02, capH),
    ];
    LMK.put(copperGoldDome, new THREE.LatheGeometry(capProf, 14).translate(mx, capY, mz), fid, { keepMacro: true });
    LMK.put(goldM, cyl(mx, mz, capY + capH, isMain ? 2.6 : 1.4, 0.12, 0.04, 6), fid);
    if (isMain) {
      LMK.put(lampLM, new THREE.SphereGeometry(0.32, 8, 6).translate(mx, capY + capH + 2.65, mz), fid);
    }
  };

  // Central Tall Front Minaret (45.5 m) greeting Jl. Jenderal Sudirman
  const [mMainX, mMainZ] = fr.P(37.0, 0);
  buildMinaret(mMainX, mMainZ, mainMinaretH, 2.45, true);

  // 4 Flanking Corner Minarets (21.8 m each)
  for (const sx of [-35.5, 29.0]) {
    for (const sz of [-33.0, 33.0]) {
      const [cmx, cmz] = fr.P(sx, sz);
      buildMinaret(cmx, cmz, cornerMinaretH, 1.55, false);
    }
  }
}
