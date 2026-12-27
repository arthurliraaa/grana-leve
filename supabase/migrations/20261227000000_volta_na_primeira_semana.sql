-- Onde as pessoas param: criou conta, anotou o primeiro gasto e voltou na primeira semana. Sem valores.
-- Só a data da volta é nova; o resto sai do que já existe.

-- Contas que já existiam ficam de fora da contagem (não há como saber se voltaram).
alter table public.profiles add column if not exists track_return boolean not null default false;
alter table public.profiles alter column track_return set default true;
alter table public.profiles add column if not exists returned_at timestamptz;

-- O app chama ao abrir. Só marca uma vez, do segundo ao sétimo dia da conta.
create or replace function public.mark_return() returns void
language sql security definer set search_path = '' as $$
  update public.profiles set returned_at = now()
   where id = auth.uid() and returned_at is null
     and now() >= created_at + interval '1 day' and now() < created_at + interval '7 days';
$$;
revoke execute on function public.mark_return() from public, anon;
grant execute on function public.mark_return() to authenticated;

create or replace function public.admin_metrics() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return jsonb_build_object(
    'accounts', (select count(*) from public.profiles),
    'accounts_new_7d', (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'active_7d', (select count(distinct user_id) from public.user_data where updated_at > now() - interval '7 days'),
    'blocked', (select count(*) from public.profiles where blocked),
    'participants', (select count(*) from public.study_participants),
    'events_30d', coalesce((select jsonb_object_agg(event, n) from (
        select event, count(*) n from public.study_events where at > now() - interval '30 days' group by event) e), '{}'::jsonb),
    'chat_corrections', coalesce((select jsonb_object_agg(field, n) from (
        select field, count(*) n from public.study_events where event = 'corrigiu:chat' and field is not null group by field) c), '{}'::jsonb),
    'chat_saves', (select count(*) from public.study_events where event = 'salvou:chat'),
    'age_ranges', coalesce((select jsonb_object_agg(k, n) from (
        select coalesce(nullif(age_range, ''), 'não informado') k, count(*) n from public.study_participants group by 1) a), '{}'::jsonb),
    'ufs', coalesce((select jsonb_object_agg(k, n) from (
        select coalesce(nullif(uf, ''), 'não informado') k, count(*) n from public.study_participants group by 1) u), '{}'::jsonb),
    -- Só contas novas (track_return) cuja primeira semana já fechou.
    'funnel', (select jsonb_build_object(
        'accounts', count(*),
        'first_expense', count(*) filter (where exists (select 1 from public.user_data d
            where d.user_id = p.id and d.collection = 'transactions' and d.doc ->> 'type' = 'expense')),
        'returned', count(p.returned_at))
      from public.profiles p where p.track_return and p.created_at < now() - interval '7 days')
  );
end;
$$;
