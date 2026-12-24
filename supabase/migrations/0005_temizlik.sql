-- 0005 (13 Ara gece denetimi) — HENÜZ ÇALIŞTIRILMADI. Supabase > SQL Editor'da bir kez çalıştırılır; tekrar çalıştırmak zararsız.
-- Uygulamanın davranışını değiştirmez; yalnız kötüye kullanıma ve küçük tutarsızlıklara karşı.

-- 1) Fincan sınırı 0004'teki gibi kalır (24 Ara).

-- 2) Fincan kimliği makul uzunlukta (uygulama ~12 karakter üretir). Var olan satırlar denetlenmez.
alter table public.cups drop constraint if exists cups_id_length;
alter table public.cups add constraint cups_id_length check (length(id) <= 64) not valid;

-- 3) Supabase denetleyicisinin uyardığı sabit olmayan search_path.
alter function public.touch_updated_at() set search_path = '';
alter function public.server_now() set search_path = '';
