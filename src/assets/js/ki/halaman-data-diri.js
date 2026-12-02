/* Halaman /KI/siswa/ : siswa peserta KI mengisi data dirinya. Butuh: ki/auth.js, ki/data-diri.js. */
(function (root) {
  'use strict';
  var K = root.KIData;
  var $ = function (id) { return document.getElementById(id); };
  var pindah = root.KIPindah || function (url) { root.location.replace(url); };
  var murid = null;

  function pesan(teks) {
    var p = $('pesan');
    p.textContent = teks;
    p.hidden = false;
    $('form-data').hidden = true;
    $('status').textContent = '';
  }

  function tandaiStatus(data) { $('status').textContent = K.lengkap(data) ? 'Lengkap' : 'Belum lengkap'; }

  function tampilGalatKolom(galat) {
    K.KOLOM.forEach(function (f) {
      var e = $('e-' + f.k);
      e.textContent = galat[f.k] || '';
      e.hidden = !galat[f.k];
      $('f-' + f.k).setAttribute('aria-invalid', galat[f.k] ? 'true' : 'false');
    });
  }

  function simpan(ev) {
    ev.preventDefault();
    var isian = {};
    K.KOLOM.forEach(function (f) { isian[f.k] = $('f-' + f.k).value; });
    var h = K.validasi(isian);
    tampilGalatKolom(h.galat);
    $('galat').hidden = true;
    if (!h.ok) { $('f-' + Object.keys(h.galat)[0]).focus(); return; }
    var tombol = $('simpan');
    tombol.disabled = true;
    tombol.textContent = 'Menyimpan…';
    K.simpan(root.KIAuth.klien(), murid.id, h.nilai).then(function () {
      K.KOLOM.forEach(function (f) { $('f-' + f.k).value = h.nilai[f.k]; });
      $('status').textContent = 'Lengkap · tersimpan';
    }).catch(function (err) {
      $('galat').textContent = K.pesanGalat(err);
      $('galat').hidden = false;
    }).then(function () {
      tombol.disabled = false;
      tombol.textContent = 'Simpan';
    });
  }

  async function mulai() {
    try {
      var saya = await root.KIAuth.profil();
      if (!saya) { pesan('Sesi berakhir. Silakan keluar lalu masuk lagi.'); return; }
      if (saya.peran !== 'siswa') { pindah(K.beranda(saya.peran)); return; }
      var h = await K.muatSaya(root.KIAuth.klien());
      if (!h.peserta) { pesan('Anda belum terdaftar sebagai peserta Kunjungan Industri tahun ajaran ini. Hubungi wali kelas atau Humas.'); return; }
      murid = h.murid;
      K.KOLOM.forEach(function (f) { $('f-' + f.k).value = (h.data && h.data[f.k]) || ''; });
      tandaiStatus(h.data);
      $('form-data').hidden = false;
    } catch (e) {
      pesan(K.pesanGalat(e));
    }
  }

  if (root.AUTH) root.AUTH.pasangKartuPengguna({ siswa: 'Siswa', guru: 'Guru', admin: 'Admin' });
  $('form-data').addEventListener('submit', simpan);
  Array.prototype.forEach.call(document.querySelectorAll('[data-isi]'), function (b) {
    b.addEventListener('click', function () { $(b.getAttribute('data-isi')).value = 'Tidak ada'; });
  });
  mulai();
})(window);
