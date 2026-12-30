import type Phaser from 'phaser'
import type {Action,Animate,Point} from './types.ts'

type Bus=Extract<Action,{op:'vehicle'}>
type State=Extract<Action,{op:'vehicleState'}>

// Local coordinates refer to the 180 × 60 cutout. The body and light layer travel together.
export class Transit {
  private image:Phaser.GameObjects.Image
  private layer:Phaser.GameObjects.Graphics
  private power:number
  private door=0
  private elapsed=0
  private boarded=false
  linked=0
  constructor(scene:Phaser.Scene,config:Bus){
    this.power=config.powered?1:0
    this.image=scene.add.image(config.x-90,config.y-30,'art-'+config.name).setOrigin(0).setDepth(1)
    this.layer=scene.add.graphics().setDepth(2)
    this.draw(0)
  }
  draw(ms:number){
    this.elapsed+=ms
    const g=this.layer.clear().setPosition(this.image.x,this.image.y)
    const blink=.45+.45*Math.sin(this.elapsed*.006)
    function lamp(x:number,y:number,color:number,intensity:number,r=6){
      for(const size of [r,r*.6])g.fillStyle(color,intensity*.18).fillCircle(x,y,size)
      g.fillStyle(color,intensity).fillRect(x-1,y-1,3,2)
    }
    for(const x of [6,31,60,120,166])lamp(x,51,0xff9a32,this.power ? .75 : blink)
    for(let i=0;i<3;i++){
      const on=i<this.linked||this.power>0
      lamp(12+i*4,44,on?0x6aff98:0xffae38,on?1:blink,3)
    }
    if(!this.power)return
    const a=this.power
    for(const x of [10,29,48,87,106,125]){
      g.fillStyle(0xffad48,.79*a).fillRect(x,20,16,14)
      g.fillStyle(0xffdc83,.9*a).fillRect(x,20,16,9)
      g.fillStyle(0xfff7ce,a).fillRect(x+2,20,12,2)
      g.fillStyle(0x64394f,.7*a).fillRect(x+2,31,6,3).fillRect(x+11,31,4,3)
      if(this.boarded&&x>=87){
        g.fillStyle(0x562e41,.88*a).fillCircle(x+9,28,2.7).fillRect(x+5,30,8,4)
        g.fillStyle(0xb64949,a).fillRect(x+6,25,6,2)
      }
    }
    for(const x of [69,78,147,156]){
      g.fillStyle(0xf1a342,.6*a).fillRect(x,22,6,28)
      g.fillStyle(0xffdf8b,.9*a).fillRect(x,22,6,12)
    }
    if(this.door>0){
      const w=Math.round(this.door*9)
      g.fillStyle(0x673e40,1).fillRect(154-w,20,2*w,34)
      g.fillStyle(0xffd77b,1).fillRect(154-w,21,2*w,23)
      for(let y=45;y<=53;y+=4)g.fillStyle(0xffb95e,1).fillRect(154-w,y,2*w,2)
    }
    lamp(170,44,0xfff5bc,a,13)
    for(let i=0;i<45;i++){
      const radius=2+Math.floor(i*.25)
      g.fillStyle(0xffeda1,.34*a*(1-i/45)).fillRect(172+i,44+Math.round(i*.2)-radius,1,2*radius)
    }
  }
  async state(a:State,animate:Animate){
    await animate(a.ms,t=>{
      if(a.state==='power')this.power=t
      else this.door=a.state==='open'?t:1-t
    })
    if(a.state==='close')this.boarded=true
  }
  async depart(distance:number,ms:number,animate:Animate){
    const from=this.image.x
    await animate(ms,t=>this.image.setX(Math.round(from+distance*t*t)))
  }
}

export function reaction(scene:Phaser.Scene,point:Point,height:number,kind:Extract<Action,{op:'react'}>['kind'],target?:Point){
  const g=scene.add.graphics().setDepth(1100)
  return (t:number)=>{
    if(t===1){g.destroy();return}
    const x=Math.round(point.x),y=Math.round(point.y-height-9)
    g.clear()
    if(kind==='scan'&&target){
      const tx=target.x,ty=target.y+Math.round(Math.sin(t*Math.PI*10)*6)
      g.fillStyle(0x66ffed,.26).fillTriangle(x,y+11,tx-9,ty,tx+9,ty)
      g.fillStyle(0xbffff7,1).fillRect(tx-9,ty,18,1)
      g.fillStyle(0x61ffdc,.25).fillCircle(x,y+11,6)
    }else if(kind==='thinking'){
      g.fillStyle(0x102343,.95).fillRoundedRect(x-11,y-6,23,11,3)
      for(let i=0;i<3;i++)g.fillStyle(0xffde86,(Math.floor(t*8)%3===i)?1:.28).fillRect(x-7+i*6,y-2,3,3)
    }else if(kind==='question'){
      const top=y-6-Math.round(Math.sin(Math.PI*t)*5)
      const rows=['01110','10001','00001','00010','00100','00000','00100']
      g.fillStyle(0x142542,.94).fillRoundedRect(x-8,top-3,17,20,3)
      g.fillStyle(0xffe6a3)
      rows.forEach((row,j)=>{for(let i=0;i<5;i++)if(row[i]==='1')g.fillRect(x-5+i*2,top+j*2,2,2)})
    }else if(kind==='wave'){
      const hand=x+9+Math.round(Math.sin(t*5*Math.PI)*3),base=y+14
      g.lineStyle(3,0x9e5745).lineBetween(x+4,base+6,hand,base)
      g.fillStyle(0xe4af86).fillRect(hand-2,base-3,5,4).fillRect(hand,base-5,2,2)
    }else if(kind==='music'){
      const palette=[0xffd671,0x9aebff,0xfb9ebe]
      for(const [index,color] of palette.entries()){
        const phase=(t*2+index/3)%1
        const dx=x+(index-1)*12
        const dy=Math.round(y-phase*18)
        g.fillStyle(color,Math.sin(phase*Math.PI)).fillRect(dx,dy+5,4,3)
          .fillRect(dx+3,dy,1,7).fillRect(dx+4,dy,3,2)
      }
    }else if(kind==='thanks'){
      const top=y-4-Math.round(Math.sin(Math.PI*t)*5)
      const rows=['0110110','1111111','1111111','0111110','0011100','0001000']
      g.fillStyle(0xf64d56,1)
      rows.forEach((row,j)=>{for(let i=0;i<7;i++)if(row[i]==='1')g.fillRect(x-7+2*i,top+j*2,2,2)})
    }else{
      for(let i=0;i<6;i++){
        const angle=i*Math.PI/3,r=9+5*Math.sin(t*12)
        const px=Math.round(x+r*Math.cos(angle)),py=Math.round(y+6+r*Math.sin(angle))
        g.fillStyle(0xffeb74,1-t*.6).fillRect(px-2,py,5,1).fillRect(px,py-2,1,5)
      }
    }
  }
}
