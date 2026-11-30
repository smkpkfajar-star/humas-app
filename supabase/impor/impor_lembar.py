#!/usr/bin/env python3
"""Impor awal dari LEMBAR KONTROL PKL (Excel) menjadi satu berkas SQL.

Memuat sekali: tempat PKL, murid (data, tanpa akun) beserta kolom kontrolnya, akun guru
pembimbing (peran `pembimbing`), akun panitia Humas (peran `admin`), dan log kejadian.

Pemakaian:
    python supabase/impor/impor_lembar.py lembar.xlsx --panitia "Nama Satu=user.satu;Nama Dua=user.dua"

Hasil (di supabase/impor/hasil/, TIDAK ikut git):
    impor-lembar.sql   -> tempel & Run di Supabase SQL Editor (setelah migrasi-penerjunan.sql)
    daftar-sandi.csv   -> nama pengguna + kata sandi guru dan panitia untuk dibagikan

Tanpa service_role key. Lembar sumber dan kedua berkas hasil memuat nama murid / kata sandi:
simpan hanya di folder yang di-ignore git (supabase/impor/data/ dan supabase/impor/hasil/)
dan hapus setelah dipakai. Pesan galat hanya menyebut nomor baris, tidak menyebut nama murid.
"""
import argparse
import csv
import datetime
import os
import re
import secrets
import sys

DOMAIN = '@pkl.humas.local'
PRODI = ('TKR', 'TSM', 'DKV', 'RPL', 'TITL')
HURUF_SANDI = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
SANDI_PANJANG = 12
GELAR_DEPAN = {'drs', 'dra', 'dr', 'hj', 'h', 'ir', 'prof'}

# Daftar pilihan: sama dengan check di supabase/migrasi-penerjunan.sql.
OPSI = {
    'buku_jurnal': ('Sudah', 'Belum'),
    'penyerahan_resmi': ('Sudah', 'Belum'),
    'ba': ('Sudah', 'Belum'),
    'status_pkl': ('Sudah mulai PKL', 'Belum mulai - belum tuntas', 'Menyusul - pembinaan',
                   'Menunggu tempat baru', 'Kegiatan pengganti', 'Pindah tempat', 'Mengundurkan diri'),
    'mou': ('Sudah TTD dan kembali', 'Draf ditinggal di DUDI', 'Belum', 'Ikut MoU teman satu tempat'),
    'bpjs': ('Terdaftar', 'Terdaftar (kode susulan)', 'Belum - proses Dukcapil', 'Belum terdaftar'),
}
OPSI_KEJADIAN_STATUS = ('Proses', 'Selesai')
TANGGAL_MURID = ('tgl_ambil_jurnal', 'tgl_mulai_pkl', 'tgl_penyerahan')
KOLOM_PILIHAN = tuple(OPSI)

# judul kolom lembar (huruf kecil, spasi tunggal) -> kunci
JUDUL_MURID = {
    'kelas': 'kelas', 'nama murid': 'nama', 'tempat pkl': 'tempat', 'guru pembimbing': 'guru',
    'buku jurnal': 'buku_jurnal', 'tgl ambil jurnal': 'tgl_ambil_jurnal', 'status pkl': 'status_pkl',
    'tgl mulai pkl': 'tgl_mulai_pkl', 'penyerahan resmi': 'penyerahan_resmi',
    'tgl penyerahan': 'tgl_penyerahan', 'mou': 'mou', 'ba': 'ba', 'bpjs': 'bpjs',
    'kendala / catatan': 'kendala', 'tindak lanjut': 'tindak_lanjut',
}
JUDUL_KEJADIAN = {
    'tanggal': 'tanggal', 'nama murid': 'nama', 'kelas': 'kelas', 'kejadian': 'kejadian',
    'tindakan': 'tindakan', 'butuh bantuan': 'butuh_bantuan', 'status': 'status',
    'tanggapan panitia': 'tanggapan_panitia',
}
TEKS_BEBAS = ('kendala', 'tindak_lanjut', 'kejadian', 'tindakan', 'tanggapan_panitia')
YA = {'ya', 'y', 'true', '1', 'yes', 'ya.'}


# ---------------------------------------------------------------- fungsi murni
def _spasi(s):
    return ' '.join(str(s).split())


def username_guru(nama, terpakai):
    """Nama pengguna dari nama guru: buang gelar (setelah koma pertama dan gelar depan), huruf kecil,
    tanpa tanda baca, dua kata pertama dipisah titik; angka ditambahkan bila bentrok. Mencatat ke `terpakai`."""
    inti = str(nama).split(',')[0].lower()
    kata = re.sub(r'[^a-z0-9 ]', '', inti.replace('.', ' ')).split()
    while kata and kata[0] in GELAR_DEPAN:
        kata.pop(0)
    if not kata:
        raise ValueError('Nama guru kosong')
    dasar = '.'.join(kata[:2])
    kandidat, n = dasar, 1
    while kandidat in terpakai:
        n += 1
        kandidat = dasar + str(n)
    terpakai.add(kandidat)
    return kandidat


def prodi_dari_kelas(kelas):
    for kata in re.split(r'[\s\-_/]+', str(kelas).upper()):
        if kata in PRODI:
            return kata
    return ''


def _teks(v):
    if v is None:
        return ''
    if isinstance(v, (datetime.datetime, datetime.date)):
        return v.strftime('%Y-%m-%d')
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return str(v).strip()


def _tanggal(v):
    """Sel -> 'YYYY-MM-DD'. Format lain dikembalikan apa adanya agar validasi melaporkannya."""
    t = _teks(v)
    if not t:
        return ''
    for fmt in ('%Y-%m-%d', '%d/%m/%Y'):
        try:
            return datetime.datetime.strptime(t.split(' ')[0], fmt).strftime('%Y-%m-%d')
        except ValueError:
            pass
    return t


def _tanggal_sah(t):
    return bool(re.fullmatch(r'\d{4}-\d{2}-\d{2}', t)) and _coba_tanggal(t)


def _coba_tanggal(t):
    try:
        datetime.datetime.strptime(t, '%Y-%m-%d')
        return True
    except ValueError:
        return False


def _cari_kepala(ws, judul):
    """-> (nomor_baris_kepala, {indeks_kolom: kunci}) untuk baris pertama yang memuat 'nama murid', atau None."""
    for no, baris in enumerate(ws.iter_rows(min_row=1, max_row=30, values_only=True), start=1):
        peta = {}
        for i, sel in enumerate(baris):
            k = _spasi(_teks(sel)).lower()
            if k in judul:
                peta[i] = judul[k]
        if 'nama' in peta.values() and len(peta) >= 3:
            return no, peta
    return None


def baca_lembar(path):
    """-> {'murid': [dict], 'kejadian': [dict]}. Kolom dipetakan dari judul; baris kosong dilewati;
    spasi berlebih dipangkas; tanggal dd/mm/yyyy atau tanggal Excel menjadi YYYY-MM-DD."""
    import openpyxl
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    murid, kejadian = [], []
    try:
        for ws in wb.worksheets:
            kepala_murid = _cari_kepala(ws, JUDUL_MURID) if not murid else None
            if kepala_murid and 'tempat' in kepala_murid[1].values():
                mulai, peta = kepala_murid
                for no, baris in enumerate(ws.iter_rows(min_row=mulai + 1, values_only=True), start=mulai + 1):
                    d = {k: '' for k in JUDUL_MURID.values()}
                    for i, kunci in peta.items():
                        if i < len(baris):
                            d[kunci] = _tanggal(baris[i]) if kunci in TANGGAL_MURID else (
                                _teks(baris[i]) if kunci in TEKS_BEBAS else _spasi(_teks(baris[i])))
                    if not d['nama'] and not d['kelas']:
                        continue
                    d['baris'] = no
                    murid.append(d)
                continue
            kepala_kej = _cari_kepala(ws, JUDUL_KEJADIAN)
            if kepala_kej and 'kejadian' in kepala_kej[1].values():
                mulai, peta = kepala_kej
                for no, baris in enumerate(ws.iter_rows(min_row=mulai + 1, values_only=True), start=mulai + 1):
                    d = {k: '' for k in JUDUL_KEJADIAN.values()}
                    for i, kunci in peta.items():
                        if i < len(baris):
                            d[kunci] = _tanggal(baris[i]) if kunci == 'tanggal' else (
                                _teks(baris[i]) if kunci in TEKS_BEBAS else _spasi(_teks(baris[i])))
                    if not d['nama'] and not d['kejadian']:
                        continue
                    d['butuh_bantuan'] = d['butuh_bantuan'].lower() in YA
                    d['baris'] = no
                    kejadian.append(d)
    finally:
        wb.close()
    if not murid:
        raise ValueError('Lembar murid tidak ditemukan (butuh baris judul dengan "Nama Murid", "Tempat PKL", dst.)')
    return {'murid': murid, 'kejadian': kejadian}


def validasi_lembar(data):
    """-> (galat, peringatan). Semua pesan memuat nomor baris dan TIDAK memuat nama murid."""
    galat, peringatan = [], []
    terlihat = {}
    for m in data['murid']:
        no = m['baris']
        if not m['nama']:
            galat.append('baris %d: nama murid kosong' % no)
        if not m['kelas']:
            galat.append('baris %d: kelas kosong' % no)
        elif not prodi_dari_kelas(m['kelas']):
            galat.append('baris %d: kelas tidak dikenal (prodi harus salah satu dari %s)' % (no, ', '.join(PRODI)))
        if not m['guru']:
            galat.append('baris %d: murid belum punya guru pembimbing' % no)
        if not m['tempat']:
            galat.append('baris %d: murid belum punya tempat PKL' % no)
        for kolom in KOLOM_PILIHAN:
            if m[kolom] and m[kolom] not in OPSI[kolom]:
                galat.append('baris %d: %s "%s" tidak ada di daftar pilihan (%s)' % (
                    no, kolom, m[kolom], '; '.join(OPSI[kolom])))
        for kolom in TANGGAL_MURID:
            if m[kolom] and not _tanggal_sah(m[kolom]):
                galat.append('baris %d: %s "%s" bukan tanggal sah (pakai dd/mm/yyyy)' % (no, kolom, m[kolom]))
        if m['nama'] and m['kelas']:
            kunci = (m['nama'].lower(), m['kelas'].lower())
            if kunci in terlihat:
                galat.append('baris %d: murid ganda (nama dan kelas sama dengan baris %d)' % (no, terlihat[kunci]))
            else:
                terlihat[kunci] = no
    kunci_murid = set(terlihat)
    for k in data['kejadian']:
        no = k['baris']
        if not k['kejadian']:
            galat.append('kejadian baris %d: isi kejadian kosong' % no)
        if not _tanggal_sah(k['tanggal']):
            galat.append('kejadian baris %d: tanggal "%s" bukan tanggal sah (pakai dd/mm/yyyy)' % (no, k['tanggal']))
        if k['status'] and k['status'] not in OPSI_KEJADIAN_STATUS:
            galat.append('kejadian baris %d: status "%s" harus %s' % (no, k['status'], ' atau '.join(OPSI_KEJADIAN_STATUS)))
        if (k['nama'].lower(), k['kelas'].lower()) not in kunci_murid:
            galat.append('kejadian baris %d: murid (nama + kelas) tidak ada di lembar murid' % no)
    kosong = sum(1 for m in data['murid'] if not m['status_pkl'])
    if kosong:
        peringatan.append('%d murid belum punya status PKL (dibiarkan kosong)' % kosong)
    return galat, peringatan


def _sandi_acak():
    return ''.join(secrets.choice(HURUF_SANDI) for _ in range(SANDI_PANJANG))


def buat_akun(guru, panitia):
    """guru: daftar nama guru; panitia: {nama: username}. -> daftar dict(nama, username, peran, sandi)."""
    terpakai = {u.strip().lower() for u in panitia.values()}
    akun = []
    sudah = set()
    for nama in guru:
        if nama in sudah:
            continue
        sudah.add(nama)
        akun.append({'nama': nama, 'username': username_guru(nama, terpakai), 'peran': 'pembimbing',
                     'sandi': _sandi_acak()})
    for nama, user in panitia.items():
        akun.append({'nama': nama, 'username': user.strip().lower(), 'peran': 'admin', 'sandi': _sandi_acak()})
    return akun


def _q(s):
    return "'" + str(s).replace("'", "''") + "'"


def _nilai(baris):
    return ',\n'.join('  (%s)' % ', '.join(_q(x) for x in r) for r in baris)


def buat_sql(data, akun):
    guru_ke_user = {a['nama']: a['username'] for a in akun if a['peran'] == 'pembimbing'}
    tanpa_akun = sorted({m['guru'] for m in data['murid'] if m['guru'] not in guru_ke_user})
    if tanpa_akun:
        raise ValueError('%d guru di lembar belum punya akun' % len(tanpa_akun))

    tempat = sorted({m['tempat'] for m in data['murid']})
    kolom_m = ('nama', 'kelas', 'prodi', 'guru_user', 'tempat', 'buku_jurnal', 'tgl_ambil_jurnal', 'status_pkl',
               'tgl_mulai_pkl', 'penyerahan_resmi', 'tgl_penyerahan', 'mou', 'ba', 'bpjs', 'kendala', 'tindak_lanjut')
    murid = [[(prodi_dari_kelas(m['kelas']) if k == 'prodi' else guru_ke_user[m['guru']] if k == 'guru_user' else m[k])
              for k in kolom_m] for m in data['murid']]
    kej = [[k['tanggal'], k['nama'], k['kelas'], k['kejadian'], k['tindakan'],
            't' if k['butuh_bantuan'] else 'f', k['status'] or 'Proses', k['tanggapan_panitia']]
           for k in data['kejadian']]
    baris_akun = [[a['peran'], a['username'], a['username'] + DOMAIN, a['nama'], a['sandi']] for a in akun]

    sql = """-- ==========================================================================
-- IMPOR AWAL LEMBAR KONTROL PKL (dibuat otomatis oleh supabase/impor/impor_lembar.py)
-- Jalankan di Supabase -> SQL Editor, SETELAH migrasi-penerjunan.sql.
-- Aman diulang: tempat, akun, murid (nama + kelas), dan kejadian yang sudah ada dilewati.
-- Berkas ini memuat kata sandi dan data murid: JANGAN masuk git; hapus setelah dipakai.
-- ==========================================================================

drop table if exists _tempat; drop table if exists _akun; drop table if exists _murid; drop table if exists _kejadian;
create temp table _tempat (nama text);
create temp table _akun (peran text, username text, email text, nama text, sandi text);
create temp table _murid (nama text, kelas text, prodi text, guru_user text, tempat text, buku_jurnal text,
  tgl_ambil_jurnal text, status_pkl text, tgl_mulai_pkl text, penyerahan_resmi text, tgl_penyerahan text,
  mou text, ba text, bpjs text, kendala text, tindak_lanjut text);
create temp table _kejadian (tanggal text, nama text, kelas text, kejadian text, tindakan text,
  butuh_bantuan text, status text, tanggapan_panitia text);

insert into _tempat values
%s;
insert into _akun values
%s;
insert into _murid values
%s;
""" % (_nilai([[t] for t in tempat]), _nilai(baris_akun), _nilai(murid))
    if kej:
        sql += "insert into _kejadian values\n%s;\n" % _nilai(kej)

    sql += """
-- 1) Tempat PKL
insert into public.tempat_pkl (nama)
select nama from _tempat
on conflict (nama) do nothing;

-- 2) Akun guru (pembimbing) dan panitia (admin)
do $$
declare
  a record;
  v_id uuid;
  baru int := 0;
begin
  for a in select * from _akun loop
    if exists (select 1 from auth.users where email = a.email) then
      raise notice 'dilewati (akun sudah ada): %%', a.username;
      continue;
    end if;
    v_id := gen_random_uuid();
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    ) values (
      '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated',
      a.email, crypt(a.sandi, gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
    );
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_id, v_id::text,
            jsonb_build_object('sub', v_id::text, 'email', a.email), 'email', now(), now(), now());
    insert into public.profil (id, nama, peran, nomor_induk)
    values (v_id, a.nama, a.peran, a.username);
    baru := baru + 1;
  end loop;
  raise notice 'Akun baru: %%', baru;
end $$;

-- 3) Murid (data, tanpa akun); pembimbing dicari dari nomor induk
insert into public.siswa (nama, kelas, prodi, pembimbing_id, tempat_id, buku_jurnal, tgl_ambil_jurnal, status_pkl,
                          tgl_mulai_pkl, penyerahan_resmi, tgl_penyerahan, mou, ba, bpjs, kendala, tindak_lanjut)
select m.nama, m.kelas, nullif(m.prodi, ''), p.id, t.id, nullif(m.buku_jurnal, ''),
       nullif(m.tgl_ambil_jurnal, '')::date, nullif(m.status_pkl, ''), nullif(m.tgl_mulai_pkl, '')::date,
       nullif(m.penyerahan_resmi, ''), nullif(m.tgl_penyerahan, '')::date, nullif(m.mou, ''), nullif(m.ba, ''),
       nullif(m.bpjs, ''), nullif(m.kendala, ''), nullif(m.tindak_lanjut, '')
from _murid m
join public.profil p on p.nomor_induk = m.guru_user and p.peran = 'pembimbing'
join public.tempat_pkl t on t.nama = m.tempat
on conflict (nama, kelas) do nothing;

-- 4) Kejadian (ditulis oleh pembimbing murid itu)
insert into public.log_kejadian (tanggal, siswa_id, pembimbing_id, kejadian, tindakan, butuh_bantuan, status,
                                 tanggapan_panitia)
select k.tanggal::date, s.id, s.pembimbing_id, k.kejadian, k.tindakan, k.butuh_bantuan = 't', k.status,
       k.tanggapan_panitia
from _kejadian k
join public.siswa s on s.nama = k.nama and s.kelas = k.kelas
where not exists (select 1 from public.log_kejadian l
                  where l.siswa_id = s.id and l.tanggal = k.tanggal::date and l.kejadian = k.kejadian);

drop table _tempat; drop table _akun; drop table _murid; drop table _kejadian;
"""
    return sql


def _baca_panitia(teks):
    hasil = {}
    for bagian in (teks or '').split(';'):
        if not bagian.strip():
            continue
        if '=' not in bagian:
            raise ValueError('--panitia harus berbentuk "Nama=username;Nama2=username2" (bermasalah: satu bagian tanpa "=")')
        nama, user = bagian.split('=', 1)
        nama, user = _spasi(nama), user.strip().lower()
        if not nama or not re.fullmatch(r'[a-z0-9.\-]+', user):
            raise ValueError('--panitia: nama kosong atau username memuat karakter selain huruf/angka/titik/strip')
        hasil[nama] = user
    return hasil


def main(argv=None):
    ap = argparse.ArgumentParser(description='Buat SQL impor awal dari lembar kontrol PKL')
    ap.add_argument('berkas', help='lembar kontrol (.xlsx)')
    ap.add_argument('--panitia', default='', help='"Nama Satu=user.satu;Nama Dua=user.dua" (akun panitia/admin)')
    ap.add_argument('--keluar', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hasil'),
                    help='folder hasil (bawaan: supabase/impor/hasil)')
    arg = ap.parse_args(argv)

    try:
        panitia = _baca_panitia(arg.panitia)
        data = baca_lembar(arg.berkas)
    except (ValueError, OSError) as e:
        print('GAGAL:', e)
        return 1
    galat, peringatan = validasi_lembar(data)
    for p in peringatan:
        print('Peringatan -', p)
    if galat:
        print('\n%d masalah ditemukan; perbaiki lembar lalu jalankan lagi (tidak ada berkas dibuat):' % len(galat))
        for g in galat:
            print('  -', g)
        return 1

    guru = []
    for m in data['murid']:
        if m['guru'] not in guru:
            guru.append(m['guru'])
    akun = buat_akun(guru, panitia)
    sql = buat_sql(data, akun)

    os.makedirs(arg.keluar, exist_ok=True)
    with open(os.path.join(arg.keluar, 'impor-lembar.sql'), 'w', encoding='utf-8') as f:
        f.write(sql)
    with open(os.path.join(arg.keluar, 'daftar-sandi.csv'), 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.writer(f)
        w.writerow(['peran', 'nama_pengguna', 'nama', 'sandi'])
        for a in akun:
            w.writerow([a['peran'], a['username'], a['nama'], a['sandi']])
    tempat = {m['tempat'] for m in data['murid']}
    print('OK: %d murid, %d guru, %d panitia, %d tempat PKL, %d kejadian.' % (
        len(data['murid']), len(guru), len(panitia), len(tempat), len(data['kejadian'])))
    print('SQL          :', os.path.join(arg.keluar, 'impor-lembar.sql'))
    print('Daftar sandi :', os.path.join(arg.keluar, 'daftar-sandi.csv'))
    print('Hapus kedua berkas itu setelah SQL dijalankan dan sandi dibagikan.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
