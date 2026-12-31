import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {setImmediate as flush} from 'node:timers/promises'
import config from '../vite.config.ts'
import {catalog,compile,publicFiles} from '../tools/catalog.mjs'
import {Director,route} from '../src/story/director.ts'
import {epilogue} from '../src/story/epilogue.ts'
import {landscape} from '../src/art.ts'
import {teamFormation,photoView} from '../src/story/team.ts'
import {paintPostcard,postcardSize,postcardName} from '../src/story/postcard.ts'
import {readingPages,lineTime,nextPageGate} from '../src/story/reading.ts'
import {Mixer,musicPhase,blendLoop} from '../src/story/sound.ts'

const json=path=>JSON.parse(fs.readFileSync(path,'utf8'))
const rows=catalog()
const stories=rows.slice(1)
const personal=stories.filter(row=>!row.author)
const playback=json('stories/playback.json')
const walk=actions=>actions.flatMap(action=>[action,...walk(action.actions??[]),
  ...(action.options??[]).flatMap(option=>walk(option.actions)),
  ...(action.tasks??[]).flatMap(task=>walk(task.actions)),
  ...(Array.isArray(action.points)?action.points.flatMap(point=>walk(point.actions??[])):[])])
const commands=film=>film.scenes.flatMap(scene=>walk(scene.actions))

test('all fourteen local links and prospective Pages files preserve each original personal text',()=>{
  let middleware
  config.plugins[0].configureServer({middlewares:{use:handler=>middleware=handler}})
  const get=path=>{
    let result
    middleware({url:path},{setHeader(){},end(data){result=JSON.parse(data)}},assert.fail)
    return result
  }
  assert.equal(personal.length,14)
  const shared=json('stories/closing.json')
  const published=publicFiles(rows)
  const release=publicFiles(stories.map(row=>({...row,status:'ready'})))
  for(const [index,row] of personal.entries()){
    const key=route('?story='+row.publicId)
    assert.equal(key,row.publicId)
    const live=get('/films/'+key+'.json')
    assert.equal(live.hero,row.hero)
    assert.equal(live.lamp,index+1)
    assert.equal(live.textMode,true)
    assert.deepEqual(live.closing.cast,json('src/cast.json').map(person=>person.id))
    assert.equal(live.closing.message,shared.message)
    assert.equal(live.closing.invitation,shared.invitation)
    const original=json('stories/'+row.id+'.json').scenes.at(-1).actions.at(-1)
    assert.equal(live.scenes.at(-1).actions.at(-1).text,original.text)
    assert.equal(live.scenes.at(-1).actions.at(-1).closing,original.closing)
    assert.ok(commands(live).every(action=>!('voice'in action)))
    assert.ok(row.warnings.every(message=>!message.includes('озвучки')))
    assert.equal(published.has('films/'+key+'.json'),row.status==='ready')
    const built=JSON.parse(release.get('films/'+key+'.json'))
    assert.deepEqual(built,live)
    for(const file of row.resources)assert.ok(release.has(file),file)
    assert.ok(Object.keys(live.textures).every(key=>!Object.hasOwn(live.closing.textures,key)))
    for(const track of Object.values(playback.soundtrack))assert.ok(row.resources.includes('media/'+track.file))
  }
  // The author's draft stays on the local preview link and out of the built site.
  const author=stories.find(row=>row.author)
  assert.equal(get('/films/'+author.publicId+'.json').lamp,0)
  assert.ok(!published.has('films/'+author.publicId+'.json'))
  assert.ok(release.has('films/'+author.publicId+'.json'))
  const excluded=stories[0]
  const partial=publicFiles(stories.map(row=>({...row,status:row===excluded?'draft':'ready'})))
  assert.ok(!partial.has('films/'+excluded.publicId+'.json'))
  assert.ok(!partial.has('media/bridge_broken.png'))
  for(const key of ['lab.html','__studio.json','registry.json','reports/hello-kind-world-2027-preview.png'])
    assert.ok(!release.has(key))
})

test('the text release neither checks nor emits voices, and missing music stays out of the film',t=>{
  const env={cast:json('src/cast.json'),common:json('stories/common.json'),locations:json('stories/locations.json'),
    sheets:json('public/generated/report.json'),playback,closing:true}
  const actual=fs.statSync
  let voiceChecks=0
  t.mock.method(fs,'statSync',(file,opts)=>{
    if(/^public\/media\/music\//.test(file))return undefined
    if(file.startsWith('public/media/shared/')||file=== 'public/media/personal/01_khvostov/01_arrival.m4a')voiceChecks++
    return actual(file,opts)
  })
  const row=stories[0]
  const compiled=compile(json('stories/'+row.id+'.json'),row,env)
  assert.equal(voiceChecks,0)
  assert.deepEqual(compiled.film.soundtrack,{})
  assert.equal(compiled.warnings.filter(w=>w.startsWith('Саундтрек')).length,3)
  assert.ok(commands(compiled.film).some(command=>command.op==='greet'))
})

test('the author film gives all fourteen colleagues their stories and lights the star without taking a lamp',()=>{
  const author=stories.find(row=>row.author)
  assert.ok(author?.film)
  assert.equal(author.film.lamp,0)
  assert.equal(author.film.hero,'00_stas')
  const all=commands(author.film)
  const gather=all.filter(action=>action.op==='gather')
  assert.equal(gather.length,1)
  assert.deepEqual(gather[0].points.map(point=>point.recipient),
    json('src/cast.json').slice(1).map(person=>person.id))
  assert.ok(all.some(action=>action.op==='spark'&&action.actor==='hero'))
  const finale=author.film.scenes.find(scene=>scene.id==='finale')
  assert.deepEqual(finale.actions.filter(action=>action.op==='show').map(action=>action.actor),['hero'])
  assert.ok(all.some(action=>action.op==='light'&&action.actor==='hero'))
  const team=teamFormation(author.film.closing.cast,author.film.hero)
  assert.equal(new Set(team.map(member=>member.id)).size,15)
  assert.ok(team.some(member=>member.id==='00_stas'))
})

test('every story can traverse the production epilogue after its own spark and greeting, then replay',async()=>{
  for(const {film,id} of stories){
    let visits=[],shown=[],restarts=0
    const director=new Director(film,{
      reset(){visits=[];shown=[];restarts++},
      scene(scene){visits.push(scene)},
      voiceDuration:()=>0,
      async act(action,_animate,run){
        shown.push(action)
        if(action.op==='gather'&&!['interview','conversation'].includes(action.mode))
          for(const point of action.points)if(point.actions)await run(point.actions)
        if(action.op==='taskBoard')for(const task of action.tasks)await run(task.actions)
      }
    },epilogue(film.closing))
    async function run(start){
      let finished=false
      const playing=director.start(start).then(()=>{finished=true})
      for(let ticks=0;!finished&&ticks<1000;ticks++){
        director.skip()
        await flush()
      }
      assert.ok(finished,id)
      await playing
    }
    await run('intro')
    assert.equal(visits[0],'intro')
    assert.ok(visits.includes('arrival'))
    assert.deepEqual(visits.slice(-7),['spark','finale','greeting','team','team-photo','closing-letter','postcard'])
    assert.ok(shown.find(action=>action.op==='light'&&action.actor==='hero'))
    assert.ok(shown.some(action=>action.op==='greet'&&action.text===film.scenes.at(-1).actions.at(-1).text))
    assert.equal(shown.filter(action=>action.op==='groupPhoto').length,1)
    assert.ok(shown.some(action=>action.op==='letter'&&action.text===film.closing.message))
    await run('team-photo')
    assert.equal(restarts,2)
    assert.deepEqual(visits,['team-photo','closing-letter','postcard'])
  }
})

test('fragmenting Russian dialogue preserves exact source text and rejects rapid advances',()=>{
  const text=stories.flatMap(({film})=>commands(film)).filter(action=>['say','caption','greet'].includes(action.op))
    .map(action=>action.text)
  text.push(stories[0].film.closing.message)
  for(const line of text){
    const pages=readingPages(line)
    assert.equal(pages.join(''),line)
    assert.ok(pages.every(page=>page.trim().length<=152&&page.trim().length>0))
    assert.ok(lineTime(line)>=1750)
  }
  const time={now:0},advance=nextPageGate(()=>time.now)
  assert.equal(advance(),true)
  time.now=160
  assert.equal(advance(),false)
  time.now=350
  assert.equal(advance(),true)
})

function mockCanvas(t){
  const render=[]
  globalThis.document={createElement(){
    const node={getContext:()=>ctx}
    const ctx=new Proxy({},{
      get(object,name){
        if(name==='createRadialGradient')return ()=>({addColorStop(){}})
        if(name in object)return object[name]
        return (...args)=>render.push([node,name,...args])
      },
      set(object,name,value){object[name]=value;return true}
    })
    return node
  }}
  t.after(()=>delete globalThis.document)
  return render
}

test('all fifteen approved sprites fit the postcard crop and each staged path clears map obstacles',t=>{
  const render=mockCanvas(t)
  const map=landscape(960,640)
  for(const {film} of stories){
    const team=teamFormation(film.closing.cast,film.hero)
    assert.equal(new Set(team.map(member=>member.id)).size,15)
    for(const member of team){
      const {x,y}=member.at
      assert.ok(x-12>=photoView.x&&x+12<photoView.x+photoView.width)
      assert.ok(y-30>=photoView.y&&y+2<photoView.y+photoView.height)
      for(let step=0;step<=20;step++){
        const sx=member.from.x+(x-member.from.x)*step/20,sy=member.from.y+(y-member.from.y)*step/20
        assert.ok(!map.walls.some(b=>sx+5>b.x&&sx-5<b.x+b.w&&sy+2>b.y&&sy-2<b.y+b.h),member.id)
      }
    }
    for(const [i,first] of team.entries())for(const other of team.slice(i+1)){
      assert.ok(Math.abs(first.at.x-other.at.x)>=24||Math.abs(first.at.y-other.at.y)>=32)
    }
  }
  const {film}=stories.at(-1)
  const team=teamFormation(film.closing.cast,film.hero)
  const postcard=paintPostcard(map,team,asset=>({asset}))
  assert.equal(postcard.width,postcardSize.width)
  assert.equal(postcard.height,postcardSize.height)
  assert.equal(postcardName,'hello-kind-world-2027.png')
  const onCard=render.filter(call=>call[0]===postcard)
  assert.deepEqual(onCard.filter(call=>call[1]==='drawImage'&&call[2].asset).map(call=>call[2].asset),
    team.map(member=>member.id+'_base'))
  for(const text of ['С Новым 2027 годом!','Hello, Kind World!','Вместе мы можем сделать мир чуточку добрее'])
    assert.ok(onCard.some(call=>call[1]==='fillText'&&call[2]===text))
})

test('music phase spans scenes and the mixer crossfades, remembers levels and recovers after a blocked gesture',async t=>{
  const volume=new Map(),created=[],requests=[]
  const values=()=>({value:0,setValueAtTime(value){this.value=value},setTargetAtTime(value){this.value=value},
    cancelScheduledValues(){},linearRampToValueAtTime(value){this.value=value}})
  let buffer=()=>({
    duration:90,sampleRate:10,length:900,numberOfChannels:1,
    getChannelData:()=>new Float32Array(900),copyToChannel(){}
  })
  const ctx={
    currentTime:8,state:'suspended',decodeAudioData:async()=>buffer(),createBuffer:()=>buffer(),
    resume:async()=>{if(ctx.blocked)throw Error('gesture');ctx.state='running'},
    createGain:()=>({gain:values(),connect(){},disconnect(){}}),
    createBufferSource(){
      const source={connect(){},disconnect(){},start(){this.started=true},stop(at){this.stopAt=at??0},playbackRate:{}}
      created.push(source)
      return source
    }
  }
  const previous=globalThis.window
  t.after(()=>{globalThis.window=previous})
  let contexts=0
  globalThis.window={AudioContext:class{constructor(){contexts++;return ctx}},
    localStorage:{getItem:key=>volume.get(key),setItem:(key,value)=>volume.set(key,value)}}
  t.mock.method(globalThis,'fetch',async url=>{
    requests.push(url)
    return new Response('test audio')
  })
  const tracks=playback.soundtrack
  assert.equal(musicPhase('intro-tree'),'intro')
  assert.equal(musicPhase('warmup'),'adventure')
  assert.equal(musicPhase('postcard'),'finale')
  const mixer=new Mixer()
  mixer.setScore(tracks.intro,tracks.adventure)
  assert.equal(requests.length,0)
  ctx.blocked=true
  mixer.unlock()
  await flush()
  assert.equal(mixer.needsGesture,true)
  ctx.blocked=false
  mixer.unlock()
  await flush()
  assert.equal(mixer.needsGesture,false)
  assert.equal(contexts,1)
  assert.equal(created.length,1)
  mixer.setScore(tracks.intro,tracks.adventure)
  await flush()
  assert.equal(created.length,1)
  mixer.setScore(tracks.adventure,tracks.finale)
  await flush()
  assert.equal(created.length,2)
  assert.equal(created[0].stopAt,9.8)
  mixer.setScore(tracks.finale)
  await flush()
  assert.equal(created.length,3)
  assert.equal(created[2].loop,false)
  created[2].onended()
  assert.equal(created[3].loop,true)
  mixer.updateLevel({music:.22,effects:.4,muted:true})
  assert.deepEqual(new Mixer().level,{music:.22,effects:.4,muted:true})
  mixer.reset()
  assert.equal(created[3].stopAt,0)
  assert.ok(requests.every(path=>path.startsWith('./media/music/')))
  const data=Float32Array.from([1,1,1,1,0,0,0,0])
  assert.equal(blendLoop({numberOfChannels:1,sampleRate:4,length:8,getChannelData:()=>data},.5),.5)
  assert.equal(data.at(-1),.5)
})
