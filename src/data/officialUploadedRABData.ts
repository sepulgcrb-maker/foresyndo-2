import { RABDetailItem, RABSector } from './initialData';

// Sumber Resmi: RAB__WISMA_FORESYNDO___rev_koreksi___BKS_181226_ee7c0bcf.pdf
// PT. FORESYNDO GLOBAL INDONESIA — Pembangunan Gedung 7 Lantai / Kosdotel Jatitujuh
// Majalengka, 18 Desember 2026 | Versi Value Engineering | Kontraktor: PT. BUMI KARYA SARANAMAS

export const OFFICIAL_UPLOADED_PDF_PATH =
  '/assets/aistudio/RAB__WISMA_FORESYNDO___rev_koreksi___BKS_181226_ee7c0bcf.pdf';

export const SUBTOTAL_FISIK = 19461314234;
export const PPN_11_PERCENT = 2140744566;
export const MANAJEMEN_KONSULTAN_4_PERCENT = 778452569;
export const TOTAL_KONTRAK = 22380511369;

const pct = (amount: number): number => Number(((amount / TOTAL_KONTRAK) * 100).toFixed(2));
const bobot = (amount: number): number => (amount / TOTAL_KONTRAK) * 100;

export const OFFICIAL_UPLOADED_SECTORS: RABSector[] = [
  { sectorNumber: 1, codePrefix: 'A', name: 'Pekerjaan Persiapan', budget: 504574515, percentage: pct(504574515) },
  { sectorNumber: 2, codePrefix: 'B', name: 'Pondasi / Substruktur', budget: 1786562549, percentage: pct(1786562549) },
  { sectorNumber: 3, codePrefix: 'C', name: 'Superstruktur', budget: 4493241121, percentage: pct(4493241121) },
  { sectorNumber: 4, codePrefix: 'D', name: 'Arsitektur', budget: 3989070982, percentage: pct(3989070982) },
  { sectorNumber: 5, codePrefix: 'E', name: 'Finishing Kamar Mandi', budget: 1221800000, percentage: pct(1221800000) },
  { sectorNumber: 6, codePrefix: 'F', name: 'MEP - Listrik', budget: 2176837269, percentage: pct(2176837269) },
  { sectorNumber: 7, codePrefix: 'G', name: 'MEP - Plumbing', budget: 1114996198, percentage: pct(1114996198) },
  { sectorNumber: 8, codePrefix: 'H', name: 'MEP - Fire Fighting + Lift', budget: 3526190000, percentage: pct(3526190000) },
  { sectorNumber: 9, codePrefix: 'I', name: 'MEP - HVAC', budget: 500480000, percentage: pct(500480000) },
  { sectorNumber: 12, codePrefix: 'L', name: 'Pekerjaan Luar', budget: 137561600, percentage: pct(137561600) },
  { sectorNumber: 13, codePrefix: 'M', name: 'Testing & Commissioning', budget: 10000000, percentage: pct(10000000) },
];

export const OFFICIAL_UPLOADED_DETAIL_ITEMS: RABDetailItem[] = [
  // --- HALAMAN 1: SEKTOR A — 1. Pekerjaan Persiapan (Jumlah: Rp 504.574.515) ---
  { code: 'A.1', sectorNumber: 1, description: 'Pembersihan lahan (land clearing)', volume: 240, unit: 'm2', unitPrice: 8838, totalPrice: 2121120, bobotPercent: bobot(2121120), targetProgress25Percent: 100 },
  { code: 'A.2', sectorNumber: 1, description: 'Pemagaran sementara proyek (Seng 2m Tinggi)', volume: 84, unit: 'm1', unitPrice: 266136, totalPrice: 22355424, bobotPercent: bobot(22355424), targetProgress25Percent: 100 },
  { code: 'A.3', sectorNumber: 1, description: 'Direksi keet & Kantor Lapangan (4x6 m, semi permanen)', volume: 1, unit: 'unit', unitPrice: 32407680, totalPrice: 32407680, bobotPercent: bobot(32407680), targetProgress25Percent: 100 },
  { code: 'A.4', sectorNumber: 1, description: 'Gudang material sementara (3x4 m, semi permanen)', volume: 1, unit: 'unit', unitPrice: 10200000, totalPrice: 10200000, bobotPercent: bobot(10200000), targetProgress25Percent: 100 },
  { code: 'A.5', sectorNumber: 1, description: 'Mobilisasi alat berat (excavator, dump truck)', volume: 1, unit: 'ls', unitPrice: 15467301, totalPrice: 15467301, bobotPercent: bobot(15467301), targetProgress25Percent: 100 },
  { code: 'A.6', sectorNumber: 1, description: 'Pembuatan Jembatan Uk. 4 x 6 m', volume: 16, unit: 'm2', unitPrice: 1850000, totalPrice: 29600000, bobotPercent: bobot(29600000), targetProgress25Percent: 100 },
  { code: 'A.7', sectorNumber: 1, description: 'Pembuangan sampah/limbah lahan ke TPA', volume: 30, unit: 'm3', unitPrice: 171859, totalPrice: 5155770, bobotPercent: bobot(5155770), targetProgress25Percent: 100 },
  { code: 'A.08', sectorNumber: 1, description: 'Papan nama proyek (1,5x2 m, besi hollow + ACP)', volume: 1, unit: 'unit', unitPrice: 7365582, totalPrice: 7365582, bobotPercent: bobot(7365582), targetProgress25Percent: 100 },
  { code: 'A.9', sectorNumber: 1, description: 'Alat pengaman & APD awal (helm, rompi, sepatu, rambu)', volume: 1, unit: 'ls', unitPrice: 9820509, totalPrice: 9820509, bobotPercent: bobot(9820509), targetProgress25Percent: 100 },
  { code: 'A.10', sectorNumber: 1, description: 'Instalasi listrik sementara (kWh proyek + Panel + Kabel), asumsi 160 kVA', volume: 1, unit: 'ls', unitPrice: 64697513, totalPrice: 64697513, bobotPercent: bobot(64697513), targetProgress25Percent: 100 },
  { code: 'A.11', sectorNumber: 1, description: 'Alat bantu Kerja ( Sewa crane oveble + excavator , WR hoist dll', volume: 1, unit: 'ls', unitPrice: 180125000, totalPrice: 180125000, bobotPercent: bobot(180125000), targetProgress25Percent: 100 },
  { code: 'A.11', sectorNumber: 1, description: 'Instalasi air bersih sementara (toren 1000 L + pipa)', volume: 1, unit: 'ls', unitPrice: 15258616, totalPrice: 15258616, bobotPercent: bobot(15258616), targetProgress25Percent: 100 },
  { code: 'A.12', sectorNumber: 1, description: 'Mobilisasi pekerja', volume: 1, unit: 'ls', unitPrice: 15000000, totalPrice: 15000000, bobotPercent: bobot(15000000), targetProgress25Percent: 100 },
  { code: 'A.13', sectorNumber: 1, description: 'Keamanan proyek selama pekerjaan', volume: 1, unit: 'ls', unitPrice: 30000000, totalPrice: 30000000, bobotPercent: bobot(30000000), targetProgress25Percent: 100 },
  { code: 'A.14', sectorNumber: 1, description: 'Alat bantu kerja :scalfoding,bambu,jaring, terpal', volume: 1, unit: 'ls', unitPrice: 55000000, totalPrice: 55000000, bobotPercent: bobot(55000000), targetProgress25Percent: 100 },
  { code: 'A.15', sectorNumber: 1, description: 'Tranportasi & akomodasi & pungli', volume: 1, unit: 'ls', unitPrice: 10000000, totalPrice: 10000000, bobotPercent: bobot(10000000), targetProgress25Percent: 100 },

  // --- HALAMAN 1 & 2: SEKTOR B — 2. Pondasi / Substruktur (Jumlah: Rp 1.786.562.549) ---
  { code: 'B.1', sectorNumber: 2, description: 'Galian tanah basement & pondasi asumsi Excavator', volume: 600, unit: 'm3', unitPrice: 150000, totalPrice: 90000000, bobotPercent: bobot(90000000), targetProgress25Percent: 100 },
  { code: 'B.2', sectorNumber: 2, description: 'Transport & pembuangan tanah ke TPA', volume: 72, unit: 'm3', unitPrice: 125000, totalPrice: 9000000, bobotPercent: bobot(9000000), targetProgress25Percent: 100 },
  { code: 'B.3', sectorNumber: 2, description: 'Dewatering & sump temporary (Instalasion)', volume: 1, unit: 'ls', unitPrice: 57926355, totalPrice: 57926355, bobotPercent: bobot(57926355), targetProgress25Percent: 100 },
  { code: 'B.4', sectorNumber: 2, description: 'Lapisan cor LCB (lean concrete) 0,10 m / Rabat beton K-125', volume: 24, unit: 'm3', unitPrice: 1650000, totalPrice: 39600000, bobotPercent: bobot(39600000), targetProgress25Percent: 100 },
  { code: 'B.5', sectorNumber: 2, description: 'Bored Pile Kombinasi ø600 mm x 12 m, include alat berat', volume: 81.39, unit: 'lm', unitPrice: 1850000, totalPrice: 150571500, bobotPercent: bobot(150571500), targetProgress25Percent: 100 },
  { code: 'B.6.a', sectorNumber: 2, description: 'Pile cap beton (per unit m3 total) ( 2x2x0.60 m 24 Buah )', volume: 57.6, unit: 'm3', unitPrice: 1850000, totalPrice: 106560000, bobotPercent: bobot(106560000), targetProgress25Percent: 100 },
  { code: 'B.6.b', sectorNumber: 2, description: 'Tulangan Baja ( Rebar ) Untuk File cap D 22, D12-100', volume: 12172, unit: 'kg', unitPrice: 22000, totalPrice: 267784000, bobotPercent: bobot(267784000), targetProgress25Percent: 100 },
  { code: 'B.6.c', sectorNumber: 2, description: 'Pile ap Beton begisting Pas Bata', volume: 211.2, unit: 'm2', unitPrice: 195862, totalPrice: 41366054, bobotPercent: bobot(41366054), targetProgress25Percent: 100 },
  { code: 'B.7', sectorNumber: 2, description: 'Basement slab waterproofed (Integral), including concrete & finishing', volume: 240, unit: 'm2', unitPrice: 1025000, totalPrice: 246000000, bobotPercent: bobot(246000000), targetProgress25Percent: 100 },
  { code: 'B.8.a', sectorNumber: 2, description: 'Beton struktur untuk slab basement 0,25m/K350', volume: 60, unit: 'm3', unitPrice: 1850000, totalPrice: 111000000, bobotPercent: bobot(111000000), targetProgress25Percent: 100 },
  { code: 'B.8.b', sectorNumber: 2, description: 'Waterprofed ( integral ) osroc conplast WP 421', volume: 60, unit: 'm3', unitPrice: 315700, totalPrice: 18942000, bobotPercent: bobot(18942000), targetProgress25Percent: 100 },
  { code: 'B.8.c', sectorNumber: 2, description: 'Tulangan Baja ( Rebar ) slab. Besi D 16', volume: 7803, unit: 'kg', unitPrice: 22000, totalPrice: 171666000, bobotPercent: bobot(171666000), targetProgress25Percent: 100 },
  { code: 'B.8.d', sectorNumber: 2, description: 'Pasang lantai epoxy dan herdener basement', volume: 240, unit: 'm2', unitPrice: 211452, totalPrice: 50748480, bobotPercent: bobot(50748480), targetProgress25Percent: 100 },
  { code: 'B.9.a', sectorNumber: 2, description: 'Dinding retaining wall basement beton K- 350', volume: 20, unit: 'm3', unitPrice: 1850000, totalPrice: 37000000, bobotPercent: bobot(37000000), targetProgress25Percent: 100 },
  { code: 'B.9.b', sectorNumber: 2, description: 'Pekerjaan Dinding Inti - Besi TUV Ø16 @150-200; TH Ø12 @200', volume: 4687, unit: 'kg', unitPrice: 22000, totalPrice: 103114000, bobotPercent: bobot(103114000), targetProgress25Percent: 100 },
  { code: 'B.9.c', sectorNumber: 2, description: 'Pekerjaan dinding inti - bekisting', volume: 864, unit: 'm2', unitPrice: 151819, totalPrice: 131171616, bobotPercent: bobot(131171616), targetProgress25Percent: 100 },
  { code: 'B.12', sectorNumber: 2, description: 'Sump pump & drainage system', volume: 1, unit: 'ls', unitPrice: 50400000, totalPrice: 50400000, bobotPercent: bobot(50400000), targetProgress25Percent: 100 },
  { code: 'B.13', sectorNumber: 2, description: 'Backfill & compaction (select fill)', volume: 606, unit: 'm3', unitPrice: 56000, totalPrice: 33936000, bobotPercent: bobot(33936000), targetProgress25Percent: 100 },
  { code: 'B.14', sectorNumber: 2, description: 'Formwork & perancah (area estimated)', volume: 216, unit: 'm2', unitPrice: 117000, totalPrice: 25272000, bobotPercent: bobot(25272000), targetProgress25Percent: 100 },
  { code: 'B.15', sectorNumber: 2, description: 'Waterprofing membrane + protection ( basement wall )', volume: 38.4, unit: 'm2', unitPrice: 206785, totalPrice: 7940544, bobotPercent: bobot(7940544), targetProgress25Percent: 100 },
  { code: 'B.16', sectorNumber: 2, description: 'Beton tambahan untuk pile cap, beam & blinding', volume: 14, unit: 'm3', unitPrice: 1326000, totalPrice: 18564000, bobotPercent: bobot(18564000), targetProgress25Percent: 100 },
  { code: 'B.17', sectorNumber: 2, description: 'Uji lab tanah & pengawasan geoteknik (sondir & PDA Test)', volume: 1, unit: 'ls', unitPrice: 18000000, totalPrice: 18000000, bobotPercent: bobot(18000000), targetProgress25Percent: 100 },

  // --- HALAMAN 2 & 3: SEKTOR C — 3. Superstruktur (Jumlah: Rp 4.493.241.121) ---
  { code: 'C.1.a', sectorNumber: 3, description: 'Pekerjaan Pelat slab tebal 150 mm - beton mutu K-350', volume: 201.6, unit: 'm3', unitPrice: 1850000, totalPrice: 372960000, bobotPercent: bobot(372960000), targetProgress25Percent: 100 },
  { code: 'C.1.b', sectorNumber: 3, description: 'Pekerjaan Pelat slab - Mesh ø10 @200 both ways + tulangan utama ø12 @200', volume: 35745, unit: 'kg', unitPrice: 22000, totalPrice: 786390000, bobotPercent: bobot(786390000), targetProgress25Percent: 100 },
  { code: 'C.1.c', sectorNumber: 3, description: 'Pekerjaan Pelat slab - Bekisting', volume: 1808, unit: 'm2', unitPrice: 151819, totalPrice: 274488752, bobotPercent: bobot(274488752), targetProgress25Percent: 100 },
  { code: 'C.2.a', sectorNumber: 3, description: 'Pekerjaan Balok BP 400x600 mm & BS 300x500 mm - Beton K-350', volume: 305.4, unit: 'm3', unitPrice: 1850000, totalPrice: 564990000, bobotPercent: bobot(564990000), targetProgress25Percent: 100 },
  { code: 'C.2.b', sectorNumber: 3, description: 'Pekerjaan Balok - Besi BP 6ø20 + 48ø16; BS 4ø16 + sengkang', volume: 20736, unit: 'kg', unitPrice: 22000, totalPrice: 456192000, bobotPercent: bobot(456192000), targetProgress25Percent: 100 },
  { code: 'C.2.c', sectorNumber: 3, description: 'Pekerjaan Balok - Bekisting', volume: 1634.4, unit: 'm2', unitPrice: 151819, totalPrice: 248132974, bobotPercent: bobot(248132974), targetProgress25Percent: 100 },
  { code: 'C.3.a', sectorNumber: 3, description: 'Pekerjaan Kolom 500x500 mm & 400x400 mm - Beton K-350', volume: 274.56, unit: 'm3', unitPrice: 1850000, totalPrice: 507936000, bobotPercent: bobot(507936000), targetProgress25Percent: 100 },
  { code: 'C.3.b', sectorNumber: 3, description: 'Pekerjaan Kolom - Besi K1 500x500 & K2 400x400', volume: 11664, unit: 'kg', unitPrice: 22000, totalPrice: 256608000, bobotPercent: bobot(256608000), targetProgress25Percent: 100 },
  { code: 'C.3.c', sectorNumber: 3, description: 'Pekerjaan Kolom - Bekisting', volume: 1459.2, unit: 'm2', unitPrice: 151819, totalPrice: 221534285, bobotPercent: bobot(221534285), targetProgress25Percent: 0 },
  { code: 'C.4.a', sectorNumber: 3, description: 'Pekerjaan Dinding Inti - Beton K-350', volume: 58.31, unit: 'm3', unitPrice: 1850000, totalPrice: 107873500, bobotPercent: bobot(107873500), targetProgress25Percent: 0 },
  { code: 'C.4.b', sectorNumber: 3, description: 'Pekerjaan Dinding Inti - Besi TUV Ø16 @150-200; TH Ø12 @200', volume: 12960, unit: 'kg', unitPrice: 22000, totalPrice: 285120000, bobotPercent: bobot(285120000), targetProgress25Percent: 0 },
  { code: 'C.4.c', sectorNumber: 3, description: 'Pekerjaan Dinding Inti - Bekisting', volume: 233.24, unit: 'm2', unitPrice: 151819, totalPrice: 35410264, bobotPercent: bobot(35410264), targetProgress25Percent: 0 },
  { code: 'C.5.a', sectorNumber: 3, description: 'Pekerjaan Tangga - Beton K-300', volume: 30, unit: 'm3', unitPrice: 1850000, totalPrice: 55500000, bobotPercent: bobot(55500000), targetProgress25Percent: 0 },
  { code: 'C.5.b', sectorNumber: 3, description: 'Pekerjaan Tangga - Besi TU Ø16; D8 Ø10 @200', volume: 3600, unit: 'kg', unitPrice: 22000, totalPrice: 79200000, bobotPercent: bobot(79200000), targetProgress25Percent: 0 },
  { code: 'C.5.c', sectorNumber: 3, description: 'Pekerjaan Tangga - Bekisting', volume: 240, unit: 'm2', unitPrice: 151819, totalPrice: 36436560, bobotPercent: bobot(36436560), targetProgress25Percent: 0 },
  { code: 'C.6.a', sectorNumber: 3, description: 'Pekerjaan parapet tebal 120 mm tinggi 1 m - Beton K-350', volume: 7.68, unit: 'm3', unitPrice: 1850000, totalPrice: 14208000, bobotPercent: bobot(14208000), targetProgress25Percent: 0 },
  { code: 'C.6.b', sectorNumber: 3, description: 'Pekerjaan parapet - Besi TU Ø10 @200; TH Ø8 @200', volume: 706, unit: 'kg', unitPrice: 22000, totalPrice: 15532000, bobotPercent: bobot(15532000), targetProgress25Percent: 0 },
  { code: 'C.6.c', sectorNumber: 3, description: 'Pekerjaan parapet - Bekisting', volume: 128, unit: 'm2', unitPrice: 151819, totalPrice: 19432832, bobotPercent: bobot(19432832), targetProgress25Percent: 0 },
  { code: 'C.7.a', sectorNumber: 3, description: 'Pekerjaan Kolom praktis 15 x 15 cm K-125', volume: 14, unit: 'm3', unitPrice: 1500000, totalPrice: 21000000, bobotPercent: bobot(21000000), targetProgress25Percent: 0 },
  { code: 'C.7.b', sectorNumber: 3, description: 'Pekerjaan Kolom praktis Besi TU Ø8 , Ø16 @100', volume: 2672.61, unit: 'kg', unitPrice: 22000, totalPrice: 58797420, bobotPercent: bobot(58797420), targetProgress25Percent: 0 },
  { code: 'C.7.c', sectorNumber: 3, description: 'Pekerjaan kolom praktis bekisting', volume: 186.66, unit: 'm2', unitPrice: 151819, totalPrice: 28338535, bobotPercent: bobot(28338535), targetProgress25Percent: 0 },
  { code: 'C.7', sectorNumber: 3, description: 'Waterproofing atap', volume: 240, unit: 'm2', unitPrice: 196500, totalPrice: 47160000, bobotPercent: bobot(47160000), targetProgress25Percent: 0 },

  // --- HALAMAN 3 & 4: SEKTOR D — 4. Arsitektur (Jumlah: Rp 3.989.070.982) ---
  { code: 'D.1', sectorNumber: 4, description: 'Dinding Hebel tebal 100 mm Plester (tb. 3 cm ) + Aci ( tb. 2 cm ) (eksterior)', volume: 2514.72, unit: 'm2', unitPrice: 290000, totalPrice: 729268800, bobotPercent: bobot(729268800), targetProgress25Percent: 0 },
  { code: 'D.2', sectorNumber: 4, description: 'Cat dinding interior (2 coats) Ex Jotun', volume: 4069.46, unit: 'm2', unitPrice: 60000, totalPrice: 244167600, bobotPercent: bobot(244167600), targetProgress25Percent: 0 },
  { code: 'D.3', sectorNumber: 4, description: 'Cat dinding eksterior (2 coats) Ex Jotun', volume: 959.81, unit: 'm2', unitPrice: 70000, totalPrice: 67186700, bobotPercent: bobot(67186700), targetProgress25Percent: 0 },
  { code: 'D.4', sectorNumber: 4, description: 'Lantai Granit (Lobby 800x800 hitam marmer, lantai 2-6 putih marmer 600x600) Ex Sandimas/setara', volume: 1845.21, unit: 'm2', unitPrice: 325000, totalPrice: 599693250, bobotPercent: bobot(599693250), targetProgress25Percent: 0 },
  { code: 'D.5', sectorNumber: 4, description: 'Plafon Gypsum + rangka hollow tebal 0,35 mm & gypsum 9 mm', volume: 1715, unit: 'm2', unitPrice: 230000, totalPrice: 394450000, bobotPercent: bobot(394450000), targetProgress25Percent: 0 },
  { code: 'D.6.a', sectorNumber: 4, description: 'Pintu kamar + kusen (solid core)', volume: 54, unit: 'unit', unitPrice: 5280000, totalPrice: 285120000, bobotPercent: bobot(285120000), targetProgress25Percent: 0 },
  { code: 'D.6.b', sectorNumber: 4, description: 'Pintu Loby Double Frame Less Kaca Temprared 12 mm', volume: 2, unit: 'unit', unitPrice: 12350000, totalPrice: 24700000, bobotPercent: bobot(24700000), targetProgress25Percent: 0 },
  { code: 'D.6.c', sectorNumber: 4, description: 'Pintu Balkon Alumunim warna Dark Bronze dan kaca hitam 5 mm', volume: 12, unit: 'unit', unitPrice: 5544000, totalPrice: 66528000, bobotPercent: bobot(66528000), targetProgress25Percent: 0 },
  { code: 'D.7.a', sectorNumber: 4, description: 'Jendela Mati besar Alumunium Warna Dark Bronze + kaca bening 5 mm', volume: 7, unit: 'unit', unitPrice: 5544000, totalPrice: 38808000, bobotPercent: bobot(38808000), targetProgress25Percent: 0 },
  { code: 'D.7.b', sectorNumber: 4, description: 'Jendela Mati kecil Alumunium Warna Dark Bronze + Kaca bening 5mm', volume: 3, unit: 'unit', unitPrice: 4131600, totalPrice: 12394800, bobotPercent: bobot(12394800), targetProgress25Percent: 0 },
  { code: 'D.7.c', sectorNumber: 4, description: 'Jendela Alumunium Warna Dark Bronze Single + kaca Hitam 5mm', volume: 72, unit: 'unit', unitPrice: 1980000, totalPrice: 142560000, bobotPercent: bobot(142560000), targetProgress25Percent: 0 },
  { code: 'D.7.d', sectorNumber: 4, description: 'Jendela Alumunium Warna Dark Bronze Doble + kaca Hitam 5mm', volume: 48, unit: 'unit', unitPrice: 4000000, totalPrice: 192000000, bobotPercent: bobot(192000000), targetProgress25Percent: 0 },
  { code: 'D.8.a', sectorNumber: 4, description: 'Ornamen Profile Jendela Luar', volume: 110, unit: 'unit', unitPrice: 1623160, totalPrice: 178547600, bobotPercent: bobot(178547600), targetProgress25Percent: 0 },
  { code: 'D.8.b', sectorNumber: 4, description: 'Ornamen Profile Pintu Balkon', volume: 14, unit: 'unit', unitPrice: 1898270, totalPrice: 26575780, bobotPercent: bobot(26575780), targetProgress25Percent: 0 },
  { code: 'D.8.c', sectorNumber: 4, description: 'Ornamen Kolom Palsu Di Pasad Bangunan', volume: 168, unit: 'unit', unitPrice: 2360149, totalPrice: 396505032, bobotPercent: bobot(396505032), targetProgress25Percent: 0 },
  { code: 'D.9.a', sectorNumber: 4, description: 'Ornamen Profile Banbanan tiap lantai', volume: 448, unit: 'm', unitPrice: 565290, totalPrice: 253249920, bobotPercent: bobot(253249920), targetProgress25Percent: 0 },
  { code: 'D.9.a', sectorNumber: 4, description: 'Realing Tangga Belakang Besi Tempa', volume: 17, unit: 'm', unitPrice: 3025000, totalPrice: 51425000, bobotPercent: bobot(51425000), targetProgress25Percent: 0 },
  { code: 'D.9.b', sectorNumber: 4, description: 'Realing Balkon Lengkung Besi Tempa', volume: 38.5, unit: 'm', unitPrice: 3025000, totalPrice: 116462500, bobotPercent: bobot(116462500), targetProgress25Percent: 0 },
  { code: 'D.9.c', sectorNumber: 4, description: 'Realing tangga Besi Hollow', volume: 81.36, unit: 'm', unitPrice: 950000, totalPrice: 77292000, bobotPercent: bobot(77292000), targetProgress25Percent: 0 },
  { code: 'D.7', sectorNumber: 4, description: 'Kanopi Entrance + kolom + ornamen dan kaca patri', volume: 1, unit: 'ls', unitPrice: 92136000, totalPrice: 92136000, bobotPercent: bobot(92136000), targetProgress25Percent: 0 },

  // --- HALAMAN 4: SEKTOR E — 5. Finishing Kamar Mandi (Jumlah: Rp 1.221.800.000) ---
  { code: 'E.1', sectorNumber: 5, description: 'Keramik dinding kamar mandi 200x400 mm, full tinggi 2400 mm Ex Mulia Warna Hitam corak urat emas', volume: 837, unit: 'm2', unitPrice: 350000, totalPrice: 292950000, bobotPercent: bobot(292950000), targetProgress25Percent: 0 },
  { code: 'E.2', sectorNumber: 5, description: 'Keramik lantai kamar mandi Ex Mulia Signature grey', volume: 122, unit: 'm2', unitPrice: 325000, totalPrice: 39650000, bobotPercent: bobot(39650000), targetProgress25Percent: 0 },
  { code: 'E.3', sectorNumber: 5, description: 'Plafon kamar mandi (PVC/Gypsum tahan lembab)', volume: 360, unit: 'm2', unitPrice: 250000, totalPrice: 90000000, bobotPercent: bobot(90000000), targetProgress25Percent: 0 },
  { code: 'E.4', sectorNumber: 5, description: 'Sanitari per kamar (closet duduk, wastafel, shower, floor drain) Ex Toto', volume: 54, unit: 'set', unitPrice: 7500000, totalPrice: 405000000, bobotPercent: bobot(405000000), targetProgress25Percent: 0 },
  { code: 'E.5', sectorNumber: 5, description: 'Pintu kamar mandi (PVC/WPC tahan air) Ex Platinum', volume: 54, unit: 'unit', unitPrice: 2000000, totalPrice: 108000000, bobotPercent: bobot(108000000), targetProgress25Percent: 0 },
  { code: 'E.6', sectorNumber: 5, description: 'Aksesoris kamar mandi (shower set, cermin, rak, handuk bracket) Ex Toto', volume: 54, unit: 'set', unitPrice: 2800000, totalPrice: 151200000, bobotPercent: bobot(151200000), targetProgress25Percent: 0 },
  { code: 'E.7', sectorNumber: 5, description: 'Instalasi plumbing air bersih & kotor (pipa, fitting, floor trap)', volume: 54, unit: 'set', unitPrice: 2500000, totalPrice: 135000000, bobotPercent: bobot(135000000), targetProgress25Percent: 0 },

  // --- HALAMAN 4 & 5: SEKTOR F — 6. MEP - Listrik (Jumlah: Rp 2.176.837.269) ---
  { code: 'F.1', sectorNumber: 6, description: 'Panel Utama (MDP) 160 kVA (Incl MCCB, Push bar, Mounting)', volume: 1, unit: 'unit', unitPrice: 250000000, totalPrice: 250000000, bobotPercent: bobot(250000000), targetProgress25Percent: 0 },
  { code: 'F.2', sectorNumber: 6, description: 'Sub-panel tiap lantai (Incl MCB, enclosure)', volume: 7, unit: 'unit', unitPrice: 5440667, totalPrice: 38084669, bobotPercent: bobot(38084669), targetProgress25Percent: 0 },
  { code: 'F.3', sectorNumber: 6, description: 'Panel distribusi kamar (MCB + meter per room) Ex 1300 watt', volume: 54, unit: 'unit', unitPrice: 2722500, totalPrice: 147015000, bobotPercent: bobot(147015000), targetProgress25Percent: 0 },
  { code: 'F.4', sectorNumber: 6, description: 'Trafo / Connection to utility (provision)', volume: 1, unit: 'ls', unitPrice: 86400000, totalPrice: 86400000, bobotPercent: bobot(86400000), targetProgress25Percent: 0 },
  { code: 'F.5', sectorNumber: 6, description: 'Genset 200 kVA + ATS (supply & instal) Perkins 1106C-70TAG3', volume: 1, unit: 'unit', unitPrice: 575000000, totalPrice: 575000000, bobotPercent: bobot(575000000), targetProgress25Percent: 0 },
  { code: 'F.6', sectorNumber: 6, description: 'Kabel power utama (various sizes) - Total estimate', volume: 12000, unit: 'm', unitPrice: 26050, totalPrice: 312600000, bobotPercent: bobot(312600000), targetProgress25Percent: 0 },
  { code: 'F.7', sectorNumber: 6, description: 'Conduit & Trunking', volume: 8000, unit: 'm', unitPrice: 14038, totalPrice: 112304000, bobotPercent: bobot(112304000), targetProgress25Percent: 0 },
  { code: 'F.8', sectorNumber: 6, description: 'Instalasi stop kontak & saklar per titik (incl box & wiring)', volume: 288, unit: 'titik', unitPrice: 250000, totalPrice: 72000000, bobotPercent: bobot(72000000), targetProgress25Percent: 0 },
  { code: 'F.9', sectorNumber: 6, description: 'Instalasi pencahayaan (LED downlights, fixture) Philips/panel LED', volume: 720, unit: 'titik', unitPrice: 166320, totalPrice: 119750400, bobotPercent: bobot(119750400), targetProgress25Percent: 0 },
  { code: 'F.10', sectorNumber: 6, description: 'Lampu koridor & lobby (special fixture)', volume: 120, unit: 'titik', unitPrice: 129360, totalPrice: 15523200, bobotPercent: bobot(15523200), targetProgress25Percent: 0 },
  { code: 'F.11', sectorNumber: 6, description: 'Lampu eksterior & taman (incl wiring)', volume: 30, unit: 'titik', unitPrice: 672000, totalPrice: 20160000, bobotPercent: bobot(20160000), targetProgress25Percent: 0 },
  { code: 'F.12', sectorNumber: 6, description: 'UPS (for critical loads)', volume: 1, unit: 'ls', unitPrice: 60000000, totalPrice: 60000000, bobotPercent: bobot(60000000), targetProgress25Percent: 0 },
  { code: 'F.13', sectorNumber: 6, description: 'Grounding system & lighting protection', volume: 1, unit: 'ls', unitPrice: 25000000, totalPrice: 25000000, bobotPercent: bobot(25000000), targetProgress25Percent: 0 },
  { code: 'F.14', sectorNumber: 6, description: 'Penangkal petir (lighting arrestor) radius 50 meter', volume: 1, unit: 'unit', unitPrice: 22500000, totalPrice: 22500000, bobotPercent: bobot(22500000), targetProgress25Percent: 0 },
  { code: 'F.15', sectorNumber: 6, description: 'Installation testing & commissioning (electrical)', volume: 1, unit: 'ls', unitPrice: 30000000, totalPrice: 30000000, bobotPercent: bobot(30000000), targetProgress25Percent: 0 },
  { code: 'F.16', sectorNumber: 6, description: 'Cable tray & ladder', volume: 1500, unit: 'm', unitPrice: 120000, totalPrice: 180000000, bobotPercent: bobot(180000000), targetProgress25Percent: 0 },
  { code: 'F.17', sectorNumber: 6, description: 'Earthing pit & bonding', volume: 4, unit: 'unit', unitPrice: 2500000, totalPrice: 10000000, bobotPercent: bobot(10000000), targetProgress25Percent: 0 },
  { code: 'F.18', sectorNumber: 6, description: 'Metering & submeters per floor (incl CTs)', volume: 7, unit: 'unit', unitPrice: 3000000, totalPrice: 21000000, bobotPercent: bobot(21000000), targetProgress25Percent: 0 },
  { code: 'F.19', sectorNumber: 6, description: 'Distribution boards for services (lift, pumps)', volume: 5, unit: 'unit', unitPrice: 5000000, totalPrice: 25000000, bobotPercent: bobot(25000000), targetProgress25Percent: 0 },
  { code: 'F.20', sectorNumber: 6, description: 'Spare parts & consumables (allowance)', volume: 1, unit: 'ls', unitPrice: 12500000, totalPrice: 12500000, bobotPercent: bobot(12500000), targetProgress25Percent: 0 },
  { code: 'F.21', sectorNumber: 6, description: 'Lift power connection & interface (per lift)', volume: 2, unit: 'unit', unitPrice: 21000000, totalPrice: 42000000, bobotPercent: bobot(42000000), targetProgress25Percent: 0 },

  // --- HALAMAN 5: SEKTOR G — 7. MEP - Plumbing (Jumlah: Rp 1.114.996.198) ---
  { code: 'G.1', sectorNumber: 7, description: 'Floor trap (per kamar)', volume: 76, unit: 'unit', unitPrice: 125000, totalPrice: 9500000, bobotPercent: bobot(9500000), targetProgress25Percent: 0 },
  { code: 'G.2', sectorNumber: 7, description: 'Water Heater Heat Pump ( pompa panas ) kap. 250 L Ex Ariston include installation', volume: 12, unit: 'unit', unitPrice: 18500000, totalPrice: 222000000, bobotPercent: bobot(222000000), targetProgress25Percent: 0 },
  { code: 'G.3', sectorNumber: 7, description: 'Roof water tank system 17 m³/day (incl mounting & piping)', volume: 1, unit: 'unit', unitPrice: 79800000, totalPrice: 79800000, bobotPercent: bobot(79800000), targetProgress25Percent: 0 },
  { code: 'G.3.a', sectorNumber: 7, description: 'Tangki Panel PRF Premium Kapasitas 8000 L + dudukan', volume: 1, unit: 'unit', unitPrice: 35200000, totalPrice: 35200000, bobotPercent: bobot(35200000), targetProgress25Percent: 0 },
  { code: 'G.3.b', sectorNumber: 7, description: 'Ground water tank FPR 8000 L (Include Instalasi )', volume: 1, unit: 'unit', unitPrice: 57420000, totalPrice: 57420000, bobotPercent: bobot(57420000), targetProgress25Percent: 0 },
  { code: 'G.3.c', sectorNumber: 7, description: 'Booster pump set (supply + panel) main pump, panel kontrol, prasure tank', volume: 1, unit: 'ls', unitPrice: 120000000, totalPrice: 120000000, bobotPercent: bobot(120000000), targetProgress25Percent: 0 },
  { code: 'G.3.d', sectorNumber: 7, description: 'Valve & Stop Valves ( Allowance )', volume: 31, unit: 'Set', unitPrice: 346458, totalPrice: 10740198, bobotPercent: bobot(10740198), targetProgress25Percent: 0 },
  { code: 'G.3.e', sectorNumber: 7, description: 'Hot Water Piping ( distribution, per room conection )', volume: 456, unit: 'm', unitPrice: 66000, totalPrice: 30096000, bobotPercent: bobot(30096000), targetProgress25Percent: 0 },
  { code: 'G.3.f', sectorNumber: 7, description: 'Insulation for hot water piping', volume: 456, unit: 'm', unitPrice: 27500, totalPrice: 12540000, bobotPercent: bobot(12540000), targetProgress25Percent: 0 },
  { code: 'G.4', sectorNumber: 7, description: 'Sump pump system (basement)', volume: 1, unit: 'ls', unitPrice: 55000000, totalPrice: 55000000, bobotPercent: bobot(55000000), targetProgress25Percent: 0 },
  { code: 'G.5', sectorNumber: 7, description: 'Sewage treatment plant (Provision & instal)', volume: 1, unit: 'ls', unitPrice: 125000000, totalPrice: 125000000, bobotPercent: bobot(125000000), targetProgress25Percent: 0 },
  { code: 'G.6', sectorNumber: 7, description: 'Septic tank (alternatif / allowance)', volume: 1, unit: 'ls', unitPrice: 67200000, totalPrice: 67200000, bobotPercent: bobot(67200000), targetProgress25Percent: 0 },
  { code: 'G.7', sectorNumber: 7, description: 'Grease Trap (kitchen)', volume: 1, unit: 'unit', unitPrice: 20000000, totalPrice: 20000000, bobotPercent: bobot(20000000), targetProgress25Percent: 0 },
  { code: 'G.8', sectorNumber: 7, description: 'Cold water supply piping (various sizes, total estimate)', volume: 3360, unit: 'm', unitPrice: 40000, totalPrice: 134400000, bobotPercent: bobot(134400000), targetProgress25Percent: 0 },
  { code: 'G.9', sectorNumber: 7, description: 'Drainage & waste piping (roof & sanitari)', volume: 2520, unit: 'm', unitPrice: 22500, totalPrice: 56700000, bobotPercent: bobot(56700000), targetProgress25Percent: 0 },
  { code: 'G.10', sectorNumber: 7, description: 'Stormwater downpipes & roof drains', volume: 288, unit: 'm', unitPrice: 50000, totalPrice: 14400000, bobotPercent: bobot(14400000), targetProgress25Percent: 0 },
  { code: 'G.11', sectorNumber: 7, description: 'Manholes for drainage', volume: 5, unit: 'unit', unitPrice: 2500000, totalPrice: 12500000, bobotPercent: bobot(12500000), targetProgress25Percent: 0 },
  { code: 'G.12', sectorNumber: 7, description: 'Testing & commissioning (plumbing)', volume: 1, unit: 'ls', unitPrice: 12500000, totalPrice: 12500000, bobotPercent: bobot(12500000), targetProgress25Percent: 0 },
  { code: 'G.13', sectorNumber: 7, description: 'Installation labour & miscellaneous (allowance)', volume: 1, unit: 'ls', unitPrice: 40000000, totalPrice: 40000000, bobotPercent: bobot(40000000), targetProgress25Percent: 0 },

  // --- HALAMAN 6: SEKTOR H — 8. MEP - Fire Fighting + Lift (Jumlah: Rp 3.526.190.000) ---
  { code: 'H.1', sectorNumber: 8, description: 'Fire pump set (duty, jockey, diesel + control panel)', volume: 1, unit: 'set', unitPrice: 350000000, totalPrice: 350000000, bobotPercent: bobot(350000000), targetProgress25Percent: 0 },
  { code: 'H.2', sectorNumber: 8, description: 'Fire water tank (ground tank 100 m3 + structure)', volume: 1, unit: 'unit', unitPrice: 250000000, totalPrice: 250000000, bobotPercent: bobot(250000000), targetProgress25Percent: 0 },
  { code: 'H.3', sectorNumber: 8, description: 'Pipa distribusi hydrant (standpipe + riser, steel)', volume: 840, unit: 'm', unitPrice: 316500, totalPrice: 265860000, bobotPercent: bobot(265860000), targetProgress25Percent: 0 },
  { code: 'H.4', sectorNumber: 8, description: 'Pipa distribusi sprinkler (branch line)', volume: 1680, unit: 'm', unitPrice: 263750, totalPrice: 443100000, bobotPercent: bobot(443100000), targetProgress25Percent: 0 },
  { code: 'H.5', sectorNumber: 8, description: 'Hydrant pillar (outdoor, double outlet)', volume: 2, unit: 'unit', unitPrice: 91500000, totalPrice: 183000000, bobotPercent: bobot(183000000), targetProgress25Percent: 0 },
  { code: 'H.6', sectorNumber: 8, description: 'Hydrant box indoor (per lantai 2 boks x 7 lantai)', volume: 14, unit: 'unit', unitPrice: 7320000, totalPrice: 102480000, bobotPercent: bobot(102480000), targetProgress25Percent: 0 },
  { code: 'H.07', sectorNumber: 8, description: 'Hose reel (tiap lantai 1 reel x 6 lantai)', volume: 6, unit: 'unit', unitPrice: 5000000, totalPrice: 30000000, bobotPercent: bobot(30000000), targetProgress25Percent: 0 },
  { code: 'H.8', sectorNumber: 8, description: 'Sprinkler head (1 head / 12 m2)', volume: 140, unit: 'unit', unitPrice: 250000, totalPrice: 35000000, bobotPercent: bobot(35000000), targetProgress25Percent: 0 },
  { code: 'H.9', sectorNumber: 8, description: 'Valve, flow switch, pressure gauge (allowance)', volume: 12, unit: 'set', unitPrice: 2500000, totalPrice: 30000000, bobotPercent: bobot(30000000), targetProgress25Percent: 0 },
  { code: 'H.10', sectorNumber: 8, description: 'Fire alarm control panel (FACP)', volume: 1, unit: 'unit', unitPrice: 6000000, totalPrice: 6000000, bobotPercent: bobot(6000000), targetProgress25Percent: 0 },
  { code: 'H.11', sectorNumber: 8, description: 'Smoke & heat detector (1/25 m2)', volume: 67, unit: 'unit', unitPrice: 750000, totalPrice: 50250000, bobotPercent: bobot(50250000), targetProgress25Percent: 0 },
  { code: 'H.12', sectorNumber: 8, description: 'Manual call point + bell/strobe (2 titik/lantai x 7 lantai)', volume: 14, unit: 'unit', unitPrice: 1250000, totalPrice: 17500000, bobotPercent: bobot(17500000), targetProgress25Percent: 0 },
  { code: 'H.13', sectorNumber: 8, description: 'Kabel instalasi alarm & control', volume: 1200, unit: 'm', unitPrice: 65000, totalPrice: 78000000, bobotPercent: bobot(78000000), targetProgress25Percent: 0 },
  { code: 'H.14', sectorNumber: 8, description: 'Testing & commissioning system', volume: 1, unit: 'ls', unitPrice: 25000000, totalPrice: 25000000, bobotPercent: bobot(25000000), targetProgress25Percent: 0 },
  { code: 'H.15', sectorNumber: 8, description: 'Instalasi & pekerjaan mekanikal (allowance)', volume: 1, unit: 'ls', unitPrice: 60000000, totalPrice: 60000000, bobotPercent: bobot(60000000), targetProgress25Percent: 0 },
  { code: 'H.16', sectorNumber: 8, description: 'Instalasi & pemasangan lift 7 lantai, Fuji HD MRL, 630 kg/8 orang, 1.0 m/s', volume: 2, unit: 'unit', unitPrice: 800000000, totalPrice: 1600000000, bobotPercent: bobot(1600000000), targetProgress25Percent: 0 },

  // --- HALAMAN 6: SEKTOR I — 9. MEP - HVAC (Jumlah: Rp 500.480.000) ---
  { code: 'I.1', sectorNumber: 9, description: 'AC split / VRF system (per room allowance) Ex Gree', volume: 71, unit: 'unit', unitPrice: 3250000, totalPrice: 230750000, bobotPercent: bobot(230750000), targetProgress25Percent: 0 },
  { code: 'I.2', sectorNumber: 9, description: 'Ducting & ventilation shaft', volume: 504, unit: 'm2', unitPrice: 120000, totalPrice: 60480000, bobotPercent: bobot(60480000), targetProgress25Percent: 0 },
  { code: 'I.3', sectorNumber: 9, description: 'Exhaust fans toilet & kitchen', volume: 71, unit: 'unit', unitPrice: 1750000, totalPrice: 124250000, bobotPercent: bobot(124250000), targetProgress25Percent: 0 },
  { code: 'I.4', sectorNumber: 9, description: 'Insulation & acoustic works', volume: 1, unit: 'ls', unitPrice: 60000000, totalPrice: 60000000, bobotPercent: bobot(60000000), targetProgress25Percent: 0 },
  { code: 'I.5', sectorNumber: 9, description: 'Testing & balancing HVAC', volume: 1, unit: 'ls', unitPrice: 25000000, totalPrice: 25000000, bobotPercent: bobot(25000000), targetProgress25Percent: 0 },

  // --- HALAMAN 6 & 7: SEKTOR L — 12. Pekerjaan Luar (Jumlah L: Rp 137.561.600) ---
  { code: 'L.1', sectorNumber: 12, description: 'Paving block / asphalt for ramp & parking', volume: 144, unit: 'm2', unitPrice: 280000, totalPrice: 40320000, bobotPercent: bobot(40320000), targetProgress25Percent: 0 },
  { code: 'L.2', sectorNumber: 12, description: 'Drainage luar & sumps', volume: 48, unit: 'm', unitPrice: 109200, totalPrice: 5241600, bobotPercent: bobot(5241600), targetProgress25Percent: 0 },
  { code: 'L.3', sectorNumber: 12, description: 'Pagar & gerbang - kolom praktis dan Hebel 10 cm', volume: 40, unit: 'm', unitPrice: 750000, totalPrice: 30000000, bobotPercent: bobot(30000000), targetProgress25Percent: 0 },
  { code: 'L.04', sectorNumber: 12, description: 'Landscape softscape & trees & jembatan 3000x5000 mm', volume: 1, unit: 'ls', unitPrice: 32000000, totalPrice: 32000000, bobotPercent: bobot(32000000), targetProgress25Percent: 0 },
  { code: 'L.5', sectorNumber: 12, description: 'Lampu luar & akses', volume: 1, unit: 'ls', unitPrice: 30000000, totalPrice: 30000000, bobotPercent: bobot(30000000), targetProgress25Percent: 0 },

  // --- HALAMAN 7: SEKTOR M — 13. Testing & Commissioning (Jumlah M: Rp 10.000.000) ---
  { code: 'M.1', sectorNumber: 13, description: 'Dokumentasi & sertifikat', volume: 1, unit: 'ls', unitPrice: 10000000, totalPrice: 10000000, bobotPercent: bobot(10000000), targetProgress25Percent: 0 },
];
