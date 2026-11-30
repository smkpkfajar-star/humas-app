/* ==========================================================================
   Daftar siswa bimbingan (/PKL/pembimbing/) dengan ringkasan kunjungan.
   Hanya pembimbing/admin; data dibatasi RLS. Semua teks dari database
   dimasukkan lewat textContent, tidak pernah innerHTML.
   Butuh: supabase-js, supabase-config.js, pkl-auth.js, pkl-data.js,
          pkl-monitor.js, pkl-kepala.js
   ========================================================================== */
(function () {
  'use strict';

  var daftar = document.getElementById('daftar');
  var kosong = document.getElementById('kosong');
  var galat = document.getElementById('galat');
  var ringkas = document.getElementById('ringkas');
  var SVG = 'http://www.w3.org/2000/svg';

  function el(tag, kelas, teks) {
    var e = document.createElement(tag);
    if (kelas) e.className = kelas;
    if (teks != null) e.textContent = teks;
    return e;
  }

  function ikonSiswa() {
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

  function tanggal(iso) {
    if (!iso) return '';
    try { return new Date(iso + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return iso; }
  }

  function kartu(item) {
    var s = item.siswa;
    var terakhir = PKLMonitor.terbaru(item.kunjungan);
    var alasan = PKLMonitor.perluPerhatian(terakhir);
    var k = el('a', 'card');
    k.href = '/PKL/pembimbing/siswa/?id=' + encodeURIComponent(s.id);

    var ikon = el('span', 'card__icon');
    ikon.appendChild(ikonSiswa());
    var badan = el('span', 'card__body');
    badan.appendChild(el('span', 'card__name', s.nama));
    badan.appendChild(el('span', 'card__desc', [s.nis, s.kelas, s.prodi].filter(Boolean).join(' · ')));
    if (s.tempat_nama) badan.appendChild(el('span', 'card__desc', 'PKL di ' + s.tempat_nama));

    var tags = el('span', 'card__tags');
    if (terakhir) {
      tags.appendChild(el('span', 'tag' + (alasan.length ? '' : ' tag--ok'),
        item.kunjungan.length + ' kunjungan · terakhir ' + tanggal(terakhir.tanggal)));
    } else {
      tags.appendChild(el('span', 'tag', 'Belum pernah dikunjungi'));
    }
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

  /* Perlu perhatian dulu, lalu yang belum dikunjungi, lalu sisanya; urutan nama dipertahankan. */
  function bobot(item) {
    var terakhir = PKLMonitor.terbaru(item.kunjungan);
    if (PKLMonitor.perluPerhatian(terakhir).length) return 0;
    return terakhir ? 2 : 1;
  }

  function tampilGalat(pesan) {
    galat.textContent = '';
    galat.appendChild(document.createTextNode(pesan + ' '));
    var ulang = el('button', 'link-btn', 'Coba lagi');
    ulang.type = 'button';
    ulang.addEventListener('click', muat);
    galat.appendChild(ulang);
    galat.hidden = false;
  }

  function muat() {
    galat.hidden = true;
    PKLData.daftarSiswaBimbingan().then(function (hasil) {
      var r = PKLMonitor.ringkasDaftar(hasil);
      Object.keys(r).forEach(function (k) {
        var e = ringkas.querySelector('[data-r="' + k + '"]');
        if (e) e.textContent = String(r[k]);
      });
      ringkas.hidden = hasil.length === 0;
      kosong.hidden = hasil.length > 0;
      daftar.textContent = '';
      hasil.map(function (it, i) { return { it: it, i: i }; })
        .sort(function (a, b) { return bobot(a.it) - bobot(b.it) || a.i - b.i; })
        .forEach(function (x) { daftar.appendChild(kartu(x.it)); });
    }).catch(function () {
      tampilGalat('Daftar siswa belum bisa dimuat. Periksa koneksi Anda.');
    });
  }

  PKLAuth.wajibPeran(['pembimbing', 'admin']).then(function (profil) {
    PKLKepala.pasang(profil);
    muat();
  });
})();
