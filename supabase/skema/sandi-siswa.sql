-- Mengganti sandi SEMUA akun siswa menjadi satu sandi awal yang sama.
-- Akun guru dan admin tidak disentuh. Sandi lama siswa tidak bisa dipakai lagi.
--
-- Cara pakai (Supabase > SQL Editor):
--   1. Salin seluruh isi berkas ini ke kotak SQL.
--   2. Ganti KETIK_SANDI_DI_SINI dengan sandi awal (minimal 8 karakter). Hanya di SQL Editor:
--      JANGAN menyimpan sandi asli ke berkas ini.
--   3. Tekan Run. Bila muncul pertanyaan RLS, pilih "Run without RLS".
--
-- Siswa lalu mengganti sandinya sendiri lewat menu "Ganti Sandi" di panel KI.
-- Perhatian: dijalankan ulang berarti sandi yang sudah diganti siswa ikut tertimpa.

do $$
declare
  v_sandi text := 'KETIK_SANDI_DI_SINI';
  v_id uuid[];
begin
  if position('KETIK_SANDI' in v_sandi) > 0 then
    raise exception 'Sandi belum diisi: ganti dulu tulisan di antara tanda kutip dengan sandi awal.';
  end if;
  if length(v_sandi) < 8 then
    raise exception 'Kata sandi minimal 8 karakter';
  end if;

  select array_agg(a.id) into v_id from public.akun a where a.peran = 'siswa';
  if v_id is null then
    raise exception 'Tidak ada akun siswa.';
  end if;

  -- gen_salt dihitung per baris: sandi sama, tetapi sidik tersimpannya berbeda tiap akun.
  update auth.users
     set encrypted_password = extensions.crypt(v_sandi, extensions.gen_salt('bf')), updated_at = now()
   where id = any (v_id);

  -- Sandi bersama wajib diganti siswa saat masuk (bila 07-ki-sandi.sql terpasang).
  if to_regclass('public.ki_wajib_sandi') is not null then
    execute 'insert into public.ki_wajib_sandi (akun_id) select unnest($1) on conflict (akun_id) do update set sejak = now()' using v_id;
  end if;

  -- Keluarkan sesi yang masih terbuka.
  delete from auth.sessions where user_id = any (v_id);

  insert into public.jejak_audit (pelaku_nama, aksi, tabel, baris_id, subjek)
  select 'SQL Editor', 'SANDI', 'akun', a.id::text, a.nama
    from public.akun a where a.id = any (v_id);
end
$$;

select count(*) as akun_siswa_diganti
  from public.jejak_audit
 where aksi = 'SANDI' and pelaku_nama = 'SQL Editor' and waktu > now() - interval '1 minute';
