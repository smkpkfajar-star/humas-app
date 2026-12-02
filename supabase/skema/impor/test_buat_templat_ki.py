import contextlib
import io
import os
import tempfile
import unittest

import buat_templat_ki as T
import impor_skema as I


class Uji(unittest.TestCase):
    def test_sheet_dan_judul_sesuai_importer_tanpa_baris_data(self):
        import openpyxl
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'kelas-xi.xlsx')
            with contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(T.main([p]), 0)
            wb = openpyxl.load_workbook(p)
            self.assertEqual(wb.sheetnames, ['Akun', 'Kelas', 'Murid'])
            self.assertEqual([c.value for c in wb['Akun'][1]], I.KOLOM['Akun'])
            self.assertEqual([c.value for c in wb['Kelas'][1]], I.KOLOM['Kelas'])
            self.assertEqual([c.value for c in wb['Murid'][1]], I.KOLOM['Murid'])
            for ws in wb.worksheets:
                self.assertEqual(ws.max_row, 1, ws.title)
            # kolom NIS berformat teks agar nol di depan tidak hilang
            for sheet, kolom in (('Akun', 'A'), ('Murid', 'A'), ('Murid', 'E')):
                self.assertEqual(wb[sheet].column_dimensions[kolom].number_format, '@', sheet + kolom)

    def test_berkas_yang_ada_tidak_ditimpa(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'ada.xlsx')
            with open(p, 'w') as f:
                f.write('isi lama')
            with contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(T.main([p]), 1)
            with open(p) as f:
                self.assertEqual(f.read(), 'isi lama')

    def test_templat_terisi_satu_contoh_lolos_validasi(self):
        import openpyxl
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'isi.xlsx')
            with contextlib.redirect_stdout(io.StringIO()):
                T.main([p])
            wb = openpyxl.load_workbook(p)
            wb['Akun'].append(['0012345', 'Contoh Siswa', 'siswa', ''])
            wb['Kelas'].append(['2026/2027', 'XI RPL 1', '11', 'RPL', ''])
            wb['Murid'].append(['0012345', 'Contoh Siswa', 'RPL', 'XI RPL 1', '0012345', ''])
            wb.save(p)
            data, galat = I.validasi(I.baca_lembar(p))
        self.assertEqual(galat, [])
        self.assertEqual(data['akun'][0]['nomor_induk'], '0012345')
        self.assertEqual(data['murid'][0]['akun'], '0012345')


if __name__ == '__main__':
    unittest.main()
