/* Uji DOM laporan KI dan tempat kunjungan (jsdom, tanpa jaringan, klien Supabase tiruan). */
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs');
const path = require('path');
const { cek, tunggu, tunda, hasil } = require('./harness.js');
const AKAR = path.resolve(__dirname, '../..');
const baca = (f) => fs.readFileSync(path.join(AKAR, f), 'utf8');
const KUNCI = ['profil_1', 'kegiatan_1', 'pelajaran_1', 'profil_2', 'kegiatan_2', 'pelajaran_2', 'kesimpulan', 'saran'];
const PENUH = Object.fromEntries(KUNCI.map((k) => [k, 'isi ' + k]));
const DUA = [{ urutan: 1, nama: 'PT <b>Satu</b>', alamat: 'Bantul', bidang: 'Percetakan', tanggal: '2027-02-08' }, { urutan: 2, nama: 'PT Dua' }];
const lap = (o) => Object.assign({ murid_id: 'm1', tahun_ajaran_id: 't1', nama: 'Ani', kelas: 'XI RPL 1', jurusan: 'RPL', batas: '2027-03-01', tempat: DUA, laporan: null }, o);
const DAFTAR = [
  { murid_id: 'm1', nis: '1', nama: 'Ani', kelas: 'XI RPL 1', status: 'terkirim', dikirim_pada: '2027-03-02T03:00:00Z', terlambat: true },
  { murid_id: 'm2', nis: '2', nama: 'Budi', kelas: 'XI RPL 2', status: 'belum', dikirim_pada: null, terlambat: false }
];

async function buka(peran, { data = lap(), galat = null, foto = {} } = {}) {
  const galatJs = [], c = { rpc: [], upsert: [], hapus: [] };
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => galatJs.push(e.message));
  const dom = new JSDOM(baca('src/KI/' + peran + '/index.html'), { url: 'https://situs.uji/KI/' + peran + '/', runScripts: 'outside-only', virtualConsole: vc });
  const w = dom.window;
  const klien = {
    rpc: async (fn, arg) => {
      c.rpc.push([fn, arg]);
      if (galat) return { data: null, error: galat };
      return { data: fn === 'ki_laporan_lihat' ? data : (fn === 'ki_laporan_daftar' ? DAFTAR.map((x) => ({ ...x })) : null), error: null };
    },
    from: (tabel) => {
      const b = { select: () => b, eq: () => b, order: () => b, maybeSingle: () => b, upsert: (v, o) => { c.upsert.push([tabel, v, o]); return b; } };
      b.then = (ok, no) => Promise.resolve(galat ? { data: null, error: galat } : {
        data: tabel === 'tahun_ajaran' ? { id: 't1' } : tabel === 'ki_info' ? { batas_laporan: '2027-03-01' }
          : tabel === 'ki_tempat' ? [{ jurusan: 'RPL', urutan: 1, nama: 'PT Satu' }]
          : tabel === 'kelas' ? ['RPL', 'DKV', 'RPL'].map((j, i) => ({ id: 'k' + i, nama: 'XI ' + j + i, jurusan: j, program_kelas: [{ aktif: true, program: { kode: 'ki' } }] })) : null, error: null
      }).then(ok, no);
      return b;
    },
    storage: { from: () => ({
      list: async (f) => ({ data: foto[f.slice(-1)] || [], error: null }),
      download: async () => ({ data: {}, error: null }),
      remove: async (a) => { c.hapus.push(a[0]); return { data: [{}], error: null }; }
    }) }
  };
  w.KIAuth = { klien: () => klien };
  w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  w.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); this.dispatchEvent(new w.Event('close')); };
  w.URL.createObjectURL = () => 'blob:uji';
  w.URL.revokeObjectURL = () => {};
  for (const s of ['data-diri', 'info', 'pdf', 'laporan', 'laporan-pdf', peran === 'siswa' ? 'halaman-laporan-siswa' : 'halaman-laporan']) w.eval(baca('src/assets/js/ki/' + s + '.js'));
  const g = (id) => w.document.getElementById(id);
  return { w, c, g, galatJs, d: w.document, panggil: (fn) => c.rpc.filter((x) => x[0] === fn),
    tulis: (id, v) => { g(id).value = v; g(id).dispatchEvent(new w.Event('input', { bubbles: true })); },
    klik: (teks, dalam) => [...(dalam || w.document).querySelectorAll('button')].find((b) => b.textContent === teks).click() };
}

(async () => {
  /* ---- siswa ---- */
  let r = await buka('siswa', { foto: { 1: [{ name: 'a.jpg' }, { name: 'b.jpg' }, { name: 'c.jpg' }] } });
  await tunggu(() => r.g('l-deret-1') && r.g('l-deret-1').children.length === 3);
  cek('siswa: dua tempat jurusannya muncul otomatis, bukan sebagai HTML', /PT <b>Satu<\/b>/.test(r.g('l-isian').textContent) && /PT Dua/.test(r.g('l-isian').textContent) && !r.g('l-isian').querySelector('b'));
  cek('siswa: delapan isian berlabel dan batas tampil', KUNCI.every((k) => r.d.querySelector('label[for="l-' + k + '"]')) && /1 Maret 2027/.test(r.g('l-batas').textContent));
  cek('siswa: tiga foto menutup tombol tambah tempat itu saja', r.g('l-foto-1').hidden && !r.g('l-foto-2').hidden);
  r.klik('Hapus', r.g('l-deret-1'));
  cek('siswa: hapus foto meminta konfirmasi', r.c.hapus.length === 0);
  r.klik('Ya, hapus', r.g('l-deret-1'));
  await tunda(30);
  cek('siswa: foto terhapus', r.c.hapus.join() === 'm1/t1/1/a.jpg' && r.g('l-deret-1').children.length === 2 && !r.g('l-foto-1').hidden);
  r.tulis('l-profil_1', ' halo ');
  r.g('l-pdf').click();
  cek('siswa: PDF ditahan selama ada perubahan yang belum disimpan', /Simpan draf dulu/.test(r.g('l-galat').textContent));
  r.klik('Simpan draf');
  await tunda(30);
  cek('siswa: draf tersimpan walau belum lengkap', r.panggil('ki_laporan_simpan').length === 1 && r.panggil('ki_laporan_simpan')[0][1].p_kirim === false && r.panggil('ki_laporan_simpan')[0][1].p_isi.profil_1 === 'halo' && r.g('l-status').textContent === 'Draf');
  r.klik('Kirim laporan');
  await tunda(30);
  cek('siswa: belum lengkap tidak dikirim dan ditandai', r.panggil('ki_laporan_simpan').length === 1 && !r.g('el-saran').hidden && r.g('el-profil_1').hidden);
  KUNCI.forEach((k) => r.tulis('l-' + k, 'isi ' + k));
  r.klik('Kirim laporan');
  await tunda(20);
  cek('siswa: kirim meminta konfirmasi', r.panggil('ki_laporan_simpan').length === 1 && /tidak bisa diubah/.test(r.d.querySelector('dialog').textContent));
  r.klik('Ya, kirim');
  await tunda(30);
  cek('siswa: terkirim lalu terkunci', r.panggil('ki_laporan_simpan')[1][1].p_kirim === true && r.g('l-status').textContent === 'Terkirim' && r.g('l-kirim').hidden && r.g('l-saran').readOnly && r.g('l-foto-2').hidden);
  cek('siswa: tanpa galat JavaScript', r.galatJs.length === 0, r.galatJs.join());

  r = await buka('siswa', { data: lap({ laporan: { ...PENUH, status: 'perbaikan', catatan: 'Lengkapi profil' } }) });
  await tunggu(() => !r.g('form-laporan').hidden);
  cek('siswa: catatan perbaikan tampil dan isian terbuka lagi', !r.g('l-catatan').hidden && /Lengkapi profil/.test(r.g('l-catatan').textContent) && !r.g('l-saran').readOnly && r.g('l-saran').value === 'isi saran');

  r = await buka('siswa', { data: lap({ tempat: [], laporan: { ...PENUH, status: 'draf', catatan: '' } }) });
  await tunggu(() => !r.g('form-laporan').hidden);
  r.klik('Kirim laporan');
  await tunda(20);
  cek('siswa: tempat belum diatur, tidak bisa dikirim', !r.g('l-siap').hidden && r.panggil('ki_laporan_simpan').length === 0 && /belum mengatur/.test(r.g('l-galat').textContent));

  r = await buka('siswa', { galat: { code: 'PGRST202' } });
  await tunda(30);
  cek('siswa: sebelum SQL dipasang ada penjelasan', /belum dibuka Humas/.test(r.g('l-ket').textContent) && r.g('form-laporan').hidden);

  /* ---- guru ---- */
  r = await buka('guru', { data: lap({ laporan: { ...PENUH, status: 'terkirim', catatan: '' } }) });
  await tunggu(() => !r.g('lap-isi').hidden);
  cek('guru: status dan keterlambatan tampil', /Ani.*Terkirim.*terlambat/.test(r.g('lap-tabel').textContent) && /Belum mulai/.test(r.g('lap-tabel').textContent), r.g('lap-tabel').textContent);
  r.tulis('lap-kelas', 'XI RPL 2');
  cek('guru: saringan kelas', r.d.querySelectorAll('#lap-tabel tbody tr').length === 1);
  r.tulis('lap-kelas', '');
  r.klik('Periksa');
  await tunggu(() => !!r.d.querySelector('dialog'));
  const dlg = r.d.querySelector('dialog');
  cek('guru: seluruh isi laporan terbaca', KUNCI.every((k) => dlg.textContent.includes('isi ' + k)) && !dlg.querySelector('b'));
  r.klik('Perlu perbaikan', dlg);
  cek('guru: perbaikan wajib bercatatan', r.panggil('ki_laporan_periksa').length === 0 && /Tulis dulu/.test(dlg.textContent));
  r.tulis('lap-catatan', 'Tambah foto');
  r.klik('Perlu perbaikan', dlg);
  await tunda(30);
  const p = r.panggil('ki_laporan_periksa')[0][1];
  cek('guru: permintaan perbaikan dikirim dan tabel diperbarui', p.p_murid === 'm1' && p.p_status === 'perbaikan' && p.p_catatan === 'Tambah foto' && !r.d.querySelector('dialog') && /Perlu perbaikan/.test(r.g('lap-tabel').textContent));
  cek('guru: tanpa galat JavaScript', r.galatJs.length === 0, r.galatJs.join());

  /* ---- admin ---- */
  r = await buka('admin', { data: lap({ laporan: { ...PENUH, status: 'terkirim', catatan: '' } }) });
  await tunggu(() => !r.g('lap-isi').hidden && r.g('tempat-isi').children.length === 3);
  cek('admin: satu formulir per jurusan KI, isi lama termuat', [...r.d.querySelectorAll('#tempat-isi h3')].map((h) => h.textContent).join() === 'Jurusan DKV,Jurusan RPL' && r.g('t-1-1-nama').value === 'PT Satu' && r.g('t-batas').value === '2027-03-01');
  r.tulis('t-1-2-nama', ' PT Dua ');
  r.tulis('t-1-2-tanggal', '2027-02-09');
  r.klik('Simpan RPL');
  await tunda(30);
  const u = r.c.upsert[0];
  cek('admin: dua tempat jurusan disimpan sekaligus', u[0] === 'ki_tempat' && u[1].length === 2 && u[1][1].nama === 'PT Dua' && u[1][1].tanggal === '2027-02-09' && u[1][0].nama === 'PT Satu' && u[1].every((t) => t.jurusan === 'RPL' && t.tahun_ajaran_id === 't1'), JSON.stringify(u));
  r.tulis('t-batas', '');
  r.klik('Simpan batas');
  await tunda(30);
  cek('admin: batas pengumpulan bisa dikosongkan tanpa menyentuh Info KI lain', JSON.stringify(r.c.upsert[1][1]) === '{"tahun_ajaran_id":"t1","batas_laporan":null}');
  r.klik('Lihat');
  await tunggu(() => !!r.d.querySelector('dialog'));
  cek('admin: hanya memantau', !/Terima|Perlu perbaikan/.test([...r.d.querySelectorAll('dialog button')].map((b) => b.textContent).join()));
  r = await buka('admin', { galat: { code: 'PGRST205' } });
  await tunda(30);
  cek('admin: diberi tahu SQL yang harus dijalankan', /13-ki-laporan\.sql/.test(r.g('tempat-ket').textContent) && /13-ki-laporan\.sql/.test(r.g('lap-galat').textContent));
  cek('admin: tanpa galat JavaScript', r.galatJs.length === 0, r.galatJs.join());
  console.log(hasil.join('\n'));
  console.log('Lolos: ' + hasil.filter((x) => x.startsWith('LOLOS')).length + ' / ' + hasil.length);
  process.exit(hasil.some((x) => x.startsWith('GAGAL')) ? 1 : 0);
})().catch((e) => { console.log(hasil.join('\n')); console.log('GALAT HARNESS:', e && e.stack); process.exit(1); });
