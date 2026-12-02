import contextlib
import io
import os
import tempfile
import unittest

import impor_lembar_skema as S

KOLOM_MURID = ('buku_jurnal', 'tgl_ambil_jurnal', 'status_pkl', 'tgl_mulai_pkl', 'penyerahan_resmi',
               'tgl_penyerahan', 'mou', 'ba', 'bpjs', 'kendala', 'tindak_lanjut')


def murid(baris, nama, guru='Budi Santoso, S.Pd.', tempat='PT Contoh', kelas='XII RPL 1', **isi):
    d = {k: '' for k in KOLOM_MURID}
    d.update(baris=baris, nama=nama, kelas=kelas, guru=guru, tempat=tempat)
    d.update(isi)
    return d


def data(daftar, kejadian=()):
    return {'murid': daftar, 'kejadian': list(kejadian), 'tempat': {}, 'peringatan': []}


def kejadian(baris, nama, **isi):
    d = {'baris': baris, 'nama': nama, 'kelas': '', 'tanggal': '2026-11-30', 'kejadian': 'Sakit', 'tindakan': '',
         'butuh_bantuan': False, 'status': '', 'tanggapan_panitia': ''}
    d.update(isi)
    return d


def akhir_pernyataan(sql):
    bersih = '\n'.join(b for b in sql.splitlines() if not b.strip().startswith('--'))
    return [p.strip() for p in bersih.split(';') if p.strip()][-1]


class Uji(unittest.TestCase):
    def test_guru_jadi_akun_guru_dan_panitia_admin_nama_mirip_unik(self):
        d = data([murid(2, 'Ani'), murid(3, 'Bima', guru='Budi Santoso, M.Pd.')])
        skema, _, _ = S.ubah_lembar(d, '2026/2027', {'Panitia Satu': 'panitia.satu'})
        akun = {a['nama']: (a['peran'], a['nomor_induk']) for a in skema['akun']}
        self.assertEqual(akun['Budi Santoso, S.Pd.'], ('guru', 'budi.santoso'))
        self.assertEqual(akun['Budi Santoso, M.Pd.'], ('guru', 'budi.santoso2'))
        self.assertEqual(akun['Panitia Satu'], ('admin', 'panitia.satu'))
        self.assertEqual(skema['tahun_ajaran'], [{'nama': '2026/2027', 'mulai': '2026-07-01', 'selesai': '2027-06-30'}])
        self.assertEqual([(k['nama'], k['tingkat'], k['jurusan']) for k in skema['kelas']], [('XII RPL 1', 12, 'RPL')])
        self.assertEqual(len(skema['penempatan']), 2)

    def test_kolom_kontrol_diisi_hanya_bila_masih_kosong(self):
        d = data([murid(2, "D'Arc", mou='Belum', kendala='jauh')])
        sql = S.buat_sql_lembar(*S.ubah_lembar(d, '2026/2027', {}))
        self.assertIn("'D''Arc'", sql)
        self.assertIn('mou              = coalesce(x.mou, r.mou)', sql)
        self.assertIn('kendala          = coalesce(x.kendala, r.kendala)', sql)
        self.assertIn('@humas.local', sql)
        self.assertNotIn('pkl.humas.local', sql)
        self.assertTrue(akhir_pernyataan(sql).lower().startswith('select'), akhir_pernyataan(sql)[:60])

    def test_murid_tanpa_guru_diimpor_tanpa_penempatan_dan_dilaporkan(self):
        d = data([murid(2, 'Ani'), murid(3, 'Cici', guru='', tempat='', mou='Belum')])
        skema, kontrol, kej = S.ubah_lembar(d, '2026/2027', {})
        self.assertEqual([m['nama'] for m in skema['murid']], ['Ani', 'Cici'])
        self.assertEqual([p['nama'] for p in skema['penempatan']], ['Ani'])
        self.assertEqual([k['nama'] for k in kontrol['baris']], [])
        sql = S.buat_sql_lembar(skema, kontrol, kej)
        self.assertIn('baris 3', sql)
        self.assertIn('belum punya guru', sql)
        self.assertIn('kolom kontrol tidak tersimpan', sql)

    def test_kejadian_tidak_digandakan(self):
        d = data([murid(2, 'Ani')], [kejadian(2, 'Ani', butuh_bantuan=True)])
        sql = S.buat_sql_lembar(*S.ubah_lembar(d, '2026/2027', {}))
        self.assertIn('insert into public.pkl_kejadian', sql)
        self.assertIn('not exists (select 1 from public.pkl_kejadian', sql)
        self.assertIn("'XII RPL 1'", sql.split('insert into _t_kejadian values')[1].split(';')[0])

    def test_kolom_insert_dan_update_ada_di_skema(self):
        akar = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
        with open(os.path.join(akar, '03-pkl.sql'), encoding='utf-8') as f:
            skema = f.read()
        for k in KOLOM_MURID + ('tanggapan_panitia', 'butuh_bantuan', 'penempatan_id', 'jam_kerja'):
            self.assertIn(k, skema, k)

    def test_validasi_tanpa_guru_jadi_peringatan_tanpa_tempat_tetap_galat(self):
        galat, peringatan = S.validasi(data([murid(2, 'Cici', guru='', tempat=''), murid(3, 'Dodi', tempat='')]))
        self.assertEqual(len(galat), 1)
        self.assertIn('baris 3', galat[0])
        self.assertTrue(any('baris 2' in p for p in peringatan))

    def test_validasi_menolak_yang_akan_menggagalkan_sql(self):
        d = data([murid(2, 'Ani', kendala='x' * 2001)], [kejadian(5, 'Ani', tanggal='2999-01-01')])
        galat, _ = S.validasi(d)
        self.assertTrue(any('baris 2' in g and '2000' in g for g in galat), galat)
        self.assertTrue(any('kejadian baris 5' in g and 'masa depan' in g for g in galat), galat)

    def _lembar(self, folder, baris):
        import openpyxl
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.append(['Kelas', 'Nama Murid', 'Tempat PKL', 'Guru Pembimbing', 'MoU'])
        for b in baris:
            ws.append(b)
        p = os.path.join(folder, 'lembar.xlsx')
        wb.save(p)
        return p

    def test_main_menulis_berkas_atau_tidak_sama_sekali(self):
        with tempfile.TemporaryDirectory() as d:
            keluar = os.path.join(d, 'hasil')
            buruk = self._lembar(d, [['XII RPL 1', 'Ani', 'PT A', 'Budi', 'salah']])
            with contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(S.main([buruk, '--tahun', '2026/2027', '--keluar', keluar]), 1)
            self.assertFalse(os.path.exists(keluar))
            baik = self._lembar(d, [['XII RPL 1', 'Ani', 'PT A', 'Budi', 'Belum']])
            with contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(S.main([baik, '--tahun', '2026/2028', '--keluar', keluar]), 1)
                self.assertEqual(S.main([baik, '--tahun', '2026/2027', '--keluar', keluar]), 0)
            self.assertEqual(sorted(os.listdir(keluar)), ['daftar-sandi.csv', 'impor-lembar-skema.sql'])


if __name__ == '__main__':
    unittest.main()
