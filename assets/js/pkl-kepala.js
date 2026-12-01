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
    ringkasan: 'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z',
    akun: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
    murid: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
    tempat: 'M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0zM12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    kunjungan: 'M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11',
    kejadian: 'M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01',
    laporan: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8',
    mata: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    rumah: 'M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 22V12h6v10',
    menu: 'M3 12h18M3 6h18M3 18h18',
    plot: 'M16 3l4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16',
    pengaturan: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',
    lonceng: 'M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0',
    jam: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18',
    tepi: 'M11 17l-5-5 5-5M18 17l-5-5 5-5',
    keluar: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
    tabel: 'M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 9h18M3 15h18M9 3v18'
  };

  /* ---------- Menu per peran (bagian murni, bisa diuji) ---------- */
  /* Tabel kontrol semua murid: dilihat pembimbing dan panitia, diubah hanya oleh pembimbing murid itu. */
  /* Progres kelas (khusus wali kelas): tiga tahap kunjungan murid di kelas yang diwalasi. Murid bimbingan dan semua murid (admin) sudah ada di Tabel monitoring. */
  /* Wali kelas: fitur tersendiri (grup menu sendiri) yang hanya muncul bagi pembimbing yang ditetapkan superadmin. */
  var ITEM_PROGRES_KELAS = { id: 'progres-kelas', label: 'Progres kelas', ikon: 'murid', href: '/PKL/pembimbing/progres/?sebagai=walas' };
  var ITEM_TABEL = { id: 'tabel', label: 'Tabel monitoring', ikon: 'tabel', href: '/PKL/pembimbing/tabel/' };

  function menuAdmin() {
    var d = function (id, label, ikon) {
      return { id: id, label: label, ikon: ikon, href: '/PKL/admin/#' + id };
    };
    return [
      { judul: 'Ikhtisar', item: [d('ringkasan', 'Ringkasan', 'ringkasan')] },
      { judul: 'Pantau', item: [d('bantuan', 'Antrean bantuan', 'kejadian'), d('pengingat', 'Pengingat kunjungan', 'lonceng'), d('dudi', 'Data DUDI', 'tempat'), ITEM_TABEL] },
      { judul: 'Kelola', item: [d('plot', 'Plot pembimbing', 'plot'), d('walas', 'Wali kelas', 'akun'), d('pengaturan', 'Pengaturan PKL', 'pengaturan')] },
      { judul: 'Laporan', item: [d('rekap', 'Rekap & cetak', 'laporan'), d('ekspor', 'Ekspor PDF', 'laporan'), d('riwayat', 'Riwayat perubahan', 'jam')] },
      { judul: 'Data layanan', item: [
        d('profil', 'Akun', 'akun'), d('siswa', 'Murid', 'murid'), d('tempat', 'Tempat PKL', 'tempat'),
        d('kunjungan', 'Kunjungan', 'kunjungan'), d('kejadian', 'Kejadian', 'kejadian'), d('laporan', 'Laporan siswa', 'laporan')
      ] }
    ];
  }

  /** kelasWalas: daftar kelas yang diwalasi; bila ada, ditambah grup "Wali kelas" yang terpisah dari "Bimbingan saya". */
  function menuPembimbing(kelasWalas) {
    var menu = [
      { judul: 'Bimbingan saya', item: [
        { id: 'beranda', label: 'Beranda', ikon: 'rumah', href: '/PKL/pembimbing/' },
        ITEM_TABEL
      ] }
    ];
    if (kelasWalas && kelasWalas.length) menu.push({ judul: 'Wali kelas', item: [ITEM_PROGRES_KELAS] });
    return menu;
  }

  /** id item menu yang aktif untuk lokasi {pathname, search, hash} dan peran. */
  function itemAktif(peran, lok) {
    var path = lok.pathname || '';
    if (path.indexOf('/PKL/pembimbing/tabel') === 0) return 'tabel';
    if (path.indexOf('/PKL/pembimbing/progres') === 0) {
      return peran === 'admin' ? 'tabel' : 'progres-kelas';
    }
    if (peran === 'admin' && path.indexOf('/PKL/admin/') === 0) {
      var h = String(lok.hash || '').replace('#', '');
      return h || 'ringkasan';
    }
    if (path.replace(/\/+$/, '') === '/PKL/pembimbing') return 'beranda';
    if (path.indexOf('/PKL/pembimbing/') === 0) return peran === 'admin' ? '' : 'beranda';
    return '';
  }

  var api = { menuAdmin: menuAdmin, menuPembimbing: menuPembimbing, itemAktif: itemAktif, pasang: function () {}, lencana: function () {}, tandaiWalas: function () {} };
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
    s.setAttribute('stroke-width', '2');
    s.setAttribute('stroke-linecap', 'round');
    s.setAttribute('stroke-linejoin', 'round');
    s.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS(SVG, 'path');
    p.setAttribute('d', IKON[nama] || IKON.ringkasan);
    s.appendChild(p);
    return s;
  }

  var peranSaya = '';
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
    (admin ? menuAdmin() : menuPembimbing()).forEach(function (grup) {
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

    /* ----- sidebar: isi kerangka dengan menu sebenarnya ----- */
    rel.textContent = '';
    rel.className = 'rel';
    rel.removeAttribute('aria-busy');
    rel.setAttribute('data-siap', '1');
    var merek = el('a', 'rel__merek');
    merek.href = admin ? '/PKL/admin/' : '/PKL/pembimbing/';
    var logo = el('img');
    logo.src = '/assets/img/logo-sekolah.png';
    logo.alt = '';
    logo.width = 36; logo.height = 36;
    var teksMerek = el('span', 'rel__teks');
    teksMerek.appendChild(el('span', 'rel__judul', 'Layanan PKL'));
    ref.sub = el('span', 'rel__sub', admin ? 'Panel Super Admin' : 'Panel Pembimbing');
    teksMerek.appendChild(ref.sub);
    merek.appendChild(logo); merek.appendChild(teksMerek);
    rel.appendChild(merek);

    var nav = el('nav', 'rel__nav');
    nav.setAttribute('aria-label', admin ? 'Menu admin' : 'Menu pembimbing');
    (admin ? menuAdmin() : menuPembimbing()).forEach(function (grup) {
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
    var tepi = el('button', 'rel__tepi');
    tepi.type = 'button';
    tepi.setAttribute('aria-controls', 'rel');
    tepi.appendChild(ikon('tepi'));
    function aturMini(mini) {
      document.body.classList.toggle('rel-mini', mini);
      tepi.setAttribute('aria-label', mini ? 'Lebarkan menu' : 'Kecilkan menu');
      tepi.setAttribute('aria-expanded', String(!mini));
      try { root.localStorage.setItem('pkl-rel-mini', mini ? '1' : '0'); } catch (e) { /* tanpa penyimpanan: tetap jalan */ }
    }
    tepi.addEventListener('click', function () { aturMini(!document.body.classList.contains('rel-mini')); });
    var awalMini = false;
    try { awalMini = root.localStorage.getItem('pkl-rel-mini') === '1'; } catch (e) { /* abaikan */ }
    aturMini(awalMini);
    rel.appendChild(tepi);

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
    ref.barJudul = el('span', 'panel__bar-judul', admin ? 'Panel Super Admin' : 'Panel Pembimbing');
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
    if (!admin) muatWalasPanel(profil);
  }

  /**
   * Menambahkan fitur wali kelas ke panel: grup menu "Wali kelas" sendiri, label peran, dan judul panel,
   * supaya jelas terlihat bahwa akun ini juga wali kelas. Dipanggil sekali; abaikan bila bukan wali kelas.
   */
  api.tandaiWalas = function (kelas) {
    if (peranSaya !== 'pembimbing' || !kelas || !kelas.length || !ref.nav || ref.walas) return;
    ref.walas = true;
    menuPembimbing(kelas).slice(1).forEach(function (grup) {
      ref.nav.appendChild(el('p', 'rel__grup rel__grup--walas', grup.judul));
      grup.item.forEach(function (it) {
        var a = el('a', 'rel__item rel__item--walas');
        a.href = it.href;
        a.title = it.label + ': ' + kelas.join(', ');
        a.appendChild(ikon(it.ikon));
        a.appendChild(el('span', 'rel__label', it.label));
        tautan[it.id] = a;
        ref.nav.appendChild(a);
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

  /* Tabel lebar jadi kartu di HP (lewat CSS): tiap sel diberi label dari kepala kolomnya.
     Dijalankan ulang otomatis setiap tabel digambar ulang oleh halaman. #tabel-kontrol punya tampilan kartu sendiri. */
  function labelKolomTabel() {
    var daftar = document.querySelectorAll('table.tabel:not(.tabel--jadwal):not(#tabel-kontrol)');
    Array.prototype.forEach.call(daftar, function (t) {
      var kepala = Array.prototype.map.call(t.querySelectorAll('thead th'), function (th) { return th.textContent.replace(/\s+/g, ' ').trim(); });
      var baris = t.querySelectorAll('tbody tr');
      if (!kepala.length || !baris.length) return;
      t.classList.add('tabel--kartu');
      Array.prototype.forEach.call(baris, function (tr) {
        if (tr.getAttribute('data-berlabel')) return;
        Array.prototype.forEach.call(tr.children, function (td, i) { if (td.tagName === 'TD' && !td.hasAttribute('data-label')) td.setAttribute('data-label', kepala[i] || ''); });
        tr.setAttribute('data-berlabel', '1');
      });
    });
  }
  if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') {
    var terjadwal = false;
    var jalankan = function () { terjadwal = false; try { labelKolomTabel(); } catch (e) { /* abaikan */ } };
    var pantau = new MutationObserver(function () {
      if (terjadwal) return;
      terjadwal = true;
      (root.requestAnimationFrame || root.setTimeout)(jalankan, 16);
    });
    if (document.body) pantau.observe(document.body, { childList: true, subtree: true });
    else document.addEventListener('DOMContentLoaded', function () { pantau.observe(document.body, { childList: true, subtree: true }); jalankan(); });
  }

  api.kerangka();
  return api;
});
