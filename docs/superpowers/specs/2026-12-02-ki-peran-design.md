# Rancangan singkat: halaman KI per peran

Tanggal: 2026-12-02. Status: disetujui pemilik ("cukup itu dulu" atas tabel peran).

Maksud: admin, guru, dan siswa punya beranda, rute, dan tugas masing-masing.

| Peran | Beranda | Tugas |
|---|---|---|
| Siswa | `/KI/siswa/` | Mengisi data diri, melihat status kelengkapan |
| Guru / wali | `/KI/guru/` | Memantau siswa kelasnya, melihat siapa yang belum mengisi |
| Admin | `/KI/admin/` | Semua kelas, rekap kaos, unduh, hapus data, menetapkan wali kelas KI |

- `/KI/` hanya mengarahkan ke beranda peran. Membuka halaman peran lain dialihkan ke beranda sendiri.
  Pengaman sebenarnya tetap RLS.
- Halaman `/KI/data-diri/` dan `/KI/peserta/` diganti rute di atas.
- Halaman masuk siswa memakai label "Nama pengguna" dengan keyboard huruf.

Pendekatan: satu halaman statis per peran dengan modul data yang sama. Menu bersyarat dalam satu halaman
(keadaan sekarang) ditolak karena peran terasa tidak berbeda.

Pilihan saya: "pendamping" tidak dibuat; sesuai keputusan sebelumnya hanya wali kelas dan admin yang melihat data.
Di luar cakupan: fitur KI lain dan halaman PKL.
