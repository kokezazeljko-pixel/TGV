-- A link to one day's train (/voz/<id>) after that day: which lasting page (/train/<country>/<type>-<number>) belongs to it.
-- Gives only the country, type, number and day, not the delays (earlier days stay in the paid part).
-- Nothing comes back when the number has not run in the last 30 days (its lasting page is gone too).
create or replace function public.train_of_id(p_id text)
returns table(country text, type text, number text, service_date date)
language sql stable security definer set search_path to 'public' as $function$
  with x as (
    select t.country, t.type, t.number, t.service_date from public.trains t where t.id = p_id
    union all
    select d.country, d.type, d.number, d.service_date from public.train_daily d where d.id = p_id
    limit 1
  )
  select x.country, x.type, x.number, x.service_date from x
  where x.number ~ '^\d{1,6}$'
    and (x.service_date >= (now() at time zone 'Europe/Paris')::date - 7
      or exists (select 1 from public.train_daily d where d.country = x.country and d.number = x.number and d.type = x.type
                 and d.service_date >= (now() at time zone 'Europe/Paris')::date - 30));
$function$;
revoke execute on function public.train_of_id(text) from public;
grant execute on function public.train_of_id(text) to anon, authenticated, service_role;
