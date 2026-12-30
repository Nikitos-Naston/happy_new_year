import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {cycle,viewport,Walker} from '../src/model.ts'
import {landscape} from '../src/art.ts'
const json=file=>JSON.parse(readFileSync(file,'utf8'))
const cast=json('src/cast.json'), plaza=json('src/plaza.json')

test('each hero has a base and 16 walk cells, specials use square frames',()=>{
  const sheets=json('public/generated/report.json')
  assert.equal(new Set(cast.map(c=>c.id)).size,15)
  for(const {id} of cast){
    const clips=sheets.filter(s=>s.owner===id)
    assert.equal(clips.find(s=>s.clip==='base').frames.length,1)
    const walk=clips.find(s=>s.clip==='walk')
    assert.deepEqual([walk.columns,walk.rows,walk.lw,walk.lh],[4,4,24,32])
    for(const s of clips){
      if(!['walk','base'].includes(s.clip))assert.deepEqual([s.lw,s.lh,s.rows],[48,48,1])
      assert.equal(s.frames.length,s.rows*s.columns)
      assert.ok(s.frames.every(f=>f.clear>0&&f.bounds[2]>0))
    }
  }
})

test('row order, full gait, speed, idle',()=>{
  for(const [row,dx,dy] of [[0,0,1],[1,-1,0],[2,1,0],[3,0,-1]]){
    const p=new Walker({x:0,y:0}), frames=new Set()
    for(let i=0;i<60;i++){
      p.tick(1/60,row,[])
      frames.add(p.frame)
    }
    assert.deepEqual([...frames],[0,1,2,3].map(n=>4*row+n))
    assert.ok(Math.abs(p.x-65*dx)+Math.abs(p.y-65*dy)<1e-6)
    p.tick(.02,undefined,[])
    assert.equal(p.frame,4*row+1)
  }
})

test('world has a clear crossroads and solid borders',()=>{
  const ctx={fillRect(){},translate(){},createRadialGradient:()=>({addColorStop(){}})}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  const {walls,props}=landscape(plaza.width,plaza.height)
  assert.ok(props.length>20)
  for(const dir of [0,1,2,3]){
    const p=new Walker(plaza.spawn)
    for(let i=0;i<250;i++)p.tick(.05,dir,walls)
    assert.ok(Math.abs(p.x-plaza.spawn.x)+Math.abs(p.y-plaza.spawn.y)>200)
    assert.ok(p.x>0&&p.x<plaza.width&&p.y>0&&p.y<plaza.height)
    assert.ok(!p.moving)
  }
})

test('wrap-around selector and viewport',()=>{
  assert.equal(cycle(0,-1,cast.length),14)
  assert.equal(cycle(14,1,cast.length),0)
  for(const [w,h] of [[390,844],[844,390],[1440,900],[1920,1080]]){
    const v=viewport(w,h)
    assert.ok(v.w<=plaza.width&&v.h<=plaza.height)
    assert.ok(Math.abs(v.w*h/w-v.h)<3)
  }
})

test('zoom preserves the full walk texture on desktop and phone',()=>{
  for(const [width,height,expected] of [[1280,800,120],[390,844,120],[844,390,80],[1920,1080,160]]){
    const v=viewport(width,height)
    assert.equal(24*v.canvasWidth/v.w,96)
    assert.equal(32*v.canvasHeight/v.h,128)
    assert.ok(Math.abs(32*height/v.h-expected)<1)
    assert.ok(Math.abs(24*width/v.w-expected*.75)<1)
  }
})
