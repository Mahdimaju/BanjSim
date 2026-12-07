import * as THREE from 'three';
import { BANJSIM_ANCHORS, toXZ } from '../../../core/banjsim-datum.js';
import { registerParcelExclusion } from '../../arch/parcel-ledger.js';
import { tubeBetween } from '../../arch/tectonic-kernel.js';

export function getAlalakBridgeSpec() {
  const [cx, cz] = toXZ(...BANJSIM_ANCHORS.jembatanAlalak);
  return {
    name: 'Jembatan Sungai Alalak (Basit)',
    cx,
    cz,
    plinthY: -2.4,
    heightM: 40.5,
    pylonH: 38.5,
    spanM: 220,
    cablePairs: 14,
  };
}

export async function initJembatanAlalakBridges(ctx) {
  const {
    LK, LMK, addFeat, lampLM, solidMat, nightGlowMat, spireM,
  } = ctx;
  const { frame, box, cyl, tris, quad } = LK;
  const spec = getAlalakBridgeSpec();

  const whitePylon = solidMat(0xf1f3f5, { roughness: 0.48, metalness: 0.08, floodK: 1.25 });
  const deckConcrete = solidMat(0xc9ccd0, { roughness: 0.68, metalness: 0.06, floodK: 0.7 });
  const asphaltDeck = solidMat(0x363a40, { roughness: 0.84, metalness: 0.04, floodK: 0.35 });
  const pierConcrete = solidMat(0x7c8187, { roughness: 0.78, metalness: 0.05, floodK: 0.4 });
  const cableSteel = solidMat(0xdce2e8, { roughness: 0.34, metalness: 0.78, floodK: 0.9 });
  const redSteel = solidMat(0xb82b27, { roughness: 0.42, metalness: 0.48, floodK: 1.0 });
  const goldYellowSteel = solidMat(0xdba428, { roughness: 0.38, metalness: 0.52, floodK: 1.15 });
  const blueSteel = solidMat(0x285f99, { roughness: 0.44, metalness: 0.48, floodK: 0.95 });

  const ledCyan = nightGlowMat(0x32e6ff, 1.9, 0.04);
  const ledMagenta = nightGlowMat(0xff4da6, 1.85, 0.04);
  const ledGold = nightGlowMat(0xffc94d, 1.8, 0.05);

  /* =========================================================================
     1. JEMBATAN SUNGAI ALALAK (CURVED S-PLAN ASYMMETRIC CABLE-STAYED BRIDGE)
     ========================================================================= */
  {
    const { cx, cz, plinthY, pylonH, spanM, cablePairs } = spec;
    // Sungai Alalak runs roughly E-W here; Jl. Brigjen Hasan Basri crosses roughly SSW -> NNE (angle ~ -1.25 rad)
    const bridgeAng = -1.25;
    const fr = frame(cx, cz, bridgeAng);
    const fid = addFeat('landmark', {
      n: 'Jembatan Sungai Alalak',
      cat: 'Jembatan Ikonik',
      desc: 'Jembatan cable-stayed lengkung S pertama di Indonesia, gerbang utara Banjarmasin',
    }, [cx, cz], pylonH + 3.0);
    registerParcelExclusion(ctx, cx, cz, 45, 24, bridgeAng, 'jembatan_alalak');

    // Parametric S-Curve centerline along u in [-spanM/2, +spanM/2]
    const halfSpan = spanM * 0.5;
    const deckW = 18.4;
    const sCurveV = (u) => {
      const t = u / halfSpan; // [-1, 1]
      return Math.sin(t * Math.PI * 0.85) * 14.5;
    };
    const deckY = (u) => {
      const t = Math.min(1, Math.abs(u) / halfSpan);
      // Smooth arch profile peaking at 11.4 m above Sungai Alalak for barge clearance, descending to 0.25 m approaches
      return 0.25 + 11.15 * Math.pow(Math.cos(t * Math.PI * 0.5), 1.35);
    };

    // Build segmented curved concrete box-girder deck + asphalt roadway + crash barriers + night LED rails
    const NSEG = 36;
    const deckPts = [];
    for (let i = 0; i <= NSEG; i++) {
      const u = -halfSpan + (i / NSEG) * spanM;
      const v = sCurveV(u);
      const y = deckY(u);
      const eps = 0.5;
      const dvdu = (sCurveV(u + eps) - sCurveV(u - eps)) / (2 * eps);
      const lenT = Math.hypot(1, dvdu);
      const nu = -dvdu / lenT, nv = 1 / lenT; // normal across deck width
      deckPts.push({ u, v, y, nu, nv });
    }

    const girderTris = [];
    const roadTris = [];
    for (let i = 0; i < NSEG; i++) {
      const a = deckPts[i], b = deckPts[i + 1];
      const hw = deckW * 0.5, rw = deckW * 0.42;
      const aL = fr.P3(a.u - a.nu * hw, a.v - a.nv * hw, a.y);
      const aR = fr.P3(a.u + a.nu * hw, a.v + a.nv * hw, a.y);
      const bL = fr.P3(b.u - b.nu * hw, b.v - b.nv * hw, b.y);
      const bR = fr.P3(b.u + b.nu * hw, b.v + b.nv * hw, b.y);
      const aLb = [aL[0], aL[1] - 1.65, aL[2]], aRb = [aR[0], aR[1] - 1.65, aR[2]];
      const bLb = [bL[0], bL[1] - 1.65, bL[2]], bRb = [bR[0], bR[1] - 1.65, bR[2]];
      // Side concrete fascia & soffit underside
      girderTris.push(...quad(aL, bL, bLb, aLb), ...quad(bR, aR, aRb, bRb), ...quad(aLb, bLb, bRb, aRb), ...quad(aL, aR, bR, bL));
      // Raised roadway asphalt deck slightly above girder top (+0.08m)
      const rAL = fr.P3(a.u - a.nu * rw, a.v - a.nv * rw, a.y + 0.08);
      const rAR = fr.P3(a.u + a.nu * rw, a.v + a.nv * rw, a.y + 0.08);
      const rBL = fr.P3(b.u - b.nu * rw, b.v - b.nv * rw, b.y + 0.08);
      const rBR = fr.P3(b.u + b.nu * rw, b.v + b.nv * rw, b.y + 0.08);
      roadTris.push(...quad(rAL, rAR, rBR, rBL));

      // Night architectural cyan/magenta parapet LED tubes along outer deck edges
      if (i >= 4 && i <= NSEG - 5) {
        LMK.put(i % 2 === 0 ? ledCyan : ledMagenta, tubeBetween([aL[0], aL[1] + 0.72, aL[2]], [bL[0], bL[1] + 0.72, bL[2]], 0.14, 5), fid);
        LMK.put(i % 2 === 0 ? ledMagenta : ledCyan, tubeBetween([aR[0], aR[1] + 0.72, aR[2]], [bR[0], bR[1] + 0.72, bR[2]], 0.14, 5), fid);
      }
      // Rhythmic deck lamp masts every 4 segments
      if (i > 2 && i < NSEG - 2 && i % 4 === 0) {
        for (const sideP of [aL, aR]) {
          LMK.put(spireM, cyl(sideP[0], sideP[2], sideP[1] + 0.2, 5.2, 0.12, 0.08, 6), fid);
          LMK.put(lampLM, new THREE.SphereGeometry(0.24, 7, 6).translate(sideP[0], sideP[1] + 5.5, sideP[2]), fid);
        }
      }
    }
    LMK.put(deckConcrete, tris(girderTris, true), fid, { keepMacro: true });
    LMK.put(asphaltDeck, tris(roadTris), fid, { keepMacro: true });

    // Grounded river piers & approach abutments extending down to -2.4m
    for (const pu of [-88, -56, 56, 88]) {
      const pv = sCurveV(pu), py = deckY(pu);
      for (const sd of [-5.8, 5.8]) {
        const [px, pz] = fr.P(pu, pv + sd);
        LMK.put(pierConcrete, cyl(px, pz, plinthY, py - 1.2 - plinthY, 1.35, 1.15, 10), fid, { keepMacro: true });
      }
      const [bx0, bz0] = fr.P(pu, pv);
      LMK.put(pierConcrete, box(fr, pu, pv, py - 2.3, 2.4, 1.2, 14.5), fid);
      void bx0; void bz0;
    }

    // Iconic Asymmetric Curved Twin-Leg Concrete Pylon (center span u = 0, tilted gracefully)
    const pBaseU = 0, pBaseV = sCurveV(0);
    const [pcx, pcz] = fr.P(pBaseU, pBaseV);
    // Massive concrete pile cap grounded into Sungai Alalak riverbed (plinthY = -2.4m -> +1.6m)
    LMK.put(pierConcrete, box(fr, pBaseU, pBaseV, plinthY, 12.0, 4.0, 28.0), fid, { keepMacro: true });

    // Sculpted Asymmetric Leaning Twin Wishbone Legs curving up to pylonH (38.5 m)
    const apexPt = new THREE.Vector3(...fr.P3(6.5, pBaseV + 4.2, pylonH));
    const legL = new THREE.CatmullRomCurve3([
      new THREE.Vector3(...fr.P3(-1.5, pBaseV - 11.8, plinthY + 1.2)),
      new THREE.Vector3(...fr.P3(0.8, pBaseV - 10.6, 13.5)),
      new THREE.Vector3(...fr.P3(3.8, pBaseV - 5.2, 27.0)),
      apexPt,
    ]);
    const legR = new THREE.CatmullRomCurve3([
      new THREE.Vector3(...fr.P3(-1.5, pBaseV + 11.8, plinthY + 1.2)),
      new THREE.Vector3(...fr.P3(0.8, pBaseV + 11.2, 13.5)),
      new THREE.Vector3(...fr.P3(4.2, pBaseV + 8.6, 27.0)),
      apexPt,
    ]);
    LMK.put(whitePylon, new THREE.TubeGeometry(legL, 20, 1.45, 8), fid, { keepMacro: true });
    LMK.put(whitePylon, new THREE.TubeGeometry(legR, 20, 1.45, 8), fid, { keepMacro: true });
    // Sculpted crown pinnacle cap + glowing cyan/gold night LED ribs along both pylon legs
    LMK.put(whitePylon, cyl(apexPt.x, apexPt.z, apexPt.y - 0.8, 3.2, 1.4, 0.35, 10), fid, { keepMacro: true });
    LMK.put(ledGold, new THREE.SphereGeometry(0.45, 10, 8).translate(apexPt.x, apexPt.y + 2.6, apexPt.z), fid);
    LMK.put(ledCyan, new THREE.TubeGeometry(legL, 16, 0.24, 6), fid);
    LMK.put(ledMagenta, new THREE.TubeGeometry(legR, 16, 0.24, 6), fid);

    // Cross-bracing portal struts tying the asymmetric twin pylon legs
    for (const tBr of [0.34, 0.68]) {
      const pA = legL.getPoint(tBr);
      const pB = legR.getPoint(tBr);
      LMK.put(whitePylon, tubeBetween([pA.x, pA.y, pA.z], [pB.x, pB.y, pB.z], 0.72, 8), fid);
    }

    // 14 Pairs (28) Stay Cables anchoring upper pylon spine to both edges of the curved S-deck
    const pairsPerSide = Math.floor(cablePairs / 2); // 7 pairs North + 7 pairs South = 14 pairs
    for (let k = 0; k < pairsPerSide; k++) {
      const frac = (k + 1) / (pairsPerSide + 0.5);
      const anchorT = 0.52 + frac * 0.44;
      const pTopL = legL.getPoint(anchorT);
      const pTopR = legR.getPoint(anchorT);
      for (const dir of [-1, 1]) {
        const uAnchor = dir * (16 + k * 10.5);
        const vAnchor = sCurveV(uAnchor);
        const yAnchor = deckY(uAnchor) + 0.35;
        const eps = 0.5;
        const dvdu = (sCurveV(uAnchor + eps) - sCurveV(uAnchor - eps)) / (2 * eps);
        const lenT = Math.hypot(1, dvdu);
        const nu = -dvdu / lenT, nv = 1 / lenT;
        const hw = deckW * 0.49;
        const dL = fr.P3(uAnchor - nu * hw, vAnchor - nv * hw, yAnchor);
        const dR = fr.P3(uAnchor + nu * hw, vAnchor + nv * hw, yAnchor);
        LMK.put(cableSteel, tubeBetween([pTopL.x, pTopL.y, pTopL.z], dL, 0.11, 5), fid, { keepMacro: true });
        LMK.put(cableSteel, tubeBetween([pTopR.x, pTopR.y, pTopR.z], dR, 0.11, 5), fid, { keepMacro: true });
      }
    }
    void pcx; void pcz;
  }

  /* =========================================================================
     2. SIGNATURE MARTAPURA & BARITO URBAN BRIDGES + FLYOVER A. YANI KM 4.5
     ========================================================================= */
  const buildArchBridge = (name, lon, lat, ang, spanL, widthW, archH, archMat, ledMat) => {
    const [bx, bz] = toXZ(lon, lat);
    const fr = frame(bx, bz, ang);
    const fid = addFeat('landmark', { n: name, cat: 'Jembatan Sungai', desc: `${name}, Kota Banjarmasin` }, [bx, bz], archH + 4.5);
    registerParcelExclusion(ctx, bx, bz, spanL * 0.48, widthW * 0.7, ang, name.toLowerCase().replace(/\s+/g, '_'));

    const deckElev = 3.6;
    // Deck slab + asphalt + grounded river abutments
    LMK.put(deckConcrete, box(fr, 0, 0, deckElev - 0.9, spanL, 1.15, widthW), fid, { keepMacro: true });
    LMK.put(asphaltDeck, box(fr, 0, 0, deckElev + 0.22, spanL - 0.6, 0.14, widthW - 2.2), fid);
    for (const su of [-spanL * 0.46, spanL * 0.46]) {
      LMK.put(pierConcrete, box(fr, su, 0, -2.2, 4.2, deckElev + 1.5, widthW + 1.2), fid, { keepMacro: true });
    }
    // Twin steel tied arches + vertical hangers + cross wind bracing + night LED outline
    const hw = widthW * 0.46;
    const nPts = 14;
    for (const sd of [-1, 1]) {
      const archPts = [];
      for (let i = 0; i <= nPts; i++) {
        const t = i / nPts * 2 - 1; // [-1, 1]
        const u = t * spanL * 0.44;
        const y = deckElev + 0.4 + archH * (1 - t * t);
        archPts.push(new THREE.Vector3(...fr.P3(u, sd * hw, y)));
        if (i > 1 && i < nPts - 1 && i % 2 === 0) {
          const dPt = fr.P3(u, sd * hw, deckElev + 0.25);
          LMK.put(cableSteel, tubeBetween([archPts[i].x, archPts[i].y, archPts[i].z], dPt, 0.12, 5), fid);
        }
      }
      const curve = new THREE.CatmullRomCurve3(archPts);
      LMK.put(archMat, new THREE.TubeGeometry(curve, 18, 0.52, 7), fid, { keepMacro: true });
      if (ledMat) LMK.put(ledMat, new THREE.TubeGeometry(curve, 14, 0.14, 5), fid);
    }
    // Overhead K-bracing struts tying left & right arches
    for (let k = -2; k <= 2; k++) {
      const t = k * 0.24;
      const u = t * spanL * 0.44;
      const y = deckElev + 0.4 + archH * (1 - t * t);
      LMK.put(archMat, tubeBetween(fr.P3(u, -hw, y), fr.P3(u, hw, y), 0.26, 6), fid);
    }
  };

  // Jembatan Merdeka (twin red/white steel arch crossing Sungai Martapura near Sabilal Muhtadin)
  buildArchBridge('Jembatan Merdeka', ...BANJSIM_ANCHORS.jembatanMerdeka, 0.18, 86, 15.5, 13.5, redSteel, ledGold);
  // Jembatan Pasar Lama (iconic bright yellow-gold steel tied-arch bridge over Sungai Martapura)
  buildArchBridge('Jembatan Pasar Lama', ...BANJSIM_ANCHORS.jembatanPasarLama, 0.15, 78, 13.5, 12.2, goldYellowSteel, ledGold);
  // Jembatan Dewi (historic steel arch crossing near Pasar Sudimampir)
  buildArchBridge('Jembatan Dewi', ...BANJSIM_ANCHORS.jembatanDewi, 0.12, 72, 12.5, 10.5, blueSteel, ledCyan);
  // Jembatan Pangeran Antasari (wide concrete urban bridge on Jl. Pangeran Antasari)
  buildArchBridge('Jembatan Pangeran Antasari', ...BANJSIM_ANCHORS.jembatanAntasari, 0.35, 82, 17.0, 9.8, whitePylon, ledGold);
  // Jembatan Basirih (Lingkar Selatan major steel arch bridge toward Pelabuhan Trisakti)
  buildArchBridge('Jembatan Basirih', ...BANJSIM_ANCHORS.jembatanBasirih, -0.42, 128, 18.0, 17.5, redSteel, ledCyan);

  // Flyover Jl. Ahmad Yani Km 4.5 (Simpang Gatot Subroto elevated concrete overpass)
  {
    const [fx, fz] = toXZ(...BANJSIM_ANCHORS.flyoverAYaniKm45);
    const flyAng = 0.62; // Jl. Ahmad Yani runs SE toward Gambut & Bandara Syamsudin Noor
    const fr = frame(fx, fz, flyAng);
    const fid = addFeat('landmark', {
      n: 'Flyover Jl. Ahmad Yani Km 4,5',
      cat: 'Infrastruktur Jalan',
      desc: 'Jalan layang Simpang Gatot Subroto — koridor utama menuju Bandara Syamsudin Noor',
    }, [fx, fz], 9.5);
    registerParcelExclusion(ctx, fx, fz, 110, 11, flyAng, 'flyover_ayani_km45');

    const flyL = 220, flyW = 14.8, N = 22;
    const fTris = [], rTris = [];
    const fy = (u) => {
      const t = Math.min(1, Math.abs(u) / (flyL * 0.5));
      return t < 0.45 ? 6.2 : 0.15 + 6.05 * Math.cos(((t - 0.45) / 0.55) * Math.PI * 0.5);
    };
    for (let i = 0; i < N; i++) {
      const u0 = -flyL * 0.5 + (i / N) * flyL, u1 = -flyL * 0.5 + ((i + 1) / N) * flyL;
      const y0 = fy(u0), y1 = fy(u1), hw = flyW * 0.5;
      const aL = fr.P3(u0, -hw, y0), aR = fr.P3(u0, hw, y0), bL = fr.P3(u1, -hw, y1), bR = fr.P3(u1, hw, y1);
      const aLb = [aL[0], Math.max(-0.4, y0 - 1.35), aL[2]], aRb = [aR[0], Math.max(-0.4, y0 - 1.35), aR[2]];
      const bLb = [bL[0], Math.max(-0.4, y1 - 1.35), bL[2]], bRb = [bR[0], Math.max(-0.4, y1 - 1.35), bR[2]];
      fTris.push(...quad(aL, bL, bLb, aLb), ...quad(bR, aR, aRb, bRb), ...quad(aL, aR, bR, bL));
      rTris.push(...quad(fr.P3(u0, -(hw - 0.9), y0 + 0.08), fr.P3(u0, hw - 0.9, y0 + 0.08), fr.P3(u1, hw - 0.9, y1 + 0.08), fr.P3(u1, -(hw - 0.9), y1 + 0.08)));
    }
    LMK.put(deckConcrete, tris(fTris, true), fid, { keepMacro: true });
    LMK.put(asphaltDeck, tris(rTris), fid, { keepMacro: true });
    for (const pu of [-52, -26, 0, 26, 52]) {
      const py = fy(pu);
      LMK.put(pierConcrete, box(fr, pu, 0, -0.45, 2.2, py - 0.65, 6.2), fid);
      LMK.put(goldYellowSteel, box(fr, pu, -flyW * 0.5 - 0.08, py - 1.15, 22, 0.32, 0.16), fid);
      LMK.put(goldYellowSteel, box(fr, pu, flyW * 0.5 + 0.08, py - 1.15, 22, 0.32, 0.16), fid);
    }
  }
}
