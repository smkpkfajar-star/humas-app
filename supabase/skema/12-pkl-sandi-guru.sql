-- =====================================================================
-- 12-pkl-sandi-guru.sql  --  Ganti sandi semua guru sekaligus
--
-- Isi   : fungsi app_ganti_sandi_semua_guru (dipakai superadmin PKL).
-- Kena  : semua akun berperan guru, termasuk yang nonaktif.
-- Tidak : admin, guru berakses admin (ki_akses_admin), dan siswa.
-- Urutan: JALANKAN SETELAH 01-inti.sql .. 11-pkl-walas.sql.
-- Aman dijalankan berulang di Supabase SQL Editor (sebagai postgres).
-- =====================================================================

-- Mengembalikan jumlah akun yang sandinya diganti. Sandi tidak dicatat di mana pun.
create or replace function public.app_ganti_sandi_semua_guru(p_sandi text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid[];
begin
  if public.app_peran() is distinct from 'admin' then
    raise exception 'Hanya admin yang boleh mengelola akun' using errcode = '42501';
  end if;
  if length(coalesce(p_sandi, '')) < 8 then
    raise exception 'Kata sandi minimal 8 karakter' using errcode = '23514';
  end if;
  -- bcrypt hanya membaca 72 byte pertama.
  if octet_length(p_sandi) > 72 then
    raise exception 'Kata sandi maksimal 72 karakter' using errcode = '23514';
  end if;

  select array_agg(a.id) into v_id
    from public.akun a
   where a.peran = 'guru'
     and not exists (select 1 from public.ki_akses_admin x where x.akun_id = a.id);
  if v_id is null then
    return 0;
  end if;

  -- gen_salt dihitung per baris: sandi sama, tetapi sidik tersimpannya berbeda tiap akun.
  update auth.users
     set encrypted_password = extensions.crypt(p_sandi, extensions.gen_salt('bf')), updated_at = now()
   where id = any (v_id);

  -- Cabut sesi yang masih terbuka.
  delete from auth.sessions where user_id = any (v_id);

  insert into public.jejak_audit (pelaku, pelaku_nama, aksi, tabel, baris_id, subjek)
  select auth.uid(),
         coalesce((select p.nama from public.akun p where p.id = auth.uid()), ''),
         'SANDI', 'akun', a.id::text, a.nama
    from public.akun a where a.id = any (v_id);

  return cardinality(v_id);
end;
$$;

revoke all on function public.app_ganti_sandi_semua_guru(text) from public, anon;
grant execute on function public.app_ganti_sandi_semua_guru(text) to authenticated;
