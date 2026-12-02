-- ==========================================================================
-- Migrasi foto bukti kunjungan: kolom kunjungan.bukti_path + bucket Storage privat
-- 'bukti-kunjungan'. Jalankan di Supabase -> SQL Editor, SETELAH migrasi-kuota-kunjungan.sql.
-- Aman diulang.
--
-- Foto diunggah ke folder bernama id pengguna pengunggah (<uid>/...). Hanya pengunggah dan
-- admin yang boleh membaca atau menghapusnya. Maksimal 3 MB per berkas, hanya gambar.
-- ==========================================================================

alter table public.kunjungan add column if not exists bukti_path text;
alter table public.kunjungan drop constraint if exists kunjungan_bukti_path_ck;
alter table public.kunjungan add constraint kunjungan_bukti_path_ck
  check (bukti_path is null or char_length(bukti_path) <= 300);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bukti-kunjungan', 'bukti-kunjungan', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = 3145728, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists bukti_baca on storage.objects;
create policy bukti_baca on storage.objects for select to authenticated
  using (bucket_id = 'bukti-kunjungan'
         and ((storage.foldername(name))[1] = auth.uid()::text or public.peran_saya() = 'admin'));

drop policy if exists bukti_tulis on storage.objects;
create policy bukti_tulis on storage.objects for insert to authenticated
  with check (bucket_id = 'bukti-kunjungan'
              and (storage.foldername(name))[1] = auth.uid()::text
              and public.peran_saya() in ('pembimbing', 'admin'));

drop policy if exists bukti_hapus on storage.objects;
create policy bukti_hapus on storage.objects for delete to authenticated
  using (bucket_id = 'bukti-kunjungan'
         and ((storage.foldername(name))[1] = auth.uid()::text or public.peran_saya() = 'admin'));
