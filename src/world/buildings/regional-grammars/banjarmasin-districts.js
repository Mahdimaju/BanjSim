/**
 * City-Wide Banjarmasin -> Bandara Syamsudin Noor Socio-Spatial District Intelligence
 * & Regional Architectural Grammar Resolver.
 *
 * Maps any OSM building centroid `(cx, cz)` inside BanjSim's 29.0 km x 21.7 km world
 * (`x: [-7400..21600], z: [-6000..15700]`) to its real-world Banjarmasin / Banjarbaru
 * district character, 3-tier residential class (`kampung_gang` | `middle_class` | `elite_villa`),
 * and district-appropriate Indonesian/Kalimantan retail brand pools.
 */

export function resolveBanjarmasinDistrict(cx, cz, zone = 'mixed') {
  // 1) Bandara Internasional Syamsudin Noor & Landasan Ulin Timur
  if (cx >= 16500 && cx <= 21600 && cz >= 11200 && cz <= 15700) {
    return 'syamsudin_noor_airport';
  }
  // 2) Pelabuhan Trisakti / Basirih Barat / Barito Industrial Port
  if (cx >= -6200 && cx <= -2400 && cz >= 500 && cz <= 5800) {
    return 'trisakti_port';
  }
  // 3) Siring Sungai Martapura / Menara Pandang / Masjid Raya Sabilal Muhtadin / Lambung Mangkurat Civic Core
  if (cx >= -1200 && cx <= 750 && cz >= -1000 && cz <= 900) {
    return 'siring_civic';
  }
  // 4) Pasar Lama / Antasari / Kertak Baru Heritage Commercial
  if (cx >= -900 && cx <= 1100 && cz >= -1700 && cz <= 1400) {
    return 'pasar_lama_heritage';
  }
  // 5) Koridor Jl. A. Yani Km 1 - Km 6 (Duta Mall, RSUD Ulin, Kuripan, Pemurus)
  if (cx >= 700 && cx <= 6800 && cz >= -200 && cz <= 5600) {
    return 'ayani_commercial';
  }
  // 6) Kayu Tangi / Banjarmasin Utara / ULM Campus Belt
  if (cx >= -2400 && cx <= 2200 && cz >= -5200 && cz < -1200) {
    return 'kayu_tangi_campus';
  }
  // 7) Kampung Sungai (Muara Kuin, Alalak, Kelayan, Banua Anyar, Sungai Jingah, Basirih)
  if (cx >= -5200 && cx <= 4200 && cz >= -5600 && cz <= 6200) {
    return 'kampung_sungai';
  }
  // 8) Koridor Kertak Hanyar -> Gambut -> Liang Anggang (Jl. A. Yani Km 7 - Km 22)
  if (cx >= 5200 && cx <= 16800 && cz >= 4200 && cz <= 15500) {
    return 'kertak_hanyar_gambut';
  }
  if (zone === 'cbd') return 'siring_civic';
  return 'general_urban';
}

export function resolveResidentialTier(district, zone, typ, A, h) {
  if (typ === 'kampung') {
    if (district === 'siring_civic' && A >= 95) return 'middle_class';
    return 'kampung_gang';
  }
  if (district === 'siring_civic' || district === 'ayani_commercial') {
    if (A >= 165 || zone === 'villa') return 'elite_villa';
    if (A >= 72) return 'middle_class';
    return 'kampung_gang';
  }
  if (A >= 220 || (zone === 'villa' && A >= 155)) return 'elite_villa';
  if (district === 'kampung_sungai' || district === 'trisakti_port') {
    return A >= 95 ? 'middle_class' : 'kampung_gang';
  }
  if (A >= 65 || h >= 5.2) return 'middle_class';
  return 'kampung_gang';
}

const DISTRICT_RUKO_POOLS = {
  siring_civic: [
    [20, 0.12], // Bank BCA
    [21, 0.11], // Bank Mandiri
    [22, 0.10], // Bank BRI
    [40, 0.09], // Coffee flagship
    [45, 0.09], // Specialty coffee
    [16, 0.09], // Bakery
    [6,  0.08], // Fore Coffee
    [15, 0.08], // Apotek K-24
    [1,  0.08], // Indomaret Point
    [2,  0.08], // Alfamart
    [53, 0.08], // RM Nusantara / Soto Banjar style facade
  ],
  ayani_commercial: [
    [0,  0.11], // Indomaret
    [2,  0.11], // Alfamart
    [20, 0.09], // Bank BCA
    [21, 0.08], // Bank Mandiri
    [22, 0.08], // Bank BRI
    [26, 0.08], // AHASS Honda
    [15, 0.08], // Apotek K-24
    [24, 0.07], // Kimia Farma
    [10, 0.08], // Mixue
    [4,  0.07], // Kopi Kenangan
    [17, 0.08], // JNE Express
    [35, 0.07], // Pegadaian
  ],
  pasar_lama_heritage: [
    [53, 0.13],
    [16, 0.11],
    [14, 0.10],
    [0,  0.11],
    [2,  0.10],
    [24, 0.09],
    [22, 0.09],
    [10, 0.09],
    [17, 0.09],
    [35, 0.09],
  ],
  kayu_tangi_campus: [
    [0,  0.12],
    [2,  0.11],
    [10, 0.11],
    [4,  0.10],
    [5,  0.09],
    [36, 0.09],
    [13, 0.10],
    [25, 0.09],
    [15, 0.09],
    [26, 0.10],
  ],
  kertak_hanyar_gambut: [
    [0,  0.16],
    [2,  0.15],
    [26, 0.12],
    [15, 0.11],
    [22, 0.11],
    [17, 0.10],
    [13, 0.10],
    [35, 0.08],
    [10, 0.07],
  ],
  syamsudin_noor_airport: [
    [40, 0.14],
    [1,  0.14],
    [2,  0.12],
    [20, 0.12],
    [21, 0.12],
    [17, 0.12],
    [15, 0.12],
    [4,  0.12],
  ],
};

export function pickDistrictRukoBrandId(district, p) {
  const pool = DISTRICT_RUKO_POOLS[district] || DISTRICT_RUKO_POOLS.ayani_commercial;
  let acc = 0;
  for (let i = 0; i < pool.length; i++) {
    acc += pool[i][1];
    if (p <= acc) return pool[i][0];
  }
  return pool[pool.length - 1][0];
}

export function pickDistrictStandaloneBrandId(district, hVal) {
  if (district === 'siring_civic' || district === 'syamsudin_noor_airport') {
    if (hVal < 0.18) return 40;
    if (hVal < 0.34) return 45;
    if (hVal < 0.50) return 6;
    if (hVal < 0.66) return 20 + (Math.floor(hVal * 40) % 4);
    if (hVal < 0.82) return 15;
    return 1;
  }
  if (hVal < 0.12) return 8;
  if (hVal < 0.24) return 9;
  if (hVal < 0.36) return 51;
  if (hVal < 0.48) return 53;
  if (hVal < 0.64) return 0;
  if (hVal < 0.80) return 2;
  if (hVal < 0.90) return 15;
  return 20 + (Math.floor(hVal * 100) % 4);
}
