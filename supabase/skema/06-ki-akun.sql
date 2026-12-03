-- =====================================================================
-- 06-ki-akun.sql  --  Catatan persetujuan data diri, dan tambah akun siswa KI
--
-- Isi   : ki_persetujuan, fungsi ki_setujui / ki_tambah_siswa, RLS.
-- Urutan: JALANKAN SETELAH 01-inti.sql .. 05-ki.sql.
-- Aman dijalankan berulang di Supabase SQL Editor (sebagai postgres).
-- =====================================================================

-- Persetujuan terakhir tiap murid. Hanya terisi lewat ki_setujui(), sehingga
-- waktunya memakai jam server dan tidak bisa ditulis atas nama orang lain.
create table if not exists public.ki_persetujuan (
  murid_id       uuid primary key references public.murid(id) on delete cascade,
  disetujui_pada timestamptz not null default now()
);

alter table public.ki_persetujuan enable row level security;
revoke all on table public.ki_persetujuan from anon, authenticated;
grant select, delete on public.ki_persetujuan to authenticated;

drop policy if exists ki_setuju_admin on public.ki_persetujuan;
create policy ki_setuju_admin on public.ki_persetujuan
  for all to authenticated
  using (public.app_peran() = 'admin')
  with check (public.app_peran() = 'admin');

drop policy if exists ki_setuju_siswa_baca on public.ki_persetujuan;
create policy ki_setuju_siswa_baca on public.ki_persetujuan
  for select to authenticated
  using (murid_id = public.app_murid_id());

drop policy if exists ki_setuju_wali_baca on public.ki_persetujuan;
create policy ki_setuju_wali_baca on public.ki_persetujuan
  for select to authenticated
  using (public.ki_wali_aktif(murid_id));

-- Siswa peserta KI mencatat persetujuannya sendiri.
create or replace function public.ki_setujui()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_murid uuid;
begin
  if public.app_peran() is distinct from 'siswa' then
    raise exception 'Hanya siswa yang menyetujui data dirinya' using errcode = '42501';
  end if;
  v_murid := public.app_murid_id();
  if v_murid is null or not public.ki_peserta_aktif(v_murid) then
    raise exception 'Anda bukan peserta Kunjungan Industri' using errcode = '42501';
  end if;
  insert into public.ki_persetujuan (murid_id, disetujui_pada)
  values (v_murid, now())
  on conflict (murid_id) do update set disetujui_pada = excluded.disetujui_pada;
end;
$$;

-- Admin menambah siswa KI sekaligus: akun masuk, data murid, dan anggota kelas.
-- Satu transaksi: bila satu langkah gagal, tidak ada yang tersimpan.
create or replace function public.ki_tambah_siswa(p_nama text, p_pengguna text, p_sandi text, p_kelas uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tahun   uuid;
  v_jurusan text;
  v_akun    uuid;
  v_murid   uuid;
begin
  if public.app_peran() is distinct from 'admin' then
    raise exception 'Hanya admin yang boleh menambah akun' using errcode = '42501';
  end if;
  select k.tahun_ajaran_id, k.jurusan into v_tahun, v_jurusan
    from public.kelas k
    join public.tahun_ajaran ta on ta.id = k.tahun_ajaran_id and ta.aktif
    join public.program_kelas pk on pk.kelas_id = k.id and pk.aktif
    join public.program p on p.id = pk.program_id and p.kode = 'ki'
   where k.id = p_kelas;
  if v_tahun is null then
    raise exception 'Kelas bukan peserta Kunjungan Industri tahun ajaran aktif' using errcode = '23514';
  end if;

  v_akun := public.app_akun_buat(p_pengguna, p_nama, 'siswa', p_sandi);
  insert into public.murid (nama, jurusan, akun_id)
  values (trim(p_nama), v_jurusan, v_akun)
  returning id into v_murid;
  insert into public.keanggotaan_kelas (murid_id, kelas_id, tahun_ajaran_id)
  values (v_murid, p_kelas, v_tahun);
  return v_murid;
end;
$$;

revoke all on function public.ki_setujui() from public, anon;
revoke all on function public.ki_tambah_siswa(text, text, text, uuid) from public, anon;
grant execute on function public.ki_setujui() to authenticated;
grant execute on function public.ki_tambah_siswa(text, text, text, uuid) to authenticated;
