'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const KODE = fs.readFileSync(path.join(__dirname, '../../src/assets/js/ki/auth.js'), 'utf8');

function penyimpanan() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
}

/** Muat ki/auth.js di "browser" palsu dengan klien Supabase palsu. */
function muat({ masuk, profil, konfig = { url: 'https://ki.supabase.co', anonKey: 'k' } } = {}) {
  const sessionStorage = penyimpanan(), localStorage = penyimpanan();
  const catatan = { signOut: 0, opsi: null };
  const klien = {
    auth: {
      signInWithPassword: async (a) => { catatan.email = a.email; return masuk || { data: { user: { id: 'u1' } }, error: null }; },
      signOut: async () => { catatan.signOut++; return { error: null }; }
    },
    from: (tabel) => { catatan.tabel = tabel; return { select: () => ({ eq: () => ({ maybeSingle: async () => profil || { data: null, error: null } }) }) }; }
  };
  const root = {
    sessionStorage, localStorage, PKL_SUPABASE: konfig,
    supabase: { createClient: (u, k, o) => { catatan.url = u; catatan.opsi = o; return klien; } }
  };
  root.window = root;
  vm.runInNewContext(KODE, root);
  return { A: root.KIAuth, root, catatan, sessionStorage, localStorage };
}

test('emailDariId: huruf kecil, spasi jadi "-", domain tunggal skema terpadu', () => {
  const { A } = muat();
  assert.equal(A.emailDariId(' 2324101 '), '2324101@humas.local');
  assert.equal(A.emailDariId('Budi Santoso'), 'budi-santoso@humas.local');
  assert.throws(() => A.emailDariId('  '), /wajib/);
});

test('belum dikonfigurasi: masuk ditolak dengan pesan jelas, tanpa memanggil server', async () => {
  const { A } = muat({ konfig: { url: '', anonKey: '' } });
  await assert.rejects(A.masuk({ id: 'x', sandi: 'y', peran: 'siswa' }, false), /belum dikonfigurasi/);
});

test('memakai proyek bersama, tabel akun, dan kunci sesi sendiri (bukan sb-*)', async () => {
  const { A, catatan } = muat({ profil: { data: { id: 'u1', nama: 'Budi', peran: 'siswa' }, error: null } });
  await A.masuk({ id: '123', sandi: 's', peran: 'siswa' }, false);
  assert.equal(catatan.url, 'https://ki.supabase.co');
  assert.equal(catatan.opsi.auth.storageKey, 'ki-auth-token');
  assert.equal(catatan.email, '123@humas.local');
  assert.equal(catatan.tabel, 'akun');
});

test('masuk berhasil: mengembalikan peran & nama dari profil', async () => {
  const { A } = muat({ profil: { data: { id: 'u1', nama: 'Budi', peran: 'guru' }, error: null } });
  const h = await A.masuk({ id: '99', sandi: 's', peran: 'guru' }, true);
  assert.equal(`${h.peran}|${h.id}|${h.nama}`, 'guru|99|Budi');
});

test('kata sandi salah: pesan umum, dan tidak ada sesi tersisa', async () => {
  const { A, localStorage, sessionStorage } = muat({ masuk: { data: {}, error: { status: 400, message: 'Invalid login credentials' } } });
  await assert.rejects(A.masuk({ id: '1', sandi: 'x', peran: 'siswa' }, true), /salah/);
  assert.equal(A.adaSesi(), false);
  assert.equal(localStorage._m.size + sessionStorage._m.size, 0);
});

test('profil tidak ada / peran tidak cocok: ditolak dan keluar dari server', async () => {
  let m = muat();
  await assert.rejects(m.A.masuk({ id: '1', sandi: 'x', peran: 'siswa' }, false), /belum terdaftar/);
  assert.equal(m.catatan.signOut, 1);
  m = muat({ profil: { data: { id: 'u1', nama: 'Ani', peran: 'siswa' }, error: null } });
  await assert.rejects(m.A.masuk({ id: '1', sandi: 'x', peran: 'guru' }, false), /bukan akun guru. Gunakan halaman masuk siswa/);
  assert.equal(m.catatan.signOut, 1);
});

test('admin boleh masuk lewat pilihan peran mana pun', async () => {
  const { A } = muat({ profil: { data: { id: 'u1', nama: 'Adm', peran: 'admin' }, error: null } });
  assert.equal((await A.masuk({ id: 'a', sandi: 'x', peran: 'guru' }, false)).peran, 'admin');
});

test('gudang sesi: "ingat saya" -> localStorage, tanpa itu -> sessionStorage; adaSesi mengikuti', async () => {
  for (const [ingat, benar, salah] of [[true, 'localStorage', 'sessionStorage'], [false, 'sessionStorage', 'localStorage']]) {
    const m = muat({ profil: { data: { id: 'u1', nama: 'B', peran: 'siswa' }, error: null } });
    await m.A.masuk({ id: '1', sandi: 'x', peran: 'siswa' }, ingat);
    const g = m.catatan.opsi.auth.storage;
    g.setItem('ki-auth-token', '{"a":1}');
    assert.equal(m[benar].getItem('ki-auth-token'), '{"a":1}');
    assert.equal(m[salah].getItem('ki-auth-token'), null);
    assert.equal(m.A.adaSesi(), true);
    g.setItem('ki-auth-token', '{"a":2}'); /* penyegaran token tetap di tempat semula */
    assert.equal(m[benar].getItem('ki-auth-token'), '{"a":2}');
    await m.A.keluar();
    assert.equal(m.A.adaSesi(), false);
  }
});

test('profil: akun yang sedang masuk; tanpa sesi -> null; klien tersedia untuk halaman', async () => {
  const m = muat({ profil: { data: { id: 'u1', nama: 'Ani', peran: 'siswa' }, error: null } });
  const k = m.A.klien();
  k.auth.getSession = async () => ({ data: { session: { user: { id: 'u1' } } } });
  assert.equal((await m.A.profil()).peran, 'siswa');
  k.auth.getSession = async () => ({ data: { session: null } });
  assert.equal(await m.A.profil(), null);
});

function muatDi(alamat, { peran = 'guru', akses = null } = {}) {
  const panggilan = [];
  const jawab = { akun: { data: { id: 'u1', nama: 'Bu Guru', peran }, error: null }, ki_akses_admin: akses ? { data: akses, error: null } : { data: null, error: null } };
  const klien = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
    from: (tabel) => ({ select: () => ({ eq: () => ({ maybeSingle: async () => jawab[tabel] }) }) })
  };
  let opsi = null;
  const root = {
    location: { pathname: alamat }, Headers, PKL_SUPABASE: { url: 'https://ki.supabase.co', anonKey: 'k' },
    fetch: async (u, o) => { panggilan.push([String(u), o]); return 'ok'; },
    supabase: { createClient: (u, k, o) => { opsi = o; return klien; } }
  };
  root.window = root;
  vm.runInNewContext(KODE, root);
  root.KIAuth.klien();
  return { A: root.KIAuth, panggilan, opsi };
}
const penanda = async (alamat, url) => {
  const m = muatDi(alamat);
  await m.opsi.global.fetch(url, { headers: { apikey: 'k' } });
  return new Headers(m.panggilan[0][1].headers);
};

test('penanda panel admin hanya dikirim dari /KI/admin/ dan hanya ke data (bukan layanan masuk)', async () => {
  const h = await penanda('/KI/admin/', 'https://ki.supabase.co/rest/v1/akun');
  assert.equal(h.get('x-humas-panel'), 'admin');
  assert.equal(h.get('apikey'), 'k');
  assert.equal((await penanda('/KI/guru/', 'https://ki.supabase.co/rest/v1/akun')).get('x-humas-panel'), null);
  assert.equal((await penanda('/KI/admin/', 'https://ki.supabase.co/auth/v1/token')).get('x-humas-panel'), null);
});

test('profil: guru berakses admin menjadi admin hanya di panel admin; peran aslinya tidak berubah di tempat lain', async () => {
  const baca = async (alamat, o) => { const p = await muatDi(alamat, o).A.profil(); return p.peran + (p.rangkap ? '+rangkap' : ''); };
  assert.equal(await baca('/KI/admin/', { akses: { akun_id: 'u1' } }), 'admin+rangkap');
  assert.equal(await baca('/KI/guru/', { akses: { akun_id: 'u1' } }), 'guru+rangkap');
  assert.equal(await baca('/KI/admin/', {}), 'guru');
  assert.equal(await baca('/KI/admin/', { peran: 'siswa', akses: { akun_id: 'u1' } }), 'siswa');
});
