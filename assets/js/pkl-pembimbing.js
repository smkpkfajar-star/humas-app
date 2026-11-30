/* ==========================================================================
   Daftar murid bimbingan (/PKL/pembimbing/): tabel kunjungan per tempat PKL: penerjunan,
   monitoring 1..N, dan penarikan tiap murid, serta pencatatan sekali untuk satu tempat.
   Ringkasan status, pencarian, filter, dan lencana peringatan. Guru melihat
   muridnya; panitia (admin) semua. Pembatasan oleh RLS. Semua teks dari database lewat textContent.
   Butuh: supabase-js, supabase-config.js, pkl-auth.js, pkl-data.js,
          pkl-monitor.js, pkl-kontrol.js, pkl-kepala.js
   ========================================================================== */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var daftar = $('daftar');
  var semua = [];
  var peranSaya = 'pembimbing';
  var timerKabar = null;
  var halaman = 1;
  var PER_TEMPAT = 6;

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

  function peringatan(item) {
    return PKLKontrol.peringatanMurid(item.murid, item.kunjungan, item.kejadian, hariIni());
  }

  function kabar(teks, galat) {
    var k = $('kabar');
    k.textContent = teks;
    k.className = 'kabar ' + (galat ? 'kabar--galat' : 'kabar--ok');
    k.hidden = false;
    clearTimeout(timerKabar);
    if (!galat) timerKabar = setTimeout(function () { k.hidden = true; }, 6000);
  }

  function tanggalPendek(iso) {
    if (!iso) return '';
    try { return new Date(iso + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }); } catch (e) { return iso; }
  }

  /* ---------- Tabel kunjungan: murid per tempat PKL x penerjunan, monitoring 1..N, penarikan ---------- */
  function selKunjungan(k, label) {
    var td = el('td', 'tkj__sel');
    td.setAttribute('data-label', label); /* dipakai tampilan kartu di HP */
    if (!k) {
      td.appendChild(el('span', 'tkj__kosong', '–'));
      return td;
    }
    var a = el('a', 'tkj__tgl', tanggalPendek(k.tanggal));
    a.href = '/PKL/pembimbing/siswa/?id=' + encodeURIComponent(k.siswa_id);
    a.title = PKLMonitor.labelJenis(k.jenis || 'monitoring') + ' · ' + tanggal(k.tanggal) + ' · ' + PKLMonitor.labelKehadiran(k.kehadiran);
    td.appendChild(a);
    return td;
  }

  function barisMurid(item, maksM) {
    var m = item.murid;
    var slot = PKLMonitor.slotKunjungan(item.kunjungan);
    var q = PKLMonitor.kuota(item.kunjungan);
    var tr = el('tr');
    var nama = el('th', 'tkj__murid');
    nama.scope = 'row';
    var tautan = el('a', 'tkj__nama', m.nama);
    tautan.href = '/PKL/pembimbing/siswa/?id=' + encodeURIComponent(m.id);
    nama.appendChild(tautan);
    var meta = el('span', 'tkj__meta', m.kelas + ' · ' + q.terpakai + '/' + q.maks);
    nama.appendChild(meta);
    var alasan = peringatan(item);
    if (alasan.length) {
      var p = el('span', 'tag tag--perhatian', 'Perlu perhatian');
      p.title = alasan.join('; ');
      nama.appendChild(p);
    }
    tr.appendChild(nama);
    tr.appendChild(selKunjungan(slot.penerjunan, 'Penerjunan'));
    for (var i = 0; i < maksM; i++) tr.appendChild(selKunjungan(slot.monitoring[i] || null, 'Monitoring ' + (i + 1)));
    tr.appendChild(selKunjungan(slot.penarikan, 'Penarikan'));
    return tr;
  }

  function barisGrup(g, kolom) {
    var ada = !!g.kunci;
    var tr = el('tr', 'tkj__grup');
    var th = el('th');
    th.colSpan = kolom;
    th.scope = 'colgroup';
    var isi = el('div', 'tkj__grup-isi');
    var judul = el('div', 'tkj__grup-judul');
    judul.appendChild(el('strong', null, ada ? ((g.tempat && g.tempat.nama) || 'Tempat PKL') : 'Belum punya tempat PKL'));
    var rincian = ada && g.tempat
      ? [g.tempat.alamat, g.tempat.pendamping && 'Pendamping: ' + g.tempat.pendamping].filter(Boolean).join(' · ')
      : 'Isi tempat PKL murid ini lewat panitia.';
    if (rincian) judul.appendChild(el('span', 'tkj__grup-ket', rincian));
    isi.appendChild(judul);
    if (ada) {
      var catat = el('button', 'tombol tombol--utama tombol--kecil', 'Catat kunjungan');
      catat.type = 'button';
      catat.addEventListener('click', function () {
        PKLCatat.buka({
          grup: g, peran: peranSaya, hariIni: hariIni(),
          onSelesai: function (n, tempat, jenis) { kabar(n + ' kunjungan ' + jenis.toLowerCase() + ' dicatat untuk ' + tempat + '.', false); muat(); }
        });
      });
      isi.appendChild(catat);
    }
    th.appendChild(isi);
    tr.appendChild(th);
    return tr;
  }

  function tabelKunjungan(grup) {
    var maksM = PKLMonitor.ambilPeriode().maks - 2;
    var kolom = maksM + 3;
    var bungkus = el('div', 'tabel-bungkus tkj-bungkus');
    bungkus.tabIndex = 0;
    bungkus.setAttribute('role', 'region');
    bungkus.setAttribute('aria-label', 'Tabel kunjungan murid');
    var t = el('table', 'tabel tkj');
    var kep = el('thead');
    var r1 = el('tr');
    var th = function (teks, rowspan, colspan, kelas) {
      var e = el('th', kelas || null, teks);
      e.scope = 'col';
      if (rowspan) e.rowSpan = rowspan;
      if (colspan) e.colSpan = colspan;
      return e;
    };
    r1.appendChild(th('Murid', 2, 0, 'tkj__murid'));
    r1.appendChild(th('Penerjunan', 2));
    r1.appendChild(th('Monitoring', 0, maksM));
    r1.appendChild(th('Penarikan', 2));
    var r2 = el('tr');
    for (var i = 1; i <= maksM; i++) { var h = th(String(i)); h.title = 'Monitoring ke-' + i; r2.appendChild(h); }
    kep.appendChild(r1);
    kep.appendChild(r2);
    t.appendChild(kep);
    var badan = el('tbody');
    grup.forEach(function (g) {
      badan.appendChild(barisGrup(g, kolom));
      g.items.forEach(function (it) { badan.appendChild(barisMurid(it, maksM)); });
    });
    t.appendChild(badan);
    bungkus.appendChild(t);
    return bungkus;
  }

  /* ---------- Saring & gambar ---------- */
  function lolos(item, f) {
    if (!f) return true;
    if (f === '__perhatian') return peringatan(item).length > 0;
    if (f === '__belum_dikunjungi') return item.kunjungan.length === 0;
    if (f === '__kosong') return !item.murid.status_pkl;
    return item.murid.status_pkl === f;
  }

  function isiFilter() {
    var s = $('f-status');
    s.textContent = '';
    [['', 'Semua murid'], ['__perhatian', 'Perlu perhatian'], ['__belum_dikunjungi', 'Belum dikunjungi'], ['__kosong', 'Status belum diisi']]
      .concat(PKLKontrol.OPSI.status_pkl.map(function (o) { return [o, o]; }))
      .forEach(function (o) {
        var opt = el('option', null, o[1]);
        opt.value = o[0];
        s.appendChild(opt);
      });
  }

  function gambar() {
    var f = $('f-status').value;
    var hasil = PKLKontrol.cari(semua, $('f-cari').value).filter(function (it) { return lolos(it, f); });
    daftar.textContent = '';
    var pg = PKLHalaman.potong(PKLMonitor.kelompokTempat(hasil), halaman, PER_TEMPAT);
    halaman = pg.info.halaman;
    if (pg.baris.length) daftar.appendChild(tabelKunjungan(pg.baris));
    PKLHalaman.pasang($('halaman'), {
      total: pg.info.total, halaman: halaman, ukuran: PER_TEMPAT, satuan: 'tempat PKL',
      onGanti: function (h) { halaman = h; gambar(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    });
    $('tidak-hasil').hidden = hasil.length > 0 || !semua.length;
  }

  function ringkasan() {
    var r = PKLKontrol.ringkasStatus(semua, hariIni());
    var nilai = {
      total: r.total,
      sudah_mulai: r.per_status['Sudah mulai PKL'] || 0,
      menyusul: (r.per_status['Menyusul - pembinaan'] || 0) + (r.per_status['Menunggu tempat baru'] || 0),
      belum_dikunjungi: r.belum_dikunjungi,
      perhatian: r.perhatian
    };
    Object.keys(nilai).forEach(function (k) {
      var e = $('ringkas').querySelector('[data-r="' + k + '"]');
      if (e) e.textContent = String(nilai[k]);
    });
  }

  function tampilGalat(pesan) {
    var g = $('galat');
    g.textContent = '';
    g.appendChild(document.createTextNode(pesan + ' '));
    var ulang = el('button', 'link-btn', 'Coba lagi');
    ulang.type = 'button';
    ulang.addEventListener('click', muat);
    g.appendChild(ulang);
    g.hidden = false;
  }

  function muat() {
    $('galat').hidden = true;
    PKLData.muatPeriode().catch(function () { return null; }).then(function () {
      return PKLData.daftarSiswaBimbingan();
    }).then(function (hasil) {
      semua = hasil;
      $('ringkas').hidden = !hasil.length;
      $('saring').hidden = !hasil.length;
      $('kosong').hidden = hasil.length > 0;
      ringkasan();
      gambar();
    }).catch(function () {
      tampilGalat('Daftar murid belum bisa dimuat. Periksa koneksi Anda.');
    });
  }

  isiFilter();
  $('f-cari').addEventListener('input', function () { halaman = 1; gambar(); });
  $('f-status').addEventListener('change', function () { halaman = 1; gambar(); });

  /* ?filter=perhatian | belum  (dari menu samping) */
  var FILTER_MENU = { perhatian: '__perhatian', belum: '__belum_dikunjungi' };
  var awal = FILTER_MENU[new URLSearchParams(location.search).get('filter')];
  if (awal) $('f-status').value = awal;

  PKLAuth.wajibPeran(['pembimbing', 'admin']).then(function (profil) {
    peranSaya = profil.peran;
    PKLKepala.pasang(profil);
    muat();
  });
})();
