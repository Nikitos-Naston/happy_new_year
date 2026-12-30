import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {setImmediate as flush} from 'node:timers/promises'
import config from '../vite.config.ts'
import {catalog,compile,publicFiles} from '../tools/catalog.mjs'
import {Director} from '../src/story/director.ts'

const json=path=>JSON.parse(fs.readFileSync(path,'utf8'))
const env={cast:json('src/cast.json'),common:json('stories/common.json'),locations:json('stories/locations.json'),sheets:json('public/generated/report.json')}
const rows=catalog()
const row=rows.find(r=>r.id==='story-03')
const story=()=>json('stories/story-03.json')
const flatten=actions=>actions.flatMap(a=>[a,...flatten(a.actions??[]),...(a.tasks??[]).flatMap(task=>flatten(task.actions))])

test('local link plays the festival, with shared scenes and the original hero',()=>{
  let middleware
  config.plugins[0].configureServer({middlewares:{use:handler=>middleware=handler}})
  let film
  middleware({url:'/films/cocoa-night.json'},{setHeader(){},end(data){film=JSON.parse(data)}},assert.fail)
  assert.equal(film.title,'Алоха, прод!')
  assert.equal(film.hero,'03_vereshchagin')
  assert.equal(film.heroHeight,36)
  assert.equal(film.lamp,3)
  assert.deepEqual(film.scenes.slice(0,4),rows[0].film.scenes.slice(0,4))
  assert.deepEqual(film.scenes.at(-2),rows[0].film.scenes.at(-2))
  assert.ok(row.resources.includes('generated/03_vereshchagin_walk.png'))
  assert.ok(row.resources.includes('generated/phone.png'))
  assert.ok(row.resources.includes('media/hawaiian_beach.png'))
  assert.ok(row.resources.includes('media/tropical_mocktail_v2.png'))
  assert.equal(film.scenes.find(s=>s.id==='spark').actions.find(a=>a.id==='drink').height,16)
  assert.ok(rows.filter(r=>r.id!==row.id).every(r=>r.film?.heroHeight===undefined))
  assert.equal(publicFiles(rows).has('films/cocoa-night.json'),row.status==='ready')
})
test('voice paths, camera synchronization and optional festival music are supported',async t=>{
  const paths=["arrival","intro","incident","ai","restart","team","release","rest","greeting"].map((name,i)=>'personal/03_vereshchagin/0'+(i+1)+'_'+name+'.m4a')
  const music='personal/03_vereshchagin/festival.m4a'
  const stat=fs.statSync
  let files=[]
  t.mock.method(fs,'statSync',(file,opts)=>{
    const media=[...paths,music].find(path=>'public/media/'+path===file)
    return media?files.includes(media)?{isFile:()=>true,size:128}:undefined:stat(file,opts)
  })
  const silent=compile(story(),row,env)
  for(const path of paths)assert.ok(silent.warnings.some(w=>w.includes(path)))
  assert.ok(silent.warnings.some(w=>w.includes(music)))
  files=[...paths,music]
  const voiced=compile(story(),row,env)
  assert.ok(voiced.resources.includes('media/'+music))
  const actions=result=>flatten(result.film.scenes.flatMap(scene=>scene.actions))
  assert.deepEqual(actions(voiced).filter(a=>paths.includes(a.voice)).map(a=>a.voice),paths)
  const speech=result=>actions(result).filter(a=>['say','caption','greet'].includes(a.op)).map(a=>a.text)
  assert.deepEqual(speech(voiced),speech(silent))
  assert.equal(voiced.film.scenes.at(-1).actions.at(-1).mark,'wave')
  const timing=[]
  const director=new Director(voiced.film,{
    reset(){},scene(){},voiceDuration:()=>8000,
    async act(a){if(a.op==='camera')timing.push(a.ms)}
  })
  const run=director.start('arrival',true)
  for(let i=0;i<200;i++){director.tick(100);await flush()}
  await run
  assert.equal(timing.length,5)
  assert.equal(Math.round(timing[0]+timing[1]),8000)
  assert.equal(Math.round(timing[2]+timing[3]+timing[4]),8000)
})
test('assignment validation catches repeated tasks and missing actor or prop',()=>{
  for(const edit of [
    a=>a.tasks[1].actor=a.tasks[0].actor,
    a=>a.people[1].actor='nobody',
    a=>a.people[1].label=a.people[0].label,
    a=>flatten(a.tasks[0].actions).find(x=>x.op==='opacity').id='missing'
  ]){
    const doc=story()
    edit(doc.scenes.find(s=>s.id==='deed').actions.find(a=>a.op==='assign'))
    assert.throws(()=>compile(doc,row,env))
  }
})
test('wrong assignment gives a retry, success changes scenery, skip runs remaining scenes',async()=>{
  for(const answers of [[0,1,1,0],[undefined],[1,undefined]]){
    const pending=[...answers],events=[]
    const director=new Director(row.film,{
      reset(){},scene(id){events.push({op:'scene',id})},voiceDuration(){return 0},
      async act(a){events.push(a);if(a.op==='choice')return pending.shift()}
    })
    const run=director.start('deed')
    for(let i=0;i<1000&&events.at(-1)?.op!=='greet';i++){
      director.tick(100)
      await flush()
    }
    await run
    assert.deepEqual(events.filter(a=>a.op==='scene').map(a=>a.id),['deed','spark','finale','greeting'])
    const release=events.findIndex(a=>a.text==='Релиз успешно завершён')
    assert.deepEqual(events.slice(0,release).filter(a=>a.op==='opacity').map(a=>[a.id,a.to]),
      [['festival_lights',1],['festival_stage_lights',1],['festival_bunting',1]])
    assert.ok(events.some(a=>a.op==='cutaway'&&a.name==='hawaiian_beach'))
    assert.ok(events.some(a=>a.op==='sendSpark'))
    assert.equal(events.at(-1).closing,'Алоха, Костя! С Новым 2027 годом!')
    assert.equal(events.some(a=>a.op==='choice'&&a.text.includes('Попробуй')),answers.length===4)
  }
})
test('restarting during the assignment reveals only choices from the new playback',async()=>{
  const answers=[]
  const director=new Director(row.film,{
    reset(){answers.length=0},scene(){},voiceDuration(){return 0},
    async act(a,animate){
      if(a.op==='choice'){answers.push(a.text);await animate(Infinity)}
    }
  })
  async function waitForChoice(){
    for(let i=0;i<300&&!answers.length;i++){director.tick(100);await flush()}
    assert.equal(answers.length,1)
  }
  const first=director.start('deed')
  await waitForChoice()
  const second=director.start('deed')
  await first
  await waitForChoice()
  director.stop()
  await second
  assert.deepEqual(answers,[])
})
