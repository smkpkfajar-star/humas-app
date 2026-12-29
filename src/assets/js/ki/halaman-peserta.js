/* Halaman /KI/guru/ (wali melihat siswa kelasnya) dan /KI/admin/ (semua kelas, unduh, hapus, tetapkan wali).
   Pembatasan dilakukan database (ki_daftar_peserta dan RLS). Semua teks lewat textContent.
   Butuh: ki/auth.js, ki/data-diri.js. */
(function (root) {
  'use strict';
  var K = root.KIData;
  var P = root.KIPanel;
  var $ = function (id) { return document.getElementById(id); };
  var pindah = root.KIPindah || function (url) { root.location.replace(url); };
  var daftar = [], akun = [], akunPer = { siswa: [], guru: [], admin: [] }, admin = false, adaPersetujuan = false;
  var PERAN_HALAMAN = document.querySelector('main').getAttribute('data-peran');

  function el(tag, kelas, teks) {
    var e = document.createElement(tag);
    if (kelas) e.className = kelas;
    if (teks != null) e.textContent = teks;
    return e;
  }
  function tombol(teks, kelas, klik) {
    var b = el('button', 'tombol ' + (kelas || ''), teks);
    b.type = 'button';
    b.addEventListener('click', klik);
    return b;
  }
  function pesan(teks) {
    var p = $('pesan');
    p.textContent = teks;
    p.hidden = false;
  }

  /** Di HP tiap baris tampil sebagai kartu; nama kolom diambil dari data-label. */
  function jadikanKartu(t) {
    var judul = Array.prototype.map.call(t.querySelectorAll('thead th'), function (th) { return th.textContent; });
    t.classList.add('tabel--kartu');
    Array.prototype.forEach.call(t.querySelectorAll('tbody tr'), function (tr) {
      Array.prototype.forEach.call(tr.children, function (td, i) { td.setAttribute('data-label', judul[i] || ''); });
    });
  }

  function tersaring() { return K.saring(daftar, { kata: $('cari').value, kelas: $('f-kelas').value, status: $('f-status').value }); }

  function rincian(b) {
    var dlg = el('dialog', 'dlg');
    dlg.setAttribute('aria-label', 'Data diri ' + b.nama);
    var kep = el('div', 'dlg__kepala');
    kep.appendChild(el('h2', 'dlg__judul', b.nama));
    dlg.appendChild(kep);
    var isi = el('dl', 'dlg__rincian');
    [['Kelas', b.kelas], ['NIS', b.nis]].concat(K.KOLOM.map(function (f) {
      return [f.label, f.jenis === 'nomor' ? K.nomorTampil(b[f.k]) : b[f.k]];
    }), adaPersetujuan ? [['Persetujuan data', K.waktuTampil(b.disetujui_pada) || 'Belum tercatat']] : []).forEach(function (x) {
      isi.appendChild(el('dt', null, x[0]));
      isi.appendChild(el('dd', null, x[1] || '—'));
    });
    dlg.appendChild(isi);
    var galat = el('p', 'form-error', '');
    galat.setAttribute('role', 'alert');
    galat.hidden = true;
    dlg.appendChild(galat);
    var kaki = el('div', 'dlg__kaki');
    if (admin && b.lengkap) {
      var hapus = tombol('Hapus data', 'tombol--bahaya-teks', function () {
        var ya = tombol('Ya, hapus', 'tombol--bahaya', function () {
          ya.disabled = true;
          root.KIAuth.klien().from('ki_data_diri').delete().eq('murid_id', b.murid_id).then(function (r) {
            if (r.error) throw r.error;
            dlg.close();
            return muat();
          }).catch(function (err) { galat.textContent = K.pesanGalat(err); galat.hidden = false; ya.disabled = false; });
        });
        kaki.replaceChild(ya, hapus);
      });
      kaki.appendChild(hapus);
    }
    kaki.appendChild(tombol('Tutup', 'tombol--utama', function () { dlg.close(); }));
    dlg.appendChild(kaki);
    dlg.addEventListener('close', function () { dlg.remove(); });
    document.body.appendChild(dlg);
    dlg.showModal();
  }

  /* Admin melihat seluruh isian langsung di tabel; nomor orang tua didahulukan. */
  var KOLOM_TABEL = ['no_wa', 'nama_ortu', 'wa_ortu', 'ukuran_kaos', 'riwayat_penyakit', 'alergi_makanan', 'obat_khusus'];

  function gambar() {
    var baris = tersaring();
    var lengkapKolom = admin ? KOLOM_TABEL.map(function (k) { return K.KOLOM.filter(function (f) { return f.k === k; })[0]; }) : [];
    var t = $('tabel');
    t.textContent = '';
    var kep = el('thead'), tr = el('tr');
    ['Nama', 'Kelas', 'Data diri'].concat(lengkapKolom.map(function (f) { return f.label; }), adaPersetujuan ? ['Persetujuan'] : [], ['Aksi']).forEach(function (j) { var th = el('th', null, j); th.scope = 'col'; tr.appendChild(th); });
    if (admin) tr.lastChild.className = 'tabel__aksi-kolom';
    t.classList.toggle('tabel--lengkap', admin);
    kep.appendChild(tr);
    t.appendChild(kep);
    var badan = el('tbody');
    baris.forEach(function (b) {
      var r = el('tr');
      r.appendChild(el('td', null, b.nama));
      r.appendChild(el('td', null, b.kelas));
      var st = el('td');
      st.appendChild(el('span', 'lencana lencana--' + (b.lengkap ? 'ok' : 'warn'), b.lengkap ? 'Lengkap' : 'Belum lengkap'));
      r.appendChild(st);
      lengkapKolom.forEach(function (f) {
        var v = f.jenis === 'nomor' ? K.nomorTampil(b[f.k]) : b[f.k];
        r.appendChild(el('td', f.jenis === 'teks' ? 'kp-teks' : null, v || '—'));
      });
      if (adaPersetujuan) r.appendChild(el('td', null, K.waktuTampil(b.disetujui_pada) || 'Belum'));
      var aksi = el('td', admin ? 'tabel__aksi-kolom' : null);
      var lihat = tombol('Lihat', 'tombol--kecil', function () { rincian(b); });
      lihat.setAttribute('aria-label', 'Lihat data ' + b.nama);
      aksi.appendChild(lihat);
      r.appendChild(aksi);
      badan.appendChild(r);
    });
    t.appendChild(badan);
    jadikanKartu(t);
    var kosong = $('kosong');
    kosong.hidden = baris.length > 0;
    kosong.textContent = daftar.length ? 'Tidak ada siswa yang cocok dengan saringan.'
      : (admin ? 'Belum ada peserta KI. Impor kelas XI lebih dulu.' : 'Belum ada peserta di kelas yang Anda walikan. Hubungi Humas bila Anda wali kelas XI.');
    var lengkap = daftar.filter(function (b) { return b.lengkap; }).length;
    $('ringkas').textContent = lengkap + ' dari ' + daftar.length + ' siswa sudah lengkap.';
    if ($('ekspor-ket')) {
      $('ekspor-ket').textContent = 'Unduhan berisi ' + (baris.length === daftar.length ? '' : baris.length + ' dari ') + daftar.length + ' siswa' + (baris.length === daftar.length ? '.' : ', sesuai saringan.');
      $('ekspor-pdf').disabled = $('ekspor-excel').disabled = !baris.length;
    }
  }

  /** Saringan menu Peserta yang sedang dipakai: teks untuk isi berkas dan label untuk namanya.
      Kata pencarian tidak dimasukkan ke nama berkas karena bisa berupa nama siswa. */
  function saringanAktif() {
    var kelas = $('f-kelas').value, status = $('f-status').value, kata = $('cari').value.trim();
    var teksStatus = status === 'lengkap' ? 'Lengkap' : (status === 'belum' ? 'Belum lengkap' : '');
    return {
      teks: [kelas && 'kelas ' + kelas, teksStatus && 'data ' + teksStatus, kata && 'pencarian "' + kata + '"'].filter(Boolean).join(', '),
      label: [kelas, teksStatus, kata && 'pencarian'].filter(Boolean).join(' ')
    };
  }

  /** beku: kolom terakhir (tombol aksi) menempel di tepi kanan, jadi tidak terdorong keluar layar yang sempit. */
  function tabel(id, judul, baris, ringkas, beku) {
    var t = $(id);
    t.textContent = '';
    var kep = el('thead'), tr = el('tr');
    judul.forEach(function (j) { var th = el('th', null, j); th.scope = 'col'; tr.appendChild(th); });
    kep.appendChild(tr);
    t.appendChild(kep);
    var badan = el('tbody');
    baris.forEach(function (b) {
      var r = el('tr');
      b.forEach(function (v) {
        var td = el('td');
        if (v && v.nodeType) td.appendChild(v); else td.textContent = v == null || v === '' ? '—' : String(v);
        r.appendChild(td);
      });
      badan.appendChild(r);
    });
    t.appendChild(badan);
    if (beku) Array.prototype.forEach.call(t.querySelectorAll('tr'), function (r) { r.lastElementChild.classList.add('tabel__aksi-kolom'); });
    if (ringkas) t.classList.add('tabel--ringkas'); else jadikanKartu(t);
  }

  /** Satu grafik batang: baris [label, nilai, teks], panjang relatif terhadap maks. */
  function grafikBatang(id, baris, maks) {
    var wadah = $(id);
    wadah.textContent = '';
    baris.forEach(function (x) {
      var r = el('div', 'kp__batang');
      var teks = x[2] == null ? String(x[1]) : x[2];
      r.title = x[0] + ': ' + teks;
      r.appendChild(el('span', null, x[0]));
      var jalur = el('div', 'kp__jalur'), isi = el('div', 'kp__isian');
      isi.style.width = (maks ? Math.round(100 * x[1] / maks) : 0) + '%';
      jalur.setAttribute('aria-hidden', 'true');
      jalur.appendChild(isi);
      r.appendChild(jalur);
      r.appendChild(el('span', null, teks));
      wadah.appendChild(r);
    });
  }

  function menurutKelas(id) {
    var kelas = $(id) ? $(id).value : '';
    return kelas ? daftar.filter(function (b) { return b.kelas === kelas; }) : daftar;
  }

  /** Angka dan grafik ringkasan; admin bisa menyaringnya per kelas. */
  function gambarAngka() {
    var pilihan = menurutKelas('r-kelas');
    var r = P.ringkas(pilihan);
    var angka = $('angka');
    angka.textContent = '';
    var deret = el('dl', 'strip');
    [['Siswa', r.total], ['Sudah lengkap', r.lengkap], ['Belum lengkap', r.belum]].forEach(function (x) {
      var sel = el('div', 'strip__sel');
      sel.appendChild(el('dt', 'strip__label', x[0]));
      sel.appendChild(el('dd', 'strip__nilai', String(x[1])));
      deret.appendChild(sel);
    });
    angka.appendChild(deret);
    var grafik = $('grafik');
    grafik.textContent = '';
    r.perKelas.forEach(function (g) {
      var wadah = el('div');
      wadah.id = 'g-sementara';
      grafik.appendChild(wadah);
      grafikBatang('g-sementara', [[g.kelas, g.lengkap, g.lengkap + '/' + g.total]], g.total);
      grafik.replaceChild(wadah.firstChild, wadah);
    });
    if (!$('g-kaos')) return;
    var kaos = K.rekapKaos(pilihan);
    grafikBatang('g-kaos', kaos, Math.max.apply(null, kaos.map(function (x) { return x[1]; })));
    grafikBatang('g-sehat', P.hitungKesehatan(pilihan), r.lengkap);
    $('g-setuju-blok').hidden = !adaPersetujuan;
    var setuju = pilihan.filter(function (b) { return b.disetujui_pada; }).length;
    grafikBatang('g-setuju', [['Setuju', setuju], ['Belum', pilihan.length - setuju]], pilihan.length);
  }

  function gambarSehat() {
    var sehat = P.catatanKesehatan(menurutKelas('sehat-kelas'));
    tabel('sehat', ['Nama', 'Kelas', 'Riwayat penyakit', 'Alergi', 'Obat khusus', 'WA orang tua'],
      sehat.map(function (b) { return [b.nama, b.kelas, b.riwayat_penyakit, b.alergi_makanan, b.obat_khusus, K.nomorTampil(b.wa_ortu)]; }));
    $('sehat-kosong').hidden = sehat.length > 0;
  }

  /** Bagian selain tabel peserta; saringan tiap menu berdiri sendiri. */
  function gambarRingkasan() {
    gambarAngka();
    gambarSehat();

    if ($('belum-daftar')) {
      var belum = daftar.filter(function (b) { return !b.lengkap; });
      var ol = $('belum-daftar');
      ol.textContent = '';
      belum.forEach(function (b) { ol.appendChild(el('li', null, b.nama + ' (' + b.kelas + ')')); });
      $('belum-ket').textContent = belum.length ? belum.length + ' siswa belum melengkapi data.' : (daftar.length ? 'Semua siswa sudah lengkap.' : 'Belum ada siswa.');
      $('pesan-teks').value = P.pesanPengingat(daftar);
      $('salin').disabled = !belum.length;
    }
    if ($('cetak-tabel')) {
      tabel('cetak-tabel', ['No', 'Nama', 'Kelas', 'WA siswa', 'Kaos', 'Orang tua/wali', 'WA orang tua'],
        daftar.map(function (b, i) { return [i + 1, b.nama, b.kelas, K.nomorTampil(b.no_wa), b.ukuran_kaos, b.nama_ortu, K.nomorTampil(b.wa_ortu)]; }));
    }
    if ($('rekap')) {
      var kaos = P.kaosPerKelas(daftar, K.UKURAN);
      tabel('rekap', kaos.judul, kaos.baris, true);
    }
  }

  /* ---------- admin: akun siswa ---------- */
  function isiKelasAkun() {
    var s = $('akun-kelas'), ada = {};
    var pilihan = function (nilai, teks) { var o = el('option', null, teks); o.value = nilai; s.appendChild(o); };
    var guru = $('akun-jenis').value === 'guru', nama = [], tanpa = false;
    s.closest('.field').hidden = $('akun-jenis').value === 'admin';
    s.textContent = '';
    pilihan('', 'Semua kelas');
    akun.forEach(function (a) {
      var punya = a.daftarKelas || (a.kelas ? [a.kelas] : []);
      if (!punya.length && $('akun-jenis').value !== 'admin') tanpa = true;
      punya.forEach(function (n) { if (!ada[n]) { ada[n] = true; nama.push(n); } });
    });
    nama.sort(function (x, y) { return x.localeCompare(y, 'id', { numeric: true }); }).forEach(function (n) { pilihan(n, n); });
    if (tanpa) pilihan(K.TANPA_KELAS, guru ? 'Bukan wali' : 'Tanpa kelas');
  }

  /* ---------- admin: PDF akun siswa per kelas (lewat dialog cetak: "Simpan sebagai PDF") ---------- */
  var judulAsli = null;

  /** Lembar memuat sandi: dibuang begitu selesai dicetak atau pindah menu. */
  function bersihkanCetak() {
    var lama = $('cetak-akun');
    if (lama) lama.remove();
    document.body.classList.remove('mode-cetak-akun');
    if (judulAsli !== null) { document.title = judulAsli; judulAsli = null; }
  }

  function lembarKelas(g, sandi) {
    var hal = el('section', 'cetak-akun__hal');
    hal.appendChild(el('p', 'cetak-akun__sekolah', 'SMK Tamansiswa Jetis — Layanan Kunjungan Industri'));
    hal.appendChild(el('h2', null, 'Daftar Akun Siswa — Kelas ' + g.kelas));
    hal.appendChild(el('p', null, 'Alamat masuk: ' + root.location.origin + '/KI/'));
    var t = el('table'), kep = el('thead'), tr = el('tr');
    ['No', 'Nama', 'Nama pengguna', 'Sandi awal'].forEach(function (j) { tr.appendChild(el('th', null, j)); });
    kep.appendChild(tr);
    t.appendChild(kep);
    var badan = el('tbody');
    g.akun.forEach(function (a, i) {
      var r = el('tr');
      [i + 1, a.nama, a.nomor_induk, adaWajib && !a.wajib ? 'sudah diganti' : sandi].forEach(function (v) { r.appendChild(el('td', null, String(v))); });
      badan.appendChild(r);
    });
    t.appendChild(badan);
    hal.appendChild(t);
    hal.appendChild(el('p', 'cetak-akun__catatan', 'Setelah masuk, segera buat sandi sendiri lewat menu Ganti Sandi. Bila sandi sudah diganti, sandi awal di atas tidak berlaku lagi.'));
    return hal;
  }

  function cetakAkun() {
    var sandi = $('pdf-sandi').value.trim();
    var galat = sandi.length < 8 ? 'Ketik sandi awal yang dibagikan (minimal 8 karakter).' : '';
    var kelas = $('akun-kelas').value;
    var kelompok = K.kelompokAkun(K.saringAkun(akunPer.siswa, { kelas: kelas, status: 'aktif' }));
    if (!galat && !kelompok.length) galat = 'Tidak ada akun siswa untuk dicetak.';
    $('pdf-galat').textContent = galat;
    $('pdf-galat').hidden = !galat;
    if (galat) { $('pdf-sandi').focus(); return; }
    bersihkanCetak();
    var wadah = el('div');
    wadah.id = 'cetak-akun';
    kelompok.forEach(function (g) { wadah.appendChild(lembarKelas(g, sandi)); });
    document.body.appendChild(wadah);
    document.body.classList.add('mode-cetak-akun');
    judulAsli = document.title;
    document.title = 'Akun KI - ' + (kelompok.length === 1 ? kelompok[0].kelas : 'semua kelas');
    root.print();
  }

  var adaWajib = false; /* true bila 07-ki-sandi.sql terpasang */
  var adaAkses = false, sayaId = null; /* adaAkses: true bila 10-ki-akses.sql terpasang */

  function tampilStatusSandi() {
    var tampil = adaWajib && $('akun-jenis').value === 'siswa';
    $('akun-sandi-blok').hidden = !tampil;
    if (!tampil) return;
    var aktif = akunPer.siswa.filter(function (a) { return !a.nonaktif; });
    var belum = aktif.filter(function (a) { return a.wajib; }).length;
    $('akun-sandi-ket').textContent = belum ? belum + ' dari ' + aktif.length + ' siswa belum mengganti sandi awal.' : 'Semua siswa sudah mengganti sandi awal.';
  }

  function tampilJenis() {
    $('pdf-blok').hidden = $('akun-jenis').value !== 'siswa';
    akun = akunPer[$('akun-jenis').value];
    isiKelasAkun();
    tampilStatusSandi();
    $('akun-status-blok').hidden = !(adaKelola && ($('akun-jenis').value === 'siswa' || adaAkses));
    gambarAkun();
  }

  function gambarAkun() {
    var cocok = K.saringAkun(akun, { kata: $('akun-cari').value, kelas: $('akun-kelas').value });
    var jenis = $('akun-jenis').value, guru = jenis === 'guru', siswa = jenis === 'siswa', status = adaWajib && siswa;
    if (!$('akun-status-blok').hidden && $('akun-status').value) cocok = K.saringAkun(cocok, { status: $('akun-status').value });
    var saringSandi = status ? $('akun-sandi').value : '';
    if (saringSandi) cocok = cocok.filter(function (a) { return a.wajib === (saringSandi === 'belum'); });
    var kolomKelas = jenis !== 'admin';
    var judul = ['Nama'].concat(kolomKelas ? [guru ? 'Wali kelas' : 'Kelas'] : [], ['Nama pengguna'], status ? ['Sandi'] : [], ['Aksi']);
    tabel('akun-tabel', judul, cocok.map(function (a) {
      var ubah = tombol('Ubah', 'tombol--kecil', function () { dialogUbah(a); });
      ubah.setAttribute('aria-label', 'Ubah akun ' + a.nama);
      var tanda = (a.rangkap ? (jenis === 'admin' ? ' (guru merangkap)' : ' (+ admin)') : '') + (a.nonaktif ? ' (nonaktif)' : '');
      return [a.nama + tanda].concat(kolomKelas ? [a.kelas || '—'] : [], [a.nomor_induk], status ? [a.wajib ? 'Belum diganti' : 'Sudah diganti'] : [], [ubah]);
    }), false, true);
  }

  /* ---------- admin: betulkan nama, pindah kelas, nonaktifkan (09-ki-kelola.sql) ---------- */
  var adaKelola = false, daftarKelasKI = [];

  function muatUlang(teks) {
    $('akun-hasil').textContent = teks;
    $('akun-hasil').hidden = false;
    return Promise.all([muat(), muatWali(), muatAkun()]).catch(function () {
      $('akun-hasil').textContent = teks + ' Muat ulang halaman untuk melihat daftar terbaru.';
    });
  }

  function bidang(id, label, kontrol) {
    var w = el('div', 'field field--lebar'), l = el('label', 'field__label', label);
    l.htmlFor = id;
    kontrol.id = id;
    w.appendChild(l);
    w.appendChild(kontrol);
    return w;
  }

  /** Status guru dan admin baru bisa diubah setelah 10-ki-akses.sql, dan tidak untuk akun sendiri. */
  function bisaStatus(a) { return adaKelola && (a.peranAkun === 'siswa' || (adaAkses && a.id !== sayaId)); }

  /** Satu jendela untuk semua pengaturan akun. Pilihan yang tidak tersedia dijelaskan sebabnya, tidak disembunyikan diam-diam. */
  function dialogUbah(a) {
    var guru = a.peranAkun === 'guru', siswa = a.peranAkun === 'siswa', bernama = a.peranAkun !== 'admin' && adaKelola;
    var diri = a.id === sayaId;
    var dlg = el('dialog', 'dlg kp-ubah');
    dlg.setAttribute('aria-label', 'Ubah akun ' + a.nama);
    var kep = el('div', 'dlg__kepala');
    kep.appendChild(el('h2', 'dlg__judul', 'Ubah akun ' + a.nomor_induk));
    dlg.appendChild(kep);
    var form = el('form', 'dlg__isi');
    form.noValidate = true;
    var nama = el('input', 'field__input field__input--polos');
    nama.type = 'text'; nama.maxLength = 120; nama.autocomplete = 'off'; nama.value = a.nama;
    if (bernama) form.appendChild(bidang('u-nama', 'Nama', nama));
    else form.appendChild(el('p', 'dlg__teks', a.nama));
    var kelas = null, awal = '';
    if (siswa && bernama) {
      kelas = el('select', 'field__input field__input--polos');
      var kosong = el('option', null, '— tidak dipindah —'); kosong.value = ''; kelas.appendChild(kosong);
      daftarKelasKI.forEach(function (k) { var o = el('option', null, k.nama); o.value = k.id; kelas.appendChild(o); if (k.nama === a.kelas) awal = k.id; });
      kelas.value = awal;
      form.appendChild(bidang('u-kelas', 'Kelas', kelas));
    }
    var galat = el('p', 'form-error');
    galat.id = 'u-galat';
    galat.setAttribute('role', 'alert');
    galat.hidden = true;
    function gagal(teks) { galat.textContent = teks; galat.hidden = false; }
    function jalankan(b, janji, berhasil, pesanGalat) {
      galat.hidden = true;
      b.disabled = true;
      janji.then(function () { dlg.close(); return muatUlang(berhasil); }).catch(function (err) { gagal((pesanGalat || K.pesanGalatStatus)(err)); b.disabled = false; });
    }
    /** Bagian berjudul di dalam jendela: { isi, penjelasan(teks), duaLangkah(...) } */
    function seksi(judul) {
      var w = el('div', 'kp-seksi');
      w.appendChild(el('h3', 'kp__sub', judul));
      var tanya = el('p', 'dlg__teks');
      tanya.hidden = true;
      w.appendChild(tanya);
      form.appendChild(w);
      return {
        isi: w,
        penjelasan: function (teks) { w.appendChild(el('p', 'section-note', teks)); },
        /* tombol yang baru bekerja setelah ditekan lagi sesudah penjelasannya tampil */
        duaLangkah: function (teks, kelasTombol, keterangan, teksYakin, kerja) {
          var pertama = tombol(teks, kelasTombol, function () {
            tanya.textContent = keterangan;
            tanya.hidden = false;
            var ya = tombol(teksYakin, 'tombol--bahaya', function () { kerja(ya, tanya); });
            w.replaceChild(ya, pertama);
          });
          w.appendChild(pertama);
        }
      };
    }

    var sandi = seksi('Sandi');
    sandi.duaLangkah('Ganti sandi', '', 'Sandi lama ' + a.nama + ' tidak berlaku lagi. Sandi baru dibuat acak dan hanya ditampilkan sekali.', 'Ya, ganti', function (ya, tanya) {
      galat.hidden = true;
      ya.disabled = true;
      var baru = P.sandiAcak();
      K.gantiSandi(root.KIAuth.klien(), a.id, baru).then(function () {
        var teks = 'Sandi baru ' + a.nama + ' — nama pengguna: ' + a.nomor_induk + ', sandi: ' + baru + '. Catat sekarang; tidak ditampilkan lagi.';
        tanya.textContent = teks;
        ya.remove();
        $('akun-hasil').textContent = teks;
        $('akun-hasil').hidden = false;
        if (adaWajib && siswa) { a.wajib = true; tampilStatusSandi(); }
        gambarAkun();
      }).catch(function (err) { gagal(K.pesanGalat(err)); ya.disabled = false; });
    });

    var status = seksi('Status akun');
    if (bisaStatus(a)) {
      if (a.nonaktif) {
        var aktifkan = tombol('Aktifkan lagi', '', function () {
          jalankan(aktifkan, K.aktifkanAkun(root.KIAuth.klien(), a.id, true), 'Akun ' + a.nama + ' diaktifkan lagi.');
        });
        status.isi.appendChild(aktifkan);
      } else {
        status.duaLangkah('Nonaktifkan akun', 'tombol--bahaya-teks',
          a.nama + (siswa ? ' tidak bisa masuk lagi dan keluar dari daftar peserta KI.' : ' tidak bisa masuk lagi, di KI maupun PKL.') + ' Datanya tidak dihapus, dan akun bisa diaktifkan lagi.',
          'Ya, nonaktifkan', function (ya) { jalankan(ya, K.aktifkanAkun(root.KIAuth.klien(), a.id, false), 'Akun ' + a.nama + ' dinonaktifkan.'); });
      }
    } else if (!adaKelola) status.penjelasan('Status akun belum bisa diubah: 09-ki-kelola.sql belum terbaca di database.');
    else if (diri) status.penjelasan('Ini akun Anda sendiri, jadi statusnya tidak bisa diubah dari sini.');
    else status.penjelasan('Status akun guru dan admin belum bisa diubah: 10-ki-akses.sql belum terbaca di database.');

    var hak = seksi('Hak akses');
    if (siswa) hak.penjelasan('Akun siswa tidak bisa diberi hak admin.');
    else if (!guru) hak.penjelasan('Akun ini sudah admin.');
    else if (!adaAkses) hak.penjelasan('Hak admin belum bisa diatur: 10-ki-akses.sql belum terbaca di database.');
    else if (diri) hak.penjelasan('Hak akses akun sendiri tidak bisa diubah.');
    else if (a.nonaktif) hak.penjelasan('Aktifkan akunnya dulu sebelum diberi hak admin.');
    else {
      var beri = !a.rangkap;
      hak.duaLangkah(beri ? 'Beri akses admin' : 'Cabut akses admin', beri ? 'tombol--utama' : 'tombol--bahaya-teks',
        beri ? a.nama + ' akan bisa membuka panel admin KI dan superadmin PKL: melihat data pribadi dan kesehatan semua siswa serta mengelola semua akun, termasuk akun admin. Ia tetap guru.'
          : a.nama + ' tidak bisa membuka panel admin lagi. Akun gurunya tetap seperti biasa.',
        beri ? 'Ya, beri akses' : 'Ya, cabut', function (ya) {
          jalankan(ya, K.aturAksesAdmin(root.KIAuth.klien(), a.id, beri), 'Akses admin ' + a.nama + (beri ? ' diberikan. Ia membukanya lewat tautan Panel Admin di panel guru.' : ' dicabut.'));
        });
    }

    form.appendChild(galat);
    var kaki = el('div', 'dlg__kaki');
    kaki.appendChild(tombol('Tutup', '', function () { dlg.close(); }));
    var simpan = el('button', 'tombol tombol--utama', 'Simpan');
    simpan.type = 'submit';
    if (bernama) kaki.appendChild(simpan);
    form.appendChild(kaki);
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (!bernama) return;
      var baru = nama.value.trim();
      if (!baru) { gagal('Nama wajib diisi.'); nama.focus(); return; }
      var pindahKe = kelas && kelas.value !== awal ? kelas.value : '';
      jalankan(simpan, K.ubahAkun(root.KIAuth.klien(), a.id, baru, pindahKe), 'Perubahan akun ' + baru + ' disimpan.', K.pesanGalatUbah);
    });
    dlg.appendChild(form);
    dlg.addEventListener('close', function () { dlg.remove(); });
    document.body.appendChild(dlg);
    dlg.showModal();
  }

  /* ---------- admin: tambah akun ---------- */
  var BIDANG_AKUN = ['peran', 'nama', 'pengguna', 'kelas', 'sandi'];
  var penggunaDiketik = false;

  function isiKelasTambah(kelas) {
    var s = $('tambah-kelas'), lama = s.value;
    var pilihan = function (nilai, teks) { var o = el('option', null, teks); o.value = nilai; s.appendChild(o); };
    s.textContent = '';
    pilihan('', '— pilih kelas —');
    kelas.forEach(function (k) { pilihan(k.id, k.nama); });
    s.value = lama;
    if (s.selectedIndex < 0) s.value = '';
  }

  /* Akun admin berkuasa penuh, jadi dibuat hanya setelah ditekan dua kali. */
  var yakinAdmin = false;
  function batalYakin() { yakinAdmin = false; $('tambah-kirim').textContent = 'Tambah akun'; }
  function aturPeran() {
    $('tambah-kelas').closest('.field').hidden = $('tambah-peran').value !== 'siswa';
    $('tambah-admin-ket').hidden = $('tambah-peran').value !== 'admin';
    batalYakin();
  }

  /** Dari menu Peserta: buka formulir di menu Akun, jenis Siswa, kelas mengikuti saringan. */
  function bukaTambahPeserta() {
    var kelas = $('f-kelas').value;
    $('tambah-peran').value = 'siswa';
    aturPeran();
    $('tambah-kelas').value = '';
    Array.prototype.forEach.call($('tambah-kelas').options, function (o) { if (kelas && o.textContent === kelas) o.selected = true; });
    $('form-akun').closest('details').open = true;
    // Fokus menunggu bagian Akun tampil; pendengar ini berjalan setelah milik panel.
    root.addEventListener('hashchange', function () { $('tambah-nama').focus(); }, { once: true });
    root.location.hash = '#akun';
  }

  function tambahAkun(ev) {
    ev.preventDefault();
    var isian = {};
    BIDANG_AKUN.forEach(function (k) { isian[k] = $('tambah-' + k).value; });
    var h = K.validasiAkun(isian);
    BIDANG_AKUN.forEach(function (k) {
      $('et-' + k).textContent = h.galat[k] || '';
      $('et-' + k).hidden = !h.galat[k];
      $('tambah-' + k).setAttribute('aria-invalid', h.galat[k] ? 'true' : 'false');
    });
    $('tambah-galat').hidden = true;
    $('tambah-ok').hidden = true;
    if (!h.ok) { batalYakin(); $('tambah-' + Object.keys(h.galat)[0]).focus(); return; }
    if (h.nilai.peran === 'admin' && !yakinAdmin) { yakinAdmin = true; $('tambah-kirim').textContent = 'Ya, buat admin'; return; }
    yakinAdmin = false;
    var tombolKirim = $('tambah-kirim');
    tombolKirim.disabled = true;
    tombolKirim.textContent = 'Menambahkan…';
    var n = h.nilai;
    K.tambahAkun(root.KIAuth.klien(), n).then(function () {
      ['nama', 'pengguna', 'sandi'].forEach(function (k) { $('tambah-' + k).value = ''; });
      penggunaDiketik = false;
      $('akun-jenis').value = n.peran;
      $('akun-cari').value = '';
      $('tambah-ok').textContent = 'Akun ' + n.peran + ' ' + n.nama + ' dibuat. Nama pengguna: ' + n.pengguna + '.';
      $('tambah-ok').hidden = false;
      return Promise.all([muat(), muatWali(), muatAkun()]).catch(function () {
        $('tambah-ok').textContent += ' Muat ulang halaman untuk melihat daftar terbaru.';
      });
    }).catch(function (err) {
      $('tambah-galat').textContent = K.pesanGalatAkun(err);
      $('tambah-galat').hidden = false;
    }).then(function () {
      tombolKirim.disabled = false;
      tombolKirim.textContent = 'Tambah akun';
    });
  }

  async function muatAkun() {
    var klien = root.KIAuth.klien();
    var dua = await Promise.all([K.akunSiswa(klien), K.akunGuru(klien), K.daftarWajibSandi(klien), K.daftarNonaktif(klien), K.akunAdmin(klien), K.daftarAksesAdmin(klien)]);
    adaWajib = !!dua[2];
    adaKelola = !!dua[3];
    adaAkses = adaKelola && !!dua[5];
    [['siswa', dua[0]], ['guru', dua[1]], ['admin', dua[4]]].forEach(function (x) {
      x[1].forEach(function (a) {
        a.peranAkun = x[0];
        a.nonaktif = adaKelola && dua[3].indexOf(a.id) !== -1;
        a.rangkap = adaAkses && x[0] === 'guru' && dua[5].indexOf(a.id) !== -1;
      });
    });
    dua[0].forEach(function (a) { a.wajib = adaWajib && dua[2].indexOf(a.id) !== -1; });
    akunPer = { siswa: dua[0], guru: dua[1], admin: dua[4].concat(dua[1].filter(function (a) { return a.rangkap; })) };
    tampilJenis();
  }

  function salin() {
    var kotak = $('pesan-teks');
    var selesai = function () { $('belum-ket').textContent = 'Pesan disalin.'; };
    if (root.navigator.clipboard) root.navigator.clipboard.writeText(kotak.value).then(selesai, function () { kotak.select(); });
    else kotak.select();
  }

  function isiKelas() {
    var ada = {}, nama = [];
    daftar.forEach(function (b) { if (!ada[b.kelas]) { ada[b.kelas] = true; nama.push(b.kelas); } });
    ['f-kelas', 'r-kelas', 'sehat-kelas', 'unduh-kelas'].forEach(function (id) {
      var s = $(id);
      if (!s) return;
      var lama = s.value;
      s.textContent = '';
      var semua = el('option', null, 'Semua kelas'); semua.value = ''; s.appendChild(semua);
      nama.forEach(function (n) { var o = el('option', null, n); o.value = n; s.appendChild(o); });
      s.value = ada[lama] ? lama : '';
    });
  }

  /* ---------- admin: unduhan (mengikuti pilihan kelas pada menu Unduh) ---------- */
  function simpanBerkas(isi, tipe, akhiran, label) {
    var kelas = String(label || '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    var url = URL.createObjectURL(new Blob([isi], { type: tipe }));
    var a = el('a');
    a.href = url;
    a.download = 'ki-data-peserta-' + (kelas ? kelas + '-' : '') + new Date().toISOString().slice(0, 10) + '.' + akhiran;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function unduhCsv() { simpanBerkas('\ufeff' + K.csv(menurutKelas('unduh-kelas')), 'text/csv;charset=utf-8', 'csv', $('unduh-kelas').value); }

  function simpanExcel(pilihan, label) {
    var kaos = P.kaosPerKelas(pilihan, K.UKURAN);
    var sehat = P.catatanKesehatan(pilihan);
    var lembar = [
      { nama: 'Data Peserta', baris: K.barisData(pilihan) },
      { nama: 'Ukuran Kaos', baris: [kaos.judul].concat(kaos.baris) },
      { nama: 'Catatan Kesehatan', baris: [['Nama', 'Kelas', 'Riwayat penyakit', 'Alergi', 'Obat khusus', 'WA orang tua']].concat(
        sehat.map(function (b) { return [b.nama, b.kelas, b.riwayat_penyakit, b.alergi_makanan, b.obat_khusus, K.nomorTampil(b.wa_ortu)]; })) }
    ];
    simpanBerkas(root.KIExcel.buat(lembar), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'xlsx', label);
  }

  function simpanPdf(b, galat, pilihan, label, saringan) {
    galat.hidden = true;
    b.disabled = true;
    root.KIPdf.unduh(pilihan, { kelas: label, saringan: saringan, persetujuan: adaPersetujuan }).catch(function (err) {
      galat.textContent = (err && err.message) || 'PDF gagal dibuat.';
      galat.hidden = false;
    }).then(function () { b.disabled = false; });
  }

  async function muat() {
    daftar = await K.daftarPeserta(root.KIAuth.klien());
    var setuju = await K.daftarPersetujuan(root.KIAuth.klien());
    adaPersetujuan = !!setuju;
    var kapan = {};
    (setuju || []).forEach(function (x) { kapan[x.murid_id] = x.disetujui_pada; });
    daftar.forEach(function (b) { b.disetujui_pada = kapan[b.murid_id] || null; });
    isiKelas();
    $('isi').hidden = false;
    gambar();
    gambarRingkasan();
  }

  /* ---------- admin: wali kelas KI ---------- */
  async function muatWali() {
    var klien = root.KIAuth.klien();
    var data = await Promise.all([K.kelasKI(klien), K.daftarGuru(klien)]);
    var kelas = data[0], guru = data[1];
    var t = $('wali');
    t.textContent = '';
    var kep = el('thead'), tr = el('tr');
    ['Kelas', 'Wali kelas'].forEach(function (j) { var th = el('th', null, j); th.scope = 'col'; tr.appendChild(th); });
    kep.appendChild(tr);
    t.appendChild(kep);
    var badan = el('tbody');
    kelas.forEach(function (k) {
      var r = el('tr');
      r.appendChild(el('td', null, k.nama));
      var td = el('td'), s = el('select', 'field__input field__input--polos');
      s.id = 'wali-' + k.id;
      s.setAttribute('aria-label', 'Wali kelas ' + k.nama);
      var kosong = el('option', null, '— belum ditetapkan —'); kosong.value = ''; s.appendChild(kosong);
      guru.forEach(function (g) { var o = el('option', null, g.nama); o.value = g.id; s.appendChild(o); });
      s.value = k.wali_id || '';
      s.addEventListener('change', function () {
        s.disabled = true;
        K.setWali(klien, k.id, s.value).then(function () {
          $('wali-ket').textContent = 'Wali kelas ' + k.nama + ' disimpan.';
        }).catch(function (err) {
          $('wali-ket').textContent = K.pesanGalat(err);
          s.value = k.wali_id || '';
        }).then(function () { k.wali_id = s.value || null; s.disabled = false; });
      });
      td.appendChild(s);
      r.appendChild(td);
      badan.appendChild(r);
    });
    t.appendChild(badan);
    jadikanKartu(t);
    daftarKelasKI = kelas;
    isiKelasTambah(kelas);
    if (!kelas.length) $('wali-ket').textContent = 'Belum ada kelas KI di tahun ajaran aktif.';
  }

  async function mulai() {
    try {
      var saya = await root.KIAuth.profil();
      if (!saya) { pesan('Sesi berakhir. Silakan keluar lalu masuk lagi.'); $('ringkas').textContent = ''; return; }
      if (saya.peran !== PERAN_HALAMAN) { pindah(K.beranda(saya.peran)); return; }
      admin = PERAN_HALAMAN === 'admin';
      sayaId = saya.id;
      if (saya.rangkap) {
        P.tautan(admin ? 'Panel Guru' : 'Panel Admin', admin ? '/KI/guru/' : '/KI/admin/');
        if (!admin) P.tautan('Kelola Akun', '/KI/admin/#akun');
      }
      await muat();
      if (admin) {
        await muatWali();
        await muatAkun();
      }
    } catch (e) {
      $('ringkas').textContent = '';
      pesan(K.pesanGalat(e));
    }
  }

  ['cari', 'f-kelas', 'f-status'].forEach(function (id) {
    $(id).addEventListener('input', gambar);
    $(id).addEventListener('change', gambar);
  });
  P.pasang(PERAN_HALAMAN, { nama: ((root.AUTH && root.AUTH.sesi()) || {}).nama, keluar: function () { if (root.AUTH) root.AUTH.keluar(); } });
  if ($('unduh')) $('unduh').addEventListener('click', unduhCsv);
  if ($('unduh-excel')) $('unduh-excel').addEventListener('click', function () { simpanExcel(menurutKelas('unduh-kelas'), $('unduh-kelas').value); });
  if ($('unduh-pdf')) $('unduh-pdf').addEventListener('click', function () { simpanPdf($('unduh-pdf'), $('unduh-galat'), menurutKelas('unduh-kelas'), $('unduh-kelas').value, ''); });
  if ($('ekspor-pdf')) {
    $('ekspor-pdf').addEventListener('click', function () { var s = saringanAktif(); simpanPdf($('ekspor-pdf'), $('ekspor-galat'), tersaring(), s.label, s.teks); });
    $('ekspor-excel').addEventListener('click', function () { simpanExcel(tersaring(), saringanAktif().label); });
  }
  if ($('form-akun')) {
    $('form-akun').addEventListener('submit', tambahAkun);
    $('form-akun').addEventListener('input', batalYakin);
    $('tambah-peran').addEventListener('change', aturPeran);
    $('tambah-nama').addEventListener('input', function () { if (!penggunaDiketik) $('tambah-pengguna').value = K.saranPengguna($('tambah-nama').value); });
    $('tambah-pengguna').addEventListener('input', function () { penggunaDiketik = !!$('tambah-pengguna').value; });
  }
  if ($('peserta-tambah')) $('peserta-tambah').addEventListener('click', bukaTambahPeserta);
  if ($('akun-jenis')) $('akun-jenis').addEventListener('change', function () {
    $('tambah-peran').value = $('akun-jenis').value;
    aturPeran();
    $('akun-hasil').hidden = true;
    tampilJenis();
  });
  [['r-kelas', gambarAngka], ['sehat-kelas', gambarSehat]].forEach(function (x) {
    if ($(x[0])) ['input', 'change'].forEach(function (n) { $(x[0]).addEventListener(n, x[1]); });
  });
  if ($('pdf-tombol')) {
    $('pdf-tombol').addEventListener('click', cetakAkun);
    root.addEventListener('afterprint', bersihkanCetak);
    root.addEventListener('hashchange', bersihkanCetak);
  }
  if ($('akun-sandi')) $('akun-sandi').addEventListener('change', gambarAkun);
  if ($('akun-status')) $('akun-status').addEventListener('change', gambarAkun);
  if ($('akun-cari')) $('akun-cari').addEventListener('input', gambarAkun);
  if ($('akun-kelas')) ['input', 'change'].forEach(function (n) { $('akun-kelas').addEventListener(n, gambarAkun); });
  if ($('salin')) $('salin').addEventListener('click', salin);
  if ($('cetak-btn')) $('cetak-btn').addEventListener('click', function () { root.print(); });
  if (root.KISandi) root.KISandi.pasang();
  mulai();
})(window);
