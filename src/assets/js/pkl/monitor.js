/* ==========================================================================
   Logika murni monitoring kunjungan PKL — window.PKLMonitor
   (juga bisa dimuat Node untuk uji: tests/unit/monitor.test.js).
   Tidak menyentuh DOM atau jaringan. "Perlu perhatian" dihitung dari
   kunjungan TERBARU saat ditampilkan, tidak disimpan di database.
   ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PKLMonitor = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  /* Aturan per kelas (skema terpadu): { kelas_id: baris periode dari PKLBentuk.periodePerKelas }. */
  var petaKelas = {};
  var cacheKelas = {};

  /** Satu "monitor" dengan masa, batas, dan jadwalnya sendiri. */
  function buat() {

  var SKALA = { 1: 'Kurang', 2: 'Cukup', 3: 'Baik', 4: 'Sangat baik' };
  var KEHADIRAN = [
    { nilai: 'hadir', label: 'Hadir' },
    { nilai: 'izin', label: 'Izin' },
    { nilai: 'sakit', label: 'Sakit' },
    { nilai: 'alpha', label: 'Alpha' }
  ];
  /* Setiap murid: kunjungan pertama = penerjunan, terakhir = penarikan, sisanya monitoring. */
  var JENIS = [
    { nilai: 'penerjunan', label: 'Penerjunan', ket: 'Kunjungan pertama, saat murid diterjunkan' },
    { nilai: 'monitoring', label: 'Monitoring', ket: 'Kunjungan pemantauan selama PKL' },
    { nilai: 'penarikan', label: 'Penarikan', ket: 'Kunjungan terakhir, saat murid ditarik' }
  ];
  /* Bawaan; nilai sebenarnya dimuat dari tabel pkl_periode (aturPeriode). */
  var periode = { mulai: '2026-11-23', selesai: '2027-05-23', maks: 10 };
  /* Jadwal per jenis kunjungan (diatur superadmin); null = ikut masa PKL. */
  var jadwal = { penerjunan: null, penarikan: null };
  var jadwalMon = {};   /* urutan monitoring -> {mulai, selesai}; monitoring diatur satu per satu */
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

  function labelJenis(nilai) {
    for (var i = 0; i < JENIS.length; i++) if (JENIS[i].nilai === nilai) return JENIS[i].label;
    return '';
  }

  /** Terima {mulai, selesai, maks}; nilai yang tidak sah diabaikan. */
  function aturPeriode(p) {
    if (!p) return;
    if (tanggalSah(String(p.mulai))) periode.mulai = String(p.mulai);
    if (tanggalSah(String(p.selesai))) periode.selesai = String(p.selesai);
    var m = Number(p.maks);
    if (Number.isInteger(m) && m >= 3 && m <= 50) periode.maks = m;
    if (p.jadwal !== undefined) {
      var rentang = function (w) {
        var ok = w && tanggalSah(String(w.mulai)) && tanggalSah(String(w.selesai)) && String(w.selesai) >= String(w.mulai);
        return ok ? { mulai: String(w.mulai), selesai: String(w.selesai) } : null;
      };
      var jd = p.jadwal || {};
      jadwal.penerjunan = rentang(jd.penerjunan);
      jadwal.penarikan = rentang(jd.penarikan);
      jadwalMon = {};
      Object.keys(jd.monitoring || {}).forEach(function (u) {
        var n = Number(u), r = rentang(jd.monitoring[u]);
        if (Number.isInteger(n) && n >= 1 && r) jadwalMon[n] = r;
      });
    }
  }
  function ambilPeriode() { return { mulai: periode.mulai, selesai: periode.selesai, maks: periode.maks }; }

  /**
   * Rentang tanggal yang boleh dipakai: {mulai, selesai, khusus}. khusus=true bila diatur superadmin.
   * Untuk monitoring, urutan = monitoring ke-berapa (1, 2, ...).
   */
  function jendela(jenis, urutan) {
    var w = jenis === 'monitoring' ? jadwalMon[urutan] : jadwal[jenis];
    return w ? { mulai: w.mulai, selesai: w.selesai, khusus: true } : { mulai: periode.mulai, selesai: periode.selesai, khusus: false };
  }

  /**
   * Jadwal yang diatur superadmin pada tanggal tertentu: { ada, aktif: [{jenis, urutan, mulai, selesai}], berikut }.
   * ada=false bila belum ada jadwal sama sekali; berikut = jadwal terdekat yang belum dibuka.
   */
  function jadwalAktif(hariIni) {
    var daftar = [];
    var tambah = function (jenis, urutan, w) { if (w) daftar.push({ jenis: jenis, urutan: urutan, mulai: w.mulai, selesai: w.selesai }); };
    tambah('penerjunan', 0, jadwal.penerjunan);
    for (var n = 1; n <= periode.maks - 2; n++) tambah('monitoring', n, jadwalMon[n]);
    tambah('penarikan', 0, jadwal.penarikan);
    var aktif = daftar.filter(function (w) { return w.mulai <= hariIni && hariIni <= w.selesai; });
    var berikut = daftar.filter(function (w) { return w.mulai > hariIni; }).sort(function (a, b) { return a.mulai < b.mulai ? -1 : a.mulai > b.mulai ? 1 : 0; })[0] || null;
    return { ada: daftar.length > 0, aktif: aktif, berikut: berikut };
  }

  /** Nama jadwal untuk ditampilkan: "Penerjunan", "Monitoring ke-2", "Penarikan". */
  function namaJadwal(w) { return (labelJenis(w.jenis) || '') + (w.urutan ? ' ke-' + w.urutan : ''); }

  /** Monitoring ke-berapa bila dicatat pada tanggal itu (menurut urutan tanggal, sama seperti database). */
  function urutanMonitoring(kunjungan, tanggal, kecualiId) {
    var n = 1;
    (kunjungan || []).forEach(function (k) {
      if (k.id !== kecualiId && (k.jenis || 'monitoring') === 'monitoring' && String(k.tanggal).slice(0, 10) <= tanggal) n++;
    });
    return n;
  }

  function tglId(iso) { var a = String(iso).split('-'); return a[2] + '/' + a[1] + '/' + a[0]; }

  function jenisDari(k) { return k && k.jenis ? k.jenis : 'monitoring'; }

  /** Pemakaian kuota satu murid. kecualiId: abaikan satu kunjungan (saat mengubahnya). */
  function kuota(kunjungan, kecualiId) {
    var x = { terpakai: 0, monitoring: 0, penerjunan: false, penarikan: false, maks: periode.maks, maksMonitoring: periode.maks - 2 };
    (kunjungan || []).forEach(function (k) {
      if (kecualiId && k.id === kecualiId) return;
      x.terpakai++;
      var j = jenisDari(k);
      if (j === 'penerjunan') x.penerjunan = true;
      else if (j === 'penarikan') x.penarikan = true;
      else x.monitoring++;
    });
    x.sisa = Math.max(0, x.maks - x.terpakai);
    x.sisaMonitoring = Math.max(0, x.maksMonitoring - x.monitoring);
    x.penuh = x.terpakai >= x.maks;
    return x;
  }

  /**
   * '' bila jenis itu masih bisa dicatat; selain itu alasannya.
   * hariIni (opsional, 'YYYY-MM-DD'): jadwal jenis itu (atau masa PKL bila tak diatur) harus sedang terbuka hari ini.
   * Tidak berlaku saat mengubah kunjungan yang sudah ada (kecualiId): database hanya memeriksa jadwal bila tanggal/jenis diubah.
   */
  function alasanTidakBisa(kunjungan, jenis, kecualiId, hariIni) {
    var q = kuota(kunjungan, kecualiId);
    if (q.penuh) return 'Kuota ' + q.maks + ' kunjungan sudah penuh';
    if (jenis === 'penerjunan' && q.penerjunan) return 'Penerjunan sudah dicatat';
    if (jenis === 'penarikan' && q.penarikan) return 'Penarikan sudah dicatat';
    if (jenis === 'monitoring' && q.sisaMonitoring <= 0) return 'Kuota monitoring penuh (' + q.maksMonitoring + ')';
    if (hariIni && !kecualiId) {
      var urutan = jenis === 'monitoring' ? q.monitoring + 1 : 0;
      var w = jendela(jenis, urutan);
      var nama = namaJadwal({ jenis: jenis, urutan: urutan });
      if (hariIni < w.mulai) return 'Jadwal ' + nama.toLowerCase() + ' baru dibuka ' + tglId(w.mulai);
      if (hariIni > w.selesai) return 'Jadwal ' + nama.toLowerCase() + ' sudah ditutup ' + tglId(w.selesai);
    }
    return '';
  }

  function jenisTersedia(kunjungan, kecualiId, hariIni) {
    return JENIS.map(function (j) { return j.nilai; }).filter(function (j) { return !alasanTidakBisa(kunjungan, j, kecualiId, hariIni); });
  }

  /** Jenis yang paling wajar untuk kunjungan berikutnya; '' bila kuota habis. */
  function jenisAwal(kunjungan, hariIni) {
    var ada = jenisTersedia(kunjungan, undefined, hariIni);
    if (ada.indexOf('penerjunan') !== -1) return 'penerjunan';
    if (ada.indexOf('monitoring') !== -1) return 'monitoring';
    return ada.indexOf('penarikan') !== -1 ? 'penarikan' : '';
  }

  /**
   * Ringkasan tugas satu tempat PKL (g dari kelompokTempat): kunjungan berikutnya, apakah sudah beres.
   * berikutnya: jenis yang paling banyak dibutuhkan murid di tempat itu; nomor: urutan monitoring (bila berikutnya monitoring).
   */
  function statusTempat(g, hariIni) {
    var hitung = { penerjunan: 0, monitoring: 0, penarikan: 0 };
    var nomor = {};
    var semuaDiterjunkan = true, beres = true, adaTerbuka = false;
    (g.items || []).forEach(function (it) {
      var M = untukItem(it);
      var q = M.kuota(it.kunjungan);
      var j = M.jenisAwal(it.kunjungan, hariIni);
      if (j) adaTerbuka = true;
      if (!q.penerjunan) semuaDiterjunkan = false;
      if (!(q.penarikan || q.penuh)) beres = false;
      if (j) {
        hitung[j]++;
        if (j === 'monitoring') nomor[q.monitoring + 1] = (nomor[q.monitoring + 1] || 0) + 1;
      }
    });
    var berikutnya = '';
    ['penerjunan', 'monitoring', 'penarikan'].forEach(function (j) { if (hitung[j] > (berikutnya ? hitung[berikutnya] : 0)) berikutnya = j; });
    var n = 0;
    Object.keys(nomor).forEach(function (k) { if (!n || nomor[k] > nomor[n]) n = Number(k); });
    return {
      berikutnya: beres ? '' : berikutnya, nomor: berikutnya === 'monitoring' ? n : 0,
      selesai: beres, tutup: !beres && !!hariIni && !adaTerbuka, semuaDiterjunkan: semuaDiterjunkan, terakhir: g.terakhir || '', jumlah: (g.items || []).length
    };
  }

  function labelBerikutnya(st) {
    if (st && st.tutup) return 'Belum ada jadwal yang terbuka';
    if (!st || !st.berikutnya) return 'Selesai';
    if (st.berikutnya === 'monitoring') return 'Monitoring ke-' + st.nomor;
    return labelJenis(st.berikutnya);
  }

  /** Urutan tugas: yang belum beres dulu; yang belum diterjunkan didahulukan; lalu yang paling lama tidak dikunjungi. */
  function urutkanTugas(grup, hariIni) {
    var nama = function (g) { return String((g.tempat && g.tempat.nama) || '').toLowerCase(); };
    var kunci = function (g) { return { g: g, st: statusTempat(g, hariIni) }; };
    return (grup || []).map(kunci).sort(function (a, b) {
      if (a.st.selesai !== b.st.selesai) return a.st.selesai ? 1 : -1;
      if (a.st.semuaDiterjunkan !== b.st.semuaDiterjunkan) return a.st.semuaDiterjunkan ? 1 : -1;
      if (a.st.terakhir !== b.st.terakhir) return a.st.terakhir < b.st.terakhir ? -1 : 1;
      return nama(a.g) < nama(b.g) ? -1 : (nama(a.g) > nama(b.g) ? 1 : 0);
    }).map(function (x) { return x.g; });
  }

  /** Aturan urutan: penerjunan paling awal, penarikan paling akhir. '' bila sah. */
  function galatUrutan(kunjungan, jenis, tanggal, kecualiId) {
    var lain = (kunjungan || []).filter(function (k) { return !(kecualiId && k.id === kecualiId); });
    if (jenis === 'penerjunan' && lain.some(function (k) { return k.tanggal < tanggal; })) return 'Penerjunan harus menjadi kunjungan paling awal.';
    if (jenis === 'penarikan' && lain.some(function (k) { return k.tanggal > tanggal; })) return 'Penarikan harus menjadi kunjungan paling akhir.';
    if (jenis !== 'penerjunan' && lain.some(function (k) { return jenisDari(k) === 'penerjunan' && k.tanggal > tanggal; })) return 'Tanggal tidak boleh sebelum penerjunan.';
    if (jenis !== 'penarikan' && lain.some(function (k) { return jenisDari(k) === 'penarikan' && k.tanggal < tanggal; })) return 'Tanggal tidak boleh setelah penarikan.';
    return '';
  }

  function skala(v) {
    if (v === null || v === undefined || String(v).trim() === '') return null;
    var n = Number(v);
    return Number.isInteger(n) && n >= 1 && n <= 4 ? n : null;
  }

  /** @param hariIni 'YYYY-MM-DD' (zona lokal pengguna) */
  /**
   * @param aturan opsional {kunjungan: [...kunjungan murid itu], kecualiId}: bila ada, tanggal diperiksa
   *               terhadap masa PKL, dan jenis terhadap kuota dan urutan.
   */
  function validasiKunjungan(input, hariIni, aturan) {
    var galat = {};
    var i = input || {};
    var tanggal = String(i.tanggal || '').trim();
    if (!tanggal) galat.tanggal = 'Tanggal kunjungan wajib diisi.';
    else if (!tanggalSah(tanggal)) galat.tanggal = 'Tanggal tidak valid.';
    else if (tanggal > hariIni) galat.tanggal = 'Tanggal tidak boleh di masa depan.';

    var jenis = String(i.jenis || 'monitoring');
    if (!labelJenis(jenis)) galat.jenis = 'Pilih jenis kunjungan.';
    if (aturan && !galat.tanggal && !galat.jenis) {
      var urutMon = jenis === 'monitoring' ? urutanMonitoring(aturan.kunjungan, tanggal, aturan.kecualiId) : 0;
      var jd = jendela(jenis, urutMon);
      var nama = (labelJenis(jenis) || '').toLowerCase() + (urutMon ? ' ke-' + urutMon : '');
      if (tanggal < periode.mulai) galat.tanggal = 'Tanggal sebelum masa PKL (mulai ' + tglId(periode.mulai) + ').';
      else if (tanggal > periode.selesai) galat.tanggal = 'Tanggal melewati masa PKL (berakhir ' + tglId(periode.selesai) + ').';
      else if (jd.khusus && tanggal < jd.mulai) galat.tanggal = 'Jadwal ' + nama + ' baru dibuka ' + tglId(jd.mulai) + ' (jadwal ' + tglId(jd.mulai) + ' sampai ' + tglId(jd.selesai) + ').';
      else if (jd.khusus && tanggal > jd.selesai) galat.tanggal = 'Jadwal ' + nama + ' sudah ditutup ' + tglId(jd.selesai) + ' (jadwal ' + tglId(jd.mulai) + ' sampai ' + tglId(jd.selesai) + ').';
      var alasan = alasanTidakBisa(aturan.kunjungan, jenis, aturan.kecualiId);
      if (alasan) galat.jenis = alasan + '.';
      else if (!galat.tanggal) {
        var urut = galatUrutan(aturan.kunjungan, jenis, tanggal, aturan.kecualiId);
        if (urut) galat.tanggal = urut;
      }
    }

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
      nilai: { tanggal: tanggal, jenis: jenis, kehadiran: kehadiran, sikap: sikap, kesesuaian: kesesuaian, catatan: catatan, tindak_lanjut: tindak }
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

  var sendiri = {
    JENIS: JENIS, labelJenis: labelJenis, aturPeriode: aturPeriode, ambilPeriode: ambilPeriode, jendela: jendela, jadwalAktif: jadwalAktif, namaJadwal: namaJadwal, urutanMonitoring: urutanMonitoring, kuota: kuota,
    statusTempat: statusTempat, labelBerikutnya: labelBerikutnya, urutkanTugas: urutkanTugas, alasanTidakBisa: alasanTidakBisa, jenisTersedia: jenisTersedia, jenisAwal: jenisAwal, galatUrutan: galatUrutan,
    kelompokTempat: kelompokTempat, SKALA: SKALA, KEHADIRAN: KEHADIRAN, MAKS_CATATAN: MAKS_CATATAN, MAKS_TINDAK: MAKS_TINDAK,
    labelSkala: labelSkala, labelKehadiran: labelKehadiran, perluPerhatian: perluPerhatian,
    terbaru: terbaru, ringkasDaftar: ringkasDaftar, validasiKunjungan: validasiKunjungan
  };

  /** Monitor untuk satu murid: aturan kelasnya bila diketahui, selain itu monitor ini. */
  function untukItem(it) {
    var id = it && it.murid && it.murid.kelas_id;
    return id && petaKelas[id] ? utama.untukKelas(id) : sendiri;
  }

  return sendiri;
  }

  /** Baris periode per kelas (maks_kunjungan, jadwal_*, jadwal_monitoring) -> argumen aturPeriode. */
  function dariBaris(p) {
    if (p.jadwal !== undefined || p.maks !== undefined) return p;
    var jadwal = { monitoring: {} };
    ['penerjunan', 'penarikan'].forEach(function (j) {
      var mulai = p['jadwal_' + j + '_mulai'], selesai = p['jadwal_' + j + '_selesai'];
      jadwal[j] = mulai && selesai ? { mulai: String(mulai), selesai: String(selesai) } : null;
    });
    (p.jadwal_monitoring || []).forEach(function (r) { jadwal.monitoring[r.urutan] = { mulai: String(r.mulai), selesai: String(r.selesai) }; });
    return { mulai: p.mulai, selesai: p.selesai, maks: p.maks_kunjungan, jadwal: jadwal };
  }

  var utama = buat();
  utama.aturPeriodeKelas = function (peta) { petaKelas = peta || {}; cacheKelas = {}; };
  /** Monitor terikat pada satu periode; tidak mengubah periode modul. null -> modul itu sendiri. */
  utama.untuk = function (p) {
    if (!p) return utama;
    var x = buat();
    x.aturPeriode(utama.ambilPeriode());
    x.aturPeriode(dariBaris(p));
    x.untuk = utama.untuk;
    x.untukKelas = utama.untukKelas;
    return x;
  };
  utama.untukKelas = function (id) {
    if (!id || !petaKelas[id]) return utama;
    return cacheKelas[id] || (cacheKelas[id] = utama.untuk(petaKelas[id]));
  };
  return utama;
});
