function pigment(s){return [...s].reduce((n,c)=>n+c.codePointAt(0),0)%360}
function scenery(h){
 return `<svg class="scenery" style="filter:hue-rotate(${[0,27,-36][h%3]}deg)" viewBox="0 0 900 230" preserveAspectRatio="none" aria-hidden="true">
 <rect width="900" height="230" fill="#ecd9fa"/><path fill="#f9dce5" d="M0 150 Q420 95 900 12V230H0Z"/>
 <circle cx="733" cy="77" r="42" fill="#fff6d8"/>
 <path fill="#d9b7ed" d="M0 190L315 98 448 164 615 70 684 111 736 95 814 140 900 52V230H0Z"/>
 <path fill="#bf99dd" d="M0 110Q295 50 467 168L589 119 680 165 809 93 900 130V230H0Z"/>
 <path fill="#9772bd" d="M0 185Q280 126 432 181T730 175L900 119V230H0Z"/>
 <path fill="none" stroke="#fff" stroke-opacity=".56" d="M655 48q6 -1 9 4q3 -6 10 -6 M678 36q4 0 6 3q2 -4 7 -4"/>
 </svg>`
}
function shelfHead(c,courses,children){
 queueMicrotask(()=>{
 const a=$('.shelf>.chosen')
 if(a&&a.parentElement.scrollWidth>a.parentElement.clientWidth)a.parentElement.scrollLeft=a.offsetLeft-60
 })
 const links=learning.links.filter(x=>get(x.id)?.parent===c.id)
 const works=children.filter(x=>x.kind==='lab'&&x.status!=='done')
 return `<div class="courseGrid"><div class="shelf"><div class="line"><strong>我的课程</strong>${B(I('plus'),'quickCourse()','','添加课程')}</div>
 ${courses.map(x=>B(`<i style="--h:${pigment(x.title)}">${I('book')}</i><span>${esc(x.title)}</span>`,`go(1,'${x.id}')`,c.id===x.id?'chosen':'')).join('')}</div>
 <div class="courseBody"><div class="vista">${scenery(pigment(c.title))}
 <small>${esc(c.semester||'我的课程')}</small><h2>${esc(c.title)}</h2>
 <div>${B('▶　开始学习',`startStudio('${c.id}')`)}${B('资料与详情',`show('${c.id}')`)}${B(c.exam?'考试 '+c.exam:'设置考试日','examBox()')}</div></div>
 <div class="shelfTabs">${['视频与链接','章节练习','课程作业'].map((s,i)=>B(s+`<sup>${[links.length,topics.length,works.length][i]}</sup>`,`shelfTab(${i})`)).join('')}</div>`
}
const shelfPages={}
function shelfTab(i){
 shelfPages[activeCourse]=i
 document.querySelectorAll('.shelfTabs button').forEach((b,j)=>b.classList.toggle('on',j===i))
 document.querySelectorAll('.shelfPane').forEach(p=>p.hidden=+p.dataset.page!==i)
}
function deskResources(t,clip,errors,related){
 const m=clip&&get(clip.id)
 const files=(related.length?related:list('material').filter(x=>x.parent===t.course)).filter(x=>x.id!==m?.id)
 return `<div class="topicIntro"><div><small>${esc(t.chapter)}</small><h2>${esc(t.topic)}</h2>
 <span>${stateNames[t.state]}${t.count?' · 近三次答对 '+t.correct+'/'+t.count:''}</span></div>
 <div class="dial" style="--v:${t.rate*360}deg"><b>${t.count?Math.round(t.rate*100)+'%':I('book')}</b></div></div>
 <div class="studioLinks">${B('专项练习',`trainStar(${t.index})`)}${B('找视频',`linkBox(bindTopic(stars[${t.index}]))`)}</div>
 ${m?`<div class="resumeClip">${courseCover(videoBV(m.url),clip,m.title)}<div><small>${clip.done===clip.total?'回看视频':'继续观看 · '+videoTime(clip.seconds)}</small><strong>${esc(m.title)}</strong></div></div>`:''}
 ${errors.length?`<details class="drawer"><summary>错题与复习　${errors.length}</summary>${errors.map(x=>B((Date.parse(x.due)<=Date.now()?'到期 · ':'')+esc(x.title),`show('${x.id}')`)).join('')}</details>`:''}
 <details class="drawer"><summary>资料与作业　${files.length}</summary>${files.map(x=>B(esc(x.title),`show('${x.id}')`)).join('')}${B('＋ 添加资料',`editor('material','','${t.course}')`)}</details>
 ${t.runs.some(x=>x.note)?`<details class="drawer"><summary>往期笔记</summary>${t.runs.filter(x=>x.note).map(x=>`<p>${esc(x.note)}</p>`).join('')}</details>`:''}`
}
