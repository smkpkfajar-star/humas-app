#!/usr/bin/env python3
"""Impor akun, kelas, murid, dan penempatan PKL (skema terpadu) dari Excel/CSV menjadi satu berkas SQL.

Skrip ini tidak terhubung ke database dan tidak memerlukan service_role key: ia hanya membuat SQL
yang Anda jalankan sendiri di Supabase SQL Editor, SETELAH supabase/skema/01-inti.sql .. 04-fungsi.sql.

Pemakaian:
    python supabase/skema/impor/impor_skema.py --templat          # tulis empat CSV contoh ke templat/
    python supabase/skema/impor/impor_skema.py data.xlsx          # lembar Akun, Kelas, Murid, Penempatan
    python supabase/skema/impor/impor_skema.py folder-csv/        # Akun.csv, Kelas.csv, Murid.csv, Penempatan.csv

Lembar (semua boleh tidak ada / kosong; rujukan antarlembar tetap diperiksa):
    Akun       nomor_induk, nama, peran (admin/guru/siswa; kosong = siswa),
               sandi (kosong = acak 10 karakter; minimal 8 bila diisi).
               Saat pemasangan pertama lembar Akun wajib memuat minimal satu akun admin
               (laporan impor memberi 'peringatan' bila database belum punya admin).
    Kelas     tahun_ajaran (2026/2027), nama, tingkat (10/11/12), jurusan, wali (nomor_induk guru)
    Murid      nis (boleh kosong), nama, jurusan, kelas, akun (nomor_induk akun siswa), tahun_ajaran (opsional)
    Penempatan nis_atau_nama, kelas, guru (nomor_induk guru), tempat, mulai, selesai, tahun_ajaran (opsional)

Hasil (bawaan di supabase/skema/impor/hasil/, TIDAK ikut git):
    impor-skema.sql   -> tempel & Run di Supabase -> SQL Editor
    daftar-sandi.csv  -> nomor induk + kata sandi untuk dibagikan ke pemilik akun

Pernyataan terakhir SQL adalah `select` laporan impor yang tampil di grid hasil SQL Editor: baca
seluruhnya. Akun berstatus 'dilewati-sudah-ada' sudah ada di database; sandinya di daftar-sandi.csv
TIDAK berlaku (sandi lama tetap).

Hapus kedua berkas hasil setelah dipakai: keduanya memuat kata sandi.
"""
import argparse
import csv
import datetime
import os
import re
import secrets
import sys

DOMAIN = '@humas.local'
PERAN = ('admin', 'guru', 'siswa')
TINGKAT = ('10', '11', '12')
HURUF_SANDI = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
SANDI_MIN = 8
POLA_ID = re.compile(r'^[a-z0-9][a-z0-9._-]{1,40}$')  # sama dengan app_akun_buat
POLA_TA = re.compile(r'^(\d{4})/(\d{4})$')
AKAR = os.path.dirname(os.path.abspath(__file__))

LEMBAR = ('Akun', 'Kelas', 'Murid', 'Penempatan')
KOLOM = {
    'Akun': ['nomor_induk', 'nama', 'peran', 'sandi'],
    'Kelas': ['tahun_ajaran', 'nama', 'tingkat', 'jurusan', 'wali'],
    'Murid': ['nis', 'nama', 'jurusan', 'kelas', 'akun', 'tahun_ajaran'],
    'Penempatan': ['nis_atau_nama', 'kelas', 'guru', 'tempat', 'mulai', 'selesai', 'tahun_ajaran'],
}
WAJIB = {
    'Akun': ['nomor_induk', 'nama'],
    'Kelas': ['tahun_ajaran', 'nama', 'tingkat'],
    'Murid': ['nama', 'kelas'],
    'Penempatan': ['nis_atau_nama', 'kelas', 'guru', 'tempat'],
}
ALIAS = {
    'Akun': {'id': 'nomor_induk', 'nip': 'nomor_induk', 'nis': 'nomor_induk', 'username': 'nomor_induk',
             'nama_pengguna': 'nomor_induk', 'kata_sandi': 'sandi', 'password': 'sandi', 'role': 'peran'},
    'Kelas': {'tahun': 'tahun_ajaran', 'kelas': 'nama', 'wali_kelas': 'wali'},
    'Murid': {'nama_murid': 'nama', 'nama_siswa': 'nama', 'akun_siswa': 'akun'},
    'Penempatan': {'nis': 'nis_atau_nama', 'nama': 'nis_atau_nama', 'murid': 'nis_atau_nama',
                   'pembimbing': 'guru', 'tempat_pkl': 'tempat', 'dudi': 'tempat',
                   'tanggal_mulai': 'mulai', 'tanggal_selesai': 'selesai'},
}

KENDALI = re.compile(r'[\x00-\x1f\x7f]+')


def normalisasi_id(s):
    """Pangkas, huruf kecil, spasi -> '-'. Kosong -> ValueError."""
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
    return ' '.join(KENDALI.sub(' ', str(v)).split())


def _tanggal(v):
    """Tanggal (YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, atau datetime Excel) -> 'YYYY-MM-DD'."""
    if isinstance(v, (datetime.datetime, datetime.date)):
        return v.strftime('%Y-%m-%d')
    s = _teks(v)
    for pola in ('%Y-%m-%d', '%d/%m/%Y', '%d-%m-%Y', '%Y-%m-%d %H:%M:%S'):
        try:
            return datetime.datetime.strptime(s, pola).strftime('%Y-%m-%d')
        except ValueError:
            pass
    raise ValueError('tanggal tidak dikenali: %s' % s)


def _sandi_acak(panjang=10):
    return ''.join(secrets.choice(HURUF_SANDI) for _ in range(panjang))


# ---------------------------------------------------------------------------
# Membaca berkas
# ---------------------------------------------------------------------------

def _baca_csv(path):
    with open(path, encoding='utf-8-sig', newline='') as f:
        teks = f.read()
    pertama = teks.splitlines()[0] if teks.strip() else ''
    pemisah = ';' if pertama.count(';') > pertama.count(',') else ','
    return list(csv.reader(teks.splitlines(), delimiter=pemisah))


def _ke_baris(nama, mentah):
    """Baris mentah (baris 1 = kepala) -> daftar dict berkunci KOLOM[nama] + '_baris' (nomor baris Excel)."""
    if not mentah:
        return []
    kepala = []
    for h in mentah[0]:
        k = _teks(h).lower().replace(' ', '_')
        kepala.append(ALIAS[nama].get(k, k))
    hasil = []
    for n, r in enumerate(mentah[1:], start=2):
        nilai = {k: '' for k in KOLOM[nama]}
        for i, h in enumerate(kepala):
            if h in nilai and i < len(r) and not nilai[h]:
                nilai[h] = _teks(r[i])
        if any(nilai.values()):
            nilai['_baris'] = n
            hasil.append(nilai)
    if hasil:
        hilang = [k for k in WAJIB[nama] if k not in kepala]
        if hilang:
            raise ValueError('Lembar %s: kolom wajib tidak ada: %s. Kolom yang dikenali: %s'
                             % (nama, ', '.join(hilang), ', '.join(KOLOM[nama])))
    return hasil


def baca_lembar(path):
    """Baca .xlsx (lembar Akun/Kelas/Murid/Penempatan) atau folder CSV -> {lembar: [baris]}.

    Lembar yang tidak ada dianggap kosong. Baris kosong dilewati; nomor baris Excel disimpan di '_baris'."""
    mentah = {}
    if os.path.isdir(path):
        berkas = {f.lower(): os.path.join(path, f) for f in os.listdir(path)}
        for nama in LEMBAR:
            p = berkas.get(nama.lower() + '.csv')
            if p:
                mentah[nama] = _baca_csv(p)
    elif os.path.splitext(path)[1].lower() in ('.xlsx', '.xlsm'):
        import openpyxl
        wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
        try:
            ada = {ws.title.strip().lower(): ws for ws in wb.worksheets}
            for nama in LEMBAR:
                ws = ada.get(nama.lower())
                if ws is not None:
                    mentah[nama] = [list(r) for r in ws.iter_rows(values_only=True)]
        finally:
            wb.close()
    else:
        raise ValueError('Masukan harus berkas .xlsx atau folder berisi Akun.csv, Kelas.csv, Murid.csv, Penempatan.csv')
    return {nama: _ke_baris(nama, mentah.get(nama, [])) for nama in LEMBAR}


# ---------------------------------------------------------------------------
# Validasi
# ---------------------------------------------------------------------------

def validasi(lembar):
    """-> (data, galat). `data` hanya berarti bila `galat` kosong.

    Setiap galat berawalan "<Lembar> baris N: " dengan N nomor baris Excel (kepala = baris 1)."""
    galat = []

    def baris_dari(daftar):
        for i, b in enumerate(daftar):
            yield b.get('_baris', i + 2), b

    def g(nama, n, pesan):
        galat.append('%s baris %d: %s' % (nama, n, pesan))

    # ---- Akun ----
    akun, peta_akun = [], {}
    for n, b in baris_dari(lembar.get('Akun', [])):
        salah = []
        try:
            ni = normalisasi_id(b.get('nomor_induk'))
        except ValueError:
            ni = None
            salah.append('nomor_induk wajib diisi')
        if ni is not None:
            if not POLA_ID.match(ni):
                salah.append('nomor_induk "%s" hanya boleh huruf kecil, angka, titik, garis bawah, dan strip '
                             '(2-41 karakter)' % b.get('nomor_induk'))
                ni = None
            elif ni in peta_akun:
                salah.append('nomor_induk "%s" ganda (sudah ada di baris %d)' % (ni, peta_akun[ni]['_baris']))
                ni = None
        peran = (b.get('peran') or 'siswa').strip().lower()
        if peran not in PERAN:
            salah.append('peran "%s" tidak dikenal (pakai admin/guru/siswa)' % b.get('peran'))
        nama = b.get('nama', '')
        if not nama:
            salah.append('nama wajib diisi')
        sandi = b.get('sandi', '')
        if sandi and len(sandi) < SANDI_MIN:
            salah.append('kata sandi minimal %d karakter' % SANDI_MIN)
        if ni is not None:
            a = {'nomor_induk': ni, 'nama': nama, 'peran': peran, 'sandi': sandi or _sandi_acak(), '_baris': n}
            peta_akun[ni] = a
            if not salah:
                akun.append(a)
        if salah:
            g('Akun', n, '; '.join(salah))

    def cek_akun(nama_lembar, n, kolom, nilai, peran):
        try:
            ni = normalisasi_id(nilai)
        except ValueError:
            return None
        a = peta_akun.get(ni)
        if a is None:
            g(nama_lembar, n, '%s "%s" tidak ada di lembar Akun' % (kolom, nilai))
            return None
        if a['peran'] != peran:
            g(nama_lembar, n, '%s "%s" bukan akun berperan %s' % (kolom, nilai, peran))
            return None
        return ni

    # ---- Kelas ----
    tahun, kelas, peta_kelas = [], [], {}   # peta_kelas[(ta, nama.casefold())] = kelas
    for n, b in baris_dari(lembar.get('Kelas', [])):
        salah = []
        ta = b.get('tahun_ajaran', '').replace(' ', '')
        m = POLA_TA.match(ta)
        if not m or int(m.group(2)) != int(m.group(1)) + 1:
            salah.append('tahun_ajaran "%s" harus berformat 2026/2027' % b.get('tahun_ajaran', ''))
            ta = None
        nama = b.get('nama', '')
        if not nama:
            salah.append('nama kelas wajib diisi')
        tingkat = b.get('tingkat', '')
        if tingkat not in TINGKAT:
            salah.append('tingkat "%s" harus 10, 11, atau 12' % tingkat)
        k = None
        if ta and nama:
            kunci = (ta, nama.casefold())
            if kunci in peta_kelas:
                salah.append('kelas "%s" tahun ajaran %s ganda (sudah ada di baris %d)'
                             % (nama, ta, peta_kelas[kunci]['_baris']))
            else:
                k = {'tahun_ajaran': ta, 'nama': nama, 'tingkat': int(tingkat) if tingkat in TINGKAT else None,
                     'jurusan': b.get('jurusan', ''), 'wali': None, '_baris': n}
                peta_kelas[kunci] = k
        if salah:
            g('Kelas', n, '; '.join(salah))
        if b.get('wali'):
            wali = cek_akun('Kelas', n, 'wali', b['wali'], 'guru')
            if k is not None:
                k['wali'] = wali
        if k is not None and not salah:
            kelas.append(k)
            if ta not in [t['nama'] for t in tahun]:
                awal = int(ta[:4])
                tahun.append({'nama': ta, 'mulai': '%d-07-01' % awal, 'selesai': '%d-06-30' % (awal + 1)})

    def cari_kelas(nama_lembar, n, nama, ta):
        """-> kelas (dict) atau None (galat sudah dicatat)."""
        ta = (ta or '').replace(' ', '')
        calon = [k for (t, kn), k in peta_kelas.items() if kn == nama.casefold() and (not ta or t == ta)]
        if not calon:
            g(nama_lembar, n, 'kelas "%s"%s tidak ada di lembar Kelas'
              % (nama, (' tahun ajaran ' + ta) if ta else ''))
            return None
        if len(calon) > 1:
            g(nama_lembar, n, 'kelas "%s" ada di beberapa tahun ajaran; isi kolom tahun_ajaran' % nama)
            return None
        return calon[0]

    # ---- Murid ----
    murid, per_nis, per_nama_kelas, akun_dipakai = [], {}, {}, {}
    for n, b in baris_dari(lembar.get('Murid', [])):
        awal = len(galat)
        salah = []
        nis = b.get('nis', '') or None
        nama = b.get('nama', '')
        if not nama:
            salah.append('nama wajib diisi')
        if not b.get('kelas'):
            salah.append('kelas wajib diisi')
        if nis and nis in per_nis:
            salah.append('NIS "%s" ganda (sudah ada di baris %d)' % (nis, per_nis[nis]['_baris']))
        if salah:
            g('Murid', n, '; '.join(salah))
        k = cari_kelas('Murid', n, b['kelas'], b.get('tahun_ajaran')) if b.get('kelas') else None
        if k is not None and nama and not nis:
            kunci = (k['tahun_ajaran'], k['nama'].casefold(), nama.casefold())
            if kunci in per_nama_kelas:
                g('Murid', n, 'murid "%s" tanpa NIS ganda di kelas %s (sudah ada di baris %d); isi NIS'
                  % (nama, k['nama'], per_nama_kelas[kunci]['_baris']))
        akun_ni = None
        if b.get('akun'):
            akun_ni = cek_akun('Murid', n, 'akun', b['akun'], 'siswa')
            if akun_ni is not None and akun_ni in akun_dipakai:
                g('Murid', n, 'akun "%s" sudah dipakai murid di baris %d' % (akun_ni, akun_dipakai[akun_ni]))
                akun_ni = None
        if k is None or not nama:
            continue
        m = {'nis': nis, 'nama': nama, 'jurusan': b.get('jurusan', '') or k['jurusan'] or None,
             'kelas': k['nama'], 'tahun_ajaran': k['tahun_ajaran'], 'akun': akun_ni, '_baris': n}
        if nis and nis not in per_nis:
            per_nis[nis] = m
        if not nis:
            per_nama_kelas.setdefault((k['tahun_ajaran'], k['nama'].casefold(), nama.casefold()), m)
        if akun_ni is not None:
            akun_dipakai.setdefault(akun_ni, n)
        if len(galat) == awal:
            murid.append(m)

    # ---- Penempatan ----
    penempatan, sudah = [], {}
    for n, b in baris_dari(lembar.get('Penempatan', [])):
        awal = len(galat)
        salah = [('%s wajib diisi' % kol) for kol in ('nis_atau_nama', 'kelas', 'guru', 'tempat') if not b.get(kol)]
        tgl = {}
        for kol in ('mulai', 'selesai'):
            tgl[kol] = None
            if b.get(kol):
                try:
                    tgl[kol] = _tanggal(b[kol])
                except ValueError:
                    salah.append('%s "%s" bukan tanggal (pakai YYYY-MM-DD atau DD/MM/YYYY; di Excel, sel '
                                 'berisi angka seri harus diformat sebagai tanggal)' % (kol, b[kol]))
        if tgl['mulai'] and tgl['selesai'] and tgl['selesai'] < tgl['mulai']:
            salah.append('selesai (%s) lebih awal dari mulai (%s)' % (tgl['selesai'], tgl['mulai']))
        if salah:
            g('Penempatan', n, '; '.join(salah))
        k = cari_kelas('Penempatan', n, b['kelas'], b.get('tahun_ajaran')) if b.get('kelas') else None
        guru = cek_akun('Penempatan', n, 'guru', b['guru'], 'guru') if b.get('guru') else None
        m = None
        kunci_murid = b.get('nis_atau_nama', '')
        if kunci_murid and k is not None:
            if kunci_murid in per_nis:
                m = per_nis[kunci_murid]
                if (m['tahun_ajaran'], m['kelas']) != (k['tahun_ajaran'], k['nama']):
                    g('Penempatan', n, 'murid "%s" bukan anggota kelas %s (%s) di lembar Murid'
                      % (kunci_murid, k['nama'], k['tahun_ajaran']))
                    m = None
            else:
                calon = [x for x in murid_semua(per_nis, per_nama_kelas)
                         if x['nama'].casefold() == kunci_murid.casefold()
                         and (x['tahun_ajaran'], x['kelas']) == (k['tahun_ajaran'], k['nama'])]
                if not calon:
                    g('Penempatan', n, 'murid "%s" tidak ditemukan di kelas %s pada lembar Murid'
                      % (kunci_murid, k['nama']))
                elif len(calon) > 1:
                    g('Penempatan', n, 'nama "%s" ada lebih dari satu di kelas %s; pakai NIS' % (kunci_murid, k['nama']))
                else:
                    m = calon[0]
        if m is not None:
            kunci = (m['nis'] or m['nama'].casefold(), k['tahun_ajaran'], k['nama'])
            if kunci in sudah:
                g('Penempatan', n, 'murid "%s" sudah punya penempatan di kelas ini (baris %d)'
                  % (kunci_murid, sudah[kunci]))
            else:
                sudah[kunci] = n
        if len(galat) == awal and m is not None and guru is not None:
            penempatan.append({'nis': m['nis'], 'nama': m['nama'], 'kelas': k['nama'],
                               'tahun_ajaran': k['tahun_ajaran'], 'guru': guru, 'tempat': b['tempat'],
                               'mulai': tgl['mulai'], 'selesai': tgl['selesai'], '_baris': n})

    data = {'tahun_ajaran': tahun, 'akun': akun, 'kelas': kelas, 'murid': murid, 'penempatan': penempatan}
    return data, galat


def peringatan(data):
    """Peringatan yang tidak menghalangi impor (dipanggil setelah validasi lolos).

    Saat ini: Penempatan di kelas yang tingkatnya bukan 12 akan dilewati SQL kecuali kelas itu
    menjalankan program PKL (program_kelas pkl aktif)."""
    tingkat = {(k['tahun_ajaran'], k['nama']): k['tingkat'] for k in data['kelas']}
    hasil = []
    for p in data['penempatan']:
        t = tingkat.get((p['tahun_ajaran'], p['kelas']))
        if t != 12:
            hasil.append('Penempatan baris %d: kelas %s (%s) tingkat %s, bukan 12; penempatan ini akan dilewati '
                         'kecuali kelas itu menjalankan PKL' % (p.get('_baris', 0), p['kelas'], p['tahun_ajaran'], t))
    return hasil


def murid_semua(per_nis, per_nama_kelas):
    """Semua murid yang terdaftar valid (dengan dan tanpa NIS)."""
    return list(per_nis.values()) + list(per_nama_kelas.values())


# ---------------------------------------------------------------------------
# SQL
# ---------------------------------------------------------------------------

def _q(s):
    """Literal SQL: None -> null; karakter kendali (baris baru, tab, ...) diganti spasi; kutip digandakan."""
    if s is None:
        return 'null'
    return "'" + KENDALI.sub(' ', str(s)).replace("'", "''") + "'"


def _isi(tabel, baris):
    if not baris:
        return '-- (%s kosong)\n' % tabel
    return 'insert into %s values\n%s;\n' % (tabel, ',\n'.join('  (%s)' % ', '.join(r) for r in baris))


KEPALA_SQL = """-- ==========================================================================
-- IMPOR SKEMA TERPADU: akun, kelas, murid, penempatan PKL
-- Dibuat otomatis oleh supabase/skema/impor/impor_skema.py -- jangan diedit tangan.
-- Jalankan di Supabase -> SQL Editor (sebagai postgres), SETELAH supabase/skema/01-inti.sql,
-- 02-program.sql, 03-pkl.sql, dan 04-fungsi.sql.
-- Aman diulang: data yang sudah ada dilewati (tidak ditimpa). Email akun: <nomor_induk>@humas.local.
-- Berkas ini MEMUAT KATA SANDI: hapus setelah dipakai.
--
-- !! BACA TABEL HASIL DI AKHIR (grid hasil SQL Editor): itulah laporan impor. Baris
-- !! 'dilewati-sudah-ada' pada langkah akun berarti akun itu SUDAH ADA dan sandinya di
-- !! daftar-sandi.csv TIDAK BERLAKU (sandi lama tetap). Baris 'dilewati-gagal' dan
-- !! 'peringatan' menjelaskan data yang tidak dimasukkan / tidak lengkap.
-- ==========================================================================
"""

BLOK_SQL = r"""
-- 1. Tahun ajaran (yang pertama di berkas dijadikan aktif bila belum ada yang aktif)
do $$
declare
  r record;
begin
  for r in select * from _t_tahun order by urutan loop
    if exists (select 1 from public.tahun_ajaran t where t.nama = r.nama) then
      insert into _laporan (no_langkah, langkah, status, detail)
      values (1, 'tahun_ajaran', 'dilewati-sudah-ada', format('tahun ajaran %s sudah ada', r.nama));
      continue;
    end if;
    insert into public.tahun_ajaran (nama, mulai, selesai, aktif) values (r.nama, r.mulai, r.selesai, false);
    insert into _laporan (no_langkah, langkah, status, detail)
    values (1, 'tahun_ajaran', 'dibuat', format('tahun ajaran %s (%s s.d. %s)', r.nama, r.mulai, r.selesai));
  end loop;
  if not exists (select 1 from public.tahun_ajaran t where t.aktif) then
    update public.tahun_ajaran t set aktif = true
     where t.nama = (select x.nama from _t_tahun x order by x.urutan limit 1);
    if found then
      insert into _laporan (no_langkah, langkah, status, detail)
      values (1, 'tahun_ajaran', 'peringatan',
              format('tahun ajaran %s dijadikan AKTIF (sebelumnya tidak ada yang aktif)',
                     (select x.nama from _t_tahun x order by x.urutan limit 1)));
    end if;
  end if;
end $$;

-- 2. Akun (sama dengan app_akun_buat; dilewati bila email atau nomor induk sudah ada)
do $$
declare
  r record;
  v_id uuid;
begin
  for r in select * from _t_akun order by urutan loop
    if exists (select 1 from auth.users u where u.email = r.email)
       or exists (select 1 from public.akun a where a.nomor_induk = r.nomor_induk) then
      insert into _laporan (no_langkah, langkah, status, detail)
      values (2, 'akun', 'dilewati-sudah-ada',
              format('akun %s (%s) sudah ada; sandinya di daftar-sandi.csv TIDAK berlaku (sandi lama tetap)',
                     r.nomor_induk, r.nama));
      continue;
    end if;
    v_id := gen_random_uuid();
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    ) values (
      '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated',
      r.email, extensions.crypt(r.sandi, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
    );
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_id, v_id::text,
            jsonb_build_object('sub', v_id::text, 'email', r.email), 'email', now(), now(), now());
    insert into public.akun (id, nama, peran, nomor_induk) values (v_id, r.nama, r.peran, r.nomor_induk);
    insert into _laporan (no_langkah, langkah, status, detail)
    values (2, 'akun', 'dibuat', format('akun %s (%s, %s)', r.nomor_induk, r.nama, r.peran));
  end loop;
end $$;

-- 3. Kelas (pemicu kelas_program_bawaan mengisi program bawaan tingkatnya)
do $$
declare
  r record;
  v_ta uuid;
  v_wali uuid;
begin
  for r in select * from _t_kelas order by urutan loop
    select t.id into v_ta from public.tahun_ajaran t where t.nama = r.tahun_ajaran;
    if v_ta is null then
      insert into _laporan (no_langkah, langkah, status, detail)
      values (3, 'kelas', 'dilewati-gagal', format('kelas %s: tahun ajaran %s tidak ditemukan', r.nama, r.tahun_ajaran));
      continue;
    end if;
    if exists (select 1 from public.kelas k where k.tahun_ajaran_id = v_ta and k.nama = r.nama) then
      insert into _laporan (no_langkah, langkah, status, detail)
      values (3, 'kelas', 'dilewati-sudah-ada',
              format('kelas %s (%s) sudah ada; wali tidak diubah', r.nama, r.tahun_ajaran));
      continue;
    end if;
    v_wali := null;
    if r.wali is not null then
      select a.id into v_wali from public.akun a where a.nomor_induk = r.wali and a.peran = 'guru';
      if v_wali is null then
        insert into _laporan (no_langkah, langkah, status, detail)
        values (3, 'kelas', 'peringatan',
                format('kelas %s (%s): wali %s bukan akun guru di database; kelas dibuat TANPA wali',
                       r.nama, r.tahun_ajaran, r.wali));
      end if;
    end if;
    insert into public.kelas (tahun_ajaran_id, tingkat, jurusan, nama, wali_id)
    values (v_ta, r.tingkat, r.jurusan, r.nama, v_wali);
    insert into _laporan (no_langkah, langkah, status, detail)
    values (3, 'kelas', 'dibuat', format('kelas %s (%s)', r.nama, r.tahun_ajaran));
  end loop;
end $$;

-- 4. Murid (dicocokkan lewat NIS bila terisi, bila tidak lewat nama di kelas yang sama)
do $$
declare
  r record;
  v_ta uuid;
  v_kelas uuid;
  v_murid uuid;
  v_akun uuid;
begin
  for r in select * from _t_murid order by urutan loop
    select k.id, k.tahun_ajaran_id into v_kelas, v_ta
      from public.kelas k join public.tahun_ajaran t on t.id = k.tahun_ajaran_id
     where t.nama = r.tahun_ajaran and k.nama = r.kelas;
    if v_kelas is null then
      insert into _laporan (no_langkah, langkah, status, detail)
      values (4, 'murid', 'dilewati-gagal',
              format('murid %s: kelas %s (%s) tidak ditemukan', r.nama, r.kelas, r.tahun_ajaran));
      continue;
    end if;
    v_murid := null;
    if r.nis is not null then
      select m.id into v_murid from public.murid m where m.nis = r.nis;
    else
      select m.id into v_murid
        from public.murid m join public.keanggotaan_kelas kk on kk.murid_id = m.id
       where kk.kelas_id = v_kelas and m.nama = r.nama and m.nis is null
       limit 1;
    end if;
    v_akun := null;
    if r.akun is not null then
      select a.id into v_akun from public.akun a where a.nomor_induk = r.akun and a.peran = 'siswa';
      if v_akun is null then
        insert into _laporan (no_langkah, langkah, status, detail)
        values (4, 'murid', 'peringatan',
                format('murid %s: akun %s bukan akun siswa di database; akun TIDAK ditautkan', r.nama, r.akun));
      elsif exists (select 1 from public.murid m where m.akun_id = v_akun and m.id is distinct from v_murid) then
        insert into _laporan (no_langkah, langkah, status, detail)
        values (4, 'murid', 'peringatan',
                format('murid %s: akun %s sudah dipakai murid lain; akun TIDAK ditautkan', r.nama, r.akun));
        v_akun := null;
      end if;
    end if;
    if v_murid is null then
      insert into public.murid (nis, nama, jurusan, akun_id) values (r.nis, r.nama, r.jurusan, v_akun)
      returning id into v_murid;
      insert into _laporan (no_langkah, langkah, status, detail)
      values (4, 'murid', 'dibuat', format('murid %s (NIS %s)', r.nama, coalesce(r.nis, '-')));
    else
      insert into _laporan (no_langkah, langkah, status, detail)
      values (4, 'murid', 'dilewati-sudah-ada', format('murid %s (NIS %s) sudah ada', r.nama, coalesce(r.nis, '-')));
      if v_akun is not null then
        update public.murid m set akun_id = v_akun where m.id = v_murid and m.akun_id is null;
        if not found and not exists (select 1 from public.murid m where m.id = v_murid and m.akun_id = v_akun) then
          insert into _laporan (no_langkah, langkah, status, detail)
          values (4, 'murid', 'peringatan',
                  format('murid %s sudah tertaut ke akun lain; akun %s TIDAK ditautkan', r.nama, r.akun));
        end if;
      end if;
    end if;
    update _t_murid x set murid_id = v_murid, kelas_id = v_kelas, tahun_ajaran_id = v_ta where x.urutan = r.urutan;
  end loop;
end $$;

-- 5. Keanggotaan kelas (satu kelas per murid per tahun ajaran)
do $$
declare
  r record;
  n int;
begin
  for r in select * from _t_murid where murid_id is not null order by urutan loop
    insert into public.keanggotaan_kelas (murid_id, kelas_id, tahun_ajaran_id)
    values (r.murid_id, r.kelas_id, r.tahun_ajaran_id)
    on conflict do nothing;
    get diagnostics n = row_count;
    if n > 0 then
      insert into _laporan (no_langkah, langkah, status, detail)
      values (5, 'keanggotaan_kelas', 'dibuat', format('%s -> %s', r.nama, r.kelas));
    elsif exists (select 1 from public.keanggotaan_kelas kk where kk.murid_id = r.murid_id and kk.kelas_id = r.kelas_id) then
      insert into _laporan (no_langkah, langkah, status, detail)
      values (5, 'keanggotaan_kelas', 'dilewati-sudah-ada', format('%s sudah anggota %s', r.nama, r.kelas));
    else
      insert into _laporan (no_langkah, langkah, status, detail)
      values (5, 'keanggotaan_kelas', 'dilewati-gagal',
              format('%s sudah anggota kelas lain pada tahun ajaran %s; tidak dimasukkan ke %s',
                     r.nama, r.tahun_ajaran, r.kelas));
    end if;
  end loop;
end $$;

-- 6. Tempat PKL dan penempatan PKL. Tempat dibuat (bila namanya belum ada) hanya untuk
--    penempatan yang benar-benar dimasukkan; penempatan dilewati bila sudah ada.
do $$
declare
  r record;
  n int;
  v_kelas uuid;
  v_murid uuid;
  v_guru uuid;
  v_tempat uuid;
  v_alasan text;
begin
  for r in select * from _t_penempatan order by urutan loop
    v_alasan := null;
    select k.id into v_kelas
      from public.kelas k join public.tahun_ajaran t on t.id = k.tahun_ajaran_id
     where t.nama = r.tahun_ajaran and k.nama = r.kelas;
    v_murid := null;
    if r.nis is not null then
      select m.id into v_murid from public.murid m where m.nis = r.nis;
    else
      select m.id into v_murid
        from public.murid m join public.keanggotaan_kelas kk on kk.murid_id = m.id
       where kk.kelas_id = v_kelas and m.nama = r.nama and m.nis is null
       limit 1;
    end if;
    select a.id into v_guru from public.akun a where a.nomor_induk = r.guru and a.peran = 'guru';
    if v_kelas is null then
      v_alasan := 'kelas tidak ditemukan';
    elsif v_murid is null then
      v_alasan := 'murid tidak ditemukan';
    elsif v_guru is null then
      v_alasan := format('guru %s bukan akun guru di database', r.guru);
    elsif not exists (select 1 from public.keanggotaan_kelas kk where kk.murid_id = v_murid and kk.kelas_id = v_kelas) then
      v_alasan := 'murid bukan anggota kelas ini';
    elsif not exists (
      select 1 from public.program_kelas pk join public.program p on p.id = pk.program_id
       where p.kode = 'pkl' and pk.kelas_id = v_kelas and pk.aktif
    ) then
      v_alasan := 'kelas ini tidak menjalankan PKL (tidak ada program pkl aktif)';
    end if;
    if v_alasan is not null then
      insert into _laporan (no_langkah, langkah, status, detail)
      values (7, 'pkl_penempatan', 'dilewati-gagal',
              format('%s (%s, %s): %s', r.nama, r.kelas, r.tahun_ajaran, v_alasan));
      continue;
    end if;
    if exists (select 1 from public.pkl_penempatan x where x.murid_id = v_murid and x.kelas_id = v_kelas) then
      insert into _laporan (no_langkah, langkah, status, detail)
      values (7, 'pkl_penempatan', 'dilewati-sudah-ada',
              format('%s (%s) sudah punya penempatan; tidak diubah', r.nama, r.kelas));
      continue;
    end if;
    insert into public.pkl_tempat (nama) values (r.tempat) on conflict (nama) do nothing;
    get diagnostics n = row_count;
    if n > 0 then
      insert into _laporan (no_langkah, langkah, status, detail)
      values (6, 'pkl_tempat', 'dibuat', format('tempat %s', r.tempat));
    end if;
    select p.id into v_tempat from public.pkl_tempat p where p.nama = r.tempat;
    insert into public.pkl_penempatan (murid_id, kelas_id, guru_id, tempat_id, mulai, selesai)
    values (v_murid, v_kelas, v_guru, v_tempat, r.mulai, r.selesai);
    insert into _laporan (no_langkah, langkah, status, detail)
    values (7, 'pkl_penempatan', 'dibuat', format('%s (%s) di %s', r.nama, r.kelas, r.tempat));
  end loop;
end $$;

-- 7. Pemeriksaan akhir: harus ada minimal satu akun admin di database (akun admin pertama
--    hanya bisa dibuat lewat impor ini; app_akun_buat butuh admin yang sudah ada).
do $$
begin
  if not exists (select 1 from public.akun a where a.peran = 'admin') then
    insert into _laporan (no_langkah, langkah, status, detail)
    values (8, 'akun', 'peringatan',
            'belum ada akun admin di database: tambahkan baris peran admin di lembar Akun lalu impor ulang');
  end if;
end $$;

-- Laporan akhir: ringkasan per langkah/status, lalu rincian semua yang BUKAN 'dibuat'.
create temp table _laporan_akhir as
select 0 as bagian, 0 as no_langkah, 0 as urutan, 'impor'::text as langkah, 'selesai'::text as status,
       format('%s dibuat, %s dilewati-sudah-ada, %s dilewati-gagal, %s peringatan; baca semua baris di bawah',
              count(*) filter (where l.status = 'dibuat'),
              count(*) filter (where l.status = 'dilewati-sudah-ada'),
              count(*) filter (where l.status = 'dilewati-gagal'),
              count(*) filter (where l.status = 'peringatan')) as keterangan
  from _laporan l
union all
select 1, min(l.no_langkah), 0, l.langkah, l.status, count(*)::text || ' baris'
  from _laporan l
 group by l.langkah, l.status
union all
select 2, l.no_langkah, l.urutan, l.langkah, l.status, l.detail
  from _laporan l
 where l.status <> 'dibuat';

drop table if exists _t_tahun;
drop table if exists _t_akun;
drop table if exists _t_kelas;
drop table if exists _t_murid;
drop table if exists _t_penempatan;
drop table if exists _laporan;

-- Hasil yang tampil di SQL Editor (pernyataan terakhir): BACA SEMUA BARISNYA.
select l.langkah, l.status, l.keterangan
  from _laporan_akhir l
 order by l.bagian, l.no_langkah, l.status, l.urutan;
"""


def buat_sql(data):
    tahun = [[str(i), _q(t['nama']), _q(t['mulai']), _q(t['selesai'])]
             for i, t in enumerate(data['tahun_ajaran'], start=1)]
    akun = [[str(i), _q(a['nomor_induk']), _q(a['nomor_induk'] + DOMAIN), _q(a['nama']), _q(a['peran']), _q(a['sandi'])]
            for i, a in enumerate(data['akun'], start=1)]
    kelas = [[str(i), _q(k['tahun_ajaran']), _q(k['nama']), str(int(k['tingkat'])), _q(k['jurusan'] or ''), _q(k['wali'])]
             for i, k in enumerate(data['kelas'], start=1)]
    murid = [[str(i), _q(m['nis']), _q(m['nama']), _q(m['jurusan']), _q(m['kelas']), _q(m['tahun_ajaran']),
              _q(m['akun']), 'null', 'null', 'null']
             for i, m in enumerate(data['murid'], start=1)]
    penempatan = [[str(i), _q(p['nis']), _q(p['nama']), _q(p['kelas']), _q(p['tahun_ajaran']), _q(p['guru']),
                   _q(p['tempat']), _q(p['mulai']), _q(p['selesai'])]
                  for i, p in enumerate(data['penempatan'], start=1)]
    muat = """
drop table if exists _t_tahun;
drop table if exists _t_akun;
drop table if exists _t_kelas;
drop table if exists _t_murid;
drop table if exists _t_penempatan;
drop table if exists _laporan;
drop table if exists _laporan_akhir;
create temp table _laporan (urutan serial, no_langkah int, langkah text, status text, detail text);
create temp table _t_tahun (urutan int, nama text, mulai date, selesai date);
create temp table _t_akun (urutan int, nomor_induk text, email text, nama text, peran text, sandi text);
create temp table _t_kelas (urutan int, tahun_ajaran text, nama text, tingkat smallint, jurusan text, wali text);
create temp table _t_murid (urutan int, nis text, nama text, jurusan text, kelas text, tahun_ajaran text, akun text,
                            murid_id uuid, kelas_id uuid, tahun_ajaran_id uuid);
create temp table _t_penempatan (urutan int, nis text, nama text, kelas text, tahun_ajaran text, guru text,
                                 tempat text, mulai date, selesai date);

"""
    muat += _isi('_t_tahun', tahun) + _isi('_t_akun', akun) + _isi('_t_kelas', kelas) \
        + _isi('_t_murid', murid) + _isi('_t_penempatan', penempatan)
    return KEPALA_SQL + muat + BLOK_SQL


# ---------------------------------------------------------------------------
# Berkas keluaran dan templat
# ---------------------------------------------------------------------------

def tulis_daftar_sandi(path, data):
    with open(path, 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.writer(f)
        w.writerow(['peran', 'nomor_induk', 'nama', 'sandi'])
        for a in data['akun']:
            w.writerow([a['peran'], a['nomor_induk'], a['nama'], a['sandi']])


TEMPLAT = {
    'Akun': [['nomor_induk', 'nama', 'peran', 'sandi'],
             ['admin.humas', 'Admin Humas Contoh', 'admin', ''],
             ['guru.contoh', 'Guru Contoh S.Pd.', 'guru', ''],
             ['2627001', 'Siswa Contoh Satu', 'siswa', '']],
    'Kelas': [['tahun_ajaran', 'nama', 'tingkat', 'jurusan', 'wali'],
              ['2026/2027', 'XI RPL 1', '11', 'RPL', 'guru.contoh'],
              ['2026/2027', 'XII RPL 1', '12', 'RPL', 'guru.contoh']],
    'Murid': [['nis', 'nama', 'jurusan', 'kelas', 'akun'],
              ['2627001', 'Siswa Contoh Satu', 'RPL', 'XII RPL 1', '2627001'],
              ['2627002', 'Siswa Contoh Dua', 'RPL', 'XI RPL 1', ''],
              ['', 'Siswa Contoh Tiga', 'RPL', 'XI RPL 1', '']],
    'Penempatan': [['nis_atau_nama', 'kelas', 'guru', 'tempat', 'mulai', 'selesai'],
                   ['2627001', 'XII RPL 1', 'guru.contoh', 'PT Contoh Teknologi', '2027-01-04', '2027-03-31']],
}


def tulis_templat(folder):
    os.makedirs(folder, exist_ok=True)
    for nama in LEMBAR:
        with open(os.path.join(folder, nama + '.csv'), 'w', encoding='utf-8-sig', newline='') as f:
            csv.writer(f).writerows(TEMPLAT[nama])


def main(argv=None):
    ap = argparse.ArgumentParser(description='Buat SQL impor akun, kelas, murid, dan penempatan PKL (skema terpadu)')
    ap.add_argument('berkas', nargs='?', help='berkas .xlsx atau folder berisi Akun.csv, Kelas.csv, Murid.csv, Penempatan.csv')
    ap.add_argument('--keluar', default=os.path.join(AKAR, 'hasil'),
                    help='folder hasil (bawaan: supabase/skema/impor/hasil)')
    ap.add_argument('--templat', action='store_true', help='tulis empat CSV contoh ke supabase/skema/impor/templat/ lalu selesai')
    arg = ap.parse_args(argv)

    if arg.templat:
        tujuan = os.path.join(AKAR, 'templat')
        tulis_templat(tujuan)
        print('Templat dibuat:', tujuan)
        return 0
    if not arg.berkas:
        ap.error('sebutkan berkas .xlsx atau folder CSV, atau pakai --templat')
    try:
        lembar = baca_lembar(arg.berkas)
    except (ValueError, OSError) as e:
        print('GAGAL membaca berkas:', e)
        return 1
    if not any(lembar.values()):
        print('GAGAL: tidak ada baris data (lembar Akun, Kelas, Murid, Penempatan kosong atau tidak ada).')
        return 1
    data, galat = validasi(lembar)
    if galat:
        print('%d masalah ditemukan; perbaiki berkasnya lalu jalankan lagi (tidak ada berkas dibuat):' % len(galat))
        for g in galat:
            print('  -', g)
        return 1

    os.makedirs(arg.keluar, exist_ok=True)
    p_sql = os.path.join(arg.keluar, 'impor-skema.sql')
    p_sandi = os.path.join(arg.keluar, 'daftar-sandi.csv')
    with open(p_sql, 'w', encoding='utf-8') as f:
        f.write(buat_sql(data))
    tulis_daftar_sandi(p_sandi, data)
    print('OK: %d tahun ajaran, %d akun, %d kelas, %d murid, %d penempatan.' % tuple(
        len(data[k]) for k in ('tahun_ajaran', 'akun', 'kelas', 'murid', 'penempatan')))
    print('SQL          :', p_sql)
    print('Daftar sandi :', p_sandi)
    peringatan_ = peringatan(data)
    if peringatan_:
        print('%d peringatan (berkas tetap dibuat):' % len(peringatan_))
        for p in peringatan_:
            print('  -', p)
    print('PENTING: setelah Run di SQL Editor, baca tabel hasil (laporan impor) sampai habis.')
    print('  Akun berstatus "dilewati-sudah-ada" SUDAH ADA di database: sandinya di daftar-sandi.csv')
    print('  TIDAK berlaku (sandi lama tetap). Jangan bagikan sandi akun-akun itu.')
    print('Hapus kedua berkas itu setelah SQL dijalankan dan sandi dibagikan.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
