# Skema terpadu (kelas X-XII)

Jalankan berkas berikut berurutan di Supabase SQL Editor:

1. `01-inti.sql` : tahun ajaran, akun, kelas, murid, keanggotaan kelas, fungsi peran
2. `02-program.sql` : program, program per kelas, bawaan per tingkat, kehadiran program
3. `03-pkl.sql` : tabel dan pemicu PKL
4. `04-fungsi.sql` : jejak audit dan fungsi RPC
5. `tests/uji-rls.sql` : uji kebijakan RLS

Dijalankan sebagai postgres di SQL Editor; aman diulang (idempoten).

Uji statis: `node --test tests/unit/skema.test.js`.
