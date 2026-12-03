/* Menu "Info KI" di /KI/admin/ : admin menulis info yang dibaca siswa. Butuh: ki/auth.js, ki/data-diri.js, ki/info.js. */
(function (root) {
  'use strict';
  var I = root.KIInfo;
  var $ = function (id) { return document.getElementById(id); };
  if (!$('form-info')) return; /* halaman guru memakai skrip yang sama daftar ujinya */

  function galat(teks) {
    $('info-galat').textContent = teks || '';
    $('info-galat').hidden = !teks;
  }

  function isiForm(info) {
    I.KOLOM.forEach(function (f) {
      var v = (info && info[f.k]) || '';
      $('i-' + f.k).value = f.jenis === 'jam' ? v.slice(0, 5) : v;
    });
  }

  function simpan(ev) {
    ev.preventDefault();
    var isian = {};
    I.KOLOM.forEach(function (f) { isian[f.k] = $('i-' + f.k).value; });
    var h = I.validasi(isian);
    I.KOLOM.forEach(function (f) {
      $('ei-' + f.k).textContent = h.galat[f.k] || '';
      $('ei-' + f.k).hidden = !h.galat[f.k];
      $('i-' + f.k).setAttribute('aria-invalid', h.galat[f.k] ? 'true' : 'false');
    });
    galat('');
    $('info-ok').hidden = true;
    if (!h.ok) { $('i-' + Object.keys(h.galat)[0]).focus(); return; }
    var tombol = $('info-simpan');
    tombol.disabled = true;
    tombol.textContent = 'Menyimpan…';
    I.simpan(root.KIAuth.klien(), h.nilai).then(function () {
      isiForm(h.nilai);
      $('info-ok').textContent = 'Info KI disimpan. Siswa melihatnya saat membuka atau memuat ulang aplikasi.';
      $('info-ok').hidden = false;
    }).catch(function (err) {
      galat(root.KIData.pesanGalat(err));
    }).then(function () {
      tombol.disabled = false;
      tombol.textContent = 'Simpan info';
    });
  }

  async function mulai() {
    /* tombol baru hidup setelah isi lama termuat, supaya info tersimpan tidak tertimpa kosong */
    try {
      var h = await I.muat(root.KIAuth.klien());
      if (!h.terpasang) { galat('Info KI belum bisa disimpan: jalankan dulu 08-ki-info.sql di Supabase.'); return; }
      isiForm(h.info);
      $('info-simpan').disabled = false;
    } catch (e) {
      galat('Info KI gagal dimuat. Muat ulang halaman. ' + root.KIData.pesanGalat(e));
    }
  }

  $('form-info').addEventListener('submit', simpan);
  mulai();
})(window);
