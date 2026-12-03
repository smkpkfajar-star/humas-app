-- =====================================================================
-- tests/uji-ki-sandi.sql  --  Uji wajib ganti sandi (07-ki-sandi.sql)
--
-- Cara  : setelah 01..07 terpasang, tempel SELURUH berkas ini ke Supabase
--         SQL Editor lalu Run sekali.
-- Hasil : pesan bergaya GALAT berjudul UJI-KI-SANDI (disengaja; sekaligus
--         membatalkan transaksi). Benar bila memuat '0 FAIL'.
-- Aman  : satu transaksi yang diakhiri rollback. Sandi di bawah hanya untuk uji.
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

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
select '00000000-0000-0000-0000-000000000000'::uuid, ('9a000000-0000-4000-8000-0000000000' || v.n)::uuid,
       'authenticated', 'authenticated', 'zz-ki-' || v.n || '@uji-ki.invalid',
       extensions.crypt('awal-uji-1234', extensions.gen_salt('bf')), now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(), '', '', '', ''
from (values ('01'), ('02'), ('11'), ('12')) as v(n);

insert into public.akun (id, nama, peran, nomor_induk)
select ('9a000000-0000-4000-8000-0000000000' || v.n)::uuid, 'ZZ KI ' || v.n, v.peran, 'zz-ki-' || v.n
from (values ('01', 'admin'), ('02', 'guru'), ('11', 'siswa'), ('12', 'siswa')) as v(n, peran);

select public.zz_ki_cek('akun siswa baru langsung wajib ganti, guru dan admin tidak', public.zz_ki_nilai($q$select count(*) from public.ki_wajib_sandi where akun_id::text like '9a000000-%'$q$) = 2);

select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000011');
select public.zz_ki_cek('siswa hanya melihat penandanya sendiri', public.zz_ki_nilai($q$select count(*) from public.ki_wajib_sandi$q$) = 1);
select public.zz_ki_cek('siswa tidak bisa menghapus penanda langsung', public.zz_ki_jalan($q$delete from public.ki_wajib_sandi$q$) = 'GALAT 42501');
select public.zz_ki_cek('sandi sekarang salah ditolak', public.zz_ki_jalan($q$select public.ki_ganti_sandi('salah-uji-1234', 'baru-uji-5678')$q$) = 'GALAT 28P01');
select public.zz_ki_cek('sandi baru sama ditolak', public.zz_ki_jalan($q$select public.ki_ganti_sandi('awal-uji-1234', 'awal-uji-1234')$q$) = 'GALAT 23514');
select public.zz_ki_cek('sandi baru pendek ditolak', public.zz_ki_jalan($q$select public.ki_ganti_sandi('awal-uji-1234', 'abc')$q$) = 'GALAT 23514');
select public.zz_ki_cek('yang ditolak tidak menghapus penanda', public.zz_ki_nilai($q$select count(*) from public.ki_wajib_sandi where akun_id = '9a000000-0000-4000-8000-000000000011'$q$) = 1);
select public.zz_ki_cek('siswa mengganti sandinya', public.zz_ki_jalan($q$select public.ki_ganti_sandi('awal-uji-1234', 'baru-uji-5678')$q$) = 'OK 1');
select public.zz_ki_cek('penanda hilang setelah diganti', public.zz_ki_nilai($q$select count(*) from public.ki_wajib_sandi where akun_id = '9a000000-0000-4000-8000-000000000011'$q$) = 0);
select public.zz_ki_kembali();
select public.zz_ki_cek('sandi baru tersimpan', public.zz_ki_nilai($q$select count(*) from auth.users where id = '9a000000-0000-4000-8000-000000000011' and encrypted_password = extensions.crypt('baru-uji-5678', encrypted_password)$q$) = 1);
select public.zz_ki_cek('sandi siswa lain tidak berubah', public.zz_ki_nilai($q$select count(*) from auth.users where id = '9a000000-0000-4000-8000-000000000012' and encrypted_password = extensions.crypt('awal-uji-1234', encrypted_password)$q$) = 1);

select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000002');
select public.zz_ki_cek('guru tidak melihat penanda siswa', public.zz_ki_nilai($q$select count(*) from public.ki_wajib_sandi$q$) = 0);
select public.zz_ki_cek('guru tidak memakai fungsi siswa', public.zz_ki_jalan($q$select public.ki_ganti_sandi('awal-uji-1234', 'baru-uji-5678')$q$) = 'GALAT 42501');
select public.zz_ki_kembali();

select public.zz_ki_anon();
select public.zz_ki_cek('tanpa masuk tidak bisa membaca penanda', public.zz_ki_jalan($q$select * from public.ki_wajib_sandi$q$) = 'GALAT 42501');
select public.zz_ki_cek('tanpa masuk tidak bisa mengganti sandi', public.zz_ki_jalan($q$select public.ki_ganti_sandi('awal-uji-1234', 'baru-uji-5678')$q$) = 'GALAT 42501');
select public.zz_ki_kembali();

select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000001');
select public.zz_ki_cek('admin melihat yang belum ganti', public.zz_ki_nilai($q$select count(*) from public.ki_wajib_sandi where akun_id::text like '9a000000-%'$q$) = 1);
select public.zz_ki_cek('admin mereset sandi siswa', public.zz_ki_jalan($q$select public.app_akun_ganti_sandi('9a000000-0000-4000-8000-000000000011', 'reset-uji-1234')$q$) = 'OK 1');
select public.zz_ki_cek('siswa yang direset wajib ganti lagi', public.zz_ki_nilai($q$select count(*) from public.ki_wajib_sandi where akun_id = '9a000000-0000-4000-8000-000000000011'$q$) = 1);
select public.zz_ki_cek('admin mereset sandi guru', public.zz_ki_jalan($q$select public.app_akun_ganti_sandi('9a000000-0000-4000-8000-000000000002', 'reset-uji-1234')$q$) = 'OK 1');
select public.zz_ki_cek('guru tidak pernah ditandai', public.zz_ki_nilai($q$select count(*) from public.ki_wajib_sandi where akun_id = '9a000000-0000-4000-8000-000000000002'$q$) = 0);
select public.zz_ki_kembali();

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
    raise exception 'UJI-KI-SANDI SELESAI: 0 FAIL, % LOLOS (ini bukan galat; transaksi sengaja dibatalkan)', n_ok;
  else
    raise exception 'UJI-KI-SANDI GAGAL: % FAIL, % LOLOS. Yang gagal: %', n_fail, n_ok, daftar;
  end if;
end;
$$;

rollback;
