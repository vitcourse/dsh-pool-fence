// No external provider. Check the consent filter, cancellation, duplicate IDs and notice ownership.
import assert from 'node:assert/strict'
import { directTask,mountHandoff } from '../handoff.js'
import { effectiveMode,compile } from '../policy.js'
export async function run(){
  let checks=0, launches=0, cancelled=0, setting='outsource', enabled=true, fakeId=0, nextCalls=0
  const eq=(a,b)=>{assert.deepEqual(a,b);checks++}
  const msg=(text='外包：请按 spec.md 完成重构')=>({id:'input-'+(++fakeId),role:'user',source:{kind:'user',rpcId:'rpc',clientTimeZone:'UTC'},content:[{type:'text',text}]})
  const plan=m=>({kind:'enter',messages:[m],startsRequestSeries:true})
  const valid=msg(),test=m=>directTask({messages:[m],step:1},plan(m))
  eq(test(valid).prompt,valid.content[0].text);eq(test(msg('外包:build the project')).prompt,'外包:build the project')
  for (const s of ['','外包','外包：','外包：继续','外包：/stop','外包：重试','外包：按上次要求继续','外包：停止派单','外包：这个如何','外包：请继续','外包：上一轮','外包：cancel','外包：任务【固定模型】','外包：'+('x'.repeat(48001)),'普通任务','引用：外包：任务']) eq(test(msg(s)),undefined)
  for (const m of [{...valid,id:''},{...valid,role:'assistant'},{...valid,meta:{}},{...valid,source:{kind:'agent-message'}},{...valid,source:{kind:'user',via:'some-plugin'}},{...valid,content:[...valid.content,{type:'image'}]},{...valid,content:[{type:'text',text:'外包：ok',attachment:'asset'}]}]) eq(test(m),undefined)
  for (const decision of [{kind:'reject'},plan(msg('外包：替代')), {...plan(valid),messages:[valid,msg()]}])eq(directTask({messages:[valid],step:1},decision),undefined)
  eq(directTask({messages:[valid],step:2},plan(valid)),undefined);eq(directTask({messages:[valid,valid],step:1},plan(valid)),undefined)
  for(const mode of ['auto','chain','low','high','self']){eq(effectiveMode(mode,false,'outsource'),mode);eq(effectiveMode(mode,true,'outsource'),mode==='self'?'self':'outsource')}
  const high={provider:'fast',model:'b'},low={provider:'local',model:'c'},root={id:'root',session:{header:{id:'root'},ownEvents:()=>[]}}
  const b={id:'b',session:{header:{delegationDepth:1,parentSession:'root',origin:'subagent'}}},c={id:'c',session:{header:{delegationDepth:2,parentSession:'b',origin:'subagent'}}}
  const other={id:'other',session:{header:{delegationDepth:2,parentSession:'different',origin:'subagent'}}}
  const all=[root,b,c,other],hooks={},dispose=[],interrupts=[],slots={running:0,limit:8};let active, timed=false, allowed=[high,low]
  const value=v=>({get:()=>v}), config={mode:value('auto'),adaptive:value(true),strategy:{get:()=>setting}}
  const inbox=[{id:'unrelated',source:{kind:'subagent-settled',senderSessionId:'elsewhere',stopReason:'completed'}}]
  root.inbox={nextStep:inbox,remove(id){const i=inbox.findIndex(m=>m.id===id);if(i<0)return false;inbox.splice(i,1);return true}}
  const ctx={agents:{get:id=>all.find(a=>a.id===id),list:()=>all},on:(name,fn)=>hooks[name]=fn,effect:fn=>dispose.push(fn()),get:()=>({allowedRoutes:()=>allowed}),
    subagents:{resolveMaxDepth:()=>2,capacityOf:()=>slots,rootOf:()=>root,getProvider:()=>({continuable:true}),namesOf:()=>({self:active}),interrupt:(id,auth)=>{eq(auth.agent,root);interrupts.push(id)}},
    tools:{getAll:()=>[{name:'subagent'}],async execute({calls}){
      active=JSON.parse(calls[0].arguments).name;launches++
      const info={id:'b',local:true,provider:'spawn',parentSessionId:'root',runId:'run'};hooks['subagent/start'](info)
      if (!timed) {
        inbox.push({id:'receipt',source:{kind:'subagent-settled',senderSessionId:b.id,stopReason:'completed'}})
        hooks['subagent/end']({...info,stopReason:'completed'})
      }
      return {results:[{result:{isError:false}}]}
    }}}
  const recovery={cancel(){cancelled++},staging:new WeakMap(),preferred(){},busy:()=>false,available:(_,p,t,k)=>p[t].filter(r=>k.has(JSON.stringify([r.provider,r.model])))}
  const api=mountHandoff(ctx,{config,readPools:()=>compile({high:[high],low:[low]}),applies:()=>enabled,recovery,begin(){},timeoutMs:30})
  const send=async(m,agent=root)=>{const payload={messages:[m],step:1,agent,signal:new AbortController().signal};return hooks['agent/pre-step'](payload,async()=>{nextCalls++;return plan(m)})}
  try{
    for(const s of ['balanced','performance','economy']){setting=s;eq(await send(valid),plan(valid))}
    setting='outsource';enabled=false;eq(await send(valid),plan(valid));enabled=true;eq(await send(valid,b),plan(valid));eq(launches,0)
    let next=await send(valid);eq(next.messages.map(x=>x.id),[valid.id,'receipt']);eq(next.startsRequestSeries,true);eq(inbox.map(x=>x.id),['unrelated']);eq(launches,1)
    eq(api.stale({name:'subagent',agent:root,arguments:{prompt:valid.content[0].text.slice(3)}}),true)
    next=await send(valid);eq(next.messages[1].source.kind,'dsh-pool-outsource');eq(launches,1)
    for(const routes of [[],[high],[low]]) {allowed=routes;next=await send(msg());eq(next.messages[1].source.kind,'dsh-pool-outsource');eq(launches,1)}
    allowed=[high,low];timed=true;next=await send(msg());eq(interrupts,['c','b']);eq(cancelled,1);eq(launches,2);eq(next.messages[1].source.kind,'dsh-pool-outsource');eq(recovery.staging.has(root),false)
    eq(nextCalls,11)
    return {checks,realModelCalls:0}
  }finally{dispose.forEach(f=>f())}
}
