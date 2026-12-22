-- Denmark live: dk_live (filled by sync-dk from SIRI-ET) -> trains, with platforms.

-- Trains to update, with the feed's times cut down to what is needed (minutes late, cancelled here, platform)
create or replace function public.dk_rt_rows()
 returns table(id text, service_date date, stops jsonb, live jsonb, names jsonb, de jsonb)
 language sql stable security definer set search_path to 'public'
as $function$
  select c.id, c.service_date, c.stops,
    (select jsonb_object_agg(e.k, jsonb_build_array(
        round(extract(epoch from (e.v->>'ExpectedArrivalTime')::timestamptz - (e.v->>'AimedArrivalTime')::timestamptz) / 60),
        round(extract(epoch from (e.v->>'ExpectedDepartureTime')::timestamptz - (e.v->>'AimedDepartureTime')::timestamptz) / 60),
        coalesce(e.v->>'Cancellation', '') = 'true',
        nullif(trim(coalesce(e.v->>'DeparturePlatformName', e.v->>'ArrivalPlatformName', '')), '')))
       from jsonb_each(l.calls) e(k, v)) as live,
    (select jsonb_agg(s->>'name' order by o) from jsonb_array_elements(t.stops) with ordinality a(s, o)) as names,
    -- EuroCity and Railjet also run in our German data, which know the delay south of the border
    (select jsonb_object_agg(regexp_replace(s->>'name', '\s*\(.*\)$', ''), jsonb_build_array(coalesce(s->'delay', '0'::jsonb), coalesce(s->'skipped', 'false'::jsonb)))
       from public.trains g, jsonb_array_elements(g.stops) s
      where t.type in ('EC','Railjet') and g.country = 'de' and g.service_date = t.service_date and g.number = t.number
        and g.type in ('EC','ECE','Railjet','RJ') and g.rt_updated_at is not null) as de
  from public.rt_candidates('dk') c
  join public.trains t on t.id = c.id
  left join public.dk_live l on l.service_date = c.service_date and l.number = t.number
   and l.kind = any (case t.type when 'EC' then array['ECE','EC'] when 'Railjet' then array['RJ'] else array[t.type] end)
  where l.number is not null or t.type in ('EC','Railjet');
$function$;
revoke all on function public.dk_rt_rows() from public, anon, authenticated;
grant execute on function public.dk_rt_rows() to service_role;

-- apply_rt_delays: a 4th value per stop sets the planned platform (pf) when the timetable has none (Denmark).
-- Countries that send up to three values are unchanged.
create or replace function public.apply_rt_delays(payload jsonb)
 returns integer language sql security definer set search_path to 'public'
as $function$
  with u0 as (
    select * from jsonb_to_recordset(payload) as x(id text, delay_min integer, cancelled boolean, d jsonb)
  ), u as (
    select id, d, c as cancelled, case when c then 0 else delay_min end as delay_min
      from u0, lateral (select coalesce(u0.cancelled, false) or public.rt_one_stop_left(u0.d) as c) x
  ), n as (
    select t.id, u.delay_min, u.cancelled, t.rt_updated_at, t.delay_min as old_delay, t.cancelled as old_cancelled, t.stops as old_stops,
           (select jsonb_agg(
              (e - 'apf') || jsonb_build_object('delay', coalesce(u.d->(o::int - 1)->0, e->'delay', '0'::jsonb),
                                                'skipped', coalesce(u.d->(o::int - 1)->1, 'false'::jsonb))
              || case when jsonb_typeof(u.d->(o::int - 1)->2) = 'string' then jsonb_build_object('apf', u.d->(o::int - 1)->2) else '{}'::jsonb end
              || case when jsonb_typeof(u.d->(o::int - 1)->3) = 'string' then jsonb_build_object('pf', u.d->(o::int - 1)->3) else '{}'::jsonb end
              order by o)
              from jsonb_array_elements(t.stops) with ordinality as a(e, o)) as stops
      from public.trains t join u on t.id = u.id
  ), upd as (
    update public.trains t
       set delay_min = n.delay_min, cancelled = n.cancelled, stops = n.stops, rt_checked_at = now(), rt_updated_at = now()
      from n where t.id = n.id
       and public.rt_delays_ok(n.delay_min, n.stops)
       and (n.rt_updated_at is null or n.old_delay is distinct from n.delay_min or n.old_cancelled is distinct from n.cancelled or n.old_stops is distinct from n.stops)
    returning 1
  )
  select count(*)::integer from upd;
$function$;

-- dk_live as created on 22.12.2026 for collecting (rows older than 8 days: clean up at launch, ask the owner first)
create table if not exists public.dk_live (
  service_date date not null, number text not null, kind text not null, calls jsonb, cancelled boolean,
  raw text, raw_cancel text, msgs integer, first_at timestamptz default now(), updated_at timestamptz default now(),
  primary key (service_date, kind, number));
alter table public.dk_live enable row level security;
