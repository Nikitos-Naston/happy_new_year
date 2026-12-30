import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import config from '../vite.config.ts'
import {catalog,compile,publicFiles} from '../tools/catalog.mjs'
import {landscape} from '../src/art.ts'
import {Walker} from '../src/model.ts'

const json=path=>JSON.parse(readFileSync(path,'utf8'))
const rows=catalog()
const dinner=rows.find(row=>row.id==='story-05')

test('snow-trail resolves with the original hero and fifth lamp',()=>{
  let middleware
  config.plugins[0].configureServer({middlewares:{use:handler=>middleware=handler}})
  let film
  middleware({url:'/films/snow-trail.json'},{setHeader(){},end(data){film=JSON.parse(data)}},assert.fail)
  assert.equal(film.title,'Тёплый ужин')
  assert.equal(film.hero,'05_tsybulnikov')
  assert.equal(film.lamp,5)
  assert.ok(film.textures['05_tsybulnikov_walk'])
  assert.equal(film.locations.cozy_cafe.snow,false)
  assert.deepEqual(film.scenes.at(-2),rows[0].film.scenes.at(-2))
  assert.equal(film.scenes.at(-1).actions.at(-1).closing,'С Новым 2027 годом, Лёша!')
  const release=publicFiles(rows)
  assert.equal(release.has('films/snow-trail.json'),dinner.status==='ready')
  assert.equal(release.has('media/cozy_cafe.png'),dinner.status==='ready')
})

test('the three recipients are visible, distinct and connected by walkable streets',t=>{
  const ctx=new Proxy({},{
    get(_target,method){
      return method==='createRadialGradient'?()=>({addColorStop(){}}):()=>{}
    }
  })
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  t.after(()=>delete globalThis.document)
  const {walls}=landscape(960,640)
  const script=json('stories/story-05.json')
  const deed=script.scenes.find(scene=>scene.id==='deed')
  const start=deed.actions.find(action=>action.op==='show')
  const delivery=deed.actions.find(action=>action.op==='gather')
  assert.deepEqual(delivery.points.map(point=>point.recipient),['maker','guard','resident'])

  // The lower edge of the delivery area connects all three front doors.
  for(const from of [start,...delivery.points]){
    for(const to of delivery.points){
      const walker=new Walker(from)
      const walk=(axis,direction,bound)=>{
        for(let i=0;i<600&&Math.abs(walker[axis]-bound)>1;i++)walker.tick(.01,direction,walls)
        assert.ok(Math.abs(walker[axis]-bound)<1)
      }
      walk('y',0,355)
      walk('x',walker.x<to.x?2:1,to.x)
      walk('y',3,to.y)
      const steps=Math.max(Math.abs(from.x-to.x),Math.abs(from.y-to.y),1)
      for(let i=0;i<=steps;i++){
        const x=from.x+(to.x-from.x)*i/steps
        const y=from.y+(to.y-from.y)*i/steps
        assert.ok(!walls.some(w=>x+5>w.x&&x-5<w.x+w.w&&y+2>w.y&&y-2<w.y+w.h))
      }
    }
  }
  const env={
    cast:json('src/cast.json'),
    common:json('stories/common.json'),
    locations:json('stories/locations.json'),
    sheets:json('public/generated/report.json')
  }
  for(const invalid of ['missing','guard','hero']){
    delivery.points[0].recipient=invalid
    assert.throws(()=>compile(script,dinner,env),/Для доставки|Неизвестный персонаж/)
  }
})
