/* ==========================================================================
   Kerangka panel PKL: sidebar kiri per peran + bilah atas di layar kecil.
   Pemakaian (setelah wajibPeran):  PKLKepala.pasang(profil)
   Mengubah halaman yang punya <header class="top"> dan <main>: header lama
   disembunyikan, main + footer dipindah ke samping sidebar. Menu berbeda untuk
   admin (data seluruh layanan) dan pembimbing (murid bimbingannya).
   Nama dimasukkan sebagai teks (bukan HTML).
   ========================================================================== */
(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PKLKepala = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var SVG = 'http://www.w3.org/2000/svg';
  var IKON = {
    ringkasan: 'M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z',
    akun: 'M18 21a8 8 0 0 0-16 0M10 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3',
    murid: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
    tempat: 'M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0M12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    kunjungan: 'M8 2h8v4H8zM16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M9 14l2 2 4-4',
    kejadian: 'M21.73 18l-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3M12 9v4M12 17h.01',
    laporan: 'M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7zM14 2v4a2 2 0 0 0 2 2h4M10 9H8M16 13H8M16 17H8',
    mata: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    rumah: 'M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
    pindah: 'M16 3l4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16',
    menu: 'M3 12h18M3 6h18M3 18h18',
    plot: 'M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.7-1.1 2-1.7 3.3-1.7H22M18 2l4 4-4 4M2 6h1.9c1.5 0 2.9.9 3.6 2.2M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8M18 14l4 4-4 4',
    pengaturan: 'M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4',
    lonceng: 'M10.268 21a2 2 0 0 0 3.464 0M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326',
    jam: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18',
    tepi: 'M11 17l-5-5 5-5M18 17l-5-5 5-5',
    keluar: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
    bantuan: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.9 4.9l4.3 4.3M14.8 14.8l4.3 4.3M14.8 9.2l4.3-4.3M4.9 19.1l4.3-4.3',
    dudi: 'M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18zM6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2M10 6h4M10 10h4M10 14h4M10 18h4',
    walas: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM16 11l2 2 4-4',
    rekap: 'M3 3v16a2 2 0 0 0 2 2h16M18 17V9M13 17V5M8 17v-3',
    ekspor: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
    riwayat: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8M3 3v5h5M12 7v5l4 2',
    siswa: 'M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0zM22 10v6M6 12.5V16a6 3 0 0 0 12 0v-3.5',
    lengkapi: 'M12 20h9M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z',
    kelas: 'M12 7v14M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z',
    tabel: 'M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 9h18M3 15h18M9 3v18'
  };

  /* ---------- Menu per peran (bagian murni, bisa diuji) ---------- */
  /* Tabel kontrol semua murid: dilihat pembimbing dan panitia, diubah hanya oleh pembimbing murid itu. */
  /* Progres kelas (khusus wali kelas): tiga tahap kunjungan murid di kelas yang diwalasi. Murid bimbingan dan semua murid (admin) sudah ada di Tabel monitoring. */
  /* Wali kelas: fitur tersendiri (grup menu sendiri) yang hanya muncul bagi pembimbing yang ditetapkan superadmin. */

  function menuAdmin() {
    var d = function (id, label, ikon) {
      return { id: id, label: label, ikon: ikon, href: '/PKL/admin/#' + id };
    };
    return [
      { judul: 'Ikhtisar', item: [d('ringkasan', 'Ringkasan', 'ringkasan')] },
      { judul: 'Pantau', item: [d('bantuan', 'Antrean bantuan', 'bantuan'), d('pengingat', 'Pengingat kunjungan', 'lonceng'), d('dudi', 'Data DUDI', 'dudi')] },
      { judul: 'Kelola', item: [d('plot', 'Plot pembimbing', 'plot'), d('walas', 'Kelas', 'walas'), d('pengaturan', 'Pengaturan PKL', 'pengaturan')] },
      { judul: 'Laporan', item: [d('rekap', 'Rekap & cetak', 'rekap'), d('ekspor', 'Ekspor PDF', 'ekspor'), d('riwayat', 'Riwayat perubahan', 'riwayat')] },
      { judul: 'Data layanan', item: [
        d('profil', 'Akun', 'akun'), d('siswa', 'Murid', 'siswa'), d('tempat', 'Tempat PKL', 'tempat'),
        d('kunjungan', 'Kunjungan', 'kunjungan'), d('kejadian', 'Kejadian', 'kejadian')
      ] }
    ];
  }

  /* Halaman panel pembimbing: satu menu = satu halaman sendiri (bukan tab dalam satu halaman). */
  var HALAMAN_PEMBIMBING = { bimbingan: '/PKL/pembimbing/', data: '/PKL/pembimbing/data/', kelas: '/PKL/pembimbing/kelas/' };

  /**
   * Guru punya dua panel terpisah agar tidak tercampur:
   *   'pembimbing' (Panel Pembimbing, hijau): Checklist bimbingan (+ Pantau kelas bagi wali kelas)
   *   'data'       (Panel Data PKL, biru)   : Lengkapi data murid dan tempat PKL
   */
  var PANEL_GURU = {
    pembimbing: { judul: 'Panel Pembimbing', beranda: HALAMAN_PEMBIMBING.bimbingan },
    data: { judul: 'Panel Data PKL', beranda: HALAMAN_PEMBIMBING.data }
  };
  function panelGuru(pathname) { return bagianPembimbing(pathname) === 'data' ? 'data' : 'pembimbing'; }

  /** Menu panel guru. panel 'data' hanya berisi Lengkapi data; panel pembimbing berisi checklist (+ grup Wali kelas). */
  function menuPembimbing(kelasWalas, panel) {
    if (panel === 'data') return [{ judul: 'Data murid', item: [{ id: 'data', label: 'Lengkapi data', ikon: 'lengkapi', href: HALAMAN_PEMBIMBING.data }] }];
    var menu = [{ judul: 'Bimbingan', item: [{ id: 'bimbingan', label: 'Checklist bimbingan', ikon: 'kunjungan', href: HALAMAN_PEMBIMBING.bimbingan }] }];
    if (kelasWalas && kelasWalas.length) menu.push({ judul: 'Wali kelas', item: [{ id: 'kelas', label: 'Pantau kelas', ikon: 'kelas', href: HALAMAN_PEMBIMBING.kelas }] });
    return menu;
  }

  /** Tautan untuk pindah ke panel guru yang lain. */
  function menuPindah(panel) {
    return panel === 'data'
      ? [{ id: 'ke-pembimbing', label: 'Panel Pembimbing', ikon: 'pindah', href: HALAMAN_PEMBIMBING.bimbingan }]
      : [{ id: 'ke-data', label: 'Panel Data PKL', ikon: 'pindah', href: HALAMAN_PEMBIMBING.data }];
  }

  /** Bagian panel pembimbing dari alamat halaman: 'bimbingan' | 'data' | 'kelas'. */
  function bagianPembimbing(pathname) {
    var p = String(pathname || '');
    if (p.indexOf('/PKL/pembimbing/data') === 0) return 'data';
    if (p.indexOf('/PKL/pembimbing/kelas') === 0) return 'kelas';
    return 'bimbingan';
  }

  /** id item menu yang aktif untuk lokasi {pathname, search, hash} dan peran. */
  function itemAktif(peran, lok) {
    var path = lok.pathname || '';
    if (peran === 'admin' && path.indexOf('/PKL/admin/') === 0) {
      var h = String(lok.hash || '').replace('#', '');
      return h || 'ringkasan';
    }
    if (path.indexOf('/PKL/pembimbing') === 0) {
      if (peran === 'admin') return '';
      return bagianPembimbing(path);
    }
    return '';
  }

  /** Menu tambahan untuk guru yang merangkap admin. peran = yang berlaku di panel ini. */
  function menuRangkap(peran) {
    if (peran === 'admin') return [{ id: 'ke-guru', label: 'Panel Pembimbing', ikon: 'pindah', href: '/PKL/pembimbing/' }];
    return [{ id: 'ke-admin', label: 'Panel Super Admin', ikon: 'pindah', href: '/PKL/admin/' },
      { id: 'ke-akun', label: 'Kelola akun', ikon: 'akun', href: '/PKL/admin/#profil' }];
  }

  var api = { HALAMAN_PEMBIMBING: HALAMAN_PEMBIMBING, PANEL_GURU: PANEL_GURU, panelGuru: panelGuru, menuPindah: menuPindah, bagianPembimbing: bagianPembimbing, menuRangkap: menuRangkap, menuAdmin: menuAdmin, menuPembimbing: menuPembimbing, itemAktif: itemAktif, pasang: function () {}, lencana: function () {}, tandaiWalas: function () {} };
  if (typeof document === 'undefined') return api;

  /* ---------- Bagian browser ---------- */
  function el(tag, kelas, teks) {
    var e = document.createElement(tag);
    if (kelas) e.className = kelas;
    if (teks != null) e.textContent = teks;
    return e;
  }
  function ikon(nama) {
    var s = document.createElementNS(SVG, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('fill', 'none');
    s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '1.75');
    s.setAttribute('stroke-linecap', 'round');
    s.setAttribute('stroke-linejoin', 'round');
    s.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS(SVG, 'path');
    p.setAttribute('d', IKON[nama] || IKON.ringkasan);
    s.appendChild(p);
    return s;
  }

  var peranSaya = '';
  var panelSaya = '';
  var tautan = {};
  var ref = {}; /* bagian panel yang diubah belakangan (menu wali kelas, label peran) */

  function tandaiAktif() {
    var id = itemAktif(peranSaya, root.location);
    Object.keys(tautan).forEach(function (k) {
      var a = tautan[k];
      var on = k === id;
      a.classList.toggle('rel__item--aktif', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  api.lencana = function (id, teks) {
    var a = tautan[id];
    if (!a) return;
    var b = a.querySelector('.rel__lencana');
    if (!b) { b = el('span', 'rel__lencana'); a.appendChild(b); }
    b.textContent = String(teks);
  };

  /* Peran dikira dari alamat halaman agar bentuk kerangka sama dengan menu aslinya (admin: /PKL/admin/). */
  function peranDariAlamat() {
    return String(root.location.pathname || '').indexOf('/PKL/admin/') === 0 ? 'admin' : 'pembimbing';
  }

  function skel(kelas) { return el('span', 'skel ' + kelas); }

  /**
   * Memasang kerangka panel (sidebar berkilau + bilah atas) SEGERA, sebelum masuk diverifikasi,
   * supaya halaman tidak melompat. pasang() lalu mengisi kerangka ini dengan menu sebenarnya.
   */
  api.kerangka = function () {
    var main = document.querySelector('main');
    if (!main || document.querySelector('.panel')) return;
    var admin = peranDariAlamat() === 'admin';
    var lama = document.querySelector('header.top');
    if (lama) lama.hidden = true;
    document.body.classList.add('panel-aktif');
    document.documentElement.classList.remove('panel-awal');

    var rel = el('aside', 'rel rel--memuat');
    rel.id = 'rel';
    rel.setAttribute('aria-busy', 'true');
    rel.setAttribute('aria-label', 'Menu utama');
    var merek = el('div', 'rel__merek');
    merek.appendChild(skel('skel--logo'));
    var teks = el('span', 'rel__teks rel__teks--memuat');
    teks.appendChild(skel('skel--teks skel--w80'));
    teks.appendChild(skel('skel--teks skel--w60'));
    merek.appendChild(teks);
    rel.appendChild(merek);
    var nav = el('div', 'rel__nav');
    nav.setAttribute('aria-hidden', 'true');
    (admin ? menuAdmin() : menuPembimbing(null, panelGuru(root.location.pathname))).forEach(function (grup) {
      nav.appendChild(skel('skel--grup'));
      grup.item.forEach(function () { nav.appendChild(skel('skel--item')); });
    });
    rel.appendChild(nav);
    var pengguna = el('div', 'rel__pengguna');
    pengguna.setAttribute('aria-hidden', 'true');
    pengguna.appendChild(skel('skel--avatar'));
    var info = el('span', 'rel__info');
    info.appendChild(skel('skel--teks skel--w80'));
    info.appendChild(skel('skel--teks skel--w60'));
    pengguna.appendChild(info);
    rel.appendChild(pengguna);
    rel.appendChild(el('span', 'sr-only', 'Memuat menu'));

    var isi = el('div', 'panel__isi');
    var bar = el('div', 'panel__bar panel__bar--memuat');
    bar.setAttribute('aria-hidden', 'true');
    bar.appendChild(skel('skel--menu'));
    bar.appendChild(skel('skel--teks skel--judul-bar'));
    bar.appendChild(el('span', 'panel__bar-ruang'));
    var panel = el('div', 'panel');
    main.parentNode.insertBefore(panel, main);
    isi.appendChild(bar);
    var foot = document.querySelector('footer.foot');
    isi.appendChild(main);
    if (foot) isi.appendChild(foot);
    panel.appendChild(rel);
    panel.appendChild(isi);
  };

  api.pasang = function (profil) {
    try {
      pasangPanel(profil);
    } catch (e) {
      /* panel gagal dipasang: kembalikan tampilan lama agar halaman tetap berfungsi */
      var h = document.querySelector('header.top');
      if (h) h.hidden = false;
      document.body.classList.remove('panel-aktif');
      document.body.classList.add('panel-gagal');
      if (root.console) root.console.error('Panel PKL gagal dipasang', e);
    }
  };

  function pasangPanel(profil) {
    api.kerangka();
    var rel = document.getElementById('rel');
    if (!rel || rel.getAttribute('data-siap')) return;
    var admin = profil.peran === 'admin';
    peranSaya = profil.peran;
    var nama = profil.nama || profil.nomor_induk || '—';
    var panel = panelGuru(root.location.pathname);
    panelSaya = panel;
    var judulPanel = admin ? 'Panel Super Admin' : PANEL_GURU[panel].judul;

    /* ----- sidebar: isi kerangka dengan menu sebenarnya ----- */
    rel.textContent = '';
    rel.className = 'rel';
    rel.removeAttribute('aria-busy');
    rel.setAttribute('data-siap', '1');
    var merek = el('a', 'rel__merek');
    merek.href = admin ? '/PKL/admin/' : PANEL_GURU[panel].beranda;
    var logo = el('img');
    logo.src = '/assets/img/logo-sekolah.png';
    logo.alt = '';
    logo.width = 36; logo.height = 36;
    var teksMerek = el('span', 'rel__teks');
    teksMerek.appendChild(el('span', 'rel__judul', 'Layanan PKL'));
    ref.sub = el('span', 'rel__sub', judulPanel);
    teksMerek.appendChild(ref.sub);
    merek.appendChild(logo); merek.appendChild(teksMerek);
    rel.appendChild(merek);

    var nav = el('nav', 'rel__nav');
    nav.setAttribute('aria-label', admin ? 'Menu admin' : 'Menu ' + judulPanel);
    (admin ? menuAdmin() : menuPembimbing(null, panel)).forEach(function (grup) {
      nav.appendChild(el('p', 'rel__grup', grup.judul));
      grup.item.forEach(function (it) {
        var a = el('a', 'rel__item');
        a.href = it.href;
        a.title = it.label;
        a.appendChild(ikon(it.ikon));
        a.appendChild(el('span', 'rel__label', it.label));
        tautan[it.id] = a;
        nav.appendChild(a);
      });
    });
    if (!admin) {
      /* grup menu Wali kelas (tandaiWalas) disisipkan sebelum grup ini */
      ref.pindah = el('p', 'rel__grup', 'Pindah panel');
      nav.appendChild(ref.pindah);
      menuPindah(panel).forEach(function (it) {
        var a = el('a', 'rel__item');
        a.href = it.href;
        a.title = it.label;
        a.appendChild(ikon(it.ikon));
        a.appendChild(el('span', 'rel__label', it.label));
        nav.appendChild(a);
      });
    }
    if (profil.rangkap) {
      nav.appendChild(el('p', 'rel__grup', 'Hak admin'));
      menuRangkap(profil.peran).forEach(function (it) {
        var a = el('a', 'rel__item');
        a.href = it.href;
        a.title = it.label;
        a.appendChild(ikon(it.ikon));
        a.appendChild(el('span', 'rel__label', it.label));
        nav.appendChild(a);
      });
    }
    rel.appendChild(nav);
    ref.nav = nav;

    var pengguna = el('div', 'rel__pengguna');
    pengguna.appendChild(el('span', 'rel__avatar', nama.trim().charAt(0).toUpperCase() || '?'));
    var info = el('span', 'rel__info');
    info.appendChild(el('span', 'rel__nama', nama));
    ref.peran = el('span', 'rel__peran', admin ? 'Super Admin' : 'Pembimbing PKL');
    info.appendChild(ref.peran);
    pengguna.appendChild(info);
    var keluar = el('button', 'rel__keluar');
    keluar.type = 'button';
    keluar.setAttribute('aria-label', 'Keluar dari Layanan PKL');
    keluar.title = 'Keluar';
    keluar.appendChild(ikon('keluar'));
    keluar.appendChild(el('span', 'rel__keluar-teks', 'Keluar'));
    keluar.addEventListener('click', function () {
      root.PKLAuth.keluar().catch(function () { /* tetap keluar di sisi browser */ }).then(function () {
        root.location.replace('/PKL/masuk/');
      });
    });
    pengguna.appendChild(keluar);
    rel.appendChild(pengguna);

    /* tombol di tepi: kecilkan sidebar jadi ikon saja (laptop); pilihan diingat di browser ini */
    /* menu berupa rel ikon yang melebar saat disorot (CSS); tidak ada tombol kecilkan/besarkan */
    document.body.classList.remove('rel-mini');

    /* ----- bilah atas (layar kecil) + latar tutup ----- */
    var panel = document.querySelector('.panel');
    var bar = document.querySelector('.panel__bar');
    bar.textContent = '';
    bar.className = 'panel__bar';
    bar.removeAttribute('aria-hidden');
    var burger = el('button', 'panel__menu');
    burger.type = 'button';
    burger.setAttribute('aria-label', 'Buka menu');
    burger.setAttribute('aria-controls', 'rel');
    burger.setAttribute('aria-expanded', 'false');
    burger.appendChild(ikon('menu'));
    bar.appendChild(burger);
    ref.barJudul = el('span', 'panel__bar-judul', judulPanel);
    bar.appendChild(ref.barJudul);
    bar.appendChild(el('span', 'panel__bar-ruang'));
    var latar = el('div', 'rel__latar');

    function buka(ya) {
      document.body.classList.toggle('rel-buka', ya);
      burger.setAttribute('aria-expanded', ya ? 'true' : 'false');
      if (ya) { var p = rel.querySelector('.rel__item'); if (p) p.focus(); } else if (document.activeElement && rel.contains(document.activeElement)) burger.focus();
    }
    burger.addEventListener('click', function () { buka(!document.body.classList.contains('rel-buka')); });
    latar.addEventListener('click', function () { buka(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.body.classList.contains('rel-buka')) buka(false); });
    nav.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('a')) buka(false); });

    panel.appendChild(latar);

    tandaiAktif();
    root.addEventListener('hashchange', tandaiAktif);
    if (!admin && panel === 'pembimbing') muatWalasPanel(profil);
  }

  /**
   * Menambahkan fitur wali kelas ke panel: grup menu "Wali kelas" sendiri, label peran, dan judul panel,
   * supaya jelas terlihat bahwa akun ini juga wali kelas. Dipanggil sekali; abaikan bila bukan wali kelas.
   */
  api.tandaiWalas = function (kelas) {
    if (peranSaya !== 'guru' || panelSaya !== 'pembimbing' || !kelas || !kelas.length || !ref.nav || ref.walas) return;
    ref.walas = true;
    var sisip = function (n) { if (ref.pindah) ref.nav.insertBefore(n, ref.pindah); else ref.nav.appendChild(n); };
    menuPembimbing(kelas).slice(1).forEach(function (grup) {
      sisip(el('p', 'rel__grup rel__grup--walas', grup.judul));
      grup.item.forEach(function (it) {
        var a = el('a', 'rel__item rel__item--walas');
        a.href = it.href;
        a.title = it.label + ': ' + kelas.join(', ');
        a.appendChild(ikon(it.ikon));
        a.appendChild(el('span', 'rel__label', it.label));
        tautan[it.id] = a;
        sisip(a);
      });
    });
    if (ref.sub) ref.sub.textContent = 'Pembimbing & Wali Kelas';
    if (ref.peran) ref.peran.textContent = 'Pembimbing & Wali kelas';
    if (ref.barJudul) ref.barJudul.textContent = 'Pembimbing & Wali Kelas';
    tandaiAktif();
  };

  /** Daftar kelas wali dari cache (seketika); bila belum ada, diambil sekali lalu disimpan. Gagal = anggap bukan wali kelas. */
  function muatWalasPanel(profil) {
    var terap = function (daftar) { if (daftar && daftar.length) api.tandaiWalas(daftar); };
    var hit = root.PKLCache && profil.id ? root.PKLCache.baca(profil.id, 'walas') : null;
    if (hit) { terap(hit.data); return; }
    if (root.PKLData && root.PKLData.kelasWalasSaya) root.PKLData.kelasWalasSaya().then(terap).catch(function () { /* migrasi belum ada: tanpa fitur wali kelas */ });
  }

  api.kerangka();
  return api;
});
