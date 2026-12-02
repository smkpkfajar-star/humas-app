#!/usr/bin/env python3
"""Impor LEMBAR KONTROL PKL (Excel) ke skema terpadu, menjadi satu berkas SQL.

Membaca lembar yang sama dengan supabase/impor/impor_lembar.py (kedua format), lalu membuat akun guru
dan panitia, kelas XII, tempat PKL, murid, penempatan beserta kolom kontrolnya, dan log kejadian.

Pemakaian:
    python supabase/skema/impor/impor_lembar_skema.py lembar.xlsx --tahun 2026/2027 \
        --panitia "Nama Satu=user.satu;Nama Dua=user.dua" [--info-tempat master.xlsx]

Hasil (bawaan di supabase/skema/impor/hasil/, TIDAK ikut git):
    impor-lembar-skema.sql  -> tempel & Run di Supabase SQL Editor, SETELAH supabase/skema/01..04.
                               Pernyataan terakhirnya adalah laporan impor: baca seluruhnya.
    daftar-sandi.csv        -> nama pengguna + kata sandi guru dan panitia

Aman diulang: data yang sudah ada dilewati; kolom kontrol hanya mengisi yang masih kosong, jadi isian
guru di aplikasi tidak tertimpa. Murid tanpa guru pembimbing tetap diimpor tanpa penempatan.
Lembar sumber dan berkas hasil memuat nama murid / kata sandi: jangan di-commit, hapus setelah dipakai.
"""
import argparse
import datetime
import os
import sys

AKAR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AKAR)
sys.path.insert(0, os.path.join(AKAR, '..', '..', 'impor'))
import impor_lembar as L  # noqa: E402
import impor_skema as I  # noqa: E402

KONTROL = ('buku_jurnal', 'tgl_ambil_jurnal', 'status_pkl', 'tgl_mulai_pkl', 'penyerahan_resmi',
           'tgl_penyerahan', 'mou', 'ba', 'bpjs', 'kendala', 'tindak_lanjut')
TANGGAL = ('tgl_ambil_jurnal', 'tgl_mulai_pkl', 'tgl_penyerahan')
BATAS_KONTROL = 2000   # sama dengan pkl_penempatan_teks_ck
BATAS_KEJADIAN = 4000  # sama dengan check di pkl_kejadian
BATAS_TEMPAT = {'alamat': 500, 'kontak': 120, 'pendamping': 200}


def tahun_ajaran(nama):
    """'2026/2027' -> baris tahun ajaran (1 Juli - 30 Juni). Salah bentuk -> ValueError."""
    m = I.POLA_TA.match(str(nama or '').strip())
    if not m or int(m.group(2)) != int(m.group(1)) + 1:
        raise ValueError('--tahun harus berbentuk 2026/2027')
    return {'nama': m.group(0), 'mulai': '%s-07-01' % m.group(1), 'selesai': '%s-06-30' % m.group(2)}


def validasi(data):
    """-> (galat, peringatan). Murid tanpa guru boleh (diimpor tanpa penempatan)."""
    galat, peringatan = L.validasi_lembar(data)
    tanpa = {m['baris'] for m in data['murid'] if not m['guru']}
    sisa = []
    for g in galat:
        nomor = g.split(':', 1)[0].replace('baris ', '')
        if g.startswith('baris ') and nomor.isdigit() and int(nomor) in tanpa and (
                g.endswith('belum punya guru pembimbing') or g.endswith('belum punya tempat PKL')):
            if g.endswith('guru pembimbing'):
                peringatan.append(g + ' (diimpor tanpa penempatan)')
        else:
            sisa.append(g)
    galat = sisa
    hari_ini = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7))).strftime('%Y-%m-%d')
    for m in data['murid']:
        for kolom in ('kendala', 'tindak_lanjut'):
            if len(m.get(kolom, '')) > BATAS_KONTROL:
                galat.append('baris %d: %s lebih dari %d karakter' % (m['baris'], kolom, BATAS_KONTROL))
    for k in data['kejadian']:
        if L._tanggal_sah(k['tanggal']) and k['tanggal'] > hari_ini:
            galat.append('kejadian baris %d: tanggal di masa depan' % k['baris'])
        for kolom in ('kejadian', 'tindakan', 'tanggapan_panitia'):
            if len(k.get(kolom, '')) > BATAS_KEJADIAN:
                galat.append('kejadian baris %d: %s lebih dari %d karakter' % (k['baris'], kolom, BATAS_KEJADIAN))
    for nama, info in data.get('tempat', {}).items():
        for kolom, batas in BATAS_TEMPAT.items():
            if len(info.get(kolom, '')) > batas:
                galat.append('tempat "%s": %s lebih dari %d karakter' % (nama, kolom, batas))
    return galat, peringatan


def ubah_lembar(data, tahun, panitia):
    """Data lembar (sudah lolos validasi) -> (data_skema untuk impor_skema.buat_sql, kontrol, kejadian)."""
    ta = tahun_ajaran(tahun)
    guru = []
    for m in data['murid']:
        if m['guru'] and m['guru'] not in guru:
            guru.append(m['guru'])
    akun = [{'nomor_induk': a['username'], 'nama': a['nama'], 'sandi': a['sandi'],
             'peran': 'guru' if a['peran'] == 'pembimbing' else a['peran']}
            for a in L.buat_akun(guru, panitia)]
    ni_guru = {a['nama']: a['nomor_induk'] for a in akun if a['peran'] == 'guru'}

    kelas, murid, penempatan, baris_kontrol, tanpa_guru = [], [], [], [], []
    for m in data['murid']:
        jurusan = L.prodi_dari_kelas(m['kelas'])
        if all(k['nama'] != m['kelas'] for k in kelas):
            kelas.append({'tahun_ajaran': ta['nama'], 'nama': m['kelas'], 'tingkat': 12, 'jurusan': jurusan,
                          'wali': None})
        murid.append({'nis': None, 'nama': m['nama'], 'jurusan': jurusan, 'kelas': m['kelas'],
                      'tahun_ajaran': ta['nama'], 'akun': None})
        isi = {k: (m.get(k) or None) for k in KONTROL}
        if not m['guru']:
            catatan = 'baris %d: %s (%s) belum punya guru pembimbing; diimpor tanpa penempatan' % (
                m['baris'], m['nama'], m['kelas'])
            if any(isi.values()) or m.get('tempat'):
                catatan += '; kolom kontrol tidak tersimpan'
            tanpa_guru.append(catatan)
            continue
        penempatan.append({'nis': None, 'nama': m['nama'], 'kelas': m['kelas'], 'tahun_ajaran': ta['nama'],
                           'guru': ni_guru[m['guru']], 'tempat': m['tempat'], 'mulai': None, 'selesai': None,
                           '_baris': m['baris']})
        if any(isi.values()):
            baris_kontrol.append(dict(isi, nama=m['nama'], kelas=m['kelas']))

    tempat = [dict(v, nama=nama) for nama, v in sorted(data.get('tempat', {}).items()) if any(v.values())]

    kejadian = []
    for k in data['kejadian']:
        kelas_k = k['kelas'] or next((m['kelas'] for m in data['murid'] if m['nama'].lower() == k['nama'].lower()), '')
        cocok = next((m for m in data['murid'] if m['nama'].lower() == k['nama'].lower()
                      and m['kelas'].lower() == kelas_k.lower()), None)
        kejadian.append({'baris': k['baris'], 'nama': cocok['nama'] if cocok else k['nama'],
                         'kelas': cocok['kelas'] if cocok else kelas_k, 'tanggal': k['tanggal'],
                         'kejadian': k['kejadian'], 'tindakan': k['tindakan'], 'butuh_bantuan': k['butuh_bantuan'],
                         'status': k['status'] or 'Proses', 'tanggapan_panitia': k['tanggapan_panitia']})

    skema = {'tahun_ajaran': [ta], 'akun': akun, 'kelas': kelas, 'murid': murid, 'penempatan': penempatan}
    kontrol = {'tahun': ta['nama'], 'baris': baris_kontrol, 'tempat': tempat, 'tanpa_guru': tanpa_guru}
    return skema, kontrol, kejadian


BLOK_LEMBAR = r"""
-- L1. Data tempat PKL dari lembar master: hanya mengisi yang masih kosong
do $$
declare
  r record;
begin
  for r in select * from _t_tempat order by urutan loop
    update public.pkl_tempat t set
      alamat     = coalesce(t.alamat, r.alamat),
      kontak     = coalesce(t.kontak, r.kontak),
      pendamping = coalesce(t.pendamping, r.pendamping)
     where t.nama = r.nama;
  end loop;
end $$;

-- L2. Kolom kontrol: hanya mengisi yang masih kosong (isian di aplikasi tidak ditimpa)
do $$
declare
  r record;
  v_pen uuid;
begin
  for r in select * from _t_kontrol order by urutan loop
    select x.id into v_pen
      from public.pkl_penempatan x
      join public.kelas k on k.id = x.kelas_id
      join public.tahun_ajaran t on t.id = k.tahun_ajaran_id
      join public.murid m on m.id = x.murid_id
     where t.nama = r.tahun_ajaran and k.nama = r.kelas and m.nama = r.nama
     limit 1;
    if v_pen is null then
      insert into _laporan (no_langkah, langkah, status, detail)
      values (9, 'kolom_kontrol', 'dilewati-gagal', format('%s (%s): penempatan tidak ada', r.nama, r.kelas));
      continue;
    end if;
    update public.pkl_penempatan x set
      buku_jurnal      = coalesce(x.buku_jurnal, r.buku_jurnal),
      tgl_ambil_jurnal = coalesce(x.tgl_ambil_jurnal, r.tgl_ambil_jurnal),
      status_pkl       = coalesce(x.status_pkl, r.status_pkl),
      tgl_mulai_pkl    = coalesce(x.tgl_mulai_pkl, r.tgl_mulai_pkl),
      penyerahan_resmi = coalesce(x.penyerahan_resmi, r.penyerahan_resmi),
      tgl_penyerahan   = coalesce(x.tgl_penyerahan, r.tgl_penyerahan),
      mou              = coalesce(x.mou, r.mou),
      ba               = coalesce(x.ba, r.ba),
      bpjs             = coalesce(x.bpjs, r.bpjs),
      kendala          = coalesce(x.kendala, r.kendala),
      tindak_lanjut    = coalesce(x.tindak_lanjut, r.tindak_lanjut)
     where x.id = v_pen;
  end loop;
end $$;

-- L3. Log kejadian (ditulis atas nama pembimbing murid); tidak digandakan saat diulang
do $$
declare
  r record;
  v_pen uuid;
  v_guru uuid;
  n int;
begin
  for r in select * from _t_kejadian order by urutan loop
    v_pen := null;
    select x.id, x.guru_id into v_pen, v_guru
      from public.pkl_penempatan x
      join public.kelas k on k.id = x.kelas_id
      join public.tahun_ajaran t on t.id = k.tahun_ajaran_id
      join public.murid m on m.id = x.murid_id
     where t.nama = r.tahun_ajaran and k.nama = r.kelas and m.nama = r.nama
     limit 1;
    if v_pen is null then
      insert into _laporan (no_langkah, langkah, status, detail)
      values (10, 'pkl_kejadian', 'dilewati-gagal',
              format('kejadian baris %s (%s): murid tidak punya penempatan', r.baris, r.nama));
      continue;
    end if;
    insert into public.pkl_kejadian (tanggal, penempatan_id, guru_id, kejadian, tindakan, butuh_bantuan, status,
                                     tanggapan_panitia)
    select r.tanggal, v_pen, v_guru, r.kejadian, r.tindakan, r.butuh_bantuan, r.status, r.tanggapan_panitia
     where not exists (select 1 from public.pkl_kejadian j
                        where j.penempatan_id = v_pen and j.tanggal = r.tanggal and j.kejadian = r.kejadian);
    get diagnostics n = row_count;
    insert into _laporan (no_langkah, langkah, status, detail)
    values (10, 'pkl_kejadian', case when n > 0 then 'dibuat' else 'dilewati-sudah-ada' end,
            format('kejadian baris %s (%s)', r.baris, r.nama));
  end loop;
end $$;

-- L4. Catatan dari lembar
insert into _laporan (no_langkah, langkah, status, detail)
select 11, 'lembar', 'peringatan', c.isi from _t_catatan c order by c.urutan;

"""

PENANDA_LAPORAN = '-- Laporan akhir:'
PENANDA_HASIL = '-- Hasil yang tampil di SQL Editor'


def _kosong_null(v):
    return I._q(v if v else None)


def buat_sql_lembar(skema, kontrol, kejadian):
    """SQL impor_skema ditambah tempat, kolom kontrol, kejadian, dan catatan; laporan akhir tetap terakhir."""
    ta = kontrol['tahun']
    tempat = [[str(i), I._q(t['nama']), _kosong_null(t.get('alamat')), _kosong_null(t.get('kontak')),
               _kosong_null(t.get('pendamping'))] for i, t in enumerate(kontrol['tempat'], start=1)]
    isi = [[str(i), I._q(ta), I._q(b['kelas']), I._q(b['nama'])] + [_kosong_null(b[k]) for k in KONTROL]
           for i, b in enumerate(kontrol['baris'], start=1)]
    kej = [[str(i), str(int(k['baris'])), I._q(ta), I._q(k['kelas']), I._q(k['nama']), I._q(k['tanggal']),
            I._q(k['kejadian']), I._q(k['tindakan']), 'true' if k['butuh_bantuan'] else 'false', I._q(k['status']),
            I._q(k['tanggapan_panitia'])] for i, k in enumerate(kejadian, start=1)]
    catatan = [[str(i), I._q(t)] for i, t in enumerate(kontrol['tanpa_guru'], start=1)]
    kolom_kontrol = ', '.join('%s %s' % (k, 'date' if k in TANGGAL else 'text') for k in KONTROL)
    muat = """
drop table if exists _t_tempat;
drop table if exists _t_kontrol;
drop table if exists _t_kejadian;
drop table if exists _t_catatan;
create temp table _t_tempat (urutan int, nama text, alamat text, kontak text, pendamping text);
create temp table _t_kontrol (urutan int, tahun_ajaran text, kelas text, nama text, %s);
create temp table _t_kejadian (urutan int, baris int, tahun_ajaran text, kelas text, nama text, tanggal date,
                               kejadian text, tindakan text, butuh_bantuan boolean, status text, tanggapan_panitia text);
create temp table _t_catatan (urutan int, isi text);

""" % kolom_kontrol
    muat += I._isi('_t_tempat', tempat) + I._isi('_t_kontrol', isi) + I._isi('_t_kejadian', kej) \
        + I._isi('_t_catatan', catatan)

    dasar = I.buat_sql(skema)
    if PENANDA_LAPORAN not in dasar or PENANDA_HASIL not in dasar:
        raise RuntimeError('impor_skema.py berubah: penanda laporan tidak ditemukan')
    depan, belakang = dasar.split(PENANDA_LAPORAN, 1)
    tengah, hasil = (PENANDA_LAPORAN + belakang).split(PENANDA_HASIL, 1)
    bersih = ''.join('drop table if exists %s;\n' % t for t in ('_t_tempat', '_t_kontrol', '_t_kejadian', '_t_catatan'))
    return depan + muat + BLOK_LEMBAR + tengah + bersih + '\n' + PENANDA_HASIL + hasil


def main(argv=None):
    ap = argparse.ArgumentParser(description='Buat SQL impor Lembar Kontrol PKL ke skema terpadu')
    ap.add_argument('berkas', help='lembar kontrol (.xlsx)')
    ap.add_argument('--tahun', required=True, help='tahun ajaran, mis. 2026/2027')
    ap.add_argument('--panitia', default='', help='"Nama Satu=user.satu;Nama Dua=user.dua" (akun admin)')
    ap.add_argument('--info-tempat', default='', help='berkas master (.xlsx) sumber alamat/kontak tempat PKL')
    ap.add_argument('--keluar', default=os.path.join(AKAR, 'hasil'), help='folder hasil')
    arg = ap.parse_args(argv)

    try:
        tahun_ajaran(arg.tahun)
        panitia = L._baca_panitia(arg.panitia)
        data = L.baca_lembar(arg.berkas)
        if arg.info_tempat:
            tak_cocok = L.tambah_info_tempat(data, L.baca_lembar(arg.info_tempat))
            if tak_cocok:
                print('Tempat tanpa alamat/kontak (tidak ada di master): %d' % len(tak_cocok))
    except (ValueError, OSError) as e:
        print('GAGAL:', e)
        return 1
    galat, peringatan = validasi(data)
    for p in peringatan:
        print('Peringatan -', p)
    if galat:
        print('\n%d masalah ditemukan; perbaiki lembar lalu jalankan lagi (tidak ada berkas dibuat):' % len(galat))
        for g in galat:
            print('  -', g)
        return 1

    skema, kontrol, kejadian = ubah_lembar(data, arg.tahun, panitia)
    sql = buat_sql_lembar(skema, kontrol, kejadian)
    os.makedirs(arg.keluar, exist_ok=True)
    p_sql = os.path.join(arg.keluar, 'impor-lembar-skema.sql')
    p_sandi = os.path.join(arg.keluar, 'daftar-sandi.csv')
    with open(p_sql, 'w', encoding='utf-8') as f:
        f.write(sql)
    I.tulis_daftar_sandi(p_sandi, skema)
    print('OK: %d murid, %d penempatan, %d akun, %d kelas, %d kejadian.' % (
        len(skema['murid']), len(skema['penempatan']), len(skema['akun']), len(skema['kelas']), len(kejadian)))
    if not panitia:
        print('PERINGATAN: tanpa --panitia tidak ada akun admin baru. Pemasangan pertama wajib punya admin.')
    print('SQL          :', p_sql)
    print('Daftar sandi :', p_sandi)
    print('Setelah Run di SQL Editor, baca tabel hasil sampai habis; lalu atur masa PKL di halaman admin')
    print('(menu Pengaturan PKL). Hapus kedua berkas hasil setelah dipakai.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
