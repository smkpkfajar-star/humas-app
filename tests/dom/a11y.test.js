const H = require('./harness.js');
const { tunggu, tunda, buatDb, bukaHalaman, klik } = H;

function periksa(d, nama) {
  const masalah = [];
  const ids = {};
  d.querySelectorAll('[id]').forEach((e) => { ids[e.id] = (ids[e.id] || 0) + 1; });
  Object.keys(ids).filter((k) => ids[k] > 1).forEach((k) => masalah.push('id ganda: #' + k));
  const namaAksesibel = (e) => (e.getAttribute('aria-label') || e.getAttribute('title') || e.textContent || '').trim();
  d.querySelectorAll('button, a[href]').forEach((e) => { if (!namaAksesibel(e) && !e.querySelector('img[alt]:not([alt=""])')) masalah.push('tanpa nama: <' + e.tagName.toLowerCase() + ' class="' + e.className + '">'); });
  d.querySelectorAll('input:not([type=hidden]):not([type=radio]):not([type=checkbox]), select, textarea').forEach((e) => {
    const punyaLabel = (e.id && d.querySelector('label[for="' + e.id + '"]')) || e.closest('label') || e.getAttribute('aria-label') || e.getAttribute('aria-labelledby');
    if (!punyaLabel) masalah.push('isian tanpa label: <' + e.tagName.toLowerCase() + ' id="' + e.id + '">');
  });
  d.querySelectorAll('input[type=radio], input[type=checkbox]').forEach((e) => {
    if (!(e.closest('label') || e.getAttribute('aria-label') || (e.id && d.querySelector('label[for="' + e.id + '"]')))) masalah.push('radio/centang tanpa label: ' + (e.name || e.id));
  });
  d.querySelectorAll('img').forEach((e) => { if (!e.hasAttribute('alt')) masalah.push('gambar tanpa alt: ' + e.getAttribute('src')); });
  d.querySelectorAll('[aria-controls]').forEach((e) => { if (!d.getElementById(e.getAttribute('aria-controls'))) masalah.push('aria-controls menunjuk id tak ada: ' + e.getAttribute('aria-controls')); });
  d.querySelectorAll('[aria-describedby]').forEach((e) => { e.getAttribute('aria-describedby').split(/\s+/).forEach((id) => { if (!d.getElementById(id)) masalah.push('aria-describedby menunjuk id tak ada: ' + id + ' (' + (e.id || e.tagName) + ')'); }); });
  d.querySelectorAll('[aria-labelledby]').forEach((e) => { if (!d.getElementById(e.getAttribute('aria-labelledby'))) masalah.push('aria-labelledby menunjuk id tak ada: ' + e.getAttribute('aria-labelledby')); });
  const h1 = d.querySelectorAll('h1').length;
  if (h1 !== 1) masalah.push('jumlah <h1> = ' + h1);
  return masalah.map((m) => nama + ': ' + m);
}

(async () => {
  const semua = [];
  /* beranda */
  {
    const db = buatDb();
    const { w, d } = await bukaHalaman({ file: 'PKL/pembimbing/index.html', url: 'https://situs.uji/PKL/pembimbing/', pengguna: db.profil.find((p) => p.id === 'g1'), db,
      skrip: ['assets/js/pkl-data.js', 'assets/js/pkl-monitor.js', 'assets/js/pkl-kontrol.js', 'assets/js/pkl-draf.js', 'assets/js/pkl-catat.js', 'assets/js/pkl-tautan-dudi.js', 'assets/js/pkl-kepala.js', 'assets/js/pkl-saring.js', 'assets/js/pkl-walas.js', 'assets/js/pkl-beranda.js'] });
    await tunggu(() => d.getElementById('memuat').hidden === true, 4000);
    semua.push(...periksa(d, 'beranda'));
    klik(w, d.querySelector('#tugas .tugas__btn'));
    semua.push(...periksa(d, 'beranda + dialog catat'));
    d.querySelector('dialog.dlg[open]').close();
    klik(w, d.querySelector('#tugas .tugas__lengkapi button, #tugas .tugas > .link-btn'));
    semua.push(...periksa(d, 'beranda + dialog tempat'));
  }
  /* admin */
  {
    const db = buatDb();
    const { w, d } = await bukaHalaman({ file: 'PKL/admin/index.html', url: 'https://situs.uji/PKL/admin/', pengguna: db.profil.find((p) => p.id === 'a1'), db,
      skrip: ['assets/js/pkl-kontrol.js', 'assets/js/pkl-monitor.js', 'assets/js/pkl-halaman.js', 'assets/js/pkl-tautan-dudi.js', 'assets/js/pkl-kepala.js', 'assets/js/pkl-admin.js'] });
    await tunggu(() => d.getElementById('memuat').hidden === true, 4000);
    for (const h of ['ringkasan', 'siswa', 'plot', 'pengaturan', 'bantuan', 'pengingat', 'rekap', 'dudi', 'riwayat']) {
      w.location.hash = '#' + h; w.dispatchEvent(new w.HashChangeEvent('hashchange')); await tunda(60);
      semua.push(...periksa(d, 'admin #' + h));
    }
    w.location.hash = '#siswa'; w.dispatchEvent(new w.HashChangeEvent('hashchange')); await tunda(60);
    klik(w, d.getElementById('btn-tambah'));
    semua.push(...periksa(d, 'admin + dialog tambah murid'));
  }
  /* detail murid */
  {
    const db = buatDb();
    const { d } = await bukaHalaman({ file: 'PKL/pembimbing/siswa/index.html', url: 'https://situs.uji/PKL/pembimbing/siswa/?id=s1', pengguna: db.profil.find((p) => p.id === 'g1'), db,
      skrip: ['assets/js/pkl-data.js', 'assets/js/pkl-monitor.js', 'assets/js/pkl-kontrol.js', 'assets/js/pkl-halaman.js', 'assets/js/pkl-kepala.js', 'assets/js/pkl-siswa.js'] });
    await tunggu(() => d.getElementById('isi-halaman').hidden === false, 4000);
    semua.push(...periksa(d, 'detail murid'));
  }
  const unik = [...new Set(semua)];
  console.log(unik.length ? unik.join('\n') : 'Tidak ada masalah aksesibilitas dasar yang ditemukan.');
  console.log('\nTotal temuan:', unik.length);
  process.exit(0);
})().catch((e) => { console.log('GALAT HARNESS:', e && e.stack); process.exit(1); });
