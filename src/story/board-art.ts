import {finishCell, type EventId} from './board-game.ts'

export const boardSize={width:600,height:395}
const path=[
  [88,265],[229,265],[371,265],[512,265],
  [512,168],[371,168],[229,168],[88,168],
  [88,71],[229,71],[371,71],[512,71]
]
const offsets=[[-15,-4],[14,-4],[-15,16],[14,16]]
const colors=['#ffc66b','#72b7e5','#e98382','#84c19c']
const shadows=['#89513c','#364e80','#824656','#426752']
const shapes=[
  ['01110','11111','11111','11111','01110'],
  ['00100','01110','11111','01110','00100'],
  ['11111','11111','11111','11111','11111'],
  ['00100','00100','01110','01110','11111']
]

export type BoardImages={
  terrain:CanvasImageSource,die:CanvasImageSource,box:CanvasImageSource,throwing:CanvasImageSource,
  frameWidth:number,frameHeight:number,frames:number
}
type Frame={
  positions:number[],completed:Set<EventId>,focus?:number,roll?:{progress:number,value:number,player:number},
  reveal?:number,pack?:number,celebrate?:boolean,repairing?:EventId,aid?:{event:EventId,progress:number},time:number
}
const mix=(from:number,to:number,t:number)=>from+(to-from)*t
function onPath(position:number){
  const index=Math.min(finishCell,Math.floor(position))
  const a=path[index],b=path[Math.min(index+1,finishCell)]
  return [mix(a[0],b[0],position-index),mix(a[1],b[1],position-index)]
}

export function paintBoard(ctx:CanvasRenderingContext2D,art:BoardImages,frame:Frame){
  const {width,height}=boardSize
  const {positions,completed,roll,repairing,time}=frame
  const {reveal=1,pack=0}=frame
  function box(x:number,y:number,w:number,h:number,color:string){
    ctx.fillStyle=color
    ctx.fillRect(Math.round(x),Math.round(y),w,h)
  }
  function disk(x:number,y:number,r:number,color:string){
    ctx.fillStyle=color
    ctx.beginPath()
    ctx.arc(x,y,r,0,Math.PI*2)
    ctx.fill()
  }
  function pixels(x:number,y:number,rows:string[],size:number,color:string){
    rows.forEach((row,index)=>{
      for(let i=0;i<row.length;i++)if(row[i]==='1')box(x+i*size,y+index*size,size,size,color)
    })
  }
  function star(x:number,y:number){
    pixels(x-10,y-12,['000010000','000111000','111111111','011111110','001111100','001101100','011000110'],
      2,'#ffcb71')
    box(x-2,y-9,3,7,'#fff2b6')
  }
  function bridge(x:number,y:number,open:boolean){
    box(x-29,y-8,58,18,'#8eacc8')
    for(let i=0;i<8;i++){
      if(!open&&(i===3||i===4))continue
      box(x-25+i*7,y-7,5,14,'#5d4352')
      box(x-25+i*7,y-8,5,2,'#e0ad7b')
    }
    if(open){
      box(x-26,y-11,54,2,'#80584f')
      box(x-26,y+7,54,2,'#80584f')
    }
  }
  function lamp(x:number,y:number,on:boolean){
    if(on){disk(x,y-7,14,'#ffc26b34');disk(x,y-7,8,'#ffc26b4c')}
    box(x-2,y-9,4,19,'#4e4256')
    box(x-5,y-12,9,8,'#4e4256')
    box(x-3,y-10,5,4,on?'#fff1b1':'#817574')
    box(x-4,y+9,8,2,'#5b4856')
  }
  function scenery(x:number,y:number,cell:number){
    if(cell===3){bridge(x,y-13,completed.has('bridge')||repairing==='bridge');return}
    if(cell===6||cell===9||cell===10){
      const on=completed.has('lantern')||repairing==='lantern'
      lamp(x-14,y-11,on)
      lamp(x+15,y-13,on)
      return
    }
    if(cell===finishCell){star(x,y-14);return}
    if(cell===2||cell===7){
      box(x-9,y-22,18,14,'#70505e')
      box(x-7,y-21,14,11,'#edd19f')
      box(x-5,y-18,9,1,'#a37764')
      box(x-5,y-15,7,1,'#a37764')
      return
    }
    if(cell===4){
      box(x-8,y-20,16,12,'#bc6b6d')
      box(x-8,y-21,16,3,'#da9290')
      box(x-1,y-21,2,13,'#fff1ae')
      return
    }
    if(cell===5||cell===0){
      box(x-11,y-22,21,15,'#92645b')
      box(x-13,y-22,26,4,'#eaefff')
      box(x-3,y-17,5,6,'#ffd895')
      return
    }
    if(cell===8){
      box(x-18,y-18,36,9,'#abd8ee')
      box(x-12,y-17,11,1,'#f3fbff')
      box(x+3,y-13,11,1,'#f3fbff')
      return
    }
    pixels(x-10,y-26,['00100','00100','01110','01110','11111','11111','00100'],
      3,'#507a79')
    box(x-7,y-20,9,2,'#ddebfa')
  }
  ctx.imageSmoothingEnabled=false
  box(0,0,width,height,'#332940')
  ctx.drawImage(art.terrain,9,9,582,313)
  box(9,9,582,313,'#142d4b30')
  box(9,323,582,2,'#d89460')
  box(9,325,582,62,'#623d45')
  for(let i=0;i<6;i++)box(9+(i*49)%300,332+i*8,260,1,i%2?'#8f5a4f':'#754950')

  ctx.lineWidth=7
  ctx.strokeStyle='#364b67'
  ctx.beginPath()
  for(const [index,[x,y]] of path.entries())index?ctx.lineTo(x,y):ctx.moveTo(x,y)
  ctx.stroke()
  ctx.lineWidth=3
  ctx.setLineDash([6,5])
  ctx.strokeStyle='#ffe2a8'
  ctx.stroke()
  ctx.setLineDash([])
  for(const [index,[x,y]] of path.entries()){
    const active=frame.focus===index||index===finishCell&&frame.celebrate
    box(x-41,y-35,82,72,'#2337538c')
    box(x-39,y-36,78,69,active?'#ffcd79':'#7585a1')
    box(x-36,y-33,72,63,active?'#e4d7ba':'#b8c9df')
    box(x-36,y+25,72,5,active?'#bba781':'#9eafca')
    if(index!==finishCell||reveal>.95)scenery(x,y,index)
    ctx.fillStyle='#41476a'
    ctx.font='bold 11px monospace'
    ctx.fillText(String(index+1),x-34,y-19)
  }
  for(let i=0;i<32;i++){
    const x=(i*67+time*.025)%580+10
    const y=(i*47+time*(.016+i%3*.006))%305+10
    box(x,y,2,2,i%3?'#f0f8ff70':'#eff8ffb0')
  }
  if(frame.celebrate){
    const [x,y]=path[finishCell]
    disk(x,y-13,29+3*Math.sin(time/370),'#ffcf7440')
    star(x,y-14)
    for(let i=0;i<15;i++){
      const angle=Math.PI*2*i/15+time*.00024
      const radius=26+((time*.014+i*7)%29)
      box(x+Math.cos(angle)*radius,y-12+Math.sin(angle)*radius,3,3,'#ffe7a4')
    }
  }
  if(reveal>.65||pack>0)ctx.drawImage(art.box,489,321,100,64)
  if(reveal>.88&&!pack){
    for(let i=0;i<3;i++)box(457-i*2,348-i*2,21,15,i%2?'#ad7e68':'#edd4a7')
    const [x,y]=path[finishCell]
    if(reveal>.95)star(x,y-14)
  }
  for(const [player,position] of positions.entries()){
    if(reveal<.24+player*.11||pack>.92)continue
    const [x,y]=onPath(position)
    const [dx,dy]=offsets[player]
    const px=mix(x+dx,533,pack),py=mix(y+dy,367,pack)
    box(px-6,py+5,13,3,'#40517170')
    pixels(px-6,py-6,shapes[player],3,shadows[player])
    pixels(px-6,py-8,shapes[player],3,colors[player])
    box(px-2,py-6,2,2,'#fff4d6')
  }
  if(frame.aid&&frame.aid.event!=='bridge'){
    const {event,progress}=frame.aid
    const [x,y]=onPath(positions[0]),[tx,ty]=onPath(positions[event==='lantern'?2:3])
    const px=mix(x,tx,progress),py=mix(y,ty,progress)-13-19*Math.sin(Math.PI*progress)
    if(event==='lantern')lamp(px,py,true)
    else{
      box(px-7,py-5,15,12,'#74505a')
      box(px-5,py-3,11,8,'#fff0c8')
      box(px-4,py-1,8,2,'#dbad73')
    }
  }
  if(roll){
    const p=roll.progress
    const toss=Math.max(0,(p-.5)*2)
    if(roll.player===0){
      const index=Math.min(art.frames-1,Math.floor(p*art.frames))
      ctx.drawImage(art.throwing,index*art.frameWidth,0,art.frameWidth,art.frameHeight,23,321,70,70)
    }
    if(p>=.5&&p<1){
      const x=mix(roll.player===0?62:244,365,toss)
      const y=361-31*Math.sin(toss*Math.PI)
      ctx.save()
      ctx.translate(x,y)
      ctx.rotate(toss*3*Math.PI)
      ctx.drawImage(art.die,-23,-23,46,46)
      ctx.restore()
    }
    if(p===1){
      box(353,342,29,30,'#413044')
      box(356,344,23,24,'#f8e6bf')
      const pips=roll.value===1?[[365,353]]:roll.value===2?[[360,349],[370,358]]:[[360,349],[365,353],[370,358]]
      for(const [x,y] of pips)box(x,y,4,4,'#623b42')
    }
  }else if(pack<.92&&reveal>.77){
    const x=mix(381,530,pack),y=mix(342,362,pack)
    ctx.drawImage(art.die,x,y,40,40)
  }
}
