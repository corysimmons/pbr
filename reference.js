import {OrthographicCamera,Vector3} from 'three'

// An orthographic comparison keeps the figure and sample on one scale at any orbit angle.
export function createReference(canvas,camera,controls){
 const figure=document.getElementById('figure')
 const label=document.getElementById('scaleLabel')
 const view=new OrthographicCamera(-1,1,1,-1,.01,100)
 const origin=new Vector3(),up=new Vector3()
 let current,shape
 function set(enabled,name,dimensions){
   current=enabled?dimensions:null
   shape=name
   label.hidden=!enabled;figure.toggleAttribute('hidden',!enabled)
   if(enabled)label.textContent='6 ft (1.83 m)  ·  '+current.label+' ≈ '+current.meters.toFixed(2)+' m'
   else controls.panSpeed=1
 }
 function frame(restDistance){
   if(!current)return camera
   const w=canvas.clientWidth,h=canvas.clientHeight
   if(!w||!h)return camera
   const person=1.8288/current.metersPerUnit
   const width=.32*person
   const r={Sphere:1,Cube:Math.sqrt(3)*.765,Plane:Math.SQRT2,Cylinder:Math.hypot(.84,.79),Torus:1.07}[shape]
   up.set(0,1,0).applyQuaternion(camera.quaternion)
   const x=Math.abs(up.x),y=Math.abs(up.y),z=Math.abs(up.z)
   const bottom={Sphere:1,Cube:.765*(x+y+z),Plane:x+y,Cylinder:.84*Math.hypot(x,z)+.79*y,Torus:.735*Math.hypot(x,y)+.335}[shape]
   const gap=.08*Math.max(2*r,person)
   const distance=controls.getDistance()
   const units=Math.max((2*r+gap+width)/Math.max(.62*w,w-(w<480?124:168)),Math.max(2*r,person)/Math.max(.42*h,h-220))*distance/restDistance
   controls.panSpeed=units*h/(2*distance*Math.tan(camera.fov*Math.PI/360))
   const midX=-(gap+width)/2,midY=Math.max(0,person/2-bottom)
   view.left=midX-w*units/2;view.right=midX+w*units/2
   // Keep the figure's feet above the measurement when it fills the frame.
   view.top=midY+(h/2-8)*units;view.bottom=midY-(h/2+8)*units
   view.position.copy(camera.position);view.quaternion.copy(camera.quaternion)
   view.translateZ(10)
   view.updateProjectionMatrix();view.updateMatrixWorld()
   origin.set(0,0,0).project(view)
   figure.style.height=person/units+'px'
   figure.style.transform='translate('+((origin.x+1)*w/2-(r+gap+width)/units)+'px,'+((1-origin.y)*h/2+(bottom-person)/units)+'px)'
   return view
 }
 return {set,frame}
}
