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
  assert.deepEqual(pb, ['beranda', 'progres', 'tabel']);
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
test('itemAktif pembimbing: beranda dan halaman detail menyalakan Beranda', () => {
  assert.equal(K.itemAktif('pembimbing', { pathname: '/PKL/pembimbing/', search: '', hash: '' }), 'beranda');
  assert.equal(K.itemAktif('pembimbing', { pathname: '/PKL/pembimbing', search: '', hash: '' }), 'beranda');
  assert.equal(K.itemAktif('pembimbing', { pathname: '/PKL/pembimbing/siswa/', search: '?id=1', hash: '' }), 'beranda');
});
test('itemAktif admin di halaman detail murid tidak menyalakan menu apa pun', () => {
  assert.equal(K.itemAktif('admin', { pathname: '/PKL/pembimbing/siswa/', search: '?id=1', hash: '' }), '');
});

test('tabel kontrol ada di menu pembimbing dan admin, mengarah ke satu halaman', () => {
  for (const menu of [K.menuAdmin(), K.menuPembimbing()]) {
    const item = menu.flatMap((g) => g.item).find((i) => i.id === 'tabel');
    assert.ok(item);
    assert.equal(item.href, '/PKL/pembimbing/tabel/');
  }
});
test('itemAktif di halaman tabel menyalakan Tabel kontrol untuk pembimbing maupun admin', () => {
  for (const peran of ['pembimbing', 'admin']) {
    assert.equal(K.itemAktif(peran, { pathname: '/PKL/pembimbing/tabel/', search: '', hash: '' }), 'tabel');
  }
});

test('Progres PKL ada di menu pembimbing dan admin; Wali kelas hanya di menu admin', () => {
  for (const menu of [K.menuAdmin(), K.menuPembimbing()]) {
    const item = menu.flatMap((g) => g.item).find((i) => i.id === 'progres');
    assert.ok(item);
    assert.equal(item.href, '/PKL/pembimbing/progres/');
  }
  const walas = K.menuAdmin().flatMap((g) => g.item).find((i) => i.id === 'walas');
  assert.equal(walas.href, '/PKL/admin/#walas');
  assert.equal(semuaId(K.menuPembimbing()).includes('walas'), false);
});
test('itemAktif di halaman progres menyalakan Progres PKL untuk pembimbing maupun admin', () => {
  for (const peran of ['pembimbing', 'admin']) {
    assert.equal(K.itemAktif(peran, { pathname: '/PKL/pembimbing/progres/', search: '', hash: '' }), 'progres');
  }
  assert.equal(K.itemAktif('admin', { pathname: '/PKL/admin/', search: '', hash: '#walas' }), 'walas');
});

