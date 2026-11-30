-- ==========================================================================
-- Migrasi: monitoring siswa PKL oleh pembimbing (tabel siswa & kunjungan)
-- Jalankan sekali di Supabase → SQL Editor, SETELAH schema.sql. Aman diulang.
-- Setelah itu jalankan (opsional, untuk uji) supabase/data-contoh-uji.sql
-- lalu: node supabase/tests/uji-api-monitoring.mjs
--
-- Siswa adalah DATA (bukan akun). Hanya admin (SQL Editor / skrip impor) yang
-- menulis tabel siswa; pembimbing hanya membaca siswanya sendiri.
-- ==========================================================================

-- ---------- Tabel ----------
create table if not exists public.siswa (
  id                 uuid primary key default gen_random_uuid(),
  nis                text not null unique,
  nama               text not null,
  kelas              text,
  prodi              text,
  pembimbing_id      uuid not null references public.profil (id) on delete restrict,
  tempat_nama        text,
  tempat_alamat      text,
  tempat_kontak      text,
  tempat_pendamping  text,
  periode_mulai      date,
  periode_selesai    date,
  check (periode_mulai is null or periode_selesai is null or periode_selesai >= periode_mulai)
);

create table if not exists public.kunjungan (
  id             uuid primary key default gen_random_uuid(),
  siswa_id       uuid not null references public.siswa (id) on delete cascade,
  pembimbing_id  uuid not null references public.profil (id) on delete restrict,
  tanggal        date not null,
  kehadiran      text not null check (kehadiran in ('hadir', 'izin', 'sakit', 'alpha')),
  sikap          smallint not null check (sikap between 1 and 4),
  kesesuaian     smallint not null check (kesesuaian between 1 and 4),
  catatan        text not null default '' check (char_length(catatan) <= 4000),
  tindak_lanjut  text not null default '' check (char_length(tindak_lanjut) <= 2000),
  dibuat_pada    timestamptz not null default now(),
  diubah_pada    timestamptz not null default now()
);

create index if not exists siswa_pembimbing_idx on public.siswa (pembimbing_id);
create index if not exists kunjungan_siswa_idx on public.kunjungan (siswa_id, tanggal desc);

-- ---------- Fungsi bantu ----------
create or replace function public.memiliki_siswa(sid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.siswa where id = sid and pembimbing_id = auth.uid())
$$;

-- ---------- Pemicu ----------
-- siswa.pembimbing_id harus akun berperan pembimbing.
create or replace function public.jaga_siswa()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.profil where id = new.pembimbing_id and peran = 'pembimbing') then
    raise exception 'Pembimbing siswa harus akun berperan pembimbing' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists jaga_siswa on public.siswa;
create trigger jaga_siswa before insert or update on public.siswa
  for each row execute function public.jaga_siswa();

-- kunjungan: tanggal tidak di masa depan (waktu Jakarta); siswa & pembimbing tidak bisa diganti.
create or replace function public.jaga_kunjungan()
returns trigger language plpgsql as $$
begin
  if new.tanggal > (now() at time zone 'Asia/Jakarta')::date then
    raise exception 'Tanggal kunjungan tidak boleh di masa depan' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' then
    if new.siswa_id is distinct from old.siswa_id or new.pembimbing_id is distinct from old.pembimbing_id then
      raise exception 'Siswa dan pembimbing kunjungan tidak boleh diubah' using errcode = '42501';
    end if;
    new.dibuat_pada := old.dibuat_pada;
    new.diubah_pada := now();
  end if;
  return new;
end $$;
drop trigger if exists jaga_kunjungan on public.kunjungan;
create trigger jaga_kunjungan before insert or update on public.kunjungan
  for each row execute function public.jaga_kunjungan();

-- ---------- Hak akses dasar (RLS yang menentukan sisanya) ----------
revoke all on public.siswa, public.kunjungan from anon;
revoke all on public.siswa, public.kunjungan from authenticated;
grant select on public.siswa to authenticated;
grant select, insert, update on public.kunjungan to authenticated;
grant execute on function public.memiliki_siswa(uuid) to authenticated;

-- ---------- RLS ----------
alter table public.siswa     enable row level security;
alter table public.kunjungan enable row level security;

-- siswa: pembimbing melihat siswanya sendiri; admin semua. Tidak ada policy tulis.
drop policy if exists siswa_baca on public.siswa;
create policy siswa_baca on public.siswa for select to authenticated
  using (pembimbing_id = auth.uid() or public.peran_saya() = 'admin');

-- kunjungan: dibaca pembimbing siswa itu (dan admin); ditulis pembimbing siswa itu; tanpa hapus.
drop policy if exists kunjungan_baca on public.kunjungan;
create policy kunjungan_baca on public.kunjungan for select to authenticated
  using (public.memiliki_siswa(siswa_id) or public.peran_saya() = 'admin');

drop policy if exists kunjungan_tulis on public.kunjungan;
create policy kunjungan_tulis on public.kunjungan for insert to authenticated
  with check (pembimbing_id = auth.uid() and public.peran_saya() = 'pembimbing'
              and public.memiliki_siswa(siswa_id));

drop policy if exists kunjungan_ubah on public.kunjungan;
create policy kunjungan_ubah on public.kunjungan for update to authenticated
  using (pembimbing_id = auth.uid() and public.memiliki_siswa(siswa_id))
  with check (pembimbing_id = auth.uid() and public.memiliki_siswa(siswa_id));
