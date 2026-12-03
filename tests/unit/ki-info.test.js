'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('../../src/assets/js/ki/info.js');

const SAH = { tujuan: ' Bali ', tanggal_berangkat: '2027-02-08', tanggal_pulang: '2027-02-11', jam_kumpul: '05:30', tempat_kumpul: 'Halaman sekolah', barang_bawaan: 'Seragam\nObat pribadi', pengumuman: '' };

test('validasi: isian dirapikan; semua boleh dikosongkan; tanggal kosong menjadi null', () => {
  const h = I.validasi(SAH);
  assert.equal(h.ok, true);
  assert.equal(h.nilai.tujuan, 'Bali');
  const k = I.validasi({});
  assert.equal(k.ok, true);
  assert.equal(k.nilai.tanggal_berangkat, null);
  assert.equal(k.nilai.tanggal_pulang, null);
  assert.equal(k.nilai.jam_kumpul, '');
});

test('validasi: tanggal pulang tidak boleh sebelum berangkat; jam dan panjang diperiksa', () => {
  assert.ok(I.validasi(Object.assign({}, SAH, { tanggal_pulang: '2027-02-07' })).galat.tanggal_pulang);
  assert.ok(I.validasi(Object.assign({}, SAH, { jam_kumpul: '25:00' })).galat.jam_kumpul);
  assert.ok(I.validasi(Object.assign({}, SAH, { tujuan: 'x'.repeat(201) })).galat.tujuan);
  assert.ok(I.validasi(Object.assign({}, SAH, { pengumuman: 'x'.repeat(2001) })).galat.pengumuman);
  assert.equal(I.validasi(Object.assign({}, SAH, { jam_kumpul: '05:30:00' })).nilai.jam_kumpul, '05:30');
});

test('rincian: hanya yang terisi, tanggal dalam bahasa Indonesia', () => {
  const r = I.rincian({ tujuan: 'Bali', tanggal_berangkat: '2027-02-08', jam_kumpul: '05:30', tempat_kumpul: '', barang_bawaan: '', pengumuman: '' });
  assert.deepEqual(r.map((x) => x[0]), ['Tujuan', 'Berangkat', 'Jam berkumpul']);
  assert.match(r[1][1], /Senin.*8 Februari 2027/);
  assert.match(r[2][1], /05\.30 WIB/);
  assert.deepEqual(I.rincian(null), []);
});

function klien({ info = null, galat = null, tahun = { id: 't1' } } = {}) {
  const c = { upsert: [] };
  c.klien = { from: (t) => {
    const q = { select: () => q, eq: () => q, maybeSingle: () => q,
      upsert: (v, o) => { c.upsert.push([t, v, o]); return q; },
      then: (ok, no) => Promise.resolve(t === 'tahun_ajaran' ? { data: tahun, error: null } : { data: info, error: galat }).then(ok, no) };
    return q;
  } };
  return c;
}

test('muat: info tahun ajaran aktif; ditandai bila SQL 08 belum dipasang', async () => {
  assert.deepEqual(await I.muat(klien({ info: { tujuan: 'Bali' } }).klien), { terpasang: true, info: { tujuan: 'Bali' } });
  assert.deepEqual(await I.muat(klien().klien), { terpasang: true, info: null });
  assert.deepEqual(await I.muat(klien({ galat: { code: 'PGRST205' } }).klien), { terpasang: false, info: null });
  await assert.rejects(I.muat(klien({ galat: { code: 'XX000', message: 'rusak' } }).klien));
});

test('simpan: satu baris per tahun ajaran aktif; tanpa tahun aktif ditolak', async () => {
  const c = klien();
  await I.simpan(c.klien, { tujuan: 'Bali' });
  assert.deepEqual(c.upsert, [['ki_info', { tujuan: 'Bali', tahun_ajaran_id: 't1' }, { onConflict: 'tahun_ajaran_id' }]]);
  await assert.rejects(I.simpan(klien({ tahun: null }).klien, {}), (e) => e.untukPengguna && /tahun ajaran/i.test(e.message));
});
