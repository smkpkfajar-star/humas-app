const H = require('./harness.js');
const { cek, tunggu, tunda, buatDb, bukaHalaman, hasil } = H;

const SKRIP = ['assets/js/pkl-data.js', 'assets/js/pkl-kontrol.js', 'assets/js/pkl-kepala.js', 'assets/js/pkl-tabel.js'];
const URL_TABEL = 'https://situs.uji/PKL/pembimbing/tabel/';
const buka = (db, pengguna) => bukaHalaman({ file: 'PKL/pembimbing/tabel/index.html', url: URL_TABEL, pengguna, db, skrip: SKRIP });
const ubah = (w, el, nilai) => { el.value = nilai; el.dispatchEvent(new w.Event('change', { bubbles: true })); };
const baris = (d, nama) => [...d.querySelectorAll('#tabel-kontrol tbody tr')].find((r) => r.querySelector('td strong').textContent === nama);
const kontrol = (el) => el.querySelectorAll('select, input, textarea');

(async () => {
  /* ---------- pembimbing g1 (Sumirah): s1, s2, s3 miliknya; s4, s5 milik g2 ---------- */
  let db = buatDb();
  const guru = db.profil.find((p) => p.id === 'g1');
  let { w, d, galat } = await buka(db, guru);
  cek('tabel selesai memuat', await tunggu(() => d.getElementById('isi-halaman').hidden === false, 4000));
  cek('semua murid tampil (5), termasuk milik pembimbing lain', d.querySelectorAll('#tabel-kontrol tbody tr').length === 5, d.querySelectorAll('#tabel-kontrol tbody tr').length);
  cek('keterangan jumlah memuat total dan murid saya', /5 dari 5 murid.*3 murid bimbingan Anda/.test(d.getElementById('ringkas').textContent), d.getElementById('ringkas').textContent);
  cek('15 kepala kolom', d.querySelectorAll('#tabel-kontrol thead th').length === 15);

  const andi = baris(d, 'Andi');
  const eko = baris(d, 'Eko');
  cek('baris murid sendiri ditandai', andi.classList.contains('tabel__saya') && /Murid saya/.test(andi.textContent));
  cek('baris murid sendiri punya 10 sel yang bisa diubah', kontrol(andi).length === 10, kontrol(andi).length);
  cek('baris murid pembimbing lain TIDAK punya kontrol sama sekali', eko.querySelectorAll('select, input, textarea, button').length === 0);
  cek('baris murid pembimbing lain tetap menampilkan datanya', /Bengkel Z/.test(eko.textContent) && /Pak Budi/.test(eko.textContent) && /Sudah TTD dan kembali/.test(eko.textContent), eko.textContent);
  cek('kolom BPJS (milik panitia) hanya teks pada baris sendiri', !kontrol(andi.querySelectorAll('td')[12]).length && /Terdaftar/.test(andi.querySelectorAll('td')[12].textContent));
  cek('kolom nama, kelas, pembimbing, tempat hanya teks pada baris sendiri', [0, 1, 2, 3].every((i) => !kontrol(andi.querySelectorAll('td')[i]).length));

  const selJurnal = andi.querySelector('select[aria-label^="Buku jurnal"]');
  ubah(w, selJurnal, 'Belum');
  cek('mengubah sel sendiri tersimpan ke database', await tunggu(() => db.siswa.find((s) => s.id === 's1').buku_jurnal === 'Belum'));
  cek('sel diberi tanda tersimpan dan ada kabar', await tunggu(() => selJurnal.classList.contains('sel--ok') && /Tersimpan/.test(d.getElementById('kabar').textContent)), d.getElementById('kabar').textContent);

  const tgl = andi.querySelector('input[type=date]');
  ubah(w, tgl, '2026-11-23');
  cek('tanggal sah tersimpan', await tunggu(() => db.siswa.find((s) => s.id === 's1').tgl_ambil_jurnal === '2026-11-23'));

  const kendala = andi.querySelector('textarea');
  ubah(w, kendala, 'x'.repeat(2001));
  await tunda(60);
  cek('teks melebihi batas ditolak sebelum dikirim, dengan pesan', db.siswa.find((s) => s.id === 's1').kendala === null && /maksimal 2000/.test(d.getElementById('galat').textContent), d.getElementById('galat').textContent);
  cek('sel yang ditolak kembali ke nilai semula dan bertanda galat', kendala.value === '' && kendala.classList.contains('sel--galat'), kendala.value.length);

  ubah(w, kendala, '  Jarak jauh  ');
  cek('teks dipangkas lalu disimpan', await tunggu(() => db.siswa.find((s) => s.id === 's1').kendala === 'Jarak jauh'));

  ubah(w, selJurnal, '');
  cek('mengosongkan sel menyimpan null', await tunggu(() => db.siswa.find((s) => s.id === 's1').buku_jurnal === null));

  /* upaya melewati halaman: klien palsu menerapkan RLS seperti server (update murid milik g2 oleh g1) */
  const hasilCoba = await w.PKLData.simpanKontrol('s4', { buku_jurnal: 'Belum' }).then(() => 'berhasil', (e) => e.message);
  cek('RLS: pembimbing tidak bisa mengubah murid pembimbing lain walau memanggil langsung', hasilCoba !== 'berhasil' && db.siswa.find((s) => s.id === 's4').buku_jurnal === 'Sudah', hasilCoba);

  /* saring */
  const saring = d.getElementById('saring');
  ubah(w, saring, 'saya');
  cek('"Murid bimbingan saya" menampilkan 3 baris', d.querySelectorAll('#tabel-kontrol tbody tr').length === 3 && /3 dari 5/.test(d.getElementById('ringkas').textContent));
  ubah(w, saring, 'semua');
  const cari = d.getElementById('cari');
  cari.value = 'bengkel';
  cari.dispatchEvent(new w.Event('input', { bubbles: true }));
  cek('pencarian menurut tempat PKL', d.querySelectorAll('#tabel-kontrol tbody tr').length === 1 && !!baris(d, 'Eko'));
  cari.value = 'tidak-ada-zzz';
  cari.dispatchEvent(new w.Event('input', { bubbles: true }));
  cek('tanpa hasil: tabel disembunyikan dan pesan kosong tampil', d.getElementById('tabel-bungkus').hidden === true && d.getElementById('kosong').hidden === false);
  cari.value = '<img src=x onerror=1>';
  cari.dispatchEvent(new w.Event('input', { bubbles: true }));
  cek('masukan pencarian tidak pernah menjadi HTML', !d.querySelector('#tabel-kontrol img'));
  cek('menu Tabel kontrol ada di sidebar', !!d.querySelector('#rel .rel__item[href="/PKL/pembimbing/tabel/"]'));
  cek('tidak ada galat JavaScript (pembimbing)', galat.length === 0, galat.join(' || '));

  /* ---------- teks dari database tidak dijalankan sebagai HTML ---------- */
  db = buatDb();
  db.siswa.find((s) => s.id === 's4').nama = '<b id="xss">Eko</b>';
  db.siswa.find((s) => s.id === 's4').kendala = '<img src=x onerror=alert(1)>';
  ({ w, d, galat } = await buka(db, db.profil.find((p) => p.id === 'g1')));
  await tunggu(() => d.getElementById('isi-halaman').hidden === false, 4000);
  cek('nama dan kendala berisi HTML hanya tampil sebagai teks', !d.getElementById('xss') && !d.querySelector('#tabel-kontrol img') && /<b id="xss">/.test(d.getElementById('tabel-kontrol').textContent));

  /* ---------- admin: hanya lihat ---------- */
  db = buatDb();
  ({ w, d, galat } = await buka(db, db.profil.find((p) => p.id === 'a1')));
  cek('admin: tabel memuat', await tunggu(() => d.getElementById('isi-halaman').hidden === false, 4000));
  cek('admin melihat semua 5 murid', d.querySelectorAll('#tabel-kontrol tbody tr').length === 5);
  cek('admin: TIDAK ada satu pun sel yang bisa diubah', kontrol(d.getElementById('tabel-kontrol')).length === 0);
  cek('admin: petunjuk menyebut hanya untuk dilihat', /hanya untuk dilihat/.test(d.getElementById('petunjuk').textContent));
  cek('admin: pilihan "murid bimbingan saya" disembunyikan', d.getElementById('saring-wadah').hidden === true);
  cek('admin: tidak ada tanda "Murid saya"', !/Murid saya/.test(d.getElementById('tabel-kontrol').textContent));
  cek('admin: menu Tabel kontrol ada di sidebar admin', !!d.querySelector('#rel .rel__item[href="/PKL/pembimbing/tabel/"]'));
  cek('tidak ada galat JavaScript (admin)', galat.length === 0, galat.join(' || '));

  /* ---------- migrasi belum dijalankan ---------- */
  db = buatDb();
  ({ w, d, galat } = await buka(db, db.profil.find((p) => p.id === 'g1')));
  await tunggu(() => d.getElementById('isi-halaman').hidden === false, 4000);
  w.PKLAuth.klien().rpc = async () => ({ data: null, error: { message: 'Could not find the function public.tabel_kontrol in the schema cache' } });
  const pesan = await w.PKLData.tabelKontrol().then(() => '', (e) => e.message);
  cek('fungsi belum ada: pesan menyebut migrasi-tabel.sql', /migrasi-tabel\.sql/.test(pesan), pesan);

  console.log(hasil.join('\n'));
  console.log('Lolos: ' + hasil.filter((x) => x.startsWith('LOLOS')).length + ' / ' + hasil.length);
  process.exit(hasil.some((x) => x.startsWith('GAGAL')) ? 1 : 0);
})().catch((e) => { console.log(hasil.join('\n')); console.log('GALAT HARNESS:', e && e.stack); process.exit(1); });
