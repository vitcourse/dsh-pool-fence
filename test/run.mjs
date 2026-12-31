import { result as decisions } from './policy.mjs'
import { run as checkUI } from './client.mjs'
import { createRequire } from 'node:module'

const results = { decisions, client: await checkUI() }
results.fleet = await (await import('./fleet.mjs')).run()
results.control = await (await import('./control.mjs')).run()
results.dispatch = (await import('./dispatch.mjs')).run()
results.recovery = await (await import('./recovery.mjs')).run()
results.relay = await (await import('./recovery.mjs')).runRelay()
results.handoff = await (await import('./handoff.mjs')).run()
results.browser = (await import('./browser.mjs')).run()
results.gateway = await (await import('./gateway.mjs')).run()
results.admission = await (await import('./admission.mjs')).run()
results.effort = await (await import('./effort.mjs')).run()
results.relayHelpers = await (await import('./relay.mjs')).run()
if (process.argv[2]) {
  const { run } = await import('./runtime.mjs')
  const dsh = createRequire(process.argv[2])
  results.runtime = await run(dsh)
  results.loop = await (await import('./loop.mjs')).run(dsh)
  results.outsourceLoop = await (await import('./direct-loop.mjs')).run(dsh)
  results.gatewayLoop = await (await import('./loop.mjs')).run(dsh,true)
  results.minimal = await (await import('./minimal.mjs')).run(dsh)
  results.slots = await (await import('./slots.mjs')).run(dsh)
  results.relayLive = await (await import('./relay-live.mjs')).run(dsh)
}
process.stdout.write(JSON.stringify(results, null, 2) + '\n')
