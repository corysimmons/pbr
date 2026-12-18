// Keep the on-disk catalog and the recipes embedded in downloadable packs together.
import {readFileSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
const read=name=>JSON.parse(readFileSync(name,'utf8'))
const tags=read('tags.json'),sizes=read('tile-sizes.json'),presets=read('presets.json')
const file='tools/procedural/recipes.json'
const recipes=read(file),index=read('maps/index.json')
const ids=index.map(m=>m.id).sort()
for(const source of [tags,sizes,presets,recipes])assert.deepEqual(Object.keys(source).sort(),ids)
const check=process.argv.includes('--check')
for(const m of index){
 const id=m.id,r=recipes[id]
 assert.equal(m.name,r.name)
 assert.equal(m.kind,r.kind)
 assert.equal(tags[id][0],m.kind)
 assert.equal(new Set(tags[id]).size,tags[id].length)
 assert(Number.isFinite(sizes[id])&&sizes[id]>0,id)
 for(const row of [r,m]){
  const current={tags:tags[id],size:sizes[id],defaults:presets[id]}
  if(check)for(const [key,value] of Object.entries(current))assert.deepEqual(row[key],value,id+' '+key+' is stale')
  else Object.assign(row,current)
 }
}
if(!check){
 writeFileSync('maps/index.json',JSON.stringify(index)+'\n')
 // Avoid rewriting equivalent number literals in the shipped recipe snapshots.
 if(JSON.stringify(read(file))!==JSON.stringify(recipes))writeFileSync(file,JSON.stringify(recipes,null,1)+'\n')
}
console.log(check?'Verified':'Synchronized',ids.length,'material recipes and catalog entries')
