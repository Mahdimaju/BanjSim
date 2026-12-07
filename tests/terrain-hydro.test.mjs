import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { createTerrainEngine, TERRAIN_CONSTANTS } from '../src/world/terrain-engine.js';
import { decodeJKBK } from '../src/core/jkbk-format.js';
import { BANJSIM_DATUM } from '../src/core/banjsim-datum.js';

const demJson = JSON.parse(fs.readFileSync('public/data/banjarmasin-dem.json', 'utf8'));

test('Real Copernicus bare-earth Banjarmasin DEM rises from river delta toward Landasan Ulin / BDJ', () => {
  assert.deepEqual(demJson.slab, BANJSIM_DATUM.SLAB);
  const ter = createTerrainEngine({ slab: demJson.slab, demJson, mode: 'dem', demScale: 1.0 });
  const hSiring = ter.getDemASL(199, -196);
  const hTrisakti = ter.getDemASL(-3819, 1722);
  const hBdj = ter.getDemASL(19026, 13667);

  assert.ok(hSiring >= 0 && hSiring <= 8.0, `Expected Siring delta 0..8m ASL, got ${hSiring}`);
  assert.ok(hTrisakti >= 0 && hTrisakti <= 8.0, `Expected Trisakti 0..8m ASL, got ${hTrisakti}`);
  assert.ok(hBdj > hSiring + 4.0, `Bandara Syamsudin Noor (${hBdj}m) must sit higher than Siring delta (${hSiring}m)`);
});

test('Diorama datum stays strictly y=0 under Siring and BDJ Runway 10/28 flat boxes', () => {
  const ter = createTerrainEngine({
    slab: demJson.slab,
    demJson,
    mode: 'diorama',
    flatBoxes: [
      [-250, -650, 420, 350],
      [16800, 12400, 21200, 14700],
    ],
  });
  assert.equal(ter.getGroundY(199, -196), 0, 'Menara Pandang sits on y=0 datum');
  assert.equal(ter.getGroundY(19026, 13667), 0, 'BDJ Runway 10/28 sits on y=0 datum');
});

test('Hydro-recession hierarchy: carved Barito/Martapura rivers sit strictly below street grade', () => {
  const ter = createTerrainEngine({ slab: demJson.slab, demJson, mode: 'diorama' });
  const c = TERRAIN_CONSTANTS;
  const streetY = 0.20;

  assert.ok(c.RIVER_BED_Y < c.RIVER_WATER_Y - 0.5, 'Riverbed below waterline');
  assert.ok(ter.getWaterY(0, 0, true) < streetY - 1.1, 'River ribbon >1.1m below street');
  assert.ok(ter.getWaterY(0, 0, false) < streetY - 1.1, 'River polygon >1.1m below street');
  assert.ok(ter.getWaterY(3, 0, false) > 0, 'Architectural fountain above plaza');
  assert.ok(c.RIVER_BOAT_Y >= c.RIVER_WATER_Y && c.RIVER_BOAT_Y <= c.RIVER_WATER_Y + 0.1, 'Klotok/jukung float on waterline');

  const flatTer = createTerrainEngine({ slab: demJson.slab, demJson, mode: 'flat' });
  assert.ok(flatTer.getWaterY(0, 0, true) > 0);
});

test('Compiled core-bakes.bin.gz (when present) carves Barito/Martapura river channels', {
  skip: !fs.existsSync('public/compiled/core-bakes.bin.gz'),
}, () => {
  const coreBuf = zlib.gunzipSync(fs.readFileSync('public/compiled/core-bakes.bin.gz'));
  const coreBakes = decodeJKBK(coreBuf.buffer.slice(coreBuf.byteOffset, coreBuf.byteOffset + coreBuf.byteLength)).entries;
  assert.ok(coreBakes.terrainDem && coreBakes.envSdf);
  const td = coreBakes.terrainDem;
  assert.ok(td.w <= 4096 && td.h <= 4096);
  let carvedPixels = 0;
  for (let k = 0; k < td.w * td.h; k++) {
    if (td.data[k * 4 + 2] > 180) carvedPixels++;
  }
  assert.ok(carvedPixels > 25000, `Expected >25k deeply carved river pixels across Barito & Martapura, got ${carvedPixels}`);
});
