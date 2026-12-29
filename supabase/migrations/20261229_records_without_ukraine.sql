-- Trains that run through Ukraine are left out of the records ("Train late most often", "Route with the most delays"…):
-- they run through a war zone, so ranking them as the worst is neither fair nor right. Their own pages stay.
create or replace function public.runs_in_ukraine(p_country text, p_stops jsonb)
returns boolean language sql immutable set search_path to 'public' as $function$
  select p_country in ('pl', 'at') and p_stops::text ~ '"name": "(Kyiv|Lviv|Kharkiv|Odesa|Dnipro|Kovel|Rivne|Ternopil|Vinnytsia|Zaporizh|Uzhhorod|Rava-Ruska|Yahodyn|Mostyska|Muka[cč]|Chop")';
$function$;
revoke execute on function public.runs_in_ukraine(text, jsonb) from public, anon, authenticated;
do $do$
declare d text := pg_get_functiondef('public.refresh_fun_facts()'::regprocedure); n text;
begin
  n := replace(d, 'from trains, d where service_date between d.t - 7 and d.t - 1)', 'from trains, d where service_date between d.t - 7 and d.t - 1 and not public.runs_in_ukraine(country, stops))');
  if n = d then raise exception 'place not found'; end if;
  execute n;
end $do$;
