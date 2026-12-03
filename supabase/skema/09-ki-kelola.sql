-- =====================================================================
-- 09-ki-kelola.sql  --  Kelola akun: betulkan nama, pindah kelas, nonaktifkan
--
-- Isi   : ki_akun_nonaktif, fungsi ki_akun_ubah / ki_akun_aktifkan, dan
--         ki_peserta_aktif / ki_daftar_peserta versi baru (tanpa akun nonaktif).
-- Urutan: JALANKAN SETELAH 01-inti.sql .. 08-ki-info.sql.
--         Bila 05-ki.sql dijalankan ulang, jalankan juga berkas ini lagi.
-- Aman dijalankan berulang di Supabase SQL Editor (sebagai postgres).
-- =====================================================================

-- Ada baris = akun dinonaktifkan. Datanya tidak dihapus.
create table if not exists public.ki_akun_nonaktif (
  akun_id uuid primary key references public.akun(id) on delete cascade,
  sejak   timestamptz not null default now()
);

alter table public.ki_akun_nonaktif enable row level security;
revoke all on table public.ki_akun_nonaktif from anon, authenticated;
grant select on public.ki_akun_nonaktif to authenticated;

drop policy if exists ki_nonaktif_admin_baca on public.ki_akun_nonaktif;
create policy ki_nonaktif_admin_baca on public.ki_akun_nonaktif
  for select to authenticated
  using (public.app_peran() = 'admin');

-- Admin membetulkan nama (siswa atau guru) dan memindahkan siswa ke kelas KI lain.
-- p_kelas null berarti kelas tidak diubah. Satu transaksi.
create or replace function public.ki_akun_ubah(p_akun uuid, p_nama text, p_kelas uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_peran   text;
  v_nama    text := btrim(coalesce(p_nama, ''));
  v_murid   uuid;
  v_tahun   uuid;
  v_jurusan text;
  v_lama    uuid;
begin
  if public.app_peran() is distinct from 'admin' then
    raise exception 'Hanya admin yang boleh mengelola akun' using errcode = '42501';
  end if;
  select a.peran into v_peran from public.akun a where a.id = p_akun;
  if v_peran is null or v_peran not in ('siswa', 'guru') then
    raise exception 'Akun siswa atau guru tidak ditemukan' using errcode = '23503';
  end if;
  if char_length(v_nama) not between 1 and 120 then
    raise exception 'Nama wajib diisi, paling panjang 120 karakter' using errcode = '23514';
  end if;

  update public.akun set nama = v_nama where id = p_akun;
  select m.id into v_murid from public.murid m where m.akun_id = p_akun;
  if v_murid is not null then
    update public.murid set nama = v_nama where id = v_murid;
  end if;

  if p_kelas is null then
    return;
  end if;
  if v_peran <> 'siswa' or v_murid is null then
    raise exception 'Hanya siswa yang punya kelas' using errcode = '23503';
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

  select kk.kelas_id into v_lama
    from public.keanggotaan_kelas kk
   where kk.murid_id = v_murid and kk.tahun_ajaran_id = v_tahun;
  if v_lama is null then
    insert into public.keanggotaan_kelas (murid_id, kelas_id, tahun_ajaran_id)
    values (v_murid, p_kelas, v_tahun);
  elsif v_lama <> p_kelas then
    update public.keanggotaan_kelas set kelas_id = p_kelas
     where murid_id = v_murid and tahun_ajaran_id = v_tahun;
  end if;
  update public.murid set jurusan = v_jurusan where id = v_murid;
end;
$$;

-- Menonaktifkan (p_aktif false) atau mengaktifkan lagi akun siswa. Akun nonaktif
-- tidak bisa masuk di layanan mana pun dan keluar dari daftar peserta KI.
create or replace function public.ki_akun_aktifkan(p_akun uuid, p_aktif boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.app_peran() is distinct from 'admin' then
    raise exception 'Hanya admin yang boleh mengelola akun' using errcode = '42501';
  end if;
  if p_aktif is null then
    raise exception 'Status akun wajib diisi' using errcode = '23514';
  end if;
  if not exists (select 1 from public.akun a where a.id = p_akun and a.peran = 'siswa') then
    raise exception 'Akun siswa tidak ditemukan' using errcode = '23503';
  end if;

  if p_aktif then
    delete from public.ki_akun_nonaktif where akun_id = p_akun;
    update auth.users set banned_until = null, updated_at = now() where id = p_akun;
  else
    insert into public.ki_akun_nonaktif (akun_id) values (p_akun)
    on conflict (akun_id) do nothing;
    update auth.users set banned_until = timestamptz '2999-01-01', updated_at = now() where id = p_akun;
    delete from auth.sessions where user_id = p_akun;
  end if;
end;
$$;

-- Sama dengan di 05-ki.sql, ditambah: akun nonaktif bukan peserta.
create or replace function public.ki_peserta_aktif(p_murid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.keanggotaan_kelas kk
      join public.tahun_ajaran ta on ta.id = kk.tahun_ajaran_id and ta.aktif
      join public.program_kelas pk on pk.kelas_id = kk.kelas_id and pk.aktif
      join public.program p on p.id = pk.program_id and p.kode = 'ki'
     where kk.murid_id = p_murid
  ) and not exists (
    select 1
      from public.murid m
      join public.ki_akun_nonaktif n on n.akun_id = m.akun_id
     where m.id = p_murid
  );
$$;

-- Sama dengan di 05-ki.sql, ditambah: akun nonaktif tidak didaftar.
create or replace function public.ki_daftar_peserta()
returns table (
  murid_id uuid, nis text, nama text, kelas_id uuid, kelas text, lengkap boolean,
  no_wa text, ukuran_kaos text, riwayat_penyakit text, alergi_makanan text, obat_khusus text,
  nama_ortu text, wa_ortu text, diperbarui_pada timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select m.id, m.nis, m.nama, k.id, k.nama, (d.murid_id is not null),
         d.no_wa, d.ukuran_kaos, d.riwayat_penyakit, d.alergi_makanan, d.obat_khusus,
         d.nama_ortu, d.wa_ortu, d.diperbarui_pada
    from public.keanggotaan_kelas kk
    join public.tahun_ajaran ta on ta.id = kk.tahun_ajaran_id and ta.aktif
    join public.kelas k on k.id = kk.kelas_id
    join public.program_kelas pk on pk.kelas_id = k.id and pk.aktif
    join public.program p on p.id = pk.program_id and p.kode = 'ki'
    join public.murid m on m.id = kk.murid_id
    left join public.ki_data_diri d on d.murid_id = m.id
   where (public.app_peran() = 'admin'
          or (public.app_peran() = 'guru' and k.wali_id = auth.uid()))
     and not exists (select 1 from public.ki_akun_nonaktif n where n.akun_id = m.akun_id)
   order by k.nama, m.nama;
$$;

revoke all on function public.ki_akun_ubah(uuid, text, uuid) from public, anon;
revoke all on function public.ki_akun_aktifkan(uuid, boolean) from public, anon;
revoke all on function public.ki_peserta_aktif(uuid) from public, anon;
revoke all on function public.ki_daftar_peserta() from public, anon;
grant execute on function public.ki_akun_ubah(uuid, text, uuid) to authenticated;
grant execute on function public.ki_akun_aktifkan(uuid, boolean) to authenticated;
grant execute on function public.ki_peserta_aktif(uuid) to authenticated;
grant execute on function public.ki_daftar_peserta() to authenticated;
