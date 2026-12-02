'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../../src/assets/js/pkl/monitor.js');
const R = require('../../src/assets/js/pkl/rute.js');

const BAWAAN = { mulai: '2026-11-23', selesai: '2027-05-23', maks: 10, jadwal: {} };
const HARI = '2026-12-31';
const kj = (jenis, tanggal) => ({ id: jenis + tanggal, jenis, tanggal });
const item = (id, kunjungan) => ({ murid: { id, nama: id, kelas: 'XII RPL 1' }, tempat: { id: 't', nama: 'T' }, kunjungan });
const grup = (nama, items) => ({ kunci: nama, tempat: { id: nama, nama }, items, sudah: 0, belum: 0, terakhir: items.map((i) => (i.kunjungan[0] || {}).tanggal).filter(Boolean).sort().pop() || '' });
const terbaru = (kunjungan) => kunjungan.map((k) => k.tanggal).sort().pop() || '';
const grupDari = (nama, items) => Object.assign(grup(nama, items), { terakhir: items.map((i) => terbaru(i.kunjungan)).sort().pop() || '' });

test('statusTempat: terlambat > belum diterjunkan > belum pernah > aman > selesai', () => {
  M.aturPeriode(BAWAAN);
  const telat = R.statusTempat(grupDari('A', [item('a', [kj('penerjunan', '2026-11-23'), kj('monitoring', '2026-11-25')])]), HARI);
  assert.equal(telat.tingkat, 'bahaya');
  assert.match(telat.teks, /Terlambat 36 hari/);
  assert.equal(R.statusTempat(grupDari('B', [item('b', [])]), HARI).tingkat, 'waspada');
  const aman = R.statusTempat(grupDari('C', [item('c', [kj('penerjunan', '2026-11-23'), kj('monitoring', '2026-12-15')])]), HARI);
  assert.equal(aman.tingkat, 'aman');
  assert.match(aman.teks, /terakhir 16 hari lalu/);
  const selesai = R.statusTempat(grupDari('D', [item('d', [kj('penerjunan', '2026-11-23'), kj('penarikan', '2026-12-10')])]), HARI);
  assert.equal(selesai.tingkat, 'selesai');
});

test('susunRute: yang paling mendesak di atas, selesai dihitung terpisah', () => {
  M.aturPeriode(BAWAAN);
  const g = [
    grupDari('Aman', [item('c', [kj('penerjunan', '2026-11-23'), kj('monitoring', '2026-12-15')])]),
    grupDari('Telat', [item('a', [kj('penerjunan', '2026-11-23'), kj('monitoring', '2026-11-25')])]),
    grupDari('Baru', [item('b', [])]),
    grupDari('Beres', [item('d', [kj('penerjunan', '2026-11-23'), kj('penarikan', '2026-12-10')])])
  ];
  const r = R.susunRute(g, HARI);
  assert.deepEqual(r.rute.map((x) => x.g.kunci), ['Telat', 'Baru', 'Aman']);
  assert.equal(r.selesai, 1);
  assert.equal(r.tunggu.length, 0);
});

test('susunRute: tempat yang jadwalnya belum terbuka masuk daftar tunggu, bukan rute', () => {
  M.aturPeriode({ ...BAWAAN, jadwal: { penerjunan: { mulai: '2027-01-05', selesai: '2027-01-10' }, monitoring: { 1: { mulai: '2027-01-12', selesai: '2027-01-20' } }, penarikan: { mulai: '2027-05-10', selesai: '2027-05-23' } } });
  const r = R.susunRute([grupDari('Baru', [item('b', [])])], HARI);
  assert.equal(r.rute.length, 0);
  assert.equal(r.tunggu.length, 1);
  M.aturPeriode(BAWAAN);
});

test('statusMurid dan ringkasKelasWarna: warna per murid kelas', () => {
  const b = (o) => Object.assign({ nama: 'X', kelas: 'XII RPL 1', penerjunan_tgl: null, monitoring_jumlah: 0, monitoring_terakhir: null, monitoring_maks: 8, penarikan_tgl: null }, o);
  assert.equal(R.statusMurid(b({}), HARI).tingkat, 'waspada');
  assert.equal(R.statusMurid(b({ penerjunan_tgl: '2026-11-23', monitoring_jumlah: 1, monitoring_terakhir: '2026-11-25' }), HARI).tingkat, 'bahaya');
  assert.equal(R.statusMurid(b({ penerjunan_tgl: '2026-11-23', monitoring_jumlah: 2, monitoring_terakhir: '2026-12-15' }), HARI).tingkat, 'aman');
  assert.match(R.statusMurid(b({ penarikan_tgl: '2026-12-10' }), HARI).teks, /Sudah ditarik 10\/12/);
  const norm = (k) => String(k || '').toLowerCase().replace(/\s+/g, '');
  const rk = R.ringkasKelasWarna([b({ nama: 'Z' }), b({ nama: 'A', penerjunan_tgl: '2026-11-23', monitoring_jumlah: 1, monitoring_terakhir: '2026-11-25' }), b({ nama: 'M', kelas: 'XII DKV 1' })], norm('XII RPL 1'), norm, HARI);
  assert.deepEqual(rk.murid.map((m) => m.b.nama), ['A', 'Z']);
  assert.deepEqual(rk.hitung, { bahaya: 1, waspada: 1, aman: 0 });
});
