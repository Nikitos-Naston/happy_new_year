import {test} from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as flush} from 'node:timers/promises'
import config from '../vite.config.ts'
import {catalog,publicFiles} from '../tools/catalog.mjs'
import {Director} from '../src/story/director.ts'

const rows=catalog()
const row=rows.find(row=>row.id==='story-06')
const {film,resources}=row

test('small-comet uses the existing gear and shared sixth-lamp finale',()=>{
  let middleware
  config.plugins[0].configureServer({middlewares:{use:handler=>middleware=handler}})
  let preview
  middleware({url:'/films/small-comet.json'},{setHeader(){},end(data){preview=JSON.parse(data)}},assert.fail)
  assert.equal(preview.title,'Самая высокая звезда')
  assert.equal(preview.hero,'06_legachev')
  assert.equal(preview.lamp,6)
  assert.deepEqual(preview.scenes.at(-2),rows[0].film.scenes.at(-2))
  for(const name of ['06_legachev_pcb','rope','06_legachev_walk','06_legachev_climb']){
    assert.ok(resources.includes('generated/'+name+'.png'))
  }
  assert.equal(publicFiles(rows).has('films/small-comet.json'),row.status==='ready')
  assert.equal(publicFiles(rows).has('media/mountain_cliff.png'),row.status==='ready')
})

test('manual choices and skip complete the board and climb, then light the star',async()=>{
  for(const mode of ['manual','skip','partial']){
    const events=[]
    const choices=mode==='manual'?[0,1,1,1,0,1,0]:mode==='partial'?[1,undefined,1,undefined]:[]
    const director=new Director(film,{
      reset(){},scene(id){events.push({op:'scene',id})},voiceDuration:()=>0,
      async act(action){events.push(action);if(action.op==='choice')return choices.shift()}
    })
    const run=director.start('adventure')
    for(let i=0;i<800&&events.at(-1)?.op!=='greet';i++){
      director.tick(100)
      await flush()
    }
    await run
    assert.deepEqual(events.filter(a=>a.op==='scene').map(a=>a.id),['adventure','deed','spark','finale','greeting'])
    assert.deepEqual(events.filter(a=>a.op==='label'&&a.foreground&&a.size===11).map(a=>a.text),['◆','●','✦'])
    const climb=events.filter(a=>a.op==='move'&&a.clip==='climb')
    assert.equal(climb.length,4)
    assert.deepEqual(climb.map(a=>a.y),mode==='manual'?[490,362,222,148]:
      mode==='partial'?[502,348,222,148]:[490,348,222,148])
    assert.equal(events.filter(a=>a.op==='choice').length,mode==='manual'?7:mode==='partial'?4:2)
    const next=events.findIndex(a=>a.op==='opacity'&&a.id==='star_led'&&a.to===1)
    const lit=events.findIndex(a=>a.op==='opacity'&&a.id==='star_glow'&&a.to===1)
    const spark=events.findIndex(a=>a.op==='spark')
    const flight=events.findIndex(a=>a.op==='sendSpark')
    const bulb=events.findIndex(a=>a.op==='light')
    assert.ok(next>=0&&next<lit&&lit<spark&&spark<flight&&flight<bulb)
    assert.equal(events.at(-1).closing,'С Новым 2027 годом, Стёпа! К новым вершинам!')
  }
})
