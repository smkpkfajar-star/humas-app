-- =====================================================================
-- 11-pkl-walas.sql  --  Wali kelas memantau berkas dan catatan murid PKL
--
-- Isi   : pkl_catatan_walas (satu catatan wali kelas per penempatan),
--         pkl_berkas_walas() (berkas + catatan pembimbing + catatan wali kelas),
--         pkl_simpan_catatan_walas() (wali kelas menulis catatannya),
--         status PKL baru 'Belum boleh PKL' dan pkl_simpan_status_walas()
--         (wali kelas mengubah status PKL murid di kelasnya).
-- Dipakai halaman /PKL/pembimbing/berkas/ (menu "Berkas & catatan").
-- Urutan: JALANKAN SETELAH 01-inti.sql .. 10-ki-akses.sql.
-- Aman dijalankan berulang di Supabase SQL Editor (sebagai postgres).
-- =====================================================================

-- Status PKL: tambah 'Belum boleh PKL' (ditetapkan wali kelas atau panitia, mis. syarat belum dipenuhi).
do $$
declare r record;
begin
  for r in
    select c.conname from pg_constraint c
    where c.conrelid = 'public.pkl_penempatan'::regclass and c.contype = 'c'
      and pg_get_constraintdef(c.oid) like '%status_pkl%'
  loop
    execute format('alter table public.pkl_penempatan drop constraint %I', r.conname);
  end loop;
end $$;
alter table public.pkl_penempatan add constraint pkl_penempatan_status_pkl_check check (status_pkl is null or status_pkl in (
  'Sudah mulai PKL', 'Belum mulai - belum tuntas', 'Menyusul - pembinaan', 'Menunggu tempat baru',
  'Kegiatan pengganti', 'Pindah tempat', 'Mengundurkan diri', 'Belum boleh PKL'));

-- Satu catatan wali kelas per murid PKL. Hanya diakses lewat fungsi di bawah.
create table if not exists public.pkl_catatan_walas (
  penempatan_id uuid primary key references public.pkl_penempatan(id) on delete cascade,
  catatan       text not null default '' check (char_length(catatan) <= 2000),
  diubah_oleh   uuid references public.akun(id) on delete set null,
  diubah_pada   timestamptz not null default now()
);

alter table public.pkl_catatan_walas enable row level security;
revoke all on table public.pkl_catatan_walas from anon, authenticated;

-- Berkas dan catatan murid di kelas yang diwalasi (tahun ajaran aktif).
-- Admin: semua; guru: HANYA murid di kelas yang ia walasi (bukan murid bimbingan lain).
-- Catatan pembimbing: kendala & tindak lanjut penempatan, dan catatan kunjungan terakhir yang berisi.
create or replace function public.pkl_berkas_walas()
returns table (
  id uuid, nama text, kelas text, guru_id uuid, guru_nama text, tempat_nama text,
  status_pkl text, buku_jurnal text, mou text, ba text, bpjs text,
  kendala text, tindak_lanjut text,
  kunjungan_tgl date, kunjungan_jenis text, kunjungan_catatan text, kunjungan_tindak_lanjut text,
  catatan_walas text, catatan_walas_pada timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select x.id, m.nama, k.nama, x.guru_id, g.nama, t.nama,
         x.status_pkl, x.buku_jurnal, x.mou, x.ba, x.bpjs,
         x.kendala, x.tindak_lanjut,
         kj.tanggal, kj.jenis, kj.catatan, kj.tindak_lanjut,
         cw.catatan, cw.diubah_pada
  from public.pkl_penempatan x
  join public.murid m on m.id = x.murid_id
  join public.kelas k on k.id = x.kelas_id
  join public.tahun_ajaran ta on ta.id = k.tahun_ajaran_id and ta.aktif
  left join public.akun g on g.id = x.guru_id
  left join public.pkl_tempat t on t.id = x.tempat_id
  left join public.pkl_catatan_walas cw on cw.penempatan_id = x.id
  left join lateral (
    select v.tanggal, v.jenis, v.catatan, v.tindak_lanjut
    from public.pkl_kunjungan v
    where v.penempatan_id = x.id and (btrim(v.catatan) <> '' or btrim(v.tindak_lanjut) <> '')
    order by v.tanggal desc, v.dibuat_pada desc
    limit 1
  ) kj on true
  where public.app_peran() = 'admin'
     or (public.app_peran() = 'guru' and public.app_wali(x.kelas_id))
  order by k.nama, m.nama
$$;

-- Wali kelas menulis (atau mengosongkan) catatannya untuk satu murid. -> waktu simpan.
create or replace function public.pkl_simpan_catatan_walas(p_penempatan uuid, p_catatan text)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_kelas uuid;
  v_teks  text := btrim(coalesce(p_catatan, ''));
  v_waktu timestamptz;
begin
  select x.kelas_id into v_kelas
  from public.pkl_penempatan x
  join public.kelas k on k.id = x.kelas_id
  join public.tahun_ajaran ta on ta.id = k.tahun_ajaran_id and ta.aktif
  where x.id = p_penempatan;
  if v_kelas is null then
    raise exception 'Murid tidak ditemukan di tahun ajaran aktif.' using errcode = 'P0002';
  end if;
  if public.app_peran() is distinct from 'guru' or not public.app_wali(v_kelas) then
    raise exception 'Hanya wali kelas murid ini yang boleh menulis catatan.' using errcode = '42501';
  end if;
  if char_length(v_teks) > 2000 then
    raise exception 'Catatan paling panjang 2000 karakter.' using errcode = '22001';
  end if;

  insert into public.pkl_catatan_walas (penempatan_id, catatan, diubah_oleh, diubah_pada)
  values (p_penempatan, v_teks, auth.uid(), now())
  on conflict (penempatan_id) do update
    set catatan = excluded.catatan, diubah_oleh = excluded.diubah_oleh, diubah_pada = excluded.diubah_pada
  returning diubah_pada into v_waktu;
  return v_waktu;
end;
$$;

-- Wali kelas mengubah status PKL satu murid di kelasnya (null/'' = kosongkan). -> waktu simpan.
create or replace function public.pkl_simpan_status_walas(p_penempatan uuid, p_status text)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_kelas  uuid;
  v_status text := nullif(btrim(coalesce(p_status, '')), '');
  v_waktu  timestamptz;
begin
  select x.kelas_id into v_kelas
  from public.pkl_penempatan x
  join public.kelas k on k.id = x.kelas_id
  join public.tahun_ajaran ta on ta.id = k.tahun_ajaran_id and ta.aktif
  where x.id = p_penempatan;
  if v_kelas is null then
    raise exception 'Murid tidak ditemukan di tahun ajaran aktif.' using errcode = 'P0002';
  end if;
  if public.app_peran() is distinct from 'guru' or not public.app_wali(v_kelas) then
    raise exception 'Hanya wali kelas murid ini yang boleh mengubah status PKL.' using errcode = '42501';
  end if;
  -- pilihan yang tidak dikenal ditolak oleh check pkl_penempatan_status_pkl_check (23514)
  update public.pkl_penempatan set status_pkl = v_status where id = p_penempatan
  returning diperbarui_pada into v_waktu;
  return v_waktu;
end;
$$;

revoke all on function public.pkl_berkas_walas() from public, anon;
revoke all on function public.pkl_simpan_catatan_walas(uuid, text) from public, anon;
revoke all on function public.pkl_simpan_status_walas(uuid, text) from public, anon;
grant execute on function public.pkl_simpan_status_walas(uuid, text) to authenticated;
grant execute on function public.pkl_berkas_walas() to authenticated;
grant execute on function public.pkl_simpan_catatan_walas(uuid, text) to authenticated;
