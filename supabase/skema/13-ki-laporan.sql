-- =====================================================================
-- 13-ki-laporan.sql  --  Tempat kunjungan per jurusan dan laporan KI siswa
--
-- Isi   : ki_tempat (2 tempat per jurusan), ki_info.batas_laporan, ki_laporan,
--         fungsi ki_laporan_lihat / simpan / periksa / daftar, dan bucket
--         Storage privat ki-laporan untuk foto.
-- Urutan: JALANKAN SETELAH 01-inti.sql .. 10-ki-akses.sql.
-- Aman dijalankan berulang di Supabase SQL Editor (sebagai postgres).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tempat kunjungan: ditulis admin, dibaca semua pengguna masuk
-- ---------------------------------------------------------------------

create table if not exists public.ki_tempat (
  tahun_ajaran_id uuid not null references public.tahun_ajaran(id) on delete cascade,
  jurusan         text not null check (length(jurusan) between 1 and 100),
  urutan          smallint not null check (urutan in (1, 2)),
  nama            text not null default '' check (length(nama) <= 150),
  alamat          text not null default '' check (length(alamat) <= 300),
  bidang          text not null default '' check (length(bidang) <= 200),
  tanggal         date,
  primary key (tahun_ajaran_id, jurusan, urutan)
);

alter table public.ki_tempat enable row level security;
revoke all on table public.ki_tempat from anon, authenticated;
grant select, insert, update, delete on public.ki_tempat to authenticated;

drop policy if exists ki_tempat_baca on public.ki_tempat;
create policy ki_tempat_baca on public.ki_tempat
  for select to authenticated using (public.app_peran() is not null);

drop policy if exists ki_tempat_admin on public.ki_tempat;
create policy ki_tempat_admin on public.ki_tempat
  for all to authenticated
  using (public.app_peran() = 'admin')
  with check (public.app_peran() = 'admin');

alter table public.ki_info add column if not exists batas_laporan date;

-- ---------------------------------------------------------------------
-- Laporan: hanya bisa dibaca dan ditulis lewat fungsi di bawah
-- ---------------------------------------------------------------------

create table if not exists public.ki_laporan (
  murid_id        uuid not null references public.murid(id) on delete cascade,
  tahun_ajaran_id uuid not null references public.tahun_ajaran(id) on delete cascade,
  profil_1        text not null default '' check (length(profil_1) <= 4000),
  kegiatan_1      text not null default '' check (length(kegiatan_1) <= 4000),
  pelajaran_1     text not null default '' check (length(pelajaran_1) <= 4000),
  profil_2        text not null default '' check (length(profil_2) <= 4000),
  kegiatan_2      text not null default '' check (length(kegiatan_2) <= 4000),
  pelajaran_2     text not null default '' check (length(pelajaran_2) <= 4000),
  kesimpulan      text not null default '' check (length(kesimpulan) <= 4000),
  saran           text not null default '' check (length(saran) <= 4000),
  status          text not null default 'draf' check (status in ('draf', 'terkirim', 'perbaikan', 'diterima')),
  catatan         text not null default '' check (length(catatan) <= 1000),
  dikirim_pada    timestamptz,
  diperiksa_pada  timestamptz,
  diperiksa_oleh  uuid references public.akun(id) on delete set null,
  diperbarui_pada timestamptz not null default now(),
  primary key (murid_id, tahun_ajaran_id)
);

alter table public.ki_laporan enable row level security;
revoke all on table public.ki_laporan from anon, authenticated;

-- Laporan tahun ajaran aktif seorang murid beserta identitas dan tempatnya.
-- Tanpa p_murid: milik siswa yang masuk. null bila bukan peserta atau tidak berhak.
create or replace function public.ki_laporan_lihat(p_murid uuid default null)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'murid_id', m.id, 'nama', m.nama, 'nis', m.nis, 'kelas', k.nama, 'jurusan', k.jurusan,
    'tahun_ajaran_id', ta.id, 'tahun_ajaran', ta.nama,
    'batas', (select i.batas_laporan from public.ki_info i where i.tahun_ajaran_id = ta.id),
    'tempat', coalesce((
      select jsonb_agg(jsonb_build_object('urutan', t.urutan, 'nama', t.nama, 'alamat', t.alamat,
                                          'bidang', t.bidang, 'tanggal', t.tanggal) order by t.urutan)
        from public.ki_tempat t where t.tahun_ajaran_id = ta.id and t.jurusan = k.jurusan), '[]'::jsonb),
    'laporan', (select to_jsonb(l) - 'diperiksa_oleh' from public.ki_laporan l
                 where l.murid_id = m.id and l.tahun_ajaran_id = ta.id))
    from public.murid m
    join public.keanggotaan_kelas kk on kk.murid_id = m.id
    join public.tahun_ajaran ta on ta.id = kk.tahun_ajaran_id and ta.aktif
    join public.kelas k on k.id = kk.kelas_id
   where m.id = coalesce(p_murid, public.app_murid_id())
     and public.ki_peserta_aktif(m.id)
     and (m.id = public.app_murid_id() or public.ki_wali_aktif(m.id) or public.app_peran() = 'admin');
$$;

-- Siswa menyimpan laporannya sendiri; p_kirim = true sekaligus mengirim ke wali kelas.
create or replace function public.ki_laporan_simpan(p_isi jsonb, p_kirim boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_murid uuid := public.app_murid_id();
  v_tahun uuid;
  v_jurusan text;
  v_status text;
  r public.ki_laporan;
begin
  if v_murid is null or not public.ki_peserta_aktif(v_murid) then
    raise exception 'Hanya siswa peserta KI' using errcode = '42501';
  end if;
  select kk.tahun_ajaran_id, k.jurusan into v_tahun, v_jurusan
    from public.keanggotaan_kelas kk
    join public.tahun_ajaran ta on ta.id = kk.tahun_ajaran_id and ta.aktif
    join public.kelas k on k.id = kk.kelas_id
   where kk.murid_id = v_murid;

  insert into public.ki_laporan (murid_id, tahun_ajaran_id) values (v_murid, v_tahun)
  on conflict do nothing;
  select l.status into v_status from public.ki_laporan l
   where l.murid_id = v_murid and l.tahun_ajaran_id = v_tahun for update;
  if v_status not in ('draf', 'perbaikan') then
    raise exception 'Laporan sudah dikirim' using errcode = '55000';
  end if;

  update public.ki_laporan l set
    profil_1    = btrim(coalesce(p_isi ->> 'profil_1', '')),
    kegiatan_1  = btrim(coalesce(p_isi ->> 'kegiatan_1', '')),
    pelajaran_1 = btrim(coalesce(p_isi ->> 'pelajaran_1', '')),
    profil_2    = btrim(coalesce(p_isi ->> 'profil_2', '')),
    kegiatan_2  = btrim(coalesce(p_isi ->> 'kegiatan_2', '')),
    pelajaran_2 = btrim(coalesce(p_isi ->> 'pelajaran_2', '')),
    kesimpulan  = btrim(coalesce(p_isi ->> 'kesimpulan', '')),
    saran       = btrim(coalesce(p_isi ->> 'saran', '')),
    status          = case when p_kirim then 'terkirim' else l.status end,
    dikirim_pada    = case when p_kirim then now() else l.dikirim_pada end,
    diperbarui_pada = now()
   where l.murid_id = v_murid and l.tahun_ajaran_id = v_tahun
  returning * into r;

  if p_kirim then
    if '' in (r.profil_1, r.kegiatan_1, r.pelajaran_1, r.profil_2, r.kegiatan_2, r.pelajaran_2, r.kesimpulan, r.saran) then
      raise exception 'Laporan belum lengkap' using errcode = '23514';
    end if;
    if (select count(*) from public.ki_tempat t
         where t.tahun_ajaran_id = v_tahun and t.jurusan = v_jurusan and btrim(t.nama) <> '') < 2 then
      raise exception 'Tempat kunjungan belum diatur' using errcode = '23514';
    end if;
  end if;
end;
$$;

-- Wali kelas menerima laporan atau memintanya diperbaiki (wajib bercatatan).
create or replace function public.ki_laporan_periksa(p_murid uuid, p_status text, p_catatan text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not coalesce(public.ki_wali_aktif(p_murid), false) then
    raise exception 'Hanya wali kelas siswa ini' using errcode = '42501';
  end if;
  if p_status is null or p_status not in ('diterima', 'perbaikan')
     or (p_status = 'perbaikan' and btrim(coalesce(p_catatan, '')) = '') then
    raise exception 'Status atau catatan tidak sah' using errcode = '23514';
  end if;
  update public.ki_laporan l
     set status = p_status, catatan = btrim(coalesce(p_catatan, '')),
         diperiksa_pada = now(), diperiksa_oleh = auth.uid()
    from public.tahun_ajaran ta
   where l.murid_id = p_murid and ta.id = l.tahun_ajaran_id and ta.aktif
     and l.status in ('terkirim', 'diterima');
  if not found then
    raise exception 'Laporan belum dikirim' using errcode = '55000';
  end if;
end;
$$;

-- Status laporan peserta. Siapa melihat siapa mengikuti ki_daftar_peserta().
create or replace function public.ki_laporan_daftar()
returns table (
  murid_id uuid, nis text, nama text, kelas text, jurusan text, status text,
  dikirim_pada timestamptz, terlambat boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select p.murid_id, p.nis, p.nama, p.kelas, k.jurusan, coalesce(l.status, 'belum'), l.dikirim_pada,
         coalesce((l.dikirim_pada at time zone 'Asia/Jakarta')::date > i.batas_laporan, false)
    from public.ki_daftar_peserta() p
    join public.kelas k on k.id = p.kelas_id
    left join public.ki_laporan l on l.murid_id = p.murid_id and l.tahun_ajaran_id = k.tahun_ajaran_id
    left join public.ki_info i on i.tahun_ajaran_id = k.tahun_ajaran_id
   order by p.kelas, p.nama;
$$;

-- ---------------------------------------------------------------------
-- Foto: bucket privat ki-laporan, berkas <murid>/<tahun ajaran>/<1|2>/<nama>.jpg
-- ---------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ki-laporan', 'ki-laporan', false, 1048576, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg'];

-- Folder milik siswa ini, pada tahun aktif, dan laporannya belum dikirim.
create or replace function public.ki_foto_milik(p_nama text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.murid m
      join public.keanggotaan_kelas kk on kk.murid_id = m.id
      join public.tahun_ajaran ta on ta.id = kk.tahun_ajaran_id and ta.aktif
     where m.id = public.app_murid_id()
       and public.ki_peserta_aktif(m.id)
       and split_part(p_nama, '/', 1) = m.id::text
       and split_part(p_nama, '/', 2) = ta.id::text
       and split_part(p_nama, '/', 3) in ('1', '2')
       and not exists (select 1 from public.ki_laporan l
                        where l.murid_id = m.id and l.tahun_ajaran_id = ta.id
                          and l.status in ('terkirim', 'diterima'))
  );
$$;

-- Paling banyak 3 foto per tempat.
create or replace function public.ki_foto_muat(p_nama text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.ki_foto_milik(p_nama) and (
    select count(*) from storage.objects o
     where o.bucket_id = 'ki-laporan'
       and o.name like split_part(p_nama, '/', 1) || '/' || split_part(p_nama, '/', 2) || '/' || split_part(p_nama, '/', 3) || '/%'
  ) < 3;
$$;

-- app_punya_admin: permintaan berkas tidak membawa penanda panel (lihat 10-ki-akses.sql).
create or replace function public.ki_foto_baca(p_nama text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.app_punya_admin() or exists (
    select 1 from public.murid m
     where m.id::text = split_part(p_nama, '/', 1)
       and ((m.id = public.app_murid_id() and public.ki_peserta_aktif(m.id)) or public.ki_wali_aktif(m.id))
  );
$$;

drop policy if exists ki_laporan_foto_baca on storage.objects;
create policy ki_laporan_foto_baca on storage.objects
  for select to authenticated
  using (bucket_id = 'ki-laporan' and public.ki_foto_baca(name));

drop policy if exists ki_laporan_foto_tulis on storage.objects;
create policy ki_laporan_foto_tulis on storage.objects
  for insert to authenticated
  with check (bucket_id = 'ki-laporan' and public.ki_foto_muat(name));

drop policy if exists ki_laporan_foto_hapus on storage.objects;
create policy ki_laporan_foto_hapus on storage.objects
  for delete to authenticated
  using (bucket_id = 'ki-laporan' and public.ki_foto_milik(name));

revoke all on function public.ki_laporan_lihat(uuid) from public, anon;
revoke all on function public.ki_laporan_simpan(jsonb, boolean) from public, anon;
revoke all on function public.ki_laporan_periksa(uuid, text, text) from public, anon;
revoke all on function public.ki_laporan_daftar() from public, anon;
revoke all on function public.ki_foto_milik(text) from public, anon;
revoke all on function public.ki_foto_muat(text) from public, anon;
revoke all on function public.ki_foto_baca(text) from public, anon;
grant execute on function public.ki_laporan_lihat(uuid) to authenticated;
grant execute on function public.ki_laporan_simpan(jsonb, boolean) to authenticated;
grant execute on function public.ki_laporan_periksa(uuid, text, text) to authenticated;
grant execute on function public.ki_laporan_daftar() to authenticated;
grant execute on function public.ki_foto_milik(text) to authenticated;
grant execute on function public.ki_foto_muat(text) to authenticated;
grant execute on function public.ki_foto_baca(text) to authenticated;

notify pgrst, 'reload schema';
