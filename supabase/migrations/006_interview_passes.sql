-- One-time interview passes (Day / Week), paid through a Razorpay Order (not a subscription).
-- A pass gives full interviews, up to `interviews`, until `valid_until`. Validity starts at payment.

create table if not exists interview.passes (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  pass_key text not null check (pass_key in ('day_pass', 'week_pass')),
  interviews int not null check (interviews > 0),
  valid_hours int not null check (valid_hours > 0),
  amount_inr int not null check (amount_inr > 0),
  provider text not null default 'razorpay',
  provider_order_id text not null unique,
  provider_payment_id text,
  status text not null default 'created' check (status in ('created', 'paid')),
  paid_at timestamptz,
  valid_until timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists passes_user_active on interview.passes (user_id, valid_until) where status = 'paid';

-- The pass an interview was started with (counts against that pass only).
alter table interview.sessions add column if not exists pass_id bigint references interview.passes (id) on delete set null;
create index if not exists sessions_pass on interview.sessions (pass_id) where pass_id is not null;

alter table interview.passes enable row level security;
revoke all on interview.passes from public, anon, authenticated;
