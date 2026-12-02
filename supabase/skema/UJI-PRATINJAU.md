# Daftar periksa pratinjau (cabang `skema-baru`)

Syarat: `01`-`04` terpasang, uji RLS `0 FAIL`, dan data sudah diimpor (`PERALIHAN.md` langkah 1-4).
Buka alamat pratinjau Vercel cabang `skema-baru`. Centang tiap butir; bila ada yang salah, catat
halaman, akun peran apa, apa yang diharapkan, apa yang muncul (jangan kirim kata sandi atau data murid).

## Admin
- [ ] Masuk di `/PKL/masuk/` dengan akun panitia; diarahkan ke halaman admin.
- [ ] Menu Kelas: daftar kelas XII muncul; tetapkan wali tiap kelas; tambah satu kelas percobaan.
- [ ] Menu Pengaturan PKL: isi masa PKL, batas kunjungan, jadwal untuk **semua kelas**; lalu ubah
      satu kelas saja dan pastikan kelas lain tidak berubah.
- [ ] Menu Murid: jumlah murid sesuai Excel; ubah satu murid (tempat, status PKL); tambah murid tanpa
      pembimbing lalu tetapkan pembimbingnya lewat Plot pembimbing.
- [ ] Menu Akun: buat akun pembimbing baru, ganti sandinya, hapus.
- [ ] Menu Kunjungan: tambah satu kunjungan; ubah; hapus.
- [ ] Ringkasan, Rekap, Pengingat, Antrean bantuan, Riwayat, dan satu Ekspor PDF terbuka tanpa galat.

## Pembimbing
- [ ] Masuk; hanya murid bimbingan sendiri yang tampil, nama dan kelas benar.
- [ ] Catat kunjungan (satu murid, lalu beberapa murid satu tempat) dengan foto bukti; foto bisa dibuka.
- [ ] Kuota dan jadwal mengikuti pengaturan kelas murid.
- [ ] Lengkapi data: ubah kolom kontrol dan data tempat PKL.
- [ ] Catat kejadian "butuh bantuan"; panitia menanggapi; tanggapan terlihat.

## Pembimbing sekaligus wali
- [ ] Daftar bimbingan **tidak** berisi murid kelas walinya yang dibimbing orang lain.
- [ ] Menu Pantau kelas menampilkan seluruh murid kelasnya, hanya lihat.

## Wali kelas saja
- [ ] Pantau kelas berisi murid kelasnya; tidak bisa mencatat kunjungan mereka.

## DUDI
- [ ] Dari halaman pembimbing atau admin, buat tautan DUDI; buka di jendela penyamaran; isi dan kirim.
- [ ] Data tempat berubah; setelah tautan dicabut, tautan lama tidak bisa dipakai.

## Siswa KI
- [ ] Masuk di `/KI/masuk/` dengan akun siswa; akun guru ditolak di halaman siswa dengan pesan jelas.
- [ ] Akun siswa tidak bisa masuk ke halaman PKL.
