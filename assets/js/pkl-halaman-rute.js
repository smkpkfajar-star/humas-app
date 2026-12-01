/* ==========================================================================
   Halaman "Rute hari ini" (/PKL/pembimbing/) — bagian browser.
   Butuh: pkl-auth, pkl-cache, pkl-data, pkl-monitor, pkl-kontrol, pkl-draf, pkl-kepala, pkl-saring, pkl-walas,
   pkl-rute, pkl-langkah. Semua teks dari database masuk lewat textContent.
   ========================================================================== */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var M = PKLMonitor, R = PKLRute, K = PKLKontrol, S = PKLSaring, W = PKLWalas;
  var namaSaya = '', peranSaya = '';
  var timerKabar = null;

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
  function tglPanjang(iso) {
    var b = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    var h = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    var d = new Date(iso + 'T00:00:00');
    return h[d.getDay()] + ', ' + d.getDate() + ' ' + b[d.getMonth()] + ' ' + d.getFullYear();
  }
  function kabar(teks, galat) {
    var k = $(galat ? 'galat' : 'kabar');
    k.textContent = teks;
    k.hidden = !teks;
    clearTimeout(timerKabar);
    if (teks && !galat) timerKabar = setTimeout(function () { k.hidden = true; }, 7000);
  }

  /* ---------- Rute ---------- */
  function tombolTautan(teks, href, luar) {
    var a = el('a', 'rute__aksi-a', teks);
    a.href = href;
    if (luar) { a.target = '_blank'; a.rel = 'noopener'; }
    return a;
  }

  function aksiKontak(g, k) {
    var t = K.tautanKontak(g.tempat);
    if (!t.tel && !t.wa && !t.peta) return;
    var w = el('div', 'rute__aksi');
    if (t.tel) w.appendChild(tombolTautan('Telepon', t.tel, false));
    if (t.wa) w.appendChild(tombolTautan('WhatsApp', t.wa, true));
    if (t.peta) w.appendChild(tombolTautan('Peta', t.peta, true));
    k.appendChild(w);
    if (t.wa) {
      var jam = new Date().getHours();
      var info = { sapaan: jam < 11 ? 'pagi' : jam < 15 ? 'siang' : jam < 18 ? 'sore' : 'malam', pendamping: g.tempat && g.tempat.pendamping, tempat: g.tempat && g.tempat.nama,
        murid: g.items.map(function (it) { return it.murid.nama; }), pembimbing: namaSaya };
      var pesan = el('div', 'rute__pesan');
      pesan.appendChild(el('span', 'rute__pesan-label', 'Pesan WhatsApp siap kirim'));
      var baris = el('div', 'rute__aksi rute__aksi--dua');
      [['kabari', 'Kabari kunjungan'], ['tidak-hadir', 'Tanya kehadiran']].forEach(function (x) {
        baris.appendChild(tombolTautan(x[1], K.tautanWaPesan(g.tempat, x[0], info), true));
      });
      pesan.appendChild(baris);
      k.appendChild(pesan);
    }
  }

  function kartuRute(x, nomor) {
    var g = x.g, st = x.status;
    var k = el('li', 'rute__kartu');
    var atas = el('div', 'rute__atas');
    atas.appendChild(el('span', 'rute__nomor', String(nomor)));
    var judul = el('div', 'rute__judul');
    judul.appendChild(el('h3', 'rute__nama', (g.tempat && g.tempat.nama) || 'Tempat PKL'));
    var rincian = [g.items.length + ' murid', g.tempat && g.tempat.pendamping ? 'Pendamping: ' + g.tempat.pendamping : ''].filter(Boolean).join(' · ');
    judul.appendChild(el('p', 'rute__rincian', rincian));
    atas.appendChild(judul);
    k.appendChild(atas);
    k.appendChild(el('p', 'rute__status rute__status--' + st.tingkat, st.teks));
    var murid = el('ul', 'rute__chips');
    g.items.forEach(function (it) { murid.appendChild(el('li', 'rute__chip', it.murid.nama)); });
    k.appendChild(murid);
    aksiKontak(g, k);
    var mulai = el('button', 'tombol tombol--utama rute__mulai', 'Mulai kunjungan');
    mulai.type = 'button';
    mulai.addEventListener('click', function () {
      PKLLangkah.buka({
        grup: g, peran: peranSaya, hariIni: hariIni(),
        onSelesai: function (n, tempat, jenis) { kabar(n + ' kunjungan ' + String(jenis).toLowerCase() + ' dicatat untuk ' + tempat + '.'); muat(true); },
        onAntre: function (n, tempat) { kabar('Tidak ada sinyal. ' + n + ' kunjungan untuk ' + tempat + ' disimpan di HP dan dikirim otomatis saat sinyal kembali.'); }
      });
    });
    k.appendChild(mulai);
    return k;
  }

  function gambarStrip(hasil, jumlahMurid) {
    var bahaya = hasil.rute.filter(function (x) { return x.status.tingkat === 'bahaya'; }).length;
    var dl = $('strip');
    dl.textContent = '';
    [['Perlu dikunjungi', hasil.rute.length, false], ['Terlambat', bahaya, true], ['Sudah selesai', hasil.selesai, false], ['Murid bimbingan', jumlahMurid, false]].forEach(function (x) {
      var d = el('div', 'strip__sel');
      var dt = el('dt', 'strip__label');
      if (x[2] && x[1] > 0) dt.appendChild(el('span', 'strip__titik', ''));
      dt.appendChild(document.createTextNode(x[0]));
      d.appendChild(dt);
      d.appendChild(el('dd', 'strip__nilai', String(x[1])));
      dl.appendChild(d);
    });
    dl.hidden = false;
  }

  function gambarRute(daftar) {
    var grup = M.kelompokTempat(daftar);
    var hasil = R.susunRute(grup, hariIni());
    var bahaya = hasil.rute.filter(function (x) { return x.status.tingkat === 'bahaya'; }).length;
    $('ringkas-teks').textContent = daftar.length ? (hasil.rute.length ? 'Urut dari yang paling mendesak. Mulai dari nomor 1.' : 'Tidak ada kunjungan yang perlu dilakukan sekarang.') : '';
    if (daftar.length) gambarStrip(hasil, daftar.length); else $('strip').hidden = true;
    $('bagian-rute').hidden = !daftar.length;
    var ol = $('rute');
    ol.textContent = '';
    hasil.rute.forEach(function (x, i) { ol.appendChild(kartuRute(x, i + 1)); });
    $('rute-kosong').hidden = hasil.rute.length > 0;
    $('rute-kosong').textContent = hasil.tunggu.length ? 'Belum ada jadwal kunjungan yang terbuka hari ini.' : 'Semua tempat sudah selesai dikunjungi. Terima kasih!';
    $('tunggu').hidden = !hasil.tunggu.length;
    if (hasil.tunggu.length) {
      $('tunggu-judul').textContent = hasil.tunggu.length + ' tempat menunggu jadwal dibuka';
      var u = $('tunggu-daftar');
      u.textContent = '';
      hasil.tunggu.forEach(function (x) { u.appendChild(el('li', null, (x.g.tempat && x.g.tempat.nama) || 'Tempat PKL')); });
    }
  }

  /* ---------- Kelas saya (wali kelas) ---------- */
  function gambarKelas(baris, kelasList) {
    var w = $('kelas-isi');
    w.textContent = '';
    var walas = W.barisSebagai(baris, 'walas');
    var ringkas = W.gabungKelas(kelasList, baris);
    ringkas.forEach(function (r) {
      var kt = el('article', 'kelas-kartu');
      var rk = R.ringkasKelasWarna(walas, S.normKelas(r.kelas), S.normKelas, hariIni());
      var atas = el('div', 'kelas-kartu__atas');
      atas.appendChild(el('h3', 'kelas-kartu__nama', r.kelas));
      var tag = el('span', 'kelas-kartu__hitung');
      [['bahaya', 'terlambat'], ['waspada', 'perlu perhatian'], ['aman', 'lancar']].forEach(function (x) {
        if (!rk.hitung[x[0]]) return;
        tag.appendChild(el('span', 'titik titik--' + x[0], rk.hitung[x[0]] + ' ' + x[1]));
      });
      atas.appendChild(tag);
      kt.appendChild(atas);
      if (!rk.murid.length) kt.appendChild(el('p', 'rute__rincian', 'Belum ada murid di kelas ini.'));
      var ul = el('ul', 'kelas-murid');
      rk.murid.forEach(function (m) {
        var li = el('li', 'kelas-murid__baris');
        li.appendChild(el('span', 'titik titik--' + m.status.tingkat + ' titik--kecil', ''));
        var teks = el('span', 'kelas-murid__teks');
        teks.appendChild(el('strong', null, m.b.nama));
        teks.appendChild(el('small', null, [m.status.teks, m.b.tempat_nama].filter(Boolean).join(' · ')));
        li.appendChild(teks);
        ul.appendChild(li);
      });
      kt.appendChild(ul);
      w.appendChild(kt);
    });
  }

  function muatKelas() {
    if (peranSaya !== 'pembimbing') return Promise.resolve();
    return PKLData.progresPkl().then(function (baris) {
      var kelas = W.kelasWalas(baris);
      if (!kelas.length) return PKLData.kelasWalasSaya().then(function (k) { return { baris: baris, kelas: k || [] }; }).catch(function () { return { baris: baris, kelas: [] }; });
      return { baris: baris, kelas: kelas };
    }).then(function (h) {
      if (!h.kelas.length) return;
      $('kelas').hidden = false;
      gambarKelas(h.baris, h.kelas);
    }).catch(function () { /* migrasi wali kelas belum ada: bagian ini tidak tampil */ });
  }

  /* ---------- Antrean kirim saat tanpa sinyal ---------- */
  var mengirim = false;
  function kirimAntrean() {
    if (mengirim || !PKLDraf.daftarAntrean) return;
    var daftar = PKLDraf.daftarAntrean();
    if (!daftar.length || navigator.onLine === false) return;
    mengirim = true;
    var terkirim = 0, ditolak = [];
    daftar.reduce(function (rantai, item) {
      return rantai.then(function () {
        return PKLData.simpanKunjunganBanyak(item.ids, item.nilai, item.atasNama).then(function (n) {
          terkirim += n; PKLDraf.hapusAntrean(item.id);
        }, function (err) {
          if (navigator.onLine === false) throw err;
          PKLDraf.hapusAntrean(item.id);
          ditolak.push((err && err.message) || 'ditolak');
        });
      });
    }, Promise.resolve()).then(function () {
      if (terkirim) { kabar(terkirim + ' kunjungan yang tertunda sudah terkirim.'); muat(true); }
      if (ditolak.length) kabar('Sebagian kunjungan tertunda tidak bisa dikirim: ' + ditolak[0], true);
    }).catch(function () { /* tetap di antrean */ }).then(function () { mengirim = false; });
  }
  window.addEventListener('online', kirimAntrean);

  /* ---------- Muat ---------- */
  function muat(segar) {
    return PKLData.muatPeriode().catch(function () { return null; }).then(function () {
      return PKLData.daftarSiswaBimbingan(segar ? { segar: true } : undefined);
    }).then(function (daftar) {
      $('memuat').hidden = true;
      $('isi-halaman').hidden = false;
      $('kosong').hidden = daftar.length > 0;
      $('galat').hidden = true;
      gambarRute(daftar);
      return muatKelas();
    }).catch(function () {
      $('memuat').hidden = true;
      kabar('Data belum bisa dimuat. Periksa koneksi Anda lalu muat ulang halaman.', true);
    });
  }

  $('tanggal-hari').textContent = tglPanjang(hariIni());
  PKLAuth.wajibPeran(['pembimbing', 'admin']).then(function (profil) {
    peranSaya = profil.peran;
    namaSaya = profil.nama || '';
    var nama = String(profil.nama || profil.nomor_induk || '').split(',')[0].trim();
    $('h-sapa').textContent = nama ? 'Halo, ' + nama : 'Rute hari ini';
    PKLKepala.pasang(profil);
    muat();
    kirimAntrean();
  });
})();
