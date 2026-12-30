import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

export async function run() {
  let descriptor, tab, spec
  const code = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  vm.runInNewContext(code.replace('return { apply }','return { load, present, layout, usage, totals, price, verify, MapView, trail, style, apply }').replace('return { inject:', 'return { fleetView, inject:'), {
    window: { __ModuleLoader__: { load(m) { descriptor=m } } }
  })
  const react={createElement:(tag,props,...children)=>({tag,props:props||{},children:children.flat(Infinity)}),
    useState:v=>[v,()=>{}],useId:()=>':test:',useRef:v=>({current:v}),useEffect:()=>{}}
  const plugin = descriptor.factory(n=>{ assert.equal(n,'react'); return react }).fleetView
  const expert = {provider:'expert',model:'shared'}, worker={provider:'worker',model:'shared'}
  const pools={high:[expert],low:[worker]}
  const agents={
    r: [{id:'a',name:'alpha',label:'review'}, {id:'b',name:'beta'}, {id:'x',name:'external',mode:'external'}],
    a: [{id:'c',name:'code'}], b:[], c:[{id:'r',name:'cycle'}]
  }
  const state={byId:{},projectionsBySession:{}}
  for(const id of Object.keys(agents)) {
    const modelSelection=id==="b"?{next:worker}:{lastUsed:id==="a"?expert:worker}
    state.projectionsBySession[id]={values:{subagentCatalog:agents[id],modelSelection}}
  }
  const reads=[], sessions={list:{getSnapshot:()=>state},refreshProjections:async id=>reads.push(id)}
  const details={
    r:{messages:[{from:'x',kind:'settled',summary:'External failed',diagnostic:'quota'}]},
    a:{messages:[{from:'r',kind:'relay',text:'keep 500 ms'},{from:'c',kind:'settled',report:'ParserError: failed'}]},
    c:{messages:[{from:'b',kind:'relay',text:'wrong sender'},{from:'a',kind:'relay',text:'work'}]}, b:{messages:[]}
  }
  const read=async (arg,_signal,endpoint)=>endpoint==="heads"?{r:{head:{costRead:{ready:true,usd:0.004}}},c:{head:{costRead:{ready:false,usd:0.22}}}}:arg.summary ? {rootId:"r",detail:details.r} : {rows:details}
  const ok=new AbortController()
  const data=await plugin.load(sessions,'r',ok.signal,read)
  assert.equal(reads.join(','),'r,a,b,c')
  assert.equal(data.nodes.length,5)
  const view=(filter='全部',q='')=>plugin.present(data,state,new Map([['b',{running:true}]]),pools,filter,q)
  const t=view().rows
  assert.equal(t.get('a').tier,'高级池'); assert.equal(t.get('c').tier,'执行池')
  assert.equal(t.get('b').tier,'待识别'); assert.equal(t.get('b').active,true)
  assert.equal(t.get('a').chat.brief,'keep 500 ms'); assert.equal(t.get('c').chat.brief,'work')
  assert.equal(t.get('c').hint,true);assert.equal(t.get('c').status,'已收回执')
  assert.equal(t.get('x').tier,'外部');assert.equal(t.get('x').failed,true)
  assert.equal(view('待核对').show.size,4); assert.equal(view('执行池','code').show.size,3)
  const layout=plugin.layout(view(),new Set())
  assert.equal(layout.wires.length,4);assert.equal(layout.depth,2)
  const walk=n=>n?.tag?[n,...n.children.flatMap(walk)]:[]
  const nodes=walk(plugin.MapView({model:view(),filtered:false}))
  const edges=nodes.filter(n=>n.tag==='path' && n.props.markerEnd).map(n=>n.props)
  assert.equal(edges.length,layout.wires.length)
  assert.ok(edges.every(e=>/^M[\d.]+ [\d.]+H[\d.]+(?:V[\d.]+H[\d.]+)?$/.test(e.d) && e.stroke==='var(--pf-wire)'))
  assert.ok(edges.some(e=>e.d.includes('V')));assert.ok(edges.some(e=>e.strokeDasharray))
  for (const token of ['.pfleet .expert{--pf-tone:var(--pf-accent)}','.pfleet .worker{--pf-tone:var(--pf-other)}','html[data-form-glass]','var(--dsw-alias-label-primary,'])assert.ok(plugin.style.includes(token),token)
  assert.doesNotMatch(plugin.style,/border-radius:(?:[4-9]|\d{2,})px|#7751ad|#c5a6ff/i)
  assert.equal(plugin.layout(view(),new Set(["a"])).boxes.length,4)
  assert.equal(plugin.layout(view("执行池"),new Set()).wires.length,2)
  assert.equal(plugin.trail(t.get("c"),view()).map(n=>n.id).join("/"),"r/a/c")
  for(const one of layout.boxes)for(const two of layout.boxes){
    if(one!==two && one.x===two.x)assert.ok(Math.abs(one.y-two.y)>=148)
  }
  assert.equal(t.get("r").usage.usd,0.004);assert.equal(t.get("c").usage.usd,null)
  const p=state.projectionsBySession.b.values
  p.tokenUsage={uncachedInputTokens:300,outputTokens:50,cacheReadTokens:110,cacheWriteTokens:40}
  p.subagentTiming={active:{since:data.stamp-350000,through:data.stamp-320000},settledMs:25}
  const updated=view().rows
  assert.equal(updated.get("b").usage.tokens,500);assert.equal(updated.get("b").usage.slow,true)
  assert.equal(updated.get("b").usage.elapsed,350025);assert.equal(updated.get("x").usage.tokens,null)
  const cost=plugin.totals([...updated.values()],"usd");assert.equal(cost.coverage,1);assert.equal(cost.value,0.004)
  assert.equal(plugin.totals([...updated.values()],"tokens").value,500);assert.equal(plugin.price(null),"未计价")
  assert.equal(plugin.verify(updated.get("b"),{brief:"【原样】rev7",report:"rev6",sent:[]}).alert,true)
  assert.equal(plugin.verify(updated.get("b"),{brief:"只用 5ms",report:"15ms",sent:[]}).alert,true)
  assert.equal(plugin.verify(updated.get("b"),{brief:"只用 5ms",report:"5 ms",sent:[]}).alert,false)
  assert.equal(t.get("c").grade,null) // never invent a grade for an old conversation
  const original=details.c.messages[1].text
  details.c.messages[1].text="【难度】简单\n【依据】输入规则确定\n【目标】列出文件\n【交付】文件清单\n【检查】条目数量相符"
  details.c.messages.push({from:"a",kind:"mailbox",text:"补充问题",seq:8})
  const previous=details.a.messages[1].report
  details.a.messages[1].report="【需上级判断】缺文件"
  const child=view().rows.get("c")
  assert.equal(child.grade.level,"简单");assert.equal(child.grade.why,"输入规则确定");assert.equal(child.ask,true)
  assert.equal(view("全部","输入规则确定").show.size,3)
  details.c.messages[1].text=(await import('./tickets.mjs')).review
  const order=view().rows.get('c').grade
  assert.equal(order.steps.length,2);assert.equal(order.kind,'清单核对');assert.match(order.scope,/只读/)
  assert.equal(view('全部','剔除空行').show.size,3)
  details.c.messages.pop();details.c.messages[1].text=original;details.a.messages[1].report=previous
  const offline=await plugin.load(sessions,'r',ok.signal,async()=>null)
  assert.equal(offline.nodes.length,5);assert.equal(offline.linked,false)
  ok.abort();await assert.rejects(plugin.load(sessions,'r',ok.signal,read))
  state.projectionsBySession.r.values.subagentCatalog=Array.from({length:99},(_,i)=>({id:`e-${i}`,mode:"external"}))
  const limited=await plugin.load(sessions,'r',new AbortController().signal,async()=>null)
  assert.equal(limited.nodes.length,65);assert.ok(limited.limited)
  plugin.apply({sessions,configForms:{get:()=>({})},slots:{inject:(n,f)=>f(),register:(s,c)=>{spec=s;tab=c}}})
  assert.equal(spec.name,'conversation.view');assert.equal(spec.label(),'双池编队');assert.equal(typeof tab,'function')
  return {svg:true,theme:true,orthogonal:true,grades:true,escalation:true,coverage:true,filters:true,cost:true,markers:true,tree:true,rawMessages:true,external:true,abort:true,bounded:true,fallback:true}
}
if (import.meta.main) run().then(result => process.stdout.write(JSON.stringify(result)+"\n"))
