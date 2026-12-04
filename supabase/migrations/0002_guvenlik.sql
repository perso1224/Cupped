-- 0002 (4 Ara): denetim düzeltmeleri. Supabase > SQL Editor'da bir kez çalıştırılır.
-- 1) Kullanıcı kendi user_state satırını SİLEMEZ (silip yeniden oluşturunca deneme başlangıcı sıfırlanıyordu).
--    Satır yalnız hesap silinince (auth.users cascade) gider.
drop policy if exists "kendi durumu" on public.user_state;
drop policy if exists "kendi durumu okur" on public.user_state;
drop policy if exists "kendi durumunu ekler" on public.user_state;
drop policy if exists "kendi durumunu gunceller" on public.user_state;
create policy "kendi durumu okur" on public.user_state for select to authenticated using ((select auth.uid()) = user_id);
create policy "kendi durumunu ekler" on public.user_state for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "kendi durumunu gunceller" on public.user_state for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke delete on public.user_state from authenticated;

-- 2) updated_at sunucu saatiyle yazılır (eşitleme yalnız değişenleri çeker; telefon saatine güvenilmez)
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists cups_touch on public.cups;
create trigger cups_touch before insert or update on public.cups for each row execute function public.touch_updated_at();

-- 3) Eşitleme için sunucu saati (son çekilen anı güvenle tutmak için)
create or replace function public.server_now() returns timestamptz language sql stable as $$ select now() $$;
grant execute on function public.server_now() to authenticated;
