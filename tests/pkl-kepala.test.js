'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../assets/js/pkl-kepala.js');

const semuaId = (menu) => menu.flatMap((g) => g.item.map((i) => i.id));

test('menu admin memuat semua data layanan; menu pembimbing hanya Beranda (sedang disusun ulang)', () => {
  const admin = semuaId(K.menuAdmin());
  for (const id of ['ringkasan', 'plot', 'profil', 'siswa', 'tempat', 'kunjungan', 'kejadian', 'laporan']) assert.ok(admin.includes(id), id);
  assert.deepEqual(semuaId(K.menuPembimbing()), ['beranda']);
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
test('itemAktif pembimbing: halaman pembimbing menyalakan Beranda', () => {
  assert.equal(K.itemAktif('pembimbing', { pathname: '/PKL/pembimbing/', search: '', hash: '' }), 'beranda');
  assert.equal(K.itemAktif('pembimbing', { pathname: '/PKL/pembimbing', search: '', hash: '' }), 'beranda');
  assert.equal(K.itemAktif('admin', { pathname: '/PKL/pembimbing/', search: '', hash: '' }), '');
});
test('menu pembimbing: wali kelas mendapat grup "Kelas saya" di halaman yang sama; hash #kelas menyalakannya', () => {
  assert.deepEqual(K.menuPembimbing().map((g) => g.judul), ['Pembimbing']);
  const m = K.menuPembimbing(['XII RPL 1']);
  assert.deepEqual(m.map((g) => g.judul), ['Pembimbing', 'Wali kelas']);
  assert.deepEqual(m[1].item.map((i) => i.id), ['kelas']);
  assert.equal(m[1].item[0].href, '/PKL/pembimbing/#kelas');
  assert.equal(K.itemAktif('pembimbing', { pathname: '/PKL/pembimbing/', search: '', hash: '#kelas' }), 'kelas');
  assert.equal(K.itemAktif('pembimbing', { pathname: '/PKL/pembimbing/', search: '', hash: '' }), 'beranda');
});

test('setiap menu punya ikon yang berbeda (tidak ada ikon kembar)', () => {
  const ikon = K.menuAdmin().flatMap((g) => g.item.map((i) => i.ikon)).concat(K.menuPembimbing(['X']).flatMap((g) => g.item.map((i) => i.ikon)));
  assert.equal(new Set(ikon).size, ikon.length, ikon.join(','));
});
