function neighbors(t){
 const groups=[/cache|虚拟存储|局部性|页表|缓存|内存/i,/流水线|指令|编译|cpu|处理器/i,/sql|数据库|索引|查询|关系代数/i,/网络|路由|协议|tcp|http|子网/i,/神经网络|深度学习|卷积|反向传播/i,/向量|相似度|检索|rag/i,/概率|统计|抽样|均值|方差/]
 return stars.filter(y=>y.course!==t.course&&(y.topic.toLowerCase()===t.topic.toLowerCase()||groups.some(r=>r.test(t.topic)&&r.test(y.topic))))
}
function mapView(){
 const t=here()
 return `<div class="studioGrid"><div><div class="sky"><svg id="orbit" viewBox="-400 -320 800 640"></svg>
 <div class="skytools">${B('−','zoomOrbit(.8)')}${B('＋','zoomOrbit(1.25)')}${B('复位','plotStars()')}</div></div>
 <p>${stateNames.map((n,i)=>`<span style="color:${starColors[i]}">●</span> ${n}　`).join('')}</p>
 <details><summary>滚轮缩放 · 拖动平移 · 状态说明</summary><small>按最近三次练习估计，至少 5 题且正确率达到 85% 记为掌握，低于 60% 记为易错。超过 14 天未练习或复习会提示回顾。</small></details></div>
 <div><select aria-label="选择知识点" onchange="selectStar(+this.value)">${studioTopics().map(y=>`<option value="${y.index}" ${t===y?'selected':''}>${esc(y.chapter+' / '+y.topic)}</option>`).join('')}</select>
 ${B('从这里开始',`startStudio(studioCourse,${t.index})`,'dark')}
 ${neighbors(t).length?'<h3>跨课程关联 · 关键词匹配</h3>'+neighbors(t).map(y=>B(esc(get(y.course).title+' · '+y.topic),`selectStar(${y.index})`)).join(''):''}
 ${resources(t)}</div></div>`
}
function selectStar(i){selectedStar=i;studioCourse=here().course;paintStudio()}
function zoomOrbit(n){
 const g=$('#orbit g')
 g.dataset.scale=Math.min(5,Math.max(.3,+g.dataset.scale*n))
 g.setAttribute('transform',`translate(${g.dataset.x} ${g.dataset.y}) scale(${g.dataset.scale})`)
}
function plotStars(){
 const svg=$('#orbit'),t=here(),nodes=[],edges=[]
 function node(x,y,text,color,action,r){
 nodes.push(`<g transform="translate(${x} ${y})" ${action?`onclick="${action}" style="cursor:pointer"`:''}><title>${esc(text)}</title><circle r="${r+7}" fill="${color}" opacity=".12"/><circle r="${r}" fill="${color}"/><text y="${r+21}" text-anchor="middle" fill="#eff6ff" font-size="16">${esc(text.length>9?text.slice(0,9)+'…':text)}</text></g>`)
 }
 function edge(a,b,c,d,dash=''){edges.push(`<path d="M${a} ${b} L${c} ${d}" stroke="#95cfff" opacity=".45" stroke-dasharray="${dash}"/>`)}
 const units=studioTopics(),chapters=[...new Set(units.map(y=>y.chapter))]
 const h=Math.max(540,units.length*70)
 let pos=-h/2
 node(-300,0,get(studioCourse).title,'#e8faff','',19)
 for(const ch of chapters){
 const items=units.filter(y=>y.chapter===ch),step=h/units.length,cy=pos+items.length*step/2
 edge(-300,0,-110,cy)
 node(-110,cy,ch,'#88baff',`selectStar(${items[0].index})`,12)
 for(const y of items){
 const py=pos+step/2
 edge(-110,cy,90,py)
 node(90,py,y.topic,starColors[y.state],`selectStar(${y.index})`,y===t?16:8)
 if(y===t)neighbors(t).slice(0,4).forEach((z,j)=>{
 const ny=py+(j-1)*74
 edge(90,py,300,ny,'5 6')
 node(300,ny,z.topic,starColors[z.state],`selectStar(${z.index})`,9)
 })
 pos+=step
 }
 }
 svg.innerHTML=`<g data-scale="1" data-x="0" data-y="0">${edges.join('')}${nodes.join('')}</g>`
 zoomOrbit(Math.min(1,540/h))
 svg.onwheel=e=>{e.preventDefault();zoomOrbit(e.deltaY<0?1.12:.89)}
 const g=svg.firstElementChild
 svg.onpointerdown=e=>{let x=e.clientX,y=e.clientY
 svg.onpointermove=a=>{
 if(!a.buttons)return
 svg.setPointerCapture(a.pointerId)
 const ratio=800/svg.clientWidth
 g.dataset.x=+g.dataset.x+(a.clientX-x)*ratio;g.dataset.y=+g.dataset.y+(a.clientY-y)*ratio
 x=a.clientX;y=a.clientY;zoomOrbit(1)
 }}
 svg.onpointerup=()=>svg.onpointermove=null
}
function routePlan(){
 const goal=studioData['route-'+studioCourse]
 if(!goal||goal.exam<today())return []
 const plan=[],units=studioTopics().filter(t=>!goal.scope?.length||goal.scope.includes(t.chapter))
 const strength=t=>t.count?t.rate:0.35
 const weight=t=>(t.state===5?1:.2)+Math.max(0,goal.score/100-strength(t))+(t.mistakes.length?0.35:0)
 const work=units.map(t=>{
 const used=sessions().filter(x=>x.course===studioCourse&&x.started>=goal.since&&x.topic===t.topic&&x.chapter===t.chapter).reduce((n,x)=>n+x.seconds,0)
 return {t,left:Math.max(0,Math.ceil((goal.mode==='快攻'?35:60)*weight(t)-used/60)),weight:weight(t)}
 })
 if(goal.mode!=='基础')work.sort((a,b)=>b.weight-a.weight)
 for(let i=0;i<366;i++){
 const d=shift(local(today()),i),date=dayfmt(d)
 if(date>goal.exam)break
 const used=sessions().filter(x=>x.course===studioCourse&&dayfmt(new Date(x.started))===date).reduce((n,x)=>n+x.seconds,0)
 const jobs=studioTasks.filter(a=>a.day===date&&!a.done&&a.course!==studioCourse&&a.end)
 const booked=jobs.reduce((n,x)=>n+agMinutes(x.end)-agMinutes(x.start),0)
 const lessons=events(d).length
 const available=Math.max(0,Math.floor(goal.budget-used/60-booked-lessons*15))
 let free=available
 const steps=[]
 while(free>0){
 const job=work.find(x=>x.left>0)
 if(!job)break
 const size=Math.min(job.left,free,40)
 steps.push({index:job.t.index,title:job.t.topic,action:goal.mode==='冲刺'?'错题与综合练习':goal.mode==='快攻'?'重点检测':'理解与练习',size})
 free-=size;job.left-=size
 }
 if(free&&units.length){
 const t=units[i%units.length]
 steps.push({index:t.index,title:t.topic,action:date===goal.exam?'考前回顾':'间隔复习',size:Math.min(20,free)})
 }
 plan.push({date,lessons,booked,available,steps})
 }
 plan.shortage=work.reduce((n,x)=>n+x.left,0)
 return plan
}
function nextTopic(){
 const index=routePlan().find(x=>x.steps.length)?.steps[0]?.index
 const ts=studioTopics()
 const clip=learning.links.find(l=>get(l.id)?.parent===studioCourse&&l.done<l.total&&(l.done||l.seconds))
 return stars[index]||ts.find(t=>t.related.some(x=>x.id===clip?.id))||ts.find(t=>[2,5].includes(t.state))||ts.find(t=>t.state===4)||ts[0]
}
function routeView(){
 const c=get(studioCourse),g=studioData['route-'+studioCourse]||{},plan=routePlan()
 return `<h2>学习导航</h2><div class="studioLinks"><input id="goalSentence" style="flex:1;min-width:220px" placeholder="还有 12 天考数据库，每天两小时，目标 85 分">${B('填入目标','readGoal()')}</div><form id="routeForm"  onsubmit="saveRoute(event)">
 <div class="studioLinks"><label>考试日期<input type="date" required min="${today()}" max="${dayfmt(shift(new Date(),365))}" name="exam" value="${g.exam||c.exam||dayfmt(shift(new Date(),12))}"></label>
 <label>每天可用分钟<input name="budget" type="number" min="5" max="900" required value="${g.budget||120}"></label>
 <label>目标分数<input type="number" name="score" min="1" max="100" required value="${g.score||85}"></label>
 <label>路线<select name="mode">${['基础','快攻','冲刺'].map((k,i)=>`<option value="${k}" ${g.mode===k?'selected':''}>${['稳扎稳打','快速突击','冲刺高分'][i]}</option>`).join('')}</select></label></div>
 <details><summary>考试范围 · 默认全部章节</summary>${[...new Set(studioTopics().map(t=>t.chapter))].map(ch=>`<label><input type="checkbox" style="width:auto" name="scope" value="${esc(ch)}" ${g.scope?.includes(ch)?'checked':''}> ${esc(ch)}</label>`).join('')}</details>
 <button class="dark">规划路线</button></form>
 <p>基础路线按章节顺序，突击优先薄弱点并压缩用时，冲刺优先错题。计划按天估算，每门次课预留 15 分钟缓冲，扣除其他定时安排和当天已学时间。练习和专注结束后重新计算。</p>
 ${plan.shortage?`<p>预计还差 ${plan.shortage} 分钟，可增加每日时间或缩小范围。</p>`:''}
 ${plan.map(d=>`<article class="unit"><h3>${d.date===today()?'今天':d.date} · 可用 ${d.available} 分钟</h3>${d.steps.map(s=>`<div class="line"><span>${s.action} · ${esc(s.title)}　${s.size} 分钟</span>${B('开始',`startStudio(studioCourse,${s.index})`)}</div>`).join('')||'无可用时间，学习任务顺延'}</article>`).join('')}`
}
async function saveRoute(e){
 e.preventDefault()
 const f=new FormData(e.target),key='route-'+studioCourse
 await saveStudio({key,exam:f.get('exam'),budget:+f.get('budget'),score:+f.get('score'),mode:f.get('mode'),scope:f.getAll('scope'),since:studioData[key]?.since||Date.now()})
 paintStudio()
}

function readGoal(){
 const text=$('#goalSentence').value.replace(/\s/g,'').replaceAll('两','2').replace(/[一二三四五六七八九十]+/g,v=>{
 const digit=c=>'零一二三四五六七八九'.indexOf(c)
 if(v.includes('十')){let [a,b]=v.split('十');return 10*(a?digit(a):1)+(b?digit(b):0)}
 return digit(v)
 })
 const days=text.match(/(\d+)天/),hours=text.match(/(\d+(?:\.\d+)?)小时/),mins=text.match(/(\d+)分钟/),score=text.match(/(\d+)分(?!钟)/)
 const matches=studioCourses().filter(c=>text.includes(c.title)||text.match(/考([\u4e00-\u9fa5]{2,})/)?.[1]&&c.title.includes(text.match(/考([\u4e00-\u9fa5]{2,})/)[1]))
 if(matches.length===1&&matches[0].id!==studioCourse){studioCourse=matches[0].id;paintStudio();$('#goalSentence').value=text}
 const form=$('#routeForm').elements
 if(days)form.exam.value=dayfmt(shift(new Date(),+days[1]))
 if(hours||mins)form.budget.value=Math.round(60*Number(hours?.[1]||0)+Number(mins?.[1]||0))
 if(score)form.score.value=score[1]
 if(/突击|快攻/.test(text))form.mode.value='快攻'
 if(/冲刺/.test(text))form.mode.value='冲刺'
 notify('请确认课程与目标，点击规划路线')
}
