'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../../src/assets/js/pkl/kepala.js');

const semuaId = (menu) => menu.flatMap((g) => g.item.map((i) => i.id));

test('menu admin memuat semua data layanan; menu pembimbing hanya dua daftar centang', () => {
  const admin = semuaId(K.menuAdmin());
  for (const id of ['ringkasan', 'plot', 'profil', 'siswa', 'tempat', 'kunjungan', 'kejadian', 'walas']) assert.ok(admin.includes(id), id);
  assert.equal(admin.includes('laporan'), false);
  assert.deepEqual(semuaId(K.menuPembimbing()), ['bimbingan', 'detail', 'data', 'cp-atp', 'observasi']);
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
  assert.deepEqual(K.menuPembimbing().map((g) => g.judul), ['Kunjungan', 'Data', 'Perangkat ajar']);
  assert.deepEqual(K.menuPembimbing().flatMap((g) => g.item.map((i) => i.label)), ['Kunjungan', 'Detail kunjungan', 'Lengkapi data', 'Analisis CP & ATP', 'Lembar observasi']);
  assert.deepEqual(K.menuPembimbing().flatMap((g) => g.item.map((i) => i.href)), ['/PKL/pembimbing/', '/PKL/pembimbing/detail/', '/PKL/pembimbing/data/', '/PKL/pembimbing/cp-atp/', '/PKL/pembimbing/observasi/']);
  const m = K.menuPembimbing(['XII RPL 1']);
  assert.deepEqual(m.map((g) => g.judul), ['Kunjungan', 'Data', 'Perangkat ajar', 'Wali kelas']);
  assert.deepEqual(m[3].item.map((i) => i.id), ['kelas', 'berkas']);
  assert.equal(m[3].item[1].href, '/PKL/pembimbing/berkas/');
  assert.equal(m[3].item[0].href, '/PKL/pembimbing/kelas/');
  const hrefs = m.flatMap((g) => g.item.map((i) => i.href));
  assert.equal(hrefs.some((h) => h.includes('#')), false);
});
test('bagianPembimbing membaca bagian dari alamat halaman', () => {
  assert.equal(K.bagianPembimbing('/PKL/pembimbing/'), 'bimbingan');
  assert.equal(K.bagianPembimbing('/PKL/pembimbing/data/'), 'data');
  assert.equal(K.bagianPembimbing('/PKL/pembimbing/kelas/'), 'kelas');
  assert.equal(K.bagianPembimbing('/PKL/pembimbing/detail/'), 'detail');
  assert.equal(K.bagianPembimbing('/PKL/pembimbing/berkas/'), 'berkas');
  assert.equal(K.itemAktif('pembimbing', { pathname: '/PKL/pembimbing/detail/', search: '', hash: '' }), 'detail');
});

test('di dalam satu menu tidak ada ikon kembar', () => {
  for (const menu of [K.menuAdmin(), K.menuPembimbing(['X'])]) {
    const ikon = menu.flatMap((g) => g.item.map((i) => i.ikon));
    assert.equal(new Set(ikon).size, ikon.length, ikon.join(','));
  }
});

test('perangkat ajar: ada di kedua panel, bertanda segera, dan aktif di halamannya', () => {
  for (const menu of [K.menuAdmin(), K.menuPembimbing()]) {
    const g = menu.find((x) => x.judul === 'Perangkat ajar');
    assert.deepEqual(g.item.map((i) => [i.id, i.segera]), [['cp-atp', true], ['observasi', true]]);
  }
  const lok = (pathname, hash) => ({ pathname, search: '', hash: hash || '' });
  assert.equal(K.itemAktif('pembimbing', lok('/PKL/pembimbing/cp-atp/')), 'cp-atp');
  assert.equal(K.itemAktif('pembimbing', lok('/PKL/pembimbing/observasi/')), 'observasi');
  assert.equal(K.itemAktif('admin', lok('/PKL/admin/', '#observasi')), 'observasi');
});
