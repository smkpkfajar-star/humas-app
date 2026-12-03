'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const X = require('../../src/assets/js/ki/excel.js');

/** Membaca zip tanpa kompresi dan memeriksa CRC tiap berkas. */
function isiZip(u8) {
  const b = Buffer.from(u8), hasil = {};
  let i = 0;
  while (b.readUInt32LE(i) === 0x04034b50) {
    const crc = b.readUInt32LE(i + 14), n = b.readUInt32LE(i + 18), pn = b.readUInt16LE(i + 26);
    const nama = b.slice(i + 30, i + 30 + pn).toString('utf8');
    const data = b.slice(i + 30 + pn, i + 30 + pn + n);
    assert.equal(zlib.crc32(data), crc, 'CRC ' + nama);
    hasil[nama] = data.toString('utf8');
    i += 30 + pn + n;
  }
  assert.equal(b.readUInt32LE(i), 0x02014b50, 'direktori pusat');
  assert.equal(b.readUInt32LE(b.length - 22), 0x06054b50, 'akhir zip');
  assert.equal(b.readUInt16LE(b.length - 12), Object.keys(hasil).length);
  return hasil;
}

const lembar = [
  { nama: 'Data Peserta', baris: [['Nama', 'Nomor WA'], ['Ani <b> & "é"', '081234567890'], ['=1+1', null]] },
  { nama: 'Ukuran Kaos', baris: [['Kelas', 'S'], ['XI RPL', 3]] }
];

test('buat: berkas xlsx sah dengan dua lembar', () => {
  const z = isiZip(X.buat(lembar));
  for (const n of ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml']) assert.ok(z[n], n);
  assert.match(z['xl/workbook.xml'], /name="Data Peserta"[\s\S]*name="Ukuran Kaos"/);
});

test('buat: nomor dan rumus tetap teks, angka tetap angka, tanda khusus aman', () => {
  const z = isiZip(X.buat(lembar));
  const s = z['xl/worksheets/sheet1.xml'];
  assert.ok(s.includes('>081234567890</t>'), 'nol di depan tidak hilang');
  assert.ok(s.includes('Ani &lt;b&gt; &amp; &quot;é&quot;'));
  assert.ok(s.includes('>=1+1</t>'));
  assert.doesNotMatch(s, /<f>/);
  assert.match(z['xl/worksheets/sheet2.xml'], /<c r="B2"><v>3<\/v><\/c>/);
  assert.match(s, /<autoFilter ref="A1:B3"\/>/);
});
