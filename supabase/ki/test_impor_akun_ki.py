import os
import tempfile
import unittest

import impor_akun_ki as I


def b(**k):
    d = {'peran': '', 'id': '', 'nama': '', 'kelas': '', 'sandi': ''}
    d.update(k)
    return d


class Uji(unittest.TestCase):
    def test_id_dinormalisasi_seperti_browser(self):
        self.assertEqual(I.normalisasi_id(' Budi Santoso '), 'budi-santoso')
        with self.assertRaises(ValueError):
            I.normalisasi_id(' ')

    def test_peran_kosong_jadi_siswa_dan_sandi_acak(self):
        akun, galat = I.validasi([b(id='2324101', nama='Ani')])
        self.assertEqual(galat, [])
        self.assertEqual(akun[0]['peran'], 'siswa')
        self.assertEqual(len(akun[0]['sandi']), 10)

    def test_galat_dilaporkan_dengan_nomor_baris_excel(self):
        _, galat = I.validasi([b(id='1', nama='A'), b(id='1', nama='B'), b(id='x y!', nama='C'),
                               b(id='3', nama=''), b(id='4', nama='D', sandi='pendek'), b(id='5', nama='E', peran='kepsek')])
        teks = ' | '.join(galat)
        self.assertEqual(len(galat), 5)
        for kata in ('baris 3: id "1" ganda', 'baris 4: id "x y!"', 'baris 5: nama', 'baris 6: kata sandi', 'baris 7: peran'):
            self.assertIn(kata, teks)

    def test_sql_memuat_email_ki_dan_tanda_kutip_aman(self):
        akun, _ = I.validasi([b(id='2324101', nama="D'Arc", kelas='XI RPL 1', sandi='rahasia123')])
        sql = I.buat_sql(akun)
        self.assertIn("'2324101@ki.humas.local'", sql)
        self.assertIn("'D''Arc'", sql)
        self.assertIn("insert into public.ki_profil (id, nama, peran, nomor_induk, kelas)", sql)
        self.assertNotIn('pkl.humas.local', sql)

    def test_csv_dibaca_dan_alias_kolom(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'a.csv')
            with open(p, 'w', encoding='utf-8') as f:
                f.write('NIS;Nama;Kata Sandi\n2324101;Ani;sandi1234\n;;\n')
            baris = I.baca_baris(p)
        self.assertEqual(len(baris), 1)
        self.assertEqual((baris[0]['id'], baris[0]['sandi']), ('2324101', 'sandi1234'))

    def test_templat_lolos_validasi(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 't.csv')
            I.tulis_templat(p)
            akun, galat = I.validasi(I.baca_baris(p))
        self.assertEqual(galat, [])
        self.assertEqual([a['peran'] for a in akun], ['siswa', 'siswa', 'guru'])


if __name__ == '__main__':
    unittest.main()
