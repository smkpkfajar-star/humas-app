'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../assets/js/pkl-tabel.js');
const K = require('../assets/js/pkl-kontrol.js');

const guru1 = { id: 'g1', peran: 'pembimbing' };
const guru2 = { id: 'g2', peran: 'pembimbing' };
const admin = { id: 'a1', peran: 'admin' };
const daftar = [
  { id: 's1', nama: 'Andi', kelas: 'XII RPL 1', pembimbing_id: 'g1', pembimbing_nama: 'Bu Sumirah', tempat_nama: 'CV Maju' },
  { id: 's2', nama: 'Citra', kelas: 'XII DKV 1', pembimbing_id: 'g2', pembimbing_nama: 'Pak Budi', tempat_nama: 'PT Sinar' },
  { id: 's3', nama: 'Dewi', kelas: 'XII RPL 2', pembimbing_id: 'g1', pembimbing_nama: 'Bu Sumirah', tempat_nama: null }
];

test('hanya pembimbing murid itu yang boleh mengubah', () => {
  assert.equal(T.bolehUbah(daftar[0], guru1), true);
  assert.equal(T.bolehUbah(daftar[0], guru2), false);   // pembimbing lain: hanya lihat
  assert.equal(T.bolehUbah(daftar[0], admin), false);   // panitia: hanya lihat
  assert.equal(T.bolehUbah(daftar[0], null), false);
  assert.equal(T.bolehUbah(null, guru1), false);
  assert.equal(T.bolehUbah({ pembimbing_id: undefined }, { id: undefined, peran: 'pembimbing' }), false);
});

test('kolom yang bisa diubah di tabel = persis kolom milik pembimbing', () => {
  const ubah = T.KOLOM.filter((k) => k.ubah).map((k) => k.k).sort();
  assert.deepEqual(ubah, Object.keys(K.KOLOM_GURU).sort());
  assert.equal(T.KOLOM.find((k) => k.k === 'bpjs').ubah, undefined);
});

test('saring: semua tanpa syarat, murid saya, dan pencarian teks biasa', () => {
  assert.equal(T.saring(daftar, {}).length, 3);
  assert.deepEqual(T.saring(daftar, { saya: true, profil: guru1 }).map((b) => b.id), ['s1', 's3']);
  assert.deepEqual(T.saring(daftar, { saya: true, profil: admin }).map((b) => b.id), []);
  assert.deepEqual(T.saring(daftar, { kata: 'sinar' }).map((b) => b.id), ['s2']);
  assert.deepEqual(T.saring(daftar, { kata: ' RPL ' }).map((b) => b.id), ['s1', 's3']);
  assert.deepEqual(T.saring(daftar, { kata: 'budi', saya: true, profil: guru1 }).map((b) => b.id), []);
  assert.deepEqual(T.saring(daftar, { kata: '.*' }).map((b) => b.id), []); // bukan regex
});

test('hitung: total dan murid milik pembimbing yang masuk (admin = 0)', () => {
  assert.deepEqual(T.hitung(daftar, guru1), { total: 3, milikSaya: 2 });
  assert.deepEqual(T.hitung(daftar, admin), { total: 3, milikSaya: 0 });
});

test('tglId mengubah YYYY-MM-DD menjadi DD/MM/YYYY, kosong tetap kosong', () => {
  assert.equal(T.tglId('2026-11-23'), '23/11/2026');
  assert.equal(T.tglId(''), '');
  assert.equal(T.tglId(null), '');
});
