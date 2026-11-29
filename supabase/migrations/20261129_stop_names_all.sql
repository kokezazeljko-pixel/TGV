-- Odd stop names from the operators' data get a clean name when a train is written (29.11.2026), in every country:
--  * names from a list: bus-stop style or "st" endings from gtfs.de, "Town, Gare SNCF" from CFL, "St.Poelten" from SNCB…
--  * names written all in capitals (SNCF data for stations abroad: "MILANO PORTA GARIBALDI", "GIRONA", "MEER-GRENS"):
--    "Milano Porta Garibaldi", "Girona", "Meer-Grens".
-- Not renamed on purpose: "Berlin Hbf (tief)" is DB's own name for the lower level, and the German live data finds
-- its trains by that name. Delays are matched by name only for Germany (main stations, normalised: "Augsburg
-- Hauptbahnhof" = "Augsburg Hbf"); the other countries use the trip and stop ids.
-- Cheap: a row is only rewritten when its text contains one of the listed names or a capitalised name.
create or replace function public.fix_stop_names()
returns trigger language plpgsql as $$
declare
  fix constant jsonb := '{
    "Bahnhof Ostseite, Jüterbog": "Jüterbog",
    "Augsburg Hauptbahnhof": "Augsburg Hbf",
    "Padborg st": "Padborg",
    "Koebenhavns Lufthavn st": "Københavns Lufthavn",
    "St.Poelten Hbf": "St. Pölten Hbf",
    "QUEVY-FRONTIERE": "Quévy-Frontière",
    "ERQUELINNES-FRONTIERE": "Erquelinnes-Frontière",
    "Hettange-Grande, Gare SNCF": "Hettange-Grande",
    "Arlon, Sterpenich-Frontière": "Sterpenich-Frontière",
    "Trier, Süd": "Trier Süd",
    "Dudelange, Gare-Burange": "Dudelange-Burange"
  }';
  caps constant text := '"name": "[^a-z"]*[A-Z]{4,}[^a-z"]*"';
  raw text; good text; s text;
begin
  s := new.stops::text;
  for raw, good in select key, value #>> '{}' from jsonb_each(fix) loop
    if position(raw in s) > 0 then s := replace(s, to_jsonb(raw)::text, to_jsonb(good)::text); end if;
    if new.origin = raw then new.origin := good; end if;
    if new.destination = raw then new.destination := good; end if;
  end loop;
  if s ~ caps then
    select jsonb_agg(case when e ? 'name' and e->>'name' !~ '[a-z]' and e->>'name' ~ '[A-Z]{4,}'
                          then jsonb_set(e, '{name}', to_jsonb(initcap(lower(e->>'name')))) else e end order by i)
      into new.stops from jsonb_array_elements(s::jsonb) with ordinality as a(e, i);
  elsif s <> new.stops::text then new.stops := s::jsonb;
  end if;
  if new.origin !~ '[a-z]' and new.origin ~ '[A-Z]{4,}' then new.origin := initcap(lower(new.origin)); end if;
  if new.destination !~ '[a-z]' and new.destination ~ '[A-Z]{4,}' then new.destination := initcap(lower(new.destination)); end if;
  return new;
end $$;

-- replaces the German-only trigger of 20261129_de_stop_names.sql
alter table public.trains disable trigger trains_de_fix_stop_names;
create or replace trigger trains_fix_stop_names before insert or update on public.trains
  for each row execute function public.fix_stop_names();

-- rows already written: an update runs the trigger (2,156 rows on 29.11.2026)
update public.trains set stops = stops
 where stops::text ~ '"name": "[^a-z"]*[A-Z]{4,}[^a-z"]*"'
    or stops::text ~ '(Augsburg Hauptbahnhof|Padborg st|Koebenhavns Lufthavn st|St\.Poelten Hbf|Hettange-Grande, Gare SNCF|Arlon, Sterpenich-Fronti|Trier, Süd|Dudelange, Gare-Burange)'
    or origin ~ '^[^a-z]*[A-Z]{4,}[^a-z]*$' or destination ~ '^[^a-z]*[A-Z]{4,}[^a-z]*$';

-- station pages keep their figures under the new name; "Augsburg Hauptbahnhof" was a second page of Augsburg Hbf and
-- leaves the list (its address and Hettange-Grande's old one are redirected in next.config.mjs)
update public.station_stats set name = case name when 'Hettange-Grande, Gare SNCF' then 'Hettange-Grande' when 'Trier, Süd' then 'Trier Süd' when 'MEER-GRENS' then 'Meer-Grens' end
 where name in ('Hettange-Grande, Gare SNCF', 'Trier, Süd', 'MEER-GRENS');
update public.station_stats set refreshed = refreshed - interval '60 days' where country = 'de' and name = 'Augsburg Hauptbahnhof';
