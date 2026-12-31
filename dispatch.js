import { SPAWN, FORK, access, routeKey, effectiveMode } from './policy.js'

export const adaptiveOn = (mode, enabled) => enabled && ['auto','chain','economy','performance','outsource'].includes(mode)
const levels = new Set(["简单", "中等", "复杂", "待定"])
const core = ["依据", "目标", "交付"]
const full = [...core,"输入","边界","检查"]
export const policies = Object.freeze({
  performance:{ title:'性能模式', expert:['固定执行','常规实现','清单核对'], rule:'所有派单都用高级池。' },
  outsource:{ title:'外包模式', expert:['固定执行','常规实现','清单核对'], rule:'A 只验收和操作电脑，B 规划调度 C。' },
  balanced:{ title:'平衡', expert:['清单核对'], rule:'固定执行、常规实现给执行池；清单核对由高级池复核。' },
  economy:{ title:'经济模式', expert:[], rule:'主任模式：主会话定案拆单并转呈，执行池承担实现、测试、复核与返工。' },
})
export const strategyOf = value => Object.hasOwn(policies,value) ? value : 'balanced'
export const fieldOf = (strategy,tier) => strategyOf(strategy)+(tier==='high'?'High':'Low')
const kinds = new Set(['固定执行','常规实现','清单核对','分析判断'])
const format = '每项 prompt 分行填写【难度】简单/中等/复杂/待定、【类型】固定执行/常规实现/清单核对/分析判断、【依据】、【目标】、【输入】、【边界】、【交付】、【检查】。每项仅选一值。'
const missing = v => !v || !/[\p{L}\p{N}]/u.test(v) || /^(?:无|空|暂无|略|无要求|无所谓|自行(?:处理|判断|决定)|同上|如上|见上文?|按需|照做|按要求|完成即可|符合要求|正常|通过|没问题|完成任务|随便|不限|待(?:定|补充|确认)|todo|tbd|none|n\/a|xxx+)[。.!！]?$/i.test(v)

// Only the delegating agent supplies the ticket. Do not classify the whole root request.
function ticket(prompt) {
  const values = Object.create(null), duplicate = new Set()
  if (typeof prompt === "string") for (const line of prompt.split(/\r?\n/)) {
    const m = /^\s*【(难度|类型|依据|目标|输入|边界|交付|检查)】[：:]?\s*(.*)$/.exec(line)
    if (!m) continue
    const key = m[1]
    if (Object.hasOwn(values,key)) duplicate.add(key)
    values[key] = m[2].trim()
  }
  return { values, duplicate }
}

// Narrow veto for obvious unbounded goals. Do not scan filenames, copied inputs,
// acceptance criteria or inherited constraints for incidental technical vocabulary.
const demanding = [
  /(?:自行|自主)(?:设计|决策|权衡|选择方案|决定|规划|拆解)/u,
  /(?:设计|重构|制定|规划|决定|权衡|选择|评估|比较|对比).{0,12}(?:架构|方案|策略|选型|协议|接口|机制|数据模型|技术路线)/u,
  /(?:排查|调查|定位|诊断|分析|查明|找出).{0,12}(?:根因|根本原因|未知故障|复杂故障)/u,
  /(?:分解|拆解|拆分).{0,6}任务|(?:全局|跨模块|架构)重构|端到端负责|(?:直接|自行)(?:上线|部署到生产|发布到生产)/u,
  /\b(?:design (?:a |the )?(?:system|architecture|protocol)|root[- ]cause analysis|decide between|diagnose (?:an? )?unknown|architect a)\b/iu,
]
function needsJudgment(goal) {
  const clauses = goal.normalize("NFKC").split(/[。；;，,!?！？]/u)
  return clauses.some(part => {
    const action = part
      .replace(/(?:不要|无需|不得|禁止|不做|不必|不涉及|勿|不允许|不用|不需|do not|without)\s*.*/iu, "")
      .replace(/(?:按照?|依据|根据|依照|参照)(?:既定|已有|已定|现有|给定|指定|上述)?(?:设计方案|架构设计|接口设计|设计稿)/gu, "")
    return demanding.some(pattern=>pattern.test(action))
  })
}

const vagueStep = /^(?:按(?:照)?(?:要求|需|计划|上文|步骤)(?:完成|执行|处理|操作)?|开始执行|完成工作|执行任务|实施修改|检查结果|验证结果|提交结果|继续执行|核对一下|自行处理|第一步|第二步|步骤\d+|step\s*\d+)[。.!！]?$/iu
const reviewWrites = /^(?:请|直接|然后|再|同时|并|顺便|发现问题(?:后|时)?)*(?:改写|更改|修改|修复|修正|写入|提交代码|删除|部署|发布|合并代码)/u
const normalize = s => s.normalize('NFKC').toLowerCase().replace(/[\s\p{P}]+/gu,'')
const orderFormat = "每项单独一行：【难度】简单/中等/复杂/待定、【类型】模块开发/常规实现/资料调研/清单核对/返工等（选一）、【依据】、【目标】、【输入】、【边界】、【交付】、【检查】，再加多行【要求】列表或逐行【步骤1】【步骤2】（至少两项具体工作）。";
function orderItems(prompt) {
  const numbered = []
  for (const line of prompt.split(/\r?\n/)) {
    const m = /^\s*【步骤([1-9]\d*)】[：:]?\s*(.*)$/u.exec(line)
    if (m) numbered.push([Number(m[1]), m[2].trim()])
  }
  if (numbered.length) {
    numbered.sort((a,b)=>a[0]-b[0])
    if (numbered.some(([n],i)=>n!==i+1)) return { problem:'【步骤N】请从【步骤1】开始连续编号；也可以直接写多行【要求】列表。' }
    return numbered.map(([,t])=>t)
  }
  const items = []
  let active = false, buf = []
  const flush = () => {
    for (const line of buf.join('\n').split(/[\n；;]+/)) {
      const t = line.replace(/^\s*(?:[-*•]|\d{1,2}[.)、：:])\s*/u, '').trim()
      if (t) items.push(t)
    }
    buf = []
  }
  for (const line of prompt.split(/\r?\n/)) {
    const m = /^\s*【([^】\n]{1,12})】[：:]?\s*(.*)$/u.exec(line)
    if (m) { flush(); active = ['要求','规格','步骤'].includes(m[1]); if (active && m[2].trim()) buf.push(m[2].trim()); continue }
    if (active && line.trim()) buf.push(line.trim())
  }
  flush()
  return items
}
function economicOrder(prompt,v) {
  if (!levels.has(v.难度)) return { problem:'经济模式工单写明【难度】简单/中等/复杂/待定（复杂模块可以直接派执行池，不必伪装成简单）。'+orderFormat }
  const absent = ['依据','目标','输入','边界','交付','检查'].filter(k=>missing(v[k]))
  if (absent.length) return { problem:'执行工单缺少具体的'+absent.map(k=>'【'+k+'】').join('')+'。主会话补齐后再派执行池。' }
  if (new Set([v.目标,v.交付,v.检查].map(normalize)).size < 3) return { problem:'目标、交付物和检查标准要分别写清，不能复述同一句话。' }
  const rawItems = orderItems(prompt)
  if (rawItems.problem) return rawItems
  const items = rawItems.map(t=>t.trim()).filter(t=>normalize(t).length>=4 && !vagueStep.test(t))
  if (items.length<2 || new Set(items.map(normalize)).size<2) return { problem:'执行工单至少写两项不同的具体工作（多行【要求】列表或【步骤1】【步骤2】），不能只派空泛动作。'+orderFormat }
  const kind = typeof v.类型==='string' && v.类型.trim() ? v.类型.trim().slice(0,12) : '常规实现'
  const finalQa = kind === '最终验收'
  if (!finalQa && /最终(?:审核|验收|拍板|放行)|(?:直接|替主会话)(?:回复|交付)用户/u.test(v.目标)) return { problem:'实现、返工由执行池完成；最终验收必须单独派【类型】最终验收的只读工单给另一个执行池小模型，不能混在实现单里，也不能由主模型验收。' }
  const readOnly = /(?:只读|禁止(?:修改|写入)|不得(?:修改|写入)|read[- ]only)/iu.test(v.边界)
  const mutating = [v.目标,...items].some(s=>s.split(/[。；;，,]/u).some(c=>reviewWrites.test(c.trim())))
  if ((kind==='清单核对' || finalQa) && (!readOnly || mutating)) return { problem:kind==='最终验收'?'最终验收工单请在【边界】明确只读、不改交付物，逐项核对并给出证据；发现问题只报告，由主模型另派返工。':'清单核对工单请在【边界】明确只读，逐条列差异和证据。需要修改请另派返工工单。' }
  if (finalQa && !/验收结论/u.test(prompt)) return { problem:'最终验收工单必须要求首行输出【验收结论】通过 或 【验收结论】不通过，并逐项列出证据、缺陷与未验证项。' }
  return { tier:'low', level:v.难度, kind, conflict:false, steps:items }
}
export const orderExample = "【难度】复杂\n【类型】模块开发\n【依据】单文件入口和 CDN Three.js 0.160.0 已定，模块导出 buildWorld(THREE, scene)\n【目标】实现天空城堡与卫星岛的完整 Three.js PBR 三维世界模块\n【输入】用户完整视觉规格、已确认的页面挂载点 #scene-canvas、材质与性能约束\n【边界】只写 castle-world.js 并自测语法；不改 index.html 与 UI 文件；不使用静态图伪造 3D\n【交付】完整的 castle-world.js、导出签名说明、逐项自检结果与未完成项\n【要求】1. 主岛含城堡主楼、四座圆塔、翼楼、木质栈道与市场摊位，几何体比例协调\n2. 至少 6 个差异化卫星岛与浮空岩石底座，加入分层云、月光、星星与暖色窗灯\n3. 使用 PBR 材质、阴影与雾效，动画循环驱动云层漂移与岛屿轻微浮动\n4. 导出创建与销毁接口避免内存泄漏，并在回报中列出已覆盖的视觉规格\n【检查】node --check 通过；导出函数可被调用；回报逐条对应上述规格列出实现位置"
export const verifyExample = "【难度】复杂\n【类型】最终验收\n【依据】实现与返工已完成，需要独立于实现者核对原始需求、实际产物与证据。\n【目标】对最终交付物执行独立只读验收并给出通过或不通过结论\n【输入】用户原始需求原文、交付文件路径、实现者自检声明、测试与截图说明\n【边界】只读核对，禁止修改任何交付物；可运行只读测试和截图，临时结果写临时目录\n【交付】首行【验收结论】通过 或 【验收结论】不通过；随后逐项证据、缺陷、缺证项\n【要求】1. 逐条核对原始需求的文案、布局、交互、视觉与性能硬要求；2. 实际运行语法、静态、浏览器或截图测试，验证关键交互与报告数字；3. 对照实现者自检声明逐项确认，指出未验证或不符合项\n【检查】首行必须是【验收结论】；每项标通过/不通过/缺证并附文件路径、命令输出摘要或截图观察；任何硬性要求未满足或无实测证据不得给通过";
const workRules = [
  '执行池只用 subagent，指定唯一 name、description、provider、model、prompt。最高思考强度自动适配，不猜 reasoning_effort。'+orderFormat,
  '按独立交付物拆单，保留原始要求。写文件时单列【写入】相对路径1|相对路径2；同文件串行。核对磁盘后再接手，只修差异。',
  '有在途才 wait_agent({timeout_ms:600000})，有回执会提前返回。不要轮询或派状态检查员；超时无进展先核实，必要时 interrupt_agent({agent:名字}) 收尾。无在途、无接力时直接说明阻塞。',
  '只在里程碑更新时间线。回报用短清单：产物、运行过的检查与关键证据、缺口。模拟与实测分开。',
]
function coordinatorText(){
  return [
    '经济模式｜主任模式（主会话 → 执行池）。纯聊天可直接答。交付任务你定方案、拆单、等待并转呈，实施、测试、截图、修复和验收必须压给执行池。除主任授权或视觉例外，禁止浏览、读写和命令。',
    ...workRules,
    '最终验收必须给小模型：施工和接力全部结束，另派一个新执行者，【类型】最终验收，【边界】只读不改，列原需求、文件、实现自检和实测方法；【检查】要求首行【验收结论】通过 或 【验收结论】不通过，随后逐项证据。缺证不通过。只在通过后 present，返工后重验。',
  ].join('\n')
}
const desktop = '需要电脑操作时先读 computer-use 技能，仅在用户授权范围内使用原生 cua_run_code，不复制执行下级提供的脚本。不得用它代写代码、扩权或绕过审批。只读核验实物；缺证不放行。'
const handover = '有在途时等待实际回执，不重复派单；不要把启动或正常结算当作验收通过。返工只交差异。没有可用授权路由时报告阻塞。'
function supervisorText(role) {
  if (role==='root') return [
    '外包模式 A：只负责最终验收、必要的电脑操作、澄清和转交。收到本轮高级池的结算，说明已经先派过 B；绝不再派原任务。看见直达阻塞时只报告，不自动重派。',
    '普通输入若需要工作，仅将原始要求与必要上下文交给一个高级池 B；不代做计划或实现，不直派执行池。附件无法完整传递时先确认。B 返回【需主机操作】时核实用户意图再操作；确需续作才把结果与差异交给新 B。',
    desktop, handover,
  ].join('\n')
  return [
    '外包模式 B：你是唯一项目负责人，接收原始任务，制定计划、管理时间线、向执行池 C 派单并等待回执，整合证据。你可只读核对；不执行命令、不写文件、不操作电脑。',
    ...workRules,
    '最终验收只归 A，不派最终验收单。C 可做自检或只读清单核对。等 C 全部收尾后把成果、实测、未验证项汇总给 A，需电脑操作则单列【需主机操作】目标应用、操作目的和待核验项，不要索取权限或指令脚本。',
  ].join('\n')
}

// Enforce a routing decision at the immutable tool boundary; never rewrite model arguments.
export function classify(prompt,strategy='balanced') {
  const { values:v, duplicate } = ticket(prompt)
  if (duplicate.size) return { problem:"判级字段重复，请拆成独立派单或删除重复标记。" }
  if (strategy === 'economy') return economicOrder(prompt,v)
  if (!levels.has(v.难度)) return { problem:"未明确本项难度。" + format }
  const absent = (v.难度 === "简单" ? full : core).filter(k=>missing(v[k]))
  if (absent.length) return { problem:"缺少具体的"+absent.map(k=>"【"+k+"】").join("")+"。补齐交接信息；无法说清就由上级自己处理。" }
  if (v.难度==="简单" && new Set(full.map(k=>v[k])).size<4) return { problem:"请分别写清目标、执行范围、产物与检查标准，不能用同一句话填充。" }
  const kind = v.类型 || (v.难度==='简单' ? '' : '分析判断')
  if (!kinds.has(kind)) return { problem:'请按本项实际工作填写【类型】固定执行、常规实现、清单核对或分析判断。' }
  const profile = policies[strategyOf(strategy)]
  const conflict = v.难度==='简单' && (kind==='分析判断' || needsJudgment(v.目标))
  const high = conflict || v.难度!=='简单' || profile.expert.includes(kind)
  return { tier:high?'high':'low', level:v.难度, kind, conflict }
}

export function dispatchGuard(exec,pools,mode,enabled,strategy='balanced',choose) {
  mode=effectiveMode(mode,enabled,strategy)
  if (!adaptiveOn(mode,enabled) || ![SPAWN,FORK].includes(exec.name)) return
  const { agent, arguments:a } = exec
  const { role } = access(agent,pools,mode)
  if (mode==='economy' && (role!=='root' || exec.name!==SPAWN || pools.tier(a)!=='low')) return '经济模式：只允许主会话显式直派执行池。'
  if (mode==='outsource' || mode==='performance') {
    const tier=role==='root'?'high':'low'
    if (role==='leaf' || (mode==='performance' && role!=='root') || exec.name!==SPAWN || pools.tier(a)!==tier) return '当前协作模式不允许此委派路径。'
    if (typeof a?.prompt!=='string' || !a.prompt.trim()) return '请填写完整任务与验收要求。'
    if (tier==='low') {
      const order=classify(a.prompt,'economy')
      if (order.kind==='最终验收' || order.problem?.includes('最终验收')) return '外包模式由 A 终验，C 只做自检或清单核对。'
      if (order.problem) return order.problem.replace('经济模式','外包执行').replace('主会话','B')
    }
    const preferred=choose?.(agent,pools,tier,a.prompt)
    if (preferred && routeKey(preferred)!==routeKey(a)) return '请使用本模式的池内首选：'+routeKey(preferred)
    return
  }
  const decision = classify(a?.prompt,mode==='economy'?'economy':strategy)
  if (decision.problem) return decision.problem
  const profile = policies[strategyOf(strategy)]
  if (decision.tier==='high' && role==='manager') return profile.title+'：本项保留在当前高级子代理。请自行执行或拆出允许下放的独立步骤，不要转交原难题。'
  if (decision.conflict) return '目标涉及方案判断、拆解或诊断，不能标作简单。请由高级池负责，或先明确方案、缩小执行目标。'
  if (exec.name===SPAWN && !routeKey(a)) return '智能分派需显式指定已授权的 provider 和 model，不能依赖默认模型。'
  const route = exec.name===FORK ? agent.model.current() : a
  const target = pools.tier(route)
  if (target!==decision.tier) {
    const why = profile.title+'：'+decision.level+' / '+decision.kind
    if (decision.tier==='high') return why+'应由高级池完成。没有可用高级路由就自行处理或报告阻塞，禁止降级给执行池。'
    return mode==='chain' ? why+'无需新开高级代理。3 档由主会话直接完成。' : why+'请自行完成或明确选执行池，不要额外创建高级代理。'
  }
  const preferred = choose?.(agent,pools,target,a?.prompt)
  if (preferred && routeKey(preferred)!==routeKey(route)) return profile.title+'已设置池内首选。请用 subagent 显式填写 [provider,model]：'+routeKey(preferred)+'。'
}

export function routingText(role,mode,strategy) {
  if (mode==='outsource') return supervisorText(role)
  if (mode==='performance') return '性能模式 A：仅一层，所有实质工作（含简单执行、研究、实现、自检、返工）均交高级池 B。按交付物写简洁完整任务，保留约束、边界与验收标准。你负责分发和最终验收，不代做。纯聊天可直接回答。'+desktop+handover
  if (mode==='economy' || strategy==='economy') return coordinatorText()
  const profile=policies[strategyOf(strategy)]
  const lines = [
    '智能分派 · '+profile.title+'。按项判级：大任务按交付物、依赖和写入范围拆分，逐项重新评估。独立且不争写的任务可并行；不要为凑数量开代理。',
    role==='manager' ? '你是高级子代理。仍需设计、取舍、故障诊断、跨模块判断或按偏好应由高级池完成的部分留在本级继续拆解或执行。' : '中等、复杂、待定任务委派时一律选高级池，不因已经拆过就认定简单。无可用高级路由就自行处理或报告阻塞。',
    '仅方案已定、输入齐备、边界明确、可独立验收的工作可标简单。固定执行=照指定步骤提取或运行命令；常规实现=按定案改写或实现；清单核对=按给定清单逐项对照，无需裁量。其他归分析判断，不得标简单。',
    '简单任务按以下策略选池：'+profile.rule+(role==='root' && mode==='chain'?'3 档主会话不能直派执行池，此类步骤自做。':''),
    '用户无须填写。每次调用 subagent 在 prompt 开头逐行写一份本项派单。'+format+'依据只写可核对的选池理由，不写推理过程。示例（按任务替换）：',
    "【难度】简单\n【类型】固定执行\n【依据】已给定统计规则\n【目标】按级别统计日志\n【输入】app.log\n【边界】只读该文件\n【交付】各级别计数表\n【检查】计数之和等于有效行数",
    '检查写明客观预期。保留上级显式约束和必要背景，不复制上级判级头。收到【需上级判断】时自行处理未决问题。若被拦截请修正派单或自行完成，不得改标签掩盖难度。'
  ]
  return lines.join('\n')
}
