import assert from 'node:assert/strict'
import { compile, decide, roleOf, depthOf, watched } from '../policy.js'

const gpt = { provider: 'openai-codex', model: 'gpt-6.3-astra' }
const ds = { provider: 'deepseek-account', model: 'deepseek-flash' }
const kimi = { provider: 'workbuddy', model: 'kimi-k3.2-flash' }
const unknown = { provider: 'other', model: gpt.model }
const pools = compile({ high: [gpt], low: [ds, kimi] })
const native = { defaultRoute: () => ds, maxDepth: () => 2 }
function member(d, initial, now = initial, provider = 'spawn') {
  const header = { delegationDepth: d, ...(d ? { origin: 'subagent' } : {}) }
  const ownEvents = () => [
    { type: 'subagent/descriptor', data: { mode: 'continuable', provider } },
    { type: 'model/selection', data: initial }, { type: 'model/selection', data: now },
  ]
  return { session: { header, ownEvents }, options: {}, model: { current: () => now } }
}
const root = member(0, gpt), boss = member(1, gpt), low = member(1, ds)
const worker = member(2, kimi), fork = member(1, gpt, gpt, 'fork')
let checks = 0
function allowed(agent, name, args, expected, env = native) {
  const reason = decide({ agent, name, arguments: args }, pools, env)
  assert.equal(reason === undefined, expected, `${name} ${JSON.stringify(args)}: ${reason ?? 'allowed'}`)
  checks++
}
for (const r of [gpt, ds, kimi, {}]) allowed(root, 'subagent', r, true)
for (const r of [unknown, { model: gpt.model }, { provider: ds.provider }, { ...ds, provider: 'other' }]) allowed(root, 'subagent', r, false)
allowed(root, 'subagent_fork', {}, true)
allowed(root, 'subagent_fork', ds, false)
allowed(root, 'subagent_codex', {}, true)
allowed(root, 'subagent', {}, false, { ...native, defaultRoute: () => gpt })
allowed(root, 'subagent', {}, false, { ...native, defaultRoute: () => undefined })
allowed(root, 'subagent', ds, false, { ...native, maxDepth: () => 0 })
allowed(member(0, unknown), 'subagent_fork', {}, false)
for (const manager of [boss, fork]) {
  for (const r of [ds, kimi]) allowed(manager, 'subagent', r, true)
  for (const r of [gpt, unknown, {}, null]) allowed(manager, 'subagent', r, false)
  allowed(manager, 'subagent', ds, false, { ...native, maxDepth: () => 1 })
  allowed(manager, 'subagent', gpt, false, { ...native, maxDepth: () => 20 })
}
const switched = member(1, ds, gpt), missing = member(1, gpt), deep = member(1, gpt)
missing.session.ownEvents = () => []
deep.options.subagentDepth = 2
const corrupt = member(1, gpt)
corrupt.session.header.delegationDepth = 0
const invalid = member(0, gpt)
invalid.options.subagentDepth = -1
const leaves = [low, worker, switched, missing, deep, corrupt, invalid, member(1, gpt, ds),
  member(1, gpt, gpt, 'unknown'), member(1, unknown), member(2, gpt), member(1, kimi)]
for (const leaf of leaves) {
  assert.equal(roleOf(leaf, pools), 'leaf')
  for (const r of [ds, gpt, {}]) allowed(leaf, 'subagent', r, false)
}
for (const a of [...leaves, boss, fork]) {
  for (const name of ['subagent_codex', 'subagent_fork', 'subagent_custom', 'send_message', 'team_task_create', 'team_task_update', 'schedule_create', 'schedule_edit', 'plugin_manager']) {
    assert.ok(watched(name))
    allowed(a, name, {}, false)
  }
  for (const name of ['pwsh', 'web_search', 'read', 'write']) allowed(a, name, {}, true)
}
allowed(undefined, 'subagent_codex', {}, false)
allowed(root, 'send_message', {}, true)
assert.equal(depthOf(deep), 2)
assert.equal(roleOf(boss, compile({ low: [gpt], high: [] })), 'leaf')
assert.throws(() => compile({ high: [ds], low: [ds] }))
assert.throws(() => compile({ high: [gpt, gpt], low: [] }))
assert.throws(() => compile({ high: [{ provider: ' ', model: 'bad' }], low: [] }))
export const result = { policyDecisions: checks }
