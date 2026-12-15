# KuotaPas

SPK pemilihan paket internet terbaik dengan metode SAW.

Aplikasi web berbasis Node.js dan Express dengan tampilan HTML murni (`fetch()` ke JSON API) dan database Supabase PostgreSQL (`@supabase/supabase-js` + `dotenv`).

## Cara menjalankan
1. Pasang Node.js versi 22.5 atau lebih baru (cek dengan `node -v`).
2. Di folder proyek, jalankan `npm install`.
3. Buat file `.env` lalu isi `SUPABASE_URL`, `SUPABASE_KEY`, dan `SESSION_SECRET` (acak minimal 32 karakter), kemudian siapkan tabel database di Supabase SQL Editor (file skema tidak disertakan di repo ini).
4. Jalankan `npm start`, lalu buka http://localhost:3000.
5. Daftar akun user baru di halaman Register. Untuk admin pertama, isi `ADMIN_EMAIL` dan `ADMIN_PASSWORD` (minimal 10 karakter) di `.env` sebelum menjalankan server.

Mengganti kata sandi akun: `node ganti-sandi.js email@contoh.com`.

## Saat hosting
Isi semua variabel di atas lewat pengaturan environment hosting, bukan lewat file di repo, lalu tambahkan `NODE_ENV=production` supaya cookie login hanya dikirim lewat HTTPS.

## Chatbot
Tombol "Tanya Chatbot" ada di Beranda dan halaman Rekomendasi. Chatbot hanya menjelaskan hasil SAW: peringkat dan skor dihitung ulang server di setiap pertanyaan, memakai bobot yang sedang aktif, dan model AI tidak bisa mengubah data.
1. Buat kunci API gratis di https://aistudio.google.com/apikey.
2. Isi `GEMINI_API_KEY` di `.env`, lalu jalankan ulang server.

Pertanyaan peringkat selalu dijawab langsung dari hasil SAW. Gemini hanya dipakai untuk penjelasan, dan jawabannya dibuang bila memuat angka di luar data. Tanpa kunci, pertanyaan umum tetap terjawab. Pada tier gratis, Google dapat memakai isi percakapan untuk mengembangkan produknya.

## Struktur
- `chatbot.js`: jawaban Gemini dan jawaban lokal. `public/chat.js`: tampilan chat.
- `saw.js`: perhitungan SAW (normalisasi, pembobotan, nilai preferensi, ranking).
- `server.js`: rute halaman `.html`, proteksi sesi/role, dan JSON API. `db.js`: koneksi & query asynchronous Supabase.
- `seed-data.js`: data awal. `public/`: `style.css` dan `app.js`.
- `views/`: halaman HTML murni per fitur (`landing.html`, `login.html`, `register.html`, `user_rekomendasi.html`, `dashboard.html`, `alternatif.html`, `kriteria.html`, `penilaian.html`, `hasil.html`). `test.js`: uji kecocokan dengan hitungan manual.

## Cara kerja SAW
1. Matriks keputusan X disusun dari nilai setiap paket pada setiap kriteria.
2. Normalisasi: benefit r = x / x maks, cost r = x min / x.
3. Nilai terbobot = r x bobot kriteria.
4. Nilai preferensi V = jumlah nilai terbobot. V terbesar menjadi peringkat 1.

Harga per GB (C3) dihitung otomatis dari C1/C2, sehingga ikut berubah bila harga atau kuota diubah.

## Pembuktian dengan hitungan manual
Jalankan `npm test`. Nilai V yang dihasilkan aplikasi harus sama dengan hitungan manual:
A1 0,4464 | A2 0,7407 | A3 0,4215 | A4 0,5470 | A5 0,4992 | A6 0,5854 | A7 0,6144 | A8 0,6403 | A9 0,5708 | A10 0,6490.
Peringkat 1 adalah A2 (IM3 Internet 100GB).

## Sumber data
Harga, kuota, dan masa aktif diambil dari aplikasi resmi operator (myIM3, myXL, MyTelkomsel, bima+, by.U, dan AXIS). Jangkauan: skor Coverage Experience Opensignal, laporan Juli 2026.
