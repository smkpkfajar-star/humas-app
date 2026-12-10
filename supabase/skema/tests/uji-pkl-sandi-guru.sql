-- =====================================================================
-- tests/uji-pkl-sandi-guru.sql  --  Uji ganti sandi semua guru (12-pkl-sandi-guru.sql)
--
-- Cara  : setelah 01..12 terpasang, tempel SELURUH berkas ini ke Supabase
--         SQL Editor lalu Run sekali.
-- Hasil : pesan bergaya GALAT berjudul UJI-PKL-SANDI-GURU (disengaja; sekaligus
--         membatalkan transaksi). Benar bila memuat '0 FAIL'.
-- Aman  : satu transaksi yang diakhiri rollback, JADI jalankan seluruh berkas, jangan
--         sebagian: di tengah uji, sandi guru asli ikut diganti lalu dibatalkan.
--         Sandi ujinya acak tiap kali, sehingga tidak pernah menjadi sandi yang diketahui.
-- =====================================================================

begin;

create temp table zz_sg_hasil (no int generated always as identity, nama text, ok boolean);
alter table zz_sg_hasil enable row level security;

create or replace function public.zz_sg_cek(p_nama text, p_ok boolean)
returns void language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  insert into pg_temp.zz_sg_hasil (nama, ok) values (p_nama, coalesce(p_ok, false));
end;
$$;

-- Sandi acak sekali pakai; hanya berlaku di dalam transaksi ini.
select set_config('zz_sg.sandi', md5(gen_random_uuid()::text), true);

create or replace function public.zz_sg_sandi(p_panjang int)
returns text language sql
as $$ select left(rpad('', p_panjang * 2, current_setting('zz_sg.sandi')), p_panjang) $$;

-- 'OK <hasil>' atau 'GALAT <sqlstate>'; galat tidak membatalkan transaksi uji.
create or replace function public.zz_sg_ganti(p_panjang int)
returns text language plpgsql
as $$
begin
  return 'OK ' || public.app_ganti_sandi_semua_guru(public.zz_sg_sandi(p_panjang));
exception when others then
  return 'GALAT ' || sqlstate;
end;
$$;

create or replace function public.zz_sg_sebagai(p_uid uuid, p_panel text default '')
returns void language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('request.headers', json_build_object('x-humas-panel', p_panel)::text, true);
  execute 'set local role authenticated';
end;
$$;

create or replace function public.zz_sg_anon()
returns void language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  execute 'set local role anon';
end;
$$;

create or replace function public.zz_sg_kembali()
returns void language plpgsql
as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.headers', '', true);
end;
$$;

grant execute on function public.zz_sg_cek(text, boolean) to public;
grant execute on function public.zz_sg_sandi(int) to public;
grant execute on function public.zz_sg_ganti(int) to public;
grant execute on function public.zz_sg_sebagai(uuid, text) to public;
grant execute on function public.zz_sg_anon() to public;
grant execute on function public.zz_sg_kembali() to public;

-- 01 admin, 02 guru, 03 guru nonaktif, 04 guru berakses admin, 11 siswa
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
select '00000000-0000-0000-0000-000000000000'::uuid, ('9a000000-0000-4000-8000-0000000008' || v.n)::uuid,
       'authenticated', 'authenticated', 'zz-sg-' || v.n || '@uji-pkl.invalid', '', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(), '', '', '', ''
from (values ('01'), ('02'), ('03'), ('04'), ('11')) as v(n);

insert into public.akun (id, nama, peran, nomor_induk)
select ('9a000000-0000-4000-8000-0000000008' || v.n)::uuid, 'ZZ SG ' || v.n, v.peran, 'zz-sg-' || v.n
from (values ('01', 'admin'), ('02', 'guru'), ('03', 'guru'), ('04', 'guru'), ('11', 'siswa')) as v(n, peran);

insert into public.ki_akun_nonaktif (akun_id) values ('9a000000-0000-4000-8000-000000000803');
insert into public.ki_akses_admin (akun_id) values ('9a000000-0000-4000-8000-000000000804');
insert into auth.sessions (id, user_id, created_at, updated_at)
select gen_random_uuid(), ('9a000000-0000-4000-8000-0000000008' || v.n)::uuid, now(), now()
from (values ('01'), ('02')) as v(n);

-- ---------------------------------------------------------------- yang ditolak
select public.zz_sg_anon();
select public.zz_sg_cek('tanpa masuk ditolak', public.zz_sg_ganti(10) = 'GALAT 42501');
select public.zz_sg_kembali();

select public.zz_sg_sebagai('9a000000-0000-4000-8000-000000000811');
select public.zz_sg_cek('siswa ditolak', public.zz_sg_ganti(10) = 'GALAT 42501');
select public.zz_sg_kembali();

select public.zz_sg_sebagai('9a000000-0000-4000-8000-000000000802', 'admin');
select public.zz_sg_cek('guru biasa ditolak walau memakai penanda panel admin', public.zz_sg_ganti(10) = 'GALAT 42501');
select public.zz_sg_kembali();

select public.zz_sg_sebagai('9a000000-0000-4000-8000-000000000804');
select public.zz_sg_cek('guru berakses admin di luar panel admin ditolak', public.zz_sg_ganti(10) = 'GALAT 42501');
select public.zz_sg_kembali();

select public.zz_sg_sebagai('9a000000-0000-4000-8000-000000000801');
select public.zz_sg_cek('sandi 7 karakter ditolak', public.zz_sg_ganti(7) = 'GALAT 23514');
select public.zz_sg_cek('sandi 73 karakter ditolak', public.zz_sg_ganti(73) = 'GALAT 23514');
select public.zz_sg_kembali();

select public.zz_sg_cek('permintaan yang ditolak tidak mengubah sandi',
  (select count(*) from auth.users where email like 'zz-sg-%' and encrypted_password <> '') = 0);

-- ---------------------------------------------------------------- yang berhasil
select public.zz_sg_sebagai('9a000000-0000-4000-8000-000000000801');
select public.zz_sg_cek('admin berhasil', public.zz_sg_ganti(10) like 'OK %');
select public.zz_sg_kembali();

select public.zz_sg_cek('sandi guru dan guru nonaktif menjadi sandi baru',
  (select count(*) from auth.users
    where id in ('9a000000-0000-4000-8000-000000000802', '9a000000-0000-4000-8000-000000000803')
      and encrypted_password <> ''
      and extensions.crypt(public.zz_sg_sandi(10), encrypted_password) = encrypted_password) = 2);
select public.zz_sg_cek('sandi admin, guru berakses admin, dan siswa tetap',
  (select count(*) from auth.users
    where id in ('9a000000-0000-4000-8000-000000000801', '9a000000-0000-4000-8000-000000000804', '9a000000-0000-4000-8000-000000000811')
      and encrypted_password = '') = 3);
select public.zz_sg_cek('sesi guru dicabut',
  (select count(*) from auth.sessions where user_id = '9a000000-0000-4000-8000-000000000802') = 0);
select public.zz_sg_cek('sesi admin tetap',
  (select count(*) from auth.sessions where user_id = '9a000000-0000-4000-8000-000000000801') = 1);
select public.zz_sg_cek('satu baris riwayat SANDI per guru yang diganti',
  (select count(*) from public.jejak_audit
    where aksi = 'SANDI' and pelaku = '9a000000-0000-4000-8000-000000000801'
      and baris_id like '9a000000-0000-4000-8000-0000000008%') = 2);

do $$
declare
  n_ok int;
  n_fail int;
  daftar text;
begin
  select count(*) filter (where ok), count(*) filter (where not ok),
         coalesce(string_agg(nama, ' | ' order by no) filter (where not ok), '')
    into n_ok, n_fail, daftar
    from pg_temp.zz_sg_hasil;
  if n_fail = 0 then
    raise exception 'UJI-PKL-SANDI-GURU SELESAI: 0 FAIL, % LOLOS (ini bukan galat; transaksi sengaja dibatalkan)', n_ok;
  else
    raise exception 'UJI-PKL-SANDI-GURU GAGAL: % FAIL, % LOLOS. Yang gagal: %', n_fail, n_ok, daftar;
  end if;
end;
$$;

rollback;
