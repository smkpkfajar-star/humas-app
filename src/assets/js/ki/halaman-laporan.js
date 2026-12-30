/* Menu laporan di /KI/guru/ (wali memeriksa) dan /KI/admin/ (memantau), serta menu Tempat Kunjungan admin.
   Butuh: ki/auth.js, ki/data-diri.js, ki/info.js, ki/laporan.js. */
(function (root) {
  'use strict';
  var L = root.KILaporan, K = root.KIData, I = root.KIInfo;
  var $ = function (id) { return document.getElementById(id); };
  var admin = document.querySelector('main').getAttribute('data-peran') === 'admin';
  var PASANG = 'Fitur laporan belum aktif: jalankan dulu 13-ki-laporan.sql di Supabase.';
  var daftar = [];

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
  function lencana(status) { return el('span', 'lencana lencana--' + (L.STATUS[status] || L.STATUS.belum)[1], L.namaStatus(status)); }
  function galatMuat(e) { return L.belumDipasang(e) ? (admin ? PASANG : 'Fitur laporan belum diaktifkan Humas.') : 'Gagal dimuat. Muat ulang halaman. ' + L.pesanGalat(e); }

  function tabel(id, judul, baris) {
    var t = $(id), kep = el('thead'), tr = el('tr'), badan = el('tbody');
    t.textContent = '';
    judul.forEach(function (j) { var th = el('th', null, j); th.scope = 'col'; tr.appendChild(th); });
    kep.appendChild(tr);
    baris.forEach(function (b) {
      var r = el('tr');
      b.forEach(function (v, i) {
        var td = el('td');
        td.setAttribute('data-label', judul[i]);
        if (v && v.nodeType) td.appendChild(v); else td.textContent = v == null || v === '' ? '—' : String(v);
        r.appendChild(td);
      });
      badan.appendChild(r);
    });
    t.appendChild(kep);
    t.appendChild(badan);
    t.classList.add('tabel--kartu');
  }

  /* ---------- daftar dan pemeriksaan ---------- */
  function gambar() {
    var r = L.rekap(daftar);
    tabel('lap-rekap', r.judul, r.baris);
    var baris = L.saring(daftar, { kata: $('lap-cari').value, kelas: $('lap-kelas').value, status: $('lap-status').value });
    tabel('lap-tabel', ['Nama', 'Kelas', 'Status', 'Dikirim', 'Aksi'], baris.map(function (b) {
      var aksi = '—';
      if (b.status !== 'belum') {
        aksi = tombol(!admin && b.status === 'terkirim' ? 'Periksa' : 'Lihat', 'tombol--kecil', function () { buka(b, aksi); });
        aksi.setAttribute('aria-label', aksi.textContent + ' laporan ' + b.nama);
      }
      return [b.nama, b.kelas, lencana(b.status), b.dikirim_pada ? K.waktuTampil(b.dikirim_pada) + (b.terlambat ? ' (terlambat)' : '') : '', aksi];
    }));
    $('lap-kosong').hidden = baris.length > 0;
    $('lap-kosong').textContent = daftar.length ? 'Tidak ada siswa yang cocok dengan saringan.' : 'Belum ada peserta KI.';
  }

  async function buka(b, asal) {
    asal.disabled = true;
    $('lap-galat').hidden = true;
    var d;
    try {
      d = await L.lihat(root.KIAuth.klien(), b.murid_id);
      if (!d || !d.laporan) throw { code: '55000' };
    } catch (e) {
      $('lap-galat').textContent = 'Laporan ' + b.nama + ' gagal dibuka. ' + L.pesanGalat(e);
      $('lap-galat').hidden = false;
      return;
    } finally { asal.disabled = false; }
    jendela(d);
  }

  function jendela(d) {
    var l = d.laporan, url = [];
    var dlg = el('dialog', 'dlg kp-lap');
    dlg.setAttribute('aria-label', 'Laporan KI ' + d.nama);
    var kep = el('div', 'dlg__kepala');
    kep.appendChild(el('h2', 'dlg__judul', d.nama + ' · ' + d.kelas));
    kep.appendChild(lencana(l.status));
    dlg.appendChild(kep);

    var isi = el('div', 'kp-lap__isi'), wadahFoto = {};
    function bagian(judul, teks) {
      isi.appendChild(el('h4', 'kp-lap__judul', judul));
      isi.appendChild(el('p', 'kp-lap__teks', teks || '—'));
    }
    if (l.catatan) bagian('Catatan wali kelas', l.catatan);
    L.duaTempat(d.tempat).forEach(function (t) {
      isi.appendChild(el('h3', 'kp__sub', 'Tempat ' + t.urutan + ': ' + (t.nama || 'belum diatur')));
      L.PER_TEMPAT.forEach(function (f) { bagian(f[1], l[f[0] + '_' + t.urutan]); });
      wadahFoto[t.urutan] = el('div', 'kp-lap__foto');
      isi.appendChild(wadahFoto[t.urutan]);
    });
    isi.appendChild(el('h3', 'kp__sub', 'Penutup'));
    L.PENUTUP.forEach(function (f) { bagian(f[1], l[f[0]]); });
    var ketFoto = el('p', 'section-note', 'Memuat foto…');
    isi.appendChild(ketFoto);
    L.ambilFoto(root.KIAuth.klien(), d).then(function (foto) {
      ketFoto.textContent = foto.length ? '' : 'Tidak ada foto.';
      foto.forEach(function (f) {
        var kotak = el('figure', 'kp-lap__satu'), img = el('img');
        img.src = root.URL.createObjectURL(f.blob);
        img.alt = 'Foto kegiatan tempat ' + f.tempat;
        url.push(img.src);
        kotak.appendChild(img);
        wadahFoto[f.tempat].appendChild(kotak);
      });
    }).catch(function () { ketFoto.textContent = 'Foto gagal dimuat. Tutup lalu buka lagi laporan ini.'; });

    var kaki = el('div', 'dlg__kaki'), galat = el('p', 'form-error');
    galat.setAttribute('role', 'alert');
    galat.hidden = true;
    if (!admin && (l.status === 'terkirim' || l.status === 'diterima')) {
      var f = el('div', 'field'), lb = el('label', 'field__label', 'Catatan untuk siswa (wajib bila perlu perbaikan)');
      var catatan = el('textarea', 'field__input field__input--polos field__input--teks');
      catatan.id = 'lap-catatan';
      catatan.maxLength = 1000;
      catatan.value = l.catatan || '';
      lb.htmlFor = catatan.id;
      f.appendChild(lb);
      f.appendChild(catatan);
      isi.appendChild(f);
      var aksi = [['Perlu perbaikan', 'perbaikan', 'tombol--bahaya-teks']].concat(l.status === 'terkirim' ? [['Terima', 'diterima', 'tombol--utama']] : []).map(function (x) {
        return tombol(x[0], x[2], function () {
          galat.hidden = true;
          if (x[1] === 'perbaikan' && !catatan.value.trim()) {
            galat.textContent = 'Tulis dulu apa yang perlu diperbaiki.';
            galat.hidden = false;
            catatan.focus();
            return;
          }
          aksi.forEach(function (b) { b.disabled = true; });
          L.periksa(root.KIAuth.klien(), d.murid_id, x[1], catatan.value.trim()).then(function () {
            daftar.forEach(function (b) { if (b.murid_id === d.murid_id) b.status = x[1]; });
            dlg.close();
            gambar();
          }).catch(function (e) {
            galat.textContent = L.pesanGalat(e);
            galat.hidden = false;
            aksi.forEach(function (b) { b.disabled = false; });
          });
        });
      });
      aksi.forEach(function (b) { kaki.appendChild(b); });
    }
    kaki.appendChild(tombol('Tutup', '', function () { dlg.close(); }));
    dlg.appendChild(isi);
    dlg.appendChild(galat);
    dlg.appendChild(kaki);
    dlg.addEventListener('close', function () { url.forEach(function (u) { root.URL.revokeObjectURL(u); }); dlg.remove(); });
    document.body.appendChild(dlg);
    dlg.showModal();
  }

  async function mulaiDaftar() {
    try {
      daftar = await L.daftar(root.KIAuth.klien());
    } catch (e) {
      $('lap-galat').textContent = galatMuat(e);
      $('lap-galat').hidden = false;
      return;
    }
    daftar.map(function (b) { return b.kelas; }).filter(function (k, i, a) { return a.indexOf(k) === i; }).forEach(function (k) {
      var o = el('option', null, k);
      o.value = k;
      $('lap-kelas').appendChild(o);
    });
    Object.keys(L.STATUS).forEach(function (s) { var o = el('option', null, L.namaStatus(s)); o.value = s; $('lap-status').appendChild(o); });
    gambar();
    $('lap-isi').hidden = false;
  }

  /* ---------- admin: tempat kunjungan ---------- */
  function isian(id, label, jenis, maks, nilai) {
    var f = el('div', 'field'), lb = el('label', 'field__label', label), i = el('input', 'field__input field__input--polos');
    i.id = id;
    i.type = jenis;
    if (maks) i.maxLength = maks;
    i.autocomplete = 'off';
    i.value = nilai || '';
    lb.htmlFor = id;
    f.appendChild(lb);
    f.appendChild(i);
    return f;
  }

  /** Formulir kecil: tombol simpan dan kabar di bawah isian; kerja() mengembalikan Promise. */
  function denganSimpan(form, teks, kerja) {
    var b = el('button', 'tombol tombol--utama', teks), ket = el('p', 'section-note');
    b.type = 'submit';
    ket.setAttribute('role', 'status');
    form.noValidate = true;
    form.appendChild(b);
    form.appendChild(ket);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      b.disabled = true;
      ket.textContent = 'Menyimpan…';
      kerja().then(function (t) { ket.textContent = t; }).catch(function (x) { ket.textContent = 'Belum tersimpan. ' + L.pesanGalat(x); })
        .then(function () { b.disabled = false; });
    });
  }

  async function mulaiTempat() {
    var a;
    try { a = await L.muatTempat(root.KIAuth.klien()); } catch (e) { $('tempat-ket').textContent = galatMuat(e); return; }
    $('tempat-ket').textContent = a.jurusan.length ? '' : 'Belum ada kelas KI di tahun ajaran aktif.';
    var wadah = $('tempat-isi');
    var batas = el('form', 'ki-form');
    batas.appendChild(isian('t-batas', 'Batas pengumpulan laporan (semua jurusan)', 'date', 0, a.batas));
    denganSimpan(batas, 'Simpan batas', function () {
      return L.simpanBatas(root.KIAuth.klien(), a.tahun, $('t-batas').value).then(function () { return $('t-batas').value ? 'Batas pengumpulan disimpan.' : 'Batas pengumpulan dikosongkan.'; });
    });
    wadah.appendChild(batas);
    a.jurusan.forEach(function (j, n) {
      var form = el('form', 'kp__kartu-grafik');
      form.appendChild(el('h3', 'kp__sub', 'Jurusan ' + j.nama));
      var dua = el('div', 'kp-lap__dua');
      j.tempat.forEach(function (t) {
        var fs = el('fieldset', 'kp-lap__blok');
        fs.appendChild(el('legend', 'field__label', 'Tempat ' + t.urutan));
        L.KOLOM_TEMPAT.forEach(function (f) {
          fs.appendChild(isian('t-' + n + '-' + t.urutan + '-' + f[0], f[1], f[0] === 'tanggal' ? 'date' : 'text', f[2], t[f[0]]));
        });
        dua.appendChild(fs);
      });
      form.appendChild(dua);
      denganSimpan(form, 'Simpan ' + j.nama, function () {
        var nilai = [1, 2].map(function (u) {
          var t = {};
          L.KOLOM_TEMPAT.forEach(function (f) { t[f[0]] = $('t-' + n + '-' + u + '-' + f[0]).value; });
          return t;
        });
        return L.simpanTempat(root.KIAuth.klien(), a.tahun, j.nama, nilai).then(function () {
          return 'Tempat kunjungan ' + j.nama + ' disimpan.' + (nilai.every(function (t) { return t.nama.trim(); }) ? '' : ' Siswa baru bisa mengirim laporan setelah nama kedua tempat terisi.');
        });
      });
      wadah.appendChild(form);
    });
  }

  ['lap-cari', 'lap-kelas', 'lap-status'].forEach(function (id) { $(id).addEventListener('input', gambar); });
  mulaiDaftar();
  if (admin) mulaiTempat();
})(window);
