'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../../src/assets/js/pkl/monitor.js');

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

/* ---------- pengelompokan per tempat PKL ---------- */
const murid = (id, tempatId) => ({ murid: { id, tempat_id: tempatId }, tempat: tempatId ? { id: tempatId, nama: 'T-' + tempatId } : null });
const dgn = (it, tanggal) => Object.assign({}, it, { kunjungan: tanggal ? [{ tanggal }] : [] });

test('kelompokTempat mengelompokkan murid per tempat dan menghitung sudah/belum', () => {
  const g = M.kelompokTempat([
    dgn(murid('a', 'x'), '2026-08-01'), dgn(murid('b', 'x'), null), dgn(murid('c', 'y'), '2026-08-05')
  ]);
  const x = g.find((k) => k.kunci === 'x');
  assert.equal(x.items.length, 2);
  assert.equal(x.sudah, 1);
  assert.equal(x.belum, 1);
  assert.equal(x.terakhir, '2026-08-01');
});
test('kelompokTempat mendahulukan tempat yang masih punya murid belum dikunjungi', () => {
  const g = M.kelompokTempat([
    dgn(murid('a', 'aaa'), '2026-08-01'), dgn(murid('b', 'bbb'), null)
  ]);
  assert.deepEqual(g.map((k) => k.kunci), ['bbb', 'aaa']);
});
test('kelompokTempat menaruh murid tanpa tempat di paling akhir', () => {
  const g = M.kelompokTempat([dgn(murid('a', null), null), dgn(murid('b', 'zzz'), '2026-08-01')]);
  assert.deepEqual(g.map((k) => k.kunci), ['zzz', '']);
});
test('kelompokTempat: kunjungan terakhir diambil dari tanggal terbesar', () => {
  const it = murid('a', 'x');
  it.kunjungan = [{ tanggal: '2026-08-01' }, { tanggal: '2026-09-10' }];
  assert.equal(M.kelompokTempat([it])[0].terakhir, '2026-09-10');
});
test('kelompokTempat pada daftar kosong mengembalikan []', () => {
  assert.deepEqual(M.kelompokTempat([]), []);
  assert.deepEqual(M.kelompokTempat(null), []);
});

/* ---------- kuota 10 kunjungan: penerjunan, monitoring, penarikan ---------- */
const kj = (jenis, tanggal, id) => ({ id: id || jenis + tanggal, jenis, tanggal });
const bawaan = { mulai: '2026-11-23', selesai: '2027-05-23', maks: 10 };

test('kuota: murid baru punya 10 kunjungan, 8 di antaranya monitoring', () => {
  M.aturPeriode(bawaan);
  const q = M.kuota([]);
  assert.deepEqual([q.terpakai, q.sisa, q.maksMonitoring, q.sisaMonitoring, q.penuh], [0, 10, 8, 8, false]);
});
test('kuota menghitung jenis; kunjungan tanpa jenis dianggap monitoring', () => {
  const q = M.kuota([kj('penerjunan', '2026-11-23'), { id: 'x', tanggal: '2026-12-01' }, kj('monitoring', '2026-12-10')]);
  assert.deepEqual([q.terpakai, q.monitoring, q.penerjunan, q.penarikan, q.sisa], [3, 2, true, false, 7]);
});
test('jenisAwal: penerjunan dulu, lalu monitoring, lalu penarikan, kosong bila penuh', () => {
  assert.equal(M.jenisAwal([]), 'penerjunan');
  assert.equal(M.jenisAwal([kj('penerjunan', '2026-11-23')]), 'monitoring');
  const penuhMonitoring = [kj('penerjunan', '2026-11-23')].concat(Array.from({ length: 8 }, (_, i) => kj('monitoring', '2026-12-0' + (i + 1), 'm' + i)));
  assert.equal(M.jenisAwal(penuhMonitoring), 'penarikan');
  assert.equal(M.jenisAwal(penuhMonitoring.concat(kj('penarikan', '2027-05-01'))), '');
});
test('alasanTidakBisa: penerjunan dan penarikan masing-masing sekali, monitoring maksimal 8', () => {
  const ada = [kj('penerjunan', '2026-11-23'), kj('penarikan', '2027-05-01')];
  assert.match(M.alasanTidakBisa(ada, 'penerjunan'), /sudah dicatat/);
  assert.match(M.alasanTidakBisa(ada, 'penarikan'), /sudah dicatat/);
  assert.equal(M.alasanTidakBisa(ada, 'monitoring'), '');
  const delapan = Array.from({ length: 8 }, (_, i) => kj('monitoring', '2026-12-0' + (i + 1), 'm' + i));
  assert.match(M.alasanTidakBisa(delapan, 'monitoring'), /monitoring penuh/);
  assert.equal(M.alasanTidakBisa(delapan, 'penerjunan'), '');
});
test('alasanTidakBisa: kuota total 10 penuh menutup semua jenis; mengubah satu kunjungan tidak menghitung dirinya', () => {
  const sepuluh = [kj('penerjunan', '2026-11-23'), kj('penarikan', '2027-05-01')].concat(Array.from({ length: 8 }, (_, i) => kj('monitoring', '2026-12-0' + (i + 1), 'm' + i)));
  assert.match(M.alasanTidakBisa(sepuluh, 'monitoring'), /sudah penuh/);
  assert.equal(M.alasanTidakBisa(sepuluh, 'monitoring', 'm3'), '');
});
test('aturPeriode mengubah batas kuota; nilai tidak sah diabaikan', () => {
  M.aturPeriode({ mulai: '2026-11-23', selesai: '2027-04-02', maks: 6 });
  assert.equal(M.kuota([]).maksMonitoring, 4);
  M.aturPeriode({ mulai: 'bukan', selesai: '2027-13-40', maks: 1 });
  assert.deepEqual(M.ambilPeriode(), { mulai: '2026-11-23', selesai: '2027-04-02', maks: 6 });
  M.aturPeriode(bawaan);
});
test('validasiKunjungan dengan aturan: tanggal harus dalam masa PKL', () => {
  M.aturPeriode(bawaan);
  const dasar = { tanggal: '2026-12-01', jenis: 'monitoring', kehadiran: 'hadir', sikap: 3, kesesuaian: 3 };
  assert.equal(M.validasiKunjungan(dasar, '2027-01-01', { kunjungan: [] }).ok, true);
  assert.match(M.validasiKunjungan({ ...dasar, tanggal: '2026-11-01' }, '2027-01-01', { kunjungan: [] }).galat.tanggal, /sebelum masa PKL/);
  assert.match(M.validasiKunjungan({ ...dasar, tanggal: '2027-06-01' }, '2027-07-01', { kunjungan: [] }).galat.tanggal, /melewati masa PKL/);
});
test('validasiKunjungan dengan aturan: jenis ditolak bila kuota/jenis sudah dipakai', () => {
  M.aturPeriode(bawaan);
  const dasar = { tanggal: '2026-12-01', kehadiran: 'hadir', sikap: 3, kesesuaian: 3 };
  const r = M.validasiKunjungan({ ...dasar, jenis: 'penerjunan' }, '2027-01-01', { kunjungan: [kj('penerjunan', '2026-11-23')] });
  assert.match(r.galat.jenis, /Penerjunan sudah dicatat/);
  assert.equal(M.validasiKunjungan({ ...dasar, jenis: 'bukan-jenis' }, '2027-01-01').ok, false);
});
test('validasiKunjungan dengan aturan: penerjunan paling awal, penarikan paling akhir', () => {
  M.aturPeriode(bawaan);
  const dasar = { kehadiran: 'hadir', sikap: 3, kesesuaian: 3 };
  const ada = [kj('monitoring', '2026-12-10')];
  assert.match(M.validasiKunjungan({ ...dasar, jenis: 'penerjunan', tanggal: '2026-12-20' }, '2027-01-01', { kunjungan: ada }).galat.tanggal, /paling awal/);
  assert.match(M.validasiKunjungan({ ...dasar, jenis: 'penarikan', tanggal: '2026-12-01' }, '2027-01-01', { kunjungan: ada }).galat.tanggal, /paling akhir/);
  const dgnPenarikan = ada.concat(kj('penarikan', '2027-03-01'));
  assert.match(M.validasiKunjungan({ ...dasar, jenis: 'monitoring', tanggal: '2027-04-01' }, '2027-05-01', { kunjungan: dgnPenarikan }).galat.tanggal, /setelah penarikan/);
});
test('validasiKunjungan menyertakan jenis (bawaan monitoring) di nilai', () => {
  assert.equal(M.validasiKunjungan(sah, '2026-08-01').nilai.jenis, 'monitoring');
});

/* ---------- tugas per tempat (beranda guru) ---------- */
const mur = (id, kunj) => ({ murid: { id, tempat_id: 't' }, tempat: { id: 't', nama: 'T' }, kunjungan: kunj || [] });
const grupDari = (items, nama, terakhir) => ({ kunci: nama, tempat: { id: nama, nama }, items, terakhir: terakhir || '' });

test('statusTempat: tempat baru berikutnya penerjunan', () => {
  M.aturPeriode({ mulai: '2026-11-23', selesai: '2027-05-23', maks: 10 });
  const st = M.statusTempat(grupDari([mur('a'), mur('b')], 'X'));
  assert.deepEqual([st.berikutnya, st.selesai, st.semuaDiterjunkan, st.jumlah], ['penerjunan', false, false, 2]);
  assert.equal(M.labelBerikutnya(st), 'Penerjunan');
});
test('statusTempat: setelah penerjunan berikutnya monitoring dengan nomornya', () => {
  const a = mur('a', [kj('penerjunan', '2026-11-23'), kj('monitoring', '2026-12-05', 'm1')]);
  const b = mur('b', [kj('penerjunan', '2026-11-23'), kj('monitoring', '2026-12-05', 'm2')]);
  const st = M.statusTempat(grupDari([a, b], 'X', '2026-12-05'));
  assert.deepEqual([st.berikutnya, st.nomor, st.semuaDiterjunkan], ['monitoring', 2, true]);
  assert.equal(M.labelBerikutnya(st), 'Monitoring ke-2');
});
test('statusTempat: selesai bila semua murid sudah ditarik atau kuota penuh', () => {
  const tarik = mur('a', [kj('penerjunan', '2026-11-23'), kj('penarikan', '2027-05-01')]);
  const st = M.statusTempat(grupDari([tarik], 'X'));
  assert.equal(st.selesai, true);
  assert.equal(M.labelBerikutnya(st), 'Selesai');
});
test('statusTempat: murid belum ditarik membuat tempat belum selesai', () => {
  const tarik = mur('a', [kj('penerjunan', '2026-11-23'), kj('penarikan', '2027-05-01')]);
  const belum = mur('b', [kj('penerjunan', '2026-11-23')]);
  assert.equal(M.statusTempat(grupDari([tarik, belum], 'X')).selesai, false);
});
test('urutkanTugas: belum diterjunkan dulu, lalu paling lama tak dikunjungi, selesai di akhir', () => {
  const sudahBeres = grupDari([mur('a', [kj('penerjunan', '2026-11-23'), kj('penarikan', '2027-05-01')])], 'Beres', '2027-05-01');
  const lama = grupDari([mur('b', [kj('penerjunan', '2026-11-23')])], 'Lama', '2026-11-23');
  const baru = grupDari([mur('c', [kj('penerjunan', '2026-11-23'), kj('monitoring', '2026-12-20', 'z')])], 'Baru', '2026-12-20');
  const belum = grupDari([mur('d')], 'Belum', '');
  const urut = M.urutkanTugas([sudahBeres, baru, lama, belum]).map((g) => g.kunci);
  assert.deepEqual(urut, ['Belum', 'Lama', 'Baru', 'Beres']);
});

/* ---------- jadwal per jenis kunjungan (diatur superadmin) ---------- */
const JADWAL = { penerjunan: { mulai: '2026-11-23', selesai: '2026-11-30' }, monitoring: { 1: { mulai: '2026-12-07', selesai: '2026-12-20' }, 2: { mulai: '2027-01-04', selesai: '2027-01-31' } }, penarikan: { mulai: '2027-05-10', selesai: '2027-05-23' } };
const masukan = (jenis, tanggal) => ({ tanggal, jenis, kehadiran: 'hadir', sikap: '3', kesesuaian: 4, catatan: '', tindak_lanjut: '' });
const cekTgl = (jenis, tanggal, kunjungan) => M.validasiKunjungan(masukan(jenis, tanggal), '2027-06-30', { kunjungan: kunjungan || [] }).galat.tanggal;
const mon = (tanggal) => ({ id: 'm' + tanggal, jenis: 'monitoring', tanggal });

test('jendela: tanpa jadwal mengikuti masa PKL; monitoring memakai rentang urutannya', () => {
  M.aturPeriode({ ...bawaan, jadwal: {} });
  assert.deepEqual(M.jendela('monitoring', 1), { mulai: '2026-11-23', selesai: '2027-05-23', khusus: false });
  M.aturPeriode({ ...bawaan, jadwal: JADWAL });
  assert.deepEqual(M.jendela('penerjunan'), { mulai: '2026-11-23', selesai: '2026-11-30', khusus: true });
  assert.deepEqual(M.jendela('monitoring', 2), { mulai: '2027-01-04', selesai: '2027-01-31', khusus: true });
  assert.equal(M.jendela('monitoring', 3).khusus, false, 'monitoring ke-3 tak punya jadwal: ikut masa PKL');
  assert.deepEqual(M.jendela('penarikan'), { mulai: '2027-05-10', selesai: '2027-05-23', khusus: true });
  M.aturPeriode({ ...bawaan, jadwal: {} });
});

test('aturPeriode: jadwal tidak sah diabaikan; tanpa kunci jadwal tidak mengubahnya', () => {
  M.aturPeriode({ ...bawaan, jadwal: { penerjunan: { mulai: '2026-12-01', selesai: '2026-11-01' }, penarikan: { mulai: 'x', selesai: 'y' }, monitoring: { 1: { mulai: '2026-12-01' }, x: { mulai: '2026-12-01', selesai: '2026-12-02' } } } });
  assert.deepEqual([M.jendela('penerjunan').khusus, M.jendela('penarikan').khusus, M.jendela('monitoring', 1).khusus], [false, false, false]);
  M.aturPeriode({ ...bawaan, jadwal: JADWAL });
  M.aturPeriode(bawaan);
  assert.equal(M.jendela('penerjunan').khusus, true, 'tanpa kunci jadwal, jadwal lama tetap');
  M.aturPeriode({ ...bawaan, jadwal: null });
  assert.equal(M.jendela('monitoring', 1).khusus, false, 'jadwal null mengosongkan');
});

test('urutanMonitoring: menurut urutan tanggal, mengabaikan kunjungan yang sedang diubah dan jenis lain', () => {
  const ks = [mon('2026-12-10'), { id: 'p', jenis: 'penerjunan', tanggal: '2026-11-24' }, mon('2027-01-10')];
  assert.equal(M.urutanMonitoring(ks, '2027-02-01'), 3);
  assert.equal(M.urutanMonitoring(ks, '2026-12-01'), 1);
  assert.equal(M.urutanMonitoring(ks, '2027-01-10', 'm2027-01-10'), 2, 'kunjungan yang diubah tak dihitung');
  assert.equal(M.urutanMonitoring([], '2027-01-10'), 1);
});

test('validasiKunjungan: tiap monitoring dicek ke jadwalnya sendiri', () => {
  M.aturPeriode({ ...bawaan, jadwal: JADWAL });
  assert.equal(cekTgl('penerjunan', '2026-11-25'), undefined);
  assert.match(cekTgl('penerjunan', '2026-12-02'), /Jadwal penerjunan sudah ditutup 30\/11\/2026/);
  assert.equal(cekTgl('monitoring', '2026-12-10'), undefined, 'monitoring ke-1 dalam jadwal ke-1');
  assert.match(cekTgl('monitoring', '2027-01-10'), /Jadwal monitoring ke-1 sudah ditutup 20\/12\/2026/, 'tanggal jadwal ke-2 tidak berlaku untuk monitoring ke-1');
  assert.equal(cekTgl('monitoring', '2027-01-10', [mon('2026-12-10')]), undefined, 'monitoring ke-2 dalam jadwal ke-2');
  assert.match(cekTgl('monitoring', '2026-12-18', [mon('2026-12-10')]), /ke-2 /);
  assert.match(cekTgl('monitoring', '2027-02-10', [mon('2026-12-10')]), /Jadwal monitoring ke-2 sudah ditutup 31\/01\/2027/);
  assert.equal(cekTgl('monitoring', '2027-03-10', [mon('2026-12-10'), mon('2027-01-10')]), undefined, 'ke-3 tanpa jadwal: bebas dalam masa PKL');
  assert.match(cekTgl('penarikan', '2027-05-01'), /baru dibuka 10\/05\/2027/);
  assert.equal(cekTgl('penarikan', '2027-05-20'), undefined);
  assert.match(cekTgl('penarikan', '2027-05-30'), /masa PKL/, 'masa PKL tetap batas terluar');
  M.aturPeriode({ ...bawaan, jadwal: {} });
});

test('validasiKunjungan: tanpa aturan jadwal tidak diperiksa', () => {
  M.aturPeriode({ ...bawaan, jadwal: { penerjunan: JADWAL.penerjunan } });
  assert.ok(!M.validasiKunjungan(masukan('penerjunan', '2027-03-01'), '2027-06-30').galat.tanggal);
  M.aturPeriode({ ...bawaan, jadwal: {} });
});

test('jadwalAktif: jadwal yang sedang berlangsung, yang berikutnya, dan penamaannya', () => {
  M.aturPeriode({ ...bawaan, jadwal: JADWAL });
  let r = M.jadwalAktif('2026-11-25');
  assert.equal(r.ada, true);
  assert.deepEqual(r.aktif.map(M.namaJadwal), ['Penerjunan']);
  assert.deepEqual([r.berikut.jenis, r.berikut.urutan, r.berikut.mulai], ['monitoring', 1, '2026-12-07']);
  r = M.jadwalAktif('2027-01-10');
  assert.deepEqual(r.aktif.map(M.namaJadwal), ['Monitoring ke-2']);
  assert.equal(r.berikut.jenis, 'penarikan');
  r = M.jadwalAktif('2026-12-01');
  assert.deepEqual(r.aktif, [], 'di antara jadwal: tidak ada yang aktif');
  assert.equal(M.namaJadwal(r.berikut), 'Monitoring ke-1');
  r = M.jadwalAktif('2027-06-01');
  assert.deepEqual([r.aktif.length, r.berikut], [0, null]);
  M.aturPeriode({ ...bawaan, jadwal: {} });
  assert.deepEqual(M.jadwalAktif('2026-12-01'), { ada: false, aktif: [], berikut: null });
});

test('alasanTidakBisa dengan hariIni: jadwal belum dibuka / sudah ditutup menutup jenis itu', () => {
  M.aturPeriode({ ...bawaan, jadwal: JADWAL });
  const kosong = [];
  assert.equal(M.alasanTidakBisa(kosong, 'penerjunan', undefined, '2026-11-25'), '', 'sedang dibuka');
  assert.match(M.alasanTidakBisa(kosong, 'penerjunan', undefined, '2026-12-01'), /sudah ditutup/);
  assert.match(M.alasanTidakBisa(kosong, 'monitoring', undefined, '2026-12-01'), /baru dibuka 07\/12\/2026/);
  assert.match(M.alasanTidakBisa(kosong, 'penarikan', undefined, '2026-12-01'), /baru dibuka/);
  assert.equal(M.alasanTidakBisa(kosong, 'penerjunan', undefined, '2026-12-01') !== '', true);
  assert.equal(M.alasanTidakBisa(kosong, 'penerjunan'), '', 'tanpa hariIni: hanya kuota');
  assert.equal(M.alasanTidakBisa(kosong, 'penerjunan', 'k1', '2026-12-01'), '', 'mengubah kunjungan lama tidak terkena jadwal');
  assert.deepEqual(M.jenisTersedia(kosong, undefined, '2026-12-01'), []);
  assert.equal(M.jenisAwal(kosong, '2026-11-25'), 'penerjunan');
  assert.equal(M.jenisAwal(kosong, '2026-12-01'), '');
  M.aturPeriode({ ...bawaan, jadwal: {} });
  assert.equal(M.alasanTidakBisa(kosong, 'monitoring', undefined, '2026-12-01'), '', 'tanpa jadwal khusus: ikut masa PKL');
  assert.match(M.alasanTidakBisa(kosong, 'monitoring', undefined, '2027-06-01'), /sudah ditutup/);
});

test('statusTempat dengan hariIni: tutup bila tak ada jadwal terbuka untuk murid yang belum beres', () => {
  M.aturPeriode({ ...bawaan, jadwal: JADWAL });
  const g = { items: [{ murid: {}, kunjungan: [] }] };
  assert.equal(M.statusTempat(g, '2026-11-25').tutup, false);
  const st = M.statusTempat(g, '2026-12-01');
  assert.equal(st.tutup, true);
  assert.equal(M.labelBerikutnya(st), 'Belum ada jadwal yang terbuka');
  assert.equal(M.statusTempat(g).tutup, false);
  M.aturPeriode({ ...bawaan, jadwal: {} });
});
