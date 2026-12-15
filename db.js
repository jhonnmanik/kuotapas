require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');
const bcrypt = require('bcryptjs');
const seed = require('./seed-data');

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_KEY;
if (!url || !key) {
  throw new Error('SUPABASE_URL dan SUPABASE_KEY wajib diisi di file .env');
}

const supabase = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false }
});

function unwrap({ data, error }) {
  if (error) {
    if (error.code === '23505') throw new Error('DUPLIKAT');
    const err = new Error(error.message || 'Kesalahan database Supabase.');
    err.code = error.code;
    throw err;
  }
  return data;
}

async function ambilSemua() {
  const [altRes, kritRes, nilRes] = await Promise.all([
    supabase.from('alternatif').select('*').order('id', { ascending: true }),
    supabase.from('kriteria').select('*').order('id', { ascending: true }),
    supabase.from('penilaian').select('*')
  ]);
  const alternatif = unwrap(altRes);
  const kriteria = unwrap(kritRes);
  const nilai = {};
  unwrap(nilRes).forEach(p => {
    (nilai[p.alternatif_id] = nilai[p.alternatif_id] || {})[p.kriteria_id] = Number(p.nilai);
  });
  return { alternatif, kriteria, nilai };
}

async function ambilKriteriaPublik() {
  return unwrap(await supabase.from('kriteria').select('id, kode, nama, jenis').order('id', { ascending: true }));
}

async function cariUser(email) {
  return unwrap(await supabase.from('users').select('*').eq('email', email).maybeSingle());
}

async function tambahUser({ nama_lengkap, email, password, role = 'user' }) {
  return unwrap(
    await supabase.from('users').insert({ nama_lengkap, email, password, role }).select().single()
  );
}

async function ambilAlternatif() {
  return unwrap(await supabase.from('alternatif').select('*').order('id', { ascending: true }));
}

async function tambahAlternatif({ kode, nama, operator }) {
  return unwrap(await supabase.from('alternatif').insert({ kode, nama, operator }));
}

async function simpanSemuaAlternatif(bersih) {
  await Promise.all(bersih.map(async x =>
    unwrap(await supabase.from('alternatif').update({ kode: `__tmp__${x.id}` }).eq('id', x.id))
  ));
  await Promise.all(bersih.map(async x => {
    const updated = unwrap(
      await supabase.from('alternatif').update({ kode: x.kode, nama: x.nama, operator: x.operator }).eq('id', x.id).select('id')
    );
    if (!updated.length) throw new Error('TIDAK_DITEMUKAN');
  }));
}

async function hapusAlternatif(id) {
  const deleted = unwrap(await supabase.from('alternatif').delete().eq('id', id).select('id'));
  if (!deleted.length) throw new Error('TIDAK_DITEMUKAN');
}

async function ambilKriteria() {
  return unwrap(await supabase.from('kriteria').select('*').order('id', { ascending: true }));
}

async function tambahKriteria(data) {
  return unwrap(await supabase.from('kriteria').insert(data));
}

async function simpanSemuaKriteria(bersih) {
  await Promise.all(bersih.map(async x =>
    unwrap(await supabase.from('kriteria').update({ kode: `__tmp__${x.id}` }).eq('id', x.id))
  ));
  await Promise.all(bersih.map(async x => {
    const updated = unwrap(
      await supabase.from('kriteria').update({
        kode: x.kode, nama: x.nama, jenis: x.jenis, bobot: x.bobot, rumus: x.rumus
      }).eq('id', x.id).select('id')
    );
    if (!updated.length) throw new Error('TIDAK_DITEMUKAN');
  }));
}

async function updateBobotKriteria(daftar) {
  await Promise.all(daftar.map(async k =>
    unwrap(await supabase.from('kriteria').update({ bobot: k.bobot }).eq('id', k.id))
  ));
}

async function hapusKriteria(id) {
  const deleted = unwrap(await supabase.from('kriteria').delete().eq('id', id).select('id'));
  if (!deleted.length) throw new Error('TIDAK_DITEMUKAN');
}

async function simpanPenilaian(upserts, deletes) {
  if (upserts.length) {
    unwrap(await supabase.from('penilaian').upsert(upserts, { onConflict: 'alternatif_id,kriteria_id' }));
  }
  if (deletes.length) {
    await Promise.all(deletes.map(async d =>
      unwrap(await supabase.from('penilaian').delete().eq('alternatif_id', d.alternatif_id).eq('kriteria_id', d.kriteria_id))
    ));
  }
}

async function ensureSeedData() {
  // Admin pertama dibuat dari .env, dan hanya bila email itu belum terdaftar
  const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  if (email && password && !(await cariUser(email))) {
    if (password.length < 10) throw new Error('ADMIN_PASSWORD minimal 10 karakter.');
    await tambahUser({ nama_lengkap: 'Administrator', email, password: bcrypt.hashSync(password, 10), role: 'admin' });
  }

  const existingKrit = unwrap(await supabase.from('kriteria').select('id'));
  if (!existingKrit.length) {
    const insertedKrit = unwrap(
      await supabase.from('kriteria').insert(
        seed.kriteria.map(([kode, nama, jenis, bobot, rumus]) => ({ kode, nama, jenis, bobot, rumus }))
      ).select('id, kode')
    );
    const kid = Object.fromEntries(insertedKrit.map(k => [k.kode, k.id]));

    const insertedAlt = unwrap(
      await supabase.from('alternatif').insert(
        seed.alternatif.map(([kode, nama, operator]) => ({ kode, nama, operator }))
      ).select('id, kode')
    );
    const aid = Object.fromEntries(insertedAlt.map(a => [a.kode, a.id]));

    const penilaianRows = [];
    seed.alternatif.forEach(([kode, , , harga, kuota, hari, jangkauan]) => {
      penilaianRows.push(
        { alternatif_id: aid[kode], kriteria_id: kid.C1, nilai: harga },
        { alternatif_id: aid[kode], kriteria_id: kid.C2, nilai: kuota },
        { alternatif_id: aid[kode], kriteria_id: kid.C4, nilai: hari },
        { alternatif_id: aid[kode], kriteria_id: kid.C5, nilai: jangkauan }
      );
    });
    unwrap(await supabase.from('penilaian').insert(penilaianRows));
  }
}

module.exports = {
  supabase,
  ambilSemua,
  ambilKriteriaPublik,
  cariUser,
  tambahUser,
  ambilAlternatif,
  tambahAlternatif,
  simpanSemuaAlternatif,
  hapusAlternatif,
  ambilKriteria,
  tambahKriteria,
  simpanSemuaKriteria,
  updateBobotKriteria,
  hapusKriteria,
  simpanPenilaian,
  ensureSeedData
};
