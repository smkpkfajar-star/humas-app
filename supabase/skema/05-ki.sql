  -- =====================================================================
  -- 05-ki.sql  --  Data diri siswa peserta Kunjungan Industri (KI)
  --
  -- Isi   : ki_data_diri (satu baris per murid), fungsi ki_peserta_aktif /
  --         ki_wali_aktif / ki_daftar_peserta, pemicu ki_jaga_data_diri, RLS.
  -- Urutan: JALANKAN SETELAH 01-inti.sql .. 04-fungsi.sql.
  -- Aman dijalankan berulang di Supabase SQL Editor (sebagai postgres).
  --
  -- Keamanan: memuat data kesehatan siswa. Terbaca hanya oleh siswa pemiliknya,
  -- wali kelasnya pada tahun ajaran aktif, dan admin. Isinya SENGAJA tidak
  -- dicatat di jejak_audit supaya tidak tersalin ke tempat lain; hanya waktu dan
  -- pengubah terakhir yang disimpan pada barisnya.
  -- =====================================================================

  create table if not exists public.ki_data_diri (
    murid_id         uuid primary key references public.murid(id) on delete cascade,
    no_wa            text not null check (no_wa ~ '^[+]?[0-9]{9,15}$'),
    ukuran_kaos      text not null check (ukuran_kaos in ('S', 'M', 'L', 'XL', 'XXL', 'XXXL')),
    riwayat_penyakit text not null check (char_length(btrim(riwayat_penyakit)) between 1 and 500),
    alergi_makanan   text not null check (char_length(btrim(alergi_makanan)) between 1 and 500),
    obat_khusus      text not null check (char_length(btrim(obat_khusus)) between 1 and 500),
    nama_ortu        text not null check (char_length(btrim(nama_ortu)) between 1 and 120),
    wa_ortu          text not null check (wa_ortu ~ '^[+]?[0-9]{9,15}$'),
    diperbarui_pada  timestamptz not null default now(),
    diperbarui_oleh  uuid
  );

  -- ---------------------------------------------------------------------
  -- Fungsi bantu (security definer agar tidak terkena RLS sendiri)
  -- ---------------------------------------------------------------------

  -- Murid anggota kelas yang menjalankan program KI di tahun ajaran aktif.
  create or replace function public.ki_peserta_aktif(p_murid uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = public
  as $$
    select exists (
      select 1
        from public.keanggotaan_kelas kk
        join public.tahun_ajaran ta on ta.id = kk.tahun_ajaran_id and ta.aktif
        join public.program_kelas pk on pk.kelas_id = kk.kelas_id and pk.aktif
        join public.program p on p.id = pk.program_id and p.kode = 'ki'
      where kk.murid_id = p_murid
    );
  $$;

  -- Pemanggil adalah wali kelas murid itu pada tahun ajaran aktif (wali tahun lalu tidak terhitung).
  create or replace function public.ki_wali_aktif(p_murid uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = public
  as $$
    select public.app_peran() = 'guru' and exists (
      select 1
        from public.keanggotaan_kelas kk
        join public.tahun_ajaran ta on ta.id = kk.tahun_ajaran_id and ta.aktif
        join public.kelas k on k.id = kk.kelas_id
      where kk.murid_id = p_murid and k.wali_id = auth.uid()
    );
  $$;

  -- Peserta KI tahun ajaran aktif beserta data dirinya. Admin: semua; guru: kelas
  -- yang ia walikan; selain itu tidak ada baris.
  create or replace function public.ki_daftar_peserta()
  returns table (
    murid_id uuid, nis text, nama text, kelas_id uuid, kelas text, lengkap boolean,
    no_wa text, ukuran_kaos text, riwayat_penyakit text, alergi_makanan text, obat_khusus text,
    nama_ortu text, wa_ortu text, diperbarui_pada timestamptz
  )
  language sql
  stable
  security definer
  set search_path = public
  as $$
    select m.id, m.nis, m.nama, k.id, k.nama, (d.murid_id is not null),
          d.no_wa, d.ukuran_kaos, d.riwayat_penyakit, d.alergi_makanan, d.obat_khusus,
          d.nama_ortu, d.wa_ortu, d.diperbarui_pada
      from public.keanggotaan_kelas kk
      join public.tahun_ajaran ta on ta.id = kk.tahun_ajaran_id and ta.aktif
      join public.kelas k on k.id = kk.kelas_id
      join public.program_kelas pk on pk.kelas_id = k.id and pk.aktif
      join public.program p on p.id = pk.program_id and p.kode = 'ki'
      join public.murid m on m.id = kk.murid_id
      left join public.ki_data_diri d on d.murid_id = m.id
    where public.app_peran() = 'admin'
        or (public.app_peran() = 'guru' and k.wali_id = auth.uid())
    order by k.nama, m.nama;
  $$;

  -- ---------------------------------------------------------------------
  -- Pemicu
  -- ---------------------------------------------------------------------

  create or replace function public.ki_jaga_data_diri()
  returns trigger
  language plpgsql
  set search_path = public
  as $$
  begin
    if tg_op = 'UPDATE' and auth.uid() is not null and public.app_peran() is distinct from 'admin'
      and new.murid_id is distinct from old.murid_id then
      raise exception 'Data diri tidak dapat dipindahkan ke murid lain' using errcode = '42501';
    end if;
    new.diperbarui_pada := now();
    new.diperbarui_oleh := auth.uid();
    return new;
  end;
  $$;

  drop trigger if exists ki_jaga_data_diri on public.ki_data_diri;
  create trigger ki_jaga_data_diri
    before insert or update on public.ki_data_diri
    for each row execute function public.ki_jaga_data_diri();

  -- ---------------------------------------------------------------------
  -- RLS dan hak akses
  -- ---------------------------------------------------------------------

  alter table public.ki_data_diri enable row level security;
  revoke all on table public.ki_data_diri from anon;
  grant select, insert, update, delete on public.ki_data_diri to authenticated;

  drop policy if exists ki_data_admin on public.ki_data_diri;
  create policy ki_data_admin on public.ki_data_diri
    for all to authenticated
    using (public.app_peran() = 'admin')
    with check (public.app_peran() = 'admin');

  -- siswa: barisnya sendiri selama ia peserta KI; tanpa hapus
  drop policy if exists ki_data_siswa_baca on public.ki_data_diri;
  create policy ki_data_siswa_baca on public.ki_data_diri
    for select to authenticated
    using (murid_id = public.app_murid_id() and public.ki_peserta_aktif(murid_id));

  drop policy if exists ki_data_siswa_isi on public.ki_data_diri;
  create policy ki_data_siswa_isi on public.ki_data_diri
    for insert to authenticated
    with check (murid_id = public.app_murid_id() and public.ki_peserta_aktif(murid_id));

  drop policy if exists ki_data_siswa_ubah on public.ki_data_diri;
  create policy ki_data_siswa_ubah on public.ki_data_diri
    for update to authenticated
    using (murid_id = public.app_murid_id() and public.ki_peserta_aktif(murid_id))
    with check (murid_id = public.app_murid_id() and public.ki_peserta_aktif(murid_id));

  -- wali kelas: hanya membaca
  drop policy if exists ki_data_wali_baca on public.ki_data_diri;
  create policy ki_data_wali_baca on public.ki_data_diri
    for select to authenticated
    using (public.ki_wali_aktif(murid_id));

  revoke all on function public.ki_peserta_aktif(uuid) from public, anon;
  revoke all on function public.ki_wali_aktif(uuid) from public, anon;
  revoke all on function public.ki_daftar_peserta() from public, anon;
  revoke all on function public.ki_jaga_data_diri() from public, anon;
  grant execute on function public.ki_peserta_aktif(uuid) to authenticated;
  grant execute on function public.ki_wali_aktif(uuid) to authenticated;
  grant execute on function public.ki_daftar_peserta() to authenticated;
  grant execute on function public.ki_jaga_data_diri() to authenticated;
