// The only views between floors are through the stairs and oval. Project
// conservative rectangles from the eye through each opening. Testing a span
// against the four sides of the resulting cone avoids drawing entire hidden
// storeys, even when looking across the large open Blanton gallery.
import * as T from 'three';
import { flightX,half,run } from './eastRoomsKit.js';
import { staticBatch } from './visibility.js';

export function prepareInterior(root){
  // Build span boxes in floor coordinates, before the first GPU upload.
  const identity=new T.Matrix4();
  for(const mesh of root.children){
    const g=mesh.geometry;
    if(g.index?.count>1800)mesh.userData.trim=staticBatch(mesh,null,identity);
    // Half floats preserve the overbright lights and the darker wood shades.
    const attr=g.attributes.color;
    if(!attr)continue;
    const packed=new Uint16Array(attr.array.length);
    for(let i=0;i<packed.length;i++)packed[i]=T.DataUtils.toHalfFloat(attr.array[i]);
    g.setAttribute('color',new T.Float16BufferAttribute(packed,3).onUpload(function(){this.array=null;}));
  }
}

// A projected interval is linear at both extremes of a span's height.
// Take their union so a span that barely grazes a doorway is retained.
function overlaps(min,max,eye,center,r,a,b){
  const l=center-r-eye,h=center+r-eye;
  return max>=eye+Math.min(l*a,l*b) && min<=eye+Math.max(h*a,h*b);
}
export function interiorView(){
  const frustum=new T.Frustum(),matrix=new T.Matrix4();
  let eyeX,eyeY,eyeZ,plane,oval;
  function crosses({min,max},x,w,d){
    const t=plane-eyeY;
    if(Math.abs(t)<.23)return true;
    const a=(min.y-eyeY)/t,b=(max.y-eyeY)/t;
    if(Math.min(a,b)<1)return true;
    return overlaps(min.x,max.x,eyeX,x,w,a,b)&&overlaps(min.z,max.z,eyeZ,0,d,a,b);
  }
  const throughFloor={
    intersectsBox:box=>frustum.intersectsBox(box) && (crosses(box,flightX,half+.17,run/2+.17)
      || (oval&&crosses(box,0,2.89,3.72)))
  };
  return (root,camera,x,z,opening,hasOval)=>{
    root.updateMatrix();
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(root.matrix);
    frustum.setFromProjectionMatrix(matrix);
    eyeX=x;eyeZ=z;eyeY=camera.position.y-root.position.y;
    plane=opening-root.position.y;oval=hasOval;
    const view=opening==null?frustum:throughFloor;
    for(const mesh of root.children){
      if(mesh.visible)mesh.userData.trim?.(view);
    }
  };
}
