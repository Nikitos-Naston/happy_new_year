import type { Rect } from './model.ts'

export function canvas(w:number,h:number){
  const el=document.createElement('canvas')
  el.width=w
  el.height=h
  return el
}

export type Prop = {image:HTMLCanvasElement,x:number,y:number,depth:number}
export function landscape(width:number,height:number){
  const ground=canvas(width,height)
  const props:Prop[]=[]
  const walls:Rect[]=[
    {x:0,y:0,w:width,h:32},{x:0,y:height-16,w:width,h:16},
    {x:0,y:0,w:16,h:height},{x:width-16,y:0,w:16,h:height}
  ]
  let seed=127
  function rand(n:number){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return Math.floor(seed/4294967296*n)
  }
  let ctx=ground.getContext('2d')!
  const ink='#192343', ice='#d9f6ff', frost='#92c6ee', blue='#5f8ec8'
  const gold='#ffc35a',light='#fff9bb',red='#d14152'
  function box(x:number,y:number,w:number,h:number,c:string){
    ctx.fillStyle=c
    ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))
  }
  function oval(x:number,y:number,a:number,b:number,c:string){
    for(let i=-b;i<=b;i++){
      const n=Math.round(a*Math.sqrt(1-i*i/(b*b)))
      box(x-n,y+i,n*2+1,1,c)
    }
  }
  function shine(x:number,y:number,r:number,c='#ffbf5066'){
    const g=ctx.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,c)
    g.addColorStop(1,'#ffb55400')
    ctx.fillStyle=g
    ctx.fillRect(x-r,y-r,2*r,2*r)
  }
  function object(x:number,y:number,r:number,h:number,foot:number,draw:()=>void){
    const image=canvas(r*2+2,h+12)
    const prev=ctx
    ctx=image.getContext('2d')!
    ctx.translate(r,h)
    draw()
    ctx=prev
    props.push({image,x:x-r,y:y-h,depth:y})
    if(foot) walls.push({x:x-foot,y:y-9,w:foot*2,h:11})
  }

  // Powder, wind streaks and a cobbled crossroads.
  box(0,0,width,height,'#9cc8ed')
  for(let i=0;i<3200;i++)
    oval(rand(width),rand(height),3+rand(23),1+rand(6),['#abd7f5','#a4cff3','#90c0e8'][rand(3)])
  for(let y=0;y<height;y+=5) for(let x=-(y%2)*6;x<width;x+=12){
    const dx=Math.abs(x+6-480),dy=Math.abs(y-334)
    const d=Math.min(dx-31,dy-24,Math.sqrt(dx*dx+dy*dy*2)-69)
    if(d>rand(9))continue
    box(x,y,12,5,'#678bbc')
    box(x,y,11,4,['#839fca','#90b0da','#799bcb','#86a7cf'][rand(4)])
    box(x+1,y,8,1,'#a1bfdf')
    if(d>rand(13)-9) box(x,y,rand(12)+4,3,'#c7e9fd')
  }
  for(let i=0;i<6700;i++){
    const x=rand(width),y=rand(height)
    box(x,y,rand(4)+1,1,rand(3)?'#e5fbff88':'#5f87bf55')
  }
  function lights(x:number,y:number,w:number,sag:number){
    for(let i=0;i<=w;i++){
      const h=y+Math.round(sag*Math.sin(Math.PI*i/w))
      box(x+i,h,1,1,ink)
      if(i%8===4){
        const c=['#ff6567','#ffe86e','#55ffde','#ffac59'][Math.floor(i/8)%4]
        box(x+i-1,h+1,3,3,c)
        box(x+i,h+1,1,2,'#fffada')
        shine(x+i,h+2,7,c+'77')
      }
    }
  }
  function windowAt(x:number,y:number){
    box(x-3,y-3,23,26,ink)
    box(x-1,y-1,19,21,'#bb653f')
    box(x,y,17,19,gold)
    box(x+1,y+1,15,12,light)
    for(const i of [0,14])box(x+i,y,3,19,'#ff9551')
    box(x+8,y,2,20,'#773d3f')
    box(x,y+7,17,2,'#a05434')
    box(x-4,y+20,25,4,blue)
    box(x-3,y+19,23,3,ice)
    shine(x+8,y+9,27)
  }
  function house(x:number,y:number,theme:number){
    const [wall,trim,roof]=[['#aa5854','#73394b','#9c3553'],['#427b8c','#294866','#285384'],['#99618a','#563f68','#604287']][theme]
    oval(x,y,75,10,'#628dc4')
    for(let i=0;i<3;i++){
      box(x-15-i*2,y+i*3,30+4*i,3,'#52668c')
      box(x-15-i*2,y+i*3,30+4*i,1,frost)
    }
    walls.push({x:x-63,y:y-86,w:126,h:87})
    object(x,y,84,124,0,()=>{
      box(-65,-64,130,65,ink)
      box(-62,-60,124,55,wall)
      for(let j=-54;j<-7;j+=5){
        box(-61,j,122,1,trim)
        box(-61,j+1,122,1,'#ffffff22')
      }
      for(const i of [-61,57,-19,15])box(i,-56,5,51,trim)
      box(-62,-6,124,5,'#434069')
      for(const i of [-49,32])windowAt(i,-37)
      box(-13,-39,26,39,ink)
      box(-10,-36,20,34,'#884236')
      for(let i=-9;i<10;i+=4) box(i,-35,1,32,'#b76140')
      box(-7,-33,14,12,gold)
      box(-1,-33,2,12,trim)
      box(6,-14,2,3,gold)
      oval(0,-20,7,7,'#104350')
      oval(0,-20,5,5,'#21816b')
      oval(0,-20,3,3,'#834039')
      box(-4,-17,9,3,red)
      box(-1,-17,2,4,gold)
      box(33,-108,14,28,ink)
      box(35,-106,10,26,wall)
      box(31,-110,18,5,ink)
      box(30,-112,20,4,ice)
      for(let i=0;i<42;i++){
        const w=52+Math.floor(i/2)
        box(-w,-94+i,2*w,1,ink)
        if(i>1)box(2-w,-94+i,2*w-4,1,i<32?frost:roof)
        if(i>1&&i<28)box(3-w,-94+i,2*w-8,1,i<7?'#f5feff':'#c6e8fe')
      }
      box(-73,-53,146,5,ink)
      for(let i=-69;i<=65;i+=5){
        box(i,-66,6,6+rand(6),frost)
        box(i,-68,6,4+rand(6),'#c6e8fe')
        if(!rand(3))box(i,-55,1,4+rand(7),ice)
      }
      for(let j=0;j<21;j++){
        box(-j,-86+j,2*j+1,2,trim)
        box(-j-4,-89+j,6,4,ice)
        box(j-1,-89+j,6,4,ice)
      }
      box(-21,-65,43,3,ink)
      box(-6,-76,13,11,ink)
      box(-4,-74,9,8,gold)
      box(0,-74,1,8,trim)
      lights(-66,-51,132,6)
      for(const side of [-1,1]) for(let i=0;i<4;i++) {
        const a=side*(50+rand(14))
        oval(a,-2,7,4,frost)
        oval(a,-4,7,3,ice)
      }
      shine(0,-26,20)
    })
  }
  function pine(x:number,y:number,size:number,festive=false){
    oval(x,y,size+3,Math.floor(size/4),'#608bc2')
    object(x,y,size+20,size*3+26,Math.round(size*.54),()=>{
      box(-4,-17,9,18,ink)
      box(-2,-17,4,16,'#7e4951')
      const peak=-Math.round(size*2.7)
      for(let k=3;k>=0;k--){
        const r=Math.floor(size*(.46+.18*k))
        const b=Math.round(peak+(k+1)*size*.62)
        for(let i=0;i<=r;i++){
          const yy=b-(r-i)*1.3
          const a=i-(i%5===0?0:1)
          box(-a-1,yy,2*a+3,5,ink)
          box(-a,yy-1,2*a+1,4,i%6<3?'#195068':'#14425b')
          box(-a,yy-2,a+1,3,'#23716f')
          if(i<r*.65||!festive&&i<r*.83){
            box(-a,yy-3,2*a+1,4,frost)
            box(-a,yy-4,a+Math.floor(a*.65)+1,3,ice)
          }
        }
        for(let i=-r+2;i<r-1;i+=4){
          const drop=rand(4)
          box(i,b+2,4,drop+2,ink)
          box(i,b,4,drop+2,i<0?'#165765':'#153853')
          const line=b-Math.floor(r*(festive ? .35 : .17)*1.3)
          if(Math.abs(i)<r*(festive ? .54 : .73)){
            box(i,line-3,4,drop+2,frost)
            box(i,line-4,4,drop+1,ice)
          }
        }
        if(festive){
          lights(-r+3,b-7,2*r-6,5)
          for(let i=-r+7;i<=r-6;i+=11){
            const yy=b-9+rand(5)
            oval(i,yy,2,2,rand(2)?red:gold)
            box(i-1,yy-1,1,1,light)
          }
        }
      }
      if(festive){
        const top=peak-2
        shine(0,top,19,'#ffdb43bc')
        const star=['   #   ','   #   ','#######',' ##### ','  ###  ',' ## ## ',' #   # ']
        star.forEach((s,j)=>[...s].forEach((ch,i)=>{
          if(ch==='#')box(i*2-6,top+j*2-7,2,2,j<4?light:gold)
        }))
        for(const [i,j,c] of [[-22,-10,red],[-10,-7,'#248c92'],[10,-12,'#a53557'],[17,-6,'#c06831']] as const){
          box(i-1,j-1,14,12,ink)
          box(i,j,12,10,c)
          box(i+5,j,2,10,gold)
          box(i,j+2,12,2,light)
        }
      }
    })
  }
  function lamp(x:number,y:number){
    shine(x,y,42,'#ffe5a8b0')
    object(x,y,36,79,4,()=>{
      box(-3,-43,6,43,ink)
      box(-1,-38,1,35,'#52729a')
      box(-6,-4,12,5,ink)
      box(-6,-52,12,14,ink)
      box(-4,-50,8,10,gold)
      box(-2,-49,4,8,light)
      box(-8,-54,16,3,ink)
      box(-6,-56,12,3,ice)
      box(-2,-59,4,3,ink)
      box(-5,-33,10,4,red)
      box(3,-30,3,7,red)
      shine(0,-46,32,'#ffb340aa')
      shine(0,-46,14,'#fff3a7aa')
    })
  }
  function fence(x:number,y:number,n:number){
    walls.push({x,y:y-4,w:n*16,h:6})
    object(x+n*8,y,n*8+5,23,0,()=>{
      const left=-n*8
      for(const j of [-11,-5]){
        box(left,j,n*16,4,'#463454')
        box(left,j,n*16,2,'#92605d')
        box(left,j-2,n*16,2,ice)
      }
      for(let i=left;i<=-left;i+=16){
        box(i-3,-15,6,16,ink)
        box(i-2,-14,3,13,'#98635d')
        box(i-4,-17,8,4,ice)
      }
    })
  }
  for(const y of [122,277,545]){
    for(const [i,x] of [122,335,625,838].entries())house(x,y,(i+(y===545?1:0))%3)
  }
  for(const x of [44,220,740,916]){
    for(let y=60;y<640;y+=51) if(Math.abs(y-334)>38) pine(x+rand(24)-12,y,16+rand(9))
  }
  for(const x of [279,545]){
    fence(x,396,9)
    fence(x,178,9)
  }
  for(const x of [266,310,378,588,654,700]){
    pine(x,411+rand(15),19+rand(10))
    pine(x,187,19)
  }
  for(const x of [262,698,437,523]){
    lamp(x,377)
    lamp(x,286)
  }
  for(const x of [437,523]){
    lamp(x,155)
    lamp(x,540)
  }
  pine(397,321,34,true)
  pine(698,310,21)
  pine(258,310,24)
  object(480,258,47,37,0,()=>lights(-43,-31,86,13))
  function bench(x:number,y:number){
    object(x,y,22,22,19,()=>{
      for(const i of [-15,13])box(i,-16,3,17,ink)
      for(const j of [-16,-11,-6]){
        box(-19,j,38,5,ink)
        box(-18,j,36,3,'#ab6050')
        box(-18,j,36,1,'#edaa69')
      }
      box(-18,-18,36,3,ice)
    })
  }
  bench(605,310)
  bench(337,377)
  bench(615,377)
  oval(555,316,15,4,blue)
  object(555,316,24,44,10,()=>{
    for(const d of [-1,1]) for(let i=0;i<11;i++)box(d*(7+i),-13-i,2,2,'#663b3d')
    oval(0,-10,12,11,frost)
    oval(-2,-12,10,9,ice)
    oval(0,-24,9,9,frost)
    oval(-1,-25,8,8,ice)
    for(const j of [-9,-13])box(-2,j,2,2,ink)
    for(const i of [-5,1])box(i,-26,2,2,ink)
    box(-9,-23,8,2,'#f77c32')
    box(-8,-19,16,4,red)
    box(4,-16,4,8,red)
    box(-10,-34,19,3,ink)
    box(-7,-42,13,9,ink)
    box(-7,-36,13,2,red)
  })
  return {ground,props:props.sort((a,b)=>a.depth-b.depth),walls}
}
