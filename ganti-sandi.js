// Mengganti kata sandi satu akun. Pakai: node ganti-sandi.js email@contoh.com
const readline = require('readline/promises');
const bcrypt = require('bcryptjs');
const { supabase, cariUser } = require('./db');

(async () => {
  const email = String(process.argv[2] || '').trim().toLowerCase();
  if (!email) throw new Error('Tulis emailnya: node ganti-sandi.js email@contoh.com');
  const user = await cariUser(email);
  if (!user) throw new Error('Akun tidak ditemukan: ' + email);

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const sandi = await rl.question(`Kata sandi baru untuk ${email} (minimal 10 karakter): `);
  rl.close();
  if (sandi.length < 10) throw new Error('Kata sandi minimal 10 karakter. Tidak ada yang diubah.');

  const { error } = await supabase.from('users').update({ password: bcrypt.hashSync(sandi, 10) }).eq('id', user.id);
  if (error) throw new Error(error.message);
  console.log('Kata sandi berhasil diganti.');
})().catch(e => {
  console.error(e.message);
  process.exitCode = 1;
});
