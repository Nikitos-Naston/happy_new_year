const fs=require('node:fs')
const {PNG}=require('pngjs')
const palettes=require('../art/characters/town-residents/palette.json')

function dye(rgb,hex,reference){
  const base=Buffer.from(hex.slice(1),'hex')
  const light=Math.max(...rgb)/reference
  return Array.from(base,channel=>Math.min(255,Math.round(channel*light)))
}

function clothing(x,y,row,[r,g,b],palette){
  if(!palette)return [r,g,b]
  if(y<43&&r>g*1.4&&r>b*1.25){
    return dye([r,g,b],palette.hat,155)
  }
  if(y>=61&&y<=96&&(row===0||x<61)&&g>b*1.58&&r<g*2.3&&r>g*1.14){
    return dye([r,g,b],palette.coat,205)
  }
  return [r,g,b]
}

module.exports=function residents(out){
  const poses=PNG.sync.read(fs.readFileSync('art/characters/town-residents/poses.png'))
  const width=96,height=128,columns=4
  if(poses.width!==width*columns||poses.height!==height*2)throw Error('Неверная сетка новых поз NPC')
  for(const [name,palette] of Object.entries(palettes)){
    const back=PNG.sync.read(fs.readFileSync('public/media/'+name+'.png'))
    if(back.width!==poses.width||back.height!==height)throw Error('Неверная сетка ходьбы '+name)
    const sheet=new PNG({width:back.width,height:height*4})
    back.data.copy(sheet.data,width*columns*height*3*4)
    for(let row=0;row<2;row++)for(let frame=0;frame<columns;frame++){
      const origin=frame*width
      for(let y=0;y<height;y++)for(let x=0;x<width;x++){
        const source=((row*height+y)*poses.width+origin+x)*4
        const a=poses.data[source+3]
        if(!a)continue
        const rgb=poses.data.subarray(source,source+3)
        const color=clothing(x,y,row,rgb,palette)
        sheet.data.set([...color,a],source)
        if(row===1){
          const mirror=((height*2+y)*sheet.width+origin+width-1-x)*4
          sheet.data.set([...color,a],mirror)
        }
      }
    }
    fs.writeFileSync(out+'/npc_'+name+'.png',PNG.sync.write(sheet))
  }
}
