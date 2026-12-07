import fs from 'node:fs';
import path from 'node:path';
import { BANJSIM_DATUM, toLL } from '../src/core/banjsim-datum.js';

/**
 * Fetch real-world Copernicus DEM (GLO-90 / GLO-30) bare-earth elevation samples
 * for BanjSim's full 29.0 km x 21.7 km slab via Open-Meteo Elevation API, apply
 * morphological opening + Gaussian smoothing, and save deterministic JSON grid
 * to `public/data/banjarmasin-dem.json`.
 */

const [SX0, SZ0, SX1, SZ1] = BANJSIM_DATUM.SLAB;
const SW = SX1 - SX0;
const SD = SZ1 - SZ0;

const GW = 36; // ~828m macro spacing across 29.0 km
const GH = 27; // ~834m macro spacing across 21.7 km

const coords = [];
for (let j = 0; j < GH; j++) {
  const z = SZ0 + (SD * j) / (GH - 1);
  for (let i = 0; i < GW; i++) {
    const x = SX0 + (SW * i) / (GW - 1);
    const [lon, lat] = toLL(x, z);
    coords.push({ x, z, lon: +lon.toFixed(5), lat: +lat.toFixed(5) });
  }
}

const rawElev = new Float32Array(coords.length);
const BATCH = 100;
console.log(`[fetch-banjarmasin-dem] Fetching ${coords.length} Copernicus DEM points (${GW}x${GH}) in ${Math.ceil(coords.length / BATCH)} batches...`);

for (let off = 0; off < coords.length; off += BATCH) {
  const slice = coords.slice(off, off + BATCH);
  const lats = slice.map(c => c.lat).join(',');
  const lons = slice.map(c => c.lon).join(',');
  const url = `https://api.open-meteo.com/v1/elevation?latitude=${lats}&longitude=${lons}`;
  let ok = false;
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      const res = await fetch(url);
      if (res.status === 429) {
        await new Promise(r => setTimeout(r, 3000 * (attempt + 1)));
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (!Array.isArray(json.elevation) || json.elevation.length !== slice.length) {
        throw new Error('Unexpected elevation payload length');
      }
      for (let k = 0; k < slice.length; k++) {
        const v = Number(json.elevation[k]);
        rawElev[off + k] = Number.isFinite(v) ? v : 2.0;
      }
      ok = true;
      break;
    } catch (e) {
      if (attempt === 4) throw e;
      await new Promise(r => setTimeout(r, 1200 * (attempt + 1)));
    }
  }
  await new Promise(r => setTimeout(r, 950));
  if (!ok) throw new Error(`Failed DEM batch at ${off}`);
}

const erode = (src) => {
  const out = new Float32Array(src.length);
  for (let j = 0; j < GH; j++) {
    for (let i = 0; i < GW; i++) {
      let m = Infinity;
      for (let dj = -1; dj <= 1; dj++) {
        const jj = Math.max(0, Math.min(GH - 1, j + dj));
        for (let di = -1; di <= 1; di++) {
          const ii = Math.max(0, Math.min(GW - 1, i + di));
          const v = src[jj * GW + ii];
          if (v < m) m = v;
        }
      }
      out[j * GW + i] = m;
    }
  }
  return out;
};

const dilate = (src) => {
  const out = new Float32Array(src.length);
  for (let j = 0; j < GH; j++) {
    for (let i = 0; i < GW; i++) {
      let m = -Infinity;
      for (let dj = -1; dj <= 1; dj++) {
        const jj = Math.max(0, Math.min(GH - 1, j + dj));
        for (let di = -1; di <= 1; di++) {
          const ii = Math.max(0, Math.min(GW - 1, i + di));
          const v = src[jj * GW + ii];
          if (v > m) m = v;
        }
      }
      out[j * GW + i] = m;
    }
  }
  return out;
};

const smooth = (src, passes = 2) => {
  let cur = new Float32Array(src);
  let nxt = new Float32Array(src.length);
  for (let p = 0; p < passes; p++) {
    for (let j = 0; j < GH; j++) {
      for (let i = 0; i < GW; i++) {
        const xm = Math.max(0, i - 1), xp = Math.min(GW - 1, i + 1);
        const ym = Math.max(0, j - 1), yp = Math.min(GH - 1, j + 1);
        nxt[j * GW + i] = (
          cur[j * GW + i] * 4 +
          cur[j * GW + xm] * 2 + cur[j * GW + xp] * 2 +
          cur[ym * GW + i] * 2 + cur[yp * GW + i] * 2 +
          cur[ym * GW + xm] + cur[ym * GW + xp] + cur[yp * GW + xm] + cur[yp * GW + xp]
        ) / 16;
      }
    }
    [cur, nxt] = [nxt, cur];
  }
  return cur;
};

const opened = dilate(erode(rawElev));
const blended = new Float32Array(rawElev.length);
for (let i = 0; i < rawElev.length; i++) blended[i] = opened[i] * 0.72 + rawElev[i] * 0.28;
const cleanElev = smooth(blended, 2);

let minM = Infinity, maxM = -Infinity;
for (let i = 0; i < cleanElev.length; i++) {
  if (cleanElev[i] < minM) minM = cleanElev[i];
  if (cleanElev[i] > maxM) maxM = cleanElev[i];
}

const sampleAt = (x, z) => {
  const u = Math.max(0, Math.min(GW - 1, ((x - SX0) / SW) * (GW - 1)));
  const v = Math.max(0, Math.min(GH - 1, ((z - SZ0) / SD) * (GH - 1)));
  const i0 = Math.floor(u), j0 = Math.floor(v), fx = u - i0, fz = v - j0;
  const i1 = Math.min(GW - 1, i0 + 1), j1 = Math.min(GH - 1, j0 + 1);
  const a = cleanElev[j0 * GW + i0] * (1 - fx) + cleanElev[j0 * GW + i1] * fx;
  const b = cleanElev[j1 * GW + i0] * (1 - fx) + cleanElev[j1 * GW + i1] * fx;
  return a * (1 - fz) + b * fz;
};

const siringASL = +sampleAt(199, -196).toFixed(2);
const bdjASL = +sampleAt(19026, 13667).toFixed(2);

const payload = {
  source: 'Copernicus DEM GLO-90 via Open-Meteo Elevation API (morphologically bare-earth filtered)',
  fetchedAt: new Date().toISOString(),
  slab: [SX0, SZ0, SX1, SZ1],
  w: GW,
  h: GH,
  minASL: +minM.toFixed(2),
  maxASL: +maxM.toFixed(2),
  siringASL,
  bdjASL,
  elevDm: Array.from(cleanElev, v => Math.round(v * 10)),
};

fs.mkdirSync('public/data', { recursive: true });
const outPath = path.resolve('public/data/banjarmasin-dem.json');
fs.writeFileSync(outPath, JSON.stringify(payload));
console.log(`[fetch-banjarmasin-dem] Saved ${outPath}: ${GW}x${GH}, min=${payload.minASL}m, max=${payload.maxASL}m, siring=${siringASL}m, BDJ=${bdjASL}m`);
