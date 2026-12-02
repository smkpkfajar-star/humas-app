/* ==========================================================================
   Cache "sekali muat" untuk data layanan PKL — window.PKLCache
   Tujuan: data yang sama tidak diminta ke Supabase berulang-ulang setiap pindah halaman.
   - Disimpan di sessionStorage (per tab; hilang saat tab ditutup) dan di memori halaman.
   - Dikunci per akun (pkl-cache:<id akun>:<nama>) supaya tidak tercampur di komputer bersama.
   - Kedaluwarsa menurut jenis data (TTL); tombol "Muat ulang" di halaman memaksa data baru.
   - Dihapus seluruhnya saat keluar (lihat PKLAuth.keluar) dan per jenis saat data berubah.
   Juga bisa dimuat Node untuk uji (tests/unit/cache.test.js).
   ========================================================================== */
(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PKLCache = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var AWALAN = 'pkl-cache:v2:'; /* v2: skema terpadu; entri versi lama diabaikan */
  /* milidetik. progres dan tabel berubah oleh kunjungan/isian; penetapan wali kelas jarang berubah. */
  var TTL = { progres: 20 * 60 * 1000, tabel: 20 * 60 * 1000, walas: 60 * 60 * 1000, periode: 60 * 60 * 1000, bimbingan: 10 * 60 * 1000, profil: 30 * 60 * 1000 };
  var TOLERANSI_JAM = 60 * 1000; /* catatan bertanggal "di masa depan" lebih dari ini dianggap rusak */
  var memori = {};

  function kunci(uid, nama) { return AWALAN + uid + ':' + nama; }
  function gudang() { try { return root.sessionStorage || null; } catch (e) { return null; } }

  /** { data, waktu } bila ada dan belum kedaluwarsa; selain itu null. */
  function baca(uid, nama, ttl, sekarang) {
    if (!uid || !nama) return null;
    var k = kunci(uid, nama);
    var batas = ttl != null ? ttl : (TTL[nama] || 0);
    var kini = sekarang != null ? sekarang : Date.now();
    var rekam = memori[k] || null;
    if (!rekam) {
      try {
        var g = gudang();
        var mentah = g ? g.getItem(k) : null;
        if (mentah) rekam = JSON.parse(mentah);
      } catch (e) { rekam = null; }
    }
    if (!rekam || typeof rekam.waktu !== 'number' || !('data' in rekam)) return null;
    if (kini - rekam.waktu > batas || rekam.waktu > kini + TOLERANSI_JAM) return null;
    memori[k] = rekam;
    return { data: rekam.data, waktu: rekam.waktu };
  }

  /** Menyimpan; mengembalikan waktu simpan. Bila penyimpanan penuh atau diblokir, tetap tersimpan di memori halaman. */
  function tulis(uid, nama, data, sekarang) {
    if (!uid || !nama) return null;
    var waktu = sekarang != null ? sekarang : Date.now();
    var rekam = { waktu: waktu, data: data };
    var k = kunci(uid, nama);
    memori[k] = rekam;
    try { var g = gudang(); if (g) g.setItem(k, JSON.stringify(rekam)); } catch (e) { /* penuh/diblokir: cukup memori */ }
    return waktu;
  }

  function hapus(uid, nama) {
    var k = kunci(uid, nama);
    delete memori[k];
    try { var g = gudang(); if (g) g.removeItem(k); } catch (e) { /* abaikan */ }
  }

  /** Menghapus semua cache layanan ini (semua akun) di halaman dan di sessionStorage. */
  function hapusSemua() {
    memori = {};
    try {
      var g = gudang();
      if (!g) return;
      var daftar = [];
      for (var i = 0; i < g.length; i++) { var k = g.key(i); if (k && k.indexOf(AWALAN) === 0) daftar.push(k); }
      daftar.forEach(function (k) { g.removeItem(k); });
    } catch (e) { /* abaikan */ }
  }

  return { AWALAN: AWALAN, TTL: TTL, kunci: kunci, baca: baca, tulis: tulis, hapus: hapus, hapusSemua: hapusSemua };
});
