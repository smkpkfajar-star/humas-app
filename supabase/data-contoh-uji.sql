-- ==========================================================================
-- DATA CONTOH UNTUK UJI (hapus setelah selesai: lihat bagian paling bawah)
-- Jalankan di Supabase -> SQL Editor, SETELAH migrasi-penerjunan.sql dan
-- dummy-akun.sql (butuh akun pem-uji dan pem-uji2).
--   Siswa Contoh A dan A2 (tempat PT Contoh Teknologi) -> pem-uji
--   Siswa Contoh B (tempat CV Contoh Kreatif)           -> pem-uji2
-- ==========================================================================

insert into public.tempat_pkl (nama, alamat, kontak, pendamping) values
  ('PT Contoh Teknologi', 'Jl. Contoh No. 1, Yogyakarta', '0274-000001', 'Bpk. Pendamping A'),
  ('CV Contoh Kreatif',   'Jl. Contoh No. 2, Sleman',     '0274-000002', 'Ibu Pendamping B')
on conflict (nama) do nothing;

insert into public.siswa (nama, kelas, prodi, pembimbing_id, tempat_id)
select 'Siswa Contoh A', 'XII RPL 1', 'RPL', p.id, t.id
from public.profil p, public.tempat_pkl t
where p.nomor_induk = 'pem-uji' and p.peran = 'pembimbing' and t.nama = 'PT Contoh Teknologi'
on conflict (nama, kelas) do nothing;

insert into public.siswa (nama, kelas, prodi, pembimbing_id, tempat_id)
select 'Siswa Contoh A2', 'XII RPL 1', 'RPL', p.id, t.id
from public.profil p, public.tempat_pkl t
where p.nomor_induk = 'pem-uji' and p.peran = 'pembimbing' and t.nama = 'PT Contoh Teknologi'
on conflict (nama, kelas) do nothing;

insert into public.siswa (nama, kelas, prodi, pembimbing_id, tempat_id)
select 'Siswa Contoh B', 'XII DKV 1', 'DKV', p.id, t.id
from public.profil p, public.tempat_pkl t
where p.nomor_induk = 'pem-uji2' and p.peran = 'pembimbing' and t.nama = 'CV Contoh Kreatif'
on conflict (nama, kelas) do nothing;

select s.nama, s.kelas, t.nama as tempat, p.nomor_induk as pembimbing
from public.siswa s
join public.profil p on p.id = s.pembimbing_id
left join public.tempat_pkl t on t.id = s.tempat_id
where s.nama like 'Siswa Contoh%' order by s.nama;

-- ==========================================================================
-- HAPUS DATA CONTOH & AKUN DUMMY (urutan penting: murid dulu, baru akun)
-- Kunjungan dan kejadian ikut terhapus bersama murid.
-- ==========================================================================
-- delete from public.siswa where nama like 'Siswa Contoh%';
-- delete from public.tempat_pkl where nama in ('PT Contoh Teknologi', 'CV Contoh Kreatif');
-- delete from auth.users where email in (
--   'pem-uji@pkl.humas.local', 'pem-uji2@pkl.humas.local', 'admin-uji@pkl.humas.local',
--   'siswa-uji@pkl.humas.local', 'siswa-uji2@pkl.humas.local');
