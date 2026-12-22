-- gtfs.de lists border points ("Emmerich(Gr)", "Flensburg(Gr)", "Schöna(Gr)", "Kehl(Gr)") as stops: places where a train only
-- crosses the border. An ICE to Amsterdam seemed to call at Emmerich, every EuroCity to Praha at Schöna. They are left out
-- when a German train is written: only in the middle of a trip and without waiting time; the real stations stay.
create or replace function public.drop_border_points(p_stops jsonb)
returns jsonb language sql immutable as $$
  select jsonb_agg(e order by o)
  from jsonb_array_elements(p_stops) with ordinality a(e, o)
  where not (o > 1 and o < jsonb_array_length(p_stops) and coalesce(e->>'arr' = e->>'dep', false) and exists (
    select 1 from (values ('Emmerich', 51.9012, 6.1377), ('Flensburg', 54.8148, 9.3632), ('Schöna', 50.8601, 14.2221), ('Kehl', 48.5756, 7.8011)) p(n, la, lo)
    where e->>'name' = p.n and abs((e->>'lat')::numeric - p.la) < 0.0008 and abs((e->>'lon')::numeric - p.lo) < 0.002))
$$;

-- called from the trigger function of 20261129_stop_names_all.sql, which also gets a few more clean names
do $do$
declare d text := pg_get_functiondef('public.fix_stop_names'::regproc); n text;
begin
  if position('drop_border_points' in d) = 0 then
    n := replace(d, '  if new.origin !~', E'  if new.country = ''de'' and s ~ ''"(Emmerich|Flensburg|Schöna|Kehl)"'' then new.stops := public.drop_border_points(new.stops); end if;\n  if new.origin !~');
    if n = d then raise exception 'fix_stop_names: place not found'; end if;
    execute n; d := n;
  end if;
  if position('Hauptbahnhof, Düsseldorf' in d) = 0 then
    n := replace(d, '"Trier, Süd": "Trier Süd",', '"Trier, Süd": "Trier Süd",
    "Hauptbahnhof, Düsseldorf": "Düsseldorf Hbf",
    "Spandau Seegefelder Str., Berlin": "Berlin-Spandau",
    "Charlottenburg Bahnhof Stuttgarter Pl., Berlin": "Berlin-Charlottenburg",
    "ZOB EV-Halt, Prenzlau": "Prenzlau",
    "Linz Hauptbahnhof": "Linz Hbf",
    "Graz Hauptbahnhof": "Graz Hbf",');
    if n = d then raise exception 'fix_stop_names: place not found'; end if;
    execute n;
  end if;
end $do$;

-- rows already written: an update runs the trigger
update public.trains set stops = stops where stops::text ~ '"(Emmerich|Flensburg|Schöna|Kehl|Hauptbahnhof, Düsseldorf|Spandau Seegefelder Str., Berlin|Charlottenburg Bahnhof Stuttgarter Pl., Berlin|ZOB EV-Halt, Prenzlau|Linz Hauptbahnhof|Graz Hauptbahnhof)"';
