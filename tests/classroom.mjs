import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import config from '../vite.config.ts'
import {catalog,compile,publicFiles} from '../tools/catalog.mjs'

const json=path=>JSON.parse(readFileSync(path,'utf8'))
const rows=catalog()
const row=rows.find(entry=>entry.id==='story-04')
const env={
  cast:json('src/cast.json'),
  common:json('stories/common.json'),
  locations:json('stories/locations.json'),
  sheets:json('public/generated/report.json')
}
const flatten=actions=>actions.flatMap(action=>[action,...flatten(action.actions??[])])

test('the classroom preview uses Sasha’s sprites and the shared lamp finale',()=>{
  let middleware
  config.plugins[0].configureServer({middlewares:{use:handler=>middleware=handler}})
  let film
  middleware({url:'/films/winter-lace.json'},{setHeader(){},end(data){film=JSON.parse(data)}},assert.fail)
  assert.equal(film.title,'Первый Hello, World!')
  assert.equal(film.hero,'04_dyakova')
  assert.equal(film.lamp,4)
  assert.equal(film.locations.coding_classroom.snow,false)
  assert.ok(film.locations.coding_classroom.windowSnow)
  assert.deepEqual(film.scenes.at(-2),rows[0].film.scenes.at(-2))
  assert.ok(film.textures['04_dyakova_walk'])
  assert.ok(film.textures['04_dyakova_write'])
  assert.equal(film.scenes.at(-1).actions.at(-1).closing,'С Новым 2027 годом, Саша!')
  const release=publicFiles(rows)
  assert.equal(release.has('films/winter-lace.json'),row.status==='ready')
  assert.equal(release.has('media/coding_classroom.png'),row.status==='ready')
})

test('the saved program runs spawn, move and open in order and rejects invalid permutations',()=>{
  const doc=json('stories/story-04.json')
  const deed=doc.scenes.find(scene=>scene.id==='deed')
  const program=deed.actions.find(action=>action.op==='order')
  assert.deepEqual(program.correct.map(index=>program.labels[index]),['spawn(snowman)','moveTo(gift)','open(gift)'])
  const actions=flatten(deed.actions)
  const cursor=actions.indexOf(program)
  const result=actions.slice(cursor+1).filter(action=>action.actor==='snowman'||action.name==='classroom_gift_open')
  assert.deepEqual(result.map(action=>action.op),['companion','move','prop','hide'])
  for(const correct of [[0,0,1],[0,1,3],[0,1]]){
    program.correct=correct
    assert.throws(()=>compile(doc,row,env),/Порядок должен включать каждую команду/)
  }
})
