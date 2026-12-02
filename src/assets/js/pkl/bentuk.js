/* ==========================================================================
   Penerjemah baris skema terpadu ke bentuk objek yang dipakai modul PKL —
   window.PKLBentuk (murni, tanpa DOM atau jaringan; diuji di Node).
   "Id murid" di halaman adalah id penempatan (pkl_penempatan.id). Murid yang
   belum punya pembimbing tidak punya penempatan; id-nya id murid.
   ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PKLBentuk = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var KOLOM_KONTROL = ['buku_jurnal', 'tgl_ambil_jurnal', 'status_pkl', 'tgl_mulai_pkl', 'penyerahan_resmi',
    'tgl_penyerahan', 'mou', 'ba', 'bpjs', 'kendala', 'tindak_lanjut'];
  var KOLOM_JADWAL = ['jadwal_penerjunan_mulai', 'jadwal_penerjunan_selesai', 'jadwal_penarikan_mulai', 'jadwal_penarikan_selesai'];
  var KOLOM_KUNJUNGAN = ['penempatan_id', 'guru_id', 'tanggal', 'jenis', 'kehadiran', 'sikap', 'kesesuaian', 'catatan', 'tindak_lanjut', 'bukti_path'];
  var KOLOM_KEJADIAN = ['penempatan_id', 'guru_id', 'tanggal', 'kejadian', 'tindakan', 'butuh_bantuan', 'status', 'tanggapan_panitia'];
  var MAKS_BAWAAN = 10;

  function salin(o, ganti) {
    var h = {};
    Object.keys(o || {}).forEach(function (k) { h[Object.prototype.hasOwnProperty.call(ganti, k) ? ganti[k] : k] = o[k]; });
    return h;
  }

  function dasar(baris) {
    var a = baris.keanggotaan_kelas || baris;
    var m = a.murid || {}, k = a.kelas || {};
    return {
      murid_id: baris.murid_id || m.id, kelas_id: baris.kelas_id || k.id,
      nama: m.nama || '', nis: m.nis || null, kelas: k.nama || '', prodi: m.jurusan || k.jurusan || ''
    };
  }

  /** Baris pkl_penempatan (dengan murid{} dan kelas{} tersemat) -> objek murid bentuk lama. */
  function murid(p) {
    var h = dasar(p);
    h.id = p.id;
    h.penempatan_id = p.id;
    h.pembimbing_id = p.guru_id || null;
    h.tempat_id = p.tempat_id || null;
    KOLOM_KONTROL.forEach(function (k) { h[k] = p[k] == null ? null : p[k]; });
    h.diperbarui_pada = p.diperbarui_pada || null;
    return h;
  }

  /** Baris keanggotaan_kelas (dengan murid{} dan kelas{}) untuk murid yang belum punya pembimbing. */
  function muridTanpaPembimbing(a) {
    var h = dasar(a);
    h.id = h.murid_id;
    h.penempatan_id = null;
    h.pembimbing_id = null;
    h.tempat_id = null;
    KOLOM_KONTROL.forEach(function (k) { h[k] = null; });
    h.diperbarui_pada = null;
    return h;
  }

  var DARI_DB = { penempatan_id: 'siswa_id', guru_id: 'pembimbing_id' };
  var KE_DB = { siswa_id: 'penempatan_id', pembimbing_id: 'guru_id' };

  function kunjungan(b) { return salin(b, DARI_DB); }
  function kejadian(b) { return salin(b, DARI_DB); }

  function keDb(nilai, kolom) {
    var h = salin(nilai, KE_DB), hasil = {};
    kolom.forEach(function (k) { if (h[k] !== undefined) hasil[k] = h[k]; });
    return hasil;
  }
  function kunjunganKeDb(nilai) { return keDb(nilai, KOLOM_KUNJUNGAN); }
  function kejadianKeDb(nilai) { return keDb(nilai, KOLOM_KEJADIAN); }

  /** Baris pkl_progres() / pkl_tabel_kontrol() -> nama kolom lama. */
  function barisRpc(b) { return salin(b, { guru_id: 'pembimbing_id', guru_nama: 'pembimbing_nama', jurusan: 'prodi' }); }

  /**
   * programKelas: baris program_kelas (program pkl) [{kelas_id, mulai, selesai, pengaturan}];
   * jadwal: baris pkl_jadwal [{kelas_id, urutan, mulai, selesai}].
   * -> { kelas_id: {mulai, selesai, maks_kunjungan, jadwal_*, jadwal_monitoring: []} }
   */
  function periodePerKelas(programKelas, jadwal) {
    var peta = {};
    (programKelas || []).forEach(function (pk) {
      var atur = pk.pengaturan || {};
      var maks = Number(atur.maks_kunjungan);
      var p = { mulai: pk.mulai || null, selesai: pk.selesai || null, maks_kunjungan: Number.isInteger(maks) && maks >= 3 ? maks : MAKS_BAWAAN };
      KOLOM_JADWAL.forEach(function (k) { p[k] = atur[k] || null; });
      p.jadwal_monitoring = (jadwal || []).filter(function (j) { return j.kelas_id === pk.kelas_id; })
        .map(function (j) { return { urutan: j.urutan, mulai: j.mulai, selesai: j.selesai }; })
        .sort(function (a, b) { return a.urutan - b.urutan; });
      peta[pk.kelas_id] = p;
    });
    return peta;
  }

  /** Periode yang paling banyak dipakai kelas (untuk teks ringkasan); null bila tidak ada kelas. */
  function periodeUmum(peta) {
    var jumlah = {}, terbaik = null, teks, n = 0;
    Object.keys(peta || {}).forEach(function (id) {
      teks = JSON.stringify(peta[id]);
      jumlah[teks] = (jumlah[teks] || 0) + 1;
      if (jumlah[teks] > n) { n = jumlah[teks]; terbaik = peta[id]; }
    });
    return terbaik;
  }

  return {
    KOLOM_KONTROL: KOLOM_KONTROL, KOLOM_JADWAL: KOLOM_JADWAL,
    murid: murid, muridTanpaPembimbing: muridTanpaPembimbing, kunjungan: kunjungan, kejadian: kejadian,
    kunjunganKeDb: kunjunganKeDb, kejadianKeDb: kejadianKeDb, barisRpc: barisRpc,
    periodePerKelas: periodePerKelas, periodeUmum: periodeUmum
  };
});
