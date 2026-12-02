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
    siswa: [['beranda', 'Beranda'], ['data', 'Data Diri'], ['kartu', 'Kartu Saya']],
    guru: [['ringkasan', 'Ringkasan'], ['peserta', 'Siswa Saya'], ['belum', 'Belum Mengisi'], ['kesehatan', 'Catatan Kesehatan'], ['cetak', 'Cetak Daftar']],
    admin: [['ringkasan', 'Ringkasan'], ['peserta', 'Peserta'], ['kaos', 'Ukuran Kaos'], ['kesehatan', 'Catatan Kesehatan'], ['wali', 'Wali Kelas'], ['akun', 'Akun Siswa'], ['unduh', 'Unduh CSV']]
  };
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
  /** Menampilkan satu bagian [data-menu] sesuai #hash; menu pertama bila tidak dikenal. */
  function pasang(peran) {
    var menu = menuUntuk(peran);
    function tampil() {
      var h = String(root.location.hash || '').replace('#', '');
      if (!menu.some(function (m) { return m.id === h; })) h = menu[0] && menu[0].id;
      Array.prototype.forEach.call(document.querySelectorAll('[data-menu]'), function (s) { s.hidden = s.getAttribute('data-menu') !== h; });
      Array.prototype.forEach.call(document.querySelectorAll('.kp__menu a'), function (a) {
        if (a.getAttribute('href') === '#' + h) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      });
    }
    root.addEventListener('hashchange', tampil);
    tampil();
  }

  return {
    menuUntuk: menuUntuk, ringkas: ringkas, punyaCatatan: punyaCatatan, catatanKesehatan: catatanKesehatan,
    kaosPerKelas: kaosPerKelas, pesanPengingat: pesanPengingat, sandiAcak: sandiAcak, pasang: pasang
  };
});
