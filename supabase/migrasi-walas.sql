-- ==========================================================================
-- Migrasi: wali kelas (walas) + pemantauan progres PKL. Jalankan sekali di
-- Supabase -> SQL Editor, SETELAH migrasi-kuota-kunjungan.sql (butuh kolom
-- kunjungan.jenis dan tabel pkl_periode). Aman diulang.
--
-- 1) walas_kelas: superadmin menetapkan pembimbing mana yang menjadi wali kelas
--    sebuah kelas (satu wali per kelas; satu pembimbing boleh wali beberapa kelas).
-- 2) progres_pkl(): progres murid HANYA berupa tiga tahap kunjungan —
--    penerjunan, monitoring, penarikan. Catatan, sikap, kehadiran, tindak lanjut,
--    kejadian, dan data kontrol TIDAK ikut dikembalikan.
--      * admin     : semua murid
--      * pembimbing: murid bimbingannya + murid di kelas yang ia walasi (hanya lihat)
--    Dijaga di sini (server), bukan hanya disembunyikan di halaman.
-- ==========================================================================

-- ---------- Tabel ----------
create table if not exists public.walas_kelas (
  kelas        text primary key check (char_length(kelas) between 1 and 60),
  wali_id      uuid not null references public.profil (id) on delete cascade,
  dibuat_pada  timestamptz not null default now()
);
create index if not exists walas_wali_idx on public.walas_kelas (wali_id);

-- Wali kelas harus akun berperan pembimbing.
create or replace function public.jaga_walas()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.profil where id = new.wali_id and peran = 'pembimbing') then
    raise exception 'Wali kelas harus akun berperan pembimbing' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists jaga_walas on public.walas_kelas;
create trigger jaga_walas before insert or update on public.walas_kelas
  for each row execute function public.jaga_walas();

-- ---------- Hak akses dasar + RLS ----------
revoke all on public.walas_kelas from anon, authenticated;
grant select, insert, update, delete on public.walas_kelas to authenticated;
alter table public.walas_kelas enable row level security;

-- Admin mengelola semua; wali kelas hanya membaca penetapannya sendiri.
drop policy if exists walas_baca on public.walas_kelas;
create policy walas_baca on public.walas_kelas for select to authenticated
  using (public.peran_saya() = 'admin' or wali_id = auth.uid());
drop policy if exists walas_admin_tulis on public.walas_kelas;
create policy walas_admin_tulis on public.walas_kelas for all to authenticated
  using (public.peran_saya() = 'admin') with check (public.peran_saya() = 'admin');

-- Riwayat perubahan (bila migrasi-audit.sql sudah dijalankan).
do $$
begin
  if to_regclass('public.audit_log') is not null then
    execute 'drop trigger if exists audit_walas on public.walas_kelas';
    execute 'create trigger audit_walas after insert or update or delete on public.walas_kelas
             for each row execute function public.catat_audit()';
  end if;
end $$;

-- ---------- Pencocokan nama kelas ----------
-- Nama kelas pada data murid sering berbeda tipis (spasi ganda/di ujung, huruf besar-kecil).
-- Penetapan wali kelas dan murid dicocokkan setelah dinormalkan, bukan persis sama.
create or replace function public.norm_kelas(k text)
returns text language sql immutable as $$
  select regexp_replace(lower(btrim(coalesce(k, ''))), '\s+', ' ', 'g')
$$;
grant execute on function public.norm_kelas(text) to authenticated;

-- ---------- Progres PKL ----------
create or replace function public.progres_pkl()
returns table (
  id uuid, nama text, kelas text, prodi text,
  pembimbing_id uuid, pembimbing_nama text, tempat_nama text,
  hubungan text,
  penerjunan_tgl date, monitoring_jumlah int, monitoring_terakhir date, monitoring_maks int,
  penarikan_tgl date
)
language sql stable security definer set search_path = public as $$
  select s.id, s.nama, s.kelas, s.prodi,
         s.pembimbing_id, p.nama, t.nama,
         case
           when public.peran_saya() = 'admin' then 'semua'
           when s.pembimbing_id = auth.uid() and coalesce(wk.wali, false) then 'bimbingan+walas'
           when s.pembimbing_id = auth.uid() then 'bimbingan'
           else 'walas'
         end,
         kj.penerjunan_tgl, coalesce(kj.monitoring_jumlah, 0)::int, kj.monitoring_terakhir,
         coalesce((select greatest(pp.maks_kunjungan - 2, 0) from public.pkl_periode pp limit 1), 8)::int,
         kj.penarikan_tgl
  from public.siswa s
  left join public.profil p on p.id = s.pembimbing_id
  left join public.tempat_pkl t on t.id = s.tempat_id
  left join lateral (
    select true as wali
    from public.walas_kelas w
    where w.wali_id = auth.uid()
      and public.norm_kelas(s.kelas) <> ''
      and public.norm_kelas(w.kelas) = public.norm_kelas(s.kelas)
    limit 1
  ) wk on true
  left join lateral (
    select min(k.tanggal) filter (where k.jenis = 'penerjunan') as penerjunan_tgl,
           count(*) filter (where k.jenis = 'monitoring')       as monitoring_jumlah,
           max(k.tanggal) filter (where k.jenis = 'monitoring') as monitoring_terakhir,
           max(k.tanggal) filter (where k.jenis = 'penarikan')  as penarikan_tgl
    from public.kunjungan k
    where k.siswa_id = s.id
  ) kj on true
  where public.peran_saya() = 'admin'
     or (public.peran_saya() = 'pembimbing' and (s.pembimbing_id = auth.uid() or coalesce(wk.wali, false)))
  order by s.kelas, s.nama
$$;

revoke all on function public.progres_pkl() from public, anon;
grant execute on function public.progres_pkl() to authenticated;
