import * as T from 'three';
import { mergeParts } from './mergeParts.js';

// Each presentation is painted once on a strip shared by the whole floor.
// The illustrations are original, illustrative course material.
function slide(g,title,index){
  const maker=title.includes('DEASON'),lyle=title.includes('ENGINEERING');
  const blanton=title.includes('B L A N T O N')||title.includes('STUDENT');
  const color=blanton?'#93263b':maker?'#12716e':'#154977';
  const bg=g.createLinearGradient(0,0,384,192);
  bg.addColorStop(0,'#081831');bg.addColorStop(1,color);
  g.fillStyle=bg;g.fillRect(0,0,384,192);
  g.strokeStyle='#ffffff18';
  for(let j=0;j<25;j++){
    g.beginPath();g.moveTo(16*j,0);g.lineTo(16*j,192);g.stroke();
    g.beginPath();g.moveTo(0,16*j);g.lineTo(384,16*j);g.stroke();
  }
  g.font='bold 24px Georgia,serif';g.fillStyle='white';g.fillText('SMU',18,34);
  g.font='14px sans-serif';g.fillText(blanton?'Enrollment Services':'Lyle School of Engineering',93,32);
  g.fillStyle='#ce293c';g.fillRect(18,48,349,3);
  if(maker||lyle){
    // Three projected trusses fade into the blueprint background.
    for(let j=0;j<3;j++){
      g.strokeStyle=['#579dad','#83cad0','#d0e9e9'][j];g.lineWidth=1.5;
      for(let n=0;n<5;n++){
        const x=201+n*30+j*7,y=144-j*6;
        g.beginPath();g.moveTo(x,y);g.lineTo(x+15,y-47);
        g.lineTo(x+45,y-47);g.lineTo(x+30,y);g.closePath();g.stroke();
      }
    }
  }else{
    g.lineWidth=2;
    for(let j=0;j<21;j++){
      g.strokeStyle=j===10?'#ef9386':'#a4d6e19e';
      g.beginPath();g.moveTo(238+j*6,156);
      g.bezierCurveTo(234+j*3,102,340-j*2,117+23*Math.sin(index+j*.24),340+j,64);
      g.stroke();
    }
  }
  const lines=maker?['Deason','Innovation Gym']:lyle?['Welcome','to Lyle']:title.split('  /  ');
  g.fillStyle='white';g.font='bold 24px Georgia,serif';
  lines.forEach((t,j)=>g.fillText(t.trim(),18,lines.length>1?95+j*30:111,187));
  g.font='12px sans-serif';g.fillStyle='#dbecf1';
  g.fillText(maker?'Design     /     Build     /     Test':lyle?'Caruth Hall':blanton?'Laura Lee Blanton Building':'Southern Methodist University',18,172);
}
export function displays(root,panels,glass){
  if(panels.length){
    const canvas=document.createElement('canvas');
    canvas.width=384;canvas.height=panels.length*192;
    const g=canvas.getContext('2d');
    const screens=panels.map(({title,plane},i)=>{
      g.save();g.translate(0,i*192);slide(g,title,i);g.restore();
      const uv=plane.attributes.uv;
      for(let j=0;j<4;j++)uv.setY(j,1-(i+1-.006-uv.getY(j)*.988)/panels.length);
      return plane;
    });
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    root.add(new T.Mesh(mergeParts(screens),new T.MeshBasicMaterial({map})));
  }
  if(glass.length){
    const mat=new T.MeshBasicMaterial({color:0xc8e1ed,transparent:true,depthWrite:false});
    mat.defines={USE_UV:1};
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 glassRay;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        glassRay=mat3(viewMatrix*modelMatrix)*normal;`);
      shader.fragmentShader='varying vec3 glassRay;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float edge=1.-abs(glassRay.z);
        float reflection=smoothstep(.77,.98,sin(13.*vUv.x+vUv.y+glassRay.x*6.));
        diffuseColor.a=.047+.15*edge*edge+.078*reflection;`);
    };
    root.add(new T.Mesh(mergeParts(glass),mat));
  }
}
