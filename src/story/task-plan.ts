import type {TaskBoardAction} from './types.ts'

export type TaskStatus='todo'|'work'|'done'|'later'
type Task=TaskBoardAction['tasks'][number]
type Card={id:string,text:string,icon?:string,status:TaskStatus}

export class TaskPlan{
  readonly cards:Card[]
  readonly script:TaskBoardAction
  constructor(script:TaskBoardAction,status:TaskStatus='todo'){
    this.script=script
    this.cards=script.tasks.map(({id,text,icon})=>({id,text,icon,status}))
  }
  pending(){
    return this.script.tasks.filter(task=>this.cards.find(card=>card.id===task.id)?.status==='todo')
  }
  assign(id:string,actor:string):Task|undefined{
    const task=this.pending().find(entry=>entry.id===id&&entry.actor===actor)
    if(!task)return
    this.cards.find(card=>card.id===id)!.status='work'
    return task
  }
  note(id:string,text:string){
    if(!this.cards.some(card=>card.id===id))this.cards.push({id,text,status:'todo'})
  }
  status(id:string,status:'done'|'later'){
    const card=this.cards.find(entry=>entry.id===id)
    if(!card||card.status===status||card.status==='done'||card.status==='later')return false
    if(this.script.tasks.some(task=>task.id===id)&&(card.status!=='work'||status!=='done'))return false
    card.status=status
    return true
  }
}
