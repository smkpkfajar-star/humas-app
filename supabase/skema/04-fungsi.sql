-- =====================================================================
-- 04-fungsi.sql  --  Skema terpadu kelas X-XII: riwayat perubahan (audit),
--                    pengelolaan akun, fungsi PKL, dan tautan DUDI
--
-- Isi   : jejak_audit + pemicu app_catat_jejak (jejak_<tabel>),
--         app_akun_buat / app_akun_ganti_sandi / app_akun_hapus,
--         pkl_progres, pkl_tabel_kontrol,
--         pkl_boleh_kelola_tempat (+ policy baca guru pkl_tempat_tautan_guru_baca),
--         pkl_tautan_buat, pkl_tautan_cabut,
--         pkl_dudi_ambil, pkl_dudi_isi (halaman publik DUDI bertoken).
-- Urutan: JALANKAN TERAKHIR, SETELAH 03-pkl.sql.
-- Aman dijalankan berulang di Supabase SQL Editor (sebagai postgres).
-- Hidup berdampingan dengan skema lama (supabase/schema.sql dan migrasi/):
-- semua nama di sini baru dan tidak menyentuh tabel/fungsi lama.
--
-- Keamanan:
--   * Kata sandi TIDAK pernah dicatat (hanya penanda aksi 'SANDI');
--     isi laporan siswa (kunci 'isi') dikecualikan dari riwayat.
--   * Pengelolaan akun lewat fungsi security definer (tanpa kunci rahasia
--     di situs); setiap fungsi menolak pemanggil yang bukan admin.
--   * Hanya pkl_dudi_ambil dan pkl_dudi_isi yang boleh dipanggil anon;
--     keduanya hanya membaca/mengubah isian DUDI lewat token yang berlaku.
-- Berkas ini tidak memuat kata sandi apa pun.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Riwayat perubahan (audit)
-- ---------------------------------------------------------------------

create table if not exists public.jejak_audit (
  id          bigint generated always as identity primary key,
  waktu       timestamptz not null default now(),
  pelaku      uuid,
  pelaku_nama text not null default '',
  aksi        text not null check (aksi in ('INSERT', 'UPDATE', 'DELETE', 'SANDI')),
  tabel       text not null,
  baris_id    text,
  subjek      text not null default '',
  perubahan   jsonb,
  data        jsonb
);

create index if not exists jejak_audit_waktu_idx on public.jejak_audit (waktu desc);

alter table public.jejak_audit enable row level security;
revoke all on table public.jejak_audit from anon, authenticated;
grant select on public.jejak_audit to authenticated;

-- Hanya admin yang membaca; tidak ada kebijakan tulis (pencatatan lewat pemicu).
drop policy if exists jejak_audit_baca on public.jejak_audit;
create policy jejak_audit_baca on public.jejak_audit
  for select to authenticated
  using (public.app_peran() = 'admin');

-- Pemicu pencatat. Kolom waktu dan 'isi' diabaikan; perubahan yang hanya
-- menyentuh kolom waktu tidak dicatat. Pengisian lewat tautan DUDI tercatat
-- dengan pelaku dari pengaturan transaksi app.pelaku.
create or replace function public.app_catat_jejak()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  lama        jsonb;
  baru        jsonb;
  baris       jsonb;
  beda        jsonb := '{}'::jsonb;
  k           text;
  abaikan     text[] := array['diperbarui_pada', 'diperbarui_oleh', 'diubah_pada', 'dibuat_pada', 'isi'];
  nama_pelaku text;
  subj        text;
  bid         text;
begin
  if tg_op = 'DELETE' then baris := to_jsonb(old); else baris := to_jsonb(new); end if;
  baris := baris - 'isi';

  if tg_op = 'UPDATE' then
    lama := to_jsonb(old) - 'isi';
    baru := to_jsonb(new) - 'isi';
    for k in select jsonb_object_keys(baru) loop
      if not (k = any (abaikan)) and (lama -> k) is distinct from (baru -> k) then
        beda := beda || jsonb_build_object(k, jsonb_build_array(lama -> k, baru -> k));
      end if;
    end loop;
    if beda = '{}'::jsonb then return null; end if; -- hanya kolom waktu yang berubah
  end if;

  select a.nama into nama_pelaku from public.akun a where a.id = auth.uid();

  subj := case tg_table_name
    when 'akun'       then baris ->> 'nama'
    when 'kelas'      then baris ->> 'nama'
    when 'murid'      then coalesce(baris ->> 'nama', baris ->> 'nis')
    when 'pkl_tempat' then baris ->> 'nama'
    when 'keanggotaan_kelas' then (select m.nama from public.murid m where m.id = (baris ->> 'murid_id')::uuid)
    when 'pkl_penempatan'    then (select m.nama from public.murid m where m.id = (baris ->> 'murid_id')::uuid)
    when 'program_kelas'     then (select kl.nama from public.kelas kl where kl.id = (baris ->> 'kelas_id')::uuid)
    when 'pkl_jadwal'        then (select kl.nama from public.kelas kl where kl.id = (baris ->> 'kelas_id')::uuid)
    when 'pkl_kunjungan' then (
      select m.nama from public.pkl_penempatan x join public.murid m on m.id = x.murid_id
      where x.id = (baris ->> 'penempatan_id')::uuid)
    when 'pkl_kejadian' then (
      select m.nama from public.pkl_penempatan x join public.murid m on m.id = x.murid_id
      where x.id = (baris ->> 'penempatan_id')::uuid)
    else ''
  end;

  bid := coalesce(baris ->> 'id', case tg_table_name
    when 'keanggotaan_kelas' then (baris ->> 'murid_id') || '/' || (baris ->> 'kelas_id')
    when 'program_kelas'     then (baris ->> 'program_id') || '/' || (baris ->> 'kelas_id')
    when 'pkl_jadwal'        then (baris ->> 'kelas_id') || '/' || (baris ->> 'urutan')
  end);

  insert into public.jejak_audit (pelaku, pelaku_nama, aksi, tabel, baris_id, subjek, perubahan, data)
  values (
    auth.uid(),
    coalesce(nama_pelaku, case when auth.uid() is null
                               then coalesce(nullif(current_setting('app.pelaku', true), ''), 'SQL Editor / sistem')
                               else '' end),
    tg_op, tg_table_name, bid, coalesce(subj, ''),
    case when tg_op = 'UPDATE' then beda end,
    case when tg_op = 'UPDATE' then null else baris end
  );
  return null;
end;
$$;

revoke all on function public.app_catat_jejak() from public, anon;
grant execute on function public.app_catat_jejak() to authenticated;

drop trigger if exists jejak_akun on public.akun;
create trigger jejak_akun
  after insert or update or delete on public.akun
  for each row execute function public.app_catat_jejak();

drop trigger if exists jejak_kelas on public.kelas;
create trigger jejak_kelas
  after insert or update or delete on public.kelas
  for each row execute function public.app_catat_jejak();

drop trigger if exists jejak_murid on public.murid;
create trigger jejak_murid
  after insert or update or delete on public.murid
  for each row execute function public.app_catat_jejak();

drop trigger if exists jejak_keanggotaan_kelas on public.keanggotaan_kelas;
create trigger jejak_keanggotaan_kelas
  after insert or update or delete on public.keanggotaan_kelas
  for each row execute function public.app_catat_jejak();

drop trigger if exists jejak_program_kelas on public.program_kelas;
create trigger jejak_program_kelas
  after insert or update or delete on public.program_kelas
  for each row execute function public.app_catat_jejak();

drop trigger if exists jejak_pkl_penempatan on public.pkl_penempatan;
create trigger jejak_pkl_penempatan
  after insert or update or delete on public.pkl_penempatan
  for each row execute function public.app_catat_jejak();

drop trigger if exists jejak_pkl_kunjungan on public.pkl_kunjungan;
create trigger jejak_pkl_kunjungan
  after insert or update or delete on public.pkl_kunjungan
  for each row execute function public.app_catat_jejak();

drop trigger if exists jejak_pkl_kejadian on public.pkl_kejadian;
create trigger jejak_pkl_kejadian
  after insert or update or delete on public.pkl_kejadian
  for each row execute function public.app_catat_jejak();

drop trigger if exists jejak_pkl_tempat on public.pkl_tempat;
create trigger jejak_pkl_tempat
  after insert or update or delete on public.pkl_tempat
  for each row execute function public.app_catat_jejak();

drop trigger if exists jejak_pkl_jadwal on public.pkl_jadwal;
create trigger jejak_pkl_jadwal
  after insert or update or delete on public.pkl_jadwal
  for each row execute function public.app_catat_jejak();

-- ---------------------------------------------------------------------
-- Pengelolaan akun (hanya admin)
-- Email semu satu domain: <nomor_induk>@humas.local.
-- pgcrypto berada di skema extensions (Supabase); dipanggil bernama skema.
-- ---------------------------------------------------------------------

create or replace function public.app_akun_buat(p_nomor_induk text, p_nama text, p_peran text, p_sandi text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id    uuid;
  v_user  text := lower(trim(coalesce(p_nomor_induk, '')));
  v_email text;
begin
  if public.app_peran() is distinct from 'admin' then
    raise exception 'Hanya admin yang boleh mengelola akun' using errcode = '42501';
  end if;
  if v_user !~ '^[a-z0-9][a-z0-9._-]{1,40}$' then
    raise exception 'Nomor induk hanya huruf kecil, angka, titik, garis bawah, dan strip (2-41 karakter)' using errcode = '23514';
  end if;
  if coalesce(trim(p_nama), '') = '' then
    raise exception 'Nama wajib diisi' using errcode = '23514';
  end if;
  if p_peran is null or p_peran not in ('admin', 'guru', 'siswa') then
    raise exception 'Peran harus admin, guru, atau siswa' using errcode = '23514';
  end if;
  if length(coalesce(p_sandi, '')) < 8 then
    raise exception 'Kata sandi minimal 8 karakter' using errcode = '23514';
  end if;
  v_email := v_user || '@humas.local';
  if exists (select 1 from auth.users u where u.email = v_email)
     or exists (select 1 from public.akun a where a.nomor_induk = v_user) then
    raise exception 'Nomor induk sudah dipakai' using errcode = '23505';
  end if;

  v_id := gen_random_uuid();
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  ) values (
    '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated',
    v_email, extensions.crypt(p_sandi, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
  );
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_id, v_id::text,
          jsonb_build_object('sub', v_id::text, 'email', v_email), 'email', now(), now(), now());
  insert into public.akun (id, nama, peran, nomor_induk) values (v_id, trim(p_nama), p_peran, v_user);
  return v_id;
end;
$$;

-- Mengganti kata sandi; riwayat hanya mencatat penanda 'SANDI' (tanpa sandinya).
create or replace function public.app_akun_ganti_sandi(p_id uuid, p_sandi text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.app_peran() is distinct from 'admin' then
    raise exception 'Hanya admin yang boleh mengelola akun' using errcode = '42501';
  end if;
  if length(coalesce(p_sandi, '')) < 8 then
    raise exception 'Kata sandi minimal 8 karakter' using errcode = '23514';
  end if;
  if not exists (select 1 from public.akun a where a.id = p_id) then
    raise exception 'Akun tidak ditemukan' using errcode = '23503';
  end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_sandi, extensions.gen_salt('bf')), updated_at = now()
   where id = p_id;
  insert into public.jejak_audit (pelaku, pelaku_nama, aksi, tabel, baris_id, subjek)
  values (auth.uid(),
          coalesce((select a.nama from public.akun a where a.id = auth.uid()), ''),
          'SANDI', 'akun', p_id::text,
          coalesce((select a.nama from public.akun a where a.id = p_id), ''));
end;
$$;

-- Menghapus akun (auth.users; baris akun ikut terhapus). Ditolak bila akun
-- sendiri, masih wali kelas/pembimbing, atau tercatat pada kunjungan/kejadian.
create or replace function public.app_akun_hapus(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.app_peran() is distinct from 'admin' then
    raise exception 'Hanya admin yang boleh mengelola akun' using errcode = '42501';
  end if;
  if p_id = auth.uid() then
    raise exception 'Akun yang sedang dipakai tidak bisa dihapus' using errcode = '23514';
  end if;
  if not exists (select 1 from public.akun a where a.id = p_id) then
    raise exception 'Akun tidak ditemukan' using errcode = '23503';
  end if;
  if exists (select 1 from public.kelas k where k.wali_id = p_id)
     or exists (select 1 from public.pkl_penempatan x where x.guru_id = p_id) then
    raise exception 'Akun ini masih menjadi wali kelas atau pembimbing; alihkan dulu' using errcode = '23503';
  end if;
  if exists (select 1 from public.pkl_kunjungan kj where kj.guru_id = p_id)
     or exists (select 1 from public.pkl_kejadian kd where kd.guru_id = p_id) then
    raise exception 'Akun ini tercatat pada kunjungan atau kejadian, jadi tidak bisa dihapus' using errcode = '23503';
  end if;
  delete from auth.users where id = p_id;
end;
$$;

revoke all on function public.app_akun_buat(text, text, text, text) from public, anon;
revoke all on function public.app_akun_ganti_sandi(uuid, text) from public, anon;
revoke all on function public.app_akun_hapus(uuid) from public, anon;
grant execute on function public.app_akun_buat(text, text, text, text) to authenticated;
grant execute on function public.app_akun_ganti_sandi(uuid, text) to authenticated;
grant execute on function public.app_akun_hapus(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Progres PKL dan tabel kontrol
-- ---------------------------------------------------------------------

-- Progres hanya tiga tahap kunjungan (penerjunan, monitoring, penarikan) untuk
-- penempatan di tahun ajaran aktif. Admin: semua; guru: murid bimbingannya dan
-- murid di kelas yang ia walikan (hanya lihat). Dijaga di server.
create or replace function public.pkl_progres()
returns table (
  id uuid, murid_id uuid, nama text, kelas text, jurusan text,
  guru_id uuid, guru_nama text, tempat_nama text,
  hubungan text,
  penerjunan_tgl date, monitoring_jumlah int, monitoring_terakhir date, monitoring_maks int,
  penarikan_tgl date
)
language sql
stable
security definer
set search_path = public
as $$
  select x.id, x.murid_id, m.nama, k.nama, coalesce(m.jurusan, k.jurusan),
         x.guru_id, g.nama, t.nama,
         case
           when public.app_peran() = 'admin' then 'semua'
           when x.guru_id = auth.uid() and public.app_wali(x.kelas_id) then 'bimbingan+walas'
           when x.guru_id = auth.uid() then 'bimbingan'
           else 'walas'
         end,
         kj.penerjunan_tgl, coalesce(kj.monitoring_jumlah, 0)::int, kj.monitoring_terakhir,
         coalesce(mk.maks, 8)::int,
         kj.penarikan_tgl
  from public.pkl_penempatan x
  join public.murid m on m.id = x.murid_id
  join public.kelas k on k.id = x.kelas_id
  join public.tahun_ajaran ta on ta.id = k.tahun_ajaran_id and ta.aktif
  left join public.akun g on g.id = x.guru_id
  left join public.pkl_tempat t on t.id = x.tempat_id
  left join lateral (
    -- Pengaturan sudah divalidasi pemicu; CASE tetap menjaga cast hanya pada teks angka.
    select greatest(
             case when pk.pengaturan ->> 'maks_kunjungan' ~ '^[0-9]{1,4}$'
                  then (pk.pengaturan ->> 'maks_kunjungan')::int
                  else 10 end - 2,
             0) as maks
    from public.program_kelas pk
    join public.program p on p.id = pk.program_id
    where p.kode = 'pkl' and pk.kelas_id = x.kelas_id
    limit 1
  ) mk on true
  left join lateral (
    select min(v.tanggal) filter (where v.jenis = 'penerjunan') as penerjunan_tgl,
           count(*) filter (where v.jenis = 'monitoring')       as monitoring_jumlah,
           max(v.tanggal) filter (where v.jenis = 'monitoring') as monitoring_terakhir,
           max(v.tanggal) filter (where v.jenis = 'penarikan')  as penarikan_tgl
    from public.pkl_kunjungan v
    where v.penempatan_id = x.id
  ) kj on true
  where public.app_peran() = 'admin'
     or (public.app_peran() = 'guru' and (x.guru_id = auth.uid() or public.app_wali(x.kelas_id)))
  order by k.nama, m.nama
$$;

-- Tabel kontrol (bergaya spreadsheet): hanya kolom kontrol penempatan di tahun
-- ajaran aktif. Admin: semua; guru: hanya penempatan yang ia bimbing.
create or replace function public.pkl_tabel_kontrol()
returns table (
  id uuid, nama text, kelas text, jurusan text,
  guru_id uuid, guru_nama text, tempat_nama text,
  buku_jurnal text, tgl_ambil_jurnal date, status_pkl text, tgl_mulai_pkl date,
  penyerahan_resmi text, tgl_penyerahan date, mou text, ba text, bpjs text,
  kendala text, tindak_lanjut text, diperbarui_pada timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select x.id, m.nama, k.nama, coalesce(m.jurusan, k.jurusan),
         x.guru_id, g.nama, t.nama,
         x.buku_jurnal, x.tgl_ambil_jurnal, x.status_pkl, x.tgl_mulai_pkl,
         x.penyerahan_resmi, x.tgl_penyerahan, x.mou, x.ba, x.bpjs,
         x.kendala, x.tindak_lanjut, x.diperbarui_pada
  from public.pkl_penempatan x
  join public.murid m on m.id = x.murid_id
  join public.kelas k on k.id = x.kelas_id
  join public.tahun_ajaran ta on ta.id = k.tahun_ajaran_id and ta.aktif
  left join public.akun g on g.id = x.guru_id
  left join public.pkl_tempat t on t.id = x.tempat_id
  where public.app_peran() = 'admin'
     or (public.app_peran() = 'guru' and x.guru_id = auth.uid())
  order by k.nama, m.nama
$$;

revoke all on function public.pkl_progres() from public, anon;
revoke all on function public.pkl_tabel_kontrol() from public, anon;
grant execute on function public.pkl_progres() to authenticated;
grant execute on function public.pkl_tabel_kontrol() to authenticated;

-- ---------------------------------------------------------------------
-- Tautan DUDI bertoken
--   * token acak 192-bit; berlaku 1-60 hari (bawaan 14); bisa dicabut;
--     membuat tautan baru mencabut yang lama
--   * halaman publik hanya bisa memanggil pkl_dudi_ambil dan pkl_dudi_isi,
--     yang hanya membaca/mengubah isian DUDI (bukan nama tempat, bukan data murid)
--   * setiap pengisian tercatat di jejak_audit sebagai "DUDI (lewat tautan)"
-- ---------------------------------------------------------------------

-- Admin, atau guru yang membimbing murid di tempat itu.
create or replace function public.pkl_boleh_kelola_tempat(p_tempat uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.app_peran() = 'admin'
      or (public.app_peran() = 'guru'
          and exists (select 1 from public.pkl_penempatan x where x.tempat_id = p_tempat and x.guru_id = auth.uid()))
$$;

-- pkl_tempat_tautan: selain admin (pkl_tempat_tautan_admin di 03-pkl), guru yang boleh
-- mengelola tempat itu boleh membaca tautannya (status, kedaluwarsa). Dibuat di sini
-- karena memakai pkl_boleh_kelola_tempat. Menulis tetap lewat pkl_tautan_buat/cabut.
grant select on public.pkl_tempat_tautan to authenticated;

drop policy if exists pkl_tempat_tautan_guru_baca on public.pkl_tempat_tautan;
create policy pkl_tempat_tautan_guru_baca on public.pkl_tempat_tautan
  for select to authenticated
  using (public.pkl_boleh_kelola_tempat(tempat_id));

create or replace function public.pkl_tautan_buat(p_tempat uuid, p_hari int default 14)
returns table (token text, kedaluwarsa timestamptz)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_token text;
  v_batas timestamptz;
begin
  if not coalesce(public.pkl_boleh_kelola_tempat(p_tempat), false) then
    raise exception 'Anda tidak berhak membuat tautan untuk tempat ini' using errcode = '42501';
  end if;
  v_batas := now() + make_interval(days => greatest(1, least(coalesce(p_hari, 14), 60)));
  update public.pkl_tempat_tautan tt set dicabut = true where tt.tempat_id = p_tempat and not tt.dicabut;
  v_token := translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
  v_token := regexp_replace(v_token, '[^A-Za-z0-9_-]', '', 'g');
  insert into public.pkl_tempat_tautan (tempat_id, token, dibuat_oleh, kedaluwarsa)
  values (p_tempat, v_token, auth.uid(), v_batas);
  return query select v_token, v_batas;
end;
$$;

create or replace function public.pkl_tautan_cabut(p_tempat uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not coalesce(public.pkl_boleh_kelola_tempat(p_tempat), false) then
    raise exception 'Anda tidak berhak mencabut tautan tempat ini' using errcode = '42501';
  end if;
  update public.pkl_tempat_tautan tt set dicabut = true where tt.tempat_id = p_tempat and not tt.dicabut;
end;
$$;

-- Halaman publik DUDI: baca isian tempat lewat token yang berlaku.
create or replace function public.pkl_dudi_ambil(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v record;
begin
  select t.nama, t.alamat, t.kontak, t.pendamping, t.jabatan_pendamping, t.email, t.bidang_usaha, t.jam_kerja,
         tt.kedaluwarsa
    into v
    from public.pkl_tempat_tautan tt
    join public.pkl_tempat t on t.id = tt.tempat_id
   where tt.token = p_token and not tt.dicabut and tt.kedaluwarsa > now();
  if not found then
    raise exception 'Tautan tidak berlaku atau sudah kedaluwarsa' using errcode = 'P0002';
  end if;
  return to_jsonb(v);
end;
$$;

-- Halaman publik DUDI: isi data tempat lewat token yang berlaku (nama tempat tidak diubah).
create or replace function public.pkl_dudi_isi(
  p_token text, p_alamat text, p_kontak text, p_pendamping text,
  p_jabatan text, p_email text, p_bidang text, p_jam text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tautan uuid;
  v_tempat uuid;
begin
  select tt.id, tt.tempat_id into v_tautan, v_tempat
    from public.pkl_tempat_tautan tt
   where tt.token = p_token and not tt.dicabut and tt.kedaluwarsa > now();
  if not found then
    raise exception 'Tautan tidak berlaku atau sudah kedaluwarsa' using errcode = 'P0002';
  end if;
  if char_length(coalesce(p_alamat, '')) > 500 or char_length(coalesce(p_kontak, '')) > 120
     or char_length(coalesce(p_pendamping, '')) > 200 or char_length(coalesce(p_jabatan, '')) > 100
     or char_length(coalesce(p_email, '')) > 150 or char_length(coalesce(p_bidang, '')) > 200
     or char_length(coalesce(p_jam, '')) > 100 then
    raise exception 'Isian terlalu panjang' using errcode = '23514';
  end if;
  if coalesce(trim(p_email), '') <> '' and trim(p_email) !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Alamat email tidak sah' using errcode = '23514';
  end if;
  perform set_config('app.pelaku', 'DUDI (lewat tautan)', true);
  update public.pkl_tempat t set
    alamat = nullif(trim(p_alamat), ''), kontak = nullif(trim(p_kontak), ''), pendamping = nullif(trim(p_pendamping), ''),
    jabatan_pendamping = nullif(trim(p_jabatan), ''), email = nullif(trim(p_email), ''),
    bidang_usaha = nullif(trim(p_bidang), ''), jam_kerja = nullif(trim(p_jam), '')
   where t.id = v_tempat;
  update public.pkl_tempat_tautan tt set dipakai_pada = now() where tt.id = v_tautan;
end;
$$;

revoke all on function public.pkl_boleh_kelola_tempat(uuid) from public, anon;
revoke all on function public.pkl_tautan_buat(uuid, int) from public, anon;
revoke all on function public.pkl_tautan_cabut(uuid) from public, anon;
grant execute on function public.pkl_boleh_kelola_tempat(uuid) to authenticated;
grant execute on function public.pkl_tautan_buat(uuid, int) to authenticated;
grant execute on function public.pkl_tautan_cabut(uuid) to authenticated;

-- Hanya dua fungsi ini yang boleh dipanggil halaman publik (anon).
revoke all on function public.pkl_dudi_ambil(text) from public;
revoke all on function public.pkl_dudi_isi(text, text, text, text, text, text, text, text) from public;
grant execute on function public.pkl_dudi_ambil(text) to anon, authenticated;
grant execute on function public.pkl_dudi_isi(text, text, text, text, text, text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Pengelolaan murid dan pengaturan PKL oleh admin (satu transaksi per panggilan)
-- ---------------------------------------------------------------------

-- Menambah (p_murid_id null) atau memperbarui murid PKL: data murid, keanggotaan
-- kelas tahun ajaran aktif, dan penempatan beserta kolom kontrolnya.
-- p_guru null = tanpa penempatan. Kunci p_kontrol yang tidak ada dibiarkan.
create or replace function public.pkl_murid_simpan(
  p_murid_id uuid, p_nama text, p_nis text, p_jurusan text, p_kelas_id uuid,
  p_guru uuid, p_tempat uuid, p_kontrol jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_murid uuid := p_murid_id;
  v_ta    uuid;
  v_lama  uuid;
  v_pen   uuid;
  v_nama  text := trim(coalesce(p_nama, ''));
  v_nis   text := nullif(trim(coalesce(p_nis, '')), '');
  k       jsonb := coalesce(p_kontrol, '{}'::jsonb);
begin
  if public.app_peran() is distinct from 'admin' then
    raise exception 'Hanya admin yang dapat mengubah data murid' using errcode = '42501';
  end if;
  if v_nama = '' then
    raise exception 'Nama murid wajib diisi' using errcode = '23514';
  end if;
  select kl.tahun_ajaran_id into v_ta
    from public.kelas kl
    join public.tahun_ajaran ta on ta.id = kl.tahun_ajaran_id and ta.aktif
    join public.program_kelas pk on pk.kelas_id = kl.id and pk.aktif
    join public.program p on p.id = pk.program_id and p.kode = 'pkl'
   where kl.id = p_kelas_id;
  if v_ta is null then
    raise exception 'Kelas ini tidak menjalankan PKL di tahun ajaran aktif' using errcode = '23514';
  end if;
  if v_nis is not null and exists (
       select 1 from public.murid m where m.nis = v_nis and m.id is distinct from v_murid) then
    raise exception 'NIS sudah dipakai murid lain' using errcode = '23505';
  end if;

  if v_murid is null then
    insert into public.murid (nama, nis, jurusan)
    values (v_nama, v_nis, nullif(trim(coalesce(p_jurusan, '')), ''))
    returning id into v_murid;
  else
    update public.murid m
       set nama = v_nama, nis = v_nis, jurusan = nullif(trim(coalesce(p_jurusan, '')), '')
     where m.id = v_murid;
    if not found then
      raise exception 'Murid tidak ditemukan' using errcode = 'P0002';
    end if;
  end if;

  select kk.kelas_id into v_lama
    from public.keanggotaan_kelas kk
   where kk.murid_id = v_murid and kk.tahun_ajaran_id = v_ta;
  if v_lama is null then
    insert into public.keanggotaan_kelas (murid_id, kelas_id, tahun_ajaran_id)
    values (v_murid, p_kelas_id, v_ta);
  elsif v_lama <> p_kelas_id then
    -- penempatan ikut pindah lewat on update cascade
    update public.keanggotaan_kelas kk set kelas_id = p_kelas_id
     where kk.murid_id = v_murid and kk.tahun_ajaran_id = v_ta;
  end if;

  select x.id into v_pen
    from public.pkl_penempatan x
   where x.murid_id = v_murid and x.kelas_id = p_kelas_id;
  if p_guru is null then
    if v_pen is not null then
      raise exception 'Pembimbing tidak boleh dikosongkan; pindahkan ke pembimbing lain' using errcode = '23514';
    end if;
    return v_murid;
  end if;
  if v_pen is null then
    insert into public.pkl_penempatan (murid_id, kelas_id, guru_id)
    values (v_murid, p_kelas_id, p_guru)
    returning id into v_pen;
  end if;

  update public.pkl_penempatan x set
    guru_id          = p_guru,
    tempat_id        = p_tempat,
    buku_jurnal      = case when k ? 'buku_jurnal'      then nullif(k->>'buku_jurnal', '')            else x.buku_jurnal end,
    tgl_ambil_jurnal = case when k ? 'tgl_ambil_jurnal' then nullif(k->>'tgl_ambil_jurnal', '')::date else x.tgl_ambil_jurnal end,
    status_pkl       = case when k ? 'status_pkl'       then nullif(k->>'status_pkl', '')             else x.status_pkl end,
    tgl_mulai_pkl    = case when k ? 'tgl_mulai_pkl'    then nullif(k->>'tgl_mulai_pkl', '')::date    else x.tgl_mulai_pkl end,
    penyerahan_resmi = case when k ? 'penyerahan_resmi' then nullif(k->>'penyerahan_resmi', '')       else x.penyerahan_resmi end,
    tgl_penyerahan   = case when k ? 'tgl_penyerahan'   then nullif(k->>'tgl_penyerahan', '')::date   else x.tgl_penyerahan end,
    mou              = case when k ? 'mou'              then nullif(k->>'mou', '')                    else x.mou end,
    ba               = case when k ? 'ba'               then nullif(k->>'ba', '')                     else x.ba end,
    bpjs             = case when k ? 'bpjs'             then nullif(k->>'bpjs', '')                   else x.bpjs end,
    kendala          = case when k ? 'kendala'          then nullif(k->>'kendala', '')                else x.kendala end,
    tindak_lanjut    = case when k ? 'tindak_lanjut'    then nullif(k->>'tindak_lanjut', '')          else x.tindak_lanjut end
   where x.id = v_pen;
  return v_murid;
end;
$$;

-- Menghapus murid dari tahun ajaran aktif: penempatan (kunjungan dan kejadian ikut),
-- keanggotaan kelas, lalu data murid bila tidak punya keanggotaan tahun lain.
create or replace function public.pkl_murid_hapus(p_murid_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ta uuid;
begin
  if public.app_peran() is distinct from 'admin' then
    raise exception 'Hanya admin yang dapat menghapus murid' using errcode = '42501';
  end if;
  select ta.id into v_ta from public.tahun_ajaran ta where ta.aktif;
  delete from public.pkl_penempatan x
   where x.murid_id = p_murid_id
     and x.kelas_id in (select kl.id from public.kelas kl where kl.tahun_ajaran_id = v_ta);
  delete from public.keanggotaan_kelas kk
   where kk.murid_id = p_murid_id and kk.tahun_ajaran_id = v_ta;
  if not found then
    raise exception 'Murid tidak ditemukan di tahun ajaran aktif' using errcode = 'P0002';
  end if;
  delete from public.murid m
   where m.id = p_murid_id
     and not exists (select 1 from public.keanggotaan_kelas kk where kk.murid_id = p_murid_id);
end;
$$;

-- Memindahkan (atau menetapkan) pembimbing untuk beberapa murid tahun ajaran aktif.
create or replace function public.pkl_pindah_pembimbing(p_murid_ids uuid[], p_guru uuid)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_murid uuid;
  v_kelas uuid;
  n       int := 0;
begin
  if public.app_peran() is distinct from 'admin' then
    raise exception 'Hanya admin yang dapat memindahkan murid' using errcode = '42501';
  end if;
  if not exists (select 1 from public.akun a where a.id = p_guru and a.peran = 'guru') then
    raise exception 'Pembimbing harus akun guru' using errcode = '23514';
  end if;
  for v_murid in select distinct u.id from unnest(p_murid_ids) as u(id) loop
    select kk.kelas_id into v_kelas
      from public.keanggotaan_kelas kk
      join public.tahun_ajaran ta on ta.id = kk.tahun_ajaran_id and ta.aktif
      join public.program_kelas pk on pk.kelas_id = kk.kelas_id and pk.aktif
      join public.program p on p.id = pk.program_id and p.kode = 'pkl'
     where kk.murid_id = v_murid;
    if v_kelas is null then
      raise exception 'Ada murid yang bukan anggota kelas PKL tahun ajaran aktif' using errcode = '23514';
    end if;
    update public.pkl_penempatan x set guru_id = p_guru
     where x.murid_id = v_murid and x.kelas_id = v_kelas;
    if not found then
      insert into public.pkl_penempatan (murid_id, kelas_id, guru_id) values (v_murid, v_kelas, p_guru);
    end if;
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Menyimpan masa PKL, batas kunjungan, dan jadwal untuk satu kelas (p_kelas_id)
-- atau semua kelas PKL tahun ajaran aktif (p_kelas_id null). -> jumlah kelas.
-- p_jadwal: kunci jadwal_penerjunan_mulai/selesai, jadwal_penarikan_mulai/selesai.
-- p_monitoring: [{"urutan":1,"mulai":"...","selesai":"..."}] menggantikan yang lama.
create or replace function public.pkl_pengaturan_simpan(
  p_kelas_id uuid, p_mulai date, p_selesai date, p_maks int, p_jadwal jsonb, p_monitoring jsonb)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  j jsonb := coalesce(p_jadwal, '{}'::jsonb);
  n int := 0;
begin
  if public.app_peran() is distinct from 'admin' then
    raise exception 'Hanya admin yang dapat mengubah pengaturan PKL' using errcode = '42501';
  end if;
  if p_mulai is null or p_selesai is null or p_selesai <= p_mulai then
    raise exception 'Tanggal selesai harus setelah tanggal mulai' using errcode = '23514';
  end if;
  if p_maks is null or p_maks < 3 or p_maks > 50 then
    raise exception 'Maks. kunjungan PKL harus 3 sampai 50' using errcode = '23514';
  end if;
  for r in
    select pk.program_id, pk.kelas_id
      from public.program_kelas pk
      join public.program p on p.id = pk.program_id and p.kode = 'pkl'
      join public.kelas kl on kl.id = pk.kelas_id
      join public.tahun_ajaran ta on ta.id = kl.tahun_ajaran_id and ta.aktif
     where pk.aktif and (p_kelas_id is null or pk.kelas_id = p_kelas_id)
  loop
    update public.program_kelas pk set
      mulai = p_mulai,
      selesai = p_selesai,
      pengaturan = (pk.pengaturan - array['jadwal_penerjunan_mulai', 'jadwal_penerjunan_selesai',
                                          'jadwal_penarikan_mulai', 'jadwal_penarikan_selesai'])
        || jsonb_build_object('maks_kunjungan', p_maks)
        || jsonb_strip_nulls(jsonb_build_object(
             'jadwal_penerjunan_mulai',   nullif(j->>'jadwal_penerjunan_mulai', ''),
             'jadwal_penerjunan_selesai', nullif(j->>'jadwal_penerjunan_selesai', ''),
             'jadwal_penarikan_mulai',    nullif(j->>'jadwal_penarikan_mulai', ''),
             'jadwal_penarikan_selesai',  nullif(j->>'jadwal_penarikan_selesai', '')))
     where pk.program_id = r.program_id and pk.kelas_id = r.kelas_id;
    delete from public.pkl_jadwal pj where pj.kelas_id = r.kelas_id;
    insert into public.pkl_jadwal (kelas_id, urutan, mulai, selesai)
    select r.kelas_id, (e->>'urutan')::smallint, (e->>'mulai')::date, (e->>'selesai')::date
      from jsonb_array_elements(coalesce(p_monitoring, '[]'::jsonb)) as e;
    n := n + 1;
  end loop;
  if n = 0 then
    raise exception 'Belum ada kelas PKL di tahun ajaran aktif' using errcode = 'P0002';
  end if;
  return n;
end;
$$;

revoke all on function public.pkl_murid_simpan(uuid, text, text, text, uuid, uuid, uuid, jsonb) from public, anon;
revoke all on function public.pkl_murid_hapus(uuid) from public, anon;
revoke all on function public.pkl_pindah_pembimbing(uuid[], uuid) from public, anon;
revoke all on function public.pkl_pengaturan_simpan(uuid, date, date, int, jsonb, jsonb) from public, anon;
grant execute on function public.pkl_murid_simpan(uuid, text, text, text, uuid, uuid, uuid, jsonb) to authenticated;
grant execute on function public.pkl_murid_hapus(uuid) to authenticated;
grant execute on function public.pkl_pindah_pembimbing(uuid[], uuid) to authenticated;
grant execute on function public.pkl_pengaturan_simpan(uuid, date, date, int, jsonb, jsonb) to authenticated;
