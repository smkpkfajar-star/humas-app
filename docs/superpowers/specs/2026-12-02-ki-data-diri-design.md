# Rancangan: Data Diri siswa untuk Kunjungan Industri

Tanggal: 2026-12-02. Status: disetujui pemilik (hanya wali kelas dan admin yang melihat).

## Maksud dan alasan

Sekolah perlu data pribadi siswa peserta Kunjungan Industri (KI) untuk keperluan perjalanan: menghubungi siswa
dan orang tua, memesan kaos, dan mengetahui kondisi kesehatan yang penting. Siswa mengisinya sendiri lewat
aplikasi KI.

## Sasaran, bukan-sasaran, anti-sasaran

Sasaran
- Siswa peserta KI mengisi dan mengubah datanya sendiri dari HP.
- Wali kelas dan admin melihat siapa yang sudah dan belum lengkap.
- Admin mengunduh rekap (terbuka di Excel) dan jumlah ukuran kaos.

Bukan-sasaran
- NIK, NISN, data KK, foto, dan biodata lain.
- Fitur KI lain (pengamatan, laporan).
- Impor kelas XI dan akun siswa memakai skrip yang sudah ada (`impor_skema.py`); tidak dibuat ulang.

Anti-sasaran (dianggap gagal)
- Siswa lain, guru yang bukan wali kelasnya, pembimbing PKL, atau pengunjung tanpa masuk dapat membaca data ini.
- Riwayat penyakit tersalin ke tempat lain tanpa disadari.

## Keputusan pemilik

- Isian: nomor WA siswa, ukuran kaos, riwayat penyakit, alergi makanan, obat khusus, nama orang tua/wali,
  nomor WA orang tua/wali.
- Dipakai untuk keperluan sekolah.

## Pendekatan yang dipertimbangkan

| | Isi | Hasil |
|---|---|---|
| **A** | Menu di aplikasi KI, tabel khusus dengan aturan akses sendiri | **Dipakai.** Satu akun, kelengkapan terpantau, data terkunci |
| B | Google Form | Ditolak: bisa diisi atas nama orang lain, data kesehatan mudah tersebar |
| C | Kolom tambahan pada tabel `murid` | Ditolak: semua yang boleh membaca nama murid ikut membaca data kesehatan |

## Rancangan

### Data
Berkas baru `supabase/skema/05-ki.sql` (dijalankan pemilik di SQL Editor, aman diulang):
tabel `ki_data_diri`, satu baris per murid.

| Isian | Aturan |
|---|---|
| Nomor WA siswa | wajib; angka, boleh diawali `+`, 9-15 digit |
| Ukuran kaos | wajib; S, M, L, XL, XXL, XXXL |
| Riwayat penyakit | wajib; boleh ditulis "tidak ada"; maks 500 huruf |
| Alergi makanan | sama |
| Obat khusus | sama |
| Nama orang tua/wali | wajib; maks 120 huruf |
| Nomor WA orang tua/wali | wajib; aturan sama dengan nomor siswa |

### Siapa boleh apa
- **Siswa:** membaca, mengisi, dan mengubah barisnya sendiri, selama ia anggota kelas yang menjalankan program KI
  di tahun ajaran aktif. Tidak bisa menghapus.
- **Wali kelas** (tahun ajaran aktif): hanya membaca siswa kelasnya.
- **Admin:** membaca semua, mengubah, dan menghapus.
- **Lainnya:** tidak ada akses.
- Perubahan data ini **tidak** dicatat isinya di riwayat, supaya data kesehatan tidak tersalin. Hanya waktu dan
  pengubah terakhir yang disimpan pada barisnya.

### Layar
- `/KI/data-diri/` (siswa): satu formulir, penanda "Lengkap" atau "Belum lengkap", keterangan singkat siapa yang
  bisa melihat. Untuk tiga isian kesehatan ada tombol isi cepat "Tidak ada".
- `/KI/peserta/` (wali kelas dan admin): daftar siswa kelas XI dengan status kelengkapan, pencarian, saringan
  kelas, dan rincian per siswa. Admin juga mendapat jumlah per ukuran kaos dan tombol unduh CSV.
- Beranda KI menampilkan menu sesuai peran.

### Pengujian
Uji logika di Node, uji tampilan dengan database tiruan, dan skenario akses baru pada uji RLS yang dijalankan
pemilik di Supabase.

## Kendala

Situs statis; Supabase yang sama; tanpa `service_role` di repo; `main` langsung tayang. Halaman baru hanya
berfungsi setelah `05-ki.sql` dijalankan dan akun siswa diimpor.

## Diserahkan kepada pembangun

Susunan berkas JavaScript, teks layar yang tidak disebut di sini, dan urutan kolom unduhan.

## Pilihan saya (belum dibahas dengan pemilik)

- Semua isian wajib; isian kesehatan boleh "tidak ada".
- Guru pendamping KI yang bukan wali kelas **tidak** bisa melihat.
- Admin saja yang bisa mengunduh.
- Data tidak dihapus otomatis setelah KI; admin menghapusnya bila sudah tidak diperlukan.
