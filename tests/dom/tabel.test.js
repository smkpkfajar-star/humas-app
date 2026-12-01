const H = require('./harness.js');
const { cek, tunggu, tunda, buatDb, bukaHalaman, hasil } = H;

const SKRIP = ['assets/js/pkl-cache.js', 'assets/js/pkl-data.js', 'assets/js/pkl-kontrol.js', 'assets/js/pkl-saring.js', 'assets/js/pkl-kepala.js', 'assets/js/pkl-tabel.js'];
const URL_TABEL = 'https://situs.uji/PKL/pembimbing/tabel/';
const buka = (db, pengguna) => bukaHalaman({ file: 'PKL/pembimbing/tabel/index.html', url: URL_TABEL, pengguna, db, skrip: SKRIP });
const ubah = (w, el, nilai) => { el.value = nilai; el.dispatchEvent(new w.Event('change', { bubbles: true })); };
const ketikCari = (w, d, nilai) => { const c = d.getElementById('cari'); c.value = nilai; c.dispatchEvent(new w.Event('input', { bubbles: true })); };
const nama = (d) => [...d.querySelectorAll('#tabel-kontrol tbody tr td strong')].map((x) => x.textContent);
const baris = (d, n) => [...d.querySelectorAll('#tabel-kontrol tbody tr')].find((r) => r.querySelector('td strong').textContent === n);
const kontrol = (el) => el.querySelectorAll('select, input, textarea');
const opsi = (sel) => [...sel.options].map((o) => o.textContent);

(async () => {
  /* ---------- pembimbing g1 (Sumirah): s1, s2, s3 miliknya; s4, s5 milik g2 ---------- */
  let db = buatDb();
  const guru = db.profil.find((p) => p.id === 'g1');
  let { w, d, galat } = await buka(db, guru);
  cek('tabel selesai memuat', await tunggu(() => d.getElementById('isi-halaman').hidden === false, 4000));
  cek('pembimbing HANYA melihat murid bimbingannya (3 dari 5)', nama(d).join(',') === 'Andi,Citra,Dewi' || nama(d).length === 3, nama(d).join(','));
  cek('murid pembimbing lain (Eko, Fani) tidak ada sama sekali di halaman', !/Eko|Fani|Pak Budi|Bengkel Z/.test(d.getElementById('tabel-kontrol').textContent));
  cek('keterangan jumlah: dari murid bimbingan Anda', /3 dari 3 murid bimbingan Anda/.test(d.getElementById('ringkas').textContent), d.getElementById('ringkas').textContent);
  cek('15 kepala kolom', d.querySelectorAll('#tabel-kontrol thead th').length === 15);

  const andi = baris(d, 'Andi');
  cek('setiap baris punya 10 sel yang bisa diubah', [...d.querySelectorAll('#tabel-kontrol tbody tr')].every((r) => kontrol(r).length === 10));
  cek('kolom BPJS (milik panitia) hanya teks', !kontrol(andi.querySelectorAll('td')[12]).length && /Terdaftar/.test(andi.querySelectorAll('td')[12].textContent));
  cek('kolom nama, kelas, pembimbing, tempat hanya teks', [0, 1, 2, 3].every((i) => !kontrol(andi.querySelectorAll('td')[i]).length));

  /* penyaring: bentuk dan isi */
  cek('pilihan kelas berisi kelas murid sendiri saja', opsi(d.getElementById('f-kelas')).join('|') === 'Semua kelas|XII DKV 1|XII RPL 1|XII RPL 2' || (opsi(d.getElementById('f-kelas')).length === 4 && !opsi(d.getElementById('f-kelas')).some((x) => /TKR/.test(x))), opsi(d.getElementById('f-kelas')).join('|'));
  cek('pilihan status berisi semua status + "Belum diisi"', opsi(d.getElementById('f-status')).length === 1 + 7 + 1 && opsi(d.getElementById('f-status')).includes('Belum diisi'));
  cek('pilihan perlu ditindak berisi 4 pilihan', opsi(d.getElementById('f-tindak')).length === 5);
  cek('pilihan pembimbing disembunyikan untuk pembimbing', d.getElementById('f-pembimbing-wadah').hidden === true);
  cek('tombol Atur ulang nonaktif saat tanpa penyaring', d.getElementById('f-reset').disabled === true);

  ubah(w, d.getElementById('f-kelas'), 'XII RPL 1');
  cek('saring kelas', nama(d).join(',') === 'Andi' && !d.getElementById('f-reset').disabled, nama(d).join(','));
  ubah(w, d.getElementById('f-kelas'), '');
  ubah(w, d.getElementById('f-status'), '__kosong');
  cek('saring status "Belum diisi"', nama(d).join(',') === 'Citra', nama(d).join(','));
  ubah(w, d.getElementById('f-status'), '');
  ubah(w, d.getElementById('f-tindak'), 'kendala');
  cek('saring "kendala belum ditindaklanjuti"', nama(d).join(',') === 'Citra', nama(d).join(','));
  ubah(w, d.getElementById('f-tindak'), 'bpjs');
  cek('saring "BPJS belum terdaftar"', nama(d).join(',') === 'Citra', nama(d).join(','));
  ubah(w, d.getElementById('f-tindak'), 'belum-lengkap');
  cek('saring "data kontrol belum lengkap" memuat Citra dan Dewi', nama(d).includes('Citra') && nama(d).includes('Dewi') && !nama(d).includes('Andi'), nama(d).join(','));
  ketikCari(w, d, 'zzz');
  cek('gabungan syarat tanpa hasil: pesan kosong tampil, tabel disembunyikan', d.getElementById('kosong').hidden === false && d.getElementById('tabel-bungkus').hidden === true);
  cek('pesan "belum ada murid" TIDAK tampil saat hanya penyaring yang kosong', d.getElementById('kosong-awal').hidden === true);
  d.getElementById('f-reset').click();
  cek('Atur ulang mengosongkan semua penyaring dan memulihkan 3 baris', nama(d).length === 3 && ['cari', 'f-kelas', 'f-status', 'f-tindak'].every((id) => d.getElementById(id).value === '') && d.getElementById('f-reset').disabled === true);

  /* mengedit */
  const selJurnal = andi.querySelector('select[aria-label^="Buku jurnal"]');
  const andiBaru = baris(d, 'Andi').querySelector('select[aria-label^="Buku jurnal"]');
  ubah(w, andiBaru, 'Belum');
  cek('mengubah sel sendiri tersimpan ke database', await tunggu(() => db.siswa.find((s) => s.id === 's1').buku_jurnal === 'Belum'));
  cek('sel diberi tanda tersimpan dan ada kabar', await tunggu(() => andiBaru.classList.contains('sel--ok') && /Tersimpan/.test(d.getElementById('kabar').textContent)), d.getElementById('kabar').textContent);
  void selJurnal;

  const tgl = baris(d, 'Andi').querySelector('input[type=date]');
  ubah(w, tgl, '2026-11-23');
  cek('tanggal sah tersimpan', await tunggu(() => db.siswa.find((s) => s.id === 's1').tgl_ambil_jurnal === '2026-11-23'));

  const kendala = baris(d, 'Andi').querySelector('textarea');
  ubah(w, kendala, 'x'.repeat(2001));
  await tunda(60);
  cek('teks melebihi batas ditolak sebelum dikirim, dengan pesan', db.siswa.find((s) => s.id === 's1').kendala === null && /maksimal 2000/.test(d.getElementById('galat').textContent), d.getElementById('galat').textContent);
  cek('sel yang ditolak kembali ke nilai semula dan bertanda galat', kendala.value === '' && kendala.classList.contains('sel--galat'), kendala.value.length);
  ubah(w, kendala, '  Jarak jauh  ');
  cek('teks dipangkas lalu disimpan', await tunggu(() => db.siswa.find((s) => s.id === 's1').kendala === 'Jarak jauh'));
  ubah(w, andiBaru, '');
  cek('mengosongkan sel menyimpan null', await tunggu(() => db.siswa.find((s) => s.id === 's1').buku_jurnal === null));

  /* upaya melewati halaman: klien palsu menerapkan RLS seperti server (update murid milik g2 oleh g1) */
  const hasilCoba = await w.PKLData.simpanKontrol('s4', { buku_jurnal: 'Belum' }).then(() => 'berhasil', (e) => e.message);
  cek('RLS: pembimbing tidak bisa mengubah murid pembimbing lain walau memanggil langsung', hasilCoba !== 'berhasil' && db.siswa.find((s) => s.id === 's4').buku_jurnal === 'Sudah', hasilCoba);
  const data = await w.PKLData.tabelKontrol();
  cek('fungsi tabelKontrol untuk pembimbing tidak pernah mengembalikan murid orang lain', data.length === 3 && data.every((b) => b.pembimbing_id === 'g1'), data.map((b) => b.nama).join(','));

  ketikCari(w, d, '<img src=x onerror=1>');
  cek('masukan pencarian tidak pernah menjadi HTML', !d.querySelector('#tabel-kontrol img'));
  cek('menu Tabel kontrol ada di sidebar', !!d.querySelector('#rel .rel__item[href="/PKL/pembimbing/tabel/"]'));
  cek('tidak ada galat JavaScript (pembimbing)', galat.length === 0, galat.join(' || '));

  /* ---------- pembimbing tanpa murid ---------- */
  db = buatDb();
  db.profil.push({ id: 'g3', nama: 'Bu Baru', peran: 'pembimbing', nomor_induk: 'baru', prodi: null });
  ({ w, d, galat } = await buka(db, db.profil.find((p) => p.id === 'g3')));
  await tunggu(() => d.getElementById('isi-halaman').hidden === false, 4000);
  cek('pembimbing tanpa murid: pesan "Belum ada murid", tanpa penyaring dan tabel', d.getElementById('kosong-awal').hidden === false && d.getElementById('saring-area').hidden === true && d.getElementById('tabel-bungkus').hidden === true);

  /* ---------- sekali muat + tombol Muat ulang ---------- */
  db = buatDb();
  ({ w, d, galat } = await buka(db, db.profil.find((p) => p.id === 'g1')));
  await tunggu(() => d.getElementById('isi-halaman').hidden === false, 4000);
  cek('tabel_kontrol diminta tepat 1 kali saat halaman dibuka', db._rpc.tabel_kontrol === 1, db._rpc.tabel_kontrol);
  await w.PKLData.tabelKontrol(); await w.PKLData.tabelKontrol();
  cek('dipanggil lagi: memakai cache, tidak ada permintaan baru', db._rpc.tabel_kontrol === 1, db._rpc.tabel_kontrol);
  cek('tertulis "Diperbarui HH.MM"', await tunggu(() => /Diperbarui \d{2}[.:]\d{2}/.test(d.getElementById('diperbarui').textContent), 2000), d.getElementById('diperbarui').textContent);
  const jumlahKelas = d.getElementById('f-kelas').options.length;
  d.getElementById('f-muat').click();
  cek('"Muat ulang" memaksa permintaan baru (2 kali) dan tombol aktif kembali', await tunggu(() => db._rpc.tabel_kontrol === 2 && d.getElementById('f-muat').disabled === false, 3000), db._rpc.tabel_kontrol);
  cek('setelah muat ulang pilihan penyaring tidak ganda', d.getElementById('f-kelas').options.length === jumlahKelas && d.getElementById('f-status').options.length === 1 + 7 + 1, d.getElementById('f-kelas').options.length + ' / ' + jumlahKelas);
  cek('setelah muat ulang semua murid bimbingan tetap tampil', d.querySelectorAll('#tabel-kontrol tbody tr').length === 3);
  ubah(w, baris(d, 'Andi').querySelector('select[aria-label^="Buku jurnal"]'), 'Belum');
  await tunggu(() => db.siswa.find((s) => s.id === 's1').buku_jurnal === 'Belum');
  await w.PKLData.tabelKontrol();
  cek('menyimpan sel membuang cache tabel: permintaan berikutnya mengambil data baru', db._rpc.tabel_kontrol === 3, db._rpc.tabel_kontrol);
  const mulaiTunggu = Date.now();
  db._rpc.tabel_kontrol = 0;
  await w.PKLData.tabelKontrol();
  cek('setelah itu dipakai ulang dari cache lagi', db._rpc.tabel_kontrol === 0 && Date.now() - mulaiTunggu < 2000, db._rpc.tabel_kontrol);
  cek('tidak ada galat JavaScript (muat ulang)', galat.length === 0, galat.join(' || '));

  /* ---------- teks dari database tidak dijalankan sebagai HTML ---------- */
  db = buatDb();
  db.siswa.find((s) => s.id === 's3').nama = '<b id="xss">Dewi</b>';
  db.siswa.find((s) => s.id === 's3').kendala = '<img src=x onerror=alert(1)>';
  ({ w, d, galat } = await buka(db, db.profil.find((p) => p.id === 'g1')));
  await tunggu(() => d.getElementById('isi-halaman').hidden === false, 4000);
  cek('nama berisi HTML hanya tampil sebagai teks', !d.getElementById('xss') && /<b id="xss">/.test(d.getElementById('tabel-kontrol').textContent));
  cek('kendala berisi HTML hanya menjadi isi kolom teks', !d.querySelector('#tabel-kontrol img') && /<img src=x/.test(baris(d, '<b id="xss">Dewi</b>').querySelector('textarea').value));

  /* ---------- admin: semua murid, hanya lihat ---------- */
  db = buatDb();
  ({ w, d, galat } = await buka(db, db.profil.find((p) => p.id === 'a1')));
  cek('admin: tabel memuat', await tunggu(() => d.getElementById('isi-halaman').hidden === false, 4000));
  cek('admin melihat semua 5 murid', nama(d).length === 5, nama(d).join(','));
  cek('admin: keterangan jumlah tanpa kata "bimbingan Anda"', /5 dari 5 murid\./.test(d.getElementById('ringkas').textContent), d.getElementById('ringkas').textContent);
  cek('admin: TIDAK ada satu pun sel yang bisa diubah', kontrol(d.getElementById('tabel-kontrol')).length === 0);
  cek('admin: petunjuk menyebut hanya untuk dilihat', /hanya untuk dilihat/.test(d.getElementById('petunjuk').textContent));
  cek('admin: ada penyaring pembimbing dengan 2 pembimbing', d.getElementById('f-pembimbing-wadah').hidden === false && opsi(d.getElementById('f-pembimbing')).length === 3, opsi(d.getElementById('f-pembimbing')).join('|'));
  ubah(w, d.getElementById('f-pembimbing'), 'g2');
  cek('admin: saring pembimbing menampilkan murid pembimbing itu saja', nama(d).join(',') === 'Eko,Fani' || (nama(d).length === 2 && nama(d).includes('Eko')), nama(d).join(','));
  cek('admin: pilihan kelas berisi semua kelas (5)', opsi(d.getElementById('f-kelas')).length === 6, opsi(d.getElementById('f-kelas')).join('|'));
  cek('admin: menu Tabel kontrol ada di sidebar admin', !!d.querySelector('#rel .rel__item[href="/PKL/pembimbing/tabel/"]'));
  cek('tidak ada galat JavaScript (admin)', galat.length === 0, galat.join(' || '));

  /* ---------- migrasi belum dijalankan ---------- */
  db = buatDb();
  ({ w, d, galat } = await buka(db, db.profil.find((p) => p.id === 'g1')));
  await tunggu(() => d.getElementById('isi-halaman').hidden === false, 4000);
  w.PKLAuth.klien().rpc = async () => ({ data: null, error: { message: 'Could not find the function public.tabel_kontrol in the schema cache' } });
  const pesan = await w.PKLData.tabelKontrol({ segar: true }).then(() => '', (e) => e.message);
  cek('fungsi belum ada: pesan menyebut migrasi-tabel.sql', /migrasi-tabel\.sql/.test(pesan), pesan);

  console.log(hasil.join('\n'));
  console.log('Lolos: ' + hasil.filter((x) => x.startsWith('LOLOS')).length + ' / ' + hasil.length);
  process.exit(hasil.some((x) => x.startsWith('GAGAL')) ? 1 : 0);
})().catch((e) => { console.log(hasil.join('\n')); console.log('GALAT HARNESS:', e && e.stack); process.exit(1); });
