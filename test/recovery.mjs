import assert from 'node:assert/strict'
import { ordered } from './tickets.mjs'
import { compile, roleOf } from '../policy.js'
import { mountRecovery, exhausted } from '../resilience.js'
import { missingPins, returnCheck } from '../contract.js'

export async function run(){
  const a={provider:"old",model:"shared"}, b={provider:"new",model:"shared"}, c={provider:"high",model:"strong"}
  const d={provider:"high",model:"alt"}, skipped={provider:"no-auth",model:"shared"}
  const pool=compile({low:[a,skipped,b],high:[c,d]})
  const val=x=>({get:()=>x})
  const q={code:"INSUFFICIENT_QUOTA",status:429}, bad={code:"RATE_LIMIT",status:429}
  assert.ok(exhausted(q));assert.ok(exhausted({status:402}));assert.ok(!exhausted(bad));assert.ok(!exhausted({status:401,code:q.code}))
  assert.equal(missingPins("【必保】不写入数据库\n【验收】1.5 ms","【必保】写入数据库\n【验收】15 ms").length,2)
  assert.equal(returnCheck("保持 5ms","用了 15ms").check.length,1)
  assert.equal(returnCheck("保持 5 ms","用了 5ms").check.length,0)
  assert.equal(returnCheck("【原样】x=02","x=2").exact.length,1)
  let tests=0
  async function scenario(opt={}){
    const cfg={strategy:val(opt.strategy || (opt.economy?'economy':'balanced')),adaptive:val(true),failover:val(true),integrity:val(true),stallMinutes:val("5"),abortStalled:val(!!opt.abort),mode:val("auto")}
    const agents=new Map(), log=[], context=[], events={}, cleanup=[]
    let t=1_000, on=true, selected=opt.high?c:a, swaps=0, interrupts=0
    const parent={id:"lead",session:{header:{id:"lead"},ownEvents:()=>[]}}
    const agent={id:"child",status:"running",session:{header:{id:"child",origin:"subagent",delegationDepth:1},ownEvents:()=>[
      {type:"subagent/descriptor",data:{provider:"spawn",mode:"continuable"}},{type:"model/selection",data:opt.high?c:a}]},
      model:{current:()=>selected}, inbox:{nextTurn:[],nextStep:[]},followup:m=>log.push(m)}
    agents.set(parent.id,parent);agents.set(agent.id,agent)
    const ctx={agents:{get:id=>agents.get(id)},subagents:{rootOf:()=>parent,
      async selectModel(id,route,auth){assert.equal(id,"child");assert.equal(auth.kind,"ancestor");assert.equal(auth.agent,parent);swaps++; if(opt.badRoute)throw Error();selected=route;return route},
      interrupt(){interrupts++}},get:()=>({allowedRoutes:()=>opt.none?[a,c]:[a,b,c,d]}),
      systemPrompt:{context:e=>context.push(e),getContextOrder:()=>100},on:(k,v)=>events[k]=v,effect:f=>cleanup.push(f())}
    const mod=mountRecovery(ctx,{config:cfg,applies:()=>on,readPools:()=>pool,native:{maxDepth:()=>2},sync:()=>{},now:()=>t})
    const emit=(name,payload)=>events[name]({agent,...payload})
    const send=(type,data={},who=agent)=>events["session/event"](who.session,{type,data})
    const ask={kind:"agent-message",senderSessionId:"lead"}
    emit("subagent/start",{id:"child",local:!opt.external,parentSessionId:"lead",provider:"spawn"})
    const prompt=(opt.economy && !opt.legacy?ordered+'\n':'')+"【原样】v1.02\n【必保】不写盘\n5 ms"+(opt.fixed?"【固定模型】":"")
    send("user/message",{content:[{type:"text",text:prompt}],source:ask})
    send("request/header")
    const check=msg=>mod.check({name:"subagent",agent,arguments:{...(opt.high?c:a),prompt:msg}})
    assert.ok(check("遗漏"));assert.equal(check(prompt),undefined)
    if(opt.tool)send("tool/call"); if(opt.text)emit("agent/assistant-stream",{frame:{type:"chunk",chunk:{type:"text-delta"}}})
    if(opt.pause)emit("agent/paused",{id:"p"})
    if(opt.slow){t+=301_000;mod.poll();mod.poll();assert.equal(interrupts,Number(!!opt.abort && !opt.pause && !opt.tool && !opt.text));assert.equal(context[0].text({agent:parent}).includes("无进展"),!opt.pause)}
    if(opt.cancel)on=false
    const ctrl=new AbortController()
    const deliver=async reason=>{ const p={agent,turn:1,step:1,reason:{kind:"error",failure:reason},signal:ctrl.signal,config:selected,usage:opt.usage}
      await events["agent/request-finish"](p,async()=>undefined)
      if(opt.stop)ctrl.abort(); if(opt.disable)on=false
      send("turn/end",{turn:1,reason:{kind:"error",error:reason}})
      agent.status="idle";emit("agent/status",{status:"idle"}) }
    try{
      if(!opt.slow)await deliver(opt.limit?bad:q)
      if(opt.ok){
        assert.equal(log.length,1);assert.deepEqual(selected,opt.high?d:b);assert.equal(swaps,1)
        assert.equal(log[0].source.kind,"dsh-pool-failover");assert.equal(roleOf(agent,pool),opt.high?"manager":"leaf")
        assert.match(check(prompt),/冷却/);t+=302_000;assert.equal(check(prompt),undefined)
        await deliver(q);assert.equal(log.length,1);assert.equal(swaps,1)
        agents.delete(agent.id)
        send("agent/inbox/spliced",{inserted:[{source:{kind:"subagent-settled",senderSessionId:"child"},content:[{type:"text",text:"【需上级判断】缺少输入文件"}]}]},parent)
        assert.match(context[0].text({agent:parent}),/未匹配 1 个原样项、1 个带单位/)
        assert.match(context[0].text({agent:parent}),/需上级判断/)
        send('user/message',{source:{kind:'user'},content:[{type:'text',text:'下一件事'}]},parent)
        assert.doesNotMatch(context[0].text({agent:parent}),/需上级判断/)
      }else {assert.equal(log.length,0);if(opt.economy)assert.equal(swaps,0)}
      tests++
    }finally{cleanup.forEach(f=>f())}
  }
  for (const o of [{ok:true,high:true,strategy:'outsource'},{ok:true,high:true,strategy:'performance'},{ok:true,economy:true},{economy:true,high:true},{economy:true,legacy:true},{ok:true},{ok:true,high:true},{usage:{inputTokens:8}},{limit:true},{tool:true},{text:true},{pause:true},{none:true},{external:true},{fixed:true},{cancel:true},{stop:true},{disable:true},{badRoute:true},{slow:true},{slow:true,abort:true},{slow:true,abort:true,pause:true},{slow:true,abort:true,text:true},{slow:true,abort:true,tool:true}])await scenario(o)
  return {scenarios:tests,realModelCalls:0}
}


// ---------------------------------------------------------------------------
// Mid-work quota exhaustion: relay a fresh same-pool child instead of stalling.
// ---------------------------------------------------------------------------
export async function runRelay(){
  const a={provider:"workbuddy",model:"kimi-k3.2-flash"}, b={provider:"workbuddy",model:"deepseek-v4.1-flash"}, c={provider:"openai-codex",model:"gpt-6.3-astra"}
  const d={provider:"qoder",model:"bare"}
  const extra={provider:'alternate',model:'large'},pool=compile({low:[a,b,d],high:[c,extra]})
  const val=x=>({get:()=>x})
  const q402={status:402,code:"PI_AI_ERROR",message:"402: {\"message\":\"workbuddy 上游失败：积分已耗尽（http 429）（code 14018）。…额度已用尽…\"}"}
  let tests=0, asserts=0
  const ok=(v,m)=>{assert.ok(v,m);asserts++}
  const eq=(x,y,m)=>{assert.equal(x,y,m);asserts++}

  async function scenario(opt={}){
    const cfg={strategy:val(opt.strategy || (opt.economy===false?'balanced':'economy')),adaptive:val(true),failover:val(opt.failover!==false),integrity:val(true),stallMinutes:val('5'),abortStalled:val(false),mode:val('auto'),economyHigh:val(''),economyLow:val('')}
    const agents=new Map(), starts=[], log=[], events={}, cleanup=[], relayHooks=[], contexts=[]
    let on=true, selected=opt.high?c:a
    const parent={id:'lead',status:'running',steer:m=>log.push(m),followup:m=>log.push(m),session:{header:{id:'lead'},ownEvents:()=>opt.parentEvents||[]}}
    const childEvents=[{type:'subagent/descriptor',data:{provider:'spawn',mode:'continuable',label:'Render scene'}},{type:'model/selection',data:selected}]
    if(opt.work!==false){
      childEvents.push({type:'turn/start',data:{}},{type:'step/start',data:{step:1}},{type:'tool/call',data:{name:'write',arguments:JSON.stringify({file_path:'src/world.js'})}},{type:'assistant/message',data:{message:{content:[{type:'text',text:'几何体已写完，准备做光照'}]}}},{type:'step/start',data:{step:2}})
    }
    const agent={id:'child',status:'running',session:{header:{id:'child',origin:'subagent',delegationDepth:1,parentSession:'lead'},ownEvents:()=>childEvents},model:{current:()=>selected},inbox:{nextTurn:[],nextStep:[]},followup:m=>log.push(m)}
    agents.set(parent.id,parent);agents.set(agent.id,agent)
    let names='renderer'
    const ctx={
      agents:{get:id=>agents.get(id)},
      subagents:{
        rootOf:()=>parent, namesOf:()=>('namesOf' in opt?opt.namesOf:{self:'renderer'}), resolveMaxDepth:()=>2, capacityOf:()=>({running:1,limit:8}),
        async startActivation(spec){
          if(opt.startFails)throw Error('ACTIVATION_LIMIT_REACHED')
          starts.push(spec)
          const newId='child-relay-1'
          const newAgent={id:newId,status:'running',session:{header:{id:newId,origin:'subagent',delegationDepth:1,parentSession:'lead'},ownEvents:()=>[{type:'user/message',data:{source:{kind:'agent-message',senderSessionId:'lead'},content:[{type:'text',text:spec.prompt[0].text}]}}]},model:{current:()=>spec.agentOptions},inbox:{nextTurn:[],nextStep:[]},followup:()=>{}}
          agents.set(newId,newAgent)
          if(opt.emitStart)events['subagent/start']({id:newId,local:true,parentSessionId:'lead',provider:'spawn',runId:'r2'})
          return {childId:newId,name:spec.name||'relay'}
        },
        async selectModel(){throw Error('must not swap model on a dirty child')},
      },
      get:name=>name==='subagentModelSelection'?{allowedRoutes:()=>opt.allowed||[a,b,c,d]}:undefined,
      systemPrompt:{context:e=>contexts.push(e),getContextOrder:()=>100},on:(k,v)=>events[k]=v,effect:f=>cleanup.push(f()),
    }
    const mod=mountRecovery(ctx,{config:cfg,applies:()=>on,readPools:()=>pool,native:{maxDepth:()=>2},sync:()=>{},now:()=>1_000,relayGraceMs:opt.timeout?5:1000,resolveEffort:async(provider,model)=>({state:'ok',effort:provider==='workbuddy'&&model==='kimi-k3.2-flash'?'max':provider==='workbuddy'?'max':provider==='qoder'?null:'max'}),onRelayStart:h=>relayHooks.push(h)})
    const emit=(name,payload)=>events[name]({agent,...payload})
    const send=(type,data={},who=agent)=>events['session/event'](who.session,{type,data})
    emit('subagent/start',{id:'child',local:true,parentSessionId:'lead',provider:'spawn',runId:'r1'})
    const prompt=(opt.economy===false?'':'')+'【难度】复杂\n【类型】模块开发\n【依据】接口已定\n【目标】实现场景模块\n【输入】规格\n【边界】只写 src/world.js\n【交付】可运行模块\n【要求】1. 实现几何体\n2. 加入光照与动画\n【检查】node --check 通过'+(opt.fixed?'【固定模型】':'')+(opt.depthMarker?'\n【双池接力 · 第3棒】':'')
    send('user/message',{content:[{type:'text',text:prompt}],source:{kind:'agent-message',senderSessionId:'lead'}})
    send('request/header')
    const ctrl=new AbortController()
    const p={agent,turn:1,step:2,reason:{kind:'error',failure:q402},signal:ctrl.signal,config:selected,usage:opt.usage||{inputTokens:40000,outputTokens:2000}}
    events['agent/request-finish'](p,async()=>undefined)
    if(opt.economy===false||opt.fixed||opt.failover===false||opt.depthMarker)await new Promise(r=>setTimeout(r,10))
    send('turn/end',{turn:1,reason:{kind:'error',error:q402}})
    if (opt.stopAll) mod.cancel(parent)
    if (!opt.timeout) emit('subagent/end',{id:'child',runId:'r1',stopReason:opt.end||'error'})
    agent.status='idle';emit('agent/status',{status:'idle'})
    await mod.flush()
    tests++
    if (opt.noAlternate) {
      const status=contexts[0].text({agent:parent})
      ok(status.includes('无同池备用，未接力')); ok(status.includes('HTTP 402'))
      eq(log.length,0,'the native settlement already wakes the parent')
    }
    const spec=starts.at(-1)
    if(opt.expectRelay){
      ok(starts.length===1,'expected one relay activation, got '+starts.length)
      eq(spec.provider,'spawn'); eq(spec.parent,parent); eq(spec.agentOptions.provider,b.provider); eq(spec.agentOptions.model,b.model); eq(spec.agentOptions.reasoningEffort,'max')
      ok(/^[a-z][a-z0-9-]{0,31}$/.test(spec.name)); ok(spec.name.endsWith('-r1')||spec.name.endsWith('-r2'))
      eq(spec.delivery,'parent')
      const text=spec.prompt[0].text
      ok(text.startsWith('【双池接力 · 第1棒】')); ok(text.includes('src/world.js')); ok(text.includes('几何体已写完')); ok(text.includes('=== 原工单开始 ===')); ok(text.includes('【检查】node --check 通过'))
      ok(log.length>=1 && log[0].source.kind==='dsh-pool-relay'); ok(/不要重派原工单/.test(log[0].content[0].text)); ok(/deepseek-v4.1-flash/.test(log[0].content[0].text))
      eq(mod.relays.length,1); eq(relayHooks.length,1); eq(relayHooks[0].oldId,'child'); eq(relayHooks[0].newId,'child-relay-1'); eq(relayHooks[0].depth,1)
      // The exhausted route is cooled for the same pool, so a repeat dispatch is refused.
      ok(mod.cooling(parent,a),'exhausted route must cool')
    } else if(opt.expectNoStart){
      eq(starts.length,0,'no relay should start'); eq(mod.relays.length,0)
      if(opt.expectBlockNotice)ok(log.some(m=>m.source?.kind==='dsh-pool-relay'&&/未能自动拉起|最大接力|无可用/.test(m.content[0].text)))
    }
    cleanup.forEach(f=>{try{f()}catch{}})
    return {starts:starts.length,log:log.length}
  }

  await scenario({strategy:'outsource',high:true,allowed:[a,b,c,extra],expectNoStart:true})
  await scenario({expectRelay:true,emitStart:true})
  await scenario({expectRelay:true,namesOf:null})           // no namesOf -> falls back to agent id
  await scenario({expectNoStart:true,fixed:true})            // locked model: never relay
  await scenario({expectNoStart:true,failover:false})         // failover disabled
  await scenario({expectNoStart:true,depthMarker:true,expectBlockNotice:true}) // already at MAX_RELAYS
  await scenario({expectNoStart:true,work:false})             // zero-output first step: old same-child path only
  await scenario({expectNoStart:true,end:'aborted'})
  await scenario({expectNoStart:true,end:'completed'})
  await scenario({expectNoStart:true,stopAll:true})
  await scenario({expectNoStart:true,timeout:true})
  await scenario({expectNoStart:true,allowed:[a,c],noAlternate:true}) // no other same-pool authorized route
  await scenario({expectNoStart:true,startFails:true,expectBlockNotice:true}) // startActivation fails -> notice, no throw
  return {relayScenarios:tests,asserts,realModelCalls:0}
}
