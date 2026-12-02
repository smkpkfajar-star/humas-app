# Skema Database Terpadu (Bagian 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Membuat skema Supabase baru yang terpadu untuk kelas X–XII (tahun ajaran, kelas, akun, murid, program per kelas, PKL) berikut uji, skrip impor, dan panduan peralihan, dipasang **berdampingan** dengan skema lama tanpa mengganggunya.

**Architecture:** Berkas SQL berurutan di `supabase/skema/` (idempoten, dijalankan di SQL Editor sebagai `postgres`). Semua objek baru memakai nama yang tidak bentrok dengan skema lama (fungsi bantu berawalan `app_`, tabel PKL berawalan `pkl_`, audit `jejak_audit`). Kebenaran diperiksa dua lapis: uji statis Node yang membaca berkas SQL (jalan di sini) dan uji perilaku RLS berupa berkas SQL yang dijalankan manusia di SQL Editor (tidak bisa dijalankan dari sesi ini; tidak ada akses database).

**Tech Stack:** PostgreSQL (Supabase, RLS, plpgsql, pgcrypto), Node `node:test` untuk uji statis, Python 3 + `unittest` + `openpyxl` (opsional) untuk skrip impor.

**Spec:** `docs/superpowers/specs/2026-12-02-skema-terpadu-design.md`

## Global Constraints

- Penamaan Indonesia, `snake_case`, skema `public`; tabel layanan berawalan `pkl_` / `ki_`; tabel inti tanpa awalan.
- Semua tabel ber-RLS; `anon` dicabut (`revoke all ... from anon`), kecuali fungsi DUDI bertoken (`pkl_dudi_ambil`, `pkl_dudi_isi`) yang memang publik.
- Tanggal memakai Asia/Jakarta (`(now() at time zone 'Asia/Jakarta')::date`).
- Tanpa `service_role` dan tanpa kata sandi di repo; berkas hasil impor (`hasil/`) tidak ikut git.
- Semua berkas SQL idempoten (aman dijalankan ulang) dan dijalankan di Supabase SQL Editor sebagai `postgres`.
- Login: satu akun per orang, email semu `<nomor_induk>@humas.local`; peran `admin` | `guru` | `siswa` (peran "pembimbing" dihapus; pembimbing = `pkl_penempatan.guru_id`, wali kelas = `kelas.wali_id`).
- Selama masa berdampingan, objek yang namanya sama dengan skema lama TIDAK BOLEH dibuat. Nama lama yang dilarang: tabel `profil siswa kunjungan tempat_pkl tempat_tautan log_kejadian laporan catatan bimbingan walas_kelas pkl_periode pkl_jadwal_monitoring audit_log ki_profil`; fungsi `peran_saya membimbing membimbing_folder memiliki_siswa jaga_peran jaga_laporan jaga_siswa jaga_kunjungan jaga_kejadian jaga_walas jaga_kuota_kunjungan siswa_kontrol tempat_kontrol tabel_kontrol norm_kelas progres_pkl catat_audit admin_buat_akun admin_ganti_sandi admin_hapus_akun boleh_kelola_tempat tautan_dudi_buat tautan_dudi_cabut dudi_ambil dudi_isi`; bucket Storage `bukti-kunjungan`.
- Skema lama tidak diubah dan tidak dihapus oleh rencana ini (penghapusan hanya lewat berkas terpisah yang tidak dijalankan di sini).

## Review Focus

1. Murid tercatat di dua kelas pada tahun ajaran yang sama (mis. salah impor) harus ditolak oleh database (Task 2).
2. Kelas dibuat saat belum ada tahun ajaran aktif, atau kelas tingkat 10: tidak boleh gagal diam-diam dan tingkat 10 tidak mendapat program apa pun (Task 3).
3. Guru yang hanya wali kelas (bukan pembimbing penempatan itu) boleh membaca tetapi tidak boleh menulis kunjungan; guru lain tidak melihat apa-apa (Task 4, 6).
4. Siswa/anon tidak dapat membaca murid atau penempatan orang lain; anon hanya dapat memanggil dua fungsi DUDI (Task 4, 5, 6).
5. Menghapus akun yang masih menjadi wali kelas atau pembimbing harus ditolak dengan pesan jelas, bukan menghapus data berantai (Task 5).
6. Impor: nama berapostrof (D'Arc), NIS ganda, NIS kosong (data lama tanpa NIS), dan kelas pada lembar Murid yang tidak ada di lembar Kelas harus dilaporkan per baris, tanpa membuat berkas (Task 7).

---

### Task 1: Kerangka folder, penyesuaian spec, dan uji statis skema

**Files:**
- Create: `supabase/skema/README.md` (urutan berkas dan cara menjalankan, satu halaman)
- Create: `tests/unit/skema.test.js`
- Modify: `docs/superpowers/specs/2026-12-02-skema-terpadu-design.md` (dua catatan di bawah)

**Interfaces:**
- Produces: `tests/unit/skema.test.js` memuat konstanta `INVENTARIS` (berkas → tabel dan fungsi yang wajib ada) dan `DILARANG` (nama lama). Task 2–5 membuat `INVENTARIS` hijau berkas demi berkas.

- [ ] **Step 1: Tulis uji statis yang gagal.** `skema.test.js` membaca semua `supabase/skema/0*.sql` dan menegaskan, masing-masing sebagai satu `test()`:
  - `INVENTARIS` terpenuhi: `01-inti.sql` → tabel `tahun_ajaran akun kelas murid keanggotaan_kelas`, fungsi `app_peran app_wali app_murid_id`; `02-program.sql` → `program program_kelas program_bawaan_tingkat kehadiran_program`, fungsi `terapkan_program_bawaan jaga_program_kelas jaga_kehadiran_program`; `03-pkl.sql` → `pkl_tempat pkl_tempat_tautan pkl_penempatan pkl_kunjungan pkl_jadwal pkl_kejadian pkl_laporan pkl_catatan`, fungsi `pkl_jaga_penempatan pkl_jaga_kunjungan pkl_jaga_kuota pkl_jaga_kejadian`; `04-fungsi.sql` → tabel `jejak_audit`, fungsi `app_catat_jejak app_akun_buat app_akun_ganti_sandi app_akun_hapus pkl_progres pkl_tabel_kontrol pkl_boleh_kelola_tempat pkl_tautan_buat pkl_tautan_cabut pkl_dudi_ambil pkl_dudi_isi`.
  - Setiap `create table public.X` punya `alter table public.X enable row level security` dan `revoke all on public.X from anon`.
  - Tidak ada nama dari `DILARANG` yang dibuat (cocokkan `create (table|function|trigger|policy ... on) <nama>` dan `insert into storage.buckets`).
  - Setiap `create policy` didahului `drop policy if exists` dengan nama dan tabel yang sama; setiap `create trigger` didahului `drop trigger if exists`; setiap `create table` memakai `if not exists`; setiap `create function` memakai `or replace`.
  - Setiap fungsi `security definer` memuat `set search_path`.
  - Tidak ada `service_role`, dan tidak ada literal kata sandi.
  - Fungsi publik: hanya `pkl_dudi_ambil` dan `pkl_dudi_isi` yang di-`grant execute ... to anon`.
- [ ] **Step 2: Jalankan** `node --test tests/unit/skema.test.js` → GAGAL (berkas belum ada). Jalankan juga `node --test tests/unit/*.test.js` untuk memastikan uji lain tetap hijau.
- [ ] **Step 3: Buat `supabase/skema/README.md`** berisi urutan `01-inti.sql`, `02-program.sql`, `03-pkl.sql`, `04-fungsi.sql`, `tests/uji-rls.sql`, dan catatan "dijalankan sebagai postgres di SQL Editor; aman diulang".
- [ ] **Step 4: Ubah spec**: (a) ganti `pkl_jadwal_monitoring` menjadi `pkl_jadwal` (nama lama bentrok saat berdampingan); (b) `murid.nis` boleh kosong (data lembar PKL lama tidak memuat NIS): unik bila terisi.
- [ ] **Step 5: Commit** `git add tests/unit/skema.test.js supabase/skema/README.md docs/... && git commit -m "skema: kerangka, uji statis, penyesuaian spec"`.

### Task 2: Tabel inti dan akses dasar (`01-inti.sql`)

**Files:**
- Create: `supabase/skema/01-inti.sql`

**Interfaces:**
- Produces (tabel; kolom `id uuid primary key default gen_random_uuid()` kecuali disebut lain):
  - `tahun_ajaran(id, nama text not null unique, mulai date not null, selesai date not null check (selesai > mulai), aktif boolean not null default false)`; indeks unik parsial `tahun_ajaran_aktif_uk on (aktif) where aktif` (paling banyak satu aktif).
  - `akun(id uuid primary key references auth.users(id) on delete cascade, nama text not null, peran text not null check (peran in ('admin','guru','siswa')), nomor_induk text not null unique, dibuat_pada timestamptz not null default now())`.
  - `kelas(id, tahun_ajaran_id uuid not null references tahun_ajaran on delete restrict, tingkat smallint not null check (tingkat in (10,11,12)), jurusan text not null, nama text not null, wali_id uuid references akun(id) on delete restrict, unique (tahun_ajaran_id, nama), unique (id, tahun_ajaran_id))`; pemicu `jaga_kelas_wali` menolak `wali_id` yang `akun.peran <> 'guru'`.
  - `murid(id, nis text unique, nama text not null, jurusan text, akun_id uuid unique references akun(id) on delete set null)`.
  - `keanggotaan_kelas(murid_id uuid references murid on delete cascade, kelas_id uuid, tahun_ajaran_id uuid, primary key (murid_id, kelas_id), unique (murid_id, tahun_ajaran_id), foreign key (kelas_id, tahun_ajaran_id) references kelas(id, tahun_ajaran_id))`.
- Produces (fungsi, semuanya `stable security definer set search_path = public`): `app_peran() returns text` (peran `auth.uid()` dari `akun`, null bila tidak ada), `app_wali(p_kelas uuid) returns boolean` (true bila `kelas.wali_id = auth.uid()`), `app_murid_id() returns uuid` (id `murid` milik akun pemanggil, null bila bukan siswa).
- RLS: `tahun_ajaran`, `kelas`: `select` untuk semua `authenticated`, tulis hanya `app_peran() = 'admin'`. `akun`: `select` baris sendiri atau admin; tulis hanya admin. `murid`: `select` admin, siswa pemilik (`akun_id = auth.uid()`), dan guru yang wali kelas murid itu (lewat `keanggotaan_kelas` + `app_wali`); tulis hanya admin. `keanggotaan_kelas`: `select` admin, siswa untuk barisnya sendiri, wali kelas yang bersangkutan; tulis hanya admin. Hak `grant` mengikuti: `select` ke `authenticated` untuk semua; `insert/update/delete` ke `authenticated` hanya dengan policy admin. Penghapusan baris `akun` yang jadi `kelas.wali_id` ditolak oleh `on delete restrict`.

- [ ] **Step 1:** Uji statis Task 1 sudah menuntut inventaris `01-inti.sql`; jalankan `node --test tests/unit/skema.test.js` dan catat uji `01-inti` gagal.
- [ ] **Step 2:** Tulis `01-inti.sql` sesuai blok Interfaces di atas, berurutan: tabel → indeks → fungsi bantu → pemicu → `enable row level security` → `revoke`/`grant` → policy (`drop policy if exists` sebelum tiap `create policy`).
- [ ] **Step 3:** Jalankan `node --test tests/unit/skema.test.js`; uji untuk `01-inti.sql` hijau, sisanya masih merah (belum ada berkas lain).
- [ ] **Step 4: Commit** `skema: tabel inti (tahun ajaran, kelas, akun, murid, keanggotaan)`.

### Task 3: Program per kelas dan kehadiran (`02-program.sql`)

**Files:**
- Create: `supabase/skema/02-program.sql`

**Interfaces:**
- Consumes: Task 2 (`kelas`, `tahun_ajaran`, `murid`, `keanggotaan_kelas`, `akun`, `app_peran()`, `app_wali(uuid)`, `app_murid_id()`).
- Produces:
  - `program(id, kode text not null unique check (kode ~ '^[a-z0-9-]{2,40}$'), nama text not null, jenis text not null check (jenis in ('pkl','ki','event')), deskripsi text not null default '')`; baris bawaan (insert `on conflict (kode) do nothing`): `('pkl','Praktik Kerja Lapangan','pkl')`, `('ki','Kunjungan Industri','ki')`.
  - `program_kelas(program_id references program on delete cascade, kelas_id references kelas on delete cascade, mulai date, selesai date, aktif boolean not null default true, pengaturan jsonb not null default '{}' check (jsonb_typeof(pengaturan) = 'object'), primary key (program_id, kelas_id), check (mulai is null or selesai is null or selesai >= mulai))`.
  - `program_bawaan_tingkat(tingkat smallint, program_id, primary key (tingkat, program_id))` dengan isi `(11, ki)`, `(12, pkl)`; tingkat 10 sengaja tanpa baris.
  - `terapkan_program_bawaan(p_kelas uuid) returns int`: menyisipkan `program_kelas` untuk tiap program bawaan tingkat kelas itu (`mulai`/`selesai` = periode `tahun_ajaran` kelas itu; `pengaturan` = `{"maks_kunjungan":10}` untuk jenis `pkl`, `{}` selain itu; `on conflict do nothing`), mengembalikan jumlah baris baru. Pemicu `after insert on kelas` memanggilnya. Tidak pernah melempar galat bila tidak ada program bawaan (mengembalikan 0).
  - `jaga_program_kelas()` (pemicu `before insert or update on program_kelas`): untuk program jenis `pkl`, `pengaturan->>'maks_kunjungan'` wajib bilangan bulat 3–50 (galat `23514`, pesan "Maks. kunjungan PKL harus 3 sampai 50"); jenis lain hanya wajib objek.
  - `kehadiran_program(program_id, murid_id, tanggal date, status text check (status in ('hadir','izin','sakit','alpha')), catatan text not null default '' check (char_length(catatan) <= 1000), dicatat_oleh uuid references akun(id) on delete set null, primary key (program_id, murid_id, tanggal))`; pemicu `jaga_kehadiran_program`: murid harus anggota kelas yang punya `program_kelas` aktif untuk program itu, tanggal tidak di masa depan (Asia/Jakarta) dan dalam `mulai..selesai` kelas bila terisi, `dicatat_oleh` diisi `auth.uid()` saat insert.
- RLS: `program`, `program_kelas`, `program_bawaan_tingkat`: baca semua `authenticated`, tulis admin. `kehadiran_program`: admin semua; guru wali kelas murid itu boleh `select/insert/update` (tanpa delete); siswa hanya `select` barisnya sendiri (`murid_id = app_murid_id()`).

- [ ] **Step 1:** Tambahkan ke `skema.test.js` dua uji isi: (a) `02-program.sql` memuat insert bawaan `(11` dan `(12` dan TIDAK memuat `(10` pada `program_bawaan_tingkat`; (b) memuat `maks_kunjungan` dan angka `3` serta `50` pada `jaga_program_kelas`. Jalankan → gagal.
- [ ] **Step 2:** Tulis `02-program.sql`.
- [ ] **Step 3:** Jalankan `node --test tests/unit/skema.test.js` → uji `02-program` hijau.
- [ ] **Step 4: Commit** `skema: program per kelas, program bawaan per tingkat, kehadiran event`.

### Task 4: Tabel PKL dan aturan kunjungan (`03-pkl.sql`)

**Files:**
- Create: `supabase/skema/03-pkl.sql`

**Interfaces:**
- Consumes: Task 2 dan 3 (`murid`, `kelas`, `keanggotaan_kelas`, `akun`, `program`, `program_kelas`, `app_peran()`, `app_wali(uuid)`, `app_murid_id()`).
- Produces (kolom dan daftar pilihan disalin dari skema lama, `supabase/migrasi/migrasi-penerjunan.sql`, `migrasi-dudi.sql`, `migrasi-kuota-kunjungan.sql`, `migrasi-bukti-kunjungan.sql`; nilai pilihan `Sudah/Belum`, `status_pkl`, `mou`, `bpjs` tidak boleh berubah):
  - `pkl_tempat(id, nama text not null unique, alamat, kontak, pendamping, jabatan_pendamping, email, bidang_usaha, jam_kerja)` dengan batas panjang seperti `tempat_teks_ck`; `pkl_tempat_tautan(id, tempat_id references pkl_tempat on delete cascade, token text not null unique, dibuat_oleh references akun on delete set null, dibuat_pada, kedaluwarsa timestamptz not null, dicabut boolean default false, dipakai_pada)`.
  - `pkl_penempatan(id, murid_id, kelas_id, guru_id uuid not null references akun(id) on delete restrict, tempat_id uuid references pkl_tempat on delete set null, mulai date, selesai date, buku_jurnal, tgl_ambil_jurnal, status_pkl, tgl_mulai_pkl, penyerahan_resmi, tgl_penyerahan, mou, ba, bpjs, kendala, tindak_lanjut, diperbarui_pada timestamptz not null default now(), diperbarui_oleh uuid, unique (murid_id, kelas_id), foreign key (murid_id, kelas_id) references keanggotaan_kelas(murid_id, kelas_id))`. Pemicu `pkl_jaga_penempatan`: `guru_id` harus `akun.peran = 'guru'`; kelas harus punya `program_kelas` aktif untuk program `pkl` (galat `23514`, "Kelas ini tidak menjalankan PKL"); pemanggil non-admin tidak boleh mengubah `murid_id, kelas_id, guru_id, tempat_id, bpjs` (galat `42501`, "Kolom ini hanya dapat diubah panitia"); mengisi `diperbarui_pada/oleh`.
  - `pkl_kunjungan(id, penempatan_id references pkl_penempatan on delete cascade, guru_id references akun on delete restrict, tanggal date not null, jenis text not null default 'monitoring' check (jenis in ('penerjunan','monitoring','penarikan')), kehadiran, sikap smallint 1–4, kesesuaian smallint 1–4, catatan, tindak_lanjut, bukti_path text check (char_length(bukti_path) <= 300), dibuat_pada, diubah_pada)`. Pemicu `pkl_jaga_kunjungan`: tanggal tidak di masa depan (Asia/Jakarta), `penempatan_id` dan `guru_id` tidak bisa diubah, mengisi `dibuat_pada/diubah_pada`. Pemicu `pkl_jaga_kuota`: memindahkan aturan `jaga_kuota_kunjungan` lama apa adanya (jendela tanggal, kuota total, kuota monitoring = maks − 2, satu penerjunan, satu penarikan, urutan penerjunan paling awal / penarikan paling akhir), tetapi membaca periode dan `maks_kunjungan` dari `program_kelas` (program `pkl`, kelas penempatan) alih-alih `pkl_periode`; bila kelas tidak punya baris `program_kelas` aktif, menolak dengan "Kelas ini tidak menjalankan PKL".
  - `pkl_jadwal(kelas_id references kelas on delete cascade, urutan smallint check (urutan between 1 and 48), mulai date not null, selesai date not null, check (selesai >= mulai), primary key (kelas_id, urutan))`.
  - `pkl_kejadian(id, tanggal, penempatan_id references pkl_penempatan on delete cascade, guru_id references akun on delete restrict, kejadian, tindakan, butuh_bantuan, status, tanggapan_panitia, dibuat_pada, diubah_pada)` + pemicu `pkl_jaga_kejadian` (aturan sama dengan `jaga_kejadian` lama: tanggal tidak di masa depan; non-admin tidak mengisi `status`/`tanggapan_panitia`).
  - `pkl_laporan(id, murid_id uuid not null unique references murid on delete cascade, isi jsonb check (octet_length(isi::text) < 2097152), status in ('draf','dikirim','perlu_revisi','disetujui'), file_path, dikirim_pada, diperbarui_pada)`, `pkl_catatan(id, laporan_id references pkl_laporan on delete cascade, guru_id references akun on delete cascade, isi text check (char_length(isi) between 1 and 4000), dibuat_pada)`.
  - Bucket Storage privat `pkl-bukti` (3 MB, jpeg/png/webp) dengan policy baca/tulis/hapus berfolder `<auth.uid()>/` seperti bucket lama, tulis hanya untuk `app_peran() in ('guru','admin')`.
- RLS ringkas: admin semua. Guru: `select` penempatan dan kunjungan/kejadian bila `guru_id = auth.uid()` ATAU `app_wali(penempatan.kelas_id)`; `insert/update` kunjungan dan kejadian hanya bila ia `guru_id` penempatan itu dan `app_peran() = 'guru'`; tanpa delete oleh guru. Guru boleh `update` `pkl_tempat` (bukan nama) bila tempat itu dipakai penempatannya (aturan `tempat_guru_ubah` lama). Siswa: `select` penempatannya sendiri saja (`murid_id = app_murid_id()`) dan `pkl_laporan` miliknya. `pkl_jadwal`: baca semua, tulis admin.

- [ ] **Step 1:** Tambahkan ke `skema.test.js` uji isi: `03-pkl.sql` memuat semua nilai pilihan `status_pkl` dan `mou` lama persis (ambil daftar dari `supabase/migrasi/migrasi-penerjunan.sql` saat uji berjalan dan bandingkan), dan memuat `'pkl-bukti'` tetapi bukan `'bukti-kunjungan'`. Jalankan → gagal.
- [ ] **Step 2:** Tulis `03-pkl.sql` mengikuti Interfaces.
- [ ] **Step 3:** Jalankan `node --test tests/unit/skema.test.js` → hijau untuk `03-pkl`.
- [ ] **Step 4: Commit** `skema: tabel PKL, aturan kunjungan per kelas, bucket pkl-bukti`.

### Task 5: Audit, pengelolaan akun, dan fungsi PKL (`04-fungsi.sql`)

**Files:**
- Create: `supabase/skema/04-fungsi.sql`

**Interfaces:**
- Consumes: Task 2–4.
- Produces:
  - `jejak_audit(id bigint generated always as identity primary key, waktu timestamptz default now(), pelaku uuid, pelaku_nama text default '', aksi text check (aksi in ('INSERT','UPDATE','DELETE','SANDI')), tabel text not null, baris_id text, subjek text default '', perubahan jsonb, data jsonb)`; hanya admin `select`; pemicu `app_catat_jejak()` (security definer, kata sandi tidak pernah dicatat, `pkl_laporan.isi` dikecualikan) dipasang `after insert or update or delete` pada `akun, kelas, murid, keanggotaan_kelas, program_kelas, pkl_penempatan, pkl_kunjungan, pkl_kejadian, pkl_tempat, pkl_jadwal`.
  - `app_akun_buat(p_nomor_induk text, p_nama text, p_peran text, p_sandi text) returns uuid`: hanya admin; `p_nomor_induk` huruf kecil `^[a-z0-9][a-z0-9._-]{1,40}$`; peran ∈ admin/guru/siswa; sandi ≥ 8; email `<nomor_induk>@humas.local`; menyisipkan `auth.users`, `auth.identities`, `akun` (pola sama dengan `admin_buat_akun` lama); tolak duplikat (`23505`).
  - `app_akun_ganti_sandi(p_id uuid, p_sandi text) returns void` (admin; sandi ≥ 8; mencatat aksi `SANDI`).
  - `app_akun_hapus(p_id uuid) returns void`: admin; tolak akun sendiri; tolak bila akun masih `kelas.wali_id` atau `pkl_penempatan.guru_id` dengan pesan "Akun ini masih menjadi wali kelas atau pembimbing; alihkan dulu" (`23503`).
  - `pkl_progres() returns table(id uuid, murid_id uuid, nama text, kelas text, jurusan text, guru_id uuid, guru_nama text, tempat_nama text, hubungan text, penerjunan_tgl date, monitoring_jumlah int, monitoring_terakhir date, monitoring_maks int, penarikan_tgl date)`: id = `pkl_penempatan.id`; `hubungan` ∈ `semua | bimbingan+walas | bimbingan | walas`; `monitoring_maks` = `maks_kunjungan − 2` dari `program_kelas` (bawaan 8); hanya baris milik pemanggil (admin semua; guru bila pembimbing atau wali); hanya penempatan di tahun ajaran aktif.
  - `pkl_tabel_kontrol() returns table(id uuid, nama text, kelas text, jurusan text, guru_id uuid, guru_nama text, tempat_nama text, buku_jurnal text, tgl_ambil_jurnal date, status_pkl text, tgl_mulai_pkl date, penyerahan_resmi text, tgl_penyerahan date, mou text, ba text, bpjs text, kendala text, tindak_lanjut text, diperbarui_pada timestamptz)` (admin semua, guru hanya yang ia bimbing).
  - `pkl_boleh_kelola_tempat(p_tempat uuid) returns boolean`; `pkl_tautan_buat(p_tempat uuid, p_hari int default 14) returns table(token text, kedaluwarsa timestamptz)`; `pkl_tautan_cabut(p_tempat uuid) returns void`; `pkl_dudi_ambil(p_token text) returns jsonb`; `pkl_dudi_isi(p_token text, p_alamat text, p_kontak text, p_pendamping text, p_jabatan text, p_email text, p_bidang text, p_jam text) returns void`. Perilaku, batas panjang, galat `P0002`, dan pesan disalin dari `tautan_dudi_buat/cabut`, `dudi_ambil`, `dudi_isi` lama; hanya dua fungsi DUDI yang di-`grant execute ... to anon`.
  - Semua fungsi lain: `revoke all ... from public, anon; grant execute ... to authenticated`.

- [ ] **Step 1:** Tambahkan ke `skema.test.js` uji isi: `04-fungsi.sql` tidak memuat `to anon` kecuali untuk `pkl_dudi_ambil` dan `pkl_dudi_isi`; `app_akun_buat` memuat `@humas.local` dan tidak memuat `@pkl.humas.local`/`@ki.humas.local`; `jejak_audit` tidak ada kolom bernama `sandi`. Jalankan → gagal.
- [ ] **Step 2:** Tulis `04-fungsi.sql`.
- [ ] **Step 3:** Jalankan `node --test tests/unit/skema.test.js` → seluruh uji statis hijau; jalankan `node --test tests/unit/*.test.js` → semua hijau.
- [ ] **Step 4: Commit** `skema: audit, pengelolaan akun, fungsi PKL, DUDI`.

### Task 6: Uji perilaku RLS di SQL Editor (`supabase/skema/tests/uji-rls.sql`)

**Files:**
- Create: `supabase/skema/tests/uji-rls.sql`

**Interfaces:**
- Consumes: `01–04`. Berjalan di SQL Editor sebagai `postgres` dalam satu transaksi yang di-`rollback` di akhir (tidak meninggalkan data). Pola: fungsi sementara `uji_sebagai(p_uid uuid)` yang menjalankan `set local role authenticated` dan `set local request.jwt.claims = '{"sub":"<uid>","role":"authenticated"}'`; fungsi `cek(p_nama text, p_ok boolean)` yang `raise notice 'LOLOS: %'` atau `'FAIL: %'`. Berkas diakhiri ringkasan jumlah `FAIL` (harus 0).
- Data uji (dibuat di awal, di-rollback): satu tahun ajaran aktif, kelas `X RPL 1` (10), `XI RPL 1` (11, wali guru A), `XII RPL 1` (12, wali guru A), akun admin, guru A, guru B, siswa S1 (murid di XII RPL 1), siswa S2, penempatan S1→guru B.

- [ ] **Step 1: Tulis skenario** (masing-masing satu `cek`):
  1. Kelas X: `program_kelas` kosong; kelas XI: tepat `ki`; kelas XII: tepat `pkl` (otomatis lewat pemicu).
  2. Murid yang sama dimasukkan ke dua kelas pada tahun ajaran sama → galat unik; di tahun ajaran lain → berhasil.
  3. Admin dapat insert/update `kelas`; guru dan siswa tidak (galat 42501 atau 0 baris).
  4. Guru A (wali XII RPL 1, bukan pembimbing) melihat penempatan S1 dan kunjungannya tetapi insert kunjungan ditolak.
  5. Guru B (pembimbing S1) insert kunjungan penerjunan berhasil; kunjungan kedua `penerjunan` ditolak; kunjungan bertanggal masa depan ditolak; di luar jendela `program_kelas` ditolak; setelah `maks_kunjungan` penuh ditolak.
  6. Guru C (tidak terkait) tidak melihat penempatan, kunjungan, maupun murid S1.
  7. Siswa S1 hanya melihat murid dirinya sendiri dan penempatannya; S2 tidak melihat S1.
  8. `anon`: `select` dari tabel apa pun gagal; `pkl_dudi_ambil('token-palsu')` memberi galat `P0002` (bukan 42501); `pkl_progres()` ditolak.
  9. `app_akun_hapus` pada guru A (wali) ditolak dengan pesan wali/pembimbing; pada akun tanpa keterikatan berhasil.
  10. Guru A tidak dapat mengubah `pkl_penempatan.tempat_id` (galat 42501); admin dapat.
  11. Kehadiran event: wali kelas dapat mencatat untuk murid kelasnya, ditolak untuk murid kelas lain; murid bukan anggota kelas program ditolak.
  12. `jejak_audit` terisi untuk perubahan di atas dan tidak memuat kata sandi; guru tidak dapat `select`-nya.
- [ ] **Step 2: Tambahkan ke `skema.test.js`** uji bahwa `uji-rls.sql` berakhir dengan `rollback`, memuat 12 pemanggilan `cek(` bernomor skenario di komentarnya, dan tidak memuat `commit;`.
- [ ] **Step 3:** Jalankan `node --test tests/unit/skema.test.js` → hijau.
- [ ] **Step 4:** Catatan serah-terima di README `supabase/skema/`: urutan menjalankan `01 → 04` lalu `tests/uji-rls.sql`; hasil yang benar = ringkasan `0 FAIL`. (Uji ini hanya bisa dijalankan manusia di Supabase.)
- [ ] **Step 5: Commit** `skema: uji perilaku RLS (SQL Editor)`.

### Task 7: Skrip impor akun, kelas, murid, dan penempatan (`supabase/skema/impor/impor_skema.py`)

**Files:**
- Create: `supabase/skema/impor/impor_skema.py`
- Test: `supabase/skema/impor/test_impor_skema.py`
- Modify: `.gitignore` (tambahkan `supabase/skema/impor/hasil/` dan `supabase/skema/impor/__pycache__/`)

**Interfaces:**
- Produces: CLI `python supabase/skema/impor/impor_skema.py <berkas.xlsx | folder-csv> [--keluar DIR] [--templat]`. Masukan: empat lembar (xlsx) atau empat CSV bernama sama: `Akun(nomor_induk, nama, peran, sandi)`, `Kelas(tahun_ajaran, nama, tingkat, jurusan, wali)`, `Murid(nis, nama, jurusan, kelas, akun)`, `Penempatan(nis_atau_nama, kelas, guru, tempat, mulai, selesai)`; `wali`/`guru` berisi `nomor_induk` guru; `akun` (di Murid) berisi `nomor_induk` akun siswa bila punya. Keluaran: `impor-skema.sql` dan `daftar-sandi.csv` di `--keluar` (bawaan `supabase/skema/impor/hasil/`).
- Fungsi murni yang diuji: `baca_lembar(path) -> dict[str, list[dict]]`, `validasi(lembar) -> (data, galat)` (galat berupa daftar teks `"<lembar> baris N: ..."`, nomor baris = nomor baris Excel), `buat_sql(data) -> str`, `normalisasi_id(s) -> str` (pangkas, huruf kecil, spasi → `-`).
- SQL yang dihasilkan memakai fungsi/tabel Task 2–4 dan aman diulang: akun baru dibuat seperti `app_akun_buat` (insert langsung `auth.users` + `auth.identities` + `akun`, dilewati bila email ada), `tahun_ajaran` dibuat bila belum ada (yang pertama di berkas dijadikan `aktif` hanya bila belum ada yang aktif), `kelas` (pemicu Task 3 mengisi program bawaan), `murid` dicocokkan lewat `nis` bila terisi, bila tidak lewat (nama, kelas), `keanggotaan_kelas`, `pkl_tempat` (dibuat bila nama belum ada), `pkl_penempatan` (dilewati bila sudah ada).

- [ ] **Step 1: Tulis uji** `test_impor_skema.py` (nama dan pernyataan):
  - `test_normalisasi_id`: `' Budi Santoso '` → `'budi-santoso'`; kosong → `ValueError`.
  - `test_validasi_melaporkan_per_baris`: berkas dengan NIS ganda, `peran` salah, sandi < 8, kelas di lembar Murid yang tidak ada di lembar Kelas, `tingkat` selain 10/11/12, guru pada Penempatan yang tidak ada di lembar Akun → tiap kesalahan muncul sebagai satu teks berawalan `"<lembar> baris N:"` dan `data` tidak dipakai.
  - `test_nis_kosong_diizinkan`: murid tanpa NIS lolos bila (nama, kelas) unik; dua murid sama (nama, kelas) tanpa NIS → galat.
  - `test_sql_aman_dan_domain_baru`: nama `D'Arc` menjadi `'D''Arc'`; memuat `@humas.local`; tidak memuat `@pkl.humas.local` maupun `@ki.humas.local`; memuat `on conflict` atau pemeriksaan `exists` untuk akun/murid/penempatan (idempoten).
  - `test_sandi_acak_bila_kosong`: sandi kosong → 10 karakter acak, tercantum di `daftar-sandi.csv`.
  - `test_templat_lolos_validasi`: berkas templat bawaan lolos `validasi` tanpa galat.
- [ ] **Step 2:** `cd supabase/skema/impor && python -m unittest discover -s .` → GAGAL.
- [ ] **Step 3:** Implementasikan `impor_skema.py` (pola dan validasi mengikuti `supabase/impor/impor_akun.py` dan `supabase/ki/impor_akun_ki.py`; templat bawaan berupa empat CSV contoh kecil di `supabase/skema/impor/templat/`).
- [ ] **Step 4:** Jalankan ulang uji → hijau; hapus `__pycache__`.
- [ ] **Step 5: Commit** `skema: skrip impor akun, kelas, murid, penempatan + uji`.

### Task 8: Panduan peralihan dan berkas penghapusan skema lama

**Files:**
- Create: `supabase/skema/99-hapus-skema-lama.sql`
- Create: `supabase/skema/PERALIHAN.md`
- Modify: `README.md` (bagian struktur folder dan satu bagian "Skema terpadu"), `docs/superpowers/specs/2026-12-02-skema-terpadu-design.md` (status: disetujui, bagian 1 selesai)

**Interfaces:**
- Produces: `99-hapus-skema-lama.sql` yang **tidak melakukan apa pun** kecuali `set_config('app.konfirmasi_hapus', ...)` bernilai `'YA-HAPUS-SKEMA-LAMA'` telah di-set oleh pemanggil di sesi yang sama (bila tidak, `raise exception 'Konfirmasi hapus belum diberikan'` di baris pertama blok `do`). Isinya `drop table if exists ... cascade` untuk tabel lama yang dilarang di Global Constraints, `drop function if exists` untuk fungsi lama, penghapusan policy Storage `bukti_*` dan bucket `bukti-kunjungan` (hanya bila kosong), dan `drop table ki_profil`. Berkas ini TIDAK dijalankan dalam rencana ini.
- `PERALIHAN.md` memuat, berurutan: (1) cadangan (ekspor CSV tiap tabel lama dari dashboard + `pg_dump` bila ada, simpan di luar repo), (2) pasang `01–04`, (3) jalankan `tests/uji-rls.sql` dan pastikan `0 FAIL`, (4) impor data lewat `impor_skema.py`, (5) syarat sebelum langkah 6: halaman PKL (bagian 2) sudah memakai skema baru, (6) hapus skema lama (di luar jam pemakaian; set konfirmasi lalu jalankan `99`), (7) cara kembali bila gagal (pulihkan dari cadangan).

- [ ] **Step 1:** Tambahkan ke `skema.test.js`: `99-hapus-skema-lama.sql` memuat `Konfirmasi hapus belum diberikan` sebelum `drop` pertama, menyebut setiap tabel lama dari `DILARANG`, dan TIDAK terdaftar di `INVENTARIS` urutan pemasangan (tidak ikut dijalankan berurutan). Jalankan → gagal.
- [ ] **Step 2:** Tulis kedua berkas dan perbarui README/spec.
- [ ] **Step 3:** Jalankan `node --test tests/unit/*.test.js` dan `cd supabase/skema/impor && python -m unittest discover -s .` → semua hijau.
- [ ] **Step 4: Commit** `skema: panduan peralihan dan berkas hapus skema lama (terkunci konfirmasi)`; push ke `main`.
