// Real Cordis + DSH SlotCore, with minimal parent slots and a simulated Team row.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

function load(file) {
  let descriptor
  vm.runInNewContext(readFileSync(file, 'utf8'), { queueMicrotask,
    window: { __ModuleLoader__: { load(mod) { descriptor = mod } } },
  })
  return descriptor.factory(() => ({}))
}
export async function run(requireDSH) {
  const { Context } = requireDSH('@deepseek-ai/cordis')
  const { SlotCore } = load(requireDSH.resolve('@deepseek-ai/dsh-client-ui-slots/client'))
  const plugin = load(new URL('../client.js', import.meta.url))
  const ctx = new Context(), core = new SlotCore()
  const id = 'dsh-pool-fence', menu = 'conversation.input.model.options', rail = 'sidebar.panellist'
  const noop = () => {}
  const children = { 'conversation.session.header.actions': { kind: 'list', scope: 'session' }, 'conversation.view': { kind: 'list', scope: 'session' }, main: { kind: 'keyed', scope: 'root' }, [rail]: { kind: 'list', scope: 'root' },
    [menu]: { kind: 'list', scope: 'session' }, 'plugins.bundle.config': { kind: 'keyed', scope: 'root' } }
  core.register({ name: 'root', children }, noop)
  core.register({ name: menu, id: 'agent-team' }, noop)
  core.register({ name: 'conversation.view', id: 'fleet', order:30 }, noop)
  core.register({ name: rail, id: 'plugins', order: 0 }, noop)
  const registered = []
  ctx.provide('slots', {
    inject(name, fn) {
      assert.ok(children[name])
      const off = fn(); registered.push(off); return off
    },
    register: (spec, component) => core.register(spec, component),
  })
  ctx.provide('configForms', { get: () => ({}), whileServed: (_, fn) => fn() })
  for (const key of ['remote', 'remote:models', 'layout','sessions']) ctx.provide(key, {})
  try {
    const fiber = ctx.plugin(plugin)
    await new Promise(resolve => setTimeout(resolve, 20))
    assert.equal(fiber.state, 2, fiber._error?.message)
    const ids = name => core.entries(name).map(entry => entry.options.id).join(',')
    assert.equal(ids(rail), 'plugins,' + id)
    assert.equal(core.entries('main')[0].options.key, id)
    assert.equal(core.entries('plugins.bundle.config')[0].options.key, id)
    assert.equal(ids(menu), 'agent-team,' + id)
    assert.equal(ids('conversation.view'), 'fleet,'+id)
    assert.equal(ids('conversation.session.header.actions'), id+'-stop-all')
    const result = { views: ids('conversation.view'), stopAll: ids('conversation.session.header.actions'), rail: ids(rail), menu: ids(menu), mounted: registered.length }
    for (const off of registered.reverse()) off()
    assert.equal(ids(menu), 'agent-team'); assert.equal(ids(rail), 'plugins')
    assert.equal(ids('conversation.view'), 'fleet'); assert.equal(ids('conversation.session.header.actions'), '')
    return result
  } finally { await ctx.fiber.dispose() }
}
