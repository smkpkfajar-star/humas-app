/* ==========================================================================
   Progres PKL (/PKL/pembimbing/progres/) — window.PKLProgres
   Hanya tiga tahap kunjungan per murid: penerjunan, monitoring, penarikan. Hanya lihat.
   Pembimbing melihat murid bimbingannya; bila juga wali kelas (ditetapkan superadmin), juga murid
   di kelas yang ia walasi. Admin melihat semua. Pembatasan dijaga fungsi database progres_pkl().
   Bagian murni juga bisa dimuat Node untuk uji (tests/pkl-progres.test.js).
   Semua teks dari database masuk lewat textContent.
   Butuh (di browser): pkl-auth.js, pkl-data.js, pkl-saring.js, pkl-walas.js, pkl-kepala.js
   ========================================================================== */
(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PKLProgres = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var S = root.PKLSaring || (typeof require === 'function' ? require('./pkl-saring.js') : null);
  var W = root.PKLWalas || (typeof require === 'function' ? require('./pkl-walas.js') : null);
  var isi = S.isi;

  /* Logika wali kelas dipakai bersama beranda (pkl-walas.js). */
  var TAHAP = W.TAHAP, SCOPE = W.SCOPE, tahap = W.tahap, adaWalas = W.adaWalas, adaBimbingan = W.adaBimbingan;
  var hitungTahap = W.hitungTahap, kelasWalas = W.kelasWalas, labelHubungan = W.labelHubungan;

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

  /** "3 dari 8" + " · terakhir 10/12/2026" bila ada. */
  function ringkasMonitoring(b) {
    var n = Number(b && b.monitoring_jumlah) || 0;
    var maks = Number(b && b.monitoring_maks) || 0;
    var t = n + (maks ? ' dari ' + maks : '');
    return b && b.monitoring_terakhir ? t + ' · terakhir ' + S.tglId(b.monitoring_terakhir) : t;
  }

  /**
   * Spesifikasi PDF untuk progres yang sedang tampil (baris sudah tersaring).
   * o: { sebagai ('walas'|'bimbingan'|''), kelasWali, pembimbing (nama), syarat (teks penyaring), jumlahSemua }.
   */
  function spesifikasiPdf(daftar, o) {
    var urut = (daftar || []).slice().sort(function (a, b) {
      return String(a.kelas || '').localeCompare(String(b.kelas || ''), 'id', { numeric: true }) || String(a.nama || '').localeCompare(String(b.nama || ''), 'id');
    });
    var h = hitungTahap(urut);
    var label = {};
    TAHAP.forEach(function (t) { label[t.nilai] = t.label; });
    var sebagaiId = o.sebagai === 'walas' ? 'progres-kelas' : (o.sebagai === 'bimbingan' ? 'progres-bimbingan' : 'progres-semua');
    var info = [];
    if (o.pembimbing) info.push('Pembimbing: ' + o.pembimbing);
    if (o.sebagai === 'walas' && o.kelasWali && o.kelasWali.length) info.push('Wali kelas: ' + o.kelasWali.join(', '));
    if (o.syarat) info.push('Penyaring: ' + o.syarat);
    info.push('Menampilkan ' + urut.length + ' dari ' + o.jumlahSemua + ' murid.');
    return {
      id: sebagaiId,
      judul: o.sebagai === 'walas' ? 'Progres PKL Kelas yang Diwalasi' : (o.sebagai === 'bimbingan' ? 'Progres PKL Murid Bimbingan' : 'Progres PKL Seluruh Murid'),
      subjudul: 'Penerjunan, monitoring, dan penarikan', info: info,
      kartu: [['Murid', urut.length], [label.belum, h.belum, h.belum > 0], [label.monitoring, h.monitoring], [label.selesai, h.selesai]],
      kepala: ['Nama', 'Kelas', 'Pembimbing', 'Tempat PKL', 'Penerjunan', 'Monitoring', 'Penarikan', 'Tahap'],
      baris: urut.map(function (b) {
        return [b.nama || '', b.kelas || '', b.pembimbing_nama || '', b.tempat_nama || '', b.penerjunan_tgl ? S.tglId(b.penerjunan_tgl) : 'Belum',
          Number(b.monitoring_jumlah) > 0 ? ringkasMonitoring(b) : 'Belum' + (b.monitoring_maks ? ' (0 dari ' + b.monitoring_maks + ')' : ''),
          b.penarikan_tgl ? S.tglId(b.penarikan_tgl) : 'Belum', label[tahap(b)]];
      }),
      rata: ['kiri', 'tengah', 'kiri', 'kiri', 'tengah', 'kiri', 'tengah', 'kiri'], lebar: [34], warna: { tahap: 7 },
      kosong: 'Tidak ada murid yang cocok dengan penyaring.'
    };
  }

  var api = {
    spesifikasiPdf: spesifikasiPdf,
    TAHAP: TAHAP, SCOPE: SCOPE, tahap: tahap, saring: saring, adaSaring: adaSaring, hitungTahap: hitungTahap,
    kelasWalas: kelasWalas, labelHubungan: labelHubungan, ringkasMonitoring: ringkasMonitoring, adaWalas: adaWalas, adaBimbingan: adaBimbingan
  };
  if (typeof document === 'undefined') return api;

  /* ---------- Tampilan (hanya di browser) ---------- */
  var $ = function (id) { return document.getElementById(id); };
  var param = new URLSearchParams(location.search);
  var sebagaiParam = param.get('sebagai') === 'walas' ? 'walas' : 'bimbingan';
  var kelasAwal = param.get('kelas'); /* dari tombol "Lihat progres kelas" di beranda; dipakai sekali */
  var profilSaya = null;
  var semuaBaris = [];   /* semua yang boleh dilihat (hasil fungsi database) */
  var kelasWali = [];    /* kelas yang diwalasi (penetapan superadmin) */
  var baris = [];        /* baris untuk tampilan yang sedang dibuka */
  var sebagai = '';      /* '' (admin), 'walas', atau 'bimbingan' */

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
    return { kata: $('cari').value, kelas: $('f-kelas').value, tahap: $('f-tahap').value, pembimbing: $('f-pembimbing').value };
  }

  function gambar() {
    var syarat = syaratSaring();
    var daftar = saring(baris, syarat);
    var t = $('tabel-progres');
    t.textContent = '';
    t.appendChild(el('caption', 'sr-only', 'Progres penerjunan, monitoring, dan penarikan murid PKL'));
    var kepala = el('thead');
    var tr = el('tr');
    ['Nama', 'Kelas', 'Pembimbing', 'Tempat PKL', 'Penerjunan', 'Monitoring', 'Penarikan'].forEach(function (j, i) {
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

  /** Mengisi ulang pilihan (selain "Semua …" di urutan pertama) dan mempertahankan pilihan yang masih ada. */
  function isiPilihan(select, daftar) {
    var lama = select.value;
    while (select.options.length > 1) select.remove(1);
    daftar.forEach(function (o) { var opt = el('option', null, o.label); opt.value = o.nilai; select.appendChild(opt); });
    if ([].some.call(select.options, function (o) { return o.value === lama; })) select.value = lama;
  }

  function siapkanSaring() {
    isiPilihan($('f-kelas'), S.opsiKelas(baris).map(function (k) { return { nilai: k, label: k }; }));
    isiPilihan($('f-tahap'), TAHAP);
    var pb = S.opsiPembimbing(baris);
    isiPilihan($('f-pembimbing'), pb.map(function (p) { return { nilai: p.id, label: p.nama }; }));
    $('f-pembimbing-wadah').hidden = pb.length < 2;
    if (kelasAwal) {
      var k = W.kelasDariUrl('?kelas=' + encodeURIComponent(kelasAwal), S.opsiKelas(baris));
      if (k) $('f-kelas').value = k;
      kelasAwal = null;
    }
  }

  function aturUlang() {
    ['cari', 'f-kelas', 'f-tahap', 'f-pembimbing'].forEach(function (id) { $(id).value = ''; });
    gambar();
    $('cari').focus();
  }

  function jamTeks(ms) {
    try { return new Date(ms).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; }
  }
  function tampilWaktu() {
    root.PKLData.waktuCache('progres').then(function (ms) { $('diperbarui').textContent = ms ? 'Diperbarui ' + jamTeks(ms) : ''; });
  }

  /** Data dimuat sekali per sesi (cache); segar = true hanya dari tombol "Muat ulang". */
  function muatData(segar) {
    var opsi = segar ? { segar: true } : undefined;
    var admin = profilSaya.peran === 'admin';
    return Promise.all([
      root.PKLData.progresPkl(opsi),
      admin ? Promise.resolve([]) : root.PKLData.kelasWalasSaya(opsi).catch(function () { return []; })
    ]).then(function (h) { semuaBaris = h[0]; kelasWali = h[1]; });
  }

  /** Dua tampilan terpisah bagi pembimbing: "Progres bimbingan" dan "Progres kelas" (wali kelas). Admin: semua murid. */
  function tentukanTampilan() {
    var admin = profilSaya.peran === 'admin';
    var wali = kelasWali.length > 0 || semuaBaris.some(adaWalas);
    sebagai = admin ? '' : (sebagaiParam === 'walas' && wali ? 'walas' : 'bimbingan');
    baris = W.barisSebagai(semuaBaris, sebagai);
    var kelas = kelasWali.length ? kelasWali : kelasWalas(semuaBaris);
    var judul, teks;
    if (admin) {
      judul = 'Progres PKL';
      teks = 'Anda masuk sebagai panitia: progres semua murid, hanya untuk dilihat. Wali kelas ditetapkan di menu Wali kelas.';
    } else if (sebagai === 'walas') {
      judul = 'Progres kelas';
      teks = 'Progres penerjunan, monitoring, dan penarikan murid di kelas yang Anda walasi: ' + kelas.join(', ') + ' (hanya lihat).';
    } else {
      judul = wali ? 'Progres bimbingan' : 'Progres PKL';
      teks = 'Progres penerjunan, monitoring, dan penarikan murid bimbingan Anda (hanya lihat).' + (wali ? ' Progres kelas yang Anda walasi ada di menu Wali kelas.' : '');
    }
    $('judul').textContent = judul;
    $('petunjuk').textContent = teks;
    try { document.title = judul + ' — Layanan PKL'; } catch (e) { /* abaikan */ }
    if (sebagai === 'walas') {
      $('kosong-awal-judul').textContent = 'Belum ada murid di kelas yang Anda walasi';
      $('kosong-awal-teks').textContent = 'Kelas: ' + kelas.join(', ') + '. Pastikan nama kelas sama dengan kelas pada data murid, atau hubungi Humas.';
    }
  }

  function tampilkan() {
    tentukanTampilan();
    $('memuat').hidden = true;
    $('isi-halaman').hidden = false;
    var ada = baris.length > 0;
    $('pdf-halaman').hidden = !ada;
    $('kosong-awal').hidden = ada;
    $('saring-area').hidden = !ada;
    $('ringkas').hidden = !ada;
    if (!ada) { $('tabel-bungkus').hidden = true; $('kosong').hidden = true; tampilWaktu(); return; }
    siapkanSaring();
    gambar();
    tampilWaktu();
  }

  function muatUlang() {
    var tombol = $('f-muat');
    tombol.disabled = true;
    tombol.textContent = 'Memuat…';
    $('galat').hidden = true;
    muatData(true).then(tampilkan).catch(function () {
      $('galat').textContent = 'Data belum bisa dimuat ulang. Periksa koneksi Anda, data yang tampil adalah data sebelumnya.';
      $('galat').hidden = false;
    }).then(function () { tombol.disabled = false; tombol.textContent = 'Muat ulang'; });
  }

  /* ---------- Unduh PDF: isi yang sama dengan tabel yang tampil (penyaring ikut) ---------- */
  function pilihTeks(id) { var e = $(id); return e.options[e.selectedIndex] ? e.options[e.selectedIndex].textContent : ''; }

  function teksSyarat() {
    var sy = syaratSaring(), bagian = [];
    if (isi(sy.kata)) bagian.push('kata "' + isi(sy.kata) + '"');
    if (sy.kelas) bagian.push('kelas ' + sy.kelas);
    if (sy.tahap) bagian.push(pilihTeks('f-tahap'));
    if (sy.pembimbing) bagian.push('pembimbing ' + pilihTeks('f-pembimbing'));
    return bagian.join('; ');
  }

  function pesanPdf(teks, err) {
    if (err) { $('galat').textContent = teks; $('galat').hidden = false; } else { $('galat').hidden = true; }
  }

  function ambilPdf() {
    var L = root.PKLLaporan;
    var hari = L.hariIniLokal();
    var pembimbing = profilSaya.peran === 'pembimbing';
    var periode = root.PKLData.muatPeriode ? root.PKLData.muatPeriode().catch(function () { return null; }) : Promise.resolve(null);
    return periode.then(function (p) {
      return {
        spec: spesifikasiPdf(saring(baris, syaratSaring()), { sebagai: sebagai, kelasWali: kelasWali, pembimbing: pembimbing ? profilSaya.nama : '', syarat: teksSyarat(), jumlahSemua: baris.length }),
        opsi: { hariIni: hari, periode: L.periodeDari(p), oleh: profilSaya.nama, pengesahan: pembimbing ? L.pengesahanPembimbing(profilSaya.nama, hari) : undefined }
      };
    });
  }
  if (root.PKLLaporan) root.PKLLaporan.hubungkanTombol($('pdf-halaman'), ambilPdf, function (teks, err) {
    pesanPdf(teks, err);
    if (!err) { var d = $('diperbarui'); d.title = teks; }
  });

  $('cari').addEventListener('input', gambar);
  ['f-kelas', 'f-tahap', 'f-pembimbing'].forEach(function (id) { $(id).addEventListener('change', gambar); });
  $('f-reset').addEventListener('click', aturUlang);
  $('f-muat').addEventListener('click', muatUlang);

  root.PKLAuth.wajibPeran(['pembimbing', 'admin']).then(function (profil) {
    profilSaya = profil;
    root.PKLKepala.pasang(profil);
    return muatData(false).then(tampilkan);
  }).catch(function (err) {
    galat(err && /migrasi-walas/.test(err.message) ? err.message : 'Progres belum bisa dimuat. Periksa koneksi Anda lalu muat ulang halaman.');
  });

  return api;
});
