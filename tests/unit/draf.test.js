'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../../src/assets/js/pkl/draf.js');

function penyimpanBuatan() {
  const isi = new Map();
  return { getItem: (k) => (isi.has(k) ? isi.get(k) : null), setItem: (k, v) => isi.set(k, String(v)), removeItem: (k) => isi.delete(k), _isi: isi };
}
const aturan = { jenis: ['penerjunan', 'monitoring', 'penarikan'], kehadiran: ['hadir', 'izin'], skala: ['1', '2', '3', '4'], murid: ['a', 'b'],
  tanggalMin: '2026-11-23', tanggalMaks: '2027-05-23', maksCatatan: 10, maksTindak: 5 };

test('kunci memakai awalan dan id tempat', () => {
  assert.equal(D.kunci('t1'), 'pkl-draf:v2:t1');
});
test('simpan lalu muat mengembalikan isian yang sama', () => {
  const s = penyimpanBuatan();
  assert.equal(D.simpan('k', { catatan: 'halo' }, s, 1000), true);
  assert.deepEqual(D.muat('k', s, 2000), { catatan: 'halo' });
});
test('draf lewat 7 hari dibuang dan dihapus dari penyimpan', () => {
  const s = penyimpanBuatan();
  D.simpan('k', { catatan: 'lama' }, s, 0);
  assert.equal(D.muat('k', s, D.UMUR_MAKS + 1), null);
  assert.equal(s._isi.has('k'), false);
});
test('muat menolak data rusak tanpa melempar galat', () => {
  const s = penyimpanBuatan();
  s.setItem('k', '{bukan json');
  assert.equal(D.muat('k', s), null);
  s.setItem('k', JSON.stringify({ t: 'x', nilai: 1 }));
  assert.equal(D.muat('k', s), null);
  assert.equal(D.muat('tidak-ada', s), null);
});
test('penyimpan yang melempar galat tidak merusak: simpan false, muat null', () => {
  const rusak = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() { throw new Error('x'); } };
  assert.equal(D.simpan('k', {}, rusak), false);
  assert.equal(D.muat('k', rusak), null);
  D.hapus('k', rusak);
});
test('sanitasi hanya mempertahankan nilai yang masih sah', () => {
  const h = D.sanitasi({ tanggal: '2026-12-01', jenis: 'monitoring', kehadiran: 'hadir', sikap: 3, kesesuaian: '9', murid: ['a', 'zzz'], catatan: 'x'.repeat(30), tindak_lanjut: 'abc' }, aturan);
  assert.equal(h.tanggal, '2026-12-01');
  assert.equal(h.jenis, 'monitoring');
  assert.equal(h.sikap, '3');
  assert.equal(h.kesesuaian, undefined);
  assert.deepEqual(h.murid, ['a']);
  assert.equal(h.catatan.length, 10);
  assert.equal(h.tindak_lanjut, 'abc');
});
test('sanitasi menolak tanggal di luar masa PKL dan draf kosong', () => {
  assert.equal(D.sanitasi({ tanggal: '2026-01-01' }, aturan), null);
  assert.equal(D.sanitasi({}, aturan), null);
  assert.equal(D.sanitasi(null, aturan), null);
  assert.equal(D.sanitasi({ jenis: 'bukan' }, aturan), null);
});

test('antrean kirim: tambah, daftar, hapus, batas jumlah dan umur', () => {
  const simpan = {}; const s = { getItem: (k) => (k in simpan ? simpan[k] : null), setItem: (k, v) => { simpan[k] = v; }, removeItem: (k) => { delete simpan[k]; } };
  const nilai = { tanggal: '2026-12-10', jenis: 'monitoring', kehadiran: 'hadir', sikap: 3, kesesuaian: 3 };
  assert.equal(D.antre({ ids: ['a', 'b'], nilai }, s, 1000), true);
  const d = D.daftarAntrean(s, 2000);
  assert.equal(d.length, 1);
  assert.deepEqual(d[0].ids, ['a', 'b']);
  D.hapusAntrean(d[0].id, s);
  assert.equal(D.daftarAntrean(s, 2000).length, 0);
  for (let i = 0; i < D.MAKS_ANTREAN; i++) assert.equal(D.antre({ ids: ['x'], nilai }, s, 1000), true);
  assert.equal(D.antre({ ids: ['x'], nilai }, s, 1000), false, 'antrean penuh');
  assert.equal(D.daftarAntrean(s, 1000 + D.UMUR_MAKS + 1).length, 0, 'yang lewat 7 hari dibuang');
});

test('antrean versi lama (id murid lama) tidak dibaca dan dibuang', () => {
  const s = penyimpanBuatan();
  s.setItem('pkl-antrean', JSON.stringify([{ id: '1', t: 1000, ids: ['siswa-lama'], nilai: {} }]));
  assert.deepEqual(D.daftarAntrean(s, 2000), []);
  assert.equal(s.getItem('pkl-antrean'), null);
  assert.notEqual(D.kunci('t1'), 'pkl-draf:t1');
});
