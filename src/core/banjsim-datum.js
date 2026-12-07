/**
 * BanjSim Locked Geospatial Datum & Verified Landmark Anchors.
 *
 * Right-handed metric projection (`1 Three.js unit = 1 meter`):
 *   +X = East, +Y = Up, +Z = South
 * Origin centered on downtown Banjarmasin (Menara Pandang / Masjid Raya Sabilal Muhtadin civic axis).
 * Slab encloses all 5 kecamatan of Kota Banjarmasin + Jl. A. Yani / Lingkar Selatan corridor +
 * Bandara Internasional Syamsudin Noor (BDJ).
 */

export const BANJSIM_DATUM = Object.freeze({
  LON0: 114.5913,
  LAT0: -3.3186,
  KX: 111133.4, // 111320 * cos(-3.3186 deg)
  KZ: 110574.0,
  QD: 0.5,
  SLAB: Object.freeze([-7400, -6000, 21600, 15700]), // 29.0 km (E-W) x 21.7 km (N-S)
  START: Object.freeze([114.5922, -3.3182]), // Downtown Siring / Menara Pandang / Sabilal Muhtadin
  TZ: 'Asia/Makassar',
  TZ_OFFSET_H: 8,
  SOLAR_LAT_DEG: -3.3186,
});

export function toXZ(lon, lat) {
  return [
    (lon - BANJSIM_DATUM.LON0) * BANJSIM_DATUM.KX,
    -(lat - BANJSIM_DATUM.LAT0) * BANJSIM_DATUM.KZ,
  ];
}

export function toLL(x, z) {
  return [
    x / BANJSIM_DATUM.KX + BANJSIM_DATUM.LON0,
    -z / BANJSIM_DATUM.KZ + BANJSIM_DATUM.LAT0,
  ];
}

export function inSlab(x, z, margin = 0) {
  const [sx0, sz0, sx1, sz1] = BANJSIM_DATUM.SLAB;
  return x >= sx0 + margin && x <= sx1 - margin && z >= sz0 + margin && z <= sz1 - margin;
}

/**
 * Verified geographic coordinates [lon, lat] of primary Banjarmasin & Bandara Syamsudin Noor anchors.
 */
export const BANJSIM_ANCHORS = Object.freeze({
  menaraPandang: Object.freeze([114.59309, -3.31683]),
  patungBekantan: Object.freeze([114.59225, -3.31443]),
  sabilalMuhtadin: Object.freeze([114.59125, -3.31901]),
  balaiKota: Object.freeze([114.58820, -3.31880]),
  jembatanAlalak: Object.freeze([114.58970, -3.27720]),
  jembatanMerdeka: Object.freeze([114.59110, -3.32195]),
  jembatanDewi: Object.freeze([114.59260, -3.32480]),
  jembatanPasarLama: Object.freeze([114.59255, -3.31190]),
  jembatanAntasari: Object.freeze([114.59640, -3.32570]),
  jembatanBasirih: Object.freeze([114.57620, -3.36120]),
  flyoverAYaniKm45: Object.freeze([114.61840, -3.34460]),
  dutaMall: Object.freeze([114.60356, -3.32336]),
  rsudUlin: Object.freeze([114.60420, -3.32210]),
  pelabuhanTrisakti: Object.freeze([114.55694, -3.33417]),
  pasarTerapungKuin: Object.freeze([114.56792, -3.29167]),
  pasarTerapungSiring: Object.freeze([114.59265, -3.31610]),
  pulauKembang: Object.freeze([114.54420, -3.30250]),
  bundaranKayuTangi: Object.freeze([114.58930, -3.28960]),
  bundaranLiangAnggang: Object.freeze([114.71640, -3.44950]),
  bandaraSyamsudinNoor: Object.freeze([114.76250, -3.44220]),
  bdjTerminal: Object.freeze([114.75680, -3.43860]),
  bdjRunway10: Object.freeze([114.74950, -3.44010]),
  bdjRunway28: Object.freeze([114.77320, -3.44410]),
});
