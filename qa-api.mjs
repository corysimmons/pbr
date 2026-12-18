import {strict as assert} from 'node:assert'
import {readFileSync,existsSync} from 'node:fs'
const read=f=>JSON.parse(readFileSync(f))
const local=url=>'public'+new URL(url).pathname
const root=read('public/api/v1/index.json'),db=read(local(root.catalog))
const packs=read('packs.json').packs
const materials=read('public/maps/index.json')
const ids=new Set(materials.map(m=>m.id))
assert.equal(ids.size,root.count)
assert.equal(root.count,db.materials.length)
assert.equal(packs.flatMap(p=>p.ids).length,root.count)
for(const m of materials){
 const item=read('public/api/v1/materials/'+m.id+'.json')
 assert.equal(item.tileMeters,m.size)
 assert.equal(item.name,m.name)
 assert.equal(item.resolution,m.res)
 assert.equal(item.pack.sha256,packs.find(p=>p.ids.includes(m.id)).sha256)
 for(const [k,v] of Object.entries(m.defaults))assert.equal(item.defaults[k],v)
 for(const [k,v] of Object.entries(db.templates))assert.equal(item[k],v.replace('REPLACE',m.id))
 for(const url of [item.thumbnail,...Object.values(item.maps)])assert(existsSync(local(url)),url)
 assert(item.mapping.cubeDisplacementMeters>=0)
 assert(item.roughness>=0&&item.roughness<=1&&item.metallic>=0&&item.metallic<=1)
}
for(const group of [...root.kinds,...root.collections]){
 const rows=read(local(group.url)).items
 assert.equal(rows.length,group.count)
 assert.equal(new Set(rows.map(m=>m.id)).size,group.count)
 for(const item of rows)assert(ids.has(item.id))
 if(group.sheet)assert(existsSync(local(group.sheet)))
 else {
  const page=readFileSync('public/materials/'+group.key+'/index.html','utf8')
  for(const m of rows)assert(page.includes('/?m='+m.id+'"'))
 }
}
console.log('Verified',ids.size,'material records,',root.kinds.length,'categories and',root.collections.length,'collections')
