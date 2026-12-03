-- =====================================================================
-- 10-ki-akses.sql  --  Guru merangkap admin, dan status akun untuk semua peran
--
-- Isi   : ki_akses_admin, app_peran versi baru, app_punya_admin, fungsi
--         ki_atur_akses_admin, ki_akun_aktifkan versi baru (siswa, guru, maupun
--         admin), dan kebijakan foto bukti PKL untuk guru berakses admin.
-- Berlaku di panel admin KI dan superadmin PKL.
-- Urutan: JALANKAN SETELAH 01-inti.sql .. 09-ki-kelola.sql.
--         Bila 01-inti.sql, 03-pkl.sql, atau 09-ki-kelola.sql dijalankan
--         ulang, jalankan juga berkas ini lagi.
-- Aman dijalankan berulang di Supabase SQL Editor (sebagai postgres).
-- =====================================================================

-- Ada baris = guru ini boleh memakai panel admin KI. Perannya tetap 'guru'.
create table if not exists public.ki_akses_admin (
  akun_id uuid primary key references public.akun(id) on delete cascade,
  sejak   timestamptz not null default now()
);

alter table public.ki_akses_admin enable row level security;
revoke all on table public.ki_akses_admin from anon, authenticated;
grant select on public.ki_akses_admin to authenticated;

-- Peran yang berlaku untuk permintaan ini.
--  * akun nonaktif: tidak punya peran, jadi sesi yang tersisa langsung tidak berhak;
--  * guru berakses admin dihitung admin HANYA bila permintaan datang dari panel
--    admin (penanda x-humas-panel). Penanda tanpa hak tidak berpengaruh apa pun;
--  * selain itu sama dengan peran di tabel akun.
create or replace function public.app_peran()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when exists (select 1 from public.ki_akun_nonaktif n where n.akun_id = a.id) then null
    when a.peran = 'guru'
     and (coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json ->> 'x-humas-panel') = 'admin'
     and exists (select 1 from public.ki_akses_admin x where x.akun_id = a.id) then 'admin'
    else a.peran
  end
  from public.akun a where a.id = auth.uid();
$$;

-- Apakah pemanggil memegang hak admin sama sekali, tanpa melihat panelnya.
-- Dipakai penyimpanan berkas, yang permintaannya tidak membawa penanda panel.
create or replace function public.app_punya_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.akun a
     where a.id = auth.uid()
       and not exists (select 1 from public.ki_akun_nonaktif n where n.akun_id = a.id)
       and (a.peran = 'admin'
            or (a.peran = 'guru' and exists (select 1 from public.ki_akses_admin x where x.akun_id = a.id)))
  );
$$;

drop policy if exists pkl_bukti_baca on storage.objects;
create policy pkl_bukti_baca on storage.objects
  for select to authenticated
  using (bucket_id = 'pkl-bukti'
         and ((storage.foldername(name))[1] = auth.uid()::text or public.app_punya_admin()));

drop policy if exists pkl_bukti_hapus on storage.objects;
create policy pkl_bukti_hapus on storage.objects
  for delete to authenticated
  using (bucket_id = 'pkl-bukti'
         and ((storage.foldername(name))[1] = auth.uid()::text or public.app_punya_admin()));

drop policy if exists ki_akses_baca on public.ki_akses_admin;
create policy ki_akses_baca on public.ki_akses_admin
  for select to authenticated
  using (akun_id = auth.uid() or public.app_peran() = 'admin');

-- Admin memberi (p_beri true) atau mencabut akses admin seorang guru.
create or replace function public.ki_atur_akses_admin(p_akun uuid, p_beri boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nama text;
begin
  if public.app_peran() is distinct from 'admin' then
    raise exception 'Hanya admin yang boleh mengatur akses' using errcode = '42501';
  end if;
  if p_beri is null then
    raise exception 'Pilihan akses wajib diisi' using errcode = '23514';
  end if;
  if p_akun = auth.uid() then
    raise exception 'Akses akun sendiri tidak bisa diubah' using errcode = '23514';
  end if;
  select a.nama into v_nama from public.akun a where a.id = p_akun and a.peran = 'guru';
  if v_nama is null then
    raise exception 'Akun guru tidak ditemukan' using errcode = '23503';
  end if;

  if p_beri then
    if exists (select 1 from public.ki_akun_nonaktif n where n.akun_id = p_akun) then
      raise exception 'Aktifkan akunnya dulu' using errcode = '23514';
    end if;
    insert into public.ki_akses_admin (akun_id) values (p_akun) on conflict (akun_id) do nothing;
  else
    delete from public.ki_akses_admin where akun_id = p_akun;
  end if;

  insert into public.jejak_audit (pelaku, pelaku_nama, aksi, tabel, baris_id, subjek, perubahan)
  values (auth.uid(),
          coalesce((select a.nama from public.akun a where a.id = auth.uid()), ''),
          'UPDATE', 'akun', p_akun::text, v_nama,
          jsonb_build_object('akses_admin', jsonb_build_array(not p_beri, p_beri)));
end;
$$;

-- Menggantikan versi di 09: berlaku untuk semua peran. Akun sendiri tidak bisa
-- diubah, dan selalu tersisa paling sedikit satu admin aktif.
create or replace function public.ki_akun_aktifkan(p_akun uuid, p_aktif boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_peran text;
  v_nama  text;
begin
  if public.app_peran() is distinct from 'admin' then
    raise exception 'Hanya admin yang boleh mengelola akun' using errcode = '42501';
  end if;
  if p_aktif is null then
    raise exception 'Status akun wajib diisi' using errcode = '23514';
  end if;
  select a.peran, a.nama into v_peran, v_nama from public.akun a where a.id = p_akun;
  if v_peran is null then
    raise exception 'Akun tidak ditemukan' using errcode = '23503';
  end if;
  if p_akun = auth.uid() then
    raise exception 'Status akun sendiri tidak bisa diubah' using errcode = '23514';
  end if;

  if p_aktif then
    delete from public.ki_akun_nonaktif where akun_id = p_akun;
    update auth.users set banned_until = null, updated_at = now() where id = p_akun;
  else
    if v_peran = 'admin' and not exists (
      select 1 from public.akun a
       where a.peran = 'admin' and a.id <> p_akun
         and not exists (select 1 from public.ki_akun_nonaktif n where n.akun_id = a.id)
    ) then
      raise exception 'Harus tersisa paling sedikit satu admin aktif' using errcode = '23514';
    end if;
    insert into public.ki_akun_nonaktif (akun_id) values (p_akun)
    on conflict (akun_id) do nothing;
    update auth.users set banned_until = timestamptz '2999-01-01', updated_at = now() where id = p_akun;
    delete from auth.sessions where user_id = p_akun;
  end if;

  insert into public.jejak_audit (pelaku, pelaku_nama, aksi, tabel, baris_id, subjek, perubahan)
  values (auth.uid(),
          coalesce((select a.nama from public.akun a where a.id = auth.uid()), ''),
          'UPDATE', 'akun', p_akun::text, v_nama,
          jsonb_build_object('aktif', jsonb_build_array(not p_aktif, p_aktif)));
end;
$$;

revoke all on function public.app_peran() from public, anon;
revoke all on function public.app_punya_admin() from public, anon;
revoke all on function public.ki_atur_akses_admin(uuid, boolean) from public, anon;
revoke all on function public.ki_akun_aktifkan(uuid, boolean) from public, anon;
grant execute on function public.app_peran() to authenticated;
grant execute on function public.app_punya_admin() to authenticated;
grant execute on function public.ki_atur_akses_admin(uuid, boolean) to authenticated;
grant execute on function public.ki_akun_aktifkan(uuid, boolean) to authenticated;
