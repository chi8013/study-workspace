function videoBV(url){return url.match(/^https?:\/\/(?:(?:www|m)\.)?bilibili\.com\/video\/(BV[a-zA-Z0-9]{10})(?:[/?#]|$)/)?.[1]}
function videoTime(n){return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')}
async function searchBV(){
 let box=$('#bvHits'),q=$('#videoQuery').value.trim()
 box.textContent='正在搜索…'
 try{
 if(!q)throw Error('请输入搜索词')
 let hits=window.studyDesktop?await new Promise((resolve,reject)=>{
 let id=crypto.randomUUID()
 let timeout=setTimeout(()=>reject(Error('搜索超时，请打开 B 站搜索页')),22000)
 window.bvParts=(token,counts)=>{
 if(token!==id||!box.isConnected)return
 for(let node of box.querySelectorAll('[data-bvid]')){
 let n=counts[node.dataset.bvid]
 if(Number.isInteger(n)&&n>0){node.textContent='共 '+n+' 集';node.dataset.total=n}
 else if(counts.done||n===0)node.textContent='集数未知'
 }
 }
 window.bvReturn=(token,items)=>{if(id===token){clearTimeout(timeout);resolve(items)}}
 if(window.nativeStudy)chrome.webview.postMessage(['search',id,q]);else window.bvRequest=[id,q]
 }):await api('videos/search?q='+encodeURIComponent(q))
 if(!box.isConnected||q!==$('#videoQuery').value.trim())return
 box.textContent=hits.length?'':'没有找到视频，试试其他关键词'
 for(let x of hits){
 let row=document.createElement('div'),b=document.createElement('button')
 if(!/^BV[a-zA-Z0-9]{10}$/.test(x.bvid))continue
 row.className='bvResult'
 let preview=document.createElement('button'),meta=document.createElement('small')
 preview.type='button';preview.className='bvPreview'
 let cover=document.createElement('span'),title=document.createElement('strong'),copy=document.createElement('span'),parts=document.createElement('small')
 cover.className='bvCover';cover.textContent='▶'
 if(/^(https:)?\/\/i\d+\.hdslb\.com\//.test(x.pic||'')){
 let img=new Image();img.alt='';img.referrerPolicy='no-referrer';img.loading='lazy';img.onerror=()=>img.remove()
 showCourseCover(x.bvid,x.pic);img.src=x.pic.replace(/^\/\//,'https://');cover.append(img)
 }
 let duration=document.createElement('span');duration.textContent=x.duration||'时长未知';cover.append(duration)
 title.textContent=x.title;preview.title=x.title;meta.textContent='UP · '+(x.author||'未知')
 parts.dataset.bvid=x.bvid;parts.textContent=window.nativeStudy?'查询集数…':'集数未知'
 copy.append(title,meta,parts);preview.append(cover,copy);row.append(preview)
 const add=()=>{let n=parts.dataset.total;if(n&&+n<=5000)$('#studyForm').elements.total.value=n;selectBV(x.bvid,x.title)}
 preview.onclick=()=>{
 if(!window.previewBridge){window.open('https://www.bilibili.com/video/'+x.bvid,'_blank','noopener');return}
 window.addPreview=()=>{if(row.isConnected)add()}
 chrome.webview.postMessage(['preview',x.bvid])
 }
 b.type='button';b.textContent='加入课程';b.onclick=add
 row.append(b);box.append(row)
 }
 }catch(e){box.textContent=e.message}
}
function selectBV(bv,title){
 if(!/^BV[a-zA-Z0-9]{10}$/.test(bv)||!D.open||!$('#videoQuery'))return
 let form=$('#studyForm')
 if(form.querySelector('.dark').disabled)return
 form.elements.url.value='https://www.bilibili.com/video/'+bv
 form.elements.title.value=title.trim().slice(0,180)
 form.requestSubmit()
}
function biliAccount(){
 modal('B 站账号',`<div class="stack"><p>登录后，从应用内打开完整版即可使用 B 站账号。登录状态由应用专用的 Edge 配置保存，与日常浏览器分开。</p>
 <a class="biliLogin" target="_blank" rel="noopener noreferrer" href="https://passport.bilibili.com/login" id="loginBV">打开 B 站官方登录页</a>
 <a target="_blank" rel="noopener noreferrer" href="https://www.bilibili.com/">查看账号或在头像菜单退出</a>
 <label>默认播放方式<select id="preferredBV"><option value="full">B 站完整版 · 独立窗口</option><option value="embed">内嵌播放器 · 快速预览</option></select></label>
 <small>仅在 B 站官方页面扫码或输入账号信息。选择登录会默认使用完整版，可随时切换。</small></div>`)
 const choice=$('#preferredBV')
 if(window.nativeStudy){
 choice.options[0].text='应用内播放 · B 站完整版'
 $('#loginBV').nextElementSibling.onclick=e=>{e.preventDefault();chrome.webview.postMessage(['account'])}
 }
 choice.value=localStorage.biliMode||(window.nativeStudy?'full':'embed')
 choice.onchange=()=>localStorage.biliMode=choice.value
 $('#loginBV').onclick=e=>{choice.value=localStorage.biliMode='full';if(window.nativeStudy){e.preventDefault();chrome.webview.postMessage(['login'])}}
}
function watchBV(id,reviewPart=1){
 let x=learning.links.find(a=>a.id===id),m=get(id),bv=videoBV(m.url)
 let replay=x.done===x.total,part=replay?reviewPart:x.done+1,start=replay?0:x.seconds,session=crypto.randomUUID()
 const useFull=window.fullBridge&&(localStorage.biliMode||(window.nativeStudy?'full':'embed'))==='full'
 const embedURL=`https://player.bilibili.com/player.html?bvid=${bv}&page=${part}&p=${part}&t=${start}&autoplay=0`
 modal(esc(m.title),`<p>第 ${part} / ${x.total} 集　${esc(x.pages[part-1]?.title)}</p>
 <iframe id="watchFrame" name="studyPlayer" data-session="${session}" data-bv="${bv}" data-start="${start}" data-part="${part}" allowfullscreen allow="autoplay; fullscreen" style="width:100%;aspect-ratio:16/9;border:0;border-radius:14px" src="${useFull?'about:blank':embedURL}"></iframe>
 <p id="watchStatus">${replay?'回看模式，保留完成记录':'上次 '+videoTime(start)+' · 等待播放器连接，可手动记录'}</p>
 <div id="watchActions">${window.nativeStudy?'<button type="button" id="withCoach">随堂问答</button>':''}${B('手动记录',`D.close();editMedia('${id}')`)} <a href="https://passport.bilibili.com/login" target="_blank" rel="noopener noreferrer" onclick="localStorage.biliMode='full';notify('登录后请使用 B 站完整版')">登录 B 站</a> <button type="button" id="fullPlayer"  class="dark">B 站完整版</button></div>`)
 D.style.width='min(950px,92vw)';D.style.maxWidth='95vw'
 let frame=$('#watchFrame'),status=$('#watchStatus'),actions=$('#watchActions'),last=start,finished=false,saving=false
 const full=$('#fullPlayer')
 const embed=embedURL
 window.fullStopped=message=>{delete frame.dataset.full;status.textContent=message;full.textContent='返回内嵌播放'}
 full.onclick=()=>{
 if(!window.fullBridge){window.open(`https://www.bilibili.com/video/${bv}?p=${part}&t=${last}`,'_blank','noopener');status.textContent='普通浏览器模式，原站进度需手动记录';return}
 if(frame.hidden){
 delete frame.dataset.full
 frame.hidden=false;frame.dataset.start=last;frame.src=embed.replace(/&t=\d+/, '&t='+last)
 full.textContent='B 站完整版';status.textContent='正在恢复内嵌播放，请暂停原站视频'
 }else{
 frame.hidden=true;frame.src='about:blank';frame.dataset.start=last;frame.dataset.full='1'
 full.textContent='返回内嵌播放';status.textContent='正在打开原站，保持此窗口以同步本集进度'
 if(window.nativeStudy)chrome.webview.postMessage(['play',session,bv,String(part),String(last),JSON.stringify({id,course:get(m.parent)?.title,title:m.title,chapter:m.chapter,topic:m.topic,part,unit:x.pages[part-1]?.title})])
 }
 }
 if(window.nativeStudy){
 $('#withCoach').onclick=()=>{if(!frame.hidden)full.click();chrome.webview.postMessage(['coach'])}
 const login=actions.querySelector('a')
 login.onclick=e=>{e.preventDefault();chrome.webview.postMessage(['login'])}
 window.nativeBack=()=>{if(!finished)D.close()}
 }
 if(useFull)full.click()
 D.addEventListener('close',()=>{window.fullStopped=null;frame.remove();D.style.width='';D.style.maxWidth='';window.watchTick=null;if((tab==0||tab==1)&&!$('#paper'))draw()},{once:true})
 window.watchTick=async(token,seconds,end,paused)=>{
 if(session!==token||finished||!frame.isConnected)return
 studioVideo(id,token,seconds,paused)
 if(saving){if(end)setTimeout(()=>window.watchTick?.(token,seconds,true,paused),150);return}
 if(replay&&!end){status.textContent='回看 · '+videoTime(seconds);return}
 if(!end&&seconds===last){status.textContent=(frame.dataset.full?'完整版 · 已同步 · ':'已同步 · ')+videoTime(seconds);return}
 saving=true
 try{
 let done=end?part:part-1
 if(!replay){
 let r=await api('study/link/'+id,{done,seconds:end?0:seconds,finished:end},'PUT')
 x.done=done;x.seconds=end?0:seconds;last=seconds
 if(end){await loadStudy();if(r.paper)actions.innerHTML=B('开始随堂练习',`D.close();openPaper('${r.paper}')`,'dark')
 else actions.textContent='没有匹配的本地题目，可在课程页选择知识点出题。'}
 }
 status.textContent=end?'本集已完成':(frame.dataset.full?'完整版 · 已同步 · ':'已同步 · ')+videoTime(seconds)
 if(end){
 delete frame.dataset.full;finished=true
 if(part<x.total){
 let next=document.createElement('button');next.textContent='下一集';next.onclick=()=>{D.close();D.addEventListener('close',()=>watchBV(id,part+1),{once:true})};actions.append(next)
 }
 }
 }catch(e){status.textContent='进度未同步，正在重试';if(end)setTimeout(()=>window.watchTick?.(token,seconds,true,paused),3000)}finally{saving=false}
 }
}

function showCourseCover(bv,source){
 if(!/^BV[a-zA-Z0-9]{10}$/.test(bv)||!/^((https?:)?\/\/)i\d+\.hdslb\.com\//.test(source||''))return
 let url=source.replace(/^(http:)?\/\//,'https://')
 try{localStorage.setItem('cover:'+bv,url)}catch{}
 for(let el of document.querySelectorAll(`[data-cover="${bv}"]`)){
 if(el.querySelector('img'))continue
 let img=new Image()
 img.alt='';img.referrerPolicy='no-referrer'
 img.onerror=()=>{img.remove();localStorage.removeItem('cover:'+bv)}
 img.src=url;el.prepend(img)
 }
}
function courseCover(bv,x,title){
 queueMicrotask(()=>{
 let pic=localStorage.getItem('cover:'+bv)
 if(pic)showCourseCover(bv,pic)
 else if(window.nativeStudy)chrome.webview.postMessage(['cover',bv])
 })
 return `<button type="button" class="courseThumb" data-cover="${bv}" aria-label="播放 ${esc(title)}" onclick="watchBV('${x.id}')"><span>▶</span><small>${x.done===x.total?'已完成':'第 '+(x.done+1)+' / '+x.total+' 集'}</small></button>`
}
