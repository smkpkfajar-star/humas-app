'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../assets/js/pkl-monitor.js');

const baik = { tanggal: '2026-08-01', kehadiran: 'hadir', sikap: 4, kesesuaian: 4, tindak_lanjut: '' };

test('labelSkala memetakan 1-4 dan menolak di luar itu', () => {
  assert.equal(M.labelSkala(1), 'Kurang');
  assert.equal(M.labelSkala(3), 'Baik');
  assert.equal(M.labelSkala(4), 'Sangat baik');
  assert.equal(M.labelSkala(5), '');
  assert.equal(M.labelSkala(0), '');
});

test('KEHADIRAN berurutan hadir, izin, sakit, alpha', () => {
  assert.deepEqual(M.KEHADIRAN.map((k) => k.nilai), ['hadir', 'izin', 'sakit', 'alpha']);
});

test('perluPerhatian kosong untuk kunjungan baik dan untuk null', () => {
  assert.deepEqual(M.perluPerhatian(baik), []);
  assert.deepEqual(M.perluPerhatian(null), []);
});

test('perluPerhatian menyebut alasan: sikap, kesesuaian, kehadiran, tindak lanjut', () => {
  assert.equal(M.perluPerhatian({ ...baik, sikap: 2 }).length, 1);
  assert.match(M.perluPerhatian({ ...baik, sikap: 2 })[0], /sikap/i);
  assert.match(M.perluPerhatian({ ...baik, kesesuaian: 1 })[0], /kesesuaian/i);
  assert.match(M.perluPerhatian({ ...baik, kehadiran: 'alpha' })[0], /hadir/i);
  assert.match(M.perluPerhatian({ ...baik, tindak_lanjut: 'Hubungi DUDI' })[0], /tindak lanjut/i);
  assert.equal(M.perluPerhatian({ ...baik, sikap: 1, kesesuaian: 1, kehadiran: 'sakit', tindak_lanjut: 'x' }).length, 4);
});

test('perluPerhatian: tindak lanjut hanya spasi tidak dihitung', () => {
  assert.deepEqual(M.perluPerhatian({ ...baik, tindak_lanjut: '   ' }), []);
});

test('ringkasDaftar kosong tidak menghasilkan NaN', () => {
  assert.deepEqual(M.ringkasDaftar([]), { total: 0, sudah: 0, belum: 0, perhatian: 0 });
});

test('ringkasDaftar memakai kunjungan TERBARU untuk perhatian', () => {
  const items = [
    { kunjungan: [] },
    { kunjungan: [baik] },
    { kunjungan: [baik, { ...baik, tanggal: '2026-09-01', sikap: 1 }] },
    { kunjungan: [{ ...baik, tanggal: '2026-07-01', sikap: 1 }, { ...baik, tanggal: '2026-09-01' }] }
  ];
  assert.deepEqual(M.ringkasDaftar(items), { total: 4, sudah: 3, belum: 1, perhatian: 1 });
});

const sah = { tanggal: '2026-08-01', kehadiran: 'hadir', sikap: '3', kesesuaian: 4, catatan: '  Baik  ', tindak_lanjut: '' };

test('validasiKunjungan menerima input sah dan membersihkannya', () => {
  const r = M.validasiKunjungan(sah, '2026-08-01');
  assert.equal(r.ok, true);
  assert.deepEqual(r.galat, {});
  assert.equal(r.nilai.sikap, 3);
  assert.equal(r.nilai.catatan, 'Baik');
});

test('validasiKunjungan menolak tanggal masa depan, kosong, dan tak valid', () => {
  assert.ok(M.validasiKunjungan({ ...sah, tanggal: '2026-08-02' }, '2026-08-01').galat.tanggal);
  assert.ok(M.validasiKunjungan({ ...sah, tanggal: '' }, '2026-08-01').galat.tanggal);
  assert.ok(M.validasiKunjungan({ ...sah, tanggal: '2026-13-45' }, '2026-08-01').galat.tanggal);
});

test('validasiKunjungan menolak skala dan kehadiran tidak sah', () => {
  for (const x of [5, 0, 'x', '', 2.5, null]) {
    assert.ok(M.validasiKunjungan({ ...sah, sikap: x }, '2026-08-01').galat.sikap, 'sikap ' + x);
    assert.ok(M.validasiKunjungan({ ...sah, kesesuaian: x }, '2026-08-01').galat.kesesuaian, 'kesesuaian ' + x);
  }
  assert.ok(M.validasiKunjungan({ ...sah, kehadiran: 'bolos' }, '2026-08-01').galat.kehadiran);
});

test('validasiKunjungan menolak teks terlalu panjang', () => {
  assert.ok(M.validasiKunjungan({ ...sah, catatan: 'x'.repeat(4001) }, '2026-08-01').galat.catatan);
  assert.ok(M.validasiKunjungan({ ...sah, tindak_lanjut: 'x'.repeat(2001) }, '2026-08-01').galat.tindak_lanjut);
  assert.equal(M.validasiKunjungan({ ...sah, catatan: 'x'.repeat(4000) }, '2026-08-01').ok, true);
});
