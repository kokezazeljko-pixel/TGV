-- Denmark: Rejseplanen GTFS (timetable, CC BY 4.0, https://www.rejseplanen.info/labs/GTFS.zip), loaded nightly by
-- ingest/sync-schedule.mjs (COUNTRY=dk) in GitHub Actions. Trains: IC, IC Lyn (ICL), EuroCity (ECE), Railjet (ČD, Praha–København)
-- and Snälltåget. Real-time data: SIRI-ET from Vejdirektoratets Dataudveksleren, see 20261223_denmark_live.sql.

-- country checks allow dk
alter table public.trains drop constraint trains_country_check, add constraint trains_country_check check (country = any (array['fr','ch','be','nl','lu','es','pt','de','at','pl','dk']));
alter table public.alerts drop constraint alerts_country_check, add constraint alerts_country_check check (country = any (array['fr','ch','be','nl','lu','es','pt','de','at','pl','dk']));
alter table public.profiles drop constraint profiles_home_country_ok, add constraint profiles_home_country_ok check (home_country is null or home_country = any (array['fr','ch','be','nl','lu','es','pt','de','at','pl','dk']));

-- DSB Rejsetidsgaranti: IC and IC Lyn from 30 minutes (50 %, 75 % from 60, 100 % from 90); same as lib/certificate.js
create or replace function public.refund_threshold(p_country text, p_type text)
 returns integer language sql immutable as $function$
  select case
    when p_country = 'fr' and p_type in ('TGV INOUI','Intercités','IC') then 30   -- SNCF Garantie G30
    when p_country = 'nl' and p_type in ('IC','ICD','SPR','Sprinter') then 30     -- NS Geld terug bij vertraging
    when p_country = 'dk' and p_type in ('IC','ICL') then 30                      -- DSB Rejsetidsgaranti
    else 60 end
$function$;
