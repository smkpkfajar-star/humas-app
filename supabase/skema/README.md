# Skema terpadu (kelas X-XII)

Jalankan berkas berikut berurutan di Supabase SQL Editor:

1. `01-inti.sql` : tahun ajaran, akun, kelas, murid, keanggotaan kelas, fungsi peran
2. `02-program.sql` : program, program per kelas, bawaan per tingkat, kehadiran program
3. `03-pkl.sql` : tabel dan pemicu PKL
4. `04-fungsi.sql` : jejak audit dan fungsi RPC
5. `tests/uji-rls.sql` : uji perilaku RLS (12 skenario)

Berkas `01` sampai `04` dijalankan sebagai postgres di SQL Editor; aman diulang (idempoten).

## Uji perilaku RLS (`tests/uji-rls.sql`)

- Jalankan **setelah** `01 → 04` terpasang: tempel seluruh berkas ke SQL Editor (peran
  postgres) lalu Run sekali.
- Hasil yang benar: tabel ringkasan di akhir menunjukkan `0 FAIL` (kolom `fail` = 0 dan
  kolom `gagal` kosong). Bila ada yang gagal, kolom `gagal` memuat nama skenario `[n]` dan
  galatnya; rincian `LOLOS:` / `FAIL:` juga ada di tab Messages.
- Uji ini hanya bisa dijalankan manusia di Supabase (butuh `auth.users`, peran
  `authenticated`/`anon`, dan `auth.uid()`); tidak ada uji otomatis yang menjalankannya.
- Aman: semuanya berjalan dalam satu transaksi yang diakhiri `rollback`, jadi data uji,
  fungsi bantu `zz_uji_*`, dan perubahan apa pun (termasuk tahun ajaran aktif yang
  dinonaktifkan sementara) tidak tertinggal. Tanpa kata sandi nyata.
- SQL Editor mungkin memperingatkan pernyataan `delete`/`update`; itu wajar, semuanya
  di-rollback.

Uji statis: `node --test tests/unit/skema.test.js`.
