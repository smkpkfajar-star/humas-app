'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const H = require('../../src/assets/js/pkl/halaman.js');

test('hitung: halaman pertama, tengah, dan terakhir', () => {
  const a = H.hitung(120, 1, 25);
  assert.deepEqual([a.jumlahHalaman, a.awal, a.akhir], [5, 1, 25]);
  const b = H.hitung(120, 3, 25);
  assert.deepEqual([b.awal, b.akhir], [51, 75]);
  const c = H.hitung(120, 5, 25);
  assert.deepEqual([c.awal, c.akhir], [101, 120]);
});
test('hitung: halaman di luar batas dibatasi, data kosong aman', () => {
  assert.equal(H.hitung(10, 99, 5).halaman, 2);
  assert.equal(H.hitung(10, 0, 5).halaman, 1);
  assert.equal(H.hitung(10, -3, 5).halaman, 1);
  const k = H.hitung(0, 4, 10);
  assert.deepEqual([k.halaman, k.jumlahHalaman, k.awal, k.akhir], [1, 1, 0, 0]);
});
test('hitung: ukuran tidak sah dianggap 1, bukan membagi nol', () => {
  assert.equal(H.hitung(5, 1, 0).jumlahHalaman, 5);
  assert.equal(H.hitung(5, 1, 'x').jumlahHalaman, 5);
});
test('nomor: sedikit halaman ditampilkan semua', () => {
  assert.deepEqual(H.nomor(1, 1), [1]);
  assert.deepEqual(H.nomor(4, 2), [1, 2, 3, 4]);
});
test('nomor: halaman banyak memakai titik-titik di sisi yang jauh', () => {
  assert.deepEqual(H.nomor(20, 1), [1, 2, '…', 20]);
  assert.deepEqual(H.nomor(20, 10), [1, '…', 9, 10, 11, '…', 20]);
  assert.deepEqual(H.nomor(20, 20), [1, '…', 19, 20]);
});
test('nomor: selisih satu angka diisi angkanya, bukan titik-titik', () => {
  assert.deepEqual(H.nomor(7, 4), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(H.nomor(10, 4), [1, 2, 3, 4, 5, '…', 10]);
});
test('potong mengambil baris halaman yang diminta', () => {
  const d = Array.from({ length: 23 }, (_, i) => i + 1);
  assert.deepEqual(H.potong(d, 1, 10).baris, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(H.potong(d, 3, 10).baris, [21, 22, 23]);
  assert.equal(H.potong(d, 9, 10).info.halaman, 3);
  assert.deepEqual(H.potong(null, 1, 10).baris, []);
});
