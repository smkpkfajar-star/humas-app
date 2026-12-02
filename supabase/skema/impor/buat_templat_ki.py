#!/usr/bin/env python3
"""Membuat file Excel kosong untuk impor siswa kelas XI (peserta KI).

Pemakaian:
    python supabase/skema/impor/buat_templat_ki.py "C:\\Users\\Anda\\Documents\\kelas-xi.xlsx"

Isi sheet Akun, Kelas, dan Murid, lalu impor dengan impor_skema.py memakai --keluar
supabase/skema/impor/hasil/ki agar daftar sandi sebelumnya tidak tertimpa.
Berkas yang sudah ada tidak ditimpa. Data siswa jangan disimpan di dalam repo.
"""
import argparse
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import impor_skema as I  # noqa: E402

LEMBAR = ('Akun', 'Kelas', 'Murid')
TEKS = {'Akun': ('nomor_induk', 'sandi'), 'Kelas': ('tahun_ajaran', 'tingkat', 'wali'), 'Murid': ('nis', 'akun')}


def buat(path):
    import openpyxl
    from openpyxl.styles import Font
    from openpyxl.utils import get_column_letter
    wb = openpyxl.Workbook()
    wb.remove(wb.active)
    for nama in LEMBAR:
        ws = wb.create_sheet(nama)
        ws.append(I.KOLOM[nama])
        for i, kolom in enumerate(I.KOLOM[nama], start=1):
            huruf = get_column_letter(i)
            ws.cell(row=1, column=i).font = Font(bold=True)
            ws.column_dimensions[huruf].width = 22
            if kolom in TEKS[nama]:
                # format teks: nol di depan NIS tidak hilang, "2026/2027" tidak jadi tanggal
                ws.column_dimensions[huruf].number_format = '@'
        ws.freeze_panes = 'A2'
    wb.save(path)


def main(argv=None):
    ap = argparse.ArgumentParser(description='Buat Excel kosong untuk impor siswa kelas XI')
    ap.add_argument('tujuan', help='lokasi berkas .xlsx yang akan dibuat')
    arg = ap.parse_args(argv)
    if os.path.exists(arg.tujuan):
        print('GAGAL: berkas sudah ada dan tidak ditimpa:', arg.tujuan)
        return 1
    try:
        buat(arg.tujuan)
    except OSError as e:
        print('GAGAL:', e)
        return 1
    print('Berkas dibuat:', arg.tujuan)
    return 0


if __name__ == '__main__':
    sys.exit(main())
