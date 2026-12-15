// Uji cepat: hasil kode harus sama dengan perhitungan manual (lihat README).
const assert = require('assert');
const seed = require('./seed-data');
const { hitungSAW } = require('./saw');

const kriteria = seed.kriteria.map((k, i) => ({ id: i + 1, kode: k[0], nama: k[1], jenis: k[2], bobot: k[3], rumus: k[4] }));
const alternatif = seed.alternatif.map((a, i) => ({ id: i + 1, kode: a[0], nama: a[1] }));
const nilai = {};
seed.alternatif.forEach((a, i) => { nilai[i + 1] = { 1: a[3], 2: a[4], 4: a[5], 5: a[6] }; });

const h = hitungSAW(alternatif, kriteria, nilai);
const manual = { A1: 0.4464, A2: 0.7407, A3: 0.4215, A4: 0.5470, A5: 0.4992, A6: 0.5854, A7: 0.6144, A8: 0.6403, A9: 0.5708, A10: 0.6490 };
h.urut.forEach(o => {
  assert.strictEqual(+o.v.toFixed(4), manual[o.a.kode], o.a.kode + ' tidak sama dengan hitungan manual');
});
assert.strictEqual(h.urut[0].a.kode, 'A2');
console.log('Semua nilai preferensi sama dengan perhitungan manual. Peringkat 1:', h.urut[0].a.nama);

// Chatbot: peringkat harus sama dengan hasil hitungSAW untuk bobot yang sedang aktif
const { jawabDariHasil, angkaSesuaiData, bacaAnggaran } = require('./chatbot');
assert.strictEqual(bacaAnggaran('di bawah 50 ribu'), 50000);
assert.strictEqual(bacaAnggaran('maksimal rp 75.000'), 75000);
assert.strictEqual(bacaAnggaran('kuota 100gb'), null);
const altOp = alternatif.map((a, i) => ({ ...a, operator: seed.alternatif[i][2] }));
const tanya = (pesan, bobot) => jawabDariHasil({ kriteria, h: hitungSAW(altOp, kriteria, nilai, bobot), labelBobot: 'bobot uji' }, pesan);
[null, [1, 0, 0, 0, 0], [0, 0, 0, 1, 0]].forEach(bobot => {
  const juara = hitungSAW(altOp, kriteria, nilai, bobot).urut[0];
  assert.ok(tanya('paket mana yang terbaik', bobot).includes(`Peringkat 1: ${juara.a.nama} `));
  assert.ok(tanya('paket mana yang terbaik', bobot).includes(juara.v.toFixed(4)));
});
assert.match(tanya('paket paling murah'), /harga terendah:\nPeringkat 3: Promo Buat U 10GB/);
assert.doesNotMatch(tanya('paket di bawah 60 ribu'), /IM3 Internet 100GB/);
assert.match(tanya('paket di bawah 10 ribu'), /Tidak ada paket/);
assert.match(tanya('paket smartfren terbaik'), /Tidak ada data/);
assert.match(tanya('ubah bobot harga jadi 90%'), /tidak bisa mengubah/);
assert.strictEqual(tanya('siapa presiden indonesia'), null);
assert.ok(angkaSesuaiData('Skor 0,7407 dengan harga Rp 90.000', 'V 0.7407, Rp 90.000'));
assert.ok(!angkaSesuaiData('Skor 0.9900', 'V 0.7407, Rp 90.000'));
console.log('Jawaban chatbot sesuai dengan hasil SAW.');
