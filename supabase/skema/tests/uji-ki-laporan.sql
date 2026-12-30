-- =====================================================================
-- tests/uji-ki-laporan.sql  --  Uji tempat kunjungan dan laporan KI (13-ki-laporan.sql)
--
-- Cara  : setelah 01..13 terpasang, tempel SELURUH berkas ini ke Supabase
--         SQL Editor lalu Run sekali.
-- Hasil : pesan bergaya GALAT berjudul UJI-KI-LAPORAN (disengaja; sekaligus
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

create or replace function public.zz_ki_foto(p_murid text, p_tahun text, p_tempat text, p_no int)
returns text language sql
as $$
  select public.zz_ki_jalan(format('insert into storage.objects (bucket_id, name) values (''ki-laporan'', %L)',
    '9d000000-0000-4000-8000-0000000000' || p_murid || '/9e000000-0000-4000-8000-00000000000' || p_tahun || '/' || p_tempat || '/zz' || p_no || '.jpg'));
$$;
grant execute on function public.zz_ki_foto(text, text, text, int) to public;

-- ---------------------------------------------------------------- admin mengatur
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000001');
select public.zz_ki_cek('admin menulis tempat 1', public.zz_ki_jalan($q$insert into public.ki_tempat (tahun_ajaran_id, jurusan, urutan, nama) values ('9e000000-0000-4000-8000-000000000001', 'RPL', 1, 'ZZ PT Satu')$q$) = 'OK 1');
select public.zz_ki_cek('tempat ketiga ditolak', public.zz_ki_jalan($q$insert into public.ki_tempat (tahun_ajaran_id, jurusan, urutan, nama) values ('9e000000-0000-4000-8000-000000000001', 'RPL', 3, 'ZZ')$q$) = 'GALAT 23514');
select public.zz_ki_kembali();

-- ---------------------------------------------------------------- siswa menulis
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000011');
select public.zz_ki_cek('siswa tidak bisa mengubah tempat', public.zz_ki_jalan($q$update public.ki_tempat set nama = 'x' where jurusan = 'RPL' and tahun_ajaran_id = '9e000000-0000-4000-8000-000000000001'$q$) = 'OK 0');
select public.zz_ki_cek('siswa melihat tempat jurusannya', public.zz_ki_nilai($q$select jsonb_array_length(public.ki_laporan_lihat() -> 'tempat')$q$) = 1);
select public.zz_ki_cek('siswa menyimpan draf', public.zz_ki_jalan($q$select public.ki_laporan_simpan('{"profil_1": " ZZ profil "}', false)$q$) = 'OK 1');
select public.zz_ki_cek('draf dirapikan dan terbaca', public.ki_laporan_lihat() -> 'laporan' ->> 'profil_1' = 'ZZ profil' and public.ki_laporan_lihat() -> 'laporan' ->> 'status' = 'draf');
select public.zz_ki_cek('belum lengkap tidak bisa dikirim', public.zz_ki_jalan($q$select public.ki_laporan_simpan('{"profil_1": "a"}', true)$q$) = 'GALAT 23514');
select public.zz_ki_cek('gagal kirim tidak mengubah draf', public.ki_laporan_lihat() -> 'laporan' ->> 'profil_1' = 'ZZ profil');
select public.zz_ki_cek('tempat 2 belum diatur: tidak bisa dikirim', public.zz_ki_jalan($q$select public.ki_laporan_simpan('{"profil_1":"a","kegiatan_1":"a","pelajaran_1":"a","profil_2":"a","kegiatan_2":"a","pelajaran_2":"a","kesimpulan":"a","saran":"a"}', true)$q$) = 'GALAT 23514');
select public.zz_ki_cek('tabel laporan tidak bisa disentuh langsung', public.zz_ki_jalan($q$update public.ki_laporan set status = 'diterima'$q$) = 'GALAT 42501');
select public.zz_ki_cek('siswa tidak bisa memeriksa laporannya', public.zz_ki_jalan($q$select public.ki_laporan_periksa('9d000000-0000-4000-8000-000000000011', 'diterima', '')$q$) = 'GALAT 42501');
select public.zz_ki_cek('siswa tidak melihat laporan teman', public.ki_laporan_lihat('9d000000-0000-4000-8000-000000000012') is null);
select public.zz_ki_cek('foto 1 sampai 3 diterima', public.zz_ki_foto('11', '1', '1', 1) = 'OK 1' and public.zz_ki_foto('11', '1', '1', 2) = 'OK 1' and public.zz_ki_foto('11', '1', '1', 3) = 'OK 1');
select public.zz_ki_cek('foto keempat ditolak, tempat lain masih bisa', public.zz_ki_foto('11', '1', '1', 4) = 'GALAT 42501' and public.zz_ki_foto('11', '1', '2', 1) = 'OK 1');
select public.zz_ki_cek('foto ke folder teman, tahun lama, atau tempat 3 ditolak', public.zz_ki_foto('12', '1', '1', 1) = 'GALAT 42501' and public.zz_ki_foto('11', '2', '1', 1) = 'GALAT 42501' and public.zz_ki_foto('11', '1', '3', 1) = 'GALAT 42501');
select public.zz_ki_kembali();

select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000002');
select public.zz_ki_cek('wali belum bisa memeriksa draf', public.zz_ki_jalan($q$select public.ki_laporan_periksa('9d000000-0000-4000-8000-000000000011', 'diterima', '')$q$) = 'GALAT 55000');
select public.zz_ki_kembali();

select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000001');
select public.zz_ki_cek('admin menulis tempat 2 dan batas', public.zz_ki_jalan($q$insert into public.ki_tempat (tahun_ajaran_id, jurusan, urutan, nama) values ('9e000000-0000-4000-8000-000000000001', 'RPL', 2, 'ZZ PT Dua')$q$) = 'OK 1'
  and public.zz_ki_jalan($q$insert into public.ki_info (tahun_ajaran_id, batas_laporan) values ('9e000000-0000-4000-8000-000000000001', current_date - 5)$q$) = 'OK 1');
select public.zz_ki_kembali();

select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000011');
select public.zz_ki_cek('laporan lengkap terkirim', public.zz_ki_jalan($q$select public.ki_laporan_simpan('{"profil_1":"a","kegiatan_1":"a","pelajaran_1":"a","profil_2":"a","kegiatan_2":"a","pelajaran_2":"a","kesimpulan":"a","saran":"a"}', true)$q$) = 'OK 1');
select public.zz_ki_cek('setelah dikirim isi terkunci', public.zz_ki_jalan($q$select public.ki_laporan_simpan('{}', false)$q$) = 'GALAT 55000');
select public.zz_ki_cek('setelah dikirim foto terkunci', public.zz_ki_foto('11', '1', '2', 2) = 'GALAT 42501' and not public.ki_foto_milik('9d000000-0000-4000-8000-000000000011/9e000000-0000-4000-8000-000000000001/1/zz1.jpg'));
select public.zz_ki_cek('siswa tetap melihat fotonya', public.zz_ki_nilai($q$select count(*) from storage.objects where bucket_id = 'ki-laporan'$q$) = 4);
select public.zz_ki_kembali();

-- ---------------------------------------------------------------- yang tidak berhak
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000012');
select public.zz_ki_cek('teman tidak melihat foto', public.zz_ki_nilai($q$select count(*) from storage.objects where bucket_id = 'ki-laporan'$q$) = 0);
select public.zz_ki_cek('siswa tidak mendapat daftar', public.zz_ki_nilai($q$select count(*) from public.ki_laporan_daftar()$q$) = 0);
select public.zz_ki_kembali();
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000013');
select public.zz_ki_cek('bukan peserta KI: tidak bisa menulis', public.zz_ki_jalan($q$select public.ki_laporan_simpan('{}', false)$q$) = 'GALAT 42501' and public.ki_laporan_lihat() is null);
select public.zz_ki_kembali();
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000003');
select public.zz_ki_cek('guru lain tidak melihat dan tidak memeriksa', public.ki_laporan_lihat('9d000000-0000-4000-8000-000000000011') is null
  and public.zz_ki_nilai($q$select count(*) from storage.objects where bucket_id = 'ki-laporan'$q$) = 0
  and public.zz_ki_jalan($q$select public.ki_laporan_periksa('9d000000-0000-4000-8000-000000000011', 'diterima', '')$q$) = 'GALAT 42501');
select public.zz_ki_kembali();
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000001');
select public.zz_ki_cek('admin melihat tetapi tidak memeriksa', public.ki_laporan_lihat('9d000000-0000-4000-8000-000000000011') is not null
  and public.zz_ki_nilai($q$select count(*) from storage.objects where bucket_id = 'ki-laporan'$q$) >= 4
  and public.zz_ki_jalan($q$select public.ki_laporan_periksa('9d000000-0000-4000-8000-000000000011', 'diterima', '')$q$) = 'GALAT 42501');
select public.zz_ki_kembali();
select public.zz_ki_anon();
select public.zz_ki_cek('tanpa masuk: ditolak', public.zz_ki_jalan($q$select public.ki_laporan_daftar()$q$) = 'GALAT 42501' and public.zz_ki_jalan($q$select * from public.ki_tempat$q$) = 'GALAT 42501');
select public.zz_ki_kembali();

-- ---------------------------------------------------------------- wali memeriksa
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000002');
select public.zz_ki_cek('wali melihat status kelasnya, terlambat ditandai', public.zz_ki_nilai($q$select count(*) from public.ki_laporan_daftar()$q$) = 2
  and public.zz_ki_nilai($q$select count(*) from public.ki_laporan_daftar() where status = 'terkirim' and terlambat$q$) = 1
  and public.zz_ki_nilai($q$select count(*) from public.ki_laporan_daftar() where status = 'belum' and not terlambat$q$) = 1);
select public.zz_ki_cek('wali melihat foto', public.zz_ki_nilai($q$select count(*) from storage.objects where bucket_id = 'ki-laporan'$q$) = 4);
select public.zz_ki_cek('perbaikan tanpa catatan ditolak', public.zz_ki_jalan($q$select public.ki_laporan_periksa('9d000000-0000-4000-8000-000000000011', 'perbaikan', ' ')$q$) = 'GALAT 23514');
select public.zz_ki_cek('wali meminta perbaikan', public.zz_ki_jalan($q$select public.ki_laporan_periksa('9d000000-0000-4000-8000-000000000011', 'perbaikan', 'ZZ lengkapi')$q$) = 'OK 1');
select public.zz_ki_kembali();

select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000011');
select public.zz_ki_cek('siswa membaca catatan; laporan terbuka lagi', public.ki_laporan_lihat() -> 'laporan' ->> 'catatan' = 'ZZ lengkapi' and public.ki_foto_milik('9d000000-0000-4000-8000-000000000011/9e000000-0000-4000-8000-000000000001/1/zz1.jpg'));
select public.zz_ki_cek('simpan saat perbaikan tidak mengubah status', public.zz_ki_jalan($q$select public.ki_laporan_simpan('{"profil_1":"b"}', false)$q$) = 'OK 1' and public.ki_laporan_lihat() -> 'laporan' ->> 'status' = 'perbaikan');
select public.zz_ki_cek('dikirim ulang', public.zz_ki_jalan($q$select public.ki_laporan_simpan('{"profil_1":"b","kegiatan_1":"a","pelajaran_1":"a","profil_2":"a","kegiatan_2":"a","pelajaran_2":"a","kesimpulan":"a","saran":"a"}', true)$q$) = 'OK 1');
select public.zz_ki_kembali();
select public.zz_ki_sebagai('9a000000-0000-4000-8000-000000000002');
select public.zz_ki_cek('wali menerima', public.zz_ki_jalan($q$select public.ki_laporan_periksa('9d000000-0000-4000-8000-000000000011', 'diterima', '')$q$) = 'OK 1');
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
    raise exception 'UJI-KI-LAPORAN SELESAI: 0 FAIL, % LOLOS (ini bukan galat; transaksi sengaja dibatalkan)', n_ok;
  else
    raise exception 'UJI-KI-LAPORAN GAGAL: % FAIL, % LOLOS. Yang gagal: %', n_fail, n_ok, daftar;
  end if;
end;
$$;

rollback;
