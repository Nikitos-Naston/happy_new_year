/// <reference types="vite/client" />
import {cover} from './cover.ts'
import {route} from './director.ts'
import {boot,type Theatre} from './stage.ts'
import type {Action,Film} from './types.ts'
import {localFile} from './paths.ts'

const el=(id:string)=>document.getElementById(id)!
cover()
const theatre=boot()
let player:Theatre|undefined
void theatre.then(stage=>{player=stage;syncAudio(stage)})
let current:Film|undefined
let version=0,speed=1
function report(message:string){
  window.dispatchEvent(new CustomEvent('movieerror',{detail:message}))
}
function notice(message:string){
  el('cover').hidden=false
  el('welcome').hidden=false
  el('toolbar').hidden=true
  el('note').textContent=message
  el('begin').hidden=true
}
function watchAudio(film:Film){
  const files=new Set<string>()
  function visit(actions:Action[]){
    for(const a of actions){
      if(!film.textMode&&'voice' in a&&a.voice)files.add(a.voice)
      if(a.op==='music'||a.op==='sound')files.add(a.file)
      if(a.op==='board'||a.op==='court')Object.values(a.sounds).forEach(file=>files.add(file))
      if('actions' in a)visit(a.actions)
      if(a.op==='choice')a.options.forEach(o=>visit(o.actions))
      if(a.op==='assign'||a.op==='taskBoard')a.tasks.forEach(task=>visit(task.actions))
      if(a.op==='gather')a.points.forEach(point=>visit(point.actions??[]))
    }
  }
  film.scenes.forEach(s=>visit(s.actions))
  return files
}
function deadline<T>(task:Promise<T>,limit=10000){
  let timer:ReturnType<typeof setTimeout>
  return Promise.race([task,new Promise<never>((_,reject)=>{
    timer=setTimeout(()=>reject(Error('Истекло время загрузки')),limit)
  })]).finally(()=>clearTimeout(timer))
}
async function pictures(paths:[string,string][],stage:Theatre,film?:Film){
  const images=new Map<string,HTMLImageElement>()
  const pending=paths.filter(([key])=>!stage.hasPicture(key))
  let next=0
  await Promise.all(Array.from({length:Math.min(5,pending.length)},async()=>{
    while(next<pending.length){
      const [key,url]=pending[next++]
      const img=new Image()
      img.src=localFile(url)
      try{await deadline(img.decode())}catch{
        img.removeAttribute('src')
        if(!film||key!=='bg-office')throw Error('Не загружено изображение '+url)
        film.locations.office.kind='placeholder'
        report('Не загружен фон офиса. Включена заглушка.')
        continue
      }
      images.set(key,img)
    }
  }))
  return images
}
const texturePaths=(textures:Film['textures']):[string,string][]=>
  Object.keys(textures).map(key=>[key,'./generated/'+key+'.png'])
function scenePictures(film:Film,stage:Theatre){
  const paths=texturePaths(film.textures)
  for(const name of Object.keys(film.art??{}))paths.push(['art-'+name,'./media/'+name+'.png'])
  for(const [name,loc] of Object.entries(film.locations))
    if(loc.kind==='image')paths.push(['bg-'+name,'./media/'+loc.image+'.png'])
  return pictures(paths,stage,film)
}
async function play(film:Film,from='intro',single=false){
  player?.mixer.unlock()
  const token=++version
  current=film
  const stage=await theatre
  if(token!==version)return
  stage.director?.stop()
  notice('Зажигаем огоньки…')
  try{
    const playback=structuredClone(film)
    const images=await scenePictures(playback,stage)
    if(token!==version)return
    const director=stage.install(playback,images,playback.closing?
      ()=>pictures(texturePaths(playback.closing!.textures),stage):undefined)
    // Decode the already-declared effects without holding the picture on the loader.
    void stage.mixer.load(watchAudio(playback),message=>{if(token===version)report(message)})
    director.speed=speed
    stage.mixer.speed(speed)
    el('cover').hidden=true
    el('welcome').hidden=true
    el('toolbar').hidden=false
    ;(el('audioSettings') as HTMLDetailsElement).open=false
    syncAudio(stage)
    await director.start(from,single)
    if(single&&token===version){
      stage.mixer.reset()
      window.dispatchEvent(new CustomEvent('scenechange',{detail:from+' · конец'}))
    }
  }catch(error){
    if(token!==version)return
    report(String(error))
    notice('Не удалось показать мультфильм. Попробуйте открыть ссылку ещё раз.')
    el('begin').hidden=false
  }
}
function replay(){if(current)void play(current)}
for(const id of ['begin','replay','again','watchAgain'])el(id).onclick=replay
function syncAudio(stage:Theatre){
  const {level,needsGesture}=stage.mixer
  el('sound').textContent=level.muted?'Включить музыку':needsGesture?'Запустить музыку':'Выключить музыку'
  el('sound').setAttribute('aria-pressed',String(!level.muted))
  ;(el('musicLevel') as HTMLInputElement).value=String(Math.round(level.music*100))
  ;(el('effectsLevel') as HTMLInputElement).value=String(Math.round(level.effects*100))
}
el('sound').onclick=()=>{
  if(!player)return
  const mixer=player.mixer
  if(mixer.needsGesture)mixer.unlock()
  else mixer.updateLevel({muted:!mixer.level.muted})
  syncAudio(player)
}
for(const [id,channel] of [['musicLevel','music'],['effectsLevel','effects']] as const){
  el(id).oninput=event=>{
    player?.mixer.updateLevel({[channel]:Number((event.target as HTMLInputElement).value)/100})
  }
}
el('audioSettings').addEventListener('toggle',()=>{if(player)syncAudio(player)})

async function init(){
  if(import.meta.env.DEV&&new URLSearchParams(location.search).get('dev')==='1'){
    notice('Предпросмотр для автора')
    const {studio}=await import('./studio.ts')
    studio({play,replay,skip:async()=>{(await theatre).director?.skip()},speed:async value=>{
      speed=value
      const stage=await theatre
      if(stage.director)stage.director.speed=value
      stage.mixer.speed(value)
    }})
    return
  }
  const key=route(location.search||document.getElementById('sample')?.dataset.route||'')
  if(key){
    try{
      const response=await deadline(fetch(localFile('./films/'+key+'.json')))
      if(response.ok){
        const film:Film=await response.json()
        if(film.publicId===key){
          current=film
          await deadline(theatre)
          notice(key==='demo'?'Демонстрация · '+(film.title??'Зимняя история'):'Новогодняя история для тебя')
          el('begin').hidden=false
          return
        }
      }
    }catch{report('Ошибка загрузки ссылки')}
  }
  notice('Для просмотра открой персональную ссылку из поздравления. Если она не работает, уточни её у отправителя.')
}
void init()
