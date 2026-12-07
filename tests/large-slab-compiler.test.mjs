import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { decodeJKST } from '../src/core/jkst-format.js';

test('compiled BanjSim assets keep all textures <=4096px and encode BDJ without Int16 LOD2 clamping', () => {
  const manifest = JSON.parse(fs.readFileSync('public/compiled/manifest.json', 'utf8'));
  assert.deepEqual(manifest.slab, [-7400, -6000, 21600, 15700]);
  assert.ok(manifest.wind.gw <= 600 && manifest.wind.gh <= 600, `wind grid ${manifest.wind.gw}x${manifest.wind.gh} must scale for 29km slab`);
  for (const [name, info] of Object.entries(manifest.cityBakes.maps)) {
    assert.ok(info.w <= 4096 && info.h <= 4096, `${name} (${info.w}x${info.h}) exceeds 4096px`);
  }
  assert.ok(manifest.bldgTiles.lod2.scaleXZ >= 0.45, `LOD2 scaleXZ=${manifest.bldgTiles.lod2.scaleXZ} must prevent Int16 overflow`);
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
