/* ==========================================================================
   Rute hari ini (/PKL/pembimbing/) — window.PKLRute
   Pembimbing: daftar tempat PKL yang perlu dikunjungi hari ini, berurutan menurut yang paling mendesak,
   lalu kunjungan dicatat langkah demi langkah (pkl-langkah.js). Wali kelas: "Kelas saya" berwarna.
   Bagian murni (urutan rute, status, warna murid kelas) juga bisa dimuat Node untuk uji (tests/pkl-rute.test.js).
   Semua teks dari database masuk lewat textContent.
   ========================================================================== */
(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PKLRute = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var BATAS_HARI = 30; /* lebih dari ini sejak kunjungan terakhir = terlambat */
  var M = root.PKLMonitor || (typeof require === 'function' ? require('./pkl-monitor.js') : null);
  var RANK = { bahaya: 0, waspada: 1, aman: 2 };

  /** Selisih hari kalender dari 'YYYY-MM-DD' ke 'YYYY-MM-DD'; null bila tak sah. */
  function selisihHari(dari, ke) {
    var a = String(dari || '').slice(0, 10), b = String(ke || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(a) || !/^\d{4}-\d{2}-\d{2}$/.test(b)) return null;
    return Math.max(0, Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86400000));
  }

  function tglPendek(iso) { var p = String(iso || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] : ''; }

  /** Status satu tempat PKL untuk kartu rute: { tingkat: 'bahaya'|'waspada'|'aman'|'tutup'|'selesai', teks, hari }. */
  function statusTempat(g, hariIni) {
    var st = M.statusTempat(g, hariIni);
    if (st.selesai) return { tingkat: 'selesai', teks: 'Semua murid sudah ditarik', hari: null };
    if (st.tutup) return { tingkat: 'tutup', teks: 'Belum ada jadwal yang terbuka hari ini', hari: null };
    var hari = st.terakhir ? selisihHari(st.terakhir, hariIni) : null;
    if (hari != null && hari > BATAS_HARI) return { tingkat: 'bahaya', teks: 'Terlambat ' + hari + ' hari sejak kunjungan terakhir', hari: hari };
    if (!st.semuaDiterjunkan && st.berikutnya === 'penerjunan') return { tingkat: 'waspada', teks: 'Belum diterjunkan', hari: hari };
    if (!st.terakhir) return { tingkat: 'waspada', teks: 'Belum pernah dikunjungi', hari: null };
    return { tingkat: 'aman', teks: 'Berikutnya: ' + M.labelBerikutnya(st) + ' · terakhir ' + hari + ' hari lalu', hari: hari };
  }

  /**
   * Menyusun rute dari kelompok tempat (PKLMonitor.kelompokTempat).
   * -> { rute: [{g, status}] dari yang paling mendesak, tunggu: [{g, status}] (jadwal belum terbuka), selesai: n }
   */
  function susunRute(grup, hariIni) {
    var urut = M.urutkanTugas(grup || [], hariIni);
    var posisi = urut.map(function (g, i) { return { g: g, status: statusTempat(g, hariIni), i: i }; });
    var rute = posisi.filter(function (x) { return RANK[x.status.tingkat] !== undefined; })
      .sort(function (a, b) { return RANK[a.status.tingkat] - RANK[b.status.tingkat] || a.i - b.i; });
    return {
      rute: rute,
      tunggu: posisi.filter(function (x) { return x.status.tingkat === 'tutup'; }),
      selesai: posisi.filter(function (x) { return x.status.tingkat === 'selesai'; }).length
    };
  }

  /** Warna dan keterangan satu murid kelas dari baris progres_pkl. */
  function statusMurid(b, hariIni) {
    if (b.penarikan_tgl) return { tingkat: 'aman', teks: 'Sudah ditarik ' + tglPendek(b.penarikan_tgl) };
    var semua = [b.penerjunan_tgl, b.monitoring_terakhir].filter(Boolean).map(function (x) { return String(x).slice(0, 10); }).sort();
    var terakhir = semua.length ? semua[semua.length - 1] : '';
    if (!b.penerjunan_tgl && !(Number(b.monitoring_jumlah) > 0)) return { tingkat: 'waspada', teks: 'Belum diterjunkan' };
    var hari = terakhir ? selisihHari(terakhir, hariIni) : null;
    var n = Number(b.monitoring_jumlah) || 0, maks = Number(b.monitoring_maks) || 0;
    var rincian = 'Monitoring ' + n + (maks ? ' dari ' + maks : '') + (hari != null ? ' · terakhir ' + hari + ' hari lalu' : '');
    if (hari != null && hari > BATAS_HARI) return { tingkat: 'bahaya', teks: 'Terlambat dikunjungi · ' + rincian };
    return { tingkat: 'aman', teks: rincian };
  }

  /** Ringkasan satu kelas: murid (diurut yang paling mendesak) dan hitungan per warna. */
  function ringkasKelasWarna(baris, kelasNorm, normKelas, hariIni) {
    var murid = (baris || []).filter(function (b) { return normKelas(b.kelas) === kelasNorm; }).map(function (b) { return { b: b, status: statusMurid(b, hariIni) }; });
    murid.sort(function (a, c) { return RANK[a.status.tingkat] - RANK[c.status.tingkat] || String(a.b.nama).localeCompare(String(c.b.nama), 'id'); });
    var h = { bahaya: 0, waspada: 0, aman: 0 };
    murid.forEach(function (m) { h[m.status.tingkat]++; });
    return { murid: murid, hitung: h };
  }

  var api = { BATAS_HARI: BATAS_HARI, selisihHari: selisihHari, statusTempat: statusTempat, susunRute: susunRute, statusMurid: statusMurid, ringkasKelasWarna: ringkasKelasWarna };
  return api;
});
