import {cards,members,StarGame,type Step} from './board-game.ts'
import {boardSize,paintBoard,type BoardImages} from './board-art.ts'
import type {Animate,BoardAction} from './types.ts'

const replies=[
  ['Отлично!', 'По снежной тропе!', 'Уже вижу звезду.'],
  ['Кажется, нам повезло!', 'Хорошо, что мы вместе.', 'Остался один поворот.'],
  ['Ничего страшного, наверстаем.', 'Я уже рядом.', 'Хорошая вышла дорога.']
]

export async function playBoard(
  panel:HTMLElement,action:BoardAction,art:BoardImages,animate:Animate,finish:()=>void,
  sound:(file:string)=>void,throwPose:(frame:number)=>void
){
  const game=new StarGame()
  const root=document.createElement('div')
  root.className='board-table'
  const header=document.createElement('header')
  header.textContent='Путь к звезде'
  const surface=document.createElement('div')
  surface.className='board-surface'
  const canvas=document.createElement('canvas')
  canvas.width=boardSize.width
  canvas.height=boardSize.height
  canvas.setAttribute('aria-label','Зимняя настольная дорога из двенадцати клеток')
  const ctx=canvas.getContext('2d')!
  const card=document.createElement('article')
  card.className='board-event'
  card.hidden=true
  surface.append(canvas,card)
  const footer=document.createElement('footer')
  const status=document.createElement('output')
  status.className='board-status'
  status.setAttribute('aria-live','polite')
  const buttons=document.createElement('div')
  buttons.className='board-buttons'
  const primary=document.createElement('button')
  const skip=document.createElement('button')
  skip.textContent='Пропустить партию'
  const playing=action.mode==='play'
  primary.hidden=!playing
  primary.disabled=true
  skip.hidden=!playing
  buttons.append(primary,skip)
  footer.append(status,buttons)
  root.append(header,surface,footer)
  panel.replaceChildren(root)
  panel.hidden=false
  panel.dataset.mode=action.mode
  delete panel.dataset.phase
  const close=()=>{
    if(panel.firstChild!==root)return
    panel.hidden=true
    panel.replaceChildren()
  }
  skip.onclick=()=>{
    game.skip()
    primary.disabled=true
    skip.disabled=true
    finish()
  }
  type Draw=Parameters<typeof paintBoard>[2]
  const draw=(options:Partial<Draw>={})=>{
    paintBoard(ctx,art,{positions:game.positions,completed:game.completed,time:performance.now(),...options})
  }
  const waitFor=async(text:string)=>{
    let pressed=false
    primary.textContent=text
    primary.disabled=false
    primary.onclick=()=>{
      if(pressed||game.won)return
      pressed=true
      primary.disabled=true
      finish()
    }
    primary.focus({preventScroll:true})
    await animate(Infinity,()=>draw({focus:game.positions[game.player]}))
    primary.disabled=true
    if(!pressed)game.skip()
    return pressed&&!game.skipped
  }
  const move=async(steps:Step[],event=game.event)=>{
    const duration=Math.max(...steps.map(step=>step.to-step.from),1)*320+180+(event?420:0)
    await animate(duration,t=>{
      if(game.skipped)return
      const progress=event?Math.max(0,(t-.34)/.66):t
      const positions=game.positions.slice()
      for(const {player,from,to} of steps)positions[player]=from+(to-from)*progress
      draw({positions,repairing:t>.28?event??undefined:undefined,
        aid:event&&t<.34?{event,progress:t/.34}:undefined})
    })
  }
  try{
    if(action.mode==='setup'){
      status.textContent='Разложим поле и поставим фигурки на старт.'
      await animate(3350,t=>{
        const spread=Math.min(1,t*3)
        const span=boardSize.width*spread
        ctx.clearRect(0,0,boardSize.width,boardSize.height)
        ctx.save()
        ctx.beginPath()
        ctx.rect((boardSize.width-span)/2,0,span,boardSize.height)
        ctx.clip()
        draw({reveal:t})
        ctx.restore()
      })
      return
    }
    if(action.mode==='victory'||action.mode==='pack'){
      game.skip()
      if(action.mode==='victory'){
        status.textContent='Победа! Вместе'
        sound(action.sounds.win)
        await animate(3050,t=>{
          const departure=Math.max(0,(t-.65)/.35)
          root.style.transform='scale('+(1-.32*departure)+')'
          root.style.opacity=String(1-departure)
          draw({celebrate:true})
        })
      }else{
        status.textContent='Собираем игру.'
        sound(action.sounds.step)
        await animate(1830,t=>{
          root.style.opacity=String(1-Math.max(0,(t-.77)/.23))
          draw({pack:t})
        })
      }
      return
    }
    while(!game.won){
      panel.dataset.phase=game.phase
      if(game.event){
        const event=game.event
        const script=cards[event]
        const title=document.createElement('strong')
        title.textContent=script.title
        const detail=document.createElement('p')
        detail.textContent=script.detail
        card.replaceChildren(title,detail)
        card.hidden=false
        card.classList.remove('flipping')
        card.classList.add('flipping')
        status.textContent='Карточка приключения'
        sound(action.sounds.card)
        if(!await waitFor(script.action))break
        card.hidden=true
        const steps=game.beginHelp()!
        status.textContent=script.reply
        sound(action.sounds.step)
        await move(steps,event)
        game.finishHelp()
        if(!game.won)await animate(580,()=>draw())
        continue
      }
      const player=game.player
      status.textContent=player===0?'Ход Алексея':members[player]+' бросает кубик'
      if(player===0&&!await waitFor('Бросить кубик'))break
      const roll=game.beginRoll()!
      panel.dataset.phase=game.phase
      let sounded=false
      await animate(player===0?1020:520,t=>{
        if(game.skipped)return
        if(player===0)throwPose(Math.min(art.frames-1,Math.floor(t*art.frames)))
        if(t>=.5&&!sounded){sound(action.sounds.roll);sounded=true}
        draw({focus:game.positions[player],roll:{...roll,progress:t}})
      })
      if(game.skipped)break
      const step=game.revealRoll()!
      panel.dataset.phase=game.phase
      status.textContent=members[player]+' · выпало '+roll.value
      sound(action.sounds.step)
      const duration=(step.to-step.from)*340+220
      await animate(duration,t=>{
        const positions=game.positions.slice()
        positions[player]=step.from+(step.to-step.from)*t
        draw({positions,roll:{...roll,progress:1}})
      })
      if(game.skipped)break
      const turn=game.turn
      game.finishRoll()
      if(player!==0){
        const reply=replies[player-1][Math.floor(turn/4)%3]
        status.textContent=members[player]+' · «'+reply+'»'
        await animate(740,()=>draw({roll:{...roll,progress:1}}))
      }else{
        await animate(380,()=>draw({roll:{...roll,progress:1}}))
      }
    }
    panel.dataset.phase=game.phase
  }finally{close()}
}
