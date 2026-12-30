// Highest supported reasoning effort per exact child model.
export const EFFORT_ORDER = Object.freeze(['minimal','low','medium','high','xhigh','max'])
const IGNORED = new Set(['off','none','disabled'])

export function pickHighestEffort(info) {
  const efforts = Array.isArray(info?.reasoning?.efforts) ? info.reasoning.efforts : []
  const ids = efforts.map(e => typeof e === 'string' ? e : e?.id).filter(id => typeof id === 'string' && id.length > 0 && !IGNORED.has(id.toLowerCase()))
  if (!ids.length) return null
  let best = null, rank = -1
  for (const id of ids) {
    const r = EFFORT_ORDER.indexOf(id.toLowerCase())
    if (r > rank) { rank = r; best = id }
  }
  // Unknown vendor ids: adapters list efforts from lowest to highest, so the last wins.
  return best ?? ids[ids.length - 1]
}

// Economy dispatch always lets the plugin decide the effort: set the model's highest supported
// effort when known; otherwise drop any caller-guessed value and let the adapter default apply.
export function applyEconomyEffort(args, resolved) {
  const next = { ...(args && typeof args === 'object' ? args : {}) }
  if (resolved?.state === 'ok' && resolved.effort) next.reasoning_effort = resolved.effort
  else delete next.reasoning_effort
  return next
}

export function createEffortResolver(ctx, { now = Date.now, ttl = 60_000 } = {}) {
  const cache = new Map()
  return async function resolveEffort(provider, model, signal) {
    if (typeof provider !== 'string' || !provider || typeof model !== 'string' || !model) return { state: 'unknown', effort: null }
    const key = provider + '\0' + model
    const hit = cache.get(key)
    if (hit && hit.expires > now()) return hit.value
    let llm
    try { llm = typeof ctx?.get === 'function' ? ctx.get('llm') : ctx?.llm } catch { llm = undefined }
    if (typeof llm?.resolveModelInfo !== 'function') return { state: 'unknown', effort: null }
    try {
      const info = await llm.resolveModelInfo(provider, model, signal)
      const value = { state: 'ok', effort: pickHighestEffort(info) }
      cache.set(key, { value, expires: now() + ttl })
      return value
    } catch (error) {
      return { state: 'error', effort: null, error: String(error?.message ?? error) }
    }
  }
}
