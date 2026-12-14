-- Applied in Supabase on 2026-12-14 (this file documents it).
-- Poland: PKP PLK Open Railway Data (pdp-api.plk-sa.pl), key in the Vault as plk_api_key (Standard: 500 calls/hour, 5,000/day).
-- Edge function sync-pl: ?kind=schedule (PKP Intercity timetable for today and tomorrow) and ?kind=rt (delays per station,
-- status X = cancelled). Train ids: <date>_pl_<orderId>, trip_id <scheduleId>:<orderId>.

-- the key, only for the service role (the Edge function)
create or replace function public.plk_key()
returns text language sql stable security definer set search_path to 'public', 'vault' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'plk_api_key' limit 1;
$$;
revoke all on function public.plk_key() from public, anon, authenticated;
grant execute on function public.plk_key() to service_role;

-- country checks allow pl
alter table public.trains drop constraint trains_country_check, add constraint trains_country_check check (country = any (array['fr','ch','be','nl','lu','es','pt','de','at','pl']));
alter table public.alerts drop constraint alerts_country_check, add constraint alerts_country_check check (country = any (array['fr','ch','be','nl','lu','es','pt','de','at','pl']));
alter table public.profiles drop constraint profiles_home_country_ok, add constraint profiles_home_country_ok check (home_country is null or home_country = any (array['fr','ch','be','nl','lu','es','pt','de','at','pl']));

-- cron (applied when Poland went live):
--   pl-schedule  '35 2 * * *'   sync-pl?kind=schedule   (timetable once a night)
--   pl-rt        '*/3 * * * *'  sync-pl?kind=rt         (delays every 3 minutes, about 60 calls an hour)
