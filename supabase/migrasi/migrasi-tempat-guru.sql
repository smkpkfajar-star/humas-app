-- ==========================================================================
-- Migrasi: pembimbing boleh melengkapi data tempat PKL (alamat, kontak, pendamping)
-- untuk tempat yang dipakai muridnya. Nama tempat tetap hanya bisa diubah panitia; guru
-- tidak bisa menambah atau menghapus tempat. Jalankan di Supabase -> SQL Editor, SETELAH
-- migrasi-penerjunan.sql. Aman diulang.
-- ==========================================================================

-- Guru boleh mengubah (bukan menambah/menghapus) tempat yang dipakai muridnya.
drop policy if exists tempat_guru_ubah on public.tempat_pkl;
create policy tempat_guru_ubah on public.tempat_pkl for update to authenticated
  using (public.peran_saya() = 'pembimbing'
         and exists (select 1 from public.siswa s where s.tempat_id = tempat_pkl.id and s.pembimbing_id = auth.uid()))
  with check (public.peran_saya() = 'pembimbing'
              and exists (select 1 from public.siswa s where s.tempat_id = tempat_pkl.id and s.pembimbing_id = auth.uid()));

-- Kolom yang boleh diubah guru: hanya alamat, kontak, pendamping (nama dikunci).
create or replace function public.tempat_kontrol()
returns trigger language plpgsql as $$
begin
  if auth.uid() is not null and public.peran_saya() is distinct from 'admin' then
    if new.nama is distinct from old.nama then
      raise exception 'Nama tempat hanya dapat diubah panitia' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists tempat_kontrol on public.tempat_pkl;
create trigger tempat_kontrol before update on public.tempat_pkl
  for each row execute function public.tempat_kontrol();

-- Batas panjang isian (hanya memeriksa baris yang baru ditulis; data lama dibiarkan).
alter table public.tempat_pkl drop constraint if exists tempat_teks_ck;
alter table public.tempat_pkl add constraint tempat_teks_ck check (
  coalesce(char_length(alamat), 0) <= 500 and coalesce(char_length(kontak), 0) <= 120 and coalesce(char_length(pendamping), 0) <= 200
) not valid;
