const H = require('./harness.js');
const { cek, tunggu, tunda, buatDb, bukaHalaman, ketik, klik, hasil } = H;

(async () => {
  /* ============ detail murid ============ */
  {
    const db = buatDb();
    const guru = db.profil.find((p) => p.id === 'g1');
    const { w, d, galat } = await bukaHalaman({
      file: 'PKL/pembimbing/siswa/index.html', url: 'https://situs.uji/PKL/pembimbing/siswa/?id=s1', pengguna: guru, db,
      skrip: ['assets/js/pkl-data.js', 'assets/js/pkl-monitor.js', 'assets/js/pkl-kontrol.js', 'assets/js/pkl-halaman.js', 'assets/js/pkl-saring.js', 'assets/js/pkl-kepala.js', 'assets/js/pkl-draf.js', 'assets/js/pkl-catat.js'].concat(H.PDF_LIB, ['assets/js/pkl-siswa.js'])
    });
    cek('detail murid: kerangka panel langsung ada, shimmer isi tampil', !!d.querySelector('#rel') && d.getElementById('memuat').hidden === false);
    const siap = await tunggu(() => d.getElementById('isi-halaman').hidden === false, 4000);
    cek('detail murid selesai memuat', siap, galat.join(' || '));
    cek('shimmer isi hilang setelah data siap', d.getElementById('memuat').hidden === true);
    cek('detail murid: nama dan kelas tampil', /Andi/.test(d.getElementById('h-siswa').textContent + d.getElementById('identitas').textContent), d.getElementById('identitas').textContent);
    cek('kartu kuota: terpakai 2 dari 10', /2 dari 10/.test(d.getElementById('kuota').textContent), d.getElementById('kuota').textContent.replace(/\s+/g, ' ').slice(0, 120));
    cek('tiga jenis kunjungan tersedia, penerjunan nonaktif karena sudah ada', d.querySelectorAll('input[name="jenis"]').length === 3 && d.querySelector('input[name="jenis"][value="penerjunan"]').disabled === true);
    cek('riwayat kunjungan bernomor dan memuat jenis', /Kunjungan ke-2/.test(d.getElementById('riwayat').textContent) && /Monitoring/.test(d.getElementById('riwayat').textContent));
    cek('tautan foto bukti muncul pada kunjungan yang punya foto', /Lihat foto bukti/.test(d.getElementById('riwayat').textContent));
    cek('formulir kunjungan tersembunyi; kunjungan baru lewat tombol dialog (satu jalur)', d.getElementById('form-kunjungan').hidden === true && d.getElementById('btn-catat-baru').hidden === false && d.getElementById('btn-catat-baru').disabled === false);
    d.getElementById('btn-catat-baru').click();
    cek('tombol Catat kunjungan baru membuka dialog yang sama dengan beranda', await tunggu(() => !!d.querySelector('dialog .dlg__judul'), 1500) && /Catat kunjungan/.test(d.querySelector('dialog .dlg__judul').textContent));
    // ubah kunjungan lama lewat formulir
    w.HTMLElement.prototype.scrollIntoView = () => {};
    const ubah = [...d.querySelectorAll('#riwayat button')].find((x) => /Ubah/.test(x.textContent));
    ubah.click();
    cek('klik Ubah memunculkan formulir dan menyembunyikan tombol baru', d.getElementById('form-kunjungan').hidden === false && d.getElementById('btn-catat-baru').hidden === true && /Ubah kunjungan/.test(d.getElementById('h-form').textContent));
    ketik(w, d.getElementById('f-catatan'), 'Catatan diubah');
    d.getElementById('form-kunjungan').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
    cek('detail murid: perubahan kunjungan tersimpan dan formulir tertutup lagi', await tunggu(() => db.kunjungan.some((k) => k.catatan === 'Catatan diubah') && d.getElementById('form-kunjungan').hidden === true, 2500), galat.join(' || ') + ' ' + d.getElementById('form-error').textContent);
    cek('detail murid: tanpa galat JavaScript', galat.length === 0, galat.join(' || '));
  }

  /* ============ detail murid: Unduh PDF (kartu monitoring) ============ */
  {
    const db = buatDb();
    db.log_kejadian.find((k) => k.siswa_id === 's2').tanggapan_panitia = 'Sedang dikoordinasikan.';
    const guru = db.profil.find((p) => p.id === 'g1');
    const { w, d, galat } = await bukaHalaman({
      file: 'PKL/pembimbing/siswa/index.html', url: 'https://situs.uji/PKL/pembimbing/siswa/?id=s1', pengguna: guru, db,
      skrip: ['assets/js/pkl-data.js', 'assets/js/pkl-monitor.js', 'assets/js/pkl-kontrol.js', 'assets/js/pkl-halaman.js', 'assets/js/pkl-saring.js', 'assets/js/pkl-kepala.js', 'assets/js/pkl-draf.js', 'assets/js/pkl-catat.js'].concat(H.PDF_LIB, ['assets/js/pkl-siswa.js'])
    });
    await tunggu(() => d.getElementById('isi-halaman').hidden === false, 4000);
    H.tangkapPdf(w);
    cek('detail murid: tombol Unduh PDF tampil setelah data siap', d.getElementById('pdf-halaman').hidden === false);
    d.getElementById('pdf-halaman').click();
    cek('detail murid: PDF bernama murid-<nama> dan sah', await tunggu(() => !!w._pdf, 10000) && /^PKL-SMK-Tamansiswa-Jetis_murid-andi_2026-12-(19|20)\.pdf$/.test(w._pdf.nama) && w._pdf.kepala === '%PDF-', w._pdf && w._pdf.nama);
    const t = H.semuaTeksPdf(w._pdf.doc);
    const ada = (...k) => k.every((x) => t.includes(x));
    cek('kartu murid PDF: judul, identitas, tempat PKL, dan status penerjunan dari database', ada('Kartu Monitoring Murid', 'Identitas dan tempat PKL', 'Status penerjunan', 'Andi', 'XII RPL 1', 'CV Maju', 'Buku jurnal', 'MoU', 'BA') && t.some((x) => /Jl. Kenanga 1/.test(x)) && t.some((x) => /081234567890/.test(x)), t.slice(0, 14).join('|'));
    cek('kartu murid PDF: riwayat kunjungan lengkap (penerjunan dan monitoring) dengan tanggal', ada('Riwayat kunjungan') && t.some((x) => /23\/11\/2026/.test(x)) && t.some((x) => /10\/12\/2026/.test(x)) && ada('Penerjunan', 'Monitoring'));
    cek('kartu murid PDF: kartu kuota (kunjungan 2 dari 10)', ada('Kunjungan') && t.some((x) => /2 dari 10/.test(x)), t.filter((x) => /dari 10/.test(x)).join('|'));
    cek('kartu murid PDF: bagian kejadian ada; pengesahan memuat pembimbing', ada('Kejadian penting', 'Pembimbing PKL') && t.some((x) => /Pembimbing: Sumirah/.test(x)));
    cek('detail murid: pemberitahuan sukses tampil dan tombol pulih', await tunggu(() => /sudah diunduh/.test(d.getElementById('kabar').textContent) && d.getElementById('pdf-halaman').disabled === false, 3000), d.getElementById('kabar').textContent);
    /* murid lain: kejadian dengan tanggapan panitia */
    const r2 = await bukaHalaman({
      file: 'PKL/pembimbing/siswa/index.html', url: 'https://situs.uji/PKL/pembimbing/siswa/?id=s2', pengguna: guru, db,
      skrip: ['assets/js/pkl-data.js', 'assets/js/pkl-monitor.js', 'assets/js/pkl-kontrol.js', 'assets/js/pkl-halaman.js', 'assets/js/pkl-saring.js', 'assets/js/pkl-kepala.js', 'assets/js/pkl-draf.js', 'assets/js/pkl-catat.js'].concat(H.PDF_LIB, ['assets/js/pkl-siswa.js'])
    });
    await tunggu(() => r2.d.getElementById('isi-halaman').hidden === false, 4000);
    H.tangkapPdf(r2.w);
    r2.d.getElementById('pdf-halaman').click();
    await tunggu(() => !!r2.w._pdf, 10000);
    const t2 = H.semuaTeksPdf(r2.w._pdf.doc);
    const g2 = H.gabungTeksPdf(r2.w._pdf.doc);
    cek('kartu murid PDF: kejadian, bantuan, status, dan tanggapan panitia tercetak', g2.includes('Tempat PKL jauh dari rumah') && t2.includes('Ya') && g2.includes('Sedang dikoordinasikan.') && g2.includes('Koordinasi'), g2.slice(g2.indexOf('Kejadian penting'), g2.indexOf('Kejadian penting') + 300));
    cek('kartu murid PDF: kendala dan peringatan tercetak sebagai catatan', t2.some((x) => /Perlu perhatian/.test(x)), t2.filter((x) => /perhatian/i.test(x)).join('|'));
    cek('detail murid PDF: tanpa galat JavaScript', galat.length === 0 && r2.galat.length === 0, galat.concat(r2.galat).join(' || '));
  }

  /* ============ detail murid: tanggal mengikuti jadwal jenis kunjungan ============ */
  {
    const db = buatDb();
    Object.assign(db.pkl_periode[0], { jadwal_penarikan_mulai: '2027-05-10', jadwal_penarikan_selesai: '2027-05-23' });
    db.pkl_jadwal_monitoring.push({ urutan: 1, mulai: '2026-12-07', selesai: '2026-12-20' }, { urutan: 2, mulai: '2027-01-04', selesai: '2027-01-31' });
    const guru = db.profil.find((p) => p.id === 'g1');
    const { w, d, galat } = await bukaHalaman({
      file: 'PKL/pembimbing/siswa/index.html', url: 'https://situs.uji/PKL/pembimbing/siswa/?id=s1', pengguna: guru, db,
      skrip: ['assets/js/pkl-data.js', 'assets/js/pkl-monitor.js', 'assets/js/pkl-kontrol.js', 'assets/js/pkl-halaman.js', 'assets/js/pkl-saring.js', 'assets/js/pkl-kepala.js', 'assets/js/pkl-draf.js', 'assets/js/pkl-catat.js'].concat(H.PDF_LIB, ['assets/js/pkl-siswa.js'])
    });
    await tunggu(() => d.getElementById('isi-halaman').hidden === false, 4000);
    w.HTMLElement.prototype.scrollIntoView = () => {};
    [...d.querySelectorAll('#riwayat button')].find((x) => /Ubah/.test(x.textContent)).click();
    const pilih = (v) => { const r = d.querySelector('input[name="jenis"][value="' + v + '"]'); r.checked = true; r.dispatchEvent(new w.Event('change', { bubbles: true })); };
    const tgl = d.getElementById('f-tanggal');
    const sebelum = db.kunjungan.filter((k) => k.siswa_id === 's1').length;
    pilih('monitoring');
    cek('jadwal monitoring: saat mengubah satu-satunya monitoring -> batas tanggal mengikuti jadwal monitoring ke-1', tgl.min === '2026-12-07' && d.getElementById('f-tanggal-jadwal').hidden === false && /Jadwal monitoring ke-1: 07\/12\/2026 sampai 20\/12\/2026/.test(d.getElementById('f-tanggal-jadwal').textContent), tgl.min + ' ' + tgl.max + ' ' + d.getElementById('f-tanggal-jadwal').textContent);
    tgl.value = '2026-12-01';
    d.getElementById('form-kunjungan').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
    cek('jadwal monitoring: tanggal sebelum jadwal ditolak di formulir', await tunggu(() => /baru dibuka 07\/12\/2026/.test(d.getElementById('e-tanggal').textContent), 2000), d.getElementById('e-tanggal').textContent);
    cek('jadwal monitoring: tidak ada kunjungan baru yang tersimpan', db.kunjungan.filter((k) => k.siswa_id === 's1').length === sebelum);
    pilih('penarikan');
    cek('jadwal penarikan: batas tanggal pindah ke jadwal penarikan', tgl.min === '2027-05-10' && /10\/05\/2027 sampai 23\/05\/2027/.test(d.getElementById('f-tanggal-jadwal').textContent), tgl.min);
    cek('detail murid jadwal: tanpa galat JavaScript', galat.length === 0, galat.join(' || '));
  }

  /* ============ halaman publik DUDI ============ */
  {
    const db = buatDb();
    const tempatDb = db.tempat_pkl[1];
    let diisi = null;
    const html = 'PKL/dudi/index.html';
    const kunjungi = async (token) => {
      const klienDudi = {
        rpc: async (fn, args) => {
          if (fn === 'dudi_ambil') return args.p_token === 'TOKEN_SAH_TOKEN_SAH_1234' ? { data: Object.assign({}, tempatDb, { kedaluwarsa: '2026-12-20T00:00:00Z' }), error: null } : { data: null, error: { message: 'Tautan tidak berlaku', code: 'P0002' } };
          if (fn === 'dudi_isi') { diisi = args; return { error: null }; }
          return { error: null };
        }
      };
      const r = await bukaHalaman({ file: html, url: 'https://situs.uji/PKL/dudi/?t=' + token, pengguna: { id: 'x', peran: 'admin' }, db, skrip: ['assets/js/pkl-kontrol.js'] });
      r.w.supabase = { createClient: () => klienDudi };
      r.w.eval(require('fs').readFileSync(H.ROOT + '/assets/js/pkl-dudi.js', 'utf8'));
      return r;
    };
    let r = await kunjungi('TOKEN_SAH_TOKEN_SAH_1234');
    cek('DUDI: formulir tampil untuk token sah', await tunggu(() => r.d.getElementById('formulir').hidden === false, 3000));
    cek('DUDI: nama tempat dan masa berlaku tampil', r.d.getElementById('nama-tempat').textContent === 'PT Sinar' && /Tautan ini berlaku sampai/.test(r.d.getElementById('berlaku').textContent), r.d.getElementById('berlaku').textContent);
    cek('DUDI: shimmer hilang', r.d.getElementById('memuat').hidden === true);
    ketik(r.w, r.d.getElementById('f-email'), 'salah');
    r.d.getElementById('form-dudi').dispatchEvent(new r.w.Event('submit', { bubbles: true, cancelable: true }));
    cek('DUDI: email salah ditolak', !r.d.getElementById('e-email').hidden && diisi === null);
    ketik(r.w, r.d.getElementById('f-email'), 'a@b.co');
    ketik(r.w, r.d.getElementById('f-alamat'), 'Jl. DUDI 1');
    ketik(r.w, r.d.getElementById('f-kontak'), '081200000001');
    r.d.getElementById('form-dudi').dispatchEvent(new r.w.Event('submit', { bubbles: true, cancelable: true }));
    cek('DUDI: pengiriman memanggil dudi_isi dengan token dan isian', await tunggu(() => diisi !== null, 2500) && diisi.p_token === 'TOKEN_SAH_TOKEN_SAH_1234' && diisi.p_alamat === 'Jl. DUDI 1' && diisi.p_email === 'a@b.co' && diisi.p_pendamping === null, JSON.stringify(diisi));
    cek('DUDI: layar terima kasih tampil', await tunggu(() => r.d.getElementById('selesai').hidden === false, 2000));
    klik(r.w, r.d.getElementById('ubah-lagi'));
    cek('DUDI: "Ubah data lagi" menampilkan formulir kembali', r.d.getElementById('formulir').hidden === false);
    cek('DUDI: tanpa galat JavaScript', r.galat.length === 0, r.galat.join(' || '));
    r = await kunjungi('TOKEN_PALSU_TOKEN_PALSU_12');
    cek('DUDI: token palsu menampilkan "Tautan tidak berlaku"', await tunggu(() => r.d.getElementById('tidak-berlaku').hidden === false, 3000));
    r = await kunjungi('x');
    cek('DUDI: token terlalu pendek langsung ditolak tanpa memanggil server', await tunggu(() => r.d.getElementById('tidak-berlaku').hidden === false, 2000));
  }

  console.log(hasil.join('\n'));
  console.log('Lolos: ' + hasil.filter((x) => x.startsWith('LOLOS')).length + ' / ' + hasil.length);
  process.exit(hasil.some((x) => x.startsWith('GAGAL')) ? 1 : 0);
})().catch((e) => { console.log(hasil.join('\n')); console.log('GALAT HARNESS:', e && e.stack); process.exit(1); });
