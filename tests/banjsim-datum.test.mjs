import test from 'node:test';
import assert from 'node:assert/strict';
import { BANJSIM_DATUM, BANJSIM_ANCHORS, toXZ, toLL, inSlab } from '../src/core/banjsim-datum.js';

test('BANJSIM_DATUM projection round-trips and encloses all Banjarmasin + BDJ anchors', () => {
  assert.deepEqual(BANJSIM_DATUM.SLAB, [-7400, -6000, 21600, 15700]);
  assert.equal(BANJSIM_DATUM.TZ, 'Asia/Makassar');
  assert.equal(BANJSIM_DATUM.TZ_OFFSET_H, 8);
  for (const [name, [lon, lat]] of Object.entries(BANJSIM_ANCHORS)) {
    const [x, z] = toXZ(lon, lat);
    assert.equal(inSlab(x, z), true, `${name} (${x}, ${z}) must be strictly inside slab`);
    const [rlon, rlat] = toLL(x, z);
    assert.ok(Math.abs(rlon - lon) < 1e-6 && Math.abs(rlat - lat) < 1e-6, `${name} round-trip drift`);
  }
  const [ax, az] = toXZ(114.7625, -3.4422);
  assert.ok(ax > 18500 && ax < 19600 && az > 13200 && az < 14200, `BDJ airport metric placement (${ax}, ${az})`);
});
