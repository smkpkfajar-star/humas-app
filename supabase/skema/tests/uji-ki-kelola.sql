-- =====================================================================
-- tests/uji-ki-kelola.sql  --  Uji kelola akun (09-ki-kelola.sql)
--
-- Cara  : setelah 01..09 terpasang, tempel SELURUH berkas ini ke Supabase
--         SQL Editor lalu Run sekali.
-- Hasil : pesan bergaya GALAT berjudul UJI-KI-KELOLA (disengaja; sekaligus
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


-- kelas XI uji menjalankan KI (bila belum terpasang otomatis)
insert into public.program_kelas (kelas_id, program_id, aktif)
select '9c000000-0000-4000-8000-000000000011', p.id, true from public.program p where p.kode = 'ki'
  and not exists (select 1 from public.program_kelas x where x.kelas_id = '9c000000-0000-4000-8000-000000000011' and x.program_id = p.id);

insert into public.kelas (id, tahun_ajaran_id, tingkat, jurusan, nama, wali_id) values
  ('9c000000-0000-4000-8000-000000000012', '9e000000-0000-4000-8000-000000000001', 11, 'DKV', 'XI UJI KI 2', null);
insert into public.program_kelas (kelas_id, program_id, aktif)
select '9c000000-0000-4000-8000-000000000012', p.id, true from public.program p where p.kode = 'ki'
  and not exists (select 1 from public.program_kelas x where x.kelas_id = '9c000000-0000-4000-8000-000000000012' and x.program_id = p.id);

-- ---------------------------------------------------------------- yang tidak berhak
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000011');
select public.zz_ki_cek('siswa tidak bisa mengubah akun', public.zz_ki_jalan($q$select public.ki_akun_ubah('9a000000-0000-4000-8000-000000000011', 'ZZ Palsu', null)$q$) = 'GALAT 42501');
select public.zz_ki_cek('siswa tidak bisa menonaktifkan', public.zz_ki_jalan($q$select public.ki_akun_aktifkan('9a000000-0000-4000-8000-000000000012', false)$q$) = 'GALAT 42501');
select public.zz_ki_kembali();
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000002');
select public.zz_ki_cek('guru tidak bisa mengubah akun', public.zz_ki_jalan($q$select public.ki_akun_ubah('9a000000-0000-4000-8000-000000000011', 'ZZ Palsu', null)$q$) = 'GALAT 42501');
select public.zz_ki_cek('guru tidak bisa menonaktifkan', public.zz_ki_jalan($q$select public.ki_akun_aktifkan('9a000000-0000-4000-8000-000000000011', false)$q$) = 'GALAT 42501');
select public.zz_ki_kembali();
select public.zz_ki_anon();
select public.zz_ki_cek('tanpa masuk ditolak', public.zz_ki_jalan($q$select public.ki_akun_aktifkan('9a000000-0000-4000-8000-000000000011', false)$q$) = 'GALAT 42501');
select public.zz_ki_kembali();

-- ---------------------------------------------------------------- ubah nama dan kelas
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000001');
select public.zz_ki_cek('admin membetulkan nama', public.zz_ki_jalan($q$select public.ki_akun_ubah('9a000000-0000-4000-8000-000000000011', 'ZZ KI Nama Baru', null)$q$) = 'OK 1');
select public.zz_ki_cek('nama akun dan murid ikut berubah', public.zz_ki_nilai($q$select count(*) from public.akun a join public.murid m on m.akun_id = a.id where a.id = '9a000000-0000-4000-8000-000000000011' and a.nama = 'ZZ KI Nama Baru' and m.nama = 'ZZ KI Nama Baru'$q$) = 1);
select public.zz_ki_cek('nama kosong ditolak', public.zz_ki_jalan($q$select public.ki_akun_ubah('9a000000-0000-4000-8000-000000000011', ' ', null)$q$) = 'GALAT 23514');
select public.zz_ki_cek('pindah ke kelas bukan KI ditolak', public.zz_ki_jalan($q$select public.ki_akun_ubah('9a000000-0000-4000-8000-000000000011', 'ZZ KI Gagal', '9c000000-0000-4000-8000-000000000010')$q$) = 'GALAT 23514');
select public.zz_ki_cek('yang gagal tidak mengubah nama', public.zz_ki_nilai($q$select count(*) from public.akun a join public.murid m on m.akun_id = a.id where a.id = '9a000000-0000-4000-8000-000000000011' and a.nama = 'ZZ KI Nama Baru' and m.nama = 'ZZ KI Nama Baru'$q$) = 1);
select public.zz_ki_cek('admin memindahkan kelas', public.zz_ki_jalan($q$select public.ki_akun_ubah('9a000000-0000-4000-8000-000000000011', 'ZZ KI Nama Baru', '9c000000-0000-4000-8000-000000000012')$q$) = 'OK 1');
select public.zz_ki_cek('keanggotaan pindah ke kelas baru', public.zz_ki_nilai($q$select count(*) from public.keanggotaan_kelas where murid_id = '9d000000-0000-4000-8000-000000000011' and tahun_ajaran_id = '9e000000-0000-4000-8000-000000000001' and kelas_id = '9c000000-0000-4000-8000-000000000012'$q$) = 1);
select public.zz_ki_cek('keanggotaan lama sudah tidak ada', public.zz_ki_nilai($q$select count(*) from public.keanggotaan_kelas where murid_id = '9d000000-0000-4000-8000-000000000011' and tahun_ajaran_id = '9e000000-0000-4000-8000-000000000001' and kelas_id = '9c000000-0000-4000-8000-000000000011'$q$) = 0);

-- ---------------------------------------------------------------- nonaktifkan
select public.zz_ki_cek('sebelum dinonaktifkan ada di daftar', public.zz_ki_nilai($q$select count(*) from public.ki_daftar_peserta() where murid_id = '9d000000-0000-4000-8000-000000000011'$q$) = 1);
select public.zz_ki_cek('admin menonaktifkan siswa', public.zz_ki_jalan($q$select public.ki_akun_aktifkan('9a000000-0000-4000-8000-000000000011', false)$q$) = 'OK 1');
select public.zz_ki_cek('keluar dari daftar peserta', public.zz_ki_nilai($q$select count(*) from public.ki_daftar_peserta() where murid_id = '9d000000-0000-4000-8000-000000000011'$q$) = 0);
select public.zz_ki_cek('guru tidak bisa dinonaktifkan', public.zz_ki_jalan($q$select public.ki_akun_aktifkan('9a000000-0000-4000-8000-000000000002', false)$q$) = 'GALAT 23503');
select public.zz_ki_cek('admin tidak bisa dinonaktifkan', public.zz_ki_jalan($q$select public.ki_akun_aktifkan('9a000000-0000-4000-8000-000000000001', false)$q$) = 'GALAT 23503');
select public.zz_ki_cek('admin melihat penanda nonaktif', public.zz_ki_nilai($q$select count(*) from public.ki_akun_nonaktif where akun_id = '9a000000-0000-4000-8000-000000000011'$q$) = 1);
select public.zz_ki_kembali();
select public.zz_ki_cek('masuknya diblokir', public.zz_ki_nilai($q$select count(*) from auth.users where id = '9a000000-0000-4000-8000-000000000011' and banned_until > now()$q$) = 1);
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000011');
select public.zz_ki_cek('sesi tersisa tidak dianggap peserta', public.zz_ki_jalan($q$select public.ki_setujui()$q$) = 'GALAT 42501');
select public.zz_ki_cek('siswa tidak melihat daftar nonaktif', public.zz_ki_nilai($q$select count(*) from public.ki_akun_nonaktif$q$) = 0);
select public.zz_ki_kembali();
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000001');
select public.zz_ki_cek('admin mengaktifkan lagi', public.zz_ki_jalan($q$select public.ki_akun_aktifkan('9a000000-0000-4000-8000-000000000011', true)$q$) = 'OK 1');
select public.zz_ki_cek('kembali ke daftar peserta', public.zz_ki_nilai($q$select count(*) from public.ki_daftar_peserta() where murid_id = '9d000000-0000-4000-8000-000000000011'$q$) = 1);
select public.zz_ki_kembali();
select public.zz_ki_cek('blokir masuk dicabut', public.zz_ki_nilai($q$select count(*) from auth.users where id = '9a000000-0000-4000-8000-000000000011' and banned_until > now()$q$) = 0);
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000011');
select public.zz_ki_cek('siswa kembali menjadi peserta', public.zz_ki_jalan($q$select public.ki_setujui()$q$) = 'OK 1');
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
    raise exception 'UJI-KI-KELOLA SELESAI: 0 FAIL, % LOLOS (ini bukan galat; transaksi sengaja dibatalkan)', n_ok;
  else
    raise exception 'UJI-KI-KELOLA GAGAL: % FAIL, % LOLOS. Yang gagal: %', n_fail, n_ok, daftar;
  end if;
end;
$$;

rollback;
