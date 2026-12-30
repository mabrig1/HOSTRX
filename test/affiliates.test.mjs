import { test } from "node:test";
import assert from "node:assert/strict";
import { HostRxOrders } from "../src/worker.mjs";

const ADMIN = "a".repeat(40), CODE = "DDEI-1A2B3C4D";

/** Enough of Durable Object storage for the worker: values are copied, as the real one does. */
function storage() {
  const data = new Map();
  const s = {
    alarm: null,
    get: async k => structuredClone(data.get(k)),
    put: async (k, v) => { data.set(k, structuredClone(v)); },
    delete: async k => data.delete(k),
    list: async ({ prefix, limit }) => new Map([...data].filter(([k]) => k.startsWith(prefix)).slice(0, limit)),
    setAlarm: async t => { s.alarm = t; },
    transaction: async fn => fn(s),
  };
  return s;
}
function setup(env = {}) {
  const s = storage();
  const app = new HostRxOrders({ storage: s }, { HOSTRX_ADMIN_TOKEN: ADMIN, HOSTRX_SALES_SECRET: "s".repeat(40), ...env });
  const post = async (path, body, admin) => {
    const r = await app.fetch(new Request("https://hostrx.online/api/" + path, { method: "POST", headers: admin ? { Authorization: "Bearer " + ADMIN } : {}, body: JSON.stringify(body) }));
    return { status: r.status, body: await r.json() };
  };
  return { s, app, post };
}
const order = (x = {}) => ({ hosting: "business", build: "store", domainMode: "buy", domain: "adashop.com", name: "Ada", email: "Ada@Example.com", details: "Rice", consent: true, referralCode: CODE, ...x });
async function approved(post, x) {
  const { body } = await post("orders", order(x));
  assert.equal((await post("admin/approve", { id: body.id, hosting: 35000, setup: 100000, domain: 15000 }, true)).status, 200);
  return body;
}
const commission = async post => (await post("admin/list", {}, true)).body.orders[0].commission;
function answers(t, ...list) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    calls.push({ url: String(url), opts, body: opts.body && JSON.parse(opts.body) });
    const [status, body] = list[Math.min(calls.length, list.length) - 1];
    return Response.json(body, { status });
  });
  return calls;
}

test("a paid order with a code is reported once, without the customer's details", async t => {
  const calls = answers(t, [200, { result: "credited" }]);
  const { s, app, post } = setup();
  const o = await approved(post, { referralCode: " ddei-1a2b3c4d " });
  assert.equal((await post("admin/transfer", { id: o.id, amount: 150000, bankReference: "TRF1" })).status, 401);
  assert.equal((await post("admin/transfer", { id: o.id, amount: 135000, bankReference: "TRF1" }, true)).status, 400);
  assert.equal((await post("admin/transfer", { id: o.id, amount: 150000 }, true)).status, 400);
  assert.equal(s.alarm, null);
  assert.equal((await post("admin/transfer", { id: o.id, amount: 150000, bankReference: "TRF1" }, true)).status, 200);
  assert.equal((await post("admin/transfer", { id: o.id, amount: 150000, bankReference: "TRF1" }, true)).status, 409);
  assert.equal(await commission(post), "waiting");
  await app.alarm(); await app.alarm();
  assert.equal(calls.length, 1);
  const [{ url, opts, body }] = calls;
  assert.equal(url, "https://api.ddei.online/api/affiliates/hostrx-sales");
  assert.equal(opts.headers.Authorization, "Bearer " + "s".repeat(40));
  assert.deepEqual([body.referralCode, body.reference, body.product, body.amountNGN], [CODE, "hostrx-" + o.id, "HostRx online shop", 150000]);
  assert.equal(body.buyerEmailHash, "b5fc85e55755f9e0d030a10ab4429b6b2944855f9a0d60077fe832becbc41d72"); // ada@example.com
  assert.doesNotMatch(opts.body, /example\.com|"Ada"|Rice/i);
  assert.equal(await commission(post), "credited");
});

test("a failed report waits an hour and is tried again", async t => {
  const calls = answers(t, [503, {}], [200, { result: "credited" }]);
  t.mock.method(console, "error", () => {});
  const { s, app, post } = setup();
  const o = await approved(post);
  await post("admin/transfer", { id: o.id, amount: 150000, bankReference: "TRF1" }, true);
  await app.alarm();
  assert.equal(await commission(post), "waiting");
  assert.ok(s.alarm > Date.now() + 3500000);
  await app.alarm();
  assert.equal(calls.length, 2);
  assert.equal(await commission(post), "credited");
});

test("nothing is sent while the secret is missing, and the sale is kept", async t => {
  const calls = answers(t, [200, { result: "credited" }]);
  t.mock.method(console, "error", () => {});
  const { app, post } = setup({ HOSTRX_SALES_SECRET: "" });
  const o = await approved(post);
  await post("admin/transfer", { id: o.id, amount: 150000, bankReference: "TRF1" }, true);
  await app.alarm();
  assert.equal(calls.length, 0);
  assert.equal(await commission(post), "waiting");
});

test("bad codes are refused, and orders without a code report nothing", async t => {
  const calls = answers(t, [200, {}]);
  const { s, app, post } = setup();
  for (const referralCode of ["UNN-1A2B3C4D", "DDEI-12", "DDEI-ZZZZZZZZ"]) assert.equal((await post("orders", order({ referralCode }))).status, 400, referralCode);
  const o = await approved(post, { referralCode: "" });
  await post("admin/transfer", { id: o.id, amount: 150000, bankReference: "TRF1" }, true);
  await app.alarm();
  assert.deepEqual([calls.length, s.alarm, await commission(post)], [0, null, undefined]);
});

for (const mode of ["live", "test"]) test(`a ${mode} Paystack payment ${mode === "live" ? "earns" : "does not earn"} commission`, async t => {
  const { s, app, post } = setup({ ENABLE_PAYMENTS: "true", PAYSTACK_SECRET_KEY: `sk_${mode}_x` });
  const o = await approved(post), sales = [];
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    // Workers reject redirect: "error", which would stop every payment.
    assert.equal(opts.redirect, "manual");
    if (url.endsWith("/hostrx-sales")) { sales.push(opts); return Response.json({ result: "credited" }); }
    if (url.endsWith("/initialize")) { const { reference } = JSON.parse(opts.body); return Response.json({ status: true, data: { reference, authorization_url: "https://checkout.paystack.com/x" } }); }
    return Response.json({ status: true, data: { status: "success", reference: url.split("/").pop(), amount: 15000000, currency: "NGN", domain: mode } });
  });
  const keys = { id: o.id, token: o.token };
  assert.equal((await post("pay", { ...keys, accept: true })).body.checkout, "https://checkout.paystack.com/x");
  assert.equal((await post("admin/transfer", { id: o.id, amount: 150000, bankReference: "TRF1" }, true)).status, 409);
  assert.equal((await post("verify", keys)).body.status, mode === "live" ? "paid" : "test_paid");
  if (s.alarm) await app.alarm();
  assert.equal(sales.length, mode === "live" ? 1 : 0);
});

test("a shop costs 150,000 NGN to set up with its web address, and renews at 100,000 NGN", async () => {
  const { post } = setup();
  const quote = async x => (await post("quote", { hosting: "business", build: "store", domainMode: "none", ...x }));
  for (const x of [{}, { domainMode: "buy", domain: "adashop.com" }]) {
    const { body } = await quote(x);
    assert.equal(body.knownSubtotal, 150000);
    assert.equal(body.renewal, 100000);
    assert.ok(body.lines.every(l => l.ngn !== null));
  }
  assert.equal((await quote({ hosting: "none" })).status, 400);
});

test("a page on hostrx.online is 25,000 NGN a year and buys no web address", async t => {
  const calls = answers(t, [200, { result: "credited" }]);
  const { app, post } = setup();
  const { body: page } = await post("quote", { hosting: "page", build: "page", domainMode: "none" });
  assert.equal(page.knownSubtotal, 25000);
  assert.equal(page.renewal, 25000);
  assert.equal((await post("quote", { hosting: "page", build: "page", domainMode: "buy", domain: "adashop.com" })).status, 400);
  const { body: shop } = await post("orders", order({ hosting: "page", build: "page", domainMode: "none", domain: "" }));
  await post("admin/approve", { id: shop.id, hosting: 25000, setup: 0, domain: 0 }, true);
  assert.equal((await post("admin/transfer", { id: shop.id, amount: 25000, bankReference: "T" }, true)).status, 200);
  await app.alarm();
  assert.deepEqual([calls[0].body.product, calls[0].body.amountNGN], ["HostRx page", 25000]);
});

test("a web address bought for anything but a shop earns no commission", async t => {
  const calls = answers(t, [200, { result: "credited" }]);
  const { app, post } = setup();
  const { body: big } = await post("orders", order({ hosting: "custom", build: "app" }));
  await post("admin/approve", { id: big.id, hosting: 50000, setup: 200000, domain: 20000 }, true);
  assert.equal((await post("admin/transfer", { id: big.id, amount: 270000, bankReference: "T" }, true)).status, 200);
  await app.alarm();
  assert.deepEqual([calls[0].body.product, calls[0].body.amountNGN], ["HostRx custom project", 250000]);
});
