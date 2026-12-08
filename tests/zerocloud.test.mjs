import assert from 'node:assert/strict';
import {plan,reserve} from '../public/zerocloud/core.mjs';
const now=1796688000000,job={"kind":"train","minutes":30,"ramGB":8,"gpu":true,"commercial":false},good={"id":"kaggle","checkedAt":1796688000000,"expiresAt":1796691600000,"eligible":true,"zeroCap":true,"commercial":false,"gpu":true,"remainingMinutes":60,"maxJobMinutes":60,"ramGB":16,"reference":"fixture"};
const cases=[["unknown quotas block",()=>plan(job,[],now).status==="blocked"],
["verified GPU candidate",()=>plan(job,[good],now).primary==="kaggle"],
["no overages cap blocks",()=>plan(job,[{...good,zeroCap:false}],now).status==="blocked"],
["commercial restriction",()=>plan({...job,commercial:true},[good],now).status==="blocked"],
["expired entitlement",()=>plan(job,[{...good,expiresAt:now+1000}],now).status==="blocked"],
["stale evidence",()=>plan(job,[{...good,checkedAt:now-86400001}],now).status==="blocked"],
["RAM guard",()=>plan(job,[{...good,ramGB:4}],now).status==="blocked"],
["GPU guard",()=>plan(job,[{...good,gpu:false}],now).status==="blocked"],
["session guard",()=>plan(job,[{...good,maxJobMinutes:10}],now).status==="blocked"],
["quota guard",()=>plan(job,[{...good,remainingMinutes:29}],now).status==="blocked"],
["fallback ordering",()=>plan(job,[good,{...good,id:"colab",remainingMinutes:90}],now).primary==="colab"],
["simulate deduction",()=>reserve([good],"kaggle",job,now)[0].remainingMinutes===30],
["blocked reservation",()=>{try{reserve([],"kaggle",job,now);return false}catch{return true}}],
["invalid job",()=>{try{plan({...job,minutes:-1},[],now);return false}catch{return true}}],
["duplicate provider",()=>{try{plan(job,[good,good],now);return false}catch{return true}}],
["unsupported GPU platform",()=>plan(job,[{...good,id:"cloudflare"}],now).status==="blocked"]];
for(const [name,test] of cases){assert.ok(test(),name);console.log('PASS '+name)}
