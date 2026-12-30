import {asset,directions,get,picture,type GameState} from './game.ts'
import {cycle} from './model.ts'
import cast from './cast.json'

export interface Sheet {
  key:string; path:string; owner:string; clip:string
  width:number; height:number; w:number; h:number; lw:number; lh:number
  columns:number; rows:number; warnings:number[]
  frames:{bounds:number[],clear:number,partial:number}[]
}
const titles:Record<string,string>={
  base:'Базовый вид',walk:'Ходьба',typing:'Набор текста',repair:'Ремонт',write:'Письмо',
  climb:'Подъём',drink:'Какао',roll_die:'Бросок кубика',yoga:'Йога',basketball_shot:'Бросок мяча'
}
export function inspector(state:GameState,sheets:Sheet[]){
  const modal=get<HTMLDialogElement>('viewer')
  const owner=get<HTMLSelectElement>('owner'),clip=get<HTMLSelectElement>('clip')
  const row=get<HTMLSelectElement>('row'),speed=get<HTMLSelectElement>('speed')
  const logical=get<HTMLInputElement>('logical')
  const grid=get<HTMLCanvasElement>('grid'),zoom=get<HTMLCanvasElement>('zoom')
  const play=get<HTMLButtonElement>('play')
  owner.replaceChildren(...cast.map(c=>new Option(c.name,c.id)),new Option('Предметы',''))
  row.replaceChildren(...directions.map((d,i)=>new Option(d,String(i))))
  let sheet:Sheet, img:HTMLImageElement|undefined, index=0, playing=false, version=0
  let timer:number|undefined

  function fit(el:HTMLCanvasElement){
    const parent=el.parentElement!
    const scale=Math.min(parent.clientWidth/el.width,parent.clientHeight/el.height)
    el.style.width=el.width*scale+'px'
    el.style.height=el.height*scale+'px'
  }
  function draw(){
    if(!img||!modal.open)return
    const s=sheet
    const col=index%s.columns,r=Math.floor(index/s.columns)
    row.value=String(r)
    const w=img.width/s.columns,h=img.height/s.rows
    grid.width=s.columns*192
    grid.height=grid.width*h*s.rows/(w*s.columns)
    const g=grid.getContext('2d')!
    g.imageSmoothingEnabled=false
    g.drawImage(img,0,0,grid.width,grid.height)
    const a=grid.width/s.columns,b=grid.height/s.rows
    for(let i=0;i<s.frames.length;i++){
      g.strokeStyle=i===index?'#ffdd77':'#a2bcda80'
      g.lineWidth=i===index?6:2
      g.strokeRect(i%s.columns*a+2,Math.floor(i/s.columns)*b+2,a-4,b-4)
    }
    zoom.width=w
    zoom.height=h
    zoom.getContext('2d')!.drawImage(img,col*w,r*h,w,h,0,0,w,h)
    fit(grid)
    fit(zoom)
    const f=s.frames[index]
    const size=s.owner?' → '+s.lw+'×'+s.lh+' (×'+(s.w/s.lw)+')':''
    const alpha=(n:number)=>(100*n/(s.w*s.h)).toFixed(1)+'%'
    get('info').textContent=[
      s.path,
      'PNG '+s.width+'×'+s.height+' · Сетка '+s.columns+'×'+s.rows+' · Кадр '+s.w+'×'+s.h+size,
      'Кадр '+(index+1)+' / '+s.frames.length+' · Границы [ '+f.bounds.join(', ')+' ]',
      'Прозрачные '+alpha(f.clear)+' · Полупрозрачные '+alpha(f.partial),
      s.warnings.length?'Касание края в кадрах '+s.warnings.join(', '):''
    ].join('\n')
  }
  function step(delta:number){
    const n=sheet.columns
    index=Math.floor(index/n)*n+cycle(index%n,delta,n)
    draw()
  }
  function run(on:boolean){
    clearInterval(timer)
    playing=on&&sheet.columns>1
    play.textContent=playing?'Пауза':'Старт'
    if(playing)timer=window.setInterval(()=>step(1),1000/Number(speed.value))
  }
  async function load(reset=true){
    const token=++version
    sheet=sheets.find(s=>s.key===clip.value)!
    img=undefined
    if(reset)index=0
    run(false)
    row.hidden=sheet.rows===1
    get('quality').hidden=!sheet.owner
    for(const id of ['play','forward','back','speed'])
      get<HTMLButtonElement>(id).disabled=sheet.columns===1
    try{
      const decoded=await picture(asset(sheet.key+(logical.checked&&sheet.owner?'-1x':'')))
      if(token!==version||!modal.open)return
      img=decoded
      draw()
      run(reset)
    }catch{
      if(token===version)get('info').textContent='Не удалось загрузить '+sheet.key
    }
  }
  function list(){
    clip.replaceChildren(...sheets.filter(s=>s.owner===owner.value).map(s=>new Option(titles[s.clip]||s.key,s.key)))
    if(owner.value)clip.value=owner.value+'_walk'
    void load()
  }
  get('inspect').onclick=()=>{
    state.paused=true
    modal.showModal()
    owner.value=state.id
    list()
  }
  get('close').onclick=()=>modal.close()
  modal.onclose=()=>{version++;run(false);state.paused=false}
  owner.onchange=list
  clip.onchange=()=>load()
  logical.onchange=()=>load(false)
  row.onchange=()=>{index=Number(row.value)*sheet.columns;draw()}
  play.onclick=()=>run(!playing)
  speed.onchange=()=>run(playing)
  get('back').onclick=()=>{run(false);step(-1)}
  get('forward').onclick=()=>{run(false);step(1)}
  grid.onclick=e=>{
    if(!img)return
    run(false)
    const rect=grid.getBoundingClientRect()
    const cell=(n:number,size:number,count:number)=>Math.min(count-1,Math.floor(n/size*count))
    index=cell(e.clientY-rect.top,rect.height,sheet.rows)*sheet.columns+cell(e.clientX-rect.left,rect.width,sheet.columns)
    draw()
  }
  window.addEventListener('resize',draw)
}
