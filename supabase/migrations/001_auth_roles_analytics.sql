-- theTechMentor: user roles (super_admin / admin / user), leads and first-party analytics.

-- ---------- roles + profiles ----------
do $$ begin
  create type public.app_role as enum ('super_admin', 'admin', 'user');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  phone text,
  role public.app_role not null default 'user',
  created_at timestamptz not null default now(),
  constraint profiles_name_len check (char_length(coalesce(full_name, '')) <= 120),
  constraint profiles_phone_len check (char_length(coalesce(phone, '')) <= 30)
);
alter table public.profiles enable row level security;

create or replace function public.my_role()
returns public.app_role language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = (select auth.uid())
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select role from public.profiles where id = (select auth.uid())) in ('admin', 'super_admin'), false)
$$;

create or replace function public.is_super_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select role from public.profiles where id = (select auth.uid())) = 'super_admin', false)
$$;

drop policy if exists "read own profile or super admin" on public.profiles;
create policy "read own profile or super admin" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_super_admin()));

drop policy if exists "update own profile" on public.profiles;
create policy "update own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Users may only edit their name and phone; role changes go through set_user_role().
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

-- New sign-up -> profile row. The owner email is always the super admin.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name, phone, role)
  values (
    new.id,
    lower(new.email),
    left(nullif(new.raw_user_meta_data ->> 'full_name', ''), 120),
    left(nullif(new.raw_user_meta_data ->> 'phone', ''), 30),
    case when lower(new.email) = 'crasyforu@gmail.com' then 'super_admin'::public.app_role else 'user'::public.app_role end
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Super admin: list every user.
create or replace function public.admin_list_users()
returns table (id uuid, email text, full_name text, phone text, role public.app_role, created_at timestamptz, last_sign_in_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'Only the super admin can see users' using errcode = '42501'; end if;
  return query
    select p.id, p.email, p.full_name, p.phone, p.role, p.created_at, u.last_sign_in_at
    from public.profiles p join auth.users u on u.id = p.id
    order by p.created_at desc;
end $$;

-- Super admin: make someone admin or user (never another super admin, never self).
create or replace function public.set_user_role(target uuid, new_role public.app_role)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'Only the super admin can change roles' using errcode = '42501'; end if;
  if new_role = 'super_admin' then raise exception 'There is only one super admin'; end if;
  if target = auth.uid() then raise exception 'You cannot change your own role'; end if;
  update public.profiles set role = new_role where id = target and role <> 'super_admin';
end $$;

-- Super admin: set a new password for a learner who forgot theirs.
create or replace function public.admin_set_password(target uuid, new_password text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'Only the super admin can reset passwords' using errcode = '42501'; end if;
  if char_length(new_password) < 8 then raise exception 'Password must be at least 8 characters'; end if;
  update auth.users set encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf')), updated_at = now()
  where id = target;
end $$;

-- ---------- leads (forms on the website) ----------
create table if not exists public.leads (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  type text,
  name text,
  email text,
  phone text,
  interest text,
  message text,
  page text,
  source text,
  medium text,
  campaign text,
  data jsonb not null default '{}'::jsonb,
  constraint leads_len check (
    char_length(coalesce(type, '')) <= 40 and char_length(coalesce(name, '')) <= 120 and
    char_length(coalesce(email, '')) <= 200 and char_length(coalesce(phone, '')) <= 30 and
    char_length(coalesce(interest, '')) <= 200 and char_length(coalesce(message, '')) <= 2000 and
    char_length(coalesce(page, '')) <= 500 and char_length(coalesce(source, '')) <= 120 and
    char_length(coalesce(medium, '')) <= 120 and char_length(coalesce(campaign, '')) <= 200 and
    pg_column_size(data) <= 8000)
);
alter table public.leads enable row level security;
revoke all on public.leads from anon, authenticated;
grant insert (type, name, email, phone, interest, message, page, source, medium, campaign, data) on public.leads to anon, authenticated;
grant select on public.leads to authenticated;
drop policy if exists "anyone can submit a lead" on public.leads;
create policy "anyone can submit a lead" on public.leads for insert to anon, authenticated with check (true);
drop policy if exists "admins read leads" on public.leads;
create policy "admins read leads" on public.leads for select to authenticated using ((select public.is_admin()));

-- ---------- first-party analytics events ----------
create table if not exists public.events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  name text not null,
  path text,
  referrer text,
  source text,
  medium text,
  campaign text,
  visitor_id text,
  session_id text,
  device text,
  tz text,
  props jsonb not null default '{}'::jsonb,
  constraint events_len check (
    char_length(name) <= 60 and char_length(coalesce(path, '')) <= 500 and
    char_length(coalesce(referrer, '')) <= 500 and char_length(coalesce(source, '')) <= 120 and
    char_length(coalesce(medium, '')) <= 120 and char_length(coalesce(campaign, '')) <= 200 and
    char_length(coalesce(visitor_id, '')) <= 64 and char_length(coalesce(session_id, '')) <= 64 and
    char_length(coalesce(device, '')) <= 20 and char_length(coalesce(tz, '')) <= 64 and
    pg_column_size(props) <= 4000)
);
create index if not exists events_created_at_idx on public.events (created_at);
create index if not exists leads_created_at_idx on public.leads (created_at);
alter table public.events enable row level security;
revoke all on public.events from anon, authenticated;
grant insert (name, path, referrer, source, medium, campaign, visitor_id, session_id, device, tz, props) on public.events to anon, authenticated;
drop policy if exists "anyone can record an event" on public.events;
create policy "anyone can record an event" on public.events for insert to anon, authenticated with check (true);

-- ---------- admin dashboard numbers ----------
create or replace function public.admin_stats(days int default 28)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  d int := greatest(1, least(coalesce(days, 28), 365));
  t_now timestamptz := now();
  t0 timestamptz := now() - make_interval(days => d);
  tp timestamptz := now() - make_interval(days => 2 * d);
  result jsonb;
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;

  with cur as (select * from public.events where created_at >= t0 and created_at < t_now),
       prv as (select * from public.events where created_at >= tp and created_at < t0),
       pv as (select * from cur where name = 'page_view')
  select jsonb_build_object(
    'days', d,
    'generatedAt', t_now,
    'totals', jsonb_build_object(
      'visitors', (select count(distinct coalesce(visitor_id, session_id)) from pv),
      'visits', (select count(distinct session_id) from pv),
      'views', (select count(*) from pv),
      'leads', (select count(*) from public.leads where created_at >= t0),
      'whatsapp', (select count(*) from cur where name = 'whatsapp_batch_click'),
      'downloads', (select count(*) from cur where name = 'free_document_open'),
      'signups', (select count(*) from public.profiles where created_at >= t0)
    ),
    'prev', jsonb_build_object(
      'visitors', (select count(distinct coalesce(visitor_id, session_id)) from prv where name = 'page_view'),
      'visits', (select count(distinct session_id) from prv where name = 'page_view'),
      'views', (select count(*) from prv where name = 'page_view'),
      'leads', (select count(*) from public.leads where created_at >= tp and created_at < t0),
      'whatsapp', (select count(*) from prv where name = 'whatsapp_batch_click'),
      'downloads', (select count(*) from prv where name = 'free_document_open'),
      'signups', (select count(*) from public.profiles where created_at >= tp and created_at < t0)
    ),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('date', to_char(g.day, 'YYYYMMDD'), 'users', coalesce(x.users, 0), 'views', coalesce(x.views, 0)) order by g.day)
      from generate_series((t0 at time zone 'Asia/Kolkata')::date + 1, (t_now at time zone 'Asia/Kolkata')::date, interval '1 day') as g(day)
      left join (
        select (created_at at time zone 'Asia/Kolkata')::date as day, count(distinct coalesce(visitor_id, session_id)) as users, count(*) as views
        from pv group by 1
      ) x on x.day = g.day::date
    ), '[]'::jsonb),
    'sources', coalesce((select jsonb_agg(r) from (
      select coalesce(nullif(source, ''), 'direct') || coalesce(' / ' || nullif(medium, ''), '') as name, count(distinct session_id) as value
      from pv group by 1 order by 2 desc limit 12) r), '[]'::jsonb),
    'pages', coalesce((select jsonb_agg(r) from (
      select path, count(*) as views, count(distinct coalesce(visitor_id, session_id)) as users
      from pv group by path order by 2 desc limit 25) r), '[]'::jsonb),
    'events', coalesce((select jsonb_object_agg(name, jsonb_build_object('count', c, 'users', u)) from (
      select name, count(*) as c, count(distinct coalesce(visitor_id, session_id)) as u
      from cur where name <> 'page_view' group by name) r), '{}'::jsonb),
    'devices', coalesce((select jsonb_agg(r) from (
      select coalesce(device, 'unknown') as name, count(distinct coalesce(visitor_id, session_id)) as value
      from pv group by 1 order by 2 desc) r), '[]'::jsonb),
    'locations', coalesce((select jsonb_agg(r) from (
      select coalesce(nullif(tz, ''), 'unknown') as name, count(distinct coalesce(visitor_id, session_id)) as value
      from pv group by 1 order by 2 desc limit 10) r), '[]'::jsonb),
    'recentLeads', coalesce((select jsonb_agg(r) from (
      select created_at as at, type, name, email, phone, interest, coalesce(source, '') || coalesce(' / ' || medium, '') as source, page
      from public.leads order by created_at desc limit 100) r), '[]'::jsonb)
  ) into result;
  return result;
end $$;

revoke execute on function public.admin_stats(int), public.admin_list_users(), public.set_user_role(uuid, public.app_role),
  public.admin_set_password(uuid, text), public.my_role(), public.is_admin(), public.is_super_admin(), public.handle_new_user() from public, anon;
grant execute on function public.admin_stats(int), public.admin_list_users(), public.set_user_role(uuid, public.app_role),
  public.admin_set_password(uuid, text), public.my_role(), public.is_admin(), public.is_super_admin() to authenticated;
