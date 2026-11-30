/* ==========================================================================
   Detail siswa & pencatatan kunjungan (/PKL/pembimbing/siswa/?id=…).
   Hanya pembimbing/admin; siswa yang bukan bimbingannya = "tidak ditemukan"
   (dijaga RLS). Semua teks dari database masuk lewat textContent.
   Butuh: supabase-js, supabase-config.js, pkl-auth.js, pkl-data.js,
          pkl-monitor.js, pkl-kepala.js
   ========================================================================== */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var id = new URLSearchParams(location.search).get('id');
  var data = null;        // { siswa, kunjungan }
  var sedangUbah = null;  // id kunjungan yang sedang diubah, atau null

  function el(tag, kelas, teks) {
    var e = document.createElement(tag);
    if (kelas) e.className = kelas;
    if (teks != null) e.textContent = teks;
    return e;
  }

  function hariIni() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function tanggal(iso) {
    if (!iso) return '';
    try { return new Date(iso + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return iso; }
  }
  function galat(pesan) { $('galat').textContent = pesan || ''; $('galat').hidden = !pesan; }
  function galatForm(pesan) { $('form-error').textContent = pesan || ''; $('form-error').hidden = !pesan; }
  function tampilError(kolom, pesan) {
    var e = $('e-' + kolom);
    if (!e) return;
    e.textContent = pesan || '';
    e.hidden = !pesan;
  }
  function tidakAda() {
    $('isi-halaman').hidden = true;
    $('tidak-ada').hidden = false;
  }

  /* ---------- Pilihan 1-4 dan kehadiran (satu sumber: PKLMonitor) ---------- */
  function bangunPilihan(wadahId, nama, opsi) {
    var w = $(wadahId);
    w.textContent = '';
    opsi.forEach(function (o) {
      var lab = el('label', 'seg__opt');
      var inp = el('input');
      inp.type = 'radio'; inp.name = nama; inp.value = String(o.nilai);
      lab.appendChild(inp);
      lab.appendChild(el('span', null, o.label));
      w.appendChild(lab);
    });
  }
  function skalaOpsi() {
    return [1, 2, 3, 4].map(function (n) { return { nilai: n, label: n + ' · ' + PKLMonitor.labelSkala(n) }; });
  }
  function nilaiRadio(nama) {
    var r = document.querySelector('input[name="' + nama + '"]:checked');
    return r ? r.value : '';
  }
  function setRadio(nama, nilai) {
    document.querySelectorAll('input[name="' + nama + '"]').forEach(function (r) { r.checked = String(nilai) === r.value; });
  }

  /* ---------- Tampilan ---------- */
  function blok(label, teks) {
    var b = el('div', 'isi-laporan__blok');
    b.appendChild(el('h3', 'isi-laporan__label', label));
    b.appendChild(el('p', 'isi-laporan__teks', teks || '—'));
    return b;
  }

  function renderSiswa() {
    var s = data.siswa;
    $('tidak-ada').hidden = true;
    $('isi-halaman').hidden = false;
    $('h-siswa').textContent = s.nama;
    $('identitas').textContent = [s.nis, s.kelas, s.prodi].filter(Boolean).join(' · ');

    var tempat = $('tempat');
    tempat.textContent = '';
    tempat.appendChild(blok('Tempat PKL', [s.tempat_nama, s.tempat_alamat].filter(Boolean).join(' — ')));
    tempat.appendChild(blok('Kontak dan pendamping lapangan', [s.tempat_kontak, s.tempat_pendamping].filter(Boolean).join(' · ')));
    var periode = s.periode_mulai || s.periode_selesai
      ? tanggal(s.periode_mulai) + ' s.d. ' + tanggal(s.periode_selesai) : '';
    tempat.appendChild(blok('Periode PKL', periode));

    var alasan = PKLMonitor.perluPerhatian(PKLMonitor.terbaru(data.kunjungan));
    $('tag-perhatian').hidden = !alasan.length;
    $('alasan').hidden = !alasan.length;
    $('alasan').textContent = alasan.join('. ') + '.';
  }

  function renderRiwayat() {
    var w = $('riwayat');
    w.textContent = '';
    $('riwayat-kosong').hidden = data.kunjungan.length > 0;
    data.kunjungan.forEach(function (k) {
      var b = el('div', 'isi-laporan__blok');
      b.appendChild(el('h3', 'isi-laporan__label', tanggal(k.tanggal) + ' · ' + PKLMonitor.labelKehadiran(k.kehadiran)));
      b.appendChild(el('p', 'isi-laporan__teks',
        'Sikap: ' + PKLMonitor.labelSkala(k.sikap) + ' · Kesesuaian tugas: ' + PKLMonitor.labelSkala(k.kesesuaian)));
      if (k.catatan) b.appendChild(el('p', 'isi-laporan__teks', 'Catatan: ' + k.catatan));
      if (k.tindak_lanjut) b.appendChild(el('p', 'isi-laporan__teks', 'Tindak lanjut: ' + k.tindak_lanjut));
      var ubah = el('button', 'link-btn', 'Ubah');
      ubah.type = 'button';
      ubah.addEventListener('click', function () { mulaiUbah(k); });
      b.appendChild(ubah);
      w.appendChild(b);
    });
  }

  /* ---------- Formulir ---------- */
  function setelSibuk(ya) {
    var b = $('btn-simpan');
    b.disabled = ya;
    b.classList.toggle('is-loading', ya);
    b.querySelector('[data-text]').textContent = ya ? 'Menyimpan…' : (sedangUbah ? 'Simpan perubahan' : 'Simpan kunjungan');
  }
  function kosongkanForm() {
    sedangUbah = null;
    $('form-kunjungan').reset();
    $('f-tanggal').value = hariIni();
    ['tanggal', 'kehadiran', 'sikap', 'kesesuaian', 'catatan', 'tindak'].forEach(function (k) { tampilError(k, ''); });
    galatForm('');
    $('btn-batal').hidden = true;
    $('h-form').textContent = 'Catat kunjungan';
    setelSibuk(false);
  }
  function mulaiUbah(k) {
    sedangUbah = k.id;
    $('f-tanggal').value = k.tanggal;
    setRadio('kehadiran', k.kehadiran);
    setRadio('sikap', k.sikap);
    setRadio('kesesuaian', k.kesesuaian);
    $('f-catatan').value = k.catatan || '';
    $('f-tindak').value = k.tindak_lanjut || '';
    $('btn-batal').hidden = false;
    $('h-form').textContent = 'Ubah kunjungan';
    setelSibuk(false);
    $('f-tanggal').scrollIntoView({ behavior: 'smooth', block: 'center' });
    $('f-tanggal').focus({ preventScroll: true });
  }

  function muat() {
    return PKLData.ambilSiswa(id).then(function (hasil) {
      if (!hasil) return tidakAda();
      data = hasil;
      renderSiswa();
      renderRiwayat();
    });
  }

  $('btn-batal').addEventListener('click', kosongkanForm);

  $('form-kunjungan').addEventListener('submit', function (e) {
    e.preventDefault();
    galatForm('');
    var hasil = PKLMonitor.validasiKunjungan({
      tanggal: $('f-tanggal').value,
      kehadiran: nilaiRadio('kehadiran'),
      sikap: nilaiRadio('sikap'),
      kesesuaian: nilaiRadio('kesesuaian'),
      catatan: $('f-catatan').value,
      tindak_lanjut: $('f-tindak').value
    }, hariIni());
    ['tanggal', 'kehadiran', 'sikap', 'kesesuaian', 'catatan'].forEach(function (k) { tampilError(k, hasil.galat[k]); });
    tampilError('tindak', hasil.galat.tindak_lanjut);
    if (!hasil.ok) {
      var pertama = ['tanggal', 'kehadiran', 'sikap', 'kesesuaian', 'catatan', 'tindak_lanjut'].filter(function (k) { return hasil.galat[k]; })[0];
      var sasaran = { tanggal: 'f-tanggal', kehadiran: 'g-kehadiran', sikap: 'g-sikap', kesesuaian: 'g-kesesuaian', catatan: 'f-catatan', tindak_lanjut: 'f-tindak' }[pertama];
      var f = $(sasaran);
      if (f) (f.querySelector('input') || f).focus();
      return;
    }
    setelSibuk(true);
    PKLData.simpanKunjungan(id, hasil.nilai, sedangUbah).then(muat).then(function () {
      kosongkanForm();
    }).catch(function (err) {
      setelSibuk(false);
      galatForm(err && err.message ? err.message : 'Kunjungan belum bisa disimpan.');
    });
  });

  /* ---------- Mulai ---------- */
  bangunPilihan('g-kehadiran', 'kehadiran', PKLMonitor.KEHADIRAN.map(function (k) { return { nilai: k.nilai, label: k.label }; }));
  bangunPilihan('g-sikap', 'sikap', skalaOpsi());
  bangunPilihan('g-kesesuaian', 'kesesuaian', skalaOpsi());
  $('f-tanggal').max = hariIni();
  $('f-tanggal').value = hariIni();

  PKLAuth.wajibPeran(['pembimbing', 'admin']).then(function (profil) {
    PKLKepala.pasang(profil);
    if (!id) return tidakAda();
    return muat();
  }).catch(function (err) {
    if (/uuid|invalid input/i.test(err && err.message)) return tidakAda();
    galat('Data siswa belum bisa dimuat. Periksa koneksi Anda lalu muat ulang halaman.');
  });
})();
