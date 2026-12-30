/* ==========================================================================
   Laporan Kunjungan Industri dan tempat kunjungan per jurusan — window.KILaporan
   Siapa boleh apa dijaga database (13-ki-laporan.sql). Butuh: ki/data-diri.js.
   Juga bisa dimuat Node untuk uji (tests/unit/ki-laporan.test.js).
   ========================================================================== */
(function (root, factory) {
  var K = typeof module !== 'undefined' && module.exports ? require('./data-diri.js') : root.KIData;
  var api = factory(root, K);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KILaporan = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root, K) {
  'use strict';

  var PER_TEMPAT = [
    ['profil', 'Profil singkat', 'Bergerak di bidang apa, sejak kapan, dan apa produk atau jasanya'],
    ['kegiatan', 'Kegiatan atau proses kerja yang diamati', 'Apa saja yang Anda lihat dan lakukan di sana'],
    ['pelajaran', 'Hal yang dipelajari', 'Pengetahuan baru dan kaitannya dengan jurusan Anda']
  ];
  var PENUTUP = [['kesimpulan', 'Kesimpulan', ''], ['saran', 'Saran', 'Untuk sekolah, tempat kunjungan, atau adik kelas']];
  var KUNCI = [1, 2].reduce(function (a, n) { return a.concat(PER_TEMPAT.map(function (f) { return f[0] + '_' + n; })); }, [])
    .concat(PENUTUP.map(function (f) { return f[0]; }));
  var STATUS = {
    belum: ['Belum mulai', 'netral'], draf: ['Draf', 'warn'], terkirim: ['Terkirim', 'info'],
    perbaikan: ['Perlu perbaikan', 'bahaya'], diterima: ['Diterima', 'ok']
  };
  var KOLOM_TEMPAT = [['nama', 'Nama tempat', 150], ['alamat', 'Alamat', 300], ['bidang', 'Bidang usaha', 200], ['tanggal', 'Tanggal kunjungan']];
  var MAKS_FOTO = 3, MAKS_TEKS = 4000, BUCKET = 'ki-laporan';

  function isi(v) { return String(v == null ? '' : v).trim(); }
  function bersih(isian) {
    var n = {};
    KUNCI.forEach(function (k) { n[k] = isi(isian && isian[k]); });
    return n;
  }
  /** Kunci isian yang masih kosong. */
  function kurang(nilai) { return KUNCI.filter(function (k) { return !isi(nilai && nilai[k]); }); }
  /** Selalu dua tempat, urut 1 lalu 2; yang belum diatur bernama ''. */
  function duaTempat(tempat) {
    return [1, 2].map(function (n) {
      return (tempat || []).filter(function (t) { return t.urutan === n; })[0] || { urutan: n, nama: '', alamat: '', bidang: '', tanggal: null };
    });
  }
  function tempatSiap(tempat) { return duaTempat(tempat).every(function (t) { return !!isi(t.nama); }); }
  function bisaDiubah(laporan) { return !laporan || laporan.status === 'draf' || laporan.status === 'perbaikan'; }
  function namaStatus(s) { return (STATUS[s] || STATUS.belum)[0]; }

  /** Jumlah siswa per status tiap kelas, ditutup baris Total. */
  function rekap(daftar) {
    var urutan = Object.keys(STATUS), per = {};
    (daftar || []).forEach(function (b) { (per[b.kelas] = per[b.kelas] || []).push(b); });
    var hitung = function (nama, d) {
      return [nama].concat(urutan.map(function (s) { return d.filter(function (b) { return b.status === s; }).length; }), [d.length]);
    };
    var baris = Object.keys(per).sort(function (a, b) { return a.localeCompare(b, 'id', { numeric: true }); }).map(function (k) { return hitung(k, per[k]); });
    return { judul: ['Kelas'].concat(urutan.map(namaStatus), ['Jumlah']), baris: baris.concat([hitung('Total', daftar || [])]) };
  }
  function saring(daftar, o) {
    var kata = isi(o.kata).toLowerCase();
    return (daftar || []).filter(function (b) {
      return (!o.kelas || b.kelas === o.kelas) && (!o.status || b.status === o.status)
        && (!kata || [b.nama, b.nis].some(function (v) { return isi(v).toLowerCase().indexOf(kata) !== -1; }));
    });
  }

  /* ---------- database ---------- */
  function hasil(r) { if (r.error) throw r.error; return r.data; }
  function belumDipasang(e) { return !!e && ['PGRST202', 'PGRST205', '42P01', '42703', '42883'].indexOf(e.code) !== -1; }
  function pesanGalat(e) {
    if (e && e.code === '55000') return 'Status laporan sudah berubah, jadi tindakan ini tidak bisa dilakukan. Muat ulang halaman.';
    return K.pesanGalat(e);
  }

  /** Tanpa muridId: laporan siswa yang sedang masuk; null bila bukan peserta KI. */
  async function lihat(klien, muridId) { return hasil(await klien.rpc('ki_laporan_lihat', { p_murid: muridId || null })); }
  async function simpan(klien, nilai, kirim) { hasil(await klien.rpc('ki_laporan_simpan', { p_isi: nilai, p_kirim: !!kirim })); }
  async function periksa(klien, muridId, status, catatan) { hasil(await klien.rpc('ki_laporan_periksa', { p_murid: muridId, p_status: status, p_catatan: catatan })); }
  async function daftar(klien) { return hasil(await klien.rpc('ki_laporan_daftar')) || []; }

  /** Pengaturan admin. -> { tahun, batas, jurusan: [{ nama, tempat: [t1, t2] }] } */
  async function muatTempat(klien) {
    var tahun = hasil(await klien.from('tahun_ajaran').select('id').eq('aktif', true).maybeSingle());
    if (!tahun) { var e = new Error('Belum ada tahun ajaran aktif.'); e.untukPengguna = true; throw e; }
    var tempat = hasil(await klien.from('ki_tempat').select('jurusan, urutan, nama, alamat, bidang, tanggal').eq('tahun_ajaran_id', tahun.id)) || [];
    var info = hasil(await klien.from('ki_info').select('batas_laporan').eq('tahun_ajaran_id', tahun.id).maybeSingle());
    var nama = (await K.kelasKI(klien)).map(function (k) { return k.jurusan; })
      .filter(function (j, i, a) { return j && a.indexOf(j) === i; }).sort();
    return {
      tahun: tahun.id, batas: (info && info.batas_laporan) || '',
      jurusan: nama.map(function (j) { return { nama: j, tempat: duaTempat(tempat.filter(function (t) { return t.jurusan === j; })) }; })
    };
  }
  async function simpanTempat(klien, tahun, jurusan, dua) {
    hasil(await klien.from('ki_tempat').upsert(dua.map(function (t, i) {
      return { tahun_ajaran_id: tahun, jurusan: jurusan, urutan: i + 1, nama: isi(t.nama), alamat: isi(t.alamat), bidang: isi(t.bidang), tanggal: t.tanggal || null };
    }), { onConflict: 'tahun_ajaran_id,jurusan,urutan' }));
  }
  async function simpanBatas(klien, tahun, batas) {
    hasil(await klien.from('ki_info').upsert({ tahun_ajaran_id: tahun, batas_laporan: batas || null }, { onConflict: 'tahun_ajaran_id' }));
  }

  /* ---------- foto (penyimpanan privat) ---------- */
  function folder(d, n) { return d.murid_id + '/' + d.tahun_ajaran_id + '/' + n; }
  /** Semua foto sebuah laporan. -> [{ tempat, alamat, blob }] */
  async function ambilFoto(klien, d) {
    var gudang = klien.storage.from(BUCKET);
    var per = await Promise.all([1, 2].map(async function (n) {
      var berkas = hasil(await gudang.list(folder(d, n), { sortBy: { column: 'name', order: 'asc' } })) || [];
      return Promise.all(berkas.map(async function (b) {
        var alamat = folder(d, n) + '/' + b.name;
        return { tempat: n, alamat: alamat, blob: hasil(await gudang.download(alamat)) };
      }));
    }));
    return per[0].concat(per[1]);
  }
  async function unggahFoto(klien, d, n, blob) {
    var alamat = folder(d, n) + '/' + Date.now() + '.jpg';
    hasil(await klien.storage.from(BUCKET).upload(alamat, blob, { contentType: 'image/jpeg' }));
    return { tempat: n, alamat: alamat, blob: blob };
  }
  async function hapusFoto(klien, alamat) {
    /* hapus yang ditolak RLS tidak menghasilkan galat, hanya daftar kosong */
    if (!(hasil(await klien.storage.from(BUCKET).remove([alamat])) || []).length) throw { code: '42501' };
  }
  /** Foto diperkecil di perangkat siswa (sisi terpanjang 1280 px, JPEG). */
  async function perkecil(berkas) {
    var gambar;
    try { gambar = await root.createImageBitmap(berkas); } catch (e) {
      var g = new Error('Foto tidak bisa dibaca. Pakai foto JPG atau PNG.');
      g.untukPengguna = true;
      throw g;
    }
    var skala = Math.min(1, 1280 / Math.max(gambar.width, gambar.height));
    var c = root.document.createElement('canvas');
    c.width = Math.round(gambar.width * skala);
    c.height = Math.round(gambar.height * skala);
    var x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(gambar, 0, 0, c.width, c.height);
    return new Promise(function (ok, gagal) {
      c.toBlob(function (b) { if (b) ok(b); else gagal(new Error('Foto gagal diproses.')); }, 'image/jpeg', 0.75);
    });
  }

  return {
    PER_TEMPAT: PER_TEMPAT, PENUTUP: PENUTUP, KUNCI: KUNCI, STATUS: STATUS, KOLOM_TEMPAT: KOLOM_TEMPAT, MAKS_FOTO: MAKS_FOTO, MAKS_TEKS: MAKS_TEKS,
    bersih: bersih, kurang: kurang, duaTempat: duaTempat, tempatSiap: tempatSiap, bisaDiubah: bisaDiubah, namaStatus: namaStatus,
    rekap: rekap, saring: saring, belumDipasang: belumDipasang, pesanGalat: pesanGalat,
    lihat: lihat, simpan: simpan, periksa: periksa, daftar: daftar, muatTempat: muatTempat, simpanTempat: simpanTempat, simpanBatas: simpanBatas,
    ambilFoto: ambilFoto, unggahFoto: unggahFoto, hapusFoto: hapusFoto, perkecil: perkecil
  };
});
