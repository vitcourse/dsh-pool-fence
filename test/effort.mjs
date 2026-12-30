import assert from 'node:assert/strict'
import { pickHighestEffort, createEffortResolver, applyEconomyEffort, EFFORT_ORDER } from '../effort.js'

export async function run(){
  let checks=0
  const eq=(a,b)=>{assert.deepEqual(a,b);checks++}
  const mk=list=>({reasoning:{efforts:list}})
  eq(pickHighestEffort(mk([{id:'low'},{id:'high'},{id:'max'}])),'max')
  eq(pickHighestEffort(mk([{id:'low'},{id:'high'}])),'high')
  eq(pickHighestEffort(mk([{id:'low'},{id:'medium'},{id:'high'},{id:'xhigh'},{id:'max'}])),'max')
  eq(pickHighestEffort(mk(['low','high'])),'high')
  eq(pickHighestEffort(mk(['off','high','max'])),'max')
  eq(pickHighestEffort(mk([{id:'off'}])),null)
  eq(pickHighestEffort(mk([{id:'none'},{id:'disabled'}])),null)
  eq(pickHighestEffort(mk([])),null)
  eq(pickHighestEffort({}),null)
  eq(pickHighestEffort(undefined),null)
  eq(pickHighestEffort(mk([{id:'minimal'},{id:'xhigh'}])),'xhigh')
  eq(pickHighestEffort(mk([{id:'custom-low'},{id:'custom-ultra'}])),'custom-ultra') // unknown vendor ids: last wins
  assert.ok(EFFORT_ORDER.includes('max'));checks++

  // Injection: set the highest supported effort, or drop a caller guess when unsupported.
  eq(applyEconomyEffort({provider:'p',model:'m'},{state:'ok',effort:'max'}),{provider:'p',model:'m',reasoning_effort:'max'})
  eq(applyEconomyEffort({provider:'p',model:'m',reasoning_effort:'low'},{state:'ok',effort:'high'}),{provider:'p',model:'m',reasoning_effort:'high'})
  eq(applyEconomyEffort({provider:'p',model:'m',reasoning_effort:'max'},{state:'ok',effort:null}),{provider:'p',model:'m'})
  eq(applyEconomyEffort({provider:'p',model:'m',reasoning_effort:'max'},{state:'unknown',effort:null}),{provider:'p',model:'m'})
  eq(applyEconomyEffort({provider:'p',model:'m',reasoning_effort:'max'},{state:'error',effort:null}),{provider:'p',model:'m'})
  eq(applyEconomyEffort(null,{state:'ok',effort:'max'}),{reasoning_effort:'max'})

  // Resolver: caching, unknown (no llm), error propagation and TTL expiry.
  let calls=0, clock=1000, fail=false
  const info=provider=>({provider,id:'m',name:'m',reasoning:{efforts:[{id:'low'},{id:'high'}]}})
  const ctx={get:name=>name==='llm'?{resolveModelInfo:async(p,m)=>{calls++;if(fail)throw Error('boom');return info(p)}}:undefined}
  const resolve=createEffortResolver(ctx,{now:()=>clock,ttl:60_000})
  eq(await resolve('p','m'),{state:'ok',effort:'high'});eq(calls,1)
  eq(await resolve('p','m'),{state:'ok',effort:'high'});eq(calls,1) // cached
  clock+=60_001;await resolve('p','m');eq(calls,2) // ttl expired
  fail=true;const err=await resolve('p','m2');assert.equal(err.state,'error');checks++;assert.equal(err.effort,null);checks++
  fail=false
  // No llm service: unknown, never throws, never blocks dispatch.
  const noLlm=createEffortResolver({get:()=>undefined})
  eq(await noLlm('p','m'),{state:'unknown',effort:null})
  eq(await noLlm(undefined,'m'),{state:'unknown',effort:null})
  eq(await noLlm('p',''),{state:'unknown',effort:null})
  // Error results are not cached, so a later successful lookup can recover.
  let flip=true;const flaky={get:()=>({resolveModelInfo:async()=>{if(flip)throw Error('temp');return info('p')}})}
  const r2=createEffortResolver(flaky);assert.equal((await r2('p','m')).state,'error');checks++;flip=false;eq(await r2('p','m'),{state:'ok',effort:'high'})
  return {checks,realModelCalls:0}
}
