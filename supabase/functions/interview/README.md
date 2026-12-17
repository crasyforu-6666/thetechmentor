# `interview` Edge Function: AI SAP Mock Interview API

TypeScript port of the FastAPI backend (`crasyforu-6666/AI-IMPLEMENTATION-INTERNSHIP`, `backend/`), with the same
routes and payloads. Tables live in the private `interview` schema (`supabase/migrations/005_interview_schema.sql`),
which is not exposed through the Data API; the function reaches it over `SUPABASE_DB_URL`.

## Deploy

1. Apply `supabase/migrations/005_interview_schema.sql` and `006_interview_passes.sql`, then every file in `supabase/seed/interview/` (the 400-question bank).
   Re-run a seed file after editing questions: it upserts by `question_code`.
2. Secrets (Supabase dashboard > Edge Functions > Secrets): `ANTHROPIC_API_KEY` (required), and for payments
   `CASHFREE_APP_ID` and `CASHFREE_SECRET_KEY` (Cashfree dashboard > Developers > API Keys; shared with the `pay`
   function). `CASHFREE_ENV=sandbox` switches to test mode. Cashfree plans are created on first use
   (`ttm_<plan>_<price>`), so there are no plan-id secrets. `CASHFREE_SUBSCRIPTIONS=off` hides the monthly / yearly
   plans until Cashfree Subscriptions is enabled on the account.
   Optional: `MODEL_TURN`, `MODEL_GRADER` (default `claude-sonnet-5-5`, Pro/Unlimited grading),
   `MODEL_GRADER_FREE` (default `claude-haiku-5-5`, Free-plan grading), `MODEL_FAST` (default `claude-haiku-5-5`),
   `DAILY_BUDGET_USD`, `FREE_DAILY_BUDGET_USD`, and the plan limits in `config.ts`.
   Day / Week pass (one-time Cashfree order, needs only the two Cashfree secrets): `DAY_PASS_INR` (149), `DAY_PASS_INTERVIEWS` (3),
   `DAY_PASS_HOURS` (24), `WEEK_PASS_INR` (299), `WEEK_PASS_INTERVIEWS` (5), `WEEK_PASS_HOURS` (168).
3. `supabase functions deploy interview --no-verify-jwt` (the function verifies Supabase tokens itself; `/plans`,
   `/health` and the Razorpay webhook are public).
   Live version 1 was deployed through the Supabase API with a two-file bundle: `deno.json` and an `index.ts`
   that imports `handler.ts` from this repo at commit `b07010f` (raw.githubusercontent.com, pinned by full SHA).
   Either way works; a CLI deploy from this folder uploads the local files instead.
4. Cashfree webhook (Subscriptions > Webhooks, all subscription events):
   `https://wvlivgyvuvtjejlxxllv.supabase.co/functions/v1/interview/billing/webhook`.
   Pass orders send their own payment webhook there (`notify_url`), which unlocks a pass if the browser closed before verify.

## Test locally

Needs a Postgres with an `auth.users` table, the migration and the seeds:

```bash
TEST_DATABASE_URL=postgres://postgres@127.0.0.1:55432/postgres deno test --allow-all --config supabase/functions/interview/deno.json supabase/functions/tests/interview-test.ts
```
