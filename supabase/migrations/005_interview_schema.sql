-- AI Mock Interview (Anshuman): question bank, sessions, turns and paid subscriptions.
-- Lives in its own schema `interview`, which is NOT exposed through the Data API. Only the `interview`
-- Edge Function reads and writes it, over a direct Postgres connection. RLS is on with no policies,
-- so even if the schema were exposed later, the anon and authenticated roles could read nothing.

create schema if not exists interview;
revoke all on schema interview from public, anon, authenticated;

create table if not exists interview.questions (
  id               integer generated always as identity primary key,
  question_code    text not null unique check (char_length(question_code) <= 40),
  module           text not null,
  experience_tier  text not null,
  category         text not null check (category in ('technical', 'scenario', 'project')),
  difficulty_score integer not null check (difficulty_score between 1 and 10),
  question_text    text not null,
  expected_answer  jsonb not null,
  follow_up_probe  text not null,
  version_tag      text not null default '',
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists questions_module_tier_category on interview.questions (module, experience_tier, category);

create table if not exists interview.sessions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  user_email       text,
  user_name        text,
  module           text not null,
  experience_tier  text not null,
  num_questions    integer not null,
  access           text not null default 'pro' check (access in ('free', 'pro', 'unlimited')),
  status           text not null default 'created' check (status in ('created', 'active', 'completed')),
  plan             jsonb not null default '[]',
  live             jsonb not null default '{}',   -- live state: queue, position, phase, current tier, used, history
  escalate_flag    text,                          -- set by a late grade that completes a qualifying pair
  lock_token       text,                          -- one turn at a time per session
  lock_until       timestamptz,
  escalations      integer not null default 0,
  highest_tier     text,
  overall_score    double precision,
  scorecard        jsonb,
  input_tokens     integer not null default 0,
  output_tokens    integer not null default 0,
  cost_usd         double precision not null default 0,
  created_at       timestamptz not null default now(),
  completed_at     timestamptz
);
create index if not exists sessions_user_created on interview.sessions (user_id, created_at desc);
create index if not exists sessions_user_access_created on interview.sessions (user_id, access, created_at);
create index if not exists sessions_created on interview.sessions (created_at);

create table if not exists interview.turns (
  id                 bigint generated always as identity primary key,
  session_id         uuid not null references interview.sessions (id) on delete cascade,
  position           integer not null,
  question_id        integer not null references interview.questions (id),
  question_code      text not null,
  experience_tier    text not null,
  category           text not null,
  escalated          boolean not null default false,
  answer_text        text,
  probe_text         text,
  probe_answer_text  text,
  grade              jsonb,
  part_1_score       double precision,
  part_2_score       double precision,
  part_3_score       double precision,
  total_score        double precision,
  asked_at           timestamptz not null default now(),
  answered_at        timestamptz,
  grading_started_at timestamptz,
  graded_at          timestamptz,
  unique (session_id, position)
);

create table if not exists interview.subscriptions (
  id                       bigint generated always as identity primary key,
  user_id                  uuid not null references auth.users (id) on delete cascade,
  provider                 text not null default 'razorpay' check (provider in ('razorpay', 'manual')),
  provider_subscription_id text not null unique,
  status                   text not null,
  plan_key                 text check (plan_key in ('pro_monthly', 'pro_yearly', 'unlimited_monthly', 'unlimited_yearly')),
  current_period_end       timestamptz,
  raw                      jsonb,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);
create index if not exists subscriptions_user on interview.subscriptions (user_id);

alter table interview.questions     enable row level security;
alter table interview.sessions      enable row level security;
alter table interview.turns         enable row level security;
alter table interview.subscriptions enable row level security;
revoke all on all tables in schema interview from public, anon, authenticated;
