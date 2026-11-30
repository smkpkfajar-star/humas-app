/* ==========================================================================
   Logika murni monitoring kunjungan PKL — window.PKLMonitor
   (juga bisa dimuat Node untuk uji: tests/pkl-monitor.test.js).
   Tidak menyentuh DOM atau jaringan. "Perlu perhatian" dihitung dari
   kunjungan TERBARU saat ditampilkan, tidak disimpan di database.
   ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PKLMonitor = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var SKALA = { 1: 'Kurang', 2: 'Cukup', 3: 'Baik', 4: 'Sangat baik' };
  var KEHADIRAN = [
    { nilai: 'hadir', label: 'Hadir' },
    { nilai: 'izin', label: 'Izin' },
    { nilai: 'sakit', label: 'Sakit' },
    { nilai: 'alpha', label: 'Alpha' }
  ];
  var MAKS_CATATAN = 4000;
  var MAKS_TINDAK = 2000;

  function labelSkala(n) { return SKALA[n] || ''; }

  function labelKehadiran(nilai) {
    for (var i = 0; i < KEHADIRAN.length; i++) if (KEHADIRAN[i].nilai === nilai) return KEHADIRAN[i].label;
    return '';
  }

  /** Alasan (teks Indonesia) mengapa kunjungan terbaru perlu perhatian; [] bila tidak. */
  function perluPerhatian(k) {
    var alasan = [];
    if (!k) return alasan;
    if (k.sikap <= 2) alasan.push('Sikap siswa ' + labelSkala(k.sikap).toLowerCase());
    if (k.kesesuaian <= 2) alasan.push('Kesesuaian tugas ' + labelSkala(k.kesesuaian).toLowerCase());
    if (k.kehadiran && k.kehadiran !== 'hadir') alasan.push('Tidak hadir saat dikunjungi (' + labelKehadiran(k.kehadiran).toLowerCase() + ')');
    if (String(k.tindak_lanjut || '').trim()) alasan.push('Ada tindak lanjut yang belum disusul kunjungan berikutnya');
    return alasan;
  }

  /** Kunjungan dengan tanggal terbesar (format YYYY-MM-DD bisa dibandingkan sebagai teks). */
  function terbaru(daftar) {
    var hasil = null;
    (daftar || []).forEach(function (k) { if (!hasil || k.tanggal >= hasil.tanggal) hasil = k; });
    return hasil;
  }

  function ringkasDaftar(items) {
    var r = { total: 0, sudah: 0, belum: 0, perhatian: 0 };
    (items || []).forEach(function (it) {
      r.total++;
      var t = terbaru(it.kunjungan);
      if (t) r.sudah++; else r.belum++;
      if (perluPerhatian(t).length) r.perhatian++;
    });
    return r;
  }

  function tanggalSah(t) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return false;
    var d = new Date(t + 'T00:00:00Z');
    return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t;
  }

  function skala(v) {
    if (v === null || v === undefined || String(v).trim() === '') return null;
    var n = Number(v);
    return Number.isInteger(n) && n >= 1 && n <= 4 ? n : null;
  }

  /** @param hariIni 'YYYY-MM-DD' (zona lokal pengguna) */
  function validasiKunjungan(input, hariIni) {
    var galat = {};
    var i = input || {};
    var tanggal = String(i.tanggal || '').trim();
    if (!tanggal) galat.tanggal = 'Tanggal kunjungan wajib diisi.';
    else if (!tanggalSah(tanggal)) galat.tanggal = 'Tanggal tidak valid.';
    else if (tanggal > hariIni) galat.tanggal = 'Tanggal tidak boleh di masa depan.';

    var kehadiran = String(i.kehadiran || '');
    if (!labelKehadiran(kehadiran)) galat.kehadiran = 'Pilih kehadiran siswa.';

    var sikap = skala(i.sikap);
    if (sikap === null) galat.sikap = 'Pilih penilaian sikap (1–4).';
    var kesesuaian = skala(i.kesesuaian);
    if (kesesuaian === null) galat.kesesuaian = 'Pilih penilaian kesesuaian (1–4).';

    var catatan = String(i.catatan || '').trim();
    if (catatan.length > MAKS_CATATAN) galat.catatan = 'Catatan maksimal ' + MAKS_CATATAN + ' karakter.';
    var tindak = String(i.tindak_lanjut || '').trim();
    if (tindak.length > MAKS_TINDAK) galat.tindak_lanjut = 'Tindak lanjut maksimal ' + MAKS_TINDAK + ' karakter.';

    return {
      ok: Object.keys(galat).length === 0,
      galat: galat,
      nilai: { tanggal: tanggal, kehadiran: kehadiran, sikap: sikap, kesesuaian: kesesuaian, catatan: catatan, tindak_lanjut: tindak }
    };
  }

  /**
   * Mengelompokkan murid per tempat PKL. items: [{ murid, tempat, kunjungan }].
   * -> [{ kunci, tempat, items, sudah, belum, terakhir }]; tempat yang masih punya murid belum
   * dikunjungi didahulukan, lalu urut nama; murid tanpa tempat di paling akhir.
   */
  function kelompokTempat(items) {
    var peta = {}, urut = [];
    (items || []).forEach(function (it) {
      var kunci = (it.tempat && it.tempat.id) || (it.murid && it.murid.tempat_id) || '';
      if (!peta[kunci]) {
        peta[kunci] = { kunci: kunci, tempat: it.tempat || null, items: [], sudah: 0, belum: 0, terakhir: '' };
        urut.push(peta[kunci]);
      }
      var g = peta[kunci];
      g.items.push(it);
      var t = terbaru(it.kunjungan);
      if (t) {
        g.sudah++;
        if (t.tanggal > g.terakhir) g.terakhir = t.tanggal;
      } else g.belum++;
    });
    var nama = function (g) { return String((g.tempat && g.tempat.nama) || '').toLowerCase(); };
    return urut.sort(function (a, b) {
      if (!a.kunci !== !b.kunci) return a.kunci ? -1 : 1;
      if (!a.belum !== !b.belum) return a.belum ? -1 : 1;
      return nama(a) < nama(b) ? -1 : nama(a) > nama(b) ? 1 : 0;
    });
  }

  return {
    kelompokTempat: kelompokTempat, SKALA: SKALA, KEHADIRAN: KEHADIRAN, MAKS_CATATAN: MAKS_CATATAN, MAKS_TINDAK: MAKS_TINDAK,
    labelSkala: labelSkala, labelKehadiran: labelKehadiran, perluPerhatian: perluPerhatian,
    terbaru: terbaru, ringkasDaftar: ringkasDaftar, validasiKunjungan: validasiKunjungan
  };
});
