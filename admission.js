// Per-root economy admission. No background model calls, queues or persisted prompts.
import path from 'node:path'
import { depthOf, liveMode, sendsWork, routeKey, SPAWN } from './policy.js'
import { classify } from './dispatch.js'
import { FILE_TOOLS, touchedFiles } from './relay.js'

const resume = /^(?:请)?(?:继续(?:执行|任务|派单)?|恢复执行|重试|额度已恢复|已充值)[。！!]?$/u
const denied = reason => ({ isError: true, error: { message: reason }, content: [{ type: 'text', text: '[双池委派] ' + reason }] })
const brief = s => String(s).replace(/[\x00-\x1f]/g, ' ').slice(0, 64)
const label = s => brief(s.name || s.agent.id)
function fileKey(parent, file) {
  const cwd = parent.session?.header?.cwd || process.cwd()
  const windows = /^[a-z]:[\\/]/i.test(cwd) || /^\\\\/.test(cwd)
  return windows ? path.win32.resolve(cwd, file).toLowerCase() : path.posix.resolve(cwd, file)
}
export function declaredFiles(task) {
  return [...String(task || '').matchAll(/^【写入】[ \t]*([^\r\n]+)/gmu)]
    .flatMap(m => m[1].split('|')).map(s => s.trim()).filter(s => s && s !== '无').slice(0, 40)
}

const BURST_MS = 90_000

export function createAdmission(ctx, { config, live, applies, now = Date.now }) {
  const roots = new WeakMap()
  const economy = agent => sendsWork(liveMode(config),agent) && applies(agent)
  const shares = agent => liveMode(config)==='outsource' && depthOf(agent)===0 && applies(agent)
  function owner(parent) {
    if (depthOf(parent)!==1) return parent
    try { return ctx.subagents.rootOf(parent) || parent } catch { return ctx.agents.get(parent.session.header.parentSession) || parent }
  }
  const state = parent => {
    parent=owner(parent)
    if (!roots.has(parent)) roots.set(parent, { holds: new Map(), pending: new Set(), failed: new Map(), strikes: new Map() })
    return roots.get(parent)
  }
  const children = parent => [...live.values()].filter(s => s.parent === parent)
  const limit = parent => {
    const choice = config.economyParallel?.get()
    const configured = choice === 'native' ? Infinity : /^[1-8]$/.test(choice) ? Number(choice) : 4
    let native
    try { native = ctx.subagents.capacityOf?.(parent) } catch { /* Native admission remains authoritative. */ }
    const active = children(parent).length
    // DSH can reserve a native slot before subagent/start. Do not count it twice.
    // Keep a floor for slots already occupied when each dispatch began (e.g. after reload).
    const pending = state(parent).pending
    const coordinator=depthOf(parent)===1 ? 1 : 0
    let count = Math.max(active + pending.size, (native?.running || 0)-coordinator)
    for (const p of pending) count = Math.max(count, p.floor)
    return { count, max: Math.min(configured, Math.max(0,(native?.limit ?? Infinity)-coordinator)) }
  }
  // Only the explicitly selected economy preference is considered a gateway by default.
  function gateway(s, route) {
    if (!economy(s.parent) || s.tier !== 'low' || !config.failover.get()) return false
    const scope = config.gatewayRetry?.get() ?? 'preferred'
    return scope === 'all' || (scope === 'preferred' && !!routeKey(route) && (liveMode(config)==='outsource' ? config.outsourceLow : config.economyLow)?.get() === routeKey(route))
  }
  // Count distinct settled child sessions, never streaming attempts, retries or siblings on other routes.
  function settled402(s, route) {
    if (!economy(s.parent) || !config.failover.get()) return
    const data = state(s.parent), key = routeKey(route), at = now()
    for (const [k,v] of data.strikes) if (at - v.at >= BURST_MS) data.strikes.delete(k)
    const prior = data.strikes.get(key)
    if (!gateway(s, route) || s.probe || data.holds.has(key) || (prior && prior.id !== s.agent.id)) {
      data.strikes.delete(key)
      hold(s, route)
    } else if (!prior) data.strikes.set(key, { id:s.agent.id, at })
  }
  function hold(s, route) {
    if (economy(s.parent)) state(s.parent).holds.set(routeKey(route), 'blocked')
  }
  function resumeFromUser(parent, text) {
    if ((!economy(parent) && !shares(parent)) || !resume.test(text.trim())) return []
    const keys = []
    for (const [key, status] of state(parent).holds) if (status === 'blocked') {
      state(parent).strikes.delete(key)
      state(parent).holds.set(key, 'ready'); keys.push(key)
    }
    return keys
  }
  // A half-open route may only be tried by an explicit new parent dispatch, never a relay.
  function blocked(parent, route, automatic = false) {
    if ((!economy(parent) && !shares(parent)) || !config.failover.get()) return false
    const status = state(parent).holds.get(routeKey(route))
    return !!status && (automatic || status !== 'ready')
  }
  function start(s, history) {
    s.owned = new Set()
    s.busyFiles = new Set()
    if (!economy(s.parent)) return
    const data = state(s.parent)
    data.failed.delete(s.agent.id)
    const key = routeKey(s.first)
    for (const p of data.pending) if (p.key === key && (!p.name || p.name === s.name)) {
      data.pending.delete(p)
      if (p.probe && data.holds.get(key) === p) { s.probe = p; data.holds.set(key, s) }
      s.verifying=p.verifying
      if (p.handoff) s.handoff = p.handoff
      for (const f of p.files) s.owned.add(f)
      break
    }
    if (s.prior) claim(s, touchedFiles(history))
  }
  function success(s) {
    if (s.probe && state(s.parent).holds.get(s.probe.key) === s) state(s.parent).holds.delete(s.probe.key)
  }
  function end(s, reason) {
    const data = roots.get(owner(s.parent))
    if (!data) return
    if (s.probe && data.holds.get(s.probe.key) === s) {
      if (reason === 'completed') success(s)
      else data.holds.set(s.probe.key, 'blocked')
    }
    if (reason === 'error' && economy(s.parent)) rememberFailure(s)
  }
  function rememberFailure(s) {
    if (economy(s.parent)) {
      const data = state(s.parent)
      const files = [...s.owned].slice(0, 4).map(f => brief(path.win32.basename(f)))
      const status = s.limitReached ? '：已达接力上限，报告阻塞' : s.noAlternate ? '：无同池备用，未接力' :
        s.relayStarted && !s.relayDone ? '：接力确认中，勿重派' : ''
      const text = label(s) + status + (files.length ? '（涉及 ' + files.join('、') + '）' : '')
      data.failed.set(s.agent.id, { run:s.run, text })
      if (data.failed.size > 6) data.failed.delete(data.failed.keys().next().value)
    }
  }
  function relaySettled(s) {
    // A timeout, cancellation or late end must not leave a permanent pending notice.
    s.relayDone = true
    const row = roots.get(owner(s.parent))?.failed.get(s.agent.id)
    if (row && row.run === s.run && !live.has(s.agent.id)) rememberFailure(s)
  }
  function conflict(parent, files, self) {
    for (const s of children(parent)) if (s !== self && files.some(f => s.owned?.has(f))) return label(s)
    for (const p of state(parent).pending) if (files.some(f => p.files.includes(f))) return p.name || '正在启动的工单'
  }
  function claim(s, files) {
    if (!economy(s.parent)) return
    for (const f of files) {
      const key = fileKey(s.parent, f)
      if (!conflict(s.parent, [key], s)) s.owned.add(key)
      else s.busyFiles.add(key)
    }
  }
  const overlap = name => `目标文件已由「${name}」负责。禁止并写或用命令绕过；先等原工单结束，核对文件后再接手。`
  // Called at tools/execute (after the guards). Reserve synchronously before awaiting the body.
  function reserve(parent, route, prompt, name, automatic = false, previous = [], handoff) {
    if (!economy(parent)) return { release() {} }
    const data = state(parent), key = routeKey(route)
    if (blocked(parent, route, automatic)) return { reason: '该路由因 HTTP 402 暂停或正在试单，请勿重复派单。' }
    const files = [...declaredFiles(prompt), ...previous].map(f => fileKey(parent, f))
    const other = conflict(parent, files)
    if (other) return { reason: overlap(other) }
    const { count, max } = limit(parent)
    const verifying=liveMode(config)==='economy' && classify(prompt,'economy').kind==='最终验收'
    if ((verifying && count>0) || children(parent).some(s=>s.verifying) || [...data.pending].some(p=>p.verifying)) return { reason:'最终验收须单独进行，先等当前批次和接力结束，不能并派施工。' }
    if (count >= max) return { reason: `执行池并发已满（上限 ${max}）。本单尚未启动，等待在途回执再派；不要轮询或立即重试。` }
    const p = { key, name, files, handoff, verifying, floor:count + 1, probe: config.failover.get() && data.holds.get(key) === 'ready' }
    data.pending.add(p)
    if (p.probe) data.holds.set(key, p)
    return { release() {
      data.pending.delete(p)
      if (data.holds.get(key) === p) data.holds.set(key, 'ready')
    } }
  }
  async function execute(exec, next) {
    const { agent, name, arguments: args } = exec
    if (name === SPAWN && economy(agent)) {
      const ticket = reserve(agent, args, args.prompt, args.name)
      if (ticket.reason) return denied(ticket.reason)
      try { return await next() } finally { ticket.release() }
    }
    if (FILE_TOOLS.has(name)) {
      const s = live.get(agent?.id)
      if (s && s.agent === agent && economy(s.parent) && applies(agent)) {
        const files = touchedFiles([{ type: 'tool/call', data: { name, arguments: args } }])
        const other = conflict(s.parent, files.map(f => fileKey(s.parent, f)), s)
        if (other) {
          for (const f of files) s.busyFiles.add(fileKey(s.parent, f))
          return denied(overlap(other))
        }
        claim(s, files)
      }
    }
    return next()
  }
  function hint(parent) {
    const worker = live.get(parent.id)
    if (worker?.agent === parent && economy(worker.parent) && worker.busyFiles.size) {
      const owner = conflict(worker.parent, [...worker.busyFiles], worker)
      if (owner) return '恢复现场有重叠。' + overlap(owner) + '请停止重叠部分并向上级报告，不要只依据旧上下文继续修改。'
      return '恢复现场曾有文件冲突。重新读取磁盘现状，不要用旧版本覆盖其他代理的修改。'
    }
    if (!economy(parent)) return ''
    const data = state(parent), { count, max } = limit(parent)
    const entries = config.failover.get() ? [...data.holds.values()] : []
    return [
      `${depthOf(parent)===1?'外包执行池':'经济模式'}并发：${count}/${Number.isFinite(max) ? max : '原生上限'}，先安排关键路径，按空位分批派发。`,
      [...data.strikes.values()].some(v=>now()-v.at<BURST_MS) ? '发现单个中转站 402，尚不能认定整条路由耗尽。以接力通知为准，不要手动重复派单。' : '',
      entries.includes('blocked') ? 'HTTP 402：故障路由暂停，不会定时重试。没有其他授权路由时报告阻塞，不要等已失败的代理；额度恢复后请用户在主会话单独发送「继续」。' : '',
      entries.includes('ready') ? '故障路由只允许先派一单核对现场，确认恢复后再并行。' : '',
      data.failed.size ? '近期异常退出（非完成证明）：' + [...data.failed.values()].map(v=>v.text).join('；') + '。先核对在途接力与磁盘现状；继续原代理、另派接手只能二选一。' : '',
    ].filter(Boolean).join('\n')
  }
  return { busy:parent=>economy(parent) && limit(parent).count>0, start, end, hold, gateway, settled402, relaySettled, blocked, success, resumeFromUser, claim, execute, reserve, hint, handedOff: s => roots.get(owner(s.parent))?.failed.delete(s.agent.id) }
}
