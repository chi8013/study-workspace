async function bankPaper(i){
 let query=new URLSearchParams({course:activeCourse})
 if(i>=0){query.set('chapter',topics[i].chapter);query.set('topic',topics[i].topic)}
 let p=await api('banks/practice?'+query,{})
 await loadStudy();await openPaper(p.id)
}
function bankBox(en){
 let course=activeCourse
 let keyword=en?['四级 词库','英语 短语','英语 双语语料','英语 作文'][mode]:get(course).title+' 题库'
 modal(en?'英语资源':'课程题库',`<div class="stack"><div class="line"><input id="bankQ" value="${esc(keyword)}">${B('搜索 GitHub','findBanks()')}</div>
 <div id="webLinks"></div><div id="found"></div>
 ${en?'<h3>导入英语内容</h3>':coursePicker(course)}
 <small>请下载有权使用的文件并解压。支持 CSV、TSV、XLSX、JSON、JSONL、TXT。最多 8 MB、两万行。</small>
 ${en?`<select id="deckMode">${modes.map((m,i)=>`<option ${mode==i?'selected':''}>${m}</option>`).join('')}</select>`:''}
 <small>${en?'英文、中文、例句（可选）。TXT 可直接一行一条，英文与中文用 Tab 隔开。':'四选一单选题，表头为章节、知识点、题目、A、B、C、D、答案、解析。答案填 A 到 D。章节和知识点缺失时记为待分类。'}</small>
 <a id="sampleBank" download="template.csv">下载 CSV 示例</a>
 <input id="bankFile" type="file" accept=".xlsx,.txt,.csv,.tsv,.json,.jsonl">
 <div id="previewBank"></div></div>`)
 $('#sampleBank').href='data:text/csv;charset=utf-8,'+encodeURIComponent('\uFEFF'+(en?'英文,中文,例句\napple,苹果,I ate an apple.':'章节,知识点,题目,A,B,C,D,答案,解析\n存储系统,Cache 地址映射,按字节编址时块长 16 B 需要几位偏移？,2,3,4,5,C,2 的四次方等于 16'))
 let input=$('#bankQ'),file=$('#bankFile'),preview=$('#previewBank'),seq=0
 input.oninput=()=>{
 let q=encodeURIComponent(input.value+' '+(en?'csv json':'选择题 答案 Excel'))
 $('#webLinks').innerHTML=`<a target="_blank" rel="noopener" href="https://www.bing.com/search?q=${q}">网页搜索</a>　<a target="_blank" rel="noopener" href="https://github.com/search?type=repositories&q=${encodeURIComponent(input.value)}">GitHub 网页</a>`
 }
 input.oninput()
 input.onkeydown=e=>{if(e.key=='Enter')findBanks()}
 file.onchange=async()=>{
 let token=++seq;preview.textContent=''
 if(!file.files.length)return
 let data=new FormData()
 data.set('file',file.files[0]);data.set('mode',en?$('#deckMode').value:'题库');if(!en)data.set('course',course)
 preview.textContent='正在检查文件…'
 try{
 let r=await api('banks/import',data)
 if(seq!=token)return
 preview.innerHTML=`<p>可导入 ${r.count} · 重复 ${r.duplicates} · 格式错误 ${r.invalid}</p>${r.errors.length?'检查行 '+esc(r.errors.join('、')):''}${r.sample.map(x=>`<p>${esc([x.chapter,x.topic,x.question.slice(0,80),x.answer||x.options[x.correct]].filter(Boolean).join(' / '))}</p>`).join('')}${r.count?'<button id="importNow" class="dark">确认导入有效内容</button>':''}`
 if(r.count)$('#importNow').onclick=async e=>{
 e.target.disabled=true;file.disabled=true;const picker=$(en?'#deckMode':'#targetCourse');picker.disabled=true;data.set('commit','true')
 try{let result=await api('banks/import',data)
 if(en){mode=modes.indexOf(data.get('mode'));if(mode<3){bookIndex[mode]='custom';deckKind='new';deckFilter=''}}
 await go(en?5:1,en?'':course);notify('已导入 '+result.count+' 条')}finally{e.target.disabled=false;file.disabled=picker.disabled=false}
 }
 }catch(err){if(seq==token)preview.textContent=err.message}
 }
 if(en)$('#deckMode').onchange=file.onchange
 else $('#targetCourse').onchange=e=>{
 course=e.target.value;input.value=get(course).title+' 题库';input.oninput();$('#found').textContent='';file.onchange()
 }
}
async function findBanks(){
 let box=$('#found'),q=$('#bankQ').value.trim()
 if(!q)return
 box.textContent='正在搜索公开项目…'
 try{
 let hits=await api('banks/search?q='+encodeURIComponent(q))
 box.innerHTML=hits.map(x=>`<p><a href="https://github.com/${x.name.split('/').map(encodeURIComponent).join('/')}" target="_blank" rel="noopener">${esc(x.name)}</a> · ${esc(x.license||'许可未知')}<br>${esc((x.description||'').slice(0,110))}</p>`).join('')||'未找到项目，试试缩短关键词或网页搜索。'
 }catch(e){box.textContent=e.message}
}
