// Fictional tickets for both standard and minimal DSH tests.
export const simple = ["【难度】简单","【类型】固定执行","【依据】已给定统计规则，只需计算","【目标】统计各等级日志条数","【输入】app.log","【边界】只读该文件","【交付】各等级计数表","【检查】各级之和与有效行数一致"].join("\n")
export const hard = ["【难度】中等","【依据】跨模块接口需要取舍","【目标】设计接口方案","【输入】订单和结算需求","【边界】只读，先列备选，不改仓库","【交付】接口草案与风险","【检查】覆盖成功、取消及异常路径"].join("\n")
export const ordered = simple.replace('【交付】','【步骤1】逐行读取 app.log，剔除空行并按首列等级分组\n【步骤2】各组分别计数，再与非空行总数核对\n【交付】')
export const review = ordered.replace('固定执行','清单核对').replace('统计各等级日志条数','逐项核对告警计数表').replace('【输入】app.log','【输入】app.log 与上一步的计数表').replace('【交付】各等级计数表','【交付】逐项差异、证据和缺失材料')
export const rework = ordered.replace('固定执行','返工').replace('【边界】只读该文件','【边界】仅修改 summary.txt，不改日志').replace('【步骤2】各组分别计数，再与非空行总数核对','【步骤2】仅更新 summary.txt 中有误的计数，并复查总数')
