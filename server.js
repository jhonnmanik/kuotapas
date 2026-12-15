require('dotenv').config();
const path = require('path');
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const db = require('./db');
const { hitungSAW, parseRumus } = require('./saw');
const { jawabChat } = require('./chatbot');

const sessionSecret = process.env.SESSION_SECRET;
if (!sessionSecret) {
  throw new Error('SESSION_SECRET wajib diisi di file .env');
}

// Di hosting (NODE_ENV=production) aplikasi berada di belakang proxy HTTPS
const produksi = process.env.NODE_ENV === 'production';

const app = express();
if (produksi) app.set('trust proxy', 1);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: produksi,
    maxAge: 24 * 60 * 60 * 1000
  }
}));

const view = name => path.join(__dirname, 'views', name);
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function num(s) {
  const t = String(s ?? '').trim();
  if (!/^-?\d+(?:[.,]\d+)?$/.test(t)) return NaN;
  return Number(t.replace(',', '.'));
}

const wajib = (...v) => { if (v.some(x => !String(x ?? '').trim())) throw new Error('KOSONG'); };

const PESAN_ERROR = {
  KOSONG: 'Semua kolom wajib harus diisi.',
  ANGKA: 'Format angka tidak valid. Gunakan angka biasa tanpa pemisah ribuan (contoh: 60000 atau 5.5).',
  NEGATIF: 'Nilai tidak boleh kurang dari 0.',
  BOBOT: 'Bobot harus berupa angka antara 0 dan 1.',
  JENIS: 'Jenis kriteria harus Benefit atau Cost.',
  RUMUS: 'Format rumus tidak valid. Gunakan KodeA/KodeB dari kriteria non-rumus yang sudah ada (contoh: C1/C2).',
  DIPAKAI_RUMUS: 'Kriteria tidak bisa dihapus atau diubah kodenya karena masih dipakai dalam rumus kriteria lain.',
  TIDAK_DITEMUKAN: 'Data yang dipilih tidak ditemukan.',
  BOBOT_NOL: 'Total bobot saat ini 0, tidak dapat dinormalisasi otomatis.',
  DUPLIKAT: 'Kode sudah dipakai. Gunakan kode yang berbeda.'
};

async function apiSimpan(res, fn, message = 'Perubahan tersimpan.') {
  try {
    const extra = (await fn()) || {};
    res.json({ ok: true, message, ...extra });
  } catch (e) {
    const m = PESAN_ERROR[e.message] || (e.message && e.message.includes('UNIQUE') ? PESAN_ERROR.DUPLIKAT : null);
    if (!m) console.error(e);
    res.status(m ? 400 : 500).json({ ok: false, error: m || 'Terjadi kesalahan saat menyimpan data.' });
  }
}

function validasiKriteria({ kode, nama, jenis, bobot, rumus }, daftarKode, kodeRumusSet) {
  wajib(kode, nama, bobot);
  const k = String(kode).trim();
  const n = String(nama).trim();
  if (jenis !== 'benefit' && jenis !== 'cost') throw new Error('JENIS');
  const b = num(bobot);
  if (isNaN(b) || b < 0 || b > 1) throw new Error('BOBOT');
  const rText = String(rumus ?? '').trim();
  if (!rText) return { kode: k, nama: n, jenis, bobot: b, rumus: null };
  const bagian = parseRumus(rText);
  if (!bagian) throw new Error('RUMUS');
  const [a, pb] = bagian;
  if (a === k || pb === k || a === pb) throw new Error('RUMUS');
  if (!daftarKode.has(a) || !daftarKode.has(pb)) throw new Error('RUMUS');
  if (kodeRumusSet.has(a) || kodeRumusSet.has(pb)) throw new Error('RUMUS');
  return { kode: k, nama: n, jenis, bobot: b, rumus: `${a}/${pb}` };
}

function pastikanTidakDipakaiRumus(kodeLama, semuaKriteria, idKecuali) {
  const dipakai = semuaKriteria.some(k => {
    if (k.id === Number(idKecuali) || !k.rumus) return false;
    const bagian = parseRumus(k.rumus);
    return bagian && (bagian[0] === kodeLama || bagian[1] === kodeLama);
  });
  if (dipakai) throw new Error('DIPAKAI_RUMUS');
}

const PRESET_LIST = [
  { id: 'standar', judul: 'Standar Sistem' },
  { id: 'hemat', judul: 'Hemat Biaya' },
  { id: 'kuota', judul: 'Kuota Maksimal' },
  { id: 'sinyal', judul: 'Sinyal Terluas' }
];

const INFO_DATA = {
  diperbarui: 'November 2026',
  sumber: 'Harga & kuota diambil dari aplikasi resmi operator (myIM3, myXL, MyTelkomsel, bima+, by.U, AXIS). Jangkauan: skor Coverage Experience Opensignal, Juli 2026.'
};

function skorPreset(kriteria, presetId) {
  if (presetId === 'standar') return null;
  return kriteria.map(k => {
    const nm = k.nama.toLowerCase();
    if (presetId === 'hemat') {
      if (nm.includes('harga per gb') || k.kode === 'C3') return 4;
      if (nm.includes('harga') || k.jenis === 'cost') return 5;
      if (nm.includes('kuota')) return 3;
      if (nm.includes('masa aktif')) return 2;
      return 1;
    }
    if (presetId === 'kuota') {
      if (nm.includes('kuota')) return 5;
      if (nm.includes('harga per gb') || k.kode === 'C3') return 4;
      if (nm.includes('masa aktif')) return 3;
      if (nm.includes('jangkauan') || nm.includes('sinyal')) return 2;
      if (nm.includes('harga')) return 1;
      return 2;
    }
    if (presetId === 'sinyal') {
      if (nm.includes('jangkauan') || nm.includes('sinyal')) return 5;
      if (nm.includes('kuota')) return 4;
      if (nm.includes('masa aktif') || nm.includes('aktif')) return 3;
      if (nm.includes('harga per gb') || k.kode === 'C3') return 2;
      if (nm.includes('harga')) return 1;
      return 2;
    }
    return 3;
  });
}

function labelTagKriteria(k, isTop) {
  const nm = k.nama.toLowerCase();
  if (nm.includes('harga per gb')) return isTop ? 'Harga/GB Termurah' : 'Harga/GB Hemat';
  if (nm.includes('harga')) return isTop ? 'Harga Paling Terjangkau' : 'Harga Terjangkau';
  if (nm.includes('kuota')) return isTop ? 'Kuota Paling Besar' : 'Kuota Besar';
  if (nm.includes('kecepatan') || nm.includes('speed')) return isTop ? 'Koneksi Tercepat' : 'Koneksi Cepat';
  if (nm.includes('jangkauan') || nm.includes('sinyal')) return isTop ? 'Sinyal Terluas' : 'Sinyal Kuat';
  if (nm.includes('masa aktif') || nm.includes('aktif')) return isTop ? 'Masa Aktif Terlama' : 'Masa Aktif Panjang';
  const dasar = k.nama.split('(')[0].trim();
  return isTop ? `${dasar} Terbaik` : `Unggul di ${dasar}`;
}

function buatTagKeunggulan(rowIdx, kriteria, h) {
  const tags = [];
  const dipakai = new Set();
  kriteria.forEach((k, j) => {
    if (h.R[rowIdx] && h.R[rowIdx][j] >= 0.9999 && tags.length < 3) {
      tags.push(labelTagKriteria(k, true));
      dipakai.add(j);
    }
  });
  if (tags.length < 2) {
    const kandidat = kriteria
      .map((k, j) => ({ k, j, r: (h.R[rowIdx] || [])[j] || 0, y: (h.Y[rowIdx] || [])[j] || 0 }))
      .filter(x => !dipakai.has(x.j) && x.r >= 0.75)
      .sort((a, b) => b.y - a.y);
    for (const x of kandidat) {
      if (tags.length >= 3) break;
      tags.push(labelTagKriteria(x.k, false));
    }
  }
  return tags;
}

const inputSalah = pesan => Object.assign(new Error(pesan), { publik: true });

// Satu-satunya sumber peringkat untuk halaman Rekomendasi dan chatbot
function hitungRekomendasi(d, src) {
  const presetValid = new Set(PRESET_LIST.map(p => p.id));
  const preset = presetValid.has(src.preset) ? src.preset : 'standar';
  const mode = src.mode === 'custom' ? 'custom' : 'preset';

  let skorAktif = null;
  let customWeights = null;
  if (mode === 'custom') {
    const rawSkor = src.skor || {};
    skorAktif = d.kriteria.map(k => {
      const s = Number(rawSkor[`k${k.id}`] ?? rawSkor[k.id]);
      return Number.isInteger(s) && s >= 1 && s <= 5 ? s : 3;
    });
    const totalSkor = skorAktif.reduce((sum, s) => sum + s, 0);
    customWeights = totalSkor > 0 ? skorAktif.map(s => s / totalSkor) : null;
  } else if (preset !== 'standar') {
    skorAktif = skorPreset(d.kriteria, preset);
    const totalSkor = skorAktif.reduce((sum, s) => sum + s, 0);
    customWeights = totalSkor > 0 ? skorAktif.map(s => s / totalSkor) : null;
  }

  const altSementara = [];
  const nilaiSementara = {};
  if (Array.isArray(src.paketSaya)) {
    if (src.paketSaya.length > 5) {
      throw inputSalah('Maksimal 5 paket pribadi.');
    }
    const idByKode = Object.fromEntries(d.kriteria.map(k => [k.kode, k.id]));
    for (let idx = 0; idx < src.paketSaya.length; idx++) {
      const item = src.paketSaya[idx];
      if (!item || typeof item !== 'object') {
        throw inputSalah(`Paket Saya #${idx + 1}: format data tidak valid.`);
      }
      const nama = String(item.nama || '').trim();
      const operator = String(item.operator || '').trim();
      const harga = num(String(item.harga ?? ''));
      const kuota = num(String(item.kuota ?? ''));
      const masaAktif = num(String(item.masaAktif ?? ''));
      const jangkauan = num(String(item.jangkauan ?? ''));
      if (nama.length < 3 || nama.length > 80) {
        throw inputSalah(`Paket Saya #${idx + 1}: nama paket harus 3–80 karakter.`);
      }
      if (operator.length < 2 || operator.length > 30) {
        throw inputSalah(`Paket Saya #${idx + 1}: nama provider harus 2–30 karakter.`);
      }
      if (!Number.isFinite(harga) || harga <= 0 || harga > 10000000) {
        throw inputSalah(`Paket Saya #${idx + 1}: harga tidak valid (1–10.000.000).`);
      }
      if (!Number.isFinite(kuota) || kuota <= 0 || kuota > 10000) {
        throw inputSalah(`Paket Saya #${idx + 1}: kuota harus antara 0,1–10.000 GB.`);
      }
      if (!Number.isInteger(masaAktif) || masaAktif < 1 || masaAktif > 365) {
        throw inputSalah(`Paket Saya #${idx + 1}: masa aktif harus bilangan bulat 1–365 hari.`);
      }
      if (!Number.isFinite(jangkauan) || jangkauan < 0 || jangkauan > 10) {
        throw inputSalah(`Paket Saya #${idx + 1}: jangkauan harus antara 0–10.`);
      }
      const tmpId = 'p' + (idx + 1);
      altSementara.push({ id: tmpId, kode: 'P' + (idx + 1), nama, operator, milikSaya: true });
      const rowNilai = {};
      if (idByKode.C1 !== undefined) rowNilai[idByKode.C1] = harga;
      if (idByKode.C2 !== undefined) rowNilai[idByKode.C2] = kuota;
      if (idByKode.C4 !== undefined) rowNilai[idByKode.C4] = masaAktif;
      if (idByKode.C5 !== undefined) rowNilai[idByKode.C5] = jangkauan;
      nilaiSementara[tmpId] = rowNilai;
    }
  }

  const altGabung = [...d.alternatif, ...altSementara];
  const nilaiGabung = { ...d.nilai, ...nilaiSementara };

  const maxHargaRaw = String(src.maxHarga ?? '').trim();
  const maxHargaNum = maxHargaRaw && /^\d+$/.test(maxHargaRaw) ? Number(maxHargaRaw) : null;
  const hargaKriteria = d.kriteria.find(k => k.jenis === 'cost' && !k.rumus && k.nama.toLowerCase().includes('harga'))
    || d.kriteria.find(k => k.kode === 'C1');

  const altTersaring = maxHargaNum && hargaKriteria
    ? altGabung.filter(a => {
      const val = (nilaiGabung[a.id] || {})[hargaKriteria.id];
      return val !== undefined && val !== null && Number(val) <= maxHargaNum;
    })
    : altGabung;

  const h = hitungSAW(altTersaring, d.kriteria, nilaiGabung, customWeights);
  const tagsMap = {};
  h.urut.forEach(o => { tagsMap[o.a.id] = buatTagKeunggulan(o.i, d.kriteria, h); });

  return {
    mode,
    preset,
    presets: PRESET_LIST,
    maxHarga: maxHargaNum ? String(maxHargaNum) : '',
    totalSemuaAlternatif: altGabung.length,
    alternatif: altTersaring,
    kriteria: d.kriteria,
    h,
    tagsMap,
    skorAktif: skorAktif || d.kriteria.map(() => 3)
  };
}


const tujuanSetelahLogin = u => (u && u.role === 'admin' ? '/dashboard' : '/rekomendasi');

const requireLogin = (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (req.session.user) return next();
  if (req.originalUrl.startsWith('/api/')) return res.status(401).json({ ok: false, error: 'Silakan login terlebih dahulu.' });
  res.redirect('/login');
};

const requireAdmin = (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (req.session.user && req.session.user.role === 'admin') return next();
  if (req.originalUrl.startsWith('/api/')) return res.status(403).json({ ok: false, error: 'Akses khusus admin.' });
  res.redirect('/rekomendasi');
};

// --- Halaman Publik & Auth (HTML) ---
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/login', (req, res) => (req.session.user ? res.redirect(tujuanSetelahLogin(req.session.user)) : res.sendFile(view('login.html'))));
app.get('/register', (req, res) => (req.session.user ? res.redirect(tujuanSetelahLogin(req.session.user)) : res.sendFile(view('register.html'))));
app.get('/rekomendasi', requireLogin, (req, res) => res.sendFile(view('user_rekomendasi.html')));

// --- Halaman Admin (HTML, wajib login + role admin) ---
app.get('/dashboard', requireLogin, requireAdmin, (req, res) => res.sendFile(view('dashboard.html')));
app.get('/alternatif', requireLogin, requireAdmin, (req, res) => res.sendFile(view('alternatif.html')));
app.get('/kriteria', requireLogin, requireAdmin, (req, res) => res.sendFile(view('kriteria.html')));
app.get('/penilaian', requireLogin, requireAdmin, (req, res) => res.sendFile(view('penilaian.html')));
app.get('/hasil', requireLogin, requireAdmin, (req, res) => res.sendFile(view('hasil.html')));

// --- API Publik & Autentikasi ---
app.get('/api/me', (req, res) => res.json({ user: req.session.user || null }));

app.get('/api/landing', wrap(async (req, res) => {
  const d = await db.ambilSemua();
  const h = hitungSAW(d.alternatif, d.kriteria, d.nilai);
  const peringkat = h.urut.map(o => ({
    peringkat: o.peringkat,
    kode: o.a.kode,
    nama: o.a.nama,
    operator: o.a.operator,
    v: o.v,
    nilai: d.kriteria.map((k, j) => ({ kode: k.kode, nama: k.nama, val: h.X[o.i][j] }))
  }));
  res.json({ user: req.session.user || null, kriteria: d.kriteria, top3: peringkat.slice(0, 3), peringkat, infoData: INFO_DATA });
}));

const emailValid = s => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const regenerasiSesi = req => new Promise((resolve, reject) =>
  req.session.regenerate(err => (err ? reject(err) : resolve()))
);

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_GAGAL = 5;
const loginAttempts = new Map();

function bersihkanAttemptKedaluwarsa(now) {
  for (const [k, v] of loginAttempts.entries()) {
    if (now >= v.expiresAt) loginAttempts.delete(k);
  }
}

app.post('/api/register', wrap(async (req, res) => {
  if (req.session.user) return res.json({ ok: true, redirect: tujuanSetelahLogin(req.session.user), user: req.session.user });
  const nama = String(req.body.nama_lengkap ?? '').trim();
  const email = String(req.body.email ?? '').trim().toLowerCase();
  const pass = String(req.body.password ?? '');
  const konf = String(req.body.konfirmasi_password ?? '');

  if (!nama || !email || !pass || !konf) return res.status(400).json({ ok: false, error: 'Semua kolom wajib harus diisi.' });
  if (!email.includes('@') || !emailValid(email)) return res.status(400).json({ ok: false, error: 'Format email tidak valid (wajib mengandung @).' });
  if (pass.length < 8) return res.status(400).json({ ok: false, error: 'Password minimal 8 karakter.' });
  if (pass !== konf) return res.status(400).json({ ok: false, error: 'Konfirmasi password tidak cocok.' });
  if (await db.cariUser(email)) {
    return res.status(400).json({ ok: false, error: 'Email sudah terdaftar. Silakan gunakan email lain.' });
  }

  const created = await db.tambahUser({
    nama_lengkap: nama,
    email,
    password: bcrypt.hashSync(pass, 10),
    role: 'user'
  });
  await regenerasiSesi(req);
  req.session.user = { id: created.id, nama_lengkap: created.nama_lengkap, email: created.email, role: created.role };
  res.json({ ok: true, redirect: '/rekomendasi', user: req.session.user });
}));

app.post('/api/login', wrap(async (req, res) => {
  const email = String(req.body.email ?? '').trim().toLowerCase();
  const password = String(req.body.password ?? '');
  if (!email || !email.includes('@') || !emailValid(email)) {
    return res.status(400).json({ ok: false, error: 'Format email tidak valid (wajib mengandung @).' });
  }

  const now = Date.now();
  bersihkanAttemptKedaluwarsa(now);
  const attemptKey = `${req.ip || 'unknown'}|${email}`;
  const rec = loginAttempts.get(attemptKey);
  if (rec && rec.count >= MAX_LOGIN_GAGAL && now < rec.expiresAt) {
    return res.status(429).json({ ok: false, error: 'Terlalu banyak percobaan login. Coba lagi dalam 15 menit.' });
  }

  const u = await db.cariUser(email);
  if (u && bcrypt.compareSync(password, u.password)) {
    loginAttempts.delete(attemptKey);
    await regenerasiSesi(req);
    req.session.user = {
      id: u.id,
      nama_lengkap: u.nama_lengkap || u.email,
      email: u.email,
      role: u.role || 'user'
    };
    return res.json({ ok: true, redirect: tujuanSetelahLogin(req.session.user), user: req.session.user });
  }

  const nextCount = (rec && now < rec.expiresAt ? rec.count : 0) + 1;
  loginAttempts.set(attemptKey, { count: nextCount, expiresAt: now + LOGIN_WINDOW_MS });
  res.status(401).json({ ok: false, error: 'Email atau kata sandi salah.' });
}));

app.post('/api/logout', (req, res) => req.session.destroy(() => {
  res.clearCookie('connect.sid');
  res.json({ ok: true, redirect: '/' });
}));
app.post('/logout', (req, res) => req.session.destroy(() => {
  res.clearCookie('connect.sid');
  res.redirect('/');
}));

// --- API Chatbot (publik, dibatasi per IP agar kuota API tidak cepat habis) ---
const CHAT_WINDOW_MS = 60 * 1000;
const MAX_CHAT = 10;
const chatHits = new Map();

app.post('/api/chat', wrap(async (req, res) => {
  const pesan = String(req.body.pesan ?? '').trim();
  if (!pesan) return res.status(400).json({ ok: false, error: 'Pertanyaan tidak boleh kosong.' });
  if (pesan.length > 500) return res.status(400).json({ ok: false, error: 'Pertanyaan maksimal 500 karakter.' });

  const now = Date.now();
  for (const [k, v] of chatHits) if (now >= v.expiresAt) chatHits.delete(k);
  const hit = chatHits.get(req.ip) || { count: 0, expiresAt: now + CHAT_WINDOW_MS };
  if (hit.count >= MAX_CHAT) {
    return res.status(429).json({ ok: false, error: 'Terlalu banyak pertanyaan. Coba lagi dalam 1 menit.' });
  }
  hit.count++;
  chatHits.set(req.ip, hit);

  const riwayat = (Array.isArray(req.body.riwayat) ? req.body.riwayat : [])
    .filter(m => m && ['user', 'assistant'].includes(m.role) && typeof m.content === 'string')
    .slice(-8)
    .map(m => ({ role: m.role, content: m.content.slice(0, 2000) }));
  let d;
  try {
    d = await db.ambilSemua();
  } catch (e) {
    console.error('Chatbot gagal membaca database:', e.message.slice(0, 200));
    return res.status(503).json({ ok: false, error: 'Data paket sedang tidak bisa dibaca. Coba lagi nanti.' });
  }
  // Peringkat dihitung ulang di setiap pertanyaan, jadi selalu mengikuti database dan bobot terbaru.
  // Dari klien hanya diterima pengaturan (preset, skala 1-5, batas harga), bukan skor atau peringkat.
  const r = hitungRekomendasi(d, req.body.pengaturan || {});
  const hasil = {
    kriteria: r.kriteria,
    h: r.h,
    maksHarga: Number(r.maxHarga) || null,
    labelBobot: r.mode === 'custom' ? 'bobot yang kamu atur'
      : r.preset === 'standar' ? 'bobot standar'
        : `bobot preset ${PRESET_LIST.find(p => p.id === r.preset).judul}`
  };
  res.json({ ok: true, ...(await jawabChat({ hasil, pesan, riwayat, infoData: INFO_DATA })) });
}));

// --- API SPK User (/rekomendasi) ---
app.get('/api/rekomendasi/init', requireLogin, wrap(async (req, res) => {
  const d = await db.ambilSemua();
  res.json({
    ok: true,
    user: req.session.user,
    kriteria: d.kriteria,
    presets: PRESET_LIST,
    totalAlternatif: d.alternatif.length
  });
}));

app.post('/api/rekomendasi', requireLogin, wrap(async (req, res) => {
  const hasil = hitungRekomendasi(await db.ambilSemua(), req.body || {});
  res.json({ ok: true, user: req.session.user, infoData: INFO_DATA, ...hasil });
}));

// --- API Admin (wajib login + role admin) ---
app.use('/api/admin', requireLogin, requireAdmin);

app.get('/api/admin/ringkasan', wrap(async (req, res) => {
  const d = await db.ambilSemua();
  res.json({ ok: true, user: req.session.user, d, h: hitungSAW(d.alternatif, d.kriteria, d.nilai) });
}));

// Alternatif CRUD
app.get('/api/admin/alternatif', wrap(async (req, res) => {
  const alternatif = await db.ambilAlternatif();
  res.json({ ok: true, user: req.session.user, alternatif });
}));
app.post('/api/admin/alternatif', (req, res) => apiSimpan(res, async () => {
  const { kode, nama, operator } = req.body;
  wajib(kode, nama);
  await db.tambahAlternatif({ kode: kode.trim(), nama: nama.trim(), operator: (operator || '').trim() });
}, 'Paket alternatif ditambahkan.'));
app.put('/api/admin/alternatif', (req, res) => apiSimpan(res, async () => {
  const items = Array.isArray(req.body.items) ? req.body.items : [];
  if (!items.length) throw new Error('TIDAK_DITEMUKAN');
  const kodeSet = new Set();
  const bersih = items.map(v => {
    const id = Number(v.id);
    if (!Number.isInteger(id) || id <= 0) throw new Error('TIDAK_DITEMUKAN');
    wajib(v.kode, v.nama);
    const kode = String(v.kode).trim();
    if (kodeSet.has(kode)) throw new Error('DUPLIKAT');
    kodeSet.add(kode);
    return { id, kode, nama: String(v.nama).trim(), operator: String(v.operator || '').trim() };
  });
  await db.simpanSemuaAlternatif(bersih);
}, 'Semua data alternatif tersimpan.'));
app.put('/api/admin/alternatif/:id', (req, res) => apiSimpan(res, async () => {
  const id = Number(req.params.id);
  const { kode, nama, operator } = req.body;
  if (!Number.isInteger(id) || id <= 0) throw new Error('TIDAK_DITEMUKAN');
  wajib(kode, nama);
  await db.simpanSemuaAlternatif([{ id, kode: kode.trim(), nama: nama.trim(), operator: (operator || '').trim() }]);
}, 'Paket alternatif diperbarui.'));
app.delete('/api/admin/alternatif/:id', (req, res) => apiSimpan(res, async () => {
  await db.hapusAlternatif(req.params.id);
}, 'Paket alternatif dihapus.'));

// Kriteria & bobot CRUD
app.get('/api/admin/kriteria', wrap(async (req, res) => {
  const kriteria = await db.ambilKriteria();
  res.json({
    ok: true,
    user: req.session.user,
    kriteria,
    total: kriteria.reduce((s, k) => s + k.bobot, 0)
  });
}));
app.post('/api/admin/kriteria', (req, res) => apiSimpan(res, async () => {
  const semua = await db.ambilKriteria();
  const daftarKode = new Set(semua.map(k => k.kode));
  const kodeRumusSet = new Set(semua.filter(k => k.rumus).map(k => k.kode));
  const data = validasiKriteria(req.body, daftarKode, kodeRumusSet);
  await db.tambahKriteria(data);
}, 'Kriteria baru ditambahkan.'));
app.put('/api/admin/kriteria', (req, res) => apiSimpan(res, async () => {
  const items = Array.isArray(req.body.items) ? req.body.items : [];
  if (!items.length) throw new Error('TIDAK_DITEMUKAN');
  const semuaLama = await db.ambilKriteria();
  const lamaById = new Map(semuaLama.map(k => [k.id, k]));
  const daftarKode = new Set();
  const kodeRumusSet = new Set();

  for (const v of items) {
    const id = Number(v.id);
    wajib(v.kode);
    const k = String(v.kode).trim();
    if (daftarKode.has(k)) throw new Error('DUPLIKAT');
    daftarKode.add(k);
    if (String(v.rumus ?? '').trim()) kodeRumusSet.add(k);
    const lama = lamaById.get(id);
    if (!lama) throw new Error('TIDAK_DITEMUKAN');
    if (lama.kode !== k) pastikanTidakDipakaiRumus(lama.kode, semuaLama, id);
  }

  const bersih = items.map(v => ({ id: Number(v.id), ...validasiKriteria(v, daftarKode, kodeRumusSet) }));
  await db.simpanSemuaKriteria(bersih);
}, 'Semua kriteria dan bobot tersimpan.'));
app.put('/api/admin/kriteria/:id', (req, res) => apiSimpan(res, async () => {
  const id = Number(req.params.id);
  const semua = await db.ambilKriteria();
  const lama = semua.find(k => k.id === id);
  if (!lama) throw new Error('TIDAK_DITEMUKAN');
  const kodeBaru = String(req.body.kode ?? '').trim();
  if (lama.kode !== kodeBaru) pastikanTidakDipakaiRumus(lama.kode, semua, lama.id);
  const daftarKode = new Set(semua.filter(k => k.id !== lama.id).map(k => k.kode));
  const kodeRumusSet = new Set(semua.filter(k => k.id !== lama.id && k.rumus).map(k => k.kode));
  const data = validasiKriteria(req.body, daftarKode, kodeRumusSet);
  await db.simpanSemuaKriteria([{ id, ...data }]);
}, 'Kriteria diperbarui.'));
app.post('/api/admin/kriteria/normalisasi-bobot', (req, res) => apiSimpan(res, async () => {
  const kriteria = await db.ambilKriteria();
  const total = kriteria.reduce((s, k) => s + k.bobot, 0);
  if (total <= 0) throw new Error('BOBOT_NOL');
  const baru = kriteria.map(k => ({ id: k.id, bobot: Number((k.bobot / total).toFixed(4)) }));
  const selisih = Number((1 - baru.reduce((s, k) => s + k.bobot, 0)).toFixed(4));
  if (selisih !== 0 && baru.length) {
    const idxMax = baru.reduce((best, x, i, arr) => (x.bobot > arr[best].bobot ? i : best), 0);
    baru[idxMax].bobot = Number((baru[idxMax].bobot + selisih).toFixed(4));
  }
  await db.updateBobotKriteria(baru);
}, 'Total bobot berhasil dinormalisasi menjadi 1.'));
app.delete('/api/admin/kriteria/:id', (req, res) => apiSimpan(res, async () => {
  const semua = await db.ambilKriteria();
  const lama = semua.find(k => k.id === Number(req.params.id));
  if (!lama) throw new Error('TIDAK_DITEMUKAN');
  pastikanTidakDipakaiRumus(lama.kode, semua, lama.id);
  await db.hapusKriteria(req.params.id);
}, 'Kriteria dihapus.'));

// Penilaian matrix
app.get('/api/admin/penilaian', wrap(async (req, res) => {
  const d = await db.ambilSemua();
  res.json({ ok: true, user: req.session.user, d, h: hitungSAW(d.alternatif, d.kriteria, d.nilai) });
}));
app.post('/api/admin/penilaian', (req, res) => apiSimpan(res, async () => {
  const entri = Array.isArray(req.body.entri) ? req.body.entri : [];
  const upserts = [];
  const deletes = [];
  for (const item of entri) {
    const aid = Number(item.alternatif_id);
    const kid = Number(item.kriteria_id);
    if (!Number.isInteger(aid) || !Number.isInteger(kid)) continue;
    const raw = String(item.nilai ?? '').trim();
    if (raw === '') {
      deletes.push({ alternatif_id: aid, kriteria_id: kid });
      continue;
    }
    const v = num(raw);
    if (isNaN(v)) throw new Error('ANGKA');
    if (v < 0) throw new Error('NEGATIF');
    upserts.push({ alternatif_id: aid, kriteria_id: kid, nilai: v });
  }
  await db.simpanPenilaian(upserts, deletes);
}, 'Data penilaian tersimpan.'));

app.use((req, res) => {
  if (req.originalUrl.startsWith('/api/')) return res.status(404).json({ ok: false, error: 'Endpoint tidak ditemukan.' });
  if (!req.session.user) return res.redirect('/');
  res.redirect(tujuanSetelahLogin(req.session.user));
});

app.use((err, req, res, next) => {
  if (err.publik) return res.status(400).json({ ok: false, error: err.message });
  console.error(err);
  if (req.originalUrl.startsWith('/api/')) return res.status(500).json({ ok: false, error: 'Data sedang tidak bisa dibaca. Coba muat ulang beberapa saat lagi.' });
  res.status(500).send('Terjadi kesalahan pada server. Silakan kembali ke halaman utama.');
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log('Aplikasi berjalan di http://localhost:' + port));
db.ensureSeedData().catch(err =>
  console.warn('Peringatan inisialisasi Supabase (pastikan supabase-schema.sql sudah dijalankan):', err.message)
);
