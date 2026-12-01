const H = require('./harness.js');
const { cek, tunggu, tunda, buatDb, bukaHalaman, klik, hasil } = H;

(async () => {
  const db = buatDb();
  const guru = db.profil.find((p) => p.id === 'g1');
  const { w, d, galat } = await bukaHalaman({
    file: 'PKL/pembimbing/index.html', url: 'https://situs.uji/PKL/pembimbing/', pengguna: guru, db,
    skrip: ['assets/js/pkl-data.js', 'assets/js/pkl-monitor.js', 'assets/js/pkl-kontrol.js', 'assets/js/pkl-draf.js', 'assets/js/pkl-kepala.js', 'assets/js/pkl-saring.js', 'assets/js/pkl-walas.js', 'assets/js/pkl-rute.js', 'assets/js/pkl-langkah.js', 'assets/js/pkl-halaman-rute.js']
  });
  const siap = await tunggu(() => d.getElementById('isi-halaman').hidden === false, 4000);
  cek('rute: halaman selesai memuat', siap, galat.join(' || '));
  const kartu = [...d.querySelectorAll('#rute .rute__kartu')];
  cek('rute: tempat yang perlu dikunjungi tampil sebagai kartu bernomor dengan status', kartu.length > 0 && kartu.every((k) => k.querySelector('.rute__status') && k.querySelector('.rute__nomor')), String(kartu.length));
  cek('rute: ringkasan angka (strip) dan keterangan spanduk terisi', d.querySelectorAll('#strip .strip__sel').length === 4 && /paling mendesak/.test(d.getElementById('ringkas-teks').textContent), d.getElementById('ringkas-teks').textContent);
  cek('rute: tidak ada pilihan jenis kunjungan di halaman', !d.querySelector('#rute select'));

  klik(w, kartu[0].querySelector('.rute__mulai'));
  const dlg = d.querySelector('dialog.dlg--langkah[open]');
  cek('langkah: dialog terbuka dengan satu pertanyaan per layar', !!dlg && !!dlg.querySelector('.langkah__tanya'));
  const sebelum = db.kunjungan.length;
  /* maju sampai layar foto: murid (bila banyak) -> hadir -> sikap -> sesuai -> catatan -> foto */
  for (let i = 0; i < 8 && dlg.isConnected; i++) {
    const opsi = dlg.querySelector('.langkah-opsi__tombol');
    const lanjut = [...dlg.querySelectorAll('.langkah__kaki button')].find((b) => !b.hidden && /Lanjut|Simpan/.test(b.textContent));
    if (/Simpan kunjungan/.test(lanjut ? lanjut.textContent : '')) break;
    if (opsi) { opsi.click(); } else if (lanjut) { lanjut.click(); }
    await tunda(20);
  }
  cek('langkah: layar terakhir (foto) memakai kamera dan tombol Simpan', !!dlg.querySelector('input[type=file][capture]') && /Simpan kunjungan/.test(dlg.querySelector('.langkah__kaki .tombol--utama').textContent));
  dlg.querySelector('.langkah__kaki .tombol--utama').click();
  cek('langkah: kunjungan tersimpan ke data', await tunggu(() => db.kunjungan.length > sebelum, 2500), galat.join(' || ') + ' ' + (dlg.querySelector('.langkah__galat') || {}).textContent);
  cek('langkah: dialog menutup dan kabar tampil', await tunggu(() => !d.querySelector('dialog.dlg--langkah[open]') && /dicatat untuk/.test(d.getElementById('kabar').textContent), 2000), d.getElementById('kabar').textContent);
  cek('rute: tanpa galat JavaScript', galat.length === 0, galat.join(' || '));
  console.log(hasil.join('\n'));
  console.log('Lolos: ' + hasil.filter((x) => x.startsWith('LOLOS')).length + ' / ' + hasil.length);
  process.exit(hasil.some((x) => x.startsWith('GAGAL')) ? 1 : 0);
})().catch((e) => { console.log(hasil.join('\n')); console.log('GALAT HARNESS:', e && e.stack); process.exit(1); });
