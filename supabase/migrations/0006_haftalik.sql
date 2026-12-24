-- 0006 (24 Ara) — HENÜZ ÇALIŞTIRILMADI. Supabase > SQL Editor'da bir kez çalıştırılır; tekrar çalıştırmak zararsız.
-- Yayından sonra her pazartesi bakılacak sayılar. Yalnız okuma; uygulamaya açık değil, tek kişi görünmez:
-- gizlilik sayfasındaki söz gereği 10 kişiden küçük gruplar hiç gösterilmez.
--
-- Bakmak için:  select * from stats.haftalik;   ve   select * from stats.genel;

-- Kişi başına (yalnız aşağıdaki toplamlar için; doğrudan bakılmaz)
create or replace view stats._kisi as
with f as (
  select user_id, min(cup_at) as ilk from public.cups where not deleted group by user_id
)
select
  f.user_id,
  f.ilk,
  (select count(*) from public.cups c where c.user_id = f.user_id and not c.deleted and c.cup_at < f.ilk + interval '7 days') as ilk_hafta_fincan,
  exists (select 1 from public.cups c where c.user_id = f.user_id and not c.deleted
          and c.cup_at >= f.ilk + interval '7 days' and c.cup_at < f.ilk + interval '14 days') as hafta2,
  exists (select 1 from public.cups c where c.user_id = f.user_id and not c.deleted
          and c.cup_at >= f.ilk + interval '21 days' and c.cup_at < f.ilk + interval '28 days') as hafta4,
  coalesce((select sum(case when jsonb_typeof(v.value) = 'number' then (v.value)::text::numeric else 0 end)
            from public.user_state s,
                 jsonb_each(case when jsonb_typeof(s.metrics->'sharesCompleted') = 'object' then s.metrics->'sharesCompleted' else '{}'::jsonb end) v
            where s.user_id = f.user_id), 0) > 0 as paylasti
from f;

-- İlk fincanın haftasına göre: o hafta başlayanların yüzde kaçı devam etti? Süresi dolmayan sütun boş (null) kalır.
create or replace view stats.haftalik as
select
  date_trunc('week', ilk at time zone 'Europe/Istanbul')::date as baslangic_haftasi,
  count(*) as kisi,
  case when count(*) filter (where ilk < now() - interval '7 days') >= 10 then
    round(100.0 * count(*) filter (where ilk_hafta_fincan >= 3 and ilk < now() - interval '7 days') / count(*) filter (where ilk < now() - interval '7 days')) end as ilk_hafta_3_fincan_yuzde,
  case when count(*) filter (where ilk < now() - interval '14 days') >= 10 then
    round(100.0 * count(*) filter (where hafta2 and ilk < now() - interval '14 days') / count(*) filter (where ilk < now() - interval '14 days')) end as hafta2_yuzde,
  case when count(*) filter (where ilk < now() - interval '28 days') >= 10 then
    round(100.0 * count(*) filter (where hafta4 and ilk < now() - interval '28 days') / count(*) filter (where ilk < now() - interval '28 days')) end as hafta4_yuzde,
  round(100.0 * count(*) filter (where paylasti) / count(*)) as paylasan_yuzde
from stats._kisi
group by 1 having count(*) >= 10 order by 1 desc;

-- Hepsi birlikte (haftalık gruplar 10 kişiye ulaşmadan önce)
create or replace view stats.genel as
select
  count(*) as fincan_ekleyen_kisi,
  case when count(*) filter (where ilk < now() - interval '7 days') >= 10 then
    round(100.0 * count(*) filter (where ilk_hafta_fincan >= 3 and ilk < now() - interval '7 days') / count(*) filter (where ilk < now() - interval '7 days')) end as ilk_hafta_3_fincan_yuzde,
  case when count(*) filter (where ilk < now() - interval '14 days') >= 10 then
    round(100.0 * count(*) filter (where hafta2 and ilk < now() - interval '14 days') / count(*) filter (where ilk < now() - interval '14 days')) end as hafta2_yuzde,
  case when count(*) filter (where ilk < now() - interval '28 days') >= 10 then
    round(100.0 * count(*) filter (where hafta4 and ilk < now() - interval '28 days') / count(*) filter (where ilk < now() - interval '28 days')) end as hafta4_yuzde,
  case when count(*) >= 10 then round(100.0 * count(*) filter (where paylasti) / count(*)) end as paylasan_yuzde
from stats._kisi;

revoke all on all tables in schema stats from public, anon, authenticated;
