/* ==========================================================================
   Detail murid (/PKL/pembimbing/siswa/?id=…): status penerjunan, kunjungan
   (termasuk sekaligus murid lain di tempat yang sama), dan kejadian penting.
   Guru hanya muridnya; murid lain = "tidak ditemukan" (dijaga RLS).
   Semua teks dari database masuk lewat textContent.
   Butuh: supabase-js, supabase-config.js, pkl-auth.js, pkl-data.js,
          pkl-monitor.js, pkl-kontrol.js, pkl-kepala.js
   ========================================================================== */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var id = new URLSearchParams(location.search).get('id');
  var URUT_KONTROL = ['buku_jurnal', 'tgl_ambil_jurnal', 'status_pkl', 'tgl_mulai_pkl', 'penyerahan_resmi',
    'tgl_penyerahan', 'mou', 'ba', 'kendala', 'tindak_lanjut'];
  var data = null;              // { murid, tempat, kunjungan, kejadian, temanSatuTempat }
  var ubahKunjungan = null;     // id kunjungan yang sedang diubah
  var ubahKejadian = null;      // id kejadian yang sedang diubah
  var pesanOk = null;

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
  function galat(pesan) { if (pesan) $('memuat').hidden = true; $('galat').textContent = pesan || ''; $('galat').hidden = !pesan; }
  function pesanForm(idEl, pesan) { $(idEl).textContent = pesan || ''; $(idEl).hidden = !pesan; }
  function tampilError(idEl, pesan) { var e = $(idEl); if (!e) return; e.textContent = pesan || ''; e.hidden = !pesan; }
  function tidakAda() { $('memuat').hidden = true; $('isi-halaman').hidden = true; $('tidak-ada').hidden = false; }
  function sibuk(tombol, ya, teksAsli) {
    tombol.disabled = ya;
    tombol.classList.toggle('is-loading', ya);
    var t = tombol.querySelector('[data-text]');
    if (t) t.textContent = ya ? 'Menyimpan…' : teksAsli;
  }

  function blok(label, teks) {
    var b = el('div', 'isi-laporan__blok');
    b.appendChild(el('h3', 'isi-laporan__label', label));
    b.appendChild(el('p', 'isi-laporan__teks', teks || '—'));
    return b;
  }

  /* ---------- Identitas & tempat ---------- */
  function renderIdentitas() {
    var m = data.murid;
    $('tidak-ada').hidden = true;
    $('memuat').hidden = true;
    $('isi-halaman').hidden = false;
    $('pdf-halaman').hidden = false;
    $('h-siswa').textContent = m.nama;
    $('identitas').textContent = [m.kelas, m.prodi, m.nis].filter(Boolean).join(' · ');
    var t = data.tempat;
    var tempat = $('tempat');
    tempat.textContent = '';
    tempat.appendChild(blok('Tempat PKL', t ? [t.nama, t.alamat].filter(Boolean).join(' — ') : 'Belum diisi'));
    tempat.appendChild(blok('Kontak dan pendamping lapangan', t ? [t.kontak, t.pendamping].filter(Boolean).join(' · ') : ''));
    tempat.appendChild(blok('BPJS (diisi panitia)', m.bpjs));
    var alasan = PKLKontrol.peringatanMurid(m, data.kunjungan, data.kejadian, hariIni());
    $('tag-perhatian').hidden = !alasan.length;
    $('alasan').hidden = !alasan.length;
    $('alasan').textContent = alasan.join('. ') + '.';
  }

  /* ---------- Status penerjunan ---------- */
  function bangunKontrol() {
    var w = $('kontrol-isi');
    w.textContent = '';
    URUT_KONTROL.forEach(function (k) {
      var def = PKLKontrol.KOLOM_GURU[k];
      var input;
      if (def.jenis === 'opsi') {
        input = el('select', 'field__input field__input--polos');
        var kosong = el('option', null, '— belum diisi —');
        kosong.value = '';
        input.appendChild(kosong);
        PKLKontrol.OPSI[def.opsi].forEach(function (o) { var opt = el('option', null, o); opt.value = o; input.appendChild(opt); });
      } else if (def.jenis === 'tanggal') {
        input = el('input', 'field__input field__input--polos');
        input.type = 'date';
      } else {
        input = el('textarea', 'field__input field__input--teks');
        input.rows = 3;
        input.maxLength = def.maks;
      }
      input.id = 'k-' + k;
      input.name = k;
      input.setAttribute('aria-describedby', 'e-k-' + k);
      var f = el('div', 'field');
      var lab = el('label', 'field__label', def.nama);
      lab.htmlFor = 'k-' + k;
      var ctl = el('div', 'field__control');
      ctl.appendChild(input);
      var err = el('p', 'field__error');
      err.id = 'e-k-' + k;
      err.hidden = true;
      f.appendChild(lab); f.appendChild(ctl); f.appendChild(err);
      w.appendChild(f);
    });
  }
  function isiKontrol() {
    URUT_KONTROL.forEach(function (k) { $('k-' + k).value = data.murid[k] || ''; });
  }

  $('form-kontrol').addEventListener('submit', function (e) {
    e.preventDefault();
    pesanForm('form-error-kontrol', '');
    $('ok-kontrol').hidden = true;
    var input = {};
    URUT_KONTROL.forEach(function (k) { input[k] = $('k-' + k).value; });
    var hasil = PKLKontrol.validasiKontrol(input);
    URUT_KONTROL.forEach(function (k) { tampilError('e-k-' + k, hasil.galat[k]); });
    if (!hasil.ok) {
      var pertama = URUT_KONTROL.filter(function (k) { return hasil.galat[k]; })[0];
      $('k-' + pertama).focus();
      return;
    }
    var tombol = $('btn-kontrol');
    sibuk(tombol, true, 'Simpan status');
    PKLData.simpanKontrol(id, hasil.nilai).then(muat).then(function () {
      $('ok-kontrol').hidden = false;
      clearTimeout(pesanOk);
      pesanOk = setTimeout(function () { $('ok-kontrol').hidden = true; }, 4000);
    }).catch(function (err) {
      pesanForm('form-error-kontrol', err && err.message ? err.message : 'Status belum bisa disimpan.');
    }).then(function () { sibuk(tombol, false, 'Simpan status'); });
  });

  /* ---------- Kunjungan ---------- */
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

  /* ---------- Kuota kunjungan & jenis (penerjunan / monitoring / penarikan) ---------- */
  function langkah(label, status) { return el('span', 'langkah langkah--' + status, label); }

  /* Nilai awal penilaian: 3 · Baik (guru tinggal mengubah bila berbeda). */
  function nilaiAwalPenilaian() {
    if (!nilaiRadio('sikap')) setRadio('sikap', 3);
    if (!nilaiRadio('kesesuaian')) setRadio('kesesuaian', 3);
  }

  function pilihJenisAwal() {
    var j = PKLMonitor.jenisAwal(data.kunjungan, hariIni());
    if (j) setRadio('jenis', j);
  }

  function renderKuota() {
    var q = PKLMonitor.kuota(data.kunjungan, ubahKunjungan);
    var w = $('kuota');
    w.textContent = '';
    var atas = el('div', 'kuota__atas');
    atas.appendChild(el('strong', null, 'Kuota kunjungan'));
    atas.appendChild(el('span', 'kuota__angka', q.terpakai + ' dari ' + q.maks));
    w.appendChild(atas);
    var bar = el('div', 'kuota__bar');
    bar.setAttribute('aria-hidden', 'true');
    var isi = el('span', 'kuota__isi');
    isi.style.width = Math.min(100, Math.round((q.terpakai / q.maks) * 100)) + '%';
    bar.appendChild(isi);
    w.appendChild(bar);
    var baris = el('div', 'langkah-baris');
    baris.appendChild(langkah('Penerjunan', q.penerjunan ? 'ok' : 'kosong'));
    baris.appendChild(langkah('Monitoring ' + q.monitoring + ' dari ' + q.maksMonitoring, q.monitoring >= q.maksMonitoring ? 'ok' : (q.monitoring ? 'jalan' : 'kosong')));
    baris.appendChild(langkah('Penarikan', q.penarikan ? 'ok' : 'kosong'));
    w.appendChild(baris);
    var p = PKLMonitor.ambilPeriode();
    w.appendChild(el('p', 'kuota__periode', 'Masa PKL: ' + tanggal(p.mulai) + ' sampai ' + tanggal(p.selesai)));

    PKLMonitor.JENIS.forEach(function (j) {
      var r = document.querySelector('input[name="jenis"][value="' + j.nilai + '"]');
      if (!r) return;
      var alasan = PKLMonitor.alasanTidakBisa(data.kunjungan, j.nilai, ubahKunjungan, hariIni());
      r.disabled = !!alasan;
      r.parentNode.title = alasan || j.ket;
      if (alasan && r.checked) r.checked = false;
    });
    var penuh = !ubahKunjungan && !PKLMonitor.jenisTersedia(data.kunjungan, undefined, hariIni()).length;
    $('btn-simpan').disabled = penuh;
    if (penuh) w.appendChild(el('p', 'kuota__penuh', q.penuh ? 'Kuota kunjungan murid ini sudah penuh.' : 'Belum ada jadwal kunjungan yang terbuka hari ini untuk murid ini. Hubungi superadmin bila jadwal perlu dibuka atau diperpanjang.'));
  }

  function renderTeman() {
    var teman = data.temanSatuTempat || [];
    var w = $('teman');
    w.textContent = '';
    var jenis = nilaiRadio('jenis') || PKLMonitor.jenisAwal(data.kunjungan, hariIni()) || 'monitoring';
    teman.forEach(function (t) {
      var lab = el('label', 'check');
      var cb = el('input');
      cb.type = 'checkbox'; cb.value = t.id; cb.name = 'teman';
      var alasan = PKLMonitor.alasanTidakBisa(t.kunjungan || [], jenis, undefined, hariIni());
      cb.disabled = !!alasan;
      lab.appendChild(cb);
      lab.appendChild(el('span', null, t.nama + ' (' + t.kelas + ')' + (alasan ? ' — ' + alasan : '')));
      w.appendChild(lab);
      w.appendChild(document.createElement('br'));
    });
    $('g-teman').hidden = !teman.length || !!ubahKunjungan;
  }

  var PER_HALAMAN = 5;
  var halRiwayat = 1;
  var halKejadian = 1;

  function renderRiwayat() {
    var w = $('riwayat');
    w.textContent = '';
    $('riwayat-kosong').hidden = data.kunjungan.length > 0;
    var pg = PKLHalaman.potong(data.kunjungan, halRiwayat, PER_HALAMAN);
    halRiwayat = pg.info.halaman;
    PKLHalaman.pasang($('riwayat-halaman'), {
      total: pg.info.total, halaman: halRiwayat, ukuran: PER_HALAMAN, satuan: 'kunjungan',
      onGanti: function (h) { halRiwayat = h; renderRiwayat(); }
    });
    var jumlah = data.kunjungan.length;
    pg.baris.forEach(function (k) {
      var b = el('div', 'isi-laporan__blok');
      var ke = jumlah - data.kunjungan.indexOf(k);
      b.appendChild(el('h3', 'isi-laporan__label', 'Kunjungan ke-' + ke + ' · ' + PKLMonitor.labelJenis(k.jenis || 'monitoring') + ' · ' + tanggal(k.tanggal) + ' · ' + PKLMonitor.labelKehadiran(k.kehadiran)));
      b.appendChild(el('p', 'isi-laporan__teks', 'Sikap: ' + PKLMonitor.labelSkala(k.sikap) + ' · Kesesuaian tugas: ' + PKLMonitor.labelSkala(k.kesesuaian)));
      if (k.catatan) b.appendChild(el('p', 'isi-laporan__teks', 'Catatan: ' + k.catatan));
      if (k.tindak_lanjut) b.appendChild(el('p', 'isi-laporan__teks', 'Tindak lanjut: ' + k.tindak_lanjut));
      if (k.bukti_path) {
        var lihat = el('button', 'link-btn', 'Lihat foto bukti');
        lihat.type = 'button';
        lihat.addEventListener('click', function () {
          var jendela = window.open('about:blank', '_blank');
          PKLData.urlBukti(k.bukti_path).then(function (u) { if (jendela) jendela.location.href = u; }).catch(function () {
            if (jendela) jendela.close();
            galat('Foto bukti belum bisa dibuka. Coba lagi.');
          });
        });
        b.appendChild(lihat);
        b.appendChild(document.createTextNode(' · '));
      }
      var ubah = el('button', 'link-btn', 'Ubah');
      ubah.type = 'button';
      ubah.addEventListener('click', function () { mulaiUbahKunjungan(k); });
      b.appendChild(ubah);
      w.appendChild(b);
    });
  }

  function kosongkanKunjungan() {
    ubahKunjungan = null;
    $('form-kunjungan').reset();
    $('f-tanggal').value = hariIni();
    ['jenis', 'tanggal', 'kehadiran', 'sikap', 'kesesuaian', 'catatan', 'tindak'].forEach(function (k) { tampilError('e-' + k, ''); });
    pesanForm('form-error', '');
    $('btn-batal').hidden = true;
    $('h-form').textContent = 'Catat kunjungan';
    sibuk($('btn-simpan'), false, 'Simpan kunjungan');
    nilaiAwalPenilaian();
    if (data) { pilihJenisAwal(); renderKuota(); renderTeman(); }
  }
  function mulaiUbahKunjungan(k) {
    ubahKunjungan = k.id;
    $('f-tanggal').value = k.tanggal;
    setRadio('jenis', k.jenis || 'monitoring');
    setRadio('kehadiran', k.kehadiran);
    setRadio('sikap', k.sikap);
    setRadio('kesesuaian', k.kesesuaian);
    $('f-catatan').value = k.catatan || '';
    $('f-tindak').value = k.tindak_lanjut || '';
    $('btn-batal').hidden = false;
    $('h-form').textContent = 'Ubah kunjungan';
    sibuk($('btn-simpan'), false, 'Simpan perubahan');
    renderKuota();
    renderTeman();
    $('f-tanggal').scrollIntoView({ behavior: 'smooth', block: 'center' });
    $('f-tanggal').focus({ preventScroll: true });
  }
  $('btn-batal').addEventListener('click', kosongkanKunjungan);

  $('form-kunjungan').addEventListener('submit', function (e) {
    e.preventDefault();
    pesanForm('form-error', '');
    var hasil = PKLMonitor.validasiKunjungan({
      tanggal: $('f-tanggal').value, jenis: nilaiRadio('jenis'), kehadiran: nilaiRadio('kehadiran'), sikap: nilaiRadio('sikap'),
      kesesuaian: nilaiRadio('kesesuaian'), catatan: $('f-catatan').value, tindak_lanjut: $('f-tindak').value
    }, hariIni(), { kunjungan: data.kunjungan, kecualiId: ubahKunjungan });
    tampilError('e-jenis', hasil.galat.jenis);
    ['tanggal', 'kehadiran', 'sikap', 'kesesuaian', 'catatan'].forEach(function (k) { tampilError('e-' + k, hasil.galat[k]); });
    tampilError('e-tindak', hasil.galat.tindak_lanjut);
    if (!hasil.ok) {
      var urut = ['jenis', 'tanggal', 'kehadiran', 'sikap', 'kesesuaian', 'catatan', 'tindak_lanjut'];
      var pertama = urut.filter(function (k) { return hasil.galat[k]; })[0];
      var sasaran = { jenis: 'g-jenis', tanggal: 'f-tanggal', kehadiran: 'g-kehadiran', sikap: 'g-sikap', kesesuaian: 'g-kesesuaian', catatan: 'f-catatan', tindak_lanjut: 'f-tindak' }[pertama];
      var f = $(sasaran);
      if (f) (f.querySelector('input') || f).focus();
      return;
    }
    var teksAsli = ubahKunjungan ? 'Simpan perubahan' : 'Simpan kunjungan';
    var dipilih = ubahKunjungan ? [] : Array.prototype.map.call(document.querySelectorAll('input[name="teman"]:checked'), function (c) { return c.value; });
    sibuk($('btn-simpan'), true, teksAsli);
    var kerja = ubahKunjungan
      ? PKLData.simpanKunjungan(id, hasil.nilai, ubahKunjungan)
      : (dipilih.length ? PKLData.simpanKunjunganBanyak([id].concat(dipilih), hasil.nilai) : PKLData.simpanKunjungan(id, hasil.nilai));
    kerja.then(muat).then(kosongkanKunjungan).catch(function (err) {
      sibuk($('btn-simpan'), false, teksAsli);
      pesanForm('form-error', err && err.message ? err.message : 'Kunjungan belum bisa disimpan.');
    });
  });

  /* ---------- Kejadian ---------- */
  function renderKejadian() {
    var w = $('daftar-kejadian');
    w.textContent = '';
    $('kejadian-kosong').hidden = data.kejadian.length > 0;
    var pg = PKLHalaman.potong(data.kejadian, halKejadian, PER_HALAMAN);
    halKejadian = pg.info.halaman;
    PKLHalaman.pasang($('kejadian-halaman'), {
      total: pg.info.total, halaman: halKejadian, ukuran: PER_HALAMAN, satuan: 'kejadian',
      onGanti: function (h) { halKejadian = h; renderKejadian(); }
    });
    pg.baris.forEach(function (k) {
      var b = el('div', 'isi-laporan__blok');
      b.appendChild(el('h3', 'isi-laporan__label', tanggal(k.tanggal) + ' · ' + k.status + (k.butuh_bantuan ? ' · Butuh bantuan panitia' : '')));
      b.appendChild(el('p', 'isi-laporan__teks', 'Kejadian: ' + k.kejadian));
      if (k.tindakan) b.appendChild(el('p', 'isi-laporan__teks', 'Tindakan: ' + k.tindakan));
      if (k.tanggapan_panitia) b.appendChild(el('p', 'isi-laporan__teks', 'Tanggapan panitia: ' + k.tanggapan_panitia));
      var ubah = el('button', 'link-btn', 'Ubah');
      ubah.type = 'button';
      ubah.addEventListener('click', function () { mulaiUbahKejadian(k); });
      b.appendChild(ubah);
      w.appendChild(b);
    });
  }
  function kosongkanKejadian() {
    ubahKejadian = null;
    $('form-kejadian').reset();
    $('fk-tanggal').value = hariIni();
    ['tanggal', 'kejadian', 'tindakan'].forEach(function (k) { tampilError('ek-' + k, ''); });
    pesanForm('form-error-kejadian', '');
    $('btn-batal-kejadian').hidden = true;
    sibuk($('btn-kejadian'), false, 'Simpan kejadian');
  }
  function mulaiUbahKejadian(k) {
    ubahKejadian = k.id;
    $('fk-tanggal').value = k.tanggal;
    $('fk-kejadian').value = k.kejadian || '';
    $('fk-tindakan').value = k.tindakan || '';
    $('fk-bantuan').checked = !!k.butuh_bantuan;
    $('btn-batal-kejadian').hidden = false;
    sibuk($('btn-kejadian'), false, 'Simpan perubahan');
    $('fk-tanggal').scrollIntoView({ behavior: 'smooth', block: 'center' });
    $('fk-kejadian').focus({ preventScroll: true });
  }
  $('btn-batal-kejadian').addEventListener('click', kosongkanKejadian);

  $('form-kejadian').addEventListener('submit', function (e) {
    e.preventDefault();
    pesanForm('form-error-kejadian', '');
    var hasil = PKLKontrol.validasiKejadian({
      tanggal: $('fk-tanggal').value, kejadian: $('fk-kejadian').value,
      tindakan: $('fk-tindakan').value, butuh_bantuan: $('fk-bantuan').checked
    }, hariIni());
    ['tanggal', 'kejadian', 'tindakan'].forEach(function (k) { tampilError('ek-' + k, hasil.galat[k]); });
    if (!hasil.ok) {
      var pertama = ['tanggal', 'kejadian', 'tindakan'].filter(function (k) { return hasil.galat[k]; })[0];
      $('fk-' + pertama).focus();
      return;
    }
    var teksAsli = ubahKejadian ? 'Simpan perubahan' : 'Simpan kejadian';
    sibuk($('btn-kejadian'), true, teksAsli);
    PKLData.simpanKejadian(id, hasil.nilai, ubahKejadian).then(muat).then(kosongkanKejadian).catch(function (err) {
      sibuk($('btn-kejadian'), false, teksAsli);
      pesanForm('form-error-kejadian', err && err.message ? err.message : 'Kejadian belum bisa disimpan.');
    });
  });

  /* ---------- Muat & mulai ---------- */
  function muat() {
    return PKLData.ambilSiswa(id).then(function (hasil) {
      if (!hasil) return tidakAda();
      data = hasil;
      renderIdentitas();
      isiKontrol();
      renderTeman();
      renderRiwayat();
      renderKejadian();
      if (!ubahKunjungan && !nilaiRadio('jenis')) pilihJenisAwal();
      if (!ubahKunjungan) nilaiAwalPenilaian();
      renderKuota();
      renderTeman();
    });
  }

  /* ---------- Unduh PDF: kartu monitoring satu murid (semua data dari database) ---------- */
  var namaSaya = '', peranSaya = '';
  var timerKabarPdf = null;

  function teksTgl(iso) { return iso ? PKLSaring.tglId(String(iso).slice(0, 10)) : ''; }

  function pesanPdf(teks, err) {
    if (err) { galat(teks); return; }
    galat('');
    var k = $('kabar');
    k.textContent = teks;
    k.hidden = false;
    clearTimeout(timerKabarPdf);
    timerKabarPdf = setTimeout(function () { k.hidden = true; }, 6000);
  }

  function ambilPdf() {
    var L = window.PKLLaporan;
    var m = data.murid, t = data.tempat, hari = L.hariIniLokal();
    var ks = data.kunjungan.slice().sort(function (a, b) { return String(a.tanggal).localeCompare(String(b.tanggal)); });
    var kej = data.kejadian.slice().sort(function (a, b) { return String(a.tanggal).localeCompare(String(b.tanggal)); });
    var q = PKLMonitor.kuota(ks);
    var alasan = PKLKontrol.peringatanMurid(m, ks, kej, hari);
    var kv = function (judul, baris) { return Object.assign({ judul: judul }, L.bagianTabel({ kepala: ['Keterangan', 'Isi'], baris: baris, nomor: false, lebar: [52] })); };
    var bagian = [{ kartu: [['Kunjungan', q.terpakai + ' dari ' + q.maks], ['Monitoring', q.monitoring + ' dari ' + q.maksMonitoring], ['Penerjunan', q.penerjunan ? 'Sudah' : 'Belum', !q.penerjunan], ['Penarikan', q.penarikan ? 'Sudah' : 'Belum']] }];
    if (alasan.length) bagian.push({ catatan: 'Perlu perhatian: ' + alasan.join('; ') + '.' });
    bagian.push(kv('Identitas dan tempat PKL', [
      ['Nama', m.nama], ['Kelas', m.kelas || ''], ['Prodi', m.prodi || ''], ['NIS', m.nis || ''], ['Tempat PKL', t ? t.nama : 'Belum diisi'],
      ['Alamat', t && t.alamat || ''], ['Kontak', t && t.kontak || ''], ['Pendamping lapangan', t && t.pendamping || ''], ['BPJS (diisi panitia)', m.bpjs || '']
    ]));
    bagian.push(kv('Status penerjunan', URUT_KONTROL.map(function (k) {
      var def = PKLKontrol.KOLOM_GURU[k];
      return [def.nama, def.jenis === 'tanggal' ? teksTgl(m[k]) : (m[k] || '')];
    })));
    bagian.push(Object.assign({ judul: 'Riwayat kunjungan' }, L.bagianTabel({
      kepala: ['Tanggal', 'Jenis', 'Kehadiran', 'Penilaian', 'Catatan dan tindak lanjut'],
      baris: ks.map(function (k) {
        return [teksTgl(k.tanggal), PKLMonitor.labelJenis(k.jenis || 'monitoring'), PKLMonitor.labelKehadiran(k.kehadiran),
          'Sikap: ' + PKLMonitor.labelSkala(k.sikap) + '\nKesesuaian: ' + PKLMonitor.labelSkala(k.kesesuaian),
          [k.catatan, k.tindak_lanjut ? 'Tindak lanjut: ' + k.tindak_lanjut : ''].filter(Boolean).join('\n')];
      }),
      rata: ['tengah', 'kiri', 'kiri', 'kiri', 'kiri'], lebar: [22, 24, 24, 38], kosong: 'Belum pernah dikunjungi.'
    })));
    bagian.push(Object.assign({ judul: 'Kejadian penting' }, L.bagianTabel({
      kepala: ['Tanggal', 'Kejadian', 'Tindakan', 'Bantuan', 'Status', 'Tanggapan panitia'],
      baris: kej.map(function (k) { return [teksTgl(k.tanggal), k.kejadian || '', k.tindakan || '', k.butuh_bantuan ? 'Ya' : '-', k.status || '', k.tanggapan_panitia || '']; }),
      rata: ['tengah', 'kiri', 'kiri', 'tengah', 'tengah', 'kiri'], lebar: [22, 44, 40, 16, 18], warna: { status: 4 }, kosong: 'Belum ada kejadian tercatat.'
    })));
    var pembimbing = peranSaya === 'pembimbing';
    return PKLData.muatPeriode().catch(function () { return null; }).then(function (p) {
      return {
        spec: {
          id: 'murid-' + m.nama, judul: 'Kartu Monitoring Murid', orientasi: 'portrait', subjudul: [m.nama, m.kelas, m.prodi].filter(Boolean).join(' · '),
          info: [pembimbing ? 'Pembimbing: ' + namaSaya : '', t ? 'Tempat PKL: ' + t.nama : ''], bagian: bagian
        },
        opsi: { hariIni: hari, periode: L.periodeDari(p), oleh: namaSaya, pengesahan: pembimbing ? L.pengesahanPembimbing(namaSaya, hari) : undefined }
      };
    });
  }
  if (window.PKLLaporan) window.PKLLaporan.hubungkanTombol($('pdf-halaman'), ambilPdf, pesanPdf);

  bangunKontrol();
  bangunPilihan('g-jenis', 'jenis', PKLMonitor.JENIS.map(function (j) { return { nilai: j.nilai, label: j.label }; }));
  /* Tanggal kunjungan mengikuti jadwal jenis yang dipilih (diatur superadmin). */
  function aturTanggalJadwal() {
    var j = nilaiRadio('jenis') || 'monitoring';
    var urutan = 0;
    if (j === 'monitoring' && data) urutan = PKLMonitor.kuota(data.kunjungan, ubahKunjungan).monitoring + 1;
    var w = PKLMonitor.jendela(j, urutan);
    var maks = hariIni() < w.selesai ? hariIni() : w.selesai;
    var f = $('f-tanggal');
    f.min = w.mulai;
    f.max = maks;
    if (!ubahKunjungan && f.value && (f.value < w.mulai || f.value > maks)) f.value = hariIni() < w.mulai ? w.mulai : maks;
    var b = $('f-tanggal-jadwal');
    if (b) { b.hidden = !w.khusus; b.textContent = w.khusus ? 'Jadwal ' + j + (urutan ? ' ke-' + urutan : '') + ': ' + w.mulai.split('-').reverse().join('/') + ' sampai ' + w.selesai.split('-').reverse().join('/') + '.' : ''; }
  }

  $('g-jenis').addEventListener('change', function () { aturTanggalJadwal(); if (data) renderTeman(); });
  bangunPilihan('g-kehadiran', 'kehadiran', PKLMonitor.KEHADIRAN.map(function (k) { return { nilai: k.nilai, label: k.label }; }));
  bangunPilihan('g-sikap', 'sikap', skalaOpsi());
  bangunPilihan('g-kesesuaian', 'kesesuaian', skalaOpsi());
  $('f-tanggal').max = hariIni();
  $('f-tanggal').value = hariIni();
  $('fk-tanggal').max = hariIni();
  $('fk-tanggal').value = hariIni();

  PKLAuth.wajibPeran(['pembimbing', 'admin']).then(function (profil) {
    PKLKepala.pasang(profil);
    namaSaya = profil.nama || '';
    peranSaya = profil.peran;
    if (!id) return tidakAda();
    return PKLData.muatPeriode().catch(function () { return null; }).then(function () {
      var p = PKLMonitor.ambilPeriode();
      $('f-tanggal').min = p.mulai;
      $('f-tanggal').max = hariIni() < p.selesai ? hariIni() : p.selesai;
      aturTanggalJadwal();
      return muat();
    });
  }).catch(function (err) {
    if (/uuid|invalid input/i.test(err && err.message)) return tidakAda();
    galat('Data murid belum bisa dimuat. Periksa koneksi Anda lalu muat ulang halaman.');
  });
})();
