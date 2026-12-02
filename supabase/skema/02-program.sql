-- =====================================================================
-- 02-program.sql  --  Skema terpadu kelas X-XII: program per kelas dan kehadiran
--
-- Isi   : program (+ data awal pkl, ki), program_kelas, program_bawaan_tingkat,
--         terapkan_program_bawaan + pemicu kelas_program_bawaan,
--         jaga_program_kelas, app_wali_program_murid,
--         kehadiran_program + jaga_kehadiran_program,
--         RLS, dan hak akses.
-- Urutan: JALANKAN SETELAH 01-inti.sql (sebelum 03-pkl dan 04-fungsi).
-- Aman dijalankan berulang di Supabase SQL Editor (sebagai postgres).
-- Hidup berdampingan dengan skema lama (supabase/schema.sql): semua nama
-- di sini baru dan tidak menyentuh tabel/fungsi lama.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tabel
-- ---------------------------------------------------------------------

create table if not exists public.program (
  id        uuid primary key default gen_random_uuid(),
  kode      text not null unique check (kode ~ '^[a-z0-9-]{2,40}$'),
  nama      text not null,
  jenis     text not null check (jenis in ('pkl', 'ki', 'event')),
  deskripsi text not null default ''
);

create table if not exists public.program_kelas (
  program_id uuid not null references public.program(id) on delete cascade,
  kelas_id   uuid not null references public.kelas(id) on delete cascade,
  mulai      date,
  selesai    date,
  aktif      boolean not null default true,
  pengaturan jsonb not null default '{}'::jsonb check (jsonb_typeof(pengaturan) = 'object'),
  primary key (program_id, kelas_id),
  check (mulai is null or selesai is null or selesai >= mulai)
);

create table if not exists public.program_bawaan_tingkat (
  tingkat    smallint not null check (tingkat in (10, 11, 12)),
  program_id uuid not null references public.program(id) on delete cascade,
  primary key (tingkat, program_id)
);

create table if not exists public.kehadiran_program (
  program_id  uuid not null references public.program(id) on delete cascade,
  murid_id    uuid not null references public.murid(id) on delete cascade,
  tanggal     date not null,
  status      text not null check (status in ('hadir', 'izin', 'sakit', 'alpha')),
  catatan     text not null default '' check (char_length(catatan) <= 1000),
  dicatat_oleh uuid references public.akun(id) on delete set null,
  primary key (program_id, murid_id, tanggal)
);

create index if not exists program_kelas_kelas_idx on public.program_kelas (kelas_id);
create index if not exists kehadiran_program_murid_idx on public.kehadiran_program (murid_id);

-- ---------------------------------------------------------------------
-- Data awal
-- ---------------------------------------------------------------------

insert into public.program (kode, nama, jenis) values
  ('pkl', 'Praktik Kerja Lapangan', 'pkl'),
  ('ki',  'Kunjungan Industri',     'ki')
on conflict (kode) do nothing;

-- Tingkat 10 sengaja tanpa program bawaan.
insert into public.program_bawaan_tingkat (tingkat, program_id)
select v.tingkat, p.id
from (values (11, 'ki'), (12, 'pkl')) as v(tingkat, kode)
join public.program p on p.kode = v.kode
on conflict (tingkat, program_id) do nothing;

-- ---------------------------------------------------------------------
-- Fungsi dan pemicu
-- ---------------------------------------------------------------------

-- Menerapkan program bawaan tingkat kelas ke kelas itu. Mengembalikan jumlah
-- baris baru; 0 bila tidak ada program bawaan (tidak pernah melempar galat).
-- security definer agar pemicu pada kelas tetap bisa menulis program_kelas.
create or replace function public.terapkan_program_bawaan(p_kelas uuid)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_baru int := 0;
begin
  insert into public.program_kelas (program_id, kelas_id, mulai, selesai, pengaturan)
  select b.program_id,
         k.id,
         ta.mulai,
         ta.selesai,
         case when p.jenis = 'pkl'
              then jsonb_build_object('maks_kunjungan', 10)
              else '{}'::jsonb end
  from public.kelas k
  join public.tahun_ajaran ta on ta.id = k.tahun_ajaran_id
  join public.program_bawaan_tingkat b on b.tingkat = k.tingkat
  join public.program p on p.id = b.program_id
  where k.id = p_kelas
  on conflict (program_id, kelas_id) do nothing;

  get diagnostics v_baru = row_count;
  return coalesce(v_baru, 0);
end;
$$;

-- Pembungkus pemicu: memanggil terapkan_program_bawaan setelah kelas dibuat.
create or replace function public.kelas_program_bawaan_pemicu()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.terapkan_program_bawaan(new.id);
  return new;
end;
$$;

-- Pada program jenis pkl, pengaturan.maks_kunjungan wajib bilangan bulat 3-50, dan
-- jadwal_penerjunan_mulai/selesai serta jadwal_penarikan_mulai/selesai (dibaca
-- pkl_jaga_kuota) bila diisi harus tanggal sah YYYY-MM-DD, berpasangan (keduanya
-- diisi atau keduanya kosong; string kosong/null = tidak diisi), dan selesai >= mulai.
create or replace function public.jaga_program_kelas()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_jenis   text;
  v_teks    text;
  v_tahap   text;
  v_mulai   date;
  v_selesai date;
begin
  select p.jenis into v_jenis from public.program p where p.id = new.program_id;

  if v_jenis = 'pkl' then
    v_teks := new.pengaturan ->> 'maks_kunjungan';
    -- Urutan evaluasi OR tidak dijamin; pakai CASE agar cast hanya pada teks angka.
    -- CASE wajib dalam kurung: PL/pgSQL memotong syarat if pada THEN pertama di luar kurung.
    if (case
          when v_teks is null or v_teks !~ '^[0-9]{1,4}$' then true
          else v_teks::int not between 3 and 50
        end) then
      raise exception 'Maks. kunjungan PKL harus 3 sampai 50' using errcode = '23514';
    end if;

    foreach v_tahap in array array['penerjunan', 'penarikan'] loop
      v_mulai := null;
      v_selesai := null;

      v_teks := nullif(new.pengaturan ->> ('jadwal_' || v_tahap || '_mulai'), '');
      if v_teks is not null then
        -- Sub-blok: tanggal mustahil (mis. 2027-02-30) tidak boleh lolos sebagai galat cast mentah.
        begin
          if v_teks ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
            v_mulai := v_teks::date;
          end if;
        exception when others then
          v_mulai := null;
        end;
        if v_mulai is null then
          raise exception 'Jadwal % mulai harus tanggal sah berformat YYYY-MM-DD', v_tahap using errcode = '23514';
        end if;
      end if;

      v_teks := nullif(new.pengaturan ->> ('jadwal_' || v_tahap || '_selesai'), '');
      if v_teks is not null then
        begin
          if v_teks ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
            v_selesai := v_teks::date;
          end if;
        exception when others then
          v_selesai := null;
        end;
        if v_selesai is null then
          raise exception 'Jadwal % selesai harus tanggal sah berformat YYYY-MM-DD', v_tahap using errcode = '23514';
        end if;
      end if;

      if (v_mulai is null) <> (v_selesai is null) then
        raise exception 'Jadwal % harus diisi mulai dan selesai sekaligus, atau keduanya dikosongkan', v_tahap
          using errcode = '23514';
      end if;
      if v_selesai < v_mulai then
        raise exception 'Jadwal % selesai tidak boleh sebelum mulai', v_tahap using errcode = '23514';
      end if;
    end loop;
  end if;

  return new;
end;
$$;

-- Guru pemanggil adalah wali dari kelas murid ini yang menjalankan program ini (aktif).
-- Berbeda dari app_wali_murid: wali kelas lain milik murid (mis. tahun lalu) tidak terhitung.
create or replace function public.app_wali_program_murid(p_program uuid, p_murid uuid)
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
    join public.program_kelas pk on pk.kelas_id = kk.kelas_id
    where kk.murid_id = p_murid
      and k.wali_id = auth.uid()
      and pk.program_id = p_program
      and pk.aktif
  );
$$;

-- Kehadiran: murid anggota kelas peserta, tanggal tidak di masa depan dan
-- dalam masa program. Diperiksa saat insert, dan saat update hanya bila tanggal,
-- murid_id, atau program_id berubah (status/catatan boleh dikoreksi setelah
-- program selesai; siapa yang boleh mengubah tetap diatur RLS).
-- Penulis bukan admin (auth.uid() terisi dan peran bukan admin) harus wali kelas
-- peserta program murid itu, dan masa program dihitung dari kelas yang ia walikan
-- saja. Admin dan SQL Editor (auth.uid() null): kelas peserta mana pun.
-- security definer agar bisa membaca tabel yang disembunyikan RLS.
create or replace function public.jaga_kehadiran_program()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin boolean;
  v_cek   boolean;
begin
  if tg_op = 'INSERT' then
    v_cek := true;
  else
    v_cek := new.tanggal is distinct from old.tanggal
             or new.murid_id is distinct from old.murid_id
             or new.program_id is distinct from old.program_id;
  end if;

  if v_cek then
    v_admin := auth.uid() is null or public.app_peran() is not distinct from 'admin';

    if not exists (
      select 1
      from public.keanggotaan_kelas kk
      join public.program_kelas pk on pk.kelas_id = kk.kelas_id
      where kk.murid_id = new.murid_id
        and pk.program_id = new.program_id
        and pk.aktif
    ) then
      raise exception 'Murid ini tidak termasuk kelas peserta program' using errcode = '23514';
    end if;

    if new.tanggal > (now() at time zone 'Asia/Jakarta')::date then
      raise exception 'Tanggal kehadiran tidak boleh di masa depan' using errcode = '23514';
    end if;

    if not v_admin and not public.app_wali_program_murid(new.program_id, new.murid_id) then
      raise exception 'Hanya wali kelas peserta program yang boleh mencatat kehadiran murid ini'
        using errcode = '42501';
    end if;

    if not exists (
      select 1
      from public.keanggotaan_kelas kk
      join public.kelas k on k.id = kk.kelas_id
      join public.program_kelas pk on pk.kelas_id = kk.kelas_id
      where kk.murid_id = new.murid_id
        and pk.program_id = new.program_id
        and pk.aktif
        and (v_admin or k.wali_id = auth.uid())
        and (pk.mulai is null or new.tanggal >= pk.mulai)
        and (pk.selesai is null or new.tanggal <= pk.selesai)
    ) then
      raise exception 'Tanggal di luar masa program' using errcode = '23514';
    end if;
  end if;

  if tg_op = 'INSERT' then
    new.dicatat_oleh := auth.uid();
  else
    new.dicatat_oleh := old.dicatat_oleh;
  end if;

  return new;
end;
$$;

-- terapkan_program_bawaan hanya dipanggil pemicu (lewat pembungkus security definer,
-- sebagai pemilik); tidak boleh dipanggil lewat RPC oleh pengguna mana pun. Dicabut
-- juga dari authenticated agar pemasangan ulang menghapus grant lama.
revoke all on function public.terapkan_program_bawaan(uuid) from public, anon, authenticated;
revoke all on function public.kelas_program_bawaan_pemicu() from public, anon;
revoke all on function public.jaga_program_kelas() from public, anon;
revoke all on function public.jaga_kehadiran_program() from public, anon;
revoke all on function public.app_wali_program_murid(uuid, uuid) from public, anon;
grant execute on function public.app_wali_program_murid(uuid, uuid) to authenticated;
grant execute on function public.kelas_program_bawaan_pemicu() to authenticated;
grant execute on function public.jaga_program_kelas() to authenticated;
grant execute on function public.jaga_kehadiran_program() to authenticated;

drop trigger if exists kelas_program_bawaan on public.kelas;
create trigger kelas_program_bawaan
  after insert on public.kelas
  for each row execute function public.kelas_program_bawaan_pemicu();

drop trigger if exists jaga_program_kelas on public.program_kelas;
create trigger jaga_program_kelas
  before insert or update on public.program_kelas
  for each row execute function public.jaga_program_kelas();

drop trigger if exists jaga_kehadiran_program on public.kehadiran_program;
create trigger jaga_kehadiran_program
  before insert or update on public.kehadiran_program
  for each row execute function public.jaga_kehadiran_program();

-- ---------------------------------------------------------------------
-- RLS dan hak akses
-- ---------------------------------------------------------------------

alter table public.program                enable row level security;
alter table public.program_kelas          enable row level security;
alter table public.program_bawaan_tingkat enable row level security;
alter table public.kehadiran_program      enable row level security;

revoke all on table public.program                from anon;
revoke all on table public.program_kelas          from anon;
revoke all on table public.program_bawaan_tingkat from anon;
revoke all on table public.kehadiran_program      from anon;

grant select, insert, update, delete on public.program                to authenticated;
grant select, insert, update, delete on public.program_kelas          to authenticated;
grant select, insert, update, delete on public.program_bawaan_tingkat to authenticated;
grant select, insert, update, delete on public.kehadiran_program      to authenticated;

-- program: baca semua pengguna masuk, tulis admin
drop policy if exists program_baca on public.program;
create policy program_baca on public.program
  for select to authenticated using (true);

drop policy if exists program_admin_tulis on public.program;
create policy program_admin_tulis on public.program
  for all to authenticated
  using (public.app_peran() = 'admin')
  with check (public.app_peran() = 'admin');

-- program_kelas: baca semua pengguna masuk, tulis admin
drop policy if exists program_kelas_baca on public.program_kelas;
create policy program_kelas_baca on public.program_kelas
  for select to authenticated using (true);

drop policy if exists program_kelas_admin_tulis on public.program_kelas;
create policy program_kelas_admin_tulis on public.program_kelas
  for all to authenticated
  using (public.app_peran() = 'admin')
  with check (public.app_peran() = 'admin');

-- program_bawaan_tingkat: baca semua pengguna masuk, tulis admin
drop policy if exists program_bawaan_tingkat_baca on public.program_bawaan_tingkat;
create policy program_bawaan_tingkat_baca on public.program_bawaan_tingkat
  for select to authenticated using (true);

drop policy if exists program_bawaan_tingkat_admin_tulis on public.program_bawaan_tingkat;
create policy program_bawaan_tingkat_admin_tulis on public.program_bawaan_tingkat
  for all to authenticated
  using (public.app_peran() = 'admin')
  with check (public.app_peran() = 'admin');

-- kehadiran_program: admin semua; wali kelas peserta program dari murid itu
-- select/insert/update (bukan wali kelas lama murid); siswa select miliknya
drop policy if exists kehadiran_program_admin on public.kehadiran_program;
create policy kehadiran_program_admin on public.kehadiran_program
  for all to authenticated
  using (public.app_peran() = 'admin')
  with check (public.app_peran() = 'admin');

drop policy if exists kehadiran_program_wali_baca on public.kehadiran_program;
create policy kehadiran_program_wali_baca on public.kehadiran_program
  for select to authenticated
  using (public.app_peran() = 'guru' and public.app_wali_program_murid(program_id, murid_id));

drop policy if exists kehadiran_program_wali_tambah on public.kehadiran_program;
create policy kehadiran_program_wali_tambah on public.kehadiran_program
  for insert to authenticated
  with check (public.app_peran() = 'guru' and public.app_wali_program_murid(program_id, murid_id));

drop policy if exists kehadiran_program_wali_ubah on public.kehadiran_program;
create policy kehadiran_program_wali_ubah on public.kehadiran_program
  for update to authenticated
  using (public.app_peran() = 'guru' and public.app_wali_program_murid(program_id, murid_id))
  with check (public.app_peran() = 'guru' and public.app_wali_program_murid(program_id, murid_id));

drop policy if exists kehadiran_program_siswa_baca on public.kehadiran_program;
create policy kehadiran_program_siswa_baca on public.kehadiran_program
  for select to authenticated
  using (murid_id = public.app_murid_id());
