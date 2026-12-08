const H = require('./harness.js');
const { cek, tunggu, tunda, buatDb, bukaHalaman, klik, ketik, hasil } = H;

const SKRIP = ['src/assets/js/pkl/bentuk.js', 'src/assets/js/pkl/data.js', 'src/assets/js/pkl/monitor.js', 'src/assets/js/pkl/kontrol.js', 'src/assets/js/pkl/draf.js', 'src/assets/js/pkl/kepala.js', 'src/assets/js/pkl/saring.js', 'src/assets/js/pkl/walas.js', 'src/assets/js/pkl/rute.js', 'src/assets/js/pkl/grafik.js', 'src/assets/js/pkl/langkah.js', 'src/assets/js/pkl/checklist.js'];

(async () => {
  const db = buatDb();
  const guru = db.akun.find((p) => p.id === 'g1');
  const { w, d, galat } = await bukaHalaman({ file: 'src/PKL/pembimbing/index.html', url: 'https://situs.uji/PKL/pembimbing/', pengguna: guru, db, skrip: SKRIP });
  w.HTMLElement.prototype.scrollIntoView = () => {};
  const siap = await tunggu(() => d.getElementById('isi-halaman').hidden === false && d.querySelectorAll('#tabel tbody tr').length > 0, 4000);
  cek('checklist: halaman selesai memuat dan tabel terisi', siap, galat.join(' || '));
  cek('checklist: judul dan ringkasan angka tampil', /Ringkasan bimbingan/.test(d.getElementById('h-judul').textContent) && d.querySelectorAll('#strip .strip__sel').length === 3);
  cek('checklist: kolom Murid beku dan kolom Aksi ada', !!d.querySelector('#tabel th.tabel__aksi-kolom') && d.querySelectorAll('#tabel tbody td.tabel__aksi-kolom').length > 0);
  cek('checklist: ada sel centang dengan tanda dan teks', d.querySelectorAll('#tabel .cek').length > 0 && !!d.querySelector('#tabel .cek__tanda'));
  const tabs = [...d.querySelectorAll('#tabs [data-tab]')].map((b) => b.textContent.replace(/\s+/g, ' ').trim());
  cek('checklist: tab Semua / Belum lengkap / Lengkap dengan hitungan', tabs.length === 3 && /Semua \d+/.test(tabs[0]) && /Belum lengkap \d+/.test(tabs[1]) && /Lengkap \d+/.test(tabs[2]), tabs.join('|'));
  const semua = d.querySelectorAll('#tabel tbody tr').length;
  klik(w, d.querySelector('#tabs [data-tab="lengkap"]'));
  cek('checklist: tab Lengkap menyaring baris', d.querySelectorAll('#tabel tbody tr').length <= semua && d.querySelector('#tabs [data-tab="lengkap"]').getAttribute('aria-selected') === 'true');
  klik(w, d.querySelector('#tabs [data-tab="semua"]'));

  /* kolom samping: jadwal kunjungan, tanggapan panitia, pintasan */
  const judulS = [...d.querySelectorAll('#samping .scard__judul')].map((x) => x.textContent);
  cek('kolom samping: kartu Jadwal kunjungan, Tanggapan panitia, dan Perlu dikerjakan tampil', judulS.join('|') === 'Jadwal kunjungan|Tanggapan panitia|Perlu dikerjakan', judulS.join('|'));
  cek('kolom samping: pintasan menuju halaman Checklist bimbingan dan Lengkapi data', [...d.querySelectorAll('#samping .spintas__tautan')].map((a) => a.getAttribute('href')).join(',') === '/PKL/pembimbing/kunjungan/#monitoring,/PKL/pembimbing/data/');
  cek('menu: Ringkasan menyala; Checklist kunjungan dan Lengkapi data menu sendiri dan tiap menu menuju halaman sendiri', /Ringkasan/.test((d.querySelector('#rel .rel__item[aria-current="page"]') || {}).textContent || '') && /Panel Pembimbing/.test(d.querySelector('#rel .rel__sub').textContent) && [...d.querySelectorAll('#rel .rel__item')].map((a) => a.textContent).join('|') === 'Ringkasan|Checklist kunjungan|Lengkapi data', [...d.querySelectorAll('#rel .rel__item')].map((a) => a.textContent).join('|'));

  /* wawasan: grafik progres, perlu perhatian, kunjungan per bulan; penyaring status */
  cek('wawasan: satu panel dengan tiga tampilan (Progres, Perlu perhatian, Per bulan); awalnya donat + 3 batang', d.querySelectorAll('#wawasan .wpanel').length === 1 && d.querySelectorAll('#wawasan .wsegmen__tombol').length === 3 && !!d.querySelector('#wawasan .donat') && d.querySelectorAll('#wawasan .batang').length === 3);
  klik(w, [...d.querySelectorAll('#wawasan .wsegmen__tombol')].find((x) => /Per bulan/.test(x.textContent)));
  cek('wawasan: tampilan Per bulan memuat grafik batang 6 bulan', d.querySelectorAll('#wawasan .grafik__batang').length === 6 && [...d.querySelectorAll('#wawasan .wsegmen__tombol')].find((x) => /Per bulan/.test(x.textContent)).getAttribute('aria-selected') === 'true');
  klik(w, [...d.querySelectorAll('#wawasan .wsegmen__tombol')].find((x) => /Perlu perhatian/.test(x.textContent)));
  cek('wawasan: tampilan Perlu perhatian memuat daftar atau pesan terkendali', !!d.querySelector('#wawasan .wdaftar, #wawasan .wkosong'));
  klik(w, [...d.querySelectorAll('#wawasan .wsegmen__tombol')].find((x) => /Progres/.test(x.textContent)));
  const statusOpsi = [...d.querySelectorAll('#f-status option')].map((o) => o.textContent);
  cek('filter: pilihan status bimbingan tersedia', statusOpsi.includes('Terlambat dikunjungi') && statusOpsi.includes('Belum diterjunkan'), statusOpsi.join('|'));
  const semuaBaris = d.querySelectorAll('#tabel tbody tr').length;
  ketik(w, d.getElementById('f-status'), 'belum-diterjunkan');
  cek('filter: status Belum diterjunkan menyaring baris dan tombol Atur ulang muncul', d.querySelectorAll('#tabel tbody tr').length <= semuaBaris && d.getElementById('f-reset').hidden === false);
  klik(w, d.getElementById('f-reset'));
  cek('filter: Atur ulang mengembalikan semua baris', d.querySelectorAll('#tabel tbody tr').length === semuaBaris && d.getElementById('f-reset').hidden === true);

  /* cari murid */
  ketik(w, d.getElementById('cari'), 'zzzz-tidak-ada');
  cek('checklist: pencarian tanpa hasil menampilkan pesan', d.getElementById('kosong-saring').hidden === false && d.getElementById('tabel-bungkus').hidden === true);
  ketik(w, d.getElementById('cari'), '');

  /* catat kunjungan langkah demi langkah dari baris murid */
  const sebelum = db.pkl_kunjungan.length;
  klik(w, d.querySelector('#tabel tbody td.tabel__aksi-kolom button'));
  const dlg = d.querySelector('dialog.dlg--langkah[open]');
  cek('checklist: tombol Catat membuka kunjungan langkah demi langkah', !!dlg);
  for (let i = 0; i < 8 && dlg && dlg.isConnected; i++) {
    const opsi = dlg.querySelector('.langkah-opsi__tombol');
    const lanjut = [...dlg.querySelectorAll('.langkah__kaki button')].find((b) => !b.hidden && /Lanjut|Simpan/.test(b.textContent));
    if (/Simpan kunjungan/.test(lanjut ? lanjut.textContent : '')) break;
    if (opsi) opsi.click(); else if (lanjut) lanjut.click();
    await tunda(20);
  }
  if (dlg) dlg.querySelector('.langkah__kaki .tombol--utama').click();
  cek('checklist: kunjungan tersimpan dan tabel diperbarui', await tunggu(() => db.pkl_kunjungan.length > sebelum, 2500), galat.join(' || '));
  await tunggu(() => !d.querySelector('dialog.dlg--langkah[open]'), 2000);

  cek('checklist: tanpa galat JavaScript', galat.length === 0, galat.join(' || '));

  /* halaman Lengkapi data (halaman sendiri) */
  {
  const { w, d, galat } = await bukaHalaman({ file: 'src/PKL/pembimbing/data/index.html', url: 'https://situs.uji/PKL/pembimbing/data/', pengguna: guru, db, skrip: SKRIP });
  await tunggu(() => d.getElementById('isi-halaman').hidden === false && d.querySelectorAll('#tabel tbody tr').length > 0, 4000);
  cek('data: halaman tanpa kolom samping kunjungan, judul Lengkapi data', !d.getElementById('samping') && /Lengkapi data/.test(d.getElementById('h-judul').textContent));
  const menuData = [...d.querySelectorAll('#rel .rel__item')].map((a) => a.textContent).join('|');
  cek('data: tetap Panel Pembimbing; menu Lengkapi data menyala', d.querySelector('#rel .rel__sub').textContent === 'Panel Pembimbing' && /Lengkapi data/.test(d.querySelector('#rel .rel__item[aria-current="page"]').textContent), menuData);
  cek('data: judul berganti dan kolom data (status, jurnal, MoU, BA, tempat) tampil', /Lengkapi data/.test(d.getElementById('h-judul').textContent) && [...d.querySelectorAll('#tabel thead th')].map((x) => x.textContent).join('|').includes('Jurnal'), d.getElementById('h-judul').textContent);
  const btnLengkapi = [...d.querySelectorAll('#tabel tbody td.tabel__aksi-kolom button')].find((b) => /Lengkapi/.test(b.textContent));
  klik(w, btnLengkapi);
  const dl = d.querySelector('dialog.dlg[open]');
  cek('data: dialog Lengkapi berisi isian murid dan tempat', !!dl && !!dl.querySelector('#lk-m-status_pkl') && !!dl.querySelector('#lk-t-alamat'));
  ketik(w, dl.querySelector('#lk-t-alamat'), 'Jl. Uji 1');
  dl.querySelector('form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  cek('data: perubahan tersimpan ke tempat PKL', await tunggu(() => db.pkl_tempat.some((t) => t.alamat === 'Jl. Uji 1'), 2500), galat.join(' || '));
  cek('data: tanpa galat JavaScript', galat.length === 0, galat.join(' || '));
  }

  /* ---- Checklist kunjungan: satu halaman, tab Penerjunan / Monitoring / Penarikan; tabel di atas, grafik di bawah ---- */
  {
    const r = await bukaHalaman({ file: 'src/PKL/pembimbing/kunjungan/index.html', url: 'https://situs.uji/PKL/pembimbing/kunjungan/', pengguna: guru, db: buatDb(), skrip: SKRIP });
    const { w, d } = r;
    await tunggu(() => d.getElementById('isi-halaman').hidden === false && d.querySelectorAll('#tabel tbody tr').length > 0, 4000);
    cek('kunjungan: menu Checklist kunjungan menyala', d.querySelector('#rel .rel__item[aria-current="page"]').textContent === 'Checklist kunjungan');
    const tahapTab = [...d.querySelectorAll('#tahap [data-tahap]')];
    cek('kunjungan: tab Penerjunan / Monitoring / Penarikan, Penerjunan terpilih awal', tahapTab.map((b) => b.textContent).join('|') === 'Penerjunan|Monitoring|Penarikan' && tahapTab[0].getAttribute('aria-selected') === 'true');
    const urut = [...d.querySelectorAll('#bagian-tabel > *')].map((x) => x.id || x.className);
    cek('kunjungan: tabel di atas, grafik (wawasan) di bawah tabel', urut.indexOf('tabel-bungkus') < urut.indexOf('wawasan'), urut.join(','));
    for (const [tahap, nama, sudah] of [['penerjunan', 'Penerjunan', 'diterjunkan'], ['monitoring', 'Monitoring', 'penuh'], ['penarikan', 'Penarikan', 'ditarik']]) {
      klik(w, d.querySelector('#tahap [data-tahap="' + tahap + '"]'));
      const kep = [...d.querySelectorAll('#tabel thead th')].map((x) => x.textContent).join('|');
      const h = d.querySelectorAll('#tabs [data-tab]');
      const n = (i) => Number(h[i].querySelector('.tab-garis__n').textContent);
      cek(tahap + ': hanya kolom ' + nama + ', tombol Catat, tab Belum/Sudah ' + sudah + ', satu batang', kep === 'Murid|Kelas|Tempat PKL|' + nama + '|Terakhir dikunjungi|Aksi' && /Catat/.test(d.querySelector('#tabel tbody td.tabel__aksi-kolom').textContent) && h[2].textContent.includes('Sudah ' + sudah) && n(0) === n(1) + n(2) && d.querySelectorAll('#wawasan .batang').length === 1 && d.querySelector('#tahap [data-tahap="' + tahap + '"]').getAttribute('aria-selected') === 'true' && (tahap === 'penerjunan' || w.location.hash === '#' + tahap), kep + ' / ' + h[2].textContent);
    }
    klik(w, d.querySelector('#tahap [data-tahap="penerjunan"]'));
    klik(w, d.querySelector('#tabs [data-tab="belum"]'));
    const nama = [...d.querySelectorAll('#tabel tbody tr .tabel__buka')].map((b) => b.textContent);
    cek('penerjunan: tab Belum diterjunkan tidak memuat murid yang sudah diterjunkan', !nama.includes('Andi'), nama.join(','));
    cek('kunjungan: tanpa galat JavaScript', r.galat.length === 0, r.galat.join(' || '));
  }
  {
    const r = await bukaHalaman({ file: 'src/PKL/pembimbing/kunjungan/index.html', url: 'https://situs.uji/PKL/pembimbing/kunjungan/#penarikan', pengguna: guru, db: buatDb(), skrip: SKRIP });
    await tunggu(() => r.d.querySelectorAll('#tabel tbody tr').length > 0, 4000);
    cek('kunjungan: alamat #penarikan langsung membuka tab Penarikan', r.d.querySelector('#tahap [data-tahap="penarikan"]').getAttribute('aria-selected') === 'true' && /Penarikan/.test([...r.d.querySelectorAll('#tabel thead th')].map((x) => x.textContent).join('|')));
  }

  /* ---- wali kelas: memantau PKL murid di kelasnya ---- */
  {
    const db2 = buatDb();
    db2.kelas.find((k) => k.nama === 'XII DKV 1').wali_id = 'g1';
    const g1 = db2.akun.find((p) => p.id === 'g1');
    const r = await bukaHalaman({ file: 'src/PKL/pembimbing/kelas/index.html', url: 'https://situs.uji/PKL/pembimbing/kelas/', pengguna: g1, db: db2, skrip: SKRIP });
    await tunggu(() => r.d.getElementById('isi-halaman').hidden === false && r.d.querySelectorAll('#tabel tbody tr').length > 0, 4000);
    await tunggu(() => !!r.d.querySelector('#rel .rel__item--walas'), 3000);
    cek('wali kelas: menu Pantau kelas muncul dan menyala di halamannya', !!r.d.querySelector('#rel .rel__item--walas[aria-current="page"]') && /Pantau kelas/.test(r.d.querySelector('#rel .rel__item--walas').textContent) && r.d.querySelector('#rel .rel__item--walas').getAttribute('href') === '/PKL/pembimbing/kelas/', r.d.getElementById('rel').textContent.slice(0, 120));
    const menuW = [...r.d.querySelectorAll('#rel .rel__item')].map((a) => a.textContent).join('|');
    cek('wali kelas: Pantau kelas di bawah menu tahap', menuW === 'Ringkasan|Checklist kunjungan|Lengkapi data|Pantau kelas', menuW);
    cek('wali kelas: halaman kelas tanpa kolom samping kunjungan', !r.d.getElementById('samping') && r.d.getElementById('bukan-walas').hidden === true);
    const kep = [...r.d.querySelectorAll('#tabel thead th')].map((x) => x.textContent).join('|');
    cek('wali kelas: tabel pantauan kelas (murid, pembimbing, tempat, penerjunan, monitoring, penarikan) tanpa kolom Aksi', /Pembimbing/.test(kep) && /Penerjunan/.test(kep) && /Monitoring/.test(kep) && /Penarikan/.test(kep) && !/Aksi/.test(kep), kep);
    cek('wali kelas: judul Pantau PKL kelas dan ada baris murid kelasnya', /Pantau PKL kelas/.test(r.d.getElementById('h-judul').textContent) && r.d.querySelectorAll('#tabel tbody tr').length > 0, r.d.getElementById('h-judul').textContent);
    cek('wali kelas: tanpa galat JavaScript', r.galat.length === 0, r.galat.join(' || '));
  }
  /* ---- bukan wali kelas membuka halaman Pantau kelas ---- */
  {
    const db3 = buatDb();
    const g1 = db3.akun.find((p) => p.id === 'g1');
    const r = await bukaHalaman({ file: 'src/PKL/pembimbing/kelas/index.html', url: 'https://situs.uji/PKL/pembimbing/kelas/', pengguna: g1, db: db3, skrip: SKRIP });
    const muncul = await tunggu(() => r.d.getElementById('bukan-walas').hidden === false, 4000);
    cek('bukan wali kelas: halaman kelas memberi tahu khusus wali kelas, tabel disembunyikan', muncul && r.d.getElementById('bagian-tabel').hidden === true);
    cek('bukan wali kelas: tanpa galat JavaScript', r.galat.length === 0, r.galat.join(' || '));
  }
  console.log(hasil.join('\n'));
  console.log('Lolos: ' + hasil.filter((x) => x.startsWith('LOLOS')).length + ' / ' + hasil.length);
  process.exit(hasil.some((x) => x.startsWith('GAGAL')) ? 1 : 0);
})().catch((e) => { console.log(hasil.join('\n')); console.log('GALAT HARNESS:', e && e.stack); process.exit(1); });
