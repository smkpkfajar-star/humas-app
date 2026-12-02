# Superapp Humas — SMK Tamansiswa Jetis

Kumpulan layanan Humas dalam satu situs statis (tanpa build), dideploy di Vercel dari branch `main`.

## Struktur folder

```
/
├─ index.html            Home: daftar kegiatan & aplikasi (daftar APPS di dalamnya)
├─ 404.html              Halaman "tidak ditemukan" (dipakai Vercel & penjaga rilis)
├─ middleware.js         Penjaga server Vercel untuk halaman yang belum rilis (WAJIB di root)
├─ vercel.json           Pengaturan Vercel (WAJIB di root)
│
├─ assets/               Semua yang dipakai bersama oleh banyak halaman
│  ├─ css/
│  │  ├─ portal.css      Gaya dasar semua halaman portal + tema warna (tema-biru, tema-oranye, …)
│  │  └─ animasi.css     Gerak karakter SVG
│  ├─ js/
│  │  ├─ rilis.js        Penjaga halaman belum rilis + mode pengembang (pasang paling atas di <head>)
│  │  ├─ auth.js         Sesi login (MODE DEMO; sambungkan backend di bagian TODO BACKEND)
│  │  ├─ masuk.js        Perilaku formulir halaman masuk + pop up berhasil
│  │  ├─ animasi.js      Menyisipkan & menggerakkan karakter: <img data-anim="…">
│  │  ├─ supabase-config.js  URL + anon key Supabase (publik)
│  │  └─ pkl/            Modul layanan PKL (auth, data, admin, monitor, laporan, …)
│  ├─ img/               Logo sekolah
│  ├─ siswa/             Karakter SVG (DKV)
│  ├─ ilustrasi/         Ilustrasi SVG (DKV)
│  └─ README.md          Katalog aset DKV
│
├─ PKL/                  Layanan PKL (aktif)
│  └─ laporan_PKL/       Aplikasi Generator Laporan PKL (mandiri, punya css/js/assets sendiri)
├─ supabase/             schema.sql, migrasi/ (migrasi-*.sql, jalankan berurutan), impor/ (skrip impor akun), tests/
├─ tests/                unit/ (node --test, logika murni) dan dom/ (jsdom, lihat package.json)
├─ KI/                   Layanan Kunjungan Industri (belum rilis)
│  └─ masuk/             Halaman masuk KI
└─ Tracer/               Tracer Study Alumni (belum rilis)
   └─ masuk/             Halaman masuk Tracer
```

## Membuat halaman layanan baru

1. Buat folder, misal `/Alumni/index.html`. Salin kerangka dari `KI/index.html`.
2. Pakai file bersama dengan alamat absolut:
   ```html
   <script src="/assets/js/rilis.js"></script>          <!-- paling atas di <head> -->
   <link rel="stylesheet" href="/assets/css/portal.css">
   <link rel="stylesheet" href="/assets/css/animasi.css">
   ...
   <script src="/assets/js/animasi.js"></script>        <!-- sebelum </body> -->
   ```
3. Warna tema: tambahkan kelas di `<body>`, misal `class="tema-ungu"`.
4. Tampilkan di Home: tambahkan satu objek di daftar `APPS` dalam `index.html`.

## Halaman belum rilis

- Tertutup untuk umum (404) oleh `middleware.js` (server) dan `assets/js/rilis.js` (cadangan).
- Di komputer sendiri (`localhost`) selalu terbuka untuk develop.
- Di situs online: buka `/?dev=<kunci>` (kunci = environment variable `HUMAS_DEV_TOKEN` di Vercel). Matikan dengan `/?dev=0`.

**Saat merilis layanan** (contoh KI):
1. Hapus `'/KI'` dan `'/KI/:path*'` dari `matcher` di `middleware.js`.
2. Hapus `'/ki/'` dari `BELUM_RILIS` di `assets/js/rilis.js`.
3. Ubah `status: 'segera'` menjadi `status: 'aktif'` di daftar `APPS` pada `index.html`.

## Monitoring siswa PKL oleh pembimbing (Supabase)

Hanya **pembimbing** yang punya akun dan masuk dengan **nama pengguna** (username) + kata sandi. Siswa adalah data (tabel `siswa`) yang ditugaskan sekolah
kepada satu pembimbing dan satu tempat PKL, tetap dari awal sampai akhir. Pembimbing masuk di
`/PKL/masuk/`, melihat siswanya di `/PKL/pembimbing/`, dan mencatat kunjungan di
`/PKL/pembimbing/siswa/?id=...` (kehadiran, sikap 1-4, kesesuaian tugas 1-4, catatan, tindak
lanjut). Keamanan ada di RLS database, bukan di halaman.

**Pengaturan sekali di Supabase**
1. Buat proyek; Authentication -> Providers -> Email: aktif, **Allow new users to sign up = OFF**,
   **Confirm email = OFF**.
2. SQL Editor -> jalankan berurutan: `supabase/schema.sql`, lalu `supabase/migrasi/migrasi-monitoring.sql`.
3. Isi `assets/js/supabase-config.js` dengan Project URL dan anon public key (publik). Jangan pernah
   memakai `service_role key`.
4. Akun dan siswa dibuat lewat impor Excel (bagian di bawah), bukan manual.

**Aturan penting**
- Pembimbing hanya membaca siswanya sendiri dan tidak bisa mengubah penugasan atau tempat PKL;
  perubahan penugasan dilakukan admin lewat dashboard Supabase.
- Kunjungan tidak bisa dihapus (diperbaiki lewat Ubah), dan tanggalnya tidak boleh di masa depan.
- "Perlu perhatian" dihitung dari kunjungan terbaru: sikap atau kesesuaian <= 2, tidak hadir, atau ada
  tindak lanjut.
- Fitur laporan siswa (tombol "Kirim ke Pembimbing", halaman periksa laporan, tabel `laporan`,
  `catatan`, `bimbingan`) **disimpan tetapi disembunyikan**; aktifkan lagi bila siswa diberi akun.

**Uji**: `node --test tests/unit/*.test.js` (logika), `node supabase/tests/uji-api-monitoring.mjs`
(RLS nyata; butuh akun dan data uji buatan sendiri, berkas contohnya sudah tidak disertakan).

## Impor massal dari Excel (pembimbing = akun, siswa = data)

1. Buat templat: `python supabase/impor/impor_akun.py --templat` (menghasilkan
   `supabase/impor/templat-akun.xlsx`; kolom dan aturan ada di sheet *Petunjuk*).
   Satu baris per orang: `peran` (pembimbing/siswa), `username` (**pembimbing**: nama pengguna untuk
   masuk, mis. `budi.santoso`), `nis` (**siswa**: hanya identitas, siswa tidak masuk), `nama`, `kelas`,
   `prodi`, `pembimbing` (**wajib untuk siswa**: username pembimbingnya), `sandi` (hanya pembimbing;
   kosong = dibuatkan acak), `tempat_nama`, `tempat_alamat`, `tempat_kontak`, `tempat_pendamping`,
   `periode_mulai`, `periode_selesai` (format `YYYY-MM-DD`). Format kolom username, nis, dan tanggal
   sebagai Teks.
2. Buat SQL: `python supabase/impor/impor_akun.py data.xlsx`. Bila ada kesalahan data, skrip menyebut
   nomor barisnya dan tidak membuat apa pun.
3. Tempel `supabase/impor/hasil/impor-akun.sql` di Supabase **SQL Editor**, **Run** (setelah
   `schema.sql` dan `migrasi-monitoring.sql`). Aman diulang: yang sudah ada dilewati dan
   **penugasan siswa tidak ditimpa** (ubah lewat dashboard).
4. Bagikan ID dan kata sandi **pembimbing** dari `supabase/impor/hasil/daftar-sandi.csv`, lalu hapus
   kedua berkas hasil (memuat kata sandi; folder `hasil/` tidak ikut git). Siswa tidak punya akun.

Coba dulu dengan 2-3 baris. **Uji skrip**: `python -m unittest discover -s supabase/impor`
