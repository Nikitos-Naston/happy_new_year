import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {existsSync} from 'node:fs'
import {continueLabel,readingPages,readingTime} from '../src/story/reading.ts'
import {resolve,sep} from 'node:path'
import {standalone} from './standalone.mjs'
import {catalog} from './catalog.mjs'
import {saveFailure,watchPage} from './browser-diagnostics.mjs'

// Playwright serves only local dist files, including when localhost ports are unavailable.
const base='https://local.test/hello-kind-world/'
const root=resolve('dist')+sep
const rows=catalog()
const draft=rows.find(r=>r.status==='draft'&&!r.localPreview)
const episode=rows.find(r=>r.id==='story-01').film
const demo=rows.find(r=>r.status==='demo').film
function lines(actions){
  return actions.flatMap(a=>['say','caption'].includes(a.op)&&!a.bubble?[a.text]:lines(a.actions??[]))
}
async function advanceReading(page,text){
  const subtitles=page.locator('#subtitles.reading:not([hidden])')
  for(const part of readingPages(text)){
    const line=subtitles.getByText(part.trim(),{exact:true})
    await line.waitFor()
    await subtitles.getByRole('button',{name:continueLabel,exact:true}).click()
    // The reader ignores repeated presses within 340 ms.
    await page.waitForTimeout(350)
  }
}
async function readScene(page,film,id,from=0){
  for(const line of lines(film.scenes.find(scene=>scene.id===id).actions).slice(from)){
    await advanceReading(page,line)
  }
}
async function advancePanel(page,line,button,text,lastLabel){
  const parts=readingPages(text)
  for(const [index,part] of parts.entries()){
    await page.locator('#'+line).and(page.getByText(part.trim(),{exact:true})).waitFor()
    const name=index===parts.length-1?lastLabel:continueLabel
    await page.locator('#'+button).and(page.getByRole('button',{name,exact:true})).click()
    await page.waitForTimeout(350)
  }
}
// On desktop the pad is hidden by CSS even while keyboard input is active.
const controlsActive=page=>page.locator('#pad:not([hidden])').waitFor({state:'attached'})
async function holdKeyUntil(page,key,complete){
  await controlsActive(page)
  await page.keyboard.down(key)
  try{await complete()}finally{await page.keyboard.up(key)}
}
let browser,active
async function openFilm(key,mobile){
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:800},isMobile:mobile,hasTouch:mobile})
  active=watchPage(page,key,mobile)
  const file=key+'.html'
  const standaloneHTML=rows.find(row=>row.publicId===key)?.status==='draft'?standalone(key):undefined
  await page.route('**/*',route=>{
    const url=route.request().url()
    if(!url.startsWith(base))return route.abort()
    if(standaloneHTML&&url===base+file)return route.fulfill({contentType:'text/html',body:standaloneHTML})
    const path=resolve(root,url.slice(base.length).split('?')[0]||'index.html')
    if(!path.startsWith(root)||!existsSync(path))return route.fulfill({status:404,body:''})
    return route.fulfill({path})
  })
  if(key!=='demo')await page.goto(base+(standaloneHTML?file:'?story='+key))
  return page
}
async function finishFilm(page){
  assert.deepEqual(active.errors,[])
  console.log(active.mode,active.story,'✓')
  await page.close()
  active=undefined
}
try{
  browser=await chromium.launch({executablePath:process.env.HKW_BROWSER||undefined})
  for(const mobile of [false,true]){
    const page=await openFilm('demo',mobile)
    for(const query of ['', '?story=missing','?story=01_khvostov','?story=demo&story=demo',...(draft?['?story='+draft.publicId]:[])]){
      await page.goto(base+query)
      await page.getByText(/персональную ссылку/).waitFor()
      assert.equal(await page.locator('#studio,#catalog,#name').count(),0)
      assert.ok(await page.isHidden('#begin'))
    }
    await page.goto(base+'?story=demo')
    await page.click('#begin')
    const scene=id=>page.locator('#screen[data-scene="'+id+'"]').waitFor({state:'attached'})
    const advanceLines=async id=>{
      for(const line of lines(demo.scenes.find(s=>s.id===id).actions)){
        await advanceReading(page,line)
      }
    }
    await scene('intro')
    assert.equal(await page.getAttribute('#screen','data-location'),'city')
    assert.ok(await page.isVisible('#snowfall'))
    if(!mobile){
      const firstPage=readingPages(lines(demo.scenes.find(s=>s.id==='intro').actions)[0])[0].trim()
      const subtitle=page.locator('#subtitles.reading').getByText(firstPage,{exact:true})
      await subtitle.waitFor()
      await page.waitForTimeout(readingTime(firstPage)+250)
      assert.ok(await subtitle.isVisible(),'The first subtitle must stay visible until Continue is pressed')
    }
    await advanceLines('intro')
    await scene('intro-office')
    assert.equal(await page.getAttribute('#screen','data-location'),'office')
    assert.ok(await page.isHidden('#snowfall'))
    await advanceLines('intro-office')
    await scene('intro-street')
    assert.equal(await page.getAttribute('#screen','data-location'),'alley')
    assert.ok(await page.isVisible('#snowfall'))
    await advanceLines('intro-street')
    await scene('intro-tree')
    assert.equal(await page.getAttribute('#screen','data-location'),'plaza')
    assert.equal(await page.getAttribute('#screen','data-lights'),'0')
    await advanceLines('intro-tree')
    await page.locator('#storyTitle').waitFor()
    assert.equal(await page.textContent('#storyTitle'),demo.title)
    await scene('arrival')
    assert.ok(await page.isHidden('#storyTitle'))
    await page.click('#answers button')
    await scene('adventure')
    await page.getByRole('button',{name:mobile?'Укрыть книгу':'Стряхнуть снег'}).click()
    await page.getByText(mobile?'Найдём для неё сухое место.':'Снежинки разлетелись!').waitFor()
    await page.click('#answers button')
    await scene('deed')
    if(mobile)await page.tap('.object:enabled')
    else{
      await page.keyboard.down('ArrowRight')
      await page.waitForTimeout(140)
      await page.keyboard.up('ArrowRight')
      await page.getByRole('button',{name:'Пропустить'}).click()
    }
    await page.getByText(/Книга в тепле/).waitFor()
    await page.click('#answers button')
    await scene('spark')
    await page.click('#answers button')
    await scene('finale')
    await page.locator('[data-lights="13"]').waitFor({state:'attached'})
    await page.locator('[data-lights="14"]').waitFor({state:'attached'})
    await page.click('#answers button')
    await page.locator('#end').waitFor()
    await page.click('#again')
    await scene('intro')
    assert.ok(await page.isHidden('#end'))
    assert.equal(await page.getAttribute('#screen','data-lights'),'0')
    await finishFilm(page)

    const film=await openFilm(episode.publicId,mobile)
    await film.click('#begin')
    const episodeScene=async (id,count)=>{
      await film.locator('#screen[data-scene="'+id+'"]').waitFor({state:'attached'})
      for(const line of lines(episode.scenes.find(s=>s.id===id).actions).slice(0,count)){
        await advanceReading(film,line)
      }
    }
    for(const id of ['intro','intro-office','intro-street','intro-tree'])await episodeScene(id)
    await film.getByText('Дорога к звёздам',{exact:true}).waitFor()
    await episodeScene('arrival')
    await episodeScene('adventure',1)
    await film.locator('#screen[data-scene="adventure"][data-action="control"]').waitFor({state:'attached'})
    await controlsActive(film)
    if(mobile)await film.locator('#answers').getByRole('button',{name:'Пропустить',exact:true}).tap()
    else await holdKeyUntil(film,'ArrowUp',()=>film.locator('#pad[hidden]')
      .waitFor({state:'attached',timeout:6000}))
    await film.locator('#screen[data-scene="adventure"][data-action="camera"]').waitFor({state:'attached'})
    const obstacle=lines(episode.scenes.find(s=>s.id==='adventure').actions)[1]
    assert.match(obstacle,/^Но на пути оказался/)
    await advanceReading(film,obstacle)
    await episodeScene('deed',1)
    await film.getByText('0/3',{exact:true}).waitFor()
    assert.equal(await film.getAttribute('#screen','data-prop'),'bridge_broken')
    if(mobile){
      for(const [i,index] of [2,0,1].entries()){
        await controlsActive(film)
        await film.tap('#pickup-'+index)
        await film.getByText((i+1)+'/3',{exact:true}).waitFor()
      }
      await film.getByText('Восстановить мост',{exact:true}).tap()
    }else await film.locator('#answers').getByRole('button',{name:'Пропустить',exact:true}).click()
    await film.locator('#screen[data-prop="bridge_repaired"]').waitFor({state:'attached'})
    await advanceReading(film,lines(episode.scenes.find(s=>s.id==='deed').actions)[1])
    await film.locator('#screen[data-action="spark"][data-scene="deed"]').waitFor({state:'attached'})
    await episodeScene('spark')
    await film.locator('#screen[data-lights="13"]').waitFor({state:'attached'})
    await film.locator('#screen[data-lights="14"]').waitFor({state:'attached'})
    await episodeScene('finale')
    await film.getByText('С Новым 2027 годом, Саша! =)',{exact:true}).waitFor()
    const greeting=episode.scenes.at(-1).actions.at(-1).text
    assert.equal(await film.getAttribute('#message','data-text'),greeting)
    await advancePanel(film,'message','continueStory',greeting,'К общей фотографии')
    await film.locator('#screen[data-team="15"]').waitFor({state:'attached'})
    await advanceReading(film,episode.closing.invitation)
    await film.locator('#postcard').waitFor()
    await film.locator('#closingLetter').waitFor()
    if(mobile)await film.setViewportSize({width:844,height:390})
    await advancePanel(film,'letterText','continueLetter',episode.closing.message,'К открытке')
    await film.locator('#postcardActions').waitFor()
    assert.equal(await film.locator('#postcard canvas').evaluate(canvas=>canvas.width),1312)
    assert.equal(await film.locator('#postcard canvas').evaluate(canvas=>canvas.height),1588)
    const download=film.waitForEvent('download')
    await film.getByRole('link',{name:'Сохранить фотографию'}).click()
    assert.equal((await download).suggestedFilename(),'hello-kind-world-2027.png')
    await film.getByRole('button',{name:'Посмотреть ещё раз'}).click()
    await film.locator('#screen[data-scene="intro"][data-lights="0"]').waitFor({state:'attached'})
    assert.ok(await film.isHidden('#progress'))
    await finishFilm(film)

    const bus=await openFilm('silver-moon',mobile)
    await bus.click('#begin')
    const transit=rows.find(r=>r.id==='story-02').film
    for(const s of transit.scenes.slice(0,7)){
      for(const line of lines(s.actions))await advanceReading(bus,line)
    }
    await bus.getByText('0/3',{exact:true}).waitFor()
    assert.equal(await bus.getAttribute('#screen','data-vehicle'),'off')
    if(mobile){
      for(const [i,name] of ['Модуль управления','Модуль связи','Модуль движения'].entries()){
        await bus.getByRole('button',{name}).tap()
        await bus.getByText((i+1)+'/3',{exact:true}).waitFor()
      }
    }else await bus.click('#skipModules')
    await bus.locator('#bubble').waitFor()
    assert.equal(await bus.textContent('#bubble'),'Аминь!')
    assert.equal(await bus.getAttribute('#screen','data-vehicle'),'power')
    await bus.locator('#answers').getByRole('button',{name:continueLabel,exact:true}).click()
    for(const state of ['open','close','gone'])
      await bus.locator('#screen[data-vehicle="'+state+'"]').waitFor({state:'attached'})
    await readScene(bus,transit,'spark')
    for(const n of [13,14])await bus.locator('#screen[data-lights="'+n+'"]').waitFor({state:'attached'})
    await readScene(bus,transit,'finale')
    await bus.getByText('С Новым 2027 годом, Витя!',{exact:true}).waitFor()
    assert.equal(await bus.getAttribute('#message','data-text'),transit.scenes.at(-1).actions.at(-1).text)
    await bus.click('#replay')
    await bus.locator('#screen[data-scene="intro"][data-lights="0"]').waitFor({state:'attached'})
    assert.equal(await bus.getAttribute('#screen','data-vehicle'),null)
    assert.ok(await bus.isHidden('#modules')&&await bus.isHidden('#bubble'))
    await finishFilm(bus)

    const festival=await openFilm('cocoa-night',mobile)
    await festival.click('#begin')
    const third=rows.find(r=>r.id==='story-03').film
    for(const scene of third.scenes.slice(0,7)){
      for(const line of lines(scene.actions))await advanceReading(festival,line)
    }
    await festival.getByText(/Кому поручить восстановить освещение/).waitFor()
    if(mobile){
      await festival.getByRole('button',{name:'Организатор',exact:true}).tap()
      await festival.getByText(/Попробуй поручить/).waitFor()
      for(const name of ['Инженер','Музыкант','Организатор']){
        await festival.getByRole('button',{name,exact:true}).tap()
      }
    }else await festival.getByRole('button',{name:'Пропустить',exact:true}).click()
    await festival.getByText('Релиз успешно завершён',{exact:true}).waitFor()
    await readScene(festival,third,'spark')
    await festival.getByText('Не беспокоить',{exact:true}).waitFor()
    await festival.locator('#cutaway').waitFor()
    await festival.locator('#screen[data-lights="14"]').waitFor({state:'attached'})
    await readScene(festival,third,'finale')
    await festival.getByText('Алоха, Костя! С Новым 2027 годом!',{exact:true}).waitFor()
    assert.ok(await festival.isVisible('#greetingWave'))
    await festival.click('#replay')
    await festival.locator('#screen[data-scene="intro"][data-lights="0"]').waitFor({state:'attached'})
    assert.ok(await festival.isHidden('#movieNotice')&&await festival.isHidden('#cutaway'))
    await finishFilm(festival)

    const classroom=await openFilm('winter-lace',mobile)
    await classroom.click('#begin')
    const fourth=rows.find(r=>r.id==='story-04').film
    for(const scene of fourth.scenes.slice(0,6)){
      if(scene.id==='arrival'){
        await classroom.getByText('Первый Hello, World!',{exact:true}).waitFor()
        await classroom.locator('#screen[data-location="coding_classroom"]').waitFor({state:'attached'})
        assert.ok(await classroom.isHidden('#snowfall'))
      }
      for(const line of lines(scene.actions)){
        await advanceReading(classroom,line)
      }
    }
    const command=name=>classroom.getByRole('button',{name,exact:true})
    const run=command('Запустить')
    await run.waitFor()
    assert.ok(await run.isDisabled())
    if(mobile){
      for(const name of ['open(gift)','moveTo(gift)','spawn(snowman)','Запустить'])await command(name).tap()
      await classroom.getByText('Попробуй изменить порядок команд.',{exact:true}).waitFor()
      assert.ok(await run.isDisabled())
      await classroom.setViewportSize({width:844,height:390})
      for(const name of ['spawn(snowman)','moveTo(gift)','open(gift)','Запустить'])await command(name).tap()
    }else await command('Пропустить').click()
    await classroom.locator('#screen[data-scene="deed"][data-prop="classroom_gift_open"]').waitFor({state:'attached'})
    for(const id of ['deed','spark']){
      for(const line of lines(fourth.scenes.find(s=>s.id===id).actions))await advanceReading(classroom,line)
    }
    await classroom.locator('#screen[data-scene="finale"][data-lights="14"]').waitFor({state:'attached'})
    await readScene(classroom,fourth,'finale')
    await classroom.getByText('С Новым 2027 годом, Саша!',{exact:true}).waitFor()
    assert.equal(await classroom.textContent('#signature'),'Твой коллега, Никита')
    await finishFilm(classroom)

    const dinner=await openFilm('snow-trail',mobile)
    await dinner.click('#begin')
    const fifth=rows.find(r=>r.id==='story-05').film
    for(const scene of fifth.scenes.slice(0,7)){
      if(scene.id==='arrival')await dinner.getByText('Тёплый ужин',{exact:true}).waitFor()
      if(scene.id==='adventure'){
        await dinner.locator('#screen[data-location="cozy_cafe"]').waitFor({state:'attached'})
        assert.ok(await dinner.isHidden('#snowfall'))
      }
      for(const line of lines(scene.actions)){
        await advanceReading(dinner,line)
      }
    }
    const progress=count=>dinner.locator('#progress').filter({hasText:count+'/3'}).waitFor()
    await progress(0)
    if(mobile){
      for(const [i,name] of ['Дом','Мастерская','Пост охраны'].entries()){
        if(i===1)await dinner.setViewportSize({width:844,height:390})
        await controlsActive(dinner)
        await dinner.getByRole('button',{name,exact:true}).tap()
        await progress(i+1)
      }
      await dinner.getByRole('button',{name:'Завершить доставку'}).tap()
    }else{
      await holdKeyUntil(dinner,'ArrowLeft',()=>dinner.waitForTimeout(780))
      await holdKeyUntil(dinner,'ArrowUp',()=>progress(1))
      await dinner.getByRole('button',{name:'Пропустить',exact:true}).click()
      await progress(3)
    }
    await readScene(dinner,fifth,'spark')
    await dinner.locator('#screen[data-scene="finale"][data-lights="14"]').waitFor({state:'attached'})
    await readScene(dinner,fifth,'finale')
    await dinner.getByText('С Новым 2027 годом, Лёша!',{exact:true}).waitFor()
    assert.equal(await dinner.textContent('#signature'),'Твой коллега, Никита')
    await finishFilm(dinner)

    const mountain=await openFilm('small-comet',mobile)
    await mountain.click('#begin')
    const sixth=rows.find(r=>r.id==='story-06').film
    for(const scene of sixth.scenes.slice(0,6)){
      if(scene.id==='arrival')await mountain.getByText('Самая высокая звезда',{exact:true}).waitFor()
      for(const line of lines(scene.actions)){
        await advanceReading(mountain,line)
      }
    }
    const mountainButton=name=>mountain.getByRole('button',{name,exact:true})
    if(mobile){
      await mountainButton('● Сфера').tap()
      await mountain.getByText(/Попробуй другой вариант/).waitFor()
      for(const name of ['◆ Кристалл','● Сфера','✦ Искорка'])await mountainButton(name).tap()
    }else await mountainButton('Пропустить').click()
    const climbing=lines(sixth.scenes.find(scene=>scene.id==='deed').actions)[0]
    await advanceReading(mountain,climbing)
    if(mobile){
      await mountain.setViewportSize({width:844,height:390})
      for(const name of ['◆ Каменный выступ','● Левый уступ','◆ Выступ у гребня'])await mountainButton(name).tap()
    }else await mountainButton('Пропустить').click()
    await readScene(mountain,sixth,'spark')
    await mountain.locator('#screen[data-scene="spark"][data-action="spark"]').waitFor({state:'attached'})
    await mountain.locator('#screen[data-scene="finale"][data-lights="14"]').waitFor({state:'attached'})
    await readScene(mountain,sixth,'finale')
    await mountain.getByText('С Новым 2027 годом, Стёпа! К новым вершинам!',{exact:true}).waitFor()
    assert.equal(await mountain.textContent('#signature'),'Твой коллега, Никита')
    await finishFilm(mountain)

    const clock=await openFilm('misty-pine',mobile)
    await clock.click('#begin')
    const seventh=rows.find(r=>r.id==='story-07').film
    for(const scene of seventh.scenes.slice(0,6)){
      if(scene.id==='arrival')await clock.getByText('За минуту до полуночи',{exact:true}).waitFor()
      for(const line of lines(scene.actions)){
        await advanceReading(clock,line)
      }
    }
    const clockButton=name=>clock.getByRole('button',{name,exact:true})
    await clock.getByText(/Шестерня задаёт движение/i).waitFor()
    assert.ok(await clock.isHidden('#snowfall'))
    if(mobile){
      await clockButton('Шестерня стрелок').tap()
      await clock.getByText(/Попробуй другой вариант/).waitFor()
      await clock.setViewportSize({width:844,height:390})
      for(const name of ['Ведущая шестерня','Передаточная шестерня','Шестерня стрелок'])await clockButton(name).tap()
    }else await clockButton('Пропустить').click()
    await clock.getByText(/^Оказалось, что вовсе не нужно менять весь механизм/).waitFor()
    await readScene(clock,seventh,'deed')
    await clock.locator('#screen[data-scene="spark"][data-action="rotate"]').waitFor({state:'attached'})
    await readScene(clock,seventh,'spark')
    await clock.locator('#screen[data-scene="spark"][data-action="spark"]').waitFor({state:'attached'})
    await clock.locator('#screen[data-scene="finale"][data-lights="14"]').waitFor({state:'attached'})
    await readScene(clock,seventh,'finale')
    await clock.getByText('С Новым 2027 годом, Сергей!',{exact:true}).waitFor()
    assert.equal(await clock.textContent('#signature'),'Твой коллега, Никита')
    await finishFilm(clock)

    const park=await openFilm('warm-lantern',mobile)
    await park.click('#begin')
    const eighth=rows.find(r=>r.id==='story-08').film
    for(const scene of eighth.scenes.slice(0,6)){
      if(scene.id==='arrival')await park.getByText('Пять минут тишины',{exact:true}).waitFor()
      if(scene.id==='adventure'){
        await park.getByText(readingPages(lines(scene.actions)[0])[0].trim(),{exact:true}).waitFor()
        await park.locator('#screen[data-scene="adventure"][data-action="animate"]').waitFor({state:'attached'})
      }
      for(const line of lines(scene.actions)){
        await advanceReading(park,line)
      }
    }
    const invited=count=>park.locator('#progress').filter({hasText:count+'/3'}).waitFor()
    await invited(0)
    if(mobile){
      for(const [index,name] of ['Позвать справа','Позвать с тропинки','Позвать слева'].entries()){
        if(index===1)await park.setViewportSize({width:844,height:390})
        await controlsActive(park)
        await park.getByRole('button',{name,exact:true}).tap()
        await invited(index+1)
      }
      await park.getByRole('button',{name:'Посидеть вместе'}).tap()
    }else{
      await park.getByRole('button',{name:'Пропустить',exact:true}).click()
      await invited(3)
    }
    for(const id of ['deed','spark']){
      for(const line of lines(eighth.scenes.find(s=>s.id===id).actions))await advanceReading(park,line)
    }
    await park.locator('#screen[data-scene="spark"][data-action="spark"]').waitFor({state:'attached'})
    assert.ok(await park.isHidden('#subtitles'))
    await park.locator('#screen[data-scene="finale"][data-lights="14"]').waitFor({state:'attached'})
    await readScene(park,eighth,'finale')
    await park.getByText('С Новым 2027 годом, Женя!',{exact:true}).waitFor()
    assert.ok(await park.isVisible('#greetingBadge.steaming'))
    assert.equal(await park.textContent('#signature'),'Твой коллега, Никита')
    await finishFilm(park)

    const chain=await openFilm('blue-scarf',mobile)
    await chain.click('#begin')
    const ninth=rows.find(r=>r.id==='story-09').film
    for(const scene of ninth.scenes.slice(0,5)){
      if(scene.id==='arrival')await chain.getByText('Цепочка добра',{exact:true}).waitFor()
      for(const line of lines(scene.actions)){
        await advanceReading(chain,line)
      }
    }
    for(const line of lines(ninth.scenes.find(s=>s.id==='adventure').actions).slice(0,2)){
      await advanceReading(chain,line)
    }
    const collected=count=>chain.locator('#progress').filter({hasText:count+'/3'}).waitFor()
    await collected(0)
    if(mobile){
      for(const [index,pickup] of [2,0,1].entries()){
        if(index===1)await chain.setViewportSize({width:844,height:390})
        await controlsActive(chain)
        await chain.tap('#pickup-'+pickup)
        await collected(index+1)
      }
      await chain.getByRole('button',{name:'Передать подарки'}).tap()
    }else{
      await holdKeyUntil(chain,'ArrowLeft',()=>collected(1))
      await chain.getByRole('button',{name:'Пропустить',exact:true}).click()
    }
    await chain.getByText('Спасибо тебе большое! Ты меня очень выручил',{exact:true}).waitFor()
    await readScene(chain,ninth,'adventure',2)
    await chain.locator('#screen[data-scene="deed"][data-action="rotate"]').waitFor({state:'attached'})
    const chainDeedLines=lines(ninth.scenes.find(s=>s.id==='deed').actions)
    await advanceReading(chain,chainDeedLines[0])
    await chain.locator('#screen[data-scene="deed"][data-location="plaza"]').waitFor({state:'attached'})
    await readScene(chain,ninth,'deed',1)
    await readScene(chain,ninth,'spark')
    await chain.locator('#screen[data-scene="spark"][data-action="spark"]').waitFor({state:'attached'})
    await chain.locator('#screen[data-scene="finale"][data-lights="14"]').waitFor({state:'attached'})
    await readScene(chain,ninth,'finale')
    await chain.getByText('С Новым 2027 годом, Вадим!',{exact:true}).waitFor()
    await finishFilm(chain)

    const fair=await openFilm('star-bridge',mobile)
    await fair.click('#begin')
    const tenth=rows.find(r=>r.id==='story-10').film
    const fairScene=id=>tenth.scenes.find(s=>s.id===id)
    const press=label=>{
      const button=fair.getByRole('button',{name:label,exact:true})
      return mobile?button.tap():button.click()
    }
    const advance=async actions=>{
      for(const line of lines(actions)){
        await advanceReading(fair,line)
      }
    }
    for(const scene of tenth.scenes.slice(0,6)){
      if(scene.id==='arrival')await fair.getByText(tenth.title,{exact:true}).waitFor()
      await advance(scene.actions)
    }
    await fair.locator('#fieldNotes').waitFor()
    const interview=fairScene('adventure').actions.find(a=>a.op==='gather')
    if(mobile){
      for(const index of [1,2,0]){
        await controlsActive(fair)
        await press(interview.points[index].label)
        await advance(interview.points[index].actions)
        const label=interview.landmarks.find(l=>l.icon===interview.points[index].icon).label
        await fair.locator('#fieldNotes').getByAltText(label,{exact:true}).waitFor()
      }
      await press('Посмотреть карту')
    }else{
      await holdKeyUntil(fair,'ArrowDown',()=>fair.getByText('Я просто хотел найти горячий чай. Уже весь город обошёл!',{exact:true}).waitFor())
      await advance(interview.points[2].actions)
      await press('Пропустить')
    }
    await advance(fairScene('design').actions)
    if(mobile)await fair.setViewportSize({width:844,height:390})
    const puzzle=fair.locator('#signWorkshop')
    const select=label=>{
      const button=puzzle.getByRole('button',{name:label,exact:true})
      return mobile?button.tap():button.click()
    }
    await controlsActive(fair)
    await press('Левый')
    await select('Горячий чай')
    await select('Вправо')
    await select('Проверить')
    await puzzle.getByText(/значок подсвеченного места/).waitFor()
    await select('Каток')
    await select('Влево')
    await select('Проверить')
    await fair.locator('#progress').filter({hasText:'1/3'}).waitFor()
    await controlsActive(fair)
    await press('Верхний')
    if(mobile){
      await select('Почта Деда Мороза')
      await select('Вверх')
      await select('Проверить')
      await fair.locator('#progress').filter({hasText:'2/3'}).waitFor()
      await controlsActive(fair)
      await press('Правый')
      await select('Горячий чай')
      await select('Вправо')
      await select('Проверить')
      await press('Посмотреть, что изменилось')
    }else await select('Пропустить')
    for(const id of ['deed','resolution','spark'])await advance(fairScene(id).actions)
    await fair.locator('#screen[data-scene="finale"][data-lights="14"]').waitFor({state:'attached'})
    await readScene(fair,tenth,'finale')
    await fair.getByText('С Новым 2027 годом, Влад!',{exact:true}).waitFor()
    await fair.click('#replay')
    await fair.locator('#screen[data-scene="intro"][data-lights="0"]').waitFor({state:'attached'})
    assert.ok(await fair.isHidden('#fieldNotes')&&await fair.isHidden('#signWorkshop'))
    await finishFilm(fair)

    const baikal=await openFilm('snowy-path',mobile)
    await baikal.click('#begin')
    const eleventh=rows.find(r=>r.id==='story-11').film
    const baikalScene=id=>eleventh.scenes.find(s=>s.id===id)
    const readBaikal=async scene=>{
      for(const line of lines(scene.actions)){
        await advanceReading(baikal,line)
      }
    }
    for(const scene of eleventh.scenes.slice(0,7)){
      if(scene.id==='arrival'){
        await baikal.getByText(eleventh.title,{exact:true}).waitFor()
        await baikal.locator('#stormfall.active').waitFor({state:'attached'})
      }
      await readBaikal(scene)
    }
    const pressBaikal=name=>{
      const target=baikal.getByRole('button',{name,exact:true})
      return mobile?target.tap():target.click()
    }
    await baikal.getByText('Иди к первому указателю вдоль столбов.',{exact:true}).waitFor()
    if(mobile){
      await pressBaikal('Пропустить')
      await baikal.getByText('Перейди по мостику и поднимись к станции.',{exact:true}).waitFor()
    }else{
      await holdKeyUntil(baikal,'ArrowUp',()=>baikal.getByText('Перейди по мостику и поднимись к станции.',{exact:true}).waitFor())
    }
    await pressBaikal('Пропустить')
    await readBaikal(baikalScene('diagnosis'))
    await baikal.getByText(/Питание не работает/).waitFor()
    assert.ok(await baikal.locator('#stormfall.active').count()===0)
    if(mobile){
      await baikal.setViewportSize({width:844,height:390})
      await pressBaikal('Повернуть антенну')
      await baikal.getByText(/Антенну проверим после включения/).waitFor()
      for(const name of ['Включить резервный аккумулятор','Резерв → блок питания → связь',
        'В узел связи','Передатчик','К соснам']){
        await pressBaikal(name)
      }
      await baikal.locator('#progress').filter({hasText:'Сигнал ▰▱▱▱'}).waitFor()
      await pressBaikal('Над открытым озером')
    }else await pressBaikal('Пропустить')
    await readBaikal(baikalScene('deed'))
    await baikal.getByText('Соединение установлено',{exact:true}).waitFor()
    await readBaikal(baikalScene('connection'))
    await baikal.locator('#screen[data-scene="resolution"][data-location="baikal_overlook"]').waitFor({state:'attached'})
    assert.equal(await baikal.locator('#stormfall.active').count(),0)
    await readBaikal(baikalScene('resolution'))
    await readBaikal(baikalScene('spark'))
    await baikal.locator('#screen[data-scene="finale"][data-lights="14"]').waitFor({state:'attached'})
    await readBaikal(baikalScene('finale'))
    await baikal.getByText('С Новым 2027 годом, Данил!',{exact:true}).waitFor()
    await baikal.click('#replay')
    await baikal.locator('#screen[data-scene="intro"][data-lights="0"]').waitFor({state:'attached'})
    assert.equal(await baikal.locator('#stormfall.active').count(),0)
    await finishFilm(baikal)

    const party=await openFilm('frost-bell',mobile)
    await party.click('#begin')
    const twelfth=rows.find(r=>r.id==='story-12').film
    const partyScene=id=>twelfth.scenes.find(s=>s.id===id)
    const readParty=async actions=>{
      for(const line of lines(actions)){
        await advanceReading(party,line)
      }
    }
    const partyButton=name=>{
      const target=party.getByRole('button',{name,exact:true})
      return mobile?target.tap():target.click()
    }
    for(const scene of twelfth.scenes){
      if(scene.id==='meeting')break
      if(scene.id==='arrival')await party.getByText(twelfth.title,{exact:true}).waitFor()
      await readParty(scene.actions)
    }
    const meetingActions=partyScene('meeting').actions
    const guestSelection=meetingActions.findIndex(action=>action.op==='gather')
    assert.ok(guestSelection>=0)
    const meeting=meetingActions[guestSelection]
    await readParty(meetingActions.slice(0,guestSelection))
    const guestProgress=party.locator('#progress:not([hidden])')
    await guestProgress.getByText('0/3',{exact:true}).waitFor()
    if(mobile){
      for(const [count,index] of [1,2,0].entries()){
        await controlsActive(party)
        await partyButton(meeting.points[index].label)
        await readParty(meeting.points[index].actions)
        await guestProgress.getByText((count+1)+'/3',{exact:true}).waitFor()
      }
      await partyButton(meeting.confirm)
    }else await partyButton('Пропустить')
    await readParty(meetingActions.slice(guestSelection+1))
    for(const id of ['preparation','adventure'])await readParty(partyScene(id).actions)
    const play=party.locator('#boardPlay[data-mode="play"]')
    await play.waitFor()
    if(mobile){
      for(const name of ['Бросить кубик','Помочь на мосту','Бросить кубик','Бросить кубик',
        'Поделиться фонарём','Бросить кубик','Отправить карточку помощи']){
        if(name==='Поделиться фонарём')await party.setViewportSize({width:844,height:390})
        await partyButton(name)
      }
    }else{
      await partyButton('Бросить кубик')
      await play.locator('button:text-is("Бросить кубик"):disabled').waitFor()
      await partyButton('Пропустить партию')
    }
    await party.getByText('Победа! Вместе',{exact:true}).waitFor()
    for(const id of ['victory','resolution','departure','spark'])await readParty(partyScene(id).actions)
    await party.locator('#screen[data-scene="finale"][data-lights="14"]').waitFor({state:'attached'})
    await readParty(partyScene('finale').actions)
    await party.getByText('С Новым 2027 годом, Лёша!',{exact:true}).waitFor()
    await party.click('#replay')
    await party.locator('#screen[data-scene="intro"][data-lights="0"]').waitFor({state:'attached'})
    assert.ok(await party.isHidden('#boardPlay'))
    await finishFilm(party)
  }
  for(const mobile of [false,true]){
    const rita=await openFilm('pine-glow',mobile)
    await rita.click('#begin')
    const film=rows.find(row=>row.hero==='13_petrova').film
    const scene=id=>film.scenes.find(scene=>scene.id===id)
    const advance=async actions=>{
      for(const line of lines(actions)){
        await advanceReading(rita,line)
      }
    }
    const button=name=>{
      const target=rita.getByRole('button',{name,exact:true})
      return mobile?target.tap():target.click()
    }
    for(const entry of film.scenes.slice(0,7)){
      if(entry.id==='arrival')await rita.getByText(film.title,{exact:true}).waitFor()
      await advance(entry.actions)
    }
    const gather=scene('investigation').actions.find(a=>a.op==='gather')
    await rita.locator('#fieldNotes').waitFor()
    if(mobile){
      for(const point of gather.points.toReversed()){
        await controlsActive(rita)
        await button(point.label)
        await advance(point.actions)
        await rita.locator('#fieldNotes').getByAltText(point.label,{exact:true}).waitFor()
      }
      await button(gather.confirm)
      await rita.setViewportSize({width:844,height:390})
    }else{
      const line=gather.points.at(-1).actions[0].text
      await holdKeyUntil(rita,'ArrowRight',()=>rita.getByText(line,{exact:true}).waitFor())
      await advanceReading(rita,line)
      await button('Пропустить')
    }
    const board=rita.locator('#festivalPlan[data-view="assign"]')
    await board.waitFor()
    const script=scene('planning').actions.find(a=>a.op==='taskBoard')
    if(mobile){
      const first=script.tasks[0]
      await button(first.text)
      await button(script.people.find(worker=>worker.actor!==first.actor).label)
      await board.getByText(/лучше справится кто-то другой/).waitFor()
      for(const task of script.tasks.toReversed()){
        await button(task.text)
        await button(script.people.find(worker=>worker.actor===task.actor).label)
      }
    }else await button('Пропустить распределение')
    await advance(scene('planning').actions)
    await advance(scene('deed').actions)
    await rita.getByText('Отдохнуть · Рита',{exact:true}).waitFor()
    await advance(scene('surprise').actions)
    await advance(scene('yoga').actions)
    await button('Продолжить ›')
    await advance(scene('festival').actions)
    await advance(scene('spark').actions)
    await rita.locator('#screen[data-scene="finale"][data-lights="14"]').waitFor({state:'attached'})
    await advance(scene('finale').actions)
    await rita.getByText('С Новым 2027 годом, Рита!',{exact:true}).waitFor()
    await rita.click('#replay')
    await rita.locator('#screen[data-scene="intro"][data-lights="0"]').waitFor({state:'attached'})
    assert.ok(await rita.isHidden('#festivalPlan')&&await rita.isHidden('#fieldNotes'))
    await finishFilm(rita)
  }
  for(const mobile of [false,true]){
    const egor=await openFilm('northern-sky',mobile)
    await egor.click('#begin')
    const film=rows.find(row=>row.hero==='14_morozov').film
    const scene=id=>film.scenes.find(scene=>scene.id===id)
    const advance=async actions=>{
      for(const line of lines(actions)){
        await advanceReading(egor,line)
      }
    }
    const button=name=>{
      const target=egor.getByRole('button',{name,exact:true})
      return mobile?target.tap():target.click()
    }
    for(const entry of film.scenes.slice(0,7)){
      if(entry.id==='arrival')await egor.getByText(film.title,{exact:true}).waitFor()
      await advance(entry.actions)
    }
    const recruit=scene('recruitment').actions.find(a=>a.op==='gather')
    if(mobile){
      for(const worker of recruit.points.toReversed()){
        await controlsActive(egor)
        await button(worker.label)
        await advance(worker.actions)
        await egor.locator('#fieldNotes').getByAltText(worker.label,{exact:true}).waitFor()
      }
      await button(recruit.confirm)
    }else{
      await egor.locator('#fieldNotes').waitFor()
      await button('Пропустить')
    }
    await egor.locator('#screen[data-scene="preparation"]').waitFor({state:'attached'})
    if(mobile){
      for(const prep of scene('preparation').actions.find(a=>a.op==='gather').points){
        await controlsActive(egor)
        await button(prep.label)
      }
      await button('Начать разминку')
      await egor.setViewportSize({width:844,height:390})
    }else await button('Пропустить')
    await advance(scene('preparation').actions)
    await advance(scene('warmup').actions)
    const controls=egor.locator('#courtControls')
    if(mobile){
      await button('Бросить')
      await controls.locator('.court-target').waitFor()
    }
    await button('Пропустить разминку')
    await advance(scene('match').actions.slice(0,scene('match').actions.findIndex(a=>a.play==='match')))
    await button('Пропустить игру')
    await egor.getByText('Хорош!',{exact:true}).waitFor()
    await egor.click('#answers button')
    await egor.locator('#screen[data-scene="deed"]').waitFor({state:'attached'})
    await egor.locator('#courtScore').filter({hasText:'4 : 4'}).waitFor()
    // The global skip carries through to the assist but the child still shoots.
    await advance(scene('deed').actions)
    const celebration=film.scenes.find(entry=>entry.actions.some(a=>a.op==='photo'))
    const photo=celebration.actions.findIndex(a=>a.op==='photo')
    await advance(celebration.actions.slice(0,photo))
    await egor.locator('#teamPhoto figcaption').getByText('Команда мечты',{exact:true}).or(egor.locator('#teamPhoto figcaption').filter({hasText:'Команда мечты'})).waitFor()
    await advance(celebration.actions.slice(photo+1))
    for(const id of ['resolution','spark'])await advance(scene(id).actions)
    await egor.locator('#screen[data-scene="finale"][data-lights="14"]').waitFor({state:'attached'})
    await advance(scene('finale').actions)
    await egor.getByText('С Новым 2027 годом, Егор!',{exact:true}).waitFor()
    await egor.click('#replay')
    await egor.locator('#screen[data-scene="intro"][data-lights="0"]').waitFor({state:'attached'})
    assert.ok(await egor.isHidden('#courtControls')&&await egor.isHidden('#courtScore'))
    await finishFilm(egor)
  }
}catch(error){
  await saveFailure(active,error).catch(failure=>console.error('Не удалось сохранить диагностику:',failure))
  throw error
}finally{await browser?.close()}
