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

  function kabar(teks) {
    var k = $('kabar');
    k.textContent = teks;
    k.className = 'kabar kabar--ok';
    k.hidden = false;
    clearTimeout(timerKabar);
    timerKabar = setTimeout(function () { k.hidden = true; }, 6000);
  }

  function peringatan(item) {
    return PKLKontrol.peringatanMurid(item.murid, item.kunjungan, item.kejadian, hariIni());
  }

  /* ---------- Kartu satu tempat PKL ---------- */
  function daftarNama(g) {
    var p = el('p', 'tugas__murid');
    g.items.forEach(function (it, i) {
      if (i) p.appendChild(document.createTextNode(', '));
      var a = el('a', 'tugas__murid-link', it.murid.nama);
      a.href = '/PKL/pembimbing/siswa/?id=' + encodeURIComponent(it.murid.id);
      p.appendChild(a);
    });
    return p;
  }

  function kartu(g, beres) {
    var st = PKLMonitor.statusTempat(g);
    var k = el('article', 'tugas' + (beres ? ' tugas--beres' : ''));
    var atas = el('div', 'tugas__atas');
    var judul = el('div', 'tugas__judul');
    judul.appendChild(el('h3', 'tugas__nama', (g.tempat && g.tempat.nama) || 'Tempat PKL'));
    var rincian = g.tempat ? [g.tempat.alamat, g.tempat.pendamping && 'Pendamping: ' + g.tempat.pendamping].filter(Boolean).join(' · ') : '';
    if (rincian) judul.appendChild(el('p', 'tugas__rincian', rincian));
    atas.appendChild(judul);
    atas.appendChild(el('span', 'tugas__jumlah', st.jumlah + ' murid'));
    k.appendChild(atas);

    if (beres) {
      k.appendChild(el('p', 'tugas__berikut tugas__berikut--ok', '✓ Semua murid sudah ditarik'));
      k.appendChild(daftarNama(g));
      return k;
    }

    var berikut = el('p', 'tugas__berikut');
    berikut.appendChild(el('span', 'tugas__label', 'Berikutnya'));
    berikut.appendChild(el('strong', null, PKLMonitor.labelBerikutnya(st)));
    k.appendChild(berikut);

    var info = [];
    info.push(st.terakhir ? 'Terakhir dikunjungi ' + tanggalPendek(st.terakhir) : 'Belum pernah dikunjungi');
    var belumTerjun = g.items.filter(function (it) { return !PKLMonitor.kuota(it.kunjungan).penerjunan; }).length;
    if (belumTerjun > 0 && belumTerjun < st.jumlah) info.push(belumTerjun + ' murid belum diterjunkan');
    k.appendChild(el('p', 'tugas__info', info.join(' · ')));
    k.appendChild(daftarNama(g));

    var catat = el('button', 'tombol tombol--utama tugas__btn', 'Catat kunjungan');
    catat.type = 'button';
    catat.addEventListener('click', function () {
      PKLCatat.buka({
        grup: g, peran: peranSaya, hariIni: hariIni(),
        onSelesai: function (n, tempat, jenis) { kabar(n + ' kunjungan ' + jenis.toLowerCase() + ' dicatat untuk ' + tempat + '.'); muat(); }
      });
    });
    k.appendChild(catat);
    return k;
  }

  /* ---------- Gambar beranda ---------- */
  function render() {
    $('memuat').hidden = true;
    var grup = PKLMonitor.kelompokTempat(semua);
    var dgnTempat = grup.filter(function (g) { return g.kunci; });
    var tanpa = grup.filter(function (g) { return !g.kunci; })[0];
    var urut = PKLMonitor.urutkanTugas(dgnTempat);
    var tugas = urut.filter(function (g) { return !PKLMonitor.statusTempat(g).selesai; });
    var beres = urut.filter(function (g) { return PKLMonitor.statusTempat(g).selesai; });

    $('kosong').hidden = semua.length > 0;
    $('ringkas-teks').textContent = semua.length
      ? semua.length + ' murid · ' + dgnTempat.length + ' tempat PKL' + (tanpa ? ' · ' + tanpa.items.length + ' murid belum punya tempat' : '')
      : 'Belum ada murid bimbingan.';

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
    $('judul-tugas').hidden = !tugas.length;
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

  function muat() {
    $('galat').hidden = true;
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

  PKLAuth.wajibPeran(['pembimbing', 'admin']).then(function (profil) {
    peranSaya = profil.peran;
    var nama = String(profil.nama || profil.nomor_induk || '').split(',')[0].trim();
    $('h-sapa').textContent = nama ? 'Halo, ' + nama : 'Halo';
    PKLKepala.pasang(profil);
    muat();
  });
})();
