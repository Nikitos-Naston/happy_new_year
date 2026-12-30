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
const row=rows.find(r=>r.publicId==='silver-moon')
const story=()=>json('stories/story-02.json')
const flatten=actions=>actions.flatMap(a=>[a,...flatten(a.actions??[])])
const tracks=doc=>doc.scenes.flatMap(s=>flatten(s.actions))
const modules=doc=>tracks(doc).find(a=>a.op==='modules')

test('silver-moon resolves only the second hero and preserves shared scenes',()=>{
  let handler
  config.plugins[0].configureServer({middlewares:{use:cb=>handler=cb}})
  let film
  handler({url:'/films/silver-moon.json'},{setHeader(){},end(data){film=JSON.parse(data)}},assert.fail)
  assert.equal(film.title,'Последний электробус')
  assert.equal(film.hero,'02_snurinitsyn')
  assert.equal(film.lamp,2)
  assert.equal(env.cast.length,15)
  assert.deepEqual(film.scenes.slice(0,4),rows[0].film.scenes.slice(0,4))
  assert.deepEqual(film.scenes.at(-2),rows[0].film.scenes.at(-2))
  assert.equal(publicFiles(rows).has('films/silver-moon.json'),row.status==='ready')
  const bundle=publicFiles([{...row,status:'ready'}])
  for(const name of ['02_snurinitsyn_robot','02_snurinitsyn_walk','02_snurinitsyn_repair','npc_wanderer'])
    assert.ok(bundle.has('generated/'+name+'.png'))
  for(const name of ['electric_bus','bus_stop'])assert.ok(bundle.has('media/'+name+'.png'))
  assert.ok(!bundle.has('media/mountain_trail.png'))
})
test('actual still, repair and walk grids and companion choreography',()=>{
  const sizes=env.sheets.filter(s=>s.key.startsWith('02_snurinitsyn_')).map(s=>[s.clip,s.w,s.h,s.frames.length])
  assert.deepEqual(sizes,[['base',1086,1448,1],['repair',1056,1056,6],['walk',288,384,16],['item',1024,1536,1]])
  const list=tracks(story())
  assert.equal(list.filter(a=>a.op==='companion'&&a.name==='02_snurinitsyn_robot').length,5)
  assert.ok(list.some(a=>a.follow==='hero'))
  assert.ok(list.some(a=>a.op==='move'&&a.actor==='frog'))
  for(const kind of ['scan','thinking','joy','thanks'])assert.ok(list.some(a=>a.kind===kind))
  assert.equal(list.filter(a=>a.op==='hide').length,3)
  assert.equal(list.filter(a=>a.name==='repair').length,2)
  assert.deepEqual(modules(story()).labels,['Модуль управления','Модуль связи','Модуль движения'])
})
test('validation catches missing helpers, duplicate modules, early power, open doors and absent transport',()=>{
  for(const edit of [
    d=>modules(d).points.pop(),
    d=>modules(d).labels[1]=modules(d).labels[0],
    d=>modules(d).actor='hero',
    d=>d.scenes[0].actions.find(a=>a.actor==='frog').name='unknown',
    d=>d.scenes[1].actions.find(a=>a.actor==='frog').follow='noone',
    d=>d.scenes[2].actions.find(a=>a.op==='vehicle').powered=true,
    d=>d.scenes[3].actions.splice(1,1),
    d=>d.scenes[3].actions.find(a=>a.state==='close').state='open',
    d=>tracks(d).find(a=>a.kind==='scan').target=undefined
  ]){
    const doc=story()
    edit(doc)
    assert.throws(()=>compile(doc,row,env))
  }
})
test('all eight local speech clips are optional, timing follows their own decoded durations',async t=>{
  const names=['arrival','problem','diagnostics','repair','amen','result','spark','greeting']
  const paths=names.map((name,i)=>'personal/02_snurinitsyn/0'+(i+1)+'_'+name+'.m4a')
  const stat=fs.statSync
  let audio=false
  t.mock.method(fs,'statSync',(file,opts)=>paths.some(p=>file==='public/media/'+p)
    ?audio?{isFile:()=>true,size:120}:undefined:stat(file,opts))
  const silent=compile(story(),row,env)
  for(const p of paths)assert.ok(silent.warnings.some(w=>w.includes(p)))
  audio=true
  const {film}=compile(story(),row,env)
  const speech=doc=>tracks(doc).filter(a=>['say','greet'].includes(a.op))
  assert.deepEqual(speech(film).filter(a=>a.voice?.startsWith('personal/')).map(a=>a.voice),paths)
  assert.deepEqual(speech(silent.film).map(a=>a.text),speech(film).map(a=>a.text))
  const events=[]
  const director=new Director(film,{
    reset(){},scene(){},voiceDuration:p=>7000+paths.indexOf(p)*100,
    async act(a){events.push(a)}
  })
  const run=director.start('adventure')
  for(let i=0;i<80;i++){await flush();director.skip()}
  await run
  assert.equal(events.find(a=>a.op==='depart').ms,7500)
  assert.equal(events.find(a=>a.bubble).text,'Аминь!')
  assert.equal(events.at(-1).closing,'С Новым 2027 годом, Витя!')
  assert.equal(events.at(-1).signature,'Твой коллега, Никита.')
  assert.equal(events.at(-1).text,story().scenes.at(-1).actions.at(-1).text)
})
test('no deadline, restart during diagnostics, then power, boarding, departure, spark, light and greeting',async()=>{
  const events=[]
  const director=new Director(row.film,{
    reset(){events.length=0},scene(){},voiceDuration(){return 0},
    async act(a,animate){
      events.push(a.state??a.kind??a.text??a.op)
      if(a.op==='modules')await animate(Infinity)
    }
  })
  async function until(key){
    for(let i=0;i<200&&!events.includes(key);i++){director.tick(100);await flush()}
    assert.ok(events.includes(key),key)
  }
  const prompt=modules(story()).text
  const first=director.start('deed')
  await until(prompt)
  const second=director.start('deed')
  await first
  await until(prompt)
  for(let i=0;i<300;i++)director.tick(100)
  await flush()
  assert.equal(events.at(-1),prompt)
  director.skip()
  const greeting=story().scenes.at(-1).actions.at(-1).text
  await until(greeting)
  await second
  let i=-1
  for(const key of [prompt,'animate','power','Аминь!','open','thanks','hide','thanks','hide','thanks','hide','close','depart','spark','sendSpark','light',greeting]){
    i=events.indexOf(key,i+1)
    assert.ok(i>=0,key)
  }
})
