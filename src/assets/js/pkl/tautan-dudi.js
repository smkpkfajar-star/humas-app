/* ==========================================================================
   Tautan agar DUDI melengkapi datanya sendiri — window.PKLTautanDudi.buka({ tempat })
   Dipakai di beranda guru dan panel admin. Membuat, menyalin, mengirim lewat WhatsApp,
   dan mencabut tautan (/PKL/dudi/?t=...). Pembatasan siapa boleh ada di fungsi database
   (tautan_dudi_buat / tautan_dudi_cabut). Semua teks lewat textContent.
   Butuh: pkl/auth.js, pkl/kontrol.js
   ========================================================================== */
(function (root) {
  'use strict';

  var urutan = 0;
  var BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  function el(tag, kelas, teks) {
    var e = document.createElement(tag);
    if (kelas) e.className = kelas;
    if (teks != null) e.textContent = teks;
    return e;
  }

  function tglIndo(iso) {
    var d = new Date(iso);
    return isNaN(d.getTime()) ? String(iso) : d.getDate() + ' ' + BULAN[d.getMonth()] + ' ' + d.getFullYear();
  }

  function urlTautan(token) { return root.location.origin + '/PKL/dudi/?t=' + encodeURIComponent(token); }

  function salin(teks) {
    if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) return root.navigator.clipboard.writeText(teks);
    return new Promise(function (ok, gagal) {
      var ta = el('textarea');
      ta.value = teks;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var berhasil = false;
      try { berhasil = document.execCommand('copy'); } catch (e) { berhasil = false; }
      ta.remove();
      if (berhasil) ok(); else gagal(new Error('salin gagal'));
    });
  }

  function pesanGalat(err) {
    var m = String((err && err.message) || '');
    if (/Could not find the function|schema cache/i.test(m)) return 'Fitur tautan belum aktif. Jalankan supabase/migrasi/migrasi-dudi.sql di SQL Editor Supabase.';
    if (/tidak berhak|42501/i.test(m) || (err && err.code === '42501')) return 'Anda tidak berhak mengelola tautan tempat ini.';
    return 'Belum berhasil. Periksa koneksi lalu coba lagi.';
  }

  function buka(o) {
    var tempat = o.tempat;
    var klien = root.PKLAuth.klien();
    var dlg = el('dialog', 'dlg');
    var id = ++urutan;
    dlg.setAttribute('aria-labelledby', 'tdudi-judul-' + id);
    var kep = el('div', 'dlg__kepala');
    var wj = el('div');
    var h = el('h2', 'dlg__judul', 'Tautan untuk DUDI');
    h.id = 'tdudi-judul-' + id;
    wj.appendChild(h);
    wj.appendChild(el('p', 'dlg__sub', tempat.nama));
    kep.appendChild(wj);
    dlg.appendChild(kep);
    dlg.addEventListener('close', function () { dlg.remove(); });

    var isi = el('div', 'dlg__isi tdudi');
    isi.setAttribute('aria-live', 'polite');
    dlg.appendChild(isi);
    var kaki = el('div', 'dlg__kaki');
    var tutup = el('button', 'tombol tombol--utama', 'Selesai');
    tutup.type = 'button';
    tutup.addEventListener('click', function () { dlg.close(); });
    kaki.appendChild(tutup);
    dlg.appendChild(kaki);

    function pesan(teks, galat) {
      var p = isi.querySelector('.tdudi__pesan');
      if (!p) { p = el('p', 'tdudi__pesan'); isi.appendChild(p); }
      p.className = 'tdudi__pesan' + (galat ? ' form-error' : ' tdudi__pesan--ok');
      p.textContent = teks;
      p.hidden = !teks;
    }

    function gambar(tautan) {
      isi.textContent = '';
      isi.appendChild(el('p', 'tdudi__ket', 'Kirim tautan ini ke pihak DUDI supaya mereka melengkapi data tempatnya sendiri (alamat, kontak, pendamping, dan lainnya). Tidak perlu akun. Tautan hanya berlaku untuk tempat ini dan bisa dicabut kapan saja.'));
      var aktif = tautan && !tautan.dicabut && new Date(tautan.kedaluwarsa) > new Date();
      if (!aktif) {
        if (tautan && tautan.dipakai_pada) isi.appendChild(el('p', 'tdudi__riwayat', 'Tautan sebelumnya terakhir diisi DUDI pada ' + tglIndo(tautan.dipakai_pada) + '.'));
        var kotak = el('div', 'field');
        var lab = el('label', 'field__label', 'Masa berlaku tautan');
        var pilih = el('select', 'field__input field__input--polos');
        pilih.id = 'tdudi-hari-' + id;
        lab.setAttribute('for', pilih.id);
        [[7, '7 hari'], [14, '14 hari'], [30, '30 hari']].forEach(function (x) { var op = el('option', null, x[1]); op.value = x[0]; pilih.appendChild(op); });
        pilih.value = '14';
        kotak.appendChild(lab);
        kotak.appendChild(pilih);
        isi.appendChild(kotak);
        var buat = el('button', 'tombol tombol--utama', 'Buat tautan');
        buat.type = 'button';
        buat.addEventListener('click', function () {
          buat.disabled = true;
          klien.rpc('pkl_tautan_buat', { p_tempat: tempat.id, p_hari: Number(pilih.value) }).then(function (r) {
            if (r.error) throw r.error;
            var baris = Array.isArray(r.data) ? r.data[0] : r.data;
            gambar({ token: baris.token, kedaluwarsa: baris.kedaluwarsa, dicabut: false, dipakai_pada: null });
            pesan('Tautan dibuat. Salin atau kirim ke DUDI.', false);
          }).catch(function (err) { pesan(pesanGalat(err), true); buat.disabled = false; });
        });
        isi.appendChild(buat);
        return;
      }

      var url = urlTautan(tautan.token);
      var kotakUrl = el('div', 'field');
      var labUrl = el('label', 'field__label', 'Tautan');
      var input = el('input', 'field__input field__input--polos');
      input.id = 'tdudi-url-' + id;
      input.type = 'text';
      input.readOnly = true;
      input.value = url;
      input.addEventListener('focus', function () { input.select(); });
      labUrl.setAttribute('for', input.id);
      kotakUrl.appendChild(labUrl);
      kotakUrl.appendChild(input);
      isi.appendChild(kotakUrl);
      isi.appendChild(el('p', 'tdudi__riwayat', 'Berlaku sampai ' + tglIndo(tautan.kedaluwarsa) + '.' + (tautan.dipakai_pada ? ' DUDI sudah mengisi pada ' + tglIndo(tautan.dipakai_pada) + '.' : ' Belum diisi DUDI.')));

      var aksi = el('div', 'tdudi__aksi');
      var s = el('button', 'tombol tombol--utama', 'Salin tautan');
      s.type = 'button';
      s.addEventListener('click', function () {
        salin(url).then(function () { pesan('Tautan disalin.', false); }).catch(function () { input.select(); pesan('Tidak bisa menyalin otomatis. Tautan sudah terpilih, salin manual.', true); });
      });
      aksi.appendChild(s);
      var teksWa = 'Yth. pihak ' + tempat.nama + '. Mohon melengkapi data tempat PKL SMK Tamansiswa Jetis lewat tautan berikut (tanpa akun, berlaku sampai ' + tglIndo(tautan.kedaluwarsa) + '): ' + url + ' Terima kasih.';
      var no = root.PKLKontrol ? root.PKLKontrol.nomorTelepon(tempat.kontak) : '';
      var wa = el('a', 'tombol', 'Kirim lewat WhatsApp');
      wa.href = 'https://wa.me/' + (/^\+628/.test(no) ? no.slice(1) : '') + '?text=' + encodeURIComponent(teksWa);
      wa.target = '_blank';
      wa.rel = 'noopener';
      aksi.appendChild(wa);
      var cabut = el('button', 'tombol tombol--bahaya-teks', 'Cabut tautan');
      cabut.type = 'button';
      cabut.addEventListener('click', function () {
        cabut.disabled = true;
        klien.rpc('pkl_tautan_cabut', { p_tempat: tempat.id }).then(function (r) {
          if (r.error) throw r.error;
          gambar({ dicabut: true, dipakai_pada: tautan.dipakai_pada });
          pesan('Tautan dicabut. Tautan lama tidak bisa dipakai lagi.', false);
        }).catch(function (err) { pesan(pesanGalat(err), true); cabut.disabled = false; });
      });
      aksi.appendChild(cabut);
      isi.appendChild(aksi);
    }

    isi.appendChild(el('p', 'tdudi__ket', 'Memuat…'));
    klien.from('pkl_tempat_tautan').select('token, kedaluwarsa, dicabut, dipakai_pada').eq('tempat_id', tempat.id)
      .order('dibuat_pada', { ascending: false }).limit(1).then(function (r) {
        if (r.error) throw r.error;
        gambar(r.data && r.data[0] ? r.data[0] : null);
      }).catch(function (err) {
        isi.textContent = '';
        pesan(pesanGalat(err), true);
      });

    document.body.appendChild(dlg);
    dlg.showModal();
  }

  root.PKLTautanDudi = { buka: buka };
})(window);
