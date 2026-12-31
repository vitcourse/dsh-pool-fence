// Fixture: one authorized route, a burst of eight starts, quota error, late sibling, manual resume.
// No original sessions, files, model calls, DSH profile or network access.
import assert from 'node:assert/strict'
import { mountRecovery } from '../resilience.js'
import { compile } from '../policy.js'
import { progressDigest, touchedFiles } from '../relay.js'
import { ordered } from './tickets.mjs'

export async function run() {
  const v = get => ({ get: () => get })
  const route = { provider:'demo', model:'work' }
  const pool = compile({ high:[], low:[route] })
  const config = { economyParallel:v('2'), strategy:v('economy'), mode:v('auto'), adaptive:v(true), failover:v(true), integrity:v(true), stallMinutes:v('5') }
  const events = {}, contexts = [], dispose = [], agents = new Map()
  let now=0, limit=8, starts=0, eligible=true, running=0
  const member = (id, depth=0, history=[]) => {
    const a={ id, status:'running', session:{ header:{ id, cwd:'C:/demo', delegationDepth:depth, ...(depth ? { origin:'subagent', parentSession:'lead' } : {}) }, ownEvents:()=>history },
      model:{current:()=>route}, inbox:{nextTurn:[],nextStep:[]} }
    agents.set(id,a); return a
  }
  const parent=member('lead'), other=member('independent')
  const ctx={ agents:{get:id=>agents.get(id)}, get:()=>({allowedRoutes:()=>[route]}),
    subagents:{rootOf:()=>parent,namesOf:a=>({self:a.id}),capacityOf:()=>({limit,running}),startActivation:()=>{throw Error('unexpected relay')}},
    on:(name,fn)=>events[name]=fn, effect:fn=>dispose.push(fn()),systemPrompt:{context:c=>contexts.push(c),getContextOrder:()=>0} }
  const m=mountRecovery(ctx,{config, applies:()=>eligible, readPools:()=>pool, native:{maxDepth:()=>1},sync:()=>{},now:()=>now})
  const run=events['tools/execute']
  const send=(a,type,data)=>events['session/event'](a.session,{type,data})
  const user=(a,kind,text)=>send(a,'user/message',{source:{kind,senderSessionId:'lead'},content:[{type:'text',text}]})
  const start=(a,prompt=ordered)=>{
    events['subagent/start']({id:a.id,local:true,provider:'spawn',parentSessionId:parent.id,runId:a.id})
    user(a,'agent-message',prompt)
  }
  const end=(a,stopReason)=>events['subagent/end']({id:a.id,runId:a.id,stopReason})
  const ok=()=>({isError:false})
  const call=(name,prompt=ordered,agent=parent)=>({agent,name:'subagent',arguments:{name,prompt,...route}})
  const spawn=(name,prompt=ordered)=>run(call(name,prompt),async()=>{starts++;await Promise.resolve(); start(member(name,1),prompt);return ok()})
  const write=(agent,file_path)=>run({agent,name:'write',arguments:{file_path}},ok)
  const patch={input:'*** Begin Patch\n*** Update File: src/part.js\n*** Move to: src/new.js\n@@\n*** End Patch'}
  const tool={type:'tool/call',data:{name:'apply_patch',arguments:JSON.stringify(patch)}}
  const fail={status:402,code:'QUOTA',message:'account details https://billing.invalid/?private=redacted'}
  const notice=()=>contexts[0].text({agent:parent})
  try {
    const burst=await Promise.all(Array.from({length:8},(_,i)=>spawn('work-'+i)))
    assert.equal(starts,2);assert.equal(burst.filter(r=>r.isError).length,6)
    assert.match(burst[2].content[0].text,/并发已满/)
    assert.equal((await run(call('other',ordered,other),ok)).isError,false)
    const first=agents.get('work-0'), second=agents.get('work-1')
    assert.deepEqual(touchedFiles([tool]),['src/part.js','src/new.js'])
    assert.doesNotMatch(progressDigest(first,'x','y',fail,'r').reason,/billing|private/)
    assert.equal((await run({agent:first,name:'apply_patch',arguments:patch},ok)).isError,false)
    assert.equal((await write(second,'C:/DEMO/src/../src/NEW.js')).isError,true)
    send(first,'tool/call',tool.data)
    await events['agent/request-finish']({agent:first,turn:1,step:7,config:route,signal:new AbortController().signal,reason:{kind:'error',failure:fail}},async()=>{})
    send(first,'turn/end',{turn:1,reason:{kind:'error',error:fail}});end(first,'error')
    assert.match(notice(),/无同池备用/);assert.match(notice(),/part.js/)
    assert.ok(m.cooling(parent,route));assert.ok(!m.cooling(other,route))
    // Long after five minutes, a healthy sibling and a child 'continue' must not unlock the root.
    now+=16*60000;user(second,'user','继续');send(second,'assistant/message',{});end(second,'completed')
    user(parent,'subagent-settled','继续');user(parent,'user','状态如何？')
    assert.ok(m.cooling(parent,route));assert.match(m.check(call('late')),/402/)
    assert.ok((await spawn('late')).isError);assert.equal(starts,2)
    user(parent,'user','继续');assert.ok(!m.cooling(parent,route))
    await assert.rejects(run(call('broken'),async()=>{throw Error('admission failed')}),/admission failed/)
    const tries=await Promise.all([spawn('probe',ordered+'\n【写入】src/part.js | src/other.js'),spawn('duplicate')])
    assert.deepEqual(tries.map(r=>r.isError),[false,true]);assert.ok(m.cooling(parent,route))
    const probe=agents.get('probe');send(probe,'assistant/message',{});assert.ok(!m.cooling(parent,route))
    assert.ok((await spawn('overlap',ordered+'\n【写入】src/other.js')).isError)
    const old=member('work-0',1,[{type:'turn/start'},tool]);start(old);user(old,'user','继续')
    assert.match(contexts[0].text({agent:old}),/恢复现场有重叠/)
    assert.ok((await write(old,'src/part.js')).isError);assert.ok(!(await write(probe,'src/part.js')).isError)
    end(probe,'completed');assert.ok(!(await write(old,'src/part.js')).isError)
    limit=1;assert.ok((await spawn('native-limit')).isError);end(old,'aborted')
    assert.equal((await spawn('next')).isError,false)
    end(agents.get('next'),'completed');limit=8
    let release
    const pending=run(call('pending'),()=>new Promise(resolve=>{ running=1; release=resolve }))
    assert.equal((await spawn('second')).isError,false,'avoid counting pending and native twice')
    assert.equal((await spawn('third')).isError,true)
    release(ok());await pending;running=0;end(agents.get('second'),'completed')
    const missing=member('missing',1);start(missing)
    send(missing,'turn/end',{turn:1,reason:{kind:'error',error:fail}});end(missing,'error')
    user(parent,'user','继续');await spawn('lost-probe');agents.delete('lost-probe');m.poll()
    assert.ok(m.cooling(parent,route));user(parent,'user','继续');assert.ok(!m.cooling(parent,route))
    eligible=false;assert.ok(!(await run(call('disabled'),ok)).isError)
    return { burst:8, admitted:2, lateDispatchBlocked:true, singleProbe:true, overlappingWriteBlocked:true, realModelCalls:0 }
  } finally { dispose.forEach(fn=>fn()) }
}
