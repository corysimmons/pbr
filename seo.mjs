import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
const base=new URL(process.env.SITE_ORIGIN||'https://pbr.corysimmons.com/').origin
const repo='https://github.com/corysimmons/pbr'
const categories={
 carbon:['Carbon fiber','Compare woven and forged carbon for fairings, panels and composite shells. Rotate the light to see the pattern in the reflections.'],
 cloth:['Cloth and fabric','Inspect the weave of canvas, workwear and quilted fabric. Use the scale reference to judge how many stitches should fit on a strap or garment.'],
 concrete:['Concrete','Find a finish for a bunker, barrier or industrial floor. Check the exposed aggregate and seams against the six-foot figure.'],
 leather:['Leather','Compare grain and wear for grips, seats and straps. Try a grazing light to check the normal strength before exporting.'],
 metal:['Metal','Explore hammered bronze, worn steel and industrial panels. Switch to the roughness view to see where a highlight will break up.'],
 paint:['Painted metal','Compare chipped coatings, weathered panels and painted armor. Inspect the height and metallic maps where paint gives way to bare metal.'],
 polymer:['Polymer','Find molded and textured finishes for housings and equipment. Adjust roughness under a studio light to compare satin and glossy surfaces.'],
 rubber:['Rubber','Inspect tread, ridges and grip patterns for tires, seals and handles. Try the cylinder to see how each pattern wraps.'],
 stone:['Stone and terrain','Explore dry mud, gravel, rock and ice. Preview a plane with multiple repeats to check the scale for a landscape.'],
 wood:['Wood','Compare grain direction and surface finish for planks, furniture and grips. Rotate the light over Oiled Walnut to see the sheen.']
}
const html=t=>t.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
function meta(title,description,path,schema){
 const url=base+path, image=base+'/og-image.jpg'
 const alt='667 free, open-source PBR materials with previews of flaked paint, carbon fiber and hammered bronze.'
 return '<title>'+html(title)+'</title>\n<meta name="description" content="'+html(description)+'">\n<link rel="canonical" href="'+url+'">\n'+Object.entries({
 'og:type':'website','og:site_name':'PBR Surface Library','og:title':title,'og:description':description,'og:url':url,'og:image':image,
 'og:image:type':'image/jpeg','og:image:width':1200,'og:image:height':630,'og:image:alt':alt,
 'twitter:card':'summary_large_image','twitter:title':title,'twitter:description':description,'twitter:image':image,'twitter:image:alt':alt
 }).map(([k,v])=>'<meta '+(k.startsWith('og:')?'property':'name')+'="'+k+'" content="'+html(String(v))+'">').join('\n')+
 '\n<script type="application/ld+json">'+JSON.stringify({'@context':'https://schema.org',name:title,description,url,image,...schema}).replaceAll('<','\\u003c')+'</script>'
}
export function buildPages(items){
 const title=items.length+' Free PBR Materials for Unreal Engine & Blender'
 const desc='Preview 1K, 2K and 4K procedural textures in 3D, adjust roughness and displacement, and export PBR maps for Unreal Engine, Blender and glTF. Free under the MIT license.'
 const markup=meta(title,desc,'/',{'@type':'Dataset',creator:{'@type':'Person',name:'Cory Simmons',url:'https://corysimmons.com/'},license:base+'/LICENSE.txt',isAccessibleForFree:true,distribution:{'@type':'DataDownload',contentUrl:base+'/api/v1/catalog.json',encodingFormat:'application/json'}})
 writeFileSync('public/index.html',readFileSync('index.html','utf8').replace('<!--metadata-->',markup))
 const urls=['/']
 const link=k=>'/materials/'+k+'/'
 for(const [k,[label,info]] of Object.entries(categories)){
  const group=items.filter(m=>m.kind===k)
  const path=link(k)
  urls.push(path)
  const title=group.length+' Free '+label+' PBR Materials'
  const tags=meta(title,info,path,{'@type':'CollectionPage',isAccessibleForFree:true})
  const nav=Object.entries(categories).map(([id,[name]])=>'<a href="'+link(id)+'"'+(k===id?' aria-current="page"':'')+'>'+name+'</a>').join('')
  const cards=group.map(m=>'<a href="/?m='+m.id+'"><img loading="lazy" width="240" height="240" src="/maps/'+m.id+'/tile.webp" alt="'+html(m.name)+' material swatch"><b>'+html(m.name)+'</b><small>'+m.size+' m per tile &middot; 1K / 2K / 4K</small></a>').join('')
  mkdirSync('public'+path,{recursive:true})
  writeFileSync('public'+path+'index.html','<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+tags+
   '<link rel="stylesheet" href="/catalog.css"><link rel="icon" href="/mark.svg"></head><body><header><a href="/"><img width="32" height="32" src="/mark.svg" alt=""> PBR Surface Library</a><a href="'+repo+'/releases/latest">Bulk downloads ↗</a></header><main><h1>'+title+'</h1><p>'+info+
   '</p><p>Select a material to edit it in 3D and download textures for Unreal Engine, Blender or glTF. Tile sizes are approximate.</p><nav>'+nav+'</nav><section aria-label="Materials">'+cards+'</section></main><footer>By <a href="https://corysimmons.com/">Cory Simmons</a> · <a href="/LICENSE.txt">MIT license</a> · <a href="/NOTICE.md">Credits</a> · <a href="/llms.txt">API guide</a></footer></body></html>')
 }
 writeFileSync('public/robots.txt','User-agent: *\nAllow: /\nSitemap: '+base+'/sitemap.xml\n')
 writeFileSync('public/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+urls.map(path=>'<url><loc>'+base+path+'</loc></url>').join('\n')+'\n</urlset>\n')
}
