// Each pair illustrates the same material with one inspector control changed.
const examples={
 tint:['Adds a color wash. Choose white to keep the original colors.','White','Blue tint'],
 rough:['Low values give sharp reflections. High values soften them.','Glossy','Matte'],
 metal:['Makes the surface reflect light like bare metal. Keep it low for paint, wood or stone.','Paint','Metal'],
 ao:['Darkens tight corners and cracks where less light reaches.','Off','Darker gaps'],
 relief:['Boosts bumps and dips in the height map. White is high and black is low.','Subtle','Strong'],
 base:['Sets the zero height (dotted line). A higher value shifts the surface down.','Low midpoint','High midpoint'],
 depthScale:['Sets how far the preview can rise and dip. The exported image stays the same.','Shallow','Deep'],
 bump:['Makes small bumps catch more light without changing the shape.','Off','Strong'],
 scale:['Enlarges the pattern while keeping the object the same size.','Smaller studs','Larger studs'],
 tiles:['Repeats the pattern across the surface. More repeats make each copy smaller.','1 repeat','3 repeats'],
 hdri:['Uses a panoramic photo to light the surface and create reflections.','Photo studio','Canal sunset'],
 sky:['Shows the lighting photo behind the object. It still lights the surface when hidden.','Hidden','Visible'],
 rig:['Picks a ready-made mix of light colors and directions.','Studio','Foundry'],
 azimuth:['Moves the light around the object. Try it to catch the edge of a scratch.','From the left','From the right'],
 elevation:['Moves the light up or down. Low light helps bumps stand out.','Low angle','Overhead'],
 power:['Changes the brightness of the main light. Turn it up for stronger highlights.','Dim','Bright'],
 env:['Controls light from the surroundings. Turn it up to brighten the shadow side.','Little fill','More fill'],
 ev:['Brightens or darkens the whole preview, like changing a camera setting.','Darker','Brighter'],
 back:['Changes the color behind the object when the photo backdrop is off.','Cool gray','Warm tan']
}

export function installHelp(){
 const pop=document.getElementById('settingHelp')
 const title=pop.querySelector('strong'),description=pop.querySelector('p')
 const picture=pop.querySelector('img'),captions=pop.querySelectorAll('figcaption span')
 const close=pop.querySelector('button')
 let active

 function dismiss(restore=false){
  if(!active)return
  const button=active
  active=null
  button.setAttribute('aria-expanded','false')
  pop.hidden=true
  picture.removeAttribute('src')
  if(restore)button.focus({preventScroll:true})
 }
 function place(){
  if(!active)return
  const box=active.getBoundingClientRect(),panel=document.getElementById('right').getBoundingClientRect()
  const gap=12,w=pop.offsetWidth,h=pop.offsetHeight
  const x=box.left+box.width/2,y=box.top+box.height/2
  const side=panel.left>w+2*gap
  const clamp=(v,max)=>Math.max(gap,Math.min(v,max-gap))
  const above=box.top>h+gap*2||box.top>innerHeight-box.bottom
  const left=side?panel.left-w-gap:clamp(x-w/2,innerWidth-w)
  const top=clamp(side?y-h/2:above?box.top-h-gap:box.bottom+gap,innerHeight-h)
  pop.style.left=left+'px'
  pop.style.top=top+'px'
  pop.dataset.edge=side?'right':above?'bottom':'top'
  pop.style.setProperty('--point',clamp(side?y-top:x-left,side?h:w)+'px')
 }

 for(const [id,[text,a,b]] of Object.entries(examples)){
  const label=document.getElementById(id).labels[0]
  const name=label.textContent.trim()
  const wrap=document.createElement('span'),button=document.createElement('button')
  wrap.className='settingName'
  button.className='helpButton'
  button.type='button'
  button.innerHTML='<span aria-hidden="true">?</span>'
  button.setAttribute('aria-label','Explain '+name)
  button.setAttribute('aria-expanded','false')
  button.setAttribute('aria-haspopup','dialog')
  button.setAttribute('aria-controls',pop.id)
  label.before(wrap)
  wrap.append(label,button)
  button.onclick=()=>{
   if(active===button)return dismiss(true)
   dismiss()
   active=button
   title.textContent=name
   description.textContent=text
   picture.src='/help/'+id+(['base','depthScale'].includes(id)?'.svg':'.webp')
   picture.alt=name+' comparison'
   captions[0].textContent=a;captions[1].textContent=b
   button.setAttribute('aria-expanded','true')
   pop.hidden=false
   place()
   close.focus({preventScroll:true})
  }
 }
 close.onclick=()=>dismiss(true)
 const outside=e=>{
  if(active&&!pop.contains(e.target)&&!active.contains(e.target))dismiss()
 }
 document.addEventListener('pointerdown',outside,true)
 document.addEventListener('focusin',outside)
 document.addEventListener('keydown',e=>{
  if(!active)return
  if(e.key==='Escape'){
   e.preventDefault()
   e.stopPropagation()
   dismiss(true)
  }else if(e.key==='Tab')dismiss(true)
  else if(e.key==='ArrowLeft'||e.key==='ArrowRight')e.stopPropagation()
 },true)
 const params=document.getElementById('params')
 params.addEventListener('scroll',()=>{
  if(!active)return
  const area=params.getBoundingClientRect(),box=active.getBoundingClientRect()
  if(box.bottom<=area.top||box.top>=area.bottom)dismiss()
  else place()
 },{passive:true})
 window.addEventListener('resize',()=>dismiss())
}
