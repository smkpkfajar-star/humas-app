'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../assets/js/pkl-tabel.js');
const K = require('../assets/js/pkl-kontrol.js');

const guru1 = { id: 'g1', peran: 'pembimbing' };
const guru2 = { id: 'g2', peran: 'pembimbing' };
const admin = { id: 'a1', peran: 'admin' };
const lengkap = { buku_jurnal: 'Sudah', status_pkl: 'Sudah mulai PKL', mou: 'Sudah TTD dan kembali', ba: 'Sudah', bpjs: 'Terdaftar', kendala: null, tindak_lanjut: null };
const daftar = [
  Object.assign({ id: 's1', nama: 'Andi', kelas: 'XII RPL 1', pembimbing_id: 'g1', pembimbing_nama: 'Bu Sumirah', tempat_nama: 'CV Maju' }, lengkap),
  { id: 's2', nama: 'Citra', kelas: 'XII DKV 1', pembimbing_id: 'g2', pembimbing_nama: 'Pak Budi', tempat_nama: 'PT Sinar', buku_jurnal: null, status_pkl: null, mou: null, ba: null, bpjs: 'Belum terdaftar', kendala: 'Jarak jauh', tindak_lanjut: null },
  Object.assign({ id: 's3', nama: 'Dewi', kelas: 'XII RPL 10', pembimbing_id: 'g1', pembimbing_nama: 'Bu Sumirah', tempat_nama: null }, lengkap, { kendala: 'Macet', tindak_lanjut: 'Ganti jadwal', status_pkl: 'Menyusul - pembinaan' }),
  Object.assign({ id: 's4', nama: 'Eko', kelas: 'XII RPL 2', pembimbing_id: 'g2', pembimbing_nama: 'Pak Budi', tempat_nama: 'Bengkel Z' }, lengkap, { bpjs: 'Belum - proses Dukcapil', ba: 'Belum' })
];
const ids = (o) => T.saring(daftar, o).map((b) => b.id);

test('hanya pembimbing murid itu yang boleh mengubah', () => {
  assert.equal(T.bolehUbah(daftar[0], guru1), true);
  assert.equal(T.bolehUbah(daftar[0], guru2), false);
  assert.equal(T.bolehUbah(daftar[0], admin), false);
  assert.equal(T.bolehUbah(daftar[0], null), false);
  assert.equal(T.bolehUbah(null, guru1), false);
  assert.equal(T.bolehUbah({ pembimbing_id: undefined }, { id: undefined, peran: 'pembimbing' }), false);
});

test('kolom yang bisa diubah di tabel = persis kolom milik pembimbing', () => {
  const ubah = T.KOLOM.filter((k) => k.ubah).map((k) => k.k).sort();
  assert.deepEqual(ubah, Object.keys(K.KOLOM_GURU).sort());
  assert.equal(T.KOLOM.find((k) => k.k === 'bpjs').ubah, undefined);
});

test('saring tanpa syarat mengembalikan semua', () => {
  assert.deepEqual(ids({}), ['s1', 's2', 's3', 's4']);
  assert.deepEqual(ids(), ['s1', 's2', 's3', 's4']);
});

test('saring menurut kata: teks biasa pada nama, kelas, pembimbing, tempat', () => {
  assert.deepEqual(ids({ kata: 'sinar' }), ['s2']);
  assert.deepEqual(ids({ kata: ' RPL ' }), ['s1', 's3', 's4']);
  assert.deepEqual(ids({ kata: 'budi' }), ['s2', 's4']);
  assert.deepEqual(ids({ kata: '.*' }), []);
});

test('saring menurut kelas: harus persis sama (RPL 1 bukan RPL 10)', () => {
  assert.deepEqual(ids({ kelas: 'XII RPL 1' }), ['s1']);
  assert.deepEqual(ids({ kelas: 'XII RPL 10' }), ['s3']);
  assert.deepEqual(ids({ kelas: 'XII TKR 1' }), []);
});

test('saring menurut status PKL, termasuk "belum diisi"', () => {
  assert.deepEqual(ids({ status: 'Sudah mulai PKL' }), ['s1', 's4']);
  assert.deepEqual(ids({ status: 'Menyusul - pembinaan' }), ['s3']);
  assert.deepEqual(ids({ status: T.STATUS_KOSONG }), ['s2']);
});

test('saring menurut pembimbing (id)', () => {
  assert.deepEqual(ids({ pembimbing: 'g2' }), ['s2', 's4']);
  assert.deepEqual(ids({ pembimbing: 'tidak-ada' }), []);
});

test('saring "perlu ditindak": belum lengkap, kendala, BPJS, belum mulai', () => {
  assert.deepEqual(ids({ tindak: 'belum-lengkap' }), ['s2', 's4']);           // s2: semua kosong; s4: BA belum; s3 lengkap
  assert.deepEqual(ids({ tindak: 'kendala' }), ['s2']);                      // s3 sudah ada tindak lanjut
  assert.deepEqual(ids({ tindak: 'bpjs' }), ['s2', 's4']);
  assert.deepEqual(ids({ tindak: 'belum-mulai' }), ['s2', 's3']);
});

test('syarat digabung dengan DAN', () => {
  assert.deepEqual(ids({ pembimbing: 'g2', tindak: 'bpjs' }), ['s2', 's4']);
  assert.deepEqual(ids({ pembimbing: 'g2', tindak: 'bpjs', kelas: 'XII RPL 2' }), ['s4']);
  assert.deepEqual(ids({ kata: 'andi', tindak: 'bpjs' }), []);
});

test('opsiKelas: hanya kelas yang ada, urut alami, tanpa kosong dan ganda', () => {
  assert.deepEqual(T.opsiKelas(daftar.concat([{ kelas: 'XII RPL 1' }, { kelas: '' }, { kelas: null }])),
    ['XII DKV 1', 'XII RPL 1', 'XII RPL 2', 'XII RPL 10']);
  assert.deepEqual(T.opsiKelas([]), []);
});

test('opsiPembimbing: unik per id, urut nama', () => {
  assert.deepEqual(T.opsiPembimbing(daftar), [{ id: 'g2', nama: 'Pak Budi' }, { id: 'g1', nama: 'Bu Sumirah' }].sort((a, b) => a.nama.localeCompare(b.nama, 'id')));
  assert.deepEqual(T.opsiPembimbing([]), []);
});

test('adaSaring: hanya true bila ada syarat bermakna', () => {
  assert.equal(T.adaSaring({}), false);
  assert.equal(T.adaSaring({ kata: '   ' }), false);
  assert.equal(T.adaSaring({ kata: 'a' }), true);
  assert.equal(T.adaSaring({ tindak: 'bpjs' }), true);
  assert.equal(T.adaSaring({ status: T.STATUS_KOSONG }), true);
});

test('tglId mengubah YYYY-MM-DD menjadi DD/MM/YYYY, kosong tetap kosong', () => {
  assert.equal(T.tglId('2026-11-23'), '23/11/2026');
  assert.equal(T.tglId(''), '');
  assert.equal(T.tglId(null), '');
});
