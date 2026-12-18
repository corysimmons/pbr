import {readFileSync,writeFileSync,mkdirSync,cpSync,copyFileSync,existsSync} from 'node:fs'
import {mapOptions,mapPath} from '../request.js'
import {dimensions} from '../dimensions.js'

const read=f=>JSON.parse(readFileSync(f,'utf8'))
const root='public/api/v1'
const repo='https://github.com/corysimmons/pbr'
const url=path=>new URL(path,process.env.SITE_ORIGIN||'https://pbr.corysimmons.com/').href
const api=name=>url('/api/v1/'+name)
const save=(file,object)=>writeFileSync(root+'/'+file,JSON.stringify(object)+'\n')
const groups=read('api/collections.json')
const stats=read('api/appearance.json')
const uses={
 armor:/armor|ceramic|^carbon |ballistic|resin|mortar|field wear|polymer|carrier tiles|laminate|hide|primer|camo|canopy/i,
 weapons:/grip|gasket|bore|cast iron|brass|carbide|black|ribbed|twill|walnut|casing|scars|hammer|strut|gunmetal/i,
 vehicles:/tire|offroad|chassis|drum|cab|traction|hatchway|engine|scrap|armature|wreck|tread|drive chain|wear|cargo/i,
 spacecraft:/airlock|slab|shield|turbine|cell|gimbal|cruiser|ship|pressure|hull|freighter|aboard|armory|heat|conduit|reactor|deck|ablative|foil|strut|armor/i,
 machinery:/turbine|conduit|board|chassis|gear|extrusion|insulator|rack|engine|logic|shock|cool|rail|loom|rib|seal|mesh|convector|press|cell|reactor|chain|instrument|switch|module|hose|intake|wire|pipe|piston|coil|compressor|valve|fan|weld|strainer/i,
 walls:/wall|slab|cladding|rampart|roller door|pylon|panel|armory|riv[e]t|plating|press|concrete|plywood|pallet|plank/i,
 floors:/deck|traction|grate|stomp|plate|floor|tread|tarmac|runway|grip mat|terrazzo|ridges|service lift|planks/i,
 bunkers:/bunker|concrete|cladding|crate|blast|grate|rampart|armory|panel|roller door/i,
 fabric:/cloth|fabric|nylon|canvas|woven|leather|hide|strap|pack|suit|harness|mesh|baffle/i,
 arctic:/winter|arctic|glacial|permafrost|drift ice|polar|pack ice|icecap/i,
 desert:/badlands|dune|canyon|sand|dry mud|salt flat|red beds/i,
 temperate:/northern|forest|pine|timber|wood|grass|peat|moss|loam|litter/i,
 volcanic:/lava|volcanic|sulfur|caldera|obsidian|basalt|scoria/i
}
function colorName(c){
 const [r,g,b]=c.slice(1).match(/../g).map(x=>parseInt(x,16))
 const mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn
 const h=d?((mx===r?(g-b)/d:mx===g?(b-r)/d+2:(r-g)/d+4)*60+360)%360:0
 if(mx<42)return 'black'
 if(d<14||d<mx*.1)return mn>175?'white':'gray'
 if(h<13||h>=345)return 'red'
 if(h<45)return mx<150?'brown':d<60?'tan':'orange'
 return h<68?'yellow':h<165?'green':h<190?'teal':h<260?'blue':h<310?'purple':'pink'
}
const extra=[
 [/cryogen|flaked|peeling|oxide primer|showing|mortar|rust|wildfire|flak|worn|blister|patina/i,'weathered chipped worn'],
 [/cryogen|flaked|mortar|primer showing|wildfire/i,'peeling paint'],
 [/navy|cryo blue|storm blue|dock blue/i,'blue'],
 [/armory|grid|panel|wall plate|airlock|armor|carrier|cruiser|conduit|power module|server|reactor/i,'sci-fi panel modular'],
 [/fiber|twill|carbon|laminate/i,'composite'],
 [/brass|copper|bronze|nickel|steel|metal|iron|aluminum|titanium|cast/i,'metal'],
 [/olive|canopy|field wear|armor hide|army/i,'military green'],
 [/pallet|plank|sleeper/i,'planks boards'],
 [/gravel|scree|washout|road base/i,'pebbles gravel'],
 [/weave|cloth|canvas|pack|suit|ballistic/i,'fabric textile'],
 [/rail|tread|grate|grip|traction|deck|mat\b/i,'pattern tread']
]
function features(m){
 const statsFor=stats[m.id]
 if(!statsFor)throw Error('Missing appearance data for '+m.id+' (run python3 api/measure.py)')
 const txt=[m.name,m.id,...m.tags].join(' ')
 const use=Object.keys(uses).filter(k=>uses[k].test(txt)||groups[k].split(' ').includes(m.id))
 const {color,accent,contrast,roughness,metallic}=statsFor
 const rgb=color.slice(1).match(/../g).map(x=>parseInt(x,16))
 const luma=Math.round(.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2])
 const colors=[...new Set([colorName(color),colorName(accent)])]
 const terms=extra.filter(([r])=>r.test(txt)).flatMap(([,tags])=>tags.split(' '))
 if(m.kind==='paint')terms.push('metal','painted')
 if(m.kind==='stone')terms.push('terrain','ground')
 terms.push(luma<85?'dark':luma>155?'light':'midtone',roughness>=.58?'matte':roughness<.34?'glossy':'satin',contrast>30?'busy':'subtle')
 if(metallic>.6)terms.push('metallic')
 return {uses:use,colors,keywords:[...new Set(terms)].filter(t=>!m.tags.includes(t)),...statsFor}
}
export function buildApi(index){
 for(const dir of ['materials','collections','kinds'])mkdirSync(root+'/'+dir,{recursive:true})
 const packs=read('packs.json')
 const records=index.map(m=>({id:m.id,name:m.name,kind:m.kind,tags:m.tags,tileMeters:m.size,resolution:m.res,...features(m)}))
 const byId=new Map(records.map(m=>[m.id,m]))
 const links=id=>({details:api('materials/'+id+'.json'),thumbnail:url('/maps/'+id+'/tile.webp'),viewer:url('/?m='+id+'&preset=1')})
 const catalog={version:1,count:records.length,base:url('/'),templates:links('REPLACE'),materials:records}
 save('catalog.json',catalog)
 for(const [i,m] of index.entries()){
  const id=m.id,opt=mapOptions[id]||{}
  const defaults={shape:'Cube',tint:'#ffffff',back:'#383e46',spin:false,sky:false,rig:0,hdri:'',channel:'render',metal:0,rough:0,scale:1,...m.defaults}
  const depth=dimensions('Cube',m.size,defaults.tiles).metersPerUnit*defaults.depthScale
  const pack=packs.packs.find(p=>p.ids.includes(m.id))
  const maps=Object.fromEntries(['albedo','normal','arm','height'].map(k=>[k,url(mapPath(id,k))]))
  for(const path of Object.values(maps))if(!existsSync('public'+new URL(path).pathname))throw Error('Missing '+path)
  save('materials/'+id+'.json',{version:1,...records[i],...links(id),maps,defaults,
   input:{albedo:'sRGB',normal:opt.normalGL?'OpenGL +Y':'DirectX -Y',flipX:!!opt.flipX,arm:['ambientOcclusion','roughness','metallic'],height:'linear uint16',adjustmentsBaked:false},
   mapping:{tileMeters:m.size,scaledTileMeters:m.size*defaults.scale,repeat:defaults.tiles/defaults.scale,cubeDisplacementMeters:depth,editedBiasMeters:-depth/2},
   pack:pack?{url:repo+'/releases/download/'+packs.release+'/'+pack.file,sha256:pack.sha256,bytes:pack.bytes}:null})
 }
 function list(dir,key,rows){
  const items=rows.map(({id,name,kind,tileMeters,color})=>({id,name,kind,tileMeters,color,...links(id)}))
  const meta={key,count:items.length,url:api(dir+'/'+key+'.json')}
  if(dir==='collections')meta.sheet=api('sheets/'+key+'.jpg')
  save(dir+'/'+key+'.json',{...meta,items})
  return meta
 }
 const kinds=[...new Set(records.map(m=>m.kind))].sort().map(k=>list('kinds',k,records.filter(m=>m.kind===k)))
 const collections=Object.entries(groups).map(([k,ids])=>list('collections',k,ids.split(' ').map(id=>byId.get(id))))
 save('index.json',{version:1,count:records.length,catalog:api('catalog.json'),templates:catalog.templates,guide:url('/llms.txt'),client:api('pbr.py'),kinds,collections,repository:repo,bulk:repo+'/releases/latest',license:'MIT'})
 cpSync('api/sheets',root+'/sheets',{recursive:true})
 copyFileSync('api/pbr.py',root+'/pbr.py')
 copyFileSync('LICENSE','public/LICENSE.txt')
 copyFileSync('NOTICE.md','public/NOTICE.md')
 writeFileSync('public/llms.txt',readFileSync('api/llms.txt','utf8').replaceAll('https://pbr.corysimmons.com/',url('/')))
}
