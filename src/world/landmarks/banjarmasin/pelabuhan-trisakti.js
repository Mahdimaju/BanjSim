import * as THREE from 'three';
import { BANJSIM_ANCHORS, toXZ } from '../../../core/banjsim-datum.js';
import { registerParcelExclusion } from '../../arch/parcel-ledger.js';
import { tubeBetween } from '../../arch/tectonic-kernel.js';

export function getTrisaktiSpec() {
  const [cx, cz] = toXZ(...BANJSIM_ANCHORS.pelabuhanTrisakti);
  return {
    name: 'Pelabuhan Trisakti Banjarmasin',
    cx,
    cz,
    plinthY: -2.6,
    heightM: 39.5,
    quayLenM: 320,
    craneCount: 4,
  };
}

export async function initPelabuhanTrisakti(ctx) {
  const {
    LK, LMK, addFeat, lampLM, solidMat, glassMat, nightGlowMat, spireM,
  } = ctx;
  const { frame, box, cyl } = LK;
  const spec = getTrisaktiSpec();
  const { cx, cz, plinthY, quayLenM, craneCount } = spec;

  // Pelabuhan Trisakti runs along the eastern bank of Sungai Barito (~NNE-SSW angle ~ -1.35 rad)
  const quayAng = -1.35;
  const fr = frame(cx, cz, quayAng);
  const fid = addFeat('landmark', {
    n: 'Pelabuhan Trisakti Banjarmasin',
    cat: 'Pelabuhan Kontainer & Penumpang',
    desc: 'Terminal Petikemas Banjarmasin (TPKB) & Pelabuhan Penumpang Pelindo di tepi Sungai Barito',
  }, [cx, cz], 41.0);
  registerParcelExclusion(ctx, cx, cz, 170, 68, quayAng, 'pelabuhan_trisakti');

  const quayConcrete = solidMat(0x8e9296, { roughness: 0.80, metalness: 0.06, floodK: 0.45 });
  const apronConcrete = solidMat(0xa5a9ad, { roughness: 0.78, metalness: 0.05, floodK: 0.45 });
  const craneRed = solidMat(0xc42e28, { roughness: 0.42, metalness: 0.44, floodK: 1.05 });
  const craneWhite = solidMat(0xeef0f2, { roughness: 0.46, metalness: 0.25, floodK: 1.0 });
  const craneBlue = solidMat(0x1f5f9e, { roughness: 0.42, metalness: 0.45, floodK: 1.0 });
  const hullDark = solidMat(0x28323e, { roughness: 0.56, metalness: 0.35, floodK: 0.5 });
  const hullRust = solidMat(0x8c3426, { roughness: 0.64, metalness: 0.22, floodK: 0.5 });
  const warehouseWall = solidMat(0xd5dce0, { roughness: 0.58, metalness: 0.14, floodK: 0.7 });
  const warehouseRoof = solidMat(0x416888, { roughness: 0.52, metalness: 0.32, floodK: 0.65 });
  const termGlass = glassMat(0x1e3846, { flH: 3.6, bayW: 2.4, envB: 1.4, nLit: 0.95, warm: true });
  const redBeacon = nightGlowMat(0xff3838, 2.2, 0.25);
  const floodAmber = nightGlowMat(0xffd27a, 1.8, 0.05);

  const containerPalette = [
    solidMat(0x1b6ea8, { roughness: 0.54, metalness: 0.28, floodK: 0.65 }), // Meratus / Maersk blue
    solidMat(0xc93b2b, { roughness: 0.56, metalness: 0.26, floodK: 0.65 }), // Rust red
    solidMat(0xd97a1e, { roughness: 0.54, metalness: 0.26, floodK: 0.65 }), // Tanto orange
    solidMat(0x277d4a, { roughness: 0.54, metalness: 0.26, floodK: 0.65 }), // SPIL / Evergreen green
    solidMat(0xe4e8ec, { roughness: 0.50, metalness: 0.18, floodK: 0.70 }), // White reefer
    solidMat(0x3a4d66, { roughness: 0.58, metalness: 0.28, floodK: 0.60 }), // Navy cargo
  ];

  /* 1. Grounded Reinforced Concrete Wharf Deck & Container Yard Apron (+v = East/land, -v = West/Barito River) */
  LMK.put(quayConcrete, box(fr, 0, -4, plinthY, quayLenM, 3.35, 36.0), fid, { keepMacro: true });
  LMK.put(apronConcrete, box(fr, 0, 38, -0.45, quayLenM + 20, 1.10, 62.0), fid, { keepMacro: true });
  // Wharf pilings extending into Barito river bed under outer quay edge
  for (let i = -10; i <= 10; i++) {
    const [px, pz] = fr.P(i * 15, -21.2);
    LMK.put(quayConcrete, cyl(px, pz, plinthY, 3.1, 0.55, 0.55, 8), fid);
  }

  /* 2. Four Sculpted Ship-to-Shore (STS) Container Gantry Cranes (Height 38.5 m, Boom over Sungai Barito) */
  for (let c = 0; c < craneCount; c++) {
    const cu = -114 + c * 76;
    const cMat = c % 2 === 0 ? craneRed : craneBlue;
    const legU = 7.4, legV0 = -17.5, legV1 = -3.5; // Portal straddling quay rails
    const deckY = 0.75, portalY = 23.5, apexY = 38.5;

    // 4 Bogie trucks & sloped main portal legs
    for (const su of [-1, 1]) {
      LMK.put(craneWhite, box(fr, cu + su * legU, legV0, deckY, 1.8, 1.4, 3.6), fid);
      LMK.put(craneWhite, box(fr, cu + su * legU, legV1, deckY, 1.8, 1.4, 3.6), fid);
      // Lower portal frames rising to boom hinge level
      LMK.put(cMat, tubeBetween(fr.P3(cu + su * legU, legV0, deckY + 1.2), fr.P3(cu + su * legU * 0.76, legV0 + 1.4, portalY), 0.62, 7), fid, { keepMacro: true });
      LMK.put(cMat, tubeBetween(fr.P3(cu + su * legU, legV1, deckY + 1.2), fr.P3(cu + su * legU * 0.76, legV1 - 1.4, portalY), 0.62, 7), fid, { keepMacro: true });
      // Upper A-frame apex rising to 38.5 m
      LMK.put(craneWhite, tubeBetween(fr.P3(cu + su * legU * 0.76, legV0 + 1.4, portalY), fr.P3(cu + su * 2.4, -10.5, apexY), 0.52, 7), fid, { keepMacro: true });
      LMK.put(craneWhite, tubeBetween(fr.P3(cu + su * legU * 0.76, legV1 - 1.4, portalY), fr.P3(cu + su * 2.4, -10.5, apexY), 0.52, 7), fid, { keepMacro: true });
      // Horizontal sill & portal tie beams
      LMK.put(cMat, tubeBetween(fr.P3(cu + su * legU, legV0, deckY + 7.2), fr.P3(cu + su * legU, legV1, deckY + 7.2), 0.45, 6), fid);
      LMK.put(cMat, tubeBetween(fr.P3(cu + su * legU * 0.76, legV0 + 1.4, portalY), fr.P3(cu + su * legU * 0.76, legV1 - 1.4, portalY), 0.54, 6), fid);
    }
    // Cross-ties between North & South crane frames
    LMK.put(cMat, tubeBetween(fr.P3(cu - legU * 0.76, legV0 + 1.4, portalY), fr.P3(cu + legU * 0.76, legV0 + 1.4, portalY), 0.52, 6), fid);
    LMK.put(cMat, tubeBetween(fr.P3(cu - legU * 0.76, legV1 - 1.4, portalY), fr.P3(cu + legU * 0.76, legV1 - 1.4, portalY), 0.52, 6), fid);
    LMK.put(craneWhite, tubeBetween(fr.P3(cu - 2.4, -10.5, apexY), fr.P3(cu + 2.4, -10.5, apexY), 0.48, 6), fid);

    // Long cantilevered steel boom reaching 34 m over Sungai Barito (-v) + 16 m backreach (+v)
    const boomFrontV = -49.5, boomBackV = 12.0;
    LMK.put(cMat, box(fr, cu, (boomFrontV + boomBackV) * 0.5, portalY + 0.2, 3.2, 1.55, boomBackV - boomFrontV), fid, { keepMacro: true });
    // Machinery house cabin on boom
    LMK.put(craneWhite, box(fr, cu, -6.5, portalY + 1.75, 5.4, 3.8, 10.5), fid);
    // Suspension forestays & backstays from apex to boom tip/backreach
    for (const su of [-1.4, 1.4]) {
      LMK.put(spireM, tubeBetween(fr.P3(cu + su, -10.5, apexY), fr.P3(cu + su, boomFrontV + 3.0, portalY + 1.4), 0.14, 5), fid);
      LMK.put(spireM, tubeBetween(fr.P3(cu + su, -10.5, apexY), fr.P3(cu + su, -33.5, portalY + 1.4), 0.14, 5), fid);
      LMK.put(spireM, tubeBetween(fr.P3(cu + su, -10.5, apexY), fr.P3(cu + su, boomBackV - 1.5, portalY + 1.4), 0.14, 5), fid);
    }
    // Red aviation obstruction beacons on crane apex + warm boom floodlight
    const [bx, bz] = fr.P(cu, -10.5);
    LMK.put(redBeacon, new THREE.SphereGeometry(0.42, 8, 6).translate(bx, apexY + 0.9, bz), fid);
    LMK.put(floodAmber, box(fr, cu, -26.0, portalY - 0.15, 2.6, 0.24, 1.2), fid);
  }

  /* 3. Colorful Deterministic Container Yard Stacks (TEU/FEU Blocks) */
  for (let row = 0; row < 4; row++) {
    const rv = 15 + row * 12.2;
    for (let col = 0; col < 15; col++) {
      const cu = -126 + col * 14.5;
      // Leave clean truck haulage aisle in the middle
      if (col === 7) continue;
      const hash = ((row * 31 + col * 17 + 7) % 13);
      const stackH = 1 + (hash % 4); // 1..4 containers high
      for (let h = 0; h < stackH; h++) {
        const matC = containerPalette[(row * 5 + col * 3 + h * 7) % containerPalette.length];
        LMK.put(matC, box(fr, cu, rv, 0.65 + h * 2.62, 12.2, 2.58, 2.48), fid);
        LMK.put(containerPalette[(row * 7 + col * 2 + h * 5 + 1) % containerPalette.length], box(fr, cu, rv + 2.72, 0.65 + h * 2.62, 12.2, 2.58, 2.48), fid);
      }
    }
  }

  /* 4. Pelindo Passenger Terminal & Transit Warehouses on South-East Apron */
  LMK.put(warehouseWall, box(fr, 118, 42, 0.65, 62, 10.2, 28), fid, { keepMacro: true });
  LMK.put(warehouseRoof, box(fr, 118, 42, 10.85, 64.5, 1.4, 30.2), fid, { keepMacro: true });
  LMK.put(termGlass, box(fr, 118, 27.9, 2.2, 46, 6.2, 0.6), fid);
  LMK.put(warehouseWall, box(fr, -122, 54, 0.65, 56, 9.2, 22), fid, { keepMacro: true });
  LMK.put(warehouseRoof, box(fr, -122, 54, 9.85, 58, 1.2, 24), fid);

  /* 5. Two Moored Container Ships alongside Sungai Barito Quay (-v = river side) */
  for (let s = 0; s < 2; s++) {
    const su = s === 0 ? -74 : 78;
    const sv = -34.5;
    const shipL = 112, shipW = 19.5;
    // Steel vessel hull + red waterline + white stern bridge superstructure
    LMK.put(hullRust, box(fr, su, sv, -1.55, shipL, 2.2, shipW), fid, { keepMacro: true });
    LMK.put(hullDark, box(fr, su, sv, 0.65, shipL + 4, 4.6, shipW + 0.4), fid, { keepMacro: true });
    // Tapered bow prow
    LMK.put(hullDark, box(fr, su + shipL * 0.5 + 4.5, sv, 0.65, 9.5, 4.6, shipW * 0.56), fid);
    // Multi-deck white stern bridge tower + funnel + mast
    LMK.put(craneWhite, box(fr, su - shipL * 0.38, sv, 5.25, 16.5, 12.8, shipW - 1.6), fid, { keepMacro: true });
    LMK.put(termGlass, box(fr, su - shipL * 0.30, sv, 15.2, 2.2, 2.2, shipW - 0.8), fid);
    LMK.put(craneRed, box(fr, su - shipL * 0.43, sv, 18.0, 4.6, 4.8, 3.6), fid);
    const [mx, mz] = fr.P(su - shipL * 0.34, sv);
    LMK.put(spireM, cyl(mx, mz, 18.0, 7.2, 0.22, 0.08, 6), fid);
    LMK.put(lampLM, new THREE.SphereGeometry(0.32, 6, 6).translate(mx, 25.3, mz), fid);
    // Deck container stacks aboard vessel
    for (let b = 0; b < 5; b++) {
      const bu = su - 18 + b * 13.5;
      const bh = 2 + ((s + b) % 3);
      for (let k = 0; k < bh; k++) {
        LMK.put(containerPalette[(b * 3 + k + s * 2) % containerPalette.length], box(fr, bu, sv, 5.25 + k * 2.6, 12.2, 2.55, 14.2), fid);
      }
    }
  }
}
