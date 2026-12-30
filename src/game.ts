import {Walker, viewport, cycle, type Direction} from './model.ts'
import {landscape} from './art.ts'
import plaza from './plaza.json'
import cast from './cast.json'

export const get=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
export const asset=(key:string)=>window.bundled?.images[key]??'./generated/'+key+'.png'
export const directions=['Юг','Запад','Восток','Север']
export async function picture(url:string){
  const img=new Image()
  img.src=url
  await img.decode()
  return img
}

export class GameState {
  world=landscape(plaza.width,plaza.height)
  player=new Walker(plaza.spawn)
  hero=0
  paused=false
  keys=new Map<string,Direction>()
  view=viewport(innerWidth,innerHeight)
  get id(){return cast[this.hero].id}
  tick(dt:number){
    if(!this.paused)this.player.tick(dt,[...this.keys.values()].at(-1),this.world.walls)
  }
  select(i:number){
    this.hero=cycle(this.hero,i,cast.length)
    const {name,role}=cast[this.hero]
    get('name').textContent=name
    get('role').textContent=role
    get<HTMLImageElement>('face').src=asset(this.id+'_base')
    get('count').textContent=String(this.hero+1).padStart(2,'0')+' / '+cast.length
  }
}

export function controls(state:GameState){
  const keys:Record<string,Direction>={ArrowDown:0,KeyS:0,ArrowLeft:1,KeyA:1,ArrowRight:2,KeyD:2,ArrowUp:3,KeyW:3}
  const clear=()=>{
    state.keys.clear()
    document.querySelectorAll('.held').forEach(el=>el.classList.remove('held'))
  }
  window.addEventListener('blur',clear)
  document.addEventListener('visibilitychange',clear)
  window.addEventListener('keydown',e=>{
    if(state.paused||e.ctrlKey||e.metaKey||e.altKey)return
    if(e.code in keys){
      e.preventDefault()
      if(!e.repeat)state.keys.set(e.code,keys[e.code])
    }
    if(!e.repeat&&['KeyQ','KeyE'].includes(e.code))state.select(e.code==='KeyQ'?-1:1)
  })
  window.addEventListener('keyup',e=>state.keys.delete(e.code))
  document.querySelectorAll<HTMLButtonElement>('[data-dir]').forEach(button=>{
    button.onpointerdown=e=>{
      e.preventDefault()
      button.setPointerCapture(e.pointerId)
      state.keys.set('p'+e.pointerId,Number(button.dataset.dir) as Direction)
      button.classList.add('held')
    }
    button.onlostpointercapture=button.onpointercancel=button.onpointerup=e=>{
      state.keys.delete('p'+e.pointerId)
      button.classList.remove('held')
    }
    button.oncontextmenu=e=>e.preventDefault()
  })
  get('prev').onclick=()=>state.select(-1)
  get('next').onclick=()=>state.select(1)
  get('inspect').addEventListener('click',clear)
  state.select(0)
}

export function snowfall(state:GameState){
  const layer=get<HTMLCanvasElement>('snow')
  const ctx=layer.getContext('2d')!
  const flakes=Array.from({length:400},()=>[Math.random(),Math.random(),Math.random()])
  const button=get('weather')
  button.onclick=()=>{
    layer.hidden=!layer.hidden
    button.setAttribute('aria-pressed',String(!layer.hidden))
  }
  let time=0,last=0
  function loop(now:number){
    requestAnimationFrame(loop)
    const dt=Math.min(.05,(now-last)/1000)
    last=now
    if(state.paused||layer.hidden)return
    time+=dt
    const {w,h}=state.view
    if(layer.width!==w||layer.height!==h){layer.width=w;layer.height=h}
    ctx.clearRect(0,0,w,h)
    for(let i=0;i<Math.min(flakes.length,w*h/650);i++){
      const [u,v,z]=flakes[i]
      const x=Math.floor((u*w+time*6+Math.sin(time+v*80)*4+w)%w)
      const y=Math.floor((v*h+time*(10+z*18))%h)
      const size=z>.83?2:1
      ctx.fillStyle=z>.4?'#ffffffed':'#ffffff98'
      ctx.fillRect(x,y,size,size)
    }
  }
  requestAnimationFrame(loop)
}
