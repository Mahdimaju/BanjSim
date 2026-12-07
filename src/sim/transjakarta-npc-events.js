import * as THREE from 'three';

/**
 * TransJakarta Halte Real-Time Living NPC Events Engine
 * Drives authentic Jakarta BRT station choreography directly from live bus traffic:
 *  1. Real Bus Boarding & Alighting (`queue_door` -> `board_bus` -> `alight_bus`):
 *     Reacting to `ctx.state.BUS_DWELLS`, waiting commuters walk briskly across the PSD
 *     threshold into the open bus doors while alighting passengers emerge onto the deck.
 *  2. JakLingko E-Money Turnstile Tap-In/Tap-Out (`to_gate` -> `tap_gate`):
 *     Commuters walk to stainless turnstile lanes, pause in tap-card pose, then enter concourse.
 *  3. Petugas Halte TransJakarta (`role: 'petugas_tj'`):
 *     High-visibility uniform attendants guiding boarding queues & turnstiles.
 *  4. Skydeck Sightseeing & Selfie Crowds (`skydeck_photo`):
 *     Bundaran HI ASTRA & Halte Tosari 2F visitors taking photos toward Patung Selamat Datang.
 *  5. Interior Halte Bench Sitting (`kind: 'halte'` / `'skydeck'`).
 */

const PETUGAS_VEST_COL = new THREE.Color('#FF6A1A'); // bright high-vis TransJakarta officer vest
const PETUGAS_BLUE_COL = new THREE.Color('#1366DA'); // royal-blue TransJakarta officer shirt

export function createTransJakartaNpcController(ctx, deps) {
  const { R, rr, WORLD_ANCHORS } = ctx;
  const { inHalteDeck, reserveNearestSeat, releaseSeat, SEATS } = deps;

  const events = WORLD_ANCHORS?.halteEvents || { doors: [], gates: [], skydeck: [], attendants: [] };
  const HALTE_BENCH_KINDS = new Set(['halte', 'skydeck']);

  /* Index doors & turnstile gates by deckId for O(1) lookup per commuter! */
  const doorsByDeck = new Map();
  const gatesByDeck = new Map();
  const skyByDeck = new Set();

  for (let i = 0; i < events.doors.length; i++) {
    const d = events.doors[i];
    if (d.deckId < 0) continue;
    if (!doorsByDeck.has(d.deckId)) doorsByDeck.set(d.deckId, []);
    doorsByDeck.get(d.deckId).push(d);
  }
  for (let i = 0; i < events.gates.length; i++) {
    const g = events.gates[i];
    if (g.deckId < 0) continue;
    if (!gatesByDeck.has(g.deckId)) gatesByDeck.set(g.deckId, []);
    gatesByDeck.get(g.deckId).push(g);
  }
  for (let i = 0; i < events.skydeck.length; i++) {
    if (events.skydeck[i].deckId >= 0) skyByDeck.add(events.skydeck[i].deckId);
  }

  /* Live event telemetry for verification + zero-alloc ring buffer for spatial JakLingko turnstile audio */
  const stats = { activeDwellDoors: 0, boardings: 0, alightings: 0, gateTaps: 0, petugas: 0 };
  ctx.state.TJ_EVENT_STATS = stats;
  const tapBuf = { seq: 0, ring: Array.from({ length: 16 }, () => ({ seq: 0, x: 0, y: 0, z: 0 })) };
  ctx.state.TJ_TAP_EVENTS = tapBuf;
  const recordGateTap = (x, y, z) => {
    stats.gateTaps++;
    const seq = ++tapBuf.seq;
    const slot = tapBuf.ring[seq & 15];
    slot.seq = seq; slot.x = x; slot.y = y; slot.z = z;
  };

  /* Map of deckId -> active door anchor currently served by a stopped TransJakarta bus */
  const activeDoorByDeck = new Map();

  function spawnAttendants(PEDS) {
    for (let i = 0; i < events.attendants.length; i++) {
      const a = events.attendants[i];
      PEDS.push({
        id: PEDS.length,
        stand: 1,
        onDeck: true,
        deckId: a.deckId,
        role: 'petugas_tj',
        hx: a.x, hz: a.z, x: a.x, y: a.y, z: a.z, tx: a.x, tz: a.z,
        yaw: a.yaw, baseYaw: a.yaw,
        mv: 0, st: 'petugas_watch', stT: rr(3, 8),
        sitK: 0, seatIdx: -1, sitAct: 0,
        v: 1.05, ph: rr(0, 62.8),
        col: (i % 2 === 0 ? PETUGAS_VEST_COL : PETUGAS_BLUE_COL).clone(),
        hasUmb: false, umbK: 0, umbCol: null,
        boardFade: 1.0,
      });
      stats.petugas++;
    }
  }

  /* Called once per frame at the top of stepPeds() to link stopped buses -> nearest halte PSD doors */
  function beginFrame() {
    activeDoorByDeck.clear();
    const dwells = ctx.state.BUS_DWELLS;
    if (!dwells || !dwells.length || !events.doors.length) {
      stats.activeDwellDoors = 0;
      return;
    }
    for (let bi = 0; bi < dwells.length; bi++) {
      const b = dwells[bi];
      if (b.dwell <= 0.4) continue;
      /* Find any boarding door within 18m of this dwelling TransJakarta bus */
      for (let di = 0; di < events.doors.length; di++) {
        const d = events.doors[di];
        if (d.deckId < 0) continue;
        const dist = Math.hypot(d.x - b.x, d.z - b.z);
        if (dist < 18.5) {
          const prev = activeDoorByDeck.get(d.deckId);
          if (!prev || dist < prev.dist) {
            activeDoorByDeck.set(d.deckId, { door: d, bus: b, dist });
          }
        }
      }
    }
    stats.activeDwellDoors = activeDoorByDeck.size;
  }

  /* Helper: smoothly rotate pedestrian toward target yaw */
  function turnToward(p, targetYaw, dt, rate = 6.5) {
    let dy = targetYaw - p.yaw;
    dy -= Math.round(dy / 6.2832) * 6.2832;
    p.yaw += dy * Math.min(1, dt * rate);
  }

  /* Helper: find a seat on the SAME deck elevation (prevents skydeck/level-1 mismatch) */
  function findHalteSeat(p) {
    const idx = reserveNearestSeat(p.id, p.x, p.z, 11.5, HALTE_BENCH_KINDS, true);
    if (idx < 0) return -1;
    const st = SEATS[idx];
    if (Math.abs(st.y - p.y) > 0.65) {
      if (st.occ === p.id) st.occ = -1;
      return -1;
    }
    return idx;
  }

  /**
   * Steps any TransJakarta halte NPC (Petugas Halte, Boarding/Alighting commuters,
   * Turnstile tap-in/out commuters, and Skydeck sightseers).
   * Returns { handled: boolean, mv: number, actM: number, scaleMul: number }.
   */
  function stepHalteNpc(p, dt) {
    if (!p.onDeck || p.deckId < 0) return null;
    p.boardFade = p.boardFade ?? 1.0;

    /* -------------------- 1. PETUGAS HALTE TRANSJAKARTA -------------------- */
    if (p.role === 'petugas_tj') {
      const active = activeDoorByDeck.get(p.deckId);
      if (active) {
        /* Bus has pulled in -> Petugas turns toward boarding bay & gestures commuters smoothly! */
        const ya = Math.atan2(-(active.door.z - p.z), active.door.x - p.x);
        turnToward(p, ya, dt, 5.5);
        return { handled: true, mv: 0, actM: 1, scaleMul: 1.04 };
      }
      p.stT -= dt;
      if (p.stT <= 0) {
        p.stT = rr(3.5, 8.0);
        p.st = p.st === 'petugas_watch' ? 'petugas_guide' : 'petugas_watch';
      }
      turnToward(p, p.baseYaw + Math.sin(p.ph + ctx.state.simT * 0.45) * 0.35, dt, 3.0);
      return { handled: true, mv: 0, actM: p.st === 'petugas_guide' ? 1 : 4, scaleMul: 1.04 };
    }

    /* -------------------- 2. SKYDECK SIGHTSEERS (BUNDARAN HI ASTRA & TOSARI 2F) -------------------- */
    if (skyByDeck.has(p.deckId)) {
      if (p.st === 'to_seat' || p.st === 'sit') return null; // let core Mode A handle skydeck amphitheater sitting
      p.stT -= dt;
      if (p.st === 'skydeck_walk') {
        const dx = p.tx - p.x, dz = p.tz - p.z, dist = Math.hypot(dx, dz);
        if (dist < 0.35 || p.stT <= 0) {
          p.st = 'skydeck_photo';
          p.stT = rr(6, 16);
        } else {
          const spd = 0.95;
          p.x += (dx / dist) * Math.min(dist, spd * dt);
          p.z += (dz / dist) * Math.min(dist, spd * dt);
          turnToward(p, Math.atan2(-dz, dx), dt, 6.0);
          return { handled: true, mv: 1, actM: 0, scaleMul: 1.0 };
        }
      }
      if (p.stT <= 0) {
        const q = R();
        if (q < 0.22) {
          const sIdx = findHalteSeat(p);
          if (sIdx >= 0) { p.seatIdx = sIdx; p.st = 'to_seat'; p.stT = 14; return null; }
        }
        if (q < 0.52) {
          for (let tries = 0; tries < 6; tries++) {
            const a = R() * 6.283, d = rr(1.2, 3.6);
            const cx = p.hx + Math.cos(a) * d, cz = p.hz + Math.sin(a) * d;
            if (inHalteDeck(p.deckId, cx, cz)) {
              p.tx = cx; p.tz = cz; p.st = 'skydeck_walk'; p.stT = rr(4, 9);
              return { handled: true, mv: 1, actM: 0, scaleMul: 1.0 };
            }
          }
        }
        p.st = 'skydeck_photo';
        p.stT = rr(5, 13);
        p.skyAct = R() < 0.62 ? 2 : 1; // 62% taking photos with phone, 38% chatting with view!
      }
      const hiC = ctx.state.HI?.c;
      if (hiC) turnToward(p, Math.atan2(-(hiC[1] - p.z), hiC[0] - p.x) + Math.sin(p.ph) * 0.18, dt, 3.5);
      return { handled: true, mv: 0, actM: p.skyAct || 2, scaleMul: 1.0 };
    }

    /* -------------------- 3. LIVE BUS BOARDING & ALIGHTING EVENTS -------------------- */
    const active = activeDoorByDeck.get(p.deckId);

    /* State: Actively walking into the stopped TransJakarta bus doorway */
    if (p.st === 'board_bus') {
      const dx = p.tx - p.x, dz = p.tz - p.z, dist = Math.hypot(dx, dz);
      if (dist < 0.35 || p.stT <= 0) {
        /* Step inside cabin (fade out smoothly) then emerge as alighting passenger! */
        p.boardFade = Math.max(0.0, p.boardFade - dt * 3.8);
        if (p.boardFade <= 0.02) {
          stats.boardings++;
          p.st = 'in_bus_pause';
          p.stT = rr(0.7, 2.0);
        }
        return { handled: true, mv: 0, actM: 0, scaleMul: p.boardFade };
      }
      const spd = 1.62;
      p.x += (dx / dist) * Math.min(dist, spd * dt);
      p.z += (dz / dist) * Math.min(dist, spd * dt);
      turnToward(p, Math.atan2(-dz, dx), dt, 8.0);
      if (dist < 0.9) p.boardFade = Math.max(0.15, dist / 0.9);
      return { handled: true, mv: 1, actM: 0, scaleMul: p.boardFade };
    }

    /* State: Brief moment inside bus cabin before an alighting commuter steps out */
    if (p.st === 'in_bus_pause') {
      p.stT -= dt;
      if (p.stT <= 0) {
        const gates = gatesByDeck.get(p.deckId);
        const gt = gates && gates.length ? gates[Math.floor(R() * gates.length)] : null;
        p.tx = gt ? (gt.x + gt.tx * rr(0.5, 1.4)) : p.hx;
        p.tz = gt ? (gt.z + gt.tz * rr(0.5, 1.4)) : p.hz;
        p.st = 'alight_bus';
        p.stT = rr(5.5, 11.0);
        stats.alightings++;
      }
      return { handled: true, mv: 0, actM: 0, scaleMul: 0.0 };
    }

    /* State: Alighting commuter emerging smoothly from bus doorway onto halte deck */
    if (p.st === 'alight_bus') {
      p.boardFade = Math.min(1.0, p.boardFade + dt * 3.2);
      const dx = p.tx - p.x, dz = p.tz - p.z, dist = Math.hypot(dx, dz);
      if (dist < 0.45 || p.stT <= 0) {
        p.boardFade = 1.0;
        p.st = 'tap_gate';
        p.stT = rr(1.0, 1.8);
        recordGateTap(p.x, p.y, p.z);
        return { handled: true, mv: 0, actM: 2, scaleMul: 1.0 };
      }
      const spd = 1.45;
      p.x += (dx / dist) * Math.min(dist, spd * dt);
      p.z += (dz / dist) * Math.min(dist, spd * dt);
      turnToward(p, Math.atan2(-dz, dx), dt, 7.0);
      return { handled: true, mv: 1, actM: 0, scaleMul: p.boardFade };
    }

    /* Trigger boarding! If a bus is stopped right outside this halte, queued/nearby commuters board! */
    if (active && p.st !== 'to_gate' && p.st !== 'tap_gate') {
      const dr = active.door;
      const dToDoor = Math.hypot(p.x - dr.x, p.z - dr.z);
      if (dToDoor < 8.5 && (p.st === 'queue_door' || p.st === 'wait_halte' || (p.st === 'sit' && R() < 0.04) || R() < 0.015)) {
        if (p.seatIdx >= 0) releaseSeat(p);
        p.tx = dr.x + dr.outX * 1.42;
        p.tz = dr.z + dr.outZ * 1.42;
        p.st = 'board_bus';
        p.stT = 7.5;
        p.boardFade = 1.0;
        return { handled: true, mv: 1, actM: 0, scaleMul: 1.0 };
      }
    }

    /* -------------------- 4. JAKLINGKO E-MONEY TURNSTILE TAP-IN/TAP-OUT -------------------- */
    if (p.st === 'to_gate') {
      const dx = p.tx - p.x, dz = p.tz - p.z, dist = Math.hypot(dx, dz);
      if (dist < 0.35 || p.stT <= 0) {
        p.st = 'tap_gate';
        p.stT = rr(1.1, 1.9);
        recordGateTap(p.x, p.y, p.z);
        return { handled: true, mv: 0, actM: 2, scaleMul: 1.0 };
      }
      const spd = 1.25;
      p.x += (dx / dist) * Math.min(dist, spd * dt);
      p.z += (dz / dist) * Math.min(dist, spd * dt);
      turnToward(p, Math.atan2(-dz, dx), dt, 6.5);
      return { handled: true, mv: 1, actM: 0, scaleMul: 1.0 };
    }

    if (p.st === 'tap_gate') {
      p.stT -= dt;
      if (p.stT <= 0) {
        /* After tapping e-money card, walk straight toward a PSD boarding door queue! */
        const doors = doorsByDeck.get(p.deckId);
        if (doors && doors.length) {
          const dr = doors[Math.floor(R() * doors.length)];
          const qx = dr.x - dr.outX * rr(0.45, 1.8) + (-dr.outZ) * rr(-0.6, 0.6);
          const qz = dr.z - dr.outZ * rr(0.45, 1.8) + dr.outX * rr(-0.6, 0.6);
          if (inHalteDeck(p.deckId, qx, qz)) {
            p.tx = qx; p.tz = qz; p.doorRef = dr;
            p.st = 'to_door'; p.stT = rr(5, 12);
            return { handled: true, mv: 1, actM: 0, scaleMul: 1.0 };
          }
        }
        p.st = 'queue_door';
        p.stT = rr(4, 10);
      }
      return { handled: true, mv: 0, actM: 2, scaleMul: 1.0 };
    }

    /* -------------------- 5. WALKING TO BOARDING QUEUE & QUEUING AT PSD DOORS -------------------- */
    if (p.st === 'to_door') {
      const dx = p.tx - p.x, dz = p.tz - p.z, dist = Math.hypot(dx, dz);
      if (dist < 0.38 || p.stT <= 0) {
        p.st = 'queue_door';
        p.stT = rr(6, 15);
        return { handled: true, mv: 0, actM: 4, scaleMul: 1.0 };
      }
      const spd = 1.22;
      p.x += (dx / dist) * Math.min(dist, spd * dt);
      p.z += (dz / dist) * Math.min(dist, spd * dt);
      turnToward(p, Math.atan2(-dz, dx), dt, 6.5);
      return { handled: true, mv: 1, actM: 0, scaleMul: 1.0 };
    }

    if (p.st === 'queue_door') {
      p.stT -= dt;
      if (p.doorRef) turnToward(p, Math.atan2(-p.doorRef.outZ, p.doorRef.outX), dt, 4.0);
      if (p.stT <= 0) {
        const q = R();
        const gates = gatesByDeck.get(p.deckId);
        if (q < 0.24 && gates && gates.length) {
          const gt = gates[Math.floor(R() * gates.length)];
          const gx = gt.x - gt.tx * rr(0.5, 1.2), gz = gt.z - gt.tz * rr(0.5, 1.2);
          if (inHalteDeck(p.deckId, gx, gz)) {
            p.tx = gx; p.tz = gz; p.st = 'to_gate'; p.stT = rr(5, 11);
            return { handled: true, mv: 1, actM: 0, scaleMul: 1.0 };
          }
        } else if (q < 0.44) {
          const sIdx = findHalteSeat(p);
          if (sIdx >= 0) { p.seatIdx = sIdx; p.st = 'to_seat'; p.stT = 14; return null; }
        }
        p.stT = rr(5, 13);
        p.qAct = R() < 0.45 ? 4 : R() < 0.78 ? 2 : 1; // checking bus arrival, phone, or chatting
      }
      return { handled: true, mv: 0, actM: p.qAct || 4, scaleMul: 1.0 };
    }

    /* Periodically route idle halte deck commuters into turnstile or door queue choreography! */
    if ((p.st === 'wait_halte' || p.st === 'phone' || p.st === 'chat') && p.stT <= 0.15) {
      const q = R();
      const gates = gatesByDeck.get(p.deckId);
      const doors = doorsByDeck.get(p.deckId);
      if (q < 0.26 && gates && gates.length) {
        const gt = gates[Math.floor(R() * gates.length)];
        const gx = gt.x - gt.tx * rr(0.5, 1.2), gz = gt.z - gt.tz * rr(0.5, 1.2);
        if (inHalteDeck(p.deckId, gx, gz)) {
          p.tx = gx; p.tz = gz; p.st = 'to_gate'; p.stT = rr(5, 11);
          return { handled: true, mv: 1, actM: 0, scaleMul: 1.0 };
        }
      } else if (q < 0.56 && doors && doors.length) {
        const dr = doors[Math.floor(R() * doors.length)];
        const qx = dr.x - dr.outX * rr(0.45, 1.8) + (-dr.outZ) * rr(-0.6, 0.6);
        const qz = dr.z - dr.outZ * rr(0.45, 1.8) + dr.outX * rr(-0.6, 0.6);
        if (inHalteDeck(p.deckId, qx, qz)) {
          p.tx = qx; p.tz = qz; p.doorRef = dr;
          p.st = 'to_door'; p.stT = rr(5, 11);
          return { handled: true, mv: 1, actM: 0, scaleMul: 1.0 };
        }
      } else if (q < 0.72) {
        const sIdx = findHalteSeat(p);
        if (sIdx >= 0) { p.seatIdx = sIdx; p.st = 'to_seat'; p.stT = 14; return null; }
      }
    }

    return null;
  }

  return { spawnAttendants, beginFrame, stepHalteNpc };
}
