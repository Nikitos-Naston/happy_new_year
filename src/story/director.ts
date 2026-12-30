import type {Action,Film,Stage,Animate,Scene} from './types.ts'
import {lineTime} from './reading.ts'

export function route(search:string){
  const values=new URLSearchParams(search).getAll('story')
  return values.length===1&&/^[a-z0-9][a-z0-9_-]*$/.test(values[0])?values[0]:null
}

type Job=(ms:number,finish:boolean)=>void
const cancelled=Symbol('cancelled')
function fitVoice(action:Action,ms:number):Action{
  if(ms<=0)return action
  if(action.op==='sequence'){
    const total=action.actions.reduce((sum,c)=>sum+('ms' in c?c.ms??0:0),0)
    if(total>0)return {...action,actions:action.actions.map(c=>
      'ms' in c?fitVoice(c,ms*(c.ms??0)/total):c)}
  }
  switch(action.op){
    case 'move':case 'camera':case 'animate':case 'wait':case 'passerby':case 'react':case 'depart':case 'rotate':
      return {...action,ms}
    default:return action
  }
}
export class Director {
  speed=1
  private jobs=new Set<Job>()
  private generation=0
  private stage:Stage
  private film:Film
  constructor(film:Film,stage:Stage,extras:Scene[]=[]){
    this.film=film
    this.stage=stage
    this.extras=extras
  }
  private extras:Scene[]
  tick(ms:number){
    for(const job of [...this.jobs])job(Math.min(ms,100)*this.speed,false)
  }
  skip(){for(const job of [...this.jobs])job(0,true)}
  stop(){
    this.generation++
    this.skip()
    this.stage.reset()
  }
  async start(from='intro',single=false){
    this.stop()
    const token=this.generation
    const active=()=>{if(token!==this.generation)throw cancelled}
    const animate:Animate=(duration,draw,complete)=>new Promise((resolve,reject)=>{
      if(token!==this.generation)return reject(cancelled)
      let time=0
      const finish=()=>job(0,true)
      const cleanup=()=>{
        this.jobs.delete(job)
        complete?.removeEventListener('abort',finish)
      }
      const job:Job=(delta,finish)=>{
        if(token!==this.generation){
          cleanup()
          reject(cancelled)
          return
        }
        time+=delta
        const progress=finish||time>=duration?1:time/duration
        try{draw?.(progress)}catch(e){cleanup();reject(e);return}
        if(progress===1){cleanup();resolve()}
      }
      this.jobs.add(job)
      complete?.addEventListener('abort',finish,{once:true})
      job(0,complete?.aborted??false)
    })
    let autoChoices=false
    const sequence=async(actions:Action[])=>{
      for(const a of actions){
        active()
        if(a.op==='parallel'){
          const line=a.sync==='voice'&&a.actions.find(c=>c.op==='say'||c.op==='caption')
          const voice=line&&'voice' in line&&line.voice?this.stage.voiceDuration(line.voice):0
          const duration=voice||(line&&'text' in line&&this.film.textMode?lineTime(line.text):0)
          await Promise.all(a.actions.map(child=>sequence([fitVoice(child,duration)])))
        }
        else if(a.op==='sequence')await sequence(a.actions)
        else if(a.op==='wait')await animate(a.ms)
        else if(a.op==='assign'){
          const available=[...a.people]
          let automatic=false
          for(const [index,task] of a.tasks.entries()){
            const progress=' · '+(index+1)+'/'+a.tasks.length
            let text=task.text+progress
            while(!automatic){
              active()
              const answer=await this.stage.act({
                op:'choice',text,options:available.map(person=>({label:person.label,actions:[]}))
              },animate)
              active()
              if(answer===undefined){automatic=true;break}
              if(available[answer]?.actor===task.actor)break
              text=task.text+progress+'\nПопробуй поручить это кому-нибудь другому.'
            }
            await sequence(task.actions)
            available.splice(available.findIndex(person=>person.actor===task.actor),1)
          }
        }
        else if(a.op==='choice'){
          let text=a.text
          let signalStrength=a.options.some(option=>option.strength!==undefined)?0:undefined
          for(;;){
            const answer=a.auto&&autoChoices?undefined:await this.stage.act({...a,text,signalStrength},animate)
            active()
            if(answer===undefined){
              if(a.auto){
                autoChoices=true
                await sequence(a.options[a.answer??0].actions)
              }
              break
            }
            if(a.answer===undefined||answer===a.answer){
              await sequence(a.options[answer].actions)
              break
            }
            const option=a.options[answer]
            text=a.text+'\n'+(option.feedback??'Попробуй другой вариант.')
            signalStrength=option.strength??signalStrength
          }
        }else if(a.op==='gather'||a.op==='taskBoard')await this.stage.act(a,animate,sequence)
        else await this.stage.act(a,animate)
      }
    }
    try{
      let id:string|null=from
      const visited=new Set<string>()
      while(id!==null){
        active()
        const scene=this.film.scenes.find(s=>s.id===id)??this.extras.find(s=>s.id===id)
        if(!scene||visited.has(id))throw Error('Неверный переход '+id)
        visited.add(id)
        autoChoices=false
        this.stage.scene(id)
        const last=scene.actions.at(-1)
        const leaveVisible=single&&last?.op==='fade'&&last.to===1
        await sequence(leaveVisible?scene.actions.slice(0,-1):scene.actions)
        if(single)return
        active()
        if(scene.next==='arrival'&&this.film.title){
          const text=this.film.title
          await this.stage.act({op:'title',text,ms:Math.max(2600,text.length*80)},animate)
        }
        id=scene.next??(scene.id==='greeting'?this.extras[0]?.id??null:null)
      }
    }catch(error){
      if(error!==cancelled&&token===this.generation){this.stop();throw error}
    }
  }
}
