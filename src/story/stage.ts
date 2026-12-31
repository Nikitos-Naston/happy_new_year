import Phaser from 'phaser'
import {landscape} from '../art.ts'
import {Walker,facing,type Direction,type Rect} from '../model.ts'
import {Director} from './director.ts'
import {Mixer,musicPhase} from './sound.ts'
import {Transit,reaction} from './transit.ts'
import {localFile} from './paths.ts'
import {chooseSign,updateNotes} from './wayfinding.ts'
import {playBoard} from './board-stage.ts'
import {TaskPlan} from './task-plan.ts'
import {assignPlan,drawPlan,planChange} from './task-board.ts'
import {CourtStage} from './court-stage.ts'
import {courtChoice,measureShot} from './court-controls.ts'
import {cameraFrame,cameraPan} from './camera.ts'
import {epilogue,epilogueTitles} from './epilogue.ts'
import {continueLabel,nextPageGate,readingPages} from './reading.ts'
import {teamFormation,treeLamps,treeStar,type TeamMember} from './team.ts'
import {paintPostcard,postcardName} from './postcard.ts'
import type {ShotResult} from './basketball.ts'
import type {Action,StageAction,Animate,Film,Point,RunActions,Stage,Texture} from './types.ts'

const el=(id:string)=>document.getElementById(id)!
const ease=(t:number)=>t*t*(3-2*t)
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t
type Extra={height:number,frames:number,leader?:string,dx:number,dy:number}
type Puppet={id:string,body:Walker,sprite:Phaser.GameObjects.Sprite,shadow:Phaser.GameObjects.Ellipse,extra?:Extra}
type Item=Extract<Action,{op:'gather'}>['points'][number]&{node:HTMLButtonElement}
const keys:Record<string,Direction>={ArrowDown:0,KeyS:0,ArrowLeft:1,KeyA:1,ArrowRight:2,KeyD:2,ArrowUp:3,KeyW:3}

export function boot(){
  return new Promise<Theatre>(resolve=>{
    class Movie extends Phaser.Scene {
      stage?:Theatre
      create(){
        this.stage=new Theatre(this)
        resolve(this.stage)
      }
      update(_t:number,ms:number){this.stage?.tick(ms)}
    }
    new Phaser.Game({type:Phaser.CANVAS,scene:Movie,parent:'screen',width:1280,height:800,
      pixelArt:true,roundPixels:true,banner:false,audio:{noAudio:true},input:{keyboard:false,touch:false,mouse:false}})
  })
}

export class Theatre implements Stage {
  private sceneRef:Phaser.Scene
  private film!:Film
  private map=landscape(960,640)
  private walls:Rect[]=[]
  private actors=new Map<string,Puppet>()
  private items=new Map<string,Item>()
  private held=new Map<string,Direction>()
  private controlled?:Puppet
  private target?:Point
  private props=new Map<string,Phaser.GameObjects.Image>()
  private transit?:Transit
  private bubble?:Puppet
  private area?:Extract<Action,{op:'gather'}>['area']
  private gathering=false
  private focus={x:480,y:320}
  private zoom=1
  private mapSize?:{width:number,height:number}
  private bulbs:Phaser.GameObjects.Graphics[]=[]
  private crown?:Phaser.GameObjects.Graphics
  private festiveTime=0
  private carried?:Phaser.GameObjects.Graphics
  private continueSpark=false
  private pressed?:number
  private taskPlan?:TaskPlan
  private court?:CourtStage
  private courtSkip={practice:false,match:false}
  private lights=0
  private starLit=false
  private currentScene=''
  private teamReady?:()=>Promise<void>
  private formation?:TeamMember[]
  private photo?:HTMLCanvasElement
  private photoUrl?:string
  private advanceText?:()=>void
  private allowPage=nextPageGate()
  private windowSnow?:{area:NonNullable<Film['locations'][string]['windowSnow']>,graphics:Phaser.GameObjects.Graphics,time:number}
  private steam?:{sources:Point[],graphics:Phaser.GameObjects.Graphics,time:number}
  director?:Director
  mixer=new Mixer()
  voiceDuration(path:string){return this.mixer.duration(path)}
  constructor(scene:Phaser.Scene){
    this.sceneRef=scene
    // Keep nearest-neighbor textures, but let the camera scroll at subpixel precision.
    scene.cameras.main.setRoundPixels(false)
    scene.textures.addCanvas('town',this.map.ground)
    this.map.props.forEach((p,i)=>scene.textures.addCanvas('prop'+i,p.image))
    this.resize()
    window.addEventListener('resize',()=>this.resize())
    window.addEventListener('blur',()=>this.held.clear())
    document.addEventListener('visibilitychange',()=>this.held.clear())
    window.addEventListener('keydown',e=>{
      if(this.advanceText&&(e.code==='Enter'||e.code==='Space')){
        if(e.repeat){e.preventDefault();return}
        if(e.target===document.body){e.preventDefault();this.advanceText();return}
      }
      if(!this.controlled||!(e.code in keys)||e.altKey||e.ctrlKey||e.metaKey)return
      e.preventDefault()
      this.held.set(e.code,keys[e.code])
    })
    window.addEventListener('keyup',e=>this.held.delete(e.code))
    for(const button of document.querySelectorAll<HTMLButtonElement>('[data-step]')){
      button.onpointerdown=e=>{
        e.preventDefault()
        button.setPointerCapture(e.pointerId)
        this.held.set('p'+e.pointerId,Number(button.dataset.step) as Direction)
      }
      button.onlostpointercapture=button.onpointercancel=button.onpointerup=e=>this.held.delete('p'+e.pointerId)
    }
  }
  private resize(){
    const scale=Math.min(innerWidth/148,innerHeight/182,Math.max(innerWidth/350,innerHeight/245))
    this.sceneRef.scale.resize(Math.ceil(innerWidth/scale)*4,Math.ceil(innerHeight/scale)*4)
    this.center(this.focus.x,this.focus.y)
  }
  install(film:Film,pictures:Map<string,HTMLImageElement>,loadTeam?:()=>Promise<Map<string,HTMLImageElement>>){
    this.director?.stop()
    this.film=film
    this.installPictures(pictures,film.textures)
    let team:Promise<void>|undefined
    this.teamReady=loadTeam?()=>team??=loadTeam().then(images=>this.installPictures(images,film.closing!.textures))
      .catch(error=>{team=undefined;throw error}):undefined
    this.director=new Director(film,this,film.closing?epilogue(film.closing):[])
    return this.director
  }
  hasPicture(key:string){return this.sceneRef.textures.exists(key)}
  private installPictures(pictures:Map<string,HTMLImageElement>,frames:Record<string,Texture>){
    const textures=this.sceneRef.textures
    pictures.forEach((img,key)=>{
      if(textures.exists(key))return
      const t=frames[key]
      if(t)textures.addSpriteSheet(key,img,{frameWidth:t.w,frameHeight:t.h})
      else if(key.startsWith('art-')&&this.film.art?.[key.slice(4)]===4)
        textures.addSpriteSheet(key,img,{frameWidth:img.width/4,frameHeight:img.height})
      else textures.addImage(key,img)
    })
  }
  private person(actor:string){return actor==='hero'?this.film.hero:actor==='narrator'?'00_stas':actor}
  private walkArt(name:string){
    const key='npc_'+name
    return this.film.textures[key]?{key,frames:16}:{key:'art-'+name,frames:4}
  }
  private remove(id:string){
    const p=this.actors.get(id)
    p?.sprite.destroy()
    p?.shadow.destroy()
    this.actors.delete(id)
  }
  private pose(p:Puppet,clip?:string){
    const {x,y,frame}=p.body
    if(p.extra){
      const {frames}=p.extra
      const lift=frames===1&&p.body.moving?[0,1,2,1][frame%4]:0
      p.sprite.setPosition(x,y-lift).setDepth(y+.1)
      if(frames>1)p.sprite.setFrame(frames===16?frame:frame%frames)
    }else{
      const key=p.id+'_'+(clip??'walk')
      if(p.sprite.texture.key!==key)p.sprite.setTexture(key).setOrigin(.5,clip&&clip!=='base' ? .82 : 30/32)
      const metadata=this.film.textures[key]??this.film.closing?.textures[key]
      const displayFrame=clip?Math.floor(p.body.phase)%metadata!.frames:frame
      p.sprite.setPosition(x,y).setDepth(y+.1).setFrame(displayFrame)
    }
    for(const follower of this.actors.values()){
      if(follower.extra?.leader!==p.id)continue
      Object.assign(follower.body,{x:x+follower.extra.dx,y:y+follower.extra.dy,row:p.body.row,moving:p.body.moving,phase:p.body.phase+.5})
      this.pose(follower)
    }
    p.shadow.setPosition(x,y).setDepth(y)
    if(p.id===this.film.hero)this.carried?.setPosition(x+16,y-49)
  }
  private center(x:number,y:number){
    this.focus={x,y}
    const cam=this.sceneRef.cameras.main
    const frame=cameraFrame(cam,this.mapSize,this.focus,this.zoom)
    cam.setZoom(frame.zoom).centerOn(frame.x,frame.y)
  }
  tick(ms:number){
    const p=this.controlled
    if(p){
      p.body.tick(ms/1000,[...this.held.values()].at(-1),this.walls)
      const bounds=this.area
      if(bounds){
        p.body.x=Phaser.Math.Clamp(p.body.x,bounds.minX,bounds.maxX)
        p.body.y=Phaser.Math.Clamp(p.body.y,bounds.minY,bounds.maxY)
      }
      this.pose(p)
      const t=this.target
      if(t&&Math.hypot(p.body.x-t.x,p.body.y-t.y)<22)this.director?.skip()
      if(this.gathering){
        for(const item of this.items.values()){
          const distance=Math.hypot(p.body.x-item.x,p.body.y-item.y)
          if(item.node.classList.contains('proximity'))item.node.classList.toggle('nearby',distance<34)
          if(!item.node.disabled&&distance<16)item.node.click()
        }
      }else{
        const {x,y}=this.sceneRef.cameras.main.midPoint
        const smoothing=1-Math.exp(-Math.min(ms,50)/130)
        this.center(lerp(x,p.body.x,smoothing),lerp(y,p.body.y-23,smoothing))
      }
    }
    this.director?.tick(ms)
    if(this.crown?.visible){
      this.festiveTime+=Math.min(ms,50)/1000
      this.drawFestiveTree()
    }
    this.court?.tick()
    if(this.windowSnow){
      const {area,graphics}=this.windowSnow
      const time=this.windowSnow.time+=ms/1000
      const w=area.maxX-area.minX,h=area.maxY-area.minY
      graphics.clear()
      for(let i=0;i<18;i++){
        const x=area.minX+(i*29+time*(2+i%4))%w
        const y=area.minY+(i*17+time*(8+i%6))%h
        graphics.fillStyle(0xd5eeff,.4+(i%3)*.17).fillRect(Math.floor(x),Math.floor(y),1,1)
      }
    }
    if(this.steam){
      const {sources,graphics}=this.steam
      const time=this.steam.time+=ms/1000
      graphics.clear()
      for(const [index,{x,y}] of sources.entries()){
        for(let i=0;i<3;i++){
          const age=(time*.46+i/3+index*.17)%1
          const dx=Math.round(Math.sin(age*7+i)*age*4)
          graphics.fillStyle(0xffeed3,Math.sin(age*Math.PI)*.52)
            .fillRect(x+dx,y-Math.round(16*age),i===1?2:1,2)
        }
      }
    }
    this.transit?.draw(ms*(this.director?.speed??1))
    const cam=this.sceneRef.cameras.main
    if(this.bubble){
      const {x,y}=this.bubble.body
      el('bubble').style.left=(50+100*(x-cam.midPoint.x)/cam.displayWidth)+'%'
      el('bubble').style.top=(50+100*(y-36-cam.midPoint.y)/cam.displayHeight)+'%'
    }
    for(const item of this.items.values()){
      item.node.style.left=(50+100*(item.x-cam.midPoint.x)/cam.displayWidth)+'%'
      item.node.style.top=(50+100*(item.y-cam.midPoint.y)/cam.displayHeight)+'%'
    }
  }
  private clearLine(){
    this.advanceText=undefined
    this.bubble=undefined
    el('bubble').hidden=true
    el('subtitles').hidden=true
    el('subtitles').classList.remove('reading')
    el('answers').replaceChildren()
  }
  private clearUI(){
    this.clearLine()
    el('modules').hidden=true
    el('skipModules').onclick=null
    el('moduleButtons').replaceChildren()
    this.controlled=undefined
    this.target=undefined
    this.area=undefined
    this.gathering=false
    el('progress').hidden=true
    el('fieldNotes').hidden=true
    el('signWorkshop').hidden=true
    el('subtitles').classList.remove('compact')
    this.held.clear()
    el('pad').hidden=true
  }
  reset(){
    this.clearUI()
    this.mixer.reset()
    el('curtain').style.opacity='0'
    el('storyTitle').hidden=true
    el('cutaway').hidden=true
    el('movieNotice').hidden=true
    el('end').hidden=true
    el('closingLetter').hidden=true
    el('postcard').hidden=true
    el('postcardPicture').replaceChildren()
    el('postcard').style.removeProperty('--card-flash')
    if(this.photoUrl?.startsWith('blob:'))URL.revokeObjectURL(this.photoUrl)
    this.photoUrl=undefined
    this.photo=undefined
    const board=el('boardPlay')
    board.hidden=true
    board.replaceChildren()
    delete board.dataset.mode
    delete board.dataset.phase
    this.taskPlan=undefined
    this.courtSkip={practice:false,match:false}
    el('festivalPlan').replaceChildren()
    this.lights=0
    el('snowfall').hidden=false
    this.starLit=false
    this.clearMap()
  }
  private clearMap(){
    for(const obj of [...this.sceneRef.children.list])obj.destroy()
    this.actors.clear()
    this.court=undefined
    for(const id of ['courtControls','courtScore','teamPhoto'])el(id).hidden=true
    this.items.clear()
    this.props.clear()
    this.transit=undefined
    this.windowSnow=undefined
    this.steam=undefined
    el('festivalPlan').hidden=true
    const storm=el('stormfall')
    storm.style.opacity='0'
    storm.classList.remove('active')
    delete el('screen').dataset.vehicle
    delete el('screen').dataset.prop
    delete el('screen').dataset.team
    el('items').replaceChildren()
    this.bulbs=[]
    this.crown=undefined
    this.formation=undefined
    this.carried=undefined
  }
  scene(id:string){
    const previous=el('screen').dataset.scene
    const closing=Object.hasOwn(epilogueTitles,id)
    if(!closing||!previous||!Object.hasOwn(epilogueTitles,previous)&&previous!=='greeting')this.clearMap()
    el('screen').dataset.scene=id
    this.currentScene=id
    this.continueSpark=id==='spark'&&this.film.scenes.find(s=>s.id===id)!.actions.some(a=>a.op==='spark'&&a.to)
    // The author's lamp-less film starts its finale with all fourteen lamps lit.
    this.lights=id==='greeting'||closing?14:id==='finale'?this.film.lamp===0?14:13:0
    el('screen').dataset.lights=String(this.lights)
    const phase=musicPhase(id)
    const tracks=this.film.soundtrack
    this.mixer.setScore(tracks?.[phase],phase==='intro'?tracks?.adventure:phase==='adventure'?tracks?.finale:undefined)
    if(id==='spark')void this.teamReady?.().catch(()=>{})
    window.dispatchEvent(new CustomEvent('scenechange',{detail:id}))
  }
  private glow(x:number,y:number,star=false){
    const g=this.sceneRef.add.graphics().setPosition(x,y).setDepth(1100)
    for(const radius of [10,7,5,3]){
      g.fillStyle(0xffba39,radius===3 ? .95 : .16).fillCircle(0,0,radius)
    }
    const r=star?6:2
    g.fillStyle(0xffffc5).fillRect(-r,-1,2*r,2).fillRect(-1,-r,2,r*2)
    return g
  }
  private drawFestiveTree(){
    const time=this.festiveTime,{x,y}=treeStar
    this.bulbs.forEach((bulb,index)=>bulb.setAlpha(.83+.17*Math.sin(time*2.15+index*.8)))
    const g=this.crown!.clear()
    const glow=.22+.1*Math.sin(time*2.7)
    g.fillStyle(0xffcb70,glow).fillCircle(x,y,12)
      .fillStyle(0xffda88,.85).fillRect(x-6,y-1,13,3).fillRect(x-1,y-6,3,13)
      .fillStyle(0xfff9cd).fillRect(x-2,y-2,5,5)
    for(let i=0;i<16;i++){
      const phase=(time*.24+i*.137)%1
      const cx=x-49+(i*53)%118+Math.sin(time+i)*3
      const cy=y+83-(i*11)%34-phase*45
      g.fillStyle(0xffdf98,.62*Math.sin(phase*Math.PI)).fillRect(Math.round(cx),Math.round(cy),2,2)
    }
  }
  private place(name:string,x:number,y:number){
    const s=this.sceneRef,loc=this.film.locations[name]
    el('snowfall').hidden=loc.snow===false
    el('screen').dataset.location=name
    this.zoom=1
    this.mapSize=loc
    s.cameras.main.setBounds(0,0,loc.width,loc.height)
    this.center(x,y)
    this.walls=loc.kind==='town'?this.map.walls:[
      {x:-10,y:0,w:10,h:loc.height},{x:loc.width,y:0,w:10,h:loc.height},
      {x:0,y:0,w:loc.width,h:28},{x:0,y:loc.height,w:loc.width,h:10}]
    if(loc.walls)this.walls=[...this.walls,...loc.walls.map(({minX,minY,maxX,maxY})=>({x:minX,y:minY,w:maxX-minX,h:maxY-minY}))]
    if(loc.kind==='placeholder'){
      const g=s.add.graphics()
      g.fillStyle(0x86563d).fillRect(0,0,loc.width,loc.height)
      g.fillStyle(0x263957).fillRect(0,0,loc.width,115)
      for(let x=28;x<480;x+=96)g.fillStyle(0x507198).fillRect(x,25,72,65)
      g.fillStyle(0x364557).fillRect(262,190,7,23).fillRect(269,205,8,7)
      g.fillStyle(0x4c302b).fillRect(275,192,48,21)
      g.fillStyle(0xd99854).fillRect(275,192,48,13)
      g.fillStyle(0x212a43).fillRect(294,180,16,15).fillRect(276,199,13,5)
    }else s.add.image(0,0,loc.kind==='town'?'town':'bg-'+name).setOrigin(0)
    if(loc.windowSnow)this.windowSnow={area:loc.windowSnow,graphics:s.add.graphics(),time:0}
    if(loc.kind==='town')this.map.props.forEach((p,i)=>s.add.image(p.x,p.y,'prop'+i).setOrigin(0).setDepth(p.depth))
    if(loc.tree&&this.lights){
      const [tx,ty]=loc.tree
      this.bulbs=treeLamps.map(([dx,dy],i)=>this.glow(tx+dx,ty+dy).setVisible(this.lights===14||i+1!==this.film.lamp))
      // Without a lamp the author's spark becomes the star: keep it dark until "light".
      const finalState=Object.hasOwn(epilogueTitles,this.currentScene)||this.currentScene==='greeting'
      const starVisible=this.lights===14&&(this.film.lamp!==0||this.starLit||finalState)
      this.crown=s.add.graphics().setDepth(1101).setVisible(starVisible)
      this.festiveTime=0
      if(starVisible)this.drawFestiveTree()
    }
  }
  private prompt(text:string,speaker=''){
    el('speaker').textContent=speaker
    el('line').textContent=text
    el('subtitles').hidden=false
  }
  private button(label:string,index?:number){
    const b=document.createElement('button')
    b.textContent=label
    b.onclick=()=>{this.pressed=index;this.director?.skip()}
    el('answers').append(b)
    return b
  }
  private async order(a:Extract<Action,{op:'order'}>,animate:Animate){
    const selected:number[]=[]
    const buttons=a.labels.map((label,i)=>{
      const button=this.button(label)
      button.onclick=()=>{
        const at=selected.indexOf(i)
        if(at===-1)selected.push(i)
        else selected.splice(at,1)
        this.prompt(a.text)
        update()
      }
      return button
    })
    const run=this.button(a.confirm)
    run.onclick=()=>{
      if(a.correct.every((index,position)=>selected[position]===index)){
        this.director?.skip()
        return
      }
      selected.length=0
      this.prompt(a.retry)
      update()
      buttons[0].focus({preventScroll:true})
    }
    this.button('Пропустить')
    const update=()=>{
      buttons.forEach((button,index)=>{
        const position=selected.indexOf(index)+1
        button.textContent=position?position+'. '+a.labels[index]:a.labels[index]
        button.setAttribute('aria-pressed',String(position>0))
      })
      run.disabled=selected.length!==buttons.length
    }
    this.prompt(a.text)
    update()
    await animate(Infinity)
    this.clearUI()
  }
  private async modules(a:Extract<Action,{op:'modules'}>,animate:Animate){
    const panel=el('modules'),buttons=el('moduleButtons'),count=el('moduleCount')
    const vehicle=this.transit!
    let auto=false,waiting=false
    el('moduleTitle').textContent=a.text
    count.textContent='0/3'
    panel.hidden=false
    const controls=a.labels.map((label,i)=>{
      const node=document.createElement('button')
      node.textContent=label
      node.disabled=true
      node.setAttribute('aria-pressed','false')
      node.onclick=()=>{if(waiting&&!node.disabled)this.director?.skip()}
      buttons.append(node)
      return node
    })
    const skip=el('skipModules') as HTMLButtonElement
    skip.onclick=()=>{
      auto=true
      skip.disabled=true
      if(waiting)this.director?.skip()
    }
    skip.disabled=false
    for(let i=0;i<controls.length;i++){
      const button=controls[i]
      if(!auto){
        waiting=true
        button.disabled=false
        button.focus({preventScroll:true})
        await animate(Infinity)
        waiting=false
        button.disabled=true
      }
      const point=a.points[i]
      await this.act({op:'move',actor:a.actor,...point,ms:auto?200:500},animate)
      await this.act({op:'react',actor:a.actor,kind:'scan',target:{x:point.x,y:point.y-29},ms:auto?180:490},animate)
      vehicle.linked=i+1
      button.setAttribute('aria-pressed','true')
      count.textContent=(i+1)+'/3'
      await this.act({op:'react',actor:a.actor,kind:'joy',ms:auto?170:400},animate)
    }
    await animate(auto?380:750)
    skip.onclick=null
    this.clearUI()
  }
  private async gather(a:Extract<Action,{op:'gather'}>,actor:Puppet,animate:Animate,run?:RunActions){
    const remaining=new Set<Item>()
    const progress=el('progress')
    const folder=a.source==='item'?'generated':'media'
    const update=()=>{progress.textContent=(a.points.length-remaining.size)+'/'+a.points.length}
    let selected:Item|undefined
    let automatic=false
    // A skipped mass delivery may shorten its staged moves and reactions.
    const pace=()=>automatic&&a.quick?.3:1
    let waiting=false
    const observed=new Set<string>()
    const landmarks=a.landmarks??[]
    const showPrompt=()=>{
      el('subtitles').classList.add('compact')
      el('answers').replaceChildren()
      this.prompt(a.text)
      const skip=this.button('Пропустить')
      skip.onclick=()=>{
        automatic=true
        skip.disabled=true
        if(waiting){waiting=false;this.director?.skip()}
      }
    }
    this.area=a.area
    this.gathering=true
    el('subtitles').classList.add('compact')
    if(a.mode==='interview')updateNotes(el('fieldNotes'),landmarks,observed)
    showPrompt()
    a.points.forEach((point,i)=>{
      const node=document.createElement('button')
      node.id='pickup-'+i
      node.className='object pickup'
      if(a.mode)node.classList.add('fair-marker',a.mode)
      if(a.highlight)node.classList.add('proximity')
      if(point.button&&!a.mode){
        // A plain text button names the gift and its recipient instead of an icon.
        node.classList.add('word')
        node.textContent=point.button
        node.setAttribute('aria-label',point.button)
      }else{
        node.setAttribute('aria-label',point.label??a.text+' · '+(i+1))
        if(point.label){
          const label=document.createElement('span')
          label.textContent=point.label
          node.append(label)
        }
        if(a.name)node.style.backgroundImage='url("'+localFile('./'+folder+'/'+a.name+'.png')+'")'
      }
      const item={...point,node}
      node.onclick=()=>{
        if(!waiting)return
        waiting=false
        selected=item
        this.director?.skip()
      }
      remaining.add(item)
      this.items.set(node.id,item)
      el('items').append(node)
    })
    update()
    progress.hidden=a.mode==='interview'
    while(remaining.size){
      if(!automatic){
        this.controlled=actor
        el('pad').hidden=false
        waiting=true
        await animate(Infinity)
        waiting=false
        // The studio's advance button also skips the remaining points.
        if(!selected)automatic=true
      }
      const item=selected??remaining.values().next().value!
      selected=undefined
      this.controlled=undefined
      actor.body.moving=false
      this.pose(actor)
      el('pad').hidden=true
      if(item.recipient||a.mode==='signs'){
        const distance=Math.hypot(actor.body.x-item.x,actor.body.y-item.y)
        if(distance>3)await this.act({op:'move',actor:a.actor,x:item.x,y:item.y,ms:Math.min(1900,distance*12)*pace()},animate)
        if(item.recipient){
          const recipient=this.actors.get(this.person(item.recipient))!
          const dx=recipient.body.x-actor.body.x,dy=recipient.body.y-actor.body.y
          await this.act({op:'face',actor:a.actor,dir:facing(dx,dy,3)},animate)
          await this.act({op:'face',actor:item.recipient,dir:facing(-dx,-dy,recipient.body.row)},animate)
        }else await this.act({op:'face',actor:a.actor,dir:3},animate)
      }
      remaining.delete(item)
      this.items.delete(item.node.id)
      item.node.remove()
      if(a.mode==='signs'){
        const target=landmarks.find(landmark=>landmark.icon===item.icon)!
        if(!automatic){
          this.clearLine()
          const map=this.film.locations[el('screen').dataset.location!]
          automatic=!await chooseSign(el('signWorkshop'),item,target,landmarks,map,animate,()=>this.director?.skip())
        }
        await run!(item.actions!)
        update()
        if(!automatic&&remaining.size)showPrompt()
        continue
      }
      if(a.mode==='interview'||a.mode==='conversation'){
        if(!automatic){
          el('subtitles').classList.remove('compact')
          await run!(item.actions!)
        }
        if(a.mode==='interview'){
          observed.add(item.icon!)
          updateNotes(el('fieldNotes'),landmarks,observed)
        }else update()
        if(automatic)await animate(300)
        else if(remaining.size)showPrompt()
        continue
      }
      if(item.recipient){
        const recipient=this.actors.get(this.person(item.recipient))!
        const key=a.source==='item'?a.name!:'art-'+a.name
        const gift=this.sceneRef.add.image(item.x,item.y-18,key).setDepth(1100)
        if(a.source==='item')gift.setScale(16/gift.height)
        await animate(340*pace(),t=>gift.setPosition(
          lerp(item.x,recipient.body.x,ease(t)),
          lerp(item.y-18,recipient.body.y-18,ease(t))-Math.sin(t*Math.PI)*8))
        gift.destroy()
        update()
        await this.act({op:'react',actor:item.recipient,kind:'joy',ms:370*pace()},animate)
        await this.act({op:'react',actor:item.recipient,kind:'thanks',ms:730*pace()},animate)
      }else{
        update()
        if(automatic)await animate(210*pace())
      }
      if(item.actions)await run!(item.actions)
    }
    if(!automatic){
      el('subtitles').classList.add('compact')
      el('answers').replaceChildren()
      this.prompt('')
      this.button(a.confirm)
      await animate(Infinity)
    }
    this.clearUI()
  }
  private async pages(text:string,animate:Animate,button:HTMLButtonElement,draw:(text:string,index:number,total:number)=>void,
    last?:{label:string}){
    const parts=readingPages(text)
    for(const [index,part] of parts.entries()){
      const advance=new AbortController()
      const forward=()=>{if(this.allowPage())advance.abort()}
      this.advanceText=forward
      button.textContent=last&&index===parts.length-1?last.label:continueLabel
      button.onclick=forward
      draw(part.trim(),index,parts.length)
      try{await animate(Infinity,undefined,advance.signal)}
      finally{
        if(this.advanceText===forward)this.advanceText=undefined
        if(button.onclick===forward)button.onclick=null
      }
    }
  }
  private async assembleTeam(walk:boolean,animate:Animate){
    if(this.formation)return
    const film=this.film
    await this.teamReady?.()
    await animate(0)
    const team=teamFormation(film.closing!.cast,film.hero)
    if(!this.actors.size||el('screen').dataset.location!=='plaza'){
      this.clearMap()
      this.place('plaza',451,331)
    }
    const pose=(member:TeamMember,point:Point,base=false)=>this.act(
      {op:'show',actor:member.id,...point,dir:0,base},animate)
    const move=(member:TeamMember,point:Point,ms:number)=>this.act({op:'move',actor:member.id,...point,ms},animate)
    const leads=team.slice(12,14)
    if(walk){
      for(const [i,member] of leads.entries()){
        if(!this.actors.has(member.id))await pose(member,{x:[420,448][i],y:336})
      }
      await Promise.all([
        this.act({op:'camera',x:453,y:352,zoom:66,ms:2600},animate),
        ...leads.map(async(member,i)=>{
          const x=[470,510][i]
          await move(member,{x,y:343},760)
          await move(member,{x,y:member.at.y},1460)
          await move(member,member.at,300)
        })
      ])
      await Promise.all(team.filter(member=>!leads.includes(member)).map(async member=>{
        await animate(member.delay)
        await pose(member,member.from)
        await move(member,member.at,875)
      }))
    }
    if(!walk){
      this.zoom=.66
      this.center(453,352)
    }
    for(const member of team)await pose(member,member.at,true)
    this.formation=team
    el('screen').dataset.team=String(team.length)
  }
  private async showPostcard(download:boolean,animate:Animate){
    await this.assembleTeam(false,animate)
    const panel=el('postcard')
    if(!this.photo)this.photo=paintPostcard(this.map,this.formation!,name=>
      this.sceneRef.textures.get(name).getSourceImage() as HTMLImageElement)
    el('postcardPicture').replaceChildren(this.photo)
    el('postcardActions').hidden=!download
    if(download&&!this.photoUrl){
      const image=this.photo
      const bytes=typeof image.toBlob==='function'?
        await new Promise<Blob|null>(resolve=>image.toBlob(resolve,'image/png')):null
      await animate(0)
      this.photoUrl=bytes?URL.createObjectURL(bytes):image.toDataURL('image/png')
    }
    if(download){
      const save=el('savePostcard') as HTMLAnchorElement
      save.href=this.photoUrl!
      save.download=postcardName
      ;(el('openPostcard') as HTMLAnchorElement).href=this.photoUrl!
    }
    panel.hidden=false
    if(!download){
      await animate(2450,t=>panel.style.setProperty('--card-flash',String(.76*Math.max(0,1-t*15))))
      panel.hidden=true
      panel.style.removeProperty('--card-flash')
    }
  }
  async act(a:StageAction,animate:Animate,run?:RunActions){
    const s=this.sceneRef
    const id='actor' in a&&a.actor?this.person(a.actor):''
    const actor=this.actors.get(id)!
    el('screen').dataset.action=a.op
    switch(a.op){
      case 'title':{
        const title=el('storyTitle')
        title.textContent=a.text
        title.hidden=false
        await animate(a.ms,t=>{
          title.style.opacity=String(ease(Math.min(1,t*6,(1-t)*6)))
        })
        title.hidden=true
        break
      }
      case 'location':this.clearMap();this.place(a.name,a.x,a.y);break
      case 'assemble':await this.assembleTeam(a.walk,animate);break
      case 'groupPhoto':{
        await this.assembleTeam(false,animate)
        await this.act({op:'camera',x:452,y:335,zoom:72,ms:1450},animate)
        const countdown=el('movieNotice')
        countdown.style.opacity='1'
        countdown.hidden=false
        for(const [i,text] of ['3...','2...','1...','С Новым годом!'].entries()){
          countdown.textContent=text
          await animate(i===3?680:630)
        }
        countdown.hidden=true
        await this.showPostcard(false,animate)
        break
      }
      case 'letter':{
        await this.assembleTeam(false,animate)
        el('closingLetter').hidden=false
        const line=el('letterText')
        await this.pages(a.text,animate,el('continueLetter') as HTMLButtonElement,(part,index,total)=>{
          line.textContent=part
          if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
            line.animate?.([{opacity:0},{opacity:1}],{duration:270})
          el('letterPage').textContent=(index+1)+' / '+total
        },{label:'К открытке'})
        el('closingLetter').hidden=true
        break
      }
      case 'postcard':await this.showPostcard(true,animate);break
      case 'court':{
        this.court=new CourtStage(s,a,name=>{
          const player=this.actors.get(this.person(name))!
          const scale=player.extra?player.extra.height/32:player.sprite.scaleY*4
          return {
            position:()=>player.body,scale,
            pose:(frame,jump,clip)=>{
              if(clip){
                const key=player.id+'_'+clip
                if(player.sprite.texture.key!==key)player.sprite.setTexture(key).setOrigin(.5,40/48)
                player.sprite.setFrame(frame)
              }
              player.sprite.setY(Math.round(player.body.y-jump))
            },
            restore:()=>this.pose(player)
          }
        },file=>{this.mixer.play('effect',file)},el('courtScore') as HTMLOutputElement)
        break
      }
      case 'basketPass':{
        if(a.prompt&&!this.courtSkip.match){
          const {x,y}=this.actors.get(this.person(a.to))!.body
          const ring=s.add.ellipse(x,y,25,11).setDepth(y-.1).setStrokeStyle(1,0xffdb8d)
          const decision=await courtChoice(el('courtControls'),'Свободный игрок у кольца.',
            [{text:'Передать мяч',value:'pass'}],'Пропустить игру',animate,()=>this.director?.skip())
          ring.destroy()
          this.courtSkip.match=decision==='auto'
        }
        await this.court!.pass(a,animate)
        break
      }
      case 'basketShot':{
        const court=this.court!
        if(!a.play){await court.shot(a,a.result??'hit',animate);break}
        const mode=a.play,controls=el('courtControls')
        const skip=mode==='practice'?'Пропустить разминку':'Пропустить игру'
        const finish=()=>this.director?.skip()
        const rounds=mode==='practice'?2:1
        let wins=0
        while(wins<rounds){
          let result:ShotResult='hit'
          let alternate:string|undefined
          if(!this.courtSkip[mode]){
            const choices:[{text:string,value:'aim'},...{text:string,value:'pass'}[]]=[{text:'Бросить',value:'aim'}]
            if(a.alternate)choices.push({text:'Передать мяч',value:'pass'})
            const decision=await courtChoice(controls,court.game.result==='miss'?
              'Ничего страшного. Попробуй ещё раз.':'Мяч у Егора.',choices,skip,animate,finish)
            if(decision==='pass')alternate=a.alternate
            else if(decision==='aim'){
              court.game.aim(a.actor)
              const aimed=await measureShot(controls,court.game.misses,skip,animate,finish,power=>court.game.readPower(power))
              if(aimed==='auto')this.courtSkip[mode]=true
              else if(court.game.misses<2)result=aimed
            }else this.courtSkip[mode]=true
          }else if(mode==='match')alternate=a.alternate
          if(alternate){
            await court.pass({op:'basketPass',actor:a.actor,to:alternate,ms:410},animate)
            await court.shot({...a,actor:alternate,clip:undefined},'hit',animate)
            await court.pass({op:'basketPass',actor:alternate,to:a.actor,ms:430},animate)
          }else await court.shot(a,result,animate)
          if(result==='hit')wins++
          if(this.courtSkip[mode])break
        }
        break
      }
      case 'photo':{
        const frame=el('teamPhoto')
        const picture=frame.querySelector('canvas')!
        const source=s.game.canvas
        const camera=s.cameras.main
        const width=Math.min(source.width,Math.round(158*camera.zoom))
        const height=Math.min(source.height,Math.round(105*camera.zoom))
        picture.width=width
        picture.height=height
        picture.getContext('2d')!.drawImage(source,(source.width-width)/2,(source.height-height)/2,width,height,0,0,width,height)
        frame.querySelector('figcaption')!.textContent=a.text
        frame.hidden=false
        await animate(a.ms,t=>frame.style.setProperty('--flash',String(Math.max(0,1-t*15))))
        frame.hidden=true
        break
      }
      case 'taskBoard':{
        const plan=new TaskPlan(a)
        this.taskPlan=plan
        await assignPlan(el('festivalPlan'),plan,animate,()=>this.director?.skip(),run!)
        break
      }
      case 'planView':{
        const panel=el('festivalPlan')
        if(a.view==='hide'){panel.hidden=true;break}
        const script=this.film.scenes.flatMap(scene=>scene.actions).find(a=>a.op==='taskBoard')!
        this.taskPlan??=new TaskPlan(script,a.view==='work'?'work':'done')
        drawPlan(panel,this.taskPlan,a.view)
        break
      }
      case 'planNote':case 'planStatus':{
        const panel=el('festivalPlan'),plan=this.taskPlan!
        const view=panel.dataset.view==='work'?'work':'review'
        const change=()=>{
          if(a.op==='planNote')plan.note(a.id,a.text)
          else plan.status(a.id,a.status)
        }
        if(panel.hidden)change()
        else await planChange(panel,plan,view,a.id,change,animate,a.ms)
        break
      }
      case 'breath':{
        const circle=s.add.graphics().setPosition(a.x,a.y).setDepth(1100)
        const word=s.add.text(a.x,a.y,'Вдох',{fontFamily:'monospace',fontSize:31,color:'#fff3ce',stroke:'#27384b',strokeThickness:4})
          .setOrigin(.5).setScale(.25).setDepth(1101)
        this.prompt('Можно просто побыть здесь.')
        this.button('Продолжить ›')
        await animate(a.ms,t=>{
          const phase=(t*2)%1
          const radius=12+8*Math.sin(phase*Math.PI)
          circle.clear().fillStyle(0xffdf8d,.13).fillCircle(0,0,radius-1)
            .lineStyle(1,0xffe6aa,.72).strokeCircle(0,0,radius)
          word.setText(phase<.5?'Вдох':'Выдох')
        })
        circle.destroy()
        word.destroy()
        this.clearLine()
        break
      }
      case 'board':{
        const key=id+'_'+a.clip
        const frames=this.film.textures[key]
        const image=(name:string)=>s.textures.get(name).getSourceImage() as HTMLImageElement|HTMLCanvasElement
        await playBoard(el('boardPlay'),a,{
          terrain:image('art-'+a.image),die:image(a.die),box:image(a.box),throwing:image(key),
          frameWidth:frames.w,frameHeight:frames.h,frames:frames.frames
        },animate,()=>this.director?.skip(),file=>{this.mixer.play('effect',file)},frame=>{
          if(actor.sprite.texture.key!==key)actor.sprite.setTexture(key).setOrigin(.5,.82)
          actor.sprite.setFrame(frame)
        })
        break
      }
      case 'weather':{
        const storm=el('stormfall')
        const from=Number(storm.style.opacity)
        const to=a.intensity/100
        storm.classList.toggle('active',from>0||to>0)
        await animate(a.ms,t=>{storm.style.opacity=String(lerp(from,to,ease(t)))})
        storm.classList.toggle('active',to>0)
        break
      }
      case 'steam':{
        this.steam??={sources:[],graphics:s.add.graphics().setDepth(1100),time:0}
        this.steam.sources.push({x:a.x,y:a.y})
        break
      }
      case 'lantern':{
        const light=s.add.graphics().setPosition(a.x,a.y).setDepth(2)
        for(const portion of [1,.75,.52,.33,.18])light.fillStyle(0xffbd66,.055).fillCircle(0,0,a.radius*portion)
        light.fillStyle(0x693c39).fillRect(-1,-6,2,3).fillRect(-3,-3,6,6)
        light.fillStyle(0xeb9c44).fillRect(-2,-2,4,4).fillStyle(0xffefb4).fillRect(-1,-2,2,3)
        await animate(a.ms,t=>light.setAlpha(ease(t)))
        break
      }
      case 'label':{
        const label=s.add.text(a.x,a.y,a.text,{
          fontFamily:'monospace',fontSize:a.size*4,color:a.color??'#fff5cc',align:'center',stroke:'#182c42',strokeThickness:4
        }).setOrigin(.5).setScale(.25).setDepth(a.foreground?1100:2)
        if(a.ms){
          await animate(a.ms)
          label.destroy()
        }
        break
      }
      case 'notice':{
        const note=el('movieNotice')
        note.textContent=a.text
        note.hidden=false
        await animate(a.ms,t=>{note.style.opacity=String(Math.min(1,t*8,(1-t)*8))})
        note.hidden=true
        break
      }
      case 'cutaway':{
        const image=el('cutaway')
        image.style.backgroundImage='url("'+localFile('./media/'+a.name+'.png')+'")'
        image.hidden=false
        await animate(a.ms,t=>{image.style.opacity=String(ease(Math.min(1,t*5,(1-t)*5)))})
        image.hidden=true
        break
      }
      case 'vehicle':{
        this.transit=new Transit(s,a)
        el('screen').dataset.vehicle=a.powered?'power':'off'
        break
      }
      case 'vehicleState':{
        await this.transit!.state(a,animate)
        el('screen').dataset.vehicle=a.state
        break
      }
      case 'depart':{
        await this.transit!.depart(a.distance,a.ms,animate)
        el('screen').dataset.vehicle='gone'
        break
      }
      case 'modules':await this.modules(a,animate);break
      case 'companion':{
        const {key,frames}=a.source==='walk'?this.walkArt(a.name):a.source==='item'?
          {key:a.name,frames:this.film.textures[a.name].frames}:{key:'art-'+a.name,frames:1}
        const sprite=s.add.sprite(a.x,a.y,key).setOrigin(.5,frames===16?30/32:.96)
        sprite.setScale(a.height/sprite.height)
        const shadow=s.add.ellipse(a.x,a.y,a.height*.52,4,0x243766,.4)
        const leader=a.follow?this.actors.get(this.person(a.follow)):undefined
        const extra={frames,height:a.height,leader:leader?.id,dx:a.x-(leader?.body.x??0),dy:a.y-(leader?.body.y??0)}
        const p={id,body:new Walker(a),sprite,shadow,extra}
        p.body.row=a.dir??leader?.body.row??0
        this.actors.set(id,p)
        this.pose(p)
        break
      }
      case 'react':{
        const draw=reaction(s,actor.body,actor.extra?.height??32,a.kind,a.target)
        await animate(a.ms,t=>{
          const bounce=a.kind==='joy'||a.kind==='music'?Math.abs(Math.sin(t*4*Math.PI))* (a.kind==='music'?3:6):0
          actor.sprite.setY(actor.body.y-Math.round(bounce))
          draw(t)
        })
        break
      }
      case 'show':{
        this.remove(id)
        const body=new Walker(a)
        body.row=a.dir
        const height=id===this.film.hero?this.film.heroHeight??32:32
        const sprite=s.add.sprite(a.x,a.y,id+'_walk').setScale(height/128).setOrigin(.5,30/32)
        const shadow=s.add.ellipse(a.x,a.y,17*height/32,5*height/32,0x243766,.4)
        const p={id,body,sprite,shadow}
        this.actors.set(id,p)
        if(this.continueSpark&&id===this.film.hero&&!this.carried)this.carried=this.glow(a.x+16,a.y-49,true)
        this.pose(p,a.base?'base':undefined)
        break
      }
      case 'hide':this.remove(id);break
      case 'prop':{
        const old=this.props.get(a.id)
        const depth=a.depth??(a.foreground?1100:1)
        const image=s.add.image(a.x,a.y,'art-'+a.name).setDepth(depth).setAlpha(a.opacity??1).setAngle(a.angle??0)
        if(a.height!==undefined)image.setScale(a.height/image.height)
        this.props.set(a.id,image)
        if(a.ms&&old){
          const {width,height}=image
          await animate(a.ms,t=>{
            const rows=Math.floor(height*ease(t))
            image.setCrop(0,height-rows,width,rows)
            if(actor){
              const reach=Math.sin(t*Math.PI*3)**2
              actor.sprite.setPosition(actor.body.x,actor.body.y-3*reach).setAngle(-8*reach)
            }
          })
          if(actor){actor.sprite.setAngle(0);this.pose(actor)}
          image.setCrop()
        }
        old?.destroy()
        el('screen').dataset.prop=a.name
        break
      }
      case 'opacity':{
        const prop=this.props.get(a.id)!
        const initial=prop.alpha
        await animate(a.ms,t=>{prop.setAlpha(lerp(initial,a.to,ease(t)))})
        break
      }
      case 'rotate':{
        const prop=this.props.get(a.id)!
        const initial=prop.angle
        await animate(a.ms,t=>{prop.setAngle(initial+a.by*ease(t))})
        break
      }
      case 'passerby':{
        const {key,frames}=this.walkArt(a.name)
        const walker=s.add.sprite(a.from.x,a.from.y,key).setDisplaySize(24,32).setOrigin(.5,30/32)
        const heart=s.add.graphics().setDepth(1090).fillStyle(0xff5d59)
        const pattern=['0110110','1111111','1111111','0111110','0011100','0001000']
        pattern.forEach((line,y)=>{
          for(let x=0;x<7;x++)if(line[x]==='1')heart.fillRect(x-3,y,1,1)
        })
        await animate(a.ms,t=>{
          const paused=t>=.48&&t<=.71
          const [start,end,k]=t<.48?[a.from,a.stop,t/.48]:[a.stop,a.to,Math.max(0,(t-.71)/.29)]
          const x=lerp(start.x,end.x,k),y=lerp(start.y,end.y,k)
          const nod=Math.sin(Math.PI*(t-.48)/.23)
          const hero=this.actors.get(this.film.hero)?.body
          const row=paused?(hero?facing(hero.x-x,hero.y-y):0):facing(end.x-start.x,end.y-start.y)
          const step=paused?1:Math.floor(t*a.ms*.008)%4
          walker.setPosition(x,y).setDepth(y).setAlpha(Math.min(1,t*20,(1-t)*20))
            .setFrame(frames===16?4*row+step:step).setDisplaySize(24,paused?32-4*nod:32)
          heart.setVisible(paused).setPosition(x,y-34-8*nod).setScale(1.3+nod*.4)
        })
        heart.destroy()
        walker.destroy()
        break
      }
      case 'face':actor.body.row=a.dir;this.pose(actor);break
      case 'move':{
        if(actor.extra)actor.extra.leader=undefined
        const body=actor.body,{x,y}=body,dx=a.x-x,dy=a.y-y
        body.row=facing(dx,dy,body.row)
        await animate(a.ms,t=>{
          body.moving=t<1
          body.phase=t*a.ms*.008
          body.x=lerp(x,a.x,t)
          body.y=lerp(y,a.y,t)
          this.pose(actor,a.clip)
        })
        break
      }
      case 'animate':{
        const key=id+'_'+a.name
        const sprite=actor.sprite.setTexture(key).setOrigin(.5,.82)
        const fps=a.fps??8
        await animate(a.ms,t=>sprite.setFrame(Math.floor(t*a.ms*fps/1000)%this.film.textures[key].frames))
        if(!a.hold)this.pose(actor)
        break
      }
      case 'camera':{
        const viewport=s.cameras.main
        const from={x:viewport.midPoint.x,y:viewport.midPoint.y}
        const zoom=this.zoom
        await animate(a.ms,t=>{
          const progress=ease(t)
          this.zoom=lerp(zoom,(a.zoom??zoom*100)/100,progress)
          const target=t===1?a:cameraPan(viewport,this.mapSize,from,a,this.zoom,progress)
          this.center(target.x,target.y)
        })
        break
      }
      case 'fade':{
        const curtain=el('curtain'),from=Number(curtain.style.opacity)
        await animate(a.ms,t=>{curtain.style.opacity=String(lerp(from,a.to,t))})
        break
      }
      case 'say':case 'caption':case 'greet':{
        const final=a.op==='greet'
        if(!this.film.textMode)this.mixer.play('speech',a.voice)
        if(final){
          el('greetingWave').hidden=a.mark!=='wave'
          const badge=el('greetingBadge')
          badge.hidden=!a.badge
          badge.classList.toggle('steaming',a.mark==='steam')
          if(a.badge)badge.querySelector('img')!.src=localFile('./generated/'+a.badge+'.png')
          el('message').dataset.text=a.text
          el('closing').textContent=a.closing??''
          el('closing').hidden=!a.closing
          el('signature').textContent=a.signature??'Никита Стась'
          el('end').scrollTop=0
          el('end').hidden=false
          el('again').hidden=!!this.film.closing
          el('continueStory').hidden=!this.film.closing
          el('greetingPage').hidden=!this.film.closing
          if(this.film.closing){
            await this.pages(a.text,animate,el('continueStory') as HTMLButtonElement,(part,index,total)=>{
              el('message').textContent=part
              el('greetingPage').textContent=total>1?(index+1)+' / '+total:''
            },{label:'К общей фотографии'})
            el('end').hidden=true
            this.mixer.stop('speech')
          }else el('message').textContent=a.text
          break
        }
        el('subtitles').classList.add('reading')
        const next=this.button(continueLabel)
        await this.pages(a.text,animate,next,part=>{
          if(a.bubble){
            this.bubble=actor
            el('bubble').textContent=part
            el('bubble').hidden=false
            this.prompt('')
          }else this.prompt(part,a.speaker??this.film.names[id])
        })
        this.mixer.stop('speech')
        this.clearLine()
        break
      }
      case 'music':this.mixer.play('music',a.file);break
      case 'sound':this.mixer.play('effect',a.file);break
      case 'silence':this.mixer.stop('music');break
      case 'choice':{
        this.pressed=undefined
        this.prompt(a.text)
        if(a.signalStrength!==undefined){
          const progress=el('progress')
          progress.textContent='Сигнал '+'▰'.repeat(a.signalStrength)+'▱'.repeat(4-a.signalStrength)
          progress.hidden=false
        }
        a.options.forEach((o,i)=>this.button(o.label,i))
        this.button('Пропустить')
        await animate(Infinity)
        this.clearUI()
        return this.pressed
      }
      case 'order':await this.order(a,animate);break
      case 'item':{
        this.items.get(a.name)?.node.remove()
        const node=document.createElement('button')
        node.className='object'
        node.setAttribute('aria-label','Взять предмет')
        node.style.backgroundImage='url("'+localFile('./generated/'+a.name+'.png')+'")'
        node.disabled=true
        el('items').append(node)
        this.items.set(a.name,{...a,node})
        break
      }
      case 'gather':await this.gather(a,actor,animate,run);break
      case 'control':case 'collect':{
        this.controlled=actor
        this.area=a.area
        this.prompt(a.text)
        el('pad').hidden=false
        if(a.op==='collect'){
          const item=this.items.get(a.name!)!
          this.target=item
          item.node.disabled=false
          item.node.onclick=()=>this.director?.skip()
        }else if(a.goal){
          this.target=a.goal
          el('subtitles').classList.add('compact')
        }else this.button('Готово')
        this.button('Пропустить')
        await animate(Infinity)
        if(a.op==='collect'){
          this.items.get(a.name!)?.node.remove()
          this.items.delete(a.name!)
        }
        actor.body.moving=false
        this.pose(actor)
        this.clearUI()
        break
      }
      case 'effect':{
        if(a.to){
          const to=a.to
          const particle=this.glow(a.x,a.y,true)
          await animate(a.ms,t=>{
            const progress=ease(t)
            particle.setPosition(lerp(a.x,to.x,progress),lerp(a.y,to.y,progress)-16*Math.sin(Math.PI*t))
              .setScale(.48).setAlpha(Math.min(1,t*8,(1-t)*7))
          })
          particle.destroy()
          break
        }
        const g=s.add.graphics().setDepth(1120)
        const color=a.color?Number.parseInt(a.color.slice(1),16):0xfff6b6
        await animate(a.ms,t=>{
          g.clear().fillStyle(color,1-t)
          for(let i=0;i<16;i++){
            const angle=i*Math.PI/8,r=4+ease(t)*(i%2?18:25)
            g.fillRect(Math.round(a.x+r*Math.cos(angle)),Math.round(a.y+r*Math.sin(angle)),2,2)
          }
        })
        g.destroy()
        break
      }
      case 'sendSpark':{
        const star=this.carried!
        const {x,y}=star
        await animate(a.ms,t=>{
          star.setPosition(lerp(x,a.to.x,ease(t)),lerp(y,a.to.y,ease(t))-Math.sin(t*Math.PI)*22)
          star.setScale(1-.8*t)
        })
        star.destroy()
        this.carried=undefined
        break
      }
      case 'spark':case 'light':{
        const {x,y}=actor.body,flight=a.op==='light'
        const starFlight=this.film.lamp===0
        const bulb=this.bulbs[this.film.lamp-1]
        const dest=flight?(starFlight?{x:treeStar.x,y:treeStar.y}:{x:bulb.x,y:bulb.y}):a.to??{x:x+16,y:y-49}
        const star=this.carried??this.glow(a.from?.x??x+9,a.from?.y??y-20,true)
        const start={x:star.x,y:star.y}
        this.carried=undefined
        await animate(a.ms,t=>{
          const k=ease(t)
          star.setPosition(lerp(start.x,dest.x,k),lerp(start.y,dest.y,k)-Math.sin(Math.PI*t)*16)
          star.setScale((.8+.22*Math.sin(13*t))*(a.to?1-.6*t:1))
        })
        if(flight){
          if(starFlight){
            this.starLit=true
            this.bulbs.forEach(item=>item.setVisible(true))
            this.crown??=s.add.graphics().setDepth(1101)
            this.crown.setVisible(true)
            this.festiveTime=0
            this.drawFestiveTree()
          }else{
            bulb.setVisible(true)
            this.crown?.setVisible(true)
          }
          star.destroy()
          this.lights=14
          el('screen').dataset.lights='14'
        }else if(!a.to)this.carried=star
        break
      }
    }
  }
}
