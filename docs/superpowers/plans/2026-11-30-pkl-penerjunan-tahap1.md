# Sistem Kontrol Penerjunan PKL — Tahap 1 (Data dan Guru) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Guru pembimbing melihat murid bimbingannya dengan status penerjunan dan peringatan, mengisi kolom kontrol (jurnal, status PKL, penyerahan, MoU, BA, kendala, tindak lanjut), mencatat kunjungan (per murid atau sekaligus satu tempat) dan kejadian; data awal 117 murid, 25 guru, dan tempat PKL dimuat sekali dari lembar kontrol.

**Architecture:** Skema Supabase diperluas (`tempat_pkl`, kolom kontrol di `siswa`, `log_kejadian`) dengan RLS + pemicu yang membatasi kolom yang boleh diubah guru. Logika murni (peringatan, ringkasan, validasi) di modul yang diuji Node. Halaman guru yang ada diperkaya. Impor awal berupa skrip Python yang membuat SQL (tanpa `service_role`).

**Tech Stack:** HTML/CSS/JS statis, Supabase (Postgres/Auth), `node --test`, Python (`unittest`, `openpyxl`), skrip API Node untuk uji RLS nyata.

**Spec:** `docs/superpowers/specs/2026-11-30-pkl-penerjunan-sistem-design.md` (juga: `2026-11-30-pkl-monitoring-kunjungan-design.md`)

## Global Constraints

- Peran: `pembimbing` (guru) dan `admin` (= panitia Humas, tampil "Panitia"); murid tanpa akun.
- Guru hanya mengubah pada murid yang `pembimbing_id`-nya dirinya, dan hanya kolom: `buku_jurnal`, `tgl_ambil_jurnal`, `status_pkl`, `tgl_mulai_pkl`, `penyerahan_resmi`, `tgl_penyerahan`, `mou`, `ba`, `kendala`, `tindak_lanjut`. Nama, kelas, prodi, nis, `pembimbing_id`, `tempat_id`, `bpjs` hanya admin. Dijaga database (pemicu), bukan hanya tampilan.
- Daftar pilihan (dijaga `check`): `status_pkl` ∈ {Sudah mulai PKL; Belum mulai - belum tuntas; Menyusul - pembinaan; Menunggu tempat baru; Kegiatan pengganti; Pindah tempat; Mengundurkan diri}; `mou` ∈ {Sudah TTD dan kembali; Draf ditinggal di DUDI; Belum; Ikut MoU teman satu tempat}; `bpjs` ∈ {Terdaftar; Terdaftar (kode susulan); Belum - proses Dukcapil; Belum terdaftar}; `buku_jurnal`, `penyerahan_resmi`, `ba` ∈ {Sudah; Belum}; `log_kejadian.status` ∈ {Proses; Selesai}; `butuh_bantuan` boolean.
- Murid unik per (`nama`, `kelas`); `nis` boleh kosong; `kelas` wajib; `prodi` diturunkan dari kelas (TKR, TSM, DKV, RPL, TITL).
- Periode penerjunan: 2026-11-23 sampai 2027-04-02.
- Peringatan otomatis (usulan, dihitung klien): belum mulai PKL setelah tanggal penerjunan; BPJS "Belum terdaftar" atau "Belum - proses Dukcapil"; kendala terisi tanpa tindak lanjut; kejadian `butuh_bantuan` berstatus Proses; tidak dikunjungi > 30 hari sejak 2026-11-23 atau sejak kunjungan terakhir.
- Tanpa `service_role key` di repo/browser. **Nama dan catatan murid tidak boleh masuk git, log, atau dokumen**: berkas hasil impor dan lembar sumber hanya di folder yang di-ignore git.
- Semua teks dari database lewat `textContent`. Migrasi aman diulang. Teks UI Indonesia; gaya mengikuti `portal.css` dan halaman PKL yang ada.
- Commit langsung ke `main` dengan `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`; push setelah Task 7 lolos.
- **Sebelum Task 4 (tugas pertama yang mengubah tampilan) diserahkan, perbarui `.superpowers/sdd/<plan>/checklist.md` lewat `ui-consistency:finding-patterns` untuk tabel/daftar dengan filter, lencana status, dan formulir banyak kolom; Task 4–5 dibangun dan diperiksa terhadapnya.**

## Review Focus

1. Guru mengubah `bpjs`, `pembimbing_id`, `tempat_id`, nama, atau kelas: ditolak dan nilai tak berubah.
2. Guru A mengubah kolom kontrol, kejadian, atau kunjungan murid guru B: 0 baris/ditolak.
3. `status_pkl` = "Selesai" atau `bpjs` bebas: ditolak server dan formulir.
4. Murid tanpa tempat atau dengan semua kolom kontrol kosong tampil tanpa galat atau "undefined".
5. Guru mengubah `tanggapan_panitia` atau `status` kejadian: ditolak; kejadian guru lain tak terlihat.
6. Impor: gelar dan apostrof pada nama guru, dua guru nama depan sama (bentrok nama pengguna), murid ganda (nama+kelas), tanggal `dd/mm/yyyy` dan sel kosong, nilai pilihan salah ketik atau spasi berlebih, murid tanpa guru: pesan berisi nomor baris.
7. Guru tanpa murid; pencarian dengan karakter `<`, `%`, `'`; 12+ murid pada satu guru.
8. Kunjungan "sekalian satu tempat": satu murid yang dicentang bukan milik guru → seluruh simpanan gagal (atomik), bukan sebagian.
9. Akun `admin` memakai halaman guru: melihat semua murid tanpa galat.

---

## File Structure

| File | Tanggung jawab |
|---|---|
| `supabase/migrasi-penerjunan.sql` | `tempat_pkl`, kolom kontrol `siswa`, `log_kejadian`, pemicu, RLS, grant (aman diulang) |
| `supabase/data-contoh-uji.sql` (ubah) | Data contoh uji sesuai skema baru |
| `supabase/tests/uji-api-penerjunan.mjs` | Uji RLS nyata (akun dummy) |
| `assets/js/pkl-kontrol.js` | Logika murni: opsi, `peringatanMurid`, `ringkasStatus`, `validasiKontrol`, `validasiKejadian`, `cari` |
| `tests/pkl-kontrol.test.js` | Uji Node modul di atas |
| `assets/js/pkl-data.js` (ubah) | Baca murid+tempat, simpan kontrol, kejadian, kunjungan banyak murid |
| `PKL/pembimbing/index.html`, `assets/js/pkl-pembimbing.js` (ubah) | Daftar murid: ringkasan status, filter, pencarian, lencana |
| `PKL/pembimbing/siswa/index.html`, `assets/js/pkl-siswa.js` (ubah) | Detail: kontrol, kejadian, kunjungan (+ teman satu tempat) |
| `supabase/impor/impor_lembar.py`, `test_impor_lembar.py` | Impor awal dari lembar kontrol + akun guru + panitia |

---

### Task 1: Migrasi skema + RLS + uji API

**Files:**
- Create: `supabase/migrasi-penerjunan.sql`, `supabase/tests/uji-api-penerjunan.mjs`
- Modify: `supabase/data-contoh-uji.sql`

**Interfaces:**
- Produces: `tempat_pkl(id uuid pk, nama text unique not null, alamat, kontak, pendamping)`; `siswa` ditambah `kelas text not null`, `nis` nullable, `tempat_id uuid → tempat_pkl`, `buku_jurnal`, `tgl_ambil_jurnal date`, `status_pkl`, `tgl_mulai_pkl date`, `penyerahan_resmi`, `tgl_penyerahan date`, `mou`, `ba`, `bpjs`, `kendala text`, `tindak_lanjut text`, `diperbarui_pada timestamptz default now()`, `diperbarui_oleh uuid`; kolom `tempat_nama/alamat/kontak/pendamping` dihapus; `unique (nama, kelas)`; `log_kejadian(id, tanggal date, siswa_id → siswa on delete cascade, pembimbing_id → profil, kejadian text not null, tindakan text default '', butuh_bantuan boolean default false, status text default 'Proses', tanggapan_panitia text default '', dibuat_pada, diubah_pada)`. Dipakai Task 2–7.

- [ ] **Step 1: Tulis `uji-api-penerjunan.mjs`** (pola `uji-api-monitoring.mjs`: login `pem-uji`/`pem-uji2`, `cek()`, keluar 1 bila gagal). Skenario: (a) guru melihat murid miliknya dengan `tempat_pkl` terbaca dan tidak melihat milik guru lain; (b) guru `PATCH` `status_pkl`, `buku_jurnal`, `kendala` muridnya → berhasil dan `diperbarui_pada` maju, `diperbarui_oleh` = id guru; (c) guru `PATCH` `bpjs`/`pembimbing_id`/`tempat_id`/`nama`/`kelas` → ditolak, nilai tetap; (d) guru 2 `PATCH` murid guru 1 → 0 baris; (e) `status_pkl` 'Selesai', `mou` 'x', `bpjs` 'x' → ditolak; (f) guru insert/delete murid → ditolak; (g) guru insert `log_kejadian` untuk muridnya → 201, untuk murid guru lain → ditolak; `PATCH` `tanggapan_panitia`/`status` → ditolak, `PATCH` `kejadian`/`tindakan` miliknya → berhasil; guru 2 tidak melihat kejadian itu; hapus ditolak; (h) guru membaca `tempat_pkl` hanya tempat muridnya; insert/update `tempat_pkl` ditolak; (i) anon tidak melihat `tempat_pkl`/`log_kejadian`. Data sementara dibersihkan lewat penghapusan data contoh/akun dummy.
- [ ] **Step 2: Jalankan** `node supabase/tests/uji-api-penerjunan.mjs` — Expected: GAGAL (tabel `tempat_pkl` belum ada, `PGRST205`).
- [ ] **Step 3: Tulis `supabase/migrasi-penerjunan.sql`:** (1) buat `tempat_pkl`; (2) blok `do $$` yang, bila kolom `tempat_nama` ada, menyalin tempat unik ke `tempat_pkl`, mengisi `siswa.tempat_id`, lalu `drop column` keempat kolom `tempat_*`; (3) `alter table siswa`: `nis` drop not null, tambah kolom kontrol dengan `check` sesuai Global Constraints, `unique (nama, kelas)`, `kelas set not null` (isi `'-'` bila kosong); (4) pemicu `siswa_kontrol` BEFORE UPDATE: bila `peran_saya()` ≠ `'admin'` dan `auth.uid()` tidak null, tolak (`errcode 42501`) perubahan pada `nis, nama, kelas, prodi, pembimbing_id, tempat_id, bpjs`; selalu `diperbarui_pada := now()`, `diperbarui_oleh := auth.uid()`; (5) `log_kejadian` + pemicu: guru tak boleh mengubah `tanggapan_panitia`, `status`, `siswa_id`, `pembimbing_id`; `diubah_pada := now()`; (6) RLS: `tempat_pkl` select bila ada murid milik `auth.uid()` dengan `tempat_id` itu atau admin, tulis hanya admin; `siswa` update untuk pembimbing pemilik (`using`/`with check pembimbing_id = auth.uid()`), admin insert/update/delete semua; `log_kejadian` select bila `memiliki_siswa(siswa_id)` atau admin, insert/update oleh pembimbing pemilik (`pembimbing_id = auth.uid()` saat insert), admin update; tanpa delete bagi guru; (7) grant: `select` `tempat_pkl`, `select, insert, update, delete` `siswa` (RLS membatasi), `select, insert, update` `log_kejadian`.
- [ ] **Step 4: Perbarui `data-contoh-uji.sql`** (dua tempat + dua murid contoh untuk `pem-uji`/`pem-uji2` dengan kolom baru, nis kosong) dan komentar pembersihan; pemilik menjalankan migrasi dan data contoh (dikerjakan di Task 7).
- [ ] **Step 5: Jalankan skrip uji** (Task 7 setelah pemilik menjalankan migrasi) — Expected: `SEMUA LULUS`. Perbaiki migrasi bila ada `FAIL`.
- [ ] **Step 6: Commit** `git add supabase && git commit -m "PKL: migrasi skema penerjunan (tempat, kolom kontrol, kejadian) dengan RLS dan uji API"`

---

### Task 2: Logika murni kontrol, peringatan, dan ringkasan + uji

**Files:**
- Create: `assets/js/pkl-kontrol.js`, `tests/pkl-kontrol.test.js`

**Interfaces:**
- Produces (`window.PKLKontrol`, juga `module.exports`):
  - `OPSI: {status_pkl:string[], mou:string[], bpjs:string[], yn:string[], status_kejadian:string[]}` (nilai persis Global Constraints)
  - `PENERJUNAN = '2026-11-23'`, `HARI_KUNJUNGAN_MAKS = 30`
  - `peringatanMurid(murid: {status_pkl, bpjs, kendala, tindak_lanjut}, kunjungan: Array<{tanggal:string}>, kejadian: Array<{butuh_bantuan:boolean,status:string}>, hariIni: string): string[]` — alasan Indonesia; [] bila tidak ada
  - `ringkasStatus(daftar: Array<{murid, kunjungan, kejadian}>, hariIni: string): {total:number, per_status:{[status:string]:number}, tanpa_status:number, jurnal_sudah:number, perhatian:number, belum_dikunjungi:number}`
  - `validasiKontrol(input: object): {ok:boolean, galat:{[kolom:string]:string}, nilai:object}` — kolom guru saja; nilai di luar `OPSI` dan tanggal tidak valid ditolak; string kosong → `null`; teks ≤ 2000
  - `validasiKejadian(input: {tanggal,kejadian,tindakan,butuh_bantuan}, hariIni): {ok, galat, nilai}` — `kejadian` wajib, tanggal tidak di masa depan
  - `cari(daftar: Array<{murid:{nama,kelas}, tempat:{nama}|null}>, kata: string): Array` — cocok nama/kelas/tempat, tidak peka huruf, aman terhadap karakter khusus (bukan regex)

- [ ] **Step 1: Tulis `tests/pkl-kontrol.test.js`:** `peringatanMurid` kosong untuk murid sehat dengan kunjungan terbaru; menyebut "belum mulai" bila `status_pkl` kosong/"Belum mulai - belum tuntas"/"Menyusul - pembinaan" dan `hariIni` > `PENERJUNAN` (dan tidak bila `hariIni` ≤ `PENERJUNAN`); BPJS "Belum terdaftar"/"Belum - proses Dukcapil" memberi alasan, "Terdaftar" tidak; `kendala` terisi tanpa `tindak_lanjut` memberi alasan, dengan `tindak_lanjut` tidak; kejadian `butuh_bantuan` + `Proses` memberi alasan, `Selesai` tidak; tanpa kunjungan sejak `PENERJUNAN` lebih dari 30 hari memberi alasan; `ringkasStatus([])` semua nol tanpa NaN; `ringkasStatus` menghitung `per_status`, `tanpa_status`, `jurnal_sudah`, `perhatian`, `belum_dikunjungi` untuk tiga murid contoh; `validasiKontrol` menolak `status_pkl:'Selesai'`, `mou:'x'`, `tgl_mulai_pkl:'2026-13-40'`, `kendala` 2001 karakter, menerima `{}` dan mengubah '' menjadi `null`, menolak kunci `bpjs` (tidak dikenal untuk guru → diabaikan, tidak ada di `nilai`); `validasiKejadian` menolak `kejadian` kosong dan tanggal besok; `cari` menemukan 'bag' pada 'Bagas', 'rpl' pada kelas, nama tempat; `cari(daftar,'<')`, `cari(daftar,'(')`, `cari(daftar,'%')` tidak melempar dan mengembalikan [].
- [ ] **Step 2: Jalankan** `node --test tests/*.test.js` — Expected: FAIL (modul belum ada).
- [ ] **Step 3: Implementasikan modul** (IIFE ganda browser/Node seperti `pkl-monitor.js`); pesan Indonesia per alasan/kolom.
- [ ] **Step 4: Jalankan** `node --test tests/*.test.js` — Expected: semua PASS (uji lama tetap hijau).
- [ ] **Step 5: Commit** `git add assets/js/pkl-kontrol.js tests && git commit -m "PKL: logika murni kontrol, peringatan, dan ringkasan dengan uji"`

---

### Task 3: Lapisan data

**Files:**
- Modify: `assets/js/pkl-data.js`

**Interfaces:**
- Consumes: skema Task 1.
- Produces: `PKLData.daftarSiswaBimbingan(): Promise<Array<{murid:{id,nama,kelas,prodi,nis,pembimbing_id,tempat_id,buku_jurnal,tgl_ambil_jurnal,status_pkl,tgl_mulai_pkl,penyerahan_resmi,tgl_penyerahan,mou,ba,bpjs,kendala,tindak_lanjut,diperbarui_pada}, tempat:{id,nama,alamat,kontak,pendamping}|null, kunjungan:Array, kejadian:Array}>>` (urut kelas lalu nama); `PKLData.ambilSiswa(id): Promise<{murid, tempat, kunjungan, kejadian, temanSatuTempat:Array<{id,nama,kelas}>}|null>`; `PKLData.simpanKontrol(siswaId: string, nilai: object): Promise<murid>` (0 baris → `Error('Data murid tidak dapat diubah.')`); `PKLData.simpanKejadian(siswaId: string, nilai: object, kejadianId?: string): Promise<kejadian>`; `PKLData.simpanKunjunganBanyak(siswaIds: string[], nilai: object): Promise<number>` — satu `insert` array (atomik), mengembalikan jumlah baris; galat RLS menjadi pesan Indonesia seperti `simpanKunjungan`. Fungsi lama tetap bekerja untuk `kunjungan`.

- [ ] **Step 1: Implementasikan fungsi** dengan `select` terpisah (`siswa`, `tempat_pkl` `in(ids)`, `kunjungan`, `log_kejadian`) lalu gabung di klien; pesan galat lewat fungsi `pesanData(error)`.
- [ ] **Step 2: Periksa** `node --check assets/js/pkl-data.js` dan `node --test tests/*.test.js` — Expected: tidak ada galat sintaks, uji tetap PASS.
- [ ] **Step 3: Verifikasi nyata** (Task 7) setelah migrasi dijalankan: panggil kueri yang sama lewat skrip dan cocokkan bentuk dengan Interfaces.
- [ ] **Step 4: Commit** `git commit -am "PKL: lapisan data murid+tempat, kontrol, kejadian, dan kunjungan banyak murid"`

---

### Task 4: Daftar murid guru

**Files:**
- Modify: `PKL/pembimbing/index.html`, `assets/js/pkl-pembimbing.js`

**Interfaces:**
- Consumes: `PKLData.daftarSiswaBimbingan`, `PKLKontrol.ringkasStatus`, `PKLKontrol.peringatanMurid`, `PKLKontrol.cari`, `PKLKepala.pasang`.
- Produces: kartu murid menaut ke `/PKL/pembimbing/siswa/?id=<murid.id>`.

- [ ] **Step 1: Perbarui checklist** (`finding-patterns`) untuk ringkasan status, filter/pencarian, dan lencana; simpan di `checklist.md`.
- [ ] **Step 2: Ubah halaman:** judul "Murid bimbingan"; ringkasan (Murid, Sudah mulai PKL, Menyusul/tempat baru, Perlu perhatian, Belum dikunjungi); pencarian teks dan filter status PKL; kartu: nama, kelas, tempat, lencana status PKL (kata), lencana "Perlu perhatian" dengan alasan, tag jurnal/BPJS bila belum; urutan: perlu perhatian dulu; keadaan kosong, galat + Coba lagi, dan "tidak ada hasil" saat filter kosong.
- [ ] **Step 3: `pkl-pembimbing.js`** memakai fungsi di atas; filter dan pencarian tanpa memuat ulang; teks lewat `textContent`.
- [ ] **Step 4: Verifikasi** pemeriksa statis id HTML↔JS, `node --check`, `node --test tests/*.test.js`. Expected: tidak ada id hilang.
- [ ] **Step 5: Commit** `git commit -am "PKL: daftar murid dengan status, filter, dan peringatan"`

---

### Task 5: Detail murid: kontrol, kejadian, kunjungan (+ teman satu tempat)

**Files:**
- Modify: `PKL/pembimbing/siswa/index.html`, `assets/js/pkl-siswa.js`

**Interfaces:**
- Consumes: `PKLData.ambilSiswa`, `simpanKontrol`, `simpanKejadian`, `simpanKunjunganBanyak`, `simpanKunjungan`; `PKLKontrol.OPSI`, `validasiKontrol`, `validasiKejadian`, `peringatanMurid`; `PKLMonitor.validasiKunjungan`.

- [ ] **Step 1: Bangun halaman:** blok identitas dan tempat PKL (nama, alamat, kontak, pendamping) dari `tempat`; blok peringatan; formulir "Status penerjunan" (jurnal+tanggal ambil, status PKL, tanggal mulai, penyerahan+tanggal, MoU, BA, kendala, tindak lanjut; BPJS tampil baca-saja) memakai `.field`/`.seg` atau pilihan `<select class="field__input">` untuk daftar panjang; formulir kejadian (tanggal, kejadian, tindakan, "Perlu bantuan panitia", daftar kejadian dengan status/tanggapan panitia baca-saja); formulir kunjungan yang ada, ditambah daftar centang "Catat juga untuk murid lain di tempat ini" (bawaan tidak dicentang) bila `temanSatuTempat` tidak kosong.
- [ ] **Step 2: `pkl-siswa.js`:** validasi dengan `validasiKontrol`/`validasiKejadian`/`validasiKunjungan` sebelum simpan; setelah simpan muat ulang tanpa menghapus isian lain; kunjungan dengan centang memanggil `simpanKunjunganBanyak([id, ...tercentang], nilai)`; galat server tampil di `.form-error`; "Siswa/murid tidak ditemukan" untuk id tak sah.
- [ ] **Step 3: Verifikasi** pemeriksa statis id, `node --check`, `node --test`; uji alur server sudah dicakup Task 1; uji browser di Task 7.
- [ ] **Step 4: Commit** `git commit -am "PKL: detail murid — status penerjunan, kejadian, kunjungan (termasuk satu tempat)"`

---

### Task 6: Impor awal dari lembar kontrol

**Files:**
- Create: `supabase/impor/impor_lembar.py`, `supabase/impor/test_impor_lembar.py`
- Modify: `.gitignore` (tambahkan `supabase/impor/data/` dan `supabase/impor/hasil/` bila belum)

**Interfaces:**
- Produces: CLI `python supabase/impor/impor_lembar.py <lembar.xlsx> [--panitia "Nama Satu=user.satu;Nama Dua=user.dua"] [--keluar DIR]`; fungsi `username_guru(nama: str, terpakai: set[str]) -> str` (buang gelar setelah koma pertama, huruf kecil, tanpa tanda baca, dua kata pertama dipisah titik, tambah angka bila bentrok), `prodi_dari_kelas(kelas: str) -> str`, `baca_lembar(path) -> {'murid': list[dict], 'kejadian': list[dict]}`, `validasi_lembar(data) -> (galat: list[str], peringatan: list[str])`, `buat_sql(data, akun) -> str`, `buat_akun(guru: list[str], panitia: dict) -> list[dict]` (sandi acak ≥ 10 karakter). Keluaran: `impor-lembar.sql` dan `daftar-sandi.csv` di folder hasil (tidak ikut git).

- [ ] **Step 1: Tulis `test_impor_lembar.py`** (`unittest`, memakai lembar kecil rekaan yang dibuat `openpyxl` di folder sementara — **bukan data asli**): `username_guru('Andriyana, S.Pd., M.M.', set()) == 'andriyana'`; `'Siti Suryani, S.S.'` → `'siti.suryani'`; `"Anis'Syah Mahdarani, S.Kom."` → `'anissyah.mahdarani'`; dua guru 'Fajar Bagus' dan 'Fajar Bagus Lain' tidak boleh sama (angka ditambahkan); `prodi_dari_kelas('XII TSM 2') == 'TSM'`, `'XII RPL' == 'RPL'`, `'XII DKV 1' == 'DKV'`; `baca_lembar` memetakan kolom berdasar judul (No, Kelas, Nama Murid, Tempat PKL, Guru Pembimbing, Buku Jurnal, Tgl Ambil Jurnal, Status PKL, Tgl Mulai PKL, Penyerahan Resmi, Tgl Penyerahan, MoU, BA, BPJS, Kendala / Catatan, Tindak Lanjut), melewati baris kosong, membaca tanggal `dd/mm/yyyy` dan tanggal Excel menjadi `YYYY-MM-DD`, memangkas spasi berlebih; `validasi_lembar` melaporkan nomor baris untuk nilai di luar `OPSI` (status/mou/bpjs/jurnal), murid ganda (nama+kelas), murid tanpa guru atau tanpa tempat, kelas tak dikenal; `buat_sql` memuat `insert into public.tempat_pkl`, `insert into public.siswa`, `auth.users` untuk guru dan panitia (peran `admin`), `log_kejadian`, `on conflict`/`exists` agar aman diulang, men-escape apostrof, dan tidak memuat nama murid di komentar; sandi acak panjang ≥ 10; tidak ada akun untuk murid.
- [ ] **Step 2: Jalankan** `python -m unittest discover -s supabase/impor` — Expected: FAIL (modul belum ada).
- [ ] **Step 3: Implementasikan** `impor_lembar.py` (nilai pilihan diambil dari daftar yang sama dengan Global Constraints; urutan SQL: tempat → akun guru/panitia → murid (pembimbing dicari dari `profil.nomor_induk`) → kejadian).
- [ ] **Step 4: Jalankan** `python -m unittest discover -s supabase/impor` — Expected: semua PASS (uji impor lama tetap hijau).
- [ ] **Step 5: Commit** `git add supabase/impor .gitignore && git commit -m "PKL: impor awal dari lembar kontrol (tempat, murid, akun guru/panitia, kejadian)"`

---

### Task 7: Penyiapan, muat data asli, uji menyeluruh, dan rilis

- [ ] **Step 1 (pemilik):** di SQL Editor jalankan `supabase/migrasi-penerjunan.sql`, lalu `supabase/data-contoh-uji.sql` (versi baru). Beri tahu nama dan nama pengguna anggota Humas untuk akun panitia.
- [ ] **Step 2: Jalankan** `node supabase/tests/uji-api-penerjunan.mjs` dan `node supabase/tests/uji-api-monitoring.mjs` (disesuaikan bila skema mengubah kolom tempat) — Expected: `SEMUA LULUS`; verifikasi bentuk data Task 3 lewat skrip sekali pakai.
- [ ] **Step 3 (pelaksana):** unduh lembar kontrol dari Drive (`download_file_content` → simpan ke `supabase/impor/data/lembar-kontrol.xlsx`, folder di-ignore git) lalu `python supabase/impor/impor_lembar.py supabase/impor/data/lembar-kontrol.xlsx --panitia "<nama>=<username>;..."`; periksa ringkasan keluaran: 117 murid, 25 guru, jumlah tempat, tanpa galat; selidiki setiap peringatan.
- [ ] **Step 4 (pemilik):** jalankan `delete` data contoh + akun dummy (urutan: murid dulu, baru akun), lalu `supabase/impor/hasil/impor-lembar.sql` di SQL Editor; kata sandi dibagikan dari `daftar-sandi.csv` lalu kedua berkas dihapus.
- [ ] **Step 5: Verifikasi hitungan** lewat satu guru pembimbing nyata: login dan cocokkan jumlah murid dengan lembar (mis. satu guru dengan 12 murid); `curl` halaman live 200; `supabase/` dan data 404.
- [ ] **Step 6: Push ke `main`**, uji tampilan dengan tangkapan layar (Chrome headless) memakai akun guru nyata/dummy, dan Anda mencoba di browser.
