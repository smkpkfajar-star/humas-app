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
import difflib
import os
import re
import secrets
import sys

DOMAIN = '@pkl.humas.local'
PRODI = ('TKR', 'TSM', 'DKV', 'RPL', 'TITL')
HURUF_SANDI = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
SANDI_PANJANG = 12
GELAR_DEPAN = {'drs', 'dra', 'dr', 'hj', 'h', 'ir', 'prof'}

# Daftar pilihan: sama dengan check di supabase/migrasi/migrasi-penerjunan.sql.
OPSI = {
    'buku_jurnal': ('Sudah', 'Belum'),
    'penyerahan_resmi': ('Sudah', 'Belum'),
    'ba': ('Sudah', 'Belum'),
    'status_pkl': ('Sudah mulai PKL', 'Belum mulai - belum tuntas', 'Menyusul - pembinaan',
                   'Menunggu tempat baru', 'Kegiatan pengganti', 'Pindah tempat', 'Mengundurkan diri',
                   'Belum boleh PKL'),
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
    'kendala / catatan': 'kendala', 'tindak lanjut': 'tindak_lanjut', 'bpjs (panitia)': 'bpjs',
}
JUDUL_KEJADIAN = {
    'tanggal': 'tanggal', 'nama murid': 'nama', 'kelas': 'kelas', 'kejadian': 'kejadian',
    'tindakan': 'tindakan', 'tindakan yang sudah dilakukan': 'tindakan', 'butuh bantuan': 'butuh_bantuan',
    'perlu bantuan panitia?': 'butuh_bantuan', 'status': 'status',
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
            k = _spasi(_teks(sel).replace('▼', '')).lower()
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
        if 'DATA SISWA' in wb.sheetnames and 'PEMBAGIAN PEMBIMBING' in wb.sheetnames:
            return _baca_master(wb['DATA SISWA'], wb['PEMBAGIAN PEMBIMBING'])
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
    return {'murid': murid, 'kejadian': kejadian, 'tempat': {}, 'peringatan': []}


def _kunci_nama(s):
    return _spasi(s).lower()


def _peta_judul(ws, _=None):
    for baris in ws.iter_rows(min_row=1, max_row=1, values_only=True):
        return {_spasi(_teks(c)).lower(): i for i, c in enumerate(baris) if _teks(c)}
    return {}


def _baca_master(ws_siswa, ws_bagi):
    """Format MASTER penempatan: sheet DATA SISWA (murid + tempat + kontak DU/DI) dan PEMBAGIAN PEMBIMBING
    (nama guru hanya pada baris pertama tiap blok; murid di kolom 'Nama Siswa'). Kolom kontrol dibiarkan
    kosong (diisi guru lewat aplikasi). Kolom STATUS sheet murid berisi catatan bebas dan diabaikan."""
    peta = _peta_judul(ws_siswa)
    wajib = ('nama', 'kelas', 'nama du/di')
    if any(k not in peta for k in wajib):
        raise ValueError('Sheet DATA SISWA harus punya kolom NAMA, KELAS, dan Nama DU/DI')

    def sel(baris, judul):
        i = peta.get(judul)
        return _spasi(_teks(baris[i])) if i is not None and i < len(baris) else ''

    peringatan, murid, tempat, dilaporkan = [], [], {}, set()
    for no, baris in enumerate(ws_siswa.iter_rows(min_row=2, values_only=True), start=2):
        nama = sel(baris, 'nama')
        if not nama:
            continue
        d = {k: '' for k in JUDUL_MURID.values()}
        d.update(nama=nama, kelas=sel(baris, 'kelas'), tempat=sel(baris, 'nama du/di'), baris=no)
        murid.append(d)
        pendamping = sel(baris, 'narahubung du/di')
        if pendamping and sel(baris, 'jabatan'):
            pendamping += ' (%s)' % sel(baris, 'jabatan')
        info = {'alamat': sel(baris, 'alamat'), 'kontak': sel(baris, 'kontak narahubung du/di'),
                'pendamping': pendamping}
        if not d['tempat']:
            continue
        ada = tempat.setdefault(d['tempat'], {'alamat': '', 'kontak': '', 'pendamping': ''})
        beda = False
        for k, v in info.items():
            if v and not ada[k]:
                ada[k] = v
            elif v and ada[k] != v:
                beda = True
        if beda and d['tempat'] not in dilaporkan:
            dilaporkan.add(d['tempat'])
            peringatan.append('tempat "%s": data alamat/kontak berbeda antar murid; dipakai isian pertama yang terisi'
                              % d['tempat'])

    # Pembagian pembimbing -> guru per murid
    pb = _peta_judul(ws_bagi)
    ig, im = pb.get('nama guru pembimbing'), pb.get('nama siswa')
    if ig is None or im is None:
        raise ValueError('Sheet PEMBAGIAN PEMBIMBING harus punya kolom "Nama Guru Pembimbing" dan "Nama Siswa"')
    oleh_nama = {}
    for m in murid:
        oleh_nama.setdefault(_kunci_nama(m['nama']), m)
    sudah = {}
    guru = ''
    for no, baris in enumerate(ws_bagi.iter_rows(min_row=2, values_only=True), start=2):
        g = _spasi(_teks(baris[ig])) if ig < len(baris) else ''
        if g and not g.lower().startswith('jumlah'):
            guru = g
        nama = _spasi(_teks(baris[im])) if im < len(baris) else ''
        if not nama or nama.isdigit():
            continue
        m = oleh_nama.get(_kunci_nama(nama))
        if m is None:
            sisa = [k for k, v in oleh_nama.items() if id(v) not in sudah]
            dekat = difflib.get_close_matches(_kunci_nama(nama), sisa, n=1, cutoff=0.9)
            if dekat:
                m = oleh_nama[dekat[0]]
                peringatan.append('PEMBAGIAN PEMBIMBING baris %d: nama hampir sama, dicocokkan dengan DATA SISWA baris %d'
                                  % (no, m['baris']))
        if m is None:
            peringatan.append('PEMBAGIAN PEMBIMBING baris %d: murid tidak ada di DATA SISWA (diabaikan)' % no)
            continue
        if id(m) in sudah:
            peringatan.append('PEMBAGIAN PEMBIMBING baris %d: murid sudah dibagi pada baris %d; dipakai yang terakhir'
                              % (no, sudah[id(m)]))
        sudah[id(m)] = no
        m['guru'] = guru
    return {'murid': murid, 'kejadian': [], 'tempat': tempat, 'peringatan': peringatan}


def tambah_info_tempat(data, master):
    """Isi alamat/kontak/pendamping tempat di `data` dari data master (nama tempat dicocokkan tanpa
    memperhatikan huruf besar/kecil dan spasi). -> daftar nama tempat yang tidak ditemukan di master."""
    dari_master = {_kunci_nama(t): v for t, v in master.get('tempat', {}).items()}
    tak_cocok = []
    for t in sorted({m['tempat'] for m in data['murid'] if m['tempat']}):
        info = dari_master.get(_kunci_nama(t))
        if info:
            data.setdefault('tempat', {})[t] = dict(info)
        else:
            tak_cocok.append(t)
    return tak_cocok


def buang_tanpa_guru(data):
    """-> (data baru tanpa murid yang belum punya guru, daftar nomor barisnya)."""
    dilewati = [m['baris'] for m in data['murid'] if not m['guru']]
    baru = dict(data, murid=[m for m in data['murid'] if m['guru']])
    return baru, dilewati


def validasi_lembar(data):
    """-> (galat, peringatan). Semua pesan memuat nomor baris dan TIDAK memuat nama murid."""
    galat, peringatan = [], list(data.get('peringatan', []))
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
        if k['kelas']:
            if (k['nama'].lower(), k['kelas'].lower()) not in kunci_murid:
                galat.append('kejadian baris %d: murid (nama + kelas) tidak ada di lembar murid' % no)
        else:
            sama = sum(1 for nama, _ in kunci_murid if nama == k['nama'].lower())
            if sama == 0:
                galat.append('kejadian baris %d: murid tidak ada di lembar murid' % no)
            elif sama > 1:
                galat.append('kejadian baris %d: ada lebih dari satu murid bernama itu; isi kolom Kelas' % no)
    kosong = sum(1 for m in data['murid'] if not m['status_pkl'])
    if 0 < kosong < len(data['murid']):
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

    info = data.get('tempat', {})
    tempat = [[t, info.get(t, {}).get('alamat', ''), info.get(t, {}).get('kontak', ''),
               info.get(t, {}).get('pendamping', '')] for t in sorted({m['tempat'] for m in data['murid']})]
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
create temp table _tempat (nama text, alamat text, kontak text, pendamping text);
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
""" % (_nilai(tempat), _nilai(baris_akun), _nilai(murid))
    if kej:
        sql += "insert into _kejadian values\n%s;\n" % _nilai(kej)

    sql += """
-- 1) Tempat PKL
insert into public.tempat_pkl (nama, alamat, kontak, pendamping)
select nama, nullif(alamat, ''), nullif(kontak, ''), nullif(pendamping, '') from _tempat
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
      raise notice 'dilewati (akun sudah ada): %', a.username;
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
  raise notice 'Akun baru: %', baru;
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
join public.siswa s on s.nama = k.nama and (k.kelas = '' or s.kelas = k.kelas)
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
    ap.add_argument('--info-tempat', default='', help='berkas master (.xlsx) sebagai sumber alamat/kontak tempat PKL')
    ap.add_argument('--lewati-tanpa-guru', action='store_true',
                    help='lewati murid yang belum punya guru (dilaporkan per nomor baris) alih-alih berhenti')
    ap.add_argument('--keluar', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hasil'),
                    help='folder hasil (bawaan: supabase/impor/hasil)')
    arg = ap.parse_args(argv)

    try:
        panitia = _baca_panitia(arg.panitia)
        data = baca_lembar(arg.berkas)
    except (ValueError, OSError) as e:
        print('GAGAL:', e)
        return 1
    if arg.info_tempat:
        try:
            tak_cocok = tambah_info_tempat(data, baca_lembar(arg.info_tempat))
        except (ValueError, OSError) as e:
            print('GAGAL membaca --info-tempat:', e)
            return 1
        if tak_cocok:
            print('Tempat tanpa alamat/kontak (tidak ada di master): %d (%s)' % (len(tak_cocok), '; '.join(tak_cocok)))
    if arg.lewati_tanpa_guru:
        data, dilewati = buang_tanpa_guru(data)
        if dilewati:
            print('Dilewati (belum punya guru, tambahkan lewat aplikasi/SQL nanti): baris %s' % ', '.join(map(str, dilewati)))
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
    terisi = sum(1 for m in data['murid'] if any(m[k] for k in KOLOM_PILIHAN + ('kendala', 'tindak_lanjut')))
    print('Kolom kontrol terisi pada %d murid; sisanya kosong untuk diisi guru/panitia di aplikasi.' % terisi)
    print('SQL          :', os.path.join(arg.keluar, 'impor-lembar.sql'))
    print('Daftar sandi :', os.path.join(arg.keluar, 'daftar-sandi.csv'))
    print('Hapus kedua berkas itu setelah SQL dijalankan dan sandi dibagikan.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
