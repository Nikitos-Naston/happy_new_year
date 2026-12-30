import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setImmediate as flush} from 'node:timers/promises'
import config from '../vite.config.ts'
import {catalog,publicFiles} from '../tools/catalog.mjs'
import {StarGame,finishCell} from '../src/story/board-game.ts'
import {playBoard} from '../src/story/board-stage.ts'
import {Director} from '../src/story/director.ts'

const rows=catalog()
const row=rows.find(entry=>entry.id==='story-12')
const expected=['arrival','meeting','preparation','adventure','victory','resolution','departure','spark','finale','greeting']
const flatten=actions=>actions.flatMap(a=>[a,...flatten(a.actions??[]),...(a.points??[]).flatMap(p=>flatten(p.actions??[]))])
const action=row.film.scenes.find(s=>s.id==='adventure').actions.find(a=>a.op==='board')

test('frost-bell opens a local film with the original throw and shared twelfth lamp',()=>{
  let handler
  config.plugins[0].configureServer({middlewares:{use:middleware=>handler=middleware}})
  function get(url){
    let response
    handler({url},{setHeader(){},end(data){response=JSON.parse(data)}},assert.fail)
    return response
  }
  const preview=get('/films/frost-bell.json')
  const studio=get('/__studio.json').find(entry=>entry.id==='story-12')
  assert.equal(preview.title,'Новая партия')
  assert.equal(preview.hero,'12_pustovit')
  assert.equal(preview.lamp,12)
  assert.deepEqual(preview.scenes.slice(4).map(s=>s.id),expected)
  assert.deepEqual(preview.scenes.at(-2),rows[0].film.scenes.at(-2))
  assert.equal(studio.status,row.status)
  assert.deepEqual(studio.film,preview)
  assert.equal(preview.textures['12_pustovit_roll_die'].frames,4)
  assert.ok(preview.textures['12_pustovit_die'])
  assert.equal(publicFiles(rows).has('films/frost-bell.json'),row.status==='ready')
  const localExport=publicFiles([{...row,status:'ready'}])
  assert.ok(localExport.has('films/frost-bell.json'))
  for(const path of row.resources)assert.ok(localExport.has(path))

  const doc=JSON.parse(readFileSync('stories/story-12.json','utf8'))
  const speech=flatten(doc.scenes.flatMap(s=>s.actions)).filter(a=>a.voice)
  assert.deepEqual(speech.map(a=>a.voice),['01_arrival','02_meeting','03_preparation','04_adventure',
    '05_victory','06_new_game','07_departure','08_spark','09_greeting'].map(a=>'personal/12_pustovit/'+a+'.m4a'))
  for(const line of speech)assert.ok(flatten(preview.scenes.flatMap(s=>s.actions)).some(a=>a.text===line.text))
})

test('the deterministic party gives everyone four turns and all three unique events',()=>{
  const game=new StarGame(),rolls=[],events=[]
  while(!game.won){
    const roll=game.beginRoll()
    assert.ok(roll)
    assert.equal(game.beginRoll(),undefined)
    rolls.push(roll)
    const step=game.revealRoll()
    assert.equal(step.to-step.from,roll.value)
    assert.equal(game.beginRoll(),undefined)
    game.finishRoll()
    if(game.event){
      events.push(game.event)
      const help=game.beginHelp()
      assert.ok(help.every(step=>step.to>=step.from))
      assert.equal(game.beginHelp(),undefined)
      game.finishHelp()
    }
  }
  assert.deepEqual(rolls.filter(r=>r.player===0).map(r=>r.value),[2,2,3,2])
  assert.deepEqual([0,1,2,3].map(player=>rolls.filter(r=>r.player===player).length),[4,4,4,4])
  assert.deepEqual(events,['bridge','lantern','together'])
  assert.deepEqual([...game.completed],events)
  assert.deepEqual(game.positions,Array(4).fill(finishCell))
  assert.equal(game.beginRoll(),undefined)
})

test('skip completes a pending turn or card immediately and a new party starts clean',()=>{
  for(const pause of ['rolling','moving','event','helping']){
    const game=new StarGame()
    game.beginRoll()
    if(pause!=='rolling')game.revealRoll()
    if(pause==='event'||pause==='helping'){
      game.finishRoll()
      game.beginRoll()
      game.revealRoll()
      game.finishRoll()
    }
    if(pause==='helping')game.beginHelp()
    assert.equal(game.phase,pause)
    game.skip()
    game.finishRoll()
    game.finishHelp()
    assert.equal(game.phase,'won')
    assert.equal(game.event,null)
    assert.deepEqual(game.positions,[11,11,11,11])
    assert.deepEqual([...game.completed],['bridge','lantern','together'])
  }
  const restarted=new StarGame()
  assert.equal(restarted.phase,'ready')
  assert.equal(restarted.result,null)
  assert.deepEqual(restarted.positions,[0,0,0,0])
  assert.equal(restarted.completed.size,0)
})

test('board controls wait for animation, play three cards, and exit on skip during a throw',async t=>{
  const paint=new Proxy({}, {get:()=>()=>{}})
  function node(tag){
    return {tag,children:[],dataset:{},style:{},hidden:false,disabled:false,
      classList:{add(){},remove(){}},
      append(...children){this.children.push(...children)},
      replaceChildren(...children){this.children=children},
      get firstChild(){return this.children[0]},
      focus(){},setAttribute(){},getContext(){return paint}
    }
  }
  globalThis.document={createElement:node}
  t.after(()=>delete globalThis.document)
  const dummyArt={terrain:{},die:{},box:{},throwing:{},frameWidth:192,frameHeight:192,frames:4}
  for(const skip of [false,true]){
    const panel=node('section'),sounds=[],frames=[],buttons=[]
    let pending
    const finish=()=>{const complete=pending;pending=undefined;complete?.()}
    const animate=async(ms,draw)=>{
      if(ms===Infinity||skip&&ms===1020){
        draw?.(0)
        await new Promise(resolve=>{pending=()=>{draw?.(1);resolve()}})
      }else for(const time of [0,.28,.51,.78,1])draw?.(time)
    }
    const game=playBoard(panel,action,dummyArt,animate,finish,file=>sounds.push(file),frame=>frames.push(frame))
    for(let i=0;i<12&&!panel.hidden;i++){
      await flush()
      if(panel.hidden)break
      assert.ok(pending)
      const [,skipButton]=panel.firstChild.children[2].children[1].children
      const primary=panel.firstChild.children[2].children[1].children[0]
      if(skip&&i===1){skipButton.onclick();break}
      buttons.push(primary.textContent)
      primary.onclick()
      assert.equal(primary.disabled,true)
      primary.onclick()
    }
    await game
    assert.equal(panel.hidden,true)
    assert.equal(panel.dataset.phase,'won')
    if(skip){
      assert.equal(sounds.length,0)
      assert.deepEqual(frames,[0])
    }else{
      assert.equal(buttons.filter(text=>text==='Бросить кубик').length,4)
      assert.deepEqual(buttons.filter(text=>text!=='Бросить кубик'),
        ['Помочь на мосту','Поделиться фонарём','Отправить карточку помощи'])
      assert.equal(sounds.filter(file=>file===action.sounds.roll).length,16)
      assert.equal(sounds.filter(file=>file===action.sounds.card).length,3)
      assert.ok(frames.includes(2))
    }
  }
})

test('a skipped party continues directly to victory and the shared finale',async()=>{
  const events=[]
  const director=new Director(row.film,{
    reset(){},scene(id){events.push({op:'scene',id})},voiceDuration:()=>0,
    async act(action){events.push(action)}
  })
  const run=director.start('arrival')
  for(let i=0;i<1100&&events.at(-1)?.op!=='greet';i++){
    director.tick(100)
    await flush()
  }
  await run
  assert.deepEqual(events.filter(a=>a.op==='scene').map(a=>a.id),expected)
  const play=events.findIndex(a=>a.mode==='play')
  assert.deepEqual(events[play+1],{op:'scene',id:'victory'})
  assert.deepEqual(events.filter(a=>a.op==='board').map(a=>a.mode),['setup','play','victory','pack'])
  assert.ok(events.some(a=>a.op==='light'))
  assert.equal(events.at(-1).closing,'С Новым 2027 годом, Лёша!')
})

test('restarting a film cancels a party waiting for its roll',async()=>{
  let started=0,finished=0
  const director=new Director(row.film,{
    reset(){},scene(){},voiceDuration:()=>0,
    async act(action,animate){
      if(action.op==='board'){
        started++
        await animate(Infinity)
        finished++
      }
    }
  })
  async function waitForBoard(expected){
    for(let i=0;i<80&&started<expected;i++){
      director.tick(100)
      await flush()
    }
    assert.equal(started,expected)
  }
  const first=director.start('adventure',true)
  await waitForBoard(1)
  const restarted=director.start('adventure',true)
  await first
  await waitForBoard(2)
  assert.equal(finished,0)
  director.skip()
  await restarted
  assert.equal(finished,1)
})
