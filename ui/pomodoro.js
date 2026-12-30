// Centre lines of the ten numerals, advance width, lower edge anchor and curvature.
const pomGlyphs=[
 ['M125 19C-9 13 -5 344 120 343C249 342 256 16 125 19Z',241,124,0,12],
 ['M16 77Q55 44 97 18Q119 6 120 37L134 343',150,133,1,18],
 ['M14 91C44 -13 208 -7 213 89C217 163 93 251 15 342L231 332',246,138,-3,1],
 ['M14 52C95 -19 239 20 195 112Q177 151 105 170C248 159 250 326 131 341Q54 352 9 293',240,122,-6,12],
 ['M190 344L176 42Q175 10 145 15Q122 14 108 46Q43 162 5 256Q2 273 22 270L245 260',254,190,-3,17],
 ['M208 19L35 23L19 158C101 117 214 143 216 243C218 337 99 379 12 306',239,113,-2,12],
 ['M183 17C94 28 6 141 12 242C17 369 211 378 219 246C227 109 28 124 14 238',239,117,2,12],
 ['M6 32Q91 17 213 21Q228 22 214 47Q104 226 81 343',238,81,12,15],
 ['M114 172C-35 107 25 14 116 17C223 20 237 130 115 172C-28 212 -16 340 117 343C247 346 257 213 114 172',239,117,0,12],
 ['M58 345C164 306 229 173 209 93C179 -26 10 0 8 110C6 232 184 245 209 124',235,61,-15,12]
]
const pomPrefs=JSON.parse(localStorage.pomPrefs||'{"work":25,"rest":5,"long":15}')
let pomAudio,pomHide
function pomInit(s){
 if(!s.pom)s.pom={...pomPrefs,phase:'work',round:0,left:pomPrefs.work*60,stamp:Date.now()}
 return s.pom
}
function pomPaint(node,p,paused){
 const sec=Math.ceil(p.left),pad=n=>String(n).padStart(2,'0')
 const text=pad(Math.floor(sec/60))+pad(sec%60)
 const end=new Date(Date.now()+p.left*1000)
 const until=pad(end.getHours())+':'+pad(end.getMinutes())
 if(node.dataset.key===text+until+paused+p.phase)return
 node.dataset.key=text+until+paused+p.phase
 const fmt=text.slice(0,2)+':'+text.slice(2)
 node.setAttribute('aria-label',fmt+(paused?' 已暂停':'，预计 '+until+' 结束'))
 const glyphs=[...text].map(n=>pomGlyphs[n])
 const colors=p.phase==='work'?['#ac93ff','#dd68b1','#724ae5','#a437a4']:['#83e9be','#4ebdb1','#5397ed','#9d86ff']
 let x=0
 const parts=glyphs.map(([d,w],i)=>{
 const start=x
 x+=w+(i===1?116:28)
 return {start,d,w}
 })
 const width=x-28,center=parts[2].start-58
 const [,,anchor,angle,curve]=glyphs[3],ax=parts[3].start+anchor
 const old=node.dataset.time||text
 node.dataset.time=text
 node.innerHTML=`<svg viewBox="-68 -49 ${width+136} 510" aria-hidden="true">
 ${parts.map(({d,start,w},i)=>`<g transform="translate(${start} 0) rotate(${[-3,-1,3,-1][i]} ${w/2} 175)" style="mix-blend-mode:screen"><path class="${old[i]===text[i]?'':'pomChange'}" d="${d}" fill="none" stroke="${colors[i]}" stroke-width="88" stroke-linejoin="round" stroke-linecap="round"/></g>`).join('')}
 <g fill="#d5d5d5" opacity=".9" style="mix-blend-mode:screen"><circle cx="${center}" cy="89" r="49"/><circle cx="${center+8}" cy="270" r="49"/></g>
 <g transform="translate(${ax} 418) rotate(${angle})">
 <g transform="translate(-60 ${-curve*.6}) rotate(${-curve})" fill="#ff4429"><circle r="12"/><path d="M-13 -7Q-17 -16 -6 -15M13 -7Q17 -16 6 -15M-7 9l-3 4M7 9l3 4" stroke="#ff4429" stroke-width="3"/><path stroke="#140700" stroke-width="2" fill="none" d="M0 -7V0L-5 2"/></g>
 ${[...(paused?'暂停':until)].map((n,i,a)=>{const k=i-(a.length-1)/2;return `<text x="0" y="0" transform="translate(${9+k*20} ${10-curve*k*k/5}) rotate(${-k*curve/2.5})" text-anchor="middle" font-family="Segoe UI, sans-serif" font-weight="600" font-size="32" fill="white">${n}</text>`}).join('')}</g></svg>`
}
function pomName(p){return p.phase==='work'?'专注':p.phase==='long'?'长休息':'短休息'}
function pomRender(){
 if(!currentSession)return
 const p=pomInit(currentSession)
 for(const n of document.querySelectorAll('.pomDigits'))pomPaint(n,p,currentSession.paused)
 for(const n of document.querySelectorAll('.pomLabel'))n.textContent=pomName(p)+'　·　第 '+(p.round+(p.phase==='work'?1:0))+' 轮'
 for(const n of document.querySelectorAll('.pomPause'))n.textContent=currentSession.paused?'继续':'暂停'
}
function pomSound(){
 try{
 if(!pomAudio)pomAudio=new AudioContext()
 pomAudio.resume()
 }catch{}
}
function pomRing(){
 if(!pomAudio)return
 const osc=pomAudio.createOscillator(),gain=pomAudio.createGain(),t=pomAudio.currentTime
 osc.frequency.value=740;gain.gain.setValueAtTime(.1,t);gain.gain.exponentialRampToValueAtTime(.001,t+1)
 osc.connect(gain).connect(pomAudio.destination);osc.start();osc.stop(t+1)
}
function studioPulse(){
 const s=currentSession
 if(!s)return
 const p=pomInit(s),now=Date.now()
 if(!s.paused){
 let elapsed=Math.max(0,(now-p.stamp)/1000)
 while(elapsed>=p.left&&p.left>0){
 elapsed-=p.left
 if(p.phase==='work'){
 s.seconds+=p.left;p.round++;p.phase=p.round%4===0?'long':'rest'
 }else{p.phase='work';s.paused=true;elapsed=0}
 p.left=p[p.phase]*60
 pomRing()
 notify(s.paused?'休息结束，准备好后点击继续。':'完成一轮专注，休息 '+p[p.phase]+' 分钟。')
 saveStudio(s)
 }
 if(p.phase==='work')s.seconds+=elapsed
 p.left-=elapsed
 }
 p.stamp=now
 if(s.paused)$('#pomScreen')?.classList.remove('still')
 pomRender()
}
function pomPanel(x,t){
 queueMicrotask(()=>{if(x)pomRender();else if($('#pomPreview'))pomPaint($('#pomPreview'),{phase:'work',left:pomPrefs.work*60},false)})
 return `<div class="pomPanel"><button class="pomDigits" id="${x?'focusTime':'pomPreview'}" onclick="pomOpen()" title="进入沉浸模式"></button>
 <div><small class="pomLabel">番茄钟 · ${pomPrefs.work} 分钟专注 / ${pomPrefs.rest} 分钟休息</small>
 <div class="studioLinks">${x?B(x.paused?'继续':'暂停','pauseFocus()','pomPause')+B('结束并记录','finishFocus()'):B('▶ 开始学习',`pomSound();startStudio(studioCourse,${t.index})`,'dark')}
 ${B('沉浸模式','pomOpen()')}${B('时长','pomSettings()')}${B('切换知识点',"studioMode='map';paintStudio()")}</div></div></div>`
}
function pomSettings(){
 const p=currentSession?pomInit(currentSession):pomPrefs
 modal('番茄钟时长',`<form id="pomForm">${['work','rest','long'].map((k,i)=>`<label>${['专注','短休息','每四轮长休息'][i]}（分钟）<input type="number" min="1" max="99" required name="${k}" value="${p[k]}"></label>`).join('')}<p>专注结束自动休息，休息结束等待你继续。修改当前时长会保留已专注的时间。</p><button class="dark">保存</button></form>`)
 $('#pomForm').onsubmit=e=>{
 e.preventDefault();studioPulse()
 for(const [k,v] of new FormData(e.target))pomPrefs[k]=Number(v)
 localStorage.pomPrefs=JSON.stringify(pomPrefs)
 if(currentSession){
 const used=p[p.phase]*60-p.left
 Object.assign(p,pomPrefs);p.left=Math.max(1,p[p.phase]*60-used);saveStudio(currentSession)
 }
 D.close();if(tab===0)homeClock();else paintStudio()
 }
}
function pomWake(){
 const n=$('#pomScreen')
 if(!n)return
 n.classList.remove('still');clearTimeout(pomHide)
 if(!currentSession?.paused)pomHide=setTimeout(()=>n.classList.add('still'),3000)
}
async function pomOpen(){
 pomSound()
 if(!currentSession)await startStudio(studioCourse,tab===3&&stars[previewPoint]?.course===studioCourse?previewPoint:nextTopic().index)
 if(!currentSession||$('#pomScreen'))return
 const n=document.createElement('div')
 n.id='pomScreen'
 n.innerHTML=`<div class="pomTools"><span class="pomLabel"></span>${B('退出沉浸　Esc','pomClose()')}</div>
 <button class="pomDigits" onclick="pauseFocus()" title="点击暂停或继续"></button>
 <div class="pomTools">${B('暂停','pauseFocus()','pomPause')}${B('结束并记录','pomClose();finishFocus()')}</div>`
 document.body.append(n)
 n.onpointermove=n.onpointerdown=pomWake
 n.onfullscreenchange=()=>{if(!document.fullscreenElement)n.remove()}
 n.tabIndex=-1;n.focus()
 pomRender();pomWake()
 try{await n.requestFullscreen()}catch{}
}
function pomClose(){
 const n=$('#pomScreen')
 if(n&&document.fullscreenElement===n)document.exitFullscreen().catch(()=>{})
 n?.remove()
}
window.addEventListener('keydown',e=>{
 if(!$('#pomScreen'))return
 e.stopImmediatePropagation()
 if(e.key==='Escape')pomClose()
 else if(e.code==='Space'&&!e.repeat){e.preventDefault();pauseFocus()}
 pomWake()
},true)
