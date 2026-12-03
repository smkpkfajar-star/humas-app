/* Halaman /KI/siswa/ : siswa peserta KI mengisi data dirinya. Butuh: ki/auth.js, ki/data-diri.js, ki/info.js. */
(function (root) {
  'use strict';
  var K = root.KIData;
  var P = root.KIPanel;
  var $ = function (id) { return document.getElementById(id); };
  var pindah = root.KIPindah || function (url) { root.location.replace(url); };
  var murid = null, kelas = '', tersimpan = null, infoKI = null;

  function el(tag, teks) { var e = document.createElement(tag); e.textContent = teks; return e; }
  function rincian(id, pasangan) {
    var dl = $(id);
    dl.textContent = '';
    pasangan.forEach(function (x) { dl.appendChild(el('dt', x[0])); dl.appendChild(el('dd', x[1] || '—')); });
  }
  function gambarRingkas() {
    var status = K.lengkap(tersimpan) ? 'Lengkap' : 'Belum lengkap';
    var jadwal = root.KIInfo.rincian(infoKI).filter(function (x) { return x[0] === 'Tujuan' || x[0] === 'Berangkat'; });
    rincian('info', [['Nama', murid.nama], ['Kelas', kelas], ['Data diri', status]].concat(jadwal));
    rincian('kartu-isi', [['Nama', murid.nama], ['Kelas', kelas]].concat(K.KOLOM.map(function (f) {
      var v = tersimpan && tersimpan[f.k];
      return [f.label, f.jenis === 'nomor' ? K.nomorTampil(v) : v];
    })));
  }

  /** Info KI dimuat tersendiri: bila gagal, pengisian data diri tetap jalan. */
  async function muatInfo() {
    var ket = $('info-ket');
    try {
      infoKI = (await root.KIInfo.muat(root.KIAuth.klien())).info;
      var isi = root.KIInfo.rincian(infoKI);
      if (!isi.length) { ket.textContent = 'Info KI belum diisi Humas. Cek lagi nanti.'; return; }
      rincian('info-ki', isi);
      ket.textContent = infoKI.diperbarui_pada ? 'Diperbarui ' + K.waktuTampil(infoKI.diperbarui_pada) + '.' : '';
      gambarRingkas();
    } catch (e) {
      ket.textContent = 'Info KI gagal dimuat. Periksa koneksi lalu muat ulang halaman.';
    }
  }

  function pesan(teks) {
    var p = $('pesan');
    p.textContent = teks;
    p.hidden = false;
    $('form-data').hidden = true;
    $('isi').hidden = true;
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

  /** Pop up persetujuan sebelum data disimpan. -> Promise<boolean>; Esc berarti tidak setuju. */
  function mintaSetuju() {
    return new Promise(function (selesai) {
      var d = document.createElement('dialog');
      d.className = 'dlg kp-setuju';
      d.setAttribute('aria-labelledby', 'setuju-judul');
      var judul = el('h2', 'Persetujuan penggunaan data');
      judul.className = 'dlg__judul';
      judul.id = 'setuju-judul';
      var teks = el('p', 'Data ini akan digunakan sebagaimana perlunya untuk kelancaran Kunjungan Industri (KI). Data hanya terlihat oleh Anda, wali kelas, dan admin Humas.');
      var tanya = el('p', 'Apakah Anda setuju?');
      var kaki = el('div', '');
      kaki.className = 'kp-setuju__aksi';
      var jawaban = false;
      [['Tidak setuju', false, 'tombol'], ['Setuju', true, 'tombol tombol--utama']].forEach(function (x) {
        var b = el('button', x[0]);
        b.type = 'button';
        b.className = x[2];
        b.addEventListener('click', function () { jawaban = x[1]; d.close(); });
        kaki.appendChild(b);
      });
      [judul, teks, tanya, kaki].forEach(function (n) { d.appendChild(n); });
      d.addEventListener('close', function () { d.remove(); selesai(jawaban); });
      document.body.appendChild(d);
      d.showModal();
    });
  }

  var JEDA_BERHASIL = 1200; /* cukup untuk membaca "berhasil" sebelum pindah */

  /** Pop up proses: tidak bisa ditutup selagi menyimpan. */
  function popupProses() {
    var d = document.createElement('dialog');
    d.className = 'dlg kp-proses';
    d.setAttribute('aria-label', 'Menyimpan data diri');
    var putar = el('span', '');
    putar.className = 'spinner';
    putar.setAttribute('aria-hidden', 'true');
    var teks = el('p', 'Menyimpan data…');
    teks.setAttribute('role', 'status');
    d.appendChild(putar);
    d.appendChild(teks);
    d.addEventListener('cancel', function (e) { e.preventDefault(); });
    document.body.appendChild(d);
    d.showModal();
    return {
      berhasil: function () {
        d.classList.add('kp-proses--ok');
        putar.textContent = '✓';
        teks.textContent = 'Data berhasil disimpan. Membuka Kartu Saya…';
      },
      tutup: function () { if (d.open) d.close(); d.remove(); }
    };
  }

  function simpan(ev) {
    ev.preventDefault();
    var isian = {};
    K.KOLOM.forEach(function (f) { isian[f.k] = $('f-' + f.k).value; });
    var h = K.validasi(isian);
    tampilGalatKolom(h.galat);
    $('galat').hidden = true;
    if (!h.ok) { $('f-' + Object.keys(h.galat)[0]).focus(); return; }
    mintaSetuju().then(function (setuju) {
      if (setuju) { kirimData(h); return; }
      $('galat').textContent = 'Data belum disimpan karena Anda belum menyetujui penggunaannya.';
      $('galat').hidden = false;
    });
  }

  function kirimData(h) {
    var tombol = $('simpan');
    tombol.disabled = true;
    tombol.textContent = 'Menyimpan…';
    var popup = popupProses();
    Promise.resolve().then(function () { return K.catatPersetujuan(root.KIAuth.klien()); })
      .then(function () { return K.simpan(root.KIAuth.klien(), murid.id, h.nilai); }).then(function () {
      K.KOLOM.forEach(function (f) { $('f-' + f.k).value = h.nilai[f.k]; });
      $('status').textContent = 'Lengkap · tersimpan';
      tersimpan = h.nilai;
      gambarRingkas();
      popup.berhasil();
      setTimeout(function () {
        popup.tutup();
        root.location.hash = '#kartu';
        if (root.scrollTo) root.scrollTo(0, 0);
      }, JEDA_BERHASIL);
    }).catch(function (err) {
      popup.tutup();
      $('galat').textContent = K.pesanGalat(err);
      $('galat').hidden = false;
    }).then(function () {
      tombol.disabled = false;
      tombol.textContent = 'Simpan';
    });
  }

  var BIDANG_SANDI = ['lama', 'baru', 'ulang'];
  function gantiSandi(ev) {
    ev.preventDefault();
    var v = {};
    BIDANG_SANDI.forEach(function (k) { v[k] = $('s-' + k).value; });
    var galat = K.validasiSandi(v.lama, v.baru, v.ulang);
    BIDANG_SANDI.forEach(function (k) {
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
      BIDANG_SANDI.forEach(function (k) { $('s-' + k).value = ''; });
      $('s-ok').textContent = 'Sandi berhasil diganti. Pakai sandi baru saat masuk berikutnya.';
      $('s-ok').hidden = false;
      if (!$('wajib-sandi').hidden) bukaKunci();
    }).catch(function (err) {
      $('s-galat').textContent = K.pesanGalat(err);
      $('s-galat').hidden = false;
    }).then(function () {
      tombol.disabled = false;
      tombol.textContent = 'Ganti sandi';
    });
  }

  /* ---------- sandi awal wajib diganti sebelum menu lain terbuka ---------- */
  function kunciSandi() {
    $('wajib-sandi').hidden = false;
    P.kunci('sandi');
  }
  function bukaKunci() {
    $('s-ok').textContent = 'Sandi berhasil diganti. Membuka Beranda…';
    setTimeout(function () {
      $('wajib-sandi').hidden = true;
      P.kunci(null);
      root.location.hash = '#beranda';
      if (root.scrollTo) root.scrollTo(0, 0);
      $('s-ok').hidden = true;
    }, JEDA_BERHASIL);
  }

  async function mulai() {
    try {
      var saya = await root.KIAuth.profil();
      if (!saya) { pesan('Sesi berakhir. Silakan keluar lalu masuk lagi.'); return; }
      if (saya.peran !== 'siswa') { pindah(K.beranda(saya.peran)); return; }
      if (await K.wajibGantiSandi(root.KIAuth.klien())) kunciSandi();
      var h = await K.muatSaya(root.KIAuth.klien());
      if (!h.peserta) { pesan('Anda belum terdaftar sebagai peserta Kunjungan Industri tahun ajaran ini. Hubungi wali kelas atau Humas.'); return; }
      murid = h.murid;
      tersimpan = h.data;
      kelas = await K.kelasSaya(root.KIAuth.klien(), murid.id);
      gambarRingkas();
      $('isi').hidden = false;
      K.KOLOM.forEach(function (f) { $('f-' + f.k).value = (h.data && h.data[f.k]) || ''; });
      tandaiStatus(h.data);
      $('form-data').hidden = false;
      await muatInfo();
    } catch (e) {
      pesan(K.pesanGalat(e));
    }
  }

  P.pasang('siswa', { nama: ((root.AUTH && root.AUTH.sesi()) || {}).nama, keluar: function () { if (root.AUTH) root.AUTH.keluar(); } });
  $('form-data').addEventListener('submit', simpan);
  $('form-sandi').addEventListener('submit', gantiSandi);
  $('s-lihat').addEventListener('change', function () {
    var jenis = $('s-lihat').checked ? 'text' : 'password';
    BIDANG_SANDI.forEach(function (k) { $('s-' + k).type = jenis; });
  });
  $('cetak-kartu').addEventListener('click', function () { root.print(); });
  mulai();
})(window);
