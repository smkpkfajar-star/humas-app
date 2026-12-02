'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('../../src/assets/js/pkl/isi.js');

test('susun melewati nilai kosong, kunci internal, dan kolom gambar', () => {
  const r = I.susun({ siswa_nama: 'Budi', siswa_nis: '  ', _auto: { a: 1 }, dudi_struktur_img: 'k1', list_dokumentasi: [{ a: 1 }] });
  assert.deepEqual(r.map((x) => x.label), ['Siswa nama']);
});

test('susun mengurutkan mengikuti urutan langkah laporan, sisanya di belakang', () => {
  const r = I.susun({ catatan_lain: 'z', bab1_latar_belakang: 'b', siswa_nama: 'a' });
  assert.deepEqual(r.map((x) => x.label), ['Siswa nama', 'Bab1 latar belakang', 'Catatan lain']);
});

test('susun mengubah daftar menjadi tabel dengan kolom gabungan baris', () => {
  const r = I.susun({ list_kendala: [{ kendala: 'A', solusi: 'B' }, { kendala: 'C' }] });
  assert.equal(r[0].label, 'Tabel Kendala');
  assert.deepEqual(r[0].kolom, ['kendala', 'solusi']);
  assert.deepEqual(r[0].baris, [['A', 'B'], ['C', '']]);
});

test('susun menahan HTML apa adanya sebagai teks (pengamanan ada di textContent)', () => {
  const r = I.susun({ siswa_nama: '<script>alert(1)</script>' });
  assert.equal(r[0].teks, '<script>alert(1)</script>');
});

test('susun tahan terhadap masukan bukan objek', () => {
  assert.deepEqual(I.susun(null), []);
  assert.deepEqual(I.susun('x'), []);
});
