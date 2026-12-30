import {landscape} from '../art.ts'

// Five-column pixel lettering for the two lines of the opening title.
const letters:Record<string,number[]> = {
 H:[17,17,17,31,17,17,17],e:[0,0,14,17,31,16,15],l:[12,4,4,4,4,4,14],
 o:[0,0,14,17,17,17,14],',':[0,0,0,0,0,6,6,4,8],K:[17,18,20,24,20,18,17],
 i:[4,0,12,4,4,4,14],n:[0,0,22,25,17,17,17],d:[1,1,15,17,17,17,15],
 W:[17,17,17,17,21,21,10],r:[0,0,22,25,16,16,16],'!':[4,4,4,4,4,0,4],' ':[]
}
export function cover(){
  const title=document.querySelector<HTMLCanvasElement>('#wordmark')!
  title.width=148;title.height=46
  const pen=title.getContext('2d')!
  function line(text:string,y:number,color:string){
    const points:number[][]=[]
    Array.from(text).forEach((letter,k)=>letters[letter].forEach((bits,j)=>{
      for(let i=0;i<5;i++)if(bits&(16>>i))points.push([75-text.length*6+12*k+2*i,y+j*2])
    }))
    for(const [x,v] of points){pen.fillStyle='#101935';pen.fillRect(x-1,v-1,4,7)}
    for(const [x,v] of points){pen.fillStyle='#a95d39';pen.fillRect(x,v+1,2,2)}
    for(const [x,v] of points){pen.fillStyle=color;pen.fillRect(x,v,2,2)}
  }
  line('Hello,',2,'#fff9d8')
  line('Kind World!',25,'#ffda79')
  const town=landscape(960,640)
  const canvas=document.querySelector<HTMLCanvasElement>('#cover')!
  const ctx=canvas.getContext('2d')!
  function draw(){
    const scale=Math.max(innerWidth/440,innerHeight/300)
    canvas.width=Math.ceil(innerWidth/scale);canvas.height=Math.ceil(innerHeight/scale)
    ctx.translate(Math.floor(canvas.width/2)-474,Math.floor(canvas.height/2)-305)
    ctx.drawImage(town.ground,0,0)
    for(const p of town.props)ctx.drawImage(p.image,p.x,p.y)
  }
  draw()
  window.addEventListener('resize',draw)
  const snow=document.getElementById('snowfall')!
  for(let i=0;i<95;i++){
    const flake=document.createElement('i')
    const size=2+Math.floor(Math.random()*4)
    flake.style.cssText='width:'+size+'px;height:'+size+'px;left:'+(Math.random()*110-10)+'%;opacity:'+(size/6)+';--flake-duration:'+(16-size*2)+'s;animation-delay:-'+Math.random()*16+'s'
    snow.append(flake)
  }
  const gusts=document.getElementById('stormfall')!
  for(let i=0;i<56;i++){
    const flake=document.createElement('i')
    flake.style.left=(i*37%137-37)+'%'
    flake.style.top=(i*29%132-36)+'%'
    flake.style.animationDuration=(1.9+(i%7)*.18)+'s'
    flake.style.animationDelay=-(i*11%31)/10+'s'
    gusts.append(flake)
  }
}
