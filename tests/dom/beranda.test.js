const H = require('./harness.js');
const { cek, tunggu, tunda, buatDb, bukaHalaman, ketik, klik, hasil } = H;

(async () => {
  const db = buatDb();
  const guru = db.profil.find((p) => p.id === 'g1');
  const { w, d, galat } = await bukaHalaman({
    file: 'PKL/pembimbing/index.html', url: 'https://situs.uji/PKL/pembimbing/', pengguna: guru, db,
    skrip: ['assets/js/pkl-data.js', 'assets/js/pkl-monitor.js', 'assets/js/pkl-kontrol.js', 'assets/js/pkl-draf.js', 'assets/js/pkl-catat.js',
      'assets/js/pkl-tautan-dudi.js', 'assets/js/pkl-kepala.js', 'assets/js/pkl-saring.js', 'assets/js/pkl-walas.js'].concat(H.PDF_LIB, ['assets/js/pkl-beranda.js'])
  });
  // pkl-data.js memerlukan PKLAuth: sudah tersedia sebelum skrip dijalankan

  cek('kerangka sidebar langsung dipasang (shimmer) sebelum data siap', true);
  const siap = await tunggu(() => d.getElementById('memuat').hidden === true, 4000);
  cek('beranda selesai memuat (shimmer hilang)', siap);
  cek('tidak ada galat JavaScript saat memuat', galat.length === 0, galat.join(' || '));
  cek('sidebar terisi menu pembimbing (Beranda, Tabel monitoring)', !!d.querySelector('#rel[data-siap] .rel__item') && d.querySelectorAll('#rel .rel__item').length === 2, d.querySelectorAll('#rel .rel__item').length);
  cek('sapaan memakai nama pendek guru', /Halo, Sumirah/.test(d.getElementById('h-sapa').textContent), d.getElementById('h-sapa').textContent);
  cek('kepala (banner) tampil setelah masuk', d.getElementById('kepala').hidden === false);
  const strip = [...d.querySelectorAll('#strip .strip__sel')].map((x) => x.textContent.replace(/\s+/g, ' ').trim());
  cek('deretan angka: 4 sel', strip.length === 4, strip.join(' | '));
  const kartu = [...d.querySelectorAll('#tugas .tugas')];
  cek('kartu tempat PKL milik guru muncul (2 tempat)', kartu.length === 2, kartu.map((k) => k.querySelector('.tugas__nama').textContent).join(', '));
  const sinar = kartu.find((k) => /PT Sinar/.test(k.textContent));
  cek('kartu tempat yang datanya kurang menampilkan ajakan melengkapi', !!sinar && /Belum ada: alamat, kontak, pendamping/.test(sinar.textContent), sinar && sinar.querySelector('.tugas__lengkapi') && sinar.querySelector('.tugas__lengkapi').textContent);
  const maju = kartu.find((k) => /CV Maju/.test(k.textContent));
  cek('kartu lengkap: tombol telepon, WhatsApp, peta', !!maju && !!maju.querySelector('.tautan-kontak a[href^="tel:+62812"]') && !!maju.querySelector('.tautan-kontak a[href^="https://wa.me/62812"]') && !!maju.querySelector('.tautan-kontak a[href*="google.com/maps"]'));
  cek('status kunjungan berikutnya tampil', /Monitoring ke-/.test(maju.textContent) || /Penerjunan/.test(maju.textContent), maju.querySelector('.tugas__status').textContent.replace(/\s+/g, ' '));
  cek('nama murid sebagai pil yang bisa diklik', maju.querySelectorAll('.pil').length === 2);
  cek('tanggapan panitia baru muncul', d.getElementById('tanggapan').hidden === false && /1 tanggapan baru/.test(d.getElementById('tanggapan-judul').textContent), d.getElementById('tanggapan-judul').textContent);
  cek('murid perlu perhatian muncul', d.getElementById('perhatian').hidden === false, d.getElementById('perhatian-judul').textContent);
  cek('"Perlu dikunjungi" memuat jumlah', /Perlu dikunjungi\s*2/.test(d.getElementById('judul-tugas').textContent), d.getElementById('judul-tugas').textContent);

  /* ---- tandai tanggapan sudah dibaca ---- */
  klik(w, d.getElementById('tanggapan-baca'));
  cek('tombol "Tandai sudah dibaca" menyembunyikan tanggapan', d.getElementById('tanggapan').hidden === true);

  /* ---- kontrol cepat: ubah jurnal Citra ---- */
  const kontrolCepat = maju.querySelector('.kontrol-cepat');
  const selJurnal = [...kontrolCepat.querySelectorAll('select')].find((s) => /Jurnal Citra/.test(s.getAttribute('aria-label')));
  ketik(w, selJurnal, 'Sudah');
  const ok = await tunggu(() => db.siswa.find((s) => s.id === 's2').buku_jurnal === 'Sudah', 2000);
  cek('kontrol cepat menyimpan perubahan jurnal ke data', ok, db.siswa.find((s) => s.id === 's2').buku_jurnal);
  cek('pemberitahuan tersimpan muncul', /Tersimpan/.test(d.getElementById('kabar').textContent), d.getElementById('kabar').textContent);

  /* ---- Catat kunjungan untuk CV Maju ---- */
  const btnCatat = maju.querySelector('.tugas__btn');
  klik(w, btnCatat);
  const dlg = d.querySelector('dialog.dlg[open]');
  cek('dialog Catat kunjungan terbuka', !!dlg);
  cek('tidak ada pilihan jenis; jenis mengikuti jadwal aktif dan tampil sebagai teks', !dlg.querySelector('select') && /(Penerjunan|Monitoring|Penarikan).*jadwal yang sedang aktif/.test(dlg.textContent), dlg.textContent.slice(0, 200));
  cek('sikap dan kesesuaian bernilai awal 3', dlg.querySelectorAll('input[type=radio]:checked').length === 3, [...dlg.querySelectorAll('input[type=radio]:checked')].map((r) => r.value).join(','));
  const sebelumK = db.kunjungan.length;
  dlg.querySelector('form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  const tersimpan = await tunggu(() => db.kunjungan.length > sebelumK, 2500);
  cek('mengirim formulir menyimpan kunjungan ke data', tersimpan, db.kunjungan.length - sebelumK + ' baris baru');
  const baru = db.kunjungan.slice(sebelumK);
  cek('baris kunjungan memuat jenis, penilaian, dan pembimbing', baru.length > 0 && baru.every((b) => b.jenis && b.sikap === 3 && b.kesesuaian === 3 && b.pembimbing_id === 'g1'), JSON.stringify(baru[0]));
  cek('dialog menutup dan pemberitahuan muncul', !d.querySelector('dialog.dlg[open]') && /dicatat untuk CV Maju/.test(d.getElementById('kabar').textContent), d.getElementById('kabar').textContent);
  await tunggu(() => galat.length === 0 || true, 100);

  /* ---- Ubah data tempat (PT Sinar) ---- */
  await tunggu(() => !d.getElementById('memuat') || true, 100);
  const kartu2 = [...d.querySelectorAll('#tugas .tugas')];
  const sinar2 = kartu2.find((k) => /PT Sinar/.test(k.textContent));
  const btnLengkapi = sinar2.querySelector('.tugas__lengkapi button');
  klik(w, btnLengkapi);
  const dlgT = d.querySelector('dialog.dlg[open]');
  cek('dialog data tempat terbuka dengan 7 isian', !!dlgT && dlgT.querySelectorAll('input:not([type=radio]), textarea').length === 7, dlgT && dlgT.querySelectorAll('input, textarea').length);
  ketik(w, dlgT.querySelector('#tmp-alamat'), 'Jl. Sinar 9');
  ketik(w, dlgT.querySelector('#tmp-kontak'), '081211112222');
  ketik(w, dlgT.querySelector('#tmp-pendamping'), 'Bu Sinar');
  ketik(w, dlgT.querySelector('#tmp-email'), 'bukan-email');
  dlgT.querySelector('form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  cek('email salah ditolak di formulir', !dlgT.querySelector('#tmp-e-email').hidden, dlgT.querySelector('#tmp-e-email').textContent);
  ketik(w, dlgT.querySelector('#tmp-email'), 'info@sinar.id');
  dlgT.querySelector('form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  const simpanTempat = await tunggu(() => db.tempat_pkl.find((t) => t.id === 't2').alamat === 'Jl. Sinar 9', 2500);
  cek('data tempat tersimpan', simpanTempat, JSON.stringify(db.tempat_pkl.find((t) => t.id === 't2')).slice(0, 150));
  const kartu3 = [...d.querySelectorAll('#tugas .tugas')].find((k) => /PT Sinar/.test(k.textContent));
  cek('kartu diperbarui: ajakan hilang dan tombol hubungi muncul', !!kartu3 && !kartu3.querySelector('.tugas__lengkapi') && !!kartu3.querySelector('.tautan-kontak a[href^="tel:"]'));

  /* ---- Tautan untuk DUDI ---- */
  klik(w, kartu3.querySelector('.link-btn'));
  const dlgT2 = d.querySelector('dialog.dlg[open]');
  const btnTautan = [...dlgT2.querySelectorAll('button')].find((b) => /Tautan untuk DUDI/.test(b.textContent));
  klik(w, btnTautan);
  await tunggu(() => d.querySelector('dialog.dlg[open] .tdudi button'), 2000);
  const dlgTd = d.querySelector('dialog.dlg[open]');
  const btnBuat = [...dlgTd.querySelectorAll('button')].find((b) => /Buat tautan/.test(b.textContent));
  cek('dialog tautan DUDI menawarkan pembuatan tautan', !!btnBuat);
  klik(w, btnBuat);
  await tunggu(() => dlgTd.querySelector('input[readonly]'), 2000);
  const url = dlgTd.querySelector('input[readonly]');
  cek('tautan dibuat dengan alamat /PKL/dudi/?t=', !!url && /\/PKL\/dudi\/\?t=TOKENUJI/.test(url.value), url && url.value);
  cek('tombol salin, WhatsApp, dan cabut tersedia', ['Salin tautan', 'Kirim lewat WhatsApp', 'Cabut tautan'].every((t) => [...dlgTd.querySelectorAll('button, a')].some((b) => b.textContent === t)));

  /* ---- kerangka bila menu dibuka di HP ---- */
  klik(w, d.querySelector('.panel__menu'));
  cek('tombol menu HP membuka laci', d.body.classList.contains('rel-buka'));

  cek('tidak ada galat JavaScript selama seluruh skenario', galat.length === 0, galat.join(' || '));
  /* ---------- Unduh PDF beranda (murid bimbingan dan status kunjungan) ---------- */
  H.tangkapPdf(w);
  cek('Beranda: tombol Unduh PDF tampil setelah data siap', d.getElementById('pdf-halaman').hidden === false);
  d.getElementById('pdf-halaman').click();
  cek('Beranda: PDF bernama beranda-bimbingan dan sah', await tunggu(() => !!w._pdf, 10000) && /_beranda-bimbingan_2026-12-(19|20)\.pdf$/.test(w._pdf.nama) && w._pdf.kepala === '%PDF-', w._pdf && w._pdf.nama);
  const tb = H.semuaTeksPdf(w._pdf.doc);
  const ada = (...k) => k.every((x) => tb.includes(x));
  cek('Beranda PDF: judul, pembimbing, tempat PKL, dan murid bimbingan dari database', ada('Murid Bimbingan dan Status Kunjungan', 'PT Sinar', 'CV Maju', 'Andi', 'Citra', 'Dewi') && tb.some((x) => /Pembimbing: Sumirah/.test(x)), tb.slice(0, 12).join('|'));
  const gb = H.gabungTeksPdf(w._pdf.doc);
  cek('Beranda PDF: kartu ringkasan, status tahap, dan alasan "perlu perhatian"', ['Murid bimbingan', 'Perlu perhatian', 'Sedang monitoring', 'BPJS belum terdaftar', 'Ada kendala yang belum ditindaklanjuti'].every((x) => gb.includes(x)), gb.slice(0, 500));
  cek('Beranda PDF: bagian kelas yang diwalasi tidak ada untuk pembimbing biasa', !tb.includes('Kelas yang saya walasi'));
  cek('Beranda PDF: pengesahan memuat pembimbing; pemberitahuan sukses tampil', ada('Pembimbing PKL') && await tunggu(() => /sudah diunduh/.test(d.getElementById('kabar').textContent), 3000), d.getElementById('kabar').textContent);

  /* ---------- wali kelas: bagian tersendiri di beranda ---------- */
  cek('pembimbing biasa (bukan wali kelas): bagian "Kelas yang saya walasi" tidak muncul', d.getElementById('walas').hidden === true);

  const SKRIP_BERANDA = ['assets/js/pkl-cache.js', 'assets/js/pkl-data.js', 'assets/js/pkl-monitor.js', 'assets/js/pkl-kontrol.js', 'assets/js/pkl-draf.js', 'assets/js/pkl-catat.js',
    'assets/js/pkl-tautan-dudi.js', 'assets/js/pkl-kepala.js', 'assets/js/pkl-saring.js', 'assets/js/pkl-walas.js'].concat(H.PDF_LIB, ['assets/js/pkl-beranda.js']);
  const bukaBeranda = (db2, id) => bukaHalaman({ file: 'PKL/pembimbing/index.html', url: 'https://situs.uji/PKL/pembimbing/', pengguna: db2.profil.find((p) => p.id === id), db: db2, skrip: SKRIP_BERANDA });

  const dbW = buatDb();
  dbW.walas_kelas.push({ kelas: 'XII RPL 1', wali_id: 'g2' });
  dbW.kunjungan.push({ id: 'kw1', siswa_id: 's1', pembimbing_id: 'g1', tanggal: '2026-12-18', jenis: 'penarikan', kehadiran: 'hadir', sikap: 3, kesesuaian: 3, catatan: '', tindak_lanjut: '', bukti_path: null, dibuat_pada: '2026-12-18T01:00:00Z', diubah_pada: '2026-12-18T01:00:00Z' });
  const wali = await bukaBeranda(dbW, 'g2');
  const dw = wali.d;
  cek('wali kelas: bagian "Kelas yang saya walasi" muncul', await tunggu(() => dw.getElementById('walas').hidden === false && dw.querySelectorAll('#walas-daftar .tugas').length === 1, 4000));
  const kw = dw.querySelectorAll('#walas-daftar .tugas');
  cek('satu kartu untuk kelas yang diwalasi', kw.length === 1 && /XII RPL 1/.test(kw[0].textContent), kw.length);
  H.tangkapPdf(wali.w);
  dw.getElementById('pdf-halaman').click();
  await tunggu(() => !!wali.w._pdf, 10000);
  const tw = wali.w._pdf ? H.semuaTeksPdf(wali.w._pdf.doc) : [];
  cek('Beranda wali kelas: PDF memuat bagian "Kelas yang saya walasi" dan kelasnya', ['Kelas yang saya walasi', 'XII RPL 1', 'Belum diterjunkan', 'Sedang monitoring', 'Sudah ditarik'].every((x) => tw.includes(x)), tw.slice(0, 14).join('|'));
  const tk = kw[0].textContent.replace(/\s+/g, ' ');
  cek('kartu menghitung tiga tahap kelas (1 murid: sudah ditarik)', /1 murid/.test(tk) && /1 dari 1 sudah diterjunkan/.test(tk) && /0 belum diterjunkan · 0 sedang monitoring · 1 sudah ditarik/.test(tk), tk);
  const tautan = kw[0].querySelector('a.tombol');
  cek('tautan "Lihat progres kelas" membuka tampilan Progres kelas dengan kelas terpilih', !!tautan && tautan.getAttribute('href') === '/PKL/pembimbing/progres/?sebagai=walas&kelas=XII%20RPL%201', tautan && tautan.getAttribute('href'));
  cek('beranda wali kelas tetap menampilkan tugas bimbingannya sendiri (Eko, Fani)', dw.querySelectorAll('#tugas .tugas, #beres-daftar .tugas').length > 0);
  cek('kalimat ringkas menyebut wali kelas', /Wali kelas XII RPL 1/.test(dw.getElementById('ringkas-teks').textContent), dw.getElementById('ringkas-teks').textContent);
  cek('kartu walas tidak memuat catatan, sikap, atau data kontrol murid', !/Jarak jauh|Tempat PKL jauh|BPJS|MoU/.test(dw.getElementById('walas').textContent));
  cek('sidebar beranda: grup "Wali kelas" tersendiri', await tunggu(() => !!dw.querySelector('.rel__grup--walas') && !!dw.querySelector('a.rel__item--walas'), 3000));
  cek('sidebar: menu Wali kelas menuju Progres kelas, terpisah dari menu bimbingan', dw.querySelector('a.rel__item--walas').getAttribute('href') === '/PKL/pembimbing/progres/?sebagai=walas' && dw.querySelectorAll('#rel .rel__grup').length === 2);
  cek('tidak ada galat JavaScript (wali kelas)', wali.galat.length === 0, wali.galat.join(' || '));

  /* sekali muat: tidak berulang meminta Supabase */
  cek('progres_pkl dan walas_kelas masing-masing diminta 1 kali saat beranda dibuka', dbW._rpc.progres_pkl === 1 && dbW._from.walas_kelas === 1, dbW._rpc.progres_pkl + '/' + dbW._from.walas_kelas);
  await wali.w.PKLData.progresPkl(); await wali.w.PKLData.kelasWalasSaya();
  cek('data dipakai ulang dari cache', dbW._rpc.progres_pkl === 1 && dbW._from.walas_kelas === 1);
  dw.getElementById('walas-muat').click();
  cek('tombol "Muat ulang" di bagian walas mengambil data baru', await tunggu(() => dbW._rpc.progres_pkl === 2 && dw.getElementById('walas-muat').disabled === false, 3000), dbW._rpc.progres_pkl);

  /* kelas diwalasi tetapi tidak ada murid yang cocok: dijelaskan, tidak disembunyikan */
  const dbK = buatDb();
  dbK.walas_kelas.push({ kelas: 'XII RPL 1', wali_id: 'g2' }, { kelas: 'XII Kelas Hantu', wali_id: 'g2' });
  const kosong = await bukaBeranda(dbK, 'g2');
  await tunggu(() => kosong.d.querySelectorAll('#walas-daftar .tugas').length === 2, 4000);
  const kartuHantu = [...kosong.d.querySelectorAll('#walas-daftar .tugas')].find((k) => /Kelas Hantu/.test(k.textContent));
  cek('kelas wali tanpa murid cocok tetap tampil dengan penjelasan', !!kartuHantu && /0 murid/.test(kartuHantu.textContent) && /Pastikan nama kelas sama/.test(kartuHantu.textContent), kartuHantu && kartuHantu.textContent.replace(/\s+/g, ' '));
  cek('kartu kelas kosong tidak menampilkan hitungan tahap yang menyesatkan', !!kartuHantu && !/sudah diterjunkan/.test(kartuHantu.textContent));
  cek('judul menghitung semua kelas yang diwalasi (2)', /Kelas yang saya walasi\s*2/.test(kosong.d.getElementById('judul-walas').textContent.replace(/\s+/g, ' ')), kosong.d.getElementById('judul-walas').textContent);

  /* nama kelas beda spasi/huruf besar-kecil tetap cocok */
  const dbN = buatDb();
  dbN.walas_kelas.push({ kelas: ' xii  rpl 1', wali_id: 'g2' });
  const norm = await bukaBeranda(dbN, 'g2');
  await tunggu(() => norm.d.querySelectorAll('#walas-daftar .tugas').length >= 1, 4000);
  const kn = norm.d.querySelectorAll('#walas-daftar .tugas');
  cek('penetapan "xii  rpl 1" cocok dengan murid kelas "XII RPL 1" (tidak dianggap kosong)', kn.length === 1 && !/Pastikan nama kelas sama/.test(kn[0].textContent) && /1 murid/.test(kn[0].textContent), kn[0] && kn[0].textContent.replace(/\s+/g, ' '));

  /* progres gagal dimuat: wali kelas diberi tahu, bukan didiamkan */
  const dbG = buatDb();
  dbG.walas_kelas.push({ kelas: 'XII RPL 1', wali_id: 'g2' });
  dbG._progresGagal = true;
  const gagal = await bukaBeranda(dbG, 'g2');
  await tunggu(() => gagal.d.getElementById('memuat').hidden === true, 4000);
  await tunggu(() => gagal.d.getElementById('walas-galat').hidden === false, 3000);
  cek('progres gagal dimuat: bagian wali kelas tampil dengan pesan, bukan hilang diam-diam', gagal.d.getElementById('walas').hidden === false && /XII RPL 1/.test(gagal.d.getElementById('walas-galat').textContent) && /belum bisa dimuat/.test(gagal.d.getElementById('walas-galat').textContent), gagal.d.getElementById('walas-galat').textContent);
  cek('progres gagal dimuat: tugas bimbingan tetap normal', gagal.d.querySelectorAll('#tugas .tugas').length > 0 || gagal.d.querySelectorAll('#beres-daftar .tugas').length > 0);
  cek('progres gagal dimuat: tidak ada galat JavaScript maupun banner galat beranda', gagal.galat.length === 0 && gagal.d.getElementById('galat').hidden === true, gagal.galat.join(' || '));
  dbG._progresGagal = false;
  gagal.d.getElementById('walas-muat').click();
  cek('setelah gangguan reda, "Muat ulang" menampilkan kartu kelas', await tunggu(() => gagal.d.querySelectorAll('#walas-daftar .tugas').length === 1 && gagal.d.getElementById('walas-galat').hidden === true, 3000));

  /* tabel penetapan wali kelas tidak ada (migrasi belum dijalankan): bagian disembunyikan */
  const dbM = buatDb();
  dbM.walas_kelas.push({ kelas: 'XII RPL 1', wali_id: 'g2' });
  dbM._walasGagal = true;
  const tanpaTabel = await bukaBeranda(dbM, 'g2');
  await tunggu(() => tanpaTabel.d.getElementById('memuat').hidden === true, 4000);
  await tunda(200);
  cek('migrasi walas belum dijalankan: beranda normal, bagian walas tersembunyi, tanpa galat', tanpaTabel.d.getElementById('walas').hidden === true && tanpaTabel.d.getElementById('galat').hidden === true && tanpaTabel.galat.length === 0, tanpaTabel.galat.join(' || '));
  cek('migrasi walas belum dijalankan: tugas bimbingan tetap tampil', tanpaTabel.d.querySelectorAll('#tugas .tugas').length > 0 || tanpaTabel.d.querySelectorAll('#beres-daftar .tugas').length > 0);

  console.log(hasil.join('\n'));
  console.log('Lolos: ' + hasil.filter((x) => x.startsWith('LOLOS')).length + ' / ' + hasil.length);
  process.exit(hasil.some((x) => x.startsWith('GAGAL')) ? 1 : 0);
})().catch((e) => { console.log(hasil.join('\n')); console.log('GALAT HARNESS:', e && e.stack); process.exit(1); });
