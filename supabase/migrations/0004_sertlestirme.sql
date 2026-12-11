-- 0004: güvenlik sertleştirmesi (11 Ara 2026, yayın öncesi denetim). Supabase > SQL Editor'da bir kez çalıştırılır.
-- Mevcut verilere dokunmaz; tekrar çalıştırılabilir.

-- 1) Deneme başlangıcı gelecekte bir tarih olamaz (değiştirilmiş uygulama "2099" yazıp sonsuz deneme alamasın).
--    İlk yazılan değer korunur (0001'deki kural); yeni satırda da gelecek tarih şimdiye çekilir.
create or replace function public.keep_trial_start() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.trial_started_at is not null then
    new.trial_started_at := old.trial_started_at;
  elsif new.trial_started_at is not null and new.trial_started_at > now() then
    new.trial_started_at := now();
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists keep_trial_start on public.user_state;
create trigger keep_trial_start before insert or update on public.user_state for each row execute function public.keep_trial_start();

-- 2) Fincan sınırı yalnız YENİ fincanı engeller: sınırdaki kullanıcı mevcut fincanlarını düzenleyip eşitleyebilsin
--    (upsert güncellemeye dönse de "before insert" çalışır). security definer gereksiz.
create or replace function public.limit_cups() returns trigger language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.cups where user_id = new.user_id and id = new.id)
     and (select count(*) from public.cups where user_id = new.user_id) >= 20000 then
    raise exception 'fincan sınırı';
  end if;
  return new;
end $$;

-- 3) Gereksiz yetkiler (savunma derinliği): TRUNCATE satır kurallarını aşar; uygulama kullanmıyor.
revoke truncate, references, trigger on public.cups, public.user_state from authenticated, anon;
revoke execute on function public.server_now() from public, anon;
grant execute on function public.server_now() to authenticated;
