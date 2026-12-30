# Laporan Kunjungan Industri (KI)

Tanggal: 2026-12-30. Pendekatan "menu baru di panel KI" dipilih pemilik; rinciannya usulan perancang.

Maksud: siswa menyusun laporan KI di aplikasi. Tiap jurusan punya 2 tempat kunjungan yang diatur admin, sehingga
nama tempat tidak salah tulis, bentuk laporan seragam, dan Humas tahu siapa yang belum selesai.

## Yang dibangun

- **Admin, Tempat Kunjungan**: per jurusan kelas KI ada Tempat 1 dan Tempat 2 (nama, alamat, bidang usaha, tanggal),
  ditambah satu batas pengumpulan untuk semua jurusan.
- **Siswa, Laporan KI**: satu laporan per siswa per tahun ajaran. Identitas dan tempat terisi otomatis. Per tempat:
  profil singkat, kegiatan yang diamati, hal yang dipelajari, maksimal 3 foto. Penutup: kesimpulan dan saran.
  Simpan draf, kirim, unduh PDF.
- **Guru, Laporan Siswa**: wali kelas membaca laporan kelasnya, menandai Diterima atau Perlu perbaikan (wajib bercatatan).
- **Admin, Laporan KI**: rekap status per kelas dan membuka semua laporan; admin hanya memantau.

## Aturan

- Status: draf -> terkirim -> diterima, atau terkirim/diterima -> perbaikan -> terkirim.
- Laporan terkirim dan diterima terkunci untuk siswa, termasuk fotonya. Dijaga database, bukan hanya tampilan.
- Bisa dikirim bila semua isian terisi dan kedua tempat sudah diatur admin. Foto tidak wajib.
- Lewat batas pengumpulan masih bisa dikirim, tetapi ditandai Terlambat.
- Sebelum SQL dipasang, menu tampil dengan penjelasan dan bagian lain panel tetap jalan.

## Pendekatan

1. Menu di panel KI, data di database, foto di penyimpanan privat. **Dipilih**: guru dan admin bisa memantau.
2. Meniru pembuat laporan PKL (Word, data di perangkat siswa). Ditolak: tidak bisa dipantau, hilang bila ganti perangkat.

Di luar cakupan: laporan per kelompok, format Word, keterangan tiap foto, nilai angka.
