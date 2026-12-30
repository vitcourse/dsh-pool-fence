import { SPAWN } from './policy.js'

const DISCOVERY = 'list_subagent_models'
const SOURCE = 'standard'

// Use the live composition (including inherited child presets), not the profile
// default. An unconfirmed preset never receives additional tools.
export function isMinimal(ctx, agent) {
  if (!agent?.ctx || !agent.session?.header) return false
  try { return ctx.get('agentPresets')?.composedPreset(agent.ctx) === 'minimal' }
  catch { return false }
}

// Keep a lease for as long as we reference the native functions. Do not copy
// a preset, rebind an Agent, or register another implementation of subagent.
function readSource(tools, lease) {
  // A deployment that already offers global delegation needs no extra copy.
  if (tools.getRegistration(SPAWN)) return []
  const spawn = tools.getRegistration(SPAWN, lease.key)
  const fields = spawn?.parameters?.properties
  if (spawn?.host !== 'independent' || !fields?.provider || !fields.model || !fields.prompt ||
      spawn.output?.schema?.properties?.kind?.const !== 'activation') return []
  const discovery = tools.getRegistration(DISCOVERY) ? undefined : tools.getRegistration(DISCOVERY, lease.key)
  return discovery ? [spawn, discovery] : [spawn]
}

export function mountMinimal(ctx, canDelegate) {
  ctx.inject(['agentPresets'], scope => {
    const tools = scope.get('tools')
    const presets = scope.agentPresets
    let source, loading, closed = false, warned = false
    const release = async lease => {
      try { await lease?.[Symbol.asyncDispose]() }
      catch { scope.logger.warn('双池委派：无法释放标准预设引用。') }
    }
    function warn() {
      if (!closed && !warned) scope.logger.warn('双池委派：标准预设未提供可选模型的原生 subagent。极简模式暂不补充委派工具。')
      warned = true
    }
    async function refresh() {
      let lease
      try {
        lease = await presets.acquireScope(SOURCE)
        if (closed) return
        const definitions = readSource(tools, lease)
        if (!definitions.length) throw Error(SPAWN)
        const prior = source
        source = { lease, definitions }
        lease = undefined
        warned = false
        await release(prior?.lease)
      } catch {
        const prior = source
        source = undefined
        warn()
        await release(prior?.lease)
      } finally { await release(lease) }
    }
    function ensure(force = false) {
      if (closed || (source && !force)) return
      return loading ??= refresh().finally(() => { loading = undefined })
    }
    // Include in the outer layer, not agent.ctx: inherited restrictions must
    // still win. Never re-enter tools from these callbacks (registry read lock).
    function available(agent) {
      if (closed || !source || !isMinimal(scope, agent)) return []
      try { return canDelegate(agent) ? source.definitions : [] }
      catch { return [] }
    }
    scope.effect(() => () => {
      closed = true
      const prior = source
      source = undefined
      return Promise.all([loading, release(prior?.lease)]).then(() => {})
    })
    tools.include({
      getAll: available,
      get: (name, agent) => name === SPAWN || name === DISCOVERY
        ? available(agent).find(t => t.name === name) : undefined,
    })
    scope.on('agent/created', ({ agent }) => { if (isMinimal(scope, agent)) return ensure() })
    scope.on('settings/document-updated', ns => {
      if (ns === 'preset-standard') void ensure(true)
      else if (ns === 'dsh-pool-fence') void ensure()
    })
    // Re-read after a provider or preset reload, outside the registry mutation.
    let queued = false
    scope.on('tools/change', () => {
      if (queued || closed) return
      queued = true
      queueMicrotask(() => {
        queued = false
        if (closed) return
        if (source) {
          try {
            const now = readSource(tools, source.lease)
            if (now.length === source.definitions.length && now.every((d, i) => d === source.definitions[i])) return
          } catch { /* Invalidate if the standard tool set is no longer readable. */ }
          const old = source; source = undefined
          void release(old.lease)
        }
        void ensure()
      })
    })
    scope.on('ready', () => { void ensure() })
    void ensure()
  })
}
