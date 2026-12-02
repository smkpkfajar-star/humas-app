-- ==========================================================================
-- Migrasi: sistem kontrol penerjunan PKL (pengganti lembar kontrol)
-- Jalankan sekali di Supabase → SQL Editor, SETELAH schema.sql dan
-- migrasi-monitoring.sql. Aman diulang.
--
-- Menambah: tempat_pkl, kolom kontrol pada siswa, log_kejadian.
-- Guru hanya boleh mengubah kolom kontrol milik guru pada muridnya sendiri;
-- nama, kelas, prodi, nis, penugasan, tempat, dan BPJS hanya panitia (admin).
-- ==========================================================================

-- ---------- Tempat PKL ----------
create table if not exists public.tempat_pkl (
  id          uuid primary key default gen_random_uuid(),
  nama        text not null unique,
  alamat      text,
  kontak      text,
  pendamping  text
);

-- ---------- siswa: kolom baru ----------
alter table public.siswa add column if not exists tempat_id uuid references public.tempat_pkl (id) on delete set null;

-- Pindahkan data tempat lama (kolom teks) ke tempat_pkl, lalu hapus kolom lama.
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'siswa' and column_name = 'tempat_nama') then
    insert into public.tempat_pkl (nama, alamat, kontak, pendamping)
    select distinct on (tempat_nama) tempat_nama, tempat_alamat, tempat_kontak, tempat_pendamping
    from public.siswa where tempat_nama is not null and tempat_nama <> ''
    on conflict (nama) do nothing;

    update public.siswa s set tempat_id = t.id
    from public.tempat_pkl t where s.tempat_nama = t.nama and s.tempat_id is null;

    alter table public.siswa drop column tempat_nama;
    alter table public.siswa drop column tempat_alamat;
    alter table public.siswa drop column tempat_kontak;
    alter table public.siswa drop column tempat_pendamping;
  end if;
end $$;

alter table public.siswa alter column nis drop not null;
update public.siswa set kelas = '-' where kelas is null or kelas = '';
alter table public.siswa alter column kelas set not null;

alter table public.siswa add column if not exists buku_jurnal       text;
alter table public.siswa add column if not exists tgl_ambil_jurnal  date;
alter table public.siswa add column if not exists status_pkl        text;
alter table public.siswa add column if not exists tgl_mulai_pkl     date;
alter table public.siswa add column if not exists penyerahan_resmi  text;
alter table public.siswa add column if not exists tgl_penyerahan    date;
alter table public.siswa add column if not exists mou               text;
alter table public.siswa add column if not exists ba                text;
alter table public.siswa add column if not exists bpjs              text;
alter table public.siswa add column if not exists kendala           text;
alter table public.siswa add column if not exists tindak_lanjut     text;
alter table public.siswa add column if not exists diperbarui_pada   timestamptz not null default now();
alter table public.siswa add column if not exists diperbarui_oleh   uuid;

-- Daftar pilihan (dari lembar kontrol). Perubahan daftar = migrasi baru.
alter table public.siswa drop constraint if exists siswa_buku_jurnal_ck;
alter table public.siswa add constraint siswa_buku_jurnal_ck check (buku_jurnal is null or buku_jurnal in ('Sudah', 'Belum'));
alter table public.siswa drop constraint if exists siswa_penyerahan_ck;
alter table public.siswa add constraint siswa_penyerahan_ck check (penyerahan_resmi is null or penyerahan_resmi in ('Sudah', 'Belum'));
alter table public.siswa drop constraint if exists siswa_ba_ck;
alter table public.siswa add constraint siswa_ba_ck check (ba is null or ba in ('Sudah', 'Belum'));
alter table public.siswa drop constraint if exists siswa_status_pkl_ck;
alter table public.siswa add constraint siswa_status_pkl_ck check (status_pkl is null or status_pkl in (
  'Sudah mulai PKL', 'Belum mulai - belum tuntas', 'Menyusul - pembinaan', 'Menunggu tempat baru',
  'Kegiatan pengganti', 'Pindah tempat', 'Mengundurkan diri'));
alter table public.siswa drop constraint if exists siswa_mou_ck;
alter table public.siswa add constraint siswa_mou_ck check (mou is null or mou in (
  'Sudah TTD dan kembali', 'Draf ditinggal di DUDI', 'Belum', 'Ikut MoU teman satu tempat'));
alter table public.siswa drop constraint if exists siswa_bpjs_ck;
alter table public.siswa add constraint siswa_bpjs_ck check (bpjs is null or bpjs in (
  'Terdaftar', 'Terdaftar (kode susulan)', 'Belum - proses Dukcapil', 'Belum terdaftar'));
alter table public.siswa drop constraint if exists siswa_teks_ck;
alter table public.siswa add constraint siswa_teks_ck check (
  coalesce(char_length(kendala), 0) <= 2000 and coalesce(char_length(tindak_lanjut), 0) <= 2000);

-- Murid dikenali dari nama + kelas (data lembar tidak memuat NIS).
create unique index if not exists siswa_nama_kelas_uk on public.siswa (nama, kelas);
create index if not exists siswa_tempat_idx on public.siswa (tempat_id);

-- ---------- Pemicu: kolom yang boleh diubah guru ----------
create or replace function public.siswa_kontrol()
returns trigger language plpgsql as $$
begin
  if auth.uid() is not null and public.peran_saya() is distinct from 'admin' then
    if new.nis is distinct from old.nis or new.nama is distinct from old.nama
       or new.kelas is distinct from old.kelas or new.prodi is distinct from old.prodi
       or new.pembimbing_id is distinct from old.pembimbing_id
       or new.tempat_id is distinct from old.tempat_id or new.bpjs is distinct from old.bpjs then
      raise exception 'Kolom ini hanya dapat diubah panitia' using errcode = '42501';
    end if;
  end if;
  new.diperbarui_pada := now();
  new.diperbarui_oleh := auth.uid();
  return new;
end $$;
drop trigger if exists siswa_kontrol on public.siswa;
create trigger siswa_kontrol before update on public.siswa
  for each row execute function public.siswa_kontrol();

-- ---------- Log kejadian ----------
create table if not exists public.log_kejadian (
  id                 uuid primary key default gen_random_uuid(),
  tanggal            date not null,
  siswa_id           uuid not null references public.siswa (id) on delete cascade,
  pembimbing_id      uuid not null references public.profil (id) on delete restrict,
  kejadian           text not null check (char_length(kejadian) between 1 and 4000),
  tindakan           text not null default '' check (char_length(tindakan) <= 4000),
  butuh_bantuan      boolean not null default false,
  status             text not null default 'Proses' check (status in ('Proses', 'Selesai')),
  tanggapan_panitia  text not null default '' check (char_length(tanggapan_panitia) <= 4000),
  dibuat_pada        timestamptz not null default now(),
  diubah_pada        timestamptz not null default now()
);
create index if not exists kejadian_siswa_idx on public.log_kejadian (siswa_id, tanggal desc);

create or replace function public.jaga_kejadian()
returns trigger language plpgsql as $$
begin
  if auth.uid() is not null then
    if new.tanggal > (now() at time zone 'Asia/Jakarta')::date then
      raise exception 'Tanggal kejadian tidak boleh di masa depan' using errcode = '23514';
    end if;
    if public.peran_saya() is distinct from 'admin' then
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
    if new.siswa_id is distinct from old.siswa_id or new.pembimbing_id is distinct from old.pembimbing_id then
      raise exception 'Murid dan penulis kejadian tidak boleh diubah' using errcode = '42501';
    end if;
    new.dibuat_pada := old.dibuat_pada;
    new.diubah_pada := now();
  end if;
  return new;
end $$;
drop trigger if exists jaga_kejadian on public.log_kejadian;
create trigger jaga_kejadian before insert or update on public.log_kejadian
  for each row execute function public.jaga_kejadian();

-- ---------- Hak akses dasar (RLS yang menentukan sisanya) ----------
revoke all on public.tempat_pkl, public.log_kejadian from anon;
revoke all on public.tempat_pkl, public.log_kejadian, public.siswa from authenticated;
grant select, insert, update, delete on public.tempat_pkl to authenticated;
grant select, insert, update, delete on public.siswa to authenticated;
grant select, insert, update on public.log_kejadian to authenticated;

-- ---------- RLS ----------
alter table public.tempat_pkl   enable row level security;
alter table public.log_kejadian enable row level security;

-- tempat_pkl: guru melihat tempat muridnya; admin semua dan satu-satunya penulis.
drop policy if exists tempat_baca on public.tempat_pkl;
create policy tempat_baca on public.tempat_pkl for select to authenticated
  using (public.peran_saya() = 'admin'
         or exists (select 1 from public.siswa s where s.tempat_id = tempat_pkl.id and s.pembimbing_id = auth.uid()));
drop policy if exists tempat_admin_tulis on public.tempat_pkl;
create policy tempat_admin_tulis on public.tempat_pkl for all to authenticated
  using (public.peran_saya() = 'admin') with check (public.peran_saya() = 'admin');

-- siswa: guru ubah muridnya (kolom dijaga pemicu); admin kelola semua.
drop policy if exists siswa_guru_ubah on public.siswa;
create policy siswa_guru_ubah on public.siswa for update to authenticated
  using (pembimbing_id = auth.uid() and public.peran_saya() = 'pembimbing')
  with check (pembimbing_id = auth.uid());
drop policy if exists siswa_admin_semua on public.siswa;
create policy siswa_admin_semua on public.siswa for all to authenticated
  using (public.peran_saya() = 'admin') with check (public.peran_saya() = 'admin');

-- log_kejadian: guru menulis untuk muridnya; admin membaca semua dan menanggapi.
drop policy if exists kejadian_baca on public.log_kejadian;
create policy kejadian_baca on public.log_kejadian for select to authenticated
  using (public.memiliki_siswa(siswa_id) or public.peran_saya() = 'admin');
drop policy if exists kejadian_tulis on public.log_kejadian;
create policy kejadian_tulis on public.log_kejadian for insert to authenticated
  with check (pembimbing_id = auth.uid() and public.peran_saya() = 'pembimbing'
              and public.memiliki_siswa(siswa_id));
drop policy if exists kejadian_ubah on public.log_kejadian;
create policy kejadian_ubah on public.log_kejadian for update to authenticated
  using ((pembimbing_id = auth.uid() and public.memiliki_siswa(siswa_id)) or public.peran_saya() = 'admin')
  with check ((pembimbing_id = auth.uid() and public.memiliki_siswa(siswa_id)) or public.peran_saya() = 'admin');
