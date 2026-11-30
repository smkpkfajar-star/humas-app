#!/usr/bin/env python3
"""Impor massal akun siswa & pembimbing PKL dari Excel/CSV menjadi satu berkas SQL.

Pemakaian:
    python supabase/impor/impor_akun.py data-akun.xlsx
    python supabase/impor/impor_akun.py --templat        # buat templat-akun.xlsx

Hasil (di supabase/impor/hasil/, TIDAK ikut git):
    impor-akun.sql     -> tempel & Run di Supabase SQL Editor
    daftar-sandi.csv   -> ID masuk + kata sandi untuk dibagikan ke pengguna

Skrip ini tidak memerlukan service_role key. Hapus kedua berkas hasil setelah dipakai:
keduanya memuat kata sandi.
"""
import argparse
import csv
import os
import secrets
import sys

DOMAIN = '@pkl.humas.local'
PRODI = {'DKV', 'RPL', 'TITL', 'TSM', 'TKR'}
PERAN = {'siswa', 'pembimbing'}
KOLOM = ['peran', 'nomor_induk', 'nama', 'prodi', 'pembimbing', 'sandi']
WAJIB = ['peran', 'nomor_induk', 'nama']
ALIAS = {'nis': 'nomor_induk', 'nip': 'nomor_induk', 'nis/nip': 'nomor_induk', 'nis_nip': 'nomor_induk',
         'nomor': 'nomor_induk', 'kata_sandi': 'sandi', 'password': 'sandi'}
HURUF_SANDI = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
SANDI_MIN = 8


def normalisasi_id(s):
    """Sama dengan PKLAuth.emailDariId di browser (pangkas, huruf kecil, spasi -> '-')."""
    bersih = '-'.join(str(s if s is not None else '').strip().lower().split())
    if not bersih:
        raise ValueError('ID kosong')
    return bersih


def _teks(v):
    if v is None:
        return ''
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return str(v).strip()


def _sandi_acak(panjang=10):
    return ''.join(secrets.choice(HURUF_SANDI) for _ in range(panjang))


def baca_baris(path):
    """Baca .xlsx / .csv -> daftar dict dengan kunci KOLOM. Baris kosong dilewati."""
    ext = os.path.splitext(path)[1].lower()
    if ext in ('.xlsx', '.xlsm'):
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
    hilang = [k for k in WAJIB if k not in kepala]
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
    """-> (akun_sah, galat, peringatan). Nomor baris = nomor di Excel (judul = baris 1)."""
    akun, galat, peringatan = [], [], []
    terlihat = {}
    ada_di_file = set()
    for i, b in enumerate(baris):
        no = i + 2
        try:
            ada_di_file.add(normalisasi_id(b['nomor_induk']))
        except ValueError:
            pass

    for i, b in enumerate(baris):
        no = i + 2
        sebelum = len(galat)
        peran = _teks(b.get('peran')).lower()
        nama = _teks(b.get('nama'))
        prodi = _teks(b.get('prodi')).upper()
        sandi = _teks(b.get('sandi'))
        pem = _teks(b.get('pembimbing'))
        id_ = ''
        try:
            id_ = normalisasi_id(_teks(b.get('nomor_induk')))
        except ValueError:
            galat.append('baris %d: nomor induk (NIS/NIP) wajib diisi' % no)
        if peran not in PERAN:
            galat.append('baris %d: peran harus "siswa" atau "pembimbing" (tertulis: "%s")' % (no, peran))
        if not nama:
            galat.append('baris %d: nama wajib diisi' % no)
        if prodi and prodi not in PRODI:
            galat.append('baris %d: prodi "%s" tidak dikenal (pilihan: %s)' % (no, prodi, ', '.join(sorted(PRODI))))
        if sandi and len(sandi) < SANDI_MIN:
            galat.append('baris %d: kata sandi minimal %d karakter' % (no, SANDI_MIN))
        if id_:
            if id_ in terlihat:
                galat.append('baris %d: nomor induk "%s" ganda (sudah ada di baris %d)' % (no, id_, terlihat[id_]))
            else:
                terlihat[id_] = no
        if len(galat) > sebelum:
            continue

        if peran == 'pembimbing':
            pem = ''
        elif pem:
            pem = normalisasi_id(pem)
            if pem not in ada_di_file:
                peringatan.append('baris %d: pembimbing "%s" tidak ada di berkas ini; dicari di database saat SQL dijalankan' % (no, pem))
        akun.append({'peran': peran, 'id': id_, 'nama': nama, 'prodi': prodi, 'pembimbing': pem,
                     'sandi': sandi or _sandi_acak(), 'sandi_dibuat': not sandi})
    return akun, galat, peringatan


def _q(s):
    return "'" + str(s).replace("'", "''") + "'"


def buat_sql(akun):
    nilai = ',\n'.join('  (%s, %s, %s, %s, %s, %s, %s)' % (
        _q(a['peran']), _q(a['id']), _q(a['id'] + DOMAIN), _q(a['nama']), _q(a['prodi']),
        _q(a['pembimbing']), _q(a['sandi'])) for a in akun)
    return """-- ==========================================================================
-- IMPOR AKUN PKL (dibuat otomatis oleh supabase/impor/impor_akun.py)
-- Jalankan di Supabase -> SQL Editor, SETELAH schema.sql. Aman diulang:
-- akun yang sudah ada dilewati (kata sandinya TIDAK diubah).
-- Berkas ini memuat kata sandi: hapus setelah dipakai.
-- ==========================================================================

drop table if exists _impor;
create temp table _impor (
  peran text, id text, email text, nama text, prodi text, pembimbing text, sandi text
);
insert into _impor values
%s;

do $$
declare
  a record;
  v_id uuid;
  baru int := 0;
  lewat int := 0;
  tertaut int := 0;
begin
  for a in select * from _impor loop
    if exists (select 1 from auth.users where email = a.email) then
      lewat := lewat + 1;
      raise notice 'dilewati (sudah ada): %%', a.id;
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
    insert into public.profil (id, nama, peran, prodi, nomor_induk)
    values (v_id, a.nama, a.peran, nullif(a.prodi, ''), a.id);
    baru := baru + 1;
  end loop;

  -- Pasangan bimbingan (setelah semua profil ada, jadi urutan baris bebas)
  for a in select * from _impor where peran = 'siswa' and pembimbing <> '' loop
    insert into public.bimbingan (siswa_id, pembimbing_id)
    select s.id, p.id
    from public.profil s, public.profil p
    where s.nomor_induk = a.id and s.peran = 'siswa'
      and p.nomor_induk = a.pembimbing and p.peran = 'pembimbing'
    on conflict (siswa_id) do update set pembimbing_id = excluded.pembimbing_id;
    if found then
      tertaut := tertaut + 1;
    else
      raise notice 'PEMBIMBING TIDAK DITEMUKAN: %% (untuk siswa %%)', a.pembimbing, a.id;
    end if;
  end loop;

  raise notice 'Selesai: %% akun baru, %% dilewati, %% pasangan bimbingan.', baru, lewat, tertaut;
end $$;

drop table _impor;
""" % nilai


def tulis_templat(path):
    import openpyxl
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = 'Akun'
    ws.append(KOLOM)
    ws.append(['pembimbing', 'NIP-contoh-1', 'Contoh Pembimbing, S.Pd.', 'RPL', '', ''])
    ws.append(['siswa', '2324101', 'Contoh Siswa', 'RPL', 'NIP-contoh-1', ''])
    ws.append(['siswa', '2324102', 'Contoh Siswa Dua', 'RPL', 'NIP-contoh-1', ''])
    for k in 'ABCDEF':
        ws.column_dimensions[k].width = 26
    # Kolom nomor induk sebagai TEKS agar nol di depan (mis. NISN) tidak hilang.
    for baris in ws.iter_rows(min_row=2, min_col=2, max_col=2):
        for sel in baris:
            sel.number_format = '@'
    ket = wb.create_sheet('Petunjuk')
    for t in [
        'peran       : siswa atau pembimbing',
        'nomor_induk : NIS (siswa) atau NIP/nama pengguna (pembimbing). Dipakai untuk masuk. Tidak boleh ganda.',
        'nama        : nama lengkap',
        'prodi       : DKV, RPL, TITL, TSM, atau TKR (boleh kosong)',
        'pembimbing  : untuk siswa, isi nomor_induk pembimbingnya (boleh kosong). Kosongkan untuk pembimbing.',
        'sandi       : kosongkan agar dibuatkan acak (minimal 8 karakter bila diisi sendiri)',
        'Tip: format kolom nomor_induk sebagai Teks agar nol di depan tidak hilang.',
    ]:
        ket.append([t])
    ket.column_dimensions['A'].width = 110
    wb.save(path)


def main(argv=None):
    ap = argparse.ArgumentParser(description='Buat SQL impor akun PKL dari Excel/CSV')
    ap.add_argument('berkas', nargs='?', help='data akun (.xlsx atau .csv)')
    ap.add_argument('--keluar', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hasil'),
                    help='folder hasil (bawaan: supabase/impor/hasil)')
    ap.add_argument('--templat', action='store_true', help='buat templat-akun.xlsx lalu selesai')
    arg = ap.parse_args(argv)

    if arg.templat:
        tujuan = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'templat-akun.xlsx')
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

    akun, galat, peringatan = validasi(baris)
    for p in peringatan:
        print('Peringatan -', p)
    if galat:
        print('\n%d masalah ditemukan; perbaiki Excel lalu jalankan lagi (tidak ada berkas dibuat):' % len(galat))
        for g in galat:
            print('  -', g)
        return 1

    os.makedirs(arg.keluar, exist_ok=True)
    with open(os.path.join(arg.keluar, 'impor-akun.sql'), 'w', encoding='utf-8') as f:
        f.write(buat_sql(akun))
    with open(os.path.join(arg.keluar, 'daftar-sandi.csv'), 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.writer(f)
        w.writerow(['peran', 'id_masuk', 'nama', 'sandi'])
        for a in akun:
            w.writerow([a['peran'], a['id'], a['nama'], a['sandi']])
    n_s = sum(1 for a in akun if a['peran'] == 'siswa')
    print('OK: %d akun (%d siswa, %d pembimbing).' % (len(akun), n_s, len(akun) - n_s))
    print('SQL            :', os.path.join(arg.keluar, 'impor-akun.sql'))
    print('Daftar sandi   :', os.path.join(arg.keluar, 'daftar-sandi.csv'))
    print('Hapus kedua berkas itu setelah SQL dijalankan dan sandi dibagikan.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
