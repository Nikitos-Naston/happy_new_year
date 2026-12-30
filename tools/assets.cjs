const fs = require('node:fs')
const { PNG } = require('pngjs')
const cast = require('../src/cast.json')
const root = 'hello_kind_world_assets'
const out = 'public/generated'
fs.mkdirSync(out, {recursive:true})

function measure(img, x, y, w, h) {
  let left=w, top=h, right=-1, bottom=-1, clear=0, partial=0
  for (let j=0;j<h;j++) for(let i=0;i<w;i++){
    const a=img.data[((y+j)*img.width+x+i)*4+3]
    if(a===0) clear++
    else if(a<255) partial++
    if(a<32) continue
    left=Math.min(i,left)
    right=Math.max(i,right)
    top=Math.min(j,top)
    bottom=Math.max(j,bottom)
  }
  return {bounds:[left,top,right,bottom],clear,partial}
}

function resize(img, width, height, file) {
  const dst=new PNG({width,height})
  for(let y=0;y<height;y++) for(let x=0;x<width;x++){
    const sx=Math.floor((x+.5)*img.width/width)
    const sy=Math.floor((y+.5)*img.height/height)
    const offset=(sy*img.width+sx)*4
    img.data.copy(dst.data,(y*width+x)*4,offset,offset+4)
  }
  fs.writeFileSync(out+'/'+file, PNG.sync.write(dst))
}

function inspect(path, owner, clip) {
  const image=PNG.sync.read(fs.readFileSync(root+'/'+path))
  const {width,height}=image
  const key=path.split('/').pop().slice(0,-4)
  const item=!owner, walk=clip==='walk', special=!item&&!walk&&clip!=='base'
  const columns=walk?4:special?width/height:1
  const rows=walk?4:1
  const w=width/columns,h=height/rows
  const lw=item?Math.round(128*width/Math.max(width,height)):special?48:24
  const lh=item?Math.round(128*height/Math.max(width,height)):special?48:32
  if(![columns,w,h].every(Number.isInteger)||(!item&&w*lh!==h*lw))
    throw Error(path+' — неверная сетка или пропорции')
  const frames=[],warnings=[]
  for(let r=0;r<rows;r++) for(let c=0;c<columns;c++){
    const frame=measure(image,c*w,r*h,w,h)
    const [l,t,bx,by]=frame.bounds
    if(bx<0 || (!item && !frame.clear)) throw Error(path+' — пустой кадр или нет прозрачности '+frames.length)
    frames.push(frame)
    if(l===0||t===0||bx===w-1||by===h-1) warnings.push(frames.length)
  }
  const scale=item?1:4
  resize(image,lw*columns*scale,lh*rows*scale,key+'.png')
  if(!item) resize(image,lw*columns,lh*rows,key+'-1x.png')
  console.log(key,width+'×'+height,columns+'×'+rows,frames.every(f=>f.clear)?'α':'opaque',warnings.join(','))
  return {key,path,owner,clip,width,height,columns,rows,w,h,lw,lh,scale,frames,warnings}
}

const sheets=[]
for (const {id} of cast) {
  const folder='characters/'+id
  for(const name of fs.readdirSync(root+'/'+folder).sort().filter(n=>n.endsWith('.png'))){
    if(!name.startsWith(id+'_')) throw Error(name)
    sheets.push(inspect(folder+'/'+name,id,name.slice(id.length+1,-4)))
  }
  for(const clip of ['base','walk']) if(!sheets.some(s=>s.owner===id&&s.clip===clip)) throw Error(id+' '+clip)
}
for(const name of fs.readdirSync(root+'/items').sort().filter(n=>n.endsWith('.png')))
  sheets.push(inspect('items/'+name,'','item'))
if(new Set(sheets.map(s=>s.key)).size!==sheets.length) throw Error('Повтор имени')
fs.writeFileSync(out+'/report.json',JSON.stringify(sheets,null,2))
require('./resident-assets.cjs')(out)
console.log(sheets.length,'PNG, кадров',sheets.reduce((n,s)=>n+s.frames.length,0))
