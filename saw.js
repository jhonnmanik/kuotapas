// Perhitungan SAW (Simple Additive Weighting). Tidak ada nilai yang ditulis tetap:
// semua tahap dihitung dari data alternatif, kriteria, bobot, dan penilaian.

// Nilai awal satu alternatif untuk setiap kriteria. Kriteria dengan rumus "Ca/Cb"
// dihitung dari kriteria lain (contoh: harga per GB = C1/C2).
function parseRumus(rumus) {
  if (!rumus || typeof rumus !== 'string') return null;
  const bagian = rumus.split('/').map(s => s.trim());
  if (bagian.length !== 2 || !bagian[0] || !bagian[1]) return null;
  return bagian;
}

function nilaiAwal(alt, kriteria, nilai) {
  const mentah = kriteria.map(k => Number((nilai[alt.id] || {})[k.id]) || 0);
  return kriteria.map((k, j) => {
    if (!k.rumus) return mentah[j];
    const bagian = parseRumus(k.rumus);
    if (!bagian) return 0;
    const [a, b] = bagian;
    const ia = kriteria.findIndex(x => x.kode === a);
    const ib = kriteria.findIndex(x => x.kode === b);
    if (ia < 0 || ib < 0 || !mentah[ib]) return 0;
    return mentah[ia] / mentah[ib];
  });
}

function ambilBobot(kriteria, customWeights) {
  return kriteria.map((k, j) => {
    if (Array.isArray(customWeights) && customWeights[j] !== undefined) return Number(customWeights[j]);
    if (customWeights && !Array.isArray(customWeights)) {
      if (customWeights[k.id] !== undefined) return Number(customWeights[k.id]);
      if (customWeights[k.kode] !== undefined) return Number(customWeights[k.kode]);
    }
    return k.bobot;
  });
}

function hitungSAW(alternatif, kriteria, nilai, customWeights) {
  // 1. Matriks keputusan X
  const X = alternatif.map(a => nilaiAwal(a, kriteria, nilai));

  // Deteksi nilai yang belum diisi atau bernilai 0 pada cost/penyebut rumus (untuk peringatan UI)
  const belumDinilai = [];
  const pembagiNol = [];
  alternatif.forEach((a, i) => {
    const baris = nilai[a.id] || {};
    kriteria.forEach((k, j) => {
      if (!k.rumus && (baris[k.id] === undefined || baris[k.id] === null || baris[k.id] === '')) {
        belumDinilai.push({ alt: a, kriteria: k });
      } else if (k.jenis === 'cost' && X[i][j] <= 0) {
        pembagiNol.push({ alt: a, kriteria: k });
      }
    });
  });

  // 2. Nilai pembagi: maksimum untuk benefit, minimum (yang > 0) untuk cost
  const ekstrem = kriteria.map((k, j) => {
    const kolom = X.map(r => r[j]);
    if (k.jenis === 'cost') {
      const positif = kolom.filter(v => v > 0);
      return positif.length ? Math.min(...positif) : 0;
    }
    return kolom.length ? Math.max(...kolom) : 0;
  });

  // 3. Matriks ternormalisasi R
  const R = X.map(r => r.map((x, j) => {
    if (kriteria[j].jenis === 'cost') return x > 0 ? ekstrem[j] / x : 0;
    return ekstrem[j] > 0 ? x / ekstrem[j] : 0;
  }));

  // 4. Bobot aktif W, matriks terbobot Y, dan nilai preferensi V
  const W = ambilBobot(kriteria, customWeights);
  const Y = R.map(r => r.map((v, j) => v * W[j]));
  const V = Y.map(r => r.reduce((s, v) => s + v, 0));

  // 5. Perankingan (nilai terbesar = peringkat 1)
  const urut = alternatif
    .map((a, i) => ({ a, v: V[i], i }))
    .sort((p, q) => q.v - p.v)
    .map((o, n) => ({ ...o, peringkat: n + 1 }));

  const totalBobot = W.reduce((s, w) => s + w, 0);
  return { X, ekstrem, R, Y, W, V, urut, totalBobot, belumDinilai, pembagiNol };
}

module.exports = { hitungSAW, parseRumus };
