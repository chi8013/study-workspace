// Painted ridgelines, cedar silhouettes and lake reflections.
function paint(){
let w=2000,h=1200,c=sky.getContext("2d"),seed=104,r=()=>((seed=seed*16807%2147483647)/2147483647)
sky.width=w;sky.height=h
let grad=c.createLinearGradient(0,0,0,h)
;['#9ebac5','#e0dfcf','#ffdda9','#cca689','#83a6a1','#255059'].forEach((v,i)=>grad.addColorStop(i/5,v))
c.fillStyle=grad;c.fillRect(0,0,w,h)
let glow=c.createRadialGradient(1140,415,40,1140,415,650)
glow.addColorStop(0,'#fffbd6');glow.addColorStop(1,'#ffdfae00');c.fillStyle=glow;c.fillRect(0,0,w,h)
c.fillStyle='#fffce6';c.beginPath();c.arc(1140,418,66,0,7);c.fill()
function tree(x,y,t){
c.beginPath();c.moveTo(x,y-t)
for(let i=1;i<=14;i++)c.lineTo(x-t*(r()+.4)*i/110,y-t+i*t/14)
for(let i=14;i>=1;i--)c.lineTo(x+t*(r()+.4)*i/110,y-t+i*t/14)
c.fill()}
;['#beafa183','#aba39eaa','#839094af','#617f81ce','#406b6c','#245354','#133c40'].forEach((v,i)=>{
let y=0;c.fillStyle=v
for(let x=0;x<w;x++){
y=y*.991+r()*4-2
let z=555+52*i-Math.abs(x-1080)*(.11+i*.027)+78*Math.sin(x/238+i*1.94)+27*Math.sin(x/73+i*8)+7*Math.sin(x/18)+y
if(i>2)z+=Math.max(0,i*87-100-Math.abs(x-1080))*.72
if(z>730+i*14)continue
c.fillRect(x,z,1.5,740+i*14-z+r()*4)
if(i>=3&&r()<.23)tree(x,z+3,4+r()*(i-2)*14)
}})
for(let i=0;i<7000;i++){let x=r()*w,y=735+r()*470;c.fillStyle=Math.abs(x-1140)<r()*(y-500)*.48?'#ffe6ad44':'#ffffff16';c.fillRect(x,y,r()*62,.4+r()*2)}
for(let i=0;i<2;i++){c.fillStyle=i?'#102e31':'#16434a'
for(let x=0;x<w;x+=4){let t=Math.max(0,560-Math.min(x,w-x));tree(x,h+30,t*(.4+r()*.75)*(1-i*.4))}}
let a=c.getImageData(0,0,w,h);for(let i=0;i<a.data.length;i+=4){let n=r()*10-5;for(let j=0;j<3;j++)a.data[i+j]+=n}c.putImageData(a,0,0)
}
paint()

