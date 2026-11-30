'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../assets/js/pkl-kontrol.js');

const HARI = '2026-11-25';          // sesudah penerjunan (2026-11-23)
const SEBELUM = '2026-11-20';
const sehat = { status_pkl: 'Sudah mulai PKL', bpjs: 'Terdaftar', kendala: '', tindak_lanjut: '' };
const kunjBaru = [{ tanggal: '2026-11-24' }];

test('OPSI memuat daftar pilihan persis dari lembar', () => {
  assert.deepEqual(K.OPSI.status_pkl, ['Sudah mulai PKL', 'Belum mulai - belum tuntas', 'Menyusul - pembinaan',
    'Menunggu tempat baru', 'Kegiatan pengganti', 'Pindah tempat', 'Mengundurkan diri']);
  assert.deepEqual(K.OPSI.mou, ['Sudah TTD dan kembali', 'Draf ditinggal di DUDI', 'Belum', 'Ikut MoU teman satu tempat']);
  assert.deepEqual(K.OPSI.bpjs, ['Terdaftar', 'Terdaftar (kode susulan)', 'Belum - proses Dukcapil', 'Belum terdaftar']);
  assert.deepEqual(K.OPSI.yn, ['Sudah', 'Belum']);
  assert.deepEqual(K.OPSI.status_kejadian, ['Proses', 'Selesai']);
  assert.equal(K.PENERJUNAN, '2026-11-23');
  assert.equal(K.HARI_KUNJUNGAN_MAKS, 30);
});

test('peringatanMurid kosong untuk murid sehat dan baru dikunjungi', () => {
  assert.deepEqual(K.peringatanMurid(sehat, kunjBaru, [], HARI), []);
});

test('peringatanMurid: belum mulai PKL setelah penerjunan, tidak sebelumnya', () => {
  for (const st of [null, '', 'Belum mulai - belum tuntas', 'Menyusul - pembinaan', 'Menunggu tempat baru']) {
    const a = K.peringatanMurid({ ...sehat, status_pkl: st }, kunjBaru, [], HARI);
    assert.ok(a.some((x) => /belum mulai/i.test(x)), 'status ' + st);
    assert.deepEqual(K.peringatanMurid({ ...sehat, status_pkl: st }, [], [], SEBELUM), [], 'sebelum penerjunan ' + st);
  }
  assert.deepEqual(K.peringatanMurid({ ...sehat, status_pkl: 'Kegiatan pengganti' }, kunjBaru, [], HARI), []);
});

test('peringatanMurid: BPJS', () => {
  assert.ok(K.peringatanMurid({ ...sehat, bpjs: 'Belum terdaftar' }, kunjBaru, [], HARI).some((x) => /BPJS/.test(x)));
  assert.ok(K.peringatanMurid({ ...sehat, bpjs: 'Belum - proses Dukcapil' }, kunjBaru, [], HARI).some((x) => /BPJS/.test(x)));
  assert.deepEqual(K.peringatanMurid({ ...sehat, bpjs: 'Terdaftar (kode susulan)' }, kunjBaru, [], HARI), []);
});

test('peringatanMurid: kendala tanpa tindak lanjut', () => {
  assert.ok(K.peringatanMurid({ ...sehat, kendala: 'Tempat menolak' }, kunjBaru, [], HARI).some((x) => /kendala/i.test(x)));
  assert.deepEqual(K.peringatanMurid({ ...sehat, kendala: 'Tempat menolak', tindak_lanjut: 'Dihubungi' }, kunjBaru, [], HARI), []);
  assert.deepEqual(K.peringatanMurid({ ...sehat, kendala: '   ' }, kunjBaru, [], HARI), []);
});

test('peringatanMurid: kejadian butuh bantuan yang masih diproses', () => {
  assert.ok(K.peringatanMurid(sehat, kunjBaru, [{ butuh_bantuan: true, status: 'Proses' }], HARI).some((x) => /bantuan/i.test(x)));
  assert.deepEqual(K.peringatanMurid(sehat, kunjBaru, [{ butuh_bantuan: true, status: 'Selesai' }], HARI), []);
  assert.deepEqual(K.peringatanMurid(sehat, kunjBaru, [{ butuh_bantuan: false, status: 'Proses' }], HARI), []);
});

test('peringatanMurid: tidak dikunjungi lebih dari 30 hari', () => {
  assert.ok(K.peringatanMurid(sehat, [], [], '2026-12-24').some((x) => /dikunjungi/i.test(x)));   // 31 hari sejak penerjunan
  assert.deepEqual(K.peringatanMurid(sehat, [], [], '2026-12-23'), []);                           // tepat 30 hari
  assert.deepEqual(K.peringatanMurid(sehat, [{ tanggal: '2026-12-20' }], [], '2026-12-24'), []);  // terakhir 4 hari lalu
  assert.ok(K.peringatanMurid(sehat, [{ tanggal: '2026-11-24' }], [], '2027-01-10').some((x) => /dikunjungi/i.test(x)));
});

test('ringkasStatus kosong tanpa NaN', () => {
  assert.deepEqual(K.ringkasStatus([], HARI), { total: 0, per_status: {}, tanpa_status: 0, jurnal_sudah: 0, perhatian: 0, belum_dikunjungi: 0 });
});

test('ringkasStatus menghitung per status, jurnal, perhatian, dan belum dikunjungi', () => {
  const daftar = [
    { murid: { ...sehat, buku_jurnal: 'Sudah' }, kunjungan: kunjBaru, kejadian: [] },
    { murid: { ...sehat, status_pkl: null, bpjs: 'Belum terdaftar' }, kunjungan: [], kejadian: [] },
    { murid: { ...sehat, status_pkl: 'Menyusul - pembinaan' }, kunjungan: kunjBaru, kejadian: [] }
  ];
  const r = K.ringkasStatus(daftar, HARI);
  assert.equal(r.total, 3);
  assert.deepEqual(r.per_status, { 'Sudah mulai PKL': 1, 'Menyusul - pembinaan': 1 });
  assert.equal(r.tanpa_status, 1);
  assert.equal(r.jurnal_sudah, 1);
  assert.equal(r.perhatian, 2);
  assert.equal(r.belum_dikunjungi, 1);
});

test('validasiKontrol menerima kosong dan mengubah string kosong menjadi null', () => {
  const r = K.validasiKontrol({});
  assert.equal(r.ok, true);
  assert.equal(r.nilai.status_pkl, null);
  assert.equal(r.nilai.kendala, null);
  assert.equal(K.validasiKontrol({ mou: '', kendala: '  ' }).nilai.mou, null);
  assert.equal(K.validasiKontrol({ kendala: ' ada ' }).nilai.kendala, 'ada');
});

test('validasiKontrol menolak nilai di luar daftar dan tanggal tidak valid', () => {
  assert.ok(K.validasiKontrol({ status_pkl: 'Selesai' }).galat.status_pkl);
  assert.ok(K.validasiKontrol({ mou: 'x' }).galat.mou);
  assert.ok(K.validasiKontrol({ buku_jurnal: 'Mungkin' }).galat.buku_jurnal);
  assert.ok(K.validasiKontrol({ tgl_mulai_pkl: '2026-13-40' }).galat.tgl_mulai_pkl);
  assert.ok(K.validasiKontrol({ tgl_ambil_jurnal: 'kemarin' }).galat.tgl_ambil_jurnal);
  assert.ok(K.validasiKontrol({ kendala: 'x'.repeat(2001) }).galat.kendala);
  assert.equal(K.validasiKontrol({ status_pkl: 'Sudah mulai PKL', tgl_mulai_pkl: '2026-11-23' }).ok, true);
});

test('validasiKontrol mengabaikan kolom milik panitia (bpjs, nama, tempat)', () => {
  const r = K.validasiKontrol({ bpjs: 'Terdaftar', nama: 'X', tempat_id: 'y', pembimbing_id: 'z', kelas: 'k' });
  assert.equal(r.ok, true);
  for (const k of ['bpjs', 'nama', 'tempat_id', 'pembimbing_id', 'kelas']) assert.ok(!(k in r.nilai), k);
});

test('validasiKejadian', () => {
  const ok = K.validasiKejadian({ tanggal: HARI, kejadian: ' Ada masalah ', tindakan: '', butuh_bantuan: 'on' }, HARI);
  assert.equal(ok.ok, true);
  assert.equal(ok.nilai.kejadian, 'Ada masalah');
  assert.equal(ok.nilai.butuh_bantuan, true);
  assert.equal(K.validasiKejadian({ tanggal: HARI, kejadian: 'x', butuh_bantuan: false }, HARI).nilai.butuh_bantuan, false);
  assert.ok(K.validasiKejadian({ tanggal: HARI, kejadian: '   ' }, HARI).galat.kejadian);
  assert.ok(K.validasiKejadian({ tanggal: '2026-11-26', kejadian: 'x' }, HARI).galat.tanggal);
  assert.ok(K.validasiKejadian({ tanggal: '', kejadian: 'x' }, HARI).galat.tanggal);
  assert.ok(K.validasiKejadian({ tanggal: HARI, kejadian: 'x'.repeat(4001) }, HARI).galat.kejadian);
});

test('cari mencocokkan nama, kelas, tempat tanpa peka huruf dan aman dari karakter khusus', () => {
  const daftar = [
    { murid: { nama: 'Bagas Ary', kelas: 'XII TSM 1' }, tempat: { nama: 'BR57 Garage' } },
    { murid: { nama: 'Rina', kelas: 'XII RPL' }, tempat: null }
  ];
  assert.equal(K.cari(daftar, 'bag').length, 1);
  assert.equal(K.cari(daftar, 'rpl').length, 1);
  assert.equal(K.cari(daftar, 'garage').length, 1);
  assert.equal(K.cari(daftar, '').length, 2);
  for (const x of ['<', '(', '%', "'", '[', '\\']) assert.deepEqual(K.cari(daftar, x), [], x);
});
