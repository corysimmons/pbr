import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const url=process.argv[2]||'http://127.0.0.1:5341/'
const index=await (await fetch(url+'maps/index.json')).json()
const cryo=index.find(m=>m.id==='cryogen')
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--disable-quic']})
try{
 for(const mobile of [false,true]){
  const page=await browser.newPage({isMobile:mobile,hasTouch:mobile,viewport:mobile?{width:390,height:844}:{width:1460,height:960}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const ready=()=>page.locator('#loading[hidden]').waitFor({state:'attached'})
  const open=async link=>{await page.goto(link,{waitUntil:'domcontentloaded'});await ready()}
  const reload=async()=>{await page.reload({waitUntil:'domcontentloaded'});await ready()}
  const tap=sel=>mobile?page.tap(sel):page.click(sel)
  const nav=async sel=>{await tap(sel);await ready()}
  const set=async(id,v)=>page.locator('#'+id).evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}))},v)
  const input=id=>page.inputValue('#'+id)
  const defaults=async()=>{
   assert.equal(await input('tiles'),'1')
   assert.equal(await input('scale'),'1')
   assert.equal(+await input('depthScale'),cryo.defaults.depthScale)
   assert.equal(await input('channel'),'render')
   assert.equal(await page.getAttribute('#Cube','aria-pressed'),'true')
  }
  await open(url)
  await page.evaluate(()=>{
   localStorage.setItem('pbr-v2/surface/cryogen','{"relief":1.47,"depthScale":0.16}')
   localStorage.setItem('pbr-v3/surface/cryogen','{"tiles":3,"scale":1.3}')
   localStorage.setItem('pbr-v3/view','{"shape":"Plane","channel":"rough"}')
  })
  const storage=()=>page.evaluate(()=>JSON.stringify(localStorage))
  const old=await storage()
  await reload();await defaults()
  await set('tiles',3);await set('scale',1.45);await set('depthScale',.025)
  await tap('#Sphere')
  await nav('#next')
  assert.equal(await input('scale'),'1')
  await set('scale',.65);await nav('#prev')
  assert.equal(await input('tiles'),'3')
  assert.equal(await input('scale'),'1.45')
  assert.equal(await page.getAttribute('#Sphere','aria-pressed'),'true')
  await nav('#next');assert.equal(await input('scale'),'0.65')
  await nav('#prev');await reload();await defaults()
  await set('scale',1.75);await tap('#Plane')
  page.on('dialog',d=>d.dismiss())
  await tap('#share')
  const shared=page.url()
  assert.equal(new URL(shared).searchParams.get('scale'),'1.75')
  await reload()
  assert.equal(await input('scale'),'1.75')
  assert.equal(await page.getAttribute('#Plane','aria-pressed'),'true')
  await nav('#next');await nav('#prev')
  assert.equal(await input('scale'),'1.75')
  await reload();await defaults()
  await open(shared);await set('scale',2)
  assert(!page.url().includes('scale='))
  await reload();await defaults()
  await open(shared)
  if(mobile)await tap('#tweak')
  await tap('#reset')
  assert.equal(await input('scale'),'1')
  assert.equal(await storage(),old)
  assert.deepEqual(errors,[])
  await page.close()
  console.log(mobile?'mobile':'desktop','page memory, fresh reload, shared link, reset and untouched legacy storage passed')
 }
}finally{await browser.close()}
