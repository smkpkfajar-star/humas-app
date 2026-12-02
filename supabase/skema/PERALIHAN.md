# Peralihan ke skema terpadu

Panduan memindahkan proyek Supabase dari skema lama (PKL: `profil`, `siswa`, `kunjungan`, ...;
KI: `ki_profil`) ke skema terpadu di folder ini. Kerjakan berurutan. Semua SQL dijalankan di
Supabase **SQL Editor** sebagai `postgres`.

## Langkah

1. **Cadangan penuh.** Sebelum apa pun dihapus:
   - Dashboard Supabase -> Table Editor: ekspor CSV **setiap tabel lama** (`profil`, `siswa`,
     `kunjungan`, `tempat_pkl`, `tempat_tautan`, `log_kejadian`, `laporan`, `catatan`, `bimbingan`,
     `walas_kelas`, `pkl_periode`, `pkl_jadwal_monitoring`, `audit_log`, `ki_profil`).
   - Bila tersedia, `pg_dump` seluruh database (string koneksi dari Project Settings -> Database).
   - Unduh juga berkas di bucket Storage `bukti-kunjungan` dan `laporan` bila ada.
   - Simpan cadangan **di luar folder repo** (cadangan memuat data pribadi). **Jangan pernah di-commit.**
   - Buka satu-dua CSV untuk memastikan isinya benar.
2. **Pasang skema baru** `01-inti.sql`, `02-program.sql`, `03-pkl.sql`, `04-fungsi.sql` berurutan
   di SQL Editor (sebagai `postgres`). Skema baru berdampingan dengan yang lama: nama objeknya
   berbeda, halaman lama tetap berjalan. Aman diulang.
3. **Uji RLS.** Tempel seluruh `tests/uji-rls.sql`, Run sekali. Hasil muncul sebagai pesan bergaya
   galat berjudul `UJI-RLS ...` (disengaja; transaksi selalu dibatalkan). Lanjut hanya bila pesannya
   `UJI-RLS SELESAI: 0 FAIL, ...`. Bila `UJI-RLS GAGAL: n FAIL, ...`, berhenti dan perbaiki dulu.
   Bila kueri berikutnya di tab yang sama memberi `current transaction is aborted`, jalankan
   `rollback;` sekali lalu lanjutkan.
4. **Impor data** lewat `impor/impor_skema.py` (lihat `README.md`): buat `impor/hasil/impor-skema.sql`,
   jalankan di SQL Editor, lalu **baca grid hasil** (ringkasan, `dilewati-gagal`, `peringatan`).
   Lembar Akun wajib memuat minimal satu akun admin saat pemasangan pertama (peran `admin`;
   contoh `admin.humas` di `impor/templat/Akun.csv`): impor adalah satu-satunya cara membuat admin
   pertama, karena `app_akun_buat` hanya bisa dipanggil admin. Bila grid hasil memuat peringatan
   `belum ada akun admin`, tambahkan baris admin lalu impor ulang.
   Bagikan sandi dari `daftar-sandi.csv` (kecuali akun `dilewati-sudah-ada`), lalu **hapus kedua
   berkas hasil**.
5. **Syarat sebelum langkah 6:** halaman PKL (bagian 2) **sudah memakai skema baru** dan sudah
   dicoba. Sampai saat itu **jangan jalankan `99-hapus-skema-lama.sql`**: halaman PKL lama berhenti
   bekerja seketika tabel lama dihapus.
6. **Hapus skema lama**, di luar jam pemakaian. Di satu tab SQL Editor, pemilik mengetik sendiri
   baris konfirmasi lalu menempel isi `99-hapus-skema-lama.sql` di bawahnya, dan Run bersama
   (satu kali Run):

   ```sql
   select set_config('app.konfirmasi_hapus', 'YA-HAPUS-SKEMA-LAMA', true);
   ```

   Konfirmasi ini hanya berlaku di transaksi yang sama: baris itu **harus** dijalankan bersama isi
   berkas dalam satu Run. Bila dijalankan terpisah, berkas tetap berhenti (gagal tertutup) dengan
   `Konfirmasi hapus belum diberikan` dan tidak menghapus apa pun. Berkas juga menolak bila skema
   baru belum terpasang. Bucket `bukti-kunjungan` hanya dihapus bila kosong (bila Supabase menolak,
   hapus lewat dashboard Storage).
   Setelah itu **hapus akun login lama** `...@pkl.humas.local` dan `...@ki.humas.local` lewat
   dashboard Supabase -> Authentication -> Users (cari per domain). Akun itu tidak ikut terhapus
   dan masih bisa masuk serta membaca tabel yang terbuka bagi setiap pengguna masuk (mis.
   `tahun_ajaran`, `kelas`, `program`, `pkl_jadwal`).
7. **Bila gagal / perlu kembali:** pulihkan dari cadangan langkah 1 (`pg_dump` dipulihkan dengan
   `psql`/`pg_restore`, atau buat ulang skema lama dari `supabase/schema.sql` + `supabase/migrasi/`
   + `supabase/ki/schema.sql` lalu impor CSV lewat Table Editor), dan kembalikan halaman lama.

## Keselamatan

- **Tidak bisa dibatalkan:** langkah 6 (`99-hapus-skema-lama.sql`). Data lama hanya kembali dari
  cadangan. Baris konfirmasi diketik pemilik dengan sengaja; tidak pernah ditulis di berkas atau skrip.
- **Aman diulang:** `01`–`04` (idempoten), `tests/uji-rls.sql` (selalu `rollback`), dan
  `impor-skema.sql` (data yang sudah ada dilewati).
- **Masa berdampingan** (langkah 2 sampai 6): skema lama dan baru hidup bersama di proyek yang sama.
  Halaman lama masih menulis ke tabel lama; data baru di tabel lama selama masa ini tidak pindah
  sendiri ke skema baru, jadi persingkat masa ini atau impor ulang sebelum langkah 6.
- Bucket lama `laporan` tidak dihapus oleh `99`; policy lamanya (`laporan_berkas_*`) ikut terhapus
  karena memakai fungsi lama.

## Tahun ajaran berikutnya

- **Isi NIS sebelum impor tahun berikutnya.** Murid tanpa NIS dicocokkan lewat nama di kelas yang
  sama; saat naik kelas (kelas baru) murid itu tidak dikenali dan dibuat **ganda**. Lengkapi NIS di
  lembar Murid (dan di tabel `murid` bila perlu) sebelum mengimpor kelas tahun baru.
- **Ganti tahun ajaran aktif secara manual.** Impor tidak pernah mengaktifkan tahun ajaran baru bila
  sudah ada yang aktif. Setelah kelas tahun baru diimpor, jalankan berurutan di SQL Editor (ganti
  namanya):

  ```sql
  update public.tahun_ajaran set aktif = false where aktif;
  update public.tahun_ajaran set aktif = true where nama = '2027/2028';
  ```

## Catatan untuk bagian 2

Hal terbuka (belum diperbaiki di sini):

- Halaman masuk masih memakai domain `@ki.humas.local` (`src/assets/js/ki/auth.js`) dan
  `@pkl.humas.local` (`src/assets/js/pkl/auth.js`); harus beralih ke satu domain `@humas.local`.
