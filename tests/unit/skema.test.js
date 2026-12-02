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
    fungsi: ['pkl_jaga_penempatan', 'pkl_jaga_kunjungan', 'pkl_jaga_kuota', 'pkl_jaga_kejadian']
  },
  '04-fungsi.sql': {
    tabel: ['jejak_audit'],
    fungsi: ['app_catat_jejak', 'app_akun_buat', 'app_akun_ganti_sandi', 'app_akun_hapus', 'pkl_progres', 'pkl_tabel_kontrol',
      'pkl_boleh_kelola_tempat', 'pkl_tautan_buat', 'pkl_tautan_cabut', 'pkl_dudi_ambil', 'pkl_dudi_isi']
  }
};

// Nama lama (skema lama) yang tidak boleh dibuat ulang di skema terpadu.
const DILARANG = ['profil', 'ki_profil', 'siswa', 'tempat_pkl', 'log_kejadian', 'laporan', 'catatan', 'pkl_periode',
  'jadwal_monitoring', 'pkl_jadwal_monitoring', 'kunjungan', 'pkl_kunjungan_lama'];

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

for (const [f, inv] of Object.entries(INVENTARIS)) {
  test(`inventaris ${f}`, () => {
    assert.ok(fs.existsSync(path.join(DIR, f)), `${f} belum ada`);
    const s = bersih(baca(f));
    for (const t of inv.tabel) {
      assert.match(s, new RegExp(`create\\s+table\\s+(?:if\\s+not\\s+exists\\s+)?(?:public\\.)?${esc(t)}\\b`, 'i'), `tabel ${t}`);
    }
    for (const fn of inv.fungsi) {
      assert.match(s, new RegExp(`create\\s+(?:or\\s+replace\\s+)?function\\s+(?:public\\.)?${esc(fn)}\\s*\\(`, 'i'), `fungsi ${fn}`);
    }
  });
}

test('setiap tabel punya RLS dan revoke dari anon', () => {
  for (const { f, s } of semua()) {
    const re = /create\s+table\s+(?:if\s+not\s+exists\s+)?public\.([a-z_0-9]+)/gi;
    let m;
    while ((m = re.exec(s))) {
      const t = m[1];
      assert.match(s, new RegExp(`alter\\s+table\\s+public\\.${t}\\s+enable\\s+row\\s+level\\s+security`, 'i'), `${f}: RLS ${t}`);
      assert.match(s, new RegExp(`revoke\\s+all\\s+on\\s+public\\.${t}\\s+from\\s+anon`, 'i'), `${f}: revoke anon ${t}`);
    }
  }
});

test('tidak membuat nama dari DILARANG', () => {
  for (const { f, s } of semua()) {
    for (const n of DILARANG) {
      const e = esc(n);
      const pola = [
        `create\\s+(?:or\\s+replace\\s+)?(?:table|function|trigger)\\s+(?:if\\s+not\\s+exists\\s+)?(?:public\\.)?"?${e}"?(?![a-z_0-9])`,
        `create\\s+policy\\s+[^;]*?\\bon\\s+(?:public\\.)?"?${e}"?(?![a-z_0-9])`,
        `insert\\s+into\\s+storage\\.buckets[^;]*'${e}'`
      ];
      for (const p of pola) assert.doesNotMatch(s, new RegExp(p, 'i'), `${f}: membuat ${n}`);
    }
  }
});

test('create policy didahului drop policy if exists, sama nama dan tabel', () => {
  for (const { f, s } of semua()) {
    const re = /create\s+policy\s+("[^"]+"|[a-z_0-9]+)\s+on\s+((?:public\.)?[a-z_0-9]+)/gi;
    let m;
    while ((m = re.exec(s))) {
      const drop = new RegExp(`drop\\s+policy\\s+if\\s+exists\\s+${esc(m[1])}\\s+on\\s+${esc(m[2])}\\s*;`, 'i');
      assert.match(s.slice(0, m.index), drop, `${f}: policy ${m[1]} on ${m[2]}`);
    }
  }
});

test('create trigger didahului drop trigger if exists', () => {
  for (const { f, s } of semua()) {
    const re = /create\s+trigger\s+("[^"]+"|[a-z_0-9]+)\s+[^;]*?\bon\s+((?:public\.)?[a-z_0-9]+)/gi;
    let m;
    while ((m = re.exec(s))) {
      const drop = new RegExp(`drop\\s+trigger\\s+if\\s+exists\\s+${esc(m[1])}\\s+on\\s+${esc(m[2])}\\s*;`, 'i');
      assert.match(s.slice(0, m.index), drop, `${f}: trigger ${m[1]} on ${m[2]}`);
    }
  }
});

test('create table memakai if not exists dan create function memakai or replace', () => {
  for (const { f, s } of semua()) {
    assert.doesNotMatch(s, /create\s+table\s+(?!if\s+not\s+exists)/i, `${f}: create table tanpa if not exists`);
    assert.doesNotMatch(s, /create\s+function\b/i, `${f}: create function tanpa or replace`);
  }
});

test('fungsi security definer memuat set search_path', () => {
  for (const { f, s } of semua()) {
    const re = /create\s+or\s+replace\s+function\b([\s\S]*?)(\$[a-z_]*\$)([\s\S]*?)\2/gi;
    let m;
    while ((m = re.exec(s))) {
      const kepala = m[1];
      if (/security\s+definer/i.test(kepala)) assert.match(kepala, /set\s+search_path/i, `${f}: ${kepala.slice(0, 60).trim()}`);
    }
  }
});

test('tanpa service_role dan tanpa literal kata sandi', () => {
  for (const { f, s } of semua()) {
    assert.doesNotMatch(s, /service_role/i, `${f}: service_role`);
    assert.doesNotMatch(s, /password\s*[:=]\s*'[^']{4,}'/i, `${f}: literal password`);
    assert.doesNotMatch(s, /crypt\(\s*'[^']+'/i, `${f}: crypt literal`);
  }
});

test('hanya fungsi publik yang di-grant execute ke anon', () => {
  for (const { f, s } of semua()) {
    const re = /grant\s+execute\s+on\s+function\s+(?:public\.)?([a-z_0-9]+)[^;]*?\bto\s+([^;]+);/gi;
    let m;
    while ((m = re.exec(s))) {
      if (/\banon\b/i.test(m[2])) assert.ok(PUBLIK.includes(m[1]), `${f}: ${m[1]} tidak boleh untuk anon`);
    }
  }
});
