/* ==========================================================================
   Halaman masuk layanan PKL (/PKL/masuk/) — siswa & pembimbing, satu kolom ID.
   Peran dibaca dari database setelah masuk; tujuan: ?lanjut= (bila aman) atau
   halaman peran. Butuh: supabase-js, supabase-config.js, pkl-auth.js.
   ========================================================================== */
(function () {
  'use strict';

  var form = document.getElementById('form-masuk');
  var fId = document.getElementById('f-id');
  var fSandi = document.getElementById('f-sandi');
  var btn = document.getElementById('btn-masuk');
  var btnText = btn.querySelector('[data-text]');
  var formErr = document.getElementById('form-error');
  var param = new URLSearchParams(location.search);

  document.querySelectorAll('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });

  function tampilGalat(pesan) {
    formErr.textContent = pesan;
    formErr.hidden = !pesan;
  }

  function tujuan(peran) {
    return PKLAuth.tujuanAman(param.get('lanjut'), PKLAuth.tujuanPeran(peran));
  }

  /* ---------- Sudah masuk? Langsung ke tujuan ---------- */
  if (param.get('sesi') === 'habis') tampilGalat('Sesi berakhir, silakan masuk lagi.');
  PKLAuth.profil().then(function (p) { if (p) location.replace(tujuan(p.peran)); }).catch(function (err) {
    if (/belum dikonfigurasi/.test(err && err.message)) tampilGalat('Layanan masuk belum diaktifkan. Hubungi Humas.');
  });

  /* ---------- Tampilkan / sembunyikan kata sandi ---------- */
  var lihat = document.getElementById('btn-lihat');
  lihat.addEventListener('click', function () {
    var tampil = fSandi.type === 'password';
    fSandi.type = tampil ? 'text' : 'password';
    lihat.setAttribute('aria-pressed', String(tampil));
    lihat.setAttribute('aria-label', tampil ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
    fSandi.focus();
  });

  /* ---------- Peringatan Caps Lock ---------- */
  var caps = document.getElementById('caps-hint');
  function cekCaps(e) { if (e.getModifierState) caps.hidden = !e.getModifierState('CapsLock'); }
  fSandi.addEventListener('keydown', cekCaps);
  fSandi.addEventListener('keyup', cekCaps);
  fSandi.addEventListener('blur', function () { caps.hidden = true; });

  /* ---------- Lupa kata sandi ---------- */
  var lupa = document.getElementById('btn-lupa');
  var lupaInfo = document.getElementById('lupa-info');
  lupa.addEventListener('click', function () {
    lupaInfo.hidden = !lupaInfo.hidden;
    lupa.setAttribute('aria-expanded', String(!lupaInfo.hidden));
  });

  /* ---------- Validasi ---------- */
  function tampilError(input, pesan) {
    var el = document.getElementById(input.getAttribute('aria-describedby'));
    el.textContent = pesan;
    el.hidden = !pesan;
    input.setAttribute('aria-invalid', pesan ? 'true' : 'false');
    input.closest('.field').classList.toggle('is-invalid', !!pesan);
  }
  [fId, fSandi].forEach(function (i) {
    i.addEventListener('input', function () { tampilError(i, ''); tampilGalat(''); });
  });

  function sibuk(ya) {
    btn.disabled = ya;
    btn.classList.toggle('is-loading', ya);
    btnText.textContent = ya ? 'Memeriksa…' : 'Masuk';
  }

  /* ---------- Pop up berhasil masuk (sama dengan layanan KI & Tracer) ---------- */
  var JEDA_LANJUT = 2200;
  var kurangiGerak = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function popupBerhasil(profil) {
    var tujuanAkhir = tujuan(profil.peran);
    var sudah = false;
    function lanjut() {
      if (sudah) return;
      sudah = true;
      location.replace(tujuanAkhir);
    }

    var el = document.createElement('div');
    el.className = 'sukses';
    el.innerHTML =
      '<div class="sukses__card" role="alertdialog" aria-modal="true" aria-labelledby="sukses-judul" aria-describedby="sukses-teks">' +
        '<div class="sukses__ikon" aria-hidden="true">' +
          '<span class="sukses__cincin"></span>' +
          '<span class="sukses__percik">' + new Array(9).join('<i></i>') + '</span>' +
          '<svg viewBox="0 0 52 52"><circle class="sukses__lingkar" cx="26" cy="26" r="24"/><path class="sukses__centang" d="M15 27l7 7 15-16"/></svg>' +
        '</div>' +
        '<p class="sukses__judul" id="sukses-judul">Berhasil masuk!</p>' +
        '<p class="sukses__teks" id="sukses-teks">Halo, <strong></strong>. Mengarahkan ke Layanan PKL…</p>' +
        '<span class="sukses__peran"></span>' +
        '<div class="sukses__bar" aria-hidden="true"><span></span></div>' +
        '<button type="button" class="btn-primary sukses__btn">Lanjut sekarang' +
          '<svg class="btn-primary__arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M12 5l7 7-7 7"/></svg>' +
        '</button>' +
      '</div>';
    // Nama dari database dimasukkan sebagai teks, bukan HTML.
    el.querySelector('.sukses__teks strong').textContent = profil.nama || profil.nomor_induk || '';
    el.querySelector('.sukses__peran').textContent = profil.peran === 'siswa' ? 'Siswa' : profil.peran === 'admin' ? 'Super Admin' : 'Pembimbing';
    el.style.setProperty('--jeda', JEDA_LANJUT + 'ms');
    document.body.appendChild(el);

    var tombol = el.querySelector('.sukses__btn');
    tombol.addEventListener('click', lanjut);
    requestAnimationFrame(function () { el.classList.add('is-open'); tombol.focus({ preventScroll: true }); });
    setTimeout(lanjut, kurangiGerak ? 1500 : JEDA_LANJUT);
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var id = fId.value.trim();
    var sandi = fSandi.value;
    var salahId = id ? '' : 'Nama pengguna wajib diisi.';
    var salahSandi = sandi ? '' : 'Kata sandi wajib diisi.';
    tampilError(fId, salahId);
    tampilError(fSandi, salahSandi);
    if (salahId) { fId.focus(); return; }
    if (salahSandi) { fSandi.focus(); return; }

    tampilGalat('');
    sibuk(true);
    PKLAuth.masuk(id, sandi).then(function (profil) {
      popupBerhasil(profil);
    }).catch(function (err) {
      sibuk(false);
      tampilGalat(err && err.message ? err.message : 'Gagal masuk. Coba lagi.');
      fSandi.select();
    });
  });
})();
