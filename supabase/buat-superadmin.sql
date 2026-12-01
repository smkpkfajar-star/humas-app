-- ==========================================================================
-- Buat (atau reset) akun SUPERADMIN pertama. Jalankan di Supabase -> SQL Editor.
-- Butuh: schema.sql sudah dijalankan (tabel profil). Aman diulang:
--   * akun belum ada  -> dibuat, peran admin
--   * akun sudah ada  -> peran dipastikan admin dan kata sandi diganti baru
-- Kata sandi acak (12 karakter) muncul di hasil query paling bawah; tidak disimpan
-- di berkas ini maupun di tempat lain. Catat, lalu masuk di /PKL/masuk/.
-- ==========================================================================

drop table if exists _superadmin;
create temp table _superadmin (id_masuk text, nama text, sandi text, status text);

do $$
declare
  v_user  constant text := 'superadmin';            -- nama pengguna untuk masuk (ubah bila perlu)
  v_nama  constant text := 'Super Admin';           -- nama yang tampil
  v_email constant text := v_user || '@pkl.humas.local';
  huruf   constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  v_sandi text := '';
  v_id    uuid;
  i       int;
begin
  perform set_config('search_path', 'public, extensions', true);   -- crypt() & gen_salt() ada di schema extensions

  for i in 1..12 loop
    v_sandi := v_sandi || substr(huruf, 1 + floor(random() * length(huruf))::int, 1);
  end loop;

  select id into v_id from auth.users where email = v_email;

  if v_id is null then
    v_id := gen_random_uuid();
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    ) values (
      '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated',
      v_email, crypt(v_sandi, gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
    );
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_id, v_id::text,
            jsonb_build_object('sub', v_id::text, 'email', v_email), 'email', now(), now(), now());
    insert into public.profil (id, nama, peran, nomor_induk) values (v_id, v_nama, 'admin', v_user);
    insert into _superadmin values (v_user, v_nama, v_sandi, 'DIBUAT');
  else
    update auth.users set encrypted_password = crypt(v_sandi, gen_salt('bf')), updated_at = now() where id = v_id;
    insert into public.profil (id, nama, peran, nomor_induk) values (v_id, v_nama, 'admin', v_user)
      on conflict (id) do update set peran = 'admin';
    insert into _superadmin values (v_user, v_nama, v_sandi, 'SUDAH ADA - sandi direset');
  end if;
end $$;

select * from _superadmin;
