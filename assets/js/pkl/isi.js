/* ==========================================================================
   Menyusun isi laporan PKL (JSON dari alat siswa) menjadi bagian yang siap
   ditampilkan pembimbing — window.PKLIsi (juga bisa dimuat Node untuk uji).
   Murni: tidak menyentuh DOM. Teks dikembalikan apa adanya; halaman yang
   menampilkannya wajib memakai textContent.
   ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PKLIsi = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  /* Urutan mengikuti 7 langkah alat laporan (PKL/laporan_PKL/js/wizard/steps.js). */
  var URUTAN = [
    'jurusan_kode', 'siswa_nama', 'siswa_nis', 'siswa_nisn', 'siswa_kelas', 'siswa_jk', 'tahun_ajaran',
    'guru_nama', 'kaprog_nama', 'kepsek_nama',
    'bab1_latar_belakang',
    'dudi_nama', 'dudi_bidang', 'dudi_alamat', 'dudi_pimpinan', 'dudi_sejarah',
    'instruktur_nama', 'tgl_mulai', 'tgl_selesai', 'bab3_uraian_kegiatan', 'list_kompetensi', 'list_peralatan',
    'bab4_analisis', 'list_kendala',
    'bab5_kesimpulan', 'saran_sekolah', 'saran_dudi', 'saran_siswa',
    'list_jurnal', 'list_presensi_bulanan',
    'refleksi_1', 'refleksi_2', 'refleksi_3', 'refleksi_4', 'refleksi_5'
  ];

  var LABEL_TABEL = {
    list_kompetensi: 'Tabel Kompetensi',
    list_peralatan: 'Tabel Peralatan',
    list_kendala: 'Tabel Kendala',
    list_jurnal: 'Jurnal Harian',
    list_presensi_bulanan: 'Presensi Bulanan'
  };

  /* Berisi kunci gambar di IndexedDB siswa: tidak berguna bagi pembimbing. */
  function lewati(kunci) {
    return kunci.charAt(0) === '_' || /_img$/.test(kunci) || kunci === 'list_dokumentasi' ||
      kunci === 'lampiran_sk_penempatan' || kunci === 'lampiran_surat_selesai';
  }

  function label(kunci) {
    if (LABEL_TABEL[kunci]) return LABEL_TABEL[kunci];
    var t = kunci.replace(/_/g, ' ');
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  function teks(v) {
    if (v == null) return '';
    return typeof v === 'object' ? '' : String(v);
  }

  function susun(isi) {
    if (!isi || typeof isi !== 'object' || Array.isArray(isi)) return [];
    var kunci = Object.keys(isi).filter(function (k) { return !lewati(k); });
    kunci.sort(function (a, b) {
      var ia = URUTAN.indexOf(a), ib = URUTAN.indexOf(b);
      if (ia === -1 && ib === -1) return 0;
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });

    var hasil = [];
    kunci.forEach(function (k) {
      var v = isi[k];
      if (Array.isArray(v)) {
        var baris = v.filter(function (b) { return b && typeof b === 'object'; });
        var kolom = [];
        baris.forEach(function (b) {
          Object.keys(b).forEach(function (c) { if (!lewati(c) && kolom.indexOf(c) === -1) kolom.push(c); });
        });
        var data = baris.map(function (b) { return kolom.map(function (c) { return teks(b[c]); }); })
          .filter(function (r) { return r.some(function (x) { return x.trim() !== ''; }); });
        if (kolom.length && data.length) hasil.push({ label: label(k), kolom: kolom, baris: data });
      } else if (teks(v).trim() !== '') {
        hasil.push({ label: label(k), teks: teks(v) });
      }
    });
    return hasil;
  }

  return { susun: susun };
});
