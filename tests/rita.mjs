import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setImmediate as flush} from 'node:timers/promises'
import config from '../vite.config.ts'
import {catalog,publicFiles} from '../tools/catalog.mjs'
import {Director} from '../src/story/director.ts'
import {TaskPlan} from '../src/story/task-plan.ts'
import {assignPlan,drawPlan} from '../src/story/task-board.ts'

const rows=catalog()
const row=rows.find(entry=>entry.hero==='13_petrova')
const {film}=row
const scene=id=>film.scenes.find(entry=>entry.id===id)
const script=scene('planning').actions.find(a=>a.op==='taskBoard')
const flatten=actions=>actions.flatMap(a=>[a,...flatten(a.actions??[])])
const clips=['01_arrival','02_chaos','03_investigation','04_planning','05_teamwork','06_rest_task',
  '07_yoga','08_festival','09_spark','10_greeting']

test('the local film and studio contain all ten scenes, the authored subtitles and lamp 13',()=>{
  let middleware
  config.plugins[0].configureServer({middlewares:{use:handler=>middleware=handler}})
  function get(url){
    let result
    middleware({url},{setHeader(){},end(data){result=JSON.parse(data)}},assert.fail)
    return result
  }
  const preview=get('/films/pine-glow.json')
  const studio=get('/__studio.json').find(entry=>entry.hero===film.hero)
  assert.equal(preview.title,'Всё по плану. Почти.')
  assert.equal(preview.lamp,13)
  assert.deepEqual(studio.film,preview)
  assert.deepEqual(preview.scenes.slice(4).map(s=>s.id),['arrival','chaos','investigation','planning',
    'deed','surprise','yoga','festival','spark','finale','greeting'])
  assert.deepEqual(scene('finale'),rows[0].film.scenes.at(-2))
  assert.equal(studio.status,row.status)
  const release=publicFiles(rows)
  assert.equal(release.has('films/pine-glow.json'),row.status==='ready')
  assert.equal(release.has('media/rita_festival.png'),row.status==='ready')
  const assets=publicFiles([{...row,status:'ready'}])
  for(const path of row.resources)assert.ok(assets.has(path),path)

  const authored=JSON.parse(readFileSync('stories/story-13.json','utf8'))
  const recorded=flatten(authored.scenes.flatMap(s=>s.actions)).filter(a=>a.voice)
  assert.deepEqual(recorded.map(a=>a.voice),clips.map(f=>'personal/13_petrova/'+f+'.m4a'))
  const compiled=flatten(preview.scenes.flatMap(s=>s.actions))
  for(const line of recorded)assert.ok(compiled.some(a=>a.text===line.text))
})

test('all twenty wrong matches are reversible and five accepted cards can only finish once',()=>{
  const plan=new TaskPlan(script)
  for(const task of script.tasks){
    for(const worker of script.people.filter(p=>p.actor!==task.actor)){
      assert.equal(plan.assign(task.id,worker.actor),undefined)
      assert.equal(plan.cards.find(card=>card.id===task.id).status,'todo')
    }
    assert.equal(plan.status(task.id,'done'),false)
  }
  for(const task of script.tasks.toReversed()){
    assert.equal(plan.assign(task.id,task.actor),task)
    assert.equal(plan.assign(task.id,task.actor),undefined)
    assert.equal(plan.status(task.id,'later'),false)
    assert.equal(plan.status(task.id,'done'),true)
    assert.equal(plan.status(task.id,'done'),false)
  }
  plan.note('tinsel','Ещё одна гирлянда')
  plan.note('tinsel','Повторная записка')
  assert.equal(plan.status('tinsel','later'),true)
  assert.equal(plan.cards.filter(card=>card.status==='later').length,1)
  assert.deepEqual(plan.pending(),[])
  assert.equal(new TaskPlan(script).pending().length,5)
})

test('the board handles retries, manual assignment, auto-assignment and a fresh start',async t=>{
  function node(tag){
    function find(target,selector){
      const attr=selector.match(/^\[data-(card|worker)="([^"]+)"\]$/)
      if(attr&&target.dataset[attr[1]]===attr[2])return target
      if(selector==='button.plan-card'&&target.tag==='button'&&target.className==='plan-card')return target
      if(selector==='.plan-people button:enabled'&&target.className==='plan-people')
        return target.children.find(child=>!child.disabled)
      for(const child of target.children){
        const result=find(child,selector)
        if(result)return result
      }
    }
    return {
      tag,style:{},dataset:{},children:[],textContent:'',hidden:false,
      append(...children){this.children.push(...children)},
      replaceChildren(...children){this.children=children},
      querySelector(selector){return find(this,selector)},
      setAttribute(){},focus(){this.focused=true},
      getBoundingClientRect(){return {top:0,left:0}}
    }
  }
  globalThis.document={createElement:node}
  t.after(()=>delete globalThis.document)
  const panel=node('section')
  const plan=new TaskPlan(script)
  const completed=[]
  let resume
  const animate=(ms,draw)=>ms===Infinity?new Promise(resolve=>{resume=resolve}):Promise.resolve(draw?.(1))
  const playing=assignPlan(panel,plan,animate,()=>resume(),async actions=>completed.push(actions))
  const first=script.tasks.at(-1)
  panel.querySelector('[data-card="'+first.id+'"]').onclick()
  const wrong=panel.querySelector('[data-worker="organizer"]')
  wrong.onclick()
  assert.match(panel.children.at(-1).children[0].textContent,/лучше справится кто-то другой/)
  assert.equal(plan.pending().length,5)
  assert.equal(panel.querySelector('[data-worker="organizer"]').focused,true)

  panel.querySelector('[data-worker="'+first.actor+'"]').onclick()
  await flush()
  assert.deepEqual(completed,[first.actions])
  assert.equal(plan.cards.find(card=>card.id===first.id).status,'work')
  panel.children.at(-1).children.at(-1).onclick()
  await playing
  assert.deepEqual(completed,[first.actions,...script.tasks.slice(0,-1).map(task=>task.actions)])
  assert.equal(panel.dataset.view,'review')
  assert.equal(plan.pending().length,0)
  drawPlan(panel,new TaskPlan(script),'review')
  assert.equal(panel.children[0].children[0].children.length,6)
})

test('the five job animations lead to the finished plaza and the approved tree pose',async()=>{
  for(const order of [script.tasks,script.tasks.toReversed()]){
    const events=[]
    let plan
    const director=new Director(film,{
      reset(){plan=undefined},scene(id){events.push({op:'scene',id})},voiceDuration:()=>0,
      async act(action,_animate,run){
        events.push(action)
        if(action.op==='taskBoard'){
          plan=new TaskPlan(action)
          for(const task of order){
            assert.ok(plan.assign(task.id,task.actor))
            await run(task.actions)
          }
        }
        if(action.op==='planNote')plan.note(action.id,action.text)
        if(action.op==='planStatus')assert.ok(plan.status(action.id,action.status))
      }
    })
    const running=director.start('planning')
    for(let i=0;i<2000&&events.at(-1)?.op!=='greet';i++){
      director.tick(100)
      await flush()
    }
    await running
    const work=events.slice(events.findIndex(a=>a.op==='scene'&&a.id==='deed'),
      events.findIndex(a=>a.op==='scene'&&a.id==='surprise'))
    const change={
      stage:a=>a.op==='opacity'&&a.id==='instruments'&&a.to===1,
      gifts:a=>a.op==='opacity'&&a.id==='gift_3'&&a.to===1,
      lights:a=>a.op==='opacity'&&a.id==='stage_lights'&&a.to===1,
      drinks:a=>a.op==='opacity'&&a.id==='mug_3'&&a.to===1,
      snow:a=>a.op==='move'&&a.actor==='snowman'&&a.y===330
    }
    for(const [id,reached] of Object.entries(change)){
      const world=work.findIndex(reached)
      const card=work.findIndex(a=>a.op==='planStatus'&&a.id===id&&a.status==='done')
      assert.ok(world>=0&&world<card,id)
    }
    const festival=scene('festival').actions
    for(const id of ['stage_lights','gift_3','mug_3','instruments']){
      assert.ok(festival.some(a=>a.op==='prop'&&a.id===id&&a.opacity===1),id)
    }
    assert.equal(festival.find(a=>a.op==='companion'&&a.actor==='snowman').y,330)
    const yoga=events.find(a=>a.op==='animate'&&a.name==='yoga')
    assert.ok(yoga.hold)
    assert.equal(film.textures['13_petrova_yoga'].frames,6)
    assert.equal(Math.floor(yoga.ms*yoga.fps/1000),3)
    assert.ok(events.some(a=>a.op==='breath'))
    assert.ok(events.some(a=>a.op==='sendSpark'))
    assert.ok(events.some(a=>a.op==='light'))
    assert.equal(events.at(-1).closing,'С Новым 2027 годом, Рита!')
  }
})

test('the interview markers fit portrait and landscape with clear routes to the workers',()=>{
  const action=scene('investigation').actions.find(a=>a.op==='gather')
  const camera=scene('investigation').actions.find(a=>a.op==='parallel').actions[1].actions.at(-1)
  const map=film.locations.rita_festival
  assert.equal(action.points.length,5)
  assert.equal(new Set(action.points.map(p=>p.recipient)).size,5)
  for(const [w,h] of [[320,568],[390,844],[844,390],[1280,800]]){
    const scale=Math.min(w/148,h/182,Math.max(w/350,h/245))
    const z=Math.max(scale*camera.zoom/100,w/map.width,h/map.height)
    for(const point of action.points){
      const x=w/2+(point.x-camera.x)*z
      const y=h/2+(point.y-camera.y)*z
      assert.ok(x>=30&&x<=w-30&&y>=60&&y<=h-60,point.recipient+' '+w+'×'+h)
    }
  }
  for(const wall of map.walls){
    assert.ok(wall.minX>action.area.maxX||wall.minY>action.area.maxY||
      wall.maxX<action.area.minX||wall.maxY<action.area.minY)
  }
})
