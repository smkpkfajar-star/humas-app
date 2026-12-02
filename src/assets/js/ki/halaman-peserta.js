/* Halaman /KI/guru/ (wali melihat siswa kelasnya) dan /KI/admin/ (semua kelas, unduh, hapus, tetapkan wali).
   Pembatasan dilakukan database (ki_daftar_peserta dan RLS). Semua teks lewat textContent.
   Butuh: ki/auth.js, ki/data-diri.js. */
(function (root) {
  'use strict';
  var K = root.KIData;
  var $ = function (id) { return document.getElementById(id); };
  var pindah = root.KIPindah || function (url) { root.location.replace(url); };
  var daftar = [], admin = false;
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
    })).forEach(function (x) {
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
    ['Nama', 'Kelas', 'Data diri', 'Aksi'].forEach(function (j) { var th = el('th', null, j); th.scope = 'col'; tr.appendChild(th); });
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
      var aksi = el('td');
      var lihat = tombol('Lihat', 'tombol--kecil', function () { rincian(b); });
      lihat.setAttribute('aria-label', 'Lihat data ' + b.nama);
      aksi.appendChild(lihat);
      r.appendChild(aksi);
      badan.appendChild(r);
    });
    t.appendChild(badan);
    var kosong = $('kosong');
    kosong.hidden = baris.length > 0;
    kosong.textContent = daftar.length ? 'Tidak ada siswa yang cocok dengan saringan.'
      : (admin ? 'Belum ada peserta KI. Impor kelas XI lebih dulu.' : 'Belum ada peserta di kelas yang Anda walikan. Hubungi Humas bila Anda wali kelas XI.');
    var lengkap = daftar.filter(function (b) { return b.lengkap; }).length;
    $('ringkas').textContent = lengkap + ' dari ' + daftar.length + ' siswa sudah lengkap.';
    if (admin) $('rekap').textContent = K.rekapKaos(baris).map(function (x) { return x[0] + ' ' + x[1]; }).join(' · ');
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
    isiKelas();
    $('isi').hidden = false;
    gambar();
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
    if (!kelas.length) $('wali-ket').textContent = 'Belum ada kelas KI di tahun ajaran aktif.';
  }

  async function mulai() {
    try {
      var saya = await root.KIAuth.profil();
      if (!saya) { pesan('Sesi berakhir. Silakan keluar lalu masuk lagi.'); $('ringkas').textContent = ''; return; }
      if (saya.peran !== PERAN_HALAMAN) { pindah(K.beranda(saya.peran)); return; }
      admin = PERAN_HALAMAN === 'admin';
      await muat();
      if (admin) await muatWali();
    } catch (e) {
      $('ringkas').textContent = '';
      pesan(K.pesanGalat(e));
    }
  }

  if (root.AUTH) root.AUTH.pasangKartuPengguna({ siswa: 'Siswa', guru: 'Guru', admin: 'Admin' });
  ['cari', 'f-kelas', 'f-status'].forEach(function (id) {
    $(id).addEventListener('input', gambar);
    $(id).addEventListener('change', gambar);
  });
  if ($('unduh')) $('unduh').addEventListener('click', unduh);
  mulai();
})(window);
