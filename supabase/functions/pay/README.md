# `pay` Edge Function: Cashfree checkout for the website

Sells the recorded / live courses (`/course/*`), the paid PDFs and the S/4HANA practice server (`/digital-products`).

- `POST /order` prices the order from `catalog.json` (never from the browser) and creates a Cashfree order.
- The browser opens Cashfree Checkout (JS SDK v3, popup) with the returned `payment_session_id`.
- `POST /verify` and the payment webhook (`POST /webhook`, sent to each order's `notify_url`) ask Cashfree for the
  order; once it is `PAID` the sale is saved in `public.pay_orders` and as a `sale` row in `public.leads` (admin).

## Deploy

1. Apply `supabase/migrations/007_cashfree_payments.sql`.
2. Secrets: `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY` (same as the `interview` function). Optional: `CASHFREE_ENV=sandbox`,
   `PAY_TEST_TOKEN` (open a course page with `?paytest=<token>` to pay ₹1 for an end-to-end test; refund it in Cashfree).
3. `supabase functions deploy pay --no-verify-jwt` (public endpoint; it checks Cashfree's webhook signature itself).
4. `catalog.json` is rebuilt by `npm run build` from `src/content/site.ts` and `legacy/digital-products.html`.
   When a price changes, redeploy this function.

Tests: `deno test --allow-all supabase/functions/tests/pay-test.ts`
