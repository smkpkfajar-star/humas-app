# Halaman PKL dan Login KI ke Skema Terpadu — Rencana Implementasi

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Halaman PKL dan login KI membaca skema terpadu, tanpa mengubah situs yang tayang sampai peralihan.

**Architecture:** Perbaikan database masuk `main` lebih dulu. Semua perubahan halaman di cabang `skema-baru`. Satu modul murni (`pkl/bentuk.js`) menerjemahkan baris tabel baru ke bentuk objek yang sudah dipakai modul PKL, sehingga logika lama dan ujinya tetap berlaku.

**Tech Stack:** HTML/JS statis tanpa kerangka (`src/` + `public/` → `dist/`), supabase-js, SQL Postgres (Supabase), Node `node --test`, jsdom (`tests/dom`), Python `unittest` + openpyxl.

**Spec:** `docs/superpowers/specs/2026-12-02-halaman-pkl-skema-baru-design.md` (disetujui; data lama tidak dipindahkan). Rujukan skema: `supabase/skema/01-04*.sql`.

## Global Constraints

- Task 1 di `main`. Task 2–9 di cabang `skema-baru` yang dibuat dari `main` sesudah Task 1. Cabang itu **tidak digabung** ke `main` dalam rencana ini.
- SQL idempoten, dijalankan pemilik di SQL Editor; tidak ada SQL yang dijalankan oleh pelaksana. `99-hapus-skema-lama.sql` tidak pernah dijalankan.
- Semua tabel ber-RLS; `anon` hanya `pkl_dudi_ambil` dan `pkl_dudi_isi`; fungsi `security definer` memakai `set search_path` dan dicabut dari `public, anon`.
- Tanpa `service_role` dan tanpa kata sandi di repo; folder `hasil/` tidak ikut git. Data murid asli tidak masuk repo.
- Login: `<nomor_induk>@humas.local`, tabel `akun`, peran `admin | guru | siswa`. Label layar untuk guru PKL tetap "Pembimbing".
- Halaman hanya menampilkan tahun ajaran aktif. Tanggal memakai Asia/Jakarta seperti sekarang.
- Tampilan dan teks layar tidak didesain ulang; teks baru berbahasa Indonesia.
- Commit diakhiri `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Guru yang sekaligus wali kelas: beranda dan kunjungan hanya memuat murid **bimbingannya**, walau RLS mengizinkannya membaca seluruh kelas (Task 5).
2. Satu kunjungan untuk beberapa murid dari kelas dengan batas/jadwal berbeda: kuota diperiksa per murid dengan aturan kelasnya (Task 4).
3. Draf dan antrean kunjungan luring dari versi lama (berisi id lama) tidak terkirim dan tidak membuat halaman galat (Task 5).
4. Belum ada tahun ajaran aktif, atau kelas tanpa `program_kelas` PKL: halaman menampilkan keadaan kosong berpesan, bukan galat mentah (Task 5, 6).
5. Murid tanpa pembimbing: tampil di daftar admin, bisa diberi pembimbing lewat form dan Plotting, tidak muncul di halaman pembimbing (Task 1, 2, 6).

---

### Task 1: Perbaikan akses pembimbing dan fungsi admin PKL (di `main`)

**Files:**
- Modify: `supabase/skema/03-pkl.sql`, `supabase/skema/04-fungsi.sql`, `supabase/skema/tests/uji-rls.sql`, `supabase/skema/README.md`
- Test: `tests/unit/skema.test.js`

**Interfaces:**
- Consumes: `pkl_murid_dibimbing(uuid)`, `app_peran()`.
- Produces:
  - Aturan `murid_baca_pembimbing` pada `murid` dan `keanggotaan_kelas_baca_pembimbing` pada `keanggotaan_kelas` (select, hanya guru pembimbing murid itu; tanpa rekursi RLS).
  - `pkl_murid_simpan(p_murid_id uuid, p_nama text, p_nis text, p_jurusan text, p_kelas_id uuid, p_guru uuid, p_tempat uuid, p_kontrol jsonb) returns uuid` (murid_id). Admin saja. `p_murid_id` null = murid baru (NIS terisi yang sudah ada → galat `23505`). `p_kelas_id` harus kelas tahun aktif yang menjalankan PKL; pindah kelas memperbarui keanggotaan (penempatan ikut lewat cascade). `p_guru` null: tanpa penempatan; bila penempatan sudah ada, galat `23514` "Pembimbing tidak boleh dikosongkan; pindahkan ke pembimbing lain". `p_kontrol` kunci = kolom kontrol `pkl_penempatan`; kunci tak dikenal diabaikan.
  - `pkl_murid_hapus(p_murid_id uuid) returns void`: admin; hapus penempatan tahun aktif (kunjungan dan kejadian ikut), keanggotaan tahun aktif, lalu murid bila tak punya keanggotaan lain.
  - `pkl_pindah_pembimbing(p_murid_ids uuid[], p_guru uuid) returns int`: admin; `p_guru` harus peran guru; memperbarui atau membuat penempatan tahun aktif; mengembalikan jumlah murid.
  - `pkl_pengaturan_simpan(p_kelas_id uuid, p_mulai date, p_selesai date, p_maks int, p_jadwal jsonb, p_monitoring jsonb) returns int`: admin; `p_kelas_id` null = semua kelas PKL tahun aktif; menulis `program_kelas` (mulai, selesai, pengaturan `maks_kunjungan` + kunci `jadwal_*`) dan mengganti `pkl_jadwal` (`p_monitoring` = `[{urutan,mulai,selesai}]`) dalam satu transaksi; nol kelas → galat `P0002` "Belum ada kelas PKL di tahun ajaran aktif"; mengembalikan jumlah kelas.

- [ ] **Step 1:** Tambah uji statis di `skema.test.js`: kedua aturan ada di `03-pkl.sql`; empat fungsi ada di `INVENTARIS` 04, masing-masing memuat pemeriksaan `app_peran() is distinct from 'admin'` dan dicabut dari `public, anon`. `node --test tests/unit/skema.test.js` → gagal.
- [ ] **Step 2:** Tulis SQL.
- [ ] **Step 3:** Tambah ke `uji-rls.sql` (di bawah penanda skenario 1–12 yang ada): guru B (pembimbing bukan wali) membaca murid dan keanggotaan S1 = 1 baris; guru C = 0; guru memanggil `pkl_murid_simpan` → 42501; admin: simpan murid tanpa guru, lalu `pkl_pindah_pembimbing` membuat penempatan; `pkl_pengaturan_simpan` mengubah `maks_kunjungan`; `pkl_murid_hapus` menghapus penempatan dan kunjungannya.
- [ ] **Step 4:** `node --test tests/unit/*.test.js` → hijau. README: sebut bahwa pemasangan lama cukup menjalankan ulang `03` dan `04`.
- [ ] **Step 5:** Commit `skema: akses baca pembimbing dan fungsi admin PKL`; push `main`; buat cabang `skema-baru`.

### Task 2: Penerjemah data (`pkl/bentuk.js`)

**Files:**
- Create: `src/assets/js/pkl/bentuk.js`
- Test: `tests/unit/bentuk.test.js`

**Interfaces:**
- Produces (`window.PKLBentuk`, juga `module.exports`; semua murni):
  - `KOLOM_KONTROL: string[]`
  - `murid(penempatan)` — masukan baris `pkl_penempatan` dengan `murid{id,nama,nis,jurusan}` dan `kelas{id,nama,jurusan}` tersemat; hasil `{id: penempatan.id, penempatan_id, murid_id, kelas_id, nama, nis, kelas: kelas.nama, prodi: murid.jurusan || kelas.jurusan, pembimbing_id: guru_id, tempat_id, ...KOLOM_KONTROL, diperbarui_pada}`
  - `muridTanpaPembimbing(keanggotaan)` — bentuk sama; `id = murid_id`, `penempatan_id: null`, `pembimbing_id: null`, kolom kontrol null
  - `kunjungan(baris)` / `kejadian(baris)` — `penempatan_id`→`siswa_id`, `guru_id`→`pembimbing_id`, kolom lain tetap
  - `kunjunganKeDb(nilai)` / `kejadianKeDb(nilai)` — kebalikannya; kunci tak dikenal dibuang
  - `barisRpc(baris)` — hasil `pkl_progres`/`pkl_tabel_kontrol`: `guru_id`→`pembimbing_id`, `guru_nama`→`pembimbing_nama`, `jurusan`→`prodi`
  - `periodePerKelas(programKelas, jadwal)` → `{ [kelas_id]: {mulai, selesai, maks_kunjungan, jadwal_penerjunan_mulai, jadwal_penerjunan_selesai, jadwal_penarikan_mulai, jadwal_penarikan_selesai, jadwal_monitoring: [{urutan,mulai,selesai}]} }`; `maks_kunjungan` bawaan 10; string kosong = null
  - `periodeUmum(peta)` → periode yang paling banyak dipakai kelas (untuk teks ringkasan), null bila kosong

- [ ] **Step 1:** Uji: pemetaan tiap fungsi dengan satu contoh lengkap; `prodi` jatuh ke jurusan kelas; `kunjunganKeDb({siswa_id:'p1', pembimbing_id:'g1', asing:1})` = `{penempatan_id:'p1', guru_id:'g1'}`; `periodePerKelas` dua kelas berbeda `maks_kunjungan` (10 bawaan dan "6" teks) dan jadwal monitoring masing-masing; masukan `[]` → `{}` dan `periodeUmum({}) === null`; `muridTanpaPembimbing` `id === murid_id`.
- [ ] **Step 2:** `node --test tests/unit/bentuk.test.js` → gagal. **Step 3:** Tulis modul. **Step 4:** hijau.
- [ ] **Step 5:** Commit `pkl: penerjemah baris skema terpadu`.

### Task 3: Login PKL dan KI

**Files:**
- Modify: `src/assets/js/pkl/auth.js`, `src/assets/js/ki/auth.js`, `src/assets/js/pkl/masuk.js`, `src/assets/js/pkl/rute.js`, `src/assets/js/pkl/kepala.js`, `src/assets/js/pkl/cache.js`, halaman di `src/PKL/**` dan `src/KI/**` yang memeriksa peran
- Test: `tests/unit/auth.test.js`, `tests/unit/ki-auth.test.js`, `tests/unit/rute.test.js`, `tests/unit/cache.test.js`

**Interfaces:**
- Produces: `PKLAuth.emailDariId` memakai `@humas.local`; `PKLAuth.profil()` → `{id, nama, peran, nomor_induk}` dari `akun`; `bolehMasuk` = `guru|admin`; `tujuanPeran('guru') === '/PKL/pembimbing/'`. Semua pemeriksaan `'pembimbing'` sebagai **nilai peran** menjadi `'guru'` (cari dengan `grep -rn "'pembimbing'" src`). `KIAuth`: domain `@humas.local`, tabel `akun`, peran tetap `siswa|guru|admin`; `storageKey` `ki-auth-token` tetap. Versi cache PKL dinaikkan sehingga entri lama diabaikan.

- [ ] **Step 1:** Ubah uji ke nilai baru; tambah: `bolehMasuk('pembimbing') === false`; KI membaca `akun`; entri cache versi lama dibaca `null`. → gagal.
- [ ] **Step 2:** Ubah kode. **Step 3:** `node --test tests/unit/*.test.js` hijau.
- [ ] **Step 4:** Commit `pkl, ki: login memakai tabel akun dan domain humas.local`.

### Task 4: Aturan kunjungan per kelas (`monitor.js`, `kontrol.js`)

**Files:**
- Modify: `src/assets/js/pkl/monitor.js`, `src/assets/js/pkl/kontrol.js`
- Test: `tests/unit/monitor.test.js`, `tests/unit/kontrol.test.js`

**Interfaces:**
- Consumes: bentuk periode dari `PKLBentuk.periodePerKelas`.
- Produces:
  - `PKLMonitor.untuk(periode)` → objek dengan API `PKLMonitor` yang bergantung periode (`ambilPeriode, jendela, jadwalAktif, urutanMonitoring, kuota, alasanTidakBisa, jenisTersedia, jenisAwal`, ringkasan tempat, dan validasi form) terikat pada periode itu; tidak mengubah keadaan modul. `periode` null → bawaan modul.
  - `PKLMonitor.aturPeriodeKelas(peta)` dan `PKLMonitor.untukKelas(kelasId)` → `untuk(peta[kelasId] || null)`; `aturPeriode` lama tetap (bawaan).
  - `PKLKontrol.aturPeriodeKelas(peta)`; fungsi peringatan/ringkasan memakai periode `murid.kelas_id` bila ada.
  - Ringkasan tempat dengan murid dari beberapa kelas menghitung kuota tiap murid dengan aturan kelasnya.

- [ ] **Step 1:** Uji: dua periode (maks 4 dan 10), riwayat 4 kunjungan → `untukKelas('a').kuota(k).penuh === true`, `untukKelas('b')` false; memanggil `untuk` tidak mengubah `PKLMonitor.ambilPeriode()`; jendela monitoring-1 berbeda per kelas; peringatan kontrol memakai tanggal mulai kelas murid; tempat berisi murid dua kelas: satu penuh, satu belum. → gagal.
- [ ] **Step 2:** Implementasi (satu cara hitung, parameter periode; jangan menyalin fungsi). **Step 3:** semua uji unit hijau, uji lama tanpa diubah.
- [ ] **Step 4:** Commit `pkl: masa dan batas kunjungan per kelas`.

### Task 5: Lapisan data dan halaman pembimbing/DUDI

**Files:**
- Modify: `src/assets/js/pkl/data.js`, `checklist.js`, `langkah.js`, `walas.js`, `draf.js`, `tautan-dudi.js`, `dudi.js`, halaman `src/PKL/{index.html,pembimbing/,dudi/}` (tambah `bentuk.js` sebelum `data.js`)
- Test: `tests/unit/data.test.js` (baru; muat `data.js` di `vm` dengan klien Supabase tiruan yang merekam kueri), `tests/unit/draf.test.js`

**Interfaces:**
- Consumes: Task 1–4.
- Produces: `PKLData` dengan nama dan bentuk hasil yang sama seperti sekarang.
  - Tabel: `pkl_penempatan` (dengan `murid`, `kelas!inner(…, tahun_ajaran!inner(aktif))`), `pkl_tempat`, `pkl_kunjungan`, `pkl_kejadian`; RPC `pkl_progres`, `pkl_tabel_kontrol`, `pkl_tautan_buat`, `pkl_tautan_cabut`, `pkl_dudi_ambil`, `pkl_dudi_isi`; tabel `pkl_tempat_tautan`; bucket `pkl-bukti`.
  - Peran guru: daftar bimbingan difilter `guru_id = id sendiri`; admin tanpa filter.
  - `muatPeriode()` membaca `program_kelas` (program `pkl`, kelas tahun aktif) + `pkl_jadwal`, memanggil `aturPeriodeKelas`, dan `aturPeriode(periodeUmum)`.
  - `kelasWalasSaya()` = nama `kelas` tahun aktif dengan `wali_id` = id sendiri.
  - Pemanggil kuota/jadwal memakai `PKLMonitor.untukKelas(murid.kelas_id)`.
  - Fungsi alur laporan siswa (`kirimLaporan`, `punyaPembimbing`, `statusLaporanSaya`, `ambilLaporan`, `tambahCatatan`, `ubahStatus`, `urlBerkas`, `daftarSiswaBimbinganLama`) melempar `Error('Fitur laporan siswa belum tersedia.')`.
  - `draf.js`: kunci penyimpanan berversi baru; data versi lama dibuang diam-diam.

- [ ] **Step 1:** Uji `data.test.js`: sebagai guru, kueri penempatan memuat `eq('guru_id', <id>)` dan filter tahun aktif; sebagai admin tidak ada filter guru; `simpanKunjungan('p1', {...})` menyisipkan `penempatan_id:'p1', guru_id:<id>`; `simpanKunjunganBanyak` memakai guru per murid bila diberikan; hasil daftar berbentuk `{murid, tempat, kunjungan, kejadian}` dengan `kunjungan[0].siswa_id === murid.id`; tanpa baris `program_kelas` → `muatPeriode()` null tanpa melempar. `draf.test.js`: antrean tersimpan di kunci lama tidak dibaca. → gagal.
- [ ] **Step 2:** Implementasi. **Step 3:** `node --test tests/unit/*.test.js` hijau; `grep -rnE "from\('(siswa|profil|kunjungan|log_kejadian|tempat_pkl|tempat_tautan|walas_kelas|pkl_periode|bimbingan|laporan|catatan)'\)|bukti-kunjungan" src/assets/js/pkl --include=*.js` hanya menyisakan `admin.js`.
- [ ] **Step 4:** Commit `pkl: lapisan data, halaman pembimbing, dan DUDI memakai skema terpadu`.

### Task 6: Admin — data, akun, murid, riwayat, plotting

**Files:**
- Modify: `src/assets/js/pkl/admin.js`, `src/PKL/admin/index.html`
- Test: `tests/unit/admin.test.js`

**Interfaces:**
- Consumes: Task 1, 2, 4, 5.
- Produces:
  - Pemuatan menyusun `data.{profil, siswa, tempat, kunjungan, kejadian, kelas, periodeKelas, riwayat, tautan}`: `profil` dari `akun` (`peran` admin|guru, tanpa `prodi`); `siswa` = penempatan tahun aktif ditambah anggota kelas PKL tanpa penempatan (`muridTanpaPembimbing`).
  - Tab dan form laporan dihapus. Form Murid: kelas dipilih dari `data.kelas` (`kelas_id`), NIS, jurusan, pembimbing opsional, tempat, kolom kontrol.
  - Simpan/hapus murid lewat `pkl_murid_simpan` / `pkl_murid_hapus` (konfirmasi hapus menyebut kunjungan dan kejadian ikut terhapus); Plotting lewat `pkl_pindah_pembimbing`; akun lewat `app_akun_buat` / `app_akun_ganti_sandi` / `app_akun_hapus`, ubah nama pada `akun`; kunjungan/kejadian baru memakai pembimbing penempatan, murid tanpa pembimbing tidak bisa dipilih.
  - Riwayat membaca `jejak_audit`; label untuk nama tabel dan kolom baru.
  - Tanpa tahun ajaran aktif: pesan "Belum ada tahun ajaran aktif. Impor data lebih dulu." tanpa galat mentah.
  - Ekspor, rekap, pengingat, ringkasan memakai aturan kelas murid (`untukKelas`).

- [ ] **Step 1:** Ubah `admin.test.js` ke bentuk baru; tambah: murid tanpa pembimbing masuk daftar dan hitungan "belum ada pembimbing", tidak ada di pilihan form kunjungan; form Murid mewajibkan `kelas_id`, bukan pembimbing; `definisiTab` tanpa laporan; label riwayat `pkl_penempatan` = "Penempatan". → gagal.
- [ ] **Step 2:** Implementasi. **Step 3:** uji unit hijau; grep Task 5 tidak menyisakan satu pun.
- [ ] **Step 4:** Commit `pkl admin: data, akun, murid, plotting, riwayat memakai skema terpadu`.

### Task 7: Admin — tab Kelas dan Pengaturan per kelas

**Files:**
- Modify: `src/assets/js/pkl/admin.js`, `src/PKL/admin/index.html`
- Test: `tests/unit/admin.test.js`

**Interfaces:**
- Produces:
  - Tab "Wali kelas" → "Kelas": baris dari `data.kelas` tahun aktif (nama, jurusan, jumlah murid, wali); ganti wali = update `kelas.wali_id` (kosong = null); form tambah kelas (nama, jurusan) menyisipkan kelas tingkat 12 tahun aktif. `daftarWalas(data)` → `[{kelas_id, kelas, jurusan, jumlah, wali_id}]`.
  - Pengaturan: pilihan "Berlaku untuk" (`#p-kelas`, nilai kosong = semua kelas PKL); mengisi form dari `periodeKelas`; bila "semua" dan kelas berbeda-beda, tampilkan "Pengaturan antar kelas berbeda; menyimpan akan menyamakan semuanya."; simpan lewat `pkl_pengaturan_simpan`. Fungsi murni `argumenPengaturan(isian)` → objek argumen RPC, dan `periodeBeda(peta)` → boolean.

- [ ] **Step 1:** Uji `daftarWalas`, `argumenPengaturan` (kelas kosong → `p_kelas_id: null`; jadwal kosong tidak dikirim sebagai string kosong), `periodeBeda`. → gagal.
- [ ] **Step 2:** Implementasi. **Step 3:** hijau. **Step 4:** Commit `pkl admin: tab Kelas dan pengaturan per kelas`.

### Task 8: Impor Lembar Kontrol ke skema terpadu

**Files:**
- Create: `supabase/skema/impor/impor_lembar_skema.py`, `supabase/skema/impor/test_impor_lembar_skema.py`
- Modify: `supabase/skema/impor/impor_skema.py` (hanya bila perlu agar blok SQL dan laporannya dapat dipakai ulang), `supabase/skema/README.md`

**Interfaces:**
- Consumes: `supabase/impor/impor_lembar.py` (`baca_lembar`, `validasi_lembar`, `tambah_info_tempat`, `username_guru`, `prodi_dari_kelas`) dan `impor_skema.py` (`buat_sql`, pola `_laporan`, `daftar-sandi.csv`).
- Produces: CLI `python supabase/skema/impor/impor_lembar_skema.py lembar.xlsx --tahun 2026/2027 [--panitia "Nama=user;…"] [--info-tempat master.xlsx] [--keluar DIR]` → `impor-lembar-skema.sql`, `daftar-sandi.csv`. `ubah_lembar(data, tahun, panitia) -> (data_skema, kontrol, kejadian)`; `buat_sql_lembar(...) -> str`.
  - Kelas tingkat 12, jurusan dari nama kelas; akun guru peran `guru`, panitia `admin`; minimal satu `--panitia` bila database belum punya admin dilaporkan sebagai `peringatan`.
  - Kolom kontrol diisi hanya pada penempatan yang masih kosong (impor ulang tidak menimpa isian guru).
  - Murid tanpa guru tetap diimpor (tanpa penempatan) dan dilaporkan; kolom kontrolnya dilaporkan tidak tersimpan.
  - Kejadian tidak digandakan saat diulang. SQL berakhir dengan `select` laporan.

- [ ] **Step 1:** Uji (data contoh buatan, tanpa data asli): pemetaan guru → akun `guru`; dua guru bernama mirip → nomor induk unik; kolom kontrol muncul di SQL dengan `coalesce` yang mempertahankan isi lama; nama `D'Arc` aman; murid tanpa guru → tanpa penempatan + baris laporan; kejadian disisipkan dengan `not exists`; galat validasi → keluar 1 tanpa berkas; pernyataan terakhir `select`; domain `@humas.local` saja. → gagal.
- [ ] **Step 2:** Implementasi. **Step 3:** `python -m unittest discover -s supabase/skema/impor` hijau; hapus `__pycache__`.
- [ ] **Step 4:** Commit `skema: impor lembar kontrol PKL`.

### Task 9: Uji DOM, panduan peralihan, pratinjau

**Files:**
- Modify: `tests/dom/{harness,admin,detail-dudi,a11y,checklist}.test.js` (dan `harness.js`), `supabase/skema/PERALIHAN.md`, `README.md`
- Create: `supabase/skema/UJI-PRATINJAU.md`

**Interfaces:**
- Produces: `PERALIHAN.md` mengikuti bagian "Peralihan" di rancangan, termasuk syarat sebelum `99` (halaman PKL **dan login KI**), SQL manual untuk mengosongkan `pkl_kunjungan` dan `pkl_kejadian` hasil percobaan (dengan peringatan, hanya sebelum peralihan) serta foto bucket `pkl-bukti` lewat dashboard, penggabungan cabang, dan `git revert` untuk kembali. `UJI-PRATINJAU.md`: daftar periksa per peran (admin, pembimbing, pembimbing sekaligus wali, wali saja, DUDI lewat tautan, siswa KI).

- [ ] **Step 1:** Sesuaikan data tiruan uji DOM ke tabel baru; `cd tests/dom && npm test` hijau.
- [ ] **Step 2:** Tulis dokumen. **Step 3:** `node --test tests/unit/*.test.js`, `npm test` di `tests/dom`, unittest Python, `node scripts/build.mjs` → semua berhasil.
- [ ] **Step 4:** Commit `docs: peralihan dan uji pratinjau`; push cabang `skema-baru` (bukan `main`).
