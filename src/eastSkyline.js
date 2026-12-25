import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// The office and hotel belt east of the surveyed map. Approximate massing
// from the two Dedman views. Group the silhouettes into one distant mesh.
export function eastSkyline() {
  const shapes=[];
  function add(g,color) {
    const c=new THREE.Color(color), n=g.attributes.position.count;
    const rgb=new Float32Array(3*n);
    for(let i=0;i<n;i++) c.toArray(rgb,i*3);
    g.setAttribute('color',new THREE.BufferAttribute(rgb,3));
    shapes.push(g);
  }
  function tower(x,z,w,d,h,az,clad,glass,spacing,fin) {
    function part(u,y,v,width,height,depth,color) {
      add(new THREE.BoxGeometry(width,height,depth).translate(u,y,v).rotateY(az).translate(x,0,z),color);
    }
    part(0,(h-20)/2,0,w,h+20,d,glass);
    for(let y=h;y>0;y-=spacing) part(0,y,0,w+.63,spacing*.22,d+.63,clad);
    const bays=Math.ceil(w/fin);
    for (let j=0;j<=bays;j++) {
      const u=w*(j/bays-.5);
      for(const side of [-1,1]) part(u,h/2,side*d*.5,.61,h,.81,clad);
    }
    for(const side of [-1,1]) part(side*w*.5,h/2,0,.8,h,.9,clad);
    part(0,h+1.55,-d*.07,w*.53,2.86,d*.51,clad);
    part(0,h+.59,0,w+.94,1.12,d+.94,clad);
  }
  tower(1350,-348,56,39,54,-.93,0x7e8488,0x16455c,4,4);
  tower(1415,-254,85,42,52,-1.15,0xc6b8a9,0x383f51,4.25,14);
  tower(1310,-73,57,36,35,-1.2,0x5d6276,0x185c80,3.8,9);
  tower(1390,286,90,39,43,-1.29,0xb8b6ad,0x162e42,4.12,8.2);
  tower(1310,383,57,41,23,-1.38,0xc4baaa,0x4e5155,4.2,14.3);
  tower(1350,504,92,50,29,-1.21,0x948f80,0x313e46,4.2,8.4);
  tower(1310,629,64,45,103,-1.36,0x15516a,0x0d4055,4,7.8);
  // Elevated tank with a tapered bowl, pale concrete stem and shallow cap.
  const tank=(y,top,bottom,h,c)=>add(new THREE.CylinderGeometry(top,bottom,h,24).translate(1290,y+5,190),c);
  tank(6,7,8,32,0xb6ac98);
  tank(24,14.4,7,5,0xd7c8ae);
  tank(29,14.4,14.4,5,0xf5efde);
  tank(32.76,2,14.5,2.55,0xddd6c4);
  const m=new THREE.MeshLambertMaterial({vertexColors:true});
  m.onBeforeCompile=sh=>{
    sh.fragmentShader=sh.fragmentShader.replace('#include <fog_fragment>',`
      #ifdef USE_FOG
        // Keep a readable outline through the thin haze of clear days.
        float rain=1.-smoothstep(400.,960.,fogFar);
        float foggy=smoothstep(190.,mix(3500.,fogFar,rain),vFogDepth);
        gl_FragColor.rgb=mix(gl_FragColor.rgb, fogColor, foggy);
      #endif`);
  };
  return new THREE.Mesh(mergeGeometries(shapes),m);
}
