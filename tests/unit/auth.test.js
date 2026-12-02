'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../../src/assets/js/pkl/auth.js');

test('emailDariId memangkas dan memakai huruf kecil', () => {
  assert.equal(A.emailDariId(' 2324101 '), '2324101@humas.local');
});
test('emailDariId mengganti spasi dalam dengan strip', () => {
  assert.equal(A.emailDariId('NIP Ab'), 'nip-ab@humas.local');
});
test('emailDariId menolak ID kosong', () => {
  assert.throws(() => A.emailDariId('  '), /Nama pengguna wajib diisi/);
});
test('tujuanAman menerima path di bawah /PKL/', () => {
  assert.equal(A.tujuanAman('/PKL/pembimbing/laporan/?id=1', '/PKL/'), '/PKL/pembimbing/laporan/?id=1');
});
test('tujuanAman menolak situs lain, //, javascript:, dan folder lain', () => {
  for (const x of ['https://evil.com', '//evil.com', 'javascript:alert(1)', '/KI/', null, undefined, '/PKL/' + String.fromCharCode(92) + 'evil.com']) {
    assert.equal(A.tujuanAman(x, '/PKL/'), '/PKL/', String(x));
  }
});
test('tujuanPeran memetakan peran ke halaman', () => {
  assert.equal(A.tujuanPeran('siswa'), '/PKL/laporan_PKL/');
  assert.equal(A.tujuanPeran('guru'), '/PKL/pembimbing/');
  assert.equal(A.tujuanPeran('admin'), '/PKL/admin/');
});

test('bolehMasuk hanya untuk guru dan admin; nama peran lama ditolak', () => {
  assert.equal(A.bolehMasuk('guru'), true);
  assert.equal(A.bolehMasuk('admin'), true);
  assert.equal(A.bolehMasuk('pembimbing'), false);
  assert.equal(A.bolehMasuk('siswa'), false);
  assert.equal(A.bolehMasuk(''), false);
  assert.equal(A.bolehMasuk(undefined), false);
});

/* ---------- keluar: sesi lokal harus hilang walau server tidak terjangkau ---------- */
function gudangPalsu(awal) {
  const peta = new Map(Object.entries(awal || {}));
  return {
    get length() { return peta.size; },
    key: (i) => [...peta.keys()][i] ?? null,
    getItem: (k) => (peta.has(k) ? peta.get(k) : null),
    setItem: (k, v) => { peta.set(k, String(v)); },
    removeItem: (k) => { peta.delete(k); },
    _kunci: () => [...peta.keys()].sort()
  };
}
const pasang = (nama, nilai) => Object.defineProperty(globalThis, nama, { value: nilai, configurable: true, writable: true });
let perilakuSignOut = async () => ({ error: null });
let pemanggilanSignOut = 0;
pasang('PKL_SUPABASE', { url: 'https://abc.supabase.co', anonKey: 'anon' });
pasang('supabase', {
  createClient: () => ({
    auth: {
      signOut: async () => { pemanggilanSignOut++; return perilakuSignOut(); },
      getSession: async () => ({ data: { session: { user: { id: 'u1' } } } })
    },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: 'u1', peran: 'guru' }, error: null }) }) }) })
  })
});
const SESI = { 'sb-abc-auth-token': '{"access_token":"x"}', 'sb-abc-auth-token-code-verifier': 'v', 'tema': 'gelap', 'sb-lain': 'bukan sesi' };

test('keluar: server menolak karena jaringan -> sesi lokal TETAP dihapus (bug: tetap masuk setelah logout)', async () => {
  pasang('localStorage', gudangPalsu(SESI));
  pasang('sessionStorage', gudangPalsu({ 'sb-abc-auth-token': 'y' }));
  perilakuSignOut = async () => ({ error: { message: 'Failed to fetch', status: 0 } });   // signOut() asli tidak menghapus sesi di kasus ini
  assert.equal(await A.keluar(), false);                                                 // server belum mencabut
  assert.deepEqual(globalThis.localStorage._kunci(), ['sb-lain', 'tema']);                // kunci sesi hilang, lainnya utuh
  assert.deepEqual(globalThis.sessionStorage._kunci(), []);
});

test('keluar: signOut melempar galat -> sesi lokal tetap dihapus dan tidak melempar', async () => {
  pasang('localStorage', gudangPalsu(SESI));
  perilakuSignOut = async () => { throw new Error('boom'); };
  assert.equal(await A.keluar(), false);
  assert.deepEqual(globalThis.localStorage._kunci(), ['sb-lain', 'tema']);
});

test('keluar: berhasil -> true dan sesi lokal bersih', async () => {
  pasang('localStorage', gudangPalsu(SESI));
  perilakuSignOut = async () => ({ error: null });
  const sebelum = pemanggilanSignOut;
  assert.equal(await A.keluar(), true);
  assert.equal(pemanggilanSignOut, sebelum + 1);
  assert.deepEqual(globalThis.localStorage._kunci(), ['sb-lain', 'tema']);
});

test('keluar: penyimpanan browser tidak tersedia -> tidak melempar', async () => {
  pasang('localStorage', { get length() { throw new Error('diblokir'); }, key() { throw new Error('diblokir'); } });
  pasang('sessionStorage', undefined);
  perilakuSignOut = async () => ({ error: null });
  assert.equal(await A.keluar(), true);
});

test('wajibPeran memuat ulang halaman bila dipulihkan dari cache (tombol Kembali setelah keluar)', async () => {
  let dengar = null, dimuatUlang = 0;
  pasang('addEventListener', (jenis, fn) => { if (jenis === 'pageshow') dengar = fn; });
  pasang('location', { pathname: '/PKL/pembimbing/', search: '', reload: () => { dimuatUlang++; }, replace: () => {} });
  const profil = await A.wajibPeran('guru');
  assert.equal(profil.peran, 'guru');
  assert.equal(typeof dengar, 'function');
  dengar({ persisted: false });
  assert.equal(dimuatUlang, 0);
  dengar({ persisted: true });
  assert.equal(dimuatUlang, 1);
});

test('keluar: cache data (pkl-cache:*) ikut terhapus dari sessionStorage dan memori, kunci lain utuh', async () => {
  const hasil = { dihapusSemua: 0 };
  pasang('PKLCache', { hapusSemua: () => { hasil.dihapusSemua++; } });
  pasang('localStorage', gudangPalsu({ 'sb-abc-auth-token': 'x', 'pkl-cache:u1:progres': 'jangan tertinggal', tema: 'gelap' }));
  pasang('sessionStorage', gudangPalsu({ 'pkl-cache:u1:progres': '[]', 'pkl-cache:u1:walas': '[]', 'sb-lain': 'bukan sesi' }));
  perilakuSignOut = async () => ({ error: { message: 'Failed to fetch', status: 0 } });
  await A.keluar();
  assert.equal(hasil.dihapusSemua, 1, 'cache memori dibersihkan');
  assert.deepEqual(globalThis.sessionStorage._kunci(), ['sb-lain']);
  assert.deepEqual(globalThis.localStorage._kunci(), ['tema']);
  pasang('PKLCache', undefined);
});
