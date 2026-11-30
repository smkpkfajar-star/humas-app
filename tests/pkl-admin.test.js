'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../assets/js/pkl-admin.js');

test('selCsv menggandakan kutip dan menetralkan awalan rumus', () => {
  assert.equal(A.selCsv('a"b'), '"a""b"');
  assert.equal(A.selCsv('=1+1'), '"\'=1+1"');
  assert.equal(A.selCsv('-5'), '"\'-5"');
  assert.equal(A.selCsv(null), '""');
  assert.equal(A.selCsv(7), '"7"');
});
test('barisCsv memakai CRLF dan koma di dalam sel aman', () => {
  assert.equal(A.barisCsv(['A', 'B'], [['x,y', 'z']]), '"A","B"\r\n"x,y","z"');
});
test('cocok: semua kata harus ada, tanpa membedakan huruf', () => {
  assert.equal(A.cocok(['Budi Santoso', 'RPL'], 'budi rpl'), true);
  assert.equal(A.cocok(['Budi Santoso', 'RPL'], 'budi tkr'), false);
  assert.equal(A.cocok(['a'], '  '), true);
});
test('cocok tidak menyambung dua sel menjadi satu kata', () => {
  assert.equal(A.cocok(['ab', 'cd'], 'bc'), false);
});
test('ringkasAdmin menghitung angka dan penanda perhatian', () => {
  const d = {
    profil: [{ id: 'g1', peran: 'pembimbing' }, { id: 'g2', peran: 'pembimbing' }, { id: 'a', peran: 'admin' }],
    siswa: [{ id: 's1', pembimbing_id: 'g1', tempat_id: 't1' }, { id: 's2', pembimbing_id: 'g1', tempat_id: null }],
    tempat: [{ id: 't1' }],
    kunjungan: [{ siswa_id: 's1' }],
    kejadian: [{ butuh_bantuan: true, status: 'Proses' }, { butuh_bantuan: true, status: 'Selesai' }, { butuh_bantuan: false, status: 'Proses' }]
  };
  const r = Object.fromEntries(A.ringkasAdmin(d).map((x) => [x[0], x[1]]));
  assert.equal(r['Akun pembimbing'], 2);
  assert.equal(r['Akun admin'], 1);
  assert.equal(r['Murid'], 2);
  assert.equal(r['Kejadian butuh bantuan (belum selesai)'], 1);
  assert.equal(r['Murid belum dikunjungi'], 1);
  assert.equal(r['Murid tanpa tempat PKL'], 1);
  assert.equal(r['Pembimbing tanpa murid'], 1);
});
test('barisTab mengisi nama pembimbing dan tempat dari konteks', () => {
  const d = {
    profil: [{ id: 'g1', nama: 'Bu Ani', peran: 'pembimbing' }],
    tempat: [{ id: 't1', nama: 'CV Maju' }],
    siswa: [{ id: 's1', nama: 'Budi', kelas: 'XII RPL', pembimbing_id: 'g1', tempat_id: 't1' }]
  };
  const tab = A.definisiTab().find((t) => t.id === 'siswa');
  const baris = A.barisTab(tab, d.siswa, A.buatKonteks(d));
  assert.equal(baris[0][0], 'Budi');
  assert.equal(baris[0][3], 'Bu Ani');
  assert.equal(baris[0][4], 'CV Maju');
  assert.equal(baris[0][5], '');
});
