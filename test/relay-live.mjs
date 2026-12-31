// Real Cordis event bus + ToolsService + plugin host. No LLM, network, or persistence.
// Drives the actual agent/request-finish waterfall to prove mid-work quota relay.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import * as plugin from '../index.js'
import { ordered } from './tickets.mjs'
import { verifyExample } from '../dispatch.js'

export async function run(requireDSH = createRequire(import.meta.url)) {
  const { Context } = requireDSH('@deepseek-ai/cordis')
  const { createScope } = requireDSH('@deepseek-ai/dsh-scope')
  const { ToolsService, defineTool } = requireDSH('@deepseek-ai/dsh-tools')
  const registry = requireDSH('@deepseek-ai/dsh-tool-registry-native')
  const ctx = new Context()
  const agents = []
  let serial = 0
  const starts = [], notices = [], effortCalls = []
  const kimi = { provider: 'workbuddy', model: 'kimi-k3.2-flash' }
  const ds = { provider: 'workbuddy', model: 'deepseek-v4.1-flash' }
  const qoder = { provider: 'qoder', model: 'dfmodel' }
  const high = { provider: 'openai-codex', model: 'gpt-6.3-astra' }
  const efforts = {
    'workbuddy\\0kimi-k3.2-flash': ['low','medium','high','xhigh','max'],
    'workbuddy\\0deepseek-v4.1-flash': ['low','high','max'],
    'qoder\\0dfmodel': null,
  }
  const tick = () => new Promise(r => setTimeout(r, 25))
  const noop = () => {}
  try {
    ctx.provide('agents', { get: id => agents.find(a => a.id === id), list: () => agents.slice() })
    ctx.provide('systemPrompt', { section: () => noop, tools: () => noop, getSectionOrder: () => 2800, getContextOrder: () => 200, context: () => noop })
    ctx.provide('llm', { async resolveModelInfo(provider, model) {
      effortCalls.push(provider + '/' + model)
      const list = efforts[provider + '\\0' + model]
      return list ? { provider, id: model, name: model, reasoning: { efforts: list.map(id => ({ id, name: id })) } } : { provider, id: model, name: model }
    } })
    ctx.provide('subagentModelSelection', { allowedRoutes: () => [kimi, ds, qoder, high], defaultRoute: () => kimi })
    ctx.provide('subagents', {
      rootOf: a => a.root || a,
      namesOf: a => ({ self: a.name || a.id }),
      resolveMaxDepth: () => 2,
      async startActivation(spec) {
        starts.push(spec)
        const id = 'relay-' + (++serial)
        return { childId: id, name: spec.name || id, result: Promise.resolve({}), dispose: async () => {} }
      },
      async selectModel() { throw Error('selectModel must not run for a mid-work relay') },
    })
    ctx.plugin(ToolsService)
    ctx.plugin(registry)
    await tick()
    ctx.get('tools').register(defineTool({ name: 'present', description: 'present', parameters: {}, output: { schema: { type: 'string' }, render: (_, v) => [{ type: 'text', text: String(v) }] }, async execute() { return 'presented' } }))
    const fiber = ctx.plugin(plugin, { enabledSessions: ['root-1'], strategy: 'economy', high: [high], low: [kimi, ds, qoder], failover: true, integrity: true, adaptive: true, mode: 'auto' })
    await tick()
    assert.equal(fiber.state, 2, fiber._error && fiber._error.message)
    function member(id, depth, route, parent, name) {
      const header = { id, delegationDepth: depth, ...(depth ? { origin: 'subagent', parentSession: parent.id } : {}), ...(parent ? {} : { agentPreset: undefined }) }
      const events = depth ? [{ type: 'subagent/descriptor', data: { provider: 'spawn', mode: 'continuable', label: 'Build scene module' } }, { type: 'model/selection', data: route }] : []
      const list = []
      const agent = { id, name, root: parent ? (parent.root || parent) : undefined, session: { id, header, ownEvents: () => list }, options: {}, status: 'idle',
        model: { current: () => route }, inbox: { nextTurn: [], nextStep: [] }, followup: m => notices.push(m), steer: m => notices.push(m),
        rootEmitted: events }
      agent.session.ownEvents = () => list
      agent.push = e => list.push(e)
      if (parent) agent.root = parent.root || parent
      agents.push(agent)
      agent.ctx = createScope(ctx, agent).ctx
      return agent
    }
    const root = member('root-1', 0, high)
    const parent = member('parent-1', 1, high, root, 'lead')
    const child = member('child-1', 1, kimi, root, 'renderer')
    parent.root = root; parent.rootEmitted = []
    // Register child as a live subagent and feed it a work order plus real work.
    ctx.emit('agent/created', { agent: child })
    ctx.emit('subagent/start', { id: child.id, local: true, provider: 'spawn', parentSessionId: root.id, runId: 'run-1' })
    ctx.emit('session/event', child.session, { type: 'user/message', data: { source: { kind: 'agent-message', senderSessionId: root.id }, content: [{ type: 'text', text: 'Agent lead sent a message: ' + ordered }] } })
    ctx.emit('session/event', child.session, { type: 'request/header', data: {} })
    child.push({ type: 'tool/call', data: { name: 'write', arguments: JSON.stringify({ file_path: 'src/world.js' }) } })
    ctx.emit('session/event', child.session, { type: 'tool/call', data: { name: 'write', arguments: JSON.stringify({ file_path: 'src/world.js' }) } })
    child.push({ type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '几何部分已完成，下一步做光照' }] } } })
    ctx.emit('session/event', child.session, { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '几何部分已完成，下一步做光照' }] } } })
    const failure = { status: 402, code: 'PI_AI_ERROR', message: '402: workbuddy 上游失败：积分已耗尽（http 429）（code 14018）。额度已用尽' }
    const ctrl = new AbortController()
    const payload = { agent: child, turn: 1, step: 8, config: kimi, reason: { kind: 'error', failure }, signal: ctrl.signal, usage: { inputTokens: 50000, outputTokens: 4000 } }
    const action = await ctx.waterfall('agent/request-finish', payload, () => Promise.resolve(undefined))
    assert.equal(action, undefined, 'rejection must settle normally; relay happens in the background')
    ctx.emit('session/event', child.session, { type: 'turn/end', data: { turn: 1, reason: { kind: 'error', error: failure } } })
    child.status = 'idle'
    ctx.emit('agent/status', { agent: child, status: 'idle' })
    ctx.emit('subagent/end', { id: child.id, runId: 'run-1', stopReason: 'error' })
    await tick(); await tick()
    assert.equal(starts.length, 1, 'exactly one relay child should be started')
    const spec = starts[0]
    assert.equal(spec.provider, 'spawn')
    assert.equal(spec.delivery, 'parent')
    assert.equal(spec.parent, root, 'relay child attaches to the same parent')
    assert.equal(spec.agentOptions.provider, ds.provider, 'relay stays in the same pool and skips the exhausted route')
    assert.equal(spec.agentOptions.model, ds.model)
    assert.equal(spec.agentOptions.reasoningEffort, 'max', 'relay child receives the target model highest effort')
    assert.match(spec.name, /^[a-z][a-z0-9-]{0,31}$/)
    assert.ok(spec.prompt[0].text.includes('【双池接力 · 第1棒】'))
    assert.ok(spec.prompt[0].text.includes('src/world.js'))
    assert.ok(spec.prompt[0].text.includes('几何部分已完成'))
    assert.ok(spec.prompt[0].text.includes(ordered))
    assert.equal(notices.length, 1, 'parent gets one relay notice')
    assert.equal(notices[0].source.kind, 'dsh-pool-relay')
    assert.match(notices[0].content[0].text, /不要重派原工单/)
    // Exhausted route is cooling: a manual re-dispatch to it is rejected, the alternate is allowed.
    const toolArgs = (route) => ({ type: 'toolCall', id: 'c' + (++serial), name: 'subagent', arguments: JSON.stringify({ ...route, description: 'retry', prompt: ordered }) })
    const batch1 = await ctx.get('tools').execute({ agent: root, signal: new AbortController().signal, calls: [toolArgs(kimi)] })
    assert.equal(batch1.results[0].result.isError, true, 'cooling route must be refused')
    assert.match(JSON.stringify(batch1.results[0].result.content), /冷却/)
    // Final verifier relay: a verifier child that exhausts mid-check is replaced, and its verdict still counts.
    const verify = verifyExample // a valid economy 【类型】最终验收 order (requires 【验收结论】)
    const qa = member('qa-1', 1, kimi, root, 'qa-final')
    ctx.emit('subagent/start', { id: qa.id, local: true, provider: 'spawn', parentSessionId: root.id, runId: 'run-qa' })
    ctx.emit('session/event', qa.session, { type: 'user/message', data: { source: { kind: 'agent-message', senderSessionId: root.id }, content: [{ type: 'text', text: 'Agent lead sent a message: ' + verify }] } })
    // The verifier already ran tools before exhausting, so it qualifies as mid-work relay.
    ctx.emit('session/event', qa.session, { type: 'tool/call', data: { name: 'read', arguments: JSON.stringify({ file_path: 'src/world.js' }) } })
    qa.push({ type: 'tool/call', data: { name: 'read', arguments: JSON.stringify({ file_path: 'src/world.js' }) } })
    const qaPayload = { agent: qa, turn: 1, step: 3, config: kimi, reason: { kind: 'error', failure }, signal: new AbortController().signal, usage: { inputTokens: 9000, outputTokens: 200 } }
    await ctx.waterfall('agent/request-finish', qaPayload, () => Promise.resolve(undefined))
    // DSH splices the failed child's settlement before subagent/end. A partial verdict cannot pass.
    ctx.emit('session/event', root.session, { type: 'agent/inbox/spliced', data: { inserted: [{ source: { kind:'subagent-settled', senderSessionId:qa.id, stopReason:'error' }, content: [{ type:'text',text:'【验收结论】通过' }] }] } })
    const premature = await ctx.get('tools').execute({agent:root,signal:new AbortController().signal,calls:[{type:'toolCall',id:'premature',name:'present',arguments:'{}'}]})
    assert.equal(premature.results[0].result.isError, true)
    ctx.emit('subagent/end', { id: qa.id, runId: 'run-qa', stopReason: 'error' })
    await tick(); await tick()
    assert.equal(starts.length, 2, 'verifier relay also starts')
    const newQaId = 'relay-' + serial
    // The relayed verifier's verdict is accepted by the present gate.
    const successor=member(newQaId,1,ds,root,'qa-final-r1')
    ctx.emit('subagent/start',{id:newQaId,local:true,provider:'spawn',parentSessionId:root.id,runId:'run-next'})
    ctx.emit('session/event',successor.session,{type:'user/message',data:{source:{kind:'agent-message',senderSessionId:root.id},content:starts[1].prompt}})
    ctx.emit('session/event',root.session,{type:'agent/inbox/spliced',data:{inserted:[{source:{kind:'subagent-settled',senderSessionId:newQaId,stopReason:'completed'},content:[{type:'text',text:'Its closing message:'},{type:'text',text:'【验收结论】通过\n证据齐全'}]}]}})
    ctx.emit('subagent/end',{id:newQaId,parentSessionId:root.id,runId:'run-next',stopReason:'completed'})
    const present = await ctx.get('tools').execute({ agent: root, signal: new AbortController().signal, calls: [{ type: 'toolCall', id: 'p1', name: 'present', arguments: '{}' }] })
    assert.equal(present.results[0].result.isError, false, 'verdict from relayed verifier must unblock present: ' + JSON.stringify(present.results[0].result.content))
    await fiber.dispose()
    return { relayStarts: starts.length, notices: notices.length, effortQueries: effortCalls.length, realModelCalls: 0 }
  } finally { await ctx.fiber.dispose() }
}
