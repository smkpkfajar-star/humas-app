const test = require('node:test');
const assert = require('node:assert');
const P = require('../../src/assets/js/ki/pdf.js');

const A = { murid_id: 'a', nis: '11', nama: 'Ani', kelas: 'XI RPL 1', lengkap: true, no_wa: '081234567890', ukuran_kaos: 'L', riwayat_penyakit: 'asma', alergi_makanan: 'udang', obat_khusus: '-', nama_ortu: 'Bu Ani', wa_ortu: '081298765432', disetujui_pada: '2026-12-03T03:00:00Z' };
const B = { murid_id: 'b', nis: null, nama: 'Budi', kelas: 'XI DKV', lengkap: false };

test('susun: satu bagian per kelas, urut kelas, nomor mulai dari 1', () => {
  const h = P.susun([A, B], { persetujuan: true });
  assert.deepStrictEqual(h.bagian.map((g) => g.kelas), ['XI DKV', 'XI RPL 1']);
  assert.strictEqual(h.bagian[0].baris[0][0], '1');
  assert.strictEqual(h.bagian[1].baris[0][0], '1');
});

test('susun: seluruh isian siswa ada di baris, yang kosong ditulis strip', () => {
  const h = P.susun([A, B], { persetujuan: true });
  assert.deepStrictEqual(h.kepala, ['No', 'Nama', 'Nomor WA', 'Orang tua/wali', 'WA orang tua', 'Kaos', 'Riwayat penyakit', 'Alergi', 'Obat khusus', 'Data diri', 'Persetujuan']);
  const ani = h.bagian[1].baris[0];
  assert.strictEqual(ani[1], 'Ani\nNIS 11');
  assert.strictEqual(ani[3], 'Bu Ani');
  assert.strictEqual(ani[4].replace(/\D/g, ''), '081298765432');
  assert.deepStrictEqual(ani.slice(5, 10), ['L', 'asma', 'udang', '-', 'Lengkap']);
  assert.match(ani[10], /2026/);
  assert.deepStrictEqual(h.bagian[0].baris[0].slice(1), ['Budi', '-', '-', '-', '-', '-', '-', '-', 'Belum lengkap', 'Belum']);
});

test('susun: tanpa catatan persetujuan kolomnya tidak dibuat; ringkasan dihitung', () => {
  const h = P.susun([A, B], { persetujuan: false });
  assert.strictEqual(h.kepala.length, 10);
  assert.strictEqual(h.bagian[0].baris[0].length, 10);
  assert.strictEqual(h.ringkas, '2 siswa  |  1 data lengkap  |  1 belum lengkap');
  assert.match(P.susun([A, B], { persetujuan: true }).ringkas, /1 sudah menyetujui/);
});

test('susun: karakter di luar huruf PDF diganti agar tidak rusak', () => {
  const h = P.susun([Object.assign({}, A, { riwayat_penyakit: 'asma \u2014 \u201cringan\u201d \u{1F600}' })], {});
  assert.strictEqual(h.bagian[0].baris[0][6], 'asma - "ringan" ?');
});

test('namaBerkas menyebut kelas bila dipilih', () => {
  assert.strictEqual(P.namaBerkas('', '2026-12-03'), 'KI-data-peserta-2026-12-03.pdf');
  assert.strictEqual(P.namaBerkas('XI RPL 1', '2026-12-03'), 'KI-data-peserta-xi-rpl-1-2026-12-03.pdf');
});

test('alergi bersifat umum: tidak disebut alergi makanan di mana pun yang dilihat pengguna', () => {
  const fsx = require('node:fs'), path = require('node:path');
  const akar = path.resolve(__dirname, '../..');
  const berkas = ['src/KI/siswa/index.html', 'src/KI/guru/index.html', 'src/KI/admin/index.html', 'src/assets/js/ki/data-diri.js', 'src/assets/js/ki/panel.js', 'src/assets/js/ki/halaman-peserta.js', 'src/assets/js/ki/pdf.js'];
  for (const b of berkas) assert.doesNotMatch(fsx.readFileSync(path.join(akar, b), 'utf8'), /alergi makanan/i, b);
  const form = fsx.readFileSync(path.join(akar, 'src/KI/siswa/index.html'), 'utf8');
  assert.match(form, /for="f-alergi_makanan">Alergi</);
  assert.match(form, /id="f-alergi_makanan"[^>]*placeholder="[^"]*udara dingin/);
});
