#!/usr/bin/env python3
"""Impor massal akun login KI (siswa, guru, admin) dari Excel/CSV menjadi satu berkas SQL.

Proyek Supabase sama dengan PKL, tabel terpisah (public.ki_profil; email @ki.humas.local). Skrip ini
tidak terhubung ke database dan tidak memerlukan service_role key: ia hanya membuat SQL yang Anda
jalankan sendiri di SQL Editor.

Pemakaian:
    python supabase/ki/impor_akun_ki.py --templat          # buat templat-akun-ki.csv
    python supabase/ki/impor_akun_ki.py data-siswa.xlsx    # atau .csv

Kolom: peran (siswa/guru/admin; kosong = siswa), id (NIS / NIP / nama pengguna), nama, kelas (opsional),
       sandi (opsional; kosong = dibuatkan acak 10 karakter, minimal 8 bila diisi).

Hasil (di supabase/ki/hasil/, TIDAK ikut git):
    impor-akun-ki.sql  -> tempel & Run di Supabase -> SQL Editor, setelah supabase/ki/schema.sql
    daftar-sandi.csv   -> ID masuk + kata sandi untuk dibagikan ke pemilik akun

Hapus kedua berkas hasil setelah dipakai: keduanya memuat kata sandi.
"""
import argparse
import csv
import datetime
import os
import re
import secrets
import sys

DOMAIN = '@ki.humas.local'
PERAN = {'siswa', 'guru', 'admin'}
KOLOM = ['peran', 'id', 'nama', 'kelas', 'sandi']
ALIAS = {'nis': 'id', 'nip': 'id', 'username': 'id', 'nama_pengguna': 'id', 'kata_sandi': 'sandi',
         'password': 'sandi', 'role': 'peran'}
HURUF_SANDI = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
SANDI_MIN = 8
POLA_ID = re.compile(r'^[a-z0-9][a-z0-9._-]*$')
AKAR = os.path.dirname(os.path.abspath(__file__))


def normalisasi_id(s):
    """Sama dengan KIAuth.emailDariId di browser (pangkas, huruf kecil, spasi -> '-')."""
    bersih = '-'.join(str(s if s is not None else '').strip().lower().split())
    if not bersih:
        raise ValueError('ID kosong')
    return bersih


def _teks(v):
    if v is None:
        return ''
    if isinstance(v, (datetime.datetime, datetime.date)):
        return v.strftime('%Y-%m-%d')
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return str(v).strip()


def _sandi_acak(panjang=10):
    return ''.join(secrets.choice(HURUF_SANDI) for _ in range(panjang))


def baca_baris(path):
    """Baca .xlsx / .csv -> daftar dict dengan kunci KOLOM. Baris kosong dilewati."""
    if os.path.splitext(path)[1].lower() in ('.xlsx', '.xlsm'):
        import openpyxl
        wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
        mentah = [list(r) for r in wb.worksheets[0].iter_rows(values_only=True)]
        wb.close()
    else:
        with open(path, encoding='utf-8-sig', newline='') as f:
            teks = f.read()
        pertama = teks.splitlines()[0] if teks.strip() else ''
        pemisah = ';' if pertama.count(';') > pertama.count(',') else ','
        mentah = list(csv.reader(teks.splitlines(), delimiter=pemisah))
    if not mentah:
        raise ValueError('Berkas kosong')
    kepala = []
    for h in mentah[0]:
        k = _teks(h).lower().replace(' ', '_')
        kepala.append(ALIAS.get(k, k))
    hilang = [k for k in ('id', 'nama') if k not in kepala]
    if hilang:
        raise ValueError('Kolom wajib tidak ada: ' + ', '.join(hilang) + '. Kolom yang dikenali: ' + ', '.join(KOLOM))
    hasil = []
    for r in mentah[1:]:
        nilai = {k: '' for k in KOLOM}
        for i, h in enumerate(kepala):
            if h in nilai and i < len(r):
                nilai[h] = _teks(r[i])
        if any(nilai.values()):
            hasil.append(nilai)
    return hasil


def validasi(baris):
    """-> (akun, galat). `akun` hanya berarti bila `galat` kosong. Nomor baris = nomor baris di Excel."""
    akun, galat, terlihat = [], [], {}
    for n, b in enumerate(baris, start=2):
        peran = (b['peran'] or 'siswa').lower()
        if peran not in PERAN:
            galat.append('baris %d: peran "%s" tidak dikenal (pakai siswa/guru/admin)' % (n, b['peran']))
            continue
        try:
            id_ = normalisasi_id(b['id'])
        except ValueError:
            galat.append('baris %d: id (NIS/NIP/nama pengguna) wajib diisi' % n)
            continue
        if not POLA_ID.match(id_):
            galat.append('baris %d: id "%s" hanya boleh huruf, angka, titik, garis bawah, dan strip' % (n, b['id']))
            continue
        if id_ in terlihat:
            galat.append('baris %d: id "%s" ganda (sudah ada di baris %d)' % (n, id_, terlihat[id_]))
            continue
        terlihat[id_] = n
        if not b['nama']:
            galat.append('baris %d: nama wajib diisi' % n)
            continue
        sandi = b['sandi']
        if sandi and len(sandi) < SANDI_MIN:
            galat.append('baris %d: kata sandi minimal %d karakter' % (n, SANDI_MIN))
            continue
        akun.append({'peran': peran, 'id': id_, 'nama': b['nama'], 'kelas': b['kelas'],
                     'sandi': sandi or _sandi_acak()})
    return akun, galat


def _q(s):
    return "'" + str(s).replace("'", "''") + "'"


def buat_sql(akun):
    nilai = ',\n'.join('  (%s)' % ', '.join(_q(x) for x in (
        a['peran'], a['id'], a['id'] + DOMAIN, a['nama'], a['kelas'], a['sandi'])) for a in akun)
    return """-- ==========================================================================
-- IMPOR AKUN KI (dibuat otomatis oleh supabase/ki/impor_akun_ki.py)
-- Jalankan di Supabase -> SQL Editor, SETELAH supabase/ki/schema.sql (membuat tabel ki_profil).
-- Aman diulang: akun yang sudah ada dilewati (tidak ditimpa). Berkas ini memuat kata sandi:
-- hapus setelah dipakai.
-- ==========================================================================

drop table if exists _impor;
create temp table _impor (peran text, id text, email text, nama text, kelas text, sandi text);
insert into _impor values
%s;

do $$
declare
  a record;
  v_id uuid;
  baru int := 0;
  lewat int := 0;
begin
  for a in select * from _impor loop
    if exists (select 1 from auth.users where email = a.email) then
      lewat := lewat + 1;
      raise notice 'dilewati (akun sudah ada): %%', a.id;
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
    insert into public.ki_profil (id, nama, peran, nomor_induk, kelas)
    values (v_id, a.nama, a.peran, a.id, nullif(a.kelas, ''));
    baru := baru + 1;
  end loop;
  raise notice 'Selesai: %% akun baru, %% dilewati.', baru, lewat;
end $$;

drop table _impor;
""" % nilai


def tulis_templat(path):
    with open(path, 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.writer(f)
        w.writerow(KOLOM)
        w.writerow(['siswa', '2324101', 'Contoh Siswa Satu', 'XI RPL 1', ''])
        w.writerow(['siswa', '2324102', 'Contoh Siswa Dua', 'XI RPL 1', ''])
        w.writerow(['guru', 'budi.santoso', 'Budi Santoso, S.Pd.', '', ''])


def main(argv=None):
    ap = argparse.ArgumentParser(description='Buat SQL impor akun KI dari Excel/CSV')
    ap.add_argument('berkas', nargs='?', help='data (.xlsx atau .csv)')
    ap.add_argument('--keluar', default=os.path.join(AKAR, 'hasil'), help='folder hasil (bawaan: supabase/ki/hasil)')
    ap.add_argument('--templat', action='store_true', help='buat templat-akun-ki.csv lalu selesai')
    arg = ap.parse_args(argv)

    if arg.templat:
        tujuan = os.path.join(AKAR, 'templat-akun-ki.csv')
        tulis_templat(tujuan)
        print('Templat dibuat:', tujuan)
        return 0
    if not arg.berkas:
        ap.error('sebutkan berkas Excel/CSV, atau pakai --templat')
    try:
        baris = baca_baris(arg.berkas)
    except (ValueError, OSError) as e:
        print('GAGAL membaca berkas:', e)
        return 1
    if not baris:
        print('GAGAL: tidak ada baris data.')
        return 1
    akun, galat = validasi(baris)
    if galat:
        print('%d masalah ditemukan; perbaiki berkasnya lalu jalankan lagi (tidak ada berkas dibuat):' % len(galat))
        for g in galat:
            print('  -', g)
        return 1

    os.makedirs(arg.keluar, exist_ok=True)
    with open(os.path.join(arg.keluar, 'impor-akun-ki.sql'), 'w', encoding='utf-8') as f:
        f.write(buat_sql(akun))
    with open(os.path.join(arg.keluar, 'daftar-sandi.csv'), 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.writer(f)
        w.writerow(['peran', 'id_masuk', 'nama', 'kelas', 'sandi'])
        for a in akun:
            w.writerow([a['peran'], a['id'], a['nama'], a['kelas'], a['sandi']])
    print('OK: %d akun.' % len(akun))
    print('SQL          :', os.path.join(arg.keluar, 'impor-akun-ki.sql'))
    print('Daftar sandi :', os.path.join(arg.keluar, 'daftar-sandi.csv'))
    print('Hapus kedua berkas itu setelah SQL dijalankan dan sandi dibagikan.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
