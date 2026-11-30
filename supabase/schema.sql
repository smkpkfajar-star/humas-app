-- ==========================================================================
-- Skema Supabase: login pembimbing PKL (Superapp Humas)
-- Jalankan sekali di Supabase → SQL Editor (sebagai postgres).
-- Setelah itu jalankan supabase/tests/rls-test.sql; tidak boleh ada "FAIL".
--
-- Sebelum dipakai: Authentication → Providers → Email → matikan
-- "Allow new users to sign up". Akun dibuat admin lewat dashboard.
-- Jangan pernah menaruh service_role key di repo atau browser.
-- ==========================================================================

-- ---------- Tabel ----------
create table if not exists public.profil (
  id           uuid primary key references auth.users (id) on delete cascade,
  nama         text not null,
  peran        text not null check (peran in ('siswa', 'pembimbing', 'admin')),
  prodi        text,
  nomor_induk  text unique
);

create table if not exists public.bimbingan (
  siswa_id       uuid primary key references public.profil (id) on delete cascade,
  pembimbing_id  uuid not null references public.profil (id) on delete cascade
);

create table if not exists public.laporan (
  id               uuid primary key default gen_random_uuid(),
  siswa_id         uuid not null unique references public.profil (id) on delete cascade,
  isi              jsonb not null default '{}'::jsonb
                   check (octet_length(isi::text) < 2097152),
  status           text not null default 'draf'
                   check (status in ('draf', 'dikirim', 'perlu_revisi', 'disetujui')),
  file_path        text,
  dikirim_pada     timestamptz,
  diperbarui_pada  timestamptz not null default now()
);

create table if not exists public.catatan (
  id             uuid primary key default gen_random_uuid(),
  laporan_id     uuid not null references public.laporan (id) on delete cascade,
  pembimbing_id  uuid not null references public.profil (id) on delete cascade,
  isi            text not null check (char_length(isi) between 1 and 4000),
  dibuat_pada    timestamptz not null default now()
);

create index if not exists catatan_laporan_idx on public.catatan (laporan_id);
create index if not exists bimbingan_pembimbing_idx on public.bimbingan (pembimbing_id);

-- ---------- Fungsi bantu (security definer: melewati RLS dengan aman) ----------
create or replace function public.peran_saya()
returns text language sql stable security definer set search_path = public as $$
  select peran from public.profil where id = auth.uid()
$$;

create or replace function public.membimbing(siswa uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.bimbingan
    where siswa_id = siswa and pembimbing_id = auth.uid()
  )
$$;

-- Untuk Storage: nama folder berupa teks, bisa bukan UUID.
create or replace function public.membimbing_folder(folder text)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if folder !~ '^[0-9a-fA-F-]{36}$' then return false; end if;
  return public.membimbing(folder::uuid);
end $$;

-- ---------- Pemicu ----------
-- Peran hanya boleh diubah admin atau koneksi tanpa pengguna (dashboard/service).
create or replace function public.jaga_peran()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.peran is distinct from old.peran
     and auth.uid() is not null
     and public.peran_saya() is distinct from 'admin' then
    raise exception 'Peran tidak boleh diubah' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists jaga_peran on public.profil;
create trigger jaga_peran before update on public.profil
  for each row execute function public.jaga_peran();

-- Pembimbing hanya boleh mengubah status; isi dan berkas tidak boleh disentuh.
-- Waktu kirim dan waktu ubah dicatat otomatis.
create or replace function public.jaga_laporan()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and public.peran_saya() = 'pembimbing' then
    if new.isi is distinct from old.isi
       or new.file_path is distinct from old.file_path
       or new.siswa_id is distinct from old.siswa_id then
      raise exception 'Pembimbing tidak boleh mengubah isi laporan' using errcode = '42501';
    end if;
  end if;
  if new.status = 'dikirim' and old.status is distinct from 'dikirim' then
    new.dikirim_pada := now();
  end if;
  new.diperbarui_pada := now();
  return new;
end $$;
drop trigger if exists jaga_laporan on public.laporan;
create trigger jaga_laporan before update on public.laporan
  for each row execute function public.jaga_laporan();

-- ---------- Hak akses dasar (RLS yang menentukan sisanya) ----------
revoke all on public.profil, public.bimbingan, public.laporan, public.catatan from anon;
grant select, insert, update, delete on public.profil, public.bimbingan,
  public.laporan, public.catatan to authenticated;
grant execute on function public.peran_saya(), public.membimbing(uuid),
  public.membimbing_folder(text) to authenticated;

-- ---------- RLS ----------
alter table public.profil     enable row level security;
alter table public.bimbingan  enable row level security;
alter table public.laporan    enable row level security;
alter table public.catatan    enable row level security;

-- profil: diri sendiri; pembimbing melihat siswanya; admin semua. Ubah: admin saja.
drop policy if exists profil_baca on public.profil;
create policy profil_baca on public.profil for select to authenticated
  using (id = auth.uid() or public.membimbing(id) or public.peran_saya() = 'admin');
drop policy if exists profil_admin_ubah on public.profil;
create policy profil_admin_ubah on public.profil for update to authenticated
  using (public.peran_saya() = 'admin') with check (public.peran_saya() = 'admin');

-- bimbingan: siswa/pembimbing melihat barisnya sendiri; admin semua.
drop policy if exists bimbingan_baca on public.bimbingan;
create policy bimbingan_baca on public.bimbingan for select to authenticated
  using (siswa_id = auth.uid() or pembimbing_id = auth.uid() or public.peran_saya() = 'admin');

-- laporan
drop policy if exists laporan_baca on public.laporan;
create policy laporan_baca on public.laporan for select to authenticated
  using (siswa_id = auth.uid() or public.membimbing(siswa_id) or public.peran_saya() = 'admin');

drop policy if exists laporan_siswa_buat on public.laporan;
create policy laporan_siswa_buat on public.laporan for insert to authenticated
  with check (siswa_id = auth.uid() and public.peran_saya() = 'siswa'
              and status in ('draf', 'dikirim'));

drop policy if exists laporan_siswa_ubah on public.laporan;
create policy laporan_siswa_ubah on public.laporan for update to authenticated
  using (siswa_id = auth.uid() and public.peran_saya() = 'siswa'
         and status in ('draf', 'perlu_revisi'))
  with check (siswa_id = auth.uid() and status in ('draf', 'dikirim'));

drop policy if exists laporan_pembimbing_status on public.laporan;
create policy laporan_pembimbing_status on public.laporan for update to authenticated
  using (public.peran_saya() = 'pembimbing' and public.membimbing(siswa_id)
         and status = 'dikirim')
  with check (public.membimbing(siswa_id) and status in ('perlu_revisi', 'disetujui'));

-- catatan: dibaca siswa pemilik & pembimbingnya; ditulis pembimbingnya saja.
drop policy if exists catatan_baca on public.catatan;
create policy catatan_baca on public.catatan for select to authenticated
  using (exists (
    select 1 from public.laporan l
    where l.id = laporan_id and (l.siswa_id = auth.uid() or public.membimbing(l.siswa_id))
  ));

drop policy if exists catatan_tulis on public.catatan;
create policy catatan_tulis on public.catatan for insert to authenticated
  with check (
    pembimbing_id = auth.uid() and public.peran_saya() = 'pembimbing'
    and exists (
      select 1 from public.laporan l
      where l.id = laporan_id and public.membimbing(l.siswa_id)
    )
  );

-- ---------- Storage: bucket privat "laporan" ----------
insert into storage.buckets (id, name, public, file_size_limit)
values ('laporan', 'laporan', false, 10485760)
on conflict (id) do update set public = false, file_size_limit = 10485760;

drop policy if exists laporan_berkas_baca on storage.objects;
create policy laporan_berkas_baca on storage.objects for select to authenticated
  using (bucket_id = 'laporan' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.membimbing_folder((storage.foldername(name))[1])
  ));

-- Siswa hanya menulis berkasnya sendiri, dan hanya saat laporan belum dikirim/disetujui.
drop policy if exists laporan_berkas_tulis on storage.objects;
create policy laporan_berkas_tulis on storage.objects for insert to authenticated
  with check (
    bucket_id = 'laporan'
    and name = auth.uid()::text || '/laporan.docx'
    and public.peran_saya() = 'siswa'
    and not exists (
      select 1 from public.laporan l
      where l.siswa_id = auth.uid() and l.status not in ('draf', 'perlu_revisi')
    )
  );

drop policy if exists laporan_berkas_ganti on storage.objects;
create policy laporan_berkas_ganti on storage.objects for update to authenticated
  using (
    bucket_id = 'laporan'
    and name = auth.uid()::text || '/laporan.docx'
    and public.peran_saya() = 'siswa'
    and not exists (
      select 1 from public.laporan l
      where l.siswa_id = auth.uid() and l.status not in ('draf', 'perlu_revisi')
    )
  );
