# Data Diri Siswa KI — Rencana Implementasi

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Siswa peserta KI mengisi data diri; wali kelas melihat siswa kelasnya; admin melihat semua dan mengunduh rekap.

**Architecture:** Satu berkas SQL baru (`05-ki.sql`) dengan tabel ber-RLS dan fungsi daftar peserta. Satu modul JS murni untuk aturan isian, dipakai dua halaman statis baru di `src/KI/`.

**Tech Stack:** HTML/JS statis (`src/` → `dist/`), supabase-js, SQL Postgres, `node --test`, jsdom (`tests/dom`).

**Spec:** `docs/superpowers/specs/2026-12-02-ki-data-diri-design.md` (disetujui: hanya wali kelas dan admin yang melihat).

## Global Constraints

- Data hanya terbaca oleh: siswa pemiliknya, wali kelas tahun ajaran aktif, dan admin. `anon` dicabut.
- Isi data diri tidak disalin ke `jejak_audit` dan tidak ditulis ke log, cache browser, atau URL.
- SQL idempoten, dijalankan pemilik; pelaksana tidak menjalankan SQL. Fungsi `security definer` memakai `set search_path` dan dicabut dari `public, anon`.
- `if` PL/pgSQL yang memuat `case` wajib mengurungnya (diuji di `skema.test.js`).
- Tanpa `service_role` atau data siswa asli di repo.
- Isian: `no_wa`, `ukuran_kaos` (S, M, L, XL, XXL, XXXL), `riwayat_penyakit`, `alergi_makanan`, `obat_khusus` (1-500), `nama_ortu` (1-120), `wa_ortu`; nomor WA `^\+?[0-9]{9,15}$` sesudah spasi, titik, strip, kurung dibuang. Semua wajib.
- Halaman berada di `main` (halaman baru, tidak mengubah PKL). Commit diakhiri `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

1. `05-ki.sql` belum dijalankan: halaman menampilkan pesan jelas, bukan galat mentah (Task 3).
2. Akun siswa yang bukan peserta KI (bukan kelas berprogram KI) membuka formulir: pesan jelas, tanpa formulir (Task 3).
3. Nomor WA ditulis `0812-3456 7890` atau `+62 812 ...`: diterima dan disimpan rapi (Task 2).
4. Sel unduhan yang diawali `=`/`+`/`-`/`@` tidak dijalankan sebagai rumus di Excel (Task 2).
5. Sesi guru yang bukan wali kelas mana pun membuka daftar peserta: daftar kosong berpesan (Task 1, 3).

---

### Task 1: Database (`05-ki.sql`)

**Files:**
- Create: `supabase/skema/05-ki.sql`, `supabase/skema/tests/uji-ki.sql`
- Modify: `tests/unit/skema.test.js` (INVENTARIS dan uji baru), `supabase/skema/README.md`

**Interfaces:**
- Consumes: `app_peran()`, `app_murid_id()`, tabel `murid`, `keanggotaan_kelas`, `kelas`, `tahun_ajaran`, `program`, `program_kelas`.
- Produces:
  - `ki_data_diri(murid_id uuid primary key references murid on delete cascade, no_wa, ukuran_kaos, riwayat_penyakit, alergi_makanan, obat_khusus, nama_ortu, wa_ortu text not null + check, diperbarui_pada timestamptz, diperbarui_oleh uuid)`; pemicu `ki_jaga_data_diri` mengisi `diperbarui_*` dan melarang bukan-admin mengganti `murid_id`.
  - `ki_peserta_aktif(p_murid uuid) returns boolean` (anggota kelas berprogram `ki` aktif, tahun aktif); `ki_wali_aktif(p_murid uuid) returns boolean` (pemanggil wali kelas itu).
  - RLS: admin semua; siswa select/insert/update baris `app_murid_id()` bila `ki_peserta_aktif`; wali select bila `ki_wali_aktif`. Tanpa pemicu `jejak_*`.
  - `ki_daftar_peserta() returns table(murid_id uuid, nis text, nama text, kelas_id uuid, kelas text, lengkap boolean, no_wa text, ukuran_kaos text, riwayat_penyakit text, alergi_makanan text, obat_khusus text, nama_ortu text, wa_ortu text, diperbarui_pada timestamptz)`: admin semua peserta; guru hanya kelas yang ia walikan; lainnya nol baris.

- [ ] **Step 1:** Uji statis: inventaris `05-ki.sql`; tidak ada `jejak_ki`; `ki_daftar_peserta` menyaring `app_peran()` dan `wali_id`; `uji-ki.sql` diawali `begin;`, diakhiri `rollback;`, melempar ringkasan `UJI-KI`. → gagal.
- [ ] **Step 2:** Tulis SQL dan `uji-ki.sql` (pola bantu sama dengan `uji-rls.sql`, mandiri). Skenario: siswa isi dan ubah miliknya; siswa tidak membaca/menulis milik siswa lain; siswa kelas X ditolak; wali membaca kelasnya, tidak bisa mengubah; guru lain nol baris; wali tahun lalu nol baris; admin semua; anon ditolak; nomor WA salah ditolak (23514); `jejak_audit` tidak memuat teks riwayat penyakit uji.
- [ ] **Step 3:** `node --test tests/unit/*.test.js` hijau. Commit `ki: tabel data diri siswa dan aturan aksesnya`.

### Task 2: Aturan isian dan akses data (`ki/data-diri.js`)

**Files:**
- Create: `src/assets/js/ki/data-diri.js`
- Modify: `src/assets/js/ki/auth.js`
- Test: `tests/unit/ki-data-diri.test.js`, `tests/unit/ki-auth.test.js`

**Interfaces:**
- Produces:
  - `KIAuth.klien()` dan `KIAuth.profil() -> Promise<{id,nama,peran}|null>`.
  - `KIData` (juga `module.exports`): `UKURAN: string[]`, `rapikanNomor(s) -> string`, `validasi(isian) -> {ok, galat, nilai}`, `lengkap(baris) -> boolean`, `saring(daftar, {kata, kelas, status}) -> baris[]`, `rekapKaos(daftar) -> [[ukuran, jumlah]]` (hanya yang lengkap), `csv(daftar) -> string` (CRLF, kutip digandakan, awalan rumus diberi apostrof), `muatSaya(klien) -> Promise<{murid, data, peserta}>`, `simpan(klien, muridId, nilai) -> Promise` (upsert `ki_data_diri`), `daftarPeserta(klien) -> Promise<baris[]>` (RPC), `pesanGalat(e) -> string` (tabel/fungsi belum ada → "Fitur belum dipasang di database. Hubungi Humas.").

- [ ] **Step 1:** Uji: `rapikanNomor('0812-3456 7890') === '081234567890'`, `+62 812 3456 7890` diterima; nomor 8 digit, ukuran `XS`, isian kosong/spasi, teks 501 ditolak per kolom; `csv` menetralkan `=1+1` dan `+62...`; `rekapKaos` urut ukuran; `muatSaya` memakai tabel `murid`, `ki_data_diri`, `rpc ki_peserta_aktif`; `pesanGalat({code:'PGRST205'})` dan `PGRST202`. → gagal.
- [ ] **Step 2:** Implementasi. **Step 3:** hijau. **Step 4:** Commit `ki: aturan isian dan akses data diri`.

### Task 3: Halaman siswa, daftar peserta, dan menu KI

**Files:**
- Create: `src/KI/data-diri/index.html`, `src/KI/peserta/index.html`, `src/assets/js/ki/halaman-data-diri.js`, `src/assets/js/ki/halaman-peserta.js`, `src/assets/css/ki.css` (bila `portal.css` tidak cukup)
- Modify: `src/KI/index.html`
- Test: `tests/dom/ki.test.js`, `tests/dom/package.json`

**Interfaces:**
- Consumes: Task 2.
- Produces: kedua halaman wajib masuk (pola `src/KI/index.html`). Siswa: formulir berlabel, tombol "Tidak ada" untuk tiga isian kesehatan, penanda Lengkap/Belum lengkap, kalimat "Data ini hanya terlihat oleh Anda, wali kelas, dan admin Humas."; bukan peserta → pesan tanpa formulir. Peserta (guru/admin; siswa dialihkan ke `/KI/data-diri/`): tabel nama, kelas, status; pencarian, saring kelas dan status; rincian per siswa; admin: rekap kaos dan "Unduh CSV". Beranda KI: kartu "Data Diri Saya" (siswa) atau "Data Peserta" (guru, admin), keterangan "sedang disiapkan" hanya untuk alat laporan. Teks dari database lewat `textContent`.

- [ ] **Step 1:** Uji DOM: siswa menyimpan isian sah; isian salah menandai kolom dan tidak menyimpan; bukan peserta; database belum dipasang → pesan; wali melihat hanya baris dari RPC dan tanpa tombol unduh; guru tanpa kelas → daftar kosong berpesan; admin ada rekap dan unduhan; tanpa galat JavaScript. → gagal.
- [ ] **Step 2:** Implementasi. **Step 3:** `npm test` di `tests/dom`, uji unit, `node scripts/build.mjs` → berhasil.
- [ ] **Step 4:** Commit `ki: halaman data diri dan daftar peserta`.

### Task 4: Contoh impor kelas XI dan panduan

**Files:**
- Create: `supabase/skema/impor/buat_templat_ki.py`, `supabase/skema/impor/test_buat_templat_ki.py`
- Modify: `supabase/skema/README.md`

**Interfaces:**
- Produces: `python supabase/skema/impor/buat_templat_ki.py <tujuan.xlsx>` menulis sheet `Akun`, `Kelas`, `Murid` berjudul kolom sesuai `impor_skema.KOLOM`, tanpa baris data, kolom NIS berformat teks; menolak menimpa berkas yang ada.

- [ ] **Step 1:** Uji: sheet dan judul kolom; berkas yang ada tidak ditimpa; templat terisi satu contoh lolos `impor_skema.validasi`. → gagal.
- [ ] **Step 2:** Implementasi; README: urutan `05-ki.sql` → `tests/uji-ki.sql` → impor kelas XI dengan `--keluar supabase/skema/impor/hasil/ki`.
- [ ] **Step 3:** unittest hijau; commit `ki: templat Excel kelas XI dan panduan`; push `main`.
