#!/usr/bin/env python3
"""Impor massal PKL dari Excel/CSV menjadi satu berkas SQL.

  - baris `pembimbing` -> AKUN login: masuk dengan `username` (nama pengguna) + kata sandi
  - baris `siswa`      -> DATA di tabel `siswa` (tanpa akun, identitas = `nis`), ditugaskan ke satu
                          pembimbing (kolom `pembimbing` berisi username-nya) beserta tempat PKL dan periode

Pemakaian:
    python supabase/impor/impor_akun.py data-akun.xlsx
    python supabase/impor/impor_akun.py --templat        # buat templat-akun.xlsx

Hasil (di supabase/impor/hasil/, TIDAK ikut git):
    impor-akun.sql     -> tempel & Run di Supabase SQL Editor (setelah migrasi-monitoring.sql)
    daftar-sandi.csv   -> ID masuk + kata sandi PEMBIMBING untuk dibagikan

Skrip ini tidak memerlukan service_role key. Hapus kedua berkas hasil setelah dipakai:
keduanya memuat kata sandi.
"""
import argparse
import csv
import datetime
import os
import secrets
import sys

DOMAIN = '@pkl.humas.local'
PRODI = {'DKV', 'RPL', 'TITL', 'TSM', 'TKR'}
PERAN = {'siswa', 'pembimbing'}
KOLOM = ['peran', 'username', 'nis', 'nama', 'kelas', 'prodi', 'pembimbing', 'sandi',
         'tempat_nama', 'tempat_alamat', 'tempat_kontak', 'tempat_pendamping',
         'periode_mulai', 'periode_selesai']
KOLOM_SISWA_SAJA = ['kelas', 'pembimbing', 'tempat_nama', 'tempat_alamat', 'tempat_kontak',
                    'tempat_pendamping', 'periode_mulai', 'periode_selesai']
WAJIB = ['peran', 'nama']
ALIAS = {'nama_pengguna': 'username', 'user': 'username', 'kata_sandi': 'sandi', 'password': 'sandi',
         'dudi': 'tempat_nama', 'tempat_pkl': 'tempat_nama', 'mulai': 'periode_mulai',
         'selesai': 'periode_selesai'}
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
    if isinstance(v, (datetime.datetime, datetime.date)):
        return v.strftime('%Y-%m-%d')
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return str(v).strip()


def _sandi_acak(panjang=10):
    return ''.join(secrets.choice(HURUF_SANDI) for _ in range(panjang))


def _tanggal(t):
    """'YYYY-MM-DD' -> date; ValueError bila format lain atau tanggal mustahil."""
    if len(t) != 10:
        raise ValueError(t)
    return datetime.datetime.strptime(t, '%Y-%m-%d').date()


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
    if 'username' not in kepala and 'nis' not in kepala:
        hilang.append('username (pembimbing) dan/atau nis (siswa)')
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
    pembimbing_di_file = set()
    for b in baris:
        if _teks(b.get('peran')).lower() == 'pembimbing':
            try:
                pembimbing_di_file.add(normalisasi_id(_teks(b.get('username'))))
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
        mulai = _teks(b.get('periode_mulai'))
        selesai = _teks(b.get('periode_selesai'))
        id_ = ''
        if peran in PERAN:
            kolom_id, nama_id = ('username', 'username (nama pengguna untuk masuk)') if peran == 'pembimbing'                 else ('nis', 'NIS')
            try:
                id_ = normalisasi_id(_teks(b.get(kolom_id)))
            except ValueError:
                galat.append('baris %d: %s wajib diisi' % (no, nama_id))
        if peran not in PERAN:
            galat.append('baris %d: peran harus "siswa" atau "pembimbing" (tertulis: "%s")' % (no, peran))
        if not nama:
            galat.append('baris %d: nama wajib diisi' % no)
        if prodi and prodi not in PRODI:
            galat.append('baris %d: prodi "%s" tidak dikenal (pilihan: %s)' % (no, prodi, ', '.join(sorted(PRODI))))
        if id_:
            kunci = (peran, id_)
            if kunci in terlihat:
                galat.append('baris %d: %s "%s" ganda (sudah ada di baris %d)' % (
                    no, 'username' if peran == 'pembimbing' else 'NIS', id_, terlihat[kunci]))
            else:
                terlihat[kunci] = no

        if peran == 'pembimbing':
            if sandi and len(sandi) < SANDI_MIN:
                galat.append('baris %d: kata sandi minimal %d karakter' % (no, SANDI_MIN))
        elif peran == 'siswa':
            if not pem:
                galat.append('baris %d: siswa wajib punya pembimbing (isi kolom pembimbing dengan username pembimbingnya)' % no)
            d_mulai = d_selesai = None
            for nama_kolom, nilai in (('periode_mulai', mulai), ('periode_selesai', selesai)):
                if not nilai:
                    continue
                try:
                    d = _tanggal(nilai)
                except ValueError:
                    galat.append('baris %d: %s "%s" harus berformat YYYY-MM-DD (contoh 2026-07-01)' % (no, nama_kolom, nilai))
                    continue
                if nama_kolom == 'periode_mulai':
                    d_mulai = d
                else:
                    d_selesai = d
            if d_mulai and d_selesai and d_selesai < d_mulai:
                galat.append('baris %d: periode_selesai tidak boleh sebelum periode_mulai' % no)
        if len(galat) > sebelum:
            continue

        if peran == 'pembimbing':
            rinci = {k: '' for k in KOLOM_SISWA_SAJA}
            sandi_akhir, dibuat = (sandi or _sandi_acak()), not sandi
        else:
            pem = normalisasi_id(pem)
            if pem not in pembimbing_di_file:
                peringatan.append('baris %d: pembimbing "%s" tidak ada di berkas ini; dicari di database saat SQL dijalankan' % (no, pem))
            rinci = {k: _teks(b.get(k)) for k in KOLOM_SISWA_SAJA}
            rinci['pembimbing'] = pem
            sandi_akhir, dibuat = '', False
        akun.append(dict(rinci, peran=peran, id=id_, nama=nama, prodi=prodi, sandi=sandi_akhir, sandi_dibuat=dibuat))
    return akun, galat, peringatan


def _q(s):
    return "'" + str(s).replace("'", "''") + "'"


def buat_sql(akun):
    nilai = ',\n'.join('  (%s)' % ', '.join(_q(x) for x in (
        a['peran'], a['id'], (a['id'] + DOMAIN if a['peran'] == 'pembimbing' else ''), a['nama'], a['kelas'], a['prodi'], a['pembimbing'], a['sandi'],
        a['tempat_nama'], a['tempat_alamat'], a['tempat_kontak'], a['tempat_pendamping'],
        a['periode_mulai'], a['periode_selesai'])) for a in akun)
    return """-- ==========================================================================
-- IMPOR PKL (dibuat otomatis oleh supabase/impor/impor_akun.py)
-- Jalankan di Supabase -> SQL Editor, SETELAH schema.sql dan migrasi-monitoring.sql.
-- Aman diulang: pembimbing/siswa yang sudah ada dilewati (tidak ditimpa).
-- Pembimbing = AKUN login; siswa = DATA (tanpa akun). Berkas ini memuat kata sandi
-- pembimbing: hapus setelah dipakai.
-- ==========================================================================

drop table if exists _impor;
create temp table _impor (
  peran text, id text, email text, nama text, kelas text, prodi text, pembimbing text, sandi text,
  tempat_nama text, tempat_alamat text, tempat_kontak text, tempat_pendamping text,
  periode_mulai text, periode_selesai text
);
insert into _impor values
%s;

do $$
declare
  a record;
  v_id uuid;
  akun_baru int := 0;
  siswa_baru int := 0;
  lewat int := 0;
begin
  -- 1) Pembimbing: akun login
  for a in select * from _impor where peran = 'pembimbing' loop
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
    insert into public.profil (id, nama, peran, prodi, nomor_induk)
    values (v_id, a.nama, 'pembimbing', nullif(a.prodi, ''), a.id);
    akun_baru := akun_baru + 1;
  end loop;

  -- 2) Siswa: data, ditugaskan ke pembimbing (dicari dari nomor induk)
  for a in select * from _impor where peran = 'siswa' loop
    if exists (select 1 from public.siswa where nis = a.id) then
      lewat := lewat + 1;
      raise notice 'dilewati (siswa sudah ada, penugasan tidak ditimpa): %%', a.id;
      continue;
    end if;
    select id into v_id from public.profil where nomor_induk = a.pembimbing and peran = 'pembimbing';
    if v_id is null then
      raise notice 'PEMBIMBING TIDAK DITEMUKAN: %% (siswa %% dilewati)', a.pembimbing, a.id;
      continue;
    end if;
    insert into public.siswa (nis, nama, kelas, prodi, pembimbing_id, tempat_nama, tempat_alamat,
                              tempat_kontak, tempat_pendamping, periode_mulai, periode_selesai)
    values (a.id, a.nama, nullif(a.kelas, ''), nullif(a.prodi, ''), v_id, nullif(a.tempat_nama, ''),
            nullif(a.tempat_alamat, ''), nullif(a.tempat_kontak, ''), nullif(a.tempat_pendamping, ''),
            nullif(a.periode_mulai, '')::date, nullif(a.periode_selesai, '')::date)
    on conflict (nis) do nothing;
    siswa_baru := siswa_baru + 1;
  end loop;

  raise notice 'Selesai: %% akun pembimbing baru, %% siswa baru, %% dilewati.', akun_baru, siswa_baru, lewat;
end $$;

drop table _impor;
""" % nilai


def tulis_templat(path):
    import openpyxl
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = 'Akun'
    ws.append(KOLOM)
    contoh = {k: '' for k in KOLOM}
    ws.append([dict(contoh, peran='pembimbing', username='budi.santoso', nama='Contoh Pembimbing, S.Pd.', prodi='RPL')[k] for k in KOLOM])
    siswa_dasar = dict(contoh, peran='siswa', kelas='XII RPL 1', prodi='RPL', pembimbing='budi.santoso',
                       tempat_nama='PT Contoh Teknologi', tempat_alamat='Jl. Contoh No. 1, Yogyakarta',
                       tempat_kontak='0274-000001', tempat_pendamping='Bpk. Pendamping',
                       periode_mulai='2026-07-01', periode_selesai='2026-12-31')
    ws.append([dict(siswa_dasar, nis='2324101', nama='Contoh Siswa')[k] for k in KOLOM])
    ws.append([dict(siswa_dasar, nis='2324102', nama='Contoh Siswa Dua')[k] for k in KOLOM])
    for n, _ in enumerate(KOLOM):
        ws.column_dimensions[openpyxl.utils.get_column_letter(n + 1)].width = 24
    # Kolom nomor induk, pembimbing, dan tanggal sebagai TEKS (nol di depan & format tanggal tidak berubah).
    for nama_kolom in ('username', 'nis', 'pembimbing', 'periode_mulai', 'periode_selesai'):
        kol = KOLOM.index(nama_kolom) + 1
        for baris in ws.iter_rows(min_row=2, min_col=kol, max_col=kol):
            for sel in baris:
                sel.number_format = '@'
    ket = wb.create_sheet('Petunjuk')
    for t in [
        'peran            : pembimbing (dibuatkan AKUN login) atau siswa (hanya DATA, tanpa akun)',
        'username         : WAJIB untuk pembimbing = nama pengguna untuk masuk (huruf/angka/titik, tanpa spasi, mis. budi.santoso). Tidak boleh ganda. Kosongkan untuk siswa.',
        'nis              : WAJIB untuk siswa = NIS (hanya identitas, siswa tidak masuk). Tidak boleh ganda. Kosongkan untuk pembimbing.',
        'nama             : nama lengkap',
        'kelas            : kelas siswa, mis. XII RPL 1 (boleh kosong)',
        'prodi            : DKV, RPL, TITL, TSM, atau TKR (boleh kosong)',
        'pembimbing       : WAJIB untuk siswa = username pembimbingnya. Kosongkan untuk pembimbing.',
        'sandi            : hanya untuk pembimbing; kosongkan agar dibuatkan acak (minimal 8 karakter bila diisi)',
        'tempat_nama      : nama tempat PKL (DUDI); tempat_alamat, tempat_kontak, tempat_pendamping: opsional',
        'periode_mulai/selesai : format YYYY-MM-DD (contoh 2026-07-01), boleh kosong',
        'Tip: format kolom username, nis, pembimbing, dan tanggal sebagai Teks agar tidak berubah.',
        'Siswa yang NIS-nya sudah ada di database dilewati: penugasan tidak ditimpa. Ubah lewat dashboard.',
    ]:
        ket.append([t])
    ket.column_dimensions['A'].width = 120
    wb.save(path)


def main(argv=None):
    ap = argparse.ArgumentParser(description='Buat SQL impor PKL dari Excel/CSV')
    ap.add_argument('berkas', nargs='?', help='data (.xlsx atau .csv)')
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
            if a['peran'] == 'pembimbing':
                w.writerow([a['peran'], a['id'], a['nama'], a['sandi']])
    n_p = sum(1 for a in akun if a['peran'] == 'pembimbing')
    print('OK: %d baris (%d pembimbing = akun, %d siswa = data).' % (len(akun), n_p, len(akun) - n_p))
    print('SQL            :', os.path.join(arg.keluar, 'impor-akun.sql'))
    print('Daftar sandi   :', os.path.join(arg.keluar, 'daftar-sandi.csv'), '(hanya pembimbing)')
    print('Hapus kedua berkas itu setelah SQL dijalankan dan sandi dibagikan.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
