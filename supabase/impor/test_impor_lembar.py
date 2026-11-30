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


# ---------------------------------------------------------------- format MASTER penempatan
KEPALA_DS = ['NO', 'NAMA', 'KELAS', 'NISN', 'KONTAK PERSON', 'Nama DU/DI', 'Narahubung DU/DI', 'Jabatan',
             'Kontak Narahubung DU/DI', 'Alamat', 'STATUS']
KEPALA_PP = ['No', 'Nama Guru Pembimbing', 'Mapel', 'Domisili/Alamat Rumah', 'JP Kelas XII',
             'Alokasi Siswa Bimbingan', 'Nama Siswa', 'Nama DU/DI', 'Kelas']


def ds(nama, kelas='XII RPL', tempat='PT Maju', narahubung='Bu Ani', jabatan='HRD', kontak='0811', alamat='Jl. A 1',
       status=None):
    return [1, nama, kelas, None, None, tempat, narahubung, jabatan, kontak, alamat, status]


def pp(guru, siswa, tempat='PT Maju'):
    return [None, guru, None, None, None, None, siswa, tempat, None]


def buat_master(murid_rows, pp_rows):
    import openpyxl
    wb = openpyxl.Workbook()
    info = wb.active
    info.title = 'INFORMASI'
    info.append([None, 'Total Siswa :', '2'])
    a = wb.create_sheet('DATA SISWA')
    a.append(KEPALA_DS)
    for r in murid_rows:
        a.append(r)
    b = wb.create_sheet('PEMBAGIAN PEMBIMBING')
    b.append(KEPALA_PP)
    for r in pp_rows:
        b.append(r)
    d = tempfile.mkdtemp()
    p = os.path.join(d, 'master.xlsx')
    wb.save(p)
    return p


class BacaMaster(unittest.TestCase):
    def _baca(self, murid_rows, pp_rows):
        return L.baca_lembar(buat_master(murid_rows, pp_rows))

    def test_murid_guru_tempat_dan_kontak(self):
        d = self._baca(
            [ds('MURID SATU '), ds('Murid Dua', tempat='CV Jaya')],
            [pp('Siti Suryani,S.S', 'Murid Satu'), ['', 'Jumlah DU/DI: 1', None, None, None, None, None, None, None],
             pp(None, 'MURID DUA', 'CV Jaya'), [None, None, None, None, None, None, '116', None, None]])
        self.assertEqual([m['nama'] for m in d['murid']], ['MURID SATU', 'Murid Dua'])
        self.assertEqual([m['guru'] for m in d['murid']], ['Siti Suryani,S.S', 'Siti Suryani,S.S'])
        self.assertEqual(d['murid'][0]['baris'], 2)
        self.assertEqual(d['murid'][0]['status_pkl'], '')
        t = d['tempat']['PT Maju']
        self.assertEqual((t['alamat'], t['kontak'], t['pendamping']), ('Jl. A 1', '0811', 'Bu Ani (HRD)'))
        self.assertEqual(d['kejadian'], [])

    def test_status_catatan_liar_tidak_jadi_status_pkl(self):
        d = self._baca([ds('Murid Satu', status='baru 1 orang')], [pp('Guru A', 'Murid Satu')])
        self.assertEqual(d['murid'][0]['status_pkl'], '')
        self.assertEqual(L.validasi_lembar(d)[0], [])

    def test_salah_ketik_dicocokkan_dengan_peringatan_tanpa_nama(self):
        d = self._baca([ds('Levynand Frilian')], [pp('Guru A', 'Levynanda Frilian')])
        self.assertEqual(d['murid'][0]['guru'], 'Guru A')
        self.assertTrue(any('baris 2' in w for w in d['peringatan']))
        self.assertFalse(any('Levynand' in w for w in d['peringatan']))

    def test_murid_tanpa_guru_jadi_galat_bernomor_baris(self):
        d = self._baca([ds('Murid Satu'), ds('Murid Dua')], [pp('Guru A', 'Murid Satu')])
        galat, _ = L.validasi_lembar(d)
        self.assertEqual(len(galat), 1)
        self.assertIn('baris 3', galat[0])
        self.assertIn('guru', galat[0])

    def test_buang_tanpa_guru(self):
        d = self._baca([ds('Murid Satu'), ds('Murid Dua')], [pp('Guru A', 'Murid Satu')])
        baru, dilewati = L.buang_tanpa_guru(d)
        self.assertEqual([m['nama'] for m in baru['murid']], ['Murid Satu'])
        self.assertEqual(dilewati, [3])
        self.assertEqual(L.validasi_lembar(baru)[0], [])

    def test_tempat_ganda_digabung_dengan_peringatan(self):
        d = self._baca(
            [ds('A', tempat='PT X', kontak='', alamat='Jl. 1'), ds('B', tempat='PT X', kontak='0822', alamat='Jl. 2')],
            [pp('Guru A', 'A', 'PT X'), pp(None, 'B', 'PT X')])
        t = d['tempat']['PT X']
        self.assertEqual(t['kontak'], '0822')
        self.assertEqual(t['alamat'], 'Jl. 1')
        self.assertTrue(any('PT X' in w and 'berbeda' in w for w in d['peringatan']))

    def test_peringatan_tempat_berbeda_hanya_sekali(self):
        d = self._baca(
            [ds(n, tempat='PT X', alamat=a) for n, a in (('A', 'Jl. 1'), ('B', 'Jl. 2'), ('C', 'Jl. 3'))],
            [pp('Guru A', 'A', 'PT X'), pp(None, 'B', 'PT X'), pp(None, 'C', 'PT X')])
        self.assertEqual(sum('PT X' in w for w in d['peringatan']), 1)

    def test_pp_tak_dikenal_diabaikan_dengan_peringatan(self):
        d = self._baca([ds('Murid Satu')], [pp('Guru A', 'Murid Satu'), pp(None, 'Orang Asing')])
        self.assertEqual(len(d['murid']), 1)
        self.assertEqual(len(d['peringatan']), 1)
        self.assertNotIn('Orang Asing', d['peringatan'][0])

    def test_sql_memuat_alamat_kontak_pendamping(self):
        d = self._baca([ds('Murid Satu')], [pp('Guru A', 'Murid Satu')])
        akun = L.buat_akun(['Guru A'], {})
        sql = L.buat_sql(d, akun)
        self.assertIn("'Jl. A 1'", sql)
        self.assertIn("'0811'", sql)
        self.assertIn("'Bu Ani (HRD)'", sql)
        self.assertIn('insert into public.tempat_pkl (nama, alamat, kontak, pendamping)', sql)


# ---------------------------------------------------------------- format lembar ASLI (judul berpenanda)
KEPALA_ASLI = ['No', 'Kelas', 'Nama Murid', 'Tempat PKL', 'Guru Pembimbing', 'Buku Jurnal ▼', 'Tgl Ambil Jurnal',
               'Status PKL ▼', 'Tgl Mulai PKL', 'Penyerahan Resmi ▼', 'Tgl Penyerahan', 'MoU ▼', 'BA ▼',
               'BPJS (panitia)', 'Kendala / Catatan', 'Tindak Lanjut', 'Diperbarui', 'Peringatan (otomatis)']
KEPALA_KEJ_ASLI = ['Tanggal', 'Nama Murid', 'Tempat PKL', 'Guru Pembimbing', 'Kejadian',
                   'Tindakan yang sudah dilakukan', 'Perlu bantuan panitia? ▼', 'Status ▼']


def baris_asli(nama='Murid Satu', kelas='XII RPL 1', tempat='PT Maju', guru='Siti Suryani, S.S.', bpjs='Terdaftar'):
    return [1, kelas, nama, tempat, guru, None, None, None, None, None, None, None, None, bpjs, None, None, None,
            '#REF!']


def buat_asli(baris, kejadian=None):
    import openpyxl
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = 'Status_Murid'
    ws.append(['STATUS MURID PKL · PENERJUNAN'])
    ws.append(['Kolom kuning diisi guru'])
    ws.append([])
    ws.append(KEPALA_ASLI)
    for b in baris:
        ws.append(b)
    r = wb.create_sheet('Rekap')
    r.append(['REKAP'])
    r.append([])
    r.append(['Per Guru Pembimbing', 'Jumlah murid'])
    k = wb.create_sheet('Log Kejadian')
    k.append(['LOG KEJADIAN PENTING'])
    k.append([])
    k.append(KEPALA_KEJ_ASLI)
    for b in (kejadian or []):
        k.append(b)
    d = tempfile.mkdtemp()
    p = os.path.join(d, 'asli.xlsx')
    wb.save(p)
    return p


class BacaAsli(unittest.TestCase):
    def test_judul_berpenanda_dan_kolom_panitia_terbaca(self):
        d = L.baca_lembar(buat_asli([baris_asli(bpjs='Belum terdaftar')]))
        m = d['murid'][0]
        self.assertEqual((m['nama'], m['kelas'], m['tempat'], m['bpjs']),
                         ('Murid Satu', 'XII RPL 1', 'PT Maju', 'Belum terdaftar'))
        self.assertEqual(m['baris'], 5)
        self.assertEqual(L.validasi_lembar(d)[0], [])

    def test_kejadian_tanpa_kolom_kelas(self):
        d = L.baca_lembar(buat_asli([baris_asli()], kejadian=[
            [datetime.datetime(2026, 11, 23), 'Murid Satu', 'PT Maju', 'Siti Suryani, S.S.', 'Bengkel tutup',
             'Lapor panitia', 'Ya', 'Proses']]))
        k = d['kejadian'][0]
        self.assertEqual((k['tanggal'], k['nama'], k['kelas'], k['tindakan'], k['butuh_bantuan'], k['status']),
                         ('2026-11-23', 'Murid Satu', '', 'Lapor panitia', True, 'Proses'))
        self.assertEqual(L.validasi_lembar(d)[0], [])

    def test_kejadian_nama_ambigu_atau_tak_dikenal_galat(self):
        kej = [[datetime.datetime(2026, 11, 23), 'Murid Satu', '', '', 'X', '', 'Tidak', 'Proses']]
        ambigu = L.baca_lembar(buat_asli([baris_asli(), baris_asli(kelas='XII TKR')], kejadian=kej))
        self.assertTrue(any('lebih dari satu' in g for g in L.validasi_lembar(ambigu)[0]))
        asing = L.baca_lembar(buat_asli([baris_asli(nama='Lain')], kejadian=kej))
        self.assertTrue(any('tidak ada' in g for g in L.validasi_lembar(asing)[0]))

    def test_sql_kejadian_tanpa_kelas_dicocokkan_dengan_nama(self):
        d = L.baca_lembar(buat_asli([baris_asli()], kejadian=[
            [datetime.datetime(2026, 11, 23), 'Murid Satu', '', '', 'X', '', 'Tidak', 'Proses']]))
        sql = L.buat_sql(d, L.buat_akun(['Siti Suryani, S.S.'], {}))
        self.assertIn("k.kelas = ''", sql)


class InfoTempatDariMaster(unittest.TestCase):
    def test_info_dipinjam_dari_master_dengan_nama_cocok(self):
        asli = L.baca_lembar(buat_asli([baris_asli(tempat='PT  Maju'), baris_asli(nama='Dua', tempat='CV Lain')]))
        master = L.baca_lembar(buat_master([ds('Murid Satu')], [pp('Guru A', 'Murid Satu')]))
        tak_cocok = L.tambah_info_tempat(asli, master)
        self.assertEqual(asli['tempat']['PT Maju']['kontak'], '0811')
        self.assertEqual(asli['tempat']['PT Maju']['pendamping'], 'Bu Ani (HRD)')
        self.assertEqual(tak_cocok, ['CV Lain'])
        sql = L.buat_sql(asli, L.buat_akun(['Siti Suryani, S.S.'], {}))
        self.assertIn("'0811'", sql)


if __name__ == '__main__':
    unittest.main()
