import {asset,controls,GameState,get,picture,snowfall} from './game.ts'
import {mount} from './phaser.ts'
import {inspector, type Sheet} from './viewer.ts'
import cast from './cast.json'

declare global {
  interface Window { bundled?:{images:Record<string,string>,sheets:Sheet[]} }
}
async function start(){
  const sheets:Sheet[]=window.bundled?.sheets??await fetch('./generated/report.json').then(r=>r.json())
  const walks=await Promise.all(cast.map(c=>picture(asset(c.id+'_walk'))))
  const state=new GameState()
  controls(state)
  inspector(state,sheets)
  mount(state,walks)
  snowfall(state)
  get('status').hidden=true
}
start().catch(e=>{
  console.error(e)
  get('status').textContent='Не удалось открыть площадь. Проверьте сборку и файлы спрайтов.'
})
