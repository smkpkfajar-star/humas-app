'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../assets/js/pkl-auth.js');

test('emailDariId memangkas dan memakai huruf kecil', () => {
  assert.equal(A.emailDariId(' 2324101 '), '2324101@pkl.humas.local');
});
test('emailDariId mengganti spasi dalam dengan strip', () => {
  assert.equal(A.emailDariId('NIP Ab'), 'nip-ab@pkl.humas.local');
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
  assert.equal(A.tujuanPeran('pembimbing'), '/PKL/pembimbing/');
  assert.equal(A.tujuanPeran('admin'), '/PKL/pembimbing/');
});

test('bolehMasuk hanya untuk pembimbing dan admin', () => {
  assert.equal(A.bolehMasuk('pembimbing'), true);
  assert.equal(A.bolehMasuk('admin'), true);
  assert.equal(A.bolehMasuk('siswa'), false);
  assert.equal(A.bolehMasuk(''), false);
  assert.equal(A.bolehMasuk(undefined), false);
});
