-- Cashfree replaces Razorpay.
-- 1. pay_orders: every course / digital-product order created by the `pay` Edge Function. Only that function
--    (service role) reads or writes it; a sale is recorded only after Cashfree reports the order PAID.
-- 2. Browsers can no longer write "sale" rows into public.leads (they could fake paid sales before).
-- 3. Mock-interview subscriptions and passes accept provider 'cashfree'.

create table if not exists public.pay_orders (
  order_id      text primary key,
  created_at    timestamptz not null default now(),
  kind          text not null check (kind in ('course', 'digital', 'server')),
  item          text not null,
  program       text not null,
  amount_inr    numeric(10, 2) not null check (amount_inr > 0),
  name          text not null,
  email         text not null,
  phone         text not null,
  format        text,
  addons        text[] not null default '{}',
  test          boolean not null default false,
  status        text not null default 'created' check (status in ('created', 'paid')),
  cf_payment_id text,
  paid_at       timestamptz,
  data          jsonb not null default '{}'::jsonb
);
create index if not exists pay_orders_created on public.pay_orders (created_at desc);
alter table public.pay_orders enable row level security;
revoke all on public.pay_orders from public, anon, authenticated;
drop policy if exists "admins read pay orders" on public.pay_orders;
create policy "admins read pay orders" on public.pay_orders for select to authenticated using ((select public.is_admin()));
grant select on public.pay_orders to authenticated;

drop policy if exists "anyone can submit a lead" on public.leads;
create policy "anyone can submit a lead" on public.leads for insert to anon, authenticated
  with check (coalesce(type, '') <> 'sale');

alter table interview.subscriptions drop constraint if exists subscriptions_provider_check;
alter table interview.subscriptions alter column provider set default 'cashfree';
alter table interview.subscriptions add constraint subscriptions_provider_check
  check (provider in ('cashfree', 'razorpay', 'manual'));
alter table interview.passes alter column provider set default 'cashfree';
