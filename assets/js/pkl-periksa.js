/* ==========================================================================
   Pemeriksaan laporan PKL oleh pembimbing (/PKL/pembimbing/laporan/?id=…).
   Hanya pembimbing/admin; yang bisa dibuka dibatasi RLS (laporan siswa lain =
   "tidak ditemukan"). Semua teks dari database masuk lewat textContent.
   Butuh: supabase-js, supabase-config.js, pkl-auth.js, pkl-data.js,
          pkl-isi.js, pkl-kepala.js
   ========================================================================== */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var id = new URLSearchParams(location.search).get('id');
  var STATUS = {
    draf: 'Belum dikirim', dikirim: 'Menunggu diperiksa', perlu_revisi: 'Perlu revisi', disetujui: 'Disetujui'
  };
  var KET = {
    draf: 'Siswa belum mengirim laporan ini.',
    dikirim: 'Periksa isi laporan, lalu minta revisi atau setujui.',
    perlu_revisi: 'Menunggu siswa memperbaiki dan mengirim ulang laporan.',
    disetujui: 'Laporan ini sudah disetujui.'
  };
  var data = null;

  function el(tag, kelas, teks) {
    var e = document.createElement(tag);
    if (kelas) e.className = kelas;
    if (teks != null) e.textContent = teks;
    return e;
  }
  function tanggal(iso, dgnJam) {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleString('id-ID', dgnJam
        ? { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }
        : { day: 'numeric', month: 'long', year: 'numeric' });
    } catch (e) { return ''; }
  }
  function galat(pesan) {
    if (pesan) $('memuat').hidden = true;
    $('galat').textContent = pesan || '';
    $('galat').hidden = !pesan;
  }
  function tampilError(pesan) {
    $('e-catatan').textContent = pesan;
    $('e-catatan').hidden = !pesan;
    $('f-catatan').setAttribute('aria-invalid', pesan ? 'true' : 'false');
  }
  function sibuk(tombol, ya, teks) {
    tombol.disabled = ya;
    tombol.classList.toggle('is-loading', ya);
    var t = tombol.querySelector('[data-text]');
    if (t) t.textContent = ya ? 'Memproses…' : teks;
  }

  function tidakAda() {
    $('memuat').hidden = true;
    $('isi-halaman').hidden = true;
    $('tidak-ada').hidden = false;
  }

  /* ---------- Tampilan ---------- */
  function renderIsi(isi) {
    var wadah = $('isi');
    wadah.textContent = '';
    var bagian = PKLIsi.susun(isi);
    if (!bagian.length) {
      wadah.appendChild(el('p', 'section-note', 'Belum ada isi yang tersimpan.'));
      return;
    }
    bagian.forEach(function (b) {
      var blok = el('div', 'isi-laporan__blok');
      blok.appendChild(el('h3', 'isi-laporan__label', b.label));
      if (b.kolom) {
        var gulir = el('div', 'isi-laporan__gulir');
        var tabel = el('table', 'isi-laporan__tabel');
        var kepala = el('tr');
        b.kolom.forEach(function (c) { kepala.appendChild(el('th', null, c.replace(/_/g, ' '))); });
        tabel.appendChild(el('thead')).appendChild(kepala);
        var badan = el('tbody');
        b.baris.forEach(function (r) {
          var tr = el('tr');
          r.forEach(function (sel) { tr.appendChild(el('td', null, sel)); });
          badan.appendChild(tr);
        });
        tabel.appendChild(badan);
        gulir.appendChild(tabel);
        blok.appendChild(gulir);
      } else {
        blok.appendChild(el('p', 'isi-laporan__teks', b.teks));
      }
      wadah.appendChild(blok);
    });
  }

  var halCatatan = 1;

  function renderRiwayat(catatan) {
    var daftar = $('riwayat');
    daftar.textContent = '';
    $('riwayat-kosong').hidden = catatan.length > 0;
    var pg = PKLHalaman.potong(catatan, halCatatan, 5);
    halCatatan = pg.info.halaman;
    PKLHalaman.pasang($('riwayat-halaman'), {
      total: pg.info.total, halaman: halCatatan, ukuran: 5, satuan: 'catatan',
      onGanti: function (h) { halCatatan = h; renderRiwayat(catatan); }
    });
    pg.baris.forEach(function (c) {
      var li = el('li');
      var d = el('div');
      d.appendChild(el('strong', null, tanggal(c.dibuat_pada, true)));
      d.appendChild(el('span', 'isi-laporan__teks', c.isi));
      li.appendChild(d);
      daftar.appendChild(li);
    });
  }

  function render() {
    var l = data.laporan;
    $('tidak-ada').hidden = true;
    $('memuat').hidden = true;
    $('isi-halaman').hidden = false;
    $('h-laporan').textContent = 'Laporan PKL — ' + (data.siswa ? data.siswa.nama : '');
    var st = $('status');
    st.textContent = STATUS[l.status] || l.status;
    st.className = 'tag' + (l.status === 'disetujui' ? ' tag--ok' : '');
    var info = data.siswa ? [data.siswa.nomor_induk, data.siswa.prodi].filter(Boolean).join(' · ') : '';
    if (l.dikirim_pada) info += (info ? ' · ' : '') + 'dikirim ' + tanggal(l.dikirim_pada);
    $('identitas').textContent = info;
    $('btn-unduh').disabled = !l.file_path;
    $('ket-keputusan').textContent = KET[l.status] || '';
    var bisa = l.status === 'dikirim';
    $('btn-revisi').disabled = !bisa;
    $('btn-setuju').disabled = !bisa;
    renderIsi(l.isi);
    renderRiwayat(data.catatan);
  }

  function muat() {
    return PKLData.ambilLaporan(id).then(function (hasil) {
      if (!hasil) return tidakAda();
      data = hasil;
      render();
    });
  }

  /* ---------- Aksi ---------- */
  function simpanCatatan() {
    var teks = $('f-catatan').value.trim();
    if (!teks) return Promise.resolve(false);
    return PKLData.tambahCatatan(id, teks).then(function () { $('f-catatan').value = ''; return true; });
  }
  function jalankan(tombol, teksAsli, kerja) {
    galat('');
    sibuk(tombol, true, teksAsli);
    return kerja().then(muat).catch(function (err) {
      galat(err && err.message ? err.message : 'Aksi gagal. Coba lagi.');
    }).then(function () { sibuk(tombol, false, teksAsli); if (data) render(); });
  }

  $('btn-unduh').addEventListener('click', function () {
    var tombol = $('btn-unduh');
    galat('');
    sibuk(tombol, true, 'Unduh laporan Word');
    PKLData.urlBerkas(data.laporan.file_path).then(function (url) { location.href = url; }).catch(function (err) {
      galat(err.message);
    }).then(function () { sibuk(tombol, false, 'Unduh laporan Word'); });
  });

  $('btn-catatan').addEventListener('click', function () {
    tampilError('');
    if (!$('f-catatan').value.trim()) { tampilError('Tulis catatan terlebih dahulu.'); $('f-catatan').focus(); return; }
    jalankan($('btn-catatan'), 'Simpan catatan', simpanCatatan);
  });

  $('btn-revisi').addEventListener('click', function () {
    tampilError('');
    if (!$('f-catatan').value.trim()) {
      tampilError('Tulis catatan agar siswa tahu bagian yang perlu diperbaiki.');
      $('f-catatan').focus();
      return;
    }
    jalankan($('btn-revisi'), 'Minta revisi', function () {
      return simpanCatatan().then(function () { return PKLData.ubahStatus(id, 'perlu_revisi'); });
    });
  });

  $('btn-setuju').addEventListener('click', function () {
    tampilError('');
    if (!window.confirm('Setujui laporan ini? Siswa tidak dapat mengirim ulang setelah disetujui.')) return;
    jalankan($('btn-setuju'), 'Setujui laporan', function () {
      return simpanCatatan().then(function () { return PKLData.ubahStatus(id, 'disetujui'); });
    });
  });

  /* ---------- Mulai ---------- */
  PKLAuth.wajibPeran(['pembimbing', 'admin']).then(function (profil) {
    PKLKepala.pasang(profil);
    if (!id) return tidakAda();
    return muat();
  }).catch(function (err) {
    if (/uuid|invalid input/i.test(err && err.message)) return tidakAda();
    galat('Laporan belum bisa dimuat. Periksa koneksi Anda lalu muat ulang halaman.');
  });
})();
