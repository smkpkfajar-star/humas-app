/* ==========================================================================
   Daftar siswa bimbingan (/PKL/pembimbing/).
   Hanya pembimbing/admin; data dibatasi RLS. Semua teks dari database
   dimasukkan lewat textContent, tidak pernah innerHTML.
   Butuh: supabase-js, supabase-config.js, pkl-auth.js, pkl-data.js, pkl-kepala.js
   ========================================================================== */
(function () {
  'use strict';

  var daftar = document.getElementById('daftar');
  var kosong = document.getElementById('kosong');
  var galat = document.getElementById('galat');

  var STATUS = {
    draf:         { teks: 'Belum dikirim',        ok: false },
    dikirim:      { teks: 'Menunggu diperiksa',   ok: false },
    perlu_revisi: { teks: 'Perlu revisi',         ok: false },
    disetujui:    { teks: 'Disetujui',            ok: true }
  };
  var SVG = 'http://www.w3.org/2000/svg';

  function el(tag, kelas, teks) {
    var e = document.createElement(tag);
    if (kelas) e.className = kelas;
    if (teks != null) e.textContent = teks;
    return e;
  }

  function ikonDokumen() {
    var s = document.createElementNS(SVG, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('fill', 'none');
    s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '2');
    s.setAttribute('stroke-linecap', 'round');
    s.setAttribute('stroke-linejoin', 'round');
    s.setAttribute('aria-hidden', 'true');
    ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6M16 13H8M16 17H8'].forEach(function (d) {
      var p = document.createElementNS(SVG, 'path');
      p.setAttribute('d', d);
      s.appendChild(p);
    });
    return s;
  }

  function tanggal(iso) {
    if (!iso) return '';
    try { return new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return ''; }
  }

  function kartu(item) {
    var ada = !!item.laporan;
    var st = ada ? (STATUS[item.laporan.status] || STATUS.draf) : { teks: 'Belum mengirim laporan', ok: false };
    var k = el(ada ? 'a' : 'div', 'card' + (ada ? '' : ' card--off'));
    if (ada) k.href = '/PKL/pembimbing/laporan/?id=' + encodeURIComponent(item.laporan.id);

    var ikon = el('span', 'card__icon');
    ikon.appendChild(ikonDokumen());
    var badan = el('span', 'card__body');
    badan.appendChild(el('span', 'card__name', item.siswa.nama));
    var rincian = [item.siswa.nomor_induk, item.siswa.prodi].filter(Boolean).join(' · ');
    if (ada && item.laporan.dikirim_pada) rincian += (rincian ? ' · ' : '') + 'dikirim ' + tanggal(item.laporan.dikirim_pada);
    badan.appendChild(el('span', 'card__desc', rincian));
    var tags = el('span', 'card__tags');
    tags.appendChild(el('span', 'tag' + (st.ok ? ' tag--ok' : ''), st.teks));
    badan.appendChild(tags);
    k.appendChild(ikon);
    k.appendChild(badan);
    return k;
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
      daftar.textContent = '';
      kosong.hidden = hasil.length > 0;
      hasil.forEach(function (item) { daftar.appendChild(kartu(item)); });
    }).catch(function () {
      tampilGalat('Daftar siswa belum bisa dimuat. Periksa koneksi Anda.');
    });
  }

  PKLAuth.wajibPeran(['pembimbing', 'admin']).then(function (profil) {
    PKLKepala.pasang(profil);
    muat();
  });
})();
