'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../assets/js/pkl-walas.js');

const m = (id, kelas, hubungan, o) => Object.assign({ id, nama: id, kelas, hubungan, penerjunan_tgl: null, monitoring_jumlah: 0, penarikan_tgl: null }, o || {});
const daftar = [
  m('a', 'XII RPL 2', 'walas'),
  m('b', 'XII RPL 2', 'bimbingan+walas', { penerjunan_tgl: '2026-11-23' }),
  m('c', 'XII RPL 2', 'walas', { penerjunan_tgl: '2026-11-23', monitoring_jumlah: 3, penarikan_tgl: '2027-05-20' }),
  m('d', 'XII RPL 10', 'walas', { monitoring_jumlah: 1 }),
  m('e', 'XII DKV 1', 'bimbingan', { penerjunan_tgl: '2026-11-23' }),
  m('f', '', 'walas')
];

test('ringkasKelas: hanya kelas yang diwalasi, dihitung per tahap, urut alami', () => {
  const r = W.ringkasKelas(daftar);
  assert.deepEqual(r.map((x) => x.kelas), ['XII RPL 2', 'XII RPL 10']);
  assert.deepEqual(r[0], { kelas: 'XII RPL 2', jumlah: 3, belum: 1, monitoring: 1, selesai: 1, diterjunkan: 2, bimbinganSendiri: 1 });
  assert.deepEqual(r[1], { kelas: 'XII RPL 10', jumlah: 1, belum: 0, monitoring: 1, selesai: 0, diterjunkan: 1, bimbinganSendiri: 0 });
});

test('ringkasKelas: murid bimbingan biasa (bukan wali kelas) dan kelas kosong tidak ikut', () => {
  assert.deepEqual(W.ringkasKelas([m('x', 'A', 'bimbingan'), m('y', '', 'walas')]), []);
  assert.deepEqual(W.ringkasKelas([]), []);
  assert.deepEqual(W.ringkasKelas(), []);
});

test('jumlah per tahap konsisten: belum + monitoring + selesai = jumlah', () => {
  for (const k of W.ringkasKelas(daftar)) assert.equal(k.belum + k.monitoring + k.selesai, k.jumlah);
});

test('tahap, adaWalas, adaBimbingan', () => {
  assert.equal(W.tahap(daftar[2]), 'selesai');
  assert.equal(W.tahap(daftar[1]), 'monitoring');
  assert.equal(W.tahap(daftar[0]), 'belum');
  assert.equal(W.adaWalas(daftar[1]), true);
  assert.equal(W.adaBimbingan(daftar[1]), true);
  assert.equal(W.adaWalas(daftar[4]), false);
  assert.equal(W.adaBimbingan(daftar[0]), false);
});

test('tautanProgres: kelas dikodekan aman untuk URL', () => {
  assert.equal(W.tautanProgres('XII RPL 1'), '/PKL/pembimbing/progres/?kelas=XII%20RPL%201');
  assert.equal(W.tautanProgres('A&B=1#x'), '/PKL/pembimbing/progres/?kelas=A%26B%3D1%23x');
});

test('kelasDariUrl: hanya kelas yang ada pada pilihan (tidak bisa memaksa kelas lain)', () => {
  const pilihan = ['XII RPL 1', 'XII RPL 2'];
  assert.equal(W.kelasDariUrl('?kelas=XII%20RPL%201', pilihan), 'XII RPL 1');
  assert.equal(W.kelasDariUrl('?kelas=XII%20DKV%201', pilihan), '');
  assert.equal(W.kelasDariUrl('?kelas=', pilihan), '');
  assert.equal(W.kelasDariUrl('', pilihan), '');
  assert.equal(W.kelasDariUrl('?x=1', pilihan), '');
  assert.equal(W.kelasDariUrl('?kelas=XII%20RPL%201'), '');
  assert.equal(W.kelasDariUrl('?kelas=constructor', pilihan), '');
});

test('labelHubungan', () => {
  assert.equal(W.labelHubungan('walas'), 'Wali kelas');
  assert.equal(W.labelHubungan('bimbingan+walas'), 'Pembimbing & wali kelas');
  assert.equal(W.labelHubungan('constructor'), '');
});
