import { decodeJKST } from './jkst-format.js';
import { decodeJKBK } from './jkbk-format.js';

async function fetchGunzipArrayBuffer(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const buf = await res.arrayBuffer();
  const u8 = new Uint8Array(buf);
  const isGz = u8.length >= 2 && u8[0] === 0x1f && u8[1] === 0x8b;
  if (!isGz) return buf;
  return await new Response(
    new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))
  ).arrayBuffer();
}

/**
 * Small parallel Worker pool for zero-copy gunzip + binary decode of JKST/JKBK assets.
 * Falls back transparently to main-thread decoding if Workers are unavailable.
 */
export function createTileDecodePool(size = 2) {
  const workers = [];
  const pending = new Map();
  let nextId = 1;
  let rr = 0;
  let disposed = false;

  if (typeof Worker !== 'undefined') {
    const n = Math.max(1, Math.min(4, size));
    for (let i = 0; i < n; i++) {
      try {
        const w = new Worker(new URL('../workers/tile-decode.worker.js', import.meta.url), { type: 'module' });
        w.onmessage = (ev) => {
          const { reqId, ok, data, error } = ev.data || {};
          const entry = pending.get(reqId);
          if (!entry) return;
          pending.delete(reqId);
          if (ok) entry.resolve(data);
          else entry.reject(new Error(error || 'Tile decode worker failed'));
        };
        w.onerror = (err) => {
          for (const [id, entry] of pending) {
            if (entry.worker === w) {
              pending.delete(id);
              entry.reject(err);
            }
          }
        };
        workers.push(w);
      } catch (_) {
        break;
      }
    }
  }

  function decode(url, kind) {
    if (disposed) return Promise.reject(new Error('TileDecodePool disposed'));
    const absUrl = new URL(url, typeof location !== 'undefined' ? location.href : 'http://localhost/').href;
    if (workers.length > 0) {
      const w = workers[rr++ % workers.length];
      const reqId = nextId++;
      return new Promise((resolve, reject) => {
        pending.set(reqId, { resolve, reject, worker: w });
        w.postMessage({ reqId, url: absUrl, kind });
      });
    }
    return fetchGunzipArrayBuffer(absUrl).then(buf => {
      if (kind === 'jkst') return decodeJKST(buf);
      if (kind === 'jkbk') return decodeJKBK(buf).entries;
      return buf;
    });
  }

  function dispose() {
    disposed = true;
    for (const entry of pending.values()) entry.reject(new Error('TileDecodePool disposed'));
    pending.clear();
    for (let i = 0; i < workers.length; i++) {
      try { workers[i].terminate(); } catch (_) {}
    }
    workers.length = 0;
  }

  return { decode, dispose, get workerCount() { return workers.length; } };
}

/**
 * Deterministic CPU box-downsampler for prebaked R8/RGBA8 textures and
 * exact monotonic max/min-pooled downsampler for non-negative RGBA16F height textures.
 * Slashes mobile CPU + GPU texture footprint by 4x (stride=2) or 16x (stride=4).
 */
export function downsampleBakeEntry(entry, stride = 1, kind = 'rgba8') {
  if (!entry || !entry.data || stride <= 1) return entry;
  const sw = entry.w | 0, sh = entry.h | 0;
  if (sw < stride * 2 || sh < stride * 2) return entry;
  const dw = Math.max(1, Math.floor(sw / stride));
  const dh = Math.max(1, Math.floor(sh / stride));

  if (kind === 'rgba16f') {
    const src = entry.data;
    const dst = new Uint16Array(dw * dh * 4);
    for (let y = 0; y < dh; y++) {
      const sy0 = y * stride;
      const sy1 = Math.min(sh, sy0 + stride);
      for (let x = 0; x < dw; x++) {
        const sx0 = x * stride;
        const sx1 = Math.min(sw, sx0 + stride);
        let maxR = 0, maxG = 0, minB = 15360, maxA = 0;
        for (let sy = sy0; sy < sy1; sy++) {
          const row = sy * sw;
          for (let sx = sx0; sx < sx1; sx++) {
            const o = (row + sx) * 4;
            const r = (src[o] & 0x8000) ? 0 : src[o];
            const g = (src[o + 1] & 0x8000) ? 0 : src[o + 1];
            const b = (src[o + 2] & 0x8000) ? 0 : src[o + 2];
            const a = (src[o + 3] & 0x8000) ? 0 : src[o + 3];
            if (r > maxR) maxR = r;
            if (g > maxG) maxG = g;
            if (b < minB) minB = b;
            if (a > maxA) maxA = a;
          }
        }
        const doff = (y * dw + x) * 4;
        dst[doff] = maxR; dst[doff + 1] = maxG; dst[doff + 2] = minB; dst[doff + 3] = maxA;
      }
    }
    return { ...entry, w: dw, h: dh, data: dst };
  }

  const ch = kind === 'r8' ? 1 : 4;
  const src = entry.data;
  const dst = new Uint8Array(dw * dh * ch);
  for (let y = 0; y < dh; y++) {
    const sy0 = y * stride;
    const sy1 = Math.min(sh, sy0 + stride);
    for (let x = 0; x < dw; x++) {
      const sx0 = x * stride;
      const sx1 = Math.min(sw, sx0 + stride);
      const cnt = (sy1 - sy0) * (sx1 - sx0);
      if (ch === 1) {
        let sum = 0;
        for (let sy = sy0; sy < sy1; sy++) {
          const row = sy * sw;
          for (let sx = sx0; sx < sx1; sx++) sum += src[row + sx];
        }
        dst[y * dw + x] = (sum / cnt + 0.5) | 0;
      } else {
        let sr = 0, sg = 0, sb = 0, sa = 0;
        for (let sy = sy0; sy < sy1; sy++) {
          const row = sy * sw;
          for (let sx = sx0; sx < sx1; sx++) {
            const o = (row + sx) * 4;
            sr += src[o]; sg += src[o + 1]; sb += src[o + 2]; sa += src[o + 3];
          }
        }
        const doff = (y * dw + x) * 4;
        dst[doff] = (sr / cnt + 0.5) | 0;
        dst[doff + 1] = (sg / cnt + 0.5) | 0;
        dst[doff + 2] = (sb / cnt + 0.5) | 0;
        dst[doff + 3] = (sa / cnt + 0.5) | 0;
      }
    }
  }
  return { ...entry, w: dw, h: dh, data: dst };
}

export async function loadPrebakedAssets(baseUrl = './', pool = null, opts = {}) {
  const base = baseUrl.replace(/\/?$/, '/');
  const mobileLite = !!opts.mobileLite;
  const mobileShader = !!opts.mobileShader;
  const ds = mobileLite ? Math.max(2, opts.bakeDownsample || 2) : 1;
  try {
    const manRes = await fetch(`${base}compiled/manifest.json`);
    if (!manRes.ok) return null;
    const manifest = await manRes.json();
    if (!manifest || (manifest.version !== 1 && manifest.version !== 2)) return null;

    const decodeRaw = (url) => pool ? pool.decode(url, 'raw') : fetchGunzipArrayBuffer(url);
    const decodeJkbk = (url) => pool ? pool.decode(url, 'jkbk') : fetchGunzipArrayBuffer(url).then(b => decodeJKBK(b).entries);

    const hasCityBakes = manifest.version >= 2 && !!manifest.cityBakes;
    let pbrBuf, windBuf, coreBakes;
    if (mobileLite) {
      // Sequential decode on mobile prevents concurrent gzip decompression buffers from spiking unified RAM!
      pbrBuf = await decodeRaw(`${base}compiled/pbr-bakes.bin.gz`);
      windBuf = await decodeRaw(`${base}compiled/wind-8dir.bin.gz`);
      coreBakes = hasCityBakes ? await decodeJkbk(`${base}compiled/core-bakes.bin.gz`) : null;
    } else {
      const tasks = [
        decodeRaw(`${base}compiled/pbr-bakes.bin.gz`),
        decodeRaw(`${base}compiled/wind-8dir.bin.gz`),
      ];
      if (hasCityBakes) tasks.push(decodeJkbk(`${base}compiled/core-bakes.bin.gz`));
      [pbrBuf, windBuf, coreBakes] = await Promise.all(tasks);
    }

    if (coreBakes && mobileLite) {
      if (mobileShader) {
        delete coreBakes.greenBlur;
        delete coreBakes.smog;
      }
      if (coreBakes.ao) coreBakes.ao = downsampleBakeEntry(coreBakes.ao, ds, 'r8');
      if (coreBakes.lu) coreBakes.lu = downsampleBakeEntry(coreBakes.lu, ds, 'rgba8');
      if (coreBakes.envSdf) coreBakes.envSdf = downsampleBakeEntry(coreBakes.envSdf, ds, 'rgba8');
      if (coreBakes.terrainDem) coreBakes.terrainDem = downsampleBakeEntry(coreBakes.terrainDem, ds, 'rgba8');
      if (coreBakes.greenBlur) coreBakes.greenBlur = downsampleBakeEntry(coreBakes.greenBlur, ds, 'r8');
      if (coreBakes.smog) coreBakes.smog = downsampleBakeEntry(coreBakes.smog, ds, 'r8');
    }

    // On mobile, defer surf-height.bin.gz (48.6 MB uncompressed) until initSurfaceMaps so it never overlaps boot heap!
    let _surfPromise = null;
    const loadSurfHeight = () => {
      if (!hasCityBakes) return Promise.resolve(null);
      if (!_surfPromise) {
        _surfPromise = decodeJkbk(`${base}compiled/surf-height.bin.gz`).then(maps => {
          if (!maps) return null;
          if (mobileLite && ds > 1) {
            const out = {};
            if (maps.surf) out.surf = downsampleBakeEntry(maps.surf, ds, 'rgba8');
            if (maps.height) out.height = downsampleBakeEntry(maps.height, ds, 'rgba16f');
            return out;
          }
          return maps;
        }).catch(() => null);
      }
      return _surfPromise;
    };
    const surfHeightPromise = (!mobileLite && hasCityBakes) ? loadSurfHeight() : null;
    const lod2Url = manifest.bldgTiles?.lod2?.url ? `${base}${manifest.bldgTiles.lod2.url}` : null;
    const decodeJkst = (url) => pool ? pool.decode(url, 'jkst') : fetchGunzipArrayBuffer(url).then(b => decodeJKST(b));
    let _lod2Promise = null;
    const loadLod2Skyline = () => {
      if (!lod2Url) return Promise.resolve(null);
      if (!_lod2Promise) _lod2Promise = decodeJkst(lod2Url).catch(() => null);
      return _lod2Promise;
    };
    const lod2Promise = lod2Url ? loadLod2Skyline() : null;

    const pbrBytes = new Uint8Array(pbrBuf);
    const windBytes = new Uint8Array(windBuf);

    const wallLen = 512 * 512 * 4;
    const tileLen = 256 * 256 * 4;
    const waterLen = 256 * 256 * 4;
    if (pbrBytes.byteLength !== wallLen + tileLen + waterLen) {
      throw new Error(`Invalid pbr-bakes size: ${pbrBytes.byteLength}`);
    }

    return {
      manifest,
      base,
      pbr: {
        wall: pbrBytes.subarray(0, wallLen),
        tile: pbrBytes.subarray(wallLen, wallLen + tileLen),
        water: pbrBytes.subarray(wallLen + tileLen, wallLen + tileLen + waterLen),
      },
      wind: {
        bytes: windBytes,
        gw: manifest.wind.gw,
        gh: manifest.wind.gh,
        nd: manifest.wind.nd,
        scale: manifest.wind.scale || 1.75,
      },
      cityBakes: coreBakes || null,
      surfHeightPromise,
      loadSurfHeight,
      lod2Promise,
      loadLod2Skyline,
    };
  } catch (err) {
    console.warn('[BanjSim compiled-loader] Fallback to runtime bakes:', err?.message || err);
    return null;
  }
}
