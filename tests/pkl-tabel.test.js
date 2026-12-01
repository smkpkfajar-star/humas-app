'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../assets/js/pkl-tabel.js');
const K = require('../assets/js/pkl-kontrol.js');

const guru1 = { id: 'g1', peran: 'pembimbing' };
const guru2 = { id: 'g2', peran: 'pembimbing' };
const admin = { id: 'a1', peran: 'admin' };

const HARI_INI = '2026-12-20';
const MULAI = '2026-11-23';
const lengkap = { buku_jurnal: 'Sudah', status_pkl: 'Sudah mulai PKL', mou: 'Sudah TTD dan kembali', ba: 'Sudah', bpjs: 'Terdaftar', kendala: null, tindak_lanjut: null };
const tabel = [
  Object.assign({ id: 's1', nama: 'Andi', kelas: 'XII RPL 1', pembimbing_id: 'g1', pembimbing_nama: 'Bu Sumirah', tempat_nama: 'CV Maju' }, lengkap),
  { id: 's2', nama: 'Citra', kelas: 'XII DKV 1', pembimbing_id: 'g1', pembimbing_nama: 'Bu Sumirah', tempat_nama: 'PT Sinar', buku_jurnal: null, status_pkl: null, mou: null, ba: null, bpjs: 'Belum terdaftar', kendala: 'Jarak jauh', tindak_lanjut: null },
  Object.assign({ id: 's3', nama: 'Dewi', kelas: 'XII RPL 10', pembimbing_id: 'g1', pembimbing_nama: 'Bu Sumirah', tempat_nama: null }, lengkap, { kendala: 'Macet', tindak_lanjut: 'Ganti jadwal' }),
  Object.assign({ id: 's4', nama: 'Eko', kelas: 'XII RPL 2', pembimbing_id: 'g2', pembimbing_nama: 'Pak Budi', tempat_nama: 'Bengkel Z' }, lengkap, { ba: 'Belum' }),
  Object.assign({ id: 's5', nama: 'Fani', kelas: 'XII TKR 1', pembimbing_id: 'g2', pembimbing_nama: 'Pak Budi', tempat_nama: null }, lengkap)
];
const progres = [
  { id: 's1', penerjunan_tgl: '2026-11-23', monitoring_jumlah: 2, monitoring_terakhir: '2026-12-10', monitoring_maks: 8, penarikan_tgl: null },
  { id: 's2', penerjunan_tgl: '2026-11-23', monitoring_jumlah: 0, monitoring_terakhir: null, monitoring_maks: 8, penarikan_tgl: null },
  { id: 's3', penerjunan_tgl: null, monitoring_jumlah: 0, monitoring_terakhir: null, monitoring_maks: 8, penarikan_tgl: null },
  { id: 's4', penerjunan_tgl: '2026-11-23', monitoring_jumlah: 8, monitoring_terakhir: '2026-12-05', monitoring_maks: 8, penarikan_tgl: '2026-12-19' }
  /* s5 sengaja tanpa baris progres */
];
const g = (hariIni, mulai) => T.gabung(tabel, progres, { hariIni: hariIni || HARI_INI, mulai: mulai === undefined ? MULAI : mulai });
const baris = (id, o) => g(o && o.hariIni, o && o.mulai).find((b) => b.id === id);
const ids = (daftar) => daftar.map((b) => b.id);

test('hanya pembimbing murid itu yang boleh mengubah', () => {
  const b = tabel[0];
  assert.equal(T.bolehUbah(b, guru1), true);
  assert.equal(T.bolehUbah(b, guru2), false);
  assert.equal(T.bolehUbah(b, admin), false);
  assert.equal(T.bolehUbah(b, null), false);
  assert.equal(T.bolehUbah(null, guru1), false);
  assert.equal(T.bolehUbah({ pembimbing_id: undefined }, { id: undefined, peran: 'pembimbing' }), false);
});

test('kolom yang bisa diubah di kedua tab = persis kolom milik pembimbing (tanpa duplikat, BPJS tidak)', () => {
  const ubah = T.KOLOM_MONITORING.concat(T.KOLOM_BERKAS).filter((k) => k.ubah).map((k) => k.k);
  assert.deepEqual([...ubah].sort(), Object.keys(K.KOLOM_GURU).sort());
  assert.equal(new Set(ubah).size, ubah.length);
  assert.equal(T.KOLOM_BERKAS.find((k) => k.k === 'bpjs').ubah, undefined);
  assert.deepEqual(T.KOLOM_MONITORING.filter((k) => k.ubah).map((k) => k.k), ['status_pkl', 'kendala', 'tindak_lanjut']);
});

test('kolomUntuk: kolom Pembimbing hanya untuk admin; monitoring berfokus pada kunjungan', () => {
  const label = (tab, peran) => T.kolomUntuk(tab, peran).map((k) => k.label);
  assert.ok(!label('monitoring', 'pembimbing').includes('Pembimbing'));
  assert.ok(label('monitoring', 'admin').includes('Pembimbing'));
  assert.ok(!label('berkas', 'pembimbing').includes('Pembimbing'));
  assert.deepEqual(label('monitoring', 'pembimbing'), ['Nama', 'Kelas', 'Tempat PKL', 'Tahap', 'Penerjunan', 'Monitoring', 'Kunjungan terakhir', 'Berikutnya', 'Status PKL', 'Kendala', 'Tindak lanjut', 'Aksi']);
  assert.equal(label('apa-saja', 'pembimbing')[1], 'Kelas', 'tab tak dikenal jatuh ke monitoring');
  assert.ok(label('monitoring', 'pembimbing').includes('Kunjungan terakhir') && !label('monitoring', 'pembimbing').includes('MoU'));
});

test('selisihHari: kalender, bukan jam; tanggal tak sah = null', () => {
  assert.equal(T.selisihHari('2026-12-10', '2026-12-20'), 10);
  assert.equal(T.selisihHari('2026-12-20', '2026-12-20'), 0);
  assert.equal(T.selisihHari('2026-12-20', '2026-12-10'), -10);
  assert.equal(T.selisihHari('2026-12-10T23:59:59Z', '2026-12-11'), 1);
  assert.equal(T.selisihHari('', '2026-12-20'), null);
  assert.equal(T.selisihHari('2026-13-40', '2026-12-20'), null);
  assert.equal(T.selisihHari('kemarin', '2026-12-20'), null);
  assert.equal(T.selisihHari('2026-12-31', '2027-01-01'), 1, 'melewati pergantian tahun');
});

test('gabung: tahap, tanggal terakhir, hari sejak terakhir, dan kunjungan berikutnya', () => {
  const andi = baris('s1');
  assert.equal(andi.adaKunjungan, true);
  assert.equal(andi.tahap, 'monitoring');
  assert.equal(andi.terakhir, '2026-12-10');
  assert.equal(andi.hariTerakhir, 10);
  assert.equal(andi.acuanHari, 10);
  assert.equal(andi.terlambat, false);
  assert.equal(andi.berikutnya, 'Monitoring ke-3');
  assert.equal(andi.nama, 'Andi', 'kolom tabel_kontrol ikut terbawa');
  const citra = baris('s2');
  assert.deepEqual([citra.tahap, citra.terakhir, citra.hariTerakhir, citra.berikutnya], ['monitoring', '2026-11-23', 27, 'Monitoring ke-1']);
  const dewi = baris('s3');
  assert.deepEqual([dewi.tahap, dewi.terakhir, dewi.hariTerakhir, dewi.acuanHari, dewi.berikutnya], ['belum', '', null, 27, 'Penerjunan']);
  const eko = baris('s4');
  assert.deepEqual([eko.tahap, eko.terakhir, eko.berikutnya, eko.terlambat], ['selesai', '2026-12-19', 'Selesai', false]);
});

test('gabung: terlambat bila lewat 30 hari sejak kunjungan terakhir, atau sejak awal masa PKL bila belum pernah', () => {
  assert.equal(baris('s1', { hariIni: '2027-01-09' }).terlambat, false, '30 hari tepat belum terlambat');
  assert.equal(baris('s1', { hariIni: '2027-01-10' }).terlambat, true, '31 hari terlambat');
  assert.equal(baris('s3', { hariIni: '2026-12-22' }).terlambat, false, 'Dewi: 29 hari sejak mulai PKL');
  assert.equal(baris('s3', { hariIni: '2026-12-24' }).terlambat, true, 'Dewi: 31 hari sejak mulai PKL');
  assert.equal(baris('s3', { hariIni: '2030-01-01', mulai: '' }).terlambat, false, 'tanpa awal masa PKL tidak bisa dinilai');
  assert.equal(baris('s4', { hariIni: '2030-01-01' }).terlambat, false, 'sudah ditarik tidak pernah terlambat');
  assert.equal(baris('s1', { hariIni: '2026-12-01' }).hariTerakhir, 0, 'tanggal terakhir di masa depan tidak negatif');
  assert.equal(T.gabung(tabel, progres, { hariIni: '2027-03-01', mulai: MULAI, batas: 100 }).find((b) => b.id === 's1').terlambat, false, 'batas bisa diatur');
});

test('gabung: murid tanpa data kunjungan tidak dinilai (tidak dianggap terlambat)', () => {
  const fani = baris('s5', { hariIni: '2030-01-01' });
  assert.equal(fani.adaKunjungan, false);
  assert.deepEqual([fani.tahap, fani.terlambat, fani.berikutnya, fani.terakhir], ['', false, '', '']);
  const tanpaSemua = T.gabung(tabel, [], { hariIni: HARI_INI, mulai: MULAI });
  assert.ok(tanpaSemua.every((b) => !b.adaKunjungan && !b.terlambat && b.berikutnya === ''));
  assert.deepEqual(T.gabung([], progres, {}), []);
  assert.deepEqual(T.gabung(undefined, undefined), []);
});

test('berikutnya: kuota monitoring penuh -> Penarikan', () => {
  assert.equal(T.berikutnya({ adaKunjungan: true, tahap: 'monitoring', monitoring_jumlah: 8, monitoring_maks: 8 }), 'Penarikan');
  assert.equal(T.berikutnya({ adaKunjungan: true, tahap: 'monitoring', monitoring_jumlah: 7, monitoring_maks: 8 }), 'Monitoring ke-8');
  assert.equal(T.berikutnya({ adaKunjungan: true, tahap: 'belum', monitoring_jumlah: 0, monitoring_maks: 8 }), 'Penerjunan');
  assert.equal(T.berikutnya({ adaKunjungan: true, tahap: 'selesai' }), 'Selesai');
  assert.equal(T.berikutnya({ adaKunjungan: false }), '');
  assert.equal(T.berikutnya(null), '');
});

test('saring menurut tahap, kelas, kata (teks biasa), dan pembimbing', () => {
  const d = g();
  assert.deepEqual(ids(T.saring(d, { tahap: 'belum' })), ['s3']);
  assert.deepEqual(ids(T.saring(d, { tahap: 'monitoring' })), ['s1', 's2']);
  assert.deepEqual(ids(T.saring(d, { tahap: 'selesai' })), ['s4']);
  assert.deepEqual(ids(T.saring(d, { kelas: 'XII RPL 1' })), ['s1']);
  assert.deepEqual(ids(T.saring(d, { kelas: 'XII RPL 10' })), ['s3'], 'RPL 1 bukan RPL 10');
  assert.deepEqual(ids(T.saring(d, { kata: 'sinar' })), ['s2']);
  assert.deepEqual(ids(T.saring(d, { kata: '.*' })), []);
  assert.deepEqual(ids(T.saring(d, { pembimbing: 'g2' })), ['s4', 's5']);
  assert.deepEqual(ids(T.saring(d, {})), ['s1', 's2', 's3', 's4', 's5']);
});

test('saring "perlu ditindak": terlambat, belum pernah, kendala, dan filter berkas lama', () => {
  const d = g('2027-01-10');
  assert.deepEqual(ids(T.saring(d, { tindak: 'terlambat' })), ['s1', 's2', 's3'], 'Andi 31 hari, Citra 48 hari, Dewi sejak mulai');
  assert.deepEqual(ids(T.saring(g(), { tindak: 'belum-pernah' })), ['s3'], 'hanya yang punya data kunjungan dan nol kunjungan');
  assert.deepEqual(ids(T.saring(d, { tindak: 'kendala' })), ['s2'], 'Dewi sudah punya tindak lanjut');
  assert.deepEqual(ids(T.saring(d, { tindak: 'bpjs' })), ['s2']);
  assert.deepEqual(ids(T.saring(d, { tindak: 'belum-lengkap' })), ['s2', 's4']);
  assert.deepEqual(ids(T.saring(d, { tindak: 'belum-mulai' })), ['s2']);
});

test('syarat digabung dengan DAN', () => {
  const d = g('2027-01-10');
  assert.deepEqual(ids(T.saring(d, { tindak: 'terlambat', tahap: 'belum' })), ['s3']);
  assert.deepEqual(ids(T.saring(d, { tindak: 'terlambat', kelas: 'XII DKV 1' })), ['s2']);
  assert.deepEqual(ids(T.saring(d, { tindak: 'terlambat', kata: 'andi', pembimbing: 'g2' })), []);
});

test('urutkan prioritas: yang sudah ditarik paling bawah, yang paling lama tidak dikunjungi paling atas', () => {
  const d = g('2027-01-10');
  const urut = ids(T.urutkan(d, 'prioritas'));
  assert.equal(urut[urut.length - 1], 's4', 'Eko sudah ditarik');
  assert.deepEqual(urut.slice(0, 3), ['s2', 's3', 's1'], 'Citra 48 hari, Dewi 48 hari sejak mulai (nama), Andi 31 hari');
  assert.equal(urut[3], 's5', 'tanpa data kunjungan di antara yang belum ditarik namun tak bisa dinilai');
  assert.deepEqual(ids(T.urutkan(d, 'tidak-dikenal')), urut, 'cara tak dikenal = prioritas');
});

test('urutkan nama dan kelas (urut alami: RPL 2 sebelum RPL 10)', () => {
  const d = g();
  assert.deepEqual(ids(T.urutkan(d, 'nama')), ['s1', 's2', 's3', 's4', 's5']);
  assert.deepEqual(ids(T.urutkan(d, 'kelas')), ['s2', 's1', 's4', 's3', 's5'], 'DKV 1, RPL 1, RPL 2, RPL 10, TKR 1');
  const asli = g();
  const salinan = asli.slice();
  T.urutkan(asli, 'prioritas');
  assert.deepEqual(ids(asli), ids(salinan), 'tidak mengubah daftar asli');
});

test('hitungMonitoring: total, terlambat, dan jumlah per tahap', () => {
  assert.deepEqual(T.hitungMonitoring(g('2027-01-10')), { total: 5, terlambat: 3, belum: 1, monitoring: 2, selesai: 1 });
  assert.deepEqual(T.hitungMonitoring(g()), { total: 5, terlambat: 0, belum: 1, monitoring: 2, selesai: 1 });
  assert.deepEqual(T.hitungMonitoring([]), { total: 0, terlambat: 0, belum: 0, monitoring: 0, selesai: 0 });
  assert.deepEqual(T.hitungMonitoring(), { total: 0, terlambat: 0, belum: 0, monitoring: 0, selesai: 0 });
});

test('adaSaring, daftar opsi, dan helper kecil', () => {
  assert.equal(T.adaSaring({}), false);
  assert.equal(T.adaSaring({ kata: '  ' }), false);
  assert.equal(T.adaSaring({ tahap: 'belum' }), true);
  assert.equal(T.adaSaring({ tindak: 'terlambat' }), true);
  assert.ok(T.OPSI_TINDAK_MONITORING.some((o) => o.nilai === 'terlambat') && !T.OPSI_TINDAK_BERKAS.some((o) => o.nilai === 'terlambat'));
  assert.deepEqual(T.OPSI_URUT.map((o) => o.nilai), ['prioritas', 'nama', 'kelas']);
  assert.equal(T.teksHariLalu(0), 'hari ini');
  assert.equal(T.teksHariLalu(10), '10 hari lalu');
  assert.equal(T.teksHariLalu(null), '');
  assert.equal(T.tglId('2026-11-23'), '23/11/2026');
  assert.deepEqual(T.opsiKelas(tabel), ['XII DKV 1', 'XII RPL 1', 'XII RPL 2', 'XII RPL 10', 'XII TKR 1']);
  assert.deepEqual(T.opsiPembimbing(tabel).map((p) => p.id), ['g1', 'g2'], 'urut nama: Bu Sumirah sebelum Pak Budi');
});

test('murid tanpa data kunjungan: acuanHari kosong (tidak ikut terurut sebagai yang paling terlambat)', () => {
  assert.equal(baris('s5', { hariIni: '2030-01-01' }).acuanHari, null);
  assert.equal(baris('s3', { hariIni: '2026-12-24' }).acuanHari, 31);
});

/* ---------- isi PDF tabel monitoring ---------- */
const urutPrioritas = (hariIni) => T.urutkan(g(hariIni), 'prioritas');
const pdf = (daftar, o) => T.spesifikasiPdf(daftar, Object.assign({ tab: 'monitoring', peran: 'pembimbing', kunjunganAda: true, syarat: '', jumlahSemua: 5, urut: 'Prioritas kunjungan', pembimbing: 'Bu Sumirah' }, o || {}));

test('PDF tab Monitoring: kolom sama dengan layar (tanpa Aksi), baris mengikuti daftar yang diberikan', () => {
  const sp = pdf(urutPrioritas('2027-01-10'));
  assert.equal(sp.id, 'tabel-monitoring');
  assert.deepEqual(sp.kepala, ['Nama', 'Kelas', 'Tempat PKL', 'Tahap', 'Penerjunan', 'Monitoring', 'Kunjungan terakhir', 'Berikutnya', 'Status PKL', 'Kendala', 'Tindak lanjut']);
  assert.equal(sp.baris.length, 5);
  assert.ok(sp.baris.every((b) => b.length === sp.kepala.length));
  assert.deepEqual(sp.baris.map((b) => b[0]), ['Citra', 'Dewi', 'Andi', 'Fani', 'Eko'], 'urutan prioritas dipertahankan');
});

test('PDF: teks sel memuat hari sejak terakhir dan penanda terlambat', () => {
  const sp = pdf(urutPrioritas('2027-01-10'));
  const baris = (n) => sp.baris.find((b) => b[0] === n);
  assert.deepEqual(baris('Andi'), ['Andi', 'XII RPL 1', 'CV Maju', 'Sedang monitoring', '23/11/2026', '2 dari 8', '10/12/2026 (31 hari lalu) · Terlambat', 'Monitoring ke-3', 'Sudah mulai PKL', '', '']);
  assert.equal(baris('Dewi')[2], '—', 'tempat kosong');
  assert.equal(baris('Dewi')[6], 'Belum pernah · Terlambat sejak mulai PKL');
  assert.equal(baris('Dewi')[4], 'Belum');
  assert.equal(baris('Eko')[3], 'Sudah ditarik');
  assert.equal(baris('Eko')[6], '19/12/2026 (22 hari lalu)');
  assert.equal(baris('Citra')[10], '', 'tindak lanjut kosong tetap kosong');
  assert.equal(baris('Citra')[9], 'Jarak jauh');
});

test('PDF: murid tanpa data kunjungan ditandai "—" pada kolom kunjungan, bukan nol palsu', () => {
  const fani = pdf(urutPrioritas('2027-01-10')).baris.find((b) => b[0] === 'Fani');
  assert.deepEqual(fani.slice(3, 8), ['—', '—', '—', '—', '—']);
});

test('PDF: kartu ringkasan menghitung baris yang diekspor (bukan seluruh data) dan menandai peringatan', () => {
  const semua = pdf(urutPrioritas('2027-01-10')).kartu;
  assert.deepEqual(semua.map((k) => k[0]), ['Murid', 'Terlambat dikunjungi', 'Belum diterjunkan', 'Sedang monitoring', 'Sudah ditarik']);
  assert.deepEqual(semua.map((k) => k[1]), [5, 3, 1, 2, 1]);
  assert.equal(semua[1][2], true);
  const sebagian = pdf(T.saring(urutPrioritas('2027-01-10'), { tindak: 'terlambat' }), { syarat: 'Terlambat dikunjungi (> 30 hari)' }).kartu;
  assert.deepEqual(sebagian.map((k) => k[1]), [3, 3, 1, 2, 0]);
});

test('PDF: keterangan penyaring, pembimbing, dan jumlah dari database ikut tercetak', () => {
  const sp = pdf(T.saring(urutPrioritas(), { kelas: 'XII RPL 1' }), { syarat: 'kelas XII RPL 1' });
  assert.deepEqual(sp.info, ['Pembimbing: Bu Sumirah', 'Penyaring: kelas XII RPL 1', 'Menampilkan 1 dari 5 murid · urutan: Prioritas kunjungan.']);
  assert.deepEqual(pdf([], { pembimbing: '', jumlahSemua: 0 }).info, ['Menampilkan 0 dari 0 murid · urutan: Prioritas kunjungan.']);
  assert.match(pdf([]).kosong, /Tidak ada murid/);
});

test('PDF: judul menurut peran; kolom Pembimbing hanya untuk admin; warna tahap menunjuk kolom Tahap', () => {
  assert.equal(pdf(g()).judul, 'Tabel Monitoring Murid Bimbingan');
  const admin_ = pdf(g(), { peran: 'admin', pembimbing: '' });
  assert.equal(admin_.judul, 'Tabel Monitoring Seluruh Murid');
  assert.deepEqual(admin_.kepala.slice(0, 4), ['Nama', 'Kelas', 'Pembimbing', 'Tempat PKL']);
  assert.equal(admin_.kepala[admin_.warna.tahap], 'Tahap');
  assert.equal(pdf(g()).kepala[pdf(g()).warna.tahap], 'Tahap');
});

test('PDF tab Berkas: kolom berkas, tanggal terformat, tanpa kartu kunjungan', () => {
  const sp = pdf(g(), { tab: 'berkas' });
  assert.equal(sp.id, 'tabel-berkas');
  assert.equal(sp.judul, 'Berkas Penerjunan Murid');
  assert.deepEqual(sp.kepala, ['Nama', 'Kelas', 'Buku jurnal', 'Tgl ambil jurnal', 'Tgl mulai PKL', 'Penyerahan resmi', 'Tgl penyerahan', 'MoU', 'BA', 'BPJS (panitia)']);
  assert.deepEqual(sp.kartu, [['Murid', 5]]);
  assert.deepEqual(sp.baris.find((b) => b[0] === 'Andi'), ['Andi', 'XII RPL 1', 'Sudah', '', '', '', '', 'Sudah TTD dan kembali', 'Sudah', 'Terdaftar']);
  assert.equal(sp.warna.tahap, undefined);
  const ber = T.gabung(tabel.map((t) => Object.assign({}, t, { tgl_ambil_jurnal: '2026-11-20' })), progres, { hariIni: HARI_INI, mulai: MULAI });
  assert.equal(pdf(ber, { tab: 'berkas' }).baris[0][3], '20/11/2026');
});

test('PDF: data kunjungan belum tersedia -> hanya kartu Murid dan kolom kunjungan "—"', () => {
  const tanpa = T.gabung(tabel, [], { hariIni: HARI_INI, mulai: MULAI });
  const sp = pdf(tanpa, { kunjunganAda: false });
  assert.deepEqual(sp.kartu, [['Murid', 5]]);
  assert.ok(sp.baris.every((b) => b[3] === '—'));
});

test('PDF: teks berbahaya tetap berupa string biasa, tidak ada yang hilang', () => {
  const nakal = T.gabung([Object.assign({}, tabel[0], { nama: '<b>Andi</b>"\'&\n(x)\\', kendala: '=1+1' })], progres, { hariIni: HARI_INI, mulai: MULAI });
  const baris = pdf(nakal).baris[0];
  assert.equal(baris[0], '<b>Andi</b>"\'&\n(x)\\');
  assert.equal(baris[9], '=1+1');
});

test('teksPdf: sel biasa dan kosong', () => {
  const b = g()[0];
  assert.equal(T.teksPdf(b, { k: 'kelas' }), 'XII RPL 1');
  assert.equal(T.teksPdf({ nama: '' }, { k: 'nama' }), '—');
  assert.equal(T.teksPdf({ kendala: null }, { k: 'kendala' }), '');
  assert.equal(T.teksPdf({ tgl_mulai_pkl: '2026-11-23' }, { k: 'tgl_mulai_pkl' }), '23/11/2026');
});

/* ---------- tab status: kolom "Rincian" ---------- */
test('kolomUntuk: tab status mengganti 5 kolom tahap dengan satu kolom Rincian; Semua dan Berkas tidak berubah', () => {
  const semua = T.kolomUntuk('monitoring', 'pembimbing', '').map((k) => k.k);
  assert.ok(['tahap', 'penerjunan_tgl', 'monitoring', 'terakhir', 'berikutnya'].every((k) => semua.includes(k)));
  for (const [tahap, judul] of [['belum', 'Menunggu penerjunan'], ['monitoring', 'Progres monitoring'], ['selesai', 'Penarikan']]) {
    const kol = T.kolomUntuk('monitoring', 'pembimbing', tahap);
    assert.deepEqual(kol.map((k) => k.k), ['nama', 'kelas', 'tempat_nama', 'rincian', 'status_pkl', 'kendala', 'tindak_lanjut', 'aksi']);
    assert.equal(kol.find((k) => k.k === 'rincian').label, judul);
    assert.equal(kol.find((k) => k.k === 'rincian').tahap, tahap);
  }
  assert.equal(T.kolomUntuk('berkas', 'pembimbing', 'monitoring').some((k) => k.k === 'rincian'), false);
  assert.equal(T.kolomUntuk('monitoring', 'admin', 'belum')[2].k, 'pembimbing_nama');
  assert.equal(T.kolomUntuk('monitoring', 'pembimbing', 'ngawur').some((k) => k.k === 'rincian'), false);
});

test('rincian: isi tiap tab status', () => {
  const b = g('2027-01-10');
  const per = (n) => b.find((x) => x.nama === n);
  assert.deepEqual(T.rincian(per('Dewi'), 'belum'), { utama: 'Belum diterjunkan', sub: ['Terlambat sejak mulai PKL'], telat: true });
  const andi = T.rincian(per('Andi'), 'monitoring');
  assert.equal(andi.utama, 'Monitoring 2 dari 8');
  assert.ok(andi.sub.includes('Terakhir 10/12/2026 (31 hari lalu)') && andi.sub.includes('Terlambat') && andi.sub.some((x) => /^Berikutnya: /.test(x)));
  const eko = T.rincian(per('Eko'), 'selesai');
  assert.match(eko.utama, /^Ditarik \d{2}\/\d{2}\/\d{4}$/);
  assert.ok(eko.sub.some((x) => /monitoring dilakukan$/.test(x)) && eko.telat === false);
});

test('PDF dengan tab status: kolom Rincian, subjudul dan teks sel', () => {
  const sp = T.spesifikasiPdf(T.saring(g('2027-01-10'), { tahap: 'monitoring' }), { tab: 'monitoring', tahap: 'monitoring', peran: 'pembimbing', kunjunganAda: true, syarat: 'status sedang berlangsung', jumlahSemua: 5, urut: 'Prioritas', pembimbing: 'Bu S' });
  assert.ok(sp.kepala.includes('Progres monitoring') && !sp.kepala.includes('Tahap'));
  assert.equal(sp.subjudul, 'Murid dengan status: Sedang berlangsung');
  const i = sp.kepala.indexOf('Progres monitoring');
  assert.match(sp.baris.find((r) => r[0] === 'Andi')[i], /^Monitoring 2 dari 8 · Terakhir 10\/12\/2026 \(31 hari lalu\) · Terlambat · Berikutnya: /);
});

/* ---------- jadwal aktif hari ini ---------- */
const murid = (o) => Object.assign({ penerjunan_tgl: null, penarikan_tgl: null, tahap: 'belum', monitoring_jumlah: 0 }, o);
const W = (jenis, mulai, selesai, urutan) => ({ jenis, urutan: urutan || 0, mulai, selesai });

test('perluSekarang: penerjunan aktif -> yang belum diterjunkan (atau diterjunkan dalam jadwal itu)', () => {
  const aktif = [W('penerjunan', '2026-11-23', '2026-11-30')];
  assert.equal(T.perluSekarang(murid({}), aktif), true);
  assert.equal(T.perluSekarang(murid({ penerjunan_tgl: '2026-11-25', tahap: 'monitoring' }), aktif), true, 'diterjunkan dalam jadwal: tampil sebagai sudah dikerjakan');
  assert.equal(T.perluSekarang(murid({ penerjunan_tgl: '2026-10-01', tahap: 'monitoring' }), aktif), false, 'diterjunkan jauh sebelumnya: tidak relevan');
  assert.equal(T.perluSekarang(murid({ penerjunan_tgl: '2026-10-01', penarikan_tgl: '2027-05-01', tahap: 'selesai' }), aktif), false);
});

test('perluSekarang: monitoring aktif -> yang sudah diterjunkan dan belum ditarik', () => {
  const aktif = [W('monitoring', '2027-01-04', '2027-01-31', 2)];
  assert.equal(T.perluSekarang(murid({ penerjunan_tgl: '2026-11-25', tahap: 'monitoring', monitoring_jumlah: 1 }), aktif), true);
  assert.equal(T.perluSekarang(murid({}), aktif), false, 'belum diterjunkan');
  assert.equal(T.perluSekarang(murid({ penerjunan_tgl: '2026-11-25', penarikan_tgl: '2027-01-02', tahap: 'selesai' }), aktif), false, 'sudah ditarik');
});

test('perluSekarang: penarikan aktif -> yang belum ditarik (atau ditarik dalam jadwal itu); banyak jadwal digabung', () => {
  const tarik = [W('penarikan', '2027-05-10', '2027-05-23')];
  assert.equal(T.perluSekarang(murid({ penerjunan_tgl: '2026-11-25', tahap: 'monitoring' }), tarik), true);
  assert.equal(T.perluSekarang(murid({ penerjunan_tgl: '2026-11-25', penarikan_tgl: '2027-05-12', tahap: 'selesai' }), tarik), true);
  assert.equal(T.perluSekarang(murid({ penerjunan_tgl: '2026-11-25', penarikan_tgl: '2027-04-01', tahap: 'selesai' }), tarik), false);
  assert.equal(T.perluSekarang(murid({}), tarik), false, 'belum diterjunkan tidak bisa ditarik');
  assert.equal(T.perluSekarang(murid({}), [W('monitoring', '2027-01-04', '2027-01-31', 1), W('penerjunan', '2026-11-23', '2026-11-30')]), true, 'salah satu jadwal cocok');
  assert.equal(T.perluSekarang(murid({}), []), false);
});

test('peringatanTertinggi: satu peringatan paling mendesak (terlambat > kendala > belum diterjunkan > aman)', () => {
  const b = (id, o) => Object.assign({}, baris(id, o));
  assert.equal(T.peringatanTertinggi(b('s1'), 'monitoring').tingkat, 'aman');
  const telat = T.peringatanTertinggi(b('s2', { hariIni: '2027-02-10' }), 'monitoring');
  assert.deepEqual([telat.tingkat, telat.teks], ['bahaya', 'Terlambat dikunjungi']);
  const x = Object.assign(b('s1'), { kendala: 'Jauh', tindak_lanjut: '' });
  assert.deepEqual(T.peringatanTertinggi(x, 'monitoring'), { tingkat: 'bahaya', teks: 'Kendala belum ditindaklanjuti' });
  const dewi = b('s3');
  assert.equal(T.peringatanTertinggi(Object.assign({}, dewi, { kendala: '' }), 'monitoring').teks, 'Belum diterjunkan');
  assert.equal(T.peringatanTertinggi(b('s4'), 'monitoring').teks, 'Sudah ditarik');
  assert.equal(T.peringatanTertinggi(b('s1'), 'berkas').tingkat, 'aman');
  assert.notEqual(T.peringatanTertinggi(b('s2'), 'berkas').tingkat, 'aman');
});
