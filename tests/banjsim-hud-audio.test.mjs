import test from 'node:test';
import assert from 'node:assert/strict';
import { BANJSIM_DISTRICTS, resolveAreaLabel } from '../src/ui/banjsim-districts-hud.js';
import { BANJSIM_ANCHORS, toXZ } from '../src/core/banjsim-datum.js';

test('BANJSIM_DISTRICTS resolves authentic Banjarmasin and BDJ area labels with zero Jakarta leakage', () => {
  assert.ok(BANJSIM_DISTRICTS.length >= 15, `expected >= 15 Banjarmasin–BDJ districts, got ${BANJSIM_DISTRICTS.length}`);
  const siringLabel = resolveAreaLabel(...toXZ(...BANJSIM_ANCHORS.menaraPandang));
  const bdjLabel = resolveAreaLabel(...toXZ(...BANJSIM_ANCHORS.bandaraSyamsudinNoor));
  const alalakLabel = resolveAreaLabel(...toXZ(...BANJSIM_ANCHORS.jembatanAlalak));
  const trisaktiLabel = resolveAreaLabel(...toXZ(...BANJSIM_ANCHORS.pelabuhanTrisakti));

  assert.match(siringLabel, /Siring|Banjarmasin Tengah|Martapura/i);
  assert.match(bdjLabel, /Syamsudin Noor|Landasan Ulin|BDJ/i);
  assert.match(alalakLabel, /Alalak|Kayu Tangi|Banjarmasin Utara/i);
  assert.match(trisaktiLabel, /Trisakti|Barito|Banjarmasin Barat/i);

  for (const d of BANJSIM_DISTRICTS) {
    assert.doesNotMatch(d.n, /Monas|Thamrin|Sudirman Jakarta|Istiqlal|Gambir|Tanah Abang|Semanggi|SCBD|Blok M/i, `Jakarta leak in district "${d.n}"`);
  }
});
