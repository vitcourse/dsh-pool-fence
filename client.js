window.__ModuleLoader__.load({
  id: 'dsh-pool-fence',
  factory(require) {
    const R = require('react')
    const h = R.createElement
    const stopCss = ".pf-stopall{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 9px;border:1px solid var(--dsw-alias-border-l4,color-mix(in srgb,currentColor 24%,transparent));border-radius:2px;background:transparent;color:var(--dsw-alias-label-primary,inherit);font:500 12px/1 system-ui,sans-serif;white-space:nowrap;cursor:pointer;transition:color 100ms,background-color 100ms,border-color 100ms}\n.pf-stopall:hover:enabled{color:var(--dsw-alias-state-business-primary,#ff8c5a);border-color:var(--dsw-alias-state-business-primary,#ff8c5a);background:var(--dsw-alias-state-business-tertiary,transparent)}\n.pf-stopall:active:enabled{transform:translateY(1px)}\n.pf-stopall:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#ff8c5a);outline-offset:2px}\n.pf-stopall:disabled{opacity:.55;cursor:default}\n.pf-stopall .pf-stopall-icon{display:inline-block;width:8px;height:8px;flex:none;background:currentColor;border-radius:1px}\n@media(prefers-reduced-motion:reduce){.pf-stopall{transition:none}}"
    const plans = [
      {id:'performance',label:'性能模式',route:'high',path:'A → B',short:'高级池执行，主模型验收',lead:'分发任务、核对产物、最终验收',high:'负责实现、测试和返工，不再向下委派',hint:'仅一层委派。所有任务都选高级池，不启用执行池。主模型可读文件、查看图片和使用原生电脑操作，不直接写文件或运行命令。'},
      {id:'outsource',label:'外包模式',route:'chain',path:'A → B → C',short:'高级池规划，执行池施工',lead:'必要的电脑操作与最终验收',high:'唯一协调者：制定计划，派单，整合证据',low:'按工单执行、自检和返工',hint:'发送「外包：完整任务」将本条纯文本直接交给高级池 B，可能产生模型费用。A 首次推理在 B 结算后。附件或续聊由 A 补充上下文再转交。需原生深度 ≥ 2、至少两个空位；不自动授权电脑。'},
      {id:'economy',label:'经济模式',route:'low',path:'A → C',short:'主模型调度，执行池独立验收',lead:'制定计划、拆单、转呈验收结论',low:'按工单施工；收尾后另派只读验收员',hint:'主任默认不读写文件、不运行命令。空闲时不等待；施工和最终验收分开。只有本轮独立验收正常结束、结论通过并附证据后才放行 present。'},
    ]
    const legacy={id:'balanced',label:'旧平衡',high:'判断和核对',low:'按旧规则执行',lead:'沿用原来分工',hint:'已保留旧版平衡策略，不自动转发。请在无在途任务时主动选择一种新模式，旧设置不会自动转成外包。'}
    const planOf = s => s?.strategy==='balanced' ? legacy : plans.find(p=>p.id===s?.strategy) || plans[2]
    const automatic = s => !!planOf(s).route && s?.adaptive!==false && s?.mode!=='self'
    const activePlan = s => automatic(s) || (s && s.adaptive!==false && ['auto','chain'].includes(s.mode||'auto'))
    const ID = 'dsh-pool-fence'
    // Conversation tab lives in the same client module and shares the settings form.
    const surfaceCss = [
      "/* FORM surface adapters: scoped, inherited and live. Never declare host tokens. */",
      ":is(.pf-dsh,.pf-main,.pfleet,button.pf-option,.pf-menu-head,.pf-menu-prefs){",
      " --pf-bg:var(--dsw-alias-bg-base,light-dark(#faf9f5,#141619)); --pf-panel:var(--dsw-alias-bg-layer-1,light-dark(#efeee9,#1b1d20));",
      " --pf-tile:var(--dsw-alias-bg-layer-2,light-dark(#fff,#24272a)); --pf-up:var(--dsw-alias-bg-layer-3,light-dark(#f5f5f4,#313538));",
      " --pf-fg:var(--dsw-alias-label-primary,light-dark(#161719,#f6f5f1)); --pf-sub:var(--dsw-alias-label-secondary,light-dark(#383b3c,#cbcdce)); --pf-quiet:var(--dsw-alias-label-tertiary,light-dark(#565a5e,#a5aaaf));",
      " --pf-line:var(--dsw-alias-border-l4,color-mix(in srgb,var(--pf-fg) 19%,transparent)); --pf-accent:var(--dsw-alias-state-business-primary,light-dark(#8e380f,#ff925d));",
      " --pf-key:var(--pf-accent);--pf-on:var(--pf-bg);--pf-other:var(--pf-sub);--pf-tint:color-mix(in srgb,var(--pf-accent) 11%,transparent);--pf-edge:color-mix(in srgb,var(--pf-accent) 45%,var(--pf-line));",
      " --pf-font:system-ui,sans-serif;--pf-display:var(--pf-font);--pf-mono:Consolas,monospace;--pf-err:var(--dsw-alias-state-error-primary,light-dark(#992d14,#ffac83));",
      " --pf-top:color-mix(in srgb,white 10%,transparent);--pf-press:inset 0 1px 2px #0002;--pf-relief:inset 0 1px var(--pf-top),inset 0 -1px #0002;--pf-back:var(--pf-panel);--pf-shadow:0 1px 2px #0002;",
      " color:var(--pf-fg);font-family:var(--pf-font);font-variant-numeric:tabular-nums;box-sizing:border-box",
      "}",
      "html[data-form-glass] :is(.pf-dsh,.pf-main,.pfleet,button.pf-option,.pf-menu-head,.pf-menu-prefs){",
      " --pf-bg:var(--paper);--pf-panel:var(--case);--pf-tile:var(--tile);--pf-up:var(--raised);--pf-fg:var(--text);--pf-sub:var(--sub);--pf-quiet:var(--soft);--pf-line:var(--rim);",
      " --pf-accent:var(--fg-a);--pf-key:var(--gem);--pf-on:var(--fg-on-gem,#121619);--pf-other:var(--ssh);--pf-tint:var(--tint);--pf-edge:var(--edge);",
      " --pf-font:var(--fg-body);--pf-display:var(--fg-display);--pf-mono:var(--mono);--pf-top:var(--lit);--pf-press:var(--fg-press,inset 0 1px 2px #0002);",
      " --pf-relief:var(--fg-key,inset 0 1px var(--lit));--pf-back:var(--glass,var(--case));--pf-shadow:var(--drop,0 1px 2px #0002)",
      "}",
      ":is(.pf-dsh,.pfleet,.pf-main,.pf-option,.pf-menu-head,.pf-menu-prefs) *{box-sizing:border-box}",
      ":is(.pf-dsh,.pfleet,.pf-main) :is(button,input,select){color:inherit;font:inherit;line-height:1.45;min-width:0;border:1px solid var(--pf-line);border-radius:2px;background:var(--pf-tile);padding:6px 11px}",
      ":is(.pf-dsh,.pfleet,.pf-main) :is(button,summary,select){cursor:pointer}",
      ":is(.pf-dsh,.pfleet,.pf-main) button{font-weight:500;transition:color 100ms,background-color 100ms,box-shadow 100ms,border-color 100ms}",
      ":is(.pf-dsh,.pfleet,.pf-main) button:enabled:hover{background-color:var(--pf-up);border-color:var(--pf-edge)}",
      ":is(.pf-dsh,.pfleet,.pf-main) button:enabled:active{box-shadow:var(--pf-press)}",
      ":is(.pf-dsh,.pfleet,.pf-main) :disabled,button.pf-option:disabled{cursor:default;opacity:.5}",
      ":is(.pf-dsh,.pfleet,.pf-main) :is(input,button,select,summary):focus-visible,button.pf-option:focus-visible{outline:2px solid var(--pf-accent);outline-offset:1px;z-index:1}",
      ":is(.pf-dsh,.pfleet,.pf-main) input[type=search]{background:var(--pf-bg);border:1px solid var(--pf-line);padding-inline:10px;box-shadow:inset 0 1px 1px #0001}",
      ":is(.pf-dsh,.pfleet,.pf-main) input::placeholder{color:var(--pf-quiet);opacity:1}",
      ":is(.pf-dsh,.pfleet) button[aria-pressed=true]{background:var(--pf-tint);color:var(--pf-accent);border-color:var(--pf-edge);font-weight:650;box-shadow:inset 0 -2px var(--pf-accent)}",
      ":is(.pf-dsh,.pfleet) button[aria-pressed=true]:enabled:hover{background:color-mix(in srgb,var(--pf-accent) 16%,var(--pf-bg))}",
      "@media(prefers-reduced-motion:reduce){:is(.pf-dsh,.pfleet,.pf-main,.pf-option,.pf-menu-head,.pf-menu-prefs) *{transition:none!important}}",
    ].join('\n')
    const trackCss = [
      "/* The menu and settings use the same 36 x 20 square instrument. */",
      ":is(.pf-option,.pf-dsh) .pf-track{position:relative;display:inline-block;width:36px;height:20px;flex:0 0 36px;vertical-align:middle;box-sizing:border-box;border:0;border-radius:0!important;background:color-mix(in srgb,var(--pf-sub) 34%,var(--pf-tile));box-shadow:inset 0 0 0 1px var(--pf-line);transition:background-color .12s}",
      ":is(.pf-option,.pf-dsh) .pf-track::before{content:\"\";position:absolute;top:2px;left:2px;width:16px;height:16px;box-sizing:border-box;background:var(--pf-tile);box-shadow:inset 0 0 0 1px var(--pf-line),0 1px 2px #0003;transition:transform .12s ease}",
      ":is(.pf-option[aria-checked=true],.pf-dsh .pf-switch[aria-checked=true]) .pf-track{background:var(--pf-accent)}",
      ":is(.pf-option[aria-checked=true],.pf-dsh .pf-switch[aria-checked=true]) .pf-track::before{transform:translateX(16px);background:#fff}",
      ":is(.pf-option[aria-checked=true],.pf-dsh .pf-switch[aria-checked=true]) .pf-track::after{content:\"\";position:absolute;left:21px;top:6px;width:9px;height:5px;border:solid #16191c;border-width:0 0 2px 2px;transform:rotate(-45deg)}",
      "@media(prefers-reduced-motion:reduce){:is(.pf-option,.pf-dsh) .pf-track::before{transition:none}}",
      "@media(forced-colors:active){:is(.pf-option,.pf-dsh) .pf-track{outline:1px solid ButtonText}:is(.pf-option,.pf-dsh) .pf-track::before{border:2px solid ButtonText}}",
    ].join('\n')
    const fleetView = (() => {
      const TITLE = '双池编队'
      const list = v => Array.isArray(v) ? v : []
      const text = v => typeof v === 'string' ? v : ''
      const slot = (obj, id) => obj && Object.hasOwn(obj, id) ? obj[id] : undefined
      const valid = id => text(id).length > 0 && id.length <= 256 && !/[\s/\\]/.test(id)
      const key = r => JSON.stringify([r?.provider, r?.model])
      const clock = time => new Date(time).toLocaleTimeString('zh-CN', { hour12: false })
      const compact = v => text(v).replace(/\s+/g, ' ').trim()
      const clip = (v,n=115) => v.length > n ? v.slice(0,n) + '…' : v
      const projection = (state, id) => slot(state?.projectionsBySession, id)?.values || {}
      const summary = (state,id) => slot(state?.byId, id) || {}
      const catalog = (state,id) => projection(state,id).subagentCatalog ?? summary(state,id).projectionValues?.subagentCatalog
      const modes = { auto: "自动", self: "0 · 自做", low: "1 · 执行", high: "2 · 高级", chain: "3 · 分层" }
  
      // Only same-origin read endpoints. No log copies, tokens, model calls or remote writes.
      async function readFleet(body, signal, endpoint="fleet") {
        const stop = new AbortController()
        const cancel = () => stop.abort()
        if (signal.aborted) return null
        signal.addEventListener('abort', cancel, { once: true })
        const timer = setTimeout(cancel, 9000)
        try {
          const res = await fetch(endpoint==='heads'?'api/dsh-context/heads':'api/dsh-context/fleet', { method: 'POST', mode: 'same-origin', redirect: 'error',
            headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
            body: JSON.stringify(body), signal: stop.signal })
          if (!res.ok) return null
          const result = await res.json()
          return result?.ok === true && typeof result.value === 'object' ? result.value : null
        } catch { return null } finally {
          clearTimeout(timer); signal.removeEventListener('abort', cancel)
        }
      }
  
      function children(state,node) {
        const items = new Map()
        function add(id,row) {
          if (!valid(id)) return
          const prev = items.get(id)
          items.set(id, { id, mode: text(row.mode) || prev?.mode,
            name: text(row.name) || prev?.name, label: text(row.label) || text(row.description) || prev?.label,
            created: Number(row.createdAt || row.time) || prev?.created || 0 })
        }
        for (const d of list(node.detail?.delegations)) add(d?.to,d)
        for (const d of list(node.members)) add(d?.id,d)
        for (const d of list(catalog(state,node.id))) add(d?.id,d)
        return Array.from(items.values()).sort((a,b) => a.created-b.created)
      }
  
      async function load(sessions, id, signal, request = readFleet) {
        const root = { id, depth: 0, name: 'lead', kids: [] }
        const nodes = [root], known = new Set([id])
        const snapshot = () => sessions.list.getSnapshot()
        let level = [root], limited = false, linked = false, missing = 0, unavailable = 0
        while (level.length && !signal.aborted) {
          const next = []
          for (let i = 0; i < level.length; i += 8) {
            signal.throwIfAborted()
            const batch = level.slice(i,i+8)
            const ids = batch.map(n=>n.id)
            const data = !i && level[0] === root ? request({sessionId:id,summary:true},signal)
              : linked ? request({batch:{ids,mode:'preview',rootId:id}},signal) : null
            const native = batch.map(async node => {
              try { await sessions.refreshProjections(node.id) } catch { /* offline or unsupported */ }
            })
            const [info] = await Promise.all([data,...native])
            signal.throwIfAborted()
            const state = snapshot()
            for (const node of batch) {
              if (node === root) {
                linked = info?.rootId === id && !!info.detail && Array.isArray(info.detail.messages)
                if (linked) { root.detail = info.detail; root.members = info.members }
              } else node.detail = slot(info?.rows, node.id)
              if (!node.detail && linked) missing++
              if (!node.detail && !Array.isArray(catalog(state,node.id))) unavailable++
              for (const row of children(state,node)) {
                if (known.has(row.id)) continue
                if (node.depth >= 6 || nodes.length >= 65) { limited = true; break }
                known.add(row.id)
                const child = { ...row, depth:node.depth+1, parentId:node.id, kids:[], external:row.mode==='external' }
                nodes.push(child); node.kids.push(child)
                if (!child.external) next.push(child)
              }
            }
          }
          level = next
        }
        signal.throwIfAborted()
        if (linked) {
          const ids = nodes.filter(n=>!n.external).map(n=>n.id)
          for (let j=0; j<ids.length; j+=48) {
            signal.throwIfAborted()
            const part=ids.slice(j,j+48)
            const heads = await request({ids:part},signal,"heads")
            signal.throwIfAborted()
            for (const n of nodes) {
              if(!part.includes(n.id))continue
              const head=slot(heads,n.id)?.head
              if(head) n.meter={cost:head.cost,costRead:head.costRead,timing:head.timing,steps:head.counts?.steps,usage:head.tokenUsage}
            }
          }
        }
        return { root, nodes, linked, missing, unavailable, limited, stamp:Date.now() }
      }
  
      // Match both sides by immutable session id. A same-name sibling is not a match.
      // Only the delegating agent supplies the ticket. Do not classify the whole root request.
      function ticket(prompt) {
        const values = Object.create(null), duplicate = new Set()
        if (typeof prompt === "string") for (const line of prompt.split(/\r?\n/)) {
          const m = /^\s*【(难度|类型|依据|目标|输入|边界|交付|检查|要求|步骤[1-9]\d*)】[：:]?\s*(.*)$/.exec(line)
          if (!m) continue
          const key = m[1]
          if (Object.hasOwn(values,key)) duplicate.add(key)
          values[key] = m[2].trim()
        }
        return { values, duplicate }
      }
      function firstTicket(chat){
        const source = text(chat.sent.find(m=>m.kind==="relay")?.text) || (chat.sent.length ? "" : chat.brief)
        if(!source)return null
        const raw = source.replace(/^Agent \S+ sent a message:\s*/, "").split("Your final answer is delivered automatically")[0]
        const {values:v,duplicate}=ticket(raw)
        if(duplicate.size || !["简单","中等","复杂","待定"].includes(v.难度) || !v.依据 || !v.目标)return null
        let steps=Object.keys(v).filter(k=>/^步骤\d+$/.test(k)).map(k=>[k,v[k]])
        if(!steps.length&&v.要求) steps=v.要求.split('\n').map(s=>s.trim()).filter(Boolean).map((s,i)=>['要求'+(i+1),s])
        return {level:v.难度,kind:v.类型,why:v.依据,goal:v.目标,check:v.检查,output:v.交付,steps,input:v.输入,scope:v.边界}
      }
      function decisionCard(n){
        const g=n.grade
        if(!g && !n.ask)return null
        return h("div",{className:"pfgradeinfo"},
          g&&h("div",null,h("b",null,g.level+(g.kind?' / '+clip(g.kind,18):'')+" · 选池依据　"),clip(g.why,280)),
          g&&h("div",null,h("b",null,"目标　"),clip(g.goal,460)),
          g?.steps?.length>0&&h('div',{className:'pforder'},
            h('b',null,'执行工单 · '+g.steps.length+' 步'),
            g.input&&h('div',null,h('b',null,'输入　'),clip(g.input,520)),
            g.scope&&h('div',null,h('b',null,'边界　'),clip(g.scope,520)),
            g.steps.map(([k,s])=>h('div',{key:k},h('b',null,k+'　'),clip(s,680)))),
          g?.output&&h("div",null,h("b",null,"交付　"),clip(g.output,300)),
          g?.check&&h("div",null,h("b",null,"检查　"),clip(g.check,300)),
          n.ask&&h("div",{className:"warn"},"下级请求上级判断：先核对回报、已做工作和未决项。"),
          g&&h("div",{className:"dim"},"来自首份派单；池标签按当前分组匹配。"))
      }
      function exchange(node,detail,parent) {
        const from = (d,id) => list(d?.messages).filter(m=>m?.from === id).sort((a,b)=>Number(a.seq)-Number(b.seq))
        const sent = (node.parentId ? from(detail,node.parentId) : []).filter(m=>m.kind === "relay" || m.kind === "mailbox")
        const received = from(parent,node.id)
        const settled = received.filter(m=>m.kind === "settled").at(-1)
        const last = received.at(-1)
        const reply = text(detail?.lastReply?.text)
        const brief = text(sent.at(-1)?.text) || text(detail?.initialPrompt)
        const report = text(last?.report) || text(last?.diagnostic) || text(last?.structured) || text(last?.text)
        return { sent, received, settled, last, brief, reply, report }
      }
  
      function describe(node,parent,state,running,settings) {
        const row = summary(state,node.id), facts = projection(state,node.id)
        const sel = facts.modelSelection || row.projectionValues?.modelSelection
        const used = sel?.lastUsed, route = used || sel?.next
        const path = route && text(route.provider) && text(route.model) ? route : null
        const active = !node.external && (running?.get?.(node.id)?.running ?? row.running) === true
        const finished = (facts.subagentTiming || row.projectionValues?.subagentTiming)?.lastTurnCompleted
        const matches = tier => path && list(settings?.[tier]).some(r=>key(r)===key(path))
        const high = matches("high"), low = matches("low")
        const tier = !parent ? (row.origin === 'subagent' ? '当前起点' : '主会话') : node.external ? '外部' : !path || !used || !settings ? '待识别'
          : high && low ? '配置重叠' : high ? '高级池' : low ? '执行池' : '池外'
        const chat = exchange(node,node.detail,parent?.detail)
        const failed = /\b(failed|aborted|cancelled|canceled|timed out)\b/i.test(text(chat.settled?.summary))
        const grade = parent && !node.external ? firstTicket(chat) : null
        const ask = !!parent && !node.external && (chat.report || chat.reply).includes("【需上级判断】")
        const hint = ask || !!chat.last?.diagnostic || /失败|报错|未成功|未完成|被拒|异常终止|ParserError|Exception:|非零退出|余额不足|额度耗尽|\b(?:failed|error|timeout|insufficient_quota)\b/i.test(chat.report || chat.reply)
        const status = active ? '运行中' : !parent ? '暂无运行信号' : failed ? '异常收尾' : chat.settled ? '已收回执'
          : chat.last ? '收到消息' : chat.reply ? '有回复 · 未见回执' : finished ? '轮次结束 · 未见回执' : '未见回执'
        const label = node.label || text(node.detail?.descriptor?.label) || (node.depth ? '未记录简报' : text(row.displayTitle))
        const name = !parent && row.origin === 'subagent' ? '当前子会话' : node.name || node.id.slice(0,8)
        const color = tier === '高级池' ? 'expert' : tier === '执行池' ? 'worker' : !parent ? 'lead' : 'neutral'
        return { ...node, label, name, tier, color, active, failed, status, chat, grade, ask, hint:!!parent && (hint || failed),
          route:path ? (used?'':'待用 · ')+path.provider+' / '+path.model : node.external ? '无本地子会话' : '未读到模型路由' }
      }
  
      const string = x => typeof x === 'string' ? x : ''
      const normalize = x => string(x).normalize('NFC').replace(/\s+/g,' ').trim()
      const marked = /^\s*(?:[-*]\s*)?(?:【(必保|原样|验收)】|\[(必保|原样|验收)\])\s*[:：]?\s*(.+?)\s*$/u
      function pinned(message) {
        const values = []
        for (const line of string(message).split(/\r?\n/)) {
          const m = marked.exec(line)
          if (!m) continue
          const item = { kind:m[1] || m[2], value:m[3] }
          if (!values.some(v=>v.kind===item.kind && v.value===item.value)) values.push(item)
          if (values.length > 24) break
        }
        return values
      }
      function missingPins(source,dest) {
        const have=pinned(dest)
        return pinned(source).filter(p=>!have.some(x=>x.kind===p.kind && x.value===p.value))
      }
      function containsLiteral(body,value){
        let i=body.indexOf(value)
        while(i>=0){
          const end=i+value.length
          if(!(/^[0-9]/.test(value)&&/[0-9.\-]/.test(body[i-1]||"")) && !(/[0-9]$/.test(value)&&(/[0-9]/.test(body[end]||"")||/^\.\d/.test(body.slice(end,end+2)))))return true
          i=body.indexOf(value,i+1)
        }
        return false
      }
      function returnCheck(source,reply) {
        const wanted=pinned(source)
        const exact=wanted.filter(p=>p.kind==='原样' && !containsLiteral(string(reply),p.value))
        const tokens=normalize(source).match(/(?<![\w.:-])(?:-?\d+(?:\.\d+)?)\s*(?:ms|s|sec|kg|km|MB|GB|KiB|MiB|GiB|%|秒|分钟|小时|毫秒|元|次|个文件|天|tokens?)(?![a-zA-Z])/giu) || []
        const compact=x=>normalize(x).replace(/\s+/g,"")
        const body=compact(reply)
        const check=[...new Set(tokens.map(compact))].slice(0,12).filter(x=>{
          let i=body.indexOf(x)
          while(i>=0){
            if((!i || !/[0-9.\-]/.test(body[i-1])) && !/[a-zA-Z0-9]/.test(body[i+x.length] || "")) return false
            i=body.indexOf(x,i+1)
          }
          return true
        })
        return {exact,check,marked:wanted.length}
      }
      function contentOf(message) {
        return Array.isArray(message?.content) ? message.content.filter(c=>c.type==="text").map(c=>string(c.text)).join("") : ""
      }
      function taskOf(message) {
        if (!['user','agent-message'].includes(message?.source?.kind)) return ''
        return contentOf(message).replace(/^Agent \S+ sent a message:\s*/, '').split('Your final answer is delivered automatically')[0].trim()
      }
      
      // DSH numbers are disjoint buckets. The timeline is a fallback, never an extra sum.
      function billed(cost){
        const names=["uncached","cacheRead","cacheWrite","output"], buckets=[0,0,0,0]
        let seen=false
        for(const models of Object.values(cost||{}))for(const face of Object.values(models||{}))for(const band of [face?.peak,face?.off]){
          if(!band)continue
          if(!names.every(k=>num(band[k])!==null))return null
          names.forEach((k,i)=>buckets[i]+=band[k]);seen=true
        }
        return seen?buckets:null
      }
      const num = x => typeof x === "number" && Number.isFinite(x) && x>=0 ? x : null
      const fmt = x => num(x)===null?"—":x.toLocaleString("en-US")
      const short = x => x===null?"—": x>=1e6?(x/1e6).toFixed(2)+"M":x>=10000?(x/1000).toFixed(1)+"k":fmt(x)
      const price = x => num(x)===null?"未计价":x===0?"$0":x<0.0001?"<$0.0001":"$"+x.toFixed(x>=1?2:4)
      function duration(ms){
        if(num(ms)===null)return "—"
        const s=Math.round(ms/1000)
        if(s<60)return s+"s"
        if(s<3600)return Math.floor(s/60)+"m "+s%60+"s"
        return Math.floor(s/3600)+"h "+Math.floor(s/60)%60+"m"
      }
      function usage(row,state,at,settings) {
        const p=projection(state,row.id), entry=summary(state,row.id), v=entry.projectionValues
        const clocked=p.subagentTiming ?? v?.subagentTiming
        const head=row.meter ?? p.contextTimeline ?? v?.contextTimeline
        const reported= !row.external ? (p.tokenUsage ?? v?.tokenUsage ?? head?.usage) : null
        const official=[reported?.uncachedInputTokens,reported?.cacheReadTokens,reported?.cacheWriteTokens,reported?.outputTokens].map(num)
        const fallback=row.external ? null : billed(head?.cost)
        const sum=b=>b.reduce((a,b)=>a+b,0)
        const fresh=fallback && row.active && official.every(v=>v!==null) && sum(fallback)>sum(official)
        const parts=fallback&&(fresh||official.some(v=>v===null)) ? fallback : official
        const tokens=parts.every(n=>n!==null)?sum(parts):null
        const cost=head?.costRead
        const usd=!row.external && cost?.ready===true ? num(cost.usd) : null
        const opened=clocked?.active?.since, through=clocked?.active?.through
        const measured=clocked && num(clocked.settledMs)!==null ? clocked.settledMs+(num(opened)!==null?Math.max(0,(row.active?at:through??opened)-opened):0) : null
        const elapsed=measured ?? num(head?.timing?.wallMs) ?? (row.created>0 && row.chat.settled?.time>=row.created ? row.chat.settled.time-row.created : null)
        const last=Math.max(num(through)||0, num(entry.updatedAt)||0, num(row.detail?.lastReply?.time)||0)
        const threshold=Number(settings?.stallMinutes)||5
        const slow=!!(row.depth && row.active && last && at-last>threshold*60000)
        return {parts,tokens,usd,elapsed,slow,last,threshold,steps:num(head?.steps)}
      }
      function totals(rows,key) {
        const values=rows.map(n=>n.usage[key]).filter(v=>num(v)!==null)
        return {value:values.length ? values.reduce((a,b)=>a+b,0):null, coverage:values.length, n:rows.length}
      }
      function verify(row,chat){
        if(!row.depth || row.external || !chat.brief || !chat.report)return null
        const source=chat.brief.split("Your final answer is delivered automatically")[0]
        const checked=returnCheck(source,chat.report)
        const partial=!!chat.sent.at(-1)?.clipped || !!chat.last?.clipped
        return { ...checked,partial, alert:checked.exact.length>0||checked.check.length>0 }
      }
      function flag(row){
        if(row.usage.slow)return "久无更新"
        if(row.active)return "● 运行中"
        if(row.failed)return "异常收尾"
        if(row.ask)return "需判断"
        if(row.hint)return "待核对"
        return !row.depth?"主控":row.chat.settled?"已回执":row.chat.last?"有消息":row.chat.reply?"有回复":"未见回执"
      }
      const nameOf = n => n.external ? "外部执行" : n.route.split(" / ").at(-1)
      function reportCard(row,chat){
        const check=verify(row,chat)
        if(!check)return null
        if(!check.alert && !check.marked)return null
        return h("div",{className:"pfaudit "+(check.alert?"warn":"dim")},
          check.partial?"预览有截断，请读取双方原文后再核对。 ":"",
          check.exact.length ? "未匹配原样项："+check.exact.map(p=>clip(p.value,90)).join("、")+"。 ":"",
          check.check.length ? "回报未复述数值："+check.check.join("、")+"。 ":"",
          check.alert ? "缺少原串不一定是错误，请核对证据。" : "已核对显式原样项；仍需人工确认业务要求。")
      }
      const style = [
        surfaceCss,
        ".pfleet{--pf-wire:color-mix(in srgb,var(--pf-sub) 61%,var(--pf-bg));--pf-tone:var(--pf-accent);container-type:inline-size;isolation:isolate;height:100%;width:100%;min-height:0;min-width:0;overflow:auto;flex:1;line-height:1.55;font-size:13px;overflow-wrap:anywhere;scrollbar-gutter:stable}",
        ".pfleet .pfwrap{max-width:1380px;margin:auto;padding:18px 22px 64px}.pfleet .row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.pfleet .grow{flex:1;min-width:0}.pfleet h2{font:650 18px/1.4 var(--pf-display);margin:0;letter-spacing:.02em}.pfleet .pfwrap>.row:first-child h2{padding-left:10px;border-left:4px solid var(--pf-accent)}",
        ".pfleet .dim,.pfleet time{font-size:12px;color:var(--pf-quiet)}.pfleet time{font-family:var(--pf-mono)}.pfleet .note{margin-top:8px}.pfleet .warn{color:var(--pf-err)}.pfleet .run{color:var(--pf-accent);font-weight:600}",
        ".pfleet .stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));background:var(--pf-back);border:1px solid var(--pf-line);border-radius:3px;box-shadow:var(--pf-shadow);margin:14px 0 12px;padding:11px 0}.pfleet .stat{display:flex;flex-direction:column;gap:2px;min-width:0;padding:0 16px;border-left:1px solid var(--pf-line)}.pfleet .stat:first-child{border-left:0}.pfleet .stat b{font:600 21px/1.25 var(--pf-display);letter-spacing:.01em}.pfleet .stat:nth-child(3) b{color:var(--pf-accent)}.pfleet .stat span{font-size:12px;color:var(--pf-quiet)}",
        ".pfleet .filters{margin:13px 0;gap:5px}.pfleet .filters button,.pfleet .pfnav button,.pfleet .toolbar button,.pfleet .pftrail button{font-size:12px;line-height:19px;padding:4px 10px}.pfleet .filters input{width:205px;margin-left:auto;border-radius:2px;padding-block:5px;font-size:12px}",
        ".pfleet .pfmap{border-radius:3px;border:1px solid var(--pf-line);background:var(--pf-panel);overflow:hidden}.pfleet .pfnav{padding:8px;gap:4px}.pfleet .pfnav .dim{padding-left:8px}.pfleet .pfnav button[aria-pressed=true]{background:var(--pf-key);color:var(--pf-on);border-color:transparent;box-shadow:var(--pf-relief)}",
        ".pfleet .pfwindow{overflow:auto;overscroll-behavior-x:contain;max-height:max(418px,67vh);border-top:1px solid var(--pf-line);background-color:var(--pf-bg);--pf-grid:color-mix(in srgb,var(--pf-quiet) 8%,transparent);background-image:linear-gradient(var(--pf-grid) 1px,transparent 1px),linear-gradient(90deg,var(--pf-grid) 1px,transparent 1px);background-size:20px 20px;cursor:grab;user-select:none;touch-action:pan-x pan-y}.pfleet .pfwindow:active{cursor:grabbing}",
        ".pfleet .pfcanvas{position:relative}.pfleet .pfcanvas svg{position:absolute;display:block;pointer-events:none;max-width:none}.pfleet .pflevel{position:absolute;top:10px;font:550 12px/1.5 var(--pf-mono);color:var(--pf-quiet);display:flex;align-items:center;gap:9px}.pfleet .pflevel:after{content:\"\";flex:1;height:1px;background:var(--pf-line)}",
        ".pfleet .expert{--pf-tone:var(--pf-accent)}.pfleet .worker{--pf-tone:var(--pf-other)}.pfleet .lead{--pf-tone:var(--pf-fg)}.pfleet .neutral{--pf-tone:var(--pf-quiet)}",
        ".pfleet .pfnode{position:absolute;background:var(--pf-tile);border:1px solid color-mix(in srgb,var(--pf-tone) 25%,var(--pf-line));border-top:3px solid var(--pf-tone);border-radius:3px;box-shadow:var(--pf-shadow)}.pfleet .pfnode.hot{outline:2px solid var(--pf-accent);outline-offset:2px}",
        ".pfleet .pfnode button.pftile{display:flex;flex-direction:column;align-items:stretch;justify-content:space-between;width:100%;height:100%;margin:0;padding:9px 12px 8px;border:none;text-align:left;line-height:1.4;white-space:normal;font-weight:400;color:inherit;background:transparent;box-shadow:none}.pfleet .pfnode button.pftile:enabled:hover{background:color-mix(in srgb,var(--pf-tone) 4%,transparent)}",
        ".pfleet .pfnode button.pftwist{position:absolute;padding:0;right:-11px;top:calc(50% - 11px);width:22px;height:22px;line-height:18px;text-align:center;background:var(--pf-up);border-radius:1px;color:var(--pf-tone);border-color:var(--pf-tone);font:600 12px/18px var(--pf-mono);box-shadow:var(--pf-shadow)}",
        ".pfleet .pfline{display:flex;align-items:center;gap:6px}.pfleet .pill{display:inline-flex;padding:2px 6px;border-radius:1px;background:color-mix(in srgb,var(--pf-tone) 10%,transparent);color:var(--pf-tone);font-size:11px;font-weight:600;white-space:nowrap}.pfleet .pfline strong{flex:1;min-width:0;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pfleet .pfline>span:last-child{white-space:nowrap;font-size:11px}",
        ".pfleet .pftask{height:40px;line-height:1.42;font-size:14px;font-weight:600;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.pfleet .pfmodel{color:var(--pf-quiet);font-size:12px;white-space:nowrap}.pfleet .pfroute{display:flex;align-items:center;gap:4px}.pfleet .pfroute>span{flex:1;overflow:hidden;text-overflow:ellipsis;min-width:0}.pfleet .pfroute small{font-size:11px;border-left:1px solid var(--pf-line);padding-left:6px}",
        ".pfleet .pfmetrics{display:flex;align-items:baseline;justify-content:space-between;gap:4px;padding-top:6px;border-top:1px solid var(--pf-line);white-space:nowrap;color:var(--pf-sub);font:11px/1.5 var(--pf-mono)}.pfleet .pfmetrics b{font:650 12px/1.35 var(--pf-display);color:var(--pf-tone)}",
        ".pfleet .pfranking{overflow:auto;max-height:61vh;padding:0 9px 9px;border-top:1px solid var(--pf-line)}.pfleet button.pfrank{display:flex;align-items:center;gap:12px 20px;margin-top:7px;text-align:left;flex-wrap:wrap;padding:11px;width:100%;border-left:3px solid var(--pf-tone)}.pfleet .pfranktext{flex:1;min-width:155px}.pfleet .pfranktext b{color:var(--pf-tone)}.pfleet .pfbar{height:5px;margin-top:6px;background:var(--pf-line)}.pfleet .pfbar div{height:100%;background:var(--pf-tone)}.pfleet .pfrank .pfmetrics{min-width:212px;padding:0;border:none}",
        ".pfleet .pfinspect{position:fixed;inset:0;max-height:84vh;margin:auto;overflow:auto;overscroll-behavior:contain;width:min(850px,93vw);padding:0;border-radius:3px;border:1px solid var(--pf-line);border-top:3px solid var(--pf-tone);background:var(--pf-panel);color:var(--pf-fg);font:13px/1.6 var(--pf-font);box-shadow:0 18px 56px #0004}.pfleet .pfinspect::backdrop{background:#0a0d125e;backdrop-filter:blur(3px)}.pfleet .pfpad{padding:18px}.pfleet .pftrail{margin:11px 0;color:var(--pf-quiet)}.pfleet .pftrail button{color:var(--pf-accent);padding:2px 7px}",
        ".pfleet .pfdigits{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));background:var(--pf-line);gap:1px;border:1px solid var(--pf-line);margin:12px 0}.pfleet .pfdigits>div{display:flex;flex-direction:column;padding:8px 11px;background:var(--pf-tile)}.pfleet .pfdigits b{font:600 15px/1.45 var(--pf-display)}",
        ".pfleet .pforder{display:grid;gap:4px;padding:9px 0;margin:5px 0;border-block:1px solid var(--pf-line);color:var(--pf-fg)}.pfleet .pfgradeinfo,.pfleet .pfaudit{margin:10px 0;border-left:3px solid var(--pf-tone);padding:9px 12px;background:color-mix(in srgb,var(--pf-tone) 6%,transparent);display:grid;gap:3px}.pfleet .pfgradeinfo b{color:var(--pf-tone)}.pfleet .pfaudit.warn{border-color:var(--pf-err);background:color-mix(in srgb,var(--pf-err) 7%,transparent)}",
        ".pfleet .toolbar{margin:11px 0}.pfleet .pair{display:grid;grid-template-columns:1fr 1fr;gap:10px}.pfleet .pair>div{padding:11px;border:1px solid var(--pf-line);background:var(--pf-tile);min-width:0}.pfleet pre{font:13px/1.65 var(--pf-font);white-space:pre-wrap;word-break:break-word;user-select:text;margin:6px 0 10px}.pfleet .pair .dim{font-family:var(--pf-mono);margin-top:7px}.pfleet summary{font-weight:550;color:var(--pf-sub)}.pfleet summary::marker{color:var(--pf-accent)}",
        ".pfleet .foot,.pfleet .blank{font-size:12px;color:var(--pf-quiet);line-height:1.7;margin-top:13px}.pfleet .blank{border-left:3px solid var(--pf-line);padding:6px 11px}",
        "@container(max-width:850px){.pfleet .pfwrap{padding:12px 10px 64px}.pfleet .filters input{min-width:110px;flex:1 1 128px;max-width:240px}.pfleet .filters button{font-size:12px;padding:4px 7px}.pfleet .stat{padding:0 9px}.pfleet .stat b{font-size:17px}}",
        "@container(max-width:575px){.pfleet .stats{grid-template-columns:repeat(2,1fr);row-gap:12px}.pfleet .stat:nth-child(3){border-left:none}.pfleet .pfnav .dim{font-size:0;padding:0}.pfleet .filters input{max-width:none}}@media(max-width:680px){.pfleet .pfinspect .pair{grid-template-columns:1fr}.pfleet .pfdigits{grid-template-columns:1fr 1fr}.pfleet .pfpad{padding:12px}}",
      ].join('\n')

      function block(title,body,id) {
        return h('div',{key:id},h('div',{className:'dim'},title),h('pre',null,body || '没有可核对的文本'))
      }
      function Detail({ node, parent, linked, stamp }) {
        const [full,setFull] = R.useState(null)
        const [busy,setBusy] = R.useState(false)
        const ref = R.useRef(null)
        R.useEffect(()=>()=>ref.current?.abort(),[])
        async function expand() {
          ref.current?.abort()
          const c = ref.current = new AbortController()
          setBusy(true)
          const [mine,up] = await Promise.all([
            node.external ? null : readFleet({sessionId:node.id,full:true},c.signal),
            readFleet({sessionId:parent.id,full:true},c.signal),
          ])
          if (c.signal.aborted) return
          setFull({mine,up,stamp,readAt:Date.now()}); setBusy(false)
        }
        const mine = full?.mine || node.detail, up = full?.up || parent.detail
        const chat = exchange(node,mine,up)
        const stamps = (m,i) => (m.time ? clock(m.time)+" · " : "") + "#"+(m.seq ?? i+1) + (m.clipped?" · 已截断":"")
        const incoming = chat.sent.map((m,i)=>block(stamps(m,i), text(m.text),i))
        const outgoing = chat.received.map((m,i)=>block(stamps(m,i)+(m.kind==="settled"?" · 收尾通知":" · 消息"), text(m.text),i))
        const partial = full && (!full.up || (!node.external && !full.mine))
        return h('section',null,
          h('div',{className:'row toolbar'},h('span',{className:'dim grow'},
            full ? partial ? '部分原文未能读取，保留可用预览。' : '按需读取的记录 · '+clock(full.readAt)+(full.stamp !== stamp?' · 列表已刷新，可重新核对':'')
              : (mine?.truncated || up?.truncated) ? '来源预览有截断，请读取原文核对。' : '以下是接口返回的预览，不包含模型内部推理。'),
            linked && h('button',{type:'button',onClick:expand,disabled:busy},busy?'读取中…':full?'重新读取':'读取双方原文')),
          reportCard(node,chat),
          h('div',{className:'pair'},
            h('div',null,h('strong',null,parent.name+' → '+node.name),
              incoming.length ? incoming : block('初始任务',chat.brief || (node.external?'外部执行不提供本地派单记录。':'未读到上级的消息，请对照任务简报。'),0)),
            h('div',null,h('strong',null,node.name+' → '+parent.name),
              outgoing.length ? outgoing : block('上级记录','未见回执。可能仍在运行、通知未送达，或记录不可见。',0))),
          chat.reply && h('details',{className:'note'},h('summary',null,'对照：子级最后一条文本回复（不代表上级已收到）'),h('pre',null,chat.reply)),
          h('div',{className:'dim note'},'会话 ID · '+node.id))
      }
  
      // Place the card at the midpoint of its visible children. Every leaf owns one lane.
      const W=232, H=148, DX=284, DY=164, TOP=38, X=14
      function layout(model,collapsed) {
        let lane=0, depth=0
        const boxes=[], wires=[]
        function visit(n){
          depth=Math.max(depth,n.depth)
          const all=n.kids.filter(k=>model.show.has(k.id))
          const kids=collapsed.has(n.id)?[]:all.map(k=>visit(model.rows.get(k.id)))
          const y=kids.length?(kids[0].y+kids[kids.length-1].y)/2:TOP+lane++*DY
          const box={n,x:X+n.depth*DX,y,count:all.length}
          boxes.push(box)
          for(const child of kids)wires.push({parent:box,child})
          return box
        }
        visit(model.rows.get(model.root.id))
        return {boxes,wires,width:2*X+depth*DX+W,height:TOP+DY*lane,depth}
      }
      function trail(n,model){
        const path=[]
        for(let a=n;a;a=model.rows.get(a.parentId))path.unshift(a)
        return path
      }
      function metrics(n){
        const m=n.usage
        return h("div",{className:"pfmetrics"}, h("b",null,short(m.tokens)+" Tok"),h("span",null,price(m.usd)),h("span",null,duration(m.elapsed)))
      }
      function Inspector({model,node:n,close,jump}){
        const ref=R.useRef(null)
        R.useEffect(()=>{const d=ref.current;if(d && !d.open)d.showModal();return()=>{if(d?.open)d.close()}},[])
        const m=n.usage,parent=model.rows.get(n.parentId)
        const kv=(k,v)=>h("div",{key:k},h("span",{className:"dim"},k),h("b",null,v))
        const path=trail(n,model)
        return h("dialog",{ref,className:"pfinspect "+n.color,onCancel:close,"aria-label":n.name+" 任务详情",onClick:e=>{if(e.target===ref.current)close()}},h("div",{className:"pfpad"},
          h("div",{className:"row"},h("span",{className:"pill"},n.tier),h("h2",null,n.name),h("span",{className:"grow"}),h("button",{onClick:close,type:"button"},"关闭")),
          h("div",{className:"row pftrail"},path.map((a,i)=>h(R.Fragment,{key:a.id},i>0&&h("span",null,"→"),h("button",{onClick:()=>jump(a.id),type:"button"},a.name)))),
          h("strong",null,n.label||"未记录任务简报"),h("div",{className:"dim"},n.route+" · "+n.status),
          decisionCard(n),
          h("div",{className:"pfdigits"}, kv("本节点 Token",fmt(m.tokens)),kv("预估费用",price(m.usd)),kv("会话用时",duration(m.elapsed)),kv("请求步数",fmt(m.steps)),
            kv("未缓存输入",fmt(m.parts[0])),kv("缓存读取",fmt(m.parts[1])),kv("缓存写入",fmt(m.parts[2])),kv("输出",fmt(m.parts[3]))),
          m.slow && h("div",{className:"pfaudit warn"},"超过 "+m.threshold+" 分钟未观察到新的记录。流式回复、等待审批或长工具也可能出现这种情况；请确认后再决定是否中断。"),
          n.hint && !m.slow && !n.ask && h("div",{className:"pfaudit warn"},"回报含异常信息或待复核的约束。回执不等于验收通过。"),
          parent ? h(Detail,{key:n.id,node:n,parent,linked:model.linked,stamp:model.stamp}) : h("div",null,h("div",{className:"dim"},"当前会话 · 首条任务预览"),h("pre",null,clip(n.chat.brief||n.label,1200))),
          n.kids.length>0 && h("div",{className:"row toolbar"},"直属下级", n.kids.map(k=>h("button",{key:k.id,type:"button",onClick:()=>jump(k.id)},model.rows.get(k.id).name)))
        ))
      }
      function MapView({model,filtered}) {
        const [collapsed,fold]=R.useState(new Set()), [zoom,scale]=R.useState(1)
        const [selected,pick]=R.useState(null), [hover,focus]=R.useState(null), [table,mode]=R.useState(false)
        const ref=R.useRef(null), [width,size]=R.useState(820), drag=R.useRef(null)
        const id=R.useId().replace(/[^a-zA-Z0-9_-]/g,"")
        R.useEffect(()=>{
          const el=ref.current
          if(!el)return
          size(el.clientWidth)
          if(typeof ResizeObserver!=="function")return
          const observer=new ResizeObserver(()=>size(el.clientWidth));observer.observe(el)
          return ()=>observer.disconnect()
        },[table])
        const toggle=k=>{const s=new Set(collapsed);if(s.has(k))s.delete(k);else s.add(k);fold(s)}
        const map=layout(model,filtered?new Set():collapsed)
        const rate=Math.max(.46,Math.min(1.8,Math.max(.78,Math.min(1.05,(width-2)/map.width))*zoom))
        const chosen=model.rows.get(selected)
        const hot=new Set(trail(chosen||model.rows.get(hover),model).map(n=>n.id))
        const path=(p,c)=>{const x=p.x+W,y=p.y+H/2,x2=c.x-4,y2=c.y+H/2,mid=Math.round((x+x2)/2);return y===y2?`M${x} ${y}H${x2}`:`M${x} ${y}H${mid}V${y2}H${x2}`}
        const btn=(title,onClick,extra)=>h("button",{type:"button",onClick,...extra},title)
        function tile({n,x,y,count}){
          const isHot=hot.has(n.id), compactStatus=flag(n)
          const title=n.name+" · "+n.label+(n.grade?"\n"+n.grade.level+" · "+clip(n.grade.why,100):"")+"\n"+n.route+"\n"+fmt(n.usage.tokens)+" Token · "+price(n.usage.usd)+" · "+duration(n.usage.elapsed)
          return h("div",{key:n.id,className:"pfnode "+n.color+(isHot?" hot":""),style:{left:x,top:y,width:W,height:H},
            onMouseEnter:()=>focus(n.id),onMouseLeave:()=>focus(null)},
            h("button",{type:"button",className:"pftile",onClick:()=>pick(n.id),title,"aria-label":title,onFocus:()=>focus(n.id),onBlur:()=>focus(null)},
              h("div",{className:"pfline"},h("span",{className:"pill"},n.tier),h("strong",null,n.name),h("span",{className:n.hint?"warn":n.active?"run":"dim"},compactStatus)),
              h("div",{className:"pftask"},n.grade?.goal||n.label||"未记录简报"),
              h("div",{className:"pfmodel pfroute"},h("span",null,nameOf(n)),n.grade&&h("small",null,n.grade.steps?.length?(n.grade.kind||'工单')+' · '+n.grade.steps.length+'步':n.grade.level)),metrics(n)),
            !!count&&!filtered&&btn(collapsed.has(n.id)?"+"+count:"−",()=>toggle(n.id),{className:"pftwist",title:collapsed.has(n.id)?"展开下级":"收起下级","aria-expanded":!collapsed.has(n.id),"aria-label":n.name+" 下级 "+count}))
        }
        const listing=[...model.rows.values()].filter(n=>model.show.has(n.id)).sort((a,b)=>(b.usage.tokens??-1)-(a.usage.tokens??-1))
        const peak=Math.max(1,...listing.map(n=>n.usage.tokens||0))
        const ranking=h("div",{className:"pfranking"},listing.map(n=>h("button",{type:"button",key:n.id,className:"pfrank "+n.color,onClick:()=>pick(n.id)},
          h("div",{className:"pfranktext"},h("b",null,n.name),h("span",{className:"dim"},(n.grade?" · "+n.grade.level:"")+" · "+clip(n.grade?.goal||n.label,58)),
            h("div",{className:"pfbar"},h("div",{style:{width:((n.usage.tokens||0)/peak*100)+"%"}}))),metrics(n))))
        const svg=h("svg",{width:map.width,height:map.height,viewBox:`0 0 ${map.width} ${map.height}`,"aria-hidden":true},
          h("defs",null,["base","hot"].map(key=>h("marker",{key,id:id+key,viewBox:"0 0 10 10",refX:9,refY:5,markerWidth:5,markerHeight:5,orient:"auto-start-reverse"},
            h("path",{d:"M 0 0 L 10 5 L 0 10 z",fill:key==="hot"?"var(--pf-accent)":"var(--pf-wire)"})))),
          [...map.wires].sort((a,b)=>Number(hot.has(a.child.n.id))-Number(hot.has(b.child.n.id))).map(({parent,child})=>{const lit=hot.has(child.n.id);return h("path",{key:child.n.id,d:path(parent,child),fill:"none",
            markerEnd:`url(#${id}${lit?"hot":"base"})`,stroke:lit?"var(--pf-accent)":"var(--pf-wire)",strokeWidth:lit?2.6:1.6,strokeDasharray:child.n.external?"4 4":undefined})}))
        const diagram=h("div",{className:"pfwindow",ref,
          onPointerDown:e=>{if(e.button!==0||e.pointerType!=="mouse"||e.target.closest("button"))return; const el=e.currentTarget;el.setPointerCapture(e.pointerId);drag.current=[e.clientX+el.scrollLeft,e.clientY+el.scrollTop]},
          onPointerUp:()=>drag.current=null,onLostPointerCapture:()=>drag.current=null,
          onPointerMove:e=>{if(drag.current){e.currentTarget.scrollLeft=drag.current[0]-e.clientX;e.currentTarget.scrollTop=drag.current[1]-e.clientY}}},
          h("div",{style:{width:Math.ceil(map.width*rate),height:Math.ceil(map.height*rate),margin:"0 auto",overflow:"hidden"}},
            h("div",{className:"pfcanvas",style:{width:map.width,height:map.height,transform:`scale(${rate})`,transformOrigin:"0 0"}},
              svg,Array.from({length:map.depth+1},(_,i)=>h("div",{key:i,className:"pflevel",style:{left:X+i*DX,width:W}},i?`L${i} · ${i===1?"直属智能体":"下级智能体"}`:"L0 · 任务起点")),map.boxes.map(tile))))
        return h("div",{className:"pfmap"},
          h("div",{className:"row pfnav"},btn("连线图",()=>mode(false),{"aria-pressed":!table}),btn("消耗排行",()=>mode(true),{"aria-pressed":table}),
            h("span",{className:"dim grow"},table?"按本节点 Token 降序":"点击节点查看派单和回报"),
            !table&&btn("−",()=>scale(Math.max(.5,zoom-.15)),{"aria-label":"缩小"}),
            !table&&btn(Math.round(rate*100)+"%",()=>{scale(1);fold(new Set());ref.current?.scrollTo(0,0)},{title:"恢复视图并展开所有节点"}),
            !table&&btn("+",()=>scale(Math.min(2.4,zoom+.15)),{"aria-label":"放大"})),
          table?ranking:diagram,chosen&&h(Inspector,{model,node:chosen,close:()=>pick(null),jump:pick}))
      }
      function present(data,state,statuses,settings,filter,query) {
        const rows = new Map(), show = new Set(), q = query.trim().toLowerCase()
        for (const n of data.nodes) {
          const parent = rows.get(n.parentId)
          const row = describe(n,parent,state,statuses,settings)
          row.usage=usage(row,state,data.stamp,settings)
          row.audit=verify(row,row.chat)
          row.hint=!!(row.hint || row.usage.slow || row.audit?.alert)
          rows.set(n.id,row)
          const match = !q || [row.name,row.label,row.route,row.chat.brief,row.chat.report,row.chat.reply,row.grade?.goal||"",row.grade?.why||"",row.grade?.level||"",row.grade?.kind||"",row.grade?.steps?.map(s=>s[1]).join(' ')||''].some(s=>s.toLowerCase().includes(q))
          if (!parent || (match && (filter==='全部' || row.tier===filter || (filter==='超时' && row.usage.slow) || (filter==='运行中' && row.active) || (filter==='待核对' && row.hint)))) {
            for (let p=row; p && !show.has(p.id); p=rows.get(p.parentId)) show.add(p.id)
          }
        }
        return { ...data, rows, show }
      }
  
      function apply(ctx) {
        const form = ctx.configForms.get(ID)
        const subscribe = fn=>form.subscribe(fn)
        const readSettings = ()=>form.getSnapshot()
        const empty = new Map()
        function Fleet({sessionId:id,useSessions,useSessionStatus}) {
          const config = R.useSyncExternalStore(subscribe,readSettings)
          const settings = config.status === 'ready' ? config.value : null
          const state = useSessions(s=>s)
          const statuses = useSessionStatus ? useSessionStatus(s=>s) : empty
          const [data,set] = R.useState(null)
          const [issue,error] = R.useState(false)
          const [busy,wait] = R.useState(true)
          const [rev,refresh] = R.useReducer(n=>n+1,0)
          const [filter,choose] = R.useState('全部'), [query,search] = R.useState('')
          R.useEffect(()=>{
            const c = new AbortController()
            wait(true); error(false)
            load(ctx.sessions,id,c.signal).then(result=>{
              if (!c.signal.aborted) set(result)
            }).catch(()=>{ if (!c.signal.aborted) error(true) })
              .finally(()=>{ if (!c.signal.aborted) wait(false) })
            return ()=>c.abort()
          },[id,rev])
          const model = R.useMemo(()=>data && present(data,state,statuses,settings,filter,query),
            [data,state,statuses,settings,filter,query])
          const all = model ? Array.from(model.rows.values()) : []
          const agents = all.slice(1), active = all.some(n=>n.active)
          const running = all.filter(n=>n.active).map(n=>n.id).join(",")
          const was = R.useRef("")
          R.useEffect(()=>{
            if (busy || !data) return
            const changed = was.current && was.current !== running
            was.current = running
            if (!changed && !active) return
            let timer
            const tick = ()=>{
              if (document.hidden) timer = setTimeout(tick,8000)
              else refresh()
            }
            timer = setTimeout(tick,changed?900:8000)
            return ()=>clearTimeout(timer)
          },[busy,data,running,active])
          const count = fn=>agents.filter(fn).length
          const ts=totals(all,"tokens"), cs=totals(all,"usd")
          const stat = (value,label,tip)=>h("div",{className:"stat",title:tip},h("b",null,value),h("span",null,label))
          const child = summary(state,id).origin === 'subagent'
          const enabled = list(settings?.enabledSessions).includes(id)
          const mode = !settings ? '分组设置不可用' : child ? '以当前子会话为起点' : enabled ? '已勾选双池 · '+(automatic(settings) ? planOf(settings).path : (modes[settings.mode || 'auto'] || '档位未知')) : '当前未勾选双池'
          return h('div',{className:'pfleet'},h('style',null,style),h('div',{className:'pfwrap'},
            h('div',{className:'row'},h('h2',null,TITLE),h('span',{className:'dim'},mode+(enabled&&activePlan(settings)?' · 当前'+planOf(settings).label:'')),
              h('span',{className:'grow'}),data && h('time',null,clock(data.stamp)),
              h('button',{type:'button',disabled:busy,onClick:()=>refresh()},busy?'读取中…':'刷新')),
            issue && h('div',{role:'alert',className:'warn'},'本次读取失败。请检查 DSH 连接后刷新。'),
            model && h(R.Fragment,null,
              h('div',{className:'stats'},stat(count(n=>n.depth===1)+' + '+count(n=>n.depth>1),'直属 + 间接下级'),
                stat(count(n=>n.chat.settled)+' / '+agents.length,'回执 · '+count(n=>n.active)+' 运行中'),
                stat(short(ts.value),'Token · '+ts.coverage+'/'+ts.n+' 节点',fmt(ts.value)+' Token，含主会话'),
                stat(price(cs.value),'估价 · '+cs.coverage+'/'+cs.n+' 节点','仅统计有完整价格的节点，不代表账单')),
              count(n=>n.usage.slow)>0 && h('div',{className:'pfaudit warn',role:'status'},'有 '+count(n=>n.usage.slow)+' 个运行节点超过预警时间未见更新。请检查审批、流式响应或工具进度。'),
              !model.linked && h('div',{className:'note warn'},'未连接 dsh-context 编队接口，当前仅显示 DSH 原生目录。请确认插件已启用。'),
              !!(model.missing || model.unavailable) && h('div',{className:'note warn'},'部分分支或记录暂不可读，计数仅包括可见信息。'),
              model.limited && h('div',{className:'note warn'},'已达到展示上限（64 名下级、6 层），仅显示部分分支。'),
              agents.length>0 && h('div',{className:'row filters'},
                ['全部','高级池','执行池',...(count(n=>n.external)?['外部']:[]),'运行中','待核对'].map(label=>h('button',{key:label,type:'button','aria-pressed':label===filter,
                  onClick:()=>choose(label)}, label+(['高级池','执行池'].includes(label)?' '+count(n=>n.tier===label):label==='待核对'?' '+count(n=>n.hint):''))),
                h('input',{type:'search',value:query,onChange:e=>search(e.target.value),placeholder:'搜索智能体、任务或回报','aria-label':'搜索智能体、任务或回报'})),
              h(MapView,{model,filtered:filter!=='全部'||!!query.trim()}),
              agents.length===0 ? h('div',{className:'blank'},model.unavailable?'暂无可用的委派目录。':'未发现下级智能体。主会话自行完成任务时不会产生分支。')
                : model.show.size===1 && h('div',{className:'blank'},'没有符合筛选条件的下级。'),
              h('div',{className:'foot'},
                (model.linked?'数据：DSH + dsh-context':'数据：DSH') + (active?' · 运行时约每 8 秒刷新':' · 可手动刷新') + '。实线为本地，虚线为外部。按最近请求映射当前分组。总计含主会话，不重复计子树。未上报不当作零，美元估价不等于实付。',
                h('details',{className:'note'},h('summary',null,'双池交接约定'),
                  '开启双池时，派单写清目标、必要上下文、边界及验收标准；回报保留关键数值、证据、未完成项与不确定性。回执不等于验收通过；异常词和数值提示可能误报。可在双池智能协作中管理显式约束校验、超时预警和同池备用模型。')))))
        }
        function Tab(props) {
          return valid(props.sessionId) ? h(Fleet,{key:props.sessionId,sessionId:props.sessionId,useSessions:props.useSessions,useSessionStatus:props.useSessionStatus}) : h('div',null,'请先选择会话。')
        }
        ctx.slots.inject('conversation.view',()=>ctx.slots.register({
          name:'conversation.view',id:ID,order:31,label:()=>TITLE,
        },Tab))
      }
      return { apply }
    })()
    const SLOT = 'plugins.bundle.config'
    const key = r => JSON.stringify([r.provider, r.model])
    const clean = r => ({ provider: r.provider, model: r.model })
    const blank = { low: [], high: [] }
    const styles = [
      surfaceCss,
      trackCss,
      ".pf-main{height:100%;width:100%;min-height:0;overflow:auto;padding:clamp(18px,4vh,44px) clamp(16px,4vw,52px);background:var(--pf-bg);font-size:13px}",
      ".pf-main .pf-inner{max-width:996px;margin:0 auto}.pf-main header{display:flex;align-items:center;gap:12px;margin:0 0 9px;padding-bottom:14px;border-bottom:1px solid var(--pf-line)}.pf-main header svg{color:var(--pf-accent)}",
      ".pf-main h1{font:700 22px/1.35 var(--pf-display);flex:1;margin:0;letter-spacing:.02em}.pf-main header button{color:var(--pf-sub)}",
      ".pf-dsh{counter-reset:pf-sec;container-type:inline-size;min-width:0;padding:9px 0 26px;font-size:13px;line-height:1.6;overflow-wrap:anywhere}",
      ".pf-dsh h2{display:flex;align-items:center;gap:9px;font:650 15px/1.4 var(--pf-display);letter-spacing:.025em;margin:21px 0 9px;counter-increment:pf-sec}",
      ".pf-dsh h2:before{content:counter(pf-sec,decimal-leading-zero);color:var(--pf-accent);font:600 12px/1 var(--pf-mono);border-left:3px solid var(--pf-accent);padding:3px 0 3px 7px}.pf-dsh h2:after{content:\"\";height:1px;background:var(--pf-line);flex:1}",
      ".pf-dsh .pf-callout{display:flex;align-items:center;flex-wrap:wrap;gap:6px 14px;padding:11px 14px;background:var(--pf-back);border:1px solid var(--pf-line);border-radius:3px;box-shadow:var(--pf-shadow)}",
      ".pf-dsh .pf-callout b{font-weight:650}.pf-dsh .pf-count{margin-left:auto;font-size:12px;color:var(--pf-accent);font-weight:600;white-space:nowrap}",
      ".pf-dsh .pf-box{background:var(--pf-panel);border:1px solid var(--pf-line);border-radius:3px;box-shadow:inset 0 1px var(--pf-top);margin:8px 0 12px}",
      ".pf-dsh .pf-caption{padding:0 14px 11px}.pf-dsh .pf-muted{font-size:12px;color:var(--pf-quiet)}.pf-dsh .pf-note{border-left:3px solid var(--pf-other);padding:7px 11px;margin:7px 0;color:var(--pf-sub);background:color-mix(in srgb,var(--pf-other) 8%,transparent);font-size:12px}",
      ".pf-dsh .pf-row,.pf-dsh .pf-flex{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.pf-dsh .pf-row{padding:10px 14px;justify-content:space-between;border-bottom:1px solid var(--pf-line)}.pf-dsh .pf-row:last-child{border-bottom:none}",
      ".pf-dsh .pf-presets,.pf-dsh .pf-strategies{display:grid;gap:4px;padding:12px;grid-template-columns:repeat(5,minmax(0,1fr))}.pf-dsh .pf-strategies{grid-template-columns:repeat(3,minmax(0,1fr))}",
      ".pf-dsh :is(button.pf-strategy,button.pf-preset){text-align:start;display:flex;flex-direction:column;gap:4px;align-items:stretch;padding:10px 11px;background:var(--pf-tile);line-height:1.4;box-shadow:inset 0 1px var(--pf-top),inset 0 -1px #0001}",
      ".pf-dsh :is(.pf-preset,.pf-strategy) b{display:flex;justify-content:space-between;align-items:center;gap:5px;font:650 14px/1.45 var(--pf-display)}.pf-dsh :is(.pf-preset,.pf-strategy) span{color:var(--pf-quiet);font-size:12px;font-weight:400}",
      ".pf-dsh :is(.pf-strategy,.pf-preset) b:after{content:\"\";display:block;width:7px;height:7px;flex:none;border:1px solid var(--pf-line);background:var(--pf-panel);box-shadow:inset 0 1px 1px #0002}",
      ".pf-dsh :is(button.pf-strategy,button.pf-preset)[aria-pressed=true]{background:linear-gradient(110deg,var(--pf-tint),transparent),var(--pf-bg);border-color:var(--pf-edge);color:var(--pf-accent);box-shadow:inset 0 -2px var(--pf-accent),inset 0 1px 3px #0001}",
      ".pf-dsh :is(.pf-strategy,.pf-preset)[aria-pressed=true] b:after{border-color:var(--pf-accent);background:var(--pf-accent);box-shadow:none}.pf-dsh :is(.pf-preset,.pf-strategy)[aria-pressed=true] span{color:var(--pf-sub)}",
      ".pf-dsh .pf-rules{display:grid;grid-template-columns:repeat(2,1fr);gap:10px;padding:0 14px 11px}.pf-dsh .pf-rules>div{display:flex;flex-direction:column;gap:2px;border-left:2px solid var(--pf-accent);padding:1px 10px;color:var(--pf-sub)}.pf-dsh .pf-rules>div+div{border-color:var(--pf-other)}.pf-dsh .pf-rules b{color:var(--pf-fg);font-weight:600}",
      ".pf-dsh .pf-routebox{border-top:1px solid var(--pf-line);padding:10px 14px}.pf-dsh summary{color:var(--pf-sub);font-weight:550}.pf-dsh summary::marker{color:var(--pf-accent)}",
      ".pf-dsh .pf-routegrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding:10px 0}.pf-dsh .pf-routepick{display:grid;gap:5px;min-width:0}.pf-dsh select{max-width:100%;padding:5px 8px}.pf-dsh option{background:var(--pf-tile);color:var(--pf-fg)}",
      ".pf-dsh button.pf-switch{display:flex;align-items:center;justify-content:space-between;width:100%;gap:20px;border:none;border-bottom:1px solid var(--pf-line);padding:11px 14px;color:inherit;background:transparent;text-align:left;border-radius:0;line-height:1.55}",
      ".pf-dsh button.pf-switch:last-child{border-bottom:0}.pf-dsh button.pf-switch:enabled:hover{background:var(--pf-tint)}.pf-dsh .pf-switch b{font-weight:550}.pf-dsh .pf-switch .pf-muted{display:block;font-weight:400;margin-top:2px}.pf-dsh .pf-switch[aria-checked=true] b{color:var(--pf-fg)}",
      ".pf-dsh .pf-list{max-height:min(440px,52vh);overflow:auto}.pf-dsh .pf-list .pf-row{flex-wrap:nowrap;padding:10px 14px}.pf-dsh .pf-list .pf-row:hover{background:var(--pf-tint)}.pf-dsh .pf-info{min-width:0;flex:1}.pf-dsh .pf-info b{font-weight:600}.pf-dsh .pf-info .pf-muted{font:12px/1.6 var(--pf-mono)}.pf-dsh .pf-flag{margin-left:6px;font-size:11px;padding:1px 5px;border:1px solid var(--pf-line);color:var(--pf-other)}",
      ".pf-dsh .pf-chips{display:inline-flex;gap:2px;padding:2px;border:1px solid var(--pf-line);border-radius:2px;background:var(--pf-bg)}.pf-dsh button.pf-chip{padding:4px 9px;border:0;white-space:nowrap;background:transparent;color:var(--pf-quiet);font-size:12px}.pf-dsh button.pf-chip[aria-pressed=true]{background:var(--pf-tile);color:var(--pf-fg);box-shadow:inset 0 -2px var(--pf-quiet)}",
      ".pf-dsh button.pf-chip.pf-low[aria-pressed=true]{color:var(--pf-other);box-shadow:inset 0 -2px currentColor}.pf-dsh button.pf-chip.pf-high[aria-pressed=true]{color:var(--pf-accent);box-shadow:inset 0 -2px currentColor}",
      ".pf-dsh input[type=search]{flex:1 1 125px}.pf-dsh .pf-flex{justify-content:flex-end}.pf-dsh button.pf-save,.pf-dsh button.pf-save:enabled:hover{color:var(--pf-on);background:linear-gradient(#fff1,transparent),var(--pf-key);box-shadow:var(--pf-relief);border-color:transparent;font-weight:600}.pf-dsh button.pf-save:enabled:active{box-shadow:var(--pf-press)}",
      "@container(max-width:690px){.pf-dsh .pf-presets{grid-template-columns:repeat(3,minmax(0,1fr))}.pf-dsh :is(.pf-presets,.pf-strategies){padding:9px}.pf-dsh .pf-rules{font-size:12px}}",
      "@container(max-width:507px){.pf-dsh .pf-list .pf-row{flex-wrap:wrap}.pf-dsh .pf-info{flex-basis:100%}.pf-dsh .pf-strategies,.pf-dsh .pf-rules,.pf-dsh .pf-routegrid{grid-template-columns:1fr}.pf-dsh button.pf-strategy{flex-direction:row;align-items:center;padding:9px;gap:13px}.pf-dsh .pf-strategy b{min-width:84px}.pf-dsh .pf-presets{grid-template-columns:repeat(2,minmax(0,1fr))}.pf-dsh .pf-callout .pf-muted{order:3;flex-basis:100%}}",
    ].join('\n')
    function useForm(form) {
      const subscribe = R.useCallback(fn => form.subscribe(fn), [form])
      return R.useSyncExternalStore(subscribe, () => form.getSnapshot())
    }
    function button(text, onClick, props = {}) {
      return h('button', { type: 'button', onClick, ...props }, text)
    }
    function inventory(groups, allowed, selected) {
      const items = new Map()
      for (const group of groups) for (const model of group.models) {
        const r = { provider: group.id, model: model.id }
        items.set(key(r), { ...r, available: true, label: model.name, source: group.name })
      }
      for (const r of [...allowed, ...selected.low, ...selected.high]) {
        if (!items.has(key(r))) items.set(key(r), clean(r))
      }
      return [...items.values()]
    }

    const modes = [
      ['auto', '自动', '按任务选池'],
      ['self', '0', '主会话自做'],
      ['low', '1', '主 → 执行池'],
      ['high', '2', '主 → 高级池'],
      ['chain', '3', '主 → 高级 → 执行'],
    ]
    const descriptions = {
      auto: '主 Agent 可自行完成、直派任一池或让高级池再派执行池。只有主 Agent 可调用外部 Codex。',
      self: '禁止委派，包括外部 Codex。与关闭会话开关不同：关闭会恢复原生行为。',
      low: '主 Agent 只能直派执行池。执行池不能继续委派，也不能调外部 Codex。',
      high: '主 Agent 只能直派高级池。高级池自行完成，不再委派。外部 Codex 不可用。',
      chain: '主 Agent 只能派给高级池，高级池可继续派给执行池。外部 Codex 不可用。原生最大递归深度需至少为 2。',
    }

    const option = 'conversation.input.model.options'
    const list = s => s.value?.enabledSessions ?? []
    const writable = s => s.status === 'ready' && s.writable
    function PoolIcon({ size = 18, active = false }) {
      return h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.7,strokeLinecap:'square',strokeLinejoin:'miter','aria-hidden':true},
        h('path',{d:'M12 8V12M5.5 15V12H18.5V15'}),
        h('rect',{x:9,y:2,width:6,height:6,fill:active?'currentColor':'none'}),
        h('rect',{x:2.5,y:15,width:6,height:6}), h('rect',{x:15.5,y:15,width:6,height:6}))
    }
    const switchCss = [
      surfaceCss,
      trackCss,
      "button.pf-option{display:flex;align-items:center;gap:9px;flex:none;width:100%;min-height:39px;padding:6px 11px;line-height:20px;border:0;border-radius:2px;background:transparent;cursor:pointer;font-size:13px;text-align:start;font-weight:500}",
      "button.pf-option:hover:enabled,button.pf-option:focus-visible{background:var(--pf-tint)}",
      ".pf-option .pf-caption{min-width:0;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
      ".pf-option .pf-hint{color:var(--pf-quiet);font-size:12px;white-space:nowrap}.pf-option[aria-checked=true] .pf-hint{color:var(--pf-accent);font-weight:600}",
      ".pf-option .pf-glyph{display:flex;flex:none;color:var(--pf-quiet)}.pf-option[aria-checked=true] .pf-glyph{color:var(--pf-accent)}",
      ".pf-menu-head{position:relative;display:block;width:100%;min-width:0;box-sizing:border-box}",
      ".pf-menu-head button.pf-option{width:100%;min-width:0}",
      ".pf-menu-head .pf-menu-mode{position:absolute;top:50%;right:135px;transform:translateY(-50%);z-index:2;display:inline-flex;align-items:center;gap:4px;min-height:27px;padding:3px 8px;border:1px solid var(--pf-line);border-radius:2px;background:var(--pf-tile);color:var(--pf-sub);font:500 12px/1.45 var(--pf-font);white-space:nowrap;cursor:pointer;box-shadow:var(--pf-relief);transition:color 100ms,background-color 100ms,border-color 100ms,box-shadow 100ms}",
      ".pf-menu-head .pf-menu-mode:hover:enabled{background:var(--pf-up);border-color:var(--pf-edge)}",
      ".pf-menu-head .pf-mode-slot{flex:0 0 88px;width:88px;height:1px}",
      ".pf-menu-head .pf-option .pf-hint{flex:none;width:70px;text-align:right}",
      ".pf-menu-head .pf-menu-mode:active:enabled{box-shadow:var(--pf-press)}",
      ".pf-menu-head .pf-menu-mode[aria-expanded=true]{background:var(--pf-tint);border-color:var(--pf-edge)}",
      ".pf-menu-head .pf-menu-mode:disabled{opacity:.5;cursor:default}",
      ".pf-menu-head .pf-menu-mode:focus-visible{outline:2px solid var(--pf-accent);outline-offset:1px;z-index:1}",
      ".pf-menu-mode-label{color:var(--pf-quiet);font-size:11px}",
      ".pf-menu-mode-value{color:var(--pf-accent);font-weight:650}",
      ".pf-menu-chevron{width:6px;height:6px;flex:none;margin:0 2px 0 1px;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(-45deg);transition:transform 120ms}",
      ".pf-menu-mode[aria-expanded=true] .pf-menu-chevron{transform:rotate(45deg)}",
      ".pf-menu-prefs{display:flex;align-items:center;gap:4px;width:100%;margin-top:2px;padding:5px 11px 7px;border-top:1px solid var(--pf-line);background:transparent}",
      ".pf-menu-prefs button.pf-pref{flex:1;min-width:0;min-height:27px;padding:3px 5px;border:1px solid var(--pf-line);border-radius:2px;background:var(--pf-tile);color:var(--pf-sub);font:500 12px/1.45 var(--pf-font);white-space:nowrap;cursor:pointer;box-shadow:var(--pf-relief);transition:color 100ms,background-color 100ms,border-color 100ms,box-shadow 100ms}",
      ".pf-menu-prefs button.pf-pref:hover:enabled{background:var(--pf-up);border-color:var(--pf-edge)}",
      ".pf-menu-prefs button.pf-pref:active:enabled{box-shadow:var(--pf-press)}",
      ".pf-menu-prefs button.pf-pref[aria-pressed=true]{background:var(--pf-tint);border-color:var(--pf-edge);color:var(--pf-accent);font-weight:650;box-shadow:inset 0 -2px var(--pf-accent)}",
      ".pf-menu-prefs button.pf-pref:disabled{opacity:.5;cursor:default}",
      ".pf-menu-prefs button.pf-pref:focus-visible{outline:2px solid var(--pf-accent);outline-offset:1px;z-index:1}",
      "@media(prefers-reduced-motion:reduce){.pf-menu-head .pf-menu-mode,.pf-menu-mode .pf-menu-chevron,.pf-menu-prefs button.pf-pref{transition:none}}",
    ].join('\n')
    function apply(ctx) {
      const form = ctx.configForms.get(ID)
      const models = ctx.configForms.get('subagent-model-selection-settings')
      const limits = ctx.configForms.get('subagent')

      // Use the menu's addressed Session, not whichever tab is focused when a write finishes.
      function SessionSwitch({ sessionId, useSession, useSessions, locked, reportFailure }) {
        const child = useSession(snapshot => snapshot.subagent !== null)
        const listedChild = useSessions(state => state.byId[sessionId]?.origin === 'subagent')
        const settings = useForm(form)
        const [pending, saving] = R.useState(false)
        const [prefPending, savingPreference] = R.useState(false)
        const [openModes, setOpenModes] = R.useState(false)
        if (child || listedChild) return null
        const usable = typeof sessionId === 'string' && sessionId.trim().length > 0
        const checked = usable && list(settings).includes(sessionId)
        const busy = pending || prefPending
        const disabled = locked || busy || !usable || !writable(settings)
        const plan = planOf(settings.value)
        async function toggleSession() {
          if (disabled) return
          setOpenModes(false)
          saving(true)
          try {
            const latest = form.getSnapshot()
            if (!writable(latest)) throw Error('readonly')
            const next = new Set(list(latest))
            if (next.has(sessionId) !== checked) return // Another editor already did this.
            if (checked) next.delete(sessionId)
            else next.add(sessionId)
            const change = { op: 'set', path: ['enabledSessions'], value: [...next] }
            if (!await form.mutate([change], latest.revision)) throw Error('write')
          } catch { reportFailure('双池智能协作：未能保存会话开关，请检查写入权限或重试。') }
          finally { saving(false) }
        }
        async function chooseStrategy(value) {
          if (disabled) return
          if (plan.id === value) { setOpenModes(false); return }
          savingPreference(true)
          let saved = false
          try {
            const latest = form.getSnapshot()
            if (!writable(latest)) throw Error('readonly')
            if (planOf(latest.value).id === value) { saved = true; return } // Another editor already selected it.
            if (!await form.mutate([{ op: 'set', path: ['strategy'], value }], latest.revision)) throw Error('write')
            saved = true
          } catch { reportFailure('双池智能协作：未能保存选模偏好，请检查写入权限或重试。') }
          finally { savingPreference(false); if (saved) setOpenModes(false) }
        }
        const tip = !usable ? '请先创建会话' : !writable(settings) ? '设置不可写或尚未加载'
          : checked ? '关闭后，本会话及其子代理恢复 DSH 原生规则' : '仅为本会话及其子代理启用侧栏中的双池配置'
        return h(R.Fragment, null, h('style', null, switchCss),
          h('div', { className: 'pf-menu-head' },
            h('button', { type: 'button', className: 'pf-option', role: 'switch', title: tip, disabled,
              'aria-label': '双池智能协作（本会话）', 'aria-checked': checked, 'aria-busy': pending, onClick: toggleSession },
              h('span',{className:'pf-glyph','aria-hidden':true},h(PoolIcon,{size:16,active:checked})),
              h('span', { className: 'pf-caption' }, '双池智能协作'),
              h('span', { className: 'pf-mode-slot', 'aria-hidden': true }),
              h('span', { className: 'pf-hint' }, pending ? '保存中…' : checked ? '本会话 · 开' : '本会话 · 关'),
              h('span', { className: 'pf-track', 'aria-hidden': true })),
            h('button', { type: 'button', className: 'pf-menu-mode', disabled, 'aria-expanded': openModes,
              'aria-label': '选择双池模式，当前' + plan.label, title: '性能 / 外包 / 经济 · 所有已开启会话共用；外包：完整任务 可直达高级池并产生费用', onClick: () => { if (!disabled) setOpenModes(value => !value) } },
              h('span', { className: 'pf-menu-mode-label' }, settings.value?.mode==='self'?'停派':settings.value?.adaptive===false?'预设':'模式'),
              h('span', { className: 'pf-menu-mode-value' }, plan.label),
              h('span', { className: 'pf-menu-chevron', 'aria-hidden': true }))),
          openModes && h('div', { className: 'pf-menu-prefs', role: 'group', 'aria-label': '双池选模偏好' },
            plans.map(p => h('button', { type: 'button', key: p.id, className: 'pf-pref', disabled, title: p.hint+' 所有已勾选会话共用。',
              'aria-label': '双池模式：' + p.label, 'aria-pressed': plan.id === p.id, onClick: () => chooseStrategy(p.id) }, p.label))),
          checked && plan.id==='outsource' && automatic(settings.value) && h('div',{style:{padding:'4px 12px 8px',fontSize:'12px',lineHeight:1.5}},'外包：完整任务 · 原文直达高级池，可能计费。普通续聊先交给主模型。'))
      }
      function Panel() {
        return h('div', { className:'pf-main' },
          h('div', { className:'pf-inner' },
            h('header',null, h(PoolIcon,{size:22,active:true}), h('h1',null,'双池智能协作'),
              button('返回会话', () => ctx.layout.selectPanel(null))),
            h(PoolSettings)))
      }

      function PoolSettings() {
        const settings = useForm(form)
        const native = useForm(models).value
        const depth = useForm(limits).value?.maxDepth
        const [draft, edit] = R.useState(null)
        const [query, filter] = R.useState('')
        const [onlyAssigned, toggle] = R.useState(false)
        const [catalog, setCatalog] = R.useState({ groups: [], busy: true })
        const [refresh, reload] = R.useState(0)
        const [saving, setSaving] = R.useState(false)
        const [changing, setChanging] = R.useState(false)
        const [modeMessage, setModeMessage] = R.useState('')
        const [message, notify] = R.useState('')
        R.useEffect(() => {
          let active = true
          setCatalog(old => ({ ...old, busy: true }))
          Promise.resolve().then(() => ctx.remote.models.catalog()).then(result => {
            if (!result.ok) throw Error('catalog')
            if (active) setCatalog({ groups: result.value.groups, partial: result.value.failures?.length > 0 })
          }).catch(() => { if (active) setCatalog(old => ({ ...old, busy: false, partial: true })) })
          return () => { active = false }
        }, [refresh])
        if (settings.status === 'unavailable') return h('p', { role: 'alert' }, '双池设置不可用。请确认已启用插件并已连接到 DSH。')
        if (settings.status !== 'ready') return h('p', null, '正在读取双池设置…')
        const current = draft?.value ?? settings.value ?? blank
        const assigned = new Map()
        for (const tier of ['low', 'high']) for (const route of current[tier]) assigned.set(key(route), tier)
        const duplicate = assigned.size !== current.low.length + current.high.length
        const savedMode = settings.value?.mode ?? 'auto'
        const plan=planOf(settings.value), overlay=automatic(settings.value), economy=overlay && plan.id==='economy'
        const mode = overlay ? plan.route : savedMode
        const suspended = value => overlay && !['self',plan.route].includes(value)
        const locked = saving || changing || !settings.writable
        const adaptive = settings.value?.adaptive !== false
        const rescue = settings.value?.failover !== false
        const strict = settings.value?.integrity !== false
        const stop = settings.value?.abortStalled === true
        async function option(field,value){
          if (locked) return
          setChanging(true)
          try {
            if (!await form.mutate([{op:'set',path:[field],value}],settings.revision)) throw Error('write')
            setModeMessage(field==='strategy'?'选模偏好已保存。':'分派与保护设置已更新。')
          } catch { setModeMessage('未保存，请刷新后重试。') }
          finally { setChanging(false) }
        }
        const tick = (label,field,value,hint)=>h('button',{type:'button',className:'pf-switch',role:'switch',
          'aria-checked':value,disabled:locked,onClick:()=>option(field,!value)},
          h('span',null,h('b',null,label),hint&&h('span',{className:'pf-muted'},hint)),
          h('span',{className:'pf-track','aria-hidden':true}))
        async function selectMode(value) {
          if (locked || suspended(value) || value === mode) return
          setChanging(true); setModeMessage('正在保存档位…')
          try {
            if (!await form.mutate([{ op: 'set', path: ['mode'], value }], settings.revision)) throw Error('write')
            setModeMessage('协作档位已保存。仅对已开启的会话生效。')
          } catch { setModeMessage('未能保存协作档位，请检查权限或重试。') }
          finally { setChanging(false) }
        }
        const changed = draft && draft.revision !== settings.revision
        const fingerprint = JSON.stringify([(settings.value?.high ?? []).map(key), (settings.value?.low ?? []).map(key)])
        const stale = changed && fingerprint !== draft.base && !saving
        const allowed = native?.enabled ? native.allowedModels ?? [] : []
        const authorized = new Set(allowed.map(key))
        function routeChoice(tier,label,last=false) {
          const field=(last?'last':plan.id)+(tier==='high'?'High':'Low'), saved=settings.value?.[field]||''
          const routes=(settings.value?.[tier]||[]).filter(r=>authorized.has(key(r)))
          const unavailable=saved && !routes.some(r=>key(r)===saved)
          return h('label',{className:'pf-routepick'},h('span',null,label),
            h('select',{'aria-label':label,value:saved,disabled:!!(locked||draft||duplicate||(!routes.length&&!saved)),
              onChange:e=>option(field,e.target.value)},
              h('option',{value:''},routes.length?(last?'不设置':'按任务自动选择'):'没有已授权的池内模型'),
              unavailable && h('option',{disabled:true,value:saved},last?'原备用已不可用 · 已忽略':'原首选已不可用 · 按任务选择'),
              routes.map(r=>h('option',{key:key(r),value:key(r)},r.provider+' / '+r.model))))
        }
        const missing = [...assigned.keys()].filter(id => !authorized.has(id)).length
        const unlisted = native?.defaultModel && assigned.get(key(native.defaultModel)) !== 'low'
        const rows = inventory(catalog.groups, allowed, current).filter(r =>
          (!onlyAssigned || assigned.has(key(r))) &&
          [r.provider, r.model, r.label, r.source].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
        function move(route, tier) {
          if (locked || stale) return
          const value = { low: current.low.filter(r => key(r) !== key(route)), high: current.high.filter(r => key(r) !== key(route)) }
          if (tier) value[tier].push(clean(route))
          edit({ value, revision: settings.revision, base: fingerprint })
          notify('分组尚未保存，请在离开前点击「保存分组」。')
        }
        async function save() {
          if (locked || stale || !draft || duplicate) return
          setSaving(true)
          notify('')
          try {
            const ops = ['low', 'high'].map(tier => ({ op: 'set', path: [tier], value: draft.value[tier].map(clean) }))
            if (!await form.mutate(ops, settings.revision)) throw Error('write')
            edit(null)
            notify('双池已保存。下次委派时生效。')
          } catch { notify('未保存。请检查权限或放弃修改后重新编辑。') }
          finally { setSaving(false) }
        }
        const notices = []
        if (!settings.writable) notices.push('当前配置只读。')
        if (duplicate) notices.push('存在重复路由。请重新选择冲突模型的分组；修复前拒绝池内委派。')
        if (stale) notices.push('设置已从别处修改。请点击「放弃修改」重新载入。')
        if (catalog.partial) notices.push('部分渠道未加载，已配置的路由仍保留。请稍后刷新。')
        if (depth === 0 && mode !== 'self') notices.push('原生委派已关闭。')
        if (depth === 1 && ['auto', 'chain'].includes(mode)) notices.push('当前深度为 1，仅主 Agent 能派活。要让高级池继续派活，请把原生最大递归深度设为 2。')
        if (!native?.enabled) notices.push('请在「内置 → 子智能体」开启模型选择并授权所需路由。')
        else if (missing) notices.push(`${missing} 条池内路由未获原生显式选模授权。请在「内置 → 子智能体」勾选对应模型。`)
        if (overlay && plan.low && !current.low.some(r=>authorized.has(key(r)))) notices.push('缺少已授权的执行池模型。请检查分组与授权，不会跨池。')
        else if (economy && current.low.filter(r=>authorized.has(key(r))).length===1) notices.push('执行池只有一条已授权路由。同模型接力不保证换上游，建议再选一条独立额度的备用路由。')
        else if (!current.low.length && ['low', 'auto', 'chain'].includes(mode)) notices.push('执行池为空，无法派给执行池。')
        if (!current.high.length && ['high', 'auto', 'chain'].includes(mode)) notices.push('高级池为空，无法派给高级池。')
        if (adaptive && ['auto','chain','high'].includes(mode) && !current.high.some(r=>authorized.has(key(r)))) notices.push('无原生授权的高级模型，请先分组并授权，不会降到执行池。')
        if (!overlay && (unlisted || !native?.defaultModel)) notices.push('原生默认模型不在执行池内，主 Agent 派活需明确指定渠道及模型。')
        function row(route) {
          const id = key(route)
          const tier = assigned.get(id) ?? ''
          const label = route.provider + ' / ' + route.model
          return h('div', { key: id, className: 'pf-row' },
            h('div', { className: 'pf-info' },
              h('b', null, route.label || route.model),
              !route.available && !catalog.busy && h('span', { className: 'pf-flag' }, '目录未列出'),
              !authorized.has(id) && tier && h('span', { className: 'pf-flag' }, '未授权'),
              h('div', { className: 'pf-muted' }, label)),
            h('div', { className: 'pf-chips', role: 'group', 'aria-label': label },
              [['', '不分配'], ['low', '执行池'], ['high', '高级池']].map(([value, caption]) =>
                button(caption, () => move(route, value), {
                  key: caption, disabled: !!(locked || stale), 'aria-pressed': tier === value, className: 'pf-chip pf-' + value,
                }))))
        }
        return h('section', { className: 'pf-dsh', 'aria-label': '双池智能协作' },
          h('style', null, styles),
          h('div', { className: 'pf-callout' }, h('b',null,'会话开关'),
            h('span',{className:'pf-muted'}, '输入框右下角 → 模型菜单 → 双池智能协作'),
            h('span',{className:'pf-count'},'已开启 '+list(settings).length+' 个会话')),
          h('h2', null, '协作模式'),
          h('div',{className:'pf-box'},
            tick('启用智能分派','adaptive',adaptive,'模式对所有已开启的主会话生效。请在任务结束后切换；0 档始终停派。'),
            h('div',{className:'pf-strategies',role:'group','aria-label':'选模偏好'},plans.map(p=>
              button([h('b',{key:'label'},p.label),h('span',{key:'short'},p.short)],()=>p.id===plan.id?undefined:option('strategy',p.id),
                {key:p.id,className:'pf-strategy','aria-label':p.label,'aria-pressed':p.id===plan.id,disabled:locked}))),
            h('div',{className:'pf-caption pf-muted',role:'status'},!adaptive?'智能分派已关闭，当前仅按手动档位；模式仅预设。':savedMode==='self'?'0 档禁止派单，先选自动恢复。':plan===legacy?'旧平衡 · 兼容模式':plan.path+' · '+plan.label+' · 点击即保存'),
            h('div',{className:'pf-rules'},
              h('div',null,h('b',null,'主模型 A'),h('span',null,plan.lead)),
              plan.high && h('div',null,h('b',null,'高级池 B'),h('span',null,plan.high)),
              plan.low && h('div',null,h('b',null,'执行池 C'),h('span',null,plan.low))),
            h('div',{className:'pf-caption pf-muted'},plan.hint),
            h('details',{className:'pf-routebox'},h('summary',null,plan.label+' · 池内首选模型（可选）'),
              h('div',{className:'pf-routegrid'},plan.high && routeChoice('high','高级池首选'),plan.low && routeChoice('low','执行池首选')),
              h('div',{className:'pf-muted'},draft?'先保存或放弃分组修改，再选择首选模型。':'每种模式独立保存，只列已入池且原生授权的模型。直达未设首选时按池内可用顺序选择；不跨池。'))),
          h('h2', null, '协作档位'),
          h('div', { className: 'pf-box' },
            h('div', { className: 'pf-presets', role: 'group', 'aria-label': '协作档位' },
              modes.map(([value, label, title]) => button([h('b', { key: 'id' }, value === 'auto' ? label : label + ' 档'),
                h('span', { key: 'title' }, title)], () => selectMode(value), { key: value, 'aria-label': label + ' · ' + title,
                'aria-pressed': value === mode, disabled: locked || suspended(value), className: 'pf-preset' }))),
            h('div', { className: 'pf-caption pf-muted', role: 'status' }, modeMessage || '点击即保存 · 新会话默认关闭，不强制创建子代理。'),
            h('div', { className: 'pf-caption' }, overlay ? plan.label+'固定路径 '+plan.path+'。0 档可暂停；关闭智能分派后恢复原手动档位：'+(modes.find(m=>m[0]===savedMode)?.[1]||'自动')+'。' : descriptions[mode])),
          h('h2', null, '最后备用模型'),
          h('div',{className:'pf-box'},
            h('div',{className:'pf-routegrid'},routeChoice('high','高级池最后备用',true),routeChoice('low','执行池最后备用',true)),
            h('div',{className:'pf-caption pf-muted'},'每池可选一个，所有策略共用。只在同池没有其他可用授权模型时使用，优先级低于首选和普通备用。若与首选重复，按最后备用处理。经济模式仍不使用高级池。')),
          h('h2', null, '浏览器与视觉验收'),
          h('div',{className:'pf-box'},
            h('label',{className:'pf-row'},'经济模式 · 授权协作', h('select',{'aria-label':'浏览器授权协作',value:settings.value?.browserReview||'off',disabled:locked,onChange:e=>option('browserReview',e.target.value)},
              [['off','关闭（默认）'],['chrome','Google Chrome'],['edge','Microsoft Edge']].map(([v,t])=>h('option',{key:v,value:v},t)))),
            h('div',{className:'pf-caption pf-muted'},'仅处理子代理完成回执。每轮可请求一次指定应用的原生访问（可能启动浏览器），由 DSH 管理授权。主任可核对回执指定的工作区截图；不开放任意脚本、系统键鼠或代替独立验收。')),
          h('h2', null, '协作保护'),
          h('div', { className: 'pf-box' },
            h('label',{className:'pf-row'},'执行池并发上限', h('select',{'aria-label':'执行池并发上限',value:settings.value?.economyParallel||'4',disabled:locked,onChange:e=>option('economyParallel',e.target.value)},
              ['1','2','3','4','5','6','7','8','native'].map(v=>h('option',{key:v,value:v},v==='native'?'跟随原生':v+' 个')))),
            h('div',{className:'pf-caption pf-muted'},'经济和外包默认同时派 4 个执行者。外包的 B 另占一个原生名额。文件工具避免并写，命令与脚本写入不受互斥保护。'),
            tick('额度不足时切换同池模型','failover',rescue,'允许自动同池接力或换模，可能更换渠道并产生费用。锁定模型请用【固定模型】。'),
            h('label',{className:'pf-row'},'执行池 · 中转站 402 接力', h('select',{'aria-label':'中转站 402 接力',value:settings.value?.gatewayRetry||'preferred',disabled:locked||!rescue,onChange:e=>option('gatewayRetry',e.target.value)},
              [['preferred','仅本模式执行池首选'],['all','全部执行池路由'],['off','关闭同模型接力']].map(([v,t])=>h('option',{key:v,value:v},t)))),
            h('div',{className:'pf-caption pf-muted'},'每张工单允许一次同模型新会话接力，不能保证更换上游。90 秒内两个不同子会话报 402 时暂停该路由。未选中的路由遇 402 即暂停；恢复后在主会话单独发送「继续」先试一单。'),
            tick('交接约束校验','integrity',strict,'逐层保留【必保】【验收】【原样】。回报还会核对原样值和带单位的数值。'),
            h('label',{className:'pf-row'},'无进展预警', h('select',{'aria-label':'无进展预警',value:settings.value?.stallMinutes||'5',disabled:locked,onChange:e=>option('stallMinutes',e.target.value)},
              ['3','5','10','20'].map(v=>h('option',{key:v,value:v},v+' 分钟')))),
            tick('超时中断请求','abortStalled',stop,'默认仅预警。只中断无输出、无工具执行的挂起请求；审批或有下级时不强停，不重派。')),
          h('h2', null, '模型分组'),
          h('div', { className: 'pf-muted' }, '按渠道和模型分别分组，每条路由只能选一个池。修改后点击「保存分组」。'),
          notices.length > 0 && h('div', { className: 'pf-note', role: 'status' }, notices.map(n => h('div', { key: n }, n))),
          h('div', { className: 'pf-box' },
            h('div', { className: 'pf-row' }, h('b', null, `执行池 ${current.low.length}　高级池 ${current.high.length}`),
              h('span', { className: 'pf-muted' }, `原生深度 ${depth ?? '—'}　·　原生授权 ${allowed.length} 条`)),
            h('div', { className: 'pf-row' },
              h('input', { type: 'search', placeholder: '搜索模型或渠道', 'aria-label': '搜索模型或渠道', value: query, onChange: e => filter(e.target.value) }),
              button('只看已分组', () => toggle(!onlyAssigned), { 'aria-pressed': onlyAssigned }),
              button(catalog.busy ? '读取中…' : '刷新', () => reload(x => x + 1), { disabled: !!catalog.busy })),
            h('div', { className: 'pf-list' }, rows.length ? rows.map(row) : h('div', { className: 'pf-row' }, '没有匹配的模型'))),
          h('div', { className: 'pf-flex' },
            h('span', { className: 'pf-muted', role: 'status', style: { flex: '1 1 160px' } }, message || '只保存双池分组，不改原生设置或 Codex。'),
            button('放弃修改', () => { edit(null); notify('') }, { disabled: !draft || saving }),
            button(saving ? '保存中…' : '保存分组', save, { className: 'pf-save', disabled: !!(!draft || locked || stale || duplicate) })))
      }
      // DSH and FORM both read sidebar.panellist; the icon and main page share an ID.
      const mount = (name, options, component) => ctx.slots.inject(name, () =>
        ctx.slots.register({ name, ...options }, component))
      function StopAllButton({ sessionId }) {
        const [state, setState] = R.useState('idle')
        const usable = typeof sessionId === 'string' && sessionId.trim().length > 0
        async function stopAll() {
          if (!usable || state === 'busy') return
          setState('busy')
          try {
            const response = await fetch('/api/dsh-pool-fence/stop-all', { method: 'POST', mode: 'same-origin', redirect: 'error', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId }) })
            const result = await response.json().catch(() => null)
            if (!response.ok || result?.ok !== true) throw Error('stop')
            setState('done')
          } catch { setState('error') }
          setTimeout(() => setState('idle'), 1800)
        }
        const label = state === 'busy' ? '停止中…' : state === 'done' ? '已停止' : state === 'error' ? '停止失败' : '停止全部'
        return h(R.Fragment, null, h('style', null, stopCss),
          h('button', { type: 'button', className: 'pf-stopall', disabled: !usable || state === 'busy', 'aria-label': '停止全部智能体', title: '停止当前对话的主代理和所有子代理', onClick: stopAll },
            h('span', { className: 'pf-stopall-icon', 'aria-hidden': true }),
            h('span', { role: 'status', 'aria-live': 'polite' }, label)))
      }
      fleetView.apply(ctx)
      mount('main', { key: ID }, Panel)
      mount('sidebar.panellist', { id: ID, order: 10000, label: '双池智能协作' }, PoolIcon)
      mount(option, { id: ID, order: 10000 }, SessionSwitch)
      mount('conversation.session.header.actions', { id: ID + '-stop-all', order: 10000 }, StopAllButton)
      ctx.effect(() => ctx.configForms.whileServed([ID], () => mount(SLOT, { key: ID }, PoolSettings)))
    }
    return { inject: ['slots', 'configForms', 'remote', 'remote:models', 'layout', 'sessions'], apply }
  },
})
