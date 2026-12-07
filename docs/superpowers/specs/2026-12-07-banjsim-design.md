# BanjSim — Design Specification

**Date:** 2026-12-07  
**Project:** BanjSim (Banjarmasin Real-Time 3D Architectural Diorama & Living-City Simulation)  
**Base Reference:** [JakSim](https://github.com/alexandephilia/JakSim) (MIT License, created by `0xNihilist`)  
**Workspace:** `d:\KULIAH\SEMESTER 3\TUGAS WEB PA LATIF\14 hari\BanjSim`

---

## 1. Intent & Why

Build **BanjSim**, a 1:1 visual, interactive, and simulation-parity adaptation of **JakSim** localized completely to **the entire City of Banjarmasin through Syamsudin Noor International Airport (BDJ)** in South Kalimantan, Indonesia.

The user wants BanjSim to look, feel, and behave **identically to JakSim** (tilt-shift modern SimCity architectural diorama in WebGL2 / Three.js r180, custom GLSL shaders, Realism & Ilustrasi/Cel modes, Ortho & Perspective cameras, 5-phase sky & time-of-day, volumetric clouds, localized rain & thunderstorm lightning, spatial WebAudio, multi-modal living traffic, minimap, and HUD) while retaining **100% complete OpenStreetMap building coverage** across the entire rectangular diorama slab from West/North Banjarmasin all the way to Bandara Internasional Syamsudin Noor — with authentic *Kota Seribu Sungai* (City of a Thousand Rivers) identity and handcrafted procedural 3D landmarks.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
1. **1:1 JakSim Engine & Experience Parity:** Preserve JakSim's WebGL2/Three.js r180 renderer, PBR/PCSS/GTAO/Kawase Bloom/AgX pipeline, `Ilustrasi (Cel)` mode, `Ortho`/`Persp` toggle, glassmorphic dock HUD, compass, dynamic scale bar, minimap navigation, hover/click building picking, wind visualization layer, and spatial WebAudio engine.
2. **100% Complete OSM Building Coverage Across Full Banjarmasin → Bandara Syamsudin Noor:**
   - Full North-up rectangular slab covering all 5 kecamatan of Kota Banjarmasin (Tengah, Utara, Selatan, Timur, Barat), Sungai Barito & Pulau Kembang, Pelabuhan Trisakti, Jembatan Sungai Alalak, corridor Jl. A. Yani Km 1–25 & Lingkar Selatan / Jl. Gubernur Syarkawi, Kertak Hanyar, Gambut, Liang Anggang, Landasan Ulin, and **Bandara Internasional Syamsudin Noor (BDJ)**.
   - Real OpenStreetMap extract (~258,423 building ways, ~22,712 road ways, ~940 waterways, ~104 water polygons, plus `aeroway` runways/taxiways/aprons) with **zero corners trimmed or omitted**.
   - Real bare-earth **Copernicus DEM** data via Open-Meteo Elevation API integrated in JakSim's `'diorama'` datum (`y = 0` architectural grade with physically carved river channels/embankments, DEM-driven soil/valley-moisture/slope shading & park relief, plus optional `?terrain=dem`).
3. **Large-Slab Performance & Stability (12× Area of JakSim):**
   - Because the slab is **29.0 km × 21.7 km (~629 km²)** vs. JakSim's **5.6 km × 9.1 km (~51.5 km²)** and contains **~2.7× more buildings**, upgrade the offline compiler and runtime so Frame 1 loads rapidly, VRAM stays within WebGL2 limits (every baked texture ≤ `4096 px`), and panning smoothly streams high-detail buildings anywhere from Pulau Kembang to Runway 10/28 without freezing or crashing.
4. **Authentic Banjarmasin Localization & Hero Landmarks (100% Procedural Code, Zero `.glb`):**
   - Full rebranding (**BanjSim · Banjarmasin ⁕ Diorama 3D**), custom Banjarmasin SVG emblem & loader silhouette (Menara Pandang / Rumah Bubungan Tinggi + skyline), witty Banjarmasin loading quips, **WITA (`Asia/Makassar`, UTC+8)** live clock, and proper MIT attribution to JakSim / `0xNihilist`.
   - Custom procedural 3D architectural hero landmarks anchored to real OSM footprints:
     1. **Menara Pandang Siring & Patung Bekantan** (Jl. Kapten Pierre Tendean waterfront promenade, viewing tower, iconic Bekantan fountain statue, klotok pier).
     2. **Masjid Raya Sabilal Muhtadin** (grand tiered copper/gold dome, 4 corner minarets + tall central minaret, courtyard plaza on ex-Benteng Tatas).
     3. **Jembatan Sungai Alalak (Jembatan Basit)** (iconic asymmetric curved cable-stayed bridge spanning Sungai Alalak).
     4. **Duta Mall Banjarmasin & Mercure Hotel** (Jl. A. Yani Km 2 commercial superblock + hotel tower).
     5. **Pelabuhan Trisakti** (Sungai Barito container terminal: STS gantry cranes, stacked containers, port piers, cargo vessels/barges).
     6. **Pasar Terapung Muara Kuin & Siring** (moored & drifting **jukung** / **klotok** floating-market clusters + riverside stilted wooden Rumah Banjar / lanting accents).
     7. **Bandara Internasional Syamsudin Noor (BDJ)** (iconic diamond/intan & jukung wave-inspired terminal roof, ATC control tower, garbarata jetbridges, aircraft apron with parked Indonesian jets, ~2,500 m Runway 10/28 with centerline/threshold markings & PAPI/runway lights, plus live animated commercial jet approaches, landings, rollouts, and takeoffs).
     8. **Key Corridor Bridges & Civic Anchors** (Jembatan Merdeka, Jembatan Dewi, Jembatan Pasar Lama, Jembatan Antasari, Jembatan Basirih, Flyover Gatot Subroto / A. Yani Km 4.5, Balai Kota Banjarmasin, RSUD Ulin, Bundaran Liang Anggang).
   - Localized living city:
     - **Road fleet:** Indonesian cars, motorbikes, ojol (Gojek/Grab/ShopeeFood/Maxim), pickup/vans, heavy trucks & container rigs (concentrated on Pelabuhan Trisakti ↔ Lingkar Selatan ↔ Jl. A. Yani), **Trans Banjarbakula / BRT Banjarbakula** buses, and yellow **angkot Banjarmasin**.
     - **River life (*Kota Seribu Sungai*):** Sculpted **klotok** (motorized canopy wooden riverboats), **jukung** (traditional wooden canoes), and Barito river barges moving smoothly along Sungai Barito, Sungai Martapura, Sungai Kuin, and Sungai Alalak.
     - **Aviation:** Authentic Indonesian airliners (Garuda Indonesia, Batik Air, Citilink, AirAsia, Lion Air) operating real landing/takeoff cycles on **Runway 10/28** at Bandara Syamsudin Noor + regional helicopters.
     - **Schedules (`Kerja` | `Jumat` | `CFD`):** Weekday rush-hour congestion at Jl. A. Yani, Jembatan Merdeka, Kayu Tangi, Alalak, Trisakti–Lingkar Selatan, and Gambut; Friday noon congregation converging on **Masjid Raya Sabilal Muhtadin**; Sunday morning **CFD & Pasar Terapung Siring** along Jl. Kapten Pierre Tendean / Jl. Jenderal Sudirman–Lambung Mangkurat.
     - **No Fictional Rail:** Cleanly disable Jakarta's KRL/KAI/MRT railway subsystems, crossing gates, and rail audio since Banjarmasin has no railway network.
5. **Mechanical & Visual Verification Parity:** Keep `npm test`, `npm run audit:perf`, and `npm run build` green, and visually inspect rendered views across Banjarmasin landmarks, rivers, and Bandara Syamsudin Noor in both `Realism` and `Ilustrasi` modes, day/night/storm.

### Non-Goals
- External `.glb`, `.gltf`, or Blender asset pipelines (all models remain 100% pure procedural Three.js + GLSL).
- Inventing non-existent Banjarmasin rail/MRT/LRT lines or Jakarta tollways.
- Hand-sculpting every suburban building outside the named hero landmarks (all ~258k buildings use authentic OSM footprints extruded with localized Banjarmasin/Kalimantan architectural grammars).

### Anti-Goals (Failure Conditions)
- Browser OOM, tab crash, or 5–15 minute startup stall caused by eager CPU extrusion of 258k buildings on the main thread.
- Clipped or collapsed buildings at Bandara Syamsudin Noor caused by JakSim's `Int16` `LOD2` coordinate cap (`±6.55 km`).
- WebGL texture creation errors (`> 4096 px`) or runaway VRAM consumption from unscaled 29 km bake maps.
- Any leftover Jakarta strings, coordinates, WIB clock, Monas/Istiqlal silhouettes, TransJakarta branding, or floating Jakarta landmarks inside Banjarmasin.
- Flat, un-carved, or invisible Sungai Barito / Sungai Martapura rivers that fail to convey Banjarmasin's river-city identity.

---

## 3. Constraints

- **Host Environment:** Windows with `Node.js v24.16.0`, `npm.cmd 11.13.0` (PowerShell script execution policy blocks `npm.ps1`, so npm invocations must use `npm.cmd`), `Python 3.12.0`, and `git 2.54.0` (HTTPS git uses `-c http.sslBackend=openssl` to honor `GIT_SSL_CAINFO`).
- **Target Platform & Runtime Data Budget (Decided by User — Option 1A):** Primary target is **desktop/laptop WebGL2 browsers** (with mobile browsers supported best-effort via `mobileLite`/`mobileUltra` degradation). Rather than splitting OSM data into 1,500+ static HTTP data tiles, BanjSim retains JakSim's compacted monolithic `public/data/banjarmasin.json.gz` (~8–12 MB gzipped) decoded off-thread and compacted immediately into transferable typed arrays + lazy chunk queues (`bldgStreamer`) paired with `compiled/lod2-skyline.jkst.gz`.
- **Terrain Elevation Datum ([Our Call]):** Default terrain mode matches JakSim's `'diorama'` mode (`y = 0` architectural datum for all buildings, roads, runways, vehicles, pedestrians, and procedural landmarks), with physically carved Sungai Barito / Martapura / Kuin / Alalak river channels (`RIVER_BED_Y = -1.75 m`, `RIVER_WATER_Y = -1.07 m`) and real Copernicus DEM driving shader soil/slope/valley-moisture physics and subtle park relief (with optional `?terrain=dem` preserved). This avoids cross-cutting vertical-grade distortion across an already flat coastal river delta (~0–2 m ASL downtown rising ~20 m over 25 km to Landasan Ulin = 0.08% grade).
- **`Ilustrasi (Cel)` Render Architecture (Decided by User — Option 2A):** Rather than running JakSim's duplicate parallel geometry engine (`world-b-arch.js` + `cel-world-geo.js`, which duplicates all building chunks without LRU and would exhaust VRAM at 258k buildings), `Ilustrasi (Cel)` mode uses a **unified cel/toon shading + screen-space crease-ink outline + cel sky/clouds/post-processing pass** directly over the unified `bldgStreamer`, `lod2-skyline`, and localized Banjarmasin landmark/fleet/boat/aircraft meshes. Toggling `Realism ↔ Ilustrasi (C)` remains instantaneous, keeps full 29 km overview coverage, and adds zero duplicate geometry VRAM overhead.
- **Repository & Deployment Compatibility:** Git remote is `https://github.com/Mahdimaju/BanjSim.git`. Raw compressed OSM data (`public/data/banjarmasin.json.gz`) must remain well below GitHub's 50 MB warning limit (~8–12 MB gzipped). Pre-compiled binary bakes & `lod2-skyline.jkst.gz` under `public/compiled/` remain gitignored and deterministically built via `npm run prebuild` (`compile:world` + `compile:parcels`), matching `vercel.json`.
- **Coordinate System & Locked Datum:**
  - Right-handed metric projection (`1 Three.js unit = 1 meter`, `+X = East`, `+Y = Up`, `+Z = South`):
    - `LON0 = 114.5913` (Menara Pandang / Masjid Raya Sabilal Muhtadin downtown axis)
    - `LAT0 = -3.3186`
    - `KX = 111133.4` (`111320 * cos(-3.3186°)`)
    - `KZ = 110574.0`
    - `Qd = 0.5` m quantization
  - Locked slab bounds: `slab = [-7400, -6000, 21600, 15700]`
    - `SW = 29,000 m` (`lon 114.5247° .. 114.7857°`)
    - `SD = 21,700 m` (`lat -3.4606° .. -3.2643°`)
    - Verified to contain all of Kota Banjarmasin (West to Barito/Pulau Kembang/Trisakti, North past Jembatan Sungai Alalak, East past Sungai Lulut, South past Basirih Selatan/Lingkar Selatan) AND the full corridor through Kertak Hanyar, Gambut, Liang Anggang, Landasan Ulin, and all of **Bandara Internasional Syamsudin Noor** (runway 10/28 & terminal at `-3.4422°, 114.7625°`, `x ≈ +19,026 m, z ≈ +13,667 m`).
- **Determinism & Licensing:** Zero `Math.random()` inside `src/world/` or `scripts/`; preserve OpenStreetMap ODbL attribution and JakSim MIT license notice/credit.

---

## 4. Approaches Considered & Chosen

| Approach | Summary | Trade-offs | Decision |
|---|---|---|---|
| **1. JakSim Engine + Corridor-Filtered Buildings** | Adapt JakSim MIT engine and keep the full 29 × 21.7 km river/road/terrain slab, but strip ~100k remote village buildings in the outer NE (Sungai Tabuk) & SW (Tamban) corners. | ~2× smaller JSON/compile time and lighter RAM, but leaves outer NE/SW slab corners sparsely populated. | Not chosen |
| **2. JakSim Engine + Full 100% 29 × 21.7 km Slab (~258k OSM Buildings) + Large-Slab Streaming Upgrades** | Adapt JakSim MIT engine, retain **100% of all ~258k OSM buildings** edge-to-edge across the entire rectangular slab, and upgrade offline compilers + runtime to universal spatial tile streaming (`LOD0` LRU + widened `LOD2` skyline) and adaptive GPU bake grids. | Complete, gap-free diorama matching JakSim's density everywhere; requires careful streaming, widened Int16 `LOD2` quantization, and adaptive bake grids plus longer one-time Overpass fetch & build compile. | **Chosen by user** ("sama persis agar tetap lengkap bangunannya") |
| **3. Clean-Room Three.js Rebuild** | Write a new custom engine from scratch imitating JakSim. | Simpler codebase, but impossible to match JakSim's 1:1 PBR/Cel shaders, PCSS/GTAO/Kawase Bloom/AgX pipeline, volumetric clouds/weather, and spatial acoustic GIS WebAudio. | Rejected |

---

## 5. System Architecture

### 5.1 Data Acquisition & Offline World Compiler

1. **Tiled Overpass OSM Extractor (`scripts/fetch_banjarmasin_osm.py`):**
   - Modeled directly on JakSim's `expand_jaksel_osm.py` with exact 1:1 compact `.json.gz` output schema (`meta`, `b`, `r`, `a`, `p`, `l`, `w`, `trees`, `sig`, `xw`, `stop`, `flag`, `fount`, `bar`, `lu`, `art`).
   - Queries the full bounding box `(-3.4615, 114.5240, -3.2635, 114.7865)` in a persistent disk-cached tile grid (`6 × 5 = 30` tiles) with multi-mirror failover (`overpass-api.de`, `lz4.overpass-api.de`, `overpass.kumi.systems`, `overpass.private.coffee`) and exponential backoff so interrupted runs resume seamlessly.
   - Extracts **Banjarmasin-critical OSM features** in addition to standard buildings/roads/landuse:
     - **Wide rivers & riverbanks:** `natural=water`, `water=river|canal|oxbow|pond`, `waterway=riverbank|river|canal|stream|drain` (including multipolygon relations for Sungai Barito and Sungai Martapura so river polygons render cleanly without holes/artifacts).
     - **Airport geometry (`aeroway`):** `aeroway=runway|taxiway|apron|terminal|hangar|control_tower` mapped into dedicated paved/apron area records (`a`) and metadata so Runway 10/28 and taxiways align to sub-meter real-world OSM coordinates.
     - **Bridges & flyovers:** preserves `bridge=yes`, `layer`, `lanes`, `oneway`, `name` tags for all Banjarmasin river bridges and Flyover Gatot Subroto / A. Yani Km 4.5.
   - Clips ways/polygons cleanly to `slab = [-7400, -6000, 21600, 15700]` using Liang-Barsky / Sutherland-Hodgman and writes `public/data/banjarmasin.json.gz`.

2. **Copernicus DEM Fetcher (`scripts/fetch-banjarmasin-dem.mjs`):**
   - Queries Open-Meteo Elevation API across a `48 × 36` bare-earth grid (~600 m spacing across `29.0 × 21.7 km`), applies morphological opening + Gaussian smoothing, computes downtown Banjarmasin datum (`siringASL`), and saves `public/data/banjarmasin-dem.json`.

3. **Large-Slab Offline World Compiler (`scripts/compile-world.mjs`, `scripts/world-compiler/`):**
   - **PBR & Water Bakes (`pbr-bakes.bin.gz`):** Identical 512/256/256 procedural textures as JakSim.
   - **Adaptive 8-Direction Wind PDE (`wind-8dir.bin.gz`):** Computes cell size dynamically: `CS = Math.max(16, Math.ceil(Math.max(SW, SD) / 512))` (yields `CS = 57 m`, grid `509 × 381 × 8`, compact < 1.5 MB gz). Runtime reads `manifest.wind.gw/gh` dynamically.
   - **Adaptive City Bakes (`core-bakes.bin.gz` & `surf-height.bin.gz`):**
     - `envSdf` & `terrainDem`: capped at max long dimension `2048 px` (`G_SDF = Math.max(6, Math.ceil(Math.max(SW, SD) / 2048))` ≈ `15 m`), carving Sungai Barito, Sungai Martapura, Sungai Kuin, Sungai Alalak, and canals cleanly below street grade.
     - `surf`: `G2 = Math.max(2, Math.ceil(Math.max(SW, SD) / 4080))` (`G2 = 8 m` → `3625 × 2713` RGBA8, safely ≤ `4096 px`).
     - `height` (building height + tree canopy + 24-tap sky AO): **adaptive `G4 = Math.max(4, Math.ceil(Math.max(SW, SD) / 2048))`** (`G4 = 15 m` → `1934 × 1447` RGBA16F ≈ 22 MB VRAM instead of 312 MB at 4 m; `surf-core.js` updated to accept `G4` instead of hardcoded `4`).
     - `ao`, `lu`, `greenBlur`, `smog`: clamped cleanly ≤ `2048–3072 px`.
     - Strip all hardcoded Jakarta `ISTANA_BOUND` / `MA_BOUND` / `EXTRA_GREEN_POLYS` / `monasCenter` overrides and replace with Banjarmasin civic plazas (Siring Piere Tendean, Halaman Masjid Raya Sabilal Muhtadin, Taman Kamboja, Pulau Kembang nature reserve).
   - **Whole-Slab LOD2 Skyline Compiler (`bldg-tiles.mjs`):**
     - Compiles the single whole-slab `compiled/lod2-skyline.jkst.gz` bundle (skipping generation of ~2,000 unused per-512 m `.jkst.gz` individual tiles because runtime high-detail rendering uses client-side `bldgStreamer` with full Banjarmasin roofs, grammars, `MODB` facades, and picking IDs — **Option 1A**).
     - **Critical Int16 Overflow Fix:** Dynamically compute `lod2ScaleXZ = Math.max(0.20, Math.ceil(((Math.max(SW, SD) * 0.5) / 32000) * 20) / 20)` → **`0.50 m`** for the 29 km slab, covering `±16,383.5 m` (`32.76 km`) cleanly inside `Int16` with zero clamping at Bandara Syamsudin Noor or Pulau Kembang.
     - Store `lod2ScaleXZ` in `manifest.json` and the `JKST` header, and filter LOD2 to `h >= 4.5 || area >= 45` so every district silhouette, corridor, and airport complex renders visibly from overview zoom while keeping `lod2-skyline.jkst.gz` compact and fast to upload on Frame 1.
   - **Parcel Compiler (`scripts/compile-parcels.mjs`):** Compiles `public/data/banjarmasin.json.gz` into `parcels.bin.gz` + `site-trim.bin.gz` for all ~258k buildings.

---

### 5.2 Runtime Streaming, Memory & Camera Scaling

1. **Universal Building Chunk Streamer + Distant LOD2 Skyline (`src/world/buildings/osm-buildings.js`, `src/world/tile-stream-manager.js`, `src/loop/frame-loop.js`):**
   - Promote JakSim's `mobileBldgStreamer` into a **universal `bldgStreamer` active on BOTH desktop and mobile** (with compacted typed-array/lazy chunk buffers and higher residency budgets on desktop so panning feels seamless):
     - **Desktop (`tier >= 2`):** chunk size `CH = 560 m`, `baseLoadR = 2400 m`, `maxLoadR = 4800 m`, `maxResident = 88` chunks, frame upload budget `3.5 ms`, `keepCpuPick = true` on mounted chunks (building hover/click picking works identically everywhere you pan!).
     - **Desktop mid/low (`tier <= 1`):** `baseLoadR = 1800 m`, `maxLoadR = 3600 m`, `maxResident = 48` chunks.
     - **Mobile (`mobileLite` / `mobileUltra`, best-effort):** `baseLoadR = 1050–1450 m`, `maxResident = 15–26` chunks, direct main-thread gzip decode to avoid worker structured-clone RAM doubling.
   - **Boot Heap & Stall Control for 258k Buildings:**
     - Offload `banjarmasin.json.gz` gunzip + parse and immediately compact raw OSM building records into flat/chunked lazy op records, releasing raw `RAW` / `REC.b` geometry ring arrays after partitioning so peak V8 heap stays bounded and boot yields via micro-batches to keep the wireframe ripple loader fluid.
     - Keep `PlaceStreamer` (`MODB` facade/rooftop/parcel modules) spatially indexed per chunk so facade attachments mount and dispose strictly alongside active near-camera chunks instead of eagerly instantiating across all 258k buildings.
   - **Whole-Slab LOD2 Skyline Backing Layer:** Load `compiled/lod2-skyline.jkst.gz` during boot (via `tileDecodePool` Web Worker) as a lightweight distant skyline mesh visible across the entire 29 × 21.7 km slab. Use radial / per-chunk LOD crossfade (`uLod0Radius` uniform / chunk bounding fade outside mounted `LOD0` chunks, and full `LOD2` at wide overview zooms `zoom < 0.45`) so:
     - Frame 1 displays the **complete 29 × 21.7 km city + airport skyline** in seconds.
     - Zero z-fighting between `LOD0` mounted chunks and `LOD2` distant skyline.
     - Every single one of the ~258k buildings renders at full `LOD0` architectural detail whenever the camera visits its area!
   - **Unified `Ilustrasi (Cel)` Mode (Option 2A):**
     - Wire `Realism ↔ Ilustrasi (C)` toggle directly into the unified building material, `LOD2` skyline material, ground/water shaders, landmark materials, and localized fleet/boat/jet materials using JakSim's existing `CEL_*` shader uniforms (`uCel`) + screen-space crease-ink outline pass in `src/post/pipeline.js` and Cel sky/cloud palette — retiring the unscaled duplicate `world-b-arch.js` / `cel-world-geo.js` parallel geometry cache so Cel mode works identically across the entire 29 km slab at zero extra geometry VRAM cost.
   - **Road & Parcel Chunking:** Keep roads chunked spatially (`CH_ROAD = 1200 m`) with CPU-buffer-drop after GPU upload (`attachCpuDropOnUpload`) so the 22.7k road segments stay lightweight.
2. **Camera, Zoom & Projection Range (`src/core/capabilities.js`, `src/ui/camera-picking-hud.js`):**
   - Start position: Downtown Banjarmasin overlooking **Menara Pandang Siring, Sungai Martapura, Patung Bekantan & Masjid Raya Sabilal Muhtadin** (`start: [114.5922, -3.3182]`, `zoom.start: 1.35`, `hour: 7 + 41/60` WITA).
   - Zoom range expanded to `zoom: { min: 0.045, max: 36, start: 1.35 }` (`frustumH: 900`) so `zoom = 0.045` cleanly frames the entire **29.0 × 21.7 km** Banjarmasin → Bandara Syamsudin Noor diorama slab in one overview shot, while `zoom = 36` inspects individual klotoks, Bekantan statue, and airport jetbridges.
   - Dynamic Ortho/Persp near/far depth tightening & reverse-Z scaled cleanly to `SLAB_DIAG ≈ 36,220 m` (`D = Math.max(9000, Math.ceil(SLAB_DIAG * 0.85))`).
   - Minimap renders the full `29.0 × 21.7 km` Banjarmasin river & road network (aspect-fitted inside the existing JakSim `#mini` glass widget) so clicking anywhere immediately glides the camera between Downtown Siring, Pelabuhan Trisakti, Jembatan Alalak, Gambut, and Bandara Syamsudin Noor.

---

### 5.3 Banjarmasin Regional Identity, Landmarks & Living Systems

1. **Hydrology & Ground (`src/world/ground.js`, `src/world/terrain-engine.js`):**
   - Carve **Sungai Barito** (600–1,000 m wide western artery), **Sungai Martapura** (winding central spine), **Sungai Kuin**, **Sungai Alalak**, **Sungai Pekapuran**, **Sungai Veteran**, and **Sungai Kelayan** using OSM water polygons + waterway centerlines, with warm-tropical silty river water shaders (calibrated to Kalimantan alluvial river tone rather than clear blue pool water, with live Fresnel reflections and wet banks).
   - Concrete **Siring** waterfront embankments along Jl. Kapten Pierre Tendean and Jl. Jenderal Sudirman, plus wooden stilt/timber bank transitions in kampung sungai zones (Kuin, Alalak, Kelayan, Basirih).
   - Flat terrain boxes around hero civic/port/airport zones (Siring & Sabilal Muhtadin, Duta Mall, Pelabuhan Trisakti piers, and the entire Bandara Syamsudin Noor runway/apron/terminal complex) so zero ground undulation intrudes into runways or plazas.

2. **Regional Building Grammars (`src/world/buildings/regional-grammars/banjarmasin-districts.js`):**
   - Replace `jakarta-districts.js` with authentic Banjarmasin/Banjarbaru zones:
     - **Banjarmasin Tengah (Siring / Pasar Lama / Lambung Mangkurat / Sudirman):** Civic buildings, mid-rise hotels/banks, colonial-era & modern commercial blocks, riverside shophouses.
     - **Koridor Jl. A. Yani (Km 1 – Km 6 → Kertak Hanyar → Gambut):** Dense 2–4 story **ruko** commercial strips, automotive showrooms, hospitals (RSUD Ulin), Duta Mall cluster, Indonesian signage.
     - **Kampung Sungai (Kuin, Alalak, Kelayan, Basirih, Sungai Jingah, Banua Anyar):** Low-rise dense pitched-roof wooden/concrete houses (corrugated metal/terracotta hip & gable roofs, Banjar Bubungan Tinggi roof profile variations on civic/cultural structures).
     - **Kayu Tangi / Banjarmasin Utara:** University campuses (ULM), residential grids, sports facilities.
     - **Pelabuhan Trisakti / Basirih Barat:** Industrial warehouses, port logistics yards, oil/bulk depots.
     - **Landasan Ulin & Bandara Syamsudin Noor:** Airport terminal/hangar/cargo complexes, airport hotels (Novotel/Favehotel corridor), Bundaran Liang Anggang commercial nodes, low-rise peri-urban residential & agricultural/peatland plots.

3. **Custom Procedural 3D Landmarks (`src/world/landmarks/banjarmasin/`):**
   All built using JakSim's `LMK` batcher, `tectonic-kernel.js`, `ground-grammar.js`, and `material-roles.js` (embedded plinths `-0.15 m`, recessed glazing `>= 0.45 m`, closed soffits/parapets, night floodlighting & interior emissives, zero tree clipping):
   - **`siring-menara-bekantan.js`:** Menara Pandang 4-level circular/octagonal viewing tower with cantilevered observation decks and night uplighting; Siring Jl. Kapten Pierre Tendean waterfront promenade, stepped amphitheater & klotok jetty; **Patung Bekantan** bronze-toned sculptural monument on tiered pedestal with active water-spray fountain arc into Sungai Martapura; Rumah Anno 1925 heritage accent.
   - **`sabilal-muhtadin.js`:** **Masjid Raya Sabilal Muhtadin** anchored to its real OSM footprint (`-3.31901, 114.59125`) — octagonal/square prayer hall with arched colonnades, grand copper-gold layered main dome + flanking domes, 4 corner minarets (~21 m) + 1 soaring main minaret (~45 m) with spire/crescent, paved courtyard plaza, reflecting pools, and night architectural floodlighting.
   - **`jembatan-alalak-bridges.js`:** **Jembatan Sungai Alalak (Jembatan Basit)** (`-3.27720, 114.58970`) — iconic curved S-plan deck, twin inclined sculptural steel/concrete pylon arches with stay-cable fan arrays, bridge approach abutments, LED arch illumination at night; plus upgraded structural decks/arches for **Jembatan Merdeka**, **Jembatan Dewi**, **Jembatan Pasar Lama**, **Jembatan Antasari**, **Jembatan Basirih**, and **Flyover Gatot Subroto / A. Yani Km 4.5**.
   - **`duta-mall-civic.js`:** **Duta Mall Banjarmasin & Mercure Hotel** (`-3.32336, 114.60356`) — multi-tier shopping mall podium, glazed atrium facade, rooftop parking deck, illuminated mall signage, adjacent Mercure tower; plus **Balai Kota Banjarmasin** (Banjar-roofed civic facade), **RSUD Ulin**, and **Bundaran Liang Anggang** landmark roundabout monument.
   - **`pelabuhan-trisakti.js`:** **Pelabuhan Trisakti** (`-3.33417, 114.55694`) — concrete quay aprons along Sungai Barito, 4+ sculpted ship-to-shore (STS) container gantry cranes with booms & night warning beacons, multi-color shipping container stacks, port warehouses, and moored cargo vessels/tug-barges.
   - **`pasar-terapung.js`:** **Pasar Terapung Muara Kuin** (`-3.29167, 114.56792`) & **Pasar Terapung Siring** — vibrant clusters of moored/bobbing colorful **jukung** boats laden with produce awnings/canopies, timber river jetties, and traditional stilted kayu ulin riverside houses.
   - **`bandara-syamsudin-noor.js`:** **Bandara Internasional Syamsudin Noor (BDJ)** (`-3.4422, 114.7625`) — iconic angular faceted **intan (diamond)** & **jukung wave** terminal roof structure with recessed curtain-wall concourse, 6 articulated passenger **garbarata** jetbridges, sculptural **ATC Control Tower** with rotating radar/aviation red beacon, terminal drop-off canopy & parking forecourt, cargo/hangar buildings, full **Runway 10/28** (~2,500 m × 45 m) with crisp runway numbers (`10` / `28`), piano-key thresholds, touchdown zone markings, parallel taxiways, apron bays with parked Indonesian airliners, and night runway edge/centerline/approach/PAPI lights.

4. **Living Traffic, River Fleet, Aviation & Routines:**
   - **Road Traffic (`src/sim/traffic.js`):**
     - Banjarmasin traffic hotspots & rush-hour chokepoints: Jl. A. Yani Km 1–6 (Duta Mall / Ulin / Flyover), Jembatan Merdeka & Jl. Lambung Mangkurat, Jl. Hasan Basri (Kayu Tangi) → Jembatan Sungai Alalak, Pelabuhan Trisakti ↔ Jl. Lingkar Selatan ↔ Gambut, Bundaran Liang Anggang → akses Bandara Syamsudin Noor.
     - Localized fleet: cars, taxis, motorbikes, ojol (Gojek/Grab/ShopeeFood/Maxim), boxvans, heavy trucks/containers (weighted toward Trisakti & Lingkar Selatan), **Trans Banjarbakula** buses (dedicated blue/emerald-gold livery replacing TransJakarta), and yellow **angkot Banjarmasin**.
     - `CITY_SCHED` updated for **WITA** routines: `Kerja` (06:30–09:00 & 16:30–19:30 rush), `Jumat` (10:45–13:45 congregation flow to Masjid Raya Sabilal Muhtadin), `CFD` (05:30–10:30 Sunday Car Free Day along Siring Jl. Kapten Pierre Tendean / Jl. Jenderal Sudirman–Lambung Mangkurat + Pasar Terapung Siring surge).
   - **River Fleet (`src/atmosphere/clouds-aviation-precip.js`):**
     - Replace Ciliwung boat geometry with multi-type Banjarmasin vessels: wooden **klotok** (curved canopy roof, warm night lantern), pointed **jukung** sampans, and **Barito tug/coal barges** patrolling the wide Sungai Barito channel, complete with water wakes and gentle river bobbing.
   - **Airport Aviation (`src/atmosphere/aviation.js`):**
     - Retain JakSim's 5 sculpted Indonesian commercial airliners (Garuda Indonesia, Batik Air, Citilink, AirAsia, Lion Air) + twin-turbine helicopters.
     - Bind scheduled commercial jets to **Runway 10/28** coordinates & heading at Bandara Syamsudin Noor: full visual cycle of final approach (descending over Banjarmasin/Gambut with landing lights), touchdown flare, runway rollout/deceleration, taxi turn-off, plus departures lifting off Runway 10/28 and climbing into contrail altitude!
   - **Pedestrians (`src/sim/trains-peds-life.js`):**
     - Cleanly disable Jakarta KRL/KAI/MRT train loops, crossing gates, and commuter train stations (`TRAINS = []`, zero rail errors).
     - Focus pedestrian clusters, umbrellas-in-rain, street seating, and night PKL/culinary stalls along Siring Piere Tendean, Menara Pandang, Masjid Raya Sabilal Muhtadin, Duta Mall, Pasar Lama, Kayu Tangi, and Bandara Syamsudin Noor drop-off plaza.
   - **Spatial Audio (`src/audio/`):**
     - Remap acoustic GIS regions to Banjarmasin (river & klotok ambience on Martapura/Barito, jet takeoff/approach audio anchored at Runway 10/28, market ambience at Pasar Lama / Pasar Terapung, arterial traffic on A. Yani / Lingkar Selatan, park birds at Siring / Taman Kamboja / Pulau Kembang, localized rain & thunder); silence railway audio generators cleanly.

5. **UI, Branding, Timezone & District Labels (`index.html`, `src/core/dom.js`, `src/ui/camera-picking-hud.js`, `src/atmosphere/sky-weather.js`):**
   - Exact JakSim glassmorphic layout & control parity — zero clutter added, every single control localized to Banjarmasin:
     - Brand mark: **BanjSim** (`Banjarmasin ⁕ Diorama 3D`) with custom lime/emerald SVG emblem featuring Menara Pandang / Rumah Bubungan Tinggi + river crest.
     - Loading screen: wireframe road ripple centered on downtown Banjarmasin, custom Banjarmasin skyline SVG silhouette, witty Banjarmasin loading quips (e.g., Siring, jukung Pasar Terapung, macet Jembatan Merdeka / A. Yani Km 6, hujan dadakan Kalsel, antrean boarding Syamsudin Noor).
     - Live clock: `LIVE` button tracks real-time **WITA (`Asia/Makassar`, UTC+8)** with accurate solar position for `-3.32° S`.
     - District labels (`AREA_LBL`) & `KAWASAN` breadcrumb covering: `BANJARMASIN TENGAH · SIRING`, `PASAR LAMA`, `KAYU TANGI`, `ALALAK`, `MUARA KUIN`, `PELABUHAN TRISAKTI`, `BASIRIH`, `KELAYAN`, `BANUA ANYAR`, `SUNGAI LULUT`, `A. YANI · DUTA MALL`, `PEMURUS`, `KERTAK HANYAR`, `GAMBUT`, `LIANG ANGGANG`, `LANDASAN ULIN`, `BANDARA SYAMSUDIN NOOR`.
     - Footer attribution: BanjSim credit + explicit MIT reference to JakSim (`0xNihilist`).

---

## 6. Verification Plan

1. **Automated Gates:**
   - `npm test`: All geometric, topological, terrain/hydrology, `EdgeFrame`, `ParcelOccupancyLedger`, `tree-clearance`, determinism, and new large-slab `Int16` LOD2 range tests pass.
   - `npm run audit:perf`: `scripts/audit-invariants.mjs --strict` exits `0`.
   - `npm run build`: Clean `compile:world` + `compile:parcels` + `vite build` with zero errors; verify all baked texture dimensions ≤ `4096 px` and `lod2-skyline.jkst.gz` covers the full `29.0 × 21.7 km` slab without coordinate clamping.
2. **Live Browser Visual & Functional Verification:**
   - Launch local preview server (`127.0.0.1:8098`) and inspect via browser:
     - Measure initial boot time & confirm zero console/WebGL errors.
     - Full-slab overview (`zoom ~ 0.05`) confirming Banjarmasin + Sungai Barito/Martapura + Jl. A. Yani corridor + Bandara Syamsudin Noor all appear cleanly.
     - Close-up views of each hero landmark: Menara Pandang/Siring & Patung Bekantan, Masjid Raya Sabilal Muhtadin, Jembatan Sungai Alalak, Duta Mall, Pelabuhan Trisakti, Pasar Terapung, and Bandara Syamsudin Noor (terminal + runway + aircraft).
     - Mode checks: `Ortho` ↔ `Persp`, `Realism` ↔ `Ilustrasi (Cel)`, Day / Night lighting, `Badai` storm & lightning, `Kerja` / `Jumat` / `CFD`, minimap click navigation, and pan-streaming verification (panning from Siring → Bandara Syamsudin Noor confirms `LOD0` chunks mount cleanly and LRU eviction keeps memory stable).

---

## 7. What's Left to the Builder

- Exact Overpass tile subdivision (`6 × 5` vs. `8 × 6`) and retry timings based on live Overpass rate limits.
- Exact chunk sizes (`CH`), streaming load/eviction radii, and LOD0↔LOD2 transition band tuning based on measured FPS and JS heap/VRAM profiling.
- Internal module organization under `src/world/landmarks/banjarmasin/` and `src/world/buildings/regional-grammars/`.
- Visual proportion iteration on each hero Banjarmasin landmark using JakSim's built-in `clay`, `wire`, `normals`, `section`, and `audit` debug modes.
- Specific wording of the Banjarmasin witty loading quips and audio gain balancing.
