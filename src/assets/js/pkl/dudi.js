/* ==========================================================================
   Halaman publik DUDI (/PKL/dudi/?t=TOKEN): DUDI melengkapi data tempat PKL sendiri tanpa akun.
   Hanya memanggil dua fungsi database (dudi_ambil, dudi_isi) yang memeriksa tokennya.
   Semua teks lewat textContent / value (bukan HTML).
   Butuh: supabase-js, supabase-config.js, pkl/kontrol.js
   ========================================================================== */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  var KOLOM = ['alamat', 'kontak', 'pendamping', 'jabatan_pendamping', 'email', 'bidang_usaha', 'jam_kerja'];
  var token = new URLSearchParams(location.search).get('t') || '';
  var klien = null;
  var tempat = null;

  function tglIndo(iso) {
    var d = new Date(iso);
    return isNaN(d.getTime()) ? '' : d.getDate() + ' ' + BULAN[d.getMonth()] + ' ' + d.getFullYear();
  }

  function tampil(bagian) {
    $('memuat').hidden = true;
    ['tidak-berlaku', 'selesai', 'formulir'].forEach(function (id) { $(id).hidden = id !== bagian; });
  }

  function isiForm() {
    KOLOM.forEach(function (k) { $('f-' + k).value = tempat[k] || ''; });
    $('nama-tempat').textContent = tempat.nama;
    $('berlaku').textContent = tempat.kedaluwarsa ? 'Tautan ini berlaku sampai ' + tglIndo(tempat.kedaluwarsa) + '.' : '';
  }

  function galat(pesan) {
    $('galat').textContent = pesan || '';
    $('galat').hidden = !pesan;
  }

  function pesanServer(err) {
    var m = String((err && err.message) || '');
    if (/tidak berlaku|kedaluwarsa/i.test(m) || (err && err.code === 'P0002')) return null;
    if (/email/i.test(m)) return 'Alamat email tidak sah.';
    if (/terlalu panjang/i.test(m)) return 'Ada isian yang terlalu panjang.';
    return 'Data belum bisa dikirim. Periksa koneksi Anda lalu coba lagi.';
  }

  $('form-dudi').addEventListener('submit', function (e) {
    e.preventDefault();
    galat('');
    var input = {};
    KOLOM.forEach(function (k) { input[k] = $('f-' + k).value; });
    var v = PKLKontrol.validasiTempat(input);
    KOLOM.forEach(function (k) {
      var p = $('e-' + k);
      p.textContent = v.galat[k] || '';
      p.hidden = !v.galat[k];
    });
    if (!v.ok) return;
    var tombol = $('kirim');
    tombol.disabled = true;
    tombol.textContent = 'Mengirim…';
    klien.rpc('pkl_dudi_isi', {
      p_token: token, p_alamat: v.nilai.alamat, p_kontak: v.nilai.kontak, p_pendamping: v.nilai.pendamping,
      p_jabatan: v.nilai.jabatan_pendamping, p_email: v.nilai.email, p_bidang: v.nilai.bidang_usaha, p_jam: v.nilai.jam_kerja
    }).then(function (r) {
      if (r.error) throw r.error;
      KOLOM.forEach(function (k) { tempat[k] = v.nilai[k]; });
      $('selesai-nama').textContent = tempat.nama;
      tampil('selesai');
    }).catch(function (err) {
      var pesan = pesanServer(err);
      if (pesan === null) { tampil('tidak-berlaku'); return; }
      galat(pesan);
    }).then(function () {
      tombol.disabled = false;
      tombol.textContent = 'Kirim data';
    });
  });

  $('ubah-lagi').addEventListener('click', function () { isiForm(); tampil('formulir'); });

  if (!/^[A-Za-z0-9_-]{16,80}$/.test(token) || !window.supabase || !window.PKL_SUPABASE) {
    tampil('tidak-berlaku');
    return;
  }
  klien = window.supabase.createClient(window.PKL_SUPABASE.url, window.PKL_SUPABASE.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  klien.rpc('pkl_dudi_ambil', { p_token: token }).then(function (r) {
    if (r.error || !r.data) { tampil('tidak-berlaku'); return; }
    tempat = r.data;
    isiForm();
    tampil('formulir');
  }).catch(function () { tampil('tidak-berlaku'); });
})();
