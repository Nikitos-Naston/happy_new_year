export const members=['Алексей','Путешественник','Девушка','Пожилой мужчина'] as const
export const finishCell=11
export type EventId='bridge'|'lantern'|'together'
const eventOrder:EventId[]=['bridge','lantern','together']
const rounds=[
  [2,3,1,2],
  [2,2,3,1],
  [3,2,2,3],
  [2,2,3,2]
]
const eventAt:Partial<Record<number,EventId>>={2:'bridge',11:'lantern',16:'together'}
export const cards={
  bridge:{
    title:'Вместе справиться проще',
    detail:'Поддержи путешественника у заснеженного моста.',
    action:'Помочь на мосту',
    reply:'Спасибо! Один я бы здесь надолго застрял'
  },
  lantern:{
    title:'Поделиться светом',
    detail:'Передай фонарь туда, где погас свет.',
    action:'Поделиться фонарём',
    reply:'Теперь гораздо лучше!'
  },
  together:{
    title:'Настоящая победа — общая победа',
    detail:'Отправь карточку тому, кто ещё в пути.',
    action:'Отправить карточку помощи',
    reply:'Теперь мы все у звезды!'
  }
}
type Phase='ready'|'rolling'|'moving'|'event'|'helping'|'won'
export type Step={player:number,from:number,to:number}
export type Roll={player:number,value:number}

export class StarGame{
  positions=[0,0,0,0]
  phase:Phase='ready'
  readonly completed=new Set<EventId>()
  turn=0
  result:number|null=null
  event:EventId|null=null
  skipped=false
  private steps:Step[]=[]

  get player(){return this.turn%members.length}
  get won(){return this.phase==='won'}

  beginRoll():Roll|undefined{
    if(this.phase!=='ready')return
    const round=rounds[Math.floor(this.turn/members.length)]
    this.result=round[this.player]
    this.phase='rolling'
    return {player:this.player,value:this.result}
  }

  revealRoll():Step|undefined{
    if(this.phase!=='rolling'||this.result===null)return
    this.phase='moving'
    const player=this.player
    const from=this.positions[player]
    const step={player,from,to:Math.min(finishCell-1,from+this.result)}
    this.steps=[step]
    return step
  }

  finishRoll(){
    if(this.phase!=='moving')return
    this.commit()
    this.turn++
    this.event=eventAt[this.turn]??null
    this.phase=this.event?'event':'ready'
  }

  beginHelp():Step[]|undefined{
    if(this.phase!=='event'||!this.event)return
    this.phase='helping'
    if(this.event==='together'){
      this.steps=this.positions.map((from,player)=>({player,from,to:finishCell}))
    }else{
      const helpers=this.event==='bridge'?[0,1]:[2]
      this.steps=helpers.map(player=>{
        const from=this.positions[player]
        return {player,from,to:from+1}
      })
    }
    return this.steps
  }

  finishHelp(){
    if(this.phase!=='helping'||!this.event)return
    this.commit()
    const event=this.event
    this.completed.add(event)
    this.event=null
    this.phase=event==='together'?'won':'ready'
  }

  skip(){
    if(this.won)return
    this.skipped=true
    this.positions.fill(finishCell)
    eventOrder.forEach(event=>this.completed.add(event))
    this.event=null
    this.result=null
    this.steps=[]
    this.phase='won'
  }

  private commit(){
    for(const step of this.steps)this.positions[step.player]=step.to
    this.steps=[]
  }
}
