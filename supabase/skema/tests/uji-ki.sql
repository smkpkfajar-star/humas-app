-- =====================================================================
-- tests/uji-ki.sql  --  Uji akses data diri siswa KI (05-ki.sql)
--
-- Cara  : setelah 01..05 terpasang, tempel SELURUH berkas ini ke Supabase
--         SQL Editor lalu Run sekali.
-- Hasil : pesan bergaya GALAT berjudul UJI-KI (disengaja; sekaligus
--         membatalkan transaksi). Benar bila memuat '0 FAIL'.
-- Aman  : satu transaksi yang diakhiri rollback; tidak ada data uji yang
--         tertinggal. Tahun ajaran aktif dinonaktifkan sementara di dalam
--         transaksi ini saja. Tanpa kata sandi.
-- =====================================================================

begin;

create temp table zz_ki_hasil (no int generated always as identity, nama text, ok boolean);
alter table zz_ki_hasil enable row level security;

create or replace function public.zz_ki_cek(p_nama text, p_ok boolean)
returns void language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  insert into pg_temp.zz_ki_hasil (nama, ok) values (p_nama, coalesce(p_ok, false));
end;
$$;

-- 'OK <baris>' atau 'GALAT <sqlstate>'; galat tidak membatalkan transaksi uji.
create or replace function public.zz_ki_jalan(p_sql text)
returns text language plpgsql
as $$
declare
  n bigint;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return 'OK ' || n;
exception when others then
  return 'GALAT ' || sqlstate;
end;
$$;

create or replace function public.zz_ki_nilai(p_sql text)
returns bigint language plpgsql
as $$
declare
  v bigint;
begin
  execute p_sql into v;
  return v;
exception when others then
  return null;
end;
$$;

create or replace function public.zz_ki_sebagai(p_uid uuid)
returns void language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end;
$$;

create or replace function public.zz_ki_anon()
returns void language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  execute 'set local role anon';
end;
$$;

create or replace function public.zz_ki_kembali()
returns void language plpgsql
as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
end;
$$;

grant execute on function public.zz_ki_cek(text, boolean) to public;
grant execute on function public.zz_ki_jalan(text) to public;
grant execute on function public.zz_ki_nilai(text) to public;
grant execute on function public.zz_ki_sebagai(uuid) to public;
grant execute on function public.zz_ki_anon() to public;
grant execute on function public.zz_ki_kembali() to public;

-- Data uji: ...01 admin, ...02 guru A (wali XI), ...03 guru B (bukan wali),
-- ...04 guru E (wali S1 tahun lalu), ...11 siswa S1 (XI), ...12 siswa S2 (XI),
-- ...13 siswa S3 (kelas X, tanpa program KI).
update public.tahun_ajaran set aktif = false where aktif;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
select '00000000-0000-0000-0000-000000000000'::uuid, ('9a000000-0000-4000-8000-0000000000' || v.n)::uuid,
       'authenticated', 'authenticated', 'zz-ki-' || v.n || '@uji-ki.invalid', '', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(), '', '', '', ''
from (values ('01'), ('02'), ('03'), ('04'), ('11'), ('12'), ('13')) as v(n);

insert into public.akun (id, nama, peran, nomor_induk)
select ('9a000000-0000-4000-8000-0000000000' || v.n)::uuid, 'ZZ KI ' || v.n, v.peran, 'zz-ki-' || v.n
from (values ('01', 'admin'), ('02', 'guru'), ('03', 'guru'), ('04', 'guru'),
             ('11', 'siswa'), ('12', 'siswa'), ('13', 'siswa')) as v(n, peran);

insert into public.tahun_ajaran (id, nama, mulai, selesai, aktif) values
  ('9e000000-0000-4000-8000-000000000001', 'UJI-KI 2098/2099', current_date - 30, current_date + 300, true),
  ('9e000000-0000-4000-8000-000000000002', 'UJI-KI 2097/2098', current_date - 400, current_date - 31, false);

insert into public.kelas (id, tahun_ajaran_id, tingkat, jurusan, nama, wali_id) values
  ('9c000000-0000-4000-8000-000000000011', '9e000000-0000-4000-8000-000000000001', 11, 'RPL', 'XI UJI KI',
   '9a000000-0000-4000-8000-000000000002'),
  ('9c000000-0000-4000-8000-000000000010', '9e000000-0000-4000-8000-000000000001', 10, 'RPL', 'X UJI KI', null),
  ('9c000000-0000-4000-8000-000000000090', '9e000000-0000-4000-8000-000000000002', 10, 'RPL', 'X UJI KI LAMA',
   '9a000000-0000-4000-8000-000000000004');

insert into public.murid (id, nis, nama, jurusan, akun_id) values
  ('9d000000-0000-4000-8000-000000000011', 'ZZKI-11', 'ZZ KI Siswa 1', 'RPL', '9a000000-0000-4000-8000-000000000011'),
  ('9d000000-0000-4000-8000-000000000012', 'ZZKI-12', 'ZZ KI Siswa 2', 'RPL', '9a000000-0000-4000-8000-000000000012'),
  ('9d000000-0000-4000-8000-000000000013', 'ZZKI-13', 'ZZ KI Siswa 3', 'RPL', '9a000000-0000-4000-8000-000000000013');

insert into public.keanggotaan_kelas (murid_id, kelas_id, tahun_ajaran_id) values
  ('9d000000-0000-4000-8000-000000000011', '9c000000-0000-4000-8000-000000000011', '9e000000-0000-4000-8000-000000000001'),
  ('9d000000-0000-4000-8000-000000000012', '9c000000-0000-4000-8000-000000000011', '9e000000-0000-4000-8000-000000000001'),
  ('9d000000-0000-4000-8000-000000000013', '9c000000-0000-4000-8000-000000000010', '9e000000-0000-4000-8000-000000000001'),
  ('9d000000-0000-4000-8000-000000000011', '9c000000-0000-4000-8000-000000000090', '9e000000-0000-4000-8000-000000000002');

-- Pembantu: SQL insert data diri untuk satu murid uji.
create or replace function public.zz_ki_isi(p_n text, p_wa text, p_sakit text)
returns text language sql
as $$
  select format('insert into public.ki_data_diri (murid_id, no_wa, ukuran_kaos, riwayat_penyakit, alergi_makanan, obat_khusus, nama_ortu, wa_ortu) values (%L, %L, ''L'', %L, ''tidak ada'', ''tidak ada'', ''ZZ Ortu'', ''081200000000'')',
                ('9d000000-0000-4000-8000-0000000000' || p_n)::uuid, p_wa, p_sakit);
$$;
grant execute on function public.zz_ki_isi(text, text, text) to public;

-- ---------------------------------------------------------------- siswa
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000011');
select public.zz_ki_cek('siswa mengisi data sendiri', public.zz_ki_jalan(public.zz_ki_isi('11', '081234567890', 'ZZRAHASIA asma')) = 'OK 1');
select public.zz_ki_cek('siswa mengubah data sendiri', public.zz_ki_jalan($q$update public.ki_data_diri set ukuran_kaos = 'XL' where murid_id = '9d000000-0000-4000-8000-000000000011'$q$) = 'OK 1');
select public.zz_ki_cek('siswa tidak bisa mengisi milik siswa lain', public.zz_ki_jalan(public.zz_ki_isi('12', '081234567890', 'x')) = 'GALAT 42501');
select public.zz_ki_cek('siswa tidak bisa menghapus', public.zz_ki_jalan($q$delete from public.ki_data_diri where murid_id = '9d000000-0000-4000-8000-000000000011'$q$) = 'OK 0');
select public.zz_ki_cek('siswa: daftar peserta kosong', public.zz_ki_nilai('select count(*) from public.ki_daftar_peserta()') = 0);
select public.zz_ki_kembali();

select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000012');
select public.zz_ki_cek('nomor WA salah ditolak', public.zz_ki_jalan(public.zz_ki_isi('12', 'abc', 'x')) = 'GALAT 23514');
select public.zz_ki_cek('siswa kedua mengisi', public.zz_ki_jalan(public.zz_ki_isi('12', '+6281234567', 'tidak ada')) = 'OK 1');
select public.zz_ki_cek('siswa hanya melihat miliknya', public.zz_ki_nilai('select count(*) from public.ki_data_diri') = 1);
select public.zz_ki_cek('siswa tidak bisa mengubah milik lain', public.zz_ki_jalan($q$update public.ki_data_diri set ukuran_kaos = 'S' where murid_id = '9d000000-0000-4000-8000-000000000011'$q$) = 'OK 0');
select public.zz_ki_kembali();

select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000013');
select public.zz_ki_cek('siswa kelas X (bukan peserta) ditolak', public.zz_ki_jalan(public.zz_ki_isi('13', '081234567890', 'x')) = 'GALAT 42501');
select public.zz_ki_kembali();

-- ---------------------------------------------------------------- guru
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000002');
select public.zz_ki_cek('wali membaca siswa kelasnya', public.zz_ki_nilai('select count(*) from public.ki_data_diri') = 2);
select public.zz_ki_cek('wali: daftar peserta berisi dua siswa lengkap', public.zz_ki_nilai('select count(*) from public.ki_daftar_peserta() where lengkap') = 2);
select public.zz_ki_cek('wali tidak bisa mengubah', public.zz_ki_jalan($q$update public.ki_data_diri set ukuran_kaos = 'S'$q$) = 'OK 0');
select public.zz_ki_cek('wali tidak bisa menghapus', public.zz_ki_jalan('delete from public.ki_data_diri') = 'OK 0');
select public.zz_ki_kembali();

select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000003');
select public.zz_ki_cek('guru bukan wali tidak membaca', public.zz_ki_nilai('select count(*) from public.ki_data_diri') = 0);
select public.zz_ki_cek('guru bukan wali: daftar kosong', public.zz_ki_nilai('select count(*) from public.ki_daftar_peserta()') = 0);
select public.zz_ki_kembali();

select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000004');
select public.zz_ki_cek('wali tahun lalu tidak membaca', public.zz_ki_nilai('select count(*) from public.ki_data_diri') = 0);
select public.zz_ki_cek('wali tahun lalu: daftar kosong', public.zz_ki_nilai('select count(*) from public.ki_daftar_peserta()') = 0);
select public.zz_ki_kembali();

-- ---------------------------------------------------------------- anon
select public.zz_ki_anon();
select public.zz_ki_cek('anon tidak membaca tabel', public.zz_ki_jalan('select 1 from public.ki_data_diri') = 'GALAT 42501');
select public.zz_ki_cek('anon tidak memanggil daftar peserta', public.zz_ki_jalan('select * from public.ki_daftar_peserta()') = 'GALAT 42501');
select public.zz_ki_kembali();

-- ---------------------------------------------------------------- admin
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000001');
select public.zz_ki_cek('admin membaca semua', public.zz_ki_nilai('select count(*) from public.ki_data_diri') = 2);
select public.zz_ki_cek('admin: daftar peserta', public.zz_ki_nilai('select count(*) from public.ki_daftar_peserta()') = 2);
select public.zz_ki_cek('admin menghapus', public.zz_ki_jalan($q$delete from public.ki_data_diri where murid_id = '9d000000-0000-4000-8000-000000000012'$q$) = 'OK 1');
select public.zz_ki_kembali();

-- ---------------------------------------------------------------- riwayat
select public.zz_ki_cek('riwayat tidak memuat data kesehatan',
  not exists (select 1 from public.jejak_audit j where concat_ws(' ', j.data::text, j.perubahan::text) like '%ZZRAHASIA%'));

do $$
declare
  n_ok bigint;
  n_fail bigint;
  daftar text;
begin
  select count(*) filter (where ok), count(*) filter (where not ok),
         coalesce(string_agg(nama, ' | ' order by no) filter (where not ok), '')
    into n_ok, n_fail, daftar
    from pg_temp.zz_ki_hasil;
  if n_fail = 0 then
    raise exception 'UJI-KI SELESAI: 0 FAIL, % LOLOS (ini bukan galat; transaksi sengaja dibatalkan)', n_ok;
  else
    raise exception 'UJI-KI GAGAL: % FAIL, % LOLOS. Yang gagal: %', n_fail, n_ok, daftar;
  end if;
end;
$$;

rollback;
