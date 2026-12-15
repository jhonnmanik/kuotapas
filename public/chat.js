// Widget chatbot (Beranda dan Rekomendasi). Riwayat hanya disimpan selama halaman terbuka.
(() => {
  const CONTOH = ['Paket mana yang terbaik?', 'Paket di bawah 100 ribu', 'Bagaimana cara hitung SAW?'];
  const riwayat = [];
  let sibuk = false;
  let pengaturanLama = null;

  const root = document.createElement('div');
  root.className = 'chat noprint';
  root.innerHTML = `
    <section class="chat-panel" id="chat-panel" role="dialog" aria-labelledby="chat-title" hidden>
      <div class="modal-head">
        <h2 id="chat-title">Tanya KuotaPas</h2>
        <button type="button" class="modal-close" aria-label="Tutup chat">&times;</button>
      </div>
      <div class="chat-log" role="log" aria-live="polite" tabindex="0" aria-label="Percakapan"></div>
      <form class="chat-form">
        <input type="text" maxlength="500" autocomplete="off" placeholder="Tulis pertanyaan" aria-label="Pertanyaan untuk chatbot" required>
        <button type="submit" class="btn">Kirim</button>
      </form>
      <p class="chat-hint">Penjelasan bisa keliru. Jangan kirim data pribadi.</p>
    </section>
    <button type="button" class="chat-toggle" aria-expanded="false" aria-controls="chat-panel" aria-label="Tanya Chatbot" title="Tanya Chatbot">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h16v12H11l-5 4v-4H4z"/></svg>
    </button>`;
  document.body.appendChild(root);

  const panel = root.querySelector('.chat-panel');
  const toggle = root.querySelector('.chat-toggle');
  const log = root.querySelector('.chat-log');
  const form = root.querySelector('.chat-form');
  const input = form.querySelector('input');
  const kirimBtn = form.querySelector('button');

  function tambahPesan(teks, jenis) {
    const el = document.createElement('p');
    el.className = 'chat-msg ' + jenis;
    el.textContent = teks;
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
    return el;
  }

  function aturBuka(buka) {
    panel.hidden = !buka;
    toggle.hidden = buka;
    toggle.setAttribute('aria-expanded', buka ? 'true' : 'false');
    (buka ? input : toggle).focus();
  }

  async function kirim(teks) {
    const pesan = teks.trim();
    if (!pesan || sibuk) return;
    sibuk = true;
    kirimBtn.disabled = true;
    input.value = '';
    const contoh = log.querySelector('.chat-contoh');
    if (contoh) contoh.remove();
    // Di halaman Rekomendasi, jawaban mengikuti bobot yang sedang diatur pengguna
    const pengaturan = SPK.ambilPengaturan ? SPK.ambilPengaturan() : {};
    const sidik = JSON.stringify(pengaturan);
    if (pengaturanLama !== null && sidik !== pengaturanLama) {
      riwayat.length = 0;
      tambahPesan('Pengaturan berubah. Jawaban berikut memakai bobot terbaru.', 'info');
    }
    pengaturanLama = sidik;
    tambahPesan(pesan, 'user');
    const tunggu = tambahPesan('Sedang menjawab...', 'bot');
    try {
      const res = await SPK.api('/api/chat', { method: 'POST', body: { pesan, riwayat, pengaturan } });
      tunggu.textContent = res.jawaban;
      if (res.sumber === 'data') {
        const ket = document.createElement('small');
        ket.textContent = 'Diambil langsung dari hasil hitungan SAW';
        tunggu.appendChild(ket);
      }
      riwayat.push({ role: 'user', content: pesan }, { role: 'assistant', content: res.jawaban });
      riwayat.splice(0, riwayat.length - 8);
    } catch (e) {
      tunggu.classList.add('bad');
      tunggu.textContent = e instanceof TypeError ? 'Server tidak bisa dihubungi. Coba lagi.' : e.message;
      input.value = pesan;
    }
    log.scrollTop = log.scrollHeight;
    sibuk = false;
    kirimBtn.disabled = false;
    input.focus();
  }

  tambahPesan('Tanya soal peringkat, skor, atau bobot paket di web ini.', 'bot');
  const contohBox = document.createElement('div');
  contohBox.className = 'chat-contoh';
  CONTOH.forEach(t => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn sm sec';
    b.textContent = t;
    b.addEventListener('click', () => kirim(t));
    contohBox.appendChild(b);
  });
  log.appendChild(contohBox);

  toggle.addEventListener('click', () => aturBuka(true));
  panel.querySelector('.modal-close').addEventListener('click', () => aturBuka(false));
  panel.addEventListener('keydown', ev => { if (ev.key === 'Escape') aturBuka(false); });
  form.addEventListener('submit', ev => {
    ev.preventDefault();
    kirim(input.value);
  });
})();
