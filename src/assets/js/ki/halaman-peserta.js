/* Halaman /KI/guru/ (wali melihat siswa kelasnya) dan /KI/admin/ (semua kelas, unduh, hapus, tetapkan wali).
   Pembatasan dilakukan database (ki_daftar_peserta dan RLS). Semua teks lewat textContent.
   Butuh: ki/auth.js, ki/data-diri.js. */
(function (root) {
  'use strict';
  var K = root.KIData;
  var P = root.KIPanel;
  var $ = function (id) { return document.getElementById(id); };
  var pindah = root.KIPindah || function (url) { root.location.replace(url); };
  var daftar = [], akun = [], admin = false, adaPersetujuan = false;
  var PERAN_HALAMAN = document.querySelector('main').getAttribute('data-peran');

  function el(tag, kelas, teks) {
    var e = document.createElement(tag);
    if (kelas) e.className = kelas;
    if (teks != null) e.textContent = teks;
    return e;
  }
  function tombol(teks, kelas, klik) {
    var b = el('button', 'tombol ' + (kelas || ''), teks);
    b.type = 'button';
    b.addEventListener('click', klik);
    return b;
  }
  function pesan(teks) {
    var p = $('pesan');
    p.textContent = teks;
    p.hidden = false;
  }

  /** Di HP tiap baris tampil sebagai kartu; nama kolom diambil dari data-label. */
  function jadikanKartu(t) {
    var judul = Array.prototype.map.call(t.querySelectorAll('thead th'), function (th) { return th.textContent; });
    t.classList.add('tabel--kartu');
    Array.prototype.forEach.call(t.querySelectorAll('tbody tr'), function (tr) {
      Array.prototype.forEach.call(tr.children, function (td, i) { td.setAttribute('data-label', judul[i] || ''); });
    });
  }

  function tersaring() { return K.saring(daftar, { kata: $('cari').value, kelas: $('f-kelas').value, status: $('f-status').value }); }

  function rincian(b) {
    var dlg = el('dialog', 'dlg');
    dlg.setAttribute('aria-label', 'Data diri ' + b.nama);
    var kep = el('div', 'dlg__kepala');
    kep.appendChild(el('h2', 'dlg__judul', b.nama));
    dlg.appendChild(kep);
    var isi = el('dl', 'dlg__rincian');
    [['Kelas', b.kelas], ['NIS', b.nis]].concat(K.KOLOM.map(function (f) {
      return [f.label, f.jenis === 'nomor' ? K.nomorTampil(b[f.k]) : b[f.k]];
    }), adaPersetujuan ? [['Persetujuan data', K.waktuTampil(b.disetujui_pada) || 'Belum tercatat']] : []).forEach(function (x) {
      isi.appendChild(el('dt', null, x[0]));
      isi.appendChild(el('dd', null, x[1] || '—'));
    });
    dlg.appendChild(isi);
    var galat = el('p', 'form-error', '');
    galat.setAttribute('role', 'alert');
    galat.hidden = true;
    dlg.appendChild(galat);
    var kaki = el('div', 'dlg__kaki');
    if (admin && b.lengkap) {
      var hapus = tombol('Hapus data', 'tombol--bahaya-teks', function () {
        var ya = tombol('Ya, hapus', 'tombol--bahaya', function () {
          ya.disabled = true;
          root.KIAuth.klien().from('ki_data_diri').delete().eq('murid_id', b.murid_id).then(function (r) {
            if (r.error) throw r.error;
            dlg.close();
            return muat();
          }).catch(function (err) { galat.textContent = K.pesanGalat(err); galat.hidden = false; ya.disabled = false; });
        });
        kaki.replaceChild(ya, hapus);
      });
      kaki.appendChild(hapus);
    }
    kaki.appendChild(tombol('Tutup', 'tombol--utama', function () { dlg.close(); }));
    dlg.appendChild(kaki);
    dlg.addEventListener('close', function () { dlg.remove(); });
    document.body.appendChild(dlg);
    dlg.showModal();
  }

  function gambar() {
    var baris = tersaring();
    var t = $('tabel');
    t.textContent = '';
    var kep = el('thead'), tr = el('tr');
    ['Nama', 'Kelas', 'Data diri'].concat(adaPersetujuan ? ['Persetujuan'] : [], ['Aksi']).forEach(function (j) { var th = el('th', null, j); th.scope = 'col'; tr.appendChild(th); });
    kep.appendChild(tr);
    t.appendChild(kep);
    var badan = el('tbody');
    baris.forEach(function (b) {
      var r = el('tr');
      r.appendChild(el('td', null, b.nama));
      r.appendChild(el('td', null, b.kelas));
      var st = el('td');
      st.appendChild(el('span', 'lencana lencana--' + (b.lengkap ? 'ok' : 'warn'), b.lengkap ? 'Lengkap' : 'Belum lengkap'));
      r.appendChild(st);
      if (adaPersetujuan) r.appendChild(el('td', null, K.waktuTampil(b.disetujui_pada) || 'Belum'));
      var aksi = el('td');
      var lihat = tombol('Lihat', 'tombol--kecil', function () { rincian(b); });
      lihat.setAttribute('aria-label', 'Lihat data ' + b.nama);
      aksi.appendChild(lihat);
      r.appendChild(aksi);
      badan.appendChild(r);
    });
    t.appendChild(badan);
    jadikanKartu(t);
    var kosong = $('kosong');
    kosong.hidden = baris.length > 0;
    kosong.textContent = daftar.length ? 'Tidak ada siswa yang cocok dengan saringan.'
      : (admin ? 'Belum ada peserta KI. Impor kelas XI lebih dulu.' : 'Belum ada peserta di kelas yang Anda walikan. Hubungi Humas bila Anda wali kelas XI.');
    var lengkap = daftar.filter(function (b) { return b.lengkap; }).length;
    $('ringkas').textContent = lengkap + ' dari ' + daftar.length + ' siswa sudah lengkap.';
  }

  function tabel(id, judul, baris, ringkas) {
    var t = $(id);
    t.textContent = '';
    var kep = el('thead'), tr = el('tr');
    judul.forEach(function (j) { var th = el('th', null, j); th.scope = 'col'; tr.appendChild(th); });
    kep.appendChild(tr);
    t.appendChild(kep);
    var badan = el('tbody');
    baris.forEach(function (b) {
      var r = el('tr');
      b.forEach(function (v) {
        var td = el('td');
        if (v && v.nodeType) td.appendChild(v); else td.textContent = v == null || v === '' ? '—' : String(v);
        r.appendChild(td);
      });
      badan.appendChild(r);
    });
    t.appendChild(badan);
    if (ringkas) t.classList.add('tabel--ringkas'); else jadikanKartu(t);
  }

  /** Bagian yang dihitung dari seluruh data (tidak mengikuti saringan). */
  function gambarRingkasan() {
    var r = P.ringkas(daftar);
    var angka = $('angka');
    angka.textContent = '';
    var deret = el('dl', 'strip');
    [['Siswa', r.total], ['Sudah lengkap', r.lengkap], ['Belum lengkap', r.belum]].forEach(function (x) {
      var sel = el('div', 'strip__sel');
      sel.appendChild(el('dt', 'strip__label', x[0]));
      sel.appendChild(el('dd', 'strip__nilai', String(x[1])));
      deret.appendChild(sel);
    });
    angka.appendChild(deret);
    var grafik = $('grafik');
    grafik.textContent = '';
    r.perKelas.forEach(function (g) {
      var baris = el('div', 'kp__batang');
      baris.appendChild(el('span', null, g.kelas));
      var jalur = el('div', 'kp__jalur'), isi = el('div', 'kp__isian');
      isi.style.width = Math.round(100 * g.lengkap / g.total) + '%';
      jalur.setAttribute('aria-hidden', 'true');
      jalur.appendChild(isi);
      baris.appendChild(jalur);
      baris.appendChild(el('span', null, g.lengkap + '/' + g.total));
      grafik.appendChild(baris);
    });

    var sehat = P.catatanKesehatan(daftar);
    tabel('sehat', ['Nama', 'Kelas', 'Riwayat penyakit', 'Alergi makanan', 'Obat khusus', 'WA orang tua'],
      sehat.map(function (b) { return [b.nama, b.kelas, b.riwayat_penyakit, b.alergi_makanan, b.obat_khusus, K.nomorTampil(b.wa_ortu)]; }));
    $('sehat-kosong').hidden = sehat.length > 0;

    if ($('belum-daftar')) {
      var belum = daftar.filter(function (b) { return !b.lengkap; });
      var ol = $('belum-daftar');
      ol.textContent = '';
      belum.forEach(function (b) { ol.appendChild(el('li', null, b.nama + ' (' + b.kelas + ')')); });
      $('belum-ket').textContent = belum.length ? belum.length + ' siswa belum melengkapi data.' : (daftar.length ? 'Semua siswa sudah lengkap.' : 'Belum ada siswa.');
      $('pesan-teks').value = P.pesanPengingat(daftar);
      $('salin').disabled = !belum.length;
    }
    if ($('cetak-tabel')) {
      tabel('cetak-tabel', ['No', 'Nama', 'Kelas', 'WA siswa', 'Kaos', 'Orang tua/wali', 'WA orang tua'],
        daftar.map(function (b, i) { return [i + 1, b.nama, b.kelas, K.nomorTampil(b.no_wa), b.ukuran_kaos, b.nama_ortu, K.nomorTampil(b.wa_ortu)]; }));
    }
    if ($('rekap')) {
      var kaos = P.kaosPerKelas(daftar, K.UKURAN);
      tabel('rekap', kaos.judul, kaos.baris, true);
    }
  }

  /* ---------- admin: akun siswa ---------- */
  function isiKelasAkun() {
    var s = $('akun-kelas'), ada = {};
    var pilihan = function (nilai, teks) { var o = el('option', null, teks); o.value = nilai; s.appendChild(o); };
    s.textContent = '';
    pilihan('', 'Semua kelas');
    akun.forEach(function (a) {
      var nilai = a.kelas || K.TANPA_KELAS;
      if (ada[nilai]) return;
      ada[nilai] = true;
      pilihan(nilai, a.kelas || 'Tanpa kelas');
    });
  }

  function gambarAkun() {
    var cocok = K.saringAkun(akun, { kata: $('akun-cari').value, kelas: $('akun-kelas').value });
    tabel('akun-tabel', ['Nama', 'Kelas', 'Nama pengguna', 'Aksi'], cocok.map(function (a) {
      var wadah = el('span');
      var ganti = tombol('Ganti sandi', 'tombol--kecil', function () {
        var ya = tombol('Ya, ganti', 'tombol--kecil tombol--utama', function () {
          ya.disabled = true;
          var sandi = P.sandiAcak();
          K.gantiSandi(root.KIAuth.klien(), a.id, sandi).then(function () {
            $('akun-hasil').textContent = 'Sandi baru ' + a.nama + ' — nama pengguna: ' + a.nomor_induk + ', sandi: ' + sandi + '. Catat sekarang; tidak ditampilkan lagi.';
            $('akun-hasil').hidden = false;
            gambarAkun();
          }).catch(function (err) {
            $('akun-hasil').textContent = K.pesanGalat(err);
            $('akun-hasil').hidden = false;
            gambarAkun();
          });
        });
        wadah.replaceChild(ya, ganti);
      });
      ganti.setAttribute('aria-label', 'Ganti sandi ' + a.nama);
      wadah.appendChild(ganti);
      return [a.nama, a.kelas || '—', a.nomor_induk, wadah];
    }));
  }

  /* ---------- admin: tambah akun ---------- */
  var BIDANG_AKUN = ['peran', 'nama', 'pengguna', 'kelas', 'sandi'];
  var penggunaDiketik = false;

  function isiKelasTambah(kelas) {
    var s = $('tambah-kelas'), lama = s.value;
    var pilihan = function (nilai, teks) { var o = el('option', null, teks); o.value = nilai; s.appendChild(o); };
    s.textContent = '';
    pilihan('', '— pilih kelas —');
    kelas.forEach(function (k) { pilihan(k.id, k.nama); });
    s.value = lama;
    if (s.selectedIndex < 0) s.value = '';
  }

  function aturPeran() { $('tambah-kelas').closest('.field').hidden = $('tambah-peran').value !== 'siswa'; }

  function tambahAkun(ev) {
    ev.preventDefault();
    var isian = {};
    BIDANG_AKUN.forEach(function (k) { isian[k] = $('tambah-' + k).value; });
    var h = K.validasiAkun(isian);
    BIDANG_AKUN.forEach(function (k) {
      $('et-' + k).textContent = h.galat[k] || '';
      $('et-' + k).hidden = !h.galat[k];
      $('tambah-' + k).setAttribute('aria-invalid', h.galat[k] ? 'true' : 'false');
    });
    $('tambah-galat').hidden = true;
    $('tambah-ok').hidden = true;
    if (!h.ok) { $('tambah-' + Object.keys(h.galat)[0]).focus(); return; }
    var tombolKirim = $('tambah-kirim');
    tombolKirim.disabled = true;
    tombolKirim.textContent = 'Menambahkan…';
    var n = h.nilai;
    K.tambahAkun(root.KIAuth.klien(), n).then(function () {
      ['nama', 'pengguna', 'sandi'].forEach(function (k) { $('tambah-' + k).value = ''; });
      penggunaDiketik = false;
      $('tambah-ok').textContent = 'Akun ' + (n.peran === 'siswa' ? 'siswa ' : 'guru ') + n.nama + ' dibuat. Nama pengguna: ' + n.pengguna + '.';
      $('tambah-ok').hidden = false;
      return Promise.all([muat(), muatWali(), muatAkun()]).catch(function () {
        $('tambah-ok').textContent += ' Muat ulang halaman untuk melihat daftar terbaru.';
      });
    }).catch(function (err) {
      $('tambah-galat').textContent = K.pesanGalatAkun(err);
      $('tambah-galat').hidden = false;
    }).then(function () {
      tombolKirim.disabled = false;
      tombolKirim.textContent = 'Tambah akun';
    });
  }

  async function muatAkun() {
    akun = await K.akunSiswa(root.KIAuth.klien());
    isiKelasAkun();
    gambarAkun();
  }

  function salin() {
    var kotak = $('pesan-teks');
    var selesai = function () { $('belum-ket').textContent = 'Pesan disalin.'; };
    if (root.navigator.clipboard) root.navigator.clipboard.writeText(kotak.value).then(selesai, function () { kotak.select(); });
    else kotak.select();
  }

  function isiKelas() {
    var s = $('f-kelas'), lama = s.value, ada = {};
    s.textContent = '';
    var semua = el('option', null, 'Semua kelas'); semua.value = ''; s.appendChild(semua);
    daftar.forEach(function (b) {
      if (ada[b.kelas]) return;
      ada[b.kelas] = true;
      var o = el('option', null, b.kelas); o.value = b.kelas; s.appendChild(o);
    });
    s.value = ada[lama] ? lama : '';
  }

  function unduh() {
    var url = URL.createObjectURL(new Blob(['﻿' + K.csv(tersaring())], { type: 'text/csv;charset=utf-8' }));
    var a = el('a');
    a.href = url;
    a.download = 'ki-data-peserta-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  async function muat() {
    daftar = await K.daftarPeserta(root.KIAuth.klien());
    var setuju = await K.daftarPersetujuan(root.KIAuth.klien());
    adaPersetujuan = !!setuju;
    var kapan = {};
    (setuju || []).forEach(function (x) { kapan[x.murid_id] = x.disetujui_pada; });
    daftar.forEach(function (b) { b.disetujui_pada = kapan[b.murid_id] || null; });
    isiKelas();
    $('isi').hidden = false;
    gambar();
    gambarRingkasan();
  }

  /* ---------- admin: wali kelas KI ---------- */
  async function muatWali() {
    var klien = root.KIAuth.klien();
    var data = await Promise.all([K.kelasKI(klien), K.daftarGuru(klien)]);
    var kelas = data[0], guru = data[1];
    var t = $('wali');
    t.textContent = '';
    var kep = el('thead'), tr = el('tr');
    ['Kelas', 'Wali kelas'].forEach(function (j) { var th = el('th', null, j); th.scope = 'col'; tr.appendChild(th); });
    kep.appendChild(tr);
    t.appendChild(kep);
    var badan = el('tbody');
    kelas.forEach(function (k) {
      var r = el('tr');
      r.appendChild(el('td', null, k.nama));
      var td = el('td'), s = el('select', 'field__input field__input--polos');
      s.id = 'wali-' + k.id;
      s.setAttribute('aria-label', 'Wali kelas ' + k.nama);
      var kosong = el('option', null, '— belum ditetapkan —'); kosong.value = ''; s.appendChild(kosong);
      guru.forEach(function (g) { var o = el('option', null, g.nama); o.value = g.id; s.appendChild(o); });
      s.value = k.wali_id || '';
      s.addEventListener('change', function () {
        s.disabled = true;
        K.setWali(klien, k.id, s.value).then(function () {
          $('wali-ket').textContent = 'Wali kelas ' + k.nama + ' disimpan.';
        }).catch(function (err) {
          $('wali-ket').textContent = K.pesanGalat(err);
          s.value = k.wali_id || '';
        }).then(function () { k.wali_id = s.value || null; s.disabled = false; });
      });
      td.appendChild(s);
      r.appendChild(td);
      badan.appendChild(r);
    });
    t.appendChild(badan);
    jadikanKartu(t);
    isiKelasTambah(kelas);
    if (!kelas.length) $('wali-ket').textContent = 'Belum ada kelas KI di tahun ajaran aktif.';
  }

  async function mulai() {
    try {
      var saya = await root.KIAuth.profil();
      if (!saya) { pesan('Sesi berakhir. Silakan keluar lalu masuk lagi.'); $('ringkas').textContent = ''; return; }
      if (saya.peran !== PERAN_HALAMAN) { pindah(K.beranda(saya.peran)); return; }
      admin = PERAN_HALAMAN === 'admin';
      await muat();
      if (admin) {
        await muatWali();
        await muatAkun();
      }
    } catch (e) {
      $('ringkas').textContent = '';
      pesan(K.pesanGalat(e));
    }
  }

  ['cari', 'f-kelas', 'f-status'].forEach(function (id) {
    $(id).addEventListener('input', gambar);
    $(id).addEventListener('change', gambar);
  });
  P.pasang(PERAN_HALAMAN, { nama: ((root.AUTH && root.AUTH.sesi()) || {}).nama, keluar: function () { if (root.AUTH) root.AUTH.keluar(); } });
  if ($('unduh')) $('unduh').addEventListener('click', unduh);
  if ($('form-akun')) {
    $('form-akun').addEventListener('submit', tambahAkun);
    $('tambah-peran').addEventListener('change', aturPeran);
    $('tambah-nama').addEventListener('input', function () { if (!penggunaDiketik) $('tambah-pengguna').value = K.saranPengguna($('tambah-nama').value); });
    $('tambah-pengguna').addEventListener('input', function () { penggunaDiketik = !!$('tambah-pengguna').value; });
  }
  if ($('akun-cari')) $('akun-cari').addEventListener('input', gambarAkun);
  if ($('akun-kelas')) ['input', 'change'].forEach(function (n) { $('akun-kelas').addEventListener(n, gambarAkun); });
  if ($('salin')) $('salin').addEventListener('click', salin);
  if ($('cetak-btn')) $('cetak-btn').addEventListener('click', function () { root.print(); });
  mulai();
})(window);
