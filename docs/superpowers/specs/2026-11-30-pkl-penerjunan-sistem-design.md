# Rancangan: Sistem Kontrol Penerjunan & Monitoring PKL (pengganti lembar kontrol)

Tanggal: 2026-11-30 · Status: menunggu persetujuan
Memperluas `2026-11-30-pkl-monitoring-kunjungan-design.md` (kunjungan tetap berlaku). Login Supabase,
RLS sebagai pengaman utama, dan tampilan halaman statis tetap seperti sekarang.

## Maksud dan alasan
Sekolah mengendalikan penerjunan PKL (periode 23 November 2026 – 2 April 2027; 117 murid, 25 guru
pembimbing, sekitar 40 tempat PKL) lewat satu lembar kontrol di spreadsheet. Lembar itu diisi guru
(kolom kuning) dan panitia (kolom abu-abu), punya rekap per guru dan per kelas, log kejadian, dan kolom
peringatan yang rusak (`#REF!`). Tujuannya: **mengganti lembar itu sepenuhnya dengan sistem sendiri**, data
diisi di aplikasi, rekap dan peringatan dihitung otomatis, dan guru hanya melihat muridnya sendiri.

## Pengguna (dua peran)
- **Guru pembimbing** (akun, masuk dengan nama pengguna): hanya muridnya sendiri; mengisi kolom kontrol,
  mencatat kunjungan dan kejadian.
- **Panitia PKL = Humas** (peran `admin` di database, tampil "Panitia"): seluruh sekolah; mengisi kolom
  BPJS; mengelola murid, tempat PKL, penugasan, dan akun guru; melihat rekap, peringatan, dan kejadian.
- Murid tidak punya akun.

## Tujuan
- Semua isi lembar (murid, tempat, guru, status, jurnal, penyerahan, MoU, BA, BPJS, kendala, tindak
  lanjut, log kejadian, rekap) ada di aplikasi dan tidak lagi bergantung pada spreadsheet.
- Rekap per guru, per kelas, per tempat, dan per status dihitung otomatis dari data.
- Peringatan dihitung otomatis dan jelas alasannya.
- Guru hanya mengubah kolom yang menjadi bagian guru, hanya untuk muridnya sendiri.
- Data awal (117 murid, 25 guru, ~40 tempat) dimuat sekali dari lembar yang ada.

## Bukan tujuan
- Akun atau halaman untuk murid dan orang tua; notifikasi (WhatsApp/email); aplikasi native.
- Mengubah templat laporan PKL atau alat Generator Laporan.
- Riwayat perubahan per kolom (audit penuh) pada tahap awal; hanya "diperbarui oleh/pada".

## Anti-tujuan
- Guru bisa melihat atau mengubah murid, kejadian, atau kunjungan guru lain.
- Guru bisa mengubah kolom milik panitia (BPJS) atau penugasan, nama, kelas, dan tempat murid.
- Nama atau catatan murid (data anak, termasuk catatan sensitif) masuk ke repo, log, atau halaman publik.

## Pendekatan yang dipertimbangkan
1. **Memperluas sistem yang ada (DIPILIH):** tabel dan halaman baru di Supabase + halaman statis.
   Tanpa proses build, satu gaya tampilan, menumpang pada login, RLS, dan uji yang sudah ada.
2. Membangun ulang dengan framework (mis. Next.js): lebih rapi jangka panjang, tetapi menulis ulang
   semuanya dan lebih lama. Ditolak.

## Tahapan
- **Tahap 1 — Data dan guru:** skema baru, impor awal dari lembar, halaman guru (daftar murid dengan
  status, ubah kolom kontrol, kunjungan per murid atau per tempat, log kejadian).
- **Tahap 2 — Panitia:** login Humas, dashboard rekap + peringatan + kejadian butuh bantuan, kelola
  murid/tempat/penugasan, buat akun guru dari aplikasi (Edge Function Supabase).
- **Tahap 3 — Pelengkap:** cetak/ekspor (CSV/PDF) rekap, penyesuaian dari pemakaian nyata.
Rencana implementasi dibuat per tahap; Tahap 1 lebih dulu.

## Keputusan
1. **Tempat PKL** menjadi tabel `tempat_pkl` (`id`, `nama` unik, `alamat`, `kontak`, `pendamping`).
   Kolom teks `tempat_*` pada `siswa` diganti `tempat_id`.
2. **`siswa`** diperluas: `nis` boleh kosong (data tidak memuat NIS; murid dikenali dari nama + kelas,
   unik per pasangan itu); `kelas` wajib; `prodi` diturunkan dari kelas; `tempat_id`; `pembimbing_id`.
   Kolom kontrol (semua boleh kosong): `buku_jurnal` (Sudah/Belum), `tgl_ambil_jurnal`, `status_pkl`,
   `tgl_mulai_pkl`, `penyerahan_resmi` (Sudah/Belum), `tgl_penyerahan`, `mou`, `ba` (Sudah/Belum), `bpjs`,
   `kendala`, `tindak_lanjut`, `diperbarui_pada`, `diperbarui_oleh`.
3. **Daftar pilihan** (dari lembar), dijaga `check` di database:
   - `status_pkl`: Sudah mulai PKL · Belum mulai - belum tuntas · Menyusul - pembinaan · Menunggu tempat
     baru · Kegiatan pengganti · Pindah tempat · Mengundurkan diri
   - `mou`: Sudah TTD dan kembali · Draf ditinggal di DUDI · Belum · Ikut MoU teman satu tempat
   - `bpjs`: Terdaftar · Terdaftar (kode susulan) · Belum - proses Dukcapil · Belum terdaftar
   - `buku_jurnal`, `penyerahan_resmi`, `ba`: Sudah · Belum
   Perubahan daftar pilihan dilakukan lewat migrasi.
4. **Siapa mengisi apa (RLS + pemicu):** guru mengubah hanya `buku_jurnal`, `tgl_ambil_jurnal`,
   `status_pkl`, `tgl_mulai_pkl`, `penyerahan_resmi`, `tgl_penyerahan`, `mou`, `ba`, `kendala`,
   `tindak_lanjut` pada murid yang `pembimbing_id`-nya dirinya. Panitia mengubah semuanya, termasuk
   `bpjs`, identitas, tempat, dan penugasan, serta menambah dan menghapus murid. `diperbarui_*` diisi
   otomatis. *(Pembagian ini tebakan saya dari kolom lembar; dikoreksi bila warna kolom berbeda.)*
5. **`log_kejadian`:** `id`, `tanggal`, `siswa_id`, `pembimbing_id` (penulis), `kejadian`, `tindakan`,
   `butuh_bantuan` (Ya/Tidak), `status` (Proses/Selesai), `tanggapan_panitia`, `dibuat_pada`, `diubah_pada`.
   Guru menambah dan mengubah untuk muridnya; panitia membaca semuanya dan mengisi `tanggapan_panitia`
   serta `status`. Tanpa hapus oleh guru.
6. **`kunjungan`** tetap seperti sekarang. Tambahan: formulir dapat mencatat satu kunjungan sekaligus
   untuk semua murid di satu tempat (satu baris per murid, isi sama).
7. **Rekap dan peringatan** dihitung di klien dari data (cukup untuk ~117 murid) oleh modul murni yang
   diuji. Peringatan otomatis: murid belum mulai PKL padahal sudah lewat tanggal penerjunan; BPJS belum
   terdaftar; ada kendala tanpa tindak lanjut; kejadian `butuh_bantuan` berstatus Proses; tidak pernah
   dikunjungi lebih dari 30 hari sejak mulai. *(Aturan usulan saya; angka 30 hari dapat diubah.)*
8. **Peran database:** akun panitia memakai peran `admin` yang sudah ada; halaman menyebutnya "Panitia".
9. **Impor awal:** skrip membaca lembar kontrol dan membuat SQL: tempat, murid, dan akun guru
   (nama pengguna otomatis dari nama, mis. `fajar.bagus`; kata sandi acak; daftar dibagikan panitia).
   Berkas hasil (memuat nama murid dan kata sandi) tidak masuk git. Data contoh/dummy dihapus lebih dulu.
10. **Akun panitia (Humas)** dibuat lewat impor/SQL pada Tahap 1; pembuatan akun dari dalam aplikasi
    (butuh `service_role` di Edge Function, tidak pernah di repo/browser) pada Tahap 2.
11. Fitur laporan siswa lama tetap disimpan dan disembunyikan.

## Kendala
- Situs statis di Vercel tanpa build; halaman memakai `portal.css` dan pola halaman PKL yang ada.
- Tanpa `service_role key` di repo atau browser. Data murid hanya di database, tidak di repo.
- Semua teks dari database dimasukkan lewat `textContent`.

## Diserahkan ke pembangun
Susunan tabel/filter pada daftar murid, urutan kolom, label dan teks UI, skema nama pengguna guru bila
bentrok, penanganan sesi kedaluwarsa, dan cara menampilkan peringatan.
