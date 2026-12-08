-- =====================================================================
-- tests/uji-pkl-walas.sql  --  Uji berkas & catatan wali kelas (11-pkl-walas.sql)
--
-- Cara  : setelah 01..11 terpasang, tempel SELURUH berkas ini ke Supabase
--         SQL Editor lalu Run sekali.
-- Hasil : pesan bergaya GALAT berjudul UJI-PKL-WALAS (disengaja; sekaligus
--         membatalkan transaksi). Benar bila memuat '0 FAIL'.
-- Aman  : satu transaksi yang diakhiri rollback.
-- =====================================================================

begin;

create temp table zz_pw_hasil (no int generated always as identity, nama text, ok boolean);
alter table zz_pw_hasil enable row level security;

create or replace function public.zz_pw_cek(p_nama text, p_ok boolean)
returns void language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  insert into pg_temp.zz_pw_hasil (nama, ok) values (p_nama, coalesce(p_ok, false));
end;
$$;

-- 'OK <baris>' atau 'GALAT <sqlstate>'; galat tidak membatalkan transaksi uji.
create or replace function public.zz_pw_jalan(p_sql text)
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

create or replace function public.zz_pw_nilai(p_sql text)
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

create or replace function public.zz_pw_teks(p_sql text)
returns text language plpgsql
as $$
declare
  v text;
begin
  execute p_sql into v;
  return v;
exception when others then
  return 'GALAT ' || sqlstate;
end;
$$;

create or replace function public.zz_pw_sebagai(p_uid uuid)
returns void language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end;
$$;

create or replace function public.zz_pw_anon()
returns void language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  execute 'set local role anon';
end;
$$;

create or replace function public.zz_pw_kembali()
returns void language plpgsql
as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
end;
$$;

grant execute on function public.zz_pw_cek(text, boolean) to public;
grant execute on function public.zz_pw_jalan(text) to public;
grant execute on function public.zz_pw_nilai(text) to public;
grant execute on function public.zz_pw_teks(text) to public;
grant execute on function public.zz_pw_sebagai(uuid) to public;
grant execute on function public.zz_pw_anon() to public;
grant execute on function public.zz_pw_kembali() to public;

update public.tahun_ajaran set aktif = false where aktif;

-- 01 admin, 02 wali kelas, 03 pembimbing (bukan wali), 04 guru lain, 11 siswa
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
select '00000000-0000-0000-0000-000000000000'::uuid, ('9a000000-0000-4000-8000-0000000007' || v.n)::uuid,
       'authenticated', 'authenticated', 'zz-pw-' || v.n || '@uji-pkl.invalid', '', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(), '', '', '', ''
from (values ('01'), ('02'), ('03'), ('04'), ('11')) as v(n);

insert into public.akun (id, nama, peran, nomor_induk)
select ('9a000000-0000-4000-8000-0000000007' || v.n)::uuid, 'ZZ PW ' || v.n, v.peran, 'zz-pw-' || v.n
from (values ('01', 'admin'), ('02', 'guru'), ('03', 'guru'), ('04', 'guru'), ('11', 'siswa')) as v(n, peran);

insert into public.tahun_ajaran (id, nama, mulai, selesai, aktif) values
  ('9e000000-0000-4000-8000-000000000701', 'UJI-PW 2098/2099', current_date - 30, current_date + 300, true);
insert into public.kelas (id, tahun_ajaran_id, tingkat, jurusan, nama, wali_id) values
  ('9c000000-0000-4000-8000-000000000701', '9e000000-0000-4000-8000-000000000701', 12, 'RPL', 'XII UJI PW 1', '9a000000-0000-4000-8000-000000000702'),
  ('9c000000-0000-4000-8000-000000000702', '9e000000-0000-4000-8000-000000000701', 12, 'RPL', 'XII UJI PW 2', '9a000000-0000-4000-8000-000000000704');
insert into public.murid (id, nis, nama, jurusan, akun_id) values
  ('9d000000-0000-4000-8000-000000000701', 'ZZPW-01', 'ZZ PW Murid Satu', 'RPL', '9a000000-0000-4000-8000-000000000711'),
  ('9d000000-0000-4000-8000-000000000702', 'ZZPW-02', 'ZZ PW Murid Dua', 'RPL', null);
insert into public.keanggotaan_kelas (murid_id, kelas_id, tahun_ajaran_id) values
  ('9d000000-0000-4000-8000-000000000701', '9c000000-0000-4000-8000-000000000701', '9e000000-0000-4000-8000-000000000701'),
  ('9d000000-0000-4000-8000-000000000702', '9c000000-0000-4000-8000-000000000702', '9e000000-0000-4000-8000-000000000701');
insert into public.program_kelas (kelas_id, program_id, aktif)
select k.id, p.id, true
from public.program p
cross join (values ('9c000000-0000-4000-8000-000000000701'::uuid), ('9c000000-0000-4000-8000-000000000702'::uuid)) as k(id)
where p.kode = 'pkl'
  and not exists (select 1 from public.program_kelas x where x.kelas_id = k.id and x.program_id = p.id);
update public.program_kelas pk set aktif = true
  from public.program p
 where p.id = pk.program_id and p.kode = 'pkl'
   and pk.kelas_id in ('9c000000-0000-4000-8000-000000000701', '9c000000-0000-4000-8000-000000000702');

-- Murid Satu (kelas walas 02) dibimbing 03; Murid Dua (kelas walas 04) dibimbing 03.
insert into public.pkl_penempatan (id, murid_id, kelas_id, guru_id, status_pkl, buku_jurnal, mou, ba, kendala, tindak_lanjut) values
  ('9b000000-0000-4000-8000-000000000701', '9d000000-0000-4000-8000-000000000701', '9c000000-0000-4000-8000-000000000701',
   '9a000000-0000-4000-8000-000000000703', 'Sudah mulai PKL', 'Sudah', 'Belum', 'Belum', 'Sering terlambat', 'Dihubungi orang tua'),
  ('9b000000-0000-4000-8000-000000000702', '9d000000-0000-4000-8000-000000000702', '9c000000-0000-4000-8000-000000000702',
   '9a000000-0000-4000-8000-000000000703', null, null, null, null, null, null);

-- ---------------------------------------------------------------- membaca berkas
select public.zz_pw_sebagai('9a000000-0000-4000-8000-000000000702');
select public.zz_pw_cek('wali kelas melihat murid di kelasnya', public.zz_pw_nilai($q$select count(*) from public.pkl_berkas_walas() where id = '9b000000-0000-4000-8000-000000000701'$q$) = 1);
select public.zz_pw_cek('wali kelas tidak melihat murid kelas lain', public.zz_pw_nilai($q$select count(*) from public.pkl_berkas_walas() where id = '9b000000-0000-4000-8000-000000000702'$q$) = 0);
select public.zz_pw_cek('wali kelas melihat berkas dan catatan pembimbing', public.zz_pw_teks($q$select mou || '/' || kendala || '/' || tindak_lanjut from public.pkl_berkas_walas() where id = '9b000000-0000-4000-8000-000000000701'$q$) = 'Belum/Sering terlambat/Dihubungi orang tua');
select public.zz_pw_cek('wali kelas tidak bisa membaca tabel catatan langsung', public.zz_pw_jalan($q$select * from public.pkl_catatan_walas$q$) = 'GALAT 42501');
select public.zz_pw_kembali();

select public.zz_pw_sebagai('9a000000-0000-4000-8000-000000000703');
select public.zz_pw_cek('pembimbing yang bukan wali tidak melihat berkas lewat fungsi wali kelas', public.zz_pw_nilai($q$select count(*) from public.pkl_berkas_walas() where id in ('9b000000-0000-4000-8000-000000000701', '9b000000-0000-4000-8000-000000000702')$q$) = 0);
select public.zz_pw_kembali();

select public.zz_pw_sebagai('9a000000-0000-4000-8000-000000000711');
select public.zz_pw_cek('siswa tidak melihat berkas apa pun', public.zz_pw_nilai($q$select count(*) from public.pkl_berkas_walas()$q$) = 0);
select public.zz_pw_kembali();

select public.zz_pw_anon();
select public.zz_pw_cek('tanpa masuk tidak bisa memanggil fungsi baca', public.zz_pw_jalan($q$select * from public.pkl_berkas_walas()$q$) = 'GALAT 42501');
select public.zz_pw_kembali();

select public.zz_pw_sebagai('9a000000-0000-4000-8000-000000000701');
select public.zz_pw_cek('admin melihat semua murid uji', public.zz_pw_nilai($q$select count(*) from public.pkl_berkas_walas() where id in ('9b000000-0000-4000-8000-000000000701', '9b000000-0000-4000-8000-000000000702')$q$) = 2);
select public.zz_pw_kembali();

-- ---------------------------------------------------------------- menulis catatan
select public.zz_pw_sebagai('9a000000-0000-4000-8000-000000000702');
select public.zz_pw_cek('wali kelas menulis catatan murid kelasnya', public.zz_pw_jalan($q$select public.pkl_simpan_catatan_walas('9b000000-0000-4000-8000-000000000701', '  Sudah dibicarakan dengan orang tua  ')$q$) = 'OK 1');
select public.zz_pw_cek('catatan tersimpan rapi dan terbaca kembali', public.zz_pw_teks($q$select catatan_walas from public.pkl_berkas_walas() where id = '9b000000-0000-4000-8000-000000000701'$q$) = 'Sudah dibicarakan dengan orang tua');
select public.zz_pw_cek('menulis ulang mengganti catatan (bukan baris baru)', public.zz_pw_jalan($q$select public.pkl_simpan_catatan_walas('9b000000-0000-4000-8000-000000000701', 'Catatan baru')$q$) = 'OK 1');
select public.zz_pw_cek('catatan pengganti terbaca', public.zz_pw_teks($q$select catatan_walas from public.pkl_berkas_walas() where id = '9b000000-0000-4000-8000-000000000701'$q$) = 'Catatan baru');
select public.zz_pw_cek('wali kelas tidak bisa menulis untuk murid kelas lain', public.zz_pw_jalan($q$select public.pkl_simpan_catatan_walas('9b000000-0000-4000-8000-000000000702', 'x')$q$) = 'GALAT 42501');
select public.zz_pw_cek('catatan lebih dari 2000 karakter ditolak', public.zz_pw_jalan($q$select public.pkl_simpan_catatan_walas('9b000000-0000-4000-8000-000000000701', repeat('a', 2001))$q$) = 'GALAT 22001');
select public.zz_pw_cek('murid tidak dikenal ditolak', public.zz_pw_jalan($q$select public.pkl_simpan_catatan_walas('9b000000-0000-4000-8000-0000000007ff', 'x')$q$) = 'GALAT P0002');
select public.zz_pw_kembali();

select public.zz_pw_sebagai('9a000000-0000-4000-8000-000000000703');
select public.zz_pw_cek('pembimbing yang bukan wali tidak bisa menulis catatan wali kelas', public.zz_pw_jalan($q$select public.pkl_simpan_catatan_walas('9b000000-0000-4000-8000-000000000701', 'x')$q$) = 'GALAT 42501');
select public.zz_pw_kembali();

select public.zz_pw_sebagai('9a000000-0000-4000-8000-000000000701');
select public.zz_pw_cek('admin tidak menulis catatan atas nama wali kelas', public.zz_pw_jalan($q$select public.pkl_simpan_catatan_walas('9b000000-0000-4000-8000-000000000701', 'x')$q$) = 'GALAT 42501');
select public.zz_pw_kembali();

select public.zz_pw_sebagai('9a000000-0000-4000-8000-000000000711');
select public.zz_pw_cek('siswa tidak bisa menulis catatan', public.zz_pw_jalan($q$select public.pkl_simpan_catatan_walas('9b000000-0000-4000-8000-000000000701', 'x')$q$) = 'GALAT 42501');
select public.zz_pw_kembali();

select public.zz_pw_cek('hanya satu baris catatan untuk murid itu', public.zz_pw_nilai($q$select count(*) from public.pkl_catatan_walas where penempatan_id = '9b000000-0000-4000-8000-000000000701'$q$) = 1);

-- Status PKL oleh wali kelas
select public.zz_pw_sebagai('9a000000-0000-4000-8000-000000000702');
select public.zz_pw_cek('wali kelas menetapkan status Belum boleh PKL', public.zz_pw_jalan($q$select public.pkl_simpan_status_walas('9b000000-0000-4000-8000-000000000701', 'Belum boleh PKL')$q$) = 'OK 1');
select public.zz_pw_cek('status baru terbaca lewat berkas wali kelas', public.zz_pw_teks($q$select status_pkl from public.pkl_berkas_walas() where id = '9b000000-0000-4000-8000-000000000701'$q$) = 'Belum boleh PKL');
select public.zz_pw_cek('status tidak dikenal ditolak database', public.zz_pw_jalan($q$select public.pkl_simpan_status_walas('9b000000-0000-4000-8000-000000000701', 'Asal-asalan')$q$) = 'GALAT 23514');
select public.zz_pw_cek('wali kelas tidak bisa mengubah status murid kelas lain', public.zz_pw_jalan($q$select public.pkl_simpan_status_walas('9b000000-0000-4000-8000-000000000702', 'Belum boleh PKL')$q$) = 'GALAT 42501');
select public.zz_pw_kembali();
select public.zz_pw_cek('status tersimpan di penempatan (terlihat pembimbing dan panitia)', (select status_pkl from public.pkl_penempatan where id = '9b000000-0000-4000-8000-000000000701') = 'Belum boleh PKL');
select public.zz_pw_cek('perubahan status mencatat wali kelas sebagai pengubah', (select diperbarui_oleh from public.pkl_penempatan where id = '9b000000-0000-4000-8000-000000000701') = '9a000000-0000-4000-8000-000000000702');

select public.zz_pw_sebagai('9a000000-0000-4000-8000-000000000703');
select public.zz_pw_cek('pembimbing yang bukan wali tidak memakai fungsi status wali kelas', public.zz_pw_jalan($q$select public.pkl_simpan_status_walas('9b000000-0000-4000-8000-000000000701', 'Sudah mulai PKL')$q$) = 'GALAT 42501');
select public.zz_pw_kembali();

select public.zz_pw_sebagai('9a000000-0000-4000-8000-000000000711');
select public.zz_pw_cek('siswa tidak bisa mengubah status', public.zz_pw_jalan($q$select public.pkl_simpan_status_walas('9b000000-0000-4000-8000-000000000701', 'Sudah mulai PKL')$q$) = 'GALAT 42501');
select public.zz_pw_kembali();

select public.zz_pw_sebagai('9a000000-0000-4000-8000-000000000701');
select public.zz_pw_cek('admin melihat catatan wali kelas lewat fungsi berkas', public.zz_pw_teks($q$select catatan_walas from public.pkl_berkas_walas() where id = '9b000000-0000-4000-8000-000000000701'$q$) = 'Catatan baru');
select public.zz_pw_kembali();

select public.zz_pw_sebagai('9a000000-0000-4000-8000-000000000702');
select public.zz_pw_cek('wali kelas bisa mengosongkan status lagi', public.zz_pw_jalan($q$select public.pkl_simpan_status_walas('9b000000-0000-4000-8000-000000000701', '')$q$) = 'OK 1');
select public.zz_pw_kembali();
select public.zz_pw_cek('status kosong tersimpan sebagai null', (select status_pkl is null from public.pkl_penempatan where id = '9b000000-0000-4000-8000-000000000701'));

do $$
declare
  n_ok bigint;
  n_fail bigint;
  daftar text;
begin
  select count(*) filter (where ok), count(*) filter (where not ok),
         coalesce(string_agg(nama, ' | ' order by no) filter (where not ok), '')
    into n_ok, n_fail, daftar
    from pg_temp.zz_pw_hasil;
  if n_fail = 0 then
    raise exception 'UJI-PKL-WALAS SELESAI: 0 FAIL, % LOLOS (ini bukan galat; transaksi sengaja dibatalkan)', n_ok;
  else
    raise exception 'UJI-PKL-WALAS GAGAL: % FAIL, % LOLOS. Yang gagal: %', n_fail, n_ok, daftar;
  end if;
end;
$$;

rollback;
