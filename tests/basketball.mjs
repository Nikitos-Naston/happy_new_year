import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setImmediate as flush} from 'node:timers/promises'
import config from '../vite.config.ts'
import {catalog,publicFiles} from '../tools/catalog.mjs'
import {Basketball,arc,releaseFrame,shootingPose,shotZone} from '../src/story/basketball.ts'
import {CourtStage} from '../src/story/court-stage.ts'
import {courtChoice,measureShot} from '../src/story/court-controls.ts'
import {Director} from '../src/story/director.ts'

const rows=catalog()
const row=rows.find(entry=>entry.hero==='14_morozov')
const film=row.film
const scene=id=>film.scenes.find(s=>s.id===id)
const all=actions=>actions.flatMap(a=>[a,...all(a.actions??[]),...(Array.isArray(a.points)?a.points.flatMap(p=>all(p.actions??[])):[])])
const from=id=>all(scene(id).actions)
const clips=['01_arrival','02_idea','03_team','04_preparation','05_warmup','06_match','07_assist','08_celebration',
  '09_resolution','10_spark','11_greeting']

test('all fourteen episodes compile and northern-sky opens in the studio with lamp fourteen',()=>{
  const episodes=rows.filter(entry=>entry.status!=='demo'&&!entry.author)
  assert.deepEqual(episodes.map(entry=>entry.film?.lamp),Array.from({length:14},(_,index)=>index+1))
  assert.ok(episodes.every(entry=>entry.film&&!entry.placeholder&&!entry.error))
  let handler
  config.plugins[0].configureServer({middlewares:{use:middleware=>handler=middleware}})
  function get(url){
    let result
    handler({url},{setHeader(){},end(data){result=JSON.parse(data)}},assert.fail)
    return result
  }
  const preview=get('/films/northern-sky.json')
  const studio=get('/__studio.json').find(entry=>entry.hero===film.hero)
  assert.equal(preview.title,'Команда мечты')
  assert.equal(preview.hero,'14_morozov')
  assert.deepEqual(studio.film,preview)
  assert.equal(studio.status,row.status)
  assert.deepEqual(preview.scenes.slice(4).map(s=>s.id),
    ['arrival','idea','recruitment','preparation','warmup','match','deed','celebration','resolution','spark','finale','greeting'])
  assert.deepEqual(scene('finale'),rows[0].film.scenes.at(-2))
  assert.equal(publicFiles(rows).has('films/northern-sky.json'),row.status==='ready')
  const release=publicFiles([{...row,status:'ready'}])
  for(const path of row.resources)assert.ok(release.has(path),path)

  assert.deepEqual(preview.textures['14_morozov_walk'],{w:96,h:128,frames:16})
  assert.deepEqual(preview.textures['14_morozov_basketball_shot'],{w:192,h:192,frames:6})
  assert.ok(preview.textures['14_morozov_basketball_ball'])
  assert.ok(preview.textures['00_stas_walk'])
  const authored=JSON.parse(readFileSync('stories/story-14.json','utf8'))
  const recorded=all(authored.scenes.flatMap(s=>s.actions)).filter(a=>a.voice)
  assert.deepEqual(recorded.map(a=>a.voice),clips.map(f=>'personal/14_morozov/'+f+'.m4a'))
  const commands=all(preview.scenes.flatMap(s=>s.actions))
  for(const line of recorded)assert.ok(commands.some(a=>a.text===line.text))
  assert.deepEqual(commands.filter(a=>a.text==='GTA VI').map(a=>a.op),['label'])
})

test('the power window grows and the state blocks double shots, scores and passes',()=>{
  const game=new Basketball('hero')
  assert.equal(game.aim('ally'),false)
  assert.equal(game.aim('hero'),true)
  assert.equal(game.pass('hero'),false)
  assert.equal(game.readPower(0),'miss')
  assert.equal(game.shoot('hero','miss'),true)
  assert.equal(game.shoot('hero','hit'),false)
  assert.equal(game.land(0,2,false),false)
  game.release()
  assert.equal(game.land(0,2,false),true)
  assert.deepEqual(game.score,[0,0])
  assert.equal(game.misses,1)
  assert.ok(shotZone(1)>shotZone(0))
  assert.equal(game.readPower(.81),'hit')
  assert.equal(game.land(0,2,false),false)
  game.catch('hero')
  assert.ok(game.pass('hero'))
  game.catch('kid')
  assert.ok(game.shoot('kid','hit'))
  game.release()
  assert.ok(game.land(0,2,true))
  game.catch('kid')
  assert.deepEqual(game.score,[2,0])
  assert.equal(game.finished,true)
  assert.equal(game.shoot('kid','hit'),false)
  assert.equal(game.pass('kid'),false)
  assert.deepEqual(new Basketball('hero').score,[0,0])
})

test('the fourth pose releases the existing ball on a continuous path through the rim',async()=>{
  const action=from('warmup').find(a=>a.op==='court')
  const drawings=[],poses=[],reports=[],players={hero:{x:340,y:232},kid:{x:389,y:234}}
  let balls=0
  function graphic(){
    const shape={width:128}
    for(const method of ['setDepth','clear','lineStyle','lineBetween','fillStyle','fillRect','strokeRect',
      'strokeEllipse','setAlpha','setScale','setPosition'])shape[method]=()=>shape
    return shape
  }
  const fake={add:{
    graphics:()=>graphic(),ellipse:()=>graphic(),
    image(_x,_y,key){
      assert.equal(key,'14_morozov_basketball_ball')
      balls++
      const ball=graphic()
      ball.setPosition=(x,y)=>{drawings.push({x,y});return ball}
      return ball
    }
  }}
  const board={}
  const court=new CourtStage(fake,{...action,score:[4,4]},name=>({
    position:()=>players[name],scale:1,
    pose:(frame,jump,clip)=>poses.push({frame,jump,clip}),
    restore:()=>poses.push({restore:true})
  }),path=>reports.push(path),board)
  const instant=async(_ms,draw)=>{for(const t of [0,.28,.53,.78,1])draw?.(t)}
  await court.shot({op:'basketShot',actor:'hero',clip:'basketball_shot',ms:1300},'miss',instant)
  assert.equal(court.game.owner,'hero')
  assert.equal(board.value,'4 : 4')
  assert.ok(!drawings.some(p=>p.x===action.rim.x&&p.y===action.rim.y))
  assert.ok(reports.some(path=>path.endsWith('/rim.wav')))
  const release=shootingPose(1,1,true)
  assert.equal(release.frame,releaseFrame)
  assert.ok(poses.some(({frame,jump,clip})=>frame===3&&jump===7&&clip==='basketball_shot'))
  assert.ok(poses.some(({frame,jump})=>frame===5&&jump===0))
  const takeoff={x:340+release.hand.x,y:232,height:release.hand.height}
  const into={x:action.rim.x,y:action.floor,height:action.floor-action.rim.y}
  assert.deepEqual(arc(takeoff,into,0,30),takeoff)
  assert.deepEqual(arc(takeoff,into,1,30),into)
  assert.ok(arc(takeoff,into,.5,30).height>into.height)
  await court.pass({op:'basketPass',actor:'hero',to:'kid',ms:460},instant)
  assert.equal(court.game.owner,'kid')
  await court.shot({op:'basketShot',actor:'kid',award:2,final:true,ms:2000},'hit',instant)
  assert.ok(drawings.some(p=>p.x===action.rim.x&&p.y===action.rim.y))
  assert.equal(board.value,'6 : 4')
  assert.equal(court.game.finished,true)
  assert.equal(balls,1)
})

test('the shot controls expose retry, accessible buttons and skip to the same script',async t=>{
  function node(tag){
    return {tag,style:{},children:[],
      focus(){this.focused=true},setAttribute(){},
      querySelector(name){return this.children.find(child=>child.tag===name)},
      append(...children){this.children.push(...children)},
      replaceChildren(...children){this.children=children}}
  }
  const oldRaf=globalThis.requestAnimationFrame,oldCancel=globalThis.cancelAnimationFrame
  let nextFrame
  globalThis.document={createElement:node}
  globalThis.requestAnimationFrame=callback=>{nextFrame=callback;return 1}
  globalThis.cancelAnimationFrame=()=>{nextFrame=undefined}
  t.after(()=>{
    delete globalThis.document
    globalThis.requestAnimationFrame=oldRaf
    globalThis.cancelAnimationFrame=oldCancel
  })
  let finish
  const pause=()=>new Promise(resolve=>{finish=resolve})
  const panel=node('section')
  const choose=courtChoice(panel,'Мяч у Егора.',[{text:'Бросить',value:'aim'},{text:'Передать мяч',value:'pass'}],
    'Пропустить игру',pause,()=>finish())
  const choices=panel.children.at(-1).children
  assert.ok(choices[0].focused)
  choices[1].onclick()
  choices[0].onclick()
  assert.equal(await choose,'pass')

  const game=new Basketball('hero')
  const miss=measureShot(panel,0,'Пропустить игру',pause,()=>finish(),v=>game.readPower(v))
  panel.children.at(-1).children[0].onclick()
  assert.equal(await miss,'miss')
  assert.equal(nextFrame,undefined)
  const hit=measureShot(panel,1,'Пропустить игру',pause,()=>finish(),v=>game.readPower(v))
  nextFrame(performance.now()+1650*.29)
  panel.children.at(-1).children[0].onclick()
  assert.equal(await hit,'hit')
  const skip=measureShot(panel,2,'Пропустить игру',pause,()=>finish(),v=>game.readPower(v))
  panel.children.at(-1).children[1].onclick()
  assert.equal(await skip,'auto')
  assert.equal(panel.hidden,true)
})

test('the automated tournament preserves the tie, the decisive pass and a clean replay',async()=>{
  const receptions=[],scores=[]
  let game,ended=0
  const director=new Director(film,{
    reset(){game=undefined},scene(){},voiceDuration:()=>0,
    async act(action,_animate,run){
      if(action.op==='gather')for(const point of action.points)await run(point.actions)
      if(action.op==='court'){
        if(action.score&&game&&action.score[0]===4)assert.deepEqual(game.score,action.score)
        game=new Basketball(action.actor,action.score)
      }
      if(action.op==='basketPass'){
        assert.ok(game.pass(action.actor))
        game.catch(action.to)
        receptions.push([action.actor,action.to,action.prompt])
      }
      if(action.op==='basketShot'){
        if(action.alternate){
          assert.ok(game.pass(action.actor))
          game.catch(action.alternate)
        }
        const actor=action.alternate??action.actor
        assert.ok(game.shoot(actor,action.result??'hit'))
        game.release()
        game.land(action.side??0,action.award??0,!!action.final)
        if(action.award)scores.push([...game.score])
        if(!action.park)game.catch(action.recover??actor)
        if(action.alternate){
          assert.ok(game.pass(actor))
          game.catch(action.actor)
        }
      }
      if(action.op==='greet'){assert.equal(action.closing,'С Новым 2027 годом, Егор!');ended++}
    }
  })
  for(let run=1;run<=2;run++){
    const runFilm=director.start('recruitment')
    for(let i=0;i<2300&&ended<run;i++){director.tick(100);await flush()}
    assert.equal(ended,run)
    await runFilm
  }
  const expected=[[2,0],[2,2],[2,4],[4,4],[6,4]]
  assert.deepEqual(scores,[...expected,...expected])
  assert.deepEqual(receptions.filter(entry=>entry[2]),[['hero','kid',true],['hero','kid',true]])
  assert.ok(from('celebration').some(a=>a.op==='photo'&&a.text==='Команда мечты'))
  assert.ok(from('spark').some(a=>a.op==='sendSpark'))
})

test('gather targets and both players in the shot fit the smallest portrait frame',()=>{
  const gather=from('recruitment').find(a=>a.op==='gather')
  const camera=from('recruitment').filter(a=>a.op==='camera').find(a=>a.ms===5000)
  for(const [w,h] of [[320,568],[390,844],[844,390],[1280,800]]){
    const scale=Math.min(w/148,h/182,Math.max(w/350,h/245))
    function screen(point,camera){
      const zoom=Math.max(scale*camera.zoom/100,w/600,h/400)
      return {x:w/2+(point.x-camera.x)*zoom,y:h/2+(point.y-camera.y)*zoom}
    }
    for(const target of gather.points){
      const point=screen(target,camera)
      assert.ok(point.x>20&&point.x<w-20,target.label+' '+w)
      assert.ok(point.y>40&&point.y<h-94)
    }
    const warm=from('warmup')
    const aim=warm.filter(a=>a.op==='camera').at(-1)
    for(const target of [warm.find(a=>a.op==='court').rim,{x:340,y:232}]){
      const point=screen(target,aim)
      assert.ok(point.x>15&&point.x<w-15)
      assert.ok(point.y>44&&point.y<h-94)
    }
  }
})
