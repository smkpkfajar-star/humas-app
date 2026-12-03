/* ==========================================================================
   Membuat berkas Excel (.xlsx) di browser tanpa pustaka luar — window.KIExcel
   Teks selalu disimpan sebagai teks (nol di depan nomor tidak hilang dan isian
   berawalan "=" tidak dijalankan sebagai rumus); angka disimpan sebagai angka.
   Baris pertama tiap lembar adalah judul: tebal, beku, dan bisa disaring.
   Juga bisa dimuat Node untuk uji (tests/unit/ki-excel.test.js).
   ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KIExcel = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var KEPALA = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  var UTAMA = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  var HUB = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  var PAKET = 'http://schemas.openxmlformats.org/package/2006/';
  var TIPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';

  function xml(v) {
    return String(v)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
      .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|([\uD800-\uDBFF][\uDC00-\uDFFF])|[\uDC00-\uDFFF]/g, function (_, pasangan) { return pasangan || ''; })
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function huruf(i) {
    var s = '';
    for (var n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s;
    return s;
  }

  function lembarXml(baris) {
    var kolom = baris.reduce(function (a, r) { return Math.max(a, r.length); }, 1);
    var lebar = '';
    for (var k = 0; k < kolom; k++) {
      var panjang = baris.reduce(function (a, r) { return Math.max(a, String(r[k] == null ? '' : r[k]).length); }, 0);
      lebar += '<col min="' + (k + 1) + '" max="' + (k + 1) + '" width="' + Math.min(45, Math.max(6, panjang + 3)) + '" customWidth="1"/>';
    }
    var isi = baris.map(function (r, i) {
      var sel = r.map(function (v, j) {
        var alamat = huruf(j) + (i + 1), gaya = i === 0 ? ' s="1"' : '';
        if (typeof v === 'number' && isFinite(v)) return '<c r="' + alamat + '"' + gaya + '><v>' + v + '</v></c>';
        if (v == null || v === '') return '';
        return '<c r="' + alamat + '"' + gaya + ' t="inlineStr"><is><t xml:space="preserve">' + xml(v) + '</t></is></c>';
      }).join('');
      return '<row r="' + (i + 1) + '">' + sel + '</row>';
    }).join('');
    return KEPALA + '<worksheet xmlns="' + UTAMA + '">' +
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      '<cols>' + lebar + '</cols><sheetData>' + isi + '</sheetData>' +
      '<autoFilter ref="A1:' + huruf(kolom - 1) + Math.max(1, baris.length) + '"/></worksheet>';
  }

  var GAYA = KEPALA + '<styleSheet xmlns="' + UTAMA + '">' +
    '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
    '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
    '<borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs>' +
    '<cellXfs count="2"><xf xfId="0"/><xf xfId="0" fontId="1" applyFont="1"/></cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

  function utf8(teks) {
    var kode = encodeURIComponent(teks), hasil = [];
    for (var i = 0; i < kode.length; i++) {
      if (kode.charAt(i) === '%') { hasil.push(parseInt(kode.substr(i + 1, 2), 16)); i += 2; }
      else hasil.push(kode.charCodeAt(i));
    }
    return hasil;
  }

  var TABEL_CRC = (function () {
    var t = [];
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      t.push(c >>> 0);
    }
    return t;
  })();
  function crc32(b) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < b.length; i++) c = TABEL_CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  /** Zip tanpa kompresi. berkas: [[nama, teks]] */
  function zip(berkas) {
    var keluar = [], pusat = [];
    function angka(t, v, n) { for (var i = 0; i < n; i++) t.push((v >>> (8 * i)) & 255); }
    function tambah(t, b) { for (var i = 0; i < b.length; i++) t.push(b[i]); }
    berkas.forEach(function (f) {
      var nama = utf8(f[0]), data = utf8(f[1]), crc = crc32(data), awal = keluar.length;
      /* versi, bendera UTF-8, metode simpan, jam, tanggal (1980-01-01), crc, ukuran, panjang nama */
      var umum = [];
      [[20, 2], [0x0800, 2], [0, 2], [0, 2], [0x21, 2], [crc, 4], [data.length, 4], [data.length, 4], [nama.length, 2], [0, 2]]
        .forEach(function (x) { angka(umum, x[0], x[1]); });
      angka(keluar, 0x04034b50, 4); tambah(keluar, umum); tambah(keluar, nama); tambah(keluar, data);
      angka(pusat, 0x02014b50, 4); angka(pusat, 20, 2); tambah(pusat, umum);
      angka(pusat, 0, 2); angka(pusat, 0, 2); angka(pusat, 0, 2); angka(pusat, 0, 4); angka(pusat, awal, 4);
      tambah(pusat, nama);
    });
    var mulaiPusat = keluar.length;
    tambah(keluar, pusat);
    [[0x06054b50, 4], [0, 2], [0, 2], [berkas.length, 2], [berkas.length, 2], [pusat.length, 4], [mulaiPusat, 4], [0, 2]]
      .forEach(function (x) { angka(keluar, x[0], x[1]); });
    return new Uint8Array(keluar);
  }

  /** lembar: [{ nama, baris: [[judul...], [nilai...]] }] -> Uint8Array berkas .xlsx */
  function buat(lembar) {
    var no = lembar.map(function (_, i) { return i + 1; });
    var berkas = [
      ['[Content_Types].xml', KEPALA + '<Types xmlns="' + PAKET + 'content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="' + TIPE + 'sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="' + TIPE + 'styles+xml"/>' +
        no.map(function (n) { return '<Override PartName="/xl/worksheets/sheet' + n + '.xml" ContentType="' + TIPE + 'worksheet+xml"/>'; }).join('') + '</Types>'],
      ['_rels/.rels', KEPALA + '<Relationships xmlns="' + PAKET + 'relationships"><Relationship Id="rId1" Type="' + HUB + '/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', KEPALA + '<workbook xmlns="' + UTAMA + '" xmlns:r="' + HUB + '"><sheets>' +
        lembar.map(function (l, i) { return '<sheet name="' + xml(String(l.nama).replace(/[\\\/?*\[\]:]/g, ' ').slice(0, 31)) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels', KEPALA + '<Relationships xmlns="' + PAKET + 'relationships">' +
        no.map(function (n) { return '<Relationship Id="rId' + n + '" Type="' + HUB + '/worksheet" Target="worksheets/sheet' + n + '.xml"/>'; }).join('') +
        '<Relationship Id="rId' + (lembar.length + 1) + '" Type="' + HUB + '/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', GAYA]
    ].concat(lembar.map(function (l, i) { return ['xl/worksheets/sheet' + (i + 1) + '.xml', lembarXml(l.baris)]; }));
    return zip(berkas);
  }

  return { buat: buat };
});
