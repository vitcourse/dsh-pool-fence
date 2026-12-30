import assert from 'node:assert/strict'
import { MAX_RELAYS, relayDepth, touchedFiles, progressDigest, buildRelayPrompt, originalTask, relayName, relayNotice } from '../relay.js'

export async function run(){
  let checks=0
  const eq=(a,b)=>{assert.deepEqual(a,b);checks++}
  eq(MAX_RELAYS,3)
  eq(relayDepth('普通工单'),0)
  eq(relayDepth('【双池接力 · 第1棒】\n内容'),1)
  eq(relayDepth('【双池接力·第2棒】【双池接力 · 第1棒】'),2)
  eq(relayDepth(null),0)

  const events=[
    {type:'tool/call',data:{name:'write',arguments:JSON.stringify({file_path:'src/a.js'})}},
    {type:'tool/call',data:{name:'edit',arguments:{path:'src/b.js'}}},
    {type:'tool/call',data:{name:'apply_patch',arguments:'*** Begin Patch\n*** Update File: src/c.js\n@@\n*** Add File: docs/d.md\n+hi\n*** End Patch'}},
    {type:'tool/call',data:{name:'pwsh',arguments:'{"command":"rm -rf"}'}},
    {type:'tool/call',data:{name:'write',arguments:'not json'}},
    {type:'tool/call',data:{name:'write',arguments:JSON.stringify({file_path:'src/a.js'})}},
  ]
  eq(touchedFiles(events),['src/a.js','src/b.js','src/c.js','docs/d.md'])
  eq(touchedFiles([]),[])
  eq(touchedFiles(null),[])

  const task='【难度】复杂\n【类型】模块开发\n【目标】实现模块\n【要求】\n1. 写 a.js\n2. 自测\n【检查】node --check 通过'
  const prompt=buildRelayPrompt({task,oldName:'renderer',oldLabel:'Render module',depth:2,digest:{steps:86,calls:120,files:['a.js','b.js'],lastText:'已完成几何部分',reason:'402 积分已耗尽',routeLabel:'workbuddy/kimi-k3.2-flash'}})
  assert.match(prompt,/【双池接力 · 第2棒】/);checks++
  assert.match(prompt,/renderer/);checks++
  assert.match(prompt,/已触及文件：a\.js、b\.js/);checks++
  assert.match(prompt,/已完成几何部分/);checks++
  assert.match(prompt,/402 积分已耗尽/);checks++
  assert.equal(relayDepth(prompt),2);checks++
  assert.ok(prompt.includes('=== 原工单开始 ===\n'+task+'\n=== 原工单结束 ==='));checks++
  // A relay child that exhausts again carries the nested marker; the original order must survive intact.
  eq(originalTask(prompt),task)
  eq(originalTask(task),task)
  const second=buildRelayPrompt({task:originalTask(prompt),oldName:'renderer-r2',oldLabel:'Render module · 接力',depth:3,digest:{steps:12,calls:20,files:['a.js'],lastText:'',reason:'额度耗尽',routeLabel:'x/y'}})
  assert.equal(relayDepth(second),3);checks++
  assert.equal(originalTask(second),task);checks++
  assert.ok(!second.includes('=== 原工单开始 ===\n【双池接力'));checks++

  // Names: lower-case, 1-32 chars, leading letter, unique suffix, path aware.
  const n1=relayName('renderer',2);assert.match(n1,/^[a-z][a-z0-9-]{0,31}$/);checks++;assert.ok(n1.endsWith('-r2'));checks++
  const n2=relayName('very-long-agent-name-that-exceeds-limit',3);assert.ok(n2.length<=32);checks++;assert.match(n2,/^[a-z][a-z0-9-]{0,31}$/);checks++
  const n3=relayName('lead/branch/Worker_One',1);assert.match(n3,/^[a-z][a-z0-9-]{0,31}$/);checks++;assert.ok(n3.includes('worker-one'));checks++
  eq(relayName('X',1),'x-r1')
  eq(relayName('9lives',1),'r-9lives-r1')
  eq(relayName('',1),'relay-r1')
  eq(relayName(null,1),'relay-r1')
  const n4=relayName('renderer',1,'-b');assert.ok(n4.endsWith('-r1-b'));checks++;assert.ok(n4.length<=32);checks++
  assert.notEqual(relayName('renderer',1),relayName('renderer',2));checks++

  // Notice shapes
  const ok=relayNotice({oldName:'renderer',newName:'renderer-r1',depth:1,route:'workbuddy/deepseek-v4.1-flash',reason:'402 额度',started:true})
  eq(ok.source.kind,'dsh-pool-relay');assert.match(ok.content[0].text,/拉起新的接力子代理/);checks++;assert.match(ok.content[0].text,/renderer-r1/);checks++;assert.match(ok.content[0].text,/不要重派原工单/);checks++
  const bad=relayNotice({oldName:'renderer',newName:'',depth:1,route:'无可用同池路由',reason:'402 额度',started:false})
  assert.match(bad.content[0].text,/未能自动拉起接力子代理/);checks++;assert.match(bad.content[0].text,/报告阻塞/);checks++

  // Digest from a fake agent session
  const rows=[{type:'step/start',data:{step:5}},{type:'step/start',data:{step:6}},{type:'tool/call',data:{name:'write',arguments:JSON.stringify({file_path:'z.js'})}},{type:'assistant/message',data:{message:{content:[{type:'text',text:'done half'}]}}}]
  const dg=progressDigest({session:{ownEvents:()=>rows}},'w','L',{code:'PI_AI_ERROR',message:'402: 积分已耗尽\nmore'},'p/m')
  eq(dg.steps,6);eq(dg.calls,1);eq(dg.files,['z.js']);eq(dg.lastText,'done half');assert.match(dg.reason,/PI_AI_ERROR/);checks++;assert.ok(dg.reason.length<=240);checks++
  const dg2=progressDigest(null,'w','',undefined,'x')
  eq(dg2.steps,0);eq(dg2.calls,0);eq(dg2.files,[]);eq(dg2.reason,'模型额度耗尽')
  return {checks}
}
