-- Cupped hesap altyapısı (docs/GIRIS_PLANI.md). Supabase > SQL Editor'a yapıştırıp bir kez çalıştırılır.
-- Her kullanıcı yalnız kendi verisini okur/yazar (RLS). Toplu istatistik ayrı "stats" şemasında; uygulamaya açık değil.

-- 1) Fincanlar: telefondaki CupEntry olduğu gibi (jsonb). Silinen fincan "deleted" ile işaretlenir (diğer cihazlara da yansısın).
create table if not exists public.cups (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  data jsonb not null,
  cup_at timestamptz not null,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists cups_user_updated on public.cups (user_id, updated_at);

-- 2) Kullanıcı durumu: profil (damak tipi), sayaçlar, istatistik bayrakları, ayarlar, deneme başlangıcı.
create table if not exists public.user_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  profile jsonb,
  metrics jsonb,
  settings jsonb,
  counters jsonb,
  trial_started_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.cups enable row level security;
alter table public.user_state enable row level security;

drop policy if exists "kendi fincanlari" on public.cups;
create policy "kendi fincanlari" on public.cups for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "kendi durumu" on public.user_state;
create policy "kendi durumu" on public.user_state for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Yalnız giriş yapmış kullanıcıya erişim (anon hiçbir şey göremez)
revoke all on public.cups, public.user_state from anon;
grant select, insert, update, delete on public.cups, public.user_state to authenticated;

-- Deneme başlangıcı bir kez yazılır, geri alınamaz (deneme sıfırlanamasın)
create or replace function public.keep_trial_start() returns trigger language plpgsql as $$
begin
  if old.trial_started_at is not null then new.trial_started_at := old.trial_started_at; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists keep_trial_start on public.user_state;
create trigger keep_trial_start before update on public.user_state for each row execute function public.keep_trial_start();

-- 3) Fotoğraflar: özel kova, yol = <kullanıcı kimliği>/<dosya>.jpg
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

drop policy if exists "kendi fotograflari okur" on storage.objects;
create policy "kendi fotograflari okur" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "kendi fotograflarini yukler" on storage.objects;
create policy "kendi fotograflarini yukler" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "kendi fotograflarini gunceller" on storage.objects;
create policy "kendi fotograflarini gunceller" on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "kendi fotograflarini siler" on storage.objects;
create policy "kendi fotograflarini siler" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 4) Hesabı sil (Apple zorunlu): uygulama önce fotoğrafları siler, sonra bunu çağırır. Tüm satırlar cascade ile gider.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'giris yok'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- 5) Toplu istatistik (yalnız sayılar; 10 kişiden küçük gruplar gösterilmez). Uygulamaya açık değil: Supabase panelinden bakılır.
create schema if not exists stats;
revoke all on schema stats from public, anon, authenticated;

create or replace view stats.ozet as
select
  (select count(*) from auth.users) as kullanici,
  (select count(*) from public.cups where not deleted) as fincan,
  (select count(distinct user_id) from public.cups where not deleted and cup_at > now() - interval '7 days') as son7gun_aktif,
  (select count(distinct user_id) from public.cups where not deleted and cup_at > now() - interval '30 days') as son30gun_aktif;

create or replace view stats.yontem as
select data->>'method' as yontem, count(*) as fincan, count(distinct user_id) as kisi
from public.cups where not deleted
group by 1 having count(distinct user_id) >= 10 order by 2 desc;

create or replace view stats.mekan_turu as
select data->>'venueKind' as tur, count(*) as fincan, count(distinct user_id) as kisi
from public.cups where not deleted
group by 1 having count(distinct user_id) >= 10 order by 2 desc;

create or replace view stats.saat as
select extract(hour from cup_at at time zone 'Europe/Istanbul')::int as saat, count(*) as fincan
from public.cups where not deleted
group by 1 having count(distinct user_id) >= 10 order by 1;

create or replace view stats.kisi_basi_fincan as
select case when n = 1 then '1' when n <= 5 then '2-5' when n <= 20 then '6-20' when n <= 100 then '21-100' else '100+' end as fincan_sayisi,
  count(*) as kisi
from (select user_id, count(*) as n from public.cups where not deleted group by user_id) t
group by 1 having count(*) >= 10;
