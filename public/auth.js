// Logika Halaman Login & Register
(() => {
  const EYE_OPEN = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_OFF = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

  document.querySelectorAll('.pw-toggle').forEach(btn => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.target || 'password');
      if (!input) return;
      const tampil = input.type === 'password';
      input.type = tampil ? 'text' : 'password';
      btn.setAttribute('aria-pressed', tampil ? 'true' : 'false');
      btn.setAttribute('aria-label', tampil ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
      btn.innerHTML = tampil ? EYE_OFF : EYE_OPEN;
    });
  });

  SPK.renderTopbar(document.getElementById('form-login') ? '/login' : '/register');

  SPK.api('/api/me').then(d => {
    if (d.user) location.href = d.user.role === 'admin' ? '/dashboard' : '/rekomendasi';
  }).catch(() => { });

  const formLogin = document.getElementById('form-login');
  if (formLogin) {
    formLogin.addEventListener('submit', async ev => {
      ev.preventDefault();
      SPK.tampilPesan('pesan-box', '');
      try {
        const res = await SPK.api('/api/login', {
          method: 'POST',
          body: { email: formLogin.email.value, password: formLogin.password.value }
        });
        location.href = res.redirect;
      } catch (e) {
        SPK.tampilPesan('pesan-box', e.message, 'bad');
      }
    });
  }

  const formReg = document.getElementById('form-reg');
  if (formReg) {
    formReg.addEventListener('submit', async ev => {
      ev.preventDefault();
      SPK.tampilPesan('pesan-box', '');
      try {
        const res = await SPK.api('/api/register', {
          method: 'POST',
          body: {
            nama_lengkap: formReg.nama_lengkap.value,
            email: formReg.email.value,
            password: formReg.password.value,
            konfirmasi_password: formReg.konfirmasi_password.value
          }
        });
        location.href = res.redirect;
      } catch (e) {
        SPK.tampilPesan('pesan-box', e.message, 'bad');
      }
    });
  }
})();
