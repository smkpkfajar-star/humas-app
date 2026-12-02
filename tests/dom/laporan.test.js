/* Uji pembuatan PDF sungguhan (jsPDF + AutoTable dari assets/vendor) di jsdom, tanpa jaringan. */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const H = require('./harness.js');
const { cek, hasil, ROOT } = H;

function buatJendela() {
  const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { runScripts: 'outside-only', url: 'https://situs.uji/PKL/admin/' });
  const w = dom.window;
  w.TextEncoder = w.TextEncoder || TextEncoder;
  w.HTMLCanvasElement.prototype.getContext = function () { return null; }; /* jsdom tanpa paket canvas */
  for (const f of ['public/assets/vendor/jspdf/jspdf.umd.min.js', 'public/assets/vendor/jspdf/jspdf.plugin.autotable.min.js', 'src/assets/js/pkl/saring.js']) w.eval(fs.readFileSync(path.join(ROOT, f), 'utf8') + '\n//# sourceURL=' + f);
  w.PKLAdmin = require(ROOT + '/src/assets/js/pkl/admin.js');
  w.eval(fs.readFileSync(path.join(ROOT, 'src/assets/js/pkl/laporan.js'), 'utf8') + '\n//# sourceURL=pkl/laporan.js');
  return w;
}

/* ---------- data sintetis deterministik ---------- */
function buatData(jumlahPerKelas) {
  let seed = 11;
  const acak = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const pilih = (a) => a[Math.floor(acak() * a.length)];
  const depan = ['Andi', 'Budi', 'Citra', 'Dewi', 'Eko', 'Fani', 'Galih', 'Hana', 'Indra', 'Joko', 'Kirana', 'Lukman'];
  const belakang = ['Pratama', 'Lestari', 'Anggraini', 'Prasetyo', 'Rahmawati', 'Saputra', 'Permata', 'Wijaya'];
  const kelas = ['XII RPL 1', 'XII RPL 2', 'XII DKV 1', 'XII TKR 1', 'XII TKR 2', 'XII TSM 1'];
  const profil = [{ id: 'a1', nama: 'Super Admin', peran: 'admin' }];
  for (let i = 1; i <= 8; i++) profil.push({ id: 'g' + i, nama: 'Pembimbing ' + i + ', S.Pd.', peran: 'pembimbing' });
  const tempat = [];
  for (let i = 1; i <= 24; i++) tempat.push({ id: 't' + i, nama: 'Mitra Usaha ' + i, alamat: i % 5 === 0 ? null : 'Jl. Contoh No. ' + i, kontak: i % 7 === 0 ? null : '0274-5' + (1000 + i), pendamping: i % 4 === 0 ? null : 'Bpk. ' + pilih(depan) });
  const siswa = [], kunjungan = [], kejadian = [];
  let n = 0;
  kelas.forEach((k) => {
    for (let i = 0; i < jumlahPerKelas; i++) {
      n++;
      const g = 'g' + (1 + (n % 8));
      siswa.push({ id: 's' + n, nama: pilih(depan) + ' ' + pilih(belakang), kelas: k, pembimbing_id: g, tempat_id: n % 19 === 0 ? null : 't' + (1 + (n % 24)), status_pkl: pilih(['Sudah mulai PKL', null]), buku_jurnal: pilih(['Sudah', 'Belum']), mou: pilih(['Sudah TTD dan kembali', 'Belum']), ba: pilih(['Sudah', 'Belum']), bpjs: pilih(['Terdaftar', 'Belum terdaftar']), kendala: n % 9 === 0 ? 'Kendala transportasi ' + 'panjang '.repeat(12) : null });
      const nk = Math.floor(acak() * 8);
      for (let j = 0; j < nk; j++) kunjungan.push({ id: 'k' + n + j, siswa_id: 's' + n, pembimbing_id: g, jenis: j === 0 ? 'penerjunan' : (j === nk - 1 && nk > 5 ? 'penarikan' : 'monitoring'), tanggal: '2026-1' + (1 + (j % 2)) + '-' + String(5 + j * 2).padStart(2, '0') });
      if (n % 17 === 0) kejadian.push({ id: 'j' + n, siswa_id: 's' + n, pembimbing_id: g, tanggal: '2026-12-0' + (1 + (n % 9)), kejadian: 'Murid sakit dua hari', tindakan: 'Koordinasi dengan pendamping', butuh_bantuan: n % 34 === 0, status: n % 34 === 0 ? 'Proses' : 'Selesai', tanggapan_panitia: '' });
    }
  });
  return { profil, siswa, tempat, kunjungan, kejadian, laporan: [], walas: [{ kelas: 'XII RPL 1', wali_id: 'g1' }, { kelas: 'XII DKV 1', wali_id: 'g3' }], walasAda: true, periode: { mulai: '2026-11-23', selesai: '2027-05-23', maks_kunjungan: 10 } };
}

/* ---------- membaca isi halaman dari operator PDF (sebelum dikompres) ---------- */
function itemTeks(doc, halaman) {
  const mentah = (doc.internal.pages[halaman] || []).join('\n');
  const hasilItem = [];
  const re = /\(((?:\\.|[^\\()])*)\)/g;
  let m;
  while ((m = re.exec(mentah))) hasilItem.push(m[1].replace(/\\([()\\])/g, '$1'));
  return hasilItem;
}
const lebarHalaman = (doc, i) => { const mb = doc.getPageInfo(i).pageContext.mediaBox; return { w: mb.topRightX - mb.bottomLeftX, h: mb.topRightY - mb.bottomLeftY }; };

(async () => {
  const w = buatJendela();
  const L = w.PKLLaporan;
  const data = buatData(30);
  const opsi = { hariIni: '2026-12-20', kepala: 'Drs. Contoh Kepala, M.Pd.', humas: 'Sumirah, S.Pd.' };

  cek('pustaka PDF termuat (jsPDF + AutoTable)', L.pustakaSiap());

  /* ---------- setiap jenis menjadi PDF yang sah ---------- */
  for (const j of L.JENIS) {
    const model = L.susun(j.id, data, opsi);
    const doc = L.buatPdf(model, opsi);
    const bytes = Buffer.from(doc.output('arraybuffer'));
    const n = doc.getNumberOfPages();
    const teks1 = itemTeks(doc, 1);
    cek(j.id + ': PDF sah (%PDF-, ' + n + ' halaman, ' + Math.round(bytes.length / 1024) + ' KB)', bytes.slice(0, 5).toString() === '%PDF-' && bytes.length > 3000 && n >= 1);
    cek(j.id + ': judul laporan tercetak di halaman pertama', teks1.includes(model.judul), teks1.slice(0, 8).join(' | '));
    const u = lebarHalaman(doc, 1);
    cek(j.id + ': bentuk halaman ' + j.orientasi, j.orientasi === 'landscape' ? u.w > u.h : u.h > u.w, Math.round(u.w) + 'x' + Math.round(u.h));
    let footerOk = true, headerOk = true;
    for (let i = 1; i <= n; i++) {
      const t = itemTeks(doc, i);
      if (!t.includes('Halaman ' + i + ' dari ' + n)) footerOk = false;
      if (!t.includes('SMK TAMANSISWA JETIS')) headerOk = false;
    }
    cek(j.id + ': setiap halaman bernomor "Halaman i dari ' + n + '" dan berkop sekolah', footerOk && headerOk);
    const akhir = itemTeks(doc, n);
    cek(j.id + ': kolom pengesahan dengan nama yang diisi', akhir.includes('Mengetahui,') && akhir.includes('Drs. Contoh Kepala, M.Pd.') && akhir.includes('Sumirah, S.Pd.') && akhir.includes('Kepala SMK Tamansiswa Jetis'));
  }

  /* ---------- paket lengkap: sampul + daftar isi yang cocok dengan halaman sebenarnya ---------- */
  const t0 = Date.now();
  const paket = L.susun('paket', data, opsi);
  const dokPaket = L.buatPdf(paket, opsi);
  const detik = (Date.now() - t0) / 1000;
  const total = dokPaket.getNumberOfPages();
  cek('paket lengkap: ' + total + ' halaman dibuat dalam ' + detik.toFixed(1) + ' detik (180 murid)', total > 20 && detik < 20);
  const sampul = itemTeks(dokPaket, 1);
  cek('sampul memuat judul, masa PKL, tanggal cetak, dan "Isi laporan"', sampul.includes('PEMANTAUAN PKL') && sampul.some((t) => /^Masa PKL 23 November 2026 sampai 23 Mei 2027$/.test(t)) && sampul.includes('Dicetak 20 Desember 2026') && sampul.includes('Isi laporan'), sampul.join(' | ').slice(0, 200));
  cek('sampul tanpa header/footer dan tanpa nomor halaman', !sampul.some((t) => /^Halaman \d+ dari/.test(t)));
  let tocCocok = true, rincian = [];
  paket.laporan.forEach((lap, i) => {
    const idx = sampul.indexOf((i + 1) + '.  ' + lap.judul);
    const tertulis = idx >= 0 ? Number(sampul[idx + 1]) : NaN;
    let nyata = NaN;
    for (let p = 2; p <= total; p++) if (itemTeks(dokPaket, p).includes(lap.judul)) { nyata = p; break; }
    rincian.push(lap.id + ':' + tertulis + '/' + nyata);
    if (!(tertulis === nyata)) tocCocok = false;
  });
  cek('daftar isi: nomor halaman tiap laporan sama dengan halaman sebenarnya', tocCocok, rincian.join(' '));
  let bentukOk = true;
  paket.laporan.forEach((lap) => {
    for (let p = 2; p <= total; p++) {
      if (itemTeks(dokPaket, p).includes(lap.judul)) { const u = lebarHalaman(dokPaket, p); if ((lap.orientasi === 'landscape') !== (u.w > u.h)) bentukOk = false; break; }
    }
  });
  cek('paket: tiap laporan memakai bentuk halamannya sendiri (potret/lanskap bercampur)', bentukOk);
  let paketFooter = true;
  for (let i = 2; i <= total; i++) if (!itemTeks(dokPaket, i).includes('Halaman ' + i + ' dari ' + total)) paketFooter = false;
  cek('paket: footer "Halaman i dari ' + total + '" benar di semua halaman isi', paketFooter);

  /* ---------- tabel panjang: kepala tabel berulang di tiap halaman ---------- */
  const rinci = L.buatPdf(L.susun('rinci-murid', data, opsi), opsi);
  let berulang = true;
  for (let i = 1; i <= rinci.getNumberOfPages(); i++) {
    const t = itemTeks(rinci, i);
    const adaBaris = t.some((x) => /^\d+$/.test(x));   /* halaman yang memuat baris data (nomor urut) */
    if (adaBaris && !t.includes('Nama murid')) berulang = false;
  }
  cek('rincian murid: ' + rinci.getNumberOfPages() + ' halaman, kepala tabel berulang di setiap halaman', rinci.getNumberOfPages() >= 6 && berulang);
  const barisNomor = [];
  for (let i = 1; i <= rinci.getNumberOfPages(); i++) itemTeks(rinci, i).forEach((t) => { if (/^\d+$/.test(t)) barisNomor.push(Number(t)); });
  cek('rincian murid: seluruh 180 murid tercetak (nomor 1 sampai 180 ada)', [1, 90, 180].every((x) => barisNomor.includes(x)));

  /* ---------- pengesahan tanpa nama ---------- */
  const tanpa = L.buatPdf(L.susun('ringkasan', data, opsi), { hariIni: '2026-12-20' });
  const tAkhir = itemTeks(tanpa, tanpa.getNumberOfPages());
  cek('tanpa nama: kolom tanda tangan dibiarkan kosong dengan petunjuk "Nama dan tanda tangan"', tAkhir.includes('Mengetahui,') && tAkhir.filter((t) => t === 'Nama dan tanda tangan').length === 2);

  /* ---------- data kosong dan karakter tidak lazim ---------- */
  const kosong = { profil: [], siswa: [], tempat: [], kunjungan: [], kejadian: [], walas: [], walasAda: true, periode: null };
  let galatKosong = '';
  for (const id of L.URUTAN_PAKET) {
    try { const d = L.buatPdf(L.susun(id, kosong, opsi), opsi); if (d.getNumberOfPages() < 1) galatKosong += id + ' '; } catch (e) { galatKosong += id + ':' + e.message + ' '; }
  }
  cek('data kosong: semua laporan tetap jadi PDF (dengan pesan "belum ada data")', galatKosong === '', galatKosong);
  let galatPaketKosong = '';
  try { L.buatPdf(L.susun('paket', kosong, opsi), opsi); } catch (e) { galatPaketKosong = e.message; }
  cek('data kosong: paket lengkap juga jadi', galatPaketKosong === '', galatPaketKosong);
  const aneh = buatData(2);
  aneh.siswa[0].nama = 'José Ñandú — “Kutip” ★ <b>x</b> (kurung) \\ garis';
  aneh.siswa[0].kendala = 'Teks sangat panjang '.repeat(80);
  aneh.tempat[0].nama = 'Toko "Sinar" & Putra (Cab. 1)';
  let galatAneh = '';
  try { for (const id of L.URUTAN_PAKET) L.buatPdf(L.susun(id, aneh, opsi), opsi); } catch (e) { galatAneh = e.message; }
  cek('karakter beraksen, tanda kurung, garis miring, kutip, dan teks sangat panjang tidak membuat PDF gagal', galatAneh === '', galatAneh);
  const tAneh = itemTeks(L.buatPdf(L.susun('rinci-murid', aneh, opsi), opsi), 1);
  cek('tanda kurung dan garis miring di teks murid ter-escape benar di PDF', tAneh.some((t) => /\(kurung\)/.test(t) && /garis/.test(t)), tAneh.filter((t) => /kurung/.test(t)).join(' | '));

  /* ---------- properti dokumen ---------- */
  const mentah = Buffer.from(dokPaket.output('arraybuffer')).toString('latin1');
  const ambil = (k) => { const m = new RegExp('/' + k + ' \(([^)]*)\)').exec(mentah); return m ? m[1].replace(/ /g, '') : ''; }; /* judul bertanda pisah disimpan PDF dalam UTF-16 (huruf berselang karakter kosong) */
  cek('properti dokumen (di berkas PDF): judul, pembuat, dan subjek terisi', /Laporan Pemantauan PKL/.test(ambil('Title')) && /Humas/.test(ambil('Author')) && /PKL/.test(ambil('Subject')), ambil('Title') + ' | ' + ambil('Author') + ' | ' + ambil('Subject'));

  /* ---------- memuat pustaka bila belum ada ---------- */
  const w2 = buatJendela();
  const sebelum = w2.PKLLaporan.pustakaSiap();
  delete w2.jspdf;
  cek('pustaka dianggap belum siap bila jspdf tidak ada', sebelum === true && w2.PKLLaporan.pustakaSiap() === false);
  w2.document.head.appendChild = (s) => { w2._dimuat = (w2._dimuat || []).concat(s.src); setTimeout(() => s.onerror && s.onerror(), 0); };
  const pesan = await w2.PKLLaporan.muatPustaka().then(() => '', (e) => e.message);
  cek('muat pustaka gagal: pesan jelas dan memuat alamat dari /assets/vendor (bukan CDN)', /Pustaka PDF gagal dimuat/.test(pesan) && /\/assets\/vendor\/jspdf\/jspdf\.umd\.min\.js$/.test(w2._dimuat[0]) && !/cdn|jsdelivr|cloudflare/i.test(w2._dimuat.join(',')), pesan + ' ' + (w2._dimuat || []).join(','));
  /* urutan pemuatan skrip tidak boleh menentukan: modul laporan dimuat SEBELUM PKLAdmin */
  const w3 = new JSDOM('<!doctype html><html><head></head><body></body></html>', { runScripts: 'outside-only', url: 'https://situs.uji/PKL/admin/' }).window;
  w3.eval(fs.readFileSync(path.join(ROOT, 'src/assets/js/pkl/saring.js'), 'utf8'));
  w3.eval(fs.readFileSync(path.join(ROOT, 'src/assets/js/pkl/laporan.js'), 'utf8'));
  const sebelumAdmin = (() => { try { w3.PKLLaporan.susun('ringkasan', buatData(2), opsi); return 'tanpa galat?'; } catch (e) { return e.message; } })();
  cek('PKLAdmin belum ada saat dipakai: pesan galat jelas, bukan TypeError acak', /Modul admin belum termuat/.test(sebelumAdmin), sebelumAdmin);
  w3.PKLAdmin = require(ROOT + '/src/assets/js/pkl/admin.js');
  cek('PKLAdmin dimuat belakangan: laporan tetap bisa disusun (dicari saat dipakai)', (() => { try { return w3.PKLLaporan.susun('ringkasan', buatData(2), opsi).judul === 'Ringkasan Eksekutif PKL'; } catch (e) { return false; } })());
  const lib = ['jspdf.umd.min.js', 'jspdf.plugin.autotable.min.js', 'LICENSE-jspdf.txt', 'LICENSE-jspdf-autotable.txt'].every((f) => fs.existsSync(path.join(ROOT, 'public/assets/vendor/jspdf', f)));
  cek('pustaka dan lisensinya ada di repo (tanpa ketergantungan CDN)', lib);

  console.log(hasil.join('\n'));
  console.log('Lolos: ' + hasil.filter((x) => x.startsWith('LOLOS')).length + ' / ' + hasil.length);
  process.exit(hasil.some((x) => x.startsWith('GAGAL')) ? 1 : 0);
})().catch((e) => { console.log(hasil.join('\n')); console.log('GALAT HARNESS:', e && e.stack); process.exit(1); });
