'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../../src/assets/js/pkl/cache.js');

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
const pasang = (nilai) => Object.defineProperty(globalThis, 'sessionStorage', { value: nilai, configurable: true, writable: true });
const MENIT = 60 * 1000;

test('tulis lalu baca: data kembali utuh bersama waktunya', () => {
  pasang(gudangPalsu()); C.hapusSemua();
  const t = C.tulis('u1', 'progres', [{ a: 1 }], 1000);
  assert.equal(t, 1000);
  assert.deepEqual(C.baca('u1', 'progres', null, 2000), { data: [{ a: 1 }], waktu: 1000 });
});

test('kedaluwarsa menurut jenis data (progres 20 menit, wali kelas 60 menit)', () => {
  pasang(gudangPalsu()); C.hapusSemua();
  C.tulis('u1', 'progres', [1], 0);
  C.tulis('u1', 'walas', ['XII RPL 1'], 0);
  assert.ok(C.baca('u1', 'progres', null, 20 * MENIT));
  assert.equal(C.baca('u1', 'progres', null, 20 * MENIT + 1), null);
  assert.ok(C.baca('u1', 'walas', null, 59 * MENIT));
  assert.equal(C.baca('u1', 'walas', null, 61 * MENIT), null);
  assert.equal(C.baca('u1', 'tidak-dikenal', null, 0), null, 'jenis tak dikenal: TTL 0 = tidak dipakai ulang');
});

test('cache terkunci per akun: akun lain tidak membaca data akun ini', () => {
  pasang(gudangPalsu()); C.hapusSemua();
  C.tulis('u1', 'progres', ['rahasia u1'], 0);
  assert.equal(C.baca('u2', 'progres', null, 1), null);
  assert.equal(C.baca('', 'progres', null, 1), null);
  assert.equal(C.baca(null, 'progres', null, 1), null);
  assert.equal(C.tulis('', 'progres', [1], 0), null);
  assert.ok(C.kunci('u1', 'progres').startsWith('pkl-cache:v2:u1:'));
});

test('tersimpan di sessionStorage dan terbaca lagi setelah memori halaman kosong (pindah halaman)', () => {
  const g = gudangPalsu(); pasang(g); C.hapusSemua();
  C.tulis('u1', 'tabel', [{ id: 's1' }], 5);
  assert.deepEqual(g._kunci(), ['pkl-cache:v2:u1:tabel']);
  C.hapusSemua(); /* mengosongkan memori sekaligus penyimpanan */
  assert.equal(g._kunci().length, 0);
  g.setItem('pkl-cache:v2:u1:tabel', JSON.stringify({ waktu: 5, data: [{ id: 's1' }] }));   /* seperti halaman lain yang menulisnya */
  assert.deepEqual(C.baca('u1', 'tabel', null, 6).data, [{ id: 's1' }]);
});

test('hapus satu jenis tidak mengganggu jenis lain; hapusSemua membersihkan semua akun dan hanya kunci cache', () => {
  const g = gudangPalsu({ 'sb-abc-auth-token': 'x', tema: 'gelap' }); pasang(g); C.hapusSemua();
  C.tulis('u1', 'progres', [1], 0); C.tulis('u1', 'tabel', [2], 0); C.tulis('u2', 'progres', [3], 0);
  C.hapus('u1', 'progres');
  assert.equal(C.baca('u1', 'progres', null, 1), null);
  assert.ok(C.baca('u1', 'tabel', null, 1));
  C.hapusSemua();
  assert.equal(C.baca('u2', 'progres', null, 1), null);
  assert.deepEqual(g._kunci(), ['sb-abc-auth-token', 'tema'], 'kunci lain tidak disentuh');
});

test('rekaman rusak atau tanggal di masa depan diabaikan', () => {
  const g = gudangPalsu({
    'pkl-cache:v2:u1:progres': '{bukan json',
    'pkl-cache:v2:u1:tabel': JSON.stringify({ waktu: 'kemarin', data: [] }),
    'pkl-cache:v2:u1:walas': JSON.stringify({ waktu: 10 * 60 * MENIT, data: ['A'] })
  });
  pasang(g); C.hapusSemua();
  g.setItem('pkl-cache:v2:u1:progres', '{bukan json');
  g.setItem('pkl-cache:v2:u1:tabel', JSON.stringify({ waktu: 'kemarin', data: [] }));
  g.setItem('pkl-cache:v2:u1:walas', JSON.stringify({ waktu: 10 * 60 * MENIT, data: ['A'] }));
  assert.equal(C.baca('u1', 'progres', null, 1000), null);
  assert.equal(C.baca('u1', 'tabel', null, 1000), null);
  assert.equal(C.baca('u1', 'walas', null, 1000), null, 'dicatat jauh di masa depan: jam salah, jangan dipercaya');
});

test('penyimpanan diblokir atau penuh: tetap bekerja lewat memori halaman, tanpa melempar galat', () => {
  pasang({ get length() { throw new Error('diblokir'); }, key() { throw new Error('diblokir'); }, getItem() { throw new Error('diblokir'); }, setItem() { throw new Error('penuh'); }, removeItem() { throw new Error('diblokir'); } });
  assert.doesNotThrow(() => C.hapusSemua());
  assert.doesNotThrow(() => C.tulis('u1', 'progres', [7], 0));
  assert.deepEqual(C.baca('u1', 'progres', null, 1).data, [7]);
  assert.doesNotThrow(() => C.hapus('u1', 'progres'));
  assert.equal(C.baca('u1', 'progres', null, 1), null);
  pasang(undefined);
  assert.doesNotThrow(() => C.tulis('u1', 'tabel', [8], 0));
  assert.deepEqual(C.baca('u1', 'tabel', null, 1).data, [8]);
});

test('entri cache versi lama (sebelum skema terpadu) diabaikan', () => {
  pasang(gudangPalsu({ 'pkl-cache:u1:profil': JSON.stringify({ waktu: 0, data: { peran: 'pembimbing' } }) })); C.hapusSemua();
  assert.equal(C.baca('u1', 'profil', null, 1), null);
  assert.ok(C.kunci('u1', 'profil').startsWith('pkl-cache:'), 'tetap berawalan pkl-cache: agar ikut dihapus saat keluar');
  assert.notEqual(C.kunci('u1', 'profil'), 'pkl-cache:u1:profil');
});
