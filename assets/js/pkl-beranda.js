/* ==========================================================================
   Beranda pembimbing (/PKL/pembimbing/): "apa yang perlu saya lakukan sekarang?"
   Tempat PKL yang perlu dikunjungi (dengan jenis kunjungan berikutnya), satu tombol
   Catat kunjungan, dan daftar yang sudah beres. 
   Guru melihat muridnya; panitia (admin) semua. Pembatasan oleh RLS.
   Semua teks dari database lewat textContent.
   Butuh: supabase-js, supabase-config.js, pkl-auth.js, pkl-data.js, pkl-monitor.js,
          pkl-kontrol.js, pkl-catat.js, pkl-kepala.js
   ========================================================================== */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var semua = [];
  var peranSaya = 'pembimbing';
  var timerKabar = null;
  var idSaya = '';

  function el(tag, kelas, teks) {
    var e = document.createElement(tag);
    if (kelas) e.className = kelas;
    if (teks != null) e.textContent = teks;
    return e;
  }

  function hariIni() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function tanggalPendek(iso) {
    if (!iso) return '';
    try { return new Date(iso + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }); } catch (e) { return iso; }
  }

  function kabar(teks, galat) {
    var k = $('kabar');
    k.textContent = teks;
    k.className = 'kabar ' + (galat ? 'kabar--galat' : 'kabar--ok');
    k.hidden = false;
    clearTimeout(timerKabar);
    timerKabar = setTimeout(function () { k.hidden = true; }, galat ? 9000 : 6000);
  }

  function peringatan(item) {
    return PKLKontrol.peringatanMurid(item.murid, item.kunjungan, item.kejadian, hariIni());
  }

  /* ---------- Kartu satu tempat PKL ---------- */
  function daftarNama(g) {
    var w = el('div', 'tugas__pil');
    g.items.forEach(function (it) {
      var a = el('a', 'pil', it.murid.nama);
      a.href = '/PKL/pembimbing/siswa/?id=' + encodeURIComponent(it.murid.id);
      w.appendChild(a);
    });
    return w;
  }

  /* ---------- Ubah data tempat PKL (guru melengkapi alamat, kontak, pendamping) ---------- */
  var ISIAN_TEMPAT = [
    ['alamat', 'Alamat', 'area', 'Dipakai untuk tombol Peta.'],
    ['kontak', 'Kontak (telepon/WhatsApp)', 'tel', 'Dipakai untuk tombol Telepon dan WhatsApp.'],
    ['pendamping', 'Pendamping di tempat', 'teks'],
    ['jabatan_pendamping', 'Jabatan pendamping', 'teks'],
    ['email', 'Email', 'email'],
    ['bidang_usaha', 'Bidang usaha', 'teks', 'Mis. bengkel otomotif, percetakan, konveksi.'],
    ['jam_kerja', 'Jam kerja', 'teks', 'Mis. Senin–Sabtu, 08.00–16.00.']
  ];

  function dialogTempat(g) {
    var tempat = g.tempat;
    var dlg = el('dialog', 'dlg');
    dlg.setAttribute('aria-labelledby', 'dlg-tempat-judul');
    var kep = el('div', 'dlg__kepala');
    var wadahJudul = el('div');
    var h = el('h2', 'dlg__judul', 'Data tempat PKL');
    h.id = 'dlg-tempat-judul';
    wadahJudul.appendChild(h);
    wadahJudul.appendChild(el('p', 'dlg__sub', tempat.nama));
    kep.appendChild(wadahJudul);
    dlg.appendChild(kep);
    dlg.addEventListener('close', function () { dlg.remove(); });

    var form = el('form', 'dlg__isi');
    form.noValidate = true;
    var kontrol = {}, pesan = {};
    ISIAN_TEMPAT.forEach(function (x) {
      var kunci = x[0];
      var k = el('div', 'field field--lebar');
      var lab = el('label', 'field__label', x[1]);
      var input;
      if (x[2] === 'area') {
        input = el('textarea', 'field__input field__input--polos field__input--teks');
        input.rows = 3;
      } else {
        input = el('input', 'field__input field__input--polos');
        input.type = x[2] === 'tel' ? 'text' : (x[2] === 'email' ? 'email' : 'text');
        if (x[2] === 'tel') input.inputMode = 'tel';
        if (x[2] === 'email') input.inputMode = 'email';
        input.autocomplete = 'off';
      }
      input.maxLength = { alamat: 500, kontak: 120, pendamping: 200, jabatan_pendamping: 100, email: 150, bidang_usaha: 200, jam_kerja: 100 }[kunci];
      input.value = tempat[kunci] || '';
      input.id = 'tmp-' + kunci;
      lab.setAttribute('for', input.id);
      k.appendChild(lab);
      k.appendChild(input);
      if (x[3]) k.appendChild(el('p', 'field__bantu', x[3]));
      var e = el('p', 'field__error');
      e.hidden = true;
      e.id = 'tmp-e-' + kunci;
      input.setAttribute('aria-describedby', e.id);
      k.appendChild(e);
      kontrol[kunci] = input;
      pesan[kunci] = e;
      form.appendChild(k);
    });

    var peringatan = el('p', 'draf-info');
    peringatan.hidden = true;
    form.appendChild(peringatan);
    var galat = el('p', 'form-error', '');
    galat.hidden = true;
    galat.setAttribute('role', 'alert');
    form.appendChild(galat);

    var kaki = el('div', 'dlg__kaki');
    var kiri = el('div', 'dlg__kiri');
    var tautan = el('button', 'tombol', 'Tautan untuk DUDI');
    tautan.type = 'button';
    tautan.title = 'Minta pihak DUDI melengkapi datanya sendiri';
    tautan.addEventListener('click', function () { dlg.close(); PKLTautanDudi.buka({ tempat: tempat }); });
    kiri.appendChild(tautan);
    kaki.appendChild(kiri);
    var batal = el('button', 'tombol', 'Batal');
    batal.type = 'button';
    batal.addEventListener('click', function () { dlg.close(); });
    var simpan = el('button', 'tombol tombol--utama', 'Simpan');
    simpan.type = 'submit';
    kaki.appendChild(batal);
    kaki.appendChild(simpan);
    form.appendChild(kaki);
    dlg.appendChild(form);

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var input = {};
      Object.keys(kontrol).forEach(function (k) { input[k] = kontrol[k].value; });
      var v = PKLKontrol.validasiTempat(input);
      Object.keys(pesan).forEach(function (k) { pesan[k].textContent = v.galat[k] || ''; pesan[k].hidden = !v.galat[k]; });
      if (!v.ok) return;
      galat.hidden = true;
      /* peringatan nomor tidak terbaca: tampil sekali, simpan tetap diizinkan pada klik berikutnya */
      if (v.peringatan && peringatan.hidden) {
        peringatan.textContent = v.peringatan;
        peringatan.hidden = false;
        return;
      }
      simpan.disabled = true;
      batal.disabled = true;
      simpan.textContent = 'Menyimpan…';
      PKLData.simpanTempat(tempat.id, v.nilai).then(function (baru) {
        Object.assign(tempat, baru);
        dlg.close();
        kabar('Data ' + tempat.nama + ' disimpan.');
        render();
      }).catch(function (err) {
        galat.textContent = (err && err.message) || 'Data belum bisa disimpan. Coba lagi.';
        galat.hidden = false;
        simpan.disabled = false;
        batal.disabled = false;
        simpan.textContent = 'Simpan';
      });
    });
    document.body.appendChild(dlg);
    dlg.showModal();
  }

  /* ---------- Hubungi tempat: telepon, WhatsApp, peta ---------- */
  function tautanKontakTempat(g) {
    var t = PKLKontrol.tautanKontak(g.tempat);
    if (!t.tel && !t.wa && !t.peta) return null;
    var w = el('div', 'tautan-kontak');
    [['tel', 'Telepon', t.tel], ['wa', 'WhatsApp', t.wa], ['peta', 'Peta', t.peta]].forEach(function (x) {
      if (!x[2]) return;
      var a = el('a', 'tautan-kontak__a', x[1]);
      a.href = x[2];
      if (x[0] !== 'tel') { a.target = '_blank'; a.rel = 'noopener'; }
      w.appendChild(a);
    });
    /* Pesan WhatsApp siap kirim: nama pendamping, tempat, dan murid terisi otomatis */
    if (t.wa) {
      var jam = new Date().getHours();
      var info = { sapaan: jam < 11 ? 'pagi' : jam < 15 ? 'siang' : jam < 18 ? 'sore' : 'malam', pendamping: g.tempat && g.tempat.pendamping, tempat: g.tempat && g.tempat.nama,
        murid: g.items.map(function (it) { return it.murid.nama; }), pembimbing: namaSaya };
      [['kabari', 'Kabari kunjungan'], ['tidak-hadir', 'Tanya kehadiran']].forEach(function (x) {
        var a = el('a', 'tautan-kontak__a', x[1]);
        a.href = PKLKontrol.tautanWaPesan(g.tempat, x[0], info);
        a.target = '_blank'; a.rel = 'noopener';
        w.appendChild(a);
      });
    }
    return w;
  }

  /* ---------- Kontrol murid cepat: ubah langsung tanpa membuka halaman detail ---------- */
  var KONTROL = [['status_pkl', 'Status PKL', 'status_pkl'], ['buku_jurnal', 'Jurnal', 'yn'], ['mou', 'MoU', 'mou'], ['ba', 'BA', 'yn']];

  function kontrolCepat(g) {
    var d = el('details', 'kontrol-cepat');
    var sum = el('summary');
    sum.appendChild(el('span', 'kontrol-cepat__judul', 'Kontrol murid'));
    var jml = el('span', 'tag');
    sum.appendChild(jml);
    d.appendChild(sum);
    function hitung() {
      var n = g.items.filter(function (it) { return PKLKontrol.kontrolBelumLengkap(it.murid).length; }).length;
      jml.textContent = n ? n + ' belum lengkap' : 'Lengkap';
      jml.className = 'tag' + (n ? '' : ' tag--ok');
    }
    hitung();
    g.items.forEach(function (it) {
      var baris = el('div', 'kontrol-cepat__murid');
      baris.appendChild(el('span', 'kontrol-cepat__nama', it.murid.nama));
      var kolom = el('div', 'kontrol-cepat__kolom');
      KONTROL.forEach(function (k) {
        var lab = el('label', 'kontrol-cepat__pilihan');
        lab.appendChild(el('span', 'kontrol-cepat__label', k[1]));
        var s = el('select', 'field__input field__input--polos');
        s.setAttribute('aria-label', k[1] + ' ' + it.murid.nama);
        var kosong = el('option', null, '— belum —');
        kosong.value = '';
        s.appendChild(kosong);
        PKLKontrol.OPSI[k[2]].forEach(function (o) { var op = el('option', null, o); op.value = o; s.appendChild(op); });
        s.value = it.murid[k[0]] || '';
        s.addEventListener('change', function () {
          var nilai = {};
          nilai[k[0]] = s.value || null;
          s.disabled = true;
          PKLData.simpanKontrol(it.murid.id, nilai).then(function (baru) {
            it.murid = Object.assign({}, it.murid, baru);
            hitung();
            kabar('Tersimpan: ' + k[1] + ' ' + it.murid.nama + '.');
          }).catch(function (err) {
            s.value = it.murid[k[0]] || '';
            kabar((err && err.message) || 'Belum bisa menyimpan. Coba lagi.', true);
          }).then(function () { s.disabled = false; });
        });
        lab.appendChild(s);
        kolom.appendChild(lab);
      });
      baris.appendChild(kolom);
      var bpjs = it.murid.bpjs;
      if (bpjs) baris.appendChild(el('span', 'kontrol-cepat__bpjs tag' + (PKLKontrol.peringatanMurid({ bpjs: bpjs }, [], [], '2000-01-01').length ? '' : ' tag--ok'), 'BPJS: ' + bpjs));
      d.appendChild(baris);
    });
    return d;
  }

  function kartu(g, beres) {
    var st = PKLMonitor.statusTempat(g, hariIni());
    var k = el('article', 'tugas' + (beres ? ' tugas--beres' : ''));

    /* kepala: nama tempat, alamat/pendamping, jumlah murid */
    var atas = el('div', 'tugas__atas');
    var judul = el('div', 'tugas__judul');
    judul.appendChild(el('h3', 'tugas__nama', (g.tempat && g.tempat.nama) || 'Tempat PKL'));
    var rincian = g.tempat ? [g.tempat.alamat, g.tempat.pendamping && 'Pendamping: ' + g.tempat.pendamping].filter(Boolean).join(' · ') : '';
    if (rincian) judul.appendChild(el('p', 'tugas__rincian', rincian));
    atas.appendChild(judul);
    atas.appendChild(el('span', 'tugas__jumlah', st.jumlah + ' murid'));
    k.appendChild(atas);

    /* data tempat belum lengkap: ajak guru melengkapi; bila sudah lengkap, cukup tautan kecil untuk mengubah */
    if (!beres && g.tempat) {
      var kurang = PKLKontrol.kelengkapanTempat(g.tempat);
      var ubah = el('button', kurang.length ? 'tombol tombol--kecil' : 'link-btn', kurang.length ? 'Lengkapi data tempat' : 'Ubah data tempat');
      ubah.type = 'button';
      ubah.addEventListener('click', function () { dialogTempat(g); });
      if (kurang.length) {
        var baris = el('div', 'tugas__lengkapi');
        baris.appendChild(el('span', 'tugas__lengkapi-teks', 'Belum ada: ' + kurang.join(', ') + '.'));
        baris.appendChild(ubah);
        k.appendChild(baris);
      } else {
        k.appendChild(ubah);
      }
    }

    if (beres) {
      k.appendChild(el('p', 'tugas__selesai', '✓ Semua murid sudah ditarik'));
      k.appendChild(daftarNama(g));
      return k;
    }

    /* status: kunjungan berikutnya dan terakhir */
    var status = el('div', 'tugas__status');
    var kiri = el('div', 'tugas__status-kiri');
    kiri.appendChild(el('span', 'tugas__label', 'Kunjungan berikutnya'));
    kiri.appendChild(el('strong', null, PKLMonitor.labelBerikutnya(st)));
    status.appendChild(kiri);
    var info = [st.terakhir ? 'Terakhir ' + tanggalPendek(st.terakhir) : 'Belum pernah dikunjungi'];
    var belumTerjun = g.items.filter(function (it) { return !PKLMonitor.kuota(it.kunjungan).penerjunan; }).length;
    if (belumTerjun > 0 && belumTerjun < st.jumlah) info.push(belumTerjun + ' murid belum diterjunkan');
    status.appendChild(el('span', 'tugas__info', info.join(' · ')));
    k.appendChild(status);

    k.appendChild(daftarNama(g));

    var hubungi = tautanKontakTempat(g);
    if (hubungi) k.appendChild(hubungi);

    k.appendChild(kontrolCepat(g));

    var catat = el('button', 'tombol tombol--utama tugas__btn', 'Catat kunjungan');
    catat.type = 'button';
    catat.addEventListener('click', function () {
      PKLCatat.buka({
        grup: g, peran: peranSaya, hariIni: hariIni(),
        onSelesai: function (n, tempat, jenis) { kabar(n + ' kunjungan ' + jenis.toLowerCase() + ' dicatat untuk ' + tempat + '.'); muat(); },
        onAntre: function (n, tempat) { kabar('Tidak ada sinyal. ' + n + ' kunjungan untuk ' + tempat + ' disimpan di HP dan dikirim otomatis saat sinyal kembali.'); }
      });
    });
    k.appendChild(catat);
    return k;
  }

  /* ---------- Tanggapan panitia atas kejadian yang dilaporkan ---------- */
  function kunciDilihat() { return 'pkl-tanggapan-dilihat:' + idSaya; }
  function bacaDilihat() {
    try { return JSON.parse(window.localStorage.getItem(kunciDilihat()) || '{}') || {}; } catch (e) { return {}; }
  }
  function tulisDilihat(o) {
    try { window.localStorage.setItem(kunciDilihat(), JSON.stringify(o)); } catch (e) { /* tanpa penyimpanan: muncul lagi saat dibuka */ }
  }

  function renderTanggapan() {
    var baru = PKLKontrol.tanggapanBaru(semua, bacaDilihat());
    var w = $('tanggapan');
    w.hidden = !baru.length;
    if (!baru.length) return;
    $('tanggapan-judul').textContent = baru.length + ' tanggapan baru dari panitia';
    var ul = $('tanggapan-daftar');
    ul.textContent = '';
    baru.forEach(function (x) {
      var li = el('li');
      var a = el('a', 'perhatian-daftar__nama', x.murid.nama + ' (' + x.murid.kelas + ')');
      a.href = '/PKL/pembimbing/siswa/?id=' + encodeURIComponent(x.murid.id);
      li.appendChild(a);
      li.appendChild(document.createTextNode(' — ' + x.kejadian.kejadian.slice(0, 80) + (x.kejadian.kejadian.length > 80 ? '…' : '')));
      li.appendChild(el('span', 'tanggapan-daftar__isi', 'Tanggapan: ' + x.kejadian.tanggapan_panitia));
      ul.appendChild(li);
    });
    $('tanggapan-baca').onclick = function () {
      var d = bacaDilihat();
      baru.forEach(function (x) { d[x.kejadian.id] = x.kejadian.diubah_pada; });
      tulisDilihat(d);
      renderTanggapan();
    };
  }

  /* ---------- Gambar beranda ---------- */
  /* ---------- Wali kelas: bagian tersendiri di beranda (hanya bagi yang ditetapkan superadmin) ---------- */
  var kelasWalasSaya = [];

  /** Menambahkan "Wali kelas …" pada kalimat ringkas di bawah salam, sekali saja. */
  function ketWalas() {
    var t = $('ringkas-teks');
    if (kelasWalasSaya.length && t.textContent && t.textContent.indexOf('Wali kelas') === -1) {
      t.textContent += ' · Wali kelas ' + kelasWalasSaya.join(', ');
    }
  }

  function kartuWalas(k) {
    var kartu_ = el('article', 'tugas');
    var atas = el('div', 'tugas__atas');
    var judul = el('div', 'tugas__judul');
    judul.appendChild(el('h3', 'tugas__nama', k.kelas));
    judul.appendChild(el('p', 'tugas__rincian', 'Wali kelas' + (k.bimbinganSendiri ? ' · ' + k.bimbinganSendiri + ' murid juga Anda bimbing' : '')));
    atas.appendChild(judul);
    atas.appendChild(el('span', 'tugas__jumlah', k.jumlah + ' murid'));
    kartu_.appendChild(atas);

    if (k.kosong) {
      /* penetapan ada tetapi tidak ada murid yang cocok: jelaskan, jangan diam */
      kartu_.appendChild(el('p', 'tugas__kosong', 'Belum ada murid yang tercatat di kelas ini. Pastikan nama kelas sama dengan kelas pada data murid, atau hubungi Humas.'));
    } else {
      var status = el('div', 'tugas__status');
      var kiri = el('div', 'tugas__status-kiri');
      kiri.appendChild(el('span', 'tugas__label', 'Progres kelas'));
      kiri.appendChild(el('strong', null, k.diterjunkan + ' dari ' + k.jumlah + ' sudah diterjunkan'));
      status.appendChild(kiri);
      status.appendChild(el('span', 'tugas__info', k.belum + ' belum diterjunkan · ' + k.monitoring + ' sedang monitoring · ' + k.selesai + ' sudah ditarik'));
      kartu_.appendChild(status);
    }

    var lihat = el('a', 'tombol tugas__btn', 'Lihat progres kelas');
    lihat.href = PKLWalas.tautanProgres(k.kelas);
    kartu_.appendChild(lihat);
    return kartu_;
  }

  function judulWalas(n) {
    var jt = $('judul-walas');
    jt.textContent = 'Kelas yang saya walasi ';
    jt.appendChild(el('span', 'beranda__jumlah', String(n)));
  }

  function renderWalas(kelas, baris) {
    var ringkas = PKLWalas.gabungKelas(kelas, baris);
    kelasWalasSaya = ringkas.map(function (k) { return k.kelas; });
    walasRingkas = ringkas;
    tampilTombolPdf();
    $('walas').hidden = !ringkas.length;
    $('walas-galat').hidden = true;
    var d = $('walas-daftar');
    d.textContent = '';
    if (!ringkas.length) return;
    judulWalas(ringkas.length);
    ringkas.forEach(function (k) { d.appendChild(kartuWalas(k)); });
    ketWalas();
  }

  /** Penetapan wali kelas ada tetapi progresnya gagal dimuat: tampilkan, jangan disembunyikan. */
  function renderWalasGalat(kelas, err) {
    kelasWalasSaya = kelas.slice();
    walasRingkas = [];
    $('walas').hidden = false;
    judulWalas(kelas.length);
    $('walas-daftar').textContent = '';
    var g = $('walas-galat');
    g.textContent = 'Anda wali kelas ' + kelas.join(', ') + ', tetapi progres kelasnya belum bisa dimuat. ' +
      (err && /migrasi-walas/.test(err.message) ? err.message : 'Periksa koneksi lalu klik Muat ulang.');
    g.hidden = false;
    ketWalas();
  }

  /**
   * Dimuat sekali per sesi (cache); segar = true hanya dari tombol "Muat ulang".
   * Bila penetapan wali kelas tidak bisa dibaca (mis. migrasi belum dijalankan), bagian ini disembunyikan.
   */
  function muatWalas(segar) {
    if (peranSaya !== 'pembimbing' || !PKLData.progresPkl || !PKLData.kelasWalasSaya) return Promise.resolve();
    var opsi = segar ? { segar: true } : undefined;
    return PKLData.kelasWalasSaya(opsi).then(function (kelas) {
      if (!kelas.length) { $('walas').hidden = true; walasRingkas = []; return; }
      return PKLData.progresPkl(opsi).then(
        function (baris) { renderWalas(kelas, baris); },
        function (err) { renderWalasGalat(kelas, err); }
      );
    }).catch(function () { $('walas').hidden = true; walasRingkas = []; });
  }

  /* ---------- Unduh PDF: murid bimbingan, status kunjungan, dan kelas yang diwalasi ---------- */
  var namaSaya = '';
  var walasRingkas = [];

  function tampilTombolPdf() { $('pdf-halaman').hidden = !(semua.length || walasRingkas.length); }

  function barisPdfMurid(it) {
    var ks = it.kunjungan || [];
    var q = PKLMonitor.kuota(ks);
    var pen = ks.filter(function (k) { return (k.jenis || 'monitoring') === 'penerjunan'; }).map(function (k) { return String(k.tanggal).slice(0, 10); }).sort()[0];
    var terbaru = PKLMonitor.terbaru(ks);
    var tahap = q.penarikan ? 'Sudah ditarik' : (q.penerjunan || q.monitoring ? 'Sedang monitoring' : 'Belum diterjunkan');
    var berikut = q.penarikan ? 'Selesai' : (!q.penerjunan && !q.monitoring ? 'Penerjunan' : (q.sisaMonitoring > 0 ? 'Monitoring ke-' + (q.monitoring + 1) : 'Penarikan'));
    var m = it.murid;
    return [it.tempat ? it.tempat.nama : 'Belum punya tempat PKL', m.nama, m.kelas || '', m.status_pkl || '', tahap, pen ? PKLSaring.tglId(pen) : 'Belum',
      q.monitoring + ' dari ' + q.maksMonitoring, terbaru ? PKLSaring.tglId(String(terbaru.tanggal).slice(0, 10)) : 'Belum pernah', berikut, peringatan(it).join('; ')];
  }

  function ambilPdf() {
    var L = window.PKLLaporan;
    var hari = L.hariIniLokal();
    var grup = PKLMonitor.kelompokTempat(semua);
    var baris = [];
    grup.forEach(function (g) { g.items.forEach(function (it) { baris.push(barisPdfMurid(it)); }); });
    var perhatianN = semua.filter(function (it) { return peringatan(it).length > 0; }).length;
    var diterjunkan = semua.filter(function (it) { var q = PKLMonitor.kuota(it.kunjungan); return q.penerjunan || q.monitoring; }).length;
    var bagian = [{ kartu: [['Murid bimbingan', semua.length], ['Tempat PKL', grup.filter(function (g) { return g.kunci; }).length], ['Sudah diterjunkan', diterjunkan], ['Perlu perhatian', perhatianN, perhatianN > 0]] }];
    bagian.push(Object.assign({ judul: 'Murid bimbingan dan status kunjungan' }, L.bagianTabel({
      kepala: ['Tempat PKL', 'Murid', 'Kelas', 'Status PKL', 'Tahap', 'Penerjunan', 'Monitoring', 'Kunjungan terakhir', 'Berikutnya', 'Perlu perhatian'], baris: baris,
      rata: ['kiri', 'kiri', 'tengah', 'kiri', 'kiri', 'tengah', 'tengah', 'tengah', 'kiri', 'kiri'], lebar: [34, 34], warna: { tahap: 4 }, kosong: 'Belum ada murid bimbingan.'
    })));
    if (walasRingkas.length) {
      bagian.push(Object.assign({ judul: 'Kelas yang saya walasi' }, L.bagianTabel({
        kepala: ['Kelas', 'Murid', 'Belum diterjunkan', 'Sedang monitoring', 'Sudah ditarik', 'Keterangan'],
        baris: walasRingkas.map(function (k) { return [k.kelas, k.jumlah, k.belum, k.monitoring, k.selesai, k.kosong ? 'Belum ada murid yang tercatat di kelas ini' : (k.bimbinganSendiri ? k.bimbinganSendiri + ' murid juga Anda bimbing' : '')]; }),
        rata: ['kiri', 'tengah', 'tengah', 'tengah', 'tengah', 'kiri']
      })));
    }
    var periode = PKLData.muatPeriode().catch(function () { return null; });
    return periode.then(function (p) {
      return {
        spec: { id: 'beranda-bimbingan', judul: 'Murid Bimbingan dan Status Kunjungan', subjudul: 'Pembimbing: ' + namaSaya, info: ['Terlambat dikunjungi bila lebih dari 30 hari sejak kunjungan terakhir.'], bagian: bagian },
        opsi: { hariIni: hari, periode: L.periodeDari(p), oleh: namaSaya, pengesahan: peranSaya === 'pembimbing' ? L.pengesahanPembimbing(namaSaya, hari) : undefined }
      };
    });
  }
  if (window.PKLLaporan) window.PKLLaporan.hubungkanTombol($('pdf-halaman'), ambilPdf, function (teks, err) { kabar(teks, err); });

  function render() {
    $('memuat').hidden = true;
    renderTanggapan();
    var grup = PKLMonitor.kelompokTempat(semua);
    var dgnTempat = grup.filter(function (g) { return g.kunci; });
    var tanpa = grup.filter(function (g) { return !g.kunci; })[0];
    var urut = PKLMonitor.urutkanTugas(dgnTempat, hariIni());
    var tugas = urut.filter(function (g) { return !PKLMonitor.statusTempat(g).selesai; });
    var beres = urut.filter(function (g) { return PKLMonitor.statusTempat(g).selesai; });

    $('kosong').hidden = semua.length > 0;
    tampilTombolPdf();
    $('ringkas-teks').textContent = semua.length
      ? semua.length + ' murid · ' + dgnTempat.length + ' tempat PKL' + (tanpa ? ' · ' + tanpa.items.length + ' murid belum punya tempat' : '')
      : 'Belum ada murid bimbingan.';
    ketWalas();

    var terjun = dgnTempat.filter(function (g) { return PKLMonitor.statusTempat(g).semuaDiterjunkan; }).length;
    var perhatianN = semua.filter(function (it) { return peringatan(it).length > 0; }).length;
    var st = $('strip');
    st.hidden = !semua.length;
    st.textContent = '';
    [['Murid', semua.length, false], ['Tempat PKL', dgnTempat.length, false],
      ['Sudah diterjunkan', terjun + ' dari ' + dgnTempat.length, false], ['Perlu perhatian', perhatianN, true]].forEach(function (x) {
      var d = el('div', 'strip__sel');
      var dt = el('dt', 'strip__label');
      if (x[2] && x[1] > 0) dt.appendChild(el('span', 'strip__titik', ''));
      dt.appendChild(document.createTextNode(x[0]));
      d.appendChild(dt);
      d.appendChild(el('dd', 'strip__nilai', String(x[1])));
      st.appendChild(d);
    });

    var bermasalah = semua.filter(function (it) { return peringatan(it).length > 0; });
    var p = $('perhatian');
    p.hidden = !bermasalah.length;
    $('perhatian-judul').textContent = bermasalah.length + ' murid perlu perhatian';
    var lp = $('perhatian-daftar');
    lp.textContent = '';
    bermasalah.forEach(function (it) {
      var li = el('li');
      var a = el('a', 'perhatian-daftar__nama', it.murid.nama + ' (' + it.murid.kelas + ')');
      a.href = '/PKL/pembimbing/siswa/?id=' + encodeURIComponent(it.murid.id);
      li.appendChild(a);
      li.appendChild(document.createTextNode(': ' + peringatan(it).join('; ')));
      lp.appendChild(li);
    });

    var w = $('tugas');
    w.textContent = '';
    var jt = $('judul-tugas');
    jt.hidden = !tugas.length;
    jt.textContent = 'Perlu dikunjungi ';
    jt.appendChild(el('span', 'beranda__jumlah', String(tugas.length)));
    tugas.forEach(function (g) { w.appendChild(kartu(g, false)); });
    if (!tugas.length && dgnTempat.length) w.appendChild(el('p', 'beranda__semua-beres', 'Semua tempat sudah beres. Terima kasih!'));

    var d = $('beres-daftar');
    d.textContent = '';
    $('beres').hidden = !beres.length;
    $('beres-judul').textContent = 'Sudah beres (' + beres.length + ')';
    beres.forEach(function (g) { d.appendChild(kartu(g, true)); });
  }

  function tampilGalat(pesan) {
    var g = $('galat');
    g.textContent = '';
    g.appendChild(document.createTextNode(pesan + ' '));
    var ulang = el('button', 'link-btn', 'Coba lagi');
    ulang.type = 'button';
    ulang.addEventListener('click', muat);
    g.appendChild(ulang);
    g.hidden = false;
  }

  /* Kunjungan yang dicatat saat tanpa sinyal (antrean di HP): dikirim otomatis begitu online. */
  var mengirimAntrean = false;
  function kirimAntrean() {
    if (mengirimAntrean || !window.PKLDraf || !PKLDraf.daftarAntrean) return;
    var daftar = PKLDraf.daftarAntrean();
    if (!daftar.length || (navigator && navigator.onLine === false)) return;
    mengirimAntrean = true;
    var terkirim = 0, ditolak = [];
    daftar.reduce(function (rantai, item) {
      return rantai.then(function () {
        return PKLData.simpanKunjunganBanyak(item.ids, item.nilai, item.atasNama).then(function (n) {
          terkirim += n; PKLDraf.hapusAntrean(item.id);
        }, function (err) {
          if (navigator && navigator.onLine === false) throw err; /* masih tanpa sinyal: coba lagi nanti */
          PKLDraf.hapusAntrean(item.id);
          ditolak.push((err && err.message) || 'ditolak');
        });
      });
    }, Promise.resolve()).then(function () {
      if (terkirim) { kabar(terkirim + ' kunjungan yang tertunda sudah terkirim.'); muat(); }
      if (ditolak.length) kabar('Sebagian kunjungan tertunda tidak bisa dikirim: ' + ditolak[0], true);
    }).catch(function () { /* tetap di antrean */ }).then(function () { mengirimAntrean = false; });
  }
  window.addEventListener('online', kirimAntrean);

  function muat() {
    $('galat').hidden = true;
    muatWalas();
    PKLData.muatPeriode().catch(function () { return null; }).then(function () {
      return PKLData.daftarSiswaBimbingan();
    }).then(function (hasil) {
      semua = hasil;
      render();
    }).catch(function () {
      $('memuat').hidden = true;
      $('ringkas-teks').textContent = '';
      tampilGalat('Tugas belum bisa dimuat. Periksa koneksi Anda.');
    });
  }

  try {
    $('tanggal-hari').textContent = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  } catch (e) { /* tanggal hanya hiasan */ }

  $('walas-muat').addEventListener('click', function () {
    var tombol = $('walas-muat');
    tombol.disabled = true;
    tombol.textContent = 'Memuat…';
    muatWalas(true).then(function () { tombol.disabled = false; tombol.textContent = 'Muat ulang'; });
  });

  PKLAuth.wajibPeran(['pembimbing', 'admin']).then(function (profil) {
    peranSaya = profil.peran;
    idSaya = profil.id || '';
    namaSaya = profil.nama || '';
    var nama = String(profil.nama || profil.nomor_induk || '').split(',')[0].trim();
    $('h-sapa').textContent = nama ? 'Halo, ' + nama : 'Halo';
    $('kepala').hidden = false;
    PKLKepala.pasang(profil);
    muat();
    kirimAntrean();
  });
})();
