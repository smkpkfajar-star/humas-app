# Monitoring Siswa PKL oleh Pembimbing — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pembimbing PKL melihat siswa yang ditugaskan kepadanya beserta tempat PKL-nya, mencatat dan memperbaiki catatan kunjungan, dan melihat siapa yang belum dikunjungi atau perlu perhatian.

**Architecture:** Dua tabel baru (`siswa` ditulis admin, `kunjungan` ditulis pembimbing) di proyek Supabase yang sudah ada, dijaga RLS. Logika murni (ringkasan, "perlu perhatian", validasi) dipisah ke modul yang diuji Node. Halaman statis memakai `PKLAuth`/`PKLData` yang ada. Fitur laporan siswa disimpan tetapi disembunyikan.

**Tech Stack:** HTML/CSS/JS statis, Supabase (Postgres + Auth), `node --test`, Python (`unittest`, `openpyxl`) untuk impor Excel, skrip API Node untuk uji RLS nyata.

**Spec:** `docs/superpowers/specs/2026-11-30-pkl-monitoring-kunjungan-design.md`

## Global Constraints

- Hanya akun `pembimbing` dan `admin` yang masuk; akun `siswa` ditolak saat masuk dengan pesan jelas dan sesinya dilepas.
- Siswa adalah baris data tabel `siswa`, bukan akun. Hanya admin (SQL Editor/impor) yang menulis `siswa`; pembimbing hanya `select` baris yang `pembimbing_id`-nya dirinya.
- `kunjungan`: `kehadiran` ∈ {`hadir`,`izin`,`sakit`,`alpha`}; `sikap` dan `kesesuaian` bilangan bulat 1–4 (kurang, cukup, baik, sangat baik); `catatan` ≤ 4000 karakter, `tindak_lanjut` ≤ 2000; `tanggal` tidak boleh di masa depan; tidak ada hapus; `siswa_id` dan `pembimbing_id` tidak bisa diubah setelah dibuat.
- "Perlu perhatian" dihitung saat tampil dari kunjungan terakhir: `sikap` ≤ 2, atau `kesesuaian` ≤ 2, atau `kehadiran` ≠ `hadir`, atau `tindak_lanjut` terisi.
- Tabel dan halaman lama (`bimbingan`, `laporan`, `catatan`, periksa laporan, tombol kirim) dibiarkan, hanya disembunyikan.
- Tanpa `service_role key` di repo atau browser. Teks dari database selalu lewat `textContent`.
- Teks UI berbahasa Indonesia; gaya dan komponen mengikuti `assets/css/portal.css` dan halaman PKL yang ada.
- Migrasi SQL harus aman diulang (`if not exists`, `drop policy if exists`).
- Commit langsung ke `main` dengan baris `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`; push setelah Task 8 lolos.
- **Sebelum Task 4 (tugas pertama yang mengubah tampilan) diserahkan, perbarui `.superpowers/sdd/<plan>/checklist.md` lewat `ui-consistency:finding-patterns` untuk bagian baru (kartu siswa, ringkasan, formulir dengan `.seg`, riwayat); Task 4–6 dibangun dan diperiksa terhadapnya.**

## Review Focus

1. Pembimbing 2 mencoba `insert` kunjungan untuk siswa pembimbing 1: ditolak.
2. Pembimbing mencoba `update` `siswa.pembimbing_id` atau tempat PKL: ditolak (0 baris atau galat).
3. Tanggal kunjungan besok, `sikap` = 5 atau 0, `kehadiran` = `bolos`: ditolak di server dan di formulir.
4. `update` kunjungan dengan `siswa_id`/`pembimbing_id` lain: ditolak.
5. Pembimbing tanpa siswa: keadaan kosong yang jelas, ringkasan tidak "NaN".
6. Catatan atau nama tempat berisi `<script>`: tampil sebagai teks.
7. Akun peran `siswa` masuk: pesan jelas, tidak ada sesi tertinggal.
8. Impor: nama berapostrof, NIS ganda, `periode_selesai` sebelum `periode_mulai`, tanggal bertipe tanggal Excel: ditangani dengan pesan baris.

---

## File Structure

| File | Tanggung jawab |
|---|---|
| `supabase/migrasi-monitoring.sql` | Tabel `siswa`, `kunjungan`, pemicu, RLS, grant (aman diulang) |
| `supabase/tests/uji-api-monitoring.mjs` | Uji RLS nyata lewat API dengan akun dummy |
| `assets/js/pkl-monitor.js` | Logika murni: `labelSkala`, `perluPerhatian`, `ringkasDaftar`, `validasiKunjungan` |
| `tests/pkl-monitor.test.js` | Uji Node untuk modul di atas |
| `assets/js/pkl-auth.js` (ubah) | `bolehMasuk(peran)`; `masuk` menolak siswa |
| `assets/js/pkl-data.js` (ubah) | `daftarSiswaBimbingan`, `ambilSiswa`, `simpanKunjungan` baru |
| `PKL/pembimbing/index.html`, `assets/js/pkl-pembimbing.js` (ubah) | Daftar siswa + ringkasan |
| `PKL/pembimbing/siswa/index.html`, `assets/js/pkl-siswa.js` | Detail siswa, riwayat, formulir kunjungan |
| `supabase/impor/impor_akun.py`, `test_impor_akun.py`, templat (ubah) | Impor pembimbing (akun) dan siswa (data) |

---

### Task 1: Migrasi, RLS, dan uji RLS nyata

**Files:**
- Create: `supabase/migrasi-monitoring.sql`, `supabase/tests/uji-api-monitoring.mjs`

**Interfaces:**
- Produces: tabel `public.siswa(id uuid pk default gen_random_uuid(), nis text unique not null, nama text not null, kelas text, prodi text, pembimbing_id uuid not null → profil, tempat_nama text, tempat_alamat text, tempat_kontak text, tempat_pendamping text, periode_mulai date, periode_selesai date)` dengan `check (periode_selesai is null or periode_mulai is null or periode_selesai >= periode_mulai)`; tabel `public.kunjungan(id uuid pk default gen_random_uuid(), siswa_id uuid not null → siswa, pembimbing_id uuid not null → profil, tanggal date not null, kehadiran text not null, sikap smallint not null, kesesuaian smallint not null, catatan text not null default '', tindak_lanjut text not null default '', dibuat_pada timestamptz default now(), diubah_pada timestamptz default now())`. Dipakai Task 3–7.

- [ ] **Step 1: Tulis `supabase/tests/uji-api-monitoring.mjs`** (pola `uji-api` sebelumnya: login dummy `pem-uji`, `pem-uji2` dengan sandi `DummyPKL-2026!`, fungsi `cek(label, ok)`, keluar kode 1 bila ada gagal; membaca URL/anon key dari `assets/js/supabase-config.js`). Skenario berlabel: (a) pembimbing 1 melihat tepat siswa miliknya di `siswa` dan pembimbing 2 tidak melihatnya; (b) pembimbing 1 `PATCH siswa` mengganti `pembimbing_id` atau `tempat_nama` → 0 baris/ditolak, data tak berubah; (c) pembimbing 1 insert kunjungan sah untuk siswanya → 201; (d) pembimbing 2 insert kunjungan untuk siswa pembimbing 1 → ditolak; (e) tanggal besok, `sikap` 5, `sikap` 0, `kehadiran` `bolos` → masing-masing ditolak; (f) `PATCH` kunjungan sendiri (ubah `catatan`) → berhasil dan `diubah_pada` ≥ `dibuat_pada`; (g) `PATCH` `siswa_id`/`pembimbing_id` kunjungan → ditolak atau tidak berubah; (h) pembimbing 2 membaca/mengubah kunjungan itu → 0 baris; (i) `DELETE` kunjungan → 0 baris; (j) anon tidak melihat `siswa`/`kunjungan`. Data uji yang dibuat dibersihkan lewat penghapusan akun dummy (cascade), bukan oleh skrip ini.
- [ ] **Step 2: Jalankan skrip pada proyek Supabase tanpa migrasi** — Expected: GAGAL (tabel `siswa` tidak ada, galat `PGRST205`). *(Dijalankan di mesin ini; proyek sudah dapat dijangkau.)*
- [ ] **Step 3: Tulis `supabase/migrasi-monitoring.sql`:** tabel di atas dengan `check` untuk kehadiran, skala 1–4, panjang `catatan`/`tindak_lanjut`; indeks `kunjungan(siswa_id, tanggal desc)` dan `siswa(pembimbing_id)`; pemicu `jaga_kunjungan` (BEFORE INSERT/UPDATE): tolak `tanggal > current_date`, tolak perubahan `siswa_id`/`pembimbing_id` pada UPDATE, isi `diubah_pada := now()`, dan pada INSERT paksa `pembimbing_id := auth.uid()` hanya bila `auth.uid()` ada; fungsi `memiliki_siswa(sid uuid) returns boolean` (`security definer`, `set search_path = public`) = `exists(select 1 from siswa where id = sid and pembimbing_id = auth.uid())`; RLS aktif di kedua tabel; `siswa`: policy `select` untuk `pembimbing_id = auth.uid()` atau `peran_saya() = 'admin'`, tanpa policy tulis; `kunjungan`: `select` bila `memiliki_siswa(siswa_id)` atau admin, `insert` dengan `with check (pembimbing_id = auth.uid() and peran_saya() = 'pembimbing' and memiliki_siswa(siswa_id))`, `update` dengan `using`/`with check` yang sama, tanpa policy `delete`; `revoke all ... from anon`; `grant select, insert, update on kunjungan to authenticated` dan `grant select on siswa to authenticated`.
- [ ] **Step 4: Pemilik menjalankan migrasi di SQL Editor**, lalu siapkan data uji lewat SQL Editor: dua siswa contoh pada `pem-uji` dan `pem-uji2` (NIS `9001`, `9002`) beserta tempat PKL — skrip penyiapan ini ditambahkan di akhir `migrasi-monitoring.sql` sebagai blok komentar bernama "DATA CONTOH UJI".
- [ ] **Step 5: Jalankan skrip dari Step 1** — Expected: `SEMUA LULUS`. Perbaiki migrasi bila ada `FAIL`, ulangi.
- [ ] **Step 6: Commit** `git add supabase && git commit -m "PKL: migrasi tabel siswa & kunjungan dengan RLS dan uji API"`

---

### Task 2: Logika murni monitoring + uji

**Files:**
- Create: `assets/js/pkl-monitor.js`, `tests/pkl-monitor.test.js`

**Interfaces:**
- Produces (`window.PKLMonitor`, juga `module.exports`):
  - `SKALA: {1:'Kurang', 2:'Cukup', 3:'Baik', 4:'Sangat baik'}` dan `labelSkala(n: number): string` ('' bila di luar 1–4)
  - `KEHADIRAN: Array<{nilai:string,label:string}>` urut hadir, izin, sakit, alpha
  - `perluPerhatian(k: {sikap:number,kesesuaian:number,kehadiran:string,tindak_lanjut:string}|null): string[]` — daftar alasan dalam bahasa Indonesia, kosong bila tidak perlu; `null` → `[]`
  - `ringkasDaftar(items: Array<{kunjungan: Array<{tanggal:string,...}>}>): {total:number, sudah:number, belum:number, perhatian:number}` (kunjungan terakhir = tanggal terbesar)
  - `validasiKunjungan(input: {tanggal:string,kehadiran:string,sikap:number|string,kesesuaian:number|string,catatan:string,tindak_lanjut:string}, hariIni: string): {ok:boolean, galat:{[kolom:string]:string}, nilai:object}` — `nilai` berisi sikap/kesesuaian sebagai angka dan teks yang dipangkas; `hariIni` berformat `YYYY-MM-DD`.

- [ ] **Step 1: Tulis `tests/pkl-monitor.test.js`** (`node:test`): `labelSkala(3) === 'Baik'`, `labelSkala(5) === ''`; `perluPerhatian({sikap:2,kesesuaian:4,kehadiran:'hadir',tindak_lanjut:''})` mengandung satu alasan sikap; `{sikap:4,kesesuaian:4,kehadiran:'hadir',tindak_lanjut:''}` → `[]`; `kehadiran:'alpha'` → ada alasan; `tindak_lanjut:'Hubungi DUDI'` → ada alasan; `perluPerhatian(null)` → `[]`; `ringkasDaftar([])` → `{total:0,sudah:0,belum:0,perhatian:0}`; tiga siswa (tanpa kunjungan, satu kunjungan baik, satu dengan dua kunjungan yang terbaru bersikap 1 sedangkan yang lama baik) → `{total:3,sudah:2,belum:1,perhatian:1}`; `validasiKunjungan` menolak tanggal setelah `hariIni`, `sikap` 5/0/'x', `kehadiran` 'bolos', `catatan` 4001 karakter; menerima input sah dan mengembalikan `nilai.sikap === 3` untuk `'3'`.
- [ ] **Step 2: Jalankan** `node --test tests/*.test.js` — Expected: FAIL (modul belum ada).
- [ ] **Step 3: Implementasikan modul** (IIFE ganda browser/Node seperti `pkl-isi.js`); pesan galat berbahasa Indonesia per kolom.
- [ ] **Step 4: Jalankan** `node --test tests/*.test.js` — Expected: semua PASS (uji lama tetap hijau).
- [ ] **Step 5: Commit** `git add assets/js/pkl-monitor.js tests && git commit -m "PKL: logika murni monitoring kunjungan dengan uji"`

---

### Task 3: Lapisan data dan penolakan login siswa

**Files:**
- Modify: `assets/js/pkl-auth.js`, `assets/js/pkl-data.js`, `tests/pkl-auth.test.js`

**Interfaces:**
- Consumes: tabel dari Task 1.
- Produces: `PKLAuth.bolehMasuk(peran: string): boolean` (true untuk `pembimbing`, `admin`; murni, juga diekspor Node); `PKLAuth.masuk` melempar `Error('Akun siswa belum dapat masuk. Layanan ini untuk pembimbing.')` dan memanggil `signOut()` bila peran tidak boleh. `PKLData.daftarSiswaBimbingan(): Promise<Array<{siswa:{id,nis,nama,kelas,prodi,tempat_nama,tempat_alamat,tempat_kontak,tempat_pendamping,periode_mulai,periode_selesai}, kunjungan:Array<kunjungan>}>>` (urut nama; kunjungan urut tanggal menurun); `PKLData.ambilSiswa(id: string): Promise<{siswa, kunjungan}|null>`; `PKLData.simpanKunjungan(siswaId: string, nilai: object, kunjunganId?: string): Promise<kunjungan>` — insert bila tanpa `kunjunganId`, update bila ada; galat RLS/skala dijadikan `Error` berpesan Indonesia, update yang mengenai 0 baris melempar `Error('Kunjungan tidak dapat diubah.')`. Fungsi lama tetap ada.

- [ ] **Step 1: Tambah uji** di `tests/pkl-auth.test.js`: `bolehMasuk('pembimbing') === true`, `bolehMasuk('admin') === true`, `bolehMasuk('siswa') === false`, `bolehMasuk('') === false`, `bolehMasuk(undefined) === false`.
- [ ] **Step 2: Jalankan** `node --test tests/*.test.js` — Expected: FAIL (`bolehMasuk` belum ada).
- [ ] **Step 3: Implementasikan** `bolehMasuk` dan pakai di `masuk` (setelah `profil()`), lalu fungsi data baru di `pkl-data.js` (dua kueri: `siswa` dengan `order('nama')`, lalu `kunjungan` `in('siswa_id', ids)` `order('tanggal', {ascending:false})`, digabung per siswa).
- [ ] **Step 4: Jalankan** `node --test tests/*.test.js` — Expected: PASS; `node --check` untuk dua berkas JS.
- [ ] **Step 5: Verifikasi nyata** dengan skrip sekali pakai di scratchpad: login `pem-uji` lewat kode `PKLData` (shim `window`/`fetch` Node) atau, bila tidak praktis, ulangi kueri yang sama lewat API dan cocokkan bentuk hasil dengan Interfaces. Expected: `pem-uji` mendapat 1 siswa; `pem-uji2` tidak melihat siswa itu.
- [ ] **Step 6: Commit** `git commit -m "PKL: lapisan data siswa & kunjungan; login siswa ditolak"`

---

### Task 4: Daftar siswa dengan ringkasan

**Files:**
- Modify: `PKL/pembimbing/index.html`, `assets/js/pkl-pembimbing.js`

**Interfaces:**
- Consumes: `PKLData.daftarSiswaBimbingan`, `PKLMonitor.ringkasDaftar`, `PKLMonitor.perluPerhatian`, `PKLMonitor.labelSkala`, `PKLKepala.pasang`.
- Produces: kartu siswa menaut ke `/PKL/pembimbing/siswa/?id=<siswa.id>`.

- [ ] **Step 1: Perbarui checklist** (`finding-patterns`) untuk ringkasan (angka total/sudah/belum/perlu perhatian) dan kartu siswa; simpan di `checklist.md`.
- [ ] **Step 2: Ubah halaman:** judul "Siswa bimbingan"; ringkasan di atas daftar dengan empat angka berlabel kata (Siswa, Sudah dikunjungi, Belum dikunjungi, Perlu perhatian); kartu per siswa: nama, NIS · kelas · prodi, tempat PKL, "n kunjungan · terakhir <tanggal>" atau "Belum pernah dikunjungi", lencana `Perlu perhatian` (kata, bukan hanya warna) dengan alasan di `title`/teks; keadaan kosong dan galat+Coba lagi tetap ada; urutkan: perlu perhatian, lalu belum dikunjungi, lalu sisanya.
- [ ] **Step 3: Ubah `pkl-pembimbing.js`** memakai fungsi di atas; semua teks lewat `textContent`.
- [ ] **Step 4: Verifikasi** `node --check`; server lokal melayani halaman 200; periksa id HTML↔JS dengan pemeriksa statis seperti sebelumnya. Expected: tidak ada id hilang.
- [ ] **Step 5: Commit** `git commit -m "PKL: daftar siswa bimbingan dengan ringkasan kunjungan"`

---

### Task 5: Detail siswa, riwayat, dan formulir kunjungan

**Files:**
- Create: `PKL/pembimbing/siswa/index.html`, `assets/js/pkl-siswa.js`

**Interfaces:**
- Consumes: `PKLAuth.wajibPeran`, `PKLData.ambilSiswa`, `PKLData.simpanKunjungan`, `PKLMonitor.validasiKunjungan`, `PKLMonitor.perluPerhatian`, `PKLMonitor.labelSkala`, `PKLMonitor.KEHADIRAN`, `PKLKepala.pasang`.
- Produces: halaman `?id=<siswa.id>`; id tidak ada/bukan milik pembimbing → "Siswa tidak ditemukan".

- [ ] **Step 1: Bangun halaman:** kepala dan remah roti seperti halaman pembimbing lain; blok identitas siswa dan tempat PKL (nama, alamat, kontak, pendamping lapangan, periode); lencana perhatian bila ada; formulir "Catat kunjungan" memakai `.field`/`.seg` (pilihan `kehadiran`, `sikap`, `kesesuaian` sebagai `.seg` berisi label skala), kolom `tanggal` bawaan hari ini (maks hari ini), `catatan`, `tindak_lanjut`, tombol Simpan dengan keadaan memuat dan galat per kolom; riwayat kunjungan terbaru dulu, tiap entri menampilkan semua isian dan tombol "Ubah" yang mengisi formulir dan mengubah tombol menjadi "Simpan perubahan" + "Batal".
- [ ] **Step 2: `pkl-siswa.js`:** validasi dengan `validasiKunjungan(input, hariIni)` sebelum menyimpan; tanggal hari ini dihitung zona lokal; setelah simpan, muat ulang riwayat dan kosongkan formulir; galat server tampil di `.form-error`.
- [ ] **Step 3: Verifikasi** pemeriksa statis id/aset dan `node --check`; lalu uji alur lewat API pada Task 1 sudah mencakup server; uji browser menunggu pemilik (Task 8).
- [ ] **Step 4: Commit** `git commit -m "PKL: detail siswa dan pencatatan kunjungan"`

---

### Task 6: Sembunyikan fitur laporan siswa dan bereskan tautan

**Files:**
- Modify: `PKL/laporan_PKL/index.html`, `PKL/index.html`, `README.md`

- [ ] **Step 1: Di `PKL/laporan_PKL/index.html`** komentari tombol "Kirim ke Pembimbing", kotak status `data-kirim-status`, dan lima `<script>` Supabase/kirim-panel dengan komentar `<!-- DISIMPAN: kirim laporan siswa, diaktifkan lagi bila siswa diberi akun -->`; pastikan alat laporan tetap berfungsi tanpa skrip itu (muat `index.html` lokal 200 dan `node --check` pada skrip yang tetap dimuat).
- [ ] **Step 2: Di `PKL/index.html`** ubah kartu "Masuk Pembimbing" agar deskripsinya menyebut pemantauan siswa dan kunjungan.
- [ ] **Step 3: Perbarui `README.md`:** bagian login pembimbing diganti menjadi monitoring kunjungan (migrasi, penugasan, akun dummy), dan catat bahwa fitur laporan siswa disimpan.
- [ ] **Step 4: Commit** `git commit -m "PKL: sembunyikan fitur laporan siswa; perbarui README"`

---

### Task 7: Impor Excel: pembimbing (akun) dan siswa (data)

**Files:**
- Modify: `supabase/impor/impor_akun.py`, `supabase/impor/test_impor_akun.py`, `supabase/impor/templat-akun.xlsx` (dibuat ulang lewat `--templat`)

**Interfaces:**
- Produces: kolom Excel `peran`, `nomor_induk`, `nama`, `kelas`, `prodi`, `pembimbing`, `sandi`, `tempat_nama`, `tempat_alamat`, `tempat_kontak`, `tempat_pendamping`, `periode_mulai`, `periode_selesai`. `validasi(baris)` mengembalikan `(akun, galat, peringatan)` seperti sebelumnya, dengan `akun` siswa memuat `kelas`, kolom tempat, dan `periode_mulai`/`periode_selesai` berformat `YYYY-MM-DD` atau `''`. `buat_sql(akun)` menghasilkan: pembimbing → `auth.users`/`auth.identities`/`profil` (seperti sekarang); siswa → `insert into public.siswa ... on conflict (nis) do nothing` dengan `pembimbing_id` dicari dari `profil.nomor_induk` (peran pembimbing); siswa yang pembimbingnya tidak ditemukan dilewati dengan `raise notice 'PEMBIMBING TIDAK DITEMUKAN: ...'`.

- [ ] **Step 1: Ubah/tambah uji** di `test_impor_akun.py`: siswa tanpa `sandi` tidak dibuatkan sandi dan tidak muncul di `daftar-sandi.csv`; siswa wajib punya `pembimbing` (galat bila kosong); `periode_selesai` < `periode_mulai` → galat bernomor baris; tanggal bertipe `datetime` dari Excel dan `'2026-03-02'`/`'02/03/2026'` ditolak atau diterima sesuai aturan satu format `YYYY-MM-DD` (yang `datetime` Excel dikonversi); SQL siswa memuat `public.siswa` dan `on conflict (nis) do nothing` serta tidak memuat `auth.users` untuk siswa; apostrof pada `tempat_nama` di-escape; pembimbing tetap menghasilkan akun dan sandi.
- [ ] **Step 2: Jalankan** `python -m unittest discover -s supabase/impor` — Expected: FAIL pada uji baru.
- [ ] **Step 3: Implementasikan perubahan** pada `baca_baris`/`validasi`/`buat_sql`/`tulis_templat`/`main` sesuai Interfaces; templat baru berisi contoh satu pembimbing dan dua siswa lengkap dengan tempat PKL; sheet Petunjuk diperbarui.
- [ ] **Step 4: Jalankan** `python -m unittest discover -s supabase/impor` — Expected: semua PASS; lalu `python supabase/impor/impor_akun.py supabase/impor/templat-akun.xlsx --keluar "$TEMP/contoh"` menghasilkan SQL tanpa galat.
- [ ] **Step 5: Commit** `git commit -m "PKL: impor Excel — pembimbing sebagai akun, siswa sebagai data"`

---

### Task 8: Penyiapan, uji menyeluruh, dan rilis

**Files:**
- Modify: `supabase/dummy-akun.sql` (hanya lokal, tidak di-commit)

- [ ] **Step 1 (pemilik):** pastikan migrasi Task 1 sudah dijalankan dan data contoh uji ada; hapus akun dummy siswa (`siswa-uji`, `siswa-uji2`) lewat SQL Editor: `delete from auth.users where email in ('siswa-uji@pkl.humas.local','siswa-uji2@pkl.humas.local');`.
- [ ] **Step 2: Jalankan** `node supabase/tests/uji-api-monitoring.mjs` — Expected: `SEMUA LULUS`; lalu `node --test tests/*.test.js` dan `python -m unittest discover -s supabase/impor` — Expected: semua PASS.
- [ ] **Step 3: Uji login siswa ditolak** lewat API: login `siswa-uji` setelah dihapus gagal; (opsional, sebelum dihapus) `PKLAuth.masuk` menolak — dicakup uji `bolehMasuk`.
- [ ] **Step 4: Periksa statis** id HTML↔JS untuk semua halaman pembimbing dan `node --check` semua JS.
- [ ] **Step 5: Push ke `main`**, lalu `curl` ke `https://humas-app.vercel.app/PKL/pembimbing/siswa/` → `200`, `/supabase/migrasi-monitoring.sql` → `404`.
- [ ] **Step 6 (pemilik):** coba di browser: masuk sebagai `pem-uji`, buka daftar, catat satu kunjungan, ubah, dan lihat lencana perhatian; laporkan tampilan yang janggal.
