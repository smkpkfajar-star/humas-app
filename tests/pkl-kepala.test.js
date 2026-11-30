'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../assets/js/pkl-kepala.js');

const semuaId = (menu) => menu.flatMap((g) => g.item.map((i) => i.id));

test('menu admin memuat semua data layanan, menu pembimbing tidak', () => {
  const admin = semuaId(K.menuAdmin());
  for (const id of ['ringkasan', 'plot', 'profil', 'siswa', 'tempat', 'kunjungan', 'kejadian', 'laporan']) assert.ok(admin.includes(id), id);
  const pb = semuaId(K.menuPembimbing());
  assert.deepEqual(pb.filter((i) => ['profil', 'tempat', 'laporan', 'ringkasan', 'plot'].includes(i)), []);
  assert.deepEqual(pb, ['beranda', 'tabel']);
});
test('setiap item menu punya id unik, label, dan tautan di bawah /PKL/', () => {
  for (const menu of [K.menuAdmin(), K.menuPembimbing()]) {
    const ids = semuaId(menu);
    assert.equal(new Set(ids).size, ids.length);
    menu.forEach((g) => g.item.forEach((i) => { assert.ok(i.label); assert.ok(i.href.startsWith('/PKL/'), i.href); }));
  }
});
test('itemAktif admin mengikuti hash, bawaan ringkasan', () => {
  assert.equal(K.itemAktif('admin', { pathname: '/PKL/admin/', search: '', hash: '' }), 'ringkasan');
  assert.equal(K.itemAktif('admin', { pathname: '/PKL/admin/', search: '', hash: '#siswa' }), 'siswa');
});
test('itemAktif pembimbing: beranda, tabel, dan halaman detail menyalakan menu yang tepat', () => {
  assert.equal(K.itemAktif('pembimbing', { pathname: '/PKL/pembimbing/', search: '', hash: '' }), 'beranda');
  assert.equal(K.itemAktif('pembimbing', { pathname: '/PKL/pembimbing', search: '', hash: '' }), 'beranda');
  assert.equal(K.itemAktif('pembimbing', { pathname: '/PKL/pembimbing/tabel/', search: '?filter=perhatian', hash: '' }), 'tabel');
  assert.equal(K.itemAktif('pembimbing', { pathname: '/PKL/pembimbing/siswa/', search: '?id=1', hash: '' }), 'tabel');
});
test('itemAktif admin di halaman detail murid tidak menyalakan menu apa pun', () => {
  assert.equal(K.itemAktif('admin', { pathname: '/PKL/pembimbing/siswa/', search: '?id=1', hash: '' }), '');
});
