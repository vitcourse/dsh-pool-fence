import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { browserBridge,approvalCode } from '../browser.js'

export function run(){
  const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'pool-visual-'))
  let checks=0
  const ok=v=>{assert.ok(v);checks++}
  const root={session:{header:{cwd}}}, other={session:{header:{cwd}}}
  const gate=browserBridge({browserReview:{get:()=> 'edge'}})
  const msg=(text,stopReason='completed',kind='subagent-settled')=>({source:{kind,stopReason,senderSessionId:'worker'},content:[{type:'text',text}]})
  const ask='【申请浏览器授权】Microsoft Edge', tool='cua_run_code'
  const program={description:'请求浏览器授权',code:approvalCode('Microsoft Edge')}
  const file='.scratch/pool-visual-scene.png', target=path.join(cwd,file)
  const image=f=>gate.allow(root,'read_image',{file_path:f})
  try {
    for (const m of [msg(ask,'error'),msg(ask,'aborted'),msg(ask,'completed','user'),msg(ask+' injected'),msg('【申请浏览器授权】Google Chrome')]) ok(!gate.receive(root,m))
    ok(!gate.visible(root,tool));ok(gate.receive(root,msg(ask)));ok(!gate.visible(other,tool))
    ok(!gate.allow(root,tool,{...program,code:approvalCode('Google Chrome')}))
    ok(!gate.allow(root,tool,{...program,code:program.code+';await import("node:fs")'}))
    ok(!gate.allow(root,tool,{...program,sandbox_permissions:'danger-full-access'}))
    ok(gate.allow(root,tool,program));gate.receive(root,msg(ask));ok(!gate.allow(root,tool,program))
    gate.begin(root);ok(!gate.visible(root,tool));ok(gate.receive(root,msg(ask)))
    gate.reset();ok(!gate.visible(root,tool))
    fs.mkdirSync(path.dirname(target));fs.writeFileSync(target,'not an image')
    gate.receive(root,msg('【视觉证据】'+file));ok(!image(file))
    fs.writeFileSync(target,Buffer.from('89504e470d0a1a0a','hex'));ok(!image(file))
    gate.receive(root,msg('【视觉证据】'+file));ok(image(file));ok(!image('../'+file));ok(!image(path.resolve(target)))
    ok(!image('.scratch/pool-visual-other.png'));ok(!gate.visible(other,'read_image'))
    fs.writeFileSync(target,'changed');ok(!image(file));gate.begin(root);ok(!gate.visible(root,'read_image'))
    return {checks,realModelCalls:0,realBrowserLaunches:0}
  } finally { fs.rmSync(cwd,{recursive:true,force:true}) }
}
