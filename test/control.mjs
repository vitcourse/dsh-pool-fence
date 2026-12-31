import assert from 'node:assert/strict'
import { stopSessionTree, mountStopAll, STOP_ALL_PATH } from '../control.js'

export async function run() {
  const calls = []
  const root = { id:'root', session:{ header:{ id:'root' } }, cancel(cause, options) { calls.push({ cause, options }) } }
  const c1 = { id:'child-1', session:{ header:{ id:'child-1' } } }
  const c2 = { id:'child-2', session:{ header:{ id:'child-2' } } }
  const agents = { get: id => id === 'root' ? root : id === 'child-1' ? c1 : undefined, list: () => [root, c1, c2] }
  const interrupted = []
  const subagents = { rootOf: a => a === root ? root : root, listDescendants: async id => { assert.equal(id, 'root'); return [{ id:'child-1' }, { id:'child-2' }, { id:'deep' }] }, interrupt: (id, authority) => { interrupted.push([id, authority]) } }
  const result = await stopSessionTree({ agents, subagents, sessionId:'root' })
  assert.equal(result.ok, true)
  assert.deepEqual([...result.value.stopped].sort(), ['child-1', 'child-2', 'deep'])
  assert.equal(result.value.rootStopped, true); assert.equal(result.value.children, 3)
  assert.deepEqual(calls, [{ cause:{ kind:'user' }, options:{ keepInbox:true } }])
  assert.ok(interrupted.every(([id, authority]) => id !== 'root' && authority.kind === 'user'))
  const viaChild = await stopSessionTree({ agents, subagents, sessionId:'child-1' })
  assert.equal(viaChild.ok, true); assert.equal(viaChild.value.sessionId, 'root')
  const before = calls.length
  assert.equal((await stopSessionTree({ agents, subagents, sessionId:'' })).ok, false)
  assert.equal((await stopSessionTree({ agents, subagents, sessionId:'missing' })).ok, false)
  assert.equal(calls.length, before)
  const partial = await stopSessionTree({ agents, subagents:{ ...subagents, interrupt: id => { if (id === 'deep') throw Error('busy') } }, sessionId:'root' })
  assert.equal(partial.ok, false); assert.equal(partial.value.rootStopped, true); assert.equal(partial.value.failed.length, 1)
  let route
  const routeCtx = { agents, subagents:{ ...subagents, interrupt: () => {} }, inject(deps, fn) { assert.deepEqual(deps, ['connection']); fn({ get: n => n === 'connection' ? { fetch:{ register: r => { route = r; return () => {} } } } : n === 'agents' ? agents : n === 'subagents' ? routeCtx.subagents : undefined, effect: fn => fn() }) } }
  let cancelled
  mountStopAll(routeCtx, owner => { cancelled = owner })
  assert.equal(route.path, STOP_ALL_PATH); assert.deepEqual(route.methods, ['POST']); assert.equal(route.requestBody, 'buffered')
  const response = await route.fetch({ json: async () => ({ sessionId:'root' }) })
  assert.equal(cancelled.id, 'root')
  assert.equal(response.status, 200); const body = await response.json(); assert.equal(body.ok, true); assert.equal(body.value.sessionId, 'root')
  const bad = await route.fetch({ json: async () => ({ sessionId:'' }) }); assert.equal(bad.status, 400)
  return { stopped:3, rootStopped:true, childResolve:true, invalidRejected:true, partialFailureReported:true, route:STOP_ALL_PATH }
}

