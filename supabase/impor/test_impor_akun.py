"""Uji impor massal akun PKL. Jalankan: python -m unittest discover -s supabase/impor"""
import csv
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(__file__))
import impor_akun as I  # noqa: E402


def baris(**kw):
    dasar = dict(peran='siswa', nomor_induk='2324101', nama='Budi', prodi='RPL', pembimbing='', sandi='')
    dasar.update(kw)
    return dasar


class NormalisasiId(unittest.TestCase):
    def test_pangkas_huruf_kecil_spasi_jadi_strip(self):
        self.assertEqual(I.normalisasi_id(' 2324101 '), '2324101')
        self.assertEqual(I.normalisasi_id('NIP Ab'), 'nip-ab')

    def test_kosong_ditolak(self):
        with self.assertRaises(ValueError):
            I.normalisasi_id('   ')


class Validasi(unittest.TestCase):
    def test_baris_sah_lolos_dan_sandi_kosong_dibuatkan(self):
        akun, galat, _ = I.validasi([baris()])
        self.assertEqual(galat, [])
        self.assertEqual(akun[0]['id'], '2324101')
        self.assertEqual(akun[0]['peran'], 'siswa')
        self.assertGreaterEqual(len(akun[0]['sandi']), 10)

    def test_angka_excel_float_menjadi_teks_bersih(self):
        akun, galat, _ = I.validasi([baris(nomor_induk=2324101.0)])
        self.assertEqual(galat, [])
        self.assertEqual(akun[0]['id'], '2324101')

    def test_peran_tidak_sah(self):
        _, galat, _ = I.validasi([baris(peran='admin')])
        self.assertEqual(len(galat), 1)
        self.assertIn('baris 2', galat[0])

    def test_nomor_ganda_ditolak(self):
        _, galat, _ = I.validasi([baris(), baris(nama='Ani')])
        self.assertTrue(any('ganda' in g for g in galat))

    def test_nama_dan_nomor_wajib(self):
        _, galat, _ = I.validasi([baris(nama=''), baris(nomor_induk='')])
        self.assertEqual(len(galat), 2)

    def test_prodi_tidak_dikenal(self):
        _, galat, _ = I.validasi([baris(prodi='XYZ')])
        self.assertEqual(len(galat), 1)

    def test_sandi_terlalu_pendek(self):
        _, galat, _ = I.validasi([baris(sandi='abc')])
        self.assertEqual(len(galat), 1)

    def test_pembimbing_di_luar_file_hanya_peringatan(self):
        akun, galat, peringatan = I.validasi([baris(pembimbing='pem-x')])
        self.assertEqual(galat, [])
        self.assertEqual(len(peringatan), 1)
        self.assertEqual(akun[0]['pembimbing'], 'pem-x')

    def test_pembimbing_tidak_punya_pembimbing(self):
        akun, _, _ = I.validasi([baris(peran='pembimbing', nomor_induk='nip1', pembimbing='nip2')])
        self.assertEqual(akun[0]['pembimbing'], '')


class BuatSql(unittest.TestCase):
    def test_apostrof_di_nama_di_lolos_dengan_aman(self):
        akun, _, _ = I.validasi([baris(nama="Dewi O'Brien'); drop table profil;--")])
        sql = I.buat_sql(akun)
        self.assertIn("O''Brien''); drop table profil;--", sql)

    def test_isi_penting(self):
        akun, _, _ = I.validasi([
            baris(peran='pembimbing', nomor_induk='NIP 1', nama='Pak Guru'),
            baris(pembimbing='nip-1', sandi='SandiBagus123'),
        ])
        sql = I.buat_sql(akun)
        self.assertIn("'nip-1@pkl.humas.local'", sql)
        self.assertIn("'2324101@pkl.humas.local'", sql)
        self.assertIn('SandiBagus123', sql)
        self.assertIn('bimbingan', sql)
        self.assertIn('on conflict', sql)


class Baca(unittest.TestCase):
    def test_csv_titik_koma_gaya_excel_indonesia(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'a.csv')
            with open(p, 'w', encoding='utf-8-sig', newline='') as f:
                f.write('Peran;Nomor Induk;Nama;Prodi;Pembimbing;Sandi\r\nsiswa;2324101;Budi;RPL;nip-1;\r\n')
            hasil = I.baca_baris(p)
        self.assertEqual(hasil[0]['nomor_induk'], '2324101')
        self.assertEqual(hasil[0]['pembimbing'], 'nip-1')

    def test_xlsx(self):
        import openpyxl
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'a.xlsx')
            wb = openpyxl.Workbook()
            ws = wb.active
            ws.append(['peran', 'nomor_induk', 'nama', 'prodi', 'pembimbing', 'sandi'])
            ws.append(['siswa', 2324101, 'Budi', 'RPL', None, None])
            ws.append([None, None, None, None, None, None])
            wb.save(p)
            hasil = I.baca_baris(p)
        self.assertEqual(len(hasil), 1)
        self.assertEqual(hasil[0]['nama'], 'Budi')

    def test_kolom_wajib_hilang(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'a.csv')
            with open(p, 'w', encoding='utf-8', newline='') as f:
                f.write('peran,nama\nsiswa,Budi\n')
            with self.assertRaises(ValueError):
                I.baca_baris(p)


class Main(unittest.TestCase):
    def test_galat_tidak_menulis_berkas(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'a.csv')
            with open(p, 'w', encoding='utf-8', newline='') as f:
                f.write('peran,nomor_induk,nama,prodi,pembimbing,sandi\nguru,1,A,,,\n')
            keluar = os.path.join(d, 'hasil')
            kode = I.main([p, '--keluar', keluar])
            self.assertEqual(kode, 1)
            self.assertFalse(os.path.exists(os.path.join(keluar, 'impor-akun.sql')))

    def test_sukses_menulis_sql_dan_daftar_sandi(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'a.csv')
            with open(p, 'w', encoding='utf-8', newline='') as f:
                f.write('peran,nomor_induk,nama,prodi,pembimbing,sandi\nsiswa,2324101,Budi,RPL,,\n')
            keluar = os.path.join(d, 'hasil')
            kode = I.main([p, '--keluar', keluar])
            self.assertEqual(kode, 0)
            self.assertTrue(os.path.exists(os.path.join(keluar, 'impor-akun.sql')))
            with open(os.path.join(keluar, 'daftar-sandi.csv'), encoding='utf-8-sig') as f:
                baris_csv = list(csv.DictReader(f))
            self.assertEqual(baris_csv[0]['id_masuk'], '2324101')
            self.assertGreaterEqual(len(baris_csv[0]['sandi']), 10)


if __name__ == '__main__':
    unittest.main()
