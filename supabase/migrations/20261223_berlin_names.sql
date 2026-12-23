-- 23.12.2026: Berlin sa jednim imenom po stanici.
-- "Berlin Hbf (tief)" (donji nivo) = Berlin Hbf; "Berlin Spandau" = "Berlin-Spandau"; "Berlin Wannsee" = "Berlin-Wannsee".
-- 1) okidač za sve nove redove iz Nemačke
do $do$
declare d text := pg_get_functiondef('public.fix_stop_names'::regproc); n text; o text; g text; add_ text := '';
begin
  if position('Berlin Hbf (tief)' in d) > 0 then return; end if;
  foreach o in array array['Berlin Hbf (tief)', 'Berlin Spandau', 'Berlin Wannsee'] loop
    g := case o when 'Berlin Hbf (tief)' then 'Berlin Hbf' else replace(o, ' ', '-') end;
    add_ := add_ || format(E'    s := replace(s, %L, %L);\n    if new.origin = %L then new.origin := %L; end if;\n    if new.destination = %L then new.destination := %L; end if;\n',
                           '"' || o || '"', '"' || g || '"', o, g, o, g);
  end loop;
  n := replace(d, E'    s := replace(s, ''"Freiburg (Breisgau) Hbf"'', ''"Freiburg Hbf"'');\n', E'    s := replace(s, ''"Freiburg (Breisgau) Hbf"'', ''"Freiburg Hbf"'');\n' || add_);
  if n = d then raise exception 'place not found'; end if;
  execute n;
end $do$;
-- 2) DB vodi donji nivo kao posebnu stanicu: bez nje ~145 vozova dnevno nema DB podatke za Berlin Hbf.
--    Ime sa crticom daje isti ključ (berlinhbf) kao "Berlin Hbf"; eva se nalazi po polju station (name je primarni ključ).
insert into public.de_hubs (name, station, eva, prio) values ('Berlin-Hbf', 'Berlin Hbf (tief)', '8098160', 1) on conflict (name) do nothing;
-- 3) postojeći redovi
update public.trains set stops = stops where country = 'de' and stops::text ~ '"Berlin (Hbf \(tief\)|Spandau|Wannsee)"';
-- 4) stare stranice stanica više nisu u spisku (inače ostaju još 30 dana)
do $do$
declare d text := pg_get_functiondef('public.station_page_list'::regproc); n text;
begin
  if position('FlixTrain' in d) > 0 then return; end if;
  n := replace(d, $a$and s.name !~* '(fronti$a$, $b$and s.name !~ '(\(FlixTrain\)|^Berlin Hbf \(tief\)|^Berlin Spandau)$' and s.name !~* '(fronti$b$);
  if n = d then raise exception 'place not found'; end if;
  execute n;
end $do$;
select public.refresh_station_stats();
select public.refresh_route_pairs();
