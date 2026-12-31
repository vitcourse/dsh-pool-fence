import assert from 'node:assert/strict'
import { simple, hard, ordered, review, rework } from './tickets.mjs'
import { adaptiveOn, classify, dispatchGuard, orderExample, verifyExample } from '../dispatch.js'
import { compile, effectiveMode, decide, economyRootAllowed, economyCommonDeny, directorToolBlocked } from '../policy.js'
export function run(){
  let checks=0
  const expect=(value,expected)=>{assert.equal(value,expected);checks++}
  const hi={provider:"A",model:"shared"},lo={provider:"B",model:"shared"}
  const pools=compile({high:[hi],low:[lo]})
  const agent={model:{current:()=>lo},session:{header:{delegationDepth:0}}}
  const exec=(prompt,route,name="subagent",mode="auto",enabled=true)=>dispatchGuard({agent,name,arguments:{prompt,...route}},pools,mode,enabled)
  for(const level of ["中等","复杂","待定"]){
    const p=hard.replace("中等",level)
    expect(classify(p).tier,"high");expect(exec(p,hi),undefined);expect(!!exec(p,lo),true)
    expect(!!exec(p,{},"subagent_fork"),true)
  }
  for(const field of ["难度","目标","依据","输入","边界","交付","检查"]){
    const omitted=simple.split("\n").filter(s=>!s.startsWith("【"+field+"】")).join("\n")
    expect(!!classify(omitted).problem,true);expect(!!exec(omitted,lo),true)
  }
  for(const invalid of ["",null,{},simple+"\n【难度】中等",simple.replace("简单","很容易"),simple.replace("app.log","见上文"),simple.replace("app.log","TBD")])expect(!!classify(invalid).problem,true)
  for(const g of ["设计支付系统架构","调查超时根因","自行选择方案","拆解复杂任务","跨模块重构","design a system"]) {
    const p=simple.replace("统计各等级日志条数",g)
    expect(classify(p).conflict,true);expect(!!exec(p,lo),true);expect(!!exec(p,hi),true)
  }
  for(const g of ["统计术语频率，不要设计系统架构","按设计方案添加一行固定文案","只读检查日志","执行 npm test 并返回退出码"]) {
    const p=simple.replace("统计各等级日志条数",g).replace("app.log","设计架构.md").replaceAll("\n","\r\n")
    expect(classify(p).tier,"low");expect(exec(p,lo),undefined);expect(!!exec(p,hi),true)
  }
  for(const m of ["low","high","self"])expect(adaptiveOn(m,true),false)
  expect(exec(hard,lo,"subagent","auto",false),undefined);expect(exec(simple,lo,"subagent_fork"),undefined)
  expect(!!exec(hard,lo,"subagent","chain"),true);expect(!!exec(simple,hi,"subagent","chain"),true)
  expect(!!exec(simple,{}),true);expect(exec("",{},"subagent_codex"),undefined)
  for (const [profile,targets] of [["performance","high,high,high"],["balanced","low,low,high"]]){
    expect(["固定执行","常规实现","清单核对"].map(type=>classify(simple.replace("固定执行",type),profile).tier).join(","),targets)
    for (const l of ["中等","复杂","待定"]) expect(classify(hard.replace("中等",l),profile).tier,"high")
    expect(!!classify(simple.replace("固定执行","无"),profile).problem,true)
    expect(classify(simple.replace("固定执行","分析判断"),profile).conflict,true)
    expect(classify(simple.replace("统计各等级日志条数","设计接口方案"),profile).tier,"high")
  }
  for (const p of [ordered,review,rework,orderExample,orderExample.replaceAll('\n','\r\n')]) {
    const d=classify(p,'economy');expect(d.tier,'low');assert.ok(d.steps.length>=2)
  }
  for(const level of ['简单','中等','复杂','待定']){expect(classify(ordered.replace('简单',level),'economy').tier,'low')}
  expect(classify(ordered.replace('【类型】固定执行','【类型】模块开发'),'economy').kind,'模块开发')
  const noType=ordered.split('\n').filter(l=>!l.startsWith('【类型】')).join('\n');expect(classify(noType,'economy').kind,'常规实现')
  const blockOrder=['【难度】复杂','【类型】模块开发','【依据】技术路线已定','【目标】实现城堡场景模块','【输入】spec.md 与接口说明','【边界】只写 world.js','【交付】world.js 与自测结果','【要求】1. 构建主城堡与四个圆塔的几何与材质','2. 添加至少六个卫星岛与云层动画','3. 导出 buildWorld 并自测模块加载','【检查】语法检查通过且导出函数可调用'].join('\n')
  const bd=classify(blockOrder,'economy');expect(bd.tier,'low');assert.ok(bd.steps.length>=3)
  for(const field of ['难度','依据','目标','输入','边界','交付','检查']) {
    const p=ordered.split('\n').filter(l=>!l.startsWith('【'+field+'】')).join('\n')
    expect(!!classify(p,'economy').problem,true)
  }
  for(const p of ['', undefined, ordered.replace('步骤2','步骤3'),ordered.replace('步骤1','步骤'),
    ...['按要求执行','检查结果'].map(step=>ordered.replace(/【步骤2】.*/,'【步骤2】'+step)),
    review.replace('只读该文件','可改该文件'),review.replace(/【步骤2】.*/,'【步骤2】修改不匹配项'),
    ordered.replace('统计各等级日志条数','负责最终审核并直接交付用户'),
    ordered.replace(/【步骤1】.*\n【步骤2】.*/,'')]) {
    expect(!!classify(p,'economy').problem,true)
  }
  const vd=classify(verifyExample,'economy');expect(vd.kind,'最终验收');expect(vd.tier,'low');assert.ok(vd.steps.length>=2)
  for(const bad of [verifyExample.replace('只读核对，禁止修改任何交付物；可运行只读测试和截图，临时结果写临时目录','直接修改交付物'),verifyExample.replaceAll('验收结论','结论'),verifyExample.replace(/【要求】.*\n/,'【要求】\n直接修改所有交付物\n'),verifyExample.replace(/【要求】.*\n/,'')])expect(!!classify(bad,'economy').problem,true)
  const deleg=(name,route,prompt=ordered,effort='max')=>dispatchGuard({agent,name,arguments:{...route,prompt,...(effort===undefined?{}:{reasoning_effort:effort})}},pools,'auto',true,'economy')
  // Economy dispatch no longer demands a caller-written reasoning_effort; the host pre-execute
  // hook fills the target model's highest supported effort (or omits it when unsupported).
  expect(deleg('subagent',lo),undefined);expect(!!deleg('subagent',hi),true);expect(!!deleg('subagent_fork',{}),true)
  expect(deleg('subagent',lo,verifyExample),undefined)
  expect(deleg('subagent',lo,ordered),undefined)
  expect(deleg('subagent',lo,ordered,'high'),undefined)
  expect(deleg('subagent',lo,ordered,''),undefined)
  for(const mode of ['auto','chain','high','low']){
    expect(effectiveMode(mode,true,'economy'),'economy');expect(effectiveMode(mode,false,'economy'),mode)
    expect(effectiveMode(mode,true,'balanced'),mode);expect(effectiveMode(mode,true,'performance'),'performance');expect(effectiveMode(mode,true,'outsource'),'outsource')
  }
  expect(effectiveMode('self',true,'economy'),'self')
  const direct = (name,route=lo) => decide({name,agent,arguments:route},pools,{maxDepth:()=>1},'economy')
  for(const name of ['subagent_fork','subagent_codex','subagent_new_provider','send_message','session_send_message','spawn_teammate','workflow','team_task_update','schedule_create'])expect(!!direct(name),true)
  expect(!!direct('subagent',hi),true);expect(!!direct('subagent',{}),true);expect(direct('subagent'),undefined)
  for(const name of ['run_code','cua_run_code','write','edit','apply_patch','str_replace_editor','pwsh','bash','terminal_open','web_search','web_fetch','skill'])expect(economyRootAllowed(name),false)
  for(const name of ['subagent','list_subagent_models','wait_agent','interrupt_agent','timeline_tasks','timeline_pull','ask_user_question','present'])expect(economyRootAllowed(name),true)
  for(const name of ['list_agents','read','read_image','glob','grep','write','edit','pwsh','run_code'])expect(economyRootAllowed(name),false)
  expect(economyCommonDeny.includes('run_code'),false)
  expect(decide({name:'interrupt_agent',agent,arguments:{agent:'worker-1'}},pools,{maxDepth:()=>1},'economy'),undefined)
  const childAgent={model:{current:()=>lo},session:{header:{delegationDepth:1,origin:'subagent',parentSession:'root'}},id:'c1'}
  expect(!!decide({name:'interrupt_agent',agent:childAgent,arguments:{agent:'x'}},pools,{maxDepth:()=>1},'economy'),true)
  for(const name of ['run_code','write','pwsh','cua_run_code']){expect(directorToolBlocked(name,0,'economy'),true);expect(directorToolBlocked(name,1,'economy'),false);expect(directorToolBlocked(name,0,'balanced'),false);expect(directorToolBlocked(name,0,'self'),false)}
  return {checks}
}
