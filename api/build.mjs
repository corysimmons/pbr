import {readFileSync,writeFileSync,mkdirSync,cpSync,copyFileSync,existsSync} from 'node:fs'
import {levels,channels,mapPath} from '../request.js'
import {dimensions} from '../dimensions.js'

const read=f=>JSON.parse(readFileSync(f,'utf8'))
const root='public/api/v1'
const repo='https://github.com/corysimmons/pbr'
const url=path=>new URL(path,process.env.SITE_ORIGIN||'https://pbr.corysimmons.com/').href
const api=name=>url('/api/v1/'+name)
const save=(file,object)=>writeFileSync(root+'/'+file,JSON.stringify(object)+'\n')
const groups=read('api/collections.json')
const stats=read('api/appearance.json')
// Suggested applications are separate from observations about the finish.
const uses={
 armor:['armor','ballistic','camouflage','military'],
 weapons:['grip','gunmetal','walnut','twill','brushed'],
 vehicles:['tire','tread','camouflage','rivets','pipes'],
 spacecraft:['sci-fi','hatch','foil','electronics'],
 machinery:['machinery','electronics','grille','gasket','pipes','welded','girders'],
 walls:['wall','slab','panel','corrugated','planks'],
 floors:['floor','tread','planks','slab','asphalt','terrazzo'],
 bunkers:['concrete','girders','armor','hatch'],
 fabric:['cloth','leather','twill'],
 arctic:['ice','permafrost','frozen'],
 desert:['sand','sandstone','regolith','salt'],
 temperate:['forest','wood','grass','moss','leaves'],
 volcanic:['lava','volcanic','basalt']
}
const palette=new Set('black gray white tan brown gold orange yellow red teal blue green'.split(' '))
const related={
 worn:['weathered'],rust:['rusty','oxidized'],paint:['painted'],peeling:['flaking'],
 panel:['modular'],electronics:['circuitry'],hexagonal:['hex'],planks:['boards'],
 gravel:['pebbles'],woven:['weave'],ribbed:['ridges'],grille:['screen'],tread:['traction']
}
function features(m){
 const statsFor=stats[m.id]
 if(!statsFor)throw Error('Missing appearance data for '+m.id+' (run python3 api/measure.py)')
 const use=Object.keys(uses).filter(k=>uses[k].some(tag=>m.tags.includes(tag))||groups[k].split(' ').includes(m.id))
 const {color,contrast,roughness,metallic}=statsFor
 const rgb=color.slice(1).match(/../g).map(x=>parseInt(x,16))
 const luma=Math.round(.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2])
 const colors=m.tags.filter(t=>palette.has(t))
 const terms=m.tags.flatMap(tag=>related[tag]??[])
 terms.push(luma<85?'dark':luma>155?'light':'midtone',roughness>=.58?'matte':roughness<.34?'glossy':'satin',contrast>30?'busy':'subtle')
 if(metallic>.6)terms.push('metallic')
 return {uses:use,colors,keywords:[...new Set(terms)].filter(t=>!m.tags.includes(t)),...statsFor}
}
export function buildApi(index){
 for(const dir of ['materials','collections','kinds'])mkdirSync(root+'/'+dir,{recursive:true})
 const packs=read('packs.json')
 const release=packs.release
 const records=index.map(m=>({id:m.id,name:m.name,kind:m.kind,tags:m.tags,tileMeters:m.size,resolution:m.res,resolutions:levels,...features(m)}))
 const byId=new Map(records.map(m=>[m.id,m]))
 const links=id=>({details:api('materials/'+id+'.json'),thumbnail:url('/maps/'+id+'/tile.webp'),viewer:url('/?m='+id+'&preset=1')})
 const catalog={version:1,release,count:records.length,base:url('/'),templates:links('REPLACE'),materials:records}
 save('catalog.json',catalog)
 for(const [i,m] of index.entries()){
  const id=m.id
  const defaults={shape:'Cube',tint:'#ffffff',back:'#383e46',spin:false,sky:false,rig:0,hdri:'',channel:'render',metal:0,rough:0,scale:1,...m.defaults}
  const depth=dimensions('Cube',m.size,defaults.tiles).metersPerUnit*defaults.depthScale
  const pack=packs.packs.find(p=>p.ids.includes(m.id))
  const mapsBySize=Object.fromEntries(levels.map(size=>[size,Object.fromEntries(channels.map(k=>[k,url(mapPath(id,k,size))]))]))
  const maps=mapsBySize[m.res]
  save('materials/'+id+'.json',{version:1,release,...records[i],...links(id),maps,mapsBySize,defaults,
   input:{albedo:'sRGB',normal:'OpenGL +Y',flipX:false,arm:['ambientOcclusion','roughness','metallic'],height:'linear uint16',adjustmentsBaked:false},
   mapping:{tileMeters:m.size,scaledTileMeters:m.size*defaults.scale,repeat:defaults.tiles/defaults.scale,cubeDisplacementMeters:depth,editedBiasMeters:-depth/2},
   pack:pack?{url:repo+'/releases/download/'+packs.release+'/'+pack.file,sha256:pack.sha256,bytes:pack.bytes}:null})
 }
 function list(dir,key,rows){
  const items=rows.map(({id,name,kind,tileMeters,color})=>({id,name,kind,tileMeters,color,...links(id)}))
  const meta={key,release,count:items.length,url:api(dir+'/'+key+'.json')}
  if(dir==='collections')meta.sheet=api('sheets/'+key+'.jpg')
  save(dir+'/'+key+'.json',{...meta,items})
  return meta
 }
 const kinds=[...new Set(records.map(m=>m.kind))].sort().map(k=>list('kinds',k,records.filter(m=>m.kind===k)))
 const collections=Object.entries(groups).map(([k,ids])=>list('collections',k,ids.split(' ').map(id=>byId.get(id))))
 save('index.json',{version:1,release,count:records.length,catalog:api('catalog.json'),templates:catalog.templates,guide:url('/llms.txt'),client:api('pbr.py'),kinds,collections,repository:repo,bulk:repo+'/releases/latest',license:'MIT'})
 cpSync('api/sheets',root+'/sheets',{recursive:true})
 copyFileSync('api/pbr.py',root+'/pbr.py')
 copyFileSync('LICENSE','public/LICENSE.txt')
 copyFileSync('NOTICE.md','public/NOTICE.md')
 writeFileSync('public/llms.txt',readFileSync('api/llms.txt','utf8').replaceAll('https://pbr.corysimmons.com/',url('/')))
}
