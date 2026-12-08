'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../../src/assets/js/pkl/kepala.js');

const semuaId = (menu) => menu.flatMap((g) => g.item.map((i) => i.id));

test('menu admin memuat semua data layanan; menu pembimbing hanya dua daftar centang', () => {
  const admin = semuaId(K.menuAdmin());
  for (const id of ['ringkasan', 'plot', 'profil', 'siswa', 'tempat', 'kunjungan', 'kejadian', 'walas']) assert.ok(admin.includes(id), id);
  assert.equal(admin.includes('laporan'), false);
  assert.deepEqual(semuaId(K.menuPembimbing()), ['bimbingan', 'penerjunan', 'monitoring', 'penarikan', 'data']);
  assert.equal(admin.includes('tabel'), false);
  assert.equal(admin.includes('progres'), false);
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
  assert.equal(K.itemAktif('admin', { pathname: '/PKL/admin/', search: '', hash: '#walas' }), 'walas');
});
test('itemAktif pembimbing: setiap tahap dan Lengkapi data menyalakan menunya sendiri', () => {
  const lok = (pathname) => ({ pathname, search: '', hash: '' });
  assert.equal(K.itemAktif('pembimbing', lok('/PKL/pembimbing/')), 'bimbingan');
  assert.equal(K.itemAktif('pembimbing', lok('/PKL/pembimbing')), 'bimbingan');
  assert.equal(K.itemAktif('pembimbing', lok('/PKL/pembimbing/data/')), 'data');
  assert.equal(K.itemAktif('pembimbing', lok('/PKL/pembimbing/penerjunan/')), 'penerjunan');
  assert.equal(K.itemAktif('pembimbing', lok('/PKL/pembimbing/monitoring/')), 'monitoring');
  assert.equal(K.itemAktif('pembimbing', lok('/PKL/pembimbing/penarikan/')), 'penarikan');
  assert.equal(K.itemAktif('pembimbing', lok('/PKL/pembimbing/kelas/')), 'kelas');
  assert.equal(K.itemAktif('admin', lok('/PKL/pembimbing/')), '');
});
test('menu pembimbing: tiap item menuju halamannya sendiri; wali kelas mendapat grup "Wali kelas"', () => {
  assert.deepEqual(K.menuPembimbing().map((g) => g.judul), ['Ikhtisar', 'Kunjungan', 'Data']);
  assert.deepEqual(K.menuPembimbing()[1].item.map((i) => i.href), ['/PKL/pembimbing/penerjunan/', '/PKL/pembimbing/monitoring/', '/PKL/pembimbing/penarikan/']);
  const m = K.menuPembimbing(['XII RPL 1']);
  assert.deepEqual(m.map((g) => g.judul), ['Ikhtisar', 'Kunjungan', 'Data', 'Wali kelas']);
  assert.deepEqual(m[3].item.map((i) => i.id), ['kelas']);
  assert.equal(m[3].item[0].href, '/PKL/pembimbing/kelas/');
  const hrefs = m.flatMap((g) => g.item.map((i) => i.href));
  assert.equal(hrefs.some((h) => h.includes('#')), false);
});
test('bagianPembimbing membaca bagian dari alamat halaman', () => {
  assert.equal(K.bagianPembimbing('/PKL/pembimbing/'), 'bimbingan');
  assert.equal(K.bagianPembimbing('/PKL/pembimbing/data/'), 'data');
  assert.equal(K.bagianPembimbing('/PKL/pembimbing/kelas/'), 'kelas');
  assert.equal(K.bagianPembimbing('/PKL/pembimbing/monitoring/'), 'monitoring');
  assert.equal(K.bagianPembimbing('/PKL/pembimbing/monitoringx/'), 'bimbingan');
});

test('di dalam satu menu tidak ada ikon kembar', () => {
  for (const menu of [K.menuAdmin(), K.menuPembimbing(['X'])]) {
    const ikon = menu.flatMap((g) => g.item.map((i) => i.ikon));
    assert.equal(new Set(ikon).size, ikon.length, ikon.join(','));
  }
});

