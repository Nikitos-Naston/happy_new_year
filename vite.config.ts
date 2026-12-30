import {defineConfig} from 'vite'
import {catalog,publicFiles} from './tools/catalog.mjs'

export default defineConfig({
  base:'./',
  build:{copyPublicDir:false},
  plugins:[{
    name:'story-catalog',
    configureServer(server){
      server.middlewares.use((req,res,next)=>{
        const path=req.url?.split('?')[0]
        if(path!=='/__studio.json'&&!path?.startsWith('/films/'))return next()
        res.setHeader('Content-Type','application/json')
        res.setHeader('Cache-Control','no-store')
        try {
          const rows=catalog()
          if(path==='/__studio.json')return res.end(JSON.stringify(rows))
          // Explicit local previews stay out of publicFiles and Pages.
          const row=rows.find(r=>!r.placeholder&&(r.status!=='draft'||r.localPreview===true)&&path==='/films/'+r.publicId+'.json')
          if(!row?.film)res.statusCode=404
          res.end(JSON.stringify(row?.film??null))
        }catch(error){
          res.statusCode=500
          res.end(JSON.stringify({error:String(error)}))
        }
      })
    },
    generateBundle(){
      for(const [fileName,source] of publicFiles(catalog()))
        this.emitFile({type:'asset',fileName,source})
    }
  }]
})
