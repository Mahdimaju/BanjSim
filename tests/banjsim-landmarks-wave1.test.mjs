import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { getWave1LandmarkSpecs, initSiringMenaraBekantan } from '../src/world/landmarks/banjarmasin/siring-menara-bekantan.js';
import { getSabilalSpec, initSabilalMuhtadin } from '../src/world/landmarks/banjarmasin/sabilal-muhtadin.js';
import { getAlalakBridgeSpec, initJembatanAlalakBridges } from '../src/world/landmarks/banjarmasin/jembatan-alalak-bridges.js';
import { inSlab } from '../src/core/banjsim-datum.js';

function createMockLandmarkCtx() {
  const puts = [];
  const mat = new THREE.MeshStandardMaterial({ color: 0xcccccc });
  const frame = (cx, cz, a) => {
    const u = [Math.cos(a), Math.sin(a)], v = [-u[1], u[0]];
    return { cx, cz, a, u, v, ry: -a, P: (du, dv) => [cx + u[0] * du + v[0] * dv, cz + u[1] * du + v[1] * dv], P3: (du, dv, y) => [cx + u[0] * du + v[0] * dv, y, cz + u[1] * du + v[1] * dv] };
  };
  const box = (fr, du, dv, y0, lu, h, lv) => {
    const [x, z] = fr.P(du, dv);
    return new THREE.BoxGeometry(lu, h, lv).rotateY(fr.ry).translate(x, y0 + h / 2, z);
  };
  const cyl = (x, z, y0, h, r0, r1, seg = 12) => new THREE.CylinderGeometry(r1, r0, h, seg).translate(x, y0 + h / 2, z);
  const tris = (pts) => {
    const pos = [];
    for (let i = 0; i < pts.length; i += 3) pos.push(...pts[i], ...pts[i + 1], ...pts[i + 2]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return g;
  };
  const quad = (a, b, c, d) => [a, b, c, a, c, d];
  const gable = (fr, u0, u1, hw, ye, yr, ov = 0.6) => ({
    roof: tris([...quad(fr.P3(u0 - ov, -hw - ov, ye), fr.P3(u1 + ov, -hw - ov, ye), fr.P3(u1 + ov, 0, yr), fr.P3(u0 - ov, 0, yr))]),
    ends: tris([fr.P3(u0, -hw, ye), fr.P3(u0, hw, ye), fr.P3(u0, 0, yr)]),
  });
  const hip = (fr, u0, u1, v0, v1, ye, yr) => {
    const hw = (v1 - v0) / 2, vc = (v0 + v1) / 2, r0 = Math.min(u0 + hw, (u0 + u1) / 2), r1 = Math.max(u1 - hw, (u0 + u1) / 2);
    return tris([...quad(fr.P3(u0, v0, ye), fr.P3(u1, v0, ye), fr.P3(r1, vc, yr), fr.P3(r0, vc, yr))]);
  };
  let nextFid = 0;
  return {
    puts,
    CUSTOM_STERILE_RECTS: [],
    LK: { frame, box, cyl, tris, quad, gable, hip },
    LMK: {
      put(m, g, fid) {
        const arr = g.attributes.position.array;
        assert.ok(arr.length > 0, 'geometry has vertices');
        for (let i = 0; i < arr.length; i++) assert.ok(Number.isFinite(arr[i]), `vertex ${i} must be finite (fid=${fid})`);
        puts.push({ m, count: g.attributes.position.count, fid });
        g.dispose();
      },
    },
    ORN: {
      crescent: (R, d) => new THREE.BoxGeometry(R, R, d),
      star5: (R, r, d) => new THREE.BoxGeometry(R, R, d),
    },
    addFeat: () => nextFid++,
    solidMat: () => mat,
    glassMat: () => mat,
    nightGlowMat: () => mat,
    goldM: mat, lampLM: mat, marble: mat, spireM: mat, stoneLM: mat, tileM: mat, woodLM: mat, waterMat: mat,
  };
}

test('Wave 1 Banjarmasin landmarks anchor to verified coordinates inside slab with grounded plinths', () => {
  const siring = getWave1LandmarkSpecs();
  const sabilal = getSabilalSpec();
  const alalak = getAlalakBridgeSpec();
  for (const spec of [siring.menaraPandang, siring.patungBekantan, siring.rumahAnno, sabilal, alalak]) {
    assert.equal(inSlab(spec.cx, spec.cz), true, `${spec.name} (${spec.cx},${spec.cz}) inside slab`);
    assert.ok(spec.plinthY <= -0.15, `${spec.name} plinthY=${spec.plinthY} must embed <= -0.15m`);
    assert.ok(spec.heightM >= 6, `${spec.name} realistic elevation`);
  }
  assert.ok(sabilal.mainMinaretH >= 40, 'Sabilal main minaret >= 40m');
  assert.ok(alalak.pylonH >= 28 && alalak.cablePairs >= 10, 'Jembatan Alalak curved cable-stayed pylons & cables');
});

test('Wave 1 Banjarmasin landmark builders emit clean finite procedural geometry with zero NaNs', async () => {
  const ctx = createMockLandmarkCtx();
  await initSiringMenaraBekantan(ctx);
  await initSabilalMuhtadin(ctx);
  await initJembatanAlalakBridges(ctx);
  assert.ok(ctx.puts.length >= 250, `expected rich procedural assemblies, got ${ctx.puts.length}`);
  assert.ok(ctx.CUSTOM_STERILE_RECTS.length >= 8, `expected parcel exclusions registered, got ${ctx.CUSTOM_STERILE_RECTS.length}`);
});
