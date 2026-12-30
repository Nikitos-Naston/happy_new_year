import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setImmediate as flush} from 'node:timers/promises'
import config from '../vite.config.ts'
import {catalog,compile,publicFiles} from '../tools/catalog.mjs'
import {Director} from '../src/story/director.ts'

const json=path=>JSON.parse(readFileSync(path,'utf8'))
const rows=catalog()
const row=rows.find(entry=>entry.id==='story-07')

test('misty-pine loads both clock locations and the shared seventh lamp',()=>{
  let middleware
  config.plugins[0].configureServer({middlewares:{use:handler=>middleware=handler}})
  let film
  middleware({url:'/films/misty-pine.json'},{setHeader(){},end(data){film=JSON.parse(data)}},assert.fail)
  assert.equal(film.title,'За минуту до полуночи')
  assert.equal(film.hero,'07_khisamov')
  assert.equal(film.lamp,7)
  assert.equal(film.locations.city.snow,true)
  assert.equal(film.locations.clock_workshop.snow,false)
  assert.deepEqual(film.scenes.at(-2),rows[0].film.scenes.at(-2))
  assert.ok(row.resources.includes('generated/07_khisamov_walk.png'))
  assert.ok(row.resources.includes('generated/book.png'))
  const release=publicFiles(rows)
  for(const name of ['clock_tower','clock_tower_lights','clock_workshop','clock_gear','clock_hand']){
    assert.ok(row.resources.includes('media/'+name+'.png'))
    assert.equal(release.has('media/'+name+'.png'),row.status==='ready')
  }
  assert.equal(release.has('films/misty-pine.json'),row.status==='ready')
})

test('a change of location clears outgoing actors and props',()=>{
  const env={
    cast:json('src/cast.json'),
    common:json('stories/common.json'),
    locations:json('stories/locations.json'),
    sheets:json('public/generated/report.json')
  }
  for(const invalid of [
    {op:'rotate',id:'hour',by:6,ms:200},
    {op:'react',actor:'neighbor',kind:'thinking',ms:200}
  ]){
    const doc=json('stories/story-07.json')
    const scene=doc.scenes.find(s=>s.id==='adventure')
    const index=scene.actions.findIndex(a=>a.op==='location'&&a.name==='clock_workshop')
    scene.actions.splice(index+1,0,invalid)
    assert.throws(()=>compile(doc,row,env),/Сначала разместите|Неизвестный персонаж/)
  }
})

test('manual repair, retry and skip all run the gears before midnight and the spark',async()=>{
  for(const mode of ['manual','skip','partial']){
    const choices=mode==='manual'?[0,1,1,0]:mode==='partial'?[1,undefined]:[]
    const events=[]
    const director=new Director(row.film,{
      reset(){},scene(id){events.push({op:'scene',id})},voiceDuration:()=>0,
      async act(action){events.push(action);if(action.op==='choice')return choices.shift()}
    })
    const run=director.start('deed')
    for(let i=0;i<800&&events.at(-1)?.op!=='greet';i++){
      director.tick(100)
      await flush()
    }
    await run
    const installation=events.filter(a=>a.op==='opacity'&&a.to===1).map(a=>a.id)
    assert.deepEqual(installation,['drive','transfer','dial','tower_lights'])
    const rotation=events.filter(a=>a.op==='rotate')
    assert.deepEqual(rotation.map(a=>[a.id,Math.sign(a.by)]),
      [['drive',1],['transfer',-1],['dial',1],['minute',1],['hour',1]])
    for(const hand of rotation.slice(-2)){
      const {angle}=events.find(a=>a.op==='prop'&&a.id===hand.id)
      assert.equal(angle+hand.by,0)
    }
    const lit=events.findIndex(a=>a.op==='opacity'&&a.id==='tower_lights'&&a.to===1)
    const lastHand=events.findIndex(a=>a===rotation.at(-1))
    const fireworks=events.findIndex((a,index)=>index>lit&&a.op==='effect'&&a.color)
    const spark=events.findIndex(a=>a.op==='spark')
    const flight=events.findIndex(a=>a.op==='sendSpark')
    const bulb=events.findIndex(a=>a.op==='light')
    assert.ok(lastHand<lit&&lit<fireworks&&fireworks<spark&&spark<flight&&flight<bulb)
    assert.equal(events.at(-1).closing,'С Новым 2027 годом, Сергей!')
    assert.equal(events.filter(a=>a.op==='choice').length,mode==='manual'?4:mode==='partial'?2:1)
  }
})
