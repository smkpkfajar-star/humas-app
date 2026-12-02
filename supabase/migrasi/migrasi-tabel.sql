-- ==========================================================================
-- Migrasi: tabel kontrol murid (bergaya spreadsheet). Jalankan sekali di
-- Supabase -> SQL Editor, SETELAH migrasi-penerjunan.sql. Aman diulang
-- (create or replace: menjalankan ulang memperbarui fungsi lama).
--
-- Pembimbing hanya MELIHAT murid bimbingannya sendiri; panitia (admin) melihat semua.
-- Dijaga di sini (server), bukan hanya disembunyikan di halaman.
-- Mengubah tetap dijaga aturan lama (RLS siswa_guru_ubah + pemicu siswa_kontrol):
-- pembimbing hanya bisa mengubah murid miliknya sendiri; admin hanya melihat di tabel ini.
--
-- Fungsi ini hanya mengembalikan kolom kontrol (tanpa NIS, tanpa kunjungan, tanpa kejadian,
-- tanpa kontak tempat PKL) dan memberi nama tempat PKL tanpa membuka tabel tempat_pkl.
-- ==========================================================================

create or replace function public.tabel_kontrol()
returns table (
  id uuid, nama text, kelas text, prodi text,
  pembimbing_id uuid, pembimbing_nama text, tempat_nama text,
  buku_jurnal text, tgl_ambil_jurnal date, status_pkl text, tgl_mulai_pkl date,
  penyerahan_resmi text, tgl_penyerahan date, mou text, ba text, bpjs text,
  kendala text, tindak_lanjut text, diperbarui_pada timestamptz
)
language sql stable security definer set search_path = public as $$
  select s.id, s.nama, s.kelas, s.prodi,
         s.pembimbing_id, p.nama, t.nama,
         s.buku_jurnal, s.tgl_ambil_jurnal, s.status_pkl, s.tgl_mulai_pkl,
         s.penyerahan_resmi, s.tgl_penyerahan, s.mou, s.ba, s.bpjs,
         s.kendala, s.tindak_lanjut, s.diperbarui_pada
  from public.siswa s
  left join public.profil p on p.id = s.pembimbing_id
  left join public.tempat_pkl t on t.id = s.tempat_id
  where public.peran_saya() = 'admin'
     or (public.peran_saya() = 'pembimbing' and s.pembimbing_id = auth.uid())
  order by s.kelas, s.nama
$$;

revoke all on function public.tabel_kontrol() from public, anon;
grant execute on function public.tabel_kontrol() to authenticated;
