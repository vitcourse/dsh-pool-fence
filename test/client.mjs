// A small headless contract test for the browser module. Not a visual desktop test.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

export async function run() {
  let descriptor, index = 0, writes = 0, cells, rejected = false, gate, back
  const hookState = new Map()
  const react = {
    Fragment: 'fragment',
    createElement: (tag, props, ...children) => ({ tag, props: props ?? {}, children: children.flat(Infinity) }),
    useCallback: fn => fn, useSyncExternalStore: (_, get) => get(),
    useState(value) {
      const i = index++
      if (!(i in cells)) cells[i] = value
      return [cells[i], next => { cells[i] = typeof next === 'function' ? next(cells[i]) : next }]
    },
    useEffect(fn, deps) {
      const i = index++
      if (cells[i] !== deps[0]) { cells[i] = deps[0]; fn() }
    },
  }
  const fetchCalls = []
  const fakeFetch = async (url, options) => { fetchCalls.push({ url, options }); return { ok: true, status: 200, json: async () => ({ ok: true, value: { sessionId: 'a', rootStopped: true, children: 2, stopped: ['c1','c2'], failed: [] } }) } }
  vm.runInNewContext(readFileSync(new URL('../client.js', import.meta.url), 'utf8'), {
    window: { __ModuleLoader__: { load(data) { descriptor = data } } },
    fetch: fakeFetch, setTimeout: () => 0, clearTimeout: () => {},
  })
  const rawSrc = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  assert.ok(rawSrc.startsWith('window.__ModuleLoader__.load('), 'client module must register at top level without wrapper statements outside load()')
  const id = 'dsh-pool-fence', menu = 'conversation.input.model.options'
  assert.equal(descriptor.id, id)
  const a = { provider: 'first', model: 'same' }, b = { provider: 'second', model: 'same' }
  const state = { status: 'ready', writable: true, revision: 17, value: { high: [a], low: [b], enabled: true, strategy:'outsource',mode: 'auto' } }
  const snapshots = { [id]: state, subagent: { value: { maxDepth: 1 } },
    'subagent-model-selection-settings': { value: { enabled: true, allowedModels: [b], defaultModel: b } } }
  const entries = new Map(), disposers = [], errors = []
  const ctx = {
    effect(fn) { const cleanup = fn(); disposers.push(cleanup); return cleanup },
    layout: { selectPanel(value) { back = value } },
    slots: {
      inject(name, fn) { return ctx.effect(fn) },
      register(options, component) {
        assert.ok(!entries.has(options.name))
        entries.set(options.name, { options, component })
        return () => entries.delete(options.name)
      },
    },
    configForms: { whileServed: (_, fn) => fn(), get: ns => ({
      getSnapshot: () => snapshots[ns], subscribe: () => () => {},
      async mutate(ops, rev) {
        assert.equal(ns, id)
        if (gate) await gate
        if (rejected || rev !== state.revision) return false
        assert.ok(['low,high', 'mode', 'enabledSessions','integrity','abortStalled','stallMinutes','economyParallel','gatewayRetry','failover','adaptive','strategy','performanceHigh','outsourceLow','outsourceHigh','economyLow','lastLow','lastHigh','browserReview'].includes(ops.map(op => op.path.join('.')).join(',')))
        for (const op of ops) { assert.equal(op.op, 'set'); state.value[op.path[0]] = op.value }
        writes++; state.revision++; return true
      },
    }) },
    remote: { models: { catalog: async () => ({ ok: true, value: {
      groups: [a, b].map(r => ({ id: r.provider, models: [{ id: r.model }] })), failures: [],
    } }) } },
  }
  descriptor.factory(name => { assert.equal(name, 'react'); return react }).apply(ctx)
  assert.deepEqual([...entries.keys()].sort(), [menu, 'sidebar.panellist', 'plugins.bundle.config', 'main', 'conversation.view', 'conversation.session.header.actions'].sort())
  const stopEntry = entries.get('conversation.session.header.actions')
  assert.equal(stopEntry.options.id, id + '-stop-all')
  const icon = entries.get('sidebar.panellist'), main = entries.get('main')
  assert.equal(icon.options.id, id); assert.equal(icon.options.label, '双池智能协作')
  assert.equal(entries.get('conversation.view').options.id, id)
  assert.equal(entries.get('conversation.view').options.label(), '双池编队')
  assert.equal(main.options.key, id); assert.equal(icon.component({ size: 17 }).props.width, 17)
  assert.equal(entries.get(menu).options.id, id); assert.ok(entries.get(menu).options.order > 0)
  function draw(component, props) {
    if (!hookState.has(component)) hookState.set(component, [])
    cells = hookState.get(component); index = 0; return component(props)
  }
  const all = x => typeof x === 'object' && x ? [x, ...x.children.flatMap(all)] : []
  const button = (el, title) => all(el).find(n => n.tag === 'button' && n.children.includes(title))
  const panel = draw(main.component, {})
  button(panel, '返回会话').props.onClick(); assert.equal(back, null)
  const config = entries.get('plugins.bundle.config')
  assert.equal(config.options.key, id); assert.ok(all(panel).some(n => n.tag === config.component))
  const tree = () => draw(config.component, {})
  const group = label => all(tree()).find(n => n.props['aria-label'] === label)
  const modes = () => all(group('协作档位')).filter(n => n.tag === 'button')
  function toggle(sessionId, { child = false, listed = false, locked = false } = {}) {
    const el = draw(entries.get(menu).component, { sessionId, locked,
      useSession: fn => fn({ subagent: child ? {} : null }),
      useSessions: fn => fn({ byId: { [sessionId]: { origin: listed ? 'subagent' : 'user' } } }),
      reportFailure: error => errors.push(error),
    })
    return all(el).find(n => n.props.role === 'switch')?.props
  }
  const checked = sid => toggle(sid)['aria-checked']
  tree(); await new Promise(resolve => setTimeout(resolve, 0))
  assert.match(JSON.stringify(tree()), /未获原生显式选模授权/)
  assert.match(JSON.stringify(tree()), /当前深度为 1/)
  const configToggles=all(tree()).filter(n=>n.props.role==='switch')
  assert.equal(configToggles.length,4)
  assert.ok(configToggles.every(n=>n.props.className==='pf-switch' && typeof n.props['aria-checked']==='boolean'))
  assert.ok(!all(tree()).some(n=>n.props.className==='pf-option')) // consent belongs only in the addressed conversation menu
  const menuView=draw(entries.get(menu).component,{sessionId:'a',useSession:fn=>fn({subagent:null}),useSessions:fn=>fn({byId:{}})})
  const stylesOf=view=>all(view).filter(n=>n.tag==='style').flatMap(n=>n.children).join('\n')
  const menuButton=all(menuView).find(n=>n.props.role==='switch')
  assert.equal(menuButton.tag,'button');assert.equal(menuButton.props['aria-label'],'双池智能协作（本会话）')
  for(const sw of [menuButton,...configToggles]){
    assert.equal(sw.props.type,'button')
    assert.equal(all(sw).filter(n=>n.props.className==='pf-track'&&n.props['aria-hidden']).length,1)
  }
  for(const css of [stylesOf(tree()),stylesOf(menuView)]){
    for(const token of ['html[data-form-glass]', 'var(--fg-a)', 'var(--gem)', 'var(--dsw-alias-bg-base,', 'var(--ssh)', ':focus-visible','prefers-reduced-motion:reduce'])assert.ok(css.includes(token),token)
    assert.match(css,/\.pf-track\{[^}]*width:36px;height:20px;[^}]*border-radius:0/)
    assert.match(css,/aria-checked=true[^}]*\.pf-track::before\{transform:translateX\(16px\)/)
    assert.match(css,/aria-checked=true[^}]*\.pf-track::after\{[^}]*rotate\(-45deg\)/)
    assert.doesNotMatch(css,/border-radius:(?:[4-9]|\d{2,})px|#146b61|#785426/i)
  }
  assert.ok(button(group('first / same'), '高级池').props['aria-pressed'])
  assert.ok(button(group('second / same'), '执行池').props['aria-pressed'])
  button(group('first / same'), '执行池').props.onClick()
  assert.equal(checked('a'), false); assert.equal(checked('b'), false) // legacy enabled ignored
  assert.equal(toggle('child', { child: true }), undefined)
  assert.equal(toggle('child', { listed: true }), undefined)
  assert.ok(toggle('').disabled); assert.ok(toggle('a', { locked: true }).disabled)
  await toggle('a', { locked: true }).onClick(); assert.equal(writes, 0)
  state.writable = false; assert.ok(toggle('a').disabled); state.writable = true
  state.status = 'loading'; assert.ok(toggle('a').disabled); state.status = 'ready'
  let resolve
  gate = new Promise(r => { resolve = r })
  const delayed = toggle('a').onClick()
  assert.ok(toggle('a').disabled); assert.equal(checked('a'), false); assert.equal(checked('b'), false)
  resolve(); await delayed; gate = undefined
  assert.equal(checked('a'), true); assert.equal(checked('b'), false)
  await toggle('b').onClick(); await toggle('a').onClick()
  assert.equal(checked('a'), false); assert.equal(checked('b'), true)
  assert.equal(state.value.enabledSessions.join(), 'b')
  rejected = true; await toggle('b').onClick(); rejected = false
  assert.equal(checked('b'), true); assert.equal(errors.length, 1)
  // A concurrent edit cannot be overwritten by an in-flight Session toggle.
  gate = new Promise(r => { resolve = r })
  const conflict = toggle('c').onClick()
  state.value.enabledSessions = ['b', 'd']; state.revision++
  resolve(); await conflict; gate = undefined
  assert.equal(checked('d'), true); assert.equal(checked('c'), false); assert.equal(errors.length, 2)
  // Mode choices stay collapsed; one click expands them, choosing saves and collapses again.
  const menuFor=(sessionId='a',{child=false,listed=false,locked=false}={})=>draw(entries.get(menu).component,{sessionId,locked,
    useSession:fn=>fn({subagent:child?{}:null}),useSessions:fn=>fn({byId:{[sessionId]:{origin:listed?'subagent':'user'}}}),reportFailure:error=>errors.push(error)})
  const menuMode=()=>all(menuFor()).find(n=>n.tag==='button' && n.props.className==='pf-menu-mode')
  const menuPrefs=()=>all(menuFor()).filter(n=>n.tag==='button' && n.props.className==='pf-pref')
  const menuPref=s=>menuPrefs().find(n=>n.props['aria-label']==='双池模式：'+s)
  const menuGroup=()=>all(menuFor()).find(n=>n.props['aria-label']==='双池选模偏好')
  const sidebarPref=s=>all(group('选模偏好')).find(n=>n.props['aria-label']===s)
  delete state.value.strategy;assert.equal(menuMode().props['aria-label'],'选择双池模式，当前经济模式')
  state.value.strategy='balanced';assert.equal(menuMode().props['aria-label'],'选择双池模式，当前旧平衡')
  assert.ok(!sidebarPref('外包模式').props['aria-pressed']);assert.match(JSON.stringify(tree()),/不自动转发/)
  state.value.strategy='outsource';assert.match(JSON.stringify(menuFor('b')),/原文直达高级池/)
  assert.equal(menuMode().props['aria-expanded'],false);assert.equal(menuMode().props['aria-label'],'选择双池模式，当前外包模式')
  assert.match(JSON.stringify(menuMode()),/模式/);assert.match(JSON.stringify(menuMode()),/外包模式/)
  assert.equal(menuPrefs().length,0);assert.equal(menuGroup(),undefined)
  assert.equal(all(menuFor('child',{child:true})).length,0);assert.equal(all(menuFor('child',{listed:true})).length,0)
  const menuStyles=stylesOf(menuFor())
  for(const token of ['.pf-menu-head{position:relative','.pf-menu-head .pf-menu-mode{position:absolute','.pf-mode-slot{flex:0 0 88px','.pf-menu-mode[aria-expanded=true] .pf-menu-chevron','.pf-menu-prefs button.pf-pref[aria-pressed=true]','.pf-menu-prefs button.pf-pref:focus-visible','var(--pf-accent)'])assert.ok(menuStyles.includes(token),token)
  assert.equal(all(menuFor()).filter(n=>n.props.className==='pf-menu-head').length,1)
  assert.equal(all(menuMode()).filter(n=>n.props.className==='pf-mode-slot').length,0)
  assert.equal(all(menuFor()).filter(n=>n.props.className==='pf-mode-slot').length,1)
  assert.equal(all(menuMode()).filter(n=>n.props.className==='pf-track').length,0)
  await menuMode().props.onClick();assert.equal(menuMode().props['aria-expanded'],true);assert.equal(menuPrefs().length,3)
  assert.equal(menuGroup().props.role,'group');assert.deepEqual(menuPrefs().map(n=>n.children.join('')),['性能模式','外包模式','经济模式'])
  assert.ok(menuPref('外包模式').props['aria-pressed']);assert.ok(!menuPref('性能模式').props['aria-pressed'])
  assert.ok(menuPrefs().every(n=>n.props.type==='button' && n.props.role===undefined))
  let beforePref=writes
  await menuPref('外包模式').props.onClick();assert.equal(writes,beforePref);assert.equal(menuMode().props['aria-expanded'],false);assert.equal(menuPrefs().length,0)
  await menuMode().props.onClick();await menuPref('经济模式').props.onClick()
  assert.equal(state.value.strategy,'economy');assert.equal(writes,beforePref+1);assert.equal(menuMode().props['aria-expanded'],false);assert.equal(menuPrefs().length,0)
  assert.match(JSON.stringify(menuMode()),/经济模式/);assert.ok(sidebarPref('经济模式').props['aria-pressed']);assert.ok(!sidebarPref('外包模式').props['aria-pressed'])
  assert.ok(all(menuFor()).find(n=>n.props.role==='switch') && !all(menuFor()).find(n=>n.props.role==='switch').props['aria-checked'])
  assert.equal(state.value.mode,'auto');assert.equal(JSON.stringify(state.value.low),JSON.stringify([b]))
  await menuMode().props.onClick();await menuPref('性能模式').props.onClick();assert.equal(state.value.strategy,'performance');assert.equal(menuMode().props['aria-expanded'],false)
  assert.match(JSON.stringify(menuMode()),/性能模式/);assert.ok(sidebarPref('性能模式').props['aria-pressed'])
  await menuMode().props.onClick();await menuPref('外包模式').props.onClick();assert.equal(state.value.strategy,'outsource');assert.equal(menuMode().props['aria-expanded'],false)
  assert.match(JSON.stringify(menuMode()),/外包模式/);assert.ok(sidebarPref('外包模式').props['aria-pressed'])
  assert.ok(all(menuFor('a',{locked:true})).find(n=>n.props.className==='pf-menu-mode').props.disabled)
  await all(menuFor('a',{locked:true})).find(n=>n.props.className==='pf-menu-mode').props.onClick();assert.equal(menuPrefs().length,0);assert.equal(state.value.strategy,'outsource')
  await menuMode().props.onClick();const lockedPrefs=all(menuFor('a',{locked:true})).filter(n=>n.props.className==='pf-pref')
  assert.equal(lockedPrefs.length,3);assert.ok(lockedPrefs.every(n=>n.props.disabled))
  await lockedPrefs.find(n=>n.props['aria-label']==='双池模式：经济模式').props.onClick();assert.equal(state.value.strategy,'outsource')
  await menuMode().props.onClick();assert.equal(menuMode().props['aria-expanded'],false)
  state.writable=false;assert.ok(menuMode().props.disabled);state.writable=true
  state.status='loading';assert.ok(menuMode().props.disabled);state.status='ready'
  await menuMode().props.onClick();gate=new Promise(r=>{resolve=r})
  const prefSave=menuPref('经济模式').props.onClick()
  assert.ok(menuPrefs().every(n=>n.props.disabled));assert.equal(all(menuFor()).find(n=>n.props.role==='switch').props.disabled,true)
  assert.equal(state.value.strategy,'outsource');resolve();await prefSave;gate=undefined
  assert.equal(state.value.strategy,'economy');assert.equal(menuMode().props['aria-expanded'],false);assert.match(JSON.stringify(menuMode()),/经济模式/)
  await menuMode().props.onClick();await menuPref('外包模式').props.onClick();assert.equal(state.value.strategy,'outsource')
  await menuMode().props.onClick();const beforeErrors=errors.length;rejected=true;await menuPref('性能模式').props.onClick();rejected=false
  assert.equal(state.value.strategy,'outsource');assert.equal(errors.length,beforeErrors+1);assert.equal(menuMode().props['aria-expanded'],true)
  gate=new Promise(r=>{resolve=r});const stalePref=menuPref('性能模式').props.onClick()
  state.value.strategy='economy';state.revision++;resolve();await stalePref;gate=undefined
  assert.equal(state.value.strategy,'economy');assert.equal(errors.length,beforeErrors+2);assert.equal(menuMode().props['aria-expanded'],true)
  await menuPref('外包模式').props.onClick();assert.equal(state.value.strategy,'outsource');assert.equal(menuMode().props['aria-expanded'],false)
  state.value.adaptive=false;state.revision++
  for (const [i, mode] of ['auto', 'self', 'low', 'high', 'chain', 'auto'].entries()) {
    await modes()[i % 5].props.onClick()
    assert.equal(state.value.mode, mode); assert.ok(modes()[i % 5].props['aria-pressed'])
  }
  rejected = true; await modes()[2].props.onClick(); rejected = false; assert.equal(state.value.mode, 'auto')
  state.value.adaptive=true;state.revision++
  assert.ok(!button(tree(), '保存分组').props.disabled) // only session & mode fields changed
  await button(tree(), '保存分组').props.onClick()
  assert.equal(state.value.high.length, 0); assert.equal(state.value.low.length, 2)
  assert.equal(state.value.enabledSessions.join(), 'b,d')
  button(group('second / same'), '高级池').props.onClick()
  state.value.low = [b]; state.revision++
  assert.ok(button(tree(), '保存分组').props.disabled)
  button(tree(), '放弃修改').props.onClick()
  assert.ok(button(group('second / same'), '执行池').props['aria-pressed'])
  assert.ok(button(tree(), '保存分组').props.disabled)
  const prefs=()=>all(group("选模偏好")).filter(n=>n.tag==="button")
  const pref=s=>prefs().find(n=>n.props["aria-label"]===s)
  const select=s=>all(tree()).find(n=>n.tag==="select" && n.props["aria-label"]===s)
  const change=(s,v)=>select(s).props.onChange({target:{value:v}})
  assert.equal(prefs().length,3);assert.ok(pref("外包模式").props["aria-pressed"])
  await pref("经济模式").props.onClick();assert.equal(state.value.strategy,"economy")
  assert.equal(select("高级池首选"),undefined);assert.equal(state.value.mode,"auto")
  assert.ok(modes()[2].props["aria-pressed"]);assert.ok(modes()[4].props.disabled)
  assert.match(JSON.stringify(tree()),/主模型 A/);assert.match(JSON.stringify(tree()),/最终验收/)
  await modes()[4].props.onClick();assert.equal(state.value.mode,"auto")
  await modes()[1].props.onClick();assert.equal(state.value.mode,"self");assert.ok(modes()[1].props["aria-pressed"])
  assert.match(JSON.stringify(tree()),/0 档禁止派单/)
  await modes()[0].props.onClick();assert.ok(modes()[2].props["aria-pressed"])
  await pref('外包模式').props.onClick();assert.ok(modes()[4].props['aria-pressed']);assert.ok(modes()[2].props.disabled)
  assert.match(JSON.stringify(tree()),/外包：完整任务/);assert.equal(state.value.mode,'auto')
  state.value.adaptive=false;state.revision++;await modes()[4].props.onClick();state.value.adaptive=true;state.revision++
  await pref('经济模式').props.onClick()
  assert.equal(state.value.mode,"chain");assert.ok(modes()[2].props["aria-pressed"])
  await pref("外包模式").props.onClick();assert.ok(modes()[4].props["aria-pressed"])
  state.value.adaptive=false;state.revision++;await modes()[0].props.onClick();state.value.adaptive=true;state.revision++;await pref('经济模式').props.onClick()
  const selected=JSON.stringify([b.provider,b.model])
  assert.ok(select('高级池最后备用'))
  await change('执行池最后备用',selected);assert.equal(state.value.lastLow,selected)
  await change('执行池最后备用','');assert.equal(state.value.lastLow,'')
  await change("执行池首选",selected);assert.equal(state.value.economyLow,selected)
  await pref("性能模式").props.onClick();assert.equal(state.value.strategy,"performance")
  assert.equal(select('执行池首选'),undefined);assert.ok(modes()[3].props['aria-pressed']);assert.ok(select('高级池首选'))

  await pref("外包模式").props.onClick();assert.equal(select("执行池首选").props.value,"")
  await change('执行池首选',selected);assert.equal(state.value.outsourceLow,selected);assert.ok(select('高级池首选'))
  await pref("经济模式").props.onClick();assert.equal(select("执行池首选").props.value,selected)
  rejected=true; await pref("性能模式").props.onClick(); rejected=false;assert.equal(state.value.strategy,"economy")
  assert.ok(pref("经济模式").props["aria-pressed"])
  await pref("外包模式").props.onClick()
  const checks=()=>all(tree()).filter(n=>n.tag==='button' && n.props.role==='switch')
  assert.equal(checks().map(n=>n.props['aria-checked']).join(','),'true,true,true,false')
  await checks()[0].props.onClick();assert.equal(state.value.adaptive,false)
  await checks()[0].props.onClick();assert.equal(state.value.adaptive,true)
  assert.equal(select('中转站 402 接力').props.value,'preferred')
  await change('浏览器授权协作','chrome');assert.equal(state.value.browserReview,'chrome')
  await change('浏览器授权协作','edge');assert.equal(state.value.browserReview,'edge')
  await change('浏览器授权协作','off');assert.equal(state.value.browserReview,'off')
  await change('中转站 402 接力','all'); assert.equal(state.value.gatewayRetry,'all')
  await change('中转站 402 接力','off'); assert.equal(state.value.gatewayRetry,'off')
  await checks()[1].props.onClick(); assert.equal(state.value.failover,false)
  await checks()[2].props.onClick(); assert.equal(state.value.integrity,false)
  await checks()[3].props.onClick(); assert.equal(state.value.abortStalled,true)
  assert.equal(select('执行池并发上限').props.value,'4')
  await change('执行池并发上限','8');assert.equal(state.value.economyParallel,'8')
  await change('执行池并发上限','1'); assert.equal(state.value.economyParallel,'1')
  await change('无进展预警','10')
  assert.equal(state.value.stallMinutes,'10')
  const stopView = draw(stopEntry.component, { sessionId: 'a' })
  const stopButton = all(stopView).find(n => n.tag === 'button' && n.props.className === 'pf-stopall')
  assert.ok(stopButton); assert.equal(stopButton.props['aria-label'], '停止全部智能体')
  const stopLabel = () => { const view = draw(stopEntry.component, { sessionId: 'a' }); return all(view).find(n => n.props.role === 'status').children.join('') }
  assert.equal(stopLabel(), '停止全部')
  await stopButton.props.onClick()
  assert.equal(fetchCalls.length, 1); assert.equal(fetchCalls[0].url, '/api/dsh-pool-fence/stop-all')
  assert.equal(fetchCalls[0].options.method, 'POST'); assert.equal(JSON.parse(fetchCalls[0].options.body).sessionId, 'a')
  assert.equal(stopLabel(), '已停止')
  const emptyView = draw(stopEntry.component, { sessionId: '' })
  assert.ok(all(emptyView).find(n => n.tag === 'button' && n.props.className === 'pf-stopall').props.disabled)
  for (const off of disposers.reverse()) off()
  assert.equal(entries.size, 0)
  return { writes, stopAll:true, menuStrategies:3, menuSynced:true, menuCollapsed:true, theme:true, squareSwitches:5, strategies:3, separatePreferences:true, modeButtons: 5, sessionIsolation: true, staleRejected: true, removed: true }
}
