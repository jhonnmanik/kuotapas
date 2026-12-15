// Logika Halaman Rekomendasi User
(() => {
  const LS_KEY = 'spk-paket-saya';
  const MAX_PAKET_SAYA = 5;

  let mode = 'preset';
  let preset = 'standar';
  let presets = [];
  let kriteria = [];
  let hasilTerakhir = null;
  let timerHitung = null;
  let paketSaya = muatPaketSaya();

  SPK.initModals();

  function muatPaketSaya() {
    try {
      const raw = JSON.parse(localStorage.getItem(LS_KEY) || '[]');
      return Array.isArray(raw) ? raw.slice(0, MAX_PAKET_SAYA) : [];
    } catch {
      return [];
    }
  }

  function simpanPaketSaya() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(paketSaya));
    } catch {
      // Abaikan jika penyimpanan lokal penuh atau diblokir
    }
  }

  function renderPaketSaya() {
    const box = document.getElementById('paket-saya-list');
    if (!box) return;
    box.innerHTML = paketSaya.map((p, idx) => `
      <div class="ps-item">
        <div class="ps-item-meta">
          <b>${SPK.esc(p.nama)}</b>
          <span class="prov-badge prov-${SPK.esc(SPK.slugOp(p.operator))}">${SPK.esc(p.operator)}</span>
          <span class="ps-item-num">Rp ${SPK.angka(p.harga, 0)}, ${SPK.angka(p.kuota, 1)} GB</span>
        </div>
        <button type="button" class="ps-del" data-idx="${idx}" aria-label="Hapus ${SPK.esc(p.nama)}">&times;</button>
      </div>`).join('');

    box.querySelectorAll('.ps-del').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.idx);
        paketSaya.splice(idx, 1);
        simpanPaketSaya();
        renderPaketSaya();
        SPK.tampilPesan('pesan-box', '');
        hitung();
      });
    });
  }

  function renderPresets() {
    const box = document.getElementById('preset-list');
    box.innerHTML = presets.map(p => `
      <button type="button" class="preset-btn ${mode === 'preset' && preset === p.id ? 'on' : ''}" aria-pressed="${mode === 'preset' && preset === p.id}" data-preset="${SPK.esc(p.id)}">
        ${SPK.esc(p.judul)}
      </button>`).join('');

    box.querySelectorAll('.preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        clearTimeout(timerHitung);
        mode = 'preset';
        preset = btn.dataset.preset;
        renderPresets();
        hitung();
      });
    });
  }

  function renderBobotInputs() {
    const box = document.getElementById('bobot-list');
    box.innerHTML = kriteria.map(k => `
      <div class="bobot-row">
        <label for="skor-${k.id}">${SPK.esc(k.nama.split('(')[0].trim())}</label>
        <output id="persen-${k.id}" for="skor-${k.id}"></output>
        <input type="range" id="skor-${k.id}" data-kid="${k.id}" class="skor-sel" min="1" max="5" step="1" value="3">
      </div>`).join('');

    box.querySelectorAll('.skor-sel').forEach(sel => {
      sel.addEventListener('input', () => {
        mode = 'custom';
        renderPresets();
        clearTimeout(timerHitung);
        timerHitung = setTimeout(hitung, 200);
      });
    });
  }

  function isiFilterProvider(urut) {
    const sel = document.getElementById('filter-provider');
    const current = sel.value;
    const providers = [...new Set(urut.map(o => (o.a.operator || '').trim()).filter(Boolean))].sort();
    sel.innerHTML = '<option value="">Semua</option>' +
      providers.map(p => `<option value="${SPK.esc(p)}">${SPK.esc(p)}</option>`).join('');
    if (providers.includes(current)) sel.value = current;
  }

  function ambilNilaiKriteria(res, rowIdx) {
    const cari = (pred) => {
      const j = res.kriteria.findIndex(pred);
      return j >= 0 ? res.h.X[rowIdx][j] : null;
    };
    const harga = cari(k => k.nama.toLowerCase().includes('harga') && !k.nama.toLowerCase().includes('per gb'));
    const hargaPerGb = cari(k => k.nama.toLowerCase().includes('harga per gb'));
    const kuota = cari(k => k.nama.toLowerCase().includes('kuota'));
    const masaAktif = cari(k => k.nama.toLowerCase().includes('masa aktif'));
    const jaringan = cari(k => k.nama.toLowerCase().includes('jangkauan') || k.nama.toLowerCase().includes('sinyal'));
    const ekstra = res.kriteria
      .map((k, j) => ({ k, val: res.h.X[rowIdx][j] }))
      .filter(({ k }) => {
        const nm = k.nama.toLowerCase();
        return !nm.includes('harga') && !nm.includes('kuota') && !nm.includes('masa aktif') && !nm.includes('jangkauan') && !nm.includes('sinyal');
      });
    return { harga, hargaPerGb, kuota, masaAktif, jaringan, ekstra };
  }

  function renderHasilKanan() {
    const res = hasilTerakhir;
    const winnerEl = document.getElementById('winner-box');
    const tbody = document.getElementById('rank-body');
    const thead = document.getElementById('rank-head');
    if (!res) return;

    const provider = document.getElementById('filter-provider').value;
    const daftar = provider
      ? res.h.urut.filter(o => (o.a.operator || '').trim() === provider)
      : res.h.urut;

    thead.innerHTML = `<tr>
      <th>No.</th>
      <th>Paket</th>
      <th class="r">Harga</th>
      <th class="r">Kuota</th>
      <th class="r">Skor V</th>
    </tr>`;

    if (!daftar.length) {
      winnerEl.style.display = 'none';
      tbody.innerHTML = '<tr><td colspan="5" class="empty">Tidak ada paket yang memenuhi filter. Coba naikkan batas harga maksimal atau pilih semua operator.</td></tr>';
      return;
    }

    const prevRects = SPKMotion.captureFlip(tbody);

    const ambilTag = (id) => {
      const raw = (res.tagsMap && res.tagsMap[id]) || [];
      return [...new Set(raw.map(t => String(t || '').trim()).filter(Boolean))].slice(0, 3);
    };

    const top = daftar[0];
    const topInfo = ambilNilaiKriteria(res, top.i);
    const topTags = ambilTag(top.a.id);
    winnerEl.style.display = '';
    winnerEl.className = 'winner-card';
    winnerEl.innerHTML = `
      <div class="win-left">
        <span>${provider && top.peringkat > 1 ? `Terbaik dari ${SPK.esc(provider)}, peringkat ${top.peringkat} dari semua paket` : 'Paling cocok buatmu'}</span>
        <span class="win-title">${SPK.esc(top.a.nama)}</span>
        <span>${[top.a.operator, top.a.milikSaya ? 'Paket saya' : '', ...topTags].filter(Boolean).map(t => SPK.esc(t)).join(', ')}</span>
      </div>
      <div class="win-mid">
        <div class="win-stat"><small>Harga</small><b>${topInfo.harga !== null ? 'Rp ' + SPK.angka(topInfo.harga, 0) : '-'}</b></div>
        <div class="win-stat"><small>Kuota</small><b>${topInfo.kuota !== null ? SPK.angka(topInfo.kuota, 2) + ' GB' : '-'}</b></div>
        <div class="win-stat"><small>Masa aktif</small><b>${topInfo.masaAktif !== null ? SPK.angka(topInfo.masaAktif, 0) + ' hari' : '-'}</b></div>
        <div class="win-stat"><small>Sinyal</small><b>${topInfo.jaringan !== null ? SPK.angka(topInfo.jaringan, 1) + '/10' : '-'}</b></div>
      </div>
      <div class="win-score">
        <b>${SPK.f(top.v)}</b>
        <small>Skor SAW</small>
      </div>`;

    const maxV = Math.max(...daftar.map(o => o.v), 1);
    tbody.innerHTML = daftar.map(o => {
      const info = ambilNilaiKriteria(res, o.i);
      const tags = ambilTag(o.a.id);
      const subKuota = [];
      if (info.masaAktif !== null) subKuota.push(`${SPK.angka(info.masaAktif, 0)} hari`);
      if (info.jaringan !== null) subKuota.push(`sinyal ${SPK.angka(info.jaringan, 1)}/10`);
      info.ekstra.forEach(e => subKuota.push(`${e.k.nama.split('(')[0].trim()} ${SPK.fmtVal(e.k, e.val)}`));
      const barPct = Math.max(0, Math.min(100, (o.v / maxV) * 100));

      return `
        <tr data-flip-id="${SPK.esc(o.a.id)}" class="${o.peringkat === 1 ? 'row1' : ''}">
          <td><span class="rank-pill">${o.peringkat}</span></td>
          <td>
            <div class="land-pkg">
              <b>${SPK.esc(o.a.nama)}</b>
              <div class="pkg-badges">
                <span class="prov-badge prov-${SPK.slugOp(o.a.operator)}">${SPK.esc(o.a.operator || '-')}</span>
                ${o.a.milikSaya ? '<span class="tag-chip">Paket Saya</span>' : ''}
                ${tags.length ? `<span class="pkg-meta">${tags.map(t => SPK.esc(t)).join(', ')}</span>` : ''}
              </div>
            </div>
          </td>
          <td class="r">
            <b>${info.harga !== null ? 'Rp ' + SPK.angka(info.harga, 0) : '-'}</b>
            <small>${info.hargaPerGb !== null ? 'Rp ' + SPK.angka(info.hargaPerGb, 0) + ' / GB' : ''}</small>
          </td>
          <td class="r">
            <b>${info.kuota !== null ? SPK.angka(info.kuota, 2) + ' GB' : '-'}</b>
            <small>${SPK.esc(subKuota.join(', '))}</small>
          </td>
          <td class="r">
            <div class="saw-cell">
              <b>${SPK.f(o.v)}</b>
              <span class="saw-bar"><i style="width:${barPct.toFixed(1)}%"></i></span>
            </div>
          </td>
        </tr>`;
    }).join('');

    SPKMotion.playFlip(tbody, prevRects);
  }

  function ambilPengaturan() {
    const skor = {};
    document.querySelectorAll('.skor-sel').forEach(sel => { skor['k' + sel.dataset.kid] = Number(sel.value); });
    return { mode, preset, skor, maxHarga: document.getElementById('max-harga').value, paketSaya };
  }
  SPK.ambilPengaturan = ambilPengaturan; // dibaca chat.js setiap kali pertanyaan dikirim

  async function hitung(daftarPaketSaya) {
    const pengaturan = ambilPengaturan();
    if (Array.isArray(daftarPaketSaya)) pengaturan.paketSaya = daftarPaketSaya;
    try {
      hasilTerakhir = await SPK.api('/api/rekomendasi', {
        method: 'POST',
        body: pengaturan
      });
      // Bobot standar tidak punya skor 1-5, jadi posisi gesernya diturunkan dari bobot aslinya
      const { W } = hasilTerakhir.h;
      const standar = mode === 'preset' && preset === 'standar';
      hasilTerakhir.kriteria.forEach((k, j) => {
        const sel = document.getElementById('skor-' + k.id);
        if (!sel) return;
        if (mode === 'preset') {
          sel.value = standar ? Math.max(1, Math.round(W[j] / Math.max(...W) * 5)) : hasilTerakhir.skorAktif[j];
        }
        document.getElementById('persen-' + k.id).textContent = SPK.angka(W[j] * 100, 0) + '%';
      });
      isiFilterProvider(hasilTerakhir.h.urut);
      renderHasilKanan();
      return true;
    } catch (e) {
      SPK.tampilPesan('pesan-box', e.message, 'bad');
      return false;
    }
  }

  function angkaInput(id) {
    const raw = String(document.getElementById(id).value || '').trim().replace(',', '.');
    return raw ? Number(raw) : NaN;
  }

  document.getElementById('btn-tambah-paket').addEventListener('click', async () => {
    SPK.tampilPesan('pesan-box', '');
    if (paketSaya.length >= MAX_PAKET_SAYA) {
      SPK.tampilPesan('pesan-box', 'Maksimal 5 paket pribadi. Hapus salah satu paket terlebih dahulu.', 'bad');
      return;
    }
    const nama = String(document.getElementById('ps-nama').value || '').trim();
    const operator = String(document.getElementById('ps-operator').value || '').trim();
    const harga = angkaInput('ps-harga');
    const kuota = angkaInput('ps-kuota');
    const masaAktif = angkaInput('ps-masa');
    const jangkauan = angkaInput('ps-jangkauan');

    if (nama.length < 3 || nama.length > 80) {
      SPK.tampilPesan('pesan-box', 'Nama paket harus 3–80 karakter.', 'bad');
      return;
    }
    if (operator.length < 2 || operator.length > 30) {
      SPK.tampilPesan('pesan-box', 'Nama provider harus 2–30 karakter.', 'bad');
      return;
    }
    if (!Number.isFinite(harga) || harga <= 0 || harga > 10000000) {
      SPK.tampilPesan('pesan-box', 'Harga harus antara Rp 1–Rp 10.000.000.', 'bad');
      return;
    }
    if (!Number.isFinite(kuota) || kuota <= 0 || kuota > 10000) {
      SPK.tampilPesan('pesan-box', 'Kuota harus antara 0,1–10.000 GB.', 'bad');
      return;
    }
    if (!Number.isInteger(masaAktif) || masaAktif < 1 || masaAktif > 365) {
      SPK.tampilPesan('pesan-box', 'Masa aktif harus bilangan bulat 1–365 hari.', 'bad');
      return;
    }
    if (!Number.isFinite(jangkauan) || jangkauan < 0 || jangkauan > 10) {
      SPK.tampilPesan('pesan-box', 'Skor jangkauan harus antara 0–10.', 'bad');
      return;
    }

    const kandidat = [
      ...paketSaya,
      { id: 'p' + Date.now(), nama, operator, harga, kuota, masaAktif, jangkauan }
    ];
    const ok = await hitung(kandidat);
    if (!ok) return;

    paketSaya = kandidat;
    simpanPaketSaya();
    renderPaketSaya();
    ['ps-nama', 'ps-operator', 'ps-harga', 'ps-kuota', 'ps-masa', 'ps-jangkauan'].forEach(id => {
      document.getElementById(id).value = '';
    });
  });

  document.getElementById('form-rek').addEventListener('submit', ev => ev.preventDefault());

  document.getElementById('max-harga').addEventListener('change', () => hitung());
  document.getElementById('filter-provider').addEventListener('change', renderHasilKanan);

  document.getElementById('btn-detail-saw').addEventListener('click', () => {
    if (!hasilTerakhir) return;
    document.getElementById('modal-saw-body').innerHTML =
      SPK.renderSawDetailHtml(hasilTerakhir.kriteria, hasilTerakhir.alternatif, hasilTerakhir.h);
    SPK.bukaModal('modal-saw');
  });

  (async () => {
    try {
      const init = await SPK.api('/api/rekomendasi/init');
      SPK.renderTopbar('/rekomendasi', init.user);
      presets = init.presets;
      kriteria = init.kriteria;
      renderPresets();
      renderBobotInputs();
      renderPaketSaya();
      await hitung();
    } catch (e) {
      const winnerEl = document.getElementById('winner-box');
      if (winnerEl) winnerEl.style.display = 'none';
      SPK.tampilPesan('pesan-box', e.message, 'bad');
    }
  })();
})();
