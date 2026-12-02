# Rancangan: Halaman PKL dan login KI memakai skema terpadu (bagian 2)

Tanggal: 2026-12-02. Status: disetujui pemilik (data lama tidak dipindahkan).
Lanjutan dari `2026-12-02-skema-terpadu-design.md` (bagian 1, selesai dibangun).

## Maksud dan alasan

Skema terpadu sudah ditulis, tetapi situs masih membaca tabel lama. Bagian ini memindahkan halaman PKL dan
login KI ke skema baru, supaya satu database dan satu akun dipakai semua layanan, dan skema lama bisa dihapus.

## Sasaran, bukan-sasaran, anti-sasaran

Sasaran
- Semua fitur PKL yang sekarang tampil tetap ada: masuk, beranda pembimbing, wali kelas, kunjungan (termasuk
  foto bukti dan kunjungan beberapa murid sekaligus), kejadian, tabel kontrol, tautan DUDI, dan seluruh tab admin
  (data, ringkasan, rekap, pengingat, bantuan, plotting, wali kelas, pengaturan, ekspor, riwayat, akun).
- Login PKL dan KI memakai tabel `akun` dan domain `@humas.local`.
- Pengaturan masa PKL, batas kunjungan, dan jadwal dapat berbeda tiap kelas.
- Lembar Kontrol PKL (Excel) dapat diimpor ke skema baru, termasuk kolom kontrol dan log kejadian.

Bukan-sasaran
- Data yang sudah diisi lewat aplikasi lama (kunjungan, foto, wali kelas, pengaturan) tidak dipindahkan.
  Data awal diimpor ulang dari Excel; wali kelas dan pengaturan diisi ulang di halaman admin.
- Alur laporan siswa (disembunyikan sekarang) tidak dipindahkan dan tetap mati.
- Fitur KI, dan halaman pengelolaan program, tahun ajaran, serta kenaikan kelas (bagian 3 dan 4).
- Tampilan tidak didesain ulang.

Anti-sasaran (dianggap gagal)
- PKL yang sedang tayang rusak sebelum hari peralihan.
- Pembimbing atau wali kelas melihat atau mengubah data yang bukan haknya.
- Peralihan dilakukan tanpa jalan kembali.

## Keputusan pemilik

- Login KI ikut dipindahkan.
- Cara A: halaman ditulis ulang di cabang `skema-baru`; `main` tetap versi lama sampai hari peralihan.

## Pendekatan yang dipertimbangkan

| | Isi | Hasil |
|---|---|---|
| **A** | Cabang terpisah, halaman langsung memakai skema baru, dicoba lewat pratinjau Vercel | **Dipilih.** Kode bersih; perbaikan mendesak di `main` harus disalin ke cabang |
| B | Sakelar lama/baru dalam satu kode | Mudah kembali, tetapi lapisan data dan admin menjadi ganda |
| C | Tampilan (view) berbentuk tabel lama di database | Ditolak: mengembalikan bentuk lama yang ingin dirapikan |

## Perbaikan database yang wajib lebih dulu

Ditemukan saat membaca kode untuk rancangan ini: di `01-inti.sql`, `murid` dan `keanggotaan_kelas` hanya bisa
dibaca admin, pemilik, dan **wali kelas**. Pembimbing yang bukan wali kelas tidak dapat membaca nama muridnya
sendiri. Ini menyimpang dari rancangan bagian 1 ("kelas yang ia walikan atau penempatan yang ia bimbing"), dan
uji RLS tidak menangkapnya.

- Tambah aturan baca untuk pembimbing pada `murid` dan `keanggotaan_kelas` (di `03-pkl.sql`, karena bergantung
  pada `pkl_penempatan`), terbatas pada murid yang ia bimbing.
- Tambah skenario di `tests/uji-rls.sql`: pembimbing bukan wali membaca murid bimbingannya; guru lain tidak.
- Fungsi admin yang atomik untuk menyimpan dan menghapus murid PKL (murid, keanggotaan kelas, penempatan).
  Penghapusan ikut menghapus penempatan beserta kunjungan dan kejadiannya, setelah konfirmasi di layar.

Perbaikan SQL ini masuk ke `main` (tidak mengubah situs); yang sudah memasang cukup menjalankan ulang `01`-`04`.

## Rancangan halaman

### Lapisan data sebagai penerjemah
`pkl/data.js` (dan pemuatan data di `admin.js`) membaca tabel baru lalu menyusunnya ke bentuk objek yang sekarang
dipakai modul lain (`murid` dengan `pembimbing_id`, `tempat_id`, `prodi`, kolom kontrol). "Id murid" di halaman
adalah id penempatan. Modul murni (`monitor`, `kontrol`, `walas`, `saring`, `kepala`, dll.) hampir tidak berubah,
dan ujinya tetap berlaku. Penerjemahan ditulis sebagai fungsi murni yang diuji di Node.

Halaman hanya menampilkan **tahun ajaran aktif**.

### Login
- Domain `@humas.local`, tabel `akun`. Peran `pembimbing` menjadi `guru` (label di layar tetap "Pembimbing").
- PKL menerima guru dan admin. KI menerima siswa, guru, dan admin seperti sekarang. Sesi PKL dan KI tetap
  disimpan terpisah.
- Akun lama tidak berlaku; semua akun dibuat ulang lewat impor.

### Pengaturan per kelas
Tab Pengaturan mendapat pilihan "Berlaku untuk": **semua kelas PKL** (bawaan, sama seperti sekarang) atau satu
kelas. Disimpan di `program_kelas` dan `pkl_jadwal`. Perhitungan kuota, jadwal, dan pengingat di layar memakai
pengaturan kelas murid yang bersangkutan.

### Admin
- Form Murid memilih kelas dari daftar (bukan teks bebas).
- Tab "Wali kelas" menjadi "Kelas": daftar kelas tahun aktif, tetapkan wali, dan tambah kelas baru. Mengubah
  tahun ajaran dan menaikkan kelas menunggu bagian 4.
- Akun: peran admin atau guru; kolom jurusan pada akun dihapus.
- Riwayat membaca `jejak_audit`.
- Foto bukti memakai bucket `pkl-bukti`.

## Impor Lembar Kontrol PKL

`supabase/skema/impor/` mendapat jalur yang membaca Lembar Kontrol yang sekarang (kedua format yang dikenal
`supabase/impor/impor_lembar.py`) dan menghasilkan SQL untuk skema baru: tahun ajaran (argumen), kelas tingkat XII
dengan jurusan dari nama kelas, akun guru dan panitia (admin), tempat, murid, penempatan dengan kolom kontrol, dan
log kejadian. Aman diulang, menampilkan tabel hasil seperti `impor_skema.py`, dan tidak membuat berkas bila ada
galat. Masa PKL diisi sesudahnya di tab Pengaturan.

## Pengujian

- Uji Node untuk penerjemah data, login, dan aturan per kelas; uji DOM yang ada disesuaikan.
- Uji Python untuk impor lembar.
- Uji RLS dijalankan ulang oleh pemilik di Supabase (`0 FAIL`).
- Uji pakai oleh pemilik di pratinjau Vercel cabang `skema-baru`, dengan daftar periksa per peran.
- Query dari browser tidak dapat dibuktikan oleh uji lokal; pratinjau adalah pembuktiannya.

## Peralihan

1. Pasang atau jalankan ulang `01`-`04`; uji RLS `0 FAIL`.
2. Impor Lembar Kontrol; coba di pratinjau.
3. Kosongkan kunjungan, kejadian, dan foto hasil percobaan.
4. Di luar jam pemakaian: gabungkan `skema-baru` ke `main`.
5. Bila bermasalah: kembalikan penggabungan (`git revert`); tabel lama belum disentuh.
6. Setelah beberapa hari lancar: hapus skema lama (`99`), sesuai `PERALIHAN.md`. Syaratnya ditambah: halaman PKL
   **dan login KI** sudah memakai skema baru.

## Kendala

Situs statis tanpa kerangka; Supabase satu proyek; tanpa `service_role` di repo; `main` langsung tayang. SQL hanya
bisa dijalankan pemilik.

## Diserahkan kepada pembangun

Nama dan tanda tangan fungsi baru, bentuk penerjemah, urutan tugas, dan teks layar yang tidak disebut di sini.

## Pilihan saya (belum dibahas dengan pemilik)

- Data yang diisi lewat aplikasi lama tidak dipindahkan.
- Alur laporan siswa tetap mati.
- Pilihan "Berlaku untuk" pada Pengaturan.
- Tab "Wali kelas" menjadi "Kelas" dan bisa menambah kelas.
- "Id murid" di halaman memakai id penempatan, sehingga murid tanpa pembimbing hanya tampil di daftar admin dan
  belum punya kolom kontrol sampai pembimbingnya ditetapkan.
