// Bind every receipt to one live native parent, run, and work generation. Start or text alone cannot approve delivery.
import { depthOf, liveMode, SPAWN } from './policy.js'
import { classify } from './dispatch.js'
import { taskOf } from './contract.js'
import { originalTask } from './relay.js'

const deny = reason => ({isError:true,error:{message:reason},content:[{type:'text',text:'[双池委派] '+reason}]})
function closing(msg) {
  const parts=(msg?.content||[]).filter(b=>b.type==='text').map(b=>b.text)
  const header=parts.indexOf('Its closing message:')
  return header<0?'':parts.slice(header+1).join('').trim()
}
export function qaPass(text) {
  const lines=text.split(/\r?\n/u).map(l=>l.trim()).filter(Boolean)
  return lines.length>1 && lines[0]==='【验收结论】通过' && !lines.slice(1).some(l=>l.includes('【验收结论】'))
}
export function mountReview(ctx,{applies,config,readPools,recovery,browser,sync}) {
  const runs=new Map(), roots=new WeakMap(), staged=new WeakMap(), launching=new WeakSet()
  const state=root=>{if(!roots.has(root)) roots.set(root,{passed:false});return roots.get(root)}
  function begin(root,id) {
    roots.delete(root);browser.begin(root)
    if (id) staged.set(root,id)
    else staged.delete(root)
  }
  const review=agent=>runs.get(agent.id)?.agent===agent && runs.get(agent.id)?.review===true
  const busy=root=>launching.has(root) || recovery.busy(root) || [...runs.values()].some(r=>r.root===root)
  const current=r=>r && r.state===state(r.root) && r.mode===liveMode(config) && applies(r.root)
  ctx.on('tools/execute',async(exec,next)=>{
    const root=exec.agent,mode=liveMode(config)
    if (exec.name!==SPAWN || depthOf(root)!==0 || !applies(root) || !['performance','outsource','economy'].includes(mode)) return next()
    if (mode==='outsource' && busy(root)) return deny('同一主会话已有在途任务，请等 B 的结算。')
    state(root).passed=false
    if (mode!=='outsource') return next()
    launching.add(root)
    try { return await next() } finally { launching.delete(root) }
  },{global:true,prepend:true})
  ctx.on('subagent/start',info=>{
    try {
      const agent=ctx.agents.get(info.id), root=ctx.agents.get(info.parentSessionId), mode=liveMode(config)
      if (!info.local || info.provider!=='spawn' || agent?.session?.header?.origin!=='subagent' || depthOf(root)!==0 || !applies(root) || depthOf(agent)!==1 || agent.session.header.parentSession!==root.id) return
      if (!['performance','outsource','economy'].includes(mode)) return
      const tier=mode==='economy'?'low':'high'
      if (readPools().tier(agent.model.current())!==tier) return
      state(root).passed=false
      let overlap=false
      if (mode==='economy') for (const other of runs.values()) if(other.root===root){ other.overlap=true;overlap=true }
      runs.set(info.id,{root,agent,mode,tier,overlap,state:state(root),run:info.runId})
    } catch { /* Never promote an unknown child. */ }
  },{global:true})
  function observe(session,event) {
    const sid=session.header.id, data=event.data
    if (event.type==='user/message') {
      const root=ctx.agents.get(sid)
      if (data.source?.kind==='user' && depthOf(root)===0 && root.session===session) {
        if (data.id && staged.get(root)===data.id) staged.delete(root)
        else begin(root)
        sync(root)
      }
    }
    if (!['agent/inbox/spliced','user/message'].includes(event.type)) return
    for (const msg of event.type==='user/message'?[data]:data.inserted||[]) {
      const src=msg?.source, worker=runs.get(sid)
      if (worker?.agent.session===session && worker.mode==='economy' && src?.kind==='agent-message' && src.senderSessionId===worker.root.id && !worker.initial) {
        worker.initial=true
        const kind=classify(originalTask(taskOf(msg)),'economy').kind
        worker.verifier=kind==='最终验收';worker.review=worker.verifier || kind==='清单核对'
        if (worker.review) sync(worker.agent)
      }
      if (event.type!=='agent/inbox/spliced' || src?.kind!=='subagent-settled') continue
      const r=runs.get(src.senderSessionId)
      if (!current(r) || r.root.session!==session || r.notice) continue
      r.notice=msg
    }
  }
  ctx.on('subagent/end',info=>{
    const r=runs.get(info.id)
    if (!r || r.run!==info.runId) return
    runs.delete(info.id)
    try {
      if (!current(r) || r.root.id!==info.parentSessionId || info.stopReason!=='completed' || r.notice?.source?.stopReason!=='completed') return
      const text=closing(r.notice)
      if (r.mode==='economy') {
        const needsBrowser=browser.receive(r.root,r.notice)
        if (needsBrowser) r.state.passed=false
        if (r.verifier) r.state.passed=!r.overlap && !needsBrowser && qaPass(text) && !busy(r.root)
        sync(r.root)
      } else if (text) r.state.passed=true // Recipients must still inspect the result themselves.
    } catch { r.state.passed=false }
  },{global:true})
  ctx.on('agent/disposed',({agent})=>{for (const [id,r] of runs) if(r.root===agent) runs.delete(id)},{global:true})
  return {review,busy,begin,observe,passed:root=>state(root).passed && !busy(root)}
}
