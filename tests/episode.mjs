import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setImmediate as flush} from 'node:timers/promises'
import {PNG} from 'pngjs'
import {catalog,compile,publicFiles} from '../tools/catalog.mjs'
import {Director} from '../src/story/director.ts'
import {Walker} from '../src/model.ts'
import {lineTime} from '../src/story/reading.ts'
import config from '../vite.config.ts'

const json=file=>JSON.parse(readFileSync(file,'utf8'))
const env={cast:json('src/cast.json'),common:json('stories/common.json'),locations:json('stories/locations.json'),sheets:json('public/generated/report.json')}
const rows=catalog()
const row=rows.find(r=>r.id==='story-01')
const story=()=>json('stories/story-01.json')
function actions(list){return list.flatMap(a=>[a,...actions(a.actions??[])])}

test('local Vite route selects the authored film, production honors the registry',()=>{
  let handler
  config.plugins[0].configureServer({middlewares:{use:cb=>handler=cb}})
  function fetchFilm(key){
    const res={setHeader(){},end(data){this.body=JSON.parse(data)}}
    handler({url:'/films/'+key+'.json'},res,assert.fail)
    return res.body
  }
  const film=fetchFilm('amber-post')
  assert.equal(film.title,'Дорога к звёздам')
  assert.equal(film.hero,'01_khvostov')
  assert.equal(film.lamp,1)
  assert.deepEqual(film.scenes.slice(0,4),rows[0].film.scenes.slice(0,4))
  assert.deepEqual(film.scenes.at(-2),rows[0].film.scenes.at(-2))
  assert.equal(fetchFilm('01_khvostov'),null)
  assert.equal(fetchFilm('missing'),null)
  for(const other of rows.filter(r=>r.placeholder))assert.equal(fetchFilm(other.publicId),null)
  assert.equal(publicFiles(rows).has('films/amber-post.json'),row.status==='ready')
  const bundle=publicFiles([{...row,status:'ready'}])
  for(const name of ['mountain_trail','bridge_broken','bridge_repaired','wood_plank','mountain_overlook'])
    assert.ok(bundle.has('media/'+name+'.png'))
  assert.ok(bundle.has('generated/npc_wanderer.png'))
  assert.ok(!bundle.has('generated/book.png'))
})
test('voice order, optional subtitles and complete greeting',()=>{
  const speech=story().scenes.flatMap(s=>actions(s.actions)).filter(a=>a.voice)
  assert.deepEqual(speech.map(a=>a.voice),['01_arrival','02_adventure','03_obstacle','04_deed','05_result','06_view','07_greeting'].map(file=>'personal/01_khvostov/'+file+'.m4a'))
  assert.ok(speech[2].text.endsWith('=)'))
  const compiled=row.film.scenes.filter(s=>story().scenes.some(p=>p.id===s.id)).flatMap(s=>actions(s.actions)).filter(a=>a.text&&['say','greet'].includes(a.op))
  assert.deepEqual(compiled.map(a=>a.text),speech.map(a=>a.text))
  assert.equal(compiled[6].closing,'С Новым 2027 годом, Саша! =)')
  assert.equal(compiled[6].signature,'Твой коллега, Никита.')
})
test('bridge sprites share the same anchor, with real alpha gap over water',()=>{
  const [broken,fixed]=['broken','repaired'].map(s=>PNG.sync.read(readFileSync('public/media/bridge_'+s+'.png')))
  assert.deepEqual([broken.width,broken.height],[fixed.width,fixed.height])
  const center=(Math.floor(broken.height/2)*broken.width+Math.floor(broken.width/2))*4+3
  assert.equal(broken.data[center],0)
  assert.equal(fixed.data[center],255)
  const props=actions(story().scenes[2].actions).filter(a=>a.op==='prop')
  assert.deepEqual(props.map(a=>[a.id,a.x,a.y]),[['bridge',480,178],['bridge',480,178]])
})
test('rejects unreachable pickups, duplicate points, missing art, misplaced spark and misaligned repair',()=>{
  for(const change of [
    (s,g)=>g.points[0].x=0,(s,g)=>g.points[0]=g.points[1],(s,g)=>g.name='nonexistent',
    (s,g)=>g.points=[],(s,g)=>s.actions.splice(3,0,{op:'spark',actor:'hero',ms:200}),
    s=>actions(s.actions).find(a=>a.name==='bridge_repaired').y++,
    s=>actions(s.actions).find(a=>a.op==='passerby').stop.x=9999
  ]){
    const doc=story(),s=doc.scenes[2]
    change(s,s.actions.find(a=>a.op==='gather'))
    assert.throws(()=>compile(doc,row,env))
  }
})
test('audio scales an entire movement track and camera track without mutating fallback timings',async()=>{
  const group=story().scenes[1].actions.find(a=>a.sync==='voice')
  const initial=structuredClone(group)
  const film={scenes:[{id:'intro',next:null,actions:[group]}]}
  const events=[]
  const director=new Director(film,{reset(){},scene(){},voiceDuration:()=>9200,async act(a){events.push(a)}})
  await director.start()
  for(const type of ['camera','move'])assert.equal(Math.round(events.filter(a=>a.op===type).reduce((n,a)=>n+a.ms,0)),9200)
  assert.deepEqual(group,initial)
})
test('walking to the bridge releases control before the approach camera and text-only cue',async()=>{
  const adventure=row.film.scenes.find(s=>s.id==='adventure')
  const index=adventure.actions.findIndex(a=>a.op==='control')
  const approach=actions(adventure.actions.slice(0,index)).findLast(a=>a.op==='move')
  const {goal}=adventure.actions[index]
  const hero=new Walker(approach)
  const events=[]
  const stage={
    reset(){},scene(){},voiceDuration:()=>0,
    async act(a,animate){
      events.push(a)
      if(a.op==='control')await animate(Infinity)
      else if(a.op==='say')await animate(lineTime(a.text))
      else if(a.ms)await animate(a.ms)
    }
  }
  const director=new Director({...row.film,textMode:true,scenes:[{
    ...adventure,actions:adventure.actions.slice(index),next:null
  }]},stage)
  const done=director.start('adventure')
  const atGoal=()=>Math.hypot(hero.x-goal.x,hero.y-goal.y)<22
  hero.tick(.016,3,[])
  assert.equal(atGoal(),false)
  director.tick(16)
  await flush()
  assert.deepEqual(events.map(a=>a.op),['control'])
  for(let i=0;i<120&&!atGoal();i++)hero.tick(.016,3,[])
  assert.ok(atGoal())
  director.skip()
  for(let i=0;i<200;i++){
    director.tick(100)
    await flush()
  }
  await done
  assert.deepEqual(events.slice(0,5).map(a=>a.op),['control','move','camera','face','say'])
  assert.match(events[4].text,/^Но на пути оказался/)
  const camera=events.slice(5).filter(a=>a.op==='camera')
  assert.ok(camera.length>1)
  // The narration track includes a pause, so it bounds the time spent panning.
  assert.ok(camera.reduce((sum,a)=>sum+a.ms,0)<lineTime(events[4].text))
})
test('full episode waits at both interactions, completes after skip, and resets mid-gather',async()=>{
  const events=[]
  const stage={
    reset(){events.length=0},scene(id){events.push(id)},voiceDuration(){return 0},
    async act(a,animate){
      events.push(a.name??a.op)
      if(['control','gather'].includes(a.op))await animate(Infinity)
      else if(a.ms)await animate(a.ms)
    }
  }
  const director=new Director(row.film,stage)
  director.speed=8
  const old=director.start('deed')
  async function until(name){
    for(let i=0;i<500&&!events.includes(name);i++){director.tick(100);await flush()}
    assert.ok(events.includes(name),name)
  }
  await until('wood_plank')
  const done=director.start()
  await old
  for(const key of ['control','wood_plank']){
    await until(key)
    const n=events.length
    for(let i=0;i<30;i++)director.tick(100)
    await flush()
    assert.equal(events.length,n)
    director.skip()
  }
  await until('greet')
  await done
  let i=-1
  for(const key of ['intro','title','arrival','adventure','control','deed','wood_plank','bridge_repaired','wanderer','spark','mountain_overlook','spark','finale','light','greeting','greet']){
    i=events.indexOf(key,i+1)
    assert.ok(i>=0,key)
  }
})
