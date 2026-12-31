// One opt-in native tool invocation before the root's first request. Never change its model or edit history.
import { createHash, randomUUID } from 'node:crypto'
import { depthOf, liveMode, routeKey, SPAWN } from './policy.js'
import { fixed } from './resilience.js'

const digest = text => createHash('sha256').update(text).digest('hex')
const bodyKey = text => digest(String(text||'').trim().replace(/^外包[：:]\s*/u,''))
export function directTask(step, decision) {
  const m=step.messages?.[0]
  if (step.step!==1 || decision?.kind!=='enter' || step.messages?.length!==1 || m?.role!=='user' || typeof m.id!=='string' || !m.id || m.source?.kind!=='user') return
  if (Object.keys(m.source).some(k=>!['kind','rpcId','clientTimeZone'].includes(k)) || Object.keys(m).some(k=>!['role','id','source','content'].includes(k))) return
  const block=m.content?.[0]
  if (m.content?.length!==1 || block?.type!=='text' || typeof block.text!=='string' || Object.keys(block).some(k=>!['type','text'].includes(k))) return
  const prompt=block.text, body=/^外包[：:]([\s\S]+)$/u.exec(prompt)?.[1].trim()
  if (!body || body.length>48000 || fixed(body) || /^(?:[\/!#]|(?:请)?(?:继续|重试|暂停|停止|取消|恢复执行|接着|照旧|同上|如上|按上|按之前|上一轮|刚才|这个|那个)|(?:resume|continue|stop|cancel|retry)\b)/iu.test(body)) return
  if (!Array.isArray(decision.messages)) return
  const inputs=decision.messages.filter(x=>x.source?.kind!=='runtime-context')
  if (inputs.length!==1 || inputs[0]!==m) return
  return {prompt, id:m.id, name:'pf-b-'+digest(m.id).slice(0,16)}
}
function note(text) {
  return {id:randomUUID(),role:'user',source:{kind:'dsh-pool-outsource',form:'notice',summary:'双池：外包直达状态'},content:[{type:'text',text:'[双池·直达阻塞] '+text+'。保留用户原文，不自动重派，不视为已通过。'}]}
}
function include(decision, msg) {
  const messages=decision.messages.slice()
  const at=messages.findIndex(m=>m.source?.form==='snapshot' || m.source?.kind==='runtime-context')
  messages.splice(at<0?messages.length:at,0,msg)
  return {...decision,messages}
}
export function mountHandoff(ctx,{config, applies, readPools, recovery, begin, timeoutMs=45*60_000}) {
  const pending=new Map(), seen=new WeakMap(), last=new WeakMap(), lifetime=new AbortController()
  const enabled=a=>depthOf(a)===0 && applies(a) && liveMode(config)==='outsource' && ctx.agents.get(a.id)===a
  const capacity=a=>ctx.subagents.capacityOf(a)
  function readiness(agent) {
    if (ctx.subagents.resolveMaxDepth()<2 || !Number.isSafeInteger(ctx.subagents.resolveMaxDepth())) return '原生委派深度需至少 2'
    const slots=capacity(agent)
    if (!(slots.limit>=2) || slots.running!==0 || recovery.busy(agent)) return '需要两个原生空位且没有在途代理或接力'
    const allowed=new Set((ctx.get('subagentModelSelection')?.allowedRoutes()||[]).map(routeKey))
    const pools=readPools()
    if (!recovery.available(agent,pools,'low',allowed).length) return '执行池无可用授权路由，检查分组、暂停和冷却状态'
    if (!recovery.available(agent,pools,'high',allowed).length) return '高级池无可用授权路由，检查分组和冷却状态'
  }
  function stop(job) {
    if (!job.child || job.ended) return
    recovery.cancel(job.root)
    // interrupt() targets just one activation, not its children. Cancel only the matching live subtree.
    try {
      for (const a of ctx.agents.list()) if (depthOf(a)===2 && a.session.header.parentSession===job.child) {
        try { if (ctx.subagents.rootOf(a)===job.root) ctx.subagents.interrupt(a.id,{kind:'ancestor',agent:job.root}) } catch {}
      }
    } catch {}
    try { ctx.subagents.interrupt(job.child,{kind:'ancestor',agent:job.root}) } catch { /* Already settled. */ }
  }
  ctx.on('subagent/start',info=>{
    try {
      const job=pending.get(info.parentSessionId), child=ctx.agents.get(info.id)
      if (!job || job.child || info.provider!=='spawn' || !info.local || !child || ctx.subagents.namesOf(child).self!==job.name) return
      job.child=info.id; job.run=info.runId
      if (job.signal.aborted) stop(job)
    } catch { /* Do not guess which child to consume. */ }
  },{global:true})
  ctx.on('subagent/end',info=>{
    const job=pending.get(info.parentSessionId)
    if (!job || job.child!==info.id || job.run!==info.runId) return
    job.ended=true; job.finish(info.stopReason)
  },{global:true})
  ctx.on('agent/disposed',({agent})=>{const j=pending.get(agent.id); if (j?.root===agent) j.abort.abort()},{global:true})
  ctx.effect(()=>()=>lifetime.abort())
  ctx.on('agent/pre-step',async (step,next)=>{
    const decision=await next(), root=step.agent
    if (step.signal.aborted || !root || !enabled(root)) return decision
    const task=directTask(step,decision)
    if (!task) return decision
    const record={id:task.id,key:bodyKey(task.prompt),failed:false}
    last.set(root,record)
    const blocked=why=>{ record.failed=true;return include(decision,note(why)) }
    try {
      if (pending.has(root.id) || seen.get(root)?.has(task.id) || root.session.ownEvents().some(e=>e.type==='subagent/catalog' && e.data?.name===task.name)) return blocked('已处理过此消息，请核对原任务与回执')
    } catch { return blocked('无法检查已派记录') }
    if (!seen.has(root)) seen.set(root,new Set())
    seen.get(root).add(task.id)
    const abort=new AbortController(), timer=setTimeout(()=>abort.abort(),timeoutMs)
    const signal=AbortSignal.any([step.signal,lifetime.signal,abort.signal])
    const end=Promise.withResolvers(), job={...task,root,signal,abort,finish:end.resolve}
    const cancel=()=>{stop(job);end.resolve('aborted')}
    pending.set(root.id,job);signal.addEventListener('abort',cancel,{once:true})
    try {
      const why=readiness(root)
      if (why) return blocked(why)
      if (!ctx.tools.getAll(root).some(t=>t.name===SPAWN) || ctx.subagents.getProvider('spawn')?.continuable!==true) return blocked('原生 subagent 不可用')
      const pools=readPools(), allowed=new Set(ctx.get('subagentModelSelection').allowedRoutes().map(routeKey))
      begin(root,task.id); recovery.staging.set(root,task.prompt)
      const route=recovery.preferred(root,pools,'high',task.prompt) || recovery.available(root,pools,'high',allowed)[0]
      if (!route || !enabled(root) || signal.aborted) return blocked('直达条件已变化')
      job.route=routeKey(route)
      const args={name:task.name,description:'外包：规划与调度',provider:route.provider,model:route.model,prompt:task.prompt}
      // Execute through the normal registry, approvals, native route validation and all plugin guards.
      const result=await ctx.tools.execute({agent:root,signal,calls:[{type:'toolCall',id:randomUUID(),name:SPAWN,arguments:JSON.stringify(args)}]})
      if (result.results?.[0]?.result?.isError!==false || !job.child) return blocked('原生工具未确认启动，检查授权、工具和在途任务')
      const reason=await end.promise
      if (signal.aborted || !enabled(root)) return blocked('等待已中止、超时或模式已变化，请核实在途任务')
      // Native settlement is queued synchronously before subagent/end. Move only that exact notice.
      const msg=root.inbox.nextStep.find(m=>m.source?.kind==='subagent-settled' && m.source.senderSessionId===job.child && m.source.stopReason===reason)
      if (!msg?.id || !root.inbox.remove(msg.id)) return blocked('未能确认同一代理的原生结算，请核实状态')
      record.failed=reason!=='completed'
      return include(decision,msg)
    } catch { return blocked('无法确认派单或结算，检查原生配置与任务列表') }
    finally {
      if (job.child && !job.ended && !signal.aborted) stop(job)
      signal.removeEventListener('abort',cancel);clearTimeout(timer);pending.delete(root.id);recovery.staging.delete(root)
    }
  },{global:true,prepend:true})
  ctx.on('session/event',(session,event)=>{
    if (event.type!=='user/message' || event.data?.source?.kind!=='user') return
    const a=ctx.agents.get(session.header.id), record=last.get(a)
    if (record && record.id!==event.data.id) last.delete(a)
  },{global:true})
  return {readiness, reset(){for(const job of pending.values()) if(!enabled(job.root)) job.abort.abort()},
    stale(exec){
      if (exec.name!==SPAWN) return false
      const j=pending.get(exec.agent?.id)
      if (j) return !enabled(j.root) || exec.arguments?.name!==j.name || exec.arguments?.prompt!==j.prompt || routeKey(exec.arguments)!==j.route || j.signal.aborted
      const record=last.get(exec.agent)
      return !!record && enabled(exec.agent) && (record.failed || bodyKey(exec.arguments?.prompt)===record.key)
    } }
}
