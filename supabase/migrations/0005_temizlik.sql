-- 0005 (13 Ara gece denetimi) — HENÜZ ÇALIŞTIRILMADI. Supabase > SQL Editor'da bir kez çalıştırılır; tekrar çalıştırmak zararsız.
-- Uygulamanın davranışını değiştirmez; yalnız kötüye kullanıma ve küçük tutarsızlıklara karşı.

-- 1) Fincan sınırı yalnız silinmemiş fincanları sayar ("silindi" işaretli satırlar yeni fincanı engellemesin).
create or replace function public.limit_cups() returns trigger language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.cups where user_id = new.user_id and id = new.id)
     and (select count(*) from public.cups where user_id = new.user_id and not deleted) >= 20000 then
    raise exception 'fincan sınırı';
  end if;
  return new;
end $$;

-- 2) Fincan kimliği makul uzunlukta (uygulama ~12 karakter üretir). Var olan satırlar denetlenmez.
alter table public.cups drop constraint if exists cups_id_length;
alter table public.cups add constraint cups_id_length check (length(id) <= 64) not valid;

-- 3) Supabase denetleyicisinin uyardığı sabit olmayan search_path.
alter function public.touch_updated_at() set search_path = '';
alter function public.server_now() set search_path = '';
