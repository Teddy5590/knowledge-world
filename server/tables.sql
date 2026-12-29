-- The database of the website version. It holds only what players choose to share, and today's request counts.
-- Nobody can read or write it directly: only the game's server function may call the four functions below.
create schema if not exists kw;

create table if not exists kw.docs (
  owner   text not null,
  kind    text not null check (kind in ('worlds', 'hints', 'thanks')),
  body    jsonb,                                             -- null: the player stopped sharing
  updated timestamptz not null default clock_timestamp(),
  primary key (owner, kind)
);
create index if not exists docs_updated on kw.docs (updated);
create table if not exists kw.counts (
  day   date not null,
  what  text not null,                                       -- 'all', 'new' or a player's id
  n     integer not null default 0,
  primary key (day, what)
);
alter table kw.docs enable row level security;
alter table kw.counts enable row level security;

create or replace function kw.bump(p_what text) returns integer language sql set search_path = '' as $$
  insert into kw.counts as c (day, what, n) values ((now() at time zone 'America/Los_Angeles')::date, p_what, 1)
  on conflict (day, what) do update set n = c.n + 1 returning n;
$$;

-- One AI request. Days change at midnight in California, when Google's free quota starts again.
create or replace function public.kw_count(p_owner text, p_mine integer, p_all integer) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if kw.bump('ask ' || p_owner) > p_mine then return 'player_limit'; end if;
  if kw.bump('all') > p_all then return 'daily_limit'; end if;
  delete from kw.counts where day < current_date - 7;
  return 'ok';
end $$;

create or replace function public.kw_share(p_owner text, p_kind text, p_body jsonb) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if octet_length(p_body::text) > 600000 then return 'too_big'; end if;
  if kw.bump('save ' || p_owner) > 400 then return 'player_limit'; end if;
  if not exists (select 1 from kw.docs where owner = p_owner) and kw.bump('new') > 300 then return 'daily_limit'; end if;
  insert into kw.docs (owner, kind, body) values (p_owner, p_kind, p_body)
  on conflict (owner, kind) do update set body = excluded.body, updated = clock_timestamp();
  return 'ok';
end $$;

-- What changed since the last look. Other players' courses come as titles only.
create or replace function public.kw_shared(p_owner text, p_since timestamptz) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('now', clock_timestamp() - interval '3 seconds', 'docs', coalesce(jsonb_agg(jsonb_build_object('owner', d.owner, 'kind', d.kind, 'body',
    case when d.kind = 'worlds' and d.owner <> p_owner and d.body is not null then jsonb_build_object('name', d.body -> 'name', 'worlds',
      (select coalesce(jsonb_agg(jsonb_build_object('id', w -> 'id', 'title', w -> 'title', 'stub', true)), '[]') from jsonb_array_elements(d.body -> 'worlds') w)) else d.body end)), '[]'))
  from (select * from kw.docs where (p_since is null and body is not null) or updated > p_since order by updated desc limit 600) d;
$$;

create or replace function public.kw_world(p_owner text, p_id text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select w from kw.docs d, jsonb_array_elements(d.body -> 'worlds') w where d.owner = p_owner and d.kind = 'worlds' and w ->> 'id' = p_id limit 1;
$$;

revoke all on schema kw from public, anon, authenticated;
revoke all on all tables in schema kw from public, anon, authenticated;
revoke all on function kw.bump(text) from public, anon, authenticated;
revoke all on function public.kw_count(text, integer, integer), public.kw_share(text, text, jsonb), public.kw_shared(text, timestamptz), public.kw_world(text, text) from public, anon, authenticated;
grant execute on function public.kw_count(text, integer, integer), public.kw_share(text, text, jsonb), public.kw_shared(text, timestamptz), public.kw_world(text, text) to service_role;
