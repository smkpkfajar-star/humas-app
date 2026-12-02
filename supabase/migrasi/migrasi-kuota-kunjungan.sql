-- ==========================================================================
-- Migrasi kuota kunjungan: setiap murid dikunjungi paling banyak N kali (bawaan 10)
-- dalam masa PKL (bawaan 6 bulan sejak penerjunan). Kunjungan pertama = penerjunan,
-- terakhir = penarikan, sisanya monitoring (maksimal N - 2).
-- Jalankan di Supabase -> SQL Editor, SETELAH migrasi-monitoring.sql, migrasi-penerjunan.sql
-- dan migrasi-admin.sql. Aman diulang.
-- ==========================================================================

-- ---------- Pengaturan periode & batas (satu baris, admin boleh mengubah) ----------
create table if not exists public.pkl_periode (
  id              boolean primary key default true check (id),
  mulai           date     not null default '2026-11-23',
  selesai         date     not null default '2027-05-23',
  maks_kunjungan  smallint not null default 10 check (maks_kunjungan between 3 and 50),
  check (selesai > mulai)
);
insert into public.pkl_periode (id) values (true) on conflict (id) do nothing;

revoke all on public.pkl_periode from anon;
grant select, update on public.pkl_periode to authenticated;
alter table public.pkl_periode enable row level security;

drop policy if exists pkl_periode_baca on public.pkl_periode;
create policy pkl_periode_baca on public.pkl_periode for select to authenticated using (true);
drop policy if exists pkl_periode_admin_ubah on public.pkl_periode;
create policy pkl_periode_admin_ubah on public.pkl_periode for update to authenticated
  using (public.peran_saya() = 'admin') with check (public.peran_saya() = 'admin');

-- ---------- Jenis kunjungan ----------
alter table public.kunjungan add column if not exists jenis text not null default 'monitoring';
alter table public.kunjungan drop constraint if exists kunjungan_jenis_ck;
alter table public.kunjungan add constraint kunjungan_jenis_ck
  check (jenis in ('penerjunan', 'monitoring', 'penarikan'));

-- ---------- Pemicu kuota ----------
create or replace function public.jaga_kuota_kunjungan()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  p public.pkl_periode%rowtype;
  n int; m int; pen int; tar int;
  tmin date; tmax date;
begin
  select * into p from public.pkl_periode limit 1;
  if not found then return new; end if;

  if new.tanggal < p.mulai or new.tanggal > p.selesai then
    raise exception 'Tanggal kunjungan harus dalam masa PKL (% sampai %)',
      to_char(p.mulai, 'DD-MM-YYYY'), to_char(p.selesai, 'DD-MM-YYYY') using errcode = '23514';
  end if;

  select count(*),
         count(*) filter (where jenis = 'monitoring'),
         count(*) filter (where jenis = 'penerjunan'),
         count(*) filter (where jenis = 'penarikan'),
         min(tanggal), max(tanggal)
    into n, m, pen, tar, tmin, tmax
    from public.kunjungan
   where siswa_id = new.siswa_id and id is distinct from new.id;

  if n + 1 > p.maks_kunjungan then
    raise exception 'Kuota kunjungan murid ini sudah penuh (% dari %)', n, p.maks_kunjungan using errcode = '23514';
  end if;
  if new.jenis = 'penerjunan' and pen > 0 then
    raise exception 'Kunjungan penerjunan murid ini sudah dicatat' using errcode = '23514';
  end if;
  if new.jenis = 'penarikan' and tar > 0 then
    raise exception 'Kunjungan penarikan murid ini sudah dicatat' using errcode = '23514';
  end if;
  if new.jenis = 'monitoring' and m + 1 > p.maks_kunjungan - 2 then
    raise exception 'Kuota monitoring penuh (% dari %); sisanya untuk penerjunan dan penarikan', m, p.maks_kunjungan - 2 using errcode = '23514';
  end if;

  -- urutan: penerjunan paling awal, penarikan paling akhir
  if new.jenis = 'penerjunan' and tmin is not null and new.tanggal > tmin then
    raise exception 'Penerjunan harus menjadi kunjungan paling awal' using errcode = '23514';
  end if;
  if new.jenis = 'penarikan' and tmax is not null and new.tanggal < tmax then
    raise exception 'Penarikan harus menjadi kunjungan paling akhir' using errcode = '23514';
  end if;
  if new.jenis <> 'penerjunan' and exists (
       select 1 from public.kunjungan
        where siswa_id = new.siswa_id and jenis = 'penerjunan' and id is distinct from new.id and tanggal > new.tanggal) then
    raise exception 'Tanggal kunjungan tidak boleh sebelum penerjunan' using errcode = '23514';
  end if;
  if new.jenis <> 'penarikan' and exists (
       select 1 from public.kunjungan
        where siswa_id = new.siswa_id and jenis = 'penarikan' and id is distinct from new.id and tanggal < new.tanggal) then
    raise exception 'Tanggal kunjungan tidak boleh setelah penarikan' using errcode = '23514';
  end if;
  return new;
end $$;

drop trigger if exists jaga_kuota_kunjungan on public.kunjungan;
create trigger jaga_kuota_kunjungan before insert or update on public.kunjungan
  for each row execute function public.jaga_kuota_kunjungan();
