import * as THREE from 'three';

/**
 * Procedural Halte Trans Banjarbakula / BRT Banjarbakula Shelters.
 * Builds authentic South Kalimantan emerald-green & warm-gold glass bus rapid transit
 * shelters along Jl. A. Yani, Siring, Kayu Tangi, Gambut, and Bandara Syamsudin Noor.
 */
export function buildBanjarbakulaHaltes(ctx, { RSH, RSC, roadNear, HSTAND, STOPS }) {
  const { DX, HALTE_OSM, Qd, hj, inRing, orient, pts2 } = ctx;
  const stops = [];
  const seen = new Set();

  const pushStop = (x, z, name) => {
    const key = `${Math.round(x / 35)},${Math.round(z / 35)}`;
    if (seen.has(key)) return;
    seen.add(key);
    stops.push({ x, z, name: name || 'Halte Trans Banjarbakula' });
  };

  if (Array.isArray(HALTE_OSM)) {
    for (const h of HALTE_OSM) {
      if (h?.c) pushStop(h.c[0], h.c[1], h.r?.n);
    }
  }
  const rawStops = DX?.stop?.d || [];
  for (let i = 0; i < rawStops.length && stops.length < 180; i++) {
    const s = rawStops[i];
    if (!Array.isArray(s) || s.length < 2) continue;
    pushStop(s[0] * Qd, s[1] * Qd, s[2] || 'Halte Trans Banjarbakula');
  }

  for (let i = 0; i < stops.length; i++) {
    const st = stops[i];
    const rn = roadNear ? roadNear(st.x, st.z, -1, 18) : null;
    const ang = rn && Number.isFinite(rn.ang) ? rn.ang : (hj(st.x, st.z) * Math.PI);
    const sx = st.x;
    const sz = st.z;
    if (Array.isArray(STOPS)) {
      STOPS.push({ x: sx, z: sz, ang, name: st.name, isBrt: true });
    }
    if (Array.isArray(RSH)) {
      RSH.push([sx, 0.08, sz, ang, 1.0]);
    }
    if (Array.isArray(RSC)) {
      RSC.push([0.14, 0.56, 0.38]); // Emerald green Trans Banjarbakula canopy accent
    }
    if (Array.isArray(HSTAND)) {
      HSTAND.push([sx + Math.cos(ang) * 2.2, 0.1, sz - Math.sin(ang) * 2.2, ang]);
    }
  }
}
