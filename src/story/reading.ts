const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('ru',{granularity:'sentence'}):undefined
const pageLimit=152
export const continueLabel='Продолжить'

export function readingPages(text:string,limit=pageLimit):string[]{
  const pages:string[]=[]
  let page=''
  const flush=()=>{if(page)pages.push(page);page=''}
  const sentences=segmenter?Array.from(segmenter.segment(text),entry=>entry.segment):
    text.match(/[\s\S]*?(?:[.!?…]+[»”"]?(?:\s+|$)|\n{2,}|$)/gu)??[text]
  for(const segment of sentences){
    if(page&&page.length+segment.length>limit)flush()
    if(segment.length<=limit)page+=segment
    else for(const word of segment.match(/\S+\s*|\s+/gu)??[]){
      if(page&&page.length+word.length>limit)flush()
      page+=word
    }
    if(/\n\s*\n/u.test(segment))flush()
  }
  flush()
  return pages
}

export function readingTime(text:string){
  return Math.max(1750,700+text.trim().length*35)
}

export function lineTime(text:string){
  return readingPages(text).reduce((total,part)=>total+readingTime(part),0)
}

export function nextPageGate(now:()=>number=()=>performance.now()){
  let last=-Infinity
  return ()=>{
    const time=now()
    if(time-last<340)return false
    last=time
    return true
  }
}
