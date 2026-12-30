import {test} from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as flush} from 'node:timers/promises'
import config from '../vite.config.ts'
import {catalog,publicFiles} from '../tools/catalog.mjs'
import {Director} from '../src/story/director.ts'

const rows=catalog()
const row=rows.find(row=>row.id==='story-08')
const {film,resources}=row
const walk=actions=>actions.flatMap(action=>[
  action,...walk(action.actions??[]),...(action.points??[]).flatMap(point=>walk(point.actions??[]))
])

test('warm-lantern resolves with the original sprites and lamp eight',()=>{
  let middleware
  config.plugins[0].configureServer({middlewares:{use:handler=>middleware=handler}})
  let preview
  middleware({url:'/films/warm-lantern.json'},{setHeader(){},end(data){preview=JSON.parse(data)}},assert.fail)
  assert.equal(preview.title,'Пять минут тишины')
  assert.equal(preview.hero,'08_grigoriev')
  assert.equal(preview.lamp,8)
  assert.equal(preview.locations.winter_park.snow,true)
  assert.deepEqual(preview.scenes.at(-2),rows[0].film.scenes.at(-2))
  for(const name of ['08_grigoriev_base','08_grigoriev_walk','08_grigoriev_drink','08_grigoriev_mug']){
    assert.ok(resources.includes('generated/'+name+'.png'))
  }
  const spark=preview.scenes.find(scene=>scene.id==='spark')
  assert.ok(walk(spark.actions).some(action=>action.op==='animate'&&action.name==='drink'))
  assert.ok(walk(spark.actions).some(action=>action.op==='steam'))
  assert.equal(preview.scenes.at(-1).actions.at(-1).badge,'08_grigoriev_mug')
  assert.equal(publicFiles(rows).has('films/warm-lantern.json'),row.status==='ready')
  assert.equal(publicFiles(rows).has('media/winter_park.png'),row.status==='ready')
})

test('each invitation moves its guest to the bench and lights a lantern before the shared finale',async()=>{
  for(const order of [[2,0,1],[0,1,2]]){
    const events=[]
    let delivery
    const director=new Director(film,{
      reset(){},scene(id){events.push({op:'scene',id})},voiceDuration:()=>0,
      async act(action,_animate,run){
        events.push(action)
        if(action.op==='gather'){
          delivery=action
          for(const index of order)await run(action.points[index].actions)
        }
      }
    })
    const recording=director.start('deed')
    for(let i=0;i<800&&events.at(-1)?.op!=='greet';i++){
      director.tick(100)
      await flush()
    }
    await recording
    assert.equal(delivery.name,'08_grigoriev_mug')
    assert.equal(delivery.source,'item')
    const start=events.indexOf(delivery)
    const end=events.findIndex(a=>a.op==='say'&&a.text.startsWith('Одна чашка'))
    const visits=events.slice(start+1,end)
    const hands=visits.filter(a=>a.op==='move'&&a.actor!=='hero').map(a=>a.actor)
    assert.deepEqual(hands,order.flatMap(index=>Array(2).fill(delivery.points[index].recipient)))
    assert.equal(visits.filter(a=>a.op==='companion'&&a.name===delivery.name).length,3)
    assert.equal(visits.filter(a=>a.op==='lantern').length,3)
    assert.equal(events.at(-1).closing,'С Новым 2027 годом, Женя!')
    assert.ok(events.some(a=>a.op==='sendSpark'))
    assert.ok(events.some(a=>a.op==='light'))
    assert.deepEqual(events.filter(a=>a.op==='scene').map(a=>a.id),['deed','spark','finale','greeting'])
  }
})
