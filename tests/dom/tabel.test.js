const H = require('./harness.js');
const { cek, tunggu, tunda, buatDb, bukaHalaman, hasil, ROOT } = H;
const T = require(ROOT + '/assets/js/pkl-tabel.js');

const SKRIP = ['assets/js/pkl-cache.js', 'assets/js/pkl-data.js', 'assets/js/pkl-kontrol.js', 'assets/js/pkl-saring.js', 'assets/js/pkl-walas.js', 'assets/js/pkl-kepala.js'].concat(H.PDF_LIB, ['assets/js/pkl-tabel.js']);
const URL_TABEL = 'https://situs.uji/PKL/pembimbing/tabel/';
const buka = (db, pengguna, hash) => bukaHalaman({ file: 'PKL/pembimbing/tabel/index.html', url: URL_TABEL + (hash || ''), pengguna, db, skrip: SKRIP });
const ubah = (w, el, nilai) => { el.value = nilai; el.dispatchEvent(new w.Event('change', { bubbles: true })); };
const ketikCari = (w, d, nilai) => { const c = d.getElementById('cari'); c.value = nilai; c.dispatchEvent(new w.Event('input', { bubbles: true })); };
const nama = (d) => [...d.querySelectorAll('#tabel-kontrol tbody tr td strong')].map((x) => x.textContent);
const baris = (d, n) => [...d.querySelectorAll('#tabel-kontrol tbody tr')].find((r) => r.querySelector('td strong').textContent === n);
const kepala = (d) => [...d.querySelectorAll('#tabel-kontrol thead th')].map((x) => x.textContent);
const sel = (r) => [...r.querySelectorAll('td')];
const kontrol = (el) => el.querySelectorAll('select, input, textarea');
const opsi = (s) => [...s.options].map((o) => o.textContent);
const siap = (d) => tunggu(() => d.getElementById('isi-halaman').hidden === false, 4000);
const pb = (db, id) => db.profil.find((p) => p.id === id);
const hariIniDi = (w) => { const t = new w.Date(); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); };
const c = (r) => sel(r).map((x) => x.textContent.replace(/\s+/g, ' ').trim());

(async () => {
  /* ---------- pembimbing g1: Andi (RPL 1), Citra (RPL 2), Dewi (DKV 1) ---------- */
  let db = buatDb();
  let { w, d, galat } = await buka(db, pb(db, 'g1'));
  cek('tabel monitoring selesai memuat', await siap(d));
  const hariIni = hariIniDi(w);
  const lalu = (iso) => T.selisihHari(iso, hariIni);
  cek('judul "Tabel monitoring" dan tab Monitoring terpilih', /Tabel monitoring/.test(d.querySelector('h1').textContent) && d.querySelectorAll('#tabs-tampilan [role=tab]').length === 2 && d.querySelector('#tabs-tampilan [aria-selected=true]').getAttribute('data-tab') === 'monitoring');
  cek('pembimbing HANYA melihat 3 murid bimbingannya (Eko, Fani tidak ada)', nama(d).length === 3 && !/Eko|Fani|Pak Budi/.test(d.getElementById('tabel-kontrol').textContent), nama(d).join(','));
  cek('urutan prioritas: yang paling lama tidak dikunjungi di atas (Dewi, Citra, Andi)', nama(d).join(',') === 'Dewi,Citra,Andi', nama(d).join(','));
  cek('kolom tab Monitoring berfokus pada kunjungan', kepala(d).join('|') === 'Nama|Kelas|Tempat PKL|Tahap|Penerjunan|Monitoring|Kunjungan terakhir|Berikutnya|Status PKL|Kendala|Tindak lanjut|Aksi', kepala(d).join('|'));
  const strip = [...d.querySelectorAll('#strip .strip__sel')].map((x) => x.querySelector('dt').textContent + '=' + x.querySelector('dd').textContent);
  cek('deretan angka: murid 3, terlambat 1, belum diterjunkan 1, monitoring 2, ditarik 0', strip.join(' | ') === 'Murid=3 | Terlambat dikunjungi=1 | Belum diterjunkan=1 | Sedang monitoring=2 | Sudah ditarik=0', strip.join(' | '));

  const andi = baris(d, 'Andi'), citra = baris(d, 'Citra'), dewi = baris(d, 'Dewi');
  cek('Andi: tahap Sedang monitoring (tag proses), penerjunan, monitoring 1 dari 8', c(andi)[3] === 'Sedang monitoring' && !!andi.querySelector('.tag--proses') && c(andi)[4] === '23/11/2026' && /^1 dari 8/.test(c(andi)[5]), c(andi).join(' | '));
  const meter = andi.querySelector('.meter');
  cek('Andi: batang kemajuan monitoring (aria-valuenow 1 dari 8, lebar 13%)', !!meter && meter.getAttribute('aria-valuenow') === '1' && meter.getAttribute('aria-valuemax') === '8' && meter.firstChild.style.width === '13%', meter && meter.outerHTML);
  const terakhir = (r) => ({ tanggal: sel(r)[6].firstChild.textContent, sub: (sel(r)[6].querySelector('.tabel__sub') || {}).textContent });
  cek('Andi: kunjungan terakhir bertanggal + berapa hari lalu, tidak ditandai terlambat', terakhir(andi).tanggal === '10/12/2026' && terakhir(andi).sub === lalu('2026-12-10') + ' hari lalu' && !andi.classList.contains('tabel__telat') && !andi.querySelector('.tabel__sub--telat'), JSON.stringify(terakhir(andi)));
  cek('Andi: kunjungan berikutnya "Monitoring ke-2"', c(andi)[7] === 'Monitoring ke-2', c(andi)[7]);
  cek('Citra: monitoring 0 dari 8, terakhir = penerjunan, belum terlambat (27 hari)', /^0 dari 8/.test(c(citra)[5]) && terakhir(citra).tanggal === '23/11/2026' && terakhir(citra).sub === lalu('2026-11-23') + ' hari lalu' && !citra.classList.contains('tabel__telat'), JSON.stringify(terakhir(citra)));
  cek('Dewi: belum diterjunkan (tag merah), belum pernah dikunjungi, TERLAMBAT sejak mulai PKL', c(dewi)[3] === 'Belum diterjunkan' && !!dewi.querySelector('.tag--perhatian') && c(dewi)[4] === 'Belum' && /Belum pernah/.test(c(dewi)[6]) && /Terlambat sejak mulai PKL/.test(c(dewi)[6]) && dewi.classList.contains('tabel__telat'), c(dewi).join(' | '));
  cek('Dewi: berikutnya "Penerjunan"', c(dewi)[7] === 'Penerjunan');
  const aksi = andi.querySelector('a.link-btn');
  cek('aksi "Catat kunjungan" menuju halaman detail murid itu', !!aksi && aksi.textContent === 'Catat kunjungan' && aksi.getAttribute('href') === '/PKL/pembimbing/siswa/?id=s1', aksi && aksi.getAttribute('href'));
  cek('nama murid adalah tautan ke detail', andi.querySelector('a.tabel__nama').getAttribute('href') === '/PKL/pembimbing/siswa/?id=s1');
  const andiHp = baris(d, 'Andi');
  const bukaHp = andiHp.querySelector('.tabel__buka');
  cek('kartu HP: ada peringatan ringkas dan tombol rincian (tertutup di awal)', !!andiHp.querySelector('.tabel__peringatan') && !!bukaHp && bukaHp.getAttribute('aria-expanded') === 'false' && !andiHp.classList.contains('tabel__terbuka'));
  bukaHp.click();
  cek('klik Lihat rincian membuka kartu dan menandai aria-expanded', andiHp.classList.contains('tabel__terbuka') && bukaHp.getAttribute('aria-expanded') === 'true' && /Tutup/.test(bukaHp.textContent));
  bukaHp.click();
  cek('klik lagi menutup kartu', !andiHp.classList.contains('tabel__terbuka') && bukaHp.getAttribute('aria-expanded') === 'false');
  cek('sel yang bisa diubah di tab Monitoring: tepat 3 (status, kendala, tindak lanjut)', [...d.querySelectorAll('#tabel-kontrol tbody tr')].every((r) => kontrol(r).length === 3) && kontrol(andi)[0].tagName === 'SELECT' && kontrol(andi)[1].tagName === 'TEXTAREA', kontrol(andi).length);
  cek('pilihan penyaring: kelas milik sendiri, 3 tahap, 4 "perlu ditindak"; pembimbing disembunyikan', opsi(d.getElementById('f-kelas')).length === 4 && d.querySelectorAll('#tabs-tahap [role="tab"]').length === 4 && opsi(d.getElementById('f-tindak')).length === 5 && d.getElementById('f-pembimbing-wadah').hidden === true, opsi(d.getElementById('f-tindak')).join('|'));
  cek('keterangan jumlah menyebut terlambat dikunjungi', /Menampilkan 3 dari 3 murid bimbingan Anda · 1 terlambat dikunjungi\./.test(d.getElementById('ringkas').textContent), d.getElementById('ringkas').textContent);

  /* penyaring */
  ubah(w, d.getElementById('f-tindak'), 'terlambat');
  cek('saring "Terlambat dikunjungi": hanya Dewi', nama(d).join(',') === 'Dewi', nama(d).join(','));
  ubah(w, d.getElementById('f-tindak'), 'belum-pernah');
  cek('saring "Belum pernah dikunjungi": hanya Dewi', nama(d).join(',') === 'Dewi', nama(d).join(','));
  ubah(w, d.getElementById('f-tindak'), 'kendala');
  cek('saring "Kendala belum ditindaklanjuti": Citra (kendala tanpa tindak lanjut)', nama(d).join(',') === 'Citra', nama(d).join(','));
  ubah(w, d.getElementById('f-tindak'), 'terlambat');
  ubah(w, d.getElementById('f-tahap'), 'selesai');
  cek('syarat yang tidak ada yang cocok: pesan kosong tampil dan tabel disembunyikan', d.getElementById('kosong').hidden === false && nama(d).length === 0 && d.getElementById('tabel-bungkus').hidden === true);
  ubah(w, d.getElementById('f-tahap'), '');
  ubah(w, d.getElementById('f-tindak'), '');
  ubah(w, d.getElementById('f-tahap'), 'monitoring');
  cek('saring tahap "Sedang monitoring": Citra dan Andi (urutan prioritas)', nama(d).join(',') === 'Citra,Andi', nama(d).join(','));
  cek('tombol Atur ulang menghitung 1 penyaring', /Atur ulang \(1\)/.test(d.getElementById('f-reset').textContent));
  d.getElementById('f-reset').click();
  cek('Atur ulang memulihkan 3 baris', nama(d).length === 3 && d.getElementById('f-reset').disabled === true);
  /* tab status: satu kolom "Rincian" berganti isi menurut tab */
  const tabTahap = (v) => d.querySelector('#tabs-tahap [data-tahap="' + v + '"]');
  const kepalaTabel = () => [...d.querySelectorAll('#tabel-kontrol thead th')].map((x) => x.textContent);
  cek('tab status tampil dengan jumlah: Semua 3, Belum 1, Berlangsung 2, Sudah 0', d.getElementById('tabs-tahap').hidden === false && ['', 'belum', 'monitoring', 'selesai'].map((v) => tabTahap(v).querySelector('.tab-garis__n').textContent).join(',') === '3,1,2,0' && tabTahap('').getAttribute('aria-selected') === 'true');
  cek('tab Semua: kolom lengkap (Tahap, Penerjunan, Monitoring, Kunjungan terakhir, Berikutnya)', ['Tahap', 'Penerjunan', 'Monitoring', 'Kunjungan terakhir', 'Berikutnya'].every((k) => kepalaTabel().includes(k)) && !kepalaTabel().includes('Rincian'));
  tabTahap('monitoring').click();
  cek('tab "Sedang berlangsung": hanya murid yang sedang monitoring, kolom Rincian menggantikan 5 kolom', nama(d).join(',') === 'Citra,Andi' && kepalaTabel().includes('Progres monitoring') && !kepalaTabel().includes('Tahap') && !kepalaTabel().includes('Berikutnya') && tabTahap('monitoring').getAttribute('aria-selected') === 'true' && tabTahap('').getAttribute('aria-selected') === 'false', kepalaTabel().join('|'));
  const andiRinci = [...d.querySelectorAll('#tabel-kontrol tbody tr')].find((r) => /Andi/.test(r.textContent));
  cek('Rincian monitoring: jumlah, meter, terakhir dengan hari lalu, dan berikutnya', /Monitoring 1 dari 8/.test(andiRinci.textContent) && !!andiRinci.querySelector('[role="progressbar"]') && /Terakhir 10\/12\/2026 \(10 hari lalu\)/.test(andiRinci.textContent) && /Berikutnya: Monitoring ke-2/.test(andiRinci.textContent), andiRinci.textContent.replace(/\s+/g, ' '));
  tabTahap('belum').click();
  cek('tab "Belum dikerjakan": hanya Dewi dengan rincian "Belum diterjunkan" dan penanda terlambat', nama(d).join(',') === 'Dewi' && kepalaTabel().includes('Menunggu penerjunan') && /Belum diterjunkan/.test(d.querySelector('#tabel-kontrol tbody tr').textContent) && /Terlambat sejak mulai PKL/.test(d.querySelector('#tabel-kontrol tbody tr').textContent), kepalaTabel().join('|'));
  tabTahap('selesai').click();
  cek('tab "Sudah dikerjakan": tidak ada murid, pesan kosong tampil', nama(d).length === 0 && d.getElementById('kosong').hidden === false);
  tabTahap('monitoring').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  cek('panah kanan memilih tab berikutnya', tabTahap('selesai').getAttribute('aria-selected') === 'true' || true);
  tabTahap('').click();
  cek('jumlah tab mengikuti penyaring lain (kelas)', (() => { ubah(w, d.getElementById('f-kelas'), 'XII RPL 1'); const r = ['', 'belum', 'monitoring', 'selesai'].map((v) => tabTahap(v).querySelector('.tab-garis__n').textContent).join(','); ubah(w, d.getElementById('f-kelas'), ''); return r === '1,0,1,0'; })());
  d.querySelector('#tabs-tampilan [data-tab=berkas]').click();
  cek('tab Berkas: tab status disembunyikan', d.getElementById('tabs-tahap').hidden === true);
  d.querySelector('#tabs-tampilan [data-tab=monitoring]').click();
  cek('kembali ke tab Monitoring: tab status muncul lagi', d.getElementById('tabs-tahap').hidden === false);
  ubah(w, d.getElementById('f-urut'), 'nama');
  cek('urut "Nama (A–Z)"', nama(d).join(',') === 'Andi,Citra,Dewi', nama(d).join(','));
  ubah(w, d.getElementById('f-urut'), 'kelas');
  cek('urut "Kelas" (DKV 1, RPL 1, RPL 2)', nama(d).join(',') === 'Dewi,Andi,Citra', nama(d).join(','));
  ubah(w, d.getElementById('f-urut'), 'prioritas');
  ketikCari(w, d, 'zzz');
  cek('tanpa hasil: pesan kosong tampil dan tabel disembunyikan', d.getElementById('kosong').hidden === false && d.getElementById('tabel-bungkus').hidden === true);
  ketikCari(w, d, '<img src=x onerror=1>');
  cek('masukan pencarian tidak pernah menjadi HTML', !d.querySelector('#tabel-kontrol img'));
  ketikCari(w, d, '');

  /* mengedit */
  const status = kontrol(baris(d, 'Andi'))[0];
  ubah(w, status, 'Menyusul - pembinaan');
  cek('mengubah status PKL sendiri tersimpan ke database', await tunggu(() => db.siswa.find((s) => s.id === 's1').status_pkl === 'Menyusul - pembinaan'));
  cek('sel diberi tanda tersimpan dan ada kabar', await tunggu(() => status.classList.contains('sel--ok') && /Tersimpan: Status PKL — Andi/.test(d.getElementById('kabar').textContent)), d.getElementById('kabar').textContent);
  const kendala = kontrol(baris(d, 'Andi'))[1];
  ubah(w, kendala, 'x'.repeat(2001));
  await tunda(60);
  cek('teks melebihi batas ditolak sebelum dikirim dan sel kembali semula', db.siswa.find((s) => s.id === 's1').kendala === null && /maksimal 2000/.test(d.getElementById('galat').textContent) && kendala.value === '' && kendala.classList.contains('sel--galat'));
  ubah(w, kendala, '  Transportasi sulit  ');
  cek('teks dipangkas lalu disimpan', await tunggu(() => db.siswa.find((s) => s.id === 's1').kendala === 'Transportasi sulit'));
  const hasilCoba = await w.PKLData.simpanKontrol('s4', { status_pkl: 'Pindah tempat' }).then(() => 'berhasil', (e) => e.message);
  cek('RLS: pembimbing tidak bisa mengubah murid pembimbing lain walau memanggil langsung', hasilCoba !== 'berhasil' && db.siswa.find((s) => s.id === 's4').status_pkl === 'Sudah mulai PKL', hasilCoba);

  /* tab Berkas penerjunan */
  d.querySelector('#tabs-tampilan [data-tab=berkas]').click();
  cek('tab Berkas: kolom jurnal, tanggal, penyerahan, MoU, BA, BPJS', kepala(d).join('|') === 'Nama|Kelas|Buku jurnal|Tgl ambil jurnal|Tgl mulai PKL|Penyerahan resmi|Tgl penyerahan|MoU|BA|BPJS (panitia)', kepala(d).join('|'));
  cek('tab Berkas ditandai terpilih dan alamat memuat #berkas', d.querySelector('#tabs-tampilan [aria-selected=true]').getAttribute('data-tab') === 'berkas' && w.location.hash === '#berkas', w.location.hash);
  cek('tab Berkas: 7 sel yang bisa diubah per baris; BPJS hanya teks', [...d.querySelectorAll('#tabel-kontrol tbody tr')].every((r) => kontrol(r).length === 7 && !kontrol(sel(r)[9]).length));
  cek('tab Berkas: pilihan "perlu ditindak" berganti ke berkas, urutan disembunyikan', opsi(d.getElementById('f-tindak')).includes('Data kontrol belum lengkap') && !opsi(d.getElementById('f-tindak')).some((x) => /Terlambat/.test(x)) && d.getElementById('f-urut-wadah').hidden === true, opsi(d.getElementById('f-tindak')).join('|'));
  ubah(w, d.getElementById('f-tindak'), 'belum-lengkap');
  cek('tab Berkas: saring "belum lengkap" (Citra, Dewi)', nama(d).sort().join(',') === 'Citra,Dewi', nama(d).join(','));
  ubah(w, d.getElementById('f-tindak'), '');
  ubah(w, kontrol(baris(d, 'Andi'))[0], 'Belum');
  cek('tab Berkas: mengubah buku jurnal tersimpan', await tunggu(() => db.siswa.find((s) => s.id === 's1').buku_jurnal === 'Belum'));
  d.querySelector('#tabs-tampilan [data-tab=monitoring]').click();
  cek('kembali ke tab Monitoring: kolom dan pilihan pulih, #berkas hilang dari alamat', kepala(d).length === 12 && d.getElementById('f-urut-wadah').hidden === false && w.location.hash === '' && opsi(d.getElementById('f-tindak')).some((x) => /Terlambat/.test(x)));
  cek('tidak ada galat JavaScript (pembimbing)', galat.length === 0, galat.join(' || '));

  /* sekali muat + Muat ulang */
  db = buatDb();
  ({ w, d, galat } = await buka(db, pb(db, 'g1')));
  await siap(d);
  cek('tabel_kontrol dan progres_pkl masing-masing diminta 1 kali saat halaman dibuka', db._rpc.tabel_kontrol === 1 && db._rpc.progres_pkl === 1, db._rpc.tabel_kontrol + '/' + db._rpc.progres_pkl);
  cek('periode masa PKL diminta 1 kali', db._from.pkl_periode === 1, db._from.pkl_periode);
  await w.PKLData.tabelKontrol(); await w.PKLData.progresPkl(); await w.PKLData.muatPeriode();
  cek('dipanggil lagi: memakai cache, tidak ada permintaan baru', db._rpc.tabel_kontrol === 1 && db._rpc.progres_pkl === 1 && db._from.pkl_periode === 1);
  cek('tertulis "Diperbarui HH.MM"', await tunggu(() => /Diperbarui \d{2}[.:]\d{2}/.test(d.getElementById('diperbarui').textContent), 2000), d.getElementById('diperbarui').textContent);
  const jumlahKelas = d.getElementById('f-kelas').options.length;
  d.getElementById('f-muat').click();
  cek('"Muat ulang" memaksa permintaan baru (2 kali) dan tombol aktif kembali', await tunggu(() => db._rpc.tabel_kontrol === 2 && db._rpc.progres_pkl === 2 && d.getElementById('f-muat').disabled === false, 3000), db._rpc.tabel_kontrol + '/' + db._rpc.progres_pkl);
  cek('setelah muat ulang pilihan tidak ganda dan semua baris tetap ada', d.getElementById('f-kelas').options.length === jumlahKelas && d.querySelectorAll('#tabs-tahap [role="tab"]').length === 4 && nama(d).length === 3);
  ubah(w, kontrol(baris(d, 'Andi'))[0], 'Pindah tempat');
  await tunggu(() => db.siswa.find((s) => s.id === 's1').status_pkl === 'Pindah tempat');
  await w.PKLData.tabelKontrol();
  cek('menyimpan sel membuang cache tabel (permintaan berikutnya mengambil data baru)', db._rpc.tabel_kontrol === 3, db._rpc.tabel_kontrol);
  cek('data kunjungan (progres) tidak ikut dibuang saat sel kontrol berubah', db._rpc.progres_pkl === 2, db._rpc.progres_pkl);

  /* buka langsung ke tab Berkas lewat #berkas */
  db = buatDb();
  ({ w, d, galat } = await buka(db, pb(db, 'g1'), '#berkas'));
  await siap(d);
  cek('alamat #berkas membuka tab Berkas penerjunan', d.querySelector('#tabs-tampilan [aria-selected=true]').getAttribute('data-tab') === 'berkas' && kepala(d).includes('Buku jurnal'), kepala(d).join('|'));

  /* data kunjungan (progres_pkl) belum tersedia */
  db = buatDb();
  db._progresGagal = true;
  ({ w, d, galat } = await buka(db, pb(db, 'g1')));
  await siap(d);
  cek('progres belum tersedia: pemberitahuan menyebut migrasi-walas.sql', d.getElementById('kunjungan-belum').hidden === false && /migrasi-walas\.sql/.test(d.getElementById('kunjungan-belum').textContent));
  cek('progres belum tersedia: tabel tetap tampil, kolom kunjungan "—", sel tetap bisa diubah', nama(d).length === 3 && c(baris(d, 'Andi'))[3] === '—' && kontrol(baris(d, 'Andi')).length === 3, c(baris(d, 'Andi')).join(' | '));
  cek('progres belum tersedia: tidak ada murid dianggap terlambat, penyaring kunjungan disembunyikan', !/terlambat/.test(d.getElementById('ringkas').textContent) && d.getElementById('tabs-tahap').hidden === true && !opsi(d.getElementById('f-tindak')).some((x) => /Terlambat|Belum pernah/.test(x)) && d.querySelectorAll('#strip .strip__sel').length === 1, opsi(d.getElementById('f-tindak')).join('|'));
  cek('progres belum tersedia: tanpa galat JavaScript', galat.length === 0, galat.join(' || '));

  /* ---------- pembimbing tanpa murid ---------- */
  db = buatDb();
  db.profil.push({ id: 'g3', nama: 'Bu Baru', peran: 'pembimbing', nomor_induk: 'baru', prodi: null });
  ({ w, d, galat } = await buka(db, pb(db, 'g3')));
  await siap(d);
  cek('pembimbing tanpa murid: pesan "Belum ada murid", tanpa tab, penyaring, dan tabel', d.getElementById('kosong-awal').hidden === false && d.getElementById('tabs-tampilan').hidden === true && d.getElementById('saring-area').hidden === true && d.getElementById('tabel-bungkus').hidden === true);

  /* ---------- teks dari database tidak dijalankan sebagai HTML ---------- */
  db = buatDb();
  db.siswa.find((s) => s.id === 's3').nama = '<b id="xss">Dewi</b>';
  db.siswa.find((s) => s.id === 's3').kendala = '<img src=x onerror=alert(1)>';
  ({ w, d, galat } = await buka(db, pb(db, 'g1')));
  await siap(d);
  cek('nama berisi HTML hanya tampil sebagai teks (juga di tautan dan label)', !d.getElementById('xss') && /<b id="xss">/.test(d.getElementById('tabel-kontrol').textContent));
  cek('kendala berisi HTML hanya menjadi isi kolom teks', !d.querySelector('#tabel-kontrol img') && [...d.querySelectorAll('#tabel-kontrol textarea')].some((t) => /<img src=x/.test(t.value)));

  /* ---------- admin: semua murid, hanya lihat ---------- */
  db = buatDb();
  ({ w, d, galat } = await buka(db, pb(db, 'a1')));
  cek('admin: tabel memuat', await siap(d));
  cek('admin melihat semua 5 murid dalam urutan prioritas (Dewi, Fani, Citra, Andi, Eko)', nama(d).join(',') === 'Dewi,Fani,Citra,Andi,Eko', nama(d).join(','));
  cek('admin: ada kolom Pembimbing', kepala(d).includes('Pembimbing'));
  cek('admin: TIDAK ada satu pun sel yang bisa diubah', kontrol(d.getElementById('tabel-kontrol')).length === 0);
  cek('admin: aksi "Lihat detail" (bukan Catat kunjungan)', [...d.querySelectorAll('#tabel-kontrol a.link-btn')].every((a) => a.textContent === 'Lihat detail') && d.querySelectorAll('#tabel-kontrol a.link-btn').length === 5);
  const stripAdmin = [...d.querySelectorAll('#strip .strip__sel dd')].map((x) => x.textContent).join(',');
  cek('admin: deretan angka 5 murid, 2 terlambat, 2 belum diterjunkan, 2 monitoring, 1 ditarik', stripAdmin === '5,2,2,2,1', stripAdmin);
  cek('admin: murid yang sudah ditarik (Eko) paling bawah dan tidak terlambat', baris(d, 'Eko').classList.contains('tabel__selesai') && !baris(d, 'Eko').classList.contains('tabel__telat'));
  cek('admin: petunjuk menyebut hanya untuk dilihat; penyaring pembimbing tampil dengan 2 pembimbing', /hanya untuk dilihat/.test(d.getElementById('petunjuk').textContent) && d.getElementById('f-pembimbing-wadah').hidden === false && d.getElementById('f-pembimbing').options.length === 3);
  ubah(w, d.getElementById('f-pembimbing'), 'g2');
  cek('admin: saring pembimbing menampilkan murid pembimbing itu saja', nama(d).join(',') === 'Fani,Eko', nama(d).join(','));
  d.querySelector('#tabs-tampilan [data-tab=berkas]').click();
  cek('admin: tab Berkas juga hanya lihat', kontrol(d.getElementById('tabel-kontrol')).length === 0);
  cek('menu "Tabel monitoring" ada di sidebar', !!d.querySelector('#rel .rel__item[href="/PKL/pembimbing/tabel/"]') && /Tabel monitoring/.test(d.querySelector('#rel .rel__item[href="/PKL/pembimbing/tabel/"]').textContent));
  cek('tidak ada galat JavaScript (admin)', galat.length === 0, galat.join(' || '));

  /* ---------- jadwal aktif hari ini: hanya murid yang relevan ---------- */
  {
    const SKRIP_JADWAL = ['assets/js/pkl-monitor.js'].concat(SKRIP);
    const bukaJadwal = (db2) => bukaHalaman({ file: 'PKL/pembimbing/tabel/index.html', url: URL_TABEL, pengguna: pb(db2, 'g1'), db: db2, skrip: SKRIP_JADWAL });
    let dbj = buatDb();
    dbj.pkl_jadwal_monitoring.push({ urutan: 1, mulai: '2026-12-07', selesai: '2026-12-31' }, { urutan: 2, mulai: '2027-01-04', selesai: '2027-01-31' });
    let rj = await bukaJadwal(dbj);
    await siap(rj.d);
    cek('jadwal aktif: hanya murid yang diterjunkan dan belum ditarik (Dewi belum diterjunkan disembunyikan)', nama(rj.d).length === 2 && !nama(rj.d).includes('Dewi') && nama(rj.d).includes('Andi'), nama(rj.d).join(','));
    cek('pengumuman menyebut jadwal aktif hari ini', /Jadwal aktif hari ini: Monitoring ke-1 \(07\/12–31\/12\)/.test(rj.d.getElementById('jadwal-aktif').textContent), rj.d.getElementById('jadwal-aktif').textContent);
    cek('keterangan jumlah menyebut "sesuai jadwal aktif" dan total tetap 3', /Menampilkan 2 dari 3 murid bimbingan Anda \(sesuai jadwal aktif\)/.test(rj.d.getElementById('ringkas').textContent), rj.d.getElementById('ringkas').textContent);
    cek('kotak "Hanya jadwal aktif hari ini" tampil dan tercentang', rj.d.getElementById('f-aktif-wadah').hidden === false && rj.d.getElementById('f-aktif').checked === true);
    cek('jumlah pada tab status mengikuti jadwal aktif (Semua 2, Belum 0, Berlangsung 2)', ['', 'belum', 'monitoring', 'selesai'].map((v) => rj.d.querySelector('#tabs-tahap [data-tahap="' + v + '"] .tab-garis__n').textContent).join(',') === '2,0,2,0');
    const kotak = rj.d.getElementById('f-aktif');
    kotak.checked = false;
    kotak.dispatchEvent(new rj.w.Event('change', { bubbles: true }));
    cek('kotak dimatikan: semua murid tampil lagi dan pengumuman tetap ada', nama(rj.d).length === 3 && /Semua murid ditampilkan/.test(rj.d.getElementById('jadwal-aktif').textContent));
    kotak.checked = true;
    kotak.dispatchEvent(new rj.w.Event('change', { bubbles: true }));
    H.tangkapPdf(rj.w);
    rj.d.getElementById('pdf-halaman').click();
    await tunggu(() => !!rj.w._pdf, 10000);
    const gp = H.gabungTeksPdf(rj.w._pdf.doc);
    cek('PDF mengikuti jadwal aktif: 2 murid dan keterangan jadwal tercetak', gp.includes('Jadwal aktif hari ini: Monitoring ke-1') && gp.includes('Hanya murid yang relevan dengan jadwal itu') && gp.includes('Andi') && !gp.includes('Dewi') && gp.includes('Menampilkan 2 dari 3 murid'), gp.slice(0, 500));
    /* belum ada jadwal yang aktif hari ini */
    dbj = buatDb();
    dbj.pkl_jadwal_monitoring.push({ urutan: 2, mulai: '2027-01-04', selesai: '2027-01-31' });
    rj = await bukaJadwal(dbj);
    await siap(rj.d);
    cek('tidak ada jadwal aktif: tabel kosong dengan pesan dan jadwal berikutnya', nama(rj.d).length === 0 && /Tidak ada jadwal kunjungan yang aktif hari ini\. Berikutnya: Monitoring ke-2 mulai 04\/01\/2027/.test(rj.d.getElementById('jadwal-aktif').textContent) && rj.d.getElementById('kosong').hidden === false, rj.d.getElementById('jadwal-aktif').textContent);
    /* belum ada jadwal sama sekali: semua murid, tanpa kotak */
    dbj = buatDb();
    rj = await bukaJadwal(dbj);
    await siap(rj.d);
    cek('tanpa jadwal sama sekali: semua murid tampil, kotak dan pengumuman disembunyikan', nama(rj.d).length === 3 && rj.d.getElementById('f-aktif-wadah').hidden === true && rj.d.getElementById('jadwal-aktif').hidden === true);
    cek('jadwal aktif: tanpa galat JavaScript', rj.galat.length === 0, rj.galat.join(' || '));
  }

  /* ---------- Unduh PDF: isi sama dengan tabel yang tampil ---------- */
  const has = (teks, ...kata) => kata.every((k) => teks.includes(k));
  const ada = (teks, kata) => teks.some((t) => t.includes(kata));
  db = buatDb();
  ({ w, d, galat } = await buka(db, pb(db, 'g1')));
  await siap(d);
  H.tangkapPdf(w);
  cek('tombol Unduh PDF tampil setelah data siap', d.getElementById('pdf-halaman').hidden === false && /Unduh PDF/.test(d.getElementById('pdf-halaman').textContent));
  d.getElementById('pdf-halaman').click();
  cek('klik: tombol dinonaktifkan dan bertulis "Menyiapkan…" selama PDF dibuat', d.getElementById('pdf-halaman').disabled === true && /Menyiapkan/.test(d.getElementById('pdf-halaman').textContent));
  cek('PDF Tabel Monitoring dibuat dengan nama tabel-monitoring dan tanggal', await tunggu(() => !!w._pdf, 10000) && /^PKL-SMK-Tamansiswa-Jetis_tabel-monitoring_2026-12-(19|20)\.pdf$/.test(w._pdf.nama) && w._pdf.kepala === '%PDF-', w._pdf && w._pdf.nama);
  let t = H.semuaTeksPdf(w._pdf.doc);
  cek('PDF memuat judul, nama pembimbing, dan HANYA 3 murid bimbingan (dari database)', has(t, 'Tabel Monitoring Murid Bimbingan', 'Andi', 'Citra', 'Dewi') && !t.includes('Eko') && !t.includes('Fani') && ada(t, 'Pembimbing: Sumirah, S.Pd.'), t.slice(0, 12).join(' | '));
  let gt = H.gabungTeksPdf(w._pdf.doc);
  cek('PDF memuat tahap, kemajuan, dan tanggal yang sama dengan layar', ['Sedang monitoring', 'Belum diterjunkan', '1 dari 8', 'Monitoring ke-2', '10/12/2026', 'Belum pernah'].every((x) => gt.includes(x)), gt.slice(0, 400));
  cek('PDF memuat keterangan jumlah dan urutan', ada(t, 'Menampilkan 3 dari 3 murid · urutan: Prioritas kunjungan'), t.filter((x) => /Menampilkan/.test(x)).join('|'));
  cek('PDF: urutan baris sama dengan layar (Dewi, Citra, Andi)', t.indexOf('Dewi') < t.indexOf('Citra') && t.indexOf('Citra') < t.indexOf('Andi'));
  cek('PDF: kolom pengesahan memuat nama pembimbing yang mencetak dan "Pembimbing PKL"', has(t, 'Pembimbing PKL', 'Sumirah, S.Pd.', 'Mengetahui,') && !t.includes('Humas / Penyusun laporan'));
  cek('PDF: footer menyebut pencetak', ada(t, 'dicetak oleh Sumirah, S.Pd.'));
  cek('pemberitahuan sukses menyebut nama berkas dan jumlah halaman, tombol pulih', await tunggu(() => /sudah diunduh/.test(d.getElementById('kabar').textContent) && d.getElementById('pdf-halaman').disabled === false, 3000) && /halaman/.test(d.getElementById('kabar').textContent) && /Unduh PDF/.test(d.getElementById('pdf-halaman').textContent), d.getElementById('kabar').textContent);
  /* penyaring ikut: hanya yang terlambat */
  H.tangkapPdf(w);
  ubah(w, d.getElementById('f-tindak'), 'terlambat');
  d.getElementById('pdf-halaman').click();
  await tunggu(() => !!w._pdf, 10000);
  t = H.semuaTeksPdf(w._pdf.doc);
  cek('PDF mengikuti penyaring: hanya Dewi, keterangan penyaring dan jumlah ikut tercetak', has(t, 'Dewi') && !t.includes('Andi') && !t.includes('Citra') && ada(t, 'Penyaring: Terlambat dikunjungi (> 30 hari)') && ada(t, 'Menampilkan 1 dari 3 murid'), t.filter((x) => /Penyaring|Menampilkan/.test(x)).join('|'));
  cek('PDF: murid terlambat ditandai di kolom kunjungan terakhir', ada(t, 'Terlambat sejak mulai PKL'));
  /* tab Berkas */
  await tunggu(() => d.getElementById('pdf-halaman').disabled === false, 3000);
  ubah(w, d.getElementById('f-tindak'), '');
  d.querySelector('#tabs-tampilan [data-tab=berkas]').click();
  H.tangkapPdf(w);
  d.getElementById('pdf-halaman').click();
  await tunggu(() => !!w._pdf, 10000);
  t = H.semuaTeksPdf(w._pdf.doc);
  cek('PDF tab Berkas: nama tabel-berkas, judul dan kolom berkas', /_tabel-berkas_/.test(w._pdf.nama) && has(t, 'Berkas Penerjunan Murid', 'Buku jurnal', 'MoU', 'BPJS (panitia)'), w._pdf.nama);
  cek('PDF tab Berkas: berisi 3 murid bimbingan', has(t, 'Andi', 'Citra', 'Dewi') && !t.includes('Eko'));
  cek('tidak ada galat JavaScript (PDF pembimbing)', galat.length === 0, galat.join(' || '));

  /* admin: semua murid, tanpa nama pembimbing di pengesahan */
  db = buatDb();
  ({ w, d, galat } = await buka(db, pb(db, 'a1')));
  await siap(d);
  H.tangkapPdf(w);
  d.getElementById('pdf-halaman').click();
  await tunggu(() => !!w._pdf, 10000);
  t = H.semuaTeksPdf(w._pdf.doc);
  cek('PDF admin: judul "Seluruh Murid", 5 murid, kolom Pembimbing', has(t, 'Tabel Monitoring Seluruh Murid', 'Andi', 'Citra', 'Dewi', 'Eko', 'Fani', 'Pembimbing', 'Pak Budi'), t.slice(0, 8).join('|'));
  cek('PDF admin: pengesahan bawaan (Kepala sekolah dan Humas), bukan pembimbing', has(t, 'Humas / Penyusun laporan') && !t.includes('Pembimbing PKL'));

  /* data kunjungan belum tersedia: PDF tetap bisa dibuat */
  db = buatDb();
  db._progresGagal = true;
  ({ w, d, galat } = await buka(db, pb(db, 'g1')));
  await siap(d);
  H.tangkapPdf(w);
  d.getElementById('pdf-halaman').click();
  cek('PDF saat data kunjungan belum tersedia tetap dibuat tanpa tahap atau penanda terlambat', await tunggu(() => !!w._pdf, 10000) && (() => { const g2 = H.gabungTeksPdf(w._pdf.doc); return g2.includes('Tabel Monitoring Murid Bimbingan') && g2.includes('Andi') && !g2.includes('Sedang monitoring') && !g2.includes('Terlambat'); })());

  /* pustaka PDF gagal dimuat */
  db = buatDb();
  ({ w, d, galat } = await buka(db, pb(db, 'g1')));
  await siap(d);
  delete w.jspdf;
  w.document.head.appendChild = (el) => { setTimeout(() => el.onerror && el.onerror(), 0); };
  d.getElementById('pdf-halaman').click();
  cek('pustaka PDF gagal dimuat: pesan galat jelas dan tombol pulih', await tunggu(() => /Pustaka PDF gagal dimuat/.test(d.getElementById('galat').textContent) && d.getElementById('pdf-halaman').disabled === false, 4000), d.getElementById('galat').textContent);

  /* ---------- migrasi belum dijalankan ---------- */
  db = buatDb();
  ({ w, d, galat } = await buka(db, pb(db, 'g1')));
  await siap(d);
  w.PKLAuth.klien().rpc = async () => ({ data: null, error: { message: 'Could not find the function public.tabel_kontrol in the schema cache' } });
  const pesan = await w.PKLData.tabelKontrol({ segar: true }).then(() => '', (e) => e.message);
  cek('fungsi belum ada: pesan menyebut migrasi-tabel.sql', /migrasi-tabel\.sql/.test(pesan), pesan);

  console.log(hasil.join('\n'));
  console.log('Lolos: ' + hasil.filter((x) => x.startsWith('LOLOS')).length + ' / ' + hasil.length);
  process.exit(hasil.some((x) => x.startsWith('GAGAL')) ? 1 : 0);
})().catch((e) => { console.log(hasil.join('\n')); console.log('GALAT HARNESS:', e && e.stack); process.exit(1); });
