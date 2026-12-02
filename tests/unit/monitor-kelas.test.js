'use strict';
/* Aturan kunjungan per kelas (skema terpadu). */
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../../src/assets/js/pkl/monitor.js');
const K = require('../../src/assets/js/pkl/kontrol.js');

const baris = (maks, extra) => Object.assign({ mulai: '2026-11-01', selesai: '2027-05-01', maks_kunjungan: maks, jadwal_monitoring: [] }, extra);
const empat = [1, 2, 3, 4].map((n) => ({ id: 'v' + n, tanggal: '2026-12-0' + n, jenis: n === 1 ? 'penerjunan' : 'monitoring' }));

test('per kelas: kuota memakai batas kelas murid dan tidak mengubah periode modul', () => {
  const sebelum = M.ambilPeriode();
  M.aturPeriodeKelas({ a: baris(4), b: baris(10) });
  assert.equal(M.untukKelas('a').kuota(empat).penuh, true);
  assert.equal(M.untukKelas('b').kuota(empat).penuh, false);
  assert.deepEqual(M.ambilPeriode(), sebelum);
  assert.equal(M.untukKelas('tidak-ada').kuota(empat).maks, sebelum.maks);
  assert.equal(M.untuk(null), M);
  M.aturPeriodeKelas({});
});

test('per kelas: jendela monitoring dan masa PKL berbeda tiap kelas', () => {
  M.aturPeriodeKelas({
    a: baris(6, { jadwal_monitoring: [{ urutan: 1, mulai: '2027-01-01', selesai: '2027-01-10' }] }),
    b: baris(6, { selesai: '2027-02-01' })
  });
  assert.deepEqual(M.untukKelas('a').jendela('monitoring', 1), { mulai: '2027-01-01', selesai: '2027-01-10', khusus: true });
  assert.deepEqual(M.untukKelas('b').jendela('monitoring', 1), { mulai: '2026-11-01', selesai: '2027-02-01', khusus: false });
  const v = M.untukKelas('b').validasiKunjungan({ tanggal: '2027-03-01', jenis: 'monitoring', kehadiran: 'hadir', sikap: 3, kesesuaian: 3 }, '2027-04-01', { kunjungan: [] });
  assert.match(v.galat.tanggal, /melewati masa PKL/);
  M.aturPeriodeKelas({});
});

test('per kelas: ringkasan tempat berisi murid dua kelas menghitung tiap murid dengan aturannya', () => {
  M.aturPeriodeKelas({ a: baris(4), b: baris(10) });
  const g = { items: [{ murid: { id: '1', kelas_id: 'a' }, kunjungan: empat }, { murid: { id: '2', kelas_id: 'b' }, kunjungan: empat }] };
  const st = M.statusTempat(g, '2027-01-15');
  assert.equal(st.selesai, false, 'murid kelas b belum penuh');
  assert.equal(st.berikutnya, 'monitoring');
  assert.equal(M.statusTempat({ items: [g.items[0]] }, '2027-01-15').selesai, true);
  M.aturPeriodeKelas({});
});

test('per kelas: peringatan kontrol memakai tanggal mulai dan selesai kelas murid', () => {
  K.aturPeriodeKelas({ a: { mulai: '2026-11-01', selesai: '2027-05-01' }, b: { mulai: '2027-01-01', selesai: '2027-06-01' } });
  const alasan = (kelas) => K.peringatanMurid({ kelas_id: kelas, status_pkl: '' }, [], [], '2026-12-15').join(' | ');
  assert.match(alasan('a'), /Belum mulai PKL/);
  assert.doesNotMatch(alasan('b'), /Belum mulai PKL/);
  K.aturPeriodeKelas({});
});
