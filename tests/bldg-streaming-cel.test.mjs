import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveBanjarmasinDistrict, resolveResidentialTier } from '../src/world/buildings/regional-grammars/banjarmasin-districts.js';
import { createChunkResidencyController } from '../src/world/tile-stream-manager.js';

test('Banjarmasin district resolver covers downtown, port, A. Yani, and BDJ airport', () => {
  assert.equal(resolveBanjarmasinDistrict(100, -100), 'siring_civic');
  assert.equal(resolveBanjarmasinDistrict(-3800, 1700), 'trisakti_port');
  assert.equal(resolveBanjarmasinDistrict(1360, 520), 'ayani_commercial');
  assert.equal(resolveBanjarmasinDistrict(19026, 13667), 'syamsudin_noor_airport');
  assert.equal(resolveResidentialTier('kampung_sungai', 'mixed', 'kampung', 42, 4.5), 'kampung_gang');
});

test('universal bldgStreamer LRU controller enforces maxResident across 29km Siring->BDJ pan', () => {
  const chunks = [];
  for (let ix = 0; ix < 12; ix++) {
    for (let iz = 0; iz < 10; iz++) {
      chunks.push({ id: `${ix}_${iz}`, tx: ix * 2000, tz: iz * 1500, mounted: false, lastFrame: 0 });
    }
  }
  const ctrl = createChunkResidencyController(chunks, { maxResident: 6, baseLoadR: 3200, keepPad: 800 });
  for (let f = 1; f <= 40; f++) ctrl.step(0, 0, f, 4);
  assert.ok(ctrl.mountedCount <= 6 && ctrl.mountedCount > 0, `mounted=${ctrl.mountedCount}`);
  for (let f = 41; f <= 120; f++) ctrl.step(19026, 13667, f, 4);
  assert.ok(ctrl.mountedCount <= 6, `LRU must cap resident chunks after 29km pan, got ${ctrl.mountedCount}`);
  assert.ok(ctrl.evictedCount > 0, 'distant Siring chunks must evict after panning to BDJ');
});
