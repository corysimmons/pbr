import {strict as assert} from 'node:assert'
import {readFileSync,existsSync} from 'node:fs'
const read=f=>JSON.parse(readFileSync(f))
const local=url=>'public'+new URL(url).pathname
const root=read('public/api/v1/index.json'),db=read(local(root.catalog))
const {packs,release}=read('packs.json')
const recipes=read('tools/procedural/recipes.json')
const catalog=new Map(db.materials.map(m=>[m.id,m]))
assert.equal(release,'v'+read('package.json').version)
assert.equal(root.release,release)
assert.equal(db.release,release)
const materials=read('public/maps/index.json')
const ids=new Set(materials.map(m=>m.id))
assert.equal(ids.size,root.count)
assert.equal(root.count,db.materials.length)
assert.equal(packs.flatMap(p=>p.ids).length,root.count)
for(const m of materials){
 const item=read('public/api/v1/materials/'+m.id+'.json')
 const record=catalog.get(m.id),recipe=recipes[m.id]
 const pack=packs.find(p=>p.ids.includes(m.id))
 assert.equal(item.release,release)
 assert.equal(item.pack.url,root.repository+'/releases/download/'+release+'/'+pack.file)
 assert.equal(item.pack.bytes,pack.bytes)
 assert.equal(item.tileMeters,m.size)
 assert.equal(record.tileMeters,m.size)
 assert.equal(recipe.size,m.size)
 assert.deepEqual(recipe.defaults,m.defaults)
 assert.deepEqual(recipe.tags,m.tags)
 assert.deepEqual(record.tags,m.tags)
 assert.deepEqual(item.tags,m.tags)
 assert.equal(item.tags[0],item.kind)
 assert.equal(new Set(item.tags).size,item.tags.length)
 assert(item.colors.length&&item.colors.every(t=>item.tags.includes(t)))
 for(const tag of ({
  electronics:['electronics'],circuit:['electronics'],tread:['tread'],tire:['tread'],
  hex:['hexagonal','pattern'],rivets:['rivets'],grille:['mesh'],mesh:['mesh'],
  flaking:['peeling'],ice:['ice'],gravel:['gravel']
 })[recipe.form]??[])assert(item.tags.includes(tag),m.id+' missing '+tag)
 if(recipe.form==='brush')assert(!item.tags.includes('rivets'))
 if(recipe.form==='sand')assert(!item.tags.includes('tile'))
 if(recipe.kind==='carbon')assert(!item.tags.includes('metal'))
 assert.equal(item.name,m.name)
 assert.equal(item.resolution,m.res)
 assert.equal(item.pack.sha256,pack.sha256)
 for(const [k,v] of Object.entries(m.defaults))assert.equal(item.defaults[k],v)
 for(const [k,v] of Object.entries(db.templates))assert.equal(item[k],v.replace('REPLACE',m.id))
 assert(existsSync(local(item.thumbnail)))
 assert.deepEqual(item.resolutions,[1024,2048,4096])
 assert.deepEqual(item.maps,item.mapsBySize[2048])
 for(const size of item.resolutions){
  for(const [channel,url] of Object.entries(item.mapsBySize[size])){
   assert.equal(local(url),'public/maps/'+m.id+'/'+size/1024+'k/'+channel+'.png')
   if(process.env.PBR_REMOTE!=='1')assert(existsSync(local(url)),url)
  }
 }
 assert(item.mapping.cubeDisplacementMeters>=0)
 assert(item.roughness>=0&&item.roughness<=1&&item.metallic>=0&&item.metallic<=1)
}
for(const group of [...root.kinds,...root.collections]){
 const {items:rows,release:groupRelease}=read(local(group.url))
 assert.equal(groupRelease,release)
 assert.equal(rows.length,group.count)
 assert.equal(new Set(rows.map(m=>m.id)).size,group.count)
 for(const item of rows)assert.equal(item.tileMeters,catalog.get(item.id).tileMeters)
 if(group.sheet)assert(existsSync(local(group.sheet)))
 else {
  const page=readFileSync('public/materials/'+group.key+'/index.html','utf8')
  for(const m of rows)assert(page.includes('/?m='+m.id+'"'))
 }
}
console.log('Verified',ids.size,'material records,',root.kinds.length,'categories and',root.collections.length,'collections')
