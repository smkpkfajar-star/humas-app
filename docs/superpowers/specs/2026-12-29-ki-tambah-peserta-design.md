# Tambah peserta KI dari menu Peserta

Tanggal: 2026-12-29. Status: disetujui pemilik.

Maksud: admin menambah siswa susulan langsung dari menu Peserta, tanpa impor.

- Tombol **Tambah peserta** di menu Peserta (admin saja) membuka formulir Tambah akun di menu Akun,
  dengan jenis Siswa terpilih dan kelas mengikuti saringan.
- Penyimpanan tetap lewat `ki_tambah_siswa`; tidak ada perubahan database.

Pendekatan: memakai formulir yang ada. Formulir kedua di menu Peserta ditolak karena isinya sama dan harus dirawat dua kali.

Di luar cakupan: siswa yang sudah punya akun tetapi kelasnya tidak ikut KI.
