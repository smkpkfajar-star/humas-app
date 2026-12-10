/* ==========================================================================
   Panel Super Admin (/PKL/admin/): lihat, tambah, ubah, hapus semua data PKL,
   kelola akun pembimbing, dan plot murid ke pembimbing.
   Siapa boleh menulis apa dijaga RLS + fungsi app_* / pkl_* di database
   (supabase/skema/); penjaga halaman di sini hanya kenyamanan.
   Semua teks dari database lewat textContent. Bagian murni (barisCsv, cocok,
   ringkasAdmin, periksaForm, pesanGalat, definisiForm) juga bisa dimuat Node
   untuk diuji (tests/unit/admin.test.js).
   Butuh (di browser): supabase-js, supabase-config.js, pkl/auth.js, pkl/bentuk.js, pkl/kontrol.js, pkl/kepala.js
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

  var B = root.PKLBentuk || (typeof require === 'function' ? require('./bentuk.js') : null);
  var HALAMAN = 1000; /* batas baris per permintaan Supabase */
  var PRODI = ['TKR', 'TSM', 'DKV', 'RPL', 'TITL'];
  var JENIS_LABEL = { penerjunan: 'Penerjunan', monitoring: 'Monitoring', penarikan: 'Penarikan' };
  var HURUF_SANDI = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

  /* ---------- Bagian murni ---------- */

  /** Batas kunjungan seorang murid: menurut kelasnya, kalau tidak ada periode umum, lalu 10. */
  function maksUntuk(d, m) {
    var p = (d.periodeKelas || {})[(m || {}).kelas_id] || d.periode;
    return (p && p.maks_kunjungan) || 10;
  }
  /** Awal masa PKL seorang murid. */
  function mulaiUntuk(d, m) {
    var p = (d.periodeKelas || {})[(m || {}).kelas_id];
    return (p && p.mulai) || (d.periode && d.periode.mulai) || '2026-11-23';
  }

  function urutNamaMurid(a, b) { return String(a.nama).localeCompare(String(b.nama), 'id'); }

  /**
   * Baris mentah dari database -> data panel. Murid = penempatan tahun ajaran aktif ditambah anggota kelas PKL
   * yang belum punya pembimbing. Kunjungan/kejadian tahun lain disaring.
   */
  function susunData(x) {
    var kelas = (x.kelas || []).map(function (k) {
      var pkl = (k.program_kelas || []).some(function (pk) { return pk.aktif && pk.program && pk.program.kode === 'pkl'; });
      return { id: k.id, nama: k.nama, jurusan: k.jurusan || '', wali_id: k.wali_id || null, pkl: pkl };
    });
    var kelasPkl = {};
    kelas.forEach(function (k) { if (k.pkl) kelasPkl[k.id] = true; });
    var siswa = (x.penempatan || []).map(B.murid);
    var sudah = {}, ada = {};
    siswa.forEach(function (s) { sudah[s.murid_id] = true; ada[s.id] = true; });
    (x.anggota || []).forEach(function (a) {
      if (kelasPkl[a.kelas_id] && !sudah[a.murid_id]) siswa.push(B.muridTanpaPembimbing(a));
    });
    var milik = function (b) { return ada[b.siswa_id]; };
    var periodeKelas = B.periodePerKelas(x.programKelas, x.jadwal);
    return {
      tahun: (x.tahun || [])[0] || null, profil: x.akun || [], kelas: kelas, siswa: siswa.sort(urutNamaMurid), tempat: x.tempat || [],
      kunjungan: (x.kunjungan || []).map(B.kunjungan).filter(milik), kejadian: (x.kejadian || []).map(B.kejadian).filter(milik),
      periodeKelas: periodeKelas, periode: B.periodeUmum(periodeKelas), riwayat: x.riwayat || [], tautan: x.tautan || []
    };
  }

  /** Isian form Murid -> argumen pkl_murid_simpan. */
  function argumenMurid(nilai, baris) {
    var kontrol = {};
    B.KOLOM_KONTROL.forEach(function (k) { kontrol[k] = nilai[k] == null ? '' : nilai[k]; });
    return {
      p_murid_id: baris ? baris.murid_id : null, p_nama: nilai.nama, p_nis: nilai.nis || null, p_jurusan: nilai.prodi || null,
      p_kelas_id: nilai.kelas_id, p_guru: nilai.pembimbing_id || null, p_tempat: nilai.tempat_id || null, p_kontrol: kontrol
    };
  }

  /** Isian tab Pengaturan -> argumen pkl_pengaturan_simpan. kelas_id kosong = semua kelas PKL. */
  function argumenPengaturan(i) {
    var jadwal = {};
    Object.keys(i.jadwal || {}).forEach(function (k) { if (i.jadwal[k]) jadwal[k] = i.jadwal[k]; });
    return { p_kelas_id: i.kelas_id || null, p_mulai: i.mulai, p_selesai: i.selesai, p_maks: i.maks, p_jadwal: jadwal, p_monitoring: i.monitoring || [] };
  }

  /** true bila pengaturan antar kelas PKL ada yang berbeda. */
  function periodeBeda(peta) {
    var ids = Object.keys(peta || {});
    return ids.some(function (id) { return JSON.stringify(peta[id]) !== JSON.stringify(peta[ids[0]]); });
  }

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
    var perMurid = {};
    d.kunjungan.forEach(function (k) { (perMurid[k.siswa_id] = perMurid[k.siswa_id] || []).push(k); });
    var baris = {};
    d.profil.filter(function (p) { return p.peran === 'guru'; }).forEach(function (p) {
      baris[p.id] = { id: p.id, nama: p.nama, murid: 0, diterjunkan: 0, ditarik: 0, belum: 0, terakhir: '', kunjungan: 0, kapasitas: 0 };
    });
    d.siswa.forEach(function (m) {
      var b = baris[m.pembimbing_id];
      if (!b) return;
      var ks = perMurid[m.id] || [];
      b.murid++;
      b.kapasitas += maksUntuk(d, m);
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
    profil: { ambil: function (r) { return r.peran; }, opsi: [['guru', 'Pembimbing'], ['admin', 'Super Admin']] },
    siswa: { ambil: function (r) { return r.prodi || ''; }, opsi: PRODI.map(function (p) { return [p, p]; }).concat([['', 'Tanpa prodi']]) },
    kunjungan: { ambil: function (r) { return r.jenis || 'monitoring'; }, opsi: [['penerjunan', 'Penerjunan'], ['monitoring', 'Monitoring'], ['penarikan', 'Penarikan']] },
    kejadian: { ambil: function (r) { return r.status; }, opsi: [['Proses', 'Proses'], ['Selesai', 'Selesai']] },
    dudi: { ambil: function (r) { return kurangTempat(r).length ? 'kurang' : 'lengkap'; }, opsi: [['kurang', 'Belum lengkap'], ['lengkap', 'Lengkap']] },
    riwayat: { ambil: function (r) { return r.tabel; }, opsi: [['pkl_penempatan', 'Penempatan'], ['murid', 'Murid'], ['pkl_kunjungan', 'Kunjungan'], ['pkl_kejadian', 'Kejadian'], ['pkl_tempat', 'Tempat PKL'], ['akun', 'Akun'], ['kelas', 'Kelas'], ['keanggotaan_kelas', 'Anggota kelas'], ['program_kelas', 'Pengaturan'], ['pkl_jadwal', 'Jadwal']] }
  };

  /** Isian inti data DUDI yang masih kosong (alamat, kontak, pendamping). */
  function kurangTempat(r) {
    return ['alamat', 'kontak', 'pendamping'].filter(function (k) { return !String(r[k] == null ? '' : r[k]).trim(); });
  }

  /** Teks status tautan DUDI sebuah tempat (x = baris tempat_tautan terbaru atau undefined). */
  function statusTautan(x, sekarang) {
    if (!x) return '';
    var aktif = !x.dicabut && new Date(x.kedaluwarsa).getTime() > (sekarang || Date.now());
    if (aktif) return x.dipakai_pada ? 'Diisi DUDI ' + tglIndo(String(x.dipakai_pada).slice(0, 10)) : 'Aktif sampai ' + tglIndo(String(x.kedaluwarsa).slice(0, 10));
    return x.dipakai_pada ? 'Pernah diisi DUDI ' + tglIndo(String(x.dipakai_pada).slice(0, 10)) : 'Habis / dicabut';
  }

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
    var pembimbing = d.profil.filter(function (p) { return p.peran === 'guru'; });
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
      ['Murid belum ada pembimbing', d.siswa.filter(function (s) { return !s.pembimbing_id; }).length, true],
      ['Murid belum dikunjungi', d.siswa.filter(function (s) { return !dikunjungi[s.id]; }).length, true],
      ['Murid tanpa tempat PKL', d.siswa.filter(function (s) { return !s.tempat_id; }).length, true],
      ['DUDI belum lengkap datanya', d.tempat.filter(function (x) { return kurangTempat(x).length; }).length, true],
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
      { id: 'walas', judul: 'Kelas' },
      { id: 'pengaturan', judul: 'Pengaturan PKL' },
      { id: 'bantuan', judul: 'Antrean bantuan' },
      { id: 'pengingat', judul: 'Pengingat kunjungan' },
      { id: 'rekap', judul: 'Rekap & cetak' },
      { id: 'ekspor', judul: 'Ekspor PDF' },
      { id: 'cp-atp', judul: 'Analisis CP & ATP' },
      { id: 'observasi', judul: 'Lembar observasi' },
      { id: 'profil', judul: 'Akun', kolom: [
        ['Nama', function (r) { return r.nama; }],
        ['Peran', function (r) { return r.peran === 'guru' ? (r.rangkap ? 'pembimbing + admin' : 'pembimbing') : r.peran; }, 'peran'],
        ['Nama pengguna', function (r) { return r.nomor_induk; }],
        ['Jumlah murid', function (r, c) { return c.jmlMurid[r.id] || 0; }],
        ['Status', function (r) { return r.nonaktif ? 'Nonaktif' : 'Aktif'; }, 'status_akun']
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
        ['Tindak lanjut', function (r) { return r.tindak_lanjut; }],
        ['Catatan wali kelas', function (r) { return r.catatan_walas; }]
      ] },
      { id: 'tempat', judul: 'Tempat PKL', kolom: [
        ['Nama', function (r) { return r.nama; }],
        ['Alamat', function (r) { return r.alamat; }],
        ['Kontak', function (r) { return r.kontak; }],
        ['Pendamping', function (r) { return r.pendamping; }],
        ['Jabatan pendamping', function (r) { return r.jabatan_pendamping; }],
        ['Email', function (r) { return r.email; }],
        ['Bidang usaha', function (r) { return r.bidang_usaha; }],
        ['Jam kerja', function (r) { return r.jam_kerja; }],
        ['Jumlah murid', function (r, c) { return c.jmlTempat[r.id] || 0; }]
      ] },
      { id: 'dudi', judul: 'Data DUDI', sumber: 'tempat', kolom: [
        ['Tempat PKL', function (r) { return r.nama; }],
        ['Murid', function (r, c) { return c.jmlTempat[r.id] || 0; }],
        ['Kelengkapan', function (r) { var k = kurangTempat(r); return k.length ? 'Kurang: ' + k.join(', ') : 'Lengkap'; }, 'lengkap_dudi'],
        ['Alamat', function (r) { return r.alamat; }],
        ['Kontak', function (r) { return r.kontak; }],
        ['Pendamping', function (r) { return r.pendamping; }],
        ['Email', function (r) { return r.email; }],
        ['Tautan DUDI', function (r, c) { return statusTautan(c.tautan[r.id]); }, 'tautan_dudi']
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
      { id: 'riwayat', judul: 'Riwayat perubahan', kolom: [
        ['Waktu', function (r) { return waktuLokal(r.waktu); }],
        ['Pelaku', function (r) { return r.pelaku_nama; }],
        ['Aksi', function (r) { return LABEL_AKSI[r.aksi] || r.aksi; }, 'aksi_audit'],
        ['Data', function (r) { return LABEL_TABEL[r.tabel] || r.tabel; }],
        ['Subjek', function (r) { return r.subjek; }],
        ['Rincian', function (r, c) { return ringkasAudit(r, c); }]
      ] }
    ];
  }

  /** Konteks pencarian-nama dan hitungan untuk kolom turunan. */
  function buatKonteks(d) {
    var c = { profil: {}, siswa: {}, tempat: {}, tautan: {}, jmlMurid: {}, jmlTempat: {} };
    d.profil.forEach(function (p) { c.profil[p.id] = p; });
    d.tempat.forEach(function (t) { c.tempat[t.id] = t; });
    (d.tautan || []).forEach(function (x) { if (!c.tautan[x.tempat_id]) c.tautan[x.tempat_id] = x; }); /* daftar sudah terbaru dulu */
    c.kelas = {};
    (d.kelas || []).forEach(function (k) { c.kelas[k.id] = k; });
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
    return d.profil.filter(function (p) { return p.peran === 'guru'; })
      .sort(function (a, b) { return String(a.nama).localeCompare(String(b.nama)); })
      .map(function (p) { return [p.id, p.nama]; });
  }

  /**
   * Definisi isian per tab. Setiap isian: k (kolom), label, tipe (teks|area|pilih|tanggal|angka|cek|sandi),
   * wajib, maks, opsi [[nilai,label]], hanyaBuat (tak bisa diubah), kosong (nilai bila dikosongkan; bawaan null).
   */
  function definisiForm(id, d) {
    /* kunjungan dan kejadian hanya untuk murid yang sudah punya pembimbing */
    var murid = d.siswa.filter(function (s) { return s.pembimbing_id !== null; }).sort(urutNamaMurid)
      .map(function (s) { return [s.id, s.nama + ' (' + s.kelas + ')']; });
    var kelas = (d.kelas || []).filter(function (k) { return k.pkl; })
      .sort(function (a, b) { return String(a.nama).localeCompare(String(b.nama), 'id', { numeric: true }); })
      .map(function (k) { return [k.id, k.nama]; });
    var tempat = d.tempat.slice().sort(function (a, b) { return String(a.nama).localeCompare(String(b.nama)); })
      .map(function (t) { return [t.id, t.nama]; });
    var yn = [['Sudah', 'Sudah'], ['Belum', 'Belum']];
    var f = {
      profil: { kata: 'akun', fields: [
        { k: 'nomor_induk', label: 'Nama pengguna', tipe: 'teks', wajib: true, maks: 41, hanyaBuat: true, bantuan: 'Huruf kecil, angka, titik, strip. Dipakai untuk login dan tidak bisa diubah.' },
        { k: 'nama', label: 'Nama lengkap', tipe: 'teks', wajib: true, maks: 120 },
        { k: 'peran', label: 'Peran', tipe: 'pilih', wajib: true, hanyaBuat: true, opsi: [['guru', 'Pembimbing / guru'], ['admin', 'Super Admin']] },
        { k: 'sandi', label: 'Kata sandi', tipe: 'sandi', wajib: true, hanyaBuat: true, min: 8, bantuan: 'Minimal 8 karakter. Catat dan berikan ke pemiliknya.' }
      ] },
      siswa: { kata: 'murid', fields: [
        { k: 'nama', label: 'Nama murid', tipe: 'teks', wajib: true, maks: 120 },
        { k: 'kelas_id', label: 'Kelas', tipe: 'pilih', wajib: true, opsi: kelas, bantuan: 'Kelas PKL tahun ajaran aktif. Tambah kelas lewat menu Kelas.' },
        { k: 'nis', label: 'NIS (opsional)', tipe: 'teks', maks: 30 },
        { k: 'prodi', label: 'Prodi', tipe: 'pilih', opsi: PRODI.map(function (p) { return [p, p]; }) },
        { k: 'pembimbing_id', label: 'Pembimbing', tipe: 'pilih', opsi: pilihanPembimbing(d), bantuan: 'Kolom kontrol dan tempat PKL baru tersimpan setelah pembimbing ditetapkan.' },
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
        { k: 'pendamping', label: 'Pendamping di tempat', tipe: 'teks', maks: 200 },
        { k: 'jabatan_pendamping', label: 'Jabatan pendamping', tipe: 'teks', maks: 100 },
        { k: 'email', label: 'Email', tipe: 'teks', maks: 150, bantuan: 'Contoh: info@perusahaan.co.id' },
        { k: 'bidang_usaha', label: 'Bidang usaha', tipe: 'teks', maks: 200 },
        { k: 'jam_kerja', label: 'Jam kerja', tipe: 'teks', maks: 100 }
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

  /** Isian jendela "Ganti sandi semua guru": diketik dua kali. */
  function fieldsSandiGuru() {
    function isian(k, label, tambahan) {
      return Object.assign({ k: k, label: label, tipe: 'sandi', wajib: true, min: 8, maks: 72, tanpaAcak: true }, tambahan);
    }
    return [
      isian('sandi', 'Kata sandi baru', { bantuan: 'Minimal 8 karakter. Dipakai semua guru, termasuk untuk masuk KI. Admin, guru berakses admin, dan siswa tidak berubah.' }),
      isian('ulang', 'Ulangi kata sandi', { samaDengan: 'sandi' })
    ];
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
      if (f.samaDengan && v !== String(nilai[f.samaDengan] || '').trim()) { galat[f.k] = f.label + ' tidak sama.'; return; }
      if (f.k === 'nomor_induk' && !/^[a-z0-9][a-z0-9._-]{1,40}$/.test(v.toLowerCase())) {
        galat[f.k] = 'Nama pengguna hanya huruf kecil, angka, titik, garis bawah, dan strip (2-41 karakter).'; return;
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
      return 'Tidak diizinkan. Pastikan Anda masuk sebagai admin.';
    }
    if (/Could not find the function|schema cache/i.test(m)) return 'Fungsi belum ada di database. Pasang skema database terbaru (supabase/skema) di Supabase.';
    if (kode === 'P0002') return m;
    if (kode === '23505' || /duplicate key|sudah dipakai/i.test(m)) {
      return /sudah dipakai/i.test(m) ? m : 'Data yang sama sudah ada (nama pengguna, NIS, tempat, atau kelas).';
    }
    if (kode === '23503' || /foreign key|masih membimbing|tercatat pada/i.test(m)) {
      return /masih menjadi|masih membimbing|tercatat pada|tidak ditemukan/i.test(m) ? m : 'Data ini masih dipakai data lain, jadi belum bisa dihapus.';
    }
    if (/masa depan/i.test(m)) return 'Tanggal tidak boleh di masa depan.';
    if (kode === '23514' && /minimal|maksimal|hanya huruf|wajib|Peran harus|Pembimbing|Kelas ini|Ada murid|Tanggal selesai|Maks\. kunjungan|[Jj]adwal|tidak bisa dihapus|kuota|masa PKL|penerjunan|penarikan|monitoring/.test(m) && !/violates/i.test(m)) return m;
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

  /* ---------- Fitur superadmin: bantuan, pengingat, rekap, riwayat (murni) ---------- */
  var BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  var LABEL_TABEL = { pkl_penempatan: 'Penempatan', murid: 'Murid', pkl_tempat: 'Tempat PKL', pkl_kunjungan: 'Kunjungan', pkl_kejadian: 'Kejadian', akun: 'Akun', kelas: 'Kelas', keanggotaan_kelas: 'Anggota kelas', program_kelas: 'Pengaturan', pkl_jadwal: 'Jadwal' };
  var LABEL_AKSI = { INSERT: 'Tambah', UPDATE: 'Ubah', DELETE: 'Hapus', SANDI: 'Ganti sandi' };
  var LABEL_KOLOM = {
    pembimbing_id: 'Pembimbing', guru_id: 'Pembimbing', wali_id: 'Wali kelas', kelas_id: 'Kelas', murid_id: 'Murid', jurusan: 'Jurusan', pengaturan: 'Aturan', tempat_id: 'Tempat PKL', status_pkl: 'Status PKL', buku_jurnal: 'Jurnal', tgl_ambil_jurnal: 'Tgl ambil jurnal',
    tgl_mulai_pkl: 'Mulai PKL', penyerahan_resmi: 'Penyerahan', tgl_penyerahan: 'Tgl penyerahan', mou: 'MoU', ba: 'BA', bpjs: 'BPJS',
    kendala: 'Kendala', tindak_lanjut: 'Tindak lanjut', nama: 'Nama', kelas: 'Kelas', prodi: 'Prodi', nis: 'NIS', alamat: 'Alamat', kontak: 'Kontak',
    pendamping: 'Pendamping', tanggal: 'Tanggal', jenis: 'Jenis', kehadiran: 'Kehadiran', sikap: 'Sikap', kesesuaian: 'Kesesuaian', catatan: 'Catatan',
    kejadian: 'Kejadian', tindakan: 'Tindakan', butuh_bantuan: 'Butuh bantuan', status: 'Status', tanggapan_panitia: 'Tanggapan panitia',
    peran: 'Peran', nomor_induk: 'Nama pengguna', mulai: 'Mulai', selesai: 'Selesai', maks_kunjungan: 'Batas kunjungan', bukti_path: 'Foto bukti',
    jabatan_pendamping: 'Jabatan pendamping', email: 'Email', bidang_usaha: 'Bidang usaha', jam_kerja: 'Jam kerja'
  };

  /** '2026-12-05' -> '5 Des 2026'. */
  function tglIndo(iso) {
    if (!iso) return '';
    var a = String(iso).slice(0, 10).split('-');
    return a.length === 3 && BULAN[Number(a[1]) - 1] ? Number(a[2]) + ' ' + BULAN[Number(a[1]) - 1] + ' ' + a[0] : String(iso);
  }

  /** Selisih hari (hariIni - tanggal), tidak pernah negatif. */
  function umurHari(tanggal, hariIni) {
    if (!tanggal || !hariIni) return 0;
    var n = Math.round((new Date(hariIni + 'T00:00:00Z') - new Date(String(tanggal).slice(0, 10) + 'T00:00:00Z')) / 86400000);
    return n > 0 ? n : 0;
  }

  function petaId(daftar) {
    var p = {};
    (daftar || []).forEach(function (x) { p[x.id] = x; });
    return p;
  }

  /** Kejadian yang meminta bantuan panitia: yang menunggu (terlama dulu) dan yang sudah selesai (terbaru dulu). */
  function antreanBantuan(d, hariIni) {
    var siswa = petaId(d.siswa), profil = petaId(d.profil), tempat = petaId(d.tempat);
    var semua = d.kejadian.filter(function (k) { return k.butuh_bantuan; }).map(function (k) {
      var m = siswa[k.siswa_id] || {};
      return {
        k: k, murid: m, umur: umurHari(k.tanggal, hariIni),
        pembimbing: (profil[m.pembimbing_id] || profil[k.pembimbing_id] || {}).nama || '', tempat: (tempat[m.tempat_id] || {}).nama || ''
      };
    });
    var tgl = function (x) { return String(x.k.tanggal); };
    return {
      menunggu: semua.filter(function (x) { return x.k.status !== 'Selesai'; }).sort(function (a, b) { return tgl(a) < tgl(b) ? -1 : (tgl(a) > tgl(b) ? 1 : 0); }),
      selesai: semua.filter(function (x) { return x.k.status === 'Selesai'; }).sort(function (a, b) { return tgl(a) < tgl(b) ? 1 : (tgl(a) > tgl(b) ? -1 : 0); })
    };
  }

  /**
   * Murid yang belum dikunjungi lebih dari `batas` hari (sejak kunjungan terakhir, atau sejak awal masa PKL bila belum pernah),
   * dikelompokkan per pembimbing lalu per tempat. Murid yang sudah ditarik dilewati.
   */
  function keterlambatan(d, hariIni, batas) {
    var maksHari = batas == null ? 30 : batas;
    var profil = petaId(d.profil), tempat = petaId(d.tempat);
    var perMurid = {};
    d.kunjungan.forEach(function (k) { (perMurid[k.siswa_id] = perMurid[k.siswa_id] || []).push(k); });
    var guru = {};
    d.siswa.forEach(function (m) {
      var ks = perMurid[m.id] || [];
      if (ks.some(function (k) { return k.jenis === 'penarikan'; })) return;
      var terakhir = '';
      ks.forEach(function (k) { if (String(k.tanggal).slice(0, 10) > terakhir) terakhir = String(k.tanggal).slice(0, 10); });
      var hari = umurHari(terakhir || mulaiUntuk(d, m), hariIni);
      if (hari <= maksHari) return;
      var g = guru[m.pembimbing_id] || (guru[m.pembimbing_id] = { id: m.pembimbing_id, nama: (profil[m.pembimbing_id] || {}).nama || '(tanpa pembimbing)', jumlah: 0, tempat: {} });
      var kt = m.tempat_id || '-';
      var t = g.tempat[kt] || (g.tempat[kt] = { nama: (tempat[m.tempat_id] || {}).nama || 'Belum punya tempat PKL', jumlah: 0, terakhir: '', hari: 0, murid: [] });
      t.jumlah++;
      g.jumlah++;
      t.murid.push(m.nama);
      if (hari > t.hari) { t.hari = hari; t.terakhir = terakhir; }
    });
    return Object.keys(guru).map(function (k) {
      var g = guru[k];
      return { id: g.id, nama: g.nama, jumlah: g.jumlah, tempat: Object.keys(g.tempat).map(function (x) { return g.tempat[x]; }).sort(function (a, b) { return b.hari - a.hari; }) };
    }).sort(function (a, b) { return b.jumlah - a.jumlah || String(a.nama).localeCompare(String(b.nama)); });
  }

  /** Pesan pengingat siap salin (WhatsApp) untuk satu pembimbing. */
  function pesanPengingat(g, hariIni, batas) {
    var pendek = String(g.nama).split(',')[0].trim();
    var baris = ['Yth. Bapak/Ibu ' + pendek + ',', '', 'Pengingat dari Humas PKL SMK Tamansiswa Jetis (' + tglIndo(hariIni) + '). Tempat PKL berikut belum dikunjungi lebih dari ' + (batas == null ? 30 : batas) + ' hari:', ''];
    g.tempat.forEach(function (t, i) {
      baris.push((i + 1) + '. ' + t.nama + ' - ' + t.jumlah + ' murid, ' + (t.terakhir ? 'terakhir dikunjungi ' + tglIndo(t.terakhir) + ' (' + t.hari + ' hari lalu)' : 'belum pernah dikunjungi'));
    });
    baris.push('', 'Mohon dijadwalkan kunjungan berikutnya dan dicatat di aplikasi PKL. Terima kasih.');
    return baris.join('\n');
  }

  var MOU_LENGKAP = ['Sudah TTD dan kembali', 'Ikut MoU teman satu tempat'];

  function infoMurid(d) {
    var profil = petaId(d.profil), tempat = petaId(d.tempat);
    var perMurid = {};
    d.kunjungan.forEach(function (k) { (perMurid[k.siswa_id] = perMurid[k.siswa_id] || []).push(k); });
    return d.siswa.map(function (m) {
      var ks = perMurid[m.id] || [];
      var pen = ks.filter(function (k) { return k.jenis === 'penerjunan'; })[0];
      var tar = ks.filter(function (k) { return k.jenis === 'penarikan'; })[0];
      return {
        m: m, pembimbing: (profil[m.pembimbing_id] || {}).nama || '', tempat: (tempat[m.tempat_id] || {}).nama || '', maks: maksUntuk(d, m),
        penerjunan: pen ? String(pen.tanggal).slice(0, 10) : '', penarikan: tar ? String(tar.tanggal).slice(0, 10) : '',
        monitoring: ks.filter(function (k) { return k.jenis !== 'penerjunan' && k.jenis !== 'penarikan'; }).length, total: ks.length
      };
    });
  }

  var LABEL_BENTUK = { pembimbing: 'per pembimbing', kelas: 'per kelas', tempat: 'per tempat PKL', murid: 'rinci per murid' };

  /** Rekap per pembimbing | kelas | tempat. -> { judul: [...], baris: [[...]] } */
  function rekapKelompok(d, kunci) {
    var label = { pembimbing: 'Pembimbing', kelas: 'Kelas', tempat: 'Tempat PKL' }[kunci] || 'Kelompok';
    var kelompok = {};
    infoMurid(d).forEach(function (x) {
      var nama = kunci === 'pembimbing' ? (x.pembimbing || '(tanpa pembimbing)') : kunci === 'kelas' ? (x.m.kelas || '(tanpa kelas)') : (x.tempat || '(tanpa tempat PKL)');
      var g = kelompok[nama] || (kelompok[nama] = { murid: 0, terjun: 0, monitoring: 0, tarik: 0, belum: 0, jurnal: 0, mou: 0, ba: 0, bpjs: 0 });
      g.murid++;
      if (x.penerjunan) g.terjun++;
      g.monitoring += x.monitoring;
      if (x.penarikan) g.tarik++;
      if (!x.total) g.belum++;
      if (x.m.buku_jurnal === 'Sudah') g.jurnal++;
      if (MOU_LENGKAP.indexOf(x.m.mou) !== -1) g.mou++;
      if (x.m.ba === 'Sudah') g.ba++;
      if (/^Terdaftar/.test(x.m.bpjs || '')) g.bpjs++;
    });
    return {
      judul: [label, 'Murid', 'Sudah diterjunkan', 'Kunjungan monitoring', 'Sudah ditarik', 'Belum dikunjungi', 'Jurnal sudah', 'MoU lengkap', 'BA sudah', 'BPJS terdaftar'],
      baris: Object.keys(kelompok).sort(function (a, b) { return a.localeCompare(b, 'id', { numeric: true }); }).map(function (n) {
        var g = kelompok[n];
        return [n, g.murid, g.terjun, g.monitoring, g.tarik, g.belum, g.jurnal, g.mou, g.ba, g.bpjs].map(String);
      })
    };
  }

  /** Rekap rinci satu baris per murid (mirip lembar kontrol). */
  function rekapMurid(d) {
    var baris = infoMurid(d).sort(function (a, b) {
      return String(a.m.kelas).localeCompare(String(b.m.kelas), 'id', { numeric: true }) || String(a.m.nama).localeCompare(String(b.m.nama), 'id');
    }).map(function (x) {
      var m = x.m;
      return [m.nama, m.kelas, x.pembimbing, x.tempat, m.status_pkl || '', x.penerjunan, String(x.monitoring), x.penarikan, x.total + '/' + x.maks,
        m.buku_jurnal || '', m.mou || '', m.ba || '', m.bpjs || '', m.kendala || ''].map(function (v) { return v == null ? '' : String(v); });
    });
    return { judul: ['Nama', 'Kelas', 'Pembimbing', 'Tempat PKL', 'Status PKL', 'Penerjunan', 'Monitoring', 'Penarikan', 'Total kunjungan', 'Jurnal', 'MoU', 'BA', 'BPJS', 'Kendala'], baris: baris };
  }

  function nilaiAudit(kolom, v, k) {
    if (v === null || v === undefined || v === '') return '(kosong)';
    if (kolom === 'pembimbing_id' || kolom === 'guru_id' || kolom === 'wali_id') return (k.profil[v] || {}).nama || '?';
    if (kolom === 'kelas_id') return ((k.kelas || {})[v] || {}).nama || '?';
    if (v && typeof v === 'object') v = JSON.stringify(v);
    if (kolom === 'tempat_id') return (k.tempat[v] || {}).nama || '?';
    if (v === true) return 'Ya';
    if (v === false) return 'Tidak';
    var s = String(v);
    return s.length > 40 ? s.slice(0, 40) + '…' : s;
  }

  /** Kalimat ringkas untuk satu entri riwayat perubahan. k: konteks {profil, tempat}. */
  function ringkasAudit(e, k) {
    var kon = k || { profil: {}, tempat: {} };
    var tabel = LABEL_TABEL[e.tabel] || e.tabel;
    if (e.aksi === 'SANDI') return 'Kata sandi diganti';
    if (e.aksi === 'INSERT') return 'Menambah ' + tabel.toLowerCase();
    if (e.aksi === 'DELETE') return 'Menghapus ' + tabel.toLowerCase();
    var kolom = Object.keys(e.perubahan || {});
    var tampil = kolom.slice(0, 4).map(function (c) {
      var p = e.perubahan[c];
      return (LABEL_KOLOM[c] || c) + ': ' + nilaiAudit(c, p[0], kon) + ' → ' + nilaiAudit(c, p[1], kon);
    }).join('; ');
    return tampil + (kolom.length > 4 ? ' (+' + (kolom.length - 4) + ' lagi)' : '');
  }

  /** '2026-12-05T03:04:05Z' -> '2026-12-05 10:04' (waktu setempat; urut sebagai teks = urut waktu). */
  function waktuLokal(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso || '');
    var dua = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + dua(d.getMonth() + 1) + '-' + dua(d.getDate()) + ' ' + dua(d.getHours()) + ':' + dua(d.getMinutes());
  }

  var LENCANA = {
    peran: { admin: 'info', pembimbing: 'netral', 'pembimbing + admin': 'info', guru: 'netral' },
    status_akun: { Aktif: 'ok', Nonaktif: 'warn' },
    aksi_audit: { Tambah: 'ok', Ubah: 'info', Hapus: 'bahaya', 'Ganti sandi': 'warn' },
    jenis_kunjungan: { Penerjunan: 'info', Monitoring: 'netral', Penarikan: 'warn' },
    status_pkl: { 'Sudah mulai PKL': 'ok', 'Mengundurkan diri': 'bahaya', 'Belum boleh PKL': 'blok' },
    kehadiran: { hadir: 'ok', izin: 'warn', sakit: 'warn', alpha: 'bahaya' },
    status_kejadian: { Selesai: 'ok', Proses: 'warn' },
    bantuan: { Ya: 'bahaya', Tidak: 'netral' },
    status_laporan: { disetujui: 'ok', dikirim: 'info', perlu_revisi: 'warn', draf: 'netral' }
  };

  /** Warna lencana untuk sebuah nilai ('ok' | 'warn' | 'bahaya' | 'info' | 'netral'); '' bila nilai kosong. */
  function kelasLencana(kunci, nilai) {
    if (nilai === '' || nilai == null) return '';
    if (kunci === 'tautan_dudi') return /^(Diisi|Pernah diisi)/.test(nilai) ? 'ok' : (/^Aktif/.test(nilai) ? 'info' : 'warn');
    if (kunci === 'lengkap_dudi') return nilai === 'Lengkap' ? 'ok' : 'warn';
    var peta = LENCANA[kunci] || {};
    return peta[nilai] || (kunci === 'status_pkl' ? 'warn' : 'netral');
  }

  /** Kelas tahun ajaran aktif dengan jumlah murid dan wali, urut alami. */
  function daftarWalas(d) {
    var jumlah = {};
    (d.siswa || []).forEach(function (s) { jumlah[s.kelas_id] = (jumlah[s.kelas_id] || 0) + 1; });
    return (d.kelas || []).map(function (k) {
      return { kelas_id: k.id, kelas: k.nama, jurusan: k.jurusan || '', jumlah: jumlah[k.id] || 0, wali_id: k.wali_id || '' };
    }).sort(function (a, b) { return a.kelas.localeCompare(b.kelas, 'id', { numeric: true }); });
  }

  var api = {
    daftarWalas: daftarWalas, susunData: susunData, argumenMurid: argumenMurid, argumenPengaturan: argumenPengaturan, periodeBeda: periodeBeda,
    kurangTempat: kurangTempat, statusTautan: statusTautan, antreanBantuan: antreanBantuan, keterlambatan: keterlambatan, pesanPengingat: pesanPengingat, rekapKelompok: rekapKelompok, rekapMurid: rekapMurid,
    ringkasAudit: ringkasAudit, umurHari: umurHari, tglIndo: tglIndo, waktuLokal: waktuLokal,
    kelasLencana: kelasLencana, progresPembimbing: progresPembimbing, bandingkan: bandingkan, hitungTab: hitungTab, SARING: SARING,
    selCsv: selCsv, barisCsv: barisCsv, cocok: cocok, ringkasAdmin: ringkasAdmin,
    definisiTab: definisiTab, buatKonteks: buatKonteks, barisTab: barisTab,
    definisiForm: definisiForm, periksaForm: periksaForm, pesanGalat: pesanGalat, sandiAcak: sandiAcak, fieldsSandiGuru: fieldsSandiGuru,
    mulai: function () {}
  };
  if (typeof document === 'undefined') return api;

  /* ====================================================================== */
  /* Bagian browser                                                         */
  /* ====================================================================== */
  var $ = function (id) { return document.getElementById(id); };
  var TABEL = { tempat: 'pkl_tempat', kunjungan: 'pkl_kunjungan', kejadian: 'pkl_kejadian' };
  var BISA_TAMBAH = { profil: 1, siswa: 1, tempat: 1, kunjungan: 1, kejadian: 1 };
  var BISA_UBAH = BISA_TAMBAH;
  var NAMA_BARIS = { profil: 'akun', siswa: 'murid', tempat: 'tempat PKL', kunjungan: 'kunjungan', kejadian: 'kejadian', riwayat: 'riwayat', dudi: 'tempat PKL' };
  var data = null, konteks = null, tabs = definisiTab(), aktif = 'ringkasan', barisAktif = [], terpilih = {}, hal = 1, halP = 1, ukuran = 25, tabSaring = '', urut = { kolom: -1, arah: 'asc' };

  function el(tag, kelas, teks) {
    var e = document.createElement(tag);
    if (kelas) e.className = kelas;
    if (teks != null) e.textContent = teks;
    return e;
  }
  function klien() { return root.PKLAuth.klien(); }

  var PILIH_PENEMPATAN = '*, keanggotaan_kelas!inner(murid(id, nama, nis, jurusan), kelas!inner(id, nama, jurusan, tahun_ajaran!inner(aktif)))';

  /** Semua baris sebuah kueri, per halaman 1000 (batas Supabase). buat() mengembalikan kueri baru. */
  async function bacaSemua(buat) {
    var hasil = [];
    for (var dari = 0; ; dari += HALAMAN) {
      var r = await buat().range(dari, dari + HALAMAN - 1);
      if (r.error) throw new Error(r.error.message);
      hasil = hasil.concat(r.data);
      if (r.data.length < HALAMAN) return hasil;
    }
  }

  async function muatSemua() {
    var t = function (nama) { return klien().from(nama); };
    var permintaan = {
      tahun: function () { return t('tahun_ajaran').select('id, nama').eq('aktif', true); },
      akun: function () { return t('akun').select('id, nama, peran, nomor_induk').in('peran', ['admin', 'guru']).order('nama'); },
      kelas: function () { return t('kelas').select('id, nama, jurusan, wali_id, tahun_ajaran!inner(aktif), program_kelas(aktif, program(kode))').eq('tahun_ajaran.aktif', true).order('nama'); },
      penempatan: function () { return t('pkl_penempatan').select(PILIH_PENEMPATAN).eq('keanggotaan_kelas.kelas.tahun_ajaran.aktif', true).order('id'); },
      anggota: function () { return t('keanggotaan_kelas').select('murid_id, kelas_id, murid(id, nama, nis, jurusan), kelas!inner(id, nama, jurusan, tahun_ajaran!inner(aktif))').eq('kelas.tahun_ajaran.aktif', true).order('murid_id'); },
      tempat: function () { return t('pkl_tempat').select('*').order('nama'); },
      kunjungan: function () { return t('pkl_kunjungan').select('id, penempatan_id, guru_id, tanggal, jenis, kehadiran, sikap, kesesuaian, catatan, tindak_lanjut').order('tanggal', { ascending: false }); },
      kejadian: function () { return t('pkl_kejadian').select('id, tanggal, penempatan_id, guru_id, kejadian, tindakan, butuh_bantuan, status, tanggapan_panitia').order('tanggal', { ascending: false }); },
      programKelas: function () { return t('program_kelas').select('kelas_id, mulai, selesai, pengaturan, program!inner(kode), kelas!inner(tahun_ajaran!inner(aktif))').eq('program.kode', 'pkl').eq('aktif', true).eq('kelas.tahun_ajaran.aktif', true).order('kelas_id'); },
      jadwal: function () { return t('pkl_jadwal').select('kelas_id, urutan, mulai, selesai').order('kelas_id').order('urutan'); },
      tautan: function () { return t('pkl_tempat_tautan').select('tempat_id, kedaluwarsa, dicabut, dipakai_pada, dibuat_pada').order('dibuat_pada', { ascending: false }); }
    };
    var kunci = Object.keys(permintaan);
    /* semua permintaan berjalan bersamaan (bukan berurutan) */
    var hasil = await Promise.all(kunci.map(function (k) { return bacaSemua(permintaan[k]); }));
    var mentah = {};
    kunci.forEach(function (k, i) { mentah[k] = hasil[i]; });
    var rw = await t('jejak_audit').select('id, waktu, pelaku_nama, aksi, tabel, baris_id, subjek, perubahan, data').order('waktu', { ascending: false }).range(0, 999);
    mentah.riwayat = rw.error ? [] : rw.data;
    var d = susunData(mentah);
    d.riwayatAda = !rw.error;
    /* status dan akses admin (09 dan 10); bila SQL-nya belum dipasang, tombolnya tidak ditawarkan */
    var hak = await Promise.all([t('ki_akun_nonaktif').select('akun_id'), t('ki_akses_admin').select('akun_id')]);
    var ada = function (r, id) { return !r.error && (r.data || []).some(function (x) { return x.akun_id === id; }); };
    d.profil.forEach(function (p) { p.nonaktif = ada(hak[0], p.id); p.rangkap = p.peran === 'guru' && ada(hak[1], p.id); });
    d.bisaStatus = !hak[0].error && !hak[1].error;
    /* catatan wali kelas (11-pkl-walas.sql); bila belum dipasang, kolomnya kosong */
    var cw = await klien().rpc('pkl_berkas_walas');
    var petaCw = {};
    if (!cw.error) (cw.data || []).forEach(function (x) { petaCw[x.id] = x.catatan_walas || ''; });
    d.siswa.forEach(function (m) { m.catatan_walas = petaCw[m.id] || ''; });
    return d;
  }

  var KETERANGAN = {
    ringkasan: 'Pantau seluruh layanan PKL. Kelola data lewat menu di samping.',
    pengaturan: 'Masa PKL, batas kunjungan, dan jadwal: untuk semua kelas PKL atau satu kelas.',
    dudi: 'Kelengkapan data DUDI. Klik tempat untuk melengkapi, atau buat tautan agar DUDI mengisinya sendiri.',
    bantuan: 'Kejadian yang meminta bantuan panitia. Tulis tanggapan lalu tandai selesai.',
    pengingat: 'Murid yang sudah lama tidak dikunjungi, per pembimbing, dengan pesan pengingat siap salin.',
    ekspor: 'Unduh laporan PDF siap bagikan (ringkasan, rekap, progres, wali kelas, tindak lanjut, kejadian, dan direktori DUDI). Dibuat di browser Anda.',
    'cp-atp': 'Pantauan Analisis CP & ATP buatan guru. Fitur ini segera hadir.',
    observasi: 'Pantauan lembar observasi penilaian buatan guru. Fitur ini segera hadir.',
    rekap: 'Rekap kunjungan dan kelengkapan kontrol untuk laporan. Bisa diunduh (CSV, terbuka di Excel) atau dicetak.',
    riwayat: 'Catatan siapa menambah, mengubah, atau menghapus data. Hanya admin yang bisa melihat.',
    plot: 'Pindahkan murid ke pembimbing lain. Centang murid, pilih pembimbing tujuan, lalu pindahkan.',
    walas: 'Kelas tahun ajaran aktif. Tetapkan wali kelas (wali memantau progres seluruh murid kelasnya, hanya lihat) atau tambah kelas XII.',
    profil: 'Akun yang bisa masuk. Tambah akun, ganti kata sandi, atau hapus. Kata sandi tidak pernah ditampilkan.',
    siswa: 'Data murid beserta pembimbing, tempat PKL, dan status kontrolnya.',
    tempat: 'Daftar tempat PKL dengan kontak dan jumlah murid.',
    kunjungan: 'Catatan kunjungan pembimbing ke tempat PKL.',
    kejadian: 'Log kejadian dari pembimbing beserta tanggapan panitia.'
  };

  function dariHash() {
    var h = String(root.location.hash || '').replace('#', '');
    return tabs.some(function (t) { return t.id === h; }) ? h : 'ringkasan';
  }

  function pasangLencana() {
    if (!root.PKLKepala || !root.PKLKepala.lencana) return;
    tabs.forEach(function (t) { if (t.kolom && !t.sumber && data[t.id]) root.PKLKepala.lencana(t.id, data[t.id].length); });
    root.PKLKepala.lencana('dudi', data.tempat.filter(function (x) { return kurangTempat(x).length; }).length);
    root.PKLKepala.lencana('bantuan', antreanBantuan(data, hariIniLokal()).menunggu.length);
    root.PKLKepala.lencana('pengingat', keterlambatan(data, hariIniLokal(), 30).length);
  }

  function hariIniLokal() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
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
        if (f.tipe === 'sandi' && !f.tanpaAcak) {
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

  async function panggil(fungsi, argumen) {
    var r = await klien().rpc(fungsi, argumen);
    if (r.error) throw r.error;
    return r.data;
  }

  async function simpan(id, nilai, baris) {
    var c = klien(), r;
    if (id === 'profil') {
      if (!baris) return panggil('app_akun_buat', { p_nomor_induk: nilai.nomor_induk, p_nama: nilai.nama, p_peran: nilai.peran, p_sandi: nilai.sandi });
      r = await c.from('akun').update({ nama: nilai.nama }).eq('id', baris.id).select('id');
      perluBaris(r, 'Akun tidak dapat diubah.');
      return;
    }
    if (id === 'siswa') return panggil('pkl_murid_simpan', argumenMurid(nilai, baris));
    var isi = Object.assign({}, nilai);
    if (id === 'kunjungan' || id === 'kejadian') {
      if (!baris) {
        var m = konteks.siswa[isi.siswa_id];
        if (!m || !m.pembimbing_id) throw new Error('Murid tidak ditemukan atau belum punya pembimbing.');
        isi.pembimbing_id = m.pembimbing_id;
      } else {
        delete isi.siswa_id;
        delete isi.pembimbing_id;
      }
      isi = id === 'kunjungan' ? B.kunjunganKeDb(isi) : B.kejadianKeDb(isi);
    }
    if (baris) r = await c.from(TABEL[id]).update(isi).eq('id', baris.id).select('id');
    else r = await c.from(TABEL[id]).insert(isi).select('id');
    perluBaris(r, 'Data tidak dapat disimpan.');
  }

  async function hapus(id, baris) {
    if (id === 'profil') return panggil('app_akun_hapus', { p_id: baris.id });
    if (id === 'siswa') return panggil('pkl_murid_hapus', { p_murid_id: baris.murid_id });
    var r = await klien().from(TABEL[id]).delete().eq('id', baris.id).select('id');
    perluBaris(r, 'Data tidak dapat dihapus (mungkin sudah tidak ada atau tidak diizinkan).');
  }

  async function muatUlang() {
    var garis = el('div', 'loadbar'); /* garis proses tipis; data lama tetap tampil selama dimuat ulang */
    garis.setAttribute('aria-hidden', 'true');
    document.body.appendChild(garis);
    try {
      data = await muatSemua();
      simpanCacheAdmin(data);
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
    var m = konteks.siswa[r.siswa_id];
    return (id === 'kunjungan' ? 'kunjungan ' : 'kejadian ') + (m ? m.nama : '') + ' ' + tgl(r.tanggal);
  }

  function akibatHapus(id) {
    if (id === 'siswa') return ' Penempatan PKL beserta kunjungan dan kejadian murid ini ikut terhapus.';
    if (id === 'tempat') return ' Murid yang memakai tempat ini menjadi tanpa tempat.';
    if (id === 'profil') return ' Akun tidak bisa masuk lagi.';
    return '';
  }

  function dialogTambah(id) {
    var def = definisiForm(id, data);
    var awal = id === 'kejadian' ? { status: 'Proses' } : id === 'kunjungan' ? { jenis: 'monitoring' } : id === 'profil' ? { peran: 'guru', sandi: sandiAcak(12) } : {};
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
        return klien().rpc('app_akun_ganti_sandi', { p_id: baris.id, p_sandi: v.sandi }).then(function (r) {
          if (r.error) throw r.error;
          kabar('Kata sandi ' + baris.nama + ' diganti.', false);
        });
      }
    });
  }

  /** Satu sandi untuk semua akun guru; database menentukan siapa yang kena. */
  function dialogSandiGuru() {
    formulir({
      judul: 'Ganti sandi semua guru', fields: fieldsSandiGuru(), nilai: {}, mode: 'buat',
      onSimpan: function (v) {
        konfirmasi({
          judul: 'Ganti sandi semua guru?',
          teks: 'Sandi lama semua guru tidak berlaku lagi, termasuk untuk masuk KI. Guru yang sedang masuk akan diminta masuk lagi. Admin dan siswa tidak berubah.',
          tombol: 'Ya, ganti semua', bahaya: true,
          onYa: function () {
            return panggil('app_ganti_sandi_semua_guru', { p_sandi: v.sandi }).then(function (n) {
              return selesai(n ? 'Kata sandi ' + n + ' akun guru diganti.' : 'Tidak ada akun guru.');
            });
          }
        });
        return Promise.resolve();
      }
    });
  }

  /** Status aktif dan akses admin sebuah akun (bukan akun sendiri); database memeriksa ulang. */
  function aksiHak(baris) {
    function tanya(label, judul, teks, ya, bahaya, fungsi, argumen, kabarnya) {
      return { label: label, bahaya: bahaya, onKlik: function () {
        konfirmasi({ judul: judul, teks: teks, tombol: ya, bahaya: bahaya,
          onYa: function () { return panggil(fungsi, argumen).then(function () { return selesai(kabarnya); }); } });
      } };
    }
    var a = [baris.nonaktif
      ? tanya('Aktifkan lagi', 'Aktifkan akun?', baris.nama + ' bisa masuk lagi.', 'Ya, aktifkan', false, 'ki_akun_aktifkan', { p_akun: baris.id, p_aktif: true }, 'Akun diaktifkan lagi.')
      : tanya('Nonaktifkan', 'Nonaktifkan akun?', baris.nama + ' tidak bisa masuk lagi, di KI maupun PKL. Datanya tidak dihapus.', 'Ya, nonaktifkan', true, 'ki_akun_aktifkan', { p_akun: baris.id, p_aktif: false }, 'Akun dinonaktifkan.')];
    if (baris.peran === 'guru' && !baris.nonaktif) {
      var beri = !baris.rangkap;
      a.push(tanya(beri ? 'Beri akses admin' : 'Cabut akses admin', beri ? 'Beri akses admin?' : 'Cabut akses admin?',
        beri ? baris.nama + ' akan bisa membuka panel admin KI dan superadmin PKL: melihat data pribadi semua siswa dan mengelola semua akun. Ia tetap guru.'
          : baris.nama + ' tidak bisa membuka panel admin lagi. Akun gurunya tetap seperti biasa.',
        beri ? 'Ya, beri akses' : 'Ya, cabut', true, 'ki_atur_akses_admin', { p_akun: baris.id, p_beri: beri }, beri ? 'Akses admin diberikan.' : 'Akses admin dicabut.'));
    }
    return a;
  }

  function aksiBaris(id, baris) {
    var a = [];
    if (id === 'profil') a.push({ label: 'Ganti sandi', onKlik: function () { dialogSandi(baris); } });
    if (id === 'profil' && data.bisaStatus && profilAdmin && baris.id !== profilAdmin.id) a = a.concat(aksiHak(baris));
    if (id === 'tempat') a.push({ label: 'Tautan DUDI', onKlik: function () { root.PKLTautanDudi.buka({ tempat: baris }); } });
    a.push({ label: 'Hapus', bahaya: true, onKlik: function () { dialogHapus(id, baris); } });
    return a;
  }

  /** Rincian satu baris yang hanya bisa dilihat (riwayat). */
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
    var hitung = hitungTab(data[tab.sumber || tab.id], def.ambil);
    var semuaN = data[tab.sumber || tab.id].length;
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
    var AREA = { ekspor: 'ekspor-area', plot: 'plot-area', walas: 'walas-area', pengaturan: 'pengaturan-area', bantuan: 'bantuan-area', pengingat: 'pengingat-area', rekap: 'rekap-area', 'cp-atp': 'cp-area', observasi: 'observasi-area' };
    $('tabel-area').hidden = aktif === 'ringkasan' || !!AREA[aktif];
    Object.keys(AREA).forEach(function (k) { $(AREA[k]).hidden = aktif !== k; });
    $('btn-tambah').hidden = !BISA_TAMBAH[aktif];
    $('btn-sandi-guru').hidden = aktif !== 'profil';
    $('pdf-halaman').hidden = aktif === 'pengaturan' || aktif === 'ekspor' || aktif === 'cp-atp' || aktif === 'observasi';
    if (aktif === 'ringkasan') { gambarRingkas(); return; }
    if (aktif === 'pengaturan') { gambarPengaturan(); return; }
    if (aktif === 'plot') { gambarPlot(); return; }
    if (aktif === 'walas') { gambarWalas(); return; }
    if (aktif === 'ekspor') { gambarEkspor(); return; }
    if (aktif === 'bantuan') { gambarBantuan(); return; }
    if (aktif === 'pengingat') { gambarPengingat(); return; }
    if (aktif === 'rekap') { gambarRekap(); return; }
    if (aktif === 'cp-atp' || aktif === 'observasi') return; /* belum ada isinya */
    $('btn-tambah').textContent = '+ Tambah ' + NAMA_BARIS[aktif];
    $('riwayat-belum').hidden = aktif !== 'riwayat' || data.riwayatAda !== false;

    var kata = $('f-cari').value;
    gambarTabSaring(tab);
    var def = SARING[tab.id];
    var dasar = data[tab.sumber || tab.id];
    var sumber = def && tabSaring ? dasar.filter(function (r) { return def.ambil(r) === tabSaring; }) : dasar;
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
    /* kolom Aksi di ujung kanan: dibekukan (sticky) bersama kolom nama di kiri */
    var thAksi = el('th', 'tabel__aksi-kolom', 'Aksi');
    thAksi.scope = 'col';
    tr.appendChild(thAksi);
    kep.appendChild(tr);
    t.appendChild(kep);
    var badan = el('tbody');
    var buka = tab.id === 'riwayat' ? dialogRincian : dialogUbah;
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
      var tdAksi = el('td', 'tabel__aksi-kolom');
      var bAksi = el('button', 'tombol tombol--kecil', tab.id === 'riwayat' ? 'Lihat' : 'Ubah');
      bAksi.type = 'button';
      bAksi.setAttribute('aria-label', bAksi.textContent + ' ' + (x.teks[0] || 'baris ini'));
      tdAksi.appendChild(bAksi);
      r.appendChild(tdAksi);
      r.addEventListener('click', function () { buka(tab.sumber || tab.id, x.r); });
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
      a.addEventListener('click', function () { buka(tab.sumber || tab.id, x.r); });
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

  /* ---------- Ringkasan: kartu pintasan + panel grafik (progres, perlu perhatian, per bulan) ---------- */
  var tampilanRingkas = {};
  function gambarPanelRingkas(w) {
    var G = root.PKLGrafik;
    if (!G || !data || !data.siswa || !data.siswa.length) return;
    var hari = hariIniLokal();
    var perMurid = {};
    data.kunjungan.forEach(function (k) { (perMurid[k.siswa_id] = perMurid[k.siswa_id] || []).push(k); });
    var bagi = { lengkap: 0, sebagian: 0, belum: 0 };
    var nTerjun = 0, nTarik = 0, nMon = 0, totalMon = 0;
    data.siswa.forEach(function (m) {
      var ks = perMurid[m.id] || [];
      var terjun = ks.some(function (k) { return k.jenis === 'penerjunan'; });
      var tarik = ks.some(function (k) { return k.jenis === 'penarikan'; });
      if (terjun) nTerjun++;
      if (tarik) nTarik++;
      totalMon += Math.max(maksUntuk(data, m) - 2, 0);
      nMon += Math.min(ks.filter(function (k) { return (k.jenis || 'monitoring') === 'monitoring'; }).length, Math.max(maksUntuk(data, m) - 2, 0));
      if (tarik) bagi.lengkap++; else if (ks.length) bagi.sebagian++; else bagi.belum++;
    });
    var N = data.siswa.length;
    var baris = progresPembimbing(data);

    /* kartu pintasan di atas panel */
    var info = el('div', 'baris-info');
    var antre = antreanBantuan(data, hari).menunggu.length;
    var telat = keterlambatan(data, hari, 30).length;
    var kurangDudi = data.tempat.filter(function (x) { return kurangTempat(x).length; }).length;
    info.appendChild(G.kartuPintasan('Antrean bantuan', 'menunggu tanggapan', [{ teks: 'Kejadian meminta bantuan', href: '#bantuan', nilai: antre, tingkat: antre ? 'bahaya' : 'ok' }]));
    info.appendChild(G.kartuPintasan('Pengingat kunjungan', 'lebih dari 30 hari', [{ teks: 'Murid belum dikunjungi', href: '#pengingat', nilai: telat, tingkat: telat ? 'waspada' : 'ok' }]));
    info.appendChild(G.kartuPintasan('Data DUDI', 'kelengkapan', [{ teks: 'Tempat PKL yang datanya kurang', href: '#dudi', nilai: kurangDudi, tingkat: kurangDudi ? 'waspada' : 'ok' }]));
    w.appendChild(info);

    var tampilan = [
      { id: 'progres', label: 'Progres', render: function (isiW) {
        G.progres(isiW, bagi, N, [
          { label: 'Penerjunan', n: nTerjun, total: N },
          { label: 'Monitoring', n: nMon, total: totalMon },
          { label: 'Penarikan', n: nTarik, total: N }
        ]);
      } },
      { id: 'perhatian', label: 'Perlu perhatian', render: function (isiW) {
        var perlu = baris.filter(function (b) { return b.belum > 0; }).slice(0, 6);
        if (!perlu.length) {
          var k = el('div', 'wkosong');
          k.appendChild(el('strong', null, 'Semuanya terkendali'));
          k.appendChild(el('p', null, 'Semua murid bimbingan sudah pernah dikunjungi.'));
          isiW.appendChild(k);
          return;
        }
        var ul = el('ul', 'wdaftar');
        perlu.forEach(function (b) {
          var li = el('li', 'wdaftar__baris');
          var t = el('span', 'wdaftar__nama');
          t.appendChild(el('strong', null, b.nama || '(tanpa nama)'));
          t.appendChild(el('small', null, b.belum + ' dari ' + b.murid + ' murid belum dikunjungi' + (b.terakhir ? ' · terakhir ' + tgl(b.terakhir) : '')));
          li.appendChild(t);
          li.appendChild(el('span', 'wdaftar__lencana wdaftar__lencana--waspada', String(b.belum)));
          ul.appendChild(li);
        });
        isiW.appendChild(ul);
      } },
      { id: 'bulanan', label: 'Per bulan', render: function (isiW) {
        G.bulanan(isiW, G.hitungBulan(data.kunjungan.map(function (k) { return k.tanggal; }), hari, 6), 'kunjungan');
      } }
    ];
    w.appendChild(G.panel('Ringkasan layanan PKL', tampilan, tampilanRingkas, 'ringkas'));
  }

  function gambarRingkas() {
    var w = $('ringkas');
    w.textContent = '';
    var angka = ringkasAdmin(data);
    [['Data layanan', false], ['Perlu ditindaklanjuti', true]].forEach(function (g) {
      w.appendChild(el('h2', 'ringkas-judul', g[0]));
      w.appendChild(strip(angka.filter(function (x) { return !!x[2] === g[1]; })));
    });
    gambarPanelRingkas(w);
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

  /* ---------- Antrean bantuan panitia ---------- */
  var bantuanTab = 'menunggu', halB = 1;

  function simpanTanggapan(k, tanggapan, status, tombolEl, galatEl) {
    galatEl.hidden = true;
    if (status === 'Selesai' && !tanggapan.trim()) {
      galatEl.textContent = 'Tulis tanggapan singkat sebelum menandai selesai.';
      galatEl.hidden = false;
      return;
    }
    tombolEl.disabled = true;
    klien().from('pkl_kejadian').update({ tanggapan_panitia: tanggapan.trim(), status: status }).eq('id', k.id).select('id').then(function (r) {
      if (r.error) throw r.error;
      if (!r.data || !r.data.length) throw new Error('Tanggapan tidak dapat disimpan.');
      return selesai(status === 'Selesai' ? 'Kejadian ditandai selesai.' : 'Tanggapan disimpan.');
    }).catch(function (err) {
      galatEl.textContent = pesanGalat(err);
      galatEl.hidden = false;
    }).then(function () { tombolEl.disabled = false; });
  }

  function kartuBantuan(x, menunggu) {
    var a = el('article', 'bantuan');
    var kep = el('div', 'bantuan__kepala');
    var judul = el('div', 'bantuan__judul');
    judul.appendChild(el('h3', 'bantuan__nama', (x.murid.nama || 'Murid') + (x.murid.kelas ? ' (' + x.murid.kelas + ')' : '')));
    judul.appendChild(el('p', 'bantuan__meta', [x.tempat || 'Tanpa tempat PKL', 'Pembimbing: ' + (x.pembimbing || '-')].join(' · ')));
    kep.appendChild(judul);
    var waktuKej = el('div', 'bantuan__waktu');
    waktuKej.appendChild(el('span', null, tglIndo(x.k.tanggal)));
    if (menunggu) waktuKej.appendChild(el('span', 'lencana lencana--' + (x.umur > 7 ? 'bahaya' : 'warn'), x.umur ? x.umur + ' hari menunggu' : 'Hari ini'));
    else waktuKej.appendChild(el('span', 'lencana lencana--ok', 'Selesai'));
    kep.appendChild(waktuKej);
    a.appendChild(kep);
    a.appendChild(el('p', 'bantuan__isi', x.k.kejadian));
    if (x.k.tindakan) a.appendChild(el('p', 'bantuan__tindakan', 'Tindakan guru: ' + x.k.tindakan));

    var kotak = el('div', 'field');
    var lab = el('label', 'field__label', 'Tanggapan panitia');
    var ta = el('textarea', 'field__input field__input--polos field__input--teks');
    ta.id = 'tgp-' + x.k.id;
    lab.setAttribute('for', ta.id);
    ta.rows = 3;
    ta.maxLength = 4000;
    ta.value = x.k.tanggapan_panitia || '';
    ta.placeholder = 'Tulis tanggapan atau langkah yang diambil panitia';
    kotak.appendChild(lab);
    kotak.appendChild(ta);
    var galatEl = el('p', 'field__error');
    galatEl.hidden = true;
    kotak.appendChild(galatEl);
    a.appendChild(kotak);

    var aksi = el('div', 'bantuan__aksi');
    var simpan = tombol('Simpan tanggapan', '', null);
    simpan.addEventListener('click', function () { simpanTanggapan(x.k, ta.value, menunggu ? 'Proses' : 'Selesai', simpan, galatEl); });
    aksi.appendChild(simpan);
    var utama = tombol(menunggu ? 'Simpan & tandai selesai' : 'Buka kembali', menunggu ? 'tombol--utama' : '', null);
    utama.addEventListener('click', function () { simpanTanggapan(x.k, ta.value, menunggu ? 'Selesai' : 'Proses', utama, galatEl); });
    aksi.appendChild(utama);
    a.appendChild(aksi);
    return a;
  }

  function gambarBantuan() {
    var a = antreanBantuan(data, hariIniLokal());
    var tb = $('bantuan-tabs');
    tb.textContent = '';
    [['menunggu', 'Menunggu tanggapan', a.menunggu.length], ['selesai', 'Sudah selesai', a.selesai.length]].forEach(function (x) {
      var b = el('button', 'tab-garis', x[1]);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(x[0] === bantuanTab));
      b.appendChild(el('span', 'tab-garis__n', String(x[2])));
      b.addEventListener('click', function () { bantuanTab = x[0]; halB = 1; gambarBantuan(); });
      tb.appendChild(b);
    });
    var daftar = a[bantuanTab];
    var pg = root.PKLHalaman.potong(daftar, halB, 10);
    halB = pg.info.halaman;
    var w = $('bantuan-daftar');
    w.textContent = '';
    if (!daftar.length) w.appendChild(el('div', 'kosong-kartu', bantuanTab === 'menunggu' ? 'Tidak ada kejadian yang menunggu tanggapan.' : 'Belum ada kejadian bantuan yang selesai.'));
    pg.baris.forEach(function (x) { w.appendChild(kartuBantuan(x, bantuanTab === 'menunggu')); });
    root.PKLHalaman.pasang($('bantuan-halaman'), {
      total: daftar.length, halaman: halB, ukuran: 10, satuan: 'kejadian',
      onGanti: function (h) { halB = h; gambarBantuan(); }
    });
  }

  /* ---------- Pengingat keterlambatan ---------- */
  var ambangHari = 30;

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

  function salinDenganKabar(teks, pesanOk) {
    salin(teks).then(function () { kabar(pesanOk, false); }).catch(function () { kabar('Tidak bisa menyalin otomatis. Pilih teks lalu salin manual.', true); });
  }

  function gambarPengingat() {
    var hari = hariIniLokal();
    var daftar = keterlambatan(data, hari, ambangHari);
    $('pengingat-ambang').value = String(ambangHari);
    var murid = daftar.reduce(function (n, g) { return n + g.jumlah; }, 0);
    $('pengingat-ringkas').textContent = daftar.length
      ? murid + ' murid dari ' + daftar.length + ' pembimbing belum dikunjungi lebih dari ' + ambangHari + ' hari.'
      : 'Semua murid sudah dikunjungi dalam ' + ambangHari + ' hari terakhir (atau sudah ditarik).';
    $('pengingat-salin-semua').hidden = !daftar.length;
    var w = $('pengingat-daftar');
    w.textContent = '';
    daftar.forEach(function (g) {
      var a = el('article', 'pengingat');
      var kep = el('div', 'pengingat__kepala');
      kep.appendChild(el('h3', 'pengingat__nama', g.nama));
      kep.appendChild(el('span', 'lencana lencana--bahaya', g.jumlah + ' murid'));
      a.appendChild(kep);
      var ul = el('ul', 'pengingat__daftar');
      g.tempat.forEach(function (t) {
        var li = el('li');
        li.appendChild(el('strong', null, t.nama));
        li.appendChild(document.createTextNode(' — ' + t.jumlah + ' murid · ' + (t.terakhir ? 'terakhir ' + tglIndo(t.terakhir) + ' (' + t.hari + ' hari lalu)' : 'belum pernah dikunjungi')));
        ul.appendChild(li);
      });
      a.appendChild(ul);
      var s = tombol('Salin pesan pengingat', 'tombol--kecil', function () { salinDenganKabar(pesanPengingat(g, hari, ambangHari), 'Pesan untuk ' + g.nama.split(',')[0] + ' disalin. Tempel di WhatsApp.'); });
      a.appendChild(s);
      w.appendChild(a);
    });
  }

  /* ---------- Rekap & cetak ---------- */
  var rekapBentuk = 'pembimbing', rekapTerakhir = null;

  function gambarRekap() {
    var r = rekapBentuk === 'murid' ? rekapMurid(data) : rekapKelompok(data, rekapBentuk);
    rekapTerakhir = r;
    $('rekap-bentuk').value = rekapBentuk;
    $('rekap-judul').textContent = 'Rekap PKL ' + LABEL_BENTUK[rekapBentuk];
    $('rekap-tanggal').textContent = 'Per ' + tglIndo(hariIniLokal()) + ' · ' + data.siswa.length + ' murid · ' + r.baris.length + ' baris';
    var t = $('rekap-tabel');
    t.textContent = '';
    var kep = el('thead');
    var tr = el('tr');
    r.judul.forEach(function (j) { var th = el('th', null, j); th.scope = 'col'; tr.appendChild(th); });
    kep.appendChild(tr);
    t.appendChild(kep);
    var badan = el('tbody');
    r.baris.forEach(function (b) {
      var row = el('tr');
      b.forEach(function (v) { row.appendChild(el('td', null, v)); });
      badan.appendChild(row);
    });
    t.appendChild(badan);
  }

  function unduhRekap() {
    if (!rekapTerakhir) return;
    var csv = '\ufeff' + barisCsv(rekapTerakhir.judul, rekapTerakhir.baris);
    var url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    var a = el('a');
    a.href = url;
    a.download = 'pkl-rekap-' + rekapBentuk + '-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  /* ---------- Pengaturan masa PKL & batas kunjungan ---------- */
  var JENIS_JADWAL = ['penerjunan', 'penarikan'];

  /** Membaca rentang jadwal dari isian; mengembalikan {nilai, pesan}. Kosong = ikut masa PKL. */
  function bacaJadwal(mulai, selesai) {
    var nilai = {}, pesan = '';
    JENIS_JADWAL.forEach(function (j) {
      var m = $('j-' + j + '-mulai').value, s = $('j-' + j + '-selesai').value;
      var nama = j.charAt(0).toUpperCase() + j.slice(1);
      if (!m && !s) { nilai['jadwal_' + j + '_mulai'] = null; nilai['jadwal_' + j + '_selesai'] = null; return; }
      if (pesan) return;
      if (!tanggalSah(m) || !tanggalSah(s)) pesan = 'Jadwal ' + nama.toLowerCase() + ': isi kedua tanggal, atau kosongkan keduanya.';
      else if (s < m) pesan = 'Jadwal ' + nama.toLowerCase() + ': tanggal sampai tidak boleh sebelum tanggal mulai.';
      else if (m < mulai || s > selesai) pesan = 'Jadwal ' + nama.toLowerCase() + ' harus berada dalam masa PKL (' + mulai + ' sampai ' + selesai + ').';
      nilai['jadwal_' + j + '_mulai'] = m;
      nilai['jadwal_' + j + '_selesai'] = s;
    });
    var maks = Number($('p-maks').value) - 2, daftarMon = [], sebelumnya = '';
    for (var n = 1; n <= maks; n++) {
      var mm = $('jm-' + n + '-mulai').value, ss = $('jm-' + n + '-selesai').value;
      if (!mm && !ss) continue;
      if (pesan) break;
      if (!tanggalSah(mm) || !tanggalSah(ss)) pesan = 'Jadwal monitoring ke-' + n + ': isi kedua tanggal, atau kosongkan keduanya.';
      else if (ss < mm) pesan = 'Jadwal monitoring ke-' + n + ': tanggal sampai tidak boleh sebelum tanggal mulai.';
      else if (mm < mulai || ss > selesai) pesan = 'Jadwal monitoring ke-' + n + ' harus berada dalam masa PKL (' + mulai + ' sampai ' + selesai + ').';
      else if (sebelumnya && mm < sebelumnya) pesan = 'Jadwal monitoring ke-' + n + ' tidak boleh dimulai sebelum monitoring sebelumnya.';
      sebelumnya = mm;
      daftarMon.push({ urutan: n, mulai: mm, selesai: ss });
    }
    return { nilai: nilai, monitoring: daftarMon, maks: maks, pesan: pesan };
  }

  /** Daftar isian jadwal monitoring ke-1 sampai ke-(batas - 2); nilai diambil dari database. */
  function gambarJadwalMonitoring(maks) {
    var badan = $('jm-daftar');
    var ada = {};
    (data.jadwalMonitoring || []).forEach(function (r) { ada[r.urutan] = r; });
    var lama = {};
    for (var k = 1; k <= 48; k++) if ($('jm-' + k + '-mulai')) lama[k] = [$('jm-' + k + '-mulai').value, $('jm-' + k + '-selesai').value];
    badan.textContent = '';
    for (var n = 1; n <= maks; n++) {
      var tr = document.createElement('tr');
      tr.className = 'jadwal__item';
      tr.setAttribute('data-jadwal', 'monitoring-' + n);
      var th = document.createElement('th');
      th.scope = 'row';
      th.className = 'jadwal__nama';
      th.textContent = 'Monitoring ke-' + n;
      tr.appendChild(th);
      ['mulai', 'selesai'].forEach(function (sisi, i) {
        var td = document.createElement('td');
        var inp = document.createElement('input');
        inp.type = 'date';
        inp.className = 'field__input field__input--polos';
        inp.id = 'jm-' + n + '-' + sisi;
        inp.setAttribute('aria-label', 'Monitoring ke-' + n + (i ? ' sampai tanggal' : ' mulai tanggal'));
        inp.value = lama[n] ? lama[n][i] : (ada[n] ? ada[n][sisi] : '');
        td.appendChild(inp);
        tr.appendChild(td);
      });
      var ts = document.createElement('td');
      ts.className = 'jadwal__kolom-status';
      var st = document.createElement('span');
      st.className = 'jadwal__status';
      ts.appendChild(st);
      tr.appendChild(ts);
      badan.appendChild(tr);
    }
    segarkanStatusJadwal();
  }

  /** Label status tiap baris jadwal: Ikut masa PKL / Diatur / Lengkapi tanggal. */
  function segarkanStatusJadwal() {
    var baris = document.querySelectorAll('#form-pengaturan tr[data-jadwal]');
    for (var i = 0; i < baris.length; i++) {
      var inp = baris[i].querySelectorAll('input');
      var st = baris[i].querySelector('.jadwal__status');
      if (!inp.length || !st) continue;
      var m = inp[0].value, z = inp[1].value;
      st.className = 'jadwal__status' + (m && z ? ' jadwal__status--atur' : (m || z ? ' jadwal__status--lengkapi' : ''));
      st.textContent = m && z ? 'Diatur' : (m || z ? 'Lengkapi tanggal' : 'Ikut masa PKL');
    }
  }

  function ringkasanBatas(maks) {
    return '1 penerjunan + ' + (maks - 2) + ' monitoring + 1 penarikan = ' + maks + ' kunjungan per murid.';
  }

  /** Isi pilihan "Berlaku untuk": semua kelas PKL atau satu kelas. Pilihan sebelumnya dipertahankan. */
  function isiPilihanKelas() {
    var pilih = $('p-kelas'), lama = pilih.value;
    pilih.textContent = '';
    var semua = el('option', null, 'Semua kelas PKL'); semua.value = ''; pilih.appendChild(semua);
    daftarWalas(data).filter(function (b) { return data.periodeKelas[b.kelas_id]; }).forEach(function (b) {
      var o = el('option', null, b.kelas); o.value = b.kelas_id; pilih.appendChild(o);
    });
    pilih.value = data.periodeKelas[lama] ? lama : '';
  }

  function periodeTerpilih() { return data.periodeKelas[$('p-kelas').value] || data.periode; }

  function gambarPengaturan() {
    var ada = !!data.periode;
    $('pengaturan-belum').hidden = ada;
    $('form-pengaturan').hidden = !ada;
    if (!ada) return;
    isiPilihanKelas();
    isiPengaturan();
  }

  function isiPengaturan() {
    var p = periodeTerpilih();
    $('p-beda').hidden = !(!$('p-kelas').value && periodeBeda(data.periodeKelas));
    $('p-galat').hidden = true;
    $('p-mulai').value = p.mulai || '';
    $('p-selesai').value = p.selesai || '';
    $('p-maks').value = p.maks_kunjungan;
    $('p-ringkas').textContent = ringkasanBatas(p.maks_kunjungan);
    data.jadwalMonitoring = p.jadwal_monitoring || [];
    $('jm-daftar').textContent = '';
    gambarJadwalMonitoring(p.maks_kunjungan - 2);
    JENIS_JADWAL.forEach(function (j) {
      $('j-' + j + '-mulai').value = p['jadwal_' + j + '_mulai'] || '';
      $('j-' + j + '-selesai').value = p['jadwal_' + j + '_selesai'] || '';
    });
    segarkanStatusJadwal();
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
    var jd = pesan ? { nilai: {}, pesan: '' } : bacaJadwal(mulai, selesai);
    if (!pesan) pesan = jd.pesan;
    if (pesan) { galat.textContent = pesan; galat.hidden = false; return; }
    var tombolSimpan = $('p-simpan');
    tombolSimpan.disabled = true;
    var argumen = argumenPengaturan({ kelas_id: $('p-kelas').value, mulai: mulai, selesai: selesai, maks: maks, jadwal: jd.nilai, monitoring: jd.monitoring });
    panggil('pkl_pengaturan_simpan', argumen).then(function (n) {
      return selesai_('Pengaturan disimpan untuk ' + n + ' kelas.');
    }).catch(function (err) {
      galat.textContent = pesanGalat(err);
      galat.hidden = false;
    }).then(function () { tombolSimpan.disabled = false; });
  }

  /* ---------- Ekspor PDF ---------- */
  var KUNCI_PENANDATANGAN = 'pkl-ekspor-penandatangan';
  var profilAdmin = null;

  /** Spesifikasi PDF untuk tab data: kolom dan baris yang sama dengan tabel dan unduhan CSV (semua baris tersaring, bukan satu halaman). */
  function spesifikasiTab(tab) {
    var total = (data[tab.sumber || tab.id] || []).length;
    var info = [];
    var kata = $('f-cari').value.trim();
    if (kata) info.push('Pencarian: "' + kata + '"');
    var def = SARING[tab.id];
    if (def && tabSaring) {
      var o = def.opsi.filter(function (x) { return x[0] === tabSaring; })[0];
      info.push('Penyaring: ' + (o ? o[1] : tabSaring));
    }
    info.push('Menampilkan ' + barisAktif.length + ' dari ' + total + ' baris di database.');
    return {
      id: 'data-' + tab.id, judul: { riwayat: 'Riwayat Perubahan Data', dudi: 'Data DUDI', laporan: 'Data Laporan Siswa' }[tab.id] || 'Data ' + tab.judul, subjudul: KETERANGAN[tab.id] || '', info: info,
      kartu: [['Baris dalam PDF', barisAktif.length], ['Total di database', total]],
      kepala: tab.kolom.map(function (k) { return k[0]; }), baris: barisAktif
    };
  }

  function spesifikasiPlot() {
    var filter = $('plot-saring').value, kata = $('plot-cari').value.trim();
    var daftar = daftarPlot(filter, kata);
    var info = [];
    if (filter) info.push('Pembimbing: ' + ((konteks.profil[filter] || {}).nama || ''));
    if (kata) info.push('Pencarian: "' + kata + '"');
    info.push('Menampilkan ' + daftar.length + ' dari ' + data.siswa.length + ' murid.');
    return {
      id: 'data-plot', judul: 'Plot Murid ke Pembimbing', subjudul: KETERANGAN.plot || '', info: info,
      kartu: [['Murid dalam PDF', daftar.length], ['Total murid', data.siswa.length]],
      kepala: ['Murid', 'Kelas', 'Pembimbing saat ini', 'Tempat PKL'],
      baris: daftar.map(function (s) { return [s.nama, s.kelas, (konteks.profil[s.pembimbing_id] || {}).nama || '', (konteks.tempat[s.tempat_id] || {}).nama || '']; })
    };
  }

  /** Permintaan PDF untuk tab yang sedang dibuka: laporan bawaan (ringkasan, rekap, dst.) atau tabel datanya. */
  function ambilPdfAdmin() {
    var ttd = bacaPenandatangan();
    var opsi = { hariIni: hariIniLokal(), kepala: ttd.kepala, humas: ttd.humas, oleh: profilAdmin && profilAdmin.nama, periode: root.PKLLaporan.periodeDari(data.periode) };
    var jenis = { ringkasan: 'ringkasan', walas: 'walas', bantuan: 'kejadian', pengingat: 'pengingat' }[aktif];
    if (aktif === 'pengingat') opsi.batasHari = ambangHari;
    if (aktif === 'rekap') jenis = rekapBentuk === 'murid' ? 'rinci-murid' : 'rekap-' + rekapBentuk;
    if (jenis) return { jenis: jenis, data: data, opsi: opsi };
    return { spec: aktif === 'plot' ? spesifikasiPlot() : spesifikasiTab(tabAktif()), opsi: opsi };
  }

  function bacaPenandatangan() {
    try { var o = JSON.parse(root.localStorage.getItem(KUNCI_PENANDATANGAN) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; }
  }
  function simpanPenandatangan() {
    var o = { kepala: $('ttd-kepala').value.trim(), humas: $('ttd-humas').value.trim() };
    try { root.localStorage.setItem(KUNCI_PENANDATANGAN, JSON.stringify(o)); } catch (e) { /* tanpa penyimpanan: tetap dipakai untuk unduhan ini */ }
    return o;
  }

  function unduhLaporan(jenis, tombol) {
    var teksAsli = tombol.textContent;
    var semuaTombol = document.querySelectorAll('#ekspor-area button[data-jenis]');
    [].forEach.call(semuaTombol, function (b) { b.disabled = true; });
    tombol.textContent = 'Menyiapkan…';
    var o = simpanPenandatangan();
    root.PKLLaporan.unduh(jenis, data, { hariIni: hariIniLokal(), kepala: o.kepala, humas: o.humas }).then(function (h) {
      kabar('PDF "' + h.nama + '" (' + h.halaman + ' halaman) sudah diunduh.', false);
    }).catch(function (err) {
      kabar(err && err.message ? err.message : 'PDF belum bisa dibuat. Coba lagi.', true);
    }).then(function () {
      [].forEach.call(semuaTombol, function (b) { b.disabled = false; });
      tombol.textContent = teksAsli;
    });
  }

  function gambarEkspor() {
    var daftar = $('ekspor-daftar');
    var ada = !!root.PKLLaporan;
    $('ekspor-belum').hidden = ada;
    $('ekspor-isi').hidden = !ada;
    if (!ada || daftar.childElementCount) return;
    var ttd = bacaPenandatangan();
    $('ttd-kepala').value = ttd.kepala || '';
    $('ttd-humas').value = ttd.humas || '';
    root.PKLLaporan.JENIS.forEach(function (j) {
      var k = el('article', 'ekspor-kartu');
      k.appendChild(el('h3', 'ekspor-kartu__judul', j.judul));
      k.appendChild(el('p', 'ekspor-kartu__ket', j.ket));
      var kaki = el('div', 'ekspor-kartu__kaki');
      kaki.appendChild(el('span', 'tag', 'A4 ' + (j.orientasi === 'landscape' ? 'lanskap' : 'potret')));
      var b = el('button', 'tombol tombol--utama', 'Unduh PDF');
      b.type = 'button';
      b.setAttribute('data-jenis', j.id);
      b.setAttribute('aria-label', 'Unduh PDF: ' + j.judul);
      b.addEventListener('click', function () { unduhLaporan(j.id, b); });
      kaki.appendChild(b);
      k.appendChild(kaki);
      daftar.appendChild(k);
    });
    var paket = $('ekspor-paket');
    paket.setAttribute('data-jenis', 'paket');
    paket.addEventListener('click', function () { unduhLaporan('paket', paket); });
    $('paket-meta').textContent = 'Berisi ' + root.PKLLaporan.URUTAN_PAKET.length + ' laporan.';
  }

  /* ---------- Kelas dan wali kelas ---------- */
  function gambarWalas() {
    var ada = !!data.tahun;
    $('walas-belum').hidden = ada;
    $('walas-isi').hidden = !ada;
    if (!ada) return;
    var pb = pilihanPembimbing(data);
    var baris = daftarWalas(data);
    var t = $('walas-tabel');
    t.textContent = '';
    var kep = el('thead'), tr = el('tr');
    ['Kelas', 'Jurusan', 'Jumlah murid PKL', 'Wali kelas'].forEach(function (j) { var th = el('th', null, j); th.scope = 'col'; tr.appendChild(th); });
    kep.appendChild(tr); t.appendChild(kep);
    var badan = el('tbody');
    baris.forEach(function (b) {
      var r = el('tr');
      r.appendChild(el('td', null, b.kelas));
      r.appendChild(el('td', null, b.jurusan));
      r.appendChild(el('td', null, String(b.jumlah)));
      var td = el('td');
      var pilih = el('select', 'field__input field__input--polos');
      pilih.setAttribute('aria-label', 'Wali kelas ' + b.kelas);
      var o0 = el('option', null, '— belum ditetapkan —'); o0.value = ''; pilih.appendChild(o0);
      pb.forEach(function (p) { var o = el('option', null, p[1]); o.value = p[0]; pilih.appendChild(o); });
      pilih.value = b.wali_id;
      pilih.addEventListener('change', function () { simpanWalas(b, pilih.value, pilih); });
      td.appendChild(pilih);
      r.appendChild(td);
      badan.appendChild(r);
    });
    t.appendChild(badan);
    $('walas-kosong').hidden = baris.length > 0;
    $('walas-bungkus').hidden = baris.length === 0;
    var punya = baris.filter(function (b) { return b.wali_id; }).length;
    $('walas-ringkas').textContent = punya + ' dari ' + baris.length + ' kelas sudah punya wali kelas.';
  }

  function simpanWalas(b, waliId, pilih) {
    pilih.disabled = true;
    klien().from('kelas').update({ wali_id: waliId || null }).eq('id', b.kelas_id).select('id').then(function (r) {
      perluBaris(r, 'Wali kelas tidak dapat diubah.');
      var p = konteks.profil[waliId];
      return selesai_(waliId ? 'Wali kelas ' + b.kelas + ' ditetapkan: ' + (p ? p.nama : '') + '.' : 'Wali kelas ' + b.kelas + ' dikosongkan.');
    }).catch(function (err) {
      kabar(pesanGalat(err), true);
      gambarWalas();
    });
  }

  function tambahKelas(e) {
    e.preventDefault();
    var nama = $('kelas-nama').value.trim().replace(/\s+/g, ' '), jurusan = $('kelas-jurusan').value;
    if (!nama) { kabar('Nama kelas wajib diisi.', true); return; }
    if (!data.tahun) return;
    var tombolTambah = $('kelas-tambah');
    tombolTambah.disabled = true;
    klien().from('kelas').insert({ tahun_ajaran_id: data.tahun.id, tingkat: 12, jurusan: jurusan, nama: nama }).select('id').then(function (r) {
      perluBaris(r, 'Kelas tidak dapat ditambahkan.');
      $('kelas-nama').value = '';
      return selesai_('Kelas ' + nama + ' ditambahkan.');
    }).catch(function (err) { kabar(pesanGalat(err), true); }).then(function () { tombolTambah.disabled = false; });
  }

  /* ---------- Plot pembimbing ---------- */
  /** Murid yang cocok dengan penyaring plot (pembimbing dan kata pencarian); dipakai tampilan dan PDF. */
  function daftarPlot(filter, kata) {
    return data.siswa.filter(function (s) {
      if (filter && s.pembimbing_id !== filter) return false;
      return cocok([s.nama, s.kelas, (konteks.profil[s.pembimbing_id] || {}).nama || '', (konteks.tempat[s.tempat_id] || {}).nama || ''], kata);
    });
  }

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

    var daftar = daftarPlot(saring.value, $('plot-cari').value);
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
        var muridIds = pindah.map(function (id) { return konteks.siswa[id].murid_id; });
        return panggil('pkl_pindah_pembimbing', { p_murid_ids: muridIds, p_guru: tujuan }).then(function (n) {
          if (n !== muridIds.length) throw new Error('Sebagian murid tidak berhasil dipindahkan.');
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
    $('admin-sub').textContent = ''; /* hentikan kilau kalimat petunjuk */
    var g = $('galat');
    g.textContent = '';
    g.appendChild(document.createTextNode(pesan + ' '));
    var ulang = el('button', 'link-btn', 'Coba lagi');
    ulang.type = 'button';
    ulang.addEventListener('click', muat);
    g.appendChild(ulang);
    g.hidden = false;
  }

  /* Data admin besar: dipakai dari cache sesi seketika (maks 12 jam) lalu diperbarui diam-diam di latar belakang,
     jadi pindah menu tidak lagi menunggu semua tabel diunduh ulang. */
  var UMUR_CACHE_ADMIN = 12 * 60 * 60 * 1000;
  function simpanCacheAdmin(d) { if (root.PKLCache && profilAdmin && profilAdmin.id) root.PKLCache.tulis(profilAdmin.id, 'admin', d); }
  function bacaCacheAdmin() {
    var hit = root.PKLCache && profilAdmin && profilAdmin.id ? root.PKLCache.baca(profilAdmin.id, 'admin', UMUR_CACHE_ADMIN) : null;
    return hit && hit.data && hit.data.siswa ? hit.data : null;
  }
  function tampilkan(d, awal) {
    $('memuat').hidden = true;
    data = d;
    konteks = buatKonteks(d);
    $('panel').hidden = false;
    if (awal) {
      aktif = dariHash();
      tabSaring = aktif === 'dudi' ? 'kurang' : '';
    }
    pasangLencana();
    gambar();
    if (!d.tahun) kabar('Belum ada tahun ajaran aktif. Impor data lebih dulu.', true);
  }

  function muat() {
    $('galat').hidden = true;
    var cache = bacaCacheAdmin();
    if (cache) tampilkan(cache, true); else $('memuat').hidden = false;
    muatSemua().then(function (d) {
      simpanCacheAdmin(d);
      if (!cache) { tampilkan(d, true); return; }
      /* sudah tampil dari cache: perbarui hanya bila tidak sedang ada dialog terbuka agar isian tidak hilang */
      if (!document.querySelector('dialog[open]')) tampilkan(d, false);
      else data = d, konteks = buatKonteks(d);
    }).catch(function () {
      if (cache) return; /* data cache tetap dipakai */
      $('memuat').hidden = true;
      tampilGalat('Data belum bisa dimuat. Periksa koneksi Anda.');
    });
  }

  api.mulai = function () {
    $('f-cari').addEventListener('input', function () { hal = 1; gambar(); });
    $('unduh').addEventListener('click', unduh);
    if (root.PKLLaporan) root.PKLLaporan.hubungkanTombol($('pdf-halaman'), ambilPdfAdmin, function (teks, galat) { kabar(teks, galat); });
    $('btn-tambah').addEventListener('click', function () { if (BISA_TAMBAH[aktif]) dialogTambah(aktif); });
    $('btn-sandi-guru').addEventListener('click', dialogSandiGuru);
    $('plot-cari').addEventListener('input', function () { halP = 1; gambarPlot(); });
    $('plot-saring').addEventListener('change', function () { halP = 1; gambarPlot(); });
    $('plot-tujuan').addEventListener('change', gambarPlot);
    $('plot-pindah').addEventListener('click', pindahkan);
    $('form-pengaturan').addEventListener('submit', simpanPengaturan);
    $('form-pengaturan').addEventListener('input', segarkanStatusJadwal);
    $('p-kelas').addEventListener('change', isiPengaturan);
    $('walas-tambah').addEventListener('submit', tambahKelas);
    $('p-maks').addEventListener('input', function () {
      var m = Number($('p-maks').value);
      if (Number.isInteger(m) && m >= 3 && m <= 50) { $('p-ringkas').textContent = ringkasanBatas(m); gambarJadwalMonitoring(m - 2); }
    });
    $('pengingat-ambang').addEventListener('change', function () { ambangHari = Number($('pengingat-ambang').value) || 30; gambarPengingat(); });
    $('pengingat-salin-semua').addEventListener('click', function () {
      var hari = hariIniLokal();
      var semuaPesan = keterlambatan(data, hari, ambangHari).map(function (g) { return pesanPengingat(g, hari, ambangHari); });
      salinDenganKabar(semuaPesan.join('\n\n----------\n\n'), semuaPesan.length + ' pesan disalin. Tempel satu per satu ke WhatsApp tiap pembimbing.');
    });
    $('rekap-bentuk').addEventListener('change', function () { rekapBentuk = $('rekap-bentuk').value; gambarRekap(); });
    $('rekap-unduh').addEventListener('click', unduhRekap);
    $('rekap-cetak').addEventListener('click', function () { root.print(); });
    $('p-maks').addEventListener('input', function () { var m = Number($('p-maks').value); if (Number.isInteger(m) && m >= 3 && m <= 50) $('p-ringkas').textContent = ringkasanBatas(m); });
    root.addEventListener('hashchange', function () {
      if (!data) return;
      aktif = dariHash();
      hal = 1;
      halP = 1;
      tabSaring = aktif === 'dudi' ? 'kurang' : '';
      urut = { kolom: -1, arah: 'asc' };
      $('f-cari').value = '';
      gambar();
    });
    root.PKLAuth.wajibPeran('admin').then(function (profil) {
      profilAdmin = profil;
      root.PKLKepala.pasang(profil);
      muat();
    });
  };
  return api;
});
