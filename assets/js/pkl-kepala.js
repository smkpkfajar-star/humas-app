/* ==========================================================================
   Kepala halaman pembimbing PKL: isi chip pengguna & tombol Keluar.
   Pemakaian (setelah wajibPeran):  PKLKepala.pasang(profil)
   Butuh markup `.user-chip#user-chip` seperti di halaman layanan lain.
   Nama dimasukkan sebagai teks (bukan HTML).
   ========================================================================== */
(function () {
  'use strict';

  window.PKLKepala = {
    pasang: function (profil) {
      var chip = document.getElementById('user-chip');
      if (!chip) return;
      var nama = profil.nama || profil.nomor_induk || '—';
      chip.querySelector('[data-user-initial]').textContent = nama.trim().charAt(0).toUpperCase() || '?';
      chip.querySelector('[data-user-name]').textContent = nama;
      chip.querySelector('[data-user-role]').textContent = profil.peran === 'admin' ? 'Admin' : 'Pembimbing';
      chip.hidden = false;
      chip.querySelector('[data-action="keluar"]').addEventListener('click', function () {
        PKLAuth.keluar().catch(function () { /* tetap keluar di sisi browser */ }).then(function () {
          location.replace('/PKL/masuk/');
        });
      });
    }
  };
})();
