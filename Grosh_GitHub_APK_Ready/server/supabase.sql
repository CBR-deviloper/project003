-- База «Гроша» в Supabase. Вставь весь файл в SQL Editor и нажми Run (один раз).
-- Таблица закрыта для прямого доступа (RLS включён, политик нет): ключ из приложения
-- может только вызвать функцию grosh(), которая проверяет пароль или сессию.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.grosh_users (
  email        text primary key,
  name         text,
  age          int,
  parent_email text not null,
  pass_hash    text not null,
  sessions     text[] not null default '{}',
  state        jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);

create index if not exists grosh_users_parent_idx on public.grosh_users (parent_email);

alter table public.grosh_users enable row level security;
revoke all on public.grosh_users from anon, authenticated;

-- То, что родитель видит о ребёнке.
create or replace function public.grosh_child_view(u public.grosh_users)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'email', u.email,
    'name', u.name,
    'age', u.age,
    'state', jsonb_build_object(
      'cash', coalesce(u.state->'cash', '0'::jsonb),
      'coins', coalesce(u.state->'coins', '0'::jsonb),
      'deposits', coalesce(u.state->'deposits', '[]'::jsonb),
      'investments', coalesce(u.state->'investments', '{}'::jsonb),
      'tokens', coalesce(u.state->'tokens', '{"USDT":0,"TON":0}'::jsonb),
      'staked', coalesce(u.state->'staked', '{"USDT":0,"TON":0}'::jsonb),
      'tonPrice', coalesce(u.state->'tonPrice', '0'::jsonb),
      'goal', coalesce(u.state->'goal', 'null'::jsonb),
      'operations', coalesce((
        select jsonb_agg(x order by i)
        from jsonb_array_elements(coalesce(u.state->'operations', '[]'::jsonb)) with ordinality t(x, i)
        where i <= 5), '[]'::jsonb),
      'requests', coalesce(u.state->'requests', '[]'::jsonb),
      'parent', coalesce(u.state->'parent', '{"limit":2000,"approvalRequired":true}'::jsonb)
    )
  );
$$;

create or replace function public.grosh(p_action text, d jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  u         public.grosh_users;
  v_email   text := lower(trim(coalesce(d->>'email', '')));
  v_parent  text := lower(trim(coalesce(d->>'parentEmail', '')));
  v_session text;
  v_sess    text[];
  v_state   jsonb;
  v_limit   int;
  v_par     jsonb;
  v_re      text := '^\S+@\S+\.\S+$';
begin
  d := coalesce(d, '{}'::jsonb);

  if p_action = 'ping' then
    return jsonb_build_object('ok', true, 'users', (select count(*) from public.grosh_users), 'time', now());

  elsif p_action = 'register' then
    if v_email !~ v_re or v_parent !~ v_re then return '{"error":"bad_email"}'; end if;
    if v_email = v_parent then return '{"error":"same_email"}'; end if;
    if length(coalesce(d->>'password', '')) < 6 then return '{"error":"weak_password"}'; end if;
    if exists (select 1 from public.grosh_users where email = v_email) then return '{"error":"exists"}'; end if;
    v_session := gen_random_uuid()::text || gen_random_uuid()::text;
    insert into public.grosh_users (email, name, age, parent_email, pass_hash, sessions, state)
    values (
      v_email,
      left(coalesce(d->>'name', ''), 60),
      coalesce((d->>'age')::int, 0),
      v_parent,
      crypt(d->>'password', gen_salt('bf')),
      array[v_session],
      coalesce(d->'state', '{}'::jsonb)
    );
    return jsonb_build_object('ok', true, 'session', v_session);

  elsif p_action = 'login' then
    select * into u from public.grosh_users where email = v_email;
    if not found then return '{"error":"no_user"}'; end if;
    if u.pass_hash <> crypt(coalesce(d->>'password', ''), u.pass_hash) then return '{"error":"bad_password"}'; end if;
    v_session := gen_random_uuid()::text || gen_random_uuid()::text;
    v_sess := array_append(u.sessions, v_session);
    if array_length(v_sess, 1) > 5 then v_sess := v_sess[array_length(v_sess, 1) - 4 : array_length(v_sess, 1)]; end if;
    update public.grosh_users set sessions = v_sess where email = v_email;
    return jsonb_build_object(
      'ok', true, 'session', v_session,
      'profile', jsonb_build_object('name', u.name, 'age', u.age, 'email', u.email, 'parentEmail', u.parent_email),
      'state', u.state);

  elsif p_action = 'load' then
    select * into u from public.grosh_users where email = v_email and (d->>'session') = any(sessions);
    if not found then return '{"error":"bad_session"}'; end if;
    return jsonb_build_object(
      'ok', true,
      'profile', jsonb_build_object('name', u.name, 'age', u.age, 'email', u.email, 'parentEmail', u.parent_email),
      'state', u.state);

  elsif p_action = 'save' then
    select * into u from public.grosh_users where email = v_email and (d->>'session') = any(sessions);
    if not found then return '{"error":"bad_session"}'; end if;
    if jsonb_typeof(d->'state') is distinct from 'object' then return '{"error":"bad_request"}'; end if;
    v_state := d->'state';
    -- Настройки родителя ребёнок менять не может: берём их из базы.
    if u.state ? 'parent' then v_state := jsonb_set(v_state, '{parent}', u.state->'parent'); end if;
    update public.grosh_users set state = v_state where email = v_email;
    return jsonb_build_object('ok', true, 'parent', v_state->'parent');

  elsif p_action = 'parentLogin' then
    if not exists (select 1 from public.grosh_users where parent_email = v_parent) then return '{"error":"no_parent"}'; end if;
    return jsonb_build_object('ok', true, 'children',
      (select jsonb_agg(public.grosh_child_view(g)) from public.grosh_users g where g.parent_email = v_parent));

  elsif p_action = 'parentUpdate' then
    select * into u from public.grosh_users
      where email = lower(trim(coalesce(d->>'childEmail', ''))) and parent_email = v_parent;
    if not found then return '{"error":"forbidden"}'; end if;
    v_limit := greatest(500, least(100000, round(coalesce(nullif((d->'parent'->>'limit'), '')::numeric, 2000))::int));
    v_par := jsonb_build_object('limit', v_limit,
                                'approvalRequired', coalesce((d->'parent'->>'approvalRequired')::boolean, false));
    update public.grosh_users set state = jsonb_set(coalesce(state, '{}'::jsonb), '{parent}', v_par) where email = u.email;
    return jsonb_build_object('ok', true, 'parent', v_par);
  end if;

  return '{"error":"bad_action"}';
exception when others then
  return jsonb_build_object('error', 'server', 'detail', sqlerrm);
end;
$$;

revoke all on function public.grosh(text, jsonb) from public;
revoke all on function public.grosh_child_view(public.grosh_users) from public;
grant execute on function public.grosh(text, jsonb) to anon, authenticated;
