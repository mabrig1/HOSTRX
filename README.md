# HostRx v2 — MABRIG Agentic Cloud

Cloudflare Worker + static customer homepage (online shops for local traders) + SQLite-backed Durable Object. Customer request registration (not email-verified account login), domain purchase enquiries, hosting, website/app setup, itemized NGN estimate, private tracking key, admin approval, gated Paystack checkout and server-side verification, operator milestone tracking, and SwarmLab planning. No actual registrar or deployment automation yet. No automatic charges or infrastructure upgrades.

## Deployment
Use the existing Worker named hostrx, repo mabrig1/HOSTRX, main, root /, no build command, deploy npx wrangler deploy. wrangler.jsonc binds ASSETS and ORDERS, declares SQLite migration and the existing custom domains. Do not create duplicate routes. Check the deployment logs, zone activation and TLS; test /api/health. SQLite Durable Objects are supported on Workers Free within quotas; confirm the account is on Free and monitor limits. No new paid plan is required by this code.

## Secrets
Set HOSTRX_ADMIN_TOKEN (random 32+ characters) in the Worker dashboard as a secret. Never commit or share it. Admin UI /admin.html. The customer request key is a bearer credential, save privately. Intake is capped at 50 requests/day globally; a production launch should add Turnstile, retention/deletion controls and abuse monitoring.
Set SWARMLAB_ADMIN_TOKEN to the existing SwarmLab gateway secret. The operator can call its protected /api/run with free OpenRouter policy; only nonpersonal service selections are sent, after operator confirmation. It produces text-only advisory plans, never executes payments or deployments. No AI inference on public requests. Keep SwarmLab free-provider restrictions enabled.
Set PAYSTACK_SECRET_KEY initially to a test key. Change ENABLE_PAYMENTS to "true" in wrangler.jsonc only when ready and redeploy. Test mode is recorded as test_paid, never live paid. Live payment requires explicit live key activation and approval; Paystack transaction fees apply. A checkout initialization failure after reservation requires operator investigation; no automatic retry with a new reference. Verify from tracking screen; no webhook or refunds/reconciliation automation yet. Review privacy, tax, commercial and registrar requirements before charging clients. Quote approval must confirm domain availability and all final costs.
 
## DDEI affiliates
DDEI affiliates (https://ddei.online/affiliates) share `https://hostrx.online/?ref=DDEI-XXXXXXXX`. The page remembers the code, fills it in on the order form and adds it to the shop WhatsApp links; a trader can also type it. For an order that came by WhatsApp, enter the code when you fill in the form for the customer.
When an order with a code is paid (live Paystack, or a bank transfer recorded in `/admin.html`), the Durable Object queues it and an alarm reports it to DDEI, retrying hourly until DDEI accepts it. Test payments are never reported. It sends the code, order reference, product, commissionable amount (the full price of a shop; for other orders, set-up and hosting but not the web address), the date and a hash of the customer's email. The operator list shows the outcome as `commission`: `waiting`, `credited`, `own-purchase`, `not-active`, `refused` or `nothing-due`.
Set `HOSTRX_SALES_SECRET` (random 32+ characters) as a Worker secret and to the same value on the DDEI backend; `/api/health` shows `affiliates: true` when it is set here. If you refund a customer, cancel the commission in the DDEI admin within its 14-day hold. DDEI's affiliate page quotes the ₦150,000 shop set-up price, and DDEI counts HostRx sales of ₦150,000 or more towards field marketers' salaries, so update DDEI when prices change. A page on hostrx.online is ₦25,000 a year and is reported the same way, as `HostRx page`.
Run the tests with `node --test`.

## BuildRx integration
BuildRx default branch claude/app-creator-setup-baebnz now has HostRx links in navigation and feature page. Deployment depends on its production branch connection. BuildRx application generation and Cloudflare provisioning remain operator actions. Domain purchases remain manual until an authorized registrar API is connected. No autonomous spending.

## Acceptance checks
1. GET /api/health, then create a request with a test email and consent.
2. Verify itemized fees, tracking key access and unauthorized request isolation.
3. Admin list and approve exact fees; verify tracking status.
4. Confirm payments disabled by default. In Paystack test mode, verify test_paid and reject fulfilment.
5. Configure SwarmLab token; review plan output. Test live fulfilment only with an authorized real order; evidence required per stage. 
6. Confirm responsive site and both domain routes. No live deployment/test result is claimed by the repository update.

## Homepage
`public/index.html`, `public/home.css` and `public/app.mjs` are the customer site, written in plain words for traders. `public/style.css` now serves the operator console (`/admin.html`) only, and the homepage no longer links to it. The Rubik font is self-hosted under the SIL Open Font License (`public/fonts/OFL.txt`).

Prices shown on the page must match `prices` (yearly) and `setup` (once) in `src/worker.mjs`:

| What | To set up | Every year |
| --- | --- | --- |
| Online shop, own web address | ₦150,000, first year included | ₦100,000, web address renewal inside it |
| Page at `hostrx.online/yourshop` | nothing | ₦25,000, all in |
| Something bigger | quoted | quoted |

A shop's first year of hosting is inside its set-up fee, so `knownSubtotal` is the set-up alone and `renewal` carries the yearly figure. A page never buys a web address: `hosting: "page"` with `domainMode: "buy"` is rejected, and the customer's preferred page name arrives at the top of the order's `details`.

HostRx is one of three linked services: it builds shops and websites, [DDEI](https://ddei.online) does the training and runs the affiliate programme, and [SupplyHQ](https://supplyhq.online) is where sellers set up a page themselves. A visitor's `DDEI-` referral code is added to links to DDEI. The prices are repeated on DDEI's `affiliates.html`, SupplyHQ's `marketplace-home.html` and AgentOS's `src/business.ts`: change them together. The two market addresses are marked "Opening soon"; remove the labels once they work.

The phone in the hero is a sample shop: its goods, prices and bank account are made up and it sends nothing. It walks through the way traders are actually paid - the customer picks goods, chooses pick-up or delivery, sees the seller's account number, transfers, and the seller confirms on WhatsApp. HostRx never holds customer money and takes no percentage of a trader's sales; Paystack in this repo is only for the trader paying HostRx. The WhatsApp number a customer enters is saved at the top of the order's `details`. The training section takes names by WhatsApp only: no class date or price is published until the owner sets them.
