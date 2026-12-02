-- ==========================================================================
-- Migrasi jadwal kunjungan: superadmin menetapkan rentang tanggal yang BOLEH dipakai untuk
-- penerjunan, penarikan, dan setiap monitoring (monitoring ke-1, ke-2, ... diatur satu per satu).
-- Kunjungan di luar rentang ditolak oleh database, siapa pun yang mencatatnya.
-- Rentang kosong = ikut masa PKL (pkl_periode.mulai sampai selesai).
-- Jalankan di Supabase -> SQL Editor, SETELAH migrasi-kuota-kunjungan.sql. Aman diulang.
-- ==========================================================================

alter table public.pkl_periode add column if not exists jadwal_penerjunan_mulai  date;
alter table public.pkl_periode add column if not exists jadwal_penerjunan_selesai date;
alter table public.pkl_periode add column if not exists jadwal_penarikan_mulai   date;
alter table public.pkl_periode add column if not exists jadwal_penarikan_selesai  date;

-- Penerjunan dan penarikan: satu rentang. Diisi lengkap (mulai dan selesai) atau dikosongkan, tidak terbalik.
alter table public.pkl_periode drop constraint if exists pkl_jadwal_ck;
alter table public.pkl_periode add constraint pkl_jadwal_ck check (
  ((jadwal_penerjunan_mulai is null) = (jadwal_penerjunan_selesai is null) and (jadwal_penerjunan_mulai is null or jadwal_penerjunan_selesai >= jadwal_penerjunan_mulai))
  and ((jadwal_penarikan_mulai is null) = (jadwal_penarikan_selesai is null) and (jadwal_penarikan_mulai is null or jadwal_penarikan_selesai >= jadwal_penarikan_mulai))
);

-- Monitoring: diatur SATU PER SATU. Baris urutan N = rentang tanggal untuk monitoring ke-N.
-- Monitoring tanpa baris jadwal mengikuti masa PKL.
create table if not exists public.pkl_jadwal_monitoring (
  urutan  smallint primary key check (urutan between 1 and 48),
  mulai   date not null,
  selesai date not null,
  check (selesai >= mulai)
);
revoke all on public.pkl_jadwal_monitoring from anon;
grant select, insert, update, delete on public.pkl_jadwal_monitoring to authenticated;
alter table public.pkl_jadwal_monitoring enable row level security;
drop policy if exists jadwal_monitoring_baca on public.pkl_jadwal_monitoring;
create policy jadwal_monitoring_baca on public.pkl_jadwal_monitoring for select to authenticated using (true);
drop policy if exists jadwal_monitoring_admin on public.pkl_jadwal_monitoring;
create policy jadwal_monitoring_admin on public.pkl_jadwal_monitoring for all to authenticated
  using (public.peran_saya() = 'admin') with check (public.peran_saya() = 'admin');

-- ---------- Pemicu kuota + jadwal ----------
create or replace function public.jaga_kuota_kunjungan()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  p public.pkl_periode%rowtype;
  n int; m int; pen int; tar int;
  tmin date; tmax date;
  wmulai date; wselesai date; label text; urut int;
begin
  select * into p from public.pkl_periode limit 1;
  if not found then return new; end if;

  if new.tanggal < p.mulai or new.tanggal > p.selesai then
    raise exception 'Tanggal kunjungan harus dalam masa PKL (% sampai %)',
      to_char(p.mulai, 'DD-MM-YYYY'), to_char(p.selesai, 'DD-MM-YYYY') using errcode = '23514';
  end if;

  -- jadwal per jenis: dicek untuk kunjungan baru atau bila tanggal/jenisnya diubah
  if tg_op = 'INSERT' or new.tanggal is distinct from old.tanggal or new.jenis is distinct from old.jenis then
    if new.jenis = 'penerjunan' then
      wmulai := p.jadwal_penerjunan_mulai; wselesai := p.jadwal_penerjunan_selesai; label := 'penerjunan';
    elsif new.jenis = 'penarikan' then
      wmulai := p.jadwal_penarikan_mulai; wselesai := p.jadwal_penarikan_selesai; label := 'penarikan';
    else
      -- monitoring ke-N menurut urutan tanggal (monitoring lain yang tanggalnya sama atau lebih awal + 1)
      select count(*) + 1 into urut from public.kunjungan
       where siswa_id = new.siswa_id and jenis = 'monitoring' and id is distinct from new.id and tanggal <= new.tanggal;
      select j.mulai, j.selesai into wmulai, wselesai from public.pkl_jadwal_monitoring j where j.urutan = urut;
      label := 'monitoring ke-' || urut;
    end if;
    if wmulai is not null and (new.tanggal < wmulai or new.tanggal > wselesai) then
      raise exception 'Jadwal % hanya boleh pada tanggal % sampai %', label,
        to_char(wmulai, 'DD-MM-YYYY'), to_char(wselesai, 'DD-MM-YYYY') using errcode = '23514';
    end if;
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
