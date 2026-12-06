-- 0003 (6 Ara): boyut sınırları. Supabase > SQL Editor'da bir kez çalıştırılır.
-- Bir kullanıcı (değiştirilmiş uygulamayla) çok büyük kayıt gönderip depolama masrafı çıkaramasın.
-- Normal bir fincan ~1-2 KB (not en fazla 500 harf); sınırlar bunun çok üstünde. Var olan satırlara dokunulmaz (not valid).
alter table public.cups drop constraint if exists cups_data_size;
alter table public.cups add constraint cups_data_size check (pg_column_size(data) <= 32768) not valid;
alter table public.user_state drop constraint if exists user_state_size;
alter table public.user_state add constraint user_state_size
  check (coalesce(pg_column_size(profile), 0) + coalesce(pg_column_size(metrics), 0)
       + coalesce(pg_column_size(settings), 0) + coalesce(pg_column_size(counters), 0) <= 262144) not valid;

-- Kullanıcı başına en fazla 20.000 fincan (yedekten içe aktarma sınırıyla aynı)
create or replace function public.limit_cups() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.cups where user_id = new.user_id) >= 20000 then
    raise exception 'fincan sınırı';
  end if;
  return new;
end $$;
drop trigger if exists cups_limit on public.cups;
create trigger cups_limit before insert on public.cups for each row execute function public.limit_cups();
