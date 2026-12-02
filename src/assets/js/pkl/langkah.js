/* ==========================================================================
   Kunjungan langkah demi langkah — window.PKLLangkah
   Satu pertanyaan per layar, tombol besar, cocok dipakai di HP saat di lapangan:
   murid yang dikunjungi -> kehadiran -> sikap -> kesesuaian -> catatan -> foto (kamera) -> simpan.
   Jenis kunjungan dan tanggal otomatis (mengikuti jadwal yang aktif), jadi tidak ditanyakan.
   Tanpa sinyal dan tanpa foto: masuk antrean dan terkirim otomatis (PKLDraf.antre).
   Butuh: pkl/monitor.js, pkl/data.js, pkl/draf.js. Semua teks dari database masuk lewat textContent.
   ========================================================================== */
(function (root) {
  'use strict';
  if (typeof document === 'undefined') return;
  var M = root.PKLMonitor;
  var BATAS_FOTO_BARU = 15 * 60 * 1000; /* foto bukti harus diambil langsung (maks 15 menit sebelum dikirim) */

  function el(tag, kelas, teks) {
    var e = document.createElement(tag);
    if (kelas) e.className = kelas;
    if (teks != null) e.textContent = teks;
    return e;
  }

  /** Aturan kunjungan (kuota, jadwal, masa PKL) menurut kelas murid. */
  function aturan(it) { return M.untukKelas(it && it.murid && it.murid.kelas_id); }

  /** Jenis yang dibutuhkan paling banyak murid dalam kelompok, mengikuti jadwal aktif hari ini. '' bila tidak ada. */
  function pilihJenis(items, hariIni) {
    var hitung = {};
    items.forEach(function (it) { var j = aturan(it).jenisAwal(it.kunjungan, hariIni); if (j) hitung[j] = (hitung[j] || 0) + 1; });
    var urut = ['penerjunan', 'monitoring', 'penarikan'].filter(function (j) { return hitung[j]; });
    urut.sort(function (a, b) { return hitung[b] - hitung[a]; });
    return urut[0] || '';
  }

  function tglPanjang(iso) { var p = String(iso).split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }

  function buka(o) {
    var g = o.grup, hariIni = o.hariIni, peran = o.peran || 'pembimbing';
    var namaTempat = (g.tempat && g.tempat.nama) || 'tempat ini';
    var jenis = pilihJenis(g.items, hariIni);
    var nilai = { kehadiran: 'hadir', sikap: 3, kesesuaian: 3, catatan: '', tindak_lanjut: '' };
    var terpilih = {};
    var foto = null, buktiPath = '', urlPratinjau = '';
    var eligible = g.items.map(function (it) { return !aturan(it).alasanTidakBisa(it.kunjungan, jenis, undefined, hariIni); });
    var awal = o.awalMurid && o.awalMurid.length ? o.awalMurid : null;
    g.items.forEach(function (it, i) { if (eligible[i] && (!awal || awal.indexOf(it.murid.id) !== -1)) terpilih[it.murid.id] = true; });
    var banyak = g.items.length > 1;
    var langkah = (banyak ? ['murid'] : []).concat(['hadir', 'sikap', 'sesuai', 'catatan', 'foto']);
    var posisi = 0;

    var dlg = el('dialog', 'dlg dlg--langkah');
    dlg.setAttribute('aria-label', 'Catat kunjungan ' + namaTempat);

    /* ----- kepala: judul, murid · tempat, tombol tutup ----- */
    var kepala = el('div', 'dlg__kepala');
    var judul = el('div', 'langkah__judul');
    judul.appendChild(el('h2', 'dlg__judul', 'Catat kunjungan'));
    var sub = el('p', 'dlg__sub');
    judul.appendChild(sub);
    kepala.appendChild(judul);
    var tutup = el('button', 'dlg__tutup', '×');
    tutup.type = 'button';
    tutup.setAttribute('aria-label', 'Tutup');
    tutup.addEventListener('click', function () { dlg.close(); });
    kepala.appendChild(tutup);
    dlg.appendChild(kepala);

    /* ----- penunjuk langkah: lencana jenis + segmen kemajuan ----- */
    var info = el('div', 'langkah__info');
    var lencanaJenis = el('span', 'langkah__jenis');
    var teksLangkah = el('span', 'langkah__nomor');
    info.appendChild(lencanaJenis);
    info.appendChild(teksLangkah);
    dlg.appendChild(info);
    var segmen = el('div', 'langkah__segmen');
    segmen.setAttribute('aria-hidden', 'true');
    var daftarSegmen = langkah.map(function () { var s = el('span', 'langkah__seg'); segmen.appendChild(s); return s; });
    dlg.appendChild(segmen);

    var badan = el('div', 'langkah__badan');
    badan.setAttribute('aria-live', 'polite');
    dlg.appendChild(badan);
    var galat = el('p', 'form-error langkah__galat');
    galat.setAttribute('role', 'alert');
    galat.hidden = true;
    dlg.appendChild(galat);

    var kaki = el('div', 'dlg__kaki langkah__kaki');
    var kembali = el('button', 'tombol', 'Kembali');
    kembali.type = 'button';
    var lanjut = el('button', 'tombol tombol--utama', 'Lanjut');
    lanjut.type = 'button';
    kaki.appendChild(kembali);
    kaki.appendChild(lanjut);
    dlg.appendChild(kaki);
    dlg.addEventListener('close', function () { if (urlPratinjau) URL.revokeObjectURL(urlPratinjau); dlg.remove(); });

    function teksJenis() {
      var n = 0;
      if (jenis === 'monitoring') {
        var pertama = g.items.filter(function (it, i) { return eligible[i] && terpilih[it.murid.id]; })[0] || g.items.filter(function (it, i) { return eligible[i]; })[0];
        n = pertama ? aturan(pertama).kuota(pertama.kunjungan).monitoring + 1 : 0;
      }
      return jenis ? M.namaJadwal({ jenis: jenis, urutan: n }) : '';
    }
    function namaTerpilih() {
      var n = g.items.filter(function (it) { return terpilih[it.murid.id]; }).map(function (it) { return it.murid.nama; });
      return n.length > 2 ? n[0] + ' dan ' + (n.length - 1) + ' murid lain' : n.join(' dan ');
    }
    function jumlahTerpilih() { return Object.keys(terpilih).filter(function (k) { return terpilih[k]; }).length; }
    function tampilGalat(p) { galat.textContent = p || ''; galat.hidden = !p; }

    function pilihan(daftar, sekarang, simpanNilai, kolom) {
      var w = el('div', 'langkah-opsi' + (kolom ? ' langkah-opsi--' + kolom : ''));
      daftar.forEach(function (x) {
        var aktif = String(sekarang) === String(x[0]);
        var b = el('button', 'langkah-opsi__tombol' + (aktif ? ' langkah-opsi__tombol--pilih' : ''));
        b.type = 'button';
        b.setAttribute('aria-pressed', aktif ? 'true' : 'false');
        b.appendChild(el('strong', null, x[1]));
        if (x[2]) b.appendChild(el('span', null, x[2]));
        b.addEventListener('click', function () { simpanNilai(x[0]); if (posisi < langkah.length - 1) posisi++; gambar(); });
        w.appendChild(b);
      });
      return w;
    }

    function baris(dl, label, teks) {
      var d = el('div', 'langkah__ring-baris');
      d.appendChild(el('dt', null, label));
      d.appendChild(el('dd', null, teks));
      dl.appendChild(d);
    }

    function gambar() {
      tampilGalat('');
      var s = langkah[posisi];
      badan.textContent = '';
      sub.textContent = [namaTerpilih() || (g.items[0] && g.items[0].murid.nama), namaTempat].filter(Boolean).join(' · ');
      lencanaJenis.textContent = jenis ? teksJenis() + ' · ' + tglPanjang(hariIni) : 'Tidak ada jadwal aktif';
      teksLangkah.textContent = 'Langkah ' + (posisi + 1) + ' dari ' + langkah.length;
      daftarSegmen.forEach(function (seg, i) { seg.className = 'langkah__seg' + (i < posisi ? ' langkah__seg--selesai' : i === posisi ? ' langkah__seg--aktif' : ''); });
      kembali.disabled = posisi === 0;
      var terakhir = posisi === langkah.length - 1;
      lanjut.textContent = terakhir ? 'Simpan kunjungan' : 'Lanjut';

      if (s === 'murid') {
        badan.appendChild(el('h3', 'langkah__tanya', 'Murid mana yang dikunjungi?'));
        badan.appendChild(el('p', 'langkah__bantu', 'Satu kunjungan yang sama akan dicatat untuk semua murid yang dipilih.'));
        g.items.forEach(function (it, i) {
          var barisM = el('label', 'langkah-murid' + (eligible[i] ? '' : ' langkah-murid--mati'));
          var cb = el('input');
          cb.type = 'checkbox';
          cb.checked = !!terpilih[it.murid.id];
          cb.disabled = !eligible[i];
          cb.addEventListener('change', function () { terpilih[it.murid.id] = cb.checked; sub.textContent = [namaTerpilih(), namaTempat].filter(Boolean).join(' · '); });
          barisM.appendChild(cb);
          var t = el('span');
          t.appendChild(el('strong', null, it.murid.nama));
          var alasan = eligible[i] ? '' : aturan(it).alasanTidakBisa(it.kunjungan, jenis, undefined, hariIni);
          t.appendChild(el('small', null, (it.murid.kelas || '') + (alasan ? ' — ' + alasan : '')));
          barisM.appendChild(t);
          badan.appendChild(barisM);
        });
      } else if (s === 'hadir') {
        badan.appendChild(el('h3', 'langkah__tanya', banyak && jumlahTerpilih() > 1 ? 'Apakah murid hadir saat dikunjungi?' : 'Apakah ' + (namaTerpilih() || 'murid') + ' hadir saat dikunjungi?'));
        badan.appendChild(pilihan(M.KEHADIRAN.map(function (k) { return [k.nilai, k.label]; }), nilai.kehadiran, function (v) { nilai.kehadiran = v; }, '2'));
      } else if (s === 'sikap' || s === 'sesuai') {
        var kunci = s === 'sikap' ? 'sikap' : 'kesesuaian';
        badan.appendChild(el('h3', 'langkah__tanya', s === 'sikap' ? 'Bagaimana sikap dan disiplin murid?' : 'Seberapa sesuai tugas dengan kompetensinya?'));
        badan.appendChild(el('p', 'langkah__bantu', '1 = kurang, 4 = sangat baik'));
        badan.appendChild(pilihan([1, 2, 3, 4].map(function (n) { return [n, String(n), M.labelSkala(n)]; }), nilai[kunci], function (v) { nilai[kunci] = v; }, '2'));
      } else if (s === 'catatan') {
        badan.appendChild(el('h3', 'langkah__tanya', 'Ada catatan?'));
        badan.appendChild(el('p', 'langkah__bantu', 'Boleh dikosongkan.'));
        var cat = el('textarea', 'field__input field__input--teks');
        cat.rows = 4; cat.maxLength = M.MAKS_CATATAN; cat.value = nilai.catatan;
        cat.placeholder = 'Apa yang dilihat dan dibicarakan saat kunjungan';
        cat.setAttribute('aria-label', 'Catatan kunjungan');
        cat.addEventListener('input', function () { nilai.catatan = cat.value; });
        badan.appendChild(cat);
        var tin = el('textarea', 'field__input field__input--teks');
        tin.rows = 2; tin.maxLength = M.MAKS_TINDAK; tin.value = nilai.tindak_lanjut;
        tin.placeholder = 'Tindak lanjut (mis. perlu dikunjungi lagi)';
        tin.setAttribute('aria-label', 'Tindak lanjut');
        tin.addEventListener('input', function () { nilai.tindak_lanjut = tin.value; });
        badan.appendChild(tin);
      } else if (s === 'foto') {
        badan.appendChild(el('h3', 'langkah__tanya', 'Foto bukti kunjungan'));
        badan.appendChild(el('p', 'langkah__bantu', 'Ambil langsung dengan kamera. Boleh dilewati.'));
        var f = el('input', 'foto-bukti__input');
        f.type = 'file'; f.accept = 'image/*';
        f.setAttribute('capture', 'environment');
        f.setAttribute('aria-label', 'Ambil foto bukti');
        var img = el('img', 'foto-bukti__img');
        img.alt = 'Pratinjau foto bukti';
        img.hidden = !foto;
        if (foto && urlPratinjau) img.src = urlPratinjau;
        f.addEventListener('change', function () {
          var b = f.files && f.files[0];
          tampilGalat('');
          if (urlPratinjau) { URL.revokeObjectURL(urlPratinjau); urlPratinjau = ''; }
          foto = null; buktiPath = ''; img.hidden = true;
          if (!b) return;
          if (!/^image\//.test(b.type)) { f.value = ''; tampilGalat('Berkas harus berupa foto.'); return; }
          if (b.lastModified && Date.now() - b.lastModified > BATAS_FOTO_BARU) { f.value = ''; tampilGalat('Foto harus diambil langsung sekarang dengan kamera, bukan dipilih dari galeri.'); return; }
          if (b.size > 20 * 1024 * 1024) { f.value = ''; tampilGalat('Foto terlalu besar (maksimal 20 MB).'); return; }
          foto = b;
          urlPratinjau = URL.createObjectURL(b);
          img.src = urlPratinjau; img.hidden = false;
        });
        badan.appendChild(f);
        badan.appendChild(img);
        var ringkas = el('dl', 'langkah__ringkasan');
        baris(ringkas, 'Jenis', teksJenis() || '—');
        baris(ringkas, 'Murid', namaTerpilih() || '—');
        baris(ringkas, 'Kehadiran', M.labelKehadiran(nilai.kehadiran));
        baris(ringkas, 'Sikap', nilai.sikap + ' · ' + M.labelSkala(nilai.sikap));
        baris(ringkas, 'Kesesuaian', nilai.kesesuaian + ' · ' + M.labelSkala(nilai.kesesuaian));
        if (nilai.catatan.trim()) baris(ringkas, 'Catatan', nilai.catatan.trim().length > 80 ? nilai.catatan.trim().slice(0, 80) + '…' : nilai.catatan.trim());
        badan.appendChild(ringkas);
      }
    }

    kembali.addEventListener('click', function () { if (posisi > 0) { posisi--; gambar(); } });
    lanjut.addEventListener('click', function () {
      if (langkah[posisi] === 'murid' && !jumlahTerpilih()) { tampilGalat('Pilih minimal satu murid.'); return; }
      if (posisi < langkah.length - 1) { posisi++; gambar(); return; }
      simpan();
    });

    function simpan() {
      if (!jenis) { tampilGalat('Tidak ada jadwal kunjungan yang terbuka hari ini. Hubungi superadmin bila jadwal perlu dibuka.'); return; }
      var ids = g.items.filter(function (it) { return terpilih[it.murid.id]; }).map(function (it) { return it.murid.id; });
      if (!ids.length) { tampilGalat('Pilih minimal satu murid.'); return; }
      var input = { tanggal: hariIni, jenis: jenis, kehadiran: nilai.kehadiran, sikap: nilai.sikap, kesesuaian: nilai.kesesuaian, catatan: nilai.catatan, tindak_lanjut: nilai.tindak_lanjut };
      var masalah = [];
      var v = M.validasiKunjungan(input, hariIni, { kunjungan: [] });
      g.items.forEach(function (it) {
        if (ids.indexOf(it.murid.id) === -1) return;
        var r = aturan(it).validasiKunjungan(input, hariIni, { kunjungan: it.kunjungan });
        if (r.galat.tanggal || r.galat.jenis) masalah.push(it.murid.nama + ': ' + (r.galat.jenis || r.galat.tanggal));
      });
      if (masalah.length) { tampilGalat(masalah.join(' · ')); return; }
      if (!v.ok && (v.galat.kehadiran || v.galat.sikap || v.galat.kesesuaian || v.galat.catatan || v.galat.tindak_lanjut)) { tampilGalat(v.galat.catatan || v.galat.tindak_lanjut || 'Lengkapi kehadiran dan penilaian.'); return; }

      var atasNama = null;
      if (peran === 'admin') { atasNama = {}; g.items.forEach(function (it) { atasNama[it.murid.id] = it.murid.pembimbing_id; }); }

      if (root.navigator && root.navigator.onLine === false) {
        if (!foto && root.PKLDraf && root.PKLDraf.antre && root.PKLDraf.antre({ ids: ids, nilai: v.nilai, atasNama: atasNama })) {
          dlg.close();
          if (o.onAntre) o.onAntre(ids.length, namaTempat);
          return;
        }
        tampilGalat(foto ? 'Tidak ada sinyal. Foto belum bisa dikirim; hapus foto untuk menyimpan tanpa foto (terkirim otomatis nanti) atau coba lagi saat ada sinyal.' : 'Tidak ada sinyal dan antrean di HP penuh. Coba lagi saat ada sinyal.');
        return;
      }
      lanjut.disabled = true; kembali.disabled = true;
      lanjut.textContent = foto && !buktiPath ? 'Mengunggah foto…' : 'Menyimpan…';
      var siap = buktiPath ? Promise.resolve(buktiPath) : (foto ? root.PKLData.unggahBukti(foto) : Promise.resolve(''));
      siap.then(function (path) {
        buktiPath = path;
        lanjut.textContent = 'Menyimpan…';
        return root.PKLData.simpanKunjunganBanyak(ids, path ? Object.assign({}, v.nilai, { bukti_path: path }) : v.nilai, atasNama);
      }).then(function (n) {
        dlg.close();
        if (o.onSelesai) o.onSelesai(n, namaTempat, M.labelJenis(jenis));
      }).catch(function (err) {
        tampilGalat((err && err.message) || 'Kunjungan belum bisa disimpan. Coba lagi.');
        lanjut.disabled = false; kembali.disabled = posisi === 0;
        lanjut.textContent = 'Simpan kunjungan';
      });
    }

    document.body.appendChild(dlg);
    if (!jenis) {
      sub.textContent = namaTempat;
      lencanaJenis.textContent = 'Tidak ada jadwal aktif';
      teksLangkah.textContent = '';
      daftarSegmen.forEach(function (seg) { seg.className = 'langkah__seg'; });
      badan.appendChild(el('h3', 'langkah__tanya', 'Belum ada jadwal yang terbuka'));
      badan.appendChild(el('p', 'langkah__bantu', 'Hari ini tidak ada jadwal kunjungan yang aktif untuk murid di tempat ini. Hubungi superadmin bila jadwal perlu dibuka atau diperpanjang.'));
      lanjut.hidden = true; kembali.hidden = true;
    } else gambar();
    dlg.showModal();
  }

  root.PKLLangkah = { buka: buka, pilihJenis: pilihJenis };
})(window);
