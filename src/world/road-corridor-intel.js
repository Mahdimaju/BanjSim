/**
 * Road Network Intelligence & Parallel-Corridor Geometry Engine (Pure ES Module).
 *
 * Single source of truth for:
 *   1. Grade-separated ground carriageway envelopes (at-grade y < 2.2 m vs elevated flyovers).
 *   2. Exact segment signed-distance queries & oriented footprint carriageway checks.
 *   3. Automatic OSM-derived parallel-corridor median / separator ribbon extraction
 *      (Tol Dalam Kota center median, toll-to-busway & toll-to-arterial separators).
 *   4. Automatic outer curbside / bike-lane / busway-MCB / verge ribbon extraction.
 *   5. Width-driven Jakarta highway typology & canopy-overhang constraints.
 *   6. Road-safe structural pier solver for JPOs & gantries.
 *
 * Zero Three.js dependency so Node unit tests verify all invariants directly against
 * real OpenStreetMap geometry (`public/data/jakpus.json.gz`).
 */

export const DRIVE_ROAD_RE = /^(motorway|motorway_link|trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|residential|unclassified|living_street|service|busway)$/;
export const HIGHWAY_CORRIDOR_RE = /^(motorway|motorway_link|busway)$/;
export const ARTERIAL_CORRIDOR_RE = /^(motorway|motorway_link|trunk|trunk_link|busway)$/;

const CELL_SZ = 32;
const packCell = (gx, gz) => ((gx + 8192) << 15) | (gz + 8192);

function pointToSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  let t = 0;
  if (l2 > 1e-9) {
    t = ((px - ax) * dx + (pz - az) * dz) / l2;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
  }
  const qx = ax + dx * t;
  const qz = az + dz * t;
  const rx = px - qx;
  const rz = pz - qz;
  const len = Math.sqrt(l2) || 1;
  return {
    d2: rx * rx + rz * rz,
    t,
    qx,
    qz,
    tx: dx / len,
    tz: dz / len,
  };
}

function buildCumLen(pts) {
  const cum = new Float64Array(pts.length);
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    cum[i] = acc;
  }
  return cum;
}

export function samplePolylineAt(pts, cumLen, s) {
  const n = pts.length;
  if (n < 2) return null;
  const total = cumLen[n - 1];
  const sc = s <= 0 ? 0 : s >= total ? total : s;
  let lo = 0;
  let hi = n - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cumLen[mid] <= sc) lo = mid;
    else hi = mid - 1;
  }
  const segLen = cumLen[lo + 1] - cumLen[lo];
  const u = segLen > 1e-9 ? (sc - cumLen[lo]) / segLen : 0;
  const a = pts[lo];
  const b = pts[lo + 1];
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const inv = segLen > 1e-9 ? 1 / segLen : 1;
  return {
    x: a[0] + dx * u,
    z: a[1] + dz * u,
    tx: dx * inv,
    tz: dz * inv,
    s: sc,
  };
}

/**
 * Normalize either runtime `ctx.ROADS` entries (`{ r, pl, yfn }`) or raw decoded OSM
 * road records (`{ id, c, w, y, o, n, pts }`).
 */
export function normalizeRoadInput(roads) {
  const out = [];
  if (!Array.isArray(roads)) return out;
  for (let i = 0; i < roads.length; i++) {
    const item = roads[i];
    if (!item) continue;
    const r = item.r || item;
    const pts = (item.pl && item.pl.p) || item.pts || null;
    if (!pts || pts.length < 2) continue;
    const cls = r.c || '';
    const w = Number.isFinite(r.w) && r.w > 0 ? r.w : 6.0;
    const cumLen = buildCumLen(pts);
    const totalLen = cumLen[pts.length - 1];
    if (totalLen < 0.25) continue;
    out.push({
      id: r.id || `r_${i}`,
      c: cls,
      w,
      hw: w * 0.5,
      y: r.y || 0,
      bk: r.bk || '',
      o: r.o || 0,
      n: r.n || '',
      pts,
      cumLen,
      totalLen,
      yfn: typeof item.yfn === 'function' ? item.yfn : null,
      isDrive: DRIVE_ROAD_RE.test(cls),
      isHighway: HIGHWAY_CORRIDOR_RE.test(cls),
      isArterial: ARTERIAL_CORRIDOR_RE.test(cls),
    });
  }
  return out;
}

/**
 * Classify a Jakarta road median/separator purely from its verified clear width `clearW`
 * and functional corridor role (`toll_center` | `toll_separator` | `arterial_divider`).
 *
 * Verified against 2025 Google Maps Street View of Tol Dalam Kota (Cawang–Pluit) /
 * Jl. Letjen S. Parman:
 *   - Center median (`toll_center`): NEVER plants tall trees; narrow strip uses black-yellow
 *     kanstin + twin galvanized W-beam + cylindrical concrete/terracotta flowerpots with
 *     trimmed flowering Bougainvillea + tall double-arm solar PJU poles.
 *   - Side toll separators (`toll_separator`): Jersey only (<1.15m), curbed shrub berm
 *     (1.15..3.0m), or columnar palm / Glodokan Tiang berm (>=3.0m, ZERO wide Trembesi!).
 */
export function classifyMedianProfile(clearW, role = 'toll_separator') {
  if (!Number.isFinite(clearW) || clearW < 0.55) return 'none';
  if (clearW < 1.15) return 'jersey_only';
  if (role === 'toll_center') return 'toll_potted_median';
  if (role === 'arterial_divider') {
    return clearW < 2.2 ? 'curbed_shrub_berm' : 'columnar_palm_berm';
  }
  if (clearW < 3.0) return 'curbed_shrub_berm';
  if (clearW < 5.8) return 'columnar_palm_berm';
  return 'landscaped_island';
}

/**
 * Build a spatial-hashed ground carriageway index from `ctx.ROADS` or decoded OSM roads.
 */
export function createRoadCorridorIndex(roads, opts = {}) {
  const groundElevThreshold = opts.groundElevThreshold ?? 2.2;
  const normalized = normalizeRoadInput(roads);
  const byId = new Map();
  const grid = new Map();
  const groundSegments = [];
  const jpoSegments = [];

  for (let ri = 0; ri < normalized.length; ri++) {
    const rd = normalized[ri];
    if (rd.id) byId.set(rd.id, rd);

    const isJpoWay = rd.bk === 'jpo' || (rd.y > 0.6 && /^(footway|steps|pedestrian)$/.test(rd.c));
    if (isJpoWay) {
      const ptsJ = rd.pts;
      for (let j = 0; j < ptsJ.length - 1; j++) {
        const a = ptsJ[j], b = ptsJ[j + 1];
        const segL = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (segL < 0.2) continue;
        jpoSegments.push({ ax: a[0], az: a[1], bx: b[0], bz: b[1], len: segL, hw: Math.max(1.4, rd.hw), id: rd.id });
      }
    }

    const staticElevated = (rd.y > 0.6 && !rd.yfn) || rd.bk === 'fly' || rd.bk === 'tol_merak';
    if (staticElevated) continue;

    const pts = rd.pts;
    const cum = rd.cumLen;
    for (let j = 0; j < pts.length - 1; j++) {
      const a = pts[j];
      const b = pts[j + 1];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.05) continue;

      if (rd.yfn) {
        const yA = rd.yfn(cum[j]);
        const yB = rd.yfn(cum[j + 1]);
        const yM = rd.yfn((cum[j] + cum[j + 1]) * 0.5);
        if (Math.min(yA, yB, yM) >= groundElevThreshold) continue;
      }

      const seg = {
        ax: a[0],
        az: a[1],
        bx: b[0],
        bz: b[1],
        hw: rd.hw,
        id: rd.id,
        cls: rd.c,
        isDrive: rd.isDrive,
        isHighway: rd.isHighway,
        isArterial: rd.isArterial,
      };
      groundSegments.push(seg);

      const pad = rd.hw + 2.0;
      const gx0 = Math.floor((Math.min(a[0], b[0]) - pad) / CELL_SZ);
      const gx1 = Math.floor((Math.max(a[0], b[0]) + pad) / CELL_SZ);
      const gz0 = Math.floor((Math.min(a[1], b[1]) - pad) / CELL_SZ);
      const gz1 = Math.floor((Math.max(a[1], b[1]) + pad) / CELL_SZ);
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const k = packCell(gx, gz);
          let arr = grid.get(k);
          if (!arr) {
            arr = [];
            grid.set(k, arr);
          }
          arr.push(seg);
        }
      }
    }
  }

  function queryGroundRoad(x, z, qOpts = {}) {
    const maxDist = qOpts.maxDist ?? 24.0;
    const driveOnly = qOpts.driveOnly !== false;
    const highwayOnly = !!qOpts.highwayOnly;
    const arterialOnly = !!qOpts.arterialOnly;
    const includeIds = qOpts.includeIds || null;
    const excludeIds = qOpts.excludeIds || null;

    const range = Math.max(1, Math.ceil((maxDist + 10) / CELL_SZ));
    const gx0 = Math.floor(x / CELL_SZ);
    const gz0 = Math.floor(z / CELL_SZ);

    let bestClear = Infinity;
    let bestHit = null;

    for (let ox = -range; ox <= range; ox++) {
      for (let oz = -range; oz <= range; oz++) {
        const arr = grid.get(packCell(gx0 + ox, gz0 + oz));
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const s = arr[i];
          if (driveOnly && !s.isDrive) continue;
          if (highwayOnly && !s.isHighway) continue;
          if (arterialOnly && !s.isArterial) continue;
          if (includeIds && !includeIds.has(s.id)) continue;
          if (excludeIds && excludeIds.has(s.id)) continue;

          const res = pointToSeg(x, z, s.ax, s.az, s.bx, s.bz);
          const dist = Math.sqrt(res.d2);
          const edgeClearance = dist - s.hw;
          if (edgeClearance < bestClear && edgeClearance <= maxDist) {
            bestClear = edgeClearance;
            const nx = dist > 1e-6 ? (x - res.qx) / dist : -res.tz;
            const nz = dist > 1e-6 ? (z - res.qz) / dist : res.tx;
            bestHit = {
              dist,
              edgeClearance,
              roadId: s.id,
              cls: s.cls,
              hw: s.hw,
              isDrive: s.isDrive,
              isHighway: s.isHighway,
              isArterial: s.isArterial,
              projX: res.qx,
              projZ: res.qz,
              tx: res.tx,
              tz: res.tz,
              nx,
              nz,
            };
          }
        }
      }
    }
    return bestHit;
  }

  function minGroundEdgeClearance(x, z, qOpts = {}) {
    const hit = queryGroundRoad(x, z, qOpts);
    return hit ? hit.edgeClearance : Infinity;
  }

  function isOnGroundCarriageway(x, z, pad = 0.0, qOpts = {}) {
    const hit = queryGroundRoad(x, z, {
      ...qOpts,
      maxDist: Math.max(pad + 2.0, qOpts.maxDist ?? 16.0),
    });
    return hit !== null && hit.edgeClearance < pad;
  }

  /**
   * Verify that an oriented rectangle (`2*halfLen` along `(tx,tz)`, `2*halfWid` across `(-tz,tx)`)
   * keeps EVERY corner, mid-edge, and center strictly outside ground carriageways by >= `pad`.
   */
  function checkSegmentSpanClear(x, z, tx, tz, halfLen, halfWid, pad = 0.0, qOpts = {}) {
    const nx = -tz;
    const nz = tx;
    const probes = [
      [0, 0],
      [halfLen, halfWid],
      [halfLen, -halfWid],
      [-halfLen, halfWid],
      [-halfLen, -halfWid],
      [0, halfWid],
      [0, -halfWid],
    ];
    for (let i = 0; i < probes.length; i++) {
      const u = probes[i][0];
      const v = probes[i][1];
      const px = x + tx * u + nx * v;
      const pz = z + tz * u + nz * v;
      if (isOnGroundCarriageway(px, pz, pad, qOpts)) return false;
    }
    return true;
  }

  /**
   * Determine if a tree at `(x, z)` with canopy radius `crownRadius` is legal along ground
   * carriageways and high-speed toll/busway corridors (`motorway`, `motorway_link`, `busway`).
   */
  function classifyHighwayTreeAllowance(x, z, crownRadius = 3.0, tOpts = {}) {
    const minTrunkPad = tOpts.minTrunkPad ?? 0.72;
    const minHwTrunkPad = tOpts.minHwTrunkPad ?? 0.85;
    const crownMargin = tOpts.crownMargin ?? 0.35;

    const anyHit = queryGroundRoad(x, z, { driveOnly: true, maxDist: 10.0 });
    const trunkClear = anyHit ? anyHit.edgeClearance : Infinity;
    if (trunkClear < minTrunkPad) {
      return {
        allowed: false,
        reason: 'on_carriageway',
        trunkClear,
        hwClear: anyHit && anyHit.isHighway ? trunkClear : Infinity,
        maxCrownR: 0,
        forceColumnar: false,
      };
    }

    const hwHit = queryGroundRoad(x, z, { driveOnly: true, highwayOnly: true, maxDist: 11.0 });
    const artHit = !hwHit ? queryGroundRoad(x, z, { driveOnly: true, arterialOnly: true, maxDist: 4.5 }) : null;
    if (!hwHit && !artHit) {
      return {
        allowed: true,
        reason: 'clear',
        trunkClear,
        hwClear: Infinity,
        artClear: Infinity,
        maxCrownR: crownRadius,
        forceColumnar: false,
        forceCompactArterial: false,
      };
    }

    if (hwHit) {
      const hwClear = hwHit.edgeClearance;
      if (hwClear < minHwTrunkPad) {
        return {
          allowed: false,
          reason: 'too_close_to_highway',
          trunkClear,
          hwClear,
          artClear: hwClear,
          maxCrownR: 0,
          forceColumnar: true,
          forceCompactArterial: true,
        };
      }

      // Never allow wide park crowns to swallow toll/busway travel lanes or nearby JPO corners:
      const maxCrownR = Math.max(0.85, hwClear - crownMargin + 0.40);
      const forceColumnar = hwClear < 8.2 || crownRadius > maxCrownR;
      return {
        allowed: true,
        reason: forceColumnar ? 'clamp_for_highway' : 'clear',
        trunkClear,
        hwClear,
        artClear: hwClear,
        maxCrownR,
        forceColumnar,
        forceCompactArterial: forceColumnar,
      };
    }

    // Tight arterial (`trunk` / `trunk_link`) sidewalk: prevent giant 14m rainforest canopies from swallowing arterial lanes
    const artClear = artHit.edgeClearance;
    const maxArtCrownR = Math.max(1.8, artClear + 1.2);
    const forceCompactArterial = artClear < 3.4 && crownRadius > maxArtCrownR;
    return {
      allowed: true,
      reason: forceCompactArterial ? 'clamp_for_arterial' : 'clear',
      trunkClear,
      hwClear: Infinity,
      artClear,
      maxCrownR: maxArtCrownR,
      forceColumnar: false,
      forceCompactArterial,
    };
  }

  /**
   * Extract contiguous parallel median / separator ribbons strictly centered between
   * `leftIds` and `rightIds`, with dynamic clear width `clearW(s)` clamped against ALL
   * ground carriageways in the map (including crossing ramps, service roads & busways).
   */
  function extractParallelMedianStrips(spec) {
    const leftIds = Array.isArray(spec.leftIds) ? spec.leftIds : [];
    const rightSet = new Set(Array.isArray(spec.rightIds) ? spec.rightIds : []);
    const step = spec.step ?? 4.0;
    const maxPairGap = spec.maxPairGap ?? 14.0;
    const minClearW = spec.minClearW ?? 0.65;
    const edgeMargin = spec.edgeMargin ?? 0.22;
    const minHeadingCos = spec.minHeadingCos ?? 0.72;
    const maxJump = spec.maxJump ?? (step * 2.15);
    const role = spec.role || 'toll_separator';
    const skipFn = spec.skipFn || null;
    const minRunLength = spec.minRunLength ?? 6.0;

    const runs = [];

    for (let li = 0; li < leftIds.length; li++) {
      const lRoad = byId.get(leftIds[li]);
      if (!lRoad) continue;
      let current = [];

      const flushRun = () => {
        if (current.length >= 2) {
          let runLen = 0;
          for (let k = 1; k < current.length; k++) {
            runLen += Math.hypot(current[k].x - current[k - 1].x, current[k].z - current[k - 1].z);
          }
          if (runLen >= minRunLength) {
            runs.push({ role, leftId: lRoad.id, length: runLen, samples: current });
          }
        }
        current = [];
      };

      for (let s = step * 0.5; s <= lRoad.totalLen - step * 0.5; s += step) {
        const sp = samplePolylineAt(lRoad.pts, lRoad.cumLen, s);
        if (!sp) continue;

        const rHit = queryGroundRoad(sp.x, sp.z, {
          driveOnly: true,
          includeIds: rightSet,
          maxDist: lRoad.hw + maxPairGap + 12.0,
        });
        if (!rHit) {
          flushRun();
          continue;
        }

        // Heading alignment check so perpendicular cross-streets / ramps never pair.
        const headCos = Math.abs(sp.tx * rHit.tx + sp.tz * rHit.tz);
        if (headCos < minHeadingCos) {
          flushRun();
          continue;
        }

        const vx = rHit.projX - sp.x;
        const vz = rHit.projZ - sp.z;
        const centerDist = Math.hypot(vx, vz);
        if (centerDist < 1e-4) {
          flushRun();
          continue;
        }

        const rawGap = centerDist - lRoad.hw - rHit.hw;
        if (rawGap < minClearW + 2 * edgeMargin || rawGap > maxPairGap) {
          flushRun();
          continue;
        }

        const ux = vx / centerDist;
        const uz = vz / centerDist;
        // Exact midpoint between the two opposing asphalt edges (not centerlines, so unequal widths stay centered!).
        const eLeftX = sp.x + ux * lRoad.hw;
        const eLeftZ = sp.z + uz * lRoad.hw;
        const eRightX = rHit.projX - ux * rHit.hw;
        const eRightZ = rHit.projZ - uz * rHit.hw;
        const mx = (eLeftX + eRightX) * 0.5;
        const mz = (eLeftZ + eRightZ) * 0.5;

        if (skipFn && skipFn(mx, mz)) {
          flushRun();
          continue;
        }

        // Global ground carriageway check: catches crossing ramps, slip roads, and busway merges!
        const allHit = queryGroundRoad(mx, mz, { driveOnly: true, maxDist: maxPairGap + 4.0 });
        const trueHalfClear = (allHit ? allHit.edgeClearance : rawGap * 0.5) - edgeMargin;
        const clearW = Math.min(rawGap - 2 * edgeMargin, trueHalfClear * 2.0);
        if (clearW < minClearW) {
          flushRun();
          continue;
        }

        const profile = classifyMedianProfile(clearW, role);
        if (profile === 'none') {
          flushRun();
          continue;
        }

        // Break cleanly if midpoint jumped laterally/longitudinally across a ramp gore.
        if (current.length > 0) {
          const prev = current[current.length - 1];
          if (Math.hypot(mx - prev.x, mz - prev.z) > maxJump) {
            flushRun();
          }
        }

        // Tangent aligned with left way; normal (+v in frame) points left (-tz, tx).
        const ang = Math.atan2(sp.tz, sp.tx);
        // Side sign (+1 or -1) of the left way (toll edge) in local frame normal (-tz, tx):
        const leftNormalX = -sp.tz;
        const leftNormalZ = sp.tx;
        const leftSideSign = ((-ux) * leftNormalX + (-uz) * leftNormalZ) >= 0 ? 1 : -1;

        current.push({
          x: mx,
          z: mz,
          ang,
          tx: sp.tx,
          tz: sp.tz,
          nx: leftNormalX,
          nz: leftNormalZ,
          leftSideSign,
          clearW,
          rawGap,
          profile,
          s,
          rightId: rHit.roadId,
        });
      }
      flushRun();
    }

    return runs;
  }

  /**
   * Extract an exact outer roadside ribbon strictly offset from OSM carriageway edges along
   * a consistent world direction (`towardXZ`, e.g. `[-0.7, 0.7]` for SW Podomoro side or
   * `[0.7, -0.7]` for NE Telkom side), automatically yielding wherever another ground drive
   * road (ramp, driveway, side street, busway) comes within `minOtherRoadClear`.
   */
  function extractOuterRoadsideRibbon(spec) {
    const wayIds = Array.isArray(spec.wayIds) ? spec.wayIds : [];
    const toward = spec.towardXZ || [1, 0];
    const tLen = Math.hypot(toward[0], toward[1]) || 1;
    const twX = toward[0] / tLen;
    const twZ = toward[1] / tLen;
    const offsetFromEdge = spec.offsetFromEdge ?? 1.2;
    const step = spec.step ?? 4.0;
    const minOtherRoadClear = spec.minOtherRoadClear ?? 0.45;
    const minSelfClear = spec.minSelfClear ?? -Infinity;
    const skipFn = spec.skipFn || null;
    const minRunLength = spec.minRunLength ?? 6.0;
    const selfSet = new Set(wayIds);

    const runs = [];

    for (let wi = 0; wi < wayIds.length; wi++) {
      const rd = byId.get(wayIds[wi]);
      if (!rd) continue;
      let current = [];

      const flushRun = () => {
        if (current.length >= 2) {
          let runLen = 0;
          for (let k = 1; k < current.length; k++) {
            runLen += Math.hypot(current[k].x - current[k - 1].x, current[k].z - current[k - 1].z);
          }
          if (runLen >= minRunLength) {
            runs.push({ wayId: rd.id, length: runLen, samples: current });
          }
        }
        current = [];
      };

      for (let s = step * 0.5; s <= rd.totalLen - step * 0.5; s += step) {
        const sp = samplePolylineAt(rd.pts, rd.cumLen, s);
        if (!sp) continue;

        // Choose whichever normal of this segment aligns with `towardXZ`.
        let nx = -sp.tz;
        let nz = sp.tx;
        if (nx * twX + nz * twZ < 0) {
          nx = -nx;
          nz = -nz;
        }
        // Normalize tangent direction consistently along the corridor so left/right stays stable.
        const ox = sp.x + nx * (rd.hw + offsetFromEdge);
        const oz = sp.z + nz * (rd.hw + offsetFromEdge);

        if (skipFn && skipFn(ox, oz)) {
          flushRun();
          continue;
        }

        const otherHit = queryGroundRoad(ox, oz, {
          driveOnly: true,
          excludeIds: selfSet,
          maxDist: Math.max(minOtherRoadClear + 2.0, 6.0),
        });
        if (otherHit && otherHit.edgeClearance < minOtherRoadClear) {
          flushRun();
          continue;
        }

        if (minSelfClear > -1e6) {
          const selfHit = queryGroundRoad(ox, oz, {
            driveOnly: true,
            includeIds: selfSet,
            maxDist: Math.max(minSelfClear + 2.0, 6.0),
          });
          if (selfHit && selfHit.edgeClearance < minSelfClear) {
            flushRun();
            continue;
          }
        }

        // Tangent direction whose left normal (-tz, tx) points toward `towardXZ`.
        const tx = nz;
        const tz = -nx;
        current.push({
          x: ox,
          z: oz,
          ang: Math.atan2(tz, tx),
          tx,
          tz,
          nx,
          nz,
          s,
          wayId: rd.id,
        });
      }
      flushRun();
    }

    return runs;
  }

  /**
   * Solve ground-road-safe structural pier positions along a JPO / gantry span `A -> B`.
   * Searches small longitudinal offsets around candidate intervals so zero piers ever sit
   * inside a motorway, busway, trunk, or service carriageway!
   */
  function findSafePierPositions(ax, az, bx, bz, pOpts = {}) {
    const dx = bx - ax;
    const dz = bz - az;
    const spanLen = Math.hypot(dx, dz);
    if (spanLen < 4.0) return [];
    const tx = dx / spanLen;
    const tz = dz / spanLen;
    const minClear = pOpts.minClear ?? 0.65;
    const minSpacing = pOpts.minSpacing ?? 12.0;
    const edgeInset = pOpts.edgeInset ?? 2.5;
    const step = pOpts.step ?? 1.0;

    // Collect maximal clear intervals along the span.
    const intervals = [];
    let curStart = null;
    for (let s = edgeInset; s <= spanLen - edgeInset; s += step) {
      const px = ax + tx * s;
      const pz = az + tz * s;
      const clr = minGroundEdgeClearance(px, pz, { driveOnly: true, maxDist: minClear + 4.0 });
      if (clr >= minClear) {
        if (curStart === null) curStart = s;
      } else if (curStart !== null) {
        intervals.push([curStart, s - step]);
        curStart = null;
      }
    }
    if (curStart !== null) intervals.push([curStart, spanLen - edgeInset]);

    // Pick the best centered pier in each clear interval respecting `minSpacing`.
    const piers = [];
    for (let i = 0; i < intervals.length; i++) {
      const [s0, s1] = intervals[i];
      const sMid = (s0 + s1) * 0.5;
      if (piers.length > 0 && sMid - piers[piers.length - 1].s < minSpacing) continue;
      const px = ax + tx * sMid;
      const pz = az + tz * sMid;
      const clr = minGroundEdgeClearance(px, pz, { driveOnly: true, maxDist: 20.0 });
      piers.push({ x: px, z: pz, s: sMid, clearance: clr });
    }
    return piers;
  }

  /**
   * Check whether `(x, z)` lies within `pad` meters of ANY elevated JPO bridge deck
   * or stair landing (vertex-accurate, handles Z-shaped & multi-segment JPOs!).
   */
  function isNearJpo(x, z, pad = 4.2, endExt = 2.8) {
    for (let i = 0; i < jpoSegments.length; i++) {
      const s = jpoSegments[i];
      const dx = s.bx - s.ax;
      const dz = s.bz - s.az;
      const l2 = dx * dx + dz * dz || 1;
      const extU = endExt / (s.len || 1);
      let u = ((x - s.ax) * dx + (z - s.az) * dz) / l2;
      if (u < -extU) u = -extU;
      else if (u > 1 + extU) u = 1 + extU;
      const rx = s.ax + dx * u - x;
      const rz = s.az + dz * u - z;
      const lim = s.hw + pad;
      if (rx * rx + rz * rz < lim * lim) return true;
    }
    return false;
  }

  return {
    roadCount: normalized.length,
    groundSegmentCount: groundSegments.length,
    jpoSegmentCount: jpoSegments.length,
    getRoad: (id) => byId.get(id) || null,
    queryGroundRoad,
    minGroundEdgeClearance,
    isOnGroundCarriageway,
    isNearJpo,
    checkSegmentSpanClear,
    classifyHighwayTreeAllowance,
    extractParallelMedianStrips,
    extractOuterRoadsideRibbon,
    findSafePierPositions,
  };
}

/**
 * Cached context accessor (`ctx.roadIntel`) built once from `ctx.ROADS`.
 */
export function getRoadCorridorIntel(ctx) {
  if (!ctx) return null;
  if (!ctx.roadIntel && Array.isArray(ctx.ROADS) && ctx.ROADS.length) {
    ctx.roadIntel = createRoadCorridorIndex(ctx.ROADS);
  }
  return ctx.roadIntel || null;
}
