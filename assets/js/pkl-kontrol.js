/* ==========================================================================
   Logika murni kontrol penerjunan PKL — window.PKLKontrol
   (juga bisa dimuat Node untuk uji: tests/pkl-kontrol.test.js).
   Tidak menyentuh DOM atau jaringan. Peringatan dan ringkasan dihitung dari
   data saat ditampilkan, tidak disimpan di database.
   ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PKLKontrol = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  /* Daftar pilihan persis seperti lembar kontrol (dan check di database). */
  var OPSI = {
    status_pkl: ['Sudah mulai PKL', 'Belum mulai - belum tuntas', 'Menyusul - pembinaan', 'Menunggu tempat baru',
      'Kegiatan pengganti', 'Pindah tempat', 'Mengundurkan diri'],
    mou: ['Sudah TTD dan kembali', 'Draf ditinggal di DUDI', 'Belum', 'Ikut MoU teman satu tempat'],
    bpjs: ['Terdaftar', 'Terdaftar (kode susulan)', 'Belum - proses Dukcapil', 'Belum terdaftar'],
    yn: ['Sudah', 'Belum'],
    status_kejadian: ['Proses', 'Selesai']
  };
  var PENERJUNAN = '2026-11-23';
  var SELESAI = '2027-05-23';
  var HARI_KUNJUNGAN_MAKS = 30;
  var MAKS_KONTROL = 2000;
  var MAKS_KEJADIAN = 4000;

  /* Status yang berarti murid belum berangkat PKL. */
  var BELUM_MULAI = ['', 'Belum mulai - belum tuntas', 'Menyusul - pembinaan', 'Menunggu tempat baru'];
  var BPJS_BELUM = ['Belum terdaftar', 'Belum - proses Dukcapil'];

  /** Dipanggil setelah periode dimuat dari database ({mulai, selesai}). */
  function aturPeriode(p) {
    if (!p) return;
    if (tanggalSah(String(p.mulai))) PENERJUNAN = String(p.mulai);
    if (tanggalSah(String(p.selesai))) SELESAI = String(p.selesai);
  }

  function isi(v) { return String(v == null ? '' : v).trim(); }

  function tanggalSah(t) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return false;
    var d = new Date(t + 'T00:00:00Z');
    return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t;
  }

  function selisihHari(dari, ke) {
    return Math.round((new Date(ke + 'T00:00:00Z') - new Date(dari + 'T00:00:00Z')) / 86400000);
  }

  function terakhir(kunjungan) {
    var t = null;
    (kunjungan || []).forEach(function (k) { if (!t || k.tanggal > t) t = k.tanggal; });
    return t;
  }

  /** Alasan (teks Indonesia) mengapa murid perlu perhatian; [] bila tidak. */
  function peringatanMurid(murid, kunjungan, kejadian, hariIni) {
    var m = murid || {};
    var alasan = [];
    if (hariIni > PENERJUNAN && BELUM_MULAI.indexOf(isi(m.status_pkl)) !== -1) {
      alasan.push('Belum mulai PKL padahal penerjunan sudah lewat');
    }
    if (BPJS_BELUM.indexOf(isi(m.bpjs)) !== -1) alasan.push('BPJS belum terdaftar');
    if (isi(m.kendala) && !isi(m.tindak_lanjut)) alasan.push('Ada kendala yang belum ditindaklanjuti');
    if ((kejadian || []).some(function (k) { return k.butuh_bantuan && k.status === 'Proses'; })) {
      alasan.push('Ada kejadian yang meminta bantuan panitia');
    }
    if (hariIni > SELESAI && !(kunjungan || []).some(function (k) { return k.jenis === 'penarikan'; })) {
      alasan.push('Masa PKL berakhir, kunjungan penarikan belum dicatat');
    }
    var acuan = terakhir(kunjungan) || PENERJUNAN;
    if (hariIni > acuan && selisihHari(acuan, hariIni) > HARI_KUNJUNGAN_MAKS) {
      alasan.push('Belum dikunjungi lebih dari ' + HARI_KUNJUNGAN_MAKS + ' hari');
    }
    return alasan;
  }

  function ringkasStatus(daftar, hariIni) {
    var r = { total: 0, per_status: {}, tanpa_status: 0, jurnal_sudah: 0, perhatian: 0, belum_dikunjungi: 0 };
    (daftar || []).forEach(function (d) {
      var m = d.murid || {};
      r.total++;
      var st = isi(m.status_pkl);
      if (st) r.per_status[st] = (r.per_status[st] || 0) + 1; else r.tanpa_status++;
      if (m.buku_jurnal === 'Sudah') r.jurnal_sudah++;
      if (!(d.kunjungan || []).length) r.belum_dikunjungi++;
      if (peringatanMurid(m, d.kunjungan, d.kejadian, hariIni).length) r.perhatian++;
    });
    return r;
  }

  /* Kolom kontrol yang boleh diisi guru (sisanya milik panitia). */
  var KOLOM_GURU = {
    buku_jurnal: { jenis: 'opsi', opsi: 'yn', nama: 'Buku jurnal' },
    tgl_ambil_jurnal: { jenis: 'tanggal', nama: 'Tanggal ambil jurnal' },
    status_pkl: { jenis: 'opsi', opsi: 'status_pkl', nama: 'Status PKL' },
    tgl_mulai_pkl: { jenis: 'tanggal', nama: 'Tanggal mulai PKL' },
    penyerahan_resmi: { jenis: 'opsi', opsi: 'yn', nama: 'Penyerahan resmi' },
    tgl_penyerahan: { jenis: 'tanggal', nama: 'Tanggal penyerahan' },
    mou: { jenis: 'opsi', opsi: 'mou', nama: 'MoU' },
    ba: { jenis: 'opsi', opsi: 'yn', nama: 'BA' },
    kendala: { jenis: 'teks', maks: MAKS_KONTROL, nama: 'Kendala' },
    tindak_lanjut: { jenis: 'teks', maks: MAKS_KONTROL, nama: 'Tindak lanjut' }
  };

  function validasiKontrol(input) {
    var galat = {};
    var nilai = {};
    var i = input || {};
    Object.keys(KOLOM_GURU).forEach(function (k) {
      var def = KOLOM_GURU[k];
      var v = isi(i[k]);
      if (!v) { nilai[k] = null; return; }
      if (def.jenis === 'opsi') {
        if (OPSI[def.opsi].indexOf(v) === -1) galat[k] = def.nama + ': pilihan tidak dikenal.';
      } else if (def.jenis === 'tanggal') {
        if (!tanggalSah(v)) galat[k] = def.nama + ': tanggal tidak valid.';
      } else if (v.length > def.maks) {
        galat[k] = def.nama + ' maksimal ' + def.maks + ' karakter.';
      }
      nilai[k] = v;
    });
    return { ok: Object.keys(galat).length === 0, galat: galat, nilai: nilai };
  }

  function benar(v) { return v === true || /^(true|on|ya|1)$/i.test(String(v)); }

  function validasiKejadian(input, hariIni) {
    var galat = {};
    var i = input || {};
    var tanggal = isi(i.tanggal);
    if (!tanggal) galat.tanggal = 'Tanggal kejadian wajib diisi.';
    else if (!tanggalSah(tanggal)) galat.tanggal = 'Tanggal tidak valid.';
    else if (tanggal > hariIni) galat.tanggal = 'Tanggal tidak boleh di masa depan.';
    var kejadian = isi(i.kejadian);
    if (!kejadian) galat.kejadian = 'Uraikan kejadiannya.';
    else if (kejadian.length > MAKS_KEJADIAN) galat.kejadian = 'Kejadian maksimal ' + MAKS_KEJADIAN + ' karakter.';
    var tindakan = isi(i.tindakan);
    if (tindakan.length > MAKS_KEJADIAN) galat.tindakan = 'Tindakan maksimal ' + MAKS_KEJADIAN + ' karakter.';
    return {
      ok: Object.keys(galat).length === 0,
      galat: galat,
      nilai: { tanggal: tanggal, kejadian: kejadian, tindakan: tindakan, butuh_bantuan: benar(i.butuh_bantuan) }
    };
  }

  /** Pencarian teks biasa (bukan regex) pada nama, kelas, dan tempat. */
  function cari(daftar, kata) {
    var q = isi(kata).toLowerCase();
    if (!q) return (daftar || []).slice();
    return (daftar || []).filter(function (d) {
      var m = d.murid || {};
      var t = d.tempat ? d.tempat.nama : '';
      return [m.nama, m.kelas, t].some(function (x) { return String(x || '').toLowerCase().indexOf(q) !== -1; });
    });
  }

  return {
    aturPeriode: aturPeriode, OPSI: OPSI, PENERJUNAN: PENERJUNAN, HARI_KUNJUNGAN_MAKS: HARI_KUNJUNGAN_MAKS, KOLOM_GURU: KOLOM_GURU,
    peringatanMurid: peringatanMurid, ringkasStatus: ringkasStatus, validasiKontrol: validasiKontrol,
    validasiKejadian: validasiKejadian, cari: cari, tanggalSah: tanggalSah
  };
});
