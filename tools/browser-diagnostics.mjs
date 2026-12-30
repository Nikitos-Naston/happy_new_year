import {mkdir, writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'

export function watchPage(page, story, mobile){
  const messages=[]
  const record=message=>{
    messages.push(message)
    if(messages.length>100)messages.shift()
  }
  const errors=[]
  page.on('pageerror',error=>{
    errors.push(error.message)
    record({type:'pageerror',message:error.stack??error.message})
  })
  page.on('console',message=>{
    if(message.type()==='warning'||message.type()==='error'){
      const {url,lineNumber}=message.location()
      record({type:message.type(),message:message.text(),url:url.slice(0,200),lineNumber})
    }
  })
  page.on('requestfailed',request=>record({
    type:'requestfailed',url:request.url().slice(0,200),message:request.failure()?.errorText
  }))
  page.on('response',response=>{
    if(response.status()>=400)record({type:'http',url:response.url(),status:response.status()})
  })
  return {page,story,mode:mobile?'mobile':'desktop',messages,errors}
}

export async function saveFailure(active,error){
  const directory=resolve('test-results/browser')
  await mkdir(directory,{recursive:true})
  const report={error:error.stack??String(error)}
  let name='startup'
  if(active){
    const {page,story,mode,messages}=active
    name=story+'-'+mode
    Object.assign(report,{story,mode,url:page.url(),viewport:page.viewportSize(),messages})
    try{
      report.state=await page.evaluate(()=>{
        const ids=['note','storyTitle','subtitles','speaker','line','answers','pad','progress','bubble',
          'modules','fieldNotes','signWorkshop','boardPlay','festivalPlan','courtControls','courtScore',
          'movieNotice','end','message','closingLetter','postcard','postcardActions']
        const elements=Object.fromEntries(ids.map(id=>{
          const element=document.getElementById(id)
          return [id,element?{
            hidden:element.hidden,visible:element.getClientRects().length>0,
            text:element.textContent.trim(),data:{...element.dataset}
          }:null]
        }))
        return {screen:{...document.getElementById('screen')?.dataset},elements}
      })
    }catch(error){report.stateError=String(error)}
    try{await page.screenshot({path:resolve(directory,name+'.png'),timeout:5000})}
    catch(error){report.screenshotError=String(error)}
  }
  await writeFile(resolve(directory,name+'.json'),JSON.stringify(report,null,2)+'\n')
  console.error('Диагностика браузера:',directory,name)
}
