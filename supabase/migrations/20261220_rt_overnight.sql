-- Applied in Supabase on 2026-12-20 (this file documents it).
-- rt_candidates: a train whose times wrap past midnight without going over 24:00 (Polish timetable: "18:35" ... "08:48")
-- was never a candidate, because its end came out before its start. Night trains, EN, MP to Ukraine and evening trains
-- arriving after midnight had no live data (about 40 Polish trains a day). GTFS countries write 25:10 etc. and are unchanged.
create or replace function public.rt_candidates(p_country text)
 returns table(id text, trip_id text, service_date date, delay_min integer, cancelled boolean, stops jsonb)
 language sql stable security definer set search_path to 'public' as $function$
  with d as (select (now() at time zone 'Europe/Paris')::date as today),
  secs0 as (
    select t.*,
      public.gtfs_secs(coalesce(t.stops->0->>'dep', t.stops->0->>'arr', t.dep)) as s0,
      public.gtfs_secs(coalesce(t.stops->(-1)->>'arr', t.stops->(-1)->>'dep', t.arr)) as s1raw
    from public.trains t, d
    where t.country = p_country and t.service_date in (d.today - 1, d.today)
  ), secs as (
    select s.*, case when s.s1raw < s.s0 then s.s1raw + 86400 else s.s1raw end as s1 from secs0 s
  )
  select s.id, s.trip_id, s.service_date, s.delay_min, s.cancelled,
    (select jsonb_agg(jsonb_build_array(e->'seq', e->'id', e->'arr', e->'dep', coalesce(e->'delay', '0'::jsonb), coalesce(e->'skipped', 'false'::jsonb), e->'pf', e->'st') order by o)
       from jsonb_array_elements(s.stops) with ordinality as a(e, o)) as stops
  from secs s
  where now() between (s.service_date::timestamp at time zone 'Europe/Paris') + make_interval(secs => s.s0 - 3600)
                  and (s.service_date::timestamp at time zone 'Europe/Paris') + make_interval(secs => s.s1 + 7200 + coalesce(s.delay_min, 0) * 60);
$function$;
