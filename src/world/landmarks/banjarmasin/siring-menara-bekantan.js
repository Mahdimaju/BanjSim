import * as THREE from 'three';
import { BANJSIM_ANCHORS, toXZ } from '../../../core/banjsim-datum.js';
import { registerParcelExclusion } from '../../arch/parcel-ledger.js';
import { tubeBetween } from '../../arch/tectonic-kernel.js';

export function getWave1LandmarkSpecs() {
  const [mx, mz] = toXZ(...BANJSIM_ANCHORS.menaraPandang);
  const [bx, bz] = toXZ(...BANJSIM_ANCHORS.patungBekantan);
  const [ax, az] = toXZ(114.59315, -3.31565);
  return {
    menaraPandang: {
      name: 'Menara Pandang Banjarmasin',
      cx: mx,
      cz: mz,
      plinthY: -0.45,
      heightM: 22.0,
      tiers: 4,
    },
    patungBekantan: {
      name: 'Patung Maskot Bekantan Siring',
      cx: bx,
      cz: bz,
      plinthY: -0.45,
      heightM: 8.6,
    },
    rumahAnno: {
      name: 'Rumah Anno 1925 Siring',
      cx: ax,
      cz: az,
      plinthY: -0.45,
      heightM: 9.8,
    },
  };
}

export async function initSiringMenaraBekantan(ctx) {
  const {
    LK, LMK, addFeat, goldM, lampLM, marble, solidMat, glassMat, nightGlowMat,
    spireM, stoneLM, tileM, woodLM, waterMat,
  } = ctx;
  const { frame, box, cyl, tris, quad, gable } = LK;
  const specs = getWave1LandmarkSpecs();

  const concreteCream = solidMat(0xe7e1d4, { roughness: 0.64, metalness: 0.04, floodK: 1.1 });
  const graniteDark = solidMat(0x52575d, { roughness: 0.72, metalness: 0.06, floodK: 0.6 });
  const terracottaBanjar = solidMat(0x9b3e2b, { roughness: 0.68, metalness: 0.08, floodK: 0.8 });
  const ulinTimber = solidMat(0x5a3a22, { roughness: 0.76, metalness: 0.04, floodK: 0.55 });
  const steelWhite = solidMat(0xeef1f4, { roughness: 0.36, metalness: 0.55, floodK: 0.9 });
  const bronzePatina = solidMat(0x8c6339, { roughness: 0.34, metalness: 0.78, floodK: 1.25 });
  const bronzeHighlight = solidMat(0xb6864c, { roughness: 0.30, metalness: 0.82, floodK: 1.3 });
  const greenKasturi = solidMat(0x4c8a38, { roughness: 0.45, metalness: 0.12, floodK: 0.8 });
  const aquaPool = solidMat(0x288ca0, { roughness: 0.14, metalness: 0.12, floodK: 0.5 });
  const obsGlass = glassMat(0x203542, { flH: 3.4, bayW: 2.2, envB: 1.45, nLit: 1.0, warm: true });
  const warmLed = nightGlowMat(0xffc970, 1.8, 0.06);
  const cyanWaterLed = nightGlowMat(0x4de2ff, 1.65, 0.04);

  /* =========================================================================
     1. MENARA PANDANG BANJARMASIN & SIRING PIERRE TENDEAN AMPHITHEATER
     ========================================================================= */
  {
    const { cx, cz, plinthY } = specs.menaraPandang;
    // Siring riverbank runs nearly N-S (slight NNW slant); face West toward Sungai Martapura
    const riverAngle = Math.atan2(specs.patungBekantan.cz - cz, specs.patungBekantan.cx - cx);
    const fr = frame(cx, cz, riverAngle);
    const fid = addFeat('landmark', {
      n: 'Menara Pandang Banjarmasin',
      cat: 'Wisata Siring',
      desc: 'Menara pandang 4 lantai tepi Sungai Martapura, Jl. Kapten Pierre Tendean',
    }, [cx, cz], 22.8);
    registerParcelExclusion(ctx, cx, cz, 24, 18, riverAngle, 'menara_pandang');

    // Grounded riverside plaza plinth + stepped amphitheater toward Martapura River (-v side is West/river)
    LMK.put(graniteDark, box(fr, 0, 0, plinthY, 34.0, 0.85, 22.0), fid, { keepMacro: true });
    LMK.put(stoneLM, box(fr, 0, 0.6, 0.40, 32.0, 0.36, 19.6), fid, { keepMacro: true });
    // Stepped riverside Siring bleachers descending to river promenade
    for (let s = 0; s < 4; s++) {
      LMK.put(stoneLM, box(fr, 0, -9.8 - s * 1.15, -0.35 - s * 0.24, 30.0 - s * 1.2, 0.45, 1.3), fid);
    }

    // Timber kayu ulin Klotok Boat Pier extending west into Sungai Martapura
    const pierV0 = -14.2, pierLen = 14.5;
    LMK.put(ulinTimber, box(fr, 0, pierV0 - pierLen * 0.5, -0.78, 5.4, 0.26, pierLen), fid);
    LMK.put(ulinTimber, box(fr, 0, pierV0 - pierLen - 2.2, -0.82, 16.0, 0.28, 4.6), fid);
    for (let i = -2; i <= 2; i++) {
      const [px, pz] = fr.P(i * 3.4, pierV0 - pierLen - 4.0);
      LMK.put(ulinTimber, cyl(px, pz, -2.1, 2.35, 0.22, 0.20, 8), fid);
      if (i === -2 || i === 0 || i === 2) {
        LMK.put(lampLM, new THREE.SphereGeometry(0.20, 8, 6).translate(px, 0.48, pz), fid);
      }
    }
    for (let j = 0; j < 4; j++) {
      for (const sd of [-2.3, 2.3]) {
        const [px, pz] = fr.P(sd, pierV0 - 1.5 - j * 3.6);
        LMK.put(ulinTimber, cyl(px, pz, -2.1, 1.95, 0.18, 0.17, 7), fid);
      }
    }

    // 4-Tier Menara Pandang Structural Tower Core & Cantilevered Viewing Decks
    const coreW = 10.6;
    // Recessed ground lobby podium
    LMK.put(concreteCream, box(fr, 0, 1.2, 0.72, coreW + 2.4, 3.8, coreW + 2.4), fid, { keepMacro: true });
    LMK.put(obsGlass, box(fr, 0, 1.2, 1.15, coreW + 1.5, 3.1, coreW + 1.5), fid);

    // 4 Structural corner super-columns rising full height (y = 0.72 -> 17.8 m)
    const colOff = coreW * 0.47;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        LMK.put(concreteCream, box(fr, sx * colOff, 1.2 + sz * colOff, 0.72, 1.15, 17.1, 1.15), fid, { keepMacro: true });
        LMK.put(terracottaBanjar, box(fr, sx * (colOff + 0.15), 1.2 + sz * (colOff + 0.15), 0.72, 0.36, 17.1, 0.36), fid);
      }
    }

    // 3 Upper cantilevered viewing tiers (Levels 2, 3, 4) with recessed glass, deck slabs, railings & warm soffit LEDs
    const tierHeights = [4.5, 8.6, 12.7, 16.8];
    const deckWidths = [14.6, 13.8, 13.0, 14.2];
    for (let t = 0; t < tierHeights.length; t++) {
      const ySlab = tierHeights[t];
      const dw = deckWidths[t];
      const isTop = t === tierHeights.length - 1;
      // Floor slab + bevelled underside soffit + terracotta Banjar fascia band
      LMK.put(concreteCream, box(fr, 0, 1.2, ySlab, dw, 0.56, dw), fid, { keepMacro: true });
      LMK.put(terracottaBanjar, box(fr, 0, 1.2, ySlab + 0.42, dw + 0.24, 0.22, dw + 0.24), fid);
      LMK.put(warmLed, box(fr, 0, 1.2, ySlab - 0.08, dw - 0.8, 0.10, dw - 0.8), fid);

      // Perimeter safety railing (4 sides)
      const railR = dw * 0.5 - 0.25;
      const railY = ySlab + 0.56;
      for (const sd of [-1, 1]) {
        LMK.put(steelWhite, box(fr, 0, 1.2 + sd * railR, railY + 0.92, dw - 0.4, 0.10, 0.10), fid);
        LMK.put(steelWhite, box(fr, sd * railR, 1.2, railY + 0.92, 0.10, 0.10, dw - 0.4), fid);
        LMK.put(steelWhite, box(fr, 0, 1.2 + sd * railR, railY + 0.48, dw - 0.4, 0.07, 0.07), fid);
        LMK.put(steelWhite, box(fr, sd * railR, 1.2, railY + 0.48, 0.07, 0.07, dw - 0.4), fid);
      }
      // Corner railing posts
      for (let p = -2; p <= 2; p++) {
        const off = (p / 2) * railR;
        LMK.put(steelWhite, box(fr, off, 1.2 - railR, railY, 0.10, 1.0, 0.10), fid);
        LMK.put(steelWhite, box(fr, off, 1.2 + railR, railY, 0.10, 1.0, 0.10), fid);
        if (Math.abs(p) < 2) {
          LMK.put(steelWhite, box(fr, -railR, 1.2 + off, railY, 0.10, 1.0, 0.10), fid);
          LMK.put(steelWhite, box(fr, railR, 1.2 + off, railY, 0.10, 1.0, 0.10), fid);
        }
      }

      if (!isTop) {
        // Recessed glazed observation room core (recessed >= 0.55m behind structural corner piers)
        const roomW = coreW - 1.1;
        const roomH = tierHeights[t + 1] - (ySlab + 0.56);
        LMK.put(obsGlass, box(fr, 0, 1.2, ySlab + 0.56, roomW, roomH, roomW), fid);
        // Vertical mullions framing each facade
        for (const sd of [-1, 1]) {
          for (const mu of [-roomW * 0.28, 0, roomW * 0.28]) {
            LMK.put(concreteCream, box(fr, mu, 1.2 + sd * (roomW * 0.5 + 0.12), ySlab + 0.56, 0.34, roomH, 0.32), fid);
            LMK.put(concreteCream, box(fr, sd * (roomW * 0.5 + 0.12), 1.2 + mu, ySlab + 0.56, 0.32, roomH, 0.34), fid);
          }
        }
      }
    }

    // Iconic Banjar Bubungan Tinggi Crown Roof on Top Viewing Deck (y = 17.36 -> 22.0 m)
    const topY = 17.36;
    const roofFr = frame(...fr.P(0, 1.2), riverAngle);
    // Open pavilion columns supporting crown roof
    for (const sx of [-4.6, 4.6]) {
      for (const sz of [-4.6, 4.6]) {
        LMK.put(concreteCream, box(roofFr, sx, sz, topY, 0.58, 2.35, 0.58), fid);
      }
    }
    // Lower wide hipped umbrella eave
    LMK.put(tileM, LK.hip(roofFr, -7.8, 7.8, -7.8, 7.8, topY + 2.1, topY + 3.7), fid, { keepMacro: true });
    // Steep central Banjar Bubungan Tinggi gable spire crown
    const crown = gable(roofFr, -4.4, 4.4, 3.6, topY + 3.2, topY + 5.15, 0.65);
    LMK.put(terracottaBanjar, crown.roof, fid, { keepMacro: true });
    LMK.put(marble, crown.ends, fid);
    // Crossed Banjar layang-layang ridge finials (jamang) + golden mastaka crest
    for (const du of [-4.7, 4.7]) {
      const pBase = roofFr.P3(du, 0, topY + 4.85);
      const pL = roofFr.P3(du + Math.sign(du) * 0.45, -1.05, topY + 6.05);
      const pR = roofFr.P3(du + Math.sign(du) * 0.45, 1.05, topY + 6.05);
      LMK.put(goldM, tubeBetween(pBase, pL, 0.11, 6), fid);
      LMK.put(goldM, tubeBetween(pBase, pR, 0.11, 6), fid);
    }
    const [tipX, tipZ] = roofFr.P(0, 0);
    LMK.put(goldM, cyl(tipX, tipZ, topY + 5.1, 1.65, 0.12, 0.04, 8), fid);
    LMK.put(warmLed, new THREE.SphereGeometry(0.28, 10, 8).translate(tipX, topY + 6.85, tipZ), fid);
  }

  /* =========================================================================
     2. PATUNG MASKOT BEKANTAN SIRING (BRONZE MONUMENT & FOUNTAIN PLAZA)
     ========================================================================= */
  {
    const { cx, cz, plinthY } = specs.patungBekantan;
    const faceRiverAng = Math.PI; // Facing West toward Sungai Martapura
    const fr = frame(cx, cz, faceRiverAng);
    const fid = addFeat('landmark', {
      n: 'Patung Maskot Bekantan',
      cat: 'Ikon Banjarmasin',
      desc: 'Patung perunggu Bekantan 6,5 meter maskot fauna Kalimantan Selatan di Siring Martapura',
    }, [cx, cz], 9.2);
    registerParcelExclusion(ctx, cx, cz, 16, 16, 0, 'patung_bekantan');

    // Grounded riverside octagonal stone plaza + circular fountain basin
    LMK.put(graniteDark, cyl(cx, cz, plinthY, 0.85, 12.6, 12.2, 8), fid, { keepMacro: true });
    LMK.put(stoneLM, cyl(cx, cz, 0.40, 0.42, 10.6, 10.2, 16), fid, { keepMacro: true });
    // Fountain basin outer rim & turquoise water disc
    LMK.put(marble, cyl(cx, cz, 0.82, 0.72, 7.6, 7.4, 24), fid);
    LMK.put(waterMat || aquaPool, cyl(cx, cz, 0.90, 0.56, 6.85, 6.85, 24), fid);
    LMK.put(cyanWaterLed, new THREE.TorusGeometry(6.2, 0.11, 6, 28).rotateX(Math.PI / 2).translate(cx, 1.48, cz), fid);

    // Tiered octagonal pedestal supporting the 6.5m Bronze Bekantan
    LMK.put(graniteDark, cyl(cx, cz, 0.82, 1.25, 3.8, 3.3, 8), fid, { keepMacro: true });
    LMK.put(stoneLM, cyl(cx, cz, 2.07, 0.55, 3.15, 2.85, 8), fid);
    LMK.put(goldM, cyl(cx, cz, 2.62, 0.16, 2.95, 2.95, 8), fid);

    // Sculpted 6.5 m Bronze Seated Bekantan (Nasalis larvatus) facing West (-X -> +u of fr)
    const baseY = 2.78;
    const V2 = (a, b) => new THREE.Vector2(a, b);
    // Seated pear-shaped torso & characteristic pot belly
    const torsoProf = [
      V2(0.01, 0.0), V2(1.55, 0.18), V2(1.88, 0.95), V2(1.92, 1.95),
      V2(1.62, 3.05), V2(1.26, 3.85), V2(0.88, 4.28), V2(0.01, 4.42),
    ];
    const torsoG = new THREE.LatheGeometry(torsoProf, 16).scale(1.08, 1.0, 0.92).translate(cx, baseY, cz);
    LMK.put(bronzePatina, torsoG, fid, { keepMacro: true });
    // Lighter golden-bronze belly highlight
    const [bex, bez] = fr.P(0.65, 0);
    LMK.put(bronzeHighlight, new THREE.SphereGeometry(1.38, 14, 12).scale(0.88, 1.12, 0.84).translate(bex, baseY + 1.85, bez), fid);

    // Sculpted head + thick ruff collar + iconic bulbous drooping Bekantan nose!
    const [hx, hz] = fr.P(0.45, 0);
    LMK.put(bronzePatina, new THREE.SphereGeometry(1.06, 16, 12).scale(1.02, 1.08, 0.96).translate(hx, baseY + 4.88, hz), fid, { keepMacro: true });
    // Cheek ruff collar
    LMK.put(bronzeHighlight, new THREE.TorusGeometry(0.94, 0.34, 8, 16).rotateX(Math.PI / 2).translate(hx, baseY + 4.18, hz), fid);
    // Iconic bulbous pendulous nose projecting forward (+u) & curving slightly downward
    const noseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(...fr.P3(1.25, 0, baseY + 4.95)),
      new THREE.Vector3(...fr.P3(1.95, 0, baseY + 4.78)),
      new THREE.Vector3(...fr.P3(2.12, 0, baseY + 4.25)),
    ]);
    LMK.put(bronzeHighlight, new THREE.TubeGeometry(noseCurve, 10, 0.36, 10), fid);
    const [ntx, ntz] = fr.P(2.14, 0);
    LMK.put(bronzeHighlight, new THREE.SphereGeometry(0.42, 12, 10).scale(1.05, 1.18, 0.92).translate(ntx, baseY + 4.15, ntz), fid);
    // Ears
    for (const sd of [-1, 1]) {
      const [ex, ez] = fr.P(0.32, sd * 1.04);
      LMK.put(bronzePatina, new THREE.SphereGeometry(0.28, 8, 8).scale(0.55, 1.0, 0.9).translate(ex, baseY + 4.92, ez), fid);
    }

    // Seated legs & feet crouched on pedestal
    for (const sd of [-1, 1]) {
      const legCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(...fr.P3(0.25, sd * 1.15, baseY + 0.72)),
        new THREE.Vector3(...fr.P3(1.55, sd * 1.38, baseY + 1.08)),
        new THREE.Vector3(...fr.P3(1.92, sd * 1.10, baseY + 0.25)),
      ]);
      LMK.put(bronzePatina, new THREE.TubeGeometry(legCurve, 10, 0.44, 9), fid);
      const [fx, fz] = fr.P(2.12, sd * 1.05);
      LMK.put(bronzePatina, new THREE.SphereGeometry(0.46, 10, 8).scale(1.25, 0.55, 0.85).translate(fx, baseY + 0.20, fz), fid);
    }

    // Arms: right arm raised holding buah Kasturi (iconic local mango), left arm resting on knee
    const rightArm = new THREE.CatmullRomCurve3([
      new THREE.Vector3(...fr.P3(0.20, -1.25, baseY + 3.55)),
      new THREE.Vector3(...fr.P3(1.15, -1.62, baseY + 2.82)),
      new THREE.Vector3(...fr.P3(1.85, -0.95, baseY + 3.25)),
    ]);
    LMK.put(bronzePatina, new THREE.TubeGeometry(rightArm, 10, 0.34, 8), fid);
    const [kx, kz] = fr.P(1.96, -0.82);
    LMK.put(greenKasturi, new THREE.SphereGeometry(0.44, 10, 8).scale(1.0, 1.25, 0.95).translate(kx, baseY + 3.45, kz), fid);

    const leftArm = new THREE.CatmullRomCurve3([
      new THREE.Vector3(...fr.P3(0.20, 1.25, baseY + 3.55)),
      new THREE.Vector3(...fr.P3(1.15, 1.65, baseY + 2.25)),
      new THREE.Vector3(...fr.P3(1.65, 1.32, baseY + 1.28)),
    ]);
    LMK.put(bronzePatina, new THREE.TubeGeometry(leftArm, 10, 0.34, 8), fid);

    // Long curved tail draping behind the statue
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(...fr.P3(-1.35, 0.1, baseY + 0.55)),
      new THREE.Vector3(...fr.P3(-2.35, 0.45, baseY + 0.35)),
      new THREE.Vector3(...fr.P3(-2.85, 0.95, baseY - 0.15)),
      new THREE.Vector3(...fr.P3(-3.15, 1.20, baseY - 0.85)),
    ]);
    LMK.put(bronzeHighlight, new THREE.TubeGeometry(tailCurve, 12, 0.22, 8), fid);

    // Sculpted fountain water arc spraying from mouth into basin
    const jetCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(...fr.P3(1.85, 0, baseY + 4.20)),
      new THREE.Vector3(...fr.P3(3.65, 0, baseY + 3.55)),
      new THREE.Vector3(...fr.P3(5.20, 0, 1.48)),
    ]);
    LMK.put(cyanWaterLed, new THREE.TubeGeometry(jetCurve, 12, 0.085, 6), fid);

    // 4 Corner Ornamental Siring Uplight Pillars around Bekantan Plaza
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI * 0.5 + Math.PI * 0.25;
      const lx = cx + Math.cos(a) * 9.8, lz = cz + Math.sin(a) * 9.8;
      LMK.put(graniteDark, cyl(lx, lz, 0.40, 0.85, 0.38, 0.32, 8), fid);
      LMK.put(spireM, cyl(lx, lz, 1.25, 3.6, 0.11, 0.08, 8), fid);
      LMK.put(lampLM, new THREE.SphereGeometry(0.28, 10, 8).translate(lx, 5.05, lz), fid);
    }
  }

  /* =========================================================================
     3. RUMAH ANNO 1925 & CONTINUOUS SIRING PIERRE TENDEAN RIVERFRONT PROMENADE
     ========================================================================= */
  {
    const { cx, cz, plinthY } = specs.rumahAnno;
    const riverAngle = Math.atan2(specs.patungBekantan.cz - specs.menaraPandang.cz, specs.patungBekantan.cx - specs.menaraPandang.cx);
    const fr = frame(cx, cz, riverAngle);
    const fid = addFeat('landmark', {
      n: 'Rumah Anno 1925',
      cat: 'Cagar Budaya Banjar',
      desc: 'Rumah panggung kayu ulin bersejarah tahun 1925 di tepian Siring Sungai Martapura',
    }, [cx, cz], 10.2);
    registerParcelExclusion(ctx, cx, cz, 14, 12, riverAngle, 'rumah_anno_1925');

    // Grounded stone terrace + kayu ulin stilt foundation (palatar)
    LMK.put(stoneLM, box(fr, 0, 0, plinthY, 21.0, 0.72, 16.0), fid, { keepMacro: true });
    for (let ix = -3; ix <= 3; ix++) {
      for (let iz = -2; iz <= 2; iz++) {
        const [px, pz] = fr.P(ix * 2.6, iz * 2.6);
        LMK.put(ulinTimber, box(fr, ix * 2.6, iz * 2.6, 0.24, 0.34, 1.75, 0.34), fid);
        void px; void pz;
      }
    }
    // Raised timber house deck & veranda balustrade
    const deckY = 1.95;
    LMK.put(ulinTimber, box(fr, 0, 0, deckY - 0.22, 17.6, 0.26, 12.6), fid, { keepMacro: true });
    // Main colonial-Banjar cream timber hall
    LMK.put(concreteCream, box(fr, 0, 0.9, deckY, 15.2, 4.1, 9.6), fid, { keepMacro: true });
    // Recessed louvered dark-wood windows & front veranda columns
    for (let w = -2; w <= 2; w++) {
      LMK.put(obsGlass, box(fr, w * 2.8, -3.95, deckY + 0.95, 1.35, 2.15, 0.28), fid);
      LMK.put(ulinTimber, box(fr, w * 2.8, -4.15, deckY + 0.85, 1.55, 0.16, 0.38), fid);
      LMK.put(ulinTimber, box(fr, w * 2.8, -5.85, deckY, 0.24, 3.85, 0.24), fid);
    }
    // Front veranda steps descending to Siring promenade
    for (let s = 0; s < 5; s++) {
      LMK.put(ulinTimber, box(fr, 0, -6.3 - s * 0.45, deckY - 0.35 * (s + 1), 3.6, 0.36, 0.52), fid);
    }
    // Steep Banjar hipped-gable terracotta roof + carved ridge crest
    LMK.put(tileM, LK.hip(fr, -9.6, 9.6, -7.2, 6.8, deckY + 3.9, deckY + 7.6), fid, { keepMacro: true });
    LMK.put(goldM, box(fr, 0, -0.2, deckY + 7.55, 6.8, 0.32, 0.22), fid);
    LMK.put(warmLed, box(fr, 0, -5.6, deckY + 3.65, 13.0, 0.12, 0.16), fid);

    // Continuous Siring Jl. Kapten Pierre Tendean Riverfront Embankment connecting Menara Pandang <-> Patung Bekantan
    const mP = specs.menaraPandang, bP = specs.patungBekantan;
    const spanLen = Math.hypot(bP.cx - mP.cx, bP.cz - mP.cz);
    const midX = (mP.cx + bP.cx) * 0.5, midZ = (mP.cz + bP.cz) * 0.5;
    const promFr = frame(midX, midZ, riverAngle);
    const promFid = addFeat('landmark', {
      n: 'Siring Jl. Kapten Pierre Tendean',
      cat: 'Kawasan Tepian Sungai',
      desc: 'Promenade wisata tepi Sungai Martapura',
    }, [midX, midZ], 4.5);
    // Stone riverfront retaining wall + boardwalk promenade along the west riverbank edge
    LMK.put(graniteDark, box(promFr, 0, -10.8, -1.55, spanLen + 18, 1.95, 5.2), promFid, { keepMacro: true });
    LMK.put(stoneLM, box(promFr, 0, -10.4, 0.38, spanLen + 18, 0.22, 4.6), promFid);
    // Rhythmic Siring riverside guardrails & classic Banjarmasin yellow-warm lamp posts
    const nLamps = Math.max(8, Math.floor(spanLen / 22));
    for (let i = 0; i <= nLamps; i++) {
      const du = -spanLen * 0.48 + (i / nLamps) * (spanLen * 0.96);
      const [lx, lz] = promFr.P(du, -12.6);
      LMK.put(spireM, cyl(lx, lz, 0.55, 4.2, 0.10, 0.075, 7), promFid);
      LMK.put(lampLM, new THREE.SphereGeometry(0.24, 8, 6).translate(lx, 4.92, lz), promFid);
    }
  }
}
