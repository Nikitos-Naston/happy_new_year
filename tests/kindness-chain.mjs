import {test} from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as flush} from 'node:timers/promises'
import {readFileSync} from 'node:fs'
import config from '../vite.config.ts'
import {catalog,publicFiles} from '../tools/catalog.mjs'
import {Director} from '../src/story/director.ts'

const rows=catalog()
const row=rows.find(row=>row.id==='story-09')
const {film,resources}=row
const walk=actions=>actions.flatMap(action=>[action,...walk(action.actions??[])])

test('the episode resolves by personal route and appears as a full film in the studio',()=>{
  let middleware
  config.plugins[0].configureServer({middlewares:{use:handler=>middleware=handler}})
  function get(url){
    let response
    middleware({url},{setHeader(){},end(data){response=JSON.parse(data)}},assert.fail)
    return response
  }
  const preview=get('/films/blue-scarf.json')
  const studio=get('/__studio.json').find(row=>row.publicId==='blue-scarf')
  assert.equal(preview.title,'Цепочка добра')
  assert.equal(preview.hero,'09_zhurmilov')
  assert.equal(preview.lamp,9)
  assert.deepEqual(preview.scenes.at(-2),rows[0].film.scenes.at(-2))
  assert.equal(studio.status,row.status)
  assert.equal(studio.placeholder,false)
  assert.deepEqual(studio.film,preview)
  const release=publicFiles(rows)
  assert.equal(release.has('films/blue-scarf.json'),row.status==='ready')
  for(const name of ['kind_market_stall','kind_market_cord','kind_market_lights']){
    assert.ok(resources.includes('media/'+name+'.png'))
    assert.equal(release.has('media/'+name+'.png'),rows.some(entry=>
      entry.status!=='draft'&&entry.resources.includes('media/'+name+'.png')))
  }

  const authored=JSON.parse(readFileSync('stories/story-09.json','utf8'))
  const voices=walk(authored.scenes.flatMap(s=>s.actions)).filter(a=>a.voice)
  assert.deepEqual(voices.map(a=>a.voice),
    ['01_arrival','02_help','03_chain','04_return','05_spark','06_greeting'].map(name=>'personal/09_zhurmilov/'+name+'.m4a'))
  for(const line of voices)assert.ok(walk(preview.scenes.flatMap(s=>s.actions)).some(a=>a.text===line.text))
})

test('the film passes each act downstream, then takes the returned gift to lamp nine',async()=>{
  const events=[]
  const director=new Director(film,{
    reset(){},scene(id){events.push({op:'scene',id})},voiceDuration:()=>0,
    async act(action){events.push(action)}
  })
  const run=director.start('arrival')
  for(let i=0;i<1200&&events.at(-1)?.op!=='greet';i++){
    director.tick(100)
    await flush()
  }
  await run
  assert.deepEqual(events.filter(a=>a.op==='scene').map(a=>a.id),['arrival','adventure','deed','spark','finale','greeting'])
  const collect=events.filter(a=>a.op==='gather')
  assert.equal(collect.length,1)
  assert.equal(collect[0].points.length,3)
  assert.equal(collect[0].name,'classroom_gift')
  assert.equal(collect[0].highlight,true)
  assert.equal(collect[0].confirm,'Передать подарки')

  const mark=predicate=>events.findIndex(predicate)
  const glimmers=events.flatMap((a,index)=>a.op==='effect'&&a.to?[index]:[])
  assert.equal(glimmers.length,3)
  const sequence=[
    mark(a=>a.op==='opacity'&&a.id==='lights'&&a.to===1),
    glimmers[0],
    mark(a=>a.op==='move'&&a.actor==='cocoa'),
    glimmers[1],
    mark(a=>a.op==='move'&&a.actor==='small_gift'),
    glimmers[2],
    mark(a=>a.op==='move'&&a.actor==='ribbon_gift'),
    mark(a=>a.op==='spark'&&a.from?.x===468&&a.from?.y===337),
    mark(a=>a.op==='sendSpark'),
    mark(a=>a.op==='light')
  ]
  assert.ok(sequence.every((index,i)=>index>=0&&(i===0||index>sequence[i-1])))
  assert.equal(events.at(-1).closing,'С Новым 2027 годом, Вадим!')
})
