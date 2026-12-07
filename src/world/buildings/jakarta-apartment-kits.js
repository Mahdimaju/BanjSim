import { emitApartmentParcel } from './parcel-composer.js';
import {
  PLINTH_EMBED_Y,
  fitBrandSign,
  fromParcelEdge,
  localBox,
  strutBetween,
  mergeParts,
  dominantWallAngle,
  safeRoofBox,
} from '../arch/tectonic-kernel.js';
import { MAT_ROLE } from '../arch/material-roles.js';
import {
  ParcelOccupancyLedger,
  registerParcelExclusion,
} from '../arch/parcel-ledger.js';
import {
  makeProceduralSink,
  buildAnchoredCanopy,
  buildGroundedPylon,
  buildGuardhousePost,
  buildParkingGateAssembly,
  buildPerimeterWallAndDivider,
  buildAtmShelter,
  buildMotoShelterBay,
} from '../arch/component-builders.js';

/**
 * Photo-verified Jakarta Pusat Apartment, Mixed-Use Tower & Rusunami Kits.
 * Grounded directly in 5 real Jakarta Pusat apartment photographs:
 *  - casa_glass    : Casa Domaine Sudirman/Karet (full reflective curtain wall, silver corner edge blades, dark vertical reveal slot, beveled slanted crown)
 *  - menteng_slab  : Menteng Park Cikini (striped 5F concrete parking podium, turquoise podium-edge pool, crisp white slab tower, open box-frame sky-lounge crown)
 *  - thamrin_court : Thamrin Residence (off-white stepped recessed loggias, horizontal sun-shading fins, tropical palm/fountain drop-off + Merah-Putih flagpole)
 *  - cosmo_mixed   : Cosmo Terrace Thamrin City & Green Central City (ground retail arcade + GOLD'S GYM podium sign + braced cantilevered steel trellis + bold teal/espresso core + slanted/trellis crown)
 *  - trop_bio      : Tropical Biophilic Green Condo (zig-zag balconies, teak WPC fins, hanging sky-garden belts every 3 floors)
 *  - medit         : Podomoro Mediterania Classic (ivory pilasters, horizontal cornices every 5 floors, bronze balconies)
 *  - urban_mid     : Mid-Rise / Rusunami & Co-Living (architectural color accent columns, recessed drying louvers, AC clusters)
 */

function edgeToFrame(e, yBase = 0) {
  const tx = e.tx ?? e.t?.[0] ?? 1;
  const tz = e.tz ?? e.t?.[1] ?? 0;
  const nx = e.nx ?? e.n?.[0] ?? tz;
  const nz = e.nz ?? e.n?.[1] ?? -tx;
  const l = e.l || 0;
  const mx = e.mx ?? (e.a && e.b ? (e.a[0] + e.b[0]) * 0.5 : (e.a ? e.a[0] + tx * l * 0.5 : 0));
  const mz = e.mz ?? (e.a && e.b ? (e.a[1] + e.b[1]) * 0.5 : (e.a ? e.a[1] + tz * l * 0.5 : 0));
  return fromParcelEdge({ mx, mz, tx, tz, nx, nz, l }, yBase);
}

function uEdgeFromEf(ef, uEf) {
  return ef.edgeLen * 0.5 + ef.signX * uEf;
}

function emitTrellisBrackets(sink, ef, uStartEdge, uEndEdge, yTop, depth, steelCol, minZ = 0.55) {
  const span = uEndEdge - uStartEdge;
  const nBr = span > 7.5 ? 3 : 2;
  const parts = [];
  const uMidEf = ef.uOf((uStartEdge + uEndEdge) * 0.5);
  const brDrop = Math.min(0.88, depth * 0.58);
  // Wall ledger beam seated flush into wall face
  parts.push(localBox(span * 0.96, 0.12, 0.10, uMidEf, yTop - 0.04, 0.01, 0, 0, 0, steelCol));
  for (let i = 0; i < nBr; i++) {
    const uEdge = nBr === 2
      ? (i === 0 ? uStartEdge + 0.35 : uEndEdge - 0.35)
      : uStartEdge + 0.35 + ((span - 0.70) * i) / (nBr - 1);
    const uEf = ef.uOf(uEdge);
    parts.push(
      localBox(0.12, 0.22, 0.08, uEf, yTop - brDrop, 0.01, 0, 0, 0, steelCol),
      strutBetween([uEf, yTop - brDrop, 0.02], [uEf, yTop - 0.02, depth - 0.18], 0.065, 0.065, steelCol),
    );
  }
  const [ax, az] = ef.P(uMidEf, depth * 0.4);
  sink.emit('metal', ef.toWorldGeo(mergeParts(parts)), [ax, ef.yBase + yTop, az], { minZ, matRole: MAT_ROLE.PAINTED_STEEL });
}

export function resolveAptFamily(r, H, hs) {
  const n = r.n || '';
  if (/rusun|rumah susun|flat\b/i.test(n)) return 'rusunami';
  if (/mediterania|podomoro/i.test(n)) return 'medit';
  const base = r.aptArch || '';
  const h = hs(191);
  if (H >= 28) {
    if (h < 0.26) return 'casa_glass';
    if (h < 0.50) return 'menteng_slab';
    if (h < 0.72) return 'cosmo_mixed';
    if (h < 0.86) return 'thamrin_court';
    return base === 'trop_bio' ? 'trop_bio' : 'medit';
  }
  if (H >= 18) {
    if (r.zone === 'kampung' || r.zone === 'ruko') return h < 0.55 ? 'rusunami' : 'urban_mid';
    if (h < 0.24) return 'menteng_slab';
    if (h < 0.46) return 'cosmo_mixed';
    if (h < 0.64) return 'thamrin_court';
    if (h < 0.78) return 'trop_bio';
    if (h < 0.90) return 'rusunami';
    return 'urban_mid';
  }
  return h < 0.36 ? 'rusunami' : h < 0.62 ? 'cosmo_mixed' : h < 0.84 ? 'thamrin_court' : 'urban_mid';
}

/**
 * Emit per-edge apartment facade + podium retail/parking articulation.
 * All wall-mounted piers, slabs, balconies, fins, and trellises embed `-0.04 m` into the host wall
 * with structural support brackets under projecting canopies/trellises (ZERO wall air gaps!).
 */
export function emitApartmentFacade(p) {
  const {
    r, H, fl, y0, y1, mh, l, ground, front, isPodiumTier,
    cells, rows, cw, wh, bounds, floorsY, frames,
    at, P, ang, hs, conc, DARK, WHITE, BRAND_SIGNS,
    bld = null, edge = null, hasTowerBay = false,
  } = p;

  const fam = resolveAptFamily(r, H, hs);
  const TEAK = [0.46, 0.30, 0.18], CHARC = [0.22, 0.24, 0.28];
  const SILVER = [0.74, 0.77, 0.81], TRAV = [0.85, 0.80, 0.72], LEAF = [0.20, 0.46, 0.20];
  const IVORY = [0.86, 0.81, 0.72], BRONZ = [0.36, 0.28, 0.22];
  const TEAL_CORE = [0.14, 0.44, 0.48], ESPRESSO = [0.34, 0.24, 0.22];
  const COOL_WIN = [0.86, 0.94, 1.00], WARM_WIN = [1.00, 0.82, 0.56];
  const sink = bld ? makeProceduralSink(bld) : null;
  const ef = (sink && edge) ? edgeToFrame(edge, 0) : null;

  // Flush wall-anchored podium sign cabinet (embedded `-0.04 m` into host wall, exact 2.00:1 aspect -> zero stretch, zero gap!)
  const putPodiumSign = (uPos, zOut, yBot, maxW, maxH, cabCol, brandId) => {
    const { sw, sh } = fitBrandSign(maxW, maxH, 2.0);
    const cabDepth = Math.max(0.22, zOut + 0.04);
    const frontO = -0.04 + cabDepth;
    at('box', uPos, -0.04, yBot, sw + 0.16, sh + 0.12, cabDepth, cabCol);
    if (BRAND_SIGNS.length < 24000) {
      const [bx, bz] = P(uPos, frontO + 0.016);
      BRAND_SIGNS.push([bx, yBot + (sh + 0.12) * 0.5, bz, ang, sw, sh, brandId]);
    }
  };

  /* ------------------------------------------------------------------------
     A) PODIUM TIER SPECIALIZATION (Menteng Park / Cosmo Terrace / Thamrin!)
     ------------------------------------------------------------------------ */
  if (isPodiumTier && (fam === 'menteng_slab' || fam === 'cosmo_mixed' || fam === 'thamrin_court' || fam === 'casa_glass')) {
    const podH = y1 - y0;
    // 1) Active ground-floor retail arcade along street-facing side (STRICT mh < 0.5 ground check!)
    if (ground && mh < 0.5 && front && l >= 11) {
      const nBay = Math.min(4, Math.max(2, Math.floor(l / 7.2)));
      const bw = l / nBay;
      const arcH = Math.min(4.4, Math.max(3.2, podH - 0.2));
      const arcCol = fam === 'cosmo_mixed' ? [0.76, 0.77, 0.78] : WHITE;
      // Continuous arcade soffit beam tying columns back into the host wall (`-0.04 m`)
      at('box', l * 0.5, -0.04, mh + arcH - 0.24, l + 0.12, 0.26, 0.86, arcCol);
      for (let i = 0; i <= nBay; i++) {
        at('col', i * bw, 0.55, mh + PLINTH_EMBED_Y, 0.42, arcH - PLINTH_EMBED_Y, 0.42, arcCol);
      }
      for (let i = 0; i < nBay; i++) {
        const bu = (i + 0.5) * bw;
        at('winShop', bu, -0.01, mh + 0.15, bw * 0.84, Math.max(2.6, arcH - 0.55), 1, i % 2 === 0 ? COOL_WIN : WARM_WIN);
        if (i === 0 && hs(221) < 0.78) {
          const bId = hs(222) < 0.45 ? 0 : hs(222) < 0.75 ? 4 : 6;
          const bCab = bId === 0 ? [0.06, 0.34, 0.72] : bId === 4 ? [0.43, 0.30, 0.25] : WHITE;
          putPodiumSign(bu, 0.42, mh + Math.min(3.75, arcH - 0.55), Math.min(3.6, bw * 0.68), 0.88, bCab, bId);
        }
      }
    }
    // 2) Striped horizontal concrete parking deck bands (embedded `-0.04 m` into wall!)
    const stripeStart = ground ? mh + 4.8 : y0 + 0.25;
    if (y1 - stripeStart >= 2.4) {
      for (let yp = stripeStart; yp < y1 - 0.5; yp += 2.65) {
        at('box', l / 2, -0.04, yp, l + 0.32, 0.92, 0.54, fam === 'menteng_slab' ? [0.86, 0.86, 0.84] : [0.80, 0.78, 0.74]);
        at('box', l / 2, -0.04, yp + 0.96, l + 0.16, 1.35, 0.30, [0.16, 0.18, 0.21]);
      }
      // 3) Cosmo Terrace signature: giant GOLD'S GYM commercial tenant sign + structurally braced podium trellis!
      if (fam === 'cosmo_mixed' && front && l >= 14 && (y1 - mh) >= 9.0) {
        putPodiumSign(l * 0.62, 0.54, y1 - 3.6, Math.min(6.4, l * 0.34), 1.45, [0.20, 0.21, 0.24], 19);
      }
      if (l >= 10) {
        const nTr = Math.max(1, Math.min(3, Math.floor(l / 12)));
        const tw = (l * 0.88) / nTr;
        const trCol = fam === 'menteng_slab' ? WHITE : CHARC;
        for (let ti = 0; ti < nTr; ti++) {
          const tMid = l * 0.06 + (ti + 0.5) * tw;
          const tW = tw * 0.92;
          at('trellis', tMid, -0.04, y1 - 0.26, tW, 0.28, 1.79, trCol);
          if (sink && ef) {
            emitTrellisBrackets(sink, ef, tMid - tW * 0.5, tMid + tW * 0.5, y1 - 0.24, 1.75, CHARC, 0.52);
          } else {
            for (const sd of [-1, 1]) {
              at('box', tMid + sd * (tW * 0.44), -0.04, y1 - 0.86, 0.16, 0.62, 0.92, CHARC);
            }
          }
        }
        // Podium green turf / planter rim strip on top of podium (embedded `-0.04 m`)
        at('box', l / 2, -0.04, y1 + 0.02, l * 0.94, 0.42, 0.63, LEAF);
      }
    }
    return fam;
  }

  /* ------------------------------------------------------------------------
     B) TOWER FACADE FAMILIES (7 DISTINCT JAKARTA ARCHITECTURAL LANGUAGES!)
     ------------------------------------------------------------------------ */
  if (fam === 'casa_glass') {
    const hSpan = Math.max(1.0, y1 - y0);
    at('box', 0.45, -0.04, y0, 0.95, hSpan, 0.64, SILVER);
    at('box', l - 0.45, -0.04, y0, 0.95, hSpan, 0.64, SILVER);
    if (l >= 12) {
      const slotU = l * (hs(193) < 0.5 ? 0.28 : 0.72);
      at('box', slotU, -0.04, y0, 0.62, hSpan, 0.47, [0.10, 0.14, 0.19]);
    }
    if (!hasTowerBay) {
      for (const u of bounds(2)) at('box', u, -0.04, y0, 0.14, Math.max(0.5, hSpan - 0.6), 0.34, SILVER);
      for (const y of floorsY()) {
        if (y > y1 - 1.2) continue;
        const majorBand = Math.round((y - y0) / fl) % 5 === 0;
        at('box', l / 2, -0.04, y - 0.10, l + 0.14, majorBand ? 0.36 : 0.14, majorBand ? 0.52 : 0.30, majorBand ? SILVER : DARK);
      }
    }
    at('box', l / 2, -0.04, y1 - 0.95, l + 0.32, 0.95, 0.62, SILVER);
  } else if (fam === 'menteng_slab') {
    const hSpan = Math.max(1.0, y1 - y0);
    at('box', 0.55, -0.04, y0, 1.15, hSpan, 0.74, WHITE);
    at('box', l - 0.55, -0.04, y0, 1.15, hSpan, 0.74, WHITE);
    if (l >= 14) {
      at('box', l * 0.5, -0.04, y0, 1.35, hSpan - 0.4, 0.76, CHARC);
    }
    if (!hasTowerBay) {
      for (const u of bounds(2)) at('box', u, -0.04, y0, 0.28, Math.max(0.5, hSpan - 1.2), 0.52, WHITE);
      for (const y of floorsY()) {
        if (y > y1 - 1.2) continue;
        at('box', l / 2, -0.04, y - 0.10, l + 0.26, 0.22, 0.60, WHITE);
      }
    }
    for (const [u, ci] of cells) for (const [yc, j] of rows) {
      if ((ci % 2 === 0) && Math.abs(u - l * 0.5) > 1.2) {
        at('balc', u, -0.04, yc - wh / 2 - 0.26, cw * 0.92, 0.94, 0.88, [0.84, 0.87, 0.88]);
      }
    }
    // Open white concrete sky-lounge box-frame crown along upper edge (seated on parapet wall!)
    const crownH = Math.min(3.6, Math.max(2.2, fl * 0.95));
    const nPier = Math.max(3, Math.min(7, Math.round(l / 4.8)));
    for (let pi = 0; pi < nPier; pi++) {
      const pu = 0.55 + (l - 1.1) * (pi / Math.max(1, nPier - 1));
      at('box', pu, -0.04, y1, 0.52, crownH, 0.66, WHITE);
    }
    at('box', l / 2, -0.04, y1 + crownH - 0.48, l + 0.44, 0.52, 0.80, WHITE);
  } else if (fam === 'thamrin_court') {
    const hSpan = Math.max(1.0, y1 - y0);
    const colH = Math.max(0.5, hSpan - 1.25);
    if (!hasTowerBay) {
      for (const u of bounds(2)) at('box', u, -0.04, y0, 0.52, colH, 0.72, [0.90, 0.90, 0.87]);
      for (const y of floorsY()) {
        if (y > y1 - 1.35) continue;
        const rib = Math.round((y - y0) / fl) % 2 === 0;
        at('box', l / 2, -0.04, y - 0.14, l + (rib ? 0.44 : 0.22), rib ? 0.30 : 0.20, rib ? 0.96 : 0.50, [0.90, 0.90, 0.87]);
      }
    }
    for (const [u, ci] of cells) for (const [yc, j] of rows) {
      if (ci % 3 !== 1) {
        at('balc', u, -0.04, yc - wh / 2 - 0.28, cw * 0.92, 0.96, 1.05, [0.76, 0.78, 0.76]);
        if (hs(ci * 7.3 + j * 1.9) < 0.18) at('box', u - cw * 0.25, 0.62, yc - wh / 2 - 0.12, cw * 0.36, 0.34, 0.28, LEAF);
      } else {
        at('grille', u, 0.02, yc - wh / 2 - 0.10, cw * 0.48, wh * 0.68, 1, [0.28, 0.44, 0.38]);
        if (hs(ci * 3.7 + j) < 0.32) at('ac', u + cw * 0.24, -0.02, yc - wh / 2 - 0.14, 1, 1, 1, WHITE);
      }
    }
    at('box', l / 2, -0.04, y1 - 1.15, l + 0.54, 1.15, 0.84, [0.90, 0.90, 0.87]);
    at('corn', l / 2, 0.42, y1 - 0.02, l + 0.62, 0.75, 0.75, WHITE);
  } else if (fam === 'cosmo_mixed') {
    const hSpan = Math.max(1.0, y1 - y0);
    const coreCol = hs(196) < 0.52 ? TEAL_CORE : ESPRESSO;
    if (l >= 10) {
      const coreU = l * (hs(197) < 0.5 ? 0.22 : 0.78);
      at('box', coreU, -0.04, y0, Math.min(3.8, l * 0.24), hSpan + 1.45, 0.85, coreCol);
    }
    if (l >= 12 && H >= 32) {
      at('col', l - 0.85, 0.0, y0, 1.65, hSpan - 0.6, 1.65, WHITE);
    }
    if (!hasTowerBay) {
      for (const u of bounds(2)) at('box', u, -0.04, y0, 0.42, Math.max(0.5, hSpan - 1.1), 0.60, [0.85, 0.82, 0.77]);
      for (const y of floorsY()) {
        if (y > y1 - 1.2) continue;
        at('box', l / 2, -0.04, y - 0.12, l + 0.24, 0.24, 0.52, [0.85, 0.82, 0.77]);
      }
    }
    for (const [u, ci] of cells) for (const [yc, j] of rows) {
      if (ci % 2 === 0) {
        at('balc', u, -0.04, yc - wh / 2 - 0.28, cw * 0.90, 0.94, 0.98, CHARC);
      } else {
        at('grille', u, 0.02, yc - wh / 2 - 0.10, cw * 0.52, wh * 0.65, 1, coreCol);
        if (hs(ci * 5 + j) < 0.26) at('ac', u + cw * 0.26, -0.02, yc - wh / 2 - 0.14, 1, 1, 1, WHITE);
      }
    }
    // Structurally braced cantilevered steel trellis crown on roof parapet edge (Cosmo Terrace!)
    at('box', l / 2, -0.04, y1 - 1.05, l + 0.42, 1.05, 0.72, coreCol);
    if (l >= 10) {
      const trW = l * 0.82;
      at('trellis', l / 2, -0.04, y1 + 0.05, trW, 0.78, 1.49, CHARC);
      if (sink && ef) {
        emitTrellisBrackets(sink, ef, l * 0.5 - trW * 0.5, l * 0.5 + trW * 0.5, y1 + 0.08, 1.45, CHARC, 0.45);
      } else {
        for (const sd of [-1, 1]) {
          at('box', l * 0.5 + sd * (trW * 0.44), -0.04, y1 - 0.55, 0.18, 0.62, 0.88, CHARC);
        }
      }
    }
  } else if (fam === 'trop_bio') {
    const colH = Math.max(0.5, y1 - y0 - 1.54);
    if (!hasTowerBay) {
      for (const u of bounds(2)) at('box', u, -0.04, y0, 0.44, colH, 0.64, TRAV);
    }
    for (const y of floorsY()) {
      if (y > y1 - 1.65) continue;
      const flIdx = Math.round((y - y0) / fl);
      if (flIdx > 0 && flIdx % 3 === 0) {
        at('box', l / 2, -0.04, y - 0.18, l + 0.48, 0.36, 1.26, TRAV);
        at('box', l / 2, 0.70, y + 0.18, l * 0.92, 0.42, 0.42, LEAF);
      } else if (!hasTowerBay) {
        at('box', l / 2, -0.04, y - 0.10, l + 0.18, 0.20, 0.44, conc);
      }
    }
    for (const [u, ci] of cells) for (const [yc, j] of rows) {
      if ((ci + Math.floor(j / 2)) % 2 === 0) {
        at('balc', u, -0.04, yc - wh / 2 - 0.3, cw * 0.96, 1, 1.16, WHITE);
        at('box', u, -0.04, yc + wh / 2 + 0.18, cw * 0.98, 0.22, 1.26, TRAV);
      } else {
        at('box', u + cw * 0.36, -0.04, yc - wh / 2 - 0.25, 0.18, fl * 0.92, 0.48, TEAK);
        if (hs(ci * 4 + j) < 0.14) at('ac', u - cw * 0.24, -0.02, yc - wh / 2 - 0.15, 1, 1, 1, WHITE);
      }
    }
    at('box', l / 2, -0.04, y1 - 1.52, l + 0.36, 0.15, 0.60, TEAK);
    at('box', l / 2, -0.04, y1 - 1.35, l + 0.50, 1.35, 0.72, TRAV);
  } else if (fam === 'medit') {
    const colH = Math.max(0.5, y1 - y0 - 1.18);
    if (!hasTowerBay) {
      for (const u of bounds(2)) at('box', u, -0.04, y0, 0.52, colH, 0.62, IVORY);
    }
    for (const y of floorsY()) {
      if (y > y1 - 1.35) continue;
      const band = Math.round((y - y0) / fl) % 5 === 0;
      if (band || !hasTowerBay) {
        at('box', l / 2, -0.04, y - 0.14, l + (band ? 0.50 : 0.24), band ? 0.38 : 0.22, band ? 0.86 : 0.46, IVORY);
      }
      if (band) at('corn', l / 2, 0.40, y + 0.24, l + 0.55, 0.78, 0.78, IVORY);
    }
    for (const [u, ci] of cells) for (const [yc, j] of rows) {
      if (ci % 2 === 0 || hs(ci * 2.1 + 3) < 0.62) at('balc', u, -0.04, yc - wh / 2 - 0.3, cw * 0.90, 1, 1.02, BRONZ);
      else if (hs(ci * 3 + j) < 0.22) at('ac', u + cw * 0.26, -0.02, yc - wh / 2 - 0.14, 1, 1, 1, WHITE);
    }
    frames();
    at('box', l / 2, -0.04, y1 - 1.15, l + 0.48, 1.15, 0.72, IVORY);
    at('corn', l / 2, 0.28, y1 - 0.02, l + 0.58, 0.88, 0.88, IVORY);
  } else if (fam === 'rusunami') {
    const RUSUN_SPINE = [[0.78, 0.36, 0.22], [0.16, 0.46, 0.62], [0.22, 0.54, 0.36], [0.84, 0.60, 0.16]];
    const spineC = RUSUN_SPINE[Math.floor(hs(92) * RUSUN_SPINE.length)];
    const hSpan = Math.max(1.0, y1 - y0);
    if (l >= 9) {
      const spU = l * (hs(93) < 0.5 ? 0.16 : 0.84);
      at('box', spU, -0.04, y0, Math.min(3.2, l * 0.20), hSpan + 0.8, 0.63, spineC);
      at('grille', spU, 0.56, y0 + 1.2, Math.min(2.2, l * 0.14), Math.max(1.0, hSpan - 2.2), 1, WHITE);
    }
    for (const y of floorsY()) {
      if (y > y1 - 1.1) continue;
      at('box', l / 2, -0.04, y - 0.10, l + 0.24, 0.22, 0.84, conc);
      at('box', l / 2, 0.70, y + 0.12, l + 0.20, 0.84, 0.10, spineC);
    }
    for (const [u, ci] of cells) for (const [yc, j] of rows) {
      const q = hs(ci * 5.1 + j * 2.7);
      if (q < 0.36) at('cloth', u, 0.52, yc - wh * 0.45, Math.min(cw * 0.72, 2.2), 0.9, 1, [1, 1, 1]);
      if (q > 0.62) at('ac', u + cw * 0.28, -0.02, yc - wh * 0.42, 1, 1, 1, WHITE);
    }
    at('box', l / 2, -0.04, y1 - 0.95, l + 0.36, 0.95, 0.64, spineC);
  } else {
    const URB_ACC = [[0.32, 0.50, 0.41], [0.76, 0.40, 0.28], [0.22, 0.42, 0.56], [0.80, 0.62, 0.24]];
    const accC = URB_ACC[Math.floor(hs(86) * URB_ACC.length)];
    const balCol = ci => hs(ci * 1.7 + 9) < 0.56;
    let bIdx = 0;
    const colH = Math.max(0.5, y1 - y0 - 1.18);
    if (!hasTowerBay) {
      for (const u of bounds(2)) at('box', u, -0.04, y0, 0.46, colH, 0.64, (bIdx++ % 3 === 0) ? accC : conc);
      for (const y of floorsY()) if (y <= y1 - 1.35) at('box', l / 2, -0.04, y - 0.12, l + 0.22, 0.24, 0.46, conc);
    }
    for (const [u, ci] of cells) for (const [yc, j] of rows) {
      if (balCol(ci)) at('balc', u, -0.04, yc - wh / 2 - 0.3, cw * 0.92, 1, 1, conc);
      else {
        at('grille', u, 0.02, yc - wh / 2 - 0.1, cw * 0.55, wh * 0.72, 1, DARK);
        if (hs(ci * 4 + j) < 0.28) at('ac', u + cw * 0.28, -0.02, yc - wh / 2 - 0.15, 1, 1, 1, WHITE);
      }
    }
    frames(ci => balCol(ci));
    at('box', l / 2, -0.04, y1 - 1.15, l + 0.42, 1.15, 0.72, accC);
  }

  return fam;
}

/**
 * Find a strictly in-bounds, collision-free slot in `[0.35 .. l - 0.35]` for a full
 * `buildParkingGateAssembly` (median island + car lane + optional motorcycle lane).
 */
function findFreeParkingGateSlot(ledger, ef, l, gateO, laneWidth, hasMotoLane, preferLeft = true) {
  const candidates = [];
  if (preferLeft) {
    for (let u = 2.6; u <= l - 2.6; u += 0.9) candidates.push(u);
  } else {
    for (let u = l - 2.6; u >= 2.6; u -= 0.9) candidates.push(u);
  }
  const negSpan = hasMotoLane ? 2.05 : 0.72;
  const posSpan = 0.68 + laneWidth + 0.25;
  for (let i = 0; i < candidates.length; i++) {
    const uEdge = candidates[i];
    const uEf = ef.uOf(uEdge);
    const e0 = uEdgeFromEf(ef, uEf - negSpan);
    const e1 = uEdgeFromEf(ef, uEf + posSpan);
    const uMin = Math.min(e0, e1);
    const uMax = Math.max(e0, e1);
    if (uMin < 0.35 || uMax > l - 0.35) continue;
    if (ledger.isFree(uMin, uMax, gateO - 1.85, gateO + 1.85, 0.18)) {
      return { uEdge, uEf, uMin, uMax };
    }
  }
  return null;
}

/**
 * Living Jakarta Apartment Compound Site Infrastructure:
 * Pos Satpam, Parking Entry Gate (car + moto ticket machines + boom barriers + polisi tidur + gantry),
 * Perimeter Fence Wall w/ Piers & Coping, standalone Bilik ATM, Covered Moto Shelter, and grounded Pylon.
 */
function emitApartmentGroundSite({ fam, H, l, m, cw, canD, apronD, ef, sink, ledger, hs, DARK, WHITE, ctx, frame, ang, P }) {
  const IVORY = [0.86, 0.81, 0.72], CHAMP = [0.78, 0.70, 0.54];
  const isRusun = fam === 'rusunami' || fam === 'urban_mid';
  const trimCol = fam === 'casa_glass' ? CHAMP : fam === 'medit' ? [0.58, 0.44, 0.26] : [0.14, 0.42, 0.48];

  // 1) Parking Entry Gate Assembly (Pos Parkir + Mesin Karcis Mobil/Motor + Palang Parkir + Polisi Tidur + Gantry)
  if (apronD >= 4.4 && l >= 17.5 && !ledger.hasKind('parking_gate')) {
    const laneW = Math.min(3.2, Math.max(2.7, l * 0.13));
    const hasMoto = l >= 20;
    const gateO = Math.min(apronD - 1.95, Math.max(2.25, apronD * 0.52));
    const slot = findFreeParkingGateSlot(ledger, ef, l, gateO, laneW, hasMoto, true);
    if (slot && ledger.tryReserve(slot.uMin, slot.uMax, gateO - 1.85, gateO + 1.85, 'parking_gate', 0.12)) {
      buildParkingGateAssembly(sink, ef, {
        u: slot.uEf,
        o: gateO,
        laneWidth: laneW,
        hasMotoLane: hasMoto,
        hasBooth: true,
        hasHeightGantry: H >= 24 && !isRusun,
        accentCol: fam === 'casa_glass' ? [0.16, 0.34, 0.56] : [0.12, 0.42, 0.78],
        minZ: 0.58,
      });
    }
  }

  // 2) Grounded Pos Satpam / Security Guardhouse Sub-Building
  if (apronD >= 3.6 && l >= 13.5 && !ledger.hasKind('guardhouse')) {
    const guardO = Math.min(apronD - 1.45, Math.max(1.85, apronD * 0.52));
    let guardU = ledger.findFreeSlotU(3.1, guardO - 1.35, guardO + 1.35, 0.4, Math.max(0.4, m - cw * 0.5), 0.7, 0.15);
    if (guardU === null) {
      guardU = ledger.findFreeSlotU(3.1, guardO - 1.35, guardO + 1.35, Math.min(l - 0.4, m + cw * 0.5), l - 0.4, 0.7, 0.15);
    }
    if (guardU !== null && ledger.tryReserve(guardU - 1.55, guardU + 1.55, guardO - 1.35, guardO + 1.35, 'guardhouse', 0.10)) {
      buildGuardhousePost(sink, ef, {
        u: ef.uOf(guardU),
        o: guardO,
        w: 2.15,
        d: 1.95,
        h: 2.65,
        wallCol: fam === 'medit' ? IVORY : WHITE,
        roofCol: DARK,
        trimCol,
        minZ: 0.58,
      });
    }
  }

  // 3) Standalone Glass Bilik ATM Cubicle tucked along building flank on larger compounds
  if (apronD >= 3.2 && l >= 16 && !ledger.hasKind('atm_shelter')) {
    const atmO = 1.15;
    let atmU = ledger.findFreeSlotU(1.9, 0.15, 2.15, Math.min(l - 0.5, m + cw * 0.52), l - 0.5, 0.7, 0.15);
    if (atmU === null) {
      atmU = ledger.findFreeSlotU(1.9, 0.15, 2.15, 0.5, Math.max(0.5, m - cw * 0.52), 0.7, 0.15);
    }
    if (atmU !== null && ledger.tryReserve(atmU - 0.95, atmU + 0.95, 0.15, 2.15, 'atm_shelter', 0.10)) {
      buildAtmShelter(sink, ef, {
        u: ef.uOf(atmU),
        o: atmO,
        bankCol: hs(641) < 0.5 ? [0.00, 0.32, 0.61] : [0.00, 0.24, 0.48],
        minZ: 0.68,
      });
    }
  }

  // 4) Covered Steel Spandek Motorcycle Shelter Bay (Rusunami & spacious apartment compounds!)
  if (apronD >= 4.2 && l >= 19 && (isRusun || l >= 24) && !ledger.hasKind('moto_shelter')) {
    const shW = Math.min(5.2, Math.max(3.8, l * 0.18));
    const motoO = Math.min(apronD - 1.45, Math.max(2.45, apronD * 0.54));
    let motoU = ledger.findFreeSlotU(shW + 0.3, motoO - 1.25, motoO + 1.30, Math.min(l - 0.5, m + cw * 0.52), l - 0.5, 0.75, 0.16);
    if (motoU === null) {
      motoU = ledger.findFreeSlotU(shW + 0.3, motoO - 1.25, motoO + 1.30, 0.5, Math.max(0.5, m - cw * 0.52), 0.75, 0.16);
    }
    if (motoU !== null && ledger.tryReserve(motoU - shW * 0.5 - 0.15, motoU + shW * 0.5 + 0.15, motoO - 1.25, motoO + 1.30, 'moto_shelter', 0.10)) {
      buildMotoShelterBay(sink, ef, {
        uCenter: ef.uOf(motoU),
        o: motoO,
        width: shW,
        depth: 2.2,
        h: 2.38,
        minZ: 0.64,
      });
    }
  }

  // 5) Grounded Residential Monument Pylon in free outer street-edge corner
  if (apronD >= 3.2 && l >= 14 && !ledger.hasKind('pylon')) {
    const pyO = Math.min(apronD - 0.85, Math.max(2.4, canD + 0.4));
    let pyU = ledger.findFreeSlotU(1.6, pyO - 0.55, pyO + 0.55, Math.min(l - 0.6, m + cw * 0.52), l - 0.6, 0.7, 0.15);
    if (pyU === null) {
      pyU = ledger.findFreeSlotU(1.6, pyO - 0.55, pyO + 0.55, 0.6, Math.max(0.6, m - cw * 0.52), 0.7, 0.15);
    }
    if (pyU !== null && ledger.tryReserve(pyU - 0.85, pyU + 0.85, pyO - 0.55, pyO + 0.55, 'pylon', 0.10)) {
      buildGroundedPylon(sink, ef, {
        u: ef.uOf(pyU),
        o: pyO,
        height: Math.min(4.2, 3.2 + (H > 28 ? 0.8 : 0)),
        style: 'twin_monolith',
        poleCol: fam === 'casa_glass' ? [0.22, 0.25, 0.30] : trimCol,
        accentCol: CHAMP,
        cabinetCol: WHITE,
        boxW: 1.35,
        boxH: 0.96,
        boxD: 0.22,
        minZ: 0.55,
      });
    }
  }

  // 6) Perimeter Fence Wall w/ Piers & Coping (or Bollard Run on glass towers) along free frontage flanks
  if (apronD >= 3.4 && l >= 13) {
    const wallO = apronD - 0.36;
    const wallKind = fam === 'casa_glass' ? 'bollard_run' : 'fence_wall';
    const wings = [
      [0.35, Math.max(0.35, m - Math.max(3.6, cw * 0.42))],
      [Math.min(l - 0.35, m + Math.max(3.6, cw * 0.42)), l - 0.35],
    ];
    for (const [w0, w1] of wings) {
      if (w1 - w0 < 2.2) continue;
      // Carve out any segment overlapping parking_gate / guardhouse / pylon along the perimeter edge
      let segStart = null;
      const step = 0.6;
      const flushSeg = (s0, s1) => {
        if (s1 - s0 < 1.8) return;
        const eA = ef.uOf(s0), eB = ef.uOf(s1);
        if (ledger.tryReserve(s0, s1, wallO - 0.25, wallO + 0.25, 'perimeter_wall', 0.05)) {
          buildPerimeterWallAndDivider(sink, ef, {
            u0: Math.min(eA, eB),
            u1: Math.max(eA, eB),
            o: wallO,
            kind: wallKind,
            wallH: isRusun ? 1.45 : 1.62,
            pierStep: 3.0,
            wallCol: fam === 'medit' ? IVORY : [0.84, 0.82, 0.78],
            ironCol: DARK,
            minZ: 0.62,
          });
        }
      };
      for (let u = w0; u <= w1; u += step) {
        const free = ledger.isFree(u, Math.min(w1, u + step), wallO - 0.45, wallO + 0.45, 0.12);
        if (free) {
          if (segStart === null) segStart = u;
        } else if (segStart !== null) {
          flushSeg(segStart, u);
          segStart = null;
        }
      }
      if (segStart !== null) flushSeg(segStart, w1);
    }
  }

  // Register entire apartment compound forecourt in street-furniture sterile exclusion list!
  if (ctx) {
    const [cx, cz] = P(l * 0.5, apronD * 0.5);
    registerParcelExclusion(ctx, cx, cz, l * 0.5, apronD * 0.5, frame ? frame.ang : ang, 'apartment_compound');
  }
}

/**
 * Emit dedicated Jakarta Apartment Drop-Off & Living Compound Ecosystem:
 * grounded porte-cochere + Pos Satpam + Parking Gate (boom barrier + car/moto ticket machines) +
 * Perimeter Fence Wall + Bilik ATM + Covered Moto Shelter + grounded Pylon + Flagpole Courtyard!
 */
export function emitApartmentEntrance(p) {
  const { r, H, mh, longest, hs, roadNear, add, DARK, WHITE, frame = null, bld = null, ctx = null } = p;
  /* STRICT GROUND-LEVEL INVARIANT: towers sitting atop a separate OSM podium (mh > 0.5) NEVER spawn floating street porte-cocheres or boom gates! */
  if (!longest || longest.l <= 9 || mh > 0.5) return;
  const { l, at, P, ang } = longest;
  const m = l * 0.5;
  const fam = resolveAptFamily(r, H, hs);
  const [mX, mZ] = P(m, 0.5);
  const rClr = frame ? frame.frontClearM : (roadNear ? roadNear(mX, mZ, 16) : 4.5);
  const apronD = Math.min(11.5, Math.max(0, rClr - 0.48));
  const canD = Math.min(4.6, Math.max(2.2, rClr - 1.2));
  const TEAK = [0.46, 0.30, 0.18], CHAMP = [0.78, 0.70, 0.54], STONE = [0.24, 0.25, 0.27];

  const ledger = frame
    ? (frame.ledger || (frame.ledger = new ParcelOccupancyLedger(frame.l, frame.frontClearM)))
    : new ParcelOccupancyLedger(l, rClr);

  const cw = Math.min(13.5, l * 0.48);
  const canCol = fam === 'casa_glass' ? [0.74, 0.77, 0.81] : fam === 'medit' ? [0.86, 0.81, 0.72] : DARK;
  const colC = fam === 'menteng_slab' || fam === 'thamrin_court' ? WHITE : STONE;
  const sink = bld ? makeProceduralSink(bld) : null;
  const ef = sink ? edgeToFrame(frame || longest, mh) : null;

  // Priority reservation for lobby porte-cochere & central drop-off drive corridor
  ledger.reserveForce(m - cw * 0.52, m + cw * 0.52, 0, Math.min(apronD, canD + 0.55), 'canopy');
  ledger.reserveForce(m - Math.max(3.2, cw * 0.36), m + Math.max(3.2, cw * 0.36), 0, Math.max(canD + 0.6, apronD), 'entry_corridor');

  if (sink && ef) {
    // Grounded threshold arrival plinth embedded to -0.15 m + -0.06 m into host wall!
    const uMidEf = ef.uOf(m);
    const [ax, az] = ef.P(uMidEf, canD * 0.5);
    const plGeo = localBox(cw + 1.4, 0.22 - PLINTH_EMBED_Y, canD + 0.66, uMidEf, (0.22 + PLINTH_EMBED_Y) * 0.5, (canD + 0.60) * 0.5 - 0.06, 0, 0, 0, [0.46, 0.46, 0.45]);
    sink.emit('conc', ef.toWorldGeo(plGeo), [ax, mh + 0.1, az], { minZ: 0.55, matRole: MAT_ROLE.CONCRETE });

    // Tectonic load-bearing porte-cochere with grounded -0.15 m column pedestals, capitals & wall transfer beams!
    buildAnchoredCanopy(sink, ef, {
      uCenter: uMidEf,
      width: cw,
      ySoffit: 4.32,
      fasciaH: 0.56,
      depth: canD,
      support: 'columns',
      fasciaCol: canCol,
      soffitCol: TEAK,
      steelCol: colC,
      plinthCol: STONE,
      minZ: 0.48,
    });
  } else {
    // Fallback if called without CellGeometryBuilder (embedded -0.04 m into wall, zero air gap)
    at('box', m, -0.04, mh, cw + 1.4, 0.22, canD + 0.64, [0.46, 0.46, 0.45]);
    at('box', m, -0.04, mh + 4.42, cw + 0.32, 0.44, canD + 0.16, canCol);
    at('box', m, -0.04, mh + 4.86, cw + 0.48, 0.10, canD + 0.28, [0.76, 0.77, 0.79]);
    at('box', m, -0.02, mh + 4.32, cw - 0.35, 0.10, canD - 0.15, TEAK);
    for (const s of [-1, 1]) {
      const uP = m + s * (cw * 0.44);
      at('box', uP, canD - 0.44, mh + 0.20, 0.78, 0.48, 0.78, STONE);
      at('box', uP, canD - 0.44, mh + 0.66, 0.48, 3.48, 0.48, colC);
      at('box', uP, canD - 0.44, mh + 4.14, 0.72, 0.28, 0.72, canCol);
      at('box', uP, -0.04, mh + 4.16, 0.42, 0.28, canD - 0.14, canCol);
    }
  }

  // Glowing glass lobby doors flush into host wall under porte-cochere
  at('winShop', m, -0.01, mh + 0.22, Math.min(cw * 0.72, 7.2), 4.02, 1, [1.0, 0.84, 0.58]);

  // Flanking tropical square fan-palm planters (checked against ledger!)
  if (rClr > 2.2) {
    const potO = Math.min(canD * 0.65, rClr - 0.95);
    for (const s of [-1, 1]) {
      const potU = m + s * (cw * 0.52 + 0.75);
      if (potU > 0.8 && potU < l - 0.8 && ledger.tryReserve(potU - 0.55, potU + 0.55, potO - 0.55, potO + 0.55, 'planter', 0.08)) {
        const [px, pz] = P(potU, potO);
        add('palmPot', px, mh, pz, ang, 1.05, 1.15, 1.05, [1, 1, 1]);
      }
    }
  }

  // Upgrade apartment compound site with real Jakarta security, parking gate, ATM, moto shelter & perimeter fence!
  if (sink && ef && apronD >= 3.2) {
    emitApartmentGroundSite({ fam, H, l, m, cw, canD, apronD, ef, sink, ledger, hs, DARK, WHITE, ctx, frame, ang, P });
  } else if (rClr > 4.2 && l >= 14) {
    // Legacy fallback when `bld` is unavailable
    const [gx, gz] = P(m - cw * 0.5 - 1.6, Math.min(3.2, rClr - 1.3));
    add('boomGate', gx, mh, gz, ang, 0.92, 0.92, 0.92, [0.94, 0.62, 0.12]);
    const [tx, tz] = P(m + cw * 0.5 + 1.8, Math.min(3.0, rClr - 1.2));
    add('pylon', tx, mh, tz, ang, 0.82, 3.6, 0.82, fam === 'casa_glass' ? CHAMP : [0.16, 0.42, 0.46]);
  }

  // Thamrin Residence & Menteng Park signature: Indonesian Merah-Putih Flagpole + Reflecting Basin (only if spacious setback beyond canopy!)
  if ((fam === 'thamrin_court' || fam === 'menteng_slab') && apronD > canD + 2.8 && l >= 15) {
    const fO = Math.min(apronD - 1.65, canD + 1.55);
    const ignoreCorridor = new Set(['entry_corridor']);
    if (ledger.tryReserve(m - 2.3, m + 2.3, fO - 1.45, fO + 1.45, 'fountain', 0.10, ignoreCorridor)) {
      const [fx, fz] = P(m, fO);
      add('rbox', fx, mh, fz, ang, 4.4, 0.24, 2.8, [0.76, 0.52, 0.28]);
      add('rbox', fx, mh + 0.24, fz, ang, 3.4, 0.14, 2.0, [0.12, 0.44, 0.56]);
      add('flagPole', fx, mh + 0.25, fz, ang, 10.2, 10.2, 10.2, [1, 1, 1]);
    }
  }

  // Layer 4 + 5 + 6 stamped granite drop-off / Rusunami moto court parcel surface & markings (after priority ledger reservations!)
  if (frame && bld) {
    emitApartmentParcel(frame, { fam, hs, l, canD }, bld);
  }
}

/**
 * Emit photo-accurate Apartment Rooftop Crowns & Sky-Amenities using wall-aligned `dominantWallAngle`
 * and strictly contained `safeRoofBox(ring, { margin: 1.8, holes })` (ZERO PCA OBB overhang!).
 */
export function emitApartmentRooftop(p) {
  const {
    r, H, At, top = null, holes = null, coreBox = null,
    placedHeli, pick, fitRect, claimRect = null, add, hs, DARK,
  } = p;
  const fam = resolveAptFamily(r, H, hs);

  const roofAng = p.ang ?? (top ? dominantWallAngle(top) : (p.oa !== undefined ? -p.oa : 0));
  const oa = p.oa ?? -roofAng;
  const ca = p.ca ?? Math.cos(oa);
  const sa = p.sa ?? Math.sin(oa);
  const uLen = p.uLen ?? (coreBox ? coreBox.pw + 3.6 : 12);
  const vLen = p.vLen ?? (coreBox ? coreBox.pd + 3.6 : 10);

  /* 1) Slanted Architectural Crown (Casa Domaine beveled glass & Green Central diagonal mechanical roof!) */
  if ((fam === 'casa_glass' || fam === 'cosmo_mixed') && H >= 28 && At >= 115 && !placedHeli) {
    const wBox = top
      ? safeRoofBox(top, { maxW: Math.min(18, uLen * 0.62), maxD: Math.min(11, vLen * 0.54), minW: 4.4, minD: 3.4, margin: 1.8, holes })
      : coreBox;
    if (wBox && (!fitRect || fitRect(wBox.cx, wBox.cz, wBox.pw * 0.5, wBox.pd * 0.5, false))) {
      const wH = Math.min(6.4, Math.max(3.2, H * 0.068));
      const crownCol = fam === 'casa_glass' ? [0.56, 0.72, 0.82] : [0.52, 0.56, 0.60];
      add('wedge', wBox.cx, H, wBox.cz, -wBox.ang, wBox.pw, wH, wBox.pd, crownCol);
      claimRect?.(wBox.cx, wBox.cz, wBox.pw * 0.5, wBox.pd * 0.5);
    }
  }

  /* 2) Sky-Pool Turquoise + Orange Timber Deck + Flanking Palm Pots (strictly >= 1.8 m inside parapet!) */
  if (At >= 120 && !placedHeli && (H <= 25 || fam === 'menteng_slab' || fam === 'thamrin_court' || fam === 'casa_glass' || fam === 'cosmo_mixed') && hs(112) < 0.82) {
    const pBox = top
      ? safeRoofBox(top, { maxW: 15.0, maxD: 8.0, minW: 7.1, minD: 4.8, margin: 1.8, holes })
      : null;
    let px = 0, pz = 0, pw = 0, pd = 0, pOa = oa, pCa = ca, pSa = sa, ok = false;
    if (pBox && (!fitRect || fitRect(pBox.cx, pBox.cz, pBox.pw * 0.5, pBox.pd * 0.5, true))) {
      px = pBox.cx; pz = pBox.cz;
      pw = Math.max(5.5, pBox.pw - 1.6);
      pd = Math.max(3.2, pBox.pd - 1.6);
      pOa = -pBox.ang; pCa = Math.cos(pOa); pSa = Math.sin(pOa);
      claimRect?.(px, pz, pBox.pw * 0.5, pBox.pd * 0.5);
      ok = true;
    } else if (pick) {
      pw = Math.min(13.5, Math.max(5.5, uLen * 0.42));
      pd = Math.min(6.4, Math.max(3.2, vLen * 0.32));
      const pp = pick(114, (pw + 1.6) * 0.5, (pd + 1.6) * 0.5, true);
      if (pp) { px = pp[0]; pz = pp[1]; ok = true; }
    }
    if (ok) {
      add('rbox', px, H, pz, pOa, pw + 1.6, 0.24, pd + 1.6, [0.76, 0.52, 0.26]); // warm orange timber deck
      add('rbox', px, H + 0.24, pz, pOa, pw + 0.4, 0.14, pd + 0.4, [0.88, 0.86, 0.82]); // stone coping
      add('rbox', px, H + 0.30, pz, pOa, pw - 0.2, 0.12, pd - 0.2, [0.14, 0.68, 0.82]); // bright turquoise pool
      for (const sd of [-1, 1]) {
        const lx = sd * (pw * 0.5 + 0.45);
        add('palmPot', px + pCa * lx, H + 0.24, pz - pSa * lx, pOa, 0.88, 0.96, 0.88, [1, 1, 1]);
      }
      return true;
    }
  }

  /* 3) Biophilic Sky-Garden Pergola & Green Planter Beds (wall-aligned & strictly >= 1.8 m inside parapet!) */
  if (At >= 100 && fam === 'trop_bio') {
    const gBox = top
      ? safeRoofBox(top, { maxW: 8.3, maxD: 5.4, minW: 4.8, minD: 3.6, margin: 1.8, holes })
      : null;
    let px = 0, pz = 0, pw = 0, pd = 0, gOa = oa, gCa = ca, gSa = sa, ok = false;
    if (gBox && (!fitRect || fitRect(gBox.cx, gBox.cz, gBox.pw * 0.5, gBox.pd * 0.5, true))) {
      px = gBox.cx; pz = gBox.cz;
      pw = Math.max(4.0, gBox.pw - 0.8);
      pd = Math.max(2.8, gBox.pd - 0.8);
      gOa = -gBox.ang; gCa = Math.cos(gOa); gSa = Math.sin(gOa);
      claimRect?.(px, pz, gBox.pw * 0.5, gBox.pd * 0.5);
      ok = true;
    } else if (pick) {
      pw = Math.min(7.5, Math.max(4.0, uLen * 0.34));
      pd = Math.min(4.6, Math.max(2.8, vLen * 0.30));
      const pp = pick(118, (pw + 0.8) * 0.5, (pd + 0.8) * 0.5, true);
      if (pp) { px = pp[0]; pz = pp[1]; ok = true; }
    }
    if (ok) {
      add('rbox', px, H, pz, gOa, pw + 0.8, 0.22, pd + 0.8, [0.56, 0.40, 0.24]);
      add('trellis', px - gSa * (pd * 0.5 + 0.2), H + 2.55, pz - gCa * (pd * 0.5 + 0.2), gOa, pw + 0.4, 0.20, pd + 0.4, [0.46, 0.30, 0.18]);
      for (const [lu, lv] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const lx = lu * (pw / 2 - 0.12), lz = lv * (pd / 2 - 0.12);
        add('col', px + gCa * lx + gSa * lz, H + 0.22, pz - gSa * lx + gCa * lz, 0, 0.16, 2.34, 0.16, DARK);
      }
      if (pick) {
        for (let g = 0; g < 3; g++) {
          const gp = pick(122 + g * 3, 1.1, 0.6, true);
          if (gp) add('rbox', gp[0], H, gp[1], gOa, 2.1, 0.42, 1.0, [0.22, 0.48, 0.22]);
        }
      }
      return true;
    }
  }

  return false;
}
