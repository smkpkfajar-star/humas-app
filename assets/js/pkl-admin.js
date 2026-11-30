/* ==========================================================================
   Panel admin (/PKL/admin/): melihat dan mengunduh seluruh data layanan PKL.
   Hanya baca. Siapa boleh melihat apa dijaga RLS (admin membaca semua tabel);
   penjaga halaman di sini hanya kenyamanan. Semua teks dari database lewat
   textContent. Bagian murni (barisCsv, cocok, ringkasAdmin) juga bisa dimuat Node
   untuk diuji (tests/pkl-admin.test.js).
   Butuh (di browser): supabase-js, supabase-config.js, pkl-auth.js, pkl-kepala.js
   ========================================================================== */
(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    root.PKLAdmin = api;
    api.mulai();
  }
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var HALAMAN = 1000; /* batas baris per permintaan Supabase */

  /* ---------- Bagian murni ---------- */

  /** Sel CSV aman: kutip ganda digandakan; awalan = + - @ diberi apostrof agar tidak dibaca sebagai rumus. */
  function selCsv(v) {
    var t = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
    return '"' + t.replace(/"/g, '""') + '"';
  }

  /** judul: ['A','B']; baris: [['x','y'], ...] -> teks CSV (CRLF). */
  function barisCsv(judul, baris) {
    return [judul].concat(baris).map(function (b) { return b.map(selCsv).join(','); }).join('\r\n');
  }

  /** Baris (array teks) cocok bila semua kata kunci ada di salah satu selnya (tanpa membedakan huruf besar/kecil). */
  function cocok(baris, kata) {
    var kunci = String(kata || '').toLowerCase().split(/\s+/).filter(Boolean);
    if (!kunci.length) return true;
    var gabung = baris.join(' \u0001 ').toLowerCase();
    return kunci.every(function (k) { return gabung.indexOf(k) !== -1; });
  }

  /** Angka ringkasan dari data mentah. */
  function ringkasAdmin(d) {
    var punyaMurid = {};
    d.siswa.forEach(function (s) { punyaMurid[s.pembimbing_id] = true; });
    var dikunjungi = {};
    d.kunjungan.forEach(function (k) { dikunjungi[k.siswa_id] = true; });
    var pembimbing = d.profil.filter(function (p) { return p.peran === 'pembimbing'; });
    return [
      ['Akun pembimbing', pembimbing.length],
      ['Akun admin', d.profil.filter(function (p) { return p.peran === 'admin'; }).length],
      ['Murid', d.siswa.length],
      ['Tempat PKL', d.tempat.length],
      ['Kunjungan', d.kunjungan.length],
      ['Kejadian', d.kejadian.length],
      ['Kejadian butuh bantuan (belum selesai)', d.kejadian.filter(function (k) { return k.butuh_bantuan && k.status !== 'Selesai'; }).length, true],
      ['Murid belum dikunjungi', d.siswa.filter(function (s) { return !dikunjungi[s.id]; }).length, true],
      ['Murid tanpa tempat PKL', d.siswa.filter(function (s) { return !s.tempat_id; }).length, true],
      ['Pembimbing tanpa murid', pembimbing.filter(function (p) { return !punyaMurid[p.id]; }).length, true]
    ];
  }

  function tgl(v) { return v ? String(v).slice(0, 10) : ''; }
  function waktu(v) { return v ? String(v).replace('T', ' ').slice(0, 16) : ''; }
  function ya(v) { return v ? 'Ya' : 'Tidak'; }

  /** Definisi tab data: kunci sumber, kolom (judul + pengambil nilai). */
  function definisiTab() {
    var nama = function (peta, id) { return (id && peta[id] && peta[id].nama) || ''; };
    return [
      { id: 'ringkasan', judul: 'Ringkasan' },
      { id: 'profil', judul: 'Akun', kolom: [
        ['Nama', function (r) { return r.nama; }],
        ['Peran', function (r) { return r.peran; }],
        ['Nama pengguna', function (r) { return r.nomor_induk; }],
        ['Prodi', function (r) { return r.prodi; }],
        ['Jumlah murid', function (r, c) { return c.jmlMurid[r.id] || 0; }]
      ] },
      { id: 'siswa', judul: 'Murid', kolom: [
        ['Nama', function (r) { return r.nama; }],
        ['Kelas', function (r) { return r.kelas; }],
        ['Prodi', function (r) { return r.prodi; }],
        ['Pembimbing', function (r, c) { return nama(c.profil, r.pembimbing_id); }],
        ['Tempat PKL', function (r, c) { return nama(c.tempat, r.tempat_id); }],
        ['Status PKL', function (r) { return r.status_pkl; }],
        ['Mulai PKL', function (r) { return tgl(r.tgl_mulai_pkl); }],
        ['Buku jurnal', function (r) { return r.buku_jurnal; }],
        ['Penyerahan resmi', function (r) { return r.penyerahan_resmi; }],
        ['MoU', function (r) { return r.mou; }],
        ['BA', function (r) { return r.ba; }],
        ['BPJS', function (r) { return r.bpjs; }],
        ['Kendala', function (r) { return r.kendala; }],
        ['Tindak lanjut', function (r) { return r.tindak_lanjut; }]
      ] },
      { id: 'tempat', judul: 'Tempat PKL', kolom: [
        ['Nama', function (r) { return r.nama; }],
        ['Alamat', function (r) { return r.alamat; }],
        ['Kontak', function (r) { return r.kontak; }],
        ['Pendamping', function (r) { return r.pendamping; }],
        ['Jumlah murid', function (r, c) { return c.jmlTempat[r.id] || 0; }]
      ] },
      { id: 'kunjungan', judul: 'Kunjungan', kolom: [
        ['Tanggal', function (r) { return tgl(r.tanggal); }],
        ['Murid', function (r, c) { return nama(c.siswa, r.siswa_id); }],
        ['Kelas', function (r, c) { return (c.siswa[r.siswa_id] || {}).kelas; }],
        ['Pembimbing', function (r, c) { return nama(c.profil, r.pembimbing_id); }],
        ['Kehadiran', function (r) { return r.kehadiran; }],
        ['Sikap (1-4)', function (r) { return r.sikap; }],
        ['Kesesuaian (1-4)', function (r) { return r.kesesuaian; }],
        ['Catatan', function (r) { return r.catatan; }],
        ['Tindak lanjut', function (r) { return r.tindak_lanjut; }]
      ] },
      { id: 'kejadian', judul: 'Kejadian', kolom: [
        ['Tanggal', function (r) { return tgl(r.tanggal); }],
        ['Murid', function (r, c) { return nama(c.siswa, r.siswa_id); }],
        ['Kelas', function (r, c) { return (c.siswa[r.siswa_id] || {}).kelas; }],
        ['Pembimbing', function (r, c) { return nama(c.profil, r.pembimbing_id); }],
        ['Kejadian', function (r) { return r.kejadian; }],
        ['Tindakan', function (r) { return r.tindakan; }],
        ['Butuh bantuan', function (r) { return ya(r.butuh_bantuan); }],
        ['Status', function (r) { return r.status; }],
        ['Tanggapan panitia', function (r) { return r.tanggapan_panitia; }]
      ] },
      { id: 'laporan', judul: 'Laporan siswa', kolom: [
        ['Siswa', function (r, c) { return nama(c.profil, r.siswa_id); }],
        ['Status', function (r) { return r.status; }],
        ['Dikirim', function (r) { return waktu(r.dikirim_pada); }],
        ['Diperbarui', function (r) { return waktu(r.diperbarui_pada); }]
      ] }
    ];
  }

  /** Konteks pencarian-nama dan hitungan untuk kolom turunan. */
  function buatKonteks(d) {
    var c = { profil: {}, siswa: {}, tempat: {}, jmlMurid: {}, jmlTempat: {} };
    d.profil.forEach(function (p) { c.profil[p.id] = p; });
    d.tempat.forEach(function (t) { c.tempat[t.id] = t; });
    d.siswa.forEach(function (s) {
      c.siswa[s.id] = s;
      c.jmlMurid[s.pembimbing_id] = (c.jmlMurid[s.pembimbing_id] || 0) + 1;
      if (s.tempat_id) c.jmlTempat[s.tempat_id] = (c.jmlTempat[s.tempat_id] || 0) + 1;
    });
    return c;
  }

  /** Baris tabel (array teks) untuk satu tab. */
  function barisTab(tab, sumber, konteks) {
    return sumber.map(function (r) {
      return tab.kolom.map(function (k) { var v = k[1](r, konteks); return v == null ? '' : String(v); });
    });
  }

  var api = {
    selCsv: selCsv, barisCsv: barisCsv, cocok: cocok, ringkasAdmin: ringkasAdmin,
    definisiTab: definisiTab, buatKonteks: buatKonteks, barisTab: barisTab, mulai: function () {}
  };
  if (typeof document === 'undefined') return api;

  /* ---------- Bagian browser ---------- */
  var $ = function (id) { return document.getElementById(id); };
  var TABEL = { profil: 'profil', siswa: 'siswa', tempat: 'tempat_pkl', kunjungan: 'kunjungan', kejadian: 'log_kejadian', laporan: 'laporan' };
  var KOLOM_BACA = {
    profil: 'id, nama, peran, prodi, nomor_induk',
    siswa: 'id, nama, kelas, prodi, pembimbing_id, tempat_id, status_pkl, tgl_mulai_pkl, buku_jurnal, penyerahan_resmi, mou, ba, bpjs, kendala, tindak_lanjut',
    tempat: 'id, nama, alamat, kontak, pendamping',
    kunjungan: 'id, siswa_id, pembimbing_id, tanggal, kehadiran, sikap, kesesuaian, catatan, tindak_lanjut',
    kejadian: 'id, tanggal, siswa_id, pembimbing_id, kejadian, tindakan, butuh_bantuan, status, tanggapan_panitia',
    laporan: 'id, siswa_id, status, dikirim_pada, diperbarui_pada'
  };
  var URUT = { profil: 'nama', siswa: 'nama', tempat: 'nama', kunjungan: 'tanggal', kejadian: 'tanggal', laporan: 'diperbarui_pada' };
  var data = null, konteks = null, tabs = definisiTab(), aktif = 'ringkasan', barisAktif = [];

  function el(tag, kelas, teks) {
    var e = document.createElement(tag);
    if (kelas) e.className = kelas;
    if (teks != null) e.textContent = teks;
    return e;
  }

  /** Semua baris sebuah tabel, per halaman 1000 (batas Supabase). */
  async function bacaSemua(kunci) {
    var klien = root.PKLAuth.klien();
    var hasil = [];
    for (var dari = 0; ; dari += HALAMAN) {
      var r = await klien.from(TABEL[kunci]).select(KOLOM_BACA[kunci])
        .order(URUT[kunci], { ascending: kunci === 'profil' || kunci === 'siswa' || kunci === 'tempat' })
        .range(dari, dari + HALAMAN - 1);
      if (r.error) throw new Error(r.error.message);
      hasil = hasil.concat(r.data);
      if (r.data.length < HALAMAN) return hasil;
    }
  }

  async function muatSemua() {
    var kunci = Object.keys(TABEL);
    var hasil = await Promise.all(kunci.map(bacaSemua));
    var d = {};
    kunci.forEach(function (k, i) { d[k] = hasil[i]; });
    return d;
  }

  var KETERANGAN = {
    ringkasan: 'Hanya untuk melihat dan mengunduh data. Mengubah data tetap lewat halaman pembimbing atau SQL Editor.',
    profil: 'Semua akun yang bisa masuk. Kata sandi tidak ditampilkan.',
    siswa: 'Data murid beserta pembimbing, tempat PKL, dan status kontrolnya.',
    tempat: 'Daftar tempat PKL dengan kontak dan jumlah murid.',
    kunjungan: 'Catatan kunjungan pembimbing ke tempat PKL.',
    kejadian: 'Log kejadian dari pembimbing beserta tanggapan panitia.',
    laporan: 'Laporan siswa (alur lama) beserta statusnya.'
  };

  function dariHash() {
    var h = String(root.location.hash || '').replace('#', '');
    return tabs.some(function (t) { return t.id === h; }) ? h : 'ringkasan';
  }

  function pasangLencana() {
    if (!root.PKLKepala || !root.PKLKepala.lencana) return;
    tabs.forEach(function (t) { if (t.kolom) root.PKLKepala.lencana(t.id, data[t.id].length); });
  }

  function gambarRingkas() {
    var w = $('ringkas');
    w.textContent = '';
    var angka = ringkasAdmin(data);
    [['Data layanan', false], ['Perlu ditindaklanjuti', true]].forEach(function (g) {
      var baris = angka.filter(function (x) { return !!x[2] === g[1]; });
      w.appendChild(el('h2', 'ringkas-judul', g[0]));
      var u = el('ul', 'ringkas ringkas--besar');
      baris.forEach(function (x) {
        var li = el('li', x[2] && x[1] > 0 ? 'ringkas--perhatian' : '');
        li.appendChild(el('strong', null, String(x[1])));
        li.appendChild(el('span', null, x[0]));
        u.appendChild(li);
      });
      w.appendChild(u);
    });
  }

  function gambar() {
    var tab = tabs.filter(function (t) { return t.id === aktif; })[0];
    $('h-admin').textContent = tab.judul;
    $('admin-sub').textContent = KETERANGAN[aktif] || '';
    $('ringkas').hidden = aktif !== 'ringkasan';
    $('tabel-area').hidden = aktif === 'ringkasan';
    if (aktif === 'ringkasan') { gambarRingkas(); return; }
    var semuaBaris = barisTab(tab, data[tab.id], konteks);
    var kata = $('f-cari').value;
    barisAktif = semuaBaris.filter(function (b) { return cocok(b, kata); });
    var t = $('tabel');
    t.textContent = '';
    var kep = el('thead');
    var tr = el('tr');
    tab.kolom.forEach(function (k) { var th = el('th', null, k[0]); th.scope = 'col'; tr.appendChild(th); });
    kep.appendChild(tr);
    t.appendChild(kep);
    var badan = el('tbody');
    barisAktif.forEach(function (b) {
      var r = el('tr');
      b.forEach(function (v) { r.appendChild(el('td', null, v)); });
      badan.appendChild(r);
    });
    t.appendChild(badan);
    $('jumlah').textContent = barisAktif.length + ' dari ' + semuaBaris.length + ' baris';
    $('tidak-hasil').hidden = barisAktif.length > 0 || !semuaBaris.length;
  }

  function unduh() {
    var tab = tabs.filter(function (t) { return t.id === aktif; })[0];
    if (!tab || !tab.kolom) return;
    var csv = '﻿' + barisCsv(tab.kolom.map(function (k) { return k[0]; }), barisAktif);
    var url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    var a = el('a');
    a.href = url;
    a.download = 'pkl-' + tab.id + '-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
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
    muatSemua().then(function (d) {
      data = d;
      konteks = buatKonteks(d);
      $('panel').hidden = false;
      aktif = dariHash();
      pasangLencana();
      gambar();
    }).catch(function () {
      tampilGalat('Data belum bisa dimuat. Periksa koneksi Anda.');
    });
  }

  api.mulai = function () {
    $('f-cari').addEventListener('input', gambar);
    $('unduh').addEventListener('click', unduh);
    root.addEventListener('hashchange', function () {
      if (!data) return;
      aktif = dariHash();
      $('f-cari').value = '';
      gambar();
    });
    root.PKLAuth.wajibPeran('admin').then(function (profil) {
      root.PKLKepala.pasang(profil);
      muat();
    });
  };
  return api;
});
