// Logika Landing Page (public/index.html)
(() => {
  const $ = id => document.getElementById(id);
  const tbody = $('rank-body');
  const provTabs = $('prov-tabs');
  let peringkat = [];
  let provAktif = '';

  const cariNilai = (p, key) => (p.nilai.find(x => x.nama.toLowerCase().includes(key)) || {}).val;
  const provClass = op => 'prov-' + SPK.slugOp(op);

  // Label batang hanya operator dan kuota. Nama lengkap dan harga muncul di baris keterangan
  // di bawah grafik, supaya tidak ada tooltip yang menutupi batang lain.
  function renderBars() {
    const teratas = peringkat.slice(0, 10);
    if (!teratas.length) {
      $('bars').innerHTML = '<li class="bars-msg">Belum ada paket untuk dibandingkan.</li>';
      return;
    }
    const maks = teratas[0].v || 1;
    const rincian = p => {
      const harga = cariNilai(p, 'harga');
      return `${p.nama} (${p.operator || '-'})${harga !== undefined ? ', Rp ' + SPK.angka(harga, 0) : ''}, skor ${SPK.f(p.v)}`;
    };
    $('bars').innerHTML = teratas.map((p, i) => {
      const kuota = cariNilai(p, 'kuota');
      const label = p.operator && kuota !== undefined ? `${p.operator} ${SPK.angka(kuota, 1)} GB` : p.nama;
      return `
        <li tabindex="0" data-i="${i}" aria-label="Peringkat ${p.peringkat}: ${SPK.esc(rincian(p))}">
          <span class="bar-nm">${SPK.esc(label)}</span>
          <span class="bar-isi"><i style="width:${(p.v / maks * 100).toFixed(1)}%"></i></span>
          <span class="bar-v">${SPK.f(p.v)}</span>
        </li>`;
    }).join('');

    const awal = 'Makin tinggi skornya, makin baik. Sentuh atau arahkan kursor ke batang untuk nama lengkap dan harga.';
    const ket = $('bars-ket');
    const tunjuk = ev => {
      const li = ev.target.closest('li');
      if (li) ket.textContent = rincian(teratas[li.dataset.i]);
    };
    const lepas = () => { ket.textContent = awal; };
    ket.textContent = awal;
    Object.assign($('bars'), { onpointerover: tunjuk, onclick: tunjuk, onpointerleave: lepas });
    $('bars').addEventListener('focusin', tunjuk);
    $('bars').addEventListener('focusout', lepas);
  }

  function renderTabel() {
    const daftar = provAktif ? peringkat.filter(p => p.operator === provAktif) : peringkat;
    if (!daftar.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty">Belum ada paket untuk ditampilkan.</td></tr>';
      return;
    }
    tbody.innerHTML = daftar.map(p => {
      const harga = cariNilai(p, 'harga');
      const kuota = cariNilai(p, 'kuota');
      const perGb = harga !== undefined && kuota ? harga / kuota : null;
      return `
        <tr class="${p.peringkat === 1 ? 'row1' : ''}">
          <td><span class="rank-pill">${p.peringkat}</span></td>
          <td>
            <div class="land-pkg">
              <b>${SPK.esc(p.nama)}</b>
              <span class="prov-badge ${provClass(p.operator)}">${SPK.esc(p.operator || '-')}</span>
            </div>
          </td>
          <td class="r">${harga !== undefined ? 'Rp ' + SPK.angka(harga, 0) : '-'}</td>
          <td class="r">${kuota !== undefined ? SPK.angka(kuota, 2) + ' GB' : '-'}</td>
          <td class="r">${perGb !== null ? 'Rp ' + SPK.angka(perGb, 0) : '-'}</td>
          <td class="r">
            <div class="saw-cell">
              <b>${SPK.f(p.v)}</b>
              <span class="saw-bar"><i style="width:${Math.min(100, p.v * 100).toFixed(1)}%"></i></span>
            </div>
          </td>
        </tr>`;
    }).join('');
    SPKMotion.animateBars(tbody);
  }

  function renderProvTabs() {
    const operator = [...new Set(peringkat.map(p => p.operator).filter(Boolean))].sort();
    provTabs.innerHTML = ['', ...operator].map(p => `
      <button type="button" class="prov-tab ${provAktif === p ? 'on' : ''}" aria-pressed="${provAktif === p}" data-prov="${SPK.esc(p)}">${p ? SPK.esc(p) : 'Semua'}</button>`).join('');
  }

  provTabs.addEventListener('click', ev => {
    const btn = ev.target.closest('.prov-tab');
    if (!btn) return;
    provAktif = btn.dataset.prov;
    provTabs.querySelectorAll('.prov-tab').forEach(b => {
      b.classList.toggle('on', b === btn);
      b.setAttribute('aria-pressed', b === btn);
    });
    renderTabel();
  });

  function renderBobot(kriteria) {
    $('weight-box').innerHTML = kriteria.length
      ? `<div class="weight-bar">${kriteria.map(k => `
          <div class="weight-seg" style="flex:${Math.max(0, Number(k.bobot))} 1 0">
            <b>${SPK.angka(k.bobot * 100, 1)}%</b>${SPK.esc(k.kode)}
            <span>${SPK.esc(k.nama.split('(')[0].trim())}</span>
          </div>`).join('')}</div>`
      : '<p class="empty">Belum ada kriteria.</p>';
  }

  function renderSawStepsTable(kriteria) {
    const stepsBody = $('saw-steps-body');
    if (!peringkat.length || !kriteria.length) {
      stepsBody.innerHTML = '<tr><td colspan="4" class="empty">Belum ada data paket dan kriteria untuk dihitung.</td></tr>';
      return;
    }
    const top = peringkat[0];
    const bottom = peringkat[peringkat.length - 1];
    $('saw-contoh').textContent = `Contoh hitungan: ${top.nama} (${top.operator}), peringkat 1`;

    const rincian = kriteria.map((k, idx) => {
      const vals = peringkat.map(p => Number((p.nilai[idx] || {}).val) || 0);
      const positif = vals.filter(v => v > 0);
      const x = vals[0];
      const ekstrem = k.jenis === 'cost' ? (positif.length ? Math.min(...positif) : 0) : Math.max(...vals);
      const r = k.jenis === 'cost' ? (x > 0 ? ekstrem / x : 0) : (ekstrem > 0 ? x / ekstrem : 0);
      const pembagian = k.jenis === 'cost' ? [ekstrem, x] : [x, ekstrem];
      return { kode: SPK.esc(k.kode), bobot: k.bobot, r, y: r * Number(k.bobot), pembagian: pembagian.map(n => SPK.angka(n, 2)).join(' / ') };
    });
    const baris = fn => rincian.map(fn).join('<br>');

    stepsBody.innerHTML = `
      <tr>
        <td><b>1. Samakan skala</b></td>
        <td>Benefit: r = x / maks<br>Cost: r = min / x</td>
        <td class="r">${baris(x => `${x.kode}: ${x.pembagian}`)}</td>
        <td class="r">${baris(x => `<b>${SPK.f(x.r)}</b>`)}</td>
      </tr>
      <tr>
        <td><b>2. Kalikan bobot</b></td>
        <td>y = r &times; w</td>
        <td class="r">${baris(x => `${x.kode}: ${SPK.f(x.r)} &times; ${SPK.fb(x.bobot)}`)}</td>
        <td class="r">${baris(x => `<b>${SPK.f(x.y)}</b>`)}</td>
      </tr>
      <tr>
        <td><b>3. Jumlahkan</b></td>
        <td>V = jumlah semua y</td>
        <td class="r">${rincian.map(x => SPK.f(x.y)).join(' + ')}</td>
        <td class="r"><b>${SPK.f(rincian.reduce((s, x) => s + x.y, 0))}</b></td>
      </tr>
      <tr>
        <td><b>4. Urutkan</b></td>
        <td>V terbesar di atas</td>
        <td class="r">${peringkat.length} paket, ${SPK.f(bottom.v)} sampai ${SPK.f(top.v)}</td>
        <td class="r"><b>Peringkat 1</b></td>
      </tr>`;
  }

  // Tiga tampilan (Beranda, Katalog, Metode SAW) dipilih lewat hash URL
  const nav = $('land-nav');
  const toggle = $('nav-toggle');

  function aturMenu(buka) {
    nav.classList.toggle('open', buka);
    toggle.setAttribute('aria-expanded', buka);
  }

  function tampilkanView() {
    const view = { '#katalog': 'katalog', '#tentang-saw': 'saw' }[location.hash.toLowerCase()] || 'beranda';
    document.body.dataset.view = view;
    nav.querySelectorAll('a[data-nav]').forEach(a => {
      const on = a.dataset.nav === view;
      a.classList.toggle('is-active', on);
      if (on) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    aturMenu(false);
    if (view === 'katalog') SPKMotion.animateBars(tbody);
    window.scrollTo(0, 0);
  }

  toggle.addEventListener('click', () => aturMenu(!nav.classList.contains('open')));
  nav.addEventListener('click', ev => { if (ev.target.closest('a[data-nav]')) aturMenu(false); });
  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && nav.classList.contains('open')) {
      aturMenu(false);
      toggle.focus();
    }
  });
  window.addEventListener('hashchange', tampilkanView);
  tampilkanView();

  function renderUser(user) {
    if (!user) return;
    $('land-cta').href = '/rekomendasi';
    $('nav-auth').innerHTML = `
      <a href="${user.role === 'admin' ? '/dashboard' : '/rekomendasi'}">${user.role === 'admin' ? 'Dashboard' : 'Rekomendasi'}</a>
      <button type="button" class="nav-btn" id="btn-logout">Keluar</button>`;
    $('btn-logout').addEventListener('click', SPK.logout);
  }

  (async () => {
    try {
      const data = await SPK.api('/api/landing');
      peringkat = data.peringkat || [];
      renderUser(data.user);
      renderBars();
      renderProvTabs();
      renderTabel();
      renderBobot(data.kriteria);
      renderSawStepsTable(data.kriteria);
    } catch (e) {
      const pesan = SPK.esc(e.message);
      $('bars').innerHTML = `<li class="bars-msg">${pesan}</li>`;
      tbody.innerHTML = `<tr><td colspan="6" class="empty">${pesan}</td></tr>`;
      $('saw-steps-body').innerHTML = `<tr><td colspan="4" class="empty">${pesan}</td></tr>`;
      SPK.api('/api/me').then(d => renderUser(d.user)).catch(() => { });
    }
  })();
})();
