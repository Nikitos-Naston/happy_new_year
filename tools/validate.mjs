import {catalog,publicFiles} from './catalog.mjs'
const rows=catalog()
for(const row of rows){
  console.log(row.id,row.publicId,row.placeholder?'ожидает сценария':row.status,row.error??'✓')
  if(!row.placeholder)for(const message of row.warnings??[])console.warn('⚠',message)
}
if(rows.some(r=>r.error))process.exitCode=1
else console.log('Файлов сценариев и ресурсов в выпуске:',publicFiles(rows).size)
