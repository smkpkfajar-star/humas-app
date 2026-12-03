/* Formulir Ganti Sandi di panel KI (siswa, guru, admin) — window.KISandi.
   Butuh: ki/auth.js, ki/data-diri.js. */
(function (root) {
  'use strict';
  var K = root.KIData;
  var $ = function (id) { return document.getElementById(id); };
  var BIDANG = ['lama', 'baru', 'ulang'];

  /** o: { berhasil: dipanggil setelah sandi terganti } */
  function pasang(o) {
    if (!$('form-sandi')) return;
    $('form-sandi').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var v = {};
      BIDANG.forEach(function (k) { v[k] = $('s-' + k).value; });
      var galat = K.validasiSandi(v.lama, v.baru, v.ulang);
      BIDANG.forEach(function (k) {
        $('es-' + k).textContent = galat[k] || '';
        $('es-' + k).hidden = !galat[k];
        $('s-' + k).setAttribute('aria-invalid', galat[k] ? 'true' : 'false');
      });
      $('s-galat').hidden = true;
      $('s-ok').hidden = true;
      if (Object.keys(galat).length) { $('s-' + Object.keys(galat)[0]).focus(); return; }
      var tombol = $('s-simpan');
      tombol.disabled = true;
      tombol.textContent = 'Mengganti…';
      Promise.resolve().then(function () { return K.gantiSandiSendiri(root.KIAuth.klien(), v.lama, v.baru); }).then(function () {
        BIDANG.forEach(function (k) { $('s-' + k).value = ''; });
        $('s-ok').textContent = 'Sandi berhasil diganti. Pakai sandi baru saat masuk berikutnya.';
        $('s-ok').hidden = false;
        if (o && o.berhasil) o.berhasil();
      }).catch(function (err) {
        $('s-galat').textContent = K.pesanGalat(err);
        $('s-galat').hidden = false;
      }).then(function () {
        tombol.disabled = false;
        tombol.textContent = 'Ganti sandi';
      });
    });
    $('s-lihat').addEventListener('change', function () {
      var jenis = $('s-lihat').checked ? 'text' : 'password';
      BIDANG.forEach(function (k) { $('s-' + k).type = jenis; });
    });
  }

  root.KISandi = { pasang: pasang };
})(window);
