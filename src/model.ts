export type Rect = { x:number, y:number, w:number, h:number }
export type Direction = 0 | 1 | 2 | 3
const axes = [[0,1],[-1,0],[1,0],[0,-1]]

export function facing(dx:number,dy:number,fallback:Direction=0):Direction{
  if(dx===0&&dy===0)return fallback
  return Math.abs(dx)>Math.abs(dy)?dx<0?1:2:dy<0?3:0
}

export function cycle(index:number, step:number, count:number){
  return (index+step+count)%count
}

const cameraZoom=1.25
// Match the prepared walk sheets so a 96×128 frame reaches the canvas intact.
export const pixelsPerUnit=4

export function viewport(width:number,height:number){
  const scale=cameraZoom*Math.max(1,Math.round(Math.max(width/455,height/310)))
  const w=Math.min(960,Math.ceil(width/scale))
  const h=Math.min(640,Math.ceil(height/scale))
  return {scale,w,h,canvasWidth:w*pixelsPerUnit,canvasHeight:h*pixelsPerUnit}
}

export class Walker {
  x:number
  y:number
  row:Direction=0
  phase=0
  moving=false
  constructor(spawn:{x:number,y:number}){
    this.x=spawn.x
    this.y=spawn.y
  }
  get frame(){return this.row*4+(this.moving?Math.floor(this.phase)%4:1)}

  tick(seconds:number,dir:Direction|undefined,walls:Rect[]){
    const dt=Math.max(0, Math.min(.05, seconds))
    this.moving=false
    if(dir!==undefined){
      if(this.row!==dir) this.phase=0
      this.row=dir
      const x=this.x+axes[dir][0]*dt*65
      const y=this.y+axes[dir][1]*dt*65
      if(!walls.some(b=>x+5>b.x&&x-5<b.x+b.w&&y+2>b.y&&y-2<b.y+b.h)){
        this.x=x
        this.y=y
        this.moving=true
      }
    }
    this.phase=this.moving?(this.phase+dt*8)%4:0
  }
}
