// Relay (handoff) helpers: a fresh child continues the original work order after an exhausted predecessor.
import { randomUUID } from 'node:crypto'

export const MAX_RELAYS = 3
export const RELAY_MARKER = /【双池接力[·・:：\s]*第(\d+)棒】/gu
const NAME = /^[a-z][a-z0-9-]{0,31}$/
export const FILE_TOOLS = new Set(['write','edit','apply_patch','str_replace_editor'])

export function relayDepth(task) {
  let depth = 0
  for (const m of String(task || '').matchAll(RELAY_MARKER)) depth = Math.max(depth, Number(m[1]) || 0)
  return depth
}

function patchFiles(raw) {
  const out = []
  const text = String(raw || '')
  const re = /\*\*\* (?:(?:Add|Update|Delete) File|Move to): ([^\r\n]+)/g
  let m
  while ((m = re.exec(text)) !== null) { const f = m[1].trim(); if (f) out.push(f) }
  return out
}

export function touchedFiles(events) {
  const files = new Set()
  for (const e of events || []) {
    if (e?.type !== 'tool/call' || !FILE_TOOLS.has(e.data?.name)) continue
    let args = e.data.arguments
    if (typeof args === 'string') { try { args = JSON.parse(args) } catch { args = null } }
    if (args && typeof args === 'object') for (const k of ['file_path','path','target_file']) if (typeof args[k] === 'string' && args[k].trim()) files.add(args[k].trim())
    if (e.data.name === 'apply_patch') for (const f of patchFiles(args?.input ?? args?.patch ?? e.data.arguments)) files.add(f)
    if (files.size >= 40) break
  }
  return [...files]
}

export function progressDigest(agent, oldName, oldLabel, failure, routeLabel) {
  let events = []
  try { events = agent?.session?.ownEvents?.() || [] } catch { events = [] }
  const steps = Math.max(0, ...events.filter(e => e.type === 'step/start').map(e => Number(e.data?.step) || 0))
  const calls = events.filter(e => e.type === 'tool/call').length
  const files = touchedFiles(events)
  let lastText = ''
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i]
    if (e.type !== 'assistant/message') continue
    const blocks = e.data?.message?.content || []
    const t = blocks.filter(b => b?.type === 'text').map(b => String(b.text || '')).join('\n').trim()
    if (t) { lastText = t; break }
  }
  // A provider error can contain recharge URLs, account identifiers or credentials.
  const code = /^[A-Z_0-9-]{1,48}$/.test(failure?.code) ? failure.code : ''
  const reason = [Number.isInteger(failure?.status) ? 'HTTP ' + failure.status : '', code, '模型额度耗尽'].filter(Boolean).join(' · ')
  return { steps, calls, files, lastText: lastText.slice(0, 1200), reason, routeLabel }
}

export function buildRelayPrompt({ task, oldName, oldLabel, depth, digest }) {
  const lines = [
    `【双池接力 · 第${depth}棒】`,
    `你是接力执行子代理，接替原执行者「${oldName}」${oldLabel ? `（${oldLabel}）` : ''}继续完成同一张工单。`,
    '原执行者收到额度或计费错误而中断，可能尚未产出；已有文件改动保留在工作区。不要从零重写，也不要重做已完成且正确的部分：先读取并核对相关文件的当前状态，再从断点继续完成全部剩余要求并做实测。',
    '【上一棒进度摘要】',
    `- 中断前记录的最大步骤编号：${digest.steps}；工具调用次数：${digest.calls}`,
    `- 已触及文件：${digest.files.length ? digest.files.join('、') : '未记录到文件写入工具（可能由命令或其他工具修改，请核对工作区）'}`,
    digest.lastText ? `- 原执行者最后的文字说明：${digest.lastText}` : null,
    `- 中断原因：${digest.reason}（${digest.routeLabel}）`,
    '文件与文字可能来自更早的接力棒。步骤编号与工具调用不代表成功。摘要可能不完整，务必以磁盘实际文件和重新运行检查的结果为准。继续严格遵守原工单的边界、步骤和全部【必保】【验收】【原样】约束。',
    '=== 原工单开始 ===',
    String(task || '（原工单文本不可用，请以工作区现状和上级最新要求为准）'),
    '=== 原工单结束 ===',
    '完成后按原工单要求回报，保持精炼（结论、文件路径、命令摘要和证据、未完成项）。'
  ]
  return lines.filter(Boolean).join('\n')
}

export function originalTask(task) {
  const text = String(task || '')
  const START = '=== 原工单开始 ===', END = '=== 原工单结束 ==='
  const a = text.indexOf(START), b = text.indexOf(END)
  if (a >= 0 && b > a) return text.slice(a + START.length, b).trim()
  return text.trim()
}

export function relayNotice({ oldName, newName, depth, route, reason, sameRoute = false, started = true }) {
  const summary = started ? (sameRoute ? '双池：402，同模型新会话接力' : '双池：已切换同池备用并接力') : '双池：额度耗尽，自动接力未能启动'
  const text = started
    ? [`【双池接力】执行子代理「${oldName}」请求失败（${reason || '额度不足'}）。插件已${sameRoute ? '在同模型新会话（不保证切换上游）' : '改用同池备用路由'} ${route} 拉起新的接力子代理「${newName}」续接原工单（第${depth}棒，最多 ${MAX_RELAYS} 棒）。`,
       '原工单、已完成文件和约束由接力子代理继续。请不要重派原工单、不要跨池、不要改派冷却中的模型；等待接力子代理的回执再继续（若它是最终验收子代理，以其【验收结论】为准）。'].join('\n')
    : [`【双池接力】执行子代理「${oldName}」请求失败（${reason || '额度不足'}），但插件未能自动拉起接力子代理（${route || '无可用同池路由'}）。`,
       '不要重复派发同一冷却路由，也不要改派高级池或跨池；若执行池还有其他已授权且未冷却的路由，可手动改派并注明接续原工单，否则向用户明确报告阻塞。'].join('\n')
  return { id: relayNoticeId(), role: 'user', source: { kind: 'dsh-pool-relay', form: 'notice', summary },
    content: [{ type: 'text', text }] }
}

export function relayName(oldName, depth, suffix = '') {
  const last = String(oldName || '').split('/').pop().trim().toLowerCase()
  let base = last.replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '')
  if (!base) base = 'relay'
  else if (!/^[a-z]/.test(base)) base = ('r-' + base).replace(/-+$/g, '')
  const tag = `-r${Number(depth) || 1}${String(suffix || '').toLowerCase().replace(/[^a-z0-9-]+/g, '')}`
  const room = Math.max(1, 32 - tag.length)
  let head = base.slice(0, room).replace(/-+$/g, '')
  if (!head) head = 'relay'
  return (head + tag).slice(0, 32)
}

export function relayNoticeId() { return randomUUID() }

