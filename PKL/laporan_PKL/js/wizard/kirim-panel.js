/**
 * Panel Langkah 7: tombol "Kirim ke Pembimbing".
 * Hanya siswa yang sudah masuk (Supabase) yang bisa mengirim; alat laporan tetap
 * dipakai tanpa login. Mengirim: data laporan (JSON) + berkas Word. Foto tidak ikut.
 * Butuh: supabase-js, supabase-config.js, pkl-auth.js, pkl-data.js.
 */
(function (PKL) {
  'use strict';

  var LOGIN = '/PKL/masuk/?lanjut=' + encodeURIComponent('/PKL/laporan_PKL/');
  var ICON_OK = '<svg aria-hidden="true"><use href="#i-check"/></svg>';
  var ICON_ALERT = '<svg aria-hidden="true"><use href="#i-alert"/></svg>';
  var busy = false;

  function tombol() { return PKL.$('[data-action="kirim-pembimbing"]'); }
  function kotak() { return PKL.$('[data-kirim-status]'); }

  function status(jenis, pesan) {
    var box = kotak();
    if (!box) return;
    box.className = 'inline-status' + (jenis === 'ok' ? '' : ' inline-status--' + jenis);
    box.innerHTML = (jenis === 'ok' ? ICON_OK : ICON_ALERT) + '<span></span>';
    box.lastChild.textContent = pesan;
    box.hidden = false;
  }

  function sibuk(ya, label) {
    busy = ya;
    var b = tombol();
    b.disabled = ya;
    b.classList.toggle('is-loading', ya);
    b.setAttribute('aria-busy', ya ? 'true' : 'false');
    var teks = b.lastChild;
    if (!b.hasAttribute('data-label')) b.setAttribute('data-label', teks.textContent);
    teks.textContent = ya ? ' ' + (label || 'Memproses…') : b.getAttribute('data-label');
  }

  function kirim() {
    if (busy) return;
    kotak().hidden = true;
    if (!window.PKLAuth || !window.PKLData) {
      status('error', 'Fitur kirim hanya tersedia lewat alamat situs, bukan dari file yang dibuka langsung.');
      return;
    }
    PKL.state.flush(); // draf aman sebelum berpindah ke halaman masuk
    sibuk(true, 'Memeriksa akun…');

    var profil;
    return PKLAuth.profil().then(function (p) {
      profil = p;
      if (!p) { location.href = LOGIN; return new Promise(function () {}); }
      if (p.peran !== 'siswa') throw new Error('Hanya siswa yang dapat mengirim laporan ke pembimbing.');
      return PKLData.punyaPembimbing();
    }).then(function (ada) {
      if (!ada) throw new Error('Kamu belum terdaftar pada pembimbing. Hubungi Humas.');
      return PKL.docx.generate(function (label) { sibuk(true, label); });
    }).then(function (res) {
      sibuk(true, 'Mengirim…');
      return PKLData.kirimLaporan({ isi: PKL.state.toBackup().data, blob: res.blob });
    }).then(function () {
      status('ok', 'Laporan terkirim ke pembimbing. Foto belum ikut terkirim; pembimbing melihatnya di berkas Word.');
      PKL.toast('Laporan terkirim ke pembimbing.', { title: 'Berhasil dikirim', duration: 7000 });
      muatStatus();
    }).catch(function (err) {
      if (window.console && err) console.error(err);
      status('error', err && err.message ? err.message : 'Gagal mengirim laporan.');
    }).then(function () {
      sibuk(false);
      muatStatus();
    });
  }

  /** Setelah masuk: kunci tombol bila laporan sudah dikirim atau disetujui. */
  function muatStatus() {
    var b = tombol();
    if (!b || busy) return Promise.resolve();
    return PKLAuth.profil().then(function (p) {
      if (!p || p.peran !== 'siswa') return;
      return PKLData.statusLaporanSaya().then(function (st) {
        var kunci = st === 'dikirim' || st === 'disetujui';
        b.disabled = kunci;
        if (kunci) {
          status('ok', st === 'disetujui'
            ? 'Laporan sudah disetujui pembimbing.'
            : 'Laporan sudah dikirim dan sedang diperiksa pembimbing.');
        }
      });
    }).catch(function () { /* belum masuk atau layanan belum aktif: biarkan tombol aktif */ });
  }

  PKL.kirimPanel = {
    init: function () {
      document.addEventListener('click', function (e) {
        if (e.target.closest('[data-action="kirim-pembimbing"]')) kirim();
      });
      if (window.PKLAuth && window.PKLData) muatStatus();
    }
  };
  PKL.kirimPanel.init();
})(window.PKL);
