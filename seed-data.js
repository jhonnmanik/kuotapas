// Data awal: paket diambil dari aplikasi operator; jangkauan dari Opensignal (Juli 2026)
// Kriteria: [kode, nama, jenis, bobot, rumus]
const kriteria = [
  ['C1', 'Harga (Rp)', 'cost', 0.25, null],
  ['C2', 'Kuota (GB)', 'benefit', 0.25, null],
  ['C3', 'Harga per GB (Rp)', 'cost', 0.20, 'C1/C2'],
  ['C4', 'Masa aktif (hari)', 'benefit', 0.10, null],
  ['C5', 'Jangkauan jaringan (skor 0-10)', 'benefit', 0.20, null],
];
// Alternatif: [kode, nama, operator, harga, kuota, masa aktif, jangkauan]
const alternatif = [
  ['A1', 'IM3 Internet 22GB', 'Indosat', 60000, 22, 28, 5.5],
  ['A2', 'IM3 Internet 100GB', 'Indosat', 90000, 100, 28, 5.5],
  ['A3', 'FlexMax 15GB', 'XL', 50000, 15, 28, 4.8],
  ['A4', 'FlexMax 65GB', 'XL', 100000, 65, 28, 4.8],
  ['A5', 'Super Seru Promo 25GB', 'Telkomsel', 75000, 25, 28, 8.6],
  ['A6', 'Super Seru Promo 60GB', 'Telkomsel', 120000, 60, 28, 8.6],
  ['A7', 'Tri 90GB (3GB/hari)', 'Tri', 139000, 90, 30, 5.5],
  ['A8', 'Promo Buat U 10GB', 'by.U', 25000, 10, 28, 8.6],
  ['A9', 'Promo Buat U 25GB', 'by.U', 50000, 25, 28, 8.6],
  ['A10', 'Bronet 100GB 5G', 'AXIS', 125000, 100, 28, 4.8],
];
module.exports = { kriteria, alternatif };
