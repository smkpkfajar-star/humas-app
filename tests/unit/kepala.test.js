'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../../src/assets/js/pkl/kepala.js');

const semuaId = (menu) => menu.flatMap((g) => g.item.map((i) => i.id));

test('menu admin memuat semua data layanan; menu pembimbing hanya dua daftar centang', () => {
  const admin = semuaId(K.menuAdmin());
  for (const id of ['ringkasan', 'plot', 'profil', 'siswa', 'tempat', 'kunjungan', 'kejadian', 'walas']) assert.ok(admin.includes(id), id);
  assert.equal(admin.includes('laporan'), false);
  assert.deepEqual(semuaId(K.menuPembimbing()), ['bimbingan']);
  assert.deepEqual(semuaId(K.menuPembimbing(null, 'data')), ['data']);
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
test('itemAktif pembimbing: setiap menu punya halaman sendiri', () => {
  const lok = (pathname) => ({ pathname, search: '', hash: '' });
  assert.equal(K.itemAktif('pembimbing', lok('/PKL/pembimbing/')), 'bimbingan');
  assert.equal(K.itemAktif('pembimbing', lok('/PKL/pembimbing')), 'bimbingan');
  assert.equal(K.itemAktif('pembimbing', lok('/PKL/pembimbing/data/')), 'data');
  assert.equal(K.itemAktif('pembimbing', lok('/PKL/pembimbing/kelas/')), 'kelas');
  assert.equal(K.itemAktif('admin', lok('/PKL/pembimbing/')), '');
});
test('menu pembimbing: tiap item menuju halamannya sendiri; wali kelas mendapat grup "Wali kelas"', () => {
  assert.deepEqual(K.menuPembimbing().map((g) => g.judul), ['Bimbingan']);
  assert.deepEqual(K.menuPembimbing()[0].item.map((i) => i.href), ['/PKL/pembimbing/']);
  assert.deepEqual(K.menuPembimbing(['XII RPL 1'], 'data').map((g) => g.judul), ['Data murid']);
  const m = K.menuPembimbing(['XII RPL 1']);
  assert.deepEqual(m.map((g) => g.judul), ['Bimbingan', 'Wali kelas']);
  assert.deepEqual(m[1].item.map((i) => i.id), ['kelas']);
  assert.equal(m[1].item[0].href, '/PKL/pembimbing/kelas/');
  const hrefs = m.flatMap((g) => g.item.map((i) => i.href));
  assert.equal(hrefs.some((h) => h.includes('#')), false);
});
test('bagianPembimbing membaca bagian dari alamat halaman', () => {
  assert.equal(K.bagianPembimbing('/PKL/pembimbing/'), 'bimbingan');
  assert.equal(K.bagianPembimbing('/PKL/pembimbing/data/'), 'data');
  assert.equal(K.bagianPembimbing('/PKL/pembimbing/kelas/'), 'kelas');
});

test('di dalam satu menu tidak ada ikon kembar', () => {
  for (const menu of [K.menuAdmin(), K.menuPembimbing(['X'])]) {
    const ikon = menu.flatMap((g) => g.item.map((i) => i.ikon));
    assert.equal(new Set(ikon).size, ikon.length, ikon.join(','));
  }
});

test('panel guru: Panel Pembimbing dan Panel Data PKL terpisah dan saling menautkan', () => {
  assert.equal(K.panelGuru('/PKL/pembimbing/'), 'pembimbing');
  assert.equal(K.panelGuru('/PKL/pembimbing/kelas/'), 'pembimbing');
  assert.equal(K.panelGuru('/PKL/pembimbing/data/'), 'data');
  assert.equal(K.PANEL_GURU.data.judul, 'Panel Data PKL');
  assert.deepEqual(K.menuPindah('pembimbing').map((i) => [i.label, i.href]), [['Panel Data PKL', '/PKL/pembimbing/data/']]);
  assert.deepEqual(K.menuPindah('data').map((i) => [i.label, i.href]), [['Panel Pembimbing', '/PKL/pembimbing/']]);
});
