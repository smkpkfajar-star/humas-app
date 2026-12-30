'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../src/assets/js/ki/laporan.js');
const PDF = require('../../src/assets/js/ki/laporan-pdf.js');

const PENUH = Object.fromEntries(L.KUNCI.map((k) => [k, 'isi ' + k]));

test('isian: delapan kunci, dirapikan, yang kosong dilaporkan', () => {
  assert.deepEqual(L.KUNCI, ['profil_1', 'kegiatan_1', 'pelajaran_1', 'profil_2', 'kegiatan_2', 'pelajaran_2', 'kesimpulan', 'saran']);
  assert.equal(L.bersih({ saran: '  a ' }).saran, 'a');
  assert.deepEqual(L.kurang(PENUH), []);
  assert.deepEqual(L.kurang(Object.assign({}, PENUH, { saran: ' ' })), ['saran']);
});

test('tempat: selalu dua dan urut; siap hanya bila keduanya bernama', () => {
  const dua = L.duaTempat([{ urutan: 2, nama: 'PT B' }]);
  assert.deepEqual(dua.map((t) => t.nama), ['', 'PT B']);
  assert.equal(L.tempatSiap([{ urutan: 2, nama: 'PT B' }]), false);
  assert.equal(L.tempatSiap([{ urutan: 2, nama: 'PT B' }, { urutan: 1, nama: 'PT A' }]), true);
});

test('status: hanya draf dan perbaikan yang bisa diubah', () => {
  assert.deepEqual(['draf', 'perbaikan', 'terkirim', 'diterima'].map((status) => L.bisaDiubah({ status })), [true, true, false, false]);
  assert.equal(L.bisaDiubah(null), true);
});

test('rekap per kelas dengan total; saringan', () => {
  const d = [{ nama: 'Ani', nis: '1', kelas: 'XI RPL 10', status: 'terkirim' }, { nama: 'Budi', nis: '2', kelas: 'XI RPL 2', status: 'belum' }, { nama: 'Cici', nis: '3', kelas: 'XI RPL 2', status: 'diterima' }];
  const r = L.rekap(d);
  assert.deepEqual(r.judul, ['Kelas', 'Belum mulai', 'Draf', 'Terkirim', 'Perlu perbaikan', 'Diterima', 'Jumlah']);
  assert.deepEqual(r.baris, [['XI RPL 2', 1, 0, 0, 0, 1, 2], ['XI RPL 10', 0, 0, 1, 0, 0, 1], ['Total', 1, 0, 1, 0, 1, 3]]);
  assert.deepEqual(L.saring(d, { kelas: 'XI RPL 2', status: '', kata: 'ci' }).map((b) => b.nama), ['Cici']);
});

test('hapus foto yang ditolak database dianggap gagal', async () => {
  const klien = (data) => ({ storage: { from: () => ({ remove: async () => ({ data, error: null }) }) } });
  await L.hapusFoto(klien([{}]), 'a');
  await assert.rejects(L.hapusFoto(klien([]), 'a'), (e) => e.code === '42501');
});

test('pdf: isi mengikuti tempat, bab, dan penutup; nama berkas aman', () => {
  const h = PDF.susun({ nama: 'Ani', nis: null, kelas: 'XI RPL 1', jurusan: 'RPL', tahun_ajaran: '2026/2027', tempat: [{ urutan: 1, nama: 'PT “A”', tanggal: '2027-02-08' }], laporan: PENUH });
  assert.deepEqual(h.bab.map((b) => b.judul), ['Kunjungan 1: PT "A"', 'Kunjungan 2: -', 'Penutup']);
  assert.match(h.bab[0].info[2][1], /8 Februari 2027/);
  assert.equal(h.bab[1].bagian[1][1], 'isi kegiatan_2');
  assert.deepEqual(h.identitas[1], ['NIS', '-']);
  assert.equal(PDF.namaBerkas({ nama: "Ani Nu'r/..", kelas: 'XI RPL 1' }), 'Laporan-KI-Ani-Nu-r-XI-RPL-1.pdf');
});
