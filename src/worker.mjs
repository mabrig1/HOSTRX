const reply=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});
// Charged every year. An online shop's first year is already inside its set-up fee below.
const prices={none:0,page:25000,business:100000,custom:0};
// Charged once. A shop costs 150,000 NGN to set up, first year included: hosting and its web address.
const setup={none:0,page:0,store:150000,app:0};
// A shop pays nothing more until its second year; a page on hostrx.online is simply yearly.
const yearOneIncluded=b=>b==="store";
const domainValid=d=>d.length<=253&&/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(d);
const clean=(x,n)=>typeof x==="string"?x.trim().slice(0,n):"";
function estimate(x){
 const hosting=x.hosting,build=x.build,domainMode=x.domainMode;
 if(!Object.hasOwn(prices,hosting)||!Object.hasOwn(setup,build)||!["none","existing","buy"].includes(domainMode))throw Error("Invalid service");
 if(build==="store"&&hosting!=="business")throw Error("An online shop comes with shop hosting");
 if(build==="page"&&hosting!=="page")throw Error("A page on hostrx.online comes with page hosting");
 if(hosting==="page"&&domainMode==="buy")throw Error("A page on hostrx.online uses a hostrx.online address, so there is no web address to buy");
 const domain=clean(x.domain,253).toLowerCase();
 if(domainMode!=="none"&&!domainValid(domain))throw Error("Enter a valid domain");
 if(hosting==="none"&&build==="none"&&domainMode==="none")throw Error("Select at least one service");
 const yearly=hosting==="custom"?null:prices[hosting];
 const hostingLine=yearOneIncluded(build)?{item:"Annual hosting",ngn:0,included:true}:{item:"Annual hosting",ngn:yearly};
 const domainLine=build==="store"||hosting==="page"?{item:"Domain registration",ngn:0,included:true}:{item:"Domain registration",ngn:domainMode==="buy"?null:0};
 return {hosting,build,domainMode,domain:domainMode==="none"?"":domain,lines:[{item:"One-time website / app setup",ngn:build==="app"?null:setup[build]},hostingLine,domainLine],knownSubtotal:setup[build]+(yearOneIncluded(build)?0:prices[hosting]),renewal:yearly,currency:"NGN",binding:false};
}
async function body(r){const reader=r.body?.getReader();if(!reader)throw Error("Missing body");const chunks=[];let n=0;try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>12000){await reader.cancel();throw Error("Request too large");}chunks.push(value);}}finally{reader.releaseLock()}const bytes=new Uint8Array(n);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}const x=JSON.parse(new TextDecoder().decode(bytes));if(!x||typeof x!=="object"||Array.isArray(x))throw Error("Invalid input");return x;}
async function matches(a,b){if(typeof a!=="string"||typeof b!=="string"||b.length<32)return false;const h=async v=>new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v)));const [x,y]=await Promise.all([h(a),h(b)]);return x.reduce((v,c,i)=>v|(c^y[i]),0)===0;}
const visible=o=>({id:o.id,created:o.created,status:o.status,quote:o.quote,approved:o.approved??null,paymentMode:o.paymentMode??null,steps:o.steps,fulfilment:(o.fulfilment||[]).map(({stage,at})=>({stage,at}))});
const steps=["Request received","Review availability and scope","Approve itemized quote","Verify customer payment","BuildRx application creation","Domain registration / connection","Cloudflare hosting and SSL","Owner verification and handover"];
async function provider(env,path,opts={}){const res=await fetch("https://api.paystack.co"+path,{...opts,redirect:"manual",headers:{Authorization:"Bearer "+env.PAYSTACK_SECRET_KEY,"Content-Type":"application/json"},signal:AbortSignal.timeout(15000)});const j=await res.json();if(!res.ok||j.status!==true)throw Error("Payment provider unavailable");return j.data;}
const referralFormat=/^DDEI-[0-9A-F]{8}$/;
// Commission is on the full price of a shop, which includes its web address. On anything else, a web
// address is a cost we pass on and earns nothing.
const commissionable=o=>o.approved.fees.reduce((s,f)=>f.item==="domain"&&o.quote.build!=="store"?s:s+f.ngn,0);
// Run inside the transaction that marks a live order paid. The alarm below reports it, and retries
// until DDEI accepts it.
async function queueCommission(tx,o){
 if(!o.referralCode)return;
 if(!commissionable(o)){o.commission="nothing-due";return;}
 o.commission="waiting";await tx.put("commission:"+o.id,true);await tx.setAlarm(Date.now());
}
async function reportSale(env,o){
 const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(o.email.trim().toLowerCase())));
 // The email is hashed: DDEI only needs to check that affiliates are not buying from themselves.
 const sale={referralCode:o.referralCode,reference:"hostrx-"+o.id,product:"HostRx "+({store:"online shop",page:"page",app:"custom project"}[o.quote.build]||"hosting"),amountNGN:commissionable(o),soldAt:o.paidAt,buyerEmailHash:[...hash].map(b=>b.toString(16).padStart(2,"0")).join("")};
 const res=await fetch((env.DDEI_API_URL||"https://api.ddei.online")+"/api/affiliates/hostrx-sales",{method:"POST",redirect:"manual",headers:{Authorization:"Bearer "+env.HOSTRX_SALES_SECRET,"Content-Type":"application/json"},body:JSON.stringify(sale),signal:AbortSignal.timeout(15000)});
 if(res.status===400)return "refused";
 if(!res.ok)throw Error("DDEI answered "+res.status);
 return (await res.json()).result;
}
export class HostRxOrders{
 constructor(ctx,env){this.s=ctx.storage;this.env=env;}
 async alarm(){
  const waiting=await this.s.list({prefix:"commission:",limit:20});let failed=0;
  for(const key of waiting.keys()){
   const orderKey="order:"+key.slice(11);
   try{
    if(!this.env.HOSTRX_SALES_SECRET)throw Error("HOSTRX_SALES_SECRET is not set");
    const result=await reportSale(this.env,await this.s.get(orderKey));
    await this.s.transaction(async tx=>{const o=await tx.get(orderKey);o.commission=result;await tx.put(orderKey,o);await tx.delete(key)});
   }catch(e){failed++;console.error("Commission not reported, will retry in an hour:",e.message)}
  }
  if(failed)await this.s.setAlarm(Date.now()+3600000);else if(waiting.size===20)await this.s.setAlarm(Date.now());
 }
 async fetch(r){try{
 const path=new URL(r.url).pathname, env=this.env;
 if(path==="/api/health")return reply({service:"hostrx",storage:"worker-durable-object",payments:env.ENABLE_PAYMENTS==="true"&&!!env.PAYSTACK_SECRET_KEY,swarm:!!env.SWARMLAB_ADMIN_TOKEN,affiliates:!!env.HOSTRX_SALES_SECRET,provisioning:"manual"});
 if(r.method!=="POST")return reply({error:"Method not allowed"},405);
 const x=await body(r);
 if(path==="/api/quote")return reply(estimate(x));
 const admin=await matches(r.headers.get("Authorization"),env.HOSTRX_ADMIN_TOKEN?"Bearer "+env.HOSTRX_ADMIN_TOKEN:null);
 if(path.startsWith("/api/admin/")&&!admin)return reply({error:"Unauthorized"},401);
 if(path==="/api/orders"){
  const quote=estimate(x),name=clean(x.name,100),email=clean(x.email,254),details=clean(x.details,1500),referralCode=clean(x.referralCode,40).toUpperCase();
  if(!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!details||x.consent!==true)throw Error("Name, email, requirements and consent required");
  if(referralCode&&!referralFormat.test(referralCode))return reply({error:"Check the referral code. It should look like DDEI-1A2B3C4D."},400);
  const id=crypto.randomUUID(),token=crypto.randomUUID()+crypto.randomUUID(),day=new Date().toISOString().slice(0,10);
  const o={id,token,created:new Date().toISOString(),name,email,details,quote,status:"requested",steps,...(referralCode&&{referralCode})};
  const accepted=await this.s.transaction(async tx=>{const daily=await tx.get("daily")||{};const count=daily.day===day?daily.count:0;if(count>=50)return false;await tx.put("daily",{day,count:count+1});await tx.put("order:"+id,o);return true});
  if(!accepted)return reply({error:"Daily request capacity reached; contact support"},429);
  return reply({...visible(o),token},201);
 }
 if(path==="/api/admin/list"){const rows=await this.s.list({prefix:"order:",limit:100,reverse:true});return reply({orders:[...rows.values()].map(({token,...o})=>o),limitedTo:100});}
 const id=clean(x.id,40);if(!/^[a-f0-9-]{36}$/.test(id))throw Error("Invalid request ID");
 const key="order:"+id,o=await this.s.get(key);
 if(!o||(!admin&&!await matches(x.token,o.token)))return reply({error:"Request not found"},404);
 if(path==="/api/status")return reply(visible(o));
 if(path==="/api/admin/approve"){
  const fees=["hosting","setup","domain"].map(k=>({item:k,ngn:x[k]}));
  if(fees.some(f=>!Number.isSafeInteger(f.ngn)||f.ngn<0||f.ngn>10000000))throw Error("Use whole naira amounts");
  if(o.quote.hosting==="none"&&x.hosting!==0||o.quote.build==="none"&&x.setup!==0||o.quote.domainMode!=="buy"&&x.domain!==0)throw Error("Do not charge for unrequested services");
  const total=fees.reduce((s,f)=>s+f.ngn,0);if(total<100)throw Error("Minimum approved total is 100 NGN");
  const result=await this.s.transaction(async tx=>{const current=await tx.get(key);if(current.status!=="requested")return false;current.approved={fees,total,currency:"NGN",notes:clean(x.notes,500)};current.status="approved";await tx.put(key,current);return true;});
  return result?reply({status:"approved"}):reply({error:"Already reviewed"},409);
 }
 if(path==="/api/admin/transfer"){
  const bankReference=clean(x.bankReference,160);if(!bankReference)return reply({error:"Enter the bank transfer reference"},400);
  if(o.status!=="approved")return reply({error:o.status==="payment_pending"?"Paystack checkout already started; verify that payment instead":"Approve the quotation first, and record each payment once"},409);
  if(x.amount!==o.approved.total)return reply({error:"The amount must match the approved total of "+o.approved.total+" NGN"},400);
  const recorded=await this.s.transaction(async tx=>{const c=await tx.get(key);if(c.status!=="approved")return false;c.status="paid";c.paymentMode="transfer";c.bankReference=bankReference;c.paidAt=new Date().toISOString();await queueCommission(tx,c);await tx.put(key,c);return true});
  return recorded?reply({status:"paid"}):reply({error:"Payment already recorded"},409);
 }
 if(path==="/api/admin/fulfilment"){
  if(o.status!=="paid"&&o.status!=="in_fulfilment")return reply({error:"Verified live payment required"},409);
  const stage=clean(x.stage,40),evidence=clean(x.evidence,500),allowed=["app_creation","domain_setup","hosting_ssl","handover"];
  if(!allowed.includes(stage)||!evidence)throw Error("Stage and operator evidence required");
  const updated=await this.s.transaction(async tx=>{const c=await tx.get(key);if(!["paid","in_fulfilment"].includes(c.status))return false;const log=c.fulfilment||[];if(log.some(i=>i.stage===stage))return false;log.push({stage,evidence,at:new Date().toISOString()});c.fulfilment=log;c.status=stage==="handover"?"completed":"in_fulfilment";if(stage==="handover"&&!allowed.slice(0,3).every(s=>log.some(i=>i.stage===s)))return false;await tx.put(key,c);return true});
  return updated?reply({status:"recorded"}):reply({error:"Invalid or duplicate stage; record preceding stages before handover"},409);
 }
 if(path==="/api/admin/plan"){
  if(!env.SWARMLAB_ADMIN_TOKEN)return reply({error:"SwarmLab credential not configured"},503);
  const mission="Prepare a non-executing HostRx fulfilment plan for the following service selections. Do not purchase, deploy, register, charge, or claim any action occurred. Separate registration, quote review, payment verification, BuildRx creation, domain ownership, SSL and handover. Service selections: "+JSON.stringify({hosting:o.quote.hosting,build:o.quote.build,domainMode:o.quote.domainMode});
  const res=await fetch("https://swarmlab.mabrigkorie.org/api/run",{method:"POST",redirect:"manual",headers:{Authorization:"Bearer "+env.SWARMLAB_ADMIN_TOKEN,"Content-Type":"application/json"},body:JSON.stringify({mission,consent:true,provider:"openrouter",save:false}),signal:AbortSignal.timeout(120000)});
  if(!res.ok)return reply({error:"SwarmLab unavailable",upstreamStatus:res.status},503);
  const plan=await res.json();return reply({status:plan.status,results:plan.results,verification:plan.verification});
 }
 if(path==="/api/pay"||path==="/api/verify"){
  if(env.ENABLE_PAYMENTS!=="true"||!env.PAYSTACK_SECRET_KEY)return reply({error:"Payments not enabled"},503);
  const mode=env.PAYSTACK_SECRET_KEY.startsWith("sk_test_")?"test":env.PAYSTACK_SECRET_KEY.startsWith("sk_live_")?"live":null;if(!mode)return reply({error:"Payment configuration invalid"},503);
  if(!o.approved||!["approved","payment_pending","paid","test_paid"].includes(o.status))return reply({error:"Quote must be approved"},409);
  if(["paid","test_paid"].includes(o.status))return reply(visible(o));
  if(path==="/api/pay"){
   if(x.accept!==true)return reply({error:"Accept the approved quote first"},400);
   if(o.status==="payment_pending"&&o.checkout&&o.paymentMode===mode)return reply({checkout:o.checkout,mode});
   const reserve=await this.s.transaction(async tx=>{const c=await tx.get(key);if(c.status!=="approved")return false;c.status="payment_pending";c.reference="hostrx-"+crypto.randomUUID();c.paymentMode=mode;await tx.put(key,c);return c;});
   if(!reserve)return reply({error:"Checkout already started; verify payment or contact support"},409);
   const p=await provider(env,"/transaction/initialize",{method:"POST",body:JSON.stringify({email:reserve.email,amount:reserve.approved.total*100,currency:"NGN",reference:reserve.reference,callback_url:"https://hostrx.online/#track"})});
   const u=new URL(p.authorization_url);if(u.protocol!=="https:"||u.hostname!=="checkout.paystack.com"||p.reference!==reserve.reference)throw Error("Invalid checkout response");
   await this.s.transaction(async tx=>{const c=await tx.get(key);if(c.reference===reserve.reference){c.checkout=u.href;await tx.put(key,c)}});return reply({checkout:u.href,mode});
  }
  if(!o.reference||o.paymentMode!==mode)return reply({error:"No matching payment session"},409);
  const p=await provider(env,"/transaction/verify/"+encodeURIComponent(o.reference));
  if(p.status!=="success"||p.reference!==o.reference||p.amount!==o.approved.total*100||p.currency!=="NGN"||p.domain!==mode)return reply({error:"Payment not verified"},409);
  await this.s.transaction(async tx=>{const c=await tx.get(key);if(c.reference===o.reference&&c.status==="payment_pending"){c.status=mode==="live"?"paid":"test_paid";c.paidAt=new Date().toISOString();if(mode==="live")await queueCommission(tx,c);await tx.put(key,c)}});
  return reply(visible(await this.s.get(key)));
 }
 return reply({error:"Not found"},404);
 }catch(e){return reply({error:"Request could not be completed. Check inputs or contact support."},400)}}
}
export default {async fetch(r,env){const url=new URL(r.url);if(!url.pathname.startsWith("/api/"))return env.ASSETS.fetch(r);if(r.method==="POST"&&r.headers.get("Origin")&&r.headers.get("Origin")!==url.origin)return reply({error:"Cross-origin request blocked"},403);return env.ORDERS.get(env.ORDERS.idFromName("hostrx-v1")).fetch(r)}};
