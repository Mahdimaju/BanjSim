import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';

test('banjarmasin.json.gz and banjarmasin-dem.json cover full 29x21.7km slab with rivers and BDJ aeroways', () => {
  const gz = fs.readFileSync('public/data/banjarmasin.json.gz');
  assert.ok(gz.length > 1_000_000 && gz.length < 48_000_000, `gzip size ${gz.length} must be valid and <48MB`);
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
  assert.ok((counts.w || 0) >= 400 && hasWideWater, `expected >=400 waterways & wide water polygons, got w=${counts.w}, wide=${hasWideWater}`);
  assert.ok(hasAero && bdjBldgs >= 500, `expected BDJ aeroway=${hasAero} and bdjBldgs=${bdjBldgs} >= 500`);

  const dem = JSON.parse(fs.readFileSync('public/data/banjarmasin-dem.json', 'utf8'));
  assert.deepEqual(dem.slab, [-7400, -6000, 21600, 15700]);
  assert.equal(dem.elevDm.length, dem.w * dem.h);
  assert.ok(dem.maxASL > dem.minASL && Number.isFinite(dem.siringASL));
});
