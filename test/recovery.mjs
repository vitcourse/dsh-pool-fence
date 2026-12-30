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
    const cfg={strategy:val(opt.economy?'economy':'balanced'),adaptive:val(true),failover:val(true),integrity:val(true),stallMinutes:val("5"),abortStalled:val(!!opt.abort),mode:val("auto")}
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
  for (const o of [{ok:true,economy:true},{economy:true,high:true},{economy:true,legacy:true},{ok:true},{ok:true,high:true},{usage:{inputTokens:8}},{limit:true},{tool:true},{text:true},{pause:true},{none:true},{external:true},{fixed:true},{cancel:true},{stop:true},{disable:true},{badRoute:true},{slow:true},{slow:true,abort:true},{slow:true,abort:true,pause:true},{slow:true,abort:true,text:true},{slow:true,abort:true,tool:true}])await scenario(o)
  return {scenarios:tests,realModelCalls:0}
}
