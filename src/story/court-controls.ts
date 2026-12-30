import {shotZone,type ShotResult} from './basketball.ts'
import type {Animate} from './types.ts'

type Decision='aim'|'pass'|'auto'
type Button={text:string,value:Decision}
const button=(text:string,click:()=>void)=>{
  const element=document.createElement('button')
  element.type='button'
  element.textContent=text
  element.onclick=click
  return element
}
function hint(text:string){
  const line=document.createElement('div')
  line.className='court-hint'
  line.textContent=text
  line.setAttribute('role','status')
  return line
}
function commands(panel:HTMLElement){
  const row=document.createElement('div')
  row.className='court-buttons'
  panel.append(row)
  return row
}
export async function courtChoice(panel:HTMLElement,text:string,choices:Button[],skip:string,animate:Animate,finish:()=>void):Promise<Decision>{
  let answer:Decision='auto'
  let selected=false
  const choose=(value:Decision)=>{
    if(selected)return
    selected=true
    answer=value
    finish()
  }
  panel.replaceChildren(hint(text))
  const row=commands(panel)
  const controls=[...choices,{text:skip,value:'auto' as const}]
  for(const entry of controls)row.append(button(entry.text,()=>choose(entry.value)))
  panel.hidden=false
  row.querySelector('button')?.focus({preventScroll:true})
  try{await animate(Infinity);return answer}
  finally{panel.hidden=true;panel.replaceChildren()}
}

export async function measureShot(panel:HTMLElement,misses:number,skip:string,animate:Animate,finish:()=>void,
  result:(power:number)=>ShotResult){
  const radius=shotZone(misses)
  let power=0
  let selected:ShotResult|'auto'|undefined
  const choose=(answer:ShotResult|'auto')=>{
    if(selected)return
    selected=answer
    finish()
  }
  const track=document.createElement('div')
  track.className='court-power'
  const zone=document.createElement('i')
  zone.className='court-target'
  const start=Math.max(0,.58-radius),end=Math.min(1,.58+radius)
  zone.style.left=start*100+'%'
  zone.style.width=(end-start)*100+'%'
  const pointer=document.createElement('b')
  pointer.className='court-pointer'
  track.append(zone,pointer)
  panel.replaceChildren(hint(misses?'Цель стала шире. Брось, когда метка войдёт в светлую зону.':
    'Нажми «Выпустить» в светлой зоне.'),track)
  const row=commands(panel)
  const release=button('Выпустить',()=>choose(result(power)))
  row.append(release,button(skip,()=>choose('auto')))
  panel.hidden=false
  release.focus({preventScroll:true})
  const started=performance.now()
  let frame=0
  const draw=(now:number)=>{
    const cycle=((now-started)%1650)/1650
    power=1-Math.abs(2*cycle-1)
    pointer.style.left=power*100+'%'
    frame=requestAnimationFrame(draw)
  }
  frame=requestAnimationFrame(draw)
  try{
    await animate(Infinity)
    return selected??'auto'
  }finally{
    cancelAnimationFrame(frame)
    panel.hidden=true
    panel.replaceChildren()
  }
}
