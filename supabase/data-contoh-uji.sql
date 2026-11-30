-- ==========================================================================
-- DATA CONTOH UNTUK UJI (hapus setelah selesai: lihat bagian paling bawah)
-- Jalankan di Supabase → SQL Editor, SETELAH migrasi-monitoring.sql dan
-- dummy-akun.sql (butuh akun pem-uji dan pem-uji2).
--   siswa 9001 → pem-uji     siswa 9002 → pem-uji2
-- ==========================================================================

insert into public.siswa (nis, nama, kelas, prodi, pembimbing_id, tempat_nama, tempat_alamat,
                          tempat_kontak, tempat_pendamping, periode_mulai, periode_selesai)
select '9001', 'Siswa Contoh A', 'XII RPL 1', 'RPL', p.id, 'PT Contoh Teknologi',
       'Jl. Contoh No. 1, Yogyakarta', '0274-000001', 'Bpk. Pendamping A', date '2026-07-01', date '2026-12-31'
from public.profil p where p.nomor_induk = 'pem-uji' and p.peran = 'pembimbing'
on conflict (nis) do nothing;

insert into public.siswa (nis, nama, kelas, prodi, pembimbing_id, tempat_nama, tempat_alamat,
                          tempat_kontak, tempat_pendamping, periode_mulai, periode_selesai)
select '9002', 'Siswa Contoh B', 'XII DKV 1', 'DKV', p.id, 'CV Contoh Kreatif',
       'Jl. Contoh No. 2, Sleman', '0274-000002', 'Ibu Pendamping B', date '2026-07-01', date '2026-12-31'
from public.profil p where p.nomor_induk = 'pem-uji2' and p.peran = 'pembimbing'
on conflict (nis) do nothing;

select s.nis, s.nama, p.nomor_induk as pembimbing from public.siswa s
join public.profil p on p.id = s.pembimbing_id where s.nis in ('9001', '9002') order by s.nis;

-- ==========================================================================
-- HAPUS DATA CONTOH & AKUN DUMMY (urutan penting: siswa dulu, baru akun)
-- Kunjungan ikut terhapus bersama siswa.
-- ==========================================================================
-- delete from public.siswa where nis in ('9001', '9002');
-- delete from auth.users where email in (
--   'pem-uji@pkl.humas.local', 'pem-uji2@pkl.humas.local',
--   'siswa-uji@pkl.humas.local', 'siswa-uji2@pkl.humas.local');
