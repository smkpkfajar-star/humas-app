-- ==========================================================================
-- Migrasi data DUDI: isian tambahan tempat PKL + tautan agar DUDI melengkapi datanya sendiri
-- (tanpa akun). Jalankan di Supabase -> SQL Editor, SETELAH migrasi-tempat-guru.sql dan
-- migrasi-audit.sql. Aman diulang.
--
-- Keamanan tautan:
--   * token acak 192-bit; tabel tautan hanya terbaca admin dan pembimbing tempat itu
--   * berlaku 1-60 hari (bawaan 14) dan bisa dicabut kapan saja; membuat tautan baru
--     mencabut yang lama
--   * halaman publik hanya bisa memanggil dua fungsi di bawah (dudi_ambil, dudi_isi) yang
--     hanya membaca/mengubah isian DUDI (bukan nama tempat, bukan data murid)
--   * setiap pengisian tercatat di riwayat perubahan sebagai "DUDI (lewat tautan)"
-- ==========================================================================

-- ---------- Isian tambahan tempat PKL ----------
alter table public.tempat_pkl add column if not exists jabatan_pendamping text;
alter table public.tempat_pkl add column if not exists email text;
alter table public.tempat_pkl add column if not exists bidang_usaha text;
alter table public.tempat_pkl add column if not exists jam_kerja text;

alter table public.tempat_pkl drop constraint if exists tempat_teks_ck;
alter table public.tempat_pkl add constraint tempat_teks_ck check (
  coalesce(char_length(alamat), 0) <= 500 and coalesce(char_length(kontak), 0) <= 120
  and coalesce(char_length(pendamping), 0) <= 200 and coalesce(char_length(jabatan_pendamping), 0) <= 100
  and coalesce(char_length(email), 0) <= 150 and coalesce(char_length(bidang_usaha), 0) <= 200
  and coalesce(char_length(jam_kerja), 0) <= 100
) not valid;

-- ---------- Tabel tautan ----------
create table if not exists public.tempat_tautan (
  id           uuid primary key default gen_random_uuid(),
  tempat_id    uuid not null references public.tempat_pkl (id) on delete cascade,
  token        text not null unique,
  dibuat_oleh  uuid references public.profil (id) on delete set null,
  dibuat_pada  timestamptz not null default now(),
  kedaluwarsa  timestamptz not null,
  dicabut      boolean not null default false,
  dipakai_pada timestamptz
);
create index if not exists tempat_tautan_tempat_idx on public.tempat_tautan (tempat_id, dibuat_pada desc);

-- Siapa yang boleh mengelola tautan sebuah tempat: admin, atau pembimbing yang punya murid di sana.
create or replace function public.boleh_kelola_tempat(p_tempat uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.peran_saya() = 'admin'
      or (public.peran_saya() = 'pembimbing'
          and exists (select 1 from public.siswa s where s.tempat_id = p_tempat and s.pembimbing_id = auth.uid()))
$$;

alter table public.tempat_tautan enable row level security;
revoke all on public.tempat_tautan from anon, authenticated;
grant select on public.tempat_tautan to authenticated;
drop policy if exists tautan_baca on public.tempat_tautan;
create policy tautan_baca on public.tempat_tautan for select to authenticated
  using (public.boleh_kelola_tempat(tempat_id));

-- ---------- Membuat dan mencabut tautan (admin / pembimbing tempat itu) ----------
create or replace function public.tautan_dudi_buat(p_tempat uuid, p_hari int default 14)
returns table (token text, kedaluwarsa timestamptz)
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_token text;
  v_batas timestamptz;
begin
  if not public.boleh_kelola_tempat(p_tempat) then
    raise exception 'Anda tidak berhak membuat tautan untuk tempat ini' using errcode = '42501';
  end if;
  v_batas := now() + make_interval(days => greatest(1, least(coalesce(p_hari, 14), 60)));
  update public.tempat_tautan t set dicabut = true where t.tempat_id = p_tempat and not t.dicabut;
  v_token := translate(encode(gen_random_bytes(24), 'base64'), '+/=', '-_');
  v_token := regexp_replace(v_token, '[^A-Za-z0-9_-]', '', 'g');
  insert into public.tempat_tautan (tempat_id, token, dibuat_oleh, kedaluwarsa)
  values (p_tempat, v_token, auth.uid(), v_batas);
  return query select v_token, v_batas;
end $$;

create or replace function public.tautan_dudi_cabut(p_tempat uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.boleh_kelola_tempat(p_tempat) then
    raise exception 'Anda tidak berhak mencabut tautan tempat ini' using errcode = '42501';
  end if;
  update public.tempat_tautan t set dicabut = true where t.tempat_id = p_tempat and not t.dicabut;
end $$;

-- ---------- Halaman publik DUDI: baca dan isi lewat token ----------
create or replace function public.dudi_ambil(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v record;
begin
  select t.nama, t.alamat, t.kontak, t.pendamping, t.jabatan_pendamping, t.email, t.bidang_usaha, t.jam_kerja, tt.kedaluwarsa
    into v
    from public.tempat_tautan tt join public.tempat_pkl t on t.id = tt.tempat_id
   where tt.token = p_token and not tt.dicabut and tt.kedaluwarsa > now();
  if not found then
    raise exception 'Tautan tidak berlaku atau sudah kedaluwarsa' using errcode = 'P0002';
  end if;
  return to_jsonb(v);
end $$;

create or replace function public.dudi_isi(
  p_token text, p_alamat text, p_kontak text, p_pendamping text,
  p_jabatan text, p_email text, p_bidang text, p_jam text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_tautan uuid;
  v_tempat uuid;
begin
  select tt.id, tt.tempat_id into v_tautan, v_tempat
    from public.tempat_tautan tt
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
  perform set_config('pkl.pelaku', 'DUDI (lewat tautan)', true);
  update public.tempat_pkl set
    alamat = nullif(trim(p_alamat), ''), kontak = nullif(trim(p_kontak), ''), pendamping = nullif(trim(p_pendamping), ''),
    jabatan_pendamping = nullif(trim(p_jabatan), ''), email = nullif(trim(p_email), ''),
    bidang_usaha = nullif(trim(p_bidang), ''), jam_kerja = nullif(trim(p_jam), '')
   where id = v_tempat;
  update public.tempat_tautan set dipakai_pada = now() where id = v_tautan;
end $$;

revoke all on function public.dudi_ambil(text), public.dudi_isi(text, text, text, text, text, text, text, text) from public;
grant execute on function public.dudi_ambil(text), public.dudi_isi(text, text, text, text, text, text, text, text) to anon, authenticated;
revoke all on function public.tautan_dudi_buat(uuid, int), public.tautan_dudi_cabut(uuid), public.boleh_kelola_tempat(uuid) from public, anon;
grant execute on function public.tautan_dudi_buat(uuid, int), public.tautan_dudi_cabut(uuid), public.boleh_kelola_tempat(uuid) to authenticated;

-- ---------- Riwayat: pengisian lewat tautan tercatat sebagai "DUDI (lewat tautan)" ----------
create or replace function public.catat_audit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  lama jsonb;
  baru jsonb;
  baris jsonb;
  beda jsonb := '{}'::jsonb;
  k text;
  abaikan text[] := array['diperbarui_pada', 'diperbarui_oleh', 'diubah_pada', 'dibuat_pada', 'isi'];
  nama_pelaku text;
  subj text;
begin
  if tg_op = 'DELETE' then baris := to_jsonb(old); else baris := to_jsonb(new); end if;
  baris := baris - 'isi';

  if tg_op = 'UPDATE' then
    lama := to_jsonb(old);
    baru := to_jsonb(new);
    for k in select jsonb_object_keys(baru) loop
      if not (k = any (abaikan)) and (lama -> k) is distinct from (baru -> k) then
        beda := beda || jsonb_build_object(k, jsonb_build_array(lama -> k, baru -> k));
      end if;
    end loop;
    if beda = '{}'::jsonb then return null; end if;
  end if;

  select nama into nama_pelaku from public.profil where id = auth.uid();
  subj := case tg_table_name
    when 'siswa' then baris ->> 'nama'
    when 'tempat_pkl' then baris ->> 'nama'
    when 'profil' then baris ->> 'nama'
    when 'kunjungan' then (select nama from public.siswa where id = (baris ->> 'siswa_id')::uuid)
    when 'log_kejadian' then (select nama from public.siswa where id = (baris ->> 'siswa_id')::uuid)
    when 'laporan' then (select nama from public.profil where id = (baris ->> 'siswa_id')::uuid)
    when 'pkl_periode' then 'Masa PKL'
    else ''
  end;

  insert into public.audit_log (pelaku, pelaku_nama, aksi, tabel, baris_id, subjek, perubahan, data)
  values (
    auth.uid(),
    coalesce(nama_pelaku, case when auth.uid() is null
                               then coalesce(nullif(current_setting('pkl.pelaku', true), ''), 'SQL Editor / sistem')
                               else '' end),
    tg_op, tg_table_name, baris ->> 'id', coalesce(subj, ''),
    case when tg_op = 'UPDATE' then beda end,
    case when tg_op = 'UPDATE' then null else baris end
  );
  return null;
end $$;
