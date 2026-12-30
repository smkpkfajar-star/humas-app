'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../../src/assets/js/ki/panel.js');

const daftar = [
  { nama: 'Ani', kelas: 'XI RPL', lengkap: true, ukuran_kaos: 'L', riwayat_penyakit: 'Asma', alergi_makanan: 'tidak ada', obat_khusus: '-' },
  { nama: 'Budi', kelas: 'XI RPL', lengkap: true, ukuran_kaos: 'M', riwayat_penyakit: 'Tidak ada', alergi_makanan: 'TIDAK', obat_khusus: 'nihil' },
  { nama: 'Cici', kelas: 'XI DKV', lengkap: false }
];

test('menu: tiap peran berbeda', () => {
  const id = (p) => P.menuUntuk(p).map((m) => m.id);
  assert.deepEqual(id('siswa'), ['beranda', 'info', 'data', 'laporan', 'kartu', 'sandi']);
  assert.deepEqual(id('guru'), ['ringkasan', 'peserta', 'belum', 'laporan', 'kesehatan', 'cetak', 'sandi']);
  assert.deepEqual(id('admin'), ['ringkasan', 'info', 'tempat', 'laporan', 'peserta', 'kaos', 'kesehatan', 'wali', 'akun', 'unduh', 'sandi']);
  assert.deepEqual(id('lain'), []);
});

test('ringkas: total, lengkap, belum, dan per kelas urut', () => {
  const r = P.ringkas(daftar);
  assert.deepEqual([r.total, r.lengkap, r.belum], [3, 2, 1]);
  assert.deepEqual(r.perKelas, [{ kelas: 'XI DKV', total: 1, lengkap: 0 }, { kelas: 'XI RPL', total: 2, lengkap: 2 }]);
  assert.deepEqual(P.ringkas([]).perKelas, []);
});

test('catatanKesehatan: hanya yang berisi sesuatu selain "tidak ada"', () => {
  assert.deepEqual(P.catatanKesehatan(daftar).map((b) => b.nama), ['Ani']);
  assert.equal(P.punyaCatatan('Tidak ada.'), false);
  assert.equal(P.punyaCatatan('alergi udang'), true);
});

test('kaosPerKelas: kolom ukuran, baris per kelas, dan total', () => {
  const t = P.kaosPerKelas(daftar, ['S', 'M', 'L']);
  assert.deepEqual(t.judul, ['Kelas', 'S', 'M', 'L', 'Jumlah']);
  assert.deepEqual(t.baris, [['XI DKV', 0, 0, 0, 0], ['XI RPL', 0, 1, 1, 2], ['Total', 0, 1, 1, 2]]);
});

test('pesanPengingat: dikelompokkan per kelas, hanya yang belum lengkap', () => {
  const teks = P.pesanPengingat(daftar);
  assert.match(teks, /XI DKV/);
  assert.match(teks, /1\. Cici/);
  assert.doesNotMatch(teks, /Ani|Budi/);
  assert.equal(P.pesanPengingat(daftar.slice(0, 2)), '');
});

test('sandiAcak: 10 karakter tanpa huruf mirip', () => {
  for (let i = 0; i < 30; i++) assert.match(P.sandiAcak(), /^[A-HJ-NP-Za-km-z2-9]{10}$/);
});

test('halaman panel memuat menu sesuai peran', () => {
  for (const peran of ['siswa', 'guru', 'admin']) {
    const h = fs.readFileSync(path.join(__dirname, '../../src/KI', peran, 'index.html'), 'utf8');
    for (const m of P.menuUntuk(peran)) {
      assert.ok(h.includes('data-menu="' + m.id + '"'), peran + ' bagian ' + m.id);
    }
    assert.match(h, /assets\/js\/ki\/panel\.js/);
    assert.match(h, /family=Geist/, 'font sama dengan login dan panel PKL');
    assert.doesNotMatch(h, /tema-biru|kp__menu/);
    assert.match(h, /class="banner/);
  }
});

test('tiap menu punya ikon', () => {
  for (const p of ['siswa', 'guru', 'admin']) for (const m of P.menuUntuk(p)) assert.ok(P.IKON[m.id], p + ' ' + m.id);
});

test('hitungKesehatan: jumlah siswa berdata lengkap yang punya catatan, per jenis', () => {
  const d = [
    { lengkap: true, riwayat_penyakit: 'Asma', alergi_makanan: '-', obat_khusus: 'Inhaler' },
    { lengkap: true, riwayat_penyakit: 'tidak ada', alergi_makanan: 'Udang', obat_khusus: '-' },
    { lengkap: false, riwayat_penyakit: 'x' }
  ];
  assert.deepEqual(P.hitungKesehatan(d), [['Riwayat penyakit', 1], ['Alergi', 1], ['Obat khusus', 1]]);
});

test('menu admin: akun mencakup siswa dan guru', () => {
  assert.equal(P.menuUntuk('admin').find((m) => m.id === 'akun').label, 'Akun');
});

test('cetak: aturan cetak rekap PKL yang menyembunyikan semua isi dibatalkan untuk halaman KI', () => {
  const css = fs.readFileSync(path.join(__dirname, '../../src/assets/css/portal.css'), 'utf8');
  assert.match(css, /\.panel \.kp, \.panel \.kp \* \{ visibility: visible; \}/, 'kartu siswa dan daftar kelas');
  assert.match(css, /#cetak-akun, body\.mode-cetak-akun #cetak-akun \* \{ visibility: visible; \}/, 'lembar akun');
});

test('menu samping (KI dan PKL): lebar tetap dengan nama menu, tidak lagi diringkas menjadi ikon', () => {
  const css = fs.readFileSync(path.join(__dirname, '../../src/assets/css/portal.css'), 'utf8');
  assert.doesNotMatch(css, /\.rel:not\(\.rel--buka\)/);
  assert.doesNotMatch(css, /panel-ki/);
  assert.match(css, /body\.panel-aktif \.panel \{ --rel-w: 256px; grid-template-columns: 256px minmax\(0, 1fr\);/);
  for (const f of ['ki/panel.js', 'pkl/kepala.js']) assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '../../src/assets/js', f), 'utf8'), /rel--buka|panel-ki/, f);
});
