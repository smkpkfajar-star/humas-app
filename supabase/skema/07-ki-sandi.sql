-- =====================================================================
-- 07-ki-sandi.sql  --  Siswa wajib mengganti sandi awal
--
-- Isi   : ki_wajib_sandi, fungsi ki_tandai_wajib_sandi / ki_ganti_sandi,
--         dan app_akun_ganti_sandi versi baru (reset oleh admin menandai ulang).
-- Urutan: JALANKAN SETELAH 01-inti.sql .. 06-ki-akun.sql.
--         Bila 04-fungsi.sql dijalankan ulang, jalankan juga berkas ini lagi.
-- Aman dijalankan berulang di Supabase SQL Editor (sebagai postgres).
-- =====================================================================

-- Ada baris = sandi akun itu masih sandi awal. Saat tabel PERTAMA kali dibuat,
-- semua akun siswa ditandai. Dijalankan ulang tidak menandai ulang.
do $$
begin
  if to_regclass('public.ki_wajib_sandi') is null then
    create table if not exists public.ki_wajib_sandi (
      akun_id uuid primary key references public.akun(id) on delete cascade,
      sejak   timestamptz not null default now()
    );
    insert into public.ki_wajib_sandi (akun_id)
    select a.id from public.akun a where a.peran = 'siswa';
  end if;
end
$$;

-- Hanya dibaca. Penanda dibuat dan dihapus oleh fungsi di bawah.
alter table public.ki_wajib_sandi enable row level security;
revoke all on table public.ki_wajib_sandi from anon, authenticated;
grant select on public.ki_wajib_sandi to authenticated;

drop policy if exists ki_wajib_admin_baca on public.ki_wajib_sandi;
create policy ki_wajib_admin_baca on public.ki_wajib_sandi
  for select to authenticated
  using (public.app_peran() = 'admin');

drop policy if exists ki_wajib_sendiri_baca on public.ki_wajib_sandi;
create policy ki_wajib_sendiri_baca on public.ki_wajib_sandi
  for select to authenticated
  using (akun_id = auth.uid());

-- Akun siswa baru (tambah akun, impor) langsung wajib ganti sandi.
create or replace function public.ki_tandai_wajib_sandi()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.peran = 'siswa' then
    insert into public.ki_wajib_sandi (akun_id) values (new.id)
    on conflict (akun_id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists ki_akun_baru_wajib_sandi on public.akun;
create trigger ki_akun_baru_wajib_sandi
  after insert on public.akun
  for each row execute function public.ki_tandai_wajib_sandi();

-- Siswa mengganti sandinya sendiri. Sandi sekarang diperiksa di server, dan
-- penanda hanya hilang bila sandinya benar-benar berubah.
create or replace function public.ki_ganti_sandi(p_lama text, p_baru text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sidik text;
begin
  if public.app_peran() is distinct from 'siswa' then
    raise exception 'Fungsi ini untuk siswa mengganti sandinya sendiri' using errcode = '42501';
  end if;
  select u.encrypted_password into v_sidik from auth.users u where u.id = auth.uid();
  if coalesce(v_sidik, '') = '' or extensions.crypt(coalesce(p_lama, ''), v_sidik) is distinct from v_sidik then
    raise exception 'Sandi sekarang salah' using errcode = '28P01';
  end if;
  if length(coalesce(p_baru, '')) < 8 then
    raise exception 'Kata sandi minimal 8 karakter' using errcode = '23514';
  end if;
  if extensions.crypt(p_baru, v_sidik) = v_sidik then
    raise exception 'Sandi baru harus berbeda dari sandi sekarang' using errcode = '23514';
  end if;

  update auth.users
     set encrypted_password = extensions.crypt(p_baru, extensions.gen_salt('bf')), updated_at = now()
   where id = auth.uid();
  delete from public.ki_wajib_sandi where akun_id = auth.uid();
  insert into public.jejak_audit (pelaku, pelaku_nama, aksi, tabel, baris_id, subjek)
  select a.id, a.nama, 'SANDI', 'akun', a.id::text, a.nama
    from public.akun a where a.id = auth.uid();
end;
$$;

-- Sama dengan di 04-fungsi.sql, ditambah: sandi siswa yang direset admin
-- adalah sandi sementara, jadi wajib diganti lagi.
create or replace function public.app_akun_ganti_sandi(p_id uuid, p_sandi text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.app_peran() is distinct from 'admin' then
    raise exception 'Hanya admin yang boleh mengelola akun' using errcode = '42501';
  end if;
  if length(coalesce(p_sandi, '')) < 8 then
    raise exception 'Kata sandi minimal 8 karakter' using errcode = '23514';
  end if;
  if not exists (select 1 from public.akun a where a.id = p_id) then
    raise exception 'Akun tidak ditemukan' using errcode = '23503';
  end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_sandi, extensions.gen_salt('bf')), updated_at = now()
   where id = p_id;
  insert into public.ki_wajib_sandi (akun_id)
  select a.id from public.akun a where a.id = p_id and a.peran = 'siswa'
  on conflict (akun_id) do update set sejak = now();
  insert into public.jejak_audit (pelaku, pelaku_nama, aksi, tabel, baris_id, subjek)
  values (auth.uid(),
          coalesce((select a.nama from public.akun a where a.id = auth.uid()), ''),
          'SANDI', 'akun', p_id::text,
          coalesce((select a.nama from public.akun a where a.id = p_id), ''));
end;
$$;

revoke all on function public.ki_tandai_wajib_sandi() from public, anon, authenticated;
revoke all on function public.ki_ganti_sandi(text, text) from public, anon;
revoke all on function public.app_akun_ganti_sandi(uuid, text) from public, anon;
grant execute on function public.ki_ganti_sandi(text, text) to authenticated;
grant execute on function public.app_akun_ganti_sandi(uuid, text) to authenticated;
