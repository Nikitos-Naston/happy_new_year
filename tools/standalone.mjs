import fs from 'node:fs'
import {catalog} from './catalog.mjs'
const read=path=>fs.readFileSync('dist/'+path,'utf8')
export function standalone(key){
  const row=catalog().find(r=>r.publicId===key)
  if(!row?.film||row.placeholder)throw Error(row?.error??'Нет сценария для '+key)
  const files={}
  const types={json:'application/json',png:'image/png',mp3:'audio/mpeg',ogg:'audio/ogg',wav:'audio/wav',m4a:'audio/mp4'}
  files['./films/'+key+'.json']='data:application/json;base64,'+Buffer.from(JSON.stringify(row.film)).toString('base64')
  for(const path of row.resources){
    const type=types[path.split('.').at(-1)]
    files['./'+path]='data:'+type+';base64,'+fs.readFileSync('public/'+path).toString('base64')
  }
  const html=read('index.html')
    .replace(/<link rel="stylesheet"[^>]+href="\.\/([^"]+)">/,(_,file)=>'<style>'+read(file)+'</style>')
    .replace(/<script type="module"[^>]+src="\.\/([^"]+)"><\/script>/,(_,file)=>
      '<script type="application/json" id="sample" data-route="?story='+key+'">'+JSON.stringify(files)+'</script>'+
      '<script type="module">'+read(file).replace(/<\/script/gi,'<\\/script')+'</script>')
  if(!html.includes('id="sample"')||!html.includes('<style>'))throw Error('Не найдены точки входа Vite')
  return html
}
