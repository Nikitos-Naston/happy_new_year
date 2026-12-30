import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setImmediate as flush} from 'node:timers/promises'
import config from '../vite.config.ts'
import {catalog,publicFiles} from '../tools/catalog.mjs'
import {Director} from '../src/story/director.ts'
import {chooseSign,directionTo,signMatches,updateNotes} from '../src/story/wayfinding.ts'

const rows=catalog()
const row=rows.find(f=>f.id==='story-10')
const {film}=row
const findScene=id=>film.scenes.find(s=>s.id===id)
const interaction=id=>findScene(id).actions.find(a=>a.op==='gather')

test('the studio and personal route include design and resolution while the draft stays local',()=>{
  let handler
  config.plugins[0].configureServer({middlewares:{use:middleware=>handler=middleware}})
  function get(url){
    let response
    handler({url},{setHeader(){},end(data){response=JSON.parse(data)}},assert.fail)
    return response
  }
  const preview=get('/films/star-bridge.json')
  const studio=get('/__studio.json').find(entry=>entry.id==='story-10')
  assert.equal(preview.hero,'10_verminsky')
  assert.equal(preview.lamp,10)
  assert.equal(preview.title,'Город, в котором всё понятно')
  assert.equal(studio.status,row.status)
  assert.equal(studio.placeholder,false)
  assert.deepEqual(studio.film,preview)
  assert.deepEqual(preview.scenes.slice(4).map(s=>s.id),
    ['arrival','adventure','design','deed','resolution','spark','finale','greeting'])
  assert.deepEqual(preview.scenes.at(-2),rows[0].film.scenes.at(-2))
  assert.equal(publicFiles(rows).has('films/star-bridge.json'),row.status==='ready')
  const staticRelease=publicFiles([{...row,status:'ready'}])
  assert.ok(staticRelease.has('films/star-bridge.json'))
  for(const path of row.resources)assert.ok(staticRelease.has(path),path)
  const doc=JSON.parse(readFileSync('stories/story-10.json','utf8'))
  const flatten=actions=>actions.flatMap(a=>[a,...flatten(a.actions??[]),...(a.points??[]).flatMap(p=>flatten(p.actions??[]))])
  const speech=flatten(doc.scenes.flatMap(s=>s.actions)).filter(a=>a.voice)
  assert.deepEqual(speech.map(a=>a.voice),['01_arrival','02_questions','03_design','04_solution','05_city','06_spark','07_greeting']
    .map(name=>'personal/10_verminsky/'+name+'.m4a'))
  for(const line of speech)assert.ok(flatten(film.scenes.flatMap(s=>s.actions)).some(a=>a.text===line.text))
})

test('sign answers come from actual landmarks and the map form accepts retry or skip',async t=>{
  const signs=interaction('deed')
  const map=film.locations.winter_fair
  assert.deepEqual(signs.points.map(p=>directionTo(p,signs.landmarks.find(l=>l.icon===p.icon))),['west','north','east'])
  for(const point of signs.points){
    const target=signs.landmarks.find(l=>l.icon===point.icon)
    assert.ok(signMatches(point,target,point.icon,directionTo(point,target)))
    assert.ok(!signMatches(point,target,point.icon,'south'))
    assert.ok(!signMatches(point,target,'wrong',directionTo(point,target)))
  }

  function node(tag){
    const attributes={}
    return {
      tag,attributes,style:{},children:[],textContent:'',classList:{add(){},contains(){return false}},
      append(...children){this.children.push(...children)},
      replaceChildren(...children){this.children=children},
      get firstChild(){return this.children[0]},
      querySelector(name){return this.children.find(child=>child.tag===name)},
      setAttribute(key,value){attributes[key]=value},
      focus(){}
    }
  }
  globalThis.document={createElement:node}
  t.after(()=>delete globalThis.document)
  const panel=node('section'),point=signs.points[0],target=signs.landmarks[0]
  let finish
  const animate=()=>new Promise(resolve=>{finish=resolve})
  const solving=chooseSign(panel,point,target,signs.landmarks,map,animate,()=>finish())
  const [,form]=panel.firstChild.children
  const [,symbols,arrows,feedback,commands]=form.children
  assert.equal(commands.children[0].disabled,true)
  symbols.children[1].onclick()
  arrows.children[2].onclick()
  commands.children[0].onclick()
  assert.match(feedback.textContent,/значок/)
  symbols.children[0].onclick()
  commands.children[0].onclick()
  assert.match(feedback.textContent,/с какой стороны/)
  arrows.children[1].onclick()
  commands.children[0].onclick()
  assert.equal(await solving,true)
  assert.equal(panel.hidden,true)

  const skipping=chooseSign(panel,point,target,signs.landmarks,map,animate,()=>finish())
  panel.firstChild.children[1].children.at(-1).children[1].onclick()
  assert.equal(await skipping,false)
  assert.equal(panel.hidden,true)

  updateNotes(panel,signs.landmarks,new Set([signs.landmarks[2].icon]))
  assert.deepEqual(panel.children.map(slot=>slot.firstChild?.alt),[undefined,undefined,'Горячий чай'])
})

test('the signs hold their solved positions and the routes arrive regardless of the choice order',async()=>{
  for(const indices of [[2,0,1],[0,1,2]]){
    const events=[]
    let deed
    const director=new Director(film,{
      reset(){},scene(id){events.push({op:'scene',id})},voiceDuration:()=>0,
      async act(action,_animate,run){
        events.push(action)
        if(action.op==='gather'){
          if(action.mode==='signs')deed=action
          for(const i of indices)await run(action.points[i].actions)
        }
      }
    })
    const running=director.start('adventure')
    for(let i=0;i<1900&&events.at(-1)?.op!=='greet';i++){
      director.tick(100)
      await flush()
    }
    await running
    const placed=events.slice(events.indexOf(deed)+1,events.findIndex(a=>a.op==='scene'&&a.id==='resolution'))
      .filter(a=>a.op==='prop'&&a.id.endsWith('_icon'))
    assert.deepEqual(placed.map(a=>a.name),indices.map(i=>deed.landmarks[i].icon))
    for(const landmark of deed.landmarks){
      assert.ok(findScene('resolution').actions.some(a=>a.op==='prop'&&a.name===landmark.icon))
    }
    assert.ok(events.some(a=>a.op==='move'&&a.actor==='grandpa'&&a.x===211))
    assert.ok(events.some(a=>a.op==='move'&&a.actor==='girl'&&a.x===402))
    assert.ok(events.some(a=>a.op==='move'&&a.actor==='visitor'&&a.x===617))
    assert.ok(events.some(a=>a.op==='sendSpark'))
    assert.ok(events.some(a=>a.op==='light'))
    assert.equal(events.at(-1).closing,'С Новым 2027 годом, Влад!')
  }
})

test('restarting at the sign editor cancels the previous installation',async()=>{
  const installed=[]
  let editor=0
  const director=new Director(film,{
    reset(){},scene(){},voiceDuration:()=>0,
    async act(action,animate,run){
      if(action.op==='gather'){
        editor++
        await animate(Infinity)
        for(const point of action.points)await run(point.actions)
      }
      if(action.op==='prop'&&action.id.endsWith('_icon')&&action.name!=='fair_tangle')installed.push(action.name)
    }
  })
  async function waitForEditor(expected){
    for(let i=0;i<30&&editor<expected;i++){
      director.tick(100)
      await flush()
    }
    assert.equal(editor,expected)
  }
  const first=director.start('deed',true)
  await waitForEditor(1)
  const restarted=director.start('deed',true)
  await first
  await waitForEditor(2)
  assert.deepEqual(installed,[])
  director.skip()
  for(let i=0;i<350;i++){
    director.tick(100)
    await flush()
  }
  await restarted
  assert.deepEqual(installed,['fair_skates','fair_mail','fair_tea'])
})
