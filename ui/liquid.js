// Remap the backdrop along the inward normal of a rounded rectangle.
(()=>{
const ns='http://www.w3.org/2000/svg'
const svg=document.createElementNS(ns,'svg')
svg.style.cssText='width:0;height:0;position:fixed;pointer-events:none'
document.body.append(svg)
const motion=matchMedia('(prefers-reduced-motion: reduce)')
function lens(el,id){
 if(!el||!el.offsetWidth||!el.offsetHeight)return
 const w=el.offsetWidth,h=el.offsetHeight
 const radius=Math.min(w/2,h/2,parseFloat(getComputedStyle(el).borderRadius)||22)
 const size=[w,h,radius].join('-')
 const old=svg.querySelector('#'+id)
 if(old?.dataset.size!==size){
 const cv=document.createElement('canvas')
 cv.width=w;cv.height=h
 const ctx=cv.getContext('2d'), pixels=ctx.createImageData(w,h)
 const band=Math.min(radius,22)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
 const dx=x+.5-w/2,dy=y+.5-h/2
 const nx=Math.max(0,Math.abs(dx)-w/2+radius)*Math.sign(dx)
 const ny=Math.max(0,Math.abs(dy)-h/2+radius)*Math.sign(dy)
 const dist=Math.sqrt(nx*nx+ny*ny)
 const t=Math.max(0,Math.min(1,(radius-dist)/band))
 const power=dist?124*(1-t)**1.5/dist:0
 const k=(y*w+x)*4
 pixels.data[k]=128-power*nx
 pixels.data[k+1]=128-power*ny
 pixels.data[k+3]=255
 }
 ctx.putImageData(pixels,0,0)
 const filter=document.createElementNS(ns,'filter')
 filter.id=id;filter.dataset.size=size
 filter.innerHTML='<feImage x="0" y="0" width="'+w+'" height="'+h+'" href="'+cv.toDataURL()+'" result="field"/><feDisplacementMap in="SourceGraphic" in2="field" xChannelSelector="R" yChannelSelector="G" scale="'+band*1.85+'"/>'
 for(const [k,v] of Object.entries({x:0,y:0,width:w,height:h,filterUnits:'userSpaceOnUse','color-interpolation-filters':'sRGB'}))filter.setAttribute(k,v)
 if(old)old.replaceWith(filter);else svg.append(filter)
 }
 el.style.setProperty('--bend','url(#'+id+')')
}
let wait
function optics(){
 clearTimeout(wait)
 wait=setTimeout(()=>['nav','header aside','dialog[open]','#mini','.seg','main>.glass>.row.wrap'].forEach((s,i)=>lens(document.querySelector(s),'lens'+i)),90)
}
let prev={}
function animate(){
 for(const sel of ['nav button.active','.seg .chosen','main>.glass>.row.wrap .active']){
 const el=document.querySelector(sel)
 if(!el){delete prev[sel];continue}
 const x=el.offsetLeft,y=el.offsetTop,before=prev[sel]
 if(before&&before.el!==el&&!motion.matches){
 const dx=before.x-x,dy=before.y-y
 if(dx||dy){
 const glass=document.createElement('i')
 glass.className='travelling'
 el.prepend(glass)
 el.classList.add('moving')
 const travel=glass.animate([
 {transform:'translate('+dx+'px,'+dy+'px)'},
 {transform:'translate('+dx*.38+'px,'+dy*.38+'px) scale('+(dx?'1.19,.96':'.965,1.24')+')',offset:.42},
 {transform:'translate('+-Math.sign(dx)*2+'px,'+-Math.sign(dy)*2+'px) scale(1.02,.98)',offset:.78},
 {transform:'none'}],{duration:355,easing:'cubic-bezier(.22,.62,.27,1)'})
 travel.onfinish=travel.oncancel=()=>{glass.remove();el.classList.remove('moving')}
 }
 }
 prev[sel]={x,y,el}
 }
 optics()
}
const watch=new MutationObserver(animate)
for(const sel of ['nav','header','main'])watch.observe(document.querySelector(sel),{childList:true})
watch.observe(document.querySelector('dialog'),{attributes:true,attributeFilter:['open']})
const resize=new ResizeObserver(optics)
for(const sel of ['nav','header','dialog'])resize.observe(document.querySelector(sel))
let frame
document.addEventListener('pointermove',e=>{
 if(motion.matches||frame)return
 frame=requestAnimationFrame(()=>{
 frame=0
 for(const el of document.querySelectorAll('nav,header aside,#mini,.seg,nav .active,.dark,main>.glass>.row.wrap')){
 const r=el.getBoundingClientRect()
 if(e.clientX<r.left-155||e.clientX>r.right+155||e.clientY<r.top-155||e.clientY>r.bottom+155){
 if(el.style.getPropertyValue('--x')){el.style.removeProperty('--x');el.style.removeProperty('--y')}
 continue
 }
 el.style.setProperty('--x',(e.clientX-r.left)+'px')
 el.style.setProperty('--y',(e.clientY-r.top)+'px')
 }
 })
})
animate()
})()
