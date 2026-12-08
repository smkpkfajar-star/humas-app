/* ==========================================================================
   Panel pembimbing — window.PKLChecklist
   Sistem checklist untuk pembimbing: setiap murid bimbingan punya daftar centang.
   Setiap menu adalah halaman sendiri (bagian dibaca dari <main data-bagian="...">):
     /PKL/pembimbing/        bimbingan : Kunjungan, tabel langkah 1 penerjunan -> 2 monitoring -> 3 penarikan -> tombol Catat
     /PKL/pembimbing/detail/ (detail)  : Detail kunjungan: angka, grafik, jadwal, tanggapan panitia, riwayat kunjungan
     /PKL/pembimbing/data/   data      : status PKL, jurnal, MoU, BA, data tempat PKL -> tombol Lengkapi
     /PKL/pembimbing/kelas/  kelas     : (wali kelas) murid di kelas yang diwalasi; hanya dilihat
     /PKL/pembimbing/berkas/ berkas    : (wali kelas) berkas + catatan pembimbing; wali kelas menulis catatannya
   Bagian murni (centang, penyaringan) juga bisa dimuat Node untuk uji (tests/unit/checklist.test.js).
   Semua teks dari database masuk lewat textContent.
   ========================================================================== */
(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PKLChecklist = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var M = root.PKLMonitor || (typeof require === 'function' ? require('./monitor.js') : null);
  var K = root.PKLKontrol || (typeof require === 'function' ? require('./kontrol.js') : null);
  var R = root.PKLRute || (typeof require === 'function' ? require('./rute.js') : null);
  var BATAS_HARI = 30;

  function isi(v) { return String(v == null ? '' : v).trim(); }

  /** Tanggal monitoring satu murid, urut dari yang pertama (indeks 0 = monitoring ke-1). */
  function tanggalMonitoring(kunjungan) {
    return (kunjungan || []).filter(function (k) { return (k.jenis || 'monitoring') === 'monitoring'; })
      .map(function (k) { return String(k.tanggal).slice(0, 10); }).sort();
  }

  /**
   * Butir monitoring ke-1 s.d. ke-maks untuk ditampilkan satu per satu.
   * status: 'selesai' (sudah, dengan tgl bila diketahui) | 'sekarang' (berikutnya) | 'menunggu'.
   * aktif = false bila langkah monitoring belum boleh dimulai (belum diterjunkan) atau sudah ditutup (ditarik).
   */
  function butirMonitoring(mon, aktif) {
    var hasil = [];
    for (var i = 1; i <= (mon.maks || 0); i++) {
      var sudah = i <= mon.n;
      hasil.push({ ke: i, status: sudah ? 'selesai' : aktif && i === mon.n + 1 ? 'sekarang' : 'menunggu', tgl: sudah ? (mon.tgl || [])[i - 1] || '' : '' });
    }
    return hasil;
  }

  /** Centang kunjungan satu murid. item: { murid, tempat, kunjungan }. */
  function centangBimbingan(item, hariIni) {
    var q = M.untukKelas((item.murid || {}).kelas_id).kuota(item.kunjungan || []);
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
      monitoring: { n: q.monitoring, maks: q.maksMonitoring, ya: monitoringLengkap, sebagian: q.monitoring > 0 && !monitoringLengkap, tgl: tanggalMonitoring(item.kunjungan) },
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
      monitoring: { n: n, maks: maks, ya: penuh, sebagian: n > 0 && !penuh, tgl: [] },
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

  /** Centang berkas satu murid untuk wali kelas (baris pkl_berkas_walas): status PKL, jurnal, MoU, BA. */
  function centangBerkas(b) {
    var belum = K.kontrolBelumLengkap(b || {});
    var c = {
      status: { ya: belum.indexOf('Status PKL') === -1 && isi(b.status_pkl) !== BELUM_BOLEH, kosong: belum.indexOf('Status PKL') !== -1, nilai: isi(b.status_pkl) },
      jurnal: { ya: belum.indexOf('Jurnal') === -1, nilai: isi(b.buku_jurnal) },
      mou: { ya: belum.indexOf('MoU') === -1, nilai: isi(b.mou) },
      ba: { ya: belum.indexOf('BA') === -1, nilai: isi(b.ba) },
      belum: belum
    };
    c.diblok = { ya: isi(b.status_pkl) !== BELUM_BOLEH };
    c.lengkap = belum.length === 0 && c.diblok.ya;
    return c;
  }
  var BELUM_BOLEH = 'Belum boleh PKL';

  /** Catatan pembimbing untuk satu murid, urut: kendala, tindak lanjut, catatan kunjungan terakhir. [{ judul, teks }] */
  function catatanPembimbing(b) {
    var hasil = [];
    if (isi(b.kendala)) hasil.push({ judul: 'Kendala', teks: isi(b.kendala) });
    if (isi(b.tindak_lanjut)) hasil.push({ judul: 'Tindak lanjut', teks: isi(b.tindak_lanjut) });
    if (isi(b.kunjungan_catatan) || isi(b.kunjungan_tindak_lanjut)) {
      var tgl = String(b.kunjungan_tgl || '').slice(0, 10).split('-');
      var label = 'Kunjungan ' + (b.kunjungan_jenis || '') + (tgl.length === 3 ? ' ' + tgl[2] + '/' + tgl[1] : '');
      hasil.push({ judul: label.replace(/\s+/g, ' ').trim(), teks: [isi(b.kunjungan_catatan), isi(b.kunjungan_tindak_lanjut) ? 'Tindak lanjut: ' + isi(b.kunjungan_tindak_lanjut) : ''].filter(Boolean).join(' · ') });
    }
    return hasil;
  }

  var STATUS_BERKAS = [['diblok', 'Belum boleh PKL'], ['status', 'Status PKL belum diisi'], ['jurnal', 'Jurnal belum'], ['mou', 'MoU belum'], ['ba', 'BA belum']];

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
    if (bagian === 'berkas' && status === 'status') return !!c.status.kosong;
    if (bagian === 'data' || bagian === 'berkas') return c[status] ? !c[status].ya : true;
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

  /**
   * Langkah kunjungan satu murid (urut): 1 penerjunan -> 2 monitoring -> 3 penarikan.
   * Setiap langkah: 'selesai' | 'sekarang' | 'menunggu'; berikutnya = teks langkah yang perlu dikerjakan.
   */
  function langkahKunjungan(c) {
    var pen = c.penerjunan.ya, tar = c.penarikan.ya, mon = c.monitoring.ya;
    var l = {
      penerjunan: pen ? 'selesai' : 'sekarang',
      monitoring: tar || mon ? 'selesai' : pen ? 'sekarang' : 'menunggu',
      penarikan: tar ? 'selesai' : pen && mon ? 'sekarang' : 'menunggu'
    };
    l.berikutnya = !pen ? 'Penerjunan' : tar ? 'Selesai' : !mon ? 'Monitoring ke-' + (c.monitoring.n + 1) : 'Penarikan';
    return l;
  }

  function hitungTab(baris) {
    var h = { semua: baris.length, belum: 0, lengkap: 0 };
    baris.forEach(function (b) { if (b.c.lengkap) h.lengkap++; else h.belum++; });
    return h;
  }

  var api = { BATAS_HARI: BATAS_HARI, centangBerkas: centangBerkas, catatanPembimbing: catatanPembimbing, STATUS_BERKAS: STATUS_BERKAS, langkahKunjungan: langkahKunjungan, butirMonitoring: butirMonitoring, tanggalMonitoring: tanggalMonitoring, centangBimbingan: centangBimbingan, centangKelas: centangKelas, centangData: centangData, saring: saring, hitungTab: hitungTab, ringkasProgres: ringkasProgres, perluPerhatian: perluPerhatian, kunjunganPerBulan: kunjunganPerBulan, bagiStatus: bagiStatus, cocokStatus: cocokStatus, STATUS_BIMBINGAN: STATUS_BIMBINGAN, STATUS_DATA: STATUS_DATA };
  if (typeof document === 'undefined') return api;

  /* ======================= Bagian browser ======================= */
  var S = root.PKLSaring, W = root.PKLWalas;
  var $ = function (id) { return document.getElementById(id); };
  var daftar = [];            /* [{murid, tempat, kunjungan}] */
  var baris_progres = [];     /* baris progres_pkl (wali kelas) */
  var baris_berkas = [];      /* baris pkl_berkas_walas (wali kelas) */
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
  /** Label kolom di setiap sel (data-label): di HP tabel menjadi kartu dan label ini tampil di depan nilainya. */
  function labelKartu(tr, judul) {
    Array.prototype.forEach.call(tr.children, function (td, i) { td.setAttribute('data-label', judul[i] || ''); });
  }
  function potong(t, n) { t = String(t || ''); return t.length > n ? t.slice(0, n - 1).trim() + '…' : t; }
  function kabar(teks, galat) {
    var k = $(galat ? 'galat' : 'kabar');
    k.textContent = teks;
    k.hidden = !teks;
    clearTimeout(timerKabar);
    if (teks && !galat) timerKabar = setTimeout(function () { k.hidden = true; }, 7000);
  }
  /** Bagian yang ditampilkan halaman ini, dari <main data-bagian>. */
  function bagianHalaman() {
    var m = document.querySelector('main[data-bagian]');
    var b = m ? m.getAttribute('data-bagian') : '';
    return b === 'data' || b === 'kelas' || b === 'berkas' ? b : 'bimbingan';
  }
  var HALAMAN = { bimbingan: '/PKL/pembimbing/', detail: '/PKL/pembimbing/detail/', berkas: '/PKL/pembimbing/berkas/', data: '/PKL/pembimbing/data/', kelas: '/PKL/pembimbing/kelas/' };
  /** Halaman Detail kunjungan: datanya sama dengan Kunjungan (bagian 'bimbingan'), tanpa tabel checklist. */
  function halamanDetail() { var m = document.querySelector('main[data-bagian]'); return !!m && m.getAttribute('data-bagian') === 'detail'; }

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

  /** Sel Status PKL: "Belum boleh PKL" merah (tanda !), selain itu seperti sel centang biasa. */
  function selStatus(st) {
    if (st.nilai !== BELUM_BOLEH) return sel(st.ya, st.nilai);
    var td = el('td');
    var s = el('span', 'cek cek--bahaya');
    s.appendChild(el('span', 'cek__tanda', '!'));
    s.appendChild(el('span', 'cek__teks', st.nilai));
    s.setAttribute('aria-label', 'Perhatian: ' + st.nilai);
    td.appendChild(s);
    return td;
  }

  /** Sel satu langkah kunjungan: selesai (✓ + tanggal), sekarang (yang perlu dikerjakan), menunggu (langkah sebelumnya belum). */
  function selLangkah(status, teks) {
    var td = el('td');
    var kelas = status === 'selesai' ? 'cek--ya' : status === 'sekarang' ? 'cek--sebagian' : 'cek--tidak';
    var s = el('span', 'cek ' + kelas + ' cek--' + status);
    s.appendChild(el('span', 'cek__tanda', status === 'selesai' ? '✓' : status === 'sekarang' ? '●' : '○'));
    var isiTeks = teks || (status === 'sekarang' ? 'Sekarang' : status === 'menunggu' ? 'Menunggu' : '');
    if (isiTeks) s.appendChild(el('span', 'cek__teks', isiTeks));
    s.setAttribute('aria-label', (status === 'selesai' ? 'Selesai' : status === 'sekarang' ? 'Langkah sekarang' : 'Menunggu langkah sebelumnya') + (teks ? ': ' + teks : ''));
    td.appendChild(s);
    return td;
  }

  /** Sel monitoring: satu kotak bernomor untuk setiap monitoring (ke-1 s.d. ke-8), dengan tanggal yang sudah. */
  function selMonitoring(status, mon) {
    if (!(mon.maks > 0)) return selLangkah(status, mon.n ? String(mon.n) : '');
    var td = el('td', 'tabel__lebar');
    var bungkus = el('div', 'mon-langkah' + (status === 'menunggu' ? ' mon-langkah--menunggu' : ''));
    bungkus.appendChild(el('span', 'mon-langkah__ringkas', mon.n + ' dari ' + mon.maks));
    var ul = el('ol', 'mon-langkah__daftar');
    butirMonitoring(mon, status === 'sekarang').forEach(function (b) {
      var li = el('li', 'mon-langkah__butir mon-langkah__butir--' + b.status);
      li.appendChild(el('span', 'mon-langkah__ke', b.status === 'selesai' ? '✓' : String(b.ke)));
      li.appendChild(el('span', 'mon-langkah__tgl', b.tgl ? tglPendek(b.tgl) : b.status === 'sekarang' ? 'ke-' + b.ke : ''));
      var ket = 'Monitoring ke-' + b.ke + ': ' + (b.status === 'selesai' ? 'sudah' + (b.tgl ? ' ' + tglPendek(b.tgl) : '') : b.status === 'sekarang' ? 'berikutnya' : 'belum');
      li.setAttribute('aria-label', ket);
      li.title = ket;
      ul.appendChild(li);
    });
    bungkus.appendChild(ul);
    td.appendChild(bungkus);
    return td;
  }

  var KOLOM = {
    bimbingan: ['Murid', 'Kelas', 'Tempat PKL', '1 · Penerjunan', '2 · Monitoring', '3 · Penarikan', 'Langkah berikutnya', 'Terakhir dikunjungi'],
    kelas: ['Murid', 'Kelas', 'Pembimbing', 'Tempat PKL', '1 · Penerjunan', '2 · Monitoring', '3 · Penarikan', 'Langkah berikutnya', 'Terakhir dikunjungi'],
    data: ['Murid', 'Kelas', 'Status PKL', 'Jurnal', 'MoU', 'BA', 'Data tempat PKL'],
    berkas: ['Murid', 'Kelas', 'Pembimbing', 'Status PKL', 'Jurnal', 'MoU', 'BA', 'Catatan pembimbing', 'Catatan wali kelas']
  };

  function barisTabel() {
    if (bagian === 'berkas') {
      return baris_berkas.map(function (b) {
        return { item: { murid: { nama: b.nama, kelas: b.kelas }, tempat: { nama: b.tempat_nama }, pembimbing: b.pembimbing_nama, berkas: b }, c: centangBerkas(b) };
      });
    }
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
    if ($('wawasan')) gambarWawasan(semua);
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
      var diblok = isi((item.berkas || m || {}).status_pkl) === BELUM_BOLEH;
      var r = el('tr', 'tabel__baris' + (diblok ? ' tabel__baris--blok' : ''));
      var nama = el('td', 'tabel__nama');
      var bn = el('button', 'tabel__buka', m.nama || '(tanpa nama)');
      bn.type = 'button';
      nama.appendChild(bn);
      if (diblok) nama.appendChild(el('span', 'tanda-blok', BELUM_BOLEH));
      r.appendChild(nama);
      r.appendChild(el('td', null, m.kelas || ''));
      if (bagian === 'berkas') {
        r.appendChild(el('td', null, item.pembimbing || '—'));
        r.appendChild(selStatus(c.status));
        r.appendChild(sel(c.jurnal.ya));
        r.appendChild(sel(c.mou.ya, c.mou.ya ? '' : c.mou.nilai));
        r.appendChild(sel(c.ba.ya));
        var cp = catatanPembimbing(item.berkas);
        var tdP = el('td', 'tabel__catatan');
        if (cp.length) {
          tdP.appendChild(el('strong', 'tabel__catatan-judul', cp[0].judul));
          tdP.appendChild(el('span', null, potong(cp[0].teks, 90)));
          if (cp.length > 1) tdP.appendChild(el('span', 'tabel__catatan-lagi', '+' + (cp.length - 1) + ' catatan lain'));
        } else tdP.appendChild(el('span', 'tabel__kosong', 'Belum ada'));
        r.appendChild(tdP);
        var tdW = el('td', 'tabel__catatan');
        if (isi(item.berkas.catatan_walas)) {
          tdW.appendChild(el('span', null, potong(isi(item.berkas.catatan_walas), 90)));
          if (item.berkas.catatan_walas_pada) tdW.appendChild(el('span', 'tabel__catatan-lagi', 'Diubah ' + tglPendek(String(item.berkas.catatan_walas_pada).slice(0, 10))));
        } else tdW.appendChild(el('span', 'tabel__kosong', 'Belum ada'));
        r.appendChild(tdW);
      } else if (bagian === 'bimbingan' || bagian === 'kelas') {
        if (bagian === 'kelas') r.appendChild(el('td', null, item.pembimbing || '—'));
        r.appendChild(el('td', null, (item.tempat && item.tempat.nama) || '—'));
        var lk = langkahKunjungan(c);
        r.appendChild(selLangkah(lk.penerjunan, c.penerjunan.tgl ? tglPendek(c.penerjunan.tgl) : ''));
        r.appendChild(selMonitoring(lk.monitoring, c.monitoring));
        r.appendChild(selLangkah(lk.penarikan, c.penarikan.tgl ? tglPendek(c.penarikan.tgl) : ''));
        var tdB = el('td');
        tdB.appendChild(el('span', 'langkah-berikut' + (lk.berikutnya === 'Selesai' ? ' langkah-berikut--selesai' : ''), lk.berikutnya));
        r.appendChild(tdB);
        var tk = el('td');
        if (c.terakhir) {
          tk.appendChild(document.createTextNode(tglPendek(c.terakhir) + ' (' + c.hari + ' hari lalu)'));
          if (c.terlambat) tk.appendChild(el('span', 'lencana lencana--bahaya', 'Terlambat'));
        } else tk.appendChild(el('span', 'tabel__kosong', 'Belum pernah'));
        r.appendChild(tk);
      } else {
        r.appendChild(selStatus(c.status));
        r.appendChild(sel(c.jurnal.ya));
        r.appendChild(sel(c.mou.ya));
        r.appendChild(sel(c.ba.ya));
        r.appendChild(sel(c.tempat.ya, c.tempat.ya ? '' : 'Kurang: ' + c.tempat.kurang.map(function (k) { return (K.LABEL_TEMPAT[k] || k).toLowerCase(); }).join(', ')));
      }
      if (bagian !== 'kelas') {
        var aksi = el('td', 'tabel__aksi-kolom');
        var tb = bagian === 'berkas'
          ? el('button', 'tombol tombol--kecil' + (isi(item.berkas.catatan_walas) ? '' : ' tombol--utama'), 'Catatan')
          : el('button', 'tombol tombol--kecil' + (c.lengkap ? '' : ' tombol--utama'), bagian === 'data' ? 'Lengkapi' : 'Catat');
        tb.type = 'button';
        tb.setAttribute('aria-label', tb.textContent + ' ' + (m.nama || 'murid'));
        aksi.appendChild(tb);
        r.appendChild(aksi);
        r.addEventListener('click', function () { if (bagian === 'berkas') dialogCatatanWalas(item.berkas); else if (bagian === 'data') dialogLengkapi(item); else mulaiCatat(item); });
      } else r.style.cursor = 'default';
      labelKartu(r, KOLOM[bagian].concat(bagian !== 'kelas' ? ['Aksi'] : []));
      badan.appendChild(r);
    });
    t.appendChild(badan);
    $('jumlah').textContent = tampil.length === semua.length ? semua.length + ' murid' : tampil.length + ' dari ' + semua.length + ' murid';
    $('tabel-bungkus').hidden = tampil.length === 0;
    $('kosong-saring').hidden = tampil.length > 0 || !semua.length;
    $('kosong-awal').hidden = semua.length > 0;
    if ($('strip')) gambarStrip(semua, hitungTab(semua));
  }

  /* ---------- Wawasan: satu panel dengan tampilan yang bisa diganti (progres, perlu perhatian, kunjungan per bulan) ---------- */
  var tampilanW = {};   /* tampilan terpilih per bagian, bertahan saat tabel digambar ulang */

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
        li.appendChild(el('span', 'wdaftar__lencana' + (r.sisa ? '' : ' wdaftar__lencana--ok'), r.sisa ? String(r.sisa) : '✓'));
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
      li.appendChild(el('span', 'wdaftar__lencana wdaftar__lencana--' + (x.b.c.terlambat ? 'bahaya' : 'waspada'), x.b.c.terlambat ? x.b.c.hari + ' hr' : 'Baru'));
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

  function gambarWawasan(semua) {
    var w = $('wawasan');
    w.textContent = '';
    if (!semua.length) { w.hidden = true; return; }
    w.hidden = false;
    var G = root.PKLGrafik;
    var tampilan = [
      { id: 'progres', label: bagian === 'data' ? 'Kelengkapan' : 'Progres', render: function (isiW) { G.progres(isiW, bagiStatus(semua, bagian), semua.length, ringkasProgres(semua, bagian)); } },
      { id: 'perhatian', label: bagian === 'data' ? 'Yang kurang' : 'Perlu perhatian', render: function (isiW) { tampilPerhatian(isiW, semua); } }
    ];
    if (bagian === 'bimbingan') {
      tampilan.push({ id: 'bulanan', label: 'Per bulan', render: function (isiW) {
        var tanggal = [];
        daftar.forEach(function (it) { (it.kunjungan || []).forEach(function (k) { tanggal.push(k.tanggal); }); });
        G.bulanan(isiW, G.hitungBulan(tanggal, hariIni(), 6), 'kunjungan');
      } });
    }
    w.appendChild(G.panel(bagian === 'data' ? 'Ringkasan data' : 'Ringkasan bimbingan', tampilan, tampilanW, bagian));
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
    isiOpsi($('f-status'), bagian === 'data' ? STATUS_DATA : bagian === 'berkas' ? STATUS_BERKAS : STATUS_BIMBINGAN, 'Semua status');
    $('kelas-pilih').hidden = kelas.length < 2;
    $('tempat-pilih').hidden = bagian === 'data' ? tempat.length < 2 : tempat.length < 2;
  }

  function gambarStrip(semua, h) {
    var dl = $('strip');
    dl.textContent = '';
    var items = bagian === 'berkas'
      ? [['Murid', semua.length, false], ['Berkas lengkap', h.lengkap, false], ['Berkas belum lengkap', h.belum, h.belum > 0],
         ['Belum boleh PKL', semua.filter(function (b) { return isi(b.item.berkas.status_pkl) === BELUM_BOLEH; }).length, false],
         ['Belum ada catatan wali kelas', semua.filter(function (b) { return !isi(b.item.berkas.catatan_walas); }).length, false]]
      : bagian === 'data'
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

  /* ---------- Berkas & catatan (wali kelas; halaman /PKL/pembimbing/berkas/) ---------- */
  var MAKS_CATATAN = 2000;
  function dialogCatatanWalas(b) {
    var c = centangBerkas(b);
    var dlg = el('dialog', 'dlg');
    dlg.setAttribute('aria-label', 'Berkas dan catatan ' + b.nama);
    var kep = el('div', 'dlg__kepala');
    var jd = el('div');
    jd.appendChild(el('h2', 'dlg__judul', b.nama));
    jd.appendChild(el('p', 'dlg__sub', [b.kelas, b.tempat_nama, b.pembimbing_nama ? 'Pembimbing: ' + b.pembimbing_nama : ''].filter(Boolean).join(' · ')));
    kep.appendChild(jd);
    var x = el('button', 'dlg__tutup', '×');
    x.type = 'button'; x.setAttribute('aria-label', 'Tutup');
    x.addEventListener('click', function () { dlg.close(); });
    kep.appendChild(x);
    dlg.appendChild(kep);

    var form = el('form', 'dlg__isi');
    form.noValidate = true;
    form.appendChild(el('h3', 'langkah__tanya', 'Berkas'));
    var dl = el('dl', 'berkas-daftar');
    [['Status PKL', c.status], ['Buku jurnal', c.jurnal], ['MoU', c.mou], ['BA', c.ba]].forEach(function (x2) {
      var d = el('div', 'berkas-daftar__baris');
      d.appendChild(el('dt', null, x2[0]));
      var dd = el('dd');
      var blok = x2[1].nilai === BELUM_BOLEH;
      var s2 = el('span', 'cek ' + (blok ? 'cek--bahaya' : x2[1].ya ? 'cek--ya' : 'cek--tidak'));
      s2.appendChild(el('span', 'cek__tanda', blok ? '!' : x2[1].ya ? '✓' : '○'));
      s2.appendChild(el('span', 'cek__teks', x2[1].nilai || 'Belum diisi'));
      dd.appendChild(s2);
      d.appendChild(dd);
      dl.appendChild(d);
    });
    form.appendChild(dl);

    form.appendChild(el('h3', 'langkah__tanya', 'Catatan pembimbing'));
    var cp = catatanPembimbing(b);
    if (cp.length) {
      var ul = el('ul', 'catatan-daftar');
      cp.forEach(function (x3) {
        var li = el('li', 'catatan-daftar__baris');
        li.appendChild(el('strong', null, x3.judul));
        li.appendChild(el('p', null, x3.teks));
        ul.appendChild(li);
      });
      form.appendChild(ul);
    } else form.appendChild(el('p', 'section-note', 'Pembimbing belum menulis catatan untuk murid ini.'));

    form.appendChild(el('h3', 'langkah__tanya', 'Status PKL'));
    var fs = el('div', 'field field--lebar');
    var ls = el('label', 'field__label', 'Status PKL ' + b.nama);
    ls.setAttribute('for', 'cw-status');
    var sel = el('select', 'field__input');
    sel.id = 'cw-status';
    var statusAwal = isi(b.status_pkl);
    sel.appendChild(new Option('Belum diisi', ''));
    var opsiStatus = K.OPSI.status_pkl.slice();
    if (statusAwal && opsiStatus.indexOf(statusAwal) === -1) opsiStatus.push(statusAwal);
    opsiStatus.forEach(function (o) { sel.appendChild(new Option(o, o)); });
    sel.value = statusAwal;
    fs.appendChild(ls); fs.appendChild(sel);
    fs.appendChild(el('p', 'field__bantu', 'Pilih "' + BELUM_BOLEH + '" bila murid belum memenuhi syarat berangkat PKL. Perubahan terlihat oleh pembimbing dan panitia.'));
    form.appendChild(fs);

    form.appendChild(el('h3', 'langkah__tanya', 'Catatan wali kelas'));
    var w = el('div', 'field field--lebar');
    var lab = el('label', 'field__label', 'Catatan Anda untuk ' + b.nama);
    lab.setAttribute('for', 'cw-teks');
    var ta = el('textarea', 'field__input field__input--teks');
    ta.id = 'cw-teks'; ta.rows = 4; ta.maxLength = MAKS_CATATAN;
    ta.value = isi(b.catatan_walas);
    var hit = el('p', 'field__bantu');
    var perbarui = function () { hit.textContent = ta.value.length + ' / ' + MAKS_CATATAN + ' karakter' + (b.catatan_walas_pada ? ' · terakhir diubah ' + tglId(b.catatan_walas_pada) : ''); };
    ta.addEventListener('input', perbarui);
    perbarui();
    w.appendChild(lab); w.appendChild(ta); w.appendChild(hit);
    form.appendChild(w);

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
      if (ta.value.length > MAKS_CATATAN) { gl.textContent = 'Catatan paling panjang ' + MAKS_CATATAN + ' karakter.'; gl.hidden = false; return; }
      simpan.disabled = true; batal.disabled = true; simpan.textContent = 'Menyimpan…';
      var statusBaru = sel.value;
      var ubahStatus = statusBaru !== isi(b.status_pkl);
      var ubahCatatan = ta.value.trim() !== isi(b.catatan_walas);
      var pesan = [];
      var jalan = Promise.resolve();
      if (ubahStatus) jalan = jalan.then(function () { return root.PKLData.simpanStatusWalas(b.id, statusBaru); }).then(function () {
        b.status_pkl = statusBaru || null;
        pesan.push(statusBaru ? 'status diubah menjadi "' + statusBaru + '"' : 'status dikosongkan');
      });
      if (ubahCatatan) jalan = jalan.then(function () { return root.PKLData.simpanCatatanWalas(b.id, ta.value); }).then(function (waktu) {
        b.catatan_walas = ta.value.trim();
        b.catatan_walas_pada = waktu || new Date().toISOString();
        pesan.push(b.catatan_walas ? 'catatan disimpan' : 'catatan dikosongkan');
      });
      jalan.then(function () {
        dlg.close();
        kabar(pesan.length ? b.nama + ': ' + pesan.join(', ') + '.' : 'Tidak ada perubahan untuk ' + b.nama + '.');
        gambarTabel();
      }).catch(function (err) {
        if (pesan.length) gambarTabel();
        gl.textContent = (err && err.message) || 'Belum bisa disimpan. Coba lagi.'; gl.hidden = false;
        simpan.disabled = false; batal.disabled = false; simpan.textContent = 'Simpan';
      });
    });
    document.body.appendChild(dlg);
    dlg.showModal();
    ta.focus();
  }

  /** Memuat berkas kelas yang diwalasi. Bukan wali kelas = kelasTerpasang tetap false. */
  function muatBerkas() {
    if (profilSaya.peran !== 'guru') return Promise.resolve();
    return kelasWalasSaya().then(function (k) {
      if (!k.length) return;
      kelasTerpasang = true;
      root.PKLKepala.tandaiWalas(k);
      return root.PKLData.berkasWalas().then(function (baris) { baris_berkas = baris; });
    });
  }

  /* ---------- Pantau kelas (wali kelas; halaman /PKL/pembimbing/kelas/) ---------- */
  var kelasTerpasang = false;
  function kelasWalasSaya() {
    if (!root.PKLData.kelasWalasSaya) return Promise.resolve([]);
    return root.PKLData.kelasWalasSaya().then(function (k) { return k || []; }).catch(function () { return []; });
  }
  /** Memuat progres kelas yang diwalasi. Gagal memuat = galat (ditangani muat); bukan wali kelas = kelasTerpasang tetap false. */
  function muatKelas() {
    if (profilSaya.peran !== 'guru') return Promise.resolve();
    return root.PKLData.progresPkl().then(function (baris) {
      baris_progres = baris;
      var kelas = W.kelasWalas(baris);
      return (kelas.length ? Promise.resolve(kelas) : kelasWalasSaya()).then(function (k) {
        if (!k.length) return;
        kelasWalasList = W.gabungKelas(k, baris).map(function (r) { return r.kelas; });
        kelasTerpasang = true;
        root.PKLKepala.tandaiWalas(k);
      });
    });
  }

  /**
   * Halaman checklist bimbingan tanpa murid bimbingan, tetapi akunnya wali kelas: tampilkan tautan ke Pantau kelas.
   * Bila datang dari luar panel (mis. baru masuk), langsung dibawa ke Pantau kelas.
   */
  function arahkanWalas() {
    if (daftar.length || profilSaya.peran !== 'guru') return Promise.resolve();
    return kelasWalasSaya().then(function (k) {
      if (!k.length) return;
      var tautanKelas = $('ke-kelas');
      if (tautanKelas) tautanKelas.hidden = false;
      var dari = '';
      try { dari = new URL(document.referrer).pathname; } catch (e) { /* tanpa perujuk */ }
      if (dari.indexOf('/PKL/pembimbing') !== 0) root.location.replace(HALAMAN.kelas);
    });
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

  /** kelas_id murid bimbingan yang paling banyak (untuk kartu jadwal di samping). */
  function kelasTerbanyak(items) {
    var n = {}, hasil = '';
    (items || []).forEach(function (it) {
      var k = it.murid && it.murid.kelas_id;
      if (!k) return;
      n[k] = (n[k] || 0) + 1;
      if (!hasil || n[k] > n[hasil]) hasil = k;
    });
    return hasil;
  }

  function gambarSamping() {
    var sm = $('samping');
    sm.textContent = '';
    var hari = hariIni();

    /* jadwal kunjungan yang diatur superadmin */
    var monitor = root.PKLMonitor.untukKelas(kelasTerbanyak(daftar));
    var ja = monitor.jadwalAktif(hari);
    var kj = kartuS('Jadwal kunjungan', tglPendek(hari));
    var ul = el('ul', 'sdaftar');
    if (ja.aktif.length) {
      ja.aktif.forEach(function (w) {
        var sisa = R.selisihHari(hari, w.selesai);
        ul.appendChild(barisS(root.PKLMonitor.namaJadwal(w), tglId(w.mulai) + ' – ' + tglId(w.selesai), sisa === 0 ? 'Hari terakhir' : sisa + ' hari lagi', sisa <= 3 ? 'waspada' : 'ok'));
      });
    } else if (!ja.ada) {
      var p = monitor.ambilPeriode();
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
    [[HALAMAN.bimbingan, 'Kunjungan terlambat', telat, telat ? 'bahaya' : 'ok'], [HALAMAN.data, 'Data belum lengkap', belumData, belumData ? 'waspada' : 'ok']].forEach(function (x) {
      var li = el('li');
      var a = el('a', 'spintas__tautan');
      a.href = x[0];
      a.appendChild(el('span', null, x[1]));
      a.appendChild(el('span', 'wdaftar__lencana wdaftar__lencana--' + x[3], x[2] ? String(x[2]) : '✓'));
      li.appendChild(a);
      ul3.appendChild(li);
    });
    ks.appendChild(ul3);
    sm.appendChild(ks);
  }

  /* ---------- Detail kunjungan: riwayat semua kunjungan yang sudah dicatat ---------- */
  function gambarRiwayat() {
    var M2 = root.PKLMonitor;
    var baris = [];
    daftar.forEach(function (it) {
      (it.kunjungan || []).forEach(function (k) { baris.push({ it: it, k: k }); });
    });
    /* nomor monitoring per murid: ke-1, ke-2, ... menurut tanggal */
    daftar.forEach(function (it) {
      (it.kunjungan || []).filter(function (k) { return (k.jenis || 'monitoring') === 'monitoring'; })
        .sort(function (a, b) { return String(a.tanggal).localeCompare(String(b.tanggal)); })
        .forEach(function (k, i) { baris.forEach(function (x) { if (x.k === k) x.ke = i + 1; }); });
    });
    baris.sort(function (a, b) { return String(b.k.tanggal).localeCompare(String(a.k.tanggal)); });
    var t = $('riwayat');
    t.textContent = '';
    var kep = el('thead'), tr = el('tr');
    ['Tanggal', 'Murid', 'Tempat PKL', 'Langkah', 'Kehadiran', 'Catatan'].forEach(function (k) { var th = el('th', null, k); th.scope = 'col'; tr.appendChild(th); });
    kep.appendChild(tr);
    t.appendChild(kep);
    var badan = el('tbody');
    baris.forEach(function (x) {
      var r = el('tr');
      r.appendChild(el('td', null, tglId(x.k.tanggal)));
      r.appendChild(el('td', null, x.it.murid.nama || ''));
      r.appendChild(el('td', null, (x.it.tempat && x.it.tempat.nama) || '—'));
      r.appendChild(el('td', null, (M2.labelJenis(x.k.jenis || 'monitoring') || '—') + (x.ke ? ' ke-' + x.ke : '')));
      r.appendChild(el('td', null, x.k.kehadiran ? (M2.labelKehadiran ? M2.labelKehadiran(x.k.kehadiran) : x.k.kehadiran) : '—'));
      r.appendChild(el('td', 'tabel__catatan', isi(x.k.catatan) || '—'));
      r.children[0].className = 'tabel__nama';
      labelKartu(r, ['Tanggal', 'Murid', 'Tempat PKL', 'Langkah', 'Kehadiran', 'Catatan']);
      badan.appendChild(r);
    });
    t.appendChild(badan);
    $('riwayat-bungkus').hidden = !baris.length;
    $('riwayat-kosong').hidden = baris.length > 0;
    $('riwayat-jumlah').textContent = baris.length + ' kunjungan tercatat';
  }

  /** Mengisi halaman Detail kunjungan: angka, grafik, kartu samping, riwayat. */
  function gambarDetail() {
    var semua = daftar.map(function (item) { return { item: item, c: centangBimbingan(item, hariIni()) }; });
    gambarStrip(semua, hitungTab(semua));
    gambarWawasan(semua);
    gambarSamping();
    gambarRiwayat();
  }

  /* ---------- tampilan halaman (judul dan keterangan ada di HTML masing-masing halaman) ---------- */
  function tampilBagian() {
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
    var kerja = bagian === 'kelas' ? muatKelas() : bagian === 'berkas' ? muatBerkas() : root.PKLData.muatPeriode().catch(function () { return null; }).then(function () {
      return root.PKLData.daftarSiswaBimbingan(segar ? { segar: true } : undefined);
    }).then(function (d) { daftar = d; });
    return kerja.then(function () {
      $('memuat').hidden = true;
      $('isi-halaman').hidden = false;
      $('galat').hidden = true;
      if ((bagian === 'kelas' || bagian === 'berkas') && !kelasTerpasang) {
        /* bukan wali kelas: halaman ini tidak berisi apa pun untuknya */
        $('bukan-walas').hidden = false;
        $('bagian-tabel').hidden = true;
        return;
      }
      if (halamanDetail()) { gambarDetail(); return; }
      tampilBagian();
      if ($('samping')) gambarSamping();
      if (bagian === 'bimbingan') return arahkanWalas();
    }).catch(function (err) {
      $('memuat').hidden = true;
      var pesan = err && err.message && /belum aktif/.test(err.message) ? err.message : 'Data belum bisa dimuat. Periksa koneksi Anda lalu muat ulang halaman.';
      kabar(pesan, true);
    });
  }

  api.mulai = function () {
    bagian = bagianHalaman();
    if ($('tabel')) {
      document.querySelectorAll('#tabs [data-tab]').forEach(function (b) {
        b.addEventListener('click', function () { tab = b.getAttribute('data-tab'); gambarTabel(); });
      });
      $('cari').addEventListener('input', gambarTabel);
      ['f-kelas', 'f-tempat', 'f-status'].forEach(function (id) { $(id).addEventListener('change', gambarTabel); });
      $('f-reset').addEventListener('click', function () { ['f-kelas', 'f-tempat', 'f-status', 'cari'].forEach(function (id) { $(id).value = ''; }); gambarTabel(); });
    }
    root.addEventListener('online', kirimAntrean);
    root.PKLAuth.wajibPeran(['guru', 'admin']).then(function (profil) {
      profilSaya = profil;
      root.PKLKepala.pasang(profil);
      muat();
      kirimAntrean();
    });
  };
  /* mulai otomatis di halaman panel pembimbing */
  if ($('h-judul') && ($('tabel') || $('riwayat'))) api.mulai();
  return api;
});
