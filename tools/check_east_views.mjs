// Render the same static rooms with and without the phone's span culling.
// Camera turns and a revisit exercise partial index updates and texture reuse.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const { chromium }=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const executablePath=[process.env.CHROME,'/usr/bin/chromium','/usr/bin/google-chrome'].find(p=>p&&existsSync(p));
const server=await createServer({server:{host:'127.0.0.1',port:5192,hmr:false,watch:null}});
let browser;
const out=process.env.CHECK_SHOTS;
if(out)mkdirSync(out,{recursive:true});
try{
  await server.listen();
  browser=await chromium.launch({executablePath,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const p=await browser.newPage({hasTouch:true});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await p.route('**/east-test.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html></html>'}));
  await p.goto(server.resolvedUrls.local[0]+'east-test.html');
  await p.evaluate(async()=>{
    await import('/src/post.js');
    const T=await import('/node_modules/three/build/three.module.js');
    const {installEastRooms}=await import('/src/eastRooms.js');
    const scene=new T.Scene(),cam=new T.PerspectiveCamera(58,1,.035,100);
    const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
    r.toneMapping=T.AgXToneMapping;r.toneMappingExposure=1.42;
    const world={scene,root:{},bInfo:[],named:[],addZone(name){this.named.unshift({name});}};
    installEastRooms(world);
    const e=world.eastRooms,sky={rain:{}};
    const {preloadView}=await import('/src/rotundaFinish.js');
    const view=preloadView(),start=performance.now();
    while(!view.image?.complete){
      if(performance.now()-start>15000)throw Error('Missing campus panorama');
      await new Promise(resolve=>requestAnimationFrame(resolve));
    }
    window.capture=([name,x,y,z,tx,ty,tz,fov,w=850,h=530],save)=>{
      const [a,b,,c]=world.named.find(n=>n.name===name).arrival,p={x:a,y:c,z:b};
      e.spawn(p,c);
      const at=(x,y,z)=>{
        const [u,v]=e.active.at(x,z);
        return new T.Vector3(u,y+c,v);
      };
      cam.aspect=w/h;cam.fov=fov;cam.updateProjectionMatrix();
      cam.position.copy(at(x,y,z));cam.lookAt(at(tx,ty,tz));
      r.setSize(Math.floor(w/2),Math.floor(h/2));
      const draw=full=>{
        // Keep the same visible wings as desktop when disabling the
        // phone optimization. Hidden floors intersect the shell elsewhere.
        const restore=[];
        if(full)for(const floor of e.active.cache.values()){
          for(const {userData:data} of floor.root.children){
            const trim=data.trim;
            if(!trim)continue;
            data.trim=()=>trim(null);
            restore.push(()=>{data.trim=trim;});
          }
        }
        e.update(p,sky,null,cam);
        for(const reset of restore)reset();
        r.render(scene,cam);
        return r.domElement.toDataURL();
      };
      const image=draw(false),{calls,triangles}=r.info.render;
      const still=draw(false)===image,full=draw(true),match=full===image;
      const restored=draw(false)===image;
      let frame;
      if(save){
        r.setSize(w*2,h*2);
        frame=draw(false).split(',')[1];
      }
      return {calls,triangles,still,match,restored,frame};
    };
  });
  const views={
    foyer:['Blanton Lobby',0,1.36,8.11,0,3.39,-4,64,610,800],
    reverse:['Blanton Lobby',0,1.36,5.5,0,1.6,18,68],
    gallery:['Blanton Overlook',0,1.39,10.7,0,1.81,0,55,810,625],
    down:['Blanton Overlook',1.92,1.6,3.48,-.6,-3,0,66],
    stairs:['Blanton Lobby',-5.65,1.62,5.31,-5.65,4.57,-2,59],
    welcome:['Blanton 110',21.35,1.58,1.3,21.35,1.4,11,66],
    classroom:['Blanton 110',21.35,1.68,-1.97,21.35,1.36,-11,72],
    lobby:['Caruth Lobby',-1,1.63,6,4,1.54,-1,64],
    lounge:['Caruth Heritage Lounge',-1,1.5,-4,4,1.8,.1,66],
    dig:['Deason Innovation Gym',-17,1.65,-5,-26,1.4,-17,61],
    move:['Deason Innovation Gym',-17.06,1.65,-5.08,-26,1.4,-17,61],
    auditorium:['Vester Hughes Auditorium',16,1.67,-5,29,1.6,-17,66]
  };
  for(const [id,view] of Object.entries(views)){
    const {frame,...stats}=await p.evaluate(([v,s])=>window.capture(v,s),[view,!!out]);
    console.log(id,stats);
    if(frame)writeFileSync(out+'/'+id+'.png',Buffer.from(frame,'base64'));
    assert.deepEqual(errors,[]);
    assert(stats.triangles>0&&stats.still&&stats.match&&stats.restored,'Phone render mismatch at '+id);
  }
}finally{
  await browser?.close();
  await server.close();
}
