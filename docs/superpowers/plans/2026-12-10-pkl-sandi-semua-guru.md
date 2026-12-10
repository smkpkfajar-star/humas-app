# Ganti Sandi Semua Guru Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Admin mengganti sandi semua akun guru sekaligus dari superadmin PKL.

**Architecture:** Satu fungsi RPC `security definer` melakukan seluruh penggantian dalam satu transaksi. Panel hanya mengumpulkan sandi, meminta konfirmasi, lalu memanggilnya.

**Tech Stack:** Postgres/Supabase (SQL), JavaScript tanpa framework, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-10-pkl-sandi-semua-guru-design.md`

## Global Constraints

- Kena: peran `guru` (termasuk nonaktif). Tidak kena: `admin`, guru di `ki_akses_admin`, `siswa`.
- Sandi minimal 8 karakter; tidak disimpan di berkas, git, maupun jejak audit.
- Teks antarmuka bahasa Indonesia; label tombol persis `Ganti sandi semua guru`.

## Review Focus

- Sandi berspasi di awal/akhir: dipangkas, sama seperti ganti sandi satu akun (diuji di Task 2).
- Sandi lebih dari 72 karakter: ditolak, karena bcrypt mengabaikan sisanya (Task 1 dan 2).
- Dua isian sandi berbeda: tidak ada yang diganti (Task 2).
- Pemanggil bukan admin, termasuk guru rangkap di luar panel admin: ditolak `42501` (Task 1).
- `12` belum dipasang di Supabase: pesan "Fungsi belum ada di database" yang sudah ada di `pesanGalat` (diperiksa di Task 2).

---

### Task 1: Fungsi database

**Files:**
- Create: `supabase/skema/12-pkl-sandi-guru.sql`, `supabase/skema/tests/uji-pkl-sandi-guru.sql`
- Modify: `supabase/skema/README.md` (bagian baru setelah `11`)
- Test: `tests/unit/skema.test.js`

**Interfaces:**
- Produces: `public.app_ganti_sandi_semua_guru(p_sandi text) returns integer` (jumlah akun diganti; 0 bila tidak ada).

- [ ] **Step 1: Tulis uji statis yang gagal** di `tests/unit/skema.test.js`, mengikuti cara berkas itu membaca SQL. Isi `12-pkl-sandi-guru.sql` harus cocok dengan:
  `/function public\.app_ganti_sandi_semua_guru\(p_sandi text\)/`, `/security definer/`,
  `/app_peran\(\) is distinct from 'admin'/`, `/peran = 'guru'/`, `/ki_akses_admin/`, `/auth\.sessions/`,
  `/revoke all on function public\.app_ganti_sandi_semua_guru\(text\) from public, anon/`
- [ ] **Step 2:** `node --test tests/unit/skema.test.js` → FAIL (berkas belum ada).
- [ ] **Step 3: Tulis `12-pkl-sandi-guru.sql`.** Pola penggantian, sesi, dan audit mengikuti `supabase/skema/sandi-siswa.sql`; pemeriksaan admin dan `pelaku` mengikuti `app_akun_ganti_sandi` di `07-ki-sandi.sql`. Panjang di luar 8..72 → errcode `23514`, pesan `Kata sandi minimal 8 karakter` / `Kata sandi maksimal 72 karakter`. `gen_salt` per baris. `grant execute` hanya ke `authenticated`.
- [ ] **Step 4: Tulis `uji-pkl-sandi-guru.sql`** dengan kerangka `uji-pkl-walas.sql` (satu transaksi, rollback, judul `UJI-PKL-SANDI-GURU`). Skenario: anon, siswa, guru biasa, dan guru rangkap tanpa penanda panel ditolak; sandi 7 dan 73 karakter ditolak; admin berhasil; sidik guru dan guru nonaktif berubah; sidik admin, guru rangkap, dan siswa tetap; sesi guru terhapus; ada baris audit `SANDI` per guru.
- [ ] **Step 5:** Tambahkan petunjuk pemasangan di README (jalankan `12` setelah `11`, lalu uji; hasil benar `0 FAIL`).
- [ ] **Step 6:** `node --test tests/unit/skema.test.js` → PASS. Commit bersama spec dan rencana: `pkl: fungsi ganti sandi semua guru`.

### Task 2: Tombol dan jendela di superadmin

**Files:**
- Modify: `src/assets/js/pkl/admin.js`, `src/PKL/admin/index.html` (di sebelah `#btn-tambah`)
- Test: `tests/unit/admin.test.js`

**Interfaces:**
- Consumes: `app_ganti_sandi_semua_guru({ p_sandi })`.
- Produces: `PKLAdmin.fieldsSandiGuru()` → `[{k:'sandi', tipe:'sandi', min:8, maks:72, wajib:true}, {k:'ulang', tipe:'sandi', min:8, maks:72, wajib:true, samaDengan:'sandi'}]` (plus `label`); `periksaForm` mengenal `samaDengan`.

- [ ] **Step 1: Tulis uji yang gagal:**

```js
test('periksaForm: sandi semua guru harus sama, dipangkas, dan 8-72 karakter', () => {
  const f = A.fieldsSandiGuru();
  assert.match(A.periksaForm(f, { sandi: 'abcdefgh', ulang: 'abcdefgx' }, 'buat').galat.ulang, /tidak sama/);
  assert.match(A.periksaForm(f, { sandi: 'pendek', ulang: 'pendek' }, 'buat').galat.sandi, /minimal 8/);
  const panjang = 'a'.repeat(73);
  assert.match(A.periksaForm(f, { sandi: panjang, ulang: panjang }, 'buat').galat.sandi, /maksimal 72/);
  const baik = A.periksaForm(f, { sandi: ' abcdefgh ', ulang: 'abcdefgh' }, 'buat');
  assert.deepEqual(baik.galat, {});
  assert.equal(baik.data.sandi, 'abcdefgh');
});
```

- [ ] **Step 2:** `node --test tests/unit/admin.test.js` → FAIL.
- [ ] **Step 3:** Implementasikan `fieldsSandiGuru` dan `samaDengan` (pesan `<label> tidak sama.`).
- [ ] **Step 4:** Tambah `dialogSandiGuru()`: `formulir` (nilai awal kosong) → `konfirmasi` bahaya (`Sandi lama semua guru tidak berlaku lagi, termasuk untuk masuk KI. Guru yang sedang masuk dikeluarkan. Admin dan siswa tidak berubah.`) → `panggil` → `kabar`: `Kata sandi N akun guru diganti.` atau `Tidak ada akun guru.` Tombol `#btn-sandi-guru` hanya tampil saat tab `profil`. Muat ulang data setelah berhasil.
- [ ] **Step 5:** `node --test "tests/unit/*.test.js"` → PASS; `node scripts/build.mjs` → selesai tanpa galat.
- [ ] **Step 6:** Buka superadmin di browser (bila bisa masuk) dan periksa tombol serta jendelanya, tanpa mengonfirmasi penggantian pada data asli. Bila tidak bisa, katakan belum diperiksa.
- [ ] **Step 7:** Commit `pkl superadmin: tombol ganti sandi semua guru`, lalu push ke `main`.
