-- =====================================================================
-- 03-pkl.sql  --  Skema terpadu kelas X-XII: PKL (tempat, penempatan,
--                 kunjungan, jadwal, kejadian, laporan) dan bukti kunjungan
--
-- Isi   : pkl_tempat, pkl_tempat_tautan, pkl_penempatan, pkl_kunjungan,
--         pkl_jadwal, pkl_kejadian, pkl_laporan, pkl_catatan,
--         pemicu pkl_jaga_* (termasuk aturan kuota kunjungan per kelas),
--         fungsi bantu pkl_penempatan_terbaca / pkl_penempatan_dibimbing /
--         pkl_murid_dibimbing, RLS, hak akses, dan bucket Storage pkl-bukti.
-- Urutan: JALANKAN SETELAH 02-program.sql (sebelum 04-fungsi).
-- Aman dijalankan berulang di Supabase SQL Editor (sebagai postgres).
-- Hidup berdampingan dengan skema lama (supabase/schema.sql dan migrasi/):
-- semua nama di sini baru dan tidak menyentuh tabel/fungsi lama.
-- Periode dan batas kunjungan dibaca dari program_kelas (program 'pkl').
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tabel
-- ---------------------------------------------------------------------

create table if not exists public.pkl_tempat (
  id                 uuid primary key default gen_random_uuid(),
  nama               text not null unique,
  alamat             text,
  kontak             text,
  pendamping         text,
  jabatan_pendamping text,
  email              text,
  bidang_usaha       text,
  jam_kerja          text,
  constraint pkl_tempat_teks_ck check (
    coalesce(char_length(alamat), 0) <= 500 and coalesce(char_length(kontak), 0) <= 120
    and coalesce(char_length(pendamping), 0) <= 200 and coalesce(char_length(jabatan_pendamping), 0) <= 100
    and coalesce(char_length(email), 0) <= 150 and coalesce(char_length(bidang_usaha), 0) <= 200
    and coalesce(char_length(jam_kerja), 0) <= 100
  )
);

create table if not exists public.pkl_tempat_tautan (
  id           uuid primary key default gen_random_uuid(),
  tempat_id    uuid not null references public.pkl_tempat(id) on delete cascade,
  token        text not null unique,
  dibuat_oleh  uuid references public.akun(id) on delete set null,
  dibuat_pada  timestamptz not null default now(),
  kedaluwarsa  timestamptz not null,
  dicabut      boolean not null default false,
  dipakai_pada timestamptz
);

create table if not exists public.pkl_penempatan (
  id                uuid primary key default gen_random_uuid(),
  murid_id          uuid not null,
  kelas_id          uuid not null,
  guru_id           uuid not null references public.akun(id) on delete restrict,
  tempat_id         uuid references public.pkl_tempat(id) on delete set null,
  mulai             date,
  selesai           date,
  buku_jurnal       text check (buku_jurnal is null or buku_jurnal in ('Sudah', 'Belum')),
  tgl_ambil_jurnal  date,
  status_pkl        text check (status_pkl is null or status_pkl in (
    'Sudah mulai PKL', 'Belum mulai - belum tuntas', 'Menyusul - pembinaan', 'Menunggu tempat baru',
    'Kegiatan pengganti', 'Pindah tempat', 'Mengundurkan diri')),
  tgl_mulai_pkl     date,
  penyerahan_resmi  text check (penyerahan_resmi is null or penyerahan_resmi in ('Sudah', 'Belum')),
  tgl_penyerahan    date,
  mou               text check (mou is null or mou in (
    'Sudah TTD dan kembali', 'Draf ditinggal di DUDI', 'Belum', 'Ikut MoU teman satu tempat')),
  ba                text check (ba is null or ba in ('Sudah', 'Belum')),
  bpjs              text check (bpjs is null or bpjs in (
    'Terdaftar', 'Terdaftar (kode susulan)', 'Belum - proses Dukcapil', 'Belum terdaftar')),
  kendala           text,
  tindak_lanjut     text,
  diperbarui_pada   timestamptz not null default now(),
  diperbarui_oleh   uuid,
  unique (murid_id, kelas_id),
  check (mulai is null or selesai is null or selesai >= mulai),
  constraint pkl_penempatan_teks_ck check (
    coalesce(char_length(kendala), 0) <= 2000 and coalesce(char_length(tindak_lanjut), 0) <= 2000),
  foreign key (murid_id, kelas_id) references public.keanggotaan_kelas(murid_id, kelas_id) on delete restrict on update cascade
);

create table if not exists public.pkl_kunjungan (
  id            uuid primary key default gen_random_uuid(),
  penempatan_id uuid not null references public.pkl_penempatan(id) on delete cascade,
  guru_id       uuid not null references public.akun(id) on delete restrict,
  tanggal       date not null,
  jenis         text not null default 'monitoring' check (jenis in ('penerjunan', 'monitoring', 'penarikan')),
  kehadiran     text not null check (kehadiran in ('hadir', 'izin', 'sakit', 'alpha')),
  sikap         smallint not null check (sikap between 1 and 4),
  kesesuaian    smallint not null check (kesesuaian between 1 and 4),
  catatan       text not null default '' check (char_length(catatan) <= 4000),
  tindak_lanjut text not null default '' check (char_length(tindak_lanjut) <= 2000),
  bukti_path    text check (char_length(bukti_path) <= 300),
  dibuat_pada   timestamptz not null default now(),
  diubah_pada   timestamptz not null default now()
);

create table if not exists public.pkl_jadwal (
  kelas_id uuid not null references public.kelas(id) on delete cascade,
  urutan   smallint not null check (urutan between 1 and 48),
  mulai    date not null,
  selesai  date not null,
  primary key (kelas_id, urutan),
  check (selesai >= mulai)
);

create table if not exists public.pkl_kejadian (
  id                uuid primary key default gen_random_uuid(),
  tanggal           date not null,
  penempatan_id     uuid not null references public.pkl_penempatan(id) on delete cascade,
  guru_id           uuid not null references public.akun(id) on delete restrict,
  kejadian          text not null check (char_length(kejadian) between 1 and 4000),
  tindakan          text not null default '' check (char_length(tindakan) <= 4000),
  butuh_bantuan     boolean not null default false,
  status            text not null default 'Proses' check (status in ('Proses', 'Selesai')),
  tanggapan_panitia text not null default '' check (char_length(tanggapan_panitia) <= 4000),
  dibuat_pada       timestamptz not null default now(),
  diubah_pada       timestamptz not null default now()
);

create table if not exists public.pkl_laporan (
  id              uuid primary key default gen_random_uuid(),
  murid_id        uuid not null unique references public.murid(id) on delete cascade,
  isi             jsonb not null default '{}'::jsonb check (octet_length(isi::text) < 2097152),
  status          text not null default 'draf' check (status in ('draf', 'dikirim', 'perlu_revisi', 'disetujui')),
  file_path       text,
  dikirim_pada    timestamptz,
  diperbarui_pada timestamptz not null default now()
);

create table if not exists public.pkl_catatan (
  id          uuid primary key default gen_random_uuid(),
  laporan_id  uuid not null references public.pkl_laporan(id) on delete cascade,
  guru_id     uuid not null references public.akun(id) on delete cascade,
  isi         text not null check (char_length(isi) between 1 and 4000),
  dibuat_pada timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Indeks
-- ---------------------------------------------------------------------

create index if not exists pkl_tempat_tautan_tempat_idx on public.pkl_tempat_tautan (tempat_id, dibuat_pada desc);
create index if not exists pkl_penempatan_guru_idx on public.pkl_penempatan (guru_id);
create index if not exists pkl_penempatan_tempat_idx on public.pkl_penempatan (tempat_id);
create index if not exists pkl_penempatan_kelas_idx on public.pkl_penempatan (kelas_id);
create index if not exists pkl_kunjungan_penempatan_idx on public.pkl_kunjungan (penempatan_id, tanggal desc);
create index if not exists pkl_kunjungan_guru_idx on public.pkl_kunjungan (guru_id);
create index if not exists pkl_kejadian_penempatan_idx on public.pkl_kejadian (penempatan_id, tanggal desc);
create index if not exists pkl_kejadian_guru_idx on public.pkl_kejadian (guru_id);
create index if not exists pkl_catatan_laporan_idx on public.pkl_catatan (laporan_id);
create index if not exists pkl_catatan_guru_idx on public.pkl_catatan (guru_id);

-- ---------------------------------------------------------------------
-- Fungsi bantu (security definer agar tidak terkena RLS sendiri)
-- ---------------------------------------------------------------------

-- Penempatan boleh dibaca: admin, guru pembimbing, wali kelas, atau murid itu sendiri.
create or replace function public.pkl_penempatan_terbaca(p_penempatan uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.pkl_penempatan x
    where x.id = p_penempatan
      and (
        public.app_peran() = 'admin'
        or x.guru_id = auth.uid()
        or public.app_wali(x.kelas_id)
        or x.murid_id = public.app_murid_id()
      )
  );
$$;

-- Pemanggil adalah guru pembimbing penempatan ini.
create or replace function public.pkl_penempatan_dibimbing(p_penempatan uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.pkl_penempatan x
    where x.id = p_penempatan
      and x.guru_id = auth.uid()
      and public.app_peran() = 'guru'
  );
$$;

-- Pemanggil adalah guru pembimbing dari penempatan PKL murid ini.
create or replace function public.pkl_murid_dibimbing(p_murid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.pkl_penempatan x
    where x.murid_id = p_murid
      and x.guru_id = auth.uid()
      and public.app_peran() = 'guru'
  );
$$;

-- ---------------------------------------------------------------------
-- Pemicu
-- ---------------------------------------------------------------------

-- Penempatan: pembimbing harus guru; kelas harus menjalankan PKL; kolom
-- identitas, tempat, dan BPJS hanya panitia (admin); isi diperbarui_pada/oleh.
create or replace function public.pkl_jaga_penempatan()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' or new.guru_id is distinct from old.guru_id then
    if not exists (select 1 from public.akun a where a.id = new.guru_id and a.peran = 'guru') then
      raise exception 'Pembimbing PKL harus akun berperan guru' using errcode = '23514';
    end if;
  end if;

  if tg_op = 'INSERT' or new.kelas_id is distinct from old.kelas_id then
    if not exists (
      select 1
      from public.program_kelas pk
      join public.program p on p.id = pk.program_id
      where p.kode = 'pkl' and pk.kelas_id = new.kelas_id and pk.aktif
    ) then
      raise exception 'Kelas ini tidak menjalankan PKL' using errcode = '23514';
    end if;
  end if;

  if tg_op = 'UPDATE' and auth.uid() is not null and public.app_peran() is distinct from 'admin' then
    if new.murid_id is distinct from old.murid_id
       or new.kelas_id is distinct from old.kelas_id
       or new.guru_id is distinct from old.guru_id
       or new.tempat_id is distinct from old.tempat_id
       or new.bpjs is distinct from old.bpjs then
      raise exception 'Kolom ini hanya dapat diubah panitia' using errcode = '42501';
    end if;
  end if;

  new.diperbarui_pada := now();
  new.diperbarui_oleh := auth.uid();
  return new;
end;
$$;

-- Kunjungan: tanggal tidak di masa depan; penempatan dan guru tidak bisa diganti.
create or replace function public.pkl_jaga_kunjungan()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.tanggal > (now() at time zone 'Asia/Jakarta')::date then
    raise exception 'Tanggal kunjungan tidak boleh di masa depan' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' then
    if new.penempatan_id is distinct from old.penempatan_id or new.guru_id is distinct from old.guru_id then
      raise exception 'Penempatan dan pembimbing kunjungan tidak boleh diubah' using errcode = '42501';
    end if;
    new.dibuat_pada := old.dibuat_pada;
    new.diubah_pada := now();
  end if;
  return new;
end;
$$;

-- Kuota dan jadwal kunjungan per kelas (aturan lama dipindah apa adanya;
-- periode, maks_kunjungan, dan jadwal penerjunan/penarikan dibaca dari
-- program_kelas program 'pkl', jadwal monitoring dari pkl_jadwal).
create or replace function public.pkl_jaga_kuota()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_kelas   uuid;
  v_mulai   date;
  v_selesai date;
  v_atur    jsonb;
  v_maks    int;
  n int; m int; pen int; tar int;
  tmin date; tmax date;
  wmulai date; wselesai date; v_label text; urut int;
begin
  select x.kelas_id into v_kelas from public.pkl_penempatan x where x.id = new.penempatan_id;

  select pk.mulai, pk.selesai, pk.pengaturan
    into v_mulai, v_selesai, v_atur
    from public.program_kelas pk
    join public.program p on p.id = pk.program_id
   where p.kode = 'pkl' and pk.kelas_id = v_kelas and pk.aktif;
  if not found then
    raise exception 'Kelas ini tidak menjalankan PKL' using errcode = '23514';
  end if;

  v_maks := coalesce(nullif(v_atur ->> 'maks_kunjungan', '')::int, 10);

  if (v_mulai is not null and new.tanggal < v_mulai) or (v_selesai is not null and new.tanggal > v_selesai) then
    raise exception 'Tanggal kunjungan harus dalam masa PKL (% sampai %)',
      coalesce(to_char(v_mulai, 'DD-MM-YYYY'), '-'), coalesce(to_char(v_selesai, 'DD-MM-YYYY'), '-')
      using errcode = '23514';
  end if;

  -- jadwal per jenis: dicek untuk kunjungan baru atau bila tanggal/jenisnya diubah
  if tg_op = 'INSERT' or new.tanggal is distinct from old.tanggal or new.jenis is distinct from old.jenis then
    if new.jenis = 'penerjunan' then
      wmulai := nullif(v_atur ->> 'jadwal_penerjunan_mulai', '')::date;
      wselesai := nullif(v_atur ->> 'jadwal_penerjunan_selesai', '')::date;
      v_label := 'penerjunan';
    elsif new.jenis = 'penarikan' then
      wmulai := nullif(v_atur ->> 'jadwal_penarikan_mulai', '')::date;
      wselesai := nullif(v_atur ->> 'jadwal_penarikan_selesai', '')::date;
      v_label := 'penarikan';
    else
      -- monitoring ke-N menurut urutan tanggal (monitoring lain yang tanggalnya sama atau lebih awal + 1)
      select count(*) + 1 into urut from public.pkl_kunjungan
       where penempatan_id = new.penempatan_id and jenis = 'monitoring' and id is distinct from new.id and tanggal <= new.tanggal;
      select j.mulai, j.selesai into wmulai, wselesai from public.pkl_jadwal j where j.kelas_id = v_kelas and j.urutan = urut;
      v_label := 'monitoring ke-' || urut;
    end if;
    if wmulai is not null and wselesai is not null and (new.tanggal < wmulai or new.tanggal > wselesai) then
      raise exception 'Jadwal % hanya boleh pada tanggal % sampai %', v_label,
        to_char(wmulai, 'DD-MM-YYYY'), to_char(wselesai, 'DD-MM-YYYY') using errcode = '23514';
    end if;
  end if;

  select count(*),
         count(*) filter (where jenis = 'monitoring'),
         count(*) filter (where jenis = 'penerjunan'),
         count(*) filter (where jenis = 'penarikan'),
         min(tanggal), max(tanggal)
    into n, m, pen, tar, tmin, tmax
    from public.pkl_kunjungan
   where penempatan_id = new.penempatan_id and id is distinct from new.id;

  if n + 1 > v_maks then
    raise exception 'Kuota kunjungan murid ini sudah penuh (% dari %)', n, v_maks using errcode = '23514';
  end if;
  if new.jenis = 'penerjunan' and pen > 0 then
    raise exception 'Kunjungan penerjunan murid ini sudah dicatat' using errcode = '23514';
  end if;
  if new.jenis = 'penarikan' and tar > 0 then
    raise exception 'Kunjungan penarikan murid ini sudah dicatat' using errcode = '23514';
  end if;
  if new.jenis = 'monitoring' and m + 1 > v_maks - 2 then
    raise exception 'Kuota monitoring penuh (% dari %); sisanya untuk penerjunan dan penarikan', m, v_maks - 2 using errcode = '23514';
  end if;

  -- urutan: penerjunan paling awal, penarikan paling akhir
  if new.jenis = 'penerjunan' and tmin is not null and new.tanggal > tmin then
    raise exception 'Penerjunan harus menjadi kunjungan paling awal' using errcode = '23514';
  end if;
  if new.jenis = 'penarikan' and tmax is not null and new.tanggal < tmax then
    raise exception 'Penarikan harus menjadi kunjungan paling akhir' using errcode = '23514';
  end if;
  if new.jenis <> 'penerjunan' and exists (
       select 1 from public.pkl_kunjungan
        where penempatan_id = new.penempatan_id and jenis = 'penerjunan' and id is distinct from new.id and tanggal > new.tanggal) then
    raise exception 'Tanggal kunjungan tidak boleh sebelum penerjunan' using errcode = '23514';
  end if;
  if new.jenis <> 'penarikan' and exists (
       select 1 from public.pkl_kunjungan
        where penempatan_id = new.penempatan_id and jenis = 'penarikan' and id is distinct from new.id and tanggal < new.tanggal) then
    raise exception 'Tanggal kunjungan tidak boleh setelah penarikan' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Kejadian: tanggal tidak di masa depan; status dan tanggapan diisi panitia.
create or replace function public.pkl_jaga_kejadian()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is not null then
    if new.tanggal > (now() at time zone 'Asia/Jakarta')::date then
      raise exception 'Tanggal kejadian tidak boleh di masa depan' using errcode = '23514';
    end if;
    if public.app_peran() is distinct from 'admin' then
      if tg_op = 'INSERT' and (new.status <> 'Proses' or new.tanggapan_panitia <> '') then
        raise exception 'Status dan tanggapan diisi panitia' using errcode = '42501';
      end if;
      if tg_op = 'UPDATE' and (new.status is distinct from old.status
                               or new.tanggapan_panitia is distinct from old.tanggapan_panitia) then
        raise exception 'Status dan tanggapan diisi panitia' using errcode = '42501';
      end if;
    end if;
  end if;
  if tg_op = 'UPDATE' then
    if new.penempatan_id is distinct from old.penempatan_id or new.guru_id is distinct from old.guru_id then
      raise exception 'Penempatan dan penulis kejadian tidak boleh diubah' using errcode = '42501';
    end if;
    new.dibuat_pada := old.dibuat_pada;
    new.diubah_pada := now();
  end if;
  return new;
end;
$$;

-- Tempat: selain panitia, nama tempat tidak boleh diubah.
create or replace function public.pkl_jaga_tempat()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is not null and public.app_peran() is distinct from 'admin' then
    if new.nama is distinct from old.nama then
      raise exception 'Nama tempat hanya dapat diubah panitia' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

-- Laporan: guru tidak boleh mengubah isi/berkas/pemilik; waktu kirim dan ubah dicatat otomatis.
create or replace function public.pkl_jaga_laporan()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and public.app_peran() is distinct from 'admin' then
    if new.murid_id is distinct from old.murid_id
       or (public.app_peran() = 'guru'
           and (new.isi is distinct from old.isi or new.file_path is distinct from old.file_path)) then
      raise exception 'Pembimbing tidak boleh mengubah isi laporan' using errcode = '42501';
    end if;
  end if;
  if new.status = 'dikirim' and old.status is distinct from 'dikirim' then
    new.dikirim_pada := now();
  end if;
  new.diperbarui_pada := now();
  return new;
end;
$$;

revoke all on function public.pkl_penempatan_terbaca(uuid) from public, anon;
revoke all on function public.pkl_penempatan_dibimbing(uuid) from public, anon;
revoke all on function public.pkl_murid_dibimbing(uuid) from public, anon;
revoke all on function public.pkl_jaga_penempatan() from public, anon;
revoke all on function public.pkl_jaga_kunjungan() from public, anon;
revoke all on function public.pkl_jaga_kuota() from public, anon;
revoke all on function public.pkl_jaga_kejadian() from public, anon;
revoke all on function public.pkl_jaga_tempat() from public, anon;
grant execute on function public.pkl_penempatan_terbaca(uuid) to authenticated;
grant execute on function public.pkl_penempatan_dibimbing(uuid) to authenticated;
grant execute on function public.pkl_murid_dibimbing(uuid) to authenticated;
grant execute on function public.pkl_jaga_penempatan() to authenticated;
grant execute on function public.pkl_jaga_kunjungan() to authenticated;
grant execute on function public.pkl_jaga_kuota() to authenticated;
grant execute on function public.pkl_jaga_kejadian() to authenticated;
grant execute on function public.pkl_jaga_tempat() to authenticated;

drop trigger if exists pkl_jaga_penempatan on public.pkl_penempatan;
create trigger pkl_jaga_penempatan
  before insert or update on public.pkl_penempatan
  for each row execute function public.pkl_jaga_penempatan();

drop trigger if exists pkl_jaga_kunjungan on public.pkl_kunjungan;
create trigger pkl_jaga_kunjungan
  before insert or update on public.pkl_kunjungan
  for each row execute function public.pkl_jaga_kunjungan();

drop trigger if exists pkl_jaga_kuota on public.pkl_kunjungan;
create trigger pkl_jaga_kuota
  before insert or update on public.pkl_kunjungan
  for each row execute function public.pkl_jaga_kuota();

drop trigger if exists pkl_jaga_kejadian on public.pkl_kejadian;
create trigger pkl_jaga_kejadian
  before insert or update on public.pkl_kejadian
  for each row execute function public.pkl_jaga_kejadian();

revoke all on function public.pkl_jaga_laporan() from public, anon;
grant execute on function public.pkl_jaga_laporan() to authenticated;

drop trigger if exists pkl_jaga_laporan on public.pkl_laporan;
create trigger pkl_jaga_laporan
  before update on public.pkl_laporan
  for each row execute function public.pkl_jaga_laporan();

drop trigger if exists pkl_jaga_tempat on public.pkl_tempat;
create trigger pkl_jaga_tempat
  before update on public.pkl_tempat
  for each row execute function public.pkl_jaga_tempat();

-- ---------------------------------------------------------------------
-- RLS dan hak akses
-- ---------------------------------------------------------------------

alter table public.pkl_tempat        enable row level security;
alter table public.pkl_tempat_tautan enable row level security;
alter table public.pkl_penempatan    enable row level security;
alter table public.pkl_kunjungan     enable row level security;
alter table public.pkl_jadwal        enable row level security;
alter table public.pkl_kejadian      enable row level security;
alter table public.pkl_laporan       enable row level security;
alter table public.pkl_catatan       enable row level security;

revoke all on table public.pkl_tempat        from anon;
revoke all on table public.pkl_tempat_tautan from anon;
revoke all on table public.pkl_penempatan    from anon;
revoke all on table public.pkl_kunjungan     from anon;
revoke all on table public.pkl_jadwal        from anon;
revoke all on table public.pkl_kejadian      from anon;
revoke all on table public.pkl_laporan       from anon;
revoke all on table public.pkl_catatan       from anon;

grant select, insert, update, delete on public.pkl_tempat        to authenticated;
grant select, insert, update, delete on public.pkl_tempat_tautan to authenticated;
grant select, insert, update, delete on public.pkl_penempatan    to authenticated;
grant select, insert, update, delete on public.pkl_kunjungan     to authenticated;
grant select, insert, update, delete on public.pkl_jadwal        to authenticated;
grant select, insert, update, delete on public.pkl_kejadian      to authenticated;
grant select, insert, update, delete on public.pkl_laporan       to authenticated;
grant select, insert, update, delete on public.pkl_catatan       to authenticated;

-- murid & keanggotaan_kelas: pembimbing membaca murid bimbingannya. Aturan ini ada di sini
-- (bukan di 01-inti) karena bergantung pada pkl_penempatan; wali kelas diatur di 01-inti.
drop policy if exists murid_baca_pembimbing on public.murid;
create policy murid_baca_pembimbing on public.murid
  for select to authenticated
  using (public.pkl_murid_dibimbing(id));

drop policy if exists keanggotaan_kelas_baca_pembimbing on public.keanggotaan_kelas;
create policy keanggotaan_kelas_baca_pembimbing on public.keanggotaan_kelas
  for select to authenticated
  using (public.pkl_murid_dibimbing(murid_id));

-- pkl_tempat: admin semua; guru baca semua tempat dan ubah (bukan nama) tempat muridnya
drop policy if exists pkl_tempat_admin on public.pkl_tempat;
create policy pkl_tempat_admin on public.pkl_tempat
  for all to authenticated
  using (public.app_peran() = 'admin')
  with check (public.app_peran() = 'admin');

drop policy if exists pkl_tempat_guru_baca on public.pkl_tempat;
create policy pkl_tempat_guru_baca on public.pkl_tempat
  for select to authenticated
  using (public.app_peran() = 'guru');

drop policy if exists pkl_tempat_guru_ubah on public.pkl_tempat;
create policy pkl_tempat_guru_ubah on public.pkl_tempat
  for update to authenticated
  using (
    public.app_peran() = 'guru'
    and exists (select 1 from public.pkl_penempatan x where x.tempat_id = pkl_tempat.id and x.guru_id = auth.uid())
  )
  with check (
    public.app_peran() = 'guru'
    and exists (select 1 from public.pkl_penempatan x where x.tempat_id = pkl_tempat.id and x.guru_id = auth.uid())
  );

-- pkl_tempat_tautan: admin semua di sini; guru pengelola tempat membaca lewat policy
-- pkl_tempat_tautan_guru_baca di 04-fungsi (memakai pkl_boleh_kelola_tempat); membuat
-- dan mencabut tautan lewat fungsi pkl_tautan_buat / pkl_tautan_cabut (04-fungsi)
drop policy if exists pkl_tempat_tautan_admin on public.pkl_tempat_tautan;
create policy pkl_tempat_tautan_admin on public.pkl_tempat_tautan
  for all to authenticated
  using (public.app_peran() = 'admin')
  with check (public.app_peran() = 'admin');

-- pkl_penempatan: admin semua; guru baca (pembimbing atau wali) dan ubah penempatannya
-- (kolom dijaga pemicu); siswa baca penempatannya sendiri
drop policy if exists pkl_penempatan_admin on public.pkl_penempatan;
create policy pkl_penempatan_admin on public.pkl_penempatan
  for all to authenticated
  using (public.app_peran() = 'admin')
  with check (public.app_peran() = 'admin');

drop policy if exists pkl_penempatan_guru_baca on public.pkl_penempatan;
create policy pkl_penempatan_guru_baca on public.pkl_penempatan
  for select to authenticated
  using (public.app_peran() = 'guru' and (guru_id = auth.uid() or public.app_wali(kelas_id)));

drop policy if exists pkl_penempatan_guru_ubah on public.pkl_penempatan;
create policy pkl_penempatan_guru_ubah on public.pkl_penempatan
  for update to authenticated
  using (public.app_peran() = 'guru' and guru_id = auth.uid())
  with check (public.app_peran() = 'guru' and guru_id = auth.uid());

drop policy if exists pkl_penempatan_siswa_baca on public.pkl_penempatan;
create policy pkl_penempatan_siswa_baca on public.pkl_penempatan
  for select to authenticated
  using (murid_id = public.app_murid_id());

-- pkl_kunjungan: admin semua; guru baca lewat penempatan, tulis bila pembimbingnya; tanpa hapus oleh guru
drop policy if exists pkl_kunjungan_admin on public.pkl_kunjungan;
create policy pkl_kunjungan_admin on public.pkl_kunjungan
  for all to authenticated
  using (public.app_peran() = 'admin')
  with check (public.app_peran() = 'admin');

drop policy if exists pkl_kunjungan_guru_baca on public.pkl_kunjungan;
create policy pkl_kunjungan_guru_baca on public.pkl_kunjungan
  for select to authenticated
  using (public.app_peran() = 'guru' and public.pkl_penempatan_terbaca(penempatan_id));

drop policy if exists pkl_kunjungan_guru_tambah on public.pkl_kunjungan;
create policy pkl_kunjungan_guru_tambah on public.pkl_kunjungan
  for insert to authenticated
  with check (guru_id = auth.uid() and public.pkl_penempatan_dibimbing(penempatan_id));

drop policy if exists pkl_kunjungan_guru_ubah on public.pkl_kunjungan;
create policy pkl_kunjungan_guru_ubah on public.pkl_kunjungan
  for update to authenticated
  using (guru_id = auth.uid() and public.pkl_penempatan_dibimbing(penempatan_id))
  with check (guru_id = auth.uid() and public.pkl_penempatan_dibimbing(penempatan_id));

-- pkl_jadwal: baca semua pengguna masuk, tulis admin
drop policy if exists pkl_jadwal_baca on public.pkl_jadwal;
create policy pkl_jadwal_baca on public.pkl_jadwal
  for select to authenticated using (true);

drop policy if exists pkl_jadwal_admin on public.pkl_jadwal;
create policy pkl_jadwal_admin on public.pkl_jadwal
  for all to authenticated
  using (public.app_peran() = 'admin')
  with check (public.app_peran() = 'admin');

-- pkl_kejadian: sama seperti pkl_kunjungan
drop policy if exists pkl_kejadian_admin on public.pkl_kejadian;
create policy pkl_kejadian_admin on public.pkl_kejadian
  for all to authenticated
  using (public.app_peran() = 'admin')
  with check (public.app_peran() = 'admin');

drop policy if exists pkl_kejadian_guru_baca on public.pkl_kejadian;
create policy pkl_kejadian_guru_baca on public.pkl_kejadian
  for select to authenticated
  using (public.app_peran() = 'guru' and public.pkl_penempatan_terbaca(penempatan_id));

drop policy if exists pkl_kejadian_guru_tambah on public.pkl_kejadian;
create policy pkl_kejadian_guru_tambah on public.pkl_kejadian
  for insert to authenticated
  with check (guru_id = auth.uid() and public.pkl_penempatan_dibimbing(penempatan_id));

drop policy if exists pkl_kejadian_guru_ubah on public.pkl_kejadian;
create policy pkl_kejadian_guru_ubah on public.pkl_kejadian
  for update to authenticated
  using (guru_id = auth.uid() and public.pkl_penempatan_dibimbing(penempatan_id))
  with check (guru_id = auth.uid() and public.pkl_penempatan_dibimbing(penempatan_id));

-- pkl_laporan: admin semua; siswa baca/buat/ubah miliknya (alur status seperti skema lama);
-- guru pembimbing baca dan menilai (perlu_revisi / disetujui) laporan yang sudah dikirim
drop policy if exists pkl_laporan_admin on public.pkl_laporan;
create policy pkl_laporan_admin on public.pkl_laporan
  for all to authenticated
  using (public.app_peran() = 'admin')
  with check (public.app_peran() = 'admin');

drop policy if exists pkl_laporan_siswa_baca on public.pkl_laporan;
create policy pkl_laporan_siswa_baca on public.pkl_laporan
  for select to authenticated
  using (murid_id = public.app_murid_id());

drop policy if exists pkl_laporan_siswa_buat on public.pkl_laporan;
create policy pkl_laporan_siswa_buat on public.pkl_laporan
  for insert to authenticated
  with check (
    public.app_peran() = 'siswa'
    and murid_id = public.app_murid_id()
    and status in ('draf', 'dikirim')
  );

drop policy if exists pkl_laporan_siswa_ubah on public.pkl_laporan;
create policy pkl_laporan_siswa_ubah on public.pkl_laporan
  for update to authenticated
  using (
    public.app_peran() = 'siswa'
    and murid_id = public.app_murid_id()
    and status in ('draf', 'perlu_revisi')
  )
  with check (murid_id = public.app_murid_id() and status in ('draf', 'dikirim'));

drop policy if exists pkl_laporan_guru_baca on public.pkl_laporan;
create policy pkl_laporan_guru_baca on public.pkl_laporan
  for select to authenticated
  using (public.pkl_murid_dibimbing(murid_id));

drop policy if exists pkl_laporan_guru_nilai on public.pkl_laporan;
create policy pkl_laporan_guru_nilai on public.pkl_laporan
  for update to authenticated
  using (public.pkl_murid_dibimbing(murid_id) and status = 'dikirim')
  with check (public.pkl_murid_dibimbing(murid_id) and status in ('perlu_revisi', 'disetujui'));

-- pkl_catatan: admin semua; baca oleh siapa pun yang boleh membaca laporannya; tulis guru pembimbing
drop policy if exists pkl_catatan_admin on public.pkl_catatan;
create policy pkl_catatan_admin on public.pkl_catatan
  for all to authenticated
  using (public.app_peran() = 'admin')
  with check (public.app_peran() = 'admin');

drop policy if exists pkl_catatan_baca on public.pkl_catatan;
create policy pkl_catatan_baca on public.pkl_catatan
  for select to authenticated
  using (exists (select 1 from public.pkl_laporan l where l.id = pkl_catatan.laporan_id));

drop policy if exists pkl_catatan_guru_tambah on public.pkl_catatan;
create policy pkl_catatan_guru_tambah on public.pkl_catatan
  for insert to authenticated
  with check (
    guru_id = auth.uid()
    and public.app_peran() = 'guru'
    and exists (
      select 1 from public.pkl_laporan l
      where l.id = pkl_catatan.laporan_id and public.pkl_murid_dibimbing(l.murid_id)
    )
  );

-- ---------------------------------------------------------------------
-- Bukti kunjungan: bucket Storage privat pkl-bukti
-- Foto diunggah ke folder bernama id pengguna pengunggah (<uid>/...).
-- Hanya pengunggah dan admin yang boleh membaca atau menghapusnya.
-- Maksimal 3 MB per berkas, hanya gambar.
-- ---------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pkl-bukti', 'pkl-bukti', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = 3145728, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists pkl_bukti_baca on storage.objects;
create policy pkl_bukti_baca on storage.objects
  for select to authenticated
  using (bucket_id = 'pkl-bukti'
         and ((storage.foldername(name))[1] = auth.uid()::text or public.app_peran() = 'admin'));

drop policy if exists pkl_bukti_tulis on storage.objects;
create policy pkl_bukti_tulis on storage.objects
  for insert to authenticated
  with check (bucket_id = 'pkl-bukti'
              and (storage.foldername(name))[1] = auth.uid()::text
              and public.app_peran() in ('guru', 'admin'));

drop policy if exists pkl_bukti_hapus on storage.objects;
create policy pkl_bukti_hapus on storage.objects
  for delete to authenticated
  using (bucket_id = 'pkl-bukti'
         and ((storage.foldername(name))[1] = auth.uid()::text or public.app_peran() = 'admin'));
