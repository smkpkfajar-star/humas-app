/* ==========================================================================
   Logika murni kontrol penerjunan PKL — window.PKLKontrol
   (juga bisa dimuat Node untuk uji: tests/unit/kontrol.test.js).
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
      'Kegiatan pengganti', 'Pindah tempat', 'Mengundurkan diri', 'Belum boleh PKL'],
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
  var BELUM_MULAI = ['', 'Belum mulai - belum tuntas', 'Menyusul - pembinaan', 'Menunggu tempat baru', 'Belum boleh PKL'];
  var BPJS_BELUM = ['Belum terdaftar', 'Belum - proses Dukcapil'];

  /** Dipanggil setelah periode dimuat dari database ({mulai, selesai}). */
  function aturPeriode(p) {
    if (!p) return;
    if (tanggalSah(String(p.mulai))) PENERJUNAN = String(p.mulai);
    if (tanggalSah(String(p.selesai))) SELESAI = String(p.selesai);
  }

  /* Masa PKL per kelas (skema terpadu); kelas yang tidak ada di peta memakai bawaan. */
  var petaKelas = {};
  function aturPeriodeKelas(peta) { petaKelas = peta || {}; }
  function masa(murid) {
    var p = petaKelas[(murid || {}).kelas_id] || {};
    return {
      mulai: p.mulai && tanggalSah(String(p.mulai)) ? String(p.mulai) : PENERJUNAN,
      selesai: p.selesai && tanggalSah(String(p.selesai)) ? String(p.selesai) : SELESAI
    };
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
    var per = masa(m);
    if (hariIni > per.mulai && BELUM_MULAI.indexOf(isi(m.status_pkl)) !== -1) {
      alasan.push('Belum mulai PKL padahal penerjunan sudah lewat');
    }
    if (BPJS_BELUM.indexOf(isi(m.bpjs)) !== -1) alasan.push('BPJS belum terdaftar');
    if (isi(m.kendala) && !isi(m.tindak_lanjut)) alasan.push('Ada kendala yang belum ditindaklanjuti');
    if ((kejadian || []).some(function (k) { return k.butuh_bantuan && k.status === 'Proses'; })) {
      alasan.push('Ada kejadian yang meminta bantuan panitia');
    }
    if (hariIni > per.selesai && !(kunjungan || []).some(function (k) { return k.jenis === 'penarikan'; })) {
      alasan.push('Masa PKL berakhir, kunjungan penarikan belum dicatat');
    }
    var acuan = terakhir(kunjungan) || per.mulai;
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

  /** Memeriksa SATU sel kolom kontrol (untuk tabel). Kosong menjadi null. kolom di luar KOLOM_GURU ditolak. */
  function validasiSel(kolom, input) {
    var def = Object.prototype.hasOwnProperty.call(KOLOM_GURU, kolom) ? KOLOM_GURU[kolom] : null;
    if (!def) return { ok: false, galat: 'Kolom ini tidak dapat diubah pembimbing.', nilai: null };
    var v = isi(input);
    if (!v) return { ok: true, galat: '', nilai: null };
    if (def.jenis === 'opsi' && OPSI[def.opsi].indexOf(v) === -1) return { ok: false, galat: def.nama + ': pilihan tidak dikenal.', nilai: null };
    if (def.jenis === 'tanggal' && !tanggalSah(v)) return { ok: false, galat: def.nama + ': tanggal tidak valid.', nilai: null };
    if (def.jenis === 'teks' && v.length > def.maks) return { ok: false, galat: def.nama + ' maksimal ' + def.maks + ' karakter.', nilai: null };
    return { ok: true, galat: '', nilai: v };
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

  /** Nomor telepon pertama pada teks bebas -> '+62...' (internasional), atau '' bila tidak ada. */
  function nomorTelepon(teks) {
    var m = String(teks == null ? '' : teks).match(/\+?\d[\d\s().-]{6,}\d/);
    if (!m) return '';
    var d = m[0].replace(/[^\d+]/g, '');
    var internasional = d.charAt(0) === '+';
    d = d.replace(/\+/g, '');
    if (!internasional && d.indexOf('62') !== 0) d = d.charAt(0) === '0' ? '62' + d.slice(1) : '62' + d;
    return d.length >= 10 && d.length <= 15 ? '+' + d : '';
  }

  /** Tautan hubungi untuk sebuah tempat PKL: {tel, wa, peta}; yang tidak tersedia berisi ''. WhatsApp hanya untuk nomor seluler (+628...). */
  function tautanKontak(tempat) {
    var t = tempat || {};
    var no = nomorTelepon(t.kontak);
    var cari = [isi(t.nama), isi(t.alamat)].filter(Boolean).join(' ');
    return {
      tel: no ? 'tel:' + no : '',
      wa: /^\+628/.test(no) ? 'https://wa.me/' + no.slice(1) : '',
      peta: cari ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(cari) : ''
    };
  }

  /** Pesan WhatsApp siap kirim ke pendamping tempat PKL. jenis: 'kabari' (rencana kunjungan) | 'tidak-hadir'. */
  function pesanWa(jenis, o) {
    var x = o || {};
    var sapa = 'Selamat ' + (x.sapaan || 'siang') + (isi(x.pendamping) ? ', ' + isi(x.pendamping) : '') + '.';
    var murid = (x.murid || []).filter(Boolean);
    var daftar = murid.length > 1 ? murid.slice(0, -1).join(', ') + ' dan ' + murid[murid.length - 1] : (murid[0] || 'murid kami');
    var ttd = 'Terima kasih.\n' + (isi(x.pembimbing) ? isi(x.pembimbing) + ', ' : '') + 'Pembimbing PKL SMK Tamansiswa Jetis';
    if (jenis === 'tidak-hadir') {
      return sapa + '\nKami dari SMK Tamansiswa Jetis. Mohon informasi apakah ' + daftar + ' hadir di ' + (isi(x.tempat) || 'tempat PKL') + ' hari ini. ' + ttd;
    }
    return sapa + '\nKami dari SMK Tamansiswa Jetis. Kami berencana mengunjungi ' + daftar + ' di ' + (isi(x.tempat) || 'tempat PKL') +
      (isi(x.tanggal) ? ' pada ' + isi(x.tanggal) : ' dalam waktu dekat') + '. Mohon konfirmasi waktu yang sesuai. ' + ttd;
  }

  /** Tautan WhatsApp dengan pesan terisi; '' bila nomor bukan nomor WhatsApp Indonesia. */
  function tautanWaPesan(tempat, jenis, o) {
    var t = tautanKontak(tempat);
    return t.wa ? t.wa + '?text=' + encodeURIComponent(pesanWa(jenis, o)) : '';
  }

  var MAKS_TEMPAT = { alamat: 500, kontak: 120, pendamping: 200, jabatan_pendamping: 100, email: 150, bidang_usaha: 200, jam_kerja: 100 };
  var LABEL_TEMPAT = { alamat: 'Alamat', kontak: 'Kontak', pendamping: 'Pendamping', jabatan_pendamping: 'Jabatan pendamping', email: 'Email', bidang_usaha: 'Bidang usaha', jam_kerja: 'Jam kerja' };
  var INTI_TEMPAT = ['alamat', 'kontak', 'pendamping'];

  /**
   * Isian data tempat PKL yang masih kosong -> daftar nama kolom. Secara bawaan hanya isian inti
   * (alamat, kontak, pendamping); `semua` = true juga memeriksa isian tambahan.
   */
  function kelengkapanTempat(tempat, semua) {
    var t = tempat || {};
    var daftar = semua ? Object.keys(MAKS_TEMPAT) : INTI_TEMPAT;
    return daftar.filter(function (k) { return !isi(t[k]); });
  }

  /** Memeriksa isian data tempat. Kosong menjadi null. Nomor kontak tidak dipaksa, hanya diberi peringatan; email harus berbentuk benar bila diisi. */
  function validasiTempat(input) {
    var i = input || {};
    var galat = {}, nilai = {};
    Object.keys(MAKS_TEMPAT).forEach(function (k) {
      var v = isi(i[k]);
      if (v.length > MAKS_TEMPAT[k]) galat[k] = LABEL_TEMPAT[k] + ' maksimal ' + MAKS_TEMPAT[k] + ' karakter.';
      nilai[k] = v || null;
    });
    if (nilai.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(nilai.email)) galat.email = 'Alamat email tidak sah.';
    var peringatan = nilai.kontak && !nomorTelepon(nilai.kontak) ? 'Nomor tidak terbaca. Tulis dengan angka, misalnya 081234567890, agar tombol Telepon dan WhatsApp bisa dipakai.' : '';
    return { ok: Object.keys(galat).length === 0, galat: galat, nilai: nilai, peringatan: peringatan };
  }

  /** Tanggapan panitia yang belum dibaca guru. items: [{murid, kejadian:[{id, tanggapan_panitia, diubah_pada}]}]; dilihat: {idKejadian: diubah_pada}. */
  function tanggapanBaru(items, dilihat) {
    var tanda = dilihat || {};
    var hasil = [];
    (items || []).forEach(function (it) {
      (it.kejadian || []).forEach(function (k) {
        if (isi(k.tanggapan_panitia) && tanda[k.id] !== k.diubah_pada) hasil.push({ murid: it.murid, kejadian: k });
      });
    });
    return hasil;
  }

  /** Kolom kontrol yang belum lengkap pada seorang murid -> daftar label. */
  function kontrolBelumLengkap(murid) {
    var m = murid || {};
    var belum = [];
    if (!isi(m.status_pkl)) belum.push('Status PKL');
    if (isi(m.buku_jurnal) !== 'Sudah') belum.push('Jurnal');
    if (['Sudah TTD dan kembali', 'Ikut MoU teman satu tempat'].indexOf(isi(m.mou)) === -1) belum.push('MoU');
    if (isi(m.ba) !== 'Sudah') belum.push('BA');
    return belum;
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
    kelengkapanTempat: kelengkapanTempat, validasiTempat: validasiTempat, LABEL_TEMPAT: LABEL_TEMPAT, nomorTelepon: nomorTelepon, tautanKontak: tautanKontak, pesanWa: pesanWa, tautanWaPesan: tautanWaPesan, tanggapanBaru: tanggapanBaru, kontrolBelumLengkap: kontrolBelumLengkap,
    aturPeriode: aturPeriode, aturPeriodeKelas: aturPeriodeKelas, OPSI: OPSI, BELUM_MULAI: BELUM_MULAI, BPJS_BELUM: BPJS_BELUM, PENERJUNAN: PENERJUNAN, HARI_KUNJUNGAN_MAKS: HARI_KUNJUNGAN_MAKS, KOLOM_GURU: KOLOM_GURU,
    peringatanMurid: peringatanMurid, ringkasStatus: ringkasStatus, validasiKontrol: validasiKontrol, validasiSel: validasiSel,
    validasiKejadian: validasiKejadian, cari: cari, tanggalSah: tanggalSah
  };
});
