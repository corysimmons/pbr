import {existsSync} from 'node:fs'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {parseArgs} from 'node:util'
import {build} from '../export.js'
const {values:{format,kind,out,size},positionals:ids}=parseArgs({options:{size:{type:'string',default:'2048'},format:{type:'string',default:'unreal'},kind:{type:'string'},out:{type:'string',default:'dist/exports'}},allowPositionals:true})
const readJson=async name=>JSON.parse(await readFile(name,'utf8'))
const index=await readJson('maps/index.json'),defaults=await readJson('presets.json'),sizes=await readJson('tile-sizes.json'),tags=await readJson('tags.json'),license=await readFile('LICENSE','utf8')
const items=index.filter(m=>(!ids.length||ids.includes(m.id))&&(!kind||m.kind===kind))
if(!['unreal','gl','dx','original'].includes(format)||!items.length||ids.some(id=>!items.find(m=>m.id===id)))throw Error('Usage: node tools/export.mjs [--format unreal|gl|dx|original] [--size 1024|2048|4096] [--kind wood] [cryogen oiled ...]')
await mkdir(out,{recursive:true})
for(const m of items){
 if(!/^[a-z0-9]+$/.test(m.id))throw Error('Invalid ID')
 m.size=sizes[m.id]??m.size
 m.tags=tags[m.id]??[m.kind]
 const s={shape:'Cube',hdri:'',sky:false,spin:false,rig:0,channel:'render',back:'#383e46',tint:'#ffffff',scale:1,rough:0,metal:0,...m.defaults,...defaults[m.id]}
 const bytes=await build({m,s,kind:format,size:Number(size)},async path=>new Response(await readFile(existsSync('public'+path)?'public'+path:'.'+path)),license)
 const file=out+'/'+m.id+'-'+format+'-'+size+'.zip'
 await writeFile(file,bytes)
 console.log(file)
}
