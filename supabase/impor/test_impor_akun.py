"""Uji impor massal PKL (pembimbing = akun, siswa = data). Jalankan: python -m unittest discover -s supabase/impor"""
import csv
import datetime
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(__file__))
import impor_akun as I  # noqa: E402


def siswa(**kw):
    dasar = dict(peran='siswa', username='', nis='2324101', nama='Budi', kelas='XII RPL 1', prodi='RPL',
                 pembimbing='nip-1', sandi='', tempat_nama='PT Maju', tempat_alamat='Jl. Maju 1',
                 tempat_kontak='0274-1', tempat_pendamping='Pak Ali', periode_mulai='2026-07-01',
                 periode_selesai='2026-12-31')
    dasar.update(kw)
    return dasar


def pembimbing(**kw):
    dasar = dict(peran='pembimbing', username='NIP 1', nis='', nama='Pak Guru', kelas='', prodi='RPL', pembimbing='',
                 sandi='', tempat_nama='', tempat_alamat='', tempat_kontak='', tempat_pendamping='',
                 periode_mulai='', periode_selesai='')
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
    def test_siswa_sah_tanpa_sandi(self):
        akun, galat, _ = I.validasi([siswa()])
        self.assertEqual(galat, [])
        self.assertEqual(akun[0]['id'], '2324101')
        self.assertEqual(akun[0]['sandi'], '')
        self.assertEqual(akun[0]['pembimbing'], 'nip-1')
        self.assertEqual(akun[0]['tempat_nama'], 'PT Maju')

    def test_pembimbing_dibuatkan_sandi_acak(self):
        akun, galat, _ = I.validasi([pembimbing()])
        self.assertEqual(galat, [])
        self.assertEqual(akun[0]['id'], 'nip-1')
        self.assertGreaterEqual(len(akun[0]['sandi']), 10)
        self.assertTrue(akun[0]['sandi_dibuat'])

    def test_pembimbing_wajib_punya_username(self):
        _, galat, _ = I.validasi([pembimbing(username='')])
        self.assertEqual(len(galat), 1)
        self.assertIn('username', galat[0])

    def test_siswa_wajib_punya_nis(self):
        _, galat, _ = I.validasi([siswa(nis='')])
        self.assertEqual(len(galat), 1)
        self.assertIn('NIS', galat[0])

    def test_nis_siswa_tidak_dipakai_untuk_login(self):
        akun, _, _ = I.validasi([pembimbing(), siswa(nis='NIP 1')])
        sql = I.buat_sql(akun)
        self.assertEqual(sql.count('@pkl.humas.local'), 1)

    def test_sandi_siswa_diabaikan(self):
        akun, _, _ = I.validasi([siswa(sandi='RahasiaBanget1')])
        self.assertEqual(akun[0]['sandi'], '')

    def test_siswa_wajib_punya_pembimbing(self):
        _, galat, _ = I.validasi([siswa(pembimbing='')])
        self.assertEqual(len(galat), 1)
        self.assertIn('baris 2', galat[0])
        self.assertIn('pembimbing', galat[0])

    def test_angka_excel_float_menjadi_teks_bersih(self):
        akun, galat, _ = I.validasi([siswa(nis=2324101.0)])
        self.assertEqual(galat, [])
        self.assertEqual(akun[0]['id'], '2324101')

    def test_peran_tidak_sah(self):
        _, galat, _ = I.validasi([siswa(peran='admin')])
        self.assertEqual(len(galat), 1)

    def test_nomor_ganda_ditolak(self):
        _, galat, _ = I.validasi([siswa(), siswa(nama='Ani')])
        self.assertTrue(any('ganda' in g for g in galat))
        _, galat, _ = I.validasi([pembimbing(), pembimbing(nama='Lain')])
        self.assertTrue(any('ganda' in g for g in galat))

    def test_nama_dan_nomor_wajib(self):
        _, galat, _ = I.validasi([siswa(nama=''), siswa(nis='')])
        self.assertEqual(len(galat), 2)

    def test_prodi_tidak_dikenal(self):
        _, galat, _ = I.validasi([siswa(prodi='XYZ')])
        self.assertEqual(len(galat), 1)

    def test_sandi_pembimbing_terlalu_pendek(self):
        _, galat, _ = I.validasi([pembimbing(sandi='abc')])
        self.assertEqual(len(galat), 1)

    def test_pembimbing_di_luar_file_hanya_peringatan(self):
        akun, galat, peringatan = I.validasi([siswa(pembimbing='pem-x')])
        self.assertEqual(galat, [])
        self.assertEqual(len(peringatan), 1)

    def test_pembimbing_di_dalam_file_tanpa_peringatan(self):
        _, galat, peringatan = I.validasi([pembimbing(), siswa()])
        self.assertEqual(galat, [])
        self.assertEqual(peringatan, [])

    def test_periode_selesai_sebelum_mulai(self):
        _, galat, _ = I.validasi([siswa(periode_mulai='2026-12-31', periode_selesai='2026-07-01')])
        self.assertEqual(len(galat), 1)
        self.assertIn('baris 2', galat[0])

    def test_periode_format_salah(self):
        _, galat, _ = I.validasi([siswa(periode_mulai='02/03/2026')])
        self.assertEqual(len(galat), 1)
        self.assertIn('YYYY-MM-DD', galat[0])

    def test_periode_boleh_kosong(self):
        akun, galat, _ = I.validasi([siswa(periode_mulai='', periode_selesai='')])
        self.assertEqual(galat, [])
        self.assertEqual(akun[0]['periode_mulai'], '')

    def test_pembimbing_mengabaikan_isian_siswa(self):
        akun, _, _ = I.validasi([pembimbing(pembimbing='x', tempat_nama='y', periode_mulai='2026-01-01')])
        self.assertEqual(akun[0]['pembimbing'], '')
        self.assertEqual(akun[0]['tempat_nama'], '')
        self.assertEqual(akun[0]['periode_mulai'], '')


class BuatSql(unittest.TestCase):
    def test_apostrof_dan_injeksi_di_nama_dan_tempat_aman(self):
        akun, _, _ = I.validasi([siswa(nama="Dewi O'Brien'); drop table siswa;--", tempat_nama="Toko Pak Ali's")])
        sql = I.buat_sql(akun)
        self.assertIn("O''Brien''); drop table siswa;--", sql)
        self.assertIn("Toko Pak Ali''s", sql)

    def test_pembimbing_menjadi_akun_dengan_sandi(self):
        akun, _, _ = I.validasi([pembimbing(sandi='SandiBagus123')])
        sql = I.buat_sql(akun)
        self.assertIn("'nip-1@pkl.humas.local'", sql)
        self.assertIn('SandiBagus123', sql)
        self.assertIn('auth.users', sql)

    def test_siswa_menjadi_data_tanpa_akun(self):
        akun, _, _ = I.validasi([pembimbing(), siswa()])
        sql = I.buat_sql(akun)
        self.assertIn('public.siswa', sql)
        self.assertIn('on conflict (nis) do nothing', sql)
        self.assertIn('PEMBIMBING TIDAK DITEMUKAN', sql)
        self.assertNotIn("'2324101@pkl.humas.local'", sql)

    def test_baris_siswa_memuat_tempat_dan_periode(self):
        akun, _, _ = I.validasi([siswa()])
        sql = I.buat_sql(akun)
        for teks in ("'PT Maju'", "'Jl. Maju 1'", "'2026-07-01'", "'2026-12-31'", "'XII RPL 1'"):
            self.assertIn(teks, sql)


class Baca(unittest.TestCase):
    def test_csv_titik_koma_gaya_excel_indonesia(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'a.csv')
            with open(p, 'w', encoding='utf-8-sig', newline='') as f:
                f.write('Peran;Username;NIS;Nama;Prodi;Pembimbing;Sandi\r\nsiswa;;2324101;Budi;RPL;nip-1;\r\n')
            hasil = I.baca_baris(p)
        self.assertEqual(hasil[0]['nis'], '2324101')
        self.assertEqual(hasil[0]['pembimbing'], 'nip-1')

    def test_xlsx_dengan_tanggal_excel(self):
        import openpyxl
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'a.xlsx')
            wb = openpyxl.Workbook()
            ws = wb.active
            ws.append(I.KOLOM)
            baris = {k: None for k in I.KOLOM}
            baris.update(peran='siswa', nis=2324101, nama='Budi', pembimbing='nip-1',
                         periode_mulai=datetime.datetime(2026, 7, 1), periode_selesai=datetime.date(2026, 12, 31))
            ws.append([baris[k] for k in I.KOLOM])
            ws.append([None] * len(I.KOLOM))
            wb.save(p)
            hasil = I.baca_baris(p)
        self.assertEqual(len(hasil), 1)
        self.assertEqual(hasil[0]['periode_mulai'], '2026-07-01')
        self.assertEqual(hasil[0]['periode_selesai'], '2026-12-31')

    def test_kolom_wajib_hilang(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'a.csv')
            with open(p, 'w', encoding='utf-8', newline='') as f:
                f.write('peran,nama\nsiswa,Budi\n')
            with self.assertRaises(ValueError):
                I.baca_baris(p)


class Main(unittest.TestCase):
    def _tulis(self, d, isi):
        p = os.path.join(d, 'a.csv')
        with open(p, 'w', encoding='utf-8', newline='') as f:
            f.write(isi)
        return p

    def test_galat_tidak_menulis_berkas(self):
        with tempfile.TemporaryDirectory() as d:
            p = self._tulis(d, 'peran,username,nis,nama,prodi,pembimbing,sandi\nguru,,1,A,,,\n')
            keluar = os.path.join(d, 'hasil')
            self.assertEqual(I.main([p, '--keluar', keluar]), 1)
            self.assertFalse(os.path.exists(os.path.join(keluar, 'impor-akun.sql')))

    def test_sukses_daftar_sandi_hanya_pembimbing(self):
        with tempfile.TemporaryDirectory() as d:
            p = self._tulis(d, 'peran,username,nis,nama,prodi,pembimbing,sandi\n'
                               'pembimbing,nip-1,,Pak Guru,RPL,,\n'
                               'siswa,,2324101,Budi,RPL,nip-1,\n')
            keluar = os.path.join(d, 'hasil')
            self.assertEqual(I.main([p, '--keluar', keluar]), 0)
            self.assertTrue(os.path.exists(os.path.join(keluar, 'impor-akun.sql')))
            with open(os.path.join(keluar, 'daftar-sandi.csv'), encoding='utf-8-sig') as f:
                baris_csv = list(csv.DictReader(f))
        self.assertEqual(len(baris_csv), 1)
        self.assertEqual(baris_csv[0]['id_masuk'], 'nip-1')
        self.assertGreaterEqual(len(baris_csv[0]['sandi']), 10)


if __name__ == '__main__':
    unittest.main()
