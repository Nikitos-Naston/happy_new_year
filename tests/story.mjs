import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs,{existsSync,readFileSync} from 'node:fs'
import {setImmediate as flush} from 'node:timers/promises'
import {catalog,compile,registryCheck,publicFiles} from '../tools/catalog.mjs'
import {Director,route} from '../src/story/director.ts'
import {Mixer} from '../src/story/sound.ts'

const json=file=>JSON.parse(readFileSync(file,'utf8'))
const env={cast:json('src/cast.json'),common:json('stories/common.json'),locations:json('stories/locations.json'),sheets:json('public/generated/report.json')}
const rows=catalog()
const demo=rows[0]
const introLines=[
  "Знаешь, в октябре этого года я пришёл в новую команду.",
  "Мы знакомы не так давно, но мне захотелось сделать для тебя небольшой новогодний подарок.",
  "У нас с тобой удивительная профессия. Имея под рукой компьютер, немного знаний и воображение, мы можем создавать самые разные вещи.",
  "Но мне кажется, самое прекрасное — это возможность сделать чью-то жизнь хоть немного лучше.",
  "В одном маленьком заснеженном городе есть необычная традиция. Каждый добрый поступок зажигает золотой огонёк на новогодней ёлке.",
  "И сегодня героем одной такой истории станешь ты.",
  "Ну что, начнём?"
]

test('approved introduction plays seven exact lines, uses each recording or its own fallback, then the title',async t=>{
  const paths=introLines.map((_,i)=>'shared/intro_0'+(i+1)+'.m4a')
  const stat=fs.statSync
  t.mock.method(fs,'statSync',(file,opts)=>{
    const index=paths.findIndex(path=>file==='public/media/'+path)
    if(index<0)return stat(file,opts)
    return index===2?undefined:{isFile:()=>true,size:1000}
  })
  const doc=json('stories/demo.json')
  doc.title='Тестовый заголовок'
  const {film,warnings,resources}=compile(doc,demo,env)
  assert.ok(warnings.some(w=>w.includes(paths[2])))
  assert.deepEqual(resources.filter(s=>s.startsWith('media/shared/intro_')),paths.filter((_,i)=>i!==2).map(p=>'media/'+p))
  const events=[]
  const director=new Director(film,{
    reset(){},scene(id){events.push({op:'scene',id})},
    voiceDuration(path){return (paths.indexOf(path)+1)*1234},
    async act(a){events.push(a)}
  })
  await director.start()
  const arrival=events.findIndex(a=>a.id==='arrival')
  const intro=events.slice(0,arrival)
  const speech=intro.filter(a=>['say','caption','greet'].includes(a.op))
  assert.deepEqual(speech.map(a=>a.text),introLines)
  assert.ok(speech.every(a=>a.op==='say'&&a.actor==='narrator'))
  assert.deepEqual(speech.map(a=>a.voice),paths.map((p,i)=>i===2?undefined:p))
  const durations=paths.map((_,i)=>i===2?introLines[i].length*64:(i+1)*1234)
  assert.deepEqual(intro.filter(a=>a.op==='camera').map(a=>a.ms),durations)
  assert.deepEqual(intro.filter(a=>a.op==='animate'||a.op==='move').map(a=>a.ms),durations.slice(1,4))
  assert.equal(intro.at(-1).op,'title')
  assert.equal(intro.at(-1).text,doc.title)
  assert.equal(events.filter(a=>a.op==='title').length,1)
  assert.deepEqual(events.filter(a=>a.op==='scene').map(a=>a.id).slice(0,6),
    ['intro','intro-office','intro-street','intro-tree','arrival','adventure'])
})
test('a missing title uses the selected first name, a blank title is rejected',()=>{
  const doc=json('stories/demo.json')
  delete doc.title
  const {film}=compile({...doc,id:rows[2].id,hero:rows[2].hero},rows[2],env)
  assert.equal(film.title,film.names[rows[2].hero])
  assert.throws(()=>compile({...doc,title:'   '},demo,env))
})
test('routing is exact, with no default recipient',()=>{
  assert.equal(route('?story=demo'),'demo')
  for(const s of ['','?story','?story=demo&story=x','?story=../demo','?story=%20demo','?story=Demo'])assert.equal(route(s),null)
  const files=publicFiles(rows)
  for(const row of rows)assert.equal(files.has('films/'+row.publicId+'.json'),row.status!=='draft')
  assert.ok([...files.keys()].every(k=>!k.includes('report')&&!k.includes('studio')&&!k.includes('cast')))
})
test('links and lamp slots are unique and separate from actor IDs',()=>{
  const registry=json('stories/registry.json')
  for(const f of ['hero','id','publicId','lamp']){
    const bad=structuredClone(registry)
    bad[0][f]=bad[1][f]
    assert.throws(()=>registryCheck(env.cast,bad),/Повтор/)
  }
  registry[0].publicId=registry[0].hero
  assert.throws(()=>registryCheck(env.cast,registry))
})
test('structural errors, broken graph, invalid roles, clips, maps and missing files',()=>{
  for(const mutate of [
    d=>d.scenes.pop(),d=>d.scenes[0].next='arrival',d=>d.scenes[0].next='foo',
    d=>d.scenes[0].next='greeting',d=>d.scenes[0].id='spark',
    d=>d.hero='02_snurinitsyn',d=>d.id='wrong',d=>d.scenes[0].actions[0].name='missing',
    d=>d.scenes[0].actions[1].actor='unknown',d=>d.scenes[0].actions[1].dir=4,
    d=>d.scenes[2].actions[2].name='ghost',d=>d.scenes[1].actions[4].options[0].actions[0].op='typo',
    d=>d.scenes[0].actions.push({op:'animate',actor:'hero',name:'fake',ms:30}),
    d=>d.scenes[0].actions.push({op:'music',file:'missing.wav'}),
    d=>d.scenes[0].actions.push({op:'caption',text:'Hi',voice:'../bad.mp3'}),
    d=>d.scenes[3].actions.splice(2,1),d=>d.scenes[2].actions.splice(3,1)
  ]){
    const d=json('stories/demo.json')
    mutate(d)
    assert.throws(()=>compile(d,demo,structuredClone(env)))
  }
  const bad=structuredClone(env)
  bad.sheets.find(s=>s.key==='00_stas_walk').key='missing_png'
  assert.throws(()=>compile(json('stories/demo.json'),demo,bad),/Отсутствует графика/)
})
test('ready JSON alone adds a playable route, absent voice is a warning',()=>{
  const doc=json('stories/demo.json')
  const row=rows[2]
  doc.hero=row.hero
  doc.id=row.id
  doc.scenes[0].actions.push({op:'animate',actor:'hero',name:'repair',ms:1000},
    {op:'caption',text:'Проверка',voice:'test/absent.ogg'})
  const result=compile(doc,row,structuredClone(env))
  assert.ok(result.warnings.some(w=>w.includes('absent.ogg')))
  const files=publicFiles([{...row,...result,status:'ready'}])
  assert.ok(files.has('generated/02_snurinitsyn_repair.png'))
  assert.equal(JSON.parse(files.get('films/'+row.publicId+'.json')).hero,row.hero)
})
test('one-scene intro and legacy locations still compile',()=>{
  const legacy=structuredClone(env)
  legacy.common=[{id:'intro',next:'arrival',actions:[{op:'location',name:'alley',x:200,y:200}]},legacy.common.at(-1)]
  delete legacy.locations.office
  for(const loc of Object.values(legacy.locations))delete loc.snow
  const {film}=compile(json('stories/demo.json'),demo,legacy)
  assert.deepEqual(film.scenes.map(s=>s.id),['intro','arrival','adventure','deed','spark','finale','greeting'])
  assert.equal(film.locations.alley.snow,true)
})
test('all 14 previews and the author film enter their own arrival after the common intro',()=>{
  assert.equal(rows.length,16)
  assert.equal(rows.filter(row=>!row.author).slice(1).length,14)
  for(const {film,hero,lamp,publicId} of rows.slice(1)){
    assert.equal(film.hero,hero)
    assert.equal(film.lamp,lamp)
    assert.equal(film.publicId,publicId)
    const arrival=film.scenes.findIndex(s=>s.id==='arrival')
    assert.equal(film.scenes[arrival-1].next,'arrival')
    assert.deepEqual(film.scenes.slice(0,arrival).map(s=>s.id),env.common.slice(0,-1).map(s=>s.id))
    assert.equal(film.scenes[arrival].id,'arrival')
  }
  const author=rows.find(row=>row.author).film
  assert.equal(author.hero,'00_stas')
  assert.equal(author.lamp,0)
  assert.equal(author.scenes.find(scene=>scene.id==='finale').actions.filter(action=>action.op==='show'&&action.actor==='narrator').length,0)
})
test('a new intro scene works with only a JSON edit and may have two lines in sequence',()=>{
  const extended=structuredClone(env)
  extended.common.at(-2).next='intro-extra'
  extended.common.splice(-1,0,{id:'intro-extra',next:'arrival',actions:[
    {op:'location',name:'alley',x:330,y:301},
    {op:'caption',text:'1',voice:'test/one.mp3'},
    {op:'caption',text:'2',voice:'test/two.mp3'}
  ]})
  const {film,warnings}=compile(json('stories/demo.json'),demo,extended)
  assert.equal(film.scenes.find(s=>s.id==='intro-extra').next,'arrival')
  assert.equal(warnings.filter(w=>w.startsWith('intro-extra')).length,2)
  assert.equal(extended.common.at(-2).actions[1].voice,'test/one.mp3')
})
test('intro rejects broken chains, invalid maps, sync and poses',()=>{
  for(const mutate of [
    e=>e.common[0].next='arrival',e=>e.common[1].id='intro',e=>e.common[1].next='intro',
    e=>e.common[3].next='adventure',e=>e.common[1].actions.shift(),
    e=>e.locations.office.snow='no',e=>e.locations.office.width=513,
    e=>e.common[0].actions[1].sync='bad',e=>e.common[0].actions[1].actions.shift(),
    e=>e.common[0].actions[1].actions.push({op:'caption',text:'дубль'}),
    e=>e.common[1].actions[2].actions[1].actions[2].hold=1
  ]){
    const bad=structuredClone(env)
    mutate(bad)
    assert.throws(()=>compile(json('stories/demo.json'),demo,bad))
  }
})
test('office asset and missing-file fallback leave the same scene playable',()=>{
  const {locations}=demo.film
  if(existsSync('public/media/office.png')){
    assert.deepEqual(locations.office,{kind:'image',image:'office',width:512,height:384,snow:false})
    assert.ok(publicFiles(rows).has('media/office.png'))
  }else assert.equal(locations.office.kind,'placeholder')
  assert.deepEqual(locations.plaza.tree,[397,321])
  const missing=structuredClone(env)
  missing.locations.office.image='missing-office'
  const {film,warnings,resources}=compile(json('stories/demo.json'),demo,missing)
  assert.equal(film.locations.office.kind,'placeholder')
  assert.equal(film.locations.office.snow,false)
  assert.ok(!resources.includes('media/missing-office.png'))
  assert.ok(warnings.some(w=>w.includes('missing-office')))
  assert.deepEqual(film.scenes,demo.film.scenes)
})
test('studio can play each intro alone, without the closing blackout',async()=>{
  for(const [id,location] of [['intro','city'],['intro-office','office'],['intro-street','alley'],['intro-tree','plaza']]){
    const scenes=[],ops=[]
    const director=new Director(demo.film,{reset(){},scene(s){scenes.push(s)},voiceDuration(){return 0},async act(a){ops.push(a)}})
    const done=director.start(id,true)
    await flush()
    director.skip()
    await done
    assert.deepEqual(scenes,[id])
    assert.equal(ops[0].name,location)
    assert.equal(demo.film.locations[location].snow,location!=='office')
    assert.ok(!ops.some(a=>a.op==='fade'&&a.to===1))
  }
})
test('voice sync uses decoded time, preserves fallback timings and handles consecutive lines',async()=>{
  const group=voice=>({op:'parallel',sync:'voice',actions:[
    {op:'caption',text:'…',voice},{op:'camera',ms:123},{op:'animate',ms:456},{op:'move',ms:789}
  ]})
  const actions=[group('one.mp3'),group('two.mp3'),group('absent.mp3')]
  const times=[]
  const d=new Director({scenes:[{id:'intro',next:null,actions}]},{
    reset(){},scene(){},voiceDuration:file=>({'one.mp3':3200,'two.mp3':4000}[file]??0),
    async act(a){times.push(a.ms??a.voice)}
  })
  await d.start()
  assert.deepEqual(times,['one.mp3',3200,3200,3200,'two.mp3',4000,4000,4000,'absent.mp3',123,456,789])
  assert.equal(actions[0].actions[1].ms,123)
})
test('director plays the entire intro and story, choice and skip, no deadline, restart cancels old events',async()=>{
  for(const branch of [0,1,undefined]){
    const scenes=[],ops=[]
    let pending=''
    const stage={
      reset(){scenes.length=0;ops.length=0;pending=''},
      scene(id){scenes.push(id)},
      voiceDuration(){return 0},
      async act(a,animate){
        ops.push(a.op)
        if(a.op==='choice'||a.op==='collect'){
          pending=a.op
          await animate(Infinity)
          pending=''
          return branch
        }
        if(a.ms)await animate(a.ms)
      }
    }
    const director=new Director(demo.film,stage)
    director.speed=8
    const old=director.start('deed')
    await flush()
    assert.equal(pending,'collect')
    const played=director.start()
    await old
    for(let i=0;i<100&&!ops.includes('greet');i++){
      await flush()
      director.tick(100)
      if(pending){
        const prev=ops.length
        for(let j=0;j<100;j++)director.tick(100)
        await flush()
        assert.equal(ops.length,prev)
        director.skip()
      }
    }
    assert.ok(ops.includes('greet'))
    await played
    assert.deepEqual(scenes,['intro','intro-office','intro-street','intro-tree','arrival','adventure','deed','spark','finale','greeting'])
    assert.ok(ops.indexOf('collect')<ops.indexOf('spark')&&ops.indexOf('spark')<ops.indexOf('light'))
    assert.equal(ops.includes('face'),branch===1)
  }
})
test('parallel waits for both branches and nested sequence',async()=>{
  const seen=[]
  const film={scenes:[{id:'intro',next:null,actions:[{op:'parallel',actions:[
    {op:'wait',ms:200},{op:'sequence',actions:[{op:'wait',ms:100},{op:'caption',text:'first'}]}
  ]},{op:'caption',text:'last'}]}]}
  const d=new Director(film,{reset(){},scene(){},async act(a){seen.push(a.text)}})
  const done=d.start()
  d.tick(100)
  await flush()
  assert.deepEqual(seen,['first'])
  d.tick(100)
  await done
  assert.deepEqual(seen,['first','last'])
})

test('audio is gesture-gated, ducks music, restores it after voice and stops on reset',async t=>{
  const gains=[],sources=[]
  const context={
    createGain:()=>({connect(){},gain:{setTargetAtTime:v=>gains.push(v)}}),
    resume:async()=>{},decodeAudioData:async()=>({duration:2}),
    createBufferSource(){
      const source={connect(){},playbackRate:{},start(){},stop(){this.stopped=true}}
      sources.push(source)
      return source
    }
  }
  const before=globalThis.window
  t.after(()=>{globalThis.window=before})
  globalThis.window={AudioContext:class{constructor(){return context}}}
  t.mock.method(globalThis,'fetch',async()=>new Response('audio'))
  const mixer=new Mixer()
  assert.equal(mixer.play('music','bed.mp3'),0)
  mixer.unlock()
  await mixer.load(new Set(['bed.mp3','voice.mp3']),assert.fail)
  assert.equal(mixer.duration('voice.mp3'),2000)
  assert.equal(mixer.duration('absent.mp3'),0)
  assert.equal(sources.length,0)
  mixer.play('music','bed.mp3')
  assert.equal(sources[0].loop,true)
  assert.equal(mixer.play('speech','voice.mp3'),2000)
  assert.equal(gains.at(-1),.10)
  sources[1].onended()
  assert.equal(gains.at(-1),.42)
  mixer.reset()
  assert.ok(sources[0].stopped)
})
