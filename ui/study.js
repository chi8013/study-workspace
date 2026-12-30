let learning,topics=[],paper
async function loadStudy(){learning=await api('study')}
function studyTasks(){
 let pending=learning.history.filter(x=>x.score===null)
 let media=learning.links.filter(x=>x.done<x.total&&get(x.id))
 return pending.slice(0,3).map(x=>B('继续练习 · '+esc(x.topic),`openPaper('${x.id}')`)).join('')+
 media.slice(0,3).map(x=>B(esc(get(x.id).title)+` · 第 ${x.done+1} 集 · ${videoTime(x.seconds)}`,videoBV(get(x.id).url)?`watchBV('${x.id}')`:`go(1,'${get(x.id).parent}')`)).join('')
}
function studyHub(){
 let courses=list('course').filter(x=>x.id!=engID)
 let c=courses.find(x=>x.id==activeCourse)||courses.find(x=>x.id==localStorage.lastCourse)||courses[0]
 let top=`<div class="line"><h2>课程</h2>${B('＋ 添加课程','quickCourse()','dark')}</div>`
 if(!c)return `<section class="glass">${top}<p>导入课表即可建立课程，也可以只输入课程名。</p>${B('打开课表','go(7)')}</section>`
 localStorage.lastCourse=activeCourse=c.id
 let hist=learning.history.filter(x=>x.course==c.id)
 topics=Object.entries(learning.paths[c.id]||{}).flatMap(([chapter,v])=>v.map(topic=>({chapter,topic})))
 for(let h of [...(learning.banks[c.id]||[]),...hist.filter(a=>a.topic!="随机抽题"),...list("material").filter(a=>a.parent===c.id&&a.topic&&a.chapter)])if(!topics.some(t=>t.topic==h.topic&&t.chapter==h.chapter))topics.push(h)
 let stats=hist.flatMap(h=>h.parts)
 let weak=topics.map((t,i)=>({i,t,last:stats.find(x=>x.chapter==t.chapter&&x.topic==t.topic)})).filter(x=>x.last&&x.last.score<x.last.count).sort((a,b)=>a.last.score/a.last.count-b.last.score/b.last.count)[0]
 let children=rows.filter(x=>x.parent==c.id)
 addCourseTopics(c,children)
 const clips=learning.links.filter(x=>get(x.id)?.parent===c.id)
 queueMicrotask(()=>shelfTab(shelfPages[c.id]??(clips.length?0:1)))
 return `<section class="glass learn">${shelfHead(c,courses,children)}
 <div class="shelfPane" data-page="0"><div class="actions">${B('＋ 视频与链接','linkBox()')}${B('B 站账号','biliAccount()')}</div><div class="filmShelf">
 ${learning.links.filter(x=>get(x.id)?.parent==c.id).map(mediaRow).join('')}
 </div></div><div class="shelfPane" data-page="2"><div class="line"><h3>课程作业</h3>${B('＋ 添加作业','labBox()')}</div>
 ${children.filter(x=>x.kind=='lab').sort((a,b)=>workDue(a).localeCompare(workDue(b))).map(x=>B(esc((x.work_type||'实验')+' · '+x.title+'　'+workLabel(x)),`show('${x.id}')`,'entry')).join('')||'<small>设置截止日期后自动加入首页任务清单，默认提前 3 天、1 天和 1 小时提醒。</small>'}

 </div><div class="shelfPane" data-page="1"><div class="actions">${B('搜题库与导入','bankBox(false)')}${learning.banks[c.id]?B('随机练习','bankPaper(-1)'):''}${B('自选知识点','quizBox(-1)')}</div>
 ${weak?`<p>建议先复习 ${esc(weak.t.chapter+' / '+weak.t.topic)}，最近一次答对 ${weak.last.score}/${weak.last.count}。 ${B('再练一次',learning.banks[c.id]?.some(r=>r.chapter==weak.t.chapter&&r.topic==weak.t.topic)?'bankPaper('+weak.i+')':'quizBox('+weak.i+')')}</p>`:''}
 <div class="line"><h3>章节练习</h3>${B('按课程生成题库','courseQuestions()','dark')}</div>
 <small>从课程资料、作业和错题整理练习范围。视频仅使用标题和笔记。</small>
 ${hasSampler(c)&&!learning.banks[c.id]?.length?B('预览离线基础题 · 10 题','previewSampler()'):''}
 ${topics.map((t,i)=>{
 let stock=learning.banks[c.id]?.find(a=>a.chapter==t.chapter&&a.topic==t.topic);let attempts=hist.flatMap(h=>h.score==null?[h]:h.parts).filter(h=>h.topic==t.topic&&h.chapter==t.chapter), done=attempts.filter(h=>h.score!=null),draft=attempts.find(h=>h.score==null)
 let sum=done.reduce((a,h)=>a+h.count,0),right=done.reduce((a,h)=>a+h.score,0)
 let bad=children.filter(x=>x.kind=='mistake'&&x.chapter==t.chapter&&x.topic==t.topic)
 return `<div class="unit"><div class="line"><div><small>${esc(t.chapter)}${t.origin?' · '+esc(t.origin):''}</small><strong>${esc(t.topic)}</strong><small>${sum?'累计答对 '+right+'/'+sum+' · 错题本 '+bad.length+' 题':learning.offline.includes(t.topic)?'本地练习':'DeepSeek 练习'}</small></div><div>${B('补充题库',`courseQuestions(${i})`)}${B('找视频',`linkBox(${i})`)} ${draft?B('继续答题',`openPaper('${draft.id}')`):stock?B('抽题 · 共 '+stock.size+' 题',`bankPaper(${i})`):B('练 10 题',`quizBox(${i})`)}</div></div>
 ${learning.links.filter(v=>{let m=get(v.id);return m?.parent===c.id&&m.chapter===t.chapter&&m.topic===t.topic}).map(v=>B('相关视频 · '+esc(get(v.id).title)+' '+v.done+'/'+v.total,`shelfTab(0);document.getElementById('video-${v.id}').scrollIntoView({block:'center'})`)).join('')}
 ${bad.length?`<details><summary>查看错题</summary>${bad.map(entry).join('')}</details>`:''}</div>`
 }).join('')||`<p>点击“按课程生成题库”，可根据课程名称拟定章节和知识点。</p><a target="_blank" rel="noopener" href="https://search.bilibili.com/all?keyword=${encodeURIComponent(c.title)}">搜索课程视频</a>`}
 ${hist.length?'<h3>练习记录</h3>':''}${hist.map(h=>B(esc(h.chapter+' / '+h.topic)+' · '+(h.score==null?'未完成':h.score+'/'+h.count)+' · '+h.created.slice(0,10),`openPaper('${h.id}')`)).join('')}
 </div></div></div></section>`
}
function studyForm(title,html,action,save){
 modal(title,`<form id="studyForm">${html}<button class="dark">${action}</button></form>`)
 let form=$('#studyForm')
 form.onsubmit=async e=>{
 e.preventDefault();let button=form.querySelector('button.dark');button.disabled=true;button.textContent='处理中…'
 try{await save(Object.fromEntries(new FormData(form)))}finally{button.disabled=false;button.textContent=action}
 }
}
function quickCourse(){
 studyForm('添加课程','<input name="title" required maxlength="180" placeholder="课程名，例如计算机网络">','添加',async v=>go(1,(await api('items',{...v,kind:'course'})).id))
}
function workDue(x){return (x.deadline||'9999-12-31')+'T'+(x.deadline_time||'23:59')}
function workLabel(x){
 return x.status==='done'?'已完成':!x.deadline?'未设截止日期':(new Date(workDue(x))<new Date()?'已逾期 · ':'')+workDue(x).replace('T',' ')+' 截止'
}
function labBox(type='作业'){
 let id=activeCourse
 studyForm('添加'+type,`<label>类型<select name="work_type"><option>作业</option><option>实验</option></select></label><input name="title" required placeholder="名称"><input name="chapter" placeholder="关联章节（可选）"><label>截止日期<input type="date" name="deadline" required></label><label>截止时间<input type="time" name="deadline_time" value="23:59" required></label>${deadlinePicker()}<textarea name="procedure" placeholder="可选，粘贴老师的要求"></textarea>`,'保存',async v=>{await api('items?parent='+id,{...v,kind:'lab',reminder_minutes:readOffsets()});await go(1,id)})
}
function examBox(){
 let c=get(activeCourse)
 studyForm('考试日期',`<input type="date" name="exam" value="${c.exam||''}">`,'保存',async v=>{
 let x=Object.fromEntries(['kind','title','notes','semester','tags','chapter','archived'].map(k=>[k,c[k]]))
 await api('items/'+c.id+'?version='+encodeURIComponent(c.updated),{...x,exam:v.exam||null},'PUT');await go(1,c.id)})
}
function quizBox(i){
 let t=topics[i]||{},course=activeCourse
 studyForm('知识点练习',`<label>章节<input required name="chapter" maxlength="150" value="${esc(t.chapter)}"></label>
 <label>知识点<input required list="localTopics" name="topic" maxlength="150" value="${esc(t.topic)}"></label><datalist id="localTopics">${learning.offline.map(x=>`<option value="${esc(x)}">`).join('')}</datalist>
 <select name="engine"><option value="local">本地计算题</option><option value="ai" ${learning.offline.includes(t.topic)?'':'selected'}>DeepSeek 出题</option></select>
 <small>本地支持 ${learning.offline.join('、')}。使用 DeepSeek 会发送课程名、章节、知识点和下方摘录，可能产生费用。</small>
 <textarea name="context" maxlength="5000" placeholder="可选，仅 AI 使用。可粘贴一小段课堂笔记">${esc(t.context||'')}</textarea>`,'生成 10 题',async v=>{
 let x=await api('study/quiz',{course,chapter:v.chapter.trim(),topic:v.topic.trim(),ai:v.engine=='ai',context:v.context})
 await loadStudy();if((tab==1||tab==3)&&activeCourse==course)renderPaper(x)
 })
}
async function openPaper(id){renderPaper(await api('study/quiz/'+id))}
function paperSummary(x){
 let results=learning.history.find(h=>h.id==x.id)?.parts||[]
 return results.sort((a,b)=>a.score/a.count-b.score/b.count).map(t=>`<div class="unit">${esc(t.chapter+' / '+t.topic)}　${t.score}/${t.count}　${t.score<t.count?'建议复习':'本次全对'}</div>`).join('')
}
function renderPaper(x){
 D.close();paper=x
 let done=x.score!==null,key='draft:'+x.id,answers=x.answers||JSON.parse(localStorage[key]||'[]')
 P.innerHTML=`<section class="glass learn"><div class="line">${currentSession?B('← 学习空间',`visitStudio('focus')`):B('← 课程',`go(1,'${x.course}')`)}<small>${esc(x.source)}</small></div>
 <h2>${esc(get(x.course).title+' / '+x.chapter+' / '+x.topic)}</h2>
 ${done?`<h3>答对 ${x.score} / ${x.questions.length}</h3>${paperSummary(x)}<p>${x.questions.length-x.score} 道错题已按知识点归档，重复题合并复习。</p>${B('查看复习计划','go(4)')}`:'<p>自动保存本机答题进度</p>'}
 <form id="paper">${x.questions.map((q,i)=>`<fieldset><legend>${done&&q.source?esc(q.chapter+' / '+q.topic+' · '+q.source)+'　':''}${i+1}. ${esc(q.question)}</legend>${q.options.map((o,j)=>`<label><input type="radio" required name="q${i}" value="${j}" ${done?'disabled':''} ${answers[i]===j?'checked':''}> ${'ABCD'[j]}. ${esc(o)}</label>`).join('')}${done?`<p><b>${answers[i]===q.correct?'正确':'答错了，正确答案为 '+'ABCD'[q.correct]}</b>　${esc(q.explanation)}</p>`:''}</fieldset>`).join('')}
 ${done?'':'<button class="dark">交卷并归档</button>'}</form></section>`
 P.scrollTop=0
 let form=$('#paper'),values=()=>x.questions.map((_,i)=>form.elements['q'+i].value===''?null:Number(form.elements['q'+i].value))
 form.onchange=()=>localStorage[key]=JSON.stringify(values())
 form.onsubmit=async e=>{e.preventDefault();if(done)return
 let result=await api('study/quiz/'+x.id+(currentSession?.course===x.course?'?studio=true':''),values());localStorage.removeItem(key)
 await Promise.all([refresh(),loadStudy()]);if(form.isConnected)renderPaper(result)}
}
function coursePicker(id){
 return `<label>导入到课程<select id="targetCourse" name="course">${list('course').filter(c=>c.id!=engID).map(c=>`<option value="${c.id}" ${c.id==id?'selected':''}>${esc(c.title)} ${esc(c.semester)}</option>`).join('')}</select></label>`
}
function linkBox(i=-1){
 let choices=[]
 studyForm('视频与学习链接',coursePicker(activeCourse)+`<label>关联章节与知识点<select id="videoTopic"></select></label>
 <div class="line"><input id="videoQuery" placeholder="搜索 B 站课程">${B('搜索视频','searchBV()')}</div>
 <div id="bvHits"></div>
 <a id="videoSearch" target="_blank" rel="noopener">在 B 站找视频 ↗</a>
 <input name="url" type="url" placeholder="粘贴视频分享链接或网页地址" required>
 <input name="title" maxlength="180" placeholder="可选，名称">
 <label>无法读取分 P 时使用的总集数<input name="total" type="number" min="1" max="5000" value="1"></label>`,'保存',async v=>{
 let t=choices[+select.value]
 let r=await api('study/link',{...v,chapter:t?.chapter||'',topic:t?.topic||''})
 await go(1,v.course);notify(r.existing?'该课程已收藏此链接，保留原进度':r.parsed?'已获取分集':'已加入 '+get(v.course).title)
 })
 let picker=$('#targetCourse'),select=$('#videoTopic'),form=$('#studyForm')
 let aside=document.createElement('section')
 aside.className='bvSidebar'
 aside.append($('#videoQuery').parentElement,$('#bvHits'),$('#videoSearch'))
 form.prepend(aside)
 select.onchange=()=>{
 let q=[get(picker.value).title,choices[+select.value]?.topic].filter(Boolean).join(' ')
 $('#videoQuery').value=q;$('#bvHits').textContent='';$('#videoSearch').href='https://search.bilibili.com/all?keyword='+encodeURIComponent(q)
 $('#videoSearch').textContent='在 B 站搜索「'+q+'」 ↗'
 }
 picker.onchange=()=>{
 let id=picker.value
 choices=Object.entries(learning.paths[id]||{}).flatMap(([chapter,v])=>v.map(topic=>({chapter,topic})))
 for(let t of [...(learning.banks[id]||[]),...learning.history.filter(h=>h.course==id&&h.topic!='随机抽题')])
 if(!choices.some(a=>a.chapter==t.chapter&&a.topic==t.topic))choices.push(t)
 select.innerHTML='<option value="-1">整门课程</option>'+choices.map((t,j)=>`<option value="${j}">${esc(t.chapter+' / '+t.topic)}</option>`).join('')
 if(id==activeCourse&&i>=0)select.value=choices.findIndex(t=>t.chapter==topics[i].chapter&&t.topic==topics[i].topic)
 select.onchange()
 }
 picker.onchange()
 $('#videoQuery').oninput=e=>{$('#videoSearch').href='https://search.bilibili.com/all?keyword='+encodeURIComponent(e.target.value);$('#videoSearch').textContent='打开 B 站搜索页 ↗'}
 $('#videoQuery').onkeydown=e=>{if(e.key=='Enter'){e.preventDefault();searchBV()}}
 form.elements.url.onpaste=e=>{
 let text=e.clipboardData.getData('text/plain'),match=text.match(/https?:\/\/[^\s【】]+/i)
 if(match){e.preventDefault();form.elements.url.value=match[0];if(!form.elements.title.value&&text.startsWith('【'))form.elements.title.value=text.slice(1,text.indexOf('】')).slice(0,180)}
 }
}
function mediaRow(x){
 let m=get(x.id),url
 try{url=new URL(m.url);if(!['https:','http:'].includes(url.protocol))return ''}catch{return ''}
 if(/^(www\.|m\.)?bilibili\.com$/.test(url.hostname)&&x.done<x.total&&(x.pages.length||x.done||x.seconds)){
 url.searchParams.set('p',x.done+1);url.searchParams.set('t',x.seconds)}
 let idx=topics.findIndex(t=>t.chapter===m.chapter&&t.topic===m.topic)
 let bv=videoBV(m.url)
 return `<div class="unit ${bv?'courseVideo':''}" id="video-${x.id}">${bv?courseCover(bv,x,m.title):''}<div><small>${esc([m.chapter,m.topic].filter(Boolean).join(' / '))}</small><a target="_blank" rel="noopener" href="${esc(url.href)}">${esc(m.title)} · ${x.done}/${x.total}</a>
 <small>${esc(x.pages[x.done]?.title||'')} ${x.done==x.total?'已完成':'已看 '+x.seconds+' 秒'}</small>
 ${idx>=0?B('对应练习',learning.banks[m.parent]?.some(t=>t.chapter==m.chapter&&t.topic==m.topic)?`bankPaper(${idx})`:`quizBox(${idx})`):''}${videoBV(m.url)?B(x.done===x.total?'重新观看':'播放',`watchBV('${x.id}')`,'dark'):''}${B('记录进度',`editMedia('${x.id}')`)}${x.done<x.total?B('看完本节',`saveMedia('${x.id}',${x.done+1},0,true)`):''}</div></div>`
}
function editMedia(id){
 let x=learning.links.find(x=>x.id==id)
 studyForm('观看进度',`<label>已完成集数<input name="done" type="number" min="0" max="${x.total}" value="${x.done}" required></label><label>当前集已看秒数<input name="seconds" type="number" min="0" value="${x.seconds}" required></label>`,'保存',v=>saveMedia(id,+v.done,+v.seconds))
}
async function saveMedia(id,done,seconds,finished=false){let r=await api('study/link/'+id,{done,seconds,finished},'PUT');await go(1,get(id).parent);if(r.paper)notify('随堂练习已加入学习任务')}

function offsetText(m){
 return '提前 '+(m%1440===0?m/1440+' 天':m%60===0?m/60+' 小时':m+' 分钟')
}
function offsetChip(m,checked){
 return `<label style="display:flex;align-items:center;gap:6px;margin:0"><input type="checkbox" style="width:17px;height:17px" value="${m}" ${checked?'checked':''}>${offsetText(m)}</label>`
}
function deadlinePicker(values=[4320,1440,60]){
 const opts=[...new Set([10080,4320,1440,180,60,30,...values])].sort((a,b)=>b-a)
 return `<fieldset style="border:1px solid #8885;border-radius:16px;padding:14px"><legend>截止提醒 · 可多选</legend>
 <div id="offsets" style="display:flex;flex-wrap:wrap;gap:12px 20px">${opts.map(m=>offsetChip(m,values.includes(m))).join('')}</div>
 <div class="agbar"><input id="advance" type="number" placeholder="自定义" style="width:105px" onkeydown="if(event.key==='Enter'){event.preventDefault();addOffset()}">
 <select id="advanceUnit" style="width:auto"><option value="1440">天</option><option value="60">小时</option><option value="1">分钟</option></select>
 ${B('添加提醒','addOffset()')}</div><small>全部取消可关闭该项提醒。标记完成后不再提醒。</small></fieldset>`
}
function addOffset(){
 const n=Number($('#advance').value),m=n*Number($('#advanceUnit').value)
 if(!Number.isInteger(n)||m<1||m>525600)return notify('请输入正整数，最多提前 365 天')
 const found=$(`#offsets input[value="${m}"]`)
 if(found)found.checked=true
 else $('#offsets').insertAdjacentHTML('beforeend',offsetChip(m,true))
 $('#advance').value=''
}
function readOffsets(){
 return [...D.querySelectorAll('#offsets input:checked')].map(e=>Number(e.value)).sort((a,b)=>b-a)
}
