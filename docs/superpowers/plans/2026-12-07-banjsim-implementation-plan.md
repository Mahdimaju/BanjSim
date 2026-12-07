# BanjSim Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build **BanjSim**, a 1:1 visual, interactive, and living-city simulation adaptation of JakSim (MIT) covering 100% of the entire **29.0 km × 21.7 km** Banjarmasin → Bandara Internasional Syamsudin Noor (BDJ) slab (~258k OSM buildings, rivers, landmarks, klotok/jukung, Trans Banjarbakula, and live Runway 10/28 aviation).

**Architecture:** Fork and clean-adapt JakSim's WebGL2 / Three.js r180 engine, PBR/PCSS/GTAO/Kawase Bloom/AgX post-processing, volumetric weather, spatial WebAudio, and procedural building/tectonic kernel while upgrading the offline compiler and runtime for a 12× larger slab: dynamic `Int16` `LOD2` quantization (`scaleXZ = 0.50 m`), adaptive GPU bake textures (`<= 4096 px`), universal desktop+mobile `bldgStreamer` LRU residency paired with whole-slab `lod2-skyline.jkst.gz`, and unified `Ilustrasi (Cel)` shading without duplicate World-B geometry.

**Tech Stack:** Three.js `0.180.0`, Vite `^6.3.5`, `motion` `12.43.0`, WebGL2 + Custom GLSL, WebAudio API + AudioWorklet, Node.js `v24.16.0` (`npm.cmd`), Python `3.12.0` (Overpass API OSM extraction), Copernicus DEM (Open-Meteo Elevation API).

**Spec:** `docs/superpowers/specs/2026-12-07-banjsim-design.md`

## Global Constraints

- Host OS is Windows PowerShell 5.1 where `npm.ps1` is blocked; run all npm scripts with `npm.cmd` and HTTPS git operations with `git -c http.sslBackend=openssl`.
- User git rule: **commit and push to `origin main` (`https://github.com/Mahdimaju/BanjSim.git`) every few files / at the end of every task.**
- Reference JakSim MIT source lives read-only at `C:\Users\majum\.gemini\antigravity\brain\cb660eba-122c-48b2-9877-021fbd3c1b18\scratch\JakSim-ref`. Preserve MIT attribution to `0xNihilist` / JakSim and OpenStreetMap ODbL attribution.
- Coordinate system locked to right-handed `1 Three.js unit = 1 meter`, `+X = East`, `+Y = Up`, `+Z = South`: `LON0 = 114.5913`, `LAT0 = -3.3186`, `KX = 111133.4`, `KZ = 110574.0`, `Qd = 0.5`, `slab = [-7400, -6000, 21600, 15700]` (`SW = 29000 m`, `SD = 21700 m`).
- Target platform (Option 1A): Desktop/laptop WebGL2 primary with compacted monolithic `public/data/banjarmasin.json.gz` (~8–12 MB gz, < 50 MB GitHub limit), universal `bldgStreamer` LRU, and `compiled/lod2-skyline.jkst.gz`; skip writing unused individual 512 m `.jkst.gz` tiles; `public/compiled/` stays gitignored and generated via `prebuild`.
- Terrain default mode: `'diorama'` (`y = 0` architectural datum, carved river bed `-1.75 m`, river water `-1.07 m`, DEM-driven shader cues + optional `?terrain=dem`).
- `Ilustrasi (Cel)` mode (Option 2A): unified cel/toon shaders (`CEL_*`) + ink outline + cel sky/post directly over Realism streaming geometry & Banjarmasin meshes; zero `world-b-arch.js` / `cel-world-geo.js` duplicate geometry.
- Zero `.glb` / Blender assets; zero `Math.random()` inside `src/world/` or `scripts/`; zero leftover Jakarta names, WIB clock, Monas/Istiqlal silhouettes, TransJakarta branding, or active KRL/MRT rails.
- Mechanical gates: `npm.cmd test`, `npm.cmd run audit:perf`, and `npm.cmd run build` must all pass.

## Review Focus

1. **`Int16` `LOD2` quantization clipping at slab extremities** — Bandara Syamsudin Noor (`x ≈ +19026, z ≈ +13667`) is ~13.9 km from slab midpoint `(7100, 4850)`; JakSim's `0.20 m` scale clamps at `±6.55 km` and crushes the airport. Pinned by `tests/large-slab-compiler.test.mjs` in Task 3.
2. **WebGL2 texture dimension overflow (`> 4096 px`) on 29 km slab** — Unscaled `surf` (`G2=2`) or `height` (`G4=4`) creates `7250 × 5425` textures that fail on standard GPUs and spike VRAM > 300 MB. Pinned by `tests/large-slab-compiler.test.mjs` in Task 3.
3. **OSM multipolygon river holes / un-carved Barito & Martapura channels** — Wide Kalimantan rivers (`natural=water`, `waterway=riverbank` relations) can disappear or invert winding if only linear `waterway=river` ways are extracted. Pinned by `tests/banjsim-data-integrity.test.mjs` (Task 2) and `tests/terrain-hydro.test.mjs` (Task 5).
4. **Rail-free simulation crash or orphan audio/crossings** — Removing KRL/MRT data from `banjarmasin.json.gz` leaves `RAILPL = []` and `TRAINS = []`, which can divide by zero or dereference empty arrays in `trains-peds-life.js`, `spatial-entities.js`, or `camera-picking-hud.js`. Pinned by `tests/banjsim-simulation.test.mjs` (Task 8) and `tests/banjsim-hud-audio.test.mjs` (Task 9).
5. **LOD0 ↔ LOD2 z-fighting & LRU memory leak during 29 km pan** — Panning from Siring `(0, 0)` to Bandara Syamsudin Noor `(19026, 13667)` must evict distant chunks once `mounted > maxResident` and suppress overlapping LOD2 geometry under mounted LOD0 chunks. Pinned by `tests/bldg-streaming-cel.test.mjs` (Task 4).

---

## File Structure

- **Root & Config:** `package.json`, `vite.config.js`, `vercel.json`, `.gitignore`, `LICENSE`, `AGENTS.md`, `index.html`, `public/favicon.*`, `public/assets/ground/*`, `public/audio/*`
- **Data & Offline Scripts:**
  - `scripts/fetch_banjarmasin_osm.py` — 30-tile Overpass extractor for full 29 × 21.7 km slab (`public/data/banjarmasin.json.gz`)
  - `scripts/fetch-banjarmasin-dem.mjs` — Copernicus DEM fetcher (`public/data/banjarmasin-dem.json`)
  - `scripts/compile-world.mjs`, `scripts/world-compiler/{city-bakes.mjs, bldg-tiles.mjs}` — Large-slab offline compiler (`pbr-bakes`, adaptive `wind-8dir`, `core-bakes`, `surf-height`, widened `lod2-skyline.jkst.gz`)
  - `scripts/compile-parcels.mjs` — Parcel metadata & trim-sheet compiler
  - `scripts/audit-invariants.mjs`, `scripts/lib/engine-invariants.mjs` — Strict perf & determinism gate
- **Core, Engine, Shaders, Post & Workers:** `src/core/*`, `src/data/{osm-loader.js, surf-loader.js}`, `src/engine/*`, `src/shaders/cel-shaders.js`, `src/post/pipeline.js`, `src/workers/*`, `src/styles/main.css`
- **World & Buildings:**
  - `src/world/{terrain-engine.js, ground.js, roads.js, road-corridor-intel.js, tile-stream-manager.js}`
  - `src/world/arch/*`, `src/world/vegetation/*`, `src/world/streetscape/{street-furniture.js, transit-decor.js}`
  - `src/world/buildings/{osm-buildings.js, building-mat.js, facade-modules.js, arch-primitives.js, commercial-kits.js, banjarmasin-retail-kits.js, banjarmasin-residential-kits.js, parcel-composer.js, place-emitter.js, place-streamer.js, site-surface-mat.js}`
  - `src/world/buildings/regional-grammars/banjarmasin-districts.js`
- **Banjarmasin Custom Procedural Landmarks (`src/world/landmarks/`):**
  - Shared toolkit: `toolkit.js`, `tectonic-grammar.js`, `ground-grammar.js`, `text-3d.js`, `official-logos.js`
  - `banjarmasin/siring-menara-bekantan.js`
  - `banjarmasin/sabilal-muhtadin.js`
  - `banjarmasin/jembatan-alalak-bridges.js`
  - `banjarmasin/duta-mall-civic.js`
  - `banjarmasin/pelabuhan-trisakti.js`
  - `banjarmasin/pasar-terapung.js`
  - `banjarmasin/bandara-syamsudin-noor.js`
- **Living City, Atmosphere, Audio, HUD & Entrypoint:**
  - `src/sim/{traffic.js, traffic-models.js, traffic-models-extra.js, fleet-livery.js, container-livery.js, banjarbakula-livery.js, trains-peds-life.js}`
  - `src/atmosphere/{sky-weather.js, clouds-aviation-precip.js, aviation.js, celestial-orrery.js}`
  - `src/audio/*`, `src/ui/camera-picking-hud.js`, `src/loop/{frame-loop.js, shadows-wind-aq.js}`, `src/main.js`
- **Tests:** Existing JakSim mechanical tests (`tests/arch-geometry.test.mjs`, `audit-self.test.mjs`, `determinism.test.mjs`, `geo-audit.test.mjs`, `resource-lifecycle.test.mjs`, `road-corridor-intel.test.mjs`, `spatial-containment.test.mjs`, `spatial-contract.test.mjs`, `terrain-hydro.test.mjs`, `tree-clearance.test.mjs`) + new BanjSim tests (`banjsim-datum.test.mjs`, `banjsim-data-integrity.test.mjs`, `large-slab-compiler.test.mjs`, `bldg-streaming-cel.test.mjs`, `banjsim-landmarks-wave1.test.mjs`, `banjsim-landmarks-wave2.test.mjs`, `banjsim-simulation.test.mjs`, `banjsim-hud-audio.test.mjs`).

---

### Task 1: Engine Baseline Port, BanjSim Datum, Config & Branding Scaffold

**Files:**
- Create: `package.json`, `vite.config.js`, `vercel.json`, `.gitignore`, `LICENSE`, `AGENTS.md`, `index.html`, `src/core/banjsim-datum.js`, `src/core/{dom.js, capabilities.js, math.js, cache.js, compiled-loader.js, jkbk-format.js, jkst-format.js, resource-registry.js, bench-harness.js}`, `src/data/{osm-loader.js, surf-loader.js}`, `src/engine/*`, `src/post/pipeline.js`, `src/shaders/cel-shaders.js`, `src/styles/main.css`, `src/workers/*`, `public/assets/ground/*`, `public/audio/*`, `public/favicon.*`
- Test: `tests/banjsim-datum.test.mjs`

**Interfaces:**
- Produces:
  - `src/core/banjsim-datum.js`: exports `BANJSIM_DATUM = Object.freeze({ LON0: 114.5913, LAT0: -3.3186, KX: 111133.4, KZ: 110574.0, QD: 0.5, SLAB: [-7400, -6000, 21600, 15700], START: [114.5922, -3.3182], TZ: 'Asia/Makassar', TZ_OFFSET_H: 8 })`, `toXZ(lon, lat) -> [x, z]`, `toLL(x, z) -> [lon, lat]`, `inSlab(x, z) -> boolean`, `BANJSIM_ANCHORS` (verified lat/lon coordinates of all hero Banjarmasin landmarks & BDJ runway endpoints).
  - `src/core/capabilities.js`: `createConfig(gpu)` with `start: BANJSIM_DATUM.START`, `zoom: { min: 0.045, max: 36, start: 1.35 }`, `hour: 7 + 41 / 60`.
  - `src/data/osm-loader.js`: `initOsmData(ctx)` loading `/data/banjarmasin.json.gz`, rendering `Banjarmasin ⁕ Diorama 3D`, WITA timestamp (`Asia/Makassar`), zero Jakarta `DROP_B`/`DROP_R` IDs.

- [ ] **Step 1: Write the failing datum & projection test**

```js
// tests/banjsim-datum.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { BANJSIM_DATUM, BANJSIM_ANCHORS, toXZ, toLL, inSlab } from '../src/core/banjsim-datum.js';

test('BANJSIM_DATUM projection round-trips and encloses all Banjarmasin + BDJ anchors', () => {
  assert.deepEqual(BANJSIM_DATUM.SLAB, [-7400, -6000, 21600, 15700]);
  for (const [name, [lon, lat]] of Object.entries(BANJSIM_ANCHORS)) {
    const [x, z] = toXZ(lon, lat);
    assert.equal(inSlab(x, z), true, `${name} (${x}, ${z}) must be strictly inside slab`);
    const [rlon, rlat] = toLL(x, z);
    assert.ok(Math.abs(rlon - lon) < 1e-6 && Math.abs(rlat - lat) < 1e-6, `${name} round-trip drift`);
  }
  const [ax, az] = toXZ(114.7625, -3.4422);
  assert.ok(ax > 18500 && ax < 19600 && az > 13200 && az < 14200, 'BDJ airport metric placement');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/banjsim-datum.test.mjs`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `src/core/banjsim-datum.js`.

- [ ] **Step 3: Port JakSim core scaffold & implement `src/core/banjsim-datum.js` + BanjSim branding**

Copy core non-Jakarta engine files (`vite.config.js`, `vercel.json`, `.gitignore`, `src/engine/`, `src/post/`, `src/shaders/`, `src/styles/`, `src/workers/`, `public/assets/ground/`, `public/audio/`) from `JakSim-ref`, create `LICENSE` (MIT preserving `0xNihilist` / JakSim copyright + BanjSim notice), update `package.json` (`name: "banjsim-diorama"`), `AGENTS.md` (BanjSim constitution), `index.html` (BanjSim SVG emblem featuring Menara Pandang / Rumah Bubungan Tinggi & river crest, WITA tooltips, Banjarmasin `Kerja`/`Jumat`/`CFD` labels, MIT credit footer), `src/core/dom.js` (Banjarmasin witty loading quips), `src/core/capabilities.js` (`zoom.min: 0.045`, `start: BANJSIM_DATUM.START`), and `src/data/osm-loader.js` (`/data/banjarmasin.json.gz`, `Asia/Makassar`, zero Jakarta way-ID filters). Install npm dependencies via `npm.cmd install`.

- [ ] **Step 4: Run datum test to verify it passes**

Run: `node --test tests/banjsim-datum.test.mjs`
Expected: PASS (all anchors inside slab, round-trip `< 1e-6`).

- [ ] **Step 5: Commit & push scaffold batches to GitHub**

Commit in 2–3 focused batches (config/core/datum, renderer/post/shaders/workers, public assets/branding) and push each batch with `git -c http.sslBackend=openssl push -u origin main`.

---

### Task 2: Full-Slab OSM & Copernicus DEM Extraction Pipeline (`29.0 × 21.7 km`)

**Files:**
- Create: `scripts/fetch_banjarmasin_osm.py`
- Create: `scripts/fetch-banjarmasin-dem.mjs`
- Generate: `public/data/banjarmasin.json.gz`, `public/data/banjarmasin-dem.json`
- Test: `tests/banjsim-data-integrity.test.mjs`

**Interfaces:**
- Consumes: `BANJSIM_DATUM` constants (`LON0=114.5913`, `LAT0=-3.3186`, `KX=111133.4`, `KZ=110574.0`, `QD=0.5`, `SLAB=[-7400,-6000,21600,15700]`).
- Produces:
  - `public/data/banjarmasin.json.gz`: JSON array `[META, ...records]` matching JakSim schema (`k` in `'b','r','a','p','l','w','trees','sig','xw','stop','flag','fount','bar','lu','art'`), with `a` records including `t: 'rw'` (runway), `'tw'` (taxiway), `'ap'` (apron), `'wa'` (multipolygon river/water polygons for Barito/Martapura/Kuin/Alalak).
  - `public/data/banjarmasin-dem.json`: `{ source, fetchedAt, slab, w: 48, h: 36, minASL, maxASL, siringASL, elevDm }`.

- [ ] **Step 1: Write the failing data-integrity test**

```js
// tests/banjsim-data-integrity.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';

test('banjarmasin.json.gz and banjarmasin-dem.json cover full 29x21.7km slab with rivers and BDJ aeroways', () => {
  const gz = fs.readFileSync('public/data/banjarmasin.json.gz');
  assert.ok(gz.length > 1_000_000 && gz.length < 45_000_000, 'gzip size sane and below GitHub 50MB warning');
  const raw = JSON.parse(zlib.gunzipSync(gz).toString('utf8'));
  const meta = raw[0];
  assert.deepEqual(meta.slab, [-7400, -6000, 21600, 15700]);
  const counts = {};
  let hasAero = false, hasWideWater = false, bdjBldgs = 0;
  for (let i = 1; i < raw.length; i++) {
    const r = raw[i];
    counts[r.k] = (counts[r.k] || 0) + 1;
    if (r.k === 'a' && (r.t === 'rw' || r.t === 'tw' || r.t === 'ap')) hasAero = true;
    if (r.k === 'a' && r.t === 'wa') hasWideWater = true;
    if (r.k === 'b' && r.r?.[0]?.length >= 6) {
      const x = r.r[0][0] * meta.q, z = r.r[0][1] * meta.q;
      if (x > 16000 && z > 11000) bdjBldgs++;
    }
  }
  assert.ok((counts.b || 0) >= 180000, `expected >=180k buildings, got ${counts.b}`);
  assert.ok((counts.r || 0) >= 15000, `expected >=15k roads, got ${counts.r}`);
  assert.ok((counts.w || 0) >= 400 && hasWideWater, 'rivers and wide river polygons must exist');
  assert.ok(hasAero && bdjBldgs >= 500, 'Bandara Syamsudin Noor aeroway and surrounding buildings must exist');

  const dem = JSON.parse(fs.readFileSync('public/data/banjarmasin-dem.json', 'utf8'));
  assert.deepEqual(dem.slab, [-7400, -6000, 21600, 15700]);
  assert.equal(dem.elevDm.length, dem.w * dem.h);
  assert.ok(dem.maxASL > dem.minASL && Number.isFinite(dem.siringASL));
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/banjsim-data-integrity.test.mjs`
Expected: FAIL (`ENOENT: public/data/banjarmasin.json.gz`).

- [ ] **Step 3: Write `scripts/fetch_banjarmasin_osm.py` and `scripts/fetch-banjarmasin-dem.mjs` and run them**

Implement `scripts/fetch_banjarmasin_osm.py` (6 × 5 = 30 tiles cached under scratch dir, multi-mirror Overpass failover, multipolygon ring assembly for `natural=water`/`waterway=riverbank`/`building` relations, `aeroway=runway|taxiway|apron|terminal|hangar` extraction, Liang-Barsky/Sutherland-Hodgman slab clipping, deterministic sorting by OSM ID) and `scripts/fetch-banjarmasin-dem.mjs` (48 × 36 Copernicus DEM via Open-Meteo Elevation API + morphological opening + 2-pass smoothing). Run both scripts to generate `public/data/banjarmasin.json.gz` and `public/data/banjarmasin-dem.json`.

- [ ] **Step 4: Run data-integrity test to verify it passes**

Run: `node --test tests/banjsim-data-integrity.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit & push data scripts and datasets to GitHub**

```powershell
git add scripts/fetch_banjarmasin_osm.py scripts/fetch-banjarmasin-dem.mjs public/data/banjarmasin.json.gz public/data/banjarmasin-dem.json tests/banjsim-data-integrity.test.mjs
git commit -m "feat(data): extract full 29x21.7km Banjarmasin-BDJ OSM and Copernicus DEM"
git -c http.sslBackend=openssl push origin main
```

---

### Task 3: Large-Slab Offline World & Parcel Compilers (`Int16` LOD2 Fix + Adaptive ≤ 4096 px Bakes)

**Files:**
- Create/Modify: `scripts/compile-world.mjs`, `scripts/world-compiler/city-bakes.mjs`, `scripts/world-compiler/bldg-tiles.mjs`, `scripts/compile-parcels.mjs`, `scripts/audit-invariants.mjs`, `scripts/lib/engine-invariants.mjs`, `src/workers/surf-core.js`, `src/core/compiled-loader.js`
- Test: `tests/large-slab-compiler.test.mjs`

**Interfaces:**
- Consumes: `public/data/banjarmasin.json.gz`, `public/data/banjarmasin-dem.json`, `src/core/jkst-format.js`, `src/core/jkbk-format.js`.
- Produces:
  - `compileOsmBuildingTiles(RAW, outDir, opts = { writePerTile: false })`: computes `lod2ScaleXZ = Math.max(0.20, Math.ceil(((Math.max(SW, SD) * 0.5) / 32000) * 20) / 20)` (`0.50 m` for 29 km slab), writes `public/compiled/lod2-skyline.jkst.gz`, skips unused 512 m tile files when `writePerTile === false`.
  - `buildSurfAndHeight({ ..., G2, G4 })` in `src/workers/surf-core.js`: accepts dynamic `G4` (capped so `HX <= 2048` and `HZ <= 2048`) and returns `{ NX, NZ, data, HX, HZ, hData, g4 }`.
  - `public/compiled/manifest.json`: includes `wind: { gw, gh, nd, scale, cs }`, `cityBakes.maps` (every texture `w <= 4096 && h <= 4096`), `bldgTiles.lod2: { url, meshes, bytesGz, scaleXZ }`.

- [ ] **Step 1: Write the failing large-slab compiler test**

```js
// tests/large-slab-compiler.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { decodeJKST } from '../src/core/jkst-format.js';

test('compiled BanjSim assets keep all textures <=4096px and encode BDJ without Int16 LOD2 clamping', () => {
  const manifest = JSON.parse(fs.readFileSync('public/compiled/manifest.json', 'utf8'));
  assert.deepEqual(manifest.slab, [-7400, -6000, 21600, 15700]);
  assert.ok(manifest.wind.gw <= 600 && manifest.wind.gh <= 600, 'wind grid scaled for 29km slab');
  for (const [name, info] of Object.entries(manifest.cityBakes.maps)) {
    assert.ok(info.w <= 4096 && info.h <= 4096, `${name} (${info.w}x${info.h}) exceeds 4096px`);
  }
  assert.ok(manifest.bldgTiles.lod2.scaleXZ >= 0.45, 'LOD2 scaleXZ must prevent Int16 overflow');
  const lod2Buf = zlib.gunzipSync(fs.readFileSync('public/' + manifest.bldgTiles.lod2.url));
  const decoded = decodeJKST(lod2Buf.buffer.slice(lod2Buf.byteOffset, lod2Buf.byteOffset + lod2Buf.byteLength));
  let maxX = -1e9, maxZ = -1e9, minX = 1e9, minZ = 1e9;
  for (const m of decoded.meshes) {
    const pos = m.attrs.position;
    for (let i = 0; i < pos.length; i += 3) {
      if (pos[i] < minX) minX = pos[i]; if (pos[i] > maxX) maxX = pos[i];
      if (pos[i + 2] < minZ) minZ = pos[i + 2]; if (pos[i + 2] > maxZ) maxZ = pos[i + 2];
    }
  }
  assert.ok(maxX > 18500 && maxZ > 13000, `LOD2 must reach BDJ airport; got max (${maxX}, ${maxZ})`);
  assert.ok(minX < -5000 && minZ < -4500, `LOD2 must reach North/West Banjarmasin; got min (${minX}, ${minZ})`);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/large-slab-compiler.test.mjs`
Expected: FAIL (`ENOENT: public/compiled/manifest.json`).

- [ ] **Step 3: Port and upgrade offline compilers + `surf-core.js` + `compiled-loader.js` and compile world**

Port `compile-world.mjs`, `city-bakes.mjs`, `bldg-tiles.mjs`, `compile-parcels.mjs`, `audit-invariants.mjs`, `engine-invariants.mjs`, `surf-core.js`, `compiled-loader.js`. Strip all Jakarta `ISTANA_BOUND`/`MA_BOUND`/`EXTRA_GREEN_POLYS`/`monasCenter`, replace with Banjarmasin civic green polygons (Siring/Sabilal, Taman Kamboja, Pulau Kembang), apply adaptive `CS`/`G_SDF`/`G2`/`G4` and `lod2ScaleXZ >= 0.50`, skip writing unused 512 m per-tile `.jkst.gz` files, update `loadPrebakedAssets` to decode `lod2-skyline.jkst.gz` in the worker pool. Run `npm.cmd run compile:world` and `npm.cmd run compile:parcels`.

- [ ] **Step 4: Run compiler test to verify it passes**

Run: `node --test tests/large-slab-compiler.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit & push compiler modules to GitHub**

```powershell
git add scripts/ src/workers/surf-core.js src/core/compiled-loader.js tests/large-slab-compiler.test.mjs
git commit -m "feat(compiler): upgrade world and parcel compilers for 29km BanjSim slab"
git -c http.sslBackend=openssl push origin main
```

---

### Task 4: Universal Building Streamer, Whole-Slab LOD2 Skyline & Unified `Ilustrasi (Cel)` Pipeline

**Files:**
- Create: `src/world/buildings/regional-grammars/banjarmasin-districts.js`, `src/world/buildings/{osm-buildings.js, building-mat.js, facade-modules.js, arch-primitives.js, commercial-kits.js, banjarmasin-retail-kits.js, banjarmasin-residential-kits.js, parcel-composer.js, place-emitter.js, place-streamer.js, site-surface-mat.js}`, `src/world/tile-stream-manager.js`, `src/world/arch/*`
- Modify: `src/shaders/cel-shaders.js`, `src/post/pipeline.js`
- Test: `tests/bldg-streaming-cel.test.mjs`

**Interfaces:**
- Consumes: `ctx.PREBAKED.lod2`, `ctx.tileStream`, `BANJSIM_DATUM`, `CEL_LIGHTING_GLSL`, `CEL_BUILDING_GLSL`.
- Produces:
  - `resolveBanjarmasinDistrict(cx, cz, zone)` & `resolveResidentialTier(district, zone, typ, A, h)` in `banjarmasin-districts.js`.
  - `ctx.bldgStreamer = { update(camX, camZ, camZoom, curFrame), getStats() }` active on BOTH desktop (`CH = 560 m`, `maxResident = 88`, `keepCpuPick = true`) and mobile (`maxResident = 15..26`), plus `ctx.LOD2_MESH` with radial `uLod0Clip` uniform (zero z-fighting with mounted `LOD0` chunks).
  - `ctx.applyWorldModeVisibility(inCel, force)` driving unified `uCel` shading + crease-ink outlines + cel sky/post without creating `World B` duplicate meshes.

- [ ] **Step 1: Write the failing streaming & unified Cel test**

```js
// tests/bldg-streaming-cel.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveBanjarmasinDistrict } from '../src/world/buildings/regional-grammars/banjarmasin-districts.js';
import { createChunkResidencyController } from '../src/world/tile-stream-manager.js';

test('Banjarmasin district resolver covers downtown, port, A. Yani, and BDJ airport', () => {
  assert.equal(resolveBanjarmasinDistrict(0, 0), 'siring_civic');
  assert.equal(resolveBanjarmasinDistrict(-3800, 1700), 'trisakti_port');
  assert.equal(resolveBanjarmasinDistrict(19026, 13667), 'syamsudin_noor_airport');
});

test('universal bldgStreamer LRU controller enforces maxResident across 29km Siring->BDJ pan', () => {
  const chunks = [];
  for (let ix = 0; ix < 12; ix++) for (let iz = 0; iz < 10; iz++) {
    chunks.push({ id: `${ix}_${iz}`, tx: ix * 2000, tz: iz * 1500, mounted: false, lastFrame: 0 });
  }
  const ctrl = createChunkResidencyController(chunks, { maxResident: 16, baseLoadR: 3200, keepPad: 800 });
  for (let f = 1; f <= 40; f++) ctrl.step(0, 0, f, 4);
  assert.ok(ctrl.mountedCount <= 16 && ctrl.mountedCount > 0);
  for (let f = 41; f <= 120; f++) ctrl.step(19026, 13667, f, 4);
  assert.ok(ctrl.mountedCount <= 16, 'LRU must cap resident chunks after long pan');
  assert.ok(ctrl.evictedCount > 0, 'distant Siring chunks must evict after panning to BDJ');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/bldg-streaming-cel.test.mjs`
Expected: FAIL (`ERR_MODULE_NOT_FOUND`).

- [ ] **Step 3: Implement Banjarmasin building grammars, universal `bldgStreamer` + `LOD2` crossfade, and unified Cel mode**

Port `src/world/arch/*` and `src/world/buildings/*` (replacing Jakarta district/retail/apartment kits with Banjarmasin equivalents: `banjarmasin-districts.js`, `banjarmasin-retail-kits.js`, `banjarmasin-residential-kits.js` featuring Kalimantan pitched metal/terracotta roofs, Banjar riverside stilted houses, and A. Yani ruko strips). Export `createChunkResidencyController` in `tile-stream-manager.js`, wire universal `bldgStreamer` + `LOD2_MESH` radial `uLod0Clip` crossfade in `osm-buildings.js` & `building-mat.js`, and wire unified `uCel` + screen-space crease-ink outline in `cel-shaders.js` & `pipeline.js` (zero `world-b-arch.js` duplication). Port existing JakSim arch/geometry unit tests (`arch-geometry.test.mjs`, `geo-audit.test.mjs`, `spatial-containment.test.mjs`, `spatial-contract.test.mjs`, `resource-lifecycle.test.mjs`, `determinism.test.mjs`).

- [ ] **Step 4: Run streaming, Cel, and geometry tests to verify they pass**

Run: `node --test tests/bldg-streaming-cel.test.mjs tests/arch-geometry.test.mjs tests/geo-audit.test.mjs tests/spatial-contract.test.mjs tests/resource-lifecycle.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit & push in clean batches to GitHub**

Commit `src/world/arch/` + `tile-stream-manager.js`, then `src/world/buildings/` + shaders/pipeline + tests, pushing after each commit.

---

### Task 5: Terrain, *Kota Seribu Sungai* Hydrology, Roads, Bridges & Airport Paving

**Files:**
- Create/Modify: `src/world/terrain-engine.js`, `src/world/ground.js`, `src/world/roads.js`, `src/world/road-corridor-intel.js`, `src/world/vegetation/{trees-wind-bakes.js, tree-clearance.js}`, `src/world/streetscape/{street-furniture.js, transit-decor.js}`
- Test: `tests/terrain-hydro.test.mjs`, `tests/tree-clearance.test.mjs`, `tests/road-corridor-intel.test.mjs`

**Interfaces:**
- Consumes: `REC.a` (including `wa`, `rw`, `tw`, `ap`), `REC.w`, `REC.r`, `ctx.PREBAKED.cityBakes.{envSdf, terrainDem}`, `BANJSIM_DATUM`.
- Produces:
  - `ctx.terrain` (`getGroundY`, `getDemASL`, `getHydroCarve`) locked to `'diorama'` datum with flat boxes covering Siring/Sabilal, Duta Mall, Pelabuhan Trisakti, and Bandara Syamsudin Noor Runway 10/28 + apron.
  - `ctx.RIVERPL` (navigable river polylines for Sungai Barito, Sungai Martapura, Sungai Kuin, Sungai Alalak used by klotok/jukung/barge fleet).
  - `ctx.ROADS` & `ctx.WATER_MESHES` with alluvial Kalimantan river water shading, concrete `siring` walls, Banjarmasin bridge deck elevations (Alalak, Merdeka, Dewi, Pasar Lama, Antasari, Basirih, Flyover Gatot Subroto), and paved `aeroway` Runway 10/28 + taxiways + apron.

- [ ] **Step 1: Write/adapt the failing terrain, hydrology & tree-clearance tests**

Update `tests/terrain-hydro.test.mjs` so assertions target `BANJSIM_DATUM.SLAB`, verify `mode: 'diorama'` returns `y === 0` at Menara Pandang `(199, -196)` and Bandara Syamsudin Noor Runway 10/28 `(19026, 13667)`, and returns carved `y < -1.0` inside Sungai Barito/Martapura channel cells.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/terrain-hydro.test.mjs`
Expected: FAIL (`ERR_MODULE_NOT_FOUND` or Jakarta slab mismatch).

- [ ] **Step 3: Implement localized terrain, river hydrology, roads/bridges, vegetation & streetscape**

Port & clean-localize `terrain-engine.js`, `ground.js` (alluvial warm-silt river water tint + concrete `siring` embankments + Banjarmasin `FLAT_BOXES` + `aeroway` runway/taxiway/apron paving), `roads.js` (strip all Jakarta way-ID overrides; add clean OSM-matched bridge arches/elevations for Jembatan Sungai Alalak, Merdeka, Dewi, Pasar Lama, Antasari, Basirih & Flyover Gatot Subroto; `CH_ROAD = 1200`), `road-corridor-intel.js`, `vegetation/*` (adapt tree species & wind grid sizing to `manifest.wind`), and `streetscape/*` (Trans Banjarbakula BRT shelters + Banjarmasin streetlamps/signs, zero TransJakarta/Jaksel code).

- [ ] **Step 4: Run terrain, tree-clearance & road-corridor tests to verify they pass**

Run: `node --test tests/terrain-hydro.test.mjs tests/tree-clearance.test.mjs tests/road-corridor-intel.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit & push terrain/hydro/roads/vegetation to GitHub**

Commit in 2 clean batches (terrain + ground + roads; vegetation + streetscape + tests) and push each to `origin main`.

---

### Task 6: Banjarmasin Hero Landmarks Wave 1 — Civic Waterfront & Iconic Bridges

**Files:**
- Create: `src/world/landmarks/{toolkit.js, tectonic-grammar.js, ground-grammar.js, text-3d.js, official-logos.js}`
- Create: `src/world/landmarks/banjarmasin/siring-menara-bekantan.js`
- Create: `src/world/landmarks/banjarmasin/sabilal-muhtadin.js`
- Create: `src/world/landmarks/banjarmasin/jembatan-alalak-bridges.js`
- Test: `tests/banjsim-landmarks-wave1.test.mjs`

**Interfaces:**
- Consumes: `ctx.LMK`, `tectonic-kernel.js` (`PLINTH_EMBED_Y = -0.15`, `safeInset`, `emitCappedHollowParapetToGB`), `BANJSIM_ANCHORS`, `toXZ`.
- Produces:
  - `initSiringMenaraBekantan(ctx)`: Menara Pandang 4-tier viewing tower (`-3.31683, 114.59309`), Siring Jl. Kapten Pierre Tendean waterfront promenade & klotok jetty, sculpted bronze-patina Patung Bekantan (`-3.31443, 114.59225`) with animated fountain water arc, Rumah Anno 1925 heritage building, and `BANJARMASIN_CURATION` OSM ID suppressions.
  - `initSabilalMuhtadin(ctx)`: Masjid Raya Sabilal Muhtadin (`-3.31901, 114.59125`) with grand tiered copper-gold main dome, flanking domes, arched colonnades, 4 corner minarets + 45 m main minaret, courtyard plaza & reflecting pools.
  - `initJembatanAlalakBridges(ctx)`: Jembatan Sungai Alalak (`-3.27720, 114.58970`) curved S-plan asymmetric cable-stayed twin-pylon arches + stay cable arrays + night LED glow, plus structural bridge accents for Jembatan Merdeka, Dewi, Pasar Lama, Antasari, Basirih & Flyover A. Yani Km 4.5.

- [ ] **Step 1: Write the failing Wave 1 landmarks test**

```js
// tests/banjsim-landmarks-wave1.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { getWave1LandmarkSpecs } from '../src/world/landmarks/banjarmasin/siring-menara-bekantan.js';
import { getSabilalSpec } from '../src/world/landmarks/banjarmasin/sabilal-muhtadin.js';
import { getAlalakBridgeSpec } from '../src/world/landmarks/banjarmasin/jembatan-alalak-bridges.js';
import { inSlab } from '../src/core/banjsim-datum.js';

test('Wave 1 Banjarmasin landmarks anchor to verified coordinates inside slab with grounded plinths', () => {
  const siring = getWave1LandmarkSpecs();
  const sabilal = getSabilalSpec();
  const alalak = getAlalakBridgeSpec();
  for (const spec of [siring.menaraPandang, siring.patungBekantan, sabilal, alalak]) {
    assert.equal(inSlab(spec.cx, spec.cz), true, `${spec.name} inside slab`);
    assert.ok(spec.plinthY <= -0.15, `${spec.name} must embed plinth <= -0.15m`);
    assert.ok(spec.heightM >= 8, `${spec.name} realistic elevation`);
  }
  assert.ok(sabilal.mainMinaretH >= 40 && alalak.pylonH >= 28);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/banjsim-landmarks-wave1.test.mjs`
Expected: FAIL (`ERR_MODULE_NOT_FOUND`).

- [ ] **Step 3: Port landmark toolkit and build Wave 1 Banjarmasin procedural landmark modules**

Port `toolkit.js`, `tectonic-grammar.js`, `ground-grammar.js`, `text-3d.js`, `official-logos.js` (stripping Jakarta logos). Implement `siring-menara-bekantan.js`, `sabilal-muhtadin.js`, and `jembatan-alalak-bridges.js` strictly obeying `AGENTS.md` tectonic rules (merged `LMK` bins, `-0.15 m` plinth embed, `>= 0.45 m` glazing recess, night uplighting, `registerParcelExclusion`, zero `Math.random()`).

- [ ] **Step 4: Run Wave 1 landmark test to verify it passes**

Run: `node --test tests/banjsim-landmarks-wave1.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit & push Wave 1 landmarks to GitHub**

```powershell
git add src/world/landmarks/ tests/banjsim-landmarks-wave1.test.mjs
git commit -m "feat(landmarks): add Siring Menara Pandang, Bekantan, Sabilal Muhtadin, and Jembatan Alalak"
git -c http.sslBackend=openssl push origin main
```

---

### Task 7: Banjarmasin Hero Landmarks Wave 2 — Duta Mall, Pelabuhan Trisakti, Pasar Terapung & Bandara Syamsudin Noor

**Files:**
- Create: `src/world/landmarks/banjarmasin/duta-mall-civic.js`
- Create: `src/world/landmarks/banjarmasin/pelabuhan-trisakti.js`
- Create: `src/world/landmarks/banjarmasin/pasar-terapung.js`
- Create: `src/world/landmarks/banjarmasin/bandara-syamsudin-noor.js`
- Test: `tests/banjsim-landmarks-wave2.test.mjs`

**Interfaces:**
- Consumes: `ctx.LMK`, `tectonic-kernel.js`, `BANJSIM_ANCHORS`, `toXZ`, OSM `aeroway` runway/apron records.
- Produces:
  - `initDutaMallCivic(ctx)`: Duta Mall Banjarmasin + Mercure Hotel (`-3.32336, 114.60356`), Balai Kota Banjarmasin (Banjar-roofed civic hall), RSUD Ulin, Bundaran Liang Anggang monument.
  - `initPelabuhanTrisakti(ctx)`: Pelabuhan Trisakti (`-3.33417, 114.55694`) quay aprons, 4 sculpted STS container gantry cranes with warning beacons, multi-color shipping container stacks, port warehouses, moored cargo vessels/barges.
  - `initPasarTerapung(ctx)`: Pasar Terapung Muara Kuin (`-3.29167, 114.56792`) & Siring moored colorful jukung clusters + timber jetties + stilted kayu ulin Rumah Banjar / lanting riverside houses.
  - `initBandaraSyamsudinNoor(ctx)` + `BDJ_RUNWAY_SPEC`: Bandara Internasional Syamsudin Noor (`-3.4422, 114.7625`) faceted diamond (*intan*) & *jukung* wave terminal roof, glazed concourse, 6 garbarata jetbridges, ATC control tower with rotating radar & aviation beacon, cargo/hangars, 2,500 m × 45 m Runway 10/28 (`10`/`28` markings, piano keys, touchdown zones, parallel taxiways, apron bays with parked jets, night runway edge/centerline/PAPI/approach lights). Exports `BDJ_RUNWAY_SPEC = { cx, cz, headingRad, lengthM, widthM, thresh10, thresh28, apronCenter }` consumed by Task 8 (`aviation.js`).

- [ ] **Step 1: Write the failing Wave 2 landmarks test**

```js
// tests/banjsim-landmarks-wave2.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { BDJ_RUNWAY_SPEC } from '../src/world/landmarks/banjarmasin/bandara-syamsudin-noor.js';
import { getTrisaktiSpec } from '../src/world/landmarks/banjarmasin/pelabuhan-trisakti.js';
import { getDutaMallSpec } from '../src/world/landmarks/banjarmasin/duta-mall-civic.js';
import { getPasarTerapungSpecs } from '../src/world/landmarks/banjarmasin/pasar-terapung.js';
import { inSlab } from '../src/core/banjsim-datum.js';

test('Wave 2 landmarks including BDJ Runway 10/28 thresholds lie strictly inside slab with realistic dimensions', () => {
  assert.equal(inSlab(BDJ_RUNWAY_SPEC.cx, BDJ_RUNWAY_SPEC.cz), true);
  assert.equal(inSlab(BDJ_RUNWAY_SPEC.thresh10[0], BDJ_RUNWAY_SPEC.thresh10[1]), true);
  assert.equal(inSlab(BDJ_RUNWAY_SPEC.thresh28[0], BDJ_RUNWAY_SPEC.thresh28[1]), true);
  assert.ok(BDJ_RUNWAY_SPEC.lengthM >= 2400 && BDJ_RUNWAY_SPEC.widthM >= 45);
  assert.equal(inSlab(getTrisaktiSpec().cx, getTrisaktiSpec().cz), true);
  assert.equal(inSlab(getDutaMallSpec().cx, getDutaMallSpec().cz), true);
  for (const pt of getPasarTerapungSpecs()) assert.equal(inSlab(pt.cx, pt.cz), true);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/banjsim-landmarks-wave2.test.mjs`
Expected: FAIL (`ERR_MODULE_NOT_FOUND`).

- [ ] **Step 3: Implement Wave 2 procedural landmark modules**

Build `duta-mall-civic.js`, `pelabuhan-trisakti.js`, `pasar-terapung.js`, and `bandara-syamsudin-noor.js` (anchoring `BDJ_RUNWAY_SPEC` directly to the extracted OSM runway centerline from `banjarmasin.json.gz` with verified fallback coordinates `-3.4422, 114.7625`, heading ~`100°/280°`).

- [ ] **Step 4: Run Wave 2 landmark test to verify it passes**

Run: `node --test tests/banjsim-landmarks-wave2.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit & push Wave 2 landmarks to GitHub**

```powershell
git add src/world/landmarks/banjarmasin/ tests/banjsim-landmarks-wave2.test.mjs
git commit -m "feat(landmarks): add Duta Mall, Pelabuhan Trisakti, Pasar Terapung, and Bandara Syamsudin Noor"
git -c http.sslBackend=openssl push origin main
```

---

### Task 8: Banjarmasin Living Simulation — Traffic, Klotok/Jukung River Fleet, Runway 10/28 Aviation & WITA Sky

**Files:**
- Create: `src/sim/{traffic.js, traffic-models.js, traffic-models-extra.js, fleet-livery.js, container-livery.js, banjarbakula-livery.js, trains-peds-life.js}`
- Create: `src/atmosphere/{sky-weather.js, clouds-aviation-precip.js, aviation.js, celestial-orrery.js}`
- Test: `tests/banjsim-simulation.test.mjs`

**Interfaces:**
- Consumes: `BDJ_RUNWAY_SPEC` (Task 7), `ctx.RIVERPL` (Task 5), `ctx.ROADS` (Task 5), `BANJSIM_DATUM`.
- Produces:
  - `getWitaHour(date?) -> number` in `sky-weather.js` (UTC+8 `Asia/Makassar`, solar latitude `-3.3186° S`).
  - `evaluateBdjFlightProfile(phase01, runwaySpec)` in `aviation.js` returning `{ x, y, z, pitch, yaw, gearDown, landingLights, contrail }` for live Runway 10/28 approach, flare, touchdown, rollout, and takeoff climb cycles.
  - `initTraffic(ctx)`: Banjarmasin hotspots & chokepoints, **Trans Banjarbakula** BRT + yellow **angkot Banjarmasin**, heavy container trucks on Trisakti ↔ Lingkar Selatan ↔ A. Yani, WITA `CITY_SCHED` (`Kerja`, `Jumat` → Masjid Raya Sabilal Muhtadin, `CFD` → Siring Piere Tendean / Sudirman–Lambung Mangkurat).
  - `initCloudsAviationPrecip(ctx)`: sculpted **klotok** (curved wooden canopy + warm lantern), **jukung** canoes, and **Barito tug/coal barges** on `ctx.RIVERPL`, plus volumetric clouds, localized tropical rain cells, and lightning.
  - `initTrainsPedsLife(ctx)`: cleanly disables railway loops (`ctx.TRAINS = []`, zero rail dereference crashes) while spawning lively pedestrians, umbrellas-in-rain, and night culinary PKL clusters at Siring, Sabilal Muhtadin, Duta Mall, Pasar Lama, Kayu Tangi, and BDJ terminal forecourt.

- [ ] **Step 1: Write the failing simulation test**

```js
// tests/banjsim-simulation.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { getWitaHour } from '../src/atmosphere/sky-weather.js';
import { evaluateBdjFlightProfile } from '../src/atmosphere/aviation.js';
import { BDJ_RUNWAY_SPEC } from '../src/world/landmarks/banjarmasin/bandara-syamsudin-noor.js';

test('WITA clock uses UTC+8 and BDJ flight profile aligns smoothly to Runway 10/28 touchdown and takeoff', () => {
  const h = getWitaHour(new Date('2026-12-07T00:30:00Z'));
  assert.ok(Math.abs(h - 8.5) < 0.01, `expected 08:30 WITA, got ${h}`);
  const approach = evaluateBdjFlightProfile(0.15, BDJ_RUNWAY_SPEC);
  const touch = evaluateBdjFlightProfile(0.45, BDJ_RUNWAY_SPEC);
  const climb = evaluateBdjFlightProfile(0.85, BDJ_RUNWAY_SPEC);
  assert.ok(approach.y > 40 && approach.gearDown === true, 'final approach descends with gear down');
  assert.ok(touch.y <= 3.5 && touch.y >= 0, 'touchdown meets runway datum cleanly');
  assert.ok(climb.y > 80, 'departure climbs above runway');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/banjsim-simulation.test.mjs`
Expected: FAIL (`ERR_MODULE_NOT_FOUND`).

- [ ] **Step 3: Port and localize simulation & atmosphere modules**

Implement `src/sim/*` (replacing TransJakarta livery with `banjarbakula-livery.js`, adding yellow angkot & Trisakti container weights, gating out KRL/MRT rails cleanly with `TRAINS = []`) and `src/atmosphere/*` (WITA clock & `-3.32° S` solar mechanics, klotok/jukung/Barito barge river fleet, and Runway 10/28 commercial jet operations).

- [ ] **Step 4: Run simulation test to verify it passes**

Run: `node --test tests/banjsim-simulation.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit & push simulation and atmosphere in 2 batches to GitHub**

Commit `src/sim/` first and push, then `src/atmosphere/` + `tests/banjsim-simulation.test.mjs` and push.

---

### Task 9: HUD, District Labels, Minimap, Spatial Audio & Entrypoint Wiring (`src/main.js`)

**Files:**
- Create: `src/ui/banjsim-districts-hud.js`, `src/ui/camera-picking-hud.js`, `src/audio/*`, `src/loop/{frame-loop.js, shadows-wind-aq.js}`, `src/main.js`
- Test: `tests/banjsim-hud-audio.test.mjs`

**Interfaces:**
- Consumes: All world, landmark, simulation, atmosphere, and post-pipeline `init*` functions; `ctx.bldgStreamer`; `BANJSIM_DATUM`.
- Produces:
  - `BANJSIM_DISTRICTS` (`AREA_LBL` covering 17 real Banjarmasin–Bandara Syamsudin Noor districts) and `resolveAreaLabel(x, z)` in `camera-picking-hud.js`.
  - `BANJSIM_ACOUSTIC_ZONES` in `src/audio/acoustic-gis.js` (Barito/Martapura river & klotok ambience, Runway 10/28 jet takeoff/landing rumble, Pasar Lama/Terapung market, A. Yani arterial traffic, Pulau Kembang/Siring birds, zero railway audio tracks).
  - Complete `src/main.js` booting Stage 0 (core Siring/Menara Pandang/Bekantan + Masjid Raya Sabilal Muhtadin + Jembatan Alalak + Bandara Syamsudin Noor so Frame 1 shows hero anchors immediately) and Stage 1 budgeted hydration (Duta Mall, Pelabuhan Trisakti, Pasar Terapung, street furniture, transit decor, pedestrians), with `frame-loop.js` pumping `ctx.bldgStreamer.update(CAM.cur.x, CAM.cur.z, CAM.cur.zoom, frame)` every frame.

- [ ] **Step 1: Write the failing HUD & audio test**

```js
// tests/banjsim-hud-audio.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveAreaLabel, BANJSIM_DISTRICTS } from '../src/ui/banjsim-districts-hud.js';
import { toXZ } from '../src/core/banjsim-datum.js';

test('HUD district labels cover key Banjarmasin and BDJ airport coordinates with zero Jakarta leftovers', () => {
  assert.ok(BANJSIM_DISTRICTS.length >= 15);
  for (const d of BANJSIM_DISTRICTS) {
    assert.equal(/Monas|Thamrin|Sudirman|SCBD|Senayan|Menteng|Gambir/i.test(d.name), false, `Jakarta leak: ${d.name}`);
  }
  assert.match(resolveAreaLabel(...toXZ(114.5931, -3.3168)), /Siring|Banjarmasin Tengah/i);
  assert.match(resolveAreaLabel(...toXZ(114.7625, -3.4422)), /Syamsudin Noor|Landasan Ulin/i);
  assert.match(resolveAreaLabel(...toXZ(114.5569, -3.3342)), /Trisakti|Basirih/i);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/banjsim-hud-audio.test.mjs`
Expected: FAIL (`ERR_MODULE_NOT_FOUND`).

- [ ] **Step 3: Port and localize HUD, spatial audio, frame loop & `src/main.js`**

Implement `src/ui/banjsim-districts-hud.js`, `src/ui/camera-picking-hud.js` (full 29 × 21.7 km aspect-fit minimap, dynamic Ortho/Persp near/far depth tightening for `SLAB_DIAG ≈ 36,220 m`, WITA live toggle, unified `Realism ↔ Ilustrasi` toggle), `src/audio/*` (localized acoustic zones, rail foley silenced), `src/loop/{frame-loop.js, shadows-wind-aq.js}` (calling universal `ctx.bldgStreamer.update`), and `src/main.js`.

- [ ] **Step 4: Run full automated check suite (`npm.cmd run check`)**

Run: `npm.cmd test; npm.cmd run audit:perf; npm.cmd run build`
Expected: ALL tests PASS, `audit-invariants.mjs --strict` exits `0`, and `vite build` succeeds cleanly.

- [ ] **Step 5: Commit & push HUD, audio, frame loop, and entrypoint to GitHub**

Commit in 2 clean batches (`src/audio/`, then `src/ui/` + `src/loop/` + `src/main.js` + test) and push each to `origin main`.

---

### Task 10: End-to-End Live Browser Visual Inspection & Final Polish

**Files:**
- Inspect/Fix as needed across `src/world/`, `src/ui/`, `src/atmosphere/`, `src/shaders/`

**Interfaces:**
- Consumes: Built production bundle (`dist/`) served via `npm.cmd run preview` on `http://127.0.0.1:8098/`.

- [ ] **Step 1: Start local preview server and inspect live app via `browser` subagent**

Launch `npm.cmd run preview` (`IsDaemon: true`) and delegate browser inspection to capture & verify:
1. Boot time, loading screen (BanjSim emblem + Banjarmasin road ripple + WITA quips), and **zero console/WebGL errors**.
2. Full-slab overview (`zoom ~ 0.05`) showing entire 29.0 × 21.7 km Banjarmasin → Sungai Barito/Martapura → Jl. A. Yani → Bandara Syamsudin Noor.
3. Close-up views of: **Menara Pandang / Siring & Patung Bekantan**, **Masjid Raya Sabilal Muhtadin**, **Jembatan Sungai Alalak**, **Duta Mall**, **Pelabuhan Trisakti**, **Pasar Terapung Muara Kuin**, and **Bandara Internasional Syamsudin Noor** (diamond/jukung terminal, ATC tower, Runway 10/28, active aircraft).
4. Interactive mode checks: `Persp` mode, `Ilustrasi (Cel)` mode (confirming unified cel shading + ink outlines work cleanly across overview & close-up), Night mode (`21:00`), `Badai` thunderstorm & lightning, `Jumat` / `CFD` schedules, minimap click jump (Siring → Bandara Syamsudin Noor) confirming `bldgStreamer` LRU mounts BDJ `LOD0` chunks smoothly with zero z-fighting.

- [ ] **Step 2: Fix any visual, spatial, or performance issues found in inspection**

Apply targeted fixes for any clipping, floating plinths, water-bank gaps, shader artifacts, or console warnings uncovered in Step 1, then re-verify screenshots.

- [ ] **Step 3: Re-run full mechanical verification gate**

Run: `npm.cmd test; npm.cmd run audit:perf; npm.cmd run build`
Expected: 100% PASS, exit code `0`.

- [ ] **Step 4: Final commit & push to GitHub**

```powershell
git add -A
git commit -m "chore: polish BanjSim visuals and verify full-slab build"
git -c http.sslBackend=openssl push origin main
```
