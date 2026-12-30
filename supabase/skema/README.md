# Skema terpadu (kelas X-XII)

Jalankan berkas berikut berurutan di Supabase SQL Editor:

1. `01-inti.sql` : tahun ajaran, akun, kelas, murid, keanggotaan kelas, fungsi peran
2. `02-program.sql` : program, program per kelas, bawaan per tingkat, kehadiran program
3. `03-pkl.sql` : tabel dan pemicu PKL
4. `04-fungsi.sql` : jejak audit dan fungsi RPC
5. `tests/uji-rls.sql` : uji perilaku RLS (12 skenario)

Berkas `01` sampai `04` dijalankan sebagai postgres di SQL Editor; aman diulang (idempoten).
Bila sudah pernah memasang versi sebelumnya, cukup jalankan ulang `03` dan `04` (akses baca
pembimbing dan fungsi admin PKL ditambahkan di sana), lalu uji RLS.

Peralihan dari skema lama (cadangan, impor, penghapusan skema lama): lihat `PERALIHAN.md`.
`99-hapus-skema-lama.sql` bukan bagian urutan di atas; berkas itu menghapus data lama secara
permanen dan hanya berjalan dengan konfirmasi pemilik.

## Uji perilaku RLS (`tests/uji-rls.sql`)

- Jalankan **setelah** `01 → 04` terpasang: tempel seluruh berkas ke SQL Editor (peran
  postgres) lalu Run sekali.
- Hasil muncul di area hasil sebagai pesan bergaya galat berjudul `UJI-RLS ...`. Ini
  disengaja: Studio hanya menampilkan pernyataan terakhir, dan galat itu sekaligus
  membatalkan transaksi. Hasil yang benar memuat `0 FAIL`, yaitu
  `UJI-RLS SELESAI: 0 FAIL, N LOLOS (ini bukan galat; transaksi sengaja dibatalkan)`.
  Bila ada yang gagal: `UJI-RLS GAGAL: n FAIL, ...` diikuti nama skenario `[n]` dan galatnya.
- Uji ini hanya bisa dijalankan manusia di Supabase (butuh `auth.users`, peran
  `authenticated`/`anon`, dan `auth.uid()`); tidak ada uji otomatis yang menjalankannya.
- Aman: semuanya berjalan dalam satu transaksi yang diakhiri `rollback`, jadi data uji,
  fungsi bantu `zz_uji_*`, dan perubahan apa pun (termasuk tahun ajaran aktif yang
  dinonaktifkan sementara) tidak tertinggal. Tanpa kata sandi nyata.
- SQL Editor mungkin memperingatkan pernyataan `delete`/`update`; itu wajar, semuanya
  di-rollback.

Uji statis: `node --test tests/unit/skema.test.js`.

## Impor akun, kelas, murid, dan penempatan (`impor/impor_skema.py`)

Membuat satu berkas SQL dari Excel (lembar `Akun`, `Kelas`, `Murid`, `Penempatan`) atau dari
folder berisi `Akun.csv`, `Kelas.csv`, `Murid.csv`, `Penempatan.csv` (pemisah `,` atau `;`).
Skrip tidak terhubung ke database dan tidak butuh `service_role`.

| Lembar | Kolom |
| --- | --- |
| Akun | `nomor_induk`, `nama`, `peran` (admin/guru/siswa; kosong = siswa), `sandi` (kosong = acak 10 karakter; minimal 8) |
| Kelas | `tahun_ajaran` (mis. `2026/2027`), `nama`, `tingkat` (10/11/12), `jurusan`, `wali` (nomor_induk guru) |
| Murid | `nis` (boleh kosong), `nama`, `jurusan`, `kelas`, `akun` (nomor_induk akun siswa), `tahun_ajaran` (opsional) |
| Penempatan | `nis_atau_nama`, `kelas`, `guru` (nomor_induk guru), `tempat`, `mulai`, `selesai`, `tahun_ajaran` (opsional) |

- **Lembar Akun wajib memuat minimal satu akun admin saat pemasangan pertama** (peran `admin`,
  contoh `admin.humas` di templat). Impor adalah satu-satunya jalan membuat admin pertama:
  `app_akun_buat` hanya bisa dipanggil admin. Laporan impor memberi `peringatan` bila setelah impor
  database belum punya akun admin.
- Lembar yang tidak ada dianggap kosong, tetapi rujukan tetap diperiksa (wali/guru/akun harus ada
  di lembar Akun dengan peran yang benar; kelas harus ada di lembar Kelas). `tahun_ajaran` di Murid
  atau Penempatan hanya perlu bila nama kelas yang sama ada di beberapa tahun ajaran.
- Penempatan hanya bisa merujuk murid yang tercantum di lembar Murid (dicari lewat NIS, lalu lewat
  nama di kelas yang sama), dan murid itu harus anggota kelas yang disebut.
- Penempatan di kelas yang tingkatnya bukan 12 lolos validasi dengan **peringatan** di konsol: SQL
  akan melewatinya kecuali kelas itu menjalankan program PKL.
- Tahun ajaran dibuat dari lembar Kelas dengan masa bawaan **1 Juli sampai 30 Juni**; yang pertama di
  berkas dijadikan aktif hanya bila belum ada tahun ajaran aktif. Masa itu juga menjadi masa PKL/KI
  kelas (lewat `terapkan_program_bawaan` saat kelas dibuat); ubah di `program_kelas` bila perlu.
- Contoh: `python supabase/skema/impor/impor_skema.py --templat` menulis `impor/templat/*.csv`.

```
python supabase/skema/impor/impor_skema.py data.xlsx            # atau folder CSV
python supabase/skema/impor/impor_skema.py data.xlsx --keluar DIR
```

Bila ada kesalahan, semua ditampilkan per baris (`Murid baris 5: ...`) dan tidak ada berkas dibuat.
Bila lolos, hasilnya di `impor/hasil/` (tidak ikut git): `impor-skema.sql` dan `daftar-sandi.csv`.
Jalankan `impor-skema.sql` di SQL Editor **setelah** `01 → 04`; aman diulang (data yang sudah ada
dilewati, sandi akun lama tidak berubah). **Hapus kedua berkas hasil setelah dipakai**: keduanya
memuat kata sandi.

**Baca grid hasil setelah Run.** Pernyataan terakhir berkas adalah `select` laporan impor (Studio
tidak menampilkan `raise notice`): baris pertama ringkasan total, lalu jumlah per langkah/status,
lalu rincian setiap baris yang tidak dibuat. Status: `dibuat`, `dilewati-sudah-ada`,
`dilewati-gagal` (beserta alasannya, mis. kelas tidak menjalankan PKL), `peringatan` (mis. kelas
dibuat tanpa wali, akun murid tidak ditautkan). **Akun `dilewati-sudah-ada` sudah ada di database:
sandinya di `daftar-sandi.csv` TIDAK berlaku (sandi lama tetap); jangan bagikan sandi itu.**

Uji: `cd supabase/skema/impor && python -m unittest discover -s .`

## Impor Lembar Kontrol PKL (`impor/impor_lembar_skema.py`)

Untuk Lembar Kontrol PKL (Excel) yang sekarang, bukan empat lembar di atas:

    python supabase/skema/impor/impor_lembar_skema.py lembar.xlsx --tahun 2026/2027 \
        --panitia "Nama Panitia=nama.pengguna" [--info-tempat master.xlsx]

- Membuat akun guru dan panitia (admin), kelas XII, tempat, murid, penempatan beserta kolom
  kontrol, dan log kejadian. Pemasangan pertama wajib memakai `--panitia`.
- Aman diulang; kolom kontrol hanya mengisi yang masih kosong, isian di aplikasi tidak ditimpa.
- Murid tanpa guru pembimbing diimpor tanpa penempatan dan dilaporkan.
- Hasil di `impor/hasil/` (tidak ikut git). Jalankan SQL-nya, baca tabel hasil, atur masa PKL di
  menu **Pengaturan PKL**, lalu hapus berkas hasil.

## Data diri siswa KI (`05-ki.sql`)

Jalankan `05-ki.sql` setelah `01`-`04`, lalu `tests/uji-ki.sql` (hasil benar: `UJI-KI SELESAI: 0 FAIL`).
Data hanya terbaca oleh siswa pemiliknya, wali kelas tahun ajaran aktif, dan admin.

### Persetujuan data dan tambah akun (`06-ki-akun.sql`)

Jalankan `06-ki-akun.sql` setelah `05`, lalu `tests/uji-ki-akun.sql` (hasil benar: `UJI-KI-AKUN SELESAI: 0 FAIL`).
Sebelum dipasang, siswa tetap bisa menyimpan data, tetapi persetujuan belum tercatat dan admin belum bisa menambah siswa.

### Wajib ganti sandi awal (`07-ki-sandi.sql`)

Jalankan `07-ki-sandi.sql` setelah `06`, lalu `tests/uji-ki-sandi.sql` (hasil benar: `UJI-KI-SANDI SELESAI: 0 FAIL`).
Saat pertama dipasang semua akun siswa ditandai wajib ganti, termasuk yang sudah pernah mengganti.
Bila `04-fungsi.sql` dijalankan ulang, jalankan `07` lagi.

### Info KI (`08-ki-info.sql`)

Jalankan `08-ki-info.sql` setelah `07`, lalu `tests/uji-ki-info.sql` (hasil benar: `UJI-KI-INFO SELESAI: 0 FAIL`).
Satu info per tahun ajaran: ditulis admin, dibaca siswa peserta KI.

### Kelola akun (`09-ki-kelola.sql`)

Jalankan `09-ki-kelola.sql` setelah `08`, lalu `tests/uji-ki-kelola.sql` (hasil benar: `UJI-KI-KELOLA SELESAI: 0 FAIL`).
Akun nonaktif tidak bisa masuk (KI maupun PKL) dan keluar dari daftar peserta KI; datanya tidak dihapus.
Bila `05-ki.sql` dijalankan ulang, jalankan `09` lagi.

### Guru merangkap admin (`10-ki-akses.sql`)

Jalankan `10-ki-akses.sql` setelah `09`, lalu `tests/uji-ki-akses.sql` (hasil benar: `UJI-KI-AKSES SELESAI: 0 FAIL`).
Guru yang diberi akses tetap berperan guru; ia dihitung admin hanya dari panel admin KI dan superadmin PKL
(penanda `x-humas-panel`), tidak di panel guru maupun pembimbing. Status aktif/nonaktif berlaku untuk semua peran, kecuali akun sendiri.
Bila `01`, `03`, atau `09` dijalankan ulang, jalankan `10` lagi.

### Berkas & catatan wali kelas PKL (`11-pkl-walas.sql`)

Jalankan `11-pkl-walas.sql` setelah `10`, lalu `tests/uji-pkl-walas.sql` (hasil benar: `UJI-PKL-WALAS SELESAI: 0 FAIL`).
Wali kelas melihat berkas (status PKL, jurnal, MoU, BA), catatan pembimbing, dan menulis satu catatan sendiri
per murid di kelas yang ia walasi (menu "Berkas & catatan" di panel pembimbing). Pembimbing yang bukan wali,
siswa, dan admin tidak bisa menulis catatan wali kelas. Wali kelas juga bisa mengubah Status PKL murid di kelasnya,
termasuk status baru `Belum boleh PKL` (panitia mengubahnya lewat menu Murid dan melihat catatan wali kelas di sana).
Bila `01` atau `03` dijalankan ulang, jalankan `11` lagi.

### Ganti sandi semua guru (`12-pkl-sandi-guru.sql`)

Jalankan `12-pkl-sandi-guru.sql` setelah `11`, lalu `tests/uji-pkl-sandi-guru.sql` (hasil benar: `UJI-PKL-SANDI-GURU SELESAI: 0 FAIL`).
Dipakai tombol "Ganti sandi semua guru" di menu Akun superadmin PKL. Admin, guru berakses admin, dan siswa tidak berubah.

### Laporan KI (`13-ki-laporan.sql`)

Jalankan `13-ki-laporan.sql` setelah `12`, lalu `tests/uji-ki-laporan.sql` (hasil benar: `UJI-KI-LAPORAN SELESAI: 0 FAIL`).
Admin mengatur 2 tempat kunjungan per jurusan; siswa menulis satu laporan; wali kelas menerima atau meminta perbaikan.
Foto ada di bucket privat `ki-laporan` (maksimal 3 per tempat). Laporan terkirim terkunci sampai wali kelas meminta perbaikan.

### Mengimpor kelas XI (peserta KI)

    python supabase/skema/impor/buat_templat_ki.py "C:\lokasi\kelas-xi.xlsx"
    python supabase/skema/impor/impor_skema.py "C:\lokasi\kelas-xi.xlsx" --keluar supabase/skema/impor/hasil/ki

`nomor_induk`, `nis`, dan `akun` diisi NIS; `tingkat` 11; `sandi` dan `wali` dikosongkan. `--keluar`
jangan dihilangkan agar daftar sandi impor sebelumnya tidak tertimpa.
