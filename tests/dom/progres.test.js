const H = require('./harness.js');
const { cek, tunggu, tunda, buatDb, bukaHalaman, hasil } = H;

const SKRIP = ['assets/js/pkl-data.js', 'assets/js/pkl-saring.js', 'assets/js/pkl-walas.js', 'assets/js/pkl-kepala.js', 'assets/js/pkl-progres.js'];
const URL_PROGRES = 'https://situs.uji/PKL/pembimbing/progres/';
const buka = (db, pengguna) => bukaHalaman({ file: 'PKL/pembimbing/progres/index.html', url: URL_PROGRES, pengguna, db, skrip: SKRIP });
const ubah = (w, el, nilai) => { el.value = nilai; el.dispatchEvent(new w.Event('change', { bubbles: true })); };
const ketikCari = (w, d, nilai) => { const c = d.getElementById('cari'); c.value = nilai; c.dispatchEvent(new w.Event('input', { bubbles: true })); };
const nama = (d) => [...d.querySelectorAll('#tabel-progres tbody tr td strong')].map((x) => x.textContent);
const baris = (d, n) => [...d.querySelectorAll('#tabel-progres tbody tr')].find((r) => r.querySelector('td strong').textContent === n);
const sel = (r) => [...r.querySelectorAll('td')].map((x) => x.textContent.trim());
const kepala = (d) => [...d.querySelectorAll('#tabel-progres thead th')].map((x) => x.textContent);
const pb = (db, id) => db.profil.find((p) => p.id === id);

(async () => {
  /* ---------- pembimbing biasa g1 (bukan wali kelas): s1, s2, s3 ---------- */
  let db = buatDb();
  let { w, d, galat } = await buka(db, pb(db, 'g1'));
  cek('progres selesai memuat', await tunggu(() => d.getElementById('isi-halaman').hidden === false, 4000));
  cek('pembimbing biasa hanya melihat 3 murid bimbingannya', nama(d).join(',') === 'Andi,Citra,Dewi' || nama(d).length === 3, nama(d).join(','));
  cek('murid pembimbing lain tidak ada sama sekali', !/Eko|Fani/.test(d.getElementById('tabel-progres').textContent));
  cek('kolom: hanya identitas + tiga tahap (tanpa kolom "Sebagai")', kepala(d).join('|') === 'Nama|Kelas|Pembimbing|Tempat PKL|Penerjunan|Monitoring|Penarikan', kepala(d).join('|'));
  cek('tidak ada kontrol yang bisa diubah di tabel progres', d.querySelectorAll('#tabel-progres select, #tabel-progres input, #tabel-progres textarea, #tabel-progres button').length === 0);
  const andi = sel(baris(d, 'Andi'));
  cek('Andi: penerjunan bertanggal, monitoring 1 dari 8 + terakhir, penarikan belum', andi[4] === '23/11/2026' && andi[5] === '1 dari 8 · terakhir 10/12/2026' && andi[6] === 'Belum', andi.join(' | '));
  const dewi = sel(baris(d, 'Dewi'));
  cek('Dewi (tanpa kunjungan): semua tahap "Belum"', dewi[4] === 'Belum' && /^Belum/.test(dewi[5]) && dewi[6] === 'Belum', dewi.join(' | '));
  cek('pilihan "Tampilkan" (scope) disembunyikan untuk bukan wali kelas', d.getElementById('f-scope-wadah').hidden === true);
  cek('pilihan pembimbing disembunyikan bila hanya satu pembimbing', d.getElementById('f-pembimbing-wadah').hidden === true);
  cek('keterangan hitung tahap', /Menampilkan 3 dari 3 murid · 1 belum diterjunkan · 2 sedang monitoring · 0 sudah ditarik/.test(d.getElementById('ringkas').textContent), d.getElementById('ringkas').textContent);
  cek('petunjuk pembimbing tidak menyebut wali kelas', !/wali kelas/i.test(d.getElementById('petunjuk').textContent), d.getElementById('petunjuk').textContent);
  ubah(w, d.getElementById('f-tahap'), 'belum');
  cek('saring tahap "Belum diterjunkan"', nama(d).join(',') === 'Dewi', nama(d).join(','));
  ubah(w, d.getElementById('f-tahap'), '');
  ubah(w, d.getElementById('f-kelas'), 'XII RPL 1');
  cek('saring kelas', nama(d).join(',') === 'Andi', nama(d).join(','));
  d.getElementById('f-reset').click();
  cek('Atur ulang memulihkan 3 baris', nama(d).length === 3 && d.getElementById('f-reset').disabled === true);
  cek('menu Progres PKL ada di sidebar', !!d.querySelector('#rel .rel__item[href="/PKL/pembimbing/progres/"]'));
  cek('tidak ada galat JavaScript (pembimbing biasa)', galat.length === 0, galat.join(' || '));

  /* ---------- g2 juga wali kelas XII RPL 1 (kelas Andi, murid g1) ---------- */
  db = buatDb();
  db.walas_kelas.push({ kelas: 'XII RPL 1', wali_id: 'g2' });
  ({ w, d, galat } = await buka(db, pb(db, 'g2')));
  await tunggu(() => d.getElementById('isi-halaman').hidden === false, 4000);
  cek('wali kelas melihat bimbingannya (Eko, Fani) + murid kelasnya (Andi)', nama(d).sort().join(',') === 'Andi,Eko,Fani', nama(d).join(','));
  cek('murid kelas lain milik pembimbing lain (Citra, Dewi) tidak terlihat', !/Citra|Dewi/.test(d.getElementById('tabel-progres').textContent));
  cek('kolom "Sebagai" muncul untuk wali kelas', kepala(d).includes('Sebagai'), kepala(d).join('|'));
  cek('"Sebagai": Andi = Wali kelas, Eko = Pembimbing', sel(baris(d, 'Andi')).includes('Wali kelas') && sel(baris(d, 'Eko')).includes('Pembimbing'), sel(baris(d, 'Andi')).join('|') + ' / ' + sel(baris(d, 'Eko')).join('|'));
  cek('petunjuk menyebut kelas yang diwalasi', /wali kelas XII RPL 1/.test(d.getElementById('petunjuk').textContent), d.getElementById('petunjuk').textContent);
  cek('pilihan "Tampilkan" muncul untuk wali kelas', d.getElementById('f-scope-wadah').hidden === false);
  cek('pilihan pembimbing muncul (ada lebih dari satu pembimbing)', d.getElementById('f-pembimbing-wadah').hidden === false);
  ubah(w, d.getElementById('f-scope'), 'walas');
  cek('scope "Murid kelas saya" hanya Andi', nama(d).join(',') === 'Andi', nama(d).join(','));
  ubah(w, d.getElementById('f-scope'), 'bimbingan');
  cek('scope "Murid bimbingan saya" hanya Eko dan Fani', nama(d).sort().join(',') === 'Eko,Fani', nama(d).join(','));
  ubah(w, d.getElementById('f-scope'), '');
  const andiWali = sel(baris(d, 'Andi'));
  cek('wali kelas melihat progres Andi (tiga tahap) sama seperti pembimbingnya', andiWali.includes('23/11/2026') && andiWali.includes('1 dari 8 · terakhir 10/12/2026'), andiWali.join(' | '));
  cek('Eko (ditarik): penarikan bertanggal 20/12/2026', sel(baris(d, 'Eko')).includes('20/12/2026'), sel(baris(d, 'Eko')).join(' | '));
  ubah(w, d.getElementById('f-tahap'), 'selesai');
  cek('saring tahap "Sudah ditarik"', nama(d).join(',') === 'Eko', nama(d).join(','));
  ubah(w, d.getElementById('f-tahap'), '');
  /* data yang diterima wali kelas: HANYA tiga tahap + identitas, tanpa catatan/sikap/kehadiran/kontrol */
  const mentah = await w.PKLData.progresPkl();
  const larang = ['catatan', 'sikap', 'kesesuaian', 'kehadiran', 'tindak_lanjut', 'kendala', 'bpjs', 'mou', 'ba', 'status_pkl', 'buku_jurnal', 'bukti_path', 'nis', 'kejadian'];
  const kunciAda = new Set(mentah.flatMap((r) => Object.keys(r)));
  cek('data progres tidak memuat catatan, sikap, kehadiran, kontrol, atau NIS', larang.every((k) => !kunciAda.has(k)), [...kunciAda].filter((k) => larang.includes(k)).join(','));
  cek('data progres hanya berisi kolom yang diizinkan', [...kunciAda].every((k) => ['id', 'nama', 'kelas', 'prodi', 'pembimbing_id', 'pembimbing_nama', 'tempat_nama', 'hubungan', 'penerjunan_tgl', 'monitoring_jumlah', 'monitoring_terakhir', 'monitoring_maks', 'penarikan_tgl'].includes(k)), [...kunciAda].join(','));
  cek('tidak ada galat JavaScript (wali kelas)', galat.length === 0, galat.join(' || '));

  /* ---------- dibuka dari beranda: ?kelas= langsung memilih kelas ---------- */
  db = buatDb();
  db.walas_kelas.push({ kelas: 'XII RPL 1', wali_id: 'g2' });
  ({ w, d, galat } = await bukaHalaman({ file: 'PKL/pembimbing/progres/index.html', url: URL_PROGRES + '?kelas=XII%20RPL%201', skrip: SKRIP, pengguna: pb(db, 'g2'), db }));
  await tunggu(() => d.getElementById('isi-halaman').hidden === false, 4000);
  cek('?kelas= memilih kelas itu dan hanya murid kelas tersebut tampil', d.getElementById('f-kelas').value === 'XII RPL 1' && nama(d).join(',') === 'Andi', nama(d).join(',') + ' / ' + d.getElementById('f-kelas').value);
  cek('tombol "Atur ulang" menyala dan menghitung 1 penyaring', d.getElementById('f-reset').disabled === false && /Atur ulang \(1\)/.test(d.getElementById('f-reset').textContent), d.getElementById('f-reset').textContent);
  d.getElementById('f-reset').click();
  cek('Atur ulang membuka kembali semua murid yang boleh dilihat', nama(d).length === 3, nama(d).join(','));
  ({ w, d, galat } = await bukaHalaman({ file: 'PKL/pembimbing/progres/index.html', url: URL_PROGRES + '?kelas=Kelas%20Tidak%20Ada', skrip: SKRIP, pengguna: pb(db, 'g2'), db }));
  await tunggu(() => d.getElementById('isi-halaman').hidden === false, 4000);
  cek('?kelas= yang tidak ada pada daftar diabaikan (semua murid tampil)', d.getElementById('f-kelas').value === '' && nama(d).length === 3, nama(d).join(','));
  ({ w, d, galat } = await bukaHalaman({ file: 'PKL/pembimbing/progres/index.html', url: URL_PROGRES + '?kelas=XII%20DKV%201', skrip: SKRIP, pengguna: pb(db, 'g2'), db }));
  await tunggu(() => d.getElementById('isi-halaman').hidden === false, 4000);
  cek('?kelas= kelas yang bukan milik pengguna tidak membuka murid itu', d.getElementById('f-kelas').value === '' && !/Dewi/.test(d.getElementById('tabel-progres').textContent));

  /* ---------- g1 pembimbing SEKALIGUS wali kelas bagi kelasnya sendiri ---------- */
  db = buatDb();
  db.walas_kelas.push({ kelas: 'XII RPL 1', wali_id: 'g1' });
  ({ w, d, galat } = await buka(db, pb(db, 'g1')));
  await tunggu(() => d.getElementById('isi-halaman').hidden === false, 4000);
  cek('murid yang dibimbing sekaligus diwalasi tidak ganda', nama(d).length === 3 && new Set(nama(d)).size === 3, nama(d).join(','));
  cek('"Sebagai" = Pembimbing & wali kelas untuk Andi', sel(baris(d, 'Andi')).includes('Pembimbing & wali kelas'), sel(baris(d, 'Andi')).join('|'));
  ubah(w, d.getElementById('f-scope'), 'walas');
  cek('scope "kelas saya" mengikutsertakan murid yang juga dibimbing', nama(d).join(',') === 'Andi', nama(d).join(','));

  /* ---------- kelas yang diwalasi tidak punya murid dibimbing orang lain ---------- */
  db = buatDb();
  db.profil.push({ id: 'g3', nama: 'Bu Baru', peran: 'pembimbing', nomor_induk: 'baru', prodi: null });
  ({ w, d, galat } = await buka(db, pb(db, 'g3')));
  await tunggu(() => d.getElementById('isi-halaman').hidden === false, 4000);
  cek('bukan pembimbing murid mana pun dan bukan wali kelas: pesan "Belum ada murid"', d.getElementById('kosong-awal').hidden === false && d.getElementById('saring-area').hidden === true && d.getElementById('tabel-bungkus').hidden === true);
  db.walas_kelas.push({ kelas: 'XII RPL 1', wali_id: 'g3' });
  const sesudahDitetapkan = await w.PKLData.progresPkl();
  db.walas_kelas.length = 0;
  const sesudahDicabut = await w.PKLData.progresPkl();
  cek('wali kelas ditetapkan: murid kelas itu terlihat; setelah dicabut: tidak lagi', sesudahDitetapkan.map((x) => x.nama).join(',') === 'Andi' && sesudahDicabut.length === 0, sesudahDitetapkan.map((x) => x.nama).join(',') + ' / ' + sesudahDicabut.length);

  /* ---------- admin: semua murid, hanya lihat ---------- */
  db = buatDb();
  db.walas_kelas.push({ kelas: 'XII RPL 1', wali_id: 'g2' });
  ({ w, d, galat } = await buka(db, pb(db, 'a1')));
  cek('admin: progres memuat', await tunggu(() => d.getElementById('isi-halaman').hidden === false, 4000));
  cek('admin melihat semua 5 murid', nama(d).length === 5, nama(d).join(','));
  cek('admin: tanpa kolom "Sebagai" dan tanpa pilihan scope', !kepala(d).includes('Sebagai') && d.getElementById('f-scope-wadah').hidden === true);
  cek('admin: pilihan pembimbing tampil', d.getElementById('f-pembimbing-wadah').hidden === false);
  cek('admin: petunjuk menyebut menu Wali kelas', /menu Wali kelas/.test(d.getElementById('petunjuk').textContent), d.getElementById('petunjuk').textContent);
  ubah(w, d.getElementById('f-pembimbing'), 'g2');
  cek('admin: saring per pembimbing', nama(d).sort().join(',') === 'Eko,Fani', nama(d).join(','));
  cek('admin: menu Progres PKL ada di sidebar admin', !!d.querySelector('#rel .rel__item[href="/PKL/pembimbing/progres/"]'));
  cek('tidak ada galat JavaScript (admin)', galat.length === 0, galat.join(' || '));

  /* ---------- migrasi belum dijalankan ---------- */
  db = buatDb();
  ({ w, d, galat } = await buka(db, pb(db, 'g1')));
  await tunggu(() => d.getElementById('isi-halaman').hidden === false, 4000);
  w.PKLAuth.klien().rpc = async () => ({ data: null, error: { message: 'Could not find the function public.progres_pkl in the schema cache' } });
  const pesan = await w.PKLData.progresPkl().then(() => '', (e) => e.message);
  cek('fungsi belum ada: pesan menyebut migrasi-walas.sql', /migrasi-walas\.sql/.test(pesan), pesan);
  await tunda(10);

  console.log(hasil.join('\n'));
  console.log('Lolos: ' + hasil.filter((x) => x.startsWith('LOLOS')).length + ' / ' + hasil.length);
  process.exit(hasil.some((x) => x.startsWith('GAGAL')) ? 1 : 0);
})().catch((e) => { console.log(hasil.join('\n')); console.log('GALAT HARNESS:', e && e.stack); process.exit(1); });
