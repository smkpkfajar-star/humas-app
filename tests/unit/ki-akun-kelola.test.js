'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../../src/assets/js/ki/data-diri.js');
const A = require('../../src/assets/js/ki/auth.js');

function klien({ baris = [], galat = null } = {}) {
  const c = { rpc: [] };
  const q = { select: () => q, then: (ok, no) => Promise.resolve({ data: baris, error: galat }).then(ok, no) };
  c.klien = { from: () => q, rpc: async (fn, arg) => { c.rpc.push([fn, arg]); return { data: null, error: galat }; } };
  return c;
}

test('daftarNonaktif: daftar id; null bila 09 belum dipasang', async () => {
  assert.deepEqual(await K.daftarNonaktif(klien({ baris: [{ akun_id: 's2' }] }).klien), ['s2']);
  assert.equal(await K.daftarNonaktif(klien({ galat: { code: 'PGRST205' } }).klien), null);
  await assert.rejects(K.daftarNonaktif(klien({ galat: { code: 'XX000', message: 'rusak' } }).klien));
});

test('ubahAkun dan aktifkanAkun memanggil fungsi database', async () => {
  const c = klien();
  await K.ubahAkun(c.klien, 's1', 'Ani Baru', 'k2');
  await K.ubahAkun(c.klien, 's1', 'Ani Baru', '');
  await K.aktifkanAkun(c.klien, 's1', false);
  assert.deepEqual(c.rpc, [
    ['ki_akun_ubah', { p_akun: 's1', p_nama: 'Ani Baru', p_kelas: 'k2' }],
    ['ki_akun_ubah', { p_akun: 's1', p_nama: 'Ani Baru', p_kelas: null }],
    ['ki_akun_aktifkan', { p_akun: 's1', p_aktif: false }]
  ]);
});

test('pesanGalatUbah: pindah kelas yang terhalang diberi penjelasan', () => {
  assert.match(K.pesanGalatUbah({ code: '23503' }), /PKL|data lain/);
  assert.match(K.pesanGalatUbah({ code: '23514' }), /kelas/i);
});

test('saringAkun: menurut status akun', () => {
  const d = [{ nama: 'Ani' }, { nama: 'Budi', nonaktif: true }];
  assert.deepEqual(K.saringAkun(d, { status: 'aktif' }).map((a) => a.nama), ['Ani']);
  assert.deepEqual(K.saringAkun(d, { status: 'nonaktif' }).map((a) => a.nama), ['Budi']);
  assert.equal(K.saringAkun(d, {}).length, 2);
});

test('masuk: akun yang dinonaktifkan diberi tahu dengan jelas', async () => {
  globalThis.PKL_SUPABASE = { url: 'https://uji.invalid', anonKey: 'uji' };
  globalThis.supabase = { createClient: () => ({ auth: { signInWithPassword: async () => ({ data: {}, error: { status: 400, message: 'User is banned' } }), signOut: async () => ({}) } }) };
  await assert.rejects(A.masuk({ id: 'ani.contoh', sandi: 'x', peran: 'siswa' }), /dinonaktifkan/);
});
