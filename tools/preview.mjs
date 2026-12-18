import {existsSync,readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'

const index=JSON.parse(readFileSync('public/maps/index.json','utf8'))
const offline=index.every(({id})=>existsSync('public/maps/'+id+'/4k/height.png'))
const [cmd,...args]=offline?
 ['python3','-m','http.server','5341','--bind','127.0.0.1','-d','public']:
 ['wrangler','dev','--config','wrangler.example.jsonc','--local','--port','5341','--ip','127.0.0.1']
const child=spawnSync(cmd,args,{stdio:'inherit'})
if(child.error)throw child.error
process.exitCode=child.status??1
