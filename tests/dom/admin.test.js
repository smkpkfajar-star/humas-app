const H = require('./harness.js');
const { cek, tunggu, tunda, buatDb, bukaHalaman, ketik, klik, hasil } = H;

(async () => {
  const db = buatDb();
  const admin = db.akun.find((p) => p.id === 'a1');
  const SKRIP = ['src/assets/js/pkl/bentuk.js', 'src/assets/js/pkl/kontrol.js', 'src/assets/js/pkl/monitor.js', 'src/assets/js/pkl/halaman.js', 'src/assets/js/pkl/tautan-dudi.js', 'src/assets/js/pkl/kepala.js', 'src/assets/js/pkl/saring.js', 'public/assets/vendor/jspdf/jspdf.umd.min.js', 'public/assets/vendor/jspdf/jspdf.plugin.autotable.min.js', 'src/assets/js/pkl/laporan.js', 'src/assets/js/pkl/grafik.js', 'src/assets/js/pkl/admin.js'];
  const { w, d, galat, klien } = await bukaHalaman({
    file: 'src/PKL/admin/index.html', url: 'https://situs.uji/PKL/admin/', pengguna: admin, db,
    skrip: SKRIP
  });
  const siap = await tunggu(() => d.getElementById('memuat').hidden === true && d.getElementById('panel').hidden === false, 4000);
  cek('panel admin selesai memuat', siap);
  cek('sidebar admin terisi semua menu', d.querySelectorAll('#rel .rel__item').length === 15, d.querySelectorAll('#rel .rel__item').length + ' menu: ' + [...d.querySelectorAll('#rel .rel__label')].map((x) => x.textContent).join(', '));
  cek('Ringkasan: tiga kartu pintasan dan panel grafik dengan tiga tampilan (Progres, Perlu perhatian, Per bulan)', d.querySelectorAll('#ringkas .baris-info .scard').length === 3 && d.querySelectorAll('#ringkas .wpanel .wsegmen__tombol').length === 3 && !!d.querySelector('#ringkas .wpanel .donat'), String(d.querySelectorAll('#ringkas .wpanel').length));
  klik(w, [...d.querySelectorAll('#ringkas .wsegmen__tombol')].find((x) => /Per bulan/.test(x.textContent)));
  cek('Ringkasan: tampilan Per bulan memuat grafik batang 6 bulan', d.querySelectorAll('#ringkas .grafik__batang').length === 6);
  klik(w, [...d.querySelectorAll('#ringkas .wsegmen__tombol')].find((x) => /Progres/.test(x.textContent)));
  cek('Ringkasan memuat deretan angka dan tabel progres', d.querySelectorAll('#ringkas .strip__sel').length >= 10 && !!d.querySelector('#ringkas table'), d.querySelectorAll('#ringkas .strip__sel').length + ' sel');

  async function buka(hash) {
    w.location.hash = hash;
    w.dispatchEvent(new w.HashChangeEvent('hashchange'));
    await tunda(60);
  }
  const lihat = (id) => !d.getElementById(id).hidden;

  /* ---- setiap menu data: tanpa galat, ada isi ---- */
  const MENU_DATA = [['profil', 3], ['siswa', 5], ['tempat', 3], ['kunjungan', 5], ['kejadian', 2], ['riwayat', 2], ['dudi', 1]];
  for (const [id, jumlah] of MENU_DATA) {
    await buka('#' + id);
    const baris = d.querySelectorAll('#tabel tbody tr').length;
    const pesanKosong = !d.getElementById('tidak-hasil').hidden;
    cek('menu "' + id + '" tampil: ' + (id === 'dudi' ? 'tab awal "Belum lengkap"' : jumlah + ' baris'), lihat('tabel-area') && baris === jumlah, baris + ' baris');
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
  const jumlahK = db.pkl_kunjungan.length;
  f.querySelector('form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  cek('kunjungan baru tersimpan lewat panel admin', await tunggu(() => db.pkl_kunjungan.length === jumlahK + 1, 2500), db.pkl_kunjungan.length);
  cek('kunjungan baru memakai pembimbing murid itu', db.pkl_kunjungan[db.pkl_kunjungan.length - 1].guru_id === 'g1' && db.pkl_kunjungan[db.pkl_kunjungan.length - 1].penempatan_id === 's3');

  /* ---- Kelas dan wali kelas ---- */
  await buka('#walas');
  cek('Kelas: tabel 5 kelas muncul', lihat('walas-area') && d.querySelectorAll('#walas-tabel tbody tr').length === 5, d.querySelectorAll('#walas-tabel tbody tr').length);
  cek('Kelas: pilihan wali hanya berisi guru (bukan admin)', [...d.querySelector('#walas-tabel select').options].map((o) => o.textContent).join('|') === '— belum ditetapkan —|Pak Budi|Sumirah, S.Pd.', [...d.querySelector('#walas-tabel select').options].map((o) => o.textContent).join('|'));
  const barisKelas = (k) => [...d.querySelectorAll('#walas-tabel tbody tr')].find((r) => r.querySelector('td').textContent === k);
  const rpl1 = () => db.kelas.find((k) => k.nama === 'XII RPL 1');
  const pilih = async (v) => {
    await tunggu(() => !barisKelas('XII RPL 1').querySelector('select').disabled, 2500);
    const s = barisKelas('XII RPL 1').querySelector('select');
    s.value = v;
    s.dispatchEvent(new w.Event('change', { bubbles: true }));
  };
  await pilih('g2');
  cek('Kelas: penetapan wali tersimpan di database', await tunggu(() => rpl1().wali_id === 'g2', 2500), rpl1().wali_id);
  cek('Kelas: tampilan menunjukkan wali yang baru dan ringkasan', await tunggu(() => barisKelas('XII RPL 1').querySelector('select').value === 'g2' && /1 dari 5 kelas/.test(d.getElementById('walas-ringkas').textContent), 2500), d.getElementById('walas-ringkas').textContent);
  await pilih('');
  cek('Kelas: mengosongkan wali tersimpan sebagai null', await tunggu(() => rpl1().wali_id === null, 2500), rpl1().wali_id);
  ketik(w, d.getElementById('kelas-nama'), 'XII TITL 1');
  ketik(w, d.getElementById('kelas-jurusan'), 'TITL');
  d.getElementById('walas-tambah').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  cek('Kelas: kelas baru tingkat 12 tahun aktif tersimpan', await tunggu(() => db.kelas.some((k) => k.nama === 'XII TITL 1' && k.tingkat === 12 && k.tahun_ajaran_id === 'ta1'), 2500), db.kelas.length);

  /* ---- Ekspor PDF ---- */
  H.tangkapPdf(w);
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

  /* ---- Unduh PDF di setiap tab (data sesuai database dan penyaring yang aktif) ---- */
  const unduhPdf = async () => {
    w._pdf = null;
    klik(w, d.getElementById('pdf-halaman'));
    await tunggu(() => !!w._pdf, 20000);
    await tunggu(() => !d.getElementById('pdf-halaman').disabled, 8000);
    return w._pdf;
  };
  const gtp = () => H.gabungTeksPdf(w._pdf.doc);
  const ubah = (win, el, v) => { el.value = v; el.dispatchEvent(new win.Event('change', { bubbles: true })); };
  const namaPdf = (id) => new RegExp('^PKL-SMK-Tamansiswa-Jetis_' + id + '_2026-12-(19|20)\\.pdf$');
  for (const id of ['pengaturan', 'ekspor']) {
    await buka('#' + id);
    cek('PDF: tombol disembunyikan di tab ' + id + ' (bukan data)', d.getElementById('pdf-halaman').hidden === true);
  }
  const TAB_DATA = [
    ['profil', 'Data Akun', 3, 3], ['siswa', 'Data Murid', 5, 5], ['tempat', 'Data Tempat PKL', 3, 3], ['kunjungan', 'Data Kunjungan', 6, 6],
    ['kejadian', 'Data Kejadian', 2, 2], ['riwayat', 'Riwayat Perubahan Data', 2, 2]
  ];
  for (const [id, judul, tampil, total] of TAB_DATA) {
    await buka('#' + id);
    const dapat = await unduhPdf();
    const g = dapat ? gtp() : '';
    cek('PDF tab ' + id + ': tombol tampil, berkas bernama data-' + id + ' dan sah', !!dapat && namaPdf('data-' + id).test(dapat.nama) && dapat.kepala === '%PDF-', dapat && dapat.nama);
    cek('PDF tab ' + id + ': judul "' + judul + '" dan jumlah baris sama dengan database (' + tampil + ' dari ' + total + ')', g.includes(judul) && g.includes('Menampilkan ' + tampil + ' dari ' + total + ' baris di database.'), g.slice(0, 300));
  }
  await buka('#siswa');
  ketik(w, d.getElementById('f-cari'), 'zzzz-tidak-ada');
  await unduhPdf();
  cek('PDF tab tanpa data: berisi pesan "Tidak ada data yang cocok"', gtp().includes('Tidak ada data yang cocok.'));
  ketik(w, d.getElementById('f-cari'), '');
  await buka('#siswa');
  await unduhPdf();
  let g = gtp();
  cek('PDF Murid: kolom sama dengan tabel (Nama, Kelas, Pembimbing, Tempat PKL, Status PKL, BPJS) dan 5 murid', ['Nama', 'Kelas', 'Pembimbing', 'Tempat PKL', 'Status PKL', 'BPJS', 'Andi', 'Citra', 'Dewi', 'Eko', 'Fani', 'Sumirah, S.Pd.', 'CV Maju'].every((x) => g.includes(x)), g.slice(0, 300));
  cek('PDF Murid: kolom tabel yang lebar (14 kolom) tetap sah dan berbentuk lanskap', (() => { const mb = w._pdf.doc.getPageInfo(1).pageContext.mediaBox; return mb.topRightX > mb.topRightY; })());
  cek('PDF: footer menyebut pencetak dan pengesahan memakai nama tersimpan', g.includes('dicetak oleh Super Admin') && g.includes('Drs. Contoh Kepala') && g.includes('Sumirah, S.Pd.'));
  ketik(w, d.getElementById('f-cari'), 'Andi');
  await unduhPdf();
  g = gtp();
  cek('PDF Murid mengikuti pencarian: hanya Andi, dengan keterangan pencarian dan jumlah dari database', g.includes('Andi') && !g.includes('Citra') && !g.includes('Eko') && g.includes('Pencarian: "Andi"') && g.includes('Menampilkan 1 dari 5 baris di database.'), g.slice(0, 300));
  ketik(w, d.getElementById('f-cari'), '');
  await buka('#profil');
  await unduhPdf();
  g = gtp();
  cek('PDF Akun: nama dan peran tercetak, TIDAK ada kata sandi atau hash', g.includes('Super Admin') && g.includes('Sumirah, S.Pd.') && g.includes('pembimbing') && !/encrypted|\$2[aby]\$/i.test(g), g.slice(0, 600));
  await buka('#dudi');
  await unduhPdf();
  g = gtp();
  cek('PDF Data DUDI mengikuti tab saring bawaan "Belum lengkap" (1 dari 3 tempat)', g.includes('Data DUDI') && g.includes('Penyaring: Belum lengkap') && g.includes('Menampilkan 1 dari 3 baris di database.') && g.includes('PT Sinar'), g.slice(0, 300));
  await buka('#plot');
  await unduhPdf();
  g = gtp();
  cek('PDF Plot: nama berkas data-plot, 5 murid beserta pembimbing saat ini', namaPdf('data-plot').test(w._pdf.nama) && ['Plot Murid ke Pembimbing', 'Andi', 'Eko', 'Fani', 'Pak Budi', 'Sumirah, S.Pd.', 'Menampilkan 5 dari 5 murid.'].every((x) => g.includes(x)), w._pdf.nama);
  d.getElementById('plot-saring').value = 'g2';
  d.getElementById('plot-saring').dispatchEvent(new w.Event('change', { bubbles: true }));
  await unduhPdf();
  g = gtp();
  cek('PDF Plot mengikuti penyaring pembimbing: hanya murid Pak Budi (Eko, Fani)', g.includes('Eko') && g.includes('Fani') && !g.includes('Andi') && g.includes('Pembimbing: Pak Budi') && g.includes('Menampilkan 2 dari 5 murid.'), g.slice(0, 300));
  d.getElementById('plot-saring').value = '';
  d.getElementById('plot-saring').dispatchEvent(new w.Event('change', { bubbles: true }));
  /* tab yang memakai laporan bawaan */
  const BAWAAN = [['ringkasan', 'ringkasan', 'Ringkasan Eksekutif PKL'], ['walas', 'walas', 'Wali Kelas dan Penugasan Pembimbing'], ['bantuan', 'kejadian', 'Rekap Kejadian dan Permintaan Bantuan'], ['pengingat', 'pengingat', 'Tindak Lanjut: Belum Dikunjungi']];
  for (const [tabId, jenis, judul] of BAWAAN) {
    await buka('#' + tabId);
    const dapat = await unduhPdf();
    cek('PDF tab ' + tabId + ': memakai laporan "' + jenis + '" (' + judul + ')', !!dapat && namaPdf(jenis).test(dapat.nama) && gtp().includes(judul), dapat && dapat.nama);
  }
  await buka('#pengingat');
  ubah(w, d.getElementById('pengingat-ambang'), '14');
  await unduhPdf();
  cek('PDF Pengingat mengikuti ambang hari yang dipilih (> 14 hari)', gtp().includes('> 14 hari'));
  await buka('#rekap');
  for (const [bentuk, jenis] of [['murid', 'rinci-murid'], ['kelas', 'rekap-kelas'], ['tempat', 'rekap-tempat'], ['pembimbing', 'rekap-pembimbing']]) {
    ubah(w, d.getElementById('rekap-bentuk'), bentuk);
    const dapat = await unduhPdf();
    cek('PDF Rekap bentuk "' + bentuk + '": berkas ' + jenis, !!dapat && namaPdf(jenis).test(dapat.nama), dapat && dapat.nama);
  }
  cek('PDF admin: tidak ada galat JavaScript selama semua unduhan', galat.length === 0, galat.join(' || '));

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
  cek('murid dipindahkan ke pembimbing tujuan', await tunggu(() => db.pkl_penempatan.find((s) => s.id === 's1').guru_id === 'g2', 2500), db.pkl_penempatan.find((s) => s.id === 's1').guru_id);

  /* ---- Pengaturan ---- */
  await buka('#pengaturan');
  cek('Pengaturan: periode terisi dari database', lihat('pengaturan-area') && d.getElementById('p-mulai').value === '2026-10-01' && d.getElementById('p-maks').value === '10', d.getElementById('p-maks').value);
  ketik(w, d.getElementById('p-maks'), '12');
  d.getElementById('form-pengaturan').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  cek('pengaturan tersimpan', await tunggu(() => db.program_kelas.every((p) => p.pengaturan.maks_kunjungan === 12), 2500), JSON.stringify(db.program_kelas[0].pengaturan));

  /* ---- Jadwal kunjungan ---- */
  const per = (k) => db.program_kelas[0].pengaturan[k] || null;
  const jm = () => db.pkl_jadwal.filter((j) => j.kelas_id === db.program_kelas[0].kelas_id).sort((a, b) => a.urutan - b.urutan);
  const isiTgl = (id, v) => ketik(w, d.getElementById(id), v);
  const kirimPengaturan = () => d.getElementById('form-pengaturan').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  cek('Jadwal: penerjunan dan penarikan kosong secara bawaan (ikut masa PKL)', ['penerjunan', 'penarikan'].every((j) => d.getElementById('j-' + j + '-mulai').value === '' && d.getElementById('j-' + j + '-selesai').value === ''));
  cek('Jadwal monitoring: satu isian per monitoring (batas 12 -> ke-1 sampai ke-10), semuanya kosong', d.querySelectorAll('#jm-daftar .jadwal__item').length === 10 && !!d.getElementById('jm-10-mulai') && !d.getElementById('jm-11-mulai') && [...d.querySelectorAll('#jm-daftar input')].every((i) => i.value === ''));
  cek('Jadwal monitoring: tiap isian berlabel Monitoring ke-N', /Monitoring ke-3/.test(d.querySelectorAll('#jm-daftar .jadwal__nama')[2].textContent));
  isiTgl('j-penerjunan-mulai', '2026-11-23');
  kirimPengaturan();
  cek('Jadwal: hanya satu tanggal diisi ditolak dengan pesan jelas', /isi kedua tanggal/.test(d.getElementById('p-galat').textContent) && per('jadwal_penerjunan_mulai') === null, d.getElementById('p-galat').textContent);
  isiTgl('j-penerjunan-selesai', '2026-11-20');
  kirimPengaturan();
  cek('Jadwal: tanggal terbalik ditolak', /tidak boleh sebelum/.test(d.getElementById('p-galat').textContent));
  isiTgl('j-penerjunan-selesai', '2027-06-30');
  kirimPengaturan();
  cek('Jadwal: di luar masa PKL ditolak', /dalam masa PKL/.test(d.getElementById('p-galat').textContent));
  isiTgl('j-penerjunan-mulai', '2026-11-23'); isiTgl('j-penerjunan-selesai', '2026-11-30');
  isiTgl('jm-1-mulai', '2026-12-07'); isiTgl('jm-1-selesai', '2026-12-20');
  isiTgl('jm-2-mulai', '2026-12-01'); isiTgl('jm-2-selesai', '2027-01-31');
  kirimPengaturan();
  cek('Jadwal monitoring: dimulai sebelum monitoring sebelumnya ditolak', /ke-2 tidak boleh dimulai sebelum/.test(d.getElementById('p-galat').textContent), d.getElementById('p-galat').textContent);
  isiTgl('jm-2-mulai', '2027-01-04');
  isiTgl('jm-3-mulai', '2027-02-01');
  kirimPengaturan();
  cek('Jadwal monitoring: satu tanggal saja diisi ditolak', /ke-3: isi kedua tanggal/.test(d.getElementById('p-galat').textContent), d.getElementById('p-galat').textContent);
  isiTgl('jm-3-mulai', '');
  isiTgl('j-penarikan-mulai', '2027-05-10'); isiTgl('j-penarikan-selesai', '2027-05-23');
  kirimPengaturan();
  cek('Jadwal: ketiga rentang tersimpan ke database', await tunggu(() => jm().length === 2, 2500) && jm()[1].mulai === '2027-01-04' && jm()[0].urutan === 1 && per('jadwal_penerjunan_mulai') === '2026-11-23' && per('jadwal_penarikan_selesai') === '2027-05-23' && d.getElementById('p-galat').hidden === true, JSON.stringify(db.program_kelas[0].pengaturan));
  await buka('#siswa'); await buka('#pengaturan');
  cek('Jadwal: terisi kembali dari database saat tab dibuka lagi', d.getElementById('jm-1-mulai').value === '2026-12-07' && d.getElementById('jm-2-selesai').value === '2027-01-31' && d.getElementById('jm-3-mulai').value === '' && d.getElementById('j-penarikan-mulai').value === '2027-05-10');
  isiTgl('j-penarikan-mulai', ''); isiTgl('j-penarikan-selesai', '');
  kirimPengaturan();
  await tunggu(() => !d.getElementById('p-simpan').disabled, 3000);
  isiTgl('jm-1-mulai', ''); isiTgl('jm-1-selesai', '');
  kirimPengaturan();
  cek('Jadwal monitoring: dikosongkan -> barisnya hilang dari database, yang lain tetap', await tunggu(() => jm().length === 1 && jm()[0].urutan === 2, 2500), JSON.stringify(jm()));
  ketik(w, d.getElementById('p-maks'), '6');
  cek('Jadwal monitoring: mengubah batas kunjungan menyesuaikan jumlah isian (6 -> 4 monitoring), isian terisi tetap', d.querySelectorAll('#jm-daftar .jadwal__item').length === 4 && d.getElementById('jm-2-mulai').value === '2027-01-04');
  ketik(w, d.getElementById('p-maks'), '12');
  await tunggu(() => !d.getElementById('p-simpan').disabled, 3000);
  cek('Jadwal: dikosongkan kembali mengikuti masa PKL (null di database)', await tunggu(() => per('jadwal_penarikan_mulai') === null && per('jadwal_penarikan_selesai') === null, 2500));

  /* ---- Pengaturan satu kelas ---- */
  await buka('#siswa'); await buka('#pengaturan');
  await tunggu(() => !d.getElementById('p-simpan').disabled, 3000);
  const kelasKedua = db.program_kelas[1].kelas_id;
  ketik(w, d.getElementById('p-kelas'), kelasKedua);
  ketik(w, d.getElementById('p-maks'), '5');
  kirimPengaturan();
  cek('Pengaturan: hanya kelas terpilih yang berubah', await tunggu(() => db.program_kelas[1].pengaturan.maks_kunjungan === 5, 2500) && db.program_kelas[0].pengaturan.maks_kunjungan !== 5, JSON.stringify(db.program_kelas.map((p) => p.pengaturan.maks_kunjungan)));
  await buka('#siswa'); await buka('#pengaturan');
  ketik(w, d.getElementById('p-kelas'), '');
  cek('Pengaturan: antar kelas berbeda diberi keterangan', await tunggu(() => d.getElementById('p-beda').hidden === false, 2500));

  /* ---- Antrean bantuan ---- */
  await buka('#bantuan');
  cek('Antrean bantuan: 1 kartu menunggu', lihat('bantuan-area') && d.querySelectorAll('#bantuan-daftar .bantuan').length === 1, d.querySelectorAll('#bantuan-daftar .bantuan').length);
  const kb = d.querySelector('#bantuan-daftar .bantuan');
  const tombolSelesai = [...kb.querySelectorAll('button')].find((b) => /tandai selesai/.test(b.textContent));
  klik(w, tombolSelesai);
  cek('menandai selesai tanpa tanggapan ditolak', !kb.querySelector('.field__error').hidden, kb.querySelector('.field__error').textContent);
  ketik(w, kb.querySelector('textarea'), 'Sudah dikoordinasikan dengan DUDI.');
  klik(w, tombolSelesai);
  cek('tanggapan tersimpan dan status Selesai', await tunggu(() => db.pkl_kejadian.find((k) => k.id === 'j1').status === 'Selesai', 2500) && db.pkl_kejadian.find((k) => k.id === 'j1').tanggapan_panitia.startsWith('Sudah'));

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
  cek('akun baru dibuat', await tunggu(() => db.akun.some((p) => p.nomor_induk === 'guru.baru' && p.peran === 'guru'), 2500));

  /* ---- Akun: status dan akses admin ---- */
  {
    const panggilan = [];
    const asli = klien.rpc;
    klien.rpc = (f, a) => { if (f === 'ki_akun_aktifkan' || f === 'ki_atur_akses_admin') { panggilan.push([f, a]); return Promise.resolve({ data: null, error: null }); } return asli(f, a); };
    await buka('#profil');
    const kepala = [...d.querySelectorAll('#tabel thead th')].map((x) => x.textContent.replace(/[↑↓↕]/g, '')).join('|');
    cek('Akun: ada kolom Status', /Status/.test(kepala), kepala);
    const guru = db.akun.find((p) => p.peran === 'guru');
    const bukaAkun = (nama) => klik(w, [...d.querySelectorAll('#tabel tbody tr')].find((tr) => tr.children[0].textContent === nama));
    const dlg = () => [...d.querySelectorAll('dialog.dlg[open]')].pop();
    const tekan = (t) => { const b = dlg() && [...dlg().querySelectorAll('button')].find((x) => x.textContent === t); if (!b) throw new Error('tombol ' + t + ': ' + (dlg() ? dlg().textContent : 'tanpa dialog')); klik(w, b); };
    bukaAkun(guru.nama);
    tekan('Beri akses admin');
    cek('Akun: memberi akses meminta konfirmasi dulu', panggilan.length === 0 && /data pribadi/.test(dlg().textContent), dlg().textContent);
    tekan('Ya, beri akses');
    cek('Akun: akses admin diberikan lewat fungsi', await tunggu(() => panggilan.some((x) => x[0] === 'ki_atur_akses_admin' && x[1].p_akun === guru.id && x[1].p_beri === true), 2000), JSON.stringify(panggilan));
    await tunggu(() => !dlg(), 2000);
    await tunda(120);
    await buka('#profil');
    bukaAkun(guru.nama);
    tekan('Nonaktifkan');
    tekan('Ya, nonaktifkan');
    cek('Akun: dinonaktifkan lewat fungsi', await tunggu(() => panggilan.some((x) => x[0] === 'ki_akun_aktifkan' && x[1].p_akun === guru.id && x[1].p_aktif === false), 2000), JSON.stringify(panggilan));
    await tunggu(() => !dlg(), 2000);
    await tunda(120);
    await buka('#profil');
    bukaAkun(admin.nama);
    cek('Akun: akun sendiri tidak ditawari nonaktif atau akses', !/Nonaktifkan|akses admin/i.test(dlg().textContent), dlg().textContent);
    tekan('Batal');
    klien.rpc = asli;
  }
  {
    const db2 = buatDb();
    const guru = db2.akun.find((p) => p.peran === 'guru');
    db2.ki_akses_admin = [{ akun_id: guru.id }];
    db2.ki_akun_nonaktif = [];
    const x = await bukaHalaman({ file: 'src/PKL/admin/index.html', url: 'https://situs.uji/PKL/admin/', pengguna: Object.assign({}, guru, { peran: 'admin', rangkap: true }), db: db2, skrip: SKRIP });
    await tunggu(() => x.d.getElementById('panel').hidden === false, 4000);
    cek('rangkap: superadmin PKL menautkan kembali ke panel pembimbing', !!x.d.querySelector('#rel a[href="/PKL/pembimbing/"]'));
    x.w.location.hash = '#profil';
    x.w.dispatchEvent(new x.w.HashChangeEvent('hashchange'));
    await tunda(80);
    cek('rangkap: daftar akun menandai guru yang merangkap admin', /pembimbing \+ admin/.test(x.d.getElementById('tabel').textContent), x.d.getElementById('tabel').textContent.slice(0, 200));
    cek('rangkap: tanpa galat JavaScript', x.galat.length === 0, x.galat.join(' || '));
  }

  /* ---- Riwayat ---- */
  await buka('#riwayat');
  const rr = [...d.querySelectorAll('#tabel tbody tr')].map((r) => r.textContent.replace(/\s+/g, ' ')).join(' || ');
  cek('Riwayat: ringkasan perubahan terbaca (nama pembimbing, bukan id)', /Pembimbing: Pak Budi → Sumirah/.test(rr), rr.slice(0, 200));

  {
    const rel = d.querySelector('#rel');
    const awal = rel.className;
    rel.dispatchEvent(new w.Event('mouseenter'));
    const disorot = rel.className;
    rel.dispatchEvent(new w.Event('mouseleave'));
    const ikonMenu = [...d.querySelectorAll('#rel .rel__item svg path')].map((x) => x.getAttribute('d'));
    cek('menu samping tetap: sorotan kursor tidak mengubah lebarnya, tiap menu bernama, ikon berbeda', awal === 'rel' && disorot === awal && rel.className === awal && !d.querySelector('.rel__tepi') && [...d.querySelectorAll('#rel .rel__item .rel__label')].every((x) => x.textContent.trim()) && ikonMenu.length > 0 && new Set(ikonMenu).size === ikonMenu.length, awal + ' / ' + disorot);
  }
  /* ---- ganti sandi semua guru ---- */
  {
    const panggilan = [];
    const asli = klien.rpc;
    klien.rpc = (f, a) => { if (f === 'app_ganti_sandi_semua_guru') { panggilan.push(a); return Promise.resolve({ data: 2, error: null }); } return asli(f, a); };
    const tombolDi = (teks) => [...d.querySelectorAll('dialog.dlg[open] button')].find((b) => b.textContent === teks);
    await buka('#siswa');
    cek('Ganti sandi semua guru: tombol tersembunyi di luar menu Akun', d.getElementById('btn-sandi-guru').hidden === true);
    await buka('#profil');
    cek('Ganti sandi semua guru: tombol tampil di menu Akun', d.getElementById('btn-sandi-guru').hidden === false);
    klik(w, d.getElementById('btn-sandi-guru'));
    const form = d.querySelector('dialog.dlg[open]');
    cek('Ganti sandi semua guru: dua isian kosong tanpa tombol Acak', form.querySelector('#fld-sandi').value === '' && form.querySelector('#fld-ulang').value === '' && !tombolDi('Acak'));
    ketik(w, form.querySelector('#fld-sandi'), 'sandiuji1');
    ketik(w, form.querySelector('#fld-ulang'), 'sandiuji2');
    klik(w, tombolDi('Simpan'));
    await tunda(60);
    cek('Ganti sandi semua guru: isian berbeda tidak memanggil database', panggilan.length === 0 && !tombolDi('Ya, ganti semua'));
    ketik(w, form.querySelector('#fld-ulang'), 'sandiuji1');
    klik(w, tombolDi('Simpan'));
    await tunda(60);
    cek('Ganti sandi semua guru: minta konfirmasi dulu', panggilan.length === 0 && !!tombolDi('Ya, ganti semua') && d.querySelectorAll('dialog.dlg[open]').length === 1);
    klik(w, tombolDi('Ya, ganti semua'));
    await tunggu(() => /2 akun guru/.test(d.getElementById('kabar').textContent), 3000);
    cek('Ganti sandi semua guru: memanggil database sekali dan melaporkan jumlahnya', panggilan.length === 1 && panggilan[0].p_sandi === 'sandiuji1' && d.getElementById('kabar').textContent === 'Kata sandi 2 akun guru diganti.' && !d.querySelector('dialog.dlg[open]'), d.getElementById('kabar').textContent);
    klien.rpc = asli;
  }

  cek('tidak ada galat JavaScript selama seluruh skenario admin', galat.length === 0, galat.join(' || '));
  console.log(hasil.join('\n'));
  console.log('Lolos: ' + hasil.filter((x) => x.startsWith('LOLOS')).length + ' / ' + hasil.length);
  process.exit(hasil.some((x) => x.startsWith('GAGAL')) ? 1 : 0);
})().catch((e) => { console.log(hasil.join('\n')); console.log('GALAT HARNESS:', e && e.stack); process.exit(1); });
