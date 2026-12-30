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
const SISWA_AKUN = [{ id: 's1', nama: 'Ani', nomor_induk: 'ani.contoh' }, { id: 's2', nama: 'Budi', nomor_induk: 'budi.contoh' }];
const PESERTA = [
  Object.assign({ murid_id: 'm1', nis: '11', nama: 'Ani <b>', kelas: 'XI RPL 1', lengkap: true }, SAH),
  { murid_id: 'm2', nis: '12', nama: 'Budi', kelas: 'XI RPL 2', lengkap: false }
];

async function buka(file, skrip, { peran = 'siswa', peserta = true, data = null, daftar = PESERTA, galat = null, wajib = null, info = null, nonaktif = null, akses = null, rangkap = false } = {}) {
  const galatJs = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => galatJs.push(e.message));
  vc.on('error', (...a) => galatJs.push(a.map(String).join(' ')));
  const dom = new JSDOM(baca(file), { url: 'https://situs.uji/' + file.replace(/^src\//, '').replace('index.html', ''), runScripts: 'outside-only', virtualConsole: vc });
  const w = dom.window;
  const catatan = { kelola: [], info: [], gantiDb: [], setuju: 0, akunBaru: [], urutan: [], upsert: [], hapus: [], wali: [], sandi: [], masuk: [], ubahSandi: [], pindah: '', unduh: null, cetak: 0 };
  const klien = {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: 'u1', email: 'ani.contoh@humas.local' } } } }),
      signInWithPassword: async (x) => { catatan.masuk.push(x); return x.password === 'lama-1234' ? { data: {}, error: null } : { data: {}, error: { status: 400, message: 'Invalid login credentials' } }; },
      updateUser: async (x) => { catatan.ubahSandi.push(x); return { data: {}, error: null }; }
    },
    rpc: async (fn, arg) => {
      if (galat) return { data: null, error: galat };
      if (fn === 'ki_ganti_sandi') {
        if (!wajib) return { data: null, error: { code: peran === 'siswa' ? 'PGRST202' : '42501' } };
        catatan.gantiDb.push(arg);
        return { data: null, error: arg.p_lama === 'lama-1234' ? null : { code: '28P01' } };
      }
      if (fn === 'ki_akun_ubah' || fn === 'ki_akun_aktifkan' || fn === 'ki_atur_akses_admin') { catatan.kelola.push([fn, arg]); return { data: null, error: arg.p_nama === 'Gagal' ? { code: '23503' } : null }; }
      if (fn === 'ki_setujui') { catatan.setuju++; catatan.urutan.push('setuju'); return { data: null, error: null }; }
      if (fn === 'ki_tambah_siswa' || fn === 'app_akun_buat') { catatan.akunBaru.push([fn, arg]); return arg.p_pengguna === 'sudah.ada' ? { data: null, error: { code: '23505' } } : { data: 'baru', error: null }; }
      if (fn === 'app_akun_ganti_sandi') { catatan.sandi.push(arg); return { data: null, error: null }; }
      return { data: fn === 'ki_peserta_aktif' ? peserta : daftar, error: null };
    },
    from: (tabel) => {
      const q = { aksi: 'select' };
      const b = {};
      b.select = (k) => { if (q.aksi === 'select') q.kolom = k; return b; }; b.eq = (k, v) => { q.id = v; return b; }; b.maybeSingle = () => b;
      b.upsert = (isi) => { q.aksi = 'upsert'; if (tabel === 'ki_info') { catatan.info.push(isi); return b; } catatan.urutan.push('simpan'); catatan.upsert.push(isi); return b; };
      b.delete = () => { q.aksi = 'delete'; return b; };
      b.update = (isi) => { q.aksi = 'update'; q.isi = isi; return b; };
      b.order = () => b;
      b.then = (ok, no) => Promise.resolve().then(() => {
        if (galat) return { data: null, error: galat };
        if (q.aksi === 'delete') { catatan.hapus.push(q.id); return { data: [{}], error: null }; }
        if (q.aksi === 'upsert') return { data: null, error: null };
        if (q.aksi === 'update') { catatan.wali.push([q.id, q.isi.wali_id]); return { data: [{ id: q.id }], error: null }; }
        if (tabel === 'ki_wajib_sandi') {
          if (!wajib) return { data: null, error: { code: 'PGRST205' } };
          const baris = wajib.map((id) => ({ akun_id: id }));
          return { data: q.id ? (baris.find((x) => x.akun_id === q.id) || null) : baris, error: null };
        }
        if (tabel === 'ki_akses_admin') return akses ? { data: akses.map((id) => ({ akun_id: id })), error: null } : { data: null, error: { code: 'PGRST205' } };
        if (tabel === 'ki_akun_nonaktif') return nonaktif ? { data: nonaktif.map((id) => ({ akun_id: id })), error: null } : { data: null, error: { code: 'PGRST205' } };
        if (tabel === 'ki_info') return info === 'belum' ? { data: null, error: { code: 'PGRST205' } } : { data: info, error: null };
        if (tabel === 'tahun_ajaran') return { data: { id: 't1' }, error: null };
        if (tabel === 'ki_persetujuan') return { data: [{ murid_id: 'm1', disetujui_pada: '2026-12-03T03:00:00Z' }], error: null };
        if (tabel === 'kelas' && /^nama, wali_id/.test(q.kolom || '')) return { data: [{ nama: 'XI RPL 1', wali_id: 'g1' }], error: null };
        if (tabel === 'akun' && q.id === 'guru' && /nomor_induk/.test(q.kolom || '')) return { data: [{ id: 'g1', nama: 'Bu Guru', nomor_induk: 'bu.guru' }, { id: 'g2', nama: 'Pak Baru', nomor_induk: 'pak.baru' }], error: null };
        if (tabel === 'kelas') return { data: KELAS, error: null };
        if (tabel === 'akun' && q.id === 'admin') return { data: [{ id: 'a1', nama: 'Admin Satu', nomor_induk: 'admin.satu' }], error: null };
        if (tabel === 'akun') return { data: q.id === 'siswa' ? SISWA_AKUN : GURU_AKUN, error: null };
        if (tabel === 'keanggotaan_kelas' && /murid\(/.test(q.kolom || '')) return { data: [{ kelas: { nama: 'XI RPL 1' }, murid: { akun_id: 's1' } }, { kelas: { nama: 'XI DKV' }, murid: { akun_id: 's2' } }], error: null };
        if (tabel === 'keanggotaan_kelas') return { data: { kelas: { nama: 'XI RPL 1' } }, error: null };
        return { data: tabel === 'murid' ? { id: 'm1', nama: 'Ani', nis: '11' } : data, error: null };
      }).then(ok, no);
      return b;
    }
  };
  w.KIAuth = { klien: () => klien, profil: async () => ({ id: 'u1', nama: 'Pengguna', peran, rangkap }) };
  w.AUTH = { pasangKartuPengguna: () => {}, keluar: () => { catatan.keluar = true; }, sesi: () => ({ peran, nama: 'Pengguna Uji' }) };
  w.KIPindah = (u) => { catatan.pindah = u; };
  w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  w.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); this.dispatchEvent(new w.Event('close')); };
  w.URL.createObjectURL = (blob) => { catatan.unduh = blob; return 'blob:uji'; };
  w.URL.revokeObjectURL = () => {};
  w.print = () => { catatan.cetak++; };
  w.scrollTo = () => {}; /* jsdom tidak mengimplementasikan */
  w.HTMLAnchorElement.prototype.click = function () { catatan.nama = this.download; };
  for (const s of skrip) w.eval(baca(s));
  return { w, d: w.document, catatan, galatJs };
}
const SISWA = ['src/assets/js/ki/data-diri.js', 'src/assets/js/ki/panel.js', 'src/assets/js/ki/info.js', 'src/assets/js/ki/sandi.js', 'src/assets/js/ki/halaman-data-diri.js'];
const GURU = ['src/assets/js/ki/data-diri.js', 'src/assets/js/ki/panel.js', 'src/assets/js/ki/excel.js', 'src/assets/js/ki/pdf.js', 'src/assets/js/ki/info.js', 'src/assets/js/ki/sandi.js', 'src/assets/js/ki/halaman-peserta.js', 'src/assets/js/ki/halaman-info.js'];
const tampil = (d) => [...d.querySelectorAll('[data-menu]')].filter((x) => !x.hidden).map((x) => x.getAttribute('data-menu')).join(',');
const menu = async (r, h) => { r.w.location.hash = '#' + h; r.w.dispatchEvent(new r.w.HashChangeEvent('hashchange')); await tunda(30); };
const isi = (w, id, v) => { const el = w.document.getElementById(id); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); el.dispatchEvent(new w.Event('change', { bubbles: true })); };
const kirim = (w) => w.document.getElementById('form-data').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
const persetujuan = (w) => w.document.querySelector('dialog.kp-setuju');
const jawab = async (w, teks) => { await tunggu(() => !!persetujuan(w)); [...persetujuan(w).querySelectorAll('button')].find((b) => b.textContent === teks).click(); };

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
  cek('siswa: isian salah ditandai dan tidak disimpan', !persetujuan(r.w) && r.catatan.upsert.length === 0 && !r.d.getElementById('e-no_wa').hidden && !r.d.getElementById('e-nama_ortu').hidden);
  isi(r.w, 'f-no_wa', '0812-3456 7890'); isi(r.w, 'f-ukuran_kaos', 'XL'); isi(r.w, 'f-nama_ortu', 'Bu Ani'); isi(r.w, 'f-wa_ortu', '081298765432');
  cek('siswa: tanpa tombol "Tidak ada"; ada penjelasan boleh dikosongkan', !r.d.querySelector('[data-isi]') && /boleh dikosongkan/i.test(r.d.getElementById('form-data').textContent));
  kirim(r.w);
  await tunda(30);
  const t = persetujuan(r.w);
  cek('siswa: sebelum menyimpan muncul pop up persetujuan', !!t && t.hasAttribute('open') && /kelancaran Kunjungan Industri/.test(t.textContent) && [...t.querySelectorAll('button')].map((b) => b.textContent).join(',') === 'Tidak setuju,Setuju' && r.catatan.upsert.length === 0);
  await jawab(r.w, 'Tidak setuju');
  await tunda(40);
  cek('siswa: tidak setuju tidak dicatat', r.catatan.setuju === 0);
  cek('siswa: tidak setuju berarti tidak disimpan dan isian tetap ada', r.catatan.upsert.length === 0 && !persetujuan(r.w) && !r.d.querySelector('dialog.kp-proses') && /belum disimpan/i.test(r.d.getElementById('galat').textContent) && r.d.getElementById('f-nama_ortu').value === 'Bu Ani' && !r.d.getElementById('simpan').disabled);
  kirim(r.w);
  await jawab(r.w, 'Setuju');
  const popup = () => r.d.querySelector('dialog.kp-proses');
  cek('siswa: saat menyimpan muncul pop up proses', !!popup() && popup().hasAttribute('open') && /Menyimpan/.test(popup().textContent));
  await tunggu(() => r.catatan.upsert.length === 1);
  cek('siswa: persetujuan dicatat di database sebelum data disimpan', r.catatan.setuju === 1 && r.catatan.urutan.join(',') === 'setuju,simpan', r.catatan.urutan.join(','));
  cek('siswa: pop up berubah menjadi berhasil', await tunggu(() => !!popup() && /berhasil disimpan/i.test(popup().textContent)));
  cek('siswa: setelah berhasil pop up tertutup dan pindah ke Kartu Saya', await tunggu(() => !popup() && tampil(r.d) === 'kartu'), tampil(r.d));
  cek('siswa: kartu mengajak memeriksa dan memberi jalan untuk mengubah', /Periksa/.test(r.d.querySelector('[data-menu="kartu"]').textContent) && !!r.d.querySelector('[data-menu="kartu"] a[href="#data"]'));
  await menu(r, 'beranda');
  cek('siswa: isian sah disimpan rapi untuk dirinya', r.catatan.upsert.length === 1 && r.catatan.upsert[0].murid_id === 'm1' && r.catatan.upsert[0].no_wa === '081234567890');
  cek('siswa: penanda menjadi Lengkap', await tunggu(() => /^Lengkap/.test(r.d.getElementById('status').textContent)));
  cek('siswa: kerangka sama dengan panel PKL (sidebar, nama, bilah atas)', r.d.body.classList.contains('panel-aktif') && !!r.d.querySelector('.panel > aside.rel') && /Pengguna Uji/.test(r.d.querySelector('.rel__pengguna').textContent) && !!r.d.querySelector('.panel__bar .panel__menu') && !!r.d.querySelector('.panel__isi > main'));
  r.d.querySelector('.panel__menu').click();
  cek('siswa: tombol menu membuka sidebar di layar kecil', r.d.body.classList.contains('rel-buka'));
  r.d.querySelector('.rel__latar').click();
  cek('siswa: judul mengikuti menu aktif', r.d.getElementById('judul').textContent === 'Beranda');
  cek('siswa: panel dengan enam menu, awalnya Beranda', r.d.querySelectorAll('.rel__item').length === 6 && tampil(r.d) === 'beranda', tampil(r.d));
  cek('siswa: beranda memuat nama dan kelas', /Ani/.test(r.d.getElementById('info').textContent) && /XI RPL 1/.test(r.d.getElementById('info').textContent), r.d.getElementById('info').textContent);
  await menu(r, 'data');
  cek('siswa: menu Data Diri menampilkan formulir', tampil(r.d) === 'data' && r.d.querySelector('.rel__item[aria-current="page"]').getAttribute('href') === '#data');
  await menu(r, 'kartu');
  cek('siswa: kartu memuat data yang baru disimpan', /Bu Ani/.test(r.d.getElementById('kartu-isi').textContent) && /XL/.test(r.d.getElementById('kartu-isi').textContent), r.d.getElementById('kartu-isi').textContent);
  cek('siswa: judul berganti ke Kartu Saya', r.d.getElementById('judul').textContent === 'Kartu Saya');
  r.d.getElementById('cetak-kartu').click();
  cek('siswa: tombol cetak kartu memanggil print', r.catatan.cetak === 1);
  await menu(r, 'sandi');
  cek('siswa: menu Ganti Sandi menampilkan formulirnya', tampil(r.d) === 'sandi' && !!r.d.getElementById('form-sandi') && r.d.getElementById('judul').textContent === 'Ganti Sandi');
  const ganti = async (a, b, c) => { isi(r.w, 's-lama', a); isi(r.w, 's-baru', b); isi(r.w, 's-ulang', c); r.d.getElementById('form-sandi').dispatchEvent(new r.w.Event('submit', { bubbles: true, cancelable: true })); await tunda(40); };
  await ganti('lama-1234', 'baru-5678', 'beda-0000');
  cek('sandi: ulangan berbeda ditolak tanpa menghubungi server', !r.d.getElementById('es-ulang').hidden && r.catatan.masuk.length === 0 && r.catatan.ubahSandi.length === 0);
  await ganti('salah-1234', 'baru-5678', 'baru-5678');
  cek('sandi: sandi sekarang salah, sandi tidak diubah', /sekarang salah/.test(r.d.getElementById('s-galat').textContent) && !r.d.getElementById('s-galat').hidden && r.catatan.ubahSandi.length === 0);
  await ganti('lama-1234', 'baru-5678', 'baru-5678');
  cek('sandi: berhasil diganti dan kolom dikosongkan', r.catatan.ubahSandi.length === 1 && r.catatan.ubahSandi[0].password === 'baru-5678' && r.catatan.masuk.at(-1).email === 'ani.contoh@humas.local' && /berhasil/i.test(r.d.getElementById('s-ok').textContent) && !r.d.getElementById('s-ok').hidden && r.d.getElementById('s-baru').value === '' && r.d.getElementById('s-galat').hidden);
  r.d.querySelector('.rel__keluar').click();
  cek('siswa: tombol Keluar di sidebar keluar dari layanan', r.catatan.keluar === true);
  cek('siswa: tanpa galat JavaScript', r.galatJs.length === 0, r.galatJs.join(' || '));

  r = await buka('src/KI/siswa/index.html', SISWA);
  await tunggu(() => !r.d.getElementById('form-data').hidden);
  isi(r.w, 'f-no_wa', '081234567890'); isi(r.w, 'f-ukuran_kaos', 'M'); isi(r.w, 'f-nama_ortu', 'Bu Ani'); isi(r.w, 'f-wa_ortu', '081298765432');
  kirim(r.w);
  await jawab(r.w, 'Setuju');
  await tunggu(() => r.catatan.upsert.length === 1);
  await tunggu(() => r.d.getElementById('f-obat_khusus').value === '-');
  const u = r.catatan.upsert[0] || {};
  cek('siswa: kolom kesehatan kosong langsung tersimpan sebagai "-"', u.riwayat_penyakit === '-' && u.alergi_makanan === '-' && u.obat_khusus === '-' && r.d.getElementById('f-obat_khusus').value === '-');
  cek('siswa: formulir memberi tahu boleh dikosongkan', ['riwayat_penyakit', 'alergi_makanan', 'obat_khusus'].every((k) => /kosongkan/i.test(r.d.getElementById('f-' + k).placeholder)));

  r = await buka('src/KI/siswa/index.html', SISWA, { data: SAH });
  await tunggu(() => !r.d.getElementById('form-data').hidden);
  await menu(r, 'data');
  r.w.KIData.simpan = async () => { throw new Error('Failed to fetch'); };
  kirim(r.w);
  await jawab(r.w, 'Setuju');
  await tunggu(() => !r.d.getElementById('galat').hidden);
  cek('siswa: gagal menyimpan menutup pop up, tetap di Data Diri dengan pesan', !r.d.querySelector('dialog.kp-proses') && tampil(r.d) === 'data' && /koneksi/.test(r.d.getElementById('galat').textContent), tampil(r.d));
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
  /* ---- wajib ganti sandi awal ---- */
  {
    r = await buka('src/KI/siswa/index.html', SISWA, { wajib: ['u1'] });
    const g = (id) => r.d.getElementById(id);
    await tunggu(() => !g('form-data').hidden);
    cek('wajib: siswa bersandi awal langsung diarahkan ke Ganti Sandi', tampil(r.d) === 'sandi' && !g('wajib-sandi').hidden && /sandi sendiri/i.test(g('wajib-sandi').textContent), tampil(r.d));
    await menu(r, 'data');
    cek('wajib: menu lain tidak bisa dibuka', tampil(r.d) === 'sandi' && g('judul').textContent === 'Ganti Sandi' && r.d.querySelectorAll('.rel__item[aria-disabled="true"]').length === 5, tampil(r.d));
    const ganti = async (a, b) => { isi(r.w, 's-lama', a); isi(r.w, 's-baru', b); isi(r.w, 's-ulang', b); g('form-sandi').dispatchEvent(new r.w.Event('submit', { bubbles: true, cancelable: true })); await tunda(40); };
    await ganti('salah-1234', 'baru-5678');
    cek('wajib: sandi sekarang salah, tetap terkunci', /sekarang salah/.test(g('s-galat').textContent) && tampil(r.d) === 'sandi' && !g('wajib-sandi').hidden);
    await ganti('lama-1234', 'baru-5678');
    cek('wajib: diganti lewat fungsi database', r.catatan.gantiDb.at(-1).p_baru === 'baru-5678' && r.catatan.ubahSandi.length === 0);
    cek('wajib: setelah berhasil menu terbuka dan pindah ke Beranda', await tunggu(() => tampil(r.d) === 'beranda') && g('wajib-sandi').hidden && r.d.querySelectorAll('.rel__item[aria-disabled]').length === 0, tampil(r.d));
    await menu(r, 'data');
    cek('wajib: Data Diri bisa dibuka lagi', tampil(r.d) === 'data');
    cek('wajib: tanpa galat JavaScript', r.galatJs.length === 0, r.galatJs.join(' || '));

    r = await buka('src/KI/siswa/index.html', SISWA, { wajib: [] });
    await tunggu(() => !r.d.getElementById('form-data').hidden);
    cek('wajib: siswa yang sudah ganti sandi tidak diganggu', tampil(r.d) === 'beranda' && r.d.getElementById('wajib-sandi').hidden);

    r = await buka('src/KI/siswa/index.html', SISWA, { wajib: ['u1'], peserta: false });
    await tunggu(() => !r.d.getElementById('pesan').hidden);
    cek('wajib: berlaku juga untuk siswa yang bukan peserta', tampil(r.d) === 'sandi' && !r.d.getElementById('wajib-sandi').hidden);

    r = await buka('src/KI/admin/index.html', GURU, { peran: 'admin', wajib: ['s2'] });
    const a = (id) => r.d.getElementById(id);
    await tunggu(() => r.d.querySelectorAll('#akun-tabel tbody tr').length === 2);
    const baris = () => [...r.d.querySelectorAll('#akun-tabel tbody tr')].map((tr) => tr.children[0].textContent + '=' + tr.children[3].textContent).join(',');
    cek('admin: terlihat siapa yang belum ganti sandi', baris() === 'Budi=Belum diganti,Ani=Sudah diganti', baris());
    cek('admin: jumlah yang belum ganti sandi', /1 dari 2/.test(a('akun-sandi-ket').textContent) && !a('akun-sandi-blok').hidden, a('akun-sandi-ket').textContent);
    isi(r.w, 'akun-sandi', 'belum');
    cek('admin: saring yang belum ganti', baris() === 'Budi=Belum diganti', baris());
    isi(r.w, 'akun-sandi', 'sudah');
    cek('admin: saring yang sudah ganti', baris() === 'Ani=Sudah diganti', baris());
    isi(r.w, 'akun-sandi', '');
    isi(r.w, 'pdf-sandi', 'awal-1234');
    a('pdf-tombol').click();
    const sel = [...r.d.querySelectorAll('#cetak-akun tbody tr')].map((tr) => tr.children[1].textContent + '=' + tr.children[3].textContent).join(',');
    cek('pdf: yang sudah ganti sandi tidak dicantumi sandi awal', sel === 'Budi=awal-1234,Ani=sudah diganti', sel);
    r.w.dispatchEvent(new r.w.Event('afterprint'));
    await menu(r, 'akun');
    [...r.d.querySelectorAll('#akun-tabel tbody tr')][1].querySelector('button').click();
    for (const t of ['Ganti sandi', 'Ya, ganti']) [...r.d.querySelectorAll('dialog.kp-ubah button')].find((b) => b.textContent === t).click();
    await tunggu(() => !a('akun-hasil').hidden);
    cek('admin: sandi yang direset admin kembali wajib diganti', baris() === 'Budi=Belum diganti,Ani=Belum diganti', baris());
    isi(r.w, 'akun-jenis', 'guru');
    cek('admin: status sandi hanya untuk siswa', a('akun-sandi-blok').hidden && !/Sandi/.test([...r.d.querySelectorAll('#akun-tabel th')].map((x) => x.textContent).join()));
    cek('admin: tanpa galat JavaScript', r.galatJs.length === 0, r.galatJs.join(' || '));
  }

  /* ---- info KI ---- */
  {
    const INFO = { tujuan: 'Bali <b>', tanggal_berangkat: '2027-02-08', tanggal_pulang: '2027-02-11', jam_kumpul: '05:30', tempat_kumpul: 'Halaman sekolah', barang_bawaan: 'Seragam\nObat pribadi', pengumuman: 'Lunasi sebelum Januari', diperbarui_pada: '2026-12-03T03:00:00Z' };
    r = await buka('src/KI/siswa/index.html', SISWA, { info: INFO });
    const g = (id) => r.d.getElementById(id);
    await tunggu(() => g('info-ki').children.length > 0);
    await menu(r, 'info');
    const teks = () => g('info-ki').textContent;
    cek('info siswa: menu Info KI menampilkan isinya', tampil(r.d) === 'info' && g('judul').textContent === 'Info KI' && /Bali/.test(teks()) && /8 Februari 2027/.test(teks()) && /05\.30/.test(teks()) && /Obat pribadi/.test(teks()) && /Lunasi/.test(teks()), teks());
    cek('info siswa: teks tidak menjadi HTML', !g('info-ki').querySelector('b'));
    cek('info siswa: kapan diperbarui', /Diperbarui/.test(g('info-ket').textContent) && /2026/.test(g('info-ket').textContent), g('info-ket').textContent);
    cek('info siswa: tujuan dan tanggal ikut tampil di Beranda', /Tujuan/.test(g('info').textContent) && /8 Februari 2027/.test(g('info').textContent), g('info').textContent);
    cek('info siswa: tanpa galat JavaScript', r.galatJs.length === 0, r.galatJs.join(' || '));

    for (const [nama, nilai] of [['kosong', null], ['SQL belum dipasang', 'belum']]) {
      r = await buka('src/KI/siswa/index.html', SISWA, { info: nilai });
      await tunggu(() => !r.d.getElementById('form-data').hidden);
      await tunggu(() => /belum diisi/.test(r.d.getElementById('info-ket').textContent));
      cek('info siswa: ' + nama + ' diberi pesan, data diri tetap jalan', /belum diisi/.test(r.d.getElementById('info-ket').textContent) && !r.d.getElementById('form-data').hidden && r.d.getElementById('info-ki').children.length === 0);
    }

    r = await buka('src/KI/admin/index.html', GURU, { peran: 'admin', info: INFO });
    const a = (id) => r.d.getElementById(id);
    await tunggu(() => a('i-tujuan').value !== '');
    await menu(r, 'info');
    cek('info admin: formulir terisi data tersimpan', tampil(r.d) === 'info' && a('i-tujuan').value === 'Bali <b>' && a('i-tanggal_berangkat').value === '2027-02-08' && a('i-jam_kumpul').value === '05:30' && /Obat pribadi/.test(a('i-barang_bawaan').value), tampil(r.d));
    const kirimInfo = async () => { a('form-info').dispatchEvent(new r.w.Event('submit', { bubbles: true, cancelable: true })); await tunda(60); };
    isi(r.w, 'i-tanggal_pulang', '2027-02-01');
    await kirimInfo();
    cek('info admin: tanggal pulang salah tidak disimpan', r.catatan.info.length === 0 && !a('ei-tanggal_pulang').hidden);
    isi(r.w, 'i-tanggal_pulang', '2027-02-12');
    isi(r.w, 'i-pengumuman', 'Kumpul lebih awal');
    await kirimInfo();
    cek('info admin: disimpan untuk tahun ajaran aktif', r.catatan.info.length === 1 && r.catatan.info[0].tahun_ajaran_id === 't1' && r.catatan.info[0].pengumuman === 'Kumpul lebih awal' && /disimpan/i.test(a('info-ok').textContent) && !a('info-ok').hidden, JSON.stringify(r.catatan.info));
    cek('info admin: panel admin tidak menampilkan pesan galat', a('pesan').hidden, a('pesan').textContent);
    cek('info admin: tanpa galat JavaScript', r.galatJs.length === 0, r.galatJs.join(' || '));

    r = await buka('src/KI/admin/index.html', GURU, { peran: 'admin', info: 'belum' });
    await tunggu(() => !r.d.getElementById('info-galat').hidden);
    cek('info admin: SQL 08 belum dipasang diberi tahu, tombol simpan mati', /08-ki-info/.test(r.d.getElementById('info-galat').textContent) && r.d.getElementById('info-simpan').disabled);
  }

  /* ---- tambah peserta dari menu Peserta ---- */
  {
    r = await buka('src/KI/admin/index.html', GURU, { peran: 'admin' });
    const a = (id) => r.d.getElementById(id);
    await tunggu(() => a('tambah-kelas').options.length > 1);
    await menu(r, 'peserta');
    isi(r.w, 'tambah-peran', 'admin');
    isi(r.w, 'f-kelas', 'XI RPL 1');
    a('peserta-tambah').click();
    await tunda(60);
    cek('tambah peserta: membuka formulir di menu Akun', !r.d.querySelector('[data-menu="akun"]').hidden && r.d.querySelector('.kp__tambah').open && r.d.activeElement === a('tambah-nama'));
    cek('tambah peserta: jenis Siswa dan kelas yang disaring terpilih', a('tambah-peran').value === 'siswa' && a('tambah-kelas').value === 'k1' && !a('tambah-kelas').closest('.field').hidden && a('tambah-admin-ket').hidden);
    await menu(r, 'peserta');
    isi(r.w, 'f-kelas', '');
    a('peserta-tambah').click();
    await tunda(60);
    cek('tambah peserta: tanpa saringan, kelas harus dipilih sendiri', a('tambah-kelas').value === '');
    cek('tambah peserta: tanpa galat JavaScript', r.galatJs.length === 0, r.galatJs.join(' || '));
    cek('tambah peserta: tidak ada di halaman guru', !/peserta-tambah/.test(baca('src/KI/guru/index.html')));
  }

  /* ---- kelola akun ---- */
  {
    r = await buka('src/KI/admin/index.html', GURU, { peran: 'admin', nonaktif: ['s2'], wajib: ['s1', 's2'] });
    const a = (id) => r.d.getElementById(id);
    await tunggu(() => r.d.querySelectorAll('#akun-tabel tbody tr').length === 2 && a('tambah-kelas').options.length > 1);
    await menu(r, 'akun');
    const nama = () => [...r.d.querySelectorAll('#akun-tabel tbody tr')].map((tr) => tr.children[0].textContent).join(',');
    const tombolBaris = (i, teks) => [...r.d.querySelectorAll('#akun-tabel tbody tr')[i].querySelectorAll('button')].find((b) => b.textContent === teks);
    cek('kelola: akun nonaktif ditandai', nama() === 'Budi (nonaktif),Ani' && !a('akun-status-blok').hidden, nama());
    cek('kelola: yang nonaktif tidak dihitung belum ganti sandi', /1 dari 1/.test(a('akun-sandi-ket').textContent), a('akun-sandi-ket').textContent);
    isi(r.w, 'akun-status', 'nonaktif');
    cek('kelola: saring akun nonaktif', nama() === 'Budi (nonaktif)', nama());
    isi(r.w, 'akun-status', '');
    isi(r.w, 'pdf-sandi', 'awal-1234');
    a('pdf-tombol').click();
    cek('kelola: akun nonaktif tidak masuk PDF', !/Budi/.test(r.d.getElementById('cetak-akun').textContent) && /Ani/.test(r.d.getElementById('cetak-akun').textContent));
    r.w.dispatchEvent(new r.w.Event('afterprint'));
    await menu(r, 'akun');
    const dlg = () => r.d.querySelector('dialog.kp-ubah');
    const tekan = (teks) => [...dlg().querySelectorAll('button')].find((b) => b.textContent === teks).click();
    const simpan = async () => { dlg().querySelector('form').dispatchEvent(new r.w.Event('submit', { bubbles: true, cancelable: true })); await tunda(80); };
    tombolBaris(1, 'Ubah').click();
    cek('kelola: dialog ubah terisi nama dan kelas sekarang', !!dlg() && a('u-nama').value === 'Ani' && a('u-kelas').options[a('u-kelas').selectedIndex].textContent === 'XI RPL 1');
    isi(r.w, 'u-nama', '  ');
    await simpan();
    cek('kelola: nama kosong tidak dikirim', r.catatan.kelola.length === 0 && !a('u-galat').hidden);
    isi(r.w, 'u-nama', 'Gagal');
    await simpan();
    cek('kelola: penolakan server dijelaskan, dialog tetap terbuka', !!dlg() && /PKL|data lain/.test(a('u-galat').textContent), a('u-galat').textContent);
    isi(r.w, 'u-nama', 'Ani Lestari');
    await simpan();
    const x = r.catatan.kelola.at(-1);
    cek('kelola: nama disimpan; kelas yang sama tidak dipindah', x[0] === 'ki_akun_ubah' && x[1].p_akun === 's1' && x[1].p_nama === 'Ani Lestari' && x[1].p_kelas === null && !dlg() && /Ani Lestari/.test(a('akun-hasil').textContent), JSON.stringify(x));
    await tunggu(() => r.d.querySelectorAll('#akun-tabel tbody tr').length === 2);
    tombolBaris(0, 'Ubah').click();
    cek('kelola: siswa berkelas di luar daftar KI mulai dari tidak dipindah', a('u-kelas').value === '');
    isi(r.w, 'u-kelas', 'k1');
    await simpan();
    cek('kelola: pindah kelas dikirim', r.catatan.kelola.at(-1)[1].p_kelas === 'k1');
    await tunggu(() => r.d.querySelectorAll('#akun-tabel tbody tr').length === 2);
    tombolBaris(1, 'Ubah').click();
    const sebelum = r.catatan.kelola.length;
    tekan('Nonaktifkan akun');
    cek('kelola: nonaktifkan meminta konfirmasi dulu', r.catatan.kelola.length === sebelum && /tidak bisa masuk/.test(dlg().textContent));
    tekan('Ya, nonaktifkan');
    await tunda(80);
    cek('kelola: akun dinonaktifkan', r.catatan.kelola.at(-1)[0] === 'ki_akun_aktifkan' && r.catatan.kelola.at(-1)[1].p_aktif === false && !dlg());
    await tunggu(() => r.d.querySelectorAll('#akun-tabel tbody tr').length === 2);
    tombolBaris(0, 'Ubah').click();
    tekan('Aktifkan lagi');
    await tunda(80);
    cek('kelola: akun diaktifkan lagi', r.catatan.kelola.at(-1)[1].p_aktif === true && r.catatan.kelola.at(-1)[1].p_akun === 's2');
    isi(r.w, 'akun-jenis', 'guru');
    tombolBaris(0, 'Ubah').click();
    cek('kelola: guru hanya bisa dibetulkan namanya', !!a('u-nama') && !a('u-kelas') && !/Nonaktifkan/.test(dlg().textContent) && a('akun-status-blok').hidden);
    tekan('Tutup');
    cek('kelola: tanpa galat JavaScript', r.galatJs.length === 0 && !dlg(), r.galatJs.join(' || '));

    r = await buka('src/KI/admin/index.html', GURU, { peran: 'admin' });
    await tunggu(() => r.d.querySelectorAll('#akun-tabel tbody tr').length === 2);
    r.d.querySelector('#akun-tabel tbody button').click();
    const lama = r.d.querySelector('dialog.kp-ubah').textContent;
    cek('kelola: sebelum SQL 09 Ubah tetap ada; ganti sandi bisa, sisanya dijelaskan', r.d.getElementById('akun-status-blok').hidden && /Ganti sandi/.test(lama) && /belum bisa diubah/.test(lama) && !r.d.getElementById('u-nama') && !/Simpan|Nonaktifkan/.test(lama), lama);
  }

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
  cek('wali: tujuh menu, awalnya Ringkasan dengan angka', r.d.querySelectorAll('.rel__item').length === 7 && tampil(r.d) === 'ringkasan' && /2/.test(r.d.getElementById('angka').textContent) && /XI RPL 2/.test(r.d.getElementById('grafik').textContent), r.d.getElementById('angka').textContent);
  await menu(r, 'belum');
  cek('wali: Belum Mengisi berisi nama dan pesan siap salin', tampil(r.d) === 'belum' && /Budi/.test(r.d.getElementById('belum-daftar').textContent) && /1\. Budi/.test(r.d.getElementById('pesan-teks').value), r.d.getElementById('pesan-teks').value);
  await menu(r, 'kesehatan');
  cek('wali: Catatan Kesehatan hanya siswa bercatatan', r.d.querySelectorAll('#sehat tbody tr').length === 1 && /asma/.test(r.d.getElementById('sehat').textContent));
  await menu(r, 'cetak');
  r.d.getElementById('cetak-btn').click();
  cek('wali: Cetak Daftar memuat semua siswa dan memanggil print', r.d.querySelectorAll('#cetak-tabel tbody tr').length === 2 && r.catatan.cetak === 1);
  const label = (id) => [...r.d.querySelectorAll('#' + id + ' tbody tr:first-child td')].map((x) => x.getAttribute('data-label')).join('|');
  cek('HP: tabel peserta berubah menjadi kartu berlabel', r.d.getElementById('tabel').classList.contains('tabel--kartu') && label('tabel') === 'Nama|Kelas|Data diri|Persetujuan|Aksi', label('tabel'));
  const sel = [...r.d.querySelectorAll('#tabel tbody tr')].map((tr) => tr.children[3].textContent);
  cek('persetujuan: terlihat siapa yang sudah setuju dan kapan', /2026/.test(sel[0]) && sel[1] === 'Belum', sel.join('|'));
  cek('HP: tabel kesehatan dan cetak juga berlabel', /^Nama\|Kelas\|Riwayat penyakit/.test(label('sehat')) && /^No\|Nama\|Kelas/.test(label('cetak-tabel')), label('sehat'));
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
  const total = [...r.d.querySelectorAll('#rekap tbody tr')].pop();
  cek('admin: rekap ukuran kaos per kelas dengan total', !!total && total.cells[0].textContent === 'Total' && total.cells[3].textContent === '1' && total.cells[total.cells.length - 1].textContent === '1', total && total.textContent);
  cek('admin: sebelas menu', r.d.querySelectorAll('.rel__item').length === 11);
  {
    const g = (id) => r.d.getElementById(id);
    const batang = (id) => [...g(id).querySelectorAll('.kp__batang')].map((b) => b.firstElementChild.textContent + '=' + b.lastElementChild.textContent).join(',');
    await tunggu(() => g('r-kelas').options.length > 1);
    cek('grafik: ukuran kaos', batang('g-kaos') === 'S=0,M=0,L=1,XL=0,XXL=0,XXXL=0', batang('g-kaos'));
    cek('grafik: catatan kesehatan per jenis', batang('g-sehat') === 'Riwayat penyakit=1,Alergi=1,Obat khusus=0', batang('g-sehat'));
    cek('grafik: persetujuan', !g('g-setuju-blok').hidden && batang('g-setuju') === 'Setuju=1,Belum=1', batang('g-setuju'));
    isi(r.w, 'r-kelas', 'XI RPL 2');
    cek('saring: ringkasan mengikuti kelas yang dipilih', /Siswa1/.test(g('angka').textContent.replace(/\s/g, '')) && batang('g-kaos') === 'S=0,M=0,L=0,XL=0,XXL=0,XXXL=0' && batang('grafik') === 'XI RPL 2=0/1', batang('grafik') + ' | ' + g('angka').textContent);
    cek('saring: daftar menu lain tidak ikut tersaring', r.d.querySelectorAll('#sehat tbody tr').length === 1);
    isi(r.w, 'r-kelas', '');
    isi(r.w, 'sehat-kelas', 'XI RPL 2');
    cek('saring: catatan kesehatan menurut kelas', r.d.querySelectorAll('#sehat tbody tr').length === 0 && !g('sehat-kosong').hidden);
    isi(r.w, 'sehat-kelas', '');
    await tunggu(() => r.d.querySelectorAll('#akun-tabel tbody tr').length === 2);
    const cetak = () => r.d.getElementById('cetak-akun');
    const sebelum = r.catatan.cetak;
    g('pdf-tombol').click();
    cek('pdf: sandi awal wajib diisi sebelum mencetak', r.catatan.cetak === sebelum && !g('pdf-galat').hidden && !cetak());
    isi(r.w, 'pdf-sandi', 'awal-1234');
    g('pdf-tombol').click();
    const hal = () => [...cetak().querySelectorAll('.cetak-akun__hal')];
    cek('pdf: satu halaman per kelas', r.catatan.cetak === sebelum + 1 && hal().length === 2 && /XI DKV/.test(hal()[0].querySelector('h2').textContent) && /XI RPL 1/.test(hal()[1].querySelector('h2').textContent));
    cek('pdf: memuat nama, nama pengguna, sandi awal, dan alamat masuk', [...hal()[0].querySelectorAll('tbody td')].map((x) => x.textContent).join('|') === '1|Budi|budi.contoh|awal-1234' && /situs\.uji\/KI\//.test(hal()[0].textContent) && /Ganti Sandi/.test(hal()[0].textContent), hal()[0].textContent);
    cek('pdf: hanya lembar akun yang dicetak, judul berkas menyebut isinya', r.d.body.classList.contains('mode-cetak-akun') && /Akun KI/.test(r.d.title));
    r.w.dispatchEvent(new r.w.Event('afterprint'));
    cek('pdf: setelah mencetak, lembar (berisi sandi) dibuang', !cetak() && !r.d.body.classList.contains('mode-cetak-akun') && !/Akun KI -/.test(r.d.title));
    isi(r.w, 'akun-kelas', 'XI RPL 1');
    g('pdf-tombol').click();
    cek('pdf: mengikuti kelas yang dipilih', hal().length === 1 && /XI RPL 1/.test(r.d.title), r.d.title);
    r.w.dispatchEvent(new r.w.Event('afterprint'));
    isi(r.w, 'akun-kelas', '');
    isi(r.w, 'akun-jenis', 'guru');
    cek('pdf: tidak ditawarkan untuk akun guru', g('pdf-blok').hidden);
    const baris = () => [...r.d.querySelectorAll('#akun-tabel tbody tr')].map((tr) => [...tr.children].slice(0, 3).map((x) => x.textContent).join('/')).join(',');
    cek('akun guru: daftar dengan kelas yang diwalikan', baris() === 'Bu Guru/XI RPL 1/bu.guru,Pak Baru/\u2014/pak.baru' && r.d.querySelector('#akun-tabel thead').textContent.includes('Wali kelas'), baris());
    cek('akun guru: formulir tambah ikut memilih guru', g('tambah-peran').value === 'guru' && g('tambah-kelas').closest('.field').hidden);
    isi(r.w, 'akun-kelas', '-');
    cek('akun guru: saring yang bukan wali', baris() === 'Pak Baru/\u2014/pak.baru' && /Bukan wali/.test(g('akun-kelas').textContent), baris());
    isi(r.w, 'akun-jenis', 'siswa');
    cek('akun: kembali ke siswa', r.d.querySelectorAll('#akun-tabel tbody tr').length === 2 && g('akun-kelas').value === '');
  }
  cek('HP: tabel wali berlabel; rekap kaos tetap tabel ringkas', r.d.querySelector('#wali tbody td:nth-child(2)').getAttribute('data-label') === 'Wali kelas' && r.d.getElementById('rekap').classList.contains('tabel--ringkas') && !r.d.getElementById('rekap').classList.contains('tabel--kartu'));
  await menu(r, 'akun');
  await tunggu(() => r.d.querySelectorAll('#akun-tabel tbody tr').length === 2);
  const baris = () => [...r.d.querySelectorAll('#akun-tabel tbody tr')].map((tr) => [...tr.children].slice(0, 2).map((x) => x.textContent).join('/'));
  cek('admin: akun siswa menampilkan kelas, urut per kelas', baris().join(',') === 'Budi/XI DKV,Ani/XI RPL 1', baris().join(','));
  const pilihan = [...r.d.querySelectorAll('#akun-kelas option')].map((o) => o.textContent).join(',');
  cek('admin: pilihan saring kelas pada akun siswa', pilihan === 'Semua kelas,XI DKV,XI RPL 1', pilihan);
  isi(r.w, 'akun-kelas', 'XI RPL 1');
  cek('admin: akun disaring menurut kelas', baris().join(',') === 'Ani/XI RPL 1', baris().join(','));
  isi(r.w, 'akun-kelas', '');
  const f = (id) => r.d.getElementById(id);
  const tambah = async (o) => { for (const k of Object.keys(o)) isi(r.w, 'tambah-' + k, o[k]); f('form-akun').dispatchEvent(new r.w.Event('submit', { bubbles: true, cancelable: true })); await tunda(60); };
  await tunggu(() => f('tambah-kelas').options.length > 1);
  cek('admin: formulir tambah akun siswa, guru, atau admin; kelas hanya kelas KI', [...f('tambah-peran').options].map((o) => o.value).join(',') === 'siswa,guru,admin' && [...f('tambah-kelas').options].map((o) => o.textContent).join(',') === '— pilih kelas —,XI RPL 1');
  isi(r.w, 'tambah-nama', 'Cici Contoh');
  cek('admin: nama pengguna disarankan dari nama', f('tambah-pengguna').value === 'cici.contoh');
  await tambah({ sandi: 'pendek' });
  cek('admin: isian akun salah tidak dikirim', r.catatan.akunBaru.length === 0 && !f('et-kelas').hidden && !f('et-sandi').hidden);
  await tambah({ kelas: 'k1', sandi: 'awal-1234' });
  cek('admin: akun siswa baru dibuat dengan kelasnya', r.catatan.akunBaru.length === 1 && r.catatan.akunBaru[0][0] === 'ki_tambah_siswa' && r.catatan.akunBaru[0][1].p_kelas === 'k1' && r.catatan.akunBaru[0][1].p_pengguna === 'cici.contoh', JSON.stringify(r.catatan.akunBaru));
  cek('admin: berhasil dilaporkan dan formulir dikosongkan', /cici\.contoh/.test(f('tambah-ok').textContent) && !f('tambah-ok').hidden && f('tambah-nama').value === '' && f('tambah-sandi').value === '');
  isi(r.w, 'tambah-peran', 'guru');
  cek('admin: guru tidak memilih kelas', f('tambah-kelas').closest('.field').hidden);
  await tambah({ nama: 'Sudah Ada', pengguna: 'x.guru', sandi: 'awal-1234' });
  cek('admin: akun guru lewat fungsi akun', r.catatan.akunBaru.at(-1)[0] === 'app_akun_buat' && r.catatan.akunBaru.at(-1)[1].p_peran === 'guru');
  isi(r.w, 'tambah-peran', 'siswa');
  await tambah({ nama: 'Sudah Ada', pengguna: 'sudah.ada', kelas: 'k1', sandi: 'awal-1234' });
  cek('admin: nama pengguna ganda diberi pesan jelas, isian tetap', /sudah dipakai/.test(f('tambah-galat').textContent) && !f('tambah-galat').hidden && f('tambah-nama').value === 'Sudah Ada');
  cek('akun: setelah menambah guru, daftar berpindah ke guru', f('akun-jenis').value === 'guru');
  isi(r.w, 'akun-jenis', 'siswa');
  isi(r.w, 'akun-cari', 'budi');
  cek('admin: cari akun siswa', r.d.querySelectorAll('#akun-tabel tbody tr').length === 1);
  cek('akun: tiap baris hanya punya satu tombol, yaitu Ubah', [...r.d.querySelectorAll('#akun-tabel tbody tr')].every((tr) => tr.querySelectorAll('button').length === 1 && tr.querySelector('button').textContent === 'Ubah'), r.d.getElementById('akun-tabel').textContent);
  r.d.querySelector('#akun-tabel tbody button').click();
  const jendela = () => r.d.querySelector('dialog.kp-ubah');
  const pencet = (t) => [...jendela().querySelectorAll('button')].find((b) => b.textContent === t).click();
  pencet('Ganti sandi');
  cek('admin: ganti sandi meminta konfirmasi dulu', r.catatan.sandi.length === 0 && /Ya, ganti/.test(jendela().textContent));
  pencet('Ya, ganti');
  await tunggu(() => !r.d.getElementById('akun-hasil').hidden);
  cek('admin: sandi baru dikirim untuk akun itu dan ditampilkan', r.catatan.sandi.length === 1 && r.catatan.sandi[0].p_id === 's2' && r.catatan.sandi[0].p_sandi.length === 10 && r.d.getElementById('akun-hasil').textContent.includes(r.catatan.sandi[0].p_sandi) && /budi\.contoh/.test(r.d.getElementById('akun-hasil').textContent));
  cek('admin: sandi baru juga tampil di dalam jendela yang masih terbuka', !!jendela() && jendela().textContent.includes(r.catatan.sandi[0].p_sandi));
  cek('admin: jendela siswa menjelaskan mengapa tidak ada hak admin', /Akun siswa tidak bisa diberi hak admin/.test(jendela().textContent));
  pencet('Tutup');
  isi(r.w, 'akun-cari', '');
  {
    isi(r.w, 'akun-jenis', 'admin');
    const kep = [...r.d.querySelectorAll('#akun-tabel thead th')].map((x) => x.textContent).join('|');
    cek('admin baru: daftar akun admin bisa dilihat', kep === 'Nama|Nama pengguna|Aksi' && /admin.satu/.test(f('akun-tabel').textContent) && f('akun-kelas').closest('.field').hidden && f('pdf-blok').hidden && f('akun-status-blok').hidden && f('akun-sandi-blok').hidden, kep);
    const sebelum = r.catatan.akunBaru.length;
    isi(r.w, 'tambah-peran', 'admin');
    cek('admin baru: ada peringatan hak penuh, tanpa pilihan kelas', !f('tambah-admin-ket').hidden && /KI dan PKL/.test(f('tambah-admin-ket').textContent) && f('tambah-kelas').closest('.field').hidden);
    await tambah({ nama: 'Admin Dua', pengguna: 'admin.dua', sandi: 'rahasia-9876' });
    cek('admin baru: kirim pertama hanya meminta konfirmasi', r.catatan.akunBaru.length === sebelum && /Ya, buat admin/.test(f('tambah-kirim').textContent), f('tambah-kirim').textContent);
    isi(r.w, 'tambah-nama', 'Admin Tiga');
    cek('admin baru: mengubah isian membatalkan konfirmasi', f('tambah-kirim').textContent === 'Tambah akun');
    await tambah({});
    await tambah({});
    const kirim = r.catatan.akunBaru.at(-1);
    cek('admin baru: setelah konfirmasi akun dibuat sebagai admin', r.catatan.akunBaru.length === sebelum + 1 && kirim[0] === 'app_akun_buat' && kirim[1].p_peran === 'admin' && /Akun admin Admin Tiga dibuat/.test(f('tambah-ok').textContent) && f('tambah-kirim').textContent === 'Tambah akun', f('tambah-ok').textContent);
    isi(r.w, 'tambah-peran', 'siswa');
    isi(r.w, 'akun-jenis', 'siswa');
    cek('admin baru: kembali ke siswa, pilihan kelas muncul lagi', !f('akun-kelas').closest('.field').hidden && f('tambah-admin-ket').hidden);
  }
  r.d.getElementById('unduh-excel').click();
  cek('admin: unduhan Excel dibuat', !!r.catatan.unduh && r.catatan.unduh.size > 1000 && /^ki-data-peserta-\d{4}-\d{2}-\d{2}\.xlsx$/.test(r.catatan.nama), r.catatan.nama);
  cek('admin: pilihan kelas pada menu unduh', r.d.getElementById('unduh-kelas').options.length === 3);
  isi(r.w, 'unduh-kelas', 'XI RPL 2');
  r.d.getElementById('unduh-excel').click();
  cek('admin: nama berkas menyebut kelas yang dipilih', /^ki-data-peserta-xi-rpl-2-.*\.xlsx$/.test(r.catatan.nama), r.catatan.nama);
  isi(r.w, 'unduh-kelas', '');
  r.d.getElementById('unduh').click();
  cek('admin: unduhan CSV dibuat', !!r.catatan.unduh && /^ki-data-peserta-\d{4}-\d{2}-\d{2}\.csv$/.test(r.catatan.nama), r.catatan.nama);
  {
    const kolom = [...r.d.querySelectorAll('#tabel thead th')].map((x) => x.textContent).join('|');
    cek('admin: tabel peserta menampilkan data lengkap', kolom === 'Nama|Kelas|Data diri|Nomor WA|Nama orang tua/wali|Nomor WA orang tua/wali|Ukuran kaos|Riwayat penyakit|Alergi|Obat khusus|Persetujuan|Aksi', kolom);
    const sel = (i) => [...r.d.querySelectorAll('#tabel tbody tr')[i].children].map((x) => x.textContent);
    cek('admin: nomor orang tua dan kesehatan terbaca di baris', sel(0)[4] === 'Bu Ani' && sel(0)[5].replace(/\D/g, '') === '081298765432' && sel(0)[7] === 'asma', sel(0).join('|'));
    cek('admin: data yang belum diisi ditulis strip', sel(1).slice(3, 10).every((x) => x === '—'), sel(1).join('|'));
    cek('admin: kolom Aksi dibekukan', !!r.d.querySelector('#tabel thead th.tabel__aksi-kolom') && r.d.querySelectorAll('#tabel tbody td.tabel__aksi-kolom').length === 2);
  }
  {
    const H = require('./harness.js');
    r.w.HTMLCanvasElement.prototype.getContext = () => null; /* dipakai jsPDF saat dimuat */
    for (const x of ['public/assets/vendor/jspdf/jspdf.umd.min.js', 'public/assets/vendor/jspdf/jspdf.plugin.autotable.min.js']) r.w.eval(baca(x));
    H.tangkapPdf(r.w);
    r.d.getElementById('unduh-pdf').click();
    await tunggu(() => r.w._pdf);
    const teks = r.w._pdf ? H.gabungTeksPdf(r.w._pdf.doc) : '';
    cek('admin: PDF seluruh data siswa diunduh', !!r.w._pdf && r.w._pdf.kepala === '%PDF-' && /^KI-data-peserta-\d{4}-\d{2}-\d{2}\.pdf$/.test(r.w._pdf.nama), r.w._pdf && r.w._pdf.nama);
    cek('admin: PDF memuat semua siswa, orang tua, kesehatan, dan tanda tangan Humas', /Budi/.test(teks) && /Bu Ani/.test(teks) && /asma/.test(teks) && /XI RPL 1/.test(teks) && /XI RPL 2/.test(teks) && /Humas/.test(teks) && /Rahasia/.test(teks), teks.slice(0, 400));
    cek('admin: PDF satu halaman per kelas', !!r.w._pdf && r.w._pdf.halaman === 2, r.w._pdf && r.w._pdf.halaman);
    isi(r.w, 'unduh-kelas', 'XI RPL 2');
    r.w._pdf = null;
    r.d.getElementById('unduh-pdf').click();
    await tunggu(() => r.w._pdf);
    cek('admin: PDF mengikuti pilihan kelas', !!r.w._pdf && /xi-rpl-2/.test(r.w._pdf.nama) && !/Bu Ani/.test(H.gabungTeksPdf(r.w._pdf.doc)), r.w._pdf && r.w._pdf.nama);
    isi(r.w, 'unduh-kelas', '');
  }
  {
    const H = require('./harness.js');
    const g = (id) => r.d.getElementById(id);
    let lembar = null;
    const asli = r.w.KIExcel.buat;
    r.w.KIExcel.buat = (x) => { lembar = x; return asli(x); };
    const pdf = async () => { r.w._pdf = null; g('ekspor-pdf').click(); await tunggu(() => r.w._pdf); return r.w._pdf ? H.gabungTeksPdf(r.w._pdf.doc) : ''; };
    cek('ekspor: keterangan menyebut jumlah yang akan diunduh', /2 siswa/.test(g('ekspor-ket').textContent) && !g('ekspor-pdf').disabled, g('ekspor-ket').textContent);
    isi(r.w, 'f-status', 'belum');
    cek('ekspor: keterangan mengikuti saringan', /1 dari 2 siswa/.test(g('ekspor-ket').textContent), g('ekspor-ket').textContent);
    let teks = await pdf();
    cek('ekspor: PDF hanya berisi siswa hasil saringan, saringannya disebut', /Budi/.test(teks) && !/Bu Ani/.test(teks) && /Saringan:/.test(teks) && /Belum lengkap/.test(teks) && /belum-lengkap/.test(r.w._pdf.nama), (r.w._pdf && r.w._pdf.nama) + ' ' + teks.slice(0, 250));
    g('ekspor-excel').click();
    cek('ekspor: Excel mengikuti saringan', !!lembar && lembar[0].baris.length === 2 && lembar[0].baris[1][2] === 'Budi' && /^ki-data-peserta-belum-lengkap-.*[.]xlsx$/.test(r.catatan.nama), r.catatan.nama);
    isi(r.w, 'f-status', '');
    isi(r.w, 'f-kelas', 'XI RPL 1');
    isi(r.w, 'cari', 'ani');
    teks = await pdf();
    cek('ekspor: saringan kelas dan pencarian ikut berlaku', /Bu Ani/.test(teks) && !/Budi/.test(teks) && /Kelas XI RPL 1/.test(teks) && /ani/.test(teks) && /xi-rpl-1-pencarian-/.test(r.w._pdf.nama), r.w._pdf && r.w._pdf.nama);
    isi(r.w, 'cari', 'tidak-ada-orangnya');
    cek('ekspor: tanpa hasil, tombol dimatikan', g('ekspor-pdf').disabled && g('ekspor-excel').disabled);
    isi(r.w, 'cari', '');
    isi(r.w, 'f-kelas', '');
    teks = await pdf();
    cek('ekspor: tanpa saringan berisi semua siswa', /Bu Ani/.test(teks) && /Budi/.test(teks) && !/Saringan:/.test(teks) && /^KI-data-peserta-[0-9]/.test(r.w._pdf.nama), r.w._pdf && r.w._pdf.nama);
    r.w.KIExcel.buat = asli;
  }
  r.d.querySelector('#tabel tbody button').click();
  const dl = r.d.querySelector('dialog[open]');
  [...dl.querySelectorAll('button')].find((b) => b.textContent === 'Hapus data').click();
  cek('admin: hapus meminta konfirmasi dulu', r.catatan.hapus.length === 0 && [...dl.querySelectorAll('button')].some((b) => b.textContent === 'Ya, hapus'));
  [...dl.querySelectorAll('button')].find((b) => b.textContent === 'Ya, hapus').click();
  cek('admin: data diri terhapus', await tunggu(() => r.catatan.hapus[0] === 'm1'), r.catatan.hapus.join());
  cek('admin: tanpa galat JavaScript', r.galatJs.length === 0, r.galatJs.join(' || '));

  for (const peran of ['guru', 'admin']) {
    const x = await buka('src/KI/' + peran + '/index.html', GURU, { peran });
    await tunggu(() => !x.d.getElementById('isi').hidden);
    await menu(x, 'sandi');
    const g = (id) => x.d.getElementById(id);
    const kirim = async (lama, baru, ulang) => { isi(x.w, 's-lama', lama); isi(x.w, 's-baru', baru); isi(x.w, 's-ulang', ulang); g('form-sandi').dispatchEvent(new x.w.Event('submit', { bubbles: true, cancelable: true })); await tunda(60); };
    cek(peran + ': menu Ganti Sandi menampilkan formulirnya', tampil(x.d) === 'sandi' && !!g('form-sandi') && /PKL/.test(g('form-sandi').textContent), tampil(x.d));
    await kirim('lama-1234', 'baru-5678', 'beda-0000');
    cek(peran + ': ulangan sandi yang beda tidak dikirim', x.catatan.ubahSandi.length === 0 && !g('es-ulang').hidden);
    await kirim('salah-000', 'baru-5678', 'baru-5678');
    cek(peran + ': sandi lama salah ditolak', x.catatan.ubahSandi.length === 0 && /salah/.test(g('s-galat').textContent) && !g('s-galat').hidden, g('s-galat').textContent);
    await kirim('lama-1234', 'baru-5678', 'baru-5678');
    cek(peran + ': sandi berhasil diganti, isian dikosongkan', x.catatan.ubahSandi.length === 1 && x.catatan.ubahSandi[0].password === 'baru-5678' && !g('s-ok').hidden && g('s-lama').value === '' && tampil(x.d) === 'sandi', g('s-ok').textContent);
    isi(x.w, 's-lama', 'x');
    g('s-lihat').click();
    cek(peran + ': sandi bisa ditampilkan', g('s-baru').type === 'text');
    cek(peran + ': ganti sandi tanpa galat JavaScript', x.galatJs.length === 0, x.galatJs.join(' || '));
  }

  {
    r = await buka('src/KI/admin/index.html', GURU, { peran: 'admin', nonaktif: ['g2'], akses: ['g1'] });
    await tunggu(() => r.d.querySelectorAll('#akun-tabel tbody tr').length === 2);
    const g = (id) => r.d.getElementById(id);
    const baris = () => [...r.d.querySelectorAll('#akun-tabel tbody tr')].map((tr) => tr.children[0].textContent).join(',');
    const ubahBaris = (nama) => [...r.d.querySelectorAll('#akun-tabel tbody tr')].find((tr) => tr.children[0].textContent.startsWith(nama)).querySelector('button').click();
    const dlg = () => r.d.querySelector('dialog[open]');
    const tekan = (t) => { const b = [...dlg().querySelectorAll('button')].find((x) => x.textContent === t); if (!b) throw new Error('tombol ' + t + ': ' + dlg().textContent); b.click(); };
    isi(r.w, 'akun-jenis', 'guru');
    cek('akses: daftar guru menandai yang merangkap admin dan yang nonaktif', baris() === 'Bu Guru (+ admin),Pak Baru (nonaktif)' && !g('akun-status-blok').hidden, baris());
    isi(r.w, 'akun-status', 'nonaktif');
    cek('akses: guru bisa disaring menurut status', baris() === 'Pak Baru (nonaktif)', baris());
    isi(r.w, 'akun-status', '');
    ubahBaris('Pak Baru');
    cek('akses: guru nonaktif ditawari aktifkan, belum bisa diberi akses', /Aktifkan lagi/.test(dlg().textContent) && !/akses admin/i.test(dlg().textContent), dlg().textContent);
    tekan('Aktifkan lagi');
    cek('akses: status guru diubah lewat fungsi', await tunggu(() => r.catatan.kelola.some((x) => x[0] === 'ki_akun_aktifkan' && x[1].p_akun === 'g2' && x[1].p_aktif === true)));
    await tunggu(() => !dlg());
    await tunda(60);
    ubahBaris('Bu Guru');
    tekan('Cabut akses admin');
    cek('akses: mencabut meminta konfirmasi dulu', !r.catatan.kelola.some((x) => x[0] === 'ki_atur_akses_admin'));
    tekan('Ya, cabut');
    cek('akses: akses admin dicabut', await tunggu(() => r.catatan.kelola.some((x) => x[0] === 'ki_atur_akses_admin' && x[1].p_akun === 'g1' && x[1].p_beri === false)));
    await tunggu(() => !dlg());
    await tunda(60);
    isi(r.w, 'akun-jenis', 'admin');
    cek('akses: daftar admin menyertakan guru yang merangkap', /Admin Satu/.test(baris()) && /Bu Guru \(guru merangkap\)/.test(baris()), baris());
    ubahBaris('Admin Satu');
    cek('akses: akun admin hanya bisa diubah statusnya', !g('u-nama') && /Nonaktifkan akun/.test(dlg().textContent) && !/Simpan/.test(dlg().textContent) && !/akses admin/i.test(dlg().textContent), dlg().textContent);
    tekan('Tutup');
    r = await buka('src/KI/admin/index.html', GURU, { peran: 'admin', nonaktif: [], akses: ['u1'] });
    await tunggu(() => r.d.querySelectorAll('#akun-tabel tbody tr').length === 2);
    cek('akses: admin biasa tidak melihat tautan pindah panel', !/Panel Guru/.test(r.d.querySelector('.rel').textContent));
    cek('akses: tanpa galat JavaScript', r.galatJs.length === 0, r.galatJs.join(' || '));
    r = await buka('src/KI/admin/index.html', GURU, { peran: 'admin', nonaktif: [], akses: [] });
    await tunggu(() => r.d.querySelectorAll('#akun-tabel tbody tr').length === 2);
    isi(r.w, 'akun-jenis', 'guru');
    r.d.querySelector('#akun-tabel tbody button').click();
    const isiJ = r.d.querySelector('dialog[open]').textContent;
    cek('akun: satu jendela memuat nama, sandi, status, dan hak akses guru', !!r.d.getElementById('u-nama') && ['Ganti sandi', 'Nonaktifkan akun', 'Beri akses admin', 'Simpan'].every((t) => isiJ.includes(t)), isiJ);

    r = await buka('src/KI/admin/index.html', GURU, { peran: 'admin', nonaktif: [], akses: ['u1'], rangkap: true });
    await tunggu(() => !r.d.getElementById('isi').hidden);
    cek('rangkap: panel admin menautkan kembali ke panel guru', !!r.d.querySelector('.rel a[href="/KI/guru/"]'));
    r = await buka('src/KI/guru/index.html', GURU, { peran: 'guru', rangkap: true });
    await tunggu(() => !r.d.getElementById('isi').hidden);
    cek('rangkap: panel guru menautkan ke panel admin', !!r.d.querySelector('.rel a[href="/KI/admin/"]'));
    cek('rangkap: panel guru punya jalan pintas Kelola Akun', !!r.d.querySelector('.rel a[href="/KI/admin/#akun"]'));
    r = await buka('src/KI/guru/index.html', GURU, { peran: 'guru' });
    await tunggu(() => !r.d.getElementById('isi').hidden);
    cek('guru biasa tidak melihat panel admin', !r.d.querySelector('.rel a[href="/KI/admin/"]'));
    r = await buka('src/KI/admin/index.html', GURU, { peran: 'admin', nonaktif: [] });
    await tunggu(() => r.d.querySelectorAll('#akun-tabel tbody tr').length === 2);
    isi(r.w, 'akun-jenis', 'guru');
    cek('akses: sebelum SQL 10, status guru dan akses tidak ditawarkan', r.d.getElementById('akun-status-blok').hidden && !/\+ admin/.test(r.d.getElementById('akun-tabel').textContent));
  }

  {
    r = await buka('src/KI/admin/index.html', GURU, { peran: 'admin', nonaktif: [], akses: [] });
    await tunggu(() => r.d.querySelectorAll('#akun-tabel tbody tr').length === 2);
    const rel = r.d.querySelector('.rel');
    const awal = rel.className;
    const tetap = () => rel.className === awal && [...rel.querySelectorAll('.rel__item .rel__label')].every((x) => x.textContent.trim());
    rel.dispatchEvent(new r.w.Event('mouseenter'));
    cek('menu: nama menu tampil terus sejak awal', tetap());
    rel.dispatchEvent(new r.w.Event('mouseleave'));
    r.d.querySelector('.rel__item[href="#akun"]').click();
    await tunda(40);
    cek('menu: tidak menciut setelah diklik atau kursor pergi', tetap());
    const urut = (a, b) => !!(r.d.getElementById(a).compareDocumentPosition(r.d.getElementById(b)) & r.w.Node.DOCUMENT_POSITION_FOLLOWING);
    cek('akun: kolom Aksi dibekukan agar tombol Ubah tidak terdorong keluar layar', !!r.d.querySelector('#akun-tabel thead th:last-child.tabel__aksi-kolom') && [...r.d.querySelectorAll('#akun-tabel tbody tr')].every((tr) => tr.lastElementChild.classList.contains('tabel__aksi-kolom') && /Ubah/.test(tr.lastElementChild.textContent)));
    cek('akun: tabel lain tidak ikut dibekukan', !r.d.querySelector('#rekap .tabel__aksi-kolom'));
    cek('akun: tabel berada di atas kotak PDF sandi', urut('akun-tabel', 'pdf-blok'));
    cek('akun: pesan sandi baru tetap tepat di atas tabel', urut('akun-hasil', 'akun-tabel'));
  }

  for (const [halaman, peran, tujuan] of [['guru', 'siswa', '/KI/siswa/'], ['guru', 'admin', '/KI/admin/'], ['admin', 'guru', '/KI/guru/'], ['admin', 'siswa', '/KI/siswa/']]) {
    r = await buka('src/KI/' + halaman + '/index.html', GURU, { peran });
    cek(peran + ' di halaman ' + halaman + ' dialihkan ke ' + tujuan, await tunggu(() => r.catatan.pindah === tujuan) && r.d.querySelectorAll('#tabel tbody tr').length === 0, r.catatan.pindah);
  }

  console.log(hasil.join('\n'));
  console.log('Lolos: ' + hasil.filter((x) => x.startsWith('LOLOS')).length + ' / ' + hasil.length);
  process.exit(hasil.some((x) => x.startsWith('GAGAL')) ? 1 : 0);
})().catch((e) => { console.log(hasil.join('\n')); console.log('GALAT HARNESS:', e && e.stack); process.exit(1); });
