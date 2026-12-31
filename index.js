import z from '@deepseek-ai/schemastery'
export { apply, inject } from './host.js'
export const name = 'dsh-pool-fence'

const route = z.object({
  provider: z.string().min(1).required(),
  model: z.string().min(1).required(),
})
// Only root IDs explicitly selected in the model menu participate. Ignore legacy enabled.
export const Config = z.object({
  enabledSessions: z.array(z.string().min(1)).default([]).volatile(),
  strategy: z.union(['performance','outsource','economy','balanced']).default('economy').volatile(),
  outsourceHigh: z.string().default('').volatile(),
  outsourceLow: z.string().default('').volatile(),
  performanceHigh: z.string().default('').volatile(),
  performanceLow: z.string().default('').volatile(),
  balancedHigh: z.string().default('').volatile(),
  balancedLow: z.string().default('').volatile(),
  economyHigh: z.string().default('').volatile(),
  lastHigh: z.string().default('').volatile(),
  lastLow: z.string().default('').volatile(),
  economyLow: z.string().default('').volatile(),
  adaptive: z.boolean().default(true).volatile(),
  failover: z.boolean().default(true).volatile(),
  integrity: z.boolean().default(true).volatile(),
  browserReview: z.union(['off','chrome','edge']).default('off').volatile(),
  gatewayRetry: z.union(['preferred','all','off']).default('preferred').volatile(),
  economyParallel: z.union(['1','2','3','4','5','6','7','8','native']).default('4').volatile(),
  stallMinutes: z.union(['3','5','10','20']).default('5').volatile(),
  abortStalled: z.boolean().default(false).volatile(),
  mode: z.union(['auto', 'self', 'low', 'high', 'chain']).default('auto').volatile(),
  high: z.array(route).default([
    { provider: 'openai-codex', model: 'gpt-6.3-astra' },
  ]).volatile(),
  low: z.array(route).default([
    { provider: 'deepseek-account', model: 'deepseek-flash' },
    { provider: 'workbuddy', model: 'kimi-k3.2-flash' },
    { provider: 'workbuddy', model: 'deepseek-v4.1-flash' },
  ]).volatile(),
})
