-- GoVolta (Amsterdam–Paris, Amsterdam–Berlin) is only in the Dutch feed, which mostly has no times for it abroad and says 0
-- there. A 0 at a stop outside the Netherlands is "no live data" and must not count as punctual (lib/format.js noLiveStop).
create or replace function public.gv_no_live(p_type text, p_stop jsonb) returns boolean language sql immutable set search_path to 'public' as $$
  select coalesce(p_type = 'GoVolta' and p_stop->>'lat' is not null
    and not ((p_stop->>'lat')::float8 >= 51.5 and (p_stop->>'lon')::float8 between 3.3 and 7)
    and coalesce((p_stop->>'delay')::int, 0) = 0 and not coalesce((p_stop->>'skipped')::boolean, false), false);
$$;
-- the delay at the destination is not known
create or replace function public.gv_end_no_live(p_type text, p_stops jsonb) returns boolean language sql immutable set search_path to 'public' as $$
  select p_type = 'GoVolta' and public.gv_no_live(p_type, (select e from jsonb_array_elements(p_stops) with ordinality a(e, o)
    where not coalesce((e->>'skipped')::boolean, false) order by o desc limit 1));
$$;

-- the statistics functions: the same text with one condition changed (stops the migration if the text is not there)
do $do$
declare r record; src text; n int;
begin
  for r in select * from (values
    ('archive_train_days', 't.rt_updated_at is not null, t.delay_min,', 't.rt_updated_at is not null and not (t.type = ''GoVolta'' and public.gv_end_no_live(t.type, t.stops)), t.delay_min,', 1),
    ('train_week_summary', 't.cancelled, t.rt_updated_at' , 't.cancelled, case when not (t.type = ''GoVolta'' and public.gv_end_no_live(t.type, t.stops)) then t.rt_updated_at end as rt_updated_at', 1),
    ('train_week_days', 'bool_or(t.rt_updated_at is not null)', 'bool_or(t.rt_updated_at is not null and not (t.type = ''GoVolta'' and public.gv_end_no_live(t.type, t.stops)))', 1),
    ('refresh_route_pairs', '(t.rt_updated_at is not null) as live', '(t.rt_updated_at is not null and not (t.type = ''GoVolta'' and public.gv_no_live(t.type, a.e))) as live', 1),
    ('refresh_route_pairs', 'filter (where a.live and', 'filter (where b.live and', 4)
  ) v(fn, old, new, cnt) loop
    src := pg_get_functiondef(('public.' || r.fn)::regproc);
    n := (length(src) - length(replace(src, r.old, ''))) / length(r.old);
    if n <> r.cnt then raise exception '%: expected % matches, found %', r.fn, r.cnt, n; end if;
    execute replace(src, r.old, r.new);
  end loop;
end $do$;

-- Stations that have no page of their own because the same station is busier in another country: where its page is now
create or replace function public.station_twins(p_country text) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', x.name, 'to_country', x.oc, 'to_name', x.oname)), '[]'::jsonb) from (
    select distinct on (s.name) s.name, o.country oc, o.name oname
    from public.station_stats s join public.station_stats o on o.country <> s.country and o.trains > s.trains
      and abs(o.lat - s.lat) < 0.01 and abs(o.lon - s.lon) < 0.015
    where s.country = p_country and least(s.refreshed, o.refreshed) >= (now() at time zone 'Europe/Paris')::date - 30
    order by s.name, o.trains desc) x;
$$;
revoke all on function public.station_twins(text) from public;
grant execute on function public.station_twins(text) to anon, authenticated, service_role;

select public.archive_train_days((now() at time zone 'Europe/Paris')::date - 7, (now() at time zone 'Europe/Paris')::date - 1);
