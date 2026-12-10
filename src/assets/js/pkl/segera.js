/* Halaman fitur "Segera hadir" di panel pembimbing: hanya memeriksa masuk dan memasang menu. */
(function () {
  'use strict';
  window.PKLAuth.wajibPeran(['guru', 'admin']).then(function (profil) {
    window.PKLKepala.pasang(profil);
  });
})();
