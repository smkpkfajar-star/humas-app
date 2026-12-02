'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../../src/assets/js/pkl/bentuk.js');

const penempatan = {
  id: 'p1', murid_id: 'm1', kelas_id: 'k1', guru_id: 'g1', tempat_id: 't1',
  buku_jurnal: 'Sudah', tgl_ambil_jurnal: '2026-12-01', status_pkl: 'Sudah mulai PKL', tgl_mulai_pkl: null,
  penyerahan_resmi: null, tgl_penyerahan: null, mou: null, ba: null, bpjs: 'Terdaftar', kendala: null,
  tindak_lanjut: null, diperbarui_pada: '2026-12-02T01:00:00Z',
  murid: { id: 'm1', nama: 'Ani', nis: '123', jurusan: null },
  kelas: { id: 'k1', nama: 'XII RPL 1', jurusan: 'RPL' }
};

test('murid: bentuk lama dari penempatan, id = id penempatan, prodi jatuh ke jurusan kelas', () => {
  const m = B.murid(penempatan);
  assert.deepEqual(
    [m.id, m.penempatan_id, m.murid_id, m.kelas_id, m.nama, m.nis, m.kelas, m.prodi, m.pembimbing_id, m.tempat_id],
    ['p1', 'p1', 'm1', 'k1', 'Ani', '123', 'XII RPL 1', 'RPL', 'g1', 't1']);
  assert.equal(m.buku_jurnal, 'Sudah');
  assert.equal(m.bpjs, 'Terdaftar');
  assert.equal(m.diperbarui_pada, '2026-12-02T01:00:00Z');
  assert.equal(B.murid(Object.assign({}, penempatan, { murid: { id: 'm1', nama: 'Ani', jurusan: 'TKR' } })).prodi, 'TKR');
});

test('muridTanpaPembimbing: id = id murid, tanpa penempatan dan kolom kontrol null', () => {
  const m = B.muridTanpaPembimbing({ murid_id: 'm2', kelas_id: 'k1', murid: { id: 'm2', nama: 'Budi' }, kelas: penempatan.kelas });
  assert.deepEqual([m.id, m.murid_id, m.penempatan_id, m.pembimbing_id, m.tempat_id], ['m2', 'm2', null, null, null]);
  for (const k of B.KOLOM_KONTROL) assert.equal(m[k], null, k);
  assert.equal(m.kelas, 'XII RPL 1');
});

test('kunjungan dan kejadian: penempatan_id/guru_id menjadi siswa_id/pembimbing_id', () => {
  const k = B.kunjungan({ id: 'v1', penempatan_id: 'p1', guru_id: 'g1', tanggal: '2026-12-01', jenis: 'monitoring' });
  assert.deepEqual(k, { id: 'v1', siswa_id: 'p1', pembimbing_id: 'g1', tanggal: '2026-12-01', jenis: 'monitoring' });
  assert.equal(B.kejadian({ id: 'j1', penempatan_id: 'p2', guru_id: 'g2' }).siswa_id, 'p2');
});

test('kunjunganKeDb / kejadianKeDb: kebalikan, kunci tak dikenal dibuang', () => {
  assert.deepEqual(B.kunjunganKeDb({ siswa_id: 'p1', pembimbing_id: 'g1', asing: 1 }), { penempatan_id: 'p1', guru_id: 'g1' });
  assert.deepEqual(B.kunjunganKeDb({ tanggal: '2026-12-01', sikap: 3, bukti_path: 'u/x.jpg' }), { tanggal: '2026-12-01', sikap: 3, bukti_path: 'u/x.jpg' });
  assert.deepEqual(B.kejadianKeDb({ siswa_id: 'p1', kejadian: 'x', butuh_bantuan: true, jenis: 'x' }), { penempatan_id: 'p1', kejadian: 'x', butuh_bantuan: true });
});

test('barisRpc: nama kolom lama untuk progres dan tabel kontrol', () => {
  const b = B.barisRpc({ id: 'p1', nama: 'Ani', kelas: 'XII RPL 1', jurusan: 'RPL', guru_id: 'g1', guru_nama: 'Bu A', hubungan: 'walas' });
  assert.deepEqual([b.prodi, b.pembimbing_id, b.pembimbing_nama, b.hubungan], ['RPL', 'g1', 'Bu A', 'walas']);
  assert.equal('guru_id' in b, false);
});

test('periodePerKelas: per kelas, maks bawaan 10 atau dari teks, jadwal monitoring sendiri', () => {
  const peta = B.periodePerKelas(
    [{ kelas_id: 'a', mulai: '2026-11-01', selesai: '2027-05-01', pengaturan: {} },
     { kelas_id: 'b', mulai: null, selesai: null, pengaturan: { maks_kunjungan: '6', jadwal_penerjunan_mulai: '2026-11-05', jadwal_penerjunan_selesai: '2026-11-09', jadwal_penarikan_mulai: '' } }],
    [{ kelas_id: 'b', urutan: 2, mulai: '2027-02-01', selesai: '2027-02-05' }, { kelas_id: 'b', urutan: 1, mulai: '2027-01-01', selesai: '2027-01-05' }]);
  assert.equal(peta.a.maks_kunjungan, 10);
  assert.deepEqual(peta.a.jadwal_monitoring, []);
  assert.equal(peta.b.maks_kunjungan, 6);
  assert.equal(peta.b.jadwal_penerjunan_mulai, '2026-11-05');
  assert.equal(peta.b.jadwal_penarikan_mulai, null);
  assert.deepEqual(peta.b.jadwal_monitoring.map((j) => j.urutan), [1, 2]);
});

test('periodeUmum: periode yang paling banyak dipakai; kosong = null', () => {
  assert.deepEqual(B.periodePerKelas([], []), {});
  assert.equal(B.periodeUmum({}), null);
  const baris = (id, m) => ({ kelas_id: id, mulai: '2026-11-01', selesai: '2027-05-01', pengaturan: { maks_kunjungan: m } });
  assert.equal(B.periodeUmum(B.periodePerKelas([baris('a', 6), baris('b', 8), baris('c', 8)], [])).maks_kunjungan, 8);
});
