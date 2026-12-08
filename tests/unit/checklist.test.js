'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../../src/assets/js/pkl/monitor.js');
const K = require('../../src/assets/js/pkl/kontrol.js');
const C = require('../../src/assets/js/pkl/checklist.js');

const HARI = '2026-12-31';
const kj = (jenis, tanggal) => ({ id: jenis + tanggal, jenis, tanggal });
const lengkap = { status_pkl: 'Sudah mulai PKL', buku_jurnal: 'Sudah', mou: 'Sudah TTD dan kembali', ba: 'Sudah' };
const tempatLengkap = { id: 't', nama: 'CV Maju', alamat: 'Jl. A', kontak: '0812', pendamping: 'Pak B' };
const item = (murid, tempat, kunjungan) => ({ murid: Object.assign({ id: 'm', nama: 'Andi', kelas: 'XII RPL 1' }, murid), tempat, kunjungan });

test('centangBimbingan: penerjunan, monitoring sebagian/lengkap, penarikan, terlambat', () => {
  M.aturPeriode({ mulai: '2026-11-23', selesai: '2027-05-23', maks: 10, jadwal: {} });
  const kosong = C.centangBimbingan(item({}, tempatLengkap, []), HARI);
  assert.equal(kosong.penerjunan.ya, false);
  assert.equal(kosong.lengkap, false);
  assert.equal(kosong.terakhir, '');
  const sebagian = C.centangBimbingan(item({}, tempatLengkap, [kj('penerjunan', '2026-11-23'), kj('monitoring', '2026-11-25')]), HARI);
  assert.equal(sebagian.penerjunan.ya, true);
  assert.equal(sebagian.penerjunan.tgl, '2026-11-23');
  assert.deepEqual([sebagian.monitoring.n, sebagian.monitoring.maks, sebagian.monitoring.sebagian, sebagian.monitoring.ya], [1, 8, true, false]);
  assert.equal(sebagian.terlambat, true, '36 hari sejak terakhir');
  const semua = [kj('penerjunan', '2026-11-23'), kj('penarikan', '2026-12-30')];
  for (let i = 1; i <= 8; i++) semua.push(kj('monitoring', '2026-12-' + String(i + 1).padStart(2, '0')));
  const penuh = C.centangBimbingan(item({}, tempatLengkap, semua), HARI);
  assert.equal(penuh.lengkap, true);
  assert.equal(penuh.terlambat, false);
});

test('centangData: status, jurnal, MoU, BA, dan data tempat', () => {
  const ok = C.centangData(item(lengkap, tempatLengkap, []));
  assert.equal(ok.lengkap, true);
  assert.deepEqual(ok.belum, []);
  const kurang = C.centangData(item({ status_pkl: '', buku_jurnal: 'Belum', mou: 'Belum', ba: 'Sudah' }, { id: 't', nama: 'X', alamat: '', kontak: '081', pendamping: '' }, []));
  assert.equal(kurang.lengkap, false);
  assert.deepEqual(kurang.belum, ['Status PKL', 'Jurnal', 'MoU', 'Data tempat']);
  assert.equal(kurang.status.ya, false);
  assert.equal(kurang.ba.ya, true);
  assert.deepEqual(kurang.tempat.kurang, ['alamat', 'pendamping']);
  const tanpaTempat = C.centangData(item(lengkap, null, []));
  assert.equal(tanpaTempat.tempat.ya, false);
});

test('saring dan hitungTab: tab Semua / Belum lengkap / Lengkap dan pencarian', () => {
  const baris = [
    { item: item({ nama: 'Andi' }, tempatLengkap, []), c: { lengkap: true } },
    { item: item({ nama: 'Citra', kelas: 'XII DKV 1' }, { nama: 'PT Sinar' }, []), c: { lengkap: false } },
    { item: item({ nama: 'Dewi' }, tempatLengkap, []), c: { lengkap: false } }
  ];
  assert.deepEqual(C.hitungTab(baris), { semua: 3, belum: 2, lengkap: 1 });
  assert.deepEqual(C.saring(baris, 'belum', '').map((b) => b.item.murid.nama), ['Citra', 'Dewi']);
  assert.deepEqual(C.saring(baris, 'lengkap', '').map((b) => b.item.murid.nama), ['Andi']);
  assert.deepEqual(C.saring(baris, 'semua', 'dkv').map((b) => b.item.murid.nama), ['Citra']);
  assert.deepEqual(C.saring(baris, 'semua', 'sinar').map((b) => b.item.murid.nama), ['Citra']);
  assert.equal(C.saring(baris, 'belum', 'andi').length, 0);
});

test('centangKelas: baris progres_pkl -> centang kunjungan untuk wali kelas', () => {
  const dasar = { penerjunan_tgl: null, monitoring_jumlah: 0, monitoring_terakhir: null, monitoring_maks: 8, penarikan_tgl: null };
  const belum = C.centangKelas(dasar, HARI);
  assert.deepEqual([belum.penerjunan.ya, belum.penarikan.ya, belum.lengkap, belum.terlambat], [false, false, false, false]);
  const telat = C.centangKelas({ ...dasar, penerjunan_tgl: '2026-11-23', monitoring_jumlah: 1, monitoring_terakhir: '2026-11-25' }, HARI);
  assert.equal(telat.penerjunan.ya, true);
  assert.deepEqual([telat.monitoring.n, telat.monitoring.maks, telat.monitoring.sebagian], [1, 8, true]);
  assert.equal(telat.terlambat, true);
  assert.equal(telat.hari, 36);
  const selesai = C.centangKelas({ penerjunan_tgl: '2026-11-23', monitoring_jumlah: 8, monitoring_terakhir: '2026-12-20', monitoring_maks: 8, penarikan_tgl: '2026-12-29' }, HARI);
  assert.equal(selesai.lengkap, true);
  assert.equal(selesai.terlambat, false);
});

test('saring dengan opsi: kelas, tempat PKL, dan status', () => {
  const b = (nama, kelas, tempat, c) => ({ item: { murid: { nama, kelas }, tempat: tempat ? { nama: tempat } : null }, c });
  const cB = (o) => Object.assign({ lengkap: false, terlambat: false, terakhir: '2026-12-20', penerjunan: { ya: true }, monitoring: { ya: false }, penarikan: { ya: false } }, o);
  const baris = [
    b('A', 'XII RPL 1', 'CV Maju', cB({ terlambat: true })),
    b('B', 'XII DKV 1', 'PT Sinar', cB({ terakhir: '', penerjunan: { ya: false } })),
    b('C', 'XII  rpl 1', 'CV Maju', cB({ monitoring: { ya: true }, penarikan: { ya: true }, lengkap: true }))
  ];
  const nama = (r) => r.map((x) => x.item.murid.nama);
  assert.deepEqual(nama(C.saring(baris, 'semua', '', { kelas: 'XII RPL 1' })), ['A', 'C'], 'kelas dibandingkan tanpa spasi dan huruf besar-kecil');
  assert.deepEqual(nama(C.saring(baris, 'semua', '', { tempat: 'PT Sinar' })), ['B']);
  assert.deepEqual(nama(C.saring(baris, 'semua', '', { status: 'terlambat', bagian: 'bimbingan' })), ['A']);
  assert.deepEqual(nama(C.saring(baris, 'semua', '', { status: 'belum-diterjunkan', bagian: 'bimbingan' })), ['B']);
  assert.deepEqual(nama(C.saring(baris, 'semua', '', { status: 'belum-pernah', bagian: 'bimbingan' })), ['B']);
  assert.deepEqual(nama(C.saring(baris, 'belum', '', { kelas: 'XII RPL 1' })), ['A']);
  const dataB = [{ item: { murid: { nama: 'X' }, tempat: null }, c: { lengkap: false, jurnal: { ya: false }, mou: { ya: true } } }];
  assert.equal(C.saring(dataB, 'semua', '', { status: 'jurnal', bagian: 'data' }).length, 1);
  assert.equal(C.saring(dataB, 'semua', '', { status: 'mou', bagian: 'data' }).length, 0);
});

test('ringkasProgres, perluPerhatian, dan kunjunganPerBulan untuk grafik', () => {
  const c1 = { penerjunan: { ya: true }, monitoring: { n: 2, maks: 8, ya: false }, penarikan: { ya: false }, terakhir: '2026-11-25', hari: 36, terlambat: true };
  const c2 = { penerjunan: { ya: true }, monitoring: { n: 8, maks: 8, ya: true }, penarikan: { ya: true }, terakhir: '2026-12-29', hari: 2, terlambat: false };
  const c3 = { penerjunan: { ya: false }, monitoring: { n: 0, maks: 8, ya: false }, penarikan: { ya: false }, terakhir: '', hari: null, terlambat: false };
  const baris = [c1, c2, c3].map((c, i) => ({ item: { murid: { nama: 'M' + i }, tempat: null }, c }));
  const p = C.ringkasProgres(baris, 'bimbingan');
  assert.deepEqual(p.map((x) => [x.label, x.n, x.total]), [['Penerjunan', 2, 3], ['Monitoring', 10, 24], ['Penarikan', 1, 3]]);
  const perlu = C.perluPerhatian(baris, 5);
  assert.deepEqual(perlu.map((x) => x.b.item.murid.nama), ['M0', 'M2']);
  assert.match(perlu[0].alasan, /Terlambat 36 hari/);
  assert.equal(perlu[1].alasan, 'Belum pernah dikunjungi');
  const bln = C.kunjunganPerBulan([{ kunjungan: [{ tanggal: '2026-12-10' }, { tanggal: '2026-12-20' }, { tanggal: '2026-10-01' }, { tanggal: '2025-01-01' }] }], '2026-12-31', 6);
  assert.deepEqual(bln.map((x) => x.kunci), ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
  assert.deepEqual(bln.map((x) => x.jumlah), [0, 0, 0, 1, 0, 2]);
  assert.equal(bln[5].label, 'Des');
});

test('bagiStatus: lengkap / sebagian / belum untuk donat', () => {
  const b = (c) => ({ item: { murid: {}, tempat: null }, c });
  const bim = [
    b({ lengkap: true, penerjunan: { ya: true }, monitoring: { n: 8 }, penarikan: { ya: true } }),
    b({ lengkap: false, penerjunan: { ya: true }, monitoring: { n: 0 }, penarikan: { ya: false } }),
    b({ lengkap: false, penerjunan: { ya: false }, monitoring: { n: 0 }, penarikan: { ya: false } })
  ];
  assert.deepEqual(C.bagiStatus(bim, 'bimbingan'), { lengkap: 1, sebagian: 1, belum: 1 });
  const dat = [
    b({ lengkap: false, status: { ya: true }, jurnal: { ya: false }, mou: { ya: false }, ba: { ya: false }, tempat: { ya: false } }),
    b({ lengkap: false, status: { ya: false }, jurnal: { ya: false }, mou: { ya: false }, ba: { ya: false }, tempat: { ya: false } })
  ];
  assert.deepEqual(C.bagiStatus(dat, 'data'), { lengkap: 0, sebagian: 1, belum: 1 });
});

test('langkahKunjungan: urut 1 penerjunan -> 2 monitoring -> 3 penarikan', () => {
  const C = require('../../src/assets/js/pkl/checklist.js');
  const c = (pen, n, maks, tar) => ({ penerjunan: { ya: pen }, monitoring: { n, maks, ya: maks > 0 && n >= maks }, penarikan: { ya: tar } });
  assert.deepEqual(C.langkahKunjungan(c(false, 0, 8, false)), { penerjunan: 'sekarang', monitoring: 'menunggu', penarikan: 'menunggu', berikutnya: 'Penerjunan' });
  assert.deepEqual(C.langkahKunjungan(c(true, 2, 8, false)), { penerjunan: 'selesai', monitoring: 'sekarang', penarikan: 'menunggu', berikutnya: 'Monitoring ke-3' });
  assert.deepEqual(C.langkahKunjungan(c(true, 8, 8, false)), { penerjunan: 'selesai', monitoring: 'selesai', penarikan: 'sekarang', berikutnya: 'Penarikan' });
  assert.deepEqual(C.langkahKunjungan(c(true, 3, 8, true)), { penerjunan: 'selesai', monitoring: 'selesai', penarikan: 'selesai', berikutnya: 'Selesai' });
});

test('butirMonitoring: satu butir per monitoring, tanggal yang sudah, butir berikutnya disorot', () => {
  const C = require('../../src/assets/js/pkl/checklist.js');
  const b = C.butirMonitoring({ n: 2, maks: 8, tgl: ['2026-11-10', '2026-11-24'] }, true);
  assert.equal(b.length, 8);
  assert.deepEqual(b.slice(0, 3).map((x) => [x.ke, x.status, x.tgl]), [[1, 'selesai', '2026-11-10'], [2, 'selesai', '2026-11-24'], [3, 'sekarang', '']]);
  assert.equal(b[7].status, 'menunggu');
  assert.equal(C.butirMonitoring({ n: 0, maks: 8, tgl: [] }, false).every((x) => x.status === 'menunggu'), true);
  assert.deepEqual(C.tanggalMonitoring([{ jenis: 'monitoring', tanggal: '2026-12-01' }, { jenis: 'penerjunan', tanggal: '2026-11-01' }, { jenis: 'monitoring', tanggal: '2026-11-15' }]), ['2026-11-15', '2026-12-01']);
});

test('centangBerkas dan catatanPembimbing untuk wali kelas', () => {
  const C = require('../../src/assets/js/pkl/checklist.js');
  const lengkap = C.centangBerkas({ status_pkl: 'Sudah mulai PKL', buku_jurnal: 'Sudah', mou: 'Ikut MoU teman satu tempat', ba: 'Sudah' });
  assert.equal(lengkap.lengkap, true);
  const kurang = C.centangBerkas({ status_pkl: null, buku_jurnal: 'Belum', mou: 'Belum', ba: 'Sudah' });
  assert.deepEqual(kurang.belum, ['Status PKL', 'Jurnal', 'MoU']);
  assert.equal(kurang.ba.ya, true);
  const cp = C.catatanPembimbing({ kendala: ' Jauh ', tindak_lanjut: '', kunjungan_tgl: '2026-12-10', kunjungan_jenis: 'monitoring', kunjungan_catatan: 'Baik', kunjungan_tindak_lanjut: 'Pantau' });
  assert.deepEqual(cp, [{ judul: 'Kendala', teks: 'Jauh' }, { judul: 'Kunjungan monitoring 10/12', teks: 'Baik · Tindak lanjut: Pantau' }]);
  assert.deepEqual(C.catatanPembimbing({}), []);
});

test('status Belum boleh PKL: berkas tidak lengkap dan tersaring sendiri', () => {
  const C = require('../../src/assets/js/pkl/checklist.js');
  const b = { status_pkl: 'Belum boleh PKL', buku_jurnal: 'Sudah', mou: 'Sudah TTD dan kembali', ba: 'Sudah' };
  const c = C.centangBerkas(b);
  assert.equal(c.lengkap, false);
  assert.equal(c.diblok.ya, false);
  assert.equal(c.status.ya, false);
  assert.equal(c.status.kosong, false);
  assert.equal(C.cocokStatus({ c }, 'diblok', 'berkas'), true);
  assert.equal(C.cocokStatus({ c }, 'status', 'berkas'), false);
  const kosong = C.centangBerkas({ status_pkl: null });
  assert.equal(C.cocokStatus({ c: kosong }, 'status', 'berkas'), true);
  assert.equal(C.cocokStatus({ c: kosong }, 'diblok', 'berkas'), false);
  assert.ok(require('../../src/assets/js/pkl/kontrol.js').OPSI.status_pkl.includes('Belum boleh PKL'));
});
