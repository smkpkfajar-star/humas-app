-- =====================================================================
-- 01-inti.sql  --  Skema terpadu kelas X-XII: tabel inti dan akses dasar
--
-- Isi   : tahun_ajaran, akun, kelas, murid, keanggotaan_kelas,
--         fungsi bantu app_peran / app_wali / app_murid_id / app_wali_murid,
--         pemicu jaga_kelas_wali, RLS, dan hak akses.
-- Urutan: JALANKAN PERTAMA (sebelum 02-program, 03-pkl, 04-fungsi).
-- Aman dijalankan berulang di Supabase SQL Editor (sebagai postgres).
-- Hidup berdampingan dengan skema lama (supabase/schema.sql): semua nama
-- di sini baru dan tidak menyentuh tabel/fungsi lama.
-- Tanpa data awal (seed).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tabel
-- ---------------------------------------------------------------------

create table if not exists public.tahun_ajaran (
  id      uuid primary key default gen_random_uuid(),
  nama    text not null unique,
  mulai   date not null,
  selesai date not null check (selesai > mulai),
  aktif   boolean not null default false
);

create table if not exists public.akun (
  id          uuid primary key references auth.users(id) on delete cascade,
  nama        text not null,
  peran       text not null check (peran in ('admin', 'guru', 'siswa')),
  nomor_induk text not null unique,
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.kelas (
  id             uuid primary key default gen_random_uuid(),
  tahun_ajaran_id uuid not null references public.tahun_ajaran(id) on delete restrict,
  tingkat        smallint not null check (tingkat in (10, 11, 12)),
  jurusan        text not null,
  nama           text not null,
  wali_id        uuid references public.akun(id) on delete restrict,
  unique (tahun_ajaran_id, nama),
  unique (id, tahun_ajaran_id)
);

create table if not exists public.murid (
  id      uuid primary key default gen_random_uuid(),
  nis     text unique,
  nama    text not null,
  jurusan text,
  akun_id uuid unique references public.akun(id) on delete set null
);

create table if not exists public.keanggotaan_kelas (
  murid_id        uuid not null references public.murid(id) on delete cascade,
  kelas_id        uuid not null,
  tahun_ajaran_id uuid not null,
  primary key (murid_id, kelas_id),
  unique (murid_id, tahun_ajaran_id),
  foreign key (kelas_id, tahun_ajaran_id) references public.kelas(id, tahun_ajaran_id)
);

-- ---------------------------------------------------------------------
-- Indeks
-- ---------------------------------------------------------------------

-- Paling banyak satu tahun ajaran aktif.
create unique index if not exists tahun_ajaran_aktif_uk
  on public.tahun_ajaran (aktif) where aktif;

create index if not exists kelas_wali_idx on public.kelas (wali_id);
create index if not exists keanggotaan_kelas_kelas_idx on public.keanggotaan_kelas (kelas_id);

-- ---------------------------------------------------------------------
-- Fungsi bantu (security definer agar tidak terkena RLS sendiri)
-- ---------------------------------------------------------------------

create or replace function public.app_peran()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select a.peran from public.akun a where a.id = auth.uid();
$$;

create or replace function public.app_wali(p_kelas uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.kelas k
    where k.id = p_kelas and k.wali_id = auth.uid()
  );
$$;

create or replace function public.app_murid_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select m.id from public.murid m where m.akun_id = auth.uid();
$$;

-- Guru pemanggil adalah wali dari kelas mana pun yang diikuti murid ini.
-- Lewat fungsi agar policy murid dan keanggotaan_kelas tidak saling rekursif.
create or replace function public.app_wali_murid(p_murid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.keanggotaan_kelas kk
    join public.kelas k on k.id = kk.kelas_id
    where kk.murid_id = p_murid and k.wali_id = auth.uid()
  );
$$;

revoke all on function public.app_peran() from public, anon;
revoke all on function public.app_wali(uuid) from public, anon;
revoke all on function public.app_murid_id() from public, anon;
revoke all on function public.app_wali_murid(uuid) from public, anon;
grant execute on function public.app_peran() to authenticated;
grant execute on function public.app_wali(uuid) to authenticated;
grant execute on function public.app_murid_id() to authenticated;
grant execute on function public.app_wali_murid(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Pemicu: wali kelas harus akun berperan guru
-- ---------------------------------------------------------------------

create or replace function public.jaga_kelas_wali()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.wali_id is not null
     and not exists (select 1 from public.akun a where a.id = new.wali_id and a.peran = 'guru') then
    raise exception 'Wali kelas harus akun berperan guru' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function public.jaga_kelas_wali() from public, anon;

drop trigger if exists jaga_kelas_wali on public.kelas;
create trigger jaga_kelas_wali
  before insert or update of wali_id on public.kelas
  for each row execute function public.jaga_kelas_wali();

-- ---------------------------------------------------------------------
-- RLS dan hak akses
-- ---------------------------------------------------------------------

alter table public.tahun_ajaran      enable row level security;
alter table public.akun              enable row level security;
alter table public.kelas             enable row level security;
alter table public.murid             enable row level security;
alter table public.keanggotaan_kelas enable row level security;

revoke all on table public.tahun_ajaran      from anon;
revoke all on table public.akun              from anon;
revoke all on table public.kelas             from anon;
revoke all on table public.murid             from anon;
revoke all on table public.keanggotaan_kelas from anon;

grant select, insert, update, delete on public.tahun_ajaran      to authenticated;
grant select, insert, update, delete on public.akun              to authenticated;
grant select, insert, update, delete on public.kelas             to authenticated;
grant select, insert, update, delete on public.murid             to authenticated;
grant select, insert, update, delete on public.keanggotaan_kelas to authenticated;

-- tahun_ajaran: baca semua pengguna masuk, tulis admin
drop policy if exists tahun_ajaran_baca on public.tahun_ajaran;
create policy tahun_ajaran_baca on public.tahun_ajaran
  for select to authenticated using (true);

drop policy if exists tahun_ajaran_admin_tulis on public.tahun_ajaran;
create policy tahun_ajaran_admin_tulis on public.tahun_ajaran
  for all to authenticated
  using (public.app_peran() = 'admin')
  with check (public.app_peran() = 'admin');

-- kelas: baca semua pengguna masuk, tulis admin
drop policy if exists kelas_baca on public.kelas;
create policy kelas_baca on public.kelas
  for select to authenticated using (true);

drop policy if exists kelas_admin_tulis on public.kelas;
create policy kelas_admin_tulis on public.kelas
  for all to authenticated
  using (public.app_peran() = 'admin')
  with check (public.app_peran() = 'admin');

-- akun: baca baris sendiri atau admin, tulis admin
drop policy if exists akun_baca on public.akun;
create policy akun_baca on public.akun
  for select to authenticated
  using (id = auth.uid() or public.app_peran() = 'admin');

drop policy if exists akun_admin_tulis on public.akun;
create policy akun_admin_tulis on public.akun
  for all to authenticated
  using (public.app_peran() = 'admin')
  with check (public.app_peran() = 'admin');

-- murid: baca admin, siswa pemilik, wali kelas murid; tulis admin
drop policy if exists murid_baca on public.murid;
create policy murid_baca on public.murid
  for select to authenticated
  using (
    public.app_peran() = 'admin'
    or akun_id = auth.uid()
    or public.app_wali_murid(id)
  );

drop policy if exists murid_admin_tulis on public.murid;
create policy murid_admin_tulis on public.murid
  for all to authenticated
  using (public.app_peran() = 'admin')
  with check (public.app_peran() = 'admin');

-- keanggotaan_kelas: baca admin, siswa (barisnya sendiri), wali kelas; tulis admin
drop policy if exists keanggotaan_kelas_baca on public.keanggotaan_kelas;
create policy keanggotaan_kelas_baca on public.keanggotaan_kelas
  for select to authenticated
  using (
    public.app_peran() = 'admin'
    or murid_id = public.app_murid_id()
    or public.app_wali(kelas_id)
  );

drop policy if exists keanggotaan_kelas_admin_tulis on public.keanggotaan_kelas;
create policy keanggotaan_kelas_admin_tulis on public.keanggotaan_kelas
  for all to authenticated
  using (public.app_peran() = 'admin')
  with check (public.app_peran() = 'admin');
