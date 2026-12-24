const $ = id => document.getElementById(id);
const naira = n => "₦" + Number(n).toLocaleString("en-NG");
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };

async function api(path, data) {
  let r, j;
  try {
    r = await fetch("/api/" + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
    j = await r.json();
  } catch { throw Error("We could not reach HostRx. Check your network and try again, or message us on WhatsApp."); }
  if (!r.ok) throw Error(j.error || "Something went wrong. Please try again.");
  return j;
}
async function run(button, status, fn) {
  button.disabled = true;
  try { await fn(); } catch (e) { status.textContent = e.message; } finally { button.disabled = false; }
}

/* Sample shop in the hero: nothing is sent anywhere. */
const goods = [
  ["Rice, 5 kg", 9500, '<path d="M12 14q12-6 24 0l5 34q-17 6-34 0Z" fill="#f3ead8"/><path d="M27 12q5 0 9 2l5 34q-6 2-11 2.5Z" fill="#d9c9a8"/><path d="M12 14q12 5 24 0l-3-7q-9 3-18 0Z" fill="#b92612"/><path d="M15 27h18l1 11H14Z" fill="#b92612"/>'],
  ["Eggs, 1 crate", 6200, '<g fill="#e2a878"><ellipse cx="13" cy="27" rx="7" ry="9"/><ellipse cx="25" cy="27" rx="7" ry="9"/><ellipse cx="37" cy="27" rx="7" ry="9"/></g><g fill="#f4cba6"><ellipse cx="11" cy="24" rx="3" ry="4"/><ellipse cx="23" cy="24" rx="3" ry="4"/><ellipse cx="35" cy="24" rx="3" ry="4"/></g><path d="M2 29q5 6 11 0 6 6 12 0 6 6 12 0 5 6 11 0l-4 17H6Z" fill="#8a7d74"/>'],
  ["Palm oil, 1 L", 2800, '<path d="M20 4h9v8q8 4 8 12v22q0 4-4 4H16q-4 0-4-4V24q0-8 8-12Z" fill="#e2571c"/><path d="M29 12q8 4 8 12v22q0 4-4 4h-5Z" fill="#b63d0c"/><path d="M19 2h11v7H19Z" fill="#ffcb2e"/><path d="M12 27h25v12H12Z" fill="#fff3cc"/>'],
  ["Tomatoes, basket", 4000, '<g fill="#d5321b"><circle cx="15" cy="22" r="9"/><circle cx="34" cy="22" r="9"/><circle cx="25" cy="16" r="10"/></g><path d="M25 7l3 4 5-1-4 4H21l-4-4 5 1Z" fill="#2f7a35"/><path d="M4 26h42l-5 23H9Z" fill="#b87a3d"/><path d="M5 31h40M7 38h36M8 45h34" stroke="#8a5423" stroke-width="2"/>']
];
const count = goods.map(() => 0);
const buttons = goods.map(([name, price, art], i) => {
  const li = el("li"), b = el("button"), n = el("i");
  b.type = "button";
  b.innerHTML = `<svg viewBox="0 0 50 52" width="50" height="52" aria-hidden="true">${art}</svg>`;
  n.hidden = true;
  b.append(el("span", name), el("b", naira(price)), n);
  b.onclick = () => { count[i]++; n.textContent = count[i]; n.hidden = false; showBasket(); };
  li.append(b); $("goods").append(li);
  return n;
});
const demoSum = () => goods.reduce((s, g, i) => s + g[1] * count[i], 0);
function showBasket() {
  const total = demoSum();
  $("demoTotal").textContent = total ? "Total " + naira(total) : "Your basket is empty";
  $("demoSend").disabled = !total;
}
$("demoSend").onclick = () => {
  $("demoMsg").textContent = "Hello, I want to order:\n" + goods.map((g, i) => count[i] ? `${count[i]} × ${g[0]}: ${naira(g[1] * count[i])}\n` : "").join("") + "Total: " + naira(demoSum());
  $("demoChat").hidden = false; $("demoBack").focus();
};
$("demoBack").onclick = () => {
  count.fill(0); buttons.forEach(n => { n.hidden = true; });
  $("demoChat").hidden = true; showBasket(); $("goods").querySelector("button").focus();
};
count[0] = 1; buttons[0].textContent = 1; buttons[0].hidden = false; showBasket();

/* Sample lesson */
const lessonNotes = [
  "This answers the question, but the chat may end there. The customer still does not know if you have it or how to get it.",
  "Good choice. It greets, gives the price, says it is available and asks one easy question that moves the order forward."
];
const replies = document.querySelectorAll("[data-reply]");
replies.forEach(b => b.onclick = () => {
  replies.forEach(x => x.setAttribute("aria-pressed", x === b));
  $("lessonNote").textContent = lessonNotes[b.dataset.reply];
});

/* DDEI affiliate referrals. Never block the page if storage or the network fails. */
const DDEI_API = "https://api.ddei.online";
const referral = (() => {
  const clean = v => { const c = String(v || "").trim().toUpperCase(); return /^DDEI-[0-9A-F]{8}$/.test(c) ? c : ""; };
  const incoming = clean(new URLSearchParams(location.search).get("ref"));
  try {
    if (!incoming) return clean(localStorage.getItem("hostrx-referral"));
    localStorage.setItem("hostrx-referral", incoming);
    let visitor = localStorage.getItem("hostrx-visitor");
    if (!visitor) localStorage.setItem("hostrx-visitor", visitor = crypto.randomUUID());
    fetch(DDEI_API + "/api/affiliates/click", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ referralCode: incoming, sessionId: visitor, product: "HOSTRX" }) }).catch(() => {});
  } catch {}
  return incoming;
})();
if (referral) {
  $("f-referral").value = referral;
  document.querySelectorAll("a[data-shop]").forEach(a => {
    const link = new URL(a.href);
    link.searchParams.set("text", `Referral code ${referral}. ${link.searchParams.get("text")}`);
    a.href = link.href;
  });
}
$("f-referral").onchange = e => { e.target.value = e.target.value.trim().toUpperCase(); };

/* Price and request form */
const form = $("order"), track = $("tracking");
const itemNames = { "Annual hosting": "Yearly hosting and support", "One-time website / app setup": "Set-up, paid once", "Domain registration": "Web address", hosting: "Yearly hosting and support", setup: "Set-up, paid once", domain: "Web address" };
function lines(target, items, total, label, note) {
  target.replaceChildren();
  for (const f of items) {
    if (f.ngn === 0 && !f.included) continue;
    const row = el("div", null, "line-item");
    row.append(el("span", itemNames[f.item] || f.item), el("strong", f.included ? "Included" : f.ngn === null ? "We will tell you" : naira(f.ngn)));
    target.append(row);
  }
  target.append(el("p", label + ": " + naira(total), "total"));
  if (note) target.append(el("p", note));
}
function showQuote(q) {
  const open = q.lines.some(l => l.ngn === null);
  lines($("quote"), q.lines, q.knownSubtotal, open ? "Known so far" : "First-year total", "We confirm the final price before you pay.");
}
const choices = () => Object.fromEntries(new FormData(form));
let turn = 0;
async function refreshPrice() {
  const mine = ++turn, v = choices();
  $("domainRow").hidden = v.domainMode === "none";
  $("hostingRow").hidden = v.build === "store";
  form.elements.domain.required = v.domainMode !== "none";
  try {
    const q = await api("quote", { hosting: v.hosting, build: v.build, domainMode: v.domainMode, domain: "example.com" });
    if (mine === turn) showQuote(q);
  } catch (e) { if (mine === turn) $("quote").replaceChildren(el("p", v.hosting === "none" && v.build === "none" && v.domainMode === "none" ? "Choose what you want to see the price." : e.message)); }
}
const matching = { store: "business", website: "starter", app: "custom" };
form.elements.build.addEventListener("change", e => { if (matching[e.target.value]) form.elements.hosting.value = matching[e.target.value]; });
for (const n of ["build", "hosting", "domainMode"]) form.elements[n].addEventListener("change", refreshPrice);
document.querySelectorAll("[data-build]").forEach(b => b.onclick = () => {
  form.elements.build.value = b.dataset.build; form.elements.hosting.value = b.dataset.hosting;
  refreshPrice(); $("request").scrollIntoView(); form.elements.name.focus({ preventScroll: true });
});
form.onsubmit = e => {
  e.preventDefault();
  const site = form.elements.domain;
  site.value = site.value.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (form.elements.domainMode.value !== "none" && !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(site.value)) {
    $("orderStatus").textContent = "Check the web address. It should look like yourshop.com, with no spaces.";
    site.focus();
    return;
  }
  run(e.submitter, $("orderStatus"), async () => {
    const { phone, ...v } = choices();
    const x = await api("orders", { ...v, domain: v.domain.trim(), details: `WhatsApp: ${phone.trim()}\n${v.details}`, consent: form.elements.consent.checked });
    showQuote(x.quote);
    track.elements.id.value = x.id; track.elements.token.value = x.token; track.elements.token.type = "text";
    $("orderStatus").textContent = "Request sent. Copy your request number and private key below before you leave this page.";
    $("trackingResult").textContent = "We have your request. Keep the number and key: you need both to see our reply here.";
    $("copyKeys").hidden = false;
    form.elements.consent.checked = false;
    $("track").scrollIntoView();
  });
};
$("copyKeys").onclick = async () => {
  try { await navigator.clipboard.writeText(`HostRx request number: ${track.elements.id.value}\nPrivate key: ${track.elements.token.value}`); $("copyKeys").textContent = "Copied"; }
  catch { $("trackingResult").textContent = "Copying is blocked on this phone. Take a screenshot of the number and key instead."; }
};

/* Tracking and payment */
const paymentsOn = fetch("/api/health").then(r => r.json()).then(j => j.payments === true).catch(() => false);
const creds = () => ({ id: track.elements.id.value.trim(), token: track.elements.token.value.trim() });
const statusText = { requested: "We have your request and are preparing your price.", approved: "Your price is ready. Please check it below.", payment_pending: "Waiting for your payment.", paid: "Payment received. We will start work.", test_paid: "Test payment recorded. No real money was taken.", in_fulfilment: "We are working on it.", completed: "Finished and handed over to you." };
const stageText = { app_creation: "Shop or website built", domain_setup: "Web address connected", hosting_ssl: "Site online and secure", handover: "Handed over to you" };
async function display(o) {
  const online = await paymentsOn;
  const box = $("trackingResult");
  box.replaceChildren(el("p", statusText[o.status] || "Status: " + String(o.status).replaceAll("_", " ")));
  for (const m of o.fulfilment || []) box.append(el("p", `${stageText[m.stage] || m.stage}: ${new Date(m.at).toLocaleDateString("en-NG", { dateStyle: "medium" })}`));
  if (o.approved) { const q = el("div"); lines(q, o.approved.fees, o.approved.total, "Total to pay", o.approved.notes || ""); box.append(q); }
  const payable = ["approved", "payment_pending"].includes(o.status);
  if (payable && !online) box.append(el("p", "Online payment is not open yet. We will message you with how to pay."));
  $("payment").hidden = !payable || !online; $("pay").hidden = !payable; $("verify").hidden = o.status !== "payment_pending";
}
track.onsubmit = e => { e.preventDefault(); run(e.submitter, $("trackingResult"), async () => display(await api("status", creds()))); };
$("pay").onclick = e => run(e.target, $("trackingResult"), async () => {
  if (!$("accept").checked) throw Error("Tick the box to agree to the price first.");
  const x = await api("pay", { ...creds(), accept: true });
  $("trackingResult").textContent = "Keep your request number and key before you go to the payment page. " + (x.mode === "test" ? "This is a test. No real money will be taken." : "");
  if (x.checkout) {
    const a = el("a", "Go to Paystack", "btn");
    a.href = x.checkout; a.target = "_blank"; a.rel = "noopener noreferrer";
    $("trackingResult").append(el("br"), a);
  }
});
$("verify").onclick = e => run(e.target, $("trackingResult"), async () => display(await api("verify", creds())));
refreshPrice();
