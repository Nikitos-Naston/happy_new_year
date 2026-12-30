import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setImmediate as flush} from 'node:timers/promises'
import config from '../vite.config.ts'
import {catalog,publicFiles} from '../tools/catalog.mjs'
import {Director} from '../src/story/director.ts'

const rows=catalog()
const row=rows.find(entry=>entry.id==='story-11')
const expected=['arrival','problem','adventure','diagnosis','deed','connection','resolution','spark','finale','greeting']
const flatten=actions=>actions.flatMap(action=>[action,...flatten(action.actions??[]),
  ...(action.options??[]).flatMap(option=>flatten(option.actions))])

test('the Siberian draft opens in the studio and has all local artwork, sound, and subtitle fallbacks',()=>{
  let handler
  config.plugins[0].configureServer({middlewares:{use:middleware=>handler=middleware}})
  function get(url){
    let response
    handler({url},{setHeader(){},end(data){response=JSON.parse(data)}},assert.fail)
    return response
  }
  const preview=get('/films/snowy-path.json')
  const studio=get('/__studio.json').find(entry=>entry.id==='story-11')
  assert.equal(preview.hero,'11_shakirov')
  assert.equal(preview.lamp,11)
  assert.equal(preview.title,'Сигнал сквозь метель')
  assert.deepEqual(preview.scenes.slice(4).map(s=>s.id),expected)
  assert.deepEqual(preview.scenes.at(-2),rows[0].film.scenes.at(-2))
  assert.equal(studio.status,row.status)
  assert.equal(studio.placeholder,false)
  assert.deepEqual(studio.film,preview)
  assert.equal(publicFiles(rows).has('films/snowy-path.json'),row.status==='ready')
  const exportFiles=publicFiles([{...row,status:'ready'}])
  assert.ok(exportFiles.has('films/snowy-path.json'))
  for(const name of ['village','hall','trail','station','equipment','home','overlook']){
    assert.ok(exportFiles.has('media/baikal_'+name+'.png'))
  }
  const effects=row.resources.filter(path=>path.includes('/fx/'))
  assert.equal(effects.length,9)
  for(const path of effects)assert.equal(exportFiles.get(path).subarray(0,4).toString(),'RIFF')
  const doc=JSON.parse(readFileSync('stories/story-11.json','utf8'))
  const lines=flatten(doc.scenes.flatMap(s=>s.actions)).filter(action=>action.voice)
  assert.deepEqual(lines.map(a=>a.voice),['01_arrival','02_problem','03_journey','04_diagnosis',
    '05_repair','06_connection','07_resolution','08_spark','09_greeting'].map(a=>'personal/11_shakirov/'+a+'.m4a'))
  for(const line of lines)assert.ok(flatten(preview.scenes.flatMap(s=>s.actions)).some(a=>a.text===line.text))
})

test('errors and skips leave the three stations working and the montage ordered',async()=>{
  for(const mode of ['manual','skip','partial']){
    const answers=mode==='manual'?[0,1,1,2,0,0,1,2]:mode==='partial'?[1,undefined]:[]
    const events=[]
    const director=new Director(row.film,{
      reset(){},scene(id){events.push({op:'scene',id})},voiceDuration:()=>0,
      async act(action){events.push(action);if(action.op==='choice')return answers.shift()}
    })
    const run=director.start('arrival')
    for(let i=0;i<1800&&events.at(-1)?.op!=='greet';i++){
      director.tick(100)
      await flush()
    }
    await run
    assert.deepEqual(events.filter(a=>a.op==='scene').map(a=>a.id),expected)
    assert.equal(events.filter(a=>a.op==='control').length,2)
    assert.deepEqual(events.filter(a=>a.op==='prop'&&a.id.startsWith('status_')&&a.name==='module_indicator')
      .map(a=>a.id),['status_0','status_1','status_2'])
    assert.deepEqual(events.filter(a=>a.op==='label'&&/^[A-Z]/.test(a.text)).map(a=>a.text),
      ['POWER ............. OK','LOCAL NETWORK ..... OK','SIGNAL ............ FOUND','CONNECTION ........ ESTABLISHED'])
    const at=predicate=>events.findIndex(predicate)
    const moments=[
      at(a=>a.op==='notice'&&a.text==='Соединение установлено'),
      at(a=>a.op==='opacity'&&a.id==='beacon'&&a.to===1),
      at(a=>a.text==='Алло?.. Сынок!'),
      at(a=>a.text==='Папа, смотри, какую ёлку мы нарядили!'),
      at(a=>a.op==='weather'&&a.intensity===0),
      at(a=>a.op==='spark'),
      at(a=>a.op==='sendSpark'),
      at(a=>a.op==='light')
    ]
    assert.ok(moments.every((index,i)=>index>=0&&(i===0||index>moments[i-1])))
    assert.equal(events.at(-1).closing,'С Новым 2027 годом, Данил!')
    const questions=events.filter(a=>a.op==='choice')
    assert.equal(questions.length,mode==='manual'?8:mode==='partial'?2:1)
    if(mode==='manual'){
      assert.match(questions[1].text,/Сначала нужен запас питания/)
      assert.deepEqual(questions.filter(a=>a.signalStrength!==undefined).map(a=>a.signalStrength),[0,1,2])
    }
  }
})

test('restart during a repair choice discards the old state and presents the first choice again',async()=>{
  const state=[]
  const director=new Director(row.film,{
    reset(){state.length=0},scene(){},voiceDuration:()=>0,
    async act(action,animate){
      if(action.op==='choice'){state.push(action.text);await animate(Infinity)}
      if(action.op==='prop'&&action.name==='module_indicator')state.push(action.id)
    }
  })
  async function waitForChoice(){
    for(let i=0;i<30&&!state.length;i++){
      director.tick(100)
      await flush()
    }
    assert.deepEqual(state,['Питание не работает. Что может дать питание на время ремонта?'])
  }
  const original=director.start('deed',true)
  await waitForChoice()
  const replay=director.start('deed',true)
  await original
  await waitForChoice()
  director.stop()
  await replay
  assert.deepEqual(state,[])
})
