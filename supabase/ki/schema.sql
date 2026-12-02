-- Skema layanan KI (Kunjungan Industri). PROYEK SUPABASE SAMA dengan PKL, tetapi TABEL TERPISAH:
-- semua objek KI berawalan `ki_` dan tidak menyentuh tabel PKL (profil, siswa, kunjungan, ...).
-- Jalankan sekali di Supabase -> SQL Editor (setelah schema.sql PKL). Aman diulang.
--
-- Akun KI memakai email <nis-atau-nip>@ki.humas.local (PKL: @pkl.humas.local), jadi tidak bentrok.
-- Akun KI tidak punya baris di `profil` (PKL) sehingga tidak bisa masuk/membaca data PKL, dan
-- sebaliknya akun PKL tidak punya baris di `ki_profil` sehingga tidak bisa masuk ke KI.
-- Pengaturan Authentication (sudah berlaku untuk PKL): "Allow new users to sign up" = OFF,
-- "Confirm email" = OFF.
--
-- Akun TIDAK dibuat dari situs. Cara massal: python supabase/ki/impor_akun_ki.py (lihat README).

create table if not exists public.ki_profil (
  id          uuid primary key references auth.users (id) on delete cascade,
  nama        text not null,
  peran       text not null check (peran in ('siswa', 'guru', 'admin')),
  nomor_induk text,
  kelas       text,
  dibuat      timestamptz not null default now()
);

alter table public.ki_profil enable row level security;

-- Pengguna hanya boleh membaca profil KI-nya sendiri. Tidak ada insert/update/delete dari klien:
-- profil dikelola lewat SQL Editor / skrip impor (hak postgres).
drop policy if exists "ki_profil: baca milik sendiri" on public.ki_profil;
create policy "ki_profil: baca milik sendiri" on public.ki_profil
  for select to authenticated
  using (id = auth.uid());

revoke all on public.ki_profil from anon;
grant select on public.ki_profil to authenticated;

-- ---------------------------------------------------------------------------
-- CONTOH mendaftarkan satu profil (setelah user dibuat di Authentication -> Users):
--   insert into public.ki_profil (id, nama, peran, nomor_induk)
--   select id, 'Nama Siswa', 'siswa', '2324101' from auth.users
--   where email = '2324101@ki.humas.local';
-- ---------------------------------------------------------------------------
