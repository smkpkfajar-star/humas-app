/* ==========================================================================
   Sesi & peran untuk layanan PKL (Supabase Auth) — window.PKLAuth
   Bagian murni (emailDariId, tujuanAman, tujuanPeran) juga bisa dimuat Node
   untuk diuji (tests/unit/auth.test.js). Peran dibaca dari tabel `akun` (skema terpadu);
   penjaga di sini hanya kenyamanan, pengaman sebenarnya adalah RLS.
   Butuh (di browser): supabase-js, supabase-config.js.
   ========================================================================== */
(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PKLAuth = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var DOMAIN = '@humas.local';
  var HALAMAN_MASUK = '/PKL/masuk/';
  var klienTunggal = null;

  /** Nama pengguna (username) → email semu untuk Supabase Auth. */
  function emailDariId(id) {
    var bersih = String(id == null ? '' : id).trim().toLowerCase().replace(/\s+/g, '-');
    if (!bersih) throw new Error('Nama pengguna wajib diisi');
    return bersih + DOMAIN;
  }

  /** Hanya path di bawah /PKL/ yang boleh dituju; selain itu pakai `bawaan`. */
  function tujuanAman(url, bawaan) {
    var ok = typeof url === 'string' && url.indexOf('/PKL/') === 0 &&
      url.indexOf('\\') === -1 && !/[\u0000-\u001f]/.test(url);
    return ok ? url : bawaan;
  }

  /** Hanya guru (pembimbing/wali) dan admin yang boleh masuk (siswa belum punya akses). */
  function bolehMasuk(peran) {
    return peran === 'guru' || peran === 'admin';
  }

  function tujuanPeran(peran) {
    if (peran === 'siswa') return '/PKL/laporan_PKL/';
    return peran === 'admin' ? '/PKL/admin/' : '/PKL/pembimbing/';
  }

  /* ---------- Bagian yang butuh Supabase (hanya jalan di browser) ---------- */

  /* Guru yang diberi akses admin (10-ki-akses.sql) dihitung admin hanya bila permintaan data
     membawa penanda ini, dan penanda hanya dikirim dari superadmin PKL. */
  function diPanelAdmin() { return /^\/PKL\/admin(\/|$)/i.test((root.location && root.location.pathname) || ''); }
  function ambil(url, opsi) {
    if (diPanelAdmin() && String((url && url.url) || url).indexOf('/rest/v1/') !== -1) {
      var kepala = new root.Headers((opsi && opsi.headers) || {});
      kepala.set('x-humas-panel', 'admin');
      opsi = Object.assign({}, opsi, { headers: kepala });
    }
    return root.fetch(url, opsi);
  }
  /** Profil dengan peran yang berlaku di halaman ini. */
  function berlaku(p) { return p && p.rangkap && diPanelAdmin() ? Object.assign({}, p, { peran: 'admin' }) : p; }
  /** Menandai guru yang punya akses admin. Bila pemeriksaan gagal, hak tidak diberikan. */
  async function periksaAkses(c, p) {
    if (!p || p.peran !== 'guru') return p;
    var a = await c.from('ki_akses_admin').select('akun_id').eq('akun_id', p.id).maybeSingle();
    return Object.assign({}, p, { rangkap: !a.error && !!a.data });
  }

  function klien() {
    if (klienTunggal) return klienTunggal;
    var cfg = root.PKL_SUPABASE;
    if (!root.supabase || !cfg || !cfg.url || !cfg.anonKey) {
      throw new Error('Supabase belum dikonfigurasi');
    }
    klienTunggal = root.supabase.createClient(cfg.url, cfg.anonKey, { global: { fetch: ambil } });
    return klienTunggal;
  }

  /** Profil akun yang sedang masuk, atau null bila belum masuk / belum terdaftar. */
  async function profil() {
    var c = klien();
    var s = await c.auth.getSession();
    var sesi = s.data && s.data.session;
    if (!sesi) return null;
    /* profil jarang berubah: dipakai ulang dari cache sesi (30 menit) agar pindah halaman tidak menunggu jaringan */
    var cache = root.PKLCache;
    var hit = cache ? cache.baca(sesi.user.id, 'profil') : null;
    /* guru yang membuka superadmin selalu diperiksa ulang: aksesnya bisa baru diberikan atau dicabut */
    if (hit && hit.data && !(hit.data.peran === 'guru' && diPanelAdmin())) return berlaku(hit.data);
    var r = await c.from('akun').select('id, nama, peran, nomor_induk')
      .eq('id', sesi.user.id).maybeSingle();
    if (r.error) throw r.error;
    var p = await periksaAkses(c, r.data);
    if (cache && p) cache.tulis(sesi.user.id, 'profil', p);
    return berlaku(p);
  }

  async function masuk(id, sandi) {
    var c = klien();
    var r = await c.auth.signInWithPassword({ email: emailDariId(id), password: sandi });
    if (r.error) {
      throw new Error(r.error.status === 400 || r.error.status === 401 || /invalid/i.test(r.error.message)
        ? 'Nama pengguna atau kata sandi salah'
        : 'Tidak bisa terhubung ke server. Periksa koneksi lalu coba lagi.');
    }
    var p = await profil();
    if (!p) {
      await keluar();
      throw new Error('Akun belum terdaftar di sistem PKL. Hubungi Humas.');
    }
    if (!bolehMasuk(p.peran)) {
      await keluar();
      throw new Error('Akun siswa belum dapat masuk. Layanan ini untuk pembimbing.');
    }
    return p;
  }

  /**
   * Hapus sisa sesi Supabase di browser ini (kunci sb-<proyek>-auth-token dan turunannya).
   * Dipakai karena signOut() HANYA menghapus sesi lokal bila permintaan ke server berhasil
   * (atau gagal 401/403/404); bila jaringan gagal ia mengembalikan {error} dan sesi tetap ada.
   */
  function hapusSesiLokal() {
    if (root.PKLCache && root.PKLCache.hapusSemua) root.PKLCache.hapusSemua(); /* cache data milik akun ini jangan tertinggal */
    [root.localStorage, root.sessionStorage].forEach(function (gudang) {
      try {
        if (!gudang) return;
        var hapus = [];
        for (var i = 0; i < gudang.length; i++) {
          var k = gudang.key(i);
          if (k && /^(sb-.+-auth-token(-code-verifier|-user)?|pkl-cache:.+)$/.test(k)) hapus.push(k);
        }
        hapus.forEach(function (k) { gudang.removeItem(k); });
      } catch (e) { /* penyimpanan tidak tersedia: tidak ada yang bisa dihapus */ }
    });
  }

  /**
   * Keluar. Sesi di browser ini SELALU dihapus, walau permintaan ke server gagal (offline, jaringan
   * lambat). Mengembalikan true bila server juga berhasil mencabut sesinya.
   */
  async function keluar() {
    var galat = null;
    try {
      var r = await klien().auth.signOut();
      galat = (r && r.error) || null;
    } catch (e) { galat = e; }
    hapusSesiLokal();
    return !galat;
  }

  /**
   * Penjaga halaman. Tanpa sesi → halaman masuk (dengan ?lanjut=); sesi dengan peran
   * lain → halaman peran itu sendiri. Dalam kedua kasus promise tidak pernah selesai.
   */
  async function wajibPeran(peran) {
    var boleh = [].concat(peran);
    /* Tombol Kembali setelah keluar memulihkan halaman dari cache browser (bfcache) tanpa menjalankan
       penjaga ini lagi; muat ulang agar penjaga berjalan dan mengarahkan ke halaman masuk. */
    if (typeof root.addEventListener === 'function') {
      root.addEventListener('pageshow', function (e) { if (e && e.persisted) root.location.reload(); });
    }
    var p = null;
    var habis = false;
    try { p = await profil(); } catch (e) { habis = true; }
    if (p && boleh.indexOf(p.peran) !== -1) return p;
    var sini = root.location.pathname + root.location.search;
    if (p) root.location.replace(tujuanPeran(p.peran));
    else root.location.replace(HALAMAN_MASUK + '?lanjut=' + encodeURIComponent(sini) + (habis ? '&sesi=habis' : ''));
    return new Promise(function () {});
  }

  return {
    emailDariId: emailDariId, tujuanAman: tujuanAman, tujuanPeran: tujuanPeran, bolehMasuk: bolehMasuk,
    klien: klien, profil: profil, masuk: masuk, keluar: keluar, hapusSesiLokal: hapusSesiLokal, wajibPeran: wajibPeran
  };
});
