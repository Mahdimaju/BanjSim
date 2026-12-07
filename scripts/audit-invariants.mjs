import fs from 'node:fs';
import path from 'node:path';
import {
  checkCompiledManifest,
  checkHotLoopAllocations,
  checkObjectUrlLeaks,
  checkPatchKeyBudget,
  checkTickMaterialUpdates,
  checkTryFinallyGuard,
  checkWorldDeterminism,
} from './lib/engine-invariants.mjs';

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith('.js') || name.endsWith('.mjs')) out.push(p.replace(/\\/g, '/'));
  }
  return out;
}

const files = walk('src');
const scriptFiles = walk('scripts');
const fileMap = {};
for (const f of [...files, ...scriptFiles]) fileMap[f] = fs.readFileSync(f, 'utf8');
const findings = [];
const warnings = [];

// 1. Check URL.createObjectURL has matching URL.revokeObjectURL
findings.push(...checkObjectUrlLeaks(fileMap));

// 2. Check temporary render/scene/camera state mutations without try/finally
findings.push(...checkTryFinallyGuard(fileMap['src/loop/shadows-wind-aq.js'], 'function renderCityShadow(', 'src/loop/shadows-wind-aq.js'));
findings.push(...checkTryFinallyGuard(fileMap['src/loop/shadows-wind-aq.js'], 'function renderDynShadow(', 'src/loop/shadows-wind-aq.js'));
{
  const pip = fileMap['src/post/pipeline.js'];
  const clIdx = pip.indexOf('class CloudOverlayPass');
  if (clIdx >= 0) {
    findings.push(...checkTryFinallyGuard(pip.slice(clIdx), 'render(renderer, writeBuffer, readBuffer)', 'src/post/pipeline.js:CloudOverlayPass'));
  }
}

// 3. Check mid-frame material.needsUpdate = true inside frame-loop.js tick() & hot-loop THREE allocations
findings.push(...checkTickMaterialUpdates(fileMap['src/loop/frame-loop.js']));
findings.push(...checkHotLoopAllocations(fileMap['src/loop/frame-loop.js'], 'function tick(', 'src/loop/frame-loop.js'));
findings.push(...checkHotLoopAllocations(fileMap['src/sim/traffic.js'], 'function stepTraffic(', 'src/sim/traffic.js'));
findings.push(...checkHotLoopAllocations(fileMap['src/sim/trains-peds-life.js'], 'function stepPeds(', 'src/sim/trains-peds-life.js'));
findings.push(...checkWorldDeterminism(fileMap));

// 4. Check unique patch keys budget & shared BanjSim landmark PBR shader keys
{
  const patchAudit = checkPatchKeyBudget(fileMap, 44);
  findings.push(...patchAudit.findings);
  const tk = fileMap['src/world/landmarks/toolkit.js'] || '';
  if (!tk.includes("'archSolidPBR_shared'") || !tk.includes("'archGlassPBR_shared'") || !tk.includes("'lmkNightGlow_shared'")) {
    findings.push(`[SHADER-VARIANTS] src/world/landmarks/toolkit.js must expose shared PBR & glow keys`);
  }
  warnings.push(`[INFO] Unique literal patch() keys: ${patchAudit.count}`);
}

// 5. Check surf-loader worker transfer list
{
  const sl = fileMap['src/data/surf-loader.js'] || '';
  if (sl.includes('postMessage(') && !sl.includes('transfer')) {
    warnings.push(`[CLONE] src/data/surf-loader.js: worker payload cloned without transfer list`);
  }
}

// 6. Check compiled BanjSim world artifacts exist and manifest validates
{
  const reqCompiled = [
    'public/compiled/manifest.json',
    'public/compiled/pbr-bakes.bin.gz',
    'public/compiled/wind-8dir.bin.gz',
    'public/compiled/core-bakes.bin.gz',
    'public/compiled/lod2-skyline.jkst.gz',
  ];
  for (const p of reqCompiled) {
    if (!fs.existsSync(p) || fs.statSync(p).size <= 0) {
      findings.push(`[COMPILED-ASSET] Missing or empty compiled world artifact: ${p}`);
    }
  }
  if (fs.existsSync('public/compiled/manifest.json')) {
    findings.push(...checkCompiledManifest(fs.readFileSync('public/compiled/manifest.json', 'utf8')));
  }
}

// 7. Check AQ governor, cloudSteps clamp, and shadow DepthTexture regressions
{
  const aq = fileMap['src/loop/shadows-wind-aq.js'] || '';
  if (/Math\.max\(\s*(?:48|56)\s*,/.test(aq)) {
    findings.push(`[AQ-REGRESSION] src/loop/shadows-wind-aq.js: upward cloudSteps clamp Math.max(48/56) detected`);
  }
  if (aq.includes('now - AQ.t0 < 8000') || /if\s*\(\s*rdt\s*>\s*250\s*\)\s*return\b/.test(aq)) {
    findings.push(`[AQ-REGRESSION] src/loop/shadows-wind-aq.js: blind 8000ms settle or rdt > 250 hitch-drop detected`);
  }
  const shRegion = aq.slice(0, Math.min(aq.length, 6000));
  if (/CITYSH[\s\S]{0,600}DepthTexture|DYN[\s\S]{0,600}DepthTexture/.test(shRegion)) {
    findings.push(`[SHADOW-REGRESSION] src/loop/shadows-wind-aq.js: DepthTexture attached to CITYSH/DYN`);
  }
}

// 8. Check hierarchical spatial edge bucketing in stepTraffic & ped bucketing
{
  const tr = fileMap['src/sim/traffic.js'] || '';
  const stIdx = tr.indexOf('function stepTraffic(');
  const stEnd = tr.indexOf('window.__tollTrafficAudit', stIdx);
  const stBody = stIdx >= 0 ? tr.slice(stIdx, stEnd > stIdx ? stEnd : stIdx + 20000) : '';
  if (!tr.includes('EDGE_TILES') || /for\s*\(\s*let\s+\w+\s*=\s*0;\s*\w+\s*<\s*VEH\.length/.test(stBody)) {
    findings.push(`[PHASE4-TRAFFIC] src/sim/traffic.js must bucket edges spatially (EDGE_TILES) with zero full-VEH scan in stepTraffic`);
  }
  const tp = fileMap['src/sim/trains-peds-life.js'] || '';
  const spIdx = tp.indexOf('function stepPeds(');
  const spEnd = tp.indexOf('const bikeGeo =', spIdx);
  const spBody = spIdx >= 0 ? tp.slice(spIdx, spEnd > spIdx ? spEnd : spIdx + 18000) : '';
  if (!tp.includes('PED_TILES') || /for\s*\(\s*let\s+\w+\s*=\s*0;\s*\w+\s*<\s*PEDS\.length/.test(spBody)) {
    findings.push(`[PHASE4-PEDS] src/sim/trains-peds-life.js must bucket pedestrians spatially (PED_TILES) with zero full-PEDS scan in stepPeds`);
  }
}

// 9. Check loop fault resilience, zero-traverse shadows, dual AQ, lean VolumetricPass, and unified Cel mode
{
  const fl = fileMap['src/loop/frame-loop.js'] || '';
  const tickIdx = fl.indexOf('function tick(');
  const tickHead = tickIdx >= 0 ? fl.slice(tickIdx, tickIdx + 1200) : '';
  if (!tickHead.includes('finally') || !tickHead.includes('scheduleNext()')) {
    findings.push(`[LOOP-SAFETY] src/loop/frame-loop.js: tick() must call scheduleNext() inside try/finally`);
  }
  if (!fl.includes('_sim.bgSlot')) {
    findings.push(`[PHASE4-SCHED] src/loop/frame-loop.js missing staggered fixed-step simulation scheduler`);
  }
  if (!fl.includes('bldgStreamer')) {
    findings.push(`[BANJSIM-STREAM] src/loop/frame-loop.js must pump ctx.bldgStreamer for 259k building residency`);
  }
  const pip = fileMap['src/post/pipeline.js'] || '';
  if (pip.includes('this.rt2 =') || pip.includes('this.hF =')) {
    findings.push(`[PHASE5-VOL] src/post/pipeline.js allocates redundant VolumetricPass rt2 or hF history RTs`);
  }
  if (pip.includes('../world-b/')) {
    findings.push(`[BANJSIM-CEL] src/post/pipeline.js must use unified Cel pass (zero duplicate world-b import)`);
  }
  if (!pip.includes('unifiedCelPass')) {
    findings.push(`[BANJSIM-CEL] src/post/pipeline.js missing unifiedCelPass`);
  }
  const aq = fileMap['src/loop/shadows-wind-aq.js'] || '';
  if (!aq.includes('CITYSH.cam.layers.set(6)') || !aq.includes('shadowRegistry') || !aq.includes('AQ.cpuLvl')) {
    findings.push(`[SHADOW-AQ] src/loop/shadows-wind-aq.js missing layer-6 shadows, shadowRegistry, or Dual CPU/GPU AQ`);
  }
}

// 10. Check Stage-0 Banjarmasin Hero Landmarks & zero main-thread Gauss-Seidel wind solver
{
  const mainSrc = fileMap['src/main.js'] || '';
  for (const fn of ['initSiringMenaraBekantan', 'initSabilalMuhtadin', 'initJembatanAlalakBridges', 'initBandaraSyamsudinNoor']) {
    if (!mainSrc.includes(fn)) {
      findings.push(`[BANJSIM-BOOT] src/main.js missing Stage 0 hero landmark call: ${fn}`);
    }
  }
  const twb = fileMap['src/world/vegetation/trees-wind-bakes.js'] || '';
  if (twb.includes('const solveDir =') || twb.includes('requestIdleCallback')) {
    findings.push(`[WIND-STALL] src/world/vegetation/trees-wind-bakes.js must not run main-thread solveDir`);
  }
}

// 11. Check tectonic grammar & sign aspect-ratio invariants
{
  const pe = fileMap['src/world/buildings/place-emitter.js'] || '';
  const tg = fileMap['src/world/landmarks/tectonic-grammar.js'] || '';
  if (!pe.includes('dominantWallAngle') || !tg.includes('dominantWallAngle')) {
    findings.push(`[ARCH-NO-PCA-ROOF] place-emitter.js and tectonic-grammar.js must use dominantWallAngle`);
  }
  const rk = fileMap['src/world/buildings/jakarta-retail-kits.js'] || '';
  if (/sw\s*\*\s*0\.30\b/.test(rk)) {
    findings.push(`[ARCH-LOGO-STRETCH] Stale stretched sign ratio detected in jakarta-retail-kits.js`);
  }
}

console.log(`=== BanjSim Engine Invariant Audit (${files.length} src files, ${scriptFiles.length} scripts) ===`);
for (const w of warnings) console.log(w);
if (findings.length === 0) {
  console.log('PASS: 0 invariant findings.');
  process.exit(0);
} else {
  for (const f of findings) console.error('FAIL:', f);
  process.exit(process.argv.includes('--strict') ? 1 : 0);
}
