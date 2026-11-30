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
│  │  └─ animasi.js      Menyisipkan & menggerakkan karakter: <img data-anim="…">
│  ├─ img/               Logo sekolah
│  ├─ siswa/             Karakter SVG (DKV)
│  ├─ ilustrasi/         Ilustrasi SVG (DKV)
│  └─ README.md          Katalog aset DKV
│
├─ PKL/                  Layanan PKL (aktif)
│  └─ laporan_PKL/       Aplikasi Generator Laporan PKL (mandiri, punya css/js/assets sendiri)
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
