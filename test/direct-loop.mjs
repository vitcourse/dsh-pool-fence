// Real DSH root loop, inbox projection, tool registry, native subagent tool. In-memory activation and stream.
import assert from 'node:assert/strict'
import * as plugin from '../index.js'
import { ordered } from './tickets.mjs'
export async function run(req){
  const {Context}=req("@deepseek-ai/cordis"),ctx=new Context()
  const {createUserMessage}=req("@deepseek-ai/dsh-llm")
  const {AgentLoop}=req("@deepseek-ai/dsh-agent-loop")
  const {ToolsService}=req("@deepseek-ai/dsh-tools")
  const registry=req("@deepseek-ai/dsh-tool-registry-native")
  const starts=[]
  const jobs=new Map(), events=[],projections=[], requests=[],errors=[]
  const first={provider:"test1",model:"alpha"},second={provider:"test2",model:"beta"}
  const {createScope}=req('@deepseek-ai/dsh-scope')
  const delegation=req('@deepseek-ai/dsh-tool-subagent')
  const modelSettings=req('@deepseek-ai/dsh-tool-subagent/model-selection-settings').default
  const header={id:'root',delegationDepth:0}, high={provider:'pool',model:'preferred'}, backup={provider:'pool',model:'last'}
  let running=0,depth=2,denied=false,interrupts=0,hold=false,reason='completed',cap=5,control
  const order=[], spawned=[],guardCalls=[], title='外包：请阅读 spec.md，完成开发与测试'
  let factory,child,base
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
    const provider={name:'spawn',continuable:true,inheritsParentContext:false,capabilities:{depthLimit:true,agentOptions:true}}
    ctx.provide('subagents',{rootOf:()=>child,resolveMaxDepth:()=>depth,maxActiveSubagents:5,capacityOf:()=>({running,limit:cap}),
      getProvider:n=>n==='spawn'?provider:undefined,namesOf:a=>({self:a.name}),
      interrupt(id,auth){assert.equal(auth.agent,child);assert.equal(id,control.id);interrupts++},
      async startActivation(spec){
        starts.push(spec)
        const isB=spec.parent===child, id=(isB?'b':'c')+'-'+starts.length,route=spec.agentOptions
        const h={id,delegationDepth:isB?1:2,parentSession:spec.parent.id,origin:'subagent'}
        const a={id,name:spec.name,session:{id,header:h,ownEvents:()=>[{type:'subagent/descriptor',data:{provider:'spawn',mode:'continuable'}},{type:'model/selection',data:route}]},model:{current:()=>route},inbox:{nextStep:[],nextTurn:[]}}
        a.ctx=createScope(ctx,a).ctx;jobs.set(id,a);running++
        const info={id,local:true,provider:'spawn',parentSessionId:spec.parent.id,runId:'run-'+id}
        ctx.emit('subagent/start',info);order.push(isB?'B-start':'C-start')
        if (isB) session.append('subagent/catalog',{childId:id,name:a.name,mode:'continuable'})
        ctx.emit('session/event',a.session,{type:'user/message',data:{source:{kind:'agent-message',senderSessionId:spec.parent.id},content:spec.prompt}})
        function finish(stopReason){
          running--;order.push(isB?'B-end':'C-end')
          if(isB) child.steer(createUserMessage({source:{kind:'subagent-settled',form:'notice',summary:'finished',senderSessionId:id,stopReason},content:[{type:'text',text:'Background subagent finished.'},{type:'text',text:'Its closing message:'},{type:'text',text:'native result '+id}]}))
          ctx.emit('subagent/end',{...info,stopReason});jobs.delete(id)
        }
        if(isB){
          control={id,finish};if(!hold)spawned.push(new Promise(resolve=>setImmediate(resolve)).then(async()=>{
            const args={...second,prompt:ordered,name:'builder',description:'执行工单'}
            const batch=await ctx.get('tools').execute({agent:a,signal:new AbortController().signal,calls:[{type:'toolCall',id:'build',name:'subagent',arguments:JSON.stringify(args)}]})
            if (batch.results[0].result.isError) errors.push(JSON.stringify(batch.results[0].result.content))
            finish(reason)
          }))
        }else finish('completed')
        return {childId:id,name:a.name}
      }})
    ctx.provide("systemPrompt",{variable(){},section(){},tools(){},getSectionOrder:()=>100,context(){},getContextOrder:()=>100,
      assemble:async()=>({tools:[],contexts:[],variables:{},systemUpdates:()=>[]}),refreshContext:a=>a})
    ctx.provide("llm",{prepareCall:async config=>({config,adapterDefaults:{},async *stream(request){
      order.push('A-stream');requests.push(request.messages.map(m=>m.content))
      yield {type:"block-start",index:0,blockType:"text"}
      yield {type:"text-delta",index:0,text:"verified"}
      yield {type:"block-end",index:0,block:{type:"text",text:"verified"}}
      yield {type:"finish",reason:{kind:"stop"}}
    }})})
    ctx.on("agent/error",e=>errors.push(String(e.error)),{global:true})
    ctx.plugin(ToolsService);ctx.plugin(registry);const loop=ctx.plugin(AgentLoop)
    ctx.plugin(modelSettings,{enabled:true,allowedModels:[first,second,high,backup],defaultModel:second})
    ctx.plugin(delegation,{provider:'spawn',toolName:'subagent',modelSelection:true,modelDiscovery:true})
    const key=r=>JSON.stringify([r.provider,r.model])
    const pool=ctx.plugin(plugin,{strategy:'outsource',enabledSessions:['root'],low:[second],high:[backup,high],lastHigh:key(backup),outsourceHigh:key(high)})
    await new Promise(r=>setTimeout(r,35))
    assert.equal(loop.state,2,loop._error?.message);assert.equal(pool.state,2,pool._error?.message)
    const handle=await factory.start(ctx,{kind:"data",agentOptions:first,data:{header,flush:async()=>{},close:async()=>{}}})
    session.append('model/selection',first)
    ctx.get('tools').guard(exec=>{if(exec.name==='subagent'){guardCalls.push(exec.agent.id);if (denied) return 'explicit app denial'}})
    const message=text=>createUserMessage({source:{kind:'user'},content:[{type:'text',text}]})
    async function send(input){child.followup(typeof input==='string'?message(input):input);await child.whenIdle();await Promise.all(spawned);assert.deepEqual(errors,[])}
    const original=message(title);await send(original)
    assert.deepEqual(order,['B-start','C-start','C-end','B-end','A-stream'],JSON.stringify({order,requests,guardCalls}).slice(0,700))
    assert.deepEqual(guardCalls,['root','b-1']);assert.equal(starts[0].prompt[0].text,title);assert.equal(starts[0].agentOptions.model,high.model);assert.equal(starts[1].agentOptions.model,second.model)
    assert.equal(requests.length,1);assert.ok(JSON.stringify(requests[0]).includes('native result b-1'));assert.ok(JSON.stringify(requests[0]).includes(title))
    assert.equal(events.filter(e=>e.type==='user/message' && e.data.source.kind==='subagent-settled').length,1)
    assert.equal(child.inbox.nextStep.length,0);assert.equal(child.inbox.nextTurn.length,0)
    const checkPresent=async()=>{const r=await ctx.get('tools').execute({agent:child,signal:new AbortController().signal,calls:[{type:'toolCall',id:'verify',name:'present',arguments:'{}'}]});return !r.results[0].result.isError}
    ctx.get('tools').register(req('@deepseek-ai/dsh-tools').defineTool({name:'present',description:'gate',parameters:{},output:{schema:{type:'string'},render:()=>[{type:'text',text:'ok'}]},async execute(){return 'ok'}}))
    assert.equal(await checkPresent(),true)
    const repeat=await ctx.get('tools').execute({agent:child,signal:new AbortController().signal,calls:[{type:'toolCall',id:'duplicate',name:'subagent',arguments:JSON.stringify({...high,prompt:title,description:'duplicate'})}]})
    assert.equal(repeat.results[0].result.isError,true);assert.equal(starts.length,2)
    await send('普通问题');await send('外包：继续');await send('外包：/stop');await send('外包：重试');assert.equal(await checkPresent(),false)
    depth=1;await send(title);depth=2;cap=1;await send(title);cap=5;running=1;await send(title);running=0
    const prior=guardCalls.length;denied=true;await send(title);denied=false;assert.equal(guardCalls.length,prior+1);assert.equal(starts.length,2);assert.ok(JSON.stringify(requests.at(-1)).includes('直达阻塞'))
    reason='error';await send(title);assert.equal(starts.length,4);assert.equal(await checkPresent(),false)
    hold=true;child.followup(message(title))
    for(let i=0;i<40 && starts.length<5;i++)await new Promise(r=>setTimeout(r,5))
    assert.equal(starts.length,5);const before=requests.length;child.cancel({kind:'user'},{keepInbox:true});await child.whenIdle()
    assert.equal(interrupts,1);assert.equal(requests.length,before);assert.equal(child.inbox.nextTurn.length,1)
    control.finish('aborted');child.wake();await child.whenIdle();assert.equal(starts.length,5,'cancelled input is never launched twice')
    await handle.dispose()
    return {sequence:order.slice(0,5),firstTaskRootRequests:1,approvalDenied:true,abort:true,realModelCalls:0}
  }finally{await ctx.fiber.dispose()}
}
