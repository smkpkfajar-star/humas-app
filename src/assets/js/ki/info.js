/* ==========================================================================
   Info Kunjungan Industri — window.KIInfo
   Satu info per tahun ajaran (08-ki-info.sql): admin menulis, siswa membaca.
   Juga bisa dimuat Node untuk uji (tests/unit/ki-info.test.js).
   ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KIInfo = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var KOLOM = [
    { k: 'tujuan', label: 'Tujuan', maks: 200 },
    { k: 'tanggal_berangkat', label: 'Berangkat', jenis: 'tanggal' },
    { k: 'tanggal_pulang', label: 'Pulang', jenis: 'tanggal' },
    { k: 'jam_kumpul', label: 'Jam berkumpul', jenis: 'jam' },
    { k: 'tempat_kumpul', label: 'Tempat berkumpul', maks: 200 },
    { k: 'barang_bawaan', label: 'Barang bawaan', maks: 2000 },
    { k: 'pengumuman', label: 'Pengumuman', maks: 2000 }
  ];

  function isi(v) { return String(v == null ? '' : v).trim(); }

  /** Semua boleh kosong. -> { ok, galat, nilai } */
  function validasi(isian) {
    var x = isian || {}, galat = {}, nilai = {};
    KOLOM.forEach(function (f) {
      var v = isi(x[f.k]);
      if (f.jenis === 'tanggal') {
        if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) galat[f.k] = 'Tanggal tidak dikenali.';
        nilai[f.k] = v || null;
        return;
      }
      if (f.jenis === 'jam') {
        v = v.replace(/^(\d{2}:\d{2}):\d{2}$/, '$1');
        if (v && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) galat[f.k] = 'Isi jam seperti 05:30.';
      } else if (v.length > f.maks) {
        galat[f.k] = 'Paling panjang ' + f.maks + ' karakter.';
      }
      nilai[f.k] = v;
    });
    if (nilai.tanggal_berangkat && nilai.tanggal_pulang && nilai.tanggal_pulang < nilai.tanggal_berangkat) {
      galat.tanggal_pulang = 'Tanggal pulang tidak boleh sebelum tanggal berangkat.';
    }
    return { ok: Object.keys(galat).length === 0, galat: galat, nilai: nilai };
  }

  function tanggalTampil(v) {
    var p = isi(v).split('-');
    if (p.length !== 3) return '';
    return new Date(+p[0], p[1] - 1, +p[2]).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }

  /** Pasangan [label, teks] untuk ditampilkan; kolom kosong dilewati. */
  function rincian(info) {
    if (!info) return [];
    return KOLOM.map(function (f) {
      var v = isi(info[f.k]);
      if (v && f.jenis === 'tanggal') v = tanggalTampil(v);
      if (v && f.jenis === 'jam') v = v.slice(0, 5).replace(':', '.') + ' WIB';
      return [f.label, v];
    }).filter(function (x) { return x[1]; });
  }

  function belumDipasang(e) { return !!e && ['PGRST205', '42P01'].indexOf(e.code) !== -1; }

  /** Info tahun ajaran aktif. -> { terpasang, info } */
  async function muat(klien) {
    var r = await klien.from('ki_info').select('*, tahun_ajaran!inner(aktif)').eq('tahun_ajaran.aktif', true).maybeSingle();
    if (belumDipasang(r.error)) return { terpasang: false, info: null };
    if (r.error) throw r.error;
    return { terpasang: true, info: r.data || null };
  }

  async function simpan(klien, nilai) {
    var t = await klien.from('tahun_ajaran').select('id').eq('aktif', true).maybeSingle();
    if (t.error) throw t.error;
    if (!t.data) {
      var e = new Error('Belum ada tahun ajaran aktif.');
      e.untukPengguna = true;
      throw e;
    }
    var r = await klien.from('ki_info').upsert(Object.assign({}, nilai, { tahun_ajaran_id: t.data.id }), { onConflict: 'tahun_ajaran_id' });
    if (r.error) throw r.error;
  }

  return { KOLOM: KOLOM, validasi: validasi, tanggalTampil: tanggalTampil, rincian: rincian, muat: muat, simpan: simpan };
});
