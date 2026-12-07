import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import {
  classifyMedianProfile,
  createRoadCorridorIndex,
} from '../src/world/road-corridor-intel.js';

function loadRealOsmRoads() {
  const raw = JSON.parse(zlib.gunzipSync(fs.readFileSync('public/data/banjarmasin.json.gz')));
  const Qd = raw[0].q;
  const pts2 = (a) => {
    const o = [];
    for (let i = 0; i < a.length; i += 2) o.push([a[i] * Qd, a[i + 1] * Qd]);
    return o;
  };
  return raw.slice(1).filter((d) => d.k === 'r').map((r) => ({ ...r, pts: pts2(r.p) }));
}

test('grade separation isolates elevated flyovers from ground carriageway envelopes', () => {
  const roads = [
    { id: 'gnd_mw', c: 'trunk', w: 12, y: 0, pts: [[0, 0], [100, 0]] },
    { id: 'fly_over', c: 'trunk', w: 10, y: 1, bk: 'fly', pts: [[50, -40], [50, 40]] },
    {
      r: { id: 'ramp_var', c: 'trunk_link', w: 7, y: 1 },
      pl: { p: [[0, 30], [30, 30], [60, 30]] },
      yfn: (s) => 0.5 + (s / 60) * 6.0,
    },
  ];
  const idx = createRoadCorridorIndex(roads);
  assert.equal(idx.isOnGroundCarriageway(50, 0, 0.0), true);
  assert.equal(idx.isOnGroundCarriageway(50, 20, 0.0), false);
  assert.equal(idx.isOnGroundCarriageway(8, 30, 0.0), true);
  assert.equal(idx.isOnGroundCarriageway(52, 30, 0.0), false);
});

test('oriented footprint span guard catches turf corner overhang onto highway shoulder', () => {
  const idx = createRoadCorridorIndex([
    { id: 'tr1', c: 'trunk', w: 12, y: 0, pts: [[0, 0], [100, 0]] },
  ]);
  assert.equal(idx.checkSegmentSpanClear(50, 8.4, 1, 0, 2.575, 2.575, 0.0), false);
  assert.equal(idx.checkSegmentSpanClear(50, 9.0, 1, 0, 2.575, 2.575, 0.0), true);
});

test('classifyMedianProfile enforces narrow median zero-tree rule', () => {
  assert.equal(classifyMedianProfile(0.40, 'toll_center'), 'none');
  assert.equal(classifyMedianProfile(0.95, 'toll_center'), 'jersey_only');
  assert.equal(classifyMedianProfile(1.80, 'toll_center'), 'toll_potted_median');
  assert.equal(classifyMedianProfile(1.80, 'toll_separator'), 'curbed_shrub_berm');
  assert.equal(classifyMedianProfile(3.60, 'toll_separator'), 'columnar_palm_berm');
  assert.equal(classifyMedianProfile(6.50, 'toll_separator'), 'landscaped_island');
});

test('real OSM Banjarmasin Jl. Ahmad Yani corridor indexing detects carriageways cleanly', {
  skip: !fs.existsSync('public/data/banjarmasin.json.gz'),
}, () => {
  const roads = loadRealOsmRoads();
  const aYani = roads.filter((r) => /a(?:ch|h)mad\s+yani|a\.?\s*yani/i.test(r.n || ''));
  assert.ok(aYani.length >= 20, `Expected >=20 Jl. Ahmad Yani segments, got ${aYani.length}`);
  const idx = createRoadCorridorIndex(aYani);
  const sample = aYani[0].pts[0];
  assert.equal(idx.isOnGroundCarriageway(sample[0], sample[1], 0.0), true);
});
