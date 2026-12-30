import {localFile} from './paths.ts'
import type {TaskPlan,TaskStatus} from './task-plan.ts'
import type {Animate,RunActions,TaskBoardAction} from './types.ts'

type View='assign'|'work'|'review'
type Task=TaskBoardAction['tasks'][number]
type Controls={selected?:string,message:string,select:(id:string)=>void,
  assign:(actor:string)=>void,skip:()=>void}
const columns:readonly [TaskStatus,string][]=[['todo','Нужно сделать'],['work','В процессе'],['done','Готово']]

function icon(name:string){
  const image=document.createElement('img')
  image.src=localFile('./media/'+name+'.png')
  image.alt=''
  return image
}

export function drawPlan(panel:HTMLElement,plan:TaskPlan,view:View,controls?:Controls){
  panel.dataset.view=view
  const grid=document.createElement('div')
  grid.className='plan-columns'
  function cardNode(card:TaskPlan['cards'][number]){
    const selectable=Boolean(controls&&card.status==='todo')
    const node=selectable?document.createElement('button'):document.createElement('div')
    node.className='plan-card'
    node.dataset.card=card.id
    node.setAttribute('aria-label',card.text)
    if(card.icon)node.append(icon(card.icon))
    const text=document.createElement('span')
    text.textContent=card.text
    node.append(text)
    if(selectable&&controls){
      node.onclick=()=>controls.select(card.id)
      node.setAttribute('aria-pressed',String(card.id===controls.selected))
    }
    return node
  }
  for(const [status,title] of columns){
    const column=document.createElement('section')
    column.className='plan-column'
    const heading=document.createElement('h2')
    heading.textContent=title
    column.append(heading,...plan.cards.filter(card=>card.status===status).map(cardNode))
    grid.append(column)
  }
  panel.replaceChildren(grid)
  const later=plan.cards.filter(card=>card.status==='later')
  if(later.length){
    const shelf=document.createElement('div')
    shelf.className='plan-later'
    const caption=document.createElement('span')
    caption.textContent='На потом'
    shelf.append(caption,...later.map(cardNode))
    panel.append(shelf)
  }
  if(controls){
    const helpers=document.createElement('div')
    helpers.className='plan-people'
    const open=plan.pending()
    for(const person of plan.script.people){
      const button=document.createElement('button')
      button.textContent=person.label
      button.dataset.worker=person.actor
      button.append(icon(person.icon))
      button.disabled=!controls.selected||!open.some(task=>task.actor===person.actor)
      button.onclick=()=>controls.assign(person.actor)
      helpers.append(button)
    }
    const footer=document.createElement('footer')
    const hint=document.createElement('output')
    hint.setAttribute('aria-live','polite')
    hint.textContent=controls.message
    const skip=document.createElement('button')
    skip.textContent='Пропустить распределение'
    skip.onclick=controls.skip
    footer.append(hint,skip)
    panel.append(helpers,footer)
  }
  panel.hidden=false
}

function cardAt(panel:HTMLElement,id:string){
  return panel.querySelector<HTMLElement>('[data-card="'+id+'"]')
}

export async function planChange(panel:HTMLElement,plan:TaskPlan,view:View,id:string,change:()=>void,animate:Animate,ms:number){
  const from=cardAt(panel,id)?.getBoundingClientRect()
  change()
  drawPlan(panel,plan,view)
  const card=cardAt(panel,id)
  if(!card||ms===0)return
  const to=card.getBoundingClientRect()
  try{
    await animate(ms,t=>{
      const remaining=(1-t)*(1-t)
      card.style.opacity=String(from?1:Math.min(1,t*3))
      card.style.transform='translate('+((from?.left??to.left)-to.left)*remaining+'px,'+
        ((from?.top??to.top-9)-to.top)*remaining+'px)'
    })
  }finally{
    card.style.opacity=''
    card.style.transform=''
  }
}

export async function assignPlan(panel:HTMLElement,plan:TaskPlan,animate:Animate,finish:()=>void,run:RunActions){
  let selected:string|undefined
  let accepted:Task|undefined
  let automatic=false
  let message='Выбери записку, затем того, кто сможет помочь.'
  function refresh(){
    drawPlan(panel,plan,'assign',{
      selected,message,
      select(id){
        if(accepted)return
        selected=id
        message='Кому поручить эту задачу?'
        refresh()
        panel.querySelector<HTMLButtonElement>('.plan-people button:enabled')?.focus()
      },
      assign(actor){
        if(accepted||!selected)return
        const task=plan.pending().find(entry=>entry.id===selected)
        if(task?.actor===actor){
          accepted=task
          finish()
        }else{
          message='Кажется, здесь лучше справится кто-то другой. Посмотри на значки.'
          refresh()
          panel.querySelector<HTMLButtonElement>('[data-worker="'+actor+'"]')?.focus()
        }
      },
      skip(){automatic=true;finish()}
    })
  }
  while(plan.pending().length){
    if(!automatic){
      refresh()
      if(message==='Выбери следующую записку.')panel.querySelector<HTMLButtonElement>('button.plan-card')?.focus()
      await animate(Infinity)
      if(!accepted)automatic=true
    }
    const task=accepted??plan.pending()[0]
    accepted=undefined
    selected=undefined
    message='Выбери следующую записку.'
    await planChange(panel,plan,'review',task.id,()=>{plan.assign(task.id,task.actor)},animate,automatic?0:360)
    drawPlan(panel,plan,'work')
    await run(task.actions)
  }
  drawPlan(panel,plan,'review')
}
