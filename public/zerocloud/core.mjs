export const catalog=[
  {
    "id": "local",
    "name": "Local computer",
    "kinds": [
      "python",
      "train",
      "inference",
      "voice"
    ],
    "gpu": "optional",
    "url": "https://www.python.org/",
    "note": "No cloud provider charge; electricity, internet and available RAM still matter."
  },
  {
    "id": "cloudflare",
    "name": "Cloudflare Workers",
    "kinds": [
      "static",
      "edge",
      "bot"
    ],
    "gpu": "no",
    "url": "https://developers.cloudflare.com/workers/",
    "note": "Check runtime, request and plan limits."
  },
  {
    "id": "telegram",
    "name": "Telegram Serverless",
    "kinds": [
      "bot",
      "edge"
    ],
    "gpu": "no",
    "url": "https://core.telegram.org/bots/serverless/",
    "note": "Check account access and supported bot runtime."
  },
  {
    "id": "railway",
    "name": "Railway",
    "kinds": [
      "python",
      "bot",
      "database"
    ],
    "gpu": "no",
    "url": "https://railway.com/pricing",
    "note": "Check credits, billing and service limits."
  },
  {
    "id": "kaggle",
    "name": "Kaggle",
    "kinds": [
      "python",
      "train",
      "inference"
    ],
    "gpu": "optional",
    "url": "https://www.kaggle.com/docs/notebooks",
    "note": "Notebook jobs only; check session, quota and permitted use."
  },
  {
    "id": "colab",
    "name": "Google Colab",
    "kinds": [
      "python",
      "train",
      "inference"
    ],
    "gpu": "optional",
    "url": "https://research.google.com/colaboratory/faq.html",
    "note": "Notebook jobs only; availability changes."
  },
  {
    "id": "lightning",
    "name": "Lightning AI",
    "kinds": [
      "python",
      "train",
      "inference"
    ],
    "gpu": "optional",
    "url": "https://lightning.ai/",
    "note": "Verify actual account entitlement and overages."
  },
  {
    "id": "modal",
    "name": "Modal",
    "kinds": [
      "python",
      "train",
      "inference",
      "voice"
    ],
    "gpu": "optional",
    "url": "https://modal.com/pricing",
    "note": "Check billing, credits and hard spending limit."
  },
  {
    "id": "huggingface",
    "name": "Hugging Face Spaces",
    "kinds": [
      "inference",
      "voice"
    ],
    "gpu": "optional",
    "url": "https://huggingface.co/docs/hub/spaces-overview",
    "note": "Check hardware eligibility and execution restrictions."
  },
  {
    "id": "vercel",
    "name": "Vercel",
    "kinds": [
      "static",
      "edge"
    ],
    "gpu": "no",
    "url": "https://vercel.com/pricing",
    "note": "Check commercial-use eligibility; do not assume Hobby permits it."
  },
  {
    "id": "supabase",
    "name": "Supabase",
    "kinds": [
      "database",
      "edge"
    ],
    "gpu": "no",
    "url": "https://supabase.com/pricing",
    "note": "Check database, function, storage and egress limits."
  },
  {
    "id": "free-llm",
    "name": "FreeLLMAPI / model gateway",
    "kinds": [
      "inference"
    ],
    "gpu": "no",
    "url": "https://openrouter.ai/models",
    "note": "Verify model availability, request caps, gateway hosting and cost."
  }
];
export function plan(job,evidence,now=Date.now()){
 const kinds=["static","edge","bot","python","train","inference","database","voice"];
 const goodNum=(n,min,max)=>typeof n==="number"&&Number.isFinite(n)&&n>=min&&n<=max;
 if(!job||!kinds.includes(job.kind)||!goodNum(job.minutes,1,1440)||!goodNum(job.ramGB,0,1024)||typeof job.gpu!=="boolean"||typeof job.commercial!=="boolean")throw Error("Invalid workload");
 if(!Array.isArray(evidence)||evidence.length>catalog.length||new Set(evidence.map(e=>e?.id)).size!==evidence.length||evidence.some(e=>!e||!catalog.some(p=>p.id===e.id)))throw Error("Invalid provider evidence");
 const rows=catalog.map(p=>{
  const e=evidence.find(x=>x.id===p.id), reasons=[];
  if(!p.kinds.includes(job.kind))reasons.push("Unsupported workload");
  if(job.gpu&&p.gpu==="no")reasons.push("No GPU execution");
  if(!e)reasons.push("No current account evidence");
  else{
   if(!goodNum(e.checkedAt,0,now)||now-e.checkedAt>86400000||!goodNum(e.expiresAt,now+job.minutes*60000,now+366*86400000))reasons.push("Evidence stale or expires before job ends");
   if(e.eligible!==true)reasons.push("Account eligibility not confirmed");
   if(e.zeroCap!==true)reasons.push("Zero incremental provider charge / hard cap not confirmed");
   if(job.commercial&&e.commercial!==true)reasons.push("Commercial permission not confirmed");
   if(job.gpu&&e.gpu!==true)reasons.push("GPU allocation not confirmed");
   if(!goodNum(e.remainingMinutes,0,1000000)||e.remainingMinutes<job.minutes)reasons.push("Insufficient verified remaining minutes");
   if(!goodNum(e.maxJobMinutes,0,1000000)||e.maxJobMinutes<job.minutes)reasons.push("Session limit too short");
   if(!goodNum(e.ramGB,0,1024)||e.ramGB<job.ramGB)reasons.push("Insufficient verified RAM");
   if(typeof e.reference!=="string"||!e.reference.trim()||e.reference.length>240)reasons.push("Missing evidence reference");
  }
  return {id:p.id,name:p.name,eligible:reasons.length===0,reasons,remainingMinutes:e&&goodNum(e.remainingMinutes,0,1000000)?e.remainingMinutes:null};
 });
 const candidates=rows.filter(r=>r.eligible).sort((a,b)=>b.remainingMinutes-a.remainingMinutes||a.id.localeCompare(b.id));
 return {mode:"advisory-only",budgetUSD:0,job:{kind:job.kind,minutes:job.minutes,ramGB:job.ramGB,gpu:job.gpu,commercial:job.commercial},status:candidates.length?"operator-review":"blocked",primary:candidates[0]?.id??null,fallbacks:candidates.slice(1).map(r=>r.id),providers:rows,notice:"Based only on operator-entered evidence; no provider contacted, quota reserved or workload launched. Recheck all costs, limits and terms before execution."};
}
export function reserve(evidence,id,job,now=Date.now()){
 const result=plan(job,evidence,now);
 if(!result.providers.some(p=>p.id===id&&p.eligible))throw Error("Reservation blocked by policy");
 return evidence.map(e=>e.id===id?{...e,remainingMinutes:e.remainingMinutes-job.minutes}:e);
}
