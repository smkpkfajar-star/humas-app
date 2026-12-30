/* PDF laporan KI seorang siswa — window.KILaporanPdf. Dibuat di browser.
   Butuh: ki/pdf.js (pemuat jsPDF), ki/info.js (tanggal), ki/laporan.js. */
(function (root, factory) {
  var node = typeof module !== 'undefined' && module.exports;
  var api = factory(root, node ? require('./laporan.js') : root.KILaporan, node ? require('./info.js') : root.KIInfo, node ? require('./pdf.js') : root.KIPdf);
  if (node) module.exports = api;
  else root.KILaporanPdf = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root, L, I, P) {
  'use strict';

  /** Isi PDF sebagai data. -> { identitas: [[label, teks]], bab: [{ judul, info, bagian: [[judul, teks]], tempat }] } */
  function susun(d) {
    var l = d.laporan || {};
    var bab = L.duaTempat(d.tempat).map(function (t) {
      return {
        judul: 'Kunjungan ' + t.urutan + ': ' + (P.aman(t.nama) || '-'), tempat: t.urutan,
        info: [['Alamat', t.alamat], ['Bidang usaha', t.bidang], ['Tanggal kunjungan', I.tanggalTampil(t.tanggal)]].map(function (x) { return [x[0], P.aman(x[1]) || '-']; }),
        bagian: L.PER_TEMPAT.map(function (f) { return [f[1], P.aman(l[f[0] + '_' + t.urutan]) || '-']; })
      };
    });
    bab.push({ judul: 'Penutup', info: [], bagian: L.PENUTUP.map(function (f) { return [f[1], P.aman(l[f[0]]) || '-']; }) });
    return {
      identitas: [['Nama', d.nama], ['NIS', d.nis], ['Kelas', d.kelas], ['Jurusan', d.jurusan], ['Tahun ajaran', d.tahun_ajaran]].map(function (x) { return [x[0], P.aman(x[1]) || '-']; }),
      bab: bab
    };
  }

  function namaBerkas(d) {
    return 'Laporan-KI-' + [d.nama, d.kelas].join('-').normalize('NFD').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '') + '.pdf';
  }

  function dataUrl(blob) {
    return new Promise(function (ok, gagal) {
      var f = new root.FileReader();
      f.onload = function () { ok(f.result); };
      f.onerror = function () { gagal(new Error('Foto gagal dibaca.')); };
      f.readAsDataURL(blob);
    });
  }

  /** gambar: [{ tempat, url }] berupa data URL JPEG. */
  function buat(d, gambar) {
    var h = susun(d);
    var doc = new root.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
    var lebar = doc.internal.pageSize.getWidth(), tinggi = doc.internal.pageSize.getHeight(), tepi = 25, bawah = tinggi - 20, y = 25;
    function ruang(mm) { if (y + mm > bawah) { doc.addPage(); y = 25; } }
    function tulis(teks, ukuran, tebal, x) {
      doc.setFont('helvetica', tebal ? 'bold' : 'normal');
      doc.setFontSize(ukuran);
      var kiri = x || tepi, tinggiBaris = ukuran * 0.53;
      doc.splitTextToSize(teks, lebar - tepi - kiri).forEach(function (b) {
        ruang(tinggiBaris);
        doc.setFont('helvetica', tebal ? 'bold' : 'normal');
        doc.setFontSize(ukuran);
        doc.text(b, kiri, y);
        y += tinggiBaris;
      });
    }
    function pasangan(daftar) {
      daftar.forEach(function (x) {
        ruang(6);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(11);
        doc.text(x[0], tepi, y);
        doc.text(':', tepi + 38, y);
        tulis(x[1], 11, false, tepi + 41);
      });
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('LAPORAN KUNJUNGAN INDUSTRI', lebar / 2, y, { align: 'center' });
    doc.setFontSize(12);
    doc.text('SMK Tamansiswa Jetis', lebar / 2, y + 7, { align: 'center' });
    y += 19;
    pasangan(h.identitas);
    h.bab.forEach(function (b) {
      y += 6;
      ruang(30);
      tulis(b.judul, 13, true);
      y += 1;
      pasangan(b.info);
      b.bagian.forEach(function (x) {
        y += 3;
        ruang(14);
        tulis(x[0], 11, true);
        tulis(x[1], 11, false);
      });
      (gambar || []).filter(function (g) { return g.tempat === b.tempat; }).forEach(function (g) {
        var p = doc.getImageProperties(g.url);
        var skala = Math.min(110 / p.width, 80 / p.height), w = p.width * skala, t = p.height * skala;
        ruang(t + 4);
        doc.addImage(g.url, 'JPEG', (lebar - w) / 2, y, w, t);
        y += t + 7;
      });
    });
    ruang(50);
    y += 12;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.text('Wali Kelas,', tepi, y);
    doc.text('Siswa,', lebar - tepi - 60, y);
    doc.text('( ................................ )', tepi, y + 28);
    doc.text(doc.splitTextToSize(h.identitas[0][1], 60), lebar - tepi - 60, y + 28);
    var n = doc.getNumberOfPages();
    for (var i = 1; i <= n; i++) {
      doc.setPage(i);
      doc.setFontSize(9);
      doc.text('Halaman ' + i + ' dari ' + n, lebar / 2, tinggi - 10, { align: 'center' });
    }
    return doc;
  }

  async function unduh(d, foto) {
    await P.muat();
    var gambar = await Promise.all((foto || []).map(async function (f) { return { tempat: f.tempat, url: await dataUrl(f.blob) }; }));
    buat(d, gambar).save(namaBerkas(d));
  }

  return { susun: susun, namaBerkas: namaBerkas, buat: buat, unduh: unduh };
});
