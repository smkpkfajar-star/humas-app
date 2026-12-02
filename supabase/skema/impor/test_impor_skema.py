import csv
import datetime
import os
import re
import tempfile
import unittest

import impor_skema as I

AKAR = os.path.dirname(os.path.abspath(__file__))
SKEMA = os.path.dirname(AKAR)


def akun(**k):
    d = {'nomor_induk': '', 'nama': '', 'peran': '', 'sandi': ''}
    d.update(k)
    return d


def kelas(**k):
    d = {'tahun_ajaran': '2026/2027', 'nama': '', 'tingkat': '12', 'jurusan': 'RPL', 'wali': ''}
    d.update(k)
    return d


def murid(**k):
    d = {'nis': '', 'nama': '', 'jurusan': '', 'kelas': '', 'akun': '', 'tahun_ajaran': ''}
    d.update(k)
    return d


def tempat(**k):
    d = {'nis_atau_nama': '', 'kelas': '', 'guru': '', 'tempat': '', 'mulai': '', 'selesai': '', 'tahun_ajaran': ''}
    d.update(k)
    return d


def lembar_dasar():
    return {
        'Akun': [akun(nomor_induk='guru.satu', nama='Guru Satu', peran='guru', sandi='rahasia123'),
                 akun(nomor_induk='2627001', nama="Jeanne D'Arc", peran='siswa')],
        'Kelas': [kelas(nama='XII RPL 1', wali='guru.satu'), kelas(nama='XI RPL 1', tingkat='11')],
        'Murid': [murid(nis='2627001', nama="Jeanne D'Arc", kelas='XII RPL 1', akun='2627001'),
                  murid(nama='Tanpa NIS', kelas='XI RPL 1')],
        'Penempatan': [tempat(nis_atau_nama='2627001', kelas='XII RPL 1', guru='guru.satu',
                              tempat='PT Contoh', mulai='04/01/2027', selesai='2027-03-31')],
    }


class Uji(unittest.TestCase):
    def test_normalisasi_id(self):
        self.assertEqual(I.normalisasi_id(' Budi Santoso '), 'budi-santoso')
        with self.assertRaises(ValueError):
            I.normalisasi_id('')
        with self.assertRaises(ValueError):
            I.normalisasi_id('  ')

    def test_validasi_melaporkan_per_baris(self):
        lembar = {
            'Akun': [akun(nomor_induk='guru.satu', nama='Guru Satu', peran='guru'),
                     akun(nomor_induk='x1', nama='X', peran='kepsek'),            # Akun baris 3: peran
                     akun(nomor_induk='x2', nama='Y', sandi='pendek')],           # Akun baris 4: sandi
            'Kelas': [kelas(nama='XII RPL 1', wali='guru.satu'),
                      kelas(nama='XIII RPL', tingkat='13')],                      # Kelas baris 3: tingkat
            'Murid': [murid(nis='1001', nama='Ani', kelas='XII RPL 1'),
                      murid(nis='1001', nama='Budi', kelas='XII RPL 1'),         # Murid baris 3: NIS ganda
                      murid(nis='1002', nama='Cici', kelas='X TKJ 9')],           # Murid baris 4: kelas
            'Penempatan': [tempat(nis_atau_nama='1001', kelas='XII RPL 1', guru='tidak.ada',
                                  tempat='PT A')],                                # Penempatan baris 2: guru
        }
        data, galat = I.validasi(lembar)
        teks = ' | '.join(galat)
        for awal in ('Akun baris 3:', 'Akun baris 4:', 'Kelas baris 3:', 'Murid baris 3:',
                     'Murid baris 4:', 'Penempatan baris 2:'):
            self.assertEqual(sum(1 for g in galat if g.startswith(awal)), 1, awal + ' -> ' + teks)
        self.assertEqual(len(galat), 6, teks)
        self.assertIn('peran', teks)
        self.assertIn('kata sandi minimal 8', teks)
        self.assertIn('tingkat', teks)
        self.assertIn('NIS "1001" ganda', teks)
        self.assertIn('X TKJ 9', teks)
        self.assertIn('tidak.ada', teks)
        for g in galat:
            self.assertRegex(g, r'^(Akun|Kelas|Murid|Penempatan) baris \d+: ')

    def test_nomor_baris_dari_berkas(self):
        lembar = lembar_dasar()
        lembar['Akun'][1]['_baris'] = 9
        lembar['Akun'][1]['peran'] = 'kepsek'
        _, galat = I.validasi(lembar)
        self.assertTrue(any(g.startswith('Akun baris 9:') for g in galat), galat)

    def test_nis_kosong_diizinkan(self):
        lembar = lembar_dasar()
        data, galat = I.validasi(lembar)
        self.assertEqual(galat, [])
        self.assertIn(None, [m['nis'] for m in data['murid']])
        lembar['Murid'].append(murid(nama='Tanpa NIS', kelas='XI RPL 1'))
        _, galat = I.validasi(lembar)
        self.assertEqual(len(galat), 1)
        self.assertTrue(galat[0].startswith('Murid baris 4:'), galat)

    def test_kelas_nama_sama_beda_tahun_perlu_tahun_ajaran(self):
        lembar = lembar_dasar()
        lembar['Kelas'].append(kelas(tahun_ajaran='2027/2028', nama='XI RPL 1', tingkat='11'))
        _, galat = I.validasi(lembar)
        self.assertEqual(len(galat), 1, galat)
        self.assertTrue(galat[0].startswith('Murid baris 3:') and 'tahun_ajaran' in galat[0], galat)
        lembar['Murid'][1]['tahun_ajaran'] = '2026/2027'
        data, galat = I.validasi(lembar)
        self.assertEqual(galat, [])
        self.assertEqual([t['nama'] for t in data['tahun_ajaran']], ['2026/2027', '2027/2028'])

    def test_penempatan_murid_harus_di_kelas_itu_dan_tanggal(self):
        lembar = lembar_dasar()
        lembar['Penempatan'].append(tempat(nis_atau_nama='Tanpa NIS', kelas='XII RPL 1', guru='guru.satu',
                                           tempat='PT B'))
        lembar['Penempatan'].append(tempat(nis_atau_nama='2627001', kelas='XI RPL 1', guru='guru.satu',
                                           tempat='PT B'))
        lembar['Penempatan'].append(tempat(nis_atau_nama='Tanpa NIS', kelas='XI RPL 1', guru='guru.satu',
                                           tempat='PT B', mulai='2027-03-01', selesai='2027-02-01'))
        _, galat = I.validasi(lembar)
        teks = ' | '.join(galat)
        self.assertEqual(len(galat), 3, teks)
        for awal in ('Penempatan baris 3:', 'Penempatan baris 4:', 'Penempatan baris 5:'):
            self.assertIn(awal, teks)

    def test_tanggal_dinormalkan_iso(self):
        data, galat = I.validasi(lembar_dasar())
        self.assertEqual(galat, [])
        p = data['penempatan'][0]
        self.assertEqual((p['mulai'], p['selesai']), ('2027-01-04', '2027-03-31'))
        self.assertEqual(I._tanggal(datetime.datetime(2027, 1, 4, 0, 0)), '2027-01-04')
        with self.assertRaises(ValueError):
            I._tanggal('31/02/2027')
        t = data['tahun_ajaran'][0]
        self.assertEqual((t['mulai'], t['selesai']), ('2026-07-01', '2027-06-30'))

    def test_sql_aman_dan_domain_baru(self):
        lembar = lembar_dasar()
        lembar['Murid'].append(murid(nama='Baris\nBaru \\ miring', kelas='XI RPL 1'))
        data, galat = I.validasi(lembar)
        self.assertEqual(galat, [])
        sql = I.buat_sql(data)
        self.assertIn("'Jeanne D''Arc'", sql)
        self.assertIn("'2627001@humas.local'", sql)
        self.assertIn('@humas.local', sql)
        self.assertNotIn('@pkl.humas.local', sql)
        self.assertNotIn('@ki.humas.local', sql)
        self.assertNotIn('service_role', sql)
        self.assertNotIn('Baris\nBaru', sql)
        self.assertIn('extensions.crypt(', sql)
        self.assertIn("extensions.gen_salt('bf')", sql)
        # idempoten untuk akun, murid, penempatan
        self.assertIn('if exists (select 1 from auth.users', sql)
        self.assertIn('from public.murid m where m.nis = r.nis', sql)
        self.assertIn('if exists (select 1 from public.pkl_penempatan', sql)
        self.assertIn('on conflict', sql)
        # $$ berpasangan, satu blok do per langkah, tabel sementara dibuang
        self.assertEqual(sql.count('do $$'), 7)
        self.assertEqual(sql.count('end $$;'), 7)
        self.assertEqual(sql.count('$$') % 2, 0)
        for t in ('_t_tahun', '_t_akun', '_t_kelas', '_t_murid', '_t_penempatan', '_laporan'):
            self.assertIn('drop table if exists %s;' % t, sql.split('do $$')[-1])
        urutan = [sql.index('insert into public.%s' % t) for t in
                  ('tahun_ajaran', 'akun', 'kelas', 'murid', 'keanggotaan_kelas', 'pkl_tempat', 'pkl_penempatan')]
        self.assertEqual(urutan, sorted(urutan))

    def test_sql_berakhir_dengan_select_laporan(self):
        data, _ = I.validasi(lembar_dasar())
        sql = I.buat_sql(data)
        ekor = sql[sql.rindex('end $$;') + len('end $$;'):]
        tanpa_komentar = '\n'.join(b for b in ekor.splitlines() if not b.strip().startswith('--'))
        pernyataan = [s.strip() for s in tanpa_komentar.split(';') if s.strip()]
        terakhir = pernyataan[-1]
        self.assertTrue(terakhir.startswith('select'), terakhir)
        self.assertIn('from _laporan_akhir', terakhir)
        self.assertNotIn('drop table', sql[sql.rindex(terakhir):])
        # tabel laporan diisi dari jalur lewat/gagal
        for kata in ('create temp table _laporan', 'insert into _laporan', "'dibuat'", "'dilewati-sudah-ada'",
                     "'dilewati-gagal'", 'TIDAK berlaku', 'tidak menjalankan PKL'):
            self.assertIn(kata, sql)
        self.assertIn('TIDAK BERLAKU', sql.split('\n\n')[0])  # catatan mencolok di kepala berkas

    def test_peringatan_penempatan_bukan_tingkat_12(self):
        data, galat = I.validasi(lembar_dasar())
        self.assertEqual(galat, [])
        self.assertEqual(I.peringatan(data), [])
        lembar = lembar_dasar()
        lembar['Penempatan'].append(tempat(nis_atau_nama='Tanpa NIS', kelas='XI RPL 1', guru='guru.satu',
                                           tempat='PT B'))
        data, galat = I.validasi(lembar)
        self.assertEqual(galat, [])
        p = I.peringatan(data)
        self.assertEqual(len(p), 1, p)
        self.assertTrue(p[0].startswith('Penempatan baris 3:') and 'XI RPL 1' in p[0], p)

    def test_kolom_insert_ada_di_skema(self):
        data, _ = I.validasi(lembar_dasar())
        sql = I.buat_sql(data)
        skema = ''
        for f in sorted(os.listdir(SKEMA)):
            if re.match(r'^0.*\.sql$', f):
                with open(os.path.join(SKEMA, f), encoding='utf-8') as h:
                    skema += h.read() + '\n'
        ditemukan = re.findall(r'insert into public\.(\w+) \(([^)]*)\)', sql)
        self.assertGreaterEqual(len({t for t, _ in ditemukan}), 7)
        for tabel, kolom in ditemukan:
            m = re.search(r'create table if not exists public\.%s \((.*?)\n\);' % tabel, skema, re.S)
            self.assertIsNotNone(m, tabel)
            badan = m.group(1)
            for k in [x.strip() for x in kolom.split(',')]:
                self.assertRegex(badan, r'(?m)^\s+%s\s' % re.escape(k), '%s.%s' % (tabel, k))

    def test_sandi_acak_bila_kosong(self):
        data, galat = I.validasi(lembar_dasar())
        self.assertEqual(galat, [])
        siswa = [a for a in data['akun'] if a['nomor_induk'] == '2627001'][0]
        self.assertEqual(len(siswa['sandi']), 10)
        self.assertTrue(all(c in I.HURUF_SANDI for c in siswa['sandi']))
        guru = [a for a in data['akun'] if a['nomor_induk'] == 'guru.satu'][0]
        self.assertEqual(guru['sandi'], 'rahasia123')
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'daftar-sandi.csv')
            I.tulis_daftar_sandi(p, data)
            with open(p, encoding='utf-8-sig', newline='') as f:
                baris = list(csv.reader(f))
        self.assertEqual(baris[0], ['peran', 'nomor_induk', 'nama', 'sandi'])
        self.assertIn(['siswa', '2627001', "Jeanne D'Arc", siswa['sandi']], baris)
        self.assertIn(['guru', 'guru.satu', 'Guru Satu', 'rahasia123'], baris)

    def test_templat_lolos_validasi(self):
        with tempfile.TemporaryDirectory() as d:
            I.tulis_templat(d)
            data, galat = I.validasi(I.baca_lembar(d))
        self.assertEqual(galat, [])
        self.assertEqual(len(data['murid']), 3)
        self.assertEqual(len(data['penempatan']), 1)
        bawaan = os.path.join(AKAR, 'templat')
        if os.path.isdir(bawaan):
            _, galat = I.validasi(I.baca_lembar(bawaan))
            self.assertEqual(galat, [])

    def test_templat_memuat_akun_admin(self):
        admin = [r for r in I.TEMPLAT['Akun'][1:] if r[2] == 'admin']
        self.assertEqual(len(admin), 1, I.TEMPLAT['Akun'])
        self.assertEqual(admin[0][0], 'admin.humas')
        self.assertEqual(admin[0][3], '')  # sandi kosong -> acak
        with open(os.path.join(AKAR, 'templat', 'Akun.csv'), encoding='utf-8-sig', newline='') as f:
            self.assertIn(['admin.humas', admin[0][1], 'admin', ''], list(csv.reader(f)))

    def test_sql_peringatan_bila_tanpa_admin(self):
        data, _ = I.validasi(lembar_dasar())
        sql = I.buat_sql(data)
        blok = sql[sql.index('-- 7.'):sql.index('create temp table _laporan_akhir')]
        self.assertIn('do $$', blok)
        self.assertIn("if not exists (select 1 from public.akun a where a.peran = 'admin') then", blok)
        self.assertIn("'peringatan'", blok)
        self.assertIn('akun admin', blok)
        self.assertLess(sql.index('-- 6.'), sql.index('-- 7.'))

    def test_baca_folder_csv_titik_koma_dan_alias(self):
        with tempfile.TemporaryDirectory() as d:
            with open(os.path.join(d, 'akun.CSV'), 'w', encoding='utf-8') as f:
                f.write('NIP;Nama;Peran;Kata Sandi\nguru.satu;Guru Satu;guru;\n;;;\nguru.dua;Guru Dua;guru;\n')
            lembar = I.baca_lembar(d)
        self.assertEqual([r['nomor_induk'] for r in lembar['Akun']], ['guru.satu', 'guru.dua'])
        self.assertEqual([r['_baris'] for r in lembar['Akun']], [2, 4])
        self.assertEqual(lembar['Murid'], [])

    def test_baca_xlsx(self):
        try:
            import openpyxl
        except ImportError:
            self.skipTest('openpyxl tidak terpasang')
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'data.xlsx')
            wb = openpyxl.Workbook()
            ws = wb.active
            ws.title = 'Kelas'
            ws.append(['tahun_ajaran', 'nama', 'tingkat', 'jurusan', 'wali'])
            ws.append(['2026/2027', 'XII RPL 1', 12, 'RPL', None])
            ws2 = wb.create_sheet('Penempatan')
            ws2.append(['nis_atau_nama', 'kelas', 'guru', 'tempat', 'mulai', 'selesai'])
            ws2.append([2627001, 'XII RPL 1', 'guru.satu', 'PT A', datetime.datetime(2027, 1, 4), None])
            wb.save(p)
            lembar = I.baca_lembar(p)
        self.assertEqual(lembar['Kelas'][0]['tingkat'], '12')
        self.assertEqual(lembar['Penempatan'][0]['nis_atau_nama'], '2627001')
        self.assertEqual(lembar['Penempatan'][0]['mulai'], '2027-01-04')

    def test_main_galat_tidak_membuat_berkas(self):
        with tempfile.TemporaryDirectory() as d:
            masuk = os.path.join(d, 'masuk')
            os.makedirs(masuk)
            with open(os.path.join(masuk, 'Kelas.csv'), 'w', encoding='utf-8') as f:
                f.write('tahun_ajaran,nama,tingkat\n2026/2027,XII RPL 1,13\n')
            keluar = os.path.join(d, 'hasil')
            self.assertEqual(I.main([masuk, '--keluar', keluar]), 1)
            self.assertFalse(os.path.exists(keluar))
            I.tulis_templat(masuk)
            self.assertEqual(I.main([masuk, '--keluar', keluar]), 0)
            self.assertTrue(os.path.isfile(os.path.join(keluar, 'impor-skema.sql')))
            self.assertTrue(os.path.isfile(os.path.join(keluar, 'daftar-sandi.csv')))


if __name__ == '__main__':
    unittest.main()
