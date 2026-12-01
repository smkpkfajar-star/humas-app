/* ==========================================================================
   Formulir "Catat kunjungan" satu layar — window.PKLCatat.buka(opsi)
   Dipakai di beranda guru dan tabel kunjungan. Satu kunjungan untuk satu tempat PKL:
   tanggal, jenis (otomatis), murid yang dikunjungi, kehadiran, dua penilaian, catatan.
   Kuota dan urutan diperiksa per murid sebelum menyimpan; database tetap penjaga akhir.
   Semua teks dari database lewat textContent.
   opsi: { grup: {tempat, items:[{murid, kunjungan}]}, peran, hariIni, onSelesai(jumlah) }
   Butuh: pkl-monitor.js, pkl-data.js, pkl-draf.js
   ========================================================================== */
(function (root) {
  'use strict';

  var urutan = 0;

  function el(tag, kelas, teks) {
    var e = document.createElement(tag);
    if (kelas) e.className = kelas;
    if (teks != null) e.textContent = teks;
    return e;
  }

  var BATAS_FOTO_BARU = 15 * 60 * 1000; /* foto bukti maksimal 15 menit sebelum dikirim */

  function hariIniLokal() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /** Pilihan satu-ketukan (radio bergaya segmen). -> { kotak, nilai(), pasang(n) } */
  function segmen(nama, label, opsi, awal, kelasTambah) {
    var kotak = el('div', 'field field--lebar');
    var id = 'cat-' + nama;
    kotak.appendChild(el('span', 'field__label', label));
    var set = el('fieldset', 'seg ' + (kelasTambah || ''));
    set.setAttribute('role', 'radiogroup');
    set.setAttribute('aria-label', label);
    opsi.forEach(function (o) {
      var lab = el('label', 'seg__opt');
      var inp = el('input');
      inp.type = 'radio';
      inp.name = id;
      inp.value = String(o[0]);
      if (String(o[0]) === String(awal)) inp.checked = true;
      lab.appendChild(inp);
      lab.appendChild(el('span', null, o[1]));
      set.appendChild(lab);
    });
    kotak.appendChild(set);
    var galat = el('p', 'field__error');
    galat.hidden = true;
    kotak.appendChild(galat);
    return {
      kotak: kotak, galat: galat,
      nilai: function () { var r = set.querySelector('input:checked'); return r ? r.value : ''; },
      fokus: function () { var r = set.querySelector('input'); if (r) r.focus(); },
      pasang: function (v) { var rs = set.querySelectorAll('input'); for (var i = 0; i < rs.length; i++) rs[i].checked = String(rs[i].value) === String(v); }
    };
  }

  function buka(o) {
    var g = o.grup;
    var peran = o.peran || 'pembimbing';
    var hariIni = o.hariIni || hariIniLokal();
    var periode = PKLMonitor.ambilPeriode();
    var nomorDlg = ++urutan;
    var namaTempat = (g.tempat && g.tempat.nama) || 'tempat ini';

    var dlg = el('dialog', 'dlg');
    dlg.setAttribute('aria-labelledby', 'cat-judul-' + nomorDlg);
    var kep = el('div', 'dlg__kepala');
    var judulWadah = el('div');
    var h = el('h2', 'dlg__judul', 'Catat kunjungan');
    h.id = 'cat-judul-' + nomorDlg;
    judulWadah.appendChild(h);
    judulWadah.appendChild(el('p', 'dlg__sub', namaTempat));
    kep.appendChild(judulWadah);
    dlg.appendChild(kep);
    dlg.addEventListener('close', function () { dlg.remove(); });

    var form = el('form', 'dlg__isi');
    form.noValidate = true;

    /* ----- tanggal + jenis ----- */
    var hitungAwal = {};
    g.items.forEach(function (it) { var j = PKLMonitor.jenisAwal(it.kunjungan, hariIni); if (j) hitungAwal[j] = (hitungAwal[j] || 0) + 1; });
    var awalJenis = Object.keys(hitungAwal).sort(function (a, b) { return hitungAwal[b] - hitungAwal[a]; })[0] || 'monitoring';

    var kTgl = el('div', 'field');
    kTgl.appendChild(el('label', 'field__label', 'Tanggal kunjungan'));
    var tgl = el('input', 'field__input field__input--polos');
    tgl.type = 'date';
    tgl.id = 'cat-tgl-' + nomorDlg;
    kTgl.firstChild.setAttribute('for', tgl.id);
    var batas = hariIni < periode.selesai ? hariIni : periode.selesai;
    tgl.min = periode.mulai;
    tgl.max = batas;
    tgl.value = hariIni < periode.mulai ? periode.mulai : batas;
    kTgl.appendChild(tgl);
    var bantuTgl = el('p', 'field__bantu');
    bantuTgl.hidden = true;
    kTgl.appendChild(bantuTgl);
    var eTgl = el('p', 'field__error');
    eTgl.hidden = true;
    kTgl.appendChild(eTgl);
    form.appendChild(kTgl);

    /* Jenis kunjungan tidak dipilih guru: mengikuti jadwal yang sedang aktif (select ini hanya penampung nilai). */
    var jenis = el('select');
    PKLMonitor.JENIS.forEach(function (j) { var op = el('option', null, j.label); op.value = j.nilai; jenis.appendChild(op); });
    jenis.value = awalJenis;
    var kJenis = el('div', 'field');
    kJenis.appendChild(el('span', 'field__label', 'Jenis kunjungan'));
    var infoJenis = el('p', 'field__nilai');
    infoJenis.setAttribute('role', 'status');
    kJenis.appendChild(infoJenis);
    form.appendChild(kJenis);

    /* ----- murid yang dikunjungi ----- */
    var set = el('fieldset', 'field field--lebar tempat__pilih');
    set.appendChild(el('legend', 'field__label', 'Murid yang dikunjungi'));
    var cek = [], teksCek = [];
    g.items.forEach(function (it) {
      var baris = el('label', 'field__cek');
      var cb = el('input');
      cb.type = 'checkbox';
      cb.value = it.murid.id;
      var teks = document.createTextNode('');
      baris.appendChild(cb);
      baris.appendChild(teks);
      set.appendChild(baris);
      cek.push(cb);
      teksCek.push(teks);
    });
    var semuaBtn = el('button', 'link-btn');
    semuaBtn.type = 'button';
    function labelSemua() {
      var aktif = cek.filter(function (c) { return !c.disabled; });
      semuaBtn.textContent = aktif.length && aktif.every(function (c) { return c.checked; }) ? 'Kosongkan semua' : 'Pilih semua';
      semuaBtn.hidden = aktif.length < 2;
    }
    function segarkan(ulang) {
      var j = jenis.value;
      g.items.forEach(function (it, i) {
        var q = PKLMonitor.kuota(it.kunjungan);
        var alasan = j ? PKLMonitor.alasanTidakBisa(it.kunjungan, j, undefined, hariIni) : '';
        cek[i].disabled = !!alasan;
        if (alasan) cek[i].checked = false; else if (ulang) cek[i].checked = true;
        teksCek[i].nodeValue = ' ' + it.murid.nama + ' (' + it.murid.kelas + ') — ' + (alasan || q.terpakai + ' dari ' + q.maks + ' kunjungan');
      });
      /* Jenis yang jadwalnya belum dibuka / sudah ditutup (atau kuotanya habis) untuk semua murid tidak bisa dipilih. */
      var adaJenis = false;
      Array.prototype.forEach.call(jenis.options, function (op) {
        var alasanSemua = g.items.map(function (it) { return PKLMonitor.alasanTidakBisa(it.kunjungan, op.value, undefined, hariIni); });
        var tutup = alasanSemua.every(function (a) { return !!a; });
        op.disabled = tutup;
        op.title = tutup ? alasanSemua[0] : '';
        if (!tutup) adaJenis = true;
      });
      var pilihTutup = jenis.options[jenis.selectedIndex] && jenis.options[jenis.selectedIndex].disabled;
      if (pilihTutup && adaJenis) {
        for (var oi = 0; oi < jenis.options.length; oi++) if (!jenis.options[oi].disabled) { jenis.selectedIndex = oi; break; }
        return segarkan(true);
      }
      var bisa = cek.some(function (c) { return !c.disabled; });
      if (ePilih) {
        ePilih.hidden = bisa;
        if (!bisa) ePilih.textContent = 'Tidak ada jadwal kunjungan yang terbuka hari ini untuk murid di tempat ini. Hubungi superadmin bila jadwal perlu dibuka atau diperpanjang.';
        else if (ePilih.textContent.indexOf('Tidak ada jadwal') === 0) ePilih.textContent = '';
      }
      if (simpan) simpan.disabled = !bisa;
      var terpilih = g.items.filter(function (it, i) { return !cek[i].disabled; })[0];
      var nomorMon = terpilih && jenis.value === 'monitoring' ? PKLMonitor.kuota(terpilih.kunjungan).monitoring + 1 : 0;
      infoJenis.textContent = bisa ? PKLMonitor.namaJadwal({ jenis: jenis.value, urutan: nomorMon }) + ' (sesuai jadwal yang sedang aktif)' : 'Tidak ada jadwal yang aktif hari ini';
      labelSemua();
    }
    semuaBtn.addEventListener('click', function () {
      var aktif = cek.filter(function (c) { return !c.disabled; });
      var penuh = aktif.every(function (c) { return c.checked; });
      aktif.forEach(function (c) { c.checked = !penuh; });
      labelSemua();
    });
    cek.forEach(function (c) { c.addEventListener('change', function () { labelSemua(); aturTanggal(); }); });
    /* Tanggal mengikuti jadwal jenis kunjungan yang diatur superadmin (monitoring: per urutan, per murid terpilih). */
    function aturTanggal() {
      var j = jenis.value, daftar = [];
      if (j === 'monitoring') {
        g.items.forEach(function (it, i) {
          if (cek[i].disabled || !cek[i].checked) return;
          var q = PKLMonitor.kuota(it.kunjungan);
          daftar.push({ urutan: q.monitoring + 1, w: PKLMonitor.jendela('monitoring', q.monitoring + 1) });
        });
        if (!daftar.length) daftar.push({ urutan: 0, w: PKLMonitor.jendela('monitoring', 0) });
      } else daftar.push({ urutan: 0, w: PKLMonitor.jendela(j) });
      var mulai = daftar.map(function (x) { return x.w.mulai; }).sort()[0];
      var selesai = daftar.map(function (x) { return x.w.selesai; }).sort().slice(-1)[0];
      var khusus = daftar.some(function (x) { return x.w.khusus; });
      var maks = hariIni < selesai ? hariIni : selesai;
      tgl.min = mulai;
      tgl.max = maks;
      if (tgl.value && (tgl.value < mulai || tgl.value > maks)) tgl.value = hariIni < mulai ? mulai : maks;
      var fmt = function (t) { return t.split('-').reverse().join('/'); };
      var unik = {};
      daftar.forEach(function (x) { unik[(x.urutan || 0) + '|' + x.w.mulai + '|' + x.w.selesai] = x; });
      var baris = Object.keys(unik).map(function (k) { return unik[k]; }).filter(function (x) { return x.w.khusus; }).map(function (x) {
        return 'Jadwal ' + (PKLMonitor.labelJenis(j) || '').toLowerCase() + (x.urutan ? ' ke-' + x.urutan : '') + ': ' + fmt(x.w.mulai) + ' sampai ' + fmt(x.w.selesai) + '.';
      });
      bantuTgl.hidden = !khusus || !baris.length;
      bantuTgl.textContent = baris.join(' ');
    }
    jenis.addEventListener('change', function () { segarkan(true); aturTanggal(); });
    set.appendChild(semuaBtn);
    var ePilih = el('p', 'field__error');
    ePilih.hidden = true;
    set.appendChild(ePilih);
    form.appendChild(set);
    segarkan(true);
    aturTanggal();

    /* ----- kehadiran & penilaian: satu ketukan ----- */
    var sKehadiran = segmen('kehadiran-' + nomorDlg, 'Kehadiran murid saat dikunjungi',
      PKLMonitor.KEHADIRAN.map(function (x) { return [x.nilai, x.label]; }), 'hadir', 'seg--4');
    form.appendChild(sKehadiran.kotak);
    var skala = [1, 2, 3, 4].map(function (n) { return [n, n + ' · ' + PKLMonitor.SKALA[n]]; });
    var sSikap = segmen('sikap-' + nomorDlg, 'Sikap dan disiplin murid', skala, 3, 'seg--4');
    form.appendChild(sSikap.kotak);
    var sKes = segmen('kes-' + nomorDlg, 'Kesesuaian tugas dengan kompetensi', skala, 3, 'seg--4');
    form.appendChild(sKes.kotak);

    /* ----- catatan ----- */
    var kCat = el('div', 'field field--lebar');
    var labCat = el('label', 'field__label', 'Catatan (boleh dikosongkan)');
    var cat = el('textarea', 'field__input field__input--teks');
    cat.id = 'cat-cat-' + nomorDlg;
    labCat.setAttribute('for', cat.id);
    cat.rows = 3;
    cat.maxLength = PKLMonitor.MAKS_CATATAN;
    cat.placeholder = 'Apa yang dilihat dan dibicarakan saat kunjungan';
    kCat.appendChild(labCat);
    kCat.appendChild(cat);
    var eCat = el('p', 'field__error');
    eCat.hidden = true;
    kCat.appendChild(eCat);
    form.appendChild(kCat);

    var kTin = el('div', 'field field--lebar');
    var labTin = el('label', 'field__label', 'Tindak lanjut (boleh dikosongkan)');
    var tin = el('textarea', 'field__input field__input--teks');
    tin.id = 'cat-tin-' + nomorDlg;
    labTin.setAttribute('for', tin.id);
    tin.rows = 2;
    tin.maxLength = PKLMonitor.MAKS_TINDAK;
    tin.placeholder = 'Mis. perlu dikunjungi lagi, menghubungi orang tua';
    kTin.appendChild(labTin);
    kTin.appendChild(tin);
    var eTin = el('p', 'field__error');
    eTin.hidden = true;
    kTin.appendChild(eTin);
    form.appendChild(kTin);

    /* ----- foto bukti (opsional) ----- */
    var buktiPath = ''; /* foto yang sudah terunggah (dipakai ulang bila simpan gagal lalu dicoba lagi) */
    var kFoto = el('div', 'field field--lebar');
    var labFoto = el('label', 'field__label', 'Foto bukti kunjungan (diambil langsung dengan kamera)');
    var foto = el('input', 'foto-bukti__input');
    foto.type = 'file';
    foto.accept = 'image/*';
    foto.setAttribute('capture', 'environment'); /* HP membuka kamera, bukan galeri */
    foto.id = 'cat-foto-' + nomorDlg;
    labFoto.setAttribute('for', foto.id);
    var pratinjau = el('img', 'foto-bukti__img');
    pratinjau.alt = 'Pratinjau foto bukti';
    pratinjau.hidden = true;
    var urlPratinjau = '';
    var hapusFoto = el('button', 'link-btn', 'Hapus foto');
    hapusFoto.type = 'button';
    hapusFoto.hidden = true;
    var eFoto = el('p', 'field__error');
    eFoto.hidden = true;
    function resetFoto() {
      if (urlPratinjau) { URL.revokeObjectURL(urlPratinjau); urlPratinjau = ''; }
      foto.value = '';
      pratinjau.hidden = true;
      pratinjau.removeAttribute('src');
      hapusFoto.hidden = true;
      buktiPath = '';
    }
    foto.addEventListener('change', function () {
      var f = foto.files && foto.files[0];
      buktiPath = '';
      if (urlPratinjau) { URL.revokeObjectURL(urlPratinjau); urlPratinjau = ''; }
      if (!f) { resetFoto(); return; }
      if (!/^image\//.test(f.type)) { resetFoto(); tampil(eFoto, 'Berkas harus berupa foto.'); return; }
      /* bukti harus foto baru: berkas dari galeri (lama) ditolak */
      if (f.lastModified && Date.now() - f.lastModified > BATAS_FOTO_BARU) { resetFoto(); tampil(eFoto, 'Foto harus diambil langsung sekarang dengan kamera, bukan dipilih dari galeri.'); return; }
      if (f.size > 20 * 1024 * 1024) { resetFoto(); tampil(eFoto, 'Foto terlalu besar (maksimal 20 MB).'); return; }
      tampil(eFoto, '');
      urlPratinjau = URL.createObjectURL(f);
      pratinjau.src = urlPratinjau;
      pratinjau.hidden = false;
      hapusFoto.hidden = false;
    });
    hapusFoto.addEventListener('click', resetFoto);
    kFoto.appendChild(labFoto);
    kFoto.appendChild(foto);
    kFoto.appendChild(pratinjau);
    kFoto.appendChild(hapusFoto);
    kFoto.appendChild(eFoto);
    form.appendChild(kFoto);
    dlg.addEventListener('close', function () { if (urlPratinjau) URL.revokeObjectURL(urlPratinjau); });

    /* ----- draf: isian disimpan di HP selama diketik, dipulihkan saat dibuka lagi ----- */
    var kunciDraf = root.PKLDraf ? PKLDraf.kunci(g.kunci || (g.tempat && g.tempat.id) || 'umum') : '';
    var berubah = false, penundaDraf = null;
    function kumpulDraf() {
      return {
        tanggal: tgl.value, jenis: jenis.value, kehadiran: sKehadiran.nilai(), sikap: sSikap.nilai(), kesesuaian: sKes.nilai(),
        murid: cek.filter(function (c) { return c.checked; }).map(function (c) { return c.value; }), catatan: cat.value, tindak_lanjut: tin.value
      };
    }
    function simpanDraf() { if (kunciDraf && berubah) PKLDraf.simpan(kunciDraf, kumpulDraf()); }
    function tandaiDraf() {
      berubah = true;
      clearTimeout(penundaDraf);
      penundaDraf = setTimeout(simpanDraf, 400);
    }
    var infoDraf = null;
    if (kunciDraf) {
      var draf = PKLDraf.sanitasi(PKLDraf.muat(kunciDraf), {
        jenis: PKLMonitor.JENIS.map(function (j) { return j.nilai; }), kehadiran: PKLMonitor.KEHADIRAN.map(function (x) { return x.nilai; }),
        skala: ['1', '2', '3', '4'], murid: g.items.map(function (it) { return it.murid.id; }),
        tanggalMin: periode.mulai, tanggalMaks: batas, maksCatatan: PKLMonitor.MAKS_CATATAN, maksTindak: PKLMonitor.MAKS_TINDAK
      });
      if (draf) {
        if (draf.tanggal) tgl.value = draf.tanggal;
        if (draf.murid) cek.forEach(function (c) { if (!c.disabled) c.checked = draf.murid.indexOf(c.value) !== -1; });
        labelSemua();
        if (draf.kehadiran) sKehadiran.pasang(draf.kehadiran);
        if (draf.sikap) sSikap.pasang(draf.sikap);
        if (draf.kesesuaian) sKes.pasang(draf.kesesuaian);
        if (draf.catatan) cat.value = draf.catatan;
        if (draf.tindak_lanjut) tin.value = draf.tindak_lanjut;
        infoDraf = el('p', 'draf-info', 'Isian sebelumnya dipulihkan dari HP Anda. ');
        var mulaiBaru = el('button', 'link-btn', 'Mulai dari awal');
        mulaiBaru.type = 'button';
        mulaiBaru.addEventListener('click', function () { PKLDraf.hapus(kunciDraf); dlg.close(); buka(o); });
        infoDraf.appendChild(mulaiBaru);
        form.insertBefore(infoDraf, form.firstChild);
      }
    }
    form.addEventListener('input', tandaiDraf);
    form.addEventListener('change', tandaiDraf);

    var galat = el('p', 'form-error', '');
    galat.hidden = true;
    galat.setAttribute('role', 'alert');
    form.appendChild(galat);

    var kaki = el('div', 'dlg__kaki');
    var batal = el('button', 'tombol', 'Batal');
    batal.type = 'button';
    batal.addEventListener('click', function () { dlg.close(); });
    var simpan = el('button', 'tombol tombol--utama', 'Simpan kunjungan');
    simpan.type = 'submit';
    kaki.appendChild(batal);
    kaki.appendChild(simpan);
    form.appendChild(kaki);
    dlg.appendChild(form);

    function tampil(p, pesan) { p.textContent = pesan || ''; p.hidden = !pesan; }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var input = {
        tanggal: tgl.value, jenis: jenis.value, kehadiran: sKehadiran.nilai(), sikap: sSikap.nilai(),
        kesesuaian: sKes.nilai(), catatan: cat.value, tindak_lanjut: tin.value
      };
      var v = PKLMonitor.validasiKunjungan(input, hariIni, { kunjungan: [] });
      tampil(eTgl, v.galat.tanggal);
      tampil(sKehadiran.galat, v.galat.kehadiran);
      tampil(sSikap.galat, v.galat.sikap);
      tampil(sKes.galat, v.galat.kesesuaian);
      tampil(eCat, v.galat.catatan);
      tampil(eTin, v.galat.tindak_lanjut);
      var ids = cek.filter(function (c) { return c.checked; }).map(function (c) { return c.value; });
      tampil(ePilih, ids.length ? '' : 'Pilih minimal satu murid.');
      if (v.galat.jenis) { tampil(galat, v.galat.jenis); }
      var urutFokus = [['tanggal', tgl], ['kehadiran', sKehadiran], ['sikap', sSikap], ['kesesuaian', sKes], ['catatan', cat], ['tindak_lanjut', tin]];
      for (var i = 0; i < urutFokus.length; i++) {
        if (v.galat[urutFokus[i][0]]) { var t = urutFokus[i][1]; (t.fokus || t.focus).call(t); return; }
      }
      if (!ids.length) { cek[0].focus(); return; }
      if (v.galat.jenis) return;

      /* tiap murid terpilih diperiksa terhadap kuota dan urutannya sendiri */
      var masalah = [];
      g.items.forEach(function (it) {
        if (ids.indexOf(it.murid.id) === -1) return;
        var r = PKLMonitor.validasiKunjungan(input, hariIni, { kunjungan: it.kunjungan });
        if (r.galat.tanggal || r.galat.jenis) masalah.push(it.murid.nama + ': ' + (r.galat.jenis || r.galat.tanggal));
      });
      if (masalah.length) { tampil(galat, masalah.join(' · ')); return; }

      tampil(galat, '');
      if (root.navigator && root.navigator.onLine === false) {
        /* tanpa foto: masuk antrean dan terkirim otomatis saat ada sinyal; dengan foto: foto belum bisa dikirim, isian disimpan sebagai draf */
        var adaFoto = !!(foto.files && foto.files[0]) || !!buktiPath;
        if (!adaFoto && root.PKLDraf && PKLDraf.antre) {
          var peta = null;
          if (peran === 'admin') { peta = {}; g.items.forEach(function (it) { peta[it.murid.id] = it.murid.pembimbing_id; }); }
          if (PKLDraf.antre({ ids: ids, nilai: v.nilai, atasNama: peta })) {
            clearTimeout(penundaDraf);
            if (kunciDraf) PKLDraf.hapus(kunciDraf);
            dlg.close();
            if (o.onAntre) o.onAntre(ids.length, namaTempat);
            return;
          }
        }
        berubah = true;
        simpanDraf();
        tampil(galat, adaFoto ? 'Tidak ada sinyal. Foto belum bisa dikirim; isian tersimpan di HP, kirim lagi saat sinyal sudah ada.' : 'Tidak ada koneksi internet. Isian Anda tersimpan di HP; kirim lagi saat sinyal sudah ada.');
        return;
      }
      simpan.disabled = true;
      batal.disabled = true;
      simpan.textContent = 'Menyimpan…';
      var atasNama = null;
      if (peran === 'admin') {
        atasNama = {};
        g.items.forEach(function (it) { atasNama[it.murid.id] = it.murid.pembimbing_id; });
      }
      var berkas = foto.files && foto.files[0];
      var siap = buktiPath ? Promise.resolve(buktiPath) : (berkas ? (simpan.textContent = 'Mengunggah foto…', PKLData.unggahBukti(berkas)) : Promise.resolve(''));
      siap.then(function (path) {
        buktiPath = path;
        simpan.textContent = 'Menyimpan…';
        return PKLData.simpanKunjunganBanyak(ids, path ? Object.assign({}, v.nilai, { bukti_path: path }) : v.nilai, atasNama);
      }).then(function (n) {
        clearTimeout(penundaDraf);
        if (kunciDraf) PKLDraf.hapus(kunciDraf);
        dlg.close();
        if (o.onSelesai) o.onSelesai(n, namaTempat, PKLMonitor.labelJenis(v.nilai.jenis));
      }).catch(function (err) {
        berubah = true;
        simpanDraf();
        tampil(galat, ((err && err.message) || 'Kunjungan belum bisa disimpan. Coba lagi.') + ' Isian Anda tetap tersimpan di HP.');
        simpan.disabled = false;
        batal.disabled = false;
        simpan.textContent = 'Simpan kunjungan';
      });
    });

    document.body.appendChild(dlg);
    dlg.showModal();
  }

  root.PKLCatat = { buka: buka };
})(window);
