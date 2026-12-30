/* Menu "Laporan KI" di /KI/siswa/ : siswa menulis, menyimpan draf, mengirim, dan mengunduh laporannya.
   Butuh: ki/auth.js, ki/data-diri.js, ki/info.js, ki/pdf.js, ki/laporan.js, ki/laporan-pdf.js. */
(function (root) {
  'use strict';
  var L = root.KILaporan, I = root.KIInfo;
  var $ = function (id) { return document.getElementById(id); };
  var data = null, foto = [], fotoGagal = false, kotor = false;

  function el(tag, kelas, teks) {
    var e = document.createElement(tag);
    if (kelas) e.className = kelas;
    if (teks != null) e.textContent = teks;
    return e;
  }
  function galat(teks) { $('l-galat').textContent = teks || ''; $('l-galat').hidden = !teks; }
  function kabar(teks) { $('l-ok').textContent = teks || ''; $('l-ok').hidden = !teks; }

  function isianTeks(k, label, petunjuk) {
    var f = el('div', 'field');
    var lb = el('label', 'field__label', label);
    lb.htmlFor = 'l-' + k;
    var t = el('textarea', 'field__input field__input--polos field__input--teks');
    t.id = 'l-' + k;
    t.maxLength = L.MAKS_TEKS;
    t.placeholder = petunjuk;
    t.setAttribute('aria-describedby', 'el-' + k);
    var e = el('p', 'field__error');
    e.id = 'el-' + k;
    e.hidden = true;
    [lb, t, e].forEach(function (x) { f.appendChild(x); });
    return f;
  }

  function bangunForm() {
    var wadah = $('l-isian');
    wadah.textContent = '';
    L.duaTempat(data.tempat).forEach(function (t) {
      var fs = el('fieldset', 'kp-lap__blok');
      fs.appendChild(el('legend', 'kp__sub', 'Tempat ' + t.urutan + ': ' + (t.nama || 'belum diatur Humas')));
      var ket = [t.alamat, t.bidang, I.tanggalTampil(t.tanggal)].filter(Boolean).join(' · ');
      if (ket) fs.appendChild(el('p', 'section-note', ket));
      L.PER_TEMPAT.forEach(function (f) { fs.appendChild(isianTeks(f[0] + '_' + t.urutan, f[1], f[2])); });
      var kotak = el('div', 'field');
      var lb = el('label', 'field__label', 'Foto kegiatan (boleh kosong, maksimal ' + L.MAKS_FOTO + ')');
      lb.htmlFor = 'l-foto-' + t.urutan;
      var input = el('input', 'field__input field__input--polos');
      input.type = 'file';
      input.accept = 'image/*';
      input.id = 'l-foto-' + t.urutan;
      input.addEventListener('change', function () { tambahFoto(t.urutan, input); });
      var deret = el('div', 'kp-lap__foto');
      deret.id = 'l-deret-' + t.urutan;
      [lb, deret, input].forEach(function (x) { kotak.appendChild(x); });
      fs.appendChild(kotak);
      wadah.appendChild(fs);
    });
    var tutup = el('fieldset', 'kp-lap__blok');
    tutup.appendChild(el('legend', 'kp__sub', 'Penutup'));
    L.PENUTUP.forEach(function (f) { tutup.appendChild(isianTeks(f[0], f[1], f[2])); });
    wadah.appendChild(tutup);
    L.KUNCI.forEach(function (k) { $('l-' + k).value = (data.laporan && data.laporan[k]) || ''; });
  }

  function gambarFoto() {
    var ubah = L.bisaDiubah(data.laporan);
    [1, 2].forEach(function (n) {
      var deret = $('l-deret-' + n), punya = foto.filter(function (f) { return f.tempat === n; });
      deret.textContent = '';
      punya.forEach(function (f, i) {
        var kotak = el('figure', 'kp-lap__satu');
        var img = el('img');
        f.url = f.url || root.URL.createObjectURL(f.blob);
        img.src = f.url;
        img.alt = 'Foto ' + (i + 1) + ' tempat ' + n;
        kotak.appendChild(img);
        if (ubah) {
          var b = el('button', 'tombol tombol--kecil tombol--bahaya-teks', 'Hapus');
          b.type = 'button';
          b.setAttribute('aria-label', 'Hapus foto ' + (i + 1) + ' tempat ' + n);
          b.addEventListener('click', function () {
            if (b.textContent === 'Hapus') { b.textContent = 'Ya, hapus'; return; }
            b.disabled = true;
            galat('');
            L.hapusFoto(root.KIAuth.klien(), f.alamat).then(function () {
              foto = foto.filter(function (x) { return x !== f; });
              root.URL.revokeObjectURL(f.url);
              gambarFoto();
            }).catch(function (e) { b.disabled = false; galat('Foto gagal dihapus. ' + L.pesanGalat(e)); });
          });
          kotak.appendChild(b);
        }
        deret.appendChild(kotak);
      });
      $('l-foto-' + n).hidden = !ubah || fotoGagal || punya.length >= L.MAKS_FOTO;
    });
  }

  function tambahFoto(n, input) {
    var berkas = input.files && input.files[0];
    if (!berkas) return;
    input.disabled = true;
    galat('');
    kabar('Mengunggah foto…');
    L.perkecil(berkas).then(function (blob) { return L.unggahFoto(root.KIAuth.klien(), data, n, blob); }).then(function (f) {
      foto.push(f);
      gambarFoto();
      kabar('Foto tersimpan.');
    }).catch(function (e) { kabar(''); galat('Foto gagal diunggah. ' + L.pesanGalat(e)); }).then(function () {
      input.disabled = false;
      input.value = '';
    });
  }

  function gambarStatus() {
    var l = data.laporan, status = l ? l.status : 'belum', ubah = L.bisaDiubah(l);
    $('l-status').textContent = L.namaStatus(status);
    $('l-status').className = 'lencana lencana--' + L.STATUS[status][1];
    $('l-batas').textContent = data.batas ? 'Batas pengumpulan: ' + I.tanggalTampil(data.batas) + '.' : '';
    $('l-catatan').hidden = !(l && l.catatan);
    $('l-catatan-isi').textContent = (l && l.catatan) || '';
    $('l-kunci').hidden = ubah;
    $('l-kunci').textContent = status === 'diterima' ? 'Laporan sudah diterima wali kelas.' : 'Laporan sudah dikirim dan sedang menunggu diperiksa wali kelas, jadi tidak bisa diubah.';
    $('l-siap').hidden = L.tempatSiap(data.tempat);
    $('l-simpan').hidden = $('l-kirim').hidden = !ubah;
    $('l-pdf').hidden = !l;
    L.KUNCI.forEach(function (k) { $('l-' + k).readOnly = !ubah; });
    gambarFoto();
  }

  function tandai(kosong) {
    L.KUNCI.forEach(function (k) {
      var salah = kosong.indexOf(k) !== -1;
      $('el-' + k).textContent = salah ? 'Wajib diisi sebelum dikirim.' : '';
      $('el-' + k).hidden = !salah;
      $('l-' + k).setAttribute('aria-invalid', salah ? 'true' : 'false');
    });
  }

  function yakinKirim() {
    return new Promise(function (selesai) {
      var d = el('dialog', 'dlg kp-setuju'), jawab = false;
      d.setAttribute('aria-labelledby', 'l-yakin');
      var j = el('h2', 'dlg__judul', 'Kirim laporan?');
      j.id = 'l-yakin';
      var kaki = el('div', 'kp-setuju__aksi');
      [['Batal', false, 'tombol'], ['Ya, kirim', true, 'tombol tombol--utama']].forEach(function (x) {
        var b = el('button', x[2], x[0]);
        b.type = 'button';
        b.addEventListener('click', function () { jawab = x[1]; d.close(); });
        kaki.appendChild(b);
      });
      [j, el('p', null, 'Setelah dikirim, laporan dan foto tidak bisa diubah kecuali wali kelas meminta perbaikan.'), kaki].forEach(function (x) { d.appendChild(x); });
      d.addEventListener('close', function () { d.remove(); selesai(jawab); });
      document.body.appendChild(d);
      d.showModal();
    });
  }

  function sibuk(ya) {
    ['l-simpan', 'l-kirim', 'l-pdf'].forEach(function (id) { $(id).disabled = ya; });
    L.KUNCI.forEach(function (k) { $('l-' + k).readOnly = ya || !L.bisaDiubah(data.laporan); });
  }

  async function simpan(kirim) {
    var isian = {};
    L.KUNCI.forEach(function (k) { isian[k] = $('l-' + k).value; });
    var nilai = L.bersih(isian);
    galat('');
    kabar('');
    var kosong = kirim ? L.kurang(nilai) : [];
    tandai(kosong);
    if (kosong.length) { galat('Laporan belum lengkap: ' + kosong.length + ' isian masih kosong.'); $('l-' + kosong[0]).focus(); return; }
    if (kirim && !L.tempatSiap(data.tempat)) { galat('Laporan belum bisa dikirim karena Humas belum mengatur kedua tempat kunjungan jurusan Anda.'); return; }
    if (kirim && !(await yakinKirim())) return;
    sibuk(true);
    kabar(kirim ? 'Mengirim…' : 'Menyimpan…');
    try {
      await L.simpan(root.KIAuth.klien(), nilai, kirim);
      kotor = false;
      data.laporan = Object.assign({ catatan: '' }, data.laporan, nilai, { status: kirim ? 'terkirim' : (data.laporan ? data.laporan.status : 'draf') });
      kabar(kirim ? 'Laporan terkirim ke wali kelas.' : 'Draf tersimpan.');
    } catch (e) {
      kabar('');
      galat((kirim ? 'Laporan belum terkirim. ' : 'Draf belum tersimpan. ') + L.pesanGalat(e));
    }
    sibuk(false);
    gambarStatus();
  }

  function unduh() {
    if (kotor) { galat('Simpan draf dulu supaya PDF memuat isian terbaru.'); return; }
    if (fotoGagal) { galat('Foto belum termuat. Muat ulang halaman lalu coba lagi.'); return; }
    galat('');
    $('l-pdf').disabled = true;
    root.KILaporanPdf.unduh(data, foto).catch(function (e) {
      galat('PDF gagal dibuat. ' + ((e && e.message) || ''));
    }).then(function () { $('l-pdf').disabled = false; });
  }

  async function mulai() {
    try {
      data = await L.lihat(root.KIAuth.klien());
    } catch (e) {
      $('l-ket').textContent = L.belumDipasang(e) ? 'Laporan KI belum dibuka Humas. Cek lagi nanti.' : 'Laporan gagal dimuat. Muat ulang halaman. ' + L.pesanGalat(e);
      return;
    }
    if (!data) { $('l-ket').textContent = 'Laporan hanya untuk siswa peserta KI.'; return; }
    bangunForm();
    gambarStatus();
    $('l-ket').hidden = true;
    $('form-laporan').hidden = false;
    try { foto = await L.ambilFoto(root.KIAuth.klien(), data); } catch (e) {
      fotoGagal = true;
      galat('Foto gagal dimuat. Muat ulang halaman untuk melihat atau menambah foto.');
    }
    gambarFoto();
  }

  $('form-laporan').addEventListener('submit', function (e) { e.preventDefault(); simpan(true); });
  $('form-laporan').addEventListener('input', function (e) { if (e.target.type !== 'file') kotor = true; });
  $('l-simpan').addEventListener('click', function () { simpan(false); });
  $('l-pdf').addEventListener('click', unduh);
  root.addEventListener('beforeunload', function (e) { if (kotor) { e.preventDefault(); e.returnValue = ''; } });
  mulai();
})(window);
