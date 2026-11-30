"""Uji impor awal dari lembar kontrol. Data REKAAN (bukan data asli).
Jalankan: python -m unittest discover -s supabase/impor"""
import datetime
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(__file__))
import impor_lembar as L  # noqa: E402

KEPALA = ['No', 'Kelas', 'Nama Murid', 'Tempat PKL', 'Guru Pembimbing', 'Buku Jurnal', 'Tgl Ambil Jurnal',
          'Status PKL', 'Tgl Mulai PKL', 'Penyerahan Resmi', 'Tgl Penyerahan', 'MoU', 'BA', 'BPJS',
          'Kendala / Catatan', 'Tindak Lanjut']
KEPALA_KEJADIAN = ['Tanggal', 'Nama Murid', 'Kelas', 'Kejadian', 'Tindakan', 'Butuh Bantuan', 'Status',
                   'Tanggapan Panitia']


def murid(**kw):
    d = {'No': 1, 'Kelas': 'XII RPL 1', 'Nama Murid': 'Murid Satu', 'Tempat PKL': 'PT Maju',
         'Guru Pembimbing': 'Siti Suryani, S.S.', 'Buku Jurnal': 'Sudah', 'Tgl Ambil Jurnal': '23/11/2026',
         'Status PKL': 'Sudah mulai PKL', 'Tgl Mulai PKL': '24/11/2026', 'Penyerahan Resmi': 'Sudah',
         'Tgl Penyerahan': '', 'MoU': 'Belum', 'BA': 'Belum', 'BPJS': 'Terdaftar',
         'Kendala / Catatan': '', 'Tindak Lanjut': ''}
    d.update(kw)
    return [d[k] for k in KEPALA]


def buat_xlsx(baris, kejadian=None):
    import openpyxl
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = 'Kontrol'
    ws.append(['Lembar kontrol PKL (judul rekaan)'])
    ws.append([])
    ws.append(KEPALA)
    for b in baris:
        ws.append(b)
    if kejadian is not None:
        k = wb.create_sheet('Log Kejadian')
        k.append(KEPALA_KEJADIAN)
        for b in kejadian:
            k.append(b)
    d = tempfile.mkdtemp()
    p = os.path.join(d, 'lembar.xlsx')
    wb.save(p)
    return p


class UsernameGuru(unittest.TestCase):
    def test_gelar_dibuang_satu_kata(self):
        self.assertEqual(L.username_guru('Andriyana, S.Pd., M.M.', set()), 'andriyana')

    def test_dua_kata_pertama_dengan_titik(self):
        self.assertEqual(L.username_guru('Siti Suryani, S.S.', set()), 'siti.suryani')

    def test_apostrof_dibuang(self):
        self.assertEqual(L.username_guru("Anis'Syah Mahdarani, S.Kom.", set()), 'anissyah.mahdarani')

    def test_bentrok_diberi_angka_dan_dicatat(self):
        terpakai = set()
        a = L.username_guru('Fajar Bagus', terpakai)
        b = L.username_guru('Fajar Bagus Lain', terpakai)
        self.assertNotEqual(a, b)
        self.assertEqual({a, b}, terpakai)

    def test_nama_kosong_ditolak(self):
        with self.assertRaises(ValueError):
            L.username_guru(' , S.Pd.', set())


class ProdiDariKelas(unittest.TestCase):
    def test_prodi(self):
        self.assertEqual(L.prodi_dari_kelas('XII TSM 2'), 'TSM')
        self.assertEqual(L.prodi_dari_kelas('XII RPL'), 'RPL')
        self.assertEqual(L.prodi_dari_kelas('xii dkv 1'), 'DKV')

    def test_tak_dikenal(self):
        self.assertEqual(L.prodi_dari_kelas('XII IPA 1'), '')


class BacaLembar(unittest.TestCase):
    def test_pemetaan_kolom_tanggal_dan_spasi(self):
        p = buat_xlsx([
            murid(**{'Nama Murid': '  Murid   Satu ', 'Tempat PKL': ' PT  Maju ',
                     'Tgl Ambil Jurnal': datetime.datetime(2026, 11, 23)}),
            [None] * len(KEPALA),
        ])
        d = L.baca_lembar(p)
        self.assertEqual(len(d['murid']), 1)
        m = d['murid'][0]
        self.assertEqual(m['nama'], 'Murid Satu')
        self.assertEqual(m['tempat'], 'PT Maju')
        self.assertEqual(m['guru'], 'Siti Suryani, S.S.')
        self.assertEqual(m['tgl_ambil_jurnal'], '2026-11-23')
        self.assertEqual(m['tgl_mulai_pkl'], '2026-11-24')
        self.assertEqual(m['status_pkl'], 'Sudah mulai PKL')
        self.assertEqual(m['baris'], 4)
        self.assertEqual(d['kejadian'], [])

    def test_sel_kosong_jadi_teks_kosong(self):
        p = buat_xlsx([murid(**{'Tgl Penyerahan': None, 'Kendala / Catatan': None})])
        m = L.baca_lembar(p)['murid'][0]
        self.assertEqual(m['tgl_penyerahan'], '')
        self.assertEqual(m['kendala'], '')

    def test_kejadian_dibaca(self):
        p = buat_xlsx([murid()], kejadian=[
            ['25/11/2026', 'Murid Satu', 'XII RPL 1', 'Sakit', 'Dihubungi orang tua', 'Ya', 'Proses', ''],
        ])
        k = L.baca_lembar(p)['kejadian']
        self.assertEqual(len(k), 1)
        self.assertEqual(k[0]['tanggal'], '2026-11-25')
        self.assertEqual(k[0]['nama'], 'Murid Satu')
        self.assertTrue(k[0]['butuh_bantuan'])
        self.assertEqual(k[0]['status'], 'Proses')


class ValidasiLembar(unittest.TestCase):
    def _data(self, *baris):
        return L.baca_lembar(buat_xlsx(list(baris)))

    def test_sah(self):
        galat, _ = L.validasi_lembar(self._data(murid()))
        self.assertEqual(galat, [])

    def test_nilai_di_luar_opsi_menyebut_nomor_baris(self):
        galat, _ = L.validasi_lembar(self._data(murid(), murid(**{'Nama Murid': 'Dua', 'Status PKL': 'Sdh mulai',
                                                                  'MoU': 'blm', 'BPJS': 'x', 'Buku Jurnal': 'ya'})))
        teks = '\n'.join(galat)
        for kolom in ('status_pkl', 'mou', 'bpjs', 'buku_jurnal'):
            self.assertIn(kolom, teks)
        self.assertTrue(all('baris 5' in g for g in galat))

    def test_murid_ganda_nama_dan_kelas(self):
        galat, _ = L.validasi_lembar(self._data(murid(), murid()))
        self.assertEqual(len(galat), 1)
        self.assertIn('ganda', galat[0])
        self.assertIn('baris 5', galat[0])

    def test_nama_sama_kelas_beda_boleh(self):
        galat, _ = L.validasi_lembar(self._data(murid(), murid(Kelas='XII TKR 1')))
        self.assertEqual(galat, [])

    def test_tanpa_guru_atau_tempat(self):
        galat, _ = L.validasi_lembar(self._data(murid(**{'Guru Pembimbing': ''}),
                                                murid(**{'Nama Murid': 'D', 'Tempat PKL': ''})))
        self.assertTrue(any('baris 4' in g and 'guru' in g for g in galat))
        self.assertTrue(any('baris 5' in g and 'tempat' in g for g in galat))

    def test_kelas_tak_dikenal(self):
        galat, _ = L.validasi_lembar(self._data(murid(Kelas='XII IPA 1')))
        self.assertTrue(any('baris 4' in g and 'kelas' in g for g in galat))

    def test_tanggal_rusak(self):
        galat, _ = L.validasi_lembar(self._data(murid(**{'Tgl Mulai PKL': '31/02/2026'})))
        self.assertTrue(any('baris 4' in g and 'tgl_mulai_pkl' in g for g in galat))

    def test_kejadian_untuk_murid_tak_dikenal(self):
        data = L.baca_lembar(buat_xlsx([murid()], kejadian=[
            ['25/11/2026', 'Hantu', 'XII RPL 1', 'X', '', 'Tidak', 'Proses', '']]))
        galat, _ = L.validasi_lembar(data)
        self.assertTrue(any('kejadian' in g and 'Hantu' not in g for g in galat))


class BuatAkun(unittest.TestCase):
    def test_guru_dan_panitia(self):
        akun = L.buat_akun(['Siti Suryani, S.S.', 'Andriyana, S.Pd.'], {'Ibu Humas': 'ibu.humas'})
        peran = {a['nama']: a['peran'] for a in akun}
        self.assertEqual(peran['Siti Suryani, S.S.'], 'pembimbing')
        self.assertEqual(peran['Ibu Humas'], 'admin')
        self.assertEqual({a['username'] for a in akun}, {'siti.suryani', 'andriyana', 'ibu.humas'})
        self.assertTrue(all(len(a['sandi']) >= 10 for a in akun))
        self.assertEqual(len({a['sandi'] for a in akun}), 3)

    def test_username_panitia_tak_boleh_bentrok_dengan_guru(self):
        akun = L.buat_akun(['Siti Suryani'], {'Siti Lain': 'siti.suryani'})
        self.assertEqual(len({a['username'] for a in akun}), len(akun))


class BuatSql(unittest.TestCase):
    def _sql(self, baris, kejadian=None, panitia=None):
        data = L.baca_lembar(buat_xlsx(baris, kejadian))
        akun = L.buat_akun(sorted({m['guru'] for m in data['murid']}), panitia or {'Ibu Humas': 'ibu.humas'})
        return L.buat_sql(data, akun), akun

    def test_isi_dan_aman_diulang(self):
        sql, _ = self._sql([murid()], kejadian=[
            ['25/11/2026', 'Murid Satu', 'XII RPL 1', 'Sakit', '', 'Ya', 'Proses', '']])
        for s in ('insert into public.tempat_pkl', 'insert into public.siswa', 'auth.users',
                  'public.log_kejadian', 'on conflict', "'admin'"):
            self.assertIn(s, sql)
        self.assertIn('not exists', sql)

    def test_apostrof_di_escape(self):
        sql, _ = self._sql([murid(**{'Tempat PKL': "CV Anis' Jaya",
                                     'Guru Pembimbing': "Anis'Syah Mahdarani, S.Kom."})])
        self.assertIn("CV Anis'' Jaya", sql)
        self.assertNotIn("CV Anis' Jaya", sql)

    def test_nama_murid_tidak_ada_di_komentar(self):
        sql, _ = self._sql([murid(**{'Nama Murid': 'Rahasia Besar'})])
        for baris in sql.splitlines():
            if baris.lstrip().startswith('--'):
                self.assertNotIn('Rahasia', baris)

    def test_tanpa_akun_murid(self):
        sql, akun = self._sql([murid()])
        self.assertEqual({a['peran'] for a in akun}, {'pembimbing', 'admin'})
        self.assertNotIn('murid.satu@', sql)

    def test_urutan_tempat_akun_murid_kejadian(self):
        sql, _ = self._sql([murid()], kejadian=[
            ['25/11/2026', 'Murid Satu', 'XII RPL 1', 'Sakit', '', 'Tidak', 'Proses', '']])
        i = [sql.index(s) for s in ('insert into public.tempat_pkl', 'insert into auth.users',
                                    'insert into public.siswa', 'insert into public.log_kejadian')]
        self.assertEqual(i, sorted(i))


if __name__ == '__main__':
    unittest.main()
