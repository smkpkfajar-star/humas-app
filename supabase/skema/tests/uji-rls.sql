-- =====================================================================
-- tests/uji-rls.sql  --  Uji perilaku RLS skema terpadu (kelas X-XII)
--
-- Tujuan : memastikan kebijakan RLS, pemicu, dan fungsi di 01-04 menolak
--          dan mengizinkan hal yang benar (12 skenario, lihat [1]..[12]).
-- Cara   : setelah 01-inti, 02-program, 03-pkl, 04-fungsi terpasang,
--          tempel SELURUH berkas ini ke Supabase SQL Editor (peran postgres)
--          lalu Run sekali. Hanya bisa dijalankan manusia di Supabase.
-- Hasil  : muncul di area hasil sebagai pesan bergaya GALAT berjudul UJI-RLS
--          (disengaja; galat itu juga membatalkan transaksi). Hasil yang
--          benar: 'UJI-RLS SELESAI: 0 FAIL, N LOLOS (ini bukan galat; ...)'.
--          Bila ada yang gagal: 'UJI-RLS GAGAL: n FAIL, ...' diikuti nama
--          skenario [n] dan galatnya.
-- Aman   : semuanya berjalan dalam SATU transaksi yang diakhiri rollback,
--          jadi tidak ada data uji, fungsi bantu, atau perubahan yang
--          tertinggal. Tahun ajaran aktif yang sudah ada dinonaktifkan
--          sementara di dalam transaksi ini saja (ikut di-rollback).
-- Peran  : peran ditukar dengan set local role authenticated / anon dan
--          klaim JWT request.jwt.claims (auth.uid()) di dalam transaksi.
-- Tanpa kata sandi nyata: akun uji memakai encrypted_password kosong;
-- uji ganti sandi memakai nilai acak yang dibuat saat dijalankan.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- Fungsi bantu uji (hilang saat rollback)
-- ---------------------------------------------------------------------

create temp table zz_uji_hasil (
  no   int generated always as identity,
  nama text not null,
  ok   boolean not null,
  ket  text not null default ''
);

-- Mencatat satu hasil uji. security definer agar bisa dipanggil dari peran
-- authenticated/anon dan tetap menulis ke tabel sementara milik postgres.
create or replace function public.zz_uji_cek(p_nama text, p_ok boolean, p_ket text default '')
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into pg_temp.zz_uji_hasil (nama, ok, ket)
  values (p_nama, coalesce(p_ok, false), coalesce(p_ket, ''));
  if coalesce(p_ok, false) then
    raise notice 'LOLOS: %', p_nama;
  else
    raise notice 'FAIL: % (%)', p_nama, coalesce(p_ket, '');
  end if;
end;
$$;

-- Menjalankan satu pernyataan sebagai peran saat ini di sub-transaksi.
-- Hasil: 'OK <jumlah baris>' atau 'GALAT <sqlstate> <pesan>'. Galat tidak
-- pernah membatalkan transaksi uji.
create or replace function public.zz_uji_jalan(p_sql text)
returns text
language plpgsql
as $$
declare
  n bigint;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return 'OK ' || n;
exception when others then
  return 'GALAT ' || sqlstate || ' ' || sqlerrm;
end;
$$;

-- Menjalankan kueri satu nilai (count) sebagai peran saat ini; null bila galat.
create or replace function public.zz_uji_nilai(p_sql text)
returns bigint
language plpgsql
as $$
declare
  v bigint;
begin
  execute p_sql into v;
  return v;
exception when others then
  raise notice 'zz_uji_nilai galat % %', sqlstate, sqlerrm;
  return null;
end;
$$;

-- Tanggal hari ini menurut Asia/Jakarta (sama dengan pemicu skema).
create or replace function public.zz_uji_hari()
returns date
language sql
stable
as $$
  select (now() at time zone 'Asia/Jakarta')::date;
$$;

-- Bertindak sebagai pengguna masuk p_uid (auth.uid() = p_uid).
create or replace function public.zz_uji_sebagai(p_uid uuid)
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims',
                     json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end;
$$;

-- Bertindak sebagai pengunjung tanpa masuk (anon, auth.uid() null).
create or replace function public.zz_uji_anon()
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  execute 'set local role anon';
end;
$$;

-- Kembali menjadi postgres tanpa klaim.
create or replace function public.zz_uji_kembali()
returns void
language plpgsql
as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
end;
$$;

grant execute on function public.zz_uji_cek(text, boolean, text) to public;
grant execute on function public.zz_uji_jalan(text) to public;
grant execute on function public.zz_uji_nilai(text) to public;
grant execute on function public.zz_uji_hari() to public;
grant execute on function public.zz_uji_sebagai(uuid) to public;
grant execute on function public.zz_uji_anon() to public;
grant execute on function public.zz_uji_kembali() to public;

-- ---------------------------------------------------------------------
-- Data uji (sebagai postgres, melewati RLS)
--   akun  a...01 admin, a...02 guru A (wali XI & XII), a...03 guru B
--         (pembimbing S1), a...04 guru C (tidak terkait), a...05 siswa S1,
--         a...06 siswa S2, a...07 guru D (tanpa keterikatan, untuk [9]),
--         a...08 guru E (mantan wali S1: wali XI RPL 1 tahun lain, untuk [11])
--   tahun e...01 aktif (hari ini +/- 60 hari), e...02 tahun lain
--   kelas c...10 X RPL 1, c...11 XI RPL 1, c...12 XII RPL 1,
--         c...20 X RPL 1 (tahun lain), c...21 XI RPL 1 (tahun lain, wali guru E)
--   murid d...01 S1 (XII; tahun lain di XI RPL 1 c...21), d...02 S2 (X),
--         d...03 murid XI, d...04 murid [2]
--   tempat f...01, f...02; penempatan b...01 (S1 -> guru B)
-- ---------------------------------------------------------------------

-- Paling banyak satu tahun ajaran aktif: nonaktifkan sementara yang ada.
update public.tahun_ajaran set aktif = false where aktif;

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
select '00000000-0000-0000-0000-000000000000'::uuid, v.id::uuid, 'authenticated', 'authenticated',
       v.surel, '', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(),
       '', '', '', ''
from (values
  ('a0000000-0000-4000-8000-000000000001', 'zz-uji-admin@uji-rls.invalid'),
  ('a0000000-0000-4000-8000-000000000002', 'zz-uji-guru-a@uji-rls.invalid'),
  ('a0000000-0000-4000-8000-000000000003', 'zz-uji-guru-b@uji-rls.invalid'),
  ('a0000000-0000-4000-8000-000000000004', 'zz-uji-guru-c@uji-rls.invalid'),
  ('a0000000-0000-4000-8000-000000000005', 'zz-uji-siswa-1@uji-rls.invalid'),
  ('a0000000-0000-4000-8000-000000000006', 'zz-uji-siswa-2@uji-rls.invalid'),
  ('a0000000-0000-4000-8000-000000000007', 'zz-uji-guru-d@uji-rls.invalid'),
  ('a0000000-0000-4000-8000-000000000008', 'zz-uji-guru-e@uji-rls.invalid')
) as v(id, surel);

insert into public.akun (id, nama, peran, nomor_induk) values
  ('a0000000-0000-4000-8000-000000000001', 'ZZ Uji Admin',   'admin', 'zz-uji-admin'),
  ('a0000000-0000-4000-8000-000000000002', 'ZZ Uji Guru A',  'guru',  'zz-uji-guru-a'),
  ('a0000000-0000-4000-8000-000000000003', 'ZZ Uji Guru B',  'guru',  'zz-uji-guru-b'),
  ('a0000000-0000-4000-8000-000000000004', 'ZZ Uji Guru C',  'guru',  'zz-uji-guru-c'),
  ('a0000000-0000-4000-8000-000000000005', 'ZZ Uji Siswa 1', 'siswa', 'zz-uji-siswa-1'),
  ('a0000000-0000-4000-8000-000000000006', 'ZZ Uji Siswa 2', 'siswa', 'zz-uji-siswa-2'),
  ('a0000000-0000-4000-8000-000000000007', 'ZZ Uji Guru D',  'guru',  'zz-uji-guru-d'),
  ('a0000000-0000-4000-8000-000000000008', 'ZZ Uji Guru E',  'guru',  'zz-uji-guru-e');

-- Tahun ajaran aktif dibuat SEBELUM kelas (program bawaan memakai tanggalnya).
insert into public.tahun_ajaran (id, nama, mulai, selesai, aktif) values
  ('e0000000-0000-4000-8000-000000000001', 'UJI-RLS 2098/2099',
   public.zz_uji_hari() - 60, public.zz_uji_hari() + 60, true),
  ('e0000000-0000-4000-8000-000000000002', 'UJI-RLS 2097/2098',
   public.zz_uji_hari() - 425, public.zz_uji_hari() - 61, false);

insert into public.kelas (id, tahun_ajaran_id, tingkat, jurusan, nama, wali_id) values
  ('c0000000-0000-4000-8000-000000000010', 'e0000000-0000-4000-8000-000000000001', 10, 'RPL', 'X RPL 1', null),
  ('c0000000-0000-4000-8000-000000000011', 'e0000000-0000-4000-8000-000000000001', 11, 'RPL', 'XI RPL 1',
   'a0000000-0000-4000-8000-000000000002'),
  ('c0000000-0000-4000-8000-000000000012', 'e0000000-0000-4000-8000-000000000001', 12, 'RPL', 'XII RPL 1',
   'a0000000-0000-4000-8000-000000000002'),
  ('c0000000-0000-4000-8000-000000000020', 'e0000000-0000-4000-8000-000000000002', 10, 'RPL', 'X RPL 1', null),
  ('c0000000-0000-4000-8000-000000000021', 'e0000000-0000-4000-8000-000000000002', 11, 'RPL', 'XI RPL 1',
   'a0000000-0000-4000-8000-000000000008');

insert into public.murid (id, nis, nama, jurusan, akun_id) values
  ('d0000000-0000-4000-8000-000000000001', 'ZZUJI-001', 'ZZ Uji Siswa 1', 'RPL', 'a0000000-0000-4000-8000-000000000005'),
  ('d0000000-0000-4000-8000-000000000002', 'ZZUJI-002', 'ZZ Uji Siswa 2', 'RPL', 'a0000000-0000-4000-8000-000000000006'),
  ('d0000000-0000-4000-8000-000000000003', 'ZZUJI-003', 'ZZ Uji Murid XI', 'RPL', null),
  ('d0000000-0000-4000-8000-000000000004', 'ZZUJI-004', 'ZZ Uji Murid Pindah', 'RPL', null);

insert into public.keanggotaan_kelas (murid_id, kelas_id, tahun_ajaran_id) values
  ('d0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000012', 'e0000000-0000-4000-8000-000000000001'),
  ('d0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000010', 'e0000000-0000-4000-8000-000000000001'),
  ('d0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000011', 'e0000000-0000-4000-8000-000000000001'),
  ('d0000000-0000-4000-8000-000000000004', 'c0000000-0000-4000-8000-000000000010', 'e0000000-0000-4000-8000-000000000001'),
  -- S1 tahun lalu di XI RPL 1 (wali guru E): guru E mantan wali S1
  ('d0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000021', 'e0000000-0000-4000-8000-000000000002');

insert into public.pkl_tempat (id, nama) values
  ('f0000000-0000-4000-8000-000000000001', 'ZZ Uji Tempat 1'),
  ('f0000000-0000-4000-8000-000000000002', 'ZZ Uji Tempat 2');

-- ---------------------------------------------------------------------
-- [1] Program bawaan otomatis lewat pemicu kelas
-- ---------------------------------------------------------------------

-- [1] kelas X tanpa program
select public.zz_uji_cek('[1] kelas X: program_kelas kosong',
  (select count(*) from public.program_kelas
    where kelas_id = 'c0000000-0000-4000-8000-000000000010') = 0);
-- [1] kelas XI tepat ki
select public.zz_uji_cek('[1] kelas XI: program_kelas tepat ki',
  (select array_agg(p.kode order by p.kode) from public.program_kelas pk
     join public.program p on p.id = pk.program_id
    where pk.kelas_id = 'c0000000-0000-4000-8000-000000000011') = array['ki']);
-- [1] kelas XII tepat pkl
select public.zz_uji_cek('[1] kelas XII: program_kelas tepat pkl',
  (select array_agg(p.kode order by p.kode) from public.program_kelas pk
     join public.program p on p.id = pk.program_id
    where pk.kelas_id = 'c0000000-0000-4000-8000-000000000012') = array['pkl']);

-- Data PKL setelah [1]: jendela PKL XII = hari ini +/- 60 hari, maks_kunjungan 3
-- (minimum yang diizinkan: 1 penerjunan + 1 monitoring + 1 penarikan).
update public.program_kelas pk
   set pengaturan = '{"maks_kunjungan": 3}'::jsonb,
       mulai = public.zz_uji_hari() - 60,
       selesai = public.zz_uji_hari() + 60
  from public.program p
 where p.id = pk.program_id and p.kode = 'pkl'
   and pk.kelas_id = 'c0000000-0000-4000-8000-000000000012';

insert into public.pkl_penempatan (id, murid_id, kelas_id, guru_id, tempat_id) values
  ('b0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001',
   'c0000000-0000-4000-8000-000000000012', 'a0000000-0000-4000-8000-000000000003',
   'f0000000-0000-4000-8000-000000000001');

-- ---------------------------------------------------------------------
-- [2] Satu murid satu kelas per tahun ajaran (sebagai postgres)
--     Murid d...04 sudah anggota X RPL 1 tahun aktif.
-- ---------------------------------------------------------------------

-- [2] kelas kedua di tahun ajaran yang sama ditolak (23505)
select public.zz_uji_cek('[2] murid di dua kelas tahun ajaran sama ditolak (unik)', r like 'GALAT 23505%', r)
from (select public.zz_uji_jalan($q$
  insert into public.keanggotaan_kelas (murid_id, kelas_id, tahun_ajaran_id)
  values ('d0000000-0000-4000-8000-000000000004', 'c0000000-0000-4000-8000-000000000011',
          'e0000000-0000-4000-8000-000000000001')
$q$) as r offset 0) s;
-- [2] kelas di tahun ajaran lain berhasil
select public.zz_uji_cek('[2] murid di kelas tahun ajaran lain berhasil', r = 'OK 1', r)
from (select public.zz_uji_jalan($q$
  insert into public.keanggotaan_kelas (murid_id, kelas_id, tahun_ajaran_id)
  values ('d0000000-0000-4000-8000-000000000004', 'c0000000-0000-4000-8000-000000000020',
          'e0000000-0000-4000-8000-000000000002')
$q$) as r offset 0) s;

-- ---------------------------------------------------------------------
-- [3] Tulis kelas: hanya admin
-- ---------------------------------------------------------------------

select public.zz_uji_sebagai('a0000000-0000-4000-8000-000000000001');  -- admin
-- [3] admin insert kelas
select public.zz_uji_cek('[3] admin: insert kelas berhasil', r = 'OK 1', r)
from (select public.zz_uji_jalan($q$
  insert into public.kelas (id, tahun_ajaran_id, tingkat, jurusan, nama)
  values ('c0000000-0000-4000-8000-000000000039', 'e0000000-0000-4000-8000-000000000001', 10, 'RPL', 'X RPL 9')
$q$) as r offset 0) s;
-- [3] admin update kelas
select public.zz_uji_cek('[3] admin: update kelas berhasil', r = 'OK 1', r)
from (select public.zz_uji_jalan($q$
  update public.kelas set jurusan = 'TKJ' where id = 'c0000000-0000-4000-8000-000000000039'
$q$) as r offset 0) s;
select public.zz_uji_kembali();

select public.zz_uji_sebagai('a0000000-0000-4000-8000-000000000002');  -- guru A
-- [3] guru insert kelas ditolak
select public.zz_uji_cek('[3] guru A: insert kelas ditolak (42501)', r like 'GALAT 42501%', r)
from (select public.zz_uji_jalan($q$
  insert into public.kelas (tahun_ajaran_id, tingkat, jurusan, nama)
  values ('e0000000-0000-4000-8000-000000000001', 10, 'RPL', 'X RPL 8')
$q$) as r offset 0) s;
-- [3] guru update kelas ditolak (42501 atau 0 baris)
select public.zz_uji_cek('[3] guru A: update kelas ditolak', r like 'GALAT 42501%' or r = 'OK 0', r)
from (select public.zz_uji_jalan($q$
  update public.kelas set jurusan = 'TKJ' where id = 'c0000000-0000-4000-8000-000000000010'
$q$) as r offset 0) s;
select public.zz_uji_kembali();

select public.zz_uji_sebagai('a0000000-0000-4000-8000-000000000005');  -- siswa S1
-- [3] siswa insert kelas ditolak
select public.zz_uji_cek('[3] siswa S1: insert kelas ditolak (42501)', r like 'GALAT 42501%', r)
from (select public.zz_uji_jalan($q$
  insert into public.kelas (tahun_ajaran_id, tingkat, jurusan, nama)
  values ('e0000000-0000-4000-8000-000000000001', 10, 'RPL', 'X RPL 7')
$q$) as r offset 0) s;
-- [3] siswa update kelas ditolak (42501 atau 0 baris)
select public.zz_uji_cek('[3] siswa S1: update kelas ditolak', r like 'GALAT 42501%' or r = 'OK 0', r)
from (select public.zz_uji_jalan($q$
  update public.kelas set jurusan = 'TKJ' where id = 'c0000000-0000-4000-8000-000000000010'
$q$) as r offset 0) s;
-- [3] siswa memanggil terapkan_program_bawaan lewat RPC ditolak (hanya pemicu yang memanggilnya)
select public.zz_uji_cek('[3] siswa S1: terapkan_program_bawaan ditolak (42501)', r like 'GALAT 42501%', r)
from (select public.zz_uji_jalan($q$
  select public.terapkan_program_bawaan('c0000000-0000-4000-8000-000000000010')
$q$) as r offset 0) s;
select public.zz_uji_kembali();

-- [3] kelas X RPL 1 tetap RPL
select public.zz_uji_cek('[3] kelas X RPL 1 tidak berubah oleh guru/siswa',
  (select jurusan from public.kelas where id = 'c0000000-0000-4000-8000-000000000010') = 'RPL');

-- ---------------------------------------------------------------------
-- [5] bagian 1: guru B (pembimbing S1) mencatat penerjunan
--     (dijalankan sebelum [4] agar [4] punya kunjungan untuk dilihat dan
--     kuota belum penuh, sehingga penolakan [4] murni karena RLS)
-- ---------------------------------------------------------------------

select public.zz_uji_sebagai('a0000000-0000-4000-8000-000000000003');  -- guru B
-- [5] penerjunan pertama berhasil
select public.zz_uji_cek('[5] guru B: insert kunjungan penerjunan berhasil', r = 'OK 1', r)
from (select public.zz_uji_jalan($q$
  insert into public.pkl_kunjungan (penempatan_id, guru_id, tanggal, jenis, kehadiran, sikap, kesesuaian)
  values ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003',
          public.zz_uji_hari() - 10, 'penerjunan', 'hadir', 4, 4)
$q$) as r offset 0) s;
select public.zz_uji_kembali();

-- ---------------------------------------------------------------------
-- [4] Guru A: wali XII RPL 1, bukan pembimbing S1
-- ---------------------------------------------------------------------

select public.zz_uji_sebagai('a0000000-0000-4000-8000-000000000002');  -- guru A
-- [4] wali melihat penempatan S1
select public.zz_uji_cek('[4] guru A (wali): melihat penempatan S1',
  public.zz_uji_nilai($q$select count(*) from public.pkl_penempatan
                         where id = 'b0000000-0000-4000-8000-000000000001'$q$) = 1);
-- [4] wali melihat kunjungan S1
select public.zz_uji_cek('[4] guru A (wali): melihat kunjungan S1',
  public.zz_uji_nilai($q$select count(*) from public.pkl_kunjungan
                         where penempatan_id = 'b0000000-0000-4000-8000-000000000001'$q$) = 1);
-- [4] wali tidak dapat insert kunjungan atas namanya
select public.zz_uji_cek('[4] guru A (wali): insert kunjungan ditolak (42501)', r like 'GALAT 42501%', r)
from (select public.zz_uji_jalan($q$
  insert into public.pkl_kunjungan (penempatan_id, guru_id, tanggal, jenis, kehadiran, sikap, kesesuaian)
  values ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002',
          public.zz_uji_hari() - 8, 'monitoring', 'hadir', 3, 3)
$q$) as r offset 0) s;
-- [4] wali tidak dapat insert kunjungan atas nama pembimbing
select public.zz_uji_cek('[4] guru A (wali): insert kunjungan atas nama guru B ditolak (42501)', r like 'GALAT 42501%', r)
from (select public.zz_uji_jalan($q$
  insert into public.pkl_kunjungan (penempatan_id, guru_id, tanggal, jenis, kehadiran, sikap, kesesuaian)
  values ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003',
          public.zz_uji_hari() - 8, 'monitoring', 'hadir', 3, 3)
$q$) as r offset 0) s;
select public.zz_uji_kembali();

-- ---------------------------------------------------------------------
-- [5] bagian 2: aturan kunjungan (maks_kunjungan = 3, monitoring maks 1)
-- ---------------------------------------------------------------------

-- Jadwal penerjunan/penarikan di pengaturan PKL XII divalidasi jaga_program_kelas
-- (sebagai postgres). Yang ditolak tidak mengubah data; yang lolos hanya string kosong
-- (= tidak diisi), jadi aturan kunjungan di bawah tidak berubah.
-- [5] tanggal mustahil ditolak dengan pesan jelas, bukan galat cast mentah (22008)
select public.zz_uji_cek('[5] jadwal penerjunan 2027-02-30 ditolak (23514)', r like 'GALAT 23514%YYYY-MM-DD%', r)
from (select public.zz_uji_jalan($q$
  update public.program_kelas pk
     set pengaturan = pk.pengaturan || '{"jadwal_penerjunan_mulai": "2027-02-30", "jadwal_penerjunan_selesai": "2027-03-10"}'::jsonb
    from public.program p
   where p.id = pk.program_id and p.kode = 'pkl' and pk.kelas_id = 'c0000000-0000-4000-8000-000000000012'
$q$) as r offset 0) s;
-- [5] jadwal tidak berpasangan ditolak
select public.zz_uji_cek('[5] jadwal penarikan hanya mulai ditolak (23514)', r like 'GALAT 23514%sekaligus%', r)
from (select public.zz_uji_jalan($q$
  update public.program_kelas pk
     set pengaturan = pk.pengaturan || '{"jadwal_penarikan_mulai": "2027-01-04", "jadwal_penarikan_selesai": ""}'::jsonb
    from public.program p
   where p.id = pk.program_id and p.kode = 'pkl' and pk.kelas_id = 'c0000000-0000-4000-8000-000000000012'
$q$) as r offset 0) s;
-- [5] selesai sebelum mulai ditolak
select public.zz_uji_cek('[5] jadwal penarikan selesai sebelum mulai ditolak (23514)', r like 'GALAT 23514%sebelum mulai%', r)
from (select public.zz_uji_jalan($q$
  update public.program_kelas pk
     set pengaturan = pk.pengaturan || '{"jadwal_penarikan_mulai": "2027-03-10", "jadwal_penarikan_selesai": "2027-03-01"}'::jsonb
    from public.program p
   where p.id = pk.program_id and p.kode = 'pkl' and pk.kelas_id = 'c0000000-0000-4000-8000-000000000012'
$q$) as r offset 0) s;
-- [5] string kosong = tidak diisi, diterima (dan pkl_jaga_kuota tetap berjalan di bawah)
select public.zz_uji_cek('[5] jadwal penerjunan string kosong diterima', r = 'OK 1', r)
from (select public.zz_uji_jalan($q$
  update public.program_kelas pk
     set pengaturan = pk.pengaturan || '{"jadwal_penerjunan_mulai": "", "jadwal_penerjunan_selesai": ""}'::jsonb
    from public.program p
   where p.id = pk.program_id and p.kode = 'pkl' and pk.kelas_id = 'c0000000-0000-4000-8000-000000000012'
$q$) as r offset 0) s;

select public.zz_uji_sebagai('a0000000-0000-4000-8000-000000000003');  -- guru B
-- [5] penerjunan kedua ditolak
select public.zz_uji_cek('[5] guru B: penerjunan kedua ditolak', r like 'GALAT 23514%penerjunan%sudah dicatat%', r)
from (select public.zz_uji_jalan($q$
  insert into public.pkl_kunjungan (penempatan_id, guru_id, tanggal, jenis, kehadiran, sikap, kesesuaian)
  values ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003',
          public.zz_uji_hari() - 10, 'penerjunan', 'hadir', 4, 4)
$q$) as r offset 0) s;
-- [5] tanggal masa depan ditolak
select public.zz_uji_cek('[5] guru B: kunjungan bertanggal masa depan ditolak', r like 'GALAT 23514%masa depan%', r)
from (select public.zz_uji_jalan($q$
  insert into public.pkl_kunjungan (penempatan_id, guru_id, tanggal, jenis, kehadiran, sikap, kesesuaian)
  values ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003',
          public.zz_uji_hari() + 1, 'monitoring', 'hadir', 4, 4)
$q$) as r offset 0) s;
-- [5] di luar jendela program_kelas ditolak
select public.zz_uji_cek('[5] guru B: kunjungan di luar masa PKL ditolak', r like 'GALAT 23514%masa PKL%', r)
from (select public.zz_uji_jalan($q$
  insert into public.pkl_kunjungan (penempatan_id, guru_id, tanggal, jenis, kehadiran, sikap, kesesuaian)
  values ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003',
          public.zz_uji_hari() - 61, 'monitoring', 'hadir', 4, 4)
$q$) as r offset 0) s;
-- [5] monitoring (kunjungan ke-2 dari 3) berhasil
select public.zz_uji_cek('[5] guru B: monitoring berhasil (2 dari 3)', r = 'OK 1', r)
from (select public.zz_uji_jalan($q$
  insert into public.pkl_kunjungan (penempatan_id, guru_id, tanggal, jenis, kehadiran, sikap, kesesuaian)
  values ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003',
          public.zz_uji_hari() - 5, 'monitoring', 'hadir', 4, 4)
$q$) as r offset 0) s;
-- [5] penarikan (kunjungan ke-3 dari 3) berhasil
select public.zz_uji_cek('[5] guru B: penarikan berhasil (3 dari 3)', r = 'OK 1', r)
from (select public.zz_uji_jalan($q$
  insert into public.pkl_kunjungan (penempatan_id, guru_id, tanggal, jenis, kehadiran, sikap, kesesuaian)
  values ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003',
          public.zz_uji_hari() - 1, 'penarikan', 'hadir', 4, 4)
$q$) as r offset 0) s;
-- [5] kuota penuh ditolak
select public.zz_uji_cek('[5] guru B: kunjungan setelah maks_kunjungan penuh ditolak', r like 'GALAT 23514%Kuota kunjungan%penuh%', r)
from (select public.zz_uji_jalan($q$
  insert into public.pkl_kunjungan (penempatan_id, guru_id, tanggal, jenis, kehadiran, sikap, kesesuaian)
  values ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003',
          public.zz_uji_hari() - 3, 'monitoring', 'hadir', 4, 4)
$q$) as r offset 0) s;
select public.zz_uji_kembali();

-- ---------------------------------------------------------------------
-- [6] Guru C (tidak terkait) tidak melihat apa pun tentang S1
-- ---------------------------------------------------------------------

-- Tautan DUDI untuk tempat S1 (f...01; pembimbingnya guru B), dibuat sebagai postgres.
insert into public.pkl_tempat_tautan (id, tempat_id, token, kedaluwarsa) values
  ('70000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000001',
   'zz-uji-token-tempat-1', now() + interval '7 days');

select public.zz_uji_sebagai('a0000000-0000-4000-8000-000000000004');  -- guru C
-- [6] tautan tempat S1 tidak terlihat oleh guru yang tidak membimbing di tempat itu
select public.zz_uji_cek('[6] guru C: tautan tempat S1 tidak terlihat',
  public.zz_uji_nilai($q$select count(*) from public.pkl_tempat_tautan
                         where tempat_id = 'f0000000-0000-4000-8000-000000000001'$q$) = 0);
-- [6] penempatan tidak terlihat
select public.zz_uji_cek('[6] guru C: penempatan S1 tidak terlihat',
  public.zz_uji_nilai($q$select count(*) from public.pkl_penempatan
                         where id = 'b0000000-0000-4000-8000-000000000001'$q$) = 0);
-- [6] kunjungan tidak terlihat
select public.zz_uji_cek('[6] guru C: kunjungan S1 tidak terlihat',
  public.zz_uji_nilai($q$select count(*) from public.pkl_kunjungan
                         where penempatan_id = 'b0000000-0000-4000-8000-000000000001'$q$) = 0);
-- [6] murid tidak terlihat
select public.zz_uji_cek('[6] guru C: murid S1 tidak terlihat',
  public.zz_uji_nilai($q$select count(*) from public.murid
                         where id = 'd0000000-0000-4000-8000-000000000001'$q$) = 0);
-- [6] pkl_progres tidak memuat S1
select public.zz_uji_cek('[6] guru C: pkl_progres tidak memuat S1',
  public.zz_uji_nilai($q$select count(*) from public.pkl_progres()
                         where murid_id = 'd0000000-0000-4000-8000-000000000001'$q$) = 0);
select public.zz_uji_kembali();

-- Kontrol positif: pkl_progres memang memuat S1 bagi pembimbing dan wali.
select public.zz_uji_sebagai('a0000000-0000-4000-8000-000000000003');  -- guru B
-- [6] pembimbing melihat S1 di pkl_progres
select public.zz_uji_cek('[6] kontrol: guru B (pembimbing) melihat tepat 1 baris S1 di pkl_progres',
  public.zz_uji_nilai($q$select count(*) from public.pkl_progres()
                         where murid_id = 'd0000000-0000-4000-8000-000000000001'$q$) = 1);
-- [6] pembimbing melihat tautan tempat muridnya (kontrol positif uji tautan guru C)
select public.zz_uji_cek('[6] kontrol: guru B (pembimbing) melihat tepat 1 tautan tempat S1',
  public.zz_uji_nilai($q$select count(*) from public.pkl_tempat_tautan
                         where tempat_id = 'f0000000-0000-4000-8000-000000000001'$q$) = 1);
select public.zz_uji_kembali();

select public.zz_uji_sebagai('a0000000-0000-4000-8000-000000000002');  -- guru A
-- [6] wali melihat S1 di pkl_progres
select public.zz_uji_cek('[6] kontrol: guru A (wali) melihat tepat 1 baris S1 di pkl_progres',
  public.zz_uji_nilai($q$select count(*) from public.pkl_progres()
                         where murid_id = 'd0000000-0000-4000-8000-000000000001'$q$) = 1);
select public.zz_uji_kembali();

-- ---------------------------------------------------------------------
-- [7] Siswa hanya melihat dirinya sendiri
-- ---------------------------------------------------------------------

select public.zz_uji_sebagai('a0000000-0000-4000-8000-000000000005');  -- siswa S1
-- [7] S1 hanya melihat murid dirinya
select public.zz_uji_cek('[7] siswa S1: hanya melihat murid dirinya sendiri',
  public.zz_uji_nilai($q$select count(*) from public.murid$q$) = 1
  and public.zz_uji_nilai($q$select count(*) from public.murid
                             where id = 'd0000000-0000-4000-8000-000000000001'$q$) = 1);
-- [7] S1 hanya melihat penempatannya
select public.zz_uji_cek('[7] siswa S1: hanya melihat penempatannya sendiri',
  public.zz_uji_nilai($q$select count(*) from public.pkl_penempatan$q$) = 1
  and public.zz_uji_nilai($q$select count(*) from public.pkl_penempatan
                             where id = 'b0000000-0000-4000-8000-000000000001'$q$) = 1);
select public.zz_uji_kembali();

select public.zz_uji_sebagai('a0000000-0000-4000-8000-000000000006');  -- siswa S2
-- [7] S2 tidak melihat murid S1
select public.zz_uji_cek('[7] siswa S2: tidak melihat murid S1',
  public.zz_uji_nilai($q$select count(*) from public.murid
                         where id = 'd0000000-0000-4000-8000-000000000001'$q$) = 0);
-- [7] S2 tidak melihat penempatan S1
select public.zz_uji_cek('[7] siswa S2: tidak melihat penempatan S1',
  public.zz_uji_nilai($q$select count(*) from public.pkl_penempatan
                         where id = 'b0000000-0000-4000-8000-000000000001'$q$) = 0);
select public.zz_uji_kembali();

-- ---------------------------------------------------------------------
-- [8] anon: tidak bisa membaca tabel; hanya fungsi DUDI yang terbuka
-- ---------------------------------------------------------------------

select public.zz_uji_anon();
do $$
declare
  t text;
  r text;
begin
  foreach t in array array[
    'tahun_ajaran', 'akun', 'kelas', 'murid', 'keanggotaan_kelas',
    'program', 'program_kelas', 'program_bawaan_tingkat', 'kehadiran_program',
    'pkl_tempat', 'pkl_tempat_tautan', 'pkl_penempatan', 'pkl_kunjungan', 'pkl_jadwal',
    'pkl_kejadian', 'pkl_laporan', 'pkl_catatan', 'jejak_audit'
  ] loop
    r := public.zz_uji_jalan(format('select 1 from public.%I limit 1', t));
    -- [8] select tiap tabel ditolak
    perform public.zz_uji_cek('[8] anon: select ' || t || ' ditolak (42501)', r like 'GALAT 42501%', r);
  end loop;
end;
$$;
-- [8] pkl_dudi_ambil dengan token palsu
select public.zz_uji_cek('[8] anon: pkl_dudi_ambil token palsu memberi P0002', r like 'GALAT P0002%', r)
from (select public.zz_uji_jalan($q$select public.pkl_dudi_ambil('token-palsu')$q$) as r offset 0) s;
-- [8] pkl_progres ditolak
select public.zz_uji_cek('[8] anon: pkl_progres ditolak (42501)', r like 'GALAT 42501%', r)
from (select public.zz_uji_jalan($q$select * from public.pkl_progres()$q$) as r offset 0) s;
select public.zz_uji_kembali();

-- ---------------------------------------------------------------------
-- [9] Hapus akun: ditolak bila masih wali/pembimbing
-- ---------------------------------------------------------------------

select public.zz_uji_sebagai('a0000000-0000-4000-8000-000000000001');  -- admin
-- [9] hapus guru A (wali) ditolak
select public.zz_uji_cek('[9] admin: hapus guru A (wali) ditolak', r like 'GALAT 23503%wali kelas atau pembimbing%', r)
from (select public.zz_uji_jalan($q$select public.app_akun_hapus('a0000000-0000-4000-8000-000000000002')$q$) as r offset 0) s;
-- [9] hapus guru B (pembimbing) ditolak
select public.zz_uji_cek('[9] admin: hapus guru B (pembimbing) ditolak', r like 'GALAT 23503%wali kelas atau pembimbing%', r)
from (select public.zz_uji_jalan($q$select public.app_akun_hapus('a0000000-0000-4000-8000-000000000003')$q$) as r offset 0) s;
-- [9] hapus guru D (tanpa keterikatan) berhasil
select public.zz_uji_cek('[9] admin: hapus guru D (tanpa keterikatan) berhasil', r like 'OK%', r)
from (select public.zz_uji_jalan($q$select public.app_akun_hapus('a0000000-0000-4000-8000-000000000007')$q$) as r offset 0) s;
select public.zz_uji_kembali();

-- [9] guru D benar-benar terhapus, guru A masih ada
select public.zz_uji_cek('[9] guru D terhapus (akun dan auth.users), guru A tetap ada',
  not exists (select 1 from public.akun where id = 'a0000000-0000-4000-8000-000000000007')
  and not exists (select 1 from auth.users where id = 'a0000000-0000-4000-8000-000000000007')
  and exists (select 1 from public.akun where id = 'a0000000-0000-4000-8000-000000000002'));

-- ---------------------------------------------------------------------
-- [10] Tempat PKL penempatan hanya diubah panitia (admin)
-- ---------------------------------------------------------------------

select public.zz_uji_sebagai('a0000000-0000-4000-8000-000000000002');  -- guru A
-- [10] guru A (wali, bukan pembimbing) tidak dapat mengubah tempat_id
select public.zz_uji_cek('[10] guru A: ubah tempat_id ditolak', r like 'GALAT 42501%' or r = 'OK 0', r)
from (select public.zz_uji_jalan($q$
  update public.pkl_penempatan set tempat_id = 'f0000000-0000-4000-8000-000000000002'
   where id = 'b0000000-0000-4000-8000-000000000001'
$q$) as r offset 0) s;
select public.zz_uji_kembali();

select public.zz_uji_sebagai('a0000000-0000-4000-8000-000000000003');  -- guru B
-- [10] guru B (pembimbing) juga tidak dapat mengubah tempat_id
select public.zz_uji_cek('[10] guru B (pembimbing): ubah tempat_id ditolak (42501)', r like 'GALAT 42501%', r)
from (select public.zz_uji_jalan($q$
  update public.pkl_penempatan set tempat_id = 'f0000000-0000-4000-8000-000000000002'
   where id = 'b0000000-0000-4000-8000-000000000001'
$q$) as r offset 0) s;
select public.zz_uji_kembali();

-- [10] tempat masih tempat 1
select public.zz_uji_cek('[10] tempat_id tidak berubah oleh guru',
  (select tempat_id from public.pkl_penempatan where id = 'b0000000-0000-4000-8000-000000000001')
    = 'f0000000-0000-4000-8000-000000000001'::uuid);

select public.zz_uji_sebagai('a0000000-0000-4000-8000-000000000001');  -- admin
-- [10] admin dapat mengubah tempat_id
select public.zz_uji_cek('[10] admin: ubah tempat_id berhasil', r = 'OK 1', r)
from (select public.zz_uji_jalan($q$
  update public.pkl_penempatan set tempat_id = 'f0000000-0000-4000-8000-000000000002'
   where id = 'b0000000-0000-4000-8000-000000000001'
$q$) as r offset 0) s;
select public.zz_uji_kembali();

-- [10] tempat sekarang tempat 2
select public.zz_uji_cek('[10] tempat_id berubah oleh admin',
  (select tempat_id from public.pkl_penempatan where id = 'b0000000-0000-4000-8000-000000000001')
    = 'f0000000-0000-4000-8000-000000000002'::uuid);

-- ---------------------------------------------------------------------
-- [11] Kehadiran event: program uji jenis event untuk XII RPL 1 dan X RPL 1
--      (bukan XI RPL 1). Guru A wali XI dan XII, bukan wali X.
--      Masa event XII RPL 1 = hari ini +/- 60 hari; X RPL 1 tanpa batas.
--      Guru E mantan wali S1 (XI RPL 1 tahun lain, c...21).
-- ---------------------------------------------------------------------

insert into public.program (id, kode, nama, jenis) values
  ('90000000-0000-4000-8000-000000000001', 'zz-uji-event', 'ZZ Uji Event', 'event');
insert into public.program_kelas (program_id, kelas_id, mulai, selesai) values
  ('90000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000012',
   public.zz_uji_hari() - 60, public.zz_uji_hari() + 60),
  ('90000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000010', null, null);

select public.zz_uji_sebagai('a0000000-0000-4000-8000-000000000002');  -- guru A
-- [11] wali mencatat murid kelasnya
select public.zz_uji_cek('[11] guru A (wali XII): catat kehadiran S1 berhasil', r = 'OK 1', r)
from (select public.zz_uji_jalan($q$
  insert into public.kehadiran_program (program_id, murid_id, tanggal, status)
  values ('90000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001',
          public.zz_uji_hari(), 'hadir')
$q$) as r offset 0) s;
-- [11] murid kelas lain ditolak
select public.zz_uji_cek('[11] guru A: catat kehadiran murid kelas lain (X) ditolak (42501)', r like 'GALAT 42501%', r)
from (select public.zz_uji_jalan($q$
  insert into public.kehadiran_program (program_id, murid_id, tanggal, status)
  values ('90000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002',
          public.zz_uji_hari(), 'hadir')
$q$) as r offset 0) s;
-- [11] murid bukan anggota kelas program ditolak
select public.zz_uji_cek('[11] guru A: murid XI (bukan kelas peserta program) ditolak', r like 'GALAT 23514%tidak termasuk kelas peserta%', r)
from (select public.zz_uji_jalan($q$
  insert into public.kehadiran_program (program_id, murid_id, tanggal, status)
  values ('90000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000003',
          public.zz_uji_hari(), 'hadir')
$q$) as r offset 0) s;
select public.zz_uji_kembali();

-- [11] pencatat terisi otomatis
select public.zz_uji_cek('[11] dicatat_oleh = guru A',
  (select dicatat_oleh from public.kehadiran_program
    where program_id = '90000000-0000-4000-8000-000000000001'
      and murid_id = 'd0000000-0000-4000-8000-000000000001')
    = 'a0000000-0000-4000-8000-000000000002'::uuid);

-- Mantan wali: guru E wali kelas S1 tahun lalu (c...21), yang tidak menjalankan event.
select public.zz_uji_sebagai('a0000000-0000-4000-8000-000000000008');  -- guru E
-- [11] mantan wali tidak dapat mencatat kehadiran S1 untuk kelas S1 tahun ini
select public.zz_uji_cek('[11] guru E (mantan wali S1): catat kehadiran S1 ditolak (42501)', r like 'GALAT 42501%', r)
from (select public.zz_uji_jalan($q$
  insert into public.kehadiran_program (program_id, murid_id, tanggal, status)
  values ('90000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001',
          public.zz_uji_hari() - 2, 'hadir')
$q$) as r offset 0) s;
-- [11] mantan wali tidak melihat kehadiran S1
select public.zz_uji_cek('[11] guru E (mantan wali S1): kehadiran S1 tidak terlihat',
  public.zz_uji_nilai($q$select count(*) from public.kehadiran_program
                         where murid_id = 'd0000000-0000-4000-8000-000000000001'$q$) = 0);
select public.zz_uji_kembali();

select public.zz_uji_sebagai('a0000000-0000-4000-8000-000000000002');  -- guru A
-- [11] kontrol positif: wali sekarang melihat kehadiran S1
select public.zz_uji_cek('[11] kontrol: guru A (wali sekarang) melihat tepat 1 kehadiran S1',
  public.zz_uji_nilai($q$select count(*) from public.kehadiran_program
                         where murid_id = 'd0000000-0000-4000-8000-000000000001'$q$) = 1);
-- [11] kontrol positif: wali sekarang dapat mencatat hari lain
select public.zz_uji_cek('[11] kontrol: guru A (wali sekarang) catat kehadiran S1 kemarin berhasil', r = 'OK 1', r)
from (select public.zz_uji_jalan($q$
  insert into public.kehadiran_program (program_id, murid_id, tanggal, status)
  values ('90000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001',
          public.zz_uji_hari() - 1, 'hadir')
$q$) as r offset 0) s;
select public.zz_uji_kembali();

-- Event juga dijalankan kelas tahun lalu guru E, dengan masa tahun lalu.
insert into public.program_kelas (program_id, kelas_id, mulai, selesai) values
  ('90000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000021',
   public.zz_uji_hari() - 425, public.zz_uji_hari() - 61);

select public.zz_uji_sebagai('a0000000-0000-4000-8000-000000000008');  -- guru E
-- [11] mantan wali tidak dapat mencatat tanggal tahun ini lewat kelas lamanya
select public.zz_uji_cek('[11] guru E (mantan wali S1): catat di luar masa kelas lamanya ditolak (23514)',
  r like 'GALAT 23514%di luar masa program%', r)
from (select public.zz_uji_jalan($q$
  insert into public.kehadiran_program (program_id, murid_id, tanggal, status)
  values ('90000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001',
          public.zz_uji_hari() - 2, 'hadir')
$q$) as r offset 0) s;
select public.zz_uji_kembali();

select public.zz_uji_sebagai('a0000000-0000-4000-8000-000000000002');  -- guru A
-- [11] wali sekarang tidak dapat memakai masa kelas lain (kelas tahun lalu guru E)
select public.zz_uji_cek('[11] guru A: catat S1 di masa kelas tahun lalu (bukan kelasnya) ditolak (23514)',
  r like 'GALAT 23514%di luar masa program%', r)
from (select public.zz_uji_jalan($q$
  insert into public.kehadiran_program (program_id, murid_id, tanggal, status)
  values ('90000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001',
          public.zz_uji_hari() - 100, 'hadir')
$q$) as r offset 0) s;
select public.zz_uji_kembali();

-- Masa event XII RPL 1 berakhir kemarin: status/catatan tetap boleh dikoreksi,
-- tetapi mengubah tanggal diperiksa ulang.
update public.program_kelas set selesai = public.zz_uji_hari() - 1
 where program_id = '90000000-0000-4000-8000-000000000001'
   and kelas_id = 'c0000000-0000-4000-8000-000000000012';

select public.zz_uji_sebagai('a0000000-0000-4000-8000-000000000002');  -- guru A
-- [11] koreksi status setelah masa program berakhir berhasil
select public.zz_uji_cek('[11] guru A: koreksi status kehadiran S1 setelah masa program berakhir berhasil', r = 'OK 1', r)
from (select public.zz_uji_jalan($q$
  update public.kehadiran_program set status = 'izin', catatan = 'koreksi'
   where program_id = '90000000-0000-4000-8000-000000000001'
     and murid_id = 'd0000000-0000-4000-8000-000000000001'
     and tanggal = public.zz_uji_hari()
$q$) as r offset 0) s;
-- [11] mengubah tanggal ke luar masa program diperiksa ulang dan ditolak
select public.zz_uji_cek('[11] guru A: ubah tanggal kehadiran S1 ke luar masa program ditolak (23514)',
  r like 'GALAT 23514%di luar masa program%', r)
from (select public.zz_uji_jalan($q$
  update public.kehadiran_program set tanggal = public.zz_uji_hari() - 100
   where program_id = '90000000-0000-4000-8000-000000000001'
     and murid_id = 'd0000000-0000-4000-8000-000000000001'
     and tanggal = public.zz_uji_hari() - 1
$q$) as r offset 0) s;
select public.zz_uji_kembali();

-- [11] koreksi tersimpan, pencatat tidak berubah
select public.zz_uji_cek('[11] koreksi: status izin, dicatat_oleh tetap guru A',
  (select status = 'izin' and dicatat_oleh = 'a0000000-0000-4000-8000-000000000002'::uuid
     from public.kehadiran_program
    where program_id = '90000000-0000-4000-8000-000000000001'
      and murid_id = 'd0000000-0000-4000-8000-000000000001'
      and tanggal = public.zz_uji_hari()));

-- ---------------------------------------------------------------------
-- [12] jejak_audit: terisi, tanpa kata sandi, tidak terbaca guru
--      Kata sandi uji dibuat acak saat dijalankan (bukan literal).
-- ---------------------------------------------------------------------

select public.zz_uji_sebagai('a0000000-0000-4000-8000-000000000001');  -- admin
do $$
declare
  v_sandi text := 'Zz' || md5(random()::text || clock_timestamp()::text);
  r text;
begin
  perform set_config('zz_uji.sandi', v_sandi, true);
  r := public.zz_uji_jalan(format('select public.app_akun_ganti_sandi(%L, %L)',
                                  'a0000000-0000-4000-8000-000000000004', v_sandi));
  -- [12] ganti sandi berhasil
  perform public.zz_uji_cek('[12] admin: app_akun_ganti_sandi berhasil', r like 'OK%', r);
  r := public.zz_uji_jalan(format('select public.app_akun_buat(%L, %L, %L, %L)',
                                  'zz-uji-baru', 'ZZ Uji Akun Baru', 'siswa', v_sandi));
  -- [12] buat akun berhasil
  perform public.zz_uji_cek('[12] admin: app_akun_buat berhasil', r like 'OK%', r);
end;
$$;
select public.zz_uji_kembali();

-- [12] perubahan admin tercatat
select public.zz_uji_cek('[12] jejak_audit: update kelas oleh admin tercatat',
  exists (select 1 from public.jejak_audit
           where tabel = 'kelas' and aksi = 'UPDATE'
             and baris_id = 'c0000000-0000-4000-8000-000000000039'
             and pelaku = 'a0000000-0000-4000-8000-000000000001'));
-- [12] ubah tempat penempatan tercatat
select public.zz_uji_cek('[12] jejak_audit: ubah tempat_id penempatan oleh admin tercatat',
  exists (select 1 from public.jejak_audit
           where tabel = 'pkl_penempatan' and aksi = 'UPDATE'
             and baris_id = 'b0000000-0000-4000-8000-000000000001'
             and pelaku = 'a0000000-0000-4000-8000-000000000001'
             and perubahan ? 'tempat_id'));
-- [12] hapus akun tercatat
select public.zz_uji_cek('[12] jejak_audit: hapus akun guru D tercatat',
  exists (select 1 from public.jejak_audit
           where tabel = 'akun' and aksi = 'DELETE'
             and baris_id = 'a0000000-0000-4000-8000-000000000007'
             and pelaku = 'a0000000-0000-4000-8000-000000000001'));
-- [12] ganti sandi tercatat sebagai penanda SANDI
select public.zz_uji_cek('[12] jejak_audit: penanda SANDI tercatat',
  exists (select 1 from public.jejak_audit
           where tabel = 'akun' and aksi = 'SANDI'
             and baris_id = 'a0000000-0000-4000-8000-000000000004'
             and pelaku = 'a0000000-0000-4000-8000-000000000001'));
-- [12] tidak ada kata sandi di riwayat
select public.zz_uji_cek('[12] jejak_audit: tidak memuat kata sandi uji maupun hash sandi',
  coalesce(current_setting('zz_uji.sandi', true), '') <> ''
  and not exists (
    select 1 from public.jejak_audit j
     where strpos(concat_ws(' ', j.pelaku_nama, j.tabel, j.baris_id, j.subjek,
                            j.perubahan::text, j.data::text),
                  current_setting('zz_uji.sandi', true)) > 0)
  and not exists (
    select 1 from public.jejak_audit j
     where j.waktu >= now()
       and concat_ws(' ', j.perubahan::text, j.data::text) ~* 'encrypted_password|sandi|password'));

select public.zz_uji_sebagai('a0000000-0000-4000-8000-000000000002');  -- guru A
-- [12] guru tidak dapat membaca jejak_audit (42501 atau 0 baris)
select public.zz_uji_cek('[12] guru A: select jejak_audit tidak memberi baris',
  r like 'GALAT 42501%'
  or (r = 'OK 0' and public.zz_uji_nilai($q$select count(*) from public.jejak_audit$q$) = 0), r)
from (select public.zz_uji_jalan($q$select 1 from public.jejak_audit$q$) as r offset 0) s;
select public.zz_uji_kembali();

-- ---------------------------------------------------------------------
-- Bagian 2: akses pembimbing bukan wali dan fungsi admin PKL
-- (guru B pembimbing S1 dan bukan wali kelas mana pun; guru C tidak terkait)
-- ---------------------------------------------------------------------

select public.zz_uji_sebagai('a0000000-0000-4000-8000-000000000003');  -- guru B
-- [6] pembimbing bukan wali membaca murid bimbingannya
select public.zz_uji_cek('[6] pembimbing bukan wali: membaca murid S1',
  public.zz_uji_nilai($q$select count(*) from public.murid where id = 'd0000000-0000-4000-8000-000000000001'$q$) = 1);
-- [6] pembimbing bukan wali membaca keanggotaan murid bimbingannya
select public.zz_uji_cek('[6] pembimbing bukan wali: membaca keanggotaan S1',
  public.zz_uji_nilai($q$select count(*) from public.keanggotaan_kelas
    where murid_id = 'd0000000-0000-4000-8000-000000000001' and kelas_id = 'c0000000-0000-4000-8000-000000000012'$q$) = 1);
-- [3] guru memanggil fungsi admin ditolak
select public.zz_uji_cek('[3] guru B: pkl_murid_simpan ditolak (42501)', r like 'GALAT 42501%', r)
from (select public.zz_uji_jalan($q$select public.pkl_murid_simpan(null, 'ZZ', null, null,
  'c0000000-0000-4000-8000-000000000012', null, null, '{}'::jsonb)$q$) as r offset 0) s;
select public.zz_uji_kembali();

select public.zz_uji_sebagai('a0000000-0000-4000-8000-000000000004');  -- guru C
-- [6] guru tidak terkait tidak membaca murid maupun keanggotaan S1
select public.zz_uji_cek('[6] guru C: tidak membaca murid dan keanggotaan S1',
  public.zz_uji_nilai($q$select (select count(*) from public.murid where id = 'd0000000-0000-4000-8000-000000000001')
    + (select count(*) from public.keanggotaan_kelas where murid_id = 'd0000000-0000-4000-8000-000000000001')$q$) = 0);
select public.zz_uji_kembali();

select public.zz_uji_sebagai('a0000000-0000-4000-8000-000000000001');  -- admin
-- [12] admin menambah murid tanpa pembimbing
select public.zz_uji_cek('[12] admin: pkl_murid_simpan tanpa pembimbing', r like 'OK%', r)
from (select public.zz_uji_jalan($q$select public.pkl_murid_simpan(null, 'ZZ Uji Baru', 'ZZUJI-009', 'RPL',
  'c0000000-0000-4000-8000-000000000012', null, null, '{}'::jsonb)$q$) as r offset 0) s;
-- [12] admin menetapkan pembimbing
select public.zz_uji_cek('[12] admin: pkl_pindah_pembimbing berhasil', r like 'OK%', r)
from (select public.zz_uji_jalan($q$select public.pkl_pindah_pembimbing(
  array(select id from public.murid where nis = 'ZZUJI-009'), 'a0000000-0000-4000-8000-000000000002')$q$) as r offset 0) s;
-- [12] penempatan terbentuk
select public.zz_uji_cek('[12] admin: penempatan murid baru terbentuk',
  public.zz_uji_nilai($q$select count(*) from public.pkl_penempatan x join public.murid m on m.id = x.murid_id
    where m.nis = 'ZZUJI-009' and x.guru_id = 'a0000000-0000-4000-8000-000000000002'$q$) = 1);
-- [12] admin menyimpan pengaturan satu kelas
select public.zz_uji_cek('[12] admin: pkl_pengaturan_simpan berhasil', r like 'OK%', r)
from (select public.zz_uji_jalan($q$select public.pkl_pengaturan_simpan('c0000000-0000-4000-8000-000000000012',
  public.zz_uji_hari() - 60, public.zz_uji_hari() + 60, 5, '{}'::jsonb, '[]'::jsonb)$q$) as r offset 0) s;
-- [12] maks_kunjungan berubah
select public.zz_uji_cek('[12] admin: maks_kunjungan menjadi 5',
  public.zz_uji_nilai($q$select (pk.pengaturan->>'maks_kunjungan')::int from public.program_kelas pk
    join public.program p on p.id = pk.program_id and p.kode = 'pkl'
    where pk.kelas_id = 'c0000000-0000-4000-8000-000000000012'$q$) = 5);
-- [12] kunjungan murid baru
select public.zz_uji_cek('[12] admin: kunjungan murid baru tersimpan', r = 'OK 1', r)
from (select public.zz_uji_jalan($q$insert into public.pkl_kunjungan (id, penempatan_id, guru_id, tanggal, jenis, kehadiran, sikap, kesesuaian)
  select 'b0000000-0000-4000-8000-000000000099', x.id, x.guru_id, public.zz_uji_hari(), 'penerjunan', 'hadir', 3, 3
    from public.pkl_penempatan x join public.murid m on m.id = x.murid_id where m.nis = 'ZZUJI-009'$q$) as r offset 0) s;
-- [12] hapus murid
select public.zz_uji_cek('[12] admin: pkl_murid_hapus berhasil', r like 'OK%', r)
from (select public.zz_uji_jalan($q$select public.pkl_murid_hapus(
  (select id from public.murid where nis = 'ZZUJI-009'))$q$) as r offset 0) s;
-- [12] murid, penempatan, dan kunjungannya hilang
select public.zz_uji_cek('[12] admin: murid dan kunjungannya terhapus',
  public.zz_uji_nilai($q$select (select count(*) from public.murid where nis = 'ZZUJI-009')
    + (select count(*) from public.pkl_kunjungan where id = 'b0000000-0000-4000-8000-000000000099')$q$) = 0);
select public.zz_uji_kembali();

-- ---------------------------------------------------------------------
-- Ringkasan (hasil yang benar: '0 FAIL', kolom gagal kosong)
-- ---------------------------------------------------------------------

select count(*) filter (where ok)     as lolos,
       count(*) filter (where not ok) as fail,
       count(*) filter (where not ok) || ' FAIL' as hasil,
       coalesce(string_agg(nama || ' => ' || ket, E'\n' order by no) filter (where not ok), '') as gagal
  from pg_temp.zz_uji_hasil;

-- Studio hanya menampilkan hasil pernyataan terakhir; galat selalu tampil.
-- Maka ringkasan dilempar sebagai galat berjudul UJI-RLS (disengaja: ini juga
-- membatalkan transaksi). Hasil yang benar memuat '0 FAIL'.
do $$
declare
  n_ok   bigint;
  n_fail bigint;
  daftar text;
begin
  select count(*) filter (where ok), count(*) filter (where not ok),
         coalesce(string_agg(nama || ' => ' || ket, ' | ' order by no) filter (where not ok), '')
    into n_ok, n_fail, daftar
    from pg_temp.zz_uji_hasil;
  if n_fail = 0 then
    raise exception 'UJI-RLS SELESAI: 0 FAIL, % LOLOS (ini bukan galat; transaksi sengaja dibatalkan)', n_ok;
  else
    raise exception 'UJI-RLS GAGAL: % FAIL, % LOLOS. Yang gagal: %', n_fail, n_ok, daftar;
  end if;
end;
$$;

rollback;
