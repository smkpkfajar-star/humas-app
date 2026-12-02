/* Uji DOM halaman data diri KI (jsdom, tanpa jaringan, klien Supabase tiruan). */
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs');
const path = require('path');
const { cek, tunggu, tunda, hasil } = require('./harness.js');

const AKAR = path.resolve(__dirname, '../..');
const baca = (f) => fs.readFileSync(path.join(AKAR, f), 'utf8');
const SAH = { no_wa: '081234567890', ukuran_kaos: 'L', riwayat_penyakit: 'asma', alergi_makanan: 'udang', obat_khusus: 'tidak ada', nama_ortu: 'Bu Ani', wa_ortu: '081298765432' };
const KELAS = [{ id: 'k1', nama: 'XI RPL 1', wali_id: null, program_kelas: [{ aktif: true, program: { kode: 'ki' } }] }, { id: 'k9', nama: 'XII RPL 1', wali_id: null, program_kelas: [{ aktif: true, program: { kode: 'pkl' } }] }];
const GURU_AKUN = [{ id: 'g1', nama: 'Bu Guru' }];
const PESERTA = [
  Object.assign({ murid_id: 'm1', nis: '11', nama: 'Ani <b>', kelas: 'XI RPL 1', lengkap: true }, SAH),
  { murid_id: 'm2', nis: '12', nama: 'Budi', kelas: 'XI RPL 2', lengkap: false }
];

async function buka(file, skrip, { peran = 'siswa', peserta = true, data = null, daftar = PESERTA, galat = null } = {}) {
  const galatJs = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => galatJs.push(e.message));
  vc.on('error', (...a) => galatJs.push(a.map(String).join(' ')));
  const dom = new JSDOM(baca(file), { url: 'https://situs.uji/' + file.replace(/^src\//, '').replace('index.html', ''), runScripts: 'outside-only', virtualConsole: vc });
  const w = dom.window;
  const catatan = { upsert: [], hapus: [], wali: [], pindah: '', unduh: null };
  const klien = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
    rpc: async (fn) => galat ? { data: null, error: galat } : { data: fn === 'ki_peserta_aktif' ? peserta : daftar, error: null },
    from: (tabel) => {
      const q = { aksi: 'select' };
      const b = {};
      b.select = () => b; b.eq = (k, v) => { q.id = v; return b; }; b.maybeSingle = () => b;
      b.upsert = (isi) => { q.aksi = 'upsert'; catatan.upsert.push(isi); return b; };
      b.delete = () => { q.aksi = 'delete'; return b; };
      b.update = (isi) => { q.aksi = 'update'; q.isi = isi; return b; };
      b.order = () => b;
      b.then = (ok, no) => Promise.resolve().then(() => {
        if (galat) return { data: null, error: galat };
        if (q.aksi === 'delete') { catatan.hapus.push(q.id); return { data: [{}], error: null }; }
        if (q.aksi === 'upsert') return { data: null, error: null };
        if (q.aksi === 'update') { catatan.wali.push([q.id, q.isi.wali_id]); return { data: [{ id: q.id }], error: null }; }
        if (tabel === 'kelas') return { data: KELAS, error: null };
        if (tabel === 'akun') return { data: GURU_AKUN, error: null };
        return { data: tabel === 'murid' ? { id: 'm1', nama: 'Ani', nis: '11' } : data, error: null };
      }).then(ok, no);
      return b;
    }
  };
  w.KIAuth = { klien: () => klien, profil: async () => ({ id: 'u1', nama: 'Pengguna', peran }) };
  w.AUTH = { pasangKartuPengguna: () => {}, keluar: () => {}, sesi: () => ({ peran }) };
  w.KIPindah = (u) => { catatan.pindah = u; };
  w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  w.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); this.dispatchEvent(new w.Event('close')); };
  w.URL.createObjectURL = (blob) => { catatan.unduh = blob; return 'blob:uji'; };
  w.URL.revokeObjectURL = () => {};
  w.HTMLAnchorElement.prototype.click = function () { catatan.nama = this.download; };
  for (const s of skrip) w.eval(baca(s));
  return { w, d: w.document, catatan, galatJs };
}
const SISWA = ['src/assets/js/ki/data-diri.js', 'src/assets/js/ki/halaman-data-diri.js'];
const GURU = ['src/assets/js/ki/data-diri.js', 'src/assets/js/ki/halaman-peserta.js'];
const isi = (w, id, v) => { const el = w.document.getElementById(id); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); el.dispatchEvent(new w.Event('change', { bubbles: true })); };
const kirim = (w) => w.document.getElementById('form-data').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));

(async () => {
  /* ---- siswa ---- */
  let r = await buka('src/KI/siswa/index.html', SISWA);
  await tunggu(() => !r.d.getElementById('form-data').hidden);
  cek('siswa: formulir tampil, belum lengkap', !r.d.getElementById('form-data').hidden && /Belum lengkap/.test(r.d.getElementById('status').textContent));
  cek('siswa: tujuh isian berlabel', ['no_wa', 'ukuran_kaos', 'riwayat_penyakit', 'alergi_makanan', 'obat_khusus', 'nama_ortu', 'wa_ortu'].every((k) => r.d.querySelector('label[for="f-' + k + '"]')));
  cek('siswa: keterangan siapa yang bisa melihat', /wali kelas, dan admin Humas/.test(r.d.body.textContent));
  isi(r.w, 'f-no_wa', '123');
  kirim(r.w);
  await tunda(40);
  cek('siswa: isian salah ditandai dan tidak disimpan', r.catatan.upsert.length === 0 && !r.d.getElementById('e-no_wa').hidden && !r.d.getElementById('e-nama_ortu').hidden);
  isi(r.w, 'f-no_wa', '0812-3456 7890'); isi(r.w, 'f-ukuran_kaos', 'XL'); isi(r.w, 'f-nama_ortu', 'Bu Ani'); isi(r.w, 'f-wa_ortu', '081298765432');
  for (const k of ['riwayat_penyakit', 'alergi_makanan', 'obat_khusus']) r.d.getElementById('t-' + k).click();
  cek('siswa: tombol "Tidak ada" mengisi kolom kesehatan', r.d.getElementById('f-obat_khusus').value === 'Tidak ada');
  kirim(r.w);
  await tunggu(() => r.catatan.upsert.length === 1);
  cek('siswa: isian sah disimpan rapi untuk dirinya', r.catatan.upsert.length === 1 && r.catatan.upsert[0].murid_id === 'm1' && r.catatan.upsert[0].no_wa === '081234567890');
  cek('siswa: penanda menjadi Lengkap', await tunggu(() => /^Lengkap/.test(r.d.getElementById('status').textContent)));
  cek('siswa: tanpa galat JavaScript', r.galatJs.length === 0, r.galatJs.join(' || '));

  r = await buka('src/KI/siswa/index.html', SISWA, { data: SAH });
  await tunggu(() => !r.d.getElementById('form-data').hidden);
  cek('siswa: data lama terisi kembali', r.d.getElementById('f-riwayat_penyakit').value === 'asma' && r.d.getElementById('f-ukuran_kaos').value === 'L');

  r = await buka('src/KI/siswa/index.html', SISWA, { peserta: false });
  await tunggu(() => !r.d.getElementById('pesan').hidden);
  cek('siswa bukan peserta: pesan jelas tanpa formulir', /belum terdaftar sebagai peserta/.test(r.d.getElementById('pesan').textContent) && r.d.getElementById('form-data').hidden);

  r = await buka('src/KI/siswa/index.html', SISWA, { galat: { code: 'PGRST202', message: 'x' } });
  await tunggu(() => !r.d.getElementById('pesan').hidden);
  cek('database belum dipasang: pesan jelas', /belum dipasang di database/.test(r.d.getElementById('pesan').textContent) && r.d.getElementById('form-data').hidden);

  r = await buka('src/KI/siswa/index.html', SISWA, { peran: 'guru' });
  cek('guru di halaman siswa dialihkan ke berandanya', await tunggu(() => r.catatan.pindah === '/KI/guru/'), r.catatan.pindah);
  r = await buka('src/KI/siswa/index.html', SISWA, { peran: 'admin' });
  cek('admin di halaman siswa dialihkan ke berandanya', await tunggu(() => r.catatan.pindah === '/KI/admin/'), r.catatan.pindah);

  /* ---- guru / admin ---- */
  r = await buka('src/KI/guru/index.html', GURU, { peran: 'guru' });
  await tunggu(() => r.d.querySelectorAll('#tabel tbody tr').length === 2);
  cek('wali: dua baris dari fungsi database', r.d.querySelectorAll('#tabel tbody tr').length === 2);
  cek('wali: halaman guru tidak punya rekap, unduh, atau pengaturan wali', !r.d.getElementById('admin-area') && !r.d.getElementById('unduh') && !r.d.getElementById('wali'));
  cek('wali: teks dari database tidak menjadi HTML', !r.d.querySelector('#tabel tbody b') && /Ani <b>/.test(r.d.getElementById('tabel').textContent));
  isi(r.w, 'f-status', 'belum');
  cek('wali: saring belum lengkap', r.d.querySelectorAll('#tabel tbody tr').length === 1);
  isi(r.w, 'f-status', '');
  r.d.querySelector('#tabel tbody button').click();
  const dlg = r.d.querySelector('dialog[open]');
  cek('wali: rincian siswa tampil tanpa tombol hapus', !!dlg && /asma/.test(dlg.textContent) && ![...dlg.querySelectorAll('button')].some((b) => /Hapus/.test(b.textContent)));
  cek('wali: tanpa galat JavaScript', r.galatJs.length === 0, r.galatJs.join(' || '));

  r = await buka('src/KI/guru/index.html', GURU, { peran: 'guru', daftar: [] });
  await tunggu(() => !r.d.getElementById('kosong').hidden);
  cek('guru tanpa kelas: daftar kosong berpesan', /kelas yang Anda walikan/.test(r.d.getElementById('kosong').textContent));

  r = await buka('src/KI/admin/index.html', GURU, { peran: 'admin' });
  await tunggu(() => !r.d.getElementById('isi').hidden);
  await tunggu(() => r.d.querySelectorAll('#wali tbody tr').length > 0);
  cek('admin: daftar wali hanya kelas berprogram KI', r.d.querySelectorAll('#wali tbody tr').length === 1 && /XI RPL 1/.test(r.d.getElementById('wali').textContent));
  isi(r.w, 'wali-k1', 'g1');
  cek('admin: menetapkan wali menyimpan ke kelas', await tunggu(() => r.catatan.wali.length >= 1) && r.catatan.wali[0][0] === 'k1' && r.catatan.wali[0][1] === 'g1', JSON.stringify(r.catatan.wali));
  cek('admin: rekap ukuran kaos', /L\s*1/.test(r.d.getElementById('rekap').textContent), r.d.getElementById('rekap').textContent);
  r.d.getElementById('unduh').click();
  cek('admin: unduhan CSV dibuat', !!r.catatan.unduh && /^ki-data-peserta-\d{4}-\d{2}-\d{2}\.csv$/.test(r.catatan.nama), r.catatan.nama);
  r.d.querySelector('#tabel tbody button').click();
  const dl = r.d.querySelector('dialog[open]');
  [...dl.querySelectorAll('button')].find((b) => b.textContent === 'Hapus data').click();
  cek('admin: hapus meminta konfirmasi dulu', r.catatan.hapus.length === 0 && [...dl.querySelectorAll('button')].some((b) => b.textContent === 'Ya, hapus'));
  [...dl.querySelectorAll('button')].find((b) => b.textContent === 'Ya, hapus').click();
  cek('admin: data diri terhapus', await tunggu(() => r.catatan.hapus[0] === 'm1'), r.catatan.hapus.join());
  cek('admin: tanpa galat JavaScript', r.galatJs.length === 0, r.galatJs.join(' || '));

  for (const [halaman, peran, tujuan] of [['guru', 'siswa', '/KI/siswa/'], ['guru', 'admin', '/KI/admin/'], ['admin', 'guru', '/KI/guru/'], ['admin', 'siswa', '/KI/siswa/']]) {
    r = await buka('src/KI/' + halaman + '/index.html', GURU, { peran });
    cek(peran + ' di halaman ' + halaman + ' dialihkan ke ' + tujuan, await tunggu(() => r.catatan.pindah === tujuan) && r.d.querySelectorAll('#tabel tbody tr').length === 0, r.catatan.pindah);
  }

  console.log(hasil.join('\n'));
  console.log('Lolos: ' + hasil.filter((x) => x.startsWith('LOLOS')).length + ' / ' + hasil.length);
  process.exit(hasil.some((x) => x.startsWith('GAGAL')) ? 1 : 0);
})().catch((e) => { console.log(hasil.join('\n')); console.log('GALAT HARNESS:', e && e.stack); process.exit(1); });
