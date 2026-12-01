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
  assert.deepEqual(semuaId(K.menuPembimbing(['XII RPL 1'])), ['beranda', 'tabel', 'progres-kelas']);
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

test('Progres kelas hanya untuk wali kelas; Wali kelas hanya di menu admin', () => {
  for (const menu of [K.menuAdmin(), K.menuPembimbing()]) assert.equal(semuaId(menu).includes('progres'), false);
  assert.equal(semuaId(K.menuPembimbing()).includes('progres-kelas'), false);
  const kelas = K.menuPembimbing(['XII RPL 1']).flatMap((g) => g.item).find((i) => i.id === 'progres-kelas');
  assert.equal(kelas.href, '/PKL/pembimbing/progres/?sebagai=walas');
  const walas = K.menuAdmin().flatMap((g) => g.item).find((i) => i.id === 'walas');
  assert.equal(walas.href, '/PKL/admin/#walas');
  assert.equal(semuaId(K.menuPembimbing()).includes('walas'), false);
});
test('itemAktif di halaman progres menyalakan menu yang masih ada', () => {
  assert.equal(K.itemAktif('pembimbing', { pathname: '/PKL/pembimbing/progres/', search: '', hash: '' }), 'progres-kelas');
  assert.equal(K.itemAktif('admin', { pathname: '/PKL/pembimbing/progres/', search: '', hash: '' }), 'tabel');
  assert.equal(K.itemAktif('admin', { pathname: '/PKL/admin/', search: '', hash: '#walas' }), 'walas');
});

test('menu pembimbing biasa tanpa grup Wali kelas; wali kelas mendapat grup TERSENDIRI', () => {
  assert.deepEqual(K.menuPembimbing().map((g) => g.judul), ['Bimbingan saya']);
  assert.deepEqual(K.menuPembimbing([]).map((g) => g.judul), ['Bimbingan saya']);
  const m = K.menuPembimbing(['XII RPL 1']);
  assert.deepEqual(m.map((g) => g.judul), ['Bimbingan saya', 'Wali kelas']);
  assert.deepEqual(m[1].item.map((i) => i.id), ['progres-kelas']);
  assert.equal(m[1].item[0].href, '/PKL/pembimbing/progres/?sebagai=walas');
  const semua = m.flatMap((g) => g.item.map((i) => i.id));
  assert.equal(new Set(semua).size, semua.length, 'id menu unik');
  assert.ok(!m[0].item.some((i) => i.id === 'progres-kelas'), 'menu wali kelas tidak bercampur dengan menu bimbingan');
});

test('itemAktif di halaman progres: pembimbing menyalakan Progres kelas, admin menyalakan Tabel monitoring', () => {
  const lok = (search) => ({ pathname: '/PKL/pembimbing/progres/', search, hash: '' });
  for (const q of ['', '?sebagai=walas', '?sebagai=walas&kelas=XII%20RPL%201', '?sebagai=bimbingan']) assert.equal(K.itemAktif('pembimbing', lok(q)), 'progres-kelas');
  assert.equal(K.itemAktif('admin', lok('?sebagai=walas')), 'tabel');
  assert.equal(K.itemAktif('pembimbing', { pathname: '/PKL/pembimbing/progres/', hash: '' }), 'progres-kelas');
});
