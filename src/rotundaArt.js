import * as T from 'three';

// Original canvas drawings of the bronze floor inset and the radial plaster
// and glass. All ornament is generated once, including on the offline build.
function drawing(size,paint) {
  const c=document.createElement('canvas');
  c.width=c.height=size;
  const g=c.getContext('2d');
  g.translate(size/2,size/2);
  g.scale(size/1024,size/1024);
  const disk=(r,color,x=0,y=0)=>{
    g.fillStyle=color; g.beginPath(); g.arc(x,y,r,0,Math.PI*2); g.fill();
  };
  const line=(a,b,x,y,color,width)=>{
    g.strokeStyle=color; g.lineWidth=width;
    g.beginPath(); g.moveTo(a,b); g.lineTo(x,y); g.stroke();
  };
  const around=(n,draw)=>{
    for(let i=0;i<n;i++){
      g.save(); g.rotate(i*2*Math.PI/n); draw(i); g.restore();
    }
  };
  paint(g,disk,line,around);
  const t=new T.CanvasTexture(c);
  t.colorSpace=T.SRGBColorSpace;
  t.anisotropy=4;
  return t;
}

export function seal(){
  return drawing(1024,(g,disk,line)=>{
    const dark='#65452d', edge='#ffe1a2', gold='#c39257', bronze='#96714c';
    g.fillStyle=dark;g.fillRect(-512,-512,1024,1024);
    for(const [r,c] of [[501,edge],[496,dark],[489,'#d5b58c'],[375,dark],[368,edge],[361,dark],[355,bronze]]) disk(r,c);
    const text=(s,r,start,span,size,dir=1)=>{
      g.font='bold '+size+'px Georgia,serif';g.textAlign='center';g.textBaseline='middle';
      for(let j=0;j<s.length;j++){
        g.save();g.rotate(start+dir*span*(j/(s.length-1)-.5));g.translate(0,-r);
        if(dir<0)g.rotate(Math.PI);
        g.fillStyle=edge;g.fillText(s[j],1,3);
        g.fillStyle=dark;g.fillText(s[j],0,0);g.restore();
      }
    };
    text('SOUTHERN METHODIST UNIVERSITY',430,0,4.47,62);
    text('DALLAS   TEXAS',429,Math.PI,1.25,44,-1);
    // Relief of the south elevation, six columns beneath the pediment.
    g.save();g.beginPath();g.arc(0,0,346,0,Math.PI*2);g.clip();
    disk(112,gold,0,-139);
    for(let i=-5;i<=5;i++) line(i*19,-147,i*11,-227,dark,3);
    for(const [w,h,y] of [[210,34,-154],[620,214,-93],[640,12,116],[660,14,132],[690,9,152]]){
      g.fillStyle=gold;g.fillRect(-w/2,y,w,h);g.lineWidth=5;g.strokeStyle=dark;g.strokeRect(-w/2,y,w,h);
    }
    for(let j=-6;j<=6;j++)for(let k=0;k<3;k++){
      const x=j*46-12,y=-73+k*62;
      g.fillStyle=dark;g.fillRect(x,y,24,45);
      line(x+12,y,x+12,y+45,edge,3);line(x,y+22,x+24,y+22,edge,3);
    }
    for(let i=-2.5;i<=2.5;i++){
      const x=i*57;
      line(x,113,x,-96,dark,27);line(x-4,113,x-4,-96,edge,15);
      for(const y of [109,-92])line(x-19,y,x+19,y,edge,11);
    }
    g.beginPath();g.moveTo(-191,-104);g.lineTo(0,-190);g.lineTo(191,-104);g.closePath();
    g.fillStyle=gold;g.fill();g.strokeStyle=edge;g.lineWidth=10;g.stroke();g.restore();
    g.textAlign='center';g.fillStyle=edge;g.font='bold 30px Georgia,serif';g.fillText('VERITAS LIBERABIT',0,214);
    g.fillText('VOS',0,255);
  });
}

export function oculus() {
  return drawing(512,(g,disk,line,around)=>{
    const lead='#30202b';
    disk(512,lead);disk(503,'#755337');disk(484,'#252855');disk(452,'#208e83');
    const light=g.createRadialGradient(0,0,170,0,0,446);
    light.addColorStop(0,'#3d9fe6');light.addColorStop(.57,'#92caff');light.addColorStop(1,'#b8d6f8');
    disk(439,light);
    around(60,i=>{
      const col=['#9ed2ea','#e8f6f6','#b7eae9','#e6e0cf'][i%4];
      g.fillStyle=col;g.beginPath();g.moveTo(-22,-399);g.quadraticCurveTo(-21,-435,0,-449);
      g.quadraticCurveTo(21,-435,22,-399);g.fill();
      g.beginPath();g.ellipse(0,-474,22,12,0,0,Math.PI*2);g.fillStyle='#922d3a';g.fill();
      g.strokeStyle='#dfaf60';g.lineWidth=3;g.stroke();
      line(22,-420,10,-180,'#303150',4);
    });
    for(const r of [236,300,367,442]){
      g.strokeStyle='#5c4845';g.lineWidth=4;g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.stroke();
    }
    disk(202,lead);disk(195,'#159abd');disk(163,lead);disk(151,'#a07643');
    around(40,i=>{
      g.strokeStyle=lead;g.lineWidth=6;g.strokeRect(-9,-192,16,20);
      g.beginPath();g.ellipse(0,-112,7,22,0,0,Math.PI*2);
      g.fillStyle=i%2?'#d4daf6':'#f8c262';g.fill();
    });
    disk(74,'#d59b39');
    around(20,()=>line(0,0,0,-512,lead,14));disk(34,lead);
  });
}

// One repeating panel of gilded plaster, mapped along the meridian.
// The relief is lit into the texture to keep its fine edges under minification.
export function plasterPanel() {
  const map=drawing(512,(g,disk,line)=>{
    const cream='#efe7d6',shadow='#88622f',gold='#caa24a',hi='#ffefaf';
    g.fillStyle=cream;g.fillRect(-512,-512,1024,1024);
    const flower=(x,y,r,n)=>{
      g.save();g.translate(x,y);g.scale(r,r*.39);
      for(let i=0;i<n;i++){
        g.rotate(Math.PI*2/n);g.beginPath();g.ellipse(0,-.56,.17,.43,0,0,Math.PI*2);
        g.fillStyle=gold;g.fill();g.lineWidth=.04;g.strokeStyle=shadow;g.stroke();
      }
      disk(.31,shadow);disk(.23,hi);g.restore();
    };
    for(const s of [-1,1]) {
      g.save();g.scale(s,1);
      for(let i=0;i<7;i++){
        const y=-315+73*i;
        line(322,y,322,y+75,shadow,6);
        flower(322,y,54,8);
        for(const k of [-1,1]){
          g.beginPath();g.ellipse(322+k*55,y+26,45,9,k*.24,0,Math.PI*2);g.fillStyle=gold;g.fill();
        }
      }
      for(const x of [454,478,493]) line(x,-512,x,510,x===478?shadow:hi,10);
      for(let i=0;i<11;i++)flower(43*i,409,21,7);
      g.restore();
    }
    flower(0,-477,230,22);
    for(const [r,col] of [[199,shadow],[191,hi],[177,gold],[152,shadow],[145,cream]]){
      g.save();g.scale(1,.4);disk(r,col,0,-470);g.restore();
    }
    flower(0,-188,138,14);
    for(let i=0;i<5;i++)flower(0,-58+i*49,77,10);
    for(let i=-3;i<=3;i++)flower(i*123,260+Math.cos(i)*32,73,12);
    for(let i=-6;i<=6;i++){
      line(i*82,442,i*82,512,gold,37);line(i*82-17,442,i*82-17,512,hi,6);
    }
    for(const y of [357,371,439,500])line(-512,y,512,y,shadow,4);
  });
  map.wrapS=T.RepeatWrapping;
  return map;
}
