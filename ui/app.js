const $=s=>document.querySelector(s),D=$('dialog'),P=$('main'),esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
let icons={首页:'M3 10L12 3L21 10V21H15V14H9V21H3Z',课程:'M3 4Q8 3 12 6Q16 3 21 4V20Q16 19 12 21Q8 19 3 20ZM12 6V21',错题:'M5 3H19V21L12 16L5 21ZM10 8L14 12M14 8L10 12',实验:'M8 3H16M10 3V10L4 20Q4 21 6 21H18Q20 21 20 20L14 10V3M8 14H16',复习:'M3 11A9 9 0 1 1 5 18M3 5V11H9M12 7V12L15 14',英语:'M2 18L8 4L14 18M4 14H12M21 10V18M21 14A3 4 0 1 0 15 14A3 4 0 1 0 21 14','AI 对话':'M4 17Q2 15 2 11A10 8 0 1 1 12 19H9L4 22ZM8 11H8.1M12 11H12.1M16 11H16.1',plus:'M12 4V20M4 12H20',go:'M4 12H20M13 5L20 12L13 19',search:'M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10M15 15L21 21',settings:'M2 7H6M10 7H22M2 17H14M18 17H22M10 7A2 2 0 1 1 6 7A2 2 0 1 1 10 7M18 17A2 2 0 1 1 14 17A2 2 0 1 1 18 17',play:'M6 3L20 12L6 21Z',close:'M6 6L18 18M6 18L18 6'}
const I=k=>`<svg viewBox="0 0 24 24"><path d="${icons[k]}" stroke="currentColor" stroke-width="1.8" fill="${k=='play'?'currentColor':'none'}" stroke-linejoin="round" stroke-linecap="round"/></svg>`
const B=(t,f,c='',tip='')=>`<button type=button title="${tip}" class="${c}" onclick="${f}">${t}</button>`
let rows=[],plan,cal,ai,tab=0,mode=0,thread='',busy=false,timer,activeCourse='',selectedDay=0,engID
let names=['首页','课程','错题','学习空间','复习','英语','AI 对话']
function notify(t){clearTimeout(timer);let n=$('#toast');(D.open?D:document.body).append(n);n.textContent=t;n.style.display='block';timer=setTimeout(()=>{n.style.display='none';document.body.append(n)},3500)}
window.onunhandledrejection=e=>notify(e.reason.message||'操作失败')
async function api(url,body,method=body===undefined?'GET':'POST'){
 let file=body instanceof FormData
 let r=await fetch('/'+url,{method,headers:file?{}:{'Content-Type':'application/json'},body:file?body:JSON.stringify(body)})
 if(!r.ok){let x=await r.json();throw Error(typeof x.detail=='string'?x.detail:x.detail?.[0]?.msg||'请求失败')}
 return r.json()
}
function modal(t,h){if($('#toast'))document.body.append($('#toast'));D.innerHTML=`<div class="line"><h2>${t}</h2>${B(I('close'),'D.close()')}</div>`+h;D.showModal()}
function get(id){return rows.find(x=>x.id==id)}
function list(k){return rows.filter(x=>x.kind==k)}
function english(x){return x.kind=='card'&&x.tags?.includes('英语研习')}
async function refresh(){
 let [a,b,c,d]=await Promise.all([api('items?limit=500'),api('plan?limit=500'),api('calendar?days=7'),api('ai')])
 let all=a.items;while(all.length<a.total){let z=await api('items?limit=500&offset='+all.length);if(!z.items.length)break;all.push(...z.items)}
 rows=all;plan=b;cal=c;ai=d;engID=list('course').find(x=>x.tags?.includes('英语研习'))?.id
}
async function go(i=tab,course=''){
 D.close();tab=i;activeCourse=course;await Promise.all([refresh(),loadTerms(),loadStudy()]);draw()
}
function draw(){bar();P.innerHTML=[home,studyHub,()=>library('mistake'),studioView,reviews,eng,chat,schedule][tab]();if(tab==6)loadChat();P.scrollTop=0}
const fields={course:'semester exam',material:'category url topic',mistake:'topic question cause answer solution source',lab:'work_type objective procedure deadline deadline_time status conclusion',run:'command parameters metrics code log issue solution',card:'topic question answer'}
const labels={title:'标题',semester:'学期',exam:'考试日期',category:'资料类型',url:'链接',topic:'知识点',question:'题干',cause:'出错原因',answer:'答案',solution:'解法',source:'来源',objective:'目标',procedure:'要求与步骤',work_type:'类型',deadline_time:'截止时间',deadline:'截止日期',status:'进度',conclusion:'结论',command:'运行命令',parameters:'参数 JSON',metrics:'指标 JSON',code:'代码',log:'输出',issue:'问题',notes:'笔记',tags:'标签，用逗号隔开',chapter:'章节'}
const types={course:'课程',material:'资料',mistake:'错题',lab:'课程作业',run:'运行',card:'记忆卡'}
function newMenu(){modal('新建',`<div class="stack">${Object.keys(types).filter(k=>!['lab','run'].includes(k)).map(k=>B(types[k],`editor('${k}')`)).join('')}${B('英语背诵内容','editEn()')}</div>`)}
function entry(x){return `<button class="entry line" onclick="show('${x.id}')"><div><small>${types[x.kind]} · ${esc(x.kind=='mistake'?[get(x.parent)?.title,x.chapter,x.topic].filter(Boolean).join(' / '):x.topic||x.chapter||get(x.parent)?.title||x.semester||'未分组')}</small><h3>${esc(x.title)}</h3>${x.snippet?esc(x.snippet):''}</div>${I('go')}</button>`}
function courseNames(){return [...new Set((term?.lessons||[]).map(x=>x.title.split('[实]').pop().split('-')[0]))].filter(t=>!list('course').some(y=>y.title==t))}
function fromSchedule(i){editor('course','','',{title:courseNames()[i],semester:term.name})}
function library(k){let items=rows.filter(x=>(x.kind==k||(k=='course'&&x.kind=='material'))&&(!activeCourse||x.course==activeCourse))
return `<section class="glass"><div class="line"><h2>${names[tab]}${tab==1?'资料':tab==2?'本':'记录'}</h2><aside>${tab==1?B('上传资料',"editor('material')"):''}${B(I('plus')+'新建'+types[k],`editor('${k}')`,'dark')}</aside></div><div class="split"><div class="stack side">${B('全部课程',`go(${tab})`,activeCourse?'':'active')}${list('course').map(x=>B(esc(x.title),`go(${tab},'${x.id}')`,activeCourse==x.id?'active':'')).join('')}</div><div class="stack" style="align-content:start">${items.map(entry).join('')||'还没有记录，点击右上角新建。'}${k=='course'&&!activeCourse&&courseNames().length?'<h3 class="upcoming">从课表添加课程</h3>'+courseNames().map((t,i)=>B(esc(t)+I('plus'),`fromSchedule(${i})`,'entry line')).join(''):''}</div></div></section>`}
function editor(k,id='',parent='',prefill={}){
let x=get(id)||prefill,parents=list(k=='run'?'lab':'course')
if(k!='course'&&!parents.length){notify(k=='run'?'请先新建实验':'请先新建课程');return editor(k=='run'?'lab':'course')}
let inputs=['title',...fields[k].split(' '),'chapter','tags','notes']
modal((id?'编辑':'新建')+types[k],`<form>${k=='course'?'':`<label>所属${k=='run'?'实验':'课程'}<select name="parent">${parents.map(p=>`<option value="${p.id}" ${(x.parent||parent||activeCourse)==p.id?'selected':''}>${esc(p.title)}</option>`).join('')}</select></label>`}
${inputs.map(n=>{let v=x[n]??'',j=['metrics','parameters'].includes(n)
if(n=='work_type')return `<label>类型<select name="work_type"><option>实验</option><option ${v=='作业'?'selected':''}>作业</option></select></label>`
if(n=='deadline_time')return `<label>截止时间<input required type="time" name="deadline_time" value="${esc(v||'23:59')}"></label>${deadlinePicker(x.reminder_minutes)}`
return `<label>${labels[n]}${n=='status'?`<select name="status">${['planned','active','done'].map((s,i)=>`<option value="${s}" ${v==s?'selected':''}>${['计划中','进行中','已完成'][i]}</option>`).join('')}</select>`:j||'question answer notes solution code log procedure conclusion'.split(' ').includes(n)?`<textarea name="${n}">${esc(j?JSON.stringify(v||{}):v)}</textarea>`:`<input name="${n}" type="${['exam','deadline'].includes(n)?'date':'text'}" value="${esc(v)}" ${['title','topic'].includes(n)?'required':''}>`}</label>`}).join('')}
<label>添加附件<input type=file multiple id="upload"></label><button class="dark">保存</button></form>`)
$('dialog form').onsubmit=async e=>{
e.preventDefault();let f=e.target,o=Object.fromEntries(new FormData(f)),p=o.parent;delete o.parent;o.kind=k;o.tags=o.tags.split(/[,，]/).map(t=>t.trim()).filter(Boolean)
for(let n of ['exam','deadline'])if(o[n]==='')o[n]=null
try{if(k=='run'){o.metrics=JSON.parse(o.metrics);o.parameters=JSON.parse(o.parameters)}}catch{return notify('请用 JSON 对象填写参数和指标，例如 {"acc":0.9}')}
if(k==='lab')o.reminder_minutes=readOffsets()
let files=[...$('#upload').files];if(files.some(a=>!a.size||a.size>67108864))return notify('附件须非空且不超过 64 MiB')
f.querySelector('button.dark').disabled=true
try{
let z=await api('items'+(id?'/'+id:'')+'?'+new URLSearchParams({...p&&{parent:p},...id&&{version:x.updated}}),o,id?'PUT':'POST')
D.close()
try{for(let a of files){let b=new FormData();b.append('file',a);await api('items/'+z.id+'/files',b)}}finally{await refresh();show(z.id)}
}finally{f.querySelector('button.dark').disabled=false}}
}
async function show(id){
 D.close();let x=await api('items/'+id);if(!get(id))await refresh();tab=({material:1,course:1,lab:1,run:1,mistake:2,card:english(x)?5:4})[x.kind];bar();P.scrollTop=0,k=x.kind
 P.innerHTML=`<section class="glass"><div class="line">${B('← 返回',k=='lab'?`go(1,'${x.parent}')`:x.parent?`show('${x.parent}')`:'draw()')}<aside>${['course','material','mistake','lab'].includes(k)?B('课程学习',`go(1,'${k=='course'?id:x.parent}')`):''}${B('编辑',english(x)?`editEn('${id}')`:`editor('${k}','${id}')`)}${B('删除',`erase('${id}')`)}${k=='lab'&&x.work_type!='作业'?B('记录运行',`editor('run','','${id}')`,'dark'):k=='course'?B('添加资料',`editor('material','','${id}')`,'dark'):x.due?B('练习',`practice('${id}')`,'dark'):''}</aside></div><div class="stack"><h2>${esc(x.title)}</h2>
${Object.keys(labels).filter(n=>n!='title'&&n!='tags'&&(n!='deadline_time'||x.deadline)&&x[n]&&String(x[n])).map(n=>`<p><b>${labels[n]}</b>${esc(typeof x[n]=='object'?JSON.stringify(x[n]):x[n])}</p>`).join('')}
${x.tags?.includes('课表')?'<p><b>来源</b>　课表导入</p>':''}
${x.tags?.some(t=>t!=='课表')?`<p><b>标签</b>　${esc(x.tags.filter(t=>t!=='课表').join(' · '))}</p>`:''}
${k==='lab'&&x.deadline?`<p><b>截止提醒</b>${x.status==='done'?'已完成，停止提醒':(x.reminder_minutes??[4320,1440,60]).map(offsetText).join('、')||'不提醒'}</p>`:''}
${x.files.map(f=>`<div class="entry"><a href="/files/${f.id}">${esc(f.name)}</a>${B('删除附件',`delFile('${id}','${f.id}')`)}${/\.(png|jpe?g|bmp)$/i.test(f.name)?`<img src="/files/${f.id}">`:''}<details><summary>提取文字</summary><p>${esc(f.content)}</p></details></div>`).join('')}
${k=='lab'&&x.children.length>1?`<div class="row">${[0,1].map(i=>`<select id="run${i}">${x.children.map((y,j)=>`<option value="${y.id}" ${i==j?'selected':''}>${esc(y.title)}</option>`).join('')}</select>`).join('')}${B('对比','compareRuns()')}</div><pre id="result"></pre>`:''}
${x.children.map(entry).join('')}${x.history.map(h=>`<p>${h.created.slice(0,10)} · ${grades[h.grade]} · ${h.seconds} 秒 ${esc(h.notes)}</p>`).join('')}</div></section>`
}
async function compareRuns(){let r=await api('compare/'+$('#run0').value+'/'+$('#run1').value);$('#result').textContent=[...r.parameters,...r.metrics].map(v=>v.name+'   '+v.before+' → '+v.after+(v.delta==null?'':'   变化 '+Number(v.delta.toFixed(8)))).join('\n')||'没有可对比的变化'}
async function delFile(id,f){if(confirm('永久删除附件？')){await api('files/'+f+'?confirm=true',undefined,'DELETE');show(id)}}
async function erase(id){if(confirm('永久删除该记录、子记录及附件？')){await api('items/'+id+'?confirm=true',undefined,'DELETE');go()}}
function searchAll(){modal('搜索全部资料','<input id="find" placeholder="输入标题、关键词或截图中的文字"><div id="hits" class="stack"></div>');$('#find').oninput=async e=>{let q=e.target.value,a=await api('items?q='+encodeURIComponent(q));if($('#find')?.value==q)$('#hits').innerHTML=a.items.map(entry).join('')||'没有匹配结果'}}

let grades=['答错','看过答案','独立答对','熟练']
function reviews(){return `<section class="glass"><div class="line"><h2>到期 ${plan.due} 张</h2>${plan.due?B('开始复习','practice()','dark'):B('新建记忆卡',"editor('card')")}</div><p>今天练习 ${plan.today} 次 · 独立答对 ${plan.correct} 次 · 共 ${plan.seconds} 秒</p><div class="stack"><h3>知识点掌握度</h3>${plan.topics.map(t=>`<div class="entry line">${esc(get(t.course)?.title)} / ${esc(t.topic)}<span>已练 ${t.reviewed}/${t.total}　${t.mastery==null?'暂无评分':t.mastery+'%'}</span></div>`).join('')}<h3>练习卡</h3>${rows.filter(x=>x.due).map(entry).join('')}</div></section>`}
function engList(i){return [...rows.filter(x=>english(x)&&x.topic==modes[i]),...seeds.filter(x=>x.topic==modes[i]&&!rows.some(y=>english(y)&&y.source==x.title))]}
function eng(){return mode===3?readingRoom():deckView()}
async function ensureEn(){if(!engID)engID=(await api('items',{kind:'course',title:'英语研习',tags:['英语研习']})).id;return engID}
function editEn(id=''){
 let x=get(id)
 modal('英语背诵内容',`<form><select name="topic">${modes.map((v,i)=>`<option ${(x?x.topic==v:i==mode)?'selected':''}>${v}</option>`).join('')}</select><label>英文原文<textarea required name="question">${esc(x?.question)}</textarea></label><label>中文释义或作文标题<input required name="answer" value="${esc(x?.answer)}"></label><label>例句、出处或提纲<textarea name="notes">${esc(x?.notes)}</textarea></label><button class="dark">保存</button></form>`)
 $('dialog form').onsubmit=async e=>{e.preventDefault();let v=Object.fromEntries(new FormData(e.target));mode=modes.indexOf(v.topic);if(mode<3){bookIndex[mode]='all';deckKind='all';deckFilter=''}await api(id?'items/'+id:'items?parent='+await ensureEn(),{...v,kind:'card',title:(mode==3?v.answer:v.question).slice(0,195),tags:['英语研习'],source:x?.source||''},id?'PUT':'POST');go(5)}
}
let queue=[],at,started,sentence,whole,sessionTab
function startEnglish(i,j){mode=i;tab=5;bar();queue=engList(i);if(j!=null)queue=[queue[j]];else if(i<3)queue=studyBatch();if(!queue.length)return go(5);begin()}
function practice(id){queue=id?[get(id)]:plan.queue;begin()}
function begin(){at=0;sessionTab=tab;nextCard()}
function nextCard(){sentence=0;whole=false;started=Date.now();if(at>=queue.length){go(sessionTab);notify('本组练习完成，复习计划已更新');return}exercise()}
function exercise(){
let x=queue[at],en=english(x)||!x.id,i=en?modes.indexOf(x.topic):-1,parts=lines(x.question),text=i==3&&!whole?parts[sentence]:x.question
if(en&&i<3)return flashExercise(x,i)
let hint=i==1?x.notes.replace(new RegExp(x.question.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g,'\\$&'),'ig'),'_____'):i==2?text.replace(/\b[A-Za-z]+\b/g,(_,n)=>n%2?'____':_):i==3?x.notes:''
if(i==2&&!hint.includes('_'))hint=text.replace(/[A-Za-z]+/,'____')
P.innerHTML=`<section class="glass"><div class="line">${B('结束',`go(${sessionTab})`)}<h3>${esc(x.topic)} · ${at+1} / ${queue.length}</h3>${en?B('朗读',`listenNow()`):'<span></span>'}</div><div class="center stack"><h2>${esc(en?x.answer:x.title)}</h2><p>${en?annotate(hint):esc(x.question)}</p><div id="pic"></div>
${i==3?`<div class="row">${whole?'全文默写':'第 '+(sentence+1)+' / '+parts.length+' 句'}${B(whole?'逐句练习':'默写全文','whole=!whole;sentence=0;exercise()')}</div>`:''}
<textarea id="typed" placeholder="${en?'输入英文，按 Ctrl + Enter 核对':'写下你的思路，或先在纸上作答'}"></textarea><div class="row">${B('核对答案','reveal()','dark')}</div><div id="solution"></div></div></section>`
if(!en&&x.id)api('items/'+x.id).then(d=>{if($('#pic')&&queue[at]==x)$('#pic').innerHTML=d.files.filter(f=>/\.(jpg|jpeg|png)$/i.test(f.name)).map(f=>`<img src="/files/${f.id}">`).join('')})
window.listenNow=()=>speak(text);$('#typed').onkeydown=e=>{if(e.ctrlKey&&e.key=='Enter')reveal()}
window.reveal=()=>{let value=$('#typed').value;$('#solution').innerHTML=`<div class="stack"><p class="en">${en?annotate(text):esc(x.answer||x.solution)}</p>${en&&value?`<p>${norm(text)==norm(value)?'拼写正确':diff(text,value)+'<br>【 】需补入，删除线为多写的词'}</p>`:''}<p>${esc(en?x.notes:[x.cause,x.solution,x.notes].join('\n'))}</p><div class="row wrap">${i==3&&!whole&&sentence<parts.length-1?B('下一句','sentence++;exercise()','dark'):grades.map((g,n)=>B(g,`grade(${n})`,n==2?'dark':'')).join('')}${B('问 AI','askCard()')}</div></div>`;$('#solution').scrollIntoView({block:'center'})}
}
let saving=false
async function grade(n){if(saving)return;saving=true
try{let x=queue[at];if(!x.id){x=queue[at]=rows.find(y=>english(y)&&y.topic===x.topic&&cleanTerm(y.question)===cleanTerm(x.question))||await api('items?parent='+await ensureEn(),{...x,tags:['英语研习'],source:x.title})}
let updated=await api('items/'+x.id+'/reviews?version='+encodeURIComponent(x.updated),{grade:n,seconds:Math.min(86400,Math.round((Date.now()-started)/1000)),notes:$('#typed').value})
if(english(x)&&n<2&&sessionTab===5&&x.topic!=='作文'&&!x.repeated&&queue.length>1){
 queue.splice(Math.min(queue.length,at+4),0,{...updated,repeated:true})
 notify('这张卡会在本组稍后再出现')
}
at++;nextCard()}finally{saving=false}}
let draft=''
function askCard(){let x=queue[at];draft='请帮我讲解这道练习，指出我的错误并给出记忆建议。\n'+x.question+'\n参考：'+x.answer+'\n我的回答：'+$('#typed').value;thread='';go(6)}
function settings(){modal('设置',`<form><label>DeepSeek API Key · ${ai.ready?'已配置':'未配置'}<input name="key" type=password required autocomplete="off" placeholder="sk-…"></label><small>密钥由 Windows 加密保存在本机，不包含在数据库备份中。对话内容包含在备份中。</small><button class="dark">保存密钥</button>${B('移除本机密钥','clearKey()')}<a class="btn" href="/backup">备份全部学习数据</a></form>`)
$('dialog form').onsubmit=async e=>{e.preventDefault();await api('ai/key',{key:e.target.elements.key.value},'PUT');go();notify('密钥已保存')}}
async function clearKey(){if(confirm('移除本机保存的密钥？')){await api('ai/key',undefined,'DELETE');go()}}
function chat(){return `<section class="glass"><div class="line"><h2>AI 对话</h2><aside><select id="model"><option>deepseek-flash</option><option>deepseek-v4-pro</option></select>${B(ai.ready?'密钥设置':'配置密钥','settings()')}</aside></div><div class="split"><div class="stack side">${B('＋ 新对话',"switchChat('')",'dark')}${ai.threads.map(x=>B(esc(x.title),`switchChat('${x.thread}')`,x.thread==thread?'active':'')).join('')}${thread?B('删除本次会话','deleteChat()'):''}</div><div class="chat"><div class="log"></div><div class="row"><textarea id="message" placeholder="Enter 发送，Shift + Enter 换行">${esc(draft)}</textarea>${B('发送','send()','dark')}</div><small>发送时将当前问题和最近 8 轮对话提交至 DeepSeek，按账户用量计费。</small></div></div></section>`}
function switchChat(t){if(busy)return;thread=t;draft='';draw()}
