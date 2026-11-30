'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../assets/js/pkl-admin.js');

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
