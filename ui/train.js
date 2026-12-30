let deckPage=0,deckFilter='',deckKind='new',shuffleDeck=false
const bookIndex=['core','base','base']
const core=commonWords.map(([question,answer,phonetic])=>({kind:'card',topic:'单词',title:question,question,answer,notes:phonetic?'/'+phonetic+'/':''}))
const dueEnglish=x=>(x.score!=null||x.tags?.includes('阅读摘录'))&&Date.parse(x.due)<=Date.now()
function books(i){
 const saved=rows.filter(x=>english(x)&&x.topic===modes[i]).sort((a,b)=>a.created.localeCompare(b.created))
 const byName=new Map(saved.map(x=>[cleanTerm(x.question),x]))
 const bind=x=>byName.get(cleanTerm(x.question))||x
 let base=seeds.filter(x=>x.topic===modes[i]).map(bind)
 let obj={base:[['精选单词','常用短语','短句与名句'][i],base],mine:['阅读摘录',saved.filter(x=>x.tags.includes('阅读摘录'))],custom:['我的导入与自建',saved.filter(x=>!x.tags.includes('阅读摘录')&&x.source!==x.title)]}
 if(i===0)obj.core=['高频英语 1500',core.map(bind)]
 obj.all=['全部内容',[...new Map([...base,...(obj.core?.[1]||[]),...saved].map(x=>[cleanTerm(x.question),x])).values()]]
 return obj
}
function filterDeck(a){
 return a.filter(x=>(deckKind==='all'||(deckKind==='new'?x.score==null:dueEnglish(x)))&&[x.question,x.answer].join(' ').toLowerCase().includes(deckFilter.toLowerCase()))
}
function shuffled(a){
 for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
 return a
}
function studyBatch(){
 let a=filterDeck(books(mode)[bookIndex[mode]][1])
 return (shuffleDeck?shuffled(a):a).slice(0,20)
}
let currentList=[]
function deckView(){
 const all=books(mode),selected=bookIndex[mode],items=all[selected][1]
 const fresh=items.filter(x=>x.score==null).length,due=items.filter(dueEnglish).length
 currentList=filterDeck(items)
 const size=currentList.length
 deckPage=Math.min(deckPage,Math.max(0,Math.ceil(size/20)-1))
 return `<section class="glass"><div class="line"><h2>英语研习</h2><aside>${B('搜索与导入','bankBox(true)')}${B('添加内容','editEn()')}</aside></div>
 ${englishTabs()}
 <div class="bookRail">${Object.entries(all).reverse().map(([k,[label,a]])=>B(esc(label)+`<small>${a.length}</small>`,`bookIndex[mode]='${k}';deckPage=0;deckFilter='';deckKind='new';draw()`,selected===k?'chosen':'')).join('')}</div>
 <div class="line studyModes" data-count="${due}"><div>${[['new','新学',fresh],['due','到期复习',due],['all','全部',items.length]].map(([k,t,n])=>B(t+' '+n,`deckKind='${k}';deckPage=0;draw()`,deckKind===k?'dark':'')).join('')}</div>
 <div>${B('顺序背诵','shuffleDeck=false;draw()',!shuffleDeck?'active':'')}${B('随机抽取','shuffleDeck=true;draw()',shuffleDeck?'active':'')}</div></div>
 <div class="line deckTop"><input placeholder="查找英文或释义" value="${esc(deckFilter)}" onchange="deckFilter=this.value;deckPage=0;draw()">
 ${size?B('开始练习 · '+Math.min(20,size)+' 张','startEnglish(mode)','dark'):'当前没有符合条件的内容'}</div>
 <div class="wordRows">${currentList.slice(deckPage*20,deckPage*20+20).map((x,j)=>{
 const n=deckPage*20+j
 return `<div><span>${annotate(x.question)}</span><details><summary>释义</summary>${esc(x.answer)}</details>
 ${B('朗读',`speak(currentList[${n}].question)`)}${B('练习',`queue=[currentList[${n}]];begin()`)}${x.id?B('详情',`show('${x.id}')`):''}</div>`
 }).join('')}</div>
 <div class="line">${deckPage?B('上一页','deckPage--;draw()'):''}${size?`${deckPage+1} / ${Math.ceil(size/20)}`:''}${size>20*(deckPage+1)?B('下一页','deckPage++;draw()'):''}</div></section>`
}
function flashExercise(x,i){
 let phase=0,mark=2,errors=[]
 const pool=books(i).all[1]
 function render(){
 P.scrollTop=0
 let reverse=phase===2,field=reverse?'question':'answer'
 let options=[],seen=new Set()
 for(const t of [x,...shuffled(pool.slice())]){
 let v=t[field].trim()
 if(seen.has(v.toLowerCase())||t!==x&&(t.question===x.question||t.answer===x.answer))continue
 seen.add(v.toLowerCase());options.push(v);if(options.length===4)break
 }
 shuffled(options)
 P.innerHTML=`<section class="glass recall"><div class="line">${B('结束',`go(${sessionTab})`)}<small>${esc(x.topic)}　${at+1} / ${queue.length}</small>${reverse?'':B('朗读','speak(queue[at].question)')}</div>
 <progress max="3" value="${phase+1}"></progress><p>${['01　回想中文意思','02　选择中文释义','03　选择对应英文'][phase]}</p>
 <div class="cue">${reverse?esc(x.answer):annotate(x.question)}</div>
 <input type="hidden" id="typed">
 <div class="answers"></div><div class="feedback" aria-live="polite"></div></section>`
 const target=$('.answers'),feedback=$('.feedback')
 let locked=false
 ;(phase?options:['知道意思','模糊','不认识']).forEach((v,n)=>{
 let b=document.createElement('button');b.textContent=v
 b.onclick=()=>{
 if(locked||D.open)return
 locked=true
 const ok=!phase||v===x[field].trim()
 if(!phase)mark=[2,1,0][n]
 else{
 if(!ok){mark=0;errors.push(v);b.classList.add('miss')}
 target.children[options.indexOf(x[field].trim())].classList.add('right')
 }
 for(let el of target.children)el.disabled=true
 feedback.innerHTML=`<strong>${phase?(ok?'回答正确':'再记一次'):'参考释义'}</strong><p>${annotate(x.question)}　${esc(x.answer)}</p><small>${annotate(x.notes||'')}</small>`
 let next=document.createElement('button');next.className='dark';next.textContent=phase===2?'完成并继续':'下一步'
 next.onclick=async()=>{if(phase<2){phase++;render();return}$('#typed').value=errors.join(' / ');next.disabled=true;try{await grade(mark)}finally{next.disabled=false}}
 feedback.append(next);next.focus()
 }
 target.append(b)
 })
 }
 render()
}
setInterval(()=>{let el=$('.studyModes');if(tab===5&&mode<3&&el&&!D.open&&!$('.deckTop input:focus')&&books(mode)[bookIndex[mode]][1].filter(dueEnglish).length!==+el.dataset.count)draw()},30000)
