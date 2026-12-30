import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setImmediate as flush} from 'node:timers/promises'
import {PNG} from 'pngjs'
import {catalog} from '../tools/catalog.mjs'
import {Walker,facing} from '../src/model.ts'
import {Director} from '../src/story/director.ts'
import {cameraFrame,cameraPan} from '../src/story/camera.ts'

test('camera moves below one world pixel and smoothly reaches a clamped waypoint',()=>{
  const map={width:600,height:400}
  for(const view of [{width:596,height:1284},{width:1400,height:756}]){
    const from={x:300.25,y:199.75},to={x:16,y:20}
    const frame=cameraFrame(view,map,from,1)
    assert.equal(frame.x,from.x)
    const close=cameraFrame(view,map,{x:300.4,y:199.75},1)
    assert.equal(close.x,300.4)
    const edge=cameraFrame(view,map,to,1)
    const almost=cameraPan(view,map,from,to,1,.95)
    assert.ok(almost.x>edge.x&&almost.x<from.x)
    assert.ok(almost.y>=edge.y)
    assert.deepEqual(cameraPan(view,map,from,to,1,1),{x:edge.x,y:edge.y})
    const wide=cameraFrame(view,map,to,.15)
    assert.ok(view.width/wide.zoom<=map.width)
    assert.ok(view.height/wide.zoom<=map.height)
    assert.ok(wide.x>=view.width/wide.zoom/2)
  }
})

test('continuing the dialogue leaves the simultaneous camera pan playing',async()=>{
  const button=new AbortController()
  const progress=[]
  let finished=false,lineDone=false
  const scene={id:'intro',next:null,actions:[{op:'parallel',actions:[
    {op:'caption',text:'Диалог'}, {op:'camera',x:10,y:15,ms:600}
  ]},{op:'caption',text:'Следующее действие'}]}
  const director=new Director({scenes:[scene]},{
    reset(){},scene(){},voiceDuration:()=>0,
    async act(action,animate){
      if(action.op==='camera')await animate(action.ms,t=>progress.push(t))
      else if(action.text==='Диалог'){
        await animate(800,undefined,button.signal)
        lineDone=true
      }else finished=true
    }
  })
  const showing=director.start()
  director.tick(100)
  button.abort()
  await flush()
  assert.equal(lineDone,true)
  assert.equal(progress.at(-1),1/6)
  assert.equal(finished,false)
  for(let i=0;i<5;i++)director.tick(100)
  await showing
  assert.equal(progress.at(-1),1)
  assert.equal(finished,true)
})

test('resident walk rows face front, left, right and back and retain the correct idle frame',()=>{
  const body=new Walker({x:10,y:10})
  assert.equal(body.frame,1)
  for(const [dx,dy,row] of [[0,2,0],[-4,1,1],[4,1,2],[-1,-5,3]]){
    body.row=facing(dx,dy,body.row)
    body.moving=false
    assert.equal(body.frame,row*4+1)
    body.phase=2
    body.moving=true
    assert.equal(body.frame,row*4+2)
  }
  assert.equal(facing(0,0,body.row),3)
})

test('all four resident sheets are fully populated and reuse the exact original back rows',()=>{
  const palettes=JSON.parse(readFileSync('art/characters/town-residents/palette.json'))
  const rows=catalog()
  assert.ok(rows.every(row=>!row.error))
  for(const name of Object.keys(palettes)){
    const sheet=PNG.sync.read(readFileSync('public/generated/npc_'+name+'.png'))
    const back=PNG.sync.read(readFileSync('public/media/'+name+'.png'))
    assert.deepEqual([sheet.width,sheet.height],[384,512])
    const stride=sheet.width*128*4
    assert.ok(sheet.data.subarray(3*stride).equals(back.data))
    for(let row=0;row<4;row++)for(let frame=0;frame<4;frame++){
      let opaque=0
      for(let y=0;y<128;y++)for(let x=0;x<96;x++){
        if(sheet.data[((row*128+y)*sheet.width+frame*96+x)*4+3]>127)opaque++
      }
      assert.ok(opaque>1000&&opaque<96*128)
    }
    assert.ok(!sheet.data.subarray(0,stride).equals(sheet.data.subarray(3*stride)))
    assert.ok(!sheet.data.subarray(stride,2*stride).equals(sheet.data.subarray(2*stride,3*stride)))
    assert.ok(rows.some(row=>row.film.textures['npc_'+name]?.frames===16&&
      row.resources.includes('generated/npc_'+name+'.png')))
  }
  for(const id of ['story-01','story-02','story-14']){
    const row=rows.find(entry=>entry.id===id)
    assert.ok(row.film.textures.npc_wanderer)
    assert.ok(!row.resources.includes('media/wanderer.png'))
  }
})
