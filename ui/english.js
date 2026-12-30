const modes=['单词','短语','名句','作文']
const seeds=[
'resilient|有韧性的，能迅速恢复的|A resilient team learns from failure.',
'allocate|分配，划拨|Allocate time for revision every day.',
'precise|精确的|Use precise terms to describe the result.',
'curiosity|好奇心|Curiosity often begins with a small question.',
'sustain|维持，支撑|Short breaks help sustain attention.',
'consistent|前后一致的|Keep the units consistent.',
'evidence|证据|The evidence supports our conclusion.',
'interpret|解释，解读|How do you interpret the result?',
'inevitable|不可避免的|Some uncertainty is inevitable.',
'perspective|视角，观点|Try a different perspective.',
'account for|解释，占……比例|Small errors account for most of the difference.',
'in light of|考虑到，鉴于|We changed the plan in light of new evidence.',
'come up with|想出，提出|Can you come up with another example?',
'keep track of|记录，追踪|Keep track of your progress.',
'take for granted|认为理所当然|We often take for granted the time others give us.',
'give rise to|引起，导致|One answer can give rise to more questions.',
'by contrast|相比之下|The second task, by contrast, took minutes.',
'put into practice|付诸实践|The idea was easy to put into practice.',
'Knowledge is power.|知识就是力量。|Francis Bacon · 常见英译',
'Well done is better than well said.|说得好不如做得好。|Benjamin Franklin',
'Brevity is the soul of wit.|简洁是智慧的灵魂。|William Shakespeare · Hamlet',
'No man is an island.|没有人是一座孤岛。|John Donne',
'Hope is the thing with feathers.|希望是长着羽毛的东西。|Emily Dickinson',
'The child is father of the man.|童年塑造成年后的我们。|William Wordsworth',
'Last Friday, I tried to explain a program to a friend. I knew what each line did, yet I could not explain why the lines had to appear in that order. My friend drew three boxes on a sheet of paper and asked what passed between them. As I filled in the arrows, I noticed that the second step repeated part of the first. We removed it and ran the tests again. The program still worked. Since then, I have ended each study session by writing a short explanation for someone who has never seen my code.|Learning by Teaching · 以教促学|向同学讲代码 → 画图 → 找到重复步骤 → 养成讲解习惯',
'There is a small garden behind our library. For two years I walked past it with my eyes on my phone. One morning my battery died, and I noticed a handwritten sign asking students to help water the plants. I stayed for ten minutes and met a student from another department. We now take turns looking after the garden. My phone still travels with me, but I leave it in my bag on the way to class. A few quiet minutes give me time to notice what is happening around me.|A Small Change · 一个小改变|花园 → 手机没电 → 结识朋友 → 留意身边的人和事'
].map((s,i)=>{let [question,answer,notes]=s.split('|'),topic=modes[i<10?0:i<18?1:i<24?2:3];return {kind:'card',title:topic=='作文'?answer:question,topic,question,answer,notes}})
function speak(t){
 speechSynthesis.cancel();let u=new SpeechSynthesisUtterance(t);u.lang='en-US';u.rate=.85;speechSynthesis.speak(u)
}
function norm(t){return t.toLowerCase().replace(/[’‘]/g,"'").replace(/[^a-z0-9']+/g,' ').trim()}
function lines(t){return t.match(/[^.!?]+[.!?]*\s*/g)||[t]}
function diff(a,b){
 let x=norm(a).split(' '),y=norm(b).split(' '),l=x.length,m=y.length
 if(l*m>2000000)return '文本过长，请逐句核对'
 let d=Array.from({length:l+1},()=>new Uint16Array(m+1))
 for(let i=1;i<=l;i++)for(let j=1;j<=m;j++)d[i][j]=x[i-1]==y[j-1]?d[i-1][j-1]+1:Math.max(d[i-1][j],d[i][j-1])
 let out=[]
 while(l||m){if(l&&m&&x[l-1]==y[m-1]){out.unshift(x[--l]);m--}else if(l&&(!m||d[l-1][m]>=d[l][m-1]))out.unshift('<bdi class="bad">【'+x[--l]+'】</bdi>');else out.unshift('<del>'+y[--m]+'</del>')}
 return out.join(' ')
}
