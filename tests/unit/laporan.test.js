'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../src/assets/js/pkl/laporan.js');

const d = {
  profil: [
    { id: 'a1', nama: 'Super Admin', peran: 'admin' },
    { id: 'g1', nama: 'Sumirah, S.Pd.', peran: 'pembimbing' },
    { id: 'g2', nama: 'Pak Budi', peran: 'pembimbing' }
  ],
  tempat: [
    { id: 't1', nama: 'CV Maju', alamat: 'Jl. Kenanga 1', kontak: '081234567890', pendamping: 'Pak Joko' },
    { id: 't2', nama: 'PT Sinar', alamat: null, kontak: null, pendamping: null },
    { id: 't3', nama: 'Bengkel Z', alamat: 'Jl. Z', kontak: '0274 123456', pendamping: 'Bu Y', jabatan_pendamping: 'Kepala bengkel' }
  ],
  siswa: [
    { id: 's1', nama: 'Andi', kelas: 'XII RPL 1', pembimbing_id: 'g1', tempat_id: 't1', status_pkl: 'Sudah mulai PKL', buku_jurnal: 'Sudah', mou: 'Sudah TTD dan kembali', ba: 'Sudah', bpjs: 'Terdaftar', kendala: null },
    { id: 's2', nama: 'Citra', kelas: 'XII RPL 2', pembimbing_id: 'g1', tempat_id: 't1', status_pkl: null, buku_jurnal: 'Belum', mou: 'Belum', ba: 'Belum', bpjs: 'Belum terdaftar', kendala: 'Jarak jauh' },
    { id: 's3', nama: 'Dewi', kelas: 'XII DKV 1', pembimbing_id: 'g1', tempat_id: 't2', status_pkl: 'Sudah mulai PKL', buku_jurnal: 'Sudah', mou: 'Belum', ba: 'Belum', bpjs: 'Terdaftar', kendala: null },
    { id: 's4', nama: 'Eko', kelas: 'XII TKR 1', pembimbing_id: 'g2', tempat_id: 't3', status_pkl: 'Sudah mulai PKL', buku_jurnal: 'Sudah', mou: 'Sudah TTD dan kembali', ba: 'Sudah', bpjs: 'Terdaftar', kendala: null },
    { id: 's5', nama: 'Fani', kelas: 'XII TKR 2', pembimbing_id: 'g2', tempat_id: null, status_pkl: null, buku_jurnal: null, mou: null, ba: null, bpjs: null, kendala: null }
  ],
  kunjungan: [
    { id: 'k1', siswa_id: 's1', jenis: 'penerjunan', tanggal: '2026-11-23' },
    { id: 'k2', siswa_id: 's1', jenis: 'monitoring', tanggal: '2026-12-10' },
    { id: 'k3', siswa_id: 's2', jenis: 'penerjunan', tanggal: '2026-11-23' },
    { id: 'k4', siswa_id: 's4', jenis: 'penerjunan', tanggal: '2026-11-23' },
    { id: 'k5', siswa_id: 's4', jenis: 'penarikan', tanggal: '2026-12-20' },
    { id: 'k6', siswa_id: 's2', tanggal: '2026-12-05' } /* baris lama tanpa jenis = monitoring */
  ],
  kejadian: [
    { id: 'j1', siswa_id: 's2', pembimbing_id: 'g1', tanggal: '2026-12-02', kejadian: 'Sakit', tindakan: 'Izin', butuh_bantuan: true, status: 'Proses', tanggapan_panitia: '' },
    { id: 'j2', siswa_id: 's1', pembimbing_id: 'g1', tanggal: '2026-12-09', kejadian: 'Terlambat', tindakan: '', butuh_bantuan: false, status: 'Selesai', tanggapan_panitia: 'Ok' }
  ],
  walas: [{ kelas: 'XII RPL 1', wali_id: 'g2' }],
  walasAda: true,
  periode: { mulai: '2026-11-23', selesai: '2027-05-23', maks_kunjungan: 10 }
};
const opsi = { hariIni: '2026-12-20' };
const sus = (id, data, o) => L.susun(id, data || d, o || opsi);
const tabelDari = (dok) => dok.bagian.filter((b) => b.tabel).map((b) => b.tabel);
const semuaTeks = (dok) => JSON.stringify(dok);

test('setiap jenis laporan punya penyusun, judul, dan bentuk halaman yang sesuai daftar', () => {
  const ids = L.JENIS.map((j) => j.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual([...L.URUTAN_PAKET].sort(), [...ids].sort(), 'paket memuat semua jenis, tanpa kurang atau lebih');
  for (const j of L.JENIS) {
    const dok = sus(j.id);
    assert.equal(dok.judul === j.judul || dok.judul === 'Ringkasan Eksekutif PKL', true, j.id + ': ' + dok.judul);
    assert.equal(dok.orientasi, j.orientasi, j.id);
    assert.ok(dok.bagian.length > 0, j.id);
    assert.equal(dok.periode, '23 November 2026 sampai 23 Mei 2027');
    assert.equal(dok.dicetak, '20 Desember 2026');
  }
});

test('jenis tidak dikenal ditolak', () => {
  assert.throws(() => sus('tidak-ada'), /tidak dikenal/);
  assert.throws(() => sus('constructor'), /tidak dikenal/);
  assert.throws(() => sus('__proto__'), /tidak dikenal/);
});

test('rekap per pembimbing: hitungan, baris TOTAL, dan kelengkapan berkas', () => {
  const [progres, berkas] = tabelDari(sus('rekap-pembimbing'));
  const g1 = progres.baris.find((b) => b[0] === 'Sumirah, S.Pd.');
  assert.deepEqual(g1, ['Sumirah, S.Pd.', '3', '2', '2', '0', '1'], 'murid 3, diterjunkan 2, monitoring 2 (satu tanpa jenis), ditarik 0, belum dikunjungi 1');
  assert.deepEqual(progres.baris[progres.baris.length - 1], ['TOTAL', '5', '3', '2', '1', '2']);
  assert.equal(progres.totalTerakhir, true);
  assert.deepEqual(berkas.baris.find((b) => b[0] === 'Sumirah, S.Pd.'), ['Sumirah, S.Pd.', '3', '2 dari 3', '1 dari 3', '1 dari 3', '2 dari 3']);
  assert.deepEqual(progres.rata.slice(0, 2), ['kiri', 'tengah']);
});

test('rekap per kelas dan per tempat memakai angka yang sama dengan layar (rekapKelompok)', () => {
  const A = require('../../src/assets/js/pkl/admin.js');
  for (const [id, kunci] of [['rekap-kelas', 'kelas'], ['rekap-tempat', 'tempat']]) {
    const layar = A.rekapKelompok(d, kunci).baris.map((b) => b.slice(0, 6));
    const [progres] = tabelDari(sus(id));
    assert.deepEqual(progres.baris.slice(0, -1), layar, id);
  }
  const [t] = tabelDari(sus('rekap-tempat'));
  assert.ok(t.baris.some((b) => b[0] === '(tanpa tempat PKL)'));
});

test('kartu ringkasan: persentase dan penanda peringatan', () => {
  const dok = sus('rekap-pembimbing');
  const kartu = dok.bagian[0].kartu;
  assert.deepEqual(kartu.find((k) => k[0] === 'Sudah diterjunkan'), ['Sudah diterjunkan', '3 (60%)']);
  const belum = kartu.find((k) => k[0] === 'Belum dikunjungi');
  assert.equal(belum[1], 2);
  assert.equal(belum[2], true);
  assert.equal(L.persen(1, 3), '33%');
  assert.equal(L.persen(0, 0), '-');
});

test('progres per murid: dikelompokkan per kelas, tiga tahap dan label tahap benar', () => {
  const dok = sus('progres');
  const judul = dok.bagian.filter((b) => b.judul).map((b) => b.judul);
  assert.deepEqual(judul, ['Kelas XII DKV 1 — 1 murid', 'Kelas XII RPL 1 — 1 murid', 'Kelas XII RPL 2 — 1 murid', 'Kelas XII TKR 1 — 1 murid', 'Kelas XII TKR 2 — 1 murid']);
  const baris = (nama) => tabelDari(dok).flatMap((t) => t.baris).find((b) => b[1] === nama);
  assert.deepEqual(baris('Andi').slice(4), ['23/11/2026', '1 dari 8 · terakhir 10/12/2026', 'Belum', 'Sedang monitoring']);
  assert.deepEqual(baris('Eko').slice(4), ['23/11/2026', '0 dari 8', '20/12/2026', 'Sudah ditarik']);
  assert.deepEqual(baris('Dewi').slice(4), ['Belum', '0 dari 8', 'Belum', 'Belum diterjunkan']);
  assert.deepEqual(baris('Citra').slice(4), ['23/11/2026', '1 dari 8 · terakhir 05/12/2026', 'Belum', 'Sedang monitoring'], 'kunjungan tanpa jenis dihitung monitoring');
  const kartu = dok.bagian[0].kartu;
  assert.deepEqual(kartu.map((k) => k[1]), [5, 2, 2, 1]);
});

test('rincian murid: urut kelas lalu nama, nomor urut berurutan, tanggal terformat', () => {
  const [t] = tabelDari(sus('rinci-murid'));
  assert.deepEqual(t.baris.map((b) => b[1]), ['Dewi', 'Andi', 'Citra', 'Eko', 'Fani']);
  assert.deepEqual(t.baris.map((b) => b[0]), ['1', '2', '3', '4', '5']);
  assert.deepEqual(t.baris[1], ['2', 'Andi', 'XII RPL 1', 'Sumirah, S.Pd.', 'CV Maju', 'Sudah mulai PKL', '23/11/2026', '1/8', '', '']);
  assert.equal(t.baris[2][9], 'Jarak jauh');
  assert.equal(t.kepala.length, t.baris[0].length);
});

test('wali kelas: penetapan, murid, pembimbing per kelas, dan kelas tanpa wali', () => {
  const dok = sus('walas');
  const [perKelas, perPembimbing] = tabelDari(dok);
  const rpl1 = perKelas.baris.find((b) => b[0] === 'XII RPL 1');
  assert.deepEqual(rpl1, ['XII RPL 1', '1', 'Pak Budi', 'Sumirah (1)']);
  assert.equal(perKelas.baris.find((b) => b[0] === 'XII DKV 1')[2], '(belum ditetapkan)');
  assert.equal(perKelas.belumKolom, 2);
  assert.deepEqual(perPembimbing.baris.find((b) => b[0] === 'Pak Budi'), ['Pak Budi', '2', 'XII RPL 1']);
  assert.deepEqual(perPembimbing.baris.find((b) => b[0] === 'Sumirah, S.Pd.'), ['Sumirah, S.Pd.', '3', '-']);
  assert.deepEqual(dok.bagian[0].kartu.map((k) => k[1]), [5, '1 (20%)', 4]);
});

test('wali kelas: nama kelas penetapan beda spasi/huruf besar-kecil tetap cocok dengan murid', () => {
  const dok = sus('walas', Object.assign({}, d, { walas: [{ kelas: ' xii  rpl 1', wali_id: 'g2' }] }));
  const [perKelas] = tabelDari(dok);
  assert.equal(perKelas.baris.find((b) => /rpl 1/i.test(b[0]))[1], '1');
  assert.ok(perKelas.baris.find((b) => /rpl 1/i.test(b[0]))[3].includes('Sumirah'));
});

test('wali kelas: migrasi belum dijalankan -> catatan, bukan galat', () => {
  const dok = sus('walas', Object.assign({}, d, { walasAda: false, walas: [] }));
  assert.match(dok.bagian[0].kosong, /migrasi-walas\.sql/);
});

test('belum dikunjungi: hanya yang melewati batas, murid ditarik dikecualikan, diurut dari terlama', () => {
  const dok = sus('pengingat', d, { hariIni: '2027-01-20' });
  const [t] = tabelDari(dok);
  const murid = t.baris.map((b) => b[3]).join(' | ');
  assert.ok(/Andi/.test(murid) && /Citra/.test(murid) && /Dewi/.test(murid) && /Fani/.test(murid));
  assert.ok(!/Eko/.test(murid), 'Eko sudah ditarik');
  const hari = t.baris.map((b) => Number(b[6]));
  assert.deepEqual(hari, [...hari].sort((a, b) => b - a));
  assert.equal(t.hariKolom, 6);
  assert.equal(dok.bagian[0].kartu[0][1], 4);
  assert.equal(dok.bagian[0].kartu[3][1], '> 30 hari');
});

test('belum dikunjungi: batas hari bisa diatur dan semua tepat waktu menghasilkan pesan', () => {
  const longgar = sus('pengingat', d, { hariIni: '2026-12-20', batasHari: 60 });
  assert.ok(longgar.bagian.some((b) => b.kosong), 'tidak ada yang lewat 60 hari');
  assert.equal(longgar.bagian[0].kartu.find((k) => k[0] === 'Batas')[1], '> 60 hari');
});

test('kejadian: urut tanggal terbaru, bantuan dan status, nama murid terisi', () => {
  const [t] = tabelDari(sus('kejadian'));
  assert.deepEqual(t.baris.map((b) => b[0]), ['09/12/2026', '02/12/2026']);
  assert.deepEqual(t.baris[1].slice(1), ['Citra', 'XII RPL 2', 'Sumirah, S.Pd.', 'Sakit', 'Izin', 'Ya', 'Proses', '']);
  assert.equal(t.statusKolom, 7);
  const kartu = sus('kejadian').bagian[0].kartu;
  assert.deepEqual(kartu.map((k) => k[1]), [2, 1, 1, 1]);
});

test('direktori DUDI: jumlah murid per tempat dan kelengkapan data', () => {
  const [t] = tabelDari(sus('dudi'));
  assert.deepEqual(t.baris.map((b) => b[1]), ['Bengkel Z', 'CV Maju', 'PT Sinar']);
  assert.equal(t.baris.find((b) => b[1] === 'CV Maju')[5], '2');
  assert.equal(t.baris.find((b) => b[1] === 'CV Maju')[6], 'Lengkap');
  assert.match(t.baris.find((b) => b[1] === 'PT Sinar')[6], /^Belum: .*alamat/);
  assert.equal(t.baris.find((b) => b[1] === 'Bengkel Z')[4], 'Bu Y · Kepala bengkel');
});

test('ringkasan eksekutif: kartu angka kunci dan tabel tindak lanjut', () => {
  const dok = sus('ringkasan', d, { hariIni: '2027-01-20' });
  const kartu = Object.fromEntries(dok.bagian[0].kartu.map((k) => [k[0], k[1]]));
  assert.equal(kartu['Murid'], 5);
  assert.equal(kartu['Tempat PKL'], 3);
  assert.equal(kartu['Sudah diterjunkan'], 3);
  assert.equal(kartu['Sudah ditarik'], 1);
  const tindak = tabelDari(dok)[1];
  assert.equal(tindak.baris[0][1], '4');
  assert.equal(tindak.baris[2][1], '1', 'Fani tanpa tempat PKL');
});

test('paket lengkap memuat semua laporan sesuai urutan', () => {
  const p = sus('paket');
  assert.equal(p.paket, true);
  assert.deepEqual(p.laporan.map((l) => l.id), L.URUTAN_PAKET);
  assert.equal(p.periode, '23 November 2026 sampai 23 Mei 2027');
});

test('data kosong tidak membuat galat: tiap laporan memberi pesan "belum ada data"', () => {
  const kosong = { profil: [], siswa: [], tempat: [], kunjungan: [], kejadian: [], walas: [], walasAda: true, periode: null };
  for (const id of L.URUTAN_PAKET) {
    const dok = L.susun(id, kosong, opsi);
    assert.ok(dok.bagian.length > 0, id);
    assert.equal(dok.periode, '', id);
  }
  assert.doesNotThrow(() => L.susun('paket', {}, opsi));
  assert.doesNotThrow(() => L.susun('paket', undefined, opsi));
});

test('teks dari database tidak diubah menjadi markup apa pun (hanya string)', () => {
  const nakal = Object.assign({}, d, { siswa: d.siswa.map((s, i) => (i === 0 ? Object.assign({}, s, { nama: '<b>Andi</b>"\'&' }) : s)) });
  const dok = sus('rinci-murid', nakal);
  assert.equal(tabelDari(dok)[0].baris.some((b) => b[1] === '<b>Andi</b>"\'&'), true);
  assert.equal(typeof semuaTeks(dok), 'string');
});

test('perMurid: kunjungan tanpa jenis dihitung monitoring; tanggal terakhir terambil', () => {
  const m = L.perMurid(d).find((x) => x.m.id === 's2');
  assert.equal(m.monitoring, 1);
  assert.equal(m.penerjunan, '2026-11-23');
  assert.equal(m.terakhir, '2026-12-05');
  assert.equal(m.tahap, 'monitoring');
  assert.equal(m.monitoringMaks, 8);
});

test('tanggal panjang dan nama berkas', () => {
  assert.equal(L.tglPanjang('2026-12-01'), '1 Desember 2026');
  assert.equal(L.tglPanjang('2027-05-23T00:00:00Z'), '23 Mei 2027');
  assert.equal(L.tglPanjang(''), '');
  assert.equal(L.tglPanjang('rusak'), '');
  assert.equal(L.namaBerkas('progres', '2026-12-20'), 'PKL-SMK-Tamansiswa-Jetis_progres_2026-12-20.pdf');
  assert.equal(L.namaBerkas('paket', '2026-12-20'), 'PKL-SMK-Tamansiswa-Jetis_Laporan-Lengkap_2026-12-20.pdf');
});

test('buatPdf tanpa pustaka memberi galat yang jelas (tidak diam)', () => {
  assert.throws(() => L.buatPdf(sus('ringkasan')), /Pustaka PDF belum dimuat/);
  assert.equal(L.pustakaSiap(), false);
});

/* ---------- dokumen generik (dipakai tiap fitur) ---------- */
const spec = (o) => Object.assign({ id: 'uji', judul: 'Judul Uji', kepala: ['Nama', 'Nilai'], baris: [['a', 1], ['b', 2]] }, o || {});

test('susunTabel: kolom "No" otomatis, nomor urut, lebar dan perataan ikut bergeser', () => {
  const dok = L.susunTabel(spec({ rata: ['kiri', 'kanan'], lebar: [30], warna: { tahap: 1, status: 0 } }), opsi);
  const t = dok.bagian.find((b) => b.tabel).tabel;
  assert.deepEqual(t.kepala, ['No', 'Nama', 'Nilai']);
  assert.deepEqual(t.baris, [['1', 'a', '1'], ['2', 'b', '2']]);
  assert.deepEqual(t.rata, ['tengah', 'kiri', 'kanan']);
  assert.deepEqual(t.lebar, [10, 30]);
  assert.equal(t.warnaTahap, 2, 'indeks kolom asli 1 -> 2 setelah kolom No');
  assert.equal(t.statusKolom, 1);
  assert.equal(t.hariKolom, undefined);
});

test('susunTabel: nomor:false tidak menambah kolom dan tidak menggeser indeks', () => {
  const t = L.susunTabel(spec({ nomor: false, warna: { tahap: 1 } }), opsi).bagian.find((b) => b.tabel).tabel;
  assert.deepEqual(t.kepala, ['Nama', 'Nilai']);
  assert.equal(t.warnaTahap, 1);
  assert.deepEqual(t.baris[0], ['a', '1']);
});

test('susunTabel: nilai kosong menjadi string kosong, angka menjadi teks, data asli tidak diubah', () => {
  const asli = [['x', null], [undefined, 0]];
  const t = L.susunTabel(spec({ baris: asli }), opsi).bagian.find((b) => b.tabel).tabel;
  assert.deepEqual(t.baris, [['1', 'x', ''], ['2', '', '0']]);
  assert.deepEqual(asli, [['x', null], [undefined, 0]]);
});

test('susunTabel: tanpa baris -> pesan kosong (tanpa tabel) dengan teks bawaan atau milik halaman', () => {
  assert.equal(L.susunTabel(spec({ baris: [] }), opsi).bagian.at(-1).kosong, 'Tidak ada data yang cocok.');
  assert.equal(L.susunTabel(spec({ baris: [], kosong: 'Belum ada murid.' }), opsi).bagian.at(-1).kosong, 'Belum ada murid.');
  assert.ok(!L.susunTabel(spec({ baris: [] }), opsi).bagian.some((b) => b.tabel));
});

test('susunTabel: urutan bagian kartu, catatan, lalu tabel; info dan periode terbawa', () => {
  const dok = L.susunTabel(spec({ kartu: [['Baris', 2]], catatan: 'Catatan', info: ['Pembimbing: X', '', null, 'Penyaring: y'], subjudul: 'Sub' }), Object.assign({ periode: '1 A sampai 2 B' }, opsi));
  assert.deepEqual(dok.bagian.map((b) => Object.keys(b)[0]), ['kartu', 'catatan', 'tabel']);
  assert.deepEqual(dok.info, ['Pembimbing: X', 'Penyaring: y'], 'baris info kosong dibuang');
  assert.equal(dok.periode, '1 A sampai 2 B');
  assert.equal(dok.dicetak, '20 Desember 2026');
  assert.equal(dok.subjudul, 'Sub');
});

test('orientasi: lanskap bila ada tabel lebih dari 6 kolom (kolom No ikut dihitung), selain itu potret', () => {
  assert.equal(L.susunTabel(spec(), opsi).orientasi, 'portrait');
  assert.equal(L.susunTabel(spec({ kepala: ['a', 'b', 'c', 'd', 'e'], baris: [['1', '2', '3', '4', '5']] }), opsi).orientasi, 'portrait', '5 + No = 6');
  assert.equal(L.susunTabel(spec({ kepala: ['a', 'b', 'c', 'd', 'e', 'f'], baris: [['1', '2', '3', '4', '5', '6']] }), opsi).orientasi, 'landscape', '6 + No = 7');
  assert.equal(L.susunTabel(spec({ orientasi: 'portrait', kepala: ['a', 'b', 'c', 'd', 'e', 'f', 'g'], baris: [['1', '2', '3', '4', '5', '6', '7']] }), opsi).orientasi, 'portrait', 'pilihan eksplisit menang');
  assert.equal(L.tentukanOrientasi([]), 'portrait');
  assert.equal(L.tentukanOrientasi(undefined), 'portrait');
});

test('susunDokumen: bagian bebas dipakai apa adanya; bawaan judul dan id bila tak diisi', () => {
  const bag = [{ judul: 'A', tabel: { kepala: ['x'], baris: [['1']] } }];
  const dok = L.susunDokumen({ bagian: bag }, opsi);
  assert.equal(dok.judul, 'Dokumen');
  assert.equal(dok.id, 'dokumen');
  assert.equal(dok.bagian, bag);
  assert.deepEqual(L.susunDokumen(undefined, opsi).bagian, []);
});

test('bagianTabel: dipakai bersama halaman; kosong bila tanpa baris', () => {
  assert.deepEqual(L.bagianTabel({ kepala: ['K', 'V'], baris: [['a', 'b']], nomor: false }).tabel.baris, [['a', 'b']]);
  assert.equal(L.bagianTabel({ kepala: ['K'], baris: [], kosong: 'Kosong.' }).kosong, 'Kosong.');
  assert.equal(L.bagianTabel({ kepala: ['K'] }).kosong, 'Tidak ada data yang cocok.');
});

test('periodeDari dan pengesahanPembimbing', () => {
  assert.equal(L.periodeDari({ mulai: '2026-11-23', selesai: '2027-05-23' }), '23 November 2026 sampai 23 Mei 2027');
  assert.equal(L.periodeDari(null), '');
  assert.equal(L.periodeDari({ mulai: '2026-11-23' }), '');
  const p = L.pengesahanPembimbing('Bu Sumirah', '2026-12-20');
  assert.deepEqual(p.kiri, { atas: 'Mengetahui,', judul: 'Kepala SMK Tamansiswa Jetis', nama: '' });
  assert.deepEqual(p.kanan, { atas: 'Dicetak 20 Desember 2026', judul: 'Pembimbing PKL', nama: 'Bu Sumirah' });
  assert.equal(L.pengesahanPembimbing().kanan.nama, '');
});

test('namaBerkas: id disanitasi (huruf kecil, hanya a-z0-9 dan strip), dipotong, dan tidak pernah kosong', () => {
  const nama = (id) => L.namaBerkas(id, '2026-12-20');
  assert.equal(nama('murid-Andi Pratama'), 'PKL-SMK-Tamansiswa-Jetis_murid-andi-pratama_2026-12-20.pdf');
  assert.equal(nama('../../etc/passwd'), 'PKL-SMK-Tamansiswa-Jetis_etc-passwd_2026-12-20.pdf', 'tidak ada garis miring atau titik');
  assert.equal(nama('<b>x</b>"\'&'), 'PKL-SMK-Tamansiswa-Jetis_b-x-b_2026-12-20.pdf');
  assert.equal(nama('!!!'), 'PKL-SMK-Tamansiswa-Jetis_dokumen_2026-12-20.pdf');
  assert.equal(nama(undefined), 'PKL-SMK-Tamansiswa-Jetis_dokumen_2026-12-20.pdf');
  assert.ok(nama('a'.repeat(300)).length < 110);
  assert.match(nama('data-profil'), /^PKL-SMK-Tamansiswa-Jetis_data-profil_/);
  assert.doesNotMatch(nama('x y/z\\w'), /[\\/ ]/);
});
