-- ==========================================================================
-- !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
-- !!  BAHAYA: MENGHAPUS SKEMA LAMA (PKL lama + KI lama). TIDAK BISA DIBATALKAN.
-- !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
--
-- Berkas ini menghapus tabel lama beserta seluruh datanya, fungsi lama, policy Storage
-- bukti_* dan bucket 'bukti-kunjungan' (hanya bila kosong). Data yang terhapus hanya bisa
-- kembali dari CADANGAN. Ikuti supabase/skema/PERALIHAN.md langkah demi langkah.
--
-- JANGAN JALANKAN sebelum:
--   1. Cadangan penuh sudah dibuat dan diperiksa (PERALIHAN.md langkah 1).
--   2. 01-04 terpasang, tests/uji-rls.sql menunjukkan 0 FAIL, data sudah diimpor.
--   3. Halaman PKL (bagian 2) SUDAH memakai skema baru. Halaman PKL lama berhenti
--      bekerja SEKETIKA tabel lama dihapus.
--   4. Di luar jam pemakaian.
--
-- Berkas ini bukan bagian urutan pemasangan (01-04) dan tidak melakukan apa pun tanpa
-- konfirmasi. Tanpa konfirmasi ia berhenti dengan galat
-- "Konfirmasi hapus belum diberikan" sebelum menyentuh apa pun.
--
-- Cara memberi konfirmasi (PEMILIK mengetik sendiri baris ini dengan sengaja di SQL
-- Editor, tepat di atas isi berkas ini; baris itu SENGAJA tidak ditulis sebagai perintah
-- di berkas ini):
--
--   select set_config('app.konfirmasi_hapus', 'YA-HAPUS-SKEMA-LAMA', true);
--
-- Konfirmasi itu hanya berlaku di transaksi yang sama (argumen ketiga true), jadi baris
-- itu dan isi berkas ini harus dijalankan BERSAMA dalam satu kali Run. Bila baris itu
-- dijalankan terpisah, konfirmasinya sudah hilang dan berkas ini berhenti tanpa
-- menghapus apa pun (gagal tertutup); konfirmasi juga tidak tertinggal di sesi.
--
-- Jalankan sebagai postgres di Supabase SQL Editor. Semua penghapusan ada di dalam satu
-- blok do; pernyataan pertamanya memeriksa konfirmasi. Bila ada galat di tengah, seluruh
-- blok dibatalkan (satu transaksi). Aman diulang setelah berhasil (if exists).
--
-- Yang TIDAK disentuh: auth.*, tabel/fungsi skema baru (akun, murid, kelas, program*,
-- pkl_*, jejak_audit, app_*), bucket 'pkl-bukti', bucket lama 'laporan'.
-- Catatan: fungsi lama dihapus dengan cascade, jadi policy Storage lama yang memakainya
-- (laporan_berkas_* pada bucket 'laporan') ikut terhapus.
-- ==========================================================================

do $hapus$
declare
  r record;
begin
  -- Pernyataan pertama: konfirmasi pemilik. Tanpa ini tidak ada yang dihapus.
  if coalesce(current_setting('app.konfirmasi_hapus', true), '') <> 'YA-HAPUS-SKEMA-LAMA' then
    raise exception 'Konfirmasi hapus belum diberikan'
      using hint = 'Baca supabase/skema/PERALIHAN.md. Pemilik mengetik sendiri set_config konfirmasi dan menjalankannya bersama berkas ini dalam satu Run.';
  end if;

  -- Pengaman tambahan: skema baru harus sudah terpasang.
  if to_regclass('public.akun') is null or to_regclass('public.murid') is null
     or to_regclass('public.pkl_penempatan') is null or to_regclass('public.pkl_kunjungan') is null then
    raise exception 'Skema baru (01-04) belum terpasang; skema lama tidak dihapus';
  end if;

  -- 1. Policy Storage lama untuk bucket bukti-kunjungan (skema baru memakai pkl_bukti_*).
  drop policy if exists bukti_baca on storage.objects;
  drop policy if exists bukti_tulis on storage.objects;
  drop policy if exists bukti_hapus on storage.objects;

  -- 2. Tabel lama: anak dulu, lalu induk. Cascade ikut menghapus pemicu, policy, dan FK-nya.
  drop table if exists public.catatan cascade;
  drop table if exists public.bimbingan cascade;
  drop table if exists public.laporan cascade;
  drop table if exists public.kunjungan cascade;
  drop table if exists public.log_kejadian cascade;
  drop table if exists public.pkl_jadwal_monitoring cascade;
  drop table if exists public.tempat_tautan cascade;
  drop table if exists public.siswa cascade;
  drop table if exists public.tempat_pkl cascade;
  drop table if exists public.walas_kelas cascade;
  drop table if exists public.pkl_periode cascade;
  drop table if exists public.audit_log cascade;
  drop table if exists public.profil cascade;
  drop table if exists public.ki_profil cascade;

  -- 3. Fungsi lama, tanpa bergantung pada daftar argumen (semua overload dengan nama persis ini).
  for r in
    select p.oid::regprocedure as fungsi
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prokind = 'f'
      and p.proname = any (array[
        'peran_saya', 'membimbing', 'membimbing_folder', 'memiliki_siswa', 'jaga_peran', 'jaga_laporan',
        'jaga_siswa', 'jaga_kunjungan', 'jaga_kejadian', 'jaga_walas', 'jaga_kuota_kunjungan',
        'siswa_kontrol', 'tempat_kontrol', 'tabel_kontrol', 'norm_kelas', 'progres_pkl', 'catat_audit',
        'admin_buat_akun', 'admin_ganti_sandi', 'admin_hapus_akun', 'boleh_kelola_tempat',
        'tautan_dudi_buat', 'tautan_dudi_cabut', 'dudi_ambil', 'dudi_isi'
      ])
  loop
    execute format('drop function if exists %s cascade', r.fungsi);
    raise notice 'Fungsi dihapus: %', r.fungsi;
  end loop;

  -- 4. Bucket lama: hanya bila kosong. Supabase dapat menolak hapus langsung dari tabel
  --    storage; bila begitu, hapus bucket lewat dashboard Storage.
  if not exists (select 1 from storage.objects where bucket_id = 'bukti-kunjungan') then
    begin
      delete from storage.buckets where id = 'bukti-kunjungan';
    exception when others then
      raise notice 'Bucket bukti-kunjungan tidak dapat dihapus lewat SQL (%); hapus lewat dashboard Storage.', sqlerrm;
    end;
  else
    raise notice 'Bucket bukti-kunjungan masih berisi berkas; tidak dihapus. Pindahkan atau hapus berkasnya dulu.';
  end if;

  raise notice 'Skema lama dihapus.';
end
$hapus$;
