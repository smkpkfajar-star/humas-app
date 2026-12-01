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

  /** Menyaring baris menurut tab ('semua' | 'belum' | 'lengkap') dan kata cari (nama, kelas, tempat). */
  function saring(baris, tab, kata) {
    var q = isi(kata).toLowerCase();
    return (baris || []).filter(function (b) {
      if (tab === 'belum' && b.c.lengkap) return false;
      if (tab === 'lengkap' && !b.c.lengkap) return false;
      if (!q) return true;
      var m = b.item.murid || {};
      return [m.nama, m.kelas, b.item.tempat && b.item.tempat.nama].some(function (x) { return String(x || '').toLowerCase().indexOf(q) !== -1; });
    });
  }

  function hitungTab(baris) {
    var h = { semua: baris.length, belum: 0, lengkap: 0 };
    baris.forEach(function (b) { if (b.c.lengkap) h.lengkap++; else h.belum++; });
    return h;
  }

  var api = { BATAS_HARI: BATAS_HARI, centangBimbingan: centangBimbingan, centangKelas: centangKelas, centangData: centangData, saring: saring, hitungTab: hitungTab };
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
      var pilih = $('f-kelas').value;
      return W.barisSebagai(baris_progres, 'walas').filter(function (b) { return !pilih || S.normKelas(b.kelas) === S.normKelas(pilih); }).map(function (b) {
        return { item: { murid: { nama: b.nama, kelas: b.kelas }, tempat: { nama: b.tempat_nama }, pembimbing: b.pembimbing_nama }, c: centangKelas(b, hariIni()) };
      });
    }
    return daftar.map(function (item) {
      return { item: item, c: bagian === 'data' ? centangData(item) : centangBimbingan(item, hariIni()) };
    });
  }

  function gambarTabel() {
    var semua = barisTabel();
    var h = hitungTab(semua);
    ['semua', 'belum', 'lengkap'].forEach(function (t) {
      var b = document.querySelector('#tabs [data-tab="' + t + '"]');
      if (!b) return;
      b.setAttribute('aria-selected', t === tab ? 'true' : 'false');
      b.tabIndex = t === tab ? 0 : -1;
      b.querySelector('.tab-garis__n').textContent = String(h[t]);
    });
    var tampil = saring(semua, tab, $('cari').value);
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
    gambarStrip(semua, h);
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
  function isiPilihanKelas() {
    var sel = $('f-kelas');
    sel.textContent = '';
    var o0 = el('option', null, 'Semua kelas'); o0.value = ''; sel.appendChild(o0);
    kelasWalasList.forEach(function (k) { var o = el('option', null, k); o.value = k; sel.appendChild(o); });
  }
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
        isiPilihanKelas();
        root.PKLKepala.tandaiWalas(k);
        tampilBagian();
      });
    }).catch(function () { /* migrasi wali kelas belum ada: bagian ini tidak tampil */ });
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
    $('kelas-pilih').hidden = !(bagian === 'kelas' && kelasWalasList.length > 1);
    tab = 'semua';
    $('cari').value = '';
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
    $('f-kelas').addEventListener('change', gambarTabel);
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
