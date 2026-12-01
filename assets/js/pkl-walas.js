/* ==========================================================================
   Fitur wali kelas (walas) — window.PKLWalas (murni, tanpa DOM atau jaringan).
   Dipakai bersama oleh halaman Progres PKL dan Beranda pembimbing, supaya pembimbing yang juga
   wali kelas mendapat satu tampilan yang menyatu (tanpa menu atau halaman walas terpisah).
   Hanya tiga tahap kunjungan yang dihitung: penerjunan, monitoring, penarikan.
   Juga bisa dimuat Node untuk uji (tests/pkl-walas.test.js).
   Butuh (di browser): pkl-saring.js dimuat lebih dulu.
   ========================================================================== */
(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PKLWalas = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var S = root.PKLSaring || (typeof require === 'function' ? require('./pkl-saring.js') : null);

  var TAHAP = [
    { nilai: 'belum', label: 'Belum diterjunkan' },
    { nilai: 'monitoring', label: 'Sedang monitoring' },
    { nilai: 'selesai', label: 'Sudah ditarik' }
  ];
  var LABEL_HUBUNGAN = { bimbingan: 'Pembimbing', walas: 'Wali kelas', 'bimbingan+walas': 'Pembimbing & wali kelas', semua: '' };
  var SCOPE = [
    { nilai: 'bimbingan', label: 'Murid bimbingan saya' },
    { nilai: 'walas', label: 'Murid kelas saya' }
  ];
  var HALAMAN_PROGRES = '/PKL/pembimbing/progres/';

  /** Tahap murid dari tiga jenis kunjungan: ditarik > monitoring (sudah diterjunkan atau sudah dimonitor) > belum. */
  function tahap(b) {
    if (b && b.penarikan_tgl) return 'selesai';
    if (b && (b.penerjunan_tgl || Number(b.monitoring_jumlah) > 0)) return 'monitoring';
    return 'belum';
  }

  function adaWalas(b) { return !!b && /walas/.test(String(b.hubungan || '')); }
  function adaBimbingan(b) { return !!b && /bimbingan/.test(String(b.hubungan || '')); }

  /** { belum, monitoring, selesai } untuk keterangan di atas tabel. */
  function hitungTahap(daftar) {
    var r = { belum: 0, monitoring: 0, selesai: 0 };
    (daftar || []).forEach(function (b) { r[tahap(b)]++; });
    return r;
  }

  /** Kelas yang diwalasi pengguna (dari baris yang hubungannya mengandung walas), urut alami. */
  function kelasWalas(daftar) {
    return S.opsiKelas((daftar || []).filter(adaWalas));
  }

  function labelHubungan(h) { return Object.prototype.hasOwnProperty.call(LABEL_HUBUNGAN, h) ? LABEL_HUBUNGAN[h] : ''; }

  /**
   * Ringkasan per kelas yang diwalasi (untuk beranda): murid kelas itu menurut tahapnya.
   * Kelas dikelompokkan setelah dinormalkan (spasi dan huruf besar-kecil diabaikan); label = tulisan pertama yang ditemui.
   * -> [{ kelas, jumlah, belum, monitoring, selesai, diterjunkan, bimbinganSendiri }] urut alami.
   * diterjunkan = monitoring + selesai; bimbinganSendiri = murid kelas itu yang juga dibimbing pengguna.
   */
  function ringkasKelas(daftar) {
    var peta = {};
    (daftar || []).filter(adaWalas).forEach(function (b) {
      var k = S.isi(b.kelas);
      var kunci = S.normKelas(k);
      if (!kunci) return;
      var r = peta[kunci] || (peta[kunci] = { kelas: k, jumlah: 0, belum: 0, monitoring: 0, selesai: 0, diterjunkan: 0, bimbinganSendiri: 0 });
      r.jumlah++;
      r[tahap(b)]++;
      if (tahap(b) !== 'belum') r.diterjunkan++;
      if (adaBimbingan(b)) r.bimbinganSendiri++;
    });
    return urutkan(Object.keys(peta).map(function (k) { return peta[k]; }));
  }

  function urutkan(daftar) {
    return daftar.sort(function (a, c) { return a.kelas.localeCompare(c.kelas, 'id', { numeric: true }); });
  }

  /**
   * Semua kelas yang diwalasi pengguna, termasuk yang belum punya murid cocok.
   * kelasWalas: nama kelas dari penetapan (walas_kelas); daftar: baris progres.
   * -> ringkasKelas + { kosong: true } untuk kelas tanpa murid, supaya wali kelas tahu penetapannya ada.
   */
  function gabungKelas(kelasWalas, daftar) {
    var ringkas = ringkasKelas(daftar);
    var ada = {};
    ringkas.forEach(function (r) { ada[S.normKelas(r.kelas)] = true; r.kosong = false; });
    (kelasWalas || []).forEach(function (k) {
      var kunci = S.normKelas(k);
      if (!kunci || ada[kunci]) return;
      ada[kunci] = true;
      ringkas.push({ kelas: S.isi(k), jumlah: 0, belum: 0, monitoring: 0, selesai: 0, diterjunkan: 0, bimbinganSendiri: 0, kosong: true });
    });
    return urutkan(ringkas);
  }

  /** Baris untuk satu tampilan: 'walas' (murid kelas yang diwalasi), 'bimbingan' (murid bimbingan sendiri), kosong = semua. */
  function barisSebagai(daftar, sebagai) {
    var l = daftar || [];
    if (sebagai === 'walas') return l.filter(adaWalas);
    if (sebagai === 'bimbingan') return l.filter(adaBimbingan);
    return l.slice();
  }

  /** Tautan ke tampilan "Progres kelas" (wali kelas) dengan kelas terpilih. */
  function tautanProgres(kelas) { return HALAMAN_PROGRES + '?sebagai=walas&kelas=' + encodeURIComponent(kelas); }

  /** Kelas dari query string (?kelas=…) hanya bila ada pada daftar pilihan; selain itu ''. */
  function kelasDariUrl(search, daftarKelas) {
    var nilai = '';
    try { nilai = new URLSearchParams(String(search || '')).get('kelas') || ''; } catch (e) { nilai = ''; }
    return (daftarKelas || []).indexOf(nilai) !== -1 ? nilai : '';
  }

  return {
    TAHAP: TAHAP, SCOPE: SCOPE, tahap: tahap, adaWalas: adaWalas, adaBimbingan: adaBimbingan, hitungTahap: hitungTahap,
    kelasWalas: kelasWalas, labelHubungan: labelHubungan, ringkasKelas: ringkasKelas, gabungKelas: gabungKelas, barisSebagai: barisSebagai,
    tautanProgres: tautanProgres, kelasDariUrl: kelasDariUrl
  };
});
