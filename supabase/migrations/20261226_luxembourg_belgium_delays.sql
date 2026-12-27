-- Applied on 26.12.2026 (four steps, joined here).

-- Trains from Belgium and France that end in Luxembourg have no live data in the Luxembourg feed (a departure board),
-- but the same train is in our Belgian / French data with its delay. Rows filled this way carry rt_source = 'xb'.
create or replace function public.lu_neighbour_rows(p_from date, p_to date, p_ahead integer default 10800)
returns table(id text, number text, service_date date, src text, delay_min integer, cancelled boolean, d jsonb)
language sql stable security definer set search_path to 'public' as $function$
  with l as (
    select t.* from public.trains t
    where t.country = 'lu' and t.service_date between p_from and p_to and t.type in ('IC', 'TGV') and t.destination = 'Luxembourg'
      and left(t.stops->0->>'id', 4) <> '0002'  -- starts abroad
      and (t.rt_updated_at is null or t.rt_source = 'xb')
      and (t.service_date::timestamp at time zone 'Europe/Luxembourg') + make_interval(secs => public.gtfs_secs(t.stops->0->>'dep')) <= now() + make_interval(secs => p_ahead)
  ), m as (
    select distinct on (l.id) l.id, l.number, l.service_date, l.stops, o.country || ' ' || o.type || ' ' || o.number as src, o.stops as ostops, o.cancelled as oc,
           coalesce((o.stops->-1->>'delay')::int, o.delay_min, 0) as od
    from l join public.trains o on o.service_date = l.service_date and o.rt_updated_at is not null
     and ((l.type = 'IC' and o.country = 'be' and o.number = l.number)
       or (l.type = 'TGV' and o.country = 'fr' and o.type like 'TGV%' and o.number ~ '^\d+$' and l.number ~ '^\d+$' and abs(o.number::int - l.number::int) <= 1))
     and abs((o.stops->-1->>'lat')::float8 - 49.6) < 0.02 and abs((o.stops->-1->>'lon')::float8 - 6.134) < 0.02
     and abs(public.gtfs_secs(o.stops->-1->>'arr') - public.gtfs_secs(l.stops->-1->>'arr')) <= 360
    order by l.id, abs(public.gtfs_secs(o.stops->-1->>'arr') - public.gtfs_secs(l.stops->-1->>'arr')), o.id
  )
  select m.id, m.number, m.service_date, m.src, m.od, coalesce(m.oc, false),
    (select jsonb_agg(jsonb_build_array(coalesce(s.delay, 0), s.skipped) order by s.o) from (
       select a.o,
         -- the same stop in the other timetable; a border point it does not have takes the delay of the stop before (else of the arrival)
         coalesce(x.delay, (select (b.e->>'delay')::int from jsonb_array_elements(m.ostops) with ordinality b(e, i)
                             where public.gtfs_secs(coalesce(b.e->>'dep', b.e->>'arr')) <= public.gtfs_secs(coalesce(a.e->>'arr', a.e->>'dep')) order by b.i desc limit 1), m.od) as delay,
         coalesce(x.skipped, false) as skipped
       from jsonb_array_elements(m.stops) with ordinality a(e, o)
       left join lateral (select (b.e->>'delay')::int as delay, coalesce((b.e->>'skipped')::boolean, false) as skipped from jsonb_array_elements(m.ostops) with ordinality b(e, i)
                           where abs((b.e->>'lat')::float8 - (a.e->>'lat')::float8) < 0.01 and abs((b.e->>'lon')::float8 - (a.e->>'lon')::float8) < 0.015 order by b.i desc limit 1) x on true) s)
  from m;
$function$;
revoke execute on function public.lu_neighbour_rows(date, date, integer) from public, anon, authenticated;

do $do$
declare d text := pg_get_functiondef('public.lu_neighbour_rows(date,date,integer)'::regprocedure); n text;
begin
  -- the Belgian feed sends 0 for Luxembourg when it does not know (IC 5320 on 22.12.2026: 26 min late there, 0 in the
  -- Belgian data; IC 2120 on 24.12.: +12 at Arlon, 0 twenty minutes later): then the delay at the last Belgian stop counts
  n := replace(d, $a$coalesce((o.stops->-1->>'delay')::int, o.delay_min, 0) as od$a$,
    $b$case when o.country = 'be' and coalesce((o.stops->-1->>'delay')::int, 0) = 0 then coalesce((o.stops->-2->>'delay')::int, 0) else coalesce((o.stops->-1->>'delay')::int, o.delay_min, 0) end as od$b$);
  n := replace(n, $a$jsonb_build_array(coalesce(s.delay, 0), s.skipped)$a$, $b$jsonb_build_array(case when s.o = jsonb_array_length(m.stops) then m.od else coalesce(s.delay, 0) end, s.skipped)$b$);
  if n = d or position('m.od else' in n) = 0 or position('->-2' in n) = 0 then raise exception 'place not found'; end if;
  execute n;
end $do$;

create or replace function public.lu_from_neighbours(p_from date default null, p_to date default null)
returns integer language plpgsql security definer set search_path to 'public' as $function$
declare today date := (now() at time zone 'Europe/Luxembourg')::date; p jsonb; ids text[]; n integer;
begin
  select jsonb_agg(jsonb_build_object('id', r.id, 'delay_min', r.delay_min, 'cancelled', r.cancelled, 'd', r.d)), array_agg(r.id)
    into p, ids from public.lu_neighbour_rows(coalesce(p_from, today - 1), coalesce(p_to, today)) r;
  if p is null then return 0; end if;
  n := public.apply_rt_delays(p);
  update public.trains t set rt_source = 'xb' where t.id = any(ids) and t.rt_updated_at is not null and t.rt_source is distinct from 'xb';
  return n;
end $function$;
revoke execute on function public.lu_from_neighbours(date, date) from public, anon, authenticated;

-- The Belgian feed sends 0 for the stops in Luxembourg when it does not know the delay (IC 5304 on 23.12.2026: 14 min late in
-- Ettelbruck, 0 in the Belgian data). At those stops: the delay of the same train in the Luxembourg data when it has one;
-- a train that ends in Luxembourg and is not in it keeps the delay of its last Belgian stop.
create or replace function public.be_lu_stops(p_number text, p_date date, p_stops jsonb)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
declare lu jsonb; r jsonb; k integer := jsonb_array_length(p_stops);
begin
  if p_stops::text !~ '\(LU\)"' then return p_stops; end if;
  select l.stops into lu from public.trains l
   where l.country = 'lu' and l.number = p_number and l.service_date = p_date and l.rt_updated_at is not null and l.rt_source is distinct from 'xb' limit 1;
  select jsonb_agg(case when s.n > 0 and s.n is distinct from s.old then jsonb_set(s.v, '{delay}', to_jsonb(s.n)) else s.v end order by s.o) into r
  from (select a.v, a.o, coalesce((a.v->>'delay')::int, 0) as old,
          case when a.v->>'name' !~ '\(LU\)$' then 0
               when lu is not null then coalesce((select (x.w->>'delay')::int from jsonb_array_elements(lu) x(w)
                      where abs((x.w->>'lat')::float8 - (a.v->>'lat')::float8) < 0.01 and abs((x.w->>'lon')::float8 - (a.v->>'lon')::float8) < 0.015 limit 1), 0)
               when a.o = k and k > 1 and coalesce((a.v->>'delay')::int, 0) = 0 then coalesce((p_stops->(k - 2)->>'delay')::int, 0)
               else 0 end as n
        from jsonb_array_elements(p_stops) with ordinality a(v, o)) s;
  return coalesce(r, p_stops);
end $function$;

create or replace function public.be_lu_fix() returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare s jsonb; x jsonb; base timestamptz; d integer;
begin
  if new.rt_updated_at is null or new.cancelled then return new; end if;
  s := public.be_lu_stops(new.number, new.service_date, new.stops);
  if s = new.stops then return new; end if;
  new.stops := s;
  -- the delay shown for the train: at its next stop, or at the last one after the arrival (as in sync-realtime)
  base := ((new.service_date::timestamp + interval '12 hours') at time zone 'Europe/Brussels') - interval '12 hours';
  d := (s->-1->>'delay')::int;
  for x in select v from jsonb_array_elements(s) with ordinality q(v, o) order by o loop
    if coalesce((x->>'skipped')::boolean, false) then continue; end if;
    if base + make_interval(secs => public.gtfs_secs(coalesce(x->>'arr', x->>'dep')) + 60 * coalesce((x->>'delay')::int, 0)) >= now() then d := (x->>'delay')::int; exit; end if;
  end loop;
  new.delay_min := coalesce(d, new.delay_min);
  return new;
end $function$;
revoke execute on function public.be_lu_stops(text, date, jsonb) from public, anon, authenticated;
revoke execute on function public.be_lu_fix() from public, anon, authenticated;

drop trigger if exists trains_be_lu_fix on public.trains;
create trigger trains_be_lu_fix before update of stops on public.trains for each row when (new.country = 'be' and new.rt_updated_at is not null) execute function public.be_lu_fix();
-- every 2 minutes: Belgian / French delays for trains that end in Luxembourg, Luxembourg delays for the Belgian trains running now
create or replace function public.lu_be_refresh() returns integer language plpgsql security definer set search_path to 'public' as $function$
declare a integer; b integer; today date := (now() at time zone 'Europe/Luxembourg')::date;
begin
  a := public.lu_from_neighbours();
  update public.trains t set stops = t.stops
   where t.country = 'be' and t.service_date between today - 1 and today and t.rt_updated_at > now() - interval '18 hours' and not t.cancelled
     and t.stops::text ~ '\(LU\)"' and public.be_lu_stops(t.number, t.service_date, t.stops) <> t.stops;
  get diagnostics b = row_count;
  return a + b;
end $function$;
revoke execute on function public.lu_be_refresh() from public, anon, authenticated;
select cron.schedule('lu-be-xb', '1-59/2 * * * *', $$select public.lu_be_refresh()$$);
