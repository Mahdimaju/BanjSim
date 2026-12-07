import * as THREE from 'three';
import { BANJSIM_ANCHORS, toXZ } from '../../../core/banjsim-datum.js';
import { registerParcelExclusion } from '../../arch/parcel-ledger.js';

export function getPasarTerapungSpecs() {
  const [kx, kz] = toXZ(...BANJSIM_ANCHORS.pasarTerapungKuin);
  const [sx, sz] = toXZ(...BANJSIM_ANCHORS.pasarTerapungSiring);
  return {
    muaraKuin: {
      name: 'Pasar Terapung Muara Kuin',
      cx: kx,
      cz: kz,
      plinthY: -1.85,
      heightM: 7.4,
      jukungCount: 24,
    },
    siring: {
      name: 'Pasar Terapung Siring Pierre Tendean',
      cx: sx,
      cz: sz,
      plinthY: -1.85,
      heightM: 5.2,
      jukungCount: 16,
    },
  };
}

export async function initPasarTerapung(ctx) {
  const {
    LK, LMK, addFeat, lampLM, solidMat, tileM, woodLM,
  } = ctx;
  const { frame, box, cyl, hip } = LK;
  const specs = getPasarTerapungSpecs();

  const ulinDark = solidMat(0x4b311e, { roughness: 0.78, metalness: 0.04, floodK: 0.5 });
  const timberLight = solidMat(0x8e6742, { roughness: 0.74, metalness: 0.04, floodK: 0.6 });
  const tangguiStraw = solidMat(0xd9b86c, { roughness: 0.78, metalness: 0.02, floodK: 0.8 });
  const lantingRoof = solidMat(0x7c4832, { roughness: 0.72, metalness: 0.08, floodK: 0.65 });
  const hullColors = [
    solidMat(0x1f77a8, { roughness: 0.56, metalness: 0.08, floodK: 0.75 }), // Banjar river blue
    solidMat(0x288552, { roughness: 0.58, metalness: 0.08, floodK: 0.75 }), // Emerald green
    solidMat(0xc4412c, { roughness: 0.58, metalness: 0.08, floodK: 0.75 }), // Crimson red
    solidMat(0xd69a28, { roughness: 0.56, metalness: 0.08, floodK: 0.80 }), // Golden yellow
    solidMat(0x734a2d, { roughness: 0.72, metalness: 0.04, floodK: 0.60 }), // Natural ulin
  ];
  const produceColors = [
    solidMat(0xe89020, { roughness: 0.65, metalness: 0.02, floodK: 0.8 }), // Jeruk Banjar
    solidMat(0x489a34, { roughness: 0.68, metalness: 0.02, floodK: 0.75 }), // Pisang / sayuran
    solidMat(0xd43844, { roughness: 0.62, metalness: 0.02, floodK: 0.8 }), // Semangka / rambutan
    solidMat(0xe6c838, { roughness: 0.64, metalness: 0.02, floodK: 0.8 }), // Kue wadai / nanas
  ];
  const umbrellaColors = [
    solidMat(0xd83232, { roughness: 0.62, metalness: 0.04, floodK: 0.85 }),
    solidMat(0x246ec4, { roughness: 0.62, metalness: 0.04, floodK: 0.85 }),
    solidMat(0xe4a822, { roughness: 0.62, metalness: 0.04, floodK: 0.85 }),
    solidMat(0x269258, { roughness: 0.62, metalness: 0.04, floodK: 0.85 }),
  ];

  // Waterline in BanjSim diorama datum is y = -1.07 m
  const WATER_Y = -1.07;

  // Sculpted Traditional Banjar Jukung Boat (tapered wooden hull + produce baskets + vendor tanggui hat + optional umbrella)
  const addJukung = (jx, jz, heading, idx, fid) => {
    const jfr = frame(jx, jz, heading);
    const hullMat = hullColors[idx % hullColors.length];
    const prodMat = produceColors[(idx * 3 + 1) % produceColors.length];
    const len = 5.4 + (idx % 3) * 0.55;
    const wid = 1.25 + (idx % 2) * 0.16;

    // Tapered wooden hull (center midbody + upturned bow & stern prows)
    LMK.put(hullMat, box(jfr, 0, 0, WATER_Y - 0.18, len * 0.64, 0.54, wid), fid);
    LMK.put(hullMat, box(jfr, len * 0.40, 0, WATER_Y - 0.08, len * 0.24, 0.58, wid * 0.62), fid);
    LMK.put(hullMat, box(jfr, -len * 0.40, 0, WATER_Y - 0.08, len * 0.24, 0.58, wid * 0.62), fid);
    // Natural timber bench planks inside boat
    LMK.put(timberLight, box(jfr, 0, 0, WATER_Y + 0.34, len * 0.56, 0.08, wid * 0.82), fid);
    // Colorful heaped produce baskets (jeruk, pisang, kue tradisional Banjar)
    LMK.put(prodMat, box(jfr, 0.85, 0, WATER_Y + 0.42, 1.45, 0.42, wid * 0.72), fid);
    LMK.put(produceColors[(idx + 2) % produceColors.length], box(jfr, -0.55, 0, WATER_Y + 0.42, 1.15, 0.36, wid * 0.68), fid);

    // Vendor silhouette wearing iconic wide conical Banjar Tanggui bamboo sun hat!
    const [vx, vz] = jfr.P(-1.35, 0);
    LMK.put(hullColors[(idx + 2) % hullColors.length], cyl(vx, vz, WATER_Y + 0.42, 0.72, 0.24, 0.19, 7), fid);
    LMK.put(tangguiStraw, new THREE.ConeGeometry(0.54, 0.30, 10).translate(vx, WATER_Y + 1.34, vz), fid);

    // Colorful market shade umbrella on every second jukung
    if (idx % 2 === 0) {
      const [ux, uz] = jfr.P(0.15, 0);
      LMK.put(ulinDark, cyl(ux, uz, WATER_Y + 0.42, 1.75, 0.04, 0.035, 5), fid);
      LMK.put(umbrellaColors[idx % umbrellaColors.length], new THREE.ConeGeometry(1.18, 0.42, 8).translate(ux, WATER_Y + 2.22, uz), fid);
    }
  };

  // Traditional Floating Rumah Lanting (bamboo raft + wooden cabin + pitched roof moored on riverbank)
  const addRumahLanting = (lx, lz, ang, fid) => {
    const lfr = frame(lx, lz, ang);
    // Buoyant bamboo/log raft platform on water surface
    LMK.put(ulinDark, box(lfr, 0, 0, WATER_Y - 0.18, 10.6, 0.42, 6.8), fid, { keepMacro: true });
    LMK.put(timberLight, box(lfr, 0, 0, WATER_Y + 0.24, 8.6, 2.75, 5.2), fid, { keepMacro: true });
    LMK.put(lantingRoof, hip(lfr, -5.2, 5.2, -3.4, 3.4, WATER_Y + 2.95, WATER_Y + 4.95), fid, { keepMacro: true });
    // Mooring stakes driven deep into riverbed
    for (const sx of [-5.1, 5.1]) {
      const [px, pz] = lfr.P(sx, -3.2);
      LMK.put(ulinDark, cyl(px, pz, -2.3, 3.8, 0.15, 0.13, 6), fid);
    }
  };

  /* =========================================================================
     1. PASAR TERAPUNG MUARA KUIN (HISTORIC BARITO-KUIN CONFLUENCE MARKET)
     ========================================================================= */
  {
    const { cx, cz, jukungCount } = specs.muaraKuin;
    const fid = addFeat('landmark', {
      n: 'Pasar Terapung Muara Kuin',
      cat: 'Warisan Budaya Sungai',
      desc: 'Pasar terapung legendaris di muara Sungai Kuin & Sungai Barito sejak abad ke-16',
    }, [cx, cz], 7.8);
    registerParcelExclusion(ctx, cx, cz, 46, 36, 0, 'pasar_terapung_kuin');

    // Deterministic organic crescent cluster of 24 colorful jukung trading on Muara Kuin
    for (let i = 0; i < jukungCount; i++) {
      const ring = Math.floor(i / 8);
      const slot = i % 8;
      const a = (slot / 8) * Math.PI * 2 + ring * 0.45 + (i % 3) * 0.12;
      const rad = 7.5 + ring * 8.2 + (i % 2) * 2.4;
      const jx = cx + Math.cos(a) * rad * 1.35;
      const jz = cz + Math.sin(a) * rad * 0.88;
      const heading = a + Math.PI * 0.5 + ((i * 7) % 5 - 2) * 0.22;
      addJukung(jx, jz, heading, i, fid);
    }

    // 3 Traditional Floating Rumah Lanting & Kayu Ulin Jetty framing the Muara Kuin waterfront
    addRumahLanting(cx + 24, cz - 14, 0.22, fid);
    addRumahLanting(cx + 35, cz - 9, 0.18, fid);
    addRumahLanting(cx - 26, cz - 12, -0.25, fid);

    // Kayu ulin wooden riverside dock & warm night lanterns
    const dockFr = frame(cx + 6, cz - 20, 0.15);
    LMK.put(ulinDark, box(dockFr, 0, 0, WATER_Y + 0.55, 36, 0.26, 4.2), fid, { keepMacro: true });
    for (let k = -4; k <= 4; k++) {
      const [px, pz] = dockFr.P(k * 4.0, 0);
      LMK.put(ulinDark, cyl(px, pz, -2.2, 3.0, 0.18, 0.16, 6), fid);
      if (k % 2 === 0) {
        LMK.put(ulinDark, cyl(px, pz, WATER_Y + 0.8, 3.1, 0.08, 0.06, 6), fid);
        LMK.put(lampLM, new THREE.SphereGeometry(0.22, 7, 6).translate(px, WATER_Y + 4.0, pz), fid);
      }
    }
    // Traditional stilted Rumah Banjar riverbank pavilion behind jetty
    const [rx, rz] = dockFr.P(0, -8.5);
    const rbFr = frame(rx, rz, 0.15);
    LMK.put(ulinDark, box(rbFr, 0, 0, -1.85, 16.5, 2.7, 9.5), fid);
    LMK.put(woodLM, box(rbFr, 0, 0, 0.85, 15.2, 3.6, 8.2), fid, { keepMacro: true });
    LMK.put(tileM, hip(rbFr, -8.6, 8.6, -5.2, 5.2, 4.4, 7.6), fid, { keepMacro: true });
  }

  /* =========================================================================
     2. PASAR TERAPUNG SIRING PIERRE TENDEAN (WEEKEND TOURIST FLOATING MARKET)
     ========================================================================= */
  {
    const { cx, cz, jukungCount } = specs.siring;
    const fid = addFeat('landmark', {
      n: 'Pasar Terapung Siring Martapura',
      cat: 'Wisata Sungai',
      desc: 'Gugusan jukung pedagang pasar terapung wisata di tepian Siring Sungai Martapura',
    }, [cx, cz], 4.8);

    // Two gentle rows of 16 colorful jukung moored right off the Siring embankment in Sungai Martapura
    for (let i = 0; i < jukungCount; i++) {
      const row = i % 2;
      const idx = Math.floor(i / 2);
      const jx = cx - 14 - row * 6.8 + (idx % 2) * 1.4;
      const jz = cz - 36 + idx * 9.8;
      const heading = Math.PI * 0.5 + (row === 0 ? 0.25 : -0.20) + ((i * 5) % 3 - 1) * 0.18;
      addJukung(jx, jz, heading, i + 4, fid);
    }
  }
}
