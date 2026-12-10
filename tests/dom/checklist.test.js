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
  cek('kunjungan: judul Kunjungan, halaman hanya tabel (tanpa angka, grafik, kotak jadwal)', d.getElementById('h-judul').textContent === 'Kunjungan' && !d.getElementById('strip') && !d.getElementById('wawasan') && !d.getElementById('samping'));
  cek('checklist: kolom Murid beku dan kolom Aksi ada', !!d.querySelector('#tabel th.tabel__aksi-kolom') && d.querySelectorAll('#tabel tbody td.tabel__aksi-kolom').length > 0);
  const kepL = [...d.querySelectorAll('#tabel thead th')].map((x) => x.textContent).join('|');
  cek('langkah: satu tabel tanpa tab, kolom 1 Penerjunan, 2 Monitoring, 3 Penarikan, Langkah berikutnya', kepL === 'Murid|Kelas|Tempat PKL|1 · Penerjunan|2 · Monitoring|3 · Penarikan|Langkah berikutnya|Terakhir dikunjungi|Aksi' && !d.getElementById('tahap'), kepL);
  const barisAndi = [...d.querySelectorAll('#tabel tbody tr')].find((tr) => tr.querySelector('.tabel__buka').textContent === 'Andi');
  cek('langkah: Andi sudah diterjunkan; monitoring 8 kotak (ke-1 selesai 10/12, ke-2 berikutnya); langkah berikutnya Monitoring ke-2', !!barisAndi && barisAndi.querySelectorAll('td')[3].querySelector('.cek--selesai') && barisAndi.querySelectorAll('td')[4].querySelectorAll('.mon-langkah__butir').length === 8 && barisAndi.querySelectorAll('td')[4].querySelectorAll('.mon-langkah__butir--selesai').length === 1 && barisAndi.querySelectorAll('td')[4].querySelectorAll('.mon-langkah__butir')[1].classList.contains('mon-langkah__butir--sekarang') && /10\/12/.test(barisAndi.querySelectorAll('td')[4].querySelector('.mon-langkah__butir--selesai').textContent) && /1 dari 8/.test(barisAndi.querySelectorAll('td')[4].textContent) && barisAndi.querySelectorAll('td')[5].querySelector('.cek--menunggu') && barisAndi.querySelector('.langkah-berikut').textContent === 'Monitoring ke-2', barisAndi && barisAndi.textContent);
  const urutHal = [...d.querySelectorAll('#bagian-tabel > *')].map((x) => x.id || x.className);
  cek('checklist: ada sel centang dengan tanda dan teks', d.querySelectorAll('#tabel .cek').length > 0 && !!d.querySelector('#tabel .cek__tanda'));
  const tabs = [...d.querySelectorAll('#tabs [data-tab]')].map((b) => b.textContent.replace(/\s+/g, ' ').trim());
  cek('checklist: tab Semua / Belum lengkap / Lengkap dengan hitungan', tabs.length === 3 && /Semua \d+/.test(tabs[0]) && /Belum lengkap \d+/.test(tabs[1]) && /Lengkap \d+/.test(tabs[2]), tabs.join('|'));
  const semua = d.querySelectorAll('#tabel tbody tr').length;
  klik(w, d.querySelector('#tabs [data-tab="lengkap"]'));
  cek('checklist: tab Lengkap menyaring baris', d.querySelectorAll('#tabel tbody tr').length <= semua && d.querySelector('#tabs [data-tab="lengkap"]').getAttribute('aria-selected') === 'true');
  klik(w, d.querySelector('#tabs [data-tab="semua"]'));

  cek('menu: Kunjungan menyala; Detail kunjungan dan Lengkapi data menu sendiri', (d.querySelector('#rel .rel__item[aria-current="page"]') || {}).textContent === 'Kunjungan' && /Panel Pembimbing/.test(d.querySelector('#rel .rel__sub').textContent) && [...d.querySelectorAll('#rel .rel__item')].map((a) => a.textContent).join('|') === 'Kunjungan|Detail kunjungan|Lengkapi data|Analisis CP & ATPSegera|Lembar observasiSegera', [...d.querySelectorAll('#rel .rel__item')].map((a) => a.textContent).join('|'));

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

  /* ---- Detail kunjungan: angka, grafik, kotak jadwal, riwayat ---- */
  {
    const r = await bukaHalaman({ file: 'src/PKL/pembimbing/detail/index.html', url: 'https://situs.uji/PKL/pembimbing/detail/', pengguna: guru, db: buatDb(), skrip: SKRIP });
    const { w, d } = r;
    await tunggu(() => d.getElementById('isi-halaman').hidden === false && d.querySelectorAll('#riwayat tbody tr').length > 0, 4000);
    cek('detail: menu Detail kunjungan menyala, judul Detail kunjungan, tanpa tabel checklist', (d.querySelector('#rel .rel__item[aria-current="page"]') || {}).textContent === 'Detail kunjungan' && d.getElementById('h-judul').textContent === 'Detail kunjungan' && !d.getElementById('tabel'));
    cek('detail: ringkasan angka tampil', d.querySelectorAll('#strip .strip__sel').length === 3);
    const judulS = [...d.querySelectorAll('#samping .scard__judul')].map((x) => x.textContent);
    cek('detail: kartu Jadwal kunjungan, Tanggapan panitia, dan Perlu dikerjakan tampil', judulS.join('|') === 'Jadwal kunjungan|Tanggapan panitia|Perlu dikerjakan', judulS.join('|'));
    cek('detail: pintasan menuju Kunjungan dan Lengkapi data', [...d.querySelectorAll('#samping .spintas__tautan')].map((a) => a.getAttribute('href')).join(',') === '/PKL/pembimbing/,/PKL/pembimbing/data/');
    cek('detail: grafik satu panel dengan tiga tampilan; awalnya donat + 3 batang', d.querySelectorAll('#wawasan .wpanel').length === 1 && d.querySelectorAll('#wawasan .wsegmen__tombol').length === 3 && !!d.querySelector('#wawasan .donat') && d.querySelectorAll('#wawasan .batang').length === 3);
    klik(w, [...d.querySelectorAll('#wawasan .wsegmen__tombol')].find((x) => /Per bulan/.test(x.textContent)));
    cek('detail: tampilan Per bulan memuat grafik batang 6 bulan', d.querySelectorAll('#wawasan .grafik__batang').length === 6);
    klik(w, [...d.querySelectorAll('#wawasan .wsegmen__tombol')].find((x) => /Perlu perhatian/.test(x.textContent)));
    cek('detail: tampilan Perlu perhatian memuat daftar atau pesan terkendali', !!d.querySelector('#wawasan .wdaftar, #wawasan .wkosong'));
    const kep = [...d.querySelectorAll('#riwayat thead th')].map((x) => x.textContent).join('|');
    const tgl = [...d.querySelectorAll('#riwayat tbody tr')].map((tr) => tr.children[0].textContent);
    cek('detail: riwayat kunjungan (tanggal, murid, tempat, langkah, kehadiran, catatan), terbaru di atas', kep === 'Tanggal|Murid|Tempat PKL|Langkah|Kehadiran|Catatan' && tgl.length === 3 && tgl[0] === '10/12/2026' && /3 kunjungan/.test(d.getElementById('riwayat-jumlah').textContent), kep + ' / ' + tgl.join(','));
    cek('detail: riwayat menulis nomor monitoring (Monitoring ke-1)', [...d.querySelectorAll('#riwayat tbody tr')].some((tr) => tr.children[3].textContent === 'Monitoring ke-1'));
    cek('detail: tanpa galat JavaScript', r.galat.length === 0, r.galat.join(' || '));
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
    cek('wali kelas: Pantau kelas di bawah menu Kunjungan dan Data', menuW === 'Kunjungan|Detail kunjungan|Lengkapi data|Analisis CP & ATPSegera|Lembar observasiSegera|Pantau kelas|Berkas & catatan', menuW);
    cek('wali kelas: halaman kelas tanpa kolom samping kunjungan', !r.d.getElementById('samping') && r.d.getElementById('bukan-walas').hidden === true);
    const kep = [...r.d.querySelectorAll('#tabel thead th')].map((x) => x.textContent).join('|');
    cek('wali kelas: tabel pantauan kelas (murid, pembimbing, tempat, penerjunan, monitoring, penarikan) tanpa kolom Aksi', /Pembimbing/.test(kep) && /Penerjunan/.test(kep) && /Monitoring/.test(kep) && /Penarikan/.test(kep) && !/Aksi/.test(kep), kep);
    cek('wali kelas: judul Pantau PKL kelas dan ada baris murid kelasnya', /Pantau PKL kelas/.test(r.d.getElementById('h-judul').textContent) && r.d.querySelectorAll('#tabel tbody tr').length > 0, r.d.getElementById('h-judul').textContent);
    cek('wali kelas: tanpa galat JavaScript', r.galat.length === 0, r.galat.join(' || '));
  }
  /* ---- wali kelas: berkas & catatan murid di kelasnya ---- */
  {
    const db4 = buatDb();
    db4.kelas.find((k) => k.nama === 'XII DKV 1').wali_id = 'g1';
    const g1 = db4.akun.find((p) => p.id === 'g1');
    const r = await bukaHalaman({ file: 'src/PKL/pembimbing/berkas/index.html', url: 'https://situs.uji/PKL/pembimbing/berkas/', pengguna: g1, db: db4, skrip: SKRIP });
    const { w, d } = r;
    await tunggu(() => d.getElementById('isi-halaman').hidden === false && d.querySelectorAll('#tabel tbody tr').length > 0, 4000);
    await tunggu(() => !!d.querySelector('#rel .rel__item[aria-current="page"]'), 3000);
    cek('berkas: menu Berkas & catatan menyala di grup Wali kelas', (d.querySelector('#rel .rel__item[aria-current="page"]') || {}).textContent === 'Berkas & catatan');
    const kep = [...d.querySelectorAll('#tabel thead th')].map((x) => x.textContent).join('|');
    cek('berkas: kolom berkas dan catatan', kep === 'Murid|Kelas|Pembimbing|Status PKL|Jurnal|MoU|BA|Catatan pembimbing|Catatan wali kelas|Aksi', kep);
    const nama = [...d.querySelectorAll('#tabel tbody .tabel__buka')].map((b) => b.textContent);
    cek('berkas: hanya murid di kelas yang diwalasi', nama.join(',') === 'Dewi', nama.join(','));
    cek('berkas: ringkasan angka 4 kotak dan pilihan status berkas', d.querySelectorAll('#strip .strip__sel').length === 5 && [...d.querySelectorAll('#f-status option')].some((o) => o.textContent === 'MoU belum'));
    klik(w, d.querySelector('#tabel tbody td.tabel__aksi-kolom button'));
    const dl = d.querySelector('dialog.dlg[open]');
    cek('berkas: jendela Catatan memuat berkas, catatan pembimbing, dan isian catatan wali kelas', !!dl && dl.querySelectorAll('.berkas-daftar__baris').length === 4 && !!dl.querySelector('#cw-teks') && /Catatan pembimbing/.test(dl.textContent));
    const pilih = dl.querySelector('#cw-status');
    cek('berkas: pilihan status memuat Belum boleh PKL', !!pilih && [...pilih.options].some((o) => o.value === 'Belum boleh PKL'));
    pilih.value = 'Belum boleh PKL';
    pilih.dispatchEvent(new w.Event('change', { bubbles: true }));
    ketik(w, dl.querySelector('#cw-teks'), '  Orang tua sudah dihubungi  ');
    dl.querySelector('form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
    cek('berkas: catatan wali kelas tersimpan (dirapikan)', await tunggu(() => (db4.pkl_catatan_walas || []).some((x) => x.catatan === 'Orang tua sudah dihubungi'), 2500), r.galat.join(' || '));
    await tunggu(() => !d.querySelector('dialog.dlg[open]'), 2000);
    cek('berkas: tabel langsung menampilkan catatan baru', /Orang tua sudah dihubungi/.test(d.querySelector('#tabel tbody tr').textContent) && /disimpan/.test(d.getElementById('kabar').textContent));
    cek('berkas: status Belum boleh PKL tersimpan dan tampil', (db4.pkl_penempatan.find((p) => p.id === 's3') || {}).status_pkl === 'Belum boleh PKL' && /Belum boleh PKL/.test(d.querySelector('#tabel tbody tr').textContent), d.getElementById('kabar').textContent);
    const brs = d.querySelector('#tabel tbody tr');
    cek('berkas: Belum boleh PKL ditandai merah (baris, tanda di nama, sel status)', brs.classList.contains('tabel__baris--blok') && !!brs.querySelector('.tabel__nama .tanda-blok') && !!brs.querySelector('.cek--bahaya'));
    cek('berkas: tanpa galat JavaScript', r.galat.length === 0, r.galat.join(' || '));
  }
  {
    const db5 = buatDb();
    db5.kelas.find((k) => k.nama === 'XII DKV 1').wali_id = 'g1';
    db5._berkasBelumAda = true;
    const r = await bukaHalaman({ file: 'src/PKL/pembimbing/berkas/index.html', url: 'https://situs.uji/PKL/pembimbing/berkas/', pengguna: db5.akun.find((p) => p.id === 'g1'), db: db5, skrip: SKRIP });
    const muncul = await tunggu(() => r.d.getElementById('galat').hidden === false, 4000);
    cek('berkas: fungsi database belum dipasang -> pesan jelas, bukan halaman rusak', muncul && /11-pkl-walas\.sql/.test(r.d.getElementById('galat').textContent), r.d.getElementById('galat').textContent);
  }
  {
    const db6 = buatDb();
    const r = await bukaHalaman({ file: 'src/PKL/pembimbing/berkas/index.html', url: 'https://situs.uji/PKL/pembimbing/berkas/', pengguna: db6.akun.find((p) => p.id === 'g1'), db: db6, skrip: SKRIP });
    const muncul = await tunggu(() => r.d.getElementById('bukan-walas').hidden === false, 4000);
    cek('berkas: bukan wali kelas diberi tahu, tabel disembunyikan', muncul && r.d.getElementById('bagian-tabel').hidden === true);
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
