'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../../src/assets/js/pkl/admin.js');

test('selCsv menggandakan kutip dan menetralkan awalan rumus', () => {
  assert.equal(A.selCsv('a"b'), '"a""b"');
  assert.equal(A.selCsv('=1+1'), '"\'=1+1"');
  assert.equal(A.selCsv('-5'), '"\'-5"');
  assert.equal(A.selCsv(null), '""');
  assert.equal(A.selCsv(7), '"7"');
});
test('barisCsv memakai CRLF dan koma di dalam sel aman', () => {
  assert.equal(A.barisCsv(['A', 'B'], [['x,y', 'z']]), '"A","B"\r\n"x,y","z"');
});
test('cocok: semua kata harus ada, tanpa membedakan huruf', () => {
  assert.equal(A.cocok(['Budi Santoso', 'RPL'], 'budi rpl'), true);
  assert.equal(A.cocok(['Budi Santoso', 'RPL'], 'budi tkr'), false);
  assert.equal(A.cocok(['a'], '  '), true);
});
test('cocok tidak menyambung dua sel menjadi satu kata', () => {
  assert.equal(A.cocok(['ab', 'cd'], 'bc'), false);
});
test('ringkasAdmin menghitung angka dan penanda perhatian', () => {
  const d = {
    profil: [{ id: 'g1', peran: 'pembimbing' }, { id: 'g2', peran: 'pembimbing' }, { id: 'a', peran: 'admin' }],
    siswa: [{ id: 's1', pembimbing_id: 'g1', tempat_id: 't1' }, { id: 's2', pembimbing_id: 'g1', tempat_id: null }],
    tempat: [{ id: 't1' }],
    kunjungan: [{ siswa_id: 's1' }],
    kejadian: [{ butuh_bantuan: true, status: 'Proses' }, { butuh_bantuan: true, status: 'Selesai' }, { butuh_bantuan: false, status: 'Proses' }]
  };
  const r = Object.fromEntries(A.ringkasAdmin(d).map((x) => [x[0], x[1]]));
  assert.equal(r['Akun pembimbing'], 2);
  assert.equal(r['Akun admin'], 1);
  assert.equal(r['Murid'], 2);
  assert.equal(r['Kejadian butuh bantuan (belum selesai)'], 1);
  assert.equal(r['Murid belum dikunjungi'], 1);
  assert.equal(r['Murid tanpa tempat PKL'], 1);
  assert.equal(r['Pembimbing tanpa murid'], 1);
});
test('barisTab mengisi nama pembimbing dan tempat dari konteks', () => {
  const d = {
    profil: [{ id: 'g1', nama: 'Bu Ani', peran: 'pembimbing' }],
    tempat: [{ id: 't1', nama: 'CV Maju' }],
    siswa: [{ id: 's1', nama: 'Budi', kelas: 'XII RPL', pembimbing_id: 'g1', tempat_id: 't1' }]
  };
  const tab = A.definisiTab().find((t) => t.id === 'siswa');
  const baris = A.barisTab(tab, d.siswa, A.buatKonteks(d));
  assert.equal(baris[0][0], 'Budi');
  assert.equal(baris[0][3], 'Bu Ani');
  assert.equal(baris[0][4], 'CV Maju');
  assert.equal(baris[0][5], '');
});

/* ---------- formulir tambah/ubah ---------- */
const kosongData = { profil: [], siswa: [], tempat: [], kunjungan: [], kejadian: [], laporan: [] };
const ambil = (id, d = kosongData) => A.definisiForm(id, d).fields;

test('periksaForm: isian wajib kosong ditolak, opsional kosong menjadi null', () => {
  const r = A.periksaForm(ambil('tempat'), { nama: '  ', alamat: '' }, 'buat');
  assert.match(r.galat.nama, /wajib/);
  assert.equal(r.data.alamat, null);
});
test('periksaForm: teks dipangkas dan dibatasi panjangnya', () => {
  const ok = A.periksaForm(ambil('tempat'), { nama: '  CV Maju  ' }, 'buat');
  assert.equal(ok.data.nama, 'CV Maju');
  const panjang = A.periksaForm(ambil('tempat'), { nama: 'x'.repeat(201) }, 'buat');
  assert.match(panjang.galat.nama, /maksimal 200/);
});
test('periksaForm: kolom teks bebas yang NOT NULL dikosongkan menjadi string kosong', () => {
  const f = ambil('kunjungan', { ...kosongData, siswa: [{ id: 's1', nama: 'A', kelas: 'X' }] });
  const r = A.periksaForm(f, { tanggal: '2026-10-02', jenis: 'monitoring', siswa_id: 's1', kehadiran: 'hadir', sikap: '3', kesesuaian: '4', catatan: '' }, 'buat');
  assert.equal(r.data.catatan, '');
  assert.equal(r.data.tindak_lanjut, '');
});
test('periksaForm: angka 1-4 dan tanggal sah', () => {
  const f = ambil('kunjungan', { ...kosongData, siswa: [{ id: 's1', nama: 'A', kelas: 'X' }] });
  const salah = A.periksaForm(f, { tanggal: '2026-02-30', jenis: 'monitoring', siswa_id: 's1', kehadiran: 'hadir', sikap: '5', kesesuaian: 'a' }, 'buat');
  assert.match(salah.galat.tanggal, /tanggal yang sah/);
  assert.match(salah.galat.sikap, /1 sampai 4/);
  assert.match(salah.galat.kesesuaian, /1 sampai 4/);
  const benar = A.periksaForm(f, { tanggal: '2026-10-02', jenis: 'penerjunan', siswa_id: 's1', kehadiran: 'hadir', sikap: '4', kesesuaian: '1' }, 'buat');
  assert.deepEqual(benar.galat, {});
  assert.equal(benar.data.sikap, 4);
});
test('periksaForm: pilihan di luar daftar ditolak', () => {
  const f = ambil('kejadian', { ...kosongData, siswa: [{ id: 's1', nama: 'A', kelas: 'X' }] });
  const r = A.periksaForm(f, { tanggal: '2026-10-05', siswa_id: 'bukan-murid', kejadian: 'x', status: 'Proses' }, 'buat');
  assert.match(r.galat.siswa_id, /pilihan tidak dikenal/);
});
test('periksaForm: mode ubah melewati isian hanya-buat', () => {
  const r = A.periksaForm(ambil('profil'), { nama: 'Bu Ani' }, 'ubah');
  assert.deepEqual(r.galat, {});
  assert.deepEqual(Object.keys(r.data).sort(), ['nama', 'prodi']);
});
test('periksaForm: akun baru butuh nama pengguna sah dan sandi minimal 8', () => {
  const buruk = A.periksaForm(ambil('profil'), { nomor_induk: 'Budi Santoso', nama: 'B', peran: 'pembimbing', sandi: 'pendek' }, 'buat');
  assert.ok(buruk.galat.nomor_induk);
  assert.match(buruk.galat.sandi, /minimal 8/);
  const baik = A.periksaForm(ambil('profil'), { nomor_induk: 'Budi.S', nama: 'Budi', peran: 'admin', sandi: 'abcdefgh' }, 'buat');
  assert.deepEqual(baik.galat, {});
  assert.equal(baik.data.nomor_induk, 'budi.s');
});
test('definisiForm: pembimbing murid hanya berisi akun pembimbing, tanpa admin', () => {
  const d = { ...kosongData, profil: [{ id: 'g1', nama: 'Bu Ani', peran: 'pembimbing' }, { id: 'a1', nama: 'Super', peran: 'admin' }] };
  const f = A.definisiForm('siswa', d).fields.find((x) => x.k === 'pembimbing_id');
  assert.deepEqual(f.opsi, [['g1', 'Bu Ani']]);
});
test('definisiForm: tab tanpa formulir (laporan) mengembalikan null', () => {
  assert.equal(A.definisiForm('laporan', kosongData), null);
});
test('pesanGalat menerjemahkan galat umum', () => {
  assert.match(A.pesanGalat({ code: '42501', message: 'x' }), /migrasi-admin\.sql/);
  assert.match(A.pesanGalat({ code: '23505', message: 'duplicate key value' }), /sudah ada/);
  assert.match(A.pesanGalat({ code: 'P0001', message: 'Could not find the function public.admin_buat_akun' }), /migrasi-admin\.sql/);
  assert.equal(A.pesanGalat({ code: '23503', message: 'Pembimbing ini masih membimbing 3 murid. Pindahkan dulu.' }), 'Pembimbing ini masih membimbing 3 murid. Pindahkan dulu.');
  assert.match(A.pesanGalat({ message: 'Tanggal kejadian tidak boleh di masa depan' }), /masa depan/);
  assert.match(A.pesanGalat(new Error('lain')), /belum bisa disimpan/);
});
test('sandiAcak: panjang tepat dan tanpa huruf mirip', () => {
  for (let i = 0; i < 50; i++) assert.match(A.sandiAcak(12), /^[A-HJ-NP-Zabcdefghijkmnopqrstuvwxyz2-9]{12}$/);
});

test('kelasLencana: warna sesuai arti nilai, kosong tanpa lencana', () => {
  assert.equal(A.kelasLencana('kehadiran', 'hadir'), 'ok');
  assert.equal(A.kelasLencana('kehadiran', 'alpha'), 'bahaya');
  assert.equal(A.kelasLencana('status_kejadian', 'Proses'), 'warn');
  assert.equal(A.kelasLencana('bantuan', 'Ya'), 'bahaya');
  assert.equal(A.kelasLencana('status_pkl', 'Menyusul - pembinaan'), 'warn');
  assert.equal(A.kelasLencana('status_pkl', 'Sudah mulai PKL'), 'ok');
  assert.equal(A.kelasLencana('peran', 'admin'), 'info');
  assert.equal(A.kelasLencana('peran', ''), '');
  assert.equal(A.kelasLencana('tak-dikenal', 'x'), 'netral');
});
test('definisiTab: kolom berlencana punya kunci jenis yang dikenal', () => {
  const jenis = A.definisiTab().filter((t) => t.kolom).flatMap((t) => t.kolom.map((k) => k[2])).filter(Boolean);
  assert.ok(jenis.length >= 6);
  for (const j of jenis) assert.notEqual(A.kelasLencana(j, 'nilai-asing'), undefined);
});

test('periksaForm kunjungan: jenis wajib dan harus salah satu dari tiga', () => {
  const f = ambil('kunjungan', { ...kosongData, siswa: [{ id: 's1', nama: 'A', kelas: 'X' }] });
  const dasar = { tanggal: '2026-12-02', siswa_id: 's1', kehadiran: 'hadir', sikap: '3', kesesuaian: '3' };
  assert.match(A.periksaForm(f, dasar, 'buat').galat.jenis, /wajib/);
  assert.match(A.periksaForm(f, { ...dasar, jenis: 'lain' }, 'buat').galat.jenis, /pilihan tidak dikenal/);
  assert.deepEqual(A.periksaForm(f, { ...dasar, jenis: 'penarikan' }, 'buat').galat, {});
});
test('ringkasAdmin menghitung murid yang sudah diterjunkan dan ditarik', () => {
  const d = { profil: [], siswa: [{ id: 's1' }, { id: 's2' }], tempat: [], kejadian: [],
    kunjungan: [{ siswa_id: 's1', jenis: 'penerjunan' }, { siswa_id: 's1', jenis: 'monitoring' }, { siswa_id: 's2', jenis: 'penerjunan' }, { siswa_id: 's2', jenis: 'penarikan' }] };
  const r = Object.fromEntries(A.ringkasAdmin(d).map((x) => [x[0], x[1]]));
  assert.equal(r['Murid sudah diterjunkan'], 2);
  assert.equal(r['Murid sudah ditarik'], 1);
});
test('pesanGalat meneruskan pesan kuota dari database', () => {
  assert.match(A.pesanGalat({ code: '23514', message: 'Kuota monitoring penuh (8 dari 8); sisanya untuk penerjunan dan penarikan' }), /Kuota monitoring penuh/);
  assert.match(A.pesanGalat({ code: '23514', message: 'Tanggal kunjungan harus dalam masa PKL (23-11-2026 sampai 23-05-2027)' }), /masa PKL/);
});

test('progresPembimbing: hanya pembimbing bermurid, yang paling tertinggal lebih dulu', () => {
  const d = {
    periode: { maks_kunjungan: 10 },
    profil: [
      { id: 'g1', nama: 'Bu Ani', peran: 'pembimbing' }, { id: 'g2', nama: 'Pak Budi', peran: 'pembimbing' },
      { id: 'g3', nama: 'Tanpa Murid', peran: 'pembimbing' }, { id: 'a', nama: 'Admin', peran: 'admin' }
    ],
    siswa: [
      { id: 's1', pembimbing_id: 'g1' }, { id: 's2', pembimbing_id: 'g1' },
      { id: 's3', pembimbing_id: 'g2' }
    ],
    kunjungan: [
      { siswa_id: 's1', jenis: 'penerjunan', tanggal: '2026-11-23' }, { siswa_id: 's1', jenis: 'monitoring', tanggal: '2026-12-10' },
      { siswa_id: 's3', jenis: 'penerjunan', tanggal: '2026-11-24' }, { siswa_id: 's3', jenis: 'penarikan', tanggal: '2027-05-01' }
    ]
  };
  const r = A.progresPembimbing(d);
  assert.deepEqual(r.map((b) => b.nama), ['Bu Ani', 'Pak Budi']);
  const ani = r[0];
  assert.deepEqual([ani.murid, ani.diterjunkan, ani.ditarik, ani.belum, ani.kunjungan, ani.kapasitas, ani.terakhir], [2, 1, 0, 1, 2, 20, '2026-12-10']);
  const budi = r[1];
  assert.deepEqual([budi.diterjunkan, budi.ditarik, budi.belum], [1, 1, 0]);
});
test('progresPembimbing: tanpa tabel periode memakai batas 10', () => {
  const d = { periode: null, profil: [{ id: 'g', nama: 'X', peran: 'pembimbing' }], siswa: [{ id: 's', pembimbing_id: 'g' }], kunjungan: [] };
  assert.equal(A.progresPembimbing(d)[0].kapasitas, 10);
});

test('bandingkan: angka diurutkan sebagai angka, teks menurut abjad, kosong selalu di akhir', () => {
  assert.ok(A.bandingkan('9', '10', 'asc') < 0);
  assert.ok(A.bandingkan('9', '10', 'desc') > 0);
  assert.ok(A.bandingkan('Andi', 'budi', 'asc') < 0);
  assert.ok(A.bandingkan('XII RPL 2', 'XII RPL 10', 'asc') < 0);
  assert.ok(A.bandingkan('', 'a', 'asc') > 0);
  assert.ok(A.bandingkan('', 'a', 'desc') > 0);
  assert.equal(A.bandingkan('', '', 'asc'), 0);
});
test('bandingkan: urutan naik lalu dibalik memberi hasil terbalik', () => {
  const data = ['10', '2', '33', '1'];
  assert.deepEqual(data.slice().sort((a, b) => A.bandingkan(a, b, 'asc')), ['1', '2', '10', '33']);
  assert.deepEqual(data.slice().sort((a, b) => A.bandingkan(a, b, 'desc')), ['33', '10', '2', '1']);
});
test('hitungTab dan SARING: jumlah per nilai untuk tab saring', () => {
  const baris = [{ peran: 'admin' }, { peran: 'pembimbing' }, { peran: 'pembimbing' }];
  assert.deepEqual(A.hitungTab(baris, A.SARING.profil.ambil), { admin: 1, pembimbing: 2 });
  assert.deepEqual(A.hitungTab([{ jenis: 'penarikan' }, {}], A.SARING.kunjungan.ambil), { penarikan: 1, monitoring: 1 });
  for (const id of Object.keys(A.SARING)) assert.ok(A.SARING[id].opsi.length >= 2, id);
});

/* ---------- fitur superadmin: bantuan, pengingat, rekap, riwayat ---------- */
const dasar = () => ({
  periode: { mulai: '2026-11-23', selesai: '2027-05-23', maks_kunjungan: 10 },
  profil: [{ id: 'g1', nama: 'Bu Ani, S.Pd.', peran: 'pembimbing' }, { id: 'g2', nama: 'Pak Budi', peran: 'pembimbing' }],
  tempat: [{ id: 't1', nama: 'CV Maju' }, { id: 't2', nama: 'PT Sinar' }],
  siswa: [
    { id: 's1', nama: 'Andi', kelas: 'XII RPL 1', pembimbing_id: 'g1', tempat_id: 't1', buku_jurnal: 'Sudah', mou: 'Sudah TTD dan kembali', ba: 'Sudah', bpjs: 'Terdaftar' },
    { id: 's2', nama: 'Citra', kelas: 'XII RPL 2', pembimbing_id: 'g1', tempat_id: 't1', buku_jurnal: 'Belum', mou: 'Belum', ba: 'Belum', bpjs: 'Belum terdaftar' },
    { id: 's3', nama: 'Dewi', kelas: 'XII RPL 1', pembimbing_id: 'g2', tempat_id: 't2' }
  ],
  kunjungan: [
    { siswa_id: 's1', jenis: 'penerjunan', tanggal: '2026-11-23' }, { siswa_id: 's1', jenis: 'monitoring', tanggal: '2026-12-20' },
    { siswa_id: 's3', jenis: 'penerjunan', tanggal: '2026-11-23' }, { siswa_id: 's3', jenis: 'penarikan', tanggal: '2027-05-01' }
  ],
  kejadian: [
    { id: 'k1', siswa_id: 's1', tanggal: '2026-12-01', butuh_bantuan: true, status: 'Proses', kejadian: 'Tempat tutup' },
    { id: 'k2', siswa_id: 's2', tanggal: '2026-11-25', butuh_bantuan: true, status: 'Proses', kejadian: 'Sakit' },
    { id: 'k3', siswa_id: 's2', tanggal: '2026-12-05', butuh_bantuan: true, status: 'Selesai', kejadian: 'Izin' },
    { id: 'k4', siswa_id: 's1', tanggal: '2026-12-02', butuh_bantuan: false, status: 'Proses', kejadian: 'Biasa' }
  ]
});

test('antreanBantuan: yang menunggu terlama dulu, hanya yang butuh bantuan', () => {
  const a = A.antreanBantuan(dasar(), '2026-12-10');
  assert.deepEqual(a.menunggu.map((x) => x.k.id), ['k2', 'k1']);
  assert.deepEqual(a.selesai.map((x) => x.k.id), ['k3']);
  assert.equal(a.menunggu[0].umur, 15);
  assert.equal(a.menunggu[0].pembimbing, 'Bu Ani, S.Pd.');
  assert.equal(a.menunggu[0].tempat, 'CV Maju');
});
test('umurHari tidak pernah negatif dan aman terhadap data kosong', () => {
  assert.equal(A.umurHari('2026-12-10', '2026-12-01'), 0);
  assert.equal(A.umurHari('', '2026-12-01'), 0);
  assert.equal(A.umurHari('2026-12-01', '2026-12-11'), 10);
});
test('keterlambatan: sejak kunjungan terakhir atau awal masa PKL, yang ditarik dilewati', () => {
  const r = A.keterlambatan(dasar(), '2027-01-30', 30);
  assert.deepEqual(r.map((g) => g.nama), ['Bu Ani, S.Pd.']);
  assert.equal(r[0].jumlah, 2);
  assert.equal(r[0].tempat[0].nama, 'CV Maju');
  assert.equal(r[0].tempat[0].jumlah, 2);
  assert.equal(r[0].tempat[0].hari, 68);
  assert.equal(r[0].tempat[0].terakhir, '');
});
test('keterlambatan: ambang lebih besar menyaring yang belum cukup lama', () => {
  assert.equal(A.keterlambatan(dasar(), '2027-01-30', 60)[0].jumlah, 1);
  assert.deepEqual(A.keterlambatan(dasar(), '2026-12-01', 30), []);
});
test('pesanPengingat memuat nama pendek, tempat, dan jumlah hari', () => {
  const g = A.keterlambatan(dasar(), '2027-01-30', 30)[0];
  const pesan = A.pesanPengingat(g, '2027-01-30', 30);
  assert.match(pesan, /^Yth\. Bapak\/Ibu Bu Ani,/);
  assert.match(pesan, /1\. CV Maju - 2 murid, belum pernah dikunjungi/);
  assert.match(pesan, /lebih dari 30 hari/);
  assert.match(pesan, /30 Jan 2027/);
});
test('rekapKelompok: hitungan per pembimbing', () => {
  const r = A.rekapKelompok(dasar(), 'pembimbing');
  assert.equal(r.judul[0], 'Pembimbing');
  const ani = r.baris.find((b) => b[0] === 'Bu Ani, S.Pd.');
  assert.deepEqual(ani.slice(1), ['2', '1', '1', '0', '1', '1', '1', '1', '1']);
  const budi = r.baris.find((b) => b[0] === 'Pak Budi');
  assert.deepEqual(budi.slice(1, 6), ['1', '1', '0', '1', '0']);
});
test('rekapKelompok per kelas dan per tempat mengelompokkan dengan benar', () => {
  assert.deepEqual(A.rekapKelompok(dasar(), 'kelas').baris.map((b) => [b[0], b[1]]), [['XII RPL 1', '2'], ['XII RPL 2', '1']]);
  assert.deepEqual(A.rekapKelompok(dasar(), 'tempat').baris.map((b) => [b[0], b[1]]), [['CV Maju', '2'], ['PT Sinar', '1']]);
});
test('rekapMurid: satu baris per murid urut kelas lalu nama, memuat tanggal dan kuota', () => {
  const r = A.rekapMurid(dasar());
  assert.deepEqual(r.baris.map((b) => b[0]), ['Andi', 'Dewi', 'Citra']);
  const andi = r.baris[0];
  assert.equal(andi[3], 'CV Maju');
  assert.equal(andi[5], '2026-11-23');
  assert.equal(andi[6], '1');
  assert.equal(andi[8], '2/10');
  assert.equal(r.judul.length, andi.length);
});
test('ringkasAudit: tambah, hapus, ganti sandi, dan ubah dengan nama pembimbing/tempat', () => {
  const kon = { profil: { g1: { nama: 'Bu Ani' }, g2: { nama: 'Pak Budi' } }, tempat: { t1: { nama: 'CV Maju' } } };
  assert.equal(A.ringkasAudit({ aksi: 'INSERT', tabel: 'kunjungan' }, kon), 'Menambah kunjungan');
  assert.equal(A.ringkasAudit({ aksi: 'DELETE', tabel: 'siswa' }, kon), 'Menghapus murid');
  assert.equal(A.ringkasAudit({ aksi: 'SANDI', tabel: 'profil' }, kon), 'Kata sandi diganti');
  const u = A.ringkasAudit({ aksi: 'UPDATE', tabel: 'siswa', perubahan: { pembimbing_id: ['g1', 'g2'], tempat_id: [null, 't1'], buku_jurnal: ['Belum', 'Sudah'] } }, kon);
  assert.match(u, /Pembimbing: Bu Ani → Pak Budi/);
  assert.match(u, /Tempat PKL: \(kosong\) → CV Maju/);
  assert.match(u, /Jurnal: Belum → Sudah/);
});
test('ringkasAudit meringkas perubahan yang terlalu banyak', () => {
  const p = {};
  for (let i = 1; i <= 7; i++) p['kolom' + i] = ['a', 'b'];
  assert.match(A.ringkasAudit({ aksi: 'UPDATE', tabel: 'siswa', perubahan: p }, null), /\(\+3 lagi\)$/);
});
test('tglIndo dan waktuLokal memformat tanggal dan waktu', () => {
  assert.equal(A.tglIndo('2026-12-05'), '5 Des 2026');
  assert.equal(A.tglIndo(''), '');
  assert.match(A.waktuLokal('2026-12-05T03:04:05Z'), /^2026-12-0[45] \d{2}:\d{2}$/);
  assert.equal(A.waktuLokal('bukan waktu'), 'bukan waktu');
});

/* ---------- data DUDI: kelengkapan dan tautan ---------- */
test('kurangTempat: hanya isian inti (alamat, kontak, pendamping)', () => {
  assert.deepEqual(A.kurangTempat({}), ['alamat', 'kontak', 'pendamping']);
  assert.deepEqual(A.kurangTempat({ alamat: 'a', kontak: ' ', pendamping: 'p' }), ['kontak']);
  assert.deepEqual(A.kurangTempat({ alamat: 'a', kontak: 'k', pendamping: 'p' }), []);
});
test('statusTautan: aktif, sudah diisi, kedaluwarsa, dicabut, tidak ada', () => {
  const sekarang = Date.parse('2026-12-10T00:00:00Z');
  assert.equal(A.statusTautan(undefined, sekarang), '');
  assert.equal(A.statusTautan({ kedaluwarsa: '2026-12-20T00:00:00Z', dicabut: false, dipakai_pada: null }, sekarang), 'Aktif sampai 20 Des 2026');
  assert.equal(A.statusTautan({ kedaluwarsa: '2026-12-20T00:00:00Z', dicabut: false, dipakai_pada: '2026-12-05T02:00:00Z' }, sekarang), 'Diisi DUDI 5 Des 2026');
  assert.equal(A.statusTautan({ kedaluwarsa: '2026-12-01T00:00:00Z', dicabut: false, dipakai_pada: null }, sekarang), 'Habis / dicabut');
  assert.equal(A.statusTautan({ kedaluwarsa: '2026-12-20T00:00:00Z', dicabut: true, dipakai_pada: '2026-12-05T02:00:00Z' }, sekarang), 'Pernah diisi DUDI 5 Des 2026');
});
test('kelasLencana untuk kelengkapan dan tautan DUDI', () => {
  assert.equal(A.kelasLencana('lengkap_dudi', 'Lengkap'), 'ok');
  assert.equal(A.kelasLencana('lengkap_dudi', 'Kurang: kontak'), 'warn');
  assert.equal(A.kelasLencana('tautan_dudi', 'Diisi DUDI 5 Des 2026'), 'ok');
  assert.equal(A.kelasLencana('tautan_dudi', 'Aktif sampai 20 Des 2026'), 'info');
  assert.equal(A.kelasLencana('tautan_dudi', 'Habis / dicabut'), 'warn');
  assert.equal(A.kelasLencana('tautan_dudi', ''), '');
});
test('tab Data DUDI memakai sumber tempat dan menyaring belum lengkap / lengkap', () => {
  const tab = A.definisiTab().find((x) => x.id === 'dudi');
  assert.equal(tab.sumber, 'tempat');
  assert.equal(tab.kolom[0][0], 'Tempat PKL');
  assert.equal(A.SARING.dudi.ambil({ alamat: 'a', kontak: 'k', pendamping: 'p' }), 'lengkap');
  assert.equal(A.SARING.dudi.ambil({ alamat: 'a' }), 'kurang');
  const konteks = A.buatKonteks({ profil: [], siswa: [], tempat: [{ id: 't1', nama: 'X' }], tautan: [{ tempat_id: 't1', kedaluwarsa: '2999-01-01T00:00:00Z', dicabut: false, dipakai_pada: null, dibuat_pada: 'b' }, { tempat_id: 't1', dicabut: true, dibuat_pada: 'a' }] });
  assert.equal(konteks.tautan.t1.dicabut, false);
  const baris = A.barisTab(tab, [{ id: 't1', nama: 'X', alamat: 'a' }], konteks)[0];
  assert.equal(baris[2], 'Kurang: kontak, pendamping');
  assert.match(baris[7], /^Aktif sampai/);
});
test('formulir tempat memuat isian tambahan DUDI', () => {
  const kolom = A.definisiForm('tempat', { profil: [], siswa: [], tempat: [], kunjungan: [], kejadian: [], laporan: [] }).fields.map((f) => f.k);
  for (const k of ['alamat', 'kontak', 'pendamping', 'jabatan_pendamping', 'email', 'bidang_usaha', 'jam_kerja']) assert.ok(kolom.includes(k), k);
});
test('ringkasAdmin menghitung DUDI yang belum lengkap sebagai perlu ditindaklanjuti', () => {
  const d = { profil: [], siswa: [], kunjungan: [], kejadian: [], tempat: [{ id: 'a', alamat: 'x', kontak: 'y', pendamping: 'z' }, { id: 'b' }] };
  const r = A.ringkasAdmin(d).find((x) => x[0] === 'DUDI belum lengkap datanya');
  assert.equal(r[1], 1);
  assert.equal(r[2], true);
});

test('daftarWalas: semua kelas dari murid + kelas lama yang masih punya wali, urut alami', () => {
  const r = A.daftarWalas({
    siswa: [{ kelas: 'XII RPL 2' }, { kelas: 'XII RPL 10' }, { kelas: 'XII RPL 2' }, { kelas: null }, { kelas: '  ' }],
    walas: [{ kelas: 'XII RPL 2', wali_id: 'g1' }, { kelas: 'XI LAMA', wali_id: 'g2' }]
  });
  assert.deepEqual(r, [
    { kelas: 'XI LAMA', jumlah: 0, wali_id: 'g2', varian: ['XI LAMA'] },
    { kelas: 'XII RPL 2', jumlah: 2, wali_id: 'g1', varian: ['XII RPL 2'] },
    { kelas: 'XII RPL 10', jumlah: 1, wali_id: '', varian: [] }
  ]);
  assert.deepEqual(A.daftarWalas({}), []);
});
test('tab Wali kelas ada di definisi tab admin', () => {
  assert.ok(A.definisiTab().some((t) => t.id === 'walas' && t.judul === 'Wali kelas'));
});

test('daftarWalas: penulisan kelas beda spasi/huruf besar-kecil dianggap satu kelas (seperti di database)', () => {
  const r = A.daftarWalas({
    siswa: [{ kelas: 'XII RPL 1' }, { kelas: 'XII RPL 1' }, { kelas: 'xii  rpl 1 ' }, { kelas: 'XII DKV 1' }],
    walas: [{ kelas: 'xii rpl 1', wali_id: 'g9' }]
  });
  assert.deepEqual(r.map((x) => [x.kelas, x.jumlah, x.wali_id]), [['XII DKV 1', 1, ''], ['XII RPL 1', 3, 'g9']]);
  assert.deepEqual(r[1].varian, ['xii rpl 1'], 'tulisan tersimpan dicatat agar bisa disatukan saat disimpan');
});

test('daftarWalas: dua penetapan untuk satu kelas (tulisan berbeda) tampil sebagai satu baris', () => {
  const r = A.daftarWalas({ siswa: [{ kelas: 'K 1' }], walas: [{ kelas: 'K 1', wali_id: 'g1' }, { kelas: 'k  1', wali_id: 'g2' }] });
  assert.equal(r.length, 1);
  assert.equal(r[0].wali_id, 'g1');
  assert.deepEqual(r[0].varian, ['K 1', 'k  1']);
});
