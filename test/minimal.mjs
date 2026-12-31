// Real scoped tool registry, persona, prompt assembly and delegation tool.
// Only live agents, the preset lease, projection storage and activation are fixtures.
import { simple, hard, ordered, review, rework } from './tickets.mjs'
import { verifyExample } from '../dispatch.js'
import assert from 'node:assert/strict'
import * as plugin from '../index.js'

export async function run(requireDSH) {
  const { Context } = requireDSH('@deepseek-ai/cordis')
  const { updateVolatile } = requireDSH('@deepseek-ai/cosmokit')
  const { createScope, bindScopeParent, scopeOf, scopeParentOf } = requireDSH('@deepseek-ai/dsh-scope')
  const { SystemPrompt, renderPrompt, renderContextSnapshot } = requireDSH('@deepseek-ai/dsh-system-prompt')
  const { ToolsService } = requireDSH('@deepseek-ai/dsh-tools')
  const { ToolStep } = requireDSH('@deepseek-ai/dsh-tools/pipeline')
  const persona = requireDSH('@deepseek-ai/dsh-persona')
  const registry = requireDSH('@deepseek-ai/dsh-tool-registry-native')
  const delegation = requireDSH('@deepseek-ai/dsh-tool-subagent')
  const modelSettings = requireDSH('@deepseek-ai/dsh-tool-subagent/model-selection-settings').default
  const high = { provider: 'openai-codex', model: 'gpt-6.3-astra' }
  const low = { provider: 'deepseek-account', model: 'deepseek-flash' }
  const kimi = { provider: 'workbuddy', model: 'kimi-k3.2-flash' }
  const unapproved = { provider: 'workbuddy', model: 'deepseek-v4.1-flash' }
  const ctx = new Context()
  const agents = [], starts = [], owners = new WeakMap()
  const standard = { id: 'standard' }, minimal = { id: 'minimal' }, chat = { id: 'chat' }
  const prefix = 'You are a helpful software engineer assistant.'
  let leases = 0, serial = 0, calls = 0, depth = 2, missing = false, wait
  let failWithQuota = false, attempts = 0
  const tick = () => new Promise(resolve => setTimeout(resolve, 25))
  function member(preset, route, parent) {
    const id = `agent-${++serial}`
    const d = parent ? parent.session.header.delegationDepth + 1 : 0
    const header = { id, delegationDepth: d, agentPreset: parent ? undefined : preset.id,
      ...(parent ? { origin: 'subagent', parentSession: parent.id } : {}) }
    const events = [{ type: 'subagent/descriptor', data: { provider: 'spawn', mode: 'continuable' } },
      { type: 'model/selection', data: route }]
    const agent = { id, session: { header, ownEvents: () => events }, options: {}, model: { current: () => route } }
    agent.ctx = createScope(ctx, agent).ctx
    agent.binding = bindScopeParent(agent, preset)
    owners.set(agent, parent ? owners.get(parent) : agent)
    agents.push(agent)
    return agent
  }
  try {
    ctx.provide('sessionProjections', { register: async () => ({ stateOf: () => undefined }) })
    ctx.provide('agents', { list: () => agents.slice(), get: id => agents.find(a => a.id === id) })
    ctx.provide('agentPresets', {
      composedPreset: view => scopeParentOf(scopeOf(view))?.id,
      async acquireScope(id) {
        if (wait) await wait
        if (missing || id !== 'standard') throw Error('unavailable')
        leases++; let active = true
        return { key: standard, async [Symbol.asyncDispose]() { assert.ok(active); leases--; active = false } }
      },
    })
    ctx.provide('subagents', {
      rootOf: agent => owners.get(agent), maxActiveSubagents: 8,capacityOf:()=>({running:0,limit:8}),
      getProvider: name => ({ name, continuable: name !== 'codex', inheritsParentContext: name === 'fork',
        capabilities: { depthLimit: name !== 'codex', agentOptions: name !== 'codex' } }),
      resolveMaxDepth: value => value === 'provider-managed' ? undefined : value ?? depth,
      async startActivation(req) {
        attempts++
        if (failWithQuota) throw Error('insufficient_quota')
        starts.push(req); return { name: 'recorded' }
      },
    })
    ctx.plugin(SystemPrompt)
    ctx.plugin(ToolsService)
    ctx.plugin(registry)
    ctx.plugin(modelSettings, { enabled: true, allowedModels: [low, kimi, high], defaultModel: low })
    const std = createScope(ctx, standard).ctx, mini = createScope(ctx, minimal).ctx
    mini.plugin(persona, { prefix, complete: true, includeRuntimeContext: false })
    const mountSpawn = () => std.plugin(delegation, { provider: 'spawn', toolName: 'subagent', modelSelection: true, modelDiscovery: true })
    const native = mountSpawn()
    std.plugin(delegation, { provider: 'fork', toolName: 'subagent_fork' })
    ctx.plugin(delegation, { provider: 'codex', toolName: 'subagent_codex', maxDepth: 'provider-managed' })
    await tick()
    const root = member(minimal, high), other = member(minimal, high), normal = member(standard, high)
    const unrelated = member(chat, high), manager = member(minimal, high, root)
    const worker = member(minimal, low, root), leaf = member(minimal, kimi, manager)
    const tools = ctx.get('tools')
    const names = a => tools.getAll(a).map(t => t.name).sort()
    const assemble = a => ctx.get('systemPrompt').assemble({ agent: a, scope: a, toolStep: ToolStep.capture(tools, a) })
    const context = async a => renderContextSnapshot(await assemble(a))
    const has = (agent, name = 'subagent') => names(agent).includes(name)
    const baseNames = names(root), stdNames = names(normal)
    assert.deepEqual(baseNames, ['subagent_codex'])
    assert.ok(has(normal)); assert.ok(has(normal, 'subagent_fork'))
    assert.equal(renderPrompt(await assemble(root)), prefix)
    const fiber = ctx.plugin(plugin, { strategy:'balanced', enabledSessions: [root.id, unrelated.id], high: [high], low: [low, kimi, unapproved] })
    await tick()
    assert.equal(fiber.state, 2, fiber._error?.message)
    const update = (mode, ids = [root.id]) => {
      const next = plugin.Config({ enabledSessions: ids, mode })
      updateVolatile(fiber.effectiveConfig.enabledSessions, next.enabledSessions)
      updateVolatile(fiber.effectiveConfig.mode, next.mode)
      ctx.emit('settings/document-updated', 'dsh-pool-fence', ++serial)
    }
    async function call(agent, route, ok, name = 'subagent', toolStep) {
      const before = starts.length
      const args = { description: 'test', prompt: route.model===high.model?hard:simple, ...route }
      const batch = await tools.execute({ agent, toolStep, signal: new AbortController().signal,
        calls: [{ type: 'toolCall', id: 'm' + (++calls), name, arguments: JSON.stringify(args) }] })
      const result = batch.results[0].result
      assert.equal(result.isError, !ok, `${agent.id} ${name}: ${JSON.stringify(result.content)}`)
      assert.equal(starts.length - before, ok ? 1 : 0)
      if (ok && name === 'subagent') {
        assert.equal(starts.at(-1).provider, 'spawn')
        assert.equal(starts.at(-1).agentOptions.model, route.model)
        assert.equal(starts.at(-1).agentOptions.provider, route.provider)
        if (route.reasoning_effort) assert.equal(starts.at(-1).agentOptions.reasoningEffort, route.reasoning_effort)
      }
    }
    assert.equal(leases, 1)
    assert.deepEqual(names(root), ['list_subagent_models', 'subagent', 'subagent_codex'])
    assert.deepEqual(names(normal), stdNames)
    assert.deepEqual(names(other), baseNames)
    assert.deepEqual(names(unrelated), baseNames)
    assert.deepEqual(names(), baseNames)
    assert.equal(tools.getRegistration('subagent', root), tools.getRegistration('subagent', normal))
    assert.equal(renderPrompt(await assemble(root)), prefix)
    assert.match(await context(root), /极简模式已接入双池委派/)
    assert.match(await context(manager), /只能向执行池委派/)
    assert.match(await context(leaf), /执行子代理/)
    assert.doesNotMatch(await context(root), /deepseek-v4.1-flash/)
    assert.doesNotMatch(await context(other), /双池委派/)
    assert.ok(!has(leaf) && !has(worker))
    assert.ok(!has(manager, 'subagent_codex'))
    assert.match(await context(root), /按项判级/)
    assert.match(await context(manager), /留在本级/)
    assert.match(await context(leaf), /需上级判断/)
    await call(root, {...low,prompt:hard}, false)
    await call(manager, {...low,prompt:hard}, false)
    await call(manager, {...low,prompt:simple.replace('【输入】app.log','【输入】待定')}, false)
    await call(manager, {...low,prompt:simple}, true)
    const switchStrategy = value=>{updateVolatile(fiber.effectiveConfig.strategy,plugin.Config({strategy:value}).strategy);ctx.emit('settings/document-updated','dsh-pool-fence',++serial)}
    const form = simple.replace('固定执行','清单核对')
    switchStrategy('performance');assert.match(await context(root),/性能模式/)
    await call(root,{...high,prompt:form},true)
    await call(manager,{...low,prompt:form},false)
    switchStrategy('outsource');assert.match(await context(root),/外包模式 A/);assert.match(await context(manager),/外包模式 B/)
    assert.ok(has(root) && has(manager) && !has(leaf) && !has(root,'subagent_codex'))
    await call(root,{...low,prompt:ordered},false);await call(root,{...high,prompt:'完整任务'},true)
    await call(manager,{...low,prompt:ordered},true);await call(manager,{...high,prompt:ordered},false)
    switchStrategy('economy');assert.match(await context(manager),/经济模式/)
    assert.match(await context(root),/主会话 → 执行池/);assert.match(await context(root),/【要求】/);assert.match(await context(root),/必须压给执行池/)
    assert.doesNotMatch(await context(root),/高级池：|gpt-6/);assert.match(await context(root),/reasoning_effort|最大思考强度/);assert.match(await context(root),/最终验收/)
    await call(manager,{...low,prompt:ordered},false);await call(root,{...high,prompt:ordered},false)
    await call(root,{...low,prompt:form},false);await call(root,{},false,'subagent_codex')
    // reasoning_effort is optional for the caller; the host fills the model's highest supported effort.
    await call(root,{...low,prompt:ordered},true)
    assert.equal(starts.at(-1).agentOptions.reasoningEffort,undefined) // no llm service here: caller value left untouched
    for(const prompt of [ordered,review,rework,verifyExample])await call(root,{...low,prompt,reasoning_effort:'max'},true)
    update('chain');await call(root,{...kimi,prompt:ordered,reasoning_effort:'max'},true);await call(manager,{...kimi,prompt:ordered,reasoning_effort:'max'},false)
    update('self');await call(root,{...low,prompt:ordered},false);update('auto')
    switchStrategy('balanced');assert.match(await context(root),/智能分派 · 平衡/)
    await call(other, high, false)
    await call(unrelated, high, false)
    await call(root, unapproved, false) // stock allow-list still enforced
    await call(root, {}, true, 'subagent_codex') // not replaced by a pool tool
    for (const mode of ['auto', 'self', 'low', 'high', 'chain']) {
      update(mode)
      const direct = ['auto', 'low'].includes(mode)
      const expert = ['auto', 'chain', 'high'].includes(mode)
      const down = ['auto', 'chain'].includes(mode)
      assert.equal(has(root), direct || expert)
      assert.equal(has(manager), down)
      assert.equal(has(root, 'subagent_codex'), mode === 'auto')
      assert.equal(has(root, 'list_subagent_models'), direct || expert)
      assert.deepEqual(names(other), baseNames)
      await call(root, low, direct)
      await call(root, high, expert)
      await call(manager, kimi, down)
      await call(manager, high, false)
      await call(worker, high, false)
      await call(leaf, low, false)
      await call(manager, {}, false, 'subagent_codex')
      await call(worker, {}, false, 'subagent_codex')
    }
    update('low')
    const beforeFailure = attempts
    failWithQuota = true
    await call(root, low, false)
    await tick()
    assert.equal(attempts - beforeFailure, 1, 'do not blindly replay a failed activation')
    failWithQuota = false
    update('chain')
    const captured = ToolStep.capture(tools, root)
    update('auto', [other.id])
    assert.deepEqual(names(root), baseNames)
    assert.deepEqual(names(manager), baseNames)
    assert.ok(has(other))
    assert.doesNotMatch(await context(root), /双池委派/)
    await call(root, high, false, 'subagent', captured)
    await call(other, low, true)
    update('auto')
    const restore = root.ctx.get('tools').restrict({ deny: ['subagent'] })
    assert.ok(!has(root))
    await call(root, low, false)
    restore()
    assert.ok(has(root))
    depth = 1; assert.ok(!has(manager)); await call(manager, low, false); depth = 2
    root.binding.rebind(standard)
    assert.deepEqual(names(root), stdNames)
    assert.doesNotMatch(await context(root), /极简模式已接入/)
    assert.match(renderPrompt(await assemble(root)), /原生 subagent/)
    root.binding.rebind(minimal)
    await call(root, high, true)
    // A standard tool reload cannot retain the old executable or duplicate it.
    await native.dispose(); await tick()
    assert.ok(!has(root)); assert.equal(leases, 0)
    mountSpawn(); await tick()
    assert.ok(has(root)); assert.equal(leases, 1)
    await call(root, high, true)
    const globalTool = ctx.plugin(delegation, { provider: 'spawn', toolName: 'subagent', modelSelection: true })
    await tick()
    assert.equal(tools.getRegistration('subagent', root), tools.getRegistration('subagent'))
    await globalTool.dispose(); await tick()
    assert.equal(tools.getRegistration('subagent', root), tools.getRegistration('subagent', normal))
    await fiber.dispose(); await tick()
    assert.deepEqual(names(root), baseNames); assert.deepEqual(names(normal), stdNames)
    assert.equal(leases, 0)
    missing = true
    const cold = ctx.plugin(plugin, { strategy:'balanced', enabledSessions: [root.id] })
    await tick(); assert.ok(!has(root))
    assert.match(await context(root), /当前没有可用的内置委派能力/)
    missing = false
    await ctx.serial('agent/created', { agent: root })
    assert.ok(has(root)); await cold.dispose()
    // Unloading while acquireScope is pending must retire the late result.
    let resume
    wait = new Promise(resolve => { resume = resolve })
    const late = ctx.plugin(plugin, { strategy:'balanced', enabledSessions: [root.id] })
    await tick(); const disposing = late.dispose(); resume(); await disposing; await tick()
    assert.equal(leases, 0); assert.deepEqual(names(root), baseNames)
    return { calls, mockStarts: starts.length, modes: 5, remainingLeases: leases, realModelCalls: 0 }
  } finally { await ctx.fiber.dispose() }
}
