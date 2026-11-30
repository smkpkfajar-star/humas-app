# Rancangan: Monitoring Siswa PKL oleh Pembimbing (kunjungan)

Tanggal: 2026-11-30 · Status: menunggu persetujuan
Menggantikan arah dalam `2026-11-30-pkl-pembimbing-supabase-design.md` (siswa punya akun, kirim
laporan). Yang tetap berlaku dari rancangan itu: login Supabase untuk pembimbing, ID dipetakan
ke email semu `<id>@pkl.humas.local`, pendaftaran publik mati, RLS sebagai pengaman utama.

## Maksud dan alasan
Sekolah membagi setiap siswa PKL kepada satu pembimbing dan satu tempat PKL, tetap dari awal
sampai akhir. Pembimbing perlu memantau siswanya dengan mencatat kunjungan ke tempat PKL dan
melihat kembali riwayat serta siapa yang belum dikunjungi atau perlu perhatian.

## Tujuan
- Hanya pembimbing (dan admin) yang bisa masuk. Siswa belum punya akun.
- Pembimbing hanya melihat siswa yang ditugaskan kepadanya, beserta tempat PKL-nya.
- Penugasan siswa-pembimbing-tempat PKL ditetapkan sekolah; pembimbing tidak bisa mengubahnya.
- Pembimbing mencatat dan memperbaiki catatan kunjungan siswanya sendiri.
- Daftar siswa menunjukkan siapa yang belum pernah dikunjungi dan siapa yang perlu perhatian.

## Bukan tujuan
- Login atau fitur untuk siswa; pengiriman dan pemeriksaan laporan (disimpan, disembunyikan).
- Foto bukti kunjungan, jadwal kunjungan, notifikasi, ekspor rekap PDF/Word.
- Halaman admin. Penugasan dikelola lewat impor Excel dan dashboard Supabase.

## Anti-tujuan
- Pembimbing bisa melihat atau mengubah siswa, kunjungan, atau penugasan milik pembimbing lain.
- Pembimbing bisa memindahkan siswa ke dirinya atau mengganti tempat PKL.
- Catatan kunjungan hilang atau tertimpa tanpa jejak.

## Pendekatan yang dipertimbangkan
1. **Tambah tabel `siswa` dan `kunjungan`, parkirkan yang lama (DIPILIH).** Siswa menjadi baris data,
   bukan akun. Tabel lama (`bimbingan`, `laporan`, `catatan`) dibiarkan tak terpakai. Perubahan
   paling kecil dan aman diulang.
2. Menghapus tabel dan halaman lama. Lebih bersih, tetapi merusak apa yang sudah teruji dan
   menyulitkan bila siswa kelak diberi akun. Ditolak.
3. Tetap memakai akun siswa tetapi tidak membuatkannya. Menyisakan peran dan RLS yang tidak
   dipakai dalam alur utama dan membingungkan data. Ditolak.

## Keputusan
1. **Tabel `siswa`** (hanya admin yang menulis): `id`, `nis` unik, `nama`, `kelas`, `prodi`,
   `pembimbing_id` (wajib, mengacu `profil` berperan pembimbing), tempat PKL (`tempat_nama`,
   `tempat_alamat`, `tempat_kontak`, `tempat_pendamping`), `periode_mulai`, `periode_selesai`.
   Pembimbing hanya boleh `select` siswa yang `pembimbing_id`-nya dirinya.
2. **Tabel `kunjungan`**: `id`, `siswa_id`, `pembimbing_id`, `tanggal` (tidak boleh di masa depan),
   `kehadiran` (hadir/izin/sakit/alpha), `sikap` (1–4), `kesesuaian` (1–4, kesesuaian tugas dengan
   kompetensi), `catatan` (maks 4000), `tindak_lanjut` (maks 2000), `dibuat_pada`, `diubah_pada`.
   Skala 1–4: kurang, cukup, baik, sangat baik.
3. **Aturan RLS kunjungan:** pembimbing menambah dan mengubah hanya bila `siswa.pembimbing_id` =
   dirinya dan `pembimbing_id` = dirinya; tidak ada hapus (kesalahan diperbaiki dengan mengubah).
   Admin boleh membaca semuanya. `siswa_id` dan `pembimbing_id` tidak bisa diubah setelah dibuat.
4. **"Perlu perhatian"** dihitung di tampilan, bukan disimpan: kunjungan terakhir punya
   `sikap` ≤ 2, atau `kesesuaian` ≤ 2, atau `kehadiran` bukan hadir, atau tindak lanjut terisi
   dan belum ada kunjungan berikutnya. *(Pilihan saya.)*
5. **Halaman:** `/PKL/pembimbing/` jadi daftar siswa dari tabel `siswa` (ringkasan: jumlah siswa,
   sudah/belum dikunjungi; per siswa: tempat PKL, jumlah kunjungan, kunjungan terakhir, lencana
   perhatian). Baru: `/PKL/pembimbing/siswa/?id=` berisi identitas, tempat PKL, periode, riwayat
   kunjungan, dan formulir catat/ubah kunjungan.
6. **Akses:** `PKLAuth.masuk` menolak akun berperan `siswa` dengan pesan jelas. Tombol "Kirim ke
   Pembimbing" di alat laporan dan halaman periksa laporan disembunyikan (kode disimpan).
7. **Impor Excel:** baris `pembimbing` membuat akun login; baris `siswa` membuat baris tabel
   `siswa` (tanpa akun) dengan kolom tambahan kelas dan tempat PKL. Siswa yang NIS-nya sudah ada
   dilewati (penugasan tidak ditimpa diam-diam); perubahan penugasan lewat dashboard.
8. **Migrasi:** berkas `supabase/migrasi-monitoring.sql` yang aman diulang, dijalankan sekali
   setelah `schema.sql`; uji RLS ditambah dan dijalankan lewat API dengan akun dummy.
9. Akun dummy lama (siswa-uji, siswa-uji2) dihapus; dummy pembimbing dipakai ulang beserta data
   siswa/kunjungan contoh.

## Kendala
- Situs statis di Vercel tanpa build; gaya dan komponen mengikuti `portal.css` dan halaman PKL.
- Tanpa `service_role key` di repo atau browser.

## Diserahkan ke pembangun
Nama kolom persisnya, urutan dan teks label formulir, tampilan skala 1–4, penanganan sesi
kedaluwarsa, dan susunan kartu siswa.
