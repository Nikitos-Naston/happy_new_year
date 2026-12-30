import {canvas,type Prop} from '../art.ts'
import {photoView,treeLamps,treeStar,type TeamMember} from './team.ts'

const width=328,height=397,scale=4
export const postcardName='hello-kind-world-2027.png'
export const postcardSize={width:width*scale,height:height*scale}
const frame={x:15,y:56,w:photoView.width,h:photoView.height}
const gold='#f5cb79'
type Picture=(name:string)=>CanvasImageSource

function diamonds(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,color:string){
  ctx.fillStyle=color
  for(let i=-r;i<=r;i++){
    const span=r-Math.abs(i)
    ctx.fillRect(x-span,y+i,2*span+1,1)
  }
}
function bough(ctx:CanvasRenderingContext2D,x:number,y:number,side:number){
  const colors=['#174751','#256c66','#46817e','#c6e8ed']
  for(let n=0;n<11;n++){
    const length=4+((n*7)%12),px=x+side*n*3,py=y+Math.floor(n/3)
    for(let i=0;i<length;i++){
      ctx.fillStyle=colors[i%4===0?3:n%3]
      ctx.fillRect(px+side*i,py+(i>>1),2,2)
      if(i<length-3)ctx.fillRect(px+side*i,py-(i>>2),2,2)
    }
  }
  for(const [dx,dy] of [[6,4],[22,9],[36,5]])diamonds(ctx,x+dx*side,y+dy,2,gold)
}

export function paintPostcard(map:{ground:HTMLCanvasElement,props:Prop[]},team:TeamMember[],texture:Picture){
  const card=canvas(postcardSize.width,postcardSize.height)
  const ctx=card.getContext('2d')!
  ctx.setTransform(scale,0,0,scale,0,0)
  ctx.imageSmoothingEnabled=false
  ctx.fillStyle='#111f38'
  ctx.fillRect(0,0,width,height)
  ctx.fillStyle='#213950'
  ctx.fillRect(5,5,width-10,height-10)
  ctx.strokeStyle='#c69454'
  ctx.lineWidth=1
  ctx.strokeRect(8.5,8.5,width-17,height-17)
  ctx.strokeStyle='#658384'
  ctx.strokeRect(11.5,11.5,width-23,height-23)

  ctx.fillStyle='#e7b974'
  ctx.fillRect(frame.x-2,frame.y-2,frame.w+4,frame.h+4)
  ctx.save()
  ctx.beginPath()
  ctx.rect(frame.x,frame.y,frame.w,frame.h)
  ctx.clip()
  ctx.translate(frame.x-photoView.x,frame.y-photoView.y)
  ctx.drawImage(map.ground,0,0)
  const layer=map.props.map(prop=>({depth:prop.depth,draw:()=>ctx.drawImage(prop.image,prop.x,prop.y)}))
  for(const member of team){
    const {x,y}=member.at
    layer.push({depth:y+.05,draw:()=>{
      ctx.fillStyle='#30497c66'
      ctx.fillRect(x-8,y-2,16,4)
      ctx.drawImage(texture(member.id+'_base'),x-12,y-30,24,32)
    }})
  }
  layer.sort((a,b)=>a.depth-b.depth).forEach(item=>item.draw())
  for(const [dx,dy] of treeLamps)diamonds(ctx,397+dx,321+dy,1,'#ffec9c')
  diamonds(ctx,treeStar.x,treeStar.y,6,'#ffd472')
  diamonds(ctx,treeStar.x,treeStar.y,2,'#fff6c1')
  for(let i=0;i<45;i++){
    const x=photoView.x+((i*71+11)%frame.w),y=photoView.y+((i*59+23)%frame.h)
    // Keep snow away from the faces in the posed rows.
    if(y>=351&&y<=443&&x>=423&&x<=548)continue
    ctx.fillStyle=i%3?'#dceeffad':'#f8f6dfdd'
    ctx.fillRect(x,y,i%4===0?2:1,1)
  }
  ctx.restore()
  bough(ctx,12,22,1)
  bough(ctx,width-13,22,-1)
  bough(ctx,12,height-19,1)
  bough(ctx,width-13,height-19,-1)
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.fillStyle='#fff0bb'
  ctx.font='700 18px system-ui, sans-serif'
  ctx.fillText('С Новым 2027 годом!',width/2,36)
  ctx.fillStyle=gold
  ctx.font='700 12px system-ui, sans-serif'
  ctx.fillText('Hello, Kind World!',width/2,352)
  ctx.fillStyle='#d5ecf1'
  ctx.font='11px system-ui, sans-serif'
  ctx.fillText('Вместе мы можем сделать мир чуточку добрее',width/2,371)
  return card
}
