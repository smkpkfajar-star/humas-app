-- =====================================================================
-- 08-ki-info.sql  --  Info Kunjungan Industri untuk siswa
--
-- Isi   : ki_info (satu baris per tahun ajaran), fungsi ki_info_waktu, RLS.
-- Urutan: JALANKAN SETELAH 01-inti.sql .. 07-ki-sandi.sql.
-- Aman dijalankan berulang di Supabase SQL Editor (sebagai postgres).
-- =====================================================================

create table if not exists public.ki_info (
  tahun_ajaran_id   uuid primary key references public.tahun_ajaran(id) on delete cascade,
  tujuan            text not null default '' check (length(tujuan) <= 200),
  tanggal_berangkat date,
  tanggal_pulang    date,
  jam_kumpul        text not null default '' check (jam_kumpul = '' or jam_kumpul ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  tempat_kumpul     text not null default '' check (length(tempat_kumpul) <= 200),
  barang_bawaan     text not null default '' check (length(barang_bawaan) <= 2000),
  pengumuman        text not null default '' check (length(pengumuman) <= 2000),
  diperbarui_pada   timestamptz not null default now(),
  check (tanggal_pulang is null or tanggal_berangkat is null or tanggal_pulang >= tanggal_berangkat)
);

alter table public.ki_info enable row level security;
revoke all on table public.ki_info from anon, authenticated;
grant select, insert, update, delete on public.ki_info to authenticated;

drop policy if exists ki_info_admin on public.ki_info;
create policy ki_info_admin on public.ki_info
  for all to authenticated
  using (public.app_peran() = 'admin')
  with check (public.app_peran() = 'admin');

drop policy if exists ki_info_siswa_baca on public.ki_info;
create policy ki_info_siswa_baca on public.ki_info
  for select to authenticated
  using (
    public.app_peran() = 'siswa'
    and public.ki_peserta_aktif(public.app_murid_id())
    and exists (select 1 from public.tahun_ajaran t where t.id = tahun_ajaran_id and t.aktif)
  );

-- Waktu pembaruan memakai jam server.
create or replace function public.ki_info_waktu()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.diperbarui_pada := now();
  return new;
end;
$$;

revoke all on function public.ki_info_waktu() from public, anon, authenticated;

drop trigger if exists ki_info_waktu on public.ki_info;
create trigger ki_info_waktu
  before insert or update on public.ki_info
  for each row execute function public.ki_info_waktu();
