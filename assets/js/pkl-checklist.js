/* ==========================================================================
   Panel pembimbing (/PKL/pembimbing/) — window.PKLChecklist
   Sistem checklist untuk pembimbing: setiap murid bimbingan punya daftar centang.
     #bimbingan : penerjunan, monitoring, penarikan  -> tombol Catat (kunjungan langkah demi langkah)
     #data      : status PKL, jurnal, MoU, BA, data tempat PKL -> tombol Lengkapi
     #kelas     : (wali kelas) murid di kelas yang diwalasi, berwarna
   Bagian murni (centang, penyaringan) juga bisa dimuat Node untuk uji (tests/pkl-checklist.test.js).
   Semua teks dari database masuk lewat textContent.
   ========================================================================== */
(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PKLChecklist = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var M = root.PKLMonitor || (typeof require === 'function' ? require('./pkl-monitor.js') : null);
  var K = root.PKLKontrol || (typeof require === 'function' ? require('./pkl-kontrol.js') : null);
  var R = root.PKLRute || (typeof require === 'function' ? require('./pkl-rute.js') : null);
  var BATAS_HARI = 30;

  function isi(v) { return String(v == null ? '' : v).trim(); }

  /** Centang kunjungan satu murid. item: { murid, tempat, kunjungan }. */
  function centangBimbingan(item, hariIni) {
    var q = M.kuota(item.kunjungan || []);
    var tanggal = function (jenis) {
      var k = (item.kunjungan || []).filter(function (x) { return (x.jenis || 'monitoring') === jenis; }).sort(function (a, b) { return a.tanggal < b.tanggal ? 1 : -1; })[0];
      return k ? String(k.tanggal).slice(0, 10) : '';
    };
    var semua = (item.kunjungan || []).map(function (k) { return String(k.tanggal).slice(0, 10); }).sort();
    var terakhir = semua.length ? semua[semua.length - 1] : '';
    var hari = terakhir && hariIni ? R.selisihHari(terakhir, hariIni) : null;
    var monitoringLengkap = q.maksMonitoring > 0 && q.monitoring >= q.maksMonitoring;
    var c = {
      penerjunan: { ya: q.penerjunan, tgl: tanggal('penerjunan') },
      monitoring: { n: q.monitoring, maks: q.maksMonitoring, ya: monitoringLengkap, sebagian: q.monitoring > 0 && !monitoringLengkap },
      penarikan: { ya: q.penarikan, tgl: tanggal('penarikan') },
      terakhir: terakhir, hari: hari,
      terlambat: !q.penarikan && hari != null && hari > BATAS_HARI
    };
    c.lengkap = c.penerjunan.ya && c.monitoring.ya && c.penarikan.ya;
    return c;
  }

  /** Centang kunjungan satu murid dari baris progres_pkl (untuk wali kelas; hanya dilihat). */
  function centangKelas(b, hariIni) {
    var semua = [b.penerjunan_tgl, b.monitoring_terakhir, b.penarikan_tgl].filter(Boolean).map(function (x) { return String(x).slice(0, 10); }).sort();
    var terakhir = semua.length ? semua[semua.length - 1] : '';
    var hari = terakhir && hariIni ? R.selisihHari(terakhir, hariIni) : null;
    var maks = Number(b.monitoring_maks) || 0, n = Number(b.monitoring_jumlah) || 0;
    var penuh = maks > 0 && n >= maks;
    var c = {
      penerjunan: { ya: !!b.penerjunan_tgl, tgl: b.penerjunan_tgl ? String(b.penerjunan_tgl).slice(0, 10) : '' },
      monitoring: { n: n, maks: maks, ya: penuh, sebagian: n > 0 && !penuh },
      penarikan: { ya: !!b.penarikan_tgl, tgl: b.penarikan_tgl ? String(b.penarikan_tgl).slice(0, 10) : '' },
      terakhir: terakhir, hari: hari,
      terlambat: !b.penarikan_tgl && hari != null && hari > BATAS_HARI
    };
    c.lengkap = c.penerjunan.ya && c.monitoring.ya && c.penarikan.ya;
    return c;
  }

  /** Centang data satu murid dan tempat PKL-nya. */
  function centangData(item) {
    var m = item.murid || {};
    var belum = K.kontrolBelumLengkap(m);
    var kurangTempat = item.tempat ? K.kelengkapanTempat(item.tempat) : ['Tempat PKL'];
    var c = {
      status: { ya: belum.indexOf('Status PKL') === -1, nilai: isi(m.status_pkl) },
      jurnal: { ya: belum.indexOf('Jurnal') === -1 },
      mou: { ya: belum.indexOf('MoU') === -1 },
      ba: { ya: belum.indexOf('BA') === -1 },
      tempat: { ya: kurangTempat.length === 0, kurang: kurangTempat },
      belum: belum.concat(kurangTempat.length ? ['Data tempat'] : [])
    };
    c.lengkap = c.belum.length === 0;
    return c;
  }

  var STATUS_BIMBINGAN = [
    ['terlambat', 'Terlambat dikunjungi'], ['belum-diterjunkan', 'Belum diterjunkan'], ['belum-pernah', 'Belum pernah dikunjungi'],
    ['monitoring-kurang', 'Monitoring belum penuh'], ['penarikan-belum', 'Belum ditarik']
  ];
  var STATUS_DATA = [
    ['status', 'Status PKL belum diisi'], ['jurnal', 'Jurnal belum'], ['mou', 'MoU belum'], ['ba', 'BA belum'], ['tempat', 'Data tempat kurang']
  ];

  function normKelas(x) { return String(x == null ? '' : x).toLowerCase().replace(/\s+/g, ''); }

  /** Apakah baris cocok dengan penyaring status. bagian 'data' memakai kolom centang data. */
  function cocokStatus(b, status, bagian) {
    if (!status) return true;
    var c = b.c;
    if (bagian === 'data') return c[status] ? !c[status].ya : true;
    if (status === 'terlambat') return !!c.terlambat;
    if (status === 'belum-diterjunkan') return !c.penerjunan.ya;
    if (status === 'belum-pernah') return !c.terakhir;
    if (status === 'monitoring-kurang') return !c.monitoring.ya;
    if (status === 'penarikan-belum') return !c.penarikan.ya;
    return true;
  }

  /**
   * Menyaring baris menurut tab ('semua' | 'belum' | 'lengkap'), kata cari (nama, kelas, tempat),
   * dan opsi { kelas, tempat, status, bagian }.
   */
  function saring(baris, tab, kata, opsi) {
    var q = isi(kata).toLowerCase();
    var o = opsi || {};
    return (baris || []).filter(function (b) {
      if (tab === 'belum' && b.c.lengkap) return false;
      if (tab === 'lengkap' && !b.c.lengkap) return false;
      var m = b.item.murid || {};
      var tempat = (b.item.tempat && b.item.tempat.nama) || '';
      if (o.kelas && normKelas(m.kelas) !== normKelas(o.kelas)) return false;
      if (o.tempat && tempat !== o.tempat) return false;
      if (!cocokStatus(b, o.status, o.bagian)) return false;
      if (!q) return true;
      return [m.nama, m.kelas, tempat].some(function (x) { return String(x || '').toLowerCase().indexOf(q) !== -1; });
    });
  }

  /** Progres keseluruhan untuk grafik batang: [{ label, n, total }]. */
  function ringkasProgres(baris, bagian) {
    var n = baris.length;
    var hitung = function (f) { return baris.filter(f).length; };
    if (bagian === 'data') {
      return [
        { label: 'Status PKL terisi', n: hitung(function (b) { return b.c.status.ya; }), total: n },
        { label: 'Jurnal', n: hitung(function (b) { return b.c.jurnal.ya; }), total: n },
        { label: 'MoU', n: hitung(function (b) { return b.c.mou.ya; }), total: n },
        { label: 'BA', n: hitung(function (b) { return b.c.ba.ya; }), total: n },
        { label: 'Data tempat PKL', n: hitung(function (b) { return b.c.tempat.ya; }), total: n }
      ];
    }
    var mon = 0, monMaks = 0;
    baris.forEach(function (b) { mon += b.c.monitoring.n; monMaks += b.c.monitoring.maks; });
    return [
      { label: 'Penerjunan', n: hitung(function (b) { return b.c.penerjunan.ya; }), total: n },
      { label: 'Monitoring', n: mon, total: monMaks },
      { label: 'Penarikan', n: hitung(function (b) { return b.c.penarikan.ya; }), total: n }
    ];
  }

  /** Murid yang paling perlu perhatian: terlambat (terlama dulu), lalu belum pernah dikunjungi. */
  function perluPerhatian(baris, maks) {
    var telat = baris.filter(function (b) { return b.c.terlambat; }).sort(function (a, c) { return c.c.hari - a.c.hari; })
      .map(function (b) { return { b: b, alasan: 'Terlambat ' + b.c.hari + ' hari' }; });
    var baru = baris.filter(function (b) { return !b.c.terakhir && !b.c.penarikan.ya; }).map(function (b) { return { b: b, alasan: 'Belum pernah dikunjungi' }; });
    return telat.concat(baru).slice(0, maks || 5);
  }

  /** Pembagian murid untuk donat: lengkap / sebagian (sudah ada kemajuan) / belum. */
  function bagiStatus(baris, bagian) {
    var r = { lengkap: 0, sebagian: 0, belum: 0 };
    baris.forEach(function (b) {
      var c = b.c;
      if (c.lengkap) { r.lengkap++; return; }
      var maju = bagian === 'data'
        ? (c.status.ya || c.jurnal.ya || c.mou.ya || c.ba.ya || c.tempat.ya)
        : (c.penerjunan.ya || c.monitoring.n > 0 || c.penarikan.ya);
      if (maju) r.sebagian++; else r.belum++;
    });
    return r;
  }

  var BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  /** Jumlah kunjungan per bulan untuk n bulan terakhir (berakhir pada bulan hariIni): [{ kunci, label, jumlah }]. */
  function kunjunganPerBulan(items, hariIni, n) {
    var jumlah = n || 6;
    var y = Number(String(hariIni).slice(0, 4)), m = Number(String(hariIni).slice(5, 7)) - 1;
    var daftar = [];
    for (var i = jumlah - 1; i >= 0; i--) {
      var mm = m - i, yy = y;
      while (mm < 0) { mm += 12; yy--; }
      daftar.push({ kunci: yy + '-' + String(mm + 1).padStart(2, '0'), label: BULAN[mm], jumlah: 0 });
    }
    var peta = {};
    daftar.forEach(function (d) { peta[d.kunci] = d; });
    (items || []).forEach(function (it) {
      (it.kunjungan || []).forEach(function (k) { var d = peta[String(k.tanggal).slice(0, 7)]; if (d) d.jumlah++; });
    });
    return daftar;
  }

  function hitungTab(baris) {
    var h = { semua: baris.length, belum: 0, lengkap: 0 };
    baris.forEach(function (b) { if (b.c.lengkap) h.lengkap++; else h.belum++; });
    return h;
  }

  var api = { BATAS_HARI: BATAS_HARI, centangBimbingan: centangBimbingan, centangKelas: centangKelas, centangData: centangData, saring: saring, hitungTab: hitungTab, ringkasProgres: ringkasProgres, perluPerhatian: perluPerhatian, kunjunganPerBulan: kunjunganPerBulan, bagiStatus: bagiStatus, cocokStatus: cocokStatus, STATUS_BIMBINGAN: STATUS_BIMBINGAN, STATUS_DATA: STATUS_DATA };
  if (typeof document === 'undefined') return api;

  /* ======================= Bagian browser ======================= */
  var S = root.PKLSaring, W = root.PKLWalas;
  var $ = function (id) { return document.getElementById(id); };
  var daftar = [];            /* [{murid, tempat, kunjungan}] */
  var baris_progres = [];     /* baris progres_pkl (wali kelas) */
  var kelasWalasList = [];
  var bagian = 'bimbingan';
  var tab = 'semua';
  var profilSaya = null;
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
  function tglPendek(iso) { var p = String(iso || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] : ''; }
  function kabar(teks, galat) {
    var k = $(galat ? 'galat' : 'kabar');
    k.textContent = teks;
    k.hidden = !teks;
    clearTimeout(timerKabar);
    if (teks && !galat) timerKabar = setTimeout(function () { k.hidden = true; }, 7000);
  }
  function dariHash() {
    var h = String(root.location.hash || '').replace('#', '');
    return h === 'data' || h === 'kelas' ? h : 'bimbingan';
  }

  /* ---------- sel centang ---------- */
  function sel(ya, teks, sebagian) {
    var td = el('td');
    var s = el('span', 'cek ' + (ya ? 'cek--ya' : sebagian ? 'cek--sebagian' : 'cek--tidak'));
    s.appendChild(el('span', 'cek__tanda', ya ? '✓' : sebagian ? '◐' : '○'));
    if (teks) s.appendChild(el('span', 'cek__teks', teks));
    s.setAttribute('aria-label', (ya ? 'Sudah' : sebagian ? 'Sebagian' : 'Belum') + (teks ? ': ' + teks : ''));
    td.appendChild(s);
    return td;
  }

  var KOLOM = {
    bimbingan: ['Murid', 'Kelas', 'Tempat PKL', 'Penerjunan', 'Monitoring', 'Penarikan', 'Terakhir dikunjungi'],
    kelas: ['Murid', 'Kelas', 'Pembimbing', 'Tempat PKL', 'Penerjunan', 'Monitoring', 'Penarikan', 'Terakhir dikunjungi'],
    data: ['Murid', 'Kelas', 'Status PKL', 'Jurnal', 'MoU', 'BA', 'Data tempat PKL']
  };

  function barisTabel() {
    if (bagian === 'kelas') {
      return W.barisSebagai(baris_progres, 'walas').map(function (b) {
        return { item: { murid: { nama: b.nama, kelas: b.kelas }, tempat: { nama: b.tempat_nama }, pembimbing: b.pembimbing_nama }, c: centangKelas(b, hariIni()) };
      });
    }
    return daftar.map(function (item) {
      return { item: item, c: bagian === 'data' ? centangData(item) : centangBimbingan(item, hariIni()) };
    });
  }

  function opsiSaring() { return { kelas: $('f-kelas').value, tempat: $('f-tempat').value, status: $('f-status').value, bagian: bagian }; }

  function gambarTabel() {
    var semua = barisTabel();
    var kata = $('cari').value;
    var h = hitungTab(saring(semua, 'semua', kata, opsiSaring()));
    ['semua', 'belum', 'lengkap'].forEach(function (t) {
      var b = document.querySelector('#tabs [data-tab="' + t + '"]');
      if (!b) return;
      b.setAttribute('aria-selected', t === tab ? 'true' : 'false');
      b.tabIndex = t === tab ? 0 : -1;
      b.querySelector('.tab-garis__n').textContent = String(h[t]);
    });
    var tampil = saring(semua, tab, kata, opsiSaring());
    var adaFilter = !!(opsiSaring().kelas || opsiSaring().tempat || opsiSaring().status || kata);
    $('f-reset').hidden = !adaFilter;
    gambarWawasan(semua);
    var t = $('tabel');
    t.textContent = '';
    var kep = el('thead');
    var tr = el('tr');
    KOLOM[bagian].forEach(function (k) { var th = el('th', null, k); th.scope = 'col'; tr.appendChild(th); });
    if (bagian !== 'kelas') {
      var thA = el('th', 'tabel__aksi-kolom', 'Aksi');
      thA.scope = 'col';
      tr.appendChild(thA);
    }
    kep.appendChild(tr);
    t.appendChild(kep);
    var badan = el('tbody');
    tampil.forEach(function (b) {
      var item = b.item, m = item.murid, c = b.c;
      var r = el('tr', 'tabel__baris');
      var nama = el('td');
      var bn = el('button', 'tabel__buka', m.nama || '(tanpa nama)');
      bn.type = 'button';
      nama.appendChild(bn);
      r.appendChild(nama);
      r.appendChild(el('td', null, m.kelas || ''));
      if (bagian === 'bimbingan' || bagian === 'kelas') {
        if (bagian === 'kelas') r.appendChild(el('td', null, item.pembimbing || '—'));
        r.appendChild(el('td', null, (item.tempat && item.tempat.nama) || '—'));
        r.appendChild(sel(c.penerjunan.ya, c.penerjunan.tgl ? tglPendek(c.penerjunan.tgl) : ''));
        r.appendChild(sel(c.monitoring.ya, c.monitoring.n + '/' + c.monitoring.maks, c.monitoring.sebagian));
        r.appendChild(sel(c.penarikan.ya, c.penarikan.tgl ? tglPendek(c.penarikan.tgl) : ''));
        var tk = el('td');
        if (c.terakhir) {
          tk.appendChild(document.createTextNode(tglPendek(c.terakhir) + ' (' + c.hari + ' hari lalu)'));
          if (c.terlambat) tk.appendChild(el('span', 'lencana lencana--bahaya', 'Terlambat'));
        } else tk.appendChild(el('span', 'tabel__kosong', 'Belum pernah'));
        r.appendChild(tk);
      } else {
        r.appendChild(sel(c.status.ya, c.status.nilai));
        r.appendChild(sel(c.jurnal.ya));
        r.appendChild(sel(c.mou.ya));
        r.appendChild(sel(c.ba.ya));
        r.appendChild(sel(c.tempat.ya, c.tempat.ya ? '' : 'Kurang: ' + c.tempat.kurang.map(function (k) { return (K.LABEL_TEMPAT[k] || k).toLowerCase(); }).join(', ')));
      }
      if (bagian !== 'kelas') {
        var aksi = el('td', 'tabel__aksi-kolom');
        var tb = el('button', 'tombol tombol--kecil' + (c.lengkap ? '' : ' tombol--utama'), bagian === 'data' ? 'Lengkapi' : 'Catat');
        tb.type = 'button';
        tb.setAttribute('aria-label', tb.textContent + ' ' + (m.nama || 'murid'));
        aksi.appendChild(tb);
        r.appendChild(aksi);
        r.addEventListener('click', function () { if (bagian === 'data') dialogLengkapi(item); else mulaiCatat(item); });
      } else r.style.cursor = 'default';
      badan.appendChild(r);
    });
    t.appendChild(badan);
    $('jumlah').textContent = tampil.length === semua.length ? semua.length + ' murid' : tampil.length + ' dari ' + semua.length + ' murid';
    $('tabel-bungkus').hidden = tampil.length === 0;
    $('kosong-saring').hidden = tampil.length > 0 || !semua.length;
    $('kosong-awal').hidden = semua.length > 0;
    $('kosong-awal').querySelector('strong').textContent = bagian === 'kelas' ? 'Belum ada murid di kelas ini' : 'Belum ada murid bimbingan';
    gambarStrip(semua, hitungTab(semua));
  }

  /* ---------- Wawasan: satu panel dengan tampilan yang bisa diganti (progres, perlu perhatian, kunjungan per bulan) ---------- */
  var SVGNS = 'http://www.w3.org/2000/svg';
  var tampilanW = {};   /* tampilan terpilih per bagian, bertahan saat tabel digambar ulang */
  function svg(tag, atr) {
    var e = document.createElementNS(SVGNS, tag);
    Object.keys(atr || {}).forEach(function (k) { e.setAttribute(k, atr[k]); });
    return e;
  }

  /** Donat: tiga ruas (lengkap hijau, sebagian kuning, belum abu) dengan persen lengkap di tengah. */
  function donat(bagi, total) {
    var wadah = el('div', 'donat');
    var s = svg('svg', { viewBox: '0 0 120 120', 'class': 'donat__svg', role: 'img', 'aria-label': bagi.lengkap + ' dari ' + total + ' murid lengkap' });
    var R_ = 46, K_ = 2 * Math.PI * R_;
    s.appendChild(svg('circle', { cx: 60, cy: 60, r: R_, fill: 'none', stroke: '#EEF0F2', 'stroke-width': 14 }));
    var ruas = [['lengkap', '#16A34A'], ['sebagian', '#F2B53A'], ['belum', '#D4D4D8']];
    var mulai = 0;
    ruas.forEach(function (r) {
      var n = bagi[r[0]];
      if (!n || !total) return;
      var panjang = (n / total) * K_;
      var c = svg('circle', { cx: 60, cy: 60, r: R_, fill: 'none', stroke: r[1], 'stroke-width': 14, 'stroke-dasharray': Math.max(panjang - 2, 0.5) + ' ' + K_, 'stroke-dashoffset': -mulai, transform: 'rotate(-90 60 60)', 'class': 'donat__ruas' });
      s.appendChild(c);
      mulai += panjang;
    });
    wadah.appendChild(s);
    var tengah = el('div', 'donat__tengah');
    tengah.appendChild(el('strong', null, (total ? Math.round((bagi.lengkap / total) * 100) : 0) + '%'));
    tengah.appendChild(el('span', null, 'lengkap'));
    wadah.appendChild(tengah);
    return wadah;
  }

  function tampilProgres(isiW, semua) {
    var bagi = bagiStatus(semua, bagian);
    var rangka = el('div', 'wprogres');
    var kiri = el('div', 'wprogres__kiri');
    kiri.appendChild(donat(bagi, semua.length));
    var legenda = el('ul', 'legenda');
    [['lengkap', 'Lengkap', '#16A34A'], ['sebagian', 'Sebagian', '#F2B53A'], ['belum', 'Belum mulai', '#D4D4D8']].forEach(function (x) {
      var li = el('li', 'legenda__baris');
      var tt = el('span', 'legenda__titik'); tt.style.background = x[2];
      li.appendChild(tt);
      li.appendChild(el('span', 'legenda__label', x[1]));
      li.appendChild(el('strong', 'legenda__nilai', String(bagi[x[0]])));
      legenda.appendChild(li);
    });
    kiri.appendChild(legenda);
    rangka.appendChild(kiri);
    var kanan = el('div', 'wprogres__kanan');
    var WARNA = ['#171717', '#2563EB', '#16A34A', '#9333EA', '#EA580C'];
    ringkasProgres(semua, bagian).forEach(function (r, i) {
      var persen = r.total ? Math.round((r.n / r.total) * 100) : 0;
      var baris = el('div', 'batang');
      var atas = el('div', 'batang__atas');
      atas.appendChild(el('span', 'batang__label', r.label));
      atas.appendChild(el('span', 'batang__nilai', r.n + ' / ' + r.total + ' · ' + persen + '%'));
      baris.appendChild(atas);
      var jalur = el('div', 'batang__jalur');
      jalur.setAttribute('role', 'img');
      jalur.setAttribute('aria-label', r.label + ' ' + persen + ' persen');
      var isiB = el('span', 'batang__isi');
      isiB.style.width = persen + '%';
      isiB.style.background = WARNA[i % WARNA.length];
      jalur.appendChild(isiB);
      baris.appendChild(jalur);
      kanan.appendChild(baris);
    });
    rangka.appendChild(kanan);
    isiW.appendChild(rangka);
  }

  function tampilPerhatian(isiW, semua) {
    if (bagian === 'data') {
      var kurang = ringkasProgres(semua, 'data').map(function (r) { return { label: r.label, sisa: r.total - r.n, total: r.total }; })
        .sort(function (a, b) { return b.sisa - a.sisa; });
      var ul = el('ul', 'wdaftar');
      kurang.forEach(function (r) {
        var li = el('li', 'wdaftar__baris');
        var nm = el('span', 'wdaftar__nama');
        nm.appendChild(el('strong', null, r.label));
        nm.appendChild(el('small', null, r.sisa ? r.sisa + ' dari ' + r.total + ' murid belum' : 'Sudah lengkap semua'));
        li.appendChild(nm);
        var ml = el('span', 'wdaftar__lencana' + (r.sisa ? '' : ' wdaftar__lencana--ok'), r.sisa ? String(r.sisa) : '✓');
        li.appendChild(ml);
        ul.appendChild(li);
      });
      isiW.appendChild(ul);
      return;
    }
    var perlu = perluPerhatian(semua, 6);
    if (!perlu.length) {
      var kosong = el('div', 'wkosong');
      kosong.appendChild(el('strong', null, 'Semuanya terkendali'));
      kosong.appendChild(el('p', null, 'Tidak ada murid yang terlambat dikunjungi atau belum pernah dikunjungi.'));
      isiW.appendChild(kosong);
      return;
    }
    var ul2 = el('ul', 'wdaftar');
    perlu.forEach(function (x) {
      var li = el('li', 'wdaftar__baris');
      var tk = el('span', 'wdaftar__nama');
      tk.appendChild(el('strong', null, x.b.item.murid.nama));
      tk.appendChild(el('small', null, ((x.b.item.tempat && x.b.item.tempat.nama) ? x.b.item.tempat.nama + ' · ' : '') + x.alasan));
      li.appendChild(tk);
      var ml = el('span', 'wdaftar__lencana wdaftar__lencana--' + (x.b.c.terlambat ? 'bahaya' : 'waspada'), x.b.c.terlambat ? x.b.c.hari + ' hr' : 'Baru');
      li.appendChild(ml);
      if (bagian === 'bimbingan') {
        var tb = el('button', 'tombol tombol--kecil', 'Catat');
        tb.type = 'button';
        tb.setAttribute('aria-label', 'Catat kunjungan ' + x.b.item.murid.nama);
        tb.addEventListener('click', function () { mulaiCatat(x.b.item); });
        li.appendChild(tb);
      }
      ul2.appendChild(li);
    });
    isiW.appendChild(ul2);
  }

  /** Grafik batang SVG: kunjungan per bulan (6 bulan terakhir) dengan garis bantu dan angka di atas batang. */
  function tampilBulanan(isiW) {
    var data6 = kunjunganPerBulan(daftar, hariIni(), 6);
    var maks = Math.max.apply(null, data6.map(function (d) { return d.jumlah; }).concat([4]));
    var puncak = Math.ceil(maks / 4) * 4;
    var W_ = 420, H_ = 190, kiri = 30, bawah = 26, atas = 14, lebarBatang = 34;
    var area = H_ - bawah - atas;
    var s = svg('svg', { viewBox: '0 0 ' + W_ + ' ' + H_, 'class': 'grafik', role: 'img', 'aria-label': 'Jumlah kunjungan per bulan: ' + data6.map(function (d) { return d.label + ' ' + d.jumlah; }).join(', ') });
    var defs = svg('defs');
    var g = svg('linearGradient', { id: 'gradBatang', x1: 0, y1: 0, x2: 0, y2: 1 });
    g.appendChild(svg('stop', { offset: '0%', 'stop-color': '#2563EB' }));
    g.appendChild(svg('stop', { offset: '100%', 'stop-color': '#93C5FD' }));
    defs.appendChild(g);
    var g2 = svg('linearGradient', { id: 'gradIni', x1: 0, y1: 0, x2: 0, y2: 1 });
    g2.appendChild(svg('stop', { offset: '0%', 'stop-color': '#171717' }));
    g2.appendChild(svg('stop', { offset: '100%', 'stop-color': '#525252' }));
    defs.appendChild(g2);
    s.appendChild(defs);
    [0, 0.5, 1].forEach(function (f) {
      var y = atas + area - f * area;
      s.appendChild(svg('line', { x1: kiri, x2: W_ - 6, y1: y, y2: y, stroke: '#E5E7EB', 'stroke-dasharray': f === 0 ? '0' : '3 4' }));
      var t = svg('text', { x: kiri - 6, y: y + 3, 'text-anchor': 'end', 'class': 'grafik__sumbu' });
      t.textContent = String(Math.round(puncak * f));
      s.appendChild(t);
    });
    var jarak = (W_ - kiri - 6) / data6.length;
    data6.forEach(function (d, i) {
      var tinggi = Math.max(d.jumlah ? 4 : 0, (d.jumlah / puncak) * area);
      var x = kiri + i * jarak + (jarak - lebarBatang) / 2;
      var terakhir = i === data6.length - 1;
      var r = svg('rect', { x: x, y: atas + area - tinggi, width: lebarBatang, height: tinggi, rx: 5, fill: terakhir ? 'url(#gradIni)' : 'url(#gradBatang)', 'class': 'grafik__batang' });
      r.style.animationDelay = (i * 50) + 'ms';
      s.appendChild(r);
      if (d.jumlah) {
        var v = svg('text', { x: x + lebarBatang / 2, y: atas + area - tinggi - 5, 'text-anchor': 'middle', 'class': 'grafik__nilai' });
        v.textContent = String(d.jumlah);
        s.appendChild(v);
      }
      var l = svg('text', { x: x + lebarBatang / 2, y: H_ - 8, 'text-anchor': 'middle', 'class': 'grafik__label' + (terakhir ? ' grafik__label--ini' : '') });
      l.textContent = d.label;
      s.appendChild(l);
    });
    isiW.appendChild(s);
    var total = data6.reduce(function (a, d) { return a + d.jumlah; }, 0);
    isiW.appendChild(el('p', 'wcard__kosong', total + ' kunjungan dalam 6 bulan terakhir. Batang hitam = bulan ini.'));
  }

  function gambarWawasan(semua) {
    var w = $('wawasan');
    w.textContent = '';
    if (!semua.length) { w.hidden = true; return; }
    w.hidden = false;
    var daftarTampilan = bagian === 'data'
      ? [['progres', 'Kelengkapan'], ['perhatian', 'Yang kurang']]
      : bagian === 'kelas' ? [['progres', 'Progres'], ['perhatian', 'Perlu perhatian']]
      : [['progres', 'Progres'], ['perhatian', 'Perlu perhatian'], ['bulanan', 'Per bulan']];
    var pilih = tampilanW[bagian];
    if (!daftarTampilan.some(function (x) { return x[0] === pilih; })) pilih = daftarTampilan[0][0];

    var kartu = el('section', 'wpanel');
    var kep = el('header', 'wpanel__kepala');
    kep.appendChild(el('h3', 'wcard__judul', bagian === 'data' ? 'Ringkasan data' : 'Ringkasan bimbingan'));
    var seg = el('div', 'wsegmen');
    seg.setAttribute('role', 'tablist');
    seg.setAttribute('aria-label', 'Tampilan ringkasan');
    var isiW = el('div', 'wpanel__isi');
    isiW.setAttribute('role', 'tabpanel');
    function render() {
      isiW.textContent = '';
      Array.prototype.forEach.call(seg.children, function (b) { b.setAttribute('aria-selected', b.getAttribute('data-w') === pilih ? 'true' : 'false'); });
      if (pilih === 'progres') tampilProgres(isiW, semua);
      else if (pilih === 'perhatian') tampilPerhatian(isiW, semua);
      else tampilBulanan(isiW);
    }
    daftarTampilan.forEach(function (x) {
      var b = el('button', 'wsegmen__tombol', x[1]);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('data-w', x[0]);
      b.addEventListener('click', function () { pilih = x[0]; tampilanW[bagian] = pilih; render(); });
      seg.appendChild(b);
    });
    kep.appendChild(seg);
    kartu.appendChild(kep);
    kartu.appendChild(isiW);
    w.appendChild(kartu);
    render();
  }

  /* ---------- Penyaring: kelas, tempat PKL, status ---------- */
  function isiOpsi(sel, daftarOpsi, semuaTeks) {
    var nilai = sel.value;
    sel.textContent = '';
    var o0 = el('option', null, semuaTeks); o0.value = ''; sel.appendChild(o0);
    daftarOpsi.forEach(function (x) { var o = el('option', null, Array.isArray(x) ? x[1] : x); o.value = Array.isArray(x) ? x[0] : x; sel.appendChild(o); });
    sel.value = daftarOpsi.some(function (x) { return (Array.isArray(x) ? x[0] : x) === nilai; }) ? nilai : '';
  }

  function isiFilter() {
    var semua = barisTabel();
    var kelas = [], tempat = [];
    semua.forEach(function (b) {
      var k = isi(b.item.murid.kelas), t = isi(b.item.tempat && b.item.tempat.nama);
      if (k && kelas.indexOf(k) === -1) kelas.push(k);
      if (t && tempat.indexOf(t) === -1) tempat.push(t);
    });
    kelas.sort(function (a, c) { return a.localeCompare(c, 'id', { numeric: true }); });
    tempat.sort(function (a, c) { return a.localeCompare(c, 'id'); });
    isiOpsi($('f-kelas'), kelas, 'Semua kelas');
    isiOpsi($('f-tempat'), tempat, 'Semua tempat PKL');
    isiOpsi($('f-status'), bagian === 'data' ? STATUS_DATA : STATUS_BIMBINGAN, 'Semua status');
    $('kelas-pilih').hidden = kelas.length < 2;
    $('tempat-pilih').hidden = bagian === 'data' ? tempat.length < 2 : tempat.length < 2;
  }

  function gambarStrip(semua, h) {
    var dl = $('strip');
    dl.textContent = '';
    var items = bagian === 'data'
      ? [['Murid', semua.length, false], ['Data lengkap', h.lengkap, false], ['Perlu dilengkapi', h.belum, h.belum > 0]]
      : [['Murid', semua.length, false], ['Terlambat dikunjungi', semua.filter(function (b) { return b.c.terlambat; }).length, true], ['Checklist lengkap', h.lengkap, false]];
    items.forEach(function (x) {
      var d = el('div', 'strip__sel');
      var dt = el('dt', 'strip__label');
      if (x[2] && x[1] > 0) dt.appendChild(el('span', 'strip__titik', ''));
      dt.appendChild(document.createTextNode(x[0]));
      d.appendChild(dt);
      d.appendChild(el('dd', 'strip__nilai', String(x[1])));
      dl.appendChild(d);
    });
    dl.hidden = !semua.length;
  }

  /* ---------- catat kunjungan (langkah demi langkah) ---------- */
  function mulaiCatat(item) {
    var kunci = (item.tempat && item.tempat.id) || item.murid.tempat_id || '';
    var teman = daftar.filter(function (x) { return kunci ? ((x.tempat && x.tempat.id) || x.murid.tempat_id) === kunci : x.murid.id === item.murid.id; });
    root.PKLLangkah.buka({
      grup: { kunci: kunci || item.murid.id, tempat: item.tempat, items: teman }, awalMurid: [item.murid.id],
      peran: profilSaya.peran, hariIni: hariIni(),
      onSelesai: function (n, tempat, jenis) { kabar(n + ' kunjungan ' + String(jenis).toLowerCase() + ' dicatat untuk ' + tempat + '.'); muat(true); },
      onAntre: function (n, tempat) { kabar('Tidak ada sinyal. ' + n + ' kunjungan untuk ' + tempat + ' disimpan di HP dan dikirim otomatis saat sinyal kembali.'); }
    });
  }

  /* ---------- lengkapi data murid dan tempat PKL ---------- */
  var URUT_MURID = ['status_pkl', 'tgl_mulai_pkl', 'buku_jurnal', 'tgl_ambil_jurnal', 'penyerahan_resmi', 'tgl_penyerahan', 'mou', 'ba', 'kendala', 'tindak_lanjut'];
  var URUT_TEMPAT = ['alamat', 'kontak', 'pendamping', 'jabatan_pendamping', 'email', 'bidang_usaha', 'jam_kerja'];

  function dialogLengkapi(item) {
    var m = item.murid, t = item.tempat;
    var dlg = el('dialog', 'dlg');
    dlg.setAttribute('aria-label', 'Lengkapi data ' + m.nama);
    var kep = el('div', 'dlg__kepala');
    var jd = el('div');
    jd.appendChild(el('h2', 'dlg__judul', m.nama));
    jd.appendChild(el('p', 'dlg__sub', [m.kelas, t && t.nama].filter(Boolean).join(' · ')));
    kep.appendChild(jd);
    var x = el('button', 'dlg__tutup', '×');
    x.type = 'button'; x.setAttribute('aria-label', 'Tutup');
    x.addEventListener('click', function () { dlg.close(); });
    kep.appendChild(x);
    dlg.appendChild(kep);
    var form = el('form', 'dlg__isi');
    form.noValidate = true;
    var kontrol = {}, ctrlTempat = {}, galat = {};

    function medan(ke, kunci, label, jenis, nilai, opsi, lebar) {
      var w = el('div', 'field' + (lebar ? ' field--lebar' : ''));
      var lab = el('label', 'field__label', label);
      var id = 'lk-' + ke + '-' + kunci;
      lab.setAttribute('for', id);
      var inp;
      if (jenis === 'opsi') {
        inp = el('select', 'field__input field__input--polos');
        var o0 = el('option', null, '— pilih —'); o0.value = ''; inp.appendChild(o0);
        opsi.forEach(function (o) { var op = el('option', null, o); op.value = o; inp.appendChild(op); });
      } else if (jenis === 'teks') {
        inp = el('textarea', 'field__input field__input--teks'); inp.rows = 2;
      } else {
        inp = el('input', 'field__input field__input--polos');
        inp.type = jenis === 'tanggal' ? 'date' : (kunci === 'email' ? 'email' : 'text');
      }
      inp.id = id;
      inp.value = nilai == null ? '' : String(nilai).slice(0, jenis === 'tanggal' ? 10 : 4000);
      var er = el('p', 'field__error'); er.hidden = true;
      galat[ke + kunci] = er;
      w.appendChild(lab); w.appendChild(inp); w.appendChild(er);
      form.appendChild(w);
      return inp;
    }

    form.appendChild(el('h3', 'langkah__tanya', 'Data murid'));
    URUT_MURID.forEach(function (k) {
      var d = K.KOLOM_GURU[k];
      kontrol[k] = medan('m', k, d.nama, d.jenis, m[k], d.jenis === 'opsi' ? K.OPSI[d.opsi] : null, d.jenis === 'teks');
    });
    if (t) {
      form.appendChild(el('h3', 'langkah__tanya', 'Data tempat PKL: ' + t.nama));
      URUT_TEMPAT.forEach(function (k) { ctrlTempat[k] = medan('t', k, K.LABEL_TEMPAT[k], 'teks1', t[k], null, k === 'alamat'); });
    } else {
      form.appendChild(el('p', 'section-note', 'Murid ini belum punya tempat PKL. Hubungi panitia untuk menetapkan tempat.'));
    }
    var gl = el('p', 'form-error'); gl.hidden = true; gl.setAttribute('role', 'alert');
    form.appendChild(gl);
    var kaki = el('div', 'dlg__kaki');
    var batal = el('button', 'tombol', 'Batal'); batal.type = 'button';
    batal.addEventListener('click', function () { dlg.close(); });
    var simpan = el('button', 'tombol tombol--utama', 'Simpan'); simpan.type = 'submit';
    kaki.appendChild(batal); kaki.appendChild(simpan);
    form.appendChild(kaki);
    dlg.appendChild(form);
    dlg.addEventListener('close', function () { dlg.remove(); });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      gl.hidden = true;
      Object.keys(galat).forEach(function (k) { galat[k].hidden = true; });
      var inM = {}; URUT_MURID.forEach(function (k) { inM[k] = kontrol[k].value; });
      var vm = K.validasiKontrol(inM);
      Object.keys(vm.galat).forEach(function (k) { galat['m' + k].textContent = vm.galat[k]; galat['m' + k].hidden = false; });
      var vt = { ok: true, galat: {}, nilai: null };
      if (t) {
        var inT = {}; URUT_TEMPAT.forEach(function (k) { inT[k] = ctrlTempat[k].value; });
        vt = K.validasiTempat(inT);
        Object.keys(vt.galat).forEach(function (k) { galat['t' + k].textContent = vt.galat[k]; galat['t' + k].hidden = false; });
      }
      if (!vm.ok || !vt.ok) { gl.textContent = 'Periksa isian yang ditandai.'; gl.hidden = false; return; }
      simpan.disabled = true; batal.disabled = true; simpan.textContent = 'Menyimpan…';
      var kerja = root.PKLData.simpanKontrol(m.id, vm.nilai).then(function () { return t ? root.PKLData.simpanTempat(t.id, vt.nilai) : null; });
      kerja.then(function () { dlg.close(); kabar('Data ' + m.nama + ' disimpan.'); return muat(true); }).catch(function (err) {
        gl.textContent = (err && err.message) || 'Data belum bisa disimpan. Coba lagi.'; gl.hidden = false;
        simpan.disabled = false; batal.disabled = false; simpan.textContent = 'Simpan';
      });
    });
    document.body.appendChild(dlg);
    dlg.showModal();
  }

  /* ---------- Pantau kelas (wali kelas) ---------- */
  var kelasTerpasang = false;
  function muatKelas() {
    if (profilSaya.peran !== 'pembimbing') return Promise.resolve();
    return root.PKLData.progresPkl().then(function (baris) {
      baris_progres = baris;
      var kelas = W.kelasWalas(baris);
      var ambil = kelas.length ? Promise.resolve(kelas) : root.PKLData.kelasWalasSaya().then(function (k) { return k || []; }).catch(function () { return []; });
      return ambil.then(function (k) {
        if (!k.length) return;
        kelasWalasList = W.gabungKelas(k, baris).map(function (r) { return r.kelas; });
        kelasTerpasang = true;
        root.PKLKepala.tandaiWalas(k);
        tampilBagian();
      });
    }).catch(function () { /* migrasi wali kelas belum ada: bagian ini tidak tampil */ });
  }

  /* ---------- Kolom samping: jadwal kunjungan dari superadmin, tanggapan panitia, pintasan ---------- */
  function tglId(iso) { var p = String(iso || '').slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : ''; }
  function kartuS(judul, ket) {
    var k = el('section', 'scard');
    var kep = el('header', 'scard__kepala');
    kep.appendChild(el('h3', 'scard__judul', judul));
    if (ket) kep.appendChild(el('span', 'scard__ket', ket));
    k.appendChild(kep);
    return k;
  }
  function barisS(utama, kecil, lencana, tingkat) {
    var li = el('li', 'sbaris');
    var t = el('span', 'sbaris__teks');
    t.appendChild(el('strong', null, utama));
    if (kecil) t.appendChild(el('small', null, kecil));
    li.appendChild(t);
    if (lencana) li.appendChild(el('span', 'wdaftar__lencana' + (tingkat ? ' wdaftar__lencana--' + tingkat : ''), lencana));
    return li;
  }

  function gambarSamping() {
    var sm = $('samping');
    sm.textContent = '';
    var hari = hariIni();

    /* jadwal kunjungan yang diatur superadmin */
    var ja = root.PKLMonitor.jadwalAktif(hari);
    var kj = kartuS('Jadwal kunjungan', tglPendek(hari));
    var ul = el('ul', 'sdaftar');
    if (ja.aktif.length) {
      ja.aktif.forEach(function (w) {
        var sisa = R.selisihHari(hari, w.selesai);
        ul.appendChild(barisS(root.PKLMonitor.namaJadwal(w), tglId(w.mulai) + ' – ' + tglId(w.selesai), sisa === 0 ? 'Hari terakhir' : sisa + ' hari lagi', sisa <= 3 ? 'waspada' : 'ok'));
      });
    } else if (!ja.ada) {
      var p = root.PKLMonitor.ambilPeriode();
      ul.appendChild(barisS('Mengikuti masa PKL', tglId(p.mulai) + ' – ' + tglId(p.selesai), 'Terbuka', 'ok'));
    } else {
      ul.appendChild(barisS('Tidak ada jadwal aktif hari ini', 'Kunjungan baru dibuka sesuai jadwal dari superadmin', '', ''));
    }
    if (ja.berikut) {
      var lagi = R.selisihHari(hari, ja.berikut.mulai);
      ul.appendChild(barisS('Berikutnya: ' + root.PKLMonitor.namaJadwal(ja.berikut), 'Mulai ' + tglId(ja.berikut.mulai) + ' – ' + tglId(ja.berikut.selesai), lagi + ' hari lagi', ''));
    }
    kj.appendChild(ul);
    sm.appendChild(kj);

    /* tanggapan panitia atas kejadian yang dilaporkan */
    var tg = [];
    daftar.forEach(function (it) {
      (it.kejadian || []).forEach(function (k) { if (isi(k.tanggapan_panitia)) tg.push({ murid: it.murid, k: k }); });
    });
    tg.sort(function (a, b) { return String(b.k.diubah_pada || b.k.tanggal).localeCompare(String(a.k.diubah_pada || a.k.tanggal)); });
    var kt = kartuS('Tanggapan panitia', tg.length ? tg.length + ' tanggapan' : '');
    if (!tg.length) kt.appendChild(el('p', 'scard__kosong', 'Belum ada tanggapan dari panitia atas kejadian yang Anda laporkan.'));
    var ul2 = el('ul', 'sdaftar');
    tg.slice(0, 4).forEach(function (x) {
      var ring = isi(x.k.tanggapan_panitia);
      ul2.appendChild(barisS(x.murid.nama, ring.length > 110 ? ring.slice(0, 110) + '…' : ring, x.k.status === 'Selesai' ? 'Selesai' : 'Proses', x.k.status === 'Selesai' ? 'ok' : 'waspada'));
    });
    kt.appendChild(ul2);
    sm.appendChild(kt);

    /* pintasan: yang perlu dikerjakan */
    var bimbingan = daftar.map(function (item) { return { item: item, c: centangBimbingan(item, hari) }; });
    var data = daftar.map(function (item) { return { item: item, c: centangData(item) }; });
    var telat = bimbingan.filter(function (b) { return b.c.terlambat; }).length;
    var belumData = data.filter(function (b) { return !b.c.lengkap; }).length;
    var ks = kartuS('Perlu dikerjakan');
    var ul3 = el('ul', 'spintas');
    [['#bimbingan', 'Kunjungan terlambat', telat, telat ? 'bahaya' : 'ok'], ['#data', 'Data belum lengkap', belumData, belumData ? 'waspada' : 'ok']].forEach(function (x) {
      var li = el('li');
      var a = el('a', 'spintas__tautan');
      a.href = '/PKL/pembimbing/' + x[0];
      a.appendChild(el('span', null, x[1]));
      a.appendChild(el('span', 'wdaftar__lencana wdaftar__lencana--' + x[3], x[2] ? String(x[2]) : '✓'));
      li.appendChild(a);
      ul3.appendChild(li);
    });
    ks.appendChild(ul3);
    sm.appendChild(ks);
  }

  /* ---------- tampilan bagian ---------- */
  var JUDUL = {
    bimbingan: ['Checklist bimbingan', 'Centang kunjungan setiap murid bimbingan Anda: penerjunan, monitoring, dan penarikan. Tekan Catat untuk mencatat kunjungan.'],
    data: ['Lengkapi data', 'Centang kelengkapan data murid dan tempat PKL (status, jurnal, MoU, BA, alamat, kontak, pendamping). Tekan Lengkapi untuk mengisinya.'],
    kelas: ['Pantau PKL kelas', 'Kunjungan PKL murid di kelas yang Anda walasi: penerjunan, monitoring, dan penarikan. Hanya untuk dilihat; pembimbing masing-masing yang mencatat kunjungan.']
  };

  function tampilBagian() {
    bagian = dariHash();
    var adaHash = /^#(bimbingan|data|kelas)$/.test(String(root.location.hash || ''));
    if (bagian === 'kelas' && !kelasTerpasang) bagian = 'bimbingan';
    /* wali kelas yang tidak membimbing siapa pun: langsung ke pantauan kelas */
    if (!adaHash && !daftar.length && kelasTerpasang) bagian = 'kelas';
    $('h-judul').textContent = JUDUL[bagian][0];
    $('ket').textContent = JUDUL[bagian][1];
    tab = 'semua';
    $('cari').value = '';
    ['f-kelas', 'f-tempat', 'f-status'].forEach(function (id) { $(id).value = ''; });
    isiFilter();
    gambarTabel();
  }

  /* ---------- antrean kirim saat tanpa sinyal ---------- */
  var mengirim = false;
  function kirimAntrean() {
    if (mengirim || !root.PKLDraf || !root.PKLDraf.daftarAntrean) return;
    var d = root.PKLDraf.daftarAntrean();
    if (!d.length || root.navigator.onLine === false) return;
    mengirim = true;
    var terkirim = 0, ditolak = [];
    d.reduce(function (rantai, it) {
      return rantai.then(function () {
        return root.PKLData.simpanKunjunganBanyak(it.ids, it.nilai, it.atasNama).then(function (n) { terkirim += n; root.PKLDraf.hapusAntrean(it.id); }, function (err) {
          if (root.navigator.onLine === false) throw err;
          root.PKLDraf.hapusAntrean(it.id);
          ditolak.push((err && err.message) || 'ditolak');
        });
      });
    }, Promise.resolve()).then(function () {
      if (terkirim) { kabar(terkirim + ' kunjungan yang tertunda sudah terkirim.'); muat(true); }
      if (ditolak.length) kabar('Sebagian kunjungan tertunda tidak bisa dikirim: ' + ditolak[0], true);
    }).catch(function () { /* tetap di antrean */ }).then(function () { mengirim = false; });
  }

  /* ---------- muat ---------- */
  function muat(segar) {
    return root.PKLData.muatPeriode().catch(function () { return null; }).then(function () {
      return root.PKLData.daftarSiswaBimbingan(segar ? { segar: true } : undefined);
    }).then(function (d) {
      daftar = d;
      $('memuat').hidden = true;
      $('isi-halaman').hidden = false;
      $('galat').hidden = true;
      tampilBagian();
      gambarSamping();
      return muatKelas();
    }).catch(function () {
      $('memuat').hidden = true;
      kabar('Data belum bisa dimuat. Periksa koneksi Anda lalu muat ulang halaman.', true);
    });
  }

  api.mulai = function () {
    document.querySelectorAll('#tabs [data-tab]').forEach(function (b) {
      b.addEventListener('click', function () { tab = b.getAttribute('data-tab'); gambarTabel(); });
    });
    $('cari').addEventListener('input', gambarTabel);
    ['f-kelas', 'f-tempat', 'f-status'].forEach(function (id) { $(id).addEventListener('change', gambarTabel); });
    $('f-reset').addEventListener('click', function () { ['f-kelas', 'f-tempat', 'f-status', 'cari'].forEach(function (id) { $(id).value = ''; }); gambarTabel(); });
    root.addEventListener('hashchange', function () { if (daftar) tampilBagian(); });
    root.addEventListener('online', kirimAntrean);
    root.PKLAuth.wajibPeran(['pembimbing', 'admin']).then(function (profil) {
      profilSaya = profil;
      root.PKLKepala.pasang(profil);
      muat();
      kirimAntrean();
    });
  };
  /* mulai otomatis di halaman panel pembimbing */
  if ($('h-judul') && $('tabel')) api.mulai();
  return api;
});
