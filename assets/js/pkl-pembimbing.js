/* ==========================================================================
   Daftar murid bimbingan (/PKL/pembimbing/): ringkasan status, pencarian,
   filter, dan lencana peringatan. Guru melihat muridnya; panitia (admin) semua.
   Pembatasan oleh RLS. Semua teks dari database lewat textContent.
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
      ? item.kunjungan.length + ' kunjungan · terakhir ' + tanggal(terakhir.tanggal)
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
    hasil.map(function (it, i) { return { it: it, i: i }; })
      .sort(function (a, b) { return bobot(a.it) - bobot(b.it) || a.i - b.i; })
      .forEach(function (x) { daftar.appendChild(kartu(x.it)); });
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
    PKLData.daftarSiswaBimbingan().then(function (hasil) {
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
  $('f-cari').addEventListener('input', gambar);
  $('f-status').addEventListener('change', gambar);

  /* ?filter=perhatian | belum  (dari menu samping) */
  var FILTER_MENU = { perhatian: '__perhatian', belum: '__belum_dikunjungi' };
  var awal = FILTER_MENU[new URLSearchParams(location.search).get('filter')];
  if (awal) $('f-status').value = awal;

  PKLAuth.wajibPeran(['pembimbing', 'admin']).then(function (profil) {
    PKLKepala.pasang(profil);
    muat();
  });
})();
