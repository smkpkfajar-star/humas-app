'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const A = require('../../src/assets/js/pkl/admin.js');
const S = require('../../src/assets/js/pkl/saring.js');

const baca = (p) => fs.readFileSync(path.join(__dirname, '..', '..', p), 'utf8');
const VARIAN = ['ringkasan', 'tabel', 'form', 'kartu'];

/** Menjalankan skrip kecil di dalam #memuat halaman admin dengan hash tertentu; mengembalikan {varian, judul}. */
function jalankanSkripAdmin(hash) {
  const html = baca('src/PKL/admin/index.html');
  const m = html.match(/<script>(\(function\(\)\{var p=\{[\s\S]*?)<\/script>/);
  assert.ok(m, 'skrip varian shimmer admin tidak ditemukan');
  const memuat = { atribut: {}, setAttribute(k, v) { this.atribut[k] = v; } };
  const judul = { textContent: 'Ringkasan' };
  vm.runInNewContext(m[1], {
    location: { hash }, Object, String,
    document: { getElementById: (id) => (id === 'memuat' ? memuat : id === 'h-admin' ? judul : null) }
  });
  return { varian: memuat.atribut['data-varian'], judul: judul.textContent };
}

test('shimmer admin: setiap tab punya varian yang dikenal dan judul sama dengan tab aslinya', () => {
  for (const tab of A.definisiTab()) {
    const r = jalankanSkripAdmin('#' + tab.id);
    assert.ok(VARIAN.includes(r.varian), tab.id + ' -> ' + r.varian);
    assert.equal(r.judul, tab.judul, 'judul untuk #' + tab.id);
  }
});

test('shimmer admin: bentuk dipilih menurut jenis tab', () => {
  assert.equal(jalankanSkripAdmin('').varian, 'ringkasan');
  assert.equal(jalankanSkripAdmin('#pengaturan').varian, 'form');
  assert.equal(jalankanSkripAdmin('#bantuan').varian, 'kartu');
  assert.equal(jalankanSkripAdmin('#pengingat').varian, 'kartu');
  for (const id of ['siswa', 'profil', 'plot', 'walas', 'riwayat', 'rekap']) assert.equal(jalankanSkripAdmin('#' + id).varian, 'tabel', id);
});

test('shimmer admin: hash tak dikenal (termasuk nama bawaan objek) jatuh ke ringkasan tanpa mengubah judul', () => {
  for (const h of ['#tidak-ada', '#constructor', '#__proto__', '#toString']) {
    const r = jalankanSkripAdmin(h);
    assert.equal(r.varian, 'ringkasan', h);
    assert.equal(r.judul, 'Ringkasan', h);
  }
});

test('shimmer admin: setiap varian punya blok pasangannya di markup', () => {
  const html = baca('src/PKL/admin/index.html');
  for (const v of VARIAN) assert.ok(html.includes('class="memuat__varian" data-untuk="' + v + '"'), v);
});

test('shimmer DUDI berbentuk kartu seperti isinya (bukan batang polos)', () => {
  for (const berkas of ['src/PKL/dudi/index.html']) {
    const memuat = baca(berkas).match(/<div class="memuat" id="memuat">([\s\S]*?)<span class="sr-only" role="status">/)[1];
    assert.match(memuat, /memuat__form/, berkas);
    assert.match(memuat, /skel--judul/, berkas);
    assert.ok(!/skel--baris"/.test(memuat), berkas + ': tidak lagi memakai batang polos generik');
  }
});

test('petunjuk bershimmer dihentikan saat gagal memuat (admin)', () => {
  assert.match(baca('src/assets/js/pkl/admin.js'), /\$\('admin-sub'\)\.textContent = ''/);
});

test('hitungAktif: jumlah syarat saring yang terisi untuk tombol "Atur ulang (n)"', () => {
  assert.equal(S.hitungAktif({}), 0);
  assert.equal(S.hitungAktif(), 0);
  assert.equal(S.hitungAktif({ kata: '   ', kelas: '', status: undefined, tindak: null }), 0);
  assert.equal(S.hitungAktif({ kata: 'andi', kelas: 'XII RPL 1', tindak: '' }), 2);
  assert.equal(S.hitungAktif({ kata: 'a', kelas: 'b', status: 'c', tindak: 'd', pembimbing: 'e' }), 5);
});
