import * as T from 'three';

export const ivory = '#f9efdb', gold = '#c18b3c', walnut = '#603325', red = '#a31832', blue = '#142e59';
export const sides = [-1,1];

// All caches are per visit. Local dimensions are metres, with the Y coordinate
// at the centre of each primitive. The traveller stays in campus coordinates.
export function hall(site, width, ceiling, split, floor = () => 0, wall = ivory) {
  const {cx,cz,depth} = site, half = width/2;
  const scene = new T.Scene(), group = new T.Group();
  group.position.set(cx,0,cz);
  const sun = new T.DirectionalLight(0xffe4bc,2.36);
  sun.position.set(-8,12,5);
  scene.add(group, new T.HemisphereLight(0xfff5ea,0xd6c8b8,1.58), sun);
  const blocks = [], batches = new Map(), materials = new Set(), textures = new Set();
  const cube = new T.BoxGeometry(), round = new T.CylinderGeometry(.5,.5,1,16);
  const geometries = new Set([cube,round]);
  const paint = options => {
    const mat = new T.MeshStandardMaterial(options);
    materials.add(mat);
    return mat;
  };
  const matte = paint({roughness:.81}), brass = paint({metalness:.38,roughness:.35});
  const glow = paint({emissive:0xffce81,emissiveIntensity:2});
  const amber = paint({color:'#d9862c',emissive:0xe67e1e,emissiveIntensity:.75,roughness:.44});
  const glass = paint({color:0x93bfd3,transparent:true,opacity:.31,depthWrite:false});
  const dummy = new T.Object3D();
  function part(geo,x,y,z,w,h,d,color,yaw=0,tilt=0) {
    const material = color.isMaterial ? color : color===gold ? brass : matte;
    let family = batches.get(geo);
    if (!family) batches.set(geo, family = new Map());
    let list = family.get(material);
    if (!list) family.set(material, list=[]);
    dummy.position.set(x,y,z);
    dummy.scale.set(w,h,d);
    dummy.rotation.set(0,yaw,tilt);
    dummy.updateMatrix();
    list.push([dummy.matrix.clone(),color.isMaterial ? '#ffffff' : color]);
  }
  const box = (...args)=>part(cube,...args);
  const column = (x,y,z,d,h,c)=>part(round,x,y,z,d,h,d,c);
  function ring(x,y,z,r,t,c,arc=Math.PI*2,horizontal=false) {
    const geo = new T.TorusGeometry(r,t,6,32,arc);
    if (horizontal) geo.rotateX(Math.PI/2);
    geometries.add(geo);
    part(geo,x,y,z,1,1,1,c);
  }
  function texture(w,h,draw,lit=0,repeat=1) {
    const canvas = globalThis.document?.createElement('canvas') ?? {width:w,height:h};
    canvas.width=w; canvas.height=h;
    const ctx = canvas.getContext?.('2d');
    if (ctx) draw(ctx,w,h);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.repeat.set(repeat,repeat);
    textures.add(map);
    return paint({map,roughness:.62,...(lit ? {emissive:0xffffff,emissiveMap:map,emissiveIntensity:lit} : {})});
  }
  function sign(text,x,y,z,w,h,bg=blue,fg=ivory,yaw=0) {
    const mat = texture(512,128,c=>{
      c.fillStyle=bg; c.fillRect(0,0,512,128);
      c.fillStyle=fg; c.font='bold 70px Georgia'; c.textAlign='center';
      c.fillText(text,256,88,478);
    },.65);
    box(x,y,z,w,h,.035,mat,yaw);
  }
  function tiles(base,wood=false,brick=false) {
    return texture(256,256,c=>{
      c.fillStyle=base; c.fillRect(0,0,256,256);
      let seed=47;
      const rand=()=> (seed=seed*16807%2147483647)/2147483647;
      const h=wood?12.8:brick?16:64, w=wood?128:brick?32:64;
      for(let i=0;i<256/h;i++) for(let j=-1;j<256/w;j++) {
        const x=j*w+(!wood&&!brick?0:i%2*w/2);
        c.fillStyle='rgba(52,22,10,'+rand()*.22+')';
        c.fillRect(x,i*h,w,h);
        c.strokeStyle=brick?'#d7bda7':'#45221138';
        c.strokeRect(x,i*h,w,h);
      }
      for(let i=0;i<2600;i++) {
        c.fillStyle=rand()>.5?'#ffffff16':'#48251415';
        c.fillRect(rand()*256,rand()*256,wood?22:2,1);
      }
    },0,5);
  }
  function block(x,z,w,d,top=ceiling) {
    blocks.push({x,z,w:w/2,d:d/2,top});
  }
  function solidBox(x,y,z,w,h,d,c) {
    box(x,y,z,w,h,d,c);
    block(x,z,w,d,y+h/2);
  }
  function portal(z,opening,c=wall,base=0) {
    const span=(width-opening)/2;
    for(const s of sides) {
      solidBox(s*(half-span/2),ceiling/2,z,span,ceiling,.38,c);
      box(s*(opening/2+.14),base+2,z,.35,4,.65,ivory);
    }
    box(0,(ceiling+base+4)/2,z,opening,ceiling-base-4,.38,c);
    box(0,base+4,z,opening+.8,.22,.7,gold);
  }
  function windows(start,end,y,h,arched=true) {
    const pane = texture(128,256,c=>{
      c.fillStyle=wall; c.fillRect(0,0,128,256);
      c.beginPath();
      if (arched) c.arc(64,64,61,Math.PI,2*Math.PI);
      else { c.moveTo(3,3); c.lineTo(125,3); }
      c.lineTo(125,254); c.lineTo(3,254); c.closePath(); c.clip();
      const sky=c.createLinearGradient(0,0,0,256);
      sky.addColorStop(0,'#98c7e9'); sky.addColorStop(.68,'#fff9dc'); sky.addColorStop(1,'#9fb393');
      c.fillStyle=sky; c.fillRect(0,0,128,256);
      c.fillStyle='#746150';
      for(let i=0;i<=8;i++) {
        c.fillRect(i*32-2,0,4,256); c.fillRect(0,i*32-2,128,4);
      }
    },.85);
    for(const s of sides) for(let z=start;z<=end;z+=4) {
      box(s*(half-.07),y,z,2.25,h,.12,pane,Math.PI/2);
      box(s*(half-.16),y-h/2,z,.34,.16,2.65,ivory);
      box(s*(half-.13),ceiling/2,z+1.9,.28,ceiling,.47,ivory);
      box(s*(half-.22),ceiling-.75,z+1.9,.49,.46,.86,gold);
    }
  }
  function coffers(trim=ivory) {
    for(let x=-half+1;x<half;x+=3) box(x,ceiling-.18,0,.21,.36,depth*2,trim);
    for(let z=-depth+1;z<depth;z+=3) box(0,ceiling-.16,z,width,.32,.21,trim);
  }
  function chandelier(z,y) {
    column(0,(ceiling+y)/2,z,.06,ceiling-y,gold);
    ring(0,y,z,1,.065,gold,Math.PI*2,true);
    for(let i=0;i<12;i++) {
      const x=Math.cos(i*Math.PI/6), v=z+Math.sin(i*Math.PI/6);
      column(x,y+.19,v,.13,.38,glow);
      column(x,y-.17,v,.08,.31,ivory);
    }
  }
  function desk(x,z,label) {
    solidBox(x,.55,z,4,1.1,1.3,walnut);
    box(x,1.13,z,4.18,.12,1.42,ivory);
    sign(label,x,.6,z+.68,3,.42);
  }
  // Side returns close the drop along the stairs. Each tread spans the
  // opening, so the collision height remains continuous across its width.
  function stairs(from,to,rise,w,finish,flare=0) {
    const count=Math.round(rise/.17), run=(from-to)/count;
    for(let i=0;i<count;i++) {
      const h=(i+1)*rise/count, z=from-(i+.5)*run, span=w+flare*(1-i/count)**2;
      box(0,h/2,z,span,h,run,finish);
      box(0,h,z+run/2,span,.035,.05,gold);
      for(const s of sides) {
        const x=s*span/2;
        box(x,h+.49,z,.07,1,run,glass);
        box(x,h+1,z,.12,.09,run+.04,walnut);
      }
    }
    for(const s of sides) block(s*(w/2+.1),(from+to)/2,.25,from-to);
    portal(to,w,wall,rise);
  }

  box(0,ceiling+.1,0,width,.2,depth*2,ivory);
  for(const s of sides) {
    box(s*(half+.1),ceiling/2,0,.2,ceiling,depth*2,wall);
    box(0,ceiling/2,s*(depth+.1),width,ceiling,.2,wall);
    box(s*(half-.17),ceiling-.38,0,.38,.36,depth*2,ivory);
    box(s*.84,1.57,depth-.08,1.65,3.14,.14,walnut);
    box(s*.84,1.95,depth-.17,1.32,1.9,.06,glow);
    box(s*.22,1,depth-.23,.07,.58,.09,gold);
  }
  sign('EXIT   •   CAMPUS',0,3.48,depth-.16,3.5,.54,'#065446','#ffffff',Math.PI);

  function finish() {
    // Contact shade without shadow maps or extra lights. A single instanced
    // pass uses the same footprints as the walking collision model.
    const shade=texture(64,64,c=>{
      const g=c.createRadialGradient(32,32,0,32,32,32);
      g.addColorStop(0,'#24132698');
      g.addColorStop(.58,'#28152865');
      g.addColorStop(1,'#2e211800');
      c.fillStyle=g; c.fillRect(0,0,64,64);
    });
    shade.transparent=true;
    shade.depthWrite=false;
    for(const b of blocks) {
      if(b.top>=ceiling || Math.abs(floor(b.x,b.z-b.d)-floor(b.x,b.z+b.d))>.12) continue;
      box(b.x,floor(b.x,b.z)+.053,b.z,2.9*b.w+.6,.003,2.9*b.d+.6,shade);
    }
    for (const [geo,family] of batches) for(const [mat,list] of family) {
      const mesh = new T.InstancedMesh(geo,mat,list.length);
      list.forEach(([matrix,color],i)=>{
        mesh.setMatrixAt(i,matrix);
        mesh.setColorAt(i,new T.Color(color));
      });
      group.add(mesh);
    }
    batches.clear();
    const height=(x,z)=>floor(x-cx,z-cz);
    const solid=(x,y,z)=>{
      x-=cx; z-=cz;
      if (Math.abs(x)>=half-.2 || Math.abs(z)>=depth-.2 || y>ceiling-.3 || y<floor(x,z)) return true;
      for(const b of blocks) if(y<b.top && Math.abs(x-b.x)<b.w && Math.abs(z-b.z)<b.d) return true;
      return false;
    };
    return {
      active:true,
      drawMap(g) {
        g.save();
        g.translate(cx,cz);
        g.fillStyle='#ece1cd';
        g.fillRect(-half,-depth,width,2*depth);
        g.fillStyle='#815846';
        for(const b of blocks) g.fillRect(b.x-b.w,b.z-b.d,2*b.w,2*b.d);
        g.fillStyle='#008463';
        g.fillRect(-3,depth-1.8,6,2);
        g.restore();
      },
      site,scene,group,title:site.name,bounds:{minX:cx-half,maxX:cx+half,minZ:cz-depth,maxZ:cz+depth},
      exit:{x:cx,z:cz+depth},height,solid,blocksCamera:p=>solid(p.x,p.y,p.z),
      bodyHeight:p=>height(p.x,p.z),stairView:()=>0,stairDirection:()=>0,
      area:(x,z)=>({name:site.name,sub:z-cz>split?site.lobby:site.room}),
      collide(p,r) {
        let x=T.MathUtils.clamp(p.x-cx,r-half,half-r), z=T.MathUtils.clamp(p.z-cz,r-depth,depth-r);
        for(const b of blocks) {
          const dx=x-b.x,dz=z-b.z, px=b.w+r-Math.abs(dx),pz=b.d+r-Math.abs(dz);
          if(px<=0 || pz<=0) continue;
          if(px<pz) x+=dx<0?-px:px;
          else z+=dz<0?-pz:pz;
        }
        const hit=Math.abs(p.x-cx-x)+Math.abs(p.z-cz-z)>1e-7;
        p.x=x+cx; p.z=z+cz;
        return hit;
      },
      dispose() {
        group.removeFromParent();
        for(const mesh of group.children) mesh.dispose();
        group.clear();
        for(const resource of [...geometries,...materials,...textures]) resource.dispose();
        for(const t of textures) t.image.width=t.image.height=0;
        scene.clear();
      }
    };
  }
  return {box,column,ring,sign,texture,tiles,glow,amber,glass,block,solidBox,portal,windows,coffers,chandelier,desk,stairs,finish};
}
