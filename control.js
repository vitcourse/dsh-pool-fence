// Stop every live Agent in one root session tree. No model calls or external requests.
export const STOP_ALL_PATH = '/api/dsh-pool-fence/stop-all'

const validId = id => typeof id === 'string' && id.length > 0 && id.length <= 256 && id === id.trim() && !/[\x00-\x1f\x7f]/u.test(id)

export async function stopSessionTree({ agents, subagents, sessionId, signal, onStop } = {}) {
  if (!validId(sessionId)) return { ok:false, error:{ code:'dsh-pool-fence/invalid-session', message:'缺少有效的会话 ID。' } }
  const list = typeof agents?.list === 'function' ? agents.list() : []
  let target = typeof agents?.get === 'function' ? agents.get(sessionId) : undefined
  if (!target) target = list.find(a => (a?.id ?? a?.session?.header?.id) === sessionId)
  if (!target) return { ok:false, error:{ code:'dsh-pool-fence/not-found', message:'未找到该会话的活动代理。' } }
  let root = target
  try { if (typeof subagents?.rootOf === 'function') root = subagents.rootOf(target) ?? target } catch { /* admission may not be complete */ }
  const rootId = root?.id ?? root?.session?.header?.id
  if (!rootId) return { ok:false, error:{ code:'dsh-pool-fence/no-root', message:'无法确定会话树的根代理。' } }
  onStop?.(root)
  const ids = new Set()
  try {
    if (typeof subagents?.listDescendants === 'function') {
      const rows = await subagents.listDescendants(rootId, signal ?? new AbortController().signal)
      for (const row of Array.isArray(rows) ? rows : []) { const id = row?.id ?? row?.sessionId; if (id && id !== rootId) ids.add(id) }
    }
  } catch { /* live agents below remain covered */ }
  for (const agent of list) {
    const id = agent?.id ?? agent?.session?.header?.id
    if (!id || id === rootId) continue
    try { if (subagents?.rootOf?.(agent) === root) ids.add(id) } catch { /* foreign or disposed agent */ }
  }
  const stopped = [], failed = []
  for (const id of ids) {
    try { if (typeof subagents?.interrupt !== 'function') throw Error('interrupt unavailable'); subagents.interrupt(id, { kind:'user' }); stopped.push(id) }
    catch (error) { failed.push({ id, message:String(error?.message ?? error) }) }
  }
  let rootStopped = false
  try { if (typeof root.cancel !== 'function') throw Error('cancel unavailable'); root.cancel({ kind:'user' }, { keepInbox:true }); rootStopped = true }
  catch (error) { failed.push({ id:rootId, message:String(error?.message ?? error) }) }
  return { ok:rootStopped && failed.length === 0, value:{ sessionId:rootId, rootStopped, children:stopped.length, stopped, failed } }
}

function json(value, status = 200) {
  return Response.json(value, { status, headers:{ 'cache-control':'no-store' } })
}

export function mountStopAll(ctx, onStop) {
  ctx.inject(['connection'], scope => {
    const connection = scope.get('connection')
    if (typeof connection?.fetch?.register !== 'function') return
    scope.effect(() => connection.fetch.register({
      path: STOP_ALL_PATH,
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: async request => {
        try {
          let body
          try { body = await request.json() } catch { return json({ ok:false, error:{ code:'dsh-pool-fence/bad-json', message:'请求体不是合法 JSON。' } }, 400) }
          const result = await stopSessionTree({ agents: scope.get('agents') ?? ctx.agents, subagents: scope.get('subagents') ?? ctx.subagents, sessionId: body?.sessionId, onStop })
          return json(result, result.ok ? 200 : 400)
        } catch (error) {
          return json({ ok:false, error:{ code:'dsh-pool-fence/stop-failed', message:'停止失败：' + String(error?.message ?? error) } }, 500)
        }
      },
    }), 'dsh-pool-fence: stop-all route')
  })
}
