# AGENTS.md: BanjSim Architectural & Engineering Constitution

BanjSim is a real-time WebGL2 / Three.js r180 architectural diorama and living-city simulation of **Banjarmasin through Syamsudin Noor International Airport (BDJ)** in South Kalimantan, built purely procedurally in ES modules (zero Blender or `.glb` pipeline) on top of real OpenStreetMap geometry and Copernicus DEM data. Based on the MIT-licensed JakSim engine by `0xNihilist`.

## 1. Commands & Mechanical Gates (Windows PowerShell: use `npm.cmd`)

- `npm.cmd test`: Native Node behavioral suite (`tests/*.test.mjs`).
- `npm.cmd run audit:perf`: Strict engine, lifecycle, shader-budget, hot-loop, and determinism audit (`scripts/audit-invariants.mjs --strict`).
- `npm.cmd run compile:world` / `npm.cmd run compile:parcels`: Deterministic offline world & parcel compilers.
- `npm.cmd run build` / `npm.cmd run dev` / `npm.cmd run preview` (`http://127.0.0.1:8098/`).
- `npm.cmd run check`: Full gate (`test && audit:perf && build`).

## 2. Hard Engineering Contracts

- **Locked Coordinate Datum (`src/core/banjsim-datum.js`)**: `1 Three.js unit = 1 meter`, `+X = East`, `+Y = Up`, `+Z = South`. `LON0 = 114.5913`, `LAT0 = -3.3186`, `KX = 111133.4`, `KZ = 110574.0`, `QD = 0.5`, `SLAB = [-7400, -6000, 21600, 15700]` (`29.0 km × 21.7 km`).
- **Large-Slab Safety**: Every baked texture must remain `<= 4096 px`; `lod2-skyline.jkst.gz` uses `scaleXZ >= 0.50 m` to prevent `Int16` overflow at Bandara Syamsudin Noor; `bldgStreamer` enforces bounded LRU GPU chunk residency on both desktop and mobile.
- **Tectonic Grounding**: Embed grounded plinths/columns to `PLINTH_EMBED_Y = -0.15 m`; recess glazing `>= 0.45 m`; close parapets and hip soffits; register bespoke aprons via `registerParcelExclusion`; enforce zero tree-into-building penetration (`tree-clearance.js`).
- **Determinism**: Zero `Math.random()` inside `src/world/` or `scripts/`. Seed deterministically via `ctx.mulberry` or `ctx.hj(x, z)`.
- **Banjarmasin Identity**: All clocks use WITA (`Asia/Makassar`, UTC+8); rivers (Barito, Martapura, Kuin, Alalak) are physically carved below `y = 0` datum; zero leftover Jakarta strings, landmarks, or fictional KRL/MRT rails.
