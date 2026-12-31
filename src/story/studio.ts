import type {Film} from './types.ts'
import {epilogue,epilogueTitles} from './epilogue.ts'
import './studio.css'

type Row={
  name:string,publicId:string,status:string,placeholder:boolean,film?:Film,
  warnings?:string[],error?:string,speech:number,recorded:number
}
type Controls={play:(film:Film,from?:string,single?:boolean)=>Promise<void>,replay:()=>void,skip:()=>void,speed:(n:number)=>void}
export function studio(controls:Controls){
  const panel=document.createElement('aside')
  panel.id='studio'
  panel.innerHTML=`
    <div class="strip">
      <button id="drawer">Истории</button>
      <button id="advance">Пропустить событие</button>
      <select aria-label="Скорость" id="rate"><option>1</option><option>2</option><option>4</option><option>8</option></select>×
      <button id="restart">Перезапуск</button><small id="running"></small>
    </div>
    <div id="catalog">
      <div class="strip"><strong>Проверка историй</strong><a href="./lab.html">Спрайты и ходьба</a><button id="refresh">Обновить</button></div>
      <div id="issues" role="status"></div>
      <p>Пока нет сценария, доступен только макет с выбранным спрайтом. Ссылки на черновики с локальным просмотром работают только в режиме разработки.</p>
      <div id="rows"></div>
    </div>`
  document.body.append(panel)
  const get=(id:string)=>document.getElementById(id)!
  const issues=get('issues'),drawer=get('catalog')
  const error=(message:string)=>{issues.textContent+='\n'+message}
  window.addEventListener('movieerror',e=>{error((e as CustomEvent).detail);drawer.hidden=false})
  window.addEventListener('scenechange',e=>get('running').textContent=(e as CustomEvent).detail)
  get('drawer').onclick=()=>drawer.hidden=!drawer.hidden
  get('advance').onclick=()=>controls.skip()
  get('restart').onclick=controls.replay
  get('rate').onchange=e=>controls.speed(Number((e.target as HTMLSelectElement).value))
  function row(r:Row){
    const box=document.createElement('article')
    const label=document.createElement('strong')
    label.textContent=r.name
    const state=document.createElement('small')
    const status=r.error?'Ошибка':r.placeholder?'Ожидает сценария':r.status==='draft'?'Черновик':r.status==='demo'?'Демо':'Готово'
    const art=r.error?'проверить':r.film?.locations.office?.kind==='placeholder'?'заглушка офиса':'✓'
    state.textContent=status+' · Графика '+art+(r.film?.textMode?' · Текст':
      ' · Голос '+(r.placeholder||r.error?'—':r.recorded+'/'+r.speech))
    label.title='?story='+r.publicId
    box.append(label,state)
    const buttons=document.createElement('div')
    buttons.className='strip'
    const select=document.createElement('select')
    select.setAttribute('aria-label','Стартовая сцена')
    const titles:Record<string,string>={intro:'Город','intro-office':'Офис','intro-street':'Улица','intro-tree':'Ёлка',
      design:'Эскизы',problem:'Потерянная связь',diagnosis:'Диагностика',connection:'Звонки',
      meeting:'Знакомство',preparation:'Открываем коробку',victory:'Общая победа',departure:'На рассвете',
      chaos:'Мелочи',investigation:'Новый план',planning:'Доска задач',surprise:'Отдохнуть',yoga:'Зимний сад',festival:'Праздник',
      idea:r.publicId==='first-spark'?'Идея игры':'А давай сыграем',recruitment:'Собираем команду',warmup:'Разминка',match:'Турнир',celebration:'Командный снимок',
      resolution:r.publicId==='snowy-path'?'После метели':'Ярмарка оживает',
      arrival:'Начало истории · смена музыки',finale:'Ёлка · финальная музыка',greeting:'Личное поздравление',
      ...epilogueTitles}
    const shared=r.film?.closing?epilogue(r.film.closing):[]
    for(const s of [...(r.film?.scenes??[]),...shared]){
      const location=s.actions[0]
      const label=location.op==='location'?location.name:''
      const title=s.id==='intro'&&label!=='city'?'Вступление':titles[s.id]
      select.add(new Option(title?title+' · '+s.id:s.id,s.id))
    }
    const preview=document.createElement('button')
    preview.disabled=!r.film
    preview.textContent=r.placeholder?'Макет':'Смотреть'
    const launch=(single:boolean)=>{
      if(!r.film)return
      drawer.hidden=true
      void controls.play(r.film,select.value,single)
    }
    preview.onclick=()=>launch(false)
    const only=document.createElement('button')
    only.textContent='Только сцена'
    only.disabled=!r.film
    only.onclick=()=>launch(true)
    const copy=document.createElement('button')
    copy.textContent='Ссылка'
    copy.onclick=async()=>{
      const url=new URL('./',location.href)
      url.searchParams.set('story',r.publicId)
      try{await navigator.clipboard.writeText(url.href);copy.textContent='Скопировано'}
      catch{window.prompt('Скопируйте ссылку',url.href)}
    }
    buttons.append(select,preview,only,copy)
    box.append(buttons)
    if(r.error){
      const reason=document.createElement('p')
      reason.textContent=r.error;box.append(reason)
    }else if(!r.placeholder&&r.warnings?.length){
      const details=document.createElement('details')
      details.innerHTML='<summary>Предупреждения</summary>'
      details.append(r.warnings.join('\n'))
      box.append(details)
    }
    get('rows').append(box)
  }
  async function refresh(){
    issues.textContent=''
    get('rows').replaceChildren()
    try{
      const result=await fetch('./__studio.json',{cache:'no-store'})
      const data=await result.json()
      if(!result.ok)throw Error(data.error)
      data.forEach(row)
    }catch(e){error(String(e))}
  }
  get('refresh').onclick=refresh
  void refresh()
}
