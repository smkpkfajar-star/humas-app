/* ==========================================================================
   Penyedia login untuk layanan KI (Supabase Auth) — window.KIAuth
   Memakai proyek Supabase yang SAMA dengan PKL (supabase-config.js), memakai tabel akun skema terpadu
   (satu akun @humas.local untuk semua layanan). Sesi KI disimpan terpisah dari sesi PKL.
   Dipasang ke buatAuth() lewat `penyedia` (lihat assets/js/auth.js):
     buatAuth({ kode: 'KI', dasar: '/KI/', penyedia: KIAuth.penyedia })
   Bagian murni (emailDariId) juga bisa dimuat Node untuk uji (tests/unit/ki-auth.test.js).
   Penjaga halaman hanya kenyamanan; pengaman sebenarnya adalah RLS (supabase/skema/).
   Butuh (di browser): supabase-js, supabase-config.js.
   ========================================================================== */
(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KIAuth = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var DOMAIN = '@humas.local';
  var KUNCI_SESI = 'ki-auth-token'; /* sengaja bukan "sb-*": tidak bentrok dengan sesi PKL */
  var PERAN = ['siswa', 'guru', 'admin'];
  var klienTunggal = null;
  var ingatDiPerangkat = false;

  /** NIS / NIP / nama pengguna → email semu untuk Supabase Auth. */
  function emailDariId(id) {
    var bersih = String(id == null ? '' : id).trim().toLowerCase().replace(/\s+/g, '-');
    if (!bersih) throw new Error('Akun wajib diisi');
    return bersih + DOMAIN;
  }

  function simpanan(nama) { try { return root[nama] || null; } catch (e) { return null; } }

  /* Sesi Supabase disimpan di sessionStorage (tanpa "ingat saya") atau localStorage (dengan). */
  var gudang = {
    getItem: function (k) {
      var s = simpanan('sessionStorage'), l = simpanan('localStorage');
      var v = s ? s.getItem(k) : null;
      return v !== null ? v : (l ? l.getItem(k) : null);
    },
    setItem: function (k, v) {
      var s = simpanan('sessionStorage'), l = simpanan('localStorage');
      var disesi = s && s.getItem(k) !== null;
      var dilokal = l && l.getItem(k) !== null;
      /* penyegaran token: tetap di tempat semula; login baru: sesuai pilihan "ingat saya" */
      var pakaiLokal = dilokal ? true : (disesi ? false : ingatDiPerangkat);
      var tujuan = pakaiLokal ? l : s;
      if (tujuan) tujuan.setItem(k, v);
    },
    removeItem: function (k) {
      ['sessionStorage', 'localStorage'].forEach(function (n) { var g = simpanan(n); if (g) g.removeItem(k); });
    }
  };

  function terkonfigurasi() {
    var cfg = root.PKL_SUPABASE; /* nama global historis; berisi URL + anon key proyek bersama */
    return !!(cfg && cfg.url && cfg.anonKey && root.supabase);
  }

  /* Guru yang diberi akses admin (10-ki-akses.sql) dihitung admin hanya bila permintaan data
     membawa penanda ini, dan penanda hanya dikirim dari panel admin. Tanpa hak, penanda tidak berarti apa-apa. */
  function diPanelAdmin() { return /^\/KI\/admin(\/|$)/i.test((root.location && root.location.pathname) || ''); }
  function ambil(url, opsi) {
    if (diPanelAdmin() && String((url && url.url) || url).indexOf('/rest/v1/') !== -1) {
      var kepala = new root.Headers((opsi && opsi.headers) || {});
      kepala.set('x-humas-panel', 'admin');
      opsi = Object.assign({}, opsi, { headers: kepala });
    }
    return root.fetch(url, opsi);
  }

  function klien() {
    if (klienTunggal) return klienTunggal;
    var cfg = root.PKL_SUPABASE;
    if (!terkonfigurasi()) throw new Error('Layanan masuk KI belum dikonfigurasi. Hubungi Humas.');
    klienTunggal = root.supabase.createClient(cfg.url, cfg.anonKey, {
      auth: { storage: gudang, storageKey: KUNCI_SESI },
      global: { fetch: ambil }
    });
    return klienTunggal;
  }

  function hapusSesiLokal() { gudang.removeItem(KUNCI_SESI); }

  /** Sinkron: apakah masih ada sesi Supabase tersimpan di browser ini (untuk penjaga halaman). */
  function adaSesi() { return gudang.getItem(KUNCI_SESI) !== null; }

  /** Sesi di browser ini SELALU dihapus, walau permintaan ke server gagal. */
  async function keluar() {
    try { await klien().auth.signOut(); } catch (e) { /* offline / belum dikonfigurasi */ }
    hapusSesiLokal();
  }

  async function masuk(data, ingat) {
    var c = klien();
    hapusSesiLokal();
    ingatDiPerangkat = !!ingat;
    var r = await c.auth.signInWithPassword({ email: emailDariId(data.id), password: data.sandi });
    if (r.error) {
      hapusSesiLokal();
      if (/banned/i.test(r.error.message || '')) throw new Error('Akun ini dinonaktifkan. Hubungi Humas.');
      throw new Error(r.error.status === 400 || r.error.status === 401 || /invalid/i.test(r.error.message)
        ? 'Akun atau kata sandi salah.'
        : 'Tidak bisa terhubung ke server. Periksa koneksi lalu coba lagi.');
    }
    var p = await c.from('akun').select('id, nama, peran, nomor_induk').eq('id', r.data.user.id).maybeSingle();
    var profil = p.data;
    var galat = null;
    if (p.error || !profil) galat = 'Akun belum terdaftar di sistem KI. Hubungi Humas.';
    else if (PERAN.indexOf(profil.peran) === -1) galat = 'Peran akun tidak dikenali. Hubungi Humas.';
    else if (profil.peran !== data.peran && profil.peran !== 'admin') galat = 'Ini bukan akun ' + data.peran + '. Gunakan halaman masuk ' + (profil.peran === 'guru' ? 'guru' : 'siswa') + '.';
    if (galat) { await keluar(); throw new Error(galat); }
    return { peran: profil.peran, id: data.id, nama: profil.nama || data.id };
  }

  /** Akun yang sedang masuk: { id, nama, peran, rangkap } atau null. peran = yang berlaku di halaman ini. */
  async function profil() {
    var c = klien();
    var s = await c.auth.getSession();
    var sesi = s && s.data && s.data.session;
    if (!sesi) return null;
    var r = await c.from('akun').select('id, nama, peran').eq('id', sesi.user.id).maybeSingle();
    if (r.error) throw r.error;
    if (!r.data || r.data.peran !== 'guru') return r.data;
    var a = await c.from('ki_akses_admin').select('akun_id').eq('akun_id', sesi.user.id).maybeSingle();
    if (a.error || !a.data) return r.data; /* termasuk bila 10-ki-akses.sql belum dipasang */
    return Object.assign({}, r.data, { rangkap: true, peran: diPanelAdmin() ? 'admin' : 'guru' });
  }

  return {
    emailDariId: emailDariId, adaSesi: adaSesi, masuk: masuk, keluar: keluar, klien: klien, profil: profil,
    penyedia: { masuk: masuk, keluar: keluar, adaSesi: adaSesi }
  };
});
