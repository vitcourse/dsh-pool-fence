// Isolated DSH 0.4.0-rc.1 tool pipeline. No account, subprocess, network, or LLM.
import { simple, hard, ordered, review, rework } from './tickets.mjs'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import * as plugin from '../index.js'
import { orderExample, verifyExample } from '../dispatch.js'

export async function run(requireDSH = createRequire(import.meta.url)) {
  const { Context } = requireDSH('@deepseek-ai/cordis')
  const { updateVolatile } = requireDSH('@deepseek-ai/cosmokit')
  const owners = new WeakMap(), notResident = new WeakSet()
  let serial = 0
  const { createScope } = requireDSH('@deepseek-ai/dsh-scope')
  const { ToolsService, defineTool } = requireDSH('@deepseek-ai/dsh-tools')
  const registry = requireDSH('@deepseek-ai/dsh-tool-registry-native')
  const delegation = requireDSH('@deepseek-ai/dsh-tool-subagent')
  const modelSettings = requireDSH('@deepseek-ai/dsh-tool-subagent/model-selection-settings').default
  const high = { provider: 'openai-codex', model: 'gpt-6.3-astra' }
  const low = { provider: 'deepseek-account', model: 'deepseek-flash' }
  const kimi = { provider: 'workbuddy', model: 'kimi-k3.2-flash' }
  const unapproved = { provider: 'workbuddy', model: 'deepseek-v4.1-flash' }
  const capped = { provider: 'qoder', model: 'capped-high' }   // supports only up to high
  const bare = { provider: 'qoder', model: 'bare-none' }       // declares no reasoning metadata
  const efforts = {
    'workbuddy\0kimi-k3.2-flash': ['low','medium','high','xhigh','max'],
    'deepseek-account\0deepseek-flash': ['off','high','max'],
    'openai-codex\0gpt-6.3-astra': ['off','high','max'],
    'qoder\0capped-high': ['low','high'],
  }
  const llm = {
    async resolveModelInfo(provider, model) {
      const list = efforts[provider + '\0' + model]
      return list ? { provider, id: model, name: model, reasoning: { efforts: list.map(id => ({ id, name: id })), defaultEffort: list[0] } } : { provider, id: model, name: model }
    },
  }
  const ctx = new Context()
  const agents = [], starts = [], sections = []
  const providers = new Map()
  for (const name of ['spawn', 'fork', 'codex']) {
    const local = name !== 'codex'
    providers.set(name, { name, continuable: local, inheritsParentContext: name === 'fork',
      capabilities: { depthLimit: local, agentOptions: local } })
  }
  let depth = 2
  const noop = () => {}
  const tick = () => new Promise(resolve => setTimeout(resolve, 20))
  try {
    ctx.provide('agents', { list: () => agents.slice(), get: id => agents.find(a => a.session.header.id === id) })
    ctx.provide('systemPrompt', { section(s) { sections.push(s); return noop }, tools: () => noop, getSectionOrder: () => 2800, getContextOrder: () => 200, context: () => noop })
    ctx.provide('llm', llm)
    ctx.provide('subagents', {
      rootOf(agent) {
        if (notResident.has(agent)) throw Error('Not admitted')
        return owners.get(agent) ?? agent
      },
      capacityOf:()=>({limit:8,running:0}), maxActiveSubagents: 8, getProvider: name => providers.get(name),
      resolveMaxDepth: v => v === 'provider-managed' ? undefined : v ?? depth,
      async startActivation(request) { starts.push(request); return { name: 'mock' } },
    })
    ctx.plugin(ToolsService)
    ctx.plugin(registry)
    ctx.plugin(modelSettings, { enabled: true, allowedModels: [low, kimi, high, capped, bare], defaultModel: low })
    ctx.plugin(delegation, { provider: 'spawn', toolName: 'subagent', modelSelection: true, modelDiscovery: true })
    ctx.plugin(delegation, { provider: 'fork', toolName: 'subagent_fork' })
    ctx.plugin(delegation, { provider: 'codex', toolName: 'subagent_codex', maxDepth: 'provider-managed' })
    await tick()
    for (const name of ['send_message', 'team_task_update', 'read_file', 'skill', 'cua_run_code', 'write', 'edit', 'pwsh', 'read', 'read_image', 'glob', 'grep', 'present', 'wait_agent', 'list_agents', 'interrupt_agent']) {
      ctx.get('tools').register(defineTool({ name, description: name, parameters: {},
        output: { schema: { type: 'string' }, render: (_, value) => [{ type: 'text', text: value }] },
        async execute() { return 'executed' },
      }))
    }
    function member(d, route, parent = d ? root : undefined, id = 'agent-' + serial++) {
      const header = { id, delegationDepth: d, ...(d ? { origin: 'subagent' } : {}), parentSession: parent?.id }
      const events = [{ type: 'subagent/descriptor', data: { provider: 'spawn', mode: 'continuable' } },
        { type: 'model/selection', data: route }]
      const agent = { id, session: { header, ownEvents: () => events }, options: {}, model: { current: () => route } }
      if (d && parent) owners.set(agent, owners.get(parent) ?? parent)
      agent.ctx = createScope(ctx, agent).ctx
      agents.push(agent)
      return agent
    }
    const root = member(0, high), worker = member(1, low), manager = member(1, high)
    const fiber = ctx.plugin(plugin, { enabled: true, strategy:'balanced' }) // legacy global flag must not grant consent
    await tick()
    assert.equal(fiber.state, 2, fiber._error?.message)
    assert.deepEqual(fiber.effectiveConfig.enabledSessions.get(), [])
    assert.equal(sections.findLast(s => s.name === 'dsh-pool-fence:policy').text({ agent: root }), '')
    assert.ok(ctx.get('tools').getAll(worker).some(t => t.name === 'subagent_codex'))
    await fiber.update({ strategy:'balanced',enabledSessions: [root.id] }, true)
    await tick()
    const instructions = sections.findLast(s => s.name === 'dsh-pool-fence:policy')
    assert.ok(instructions, 'Guard plugin did not mount')
    const leaf = member(2, kimi, manager)
    await ctx.serial('agent/created', { agent: leaf })
    const visible = agent => ctx.get('tools').getAll(agent).map(t => t.name)
    assert.ok(visible(root).includes('subagent_codex'))
    assert.ok(!visible(worker).includes('subagent'))
    assert.ok(!visible(manager).includes('subagent_codex'))
    assert.ok(visible(manager).includes('subagent'))
    assert.ok(!visible(leaf).includes('subagent'))
    assert.match(instructions.text({ agent: manager }), /kimi-k3/)
    assert.doesNotMatch(instructions.text({ agent: manager }), /gpt-6/)
    let calls = 0
    async function check(agent, name, fields, allow, expected) {
      const args = name.startsWith('subagent') ? { prompt: name==='subagent_fork' || fields.model===high.model ? hard : simple, description: 'test', ...fields } : fields
      const before = starts.length
      const batch = await ctx.get('tools').execute({ agent, signal: new AbortController().signal,
        calls: [{ type: 'toolCall', id: 'c' + (++calls), name, arguments: JSON.stringify(args) }] })
      const result = batch.results[0].result
      assert.equal(result.isError, !allow, `${name} ${JSON.stringify(fields)} => ${JSON.stringify(result.content)}`)
      assert.equal(starts.length - before, expected ? 1 : 0)
      if (expected) {
        const req = starts.at(-1)
        assert.equal(req.provider, expected)
        if (expected === 'spawn') {
          assert.equal(req.agentOptions.provider, fields.provider ?? low.provider)
          assert.equal(req.agentOptions.model, fields.model ?? low.model)
        }
      }
    }
    // One large job split into four medium branches. All four use the expert pool.
    const cases = ["设计订单状态机", "规划存储方案", "评估并发一致性", "选择回滚策略"]
    const beforeFour = starts.length
    for (const goal of cases) {
      const prompt = hard.replace("设计接口方案",goal)
      await check(root,"subagent",{...low,prompt},false)
      await check(root,"subagent",{...high,prompt},true,"spawn")
      assert.equal(starts.at(-1).prompt[0].text,prompt)
    }
    assert.equal(starts.length-beforeFour,4)
    assert.ok(starts.slice(-4).every(s=>s.agentOptions.model===high.model))
    // Same manager: a difficult part stays local, a concrete step can go down.
    await check(manager,"subagent",{...low,prompt:hard},false)
    await check(manager,"subagent",{...kimi,prompt:hard.replace("中等","待定")},false)
    await check(manager,"subagent",{...low,prompt:simple.replace("统计各等级日志条数","设计数据库迁移方案")},false)
    await check(manager,"subagent",{...low,prompt:simple.split("【检查】")[0]},false)
    await check(manager,"subagent",{...kimi,prompt:simple},true,"spawn")
    assert.equal(starts.at(-1).parent,manager)
    assert.equal(starts.at(-1).prompt[0].text,simple)
    await check(leaf,"subagent",{...low,prompt:simple},false)
    await check(root,"subagent",{...high,prompt:simple},false)
    await check(root,"subagent_fork",{prompt:simple},false)
    await check(root,"subagent",{...low,prompt:"把它全部搞定"},false)
    assert.equal(starts.length-beforeFour,5)
    const dispatch = {mediumToHigh:4,simpleToWorker:1,otherActivations:0}
    // Preserve inherited pins; the local check field cannot substitute for one.
    ctx.emit("session/event",manager.session,{type:"user/message",data:{source:{kind:"agent-message",senderSessionId:root.id},content:[{type:"text",text:hard+"\n【验收】保持只读"}]}})
    await check(manager,"subagent",{...low,prompt:simple},false)
    await check(manager,"subagent",{...low,prompt:simple+"\n【验收】保持只读"},true,"spawn")
    ctx.emit("session/event",manager.session,{type:"user/message",data:{source:{kind:"agent-message",senderSessionId:root.id},content:[{type:"text",text:hard}]}})
    // Explicit opt-out restores legacy prompt/default handling immediately.
    const adaptive = enabled=>updateVolatile(fiber.effectiveConfig.adaptive,plugin.Config({adaptive:enabled}).adaptive)
    adaptive(false)
    await check(root,"subagent",{prompt:"OK"},true,"spawn")
    await check(manager,"subagent",{...low,prompt:"OK"},true,"spawn")
    await check(manager,"subagent",{...high,prompt:hard},false)
    adaptive(true)
    await check(root,"subagent",{prompt:"OK"},false)
    await check(manager,"subagent",{...low,prompt:"OK"},false)
    // Live preference edits: test both allowed and blocked activations, not just policy text.
    const setPref = (field,value)=>{
      const next=plugin.Config({[field]:value})
      updateVolatile(fiber.effectiveConfig[field],next[field])
      ctx.emit("settings/document-updated","dsh-pool-fence",151)
    }
    const proof = []
    const scoped = (kind,goal)=>simple.replace("固定执行",kind).replace("统计各等级日志条数",goal)
    const implement=scoped("常规实现","按给定字段编写统计函数")
    const verify=scoped("清单核对","按三列清单逐项核对计数")
    for(const [strategy,title,rows] of [["performance","性能模式","HHHH"],["balanced","平衡","LLHH"]]){
      setPref("strategy",strategy)
      assert.ok(instructions.text({agent:root}).includes(title))
      assert.ok(instructions.text({agent:manager}).includes(title))
      const observed=[]
      for(const [i,prompt] of [simple,implement,verify,hard].entries()){
        const expensive=rows[i]==="H"
        await check(root,"subagent",{...expensive?low:high,prompt},false)
        await check(root,"subagent",{...expensive?high:low,prompt},true,"spawn")
        observed.push(starts.at(-1).agentOptions.model===high.model?"H":"L")
        await check(manager,"subagent",{...low,prompt},!expensive,!expensive&&"spawn")
        await check(manager,"subagent",{...high,prompt},false)
      }
      assert.equal(observed.join(""),rows);proof.push([strategy,observed.join("")])
      await check(root,"subagent",{...low,prompt:hard.replace("中等","待定")},false)
      await check(manager,"subagent",{...low,prompt:simple.replace("统计各等级日志条数","设计支付接口")},false)
    }
    // Economic director mode: main delegates complex modules; hands-on tools are blocked for root only.
    setPref("strategy","economy")
    const leadPolicy=()=>instructions.text({agent:root})
    assert.match(leadPolicy(),/主任模式/);assert.match(leadPolicy(),/必须压给执行池/);assert.match(leadPolicy(),/最终验收/);assert.match(leadPolicy(),/最终验收必须给小模型/)
    assert.doesNotMatch(leadPolicy(),/高级池：|gpt-6/)
    for(const name of ["write","edit","pwsh","send_message","team_task_update","subagent_codex","subagent_fork"]){
      assert.ok(!visible(root).includes(name),"root economy must hide "+name)
      await check(root,name,name.startsWith("subagent")?{}:{file_path:"x"},false)
    }
    for(const name of ["read","read_image","glob","grep","list_agents"]){assert.ok(!visible(root).includes(name),name);await check(root,name,{},false)}
    assert.ok(visible(root).includes("present"));await check(root,"present",{},false)
    assert.ok(visible(root).includes("wait_agent"));assert.ok(!visible(root).includes("list_agents"));await check(root,"list_agents",{},false)
    await check(root,"wait_agent",{timeout_ms:10000},false);await check(root,"wait_agent",{},false);await check(root,"wait_agent",{timeout_ms:600000},false)
    assert.ok(visible(root).includes("subagent"))
    assert.ok(visible(root).includes("interrupt_agent"));await check(root,"interrupt_agent",{},true)
    assert.ok(!visible(worker).includes("interrupt_agent"));await check(worker,"interrupt_agent",{},false)
    for(const tool of ["write","edit","pwsh"]){
      assert.ok(visible(worker).includes(tool),"worker keeps "+tool)
      await check(worker,tool,{file_path:"x"},true)
    }
    assert.ok(!visible(worker).includes("subagent"));await check(worker,"subagent",{...low,prompt:ordered},false)
    // Exercise the real execution wrapper, including rejections returned to the model.
    const resident = member(1, low)
    const activate = a => ctx.emit('subagent/start', { local:true, provider:'spawn', id:a.id, parentSessionId:root.id, runId:'busy' })
    const release = (a,stopReason='completed') => ctx.emit('subagent/end', { id:a.id, parentSessionId:root.id, runId:'busy', stopReason })
    assert.equal(fiber.effectiveConfig.economyParallel.get(),'4')
    assert.equal(fiber.effectiveConfig.gatewayRetry.get(),'preferred')
    setPref('economyParallel','2')
    activate(worker); activate(resident)
    await check(root,'wait_agent',{timeout_ms:600000},true)
    await check(root,'subagent',{...low,prompt:ordered},false)
    await check(worker,'write',{file_path:'world.js'},true)
    await check(resident,'edit',{file_path:'src/../world.js'},false)
    await check(resident,'edit',{file_path:'other.js'},true)
    release(worker)
    await check(resident,'edit',{file_path:'world.js'},true)
    await check(root,'subagent',{...low,prompt:ordered+'\n【写入】world.js'},false)
    setPref('economyParallel','1')
    await check(root,'subagent',{...low,prompt:ordered},false)
    release(resident)
    await check(root,'subagent',{...low,prompt:ordered+'\n【写入】world.js'},true,'spawn')
    setPref('economyParallel','2')
    const record=starts.length
    const explicit=(route,prompt)=>({...route,prompt})
    const maxed=(route,prompt)=>({...route,prompt,reasoning_effort:"max"})
    const complexWorld=orderExample, mediumUi=ordered.replace("【难度】简单","【难度】中等")
    const reqBlock=["【难度】复杂","【类型】模块开发","【依据】接口与文件边界已定","【目标】实现城堡几何模块","【输入】规格文档 spec.md 和挂载点","【边界】只写 world.js，不改其他文件","【交付】完整的 world.js 与自测报告","【要求】","1. 按规格实现主楼、四座圆塔和六个卫星岛的几何与材质","2. 提供 buildWorld 导出并处理阴影和雾效","3. 用 node 语法检查并核对导出可调用","【检查】node --check 通过且导出可导入"].join("\n")
    for(const [i,prompt] of [reqBlock,complexWorld,mediumUi,review,rework].entries()) {
      const target=i%2?low:kimi
      // No caller-written reasoning_effort needed: the plugin fills the model's highest supported effort.
      await check(root,"subagent",explicit(target,prompt),true,"spawn")
      assert.equal(starts.at(-1).agentOptions.model,target.model);assert.equal(starts.at(-1).agentOptions.reasoningEffort,"max")
      // A caller guess below the top tier is replaced by the highest supported effort, never rejected.
      await check(root,"subagent",{...target,prompt,reasoning_effort:"high"},true,"spawn")
      assert.equal(starts.at(-1).agentOptions.reasoningEffort,"max")
      await check(root,"subagent",maxed(target,prompt),true,"spawn")
      assert.equal(starts.at(-1).parent,root);assert.equal(starts.at(-1).prompt[0].text,prompt)
      assert.equal(starts.at(-1).agentOptions.model,target.model);assert.equal(starts.at(-1).agentOptions.reasoningEffort,"max")
      for(const from of [worker,manager])await check(from,"subagent",explicit(low,prompt),false)
      await check(root,"subagent",explicit(high,prompt),false)
    }
    assert.equal(starts.length-record,15)
    proof.push(["economy",starts.slice(record).map(()=>"L").join("")])
    // The root must not inspect or accept; a separate small-model verifier decides via 【验收结论】.
    await check(root,"subagent",maxed(low,verifyExample),true,"spawn")
    // Native DSH tool pipeline, fake CUA and skill bodies; no application access.
    function report(a,text,reason='completed',owner=root){
      ctx.emit('session/event',owner.session,{type:'agent/inbox/spliced',data:{inserted:[{source:{kind:'subagent-settled',form:'notice',summary:'finished',senderSessionId:a.id,stopReason:reason},content:[{type:'text',text:'Finished.'},{type:'text',text:'Its closing message:'},{type:'text',text}]}]}})
    }
    const askApp=app=>{activate(worker);report(worker,'【申请浏览器授权】'+app);release(worker)}
    const request={code:'await cua.getCapabilities(); await cua.getApp("Google Chrome"); inspect("browser selected")',description:'请求浏览器授权'}
    assert.equal(fiber.effectiveConfig.browserReview.get(),'off')
    askApp('Google Chrome');await check(root,'cua_run_code',request,false)
    setPref('browserReview','chrome')
    askApp('Microsoft Edge');assert.ok(!visible(root).includes('cua_run_code'))
    askApp('Google Chrome');assert.ok(visible(root).includes('cua_run_code'));assert.ok(visible(root).includes('skill'))
    await check(root,'skill',{name:'other'},false)
    await check(root,'skill',{name:'computer-use'},true)
    await check(root,'cua_run_code',{...request,code:request.code+'; inspect(1)'},false)
    await check(root,'cua_run_code',{...request,sandbox_permissions:'danger-full-access'},false)
    await check(root,'cua_run_code',{...request,description:'其他操作'},false)
    await check(root,'send_message',{},false);await check(root,'pwsh',{},false)
    await check(root,'cua_run_code',request,true)
    askApp('Google Chrome');await check(root,'cua_run_code',request,false)
    await check(root,'present',{},false)
    setPref('browserReview','off')
    const pass='【验收结论】通过\n交互与性能证据齐全'
    const startQA=()=>{const a=member(1,low);activate(a)
      ctx.emit('session/event',a.session,{type:'user/message',data:{source:{kind:'agent-message',senderSessionId:root.id},content:[{type:'text',text:'Agent lead sent a message: '+verifyExample}]}})
      return a}
    report(worker,pass);await check(root,'present',{},false)
    for(const [text,status] of [['【验收结论】不通过\n缺浏览器实测证据','completed'],[pass,'error'],['以下为样例：\n'+pass,'completed'],['【验收结论】通过','completed'],[pass+'\n【验收结论】不通过','completed']]){
      const qa=startQA();report(qa,text,status);release(qa,status);await check(root,'present',{},false)
    }
    const expired=startQA();ctx.emit('session/event',root.session,{type:'user/message',data:{source:{kind:'user'},content:[{type:'text',text:'新需求'}]}})
    report(expired,pass);release(expired);await check(root,'present',{},false)
    await check(root,'subagent',maxed(low,verifyExample),true,'spawn')
    const qa2=startQA();await check(qa2,'write',{file_path:'a.js'},false);await check(qa2,'edit',{file_path:'b.js'},false)
    await check(qa2,'read',{},true);await check(qa2,'present',{},false)
    await check(root,'subagent',maxed(low,ordered),false)
    report(qa2,pass);await check(root,'present',{},false);release(qa2)
    await check(root,'present',{},true)
    ctx.emit('session/event',root.session,{type:'user/message',data:{source:{kind:'user'},content:[{type:'text',text:'新一轮需求'}]}})
    await check(root,'present',{},false)
    // Rejected tickets never hide routes from native allow-list or spawn a high-pool agent.
    for(const prompt of [simple,hard,"把它全部搞定",ordered.replace("【目标】统计各等级日志条数","【目标】负责最终审核并直接交付用户")])await check(root,"subagent",explicit(low,prompt),false)
    await check(root,"subagent",{prompt:ordered},false);await check(root,"subagent",explicit(unapproved,ordered),false)
    const asKey = r=>JSON.stringify([r.provider,r.model])
    setPref("economyHigh",asKey(high));setPref("economyLow",asKey(kimi))
    assert.equal(fiber.effectiveConfig.lastHigh.get(),'');assert.equal(fiber.effectiveConfig.lastLow.get(),'')
    setPref('lastLow',asKey(kimi))
    assert.ok(!leadPolicy().includes(asKey(kimi)))
    await check(root,'subagent',maxed(kimi,ordered),false)
    await check(root,'subagent',maxed(kimi,ordered+'\n【固定模型】'),false)
    await check(root,'subagent',explicit(low,ordered),true,'spawn')
    setPref('lastLow','')
    assert.ok(leadPolicy().includes("首选 "+asKey(kimi)));assert.ok(!leadPolicy().includes(asKey(high)))
    await check(root,"subagent",explicit(low,ordered),false);await check(root,"subagent",maxed(kimi,ordered),true,"spawn")
    assert.equal(starts.at(-1).agentOptions.reasoningEffort,"max")
    await check(root,"subagent",maxed(low,ordered+"\n【固定模型】"),true,"spawn")
    await check(root,"subagent",explicit(high,ordered+"\n【固定模型】"),false)
    // Models without a max tier must start: capped -> high, no reasoning metadata -> omit the field.
    setPref('low',[low, kimi, capped, bare])
    setPref('high',[high])
    setPref('economyLow', '')
    await check(root,"subagent",explicit(capped,ordered),true,"spawn")
    assert.equal(starts.at(-1).agentOptions.reasoningEffort,"high")
    await check(root,"subagent",{...capped,prompt:ordered,reasoning_effort:'max'},true,"spawn")
    assert.equal(starts.at(-1).agentOptions.reasoningEffort,"high")
    await check(root,"subagent",explicit(bare,ordered),true,"spawn")
    assert.equal(starts.at(-1).agentOptions.reasoningEffort,undefined)
    await check(root,"subagent",{...bare,prompt:ordered,reasoning_effort:'max'},true,"spawn")
    assert.equal(starts.at(-1).agentOptions.reasoningEffort,undefined)
    setPref('low',[low, kimi])
    setPref('high',[high])
    // Adaptive strategies never rewrite caller reasoning_effort.
    setPref('strategy','balanced')
    await check(root,"subagent",{...kimi,prompt:simple,reasoning_effort:'high'},true,"spawn")
    assert.equal(starts.at(-1).agentOptions.reasoningEffort,'high')
    setPref('strategy','economy')

    // Fixed one-level performance and two-level outsource, regardless of the saved route.
    setPref('mode','low');setPref('strategy','performance')
    await check(root,'write',{},false);await check(root,'read',{},true);await check(root,'pwsh',{},false)
    await check(root,'subagent_fork',{},false);await check(root,'subagent_codex',{},false)
    await check(root,'subagent',explicit(high,'实现并自测，不更改公开接口'),true,'spawn')
    await check(manager,'write',{file_path:'ok.txt'},true);await check(manager,'subagent',explicit(low,ordered),false)
    await check(root,'present',{},false);activate(manager);report(manager,'交付物与测试记录');release(manager);await check(root,'present',{},true)
    setPref('strategy','outsource');setPref('outsourceLow',asKey(low))
    setPref('low',[]);await check(root,'subagent',explicit(high,'基础任务'),false);setPref('low',[low,kimi])
    setPref('low',[low]);setPref('high',[high,capped]);setPref('outsourceHigh',asKey(capped))
    await check(root,'subagent',explicit(high,'完整任务'),false);await check(root,'subagent',explicit(capped,'完整任务'),true,'spawn')
    setPref('lastHigh',asKey(capped));await check(root,'subagent',explicit(capped,'完整任务'),false);await check(root,'subagent',explicit(high,'完整任务'),true,'spawn')
    setPref('lastHigh','');setPref('outsourceHigh','');setPref('high',[high]);setPref('low',[low,kimi])
    assert.match(leadPolicy(),/外包模式 A/);assert.match(instructions.text({agent:manager}),/外包模式 B/);assert.match(instructions.text({agent:leaf}),/外包模式 C/)
    for (const name of ['pwsh','write','edit','subagent_codex','subagent_fork','send_message']) await check(root,name,{},false)
    await check(root,'skill',{name:'computer-use'},true);await check(root,'skill',{name:'other'},false)
    await check(root,'cua_run_code',{code:'inspect(1)'},true);await check(root,'cua_run_code',{sandbox_permissions:'danger-full-access'},false)
    await check(root,'present',{},false);depth=1;await check(root,'subagent',explicit(high,'完整任务'),false);depth=2
    await check(root,'subagent',explicit(low,ordered),false);await check(root,'subagent',explicit(high,'完整任务'),true,'spawn')
    activate(manager);await check(root,'subagent',explicit(high,'重复任务'),false);await check(root,'cua_run_code',{},false)
    for(const name of ['cua_run_code','write','edit','pwsh','present','subagent_fork','send_message'])await check(manager,name,{},false)
    await check(manager,'interrupt_agent',{agent:'own-worker'},true);await check(manager,'read',{},true)
    await check(manager,'subagent',explicit(high,ordered),false);await check(manager,'subagent',explicit(low,verifyExample),false)
    await check(manager,'subagent',explicit(low,'随便做'),false);await check(manager,'subagent',explicit(kimi,ordered),false)
    await check(manager,'subagent',explicit(low,ordered),true,'spawn');assert.equal(starts.at(-1).agentOptions.reasoningEffort,'max')
    await check(leaf,'cua_run_code',{},false);await check(leaf,'write',{file_path:'ok.js'},true);await check(leaf,'present',{},false)
    await check(leaf,'subagent',explicit(low,ordered),false);await check(leaf,'interrupt_agent',{},false)
    report(manager,'整合报告');release(manager);await check(root,'present',{},true)
    setPref('mode','auto')
    // Switching strategy restores hands-on tools immediately.
    setPref("strategy","balanced");assert.ok(visible(root).includes("write")&&visible(root).includes("pwsh"))
    await check(root,"subagent",explicit(high,hard),true,"spawn")
    setPref("strategy","economy");assert.ok(!visible(root).includes("write"))
    setPref("adaptive",false);assert.ok(visible(root).includes("write"));await check(root,"subagent",high,true,"spawn")
    setPref("adaptive",true);assert.ok(!visible(root).includes("write"))
    setPref("mode","self");assert.ok(!visible(root).includes("subagent"));await check(root,"subagent",explicit(low,ordered),false)
    setPref("mode","auto");setPref("economyLow","");setPref("strategy","balanced")
    assert.ok(visible(manager).includes("subagent"));assert.ok(visible(root).includes("subagent_codex"));assert.ok(visible(root).includes("write"))
    dispatch.strategies=proof
    assert.match(instructions.text({agent:root}),/按项判级/)
    assert.match(instructions.text({agent:manager}),/留在本级/)
    assert.match(instructions.text({agent:leaf}),/需上级判断/)
    await check(root, 'subagent', high, true, 'spawn')
    await check(root, 'subagent', low, true, 'spawn')
    await check(root, 'subagent', {}, false) // no implicit low default under adaptive dispatch
    await check(root, 'subagent_fork', {}, true, 'fork')
    await check(root, 'subagent_codex', {}, true, 'codex')
    await check(manager, 'subagent', kimi, true, 'spawn')
    await check(manager, 'subagent', low, true, 'spawn')
    await check(manager, 'subagent', high, false)
    await check(manager, 'subagent', {}, false)
    await check(manager, 'subagent', unapproved, false) // pool permits it, native allow-list rejects it
    await check(manager, 'subagent_fork', {}, false)
    await check(manager, 'subagent_codex', {}, false)
    for (const child of [worker, leaf]) {
      await check(child, 'subagent', high, false)
      await check(child, 'subagent', low, false)
      await check(child, 'subagent_fork', {}, false)
      await check(child, 'subagent_codex', {}, false)
      await check(child, 'send_message', {}, false)
      await check(child, 'team_task_update', {}, false)
      await check(child, 'read_file', {}, true)
    }
    // A late agent with no masks exercises the guard, not just catalog hiding.
    const restored = member(1, low)
    assert.ok(visible(restored).includes('subagent_codex'))
    await check(restored, 'subagent_codex', {}, false)
    await check(restored, 'send_message', {}, false)
    await check(restored, 'subagent', high, false)
    depth = 1
    await check(manager, 'subagent', low, false)
    await check(root, 'subagent', low, true, 'spawn')
    depth = 2
    // Volatile settings edits: remove a grant while the same agent is alive.
    await fiber.update({ strategy:'balanced',enabledSessions: [root.id], high: [], low: [low, kimi] }, true)
    ctx.emit('settings/document-updated', 'dsh-pool-fence', 2)
    await check(root, 'subagent', high, false)
    await check(manager, 'subagent', low, false)
    assert.ok(!visible(manager).includes('subagent'))
    await check(root, 'subagent_codex', {}, true, 'codex')
    await fiber.update({ strategy:'balanced',enabledSessions: [root.id], high: [high], low: [low, kimi] }, true)
    ctx.emit('settings/document-updated', 'dsh-pool-fence', 3)
    assert.ok(visible(manager).includes('subagent'))
    await check(manager, 'subagent', low, true, 'spawn')
    // Downshift an existing manager. The exec-time guard must read the new route.
    manager.model.current = () => low
    await check(manager, 'subagent', kimi, false)
    ctx.emit('session/event', manager.session, { type: 'model/selection' })
    assert.ok(!visible(manager).includes('subagent'))
    manager.model.current = () => high
    ctx.emit('session/event', manager.session, { type: 'model/selection' })
    assert.ok(visible(manager).includes('subagent'))
    let revision = 10
    async function setMode(mode, enabled = true) {
      await fiber.update({ strategy:'balanced',enabledSessions: enabled ? [root.id] : [], mode, high: [high], low: [low, kimi] }, true)
      ctx.emit('settings/document-updated', 'dsh-pool-fence', revision++)
    }
    for (const mode of ['self', 'low', 'high', 'chain', 'auto']) {
      await setMode(mode)
      const toLow = ['auto', 'low'].includes(mode)
      const toHigh = ['auto', 'high', 'chain'].includes(mode)
      const down = ['auto', 'chain'].includes(mode)
      const auto = mode === 'auto'
      assert.equal(visible(root).includes('subagent'), mode !== 'self')
      assert.equal(visible(root).includes('subagent_codex'), auto)
      assert.equal(visible(root).includes('subagent_fork'), toHigh)
      assert.equal(visible(manager).includes('subagent'), down)
      assert.equal(visible(worker).includes('subagent'), false)
      await check(root, 'read_file', {}, true)
      await check(root, 'subagent', low, toLow, toLow && 'spawn')
      await check(root, 'subagent', {}, mode==='low', mode==='low' && 'spawn')
      await check(root, 'subagent', high, toHigh, toHigh && 'spawn')
      await check(root, 'subagent_fork', {}, toHigh, toHigh && 'fork')
      await check(root, 'subagent_codex', {}, auto, auto && 'codex')
      await check(root, 'send_message', {}, auto)
      await check(manager, 'subagent', low, down, down && 'spawn')
      await check(manager, 'subagent', high, false)
      await check(worker, 'subagent', high, false)
      await check(worker, 'subagent_codex', {}, false)
      await check(leaf, 'subagent', low, false)
    }
    // Same DSH volatile-reference operation as a settings save, without remount.
    function sessionGrant(...ids) {
      const updated = plugin.Config({ enabledSessions: ids })
      updateVolatile(fiber.effectiveConfig.enabledSessions, updated.enabledSessions)
      ctx.emit('settings/document-updated', 'dsh-pool-fence', revision++)
    }
    const prompt = agent => sections.findLast(s => s.name === 'dsh-pool-fence:policy').text({ agent })
    await setMode('self')
    const other = member(0, high)
    const otherManager = member(1, high, other)
    const otherWorker = member(2, low, otherManager)
    const branch = member(0, high, root) // ordinary, non-delegated fork
    for (const a of [other, otherManager, otherWorker, branch]) {
      await ctx.serial('agent/created', { agent: a })
      assert.equal(prompt(a), '')
      assert.ok(visible(a).includes('subagent_codex'))
      await check(a, 'subagent_codex', {}, true, 'codex')
    }
    await check(other, 'subagent', high, true, 'spawn')
    await check(other, 'send_message', {}, true)
    await check(root, 'subagent', high, false)
    await check(worker, 'subagent_codex', {}, false)
    assert.match(prompt(root), /0 档/)
    sessionGrant(root.id, other.id)
    for (const a of [root, manager, worker, leaf, other, otherManager, otherWorker]) {
      assert.ok(prompt(a)); assert.ok(!visible(a).includes('subagent_codex'))
      await check(a, 'subagent_codex', {}, false)
    }
    assert.equal(prompt(branch), '')
    sessionGrant(other.id)
    for (const a of [root, manager, worker, leaf]) {
      assert.equal(prompt(a), ''); assert.ok(visible(a).includes('subagent'))
      await check(a, 'subagent_codex', {}, true, 'codex')
    }
    await check(root, 'subagent', low, true, 'spawn')
    await check(other, 'subagent', low, false)
    await check(otherWorker, 'subagent_codex', {}, false)
    // Before activation, use the parent chain; after start the live owner wins.
    const early = member(2, low, otherManager)
    notResident.add(early)
    await ctx.serial('agent/created', { agent: early })
    assert.ok(!visible(early).includes('subagent_codex'))
    await check(early, 'subagent_codex', {}, false)
    owners.set(early, root); notResident.delete(early)
    ctx.emit('subagent/start', { id: early.id, parentSessionId: otherManager.id })
    assert.equal(prompt(early), ''); assert.ok(visible(early).includes('subagent_codex'))
    await check(early, 'subagent_codex', {}, true, 'codex')
    notResident.add(otherWorker); delete otherWorker.session.header.parentSession
    assert.ok(prompt(otherWorker), 'remember the verified owner during teardown')
    await check(otherWorker, 'subagent_codex', {}, false)
    // A restored root with the same ID keeps its own opt-in, not the previous tab's.
    ctx.emit('agent/disposed', { agent: other })
    agents.splice(agents.indexOf(other), 1)
    const reopened = member(0, high, undefined, other.id)
    await ctx.serial('agent/created', { agent: reopened })
    assert.match(prompt(reopened), /0 档/)
    await check(reopened, 'subagent', high, false)
    sessionGrant()
    await check(reopened, 'subagent', high, true, 'spawn')
    assert.equal(prompt(reopened), '')
    await check(otherWorker, 'subagent_codex', {}, true, 'codex')
    notResident.delete(otherWorker)
    // A child ID on its own is not a grant for the tree.
    sessionGrant(worker.id)
    assert.equal(prompt(worker), ''); assert.equal(prompt(root), '')
    await check(worker, 'subagent_codex', {}, true, 'codex')
    await setMode('self', false)
    assert.equal(sections.findLast(s => s.name === 'dsh-pool-fence:policy').text({ agent: root }), '')
    assert.ok(visible(worker).includes('subagent_codex'))
    await check(root, 'subagent', low, true, 'spawn')
    await check(worker, 'subagent_codex', {}, true, 'codex')
    await setMode('self', true)
    await check(root, 'subagent', low, false)
    await check(root, 'subagent_codex', {}, false)
    await setMode('chain')
    await check(root,'subagent',{...high,prompt:simple},false)
    await check(manager,'subagent',{...low,prompt:hard},false)
    await check(root,'subagent',{...high,prompt:hard},true,'spawn')
    await check(manager, 'subagent', kimi, true, 'spawn')
    await check(root, 'subagent', low, false)
    await fiber.dispose()
    assert.ok(visible(worker).includes('subagent_codex'))
    await check(worker, 'subagent_codex', {}, true, 'codex') // guard was removed
    return { calls, dispatch, recordedStarts: starts.length, realModelCalls: 0 }
  } finally { await ctx.fiber.dispose() }
}

