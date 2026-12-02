'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.join(__dirname, '../../supabase/skema');

const INVENTARIS = {
  '01-inti.sql': {
    tabel: ['tahun_ajaran', 'akun', 'kelas', 'murid', 'keanggotaan_kelas'],
    fungsi: ['app_peran', 'app_wali', 'app_murid_id']
  },
  '02-program.sql': {
    tabel: ['program', 'program_kelas', 'program_bawaan_tingkat', 'kehadiran_program'],
    fungsi: ['terapkan_program_bawaan', 'jaga_program_kelas', 'jaga_kehadiran_program']
  },
  '03-pkl.sql': {
    tabel: ['pkl_tempat', 'pkl_tempat_tautan', 'pkl_penempatan', 'pkl_kunjungan', 'pkl_jadwal', 'pkl_kejadian', 'pkl_laporan', 'pkl_catatan'],
    fungsi: ['pkl_jaga_penempatan', 'pkl_jaga_kunjungan', 'pkl_jaga_kuota', 'pkl_jaga_kejadian', 'pkl_jaga_laporan']
  },
  '04-fungsi.sql': {
    tabel: ['jejak_audit'],
    fungsi: ['app_catat_jejak', 'app_akun_buat', 'app_akun_ganti_sandi', 'app_akun_hapus', 'pkl_progres', 'pkl_tabel_kontrol',
      'pkl_boleh_kelola_tempat', 'pkl_tautan_buat', 'pkl_tautan_cabut', 'pkl_dudi_ambil', 'pkl_dudi_isi']
  }
};

// Nama lama (skema lama) yang tidak boleh dibuat di skema terpadu (daftar rencana, apa adanya).
const DILARANG = {
  tabel: ['profil', 'siswa', 'kunjungan', 'tempat_pkl', 'tempat_tautan', 'log_kejadian', 'laporan', 'catatan', 'bimbingan',
    'walas_kelas', 'pkl_periode', 'pkl_jadwal_monitoring', 'audit_log', 'ki_profil'],
  fungsi: ['peran_saya', 'membimbing', 'membimbing_folder', 'memiliki_siswa', 'jaga_peran', 'jaga_laporan', 'jaga_siswa',
    'jaga_kunjungan', 'jaga_kejadian', 'jaga_walas', 'jaga_kuota_kunjungan', 'siswa_kontrol', 'tempat_kontrol', 'tabel_kontrol',
    'norm_kelas', 'progres_pkl', 'catat_audit', 'admin_buat_akun', 'admin_ganti_sandi', 'admin_hapus_akun', 'boleh_kelola_tempat',
    'tautan_dudi_buat', 'tautan_dudi_cabut', 'dudi_ambil', 'dudi_isi'],
  bucket: ['bukti-kunjungan']
};

const PUBLIK = ['pkl_dudi_ambil', 'pkl_dudi_isi'];

function berkas() {
  if (!fs.existsSync(DIR)) return [];
  return fs.readdirSync(DIR).filter((f) => /^0.*\.sql$/.test(f)).sort();
}
function baca(f) { return fs.readFileSync(path.join(DIR, f), 'utf8'); }
/** Buang komentar blok dan baris agar pola tidak cocok pada komentar. */
function bersih(s) { return s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--.*$/gm, ''); }
function semua() {
  const daftar = berkas();
  assert.ok(daftar.length > 0, 'tidak ada supabase/skema/0*.sql');
  return daftar.map((f) => ({ f, s: bersih(baca(f)) }));
}
const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const T = '(?:if\\s+not\\s+exists\\s+)?';
const Q = '(?:public\\.)?"?';

for (const [f, inv] of Object.entries(INVENTARIS)) {
  test(`inventaris ${f}`, () => {
    assert.ok(fs.existsSync(path.join(DIR, f)), `${f} belum ada`);
    const s = bersih(baca(f));
    for (const t of inv.tabel) {
      assert.match(s, new RegExp(`create\\s+table\\s+${T}${Q}${esc(t)}"?\\b`, 'i'), `tabel ${t}`);
    }
    for (const fn of inv.fungsi) {
      assert.match(s, new RegExp(`create\\s+(?:or\\s+replace\\s+)?function\\s+${Q}${esc(fn)}"?\\s*\\(`, 'i'), `fungsi ${fn}`);
    }
  });
}

// ---- Aturan lint: tiap fungsi menerima SQL (tanpa komentar) dan mengembalikan daftar pelanggaran. ----

function cekRls(s) {
  const out = [];
  const re = /create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?"?([a-z_0-9]+)"?/gi;
  let m;
  while ((m = re.exec(s))) {
    const t = m[1];
    if (!new RegExp(`alter\\s+table\\s+(?:only\\s+)?${Q}${t}"?\\s+enable\\s+row\\s+level\\s+security`, 'i').test(s)) out.push(`RLS ${t}`);
    if (!new RegExp(`revoke\\s+all(?:\\s+privileges)?\\s+on\\s+(?:table\\s+)?${Q}${t}"?\\s+from\\s+[^;]*\\banon\\b`, 'i').test(s)) out.push(`revoke anon ${t}`);
  }
  return out;
}

function cekDilarang(s) {
  const out = [];
  for (const n of DILARANG.tabel) {
    const e = esc(n);
    if (new RegExp(`create\\s+table\\s+${T}${Q}${e}"?(?![a-z_0-9])`, 'i').test(s)) out.push(`tabel ${n}`);
    if (new RegExp(`create\\s+policy\\s+[^;]*?\\bon\\s+${Q}${e}"?(?![a-z_0-9])`, 'i').test(s)) out.push(`policy pada ${n}`);
  }
  for (const n of DILARANG.fungsi) {
    if (new RegExp(`create\\s+(?:or\\s+replace\\s+)?function\\s+${Q}${esc(n)}"?\\s*\\(`, 'i').test(s)) out.push(`fungsi ${n}`);
  }
  for (const n of DILARANG.bucket) {
    if (new RegExp(`insert\\s+into\\s+storage\\.buckets[^;]*['"]${esc(n)}['"]`, 'i').test(s)) out.push(`bucket ${n}`);
  }
  return out;
}

function cekDrop(s) {
  const out = [];
  let m;
  const rp = /create\s+policy\s+("[^"]+"|[a-z_0-9]+)\s+on\s+((?:[a-z_0-9]+\.)?[a-z_0-9]+)/gi;
  while ((m = rp.exec(s))) {
    const d = new RegExp(`drop\\s+policy\\s+if\\s+exists\\s+${esc(m[1])}\\s+on\\s+${esc(m[2])}\\s*;`, 'i');
    if (!d.test(s.slice(0, m.index))) out.push(`policy ${m[1]} on ${m[2]}`);
  }
  const rt = /create\s+trigger\s+("[^"]+"|[a-z_0-9]+)\s+[^;]*?\bon\s+((?:public\.)?[a-z_0-9]+)/gi;
  while ((m = rt.exec(s))) {
    const d = new RegExp(`drop\\s+trigger\\s+if\\s+exists\\s+${esc(m[1])}\\s+on\\s+${esc(m[2])}\\s*;`, 'i');
    if (!d.test(s.slice(0, m.index))) out.push(`trigger ${m[1]} on ${m[2]}`);
  }
  return out;
}

function cekIdempoten(s) {
  const out = [];
  if (/create\s+table\s+(?!if\s+not\s+exists)/i.test(s)) out.push('create table tanpa if not exists');
  if (/create\s+function\b/i.test(s)) out.push('create function tanpa or replace');
  return out;
}

/** Seluruh pernyataan: dari "create or replace function" sampai ";" setelah badan $tag$...$tag$. */
function cekSecurityDefiner(s) {
  const out = [];
  const re = /create\s+or\s+replace\s+function\b[\s\S]*?(\$[a-z_0-9]*\$)[\s\S]*?\1[^;]*;/gi;
  let m;
  while ((m = re.exec(s))) {
    if (/security\s+definer/i.test(m[0]) && !/set\s+search_path/i.test(m[0])) out.push(m[0].slice(0, 60).replace(/\s+/g, ' '));
  }
  return out;
}

function cekRahasia(s) {
  const out = [];
  if (/service_role/i.test(s)) out.push('service_role');
  if (/password\s*[:=]\s*'[^']{4,}'/i.test(s)) out.push('literal password');
  if (/crypt\(\s*'[^']+'/i.test(s)) out.push('crypt literal');
  return out;
}

function cekGrant(s) {
  const out = [];
  let m;
  const re = /grant\s+execute\s+on\s+function\s+(?:public\.)?([a-z_0-9]+)[^;]*?\bto\s+([^;]+);/gi;
  while ((m = re.exec(s))) {
    if (/\banon\b/i.test(m[2]) && !PUBLIK.includes(m[1])) out.push(`${m[1]} untuk anon`);
  }
  if (/grant\b[^;]*\bto\b[^;]*\bpublic\b/i.test(s)) out.push('grant ... to public');
  if (/grant\b[^;]*\ball\s+functions\s+in\s+schema/i.test(s)) out.push('grant all functions in schema');
  if (/default\s+privileges/i.test(s)) out.push('alter default privileges');
  return out;
}

const ATURAN = {
  'setiap tabel punya RLS dan revoke dari anon': cekRls,
  'tidak membuat nama dari DILARANG': cekDilarang,
  'create policy/trigger didahului drop if exists, sama nama dan tabel': cekDrop,
  'create table memakai if not exists dan create function memakai or replace': cekIdempoten,
  'fungsi security definer memuat set search_path': cekSecurityDefiner,
  'tanpa service_role dan tanpa literal kata sandi': cekRahasia,
  'hanya fungsi publik yang di-grant execute ke anon (tanpa public/all functions/default privileges)': cekGrant
};

for (const [nama, cek] of Object.entries(ATURAN)) {
  test(nama, () => {
    for (const { f, s } of semua()) assert.deepEqual(cek(s), [], f);
  });
}

// ---- Uji mandiri aturan lint pada SQL mini (harus lolos walau berkas SQL belum ada). ----
test('self-test: RLS dan revoke', () => {
  const ok = 'create table if not exists public.x (id int);\nalter table public.x enable row level security;\nrevoke all on table public.x from anon;';
  assert.deepEqual(cekRls(ok), []);
  assert.deepEqual(cekRls('create table if not exists x (id int);\nalter table x enable row level security;\nrevoke all on x from anon;'), []);
  assert.deepEqual(cekRls('create table if not exists x (id int);'), ['RLS x', 'revoke anon x']);
  assert.deepEqual(cekRls('create table if not exists public.y (id int);\nalter table public.y enable row level security;'), ['revoke anon y']);
});

test('self-test: DILARANG', () => {
  assert.deepEqual(cekDilarang('create or replace function public.peran_saya() returns int'), ['fungsi peran_saya']);
  assert.deepEqual(cekDilarang('create function app_peran() returns int'), []);
  assert.deepEqual(cekDilarang("insert into storage.buckets (id, name) values ('bukti-kunjungan', 'bukti-kunjungan');"), ['bucket bukti-kunjungan']);
  assert.deepEqual(cekDilarang('create table if not exists public.profil (id int);'), ['tabel profil']);
  assert.deepEqual(cekDilarang('create table if not exists public.pkl_catatan (id int);'), []);
  assert.deepEqual(cekDilarang('create policy "p" on public.siswa for select using (true);'), ['policy pada siswa']);
});

test('self-test: drop sebelum create dan idempoten', () => {
  assert.deepEqual(cekDrop('drop policy if exists p on public.x;\ncreate policy p on public.x for select using (true);'), []);
  assert.equal(cekDrop('create policy p on public.x for select using (true);').length, 1);
  assert.equal(cekDrop('create trigger t before insert on public.x for each row execute function f();').length, 1);
  assert.deepEqual(cekDrop('drop trigger if exists t on public.x;\ncreate trigger t before insert on public.x for each row execute function f();'), []);
  assert.deepEqual(cekIdempoten('create table if not exists x (id int);\ncreate or replace function f() returns int as $$ select 1 $$ language sql;'), []);
  assert.equal(cekIdempoten('create table x (id int);').length, 1);
  assert.equal(cekIdempoten('create function f() returns int as $$ select 1 $$ language sql;').length, 1);
});

test('self-test: security definer (di depan atau di belakang badan)', () => {
  const depan = 'create or replace function f() returns int language sql security definer set search_path = public as $$ select 1 $$;';
  const belakang = 'create or replace function f() returns int as $$ begin return 1; end $$ language plpgsql security definer set search_path = public;';
  const salah = 'create or replace function f() returns int as $$ begin return 1; end $$ language plpgsql security definer;';
  const salahDepan = 'create or replace function f() returns int security definer as $x$ select 1 $x$ language sql;';
  const biasa = 'create or replace function f() returns int as $$ select 1 $$ language sql;';
  assert.deepEqual(cekSecurityDefiner(depan), []);
  assert.deepEqual(cekSecurityDefiner(belakang), []);
  assert.equal(cekSecurityDefiner(salah).length, 1);
  assert.equal(cekSecurityDefiner(salahDepan).length, 1);
  assert.deepEqual(cekSecurityDefiner(biasa), []);
});

test('self-test: rahasia dan literal sandi', () => {
  assert.deepEqual(cekRahasia('select 1;'), []);
  assert.deepEqual(cekRahasia("select crypt(p, gen_salt('bf'));"), []);
  assert.ok(cekRahasia("select crypt('rahasia123', gen_salt('bf'));").length > 0);
  assert.ok(cekRahasia("update x set password = 'abcdef';").length > 0);
  assert.ok(cekRahasia('select service_role;').length > 0);
});

test('self-test: grant ke anon', () => {
  assert.deepEqual(cekGrant('grant execute on function public.pkl_dudi_ambil(text) to anon, authenticated;'), []);
  assert.deepEqual(cekGrant('grant execute on function public.app_peran() to authenticated;'), []);
  assert.deepEqual(cekGrant('grant execute on function public.app_peran() to anon;'), ['app_peran untuk anon']);
  assert.ok(cekGrant('grant execute on all functions in schema public to anon;').length > 0);
  assert.ok(cekGrant('grant execute on function public.pkl_dudi_ambil(text) to public;').length > 0);
  assert.ok(cekGrant('alter default privileges in schema public grant execute on functions to anon;').length > 0);
});

// ---- Uji isi 02-program.sql ----
test('02-program: program bawaan tingkat 11 dan 12, tanpa tingkat 10', () => {
  const s = bersih(baca('02-program.sql'));
  const m = s.match(/insert\s+into\s+public\.program_bawaan_tingkat[\s\S]*?;/i);
  assert.ok(m, 'insert program_bawaan_tingkat tidak ada');
  assert.match(m[0], /\(\s*11\b/);
  assert.match(m[0], /\(\s*12\b/);
  assert.doesNotMatch(m[0], /\(\s*10\b/);
});

test('02-program: jaga_program_kelas memeriksa maks_kunjungan 3 sampai 50', () => {
  const s = bersih(baca('02-program.sql'));
  const m = s.match(/create\s+or\s+replace\s+function\s+public\.jaga_program_kelas\s*\([\s\S]*?\$\$[\s\S]*?\$\$/i);
  assert.ok(m, 'jaga_program_kelas tidak ada');
  assert.match(m[0], /maks_kunjungan/);
  assert.match(m[0], /\b3\b/);
  assert.match(m[0], /\b50\b/);
});

// ---- Uji isi 03-pkl.sql ----
function daftarPilihan(sql, kolom) {
  const m = sql.match(new RegExp(String.raw`check\s*\(\s*${kolom}\s+is\s+null\s+or\s+${kolom}\s+in\s*\(((?:\s*'(?:[^']|'')*'\s*,?)+)\)`, 'i'));
  assert.ok(m, `daftar ${kolom} tidak ditemukan`);
  return [...m[1].matchAll(/'((?:[^']|'')*)'/g)].map((x) => x[1]);
}

for (const kolom of ['status_pkl', 'mou', 'bpjs', 'buku_jurnal', 'penyerahan_resmi', 'ba']) {
  test(`03-pkl: daftar pilihan ${kolom} sama dengan skema lama`, () => {
    const lama = fs.readFileSync(path.join(__dirname, '../../supabase/migrasi/migrasi-penerjunan.sql'), 'utf8');
    const baru = bersih(baca('03-pkl.sql'));
    const dl = daftarPilihan(bersih(lama), kolom);
    assert.ok(dl.length > 0);
    assert.deepEqual(daftarPilihan(baru, kolom), dl);
  });
}

test('03-pkl: bucket pkl-bukti ada, bukti-kunjungan tidak', () => {
  const mentah = baca('03-pkl.sql');
  assert.ok(mentah.includes("'pkl-bukti'"));
  assert.ok(!mentah.includes("'bukti-kunjungan'"));
});

test('03-pkl: pkl_jaga_laporan dan pemicunya pada pkl_laporan', () => {
  const mentah = baca('03-pkl.sql');
  const s = bersih(mentah);
  assert.match(s, /create\s+or\s+replace\s+function\s+public\.pkl_jaga_laporan\s*\(/i);
  assert.match(s, /create\s+trigger\s+pkl_jaga_laporan\s+[^;]*?on\s+public\.pkl_laporan[^;]*?execute\s+function\s+public\.pkl_jaga_laporan\s*\(/i);
  assert.ok(mentah.includes('Pembimbing tidak boleh mengubah isi laporan'));
});

test('03-pkl: FK komposit pkl_penempatan ke keanggotaan_kelas memakai on delete restrict', () => {
  const s = bersih(baca('03-pkl.sql'));
  const m = s.match(/foreign\s+key\s*\(\s*murid_id\s*,\s*kelas_id\s*\)\s*references\s+public\.keanggotaan_kelas[^;]*?\)\s*([^,;]*?)(?:\n|;)/i);
  assert.ok(m, 'FK komposit tidak ditemukan');
  assert.match(m[0], /on\s+delete\s+restrict/i);
  assert.doesNotMatch(m[0], /on\s+delete\s+cascade/i);
  assert.match(m[0], /on\s+update\s+cascade/i);
});

// ---- Uji isi 04-fungsi.sql ----
function fungsiSql(sql, nama) {
  const m = sql.match(new RegExp(String.raw`create\s+or\s+replace\s+function\s+public\.${nama}\s*\([\s\S]*?(\$[a-z_0-9]*\$)[\s\S]*?\1[^;]*;`, 'i'));
  assert.ok(m, `fungsi ${nama} tidak ditemukan`);
  return m[0];
}

test('04-fungsi: "to anon" hanya untuk pkl_dudi_ambil dan pkl_dudi_isi', () => {
  const s = bersih(baca('04-fungsi.sql'));
  const pernyataan = s.split(';').filter((x) => /\bto\s+(?:[a-z_]+\s*,\s*)*anon\b/i.test(x));
  const diizinkan = [];
  for (const p of pernyataan) {
    const m = p.match(/^\s*grant\s+execute\s+on\s+function\s+public\.([a-z_0-9]+)\s*\([^)]*\)\s+to\s+anon\s*,\s*authenticated\s*$/i);
    assert.ok(m && PUBLIK.includes(m[1]), `to anon tidak diizinkan: ${p.trim().slice(0, 80)}`);
    diizinkan.push(m[1]);
  }
  assert.deepEqual([...new Set(diizinkan)].sort(), [...PUBLIK].sort());
});

test('04-fungsi: app_akun_buat memakai @humas.local, bukan domain lama', () => {
  const mentah = baca('04-fungsi.sql');
  const f = fungsiSql(bersih(mentah), 'app_akun_buat');
  assert.ok(f.includes('@humas.local'));
  assert.ok(!mentah.includes('@pkl.humas.local'));
  assert.ok(!mentah.includes('@ki.humas.local'));
});

test('04-fungsi: jejak_audit tidak punya kolom sandi', () => {
  const s = bersih(baca('04-fungsi.sql'));
  const m = s.match(/create\s+table\s+if\s+not\s+exists\s+public\.jejak_audit\s*\(([\s\S]*?)\n\s*\)\s*;/i);
  assert.ok(m, 'create table jejak_audit tidak ditemukan');
  const kolom = m[1].split('\n').map((x) => (x.match(/^\s*"?([a-z_0-9]+)"?\s/i) || [])[1]).filter(Boolean);
  assert.ok(kolom.includes('aksi') && kolom.includes('perubahan'));
  for (const k of kolom) assert.doesNotMatch(k, /sandi|password/i, `kolom ${k}`);
});

// ---- Uji isi tests/uji-rls.sql (uji perilaku RLS; dijalankan manusia di SQL Editor) ----
const UJI_RLS = path.join(DIR, 'tests', 'uji-rls.sql');
function bacaUji() {
  assert.ok(fs.existsSync(UJI_RLS), 'supabase/skema/tests/uji-rls.sql belum ada');
  return fs.readFileSync(UJI_RLS, 'utf8');
}

test('uji-rls: dimulai begin, diakhiri rollback, tanpa commit dan tanpa rahasia', () => {
  const mentah = bacaUji();
  assert.doesNotMatch(mentah, /\bcommit\s*;/i, 'tidak boleh memuat commit;');
  const s = bersih(mentah).trim();
  assert.match(s, /^begin\s*;/i, 'pernyataan pertama harus begin;');
  assert.match(s, /;\s*rollback\s*;$/i, 'pernyataan terakhir harus rollback;');
  assert.deepEqual(cekRahasia(bersih(mentah)), []);
});

test('uji-rls: ringkasan dilempar sebagai galat UJI-RLS tepat sebelum rollback (terlihat di Studio)', () => {
  const s = bersih(bacaUji()).trim();
  const m = s.match(/do\s+\$\$[\s\S]*?raise\s+exception\s+'UJI-RLS[\s\S]*?\$\$\s*;\s*rollback\s*;$/i);
  assert.ok(m, 'blok do dengan raise exception \'UJI-RLS ...\' harus menjadi pernyataan sebelum rollback;');
  assert.match(m[0], /0 FAIL/);
  assert.match(m[0], /zz_uji_hasil/);
});

test('uji-rls: skenario [1] sampai [12] masing-masing menandai pemanggilan cek(', () => {
  const baris = bacaUji().split(/\r?\n/);
  const ada = new Set();
  baris.forEach((b, i) => {
    const m = b.match(/--.*?\[(\d{1,2})\]/);
    if (!m) return;
    const kode = b.slice(0, b.indexOf('--'));
    if (/cek\(/.test(kode) || /cek\(/.test(baris[i + 1] || '')) ada.add(Number(m[1]));
  });
  assert.deepEqual([...ada].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
});

// ---- Uji isi 99-hapus-skema-lama.sql (MERUSAK; dijalankan manusia hanya setelah konfirmasi) ----
const HAPUS = '99-hapus-skema-lama.sql';
function bacaHapus() {
  assert.ok(fs.existsSync(path.join(DIR, HAPUS)), `${HAPUS} belum ada`);
  return baca(HAPUS);
}

test('99-hapus: di luar urutan pemasangan (bukan 0*.sql, tidak di INVENTARIS)', () => {
  bacaHapus();
  assert.ok(!berkas().includes(HAPUS));
  assert.ok(!Object.keys(INVENTARIS).includes(HAPUS));
});

test('99-hapus: seluruh isi satu blok do yang diawali pemeriksaan konfirmasi', () => {
  const s = bersih(bacaHapus()).trim();
  assert.equal((s.match(/\bdo\s+\$/gi) || []).length, 1, 'harus tepat satu blok do');
  assert.match(s, /^do\s+\$([a-z_0-9]*)\$[\s\S]*\$\1\$\s*;$/i, 'tidak boleh ada pernyataan di luar blok do');
  const sebelumDo = s.slice(0, s.search(/\bdo\s+\$/i));
  assert.doesNotMatch(sebelumDo, /\b(drop|delete|truncate|alter)\b/i);
  assert.match(s, /^do\s+\$([a-z_0-9]*)\$\s*(?:declare\b[\s\S]*?)?begin\s+if\s+[^;]*current_setting\(\s*'app\.konfirmasi_hapus'\s*,\s*true\s*\)[^;]*'YA-HAPUS-SKEMA-LAMA'[^;]*\bthen\s+raise\s+exception\s+'Konfirmasi hapus belum diberikan'/i,
    'pernyataan pertama blok do harus pemeriksaan konfirmasi');
  const iKonfirmasi = s.indexOf('Konfirmasi hapus belum diberikan');
  const iDrop = s.search(/\b(drop|delete|truncate)\b/i);
  assert.ok(iKonfirmasi >= 0 && iDrop > iKonfirmasi, 'konfirmasi harus sebelum drop/delete pertama');
});

test('99-hapus: konfirmasi tidak di-set di dalam berkas (hanya di komentar)', () => {
  const mentah = bacaHapus();
  assert.doesNotMatch(bersih(mentah), /set_config\s*\(\s*'app\.konfirmasi_hapus'/i);
  assert.match(mentah, /--.*set_config\('app\.konfirmasi_hapus',\s*'YA-HAPUS-SKEMA-LAMA',\s*false\)/);
});

test('99-hapus: menyebut setiap tabel, fungsi, dan bucket lama dari DILARANG', () => {
  const s = bersih(bacaHapus());
  for (const t of DILARANG.tabel) {
    assert.match(s, new RegExp(`drop\\s+table\\s+if\\s+exists\\s+public\\.${esc(t)}\\s+cascade\\s*;`, 'i'), `tabel ${t}`);
  }
  for (const fn of DILARANG.fungsi) assert.match(s, new RegExp(`'${esc(fn)}'`), `fungsi ${fn}`);
  for (const b of DILARANG.bucket) assert.ok(s.includes(`'${b}'`), `bucket ${b}`);
  for (const p of ['bukti_baca', 'bukti_tulis', 'bukti_hapus']) {
    assert.match(s, new RegExp(`drop\\s+policy\\s+if\\s+exists\\s+"?${p}"?\\s+on\\s+storage\\.objects\\s*;`, 'i'), `policy ${p}`);
  }
});

test('99-hapus: tidak ada objek yang dihapusnya dibuat oleh 01-04', () => {
  const s = bersih(bacaHapus());
  const tabel = [...s.matchAll(/drop\s+table\s+if\s+exists\s+public\.([a-z_0-9]+)/gi)].map((m) => m[1]);
  const arr = s.match(/proname\s*=\s*any\s*\(\s*array\s*\[([^\]]*)\]/i);
  assert.ok(arr, 'daftar nama fungsi (proname = any (array[...])) tidak ditemukan');
  const fungsi = [...arr[1].matchAll(/'([a-z_0-9]+)'/g)].map((m) => m[1]);
  const policy = [...s.matchAll(/drop\s+policy\s+if\s+exists\s+"?([a-z_0-9]+)"?/gi)].map((m) => m[1]);
  assert.deepEqual([...tabel].sort(), [...DILARANG.tabel].sort(), 'tabel yang dihapus = DILARANG.tabel');
  assert.deepEqual([...fungsi].sort(), [...DILARANG.fungsi].sort(), 'fungsi yang dihapus = DILARANG.fungsi');
  const baru = semua().map((x) => x.s).join('\n');
  for (const t of tabel) assert.doesNotMatch(baru, new RegExp(`create\\s+table\\s+${T}${Q}${esc(t)}"?(?![a-z_0-9])`, 'i'), `tabel ${t} dibuat di 01-04`);
  for (const fn of fungsi) assert.doesNotMatch(baru, new RegExp(`create\\s+(?:or\\s+replace\\s+)?function\\s+${Q}${esc(fn)}"?\\s*\\(`, 'i'), `fungsi ${fn} dibuat di 01-04`);
  for (const p of policy) assert.doesNotMatch(baru, new RegExp(`create\\s+policy\\s+"?${esc(p)}"?\\s`, 'i'), `policy ${p} dibuat di 01-04`);
});

test('99-hapus: bucket bukti-kunjungan hanya dihapus bila kosong', () => {
  const s = bersih(bacaHapus());
  assert.match(s, /if\s+not\s+exists\s*\(\s*select\s+1\s+from\s+storage\.objects\s+where\s+bucket_id\s*=\s*'bukti-kunjungan'\s*\)\s*then[\s\S]*?delete\s+from\s+storage\.buckets\s+where\s+id\s*=\s*'bukti-kunjungan'/i);
});

test('04-fungsi: app_catat_jejak membuang isi dan tidak menyentuh auth.users', () => {
  const f = fungsiSql(bersih(baca('04-fungsi.sql')), 'app_catat_jejak');
  assert.match(f, /-\s*'isi'/);
  assert.doesNotMatch(f, /auth\.users|encrypted_password/i);
});
