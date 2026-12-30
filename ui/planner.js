let agendaRows=[], agendaDay='', drafts=[], agendaMode='', showFinished=false
async function loadAgenda(){
 const target=$('#agenda')
 if(!target)return
 agendaDay ||= today()
 const [data,enabled]=await Promise.all([api('agenda'),api('reminders')])
 target.dataset.alarm=String(enabled)
 if(target.isConnected){agendaRows=data; renderAgenda()}
}
function renderAgenda(){
 if($("#todayList"))updateToday()
 if(!$('#agenda'))return
 const tasks=agendaRows.filter(x=>x.task&&(showFinished||!x.done)).sort((a,b)=>a.done-b.done||workDue(get(a.source)||{}).localeCompare(workDue(get(b.source)||{})))
 const slots=agendaRows.filter(x=>x.day===agendaDay)
 function row(x,timed){
  const course=get(x.course)
  const work=x.source&&get(x.source)
  const note=[work?workLabel(work):'',timed?'':x.day?x.day+' '+x.start:'未排时间',course?.title].filter(Boolean).join(' · ')
  return `<div class="agrow ${x.done?'finished':''}">${B(x.done?'✓':'○',`agendaToggle(${x.id})`,'agcheck','切换完成状态')}
   ${timed?`<time>${x.start}${x.end?' – '+x.end:''}</time>`:''}
   <button class="agt" onclick="${work?`show('${work.id}')`:`agendaEdit(${x.id})`}">${esc(x.title)}<small>${esc(note)}</small></button>
   ${work?B('排时间',`agendaEdit(${x.id})`):''}${course?B('课程',`go(1,agendaFind(${x.id}).course)`):''}</div>`
 }
 $('#agenda').innerHTML=`<section><div class="line"><h3>任务清单</h3>${B('＋ 添加任务',"agendaOpen('tasks')",'dark')}</div>
 ${tasks.map(x=>row(x,false)).join('')||'<p class="quiet">记下要做的事，时间可以稍后再定。</p>'}
 ${B(showFinished?'隐藏已完成':'显示已完成','showFinished=!showFinished;renderAgenda()')}</section>
 <section><div class="line"><h3>时间安排</h3>${B($("#agenda").dataset.alarm==="true"?"到点提醒 · 开":"到点提醒 · 关","toggleAlarm(this)")}${B('安排时间',"agendaOpen('time')",'dark')}</div>
 <div class="agbar">${B(I('prev'),'agendaMove(-1)')}<input type="date" value="${agendaDay}" onchange="agendaDay=this.value||today();renderAgenda()">${B(I('next'),'agendaMove(1)')}${B('今天','agendaDay=today();renderAgenda()')}</div>
 ${slots.map(x=>row(x,true)).join('')||'<p class="quiet">可以只安排起床、吃饭和学习时段。</p>'}</section>`
}
function agendaMove(n){agendaDay=dayfmt(shift(local(agendaDay),n));renderAgenda()}
function agendaFind(id){return agendaRows.find(x=>x.id===id)}
async function agendaToggle(id){
 const x=agendaFind(id)
 agendaRows=await api('agenda',[{...x,done:!x.done}]);if(x.source)await refresh();renderAgenda()
}
function agendaOpen(mode){
 agendaMode=mode;drafts=[]
 const timed=mode==='time'
 modal(timed?'安排时间':'添加任务',`<div class="agform">
 ${timed?`<input type="date" id="agdate" value="${agendaDay}" onchange="agendaContext()"><div id="agcontext"></div>
 <h4>从清单选择任务（可选）</h4><div class="agpending">${agendaRows.filter(x=>x.task&&!x.day&&!x.done).map(x=>`<label><input type="checkbox" value="${x.id}"> ${esc(x.title)}</label>`).join('')||'暂无待安排任务'}</div>`:''}
 <textarea id="agtext" rows="4" placeholder="${timed?'12点午睡，13:30起床，14点到教室学习到18点，然后吃饭。也可以只写几个时间点。':'计组刷 CPU 题、看速成课，数据库练查询优化。手动添加时每行一项。'}"></textarea>
 <small>${timed?'勾选任务后，会在学习时段内分配时间。不勾选可保留整段学习。':'只生成待办，暂不安排时间。'} AI 会将描述、课程名及所选任务发送给 DeepSeek。</small>
 <div class="agbar">${B('AI 生成预览','agendaGenerate(this)','dark')}${B(timed?'手动安排':'按行添加','agendaManual()')}</div>
 <div id="agdrafts"></div></div>`)
 if(timed)agendaContext()
}
function agendaContext(){
 const day=$('#agdate').value
 if(!day)return
 $('#agcontext').textContent=[...events(local(day)).map(x=>x.title+' 第'+x.start+'–'+x.end+'节'),...agendaRows.filter(x=>x.day===day).map(x=>x.start+' '+x.title)].join(' · ')
 for(const x of drafts)x.day=day
}
function agendaSelected(){return Array.from(D.querySelectorAll('.agpending :checked'),n=>agendaFind(+n.value))}
function agendaManual(){
 if(agendaMode==='tasks'){
  const lines=$('#agtext').value.split('\n').map(s=>s.trim()).filter(Boolean)
  drafts.push(...(lines.length?lines:['']).map(title=>({title,task:true})))
  $('#agtext').value=''
 }else{
  const selected=agendaSelected().filter(x=>!drafts.some(y=>y.id===x.id))
  drafts.push(...(selected.length?selected:[{title:'',task:false}]).map(x=>({...x,day:$('#agdate').value})))
 }
 agendaPreview()
}
function agMinutes(t){
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(t))throw Error('时间格式有误，请重新生成')
 return +t.slice(0,2)*60 + +t.slice(3)
}
function agClock(m){return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')}
function agendaAllocate(blocks,selected,day){
 const result=[],free=[]
 const busy=agendaRows.filter(x=>x.day===day).map(x=>[agMinutes(x.start),x.end?agMinutes(x.end):agMinutes(x.start)+1])
 const windows=[]
 for(const x of blocks){
  const s=agMinutes(x.start), e=x.end?agMinutes(x.end):s+1
  if(e<=s)throw Error('时段无效，请明确起止时间')
  if(x.study&&x.end)windows.push([s,e,x])
  else{result.push({...x,day});busy.push([s,e])}
 }
 for(const [s,e,x] of windows.sort((a,b)=>a[0]-b[0])){
  let pos=s
  for(const [a,b] of [...busy,[e,e]].sort((a,b)=>a[0]-b[0])){
   if(b<=pos)continue
   if(a>pos)free.push([pos,Math.min(a,e),x])
   pos=Math.max(pos,b)
   if(pos>=e)break
  }
  busy.push([s,e])
 }
 if(windows.length&&!free.length)throw Error('学习时段已被占用，请换一个时间')
 if(selected.length){
  if(!free.length)throw Error('请写明学习时段，例如 14 点到 18 点学习')
  let i=0
  for(const task of selected){
   while(i<free.length&&free[i][1]-free[i][0]<5)i++
   if(i===free.length)throw Error('空闲时间不足，请减少任务或延长学习时间')
   const slot=free[i],remain=selected.length-selected.indexOf(task)
   const length=Math.min(slot[1]-slot[0],Math.floor(free.slice(i).reduce((n,[a,b])=>n+b-a,0)/remain))
   if(length<5)throw Error('每项任务至少需要 5 分钟')
   result.push({...task,day,start:agClock(slot[0]),end:agClock(slot[0]+length)})
   slot[0]+=length
  }
 }else for(const [a,b,x] of free)result.push({...x,day,start:agClock(a),end:agClock(b)})
 return result.sort((a,b)=>a.start.localeCompare(b.start))
}
async function agendaGenerate(btn){
 const timed=agendaMode==='time',text=$('#agtext').value.trim(),selected=agendaSelected(),day=$('#agdate')?.value
 if(!text||timed&&!day)return notify('请补充计划描述或日期')
 const courses=list('course').map(x=>x.title)
 btn.disabled=true;btn.textContent='正在整理…'
 try{
 const instruction=timed?`为选定日期${day}提取时间线。仅输出 JSON 数组 [{"title":"午睡","start":"12:00","end":"13:30","study":false,"task":false}]。时间为24小时 HH:MM，只有时间点时 end 为空字符串。保留起床、出发、到教室、吃饭等，不重复同一时刻（如到教室并学习合成一段）。普通生活安排和笼统学习 task=false，具体待办 task=true。有勾选任务时不要逐项输出勾选内容，只提供整段可分配学习窗口 study=true，其他项 study=false。无勾选时笼统学习也标 study=true，明确说了多项学习目标则按顺序合理分配时间，每项 task=true。不要编造额外活动。勾选：${JSON.stringify(selected.map(x=>x.title))}`:
 '将描述拆成可执行的独立任务，保留科目、动作与知识点，不加时间，不扩写。只输出 JSON 数组 [{"title":"计组 · CPU 刷题","course":"计算机组成原理"}]。'
 const {answer}=await api('ai/send',{transient:true,message:instruction+' course 只填匹配的完整课程名，否则留空。课程：'+JSON.stringify(courses)+' 用户描述：'+text})
 if(!btn.isConnected||!D.open)return
 if(day!==$('#agdate')?.value||String(selected.map(x=>x.id))!==String(agendaSelected().map(x=>x.id)))throw Error('日期或任务已变化，请重新生成')
 const arr=JSON.parse(answer.slice(answer.indexOf('['),answer.lastIndexOf(']')+1))
 if(!Array.isArray(arr)||!arr.length)throw Error('没有识别到内容，请补充描述')
 const items=arr.map(x=>({title:String(x.title||''),course:list('course').find(c=>c.title===x.course)?.id||'',task:!timed||x.task===true,start:timed?x.start:'',end:timed?x.end||'':'',study:x.study===true}))
 drafts=timed?agendaAllocate(items,selected,day):items
 agendaPreview()
 }catch(e){notify(e instanceof SyntaxError?'没有识别到有效计划，请重试或手动填写':e.message)}
 finally{btn.disabled=false;btn.textContent='AI 生成预览'}
}

function agendaEdit(id){
 agendaMode='edit';drafts=[{...agendaFind(id)}]
 modal('编辑安排','<div class="agform" id="agdrafts"></div>')
 agendaPreview()
}
function agendaPreview(){
 const edit=agendaMode==='edit',time=agendaMode==='time'
 $('#agdrafts').innerHTML=drafts.length?`<h4>${edit?'修改内容':'确认计划 · '+drafts.length+' 项'}</h4>
 ${time?'<small>结束时间可留空。勾选“列入清单”后，两边同步完成状态。课表仅有节次，请自行核对。</small>':''}
 ${drafts.map((x,i)=>`<div class="agedit">
 <div class="agbar"><input aria-label="名称" maxlength="200" ${x.source?'readonly':''} placeholder="名称" value="${esc(x.title)}" oninput="drafts[${i}].title=this.value">
 ${edit?'':B('移除',`drafts.splice(${i},1);agendaPreview()`)}</div>
 ${edit?`<input type="date" value="${esc(x.day)}" onchange="drafts[0].day=this.value">`:''}
 ${time||edit?`<div class="agbar"><input aria-label="开始" type="time" value="${esc(x.start)}" oninput="drafts[${i}].start=this.value">至<input aria-label="结束" type="time" value="${esc(x.end)}" oninput="drafts[${i}].end=this.value">
 <label><input type="checkbox" ${x.source?'disabled':''} ${x.task?'checked':''} onchange="drafts[${i}].task=this.checked">列入清单</label></div>`:''}
 <select ${x.source?'disabled':''} aria-label="关联课程" onchange="drafts[${i}].course=this.value"><option value="">不关联课程</option>${list('course').map(c=>`<option value="${esc(c.id)}" ${x.course===c.id?'selected':''}>${esc(c.title)}</option>`).join('')}</select>
 </div>`).join('')}
 <div class="agbar">${B(edit?'保存修改':time?'保存安排':'加入清单','agendaSave(this)','dark')}
 ${edit?B('取消时间，留在清单',"Object.assign(drafts[0],{day:'',start:'',end:'',task:true});agendaPreview()")+(drafts[0].source?'':B('删除',"this.textContent='确认删除';this.onclick=agendaDelete")) :''}</div>`:''
}
async function agendaDelete(){
 const x=drafts[0]
 agendaRows=await api(`agenda/${x.id}?revision=${x.revision}`,undefined,'DELETE')
 D.close();renderAgenda()
}
async function agendaSave(btn){
 if(agendaMode==='time'&&drafts.some(x=>!x.day||!x.start))return notify('请填写日期和开始时间')
 btn.disabled=true
 try{
 const entries=drafts.map(({study,...x})=>({...x,task:!!x.task,done:!!x.done}))
 if(entries.some(x=>x.source&&x.day&&get(x.source)?.deadline&&x.day+'T'+(x.end||x.start)>workDue(get(x.source))))return notify('安排超过截止时间，请提前或修改截止日期')
 agendaRows=await api('agenda',entries)
 if(entries[0].day)agendaDay=entries[0].day; if(agendaDay!==today()&&$('#allPlans'))$('#allPlans').open=true
 if(btn.isConnected)D.close()
 renderAgenda();notify('已保存')
 }finally{btn.disabled=false}
}

async function toggleAlarm(btn){
 btn.disabled=true
 try{
 const enabled=await api('reminders/'+($('#agenda').dataset.alarm!=='true'),{})
 $('#agenda').dataset.alarm=String(enabled)
 renderAgenda()
 notify(enabled?'将在每项安排开始时弹窗提醒':'已关闭日程提醒')
 }finally{btn.disabled=false}
}
