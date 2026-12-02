'use strict';
/* Lapisan data PKL (pkl/data.js) terhadap skema terpadu, dengan klien Supabase tiruan yang merekam kueri. */
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const baca = (f) => fs.readFileSync(path.join(__dirname, '../../src/assets/js/pkl', f), 'utf8');

/** Muat bentuk.js + data.js di "browser" palsu. jawab(kueri) -> data baris untuk kueri itu. */
function muat({ peran = 'guru', uid = 'g1', jawab = () => [] } = {}) {
  const kueri = [];
  const buat = (q) => {
    const b = {};
    for (const m of ['select', 'eq', 'neq', 'in', 'order', 'range', 'limit']) b[m] = (...a) => { q.saring.push([m, ...a]); return b; };
    for (const m of ['insert', 'update', 'delete']) b[m] = (isi) => { q.aksi = m; q.isi = isi; return b; };
    b.maybeSingle = () => { q.satu = true; return b; };
    b.then = (ok, gagal) => {
      let data = jawab(q);
      if (q.satu) data = Array.isArray(data) ? data[0] || null : data;
      return Promise.resolve({ data, error: null }).then(ok, gagal);
    };
    return b;
  };
  const baru = (tabel) => { const q = { tabel, saring: [], aksi: 'select' }; kueri.push(q); return q; };
  const klien = {
    from: (t) => buat(baru(t)),
    rpc: (nama, arg) => { const q = baru('rpc:' + nama); q.isi = arg; return buat(q); },
    auth: { getUser: async () => ({ data: { user: { id: uid } }, error: null }), getSession: async () => ({ data: { session: { user: { id: uid } } } }) }
  };
  const periode = [];
  const root = {
    PKLAuth: { klien: () => klien, profil: async () => ({ id: uid, peran }) },
    PKLMonitor: { aturPeriodeKelas: (p) => periode.push(['kelas', p]), aturPeriode: (p) => periode.push(['umum', p]) },
    PKLKontrol: { aturPeriodeKelas: () => {}, aturPeriode: () => {} }
  };
  root.window = root;
  vm.createContext(root);
  vm.runInContext(baca('bentuk.js'), root);
  vm.runInContext(baca('data.js'), root);
  return { D: root.PKLData, kueri, periode };
}
const ada = (q, metode, kolom, nilai) => q.saring.some((s) => s[0] === metode && s[1] === kolom && (nilai === undefined || s[2] === nilai));
const cari = (kueri, tabel) => kueri.filter((q) => q.tabel === tabel);
const polos = (v) => JSON.parse(JSON.stringify(v));

const AKTIF = 'keanggotaan_kelas.kelas.tahun_ajaran.aktif';
const penempatan = {
  id: 'p1', murid_id: 'm1', kelas_id: 'k1', guru_id: 'g1', tempat_id: 't1', status_pkl: null,
  keanggotaan_kelas: { murid: { id: 'm1', nama: 'Ani', jurusan: 'RPL' }, kelas: { id: 'k1', nama: 'XII RPL 1', jurusan: 'RPL' } }
};
const isiDb = (q) => ({
  pkl_penempatan: [penempatan],
  pkl_tempat: [{ id: 't1', nama: 'Bengkel' }],
  pkl_kunjungan: [{ id: 'v1', penempatan_id: 'p1', guru_id: 'g1', tanggal: '2026-12-01', jenis: 'penerjunan' }],
  pkl_kejadian: [{ id: 'j1', penempatan_id: 'p1', guru_id: 'g1', tanggal: '2026-12-01' }]
}[q.tabel] || []);

test('daftar bimbingan guru: hanya penempatan miliknya, tahun ajaran aktif, bentuk lama', async () => {
  const { D, kueri } = muat({ jawab: isiDb });
  const daftar = polos(await D.daftarSiswaBimbingan());
  const q = cari(kueri, 'pkl_penempatan')[0];
  assert.ok(ada(q, 'eq', 'guru_id', 'g1'), 'wali kelas tidak boleh melihat seluruh kelas sebagai bimbingan');
  assert.ok(ada(q, 'eq', AKTIF, true));
  assert.equal(daftar.length, 1);
  assert.deepEqual([daftar[0].murid.id, daftar[0].murid.nama, daftar[0].murid.kelas, daftar[0].murid.kelas_id, daftar[0].tempat.nama], ['p1', 'Ani', 'XII RPL 1', 'k1', 'Bengkel']);
  assert.equal(daftar[0].kunjungan[0].siswa_id, 'p1');
  assert.equal(daftar[0].kunjungan[0].pembimbing_id, 'g1');
  assert.equal(daftar[0].kejadian[0].siswa_id, 'p1');
});

test('admin: tanpa filter guru', async () => {
  const { D, kueri } = muat({ peran: 'admin', uid: 'a1', jawab: isiDb });
  await D.daftarSiswaBimbingan();
  const q = cari(kueri, 'pkl_penempatan')[0];
  assert.equal(ada(q, 'eq', 'guru_id'), false);
  assert.ok(ada(q, 'eq', AKTIF, true));
});

test('tanpa penempatan (mis. belum ada tahun ajaran aktif): daftar kosong tanpa kueri lanjutan', async () => {
  const { D, kueri } = muat();
  assert.deepEqual(polos(await D.daftarSiswaBimbingan()), []);
  assert.equal(kueri.length, 1);
});

test('simpanKunjungan menyisipkan penempatan_id dan guru_id, mengembalikan bentuk lama', async () => {
  const { D, kueri } = muat({ jawab: (q) => [Object.assign({ id: 'v9' }, q.isi)] });
  const h = await D.simpanKunjungan('p1', { tanggal: '2026-12-02', jenis: 'monitoring', kehadiran: 'hadir', sikap: 3, kesesuaian: 3 });
  const q = cari(kueri, 'pkl_kunjungan')[0];
  assert.equal(q.aksi, 'insert');
  assert.deepEqual([q.isi.penempatan_id, q.isi.guru_id, 'siswa_id' in q.isi], ['p1', 'g1', false]);
  assert.equal(h.siswa_id, 'p1');
});

test('simpanKunjunganBanyak memakai guru per murid bila diberikan (admin)', async () => {
  const { D, kueri } = muat({ peran: 'admin', uid: 'a1', jawab: () => [{ id: 1 }, { id: 2 }] });
  assert.equal(await D.simpanKunjunganBanyak(['p1', 'p2'], { tanggal: '2026-12-02' }, { p1: 'g1', p2: 'g2' }), 2);
  assert.deepEqual(polos(cari(kueri, 'pkl_kunjungan')[0].isi.map((b) => [b.penempatan_id, b.guru_id])), [['p1', 'g1'], ['p2', 'g2']]);
});

test('simpanKontrol memperbarui pkl_penempatan; simpanKejadian menyisipkan pkl_kejadian', async () => {
  const { D, kueri } = muat({ jawab: (q) => q.tabel === 'pkl_penempatan' ? [penempatan] : [Object.assign({ id: 'j9' }, q.isi)] });
  assert.equal((await D.simpanKontrol('p1', { mou: 'Belum' })).id, 'p1');
  assert.equal(cari(kueri, 'pkl_penempatan')[0].aksi, 'update');
  await D.simpanKejadian('p1', { tanggal: '2026-12-02', kejadian: 'x', tindakan: '', butuh_bantuan: false });
  assert.equal(cari(kueri, 'pkl_kejadian')[0].isi.penempatan_id, 'p1');
});

test('muatPeriode: tanpa program_kelas PKL -> null tanpa melempar', async () => {
  const { D, periode } = muat();
  assert.equal(await D.muatPeriode(), null);
  assert.deepEqual(polos(periode[0]), ['kelas', {}]);
});

test('muatPeriode: aturan per kelas diterapkan, ditambah periode umum', async () => {
  const { D, kueri, periode } = muat({ jawab: (q) => q.tabel === 'program_kelas'
    ? [{ kelas_id: 'k1', mulai: '2026-11-01', selesai: '2027-05-01', pengaturan: { maks_kunjungan: 6 } }]
    : [{ kelas_id: 'k1', urutan: 1, mulai: '2027-01-01', selesai: '2027-01-05' }] });
  const p = await D.muatPeriode();
  assert.equal(p.maks_kunjungan, 6);
  assert.equal(periode[0][1].k1.maks_kunjungan, 6);
  assert.equal(periode[1][1].maks, 6);
  assert.deepEqual(polos(periode[1][1].jadwal.monitoring), { 1: { mulai: '2027-01-01', selesai: '2027-01-05' } });
  const q = cari(kueri, 'program_kelas')[0];
  assert.ok(ada(q, 'eq', 'program.kode', 'pkl'));
  assert.ok(ada(q, 'eq', 'kelas.tahun_ajaran.aktif', true));
});

test('progres, tabel kontrol, dan wali kelas membaca fungsi/tabel baru', async () => {
  const { D, kueri } = muat({ jawab: (q) => q.tabel === 'kelas' ? [{ nama: 'XII RPL 1' }] : [{ id: 'p1', guru_id: 'g1', guru_nama: 'Bu A', jurusan: 'RPL' }] });
  assert.equal((await D.progresPkl())[0].pembimbing_nama, 'Bu A');
  assert.equal((await D.tabelKontrol())[0].prodi, 'RPL');
  assert.deepEqual(polos(await D.kelasWalasSaya()), ['XII RPL 1']);
  assert.deepEqual(kueri.map((q) => q.tabel), ['rpc:pkl_progres', 'rpc:pkl_tabel_kontrol', 'kelas']);
  assert.ok(ada(kueri[2], 'eq', 'wali_id', 'g1'));
});

test('alur laporan siswa tidak tersedia di skema terpadu', async () => {
  const { D, kueri } = muat();
  for (const f of ['kirimLaporan', 'punyaPembimbing', 'statusLaporanSaya', 'ambilLaporan', 'tambahCatatan', 'ubahStatus', 'urlBerkas', 'daftarSiswaBimbinganLama']) {
    await assert.rejects(D[f](), /Fitur laporan siswa belum tersedia/, f);
  }
  assert.equal(kueri.length, 0);
});

test('ambilSiswa: satu penempatan berikut teman satu tempat, guru tetap difilter', async () => {
  const teman = Object.assign({}, penempatan, { id: 'p2' });
  const { D, kueri } = muat({ jawab: (q) => {
    if (q.tabel !== 'pkl_penempatan') return isiDb(q);
    return ada(q, 'eq', 'id', 'p1') ? [penempatan] : [teman];
  } });
  const h = polos(await D.ambilSiswa('p1'));
  assert.equal(h.murid.id, 'p1');
  assert.equal(h.tempat.nama, 'Bengkel');
  assert.deepEqual(h.temanSatuTempat.map((t) => [t.id, t.kelas_id]), [['p2', 'k1']]);
  for (const q of cari(kueri, 'pkl_penempatan')) assert.ok(ada(q, 'eq', 'guru_id', 'g1') && ada(q, 'eq', AKTIF, true));
});
