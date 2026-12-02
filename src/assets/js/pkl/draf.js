/* ==========================================================================
   Draf isian tersimpan di HP — window.PKLDraf
   Isian "Catat kunjungan" disimpan sementara di penyimpanan browser agar tidak hilang bila
   sinyal putus. Berlaku 7 hari. Bagian murni (muat/simpan dengan penyimpan buatan,
   sanitasi) juga bisa dimuat Node untuk diuji (tests/unit/draf.test.js).
   Tidak menyimpan foto. Semua akses penyimpanan dibungkus try/catch (mode privat/terblokir).
   ========================================================================== */
(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PKLDraf = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var AWALAN = 'pkl-draf:v2:'; /* v2: id penempatan (skema terpadu) */
  var UMUR_MAKS = 7 * 24 * 3600 * 1000;

  function penyimpan() {
    try { return root.localStorage || null; } catch (e) { return null; }
  }

  function kunci(id) { return AWALAN + String(id); }

  function simpan(k, nilai, s, sekarang) {
    s = s || penyimpan();
    if (!s) return false;
    try { s.setItem(k, JSON.stringify({ t: sekarang === undefined ? Date.now() : sekarang, nilai: nilai })); return true; } catch (e) { return false; }
  }

  function hapus(k, s) {
    s = s || penyimpan();
    if (!s) return;
    try { s.removeItem(k); } catch (e) { /* abaikan */ }
  }

  /** Nilai draf, atau null bila tidak ada, rusak, atau sudah lewat 7 hari (yang lewat ikut dihapus). */
  function muat(k, s, sekarang) {
    s = s || penyimpan();
    if (!s) return null;
    var teks;
    try { teks = s.getItem(k); } catch (e) { return null; }
    if (!teks) return null;
    var obj;
    try { obj = JSON.parse(teks); } catch (e) { hapus(k, s); return null; }
    if (!obj || typeof obj.t !== 'number' || !obj.nilai || typeof obj.nilai !== 'object' || ((sekarang === undefined ? Date.now() : sekarang) - obj.t) > UMUR_MAKS) {
      hapus(k, s);
      return null;
    }
    return obj.nilai;
  }

  function dalam(daftar, v) { return daftar.indexOf(String(v)) !== -1; }

  /**
   * Membersihkan draf agar hanya memuat nilai yang masih sah.
   * o: { jenis: [...], kehadiran: [...], skala: [...], murid: [id...], tanggalMin, tanggalMaks, maksCatatan, maksTindak }
   */
  function sanitasi(draf, o) {
    if (!draf || typeof draf !== 'object') return null;
    var h = {};
    var teks = function (v, maks) { return typeof v === 'string' ? v.slice(0, maks) : ''; };
    if (typeof draf.tanggal === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(draf.tanggal) && draf.tanggal >= o.tanggalMin && draf.tanggal <= o.tanggalMaks) h.tanggal = draf.tanggal;
    if (dalam(o.jenis, draf.jenis)) h.jenis = String(draf.jenis);
    if (dalam(o.kehadiran, draf.kehadiran)) h.kehadiran = String(draf.kehadiran);
    if (dalam(o.skala, draf.sikap)) h.sikap = String(draf.sikap);
    if (dalam(o.skala, draf.kesesuaian)) h.kesesuaian = String(draf.kesesuaian);
    if (Array.isArray(draf.murid)) h.murid = draf.murid.filter(function (id) { return dalam(o.murid, id); });
    var cat = teks(draf.catatan, o.maksCatatan), tin = teks(draf.tindak_lanjut, o.maksTindak);
    if (cat) h.catatan = cat;
    if (tin) h.tindak_lanjut = tin;
    return Object.keys(h).length ? h : null;
  }

  /* ---------- Antrean kirim: kunjungan (tanpa foto) yang dicatat saat tidak ada sinyal, dikirim otomatis saat online ---------- */
  var KUNCI_ANTREAN = 'pkl-antrean:v2';
  var KUNCI_ANTREAN_LAMA = 'pkl-antrean';
  var MAKS_ANTREAN = 20;

  function bacaAntrean(s, sekarang) {
    s = s || penyimpan();
    if (!s) return [];
    hapus(KUNCI_ANTREAN_LAMA, s); /* antrean versi lama memuat id murid lama: tidak bisa dikirim lagi */
    var arr;
    try { arr = JSON.parse(s.getItem(KUNCI_ANTREAN) || '[]'); } catch (e) { return []; }
    if (!Array.isArray(arr)) return [];
    var kini = sekarang === undefined ? Date.now() : sekarang;
    return arr.filter(function (x) { return x && typeof x.t === 'number' && kini - x.t <= UMUR_MAKS && Array.isArray(x.ids) && x.ids.length && x.nilai && typeof x.nilai === 'object'; });
  }

  function tulisAntrean(arr, s) {
    s = s || penyimpan();
    if (!s) return false;
    try { s.setItem(KUNCI_ANTREAN, JSON.stringify(arr)); return true; } catch (e) { return false; }
  }

  /** Menambah satu kunjungan ke antrean. Mengembalikan false bila penyimpanan tak tersedia atau antrean penuh. */
  function antre(item, s, sekarang) {
    var arr = bacaAntrean(s, sekarang);
    if (arr.length >= MAKS_ANTREAN) return false;
    var kini = sekarang === undefined ? Date.now() : sekarang;
    arr.push({ id: kini + '-' + Math.floor(Math.random() * 1e6), t: kini, ids: item.ids.slice(), nilai: item.nilai, atasNama: item.atasNama || null });
    return tulisAntrean(arr, s);
  }

  function hapusAntrean(id, s) {
    tulisAntrean(bacaAntrean(s).filter(function (x) { return x.id !== id; }), s);
  }

  return { kunci: kunci, simpan: simpan, muat: muat, hapus: hapus, sanitasi: sanitasi, UMUR_MAKS: UMUR_MAKS, antre: antre, daftarAntrean: bacaAntrean, hapusAntrean: hapusAntrean, MAKS_ANTREAN: MAKS_ANTREAN };
});
