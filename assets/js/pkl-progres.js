/* ==========================================================================
   Progres PKL (/PKL/pembimbing/progres/) — window.PKLProgres
   Hanya tiga tahap kunjungan per murid: penerjunan, monitoring, penarikan. Hanya lihat.
   Pembimbing melihat murid bimbingannya; bila juga wali kelas (ditetapkan superadmin), juga murid
   di kelas yang ia walasi. Admin melihat semua. Pembatasan dijaga fungsi database progres_pkl().
   Bagian murni juga bisa dimuat Node untuk uji (tests/pkl-progres.test.js).
   Semua teks dari database masuk lewat textContent.
   Butuh (di browser): pkl-auth.js, pkl-data.js, pkl-saring.js, pkl-kepala.js
   ========================================================================== */
(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PKLProgres = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var S = root.PKLSaring || (typeof require === 'function' ? require('./pkl-saring.js') : null);
  var isi = S.isi;

  var TAHAP = [
    { nilai: 'belum', label: 'Belum diterjunkan' },
    { nilai: 'monitoring', label: 'Sedang monitoring' },
    { nilai: 'selesai', label: 'Sudah ditarik' }
  ];
  var LABEL_HUBUNGAN = { bimbingan: 'Pembimbing', walas: 'Wali kelas', 'bimbingan+walas': 'Pembimbing & wali kelas', semua: '' };
  var SCOPE = [
    { nilai: 'bimbingan', label: 'Murid bimbingan saya' },
    { nilai: 'walas', label: 'Murid kelas saya' }
  ];

  /** Tahap murid dari tiga jenis kunjungan: ditarik > monitoring (sudah diterjunkan atau sudah dimonitor) > belum. */
  function tahap(b) {
    if (b && b.penarikan_tgl) return 'selesai';
    if (b && (b.penerjunan_tgl || Number(b.monitoring_jumlah) > 0)) return 'monitoring';
    return 'belum';
  }

  function adaWalas(b) { return !!b && /walas/.test(String(b.hubungan || '')); }
  function adaBimbingan(b) { return !!b && /bimbingan/.test(String(b.hubungan || '')); }

  /**
   * Menyaring baris; semua syarat yang diisi harus cocok (DAN).
   * opsi: { kata, kelas, pembimbing (id), tahap, scope ('bimbingan' | 'walas') }.
   */
  function saring(daftar, opsi) {
    var o = opsi || {};
    return (daftar || []).filter(function (b) {
      if (o.kelas && isi(b.kelas) !== o.kelas) return false;
      if (o.pembimbing && b.pembimbing_id !== o.pembimbing) return false;
      if (o.tahap && tahap(b) !== o.tahap) return false;
      if (o.scope === 'bimbingan' && !adaBimbingan(b)) return false;
      if (o.scope === 'walas' && !adaWalas(b)) return false;
      return S.cocokKata(o.kata, [b.nama, b.kelas, b.pembimbing_nama, b.tempat_nama]);
    });
  }

  function adaSaring(opsi) {
    var o = opsi || {};
    return !!(isi(o.kata) || o.kelas || o.pembimbing || o.tahap || o.scope);
  }

  /** { belum, monitoring, selesai } untuk keterangan di atas tabel. */
  function hitungTahap(daftar) {
    var r = { belum: 0, monitoring: 0, selesai: 0 };
    (daftar || []).forEach(function (b) { r[tahap(b)]++; });
    return r;
  }

  /** Kelas yang diwalasi pengguna (dari baris yang hubungannya mengandung walas), urut alami. */
  function kelasWalas(daftar) {
    return S.opsiKelas((daftar || []).filter(adaWalas));
  }

  function labelHubungan(h) { return Object.prototype.hasOwnProperty.call(LABEL_HUBUNGAN, h) ? LABEL_HUBUNGAN[h] : ''; }

  /** "3 dari 8" + " · terakhir 10/12/2026" bila ada. */
  function ringkasMonitoring(b) {
    var n = Number(b && b.monitoring_jumlah) || 0;
    var maks = Number(b && b.monitoring_maks) || 0;
    var t = n + (maks ? ' dari ' + maks : '');
    return b && b.monitoring_terakhir ? t + ' · terakhir ' + S.tglId(b.monitoring_terakhir) : t;
  }

  var api = {
    TAHAP: TAHAP, SCOPE: SCOPE, tahap: tahap, saring: saring, adaSaring: adaSaring, hitungTahap: hitungTahap,
    kelasWalas: kelasWalas, labelHubungan: labelHubungan, ringkasMonitoring: ringkasMonitoring, adaWalas: adaWalas, adaBimbingan: adaBimbingan
  };
  if (typeof document === 'undefined') return api;

  /* ---------- Tampilan (hanya di browser) ---------- */
  var $ = function (id) { return document.getElementById(id); };
  var profilSaya = null;
  var baris = [];
  var tampilSebagai = false; /* kolom "Sebagai" hanya muncul bila pengguna wali kelas */

  function el(tag, kelas, teks) {
    var e = document.createElement(tag);
    if (kelas) e.className = kelas;
    if (teks != null) e.textContent = teks;
    return e;
  }
  function galat(pesan) {
    if (pesan) { $('memuat').hidden = true; $('petunjuk').textContent = ''; }
    $('galat').textContent = pesan || '';
    $('galat').hidden = !pesan;
  }

  function selTanggal(td, iso) {
    if (iso) td.appendChild(document.createTextNode(S.tglId(iso)));
    else td.appendChild(el('span', 'tabel__kosong', 'Belum'));
  }

  function syaratSaring() {
    return {
      kata: $('cari').value, kelas: $('f-kelas').value, tahap: $('f-tahap').value,
      scope: $('f-scope').value, pembimbing: $('f-pembimbing').value
    };
  }

  function gambar() {
    var syarat = syaratSaring();
    var daftar = saring(baris, syarat);
    var t = $('tabel-progres');
    t.textContent = '';
    t.appendChild(el('caption', 'sr-only', 'Progres penerjunan, monitoring, dan penarikan murid PKL'));
    var kolom = ['Nama', 'Kelas', 'Pembimbing', 'Tempat PKL'];
    if (tampilSebagai) kolom.push('Sebagai');
    kolom = kolom.concat(['Penerjunan', 'Monitoring', 'Penarikan']);
    var kepala = el('thead');
    var tr = el('tr');
    kolom.forEach(function (j, i) {
      var th = el('th', i === 0 ? 'tabel__tetap' : null, j);
      th.scope = 'col';
      tr.appendChild(th);
    });
    kepala.appendChild(tr);
    t.appendChild(kepala);

    var badan = el('tbody');
    daftar.forEach(function (b) {
      var r = el('tr');
      var tdNama = el('td', 'tabel__tetap');
      tdNama.appendChild(el('strong', null, b.nama));
      r.appendChild(tdNama);
      [b.kelas, b.pembimbing_nama, b.tempat_nama].forEach(function (v) {
        var td = el('td');
        td.appendChild(isi(v) ? document.createTextNode(String(v)) : el('span', 'tabel__kosong', '—'));
        r.appendChild(td);
      });
      if (tampilSebagai) r.appendChild(el('td', null, labelHubungan(b.hubungan)));
      var tdPen = el('td'); selTanggal(tdPen, b.penerjunan_tgl); r.appendChild(tdPen);
      var tdMon = el('td');
      if (Number(b.monitoring_jumlah) > 0) tdMon.appendChild(document.createTextNode(ringkasMonitoring(b)));
      else tdMon.appendChild(el('span', 'tabel__kosong', 'Belum' + (b.monitoring_maks ? ' (0 dari ' + b.monitoring_maks + ')' : '')));
      r.appendChild(tdMon);
      var tdTar = el('td'); selTanggal(tdTar, b.penarikan_tgl); r.appendChild(tdTar);
      badan.appendChild(r);
    });
    t.appendChild(badan);

    var h = hitungTahap(daftar);
    $('ringkas').textContent = 'Menampilkan ' + daftar.length + ' dari ' + baris.length + ' murid · ' +
      h.belum + ' belum diterjunkan · ' + h.monitoring + ' sedang monitoring · ' + h.selesai + ' sudah ditarik.';
    $('kosong').hidden = daftar.length > 0 || !baris.length;
    $('tabel-bungkus').hidden = daftar.length === 0;
    var aktif = S.hitungAktif(syarat);
    $('f-reset').disabled = aktif === 0;
    $('f-reset').textContent = aktif ? 'Atur ulang (' + aktif + ')' : 'Atur ulang';
  }

  function isiPilihan(select, daftar) {
    daftar.forEach(function (o) { var opt = el('option', null, o.label); opt.value = o.nilai; select.appendChild(opt); });
  }

  function siapkanSaring() {
    isiPilihan($('f-kelas'), S.opsiKelas(baris).map(function (k) { return { nilai: k, label: k }; }));
    isiPilihan($('f-tahap'), TAHAP);
    isiPilihan($('f-scope'), SCOPE);
    var pb = S.opsiPembimbing(baris);
    isiPilihan($('f-pembimbing'), pb.map(function (p) { return { nilai: p.id, label: p.nama }; }));
    $('f-scope-wadah').hidden = !(profilSaya.peran === 'pembimbing' && baris.some(adaWalas));
    $('f-pembimbing-wadah').hidden = pb.length < 2;
  }

  function aturUlang() {
    ['cari', 'f-kelas', 'f-tahap', 'f-scope', 'f-pembimbing'].forEach(function (id) { $(id).value = ''; });
    gambar();
    $('cari').focus();
  }

  function mulai(profil) {
    profilSaya = profil;
    return root.PKLData.progresPkl().then(function (data) {
      baris = data;
      tampilSebagai = profil.peran === 'pembimbing' && baris.some(adaWalas);
      var kelas = kelasWalas(baris);
      var teks;
      if (profil.peran === 'admin') teks = 'Anda masuk sebagai panitia: progres semua murid, hanya untuk dilihat. Wali kelas ditetapkan di menu Wali kelas.';
      else {
        teks = 'Progres penerjunan, monitoring, dan penarikan murid bimbingan Anda (hanya lihat).';
        if (kelas.length) teks += ' Sebagai wali kelas ' + kelas.join(', ') + ', Anda juga melihat murid di kelas itu.';
      }
      $('petunjuk').textContent = teks;
      $('memuat').hidden = true;
      $('isi-halaman').hidden = false;
      if (!baris.length) {
        $('kosong-awal').hidden = false;
        $('saring-area').hidden = true;
        $('ringkas').hidden = true;
        $('tabel-bungkus').hidden = true;
        return;
      }
      siapkanSaring();
      gambar();
    });
  }

  $('cari').addEventListener('input', gambar);
  ['f-kelas', 'f-tahap', 'f-scope', 'f-pembimbing'].forEach(function (id) { $(id).addEventListener('change', gambar); });
  $('f-reset').addEventListener('click', aturUlang);

  root.PKLAuth.wajibPeran(['pembimbing', 'admin']).then(function (profil) {
    root.PKLKepala.pasang(profil);
    return mulai(profil);
  }).catch(function (err) {
    galat(err && /migrasi-walas/.test(err.message) ? err.message : 'Progres belum bisa dimuat. Periksa koneksi Anda lalu muat ulang halaman.');
  });

  return api;
});
