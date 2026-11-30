/* ==========================================================================
   Panel Super Admin (/PKL/admin/): lihat, tambah, ubah, hapus semua data PKL,
   kelola akun pembimbing, dan plot murid ke pembimbing.
   Siapa boleh menulis apa dijaga RLS + fungsi admin_* di database
   (supabase/migrasi-admin.sql); penjaga halaman di sini hanya kenyamanan.
   Semua teks dari database lewat textContent. Bagian murni (barisCsv, cocok,
   ringkasAdmin, periksaForm, pesanGalat, definisiForm) juga bisa dimuat Node
   untuk diuji (tests/pkl-admin.test.js).
   Butuh (di browser): supabase-js, supabase-config.js, pkl-auth.js, pkl-kontrol.js, pkl-kepala.js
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
  var PRODI = ['TKR', 'TSM', 'DKV', 'RPL', 'TITL'];
  var JENIS_LABEL = { penerjunan: 'Penerjunan', monitoring: 'Monitoring', penarikan: 'Penarikan' };
  var HURUF_SANDI = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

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

  /**
   * Progres kunjungan per pembimbing (hanya yang punya murid), yang paling tertinggal lebih dulu.
   * -> [{ id, nama, murid, diterjunkan, ditarik, belum, terakhir, kunjungan, kapasitas }]
   */
  function progresPembimbing(d) {
    var maks = (d.periode && d.periode.maks_kunjungan) || 10;
    var perMurid = {};
    d.kunjungan.forEach(function (k) { (perMurid[k.siswa_id] = perMurid[k.siswa_id] || []).push(k); });
    var baris = {};
    d.profil.filter(function (p) { return p.peran === 'pembimbing'; }).forEach(function (p) {
      baris[p.id] = { id: p.id, nama: p.nama, murid: 0, diterjunkan: 0, ditarik: 0, belum: 0, terakhir: '', kunjungan: 0, kapasitas: 0 };
    });
    d.siswa.forEach(function (m) {
      var b = baris[m.pembimbing_id];
      if (!b) return;
      var ks = perMurid[m.id] || [];
      b.murid++;
      b.kapasitas += maks;
      b.kunjungan += ks.length;
      if (!ks.length) b.belum++;
      if (ks.some(function (k) { return k.jenis === 'penerjunan'; })) b.diterjunkan++;
      if (ks.some(function (k) { return k.jenis === 'penarikan'; })) b.ditarik++;
      ks.forEach(function (k) { if (String(k.tanggal) > b.terakhir) b.terakhir = String(k.tanggal); });
    });
    return Object.keys(baris).map(function (k) { return baris[k]; }).filter(function (b) { return b.murid > 0; })
      .sort(function (a, b) {
        if (a.belum !== b.belum) return b.belum - a.belum;
        var pa = a.diterjunkan / a.murid, pb = b.diterjunkan / b.murid;
        if (pa !== pb) return pa - pb;
        return String(a.nama).localeCompare(String(b.nama));
      });
  }

  /** Pembanding untuk mengurutkan sel tabel: angka secara angka, selain itu menurut abjad (angka alami); kosong di akhir. */
  function bandingkan(a, b, arah) {
    var x = a == null ? '' : String(a), y = b == null ? '' : String(b);
    if (x === '' && y === '') return 0;
    if (x === '') return 1;
    if (y === '') return -1;
    var angka = /^-?\d+(\.\d+)?$/;
    var hasil = angka.test(x) && angka.test(y) ? Number(x) - Number(y) : x.localeCompare(y, 'id', { numeric: true, sensitivity: 'base' });
    return arah === 'desc' ? -hasil : hasil;
  }

  /** Jumlah baris per nilai untuk tab saring. -> { nilai: jumlah } */
  function hitungTab(baris, ambil) {
    var h = {};
    baris.forEach(function (r) { var v = ambil(r); h[v] = (h[v] || 0) + 1; });
    return h;
  }

  /** Tab saring per tabel: ambil(baris) -> nilai; opsi [[nilai, label]]. */
  var SARING = {
    profil: { ambil: function (r) { return r.peran; }, opsi: [['pembimbing', 'Pembimbing'], ['admin', 'Super Admin']] },
    siswa: { ambil: function (r) { return r.prodi || ''; }, opsi: PRODI.map(function (p) { return [p, p]; }).concat([['', 'Tanpa prodi']]) },
    kunjungan: { ambil: function (r) { return r.jenis || 'monitoring'; }, opsi: [['penerjunan', 'Penerjunan'], ['monitoring', 'Monitoring'], ['penarikan', 'Penarikan']] },
    kejadian: { ambil: function (r) { return r.status; }, opsi: [['Proses', 'Proses'], ['Selesai', 'Selesai']] },
    laporan: { ambil: function (r) { return r.status; }, opsi: [['draf', 'Draf'], ['dikirim', 'Dikirim'], ['perlu_revisi', 'Perlu revisi'], ['disetujui', 'Disetujui']] }
  };

  /** Jumlah murid berbeda yang punya kunjungan berjenis tertentu. */
  function jmlMurid(kunjungan, jenis) {
    var s = {};
    kunjungan.forEach(function (k) { if (k.jenis === jenis) s[k.siswa_id] = true; });
    return Object.keys(s).length;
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
      ['Murid sudah diterjunkan', jmlMurid(d.kunjungan, 'penerjunan')],
      ['Murid sudah ditarik', jmlMurid(d.kunjungan, 'penarikan')],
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
      { id: 'plot', judul: 'Plot pembimbing' },
      { id: 'pengaturan', judul: 'Pengaturan PKL' },
      { id: 'profil', judul: 'Akun', kolom: [
        ['Nama', function (r) { return r.nama; }],
        ['Peran', function (r) { return r.peran; }, 'peran'],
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
        ['Status PKL', function (r) { return r.status_pkl; }, 'status_pkl'],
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
        ['Jenis', function (r) { return JENIS_LABEL[r.jenis || 'monitoring']; }, 'jenis_kunjungan'],
        ['Murid', function (r, c) { return nama(c.siswa, r.siswa_id); }],
        ['Kelas', function (r, c) { return (c.siswa[r.siswa_id] || {}).kelas; }],
        ['Pembimbing', function (r, c) { return nama(c.profil, r.pembimbing_id); }],
        ['Kehadiran', function (r) { return r.kehadiran; }, 'kehadiran'],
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
        ['Butuh bantuan', function (r) { return ya(r.butuh_bantuan); }, 'bantuan'],
        ['Status', function (r) { return r.status; }, 'status_kejadian'],
        ['Tanggapan panitia', function (r) { return r.tanggapan_panitia; }]
      ] },
      { id: 'laporan', judul: 'Laporan siswa', kolom: [
        ['Siswa', function (r, c) { return nama(c.profil, r.siswa_id); }],
        ['Status', function (r) { return r.status; }, 'status_laporan'],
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

  /* ---------- Formulir tambah/ubah (definisi murni) ---------- */
  function opsiKontrol(nama) {
    var k = root.PKLKontrol && root.PKLKontrol.OPSI;
    return ((k && k[nama]) || []).map(function (o) { return [o, o]; });
  }

  function pilihanPembimbing(d) {
    return d.profil.filter(function (p) { return p.peran === 'pembimbing'; })
      .sort(function (a, b) { return String(a.nama).localeCompare(String(b.nama)); })
      .map(function (p) { return [p.id, p.nama]; });
  }

  /**
   * Definisi isian per tab. Setiap isian: k (kolom), label, tipe (teks|area|pilih|tanggal|angka|cek|sandi),
   * wajib, maks, opsi [[nilai,label]], hanyaBuat (tak bisa diubah), kosong (nilai bila dikosongkan; bawaan null).
   */
  function definisiForm(id, d) {
    var murid = d.siswa.slice().sort(function (a, b) { return String(a.nama).localeCompare(String(b.nama)); })
      .map(function (s) { return [s.id, s.nama + ' (' + s.kelas + ')']; });
    var tempat = d.tempat.slice().sort(function (a, b) { return String(a.nama).localeCompare(String(b.nama)); })
      .map(function (t) { return [t.id, t.nama]; });
    var yn = [['Sudah', 'Sudah'], ['Belum', 'Belum']];
    var f = {
      profil: { kata: 'akun', fields: [
        { k: 'nomor_induk', label: 'Nama pengguna', tipe: 'teks', wajib: true, maks: 41, hanyaBuat: true, bantuan: 'Huruf kecil, angka, titik, strip. Dipakai untuk login dan tidak bisa diubah.' },
        { k: 'nama', label: 'Nama lengkap', tipe: 'teks', wajib: true, maks: 120 },
        { k: 'peran', label: 'Peran', tipe: 'pilih', wajib: true, hanyaBuat: true, opsi: [['pembimbing', 'Pembimbing'], ['admin', 'Super Admin']] },
        { k: 'prodi', label: 'Prodi (opsional)', tipe: 'pilih', opsi: PRODI.map(function (p) { return [p, p]; }) },
        { k: 'sandi', label: 'Kata sandi', tipe: 'sandi', wajib: true, hanyaBuat: true, min: 8, bantuan: 'Minimal 8 karakter. Catat dan berikan ke pemiliknya.' }
      ] },
      siswa: { kata: 'murid', fields: [
        { k: 'nama', label: 'Nama murid', tipe: 'teks', wajib: true, maks: 120 },
        { k: 'kelas', label: 'Kelas', tipe: 'teks', wajib: true, maks: 30, bantuan: 'Contoh: XII RPL 1' },
        { k: 'prodi', label: 'Prodi', tipe: 'pilih', opsi: PRODI.map(function (p) { return [p, p]; }) },
        { k: 'pembimbing_id', label: 'Pembimbing', tipe: 'pilih', wajib: true, opsi: pilihanPembimbing(d) },
        { k: 'tempat_id', label: 'Tempat PKL', tipe: 'pilih', opsi: tempat },
        { k: 'status_pkl', label: 'Status PKL', tipe: 'pilih', opsi: opsiKontrol('status_pkl') },
        { k: 'tgl_mulai_pkl', label: 'Tanggal mulai PKL', tipe: 'tanggal' },
        { k: 'buku_jurnal', label: 'Buku jurnal', tipe: 'pilih', opsi: yn },
        { k: 'tgl_ambil_jurnal', label: 'Tanggal ambil jurnal', tipe: 'tanggal' },
        { k: 'penyerahan_resmi', label: 'Penyerahan resmi', tipe: 'pilih', opsi: yn },
        { k: 'tgl_penyerahan', label: 'Tanggal penyerahan', tipe: 'tanggal' },
        { k: 'mou', label: 'MoU', tipe: 'pilih', opsi: opsiKontrol('mou') },
        { k: 'ba', label: 'BA', tipe: 'pilih', opsi: yn },
        { k: 'bpjs', label: 'BPJS', tipe: 'pilih', opsi: opsiKontrol('bpjs') },
        { k: 'kendala', label: 'Kendala / catatan', tipe: 'area', maks: 2000 },
        { k: 'tindak_lanjut', label: 'Tindak lanjut', tipe: 'area', maks: 2000 }
      ] },
      tempat: { kata: 'tempat PKL', fields: [
        { k: 'nama', label: 'Nama tempat', tipe: 'teks', wajib: true, maks: 200 },
        { k: 'alamat', label: 'Alamat', tipe: 'area', maks: 500 },
        { k: 'kontak', label: 'Kontak', tipe: 'teks', maks: 120 },
        { k: 'pendamping', label: 'Pendamping di tempat', tipe: 'teks', maks: 200 }
      ] },
      kunjungan: { kata: 'kunjungan', fields: [
        { k: 'tanggal', label: 'Tanggal', tipe: 'tanggal', wajib: true },
        { k: 'jenis', label: 'Jenis kunjungan', tipe: 'pilih', wajib: true, opsi: [['penerjunan', 'Penerjunan'], ['monitoring', 'Monitoring'], ['penarikan', 'Penarikan']], bantuan: 'Maksimal 1 penerjunan (pertama), 1 penarikan (terakhir), sisanya monitoring.' },
        { k: 'siswa_id', label: 'Murid', tipe: 'pilih', wajib: true, hanyaBuat: true, opsi: murid, bantuan: 'Pembimbing kunjungan mengikuti pembimbing murid.' },
        { k: 'kehadiran', label: 'Kehadiran', tipe: 'pilih', wajib: true, opsi: [['hadir', 'Hadir'], ['izin', 'Izin'], ['sakit', 'Sakit'], ['alpha', 'Alpha']] },
        { k: 'sikap', label: 'Sikap (1-4)', tipe: 'angka', wajib: true, min: 1, max: 4 },
        { k: 'kesesuaian', label: 'Kesesuaian (1-4)', tipe: 'angka', wajib: true, min: 1, max: 4 },
        { k: 'catatan', label: 'Catatan', tipe: 'area', maks: 4000, kosong: '' },
        { k: 'tindak_lanjut', label: 'Tindak lanjut', tipe: 'area', maks: 2000, kosong: '' }
      ] },
      kejadian: { kata: 'kejadian', fields: [
        { k: 'tanggal', label: 'Tanggal', tipe: 'tanggal', wajib: true },
        { k: 'siswa_id', label: 'Murid', tipe: 'pilih', wajib: true, hanyaBuat: true, opsi: murid, bantuan: 'Penulis kejadian mengikuti pembimbing murid.' },
        { k: 'kejadian', label: 'Kejadian', tipe: 'area', wajib: true, maks: 4000 },
        { k: 'tindakan', label: 'Tindakan yang dilakukan', tipe: 'area', maks: 4000, kosong: '' },
        { k: 'butuh_bantuan', label: 'Butuh bantuan panitia', tipe: 'cek' },
        { k: 'status', label: 'Status', tipe: 'pilih', wajib: true, opsi: [['Proses', 'Proses'], ['Selesai', 'Selesai']] },
        { k: 'tanggapan_panitia', label: 'Tanggapan panitia', tipe: 'area', maks: 4000, kosong: '' }
      ] }
    };
    return f[id] || null;
  }

  function tanggalSah(t) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return false;
    var d = new Date(t + 'T00:00:00Z');
    return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t;
  }

  /**
   * Memeriksa dan merapikan isian. `mode`: 'buat' | 'ubah' (isian hanyaBuat dilewati saat ubah).
   * -> { galat: {kolom: pesan}, data: {kolom: nilai} }
   */
  function periksaForm(fields, nilai, mode) {
    var galat = {}, data = {};
    fields.forEach(function (f) {
      if (f.hanyaBuat && mode === 'ubah') return;
      var mentah = nilai[f.k];
      if (f.tipe === 'cek') { data[f.k] = !!mentah; return; }
      var v = mentah == null ? '' : String(mentah).trim();
      if (!v) {
        if (f.wajib) galat[f.k] = f.label + ' wajib diisi.';
        else data[f.k] = f.kosong === undefined ? null : f.kosong;
        return;
      }
      if (f.maks && v.length > f.maks) { galat[f.k] = f.label + ' maksimal ' + f.maks + ' karakter.'; return; }
      if (f.tipe === 'sandi' && v.length < (f.min || 8)) { galat[f.k] = f.label + ' minimal ' + (f.min || 8) + ' karakter.'; return; }
      if (f.k === 'nomor_induk' && !/^[a-z0-9][a-z0-9.-]{1,40}$/.test(v.toLowerCase())) {
        galat[f.k] = 'Nama pengguna hanya huruf kecil, angka, titik, dan strip (2-41 karakter).'; return;
      }
      if (f.tipe === 'tanggal' && !tanggalSah(v)) { galat[f.k] = f.label + ' bukan tanggal yang sah.'; return; }
      if (f.tipe === 'angka') {
        var n = Number(v);
        if (!/^-?\d+$/.test(v) || n < f.min || n > f.max) { galat[f.k] = f.label + ' harus angka ' + f.min + ' sampai ' + f.max + '.'; return; }
        data[f.k] = n; return;
      }
      if (f.tipe === 'pilih' && f.opsi && f.opsi.length && !f.opsi.some(function (o) { return o[0] === v; })) { galat[f.k] = f.label + ': pilihan tidak dikenal.'; return; }
      data[f.k] = f.k === 'nomor_induk' ? v.toLowerCase() : v;
    });
    return { galat: galat, data: data };
  }

  /** Galat Supabase/Postgres -> pesan yang bisa dibaca pengguna. */
  function pesanGalat(e) {
    var m = String((e && e.message) || '');
    var kode = e && e.code;
    if (/Hanya admin|row-level security|permission denied/i.test(m) || kode === '42501') {
      return 'Tidak diizinkan. Pastikan migrasi-admin.sql sudah dijalankan dan Anda masuk sebagai admin.';
    }
    if (/Could not find the function|schema cache/i.test(m)) return 'Fungsi admin belum ada di database. Jalankan supabase/migrasi-admin.sql di SQL Editor.';
    if (kode === '23505' || /duplicate key|sudah dipakai/i.test(m)) {
      return /sudah dipakai/i.test(m) ? m : 'Data yang sama sudah ada (nama pengguna, tempat, atau murid dengan kelas yang sama).';
    }
    if (kode === '23503' || /foreign key|masih membimbing|tercatat pada/i.test(m)) {
      return /masih|tercatat|tidak ditemukan/i.test(m) ? m : 'Data ini masih dipakai data lain, jadi belum bisa dihapus.';
    }
    if (/masa depan/i.test(m)) return 'Tanggal tidak boleh di masa depan.';
    if (kode === '23514' && /minimal|hanya huruf|wajib|Peran harus|tidak bisa dihapus|kuota|masa PKL|penerjunan|penarikan|monitoring/i.test(m)) return m;
    if (kode === '23514') return 'Isian tidak memenuhi aturan. Periksa kembali isian Anda.';
    if (/Failed to fetch|NetworkError|network/i.test(m)) return 'Tidak bisa terhubung ke server. Periksa koneksi lalu coba lagi.';
    return 'Data belum bisa disimpan. Periksa isian dan koneksi, lalu coba lagi.';
  }

  /** Kata sandi acak yang tidak memuat huruf mirip (l, I, O, 0, 1). */
  function sandiAcak(panjang) {
    var n = panjang || 12, hasil = '';
    var c = root.crypto;
    var buf = new Uint32Array(n);
    if (c && c.getRandomValues) c.getRandomValues(buf); else for (var i = 0; i < n; i++) buf[i] = Math.floor(Math.random() * 4294967296);
    for (var j = 0; j < n; j++) hasil += HURUF_SANDI.charAt(buf[j] % HURUF_SANDI.length);
    return hasil;
  }

  var LENCANA = {
    peran: { admin: 'info', pembimbing: 'netral' },
    jenis_kunjungan: { Penerjunan: 'info', Monitoring: 'netral', Penarikan: 'warn' },
    status_pkl: { 'Sudah mulai PKL': 'ok', 'Mengundurkan diri': 'bahaya' },
    kehadiran: { hadir: 'ok', izin: 'warn', sakit: 'warn', alpha: 'bahaya' },
    status_kejadian: { Selesai: 'ok', Proses: 'warn' },
    bantuan: { Ya: 'bahaya', Tidak: 'netral' },
    status_laporan: { disetujui: 'ok', dikirim: 'info', perlu_revisi: 'warn', draf: 'netral' }
  };

  /** Warna lencana untuk sebuah nilai ('ok' | 'warn' | 'bahaya' | 'info' | 'netral'); '' bila nilai kosong. */
  function kelasLencana(kunci, nilai) {
    if (nilai === '' || nilai == null) return '';
    var peta = LENCANA[kunci] || {};
    return peta[nilai] || (kunci === 'status_pkl' ? 'warn' : 'netral');
  }

  var api = {
    kelasLencana: kelasLencana, progresPembimbing: progresPembimbing, bandingkan: bandingkan, hitungTab: hitungTab, SARING: SARING,
    selCsv: selCsv, barisCsv: barisCsv, cocok: cocok, ringkasAdmin: ringkasAdmin,
    definisiTab: definisiTab, buatKonteks: buatKonteks, barisTab: barisTab,
    definisiForm: definisiForm, periksaForm: periksaForm, pesanGalat: pesanGalat, sandiAcak: sandiAcak,
    mulai: function () {}
  };
  if (typeof document === 'undefined') return api;

  /* ====================================================================== */
  /* Bagian browser                                                         */
  /* ====================================================================== */
  var $ = function (id) { return document.getElementById(id); };
  var TABEL = { profil: 'profil', siswa: 'siswa', tempat: 'tempat_pkl', kunjungan: 'kunjungan', kejadian: 'log_kejadian', laporan: 'laporan' };
  var KOLOM_BACA = {
    profil: 'id, nama, peran, prodi, nomor_induk',
    siswa: 'id, nama, kelas, prodi, pembimbing_id, tempat_id, status_pkl, tgl_mulai_pkl, tgl_ambil_jurnal, buku_jurnal, penyerahan_resmi, tgl_penyerahan, mou, ba, bpjs, kendala, tindak_lanjut',
    tempat: 'id, nama, alamat, kontak, pendamping',
    kunjungan: 'id, siswa_id, pembimbing_id, tanggal, jenis, kehadiran, sikap, kesesuaian, catatan, tindak_lanjut',
    kejadian: 'id, tanggal, siswa_id, pembimbing_id, kejadian, tindakan, butuh_bantuan, status, tanggapan_panitia',
    laporan: 'id, siswa_id, status, dikirim_pada, diperbarui_pada'
  };
  var URUT = { profil: 'nama', siswa: 'nama', tempat: 'nama', kunjungan: 'tanggal', kejadian: 'tanggal', laporan: 'diperbarui_pada' };
  var BISA_TAMBAH = { profil: 1, siswa: 1, tempat: 1, kunjungan: 1, kejadian: 1 };
  var BISA_UBAH = BISA_TAMBAH;
  var NAMA_BARIS = { profil: 'akun', siswa: 'murid', tempat: 'tempat PKL', kunjungan: 'kunjungan', kejadian: 'kejadian', laporan: 'laporan' };
  var data = null, konteks = null, tabs = definisiTab(), aktif = 'ringkasan', barisAktif = [], terpilih = {}, hal = 1, halP = 1, ukuran = 25, tabSaring = '', urut = { kolom: -1, arah: 'asc' };

  function el(tag, kelas, teks) {
    var e = document.createElement(tag);
    if (kelas) e.className = kelas;
    if (teks != null) e.textContent = teks;
    return e;
  }
  function klien() { return root.PKLAuth.klien(); }

  /** Semua baris sebuah tabel, per halaman 1000 (batas Supabase). */
  async function bacaSemua(kunci) {
    var hasil = [];
    for (var dari = 0; ; dari += HALAMAN) {
      var r = await klien().from(TABEL[kunci]).select(KOLOM_BACA[kunci])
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
    var pr = await klien().from('pkl_periode').select('mulai, selesai, maks_kunjungan').limit(1);
    d.periode = !pr.error && pr.data && pr.data.length ? pr.data[0] : null; /* null: migrasi kuota belum dijalankan */
    return d;
  }

  var KETERANGAN = {
    ringkasan: 'Pantau seluruh layanan PKL. Kelola data lewat menu di samping.',
    pengaturan: 'Masa PKL dan batas kunjungan per murid. Berlaku untuk semua pembimbing.',
    plot: 'Pindahkan murid ke pembimbing lain. Centang murid, pilih pembimbing tujuan, lalu pindahkan.',
    profil: 'Akun yang bisa masuk. Tambah akun, ganti kata sandi, atau hapus. Kata sandi tidak pernah ditampilkan.',
    siswa: 'Data murid beserta pembimbing, tempat PKL, dan status kontrolnya.',
    tempat: 'Daftar tempat PKL dengan kontak dan jumlah murid.',
    kunjungan: 'Catatan kunjungan pembimbing ke tempat PKL.',
    kejadian: 'Log kejadian dari pembimbing beserta tanggapan panitia.',
    laporan: 'Laporan siswa (alur lama). Hanya bisa dihapus.'
  };

  function dariHash() {
    var h = String(root.location.hash || '').replace('#', '');
    return tabs.some(function (t) { return t.id === h; }) ? h : 'ringkasan';
  }

  function pasangLencana() {
    if (!root.PKLKepala || !root.PKLKepala.lencana) return;
    tabs.forEach(function (t) { if (t.kolom) root.PKLKepala.lencana(t.id, data[t.id].length); });
  }

  /* ---------- Kabar singkat (berhasil / gagal) ---------- */
  var timerKabar = null;
  function kabar(teks, galat) {
    var k = $('kabar');
    k.textContent = teks;
    k.className = 'kabar ' + (galat ? 'kabar--galat' : 'kabar--ok');
    k.hidden = false;
    clearTimeout(timerKabar);
    if (!galat) timerKabar = setTimeout(function () { k.hidden = true; }, 6000);
  }

  /* ---------- Dialog ---------- */
  function buatDialog(judul) {
    var dlg = el('dialog', 'dlg');
    dlg.setAttribute('aria-labelledby', 'dlg-judul');
    var kep = el('div', 'dlg__kepala');
    var h = el('h2', 'dlg__judul', judul);
    h.id = 'dlg-judul';
    kep.appendChild(h);
    dlg.appendChild(kep);
    dlg.addEventListener('close', function () { dlg.remove(); });
    document.body.appendChild(dlg);
    return dlg;
  }

  function tombol(teks, kelas, klik) {
    var b = el('button', 'tombol ' + (kelas || ''), teks);
    b.type = 'button';
    if (klik) b.addEventListener('click', klik);
    return b;
  }

  function konfirmasi(opsi) {
    var dlg = buatDialog(opsi.judul);
    var isi = el('div', 'dlg__isi');
    isi.appendChild(el('p', 'dlg__teks', opsi.teks));
    var galat = el('p', 'form-error', '');
    galat.hidden = true;
    galat.setAttribute('role', 'alert');
    isi.appendChild(galat);
    dlg.appendChild(isi);
    var kaki = el('div', 'dlg__kaki');
    var batal = tombol('Batal', '', function () { dlg.close(); });
    var ya = tombol(opsi.tombol || 'Ya', opsi.bahaya ? 'tombol--bahaya' : 'tombol--utama');
    ya.addEventListener('click', function () {
      ya.disabled = true; batal.disabled = true;
      galat.hidden = true;
      opsi.onYa().then(function () { dlg.close(); }).catch(function (e) {
        galat.textContent = pesanGalat(e);
        galat.hidden = false;
        ya.disabled = false; batal.disabled = false;
      });
    });
    kaki.appendChild(batal); kaki.appendChild(ya);
    dlg.appendChild(kaki);
    dlg.showModal();
    batal.focus();
  }

  /** Dialog formulir. opsi: judul, fields, nilai, mode, onSimpan(data) -> Promise. */
  function formulir(opsi) {
    var dlg = buatDialog(opsi.judul);
    var form = el('form', 'dlg__isi');
    form.noValidate = true;
    var kontrol = {}, pesan = {};
    opsi.fields.forEach(function (f) {
      if (f.hanyaBuat && opsi.mode === 'ubah') return;
      var kotak = el('div', 'field' + (f.tipe === 'area' || f.tipe === 'cek' ? ' field--lebar' : ''));
      var id = 'fld-' + f.k;
      var nilai = opsi.nilai[f.k] == null ? '' : opsi.nilai[f.k];
      var input;
      if (f.tipe === 'cek') {
        var baris = el('label', 'field__cek');
        input = el('input');
        input.type = 'checkbox';
        input.checked = !!opsi.nilai[f.k];
        input.id = id;
        baris.appendChild(input);
        baris.appendChild(document.createTextNode(' ' + f.label));
        kotak.appendChild(baris);
      } else {
        var lab = el('label', 'field__label', f.label + (f.wajib ? ' *' : ''));
        lab.setAttribute('for', id);
        kotak.appendChild(lab);
        if (f.tipe === 'area') {
          input = el('textarea', 'field__input field__input--polos field__input--teks');
          input.value = nilai;
        } else if (f.tipe === 'pilih') {
          input = el('select', 'field__input field__input--polos');
          var kosong = el('option', null, f.wajib ? '— pilih —' : '— kosong —');
          kosong.value = '';
          input.appendChild(kosong);
          f.opsi.forEach(function (o) { var op = el('option', null, o[1]); op.value = o[0]; input.appendChild(op); });
          input.value = nilai;
        } else {
          input = el('input', 'field__input field__input--polos');
          input.type = f.tipe === 'tanggal' ? 'date' : f.tipe === 'angka' ? 'number' : 'text';
          if (f.tipe === 'angka') { input.min = f.min; input.max = f.max; input.inputMode = 'numeric'; }
          input.autocomplete = 'off';
          input.value = nilai;
        }
        input.id = id;
        if (f.tipe === 'sandi') {
          var grup = el('div', 'field__baris');
          grup.appendChild(input);
          grup.appendChild(tombol('Acak', 'tombol--kecil', function () { input.value = sandiAcak(12); input.focus(); }));
          kotak.appendChild(grup);
        } else kotak.appendChild(input);
      }
      if (f.bantuan) kotak.appendChild(el('p', 'field__bantu', f.bantuan));
      var p = el('p', 'field__error');
      p.hidden = true;
      p.id = 'gal-' + f.k;
      input.setAttribute('aria-describedby', p.id);
      kotak.appendChild(p);
      kontrol[f.k] = input; pesan[f.k] = p;
      form.appendChild(kotak);
    });
    var galatUmum = el('p', 'form-error', '');
    galatUmum.hidden = true;
    galatUmum.setAttribute('role', 'alert');
    form.appendChild(galatUmum);
    dlg.appendChild(form);

    var kaki = el('div', 'dlg__kaki');
    if (opsi.aksi && opsi.aksi.length) {
      var kiri = el('div', 'dlg__kiri');
      opsi.aksi.forEach(function (a) {
        kiri.appendChild(tombol(a.label, a.bahaya ? 'tombol--bahaya-teks' : '', function () { dlg.close(); a.onKlik(); }));
      });
      kaki.appendChild(kiri);
    }
    var batal = tombol('Batal', '', function () { dlg.close(); });
    var simpan = tombol('Simpan', 'tombol--utama');
    simpan.type = 'submit';
    kaki.appendChild(batal); kaki.appendChild(simpan);
    form.appendChild(kaki);

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var nilai = {};
      Object.keys(kontrol).forEach(function (k) { nilai[k] = kontrol[k].type === 'checkbox' ? kontrol[k].checked : kontrol[k].value; });
      var hasil = periksaForm(opsi.fields, nilai, opsi.mode);
      Object.keys(pesan).forEach(function (k) {
        pesan[k].textContent = hasil.galat[k] || '';
        pesan[k].hidden = !hasil.galat[k];
        kontrol[k].setAttribute('aria-invalid', hasil.galat[k] ? 'true' : 'false');
      });
      var pertama = Object.keys(hasil.galat)[0];
      if (pertama) { kontrol[pertama].focus(); return; }
      galatUmum.hidden = true;
      simpan.disabled = true; batal.disabled = true; simpan.textContent = 'Menyimpan…';
      opsi.onSimpan(hasil.data).then(function () { dlg.close(); }).catch(function (err) {
        galatUmum.textContent = pesanGalat(err);
        galatUmum.hidden = false;
        simpan.disabled = false; batal.disabled = false; simpan.textContent = 'Simpan';
      });
    });
    dlg.showModal();
    var awal = Object.keys(kontrol)[0];
    if (awal) kontrol[awal].focus();
  }

  /* ---------- Tulis ke database ---------- */
  function perluBaris(r, pesanKosong) {
    if (r.error) throw r.error;
    if (!r.data || !r.data.length) throw new Error(pesanKosong);
    return r.data[0];
  }

  async function simpan(id, nilai, baris) {
    var c = klien(), r;
    if (id === 'profil') {
      if (!baris) {
        r = await c.rpc('admin_buat_akun', { p_username: nilai.nomor_induk, p_nama: nilai.nama, p_peran: nilai.peran, p_sandi: nilai.sandi });
        if (r.error) throw r.error;
        return;
      }
      r = await c.from('profil').update({ nama: nilai.nama, prodi: nilai.prodi }).eq('id', baris.id).select('id');
      perluBaris(r, 'Akun tidak dapat diubah.');
      return;
    }
    var tabel = TABEL[id];
    var isi = Object.assign({}, nilai);
    if (id === 'kunjungan' || id === 'kejadian') {
      if (!baris) {
        var m = konteks.siswa[isi.siswa_id];
        if (!m) throw new Error('Murid tidak ditemukan.');
        isi.pembimbing_id = m.pembimbing_id;
      } else {
        delete isi.siswa_id;
      }
    }
    if (baris) r = await c.from(tabel).update(isi).eq('id', baris.id).select('id');
    else r = await c.from(tabel).insert(isi).select('id');
    perluBaris(r, 'Data tidak dapat disimpan.');
  }

  async function hapus(id, baris) {
    var c = klien(), r;
    if (id === 'profil') {
      r = await c.rpc('admin_hapus_akun', { p_id: baris.id });
      if (r.error) throw r.error;
      return;
    }
    r = await c.from(TABEL[id]).delete().eq('id', baris.id).select('id');
    perluBaris(r, 'Data tidak dapat dihapus (mungkin sudah tidak ada atau tidak diizinkan).');
  }

  async function muatUlang() {
    var garis = el('div', 'loadbar'); /* garis proses tipis; data lama tetap tampil selama dimuat ulang */
    garis.setAttribute('aria-hidden', 'true');
    document.body.appendChild(garis);
    try {
      data = await muatSemua();
      konteks = buatKonteks(data);
      pasangLencana();
      gambar();
    } finally {
      garis.remove();
    }
  }

  var selesai_ = function (teks) { return selesai(teks); };

  function selesai(teks) {
    return muatUlang().then(function () { kabar(teks, false); }).catch(function () {
      kabar(teks + ' Tetapi daftar belum bisa dimuat ulang; muat ulang halaman.', false);
    });
  }

  /* ---------- Aksi per tab ---------- */
  function namaBaris(id, r) {
    if (id === 'profil' || id === 'siswa' || id === 'tempat') return r.nama;
    if (id === 'laporan') return 'laporan ' + ((konteks.profil[r.siswa_id] || {}).nama || '');
    var m = konteks.siswa[r.siswa_id];
    return (id === 'kunjungan' ? 'kunjungan ' : 'kejadian ') + (m ? m.nama : '') + ' ' + tgl(r.tanggal);
  }

  function akibatHapus(id) {
    if (id === 'siswa') return ' Kunjungan dan kejadian murid ini ikut terhapus.';
    if (id === 'tempat') return ' Murid yang memakai tempat ini menjadi tanpa tempat.';
    if (id === 'profil') return ' Akun tidak bisa masuk lagi.';
    return '';
  }

  function dialogTambah(id) {
    var def = definisiForm(id, data);
    var awal = id === 'kejadian' ? { status: 'Proses' } : id === 'kunjungan' ? { jenis: 'monitoring' } : id === 'profil' ? { peran: 'pembimbing', sandi: sandiAcak(12) } : {};
    formulir({
      judul: 'Tambah ' + NAMA_BARIS[id], fields: def.fields, nilai: awal, mode: 'buat',
      onSimpan: function (nilai) { return simpan(id, nilai, null).then(function () { return selesai(NAMA_BARIS[id].charAt(0).toUpperCase() + NAMA_BARIS[id].slice(1) + ' ditambahkan.'); }); }
    });
  }

  function dialogUbah(id, baris) {
    var def = definisiForm(id, data);
    var nilai = Object.assign({}, baris);
    ['tanggal', 'tgl_mulai_pkl', 'tgl_ambil_jurnal', 'tgl_penyerahan'].forEach(function (k) { if (nilai[k]) nilai[k] = tgl(nilai[k]); });
    formulir({
      judul: 'Ubah ' + NAMA_BARIS[id], fields: def.fields, nilai: nilai, mode: 'ubah', aksi: aksiBaris(id, baris),
      onSimpan: function (isi) { return simpan(id, isi, baris).then(function () { return selesai('Perubahan disimpan.'); }); }
    });
  }

  function dialogSandi(baris) {
    var fields = [{ k: 'sandi', label: 'Kata sandi baru', tipe: 'sandi', wajib: true, min: 8, bantuan: 'Minimal 8 karakter. Catat dan berikan ke ' + baris.nama + '.' }];
    formulir({
      judul: 'Ganti kata sandi: ' + baris.nama, fields: fields, nilai: { sandi: sandiAcak(12) }, mode: 'buat',
      onSimpan: function (v) {
        return klien().rpc('admin_ganti_sandi', { p_id: baris.id, p_sandi: v.sandi }).then(function (r) {
          if (r.error) throw r.error;
          kabar('Kata sandi ' + baris.nama + ' diganti.', false);
        });
      }
    });
  }

  function aksiBaris(id, baris) {
    var a = [];
    if (id === 'profil') a.push({ label: 'Ganti sandi', onKlik: function () { dialogSandi(baris); } });
    a.push({ label: 'Hapus', bahaya: true, onKlik: function () { dialogHapus(id, baris); } });
    return a;
  }

  /** Laporan siswa hanya bisa dilihat dan dihapus. */
  function dialogRincian(id, baris) {
    var tab = tabs.filter(function (t) { return t.id === id; })[0];
    var dlg = buatDialog('Rincian ' + NAMA_BARIS[id]);
    var isi = el('dl', 'dlg__rincian');
    tab.kolom.forEach(function (k) {
      var v = k[1](baris, konteks);
      isi.appendChild(el('dt', null, k[0]));
      isi.appendChild(el('dd', null, v == null || v === '' ? '—' : String(v)));
    });
    dlg.appendChild(isi);
    var kaki = el('div', 'dlg__kaki');
    var kiri = el('div', 'dlg__kiri');
    kiri.appendChild(tombol('Hapus', 'tombol--bahaya-teks', function () { dlg.close(); dialogHapus(id, baris); }));
    kaki.appendChild(kiri);
    kaki.appendChild(tombol('Tutup', 'tombol--utama', function () { dlg.close(); }));
    dlg.appendChild(kaki);
    dlg.showModal();
  }

  function dialogHapus(id, baris) {
    konfirmasi({
      judul: 'Hapus ' + NAMA_BARIS[id] + '?', bahaya: true, tombol: 'Hapus',
      teks: 'Yakin menghapus ' + namaBaris(id, baris) + '? Tindakan ini tidak bisa dibatalkan.' + akibatHapus(id),
      onYa: function () { return hapus(id, baris).then(function () { return selesai('Data dihapus.'); }); }
    });
  }

  /* ---------- Gambar tabel ---------- */
  function tabAktif() { return tabs.filter(function (t) { return t.id === aktif; })[0]; }

  function gambarTabSaring(tab) {
    var w = $('tabs-saring');
    var def = SARING[tab.id];
    w.textContent = '';
    w.hidden = !def;
    if (!def) return;
    var hitung = hitungTab(data[tab.id], def.ambil);
    var semuaN = data[tab.id].length;
    var daftar = [['', 'Semua', semuaN]].concat(def.opsi.filter(function (o) { return hitung[o[0]] || o[0] === tabSaring; }).map(function (o) { return [o[0], o[1], hitung[o[0]] || 0]; }));
    daftar.forEach(function (x) {
      var b = el('button', 'tab-garis', x[1]);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(x[0] === tabSaring));
      b.appendChild(el('span', 'tab-garis__n', String(x[2])));
      b.addEventListener('click', function () { tabSaring = x[0]; hal = 1; gambar(); });
      w.appendChild(b);
    });
  }

  function gambar() {
    var tab = tabAktif();
    $('h-admin').textContent = tab.judul;
    $('admin-sub').textContent = KETERANGAN[aktif] || '';
    $('ringkas').hidden = aktif !== 'ringkasan';
    $('tabel-area').hidden = aktif === 'ringkasan' || aktif === 'plot' || aktif === 'pengaturan';
    $('plot-area').hidden = aktif !== 'plot';
    $('pengaturan-area').hidden = aktif !== 'pengaturan';
    $('btn-tambah').hidden = !BISA_TAMBAH[aktif];
    if (aktif === 'ringkasan') { gambarRingkas(); return; }
    if (aktif === 'pengaturan') { gambarPengaturan(); return; }
    if (aktif === 'plot') { gambarPlot(); return; }
    $('btn-tambah').textContent = '+ Tambah ' + NAMA_BARIS[aktif];

    var kata = $('f-cari').value;
    gambarTabSaring(tab);
    var def = SARING[tab.id];
    var sumber = def && tabSaring ? data[tab.id].filter(function (r) { return def.ambil(r) === tabSaring; }) : data[tab.id];
    var semuaBaris = sumber.map(function (r) {
      return { r: r, teks: tab.kolom.map(function (k) { var v = k[1](r, konteks); return v == null ? '' : String(v); }) };
    });
    var lolos = semuaBaris.filter(function (x) { return cocok(x.teks, kata); });
    if (urut.kolom >= 0) lolos.sort(function (a, b) { return bandingkan(a.teks[urut.kolom], b.teks[urut.kolom], urut.arah); });
    barisAktif = lolos.map(function (x) { return x.teks; });

    var pg = root.PKLHalaman.potong(lolos, hal, ukuran);
    hal = pg.info.halaman;
    var t = $('tabel');
    t.textContent = '';
    var kep = el('thead');
    var tr = el('tr');
    tab.kolom.forEach(function (k, i) {
      var th = el('th');
      th.scope = 'col';
      var aktifUrut = urut.kolom === i;
      th.setAttribute('aria-sort', aktifUrut ? (urut.arah === 'asc' ? 'ascending' : 'descending') : 'none');
      var tombolUrut = el('button', 'th-urut');
      tombolUrut.type = 'button';
      tombolUrut.appendChild(document.createTextNode(k[0]));
      tombolUrut.appendChild(el('span', 'th-urut__panah', aktifUrut ? (urut.arah === 'asc' ? '↑' : '↓') : '↕'));
      tombolUrut.addEventListener('click', function (e) {
        e.stopPropagation();
        urut = { kolom: i, arah: aktifUrut && urut.arah === 'asc' ? 'desc' : 'asc' };
        hal = 1;
        gambar();
      });
      th.appendChild(tombolUrut);
      tr.appendChild(th);
    });
    kep.appendChild(tr);
    t.appendChild(kep);
    var badan = el('tbody');
    var buka = tab.id === 'laporan' ? dialogRincian : dialogUbah;
    pg.baris.forEach(function (x) {
      var r = el('tr', 'tabel__baris');
      x.teks.forEach(function (v, i) {
        var td = el('td');
        var jenis = tab.kolom[i][2];
        if (i === 0) {
          var b = el('button', 'tabel__buka', v || '(kosong)');
          b.type = 'button';
          td.appendChild(b);
        } else if (jenis && v) {
          td.appendChild(el('span', 'lencana lencana--' + kelasLencana(jenis, v), v));
        } else if (v.length > 70) {
          var sp = el('span', 'tabel__teks', v);
          sp.title = v;
          td.appendChild(sp);
        } else td.textContent = v;
        r.appendChild(td);
      });
      r.addEventListener('click', function () { buka(tab.id, x.r); });
      badan.appendChild(r);
    });
    t.appendChild(badan);
    var kw = $('kartu-baris');
    kw.textContent = '';
    pg.baris.forEach(function (x) {
      var a = el('article', 'kartu-baris');
      var judul = el('button', 'kartu-baris__judul', x.teks[0] || '(kosong)');
      judul.type = 'button';
      a.appendChild(judul);
      x.teks.forEach(function (v, i) {
        if (i === 0 || v === '') return;
        var ps = el('div', 'kartu-baris__pasang');
        ps.appendChild(el('span', 'kartu-baris__label', tab.kolom[i][0]));
        var nilai = el('span', 'kartu-baris__nilai');
        var jenis = tab.kolom[i][2];
        if (jenis) nilai.appendChild(el('span', 'lencana lencana--' + kelasLencana(jenis, v), v));
        else nilai.textContent = v.length > 140 ? v.slice(0, 140) + '…' : v;
        ps.appendChild(nilai);
        a.appendChild(ps);
      });
      a.addEventListener('click', function () { buka(tab.id, x.r); });
      kw.appendChild(a);
    });
    $('jumlah').textContent = lolos.length === semuaBaris.length ? semuaBaris.length + ' baris' : lolos.length + ' dari ' + semuaBaris.length + ' baris';
    $('tidak-hasil').hidden = lolos.length > 0 || !semuaBaris.length;
    root.PKLHalaman.pasang($('halaman'), {
      total: lolos.length, halaman: hal, ukuran: ukuran, satuan: NAMA_BARIS[tab.id], pilihanUkuran: [10, 25, 50, 100],
      onGanti: function (h, u) { hal = h; ukuran = u; gambar(); var w = document.querySelector('#tabel-area .tabel-bungkus'); if (w) w.scrollTop = 0; }
    });
  }

  /** Deretan angka bergaris. items: [[label, nilai, perhatian?]] */
  function strip(items) {
    var dl = el('dl', 'strip');
    items.forEach(function (x) {
      var d = el('div', 'strip__sel');
      var dt = el('dt', 'strip__label');
      if (x[2] && x[1] > 0) dt.appendChild(el('span', 'strip__titik', ''));
      dt.appendChild(document.createTextNode(x[0]));
      d.appendChild(dt);
      d.appendChild(el('dd', 'strip__nilai', String(x[1])));
      dl.appendChild(d);
    });
    return dl;
  }

  function gambarRingkas() {
    var w = $('ringkas');
    w.textContent = '';
    var angka = ringkasAdmin(data);
    [['Data layanan', false], ['Perlu ditindaklanjuti', true]].forEach(function (g) {
      w.appendChild(el('h2', 'ringkas-judul', g[0]));
      w.appendChild(strip(angka.filter(function (x) { return !!x[2] === g[1]; })));
    });
    gambarProgres(w);
  }

  function gambarProgres(w) {
    var baris = progresPembimbing(data);
    if (!baris.length) return;
    w.appendChild(el('h2', 'ringkas-judul', 'Progres kunjungan per pembimbing'));
    var bungkus = el('div', 'tabel-bungkus');
    bungkus.tabIndex = 0;
    bungkus.setAttribute('role', 'region');
    bungkus.setAttribute('aria-label', 'Progres kunjungan per pembimbing');
    var t = el('table', 'tabel');
    var kep = el('thead');
    var tr = el('tr');
    ['Pembimbing', 'Murid', 'Diterjunkan', 'Ditarik', 'Belum dikunjungi', 'Terakhir'].forEach(function (j) {
      var th = el('th', null, j);
      th.scope = 'col';
      tr.appendChild(th);
    });
    kep.appendChild(tr);
    t.appendChild(kep);
    var badan = el('tbody');
    baris.forEach(function (b) {
      var r = el('tr');
      r.appendChild(el('td', null, b.nama));
      r.appendChild(el('td', null, String(b.murid)));
      var tTerjun = el('td');
      tTerjun.appendChild(el('span', 'lencana lencana--' + (b.diterjunkan === b.murid ? 'ok' : 'warn'), b.diterjunkan + ' dari ' + b.murid));
      r.appendChild(tTerjun);
      var tTarik = el('td');
      tTarik.appendChild(el('span', 'lencana lencana--' + (b.ditarik === b.murid ? 'ok' : 'netral'), b.ditarik + ' dari ' + b.murid));
      r.appendChild(tTarik);
      var tBelum = el('td');
      tBelum.appendChild(el('span', 'lencana lencana--' + (b.belum ? 'bahaya' : 'ok'), b.belum ? b.belum + ' murid' : 'Tidak ada'));
      r.appendChild(tBelum);
      r.appendChild(el('td', null, b.terakhir ? tgl(b.terakhir) : '—'));
      badan.appendChild(r);
    });
    t.appendChild(badan);
    bungkus.appendChild(t);
    w.appendChild(bungkus);
  }

  /* ---------- Pengaturan masa PKL & batas kunjungan ---------- */
  function ringkasanBatas(maks) {
    return '1 penerjunan + ' + (maks - 2) + ' monitoring + 1 penarikan = ' + maks + ' kunjungan per murid.';
  }

  function gambarPengaturan() {
    var p = data.periode;
    var ada = !!p;
    $('pengaturan-belum').hidden = ada;
    $('form-pengaturan').hidden = !ada;
    if (!ada) return;
    $('p-mulai').value = p.mulai;
    $('p-selesai').value = p.selesai;
    $('p-maks').value = p.maks_kunjungan;
    $('p-ringkas').textContent = ringkasanBatas(p.maks_kunjungan);
  }

  function simpanPengaturan(e) {
    e.preventDefault();
    var mulai = $('p-mulai').value, selesai = $('p-selesai').value, maks = Number($('p-maks').value);
    var galat = $('p-galat');
    galat.hidden = true;
    var pesan = '';
    if (!tanggalSah(mulai) || !tanggalSah(selesai)) pesan = 'Isi tanggal mulai dan selesai dengan benar.';
    else if (selesai <= mulai) pesan = 'Tanggal selesai harus setelah tanggal mulai.';
    else if (!Number.isInteger(maks) || maks < 3 || maks > 50) pesan = 'Batas kunjungan harus angka 3 sampai 50.';
    if (pesan) { galat.textContent = pesan; galat.hidden = false; return; }
    var tombolSimpan = $('p-simpan');
    tombolSimpan.disabled = true;
    klien().from('pkl_periode').update({ mulai: mulai, selesai: selesai, maks_kunjungan: maks }).eq('id', true).select('id').then(function (r) {
      if (r.error) throw r.error;
      if (!r.data || !r.data.length) throw new Error('Pengaturan tidak dapat diubah.');
      return selesai_('Pengaturan disimpan.');
    }).catch(function (err) {
      galat.textContent = pesanGalat(err);
      galat.hidden = false;
    }).then(function () { tombolSimpan.disabled = false; });
  }

  /* ---------- Plot pembimbing ---------- */
  function gambarPlot() {
    var pb = pilihanPembimbing(data);
    var tujuan = $('plot-tujuan'), saring = $('plot-saring');
    var tujuanLama = tujuan.value, saringLama = saring.value;
    [tujuan, saring].forEach(function (s) { s.textContent = ''; });
    var o0 = el('option', null, '— pilih pembimbing tujuan —'); o0.value = ''; tujuan.appendChild(o0);
    var s0 = el('option', null, 'Semua pembimbing'); s0.value = ''; saring.appendChild(s0);
    pb.forEach(function (p) {
      var o = el('option', null, p[1] + ' (' + (konteks.jmlMurid[p[0]] || 0) + ' murid)'); o.value = p[0]; tujuan.appendChild(o);
      var s = el('option', null, p[1] + ' (' + (konteks.jmlMurid[p[0]] || 0) + ')'); s.value = p[0]; saring.appendChild(s);
    });
    tujuan.value = tujuanLama; saring.value = saringLama;

    var kata = $('plot-cari').value, filter = saring.value;
    var daftar = data.siswa.filter(function (s) {
      if (filter && s.pembimbing_id !== filter) return false;
      return cocok([s.nama, s.kelas, (konteks.profil[s.pembimbing_id] || {}).nama || '', (konteks.tempat[s.tempat_id] || {}).nama || ''], kata);
    });
    var semuaDaftar = daftar;
    var pgp = root.PKLHalaman.potong(semuaDaftar, halP, ukuran);
    halP = pgp.info.halaman;
    daftar = pgp.baris;
    var t = $('plot-tabel');
    t.textContent = '';
    var kep = el('thead'), tr = el('tr');
    var thc = el('th', 'tabel__cek'); thc.scope = 'col';
    var semua = el('input'); semua.type = 'checkbox'; semua.setAttribute('aria-label', 'Pilih semua murid yang tampil');
    semua.checked = daftar.length > 0 && daftar.every(function (s) { return terpilih[s.id]; });
    semua.addEventListener('change', function () { daftar.forEach(function (s) { if (semua.checked) terpilih[s.id] = true; else delete terpilih[s.id]; }); gambarPlot(); });
    thc.appendChild(semua); tr.appendChild(thc);
    ['Murid', 'Kelas', 'Pembimbing saat ini', 'Tempat PKL'].forEach(function (j) { var th = el('th', null, j); th.scope = 'col'; tr.appendChild(th); });
    kep.appendChild(tr); t.appendChild(kep);
    var badan = el('tbody');
    daftar.forEach(function (s) {
      var r = el('tr', terpilih[s.id] ? 'tabel__dipilih' : '');
      var tdc = el('td', 'tabel__cek');
      var cb = el('input'); cb.type = 'checkbox'; cb.checked = !!terpilih[s.id];
      cb.setAttribute('aria-label', 'Pilih ' + s.nama);
      cb.addEventListener('change', function () { if (cb.checked) terpilih[s.id] = true; else delete terpilih[s.id]; gambarPlot(); });
      tdc.appendChild(cb); r.appendChild(tdc);
      r.appendChild(el('td', null, s.nama));
      r.appendChild(el('td', null, s.kelas));
      r.appendChild(el('td', null, (konteks.profil[s.pembimbing_id] || {}).nama || ''));
      r.appendChild(el('td', null, (konteks.tempat[s.tempat_id] || {}).nama || ''));
      badan.appendChild(r);
    });
    t.appendChild(badan);

    var n = Object.keys(terpilih).filter(function (id) { return konteks.siswa[id]; }).length;
    $('plot-jumlah').textContent = n ? n + ' murid dipilih' : '';
    var btn = $('plot-pindah');
    btn.textContent = n ? 'Pindahkan ' + n + ' murid' : 'Pindahkan';
    btn.disabled = !n || !tujuan.value;
    $('plot-kosong').hidden = semuaDaftar.length > 0;
    root.PKLHalaman.pasang($('plot-halaman'), {
      total: semuaDaftar.length, halaman: halP, ukuran: ukuran, satuan: 'murid', pilihanUkuran: [10, 25, 50, 100],
      onGanti: function (h, u) { halP = h; ukuran = u; gambarPlot(); }
    });
  }

  function pindahkan() {
    var ids = Object.keys(terpilih).filter(function (id) { return konteks.siswa[id]; });
    var tujuan = $('plot-tujuan').value;
    var p = konteks.profil[tujuan];
    if (!ids.length || !p) return;
    var sudah = ids.filter(function (id) { return konteks.siswa[id].pembimbing_id === tujuan; }).length;
    var pindah = ids.filter(function (id) { return konteks.siswa[id].pembimbing_id !== tujuan; });
    if (!pindah.length) { kabar('Semua murid yang dipilih sudah dibimbing ' + p.nama + '.', true); return; }
    konfirmasi({
      judul: 'Pindahkan murid?', tombol: 'Pindahkan',
      teks: 'Pindahkan ' + pindah.length + ' murid ke bimbingan ' + p.nama + '?' + (sudah ? ' (' + sudah + ' murid yang sudah dibimbingnya dilewati.)' : '') +
        ' Kunjungan dan kejadian lama tetap tersimpan dan terlihat oleh pembimbing baru.',
      onYa: function () {
        return klien().from('siswa').update({ pembimbing_id: tujuan }).in('id', pindah).select('id').then(function (r) {
          if (r.error) throw r.error;
          if (!r.data || r.data.length !== pindah.length) throw new Error('Sebagian murid tidak berhasil dipindahkan.');
          terpilih = {};
          return selesai(pindah.length + ' murid dipindahkan ke ' + p.nama + '.');
        });
      }
    });
  }

  function unduh() {
    var tab = tabAktif();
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
    $('memuat').hidden = false;
    muatSemua().then(function (d) {
      $('memuat').hidden = true;
      data = d;
      konteks = buatKonteks(d);
      $('panel').hidden = false;
      aktif = dariHash();
      pasangLencana();
      gambar();
    }).catch(function () {
      $('memuat').hidden = true;
      tampilGalat('Data belum bisa dimuat. Periksa koneksi Anda.');
    });
  }

  api.mulai = function () {
    $('f-cari').addEventListener('input', function () { hal = 1; gambar(); });
    $('unduh').addEventListener('click', unduh);
    $('btn-tambah').addEventListener('click', function () { if (BISA_TAMBAH[aktif]) dialogTambah(aktif); });
    $('plot-cari').addEventListener('input', function () { halP = 1; gambarPlot(); });
    $('plot-saring').addEventListener('change', function () { halP = 1; gambarPlot(); });
    $('plot-tujuan').addEventListener('change', gambarPlot);
    $('plot-pindah').addEventListener('click', pindahkan);
    $('form-pengaturan').addEventListener('submit', simpanPengaturan);
    $('p-maks').addEventListener('input', function () { var m = Number($('p-maks').value); if (Number.isInteger(m) && m >= 3 && m <= 50) $('p-ringkas').textContent = ringkasanBatas(m); });
    root.addEventListener('hashchange', function () {
      if (!data) return;
      aktif = dariHash();
      hal = 1;
      halP = 1;
      tabSaring = '';
      urut = { kolom: -1, arah: 'asc' };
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
