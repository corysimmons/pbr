import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {readFileSync} from 'node:fs'
import {unzipSync,strFromU8} from 'fflate'
import {dimensions} from './dimensions.js'

const url=process.argv[2]||'http://127.0.0.1:5341/'
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--disable-quic']})
try{
 for(const mobile of [true,false]){
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1330,height:870},isMobile:mobile,hasTouch:mobile})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'&&/shader|WebGL/i.test(m.text()))errors.push(m.text())})
  page.setDefaultTimeout(60000)
  await page.goto(url+'?m=cryogen&shape=Cube&tiles=2&scale=1.35&base=0.37&depthScale=0.08&relief=0.2')
  await page.locator('#loading[hidden]').waitFor({state:'attached'})
  const tap=s=>mobile?page.tap(s):page.click(s)
  const figure=page.locator('#figure')
  const shot=async name=>{if(process.env.S)await page.screenshot({path:process.env.S+'/'+name+(mobile?'-mobile':'-desktop')+'.png'})}
  assert(await figure.isHidden())
  await tap('#person')
  assert.equal(await page.getAttribute('#person','aria-pressed'),'true')
  assert.match(await page.textContent('#scaleLabel'),/1.20 m/)
  await page.locator('#figure[style*="height"]').waitFor({state:'visible'})
  const box=await figure.boundingBox()
  assert(box.height>95&&box.x>=0)
  await shot('compare')
  const urlBefore=page.url()
  await tap('#person')
  assert(await figure.isHidden())
  assert.equal(page.url(),urlBefore)
  if(mobile)await tap('#tweak')
  await tap('#heightHelp summary')
  assert.match(await page.textContent('#v_depthScale'),/62.7 mm/)
  assert.match(await page.textContent('#bias'),/-4.6 mm/)
  await shot('help')
  if(mobile)await tap('#right .close')
  if(!mobile){
   await tap('#export')
   await tap('#exportSizes [data-size="1024"]')
   const download=page.waitForEvent('download',{timeout:90000})
   await tap('#download')
   const zip=unzipSync(readFileSync(await (await download).path()))
   const {mapping}=JSON.parse(strFromU8(zip['settings.json']))
   assert.equal(mapping.displacementRangeMeters,dimensions('Cube',.6,2).metersPerUnit*.08)
   assert.equal(mapping.editedDisplacementBiasMeters,-.5*mapping.displacementRangeMeters)
  }
  await tap('#person')
  for(const shape of ['Sphere','Cylinder','Torus','Plane']){
   await tap('#'+shape)
   assert((await page.textContent('#scaleLabel')).endsWith(dimensions(shape,.6,2).meters.toFixed(2)+' m'))
  }
  if(mobile)await page.setViewportSize({width:320,height:640})
  await shot('plane')
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await page.goto(url+'?m=strata&person=1')
  await page.locator('#loading[hidden]').waitFor({state:'attached'})
  assert.equal(await page.getAttribute('#person','aria-pressed'),'true')
  assert(await figure.isVisible())
  await page.goto(url+'?m=brake&person=1')
  await page.locator('#loading[hidden]').waitFor({state:'attached'})
  const personBox=await figure.boundingBox(),scaleBox=await page.locator('#scaleLabel').boundingBox()
  assert(personBox.y+personBox.height<scaleBox.y)
  assert.deepEqual(errors,[])
  console.log(mobile?'touch':'desktop','reference, all shapes, bias and depth passed')
  await page.close()
 }
}finally{await browser.close()}
