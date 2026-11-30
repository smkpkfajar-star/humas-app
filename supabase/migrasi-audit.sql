-- ==========================================================================
-- Migrasi riwayat perubahan (audit log): mencatat siapa menambah, mengubah, atau menghapus
-- data penting. Hanya admin yang boleh membaca; tidak ada yang bisa menulis lewat API
-- (pencatatan dilakukan pemicu database). Jalankan di Supabase -> SQL Editor, SETELAH
-- migrasi-admin.sql dan migrasi-kuota-kunjungan.sql. Aman diulang.
--
-- Tabel yang dicatat: siswa, tempat_pkl, kunjungan, log_kejadian, profil, pkl_periode, laporan.
-- Kata sandi TIDAK pernah dicatat (hanya penanda "sandi diganti"). Isi laporan siswa dikecualikan.
-- ==========================================================================

create table if not exists public.audit_log (
  id           bigint generated always as identity primary key,
  waktu        timestamptz not null default now(),
  pelaku       uuid,
  pelaku_nama  text not null default '',
  aksi         text not null check (aksi in ('INSERT', 'UPDATE', 'DELETE', 'SANDI')),
  tabel        text not null,
  baris_id     text,
  subjek       text not null default '',
  perubahan    jsonb,
  data         jsonb
);
create index if not exists audit_log_waktu_idx on public.audit_log (waktu desc);

alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;

drop policy if exists audit_baca on public.audit_log;
create policy audit_baca on public.audit_log for select to authenticated
  using (public.peran_saya() = 'admin');

-- ---------- Pemicu pencatat ----------
create or replace function public.catat_audit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  lama jsonb;
  baru jsonb;
  baris jsonb;
  beda jsonb := '{}'::jsonb;
  k text;
  abaikan text[] := array['diperbarui_pada', 'diperbarui_oleh', 'diubah_pada', 'dibuat_pada', 'isi'];
  nama_pelaku text;
  subj text;
begin
  if tg_op = 'DELETE' then baris := to_jsonb(old); else baris := to_jsonb(new); end if;
  baris := baris - 'isi';

  if tg_op = 'UPDATE' then
    lama := to_jsonb(old);
    baru := to_jsonb(new);
    for k in select jsonb_object_keys(baru) loop
      if not (k = any (abaikan)) and (lama -> k) is distinct from (baru -> k) then
        beda := beda || jsonb_build_object(k, jsonb_build_array(lama -> k, baru -> k));
      end if;
    end loop;
    if beda = '{}'::jsonb then return null; end if; -- hanya kolom waktu yang berubah
  end if;

  select nama into nama_pelaku from public.profil where id = auth.uid();
  subj := case tg_table_name
    when 'siswa' then baris ->> 'nama'
    when 'tempat_pkl' then baris ->> 'nama'
    when 'profil' then baris ->> 'nama'
    when 'kunjungan' then (select nama from public.siswa where id = (baris ->> 'siswa_id')::uuid)
    when 'log_kejadian' then (select nama from public.siswa where id = (baris ->> 'siswa_id')::uuid)
    when 'laporan' then (select nama from public.profil where id = (baris ->> 'siswa_id')::uuid)
    when 'pkl_periode' then 'Masa PKL'
    else ''
  end;

  insert into public.audit_log (pelaku, pelaku_nama, aksi, tabel, baris_id, subjek, perubahan, data)
  values (
    auth.uid(),
    coalesce(nama_pelaku, case when auth.uid() is null then 'SQL Editor / sistem' else '' end),
    tg_op, tg_table_name, baris ->> 'id', coalesce(subj, ''),
    case when tg_op = 'UPDATE' then beda end,
    case when tg_op = 'UPDATE' then null else baris end
  );
  return null;
end $$;

drop trigger if exists audit_siswa on public.siswa;
create trigger audit_siswa after insert or update or delete on public.siswa
  for each row execute function public.catat_audit();
drop trigger if exists audit_tempat on public.tempat_pkl;
create trigger audit_tempat after insert or update or delete on public.tempat_pkl
  for each row execute function public.catat_audit();
drop trigger if exists audit_kunjungan on public.kunjungan;
create trigger audit_kunjungan after insert or update or delete on public.kunjungan
  for each row execute function public.catat_audit();
drop trigger if exists audit_kejadian on public.log_kejadian;
create trigger audit_kejadian after insert or update or delete on public.log_kejadian
  for each row execute function public.catat_audit();
drop trigger if exists audit_profil on public.profil;
create trigger audit_profil after insert or update or delete on public.profil
  for each row execute function public.catat_audit();
drop trigger if exists audit_periode on public.pkl_periode;
create trigger audit_periode after insert or update or delete on public.pkl_periode
  for each row execute function public.catat_audit();
drop trigger if exists audit_laporan on public.laporan;
create trigger audit_laporan after insert or update or delete on public.laporan
  for each row execute function public.catat_audit();

-- ---------- Ganti sandi: tambahkan penanda ke riwayat (tanpa menyimpan sandinya) ----------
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
  insert into public.audit_log (pelaku, pelaku_nama, aksi, tabel, baris_id, subjek)
  values (auth.uid(), coalesce((select nama from public.profil where id = auth.uid()), ''), 'SANDI', 'profil',
          p_id::text, coalesce((select nama from public.profil where id = p_id), ''));
end $$;
