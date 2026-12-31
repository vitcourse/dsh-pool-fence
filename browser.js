// Opt-in request broker, not a permission grant. Only native tools can perform actions.
import fs from 'node:fs'
import path from 'node:path'
const names = new Map([['chrome','Google Chrome'],['edge','Microsoft Edge']])
const evidence = /^【视觉证据】(\.scratch\/pool-visual-[a-zA-Z0-9_-]{1,64}\.png)$/u
const exact = (o, keys) => o && Object.keys(o).every(k=>keys.includes(k))
export const approvalCode = name => 'await cua.getCapabilities(); await cua.getApp(' + JSON.stringify(name) + '); inspect("browser selected")'
function validPNG(root, file) {
  try {
    const cwd = root.session.header.cwd
    if (!path.isAbsolute(cwd)) return false
    const base=fs.realpathSync(cwd), target=path.join(base,file)
    if (fs.realpathSync(target)!==target) return false
    const st=fs.lstatSync(target)
    if (!st.isFile() || st.nlink!==1 || st.size>16*1024*1024) return false
    const fd=fs.openSync(target,'r'), sig=Buffer.alloc(8)
    try { return fs.readSync(fd,sig,0,8,0)===8 && sig.toString('hex')==='89504e470d0a1a0a' }
    finally { fs.closeSync(fd) }
  } catch { return false }
}
export function browserBridge(config) {
  let states = new WeakMap()
  const app=()=>names.get(config.browserReview?.get())
  function begin(root) { states.delete(root) }
  function receive(root,msg) {
    const name=app(), src=msg?.source
    if (!name || src?.kind!=='subagent-settled' || src.stopReason!=='completed' || !src.senderSessionId) return false
    const lines=(msg.content||[]).flatMap(b=>b.type==='text'?String(b.text).split(/\r?\n/):[]).map(s=>s.trim())
    const request=lines.includes('【申请浏览器授权】'+name)
    const s=states.get(root) || { images:new Set(), used:false, pending:false }
    if(request && !s.used) s.pending=true
    for(const line of lines){const file=evidence.exec(line)?.[1];if(file && s.images.size<4 && validPNG(root,file))s.images.add(file)}
    states.set(root,s)
    return request
  }
  function visible(root, tool) {
    const s=states.get(root)
    if (!app() || !s) return false
    return tool==='read_image' ? s.images.size>0 : s.pending && (tool==='skill'||tool==='cua_run_code')
  }
  function allow(root,tool,args) {
    if (!visible(root,tool)) return false
    const s=states.get(root)
    if (tool==='skill') return exact(args,['name']) && args.name==='computer-use'
    if (tool==='read_image') return exact(args,['file_path']) && s.images.has(args.file_path) && validPNG(root,args.file_path)
    // Exact program, no substitutions from the worker, shell, URL, navigation or sandbox escalation.
    if (!exact(args,['code','description']) || args.code!==approvalCode(app()) || args.description!=='请求浏览器授权') return false
    s.used=true; s.pending=false; return true
  }
  function guidance(root) {
    const s=states.get(root), name=app()
    if (!s || !name) return ''
    const hints=[]
    if(s.pending) hints.push('【主任授权例外】子代理申请 '+name+'。仅当本任务确需浏览器实测时，先用 skill 加载并遵守 computer-use，再调用 cua_run_code，description 写“请求浏览器授权”，code 必须逐字为：'+approvalCode(name)+'。可能启动浏览器，由 DSH 决定是否询问用户。成功后只补派一次窗口级实测；权限拒绝、工具缺失或无法启动则报告缺证，禁止循环。')
    if(s.used) hints.push('本轮授权调用机会已用。检查实际结果，不等于已授权或实测通过。拒绝后不要重试。')
    if(s.images.size) hints.push('【主任视觉例外】可用 read_image 抽查子代理回执中的 PNG（file_path）：'+[...s.images].join('、')+'。仅核对视觉，不得替代独立验收或真实交互证据。')
    return hints.join('\n')
  }
  function worker() {
    return app() ? '需要真实浏览器时优先在既有权限内测试。仅当 CUA 因 APP_APPROVAL_UNAVAILABLE 无法取得 '+app()+' 时，停止重试，在完成回执单独一行写【申请浏览器授权】'+app()+'，不要 send_message。授权后仅对目标页面做窗口级实测，不使用系统键鼠。若已有真实页面截图，可单行写【视觉证据】.scratch/pool-visual-名称.png（名称只用英文数字、横线或下划线；只读验收不可写文件）。缺少实测证据不能判通过。' : ''
  }
  return { begin, receive, visible, allow, guidance, worker, reset:()=>{states=new WeakMap()} }
}
