// The tile gets larger with Material scale, but fewer repeats fit on the mesh.
// Use the vertical UV path (pole to pole on the sphere, around the tube on a torus).
export function dimensions(shape,tileSize,tiles){
 const span=tileSize*tiles
 const [path,measure,label,across=path]={
  Cube:[1.53,1.53,'Cube edge'],Plane:[2,2,'Plane width'],
  Cylinder:[1.58,1.58,'Cylinder height',2*Math.PI*.84],Sphere:[Math.PI,2,'Sphere diameter',2*Math.PI],
  Torus:[2*Math.PI*.335,2*(.735+.335),'Outer diameter',2*Math.PI*.735]
 }[shape]
 const metersPerUnit=span/path
 return {metersPerUnit,meters:measure*metersPerUnit,label,uvWidth:across,uvHeight:path}
}
