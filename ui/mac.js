names.push('课程表')
Object.assign(icons,{课程表:'M4 5H20V21H4ZM4 10H20M8 3V7M16 3V7M8 14H9M13 14H14M8 17H9M13 17H14',panel:'M3 4H21V20H3ZM10 4V20M6 8H7M6 11H7',prev:'M15 5L8 12L15 19',next:'M9 5L16 12L9 19',up:'M12 16V3M7 8L12 3L17 8M4 13V21H20V13',book:'M3 5H9Q12 5 12 8Q12 5 15 5H21V19H15Q12 19 12 21Q12 19 9 19H3ZM12 8V20'})
let terms=[],term,focus=new Date(),view='周',follow=true,month=new Date(),lastDay='',pick=localStorage.term||'',section='全部'
const days='日一二三四五六',dayfmt=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'),local=s=>new Date(s+'T12:00:00'),shift=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n,12),today=()=>dayfmt(new Date()),same=(d,e)=>dayfmt(d)==dayfmt(e)
function wk(d){return term?1+Math.floor(Math.round((local(dayfmt(d))-local(term.first))/86400000)/7):0}
function startOf(d){return shift(d,-((d.getDay()-(term?local(term.first).getDay():0)+7)%7))}
function events(d){return (term?.lessons||[]).filter(x=>x.day==d.getDay()&&x.weeks.includes(wk(d))).sort((a,b)=>a.start-b.start)}
function weekText(d){return !term?'尚未导入':wk(d)<1?'开学前':wk(d)>Math.max(0,...term.lessons.flatMap(x=>x.weeks))?'本学期课程已结束':'第 '+wk(d)+' 周'}
async function loadTerms(){terms=await api('terms');term=terms.find(t=>t.name==pick)||terms.find(t=>t.first<=today())||terms[0];lastDay=today()}
function bar(){
let idx=[0,7,3,1,2,4,5,6]
$('nav').innerHTML=`${B(I('search')+'搜索 <kbd>Ctrl K</kbd>','searchAll()','search')}
${idx.map((i,j)=>(['<h5>个人</h5>','','<h5>学习</h5>','','','','','<h5>助手</h5>'][j])+B(I(names[i])+names[i]+(i==4&&plan?.due?`<kbd>${plan.due}</kbd>`:''),`gotoTab(${i})`,tab==i?'active':'')).join('')}
<div class="spacer"></div>${B('<i class="avatar">学</i><span>学习者<small>本机账户</small></span>'+I('settings'),'settings()','profile')}</nav>`
$('header').innerHTML=`<div class="row">${B(I('panel'),"document.body.classList.toggle('slim')",'','显示或隐藏边栏')}<b>${names[tab]}</b></div><aside>${tab==7?B(I('up')+'导入课表','uploadTable()')+B(I('settings'),'termConfig()','','学期设置'):B(I('search'),'searchAll()','','搜索')}${B(I('plus'),tab==7?'editLesson()':'newMenu()','','新建')}</aside>`
}
function gotoTab(i){if(i==7){focus=new Date();follow=true}if(!i)month=new Date();go(i)}
function dateGo(s){focus=local(s);follow=s==today();go(7)}
function color(x){return ['blue','green','purple','orange','pink','cyan'][Array.from(x.title).reduce((a,c)=>a+c.charCodeAt(0),0)%6]}
function info(x){return esc([x.room.replace(/^浑南校区\s+/,''),x.teacher].filter(Boolean).join(' · '))}
function courseRow(x){return `<button class="event ${color(x)}" onclick="editLesson(${term.lessons.indexOf(x)})"><time>${x.start}–${x.end} 节</time><div><b>${esc(x.title)}</b><small>${info(x)}</small></div>${I('next')}</button>`}
function mini(){
let d=new Date(month.getFullYear(),month.getMonth(),1,12)
return `<div class="line"><h3>${d.getFullYear()}年${d.getMonth()+1}月</h3><div class="row">${B(I('prev'),'moveMonth(-1)')}${B(I('next'),'moveMonth(1)')}</div></div><div class="mini">${Array.from(days,v=>`<small>${v}</small>`).join('')}${Array.from({length:42},(_,i)=>{let v=shift(d,i-d.getDay());return B(v.getDate(),`dateGo('${dayfmt(v)}')`,(v.getMonth()!=d.getMonth()?'muted ':'')+(dayfmt(v)==today()?'now ':'')+(events(v).length?'dot':''))}).join('')}</div>`}
function moveMonth(n){month=new Date(month.getFullYear(),month.getMonth()+n,1);$('#mini').innerHTML=mini()}
function home(){return todayPage()}
function navigate(n){follow=!n;focus=n?shift(focus,n*(view=='日'?1:7)):new Date();draw()}
function blocks(items){
let groups=[]
for(let x of items){
 let g=groups.at(-1)
 if(!g||x.start>g.end)groups.push({start:x.start,end:x.end,list:[x]})
 else {g.end=Math.max(g.end,x.end);g.list.push(x)}
}
return groups.map(g=>{
let conflict=g.list.length>1
return `<div class="block ${conflict?'conflict':''}" style="top:calc(${g.start-1} * var(--unit) + 2px);height:calc(${g.end-g.start+1} * var(--unit) - 4px)">${conflict?'<small>节次待核对</small>':''}${g.list.map(x=>`<button class="lesson ${color(x)}" onclick="editLesson(${term.lessons.indexOf(x)})" title="${esc(x.title)} · ${info(x)}"><b>${esc(x.title)}</b><small>${conflict?x.start+'–'+x.end+' 节 · ':''}${info(x)}</small></button>`).join('')}</div>`}).join('')
}
function schedule(){
let ds=Array.from({length:view=='日'?1:7},(_,i)=>view=='日'?focus:shift(startOf(focus),i)),max=Math.max(12,...(term?.lessons||[]).map(x=>x.end))
let header=`<div class="line wrap tools"><div><h2>${focus.getFullYear()}年${focus.getMonth()+1}月</h2><small>${esc(term?.name)}　${weekText(focus)}</small></div><div class="seg">${['日','周','列表'].map(v=>B(v,`view='${v}';draw()`,v==view?'chosen':'')).join('')}</div><aside><input type=date aria-label="跳转日期" value="${dayfmt(focus)}" onchange="if(this.value)dateGo(this.value)">${B(I('prev'),'navigate(-1)')}${B('今天','navigate(0)')}${B(I('next'),'navigate(1)')}</aside></div>`
if(!term)return header+'<div class="center"><h2>添加第一张课程表</h2>'+B('选择文件','uploadTable()','dark')+'</div>'
if(view=='列表')return header+ds.map(d=>`<div class="groupdate">${dayfmt(d)}　周${days[d.getDay()]}</div>${events(d).map(courseRow).join('')||'<p class="quiet">无课</p>'}`).join('')
let any=false
let grid=ds.map(d=>{
let items=events(d),overlap=items.some((x,i)=>items.some((y,j)=>i!=j&&y.start<=x.end&&x.start<=y.end));any||=overlap
return `<div class="day ${dayfmt(d)==today()?'current':''} ${same(d,focus)?'focused':''}">${B('周'+days[d.getDay()]+' <strong>'+d.getDate()+'</strong>',`view='日';dateGo('${dayfmt(d)}')`,'dayhead')}<div class="tracks">${blocks(items)}</div></div>`}).join('')
return header+`<div class="weekgrid" style="--count:${ds.length};--slots:${max}"><div class="times"><div class="dayhead">节次</div>${Array.from({length:max},(_,i)=>`<div>${i+1}</div>`).join('')}</div>${grid}</div>${any?'<p class="bad">⚠ 原表同一时段有多门课，按合并单元格标示。请核对后点击课程调整节次。</p>':''}`}

function defaultDate(name){return name=='2026-2027学年秋季学期'?'2026-08-30':name=='2026-2027学年春季学期'?'2027-02-28':''}
async function saveTerm(t){await api('terms',t,'PUT');await api('study/sync',{});pick=localStorage.term=t.name;await go(7)}
function uploadTable(){
modal('导入课表',`<form><label>选择一个或多个文件<input type=file accept=".xls,.xlsx,.csv,.tsv,.docx" multiple required></label><small>支持教务系统的合并周表，或含课程名称、星期、节次、周次、教师、教室的明细表。同一学期可以多份一起导入。</small><div id="preview"></div><button class="dark" disabled>导入</button></form>`)
let f=$('dialog form'),file=f.querySelector('input'),v=$('#preview'),btn=f.querySelector('button'),preview
file.onchange=async()=>{
btn.disabled=true;let fd=new FormData();for(let a of file.files)fd.append('files',a)
v.textContent='正在解析…'
try{preview=await api('terms/preview',fd)}catch(e){v.textContent=e.message;return}
let name=preview.name||term?.name||'',old=terms.find(t=>t.name==name)
v.innerHTML=`<div class="stack">${preview.files.map(a=>`<p>${esc(a.file)} · ${a.count} 条<br><span class="bad">${esc(a.warnings.join('\n'))}</span></p>`).join('')}
<details><summary>去重后 ${preview.lessons.length} 条，点击核对</summary>${preview.lessons.map(x=>`<p>周${days[x.day]} ${x.start}–${x.end} 节 · ${esc(x.title)}<small>第 ${x.weeks.join(',')} 周 · ${info(x)}</small></p>`).join('')}</details>
<label>学期名称<input required name="termName" value="${esc(name)}"></label><label>第一教学周首日（东大为周日）<input type=date name="first" required value="${old?.first||defaultDate(name)}"></label><select name="strategy"><option value="merge">与同名学期合并并去重</option><option value="replace">替换同名学期</option></select></div>`
btn.disabled=!preview.lessons.length}
f.onsubmit=async e=>{e.preventDefault();let name=f.termName.value.trim(),old=terms.find(t=>t.name==name),first=f.first.value
if(!name)return
if(old&&(old.first!=first||f.strategy.value=='replace')&&!confirm('即将更改原学期日期或替换课表，确定继续？'))return
focus=local(first);if(today()>=first&&shift(focus,182)>=new Date())focus=new Date()
follow=dayfmt(focus)==today()
await saveTerm({name,first,revision:old?.revision||0,lessons:[...(f.strategy.value=='merge'&&old?old.lessons:[]),...preview.lessons]})
notify('已保存 '+term.lessons.length+' 条排课规则')}
}
function termConfig(){
if(!term)return uploadTable()
modal('学期设置',`<form><select onchange="switchTerm(this.value)">${terms.map((t,i)=>`<option value="${i}" ${t==term?'selected':''}>${esc(t.name)}</option>`).join('')}</select><label>第一教学周首日<input type=date required value="${term.first}"></label><small>共 ${term.lessons.length} 条排课规则 · ${term.lessons.reduce((n,x)=>n+x.weeks.length,0)} 次课。修改首日会重新计算整学期日期。</small>${B('前往第一周',`dateGo('${term.first}')`)}${B('删除本学期','dropTerm()','bad')}<button class="dark">保存</button></form>`)
$('dialog form').onsubmit=e=>{e.preventDefault();saveTerm({...term,first:$('dialog input').value})}}
async function dropTerm(){if(confirm('删除该学期的所有排课？')){await api('terms?name='+encodeURIComponent(term.name)+'&revision='+term.revision,undefined,'DELETE');pick=localStorage.term='';go(7)}}
function switchTerm(i){term=terms[i];pick=localStorage.term=term.name;dateGo(term.first)}
function manualTerm(){
 modal('创建学期','<form><label>学期名称<input required name="semester"></label><label>第一周首日<input type=date name="first" required></label><button class="dark">添加课程</button></form>')
 $('dialog form').onsubmit=async e=>{e.preventDefault();let f=e.target;focus=local(f.first.value);follow=false;await saveTerm({name:f.semester.value.trim(),first:f.first.value,lessons:[]});editLesson()}
}
function editLesson(i){
if(!term)return manualTerm()
let a=term.lessons[i]||{title:'',room:'',teacher:'',day:focus.getDay(),weeks:[Math.max(1,Math.min(53,wk(focus)))],start:1,end:2}
modal(i==null?'添加课程':'课程详情',`<form>${['title','room','teacher'].map((k,j)=>`<label>${['课程名称','地点','教师'][j]}<input name="${k}" value="${esc(a[k])}" ${j?'':'required'}></label>`).join('')}<div class="row"><label>星期<select name="day">${Array.from(days,(s,n)=>`<option value="${n}" ${n==a.day?'selected':''}>周${s}</option>`).join('')}</select></label>${['start','end'].map((k,j)=>`<label>${j?'结束节':'开始节'}<input name="${k}" type=number min=1 max=16 required value="${a[k]}"></label>`).join('')}</div><label>周次，例 1-8,10,12<input required name="weeks" value="${a.weeks.join(',')}"></label><small>修改会应用到此条规则的全部所列周次。${esc(a.code)}</small><div class="line">${i==null?'':B('删除此规则',`removeLesson(${i})`,'bad')}<button class="dark">保存</button></div></form>`)
$('dialog form').onsubmit=e=>{e.preventDefault();let b=Object.fromEntries(new FormData(e.target)),weeks=[]
for(let v of b.weeks.split(/[,，、]/)){let m=v.trim().match(/^(\d+)(?:-(\d+))?$/);if(!m||+m[1]<1||+(m[2]||m[1])>53||+m[1]>+(m[2]||m[1]))return notify('请检查周次，允许 1 到 53 周');for(let j=+m[1];j<=+(m[2]||m[1]);j++)weeks.push(j)}
if(+b.start>+b.end)return notify('结束节不能早于开始节')
let lessons=[...term.lessons];lessons[i??lessons.length]={...a,...b,weeks};saveTerm({...term,lessons})}}
function removeLesson(i){if(confirm('确定删除该课程的这条排课规则？'))saveTerm({...term,lessons:term.lessons.filter((_,j)=>j!=i)})}
function syncDay(){if(lastDay&&lastDay!=today()&&!D.open&&(tab==7&&follow||tab==0&&$('.hero'))){focus=month=new Date();go(tab)}}
setInterval(syncDay,30000);window.addEventListener('focus',syncDay)
window.addEventListener('keydown',e=>{if(e.ctrlKey&&e.key=='k'){e.preventDefault();searchAll();$('#find').focus()}if(!D.open&&tab==7&&e.target.tagName!='INPUT'&&['ArrowLeft','ArrowRight'].includes(e.key))navigate(e.key=='ArrowLeft'?-1:1)})
go()

