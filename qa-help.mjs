import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--disable-quic']})
const base=process.argv[2]||'http://127.0.0.1:5341/'
try{
 for(const [width,height,mobile] of [[1360,890,false],[390,844,true],[320,640,true],[844,390,true],[825,714,false]]){
  const p=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(30000)
  const shot=async name=>{if(process.env.S)await p.screenshot({path:process.env.S+'/'+width+'-'+name+'.png'})}
  const tap=el=>mobile?el.tap():el.click()
  const pop=p.locator('#settingHelp')
  await p.goto(base+'?m=cryogen&shape=Cube')
  await p.waitForFunction(()=>document.querySelector('#loading').hidden)
  if(mobile)await tap(p.locator('#tweak'))
  const state=()=>p.evaluate(()=>[location.href,...Array.from(document.querySelectorAll('#params input, #params select'),el=>el.type==='checkbox'?el.checked:el.value)])
  const initial=await state()
  assert.equal(await p.locator('.helpButton').count(),19)
  const images=new Set()
  for(const tab of ['surface','lighting']){
   if(tab==='lighting')await tap(p.locator('#light'))
   const buttons=p.locator('#'+tab+' .helpButton')
   for(const button of await buttons.all()){
    const name=(await button.getAttribute('aria-label')).replace('Explain ','')
    await tap(button)
    assert(await pop.isVisible(),width+' failed to open '+name)
    assert.equal(await pop.locator('strong').textContent(),name)
    await pop.locator('img').evaluate(img=>img.decode())
    const src=await pop.locator('img').getAttribute('src')
    images.add(src)
    const box=await pop.boundingBox()
    assert(box&&box.x>=0&&box.y>=0&&box.x+box.width<=width&&box.y+box.height<=height,'popup outside viewport '+name+' '+width)
    assert.equal(await button.getAttribute('aria-expanded'),'true')
    if(['Height strength','Midpoint','Mesh depth','Roughness','Show backdrop','HDRI environment','Background','Environment light'].includes(name))await shot(name.replaceAll(' ','-'))
    if(name==='Midpoint'){
     await p.keyboard.press('Escape')
     assert(await p.locator('#right').isVisible())
     assert(await button.evaluate(b=>document.activeElement===b))
    }else if(name==='Tint'){
     await tap(button)
    }else if(name==='Metallic'){
     await tap(p.locator('.brand'))
    }else await tap(pop.locator('button'))
    assert(await pop.isHidden(),name+' was not dismissed')
   }
  }
  assert.equal(images.size,19)
  await tap(p.locator('#edit'))
  const button=p.getByRole('button',{name:'Explain Tint',exact:true})
  await button.focus()
  await p.keyboard.press('Enter')
  assert(await pop.isVisible())
  await p.keyboard.press('Escape')
  assert(await pop.isHidden())
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.getElementById('params').scrollWidth<=document.getElementById('params').clientWidth),true,'layout overflow '+width)
  assert.deepEqual(await state(),initial)
  assert.deepEqual(errors,[])
  console.log(width,height,'passed all inspector buttons, images, bounds, dismissal, focus and unchanged settings')
  await p.close()
 }
}finally{await browser.close()}
