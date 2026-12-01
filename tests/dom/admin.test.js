const H = require('./harness.js');
const { cek, tunggu, tunda, buatDb, bukaHalaman, ketik, klik, hasil } = H;

(async () => {
  const db = buatDb();
  const admin = db.profil.find((p) => p.id === 'a1');
  const { w, d, galat } = await bukaHalaman({
    file: 'PKL/admin/index.html', url: 'https://situs.uji/PKL/admin/', pengguna: admin, db,
    skrip: ['assets/js/pkl-kontrol.js', 'assets/js/pkl-monitor.js', 'assets/js/pkl-halaman.js', 'assets/js/pkl-tautan-dudi.js', 'assets/js/pkl-kepala.js', 'assets/js/pkl-saring.js', 'assets/vendor/jspdf/jspdf.umd.min.js', 'assets/vendor/jspdf/jspdf.plugin.autotable.min.js', 'assets/js/pkl-laporan.js', 'assets/js/pkl-admin.js']
  });
  const siap = await tunggu(() => d.getElementById('memuat').hidden === true && d.getElementById('panel').hidden === false, 4000);
  cek('panel admin selesai memuat', siap);
  cek('sidebar admin terisi semua menu', d.querySelectorAll('#rel .rel__item').length === 18, d.querySelectorAll('#rel .rel__item').length + ' menu: ' + [...d.querySelectorAll('#rel .rel__label')].map((x) => x.textContent).join(', '));
  cek('Ringkasan memuat deretan angka dan tabel progres', d.querySelectorAll('#ringkas .strip__sel').length >= 10 && !!d.querySelector('#ringkas table'), d.querySelectorAll('#ringkas .strip__sel').length + ' sel');

  async function buka(hash) {
    w.location.hash = hash;
    w.dispatchEvent(new w.HashChangeEvent('hashchange'));
    await tunda(60);
  }
  const lihat = (id) => !d.getElementById(id).hidden;

  /* ---- setiap menu data: tanpa galat, ada isi ---- */
  const MENU_DATA = [['profil', 3], ['siswa', 5], ['tempat', 3], ['kunjungan', 5], ['kejadian', 2], ['laporan', 0], ['riwayat', 2], ['dudi', 1]];
  for (const [id, jumlah] of MENU_DATA) {
    await buka('#' + id);
    const baris = d.querySelectorAll('#tabel tbody tr').length;
    const pesanKosong = !d.getElementById('tidak-hasil').hidden;
    cek('menu "' + id + '" tampil: ' + (id === 'dudi' ? 'tab awal "Belum lengkap"' : jumlah + ' baris'), lihat('tabel-area') && (id === 'laporan' ? baris === 0 : (id === 'dudi' ? baris === jumlah : baris === jumlah)), baris + ' baris');
  }
  cek('judul halaman mengikuti menu', /Data DUDI/.test(d.getElementById('h-admin').textContent), d.getElementById('h-admin').textContent);

  /* ---- Data DUDI: tab, urut, buka dialog ---- */
  const tabsDudi = [...d.querySelectorAll('#tabs-saring .tab-garis')].map((b) => b.textContent.replace(/\s+/g, ' '));
  cek('Data DUDI: tab saring dengan jumlah', tabsDudi.length === 3 && /Belum lengkap/.test(tabsDudi.join('|')), tabsDudi.join(' | '));
  const th = d.querySelectorAll('#tabel thead .th-urut');
  klik(w, th[0]);
  cek('klik judul kolom mengurutkan (aria-sort)', d.querySelector('#tabel thead th[aria-sort="ascending"]') !== null);
  klik(w, d.querySelector('#tabel tbody tr'));
  cek('klik baris membuka formulir ubah tempat dengan tombol Tautan DUDI dan Hapus', !!d.querySelector('dialog.dlg[open]') && [...d.querySelectorAll('dialog.dlg[open] button')].some((b) => /Tautan DUDI/.test(b.textContent)) && [...d.querySelectorAll('dialog.dlg[open] button')].some((b) => b.textContent === 'Hapus'));
  [...d.querySelectorAll('dialog.dlg[open] button')].find((b) => b.textContent === 'Batal').click();
  cek('tombol Batal menutup panel', !d.querySelector('dialog.dlg[open]'));

  /* ---- tambah kunjungan lewat formulir admin ---- */
  await buka('#kunjungan');
  klik(w, d.getElementById('btn-tambah'));
  const f = d.querySelector('dialog.dlg[open]');
  cek('formulir tambah kunjungan terbuka dengan pilihan jenis', !!f && !!f.querySelector('#fld-jenis'));
  ketik(w, f.querySelector('#fld-tanggal'), '2026-12-15');
  ketik(w, f.querySelector('#fld-jenis'), 'monitoring');
  ketik(w, f.querySelector('#fld-siswa_id'), 's3');
  ketik(w, f.querySelector('#fld-kehadiran'), 'hadir');
  ketik(w, f.querySelector('#fld-sikap'), '3');
  ketik(w, f.querySelector('#fld-kesesuaian'), '4');
  const jumlahK = db.kunjungan.length;
  f.querySelector('form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  cek('kunjungan baru tersimpan lewat panel admin', await tunggu(() => db.kunjungan.length === jumlahK + 1, 2500), db.kunjungan.length);
  cek('kunjungan baru memakai pembimbing murid itu', db.kunjungan[db.kunjungan.length - 1].pembimbing_id === 'g1');

  /* ---- Wali kelas ---- */
  await buka('#walas');
  cek('Wali kelas: tabel 5 kelas muncul', lihat('walas-area') && d.querySelectorAll('#walas-tabel tbody tr').length === 5, d.querySelectorAll('#walas-tabel tbody tr').length);
  cek('Wali kelas: pilihan hanya berisi pembimbing (bukan admin)', [...d.querySelector('#walas-tabel select').options].map((o) => o.textContent).join('|') === '— belum ditetapkan —|Pak Budi|Sumirah, S.Pd.', [...d.querySelector('#walas-tabel select').options].map((o) => o.textContent).join('|'));
  const barisKelas = (k) => [...d.querySelectorAll('#walas-tabel tbody tr')].find((r) => r.querySelector('td').textContent === k);
  const pilihWali = barisKelas('XII RPL 1').querySelector('select');
  pilihWali.value = 'g2';
  pilihWali.dispatchEvent(new w.Event('change', { bubbles: true }));
  cek('Wali kelas: penetapan tersimpan di database', await tunggu(() => db.walas_kelas.some((x) => x.kelas === 'XII RPL 1' && x.wali_id === 'g2'), 2500), JSON.stringify(db.walas_kelas));
  cek('Wali kelas: tampilan menunjukkan wali yang baru dan ringkasan', await tunggu(() => barisKelas('XII RPL 1').querySelector('select').value === 'g2' && /1 dari 5 kelas/.test(d.getElementById('walas-ringkas').textContent), 2500), d.getElementById('walas-ringkas').textContent);
  barisKelas('XII RPL 1').querySelector('select').value = 'g1';
  barisKelas('XII RPL 1').querySelector('select').dispatchEvent(new w.Event('change', { bubbles: true }));
  cek('Wali kelas: mengganti wali menimpa (satu wali per kelas)', await tunggu(() => db.walas_kelas.filter((x) => x.kelas === 'XII RPL 1').length === 1 && db.walas_kelas[0].wali_id === 'g1', 2500), JSON.stringify(db.walas_kelas));
  await tunggu(() => !barisKelas('XII RPL 1').querySelector('select').disabled, 2500);
  barisKelas('XII RPL 1').querySelector('select').value = '';
  barisKelas('XII RPL 1').querySelector('select').dispatchEvent(new w.Event('change', { bubbles: true }));
  cek('Wali kelas: mengosongkan menghapus penetapan', await tunggu(() => db.walas_kelas.length === 0, 2500), JSON.stringify(db.walas_kelas));

  /* ---- Ekspor PDF ---- */
  w.jspdf.jsPDF.API.save = function (nama) { w._pdf = { nama: nama, kepala: Buffer.from(this.output('arraybuffer')).slice(0, 5).toString(), halaman: this.getNumberOfPages() }; return this; };
  await buka('#ekspor');
  cek('Ekspor: area tampil dengan 10 kartu laporan dan tombol paket lengkap', lihat('ekspor-area') && d.querySelectorAll('#ekspor-daftar .ekspor-kartu').length === 10 && !!d.getElementById('ekspor-paket'), d.querySelectorAll('#ekspor-daftar .ekspor-kartu').length);
  cek('Ekspor: judul halaman dan menu "Ekspor PDF" aktif', d.getElementById('h-admin').textContent === 'Ekspor PDF' && !!d.querySelector('#rel .rel__item--aktif') && /Ekspor PDF/.test(d.querySelector('#rel .rel__item--aktif').textContent), d.getElementById('h-admin').textContent);
  cek('Ekspor: tiap kartu punya tombol berlabel jelas dan bentuk halaman', [...d.querySelectorAll('#ekspor-daftar .ekspor-kartu')].every((k) => /Unduh PDF/.test(k.querySelector('button').textContent) && /A4 (potret|lanskap)/.test(k.textContent) && k.querySelector('button').getAttribute('aria-label')));
  cek('Ekspor: keterangan paket menyebut 10 laporan', /10 laporan/.test(d.getElementById('paket-meta').textContent), d.getElementById('paket-meta').textContent);
  d.getElementById('ttd-kepala').value = 'Drs. Contoh Kepala';
  d.getElementById('ttd-humas').value = 'Sumirah, S.Pd.';
  klik(w, d.querySelector('button[data-jenis="progres"]'));
  cek('Ekspor: tombol dinonaktifkan selama PDF dibuat (tidak bisa diklik dua kali)', [...d.querySelectorAll('#ekspor-area button[data-jenis]')].every((b) => b.disabled) && /Menyiapkan/.test(d.querySelector('button[data-jenis="progres"]').textContent));
  cek('Ekspor: PDF "Progres" dibuat dan disimpan dengan nama sesuai jenis dan tanggal', await tunggu(() => !!w._pdf, 10000) && /^PKL-SMK-Tamansiswa-Jetis_progres_2026-12-(19|20)\.pdf$/.test(w._pdf.nama) && w._pdf.kepala === '%PDF-' && w._pdf.halaman >= 1, JSON.stringify(w._pdf));
  cek('Ekspor: pemberitahuan sukses menyebut nama berkas dan jumlah halaman', await tunggu(() => /sudah diunduh/.test(d.getElementById('kabar').textContent), 3000) && /halaman/.test(d.getElementById('kabar').textContent), d.getElementById('kabar').textContent);
  cek('Ekspor: tombol aktif kembali dan teksnya pulih', await tunggu(() => [...d.querySelectorAll('#ekspor-area button[data-jenis]')].every((b) => !b.disabled), 3000) && d.querySelector('button[data-jenis="progres"]').textContent === 'Unduh PDF');
  cek('Ekspor: nama penandatangan diingat di browser ini', (() => { try { const o = JSON.parse(w.localStorage.getItem('pkl-ekspor-penandatangan')); return o.kepala === 'Drs. Contoh Kepala' && o.humas === 'Sumirah, S.Pd.'; } catch (e) { return false; } })());
  w._pdf = null;
  klik(w, d.getElementById('ekspor-paket'));
  cek('Ekspor: paket lengkap menghasilkan satu PDF bernama "Laporan-Lengkap" dengan banyak halaman', await tunggu(() => !!w._pdf, 15000) && /Laporan-Lengkap_2026-12-(19|20)\.pdf$/.test(w._pdf.nama) && w._pdf.halaman >= 10, JSON.stringify(w._pdf));
  await tunggu(() => [...d.querySelectorAll('#ekspor-area button[data-jenis]')].every((b) => !b.disabled), 5000);
  await buka('#siswa');
  await buka('#ekspor');
  cek('Ekspor: pindah tab lalu kembali tidak menggandakan kartu', d.querySelectorAll('#ekspor-daftar .ekspor-kartu').length === 10);
  cek('Ekspor: nama penandatangan terisi lagi dari browser', d.getElementById('ttd-kepala').value === 'Drs. Contoh Kepala');

  /* pustaka PDF gagal dimuat (mis. tanpa jaringan): pesan jelas, tombol pulih */
  delete w.jspdf;
  w.document.head.appendChild = (el) => { setTimeout(() => el.onerror && el.onerror(), 0); };
  klik(w, d.querySelector('button[data-jenis="dudi"]'));
  cek('Ekspor: pustaka PDF gagal dimuat -> pesan galat jelas di pemberitahuan', await tunggu(() => /Pustaka PDF gagal dimuat/.test(d.getElementById('kabar').textContent) && d.getElementById('kabar').classList.contains('kabar--galat'), 3000), d.getElementById('kabar').textContent);
  cek('Ekspor: setelah gagal tombol aktif kembali', [...d.querySelectorAll('#ekspor-area button[data-jenis]')].every((b) => !b.disabled));

  /* ---- Plot pembimbing ---- */
  await buka('#plot');
  cek('Plot: tabel murid muncul', lihat('plot-area') && d.querySelectorAll('#plot-tabel tbody tr').length === 5);
  const cb = d.querySelectorAll('#plot-tabel tbody input[type=checkbox]');
  klik(w, cb[0]);
  d.getElementById('plot-tujuan').value = 'g2';
  d.getElementById('plot-tujuan').dispatchEvent(new w.Event('change', { bubbles: true }));
  cek('tombol Pindahkan aktif setelah murid dan tujuan dipilih', d.getElementById('plot-pindah').disabled === false, d.getElementById('plot-pindah').textContent);
  klik(w, d.getElementById('plot-pindah'));
  const konf = d.querySelector('dialog.dlg[open]');
  cek('konfirmasi pemindahan muncul', !!konf && /Pindahkan/.test(konf.textContent));
  [...konf.querySelectorAll('button')].find((b) => /^Pindahkan$/.test(b.textContent)).click();
  cek('murid dipindahkan ke pembimbing tujuan', await tunggu(() => db.siswa.find((s) => s.id === 's1').pembimbing_id === 'g2', 2500), db.siswa.find((s) => s.id === 's1').pembimbing_id);

  /* ---- Pengaturan ---- */
  await buka('#pengaturan');
  cek('Pengaturan: periode terisi dari database', lihat('pengaturan-area') && d.getElementById('p-mulai').value === '2026-10-01' && d.getElementById('p-maks').value === '10', d.getElementById('p-maks').value);
  ketik(w, d.getElementById('p-maks'), '12');
  d.getElementById('form-pengaturan').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  cek('pengaturan tersimpan', await tunggu(() => db.pkl_periode[0].maks_kunjungan === 12, 2500), db.pkl_periode[0].maks_kunjungan);

  /* ---- Antrean bantuan ---- */
  await buka('#bantuan');
  cek('Antrean bantuan: 1 kartu menunggu', lihat('bantuan-area') && d.querySelectorAll('#bantuan-daftar .bantuan').length === 1, d.querySelectorAll('#bantuan-daftar .bantuan').length);
  const kb = d.querySelector('#bantuan-daftar .bantuan');
  const tombolSelesai = [...kb.querySelectorAll('button')].find((b) => /tandai selesai/.test(b.textContent));
  klik(w, tombolSelesai);
  cek('menandai selesai tanpa tanggapan ditolak', !kb.querySelector('.field__error').hidden, kb.querySelector('.field__error').textContent);
  ketik(w, kb.querySelector('textarea'), 'Sudah dikoordinasikan dengan DUDI.');
  klik(w, tombolSelesai);
  cek('tanggapan tersimpan dan status Selesai', await tunggu(() => db.log_kejadian.find((k) => k.id === 'j1').status === 'Selesai', 2500) && db.log_kejadian.find((k) => k.id === 'j1').tanggapan_panitia.startsWith('Sudah'));

  /* ---- Pengingat ---- */
  await buka('#pengingat');
  cek('Pengingat: daftar guru tampil', lihat('pengingat-area') && d.querySelectorAll('#pengingat-daftar .pengingat').length >= 1, d.getElementById('pengingat-ringkas').textContent);
  d.getElementById('pengingat-ambang').value = '14';
  d.getElementById('pengingat-ambang').dispatchEvent(new w.Event('change', { bubbles: true }));
  cek('mengganti ambang hari memperbarui ringkasan', /14 hari/.test(d.getElementById('pengingat-ringkas').textContent), d.getElementById('pengingat-ringkas').textContent);

  /* ---- Rekap ---- */
  await buka('#rekap');
  cek('Rekap: tabel per pembimbing', lihat('rekap-area') && d.querySelectorAll('#rekap-tabel tbody tr').length === 2, d.querySelectorAll('#rekap-tabel tbody tr').length);
  for (const bentuk of ['kelas', 'tempat', 'murid']) {
    d.getElementById('rekap-bentuk').value = bentuk;
    d.getElementById('rekap-bentuk').dispatchEvent(new w.Event('change', { bubbles: true }));
    cek('Rekap bentuk ' + bentuk + ' tampil', d.querySelectorAll('#rekap-tabel tbody tr').length > 0, d.querySelectorAll('#rekap-tabel tbody tr').length + ' baris');
  }
  klik(w, d.getElementById('rekap-cetak'));
  cek('tombol Cetak memanggil print', w._dicetak === true);

  /* ---- Akun: tambah ---- */
  await buka('#profil');
  klik(w, d.getElementById('btn-tambah'));
  const fa = d.querySelector('dialog.dlg[open]');
  cek('formulir tambah akun terbuka dengan sandi terisi acak', !!fa && fa.querySelector('#fld-sandi').value.length === 12, fa && fa.querySelector('#fld-sandi').value.length);
  ketik(w, fa.querySelector('#fld-nomor_induk'), 'guru.baru');
  ketik(w, fa.querySelector('#fld-nama'), 'Guru Baru');
  fa.querySelector('form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  cek('akun baru dibuat', await tunggu(() => db.profil.some((p) => p.nomor_induk === 'guru.baru'), 2500));

  /* ---- Riwayat ---- */
  await buka('#riwayat');
  const rr = [...d.querySelectorAll('#tabel tbody tr')].map((r) => r.textContent.replace(/\s+/g, ' ')).join(' || ');
  cek('Riwayat: ringkasan perubahan terbaca (nama pembimbing, bukan id)', /Pembimbing: Pak Budi → Sumirah/.test(rr), rr.slice(0, 200));

  klik(w, d.querySelector('.rel__tepi'));
  cek('tombol tepi mengecilkan sidebar (rel-mini)', d.body.classList.contains('rel-mini'));
  cek('tidak ada galat JavaScript selama seluruh skenario admin', galat.length === 0, galat.join(' || '));
  console.log(hasil.join('\n'));
  console.log('Lolos: ' + hasil.filter((x) => x.startsWith('LOLOS')).length + ' / ' + hasil.length);
  process.exit(hasil.some((x) => x.startsWith('GAGAL')) ? 1 : 0);
})().catch((e) => { console.log(hasil.join('\n')); console.log('GALAT HARNESS:', e && e.stack); process.exit(1); });
