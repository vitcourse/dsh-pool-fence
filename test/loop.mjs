// Installed DSH AgentLoop, scoped events, model/inbox projections and real tool registry.
// No adapter, account or persistence: model requests are recorded and answered in memory.
import assert from 'node:assert/strict'
import * as plugin from '../index.js'
import { ordered } from './tickets.mjs'
export async function run(req,gateway=false){
  const {Context}=req("@deepseek-ai/cordis"),ctx=new Context()
  const {createUserMessage}=req("@deepseek-ai/dsh-llm")
  const {AgentLoop}=req("@deepseek-ai/dsh-agent-loop")
  const {ToolsService}=req("@deepseek-ai/dsh-tools")
  const registry=req("@deepseek-ai/dsh-tool-registry-native")
  const starts=[]
  const jobs=new Map(), events=[],projections=[], requests=[],errors=[]
  const first={provider:"test1",model:"alpha"},second={provider:"test2",model:"beta"}
  const header={id:"worker",origin:"subagent",parentSession:"root",delegationDepth:1}
  let factory,child,base
  const parent={id:"root",session:{header:{id:"root"},ownEvents:()=>[]},model:{current:()=>first}}
  jobs.set(parent.id,parent)
  const session={header,id:header.id,surface:{nodes:[],contentGeneration:0},requestHeader:()=>base,requestContext:()=>undefined,
    snapshotEvents:()=>[...events],ownEvents:()=>events.slice(),toolHistory:()=>[],
    deriveMessages:()=>events.flatMap(e=>e.type==="user/message"?[e.data]:[]),
    append(type,data){const ev={type,data,time:Date.now(),seq:events.length};events.push(ev)
      if(type==="request/header")base=data.header
      for(const unit of projections)unit.state=unit.def.apply(unit.state,ev)
      ctx.emit("session/event",session,ev);return ev
    }}
  try{
    ctx.provide("agents",{get:id=>jobs.get(id),list:()=>[...jobs.values()],setFactory:f=>{factory=f;return ()=>{}},turnBoundaryOf:()=>({lastTurn:0}),
      withInitiator:(agent,f)=>f(),enter:a=>{child=a;jobs.set(a.id,a);return ()=>jobs.delete(a.id)},announce:async()=>{}})
    ctx.provide("sessions",{prepare:()=>session,enter:()=>()=>{},announce:()=>{}})
    ctx.provide("sessionData",{})
    ctx.provide("sessionProjections",{async register(def){const unit={def,state:def.init(header,0)}; projections.push(unit);return {readerFor:()=>()=>unit.state}}})
    ctx.provide("subagents",{rootOf:()=>parent,resolveMaxDepth:()=>2, startActivation:async spec=>{starts.push(spec);return {childId:'new-worker',name:spec.name}},selectModel:async(id,r,auth)=>{
      assert.equal(auth.agent,parent); assert.equal(id,header.id);child.model.select(r);return r}})
    ctx.provide("subagentModelSelection",{allowedRoutes:()=>[first,second],defaultRoute:()=>first})
    ctx.provide("systemPrompt",{variable(){},section(){},tools(){},getSectionOrder:()=>100,context(){},getContextOrder:()=>100,
      assemble:async()=>({tools:[],contexts:[],variables:{},systemUpdates:()=>[]}),refreshContext:a=>a})
    ctx.provide("llm",{prepareCall:async config=>({config,adapterDefaults:{},async *stream(request){
      requests.push([request.provider,request.messages.length])
      if(request.provider===first.provider){yield {type:"finish",reason:{kind:"error",failure:{code:"INSUFFICIENT_QUOTA",status:402,message:"fixture"}}};return}
      yield {type:"block-start",index:0,blockType:"text"}
      yield {type:"text-delta",index:0,text:"verified"}
      yield {type:"block-end",index:0,block:{type:"text",text:"verified"}}
      yield {type:"finish",reason:{kind:"stop"}}
    }})})
    ctx.on("agent/error",e=>errors.push(String(e.error)),{global:true})
    ctx.plugin(ToolsService);ctx.plugin(registry);const loop=ctx.plugin(AgentLoop)
    const pool=ctx.plugin(plugin,{strategy:'balanced',enabledSessions:[parent.id],low:[first,second],high:[],failover:true,...(gateway?{strategy:'economy',economyLow:JSON.stringify([first.provider,first.model])}:{})})
    await new Promise(r=>setTimeout(r,35))
    assert.equal(loop.state,2,loop._error?.message);assert.equal(pool.state,2,pool._error?.message)
    const handle=await factory.start(ctx,{kind:"data",agentOptions:first,data:{header,flush:async()=>{},close:async()=>{}}})
    session.append("subagent/descriptor",{mode:"continuable",provider:"spawn",label:"trial"})
    session.append("model/selection",first)
    ctx.emit("subagent/start",{id:child.id,provider:"spawn",local:true,runId:"test",parentSessionId:"root"})
    child.followup(createUserMessage({source:{kind:"agent-message",form:"relay",senderSessionId:"root"},content:[{type:"text",text:'Agent lead sent a message: '+(gateway ? ordered : 'task')}]}))
    await child.whenIdle()
    const outcome=events.filter(e=>e.type==="turn/end").map(e=>e.data.reason.kind)
    await handle.dispose()
    if (gateway) {
      assert.deepEqual(requests,[['test1',1]]); assert.deepEqual(outcome,['error'])
      assert.equal(starts.length,0,'must not start until native slot is released')
      ctx.emit('subagent/end',{id:header.id,runId:'test',stopReason:'error'})
      await new Promise(resolve=>setTimeout(resolve,20))
      assert.equal(starts.length,1,'one new child after a confirmed 402 on the gateway')
      assert.deepEqual(starts[0].agentOptions,first)
      assert.ok(starts[0].prompt[0].text.includes(ordered))
      assert.equal(starts[0].parent,parent)
      return {firstStepSameRoute:starts.length,realModelCalls:0}
    }
    assert.deepEqual(requests,[["test1",1],["test2",2]]);assert.deepEqual(outcome,["error","completed"])
    assert.equal(events.filter(e=>e.type==="model/selection").length,2);assert.equal(errors.length,1)
    return {requests,outcome,sameAgent:true,realModelCalls:0}
  }finally{await ctx.fiber.dispose()}
}
