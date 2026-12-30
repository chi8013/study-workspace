function todayPage(){
 const d=new Date()
 queueMicrotask(async()=>{
  const target=$('#todayPage')
  if(!target)return
  await Promise.all([prepareStudio(),loadAgenda()])
  if(!target.isConnected)return
  homeClock();updateToday()
 })
 return `<section class="hero" id="todayPage"><div class="todayHead"><div>
 <small>${d.toLocaleDateString('en-US',{weekday:'long'})} · ${d.toLocaleDateString('en-US',{month:'long',day:'numeric'})}</small>
 <h1>今天，也向前一点。</h1><p>给自己一点时间，专注做好眼前的事。</p></div><div id="todayStats"></div></div>
 <div id="homeClock"></div>
 <div class="line planHeading"><h3>今日学习计划</h3><div>${B('＋ 任务',"agendaOpen('tasks')")}${B('安排时间',"agendaOpen('time')")}${B('查看全部 ›','expandPlans()')}</div></div>
 <div id="todayList"></div>
 <details id="allPlans"><summary>任务清单与日程</summary><div id="agenda"></div>
 <div class="studioLinks">${studyTasks()}${Object.entries(cal).map(([date,y])=>y.exams.map(z=>B(date+'　'+esc(z.title),`show('${z.id}')`)).join('')).join('')}</div></details>
 <div class="weekFoot"><div id="weekStats"></div><div><div class="line"><h3>接下来</h3>${B('查看课表 ›','gotoTab(7)')}</div>
 ${Array.from({length:7},(_,i)=>shift(d,i+1)).flatMap(date=>events(date).map(x=>B(`<small>周${days[date.getDay()]}　${x.start}–${x.end} 节</small> ${esc(x.title)}`,`dateGo('${dayfmt(date)}')`))).slice(0,2).join('')||(term?'未来一周暂无课程':B('导入课表','uploadTable()'))}</div></div>
 <div class="studioLinks">${B('知识宇宙',"visitStudio('map')")}${B('学习导航',"visitStudio('route')")}${B('学习记录',"visitStudio('log')")}</div></section>`
}
function expandPlans(){
 const d=$('#allPlans');d.open=true;d.scrollIntoView({block:'nearest',behavior:'smooth'})
}
function homeClock(){
 const el=$('#homeClock'),x=currentSession
 if(!el)return
 const c=get(x?.course||studioCourse)
 el.innerHTML=`<div><small>FOCUS SESSION</small><h2>${x?esc(x.topic):'准备开始'}</h2>
 <p>${esc(c?.title||'先选一门想学的课程')}</p>
 <div>${x?B(x.paused?'继续':'暂停','pauseFocus()','pomPause')+B('学习空间',"visitStudio('focus')"):B('▶　开始专注',c?'pomSound();startStudio(studioCourse)':'go(1)')}${B('时长','pomSettings()')}${!x&&c?B('选课',"visitStudio('focus')"):''}</div></div>
 <div><button class="pomDigits" title="进入沉浸模式" onclick="pomOpen()"></button><span class="pomLabel">专注模式 · ${pomPrefs.work} 分钟</span></div>`
 if(x)pomRender()
 else pomPaint(el.querySelector('.pomDigits'),{phase:'work',left:pomPrefs.work*60},false)
}
function todayMetrics(){
 if(!$('#todayStats'))return
 const d=new Date(),date=today(),totals={},dates=[]
 for(const x of [...sessions(),...(currentSession?[currentSession]:[])]){
 const key=dayfmt(new Date(x.started))
 totals[key]=(totals[key]||0)+x.seconds
 if(key===date)dates.push(x)
 }
 const duration=n=>n>=3600?(n/3600).toFixed(1)+' h':Math.floor(n/60)+' 分'
 const metric=(v,t)=>`<div><strong>${v}</strong><small>${t}</small></div>`
 $('#todayStats').innerHTML=metric(duration(totals[date]||0),'今日学习')+metric(agendaRows.filter(a=>a.completed_day===date).length,'完成任务')+metric(dates.length,'专注次数')
 const week=Array.from({length:7},(_,i)=>totals[dayfmt(shift(d,i-(d.getDay()+6)%7))]||0)
 let streak=0
 while(totals[dayfmt(shift(d,-streak))]>=60)streak++
 $('#weekStats').innerHTML=`<h3>本周学习　${duration(week.reduce((a,b)=>a+b,0))}</h3><div class="weekBars">${week.map((n,i)=>`<span title="${duration(n)}"><i style="height:${3+n/Math.max(...week,60)*36}px"></i>${'一二三四五六日'[i]}</span>`).join('')}</div><small>连续学习 ${streak} 天 · 每天至少 1 分钟</small>`
}
setInterval(todayMetrics,15000)
function updateToday(){
 todayMetrics()
 const date=today(),now=new Date().toTimeString().slice(0,5)
 const lines=[]
 function push(title,note,label,fn,priority,icon,id){
 lines.push({priority,html:`<div class="todayItem">${id?B('○',`agendaToggle(${id})`,'todayDone','标记完成'):''}<button class="todayRow" onclick="${fn}"><i>${I(icon)}</i><span>${esc(title)}<small>${esc(note)}</small></span><em>${esc(label)}</em>${I('next')}</button></div>`})
 }
 for(const a of agendaRows){
 if(a.done||a.day>date&&!a.source)continue
 const work=get(a.source),running=a.day===date&&a.start<=now&&a.end>now
 if(work&&work.deadline>date&&a.day!==date)continue
 const when=a.day?[a.day!==date?a.day:'',a.start,a.end?'– '+a.end:''].join(' ').trim():''
 const note=[get(a.course)?.title,when,work&&workLabel(work)].filter(Boolean).join(' · ')
 push(a.title,note||'待安排',running?'进行中':a.day&&a.day<date?'已过计划日':a.task?'待完成':'日程',work?`show('${a.source}')`:`agendaEdit(${a.id})`,running?0:work?1:a.day?2:4,'panel',a.task?a.id:null)
 }
 for(const x of events(new Date()))push(x.title,x.room||'今日课程',x.start+'–'+x.end+' 节',`editLesson(${term.lessons.indexOf(x)})`,3,'book')
 if(plan.due)push('到期复习',plan.due+' 张卡片','去复习','practice()',4,'复习')
 const draft=learning.history.find(x=>x.score===null)
 if(draft)push(draft.topic,get(draft.course)?.title||'章节练习','继续答题',`openPaper('${draft.id}')`,4,'错题')
 const clip=learning.links.find(x=>x.done<x.total&&get(x.id)&&videoBV(get(x.id).url))
 if(clip)push(get(clip.id).title,'第 '+(clip.done+1)+' 集 · '+videoTime(clip.seconds),'继续观看',`watchBV('${clip.id}')`,5,'play')
 if(!lines.length)push('英语研习','从一张单词卡开始','去学习','go(5)',6,'英语')
 $('#todayList').innerHTML=lines.sort((a,b)=>a.priority-b.priority).map((x,i)=>i===4?'<details><summary>其余 '+(lines.length-4)+' 项</summary>'+x.html:x.html).join('')+(lines.length>4?'</details>':'')
}
function quietDesk(x,t,tasks){
 const ts=studioTopics(),i=ts.findIndex(y=>y.index===t.index)
 return `${pomPanel(x,t)}
 <div class="quietDesk"><div class="readingPane">${resources(t)}
 <div class="stepFoot">${i>0?B('‹ 上一个',`moveTopic(${ts[i-1].index})`):'<span></span>'}
 <div><progress value="${i+1}" max="${ts.length}"></progress>　${i+1} / ${ts.length}</div>
 ${i+1<ts.length?B('下一个 ›',`moveTopic(${ts[i+1].index})`):'<span></span>'}</div></div>
 <div class="sideTools"><div>${['笔记','待办','答疑'].map((title,i)=>B(I(['book','panel','AI 对话'][i])+title,`openTool(${i})`)).join('')}</div>
 <div hidden><h3>临时笔记</h3>${x?`<textarea rows="10" placeholder="记下思路或疑问…" oninput="currentSession.note=this.value" onchange="saveStudio(currentSession)">${esc(x.note)}</textarea>`:B('开始专注并记笔记',`startStudio(studioCourse,${t.index}).then(()=>openTool(0))`)}</div>
 <div hidden><h3>本次任务</h3>${tasks.map(a=>B('○ '+esc(a.title),`studioComplete(${a.id},this)`)).join('')||'今天暂无待办'}</div>
 <div hidden><h3>随堂答疑</h3><textarea rows="4" id="studioAsk" placeholder="哪里没听懂？"></textarea>${B('发送','studioAnswer(this)')}<small>DeepSeek · 发送课程和问题，按量计费</small><p id="studioAnswer"></p></div></div></div>`
}
function openTool(i){
 const panel=$('.sideTools')
 if(!panel)return
 const open=panel.children[i+1].hidden
 Array.from(panel.children).slice(1).forEach((n,j)=>n.hidden=!open||j!==i)
 panel.parentElement.classList.toggle('expanded',open)
 Array.from(panel.firstElementChild.children).forEach((b,j)=>b.classList.toggle('dark',open&&i===j))
}
function moveTopic(i){
 if(currentSession)return startStudio(studioCourse,i)
 previewPoint=i;selectedStar=i;paintStudio()
}
