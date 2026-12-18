import {buildPages} from './seo.mjs'
import {buildApi} from './api/build.mjs'
import {buildPaint} from './paint.mjs'
import {existsSync as present, linkSync,unlinkSync,statSync} from 'node:fs'
import {build} from 'esbuild'
import {cpSync,copyFileSync,mkdirSync,existsSync,readFileSync,writeFileSync} from 'node:fs'
mkdirSync('public',{recursive:true})
await build({define:{__PBR_LICENSE__:JSON.stringify(readFileSync('LICENSE','utf8'))},entryPoints:['app.js','export.js'],outdir:'public',target:'es2022',bundle:true,format:'esm',minify:true,legalComments:'external'})
for(const f of ['og-image.jpg','catalog.css','app.css','mark.svg','_headers'])copyFileSync(f,'public/'+f)
copyFileSync('node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2','public/sans.woff2')
copyFileSync('node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2','public/mono.woff2')
let lic=''
for (const dependency of ['@fontsource-variable/manrope','@fontsource/ibm-plex-mono','three','fflate','fast-png','iobuffer','pako']){
 for (const suffix of ['LICENSE','LICENSE.md','LICENSE.txt']){
   let name='node_modules/'+dependency+'/'+suffix
   if(existsSync(name)){lic+=dependency+'\n'+readFileSync(name,'utf8')+'\n\n';break}
 }
}
writeFileSync('public/licenses.txt',lic)
cpSync('help','public/help',{recursive:true})
cpSync('lighting','public/lighting',{recursive:true})
const index=JSON.parse(readFileSync('maps/index.json','utf8'))
mkdirSync('public/maps',{recursive:true})
for(const {id} of index){
 if(!/^[a-z0-9]+$/.test(id)) throw new Error('Invalid id')
 mkdirSync('public/maps/'+id,{recursive:true})
 for(let item of ['small_albedo.webp','small_arm.webp','small_height.webp','small_normal.webp','tile.webp','albedo.png','normal.png','height.png','arm.png','raw_roughness.png','raw_basecolor.png','raw_ao.png']){
  let base='maps/'+id+'/'+item
  let dest='public/'+base
  if(!present(base))throw Error('Missing '+base+'. Install the release packs with python3 tools/download.py first.')
  if(present(dest)){
    if(statSync(base).ino===statSync(dest).ino)continue
    unlinkSync(dest)
  }
  try{linkSync(base,dest)}catch{copyFileSync(base,dest)}
 }
}
buildPaint()
const tags=JSON.parse(readFileSync('tags.json','utf8'))
const presets=JSON.parse(readFileSync('presets.json','utf8'))
const tileSizes=JSON.parse(readFileSync('tile-sizes.json','utf8'))
for(const material of index){
 material.size=Object.hasOwn(tileSizes,material.id)?tileSizes[material.id]:material.size
 if(!Number.isFinite(material.size)||material.size<=0)throw Error('Invalid tile width for '+material.id)
 material.tags=tags[material.id]??[material.kind]
 if(presets[material.id]){
  material.defaults={...material.defaults,...presets[material.id]}
 }
}
writeFileSync('public/maps/index.json',JSON.stringify(index))

buildApi(index)
buildPages(index)
