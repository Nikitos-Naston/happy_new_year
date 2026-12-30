import {canvas} from './art.ts'
import {pixelsPerUnit,viewport} from './model.ts'
import type {GameState} from './game.ts'

// Offline renderer for a self-contained file, with the same model and draw order.
export function mount(state:GameState,walks:HTMLImageElement[]){
  const el=canvas(1,1)
  getContextAndResize()
  function getContextAndResize(){
    state.view=viewport(innerWidth,innerHeight)
    el.width=state.view.canvasWidth
    el.height=state.view.canvasHeight
    el.getContext('2d')!.imageSmoothingEnabled=false
  }
  window.addEventListener('resize',getContextAndResize)
  document.getElementById('game')!.append(el)
  const ctx=el.getContext('2d')!
  const {ground,props}=state.world
  let last=0
  function loop(now:number){
    state.tick((now-last)/1000)
    last=now
    const {x,y,frame}=state.player
    const {w,h}=state.view
    const left=Math.round(Math.max(0,Math.min(x-w/2,ground.width-w)))
    const top=Math.round(Math.max(0,Math.min(y-h/2,ground.height-h)))
    ctx.setTransform(pixelsPerUnit,0,0,pixelsPerUnit,-pixelsPerUnit*left,-pixelsPerUnit*top)
    ctx.drawImage(ground,0,0)
    function actor(){
      ctx.fillStyle='#263e766b'
      ctx.beginPath()
      ctx.ellipse(Math.round(x),Math.round(y),9,2.5,0,0,2*Math.PI)
      ctx.fill()
      ctx.drawImage(walks[state.hero],frame%4*96,Math.floor(frame/4)*128,96,128,
        Math.round(x)-12,Math.round(y)-30,24,32)
    }
    let drawn=false
    for(const prop of props){
      if(!drawn&&prop.depth>y){actor();drawn=true}
      ctx.drawImage(prop.image,prop.x,prop.y)
    }
    if(!drawn)actor()
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
}
