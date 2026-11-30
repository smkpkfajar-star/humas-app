/* ==========================================================================
   Daftar murid bimbingan (/PKL/pembimbing/): dikelompokkan per tempat PKL agar
   mudah melihat dan mencatat sudah/belum dikunjungi, atau daftar per murid.
   Ringkasan status, pencarian, filter, dan lencana peringatan. Guru melihat
   muridnya; panitia (admin) semua. Pembatasan oleh RLS. Semua teks dari database lewat textContent.
   Butuh: supabase-js, supabase-config.js, pkl-auth.js, pkl-data.js,
          pkl-monitor.js, pkl-kontrol.js, pkl-kepala.js
   ========================================================================== */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var daftar = $('daftar');
  var SVG = 'http://www.w3.org/2000/svg';
  var BPJS_BELUM = ['Belum terdaftar', 'Belum - proses Dukcapil'];
  var semua = [];
  var peranSaya = 'pembimbing';
  var timerKabar = null;
  var halaman = 1;
  var PER_TEMPAT = 6;
  var PER_MURID = 12;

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
  function tanggal(iso) {
    if (!iso) return '';
    try { return new Date(iso + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return iso; }
  }

  function ikonMurid() {
    var s = document.createElementNS(SVG, 'svg');
    ['viewBox:0 0 24 24', 'fill:none', 'stroke:currentColor', 'stroke-width:2', 'stroke-linecap:round', 'stroke-linejoin:round', 'aria-hidden:true']
      .forEach(function (a) { var p = a.split(':'); s.setAttribute(p[0], p[1]); });
    var c = document.createElementNS(SVG, 'circle');
    c.setAttribute('cx', '12'); c.setAttribute('cy', '7'); c.setAttribute('r', '4');
    var p = document.createElementNS(SVG, 'path');
    p.setAttribute('d', 'M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1');
    s.appendChild(c); s.appendChild(p);
    return s;
  }

  function peringatan(item) {
    return PKLKontrol.peringatanMurid(item.murid, item.kunjungan, item.kejadian, hariIni());
  }

  function kartu(item) {
    var m = item.murid;
    var alasan = peringatan(item);
    var terakhir = PKLMonitor.terbaru(item.kunjungan);
    var k = el('a', 'card');
    k.href = '/PKL/pembimbing/siswa/?id=' + encodeURIComponent(m.id);

    var ikon = el('span', 'card__icon');
    ikon.appendChild(ikonMurid());
    var badan = el('span', 'card__body');
    badan.appendChild(el('span', 'card__name', m.nama));
    badan.appendChild(el('span', 'card__desc', [m.kelas, item.tempat && item.tempat.nama].filter(Boolean).join(' · ') || 'Tempat PKL belum diisi'));

    var tags = el('span', 'card__tags');
    var st = m.status_pkl;
    tags.appendChild(el('span', 'tag' + (st === 'Sudah mulai PKL' ? ' tag--ok' : ''), st || 'Status belum diisi'));
    if (m.buku_jurnal !== 'Sudah') tags.appendChild(el('span', 'tag', 'Jurnal belum'));
    if (BPJS_BELUM.indexOf(m.bpjs) !== -1) tags.appendChild(el('span', 'tag', 'BPJS belum'));
    tags.appendChild(el('span', 'tag', terakhir
      ? item.kunjungan.length + ' dari ' + PKLMonitor.ambilPeriode().maks + ' kunjungan · terakhir ' + tanggal(terakhir.tanggal)
      : 'Belum pernah dikunjungi'));
    if (alasan.length) {
      var t = el('span', 'tag tag--perhatian', 'Perlu perhatian');
      t.title = alasan.join('; ');
      tags.appendChild(t);
    }
    badan.appendChild(tags);
    k.appendChild(ikon);
    k.appendChild(badan);
    return k;
  }

  /* Perlu perhatian dulu, lalu yang belum dikunjungi, lalu sisanya; urutan kelas/nama dipertahankan. */
  function bobot(item) {
    if (peringatan(item).length) return 0;
    return item.kunjungan.length ? 2 : 1;
  }

  function kabar(teks, galat) {
    var k = $('kabar');
    k.textContent = teks;
    k.className = 'kabar ' + (galat ? 'kabar--galat' : 'kabar--ok');
    k.hidden = false;
    clearTimeout(timerKabar);
    if (!galat) timerKabar = setTimeout(function () { k.hidden = true; }, 6000);
  }

  function tanggalPendek(iso) {
    if (!iso) return '';
    try { return new Date(iso + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }); } catch (e) { return iso; }
  }

  /* ---------- Tampilan per tempat PKL ---------- */
  function langkahMurid(item) {
    var q = PKLMonitor.kuota(item.kunjungan);
    var w = el('span', 'langkah-baris langkah-baris--kecil');
    w.title = q.terpakai + ' dari ' + q.maks + ' kunjungan';
    w.appendChild(el('span', 'langkah langkah--' + (q.penerjunan ? 'ok' : 'kosong'), 'Penerjunan'));
    w.appendChild(el('span', 'langkah langkah--' + (q.monitoring >= q.maksMonitoring ? 'ok' : (q.monitoring ? 'jalan' : 'kosong')),
      'Monitoring ' + q.monitoring + '/' + q.maksMonitoring));
    w.appendChild(el('span', 'langkah langkah--' + (q.penarikan ? 'ok' : 'kosong'), 'Penarikan'));
    return w;
  }

  function barisMurid(item) {
    var m = item.murid;
    var terakhir = PKLMonitor.terbaru(item.kunjungan);
    var li = el('li', 'tempat__murid');
    var tautan = el('a', 'tempat__nama-murid');
    tautan.href = '/PKL/pembimbing/siswa/?id=' + encodeURIComponent(m.id);
    tautan.appendChild(el('span', 'tempat__nm', m.nama));
    tautan.appendChild(el('span', 'tempat__kelas', m.kelas));
    tautan.appendChild(langkahMurid(item));
    li.appendChild(tautan);
    li.appendChild(el('span', 'tag ' + (terakhir ? 'tag--ok' : 'tag--belum'),
      terakhir ? 'Sudah dikunjungi · ' + tanggalPendek(terakhir.tanggal) : 'Belum dikunjungi'));
    var alasan = peringatan(item);
    if (alasan.length) {
      var p = el('span', 'tag tag--perhatian', 'Perlu perhatian');
      p.title = alasan.join('; ');
      li.appendChild(p);
    }
    return li;
  }

  function blokTempat(g) {
    var ada = !!g.kunci;
    var nama = ada ? ((g.tempat && g.tempat.nama) || 'Tempat PKL') : 'Belum punya tempat PKL';
    var s = el('section', 'tempat');
    var kep = el('div', 'tempat__kepala');
    var judul = el('div', 'tempat__judul');
    judul.appendChild(el('h2', 'tempat__nama', nama));
    var rincian = ada && g.tempat
      ? [g.tempat.alamat, g.tempat.pendamping && 'Pendamping: ' + g.tempat.pendamping, g.tempat.kontak].filter(Boolean).join(' · ')
      : 'Isi tempat PKL murid ini lewat panitia.';
    if (rincian) judul.appendChild(el('p', 'tempat__rincian', rincian));
    kep.appendChild(judul);
    if (ada) {
      var catat = el('button', 'tombol tombol--utama tombol--kecil', 'Catat kunjungan');
      catat.type = 'button';
      catat.addEventListener('click', function () { dialogKunjungan(g); });
      kep.appendChild(catat);
    }
    s.appendChild(kep);

    var jml = g.items.length;
    var progres = el('div', 'tempat__progres');
    var bar = el('span', 'tempat__bar');
    bar.setAttribute('aria-hidden', 'true');
    var isi = el('span', 'tempat__isi');
    isi.style.width = Math.round((g.sudah / jml) * 100) + '%';
    bar.appendChild(isi);
    progres.appendChild(bar);
    progres.appendChild(el('span', 'tempat__ket', g.sudah + ' dari ' + jml + ' murid sudah dikunjungi' + (g.terakhir ? ' · terakhir ' + tanggalPendek(g.terakhir) : '')));
    s.appendChild(progres);

    var ul = el('ul', 'tempat__daftar');
    g.items.forEach(function (it) { ul.appendChild(barisMurid(it)); });
    s.appendChild(ul);
    return s;
  }

  /* ---------- Dialog catat kunjungan untuk satu tempat ---------- */
  function pilihan(nilaiLabel, awal) {
    var s = el('select', 'field__input field__input--polos');
    var k = el('option', null, '— pilih —');
    k.value = '';
    s.appendChild(k);
    nilaiLabel.forEach(function (o) { var op = el('option', null, o[1]); op.value = o[0]; s.appendChild(op); });
    if (awal) s.value = awal;
    return s;
  }

  function dialogKunjungan(g) {
    var dlg = el('dialog', 'dlg');
    dlg.setAttribute('aria-labelledby', 'dlg-kunj');
    var kep = el('div', 'dlg__kepala');
    var h = el('h2', 'dlg__judul', 'Catat kunjungan: ' + ((g.tempat && g.tempat.nama) || ''));
    h.id = 'dlg-kunj';
    kep.appendChild(h);
    dlg.appendChild(kep);
    dlg.addEventListener('close', function () { dlg.remove(); });

    var form = el('form', 'dlg__isi');
    form.noValidate = true;
    var kontrol = {}, pesan = {};
    function kotak(kunci, label, input, lebar) {
      var k = el('div', 'field' + (lebar ? ' field--lebar' : ''));
      var lab = el('label', 'field__label', label);
      input.id = 'kj-' + kunci;
      lab.setAttribute('for', input.id);
      k.appendChild(lab);
      k.appendChild(input);
      var e = el('p', 'field__error');
      e.hidden = true;
      e.id = 'kj-e-' + kunci;
      input.setAttribute('aria-describedby', e.id);
      k.appendChild(e);
      kontrol[kunci] = input;
      pesan[kunci] = e;
      form.appendChild(k);
    }

    var periode = PKLMonitor.ambilPeriode();
    var hitungAwal = {};
    g.items.forEach(function (it) { var j = PKLMonitor.jenisAwal(it.kunjungan); if (j) hitungAwal[j] = (hitungAwal[j] || 0) + 1; });
    var awalJenis = Object.keys(hitungAwal).sort(function (a, b) { return hitungAwal[b] - hitungAwal[a]; })[0] || '';
    var jenisSel = pilihan(PKLMonitor.JENIS.map(function (j) { return [j.nilai, j.label]; }), awalJenis);
    kotak('jenis', 'Jenis kunjungan', jenisSel);
    var batasAkhir = hariIni() < periode.selesai ? hariIni() : periode.selesai;
    var tgl = el('input', 'field__input field__input--polos');
    tgl.type = 'date';
    tgl.min = periode.mulai;
    tgl.max = batasAkhir;
    tgl.value = hariIni() < periode.mulai ? periode.mulai : batasAkhir;
    kotak('tanggal', 'Tanggal kunjungan', tgl);
    kotak('kehadiran', 'Kehadiran murid saat dikunjungi',
      pilihan(PKLMonitor.KEHADIRAN.map(function (x) { return [x.nilai, x.label]; }), 'hadir'));
    var skala = Object.keys(PKLMonitor.SKALA).map(function (n) { return [n, n + ' — ' + PKLMonitor.SKALA[n]]; });
    kotak('sikap', 'Sikap dan disiplin murid', pilihan(skala));
    kotak('kesesuaian', 'Kesesuaian tugas dengan kompetensi', pilihan(skala));
    var cat = el('textarea', 'field__input field__input--teks');
    cat.rows = 3;
    cat.maxLength = PKLMonitor.MAKS_CATATAN;
    cat.placeholder = 'Apa yang dilihat dan dibicarakan saat kunjungan';
    kotak('catatan', 'Catatan kunjungan', cat, true);
    var tin = el('textarea', 'field__input field__input--teks');
    tin.rows = 2;
    tin.maxLength = PKLMonitor.MAKS_TINDAK;
    tin.placeholder = 'Kosongkan bila tidak ada';
    kotak('tindak_lanjut', 'Tindak lanjut', tin, true);

    /* murid yang ikut dicatat: yang belum dikunjungi dicentang lebih dulu */
    var set = el('fieldset', 'field field--lebar tempat__pilih');
    set.appendChild(el('legend', 'field__label', 'Murid yang dikunjungi'));
    var cek = [], teksCek = [];
    g.items.forEach(function (it) {
      var baris = el('label', 'field__cek');
      var cb = el('input');
      cb.type = 'checkbox';
      cb.value = it.murid.id;
      var teks = document.createTextNode('');
      baris.appendChild(cb);
      baris.appendChild(teks);
      set.appendChild(baris);
      cek.push(cb);
      teksCek.push(teks);
    });
    /* murid yang tidak bisa menerima jenis terpilih (sudah ada / kuota penuh) dinonaktifkan dengan alasannya */
    function segarkan(ulang) {
      var jenis = jenisSel.value;
      g.items.forEach(function (it, i) {
        var q = PKLMonitor.kuota(it.kunjungan);
        var alasan = jenis ? PKLMonitor.alasanTidakBisa(it.kunjungan, jenis) : '';
        cek[i].disabled = !!alasan;
        if (alasan) cek[i].checked = false; else if (ulang) cek[i].checked = true;
        teksCek[i].nodeValue = ' ' + it.murid.nama + ' (' + it.murid.kelas + ') — ' + (alasan || q.terpakai + ' dari ' + q.maks + ' kunjungan');
      });
      labelSemua();
    }
    var semuaBtn = el('button', 'link-btn');
    semuaBtn.type = 'button';
    function labelSemua() {
      var aktif = cek.filter(function (c) { return !c.disabled; });
      semuaBtn.textContent = aktif.length && aktif.every(function (c) { return c.checked; }) ? 'Kosongkan semua' : 'Pilih semua';
      semuaBtn.hidden = !aktif.length;
    }
    semuaBtn.addEventListener('click', function () {
      var aktif = cek.filter(function (c) { return !c.disabled; });
      var penuh = aktif.every(function (c) { return c.checked; });
      aktif.forEach(function (c) { c.checked = !penuh; });
      labelSemua();
    });
    cek.forEach(function (c) { c.addEventListener('change', labelSemua); });
    jenisSel.addEventListener('change', function () { segarkan(true); });
    segarkan(true);
    set.appendChild(semuaBtn);
    var ePilih = el('p', 'field__error');
    ePilih.hidden = true;
    set.appendChild(ePilih);
    form.appendChild(set);

    var galat = el('p', 'form-error', '');
    galat.hidden = true;
    galat.setAttribute('role', 'alert');
    form.appendChild(galat);

    var kaki = el('div', 'dlg__kaki');
    var batal = el('button', 'tombol', 'Batal');
    batal.type = 'button';
    batal.addEventListener('click', function () { dlg.close(); });
    var simpan = el('button', 'tombol tombol--utama', 'Simpan kunjungan');
    simpan.type = 'submit';
    kaki.appendChild(batal);
    kaki.appendChild(simpan);
    form.appendChild(kaki);
    dlg.appendChild(form);

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var input = {};
      Object.keys(kontrol).forEach(function (k) { input[k] = kontrol[k].value; });
      var v = PKLMonitor.validasiKunjungan(input, hariIni(), { kunjungan: [] });
      Object.keys(pesan).forEach(function (k) {
        pesan[k].textContent = v.galat[k] || '';
        pesan[k].hidden = !v.galat[k];
        kontrol[k].setAttribute('aria-invalid', v.galat[k] ? 'true' : 'false');
      });
      var ids = cek.filter(function (c) { return c.checked; }).map(function (c) { return c.value; });
      ePilih.textContent = ids.length ? '' : 'Pilih minimal satu murid.';
      ePilih.hidden = ids.length > 0;
      var pertama = Object.keys(v.galat)[0];
      if (pertama) { kontrol[pertama].focus(); return; }
      if (!ids.length) { cek[0].focus(); return; }

      /* tiap murid terpilih diperiksa terhadap kuota dan urutannya sendiri */
      var masalah = [];
      g.items.forEach(function (it) {
        if (ids.indexOf(it.murid.id) === -1) return;
        var r = PKLMonitor.validasiKunjungan(input, hariIni(), { kunjungan: it.kunjungan });
        if (r.galat.tanggal || r.galat.jenis) masalah.push(it.murid.nama + ': ' + (r.galat.jenis || r.galat.tanggal));
      });
      if (masalah.length) {
        galat.textContent = masalah.join(' · ');
        galat.hidden = false;
        return;
      }

      galat.hidden = true;
      simpan.disabled = true;
      batal.disabled = true;
      simpan.textContent = 'Menyimpan…';
      /* admin: kunjungan dicatat atas nama pembimbing tiap murid */
      var atasNama = null;
      if (peranSaya === 'admin') {
        atasNama = {};
        g.items.forEach(function (it) { atasNama[it.murid.id] = it.murid.pembimbing_id; });
      }
      PKLData.simpanKunjunganBanyak(ids, v.nilai, atasNama).then(function (n) {
        dlg.close();
        kabar(n + ' kunjungan dicatat untuk ' + ((g.tempat && g.tempat.nama) || 'tempat ini') + '.', false);
        muat();
      }).catch(function (err) {
        galat.textContent = (err && err.message) || 'Kunjungan belum bisa disimpan. Coba lagi.';
        galat.hidden = false;
        simpan.disabled = false;
        batal.disabled = false;
        simpan.textContent = 'Simpan kunjungan';
      });
    });

    document.body.appendChild(dlg);
    dlg.showModal();
    kontrol.sikap.focus();
  }

  /* ---------- Saring & gambar ---------- */
  function lolos(item, f) {
    if (!f) return true;
    if (f === '__perhatian') return peringatan(item).length > 0;
    if (f === '__belum_dikunjungi') return item.kunjungan.length === 0;
    if (f === '__kosong') return !item.murid.status_pkl;
    return item.murid.status_pkl === f;
  }

  function isiFilter() {
    var s = $('f-status');
    s.textContent = '';
    [['', 'Semua murid'], ['__perhatian', 'Perlu perhatian'], ['__belum_dikunjungi', 'Belum dikunjungi'], ['__kosong', 'Status belum diisi']]
      .concat(PKLKontrol.OPSI.status_pkl.map(function (o) { return [o, o]; }))
      .forEach(function (o) {
        var opt = el('option', null, o[1]);
        opt.value = o[0];
        s.appendChild(opt);
      });
  }

  function gambar() {
    var f = $('f-status').value;
    var hasil = PKLKontrol.cari(semua, $('f-cari').value).filter(function (it) { return lolos(it, f); });
    daftar.textContent = '';
    var perTempat = $('f-tampil').value === 'tempat';
    daftar.className = perTempat ? 'tempat-daftar' : 'grid';
    var satuan, pg;
    if (perTempat) {
      satuan = 'tempat PKL';
      pg = PKLHalaman.potong(PKLMonitor.kelompokTempat(hasil), halaman, PER_TEMPAT);
      pg.baris.forEach(function (g) { daftar.appendChild(blokTempat(g)); });
    } else {
      satuan = 'murid';
      var urut = hasil.map(function (it, i) { return { it: it, i: i }; })
        .sort(function (a, b) { return bobot(a.it) - bobot(b.it) || a.i - b.i; });
      pg = PKLHalaman.potong(urut, halaman, PER_MURID);
      pg.baris.forEach(function (x) { daftar.appendChild(kartu(x.it)); });
    }
    halaman = pg.info.halaman;
    PKLHalaman.pasang($('halaman'), {
      total: pg.info.total, halaman: halaman, ukuran: pg.info.ukuran, satuan: satuan,
      onGanti: function (h) { halaman = h; gambar(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    });
    $('tidak-hasil').hidden = hasil.length > 0 || !semua.length;
  }

  function ringkasan() {
    var r = PKLKontrol.ringkasStatus(semua, hariIni());
    var nilai = {
      total: r.total,
      sudah_mulai: r.per_status['Sudah mulai PKL'] || 0,
      menyusul: (r.per_status['Menyusul - pembinaan'] || 0) + (r.per_status['Menunggu tempat baru'] || 0),
      belum_dikunjungi: r.belum_dikunjungi,
      perhatian: r.perhatian
    };
    Object.keys(nilai).forEach(function (k) {
      var e = $('ringkas').querySelector('[data-r="' + k + '"]');
      if (e) e.textContent = String(nilai[k]);
    });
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
      $('ringkas').hidden = !hasil.length;
      $('saring').hidden = !hasil.length;
      $('kosong').hidden = hasil.length > 0;
      ringkasan();
      gambar();
    }).catch(function () {
      tampilGalat('Daftar murid belum bisa dimuat. Periksa koneksi Anda.');
    });
  }

  isiFilter();
  $('f-cari').addEventListener('input', function () { halaman = 1; gambar(); });
  $('f-status').addEventListener('change', function () { halaman = 1; gambar(); });
  $('f-tampil').addEventListener('change', function () { halaman = 1; gambar(); });

  /* ?filter=perhatian | belum  (dari menu samping) */
  var FILTER_MENU = { perhatian: '__perhatian', belum: '__belum_dikunjungi' };
  var awal = FILTER_MENU[new URLSearchParams(location.search).get('filter')];
  if (awal) $('f-status').value = awal;

  PKLAuth.wajibPeran(['pembimbing', 'admin']).then(function (profil) {
    peranSaya = profil.peran;
    PKLKepala.pasang(profil);
    muat();
  });
})();
