-- ==========================================================================
-- Uji RLS untuk login pembimbing PKL.
-- Jalankan SETELAH supabase/schema.sql, di SQL Editor Supabase (sebagai postgres).
-- Semua data uji dibatalkan di akhir (rollback). Hasil: baris "PASS"/"FAIL" di
-- tab Messages/Results. Tidak boleh ada satu pun "FAIL".
-- ==========================================================================
begin;

create or replace function pg_temp.cek(label text, ok boolean) returns void
language plpgsql as $$
begin
  raise notice '% : %', case when ok then 'PASS' else 'FAIL' end, label;
end $$;

-- Akun uji: admin, pembimbing A & B, siswa S1 (milik A) & S2 (milik B)
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a0', 'admin@pkl.humas.local'),
  ('00000000-0000-0000-0000-0000000000a1', 'pema@pkl.humas.local'),
  ('00000000-0000-0000-0000-0000000000a2', 'pemb@pkl.humas.local'),
  ('00000000-0000-0000-0000-0000000000b1', 's1@pkl.humas.local'),
  ('00000000-0000-0000-0000-0000000000b2', 's2@pkl.humas.local');
insert into public.profil (id, nama, peran, nomor_induk) values
  ('00000000-0000-0000-0000-0000000000a0', 'Admin',   'admin',      'ADM'),
  ('00000000-0000-0000-0000-0000000000a1', 'Pem A',   'pembimbing', 'PA'),
  ('00000000-0000-0000-0000-0000000000a2', 'Pem B',   'pembimbing', 'PB'),
  ('00000000-0000-0000-0000-0000000000b1', 'Siswa 1', 'siswa',      'S1'),
  ('00000000-0000-0000-0000-0000000000b2', 'Siswa 2', 'siswa',      'S2');
insert into public.bimbingan (siswa_id, pembimbing_id) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a2');
insert into public.laporan (id, siswa_id, isi, status) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', '{"a":1}', 'draf'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000b2', '{"a":2}', 'dikirim');

-- (a) Siswa tidak bisa mengubah perannya sendiri
do $$
declare n int; p text;
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true);
  set local role authenticated;
  begin
    update public.profil set peran = 'pembimbing' where id = '00000000-0000-0000-0000-0000000000b1';
    get diagnostics n = row_count;
  exception when others then n := 0;
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  select peran into p from public.profil where id = '00000000-0000-0000-0000-0000000000b1';
  perform pg_temp.cek('(a) siswa tidak bisa naik peran', n = 0 and p = 'siswa');
end $$;

-- (b) Pembimbing A hanya melihat laporan siswa bimbingannya
do $$
declare n_lain int; n_sendiri int;
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true);
  set local role authenticated;
  select count(*) into n_lain    from public.laporan where siswa_id = '00000000-0000-0000-0000-0000000000b2';
  select count(*) into n_sendiri from public.laporan where siswa_id = '00000000-0000-0000-0000-0000000000b1';
  reset role;
  perform set_config('request.jwt.claims', '', true);
  perform pg_temp.cek('(b) pembimbing A tidak melihat laporan S2', n_lain = 0);
  perform pg_temp.cek('(b) pembimbing A melihat laporan S1',       n_sendiri = 1);
end $$;

-- (c) Siswa tidak bisa menyetujui laporannya sendiri
do $$
declare ditolak boolean := false;
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true);
  set local role authenticated;
  begin
    update public.laporan set status = 'disetujui' where id = '00000000-0000-0000-0000-0000000000c1';
  exception when others then ditolak := true;
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  perform pg_temp.cek('(c) siswa tidak bisa set disetujui', ditolak);
end $$;

-- (d) Siswa tidak bisa mengedit laporan yang sudah disetujui
do $$
declare n int;
begin
  update public.laporan set status = 'disetujui' where id = '00000000-0000-0000-0000-0000000000c1';
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true);
  set local role authenticated;
  begin
    update public.laporan set isi = '{"x":1}' where id = '00000000-0000-0000-0000-0000000000c1';
    get diagnostics n = row_count;
  exception when others then n := 0;
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  update public.laporan set status = 'draf' where id = '00000000-0000-0000-0000-0000000000c1';
  perform pg_temp.cek('(d) siswa tidak bisa edit saat disetujui', n = 0);
end $$;

-- (e) Pembimbing A: dikirim -> perlu_revisi boleh; ke draf tidak boleh
do $$
declare n int; ditolak boolean := false;
begin
  update public.laporan set status = 'dikirim' where id = '00000000-0000-0000-0000-0000000000c1';
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true);
  set local role authenticated;
  update public.laporan set status = 'perlu_revisi' where id = '00000000-0000-0000-0000-0000000000c1';
  get diagnostics n = row_count;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  perform pg_temp.cek('(e) pembimbing boleh minta revisi', n = 1);

  update public.laporan set status = 'dikirim' where id = '00000000-0000-0000-0000-0000000000c1';
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true);
  set local role authenticated;
  begin
    update public.laporan set status = 'draf' where id = '00000000-0000-0000-0000-0000000000c1';
  exception when others then ditolak := true;
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  perform pg_temp.cek('(e) pembimbing tidak boleh set draf', ditolak);
end $$;

-- (f) Pembimbing A tidak bisa mencatat pada laporan S2
do $$
declare ditolak boolean := false;
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true);
  set local role authenticated;
  begin
    insert into public.catatan (laporan_id, pembimbing_id, isi)
    values ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000a1', 'x');
  exception when others then ditolak := true;
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  perform pg_temp.cek('(f) catatan pada laporan siswa lain ditolak', ditolak);
end $$;

-- (g) Isi laporan di atas 2 MB ditolak
do $$
declare ditolak boolean := false;
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true);
  set local role authenticated;
  begin
    update public.laporan set status = 'draf', isi = to_jsonb(repeat('x', 3000000))
    where id = '00000000-0000-0000-0000-0000000000c1';
  exception when others then ditolak := true;
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  perform pg_temp.cek('(g) isi > 2 MB ditolak', ditolak);
end $$;

-- (h) Pembimbing tidak bisa mengubah isi laporan
do $$
declare ditolak boolean := false;
begin
  update public.laporan set status = 'dikirim' where id = '00000000-0000-0000-0000-0000000000c1';
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true);
  set local role authenticated;
  begin
    update public.laporan set status = 'perlu_revisi', isi = '{"palsu":true}'
    where id = '00000000-0000-0000-0000-0000000000c1';
  exception when others then ditolak := true;
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  perform pg_temp.cek('(h) pembimbing tidak bisa ubah isi', ditolak);
end $$;

-- (i) Pengguna anonim tidak melihat apa pun
do $$
declare n int := 0;
begin
  set local role anon;
  begin
    select count(*) into n from public.profil;
  exception when others then n := 0;
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  perform pg_temp.cek('(i) anon tidak melihat profil', n = 0);
end $$;

rollback;
