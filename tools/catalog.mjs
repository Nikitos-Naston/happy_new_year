import fs from 'node:fs'
import {PNG} from 'pngjs'

const read=path=>JSON.parse(fs.readFileSync(path,'utf8'))
const schema=read('stories/story.schema.json')
const commonSchema=read('stories/common.schema.json')
const locationsSchema=read('stories/locations.schema.json')
const residentPalettes=read('art/characters/town-residents/palette.json')
const releasePlayback=read('stories/playback.json')
const closingText=read('stories/closing.json')
const key=/^[a-z0-9][a-z0-9_-]*$/
const imageCache=new Map()

// Evaluate only the draft-07 keywords used by our schema. All oneOf tags are distinct.
export function check(value,rule=schema,path='$'){
  function fail(reason){throw Error(path+' — '+reason)}
  if(rule.$ref)return check(value,schema.definitions[rule.$ref.split('/').pop()],path)
  if(rule.oneOf){
    const variant=rule.oneOf.find(s=>s.properties.op.const===value?.op)
    if(!variant)fail('неизвестная команда '+value?.op)
    return check(value,variant,path)
  }
  if('const' in rule && value!==rule.const)fail('ожидается '+rule.const)
  if(rule.enum&&!rule.enum.includes(value))fail('допустимо '+rule.enum.join(', '))
  if(rule.type){
    const type=value===null?'null':Array.isArray(value)?'array':Number.isInteger(value)?'integer':typeof value
    if(![rule.type].flat().includes(type))fail('ожидается '+rule.type)
    if(type==='object'){
      for(const field of rule.required)if(!Object.hasOwn(value,field))fail('нет поля '+field)
      for(const [field,item] of Object.entries(value)){
        const fieldRule=rule.properties&&Object.hasOwn(rule.properties,field)?rule.properties[field]:rule.additionalProperties
        if(!fieldRule)fail('лишнее поле '+field)
        check(item,fieldRule,path+'.'+field)
      }
    }
    if(type==='array'){
      if(value.length<rule.minItems||value.length>rule.maxItems)fail('неверное число элементов')
      value.forEach((v,i)=>check(v,rule.items,path+'['+i+']'))
    }
    if(type==='string'&&(value.trim().length<rule.minLength||rule.pattern&&!new RegExp(rule.pattern).test(value)))fail('неверная строка')
    if(type==='integer'&&(value<rule.minimum||value>rule.maximum))fail('вне диапазона')
  }
}
function requireThat(test,message){if(!test)throw Error(message)}
function unique(rows,field){
  requireThat(new Set(rows.map(r=>r[field])).size===rows.length,'Повтор '+field)
}
function audioExists(name){
  const stat=fs.statSync('public/media/'+name,{throwIfNoEntry:false})
  return stat?.isFile()&&stat.size>0
}
export function registryCheck(cast,registry){
  const personal=registry.filter(row=>!row.author)
  const authors=registry.filter(row=>row.author)
  requireThat(cast.length===15&&cast[0].id==='00_stas'&&personal.length===14&&authors.length<=1,
    'Нужны рассказчик, 14 историй и не более одной авторской')
  unique(cast,'id')
  for(const c of cast)requireThat(key.test(c.id)&&c.name?.trim(),'Ошибка реестра героев')
  for(const k of ['id','hero','lamp','publicId'])unique(registry,k)
  const ids=new Set([...cast,...registry].map(r=>r.id))
  for(const row of registry){
    if('localPreview' in row)requireThat(typeof row.localPreview==='boolean','Неверный флаг локального просмотра')
    if('author' in row)requireThat(row.author===true,'Неверный флаг авторской истории')
    if(row.author){
      // The author's own film stars the narrator: no separate lamp slot is taken.
      requireThat(row.hero===cast[0].id&&row.lamp===0,'Авторская история — герой-рассказчик без лампы')
    }else{
      requireThat(cast.slice(1).some(c=>c.id===row.hero),'Неизвестный герой '+row.hero)
      requireThat(Number.isInteger(row.lamp)&&row.lamp>=1&&row.lamp<=14,'Неверный огонёк '+row.lamp)
    }
    requireThat(['ready','draft'].includes(row.status),'Неверный статус '+row.status)
    for(const k of ['id','publicId'])requireThat(typeof row[k]==='string'&&key.test(row[k])&&row[k]!=='demo','Недопустимый '+k)
    requireThat(!ids.has(row.publicId)&&!cast.some(c=>c.id===row.id),'Пересечение публичного и внутреннего ключа')
  }
}
function graphic(file,w,h,opaque=false){
  const stat=fs.statSync(file,{throwIfNoEntry:false})
  requireThat(stat?.isFile(),'Отсутствует графика '+file)
  let cached=imageCache.get(file)
  if(cached?.mtime!==stat.mtimeMs){
    const png=PNG.sync.read(fs.readFileSync(file))
    let transparent=false
    for(let i=3;i<png.data.length;i+=4)if(png.data[i]!==255){transparent=true;break}
    cached={mtime:stat.mtimeMs,width:png.width,height:png.height,transparent}
    imageCache.set(file,cached)
  }
  if(w!=null)requireThat(cached.width===w&&cached.height===h,'Размеры не совпадают '+file)
  requireThat(!opaque||!cached.transparent,'Офис должен быть непрозрачным '+file)
  return cached
}

export function compile(doc,row,{cast,common,locations,sheets,playback,closing=false}){
  check(doc)
  requireThat(doc.id===row.id&&doc.hero===row.hero,'Несовпадение сценария и записи реестра')
  if(row.author)requireThat(row.hero===cast[0].id&&row.lamp===0,'Авторская история — герой-рассказчик без лампы')
  check(common,commonSchema,'common')
  check(locations,locationsSchema,'locations')
  requireThat(common[0].id==='intro'&&common.at(-1).id==='finale','Нужны общие intro и finale')
  const intro=common.slice(0,-1).map(scene=>scene.id)
  requireThat(intro.slice(1).every(id=>/^intro-[a-z0-9][a-z0-9_-]*$/.test(id)),'Неверный ID подсцены intro-*')
  const optional=id=>doc.scenes.some(scene=>scene.id===id)?[id]:[]
  const aftermath=doc.scenes.some(scene=>scene.id==='victory')?'victory':'deed'
  const exploration=optional('recruitment').length?[]:
    [optional('investigation').length?'investigation':'adventure']
  const chain=[...intro,'arrival',...optional('problem'),...optional('idea'),...optional('chaos'),...optional('meeting'),
    ...optional('recruitment'),...optional('preparation'),...exploration,...optional('design'),...optional('diagnosis'),
    ...optional('planning'),...optional('warmup'),...optional('match'),aftermath,...optional('connection'),
    ...optional('celebration'),...optional('resolution'),...optional('departure'),...optional('surprise'),...optional('yoga'),...optional('festival'),
    'spark','finale','greeting']
  const scenes=structuredClone([...common,...doc.scenes])
  // In the author's film the narrator is the hero, so the shared finale must not place him twice.
  if(row.hero===cast[0].id)for(const scene of scenes)
    if(scene.id==='finale')scene.actions=scene.actions.filter(action=>!(action.op==='show'&&action.actor==='narrator'))
  unique(scenes,'id')
  const order=[]
  let next='intro'
  while(next!==null){
    const scene=scenes.find(s=>s.id===next)
    requireThat(scene&&!order.includes(scene),'Переход в неизвестную сцену или цикл '+next)
    order.push(scene)
    next=scene.next
  }
  requireThat(order.map(s=>s.id).join('/')===chain.join('/'),'Нарушена цепочка сцен или финал недостижим')
  const resources=new Set(),textures={},places={},names={},warnings=[],art=Object.create(null)
  const planActions=doc.scenes.flatMap(scene=>scene.actions)
  const plans=planActions.filter(action=>action.op==='taskBoard')
  const notes=planActions.filter(action=>action.op==='planNote')
  requireThat(plans.length<=1,'В фильме может быть одна доска задач')
  unique([...(plans[0]?.tasks??[]),...notes],'id')
  let sparkStarted=false
  for(const [name,loc] of Object.entries(locations)){
    if(loc.kind==='image')requireThat(typeof loc.image==='string','Не указан фон '+name)
    if(name==='office')requireThat(loc.kind==='image'&&loc.width===512&&loc.height===384,'Для офиса нужен фон 512×384')
  }
  let speech=0,recorded=0
  function texture(id,clip){
    const s=sheets.find(s=>s.owner===id&&s.clip===clip)
    requireThat(s,'Нет анимации '+id+' / '+clip)
    if(clip==='walk')requireThat(s.columns===4&&s.rows===4,'Неверная сетка ходьбы '+id)
    else if(clip==='base')requireThat(s.columns===1&&s.rows===1,'Нужен один базовый кадр '+id)
    else requireThat(s.lw===48&&s.lh===48&&s.rows===1,'Недопустимая анимация '+clip)
    addImage(s)
  }
  function addImage(s,catalog=textures){
    const file='generated/'+s.key+'.png'
    requireThat(fs.existsSync('hello_kind_world_assets/'+s.path),'Отсутствует исходная графика '+s.path)
    graphic('public/'+file,s.lw*s.scale*s.columns,s.lh*s.scale*s.rows)
    resources.add(file)
    catalog[s.key]={w:s.lw*s.scale,h:s.lh*s.scale,frames:s.columns*s.rows}
  }
  function addItem(name){
    const sheet=sheets.find(s=>s.clip==='item'&&s.key===name)
    requireThat(sheet,'Нет модели предмета '+name)
    addImage(sheet)
  }
  function addArtwork(name,frames){
    const file='media/'+name+'.png'
    const size=graphic('public/'+file)
    requireThat((!art[name]||art[name]===frames)&&size.width%frames===0,'Неверная сетка '+file)
    art[name]=frames
    resources.add(file)
    return size
  }
  function addWalkArtwork(name){
    if(!Object.hasOwn(residentPalettes,name)){
      addArtwork(name,4)
      return
    }
    const key='npc_'+name,file='generated/'+key+'.png'
    graphic('public/'+file,384,512)
    textures[key]={w:96,h:128,frames:16}
    resources.add(file)
  }
  const companions=new Set()
  function resolve(actor){
    if(companions.has(actor))return actor
    const id=actor==='hero'?row.hero:actor==='narrator'?'00_stas':actor
    const person=cast.find(c=>c.id===id)
    requireThat(person,'Неизвестный персонаж '+actor)
    names[id]=row.id==='demo'&&id===row.hero?'Герой':person.name.split(' ')[0]
    return id
  }
  function registerPlace(name){
    const loc=Object.hasOwn(locations,name)&&locations[name]
    requireThat(loc&&Number.isInteger(loc.width)&&Number.isInteger(loc.height)&&loc.width>=360&&loc.height>=300,'Неизвестная или неверная локация '+name)
    const place={kind:loc.kind,width:loc.width,height:loc.height,snow:loc.snow??true}
    if(loc.windowSnow){
      const {minX,minY,maxX,maxY}=loc.windowSnow
      requireThat(loc.snow===false&&minX<maxX&&minY<maxY&&maxX<=loc.width&&maxY<=loc.height,'Неверная область снега за окном')
      place.windowSnow=loc.windowSnow
    }
    if(loc.walls){
      for(const {minX,minY,maxX,maxY} of loc.walls)
        requireThat(minX<maxX&&minY<maxY&&maxX<=loc.width&&maxY<=loc.height,'Неверная граница прохода '+name)
      place.walls=loc.walls
    }
    if(loc.kind==='image'){
      const file='media/'+loc.image+'.png'
      if(name==='office'&&!fs.existsSync('public/'+file)){
        warnings.push('Нет '+file+' — будет показана заглушка офиса')
        place.kind='placeholder'
      }else{
        graphic('public/'+file,loc.width,loc.height,name==='office')
        resources.add(file)
        place.image=loc.image
      }
    }else requireThat(loc.kind==='town'&&loc.width===960&&loc.height===640,'Неверный тип или размер города')
    if(name==='plaza')requireThat(loc.kind==='town'&&Array.isArray(loc.tree)&&loc.tree.join(',')==='397,321','Не найдена ёлка на площади')
    places[name]=place
    if(name==='plaza')places[name].tree=loc.tree
    return loc
  }
  resolve('hero')
  for(const scene of order){
    companions.clear()
    let vehicle='absent',linked=false,ballOwner,ballEnded=false
    const first=scene.actions[0]
    requireThat(first.op==='location',scene.id+' должна начинаться с location')
    let loc=registerPlace(first.name)
    const seen=new Set(),props=new Map()
    const interactive=()=>['collect','control','choice','gather','modules','assign','order','board:play','taskBoard','basket:play'].some(k=>seen.has(k))
    function inside(p){
      requireThat(p.x<loc.width&&p.y<loc.height,'Выход за карту в '+scene.id)
    }
    function inspect(actions,visible,items,parallel=false,branch=false){
      for(const a of actions){
        if(!branch)seen.add(a.op)
        if(a.op==='companion'){
          requireThat(!['hero','narrator'].includes(a.actor)&&!cast.some(c=>c.id===a.actor)&&!companions.has(a.actor),'Повтор имени спутника '+a.actor)
          if(a.follow)requireThat(visible.has(resolve(a.follow)),'Нужен видимый ведущий')
          if(a.source==='item')addItem(a.name)
          companions.add(a.actor)
          visible.add(a.actor)
        }
        const id=a.actor&&resolve(a.actor)
        if(companions.has(id))requireThat(['companion','move','face','hide','react','modules','court','basketPass','basketShot'].includes(a.op),'Команда недоступна спутнику')
        if(a.op==='location'&&a!==first){
          requireThat(!parallel&&!branch&&scene.actions.includes(a),'Локацию можно сменить только между действиями сцены')
          loc=registerPlace(a.name)
          visible.clear()
          items.clear()
          companions.clear()
          props.clear()
          vehicle='absent'
          linked=false
          ballOwner=undefined
          ballEnded=false
        }
        if('x' in a)inside(a)
        for(const p of [a.from,a.stop,a.goal,a.target,typeof a.to==='object'&&a.to,...a.points??[]])if(p)inside(p)
        if(a.op==='vehicle'){
          requireThat(vehicle==='absent','Повтор транспорта')
          vehicle=a.powered?'lit':'off'
        }
        if(a.op==='modules'){
          requireThat(!branch&&vehicle==='off'&&!linked&&companions.has(id)&&visible.has(id),'Нужны спутник и выключенный транспорт')
          requireThat(new Set(a.labels).size===3&&new Set(a.points.map(p=>p.x+','+p.y)).size===3,'Нужны три разных модуля')
          linked=true
        }
        if(a.op==='vehicleState'){
          if(a.state==='power')requireThat(vehicle==='off'&&linked,'Сначала завершите диагностику')
          if(a.state==='open')requireThat(vehicle==='lit','Сначала включите свет')
          if(a.state==='close')requireThat(vehicle==='open','Двери уже закрыты')
          vehicle=a.state==='open'?'open':'lit'
        }
        if(a.op==='depart'){
          requireThat(vehicle==='lit','Для отправления нужны свет и закрытые двери')
          vehicle='gone'
        }
        if(a.op==='react'&&a.kind==='scan')requireThat(a.target,'Нет цели сканирования')
        if(a.op==='sendSpark')requireThat(scene.id==='spark'&&seen.has('spark'),'Сначала покажите искру')
        if(['opacity','rotate'].includes(a.op))requireThat(props.has(a.id),'Сначала разместите декорацию '+a.id)
        if(a.op==='order'){
          const count=a.labels.length
          requireThat(new Set(a.labels).size===count&&a.correct.length===count&&new Set(a.correct).size===count&&
            a.correct.every(index=>index<count),'Порядок должен включать каждую команду ровно один раз')
        }
        if(a.op==='choice'&&a.answer!==undefined)requireThat(a.answer<a.options.length,'Верный вариант отсутствует')
        if(a.area){
          const {minX,minY,maxX,maxY}=a.area
          requireThat(minX<maxX&&minY<maxY&&maxX<loc.width&&maxY<loc.height,'Неверная область управления')
          for(const p of a.points??(a.goal?[a.goal]:[]))
            requireThat(p.x>=minX&&p.x<=maxX&&p.y>=minY&&p.y<=maxY,'Цель вне области управления')
        }
        if(a.op==='passerby'||a.op==='companion'&&a.source==='walk')addWalkArtwork(a.name)
        if(['prop','vehicle','cutaway'].includes(a.op)||a.op==='companion'&&a.source==='image'){
          const {width,height}=addArtwork(a.name,1)
          if(a.op==='vehicle')requireThat(width===180&&height===60,'Неверный размер электробуса')
          if(a.op==='prop'){
            if(id)requireThat(a.ms&&visible.has(id),'Нужно показать исполнителя действия')
            const anchor=[a.x,a.y,width,height,a.height??height].join(',')
            requireThat(!a.ms||props.get(a.id)===anchor,'Для замены объекта нужны совпадающие опора и размеры')
            props.set(a.id,anchor)
          }
        }
        if(a.op==='gather'){
          if(a.mode==='conversation'){
            requireThat(a.points.every(point=>point.recipient&&point.actions),'Для разговора нужны житель и реплики')
          }else if(a.mode){
            const landmarks=a.landmarks??[]
            unique(landmarks,'icon')
            for(const landmark of landmarks){
              inside(landmark)
              addArtwork(landmark.icon,1)
            }
            requireThat(a.points.length===landmarks.length,'Нужна точка для каждого ориентира')
            unique(a.points,'icon')
            for(const point of a.points){
              const target=landmarks.find(landmark=>landmark.icon===point.icon)
              requireThat(target&&point.actions,'Для точки нужны ориентир и действия')
              if(a.mode==='interview')requireThat(point.recipient,'Для разговора нужен житель')
              if(a.mode==='signs')requireThat((point.x===target.x)!==(point.y===target.y),'Ориентир должен лежать в одном из четырёх направлений от указателя')
            }
          }else{
            requireThat(a.name,'Нет предмета для сбора')
            if(a.source==='item')addItem(a.name)
            else addArtwork(a.name,1)
          }
          requireThat(new Set(a.points.map(p=>p.x+','+p.y)).size===a.points.length,'Позиции предметов совпадают')
          const recipients=a.points.filter(p=>p.recipient).map(p=>resolve(p.recipient))
          requireThat(new Set(recipients).size===recipients.length&&recipients.every(r=>r!==id&&visible.has(r)),
            'Для доставки нужны разные видимые получатели')
          for(const point of a.points)if(point.actions)inspect(point.actions,visible,items,false,true)
        }
        if(parallel)requireThat(['move','hide','camera','animate','effect','wait','fade','face','sequence','parallel','spark','light','say','caption','prop','passerby','react','depart','vehicleState','sendSpark','opacity','rotate','notice','label','steam','lantern','sound','weather','planStatus','basketShot','basketPass'].includes(a.op),'Конфликт управления в parallel: '+a.op)
        if(a.op==='parallel'){
          if(a.sync==='voice'){
            const speech=a.actions.filter(c=>c.op==='say'||c.op==='caption')
            const timed=c=>['camera','move','animate','passerby','depart','react','rotate'].includes(c.op)
            const track=c=>c.op==='sequence'&&c.actions.some(timed)&&c.actions.every(x=>(timed(x)||x.op==='wait')&&x.ms>0)
            requireThat(speech.length===1&&a.actions.length>=2&&a.actions.every(c=>speech.includes(c)||timed(c)||track(c)),
              scene.id+' — sync:voice требует одну реплику и камеру, ходьбу или анимацию')
          }
          const used=new Set()
          function channels(command){
            if(command.actions)return command.actions.flatMap(channels)
            if(['say','caption'].includes(command.op))return ['subtitles']
            if(['move','hide','face','animate','react'].includes(command.op))return ['actor:'+resolve(command.actor)]
            if(command.op==='basketShot')return ['ball','actor:'+resolve(command.actor)]
            if(command.op==='basketPass')return ['ball']
            if(['vehicleState','depart'].includes(command.op))return ['vehicle']
            if(['prop','opacity','rotate'].includes(command.op))return ['prop:'+command.id,...(command.actor?['actor:'+resolve(command.actor)]:[])]
            return ['wait','effect'].includes(command.op)?[]:[command.op]
          }
          for(const child of a.actions)for(const channel of new Set(channels(child))){
            requireThat(!used.has(channel),'Одновременная запись в '+channel)
            used.add(channel)
          }
        }
        if(a.op==='show'){
          texture(id,'walk')
          if(a.base)texture(id,'base')
          visible.add(id)
          if(!branch&&row.hero===id)seen.add('hero')
        }
        if(a.bubble||['hide','move','face','animate','control','collect','gather','spark','light','react'].includes(a.op))
          requireThat(visible.has(id),'Персонаж ещё не показан '+a.actor)
        if(a.op==='hide')visible.delete(id)
        if(a.op==='animate'){
          requireThat(!['walk','base'].includes(a.name),'Ожидается специальная анимация')
          texture(id,a.name)
        }
        if(a.op==='court'){
          requireThat(!branch&&!ballOwner&&visible.has(id),'Нужно показать игрока с мячом')
          inside(a.rim)
          requireThat(a.floor>a.rim.y&&a.floor<loc.height,'Неверная высота кольца')
          if(a.opposite){
            inside(a.opposite)
            requireThat(a.opposite.y+a.floor-a.rim.y<loc.height,'Стойка кольца за пределами карты')
          }
          if(a.resting){inside(a.resting);ballEnded=true}
          addItem(a.ball)
          ballOwner=id
          for(const file of Object.values(a.sounds)){
            requireThat(audioExists(file),'Нет звукового эффекта '+file)
            resources.add('media/'+file)
          }
        }
        if(a.op==='basketShot'||a.op==='basketPass'){
          requireThat(!branch&&!ballEnded&&id===ballOwner&&visible.has(id)&&a.ms>0,'Сначала передайте мяч игроку')
          if(a.op==='basketPass'){
            const recipient=resolve(a.to)
            requireThat(recipient!==id&&visible.has(recipient)&&(!a.prompt||!parallel),'Нужен видимый получатель мяча')
            ballOwner=recipient
            if(a.prompt)seen.add('basket:play')
          }else{
            if(a.clip){
              requireThat(!companions.has(id)&&!['walk','base'].includes(a.clip),'Нужна специальная анимация броска')
              texture(id,a.clip)
              requireThat(textures[id+'_'+a.clip].frames===6,'Бросок должен занимать шесть кадров')
            }
            if(a.alternate)requireThat(a.play==='match'&&visible.has(resolve(a.alternate))&&resolve(a.alternate)!==id,'Нужен товарищ для передачи')
            if(a.play)requireThat(!parallel&&!a.park&&!a.final&&a.result===undefined,'Тренировку и бросок игрока задают отдельно')
            if(a.final)requireThat(a.award&&a.result!=='miss','Матч завершает результативный бросок')
            if(a.recover){
              ballOwner=resolve(a.recover)
              requireThat(!a.play&&!a.park&&!a.final&&visible.has(ballOwner),'Мяч должен подобрать видимый игрок')
            }
            if(a.play)seen.add('basket:play')
            ballEnded=Boolean(a.final||a.park)
          }
        }
        if(a.op==='board'){
          requireThat(id===row.hero&&visible.has(id)&&!['walk','base'].includes(a.clip),'Для настольной игры нужны герой и специальная анимация')
          texture(id,a.clip)
          addArtwork(a.image,1)
          addItem(a.die)
          addItem(a.box)
          for(const file of Object.values(a.sounds)){
            requireThat(audioExists(file),'Нет звукового эффекта '+file)
            resources.add('media/'+file)
          }
          if(!branch&&a.mode==='play')seen.add('board:play')
        }
        if(a.op==='move'&&a.clip){
          requireThat(!companions.has(id)&&!['walk','base'].includes(a.clip),'Для движения нужна специальная анимация персонажа')
          texture(id,a.clip)
        }
        if(a.op==='item'){
          addItem(a.name)
          items.add(a.name)
        }
        if(a.op==='collect'){
          requireThat(items.has(a.name),'Предмет ещё не показан '+a.name)
          items.delete(a.name)
        }
        if(a.op==='light')requireThat(id===row.hero&&scene.id==='finale','Неверный огонёк')
        if(a.op==='spark'){
          const earned=scene.id==='deed'&&interactive()&&!parallel&&!branch&&!a.to&&!sparkStarted
          requireThat(id===row.hero&&(earned||scene.id==='spark'&&!!a.to===sparkStarted),'Неверный герой или сцена искры')
          if(earned)sparkStarted=true
        }
        if(a.op==='greet'){
          requireThat(scene.id==='greeting'&&a===scene.actions.at(-1),'Поздравление должно завершать фильм')
          if(a.badge)addItem(a.badge)
        }
        if(['say','caption','greet'].includes(a.op)){
          speech++
          if(playback?.voiceEnabled===false)delete a.voice
          else if(a.voice&&audioExists(a.voice)){
            resources.add('media/'+a.voice)
            recorded++
          }else{
            warnings.push(scene.id+' — нет озвучки '+(a.voice||a.text.slice(0,30)))
            delete a.voice
          }
        }
        if(a.op==='music'){
          if(playback&&a.optional){
            Object.assign(a,{op:'wait',ms:0})
            delete a.file
            delete a.optional
          }else if(audioExists(a.file))resources.add('media/'+a.file)
          else{
            requireThat(a.optional,'Нет музыки '+a.file)
            warnings.push(scene.id+' — нет фоновой музыки '+a.file)
            Object.assign(a,{op:'wait',ms:0})
            delete a.file
            delete a.optional
          }
        }
        if(a.op==='sound'){
          requireThat(audioExists(a.file),'Нет звукового эффекта '+a.file)
          resources.add('media/'+a.file)
        }
        if(a.actions)inspect(a.actions,visible,items,parallel||a.op==='parallel',branch)
        if(a.op==='assign'){
          const roles=a.people.map(person=>resolve(person.actor))
          const assigned=a.tasks.map(task=>resolve(task.actor))
          requireThat(new Set(roles).size===roles.length&&new Set(assigned).size===roles.length&&
            new Set(a.people.map(person=>person.label)).size===roles.length&&
            a.tasks.length===roles.length&&assigned.every(role=>roles.includes(role)&&visible.has(role)),
            'Для распределения задач нужны разные видимые исполнители и одна задача у каждого')
          for(const task of a.tasks)inspect(task.actions,visible,items,false,true)
        }
        if(a.op==='taskBoard'){
          unique(a.people,'actor')
          unique(a.tasks,'id')
          unique(a.tasks,'actor')
          requireThat(a.people.length===a.tasks.length&&
            a.people.every(person=>visible.has(resolve(person.actor))&&a.tasks.some(task=>task.actor===person.actor)),
            'Для доски нужны видимые исполнители и одна задача у каждого')
          for(const person of a.people)addArtwork(person.icon,1)
          for(const task of a.tasks){
            addArtwork(task.icon,1)
            inspect(task.actions,visible,items,false,true)
          }
        }
        if(['planView','planNote','planStatus'].includes(a.op)){
          requireThat(plans.length===1,'Сначала опишите доску задач')
          if(a.op==='planStatus')requireThat([...plans[0].tasks,...notes].some(task=>task.id===a.id),'Неизвестная карточка '+a.id)
        }
        if(a.options){
          // A skipped choice leaves everything untouched. Keep only the objects
          // which are guaranteed to survive all alternatives.
          const beforeActors=new Set(visible),beforeItems=new Set(items)
          for(const option of a.options){
            const afterActors=new Set(beforeActors),afterItems=new Set(beforeItems)
            inspect(option.actions,afterActors,afterItems,false,true)
            for(const actor of visible)if(!afterActors.has(actor))visible.delete(actor)
            for(const item of items)if(!afterItems.has(item))items.delete(item)
          }
        }
      }
    }
    inspect(scene.actions,new Set(),new Set())
    if(scene.id==='arrival')requireThat(seen.has('hero'),'Нет появления героя')
    if(scene.id===(doc.interactionScene??'deed'))requireThat(interactive(),'Нет интерактивного доброго дела')
    if(scene.id==='spark')requireThat(seen.has('spark'),'Нет искры')
    if(scene.id==='finale')requireThat(first.name==='plaza'&&seen.has('light'),'Нет огонька на площади')
    if(scene.id==='greeting')requireThat(scene.actions.at(-1).op==='greet','Нет поздравления')
  }
  const title=doc.title??names[row.hero]
  const film={publicId:row.publicId,title,hero:row.hero,lamp:row.lamp,names,locations:places,textures,art,scenes:order}
  if(playback){
    film.textMode=!playback.voiceEnabled
    film.soundtrack={}
    for(const [phase,track] of Object.entries(playback.soundtrack??{})){
      if(audioExists(track.file)){
        resources.add('media/'+track.file)
        film.soundtrack[phase]=track
      }else warnings.push('Саундтрек — нет '+track.file)
    }
  }
  if(closing){
    const pictures={}
    for(const person of cast)for(const clip of ['base','walk']){
      const sheet=sheets.find(entry=>entry.owner===person.id&&entry.clip===clip)
      requireThat(sheet,'Нет спрайта для общего снимка '+person.id)
      if(!textures[sheet.key])addImage(sheet,pictures)
    }
    film.closing={...closingText,cast:cast.map(person=>person.id),textures:pictures}
  }
  if(doc.heroHeight!==undefined)film.heroHeight=doc.heroHeight
  return {film,resources:[...resources],warnings,speech,recorded}
}

export function catalog(){
  const cast=read('src/cast.json'),registry=read('stories/registry.json')
  registryCheck(cast,registry)
  const sheets=read('public/generated/report.json')
  const locations=read('stories/locations.json')
  const common=read('stories/common.json')
  const demo={id:'demo',publicId:'demo',hero:'01_khvostov',lamp:1,status:'demo'}
  return [demo,...registry].map(row=>{
    const file='stories/'+row.id+'.json'
    const placeholder=row.status==='draft'&&!fs.existsSync(file)
    const result={...row,name:row.id==='demo'?'Демонстрация':cast.find(c=>c.id===row.hero).name,placeholder}
    try{
      const doc=read(placeholder?'stories/demo.json':file)
      if(placeholder){
        Object.assign(doc,{hero:row.hero,id:row.id})
        delete doc.title
      }
      const compiled=compile(doc,row,{cast,sheets,locations,common,playback:releasePlayback,closing:row.id!=='demo'&&!placeholder})
      return {...result,...compiled}
    }catch(error){return {...result,error:error.message}}
  })
}

export function publicFiles(rows){
  const files=new Map()
  for(const row of rows){
    if(row.error)throw Error(row.id+' — '+row.error)
    if(row.status==='draft')continue
    files.set('films/'+row.publicId+'.json',JSON.stringify(row.film))
    for(const path of row.resources)files.set(path,fs.readFileSync('public/'+path))
  }
  return files
}
