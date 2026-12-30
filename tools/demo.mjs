import fs from 'node:fs'
import {standalone} from './standalone.mjs'

const key=process.argv[2]??'demo'
fs.writeFileSync('Hello-Kind-World-'+(key==='demo'?'Demo':key)+'.html',standalone(key))
