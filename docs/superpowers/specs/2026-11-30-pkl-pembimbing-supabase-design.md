# Rancangan: Login Pembimbing PKL dengan Supabase

Tanggal: 2026-11-30 · Status: menunggu persetujuan

## Maksud dan alasan
Pembimbing PKL perlu melihat daftar siswa bimbingannya dan memeriksa laporan PKL
mereka. Saat ini laporan hanya ada di browser siswa (draf di `localStorage`, foto di
IndexedDB, hasil akhir diunduh sebagai Word), sehingga pembimbing tidak punya jalan
melihatnya. Fitur ini menambah dua hal: **sisi pembimbing** (login, daftar siswa,
pemeriksaan) dan **jalur kirim di sisi siswa**.

## Tujuan
- Hanya akun berperan `pembimbing` yang bisa membuka halaman pembimbing.
- Pembimbing hanya melihat siswa yang ditugaskan kepadanya, dan hanya laporan mereka.
- Pembimbing bisa memberi catatan dan mengubah status laporan.
- Siswa tetap bisa memakai alat laporan tanpa login (draf lokal); login hanya
  diperlukan untuk **mengirim** laporan ke pembimbing.

## Bukan tujuan
- Penilaian atau nilai angka, notifikasi email, ekspor rekap lintas siswa.
- Halaman admin. Admin mengelola akun dan pasangan bimbingan lewat dashboard Supabase.
- Menyentuh layanan KI dan Tracer (`auth.js` demo tetap apa adanya).
- Foto laporan di versi pertama (lihat Keputusan 5).

## Anti-tujuan (dianggap gagal walau jalan)
- Siswa bisa membuka data pembimbing atau laporan siswa lain.
- Peran bisa diubah dari browser atau konsol.
- `service_role key` ada di repo atau di browser.

## Pendekatan yang dipertimbangkan
1. **Siswa dan pembimbing sama-sama punya akun Supabase (DIPILIH).** Satu-satunya
   cara agar pembatasan akses benar-benar terjaga di server. Biayanya: akun siswa harus
   dibuat dan dipasangkan.
2. Siswa tanpa login, mengirim lewat kode/tautan. Ringan, tetapi siapa pun bisa
   mengirim atas nama orang lain. Ditolak.
3. Siswa mengunggah file Word/PDF saja. Sederhana, tetapi tidak ada pembatasan
   per pembimbing dan pemeriksaan hanya pada dokumen jadi. Ditolak.

## Keputusan
1. **Autentikasi:** Supabase Auth, email + kata sandi, pendaftaran publik dimatikan.
   Admin membuat akun. Login memakai NIS (siswa) atau NIP/nama pengguna (pembimbing),
   dipetakan ke email semu `<id>@pkl.humas.local`. *(Pilihan saya: agar tidak perlu
   email asli siswa.)*
2. **Satu halaman masuk** `/PKL/masuk/` untuk dua peran, tampilannya meniru
   `/KI/masuk/`. Setelah masuk, peran dibaca dari tabel `profil` dan pengguna dialihkan:
   pembimbing ke `/PKL/pembimbing/`, siswa kembali ke alat laporan.
3. **Skema** (file `supabase/schema.sql`, dijalankan admin di SQL Editor):
   - `profil(id → auth.users, nama, peran, prodi, nomor_induk)`
   - `bimbingan(siswa_id, pembimbing_id)`, satu siswa satu pembimbing
   - `laporan(id, siswa_id unik, isi jsonb, status, file_path, dikirim_pada)`
     status: `draf` → `dikirim` → `perlu_revisi` ⇄ `dikirim` → `disetujui`
   - `catatan(id, laporan_id, pembimbing_id, isi, dibuat_pada)`
4. **Aturan akses (RLS) di semua tabel:**
   - Siswa: baca/tulis laporannya sendiri, hanya saat status `draf` atau
     `perlu_revisi`; tidak bisa menyentuh status `disetujui`.
   - Pembimbing: baca laporan siswa yang ada di `bimbingan`-nya; tulis `catatan`;
     ubah status hanya antara `perlu_revisi` dan `disetujui`.
   - Kolom `peran` tidak bisa diubah oleh pengguna biasa; hanya admin.
   - Fungsi bantu `peran_saya()` bersifat `security definer`.
5. **Isi yang dikirim:** data laporan (JSON) + berkas Word hasil ekspor ke bucket
   Storage privat `laporan` (folder per siswa, kebijakan sama dengan RLS). Foto
   terpisah belum ikut; pembimbing melihatnya lewat berkas Word. *(Pilihan saya,
   karena foto ada di IndexedDB dan besar.)*
6. **Sisi klien:** `supabase-js` dari CDN dengan versi dikunci, tanpa langkah build.
   URL dan anon key di `assets/js/supabase-config.js` (keduanya publik). Penjaga halaman
   di klien (memeriksa peran, mengalihkan) hanya kenyamanan; yang menjaga data adalah RLS.
7. **Halaman baru:** `/PKL/masuk/`, `/PKL/pembimbing/` (daftar siswa + status),
   `/PKL/pembimbing/laporan/?id=` (isi laporan, unduh Word, catatan, tombol
   revisi/setujui). Di alat laporan ditambah tombol **Kirim ke pembimbing**.
   Halaman `/PKL/` mendapat satu kartu "Masuk pembimbing".
8. **Data awal:** akun dan pasangan bimbingan diisi manual lewat dashboard dulu.
   Skrip impor CSV menyusul bila datanya sudah siap. *(Pilihan saya, jawaban Anda
   belum ada.)*
9. Folder `supabase/` ditambahkan ke `.vercelignore`.

## Kendala
- Situs statis di Vercel, tanpa build. Tidak ada kode server kita sendiri.
- Gaya, komponen, dan teks mengikuti halaman yang ada (`portal.css`, pola login KI).
- Jumlah pengguna kecil (satu sekolah), cukup paket gratis Supabase.

## Diserahkan ke pembangun
Nama kolom persisnya, teks pesan galat, urutan kolom daftar siswa, kebijakan Storage
mendetail, dan penanganan sesi kedaluwarsa.

## Yang dikerjakan Anda
Membuat proyek Supabase, menjalankan `schema.sql`, memberi Project URL dan anon key,
lalu mendaftarkan akun pertama (satu pembimbing, satu siswa uji).
