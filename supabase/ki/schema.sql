-- Skema database layanan KI (Kunjungan Industri) — PROYEK SUPABASE TERPISAH dari PKL.
-- Jangan dijalankan di proyek PKL. Jalankan sekali di Supabase (proyek KI) -> SQL Editor.
-- Aman diulang.
--
-- Pengaturan Authentication (proyek KI): Providers -> Email aktif,
--   "Allow new users to sign up" = OFF, "Confirm email" = OFF.
-- Akun TIDAK dibuat dari situs. Cara massal: python supabase/ki/impor_akun_ki.py (lihat README). Atau satu-satu
-- lewat dashboard: Authentication -> Users -> Add user,
-- dengan email  <nis-atau-nip>@ki.humas.local  (huruf kecil, spasi jadi "-") dan kata sandi,
-- lalu daftarkan profilnya (contoh di bagian bawah).

create table if not exists public.profil (
  id          uuid primary key references auth.users (id) on delete cascade,
  nama        text not null,
  peran       text not null check (peran in ('siswa', 'guru', 'admin')),
  nomor_induk text,
  kelas       text,
  dibuat      timestamptz not null default now()
);

-- Untuk proyek yang sudah terlanjur memakai versi lama tabel ini:
alter table public.profil add column if not exists kelas text;

alter table public.profil enable row level security;

-- Pengguna hanya boleh membaca profilnya sendiri. Tidak ada insert/update/delete dari klien:
-- profil dikelola lewat SQL Editor / dashboard (service role).
drop policy if exists "profil: baca milik sendiri" on public.profil;
create policy "profil: baca milik sendiri" on public.profil
  for select to authenticated
  using (id = auth.uid());

revoke all on public.profil from anon;
grant select on public.profil to authenticated;

-- ---------------------------------------------------------------------------
-- CONTOH mendaftarkan profil (setelah user dibuat di Authentication -> Users):
--   insert into public.profil (id, nama, peran, nomor_induk)
--   select id, 'Nama Siswa', 'siswa', '2324101' from auth.users
--   where email = '2324101@ki.humas.local';
-- ---------------------------------------------------------------------------
