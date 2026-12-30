icons['学习空间']='M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0 M8 16l2-6 6-2-2 6Z'
let studioData={},currentSession,studioMode='focus',studioCourse='',stars=[],selectedStar=0,studioTasks=[],studioLoaded=false
let lastClip={},studioQueue=Promise.resolve()
const studioCourses=()=>list('course').filter(c=>c.id!==engID&&!c.archived)
const here=()=>stars[selectedStar]
const sessions=()=>Object.values(studioData).filter(s=>s.ended).sort((a,b)=>b.ended-a.ended)
const minutesText=sec=>Math.floor(sec/60)+' 分 '+Math.floor(sec%60)+' 秒'
function saveStudio(x){
 studioData[x.key]=x
 const payload=JSON.parse(JSON.stringify(x))
 studioQueue=studioQueue.catch(()=>{}).then(()=>api('studio/'+x.key,payload,'PUT'))
 return studioQueue
}
async function prepareStudio(){
 const [db,tasks]=await Promise.all([studioLoaded?studioData:api('studio'),api('agenda')])
 const restoring=!studioLoaded;studioData=db;studioLoaded=true;studioTasks=tasks
 currentSession=Object.values(db).find(x=>x.key.startsWith('session-')&&!x.ended)
 if(restoring&&currentSession){pomInit(currentSession).stamp=Date.now();currentSession.paused=true}
 const cs=studioCourses()
 const now=new Date().toTimeString().slice(0,5)
 const scheduled=tasks.find(x=>!x.done&&x.day===today()&&x.start<=now&&x.end>now&&x.course)
 const goal=cs.find(c=>db['route-'+c.id]?.exam>=today())
 if(!cs.some(c=>c.id===studioCourse))studioCourse=[currentSession?.course,scheduled?.course,goal?.id,localStorage.lastCourse,...learning.links.filter(l=>l.done<l.total).map(l=>get(l.id)?.parent),...cs.map(c=>c.id)].find(id=>cs.some(c=>c.id===id))
 buildStars()
}
function buildStars(){
 const old=topics
 stars=[]
 for(const c of studioCourses()){
 const children=rows.filter(x=>x.parent===c.id&&!x.archived)
 topics=Object.entries(learning.paths[c.id]||{}).flatMap(([chapter,v])=>v.map(topic=>({chapter,topic})))
 const history=learning.history.filter(x=>x.course===c.id)
 for(const t of [...(learning.banks[c.id]||[]),...history.flatMap(x=>x.parts.length?x.parts:[x])]){
 if(t.topic&&t.chapter&&!topics.some(y=>y.chapter===t.chapter&&y.topic===t.topic))topics.push({chapter:t.chapter,topic:t.topic})
 }
 addCourseTopics(c,children)
 if(!topics.length)topics.push({chapter:'课程概览',topic:c.title})
 for(const t of topics){
 const same=y=>y.topic===t.topic&&y.chapter===t.chapter
 const hits=history.flatMap(h=>h.parts.filter(same).map(p=>({...p,time:Date.parse(h.created)})))
 const related=children.filter(y=>same(y)||((y.topic||y.title)===t.topic&&!y.chapter)||(!y.topic&&y.chapter===t.chapter))
 const mistakes=related.filter(x=>x.kind==='mistake')
 const runs=sessions().filter(x=>x.course===c.id&&same(x))
 const recent=hits.slice(0,3),count=recent.reduce((n,p)=>n+p.count,0),correct=recent.reduce((n,p)=>n+p.score,0)
 const last=Math.max(0,...hits.map(x=>x.time),...runs.map(x=>x.ended),...mistakes.filter(x=>x.streak>0).map(x=>Date.parse(x.updated)))
 const rate=count?correct/count:0
 const state=last&&Date.now()-last>14*86400000?5:count?(rate<.6?2:rate>=.85&&count>=5?0:1):mistakes.length?2:last||history.some(same)||related.some(x=>learning.links.some(l=>l.id===x.id&&(l.done||l.seconds)))?3:4
 stars.push({...t,course:c.id,index:stars.length,state,related,mistakes,runs,count,correct,rate,last})
 }
 }
 topics=old
 if(here()?.course!==studioCourse)selectedStar=stars.findIndex(t=>t.course===studioCourse)
}
const stateNames=['已掌握','待巩固','易错','学习中','未接触','待回顾'],starColors=['#69edac','#ffce69','#ff8388','#69caff','#c2cddd','#c995ff']
function studioVideo(id,token,seconds,paused){
 if(!currentSession||currentSession.paused||pomInit(currentSession).phase!=="work"||get(id)?.parent!==currentSession.course)return
 const now=Date.now(),delta=(now-lastClip.now)/1000
 if(!paused&&lastClip.token===token&&seconds>lastClip.seconds&&delta<20)currentSession.video+=Math.min(delta,seconds-lastClip.seconds)
 lastClip={token,seconds,now}
}
setInterval(studioPulse,250)
setInterval(()=>{if(currentSession&&!currentSession.paused)saveStudio(currentSession)},15000)
async function visitStudio(mode,course){
 studioMode=mode
 if(course)studioCourse=course
 await go(3)
}
function studioView(){
 queueMicrotask(async()=>{
 const el=$('#studio')
 if(!el)return
 await prepareStudio()
 if(el.isConnected)paintStudio()
 })
 return '<section class="glass" id="studio">正在准备学习内容…</section>'
}
function paintStudio(){
 const el=$('#studio')
 if(!el)return
 if(!studioCourse){el.innerHTML=B('先添加课程','go(1)');return}
 if(studioMode==='focus'&&currentSession)studioCourse=currentSession.course
 if(here()?.course!==studioCourse)selectedStar=stars.findIndex(t=>t.course===studioCourse)
 el.dataset.mode=studioMode;el.innerHTML=`<div class="studioLinks modeBar">${[['focus','专注学习'],['map','知识宇宙'],['route','学习导航'],['log','学习记录']].map(([k,t])=>B(t,`studioMode='${k}';paintStudio()`,studioMode===k?'dark':'')).join('')}
 <select aria-label="学习课程" ${currentSession&&studioMode==='focus'?'disabled':''} onchange="studioCourse=this.value;paintStudio()">${studioCourses().map(c=>`<option value="${c.id}" ${studioCourse===c.id?'selected':''}>${esc(c.title)}</option>`).join('')}</select></div>
 ${({focus:focusView,map:mapView,route:routeView,log:logView})[studioMode]()}`
 if(studioMode==='map')plotStars()
}
function studioTopics(){return stars.filter(t=>t.course===studioCourse)}
function bindTopic(t){
 activeCourse=t.course
 topics=stars.filter(x=>x.course===t.course)
 return topics.indexOf(t)
}
function trainStar(index){
 const t=stars[index],i=bindTopic(t)
 const same=x=>x.chapter===t.chapter&&x.topic===t.topic
 const draft=learning.history.find(h=>h.course===t.course&&h.score==null&&same(h))
 if(draft)return openPaper(draft.id)
 if(learning.banks[t.course]?.some(same))return bankPaper(i)
 quizBox(i)
}
function resources(t){
 const vids=learning.links.filter(l=>get(l.id)?.parent===t.course&&videoBV(get(l.id)?.url))
 const preferred=vids.filter(l=>t.related.some(x=>x.id===l.id))
 const clip=preferred.find(l=>l.done<l.total)||vids.find(l=>l.done<l.total)||preferred[0]
 const related=t.related.filter(x=>x.kind!=='mistake'&&x.id!==clip?.id)
 const due=list('mistake').filter(x=>x.parent===t.course&&(!x.due||Date.parse(x.due)<=Date.now()))
 const errors=[...new Set([...t.mistakes,...due])]
 return deskResources(t,clip,errors,related)
}
async function startStudio(course,index){
 await prepareStudio()
 if(currentSession){
 if(course&&course!==currentSession.course)notify('请先结束当前学习，再切换课程')
 else if(stars[index]&&(stars[index].topic!==currentSession.topic||stars[index].chapter!==currentSession.chapter)){
   if(!confirm('结束并记录当前专注，再开始新知识点？'))return
   await finishFocus()
   return startStudio(course,index)
 }
 return visitStudio('focus',currentSession.course)
 }
 if(course)studioCourse=course
 if(!studioCourse)return go(1)
 if(here()?.course!==studioCourse)selectedStar=stars.findIndex(t=>t.course===studioCourse)
 const t=stars[index]||nextTopic()
 const key='session-'+crypto.randomUUID()
 currentSession={key,course:studioCourse,chapter:t.chapter,topic:t.topic,started:Date.now(),seconds:0,video:0,paused:false,note:'',before:learning.history.filter(h=>h.course===studioCourse&&h.score!==null).map(h=>h.id)}
 pomInit(currentSession);pomSound()
 await saveStudio(currentSession)
 await visitStudio('focus')
}
let previewPoint=-1
function focusView(){
 const x=currentSession
 const t=x?studioTopics().find(t=>t.topic===x.topic&&t.chapter===x.chapter)||here():(stars[previewPoint]?.course===studioCourse?stars[previewPoint]:nextTopic())
 const tasks=studioTasks.filter(a=>!a.done&&(a.course===studioCourse||(!a.course&&a.day===today()))&&(!a.day||a.day<=today()))
 return quietDesk(x,t,tasks)
}
async function studioAnswer(btn){
 const out=$('#studioAnswer'),q=$('#studioAsk').value.trim()
 if(!q)return
 btn.disabled=true;out.textContent='正在思考…'
 try{out.textContent=(await api('ai/send',{transient:true,message:[get(studioCourse).title,currentSession?.topic||stars[previewPoint]?.topic||nextTopic().topic,q].join('\n')})).answer}
 catch(e){out.textContent=e.message}finally{btn.disabled=false}
}
async function studioComplete(id,btn){
 const a=studioTasks.find(a=>a.id===id)
 studioTasks=await api('agenda',[{...a,done:true}]);btn.textContent='✓ '+a.title;btn.disabled=true
 await refresh()
}
function pauseFocus(){pomSound();studioPulse();currentSession.paused=!currentSession.paused;saveStudio(currentSession);pomRender();pomWake()}
async function finishFocus(){
 studioPulse()
 const x=currentSession
 x.paused=true
 await loadStudy()
 const results=learning.history.filter(h=>h.course===x.course&&h.score!==null&&!x.before.includes(h.id))
 x.count=results.reduce((n,h)=>n+h.count,0)
 x.correct=results.reduce((n,h)=>n+h.score,0)
 x.weak=[...new Set(results.flatMap(h=>h.parts.filter(p=>p.score<p.count).map(p=>p.topic)))]
 x.ended=Date.now()
 await saveStudio(x)
 currentSession=null
 await visitStudio('log',x.course)
}
function logView(){
 return sessions().filter(x=>x.course===studioCourse).map(x=>`<article class="unit"><small>${new Date(x.started).toLocaleString()}</small><h3>${esc(x.topic)}</h3>
 ${x.pom?.round?x.pom.round+" 个番茄 · ":""}专注 ${minutesText(x.seconds)} · 视频约 ${minutesText(x.video)} · 答对 ${x.correct}/${x.count} 题
 <p>${x.weak.length?'错题已排入次日复习 · '+esc(x.weak.join('、')):''}</p><p>${esc(x.note)}</p></article>`).join('')||'完成第一次学习后，这里会保留用时、练习结果和笔记。'
}
