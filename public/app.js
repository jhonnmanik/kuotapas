// Helper bersama (fetch API, format angka tabular, navigasi, modal, tabel SAW)
window.SPK = (() => {
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  const f = (n, d = 4) => Number(n).toFixed(d);
  const fb = n => Number(Number(n).toFixed(4)).toString();
  const angka = (n, d = 2) => Number(n).toLocaleString('id-ID', { maximumFractionDigits: d });

  function fmtVal(k, val) {
    const nm = String(k.nama || '').toLowerCase();
    const n = Number(val) || 0;
    if (nm.includes('harga per gb')) return 'Rp ' + angka(n, 0);
    if (nm.includes('harga')) return 'Rp ' + angka(n, 0);
    if (nm.includes('kuota')) return angka(n, 2) + ' GB';
    if (nm.includes('masa aktif')) return angka(n, 0) + ' hari';
    if (nm.includes('kecepatan') || nm.includes('speed')) return angka(n, 2) + ' Mbps';
    if (nm.includes('jangkauan') || nm.includes('sinyal')) return angka(n, 1) + '/10';
    return angka(n, 2);
  }

  async function api(url, opts = {}) {
    const cfg = { ...opts };
    if (cfg.body && typeof cfg.body === 'object') {
      cfg.body = JSON.stringify(cfg.body);
      cfg.headers = { 'Content-Type': 'application/json', ...(cfg.headers || {}) };
    }
    const res = await fetch(url, cfg);
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && !url.startsWith('/api/login') && !url.startsWith('/api/register')) {
      location.href = '/login';
      throw new Error('Silakan login terlebih dahulu.');
    }
    if (res.status === 403) {
      location.href = '/rekomendasi';
      throw new Error('Akses khusus admin.');
    }
    if (!res.ok || data.ok === false) {
      throw new Error(data.error || 'Terjadi kesalahan pada server.');
    }
    return data;
  }

  async function logout() {
    await api('/api/logout', { method: 'POST' });
    location.href = '/';
  }

  function tampilPesan(id, teks, tipe = 'ok') {
    const el = document.getElementById(id);
    if (!el) return;
    el.innerHTML = teks ? `<p class="note ${esc(tipe)}">${esc(teks)}</p>` : '';
  }

  function slugOp(op) {
    return String(op || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function renderTopbar(aktif, user) {
    const el = document.getElementById('topbar');
    if (!el) return;
    const admin = user && user.role === 'admin';
    let menu;
    if (!user) menu = [['/', 'Beranda'], ['/login', 'Masuk'], ['/register', 'Daftar']];
    else if (aktif === '/rekomendasi') menu = [['/', 'Beranda'], ['/rekomendasi', 'Rekomendasi'], ...(admin ? [['/dashboard', 'Panel admin']] : [])];
    else {
      menu = [
        ['/dashboard', 'Dashboard'], ['/alternatif', 'Paket'], ['/kriteria', 'Kriteria'],
        ['/penilaian', 'Penilaian'], ['/hasil', 'Hasil SAW'], ['/rekomendasi', 'Mode user']
      ];
    }
    el.innerHTML = `
      <div class="topbar-in">
        <a href="/" class="brand">KuotaPas</a>
        <nav class="top-act" aria-label="Navigasi aplikasi">
          ${menu.map(([url, label]) => `<a href="${url}" ${aktif === url ? 'class="is-active" aria-current="page"' : ''}>${label}</a>`).join('')}
          ${user ? `<span class="user-tag">${esc(user.email)}</span><button type="button" id="btn-logout" class="nav-btn">Keluar</button>` : ''}
        </nav>
      </div>`;
    const btn = document.getElementById('btn-logout');
    if (btn) btn.addEventListener('click', logout);
  }

  function renderSawDetailHtml(kriteria, alternatif, h) {
    if (!alternatif.length || !kriteria.length) {
      return '<p class="empty">Data belum lengkap untuk menghitung SAW.</p>';
    }
    const wArr = h.W || kriteria.map(k => k.bobot);
    const colExtrema = kriteria.map((k, j) => {
      const vals = alternatif.map((_, i) => Number(h.X[i][j]) || 0);
      if (k.jenis === 'cost') {
        const pos = vals.filter(v => v > 0);
        return pos.length ? Math.min(...pos) : Math.min(...vals);
      }
      return Math.max(...vals);
    });
    const isSame = (a, b) => Math.abs(Number(a) - Number(b)) < 1e-9;

    return `
      <h4>1. Matriks Keputusan (X)</h4>
      <div class="scroll sticky-col"><table>
        <tr><th>Paket</th>${kriteria.map((k, j) => `<th class="r">${esc(k.kode)}<small>${esc(k.jenis)} (w=${fb(wArr[j])})</small></th>`).join('')}</tr>
        ${alternatif.map((a, i) => `<tr><td><b>${esc(a.kode)}</b> ${esc(a.nama)}</td>${h.X[i].map((x, j) => {
          const ext = isSame(x, colExtrema[j]);
          const tag = kriteria[j].jenis === 'cost' ? 'Min' : 'Maks';
          return `<td class="r ${ext ? 'cell-ext' : ''}" ${ext ? `title="Nilai ${tag} kolom ${esc(kriteria[j].kode)}"` : ''}>${angka(x, 2)}${ext ? `<small>${tag}</small>` : ''}</td>`;
        }).join('')}</tr>`).join('')}
      </table></div>

      <h4>2. Matriks Normalisasi (R)</h4>
      <div class="scroll sticky-col"><table>
        <tr><th>Paket</th>${kriteria.map(k => `<th class="r">${esc(k.kode)}</th>`).join('')}</tr>
        <tr><td><i>Pembagi (${kriteria.map(k => k.jenis === 'cost' ? 'min' : 'maks').join('/')})</i></td>${h.ekstrem.map(x => `<td class="r"><i>${angka(x, 2)}</i></td>`).join('')}</tr>
        ${alternatif.map((a, i) => `<tr><td><b>${esc(a.kode)}</b> ${esc(a.nama)}</td>${h.R[i].map(x => {
          const best = Math.abs(Number(x) - 1) < 1e-4;
          return `<td class="r ${best ? 'cell-ext' : ''}">${f(x)}</td>`;
        }).join('')}</tr>`).join('')}
      </table></div>

      <h4>3. Nilai Preferensi (V) &amp; Peringkat</h4>
      <div class="scroll sticky-col"><table>
        <tr><th>No.</th><th>Paket</th>${kriteria.map(k => `<th class="r">R&times;W ${esc(k.kode)}</th>`).join('')}<th class="r">Nilai Akhir (V)</th></tr>
        ${h.urut.map(o => `
          <tr class="${o.peringkat === 1 ? 'row1' : ''}">
            <td><span class="rank-pill">${o.peringkat}</span></td>
            <td><b>${esc(o.a.kode)}</b> ${esc(o.a.nama)}</td>
            ${h.Y[o.i].map(y => `<td class="r">${f(y)}</td>`).join('')}
            <td class="r"><b>${f(o.v)}</b></td>
          </tr>`).join('')}
      </table></div>`;
  }

  function initModals() {
    document.querySelectorAll('.modal-bg').forEach(bg => {
      bg.addEventListener('click', ev => { if (ev.target === bg) bg.classList.remove('open'); });
    });
    document.querySelectorAll('[data-close]').forEach(btn => {
      btn.addEventListener('click', () => tutupModal(btn.dataset.close));
    });
    document.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') document.querySelectorAll('.modal-bg.open').forEach(m => m.classList.remove('open'));
    });
  }

  function bukaModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('open');
  }

  function tutupModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('open');
  }

  return {
    esc, f, fb, angka, fmtVal, slugOp, api, logout, tampilPesan,
    renderTopbar, renderSawDetailHtml,
    initModals, bukaModal, tutupModal
  };
})();
