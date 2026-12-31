// Pure decisions, no DSH imports or side effects. Never infer a tier from a model substring.
export const SPAWN = 'subagent'
export const FORK = 'subagent_fork'
export const CODEX = 'subagent_codex'
export const childDeny = Object.freeze([
  FORK, CODEX, 'subagent_claude_code', 'subagent_acp', 'subagent_dsh',
  'spawn_teammate', 'send_message', 'session_send_message', 'interrupt_agent',
  'team_task_create', 'team_task_update', 'workflow', 'plugin_manager',
  'schedule_create', 'schedule_edit',
])
// Root economy allow-list: planning, dispatch, waiting and relaying only. No inspection tools.
const rootEconomyTools = new Set([
  'subagent', 'list_subagent_models', 'wait_agent', 'interrupt_agent',
  'ask_user_question', 'present', 'get_goal',
  'team_task_get', 'team_task_list',
])
export const economyRootAllowed = name => typeof name === 'string' && (rootEconomyTools.has(name) || name.startsWith('timeline_'))
export const directorToolBlocked = (name, depth, mode) => mode === 'economy' && depth === 0 && !economyRootAllowed(name)
// Visibility hints (never include reserved run_code here: tools.restrict forbids naming it).
export const economyCommonDeny = [
  'write', 'edit', 'apply_patch', 'str_replace_editor', 'bash', 'pwsh',
  'terminal_open', 'terminal_send', 'terminal_read', 'terminal_signal', 'terminal_close',
  'web_search', 'web_fetch', 'skill', 'load_workspace_dependencies',
  'document_convert', 'document_render', 'document_recalculate',
  'create_goal', 'update_goal', 'schedule_create', 'schedule_edit',
  'team_task_create', 'team_task_update', 'session_send_message', 'send_message',
  'spawn_teammate', 'workflow', 'plugin_manager', 'cua_run_code', 'codex_image_generate', 'codex_sound',
]
const childOnly = new Set(childDeny)
export function watched(name) {
  return name === SPAWN || childOnly.has(name) || name.startsWith('subagent_')
}

export function routeKey(route) {
  const valid = s => typeof s === 'string' && s.length > 0 && s === s.trim() && !/[\x00-\x1f\x7f]/.test(s)
  if (!valid(route?.provider) || !valid(route?.model)) return undefined
  return JSON.stringify([route.provider, route.model])
}

export function compile(pools) {
  const byKey = new Map()
  for (const tier of ['high', 'low']) {
    if (!Array.isArray(pools?.[tier])) throw Error('缺少模型池配置')
    for (const route of pools[tier]) {
      const key = routeKey(route)
      if (!key || byKey.has(key)) throw Error('渠道与模型必须非空、唯一，且不能跨池重复')
      byKey.set(key, tier)
    }
  }
  return { ...pools, tier: route => byKey.get(routeKey(route)) }
}

// Mirrors DSH delegationDepthOf. A parentSession alone may refer to a rewind.
export function depthOf(agent) {
  const header = agent?.session?.header
  if (!header) return Infinity
  const depths = [header.delegationDepth, agent.options?.subagentDepth].map(x => x === undefined ? 0 : x)
  if (depths.some(x => !Number.isSafeInteger(x) || x < 0 || Object.is(x, -0))) return Infinity
  const depth = Math.max(...depths)
  if (header.origin === 'subagent' && depth === 0) return Infinity
  return depth
}

// ownEvents excludes GPT history copied into a fork. A later manual switch alone
// must never promote a worker. Cache only the immutable initial route per instance.
const initialRoutes = new WeakMap()
function initialRoute(agent) {
  if (initialRoutes.has(agent)) return initialRoutes.get(agent)
  const events = agent.session.ownEvents?.() ?? []
  const i = events.findIndex(event => event.type === 'subagent/descriptor')
  const d = events[i]?.data
  if (!d || d.mode !== 'continuable' || !['spawn', 'fork'].includes(d.provider)) return
  const first = events.find((e, j) => j > i && e.type === 'model/selection')?.data
  if (routeKey(first)) initialRoutes.set(agent, first)
  return first
}

// Runtime-only approval: a manual switch by itself can never promote a child.
const verified = new WeakMap()
export function verifiedSwitch(agent,route){ if(route) verified.set(agent,routeKey(route)); else verified.delete(agent) }
export function roleOf(agent, pools) {
  const depth = depthOf(agent)
  if (depth === 0) return 'root'
  if (depth !== 1 || agent.session.header.origin !== 'subagent') return 'leaf'
  const initial = initialRoute(agent)
  if (pools.tier(initial) !== 'high') return 'leaf'
  const active=agent.model?.current?.()
  if(verified.has(agent) && verified.get(agent)===routeKey(active) && pools.tier(active)==='high')return 'manager'
  return routeKey(active) === routeKey(initial) ? 'manager' : 'leaf'
}

// A temporary overlay, never a mutation of the saved mode. Off and self stay off.
export function effectiveMode(mode, enabled, strategy) {
  return enabled === true && ['economy','performance','outsource'].includes(strategy) && ['auto','low','high','chain'].includes(mode) ? strategy : mode
}
export function liveMode(config) {
  return effectiveMode(config.mode.get(),config.adaptive?.get(),config.strategy?.get())
}

// Modes specify legal edges, not a minimum number of paid calls.
const direct = new Map([['auto', ['low', 'high']], ['self', []], ['low', ['low']], ['high', ['high']], ['chain', ['high']], ['economy',['low']], ['performance',['high']], ['outsource',['high']]])
const indirect = ['send_message', 'session_send_message', 'spawn_teammate', 'team_task_create', 'team_task_update', 'schedule_create', 'schedule_edit', 'workflow']
const external = [CODEX, 'subagent_claude_code', 'subagent_acp', 'subagent_dsh']
export function access(agent, pools, mode = 'auto') {
  if (!direct.has(mode)) throw Error('未知委派模式')
  const role = roleOf(agent, pools)
  if (role === 'root') {
    const targets = direct.get(mode)
    const deny = mode === 'auto' ? [] : [...indirect, ...external]
    if (['performance','outsource','economy'].includes(mode)) deny.push(FORK)
    else if (!targets.length) deny.push(SPAWN, FORK, 'list_subagent_models')
    else if (mode !== 'auto' && !targets.includes(pools.tier(agent.model?.current?.()))) deny.push(FORK)
    return { role, targets, deny }
  }
  const manager = role === 'manager' && ['auto','chain','outsource'].includes(mode)
  return manager ? { role, targets: ['low'], deny: childDeny.filter(n=>mode!=='outsource' || n!=='interrupt_agent') }
    : { role: 'leaf', targets: [], deny: [...childDeny, SPAWN, 'list_subagent_models'] }
}

// Native tools still validate their own schemas, allow-list, provider and depth.
export function decide(exec, pools, native, mode = 'auto') {
  const { name, agent, arguments: args } = exec
  if (!watched(name)) return
  if (!agent?.session?.header) return '缺少调用者身份，无法验证委派权限。'
  const { role, targets, deny } = access(agent, pools, mode)
  if (mode === 'economy') {
    if (role !== 'root') return '经济模式：只允许主会话派单。执行池按步骤工作并直接回报，不再转派。'
    if (deny.includes(name) || name.startsWith('subagent_')) return '经济模式：仅允许主会话通过 subagent 直派执行池，禁止 Fork、外部代理和间接调度。'
    if (name === SPAWN && pools.tier(args) !== 'low') return '经济模式：只可显式指定执行池的 provider 和 model。由主会话先定方案、拆成执行工单；无授权执行池时报告阻塞。'
  }
  if (mode === 'outsource' && role === 'manager' && name === 'interrupt_agent') return // DSH enforces ancestor authority.
  if (role === 'leaf') return '本层不能再委派或调度其他代理，请直接返回结果。'
  if (role === 'manager' && name !== SPAWN) return '高级子代理只能通过 subagent 显式派给执行池。'
  if (deny.includes(name) || (mode !== 'auto' && name.startsWith('subagent_') && name !== FORK)) {
    return mode === 'self' ? '0 档由主 Agent 自行完成，不允许委派。' : '当前限定路径不允许此工具。外部 Codex 和已有代理的调度需使用自动模式。'
  }
  if (name !== SPAWN && name !== FORK) return
  const cap = native.maxDepth()
  if (mode === 'outsource' && (!Number.isSafeInteger(cap) || cap < 2)) return '外包需要原生最大委派深度至少为 2。'
  if (mode === 'economy' && (!Number.isSafeInteger(cap) || cap < 1)) return '经济模式：原生委派深度不足，至少需要 1。'
  if (!Number.isSafeInteger(cap) || cap <= depthOf(agent)) return '已达 DSH 委派深度上限。需要主 → 高 → 低时，请在原生子智能体设置中将深度改为 2。'
  if (!args || typeof args !== 'object' || Array.isArray(args)) return '无效委派参数。'
  const explicit = args.provider !== undefined || args.model !== undefined || args.reasoning_effort !== undefined
  let target
  if (name === FORK) {
    if (explicit) return '标准模式的 Fork 继承主模型。跨模型请用 subagent。'
    target = pools.tier(agent.model?.current?.())
  } else if (!explicit) {
    if (role !== 'root' || pools.tier(native.defaultRoute()) !== 'low') return '请同时指定 provider 和 model。只有主 Agent 的原生默认模型在执行池时才可省略。'
    target = 'low'
  } else target = pools.tier(args)
  if (!target) return '请用 subagent 指定同一条已入池的 provider + model 路由。'
  if (!targets.includes(target)) return targets.includes('low') ? '当前只允许派给执行池。' : '此档位主 Agent 只可派给高级池。请显式指定高级池模型。'
}

// The normal tool guard also applies to stale declarations and nested calls.
export const sendsWork = (mode, agent) => (mode==='economy' && depthOf(agent)===0) || (mode==='outsource' && depthOf(agent)===1)
const inspection = new Set(['read','read_file','read_image','glob','grep','list_agents','list_directory','get_goal'])
const changes = new Set(['write','write_file','edit','edit_file','apply_patch','str_replace_editor','multi_edit','delete_file','move_file','create_file','document_convert','document_recalculate','codex_image_generate','codex_sound','run_code'])
export function roleBlocked(name, depth, mode, review=false) {
  if (review && changes.has(name)) return true
  if (mode!=='performance' && mode!=='outsource') return false
  if (depth===0) {
    if (mode==='outsource' && name.startsWith('timeline_') && !['timeline_read','timeline_pull'].includes(name)) return true
    return !economyRootAllowed(name) && !inspection.has(name) && name!=='skill' && name!=='cua_run_code'
  }
  if (mode==='outsource' && depth===1) return name==='present' || (!economyRootAllowed(name) && !inspection.has(name))
  if (name==='present') return true
  return mode==='outsource' && (name==='run_code' || name.startsWith('cua_') || name==='computer_use')
}
