import {localFile} from './paths.ts'
import type {Animate,Landmark,Point} from './types.ts'

const directions=[
  {id:'north',arrow:'↑',label:'Вверх'},
  {id:'west',arrow:'←',label:'Влево'},
  {id:'east',arrow:'→',label:'Вправо'},
  {id:'south',arrow:'↓',label:'Вниз'}
] as const

export function directionTo(from:Point,to:Point){
  if(from.x!==to.x)return from.x<to.x?'east':'west'
  return from.y<to.y?'south':'north'
}

export function signMatches(from:Point,target:Landmark,icon:string,direction:string){
  return icon===target.icon&&direction===directionTo(from,target)
}

function iconImage(landmark:Landmark){
  const image=document.createElement('img')
  image.src=localFile('./media/'+landmark.icon+'.png')
  image.alt=landmark.label
  return image
}

export function updateNotes(panel:HTMLElement,landmarks:Landmark[],observed:Set<string>){
  panel.replaceChildren(...landmarks.map(landmark=>{
    const slot=document.createElement('span')
    if(observed.has(landmark.icon))slot.append(iconImage(landmark))
    else slot.setAttribute('aria-label','Пустая ячейка')
    return slot
  }))
  panel.hidden=false
}

export async function chooseSign(
  panel:HTMLElement,point:Point,target:Landmark,landmarks:Landmark[],
  map:{width:number,height:number,image?:string},animate:Animate,finish:()=>void
){
  let solved=false
  let symbol='',direction=''
  const view=document.createElement('div')
  view.className='sign-layout'
  const chart=document.createElement('div')
  chart.className='fair-map'
  chart.setAttribute('aria-label','Карта ярмарки')
  chart.style.aspectRatio=map.width+'/'+map.height
  if(map.image)chart.style.backgroundImage='url("'+localFile('./media/'+map.image+'.png')+'")'
  const mark=(at:Point,node:HTMLElement)=>{
    node.style.left=100*at.x/map.width+'%'
    node.style.top=100*at.y/map.height+'%'
    chart.append(node)
  }
  const pins=new Map<string,HTMLElement>()
  for(const landmark of landmarks){
    const pin=document.createElement('span')
    pin.className='map-pin'
    pin.title=landmark.label
    pin.append(iconImage(landmark))
    mark(landmark,pin)
    pins.set(landmark.icon,pin)
  }
  const here=document.createElement('b')
  here.className='map-here'
  here.textContent='Вы здесь'
  mark(point,here)
  const form=document.createElement('div')
  form.className='sign-controls'
  const title=document.createElement('strong')
  title.textContent='Указатель · '+target.label
  const feedback=document.createElement('div')
  feedback.className='sign-feedback'
  feedback.setAttribute('aria-live','polite')
  feedback.textContent='Выбери значок и направление по карте.'
  function button(label:string){
    const node=document.createElement('button')
    node.type='button'
    node.textContent=label
    return node
  }
  const check=button('Проверить')
  check.disabled=true
  const skip=button('Пропустить')
  skip.onclick=finish
  check.onclick=()=>{
    if(signMatches(point,target,symbol,direction)){
      solved=true
      finish()
      return
    }
    pins.get(target.icon)?.classList.add('map-hint')
    feedback.textContent=symbol!==target.icon
      ?'Найди значок подсвеченного места на карте.'
      :'Посмотри, с какой стороны от указателя находится подсвеченное место.'
  }
  const symbols=document.createElement('div')
  symbols.className='sign-options'
  symbols.setAttribute('role','group')
  symbols.setAttribute('aria-label','Пиктограмма')
  for(const landmark of landmarks){
    const node=button('')
    node.append(iconImage(landmark))
    node.setAttribute('aria-pressed','false')
    node.onclick=()=>{
      symbol=landmark.icon
      for(const choice of symbols.children)choice.setAttribute('aria-pressed',String(choice===node))
      check.disabled=!direction
    }
    symbols.append(node)
  }
  const arrows=document.createElement('div')
  arrows.className='sign-options'
  arrows.setAttribute('role','group')
  arrows.setAttribute('aria-label','Направление')
  for(const choice of directions){
    const node=button(choice.arrow)
    node.setAttribute('aria-label',choice.label)
    node.setAttribute('aria-pressed','false')
    node.onclick=()=>{
      direction=choice.id
      for(const option of arrows.children)option.setAttribute('aria-pressed',String(option===node))
      check.disabled=!symbol
    }
    arrows.append(node)
  }
  const commands=document.createElement('div')
  commands.className='sign-options'
  commands.append(check,skip)
  form.append(title,symbols,arrows,feedback,commands)
  view.append(chart,form)
  panel.replaceChildren(view)
  panel.hidden=false
  symbols.querySelector('button')?.focus({preventScroll:true})
  try{
    await animate(Infinity)
    return solved
  }finally{
    if(panel.firstChild===view){
      panel.hidden=true
      panel.replaceChildren()
    }
  }
}
