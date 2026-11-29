-- Stop names from gtfs.de that read like bus stops ("Bahnhof Ostseite, Jüterbog") get the station's name (29.11.2026).
-- They showed up as is on train pages and in the station menu ("Bahnhof Ostseite, Jüterbog" under B). The names are
-- fixed when a German train is written (sync-de), so every page, list and statistic gets the clean name; more
-- names can be added to the list. Cheap: a row is only rewritten when its text contains one of the raw names.
create or replace function public.de_fix_stop_names()
returns trigger language plpgsql as $$
declare
  fix constant jsonb := '{"Bahnhof Ostseite, Jüterbog": "Jüterbog"}';
  raw text; good text; s text;
begin
  s := new.stops::text;
  for raw, good in select key, value #>> '{}' from jsonb_each(fix) loop
    if position(raw in s) > 0 then s := replace(s, to_jsonb(raw)::text, to_jsonb(good)::text); end if;
    if new.origin = raw then new.origin := good; end if;
    if new.destination = raw then new.destination := good; end if;
  end loop;
  if s <> new.stops::text then new.stops := s::jsonb; end if;
  return new;
end $$;

create or replace trigger trains_de_fix_stop_names before insert or update on public.trains
  for each row when (new.country = 'de') execute function public.de_fix_stop_names();

-- rows already written: an update runs the trigger
update public.trains set stops = stops where country = 'de' and stops::text like '%Bahnhof Ostseite, Jüterbog%';
