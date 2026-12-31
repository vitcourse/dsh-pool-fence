import { adaptiveOn, strategyOf, fieldOf, classify } from './dispatch.js'
import { createAdmission, declaredFiles } from './admission.js'
import { randomUUID } from 'node:crypto'
import { access, liveMode, sendsWork, routeKey, depthOf, roleOf, verifiedSwitch, SPAWN } from './policy.js'
import { missingPins, returnCheck, taskOf, contentOf } from './contract.js'
import { MAX_RELAYS, originalTask, relayDepth, progressDigest, buildRelayPrompt, relayName, relayNotice } from './relay.js'

export function exhausted(f) {
  if (!f || [401,403,408,504].includes(f.status)) return false
  if (f.status === 402) return true
  const specific = /^(?:INSUFFICIENT_(?:QUOTA|BALANCE|CREDITS?)|QUOTA_EXHAUSTED|CREDIT_BALANCE_TOO_LOW|BILLING_HARD_LIMIT_REACHED|PAYMENT_REQUIRED)$/i
  if (specific.test(f.code)) return true
  if (![400,429].includes(f.status)) return false
  return /insufficient[_ ](?:quota|balance|credits?)|quota[_ ](?:exhausted|exceeded)|exceeded your current quota|credit balance is too low|billing hard limit|hard_credit|积分(?:已)?耗尽|余额不足|额度(?:不足|耗尽|已用完|已用尽|用尽)/i.test(String(f.message).slice(0,900))
}

function notice() {
  return { id: randomUUID(), role: "user", source: { kind: "dsh-pool-failover", form: "notice", summary: "双池：额度不足，已切换同池备用模型" },
    content: [{ type: "text", text: "双池故障转移：前次请求因额度不足而拒绝，未执行工具。沿用本会话中上级最初派单和全部约束继续；勿重做已完成的工作。回报时注明发生过一次同池换模。" }] }
}
export const fixed = s => /【固定模型】|\[固定模型\]|禁止换模|不得换模|禁止切换模型|不要换模型|只(?:能|允许)使用指定模型|no[ -]failover/i.test(s)
const hasUsage = usage => [usage?.outputTokens,usage?.inputTokens,usage?.cacheReadTokens,usage?.cacheWriteTokens].some(x=>x>0)

export function mountRecovery(ctx,{applies,config,readPools,native,sync,now=Date.now,resolveEffort,onRelayStart,relayGraceMs=15000}) {
  const live = new Map(), cooldown = new WeakMap(), notes = new WeakMap(), tasks = new WeakMap()
  const relays = new Set(), relayLog = []
  const relayOwners = new Map()
  const admission = createAdmission(ctx, { config, live, applies, now })
  ctx.on('tools/execute', admission.execute, { global:true, prepend:true })
  const stops = new WeakMap()
  function stopSignal(parent) {
    const owner = root(parent)
    if (!stops.has(owner)) stops.set(owner, new AbortController())
    return stops.get(owner).signal
  }
  function cancel(owner) {
    stops.get(owner)?.abort()
    stops.delete(owner)
  }
  const escalated = new WeakSet()
  const lifetime = new AbortController()
  const isOn = () => config.failover.get() === true
  const strict = () => config.integrity.get() !== false
  const root = a => depthOf(a) === 0 ? a : ctx.subagents.rootOf(a)
  const get = id => ctx.agents.get(id)
  const enable = s => !lifetime.signal.aborted && get(s.agent.id)===s.agent && get(s.parent.id)===s.parent && applies(s.agent) && applies(s.parent)
  const wakeParent = (parent, message) => { try { if (parent?.status === 'running' && typeof parent.steer === 'function') parent.steer(message); else parent?.followup?.(message) } catch { /* parent gone; relay child still settles natively */ } }
  const ended = (s, ms) => s.ended ? Promise.resolve(s.stopReason) : new Promise(resolve => {
    const timer = setTimeout(() => finish('timeout'), ms)
    const abort = () => finish('aborted')
    function finish(reason) {
      clearTimeout(timer); s.onEnd = undefined
      s.stop.removeEventListener('abort', abort); lifetime.signal.removeEventListener('abort', abort)
      resolve(reason)
    }
    s.onEnd = finish
    if (s.stop.aborted || lifetime.signal.aborted) abort()
    else { s.stop.addEventListener('abort', abort); lifetime.signal.addEventListener('abort', abort) }
  })
  async function effortFor(target, signal) {
    if (typeof resolveEffort !== 'function') return undefined
    try { const r = await resolveEffort(target.provider, target.model, signal); return r?.state === 'ok' && r.effort ? r.effort : undefined } catch { return undefined }
  }
  function childNames(parent) {
    const set = new Set()
    try { for (const e of parent?.session?.ownEvents?.() || []) if (e.type === 'subagent/catalog' && typeof e.data?.name === 'string') set.add(e.data.name) } catch {}
    return set
  }
  function uniqueRelayName(parent, oldName, depth) {
    const taken = childNames(parent)
    let name = relayName(oldName, depth)
    for (let i = 1; taken.has(name) && i <= 25; i++) name = relayName(oldName, depth, '-' + String.fromCharCode(96 + i))
    return name
  }
  const staging=new WeakMap()
  const recent = agent => {
    if (staging.has(agent)) return staging.get(agent)
    if (tasks.has(agent)) return tasks.get(agent)
    const rows = agent.session.ownEvents?.() || []
    for (let i=rows.length-1;i>=0;i--) {
      if (rows[i].type !== "user/message") continue
      const text = taskOf(rows[i].data)
      if (text) { tasks.set(agent,text); return text }
    }
    return ""
  }
  function cool(agent) {
    const owner=root(agent)
    if (!owner) return new Map()
    if (!cooldown.has(owner)) cooldown.set(owner,new Map())
    const table=cooldown.get(owner)
    for (const [k,t] of table) if(t<=now()) table.delete(k)
    return table
  }
  const lastKey = tier => config[tier==='high'?'lastHigh':'lastLow']?.get() || ''
  // Share the exact same eligible routes between the prompt and the dispatch guard.
  function available(agent,pools,tier,allowed) {
    const rows=pools[tier].filter(r=>allowed.has(routeKey(r)) && !cooling(agent,r))
    const last=lastKey(tier)
    if (!last || rows.length<2) return rows
    return rows.filter(r=>routeKey(r)!==last)
  }
  // Preference is an exact provider+model pair, never a price guess or a new grant.
  function preferred(agent,pools,tier,prompt) {
    if (!adaptiveOn(liveMode(config),config.adaptive?.get())) return
    const strategy = strategyOf(config.strategy?.get())
    const wanted = config[fieldOf(strategy,tier)]?.get()
    if (!wanted || fixed(prompt) || fixed(recent(agent))) return
    try { const owner=root(agent); if (!owner || fixed(recent(owner))) return } catch { return }
    const found = pools[tier]?.find(r=>routeKey(r)===wanted)
    if (!found || cooling(agent,found)) return
    const allowed = ctx.get('subagentModelSelection')?.allowedRoutes() || []
    if (available(agent,pools,tier,new Set(allowed.map(routeKey))).includes(found)) return found
  }
  function candidates(parent,pools,from,task,sameFirst=false,visited=[]) {
    if (sendsWork(liveMode(config),parent) && classify(task,'economy').tier!=='low') return []
    const routes=ctx.get("subagentModelSelection")?.allowedRoutes()
    const allowed=new Set((routes || []).map(routeKey)), tier=pools.tier(from)
    if (!tier || !allowed.has(routeKey(from)) || !access(parent,pools,liveMode(config)).targets.includes(tier)) return []
    const cold=cool(parent)
    const options=pools[tier].filter(r=>allowed.has(routeKey(r)) && routeKey(r)!==routeKey(from) && !cold.has(routeKey(r)) && !admission.blocked(parent,r,true))
    const first=preferred(parent,pools,tier)
    const ordered = first && options.includes(first) ? [first,...options.filter(r=>r!==first)] : options
    const fresh = ordered.filter(r=>!visited.includes(routeKey(r)))
    if (sameFirst && !cold.has(routeKey(from)) && !admission.blocked(parent,from,true)) {
      const same = pools[tier].find(r=>routeKey(r)===routeKey(from))
      if (same) fresh.unshift(same)
    }
    // Stable order within each group, including same-model retries.
    const last=lastKey(tier)
    return last ? fresh.sort((a,b)=>Number(routeKey(a)===last)-Number(routeKey(b)===last)) : fresh
  }
  function touch(s) { s.last=now(); s.alarm=false }
  function activate(info) {
    if (!info.local || info.provider!=="spawn") return
    const agent=get(info.id), parent=get(info.parentSessionId)
    if(!agent || !parent || !applies(agent) || !applies(parent) || ![1,2].includes(depthOf(agent))) return
    const first=agent.model.current(), tier=readPools().tier(first)
    if(!tier || agent.session.header.origin!=="subagent") return
    const existing=agent.session.ownEvents?.() || []
    const prior=existing.some(e=>["turn/start","assistant/message","tool/call","subagent/catalog"].includes(e.type))
    let label = ''
    try { label = existing.find(e=>e.type==='subagent/descriptor')?.data?.label || '' } catch {}
    let name = ''
    try { name = String(ctx.subagents?.namesOf?.(agent)?.self || '').split('/').pop() } catch {}
    const s={agent,parent,run:info.runId,first,tier,label,name:name||'',last:now(),prior,pauses:new Set(),used:false,dirty:false,inTool:false,ended:false,stop:stopSignal(parent)}
    live.set(agent.id,s)
    admission.start(s,existing)
  }
  const safe = fn => (...args)=>{try{fn(...args)}catch{ /* Observers must not interfere with native control. */ }}
  const on = (event,fn)=>ctx.on(event,safe(fn),{global:true})
  on("subagent/start",activate)
  on('subagent/end', info=>{
    const s=live.get(info.id)
    if (!s || s.run!==info.runId) return
    s.ended=true; s.stopReason=info.stopReason
    live.delete(info.id)
    try {
      if (info.stopReason==='error' && s.route402 && !s.stop.aborted && s.terminal?.error?.status===402) admission.settled402(s,s.route402)
      admission.end(s,info.stopReason)
    } finally { s.onEnd?.(info.stopReason) }
  })
  on("agent/disposed",({agent})=>{for(const [id,s] of live)if(s.parent===agent)live.delete(id)})
  on("agent/paused",({agent,id})=>{live.get(agent.id)?.pauses.add(id)})
  on("agent/resumed",({agent,id})=>{const s=live.get(agent.id);if(s){s.pauses.delete(id);touch(s)}})
  on("agent/assistant-stream",({agent,frame})=>{
    const s=live.get(agent.id); if(!s)return
    touch(s)
    if(frame.type==="chunk" && !["finish","usage"].includes(frame.chunk?.type)) s.dirty=true
  })
  on("session/event",(session,event)=>{
    const id=session.header.id, s=live.get(id), d=event.data
    if(s && s.agent.session===session){
      touch(s)
      if(["tool/call","assistant/message","subagent/catalog"].includes(event.type))s.dirty=true
      if(event.type==='assistant/message') admission.success(s)
      if(event.type==="tool/call")s.inTool=true
      if(event.type==="request/header"){ s.inTool=false; s.request=true }
      if(event.type==="turn/end"){
        s.request=false
        s.terminal = d.reason
        const attempt = s.gatewayAttempt?.turn === d.turn ? s.gatewayAttempt : undefined
        s.gatewayAttempt = undefined; s.route402 = undefined
        if (isOn() && d.reason?.kind==='error' && d.reason.error?.status===402) {
          const from = attempt?.route || s.failedRoute || s.agent.model.current()
          if (attempt || admission.gateway(s,from)) {
            s.route402=from
            s.limitReached = depthOfOrder(s) >= MAX_RELAYS
            if (attempt?.ok && !s.relayStarted && !s.manual && !s.stop.aborted && !s.pauses.size &&
                attempt.task===s.task && !s.agent.inbox.nextStep.length && !s.agent.inbox.nextTurn.length && enable(s)) {
              scheduleRelay(s,d.reason.error,from,true)
            }
          } else admission.hold(s,from)
        }
        s.closed=!!s.pending && d.turn===s.pending.turn && d.reason?.kind==="error" && exhausted(d.reason.error)
      }
    }
    if(event.type!=="user/message" && event.type!=="agent/inbox/spliced")return
    const agent=get(id); if(!agent || agent.session!==session || !applies(agent))return
    const input=event.type==="user/message"?[d]:d.inserted || []
    for(const msg of input){
      const text=taskOf(msg)
      if(text && event.type==="user/message"){
        tasks.set(agent,text); notes.delete(agent); escalated.delete(agent)
        if (msg.source?.kind==='user') {
          if (s) s.manual=true
          else for (const key of admission.resumeFromUser(agent,text)) cool(agent).delete(key)
        }
        if(s && msg.source?.kind==="agent-message" && msg.source.senderSessionId===s.parent.id){
          if(s.task)s.dirty=true
          s.task=text
          if (liveMode(config)==='economy' && classify(originalTask(text),'economy').kind==='最终验收') s.verifying=true
          admission.claim(s,declaredFiles(text))
        }
      }
      if(msg.source?.kind==="subagent-settled" && event.type==="agent/inbox/spliced"){
        const reply=contentOf(msg)
        if(adaptiveOn(liveMode(config),config.adaptive?.get()) && reply.includes("【需上级判断】")){
          escalated.add(agent)
        }
        if(!strict())continue
        const child=get(msg.source.senderSessionId)
        const pending=live.get(msg.source.senderSessionId)
        const task=pending?.parent===agent ? pending.task : (child && tasks.get(child))
        if(task) audit(agent,task,reply)
      }
    }
  })
  function audit(parent,task,reply){
    const {exact,check}=returnCheck(task,reply)
    if(!exact.length && !check.length) return
    const entry=`子级回报未匹配 ${exact.length} 个原样项、${check.length} 个带单位数值，可能仅未复述。请按原始派单核对，缺证据不要宣称已验证。`
    notes.set(parent,entry)
  }
  function eligible(s,p) {
    return s && s.agent===p.agent && enable(s) && isOn() && !s.stop.aborted && !s.used && !s.manual && !s.handoff?.viaGateway && !s.dirty && !s.prior && !!s.task && !s.pauses.size &&
      !fixed(s.task) && !fixed(recent(s.parent)) && !fixed(recent(root(s.parent))) && p.step===1 && !p.signal.aborted && !hasUsage(p.usage) &&
      !s.agent.inbox.nextStep.length && !s.agent.inbox.nextTurn.length && depthOf(s.agent)<=native.maxDepth() &&
      routeKey(p.config)===routeKey(s.first) && routeKey(s.agent.model.current())===routeKey(s.first)
  }
  const depthOfOrder = s => Math.max(s.handoff?.depth || 0, relayDepth(s.task))
  function relayable(s,p,allowFirst=false) {
    return s && !(liveMode(config)==='outsource' && depthOf(s.parent)===0) && s.agent===p.agent && enable(s) && isOn() && !s.manual && !s.stop.aborted && !s.relayStarted && !s.pending && !!s.task && !s.pauses.size &&
      (s.dirty || s.prior || (allowFirst && p.step===1 && !hasUsage(p.usage))) &&
      !fixed(s.task) && !fixed(recent(s.parent)) && !fixed(recent(root(s.parent))) && !p.signal.aborted &&
      !s.agent.inbox.nextStep.length && !s.agent.inbox.nextTurn.length && depthOf(s.parent)<native.maxDepth() &&
      depthOfOrder(s) < MAX_RELAYS
  }
  function scheduleRelay(s, failure, from, viaGateway=false) {
    const depth = depthOfOrder(s) + 1
    if (depth > MAX_RELAYS || s.relayStarted || s.stop.aborted) return
    s.relayStarted=true
    relayOwners.set(s,s.parent)
    const job=relay(s,failure,from,depth,viaGateway).catch(()=>{
      if(s.stop.aborted || lifetime.signal.aborted || !isOn() || get(s.parent.id)!==s.parent || !applies(s.parent))return
      ctx.logger?.warn?.('双池：自动接力失败或启动条件已变化。')
      wakeParent(s.parent, relayNotice({ oldName:s.name||s.agent.id, newName:'', depth, route:'接力未启动，先核对在途工单和授权', reason:failure?.status===402?'HTTP 402':'额度不足', started:false }))
    }).finally(()=>{ relays.delete(job); relayOwners.delete(s); admission.relaySettled(s) })
    relays.add(job)
  }
  async function relay(s,failure,from,depth,viaGateway) {
    const oldName = s.name || s.agent.id
    const order = s.task, task = originalTask(order)
    const digest = progressDigest(s.agent, oldName, s.label, failure, `${from.provider}/${from.model}`)
    // Even a first-token failure on a successor must preserve the original worker's files.
    if (s.handoff) {
      digest.files = [...new Set([...digest.files,...s.handoff.files])].slice(0,40)
      if (!digest.lastText) digest.lastText = s.handoff.lastText
    }
    const visited = [...new Set([...(s.handoff?.visited || []),routeKey(from)])]
    const name = uniqueRelayName(s.parent, oldName, depth)
    const label = ((s.label || oldName) + ' · 接力').slice(0, 120)
    const prompt = buildRelayPrompt({ task, oldName, oldLabel: s.label, depth, digest })
    // A failed attempt can still be retried by DSH. Only a terminal error frees this slot.
    const reason = await ended(s, relayGraceMs)
    const active = () => !lifetime.signal.aborted && !s.stop.aborted && applies(s.parent) && get(s.parent.id) === s.parent && isOn()
    if (!active() || reason === 'aborted' || reason === 'completed') return
    if (reason !== 'error') { ctx.logger?.warn?.('双池：未确认原代理失败结算，不并行启动接力。'); return }
    if (live.has(s.agent.id) || s.manual || order !== s.task) return
    if (s.terminal && (s.terminal.kind !== 'error' || !exhausted(s.terminal.error))) return
    function choose() {
      if (!active() || live.has(s.agent.id) || s.manual || fixed(recent(s.parent)) || fixed(recent(root(s.parent))) || !(depthOf(s.parent)<native.maxDepth())) return
      const pools = readPools()
      if (pools.tier(from) !== s.tier || (viaGateway && !sendsWork(liveMode(config),s.parent))) return
      const sameFirst = viaGateway && depth===1 && !s.probe && !s.used && admission.gateway(s,from)
      return candidates(s.parent,pools,from,task,sameFirst,visited)[0]
    }
    if (typeof ctx.subagents?.startActivation !== 'function') throw Error('接力接口不可用')
    let target = choose(), effort
    // A sibling may trip the circuit while model capabilities are resolving. Recheck before admission.
    for (let pass=0; target && pass<2; pass++) {
      const effortSignal = AbortSignal.any([s.stop,lifetime.signal,AbortSignal.timeout(8000)])
      effort = await effortFor(target,effortSignal)
      if (!active() || live.has(s.agent.id)) return
      const current = choose()
      if (current && routeKey(current)===routeKey(target)) break
      if (pass===1) throw Error('路由连续变化')
      target = current
    }
    if (!target) {
      s.noAlternate=true
      ctx.logger?.warn?.('双池：无可用接力路由。')
      return
    }
    const sameRoute = routeKey(target)===routeKey(from)
    const signal = AbortSignal.any([s.stop, lifetime.signal, AbortSignal.timeout(15000)])
    const handoff = { depth, visited, viaGateway, files:digest.files, lastText:digest.lastText }
    const ticket = admission.reserve(s.parent,target,task,name,true,digest.files,handoff)
    if (ticket.reason) throw Error(ticket.reason)
    let receipt
    try {
      receipt = await ctx.subagents.startActivation({
        provider: 'spawn', label, name, prompt: [{ type: 'text', text: prompt }], parent: s.parent,
        agentOptions: { provider: target.provider, model: target.model, ...(effort ? { reasoningEffort: effort } : {}) },
        ...(Number.isSafeInteger(native.maxDepth()) ? { maxDepth: native.maxDepth() } : {}),
        signal, delivery: 'parent',
      })
    } finally { ticket.release() }
    if (!active()) return
    admission.handedOff(s)
    const newName = receipt?.name || name
    relayLog.push({ oldId: s.agent.id, newId: receipt?.childId, name: newName, depth, oldName, from:routeKey(from), target:routeKey(target), sameRoute, effort })
    if (relayLog.length > 64) relayLog.shift()
    try {
      const wasVerifier = liveMode(config) === 'economy' && classify(originalTask(s.task), 'economy').kind === '最终验收'
      onRelayStart?.({ oldId: s.agent.id, newId: receipt?.childId, name: newName, parent: s.parent, depth, oldName, wasVerifier })
    } catch {}
    ctx.logger?.info?.(`双池：子代理 ${oldName} 额度耗尽，已由接力子代理 ${newName} 续接第 ${depth} 棒。`)
    wakeParent(s.parent, relayNotice({ oldName, newName, depth, route: `${target.provider}/${target.model}`, reason: digest.reason, sameRoute, started: true }))
  }
  // A prepared step is immutable. Switch only the next turn of this exact native child.
  ctx.on("agent/request-finish",async(p,next)=>{
    const s=live.get(p.agent.id)
    if(!s || p.reason?.kind!=="error" || !exhausted(p.reason.failure))return next()
    try{
      if(!enable(s) || !isOn())return next()
      const failed = p.config || s.first
      if (p.reason.failure.status===402 && (admission.gateway(s,failed) || (s.handoff?.viaGateway && sendsWork(liveMode(config),s.parent)))) {
        // A provider may retry this request. Wait for turn/end AND subagent/end before counting or starting anything.
        const route = { provider:failed.provider, model:failed.model }
        const ok = relayable(s,p,true) && !s.used && routeKey(route)===routeKey(s.first) && routeKey(s.agent.model.current())===routeKey(route)
        s.gatewayAttempt={ turn:p.turn, route, ok, task:s.task }
        return next()
      }
      s.failedRoute = failed
      cool(s.parent).set(routeKey(s.failedRoute),now()+5*60_000)
      if(p.reason.failure.status===402) admission.hold(s,s.failedRoute)
      const pools=readPools()
      if(eligible(s,p)){
        const target=candidates(s.parent,pools,s.first,s.task)[0]
        if(!target || pools.tier(target)!==s.tier){ s.noAlternate=true; return undefined }
        s.used=true
        const wasManager=roleOf(p.agent,pools)==="manager"
        const signal=AbortSignal.any([p.signal,lifetime.signal,AbortSignal.timeout(12000)])
        const effort=await effortFor(target,signal)
        const selected=await ctx.subagents.selectModel(p.agent.id,{provider:target.provider,model:target.model,...(effort?{reasoningEffort:effort}:{})},{kind:"ancestor",agent:s.parent},signal)
        if(signal.aborted || routeKey(selected)!==routeKey(target))return
        s.pending={turn:p.turn,signal:p.signal,target,wasManager}
        // Keep the rejected attempt and its real error in the log. Do not retry this frozen step.
        return undefined
      }
      // Mid-work exhaustion: the same child already produced work. Keep it settled, and hand the
      // original work order plus a progress digest to a fresh same-pool child after its slot frees.
      if(!relayable(s,p)){
        // Exhausted after real work and already at the relay cap: tell the parent instead of stalling it.
        if(!s.stop.aborted && enable(s) && isOn() && (s.dirty||s.prior) && relayDepth(s.task)>=MAX_RELAYS){
          const oldName=s.name||s.agent.id
          wakeParent(s.parent, relayNotice({ oldName, newName:'', depth:MAX_RELAYS, route:`已达最大接力棒数（${MAX_RELAYS} 棒）`, reason:progressDigest(s.agent,oldName,s.label,p.reason?.failure,'').reason, started:false }))
        }
        return next()
      }
      const from=p.config || s.first
      const target=candidates(s.parent,pools,from,originalTask(s.task))[0]
      if(!target || pools.tier(target)!==s.tier){
        // DSH already sends subagent-settled. Attach the explanation to the parent's next context,
        // rather than waking an idle parent a second time for each affected worker.
        s.noAlternate=true
        ctx.logger?.warn?.('双池：同池无可用接力路由，停止自动接力。')
        return next()
      }
      scheduleRelay(s,p.reason.failure,from)
      return next()
    }catch{ ctx.logger?.warn?.("双池：备用路由验证未通过，已停止切换。"); return next() }
  },{global:true,prepend:true})
  on("agent/status",({agent,status})=>{
    const s=live.get(agent.id); if(!s || s.agent!==agent)return
    touch(s)
    if(status!=="idle" || !s.pending)return
    const {signal,target,wasManager}=s.pending; s.pending=undefined
    if(s.stop.aborted || !s.closed || signal.aborted || !enable(s) || !isOn() || s.dirty || s.pauses.size || agent.status!=="idle" ||
       agent.inbox.nextTurn.length || agent.inbox.nextStep.length || routeKey(agent.model.current())!==routeKey(target))return
    const pools=readPools()
    if(pools.tier(target)!==s.tier || depthOf(agent)>native.maxDepth() || !candidates(s.parent,pools,s.first,s.task).some(x=>routeKey(x)===routeKey(target)))return
    if(wasManager && s.tier==="high"){ verifiedSwitch(agent,target); sync(agent) }
    agent.followup(notice())
  })
  function poll(){
    for (const s of live.values()){
      if(get(s.agent.id)!==s.agent || get(s.parent.id)!==s.parent){
        live.delete(s.agent.id)
        s.onEnd?.('lost') // No confirmed terminal error: never start a second writer.
        if(get(s.parent.id)===s.parent) admission.end(s,'error')
        continue
      }
      if(!enable(s) || s.agent.status!=="running" || s.pauses.size || [...live.values()].some(other=>other.parent===s.agent)){ touch(s);continue }
      const after=Number(config.stallMinutes.get())*60000
      if(s.alarm || !Number.isFinite(after) || after<60000 || now()-s.last<after)continue
      s.alarm=true
      ctx.logger?.warn?.("双池：子任务长时间无进展，请在双池编队核对。")
      if(config.abortStalled.get() && s.request && !s.inTool && !s.dirty && !s.prior && !s.pending && !s.interrupted && !s.agent.inbox.nextStep.length && !s.agent.inbox.nextTurn.length){
        s.interrupted=true
        ctx.subagents.interrupt(s.agent.id,{kind:"ancestor",agent:s.parent})
      }
    }
  }
  const timer=setInterval(safe(poll),10000); timer.unref?.()
  ctx.effect(()=>()=>{clearInterval(timer);lifetime.abort(); live.clear()})
  ctx.systemPrompt.context({name:"dsh-pool-fence:checks",required:true,interpolate:false,
    order:ctx.systemPrompt.getContextOrder("SUBAGENT_DELEGATION")+3,
    text:({agent})=>{
      if(!agent || !applies(agent) || liveMode(config)==="self")return ""
      const slow=[...live.values()].filter(s=>s.parent===agent && s.alarm).length
      return [strict()?"派单逐行保留本次任务的【必保】【验收】【原样】标记及原文；回报中照录【原样】值，说明验收证据。":"",
        adaptiveOn(liveMode(config),config.adaptive?.get()) && escalated.has(agent) ? "本次任务有下级报告【需上级判断】。先看回报和已完成项，由本级处理未决问题；不要重复执行。" : "",
        admission.hint(agent), strict()?notes.get(agent):"",slow?`${slow} 个下级长时间无进展，先核对状态，不要重复派发。`:""].filter(Boolean).join("\n")
    }})
  function check(exec){
    const {agent,name,arguments:args}=exec
    if(name!==SPAWN)return
    const task=recent(agent)
    if(strict()){
      const miss=missingPins(task,args?.prompt)
      if(miss.length)return `派单遗漏或改写了 ${miss.length} 条显式约束。逐行原样保留【必保】【验收】【原样】及内容，补齐后再派。`
    }
    const to=routeKey(args)?args:native.defaultRoute()
    if (config.lastLow?.get() || config.lastHigh?.get()) {
      const pools=readPools(), tier=pools.tier(to)
      if (tier && lastKey(tier)===routeKey(to)) {
        const allowed=ctx.get('subagentModelSelection')?.allowedRoutes() || []
        const rows=available(agent,pools,tier,new Set(allowed.map(routeKey)))
        if (rows.some(r=>routeKey(r)!==routeKey(to))) return '该模型是最后备用，仍有可用的同池授权模型。请先使用：'+rows.map(routeKey).join(', ')
      }
    }
    if(!isOn())return
    if(admission.blocked(agent,to))return '该路由 HTTP 402 后暂停派单（非定时冷却），或正在试单。无其他已授权路由时先报告阻塞，额度恢复后请用户在主会话单独发送「继续」。'
    if(fixed(task) || fixed(args?.prompt))return
    if(cool(agent).has(routeKey(to)))return "此路由刚报告额度不足，冷却 5 分钟。仅可改用同池已授权模型；无备选就报告阻塞。"
  }
  function cooling(agent,route){
    try { return isOn() && (admission.blocked(agent,route) || cool(agent).has(routeKey(route))) }
    catch { return false } // The execution guard will re-check on an admitted tree.
  }
  function busy(parent) {
    if (admission.busy(parent) || [...relayOwners.values()].includes(parent)) return true
    if ([...live.values()].some(s=>s.parent===parent)) return true
    try { return (ctx.subagents.capacityOf?.(parent)?.running || 0)>depthOf(parent) } catch { return true }
  }
  return {check,poll,cooling,preferred,available,cancel,busy,staging,relays:relayLog,flush:async()=>{while(relays.size)await Promise.allSettled([...relays])}}
}
