/* ==========================================================================
   Laporan PDF untuk dibagikan (superadmin) — window.PKLLaporan
   Dua bagian:
   1) MURNI (juga bisa dimuat Node untuk uji, tests/pkl-laporan.test.js): menyusun isi tiap laporan
      dari data panel admin menjadi "dokumen" {judul, orientasi, bagian[]} tanpa menyentuh PDF atau DOM.
      Angkanya memakai fungsi rekap yang sama dengan layar (PKLAdmin), supaya PDF dan layar tidak berbeda.
   2) PEMBUAT PDF (jsPDF + AutoTable di assets/vendor/jspdf, dimuat hanya saat diunduh):
      kop dan logo, judul, periode, kartu ringkasan, tabel berkepala warna merek dengan baris selang-seling,
      header dan footer ("Halaman x dari N"), sampul dan daftar isi untuk paket lengkap, dan blok pengesahan.
   Semua data tetap di browser: tidak ada yang dikirim ke server mana pun.
   Butuh (di browser): pkl-saring.js, pkl-admin.js
   ========================================================================== */
(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PKLLaporan = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  /* PKLAdmin dicari saat dipakai (bukan saat dimuat): urutan pemuatan skrip tidak boleh menentukan. */
  var A = null;
  function pasangAdmin() {
    if (!A) A = root.PKLAdmin || (typeof require === 'function' ? require('./pkl-admin.js') : null);
    if (!A) throw new Error('Modul admin belum termuat.');
    return A;
  }
  var S = root.PKLSaring || (typeof require === 'function' ? require('./pkl-saring.js') : null);

  var SEKOLAH = 'SMK Tamansiswa Jetis';
  var UNIT = 'Humas · Layanan Praktik Kerja Lapangan (PKL)';
  var BATAS_HARI = 30;
  var BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  var LABEL_TAHAP = { belum: 'Belum diterjunkan', monitoring: 'Sedang monitoring', selesai: 'Sudah ditarik' };
  var LIB = { jspdf: '/assets/vendor/jspdf/jspdf.umd.min.js', autotable: '/assets/vendor/jspdf/jspdf.plugin.autotable.min.js', logo: '/assets/img/logo-sekolah.png' };

  /* Daftar laporan yang bisa diunduh. orientasi: bentuk halaman terbaik untuk lebar tabelnya. */
  var JENIS = [
    { id: 'ringkasan', judul: 'Ringkasan Eksekutif', orientasi: 'portrait', ket: 'Satu halaman angka kunci PKL untuk pimpinan: murid, tempat PKL, kunjungan, dan hal yang perlu ditindaklanjuti.' },
    { id: 'rekap-pembimbing', judul: 'Rekap Monitoring per Pembimbing', orientasi: 'portrait', ket: 'Progres penerjunan, monitoring, dan penarikan serta kelengkapan berkas tiap pembimbing.' },
    { id: 'rekap-kelas', judul: 'Rekap Monitoring per Kelas', orientasi: 'portrait', ket: 'Progres dan kelengkapan berkas tiap kelas. Cocok dibagikan ke wali kelas.' },
    { id: 'rekap-tempat', judul: 'Rekap Monitoring per Tempat PKL', orientasi: 'portrait', ket: 'Progres kunjungan tiap tempat PKL (DUDI).' },
    { id: 'progres', judul: 'Progres PKL per Murid', orientasi: 'landscape', ket: 'Tiga tahap tiap murid (penerjunan, monitoring, penarikan), dikelompokkan per kelas.' },
    { id: 'rinci-murid', judul: 'Rincian Data Murid', orientasi: 'landscape', ket: 'Satu baris per murid: pembimbing, tempat PKL, status, kunjungan, dan kendala.' },
    { id: 'walas', judul: 'Wali Kelas dan Penugasan Pembimbing', orientasi: 'portrait', ket: 'Wali kelas tiap kelas dan pembagian murid per pembimbing.' },
    { id: 'pengingat', judul: 'Tindak Lanjut: Belum Dikunjungi', orientasi: 'portrait', ket: 'Murid yang belum dikunjungi lebih dari 30 hari, per pembimbing dan tempat PKL.' },
    { id: 'kejadian', judul: 'Rekap Kejadian dan Permintaan Bantuan', orientasi: 'landscape', ket: 'Kejadian penting yang dicatat pembimbing beserta status dan tanggapan panitia.' },
    { id: 'dudi', judul: 'Direktori Tempat PKL (DUDI)', orientasi: 'landscape', ket: 'Alamat, kontak, dan pendamping tiap tempat PKL beserta kelengkapan datanya.' }
  ];
  var URUTAN_PAKET = ['ringkasan', 'rekap-pembimbing', 'rekap-kelas', 'rekap-tempat', 'progres', 'rinci-murid', 'walas', 'pengingat', 'kejadian', 'dudi'];

  /* ======================================================================
     BAGIAN MURNI: menyusun isi laporan
     ====================================================================== */
  function isi(v) { return String(v == null ? '' : v).trim(); }
  function teksTgl(iso) { return S.tglId(String(iso || '').slice(0, 10)); }
  function nilaiAman(v) { return v == null ? '' : String(v); }
  function urutNama(a, b) { return String(a).localeCompare(String(b), 'id', { numeric: true }); }

  /** Tanggal panjang: 1 Desember 2026. */
  function tglPanjang(iso) {
    var a = String(iso || '').slice(0, 10).split('-');
    return a.length === 3 && BULAN[Number(a[1]) - 1] ? Number(a[2]) + ' ' + BULAN[Number(a[1]) - 1] + ' ' + a[0] : '';
  }

  function persen(a, b) { return b > 0 ? Math.round(a * 100 / b) + '%' : '-'; }

  /** Satu entri per murid dengan tiga tahap kunjungan sudah dihitung. */
  function perMurid(d) {
    var profil = {}, tempat = {}, perSiswa = {};
    d.profil.forEach(function (p) { profil[p.id] = p; });
    d.tempat.forEach(function (t) { tempat[t.id] = t; });
    d.kunjungan.forEach(function (k) { (perSiswa[k.siswa_id] = perSiswa[k.siswa_id] || []).push(k); });
    var maks = (d.periode && d.periode.maks_kunjungan) || 10;
    return d.siswa.map(function (m) {
      var ks = perSiswa[m.id] || [];
      var tanggal = function (jenis) {
        return ks.filter(function (k) { return (k.jenis || 'monitoring') === jenis; }).map(function (k) { return String(k.tanggal).slice(0, 10); }).sort();
      };
      var pen = tanggal('penerjunan'), mon = tanggal('monitoring'), tar = tanggal('penarikan');
      var semua = ks.map(function (k) { return String(k.tanggal).slice(0, 10); }).sort();
      var tahap = tar.length ? 'selesai' : (pen.length || mon.length ? 'monitoring' : 'belum');
      return {
        m: m, pembimbing: (profil[m.pembimbing_id] || {}).nama || '', tempat: (tempat[m.tempat_id] || {}).nama || '',
        penerjunan: pen[0] || '', penarikan: tar.length ? tar[tar.length - 1] : '', monitoring: mon.length, monitoringMaks: Math.max(maks - 2, 0),
        terakhir: semua.length ? semua[semua.length - 1] : '', total: ks.length, maks: maks, tahap: tahap
      };
    });
  }

  function urutKelasNama(a, b) { return urutNama(a.m.kelas || '', b.m.kelas || '') || urutNama(a.m.nama || '', b.m.nama || ''); }

  function periodeTeks(d) {
    var p = d.periode;
    return p && p.mulai && p.selesai ? tglPanjang(p.mulai) + ' sampai ' + tglPanjang(p.selesai) : '';
  }

  function dokumen(id, judul, orientasi, d, opsi, bagian, subjudul) {
    return { id: id, judul: judul, subjudul: subjudul || '', orientasi: orientasi, periode: periodeTeks(d), dicetak: tglPanjang(opsi.hariIni), bagian: bagian };
  }

  function judulJenis(id) { for (var i = 0; i < JENIS.length; i++) if (JENIS[i].id === id) return JENIS[i]; return null; }

  /** Baris TOTAL: jumlah kolom angka (kolom 1 dst) dari baris string. */
  function barisTotal(baris, dariKolom, sampaiKolom) {
    var total = ['TOTAL'];
    for (var c = 1; c <= sampaiKolom; c++) {
      if (c < dariKolom) { total.push(''); continue; }
      var jumlah = 0;
      baris.forEach(function (b) { jumlah += Number(b[c]) || 0; });
      total.push(String(jumlah));
    }
    return total;
  }

  var RATA_ANGKA = 'tengah';

  function susunRekap(d, opsi, kunci) {
    var meta = { pembimbing: ['Pembimbing', 'rekap-pembimbing'], kelas: ['Kelas', 'rekap-kelas'], tempat: ['Tempat PKL', 'rekap-tempat'] }[kunci];
    var r = A.rekapKelompok(d, kunci);
    var murid = d.siswa.length;
    var diterjunkan = r.baris.reduce(function (n, b) { return n + (Number(b[2]) || 0); }, 0);
    var ditarik = r.baris.reduce(function (n, b) { return n + (Number(b[4]) || 0); }, 0);
    var belum = r.baris.reduce(function (n, b) { return n + (Number(b[5]) || 0); }, 0);
    var progres = r.baris.map(function (b) { return b.slice(0, 6); });
    var berkas = r.baris.map(function (b) {
      var n = Number(b[1]) || 0;
      return [b[0], b[1], b[6] + ' dari ' + n, b[7] + ' dari ' + n, b[8] + ' dari ' + n, b[9] + ' dari ' + n];
    });
    var bagian = [
      { kartu: [['Murid', murid], [meta[0] === 'Pembimbing' ? 'Pembimbing' : meta[0] === 'Kelas' ? 'Kelas' : 'Tempat PKL', r.baris.length],
        ['Sudah diterjunkan', diterjunkan + ' (' + persen(diterjunkan, murid) + ')'], ['Sudah ditarik', ditarik + ' (' + persen(ditarik, murid) + ')'],
        ['Belum dikunjungi', belum, belum > 0]] },
      { judul: 'Progres kunjungan', tabel: { kepala: [meta[0], 'Murid', 'Sudah diterjunkan', 'Kunjungan monitoring', 'Sudah ditarik', 'Belum dikunjungi'],
        baris: progres.concat([barisTotal(progres, 1, 5)]), rata: ['kiri', RATA_ANGKA, RATA_ANGKA, RATA_ANGKA, RATA_ANGKA, RATA_ANGKA], totalTerakhir: true,
        peringatanKolom: 5 } },
      { judul: 'Kelengkapan berkas penerjunan', catatan: 'Jumlah murid yang berkasnya sudah lengkap dari seluruh murid pada kelompok itu.',
        tabel: { kepala: [meta[0], 'Murid', 'Buku jurnal', 'MoU', 'Berita acara (BA)', 'BPJS'], baris: berkas, rata: ['kiri', RATA_ANGKA, RATA_ANGKA, RATA_ANGKA, RATA_ANGKA, RATA_ANGKA] } }
    ];
    if (!r.baris.length) bagian = [{ kosong: 'Belum ada data murid.' }];
    return dokumen(meta[1], judulJenis(meta[1]).judul, 'portrait', d, opsi, bagian, 'Pengelompokan ' + meta[0].toLowerCase());
  }

  function susunRingkasan(d, opsi) {
    var angka = {};
    A.ringkasAdmin(d).forEach(function (x) { angka[x[0]] = x; });
    var ambil = function (label, judulBaru) { var x = angka[label]; return x ? [judulBaru || label, x[1], !!x[2] && Number(x[1]) > 0] : null; };
    var kartu = [ambil('Murid'), ambil('Tempat PKL'), ambil('Akun pembimbing', 'Pembimbing'), ambil('Kunjungan', 'Kunjungan tercatat'),
      ambil('Murid sudah diterjunkan', 'Sudah diterjunkan'), ambil('Murid sudah ditarik', 'Sudah ditarik'),
      ambil('Murid belum dikunjungi', 'Belum dikunjungi'), ambil('Kejadian butuh bantuan (belum selesai)', 'Butuh bantuan')].filter(Boolean);
    var progres = perMurid(d);
    var h = { belum: 0, monitoring: 0, selesai: 0 };
    progres.forEach(function (x) { h[x.tahap]++; });
    var telat = A.keterlambatan(d, opsi.hariIni, BATAS_HARI);
    var jumlahTelat = telat.reduce(function (n, g) { return n + g.jumlah; }, 0);
    var antre = A.antreanBantuan(d, opsi.hariIni);
    var pb = A.rekapKelompok(d, 'pembimbing');
    var bagian = [
      { kartu: kartu },
      { judul: 'Posisi tahap PKL', tabel: { kepala: ['Tahap', 'Jumlah murid', 'Persentase'],
        baris: [[LABEL_TAHAP.belum, String(h.belum), persen(h.belum, progres.length)], [LABEL_TAHAP.monitoring, String(h.monitoring), persen(h.monitoring, progres.length)], [LABEL_TAHAP.selesai, String(h.selesai), persen(h.selesai, progres.length)]],
        rata: ['kiri', RATA_ANGKA, RATA_ANGKA] } },
      { judul: 'Perlu ditindaklanjuti', tabel: { kepala: ['Hal', 'Jumlah'], rata: ['kiri', RATA_ANGKA], baris: [
        ['Murid belum dikunjungi lebih dari ' + BATAS_HARI + ' hari', String(jumlahTelat)],
        ['Permintaan bantuan menunggu tanggapan panitia', String(antre.menunggu.length)],
        ['Murid tanpa tempat PKL', String(d.siswa.filter(function (s) { return !s.tempat_id; }).length)],
        ['Tempat PKL dengan data belum lengkap', String(d.tempat.filter(function (t) { return A.kurangTempat(t).length; }).length)]] } },
      { judul: 'Ringkasan per pembimbing', tabel: { kepala: ['Pembimbing', 'Murid', 'Sudah diterjunkan', 'Kunjungan monitoring', 'Sudah ditarik', 'Belum dikunjungi'],
        baris: pb.baris.map(function (b) { return b.slice(0, 6); }), rata: ['kiri', RATA_ANGKA, RATA_ANGKA, RATA_ANGKA, RATA_ANGKA, RATA_ANGKA] } }
    ];
    return dokumen('ringkasan', 'Ringkasan Eksekutif PKL', 'portrait', d, opsi, bagian, 'Angka kunci pelaksanaan Praktik Kerja Lapangan');
  }

  function susunProgres(d, opsi) {
    var murid = perMurid(d).sort(urutKelasNama);
    var h = { belum: 0, monitoring: 0, selesai: 0 };
    murid.forEach(function (x) { h[x.tahap]++; });
    var bagian = [{ kartu: [['Murid', murid.length], [LABEL_TAHAP.belum, h.belum, h.belum > 0], [LABEL_TAHAP.monitoring, h.monitoring], [LABEL_TAHAP.selesai, h.selesai]] }];
    var kelompok = {}, urut = [];
    murid.forEach(function (x) { var k = isi(x.m.kelas) || '(tanpa kelas)'; if (!kelompok[k]) { kelompok[k] = []; urut.push(k); } kelompok[k].push(x); });
    urut.sort(urutNama).forEach(function (k) {
      var hk = { belum: 0, monitoring: 0, selesai: 0 };
      kelompok[k].forEach(function (x) { hk[x.tahap]++; });
      bagian.push({
        judul: 'Kelas ' + k + ' — ' + kelompok[k].length + ' murid',
        catatan: hk.belum + ' belum diterjunkan · ' + hk.monitoring + ' sedang monitoring · ' + hk.selesai + ' sudah ditarik',
        tabel: {
          kepala: ['No', 'Nama murid', 'Pembimbing', 'Tempat PKL', 'Penerjunan', 'Monitoring', 'Penarikan', 'Tahap'],
          baris: kelompok[k].map(function (x, i) {
            return [String(i + 1), x.m.nama || '', x.pembimbing, x.tempat, teksTgl(x.penerjunan) || 'Belum',
              x.monitoring + ' dari ' + x.monitoringMaks + (x.monitoring && x.terakhir ? ' · terakhir ' + teksTgl(x.terakhir) : ''), teksTgl(x.penarikan) || 'Belum', LABEL_TAHAP[x.tahap]];
          }),
          rata: ['tengah', 'kiri', 'kiri', 'kiri', 'tengah', 'kiri', 'tengah', 'kiri'], lebar: [10, 52, 46, 50, 24, 46, 24, 34], warnaTahap: 7
        }
      });
    });
    if (!murid.length) bagian = [{ kosong: 'Belum ada data murid.' }];
    return dokumen('progres', 'Progres PKL per Murid', 'landscape', d, opsi, bagian, 'Penerjunan, monitoring, dan penarikan');
  }

  function susunRinci(d, opsi) {
    var murid = perMurid(d).sort(urutKelasNama);
    var bagian = murid.length ? [{ kartu: [['Murid', murid.length]] }, {
      tabel: {
        kepala: ['No', 'Nama murid', 'Kelas', 'Pembimbing', 'Tempat PKL', 'Status PKL', 'Penerjunan', 'Monitoring', 'Penarikan', 'Kendala'],
        baris: murid.map(function (x, i) {
          return [String(i + 1), x.m.nama || '', x.m.kelas || '', x.pembimbing, x.tempat, nilaiAman(x.m.status_pkl), teksTgl(x.penerjunan), x.monitoring + '/' + x.monitoringMaks, teksTgl(x.penarikan), nilaiAman(x.m.kendala)];
        }),
        rata: ['tengah', 'kiri', 'kiri', 'kiri', 'kiri', 'kiri', 'tengah', 'tengah', 'tengah', 'kiri'], lebar: [10, 38, 22, 36, 44, 30, 20, 22, 20, undefined]
      }
    }] : [{ kosong: 'Belum ada data murid.' }];
    return dokumen('rinci-murid', 'Rincian Data Murid', 'landscape', d, opsi, bagian, 'Satu baris per murid');
  }

  function susunWalas(d, opsi) {
    if (d.walasAda === false) {
      return dokumen('walas', 'Wali Kelas dan Penugasan Pembimbing', 'portrait', d, opsi, [{ kosong: 'Fitur wali kelas belum diaktifkan di database (migrasi-walas.sql belum dijalankan).' }]);
    }
    var daftar = A.daftarWalas(d);
    var profil = {};
    d.profil.forEach(function (p) { profil[p.id] = p; });
    var keKelas = {};
    d.siswa.forEach(function (m) {
      var k = isi(m.kelas);
      if (!k) return;
      var g = keKelas[S.normKelas(k)] = keKelas[S.normKelas(k)] || {};
      var nama = (profil[m.pembimbing_id] || {}).nama || '(tanpa pembimbing)';
      g[nama] = (g[nama] || 0) + 1;
    });
    var punya = daftar.filter(function (b) { return b.wali_id; }).length;
    var perPembimbing = A.rekapKelompok(d, 'pembimbing').baris;
    var kelasWali = {};
    daftar.forEach(function (b) { if (b.wali_id) (kelasWali[b.wali_id] = kelasWali[b.wali_id] || []).push(b.kelas); });
    var idPembimbing = {};
    d.profil.filter(function (p) { return p.peran === 'pembimbing'; }).forEach(function (p) { idPembimbing[p.nama] = p.id; });
    var bagian = [
      { kartu: [['Kelas', daftar.length], ['Sudah punya wali kelas', punya + ' (' + persen(punya, daftar.length) + ')'], ['Belum punya wali kelas', daftar.length - punya, daftar.length - punya > 0]] },
      {
        judul: 'Wali kelas per kelas',
        tabel: {
          kepala: ['Kelas', 'Murid', 'Wali kelas', 'Pembimbing murid (jumlah murid)'],
          baris: daftar.map(function (b) {
            var peta = keKelas[S.normKelas(b.kelas)] || {};
            var pb = Object.keys(peta).sort(urutNama).map(function (n) { return String(n).split(',')[0].trim() + ' (' + peta[n] + ')'; }).join('; ');
            return [b.kelas, String(b.jumlah), b.wali_id ? (profil[b.wali_id] || {}).nama || '?' : '(belum ditetapkan)', pb];
          }),
          rata: ['kiri', RATA_ANGKA, 'kiri', 'kiri'], lebar: [26, 14, 42], belumKolom: 2, belumTeks: '(belum ditetapkan)'
        }
      },
      {
        judul: 'Penugasan per pembimbing',
        tabel: {
          kepala: ['Pembimbing', 'Murid', 'Wali kelas untuk'],
          baris: perPembimbing.map(function (b) { var id = idPembimbing[b[0]]; return [b[0], b[1], (kelasWali[id] || []).sort(urutNama).join(', ') || '-']; }),
          rata: ['kiri', RATA_ANGKA, 'kiri']
        }
      }
    ];
    if (!daftar.length) bagian = [{ kosong: 'Belum ada data kelas.' }];
    return dokumen('walas', 'Wali Kelas dan Penugasan Pembimbing', 'portrait', d, opsi, bagian, 'Penetapan wali kelas dan pembagian murid');
  }

  function susunPengingat(d, opsi) {
    var batas = opsi.batasHari || BATAS_HARI;
    var grup = A.keterlambatan(d, opsi.hariIni, batas);
    var baris = [];
    grup.forEach(function (g) {
      g.tempat.forEach(function (t) { baris.push({ pembimbing: g.nama, tempat: t.nama, murid: t.murid.slice().sort(urutNama).join(', '), jumlah: t.jumlah, terakhir: t.terakhir, hari: t.hari }); });
    });
    baris.sort(function (a, b) { return b.hari - a.hari; });
    var total = baris.reduce(function (n, b) { return n + b.jumlah; }, 0);
    var bagian = baris.length ? [
      { kartu: [['Murid belum dikunjungi', total, true], ['Pembimbing terkait', grup.length], ['Tempat PKL terkait', baris.length], ['Batas', '> ' + batas + ' hari']] },
      {
        catatan: 'Dihitung sejak kunjungan terakhir, atau sejak awal masa PKL bila belum pernah dikunjungi. Murid yang sudah ditarik tidak dihitung. Diurutkan dari yang paling lama.',
        tabel: {
          kepala: ['No', 'Pembimbing', 'Tempat PKL', 'Murid', 'Jml', 'Kunjungan terakhir', 'Hari'],
          baris: baris.map(function (b, i) { return [String(i + 1), b.pembimbing, b.tempat, b.murid, String(b.jumlah), b.terakhir ? teksTgl(b.terakhir) : 'Belum pernah', String(b.hari)]; }),
          rata: ['tengah', 'kiri', 'kiri', 'kiri', 'tengah', 'tengah', 'tengah'], lebar: [10, 38, 42, undefined, 10, 26, 12], hariKolom: 6
        }
      }
    ] : [{ kartu: [['Murid belum dikunjungi', 0], ['Batas', '> ' + batas + ' hari']] }, { kosong: 'Tidak ada murid yang terlambat dikunjungi. Semua sesuai jadwal.' }];
    return dokumen('pengingat', 'Tindak Lanjut: Belum Dikunjungi', 'portrait', d, opsi, bagian, 'Per ' + tglPanjang(opsi.hariIni));
  }

  function susunKejadian(d, opsi) {
    var murid = {}, profil = {}, tempat = {};
    d.siswa.forEach(function (m) { murid[m.id] = m; });
    d.profil.forEach(function (p) { profil[p.id] = p; });
    d.tempat.forEach(function (t) { tempat[t.id] = t; });
    var daftar = d.kejadian.slice().sort(function (a, b) { return String(b.tanggal).localeCompare(String(a.tanggal)); });
    var menunggu = daftar.filter(function (k) { return k.butuh_bantuan && k.status !== 'Selesai'; }).length;
    var bantuan = daftar.filter(function (k) { return k.butuh_bantuan; }).length;
    var bagian = daftar.length ? [
      { kartu: [['Kejadian tercatat', daftar.length], ['Meminta bantuan', bantuan], ['Bantuan menunggu', menunggu, menunggu > 0], ['Selesai', daftar.filter(function (k) { return k.status === 'Selesai'; }).length]] },
      {
        tabel: {
          kepala: ['Tanggal', 'Murid', 'Kelas', 'Pembimbing', 'Kejadian', 'Tindakan', 'Bantuan', 'Status', 'Tanggapan panitia'],
          baris: daftar.map(function (k) {
            var m = murid[k.siswa_id] || {};
            return [teksTgl(k.tanggal), m.nama || '', m.kelas || '', (profil[k.pembimbing_id] || profil[m.pembimbing_id] || {}).nama || '', nilaiAman(k.kejadian), nilaiAman(k.tindakan),
              k.butuh_bantuan ? 'Ya' : '-', nilaiAman(k.status), nilaiAman(k.tanggapan_panitia)];
          }),
          rata: ['tengah', 'kiri', 'kiri', 'kiri', 'kiri', 'kiri', 'tengah', 'tengah', 'kiri'], lebar: [20, 30, 22, 30, undefined, 44, 15, 17, 38], statusKolom: 7
        }
      }
    ] : [{ kosong: 'Belum ada kejadian yang dicatat.' }];
    return dokumen('kejadian', 'Rekap Kejadian dan Permintaan Bantuan', 'landscape', d, opsi, bagian, 'Dicatat oleh pembimbing, ditanggapi panitia');
  }

  function susunDudi(d, opsi) {
    var jumlah = {};
    d.siswa.forEach(function (m) { if (m.tempat_id) jumlah[m.tempat_id] = (jumlah[m.tempat_id] || 0) + 1; });
    var daftar = d.tempat.slice().sort(function (a, b) { return urutNama(a.nama, b.nama); });
    var lengkap = daftar.filter(function (t) { return !A.kurangTempat(t).length; }).length;
    var bagian = daftar.length ? [
      { kartu: [['Tempat PKL', daftar.length], ['Data lengkap', lengkap], ['Data belum lengkap', daftar.length - lengkap, daftar.length - lengkap > 0]] },
      {
        tabel: {
          kepala: ['No', 'Tempat PKL', 'Alamat', 'Kontak', 'Pendamping', 'Murid', 'Kelengkapan data'],
          baris: daftar.map(function (t, i) {
            var kurang = A.kurangTempat(t);
            return [String(i + 1), t.nama || '', nilaiAman(t.alamat), nilaiAman(t.kontak), [t.pendamping, t.jabatan_pendamping].filter(Boolean).join(' · '), String(jumlah[t.id] || 0), kurang.length ? 'Belum: ' + kurang.join(', ') : 'Lengkap'];
          }),
          rata: ['tengah', 'kiri', 'kiri', 'kiri', 'kiri', 'tengah', 'kiri'], lebar: [10, 52, 62, 30, 44, 14, undefined], statusKolom: 6
        }
      }
    ] : [{ kosong: 'Belum ada data tempat PKL.' }];
    return dokumen('dudi', 'Direktori Tempat PKL (DUDI)', 'landscape', d, opsi, bagian, 'Mitra dunia usaha dan dunia industri');
  }

  var PEMBUAT = {
    'ringkasan': susunRingkasan,
    'rekap-pembimbing': function (d, o) { return susunRekap(d, o, 'pembimbing'); },
    'rekap-kelas': function (d, o) { return susunRekap(d, o, 'kelas'); },
    'rekap-tempat': function (d, o) { return susunRekap(d, o, 'tempat'); },
    'progres': susunProgres,
    'rinci-murid': susunRinci,
    'walas': susunWalas,
    'pengingat': susunPengingat,
    'kejadian': susunKejadian,
    'dudi': susunDudi
  };

  function hariIniLokal() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /**
   * Menyusun satu laporan. d = data panel admin {profil, siswa, tempat, kunjungan, kejadian, walas, walasAda, periode}.
   * jenis 'paket' = semua laporan dalam satu dokumen -> { paket: true, judul, laporan: [...] }.
   * opsi: { hariIni 'YYYY-MM-DD', batasHari, kepala, humas }.
   */
  function susun(jenis, d, opsi) {
    pasangAdmin();
    var o = Object.assign({ hariIni: hariIniLokal() }, opsi || {});
    var data = Object.assign({ profil: [], siswa: [], tempat: [], kunjungan: [], kejadian: [], walas: [], periode: null }, d || {});
    if (jenis === 'paket') {
      return {
        paket: true, judul: 'Laporan Pemantauan PKL', periode: periodeTeks(data), dicetak: tglPanjang(o.hariIni),
        laporan: URUTAN_PAKET.map(function (id) { return PEMBUAT[id](data, o); })
      };
    }
    if (!Object.prototype.hasOwnProperty.call(PEMBUAT, jenis)) throw new Error('Jenis laporan tidak dikenal: ' + jenis);
    return PEMBUAT[jenis](data, o);
  }

  function namaBerkas(jenis, hariIni) {
    var id = jenis === 'paket' ? 'Laporan-Lengkap' : String(jenis == null ? '' : jenis).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'dokumen';
    return 'PKL-SMK-Tamansiswa-Jetis_' + id + '_' + (hariIni || hariIniLokal()) + '.pdf';
  }

  /* ======================================================================
     DOKUMEN GENERIK: dipakai tiap fitur (tabel admin, progres, tabel monitoring, beranda, detail murid)
     spec: { id, judul, subjudul?, info?: [teks], orientasi?, bagian: [...] }  -> dokumen
     ====================================================================== */
  function periodeDari(p) {
    return p && p.mulai && p.selesai ? tglPanjang(p.mulai) + ' sampai ' + tglPanjang(p.selesai) : '';
  }

  /** Lanskap bila ada tabel dengan lebih dari 6 kolom; selain itu potret. */
  function tentukanOrientasi(bagian) {
    var maks = 0;
    (bagian || []).forEach(function (b) { if (b.tabel && b.tabel.kepala) maks = Math.max(maks, b.tabel.kepala.length); });
    return maks > 6 ? 'landscape' : 'portrait';
  }

  function susunDokumen(spec, opsi) {
    var o = Object.assign({ hariIni: hariIniLokal() }, opsi || {});
    var bagian = (spec && spec.bagian) || [];
    return {
      id: (spec && spec.id) || 'dokumen', judul: (spec && spec.judul) || 'Dokumen', subjudul: (spec && spec.subjudul) || '',
      orientasi: (spec && spec.orientasi) || tentukanOrientasi(bagian), periode: o.periode || '', dicetak: tglPanjang(o.hariIni),
      info: ((spec && spec.info) || []).filter(Boolean), bagian: bagian
    };
  }

  /**
   * Satu tabel (opsional dengan kartu ringkasan dan catatan). spec: { id, judul, subjudul, info, kepala, baris, rata, lebar,
   * kartu, catatan, kosong, nomor (bawaan true: kolom "No" otomatis), warna: { tahap, status, hari, peringatan } (indeks kolom asli) }.
   */
  function susunTabel(spec, opsi) {
    var bagian = [];
    if (spec.kartu && spec.kartu.length) bagian.push({ kartu: spec.kartu });
    if (spec.catatan) bagian.push({ catatan: spec.catatan });
    bagian.push(bagianTabel(spec));
    return susunDokumen(Object.assign({}, spec, { bagian: bagian }), opsi);
  }

  /** Satu bagian berisi tabel dari spec { kepala, baris, rata, lebar, nomor, warna, kosong } (atau pesan kosong bila tanpa baris). */
  function bagianTabel(spec) {
    var nomor = spec.nomor !== false;
    var geser = function (i) { return i == null ? undefined : (nomor ? i + 1 : i); };
    var kepala = spec.kepala.slice(), rata = (spec.rata || []).slice(), lebar = (spec.lebar || []).slice();
    var baris = (spec.baris || []).map(function (b) { return b.map(function (v) { return v == null ? '' : String(v); }); });
    if (!baris.length) return { kosong: spec.kosong || 'Tidak ada data yang cocok.' };
    if (nomor) {
      kepala.unshift('No');
      rata.unshift('tengah');
      lebar.unshift(10);
      baris = baris.map(function (b, i) { return [String(i + 1)].concat(b); });
    }
    var w = spec.warna || {};
    return { tabel: { kepala: kepala, baris: baris, rata: rata, lebar: lebar, warnaTahap: geser(w.tahap), statusKolom: geser(w.status), hariKolom: geser(w.hari), peringatanKolom: geser(w.peringatan) } };
  }

  /** Penandatangan untuk dokumen milik pembimbing: kiri kepala sekolah (kosong), kanan pembimbing yang mencetak. */
  function pengesahanPembimbing(nama, hariIni) {
    return {
      kiri: { atas: 'Mengetahui,', judul: 'Kepala ' + SEKOLAH, nama: '' },
      kanan: { atas: hariIni ? 'Dicetak ' + tglPanjang(hariIni) : '', judul: 'Pembimbing PKL', nama: nama || '' }
    };
  }

  /* ======================================================================
     PEMBUAT PDF (jsPDF + AutoTable)
     ====================================================================== */
  var W = {
    merek: [30, 107, 75], merekTua: [22, 82, 57], tint: [230, 242, 236], garis: [214, 222, 217], zebra: [246, 249, 247],
    teks: [31, 41, 51], teks2: [82, 96, 109], merah: [176, 42, 32], hijau: [22, 101, 52], kuning: [146, 95, 6]
  };
  var M = { kiri: 14, kanan: 14, atas: 27, bawah: 18 };

  function ukuran(doc) { return { w: doc.internal.pageSize.getWidth(), h: doc.internal.pageSize.getHeight() }; }
  function bentuk(doc) { var u = ukuran(doc); return u.w > u.h ? 'landscape' : 'portrait'; }

  /** Pindah ke halaman baru bila sisa ruang kurang dari `butuh` mm; mengembalikan y yang dipakai. */
  function ruang(doc, y, butuh) {
    var u = ukuran(doc);
    if (y + butuh > u.h - M.bawah) { doc.addPage('a4', bentuk(doc)); return M.atas; }
    return y;
  }

  /** Jumlah kartu per baris: semuanya satu baris bila muat (potret 5, lanskap 6), selain itu dibagi rata antarbaris. */
  function kolomKartu(n, potret) {
    var maks = potret ? 5 : 6;
    return n <= maks ? Math.max(n, 1) : Math.ceil(n / Math.ceil(n / maks));
  }

  function gambarKartu(doc, y, kartu) {
    var u = ukuran(doc);
    var lebarIsi = u.w - M.kiri - M.kanan;
    var perBaris = kolomKartu(kartu.length, u.w <= u.h);
    var celah = 3;
    var slot = perBaris === 1 ? (u.w <= u.h ? 4 : 5) : perBaris;   /* satu kartu saja: selebar satu kolom, bukan seluruh halaman */
    var lebar = (lebarIsi - celah * (slot - 1)) / slot;
    var tinggi = 17;
    kartu.forEach(function (k, i) {
      var kol = i % perBaris, baris = Math.floor(i / perBaris);
      if (kol === 0 && baris > 0) y += tinggi + celah;
      y = baris > 0 && kol === 0 ? ruang(doc, y, tinggi + 2) : y;
      var x = M.kiri + kol * (lebar + celah);
      doc.setFillColor.apply(doc, k[2] ? [253, 236, 234] : W.tint);
      doc.setDrawColor.apply(doc, k[2] ? [240, 190, 184] : [190, 218, 202]);
      doc.setLineWidth(0.25);
      doc.roundedRect(x, y, lebar, tinggi, 1.8, 1.8, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor.apply(doc, W.teks2);
      doc.text(doc.splitTextToSize(String(k[0]), lebar - 6)[0], x + 3, y + 5.6);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor.apply(doc, k[2] ? W.merah : W.merekTua);
      doc.text(doc.splitTextToSize(String(k[1]), lebar - 6)[0], x + 3, y + 13.2);
    });
    return y + tinggi + 7;
  }

  function gambarTeks(doc, y, teks, opsi) {
    var u = ukuran(doc);
    var o = opsi || {};
    doc.setFont('helvetica', o.tebal ? 'bold' : (o.miring ? 'italic' : 'normal'));
    doc.setFontSize(o.ukuran || 9);
    doc.setTextColor.apply(doc, o.warna || W.teks2);
    var baris = doc.splitTextToSize(String(teks), u.w - M.kiri - M.kanan);
    var tinggi = baris.length * (o.ukuran || 9) * 0.42 + 1;
    y = ruang(doc, y, tinggi + (o.sesudah || 2));
    doc.text(baris, M.kiri, y + 3);
    return y + tinggi + (o.sesudah || 2);
  }

  function gambarJudulBagian(doc, y, teks) {
    y = ruang(doc, y, 22);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor.apply(doc, W.merekTua);
    doc.text(String(teks), M.kiri, y + 4);
    doc.setDrawColor.apply(doc, W.merek);
    doc.setLineWidth(0.5);
    doc.line(M.kiri, y + 6.2, M.kiri + 12, y + 6.2);
    return y + 9.5;
  }

  /** Blok judul di halaman pertama sebuah laporan. */
  function gambarJudulLaporan(doc, lap, y) {
    var u = ukuran(doc);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    doc.setTextColor.apply(doc, W.merekTua);
    var baris = doc.splitTextToSize(lap.judul, u.w - M.kiri - M.kanan);
    doc.text(baris, M.kiri, y + 6);
    y += 6 + (baris.length - 1) * 7;
    if (lap.subjudul) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor.apply(doc, W.teks2);
      doc.text(lap.subjudul, M.kiri, y + 6.5);
      y += 6.5;
    }
    var meta = [];
    if (lap.periode) meta.push('Masa PKL: ' + lap.periode);
    if (lap.dicetak) meta.push('Dicetak: ' + lap.dicetak);
    if (meta.length) {
      doc.setFontSize(8.5);
      doc.setTextColor.apply(doc, W.teks2);
      doc.text(meta.join('   |   '), M.kiri, y + 11.5);
      y += 11.5;
    }
    (lap.info || []).forEach(function (t) {
      var bar = doc.splitTextToSize(String(t), u.w - M.kiri - M.kanan);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor.apply(doc, W.teks2);
      doc.text(bar, M.kiri, y + 5.8);
      y += 4.2 * bar.length + 1.6;
    });
    doc.setDrawColor.apply(doc, W.garis);
    doc.setLineWidth(0.3);
    doc.line(M.kiri, y + 4, u.w - M.kanan, y + 4);
    return y + 9;
  }

  function gambarTabel(doc, y, t) {
    var u = ukuran(doc);
    var lebarIsi = u.w - M.kiri - M.kanan;
    var gaya = {};
    t.kepala.forEach(function (_, i) {
      var rata = (t.rata || [])[i] === 'tengah' ? 'center' : ((t.rata || [])[i] === 'kanan' ? 'right' : 'left');
      gaya[i] = { halign: rata };
      if (t.lebar && t.lebar[i]) gaya[i].cellWidth = t.lebar[i];
    });
    var terakhir = t.baris.length - 1;
    var nKolom = t.kepala.length;
    var huruf = nKolom > 12 ? 6.6 : (nKolom > 9 ? 7.3 : (u.w > u.h ? 8 : 8.5));
    var jarak = nKolom > 9 ? 1.6 : 2.1;
    doc.autoTable({
      startY: y,
      head: [t.kepala],
      body: t.baris,
      theme: 'grid',
      tableWidth: lebarIsi,
      margin: { top: M.atas, left: M.kiri, right: M.kanan, bottom: M.bawah },
      styles: { font: 'helvetica', fontSize: huruf, cellPadding: { top: jarak, bottom: jarak, left: nKolom > 9 ? 1.8 : 2.4, right: nKolom > 9 ? 1.8 : 2.4 }, textColor: W.teks, lineColor: W.garis, lineWidth: 0.15, valign: 'middle', overflow: 'linebreak' },
      headStyles: { fillColor: W.merek, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: huruf, lineColor: W.merek, valign: 'middle' },
      alternateRowStyles: { fillColor: W.zebra },
      columnStyles: gaya,
      rowPageBreak: 'avoid',
      showHead: 'everyPage',
      didParseCell: function (data) {
        if (data.section !== 'body') return;
        var teks = String(data.cell.raw == null ? '' : data.cell.raw);
        var s = data.cell.styles;
        if (t.totalTerakhir && data.row.index === terakhir) { s.fontStyle = 'bold'; s.fillColor = W.tint; s.textColor = W.merekTua; }
        if (t.warnaTahap === data.column.index) {
          if (/^Belum diterjunkan/.test(teks)) { s.textColor = W.merah; s.fontStyle = 'bold'; }
          else if (/^Sudah ditarik/.test(teks)) { s.textColor = W.hijau; s.fontStyle = 'bold'; }
          else { s.textColor = W.kuning; s.fontStyle = 'bold'; }
        }
        if (t.belumKolom === data.column.index && teks === t.belumTeks) { s.textColor = W.merah; s.fontStyle = 'italic'; }
        if (t.peringatanKolom === data.column.index && Number(teks) > 0 && !(t.totalTerakhir && data.row.index === terakhir)) { s.textColor = W.merah; s.fontStyle = 'bold'; }
        if (t.hariKolom === data.column.index && Number(teks) > 60) { s.textColor = W.merah; s.fontStyle = 'bold'; }
        if (t.statusKolom === data.column.index) {
          if (/^Belum/.test(teks) || teks === 'Proses') { s.textColor = W.merah; s.fontStyle = 'bold'; }
          else if (teks === 'Lengkap' || teks === 'Selesai') { s.textColor = W.hijau; s.fontStyle = 'bold'; }
        }
        if (/Terlambat/.test(teks)) { s.textColor = W.merah; s.fontStyle = 'bold'; }
        if (teks === 'Belum' || teks === 'Belum pernah') { s.textColor = W.teks2; s.fontStyle = 'italic'; }
      }
    });
    return doc.lastAutoTable.finalY + 7;
  }

  function gambarBagian(doc, y, b) {
    if (b.kartu) y = gambarKartu(doc, y, b.kartu);
    if (b.judul) y = gambarJudulBagian(doc, y, b.judul);
    if (b.catatan) y = gambarTeks(doc, y, b.catatan, { ukuran: 8.5, miring: true, sesudah: 3 });
    if (b.kosong) y = gambarTeks(doc, y, b.kosong, { ukuran: 10, warna: W.teks2, sesudah: 6 });
    if (b.tabel) {
      y = ruang(doc, y, 24);
      y = gambarTabel(doc, y, b.tabel);
    }
    return y;
  }

  function gambarLaporan(doc, lap, y) {
    y = gambarJudulLaporan(doc, lap, y);
    lap.bagian.forEach(function (b) { y = gambarBagian(doc, y, b); });
    return y;
  }

  /**
   * Blok pengesahan di akhir dokumen. o.pengesahan: 'tanpa' | { kiri: {atas, judul, nama}, kanan: {atas, judul, nama} };
   * bila tidak diisi: Kepala sekolah (kiri) dan Humas / penyusun (kanan) dengan nama dari o.kepala dan o.humas.
   */
  function gambarPengesahan(doc, y, o, tanggal) {
    if (o.pengesahan === 'tanpa') return y;
    var u = ukuran(doc);
    var cfg = o.pengesahan || {};
    var kiri = cfg.kiri || { atas: 'Mengetahui,', judul: 'Kepala ' + SEKOLAH, nama: o.kepala };
    var kanan = cfg.kanan || { atas: tanggal ? 'Dicetak ' + tanggal : '', judul: 'Humas / Penyusun laporan', nama: o.humas };
    y = ruang(doc, y + 4, 46);
    var lebar = (u.w - M.kiri - M.kanan) / 2;
    var blok = function (x, c) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor.apply(doc, W.teks);
      doc.text(c.atas || '', x, y + 4);
      doc.text(c.judul || '', x, y + 8.6);
      doc.setDrawColor.apply(doc, W.teks2);
      doc.setLineWidth(0.25);
      doc.line(x, y + 31, x + lebar - 16, y + 31);
      doc.setFont('helvetica', 'bold');
      doc.text(c.nama || '', x, y + 35.4);
      if (!c.nama) { doc.setFont('helvetica', 'normal'); doc.setTextColor.apply(doc, W.teks2); doc.text('Nama dan tanda tangan', x, y + 35.4); }
    };
    blok(M.kiri, kiri);
    blok(M.kiri + lebar, kanan);
    return y + 40;
  }

  function gambarHeaderFooter(doc, i, total, judul, logo, tanggal, oleh) {
    var u = ukuran(doc);
    var x = M.kiri;
    if (logo && logo.url) {
      var tinggi = 9, lebar = logo.w && logo.h ? tinggi * logo.w / logo.h : 9;
      try { doc.addImage(logo.url, 'PNG', x, 7, lebar, tinggi, undefined, 'FAST'); x += lebar + 2.5; } catch (e) { /* logo rusak: lanjut tanpa logo */ }
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor.apply(doc, W.merekTua);
    doc.text(SEKOLAH.toUpperCase(), x, 11.2);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor.apply(doc, W.teks2);
    doc.text(UNIT, x, 15.2);
    doc.setFontSize(8);
    doc.text(doc.splitTextToSize(judul || '', u.w * 0.4)[0] || '', u.w - M.kanan, 11.8, { align: 'right' });
    doc.setDrawColor.apply(doc, W.merek);
    doc.setLineWidth(0.6);
    doc.line(M.kiri, 18.6, u.w - M.kanan, 18.6);

    doc.setDrawColor.apply(doc, W.garis);
    doc.setLineWidth(0.25);
    doc.line(M.kiri, u.h - 12, u.w - M.kanan, u.h - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor.apply(doc, W.teks2);
    var pencetak = oleh ? ' · dicetak oleh ' + String(oleh).slice(0, 34) : '';
    doc.text('Dibuat otomatis oleh Superapp Humas' + pencetak + (tanggal ? ' · ' + tanggal : '') + ' · Dokumen internal sekolah', M.kiri, u.h - 7.6);
    doc.text('Halaman ' + i + ' dari ' + total, u.w - M.kanan, u.h - 7.6, { align: 'right' });
  }

  function gambarSampul(doc, paket, logo) {
    var u = ukuran(doc);
    var tengah = u.w / 2;
    doc.setFillColor.apply(doc, W.merek);
    doc.rect(0, 0, u.w, 9, 'F');
    var y = 42;
    if (logo && logo.url) {
      var tinggi = 30, lebar = logo.w && logo.h ? tinggi * logo.w / logo.h : 30;
      try { doc.addImage(logo.url, 'PNG', tengah - lebar / 2, y, lebar, tinggi, undefined, 'FAST'); } catch (e) { /* tanpa logo */ }
    }
    y += 44;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor.apply(doc, W.merekTua);
    doc.text(SEKOLAH.toUpperCase(), tengah, y, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor.apply(doc, W.teks2);
    doc.text(UNIT, tengah, y + 6.5, { align: 'center' });
    doc.setDrawColor.apply(doc, W.merek);
    doc.setLineWidth(0.8);
    doc.line(tengah - 22, y + 13, tengah + 22, y + 13);
    y += 34;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(26);
    doc.setTextColor.apply(doc, W.merekTua);
    doc.text('LAPORAN', tengah, y, { align: 'center' });
    doc.text('PEMANTAUAN PKL', tengah, y + 11, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor.apply(doc, W.teks2);
    var sub = paket.periode ? 'Masa PKL ' + paket.periode : 'Praktik Kerja Lapangan';
    doc.text(doc.splitTextToSize(sub, u.w - 40), tengah, y + 22, { align: 'center' });
    doc.setFontSize(9.5);
    doc.text('Dicetak ' + (paket.dicetak || ''), tengah, y + 31, { align: 'center' });
    doc.setFillColor.apply(doc, W.merek);
    doc.rect(0, u.h - 9, u.w, 9, 'F');
    return y + 44;
  }

  function gambarDaftarIsi(doc, daftar, y) {
    var u = ukuran(doc);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor.apply(doc, W.merekTua);
    doc.text('Isi laporan', M.kiri + 18, y);
    y += 7;
    daftar.forEach(function (x, i) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor.apply(doc, W.teks);
      doc.text((i + 1) + '.  ' + x.judul, M.kiri + 18, y);
      doc.setTextColor.apply(doc, W.teks2);
      doc.text(String(x.halaman), u.w - M.kanan - 18, y, { align: 'right' });
      doc.setDrawColor.apply(doc, W.garis);
      doc.setLineWidth(0.15);
      doc.setLineDashPattern([0.6, 0.9], 0);
      var lebarJudul = doc.getTextWidth((i + 1) + '.  ' + x.judul);
      doc.line(M.kiri + 18 + lebarJudul + 2, y - 0.6, u.w - M.kanan - 24, y - 0.6);
      doc.setLineDashPattern([], 0);
      y += 6.4;
    });
  }

  function pustakaSiap() {
    return !!(root.jspdf && root.jspdf.jsPDF && root.jspdf.jsPDF.API && root.jspdf.jsPDF.API.autoTable);
  }

  /**
   * Membuat dokumen jsPDF dari hasil susun(). opsi: { logo {url,w,h}, kepala, humas }.
   * Butuh jsPDF dan AutoTable sudah dimuat (lihat muatPustaka).
   */
  function buatPdf(model, opsi) {
    if (!pustakaSiap()) throw new Error('Pustaka PDF belum dimuat.');
    var o = opsi || {};
    var daftar = model.paket ? model.laporan : [model];
    var doc = new root.jspdf.jsPDF({ orientation: model.paket ? 'portrait' : daftar[0].orientasi, unit: 'mm', format: 'a4', compress: true });
    var judulHalaman = {};
    var isiDaftar = [];

    if (model.paket) {
      gambarSampul(doc, model, o.logo);
    }
    var pertama = true;
    var y = M.atas;
    daftar.forEach(function (lap) {
      if (model.paket || !pertama) doc.addPage('a4', lap.orientasi);
      else if (bentuk(doc) !== lap.orientasi) doc.addPage('a4', lap.orientasi);
      pertama = false;
      var awal = doc.getNumberOfPages();
      y = gambarLaporan(doc, lap, M.atas);
      var akhir = doc.getNumberOfPages();
      for (var p = awal; p <= akhir; p++) judulHalaman[p] = lap.judul;
      isiDaftar.push({ judul: lap.judul, halaman: awal });
    });
    y = gambarPengesahan(doc, y, o, model.dicetak);
    var total = doc.getNumberOfPages();
    judulHalaman[total] = judulHalaman[total] || daftar[daftar.length - 1].judul;

    if (model.paket) {
      doc.setPage(1);
      gambarDaftarIsi(doc, isiDaftar, 176);
    }
    for (var i = 1; i <= total; i++) {
      if (model.paket && i === 1) continue;
      doc.setPage(i);
      gambarHeaderFooter(doc, i, total, judulHalaman[i], o.logo, model.dicetak, o.oleh);
    }
    doc.setProperties({
      title: model.judul + ' — ' + SEKOLAH, subject: 'Laporan pemantauan Praktik Kerja Lapangan (PKL)',
      author: 'Humas ' + SEKOLAH, creator: 'Superapp Humas', keywords: 'PKL, monitoring, ' + SEKOLAH
    });
    return doc;
  }

  /* ---------- Memuat pustaka dan logo saat dibutuhkan (hanya di browser) ---------- */
  function muatSkrip(src) {
    return new Promise(function (ok, gagal) {
      var s = root.document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = function () { ok(); };
      s.onerror = function () { gagal(new Error('Pustaka PDF gagal dimuat. Periksa koneksi lalu coba lagi.')); };
      root.document.head.appendChild(s);
    });
  }

  function muatPustaka() {
    if (pustakaSiap()) return Promise.resolve();
    return muatSkrip(LIB.jspdf).then(function () { return muatSkrip(LIB.autotable); }).then(function () {
      if (!pustakaSiap()) throw new Error('Pustaka PDF tidak lengkap.');
    });
  }

  var logoCache;
  function muatLogo() {
    if (logoCache !== undefined) return Promise.resolve(logoCache);
    var tunda = function (ms) { return new Promise(function (ok) { setTimeout(function () { ok(null); }, ms); }); };
    var ambil = Promise.resolve().then(function () { return root.fetch(LIB.logo); }).then(function (r) { if (!r.ok) throw new Error('logo'); return r.blob(); }).then(function (b) {
      return new Promise(function (ok, no) { var fr = new root.FileReader(); fr.onload = function () { ok(fr.result); }; fr.onerror = no; fr.readAsDataURL(b); });
    }).then(function (url) {
      return new Promise(function (ok) {
        var im = new root.Image();
        im.onload = function () { ok({ url: url, w: im.naturalWidth, h: im.naturalHeight }); };
        im.onerror = function () { ok(null); };
        im.src = url;
      });
    }).catch(function () { return null; });
    return Promise.race([ambil, tunda(2500)]).then(function (l) { logoCache = l; return l; });
  }

  /** Menyusun, membuat, dan mengunduh PDF. Mengembalikan Promise<{ nama, halaman }>. */
  function unduh(jenis, d, opsi) {
    var o = opsi || {};
    return Promise.all([muatPustaka(), muatLogo()]).then(function (hasil) {
      var model = susun(jenis, d, o);
      var doc = buatPdf(model, Object.assign({}, o, { logo: o.logo || hasil[1] }));
      var nama = namaBerkas(jenis, o.hariIni);
      doc.save(nama);
      return { nama: nama, halaman: doc.getNumberOfPages() };
    });
  }

  /** Menyusun, membuat, dan mengunduh PDF dari spesifikasi generik (lihat susunDokumen/susunTabel). */
  function unduhDokumen(spec, opsi) {
    var o = opsi || {};
    return Promise.all([muatPustaka(), muatLogo()]).then(function (hasil) {
      var model = spec && spec.bagian ? susunDokumen(spec, o) : susunTabel(spec, o);
      var doc = buatPdf(model, Object.assign({}, o, { logo: o.logo || hasil[1] }));
      var nama = namaBerkas(model.id, o.hariIni);
      doc.save(nama);
      return { nama: nama, halaman: doc.getNumberOfPages() };
    });
  }

  /**
   * Menghubungkan tombol "Unduh PDF" di sebuah halaman. ambil() mengembalikan (atau menjanjikan)
   * { jenis, data, opsi } untuk laporan bawaan, atau { spec, opsi } untuk dokumen generik.
   * pesan(teks, galat) menampilkan hasilnya. Tombol dinonaktifkan selama PDF dibuat.
   */
  function hubungkanTombol(tombol, ambil, pesan) {
    var label = tombol.querySelector('span') || tombol;
    tombol.addEventListener('click', function () {
      if (tombol.disabled) return;
      var awal = label.textContent;
      tombol.disabled = true;
      label.textContent = 'Menyiapkan…';
      Promise.resolve().then(ambil).then(function (req) {
        var o = Object.assign({ hariIni: hariIniLokal() }, req.opsi || {});
        return req.jenis ? unduh(req.jenis, req.data, o) : unduhDokumen(req.spec, o);
      }).then(function (h) {
        if (pesan) pesan('PDF "' + h.nama + '" (' + h.halaman + ' halaman) sudah diunduh.', false);
      }).catch(function (err) {
        if (pesan) pesan(err && err.message ? err.message : 'PDF belum bisa dibuat. Coba lagi.', true);
      }).then(function () {
        tombol.disabled = false;
        label.textContent = awal;
      });
    });
  }

  return {
    susunDokumen: susunDokumen, susunTabel: susunTabel, bagianTabel: bagianTabel, unduhDokumen: unduhDokumen, hubungkanTombol: hubungkanTombol,
    periodeDari: periodeDari, pengesahanPembimbing: pengesahanPembimbing, tentukanOrientasi: tentukanOrientasi, hariIniLokal: hariIniLokal,
    JENIS: JENIS, URUTAN_PAKET: URUTAN_PAKET, BATAS_HARI: BATAS_HARI, LIB: LIB,
    susun: susun, namaBerkas: namaBerkas, tglPanjang: tglPanjang, perMurid: perMurid, persen: persen,
    buatPdf: buatPdf, muatPustaka: muatPustaka, muatLogo: muatLogo, unduh: unduh, pustakaSiap: pustakaSiap
  };
});
