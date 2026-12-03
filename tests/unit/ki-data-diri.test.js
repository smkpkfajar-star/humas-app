'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../../src/assets/js/ki/data-diri.js');

const sah = { no_wa: '081234567890', ukuran_kaos: 'L', riwayat_penyakit: 'tidak ada', alergi_makanan: 'udang',
  obat_khusus: 'tidak ada', nama_ortu: 'Bu Ani', wa_ortu: '+62 812 3456 7890' };

test('rapikanNomor membuang spasi, titik, strip, kurung', () => {
  assert.equal(K.rapikanNomor('0812-3456 7890'), '081234567890');
  assert.equal(K.rapikanNomor(' (+62) 812.3456.7890 '), '+6281234567890');
  assert.equal(K.rapikanNomor(null), '');
});

test('validasi: isian sah dirapikan', () => {
  const h = K.validasi(sah);
  assert.deepEqual(h.galat, {});
  assert.equal(h.ok, true);
  assert.equal(h.nilai.wa_ortu, '+6281234567890');
});

test('validasi: tiap kolom salah ditandai sendiri', () => {
  const h = K.validasi(Object.assign({}, sah, { no_wa: '08123456', ukuran_kaos: 'XS', riwayat_penyakit: '   ', alergi_makanan: 'x'.repeat(501), obat_khusus: '', nama_ortu: 'n'.repeat(121), wa_ortu: '0812abc4567' }));
  assert.equal(h.ok, false);
  assert.deepEqual(Object.keys(h.galat).sort(), ['alergi_makanan', 'nama_ortu', 'no_wa', 'ukuran_kaos', 'wa_ortu']);
});

test('validasi: isian kesehatan yang dikosongkan disimpan sebagai "-"', () => {
  const h = K.validasi(Object.assign({}, sah, { riwayat_penyakit: '', alergi_makanan: '   ', obat_khusus: undefined }));
  assert.equal(h.ok, true);
  assert.deepEqual([h.nilai.riwayat_penyakit, h.nilai.alergi_makanan, h.nilai.obat_khusus], ['-', '-', '-']);
  assert.equal(K.lengkap(h.nilai), true);
});

test('validasi: nomor, ukuran, dan nama orang tua tetap wajib', () => {
  const h = K.validasi({});
  assert.deepEqual(Object.keys(h.galat).sort(), ['nama_ortu', 'no_wa', 'ukuran_kaos', 'wa_ortu']);
});

test('lengkap: semua tujuh isian terisi', () => {
  assert.equal(K.lengkap(sah), true);
  assert.equal(K.lengkap(Object.assign({}, sah, { obat_khusus: '' })), false);
  assert.equal(K.lengkap(null), false);
});

const daftar = [
  Object.assign({ murid_id: '1', nama: 'Ani', nis: '11', kelas: 'XI RPL 1', lengkap: true }, sah),
  Object.assign({ murid_id: '2', nama: '=1+1', nis: '12', kelas: 'XI RPL 2', lengkap: true }, sah, { ukuran_kaos: 'S', riwayat_penyakit: 'asma, "berat"', wa_ortu: '+6281234567890' }),
  { murid_id: '3', nama: 'Cici', nis: '13', kelas: 'XI RPL 1', lengkap: false }
];

test('saring: kata, kelas, dan status', () => {
  assert.deepEqual(K.saring(daftar, { kata: 'ani' }).map((b) => b.murid_id), ['1']);
  assert.deepEqual(K.saring(daftar, { kelas: 'XI RPL 1' }).map((b) => b.murid_id), ['1', '3']);
  assert.deepEqual(K.saring(daftar, { status: 'belum' }).map((b) => b.murid_id), ['3']);
  assert.deepEqual(K.saring(daftar, { status: 'lengkap' }).map((b) => b.murid_id), ['1', '2']);
  assert.equal(K.saring(daftar, {}).length, 3);
});

test('rekapKaos: urut ukuran, hanya yang lengkap', () => {
  assert.deepEqual(K.rekapKaos(daftar), [['S', 1], ['M', 0], ['L', 1], ['XL', 0], ['XXL', 0], ['XXXL', 0]]);
});

test('csv: rumus dinetralkan, kutip digandakan, nomor tetap teks', () => {
  const teks = K.csv(daftar);
  const baris = teks.split('\r\n');
  assert.equal(baris.length, 4);
  assert.match(baris[0], /"Kelas","NIS","Nama"/);
  assert.ok(teks.includes('"\'=1+1"'), 'nama berawalan = diberi apostrof');
  assert.ok(teks.includes('"asma, ""berat"""'));
  assert.ok(teks.includes('"0812 3456 7890"'), 'nol di depan tidak hilang di Excel');
  assert.ok(teks.includes('"\'+6281 2345 6789 0"'), 'nomor +62 tidak dibaca sebagai rumus');
  assert.match(baris[3], /"Belum lengkap"/);
});

function klien(jawab) {
  const kueri = [];
  const buat = (q) => {
    const b = {};
    for (const m of ['select', 'eq']) b[m] = (...a) => { q.saring.push([m, ...a]); return b; };
    b.upsert = (isi, opsi) => { q.aksi = 'upsert'; q.isi = isi; q.opsi = opsi; return b; };
    b.maybeSingle = () => b;
    b.then = (ok, no) => Promise.resolve(jawab(q)).then(ok, no);
    return b;
  };
  const baru = (tabel) => { const q = { tabel, saring: [], aksi: 'select' }; kueri.push(q); return q; };
  return {
    kueri,
    from: (t) => buat(baru(t)),
    rpc: (n, a) => { const q = baru('rpc:' + n); q.isi = a; return buat(q); },
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) }
  };
}

test('muatSaya: murid milik akun, status peserta, lalu data dirinya', async () => {
  const k = klien((q) => ({ data: q.tabel === 'murid' ? { id: 'm1', nama: 'Ani' } : q.tabel === 'ki_data_diri' ? sah : true, error: null }));
  const h = await K.muatSaya(k);
  assert.deepEqual(k.kueri.map((q) => q.tabel), ['murid', 'rpc:ki_peserta_aktif', 'ki_data_diri']);
  assert.deepEqual(k.kueri[0].saring.find((s) => s[0] === 'eq'), ['eq', 'akun_id', 'u1']);
  assert.deepEqual([h.murid.id, h.peserta, h.data.ukuran_kaos], ['m1', true, 'L']);
});

test('muatSaya: akun tanpa data murid -> bukan peserta, tanpa kueri lanjutan', async () => {
  const k = klien(() => ({ data: null, error: null }));
  const h = await K.muatSaya(k);
  assert.deepEqual([h.murid, h.peserta, h.data], [null, false, null]);
  assert.equal(k.kueri.length, 1);
});

test('simpan: upsert ki_data_diri per murid; galat diteruskan', async () => {
  const k = klien(() => ({ data: null, error: null }));
  await K.simpan(k, 'm1', K.validasi(sah).nilai);
  assert.deepEqual([k.kueri[0].tabel, k.kueri[0].aksi, k.kueri[0].isi.murid_id, k.kueri[0].opsi.onConflict], ['ki_data_diri', 'upsert', 'm1', 'murid_id']);
  await assert.rejects(K.simpan(klien(() => ({ data: null, error: { code: '42501' } })), 'm1', {}), (e) => e.code === '42501');
});

test('daftarPeserta memakai fungsi ki_daftar_peserta', async () => {
  const k = klien(() => ({ data: daftar, error: null }));
  assert.equal((await K.daftarPeserta(k)).length, 3);
  assert.equal(k.kueri[0].tabel, 'rpc:ki_daftar_peserta');
});

test('pesanGalat: database belum dipasang, tidak berhak, dan lainnya', () => {
  for (const kode of ['PGRST202', 'PGRST205', '42P01']) assert.match(K.pesanGalat({ code: kode }), /belum dipasang di database/);
  assert.match(K.pesanGalat({ code: '42501' }), /tidak berhak/);
  assert.match(K.pesanGalat({ code: '23514' }), /tidak memenuhi aturan/);
  assert.match(K.pesanGalat({ message: 'Failed to fetch' }), /koneksi/);
  assert.match(K.pesanGalat(new Error('x')), /Coba lagi/);
});

test('beranda: tiap peran punya rute sendiri', () => {
  assert.equal(K.beranda('siswa'), '/KI/siswa/');
  assert.equal(K.beranda('guru'), '/KI/guru/');
  assert.equal(K.beranda('admin'), '/KI/admin/');
  assert.equal(K.beranda(''), '/KI/masuk/');
});

test('halaman KI: /KI/ mengarahkan menurut peran; login siswa memakai nama pengguna dan keyboard huruf', () => {
  const fs = require('node:fs'), path = require('node:path');
  const baca = (f) => fs.readFileSync(path.join(__dirname, '../../src/KI', f), 'utf8');
  assert.match(baca('index.html'), /KIData\.beranda\(/);
  const masuk = baca('masuk/index.html');
  assert.match(masuk, /"label": "Nama pengguna"/);
  assert.doesNotMatch(masuk, /"mode": "numeric"/);
  assert.doesNotMatch(masuk, /inputmode="numeric"/, 'keyboard angka menghalangi nama pengguna berhuruf');
  for (const lama of ['data-diri', 'peserta']) assert.equal(fs.existsSync(path.join(__dirname, '../../src/KI', lama)), false, lama);
});

test('validasiSandi: lengkap, minimal 8 karakter, berbeda dari sandi sekarang, dan ulangannya sama', () => {
  assert.deepEqual(K.validasiSandi('lama-1234', 'baru-5678', 'baru-5678'), {});
  assert.ok(K.validasiSandi('', 'baru-5678', 'baru-5678').lama);
  assert.ok(K.validasiSandi('lama-1234', 'pendek', 'pendek').baru);
  assert.ok(K.validasiSandi('lama-1234', 'lama-1234', 'lama-1234').baru);
  assert.ok(K.validasiSandi('lama-1234', 'baru-5678', 'baru-5679').ulang);
});

const AKUN = [{ id: 'a', nama: 'Zaki', nomor_induk: 'zaki' }, { id: 'b', nama: 'Ani', nomor_induk: 'ani' }, { id: 'c', nama: 'Cici', nomor_induk: 'cici' }, { id: 'd', nama: 'Budi', nomor_induk: 'budi' }];
const ANGGOTA = [{ kelas: { nama: 'XI TSM 2' }, murid: { akun_id: 'a' } }, { kelas: { nama: 'XI DKV' }, murid: { akun_id: 'b' } }, { kelas: { nama: 'XI DKV' }, murid: { akun_id: 'd' } }, { kelas: { nama: 'XII RPL' }, murid: { akun_id: null } }];

test('gabungKelas: kelas menempel ke akun; urut kelas lalu nama; tanpa kelas di akhir', () => {
  const h = K.gabungKelas(AKUN, ANGGOTA);
  assert.deepEqual(h.map((a) => a.nama + ':' + a.kelas), ['Ani:XI DKV', 'Budi:XI DKV', 'Zaki:XI TSM 2', 'Cici:']);
});

test('saringAkun: menurut kelas, tanpa kelas, dan kata cari', () => {
  const h = K.gabungKelas(AKUN, ANGGOTA);
  const nama = (o) => K.saringAkun(h, o).map((a) => a.nama);
  assert.deepEqual(nama({ kelas: 'XI DKV' }), ['Ani', 'Budi']);
  assert.deepEqual(nama({ kelas: K.TANPA_KELAS }), ['Cici']);
  assert.deepEqual(nama({ kelas: 'XI DKV', kata: 'bud' }), ['Budi']);
  assert.deepEqual(nama({ kata: 'tsm' }), ['Zaki']);
  assert.equal(nama({}).length, 4);
});

test('saranPengguna: dari nama menjadi huruf kecil bertitik', () => {
  assert.equal(K.saranPengguna('  Ahmad  Nur-Hidayat '), 'ahmad.nur.hidayat');
  assert.equal(K.saranPengguna("M. Rizqi Ma'ruf"), 'm.rizqi.maruf');
  assert.equal(K.saranPengguna('Désy Ratna'), 'desy.ratna');
  assert.ok(K.saranPengguna('a'.repeat(80)).length <= 41);
  assert.equal(K.saranPengguna(''), '');
});

const akunSah = { peran: 'siswa', nama: 'Ani Contoh', pengguna: 'Ani.Contoh', kelas: 'k1', sandi: 'awal-1234' };
test('validasiAkun: siswa wajib berkelas, guru dan admin tidak; peran lain ditolak', () => {
  const h = K.validasiAkun(akunSah);
  assert.equal(h.ok, true);
  assert.equal(h.nilai.pengguna, 'ani.contoh');
  assert.ok(K.validasiAkun(Object.assign({}, akunSah, { kelas: '' })).galat.kelas);
  assert.equal(K.validasiAkun(Object.assign({}, akunSah, { peran: 'guru', kelas: '' })).ok, true);
  assert.equal(K.validasiAkun(Object.assign({}, akunSah, { peran: 'admin', kelas: '' })).ok, true);
  assert.ok(K.validasiAkun(Object.assign({}, akunSah, { peran: 'kepala' })).galat.peran);
  assert.deepEqual(Object.keys(K.validasiAkun({ peran: 'siswa', nama: ' ', pengguna: 'a b', sandi: 'pendek' }).galat).sort(), ['kelas', 'nama', 'pengguna', 'sandi']);
});

test('tambahAkun: siswa lewat ki_tambah_siswa, guru lewat app_akun_buat', async () => {
  const panggilan = [];
  const klien = { rpc: async (f, a) => { panggilan.push([f, a]); return { data: 'id', error: null }; } };
  await K.tambahAkun(klien, K.validasiAkun(akunSah).nilai);
  await K.tambahAkun(klien, K.validasiAkun(Object.assign({}, akunSah, { peran: 'guru' })).nilai);
  assert.deepEqual(panggilan[0], ['ki_tambah_siswa', { p_nama: 'Ani Contoh', p_pengguna: 'ani.contoh', p_sandi: 'awal-1234', p_kelas: 'k1' }]);
  assert.deepEqual(panggilan[1], ['app_akun_buat', { p_nomor_induk: 'ani.contoh', p_nama: 'Ani Contoh', p_peran: 'guru', p_sandi: 'awal-1234' }]);
  await K.tambahAkun(klien, K.validasiAkun(Object.assign({}, akunSah, { peran: 'admin' })).nilai);
  assert.equal(panggilan[2][0], 'app_akun_buat');
  assert.equal(panggilan[2][1].p_peran, 'admin');
  assert.match(K.pesanGalatAkun({ code: '23505' }), /sudah dipakai/);
});

test('catatPersetujuan: diam bila belum dipasang, selain itu galat diteruskan', async () => {
  const klien = (error) => ({ rpc: async () => ({ data: null, error }) });
  await K.catatPersetujuan(klien(null));
  await K.catatPersetujuan(klien({ code: 'PGRST202' }));
  await assert.rejects(() => K.catatPersetujuan(klien({ code: '42501' })));
});

test('daftarPersetujuan: null bila tabel belum ada', async () => {
  const klien = (r) => ({ from: () => ({ select: async () => r }) });
  assert.equal(await K.daftarPersetujuan(klien({ data: null, error: { code: 'PGRST205' } })), null);
  assert.deepEqual(await K.daftarPersetujuan(klien({ data: [{ murid_id: '1' }], error: null })), [{ murid_id: '1' }]);
});

test('csv: kolom waktu setuju di akhir', () => {
  const baris = K.csv([{ nama: 'Ani', disetujui_pada: '2026-12-03T03:00:00Z' }]).split('\r\n');
  assert.match(baris[0], /"Setuju pada"$/);
  assert.match(baris[1], /2026/);
});

test('gabungWali: guru dengan kelas yang diwalikan, bisa lebih dari satu atau tidak ada', () => {
  const h = K.gabungWali([{ id: 'g2', nama: 'Pak B' }, { id: 'g1', nama: 'Bu A' }], [{ nama: 'XI DKV', wali_id: 'g1' }, { nama: 'XII RPL', wali_id: 'g1' }, { nama: 'XI TSM', wali_id: null }]);
  assert.deepEqual(h.map((a) => a.nama + ':' + a.kelas), ['Bu A:XI DKV, XII RPL', 'Pak B:']);
  assert.deepEqual(K.saringAkun(h, { kelas: 'XII RPL' }).map((a) => a.nama), ['Bu A']);
  assert.deepEqual(K.saringAkun(h, { kelas: K.TANPA_KELAS }).map((a) => a.nama), ['Pak B']);
});

test('kelompokAkun: satu kelompok per kelas sesuai urutan daftar; tanpa kelas diberi nama', () => {
  const h = K.kelompokAkun(K.gabungKelas(AKUN, ANGGOTA));
  assert.deepEqual(h.map((g) => g.kelas + ':' + g.akun.map((a) => a.nama).join('+')), ['XI DKV:Ani+Budi', 'XI TSM 2:Zaki', 'Tanpa kelas:Cici']);
  assert.deepEqual(K.kelompokAkun([]), []);
});

/* ---- wajib ganti sandi (07-ki-sandi.sql) ---- */
function klienSandi({ baris = null, galatTabel = null, galatRpc = null } = {}) {
  const c = { rpc: [], masuk: 0, ubah: 0 };
  const q = { select: () => q, eq: () => q, maybeSingle: () => q, then: (ok, no) => Promise.resolve({ data: baris, error: galatTabel }).then(ok, no) };
  c.klien = {
    from: () => q,
    rpc: async (fn, arg) => { c.rpc.push([fn, arg]); return { data: null, error: galatRpc }; },
    auth: {
      getSession: async () => ({ data: { session: { user: { id: 'u1', email: 'a@humas.local' } } } }),
      signInWithPassword: async () => { c.masuk++; return { error: null }; },
      updateUser: async () => { c.ubah++; return { error: null }; }
    }
  };
  return c;
}
const BELUM = { code: 'PGRST205', message: 'tidak ada' };

test('wajibGantiSandi: ya bila masih tercatat; tidak bila sudah diganti atau 07 belum dipasang', async () => {
  assert.equal(await K.wajibGantiSandi(klienSandi({ baris: { akun_id: 'u1' } }).klien), true);
  assert.equal(await K.wajibGantiSandi(klienSandi().klien), false);
  assert.equal(await K.wajibGantiSandi(klienSandi({ galatTabel: BELUM }).klien), false);
  await assert.rejects(K.wajibGantiSandi(klienSandi({ galatTabel: { code: 'XX000', message: 'rusak' } }).klien));
});

test('daftarWajibSandi: daftar id akun; null bila belum dipasang', async () => {
  assert.deepEqual(await K.daftarWajibSandi(klienSandi({ baris: [{ akun_id: 's1' }] }).klien), ['s1']);
  assert.equal(await K.daftarWajibSandi(klienSandi({ galatTabel: BELUM }).klien), null);
});

test('gantiSandiSendiri: lewat fungsi database bila 07 terpasang', async () => {
  const c = klienSandi();
  await K.gantiSandiSendiri(c.klien, 'lama-1234', 'baru-5678');
  assert.deepEqual(c.rpc, [['ki_ganti_sandi', { p_lama: 'lama-1234', p_baru: 'baru-5678' }]]);
  assert.equal(c.ubah, 0);
});

test('gantiSandiSendiri: galat fungsi diberi pesan yang jelas, tanpa jalan lain', async () => {
  for (const [code, pola] of [['28P01', /sekarang salah/], ['23514', /berbeda/], ['XX000', /belum berhasil/]]) {
    const c = klienSandi({ galatRpc: { code, message: 'x' } });
    await assert.rejects(K.gantiSandiSendiri(c.klien, 'lama-1234', 'baru-5678'), (e) => e.untukPengguna && pola.test(e.message));
    assert.equal(c.ubah, 0);
  }
});

test('gantiSandiSendiri: sebelum 07 dipasang tetap memakai cara lama', async () => {
  const c = klienSandi({ galatRpc: { code: 'PGRST202', message: 'x' } });
  await K.gantiSandiSendiri(c.klien, 'lama-1234', 'baru-5678');
  assert.equal(c.masuk, 1);
  assert.equal(c.ubah, 1);
});

test('gantiSandiSendiri: guru dan admin (ditolak fungsi siswa) mengganti lewat pemeriksaan sandi lama', async () => {
  const panggilan = [];
  const klien = {
    auth: {
      getSession: async () => ({ data: { session: { user: { email: 'admin.satu@humas.local' } } } }),
      signInWithPassword: async (x) => (x.password === 'lama-1234' ? { error: null } : { error: { status: 400, message: 'Invalid login credentials' } }),
      updateUser: async (x) => { panggilan.push(x); return { error: null }; }
    },
    rpc: async () => ({ error: { code: '42501' } })
  };
  await assert.rejects(() => K.gantiSandiSendiri(klien, 'salah-000', 'baru-5678'), /Sandi sekarang salah/);
  assert.equal(panggilan.length, 0);
  await K.gantiSandiSendiri(klien, 'lama-1234', 'baru-5678');
  assert.deepEqual(panggilan, [{ password: 'baru-5678' }]);
});

test('akses admin: daftar null bila SQL 10 belum dipasang; beri/cabut lewat fungsi', async () => {
  const dari = (r) => ({ from: () => ({ select: async () => r }) });
  assert.equal(await K.daftarAksesAdmin(dari({ data: null, error: { code: 'PGRST205' } })), null);
  assert.deepEqual(await K.daftarAksesAdmin(dari({ data: [{ akun_id: 'g1' }], error: null })), ['g1']);
  const panggilan = [];
  await K.aturAksesAdmin({ rpc: async (f, a) => { panggilan.push([f, a]); return { error: null }; } }, 'g1', true);
  assert.deepEqual(panggilan, [['ki_atur_akses_admin', { p_akun: 'g1', p_beri: true }]]);
  assert.match(K.pesanGalatStatus({ code: '23514' }), /satu admin/);
});
