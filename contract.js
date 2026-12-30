const string = x => typeof x === 'string' ? x : ''
const normalize = x => string(x).normalize('NFC').replace(/\s+/g,' ').trim()
const marked = /^\s*(?:[-*]\s*)?(?:【(必保|原样|验收)】|\[(必保|原样|验收)\])\s*[:：]?\s*(.+?)\s*$/u
function pinned(message) {
  const values = []
  for (const line of string(message).split(/\r?\n/)) {
    const m = marked.exec(line)
    if (!m) continue
    const item = { kind:m[1] || m[2], value:m[3] }
    if (!values.some(v=>v.kind===item.kind && v.value===item.value)) values.push(item)
    if (values.length > 24) break
  }
  return values
}
function missingPins(source,dest) {
  const have=pinned(dest)
  return pinned(source).filter(p=>!have.some(x=>x.kind===p.kind && x.value===p.value))
}
function containsLiteral(body,value){
  let i=body.indexOf(value)
  while(i>=0){
    const end=i+value.length
    if(!(/^[0-9]/.test(value)&&/[0-9.\-]/.test(body[i-1]||"")) && !(/[0-9]$/.test(value)&&(/[0-9]/.test(body[end]||"")||/^\.\d/.test(body.slice(end,end+2)))))return true
    i=body.indexOf(value,i+1)
  }
  return false
}
function returnCheck(source,reply) {
  const wanted=pinned(source)
  const exact=wanted.filter(p=>p.kind==='原样' && !containsLiteral(string(reply),p.value))
  const tokens=normalize(source).match(/(?<![\w.:-])(?:-?\d+(?:\.\d+)?)\s*(?:ms|s|sec|kg|km|MB|GB|KiB|MiB|GiB|%|秒|分钟|小时|毫秒|元|次|个文件|天|tokens?)(?![a-zA-Z])/giu) || []
  const compact=x=>normalize(x).replace(/\s+/g,"")
  const body=compact(reply)
  const check=[...new Set(tokens.map(compact))].slice(0,12).filter(x=>{
    let i=body.indexOf(x)
    while(i>=0){
      if((!i || !/[0-9.\-]/.test(body[i-1])) && !/[a-zA-Z0-9]/.test(body[i+x.length] || "")) return false
      i=body.indexOf(x,i+1)
    }
    return true
  })
  return {exact,check,marked:wanted.length}
}
function contentOf(message) {
  return Array.isArray(message?.content) ? message.content.filter(c=>c.type==="text").map(c=>string(c.text)).join("") : ""
}
function taskOf(message) {
  if (!['user','agent-message'].includes(message?.source?.kind)) return ''
  return contentOf(message).replace(/^Agent \S+ sent a message:\s*/, '').split('Your final answer is delivered automatically')[0].trim()
}

export { pinned, missingPins, returnCheck, taskOf, contentOf }
