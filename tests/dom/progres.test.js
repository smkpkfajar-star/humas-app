const H = require('./harness.js');
const { cek, tunggu, tunda, buatDb, bukaHalaman, hasil } = H;

const SKRIP = ['assets/js/pkl-cache.js', 'assets/js/pkl-data.js', 'assets/js/pkl-saring.js', 'assets/js/pkl-walas.js', 'assets/js/pkl-kepala.js'].concat(H.PDF_LIB, ['assets/js/pkl-progres.js']);
const URL_PROGRES = 'https://situs.uji/PKL/pembimbing/progres/';
const buka = (db, pengguna, query) => bukaHalaman({ file: 'PKL/pembimbing/progres/index.html', url: URL_PROGRES + (query || ''), pengguna, db, skrip: SKRIP });
const ubah = (w, el, nilai) => { el.value = nilai; el.dispatchEvent(new w.Event('change', { bubbles: true })); };
const nama = (d) => [...d.querySelectorAll('#tabel-progres tbody tr td strong')].map((x) => x.textContent);
const baris = (d, n) => [...d.querySelectorAll('#tabel-progres tbody tr')].find((r) => r.querySelector('td strong').textContent === n);
const sel = (r) => [...r.querySelectorAll('td')].map((x) => x.textContent.trim());
const kepala = (d) => [...d.querySelectorAll('#tabel-progres thead th')].map((x) => x.textContent);
const pb = (db, id) => db.profil.find((p) => p.id === id);
const siap = (d) => tunggu(() => d.getElementById('isi-halaman').hidden === false, 4000);
const kunjunganBaru = { tanggal: '2026-12-10', jenis: 'monitoring', kehadiran: 'hadir', sikap: 3, kesesuaian: 3, catatan: '', tindak_lanjut: '' };

(async () => {
  /* ---------- pembimbing biasa g1 (bukan wali kelas): s1, s2, s3 ---------- */
  let db = buatDb();
  let { w, d, galat } = await buka(db, pb(db, 'g1'));
  cek('progres selesai memuat', await siap(d));
  cek('judul "Progres PKL" (bukan wali kelas)', d.getElementById('judul').textContent === 'Progres PKL', d.getElementById('judul').textContent);
  cek('pembimbing biasa hanya melihat 3 murid bimbingannya', nama(d).sort().join(',') === 'Andi,Citra,Dewi', nama(d).join(','));
  cek('murid pembimbing lain tidak ada sama sekali', !/Eko|Fani/.test(d.getElementById('tabel-progres').textContent));
  cek('kolom: identitas + tiga tahap saja', kepala(d).join('|') === 'Nama|Kelas|Pembimbing|Tempat PKL|Penerjunan|Monitoring|Penarikan', kepala(d).join('|'));
  cek('tidak ada kontrol yang bisa diubah', d.querySelectorAll('#tabel-progres select, #tabel-progres input, #tabel-progres textarea, #tabel-progres button').length === 0);
  const andi = sel(baris(d, 'Andi'));
  cek('Andi: penerjunan bertanggal, monitoring 1 dari 8 + terakhir, penarikan belum', andi[4] === '23/11/2026' && andi[5] === '1 dari 8 · terakhir 10/12/2026' && andi[6] === 'Belum', andi.join(' | '));
  const dewi = sel(baris(d, 'Dewi'));
  cek('Dewi (tanpa kunjungan): semua tahap "Belum"', dewi[4] === 'Belum' && /^Belum/.test(dewi[5]) && dewi[6] === 'Belum', dewi.join(' | '));
  cek('pilihan pembimbing disembunyikan bila hanya satu pembimbing', d.getElementById('f-pembimbing-wadah').hidden === true);
  cek('tidak ada pilihan "Tampilkan"/scope lagi (tampilan sudah dipisah)', !d.getElementById('f-scope'));
  cek('keterangan hitung tahap', /Menampilkan 3 dari 3 murid · 1 belum diterjunkan · 2 sedang monitoring · 0 sudah ditarik/.test(d.getElementById('ringkas').textContent), d.getElementById('ringkas').textContent);
  cek('petunjuk tidak menyebut wali kelas', !/wali kelas/i.test(d.getElementById('petunjuk').textContent), d.getElementById('petunjuk').textContent);
  cek('sidebar: tidak ada grup Wali kelas, label peran biasa', !d.querySelector('.rel__grup--walas') && /^Pembimbing PKL$/.test(d.querySelector('.rel__peran').textContent));
  ubah(w, d.getElementById('f-tahap'), 'belum');
  cek('saring tahap "Belum diterjunkan"', nama(d).join(',') === 'Dewi', nama(d).join(','));
  ubah(w, d.getElementById('f-tahap'), '');
  ubah(w, d.getElementById('f-kelas'), 'XII RPL 1');
  cek('saring kelas', nama(d).join(',') === 'Andi', nama(d).join(','));
  d.getElementById('f-reset').click();
  cek('Atur ulang memulihkan 3 baris', nama(d).length === 3 && d.getElementById('f-reset').disabled === true);
  cek('menu Progres PKL tidak ada lagi (sudah di Tabel monitoring); pembimbing biasa tidak punya Progres kelas', ![...d.querySelectorAll('#rel .rel__item')].some((x) => /Progres/.test(x.textContent)));
  cek('tidak ada galat JavaScript (pembimbing biasa)', galat.length === 0, galat.join(' || '));

  /* ---------- sekali muat: tidak meminta Supabase berulang ---------- */
  cek('progres_pkl diminta tepat 1 kali saat halaman dibuka', db._rpc.progres_pkl === 1, db._rpc.progres_pkl);
  cek('penetapan wali kelas diminta tepat 1 kali (panel dan halaman berbagi satu permintaan)', db._from.walas_kelas === 1, db._from.walas_kelas);
  await w.PKLData.progresPkl(); await w.PKLData.progresPkl(); await w.PKLData.kelasWalasSaya();
  cek('memanggil lagi memakai cache: tidak ada permintaan baru', db._rpc.progres_pkl === 1 && db._from.walas_kelas === 1, db._rpc.progres_pkl + '/' + db._from.walas_kelas);
  cek('tertulis "Diperbarui HH.MM"', await tunggu(() => /Diperbarui \d{2}[.:]\d{2}/.test(d.getElementById('diperbarui').textContent), 2000), d.getElementById('diperbarui').textContent);
  cek('cache tersimpan di sessionStorage per akun', [...Array(w.sessionStorage.length).keys()].map((i) => w.sessionStorage.key(i)).some((k) => /^pkl-cache:g1:progres$/.test(k)));
  d.getElementById('f-muat').click();
  cek('tombol "Muat ulang" memaksa permintaan baru (2 kali)', await tunggu(() => db._rpc.progres_pkl === 2 && d.getElementById('f-muat').disabled === false, 3000), db._rpc.progres_pkl);
  cek('setelah muat ulang pilihan kelas tidak ganda', [...d.getElementById('f-kelas').options].length === 1 + 3, [...d.getElementById('f-kelas').options].map((o) => o.textContent).join('|'));
  await w.PKLData.simpanKunjungan('s3', kunjunganBaru, null);
  await w.PKLData.progresPkl();
  cek('mencatat kunjungan membuang cache progres: permintaan berikutnya mengambil data baru', db._rpc.progres_pkl === 3, db._rpc.progres_pkl);
  w.PKLCache.hapusSemua();
  cek('PKLCache.hapusSemua() (dipakai saat keluar) membersihkan sessionStorage', [...Array(w.sessionStorage.length).keys()].every((i) => !/^pkl-cache:/.test(w.sessionStorage.key(i))));

  /* ---------- g2 juga wali kelas XII RPL 1 (kelas Andi, murid g1) ---------- */
  db = buatDb();
  db.walas_kelas.push({ kelas: 'XII RPL 1', wali_id: 'g2' });
  ({ w, d, galat } = await buka(db, pb(db, 'g2')));
  await siap(d);
  cek('tampilan bimbingan: judul "Progres bimbingan" karena juga wali kelas', d.getElementById('judul').textContent === 'Progres bimbingan', d.getElementById('judul').textContent);
  cek('tampilan bimbingan: hanya murid bimbingan sendiri (Eko, Fani), bukan murid kelas', nama(d).sort().join(',') === 'Eko,Fani', nama(d).join(','));
  cek('tampilan bimbingan menunjuk ke menu Wali kelas', /menu Wali kelas/.test(d.getElementById('petunjuk').textContent), d.getElementById('petunjuk').textContent);
  cek('sidebar: grup "Wali kelas" tersendiri muncul', await tunggu(() => !!d.querySelector('.rel__grup--walas'), 3000));
  const grup = d.querySelector('.rel__grup--walas');
  const itemWalas = d.querySelector('a.rel__item--walas');
  cek('grup bernama "Wali kelas" dan berisi satu item "Progres kelas" ke tampilan wali kelas', /Wali kelas/.test(grup.textContent) && !!itemWalas && /Progres kelas/.test(itemWalas.textContent) && itemWalas.getAttribute('href') === '/PKL/pembimbing/progres/?sebagai=walas', itemWalas && itemWalas.getAttribute('href'));
  cek('menu bimbingan dan menu wali kelas terpisah (beda grup)', d.querySelectorAll('#rel .rel__grup').length === 2 && itemWalas.previousElementSibling === grup);
  cek('label peran dan judul panel menandai wali kelas', /Wali kelas/.test(d.querySelector('.rel__peran').textContent) && /Wali Kelas/.test(d.querySelector('.rel__sub').textContent) && /Wali Kelas/.test(d.querySelector('.panel__bar-judul').textContent), d.querySelector('.rel__peran').textContent);
  cek('tidak ada galat JavaScript (tampilan bimbingan wali kelas)', galat.length === 0, galat.join(' || '));

  /* tampilan wali kelas */
  ({ w, d, galat } = await buka(db, pb(db, 'g2'), '?sebagai=walas'));
  await siap(d);
  cek('tampilan wali kelas: judul "Progres kelas"', d.getElementById('judul').textContent === 'Progres kelas', d.getElementById('judul').textContent);
  cek('tampilan wali kelas: hanya murid kelas yang diwalasi (Andi)', nama(d).join(',') === 'Andi', nama(d).join(','));
  cek('tampilan wali kelas: petunjuk menyebut kelasnya', /XII RPL 1/.test(d.getElementById('petunjuk').textContent), d.getElementById('petunjuk').textContent);
  cek('tampilan wali kelas: kolom tetap hanya identitas + tiga tahap', kepala(d).join('|') === 'Nama|Kelas|Pembimbing|Tempat PKL|Penerjunan|Monitoring|Penarikan', kepala(d).join('|'));
  cek('tampilan wali kelas: pembimbing murid itu terlihat (Sumirah)', sel(baris(d, 'Andi')).includes('Sumirah, S.Pd.'));
  const andiWali = sel(baris(d, 'Andi'));
  cek('wali kelas melihat tiga tahap Andi', andiWali.includes('23/11/2026') && andiWali.includes('1 dari 8 · terakhir 10/12/2026'), andiWali.join(' | '));
  cek('item sidebar "Progres kelas" aktif, "Progres PKL" tidak', await tunggu(() => { const a = d.querySelector('.rel__item--aktif'); return a && /Progres kelas/.test(a.textContent); }, 3000), d.querySelector('.rel__item--aktif') && d.querySelector('.rel__item--aktif').textContent);
  cek('judul dokumen mengikuti tampilan', /Progres kelas/.test(d.title), d.title);
  const mentah = await w.PKLData.progresPkl();
  const larang = ['catatan', 'sikap', 'kesesuaian', 'kehadiran', 'tindak_lanjut', 'kendala', 'bpjs', 'mou', 'ba', 'status_pkl', 'buku_jurnal', 'bukti_path', 'nis', 'kejadian'];
  const kunciAda = new Set(mentah.flatMap((r) => Object.keys(r)));
  cek('data yang diterima wali kelas tidak memuat catatan, sikap, kehadiran, kontrol, atau NIS', larang.every((k) => !kunciAda.has(k)), [...kunciAda].filter((k) => larang.includes(k)).join(','));
  cek('tidak ada galat JavaScript (tampilan wali kelas)', galat.length === 0, galat.join(' || '));

  /* dibuka dari beranda: kelas langsung terpilih */
  ({ w, d, galat } = await buka(db, pb(db, 'g2'), '?sebagai=walas&kelas=XII%20RPL%201'));
  await siap(d);
  cek('?kelas= memilih kelas itu dan hanya murid kelas tersebut tampil', d.getElementById('f-kelas').value === 'XII RPL 1' && nama(d).join(',') === 'Andi', nama(d).join(',') + ' / ' + d.getElementById('f-kelas').value);
  cek('tombol "Atur ulang (1)" menyala', d.getElementById('f-reset').disabled === false && /Atur ulang \(1\)/.test(d.getElementById('f-reset').textContent), d.getElementById('f-reset').textContent);
  ({ w, d, galat } = await buka(db, pb(db, 'g2'), '?sebagai=walas&kelas=XII%20DKV%201'));
  await siap(d);
  cek('?kelas= kelas yang bukan milik wali kelas diabaikan dan murid itu tidak terlihat', d.getElementById('f-kelas').value === '' && !/Dewi/.test(d.getElementById('tabel-progres').textContent), nama(d).join(','));

  /* pembimbing biasa membuka ?sebagai=walas: jatuh ke tampilan bimbingan */
  db = buatDb();
  ({ w, d, galat } = await buka(db, pb(db, 'g1'), '?sebagai=walas'));
  await siap(d);
  cek('bukan wali kelas membuka ?sebagai=walas: tetap tampilan bimbingan (murid sendiri)', d.getElementById('judul').textContent === 'Progres PKL' && nama(d).sort().join(',') === 'Andi,Citra,Dewi', d.getElementById('judul').textContent + ' / ' + nama(d).join(','));

  /* nama kelas pada penetapan berbeda spasi/huruf besar-kecil tetap cocok */
  db = buatDb();
  db.walas_kelas.push({ kelas: '  xii  RPL 1 ', wali_id: 'g2' });
  ({ w, d, galat } = await buka(db, pb(db, 'g2'), '?sebagai=walas'));
  await siap(d);
  cek('nama kelas beda spasi dan huruf besar-kecil tetap dicocokkan', nama(d).join(',') === 'Andi', nama(d).join(','));

  /* wali kelas yang kelasnya tidak punya murid cocok: dijelaskan, tidak diam */
  db = buatDb();
  db.profil.push({ id: 'g3', nama: 'Bu Baru', peran: 'pembimbing', nomor_induk: 'baru', prodi: null });
  db.walas_kelas.push({ kelas: 'XII Kelas Hantu', wali_id: 'g3' });
  ({ w, d, galat } = await buka(db, pb(db, 'g3'), '?sebagai=walas'));
  await siap(d);
  cek('kelas wali tanpa murid cocok: pesan menyebut kelasnya dan menjelaskan penyebabnya', d.getElementById('kosong-awal').hidden === false && /Kelas Hantu/.test(d.getElementById('kosong-awal-teks').textContent) && /nama kelas sama/.test(d.getElementById('kosong-awal-teks').textContent), d.getElementById('kosong-awal-teks').textContent);
  cek('kelas wali tanpa murid: judul tetap "Progres kelas"', d.getElementById('judul').textContent === 'Progres kelas');
  cek('sidebar tetap menandai wali kelas walau tanpa murid', await tunggu(() => !!d.querySelector('.rel__grup--walas'), 3000));

  /* pembimbing tanpa murid dan bukan wali kelas */
  db = buatDb();
  db.profil.push({ id: 'g4', nama: 'Bu Kosong', peran: 'pembimbing', nomor_induk: 'kosong', prodi: null });
  ({ w, d, galat } = await buka(db, pb(db, 'g4')));
  await siap(d);
  cek('tanpa murid dan bukan wali kelas: pesan "Belum ada murid"', d.getElementById('kosong-awal').hidden === false && d.getElementById('saring-area').hidden === true && d.getElementById('tabel-bungkus').hidden === true);

  /* ---------- admin: semua murid, hanya lihat ---------- */
  db = buatDb();
  db.walas_kelas.push({ kelas: 'XII RPL 1', wali_id: 'g2' });
  ({ w, d, galat } = await buka(db, pb(db, 'a1')));
  cek('admin: progres memuat', await siap(d));
  cek('admin melihat semua 5 murid', nama(d).length === 5, nama(d).join(','));
  cek('admin: judul "Progres PKL" dan pilihan pembimbing tampil', d.getElementById('judul').textContent === 'Progres PKL' && d.getElementById('f-pembimbing-wadah').hidden === false);
  cek('admin: petunjuk menyebut menu Wali kelas', /menu Wali kelas/.test(d.getElementById('petunjuk').textContent), d.getElementById('petunjuk').textContent);
  cek('admin: tidak meminta penetapan wali kelas (bukan fitur admin)', !(db._from || {}).walas_kelas, JSON.stringify(db._from));
  cek('admin: sidebar tanpa grup Wali kelas pembimbing', !d.querySelector('.rel__grup--walas'));
  ubah(w, d.getElementById('f-pembimbing'), 'g2');
  cek('admin: saring per pembimbing', nama(d).sort().join(',') === 'Eko,Fani', nama(d).join(','));
  cek('tidak ada galat JavaScript (admin)', galat.length === 0, galat.join(' || '));

  /* ---------- Unduh PDF ---------- */
  const teksPdf = () => H.semuaTeksPdf(w._pdf.doc);
  const sudah = (t, ...k) => k.every((x) => t.includes(x));
  db = buatDb();
  ({ w, d, galat } = await buka(db, pb(db, 'g1')));
  await siap(d);
  H.tangkapPdf(w);
  cek('Progres: tombol Unduh PDF tampil setelah data siap', d.getElementById('pdf-halaman').hidden === false);
  d.getElementById('pdf-halaman').click();
  cek('Progres bimbingan: PDF bernama progres-bimbingan', await tunggu(() => !!w._pdf, 10000) && /_progres-bimbingan_2026-12-(19|20)\.pdf$/.test(w._pdf.nama) && w._pdf.kepala === '%PDF-', w._pdf && w._pdf.nama);
  let tp = teksPdf();
  cek('Progres bimbingan: judul, pembimbing, 3 murid, tiga tahap dari database', sudah(tp, 'Progres PKL Murid Bimbingan', 'Andi', 'Citra', 'Dewi') && !tp.includes('Eko') && tp.some((x) => /Pembimbing: Sumirah/.test(x)) && tp.some((x) => /1 dari 8 · terakhir 10\/12\/2026/.test(x)) && tp.includes('Belum diterjunkan'), tp.slice(0, 10).join('|'));
  cek('Progres bimbingan: pengesahan memuat nama pembimbing', sudah(tp, 'Pembimbing PKL', 'Sumirah, S.Pd.'));
  /* mengikuti penyaring kelas */
  await tunggu(() => d.getElementById('pdf-halaman').disabled === false, 3000);
  H.tangkapPdf(w);
  ubah(w, d.getElementById('f-kelas'), 'XII RPL 1');
  d.getElementById('pdf-halaman').click();
  await tunggu(() => !!w._pdf, 10000);
  tp = teksPdf();
  cek('Progres: PDF mengikuti penyaring kelas (hanya Andi) dan mencetak penyaringnya', sudah(tp, 'Andi') && !tp.includes('Citra') && !tp.includes('Dewi') && tp.some((x) => /Penyaring: kelas XII RPL 1/.test(x)) && tp.some((x) => /Menampilkan 1 dari 3 murid/.test(x)), tp.filter((x) => /Penyaring|Menampilkan/.test(x)).join('|'));
  /* tampilan wali kelas */
  db = buatDb();
  db.walas_kelas.push({ kelas: 'XII RPL 1', wali_id: 'g2' });
  ({ w, d, galat } = await buka(db, pb(db, 'g2'), '?sebagai=walas'));
  await siap(d);
  H.tangkapPdf(w);
  d.getElementById('pdf-halaman').click();
  await tunggu(() => !!w._pdf, 10000);
  tp = teksPdf();
  cek('Progres kelas: PDF bernama progres-kelas, memuat kelas yang diwalasi dan murid kelas itu saja', /_progres-kelas_/.test(w._pdf.nama) && sudah(tp, 'Progres PKL Kelas yang Diwalasi', 'Andi') && !tp.includes('Eko') && tp.some((x) => /Wali kelas: XII RPL 1/.test(x)), w._pdf.nama + ' ' + tp.slice(0, 10).join('|'));
  /* admin */
  db = buatDb();
  ({ w, d, galat } = await buka(db, pb(db, 'a1')));
  await siap(d);
  H.tangkapPdf(w);
  d.getElementById('pdf-halaman').click();
  await tunggu(() => !!w._pdf, 10000);
  tp = teksPdf();
  cek('Progres admin: PDF progres-semua memuat 5 murid dan pengesahan bawaan', /_progres-semua_/.test(w._pdf.nama) && sudah(tp, 'Progres PKL Seluruh Murid', 'Andi', 'Citra', 'Dewi', 'Eko', 'Fani', 'Humas / Penyusun laporan'));
  /* pembimbing tanpa murid: tombol tidak ada */
  db = buatDb();
  db.profil.push({ id: 'g9', nama: 'Bu Kosong', peran: 'pembimbing', nomor_induk: 'kosong', prodi: null });
  ({ w, d, galat } = await buka(db, pb(db, 'g9')));
  await siap(d);
  cek('tanpa murid: tombol Unduh PDF disembunyikan', d.getElementById('pdf-halaman').hidden === true);

  /* ---------- gagal memuat ulang: data lama tetap tampil ---------- */
  db = buatDb();
  ({ w, d, galat } = await buka(db, pb(db, 'g1')));
  await siap(d);
  db._progresGagal = true;
  d.getElementById('f-muat').click();
  cek('muat ulang gagal: pesan tampil dan data sebelumnya tetap ada', await tunggu(() => d.getElementById('galat').hidden === false && /Data belum bisa dimuat ulang/.test(d.getElementById('galat').textContent), 3000) && nama(d).length === 3, d.getElementById('galat').textContent);
  cek('muat ulang gagal: tombol aktif kembali', d.getElementById('f-muat').disabled === false && d.getElementById('f-muat').textContent === 'Muat ulang');

  /* ---------- migrasi belum dijalankan ---------- */
  db = buatDb();
  db._progresGagal = true;
  ({ w, d, galat } = await buka(db, pb(db, 'g1')));
  cek('fungsi belum ada: pesan menyebut migrasi-walas.sql, kilau petunjuk berhenti', await tunggu(() => /migrasi-walas\.sql/.test(d.getElementById('galat').textContent) && d.getElementById('petunjuk').textContent === '', 3000), d.getElementById('galat').textContent);
  await tunda(10);

  console.log(hasil.join('\n'));
  console.log('Lolos: ' + hasil.filter((x) => x.startsWith('LOLOS')).length + ' / ' + hasil.length);
  process.exit(hasil.some((x) => x.startsWith('GAGAL')) ? 1 : 0);
})().catch((e) => { console.log(hasil.join('\n')); console.log('GALAT HARNESS:', e && e.stack); process.exit(1); });
