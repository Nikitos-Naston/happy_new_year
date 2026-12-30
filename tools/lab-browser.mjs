import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'

const server=await createServer({server:{host:'127.0.0.1',port:4173,strictPort:true}})
await server.listen()
let browser
try {
  browser=await chromium.launch()
  for(const mobile of [false,true]){
    const page=await browser.newPage({
      viewport:mobile?{width:390,height:844}:{width:1280,height:800},
      hasTouch:mobile,isMobile:mobile
    })
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    await page.goto('http://127.0.0.1:4173/lab.html')
    await page.waitForFunction(()=>{
      const c=document.querySelector('#game canvas')
      return c && c.getContext('2d').getImageData(20,20,1,1).data[2]>50
    })
    const before=await page.locator('#game canvas').evaluate(c=>c.toDataURL())
    if(mobile){
      const pad=await page.locator('[data-dir="2"]').boundingBox()
      const session=await page.context().newCDPSession(page)
      await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:pad.x+15,y:pad.y+15}]})
      await page.waitForTimeout(300)
      await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    }else{
      await page.keyboard.down('ArrowRight')
      await page.waitForTimeout(300)
      await page.keyboard.up('ArrowRight')
    }
    await page.waitForTimeout(100)
    const after=await page.locator('#game canvas').evaluate(c=>c.toDataURL())
    assert.ok(after!==before,'После ходьбы изображение мира должно измениться')
    const names=new Set()
    for(let i=0;i<15;i++){
      await page.click('#next')
      names.add(await page.textContent('#name'))
    }
    assert.equal(names.size,15)
    await page.click('#inspect')
    await page.waitForFunction(()=>document.querySelector('#info').textContent.includes('_walk.png'))
    await page.click('#forward')
    await page.check('#logical')
    await page.waitForFunction(()=>document.querySelector('#zoom').width===24)
    await page.selectOption('#clip','00_stas_typing')
    await page.waitForFunction(()=>document.querySelector('#zoom').width===48)
    await page.click('#close')
    await page.click('#weather')
    assert.ok(await page.isHidden('#snow'))
    assert.deepEqual(errors,[])
    console.log(mobile?'Сенсорный экран':'Клавиатура','OK')
    await page.close()
  }
} finally {
  await browser?.close()
  await server.close()
}
