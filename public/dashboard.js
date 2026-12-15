// Logika Dashboard Admin Tabbed Workspace + Modal CRUD + Modal Detail SAW
(() => {
  let tabAktif = 'kriteria';
  let ringkasan = null;

  SPK.initModals();

  function setTab(nama) {
    tabAktif = nama;
    document.querySelectorAll('.tab').forEach(t => {
      const aktif = t.dataset.tab === nama;
      t.classList.toggle('on', aktif);
      t.setAttribute('aria-selected', aktif ? 'true' : 'false');
    });
    renderTabBody();
  }

  function renderHeaderStats() {
    const { d, h } = ringkasan;
    const bobotBad = d.kriteria.length && Math.abs(h.totalBobot - 1) > 0.0001;
    document.getElementById('stat-strip').innerHTML =
      `${d.alternatif.length} paket dinilai dengan ${d.kriteria.length} kriteria, total bobot <b class="${bobotBad ? 'badtxt' : ''}">${SPK.fb(h.totalBobot)}${bobotBad ? ' (harus 1)' : ''}</b>.`
      + (h.urut.length ? ` Peringkat 1: <b>${SPK.esc(h.urut[0].a.nama)}</b>, skor ${SPK.f(h.urut[0].v)}.` : '');
  }

  function renderTabBody() {
    const body = document.getElementById('tab-body');
    const { d, h } = ringkasan;

    if (tabAktif === 'kriteria') {
      const bobotBad = d.kriteria.length && Math.abs(h.totalBobot - 1) > 0.0001;
      body.innerHTML = `
        <div class="toolbar tab-toolbar">
          <div class="toolbar-left">
            <button type="button" id="btn-add-krit" class="btn sm">Tambah Kriteria</button>
            ${bobotBad ? '<button type="button" id="btn-norm" class="btn sm sec">Normalisasi Bobot ke 1</button>' : ''}
          </div>
          <span class="panel-meta">Total Bobot: <b class="${bobotBad ? 'badtxt' : ''}">${SPK.fb(h.totalBobot)}</b></span>
        </div>
        <div class="scroll"><table>
          <tr><th>Kode</th><th>Nama Kriteria</th><th>Jenis</th><th class="r">Bobot</th><th>Rumus</th><th class="act">Aksi</th></tr>
          ${d.kriteria.length
            ? d.kriteria.map(k => `
              <tr>
                <td><b>${SPK.esc(k.kode)}</b></td>
                <td>${SPK.esc(k.nama)}</td>
                <td><span class="jenis-badge ${k.jenis === 'cost' ? 'cost' : 'benefit'}">${k.jenis === 'cost' ? 'Cost' : 'Benefit'}</span></td>
                <td class="r">${SPK.fb(k.bobot)}</td>
                <td>${SPK.esc(k.rumus || '-')}</td>
                <td class="act">
                  <button type="button" class="btn sm link btn-edit-krit" data-id="${k.id}">Edit</button>
                  <button type="button" class="btn sm danger btn-del-krit" data-id="${k.id}">Hapus</button>
                </td>
              </tr>`).join('')
            : '<tr><td colspan="6" class="empty">Belum ada kriteria. Klik Tambah Kriteria untuk memulai.</td></tr>'}
        </table></div>`;

      document.getElementById('btn-add-krit').addEventListener('click', () => bukaModalKriteria(null));
      const btnNorm = document.getElementById('btn-norm');
      if (btnNorm) {
        btnNorm.addEventListener('click', async () => {
          try {
            const res = await SPK.api('/api/admin/kriteria/normalisasi-bobot', { method: 'POST' });
            SPK.tampilPesan('pesan-box', res.message, 'ok');
            await muat();
          } catch (e) { SPK.tampilPesan('pesan-box', e.message, 'bad'); }
        });
      }
      body.querySelectorAll('.btn-edit-krit').forEach(b => b.addEventListener('click', () => {
        bukaModalKriteria(d.kriteria.find(k => k.id === Number(b.dataset.id)));
      }));
      body.querySelectorAll('.btn-del-krit').forEach(b => b.addEventListener('click', async () => {
        if (!confirm('Hapus kriteria ini beserta nilai penilaiannya?')) return;
        try {
          const res = await SPK.api('/api/admin/kriteria/' + b.dataset.id, { method: 'DELETE' });
          SPK.tampilPesan('pesan-box', res.message, 'ok');
          await muat();
        } catch (e) { SPK.tampilPesan('pesan-box', e.message, 'bad'); }
      }));
      return;
    }

    if (tabAktif === 'alternatif') {
      body.innerHTML = `
        <div class="toolbar tab-toolbar">
          <div class="toolbar-left">
            <button type="button" id="btn-add-alt" class="btn sm">Tambah Paket</button>
          </div>
          <span class="panel-meta">${d.alternatif.length} paket terdaftar</span>
        </div>
        <div class="scroll sticky-col"><table>
          <tr><th>Kode</th><th>Nama Paket</th><th>Provider</th><th class="act">Aksi</th></tr>
          ${d.alternatif.length
            ? d.alternatif.map(a => `
              <tr>
                <td><b>${SPK.esc(a.kode)}</b></td>
                <td>${SPK.esc(a.nama)}</td>
                <td><span class="prov-badge prov-${SPK.esc(SPK.slugOp(a.operator))}">${SPK.esc(a.operator || '-')}</span></td>
                <td class="act">
                  <button type="button" class="btn sm link btn-edit-alt" data-id="${a.id}">Edit</button>
                  <button type="button" class="btn sm danger btn-del-alt" data-id="${a.id}">Hapus</button>
                </td>
              </tr>`).join('')
            : '<tr><td colspan="4" class="empty">Belum ada paket alternatif. Klik Tambah Paket untuk menambahkan data.</td></tr>'}
        </table></div>`;

      document.getElementById('btn-add-alt').addEventListener('click', () => bukaModalAlt(null));
      body.querySelectorAll('.btn-edit-alt').forEach(b => b.addEventListener('click', () => {
        bukaModalAlt(d.alternatif.find(a => a.id === Number(b.dataset.id)));
      }));
      body.querySelectorAll('.btn-del-alt').forEach(b => b.addEventListener('click', async () => {
        if (!confirm('Hapus paket ini beserta nilainya?')) return;
        try {
          const res = await SPK.api('/api/admin/alternatif/' + b.dataset.id, { method: 'DELETE' });
          SPK.tampilPesan('pesan-box', res.message, 'ok');
          await muat();
        } catch (e) { SPK.tampilPesan('pesan-box', e.message, 'bad'); }
      }));
      return;
    }

    // Tab: Matriks Penilaian
    if (!d.alternatif.length || !d.kriteria.length) {
      body.innerHTML = '<p class="empty">Tambahkan minimal 1 paket dan 1 kriteria terlebih dahulu.</p>';
      return;
    }
    body.innerHTML = `
      <form id="form-matriks">
        <div class="toolbar">
          <div class="toolbar-left">
            <button type="submit" class="btn sm">Simpan Matriks Penilaian</button>
            ${h.belumDinilai.length ? `<span class="badtxt">${h.belumDinilai.length} sel kosong (dihitung 0)</span>` : ''}
          </div>
          <span class="panel-meta">Kolom ber-rumus otomatis</span>
        </div>
        <div class="scroll sticky-col"><table>
          <tr><th>Paket</th>${d.kriteria.map(k => `<th class="r">${SPK.esc(k.kode)}<small>${SPK.esc(k.nama)}</small></th>`).join('')}</tr>
          ${d.alternatif.map((a, i) => `
            <tr>
              <td><b>${SPK.esc(a.kode)}</b> ${SPK.esc(a.nama)}<small>${SPK.esc(a.operator)}</small></td>
              ${d.kriteria.map((k, j) => k.rumus
                ? `<td class="r calc">${SPK.angka(h.X[i][j], 2)}</td>`
                : `<td class="r"><input class="s num nilai-in" data-aid="${a.id}" data-kid="${k.id}" value="${SPK.esc((d.nilai[a.id] || {})[k.id] ?? '')}" inputmode="decimal" aria-label="Nilai ${SPK.esc(a.nama)} untuk ${SPK.esc(k.nama)}"></td>`
              ).join('')}
            </tr>`).join('')}
        </table></div>
      </form>`;

    document.getElementById('form-matriks').addEventListener('submit', async ev => {
      ev.preventDefault();
      const entri = [...body.querySelectorAll('.nilai-in')].map(el => ({
        alternatif_id: Number(el.dataset.aid),
        kriteria_id: Number(el.dataset.kid),
        nilai: el.value
      }));
      try {
        const res = await SPK.api('/api/admin/penilaian', { method: 'POST', body: { entri } });
        SPK.tampilPesan('pesan-box', res.message, 'ok');
        await muat();
      } catch (e) { SPK.tampilPesan('pesan-box', e.message, 'bad'); }
    });
  }

  function bukaModalKriteria(k) {
    const f = document.getElementById('form-krit');
    document.getElementById('modal-krit-title').textContent = k ? 'Edit Kriteria' : 'Tambah Kriteria';
    f.id.value = k ? k.id : '';
    f.kode.value = k ? k.kode : '';
    f.nama.value = k ? k.nama : '';
    f.jenis.value = k ? k.jenis : 'benefit';
    f.bobot.value = k ? SPK.fb(k.bobot) : '';
    f.rumus.value = k && k.rumus ? k.rumus : '';
    SPK.bukaModal('modal-krit');
  }

  function bukaModalAlt(a) {
    const f = document.getElementById('form-alt');
    document.getElementById('modal-alt-title').textContent = a ? 'Edit Paket Internet' : 'Tambah Paket Internet';
    f.id.value = a ? a.id : '';
    f.kode.value = a ? a.kode : '';
    f.nama.value = a ? a.nama : '';
    f.operator.value = a ? a.operator : '';
    SPK.bukaModal('modal-alt');
  }

  document.getElementById('form-krit').addEventListener('submit', async ev => {
    ev.preventDefault();
    const f = ev.target;
    const body = {
      kode: f.kode.value, nama: f.nama.value, jenis: f.jenis.value, bobot: f.bobot.value, rumus: f.rumus.value
    };
    try {
      const res = f.id.value
        ? await SPK.api('/api/admin/kriteria/' + f.id.value, { method: 'PUT', body })
        : await SPK.api('/api/admin/kriteria', { method: 'POST', body });
      SPK.tutupModal('modal-krit');
      SPK.tampilPesan('pesan-box', res.message, 'ok');
      await muat();
    } catch (e) { SPK.tampilPesan('pesan-box', e.message, 'bad'); }
  });

  document.getElementById('form-alt').addEventListener('submit', async ev => {
    ev.preventDefault();
    const f = ev.target;
    const body = { kode: f.kode.value, nama: f.nama.value, operator: f.operator.value };
    try {
      const res = f.id.value
        ? await SPK.api('/api/admin/alternatif/' + f.id.value, { method: 'PUT', body })
        : await SPK.api('/api/admin/alternatif', { method: 'POST', body });
      SPK.tutupModal('modal-alt');
      SPK.tampilPesan('pesan-box', res.message, 'ok');
      await muat();
    } catch (e) { SPK.tampilPesan('pesan-box', e.message, 'bad'); }
  });

  document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => setTab(t.dataset.tab)));

  document.getElementById('btn-detail-saw').addEventListener('click', () => {
    if (!ringkasan) return;
    document.getElementById('modal-saw-body').innerHTML =
      SPK.renderSawDetailHtml(ringkasan.d.kriteria, ringkasan.d.alternatif, ringkasan.h);
    SPK.bukaModal('modal-saw');
  });

  async function muat() {
    ringkasan = await SPK.api('/api/admin/ringkasan');
    SPK.renderTopbar('/dashboard', ringkasan.user);
    renderHeaderStats();
    renderTabBody();
  }

  muat().catch(e => SPK.tampilPesan('pesan-box', e.message, 'bad'));
})();
