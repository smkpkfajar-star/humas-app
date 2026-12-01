'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../assets/js/pkl-progres.js');
const S = require('../assets/js/pkl-saring.js');

const m = (id, nama, kelas, hubungan, o) => Object.assign({
  id, nama, kelas, hubungan, pembimbing_id: 'g1', pembimbing_nama: 'Bu Sumirah', tempat_nama: 'CV Maju',
  penerjunan_tgl: null, monitoring_jumlah: 0, monitoring_terakhir: null, monitoring_maks: 8, penarikan_tgl: null
}, o || {});
const daftar = [
  m('s1', 'Andi', 'XII RPL 1', 'bimbingan', { penerjunan_tgl: '2026-11-23', monitoring_jumlah: 2, monitoring_terakhir: '2026-12-10' }),
  m('s2', 'Citra', 'XII RPL 2', 'walas', { pembimbing_id: 'g2', pembimbing_nama: 'Pak Budi', tempat_nama: null }),
  m('s3', 'Dewi', 'XII RPL 2', 'bimbingan+walas', { penerjunan_tgl: '2026-11-23', penarikan_tgl: '2027-05-20', monitoring_jumlah: 8 }),
  m('s4', 'Eko', 'XII RPL 10', 'walas', { pembimbing_id: 'g2', pembimbing_nama: 'Pak Budi', monitoring_jumlah: 1 })
];
const ids = (o) => P.saring(daftar, o).map((b) => b.id);

test('tahap: ditarik > monitoring > belum', () => {
  assert.equal(P.tahap(daftar[0]), 'monitoring');
  assert.equal(P.tahap(daftar[1]), 'belum');
  assert.equal(P.tahap(daftar[2]), 'selesai');
  assert.equal(P.tahap(null), 'belum');
});

test('tahap: sudah dimonitor tanpa catatan penerjunan tetap dianggap monitoring', () => {
  assert.equal(P.tahap(daftar[3]), 'monitoring');
  assert.equal(P.tahap({ penarikan_tgl: '2027-01-01' }), 'selesai');
  assert.equal(P.tahap({ monitoring_jumlah: '0' }), 'belum');
});

test('saring tanpa syarat = semua; kata = teks biasa', () => {
  assert.deepEqual(ids({}), ['s1', 's2', 's3', 's4']);
  assert.deepEqual(ids({ kata: 'budi' }), ['s2', 's4']);
  assert.deepEqual(ids({ kata: 'maju' }), ['s1', 's3', 's4']);
  assert.deepEqual(ids({ kata: '.*' }), []);
});

test('saring kelas persis, pembimbing, dan tahap', () => {
  assert.deepEqual(ids({ kelas: 'XII RPL 1' }), ['s1']);
  assert.deepEqual(ids({ pembimbing: 'g2' }), ['s2', 's4']);
  assert.deepEqual(ids({ tahap: 'belum' }), ['s2']);
  assert.deepEqual(ids({ tahap: 'monitoring' }), ['s1', 's4']);
  assert.deepEqual(ids({ tahap: 'selesai' }), ['s3']);
});

test('saring scope: bimbingan saya vs kelas saya (yang keduanya masuk di keduanya)', () => {
  assert.deepEqual(ids({ scope: 'bimbingan' }), ['s1', 's3']);
  assert.deepEqual(ids({ scope: 'walas' }), ['s2', 's3', 's4']);
  assert.deepEqual(ids({ scope: 'walas', tahap: 'selesai' }), ['s3']);
});

test('hitungTahap dan adaSaring', () => {
  assert.deepEqual(P.hitungTahap(daftar), { belum: 1, monitoring: 2, selesai: 1 });
  assert.deepEqual(P.hitungTahap([]), { belum: 0, monitoring: 0, selesai: 0 });
  assert.equal(P.adaSaring({}), false);
  assert.equal(P.adaSaring({ kata: '  ' }), false);
  assert.equal(P.adaSaring({ scope: 'walas' }), true);
  assert.equal(P.adaSaring({ tahap: 'belum' }), true);
});

test('kelasWalas: hanya kelas yang diwalasi, unik, urut alami', () => {
  assert.deepEqual(P.kelasWalas(daftar), ['XII RPL 2', 'XII RPL 10']);
  assert.deepEqual(P.kelasWalas([daftar[0]]), []);
});

test('label hubungan; hubungan tak dikenal atau admin = kosong', () => {
  assert.equal(P.labelHubungan('bimbingan'), 'Pembimbing');
  assert.equal(P.labelHubungan('walas'), 'Wali kelas');
  assert.equal(P.labelHubungan('bimbingan+walas'), 'Pembimbing & wali kelas');
  assert.equal(P.labelHubungan('semua'), '');
  assert.equal(P.labelHubungan('constructor'), '');
  assert.equal(P.labelHubungan(undefined), '');
});

test('ringkasMonitoring: "n dari maks" + tanggal terakhir bila ada', () => {
  assert.equal(P.ringkasMonitoring(daftar[0]), '2 dari 8 · terakhir 10/12/2026');
  assert.equal(P.ringkasMonitoring(daftar[1]), '0 dari 8');
  assert.equal(P.ringkasMonitoring({ monitoring_jumlah: 3 }), '3');
});

test('penolong bersama: opsiKelas, opsiPembimbing, cocokKata, tglId', () => {
  assert.deepEqual(S.opsiKelas([{ kelas: 'B 10' }, { kelas: 'B 2' }, { kelas: '' }, { kelas: 'B 2' }]), ['B 2', 'B 10']);
  assert.deepEqual(S.opsiPembimbing([{ pembimbing_id: 'g2', pembimbing_nama: 'Zed' }, { pembimbing_id: 'g1', pembimbing_nama: 'Ana' }, { pembimbing_id: 'g1', pembimbing_nama: 'Ana' }, {}]),
    [{ id: 'g1', nama: 'Ana' }, { id: 'g2', nama: 'Zed' }]);
  assert.equal(S.cocokKata('  ', ['x']), true);
  assert.equal(S.cocokKata('AB', ['xaby']), true);
  assert.equal(S.cocokKata('.', ['abc']), false);
  assert.equal(S.cocokKata('a', [null, undefined]), false);
  assert.equal(S.tglId('2026-11-23'), '23/11/2026');
  assert.equal(S.tglId('rusak'), '');
});

test('normKelas: huruf kecil, spasi ujung dibuang, spasi ganda menjadi satu', () => {
  assert.equal(S.normKelas(' XII  RPL   1 '), 'xii rpl 1');
  assert.equal(S.normKelas('XII RPL 1'), S.normKelas('xii rpl 1'));
  assert.notEqual(S.normKelas('XII RPL 1'), S.normKelas('XII RPL 10'));
  assert.equal(S.normKelas(null), '');
  assert.equal(S.normKelas('\tXII RPL 1'), 'xii rpl 1');
});

/* ---------- isi PDF progres ---------- */
const PG = require('../assets/js/pkl-progres.js');
const spPdf = (rows, o) => PG.spesifikasiPdf(rows, Object.assign({ sebagai: 'bimbingan', jumlahSemua: rows.length, pembimbing: 'Bu Sumirah', syarat: '', kelasWali: [] }, o || {}));

test('PDF progres: baris diurut kelas lalu nama; kolom dan teks sama dengan layar', () => {
  const sp = spPdf(daftar);
  assert.deepEqual(sp.kepala, ['Nama', 'Kelas', 'Pembimbing', 'Tempat PKL', 'Penerjunan', 'Monitoring', 'Penarikan', 'Tahap']);
  assert.deepEqual(sp.baris.map((b) => b[0]), ['Andi', 'Citra', 'Dewi', 'Eko'], 'XII RPL 1, XII RPL 2 (Citra, Dewi), XII RPL 10 (urut alami)');
  const andi = sp.baris.find((b) => b[0] === 'Andi');
  assert.deepEqual(andi, ['Andi', 'XII RPL 1', 'Bu Sumirah', 'CV Maju', '23/11/2026', '2 dari 8 · terakhir 10/12/2026', 'Belum', 'Sedang monitoring']);
  const dewi = sp.baris.find((b) => b[0] === 'Dewi');
  assert.deepEqual(dewi.slice(4), ['23/11/2026', '8 dari 8', '20/05/2027', 'Sudah ditarik']);
});

test('PDF progres: murid tanpa kunjungan "Belum" di semua tahap; kartu menghitung tahap', () => {
  const sp = spPdf([m('z', 'XII A', 'bimbingan')]);
  assert.deepEqual(sp.baris[0].slice(4), ['Belum', 'Belum (0 dari 8)', 'Belum', 'Belum diterjunkan']);
  assert.deepEqual(spPdf(daftar).kartu, [['Murid', 4], ['Belum diterjunkan', 1, true], ['Sedang monitoring', 2], ['Sudah ditarik', 1]]);
});

test('PDF progres: id, judul, dan keterangan menurut tampilan (bimbingan, kelas, admin)', () => {
  assert.deepEqual([spPdf(daftar).id, spPdf(daftar).judul], ['progres-bimbingan', 'Progres PKL Murid Bimbingan']);
  const wali = spPdf(daftar, { sebagai: 'walas', kelasWali: ['XII RPL 2', 'XII RPL 10'], syarat: 'kelas XII RPL 2' });
  assert.deepEqual([wali.id, wali.judul], ['progres-kelas', 'Progres PKL Kelas yang Diwalasi']);
  assert.ok(wali.info.includes('Wali kelas: XII RPL 2, XII RPL 10'));
  assert.ok(wali.info.includes('Penyaring: kelas XII RPL 2'));
  const adm = spPdf(daftar, { sebagai: '', pembimbing: '' });
  assert.deepEqual([adm.id, adm.judul], ['progres-semua', 'Progres PKL Seluruh Murid']);
  assert.ok(!adm.info.some((x) => /^Pembimbing:/.test(x)));
  assert.ok(spPdf(daftar, { jumlahSemua: 9 }).info.includes('Menampilkan 4 dari 9 murid.'));
});

test('PDF progres: tidak mengubah daftar asli; tanpa baris -> pesan kosong', () => {
  const salinan = daftar.map((x) => x.id);
  spPdf(daftar);
  assert.deepEqual(daftar.map((x) => x.id), salinan);
  assert.match(spPdf([]).kosong, /Tidak ada murid/);
  assert.equal(PG.spesifikasiPdf(undefined, { jumlahSemua: 0 }).baris.length, 0);
});
