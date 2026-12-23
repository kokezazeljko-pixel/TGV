-- 23.12.2026
-- 1) Danska: "3B" (deo koloseka 3, Esbjerg) kad je voz blizu postaje "3": isti kolosek, nije promena perona
do $do$
declare d text := pg_get_functiondef('public.dk_rt_rows'::regproc); n text;
begin
  n := replace(d, $a$nullif(trim(coalesce(e.v->>'DeparturePlatformName', e.v->>'ArrivalPlatformName', '')), '')$a$,
    $b$nullif(regexp_replace(trim(coalesce(e.v->>'DeparturePlatformName', e.v->>'ArrivalPlatformName', '')), '^(\d+)[A-Z]$', '\1'), '')$b$);
  if n <> d then execute n; end if;
end $do$;
-- 2) sirove danske poruke uživo se čuvaju 8 dana (kašnjenja i statistika su u trains / *_stats)
select cron.schedule('dk-live-clean', '25 4 * * *', $$delete from public.dk_live where service_date < (now() at time zone 'Europe/Copenhagen')::date - 8$$);
-- 3) FlixTrain je od decembra i u gtfs.de (bez broja, engleska imena): svaki je bio dva puta. Naši dolaze iz Flixovog
--    reda vožnje (id ..._de_FLX...), pa se red iz gtfs.de ne upisuje.
-- 4) Freiburg je imao dva imena u Nemačkoj ("Freiburg Hbf" iz gtfs.de, "Freiburg (Breisgau) Hbf" od Flixa i DB): sada jedno.
--    Zato se i stanica u de_hubs zove "Freiburg Hbf" (station ostaje DB ime), pa se poklapa i tamo gde do sada nije.
do $do$
declare d text := pg_get_functiondef('public.fix_stop_names'::regproc); n text;
begin
  n := replace(d, $a$  s := new.stops::text;
$a$, $b$  if new.country = 'de' and new.type = 'FLX' and new.id not like '%\_de\_FLX%' then return null; end if; -- twin from gtfs.de
  s := new.stops::text;
  if new.country = 'de' then
    s := replace(s, '"Freiburg (Breisgau) Hbf"', '"Freiburg Hbf"');
    if new.origin = 'Freiburg (Breisgau) Hbf' then new.origin := 'Freiburg Hbf'; end if;
    if new.destination = 'Freiburg (Breisgau) Hbf' then new.destination := 'Freiburg Hbf'; end if;
  end if;
$b$);
  if n = d then raise exception 'place not found'; end if;
  if position('twin from gtfs.de' in d) = 0 then execute n; end if;
end $do$;
update public.de_hubs set name = 'Freiburg Hbf' where name = 'Freiburg(Breisgau) Hbf';
delete from public.trains where country = 'de' and type = 'FLX' and id not like '%\_de\_FLX%';
update public.trains set stops = stops where country = 'de' and stops::text like '%"Freiburg (Breisgau) Hbf"%';
