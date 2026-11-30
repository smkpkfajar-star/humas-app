# Login Pembimbing PKL dengan Supabase Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pembimbing PKL masuk lewat Supabase, melihat siswa bimbingannya, dan memeriksa laporan PKL yang dikirim siswa.

**Architecture:** Situs statis di Vercel memanggil Supabase langsung dari browser lewat `supabase-js` (CDN). Keamanan ada di Row Level Security (RLS) pada database dan Storage; penjaga halaman di klien hanya kenyamanan. Logika murni (pemetaan ID ke email, tujuan aman) dipisah agar bisa diuji dengan Node.

**Tech Stack:** HTML/CSS/JS statis, Supabase (Auth, Postgres, Storage), `@supabase/supabase-js` v2 dari CDN dengan versi dikunci, `node --test` untuk uji logika murni, SQL untuk uji RLS.

**Spec:** `docs/superpowers/specs/2026-11-30-pkl-pembimbing-supabase-design.md`

## Global Constraints

- Pendaftaran publik Supabase dimatikan; admin membuat akun.
- Login memakai NIS (siswa) atau NIP/nama pengguna (pembimbing), dipetakan ke email `<id>@pkl.humas.local`.
- Peran hanya `siswa`, `pembimbing`, `admin`. Status laporan hanya `draf`, `dikirim`, `perlu_revisi`, `disetujui`.
- Alur status: draf → dikirim → perlu_revisi ⇄ dikirim → disetujui.
- Siswa hanya menulis laporan miliknya saat status `draf` atau `perlu_revisi`. Pembimbing hanya mengubah status ke `perlu_revisi` atau `disetujui`.
- Kolom `peran` tidak bisa diubah pengguna biasa.
- `service_role key` tidak boleh ada di repo atau browser. URL dan anon key hanya di `assets/js/supabase-config.js`.
- `supabase-js` dari CDN dengan versi dikunci, tanpa langkah build.
- Bucket Storage privat bernama `laporan`; berkas di `<siswa_id>/laporan.docx`.
- Siswa tetap bisa memakai alat laporan tanpa login; login hanya untuk mengirim.
- Foto laporan tidak ikut dikirim di versi ini.
- Folder `supabase/` masuk `.vercelignore`.
- Teks UI berbahasa Indonesia. Gaya mengikuti `assets/css/portal.css` dan pola `/KI/masuk/`.
- Commit langsung ke `main` (preferensi pemilik repo), dengan baris `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- **Sebelum tugas pertama yang mengubah tampilan (Task 3) diserahkan ke siapa pun, jalankan `ui-consistency:finding-patterns` dan simpan checklist-nya; Task 3–6 dibangun dan diperiksa terhadap checklist itu (`ui-consistency:implementing`, lalu `ui-consistency:verifying`).**

## Review Focus

1. Siswa mencoba `update profil set peran='pembimbing'` lewat klien: harus ditolak.
2. Pembimbing A membuka laporan siswa milik pembimbing B (tebak `id`): harus kosong/ditolak, juga untuk berkas Storage.
3. Siswa mengirim ulang saat status `disetujui`: harus ditolak.
4. ID login dengan spasi di ujung atau huruf besar (`" 2324101 "`, `"NIP-Ab"`): tetap masuk ke akun yang sama.
5. Parameter `?lanjut=` berisi alamat situs lain atau `javascript:`: diabaikan, kembali ke tujuan bawaan.
6. Isi laporan atau catatan berisi `<script>`/HTML: tampil sebagai teks, tidak dijalankan.
7. Pembimbing tanpa siswa bimbingan: tampil keadaan kosong yang jelas, bukan layar kosong atau galat.
8. Sesi kedaluwarsa saat membuka halaman: dialihkan ke halaman masuk dengan pesan, tanpa galat mentah.

---

## File Structure

| File | Tanggung jawab |
|---|---|
| `supabase/schema.sql` | Tabel, trigger, fungsi `peran_saya()`, RLS, bucket Storage |
| `supabase/tests/rls-test.sql` | Skenario uji RLS (dijalankan di SQL Editor) |
| `assets/js/supabase-config.js` | `window.PKL_SUPABASE = {url, anonKey}` |
| `assets/js/pkl-auth.js` | Logika murni + sesi/peran (`window.PKLAuth`) |
| `assets/js/pkl-data.js` | Akses data (`window.PKLData`) |
| `tests/pkl-auth.test.js` | Uji Node untuk fungsi murni |
| `PKL/masuk/index.html` + `assets/js/pkl-masuk.js` | Halaman masuk dua peran |
| `PKL/pembimbing/index.html` + `assets/js/pkl-pembimbing.js` | Daftar siswa bimbingan |
| `PKL/pembimbing/laporan/index.html` + `assets/js/pkl-periksa.js` | Pemeriksaan laporan |
| `PKL/laporan_PKL/js/wizard/kirim-panel.js` | Tombol "Kirim ke pembimbing" |

---

### Task 1: Skema database, RLS, dan uji RLS

**Files:**
- Create: `supabase/schema.sql`, `supabase/tests/rls-test.sql`
- Modify: `.vercelignore`

**Interfaces:**
- Produces: tabel `profil(id, nama, peran, prodi, nomor_induk)`, `bimbingan(siswa_id, pembimbing_id)`, `laporan(id, siswa_id, isi, status, file_path, dikirim_pada, diperbarui_pada)`, `catatan(id, laporan_id, pembimbing_id, isi, dibuat_pada)`; fungsi `peran_saya() returns text`; bucket `laporan`. Task 2–6 bergantung pada nama-nama ini.

- [ ] **Step 1: Tulis `supabase/tests/rls-test.sql`** dengan data uji (admin, pembimbing A dan B, siswa S1 milik A, siswa S2 milik B) dan skenario berlabel yang masing-masing mencetak `PASS`/`FAIL` lewat blok `do $$ … $$`: (a) S1 `update profil set peran='pembimbing'` → ditolak; (b) pembimbing A `select` laporan S2 → 0 baris; (c) S1 `update laporan set status='disetujui'` → ditolak; (d) S1 edit laporan berstatus `disetujui` → ditolak; (e) pembimbing A mengubah status laporan S1 ke `perlu_revisi` → berhasil, ke `draf` → ditolak; (f) pembimbing A insert `catatan` pada laporan S2 → ditolak; (g) isi laporan di atas 2 MB → ditolak. Peran disimulasikan dengan `set local role authenticated` dan `set local request.jwt.claims = '{"sub":"<uuid>"}'`.
- [ ] **Step 2: Jalankan uji pada proyek kosong, pastikan GAGAL** (tabel belum ada). *Dikerjakan pemilik di SQL Editor setelah proyek Supabase dibuat; sampai itu ada, tugas ini selesai di tahap "tulis" dan diverifikasi di Task 7.*
- [ ] **Step 3: Tulis `supabase/schema.sql`:** tabel di atas dengan `check` untuk `peran` dan `status`, `laporan.siswa_id unique`, `check (pg_column_size(isi) < 2097152)`, `bimbingan.siswa_id` primary key; fungsi `peran_saya()` `security definer` membaca `profil`; trigger yang menolak perubahan `profil.peran` kecuali `peran_saya() = 'admin'` atau jalur service role; RLS aktif di keempat tabel dengan kebijakan sesuai Global Constraints; bucket privat `laporan` (batas 10 MB) dengan kebijakan `storage.objects` yang mencerminkan RLS (siswa pada folder `siswa_id`-nya saat status mengizinkan, pembimbing baca folder siswa bimbingannya). Tidak ada `grant` ke `anon`.
- [ ] **Step 4: Tambah `/supabase/` ke `.vercelignore`.**
- [ ] **Step 5: Commit** `git add supabase .vercelignore && git commit -m "PKL: skema Supabase, RLS, dan uji RLS"`

---

### Task 2: Pustaka klien (konfigurasi, auth, data) + uji Node

**Files:**
- Create: `assets/js/supabase-config.js`, `assets/js/pkl-auth.js`, `assets/js/pkl-data.js`, `tests/pkl-auth.test.js`

**Interfaces:**
- Produces (`window.PKLAuth`, juga diekspor via `module.exports` bila `typeof module !== 'undefined'` agar bisa diuji Node):
  - `emailDariId(id: string): string` → `id` dipangkas, huruf kecil, spasi dalam diganti `-`, ditambah `@pkl.humas.local`; `id` kosong melempar `Error('ID wajib diisi')`
  - `tujuanAman(url: string|null, bawaan: string): string` → hanya path yang diawali `/PKL/`, bukan `//`, tanpa skema; selain itu `bawaan`
  - `tujuanPeran(peran: string): string` → `'/PKL/pembimbing/'` untuk `pembimbing`/`admin`, `'/PKL/laporan_PKL/'` untuk `siswa`
  - `klien(): SupabaseClient`
  - `masuk(id: string, sandi: string): Promise<{id, nama, peran, prodi, nomor_induk}>`; salah sandi melempar `Error('ID atau kata sandi salah')`
  - `keluar(): Promise<void>`
  - `profil(): Promise<object|null>`
  - `wajibPeran(peran: string|string[]): Promise<object>`; tanpa sesi atau peran salah: mengalihkan ke `/PKL/masuk/?lanjut=<path sekarang>` dan mengembalikan promise yang tidak pernah selesai
- Produces (`window.PKLData`): `daftarSiswaBimbingan(): Promise<Array<{siswa:{id,nama,nomor_induk,prodi}, laporan:{id,status,dikirim_pada}|null}>>`, `ambilLaporan(id: string): Promise<{laporan, siswa, catatan:Array}>`, `tambahCatatan(laporanId: string, isi: string): Promise<void>`, `ubahStatus(laporanId: string, status: 'perlu_revisi'|'disetujui'): Promise<void>`, `urlBerkas(filePath: string): Promise<string>` (signed URL 60 detik), `kirimLaporan(arg:{isi:object, blob:Blob}): Promise<void>` (unggah ke `<siswa_id>/laporan.docx`, upsert baris `laporan` berstatus `dikirim`).

- [ ] **Step 1: Tulis `tests/pkl-auth.test.js`** (`node:test`): `emailDariId(' 2324101 ') === '2324101@pkl.humas.local'`; `emailDariId('NIP Ab') === 'nip-ab@pkl.humas.local'`; `emailDariId('  ')` melempar; `tujuanAman('/PKL/pembimbing/laporan/?id=1','/PKL/')` mengembalikan input; `tujuanAman('https://evil.com','/PKL/') === '/PKL/'`; `tujuanAman('//evil.com','/PKL/') === '/PKL/'`; `tujuanAman('javascript:alert(1)','/PKL/') === '/PKL/'`; `tujuanAman('/KI/','/PKL/') === '/PKL/'`; `tujuanPeran('siswa')` dan `tujuanPeran('pembimbing')` sesuai di atas.
- [ ] **Step 2: Jalankan** `node --test tests/` — Expected: FAIL (modul belum ada).
- [ ] **Step 3: Implementasikan fungsi murni di `pkl-auth.js`** (IIFE yang menempel ke `window` di browser dan `module.exports` di Node; bagian yang butuh `window.supabase` hanya dipanggil saat dipakai, bukan saat dimuat).
- [ ] **Step 4: Jalankan** `node --test tests/` — Expected: semua PASS.
- [ ] **Step 5: Implementasikan `klien`, `masuk`, `keluar`, `profil`, `wajibPeran`** di `pkl-auth.js` memakai `window.supabase.createClient(PKL_SUPABASE.url, PKL_SUPABASE.anonKey)` (satu instance bersama), dan `pkl-data.js` sesuai Interfaces. Isi `supabase-config.js` dengan nilai tempat (`url: ''`, `anonKey: ''`) dan komentar bahwa hanya kunci publik yang boleh diisi.
- [ ] **Step 6: Commit** `git add assets/js tests && git commit -m "PKL: pustaka klien Supabase (auth & data) dengan uji"`

---

### Task 3: Halaman masuk `/PKL/masuk/`

**Files:**
- Create: `PKL/masuk/index.html`, `assets/js/pkl-masuk.js`

**Interfaces:**
- Consumes: `PKLAuth.masuk`, `PKLAuth.profil`, `PKLAuth.tujuanAman`, `PKLAuth.tujuanPeran`.
- Produces: halaman yang menerima `?lanjut=<path>`; setelah masuk mengalihkan ke `tujuanAman(lanjut, tujuanPeran(peran))`.

- [ ] **Step 1: Jalankan `ui-consistency:finding-patterns`** untuk halaman masuk dan simpan checklist (acuan: `/KI/masuk/`, `assets/css/portal.css`, `assets/js/masuk.js`).
- [ ] **Step 2: Bangun `PKL/masuk/index.html`** sesuai checklist: satu kolom ID berlabel "NIS / NIP", satu kolom kata sandi dengan tombol lihat, tombol Masuk dengan keadaan memuat, area galat `role="alert"`, tautan "Kembali ke PKL". Muat `supabase-js` (versi dikunci, `cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4`), `supabase-config.js`, `pkl-auth.js`, `pkl-masuk.js`.
- [ ] **Step 3: `pkl-masuk.js`:** kirim form → `PKLAuth.masuk`; tampilkan pesan galat dari `Error.message`; bila sudah ada sesi saat halaman dibuka, langsung alihkan. Tampilkan pesan "Sesi berakhir, silakan masuk lagi" bila `?sesi=habis`.
- [ ] **Step 4: Verifikasi di browser** (server lokal, `npx serve` atau yang sudah dipakai): ID salah menampilkan "ID atau kata sandi salah"; `?lanjut=https://evil.com` setelah masuk tidak keluar situs. Expected: sesuai.
- [ ] **Step 5: Jalankan `ui-consistency:verifying`** terhadap checklist, perbaiki selisih, lalu commit `git commit -m "PKL: halaman masuk pembimbing dan siswa"`.

---

### Task 4: Daftar siswa bimbingan `/PKL/pembimbing/`

**Files:**
- Create: `PKL/pembimbing/index.html`, `assets/js/pkl-pembimbing.js`

**Interfaces:**
- Consumes: `PKLAuth.wajibPeran(['pembimbing','admin'])`, `PKLAuth.keluar`, `PKLData.daftarSiswaBimbingan`.
- Produces: tiap baris menautkan ke `/PKL/pembimbing/laporan/?id=<laporan.id>` (hanya bila `laporan` ada).

- [ ] **Step 1: Bangun halaman** sesuai checklist Task 3 (kepala dengan nama pembimbing dan tombol Keluar; daftar siswa: nama, NIS, prodi, lencana status dengan kata, bukan hanya warna; keadaan kosong "Belum ada siswa bimbingan"; keadaan "Belum mengirim laporan" per siswa).
- [ ] **Step 2: `pkl-pembimbing.js`:** panggil `wajibPeran` dulu, baru muat daftar; semua teks dari data dimasukkan lewat `textContent`, bukan `innerHTML`; galat jaringan menampilkan pesan dan tombol Coba lagi.
- [ ] **Step 3: Verifikasi di browser** dengan akun uji: siswa yang membuka `/PKL/pembimbing/` dialihkan ke `/PKL/masuk/`; pembimbing tanpa bimbingan melihat keadaan kosong; nama siswa berisi `<b>x</b>` tampil sebagai teks. Expected: sesuai.
- [ ] **Step 4: `ui-consistency:verifying`, perbaiki, commit** `git commit -m "PKL: daftar siswa bimbingan untuk pembimbing"`.

---

### Task 5: Pemeriksaan laporan `/PKL/pembimbing/laporan/`

**Files:**
- Create: `PKL/pembimbing/laporan/index.html`, `assets/js/pkl-periksa.js`

**Interfaces:**
- Consumes: `PKLAuth.wajibPeran`, `PKLData.ambilLaporan`, `tambahCatatan`, `ubahStatus`, `urlBerkas`.
- Produces: halaman menerima `?id=<laporan.id>`; id tidak sah atau bukan milik bimbingannya menampilkan "Laporan tidak ditemukan".

- [ ] **Step 1: Bangun halaman:** identitas siswa, status, isi laporan per bagian (baca-saja, dari `laporan.isi`), tombol "Unduh Word" (signed URL), daftar catatan sebelumnya, kolom catatan baru, tombol "Minta revisi" dan "Setujui" (nonaktif bila status bukan `dikirim`), tautan kembali ke daftar.
- [ ] **Step 2: `pkl-periksa.js`:** konfirmasi sebelum "Setujui"; setelah aksi, muat ulang data; semua isi laporan dan catatan lewat `textContent`.
- [ ] **Step 3: Verifikasi di browser:** pembimbing B membuka `?id=` laporan siswa milik A → "Laporan tidak ditemukan"; isi berisi `<script>alert(1)</script>` tidak dijalankan; "Minta revisi" mengubah status dan siswa dapat mengirim ulang. Expected: sesuai.
- [ ] **Step 4: `ui-consistency:verifying`, perbaiki, commit** `git commit -m "PKL: pemeriksaan laporan oleh pembimbing"`.

---

### Task 6: Tombol "Kirim ke pembimbing" di alat siswa

**Files:**
- Create: `PKL/laporan_PKL/js/wizard/kirim-panel.js`
- Modify: `PKL/laporan_PKL/index.html` (muat skrip supabase, config, pkl-auth, pkl-data, kirim-panel; tambah tombol di panel Langkah 7 di samping Generate), `PKL/laporan_PKL/js/wizard/generate-panel.js` (hanya bila perlu mengekspos hasil `PKL.docx.generate` ke panel baru)

**Interfaces:**
- Consumes: `PKL.state.toBackup(): {app, schema, exportedAt, data}`, `PKL.docx.generate(onProgress): Promise<{blob: Blob, fileName: string}>`, `PKLAuth.profil`, `PKLData.kirimLaporan`, `PKL.toast`.
- Produces: tombol `data-action="kirim-pembimbing"`.

- [ ] **Step 1: Sebelum menulis, jalankan `ui-consistency:finding-patterns`** untuk panel ini (acuan: tombol dan toast di `generate-panel.js`) dan simpan checklist.
- [ ] **Step 2: `kirim-panel.js`:** klik tombol → bila belum masuk, simpan draf lalu arahkan ke `/PKL/masuk/?lanjut=/PKL/laporan_PKL/`; bila peran bukan `siswa`, tampilkan toast "Hanya siswa yang dapat mengirim laporan"; bila siswa belum punya pembimbing, tampilkan pesan yang meminta menghubungi Humas; selain itu `PKL.docx.generate` → `PKLData.kirimLaporan({isi: PKL.state.toBackup().data, blob})` → toast sukses. Bila status laporan `dikirim` atau `disetujui`, tombol nonaktif dengan keterangan.
- [ ] **Step 3: Verifikasi di browser:** tanpa login, draf lokal tetap utuh setelah kembali dari halaman masuk; kirim sukses membuat baris `laporan` berstatus `dikirim` dan berkas di Storage; kirim saat `disetujui` ditolak server dan pesan galat ramah ditampilkan. Expected: sesuai.
- [ ] **Step 4: `ui-consistency:verifying`, perbaiki, commit** `git commit -m "PKL: siswa dapat mengirim laporan ke pembimbing"`.

---

### Task 7: Kartu masuk di `/PKL/`, pemasangan Supabase, dan uji menyeluruh

**Files:**
- Modify: `PKL/index.html` (satu kartu "Masuk pembimbing" mengikuti pola `.card` yang ada), `README.md` (bagian pengaturan Supabase), `assets/js/supabase-config.js` (diisi URL dan anon key dari pemilik)

**Interfaces:**
- Consumes: semua tugas sebelumnya.

- [ ] **Step 1 (pemilik):** buat proyek Supabase, matikan pendaftaran publik (Authentication → Providers → Email → matikan "Allow new users to sign up"), jalankan `supabase/schema.sql`, lalu `supabase/tests/rls-test.sql`. Expected: semua baris `PASS`. Bila ada `FAIL`, perbaiki `schema.sql` dan ulangi.
- [ ] **Step 2 (pemilik):** berikan Project URL dan anon key; isi `supabase-config.js`. Buat satu akun pembimbing, satu siswa uji, dan satu baris `bimbingan` lewat dashboard (`profil.id` = id pengguna Auth; email `<id>@pkl.humas.local`).
- [ ] **Step 3: Tambah kartu di `PKL/index.html`** mengikuti checklist; tambah bagian "Pengaturan Supabase" di `README.md` (langkah di atas, tanpa kunci rahasia).
- [ ] **Step 4: Uji menyeluruh di browser** terhadap Review Focus 1–8; catat hasilnya.
- [ ] **Step 5: Commit dan push ke `main`**, lalu periksa situs Vercel: `curl -s -o /dev/null -w '%{http_code}' https://humas-app.vercel.app/PKL/masuk/` → `200`, dan `/supabase/schema.sql` → `404`.
