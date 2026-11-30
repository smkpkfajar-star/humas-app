-- ==========================================================================
-- Migrasi panel Super Admin: admin boleh tambah/ubah/hapus semua data PKL dan
-- mengelola akun (buat, ganti sandi, hapus) langsung dari panel.
-- Jalankan di Supabase -> SQL Editor, SETELAH schema.sql, migrasi-monitoring.sql
-- dan migrasi-penerjunan.sql. Aman diulang.
--
-- Pengelolaan akun lewat fungsi security definer (tanpa service_role key di situs);
-- setiap fungsi menolak pemanggil yang bukan admin.
-- ==========================================================================

-- ---------- Hak tulis tabel data ----------
grant select, insert, update, delete on public.kunjungan, public.log_kejadian, public.laporan to authenticated;

-- kunjungan: admin kelola semua (pemicu jaga_kunjungan tetap menolak tanggal masa depan).
drop policy if exists kunjungan_admin_tulis on public.kunjungan;
create policy kunjungan_admin_tulis on public.kunjungan for all to authenticated
  using (public.peran_saya() = 'admin') with check (public.peran_saya() = 'admin');

-- log_kejadian: admin kelola semua (isi status/tanggapan diizinkan pemicu bagi admin).
drop policy if exists kejadian_admin_tulis on public.log_kejadian;
create policy kejadian_admin_tulis on public.log_kejadian for all to authenticated
  using (public.peran_saya() = 'admin') with check (public.peran_saya() = 'admin');

-- laporan (alur lama): admin boleh menghapus.
drop policy if exists laporan_admin_hapus on public.laporan;
create policy laporan_admin_hapus on public.laporan for delete to authenticated
  using (public.peran_saya() = 'admin');

-- ---------- Pengelolaan akun ----------
create or replace function public.admin_buat_akun(p_username text, p_nama text, p_peran text, p_sandi text)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare
  v_id uuid;
  v_user text := lower(trim(coalesce(p_username, '')));
  v_email text;
begin
  if public.peran_saya() is distinct from 'admin' then
    raise exception 'Hanya admin yang boleh mengelola akun' using errcode = '42501';
  end if;
  if v_user !~ '^[a-z0-9][a-z0-9.-]{1,40}$' then
    raise exception 'Nama pengguna hanya huruf kecil, angka, titik, dan strip (2-41 karakter)' using errcode = '23514';
  end if;
  if coalesce(trim(p_nama), '') = '' then
    raise exception 'Nama wajib diisi' using errcode = '23514';
  end if;
  if p_peran not in ('pembimbing', 'admin') then
    raise exception 'Peran harus pembimbing atau admin' using errcode = '23514';
  end if;
  if length(coalesce(p_sandi, '')) < 8 then
    raise exception 'Kata sandi minimal 8 karakter' using errcode = '23514';
  end if;
  v_email := v_user || '@pkl.humas.local';
  if exists (select 1 from auth.users where email = v_email)
     or exists (select 1 from public.profil where nomor_induk = v_user) then
    raise exception 'Nama pengguna sudah dipakai' using errcode = '23505';
  end if;

  v_id := gen_random_uuid();
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  ) values (
    '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated',
    v_email, crypt(p_sandi, gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
  );
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_id, v_id::text,
          jsonb_build_object('sub', v_id::text, 'email', v_email), 'email', now(), now(), now());
  insert into public.profil (id, nama, peran, nomor_induk) values (v_id, trim(p_nama), p_peran, v_user);
  return v_id;
end $$;

create or replace function public.admin_ganti_sandi(p_id uuid, p_sandi text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if public.peran_saya() is distinct from 'admin' then
    raise exception 'Hanya admin yang boleh mengelola akun' using errcode = '42501';
  end if;
  if length(coalesce(p_sandi, '')) < 8 then
    raise exception 'Kata sandi minimal 8 karakter' using errcode = '23514';
  end if;
  if not exists (select 1 from public.profil where id = p_id) then
    raise exception 'Akun tidak ditemukan' using errcode = '23503';
  end if;
  update auth.users set encrypted_password = crypt(p_sandi, gen_salt('bf')), updated_at = now() where id = p_id;
end $$;

create or replace function public.admin_hapus_akun(p_id uuid)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare n int;
begin
  if public.peran_saya() is distinct from 'admin' then
    raise exception 'Hanya admin yang boleh mengelola akun' using errcode = '42501';
  end if;
  if p_id = auth.uid() then
    raise exception 'Akun yang sedang dipakai tidak bisa dihapus' using errcode = '23514';
  end if;
  if not exists (select 1 from public.profil where id = p_id) then
    raise exception 'Akun tidak ditemukan' using errcode = '23503';
  end if;
  select count(*) into n from public.siswa where pembimbing_id = p_id;
  if n > 0 then
    raise exception 'Pembimbing ini masih membimbing % murid. Pindahkan dulu lewat menu Plot pembimbing.', n using errcode = '23503';
  end if;
  if exists (select 1 from public.kunjungan where pembimbing_id = p_id)
     or exists (select 1 from public.log_kejadian where pembimbing_id = p_id) then
    raise exception 'Akun ini tercatat pada kunjungan atau kejadian, jadi tidak bisa dihapus' using errcode = '23503';
  end if;
  delete from auth.users where id = p_id;
end $$;

revoke all on function public.admin_buat_akun(text, text, text, text), public.admin_ganti_sandi(uuid, text),
  public.admin_hapus_akun(uuid) from public, anon;
grant execute on function public.admin_buat_akun(text, text, text, text), public.admin_ganti_sandi(uuid, text),
  public.admin_hapus_akun(uuid) to authenticated;
