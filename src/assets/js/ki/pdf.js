/* PDF seluruh data peserta Kunjungan Industri (bukti arsip Humas) — window.KIPdf.
   Dibuat di browser: tidak ada data yang dikirim ke server mana pun.
   Butuh: ki/data-diri.js. jsPDF + AutoTable (assets/vendor/jspdf) baru dimuat saat diunduh. */
(function (root, factory) {
  var K = typeof module !== 'undefined' && module.exports ? require('./data-diri.js') : root.KIData;
  var api = factory(root, K);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KIPdf = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root, K) {
  'use strict';

  var LIB = ['/assets/vendor/jspdf/jspdf.umd.min.js', '/assets/vendor/jspdf/jspdf.plugin.autotable.min.js'];
  var HIJAU = [22, 90, 60], GARIS = [200, 205, 202], ZEBRA = [245, 248, 246], TEKS = [25, 28, 27], ABU = [100, 108, 104];

  /** Huruf bawaan PDF hanya mengenal Latin-1; selebihnya diganti agar baris tidak rusak. */
  function aman(v) {
    return String(v == null ? '' : v)
      .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...')
      .replace(/[^\n\x20-\x7e\xa0-\xff]/gu, '?').trim();
  }
  function isi(v) { return aman(v) || '-'; }

  /** o: { persetujuan: true bila catatan persetujuan tersedia } */
  function susun(daftar, o) {
    var setuju = !!(o && o.persetujuan);
    var kepala = ['No', 'Nama', 'Nomor WA', 'Orang tua/wali', 'WA orang tua', 'Kaos', 'Riwayat penyakit', 'Alergi', 'Obat khusus', 'Data diri'].concat(setuju ? ['Persetujuan'] : []);
    var per = {}, nama = [];
    (daftar || []).forEach(function (b) {
      var k = aman(b.kelas) || '(tanpa kelas)';
      if (!per[k]) { per[k] = []; nama.push(k); }
      per[k].push(b);
    });
    var urut = function (x, y) { return String(x).localeCompare(String(y), 'id', { numeric: true }); };
    var bagian = nama.sort(urut).map(function (k) {
      return {
        kelas: k,
        baris: per[k].slice().sort(function (x, y) { return urut(x.nama, y.nama); }).map(function (b, i) {
          return [String(i + 1), isi(b.nama) + (aman(b.nis) ? '\nNIS ' + aman(b.nis) : ''), isi(K.nomorTampil(b.no_wa)), isi(b.nama_ortu), isi(K.nomorTampil(b.wa_ortu)),
            isi(b.ukuran_kaos), isi(b.riwayat_penyakit), isi(b.alergi_makanan), isi(b.obat_khusus), b.lengkap ? 'Lengkap' : 'Belum lengkap']
            .concat(setuju ? [aman(K.waktuTampil(b.disetujui_pada)) || 'Belum'] : []);
        })
      };
    });
    var semua = daftar || [];
    var lengkap = semua.filter(function (b) { return b.lengkap; }).length;
    var ringkas = [semua.length + ' siswa', lengkap + ' data lengkap', (semua.length - lengkap) + ' belum lengkap']
      .concat(setuju ? [semua.filter(function (b) { return b.disetujui_pada; }).length + ' sudah menyetujui penggunaan data'] : []).join('  |  ');
    return { kepala: kepala, bagian: bagian, ringkas: ringkas };
  }

  function namaBerkas(kelas, tanggal) {
    var k = String(kelas || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return 'KI-data-peserta-' + (k ? k + '-' : '') + tanggal + '.pdf';
  }

  function siap() { return !!(root.jspdf && root.jspdf.jsPDF && root.jspdf.jsPDF.API.autoTable); }
  function muatSkrip(src) {
    return new Promise(function (ok, gagal) {
      var s = root.document.createElement('script');
      s.src = src;
      s.onload = function () { ok(); };
      s.onerror = function () { s.remove(); gagal(new Error('Pustaka PDF gagal dimuat.')); };
      root.document.head.appendChild(s);
    });
  }
  function muat() {
    if (siap()) return Promise.resolve();
    return muatSkrip(LIB[0]).then(function () { return muatSkrip(LIB[1]); }).then(function () {
      if (!siap()) throw new Error('Pustaka PDF gagal dimuat.');
    });
  }

  /** A4 mendatar, satu kelas mulai di halaman baru, ditutup tempat tanda tangan Humas. */
  function buat(daftar, o) {
    var h = susun(daftar, o);
    var doc = new root.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    var lebar = doc.internal.pageSize.getWidth(), tinggi = doc.internal.pageSize.getHeight(), tepi = 10;
    var sekarang = new Date();
    var dicetak = aman(sekarang.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }));
    function tulis(teks, x, y, ukuran, tebal, warna, opsi) {
      doc.setFont('helvetica', tebal ? 'bold' : 'normal');
      doc.setFontSize(ukuran);
      doc.setTextColor.apply(doc, warna || TEKS);
      doc.text(teks, x, y, opsi);
    }
    var saringan = aman(o && o.saringan).slice(0, 150);
    var akhir = 0;
    h.bagian.forEach(function (g, i) {
      if (i) doc.addPage();
      tulis('SMK Tamansiswa Jetis - Humas', tepi, 12, 9, false, ABU);
      tulis('Data Peserta Kunjungan Industri', tepi, 19, 15, true, HIJAU);
      tulis('Kelas ' + g.kelas + '  (' + g.baris.length + ' siswa)', tepi, 25.5, 11, true);
      tulis('Isi berkas: ' + h.ringkas, tepi, 30.5, 8.5, false, ABU);
      if (saringan) tulis('Saringan: ' + saringan, tepi, 34.8, 8.5, false, ABU);
      tulis('Dicetak: ' + dicetak, lebar - tepi, 12, 9, false, ABU, { align: 'right' });
      doc.autoTable({
        startY: saringan ? 38 : 34,
        head: [h.kepala],
        body: g.baris,
        theme: 'grid',
        margin: { top: 14, left: tepi, right: tepi, bottom: 14 },
        styles: { font: 'helvetica', fontSize: 7.4, cellPadding: 1.6, textColor: TEKS, lineColor: GARIS, lineWidth: 0.15, valign: 'middle', overflow: 'linebreak' },
        headStyles: { fillColor: HIJAU, textColor: [255, 255, 255], fontStyle: 'bold' },
        alternateRowStyles: { fillColor: ZEBRA },
        columnStyles: { 0: { cellWidth: 8, halign: 'center' }, 1: { cellWidth: 40 }, 2: { cellWidth: 24 }, 3: { cellWidth: 30 }, 4: { cellWidth: 24 }, 5: { cellWidth: 11, halign: 'center' }, 6: { cellWidth: 35 }, 7: { cellWidth: 33 }, 8: { cellWidth: 30 } },
        rowPageBreak: 'avoid',
        showHead: 'everyPage'
      });
      akhir = doc.lastAutoTable.finalY;
    });
    if (akhir + 42 > tinggi - 14) { doc.addPage(); akhir = 14; }
    var x = lebar - tepi - 60;
    tulis('Yogyakarta, ' + dicetak, x, akhir + 10, 9.5);
    tulis('Humas SMK Tamansiswa Jetis', x, akhir + 15, 9.5);
    tulis('( ......................................... )', x, akhir + 37, 9.5);
    var n = doc.getNumberOfPages();
    for (var p = 1; p <= n; p++) {
      doc.setPage(p);
      tulis('Rahasia - memuat data pribadi dan kesehatan siswa. Simpan di tempat aman.', tepi, tinggi - 6, 7.5, false, ABU);
      tulis('Halaman ' + p + ' dari ' + n, lebar - tepi, tinggi - 6, 7.5, false, ABU, { align: 'right' });
    }
    return doc;
  }

  /** o: { kelas: label saringan untuk nama berkas ('' = semua), saringan: keterangan di dalam berkas, persetujuan } */
  function unduh(daftar, o) {
    if (!daftar || !daftar.length) return Promise.reject(new Error('Belum ada data siswa untuk dibuat PDF.'));
    return muat().then(function () {
      var d = new Date();
      var tanggal = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      buat(daftar, o).save(namaBerkas(o && o.kelas, tanggal));
    });
  }

  return { aman: aman, susun: susun, namaBerkas: namaBerkas, muat: muat, buat: buat, unduh: unduh };
});
