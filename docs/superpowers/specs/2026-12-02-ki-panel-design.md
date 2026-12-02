# Rancangan singkat: panel KI per hak akses

Tanggal: 2026-12-02. Status: disetujui pemilik.

Maksud: tiap peran KI punya panel sendiri bermenu samping (di HP menjadi menu atas) dengan fitur berbeda.

| Siswa (`/KI/siswa/`) | Guru / wali (`/KI/guru/`) | Admin (`/KI/admin/`) |
|---|---|---|
| Beranda: status data dan kelas | Ringkasan kelasnya | Ringkasan semua kelas, grafik kelengkapan |
| Data Diri: isi dan ubah | Siswa Saya: daftar dan rincian | Peserta: cari, lihat, hapus |
| Kartu Saya: ringkasan data, bisa dicetak | Belum Mengisi: daftar dan pesan pengingat siap salin | Ukuran Kaos: rekap per kelas |
| | Catatan Kesehatan | Catatan Kesehatan |
| | Cetak daftar kelas | Wali Kelas |
| | | Akun Siswa: ganti sandi |
| | | Unduh CSV |

Pendekatan: satu halaman statis per peran, menu berpindah lewat `#hash`, data dari fungsi dan aturan akses yang
sudah ada. Tidak ada SQL baru. Banyak halaman terpisah per menu ditolak (memuat data berulang tanpa manfaat).

Bukan-sasaran: absensi, bus, jadwal, pembayaran, laporan KI.

"Catatan kesehatan" = siswa yang salah satu dari riwayat penyakit, alergi, atau obat khususnya berisi sesuatu
selain "tidak ada" / "-".
