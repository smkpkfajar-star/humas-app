/* ==========================================================================
   Penolong penyaring tabel PKL — window.PKLSaring (murni, tanpa DOM atau jaringan).
   Dipakai bersama oleh tabel kontrol dan tabel progres. Juga bisa dimuat Node untuk uji
   (tests/unit/saring.test.js).
   ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PKLSaring = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  function isi(v) { return String(v == null ? '' : v).trim(); }

  /** Pilihan kelas yang benar-benar ada pada data, urut abjad (angka alami), tanpa kosong dan ganda. */
  function opsiKelas(daftar) {
    var ada = {};
    (daftar || []).forEach(function (b) { if (isi(b.kelas)) ada[isi(b.kelas)] = true; });
    return Object.keys(ada).sort(function (a, c) { return a.localeCompare(c, 'id', { numeric: true }); });
  }

  /** Pilihan pembimbing yang benar-benar ada pada data: [{id, nama}] unik per id, urut nama. */
  function opsiPembimbing(daftar) {
    var peta = {};
    (daftar || []).forEach(function (b) { if (b.pembimbing_id) peta[b.pembimbing_id] = isi(b.pembimbing_nama) || '(tanpa nama)'; });
    return Object.keys(peta).map(function (id) { return { id: id, nama: peta[id] }; })
      .sort(function (a, c) { return a.nama.localeCompare(c.nama, 'id'); });
  }

  /** Kata dicari sebagai teks biasa (bukan regex) pada beberapa nilai. */
  function cocokKata(kata, nilai) {
    var q = isi(kata).toLowerCase();
    if (!q) return true;
    return (nilai || []).some(function (x) { return String(x == null ? '' : x).toLowerCase().indexOf(q) !== -1; });
  }

  /** Kunci pembanding nama kelas: huruf kecil, spasi di ujung dibuang, spasi ganda jadi satu (sama dengan norm_kelas di database). */
  function normKelas(k) { return isi(k).toLowerCase().replace(/\s+/g, ' '); }

  /** YYYY-MM-DD -> DD/MM/YYYY; kosong atau bentuk lain -> ''. */
  function tglId(iso) { var a = String(iso || '').split('-'); return a.length === 3 ? a[2] + '/' + a[1] + '/' + a[0] : ''; }

  /** Jumlah syarat saring yang terisi (kata kosong atau spasi tidak dihitung) — untuk tombol "Atur ulang (n)". */
  function hitungAktif(opsi) {
    var n = 0;
    Object.keys(opsi || {}).forEach(function (k) { if (isi(opsi[k])) n++; });
    return n;
  }

  return { isi: isi, normKelas: normKelas, hitungAktif: hitungAktif, opsiKelas: opsiKelas, opsiPembimbing: opsiPembimbing, cocokKata: cocokKata, tglId: tglId };
});
