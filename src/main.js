import * as THREE from 'three';
import './styles/main.css';

/* Runtime metadata — MIT License preserving upstream JakSim (0xNihilist) attribution */
export const BANJSIM_META = Object.freeze({
  project: 'BanjSim',
  version: '1.0.0',
  city: 'Banjarmasin – Bandara Internasional Syamsudin Noor (BDJ)',
  slabKm: '29.0 × 21.7 km',
  engineCredit: 'Adapted from JakSim by 0xNihilist (MIT License)',
  license: 'MIT',
  repo: 'https://github.com/Mahdimaju/BanjSim',
});
if (typeof window !== 'undefined') {
  Object.defineProperty(window, '__banjsim', { value: BANJSIM_META, enumerable: true, configurable: false, writable: false });
  Object.defineProperty(window, '__jaksim', { value: BANJSIM_META, enumerable: true, configurable: false, writable: false });
  if (typeof console !== 'undefined' && console.info) {
    console.info(
      '%c BANJSIM %c Kota Banjarmasin — Bandara Syamsudin Noor 3D Diorama · Engine: JakSim (MIT) ',
      'background:#2aa898;color:#081211;font-weight:700;padding:2px 6px;border-radius:3px 0 0 3px;',
      'background:#101918;color:#8ad8cc;font-weight:500;padding:2px 8px;border-radius:0 3px 3px 0;'
    );
  }
}

import { initDom } from './core/dom.js';
import { initOsmData } from './data/osm-loader.js';
import { initMath } from './core/math.js';
import { initRenderer } from './engine/renderer.js';
import { initBuildingMat } from './world/buildings/building-mat.js';
import { initFacadeModules } from './world/buildings/facade-modules.js';
import { initGround } from './world/ground.js';
import { initRoads } from './world/roads.js';
import { initOsmBuildings } from './world/buildings/osm-buildings.js';
import { initLandmarkToolkit } from './world/landmarks/toolkit.js';
import { initSiringMenaraBekantan } from './world/landmarks/banjarmasin/siring-menara-bekantan.js';
import { initSabilalMuhtadin } from './world/landmarks/banjarmasin/sabilal-muhtadin.js';
import { initJembatanAlalakBridges } from './world/landmarks/banjarmasin/jembatan-alalak-bridges.js';
import { initDutaMallCivic } from './world/landmarks/banjarmasin/duta-mall-civic.js';
import { initPelabuhanTrisakti } from './world/landmarks/banjarmasin/pelabuhan-trisakti.js';
import { initPasarTerapung } from './world/landmarks/banjarmasin/pasar-terapung.js';
import { initBandaraSyamsudinNoor } from './world/landmarks/banjarmasin/bandara-syamsudin-noor.js';
import { initVegetationAndBakes } from './world/vegetation/trees-wind-bakes.js';
import { initTraffic } from './sim/traffic.js';
import { initStreetFurniture } from './world/streetscape/street-furniture.js';
import { initSurfaceMaps } from './data/surf-loader.js';
import { initTransitDecor } from './world/streetscape/transit-decor.js';
import { initTrainsPedsLife } from './sim/trains-peds-life.js';
import { initCloudsAviationPrecip } from './atmosphere/clouds-aviation-precip.js';
import { initSkyWeather } from './atmosphere/sky-weather.js';
import { initPostPipeline } from './post/pipeline.js';
import { initCameraPickingHud } from './ui/camera-picking-hud.js';
import { initShadowsWindAQ } from './loop/shadows-wind-aq.js';
import { initAudio } from './audio/audio-engine.js';
import { initFrameLoop } from './loop/frame-loop.js';
import { createTileDecodePool, loadPrebakedAssets } from './core/compiled-loader.js';
import { createResourceRegistry } from './core/resource-registry.js';
import { createTileStreamManager } from './world/tile-stream-manager.js';

document.documentElement.classList.add('css-ok');
{
  const lt = window.__longTasks = {
    count: 0, totalMs: 0, maxMs: 0,
    duringBootCount: 0, duringBootMaxMs: 0,
    afterBootCount: 0, afterBootMaxMs: 0,
    bootDoneAt: 0,
  };
  try {
    if (typeof PerformanceObserver !== 'undefined') {
      const po = new PerformanceObserver(list => {
        for (const e of list.getEntries()) {
          const d = e.duration || 0;
          lt.count++;
          lt.totalMs += d;
          if (d > lt.maxMs) lt.maxMs = +d.toFixed(1);
          if (!lt.bootDoneAt || e.startTime <= lt.bootDoneAt) {
            lt.duringBootCount++;
            if (d > lt.duringBootMaxMs) lt.duringBootMaxMs = +d.toFixed(1);
          } else {
            lt.afterBootCount++;
            if (d > lt.afterBootMaxMs) lt.afterBootMaxMs = +d.toFixed(1);
          }
        }
      });
      po.observe({ type: 'longtask', buffered: true });
    }
  } catch (_) {}
}
{
  const root = document.documentElement, ok = () => root.classList.add('fonts-ok');
  const t = setTimeout(ok, 1200);
  const gate = () => {
    const f = document.fonts;
    (f && f.load ? Promise.all([f.load('400 48px "Bricolage Grotesque"'), f.load('780 48px "Bricolage Grotesque"')]) : Promise.resolve())
      .catch(() => {}).then(() => { clearTimeout(t); ok(); });
  };
  const g = document.getElementById('gfonts');
  if (!g) gate();
  else if (g.sheet) { g.media = 'all'; gate(); }
  else g.addEventListener('load', () => { g.media = 'all'; gate(); }, { once: true });
}

async function boot() {
  const _tBoot0 = performance.now();
  const _prof = [];
  const _heapDeltas = [];
  const step = async (name, fn) => {
    const h0 = performance.memory?.usedJSHeapSize || 0;
    const t0 = performance.now();
    const res = await fn();
    const h1 = performance.memory?.usedJSHeapSize || 0;
    _prof.push([name, Math.round(performance.now() - t0)]);
    if (h0 && h1) _heapDeltas.push([name, +((h1 - h0) / 1048576).toFixed(1), +(h1 / 1048576).toFixed(1)]);
    return res;
  };
  const ctx = {
    state: { hydrationDone: false, _loopFaultCount: 0, ELEVST: [] },
    resources: createResourceRegistry(),
    worldB: null,
    worldBPromise: null,
    cloudNoise3D: null,
    WORLD_ANCHORS: { seats: [], crosswalks: [], sidewalks: [], halteDecks: [], pklSpots: [] },
    _pedY: new THREE.Vector3(0, 1, 0),
    VEH: [], PEDS: [], EDGES: [], TRAINS: [], STOPS: [], VMESH: {}, TRAIN_MESHES: [],
    AVIATION_MESHES: [], REAL_JETS: [],
  };

  await step('dom', () => initDom(ctx));
  const mLite = !!ctx.CFG?.mobileLite;
  ctx.tileDecodePool = createTileDecodePool(mLite ? 1 : 2);
  ctx.resources.createScope('core').trackCleanup(() => ctx.tileDecodePool?.dispose?.());
  const prebakedOpts = {
    mobileLite: mLite,
    mobileShader: !!ctx.CFG?.mobileShader,
    bakeDownsample: ctx.CFG?.bakeDownsample || 1,
  };
  if (mLite) {
    await step('osmData', () => initOsmData(ctx));
    ctx.PREBAKED = await step('prebaked', () => loadPrebakedAssets(import.meta.env?.BASE_URL || './', ctx.tileDecodePool, prebakedOpts));
  } else {
    const prebakedPromise = loadPrebakedAssets(import.meta.env?.BASE_URL || './', ctx.tileDecodePool, prebakedOpts);
    await step('osmData', () => initOsmData(ctx));
    ctx.PREBAKED = await prebakedPromise;
  }
  await step('math', () => initMath(ctx));
  await step('renderer', () => initRenderer(ctx));
  ctx.tileStream = createTileStreamManager(ctx);
  await step('buildingMat', () => initBuildingMat(ctx));
  await step('facadeModules', () => initFacadeModules(ctx));
  await step('ground', () => initGround(ctx));
  await step('roads', () => initRoads(ctx));
  await step('osmBuildings', () => initOsmBuildings(ctx));
  await step('landmarkToolkit', () => initLandmarkToolkit(ctx));

  /* Stage 0 Hero Landmarks: appear IMMEDIATELY on Frame 1!
     Siring Menara Pandang & Patung Bekantan + Masjid Raya Sabilal Muhtadin + Jembatan Sungai Alalak + Bandara Syamsudin Noor (BDJ) */
  await step('heroLandmarks', async () => {
    await initSiringMenaraBekantan(ctx);
    await initSabilalMuhtadin(ctx);
    await initJembatanAlalakBridges(ctx);
    await initBandaraSyamsudinNoor(ctx);
    if (ctx.LMK?.bins?.size) ctx.LMK.flush();
  });

  await step('vegAndBakes', () => initVegetationAndBakes(ctx));
  await step('traffic', () => initTraffic(ctx));
  await step('surfaceMaps', () => initSurfaceMaps(ctx));
  await step('cloudsAviation', () => initCloudsAviationPrecip(ctx));
  await step('skyWeather', () => initSkyWeather(ctx));
  await step('postPipeline', () => initPostPipeline(ctx));
  await step('cameraHud', () => initCameraPickingHud(ctx));
  await step('audio', () => initAudio(ctx));
  await step('shadowsWindAQ', () => initShadowsWindAQ(ctx));
  await step('frameLoop', () => initFrameLoop(ctx));

  const totalMs = Math.round(performance.now() - _tBoot0);
  window.__bootProfile = {
    totalMs,
    hydratedMs: null,
    steps: _prof,
    top: _prof.slice().sort((a, b) => b[1] - a[1]).slice(0, 12),
    heapDeltas: _heapDeltas,
    vegProf: window.__vegProf,
    flProf: window.__flProf,
  };
  const _publishBootDataset = () => {
    try {
      const mem = performance.memory;
      document.documentElement.dataset.boot = JSON.stringify({
        totalMs,
        hydratedMs: window.__bootProfile.hydratedMs,
        heapUsedMB: mem ? +(mem.usedJSHeapSize / 1048576).toFixed(1) : null,
        topTime: _prof.slice().sort((a, b) => b[1] - a[1]).slice(0, 10),
      });
    } catch (_) {}
  };
  _publishBootDataset();

  /* Stage 1: Budgeted post-reveal hydration (Wave 2 landmarks + streetscape + peds/PKL/birds) */
  const yieldFrame = () => new Promise(r => requestAnimationFrame(r));
  const stage1Tasks = [
    ['dutaMallCivic', () => initDutaMallCivic(ctx)],
    ['pelabuhanTrisakti', () => initPelabuhanTrisakti(ctx)],
    ['pasarTerapung', () => initPasarTerapung(ctx)],
    ['lmkFlushWave2', () => {
      if (ctx.LMK?.bins?.size) ctx.LMK.flush();
      ctx.flushStage1Trees?.();
      ctx.rebuildPickIndex?.();
      window.__modKey = '';
      ctx.shadowRegistry?.markDirty?.();
      if (ctx.SH) ctx.SH.needStatic = true;
    }],
    ['streetFurniture', async () => {
      await initStreetFurniture(ctx);
      window.__modKey = '';
      ctx.audio?.refreshDynamicAnchors?.();
    }],
    ['transitDecor', () => initTransitDecor(ctx)],
    ['trainsPedsLife', () => initTrainsPedsLife(ctx)],
  ];
  (async () => {
    for (const [name, fn] of stage1Tasks) {
      await yieldFrame();
      try {
        await step(name, fn);
      } catch (e) {
        console.error(`[BanjSim Stage1 ${name}]`, e);
      }
    }
    const spEl = ctx.$?.('#sp');
    if (spEl) spEl.textContent = (ctx.PEDS?.length || 0).toLocaleString('id-ID');
    ctx.freezeStaticMatrices?.();
    ctx.state.hydrationDone = true;
    ctx.state._rescanShadows = true;
    window.__modKey = '';
    ctx.applyWorldModeVisibility?.((ctx.CEL?.cur || 0) > 0.35, true);
    if (ctx.SH) ctx.SH.needStatic = true;
    if (ctx.DYN) ctx.DYN.scanF = -999;
    window.__bootProfile.hydratedMs = Math.round(performance.now() - _tBoot0);
    window.__bootProfile.top = _prof.slice().sort((a, b) => b[1] - a[1]).slice(0, 12);
    _publishBootDataset();
  })();
}

boot().catch(err => {
  console.error('[BanjSim boot failed]', err);
  const el = document.getElementById('err');
  if (el) {
    el.style.display = 'block';
    el.textContent = 'Boot error: ' + (err?.message || String(err));
  }
});
