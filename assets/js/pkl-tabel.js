/* ==========================================================================
   Tabel monitoring (/PKL/pembimbing/tabel/) — window.PKLTabel
   Bergaya spreadsheet, difokuskan untuk MEMERIKSA MONITORING: satu baris per murid dengan tahap,
   penerjunan, jumlah monitoring, kunjungan terakhir (dan berapa hari lalu), serta kunjungan berikutnya,
   diurutkan dari yang paling perlu dikunjungi. Dua tab:
     - Monitoring       : tampilan utama; sel yang bisa diubah = status PKL, kendala, tindak lanjut.
     - Berkas penerjunan: jurnal, penyerahan, MoU, BA, BPJS (kolom lama), tetap bisa diubah.
   Pembimbing hanya melihat dan mengubah murid bimbingannya sendiri; panitia (admin) melihat semua murid
   tetapi hanya untuk dilihat. Pembatasan sebenarnya dijaga database (tabel_kontrol, progres_pkl, RLS,
   pemicu siswa_kontrol), bukan halaman ini.
   Data kunjungan memakai progres_pkl() (sama dengan halaman Progres PKL); sel yang bisa diubah memakai
   tabel_kontrol(). Keduanya dimuat sekali per sesi (cache) dan digabung berdasarkan id murid.
   Bagian murni juga bisa dimuat Node untuk uji (tests/pkl-tabel.test.js).
   Semua teks dari database masuk lewat textContent.
   Butuh (di browser): pkl-auth.js, pkl-data.js, pkl-kontrol.js, pkl-saring.js, pkl-walas.js, pkl-kepala.js
   ========================================================================== */
(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PKLTabel = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  /* Penolong bersama. Di browser harus dimuat sebelum berkas ini. */
  var S = root.PKLSaring || (typeof require === 'function' ? require('./pkl-saring.js') : null);
  var W = root.PKLWalas || (typeof require === 'function' ? require('./pkl-walas.js') : null);
  var isi = S.isi;
  function kontrol() { return root.PKLKontrol || (typeof require === 'function' ? require('./pkl-kontrol.js') : null); }

  var BATAS_HARI = 30; /* sama dengan PKLKontrol.HARI_KUNJUNGAN_MAKS: lebih dari ini = terlambat dikunjungi */
  var LABEL_TAHAP = { belum: 'Belum diterjunkan', monitoring: 'Sedang monitoring', selesai: 'Sudah ditarik' };

  /* Kolom tab "Monitoring". jenis: cara menggambar sel; ubah: true = kolom kontrol milik pembimbing (nama sama dengan KOLOM_GURU). */
  var KOLOM_MONITORING = [
    { k: 'nama', label: 'Nama', tetap: true, jenis: 'nama' },
    { k: 'kelas', label: 'Kelas' },
    { k: 'pembimbing_nama', label: 'Pembimbing', hanyaAdmin: true },
    { k: 'tempat_nama', label: 'Tempat PKL' },
    { k: 'tahap', label: 'Tahap', jenis: 'tahap' },
    { k: 'penerjunan_tgl', label: 'Penerjunan', jenis: 'tgl' },
    { k: 'monitoring', label: 'Monitoring', jenis: 'monitoring' },
    { k: 'terakhir', label: 'Kunjungan terakhir', jenis: 'terakhir' },
    { k: 'berikutnya', label: 'Berikutnya' },
    { k: 'status_pkl', label: 'Status PKL', ubah: true },
    { k: 'kendala', label: 'Kendala', ubah: true },
    { k: 'tindak_lanjut', label: 'Tindak lanjut', ubah: true },
    { k: 'aksi', label: 'Aksi', jenis: 'aksi' }
  ];

  /* Kolom tab "Berkas penerjunan" (kolom kontrol lama). */
  var KOLOM_BERKAS = [
    { k: 'nama', label: 'Nama', tetap: true, jenis: 'nama' },
    { k: 'kelas', label: 'Kelas' },
    { k: 'pembimbing_nama', label: 'Pembimbing', hanyaAdmin: true },
    { k: 'buku_jurnal', label: 'Buku jurnal', ubah: true },
    { k: 'tgl_ambil_jurnal', label: 'Tgl ambil jurnal', ubah: true },
    { k: 'tgl_mulai_pkl', label: 'Tgl mulai PKL', ubah: true },
    { k: 'penyerahan_resmi', label: 'Penyerahan resmi', ubah: true },
    { k: 'tgl_penyerahan', label: 'Tgl penyerahan', ubah: true },
    { k: 'mou', label: 'MoU', ubah: true },
    { k: 'ba', label: 'BA', ubah: true },
    { k: 'bpjs', label: 'BPJS (panitia)' }
  ];

  /* Penyaring "perlu ditindak": menjawab "murid mana yang harus saya urus dulu". */
  var OPSI_TINDAK_MONITORING = [
    { nilai: 'terlambat', label: 'Terlambat dikunjungi (> ' + BATAS_HARI + ' hari)' },
    { nilai: 'belum-pernah', label: 'Belum pernah dikunjungi' },
    { nilai: 'kendala', label: 'Kendala belum ditindaklanjuti' },
    { nilai: 'belum-mulai', label: 'Belum mulai PKL / status kosong' }
  ];
  var OPSI_TINDAK_BERKAS = [
    { nilai: 'belum-lengkap', label: 'Data kontrol belum lengkap' },
    { nilai: 'bpjs', label: 'BPJS belum terdaftar' },
    { nilai: 'kendala', label: 'Kendala belum ditindaklanjuti' },
    { nilai: 'belum-mulai', label: 'Belum mulai PKL / status kosong' }
  ];
  var OPSI_URUT = [
    { nilai: 'prioritas', label: 'Prioritas kunjungan' },
    { nilai: 'nama', label: 'Nama (A–Z)' },
    { nilai: 'kelas', label: 'Kelas' }
  ];
  var STATUS_KOSONG = '__kosong';

  /** Hanya pembimbing yang id-nya = pembimbing murid itu. Panitia dan pembimbing lain hanya melihat. */
  function bolehUbah(baris, profil) {
    return !!(baris && profil && profil.peran === 'pembimbing' && profil.id && baris.pembimbing_id === profil.id);
  }

  /** Selisih hari kalender (ke - dari) dari dua tanggal YYYY-MM-DD; null bila salah satunya tidak sah. */
  function selisihHari(dari, ke) {
    var a = String(dari || '').slice(0, 10), b = String(ke || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(a) || !/^\d{4}-\d{2}-\d{2}$/.test(b)) return null;
    var da = new Date(a + 'T00:00:00Z'), db = new Date(b + 'T00:00:00Z');
    if (isNaN(da) || isNaN(db)) return null;
    return Math.round((db - da) / 86400000);
  }

  /** Kunjungan berikutnya yang wajar bagi murid: Penerjunan -> Monitoring ke-n -> Penarikan -> Selesai. '' bila data kunjungan tidak ada. */
  function berikutnya(b) {
    if (!b || !b.adaKunjungan) return '';
    if (b.tahap === 'selesai') return 'Selesai';
    if (b.tahap === 'belum') return 'Penerjunan';
    var maks = Number(b.monitoring_maks) || 0;
    var n = Number(b.monitoring_jumlah) || 0;
    return maks && n >= maks ? 'Penarikan' : 'Monitoring ke-' + (n + 1);
  }

  /**
   * Menggabungkan baris tabel_kontrol (sel yang bisa diubah) dengan baris progres_pkl (kunjungan) menurut id murid.
   * o: { hariIni 'YYYY-MM-DD', mulai (awal masa PKL), batas (hari) }.
   * Menambah: adaKunjungan, tahap, penerjunan_tgl, monitoring_jumlah/maks/terakhir, penarikan_tgl, terakhir (kunjungan terakhir apa pun),
   * hariTerakhir (hari sejak terakhir), acuanHari (sejak terakhir atau awal masa PKL), terlambat, berikutnya.
   */
  function gabung(tabel, progres, o) {
    var opsi = o || {};
    var batas = opsi.batas == null ? BATAS_HARI : opsi.batas;
    var peta = {};
    (progres || []).forEach(function (p) { peta[p.id] = p; });
    return (tabel || []).map(function (t) {
      var p = peta[t.id] || null;
      var b = Object.assign({}, t);
      b.adaKunjungan = !!p;
      b.penerjunan_tgl = p ? p.penerjunan_tgl || null : null;
      b.monitoring_jumlah = p ? Number(p.monitoring_jumlah) || 0 : 0;
      b.monitoring_maks = p ? Number(p.monitoring_maks) || 0 : 0;
      b.monitoring_terakhir = p ? p.monitoring_terakhir || null : null;
      b.penarikan_tgl = p ? p.penarikan_tgl || null : null;
      b.tahap = p ? W.tahap(b) : '';
      var semua = [b.penerjunan_tgl, b.monitoring_terakhir, b.penarikan_tgl].filter(Boolean).map(function (x) { return String(x).slice(0, 10); }).sort();
      b.terakhir = semua.length ? semua[semua.length - 1] : '';
      var hari = b.terakhir ? selisihHari(b.terakhir, opsi.hariIni) : null;
      b.hariTerakhir = hari == null ? null : Math.max(hari, 0);
      var acuan = b.terakhir || opsi.mulai || '';
      var sejak = acuan ? selisihHari(acuan, opsi.hariIni) : null;
      b.acuanHari = !p || sejak == null ? null : Math.max(sejak, 0);   /* tanpa data kunjungan: tidak dinilai */
      b.terlambat = !!p && b.tahap !== 'selesai' && b.acuanHari != null && b.acuanHari > batas;
      b.berikutnya = berikutnya(b);
      return b;
    });
  }

  /**
   * Satu peringatan paling mendesak untuk murid ini (dipakai sebagai ringkasan kartu di HP sebelum dibuka).
   * -> { tingkat: 'bahaya' | 'waspada' | 'aman', teks }. tab: 'monitoring' | 'berkas'.
   */
  function peringatanTertinggi(b, tab) {
    var K = kontrol();
    if (tab === 'berkas') {
      if (isi(b.kendala) && !isi(b.tindak_lanjut)) return { tingkat: 'bahaya', teks: 'Kendala belum ditindaklanjuti' };
      if (K.BPJS_BELUM.indexOf(isi(b.bpjs)) !== -1) return { tingkat: 'waspada', teks: 'BPJS belum terdaftar' };
      var kurang = K.kontrolBelumLengkap(b);
      if (kurang.length) return { tingkat: 'waspada', teks: 'Data belum lengkap (' + kurang.length + ')' };
      if (K.BELUM_MULAI.indexOf(isi(b.status_pkl)) !== -1) return { tingkat: 'waspada', teks: 'Belum mulai PKL' };
      return { tingkat: 'aman', teks: 'Berkas lengkap' };
    }
    if (b.terlambat) return { tingkat: 'bahaya', teks: b.terakhir ? 'Terlambat dikunjungi' : 'Terlambat sejak mulai PKL' };
    if (isi(b.kendala) && !isi(b.tindak_lanjut)) return { tingkat: 'bahaya', teks: 'Kendala belum ditindaklanjuti' };
    if (b.adaKunjungan && b.tahap === 'belum') return { tingkat: 'waspada', teks: 'Belum diterjunkan' };
    if (b.adaKunjungan && !b.terakhir) return { tingkat: 'waspada', teks: 'Belum pernah dikunjungi' };
    if (K.BELUM_MULAI.indexOf(isi(b.status_pkl)) !== -1) return { tingkat: 'waspada', teks: 'Belum mulai PKL' };
    if (b.tahap === 'selesai') return { tingkat: 'aman', teks: 'Sudah ditarik' };
    return { tingkat: 'aman', teks: b.berikutnya ? 'Berikutnya: ' + b.berikutnya : 'Tidak ada yang mendesak' };
  }

  function cocokTindak(b, jenis) {
    var K = kontrol();
    if (jenis === 'terlambat') return !!b.terlambat;
    if (jenis === 'belum-pernah') return !!b.adaKunjungan && !b.terakhir;
    if (jenis === 'belum-lengkap') return K.kontrolBelumLengkap(b).length > 0;
    if (jenis === 'kendala') return !!isi(b.kendala) && !isi(b.tindak_lanjut);
    if (jenis === 'bpjs') return K.BPJS_BELUM.indexOf(isi(b.bpjs)) !== -1;
    if (jenis === 'belum-mulai') return K.BELUM_MULAI.indexOf(isi(b.status_pkl)) !== -1;
    return true;
  }

  /**
   * Menyaring baris; semua syarat yang diisi harus cocok (DAN).
   * opsi: { kata, kelas, tahap (belum|monitoring|selesai), status (nilai status_pkl atau STATUS_KOSONG), tindak, pembimbing (id) }.
   * Kata dicari sebagai teks biasa (bukan regex) pada nama, kelas, pembimbing, dan tempat.
   */
  function saring(daftar, opsi) {
    var o = opsi || {};
    return (daftar || []).filter(function (b) {
      if (o.kelas && isi(b.kelas) !== o.kelas) return false;
      if (o.tahap && b.tahap !== o.tahap) return false;
      if (o.status === STATUS_KOSONG ? isi(b.status_pkl) !== '' : (o.status && isi(b.status_pkl) !== o.status)) return false;
      if (o.pembimbing && b.pembimbing_id !== o.pembimbing) return false;
      if (o.tindak && !cocokTindak(b, o.tindak)) return false;
      return S.cocokKata(o.kata, [b.nama, b.kelas, b.pembimbing_nama, b.tempat_nama]);
    });
  }

  /**
   * Urutan. 'prioritas': yang sudah ditarik paling bawah; selebihnya yang paling lama tidak dikunjungi lebih dulu
   * (murid yang belum pernah dikunjungi dihitung sejak awal masa PKL), lalu nama. 'nama' dan 'kelas' (lalu nama) seperti biasa.
   */
  function urutkan(daftar, cara) {
    var nama = function (a, b) { return String(a.nama || '').localeCompare(String(b.nama || ''), 'id'); };
    var salin = (daftar || []).slice();
    if (cara === 'nama') return salin.sort(nama);
    if (cara === 'kelas') return salin.sort(function (a, b) { return String(a.kelas || '').localeCompare(String(b.kelas || ''), 'id', { numeric: true }) || nama(a, b); });
    return salin.sort(function (a, b) {
      var sa = a.tahap === 'selesai' ? 1 : 0, sb = b.tahap === 'selesai' ? 1 : 0;
      if (sa !== sb) return sa - sb;
      var ha = a.acuanHari == null ? -1 : a.acuanHari, hb = b.acuanHari == null ? -1 : b.acuanHari;
      if (ha !== hb) return hb - ha;
      return nama(a, b);
    });
  }

  /** Angka ringkas untuk deretan di atas tabel. */
  function hitungMonitoring(daftar) {
    var r = { total: 0, terlambat: 0, belum: 0, monitoring: 0, selesai: 0 };
    (daftar || []).forEach(function (b) {
      r.total++;
      if (b.terlambat) r.terlambat++;
      if (b.tahap) r[b.tahap]++;
    });
    return r;
  }

  /** true bila ada syarat saring yang aktif (untuk tombol "Atur ulang"). */
  function adaSaring(opsi) {
    var o = opsi || {};
    return !!(isi(o.kata) || o.kelas || o.tahap || o.status || o.tindak || o.pembimbing);
  }

  /* Tab status di tab Monitoring: satu kolom "Rincian" menggantikan lima kolom tahap dan berganti isi sesuai tab. */
  var LABEL_TAB_TAHAP = { '': 'Semua', belum: 'Belum dikerjakan', monitoring: 'Sedang berlangsung', selesai: 'Sudah dikerjakan' };
  var JUDUL_RINCIAN = { belum: 'Menunggu penerjunan', monitoring: 'Progres monitoring', selesai: 'Penarikan' };
  var KOLOM_DIGANTI = { tahap: 1, penerjunan_tgl: 1, monitoring: 1, terakhir: 1, berikutnya: 1 };

  /** Kolom yang tampil untuk tab, peran, dan (tab Monitoring) tab status tertentu. */
  function kolomUntuk(tab, peran, tahap) {
    var daftar = (tab === 'berkas' ? KOLOM_BERKAS : KOLOM_MONITORING).filter(function (k) { return !k.hanyaAdmin || peran === 'admin'; });
    if (tab === 'berkas' || !JUDUL_RINCIAN[tahap]) return daftar;
    var hasil = [], sudah = false;
    daftar.forEach(function (k) {
      if (!KOLOM_DIGANTI[k.k]) { hasil.push(k); return; }
      if (!sudah) { hasil.push({ k: 'rincian', label: JUDUL_RINCIAN[tahap], jenis: 'rincian', tahap: tahap }); sudah = true; }
    });
    return hasil;
  }

  /**
   * Apakah murid relevan untuk jadwal yang sedang aktif (aktif: [{jenis, urutan, mulai, selesai}]).
   * Penerjunan aktif: yang belum diterjunkan (atau diterjunkan dalam jadwal itu).
   * Monitoring aktif: yang sudah diterjunkan dan belum ditarik.
   * Penarikan aktif: yang sudah diterjunkan dan belum ditarik (atau ditarik dalam jadwal itu).
   */
  function perluSekarang(b, aktif) {
    var dalam = function (tgl, w) { var t = tgl ? String(tgl).slice(0, 10) : ''; return !!t && t >= w.mulai && t <= w.selesai; };
    return (aktif || []).some(function (w) {
      var diterjunkan = !!b.penerjunan_tgl, ditarik = b.tahap === 'selesai';
      if (w.jenis === 'penerjunan') return !diterjunkan || dalam(b.penerjunan_tgl, w);
      if (w.jenis === 'penarikan') return (diterjunkan && !ditarik) || dalam(b.penarikan_tgl, w);
      return diterjunkan && !ditarik;
    });
  }

  /** Isi kolom "Rincian" menurut tab status: { utama, sub: [teks], telat: bool }. */
  function rincian(b, tahap) {
    var n = b.monitoring_jumlah, maks = b.monitoring_maks;
    var sub = [];
    if (tahap === 'belum') {
      if (b.terlambat) sub.push('Terlambat sejak mulai PKL');
      return { utama: 'Belum diterjunkan', sub: sub, telat: !!b.terlambat };
    }
    if (tahap === 'selesai') {
      if (b.penerjunan_tgl) sub.push('Penerjunan ' + tglId(b.penerjunan_tgl));
      sub.push(n + ' monitoring dilakukan');
      return { utama: 'Ditarik ' + (b.penarikan_tgl ? tglId(b.penarikan_tgl) : ''), sub: sub, telat: false };
    }
    if (b.terakhir) sub.push('Terakhir ' + tglId(b.terakhir) + ' (' + teksHariLalu(b.hariTerakhir) + ')');
    if (b.terlambat) sub.push('Terlambat');
    if (b.berikutnya) sub.push('Berikutnya: ' + b.berikutnya);
    return { utama: 'Monitoring ' + n + (maks ? ' dari ' + maks : ''), sub: sub, telat: !!b.terlambat };
  }

  /** Teks "n hari lalu" / "hari ini". */
  function teksHariLalu(hari) { return hari == null ? '' : (hari === 0 ? 'hari ini' : hari + ' hari lalu'); }

  var RATA_TENGAH = { kelas: 1, tahap: 1, penerjunan_tgl: 1, monitoring: 1, buku_jurnal: 1, tgl_ambil_jurnal: 1, tgl_mulai_pkl: 1, penyerahan_resmi: 1, tgl_penyerahan: 1, mou: 1, ba: 1, bpjs: 1 };

  /** Teks satu sel untuk PDF; sama dengan yang tampil di layar. */
  function teksPdf(b, k) {
    var tanpa = !b.adaKunjungan;
    switch (k.k) {
      case 'tahap': return tanpa ? '—' : LABEL_TAHAP[b.tahap];
      case 'rincian': { if (tanpa) return '—'; var r = rincian(b, k.tahap); return [r.utama].concat(r.sub).join(' · '); }
      case 'penerjunan_tgl': return tanpa ? '—' : (b.penerjunan_tgl ? tglId(b.penerjunan_tgl) : 'Belum');
      case 'monitoring': return tanpa ? '—' : b.monitoring_jumlah + (b.monitoring_maks ? ' dari ' + b.monitoring_maks : '');
      case 'terakhir':
        if (tanpa) return '—';
        if (!b.terakhir) return b.terlambat ? 'Belum pernah · Terlambat sejak mulai PKL' : 'Belum pernah';
        return tglId(b.terakhir) + ' (' + teksHariLalu(b.hariTerakhir) + ')' + (b.terlambat ? ' · Terlambat' : '');
      case 'berikutnya': return b.berikutnya || '—';
      default: break;
    }
    var v = b[k.k];
    if (v == null || v === '') return /^(nama|kelas|pembimbing_nama|tempat_nama)$/.test(k.k) ? '—' : '';
    return /^tgl_/.test(k.k) ? tglId(v) : String(v);
  }

  /**
   * Spesifikasi PDF untuk tabel yang sedang tampil (baris sudah tersaring dan terurut).
   * o: { tab, peran, kunjunganAda, syarat (teks penyaring), jumlahSemua, urut (teks), pembimbing (nama) }.
   */
  function spesifikasiPdf(daftar, o) {
    var tab = o.tab === 'berkas' ? 'berkas' : 'monitoring';
    var kolom = kolomUntuk(tab, o.peran, o.tahap).filter(function (k) { return k.jenis !== 'aksi'; });
    var h = hitungMonitoring(daftar);
    var kartu = [['Murid', daftar.length]];
    if (tab === 'monitoring' && o.kunjunganAda) {
      kartu = kartu.concat([['Terlambat dikunjungi', h.terlambat, h.terlambat > 0], ['Belum diterjunkan', h.belum, h.belum > 0], ['Sedang monitoring', h.monitoring], ['Sudah ditarik', h.selesai]]);
    }
    var info = [];
    if (o.pembimbing) info.push('Pembimbing: ' + o.pembimbing);
    if (o.jadwalInfo) info.push(o.jadwalInfo);
    if (o.syarat) info.push('Penyaring: ' + o.syarat);
    info.push('Menampilkan ' + daftar.length + ' dari ' + o.jumlahSemua + ' murid' + (tab === 'monitoring' && o.urut ? ' · urutan: ' + o.urut : '') + '.');
    var posisi = function (k) { for (var i = 0; i < kolom.length; i++) if (kolom[i].k === k) return i; return undefined; };
    return {
      id: tab === 'berkas' ? 'tabel-berkas' : 'tabel-monitoring',
      judul: tab === 'berkas' ? 'Berkas Penerjunan Murid' : (o.peran === 'admin' ? 'Tabel Monitoring Seluruh Murid' : 'Tabel Monitoring Murid Bimbingan'),
      subjudul: tab === 'berkas' ? 'Jurnal, penyerahan, MoU, BA, dan BPJS' : (LABEL_TAB_TAHAP[o.tahap] && o.tahap ? 'Murid dengan status: ' + LABEL_TAB_TAHAP[o.tahap] : 'Tahap, kunjungan terakhir, dan kunjungan berikutnya'),
      info: info, kartu: kartu,
      kepala: kolom.map(function (k) { return k.label; }),
      baris: daftar.map(function (b) { return kolom.map(function (k) { return teksPdf(b, k); }); }),
      rata: kolom.map(function (k) { return RATA_TENGAH[k.k] ? 'tengah' : 'kiri'; }),
      lebar: kolom.map(function (k) { return k.k === 'nama' ? 34 : undefined; }),
      warna: { tahap: posisi('tahap') },
      kosong: 'Tidak ada murid yang cocok dengan penyaring.'
    };
  }

  var tglId = S.tglId;
  var opsiKelas = S.opsiKelas;
  var opsiPembimbing = S.opsiPembimbing;

  var api = {
    KOLOM_MONITORING: KOLOM_MONITORING, KOLOM_BERKAS: KOLOM_BERKAS, OPSI_TINDAK_MONITORING: OPSI_TINDAK_MONITORING, OPSI_TINDAK_BERKAS: OPSI_TINDAK_BERKAS,
    OPSI_URUT: OPSI_URUT, LABEL_TAHAP: LABEL_TAHAP, STATUS_KOSONG: STATUS_KOSONG, BATAS_HARI: BATAS_HARI,
    teksPdf: teksPdf, spesifikasiPdf: spesifikasiPdf, rincian: rincian, perluSekarang: perluSekarang, LABEL_TAB_TAHAP: LABEL_TAB_TAHAP, bolehUbah: bolehUbah, selisihHari: selisihHari, berikutnya: berikutnya, gabung: gabung, saring: saring, urutkan: urutkan,
    peringatanTertinggi: peringatanTertinggi, hitungMonitoring: hitungMonitoring, adaSaring: adaSaring, kolomUntuk: kolomUntuk, teksHariLalu: teksHariLalu,
    opsiKelas: opsiKelas, opsiPembimbing: opsiPembimbing, tglId: tglId
  };
  if (typeof document === 'undefined') return api;

  /* ---------- Tampilan (hanya di browser) ---------- */
  var $ = function (id) { return document.getElementById(id); };
  var profilSaya = null;
  var tabelMentah = [];     /* hasil tabel_kontrol */
  var progresMentah = [];   /* hasil progres_pkl (kosong bila belum tersedia) */
  var kunjunganAda = true;  /* false bila progres_pkl belum bisa dimuat (migrasi belum dijalankan) */
  var baris = [];           /* hasil gabungan */
  var periodeMulai = '';
  var tab = 'monitoring';
  var timerOk = {};

  function el(tag, kelas, teks) {
    var e = document.createElement(tag);
    if (kelas) e.className = kelas;
    if (teks != null) e.textContent = teks;
    return e;
  }
  function galat(pesan) {
    if (pesan) { $('memuat').hidden = true; $('petunjuk').textContent = ''; }
    $('galat').textContent = pesan || '';
    $('galat').hidden = !pesan;
  }
  function kabar(pesan) { $('kabar').textContent = pesan || ''; $('kabar').hidden = !pesan; }

  function hariIniLokal() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function teksSel(b, k) {
    var v = b[k.k];
    if (v == null || v === '') return '';
    return /^tgl_/.test(k.k) ? tglId(v) : String(v);
  }

  /** Kontrol sel untuk baris milik pembimbing yang sedang masuk. */
  function kontrolSel(b, k) {
    var def = root.PKLKontrol.KOLOM_GURU[k.k];
    var c;
    if (def.jenis === 'opsi') {
      c = el('select', 'sel');
      var kosong = el('option', null, '—');
      kosong.value = '';
      c.appendChild(kosong);
      root.PKLKontrol.OPSI[def.opsi].forEach(function (o) { var opt = el('option', null, o); opt.value = o; c.appendChild(opt); });
    } else if (def.jenis === 'tanggal') {
      c = el('input', 'sel');
      c.type = 'date';
    } else {
      c = el('textarea', 'sel sel--teks');
      c.rows = 2;
      c.maxLength = def.maks;
    }
    c.value = b[k.k] == null ? '' : b[k.k];
    c.setAttribute('aria-label', def.nama + ' — ' + b.nama);
    c.addEventListener('change', function () { simpan(b, k, c); });
    return c;
  }

  function tandai(c, status) {
    c.classList.remove('sel--simpan', 'sel--ok', 'sel--galat');
    if (status) c.classList.add('sel--' + status);
    c.disabled = status === 'simpan';
  }

  function simpan(b, k, c) {
    var cek = root.PKLKontrol.validasiSel(k.k, c.value);
    var semula = b[k.k] == null ? '' : b[k.k];
    if (!cek.ok) {
      c.value = semula;
      tandai(c, 'galat');
      kabar('');
      galat(cek.galat);
      return;
    }
    galat('');
    tandai(c, 'simpan');
    var isiBaru = {};
    isiBaru[k.k] = cek.nilai;
    root.PKLData.simpanKontrol(b.id, isiBaru).then(function (baru) {
      b[k.k] = baru[k.k];
      b.diperbarui_pada = baru.diperbarui_pada;
      c.value = b[k.k] == null ? '' : b[k.k];
      tandai(c, 'ok');
      kabar('Tersimpan: ' + root.PKLKontrol.KOLOM_GURU[k.k].nama + ' — ' + b.nama + '.');
      clearTimeout(timerOk[b.id + k.k]);
      timerOk[b.id + k.k] = setTimeout(function () { c.classList.remove('sel--ok'); }, 1800);
    }).catch(function (err) {
      c.value = semula;
      tandai(c, 'galat');
      kabar('');
      galat(err && err.message ? err.message : 'Data belum bisa disimpan. Periksa koneksi lalu coba lagi.');
    });
  }

  function tdTgl(td, iso, tanpaData) {
    if (tanpaData) td.appendChild(el('span', 'tabel__kosong', '—'));
    else if (iso) td.appendChild(document.createTextNode(tglId(iso)));
    else td.appendChild(el('span', 'tabel__kosong', 'Belum'));
  }

  /** Sel khusus tab Monitoring (tahap, penerjunan, monitoring, kunjungan terakhir, aksi). */
  function sel(td, b, k, milik) {
    var tanpa = !b.adaKunjungan;
    if (k.jenis === 'nama') {
      var a = el('a', 'tabel__nama');
      a.href = '/PKL/pembimbing/siswa/?id=' + encodeURIComponent(b.id);
      a.appendChild(el('strong', null, b.nama));
      td.appendChild(a);
    } else if (k.jenis === 'tahap') {
      if (tanpa) td.appendChild(el('span', 'tabel__kosong', '—'));
      else td.appendChild(el('span', 'tag tag--' + (b.tahap === 'selesai' ? 'ok' : b.tahap === 'belum' ? 'perhatian' : 'proses'), LABEL_TAHAP[b.tahap]));
    } else if (k.jenis === 'rincian') {
      if (tanpa) { td.appendChild(el('span', 'tabel__kosong', '—')); return; }
      var rc = rincian(b, k.tahap);
      td.appendChild(el('span', 'monitor__angka', rc.utama));
      if (k.tahap === 'monitoring' && b.monitoring_maks) {
        var meterR = el('span', 'meter');
        meterR.setAttribute('role', 'progressbar');
        meterR.setAttribute('aria-valuemin', '0');
        meterR.setAttribute('aria-valuemax', String(b.monitoring_maks));
        meterR.setAttribute('aria-valuenow', String(Math.min(b.monitoring_jumlah, b.monitoring_maks)));
        meterR.setAttribute('aria-label', 'Monitoring ' + b.nama + ': ' + b.monitoring_jumlah + ' dari ' + b.monitoring_maks);
        var isiR = el('span');
        isiR.style.width = Math.min(100, Math.round(b.monitoring_jumlah * 100 / b.monitoring_maks)) + '%';
        meterR.appendChild(isiR);
        td.appendChild(meterR);
      }
      rc.sub.forEach(function (t) { td.appendChild(el('span', 'tabel__sub' + (/Terlambat/.test(t) ? ' tabel__sub--telat' : ''), t)); });
    } else if (k.jenis === 'tgl') {
      tdTgl(td, b[k.k], tanpa);
    } else if (k.jenis === 'monitoring') {
      if (tanpa) { td.appendChild(el('span', 'tabel__kosong', '—')); return; }
      var n = b.monitoring_jumlah, maks = b.monitoring_maks;
      td.appendChild(el('span', 'monitor__angka', n + (maks ? ' dari ' + maks : '')));
      if (maks) {
        var meter = el('span', 'meter');
        meter.setAttribute('role', 'progressbar');
        meter.setAttribute('aria-valuemin', '0');
        meter.setAttribute('aria-valuemax', String(maks));
        meter.setAttribute('aria-valuenow', String(Math.min(n, maks)));
        meter.setAttribute('aria-label', 'Monitoring ' + b.nama + ': ' + n + ' dari ' + maks);
        var isiMeter = el('span');
        isiMeter.style.width = Math.min(100, Math.round(n * 100 / maks)) + '%';
        meter.appendChild(isiMeter);
        td.appendChild(meter);
      }
    } else if (k.jenis === 'terakhir') {
      if (tanpa) { td.appendChild(el('span', 'tabel__kosong', '—')); return; }
      if (!b.terakhir) {
        td.appendChild(el('span', 'tabel__kosong', 'Belum pernah'));
      } else {
        td.appendChild(document.createTextNode(tglId(b.terakhir)));
        td.appendChild(el('span', 'tabel__sub' + (b.terlambat ? ' tabel__sub--telat' : ''), teksHariLalu(b.hariTerakhir)));
      }
      if (b.terlambat) td.appendChild(el('span', 'tabel__sub tabel__sub--telat', b.terakhir ? 'Terlambat' : 'Terlambat sejak mulai PKL'));
    } else if (k.jenis === 'aksi') {
      var link = el('a', 'link-btn', milik && b.tahap !== 'selesai' ? 'Catat kunjungan' : 'Lihat detail');
      link.href = '/PKL/pembimbing/siswa/?id=' + encodeURIComponent(b.id);
      link.setAttribute('aria-label', link.textContent + ': ' + b.nama);
      td.appendChild(link);
    } else if (k.k === 'berikutnya') {
      td.appendChild(b.berikutnya ? document.createTextNode(b.berikutnya) : el('span', 'tabel__kosong', '—'));
    }
  }

  function syaratSaring() {
    return { kata: $('cari').value, kelas: $('f-kelas').value, tahap: $('f-tahap').value, tindak: $('f-tindak').value, pembimbing: $('f-pembimbing').value };
  }

  function gambarStrip() {
    var st = $('strip');
    var h = hitungMonitoring(baris);
    st.textContent = '';
    var sel_ = [['Murid', h.total, false]];
    if (kunjunganAda) sel_ = sel_.concat([['Terlambat dikunjungi', h.terlambat, true], ['Belum diterjunkan', h.belum, h.belum > 0], ['Sedang monitoring', h.monitoring, false], ['Sudah ditarik', h.selesai, false]]);
    sel_.forEach(function (x) {
      var d = el('div', 'strip__sel');
      var dt = el('dt', 'strip__label');
      if (x[2] && x[1] > 0) dt.appendChild(el('span', 'strip__titik', ''));
      dt.appendChild(document.createTextNode(x[0]));
      d.appendChild(dt);
      d.appendChild(el('dd', 'strip__nilai', String(x[1])));
      st.appendChild(d);
    });
    st.hidden = !baris.length;
  }

  /** Teks jadwal aktif hari ini untuk pengumuman di atas tabel. */
  function teksJadwal(ja, hari) {
    var f = function (t) { return tglId(t).slice(0, 5); };
    var nama = root.PKLMonitor.namaJadwal;
    if (ja.aktif.length) return 'Jadwal aktif hari ini: ' + ja.aktif.map(function (w) { return nama(w) + ' (' + f(w.mulai) + '–' + f(w.selesai) + ')'; }).join(', ') + '.';
    return 'Tidak ada jadwal kunjungan yang aktif hari ini.' + (ja.berikut ? ' Berikutnya: ' + nama(ja.berikut) + ' mulai ' + tglId(ja.berikut.mulai) + '.' : '');
  }

  /** Murid yang dasar tampilannya: seluruh murid, atau hanya yang relevan dengan jadwal aktif hari ini (tab Monitoring). */
  function dasarTampil() {
    var ja = tab === 'monitoring' && kunjunganAda && root.PKLMonitor ? root.PKLMonitor.jadwalAktif(hariIniLokal()) : null;
    var tersedia = !!(ja && ja.ada);
    var pakai = tersedia && $('f-aktif').checked;
    return { ja: ja, tersedia: tersedia, pakai: pakai, daftar: pakai ? baris.filter(function (b) { return perluSekarang(b, ja.aktif); }) : baris };
  }

  /** Tab status: tampil hanya di tab Monitoring bila data kunjungan ada; jumlah mengikuti penyaring lain. */
  function gambarTabTahap(syarat, dasar) {
    var wadah = $('tabs-tahap');
    wadah.hidden = tab === 'berkas' || !kunjunganAda;
    if (wadah.hidden) return;
    var tanpaTahap = saring(dasar.daftar, Object.assign({}, syarat, { tahap: '' }));
    var hitung = { '': tanpaTahap.length, belum: 0, monitoring: 0, selesai: 0 };
    tanpaTahap.forEach(function (b) { if (hitung[b.tahap] != null) hitung[b.tahap]++; });
    [].forEach.call(wadah.querySelectorAll('[role="tab"]'), function (b) {
      var nilai = b.getAttribute('data-tahap');
      var on = nilai === (syarat.tahap || '');
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.setAttribute('tabindex', on ? '0' : '-1');
      b.querySelector('.tab-garis__n').textContent = String(hitung[nilai]);
    });
  }

  /* Murid yang rinciannya sedang dibuka (kartu di HP); bertahan walau tabel digambar ulang. */
  var terbuka = {};

  /** Di HP: kartu murid menampilkan satu peringatan paling mendesak + tombol untuk membuka rincian. Di layar lebar disembunyikan CSS. */
  function tambahRingkasanHp(td, r, b, tab) {
    var p = peringatanTertinggi(b, tab);
    td.appendChild(el('span', 'tabel__peringatan tabel__peringatan--' + p.tingkat, p.teks));
    var tbl = el('button', 'tabel__buka');
    tbl.type = 'button';
    tbl.setAttribute('aria-expanded', terbuka[b.id] ? 'true' : 'false');
    tbl.textContent = terbuka[b.id] ? 'Tutup rincian' : 'Lihat rincian';
    tbl.addEventListener('click', function () {
      var buka = !r.classList.contains('tabel__terbuka');
      r.classList.toggle('tabel__terbuka', buka);
      if (buka) terbuka[b.id] = true; else delete terbuka[b.id];
      tbl.setAttribute('aria-expanded', buka ? 'true' : 'false');
      tbl.textContent = buka ? 'Tutup rincian' : 'Lihat rincian';
    });
    td.appendChild(tbl);
  }

  function gambar() {
    var syarat = syaratSaring();
    var dasar = dasarTampil();
    var daftar = urutkan(saring(dasar.daftar, syarat), $('f-urut').value);
    var kolom = kolomUntuk(tab, profilSaya.peran, kunjunganAda ? syarat.tahap : '');
    $('f-aktif-wadah').hidden = !dasar.tersedia;
    $('jadwal-aktif').hidden = !dasar.tersedia;
    if (dasar.tersedia) $('jadwal-aktif').textContent = teksJadwal(dasar.ja, hariIniLokal()) + (dasar.pakai ? ' Menampilkan murid yang relevan dengan jadwal itu.' : ' Semua murid ditampilkan.');
    gambarTabTahap(syarat, dasar);
    var t = $('tabel-kontrol');
    t.textContent = '';
    t.appendChild(el('caption', 'sr-only', tab === 'berkas' ? 'Berkas penerjunan murid PKL' : 'Monitoring murid PKL'));
    var kepala = el('thead');
    var tr = el('tr');
    kolom.forEach(function (k) {
      var th = el('th', k.tetap ? 'tabel__tetap' : null, k.label);
      th.scope = 'col';
      tr.appendChild(th);
    });
    kepala.appendChild(tr);
    t.appendChild(kepala);

    var badan = el('tbody');
    daftar.forEach(function (b) {
      var milik = bolehUbah(b, profilSaya);
      var r = el('tr', (b.terlambat ? 'tabel__telat' : '') + (b.tahap === 'selesai' ? ' tabel__selesai' : '') + (terbuka[b.id] ? ' tabel__terbuka' : ''));
      kolom.forEach(function (k) {
        var td = el('td', k.tetap ? 'tabel__tetap' : null);
        td.setAttribute('data-label', k.label);
        if (k.jenis) {
          sel(td, b, k, milik);
        } else if (k.ubah && milik) {
          td.className = 'tabel__sel';
          td.appendChild(kontrolSel(b, k));
        } else {
          var teks = k.k === 'berikutnya' ? b.berikutnya : teksSel(b, k);
          td.appendChild(teks ? document.createTextNode(teks) : el('span', 'tabel__kosong', '—'));
        }
        if (k.tetap) tambahRingkasanHp(td, r, b, tab);
        r.appendChild(td);
      });
      badan.appendChild(r);
    });
    t.appendChild(badan);

    var milikSendiri = profilSaya.peran === 'pembimbing';
    var h = hitungMonitoring(daftar);
    var ringkas = 'Menampilkan ' + daftar.length + ' dari ' + baris.length + (milikSendiri ? ' murid bimbingan Anda' : ' murid') + (dasar.pakai ? ' (sesuai jadwal aktif)' : '');
    if (tab === 'monitoring' && kunjunganAda) ringkas += ' · ' + h.terlambat + ' terlambat dikunjungi';
    $('ringkas').textContent = ringkas + '.';
    $('kosong').hidden = daftar.length > 0 || !baris.length;
    $('tabel-bungkus').hidden = daftar.length === 0;
    var aktif = S.hitungAktif(syarat);
    $('f-reset').disabled = aktif === 0;
    $('f-reset').textContent = aktif ? 'Atur ulang (' + aktif + ')' : 'Atur ulang';
  }

  /** Mengisi ulang pilihan (selain "Semua …" di urutan pertama) dan mempertahankan pilihan yang masih ada. */
  function isiPilihan(select, daftar) {
    var lama = select.value;
    while (select.options.length > 1) select.remove(1);
    daftar.forEach(function (o) { var opt = el('option', null, o.label); opt.value = o.nilai; select.appendChild(opt); });
    if ([].some.call(select.options, function (o) { return o.value === lama; })) select.value = lama;
  }

  function siapkanSaring() {
    isiPilihan($('f-kelas'), opsiKelas(baris).map(function (k) { return { nilai: k, label: k }; }));
    isiPilihan($('f-tindak'), tab === 'berkas' ? OPSI_TINDAK_BERKAS : OPSI_TINDAK_MONITORING.filter(function (o) { return kunjunganAda || !/terlambat|belum-pernah/.test(o.nilai); }));
    if (profilSaya.peran === 'admin') {
      isiPilihan($('f-pembimbing'), opsiPembimbing(baris).map(function (p) { return { nilai: p.id, label: p.nama }; }));
    } else {
      $('f-pembimbing-wadah').hidden = true;
    }
    $('f-urut-wadah').hidden = tab === 'berkas';
  }

  function jamTeks(ms) {
    try { return new Date(ms).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; }
  }
  function tampilWaktu() {
    root.PKLData.waktuCache('tabel').then(function (ms) { $('diperbarui').textContent = ms ? 'Diperbarui ' + jamTeks(ms) : ''; });
  }

  function aturUlang() {
    ['cari', 'f-kelas', 'f-tahap', 'f-tindak', 'f-pembimbing'].forEach(function (id) { $(id).value = ''; });
    gambar();
    $('cari').focus();
  }

  function gabungkan() {
    baris = gabung(tabelMentah, progresMentah, { hariIni: hariIniLokal(), mulai: periodeMulai, batas: BATAS_HARI });
  }

  function pilihTab(nama, dariPengguna) {
    tab = nama === 'berkas' ? 'berkas' : 'monitoring';
    [].forEach.call(document.querySelectorAll('#tabs-tampilan [role="tab"]'), function (b) {
      var on = b.getAttribute('data-tab') === tab;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.setAttribute('tabindex', on ? '0' : '-1');
    });
    if (dariPengguna) {
      try { root.history.replaceState(null, '', root.location.pathname + root.location.search + (tab === 'berkas' ? '#berkas' : '')); } catch (e) { /* abaikan */ }
      $('f-tindak').value = '';
    }
    if (baris.length) { siapkanSaring(); gambar(); }
  }

  function tampilkan() {
    $('memuat').hidden = true;
    $('isi-halaman').hidden = false;
    $('kunjungan-belum').hidden = kunjunganAda;
    gabungkan();
    $('pdf-halaman').hidden = !baris.length;
    if (!baris.length) {
      $('kosong-awal').hidden = false;
      $('saring-area').hidden = true;
      $('ringkas').hidden = true;
      $('tabel-bungkus').hidden = true;
      $('strip').hidden = true;
      $('tabs-tampilan').hidden = true;
      return;
    }
    $('kosong-awal').hidden = true;
    $('saring-area').hidden = false;
    $('ringkas').hidden = false;
    $('tabs-tampilan').hidden = false;
    gambarStrip();
    siapkanSaring();
    gambar();
    tampilWaktu();
  }

  /** Data dimuat sekali per sesi (cache); segar = true hanya dari tombol "Muat ulang". */
  function muatData(segar) {
    var opsi = segar ? { segar: true } : undefined;
    var D = root.PKLData;
    return Promise.all([
      D.tabelKontrol(opsi),
      D.progresPkl(opsi).then(function (p) { return { ok: true, data: p }; }, function () { return { ok: false, data: [] }; }),
      D.muatPeriode ? D.muatPeriode().catch(function () { return null; }) : Promise.resolve(null)
    ]).then(function (h) {
      tabelMentah = h[0];
      progresMentah = h[1].data;
      kunjunganAda = h[1].ok;
      periodeMulai = (h[2] && h[2].mulai) || (root.PKLKontrol && root.PKLKontrol.PENERJUNAN) || '';
    });
  }

  function mulai(profil) {
    profilSaya = profil;
    var pembimbing = profil.peran === 'pembimbing';
    $('petunjuk').textContent = pembimbing
      ? 'Periksa monitoring murid bimbingan Anda: yang paling lama tidak dikunjungi ada di atas. Perubahan pada sel langsung tersimpan.'
      : 'Anda masuk sebagai panitia: monitoring semua murid, hanya untuk dilihat. Perubahan dilakukan oleh pembimbing masing-masing murid.';
    pilihTab(root.location.hash === '#berkas' ? 'berkas' : 'monitoring', false);
    return muatData(false).then(tampilkan);
  }

  /** Muat ulang dari Supabase atas permintaan pengguna. */
  function muatUlang() {
    var tombol = $('f-muat');
    tombol.disabled = true;
    tombol.textContent = 'Memuat…';
    $('galat').hidden = true;
    muatData(true).then(tampilkan).catch(function () {
      $('galat').textContent = 'Data belum bisa dimuat ulang. Periksa koneksi Anda, data yang tampil adalah data sebelumnya.';
      $('galat').hidden = false;
    }).then(function () { tombol.disabled = false; tombol.textContent = 'Muat ulang'; });
  }

  /* ---------- Unduh PDF: isi yang sama dengan tabel yang tampil (penyaring dan urutan ikut) ---------- */
  function pilihTeks(id) { var e = $(id); return e.options[e.selectedIndex] ? e.options[e.selectedIndex].textContent : ''; }

  function teksSyarat() {
    var sy = syaratSaring(), bagian = [];
    if (isi(sy.kata)) bagian.push('kata "' + isi(sy.kata) + '"');
    if (sy.kelas) bagian.push('kelas ' + sy.kelas);
    if (sy.tahap) bagian.push('status ' + LABEL_TAB_TAHAP[sy.tahap].toLowerCase());
    if (sy.tindak) bagian.push(pilihTeks('f-tindak'));
    if (sy.pembimbing) bagian.push('pembimbing ' + pilihTeks('f-pembimbing'));
    return bagian.join('; ');
  }

  function pesanPdf(teks, err) {
    if (err) { $('galat').textContent = teks; $('galat').hidden = false; kabar(''); } else { $('galat').hidden = true; kabar(teks); }
  }

  function ambilPdf() {
    var L = root.PKLLaporan;
    var hari = L.hariIniLokal();
    var dasarPdf = dasarTampil();
    var daftar = urutkan(saring(dasarPdf.daftar, syaratSaring()), $('f-urut').value);
    var pembimbing = profilSaya.peran === 'pembimbing';
    var periode = root.PKLData.muatPeriode ? root.PKLData.muatPeriode().catch(function () { return null; }) : Promise.resolve(null);
    return periode.then(function (p) {
      return {
        spec: spesifikasiPdf(daftar, { tab: tab, tahap: kunjunganAda ? $('f-tahap').value : '', peran: profilSaya.peran, kunjunganAda: kunjunganAda, jadwalInfo: dasarPdf.tersedia ? teksJadwal(dasarPdf.ja, hari) + (dasarPdf.pakai ? ' Hanya murid yang relevan dengan jadwal itu.' : ' Semua murid disertakan.') : '', syarat: teksSyarat(), jumlahSemua: baris.length, urut: pilihTeks('f-urut'), pembimbing: pembimbing ? profilSaya.nama : '' }),
        opsi: { hariIni: hari, periode: L.periodeDari(p), oleh: profilSaya.nama, pengesahan: pembimbing ? L.pengesahanPembimbing(profilSaya.nama, hari) : undefined }
      };
    });
  }
  if (root.PKLLaporan) root.PKLLaporan.hubungkanTombol($('pdf-halaman'), ambilPdf, pesanPdf);

  $('cari').addEventListener('input', gambar);
  ['f-kelas', 'f-tahap', 'f-tindak', 'f-pembimbing', 'f-urut', 'f-aktif'].forEach(function (id) { $(id).addEventListener('change', gambar); });
  $('f-reset').addEventListener('click', aturUlang);
  [].forEach.call(document.querySelectorAll('#tabs-tahap [role="tab"]'), function (b) {
    b.addEventListener('click', function () { $('f-tahap').value = b.getAttribute('data-tahap'); gambar(); });
    b.addEventListener('keydown', function (e) {
      var semua = [].slice.call(document.querySelectorAll('#tabs-tahap [role="tab"]'));
      var i = semua.indexOf(b);
      var ke = e.key === 'ArrowRight' ? semua[(i + 1) % semua.length] : e.key === 'ArrowLeft' ? semua[(i + semua.length - 1) % semua.length] : null;
      if (ke) { e.preventDefault(); ke.focus(); ke.click(); }
    });
  });
  $('f-muat').addEventListener('click', muatUlang);
  [].forEach.call(document.querySelectorAll('#tabs-tampilan [role="tab"]'), function (b) {
    b.addEventListener('click', function () { pilihTab(b.getAttribute('data-tab'), true); });
  });

  root.PKLAuth.wajibPeran(['pembimbing', 'admin']).then(function (profil) {
    root.PKLKepala.pasang(profil);
    return mulai(profil);
  }).catch(function (err) {
    galat(err && /migrasi-tabel/.test(err.message) ? err.message : 'Tabel belum bisa dimuat. Periksa koneksi Anda lalu muat ulang halaman.');
  });

  return api;
});
