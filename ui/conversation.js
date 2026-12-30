let pendingChat=null,chatModel='deepseek-flash'
function deleteChat(){
 if(busy)return notify('请等当前回复完成后再删除')
 const id=thread
 if(!id)return
 modal('删除这段对话？',`<p>将永久删除「${esc(ai.threads.find(t=>t.thread===id)?.title)}」的全部消息。</p>
 <div class="row">${B('取消','D.close()')}<button type="button" id="removeThread" style="color:#c22">确认删除</button></div>`)
 $('#removeThread').onclick=async e=>{
 e.target.disabled=true
 try{
 await api('ai/chats/'+id,undefined,'DELETE')
 if(thread===id){thread='';draft=''}
 D.close()
 ai=await api('ai')
 if(tab===6)draw()
 notify('对话已删除')
 }finally{e.target.disabled=false}
 }
}
function showPending(log){
 if(!pendingChat||thread!==pendingChat.id)return
 log.querySelector('.center')?.remove()
 log.insertAdjacentHTML('beforeend',`<p class="msg mine">${esc(pendingChat.message)}</p><p class="msg" role="status">思考中…</p>`)
 log.scrollTop=log.scrollHeight
}
async function loadChat(){
 const log=$('.log'),input=$('#message'),model=$('#model')
 model.value=chatModel
 model.onchange=()=>chatModel=model.value
 input.oninput=e=>draft=e.target.value
 input.onkeydown=e=>{
 if(e.key!=='Enter'||e.shiftKey||e.isComposing||e.keyCode===229)return
 e.preventDefault()
 if(!e.repeat)send()
 }
 $('.chat button').disabled=busy
 const messages=thread?await api('ai/chats/'+thread):[]
 if(!log.isConnected)return
 log.innerHTML=messages.length?messages.map(x=>`<p class="msg mine">${esc(x.question)}</p><p class="msg">${esc(x.answer)}</p>`).join(''):'<div class="center"><h2>今天想弄懂什么？</h2><p>可以粘贴报错、讨论错题，或请我润色英文作文。</p></div>'
 showPending(log)
 log.scrollTop=log.scrollHeight
}
async function send(){
 if(busy||!draft.trim())return
 if(!ai.ready)return settings()
 const message=draft
 pendingChat={id:thread,message}
 busy=true
 $('#message').value=draft=''
 $('.chat button').disabled=true
 showPending($('.log'))
 $('#message').focus()
 try{
 let r=await api('ai/send',{message,thread,model:chatModel})
 thread=r.thread
 }catch(e){
 draft=message+(draft?'\n'+draft:'')
 notify(e.message)
 }finally{
 pendingChat=null;busy=false
 try{ai=await api('ai')}finally{if(tab===6){draw();$('#message').focus()}}
 }
}
