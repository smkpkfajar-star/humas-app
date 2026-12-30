/* ==========================================================================
   Data diri siswa peserta KI — window.KIData
   Aturan isian, penyaringan, rekap, unduhan, dan akses database (RLS menjadi
   pengaman sebenarnya). Isi data diri tidak disimpan di cache browser atau URL.
   Juga bisa dimuat Node untuk uji (tests/unit/ki-data-diri.test.js).
   ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KIData = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var UKURAN = ['S', 'M', 'L', 'XL', 'XXL', 'XXXL'];
  var KOLOM = [
    { k: 'no_wa', label: 'Nomor WA', jenis: 'nomor' },
    { k: 'ukuran_kaos', label: 'Ukuran kaos', jenis: 'ukuran' },
    { k: 'riwayat_penyakit', label: 'Riwayat penyakit', jenis: 'teks', maks: 500, kesehatan: true },
    { k: 'alergi_makanan', label: 'Alergi', jenis: 'teks', maks: 500, kesehatan: true },
    { k: 'obat_khusus', label: 'Obat khusus', jenis: 'teks', maks: 500, kesehatan: true },
    { k: 'nama_ortu', label: 'Nama orang tua/wali', jenis: 'teks', maks: 120 },
    { k: 'wa_ortu', label: 'Nomor WA orang tua/wali', jenis: 'nomor' }
  ];
  var POLA_NOMOR = /^\+?\d{9,15}$/;

  function isi(v) { return String(v == null ? '' : v).trim(); }

  /** Beranda tiap peran; peran tak dikenal -> halaman masuk. */
  function beranda(peran) {
    return { siswa: '/KI/siswa/', guru: '/KI/guru/', admin: '/KI/admin/' }[peran] || '/KI/masuk/';
  }

  function rapikanNomor(s) { return isi(s).replace(/[\s.\-()]/g, ''); }

  /** -> { ok, galat: {kolom: pesan}, nilai: {kolom: nilai rapi} } */
  function validasi(isian) {
    var galat = {}, nilai = {};
    KOLOM.forEach(function (f) {
      var v = f.jenis === 'nomor' ? rapikanNomor((isian || {})[f.k]) : isi((isian || {})[f.k]);
      if (!v && f.kesehatan) v = '-'; /* tidak ada: cukup dikosongkan */
      nilai[f.k] = v;
      if (!v) galat[f.k] = f.label + ' wajib diisi.';
      else if (f.jenis === 'nomor' && !POLA_NOMOR.test(v)) galat[f.k] = f.label + ' harus 9 sampai 15 angka, boleh diawali +.';
      else if (f.jenis === 'ukuran' && UKURAN.indexOf(v) === -1) galat[f.k] = 'Pilih ukuran kaos.';
      else if (f.maks && v.length > f.maks) galat[f.k] = f.label + ' maksimal ' + f.maks + ' huruf.';
    });
    return { ok: Object.keys(galat).length === 0, galat: galat, nilai: nilai };
  }

  function lengkap(baris) {
    return !!baris && KOLOM.every(function (f) { return !!isi(baris[f.k]); });
  }

  /** o: { kata, kelas, status: '' | 'lengkap' | 'belum' } */
  function saring(daftar, o) {
    var x = o || {}, kata = isi(x.kata).toLowerCase();
    return (daftar || []).filter(function (b) {
      if (x.kelas && b.kelas !== x.kelas) return false;
      if (x.status === 'lengkap' && !b.lengkap) return false;
      if (x.status === 'belum' && b.lengkap) return false;
      return !kata || [b.nama, b.nis, b.kelas].some(function (v) { return isi(v).toLowerCase().indexOf(kata) !== -1; });
    });
  }

  /** Jumlah kaos per ukuran dari siswa yang datanya lengkap. -> [[ukuran, jumlah]] */
  function rekapKaos(daftar) {
    return UKURAN.map(function (u) {
      return [u, (daftar || []).filter(function (b) { return b.lengkap && b.ukuran_kaos === u; }).length];
    });
  }

  /** Nomor dikelompokkan per 4 agar Excel tidak membacanya sebagai angka (nol di depan hilang). */
  function nomorTampil(v) {
    var n = rapikanNomor(v);
    if (!n) return '';
    var plus = n.charAt(0) === '+' ? '+' : '';
    return plus + n.slice(plus.length).replace(/(\d{4})(?=\d)/g, '$1 ');
  }

  function selCsv(v) {
    var t = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
    return '"' + t.replace(/"/g, '""') + '"';
  }

  /** Baris judul diikuti satu baris per siswa; dipakai unduhan CSV dan Excel. */
  function barisData(daftar) {
    var judul = ['Kelas', 'NIS', 'Nama', 'Status'].concat(KOLOM.map(function (f) { return f.label; }), ['Setuju pada']);
    var baris = (daftar || []).map(function (b) {
      return [b.kelas, b.nis, b.nama, b.lengkap ? 'Lengkap' : 'Belum lengkap'].concat(KOLOM.map(function (f) {
        return f.jenis === 'nomor' ? nomorTampil(b[f.k]) : b[f.k];
      }), [waktuTampil(b.disetujui_pada)]);
    });
    return [judul].concat(baris);
  }

  function csv(daftar) {
    return barisData(daftar).map(function (r) { return r.map(selCsv).join(','); }).join('\r\n');
  }

  /* ---------- database ---------- */
  function hasil(r) { if (r.error) throw r.error; return r.data; }

  /** Data murid milik akun yang sedang masuk. -> { murid, peserta, data } */
  async function muatSaya(klien) {
    var s = await klien.auth.getSession();
    var uid = s && s.data && s.data.session && s.data.session.user && s.data.session.user.id;
    if (!uid) throw new Error('Sesi berakhir, silakan masuk lagi.');
    var murid = hasil(await klien.from('murid').select('id, nama, nis').eq('akun_id', uid).maybeSingle());
    if (!murid) return { murid: null, peserta: false, data: null };
    var peserta = !!hasil(await klien.rpc('ki_peserta_aktif', { p_murid: murid.id }));
    if (!peserta) return { murid: murid, peserta: false, data: null };
    var data = hasil(await klien.from('ki_data_diri').select('*').eq('murid_id', murid.id).maybeSingle());
    return { murid: murid, peserta: true, data: data || null };
  }

  async function simpan(klien, muridId, nilai) {
    var baris = Object.assign({}, nilai, { murid_id: muridId });
    hasil(await klien.from('ki_data_diri').upsert(baris, { onConflict: 'murid_id' }));
  }

  async function daftarPeserta(klien) { return hasil(await klien.rpc('ki_daftar_peserta')) || []; }

  /** Kelas tahun ajaran aktif yang menjalankan program KI (untuk admin menetapkan wali). */
  async function kelasKI(klien) {
    var semua = hasil(await klien.from('kelas').select('id, nama, jurusan, wali_id, tahun_ajaran!inner(aktif), program_kelas(aktif, program(kode))').eq('tahun_ajaran.aktif', true).order('nama')) || [];
    return semua.filter(function (k) {
      return (k.program_kelas || []).some(function (p) { return p.aktif && p.program && p.program.kode === 'ki'; });
    });
  }
  /** Nama kelas tahun ajaran aktif milik seorang murid; '' bila tidak ada. */
  async function kelasSaya(klien, muridId) {
    var b = hasil(await klien.from('keanggotaan_kelas').select('kelas!inner(nama, tahun_ajaran!inner(aktif))')
      .eq('murid_id', muridId).eq('kelas.tahun_ajaran.aktif', true).maybeSingle());
    return (b && b.kelas && b.kelas.nama) || '';
  }
  var TANPA_KELAS = '-';
  /** Menempelkan nama kelas ke tiap akun; urut kelas lalu nama, akun tanpa kelas di akhir. */
  function gabungKelas(akun, anggota) {
    var kelas = {};
    (anggota || []).forEach(function (x) {
      if (x.murid && x.murid.akun_id && x.kelas) kelas[x.murid.akun_id] = x.kelas.nama;
    });
    return (akun || []).map(function (a) { return Object.assign({}, a, { kelas: kelas[a.id] || '' }); }).sort(function (a, b) {
      if (!a.kelas !== !b.kelas) return a.kelas ? -1 : 1;
      return a.kelas.localeCompare(b.kelas, 'id', { numeric: true }) || String(a.nama).localeCompare(String(b.nama), 'id');
    });
  }
  /** Guru berikut kelas yang diwalikannya (bisa lebih dari satu atau tidak ada); urut nama. */
  function gabungWali(akun, kelas) {
    return (akun || []).map(function (a) {
      var punya = (kelas || []).filter(function (k) { return k.wali_id === a.id; }).map(function (k) { return k.nama; });
      return Object.assign({}, a, { daftarKelas: punya, kelas: punya.join(', ') });
    }).sort(function (a, b) { return String(a.nama).localeCompare(String(b.nama), 'id'); });
  }
  async function akunGuru(klien) {
    var akun = hasil(await klien.from('akun').select('id, nama, nomor_induk').eq('peran', 'guru').order('nama')) || [];
    var kelas = hasil(await klien.from('kelas').select('nama, wali_id, tahun_ajaran!inner(aktif)').eq('tahun_ajaran.aktif', true).order('nama')) || [];
    return gabungWali(akun, kelas);
  }
  /** o: { kata, kelas: '' semua | TANPA_KELAS | nama kelas } */
  function saringAkun(daftar, o) {
    var x = o || {}, kata = isi(x.kata).toLowerCase();
    return (daftar || []).filter(function (a) {
      var punya = a.daftarKelas || (a.kelas ? [a.kelas] : []);
      if (x.status === 'aktif' && a.nonaktif) return false;
      if (x.status === 'nonaktif' && !a.nonaktif) return false;
      if (x.kelas && (x.kelas === TANPA_KELAS ? punya.length : punya.indexOf(x.kelas) === -1)) return false;
      return !kata || [a.nama, a.nomor_induk, a.kelas].some(function (v) { return isi(v).toLowerCase().indexOf(kata) !== -1; });
    });
  }
  /** Daftar yang sudah urut kelas -> [{ kelas, akun }] */
  function kelompokAkun(daftar) {
    var hasilnya = [], terakhir = null;
    (daftar || []).forEach(function (a) {
      var nama = a.kelas || 'Tanpa kelas';
      if (!terakhir || terakhir.kelas !== nama) { terakhir = { kelas: nama, akun: [] }; hasilnya.push(terakhir); }
      terakhir.akun.push(a);
    });
    return hasilnya;
  }
  async function akunAdmin(klien) { return hasil(await klien.from('akun').select('id, nama, nomor_induk').eq('peran', 'admin').order('nama')) || []; }
  /** Semua akun siswa berikut kelasnya di tahun ajaran aktif. */
  async function akunSiswa(klien) {
    var akun = hasil(await klien.from('akun').select('id, nama, nomor_induk').eq('peran', 'siswa').order('nama')) || [];
    var anggota = hasil(await klien.from('keanggotaan_kelas').select('murid(akun_id), kelas!inner(nama, tahun_ajaran!inner(aktif))').eq('kelas.tahun_ajaran.aktif', true)) || [];
    return gabungKelas(akun, anggota);
  }
  async function gantiSandi(klien, akunId, sandi) { hasil(await klien.rpc('app_akun_ganti_sandi', { p_id: akunId, p_sandi: sandi })); }
  /* ---- siswa/pengguna mengganti sandinya sendiri ---- */
  function validasiSandi(lama, baru, ulang) {
    var g = {};
    if (!lama) g.lama = 'Isi sandi yang sekarang.';
    if (String(baru || '').length < 8) g.baru = 'Sandi baru minimal 8 karakter.';
    else if (baru === lama) g.baru = 'Sandi baru harus berbeda dari sandi sekarang.';
    if (ulang !== baru) g.ulang = 'Ulangan sandi baru belum sama.';
    return g;
  }
  function galatPengguna(teks) { var e = new Error(teks); e.untukPengguna = true; return e; }
  /** Sandi sekarang diperiksa dulu, supaya sesi yang tertinggal terbuka tidak cukup untuk mengganti sandi. */
  async function gantiSandiSendiri(klien, lama, baru) {
    var s = await klien.auth.getSession();
    var sesi = s && s.data && s.data.session;
    if (!sesi) throw galatPengguna('Sesi berakhir. Silakan keluar lalu masuk lagi.');
    var db = await klien.rpc('ki_ganti_sandi', { p_lama: lama, p_baru: baru });
    if (!db.error) return;
    /* 42501: ki_ganti_sandi khusus siswa; guru dan admin lewat jalur di bawah */
    if (!belumDipasang(db.error) && db.error.code !== '42501') {
      if (db.error.code === '28P01') throw galatPengguna('Sandi sekarang salah.');
      if (db.error.code === '23514') throw galatPengguna('Sandi baru harus berbeda dari sandi sekarang dan minimal 8 karakter.');
      throw galatPengguna('Sandi belum berhasil diganti. Periksa koneksi lalu coba lagi.');
    }
    /* guru, admin, atau sebelum 07-ki-sandi.sql dipasang */
    var cek = await klien.auth.signInWithPassword({ email: sesi.user.email, password: lama });
    if (cek.error) {
      if (cek.error.status === 400 || /invalid/i.test(cek.error.message)) throw galatPengguna('Sandi sekarang salah.');
      throw galatPengguna('Sandi belum bisa diperiksa. Periksa koneksi lalu coba lagi.');
    }
    var r = await klien.auth.updateUser({ password: baru });
    if (r.error) throw galatPengguna('Sandi belum berhasil diganti. Coba sandi lain, atau ulangi beberapa saat lagi.');
  }

  /* ---- wajib ganti sandi awal (07-ki-sandi.sql) ---- */
  /** true bila sandi akun yang sedang masuk masih sandi awal. */
  async function wajibGantiSandi(klien) {
    var s = await klien.auth.getSession();
    var uid = s && s.data && s.data.session && s.data.session.user.id;
    var r = await klien.from('ki_wajib_sandi').select('akun_id').eq('akun_id', uid).maybeSingle();
    if (belumDipasang(r.error)) return false;
    return !!hasil(r);
  }
  /** Id akun siswa yang belum mengganti sandi; null bila belum dipasang. */
  async function daftarWajibSandi(klien) {
    var r = await klien.from('ki_wajib_sandi').select('akun_id');
    if (belumDipasang(r.error)) return null;
    return (hasil(r) || []).map(function (x) { return x.akun_id; });
  }

  /* ---- admin mengelola akun (09-ki-kelola.sql) ---- */
  /** Id akun yang dinonaktifkan; null bila belum dipasang. */
  async function daftarNonaktif(klien) {
    var r = await klien.from('ki_akun_nonaktif').select('akun_id');
    if (belumDipasang(r.error)) return null;
    return (hasil(r) || []).map(function (x) { return x.akun_id; });
  }
  async function ubahAkun(klien, id, nama, kelasId) { hasil(await klien.rpc('ki_akun_ubah', { p_akun: id, p_nama: nama, p_kelas: kelasId || null })); }
  async function aktifkanAkun(klien, id, aktif) { hasil(await klien.rpc('ki_akun_aktifkan', { p_akun: id, p_aktif: aktif })); }
  function pesanGalatUbah(e) {
    if (e && e.code === '23503') return 'Tidak bisa disimpan: siswa ini mungkin masih punya penempatan PKL atau data lain di kelas lamanya.';
    if (e && e.code === '23514') return 'Tidak bisa disimpan: periksa nama (1 sampai 120 karakter) dan kelas tujuan.';
    return pesanGalat(e);
  }

  /* ---- guru merangkap admin (10-ki-akses.sql) ---- */
  /** Id akun guru yang diberi akses admin; null bila belum dipasang. */
  async function daftarAksesAdmin(klien) {
    var r = await klien.from('ki_akses_admin').select('akun_id');
    if (belumDipasang(r.error)) return null;
    return (hasil(r) || []).map(function (x) { return x.akun_id; });
  }
  async function aturAksesAdmin(klien, id, beri) { hasil(await klien.rpc('ki_atur_akses_admin', { p_akun: id, p_beri: beri })); }
  function pesanGalatStatus(e) {
    if (e && e.code === '23514') return 'Tidak bisa disimpan: akun sendiri tidak bisa diubah, akun nonaktif harus diaktifkan dulu, dan harus tersisa paling sedikit satu admin aktif.';
    return pesanGalat(e);
  }

  /* ---- persetujuan (06-ki-akun.sql) ---- */
  function belumDipasang(e) { return !!e && ['PGRST202', 'PGRST205', '42P01', '42883'].indexOf(e.code) !== -1; }
  /** Dicatat dengan jam server. Selama SQL 06 belum dipasang, penyimpanan data tetap berjalan. */
  async function catatPersetujuan(klien) {
    var r = await klien.rpc('ki_setujui');
    if (r.error && !belumDipasang(r.error)) throw r.error;
  }
  /** [{ murid_id, disetujui_pada }]; null bila pencatatan belum dipasang. */
  async function daftarPersetujuan(klien) {
    var r = await klien.from('ki_persetujuan').select('murid_id, disetujui_pada');
    if (belumDipasang(r.error)) return null;
    return hasil(r) || [];
  }
  function waktuTampil(v) {
    return v ? new Date(v).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
  }

  /* ---- admin menambah akun ---- */
  var POLA_PENGGUNA = /^[a-z0-9][a-z0-9._-]{1,40}$/;
  function saranPengguna(nama) {
    return isi(nama).normalize('NFD').replace(/[\u0300-\u036f'’`]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '.').replace(/^\.+/, '').slice(0, 41).replace(/\.+$/, '');
  }
  /** isian: { peran, nama, pengguna, kelas, sandi } -> { ok, galat, nilai } */
  function validasiAkun(isian) {
    var x = isian || {}, g = {};
    var n = { peran: x.peran, nama: isi(x.nama), pengguna: isi(x.pengguna).toLowerCase(), kelas: x.kelas || '', sandi: String(x.sandi || '') };
    if (['siswa', 'guru', 'admin'].indexOf(n.peran) === -1) g.peran = 'Pilih siswa, guru, atau admin.';
    if (!n.nama) g.nama = 'Nama wajib diisi.';
    if (!POLA_PENGGUNA.test(n.pengguna)) g.pengguna = 'Nama pengguna 2 sampai 41 karakter: huruf kecil, angka, titik, garis bawah, atau strip.';
    if (n.peran === 'siswa' && !n.kelas) g.kelas = 'Pilih kelas.';
    if (n.sandi.length < 8) g.sandi = 'Sandi awal minimal 8 karakter.';
    return { ok: Object.keys(g).length === 0, galat: g, nilai: n };
  }
  async function tambahAkun(klien, n) {
    if (n.peran === 'siswa') hasil(await klien.rpc('ki_tambah_siswa', { p_nama: n.nama, p_pengguna: n.pengguna, p_sandi: n.sandi, p_kelas: n.kelas }));
    else hasil(await klien.rpc('app_akun_buat', { p_nomor_induk: n.pengguna, p_nama: n.nama, p_peran: n.peran, p_sandi: n.sandi }));
  }
  function pesanGalatAkun(e) {
    if (e && e.code === '23505') return 'Nama pengguna sudah dipakai. Ganti dengan yang lain.';
    return pesanGalat(e);
  }

  async function daftarGuru(klien) { return hasil(await klien.from('akun').select('id, nama').eq('peran', 'guru').order('nama')) || []; }
  async function setWali(klien, kelasId, guruId) {
    var baris = hasil(await klien.from('kelas').update({ wali_id: guruId || null }).eq('id', kelasId).select('id'));
    if (!baris || !baris.length) throw { code: '42501' };
  }

  function pesanGalat(e) {
    var m = String((e && e.message) || ''), kode = e && e.code;
    if (e && e.untukPengguna) return m;
    if (kode === 'PGRST202' || kode === 'PGRST205' || kode === '42P01' || /schema cache/i.test(m)) return 'Fitur belum dipasang di database. Hubungi Humas.';
    if (kode === '42501') return 'Anda tidak berhak mengubah data ini.';
    if (kode === '23514') return 'Isian tidak memenuhi aturan. Periksa kembali.';
    if (/Failed to fetch|NetworkError|network/i.test(m)) return 'Tidak bisa terhubung ke server. Periksa koneksi lalu coba lagi.';
    if (/Sesi berakhir|belum dikonfigurasi/i.test(m)) return m;
    return 'Data belum bisa diproses. Coba lagi.';
  }

  return {
    validasiSandi: validasiSandi, gantiSandiSendiri: gantiSandiSendiri,
    TANPA_KELAS: TANPA_KELAS, gabungWali: gabungWali, akunGuru: akunGuru, akunAdmin: akunAdmin, gabungKelas: gabungKelas, saringAkun: saringAkun,
    catatPersetujuan: catatPersetujuan, daftarPersetujuan: daftarPersetujuan, waktuTampil: waktuTampil,
    saranPengguna: saranPengguna, validasiAkun: validasiAkun, tambahAkun: tambahAkun, pesanGalatAkun: pesanGalatAkun,
    daftarNonaktif: daftarNonaktif, ubahAkun: ubahAkun, aktifkanAkun: aktifkanAkun, pesanGalatUbah: pesanGalatUbah, daftarAksesAdmin: daftarAksesAdmin, aturAksesAdmin: aturAksesAdmin, pesanGalatStatus: pesanGalatStatus,
    wajibGantiSandi: wajibGantiSandi, daftarWajibSandi: daftarWajibSandi, kelompokAkun: kelompokAkun, barisData: barisData,
    beranda: beranda, kelasSaya: kelasSaya, akunSiswa: akunSiswa, gantiSandi: gantiSandi, kelasKI: kelasKI, daftarGuru: daftarGuru, setWali: setWali,
    UKURAN: UKURAN, KOLOM: KOLOM, rapikanNomor: rapikanNomor, nomorTampil: nomorTampil, validasi: validasi, lengkap: lengkap,
    saring: saring, rekapKaos: rekapKaos, csv: csv, muatSaya: muatSaya, simpan: simpan, daftarPeserta: daftarPeserta, pesanGalat: pesanGalat
  };
});
