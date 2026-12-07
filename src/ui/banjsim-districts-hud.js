import { BANJSIM_ANCHORS, toXZ } from '../core/banjsim-datum.js';

/**
 * 17 Verified Banjarmasin -> Banjarbaru / Bandara Syamsudin Noor (BDJ) Districts & Corridors.
 * Used by HUD area badge, 3D floating macro/micro map labels, and minimap quick-orientation.
 */
export const BANJSIM_DISTRICTS = Object.freeze([
  { id: 'siring',        n: 'Siring Martapura · Banjarmasin Tengah', lon: 114.59309, lat: -3.31683, r: 900,  pri: 5 },
  { id: 'sabilal',       n: 'Masjid Sabilal Muhtadin · Sudirman',    lon: 114.59125, lat: -3.31901, r: 850,  pri: 5 },
  { id: 'balaikota',     n: 'Balai Kota · Lambung Mangkurat',        lon: 114.58820, lat: -3.31880, r: 850,  pri: 4 },
  { id: 'dutamall',      n: 'Duta Mall · Jl. Achmad Yani Km 2',      lon: 114.60356, lat: -3.32336, r: 1100, pri: 5 },
  { id: 'pasarlama',     n: 'Pasar Lama · Sungai Martapura',         lon: 114.59255, lat: -3.31190, r: 900,  pri: 4 },
  { id: 'antasari',      n: 'Pasar Baru · Sentra Antasari',          lon: 114.59640, lat: -3.32570, r: 950,  pri: 4 },
  { id: 'kayutangi',     n: 'Kayu Tangi · Banjarmasin Utara',        lon: 114.58930, lat: -3.28960, r: 1600, pri: 4 },
  { id: 'alalak',        n: 'Jembatan Sungai Alalak · Handil Bakti', lon: 114.58970, lat: -3.27720, r: 1700, pri: 5 },
  { id: 'muarakuin',     n: 'Pasar Terapung Muara Kuin',             lon: 114.56792, lat: -3.29167, r: 1400, pri: 5 },
  { id: 'trisakti',      n: 'Pelabuhan Trisakti · Sungai Barito',    lon: 114.55694, lat: -3.33417, r: 1800, pri: 5 },
  { id: 'pulaukembang',  n: 'Pulau Kembang · Muara Barito',          lon: 114.54420, lat: -3.30250, r: 1500, pri: 4 },
  { id: 'basirih',       n: 'Basirih · Banjarmasin Selatan',         lon: 114.57620, lat: -3.36120, r: 2200, pri: 4 },
  { id: 'banjartimur',   n: 'Banjarmasin Timur · Terminal Pal 6',    lon: 114.62950, lat: -3.35680, r: 2400, pri: 4 },
  { id: 'kertakhanyar',  n: 'Kertak Hanyar · Jl. A. Yani Km 7–10',   lon: 114.64800, lat: -3.38100, r: 2600, pri: 3 },
  { id: 'gambut',        n: 'Gambut · Koridor A. Yani Km 14',        lon: 114.67800, lat: -3.41200, r: 3000, pri: 4 },
  { id: 'lianganggang',  n: 'Bundaran Liang Anggang · Landasan Ulin',lon: 114.71640, lat: -3.44950, r: 2600, pri: 4 },
  { id: 'bdj',           n: 'Bandara Internasional Syamsudin Noor (BDJ)', lon: 114.76250, lat: -3.44220, r: 3200, pri: 5 },
]);

const _DIST_XZ = BANJSIM_DISTRICTS.map((d) => {
  const [x, z] = toXZ(d.lon, d.lat);
  return { ...d, x, z };
});

export function resolveAreaLabel(x, z) {
  let best = _DIST_XZ[0];
  let bestScore = Infinity;
  for (let i = 0; i < _DIST_XZ.length; i++) {
    const d = _DIST_XZ[i];
    const dist = Math.hypot(x - d.x, z - d.z);
    const norm = dist / Math.max(400, d.r);
    if (norm < bestScore) {
      bestScore = norm;
      best = d;
    }
  }
  return best.n;
}

/** Macro labels shown at wide diorama overview zooms */
export const BANJSIM_MACROS = [
  ['siring',       'Banjarmasin Tengah',  ...BANJSIM_ANCHORS.sabilalMuhtadin,      5],
  ['kayutangi',    'Banjarmasin Utara',   ...BANJSIM_ANCHORS.bundaranKayuTangi,    4],
  ['trisakti',     'Banjarmasin Barat',   ...BANJSIM_ANCHORS.pelabuhanTrisakti,    4],
  ['basirih',      'Banjarmasin Selatan', ...BANJSIM_ANCHORS.jembatanBasirih,      3],
  ['banjartimur',  'Banjarmasin Timur',   114.6295, -3.3568,                       3],
  ['gambut',       'Gambut',              114.6780, -3.4120,                       3],
  ['lianganggang', 'Landasan Ulin',       ...BANJSIM_ANCHORS.bundaranLiangAnggang, 4],
  ['bdj',          'Bandara Syamsudin Noor (BDJ)', ...BANJSIM_ANCHORS.bandaraSyamsudinNoor, 5],
];

/** Micro landmark labels revealed as camera zooms in */
export const BANJSIM_MICROS = [
  ['Menara Pandang',           'Siring Pierre Tendean',   ...BANJSIM_ANCHORS.menaraPandang,        26, 'siring',       3],
  ['Patung Bekantan',          'Maskot Banjarmasin',      ...BANJSIM_ANCHORS.patungBekantan,       12, 'siring',       3],
  ['Masjid Sabilal Muhtadin',  'Jl. Jenderal Sudirman',   ...BANJSIM_ANCHORS.sabilalMuhtadin,      48, 'siring',       3],
  ['Balai Kota Banjarmasin',   'Jl. R.E. Martadinata',    ...BANJSIM_ANCHORS.balaiKota,            24, 'siring',       2],
  ['Duta Mall & Mercure',      'Jl. Achmad Yani Km 2',    ...BANJSIM_ANCHORS.dutaMall,             46, 'siring',       3],
  ['RSUD Ulin',                'Jl. Achmad Yani Km 2',    ...BANJSIM_ANCHORS.rsudUlin,             36, 'siring',       2],
  ['Jembatan Sungai Alalak',   'Cable-Stayed Lengkung S', ...BANJSIM_ANCHORS.jembatanAlalak,       42, 'kayutangi',    3],
  ['Jembatan Merdeka',         'Sungai Martapura',        ...BANJSIM_ANCHORS.jembatanMerdeka,      18, 'siring',       2],
  ['Jembatan Pasar Lama',      'Pasar Lama',              ...BANJSIM_ANCHORS.jembatanPasarLama,    16, 'siring',       2],
  ['Pasar Terapung Muara Kuin','Muara Sungai Kuin',       ...BANJSIM_ANCHORS.pasarTerapungKuin,    12, 'trisakti',     3],
  ['Pelabuhan Trisakti',       'Tepian Sungai Barito',    ...BANJSIM_ANCHORS.pelabuhanTrisakti,    42, 'trisakti',     3],
  ['Pulau Kembang',            'Cagar Alam Barito',       ...BANJSIM_ANCHORS.pulauKembang,         16, 'trisakti',     2],
  ['Flyover A. Yani Km 4,5',   'Simpang Gatot Subroto',   ...BANJSIM_ANCHORS.flyoverAYaniKm45,     14, 'banjartimur',  2],
  ['Bundaran Liang Anggang',   'Gerbang Bandara BDJ',     ...BANJSIM_ANCHORS.bundaranLiangAnggang, 22, 'lianganggang', 2],
  ['Terminal Bandara BDJ',     'Atap Intan & Jukung',     ...BANJSIM_ANCHORS.bdjTerminal,          24, 'bdj',          3],
  ['Runway 10/28 (WAOO)',      '2.500 m × 45 m',          ...BANJSIM_ANCHORS.bandaraSyamsudinNoor, 14, 'bdj',          3],
];
