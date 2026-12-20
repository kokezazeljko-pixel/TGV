-- Applied in Supabase on 2026-12-20 (this file documents it).
-- Switzerland: live times from OJP 2.0 for the trains missing from the Swiss GTFS-RT feed (Edge function sync-ch-ojp,
-- key SWISS_OJP_API_KEY in the Edge Function secrets). trains.rt_source = 'ojp:<JourneyRef>' once OJP gave live data.
alter table public.trains add column if not exists rt_source text;

-- Swiss trains running now (from 5 minutes after the first departure to 30 minutes after the planned arrival plus
-- delay) that have no live data yet, or that OJP already follows
create or replace function public.rt_candidates_ojp()
returns table(id text, number text, service_date date, delay_min integer, rt_source text, stops jsonb)
language sql stable security definer set search_path to 'public' as $$
  with d as (select (now() at time zone 'Europe/Paris')::date as today),
  secs as (
    select t.*,
      public.gtfs_secs(coalesce(t.stops->0->>'dep', t.stops->0->>'arr', t.dep)) as s0,
      public.gtfs_secs(coalesce(t.stops->(-1)->>'arr', t.stops->(-1)->>'dep', t.arr)) as s1
    from public.trains t, d
    where t.country = 'ch' and t.service_date in (d.today - 1, d.today)
      and coalesce(t.number, '') ~ '^[0-9]+$'
      and (t.rt_updated_at is null or t.rt_source like 'ojp:%')
  )
  select s.id, s.number, s.service_date, s.delay_min, s.rt_source,
    (select jsonb_agg(jsonb_build_array(e->'seq', e->'id', e->'arr', e->'dep', coalesce(e->'delay', '0'::jsonb)) order by o)
       from jsonb_array_elements(s.stops) with ordinality as a(e, o)) as stops
  from secs s
  where now() between (s.service_date::timestamp at time zone 'Europe/Paris') + make_interval(secs => s.s0 + 300)
                  and (s.service_date::timestamp at time zone 'Europe/Paris') + make_interval(secs => s.s1 + 1800 + coalesce(s.delay_min, 0) * 60)
  order by s.rt_source nulls last, s.s0;
$$;

-- apply_rt_delays, and remember that OJP follows the train (with its journey ref for the next call)
create or replace function public.apply_rt_delays_ojp(payload jsonb)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare n integer;
begin
  n := public.apply_rt_delays(payload);
  update public.trains t set rt_source = 'ojp:' || x.ref
    from jsonb_to_recordset(payload) as x(id text, ref text)
   where t.id = x.id and x.ref is not null and t.rt_source is distinct from 'ojp:' || x.ref;
  return n;
end $$;

revoke all on function public.rt_candidates_ojp() from public, anon, authenticated;
revoke all on function public.apply_rt_delays_ojp(jsonb) from public, anon, authenticated;
grant execute on function public.rt_candidates_ojp() to service_role;
grant execute on function public.apply_rt_delays_ojp(jsonb) to service_role;

-- cron (every 3 minutes, between the Swiss feed runs at 1-59/3):
-- select cron.schedule('rt-ch-ojp', '2-59/3 * * * *', $c$select net.http_post(url := 'https://yrmjlkpeqaqownzhutyi.supabase.co/functions/v1/sync-ch-ojp', headers := jsonb_build_object('Content-Type','application/json','x-cron-token',(select decrypted_secret from vault.decrypted_secrets where name = 'rt_cron_token')), body := '{}'::jsonb, timeout_milliseconds := 120000)$c$);
