// Scripted local lifecycles only. Never call a provider or run an actual tool body.
import assert from 'node:assert/strict'
import { mountRecovery } from '../resilience.js'
import { compile, routeKey } from '../policy.js'
import { ordered } from './tickets.mjs'

const a={provider:'gateway',model:'flash'}, b={provider:'spare',model:'flash'}, c={provider:'extra',model:'other'}
const high={provider:'director',model:'large'}, otherHigh={provider:'spare',model:'large'}, pool=compile({low:[a,b,c],high:[high,otherHigh]})
const refusal={status:402,code:'QUOTA',message:'insufficient_balance https://billing.invalid/private'}
const val=x=>({get:()=>x})

function fixture({outsource=false,routes=[a,b,high],scope='preferred',preference=a,lastLow,lastHigh,failover=true,parallel='4'}={}) {
  const config={mode:val('auto'),adaptive:val(true),strategy:val(outsource?'outsource':'economy'),failover:val(failover),integrity:val(true),
    lastLow:val(lastLow?routeKey(lastLow):''),lastHigh:val(lastHigh?routeKey(lastHigh):''),outsourceLow:val(outsource?routeKey(preference):''),economyLow:val(outsource?'':routeKey(preference)),economyParallel:val(parallel),gatewayRetry:val(scope),stallMinutes:val('5')}
  let stamp=1000, seq=0, beforeResolve, selected=routes
  const agents=new Map(), h={}, starts=[], notes=[], cleanup=[], contexts=[]
  const lead={id:'lead',session:{header:{id:'lead'},ownEvents:()=>[]},status:'running',steer:m=>notes.push(m)}
  const root=outsource?{id:'main',session:{header:{id:'main'},ownEvents:()=>[]}}:lead
  if(outsource){lead.session.header={id:'lead',origin:'subagent',delegationDepth:1,parentSession:root.id};lead.model={current:()=>high};lead.session.ownEvents=()=>[{type:'subagent/descriptor',data:{mode:'continuable',provider:'spawn'}},{type:'model/selection',data:high}]}
  agents.set(root.id,root);agents.set(lead.id,lead)
  const emit=(who,type,data)=>{ if(who.history)who.history.push({type,data}); h['session/event'](who.session,{type,data}) }
  const order=(who,prompt)=>emit(who,'user/message',{source:{kind:'agent-message',senderSessionId:lead.id},content:[{type:'text',text:'Agent lead sent a message: '+prompt}]})
  const spawn=(route=a,prompt=ordered,name='task-'+(++seq))=>{
    const history=[],id='id-'+name
    const x={id,name,history,session:{header:{id,parentSession:lead.id,origin:'subagent',delegationDepth:outsource?2:1},ownEvents:()=>history},
      model:{current:()=>route},inbox:{nextStep:[],nextTurn:[]},status:'running'}
    agents.set(id,x);h['subagent/start']({id,provider:'spawn',local:true,runId:id,parentSessionId:lead.id});order(x,prompt)
    return x
  }
  const ctx={agents:{get:id=>agents.get(id)},get:()=>({allowedRoutes:()=>selected}),on:(k,v)=>h[k]=v,effect:fn=>cleanup.push(fn()),
    systemPrompt:{context:p=>contexts.push(p),getContextOrder:()=>0},subagents:{rootOf:()=>root,capacityOf:()=>({running:outsource?1:0,limit:8}),namesOf:x=>({self:x.name}),
      async startActivation(spec){
        const worker=spawn(spec.agentOptions,spec.prompt[0].text,spec.name)
        starts.push({worker,spec});return {childId:worker.id,name:worker.name}
      },async selectModel(){throw Error('unexpected in-place switch')}}}
  const mod=mountRecovery(ctx,{config,applies:()=>true,native:{maxDepth:()=>2},sync(){},readPools:()=>pool,now:()=>stamp,relayGraceMs:200,
    resolveEffort:async provider=>{beforeResolve?.();return {state:'ok',effort:provider===b.provider?'high':null}}})
  const finish=(x,failure=refusal)=>h['agent/request-finish']({agent:x,turn:1,step:x.history.some(e=>e.type==='tool/call')?7:1,config:x.model.current(),
    signal:new AbortController().signal,reason:{kind:'error',failure}},async()=>undefined)
  const turn=(x,failure=refusal)=>emit(x,'turn/end',{turn:1,reason:failure?{kind:'error',error:failure}:{kind:'completed'}})
  const end=(x,stopReason='error')=>{agents.delete(x.id);h['subagent/end']({id:x.id,runId:x.id,stopReason})}
  const fail=async(x,f=refusal)=>{await finish(x,f);turn(x,f);end(x);await mod.flush()}
  const tool=x=>emit(x,'tool/call',{name:'write',arguments:JSON.stringify({file_path:'module.js'})})
  const user=(text,who=lead)=>emit(who,'user/message',{source:{kind:'user'},content:[{type:'text',text}]})
  const dispatch=async name=>h['tools/execute']({agent:lead,name:'subagent',arguments:{name,prompt:ordered,...a}},async()=>{await Promise.resolve();return {child:spawn(a,ordered,name)}})
  return {spawn,starts,notes,mod,finish,fail,turn,end,tool,user,dispatch,lead,root,blocked:()=>mod.cooling(lead,a),hint:()=>contexts[0].text({agent:lead}),
    advance:ms=>stamp+=ms,allow:list=>selected=list,onResolve:fn=>beforeResolve=fn,clear:()=>cleanup.forEach(fn=>fn())}
}

export async function run(){
  let cases=0
  const check=async(options,fn)=>{const x=fixture(options);try{await fn(x);cases++}finally{x.clear()}}
  await check({routes:[a,high]},async x=>{
    const old=x.spawn();x.tool(old);await x.finish(old);await x.finish(old)
    assert.equal(x.starts.length,0);x.turn(old);assert.equal(x.starts.length,0);x.end(old);await x.mod.flush()
    assert.equal(x.starts.length,1);const {worker,spec}=x.starts[0]
    assert.notEqual(worker.id,old.id);assert.deepEqual(spec.agentOptions,a);assert.equal(spec.parent,x.lead)
    assert.match(spec.prompt[0].text,/module.js/);assert.doesNotMatch(spec.prompt[0].text,/billing.invalid/)
    assert.match(x.notes[0].content[0].text,/同模型新会话/);assert.equal(x.blocked(),false)
    await x.fail(worker);assert.equal(x.starts.length,1);assert.equal(x.blocked(),true);assert.match(x.hint(),/未接力/)
    x.advance(600000);assert.ok(x.blocked());x.user('继续');assert.ok(!x.blocked())
    const test=await x.dispatch('probe');assert.ok(test.child);assert.ok((await x.dispatch('another')).isError)
    await x.fail(test.child);assert.ok(x.blocked());assert.equal(x.starts.length,1,'failed probe must not respawn')
  })
  await check({routes:[a,b,c,high]},async x=>{
    const old=x.spawn();x.tool(old);await x.fail(old);await x.fail(x.starts[0].worker)
    const next=x.starts[1];assert.deepEqual(next.spec.agentOptions,{...b,reasoningEffort:'high'})
    assert.match(next.spec.prompt[0].text,/第2棒/);assert.match(next.spec.prompt[0].text,/module.js/)
    assert.equal(next.spec.prompt[0].text.split('=== 原工单开始 ===').length,2)
    await x.fail(next.worker);assert.deepEqual(x.starts[2].spec.agentOptions,c);await x.fail(x.starts[2].worker)
    assert.equal(x.starts.length,3);assert.deepEqual(x.mod.relays.map(s=>s.sameRoute),[true,false,false])
    assert.match(x.hint(),/已达接力上限/)
  })
  await check({},async x=>{
    const one=x.spawn(),two=x.spawn();await x.fail(one);assert.ok(!x.blocked());await x.fail(two)
    assert.ok(x.blocked());assert.equal(x.starts[1].spec.agentOptions.provider,b.provider)
    x.turn(x.starts[0].worker,null);x.end(x.starts[0].worker,'completed');assert.ok(x.blocked(),'late successful sibling is not a recovery probe')
  })
  await check({},async x=>{await x.fail(x.spawn());x.advance(90001);await x.fail(x.spawn());assert.ok(!x.blocked());assert.equal(x.starts[1].spec.agentOptions.provider,a.provider)})
  await check({},async x=>{await x.fail(x.spawn());x.advance(91000);await x.fail(x.starts[0].worker);assert.equal(x.starts[1].spec.agentOptions.provider,b.provider,'same ticket only gets one same-route attempt')})
  await check({},async x=>{const old=x.spawn();await x.finish(old);x.turn(old,null);x.end(old,'completed');await x.mod.flush();assert.equal(x.starts.length,0);await x.fail(x.spawn());assert.ok(!x.blocked())})
  await check({},async x=>{const old=x.spawn();await x.finish(old);x.turn(old);x.end(old,'aborted');await x.mod.flush();assert.equal(x.starts.length,0);assert.ok(!x.blocked())})
  await check({},async x=>{
    x.onResolve(()=>x.mod.cancel(x.lead));await x.fail(x.spawn());assert.equal(x.starts.length,0)
    assert.doesNotMatch(x.hint(),/接力确认中/)
  })
  await check({},async x=>{
    // The second child settles while the first relay is resolving model metadata.
    const old=x.spawn(),other=x.spawn(a,ordered+'\n【固定模型】')
    await x.finish(other);x.turn(other);x.onResolve(()=>{x.onResolve(null);x.end(other)})
    await x.fail(old);assert.ok(x.blocked());assert.equal(x.starts.length,1)
    assert.deepEqual(x.starts[0].spec.agentOptions,{...b,reasoningEffort:'high'})
  })
  await check({},async x=>{
    const old=x.spawn();await x.finish(old);x.turn(old);await x.mod.flush();x.end(old)
    assert.equal(x.starts.length,0,'late settlement must not restart a timed-out relay')
    assert.doesNotMatch(x.hint(),/接力确认中/)
  })
  await check({},async x=>{
    const old=x.spawn();await x.finish(old);x.turn(old);x.user('继续',old);x.end(old);await x.mod.flush()
    assert.equal(x.starts.length,0);assert.doesNotMatch(x.hint(),/接力确认中/)
  })
  await check({},async x=>{x.onResolve(()=>x.allow([b,high]));await x.fail(x.spawn());assert.equal(x.starts.length,0,'lost authorization')})
  await check({},async x=>{const old=x.spawn();x.user('继续',old);await x.fail(old);assert.equal(x.starts.length,0)})
  await check({},async x=>{await x.fail(x.spawn(a,ordered+'\n【固定模型】'));assert.equal(x.starts.length,0)})
  await check({},async x=>{await x.fail(x.spawn(),{code:'RATE_LIMIT',status:429});assert.equal(x.starts.length,0);assert.ok(!x.blocked())})
  await check({failover:false},async x=>{await x.fail(x.spawn());assert.equal(x.starts.length,0);assert.ok(!x.blocked())})
  for (const opt of [{scope:'off'},{preference:b}]) await check({...opt,routes:[a,high]},async x=>{await x.fail(x.spawn());assert.equal(x.starts.length,0);assert.ok(x.blocked())})
  await check({preference:b,scope:'all'},async x=>{await x.fail(x.spawn());assert.deepEqual(x.starts[0].spec.agentOptions,a)})
  for (const parallel of ['4','8']) await check({parallel},async x=>{const burst=await Promise.all(Array.from({length:9},(_,i)=>x.dispatch('job-'+i)));assert.equal(burst.filter(r=>r.child).length,Number(parallel))})
  await check({lastLow:b,routes:[a,b,c,high]},async x=>{
    await x.fail(x.spawn());await x.fail(x.starts[0].worker)
    assert.equal(x.starts[1].spec.agentOptions.provider,c.provider)
    await x.fail(x.starts[1].worker);assert.equal(x.starts[2].spec.agentOptions.provider,b.provider)
  })
  for (const failover of [true,false]) await check({lastLow:a,lastHigh:high,routes:[a,b,high,otherHigh],failover},async x=>{
    const guard=route=>x.mod.check({agent:x.lead,name:'subagent',arguments:{...route,prompt:ordered}})
    assert.match(guard(a),/最后备用/);assert.match(guard(high),/最后备用/)
    assert.equal(guard(b),undefined);assert.equal(guard(otherHigh),undefined)
    assert.equal(x.mod.preferred(x.lead,pool,'low'),undefined)
    x.allow([a,high]);assert.equal(guard(a),undefined);assert.equal(guard(high),undefined)
    assert.equal(x.mod.preferred(x.lead,pool,'low'),a)
  })
  await check({outsource:true,routes:[a,b,high],lastLow:b},async x=>{
    const old=x.spawn();x.tool(old);await x.fail(old)
    assert.equal(x.starts.length,1);assert.equal(x.starts[0].spec.parent,x.lead);assert.deepEqual(x.starts[0].spec.agentOptions,a)
    await x.fail(x.starts[0].worker);assert.equal(x.starts[1].spec.agentOptions.provider,b.provider);assert.equal(x.blocked(),true)
    assert.equal(x.mod.cooling(x.root,a),true);x.user('继续',x.root);assert.equal(x.blocked(),false)
  })
  await check({outsource:true,parallel:'1'},async x=>{
    assert.match(x.hint(),/外包执行池并发：0\/1/)
    const r=await Promise.all([x.dispatch('one'),x.dispatch('two')]);assert.equal(r.filter(x=>x.child).length,1);assert.equal(r.filter(x=>x.isError).length,1)
  })
  await check({outsource:true,routes:[a,high]},async x=>{
    await x.fail(x.spawn());await x.fail(x.starts[0].worker);assert.equal(x.blocked(),true);assert.equal(x.starts.length,1)
    x.user('继续',x.root);const r=await Promise.all([x.dispatch('one'),x.dispatch('two')]);assert.equal(r.filter(v=>v.child).length,1)
  })
  return {cases,realModelCalls:0}
}
