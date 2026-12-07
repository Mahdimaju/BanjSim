import test from 'node:test';
import assert from 'node:assert/strict';
import { getWitaHour } from '../src/atmosphere/sky-weather.js';
import { evaluateBdjFlightProfile } from '../src/atmosphere/aviation.js';
import { pickBanjarbakulaLiveryForPos } from '../src/sim/banjarbakula-livery.js';
import { BDJ_RUNWAY_SPEC } from '../src/world/landmarks/banjarmasin/bandara-syamsudin-noor.js';

test('pickBanjarbakulaLiveryForPos assigns corridor-specific Trans Banjarbakula & DAMRI BDJ liveries', () => {
  const bdjRow = pickBanjarbakulaLiveryForPos(18000, 13000, () => 0.15);
  assert.equal(bdjRow, 4, 'BDJ corridor prioritizes DAMRI Ekspres Bandara BDJ');
  const northRow = pickBanjarbakulaLiveryForPos(0, -3500, () => 0.20);
  assert.equal(northRow, 2, 'Kayu Tangi/Alalak corridor assigns BISKITA Koridor 3');
  const portRow = pickBanjarbakulaLiveryForPos(-3800, 1700, () => 0.20);
  assert.equal(portRow, 3, 'Pelabuhan Trisakti corridor assigns Teman Bus Koridor 4');
});

test('getWitaHour computes UTC+8 WITA decimal hour accurately', () => {
  // 2026-06-15T04:30:00Z -> 12:30 WITA
  const noon = getWitaHour(new Date('2026-06-15T04:30:00Z'));
  assert.ok(Math.abs(noon - 12.5) < 1e-4, `expected 12.5 WITA, got ${noon}`);
  // 2026-06-15T22:15:00Z -> 06:15 WITA next day
  const dawn = getWitaHour(new Date('2026-06-15T22:15:00Z'));
  assert.ok(Math.abs(dawn - 6.25) < 1e-4, `expected 6.25 WITA, got ${dawn}`);
});

test('evaluateBdjFlightProfile aligns landing/rollout/takeoff smoothly with Runway 10/28', () => {
  const approach = evaluateBdjFlightProfile(0.08, 'arrival', BDJ_RUNWAY_SPEC);
  const touchdown = evaluateBdjFlightProfile(0.50, 'arrival', BDJ_RUNWAY_SPEC);
  const climb = evaluateBdjFlightProfile(0.88, 'departure', BDJ_RUNWAY_SPEC);

  assert.ok(approach.y > 40, `approach altitude should be > 40m, got ${approach.y}`);
  assert.ok(touchdown.y >= 2.0 && touchdown.y <= 5.5, `touchdown wheels on runway, got ${touchdown.y}`);
  assert.ok(climb.y > 80, `departure climb altitude should be > 80m, got ${climb.y}`);
  assert.ok(Number.isFinite(approach.x) && Number.isFinite(approach.z));
  assert.ok(Number.isFinite(climb.x) && Number.isFinite(climb.z));
});
