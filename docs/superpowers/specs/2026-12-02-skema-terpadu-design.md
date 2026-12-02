# Rancangan: Skema database terpadu kelas X–XII (Superapp Humas)

Tanggal: 2026-12-02. Status: Disetujui pemilik; bagian 1 (skema baru) selesai dibangun, belum dipasang di Supabase. Cakupan rancangan ini: **bagian 1 (skema baru)**.
Bagian 2–4 hanya garis besar dan akan dirancang sendiri sebelum dikerjakan.

## Maksud dan alasan

Database sekarang tumbuh per layanan: PKL punya `profil`, `siswa`, `pkl_periode`, `walas_kelas`; KI punya `ki_profil`.
Akibatnya kelas hanya teks bebas (dicocokkan lewat `norm_kelas`), satu murid tercatat di beberapa tempat,
dan pengaturan PKL berlaku untuk semua kelas. Pemilik (Humas) ingin **satu skema untuk kelas X sampai XII**
yang rapi, dengan **program yang diatur per kelas**:

- Kelas X: tidak ada program Humas.
- Kelas XI: Kunjungan Industri (KI).
- Kelas XII: PKL.
- Humas dapat menambah **event** (mis. seminar) untuk kelas tertentu kapan saja.

Pilihan pemilik: menulis ulang menjadi satu skema bersih (bukan menambal skema lama), supaya pengembangan
berikutnya lebih mudah.

## Sasaran, bukan-sasaran, anti-sasaran

Sasaran
- Satu orang tercatat satu kali; kelas, tahun ajaran, dan jurusan adalah data terstruktur.
- Program (PKL, KI, event) diaktifkan per kelas dengan periode dan aturan sendiri.
- Naik kelas = keanggotaan kelas baru di tahun ajaran baru; riwayat X–XII tetap ada.
- Semua fitur PKL yang berjalan sekarang tetap ada (lihat daftar di bagian "Fitur PKL yang dipertahankan").
- Keamanan tetap di RLS; ada uji SQL yang gagal bila bocor.

Bukan-sasaran
- Tidak memindahkan data lama di tempat. Data diimpor ulang dari Excel yang sama (data lama boleh hilang; cadangan tetap dibuat).
- Tabel khusus fitur KI (persiapan, pengamatan, laporan) tidak dirancang di sini; menunggu rancangan fitur KI (bagian 3).
- Tidak mengubah tampilan situs di bagian ini.

Anti-sasaran (dianggap gagal walau secara teknis jalan)
- Akun satu layanan dapat membaca data layanan lain tanpa hak.
- PKL berhenti tanpa pemberitahuan di tengah pemakaian.
- Rahasia (service_role, sandi) masuk repo.

## Keputusan pemilik

- Pendekatan: **C**, satu skema baru menggantikan yang lama (dipilih setelah dibandingkan dengan menambah tabel di samping skema lama).
- Data lama: asli, tetapi boleh dihapus lalu diimpor ulang ("tidak masalah").
- Event: cukup jadwal, kelas sasaran, dan kehadiran sederhana; struktur harus bisa dikembangkan tanpa membongkar ulang.
- Proyek Supabase tetap satu (yang sama dengan PKL sekarang).

## Pendekatan yang dipertimbangkan

| | Isi | Hasil |
|---|---|---|
| A | Tabel inti baru, tabel lama tetap, dipindah bertahap | Aman, tetapi ada masa data ganda |
| B | Hanya `kelas` dan `program_kelas` | Cepat, murid tetap tercatat di banyak tempat |
| **C** | **Skema baru menggantikan lama** | **Dipilih pemilik.** Paling rapi; biayanya menulis ulang modul PKL dan mengimpor ulang data |

## Rancangan skema

Penamaan Indonesia, `snake_case`, skema `public`. Tabel khusus layanan berawalan `pkl_` / `ki_`; tabel inti tanpa awalan.

### Inti

- `tahun_ajaran` (id, nama `2026/2027`, mulai, selesai, aktif). Tepat satu baris aktif (indeks unik parsial).
- `kelas` (id, tahun_ajaran_id, tingkat ∈ {10,11,12}, jurusan, nama `XI RPL 1`, wali_id → `akun`). Unik (tahun_ajaran_id, nama).
  `wali_id` menggantikan `walas_kelas`.
- `akun` (id = `auth.users.id`, nama, peran ∈ {admin, guru, siswa}, nomor_induk unik). Menggantikan `profil` dan `ki_profil`.
  Peran "pembimbing" dihapus: pembimbing = guru yang ditugaskan pada penempatan PKL; wali kelas = `kelas.wali_id`.
- `murid` (id, nis boleh kosong dan unik bila terisi karena data lembar PKL lama tidak memuat NIS, nama, jurusan, akun_id nullable unik → `akun`). Murid boleh tanpa akun (data PKL sekarang tanpa akun);
  murid yang punya akun (mis. untuk KI) ditautkan lewat `akun_id`.
- `keanggotaan_kelas` (murid_id, kelas_id, tahun_ajaran_id). Kunci asing gabungan (kelas_id, tahun_ajaran_id) ke `kelas`
  dan unik (murid_id, tahun_ajaran_id): satu murid satu kelas per tahun.

### Program (mesin pengaturan per kelas)

- `program` (id, kode unik, nama, jenis ∈ {pkl, ki, event}, deskripsi). Baris bawaan: `pkl`, `ki`. Event baru = baris jenis `event`.
- `program_kelas` (program_id, kelas_id, mulai, selesai, aktif, pengaturan jsonb). Kunci (program_id, kelas_id).
  `pengaturan` divalidasi pemicu menurut jenis program (PKL: `maks_kunjungan` 3–50, dll.); menggantikan `pkl_periode`.
- `program_bawaan_tingkat` (tingkat, program_id) dan fungsi `terapkan_program_bawaan(kelas_id)`: saat kelas dibuat,
  tingkat 11 otomatis mendapat `ki`, tingkat 12 mendapat `pkl`, tingkat 10 tidak mendapat apa-apa. Admin dapat menambah atau mencabut per kelas.
- `kehadiran_program` (program_id, murid_id, tanggal, status ∈ {hadir, izin, sakit, alpha}, catatan, dicatat_oleh).
  Unik (program_id, murid_id, tanggal). Dipakai event; boleh dipakai program lain bila perlu. Peserta = murid di kelas yang punya program itu.

### PKL (program jenis `pkl`)

- `pkl_tempat` (dari `tempat_pkl`) dan `pkl_tempat_tautan` (tautan DUDI bertoken).
- `pkl_penempatan` (id, murid_id, kelas_id, guru_id → `akun`, tempat_id, mulai, selesai). Unik (murid_id, kelas_id).
  Menggantikan kolom PKL di `siswa` (pembimbing, tempat, periode).
- `pkl_kunjungan` (id, penempatan_id, guru_id, tanggal, jenis ∈ {penerjunan, monitoring, penarikan}, kehadiran, sikap 1–4,
  kesesuaian 1–4, catatan, tindak_lanjut, bukti, dibuat_pada, diubah_pada). Aturan lama dipertahankan: tanggal tidak di masa depan
  (waktu Jakarta), siswa dan pembimbing tidak dapat diganti, tanpa hapus oleh guru, kuota dari `program_kelas.pengaturan`.
- `pkl_jadwal` (bukan `pkl_jadwal_monitoring`: nama lama bentrok saat berdampingan), `pkl_kejadian` (dari `log_kejadian`).
- `pkl_laporan`, `pkl_catatan` (dari `laporan`, `catatan`; fitur laporan siswa yang tetap disembunyikan, ditautkan ke `murid`).

### Umum

- `jejak_audit` tetap satu tabel, pemicu `app_catat_jejak` dipasang pada tabel baru (keduanya menggantikan nama lama `audit_log` dan `catat_audit` selama pemasangan berdampingan).
- Fungsi bantu: `app_peran()`, `app_wali(kelas_id)`, `app_murid_id()`, `app_wali_murid(murid_id)`,
  `pkl_penempatan_terbaca(penempatan_id)`, `pkl_penempatan_dibimbing(penempatan_id)`.

### Akses (RLS)

- `admin`: semua.
- `guru`: membaca murid, penempatan, dan kunjungan di kelas yang ia walikan atau penempatan yang ia bimbing; menulis kunjungan hanya pada penempatan yang ia bimbing.
- `siswa`: hanya data dirinya (murid yang `akun_id`-nya = akun itu), kehadiran dan laporannya sendiri.
- `tahun_ajaran`, `kelas`, `program`, `program_kelas`: dibaca semua pengguna masuk, ditulis admin.
- `anon`: tanpa hak, kecuali fungsi DUDI bertoken yang memang dirancang publik.

### Login

Satu akun per orang. Email semu satu domain, `<nomor_induk>@humas.local`, untuk semua layanan (menggantikan `@pkl.humas.local`
dan `@ki.humas.local`). Layanan hanya memeriksa peran dan keanggotaan program, bukan domain. Akun lama dibuat ulang lewat impor.

## Fitur PKL yang dipertahankan (harus ada di skema baru)

Dashboard admin (CRUD semua tabel, ganti sandi, hapus akun, riwayat perubahan), pembimbing dan wali kelas (progres, kunjungan, kuota, jadwal, bukti),
tautan DUDI bertoken, penerjunan/monitoring/penarikan, kejadian, impor akun dan murid dari Excel. Fungsi RPC (`admin_buat_akun`, `progres_pkl`,
`tabel_kontrol`, dst.) ditulis ulang terhadap tabel baru dengan perilaku yang sama.

## Pembagian pekerjaan

1. **Skema baru** (rancangan ini): berkas SQL berurutan di `supabase/skema/`, uji SQL RLS, skrip pembuat akun dan murid dari Excel (menggantikan `impor_akun.py`, `impor_akun_ki.py`).
2. **Halaman PKL** disesuaikan (modul `assets/js/pkl/*`, uji, halaman admin dan pembimbing).
3. **KI**: dirancang bersama fitur KI, memakai `akun`/`murid`/`program_kelas`.
4. **Halaman admin** untuk mengatur program per kelas, tahun ajaran, dan kenaikan kelas.

Urutan 1 → 2 → 3 → 4; 2 baru dikerjakan setelah 1 terpasang dan lolos uji.

## Peralihan dan keselamatan

1. Cadangan penuh (ekspor tabel + `pg_dump` bila tersedia) sebelum apa pun dihapus.
2. Skema baru dipasang dulu **berdampingan** dan lolos uji SQL. Tabel inti baru (`akun`, `murid`, `kelas`, ...) tidak bentrok dengan nama lama; objek yang namanya sama
   dengan yang lama (`audit_log` menjadi `jejak_audit`, `catat_audit` menjadi `app_catat_jejak`, `peran_saya` menjadi `app_peran`, ...) diberi nama sementara yang berbeda selama masa berdampingan, supaya halaman PKL lama tidak terganggu.
3. Skema lama dihapus lewat berkas terpisah (`99-hapus-skema-lama.sql`) hanya setelah konfirmasi eksplisit pemilik.
4. Halaman PKL lama berhenti bekerja begitu tabel lama dihapus; karena itu bagian 2 harus siap sebelum langkah 3 dijalankan, dan peralihan dilakukan di luar jam pemakaian.

## Kendala

Jalankan di Supabase SQL Editor sebagai `postgres`; semua berkas idempoten. Semua tabel ber-RLS; `anon` dicabut. Tanggal memakai Asia/Jakarta.
Tanpa `service_role` di repo. Jumlah data kecil (±ribuan murid), jadi indeks cukup sederhana.

## Diserahkan kepada pembangun

Tipe dan batas kolom rinci, nama indeks dan kendala, daftar lengkap fungsi RPC yang diporting, bentuk isi `pengaturan` per jenis program,
format Excel impor baru, dan urutan berkas SQL.

## Pilihan saya (belum dibahas dengan pemilik)

- Peran "pembimbing" dihapus; diganti peran `guru` + penugasan.
- Satu domain email untuk semua layanan.
- `wali_id` pada `kelas` menggantikan `walas_kelas`.
- Murid tanpa akun tetap didukung lewat `murid.akun_id` nullable.
