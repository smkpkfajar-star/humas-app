/* ==========================================================================
   Panel KI per hak akses — window.KIPanel
   Menu tiap peran, hitungan ringkasan, dan perpindahan menu lewat #hash.
   Bagian murni juga bisa dimuat Node untuk uji (tests/unit/ki-panel.test.js).
   ========================================================================== */
(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KIPanel = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var MENU = {
    siswa: [['beranda', 'Beranda'], ['info', 'Info KI'], ['data', 'Data Diri'], ['kartu', 'Kartu Saya'], ['sandi', 'Ganti Sandi']],
    guru: [['ringkasan', 'Ringkasan'], ['peserta', 'Siswa Saya'], ['belum', 'Belum Mengisi'], ['kesehatan', 'Catatan Kesehatan'], ['cetak', 'Cetak Daftar'], ['sandi', 'Ganti Sandi']],
    admin: [['ringkasan', 'Ringkasan'], ['info', 'Info KI'], ['peserta', 'Peserta'], ['kaos', 'Ukuran Kaos'], ['kesehatan', 'Catatan Kesehatan'], ['wali', 'Wali Kelas'], ['akun', 'Akun'], ['unduh', 'Unduh Data'], ['sandi', 'Ganti Sandi']]
  };
  /* ikon garis, gaya sama dengan panel PKL */
  var IKON = {
    info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 11v5M12 8h.01',
    beranda: 'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z',
    data: 'M12 20h9M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z',
    kartu: 'M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM8 10h.01M7 15a3 3 0 0 1 6 0M15 9h3M15 13h3',
    ringkasan: 'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z',
    peserta: 'M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0zM22 10v6M6 12.5V16a6 3 0 0 0 12 0v-3.5',
    belum: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18',
    kesehatan: 'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7z',
    cetak: 'M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z',
    kaos: 'M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z',
    wali: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM16 11l2 2 4-4',
    akun: 'M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM20 22a8 8 0 0 0-16 0',
    unduh: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
    sandi: 'M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM7 11V7a5 5 0 0 1 10 0v4',
    pindah: 'M16 3l4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16',
    menu: 'M4 6h16M4 12h16M4 18h16',
    keluar: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9'
  };
  var NAMA_PERAN = { siswa: 'Siswa', guru: 'Guru', admin: 'Admin Humas' };
  var KOSONG = ['', '-', 'tidak', 'tidak ada', 'tidak punya', 'tak ada', 'nihil', 'belum ada'];
  var HURUF = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

  function menuUntuk(peran) {
    return (MENU[peran] || []).map(function (m) { return { id: m[0], label: m[1] }; });
  }

  function urutKelas(a, b) { return String(a).localeCompare(String(b), 'id', { numeric: true }); }

  function perKelas(daftar) {
    var peta = {};
    (daftar || []).forEach(function (b) { (peta[b.kelas] = peta[b.kelas] || []).push(b); });
    return Object.keys(peta).sort(urutKelas).map(function (k) { return { kelas: k, siswa: peta[k] }; });
  }

  function ringkas(daftar) {
    var semua = daftar || [];
    var lengkap = semua.filter(function (b) { return b.lengkap; }).length;
    return {
      total: semua.length, lengkap: lengkap, belum: semua.length - lengkap,
      perKelas: perKelas(semua).map(function (g) {
        return { kelas: g.kelas, total: g.siswa.length, lengkap: g.siswa.filter(function (b) { return b.lengkap; }).length };
      })
    };
  }

  function punyaCatatan(v) {
    return KOSONG.indexOf(String(v == null ? '' : v).trim().toLowerCase().replace(/[.!]+$/, '')) === -1;
  }

  /** Siswa yang salah satu isian kesehatannya berisi sesuatu selain "tidak ada". */
  function catatanKesehatan(daftar) {
    return (daftar || []).filter(function (b) {
      return b.lengkap && [b.riwayat_penyakit, b.alergi_makanan, b.obat_khusus].some(punyaCatatan);
    });
  }

  /** Jumlah siswa (data lengkap) yang punya catatan, per jenis isian kesehatan. */
  function hitungKesehatan(daftar) {
    return [['riwayat_penyakit', 'Riwayat penyakit'], ['alergi_makanan', 'Alergi'], ['obat_khusus', 'Obat khusus']].map(function (x) {
      return [x[1], (daftar || []).filter(function (b) { return b.lengkap && punyaCatatan(b[x[0]]); }).length];
    });
  }

  /** Jumlah kaos per kelas dari data lengkap, ditutup baris Total. */
  function kaosPerKelas(daftar, ukuran) {
    var baris = perKelas(daftar).map(function (g) {
      var jumlah = ukuran.map(function (u) { return g.siswa.filter(function (b) { return b.lengkap && b.ukuran_kaos === u; }).length; });
      return [g.kelas].concat(jumlah, [jumlah.reduce(function (a, n) { return a + n; }, 0)]);
    });
    var total = ['Total'];
    for (var i = 1; i <= ukuran.length + 1; i++) total.push(baris.reduce(function (a, r) { return a + r[i]; }, 0));
    return { judul: ['Kelas'].concat(ukuran, ['Jumlah']), baris: baris.concat([total]) };
  }

  /** Pesan siap salin berisi nama siswa yang belum lengkap; '' bila semua sudah. */
  function pesanPengingat(daftar) {
    var belum = (daftar || []).filter(function (b) { return !b.lengkap; });
    if (!belum.length) return '';
    var teks = ['Pengingat Kunjungan Industri: mohon segera melengkapi Data Diri di aplikasi KI.', 'Siswa yang belum lengkap:'];
    perKelas(belum).forEach(function (g) {
      teks.push('', g.kelas);
      g.siswa.forEach(function (b, i) { teks.push((i + 1) + '. ' + b.nama); });
    });
    teks.push('', 'Terima kasih.');
    return teks.join('\n');
  }

  function sandiAcak() {
    var buf = new Uint32Array(10), c = root.crypto, hasil = '';
    if (c && c.getRandomValues) c.getRandomValues(buf);
    else for (var i = 0; i < 10; i++) buf[i] = Math.floor(Math.random() * 4294967296);
    for (var j = 0; j < 10; j++) hasil += HURUF.charAt(buf[j] % HURUF.length);
    return hasil;
  }

  /* ---------- browser ---------- */
  function el(tag, kelas, teks) {
    var e = document.createElement(tag);
    if (kelas) e.className = kelas;
    if (teks != null) e.textContent = teks;
    return e;
  }
  function ikon(nama) {
    var ns = 'http://www.w3.org/2000/svg';
    var s = document.createElementNS(ns, 'svg');
    [['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '1.8'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true']]
      .forEach(function (a) { s.setAttribute(a[0], a[1]); });
    var p = document.createElementNS(ns, 'path');
    p.setAttribute('d', IKON[nama] || '');
    s.appendChild(p);
    return s;
  }

  /** Kerangka panel: sidebar, bilah atas untuk layar kecil, dan isi halaman. */
  function kerangka(peran, menu, o) {
    var main = document.querySelector('main');
    var atas = document.querySelector('header.top');
    if (atas) atas.hidden = true;
    document.body.classList.add('panel-aktif');

    var rel = el('aside', 'rel');
    rel.id = 'rel';
    rel.setAttribute('aria-label', 'Menu utama');
    var merek = el('a', 'rel__merek');
    merek.href = '/KI/' + peran + '/';
    var logo = el('img');
    logo.src = '/assets/img/logo-sekolah.png';
    logo.alt = ''; logo.width = 36; logo.height = 36;
    var teks = el('span', 'rel__teks');
    teks.appendChild(el('span', 'rel__judul', 'Layanan KI'));
    teks.appendChild(el('span', 'rel__sub', 'Panel ' + NAMA_PERAN[peran]));
    merek.appendChild(logo); merek.appendChild(teks);
    rel.appendChild(merek);

    var nav = el('nav', 'rel__nav');
    nav.setAttribute('aria-label', 'Menu ' + NAMA_PERAN[peran]);
    nav.appendChild(el('p', 'rel__grup', 'Menu'));
    menu.forEach(function (m) {
      var a = el('a', 'rel__item');
      a.href = '#' + m.id;
      a.title = m.label;
      a.appendChild(ikon(m.id));
      a.appendChild(el('span', 'rel__label', m.label));
      nav.appendChild(a);
    });
    rel.appendChild(nav);

    var nama = String(o.nama || 'Pengguna');
    var pengguna = el('div', 'rel__pengguna');
    pengguna.appendChild(el('span', 'rel__avatar', nama.trim().charAt(0).toUpperCase() || '?'));
    var info = el('span', 'rel__info');
    info.appendChild(el('span', 'rel__nama', nama));
    info.appendChild(el('span', 'rel__peran', NAMA_PERAN[peran]));
    pengguna.appendChild(info);
    var keluar = el('button', 'rel__keluar');
    keluar.type = 'button';
    keluar.title = 'Keluar';
    keluar.setAttribute('aria-label', 'Keluar dari Layanan KI');
    keluar.appendChild(ikon('keluar'));
    keluar.appendChild(el('span', 'rel__keluar-teks', 'Keluar'));
    keluar.addEventListener('click', function () { if (o.keluar) o.keluar(); });
    pengguna.appendChild(keluar);
    rel.appendChild(pengguna);

    var panel = el('div', 'panel'), isi = el('div', 'panel__isi'), bar = el('div', 'panel__bar');
    var burger = el('button', 'panel__menu');
    burger.type = 'button';
    burger.setAttribute('aria-label', 'Buka menu');
    burger.setAttribute('aria-controls', 'rel');
    burger.setAttribute('aria-expanded', 'false');
    burger.appendChild(ikon('menu'));
    bar.appendChild(burger);
    bar.appendChild(el('span', 'panel__bar-judul', 'Panel ' + NAMA_PERAN[peran]));
    bar.appendChild(el('span', 'panel__bar-ruang'));
    var latar = el('div', 'rel__latar');
    main.parentNode.insertBefore(panel, main);
    isi.appendChild(bar);
    isi.appendChild(main);
    var kaki = document.querySelector('footer.foot');
    if (kaki) isi.appendChild(kaki);
    panel.appendChild(rel);
    panel.appendChild(isi);
    panel.appendChild(latar);

    function buka(ya) {
      document.body.classList.toggle('rel-buka', ya);
      burger.setAttribute('aria-expanded', ya ? 'true' : 'false');
    }
    function lebar(ya) { rel.classList.toggle('rel--buka', !!ya); }
    burger.addEventListener('click', function () { buka(!document.body.classList.contains('rel-buka')); });
    latar.addEventListener('click', function () { buka(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') buka(false); });
    rel.addEventListener('mouseenter', function () { lebar(true); });
    rel.addEventListener('mouseleave', function () { lebar(false); });
    rel.addEventListener('focusin', function (e) { if (e.target.matches && e.target.matches(':focus-visible')) lebar(true); });
    rel.addEventListener('focusout', function () { setTimeout(function () { if (!rel.contains(document.activeElement)) lebar(false); }, 0); });
    nav.addEventListener('click', function () { buka(false); lebar(false); });
  }

  /** Menambah tautan ke panel lain di bawah menu (guru yang merangkap admin). */
  function tautan(label, alamat) {
    var nav = document.querySelector('.rel__nav');
    if (!nav || nav.querySelector('a[href="' + alamat + '"]')) return;
    var a = el('a', 'rel__item');
    a.href = alamat;
    a.title = label;
    a.appendChild(ikon('pindah'));
    a.appendChild(el('span', 'rel__label', label));
    nav.appendChild(a);
  }

  var terkunci = null, segarkan = null;
  /** Menahan panel pada satu menu (null = bebas lagi). */
  function kunci(id) {
    terkunci = id || null;
    if (segarkan) segarkan();
  }

  /** Memasang kerangka lalu menampilkan satu bagian [data-menu] sesuai #hash; menu pertama bila tidak dikenal.
      o: { nama, keluar } */
  function pasang(peran, o) {
    var menu = menuUntuk(peran);
    kerangka(peran, menu, o || {});
    function tampil() {
      var h = String(root.location.hash || '').replace('#', '');
      if (!menu.some(function (m) { return m.id === h; })) h = menu[0] && menu[0].id;
      if (terkunci) h = terkunci;
      Array.prototype.forEach.call(document.querySelectorAll('[data-menu]'), function (s) { s.hidden = s.getAttribute('data-menu') !== h; });
      Array.prototype.forEach.call(document.querySelectorAll('.rel__item'), function (a) {
        var aktif = a.getAttribute('href') === '#' + h;
        a.classList.toggle('rel__item--aktif', aktif);
        var tertutup = !!terkunci && a.getAttribute('href') !== '#' + terkunci;
        a.classList.toggle('rel__item--terkunci', tertutup);
        if (tertutup) a.setAttribute('aria-disabled', 'true'); else a.removeAttribute('aria-disabled');
        if (aktif) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      });
      menu.forEach(function (m) { if (m.id === h) document.getElementById('judul').textContent = m.label; });
    }
    root.addEventListener('hashchange', tampil);
    segarkan = tampil;
    tampil();
  }

  return {
    IKON: IKON, hitungKesehatan: hitungKesehatan, menuUntuk: menuUntuk, ringkas: ringkas, punyaCatatan: punyaCatatan, catatanKesehatan: catatanKesehatan,
    kaosPerKelas: kaosPerKelas, pesanPengingat: pesanPengingat, sandiAcak: sandiAcak, pasang: pasang, kunci: kunci, tautan: tautan
  };
});
