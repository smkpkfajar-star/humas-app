-- =====================================================================
-- tests/uji-ki-akses.sql  --  Uji guru merangkap admin (10-ki-akses.sql)
--
-- Cara  : setelah 01..10 terpasang, tempel SELURUH berkas ini ke Supabase
--         SQL Editor lalu Run sekali.
-- Hasil : pesan bergaya GALAT berjudul UJI-KI-AKSES (disengaja; sekaligus
--         membatalkan transaksi). Benar bila memuat '0 FAIL'.
-- Aman  : satu transaksi yang diakhiri rollback.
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

update public.tahun_ajaran set aktif = false where aktif;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
select '00000000-0000-0000-0000-000000000000'::uuid, ('9a000000-0000-4000-8000-0000000000' || v.n)::uuid,
       'authenticated', 'authenticated', 'zz-ak-' || v.n || '@uji-ki.invalid', '', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(), '', '', '', ''
from (values ('01'), ('02'), ('03'), ('11')) as v(n);

insert into public.akun (id, nama, peran, nomor_induk)
select ('9a000000-0000-4000-8000-0000000000' || v.n)::uuid, 'ZZ AK ' || v.n, v.peran, 'zz-ak-' || v.n
from (values ('01', 'admin'), ('02', 'guru'), ('03', 'guru'), ('11', 'siswa')) as v(n, peran);

insert into public.tahun_ajaran (id, nama, mulai, selesai, aktif) values
  ('9e000000-0000-4000-8000-000000000001', 'UJI-AK 2098/2099', current_date - 30, current_date + 300, true);
insert into public.kelas (id, tahun_ajaran_id, tingkat, jurusan, nama, wali_id) values
  ('9c000000-0000-4000-8000-000000000011', '9e000000-0000-4000-8000-000000000001', 11, 'RPL', 'XI UJI AK', '9a000000-0000-4000-8000-000000000002');
insert into public.murid (id, nis, nama, jurusan, akun_id) values
  ('9d000000-0000-4000-8000-000000000011', 'ZZAK-11', 'ZZ AK Siswa', 'RPL', '9a000000-0000-4000-8000-000000000011');
insert into public.keanggotaan_kelas (murid_id, kelas_id, tahun_ajaran_id) values
  ('9d000000-0000-4000-8000-000000000011', '9c000000-0000-4000-8000-000000000011', '9e000000-0000-4000-8000-000000000001');
insert into public.program_kelas (kelas_id, program_id, aktif)
select '9c000000-0000-4000-8000-000000000011', p.id, true from public.program p where p.kode = 'ki'
  and not exists (select 1 from public.program_kelas x where x.kelas_id = '9c000000-0000-4000-8000-000000000011' and x.program_id = p.id);

-- ---------------------------------------------------------------- sebelum diberi akses
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000003');
select set_config('request.headers', '{"x-humas-panel":"admin"}', true);
select public.zz_ki_cek('guru tanpa hak tetap guru walau memakai penanda panel', public.zz_ki_nilai($q$select count(*) where public.app_peran() = 'guru'$q$) = 1);
select public.zz_ki_cek('guru tanpa hak tidak bisa memberi dirinya akses', public.zz_ki_jalan($q$select public.ki_atur_akses_admin('9a000000-0000-4000-8000-000000000003', true)$q$) = 'GALAT 42501');
select public.zz_ki_kembali();
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000011');
select set_config('request.headers', '{"x-humas-panel":"admin"}', true);
select public.zz_ki_cek('siswa dengan penanda panel tetap siswa', public.zz_ki_nilai($q$select count(*) where public.app_peran() = 'siswa'$q$) = 1);
select public.zz_ki_cek('siswa tidak bisa memberi akses', public.zz_ki_jalan($q$select public.ki_atur_akses_admin('9a000000-0000-4000-8000-000000000003', true)$q$) = 'GALAT 42501');
select public.zz_ki_kembali();
select set_config('request.headers', '', true);
select public.zz_ki_anon();
select public.zz_ki_cek('tanpa masuk ditolak', public.zz_ki_jalan($q$select public.ki_atur_akses_admin('9a000000-0000-4000-8000-000000000003', true)$q$) = 'GALAT 42501');
select public.zz_ki_kembali();

-- ---------------------------------------------------------------- admin memberi akses
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000001');
select public.zz_ki_cek('akses hanya untuk guru', public.zz_ki_jalan($q$select public.ki_atur_akses_admin('9a000000-0000-4000-8000-000000000011', true)$q$) = 'GALAT 23503');
select public.zz_ki_cek('admin memberi akses', public.zz_ki_jalan($q$select public.ki_atur_akses_admin('9a000000-0000-4000-8000-000000000003', true)$q$) = 'OK 1');
select public.zz_ki_cek('admin tidak bisa menonaktifkan diri sendiri', public.zz_ki_jalan($q$select public.ki_akun_aktifkan('9a000000-0000-4000-8000-000000000001', false)$q$) = 'GALAT 23514');
select public.zz_ki_kembali();
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000003');
select set_config('request.headers', '', true);
select public.zz_ki_cek('di panel guru ia tetap guru', public.zz_ki_nilai($q$select count(*) where public.app_peran() = 'guru'$q$) = 1);
select public.zz_ki_cek('di panel guru tidak melihat kelas yang bukan walinya', public.zz_ki_nilai($q$select count(*) from public.ki_daftar_peserta()$q$) = 0);
select set_config('request.headers', '{"x-humas-panel":"admin"}', true);
select public.zz_ki_cek('di panel admin ia admin', public.zz_ki_nilai($q$select count(*) where public.app_peran() = 'admin'$q$) = 1);
select public.zz_ki_cek('di panel admin melihat peserta', public.zz_ki_nilai($q$select count(*) from public.ki_daftar_peserta() where murid_id = '9d000000-0000-4000-8000-000000000011'$q$) = 1);
select public.zz_ki_cek('tidak bisa mencabut akses sendiri', public.zz_ki_jalan($q$select public.ki_atur_akses_admin('9a000000-0000-4000-8000-000000000003', false)$q$) = 'GALAT 23514');
select public.zz_ki_cek('tidak bisa menonaktifkan diri sendiri', public.zz_ki_jalan($q$select public.ki_akun_aktifkan('9a000000-0000-4000-8000-000000000003', false)$q$) = 'GALAT 23514');
select public.zz_ki_cek('peran di tabel akun tidak berubah', public.zz_ki_nilai($q$select count(*) from public.akun where id = '9a000000-0000-4000-8000-000000000003' and peran = 'guru'$q$) = 1);
select public.zz_ki_kembali();
select set_config('request.headers', '', true);
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000002');
select public.zz_ki_cek('guru lain tidak melihat daftar akses', public.zz_ki_nilai($q$select count(*) from public.ki_akses_admin$q$) = 0);
select public.zz_ki_kembali();

select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000003');
select public.zz_ki_cek('penyimpanan foto mengenali guru berakses admin', public.zz_ki_nilai($q$select count(*) where public.app_punya_admin() = true$q$) = 1);
select public.zz_ki_kembali();
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000011');
select public.zz_ki_cek('penyimpanan foto tidak memberi siswa hak admin', public.zz_ki_nilai($q$select count(*) where public.app_punya_admin() = false$q$) = 1);
select public.zz_ki_kembali();

-- ---------------------------------------------------------------- status akun
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000001');
select public.zz_ki_cek('admin menonaktifkan guru', public.zz_ki_jalan($q$select public.ki_akun_aktifkan('9a000000-0000-4000-8000-000000000002', false)$q$) = 'OK 1');
select public.zz_ki_cek('guru nonaktif tidak bisa diberi akses', public.zz_ki_jalan($q$select public.ki_atur_akses_admin('9a000000-0000-4000-8000-000000000002', true)$q$) = 'GALAT 23514');
select public.zz_ki_kembali();
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000002');
select public.zz_ki_cek('sesi guru nonaktif tidak berhak apa pun', public.zz_ki_nilai($q$select count(*) where public.app_peran() is null$q$) = 1);
select public.zz_ki_kembali();
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000001');
select public.zz_ki_cek('admin mengaktifkan guru lagi', public.zz_ki_jalan($q$select public.ki_akun_aktifkan('9a000000-0000-4000-8000-000000000002', true)$q$) = 'OK 1');
select public.zz_ki_kembali();
-- sisakan hanya admin uji sebagai admin aktif (dibatalkan oleh rollback)
insert into public.ki_akun_nonaktif (akun_id) select a.id from public.akun a where a.peran = 'admin' and a.id <> '9a000000-0000-4000-8000-000000000001' on conflict (akun_id) do nothing;
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000003');
select set_config('request.headers', '{"x-humas-panel":"admin"}', true);
select public.zz_ki_cek('admin aktif terakhir tidak bisa dinonaktifkan', public.zz_ki_jalan($q$select public.ki_akun_aktifkan('9a000000-0000-4000-8000-000000000001', false)$q$) = 'GALAT 23514');
select public.zz_ki_kembali();
select set_config('request.headers', '', true);
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000001');
select public.zz_ki_cek('admin mencabut akses', public.zz_ki_jalan($q$select public.ki_atur_akses_admin('9a000000-0000-4000-8000-000000000003', false)$q$) = 'OK 1');
select public.zz_ki_kembali();
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000003');
select set_config('request.headers', '{"x-humas-panel":"admin"}', true);
select public.zz_ki_cek('setelah dicabut hak foto ikut hilang', public.zz_ki_nilai($q$select count(*) where public.app_punya_admin() = false$q$) = 1);
select public.zz_ki_cek('setelah dicabut ia guru kembali', public.zz_ki_nilai($q$select count(*) where public.app_peran() = 'guru'$q$) = 1);
select public.zz_ki_kembali();
select set_config('request.headers', '', true);
select public.zz_ki_cek('perubahan akses tercatat di riwayat', public.zz_ki_nilai($q$select count(*) from public.jejak_audit where baris_id = '9a000000-0000-4000-8000-000000000003' and perubahan ? 'akses_admin'$q$) = 2);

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
    raise exception 'UJI-KI-AKSES SELESAI: 0 FAIL, % LOLOS (ini bukan galat; transaksi sengaja dibatalkan)', n_ok;
  else
    raise exception 'UJI-KI-AKSES GAGAL: % FAIL, % LOLOS. Yang gagal: %', n_fail, n_ok, daftar;
  end if;
end;
$$;

rollback;
