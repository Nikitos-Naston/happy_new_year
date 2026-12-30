// Build a standalone file using the shared modules and Canvas renderer.
const fs=require('node:fs')
const ts=require('typescript')
const read=file=>fs.readFileSync(file,'utf8')
const images={}
for(const file of fs.readdirSync('public/generated').filter(f=>f.endsWith('.png'))){
  images[file.slice(0,-4)]='data:image/png;base64,'+fs.readFileSync('public/generated/'+file).toString('base64')
}
const data={images,sheets:JSON.parse(read('public/generated/report.json'))}
const scripts=['window.bundled='+JSON.stringify(data)+';','const modules={}; const require=key=>modules[key];']
for(const name of ['cast','plaza']){
  scripts.push('modules["./'+name+'.json"]={default:'+read('src/'+name+'.json')+'};')
}
for(const name of ['model','art','game','viewer','portable','main']){
  const js=ts.transpileModule(read('src/'+name+'.ts'),{compilerOptions:{
    target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:false
  }}).outputText
  const key=name==='portable'?'phaser':name
  scripts.push('((exports)=>{'+js+'})(modules["./'+key+'.ts"]={});')
}
const html=read('lab.html')
  .replace('<link rel="stylesheet" href="./src/style.css">',()=>'<style>'+read('src/style.css')+'</style>')
  .replace('<script type="module" src="./src/main.ts"></script>',()=>'<script>(()=>{'+scripts.join('\n')+'})();</script>')
fs.writeFileSync('Hello-Kind-World.html',html)
